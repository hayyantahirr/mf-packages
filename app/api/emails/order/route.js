import { NextResponse } from "next/server";
import { getAdminEmails, getSupportReplyTo } from "@/lib/email/config";
import { sendEmail } from "@/lib/email/mailer";
import { buildOrderCustomerEmail } from "@/lib/email/templates/orderCustomer";
import { buildOrderAdminEmail } from "@/lib/email/templates/orderAdmin";
import { fetchFirestoreDocumentById } from "@/lib/analytics/firestoreMetrics";
import {
  buildRateLimitExceededResponse,
  buildRateLimitHeaders,
  checkRateLimit,
} from "@/lib/security/rateLimit";
import {
  extractClientContext,
  isAllowedOrigin,
  isValidEmail,
  normalizeEmail,
  readJsonBodyWithLimit,
  sanitizeMultilineText,
  stripHeaderInjection,
} from "@/lib/security/validation";

export const dynamic = "force-dynamic";

const ORDER_ID_RE = /^[A-Z0-9-]{4,32}$/i;
const DOC_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

function sanitizeOrderPayload(raw) {
  const orderId = stripHeaderInjection(raw.orderId, 32).toUpperCase();
  const firestoreDocId = stripHeaderInjection(raw.firestoreDocId || raw.id || "", 64);
  const customer = raw.customerDetails || {};
  const customerEmail = normalizeEmail(customer.email || "");
  const customerName = stripHeaderInjection(customer.fullName || "", 120);
  const customerPhone = stripHeaderInjection(customer.phone || "", 40);
  const customerAddress = sanitizeMultilineText(customer.address || "", 500);
  const currencyUsed = stripHeaderInjection(raw.currencyUsed || "PKR", 10).toUpperCase();
  const paymentMethod = stripHeaderInjection(raw.paymentMethod || "bank", 40);
  const status = stripHeaderInjection(raw.status || "Pending", 40);

  const rawItems = Array.isArray(raw.items) ? raw.items.slice(0, 50) : [];
  const items = rawItems
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      id: stripHeaderInjection(item.id || "", 64),
      name: stripHeaderInjection(item.name || "Packaging Item", 160),
      size: stripHeaderInjection(item.size || "Standard", 60),
      quantity: Math.max(1, Math.min(10_000_000, Number(item.quantity) || 1)),
      totalPriceConverted: Math.max(0, Number(item.totalPriceConverted) || 0),
      basePricePKR: Math.max(0, Number(item.basePricePKR) || 0),
    }));

  return {
    firestoreDocId,
    orderId,
    customerDetails: {
      fullName: customerName,
      email: customerEmail,
      phone: customerPhone,
      address: customerAddress,
    },
    items,
    paymentMethod,
    status,
    totalAmountConverted: Math.max(0, Number(raw.totalAmountConverted) || 0),
    totalAmountPKR: Math.max(0, Number(raw.totalAmountPKR) || 0),
    shippingFeeConverted:
      raw.shippingFeeConverted !== undefined
        ? Math.max(0, Number(raw.shippingFeeConverted) || 0)
        : undefined,
    currencyUsed,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export async function POST(request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin." }, { status: 403 });
  }

  const clientContext = extractClientContext(request);
  const ipLimit = await checkRateLimit("orderIp", clientContext.ip, clientContext);
  if (!ipLimit.success) {
    return buildRateLimitExceededResponse(
      ipLimit,
      "Too many order email requests from your network. Please wait a few minutes.",
    );
  }

  const parsed = await readJsonBodyWithLimit(request, 64 * 1024);
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  let order = sanitizeOrderPayload(parsed.data);

  if (!ORDER_ID_RE.test(order.orderId)) {
    return NextResponse.json({ error: "Invalid order reference ID." }, { status: 400 });
  }

  if (!isValidEmail(order.customerDetails.email)) {
    return NextResponse.json({ error: "Valid customer email is required." }, { status: 400 });
  }

  if (!order.customerDetails.fullName || order.items.length === 0) {
    return NextResponse.json(
      { error: "Customer name and at least one order item are required." },
      { status: 400 },
    );
  }

  // Secondary per-email rate limit to prevent inbox bombing a target address
  const emailLimit = await checkRateLimit(
    "orderEmail",
    order.customerDetails.email,
    clientContext,
  );
  if (!emailLimit.success) {
    return buildRateLimitExceededResponse(
      emailLimit,
      "Too many confirmation emails requested for this email address.",
    );
  }

  // Authoritative verification against Firestore when document ID is provided
  if (order.firestoreDocId && DOC_ID_RE.test(order.firestoreDocId)) {
    const lookup = await fetchFirestoreDocumentById("orders", order.firestoreDocId);
    if (lookup.ok && !lookup.data) {
      return NextResponse.json(
        { error: "Referenced order was not found." },
        { status: 404 },
      );
    }
    if (lookup.ok && lookup.data) {
      // Ensure caller's orderId matches the stored order document
      if (
        lookup.data.orderId &&
        String(lookup.data.orderId).toUpperCase() !== order.orderId
      ) {
        return NextResponse.json(
          { error: "Order reference mismatch." },
          { status: 400 },
        );
      }
      // Prefer authoritative Firestore fields over client-submitted values
      order = sanitizeOrderPayload({
        ...order,
        ...lookup.data,
        firestoreDocId: order.firestoreDocId,
        shippingFeeConverted: order.shippingFeeConverted,
      });
    } else if (lookup.permissionDenied) {
      console.warn(
        "[OrderEmail] Firestore read denied on 'orders'; proceeding with validated payload. Configure Google Service Account credentials for server-side verification.",
      );
    }
  }

  const customerEmailContent = buildOrderCustomerEmail(order);
  const adminEmailContent = buildOrderAdminEmail(order);
  const adminRecipients = getAdminEmails();

  const [customerRes, adminRes] = await Promise.all([
    sendEmail(
      {
        to: order.customerDetails.email,
        replyTo: getSupportReplyTo(),
        subject: customerEmailContent.subject,
        html: customerEmailContent.html,
        text: customerEmailContent.text,
        tags: [
          { name: "category", value: "order-customer" },
          { name: "order_id", value: order.orderId },
        ],
      },
      { idempotencyKey: `order-customer/${order.orderId}` },
    ),
    sendEmail(
      {
        to: adminRecipients,
        replyTo: order.customerDetails.email,
        subject: adminEmailContent.subject,
        html: adminEmailContent.html,
        text: adminEmailContent.text,
        tags: [
          { name: "category", value: "order-admin" },
          { name: "order_id", value: order.orderId },
        ],
      },
      { idempotencyKey: `order-admin/${order.orderId}` },
    ),
  ]);

  const anySucceeded = customerRes.ok || adminRes.ok;

  return NextResponse.json(
    {
      ok: anySucceeded,
      orderId: order.orderId,
      customerEmail: { ok: customerRes.ok, id: customerRes.id || null },
      adminEmail: { ok: adminRes.ok, id: adminRes.id || null },
    },
    {
      status: anySucceeded ? 200 : 502,
      headers: buildRateLimitHeaders(ipLimit),
    },
  );
}

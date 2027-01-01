import { NextResponse } from "next/server";
import { getAdminEmails, getSupportReplyTo } from "@/lib/email/config";
import { sendEmail } from "@/lib/email/mailer";
import { buildContactCustomerEmail } from "@/lib/email/templates/contactCustomer";
import { buildContactAdminEmail } from "@/lib/email/templates/contactAdmin";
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

const DOC_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

function buildFallbackMessageId(docId) {
  if (docId) {
    return `MFQ-${docId.slice(0, 8).toUpperCase()}`;
  }
  const ts = Date.now().toString(36).toUpperCase();
  return `MFQ-${ts}`;
}

function sanitizeContactPayload(raw) {
  const firestoreDocId = stripHeaderInjection(raw.firestoreDocId || raw.id || "", 64);
  const rawMessageId = stripHeaderInjection(raw.messageId || "", 40).toUpperCase();

  return {
    firestoreDocId,
    messageId: rawMessageId || buildFallbackMessageId(firestoreDocId),
    name: stripHeaderInjection(raw.name || "", 120),
    email: normalizeEmail(raw.email || ""),
    phone: stripHeaderInjection(raw.phone || "", 40),
    subject: stripHeaderInjection(raw.subject || "", 160),
    message: sanitizeMultilineText(raw.message || "", 5000),
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export async function POST(request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin." }, { status: 403 });
  }

  const clientContext = extractClientContext(request);
  const ipLimit = await checkRateLimit("contactIp", clientContext.ip, clientContext);
  if (!ipLimit.success) {
    return buildRateLimitExceededResponse(
      ipLimit,
      "You have sent several inquiries recently. Please wait 15 minutes before trying again.",
    );
  }

  const parsed = await readJsonBodyWithLimit(request, 32 * 1024);
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  // Silent honeypot check: bots that auto-fill hidden fields get a quiet 200 without sending email
  if (
    typeof parsed.data.website === "string" &&
    parsed.data.website.trim().length > 0
  ) {
    return NextResponse.json({ ok: true, ignored: true }, { status: 200 });
  }

  let contact = sanitizeContactPayload(parsed.data);

  if (!contact.name || !contact.subject || !contact.message) {
    return NextResponse.json(
      { error: "Name, subject, and message are required." },
      { status: 400 },
    );
  }

  if (!isValidEmail(contact.email)) {
    return NextResponse.json({ error: "Valid email address is required." }, { status: 400 });
  }

  // Secondary per-email rate limit to prevent abusing customer auto-acknowledgments
  const emailLimit = await checkRateLimit("contactEmail", contact.email, clientContext);
  if (!emailLimit.success) {
    return buildRateLimitExceededResponse(
      emailLimit,
      "Too many inquiries submitted for this email address. Please wait a few minutes.",
    );
  }

  // Authoritative verification against Firestore when document ID is provided
  if (contact.firestoreDocId && DOC_ID_RE.test(contact.firestoreDocId)) {
    const lookup = await fetchFirestoreDocumentById("contacts", contact.firestoreDocId);
    if (lookup.ok && !lookup.data) {
      return NextResponse.json(
        { error: "Referenced inquiry was not found." },
        { status: 404 },
      );
    }
    if (lookup.ok && lookup.data) {
      contact = sanitizeContactPayload({
        ...contact,
        ...lookup.data,
        firestoreDocId: contact.firestoreDocId,
        messageId: lookup.data.messageId || contact.messageId,
      });
    } else if (lookup.permissionDenied) {
      console.warn(
        "[ContactEmail] Firestore read denied on 'contacts'; proceeding with validated payload. Configure Google Service Account credentials for server-side verification.",
      );
    }
  }

  const customerEmailContent = buildContactCustomerEmail(contact);
  const adminEmailContent = buildContactAdminEmail(contact);
  const adminRecipients = getAdminEmails();

  const [customerRes, adminRes] = await Promise.all([
    sendEmail(
      {
        to: contact.email,
        replyTo: getSupportReplyTo(),
        subject: customerEmailContent.subject,
        html: customerEmailContent.html,
        text: customerEmailContent.text,
        tags: [
          { name: "category", value: "contact-customer" },
          { name: "message_id", value: contact.messageId },
        ],
      },
      { idempotencyKey: `contact-customer/${contact.messageId}` },
    ),
    sendEmail(
      {
        to: adminRecipients,
        replyTo: contact.email,
        subject: adminEmailContent.subject,
        html: adminEmailContent.html,
        text: adminEmailContent.text,
        tags: [
          { name: "category", value: "contact-admin" },
          { name: "message_id", value: contact.messageId },
        ],
      },
      { idempotencyKey: `contact-admin/${contact.messageId}` },
    ),
  ]);

  const anySucceeded = customerRes.ok || adminRes.ok;

  return NextResponse.json(
    {
      ok: anySucceeded,
      messageId: contact.messageId,
      customerEmail: { ok: customerRes.ok, id: customerRes.id || null },
      adminEmail: { ok: adminRes.ok, id: adminRes.id || null },
    },
    {
      status: anySucceeded ? 200 : 502,
      headers: buildRateLimitHeaders(ipLimit),
    },
  );
}

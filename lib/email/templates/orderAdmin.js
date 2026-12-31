import { BRAND_COLORS, BUSINESS_INFO } from "../config";
import { escapeHtml, formatCurrencyValue } from "../../security/validation";
import { renderEmailLayout, renderPrimaryButton } from "./layout";

/**
 * Builds the owner/admin new order notification email (HTML + plain text).
 */
export function buildOrderAdminEmail(order) {
  const orderId = order.orderId || "MF-ORDER";
  const customer = order.customerDetails || {};
  const currency = order.currencyUsed || "PKR";
  const items = Array.isArray(order.items) ? order.items : [];
  const totalConverted = formatCurrencyValue(order.totalAmountConverted, currency);
  const totalPkr = formatCurrencyValue(order.totalAmountPKR, "PKR");
  const placedAt = order.createdAt
    ? new Date(order.createdAt).toLocaleString("en-PK", {
        timeZone: "Asia/Karachi",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : new Date().toLocaleString("en-PK", {
        timeZone: "Asia/Karachi",
        dateStyle: "medium",
        timeStyle: "short",
      });

  const itemRowsHtml = items
    .map((item) => {
      const converted = formatCurrencyValue(item.totalPriceConverted, currency);
      return `<tr>
        <td style="padding:10px;border-bottom:1px solid ${BRAND_COLORS.border};color:${BRAND_COLORS.text};font-weight:600;">
          ${escapeHtml(item.name)}
        </td>
        <td style="padding:10px;border-bottom:1px solid ${BRAND_COLORS.border};color:${BRAND_COLORS.muted};">
          ${escapeHtml(item.size || "Standard")}
        </td>
        <td align="center" style="padding:10px;border-bottom:1px solid ${BRAND_COLORS.border};color:${BRAND_COLORS.text};font-weight:700;">
          ${escapeHtml(String(item.quantity ?? 1))}
        </td>
        <td align="right" style="padding:10px;border-bottom:1px solid ${BRAND_COLORS.border};color:${BRAND_COLORS.text};font-weight:700;white-space:nowrap;">
          ${escapeHtml(converted)}
        </td>
      </tr>`;
    })
    .join("");

  const replyHref = customer.email
    ? `mailto:${customer.email}?subject=${encodeURIComponent(
        `Re: Your MF Packages Order ${orderId}`,
      )}`
    : BUSINESS_INFO.websiteUrl;

  const bodyHtml = `
    <!-- Key Metric Summary -->
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${BRAND_COLORS.successBg};border:1px solid ${BRAND_COLORS.successBorder};border-radius:12px;margin-bottom:24px;">
      <tr>
        <td style="padding:18px 20px;">
          <p style="margin:0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:${BRAND_COLORS.successText};">
            New Order Placed
          </p>
          <p style="margin:4px 0 0 0;font-size:22px;font-weight:800;color:${BRAND_COLORS.dark};">
            ${escapeHtml(orderId)} &mdash; ${escapeHtml(totalConverted)}
          </p>
          <p style="margin:6px 0 0 0;font-size:13px;color:${BRAND_COLORS.muted};">
            PKR Base Total: <strong style="color:${BRAND_COLORS.text};">${escapeHtml(totalPkr)}</strong>
            &nbsp;&middot;&nbsp;
            Payment: <strong style="color:${BRAND_COLORS.text};">${escapeHtml((order.paymentMethod || "bank").toUpperCase())}</strong>
            &nbsp;&middot;&nbsp;
            Placed: ${escapeHtml(placedAt)} (PKT)
          </p>
        </td>
      </tr>
    </table>

    <!-- Customer Info -->
    <h2 style="margin:0 0 10px 0;font-size:17px;font-weight:700;color:${BRAND_COLORS.dark};">
      Customer Details
    </h2>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${BRAND_COLORS.subtleBg};border:1px solid ${BRAND_COLORS.border};border-radius:10px;margin-bottom:24px;">
      <tr>
        <td style="padding:16px 20px;font-size:14px;line-height:1.7;">
          <strong>Name:</strong> ${escapeHtml(customer.fullName || "N/A")}<br />
          <strong>Phone:</strong> ${escapeHtml(customer.phone || "N/A")}<br />
          <strong>Email:</strong> ${escapeHtml(customer.email || "N/A")}<br />
          <strong>Shipping Address:</strong> ${escapeHtml(customer.address || "N/A")}
          ${
            order.firestoreDocId
              ? `<br /><strong>Firestore Doc ID:</strong> <code style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;">${escapeHtml(order.firestoreDocId)}</code>`
              : ""
          }
        </td>
      </tr>
    </table>

    <!-- Ordered Items -->
    <h2 style="margin:0 0 10px 0;font-size:17px;font-weight:700;color:${BRAND_COLORS.dark};">
      Ordered Items (${items.length})
    </h2>
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;border:1px solid ${BRAND_COLORS.border};margin-bottom:20px;">
      <thead>
        <tr style="background-color:${BRAND_COLORS.subtleBg};">
          <th scope="col" align="left" style="padding:10px;font-size:12px;text-transform:uppercase;color:${BRAND_COLORS.muted};border-bottom:1px solid ${BRAND_COLORS.border};">Product</th>
          <th scope="col" align="left" style="padding:10px;font-size:12px;text-transform:uppercase;color:${BRAND_COLORS.muted};border-bottom:1px solid ${BRAND_COLORS.border};">Size</th>
          <th scope="col" align="center" style="padding:10px;font-size:12px;text-transform:uppercase;color:${BRAND_COLORS.muted};border-bottom:1px solid ${BRAND_COLORS.border};">Qty</th>
          <th scope="col" align="right" style="padding:10px;font-size:12px;text-transform:uppercase;color:${BRAND_COLORS.muted};border-bottom:1px solid ${BRAND_COLORS.border};">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${itemRowsHtml}
      </tbody>
    </table>

    ${
      customer.email
        ? renderPrimaryButton(replyHref, `Reply to ${customer.fullName || "Customer"}`)
        : ""
    }
    <p style="margin:8px 0 0 0;font-size:13px;color:${BRAND_COLORS.muted};">
      Tip: Reply-To is set directly to the customer's email address, so clicking Reply in Gmail responds straight to them.
    </p>
  `;

  const subject = `[New Order] ${orderId} — ${totalConverted} from ${customer.fullName || "Customer"}`;

  const html = renderEmailLayout({
    title: subject,
    preheader: `New order ${orderId} for ${totalConverted} (${items.length} item line${items.length === 1 ? "" : "s"}).`,
    badgeText: "Admin Alert",
    heading: `New Order: ${orderId}`,
    subheading: `A new order was submitted on mfpackages.com.`,
    bodyHtml,
    footerNote: "This is an automated internal order notification for MF Packages administrators.",
  });

  const textItems = items
    .map(
      (item) =>
        `- ${item.name} | Size: ${item.size || "Standard"} | Qty: ${item.quantity} | ${formatCurrencyValue(
          item.totalPriceConverted,
          currency,
        )}`,
    )
    .join("\n");

  const text = [
    `NEW ORDER RECEIVED — MF PACKAGES`,
    `Order ID: ${orderId}`,
    `Placed At: ${placedAt} (PKT)`,
    `Total: ${totalConverted} (Base PKR: ${totalPkr})`,
    `Payment Method: ${order.paymentMethod || "bank"}`,
    order.firestoreDocId ? `Firestore Doc ID: ${order.firestoreDocId}` : "",
    ``,
    `CUSTOMER DETAILS:`,
    `Name: ${customer.fullName || "N/A"}`,
    `Phone: ${customer.phone || "N/A"}`,
    `Email: ${customer.email || "N/A"}`,
    `Address: ${customer.address || "N/A"}`,
    ``,
    `ITEMS:`,
    textItems,
    ``,
    `Hit Reply to respond directly to ${customer.email || "the customer"}.`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

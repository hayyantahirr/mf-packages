import { BRAND_COLORS, BUSINESS_INFO } from "../config";
import { escapeHtml, formatCurrencyValue } from "../../security/validation";
import { renderEmailLayout, renderPrimaryButton } from "./layout";

/**
 * Builds the customer order confirmation email (HTML + plain text).
 */
export function buildOrderCustomerEmail(order) {
  const orderId = order.orderId || "MF-ORDER";
  const customer = order.customerDetails || {};
  const currency = order.currencyUsed || "PKR";
  const items = Array.isArray(order.items) ? order.items : [];
  const totalFormatted = formatCurrencyValue(order.totalAmountConverted, currency);
  const shippingAmount =
    order.shippingFeeConverted !== undefined
      ? Number(order.shippingFeeConverted)
      : Math.max(
          0,
          Number(order.totalAmountConverted || 0) -
            items.reduce((sum, i) => sum + Number(i.totalPriceConverted || 0), 0),
        );
  const subtotalAmount = Math.max(
    0,
    Number(order.totalAmountConverted || 0) - shippingAmount,
  );

  const whatsappPaymentLink = `${BUSINESS_INFO.whatsappUrl}?text=${encodeURIComponent(
    `Assalam-o-Alaikum MF Packages, here is my payment screenshot for Order ${orderId}.`,
  )}`;

  const itemRowsHtml = items
    .map((item) => {
      const itemPrice = formatCurrencyValue(item.totalPriceConverted, currency);
      return `<tr>
        <td style="padding:12px 10px;border-bottom:1px solid ${BRAND_COLORS.border};color:${BRAND_COLORS.text};font-weight:600;">
          ${escapeHtml(item.name)}
          <div style="font-size:12px;font-weight:400;color:${BRAND_COLORS.muted};margin-top:2px;">
            Size: ${escapeHtml(item.size || "Standard")}
          </div>
        </td>
        <td align="center" style="padding:12px 10px;border-bottom:1px solid ${BRAND_COLORS.border};color:${BRAND_COLORS.text};white-space:nowrap;">
          ${escapeHtml(String(item.quantity ?? 1))}
        </td>
        <td align="right" style="padding:12px 10px;border-bottom:1px solid ${BRAND_COLORS.border};color:${BRAND_COLORS.text};font-weight:700;white-space:nowrap;">
          ${escapeHtml(itemPrice)}
        </td>
      </tr>`;
    })
    .join("");

  const bankAccountsHtml = BUSINESS_INFO.bankAccounts
    .map(
      (acct) => `<tr>
        <td style="padding:8px 0;border-bottom:1px solid ${BRAND_COLORS.border};">
          <strong style="color:${BRAND_COLORS.dark};">${escapeHtml(acct.bank)}</strong><br />
          <span style="font-size:13px;color:${BRAND_COLORS.muted};">Account Title:</span>
          <strong style="font-size:13px;color:${BRAND_COLORS.text};">${escapeHtml(acct.accountTitle)}</strong><br />
          <span style="font-size:13px;color:${BRAND_COLORS.muted};">Account Number:</span>
          <code style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:14px;font-weight:700;color:${BRAND_COLORS.dark};">${escapeHtml(acct.accountNumber)}</code>
        </td>
      </tr>`,
    )
    .join("");

  const bodyHtml = `
    <p style="margin:0 0 16px 0;">
      Hi <strong>${escapeHtml(customer.fullName || "Valued Customer")}</strong>,
    </p>
    <p style="margin:0 0 20px 0;">
      Thank you for placing your order with ${escapeHtml(BUSINESS_INFO.name)}. We have received your order details and our team is ready to process it once your bank transfer is confirmed.
    </p>

    <!-- Order Reference Box -->
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${BRAND_COLORS.subtleBg};border:1px solid ${BRAND_COLORS.border};border-radius:12px;margin-bottom:24px;">
      <tr>
        <td style="padding:16px 20px;">
          <p style="margin:0;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:${BRAND_COLORS.muted};font-weight:700;">
            Order Reference
          </p>
          <p style="margin:4px 0 0 0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:22px;font-weight:800;color:${BRAND_COLORS.orangeText};">
            ${escapeHtml(orderId)}
          </p>
          <p style="margin:6px 0 0 0;font-size:13px;color:${BRAND_COLORS.muted};">
            Status: <strong style="color:${BRAND_COLORS.warningText};">${escapeHtml(order.status || "Pending Payment Verification")}</strong>
            &nbsp;&middot;&nbsp;
            Total: <strong style="color:${BRAND_COLORS.dark};">${escapeHtml(totalFormatted)}</strong>
          </p>
        </td>
      </tr>
    </table>

    <!-- Order Items Table (Genuine Data Table) -->
    <h2 style="margin:0 0 12px 0;font-size:17px;font-weight:700;color:${BRAND_COLORS.dark};">
      Order Summary
    </h2>
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;border:1px solid ${BRAND_COLORS.border};border-radius:10px;margin-bottom:20px;">
      <thead>
        <tr style="background-color:${BRAND_COLORS.subtleBg};">
          <th scope="col" align="left" style="padding:10px;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:${BRAND_COLORS.muted};border-bottom:1px solid ${BRAND_COLORS.border};">
            Item
          </th>
          <th scope="col" align="center" style="padding:10px;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:${BRAND_COLORS.muted};border-bottom:1px solid ${BRAND_COLORS.border};">
            Qty
          </th>
          <th scope="col" align="right" style="padding:10px;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:${BRAND_COLORS.muted};border-bottom:1px solid ${BRAND_COLORS.border};">
            Total
          </th>
        </tr>
      </thead>
      <tbody>
        ${itemRowsHtml}
      </tbody>
    </table>

    <!-- Totals -->
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-bottom:24px;">
      <tr>
        <td style="padding:4px 0;color:${BRAND_COLORS.muted};font-size:14px;">Subtotal</td>
        <td align="right" style="padding:4px 0;color:${BRAND_COLORS.text};font-size:14px;font-weight:600;">${escapeHtml(formatCurrencyValue(subtotalAmount, currency))}</td>
      </tr>
      <tr>
        <td style="padding:4px 0;color:${BRAND_COLORS.muted};font-size:14px;">Shipping</td>
        <td align="right" style="padding:4px 0;color:${BRAND_COLORS.text};font-size:14px;font-weight:600;">${escapeHtml(formatCurrencyValue(shippingAmount, currency))}</td>
      </tr>
      <tr>
        <td style="padding:10px 0 0 0;border-top:2px solid ${BRAND_COLORS.border};color:${BRAND_COLORS.dark};font-size:16px;font-weight:800;">Grand Total</td>
        <td align="right" style="padding:10px 0 0 0;border-top:2px solid ${BRAND_COLORS.border};color:${BRAND_COLORS.orangeText};font-size:18px;font-weight:800;">${escapeHtml(totalFormatted)}</td>
      </tr>
    </table>

    <!-- Shipping Details -->
    <h2 style="margin:0 0 10px 0;font-size:17px;font-weight:700;color:${BRAND_COLORS.dark};">
      Shipping Information
    </h2>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${BRAND_COLORS.subtleBg};border:1px solid ${BRAND_COLORS.border};border-radius:10px;margin-bottom:24px;">
      <tr>
        <td style="padding:14px 18px;font-size:14px;line-height:1.6;">
          <strong>${escapeHtml(customer.fullName || "")}</strong><br />
          ${escapeHtml(customer.address || "")}<br />
          Phone: ${escapeHtml(customer.phone || "N/A")}<br />
          Email: ${escapeHtml(customer.email || "N/A")}
        </td>
      </tr>
    </table>

    <!-- Bank Transfer Instructions -->
    <h2 style="margin:0 0 10px 0;font-size:17px;font-weight:700;color:${BRAND_COLORS.dark};">
      Next Step: Bank Transfer Instructions
    </h2>
    <p style="margin:0 0 12px 0;font-size:14px;color:${BRAND_COLORS.muted};">
      Please complete your bank transfer using either account below and share your payment screenshot on WhatsApp along with your Order ID (<strong>${escapeHtml(orderId)}</strong>):
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${BRAND_COLORS.warningBg};border:1px solid ${BRAND_COLORS.warningBorder};border-radius:10px;margin-bottom:16px;">
      <tr>
        <td style="padding:14px 18px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
            ${bankAccountsHtml}
          </table>
        </td>
      </tr>
    </table>

    ${renderPrimaryButton(whatsappPaymentLink, `Share Payment Proof on WhatsApp (${orderId})`)}
  `;

  const subject = `Order Confirmed: ${orderId} — MF Packages`;

  const html = renderEmailLayout({
    title: subject,
    preheader: `We received your order ${orderId} (${totalFormatted}). View summary & bank transfer details.`,
    badgeText: "Order Confirmed",
    heading: "Thank you for your order!",
    subheading: `Order ${orderId} has been received and is awaiting bank transfer confirmation.`,
    bodyHtml,
    footerNote:
      "Need to update your shipping details or packaging requirements? Simply reply to this email and our team will assist you.",
  });

  const textItems = items
    .map(
      (item) =>
        `- ${item.name} (Size: ${item.size || "Standard"}) x ${item.quantity} = ${formatCurrencyValue(
          item.totalPriceConverted,
          currency,
        )}`,
    )
    .join("\n");

  const textBanks = BUSINESS_INFO.bankAccounts
    .map(
      (acct) =>
        `* ${acct.bank} — Title: ${acct.accountTitle}, Account #: ${acct.accountNumber}`,
    )
    .join("\n");

  const text = [
    `MF PACKAGES — ORDER CONFIRMATION`,
    `Order Reference: ${orderId}`,
    `Status: ${order.status || "Pending"}`,
    ``,
    `Hi ${customer.fullName || "Valued Customer"},`,
    `Thank you for your order with MF Packages! Here is your summary:`,
    ``,
    `ITEMS:`,
    textItems,
    ``,
    `Subtotal: ${formatCurrencyValue(subtotalAmount, currency)}`,
    `Shipping: ${formatCurrencyValue(shippingAmount, currency)}`,
    `Grand Total: ${totalFormatted}`,
    ``,
    `SHIPPING DETAILS:`,
    `${customer.fullName || ""}`,
    `${customer.address || ""}`,
    `Phone: ${customer.phone || "N/A"}`,
    `Email: ${customer.email || "N/A"}`,
    ``,
    `NEXT STEP — BANK TRANSFER:`,
    textBanks,
    ``,
    `Share your payment screenshot on WhatsApp (${BUSINESS_INFO.phone}) with Order ID ${orderId}:`,
    whatsappPaymentLink,
    ``,
    `Questions? Reply to this email or contact ${BUSINESS_INFO.supportEmail}.`,
  ].join("\n");

  return { subject, html, text };
}

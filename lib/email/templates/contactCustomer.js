import { BRAND_COLORS, BUSINESS_INFO } from "../config";
import { escapeHtml } from "../../security/validation";
import { renderEmailLayout, renderPrimaryButton } from "./layout";

/**
 * Builds the customer inquiry acknowledgment email with Message ID (HTML + plain text).
 */
export function buildContactCustomerEmail(contact) {
  const messageId = contact.messageId || "MFQ-INQUIRY";
  const safeMessageHtml = escapeHtml(contact.message || "").replace(/\n/g, "<br />");
  const receivedAt = contact.createdAt
    ? new Date(contact.createdAt).toLocaleString("en-PK", {
        timeZone: "Asia/Karachi",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : new Date().toLocaleString("en-PK", {
        timeZone: "Asia/Karachi",
        dateStyle: "medium",
        timeStyle: "short",
      });

  const whatsappFollowUp = `${BUSINESS_INFO.whatsappUrl}?text=${encodeURIComponent(
    `Hi MF Packages, I'm following up on my website inquiry (${messageId}) regarding "${contact.subject || "Packaging"}".`,
  )}`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;">
      Hi <strong>${escapeHtml(contact.name || "there")}</strong>,
    </p>
    <p style="margin:0 0 20px 0;">
      Thank you for reaching out to ${escapeHtml(BUSINESS_INFO.name)}. We have received your inquiry and logged it under the reference ID below. Our packaging team will review your request and respond shortly (typically within 1 business day).
    </p>

    <!-- Message Reference Card -->
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${BRAND_COLORS.successBg};border:1px solid ${BRAND_COLORS.successBorder};border-radius:12px;margin-bottom:24px;">
      <tr>
        <td style="padding:16px 20px;">
          <p style="margin:0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:${BRAND_COLORS.successText};">
            Inquiry Message ID
          </p>
          <p style="margin:4px 0 0 0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:22px;font-weight:800;color:${BRAND_COLORS.dark};">
            ${escapeHtml(messageId)}
          </p>
          <p style="margin:6px 0 0 0;font-size:13px;color:${BRAND_COLORS.muted};">
            Received: ${escapeHtml(receivedAt)} (PKT)
          </p>
        </td>
      </tr>
    </table>

    <!-- Query Copy -->
    <h2 style="margin:0 0 10px 0;font-size:17px;font-weight:700;color:${BRAND_COLORS.dark};">
      Summary of Your Inquiry
    </h2>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${BRAND_COLORS.subtleBg};border:1px solid ${BRAND_COLORS.border};border-radius:10px;margin-bottom:24px;">
      <tr>
        <td style="padding:16px 20px;font-size:14px;line-height:1.65;">
          <p style="margin:0 0 8px 0;">
            <strong style="color:${BRAND_COLORS.dark};">Subject:</strong> ${escapeHtml(contact.subject || "General Inquiry")}
          </p>
          ${
            contact.phone
              ? `<p style="margin:0 0 8px 0;"><strong style="color:${BRAND_COLORS.dark};">Phone:</strong> ${escapeHtml(contact.phone)}</p>`
              : ""
          }
          <p style="margin:0 0 6px 0;">
            <strong style="color:${BRAND_COLORS.dark};">Your Message:</strong>
          </p>
          <p style="margin:0;padding:12px 14px;background-color:${BRAND_COLORS.surfaceBg};border-left:3px solid ${BRAND_COLORS.orange};border-radius:6px;color:${BRAND_COLORS.text};">
            ${safeMessageHtml}
          </p>
        </td>
      </tr>
    </table>

    <p style="margin:0 0 12px 0;font-size:14px;color:${BRAND_COLORS.muted};">
      Need an urgent quote or want to share custom artwork / pouch dimensions right away? You can reply to this email or message us directly on WhatsApp with your Message ID <strong>${escapeHtml(messageId)}</strong>.
    </p>

    ${renderPrimaryButton(whatsappFollowUp, `Chat on WhatsApp (${messageId})`)}
  `;

  const subject = `We received your inquiry [${messageId}]: ${contact.subject || "MF Packages"}`;

  const html = renderEmailLayout({
    title: subject,
    preheader: `Inquiry ${messageId} received — our packaging team will get back to you shortly.`,
    badgeText: "Inquiry Received",
    heading: "We've received your message",
    subheading: `Reference ID: ${messageId}`,
    bodyHtml,
    footerNote:
      "Please keep your Message ID handy if you follow up via phone or WhatsApp.",
  });

  const text = [
    `MF PACKAGES — INQUIRY CONFIRMATION`,
    `Message ID: ${messageId}`,
    `Received: ${receivedAt} (PKT)`,
    ``,
    `Hi ${contact.name || "there"},`,
    `Thank you for contacting MF Packages. We have received your inquiry and will respond shortly.`,
    ``,
    `YOUR INQUIRY DETAILS:`,
    `Subject: ${contact.subject || "General Inquiry"}`,
    contact.phone ? `Phone: ${contact.phone}` : "",
    `Message:`,
    `${contact.message || ""}`,
    ``,
    `Need an urgent quote? Reply to this email or message us on WhatsApp (${BUSINESS_INFO.phone}) with your Message ID ${messageId}:`,
    whatsappFollowUp,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

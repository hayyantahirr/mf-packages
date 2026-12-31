import { BRAND_COLORS, BUSINESS_INFO } from "../config";
import { escapeHtml } from "../../security/validation";
import { renderEmailLayout, renderPrimaryButton } from "./layout";

/**
 * Builds the admin notification email for a new website inquiry (HTML + plain text).
 */
export function buildContactAdminEmail(contact) {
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

  const replyHref = contact.email
    ? `mailto:${contact.email}?subject=${encodeURIComponent(
        `Re: [${messageId}] ${contact.subject || "Your MF Packages Inquiry"}`,
      )}`
    : BUSINESS_INFO.websiteUrl;

  const bodyHtml = `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${BRAND_COLORS.warningBg};border:1px solid ${BRAND_COLORS.warningBorder};border-radius:12px;margin-bottom:24px;">
      <tr>
        <td style="padding:16px 20px;">
          <p style="margin:0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:${BRAND_COLORS.warningText};">
            New Website Inquiry
          </p>
          <p style="margin:4px 0 0 0;font-size:20px;font-weight:800;color:${BRAND_COLORS.dark};">
            ${escapeHtml(contact.subject || "General Inquiry")}
          </p>
          <p style="margin:6px 0 0 0;font-size:13px;color:${BRAND_COLORS.muted};">
            Message ID: <strong style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:${BRAND_COLORS.dark};">${escapeHtml(messageId)}</strong>
            &nbsp;&middot;&nbsp;
            ${escapeHtml(receivedAt)} (PKT)
          </p>
        </td>
      </tr>
    </table>

    <!-- Sender Info -->
    <h2 style="margin:0 0 10px 0;font-size:17px;font-weight:700;color:${BRAND_COLORS.dark};">
      Sender Details
    </h2>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${BRAND_COLORS.subtleBg};border:1px solid ${BRAND_COLORS.border};border-radius:10px;margin-bottom:24px;">
      <tr>
        <td style="padding:16px 20px;font-size:14px;line-height:1.7;">
          <strong>Name:</strong> ${escapeHtml(contact.name || "N/A")}<br />
          <strong>Email:</strong> ${escapeHtml(contact.email || "N/A")}<br />
          <strong>Phone:</strong> ${escapeHtml(contact.phone || "Not provided")}
          ${
            contact.firestoreDocId
              ? `<br /><strong>Firestore Doc ID:</strong> <code style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;">${escapeHtml(contact.firestoreDocId)}</code>`
              : ""
          }
        </td>
      </tr>
    </table>

    <!-- Full Query -->
    <h2 style="margin:0 0 10px 0;font-size:17px;font-weight:700;color:${BRAND_COLORS.dark};">
      Inquiry Message
    </h2>
    <div style="padding:18px 20px;background-color:${BRAND_COLORS.surfaceBg};border:1px solid ${BRAND_COLORS.border};border-left:4px solid ${BRAND_COLORS.orange};border-radius:10px;font-size:15px;line-height:1.7;color:${BRAND_COLORS.text};margin-bottom:20px;">
      ${safeMessageHtml}
    </div>

    ${
      contact.email
        ? renderPrimaryButton(replyHref, `Reply to ${contact.name || "Sender"}`)
        : ""
    }
    <p style="margin:8px 0 0 0;font-size:13px;color:${BRAND_COLORS.muted};">
      Reply-To is set directly to the sender's email address for one-click replies.
    </p>
  `;

  const subject = `[New Inquiry ${messageId}] ${contact.subject || "Website Query"} — ${contact.name || "Visitor"}`;

  const html = renderEmailLayout({
    title: subject,
    preheader: `${contact.name || "A visitor"} sent an inquiry: ${contact.subject || "Website Query"} (${messageId}).`,
    badgeText: "New Query",
    heading: `New Inquiry (${messageId})`,
    subheading: `Submitted via the mfpackages.com contact form.`,
    bodyHtml,
    footerNote: "This is an automated lead notification for MF Packages administrators.",
  });

  const text = [
    `NEW WEBSITE INQUIRY — MF PACKAGES`,
    `Message ID: ${messageId}`,
    `Received: ${receivedAt} (PKT)`,
    contact.firestoreDocId ? `Firestore Doc ID: ${contact.firestoreDocId}` : "",
    ``,
    `SENDER DETAILS:`,
    `Name: ${contact.name || "N/A"}`,
    `Email: ${contact.email || "N/A"}`,
    `Phone: ${contact.phone || "Not provided"}`,
    ``,
    `SUBJECT:`,
    `${contact.subject || "General Inquiry"}`,
    ``,
    `MESSAGE:`,
    `${contact.message || ""}`,
    ``,
    `Reply directly to this email to respond to ${contact.email || "the sender"}.`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

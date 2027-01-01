import { NextResponse } from "next/server";
import { getAdminEmails, getSupportReplyTo } from "@/lib/email/config";
import { sendEmail } from "@/lib/email/mailer";
import { buildMonthlyReportEmail } from "@/lib/email/templates/monthlyReport";
import { collectMonthlyReportData } from "@/lib/analytics/monthlyReportData";
import {
  buildRateLimitExceededResponse,
  buildRateLimitHeaders,
  checkRateLimit,
} from "@/lib/security/rateLimit";
import {
  extractClientContext,
  isSafeTimingEqual,
} from "@/lib/security/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/cron/monthly-report
 * Triggered automatically by Vercel Cron on the 1st of every month (04:00 UTC / 09:00 PKT).
 *
 * Authentication:
 *   Authorization: Bearer <CRON_SECRET>   (automatically sent by Vercel Cron)
 *   or header x-cron-secret: <CRON_SECRET>
 *
 * Optional query params for manual admin verification:
 *   ?dryRun=true       Collect metrics and return JSON without sending email
 *   ?month=YYYY-MM     Generate report for a specific calendar month
 *   ?fresh=true        Bypass the 24h idempotency key for manual re-test sends
 */
export async function GET(request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    console.error("[MonthlyReport] CRON_SECRET environment variable is not configured.");
    return NextResponse.json(
      { error: "Cron endpoint is not configured." },
      { status: 500 },
    );
  }

  const clientContext = extractClientContext(request);
  const rateLimit = await checkRateLimit("cronIp", clientContext.ip, clientContext);
  if (!rateLimit.success) {
    return buildRateLimitExceededResponse(rateLimit, "Cron rate limit exceeded.");
  }

  const authHeader = request.headers.get("authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerToken = (request.headers.get("x-cron-secret") || "").trim();
  const providedSecret = bearerToken || headerToken;

  if (!isSafeTimingEqual(providedSecret, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get("month");
  const dryRun = searchParams.get("dryRun") === "true";
  const fresh = searchParams.get("fresh") === "true";

  const reportData = await collectMonthlyReportData(monthParam);

  if (dryRun) {
    return NextResponse.json(
      {
        ok: true,
        dryRun: true,
        recipients: getAdminEmails(),
        report: reportData,
      },
      { status: 200, headers: buildRateLimitHeaders(rateLimit) },
    );
  }

  const emailContent = buildMonthlyReportEmail(reportData);
  const adminRecipients = getAdminEmails();

  const idempotencyKey = fresh
    ? `monthly-report/${reportData.period.key}/test-${Date.now()}`
    : `monthly-report/${reportData.period.key}`;

  const sendResult = await sendEmail(
    {
      to: adminRecipients,
      replyTo: getSupportReplyTo(),
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
      tags: [
        { name: "category", value: "monthly-report" },
        { name: "period", value: reportData.period.key },
      ],
    },
    { idempotencyKey },
  );

  return NextResponse.json(
    {
      ok: sendResult.ok,
      emailId: sendResult.id || null,
      error: sendResult.ok ? null : sendResult.error,
      period: reportData.period.key,
      recipients: adminRecipients,
      sources: {
        firestore: reportData.firestore.ok,
        ga4: reportData.ga4.ok,
        gsc: reportData.gsc.ok,
      },
    },
    {
      status: sendResult.ok ? 200 : 502,
      headers: buildRateLimitHeaders(rateLimit),
    },
  );
}

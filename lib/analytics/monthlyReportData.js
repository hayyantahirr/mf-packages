import { getMonthlyFirestoreMetrics } from "./firestoreMetrics";
import { getMonthlyGa4Metrics } from "./ga4Metrics";
import { getMonthlyGscMetrics } from "./gscMetrics";

function formatIsoDate(year, monthIndexZeroBased, day) {
  const yyyy = String(year);
  const mm = String(monthIndexZeroBased + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getMonthBounds(year, monthIndexZeroBased) {
  const start = new Date(Date.UTC(year, monthIndexZeroBased, 1, 0, 0, 0, 0));
  const nextMonthStart = new Date(Date.UTC(year, monthIndexZeroBased + 1, 1, 0, 0, 0, 0));
  const lastDayOfMonth = new Date(nextMonthStart.getTime() - 1);

  const label = start.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return {
    key: `${year}-${String(monthIndexZeroBased + 1).padStart(2, "0")}`,
    label,
    startDate: formatIsoDate(year, monthIndexZeroBased, 1),
    endDate: formatIsoDate(
      lastDayOfMonth.getUTCFullYear(),
      lastDayOfMonth.getUTCMonth(),
      lastDayOfMonth.getUTCDate(),
    ),
    startTimestampMs: start.getTime(),
    endExclusiveTimestampMs: nextMonthStart.getTime(),
  };
}

/**
 * Computes the target reporting month (defaults to the previous completed calendar month)
 * alongside the prior month for month-over-month comparisons.
 *
 * @param {string|null} monthParam Optional "YYYY-MM" override for manual testing/backfills.
 */
export function getReportingPeriod(monthParam = null) {
  let targetYear;
  let targetMonthIndex; // 0-11

  if (monthParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
    const [y, m] = monthParam.split("-").map(Number);
    targetYear = y;
    targetMonthIndex = m - 1;
  } else {
    const now = new Date();
    const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    targetYear = prev.getUTCFullYear();
    targetMonthIndex = prev.getUTCMonth();
  }

  const prevDate = new Date(Date.UTC(targetYear, targetMonthIndex - 1, 1));
  const current = getMonthBounds(targetYear, targetMonthIndex);
  const previous = getMonthBounds(prevDate.getUTCFullYear(), prevDate.getUTCMonth());

  return {
    key: current.key,
    label: current.label,
    startDate: current.startDate,
    endDate: current.endDate,
    startTimestampMs: current.startTimestampMs,
    endExclusiveTimestampMs: current.endExclusiveTimestampMs,
    previousKey: previous.key,
    previousLabel: previous.label,
    previousStartDate: previous.startDate,
    previousEndDate: previous.endDate,
    previousStartTimestampMs: previous.startTimestampMs,
    previousEndExclusiveTimestampMs: previous.endExclusiveTimestampMs,
  };
}

/**
 * Aggregates Firestore, GA4, and Google Search Console metrics in parallel.
 * Each source fails gracefully so a single unconfigured service never blocks the report.
 */
export async function collectMonthlyReportData(monthParam = null) {
  const period = getReportingPeriod(monthParam);

  const [firestore, ga4, gsc] = await Promise.all([
    getMonthlyFirestoreMetrics(period),
    getMonthlyGa4Metrics(period),
    getMonthlyGscMetrics(period),
  ]);

  return {
    generatedAt: new Date().toISOString(),
    period,
    firestore,
    ga4,
    gsc,
  };
}

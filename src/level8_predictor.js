function hourOfDay(ts) {
  return new Date(ts).getHours();
}

function weekdayIndex(ts) {
  // 0 = Sunday ... 6 = Saturday
  return new Date(ts).getDay();
}

function safeAvg(arr) {
  if (!Array.isArray(arr)) return null;
  const nums = arr.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

/**
 * Level 8 — Predictive Intelligence (v0)
 * Uses Level 4 heatmap averages to forecast:
 * - predicted focus right now (current hour)
 * - predicted focus next hour
 *
 * @param {{
 *  heatmapAvg7x24: Array<Array<number|null>>,
 *  nowTs: number
 * }} input
 */
export function predictFocusFromHeatmap({ heatmapAvg7x24, nowTs }) {
  if (!Array.isArray(heatmapAvg7x24)) return { predictedNow: null, predictedNextHour: null };
  const wd = weekdayIndex(nowTs);
  const h = hourOfDay(nowTs);
  const row = heatmapAvg7x24[wd] || [];

  const predictedNow = typeof row[h] === 'number' ? row[h] : null;
  const nextHour = (h + 1) % 24;
  const predictedNextHour = typeof row[nextHour] === 'number' ? row[nextHour] : null;

  // If weekday row missing, fallback to overall hour averages if available.
  return { predictedNow, predictedNextHour };
}

/**
 * A simple “rest suggestion” based on predictedNextHour dropping below a threshold.
 */
export function suggestBreakFromPrediction({ predictedNextHour }) {
  if (typeof predictedNextHour !== 'number') return null;
  if (predictedNextHour <= 45) return 'Consider a short break before the next hour; keep it small (micro 2–5 mins)';
  if (predictedNextHour <= 55) return 'If you feel fatigue, do a brief reset (refresh 7–12 mins)';
  return null;
}


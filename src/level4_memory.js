import { classifyWebsite } from './website-intel.js';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function weekdayIndex(ts) {
  // 0 = Sunday ... 6 = Saturday
  return new Date(ts).getDay();
}

function hourOfDay(ts) {
  return new Date(ts).getHours();
}

/**
 * Level 4 — Behavioral Memory
 * Builds:
 * - Focus heatmap (weekday x hour) from focusScore events
 * - Hourly/weekday averages
 * - Website behavior from tabDuration events
 *
 * @param {{
 *   focusEvents: Array<{ ts:number, score:number }>,
 *   tabDurationEvents: Array<{ ts:number, domain:string, url?:string|null, durationMs?:number }>
 * }} input
 */
export function computeBehavioralMemory({ focusEvents, tabDurationEvents }) {
  const HEATMAP_WD = 7;
  const HEATMAP_H = 24;

  const sum = Array.from({ length: HEATMAP_WD }, () => Array(HEATMAP_H).fill(0));
  const count = Array.from({ length: HEATMAP_WD }, () => Array(HEATMAP_H).fill(0));

  for (const ev of focusEvents) {
    if (!Number.isFinite(ev?.score) || !Number.isFinite(ev?.ts)) continue;
    const wd = weekdayIndex(ev.ts);
    const h = hourOfDay(ev.ts);
    sum[wd][h] += ev.score;
    count[wd][h] += 1;
  }

  const heatmapAvg = Array.from({ length: HEATMAP_WD }, (_, wd) =>
    Array.from({ length: HEATMAP_H }, (_, h) => (count[wd][h] ? sum[wd][h] / count[wd][h] : null))
  );

  const weekdayAvg = Array.from({ length: HEATMAP_WD }, (_, wd) => {
    let s = 0;
    let c = 0;
    for (let h = 0; h < HEATMAP_H; h++) {
      s += sum[wd][h];
      c += count[wd][h];
    }
    return c ? s / c : null;
  });

  const hourlyOverallAvg = Array.from({ length: HEATMAP_H }, (_, h) => {
    let s = 0;
    let c = 0;
    for (let wd = 0; wd < HEATMAP_WD; wd++) {
      s += sum[wd][h];
      c += count[wd][h];
    }
    return c ? s / c : null;
  });

  const categoryMs = {
    deepWork: 0,
    learning: 0,
    neutral: 0,
    distracting: 0
  };

  const domainNegativeMs = {};
  for (const ev of tabDurationEvents) {
    const domain = ev?.domain;
    if (!domain || domain === 'unknown') continue;
    const durationMs = Number.isFinite(ev?.durationMs) ? ev.durationMs : 0;
    if (durationMs <= 0) continue;

    const { category, weight } = classifyWebsite({ domain, url: ev?.url || undefined });
    if (categoryMs[category] !== undefined) categoryMs[category] += durationMs;

    // “Distraction domains” = negative or distracting category.
    if (category === 'distracting' || weight <= -1) {
      domainNegativeMs[domain] = (domainNegativeMs[domain] || 0) + durationMs;
    }
  }

  const totalMs = Object.values(categoryMs).reduce((a, b) => a + b, 0) || 1;
  const categoryRatios = Object.fromEntries(
    Object.entries(categoryMs).map(([k, v]) => [k, clamp(v / totalMs, 0, 1)])
  );

  const topDistractionDomains = Object.entries(domainNegativeMs)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([domain, ms]) => ({ domain, ms }));

  return {
    generatedAt: Date.now(),
    heatmapAvg,
    weekdayAvg,
    hourlyOverallAvg,
    websiteBehavior: {
      categoryMs,
      categoryRatios,
      topDistractionDomains
    }
  };
}


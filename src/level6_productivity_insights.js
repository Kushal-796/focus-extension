function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function hourRangeString(startHour, endHour) {
  const fmt = (h) => String(h).padStart(2, '0') + ':00';
  return `${fmt(startHour)}–${fmt(endHour % 24)}`;
}

/**
 * Level 6 — Productivity Intelligence
 * Computes:
 * - Best focus window for the current day based on heatmapAvg[hour]
 * - Biggest distractions from negative-category domains
 * - Heatmap slice for rendering
 */
export function computeBestWindowFromHeatmap({ heatmap24, windowHours = 2 }) {
  if (!Array.isArray(heatmap24) || heatmap24.length !== 24) {
    return { startHour: null, endHour: null, avg: null };
  }

  const h = heatmap24.map((v) => (typeof v === 'number' ? v : null));
  const valid = h.some((x) => typeof x === 'number');
  if (!valid) return { startHour: null, endHour: null, avg: null };

  // Choose best contiguous window (no wrap for simplicity; wrap is optional later)
  let bestStart = 0;
  let bestAvg = -Infinity;
  for (let start = 0; start <= 24 - windowHours; start++) {
    let s = 0;
    let c = 0;
    for (let i = 0; i < windowHours; i++) {
      const v = h[start + i];
      if (typeof v === 'number') {
        s += v;
        c += 1;
      }
    }
    if (c === 0) continue;
    const avg = s / c;
    if (avg > bestAvg) {
      bestAvg = avg;
      bestStart = start;
    }
  }

  const end = bestStart + windowHours;
  return { startHour: bestStart, endHour: end % 24, avg: bestAvg };
}

export function buildHeatmapSlice({ heatmapAvg7x24, weekday }) {
  const slice = heatmapAvg7x24?.[weekday];
  if (!Array.isArray(slice) || slice.length !== 24) return Array.from({ length: 24 }, () => null);
  return slice.map((v) => (typeof v === 'number' ? clamp(v, 0, 100) : null));
}

export function buildTopDistractions({ topDistractionDomains, limit = 5 }) {
  if (!Array.isArray(topDistractionDomains)) return [];
  return topDistractionDomains.slice(0, limit).map((d) => ({
    domain: d.domain,
    ms: d.ms
  }));
}

export function formatBestWindow({ bestWindow }) {
  if (bestWindow?.startHour == null || bestWindow?.endHour == null) return '--';
  return hourRangeString(bestWindow.startHour, bestWindow.endHour);
}


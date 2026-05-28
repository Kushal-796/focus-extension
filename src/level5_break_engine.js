function computeTrend(scoreHistory) {
  if (!Array.isArray(scoreHistory) || scoreHistory.length < 5) return 0;
  const recent = scoreHistory.slice(-6); // small window
  const first = recent[0]?.score ?? 0;
  const last = recent[recent.length - 1]?.score ?? 0;
  return last - first;
}

/**
 * Level 5 — Break Engine
 * Decides when to nudge the user with a short break based on:
 * - current focus score
 * - recent focus trend (dropping = fatigue)
 * - switching intensity
 * - idle state
 * - website category (optional signal)
 */
export function decideBreak({
  currentScore,
  scoreHistory,
  switchRate,
  idle,
  websiteCategory,
  websiteQuality,
  predictedNextFocus
}) {
  if (idle) return { kind: null, reason: 'idle' };

  const trendDelta = computeTrend(scoreHistory);
  const isLikelyFatigued = trendDelta <= -10;
  const highSwitching = switchRate >= 4;

  // If predicted next focus is even worse, be more proactive.
  const predictedBad = typeof predictedNextFocus === 'number' ? predictedNextFocus <= 45 : false;

  // High severity: very low current focus and/or strong fatigue.
  if (currentScore <= 35 && (isLikelyFatigued || predictedBad || highSwitching)) {
    return { kind: 'recovery', durationMinutes: 20, reason: 'recovery_needed' };
  }

  // Medium: low-to-mid score and disruption signals.
  if (currentScore <= 55 && (highSwitching || isLikelyFatigued || websiteCategory === 'distracting')) {
    return { kind: 'refresh', durationMinutes: 10, reason: 'refresh_needed' };
  }

  // Mild: trending down, but not yet severe.
  if (currentScore <= 65 && isLikelyFatigued) {
    return { kind: 'micro', durationMinutes: 4, reason: 'micro_break' };
  }

  // Optional: if next hour predicted is low but current is okay, micro nudge.
  if (predictedBad && currentScore > 50) {
    return { kind: 'micro', durationMinutes: 3, reason: 'preemptive_micro' };
  }

  return { kind: null, reason: 'no_break' };
}


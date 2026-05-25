// computeFocusScore(inputs)
// inputs: {
//   sessionContinuityMinutes: number,
//   websiteQuality: number ([-2 .. 2]),
//   switchRate: number (switches per minute),
//   idle: boolean,
//   stability: number [0..1]
// }

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function normalizeSession(mins) { return 1 - Math.exp(-mins / 20); }
function normalizeWebsiteQuality(q) { return clamp((q + 2) / 4, 0, 1); }
function normalizeSwitchRate(r) { return clamp(1 - Math.tanh(r / 3), 0, 1); }
function normalizeIdle(idle) { return idle ? 0 : 1; }

function computeFocusScore(inputs) {
  const w = {
    continuity: 0.25,
    website: 0.2,
    switching: 0.25,
    idle: 0.15,
    stability: 0.15
  };

  const sContinuity = normalizeSession(inputs.sessionContinuityMinutes || 0);
  const sWebsite = normalizeWebsiteQuality(inputs.websiteQuality || 0);
  const sSwitch = normalizeSwitchRate(inputs.switchRate || 0);
  const sIdle = normalizeIdle(inputs.idle);
  const sStability = clamp(inputs.stability || 0, 0, 1);

  const raw = (
    w.continuity * sContinuity +
    w.website * sWebsite +
    w.switching * sSwitch +
    w.idle * sIdle +
    w.stability * sStability
  );

  // scale to 0-100 and apply smoothing
  const score = Math.round(clamp(raw * 100, 0, 100));
  return score;
}

// Expose in worker/global scope
if (typeof globalThis !== 'undefined') {
  globalThis.computeFocusScore = computeFocusScore;
}

// CommonJS export for unit tests / node environment
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { computeFocusScore };
}

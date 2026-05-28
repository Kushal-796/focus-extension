import { classifyWebsite } from './website-intel.js';

function titleCase(s) {
  return (s || '').replace(/(^\w|\s\w)/g, (m) => m.toUpperCase());
}

/**
 * Level 7 — Task Intelligence (v0)
 * For now we suggest a “task type” based on:
 * - current website category (deepWork/learning/distracting)
 * - session category (from Level 3) if available
 */
export function suggestTask({
  websiteCategory,
  websiteQuality,
  sessionCategory
} = {}) {
  // Use session category as a stronger signal if present.
  if (sessionCategory === 'Distracted') {
    return 'Refocus: open a deep-work timer (2–5 mins) and start with the smallest next step';
  }
  if (sessionCategory === 'Exhausted') {
    return 'Recovery: do a short break (15–25 mins), then return to a learning block';
  }

  if (websiteCategory === 'deepWork') {
    return 'Deep Work: continue the current work session (React/DSA/Compiler-style tasks)';
  }
  if (websiteCategory === 'learning') {
    return 'Learning Block: study/implement (tutorials, docs, problem-solving)';
  }
  if (websiteCategory === 'distracting') {
    return 'Drift detected: switch back to a deep-work tab within 30–60 seconds';
  }

  // Neutral fallback
  if (typeof websiteQuality === 'number' && websiteQuality < 0) {
    return 'Neutral-to-distracting: pick one task and avoid switching';
  }
  return 'Maintain focus: keep one tab active and minimize switching';
}

export function suggestTaskFromCurrentDomain({ domain, url, sessionCategory } = {}) {
  const classified = classifyWebsite({ domain, url });
  return suggestTask({
    websiteCategory: classified.category,
    websiteQuality: classified.weight,
    sessionCategory
  });
}


const { computeFocusScore } = require('../src/scoring');

test('computeFocusScore returns value in 0-100', () => {
  const inputs = {
    sessionContinuityMinutes: 45,
    websiteQuality: 1.0,
    switchRate: 0.5,
    idle: false,
    stability: 0.9
  };
  const score = computeFocusScore(inputs);
  expect(score).toBeGreaterThanOrEqual(0);
  expect(score).toBeLessThanOrEqual(100);
});

test('low focus when idle and high switch rate', () => {
  const inputs = {
    sessionContinuityMinutes: 1,
    websiteQuality: -1.0,
    switchRate: 10,
    idle: true,
    stability: 0.1
  };
  const score = computeFocusScore(inputs);
  expect(score).toBeLessThan(40);
});

test('high focus for productive session', () => {
  const inputs = {
    sessionContinuityMinutes: 60,
    websiteQuality: 1.0,
    switchRate: 0.2,
    idle: false,
    stability: 0.95
  };
  const score = computeFocusScore(inputs);
  expect(score).toBeGreaterThan(70);
});

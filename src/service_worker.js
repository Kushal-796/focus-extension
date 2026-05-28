import DB from './db.js';
import './scoring.js';
import FirebaseSync from './firebase_sync.js';
import { classifyWebsite } from './website-intel.js';
import { computeBehavioralMemory } from './level4_memory.js';
import { decideBreak } from './level5_break_engine.js';
import {
  computeBestWindowFromHeatmap,
  buildHeatmapSlice,
  buildTopDistractions,
  formatBestWindow
} from './level6_productivity_insights.js';
import { suggestTaskFromCurrentDomain } from './level7_task_intel.js';
import { predictFocusFromHeatmap, suggestBreakFromPrediction } from './level8_predictor.js';

const STORAGE_USER_KEY = 'focus_user';

const STATE = {
  lastActive: null,
  currentScore: 100,
  lastMetrics: { sessionMinutes: 0, tabSwitches: 0 },
  activeTab: null, // { tabId, domain, url, startedAt }
  scoreHistory: [], // [{ ts, score }]
  session: null, // { id, startTime, lastUpdatedAt, avgFocus, focusCategory }
  behavioralMemory: null, // { heatmapAvg, weekdayAvg, hourlyOverallAvg, websiteBehavior, ... }
  behavioralMemoryUpdatedAt: 0,
  lastBreakAt: 0,
  breakContext: null // { kind, durationMinutes, reason, scheduledAt, endsAt }
};

async function seedDefaults() {
  await DB.init();
  chrome.alarms.create('heartbeat', { periodInMinutes: 1 });
  // Level 4: behavioral memory refresh (compute heatmap + patterns from recent history)
  chrome.alarms.create('memory_refresh', { periodInMinutes: 360 });
  await initSyncFromStorage();
  await initSession();
  // Build a first memory snapshot eagerly (so popup has insights quickly)
  await ensureBehavioralMemory(true);
}

async function initSession() {
  if (STATE.session?.id) return;
  const startTime = Date.now();
  const id = await DB.createSession({
    startTime,
    endTime: null,
    avgFocus: null,
    switches: 0,
    focusCategory: null,
    focusStability: null,
    distractions: 0,
    createdAt: startTime
  });
  STATE.session = { id, startTime, lastUpdatedAt: startTime, avgFocus: null, focusCategory: null };
  await DB.recordEvent({ ts: startTime, type: 'sessionStart', sessionId: id });
}

function classifySessionQuality(metrics) {
  const { avgScore, switchRate, stability, websiteQuality } = metrics;
  if (avgScore >= 80 && switchRate <= 1.2 && websiteQuality >= 1) return 'Deep Work';
  if (avgScore >= 65 && stability >= 0.7) return 'Moderate';
  if (avgScore <= 45 || switchRate >= 4) return 'Distracted';
  if (avgScore <= 55 && stability <= 0.4) return 'Exhausted';
  return 'Moderate';
}

async function initSyncFromStorage() {
  const stored = await chrome.storage.local.get(STORAGE_USER_KEY);
  const user = stored[STORAGE_USER_KEY];
  if (user) await FirebaseSync.init(user);
  else await FirebaseSync.disable();
}

function extractDomain(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return 'unknown';
  }
}

async function handleTabActivated(activeInfo) {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    const domain = extractDomain(tab.url || '');
    const now = Date.now();

    // Close previous active tab duration (Level 0 foundation for Level 2+3)
    if (STATE.activeTab?.startedAt && STATE.activeTab.domain) {
      const durationMs = Math.max(0, now - STATE.activeTab.startedAt);
      await DB.recordEvent({
        ts: now,
        type: 'tabDuration',
        fromTabId: STATE.activeTab.tabId,
        domain: STATE.activeTab.domain,
        url: STATE.activeTab.url || null,
        openedAt: STATE.activeTab.startedAt,
        closedAt: now,
        durationMs
      });
    }

    // Record a tab switch edge
    if (STATE.activeTab?.domain && STATE.activeTab.domain !== domain) {
      await DB.recordEvent({
        ts: now,
        type: 'tabSwitch',
        fromDomain: STATE.activeTab.domain,
        toDomain: domain
      });
    }

    STATE.activeTab = { tabId: activeInfo.tabId, domain, url: tab.url || '', startedAt: now };
    const ev = { ts: now, type: 'tabActivated', tabId: activeInfo.tabId, domain, url: tab.url || '' };
    await DB.recordEvent(ev);
    STATE.lastActive = ev;
  } catch (e) {
    console.warn('handleTabActivated', e);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  seedDefaults();
  seedDomainWeights();
});

chrome.runtime.onStartup.addListener(() => {
  seedDefaults();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[STORAGE_USER_KEY]) return;
  const user = changes[STORAGE_USER_KEY].newValue || null;
  if (user) FirebaseSync.init(user);
  else FirebaseSync.disable();
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  handleTabActivated(activeInfo);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete') {
    const domain = extractDomain(tab.url || '');
    DB.recordEvent({ ts: Date.now(), type: 'tabUpdated', tabId, domain });
  }
});

chrome.windows.onFocusChanged.addListener((winId) => {
  const focused = winId !== chrome.windows.WINDOW_ID_NONE;
  DB.recordEvent({ ts: Date.now(), type: 'windowFocus', focused });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'heartbeat') await onHeartbeat();
  if (alarm.name === 'memory_refresh') await ensureBehavioralMemory(true);
  if (alarm.name === 'break_reminder') await onBreakReminder();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const handle = async () => {
    switch (msg?.type) {
      case 'getCurrentScore':
        return { score: STATE.currentScore, metrics: STATE.lastMetrics };
      case 'getDashboard':
        return await getDashboardPayload();
      case 'tagDomain':
        await DB.setDomainTag(msg.domain, msg.tag);
        return { ok: true };
      case 'authChanged':
        if (msg.user) {
          await chrome.storage.local.set({ [STORAGE_USER_KEY]: msg.user });
          await FirebaseSync.init(msg.user);
        } else {
          await chrome.storage.local.remove(STORAGE_USER_KEY);
          await FirebaseSync.disable();
        }
        chrome.runtime.sendMessage({ type: 'authStateChanged', user: msg.user || null }).catch(() => {});
        return { ok: true };
      case 'triggerSync':
        return await FirebaseSync.syncData();
      case 'visibility':
        await DB.recordEvent({
          ts: msg.ts || Date.now(),
          type: 'visibility',
          visibility: msg.visibility,
          url: _sender.tab?.url
        });
        return { ok: true };
      case 'media':
        await DB.recordEvent({
          ts: Date.now(),
          type: 'media',
          playing: msg.playing,
          url: _sender.tab?.url
        });
        return { ok: true };
      default:
        return { ok: false, error: 'unknown message' };
    }
  };

  handle()
    .then(sendResponse)
    .catch((err) => {
      console.error('onMessage', err);
      sendResponse({ ok: false, error: err.message });
    });
  return true;
});

async function getDashboardPayload() {
  const now = Date.now();
  const windowMs = 3 * 60 * 1000;
  const events = await DB.getEventsSince(now - windowMs);
  const switches = countDistinctSwitches(events);
  const topEvent = events.slice().reverse().find((e) => e.domain) || null;
  const topDomain = topEvent?.domain || 'unknown';
  const topUrl = topEvent?.url || null;
  const syncStatus = await FirebaseSync.getSyncStatus();

  const behavioralMemory = await ensureBehavioralMemory();
  const weekday = new Date(now).getDay();
  const predicted = behavioralMemory
    ? predictFocusFromHeatmap({ heatmapAvg7x24: behavioralMemory.heatmapAvg, nowTs: now })
    : { predictedNow: null, predictedNextHour: null };

  const heatmap24 =
    behavioralMemory && behavioralMemory.heatmapAvg
      ? buildHeatmapSlice({ heatmapAvg7x24: behavioralMemory.heatmapAvg, weekday })
      : Array.from({ length: 24 }, () => null);

  const bestWindow = behavioralMemory ? computeBestWindowFromHeatmap({ heatmap24, windowHours: 2 }) : null;
  const topDistractions = behavioralMemory
    ? buildTopDistractions({ topDistractionDomains: behavioralMemory.websiteBehavior?.topDistractionDomains || [], limit: 5 })
    : [];

  const classification = classifyWebsite({ domain: topDomain, url: topUrl || undefined });
  const taskSuggestion = suggestTaskFromCurrentDomain({
    domain: topDomain,
    url: topUrl,
    sessionCategory: STATE.session?.focusCategory
  });

  const breakSuggestion = behavioralMemory
    ? suggestBreakFromPrediction({ predictedNextHour: predicted.predictedNextHour })
    : null;

  return {
    score: STATE.currentScore,
    sessionMinutes: await DB.getContinuousActiveMinutes(),
    tabSwitches: switches,
    sync: syncStatus,
    insights: {
      heatmap24,
      predictedNow: predicted.predictedNow,
      predictedNextHour: predicted.predictedNextHour,
      bestWindow: bestWindow ? formatBestWindow({ bestWindow }) : null,
      topDistractions,
      taskSuggestion,
      breakSuggestion,
      currentCategory: classification.category,
      sessionCategory: STATE.session?.focusCategory || null
    }
  };
}

async function ensureBehavioralMemory(force = false) {
  const MAX_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours
  if (!force && STATE.behavioralMemory && Date.now() - STATE.behavioralMemoryUpdatedAt < MAX_AGE_MS) {
    return STATE.behavioralMemory;
  }

  // Level 4: recompute behavioral memory from the last N days.
  const now = Date.now();
  const since = now - 14 * 24 * 60 * 60 * 1000;
  try {
    const events = await DB.getEventsSince(since);
    const focusEvents = events
      .filter((e) => e.type === 'focusScore' && typeof e.score === 'number')
      .map((e) => ({ ts: e.ts, score: e.score }));

    const tabDurationEvents = events
      .filter((e) => e.type === 'tabDuration' && e.domain)
      .map((e) => ({
        ts: e.ts,
        domain: e.domain,
        url: e.url || undefined,
        durationMs: e.durationMs || 0
      }));

    const memory = computeBehavioralMemory({ focusEvents, tabDurationEvents });
    STATE.behavioralMemory = memory;
    STATE.behavioralMemoryUpdatedAt = now;
    return memory;
  } catch (err) {
    console.warn('ensureBehavioralMemory failed:', err);
    return STATE.behavioralMemory || null;
  }
}

async function onBreakReminder() {
  const ctx = STATE.breakContext;
  STATE.breakContext = null;
  if (!ctx) return;

  const now = Date.now();
  await DB.recordEvent({
    ts: now,
    type: 'breakReminder',
    kind: ctx.kind,
    durationMinutes: ctx.durationMinutes,
    reason: ctx.reason || null
  });

  chrome.notifications.create(`break-end-${now}`, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon48.png'),
    title: 'Focus — Back to work',
    message:
      ctx.kind === 'recovery'
        ? 'Recovery break complete. Resume your next deep-work step.'
        : ctx.kind === 'refresh'
          ? 'Refresh break complete. Refocus on the task.'
          : 'Micro break complete. Keep one tab active.'
  });
}

async function onHeartbeat() {
  const now = Date.now();
  const windowMs = 3 * 60 * 1000;
  const events = await DB.getEventsSince(now - windowMs);

  const switches = countDistinctSwitches(events);
  const topEvent = events.slice().reverse().find((e) => e.domain) || null;
  const topDomain = topEvent?.domain || 'unknown';
  const topUrl = topEvent?.url || null;
  const idle = await getIdleState();

  // Level 1 (Website Intelligence):
  // - Prefer user-stored domain weight overrides
  // - Otherwise fall back to classification weight (deepWork/learning/neutral/distracting)
  const domainEntry = await DB.getDomainWeightEntry(topDomain);
  const classification = classifyWebsite({ domain: topDomain, url: topUrl || undefined });
  const websiteQuality = domainEntry ? domainEntry.weight : classification.weight;

  const inputs = {
    sessionContinuityMinutes: await DB.getContinuousActiveMinutes(),
    websiteQuality,
    switchRate: switches / 3.0,
    idle,
    stability: computeStability(events)
  };

  const score = computeFocusScore(inputs);
  STATE.currentScore = Math.round(score);
  STATE.scoreHistory.push({ ts: now, score: STATE.currentScore });
  if (STATE.scoreHistory.length > 20) STATE.scoreHistory.shift();
  STATE.lastMetrics = {
    sessionMinutes: inputs.sessionContinuityMinutes,
    tabSwitches: switches
  };

  await DB.recordEvent({ ts: now, type: 'focusScore', score: STATE.currentScore });

  // Level 3: update current session aggregates every heartbeat
  await updateSessionAggregates({
    now,
    websiteQuality,
    switchRate: inputs.switchRate,
    stability: inputs.stability
  });

  await FirebaseSync.pushFocusSnapshot({
    score: STATE.currentScore,
    recordedAt: now,
    domain: topDomain,
    websiteCategory: classification.category,
    websiteMatchedBy: classification.matchedBy,
    sessionId: STATE.session?.id || null,
    sessionMinutes: inputs.sessionContinuityMinutes,
    tabSwitches: switches,
    switchRate: inputs.switchRate,
    websiteQuality,
    idle: inputs.idle,
    stability: inputs.stability
  });

  chrome.runtime
    .sendMessage({
      type: 'scoreUpdate',
      score: STATE.currentScore,
      metrics: STATE.lastMetrics,
      insights: getPopupInsightsNow(now, topDomain, topUrl, classification)
    })
    .catch(() => {});

  if (inputs.switchRate > 6 || (websiteQuality < -0.5 && inputs.switchRate > 2)) {
    chrome.notifications.create(`distract-${now}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon48.png'),
      title: 'Focus — Possible distraction',
      message: 'We detected rapid tab switching. Want to resume focus?'
    });
  }

  // Level 2 (Distraction Intelligence)
  await runDistractionDetectors({
    now,
    events,
    switches,
    topDomain,
    topUrl,
    idle,
    websiteQuality,
    websiteCategory: classification.category
  });

  // Level 5 (Dynamic Break Engine)
  await maybeScheduleBreak({
    now,
    currentScore: STATE.currentScore,
    scoreHistory: STATE.scoreHistory,
    switchRate: inputs.switchRate,
    idle,
    websiteCategory: classification.category,
    websiteQuality,
    predictedNextFocus: STATE.behavioralMemory
      ? predictFocusFromHeatmap({ heatmapAvg7x24: STATE.behavioralMemory.heatmapAvg, nowTs: now }).predictedNextHour
      : null
  });
}

async function maybeScheduleBreak({
  now,
  currentScore,
  scoreHistory,
  switchRate,
  idle,
  websiteCategory,
  websiteQuality,
  predictedNextFocus
}) {
  // Cooldown to avoid repeated prompts.
  const COOLDOWN_MS = 20 * 60 * 1000;
  if (STATE.breakContext || now - STATE.lastBreakAt < COOLDOWN_MS) return;
  if (idle) return;

  const decision = decideBreak({
    currentScore,
    scoreHistory,
    switchRate,
    idle,
    websiteCategory,
    websiteQuality,
    predictedNextFocus
  });

  if (!decision?.kind || !decision.durationMinutes) return;

  const durationMinutes = Math.max(1, Math.round(decision.durationMinutes));
  STATE.lastBreakAt = now;
  STATE.breakContext = {
    kind: decision.kind,
    durationMinutes,
    reason: decision.reason,
    scheduledAt: now,
    endsAt: now + durationMinutes * 60 * 1000
  };

  // Break start: immediate nudge
  chrome.notifications.create(`break-start-${now}`, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon48.png'),
    title: 'Focus — Break time',
    message:
      decision.kind === 'recovery'
        ? `Take a recovery break (${durationMinutes} mins). Then return to one task.`
        : decision.kind === 'refresh'
          ? `Take a refresh break (${durationMinutes} mins). Then refocus.`
          : `Micro break (${durationMinutes} mins). Keep it short and return.`
  });

  // Break end: schedule reminder
  chrome.alarms.clear('break_reminder');
  chrome.alarms.create('break_reminder', { delayInMinutes: durationMinutes });

  await DB.recordEvent({
    ts: now,
    type: 'break',
    kind: decision.kind,
    durationMinutes,
    reason: decision.reason || null
  });
}

async function runDistractionDetectors(ctx) {
  const { now, events, switches, topDomain, topUrl, websiteQuality } = ctx;

  // 1) Tab hop detection (e.g. 12 switches in 3 minutes)
  if (switches >= 12) {
    chrome.notifications.create(`tabhop-${now}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon48.png'),
      title: 'Focus — Rapid tab hopping',
      message: `High switching detected (${switches} domain switches in ~3 min). Want to resume focus?`
    });
    await DB.recordEvent({ ts: now, type: 'distraction', kind: 'tabHop', switches, windowMs: 3 * 60 * 1000 });
  }

  // 2) Doom scroll detection (YouTube Shorts / high distraction dwell)
  const doom = computeDoomScroll(events, topDomain, topUrl, websiteQuality);
  if (doom.isDoomScroll) {
    chrome.notifications.create(`doom-${now}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon48.png'),
      title: 'Focus — Possible doom scroll',
      message: `${doom.reason}. Take a short break and get back?`
    });
    await DB.recordEvent({ ts: now, type: 'distraction', kind: 'doomScroll', ...doom });
  }

  // 3) Context drift: productive → distracting sequence recently
  const drift = computeContextDrift(events);
  if (drift.isDrift) {
    chrome.notifications.create(`drift-${now}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon48.png'),
      title: 'Focus — Context drift',
      message: `Shifted from work to distraction (${drift.from} → ${drift.to}). Want to refocus?`
    });
    await DB.recordEvent({ ts: now, type: 'distraction', kind: 'contextDrift', ...drift });
  }

  // 4) Focus drop detection: score trend falling
  const drop = computeFocusDrop();
  if (drop.isDrop) {
    chrome.notifications.create(`drop-${now}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon48.png'),
      title: 'Focus — Focus dropping',
      message: `Your focus score is trending down (${drop.from} → ${drop.to}). Consider a quick reset.`
    });
    await DB.recordEvent({ ts: now, type: 'distraction', kind: 'focusDrop', ...drop });
  }
}

function computeDoomScroll(events, domain, url, websiteQuality) {
  const isYouTube = domain === 'youtube.com' || domain.endsWith('.youtube.com');
  let pathname = '';
  if (typeof url === 'string') {
    try {
      pathname = new URL(url).pathname || '';
    } catch {
      pathname = '';
    }
  }
  const isShorts = isYouTube && /\/shorts(\/|$)/i.test(pathname);

  // Estimate dwell from tabDuration events in last 20 minutes.
  const since = Date.now() - 20 * 60 * 1000;
  const durations = events.filter((e) => e.type === 'tabDuration' && e.domain === domain && e.openedAt >= since);
  const dwellMs = durations.reduce((sum, e) => sum + (e.durationMs || 0), 0);

  if (isShorts && dwellMs >= 15 * 60 * 1000) {
    return { isDoomScroll: true, domain, dwellMs, reason: 'YouTube Shorts for 15+ minutes' };
  }

  // Generic: very negative sites for long enough
  if (websiteQuality <= -2 && dwellMs >= 15 * 60 * 1000) {
    return { isDoomScroll: true, domain, dwellMs, reason: 'High-distraction site for 15+ minutes' };
  }

  return { isDoomScroll: false };
}

function computeContextDrift(events) {
  // Look at the most recent few tabSwitch edges.
  const switches = events.filter((e) => e.type === 'tabSwitch').slice(-5);
  if (switches.length < 2) return { isDrift: false };

  const from = switches[0].fromDomain;
  const to = switches[switches.length - 1].toDomain;

  // Heuristic: drift if we ended on a known distracting domain.
  const toCls = classifyWebsite({ domain: to });
  const fromCls = classifyWebsite({ domain: from });
  if ((fromCls.weight >= 1) && (toCls.weight <= -1)) {
    return { isDrift: true, from, to };
  }
  return { isDrift: false };
}

function computeFocusDrop() {
  const hist = STATE.scoreHistory;
  if (hist.length < 5) return { isDrop: false };
  const recent = hist.slice(-5).map((h) => h.score);
  const from = recent[0];
  const to = recent[recent.length - 1];
  const isMonotonicDown = recent.every((v, i) => i === 0 || v <= recent[i - 1]);
  if (isMonotonicDown && (from - to) >= 20) {
    return { isDrop: true, from, to };
  }
  return { isDrop: false };
}

async function updateSessionAggregates({ now, websiteQuality, switchRate, stability }) {
  if (!STATE.session?.id) await initSession();

  const hist = STATE.scoreHistory.slice(-20);
  const avgScore = hist.length ? Math.round(hist.reduce((s, h) => s + h.score, 0) / hist.length) : STATE.currentScore;
  const category = classifySessionQuality({ avgScore, switchRate, stability, websiteQuality });

  // Count distractions in last 20 minutes
  const recent = await DB.getEventsSince(now - 20 * 60 * 1000);
  const distractions = recent.filter((e) => e.type === 'distraction').length;

  await DB.updateSession({
    id: STATE.session.id,
    startTime: STATE.session.startTime,
    endTime: null,
    avgFocus: avgScore,
    switches: Math.round(switchRate * 3),
    focusCategory: category,
    focusStability: stability,
    distractions,
    updatedAt: now
  });

  STATE.session.avgFocus = avgScore;
  STATE.session.focusCategory = category;
  STATE.session.lastUpdatedAt = now;

  // If we see a strong distracted period, roll the session to keep summaries meaningful.
  if (avgScore <= 35 && switchRate >= 5) {
    await endAndStartNewSession(now);
  }
}

async function endAndStartNewSession(now) {
  if (!STATE.session?.id) return;
  const endedId = STATE.session.id;

  await DB.updateSession({
    id: endedId,
    startTime: STATE.session.startTime,
    endTime: now,
    avgFocus: STATE.session.avgFocus ?? null,
    switches: null,
    focusCategory: STATE.session.focusCategory ?? null,
    focusStability: null,
    distractions: null,
    updatedAt: now
  });
  await DB.recordEvent({ ts: now, type: 'sessionEnd', sessionId: endedId });

  STATE.session = null;
  await initSession();
}

function countDistinctSwitches(events) {
  let lastDomain = null;
  let switches = 0;
  for (const e of events) {
    if (!e.domain) continue;
    if (lastDomain && e.domain !== lastDomain) switches++;
    lastDomain = e.domain;
  }
  return switches;
}

function computeStability(events) {
  const switches = countDistinctSwitches(events);
  return Math.max(0, 1 - switches / Math.max(1, events.length));
}

function getPopupInsightsNow(now, topDomain, topUrl, classification) {
  const behavioralMemory = STATE.behavioralMemory;
  if (!behavioralMemory?.heatmapAvg) return null;

  const weekday = new Date(now).getDay();
  const predicted = predictFocusFromHeatmap({ heatmapAvg7x24: behavioralMemory.heatmapAvg, nowTs: now });
  const heatmap24 = buildHeatmapSlice({ heatmapAvg7x24: behavioralMemory.heatmapAvg, weekday });
  const bestWindow = computeBestWindowFromHeatmap({ heatmap24, windowHours: 2 });
  const topDistractions = buildTopDistractions({
    topDistractionDomains: behavioralMemory.websiteBehavior?.topDistractionDomains || [],
    limit: 5
  });

  const taskSuggestion = suggestTaskFromCurrentDomain({
    domain: topDomain,
    url: topUrl,
    sessionCategory: STATE.session?.focusCategory
  });

  const breakSuggestion = suggestBreakFromPrediction({ predictedNextHour: predicted.predictedNextHour });

  return {
    heatmap24,
    predictedNow: predicted.predictedNow,
    predictedNextHour: predicted.predictedNextHour,
    bestWindow: formatBestWindow({ bestWindow }),
    topDistractions,
    taskSuggestion,
    breakSuggestion,
    currentCategory: classification?.category || null,
    sessionCategory: STATE.session?.focusCategory || null
  };
}

function getIdleState() {
  return new Promise((resolve) => {
    chrome.idle.queryState(60, (state) => resolve(state !== 'active'));
  });
}

async function seedDomainWeights() {
  const known = await DB.listDomainWeights();
  if (!known || Object.keys(known).length === 0) {
    const defaults = {
      // Deep work (+2)
      'github.com': 2,
      'gitlab.com': 2,
      'leetcode.com': 2,
      'geeksforgeeks.org': 2,
      'notion.so': 2,

      // Learning (+1)
      'docs.google.com': 1,
      'developer.mozilla.org': 1,
      'stackoverflow.com': 1,
      'stackexchange.com': 1,
      'chatgpt.com': 1,
      'chat.openai.com': 1,

      // Neutral (0)
      'mail.google.com': 0,
      'reddit.com': 0,
      'web.whatsapp.com': 0,

      // Distracting (-2 / -1)
      'instagram.com': -2,
      'facebook.com': -2,
      'youtube.com': -1,
      'x.com': -1,
      'twitter.com': -1
    };
    for (const d of Object.keys(defaults)) {
      await DB.setDomainWeight(d, defaults[d]);
    }
  }
}

seedDomainWeights();

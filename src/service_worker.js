import DB from './db.js';
import './scoring.js';
import FirebaseSync from './firebase_sync.js';

const STORAGE_USER_KEY = 'focus_user';

const STATE = {
  lastActive: null,
  currentScore: 100,
  lastMetrics: { sessionMinutes: 0, tabSwitches: 0 }
};

async function seedDefaults() {
  await DB.init();
  chrome.alarms.create('heartbeat', { periodInMinutes: 1 });
  await initSyncFromStorage();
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
    const ev = { ts: Date.now(), type: 'tabActivated', tabId: activeInfo.tabId, domain };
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
  const syncStatus = await FirebaseSync.getSyncStatus();
  return {
    score: STATE.currentScore,
    sessionMinutes: await DB.getContinuousActiveMinutes(),
    tabSwitches: switches,
    sync: syncStatus
  };
}

async function onHeartbeat() {
  const now = Date.now();
  const windowMs = 3 * 60 * 1000;
  const events = await DB.getEventsSince(now - windowMs);

  const switches = countDistinctSwitches(events);
  const topDomain = events.slice().reverse().find((e) => e.domain)?.domain || 'unknown';
  const idle = await getIdleState();
  const websiteQuality = await DB.getDomainWeight(topDomain);

  const inputs = {
    sessionContinuityMinutes: await DB.getContinuousActiveMinutes(),
    websiteQuality,
    switchRate: switches / 3.0,
    idle,
    stability: computeStability(events)
  };

  const score = computeFocusScore(inputs);
  STATE.currentScore = Math.round(score);
  STATE.lastMetrics = {
    sessionMinutes: inputs.sessionContinuityMinutes,
    tabSwitches: switches
  };

  await DB.recordEvent({ ts: now, type: 'focusScore', score: STATE.currentScore });

  await FirebaseSync.pushFocusSnapshot({
    score: STATE.currentScore,
    recordedAt: now,
    domain: topDomain,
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
      metrics: STATE.lastMetrics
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

function getIdleState() {
  return new Promise((resolve) => {
    chrome.idle.queryState(60, (state) => resolve(state !== 'active'));
  });
}

async function seedDomainWeights() {
  const known = await DB.listDomainWeights();
  if (!known || Object.keys(known).length === 0) {
    const defaults = {
      'github.com': 1.0,
      'leetcode.com': 1.0,
      'stackexchange.com': 0.8,
      'youtube.com': -1.0,
      'instagram.com': -1.0,
      'reddit.com': -0.8,
      'mail.google.com': 0.1,
      'docs.google.com': 0.6,
      'notion.so': 0.7
    };
    for (const d of Object.keys(defaults)) {
      await DB.setDomainWeight(d, defaults[d]);
    }
  }
}

seedDomainWeights();

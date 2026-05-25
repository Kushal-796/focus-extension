import DB from './db.js';
import FirestoreDB from './firebase-firestore.js';
import { bindAuthStorageSync, waitForAuthUser } from './firebase-session.js';

bindAuthStorageSync();

const SYNC_INTERVAL_MS = 60_000;
const BATCH_SIZE = 100;
const STORAGE_SESSION_KEY = 'focus_current_session';
const STORAGE_LAST_SYNC_KEY = 'focus_last_sync_ts';

const FirebaseSync = {
  enabled: false,
  syncing: false,
  intervalId: null,
  lastSyncTime: null,
  authReady: false,

  async init(storedUser) {
    this.enabled = !!storedUser;
    if (!this.enabled) {
      await this.disable();
      return;
    }

    try {
      await waitForAuthUser();
      this.authReady = true;
      const ready = await FirestoreDB.init();
      if (!ready) throw new Error('Firestore not ready');
      await FirestoreDB.ensureUserProfile();
      await this.loadLastSyncTime();
      this.startSyncLoop();
    } catch (error) {
      console.error('Firebase sync init failed:', error);
      this.authReady = false;
      this.notifySyncStatus('error');
    }
  },

  async loadLastSyncTime() {
    const stored = await chrome.storage.local.get(STORAGE_LAST_SYNC_KEY);
    this.lastSyncTime = stored[STORAGE_LAST_SYNC_KEY] || null;
  },

  startSyncLoop() {
    if (this.intervalId) clearInterval(this.intervalId);
    this.intervalId = setInterval(() => {
      if (!this.syncing) this.syncData();
    }, SYNC_INTERVAL_MS);
    this.syncData();
  },

  /** Push a single focus score reading to Firestore (called every heartbeat). */
  async pushFocusSnapshot(snapshot) {
    if (!this.enabled) return { ok: false };
    try {
      if (!this.authReady) {
        await waitForAuthUser(5000);
        await FirestoreDB.init();
        await FirestoreDB.ensureUserProfile();
        this.authReady = true;
      }
      const ok = await FirestoreDB.saveFocusSnapshot(snapshot);
      if (ok) this.notifySyncStatus('synced');
      return { ok };
    } catch (error) {
      console.warn('pushFocusSnapshot:', error.message);
      this.notifySyncStatus('error');
      return { ok: false, error: error.message };
    }
  },

  async syncData() {
    if (!this.enabled || this.syncing) {
      return { ok: false, reason: 'sync not available' };
    }

    this.syncing = true;
    this.notifySyncStatus('syncing');

    try {
      if (!this.authReady) {
        await waitForAuthUser();
        await FirestoreDB.init();
        await FirestoreDB.ensureUserProfile();
        this.authReady = true;
      }

      const since = this.lastSyncTime || Date.now() - 24 * 60 * 60 * 1000;
      const events = await DB.getEventsSince(since);

      const focusEvents = events.filter(
        (e) => e.type === 'focusScore' && (!this.lastSyncTime || e.ts > this.lastSyncTime)
      );
      for (const ev of focusEvents) {
        await FirestoreDB.saveFocusSnapshot({
          score: ev.score,
          recordedAt: ev.ts,
          fromSync: true
        });
      }

      if (events.length === 0) {
        this.notifySyncStatus('synced');
        return { ok: true, eventsSync: 0 };
      }

      const sessionId = await this.getOrCreateCurrentSession();
      if (!sessionId) {
        this.notifySyncStatus('error');
        return { ok: false, reason: 'session creation failed' };
      }

      let uploadedCount = 0;
      const nonScoreEvents = events.filter((e) => e.type !== 'focusScore');
      for (let i = 0; i < nonScoreEvents.length; i += BATCH_SIZE) {
        const batch = nonScoreEvents.slice(i, i + BATCH_SIZE);
        const success = await FirestoreDB.updateSessionEvents(sessionId, batch);
        if (!success) break;
        uploadedCount += batch.length;
      }

      const domainWeights = await DB.listDomainWeights();
      if (domainWeights && Object.keys(domainWeights).length > 0) {
        await FirestoreDB.saveDomainWeights(domainWeights);
      }

      await this.saveDailySummary();

      this.lastSyncTime = Date.now();
      await chrome.storage.local.set({ [STORAGE_LAST_SYNC_KEY]: this.lastSyncTime });
      this.notifySyncStatus('synced');
      return { ok: true, eventsSync: uploadedCount + focusEvents.length };
    } catch (error) {
      console.error('Sync error:', error);
      this.authReady = false;
      this.notifySyncStatus('error');
      return { ok: false, error: error.message };
    } finally {
      this.syncing = false;
    }
  },

  async getOrCreateCurrentSession() {
    const stored = await chrome.storage.local.get(STORAGE_SESSION_KEY);
    let sessionId = stored[STORAGE_SESSION_KEY];
    if (!sessionId) {
      await FirestoreDB.ensureUserProfile();
      sessionId = await FirestoreDB.createSession({ startTime: Date.now(), events: [] });
      if (sessionId) {
        await chrome.storage.local.set({ [STORAGE_SESSION_KEY]: sessionId });
      }
    }
    return sessionId;
  },

  async saveDailySummary() {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const events = await DB.getEventsSince(todayStart.getTime());
    const scores = events.filter((e) => e.type === 'focusScore').map((e) => e.score);
    const summary = {
      date: new Date().toISOString().split('T')[0],
      eventCount: events.length,
      averageScore:
        scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
      maxScore: scores.length > 0 ? Math.max(...scores) : 0,
      minScore: scores.length > 0 ? Math.min(...scores) : 0,
      topDomains: this.getTopDomains(events, 5)
    };
    return FirestoreDB.saveDailyFocusSummary(summary);
  },

  getTopDomains(events, limit = 5) {
    const domainCounts = {};
    for (const event of events) {
      if (event.domain && event.domain !== 'unknown') {
        domainCounts[event.domain] = (domainCounts[event.domain] || 0) + 1;
      }
    }
    return Object.entries(domainCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([domain, count]) => ({ domain, count }));
  },

  notifySyncStatus(status) {
    chrome.runtime.sendMessage({ type: 'syncStatus', status }).catch(() => {});
  },

  async disable() {
    this.enabled = false;
    this.authReady = false;
    this.syncing = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    await chrome.storage.local.remove([STORAGE_SESSION_KEY, STORAGE_LAST_SYNC_KEY]);
    this.notifySyncStatus('offline');
  },

  async getSyncStatus() {
    return {
      enabled: this.enabled,
      authReady: this.authReady,
      syncing: this.syncing,
      lastSyncTime: this.lastSyncTime
    };
  }
};

export default FirebaseSync;

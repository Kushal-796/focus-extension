// Improved IndexedDB wrapper for events and sessions
const DB = (() => {
  const DB_NAME = 'focus-db-v1';
  const DB_VERSION = 2; // bump to migrate domainWeights store to keyed by domain
  const STORES = ['events', 'sessions', 'domainWeights', 'prefs'];
  let db = null;

  function open() {
    return new Promise((resolve, reject) => {
      if (db) return resolve(db);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = e => {
        const idb = e.target.result;
        if (!idb.objectStoreNames.contains('events')) idb.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
        if (!idb.objectStoreNames.contains('sessions')) idb.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
        if (!idb.objectStoreNames.contains('prefs')) idb.createObjectStore('prefs', { keyPath: 'id', autoIncrement: true });
        // Domain weights keyed by domain to allow upsert
        if (!idb.objectStoreNames.contains('domainWeights')) idb.createObjectStore('domainWeights', { keyPath: 'domain' });
      };
      req.onsuccess = e => { db = e.target.result; resolve(db); };
      req.onerror = e => reject(e);
    });
  }

  async function add(store, val) {
    const idb = await open();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      const r = os.add(val);
      r.onsuccess = () => resolve(r.result);
      r.onerror = e => reject(e);
    });
  }

  async function put(store, val) {
    const idb = await open();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      const r = os.put(val);
      r.onsuccess = () => resolve(r.result);
      r.onerror = e => reject(e);
    });
  }

  async function getAllSince(store, minTs) {
    const idb = await open();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(store, 'readonly');
      const os = tx.objectStore(store);
      const res = [];
      os.openCursor().onsuccess = e => {
        const cur = e.target.result;
        if (!cur) { resolve(res); return; }
        const v = cur.value;
        if (!minTs || (v.ts && v.ts >= minTs)) res.push(v);
        cur.continue();
      };
      tx.onerror = e => reject(e);
    });
  }

  async function init() { await open(); }

  async function recordEvent(ev) { ev.ts = ev.ts || Date.now(); return add('events', ev); }

  async function getEventsSince(minTs) { return getAllSince('events', minTs); }

  // Domain weights store: keyed by domain. Upsert via put({domain, weight, ts})
  async function setDomainWeight(domain, weight) {
    return put('domainWeights', { domain, weight, ts: Date.now() });
  }

  async function listDomainWeights() {
    const idb = await open();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction('domainWeights', 'readonly');
      const os = tx.objectStore('domainWeights');
      const out = {};
      os.openCursor().onsuccess = e => {
        const cur = e.target.result;
        if (!cur) { resolve(out); return; }
        out[cur.value.domain] = cur.value.weight;
        cur.continue();
      };
      tx.onerror = e => reject(e);
    });
  }

  async function getDomainWeightEntry(domain) {
    const idb = await open();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction('domainWeights', 'readonly');
      const os = tx.objectStore('domainWeights');
      const r = os.get(domain);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = e => reject(e);
    });
  }

  async function getDomainWeight(domain) {
    const entry = await getDomainWeightEntry(domain);
    return entry ? entry.weight : 0;
  }

  async function setDomainTag(domain, tag) {
    return add('prefs', { type: 'domainTag', domain, tag, ts: Date.now() });
  }

  async function createSession(session) {
    const now = Date.now();
    return add('sessions', { ...session, ts: session.ts || now });
  }

  async function updateSession(session) {
    if (!session?.id) throw new Error('updateSession requires session.id');
    const now = Date.now();
    return put('sessions', { ...session, ts: session.ts || now });
  }

  async function getContinuousActiveMinutes() {
    const hour = Date.now() - 60 * 60 * 1000;
    const evs = await getEventsSince(hour);
    if (!evs.length) return 0;
    evs.sort((a, b) => a.ts - b.ts);
    let last = evs[evs.length - 1].ts;
    let minutes = 0;
    for (let i = evs.length - 1; i >= 0; i--) {
      if (last - evs[i].ts > 5 * 60 * 1000) break;
      minutes = Math.round((last - evs[i].ts) / 60000);
    }
    return minutes;
  }

  return {
    init,
    recordEvent,
    getEventsSince,
    setDomainWeight,
    listDomainWeights,
    getDomainWeightEntry,
    getDomainWeight,
    setDomainTag,
    createSession,
    updateSession,
    getContinuousActiveMinutes
  };
})();

// expose globally in worker/script environments
export default DB;
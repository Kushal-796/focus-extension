import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  getDocs,
  query,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp
} from 'firebase/firestore';
import { getFirebaseApp } from './firebase-app.js';
import { getFirebaseAuth, waitForAuthUser } from './firebase-session.js';
import { isFirebaseConfigured } from './firebase-config.js';

const FirestoreDB = {
  db: null,
  user: null,

  async init() {
    if (!isFirebaseConfigured()) return false;
    try {
      const firebaseUser = await waitForAuthUser();
      this.user = firebaseUser;
      this.db = getFirestore(getFirebaseApp());
      return true;
    } catch (error) {
      console.error('Firestore init error:', error);
      return false;
    }
  },

  async ensureReady() {
    if (this.db && this.user && getFirebaseAuth().currentUser) return true;
    return this.init();
  },

  /** users/{uid} profile document */
  async ensureUserProfile() {
    try {
      if (!(await this.ensureReady())) return false;
      await setDoc(
        doc(this.db, 'users', this.user.uid),
        {
          uid: this.user.uid,
          email: this.user.email,
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      return true;
    } catch (error) {
      console.error('Ensure user profile error:', error);
      return false;
    }
  },

  /**
   * Point-in-time focus reading: score at a specific moment.
   * Path: users/{uid}/focusSnapshots/{autoId}
   */
  async saveFocusSnapshot(snapshot) {
    try {
      if (!(await this.ensureReady())) return false;
      await this.ensureUserProfile();
      await addDoc(collection(this.db, 'users', this.user.uid, 'focusSnapshots'), {
        score: snapshot.score,
        recordedAt: snapshot.recordedAt || Date.now(),
        domain: snapshot.domain || null,
        sessionId: snapshot.sessionId || null,
        websiteCategory: snapshot.websiteCategory || null,
        websiteMatchedBy: snapshot.websiteMatchedBy || null,
        sessionMinutes: snapshot.sessionMinutes ?? null,
        tabSwitches: snapshot.tabSwitches ?? null,
        switchRate: snapshot.switchRate ?? null,
        websiteQuality: snapshot.websiteQuality ?? null,
        idle: snapshot.idle ?? false,
        stability: snapshot.stability ?? null,
        serverRecordedAt: serverTimestamp()
      });
      return true;
    } catch (error) {
      console.error('Save focus snapshot error:', error);
      return false;
    }
  },

  async createSession(sessionData) {
    try {
      if (!(await this.ensureReady())) return null;
      await this.ensureUserProfile();
      const ref = await addDoc(
        collection(this.db, 'users', this.user.uid, 'sessions'),
        {
          ...sessionData,
          createdAt: serverTimestamp(),
          syncedAt: serverTimestamp()
        }
      );
      return ref.id;
    } catch (error) {
      console.error('Create session error:', error);
      return null;
    }
  },

  async updateSessionEvents(sessionId, events) {
    try {
      if (!(await this.ensureReady())) return false;
      const sessionRef = doc(this.db, 'users', this.user.uid, 'sessions', sessionId);
      await updateDoc(sessionRef, {
        events,
        lastEventAt: events.length > 0 ? events[events.length - 1].ts : null,
        syncedAt: serverTimestamp()
      });
      return true;
    } catch (error) {
      console.error('Update session error:', error);
      return false;
    }
  },

  async saveDailyFocusSummary(summary) {
    try {
      if (!(await this.ensureReady())) return false;
      const today = new Date().toISOString().split('T')[0];
      await setDoc(
        doc(this.db, 'users', this.user.uid, 'dailySummaries', today),
        { ...summary, date: today, updatedAt: serverTimestamp() },
        { merge: true }
      );
      return true;
    } catch (error) {
      console.error('Save daily summary error:', error);
      return false;
    }
  },

  async saveDomainWeights(weights) {
    try {
      if (!(await this.ensureReady())) return false;
      await setDoc(
        doc(this.db, 'users', this.user.uid, 'settings', 'domainWeights'),
        { weights, updatedAt: serverTimestamp() },
        { merge: true }
      );
      return true;
    } catch (error) {
      console.error('Save domain weights error:', error);
      return false;
    }
  },

  async getDailySummaries(days = 7) {
    try {
      if (!(await this.ensureReady())) return [];
      const q = query(
        collection(this.db, 'users', this.user.uid, 'dailySummaries'),
        orderBy('date', 'desc'),
        limit(days)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (error) {
      console.error('Get daily summaries error:', error);
      return [];
    }
  },

  async deleteAllUserData() {
    try {
      if (!(await this.ensureReady())) return false;
      const batch = writeBatch(this.db);
      const uid = this.user.uid;

      const sessions = await getDocs(collection(this.db, 'users', uid, 'sessions'));
      sessions.docs.forEach((d) => batch.delete(d.ref));

      const snapshots = await getDocs(collection(this.db, 'users', uid, 'focusSnapshots'));
      snapshots.docs.forEach((d) => batch.delete(d.ref));

      const summaries = await getDocs(collection(this.db, 'users', uid, 'dailySummaries'));
      summaries.docs.forEach((d) => batch.delete(d.ref));

      const settings = await getDocs(collection(this.db, 'users', uid, 'settings'));
      settings.docs.forEach((d) => batch.delete(d.ref));

      batch.delete(doc(this.db, 'users', uid));
      await batch.commit();
      return true;
    } catch (error) {
      console.error('Delete user data error:', error);
      return false;
    }
  }
};

export default FirestoreDB;

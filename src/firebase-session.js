import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  onAuthStateChanged
} from 'firebase/auth';
import { getFirebaseApp } from './firebase-app.js';

const STORAGE_KEY = 'focus_user';

let authInstance = null;

export function getFirebaseAuth() {
  if (authInstance) return authInstance;
  const app = getFirebaseApp();
  try {
    authInstance = initializeAuth(app, {
      persistence: indexedDBLocalPersistence
    });
  } catch {
    authInstance = getAuth(app);
  }
  return authInstance;
}

/** Wait until Firebase Auth restores the signed-in user (required for Firestore rules). */
export function waitForAuthUser(timeoutMs = 12000) {
  const auth = getFirebaseAuth();

  if (auth.currentUser) {
    return Promise.resolve(auth.currentUser);
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      unsub();
      reject(new Error('Firebase auth session not available. Sign in again from the popup.'));
    }, timeoutMs);

    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      clearTimeout(timer);
      unsub();
      resolve(user);
    });
  });
}

/** Keep chrome.storage in sync with Firebase Auth state across popup + service worker. */
export function bindAuthStorageSync() {
  const auth = getFirebaseAuth();
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      await chrome.storage.local.set({
        [STORAGE_KEY]: { uid: user.uid, email: user.email }
      });
    } else {
      await chrome.storage.local.remove(STORAGE_KEY);
    }
  });
}

export { STORAGE_KEY };

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import { getFirebaseAuth, bindAuthStorageSync, STORAGE_KEY } from './firebase-session.js';

bindAuthStorageSync();

const auth = getFirebaseAuth();
let currentUser = null;

async function persistUser(user) {
  if (user) {
    await chrome.storage.local.set({ [STORAGE_KEY]: user });
  } else {
    await chrome.storage.local.remove(STORAGE_KEY);
  }
  chrome.runtime.sendMessage({ type: 'authChanged', user: user || null }).catch(() => {});
}

const FirebaseAuth = {
  async init() {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    currentUser = stored[STORAGE_KEY] || null;
    if (auth.currentUser) {
      currentUser = { uid: auth.currentUser.uid, email: auth.currentUser.email };
    }
  },

  getUser() {
    return currentUser;
  },

  async signup(email, password) {
    try {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      currentUser = { uid: result.user.uid, email: result.user.email };
      await persistUser(currentUser);
      return { ok: true, user: currentUser };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  },

  async login(email, password) {
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      currentUser = { uid: result.user.uid, email: result.user.email };
      await persistUser(currentUser);
      return { ok: true, user: currentUser };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  },

  async logout() {
    await signOut(auth);
    currentUser = null;
    await persistUser(null);
    return { ok: true };
  }
};

export default FirebaseAuth;

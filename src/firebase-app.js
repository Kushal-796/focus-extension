import { initializeApp, getApps, getApp } from 'firebase/app';
import { FIREBASE_CONFIG } from './firebase-config.js';

let app = null;

export function getFirebaseApp() {
  if (!app) {
    app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
  }
  return app;
}

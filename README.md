# Focus — Cognitive Sensing Layer

A **Chrome Manifest V3 extension** that estimates how focused you are while browsing. It tracks tab activity, idle state, and domain heuristics locally, computes a **Focus Score (0–100)** every minute, and optionally syncs time-series data to **Firebase Firestore** when you sign in.

No backend server to run — the extension runs in Chrome; Firebase is hosted cloud sync only.

---

## Table of contents

- [Features](#features)
- [How it works](#how-it-works)
- [Focus score explained](#focus-score-explained)
- [Privacy and data](#privacy-and-data)
- [Requirements](#requirements)
- [Installation](#installation)
- [Development](#development)
- [Firebase setup](#firebase-setup)
- [Firestore data model](#firestore-data-model)
- [Project structure](#project-structure)
- [Permissions](#permissions)
- [Troubleshooting](#troubleshooting)
- [Chrome Web Store](#chrome-web-store)
- [Limitations](#limitations)
- [License](#license)

---

## Features

- **Focus Score (0–100)** — updated every minute from browsing signals
- **Local-first storage** — events and scores in IndexedDB on your device
- **Domain quality weights** — productive vs distracting sites (customizable in DB)
- **Distraction alerts** — optional notification on rapid tab switching
- **Content script signals** — page visibility and video/audio play state (stored as events)
- **Optional cloud sync** — Firebase Auth (email/password) + Firestore for profiles, snapshots, sessions, and daily summaries
- **Popup dashboard** — sign in, live score, session minutes, tab switches, manual sync

---

## How it works

```text
┌─────────────┐     tab / idle / focus events      ┌──────────────────┐
│   Chrome    │ ─────────────────────────────────► │ Service worker   │
│   (tabs)    │                                    │ (heartbeat 1m)   │
└─────────────┘                                    └────────┬─────────┘
       │                                                      │
       │ visibility / media                                   │ computeFocusScore()
       ▼                                                      ▼
┌─────────────┐                                    ┌──────────────────┐
│  Content    │ ─────────────────────────────────► │ IndexedDB        │
│  script     │                                    │ (focus-db-v1)    │
└─────────────┘                                    └────────┬─────────┘
                                                            │
┌─────────────┐     scoreUpdate / syncStatus               │ sync (if signed in)
│   Popup     │ ◄──────────────────────────────────────────┤
│   (UI)      │ ───────── auth (Firebase) ────────────────►│ Firestore (cloud)
└─────────────┘
```

1. **Background service worker** listens for tab activation, navigation, window focus, and a 1-minute alarm.
2. Each heartbeat loads the last **3 minutes** of events, builds five metrics, and runs `computeFocusScore()` in `src/scoring.js`.
3. Results are saved locally and sent to the popup; if you are signed in, a **focus snapshot** is written to Firestore.
4. **Popup** handles login; auth is shared with the worker via Firebase IndexedDB persistence.

You do **not** need `npm run dev` or any local server while using the extension — only Chrome and (for sync) internet.

---

## Focus score explained

The score is a **weighted blend** of five normalized signals (each mapped to 0–1, then combined and scaled to 0–100).

### Inputs (computed every minute)

| Signal | Source | Notes |
|--------|--------|--------|
| **Session continuity** | `getContinuousActiveMinutes()` | Active span in the last hour until a **5+ minute** gap |
| **Website quality** | Domain weight for the **current** site | Default map below; range about **-2 to +2** |
| **Switch rate** | Domain changes in 3 min ÷ 3 | Approximate switches per minute |
| **Idle** | `chrome.idle` | Penalized if not `active` for 60+ seconds |
| **Stability** | `1 - switches / eventCount` | Fewer domain hops → higher stability |

### Default domain weights

| Domain | Weight |
|--------|--------|
| `github.com`, `leetcode.com` | +1.0 |
| `stackexchange.com` | +0.8 |
| `notion.so` | +0.7 |
| `docs.google.com` | +0.6 |
| `mail.google.com` | +0.1 |
| `reddit.com` | -0.8 |
| `youtube.com`, `instagram.com` | -1.0 |
| Unknown domains | **0** (neutral) |

### Normalization

```js
session     → 1 - exp(-minutes / 20)
website     → (quality + 2) / 4, clamped 0–1
switchRate  → 1 - tanh(rate / 3), clamped 0–1
idle        → 0 if idle, 1 if active
stability   → clamped 0–1
```

### Weights and formula

| Factor | Weight |
|--------|--------|
| Session continuity | 25% |
| Low tab switching | 25% |
| Website quality | 20% |
| Not idle | 15% |
| Stability | 15% |

**Score** = `round(100 × weighted sum)`, clamped to 0–100.

### Distraction notification

Separate from the score. A notification may appear if:

- switch rate **> 6** per minute, or  
- website quality **< -0.5** and switch rate **> 2**

### What the score is not

It does not read page text, keystrokes, or camera/mic. It is a **heuristic** for self-awareness, not a clinical focus metric. Visibility/media events are stored but **not** used in the score formula today.

---

## Privacy and data

| Data | Where | When |
|------|--------|------|
| Tab/domain events, scores | IndexedDB (device) | Always while extension is active |
| Email, uid, snapshots, sessions | Firestore | Only when signed in and sync runs |
| Firebase Auth tokens | IndexedDB (extension origin) | After sign-in |

- Browsing works **offline**; local scoring continues without Firebase.
- Cloud sync requires network and published Firestore rules.
- Do not commit `src/firebase-config.js` with real keys to public repos; use `firebase-config.example.js` as a template.

---

## Requirements

- **Google Chrome** (or Chromium) with Manifest V3 support
- **Node.js 18+** and npm (build only)
- **Firebase project** (optional, for auth + sync)

---

## Installation

### End users (built extension)

```bash
git clone <your-repo-url>
cd focus
npm install
npm run build
```

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the **`dist`** folder (not the repo root)

### First use

1. Click the Focus icon → sign up or sign in (optional; local score works without account)
2. Browse normally; open the popup to see your score
3. After ~1 minute, the score updates from the background heartbeat

---

## Development

```bash
npm install
npm run dev      # watch: rebuilds dist/ on file changes
```

After each rebuild:

1. Reload the extension on `chrome://extensions`
2. Close and reopen the popup
3. Refresh open tabs (avoids “Extension context invalidated” from stale content scripts)

### Scripts

| Command | Description |
|---------|-------------|
| `npm run build` | Production build → `dist/` |
| `npm run dev` | Watch build + regenerate icons |
| `npm test` | Jest tests for `computeFocusScore` |
| `npm run build-zip` | Build and create `focus-extension.zip` for store upload |

`prebuild` runs `scripts/generate-icons.js` automatically.

### What gets built

Vite bundles:

- `popup.html` + popup JS (Firebase Auth UI)
- `service_worker.js` (tracking, scoring, sync)
- `content_script.js` (visibility / media)

`public/manifest.json` and `public/icons/` are copied into `dist/`.

---

## Firebase setup

### 1. Create project

1. [Firebase Console](https://console.firebase.google.com/) → **Add project**
2. Enable **Authentication** → **Email/Password**
3. Enable **Firestore Database** (production mode; you will add rules next)

### 2. Web app config

1. Project settings → **Your apps** → Web app (`</>`)
2. Copy config into the project:

```bash
cp src/firebase-config.example.js src/firebase-config.js
```

Edit `src/firebase-config.js` with your `apiKey`, `authDomain`, `projectId`, etc.

### 3. Firestore security rules (required)

`permission-denied` almost always means rules are missing or not published.

1. Firestore → **Rules**
2. Paste the contents of [`firestore.rules`](firestore.rules)
3. Click **Publish**

Or with Firebase CLI:

```bash
firebase deploy --only firestore:rules
```

### 4. Rebuild and re-authenticate

```bash
npm run build
```

Reload the extension → popup → **Sign out** → **Sign in** again (restores auth for the service worker).

### 5. Verify data

Firestore → **Data** → after 1–2 minutes of browsing:

```text
users
  └── {your-uid}
        ├── email, lastActiveAt, ...
        ├── focusSnapshots/   ← score at each minute
        ├── sessions/         ← event batches
        ├── dailySummaries/
        └── settings/domainWeights
```

---

## Firestore data model

| Path | Description |
|------|-------------|
| `users/{uid}` | User profile (`email`, `lastActiveAt`, `updatedAt`) |
| `users/{uid}/focusSnapshots/{id}` | Point-in-time reading: `score`, `recordedAt`, `domain`, `sessionMinutes`, `tabSwitches`, `switchRate`, `websiteQuality`, `idle`, `stability` |
| `users/{uid}/sessions/{id}` | Browsing event batches (`events`, `lastEventAt`, `syncedAt`) |
| `users/{uid}/dailySummaries/{YYYY-MM-DD}` | Daily `averageScore`, `maxScore`, `minScore`, `topDomains`, `eventCount` |
| `users/{uid}/settings/domainWeights` | Synced domain weight map |

**Sync behavior**

- **Every heartbeat (~1 min)** while signed in: new `focusSnapshots` document  
- **Every 60 s + manual Sync**: events, domain weights, daily summary  
- Local IndexedDB remains the source of truth on device

---

## Project structure

```text
focus/
├── public/
│   ├── manifest.json          # Production manifest (→ dist/)
│   └── icons/                 # Generated PNG icons
├── src/
│   ├── service_worker.js      # Background: tracking, scoring, alarms
│   ├── content_script.js      # Page visibility & media
│   ├── db.js                  # IndexedDB (events, domainWeights, prefs)
│   ├── scoring.js             # Focus score algorithm
│   ├── popup.html / popup.js  # UI: auth, dashboard, sync
│   ├── firebase-app.js        # Shared Firebase app init
│   ├── firebase-session.js    # Auth persistence (popup + worker)
│   ├── firebase-auth.js       # Email/password sign-in
│   ├── firebase-firestore.js  # Firestore writes
│   ├── firebase_sync.js       # Background sync loop
│   ├── firebase-config.js     # Your secrets (gitignored recommended)
│   └── firebase-config.example.js
├── scripts/
│   ├── generate-icons.js
│   └── zip.js
├── tests/
│   └── scoring.test.js
├── firestore.rules
├── vite.config.js
├── jest.config.js
├── manifest.json              # Dev manifest (src/ paths; optional)
└── dist/                      # Load this in Chrome (generated)
```

---

## Permissions

| Permission | Why |
|------------|-----|
| `tabs` | Tab activation and URL domain for scoring |
| `alarms` | 1-minute heartbeat for score updates |
| `storage` | Auth user cache and sync cursor |
| `idle` | Detect system idle state |
| `notifications` | Optional distraction alert |
| `<all_urls>` (host) | Content script on pages; tab URLs |
| Firebase hosts | Auth and Firestore API calls |

---

## Troubleshooting

### `permission-denied` (Create session / Firestore)

- Publish [`firestore.rules`](firestore.rules) in Firebase Console  
- Confirm **Email/Password** auth is enabled  
- Rebuild, reload extension, **sign in again** from popup  
- Ensure `projectId` in `firebase-config.js` matches your Firebase project  

### `Extension context invalidated`

- Happens after reloading the extension while popup/tabs still use the old context  
- **Fix:** Reload extension → close popup → refresh tabs → reopen popup  

### Score stays at `--` or does not update

- Wait ~1 minute for first heartbeat  
- Check service worker is running: `chrome://extensions` → Focus → **Service worker**  
- Click **Refresh** in the popup dashboard  

### Sync shows error but score works locally

- Local IndexedDB does not need Firebase  
- Open service worker console for `Firebase sync init failed` → sign in again  

### `npm run dev` and testing

- Always load **`dist/`** after build, not raw `src/` (Firebase and imports are bundled)  
- Run `npm test` for scoring regression checks  

---

## Chrome Web Store

```bash
npm run build-zip
```

Upload `focus-extension.zip` via the [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole).

### Checklist

- [ ] `npm run build` — test loading `dist/` in Chrome  
- [ ] `npm test` passes  
- [ ] Firestore rules published in production Firebase project  
- [ ] Privacy policy URL (required when collecting account + browsing metadata)  
- [ ] Store listing: description, screenshots, icons 128×128  
- [ ] Single purpose and permission justification for review  
- [ ] Do not ship real API keys in a public repo; use env-specific config for production  

---

## Limitations

- Chrome/Chromium only (Manifest V3)  
- Score is heuristic, not ground-truth attention measurement  
- Domain weights are defaults until you extend tagging/weight UI  
- Service worker may sleep; alarms wake it for scoring  
- Firebase free tier limits apply for sync volume  

---

## License

Private — configure as needed for your distribution.

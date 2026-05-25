<h1 align="center">🎯 Focus</h1>

<p align="center">
  <strong>Cognitive Sensing Layer for Chrome</strong><br/>
  <em>Real-time focus tracking, distraction detection, and productivity insights</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-Active-success" alt="Status">
  <img src="https://img.shields.io/badge/Version-0.1.0-blue" alt="Version">
  <img src="https://img.shields.io/badge/License-MIT-orange" alt="License">
  <img src="https://img.shields.io/badge/Platform-Chrome%20MV3-green" alt="Platform">
  <img src="https://img.shields.io/badge/Built%20With-Firebase-orange" alt="Built With">
</p>

<p align="center">
  <a href="#overview">Overview</a> •
  <a href="#problem-statement">Problem</a> •
  <a href="#features">Features</a> •
  <a href="#tech-stack">Tech Stack</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#folder-structure">Folder Structure</a> •
  <a href="#installation">Installation</a> •
  <a href="#screenshots">Screenshots</a> •
  <a href="#focus-score-explained">Focus Score</a> •
  <a href="#future-scope">Future Scope</a>
</p>

---

## 📌 Overview

**Focus** is a cognitive sensing layer for Chrome that estimates how focused you are while browsing, computing a **Focus Score (0–100) every minute** based on real-time browsing signals.

### What It Does

- Monitors your browser activity in real-time
- Tracks tab switches, idle states, domain quality, and page visibility
- Computes a scientifically-weighted Focus Score
- Stores data locally (IndexedDB) by default
- Optionally syncs to Firebase Firestore for cloud backup and cross-device access

### Why It Matters

Modern workers lose **23 minutes** regaining focus after a distraction. Focus provides **immediate awareness** of your cognitive state, enabling:

✔ **Self-awareness** — Know when you're most productive  
✔ **Pattern recognition** — Identify your distraction triggers  
✔ **Data-driven breaks** — Take intentional pauses, not reactive ones  
✔ **Accountability** — Track focus trends over time  
✔ **Privacy-first** — Your data never leaves your device unless you choose  

---

## 🚨 Problem Statement

Current productivity tools suffer from critical limitations:

### 1. **Reactive vs. Predictive**
Most tools alert you *after* you've lost focus. Focus detects distractions *in real-time*.

### 2. **Fragmented Data**
Browser time tracking, focus apps, and task managers operate in silos. Focus unifies browser behavior with cognitive state.

### 3. **Privacy Violations**
Cloud-first productivity tools collect granular user data. Focus stores everything locally—you control what's synced.

### 4. **Oversimplified Metrics**
"Time on task" ignores quality. A tab switch might indicate context-switching (bad) or research (good). Focus uses intelligent weighting.

### 5. **No Micro-Adaptations**
Existing tools offer coarse-grained insights (daily reports). Focus enables *minute-by-minute* adaptation.

---

## ✨ Features

### 🧠 Focus Tracking

- **Real-time Focus Score (0–100)** — Updated every minute
- **Multi-signal analysis** — Session continuity, website quality, switch rate, idle time, stability
- **Intelligent weighting** — Mathematically optimized focus computation
- **No training required** — Works immediately after installation

### 📊 Analytics

- **Live metrics** — Current focus score, session minutes, tab switches in real-time
- **Event logging** — Every tab activation, window focus change, media activity tracked locally
- **Domain quality insights** — Custom tagging (productive/neutral/distracting)
- **Session summaries** — Aggregated stats per focus session

### ☁️ Cloud Sync (Optional)

- **Firebase Authentication** — Secure email/password login
- **Real-time sync** — Focus snapshots sync to Firestore
- **Session storage** — Historical session data in cloud
- **Daily summaries** — Aggregated focus metrics by date
- **User settings** — Persist preferences across devices

### 🔔 Smart Notifications

- **Distraction alerts** — Optional notifications on rapid tab switching
- **Idle warnings** — Know when your browser hasn't been active
- **Custom domain tags** — Mark sites as productive, neutral, or distracting

### 🎨 Popup Dashboard

- **Sign in/out** — Firebase Auth integration
- **Live focus score** — Current cognitive state at a glance
- **Session stats** — Minutes focused, tab switches, current domain
- **Manual sync** — Force-sync data to Firebase
- **Domain tagger** — Quick-tag sites as you browse

### 🔒 Security & Privacy

- **Local-first architecture** — All computation happens in Chrome
- **Granular permissions** — Only accesses tab URLs and idle state
- **User-controlled sync** — Decide what goes to the cloud
- **Firestore security rules** — Each user can only access their own data
- **No analytics tracking** — No third-party telemetry

---

## 🧰 Tech Stack

| Category | Technology | Purpose |
|----------|-------------|---------|
| **Platform** | Chrome MV3 | Modern extension architecture |
| **Frontend** | Vanilla JS, HTML/CSS | Popup UI and content scripts |
| **Storage** | IndexedDB | Local event and score storage |
| **Authentication** | Firebase Auth | User sign-in (email/password) |
| **Database** | Firestore | Cloud sync for sessions, snapshots, summaries |
| **Build Tool** | Vite | Fast bundling for extension assets |
| **Testing** | Jest | Unit testing for focus score algorithm |
| **Cloud** | Google Cloud | Firebase hosted infrastructure |
| **Icons** | Custom script | Icon generation for multiple resolutions |

---

## 🏗 Architecture

Focus follows a **decoupled, local-first architecture** with optional cloud sync:

```
┌──────────────────────────────────────────────────────────────┐
│                     User's Chrome Browser                    │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌─────────────┐   ┌──────────────────┐   ┌──────────────┐ │
│  │   Popup UI  │   │  Content Script  │   │  Service     │ │
│  │  (Dashboard)│   │  (Page signals)  │   │  Worker      │ │
│  │             │   │                  │   │  (Compute)   │ │
│  └──────┬──────┘   └────────┬─────────┘   └──────┬───────┘ │
│         │                   │                     │          │
│         └───────────────────┴─────────────────────┘          │
│                             │                                 │
│         ┌───────────────────▼──────────────────┐             │
│         │       IndexedDB (Local Storage)      │             │
│         │  • Events     • Scores               │             │
│         │  • Sessions   • Domain weights       │             │
│         └───────────────────┬──────────────────┘             │
│                             │                                 │
└─────────────────────────────┼────────────────────────────────┘
                              │
                    ┌─────────▼─────────┐
                    │   Firebase Auth   │ (Optional)
                    │   + Firestore     │
                    │   (Cloud Sync)    │
                    └───────────────────┘
```

### Workflow

1. **Chrome events** — Tab switches, window focus, content visibility trigger signals
2. **Event logging** — Service worker records to IndexedDB
3. **Heartbeat (1m)** — Service worker wakes up, computes Focus Score
4. **UI update** — Popup and content script receive current score
5. **Cloud sync** — If authenticated, sync snapshots to Firestore
6. **User insights** — Dashboard displays live metrics and history

---

## 📂 Folder Structure

```bash
focus-extension/
│
├── src/
│   ├── service_worker.js       # Main event listener, heartbeat, score compute
│   ├── popup.html              # Dashboard UI
│   ├── popup.js                # Dashboard interaction logic
│   ├── content_script.js       # Page visibility & media events
│   ├── db.js                   # IndexedDB wrapper
│   ├── scoring.js              # Focus Score algorithm
│   ├── firebase_sync.js        # Cloud sync orchestration
│   ├── firebase-app.js         # Firebase app initialization
│   ├── firebase-auth.js        # Authentication logic
│   ├── firebase-firestore.js   # Firestore operations
│   ├── firebase-session.js     # Session management
│   ├── firebase-config.js      # Firebase credentials (local)
│   └── firebase-config.example.js
│
├── public/
│   ├── manifest.json           # Extension manifest
│   └── icons/                  # Generated icons
│
├── icons/
│   └── (source icons before generation)
│
├── tests/
│   └── scoring.test.js         # Jest tests for focus algorithm
│
├── scripts/
│   ├── generate-icons.js       # Icon resizing script
│   └── zip.js                  # Package extension for distribution
│
├── package.json                # Dependencies & scripts
├── vite.config.js              # Build configuration
├── jest.config.js              # Test configuration
├── firestore.rules             # Firestore security rules
└── README.md                   # This file
```

---

## ⚙️ Installation

### Prerequisites

- Chrome browser (any recent version)
- Node.js 18+ (for development)

### User Installation

**From Chrome Web Store** (coming soon)

Or **Load locally:**

1. Clone the repository
```bash
git clone https://github.com/yourusername/focus-extension.git
cd focus-extension
```

2. Install dependencies
```bash
npm install
```

3. Build the extension
```bash
npm run build
```

4. Load in Chrome
   - Open `chrome://extensions/`
   - Enable "Developer mode" (top right)
   - Click "Load unpacked"
   - Select the `dist/` folder

5. *(Optional)* Set up Firebase
   - Copy `firebase-config.example.js` to `firebase-config.js`
   - Add your Firebase credentials
   - Restart extension to enable cloud sync

---

## 🔑 Environment Variables

Create a `src/firebase-config.js` file (copy from `firebase-config.example.js`):

```js
export const FIREBASE_CONFIG = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID'
};
```

Get these from your Firebase Console → Project Settings.

---

## 🔄 Workflow

### How Your Focus Score is Computed

Every minute, the extension:

1. **Gathers inputs** from IndexedDB
   - Session continuity (minutes since last break)
   - Website quality weight (domain-based rating)
   - Switch rate (tab switches per minute)
   - Idle state (is browser active?)
   - Stability (variance in metrics)

2. **Applies weighted computation**
   ```
   Score = 0.25×continuity + 0.20×website + 0.25×switching 
         + 0.15×idle + 0.15×stability
   ```

3. **Normalizes to 0-100 scale** with clamping

4. **Stores in IndexedDB** and displays in popup

### Daily Rhythm

- **Every tab switch** → Recorded as event
- **Every minute** → Focus Score computed
- **On window blur** → Idle flag set
- **On sign in** → Cloud sync enabled
- **Every 5 minutes** (if autosync enabled) → Snapshots pushed to Firestore

---

## 🎯 Focus Score Explained

The **Focus Score (0–100)** reflects your cognitive state across five dimensions:

| Metric | Weight | What It Measures |
|--------|--------|------------------|
| **Session Continuity** | 25% | How long you've been actively browsing without major breaks |
| **Website Quality** | 20% | Whether current domain is tagged productive/neutral/distracting |
| **Switch Rate** | 25% | Frequency of tab switches (high = fragmentation) |
| **Idle State** | 15% | Is your browser actively in use? |
| **Stability** | 15% | Consistency of above metrics over time |

### Examples

- **90-100** — Sustained focus on single productive domain, zero tab switches, active
- **70-89** — Focused work with occasional context switches, mostly productive sites
- **50-69** — Moderate multitasking, mix of productive and distracting sites
- **30-49** — Heavy tab switching, frequent breaks, mostly distracting content
- **0-29** — Idle, highly distracted, or no recent browser activity

---

## 🧠 Challenges Solved

### Challenge 1 — Chrome Extension Module Architecture Conflicts

#### Problem Faced
The extension initially faced major architectural conflicts due to mixing traditional JavaScript script loading with modern ES module-based development. Firebase authentication, popup scripts, and service workers were built using different loading approaches, which resulted in import/export failures and module resolution errors.

Errors such as:

```txt
Cannot use import statement outside a module
Unexpected token 'export'
FirebaseAuth is not defined
```

prevented the extension from functioning correctly and blocked authentication workflows.

#### Solution
The project architecture was restructured to follow a modular development approach using modern ES modules. Script loading dependencies were cleaned up, popup scripts were converted to module-based execution, and Firebase services were reconfigured to work seamlessly with modular imports.

This ensured:

- Clean import/export handling
- Better scalability for future features
- Improved maintainability of extension logic
- Stable communication between popup and background services

---

### Challenge 2 — Firebase Authentication & Content Security Policy (CSP)

#### Problem Faced
Firebase authentication initially failed because Chrome Extensions running on Manifest V3 enforce strict Content Security Policies (CSP). Direct Firebase CDN scripts and incompatible loading methods caused authentication initialization failures.

Errors included:

```txt
Content Security Policy violation
Firebase Auth init error
```

This prevented users from signing in and blocked backend connectivity.

#### Solution
Firebase integration was redesigned to comply with Chrome Extension security restrictions. Authentication was migrated to a secure module-based architecture and configured for extension-safe execution.

The implementation ensured:

- Secure user authentication
- Manifest V3 compatibility
- Stable Firebase initialization
- Future-ready backend integration for analytics and personalization

---

### Challenge 3 — Service Worker & Local Database Failures

#### Problem Faced
The background service worker repeatedly crashed due to undefined database references and improper loading of local tracking utilities.

Errors such as:

```txt
ReferenceError: DB is not defined
```

caused session tracking, event logging, and background monitoring to stop functioning.

#### Solution
The service worker architecture was redesigned to properly initialize database utilities and establish stable communication between tracking components.

This enabled:

- Continuous browser activity tracking
- Reliable event logging
- Stable focus monitoring
- Better scalability for future AI processing pipelines

---

### Challenge 4 — Chrome Extension Communication Failures

#### Problem Faced
Popup scripts and background services initially failed to communicate due to runtime messaging issues, resulting in broken UI actions and non-functional buttons.

Common failures included:

```txt
Could not establish connection.
Receiving end does not exist.
```

This prevented login/logout workflows and real-time data updates.

#### Solution
The messaging architecture between popup, background service worker, and local storage was redesigned to ensure reliable communication channels.

This established:

- Stable popup interactions
- Reliable focus score updates
- Seamless authentication workflows
- Better synchronization across extension components

---

## ⚡ Performance Optimizations

- **Efficient event storage** — IndexedDB batch writes reduce I/O
- **Computed fields** — Focus Score is cached, not recomputed on every access
- **Lazy sync** — Cloud operations don't block UI thread
- **Minimal permissions** — Only requests necessary Chrome permissions
- **Small payload** — Core extension is <500KB uncompressed

---

## 🔒 Security Measures

- **Content Security Policy** — Restricts inline scripts, only trusted Firebase domains
- **Firebase Auth** — Secure email/password authentication
- **Firestore Rules** — User-scoped data access control (UID-based)
- **No sensitive logging** — URLs are parsed to domain only, never logged
- **HTTPS only** — All Firebase communication is encrypted
- **Local data isolation** — IndexedDB is per-browser, not shared

---


# 🚀 Future Scope

### 🧠 AI-Based Dynamic Break System

The extension will evolve beyond traditional Pomodoro timers by introducing an AI-powered dynamic break engine. Instead of fixed intervals, breaks will be intelligently generated based on concentration levels, fatigue signals, distraction patterns, and cognitive performance.

#### Potential Capabilities
- Micro breaks during mild fatigue
- Recovery breaks after cognitive exhaustion
- AI-suggested nap schedules
- Personalized rest recommendations

---

### 📊 Concentration Intelligence Dashboard

A dedicated analytics dashboard will be introduced to visualize user focus behavior and productivity trends over time.

#### Insights May Include
- Peak concentration hours
- Daily focus heatmaps
- Weekly productivity patterns
- Distraction frequency analysis
- Best-performing work sessions

---

### 🕒 Circadian Productivity Intelligence

The system will learn how concentration varies across different times of the day and adapt schedules accordingly.

#### Example AI Insights

```txt
Best Focus Window:
5:30 AM – 8:30 AM

Low Energy Window:
2:00 PM – 4:00 PM
```

#### Future Learning Models
- Morning vs night productivity
- Sleep impact on focus
- Weekly behavioral trends
- Personal energy cycles

---

### ✅ AI Task Manager & Smart Scheduling

Users will be able to input multiple tasks with deadlines, while the AI automatically arranges schedules based on:

- Task complexity
- Urgency
- Required concentration level
- Historical productivity patterns

#### Example Scheduling

```txt
6:00 AM → Deep Work (DSA)
2:00 PM → Medium Cognitive Tasks
9:00 PM → Revision & Low Focus Tasks
```

This transforms the extension from a tracker into an intelligent productivity assistant.

---

### 🔔 Smart Intervention & Distraction Recovery

The extension will proactively detect distraction spirals and intervene in real time.

#### Example Interventions

```txt
"You've switched tabs frequently in the last 5 minutes."

"Looks like your concentration is dropping. Take a short reset?"
```

This feature aims to reduce unconscious distraction cycles and improve sustained attention.

---

### 🌙 Sleep & Fatigue Correlation

Future versions will incorporate sleep-awareness to understand how rest quality impacts concentration.

#### Potential Features
- Sleep-based focus prediction
- Fatigue forecasting
- Smart nap recommendations
- Personalized energy optimization

---

### 🌐 Multi-Platform Expansion

The current Chrome Extension architecture will later expand into:

- Web Dashboard
- Desktop Productivity Assistant
- Cross-browser support
- Mobile companion experience

This will create a unified cognitive productivity ecosystem.

---

### 🤖 Personalized Cognitive AI Model

Long-term development aims to build a personalized AI model capable of understanding each user’s unique concentration behavior.

The AI may eventually predict:

> When the user is most productive, when breaks are needed, and how tasks should be dynamically rearranged for maximum efficiency.

This becomes the long-term intelligence layer of **Focus**.

---

## 🛠 Development

### Setup Dev Environment

```bash
npm install
npm run dev
```

This watches `src/` and rebuilds to `dist/` on changes. Load `dist/` in Chrome to test.

### Run Tests

```bash
npm test
```

Tests focus score algorithm with various input scenarios.

### Build for Production

```bash
npm run build-zip
```

Creates `focus-extension.zip` ready for Chrome Web Store submission.

---

## 📊 Firestore Data Model

```
users/{userId}
├── focusSnapshots/{snapshotId}
│   ├── timestamp
│   ├── score
│   ├── sessionMinutes
│   ├── tabSwitches
│   └── domain
│
├── sessions/{sessionId}
│   ├── startTime
│   ├── endTime
│   ├── averageScore
│   ├── topDomains
│   └── totalSwitches
│
├── dailySummaries/{YYYY-MM-DD}
│   ├── totalFocusMinutes
│   ├── averageScore
│   ├── mostProductiveDomain
│   └── productivityTrend
│
└── settings/{settingId}
    ├── autoSync
    ├── domainWeights
    └── notificationPreferences
```

---

## 🔐 Firestore Rules

User-scoped access control. Each user can only read/write their own data:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

---

## ⚠️ Permissions Explained

| Permission | Why Needed |
|------------|-----------|
| `tabs` | Read active tab URL to determine domain |
| `alarms` | Schedule 1-minute heartbeat for score computation |
| `storage` | Cache user auth state and settings |
| `idle` | Detect if browser is idle (user AFK) |
| `notifications` | Show distraction alerts |
| `<all_urls>` | Inject content script on all pages |
| Firebase domains | Connect to Firebase Auth & Firestore |

---

## 🐛 Troubleshooting

### Focus Score always shows 100?

- Check IndexedDB is enabled in Chrome
- Ensure events are being recorded (check service worker logs)
- Verify domain weights are loaded

### Firebase sync not working?

- Confirm `firebase-config.js` has correct credentials
- Check Firestore rules allow your user
- Sign out and sign back in to reinitialize

### Extension not loading?

- Verify `npm run build` completed without errors
- Check Developer mode is enabled in `chrome://extensions/`
- Clear Chrome cache and reload extension

---

## 📄 License

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for details.

---

<p align="center">
Built with ❤️ by <strong>Nitin</strong>
</p>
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

import FirebaseAuth from './firebase-auth.js';

const STORAGE_KEY = 'focus_user';
let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {
  initializePopup();
});

async function initializePopup() {
  await FirebaseAuth.init();
  currentUser = FirebaseAuth.getUser();
  if (!currentUser) {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    currentUser = stored[STORAGE_KEY] || null;
  }

  bindAuthEvents();
  bindDashboardEvents();

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'authStateChanged') {
      currentUser = msg.user;
      updateUI();
    }
    if (msg.type === 'scoreUpdate') {
      updateScoreDisplay(msg.score, msg.metrics);
      if (msg.insights) renderInsights(msg.insights);
    }
    if (msg.type === 'syncStatus') {
      updateSyncStatus(msg.status);
    }
  });

  await updateUI();
}

function bindAuthEvents() {
  document.getElementById('loginBtn')?.addEventListener('click', handleLogin);
  document.getElementById('signupBtn')?.addEventListener('click', handleSignup);
  document.getElementById('switchToSignup')?.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('loginForm').style.display = 'none';
    document.getElementById('signupForm').style.display = 'block';
    clearAuthError();
  });
  document.getElementById('switchToLogin')?.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('signupForm').style.display = 'none';
    document.getElementById('loginForm').style.display = 'block';
    clearAuthError();
  });
  document.getElementById('logoutBtn')?.addEventListener('click', handleLogout);
}

function bindDashboardEvents() {
  document.getElementById('refreshBtn')?.addEventListener('click', refreshDashboard);
  document.getElementById('syncBtn')?.addEventListener('click', async () => {
    updateSyncStatus('syncing');
    const result = await chrome.runtime.sendMessage({ type: 'triggerSync' });
    if (!result?.ok) updateSyncStatus('error');
  });
}

async function handleLogin() {
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  if (!email || !password) return showAuthError('Please enter email and password');

  const result = await FirebaseAuth.login(email, password);
  if (result.ok) {
    currentUser = result.user;
    clearAuthForm();
    await updateUI();
  } else {
    showAuthError(result.error);
  }
}

async function handleSignup() {
  const email = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;
  if (!email || !password) return showAuthError('Please enter email and password');
  if (password.length < 6) return showAuthError('Password must be at least 6 characters');

  const result = await FirebaseAuth.signup(email, password);
  if (result.ok) {
    currentUser = result.user;
    clearAuthForm();
    await updateUI();
  } else {
    showAuthError(result.error);
  }
}

async function handleLogout() {
  await FirebaseAuth.logout();
  currentUser = null;
  await updateUI();
}

async function refreshDashboard() {
  try {
    const data = await chrome.runtime.sendMessage({ type: 'getDashboard' });
    if (data) updateScoreDisplay(data.score, data);
    if (data?.insights) renderInsights(data.insights);
    if (data?.sync) {
      updateSyncStatus(data.sync.syncing ? 'syncing' : data.sync.enabled ? 'synced' : 'offline');
    }
  } catch (e) {
    console.error('refreshDashboard', e);
  }
}

async function updateUI() {
  const authPanel = document.getElementById('authPanel');
  const dashboard = document.getElementById('dashboard');
  const userBtn = document.getElementById('userBtn');

  if (currentUser) {
    authPanel.classList.remove('show');
    dashboard.classList.add('show');
    userBtn.textContent = currentUser.email || 'Signed in';
    await refreshDashboard();
    updateSyncStatus('synced');
  } else {
    authPanel.classList.add('show');
    dashboard.classList.remove('show');
    userBtn.textContent = 'Not signed in';
    updateSyncStatus('offline');
  }
}

function updateScoreDisplay(score, metrics) {
  const scoreEl = document.getElementById('score');
  if (scoreEl && score !== undefined) scoreEl.textContent = score;

  if (metrics) {
    const focusTime = document.getElementById('focusTime');
    const tabSwitches = document.getElementById('tabSwitches');
    if (focusTime) focusTime.textContent = metrics.sessionMinutes ?? '--';
    if (tabSwitches) tabSwitches.textContent = metrics.tabSwitches ?? '--';
  }
}

function renderInsights(insights) {
  const bestWindowEl = document.getElementById('bestWindow');
  const predictedScoreEl = document.getElementById('predictedScore');
  const predictedNextEl = document.getElementById('predictedNext');
  const taskSuggestionEl = document.getElementById('taskSuggestion');
  const topDistractionsEl = document.getElementById('topDistractions');
  const heatmapEl = document.getElementById('heatmap');

  if (!insights) return;

  if (bestWindowEl) bestWindowEl.textContent = insights.bestWindow || '--';

  const nowPred = typeof insights.predictedNow === 'number' ? Math.round(insights.predictedNow) : null;
  const nextPred =
    typeof insights.predictedNextHour === 'number' ? Math.round(insights.predictedNextHour) : null;

  if (predictedScoreEl) predictedScoreEl.textContent = nowPred == null ? '--' : String(nowPred);
  if (predictedNextEl) predictedNextEl.textContent = nextPred == null ? 'Next hour: --' : `Next hour: ${nextPred}`;

  if (taskSuggestionEl) taskSuggestionEl.textContent = insights.taskSuggestion || '--';

  if (topDistractionsEl) {
    const list = Array.isArray(insights.topDistractions) ? insights.topDistractions : [];
    if (!list.length) {
      topDistractionsEl.textContent = '--';
    } else {
      topDistractionsEl.innerHTML = list
        .slice(0, 5)
        .map((d) => {
          const minutes = typeof d.ms === 'number' ? Math.round(d.ms / 60000) : null;
          const suffix = minutes == null ? '' : ` (${minutes}m)`;
          return `${d.domain}${suffix}`;
        })
        .join('<br/>');
    }
  }

  if (heatmapEl) {
    heatmapEl.innerHTML = '';
    const vals = Array.isArray(insights.heatmap24) ? insights.heatmap24 : [];
    for (let i = 0; i < 24; i++) {
      const cell = document.createElement('div');
      cell.className = 'heatmap-cell';
      const v = vals[i];
      if (typeof v === 'number') {
        const clamped = Math.max(0, Math.min(100, v));
        const hue = (clamped / 100) * 120; // red(0) → green(120)
        cell.style.background = `hsl(${hue}, 75%, 50%)`;
      }
      heatmapEl.appendChild(cell);
    }
  }
}

function showAuthError(message) {
  const errorEl = document.getElementById('authError');
  if (errorEl) {
    errorEl.textContent = message;
    errorEl.style.display = 'block';
  }
}

function clearAuthError() {
  const errorEl = document.getElementById('authError');
  if (errorEl) {
    errorEl.style.display = 'none';
    errorEl.textContent = '';
  }
}

function clearAuthForm() {
  ['email', 'password', 'signupEmail', 'signupPassword'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  clearAuthError();
}

function updateSyncStatus(status) {
  const syncDot = document.getElementById('syncDot');
  const syncStatusEl = document.getElementById('syncStatus');
  if (!syncDot || !syncStatusEl) return;

  syncDot.className = 'sync-dot';
  const labels = {
    syncing: 'Syncing...',
    synced: 'Cloud synced',
    error: 'Sync error',
    offline: 'Local only'
  };
  syncDot.classList.add(status === 'synced' ? 'synced' : status === 'syncing' ? 'syncing' : 'error');
  syncStatusEl.textContent = labels[status] || 'Local only';
}

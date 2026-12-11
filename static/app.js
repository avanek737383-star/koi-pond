import { PondScene, POND_STYLES } from './pondScene.js';
import { computeSunState, estimateFallbackCoords } from './sun.js';

const STORAGE_PREFS_KEY = 'koi_pond_prefs_v1';
const STORAGE_GEO_KEY = 'koi_pond_geo_v1';

const DEFAULT_PREFS = {
  viewMode: 'top',
  style: 'zen',
  koiCount: 10,
  leaves: true,
  rocks: true,
  reeds: true,
  ripples: true,
  ambient: true,
  shimmer: true,
  lightingMode: 'auto',
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function detectDeviceLabel() {
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Web';
}

function getClientId() {
  let id = sessionStorage.getItem('koi_client_id');
  if (!id) {
    id = `c_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    sessionStorage.setItem('koi_client_id', id);
  }
  return id;
}

function formatTimeAgo(epochSec) {
  const diff = Math.max(0, Math.floor(Date.now() / 1000 - epochSec));
  if (diff < 10) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(epochSec * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatClockTime(epochSec) {
  return new Date(epochSec * 1000).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

// DOM Elements
const canvas = document.getElementById('pond-canvas');
const wakeBtn = document.getElementById('wake-btn');
const wakeText = document.getElementById('wake-text');
const menuBtn = document.getElementById('menu-btn');
const musicBtn = document.getElementById('music-btn');
const musicText = document.getElementById('music-text');
const fullscreenBtn = document.getElementById('fullscreen-btn');
const fullscreenExitBtn = document.getElementById('fullscreen-exit-btn');
const menuBadge = document.getElementById('menu-badge');
const drawer = document.getElementById('drawer');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const closeDrawerBtn = document.getElementById('close-drawer-btn');
const viewButtons = Array.from(document.querySelectorAll('[data-view]'));
const lightButtons = Array.from(document.querySelectorAll('[data-light]'));
const styleGrid = document.getElementById('style-grid');
const hintToast = document.getElementById('hint-toast');

// Stats DOM
const statTotalBaits = document.getElementById('stat-total-baits');
const statTodayBaits = document.getElementById('stat-today-baits');
const statTotalEaten = document.getElementById('stat-total-eaten');
const statTotalStartles = document.getElementById('stat-total-startles');
const statViewers = document.getElementById('stat-viewers');
const feedLogList = document.getElementById('feed-log-list');
const clearStatsBtn = document.getElementById('clear-stats-btn');

// Sun / Geo DOM
const sunPhaseText = document.getElementById('sun-phase-text');
const sunTimesText = document.getElementById('sun-times-text');
const geoSourceText = document.getElementById('geo-source-text');
const refreshGeoBtn = document.getElementById('refresh-geo-btn');

// Toggle Inputs
const koiCountSlider = document.getElementById('koi-count-slider');
const koiCountVal = document.getElementById('koi-count-val');
const toggleLeaves = document.getElementById('toggle-leaves');
const toggleRocks = document.getElementById('toggle-rocks');
const toggleReeds = document.getElementById('toggle-reeds');
const toggleRipples = document.getElementById('toggle-ripples');
const toggleShimmer = document.getElementById('toggle-shimmer');
const toggleAmbient = document.getElementById('toggle-ambient');

const prefs = loadPrefs();
const clientId = getClientId();
const deviceLabel = detectDeviceLabel();
const seenFeedIds = new Set();

// --- Wake Lock Manager (OFF by default) ---
let wakeDesired = false;
let wakeSentinel = null;

function renderWakeUi(statusOverride = null) {
  if (statusOverride) {
    wakeBtn.dataset.active = 'false';
    wakeText.textContent = statusOverride;
    return;
  }
  const active = Boolean(wakeSentinel && !wakeSentinel.released);
  wakeBtn.dataset.active = active ? 'true' : 'false';
  wakeBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  wakeText.textContent = active ? 'Wake ON' : 'Wake OFF';
}

async function acquireWakeLock() {
  if (!('wakeLock' in navigator)) {
    wakeDesired = false;
    renderWakeUi('Wake N/A');
    return;
  }
  try {
    wakeSentinel = await navigator.wakeLock.request('screen');
    wakeSentinel.addEventListener('release', () => {
      wakeSentinel = null;
      renderWakeUi();
    });
    renderWakeUi();
  } catch {
    wakeSentinel = null;
    renderWakeUi();
  }
}

async function releaseWakeLock() {
  if (wakeSentinel) {
    try {
      await wakeSentinel.release();
    } catch {
      // ignore
    }
    wakeSentinel = null;
  }
  renderWakeUi();
}

wakeBtn.addEventListener('click', async () => {
  if (!('wakeLock' in navigator)) {
    renderWakeUi('Wake N/A');
    return;
  }
  wakeDesired = !wakeDesired;
  if (wakeDesired) {
    await acquireWakeLock();
  } else {
    await releaseWakeLock();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wakeDesired && !wakeSentinel) {
    acquireWakeLock();
  }
});

renderWakeUi();

// --- Pond Scene Initialization ---
const pond = new PondScene(canvas, {
  onPelletEaten: (pellet) => {
    if (pellet.feedEventId) {
      fetch('/api/eat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          feed_event_id: pellet.feedEventId,
          count: 1,
          client_id: clientId,
        }),
      }).catch(() => {});
    }
  },
  onStartle: () => {
    fetch('/api/startle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId }),
    }).catch(() => {});
  },
});

pond.setOptions({
  style: prefs.style,
  koiCount: prefs.koiCount,
  leaves: prefs.leaves,
  rocks: prefs.rocks,
  reeds: prefs.reeds,
  ripples: prefs.ripples,
  shimmer: prefs.shimmer,
  ambient: prefs.ambient,
});
pond.setViewMode(prefs.viewMode);
document.body.dataset.viewMode = prefs.viewMode;

// Responsive resize handling (portrait, landscape, fullscreen transitions).
// Fullscreen/orientation changes report stale sizes for a beat, so resize
// now and again once the transition settles.
let resizeRaf = null;
function schedulePondResize() {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    resizeRaf = null;
    pond.resize(window.innerWidth, window.innerHeight);
  });
  setTimeout(() => pond.resize(window.innerWidth, window.innerHeight), 300);
}
const resizeObserver = new ResizeObserver(schedulePondResize);
resizeObserver.observe(document.body);
window.addEventListener('resize', schedulePondResize);
window.addEventListener('orientationchange', schedulePondResize);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', schedulePondResize);
}

// --- Fullscreen (Andrew, Dec 10, 2026) ---
// True fullscreen where the browser allows it (hides tab/header chrome in
// both orientations); iOS Safari on iPhone has no element fullscreen, so
// there an immersive CSS mode fills the dynamic viewport and hides our own
// header instead. Either way a persistent X sits upper-right to exit, and
// the music button stays put upper-left.
function nativeFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function isImmersive() {
  return document.body.classList.contains('is-immersive');
}

function syncFullscreenUi() {
  const active = Boolean(nativeFullscreenElement()) || isImmersive();
  document.body.classList.toggle('is-fullscreen', active);
  fullscreenExitBtn.hidden = !active;
  fullscreenBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  fullscreenBtn.setAttribute(
    'aria-label',
    active ? 'Exit Full Screen' : 'Enter Full Screen'
  );
  schedulePondResize();
}

async function enterFullscreen() {
  closeDrawer();
  const root = document.documentElement;
  const request =
    root.requestFullscreen || root.webkitRequestFullscreen || null;
  if (request) {
    try {
      const result = request.call(root);
      if (result && typeof result.catch === 'function') await result;
    } catch {
      // Fall through to immersive mode below.
    }
    if (nativeFullscreenElement()) {
      syncFullscreenUi();
      return;
    }
  }
  document.body.classList.add('is-immersive');
  syncFullscreenUi();
  // Nudge iOS Safari to collapse its chrome where it is willing.
  window.scrollTo(0, 1);
}

async function exitFullscreen() {
  if (nativeFullscreenElement()) {
    const exit =
      document.exitFullscreen || document.webkitExitFullscreen || null;
    if (exit) {
      try {
        const result = exit.call(document);
        if (result && typeof result.catch === 'function') await result;
      } catch {
        // fullscreenchange (or the sync below) settles the UI either way.
      }
    }
  }
  document.body.classList.remove('is-immersive');
  syncFullscreenUi();
}

fullscreenBtn.addEventListener('click', () => {
  if (nativeFullscreenElement() || isImmersive()) exitFullscreen();
  else enterFullscreen();
});
fullscreenExitBtn.addEventListener('click', exitFullscreen);
document.addEventListener('fullscreenchange', syncFullscreenUi);
document.addEventListener('webkitfullscreenchange', syncFullscreenUi);
document.addEventListener('keydown', (e) => {
  // Native fullscreen exits on Esc by itself; immersive needs a hand.
  if (e.key === 'Escape' && isImmersive() && !nativeFullscreenElement()) {
    exitFullscreen();
  }
});
syncFullscreenUi();

// --- Background Music (Andrew, Dec 10, 2026; slideshow model) ---
// One press starts the slideshow's gentle-piano stash, served in place by
// /music/ + /api/music/playlist. Shuffled loop, 4s crossfades, and no
// stop/pause/skip controls after starting -- the button stays at the top
// (fullscreen included) as a quiet "Playing" indicator. If the stash is
// unreachable the button re-arms so a retry is possible instead of silence.
const MUSIC_FADE_SEC = 4;
const MUSIC_TARGET_VOL = 0.85;
let musicStarted = false;
let musicTracks = [];
let musicQueue = [];
let musicLastTrack = null;
const musicDecks = [new Audio(), new Audio()];
let musicActive = 0;
let musicCrossfading = false;
let musicErrorStreak = 0;
musicDecks.forEach((d) => {
  d.preload = 'auto';
});

function musicShuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function musicBuildQueue() {
  musicQueue = musicShuffle(musicTracks.slice());
  if (musicQueue.length > 1 && musicQueue[0] === musicLastTrack) {
    [musicQueue[0], musicQueue[1]] = [musicQueue[1], musicQueue[0]];
  }
}

function musicRamp(deck, toVol, seconds, done) {
  const steps = Math.max(1, Math.round(seconds * 10));
  const fromVol = deck.volume;
  const delta = (toVol - fromVol) / steps;
  let n = 0;
  const t = setInterval(() => {
    n++;
    deck.volume = Math.min(1, Math.max(0, fromVol + delta * n));
    if (n >= steps) {
      clearInterval(t);
      deck.volume = toVol;
      if (done) done();
    }
  }, 100);
}

function musicPlayFromQueue(fadeInSec) {
  if (!musicQueue.length) musicBuildQueue();
  if (!musicQueue.length) return;
  const track = musicQueue.shift();
  musicLastTrack = track;
  const deck = musicDecks[musicActive];
  deck.src = '/music/' + encodeURIComponent(track);
  deck.volume = 0;
  const p = deck.play();
  if (p && typeof p.catch === 'function') {
    p.catch(() => musicHandleError(deck));
  }
  musicRamp(deck, MUSIC_TARGET_VOL, fadeInSec, null);
}

function musicBeginCrossfade() {
  if (musicCrossfading || musicTracks.length < 1) return;
  musicCrossfading = true;
  const oldDeck = musicDecks[musicActive];
  musicActive = 1 - musicActive;
  musicPlayFromQueue(MUSIC_FADE_SEC);
  musicRamp(oldDeck, 0, MUSIC_FADE_SEC, () => {
    oldDeck.pause();
    oldDeck.removeAttribute('src');
    oldDeck.load();
    musicCrossfading = false;
  });
}

function musicResetButton() {
  musicStarted = false;
  musicBtn.disabled = false;
  musicBtn.dataset.active = 'false';
  musicBtn.setAttribute('aria-pressed', 'false');
  musicBtn.setAttribute('aria-label', 'Start Music');
  musicBtn.title = 'Start Music';
  musicText.textContent = 'Music';
}

function musicHandleError(deck) {
  if (!musicStarted) return;
  if (deck !== musicDecks[musicActive]) return;
  musicErrorStreak++;
  if (musicErrorStreak > musicTracks.length + 1) {
    musicResetButton(); // stash unreachable: re-arm rather than sit silent
    return;
  }
  setTimeout(() => {
    if (musicStarted) musicPlayFromQueue(1.5);
  }, 400);
}

musicDecks.forEach((deck) => {
  deck.addEventListener('error', () => musicHandleError(deck), true);
  deck.addEventListener('playing', () => {
    musicErrorStreak = 0;
  });
  deck.addEventListener('ended', () => {
    if (deck === musicDecks[musicActive] && !musicCrossfading && musicStarted) {
      musicActive = 1 - musicActive;
      musicPlayFromQueue(1.5);
    }
  });
});

// Start the next track MUSIC_FADE_SEC before the current one ends.
setInterval(() => {
  if (!musicStarted || musicCrossfading) return;
  const deck = musicDecks[musicActive];
  if (!deck.duration || deck.paused) return;
  const remaining = deck.duration - deck.currentTime;
  if (remaining <= MUSIC_FADE_SEC + 0.05 && remaining > 0) {
    musicBeginCrossfade();
  }
}, 250);

musicBtn.addEventListener('click', async () => {
  if (musicStarted) return;
  musicStarted = true;
  musicBtn.disabled = true;
  musicBtn.dataset.active = 'true';
  musicBtn.setAttribute('aria-pressed', 'true');
  musicBtn.setAttribute('aria-label', 'Music Playing');
  musicBtn.title = 'Music Playing';
  musicText.textContent = 'Playing';
  try {
    const res = await fetch('/api/music/playlist');
    if (!res.ok) throw new Error(`playlist ${res.status}`);
    const data = await res.json();
    musicTracks = data.tracks || [];
  } catch {
    musicResetButton();
    return;
  }
  if (!musicTracks.length) {
    musicResetButton();
    return;
  }
  musicBuildQueue();
  musicPlayFromQueue(2);
});

// --- Solar / Day-Night Lighting ---
let currentCoords = (() => {
  try {
    const raw = localStorage.getItem(STORAGE_GEO_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number') {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return estimateFallbackCoords();
})();

function updateSunLighting() {
  const sun = computeSunState(new Date(), currentCoords.lat, currentCoords.lon);
  let daylight = sun.daylight;
  let goldenHour = sun.goldenHour;
  let isDarkUi = sun.isDark;

  if (prefs.lightingMode === 'day') {
    daylight = 1.0;
    goldenHour = 0.0;
    isDarkUi = false;
  } else if (prefs.lightingMode === 'night') {
    daylight = 0.0;
    goldenHour = 0.0;
    isDarkUi = true;
  }

  document.body.dataset.theme = isDarkUi ? 'dark' : 'light';
  pond.setSunFactor(daylight, goldenHour);

  sunPhaseText.textContent =
    prefs.lightingMode === 'auto'
      ? `${sun.phase} (${Math.round(sun.elevationDeg)}°)`
      : `Manual ${prefs.lightingMode === 'day' ? 'Day' : 'Night'} (Sun: ${sun.phase})`;
  sunTimesText.textContent = `Sunrise ${sun.sunriseText} · Sunset ${sun.sunsetText}`;
  geoSourceText.textContent =
    currentCoords.source === 'gps'
      ? `Location: ${currentCoords.lat.toFixed(2)}°, ${currentCoords.lon.toFixed(2)}°`
      : `Est. from timezone (${currentCoords.lat.toFixed(1)}°, ${currentCoords.lon.toFixed(1)}°)`;
}

function requestGeolocation(manual = false) {
  if (!('geolocation' in navigator)) return;
  if (!manual && localStorage.getItem(STORAGE_GEO_KEY)) return;

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      currentCoords = {
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        source: 'gps',
      };
      localStorage.setItem(STORAGE_GEO_KEY, JSON.stringify(currentCoords));
      updateSunLighting();
    },
    () => {
      if (!localStorage.getItem(STORAGE_GEO_KEY)) {
        localStorage.setItem(STORAGE_GEO_KEY, JSON.stringify(currentCoords));
      }
      updateSunLighting();
    },
    { enableHighAccuracy: false, timeout: 6000, maximumAge: 3600000 }
  );
}

refreshGeoBtn.addEventListener('click', () => requestGeolocation(true));
requestGeolocation(false);
updateSunLighting();
setInterval(updateSunLighting, 30000);

// --- Pointer / Touch Tap, Double-Tap & 3D Grab Cursor ---
let pointerDownInfo = null;
let lastTapTime = 0;
let lastTapX = 0;
let lastTapY = 0;

function toNdc(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    ndcX: ((clientX - rect.left) / rect.width) * 2 - 1,
    ndcY: -((clientY - rect.top) / rect.height) * 2 + 1,
  };
}

async function triggerFeedAt(ndcX, ndcY) {
  const pt = pond.handleDoubleTap(ndcX, ndcY);
  const pelletCount = 6;
  const tempBatch = [];

  const prevLen = pond.pellets.length;
  pond.spawnFeedPellets(pt.normX, pt.normY, pelletCount, null);
  for (let i = prevLen; i < pond.pellets.length; i++) {
    tempBatch.push(pond.pellets[i]);
  }

  try {
    const resp = await fetch('/api/feed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        norm_x: pt.normX,
        norm_y: pt.normY,
        pellet_count: pelletCount,
        client_id: clientId,
        device_label: deviceLabel,
        view_mode: prefs.viewMode,
        tz_offset_min: new Date().getTimezoneOffset(),
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      if (data.event && data.event.id) {
        seenFeedIds.add(data.event.id);
        for (const p of tempBatch) {
          p.feedEventId = data.event.id;
        }
      }
      if (data.stats) {
        renderStats(data.stats);
      }
    }
  } catch {
    // Offline fallback
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  canvas.classList.add('dragging');
  pointerDownInfo = {
    x: e.clientX,
    y: e.clientY,
    time: performance.now(),
    id: e.pointerId,
  };
});

function clearDragState() {
  canvas.classList.remove('dragging');
}

canvas.addEventListener('pointercancel', () => {
  clearDragState();
  pointerDownInfo = null;
});

canvas.addEventListener('pointerleave', clearDragState);
window.addEventListener('pointerup', clearDragState);

canvas.addEventListener('pointerup', (e) => {
  clearDragState();
  if (!pointerDownInfo || e.pointerId !== pointerDownInfo.id) return;
  const moveDist = Math.hypot(e.clientX - pointerDownInfo.x, e.clientY - pointerDownInfo.y);
  const holdDuration = performance.now() - pointerDownInfo.time;
  pointerDownInfo = null;

  if (moveDist > 14 || holdDuration > 380) return;

  const now = performance.now();
  const { ndcX, ndcY } = toNdc(e.clientX, e.clientY);
  const sinceLast = now - lastTapTime;
  const distLast = Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY);

  if (sinceLast > 20 && sinceLast < 300 && distLast < 34) {
    lastTapTime = 0;
    triggerFeedAt(ndcX, ndcY);
  } else {
    lastTapTime = now;
    lastTapX = e.clientX;
    lastTapY = e.clientY;
    pond.handleSingleTap(ndcX, ndcY);
  }
});

canvas.addEventListener('dblclick', (e) => e.preventDefault());

// --- Synced Stats & Server-Sent Events ---
function renderStats(stats) {
  if (!stats) return;
  statTotalBaits.textContent = String(stats.total_baits ?? 0);
  statTodayBaits.textContent = String(stats.today_baits ?? 0);
  statTotalEaten.textContent = String(stats.total_eaten ?? 0);
  statTotalStartles.textContent = String(stats.total_startles ?? 0);
  if (typeof stats.connected_clients === 'number') {
    statViewers.textContent = String(stats.connected_clients);
  }
  menuBadge.textContent = String(stats.total_baits ?? 0);

  const recent = stats.recent || [];
  if (recent.length === 0) {
    feedLogList.innerHTML =
      '<div class="empty-log">No feedings logged yet. Double-tap the pond to drop bait!</div>';
    return;
  }

  feedLogList.innerHTML = recent
    .map((ev) => {
      const ago = formatTimeAgo(ev.created_epoch);
      const clock = formatClockTime(ev.created_epoch);
      const eaten = ev.eaten_count ?? 0;
      const total = ev.pellet_count ?? 0;
      return `
        <div class="log-item">
          <div class="log-main">
            <span class="log-baits">+${total} baits</span>
            <span class="log-meta">${escapeHtml(ev.device_label || 'Web')} · ${escapeHtml(ev.view_mode || 'top')}</span>
          </div>
          <div class="log-sub">
            <span>${eaten}/${total} eaten</span>
            <span title="${clock}">${ago} (${clock})</span>
          </div>
        </div>
      `;
    })
    .join('');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

let statsRefreshTimer = null;
async function fetchStats() {
  try {
    const tz = new Date().getTimezoneOffset();
    const resp = await fetch(`/api/stats?tz_offset_min=${tz}&limit=50`);
    if (resp.ok) {
      const data = await resp.json();
      renderStats(data);
    }
  } catch {
    // ignore transient network glitches
  }
}

function scheduleStatsRefresh() {
  if (statsRefreshTimer) return;
  statsRefreshTimer = setTimeout(() => {
    statsRefreshTimer = null;
    fetchStats();
  }, 320);
}

function connectEventStream() {
  const es = new EventSource('/api/events');
  es.addEventListener('hello', (e) => {
    try {
      const payload = JSON.parse(e.data);
      if (typeof payload.clients === 'number') {
        statViewers.textContent = String(payload.clients);
      }
    } catch {
      // ignore
    }
  });
  es.addEventListener('feed', (e) => {
    try {
      const payload = JSON.parse(e.data);
      const ev = payload.event;
      if (ev && !seenFeedIds.has(ev.id)) {
        seenFeedIds.add(ev.id);
        if (ev.client_id !== clientId) {
          pond.spawnFeedPellets(ev.norm_x, ev.norm_y, ev.pellet_count, ev.id);
        }
      }
      scheduleStatsRefresh();
    } catch {
      // ignore
    }
  });
  es.addEventListener('stats_dirty', () => {
    scheduleStatsRefresh();
  });
}

fetchStats();
connectEventStream();

// --- Drawer & Controls UI Wiring ---
function openDrawer() {
  drawer.classList.add('open');
  drawerBackdrop.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
  fetchStats();
}

function closeDrawer() {
  drawer.classList.remove('open');
  drawerBackdrop.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
}

menuBtn.addEventListener('click', () => {
  if (drawer.classList.contains('open')) closeDrawer();
  else openDrawer();
});
closeDrawerBtn.addEventListener('click', closeDrawer);
drawerBackdrop.addEventListener('click', closeDrawer);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && drawer.classList.contains('open')) closeDrawer();
});

// View Mode buttons
function syncViewButtons() {
  for (const btn of viewButtons) {
    btn.classList.toggle('active', btn.dataset.view === prefs.viewMode);
  }
  document.body.dataset.viewMode = prefs.viewMode;
}
for (const btn of viewButtons) {
  btn.addEventListener('click', () => {
    prefs.viewMode = btn.dataset.view;
    savePrefs(prefs);
    syncViewButtons();
    pond.setViewMode(prefs.viewMode);
  });
}
syncViewButtons();

// Lighting mode buttons
function syncLightButtons() {
  for (const btn of lightButtons) {
    btn.classList.toggle('active', btn.dataset.light === prefs.lightingMode);
  }
}
for (const btn of lightButtons) {
  btn.addEventListener('click', () => {
    prefs.lightingMode = btn.dataset.light;
    savePrefs(prefs);
    syncLightButtons();
    updateSunLighting();
  });
}
syncLightButtons();

// Pond style preset buttons
styleGrid.innerHTML = Object.entries(POND_STYLES)
  .map(
    ([key, s]) => `
    <button type="button" class="style-chip" data-style="${key}">
      <span class="swatch" style="background: linear-gradient(135deg, ${s.waterShallow}, ${s.waterDeep})"></span>
      <span>${s.label}</span>
    </button>
  `
  )
  .join('');

const styleButtons = Array.from(styleGrid.querySelectorAll('[data-style]'));
function syncStyleButtons() {
  for (const btn of styleButtons) {
    btn.classList.toggle('active', btn.dataset.style === prefs.style);
  }
}
for (const btn of styleButtons) {
  btn.addEventListener('click', () => {
    prefs.style = btn.dataset.style;
    savePrefs(prefs);
    syncStyleButtons();
    pond.setOptions({ style: prefs.style });
  });
}
syncStyleButtons();

// Feature toggles
koiCountSlider.value = String(prefs.koiCount);
koiCountVal.textContent = String(prefs.koiCount);
toggleLeaves.checked = prefs.leaves;
toggleRocks.checked = prefs.rocks;
toggleReeds.checked = prefs.reeds;
toggleRipples.checked = prefs.ripples;
toggleShimmer.checked = prefs.shimmer;
toggleAmbient.checked = prefs.ambient;

koiCountSlider.addEventListener('input', () => {
  prefs.koiCount = Number(koiCountSlider.value);
  koiCountVal.textContent = String(prefs.koiCount);
  savePrefs(prefs);
  pond.setOptions({ koiCount: prefs.koiCount });
});

const bindToggle = (el, key) => {
  el.addEventListener('change', () => {
    prefs[key] = el.checked;
    savePrefs(prefs);
    pond.setOptions({ [key]: prefs[key] });
  });
};
bindToggle(toggleLeaves, 'leaves');
bindToggle(toggleRocks, 'rocks');
bindToggle(toggleReeds, 'reeds');
bindToggle(toggleRipples, 'ripples');
bindToggle(toggleShimmer, 'shimmer');
bindToggle(toggleAmbient, 'ambient');

// Two-click clear stats confirmation
let clearConfirmTimer = null;
clearStatsBtn.addEventListener('click', async () => {
  if (clearStatsBtn.dataset.confirm !== '1') {
    clearStatsBtn.dataset.confirm = '1';
    clearStatsBtn.textContent = 'Confirm Clear?';
    clearConfirmTimer = setTimeout(() => {
      clearStatsBtn.dataset.confirm = '0';
      clearStatsBtn.textContent = 'Clear Log';
    }, 3500);
    return;
  }
  clearTimeout(clearConfirmTimer);
  clearStatsBtn.dataset.confirm = '0';
  clearStatsBtn.textContent = 'Clear Log';
  await fetch('/api/stats', { method: 'DELETE' }).catch(() => {});
  fetchStats();
});

// Subtle startup gesture hint fade-out
setTimeout(() => {
  hintToast.classList.add('fade-out');
}, 6500);

function animate() {
  requestAnimationFrame(animate);
  pond.updateAndRender();
}
animate();

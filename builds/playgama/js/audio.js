// js/audio.js
// Sample-based WebAudio engine: 33 MP3 SFX + seamless looping background music (city_loop.mp3),
// strict monophonic clicks, per-kind cooldowns, polyphony cap, soft limiter & clean node disposal

import { getState, subscribe } from './state.js';

const MASTER_GAIN = 0.30;
const MUSIC_GAIN_DEFAULT = 0.20;
const MAX_ACTIVE_VOICES = 8;
const CASH_STREAK_WINDOW_MS = 9500;

const PRIORITY_SFX = [
  'click_1', 'click_2', 'click_3',
  'tab_switch', 'cash', 'coin', 'order_new'
];

const ALL_SFX_FILES = [
  ...PRIORITY_SFX,
  'modal_open', 'modal_close', 'wheel_tick', 'warning', 'error',
  'cash_big', 'coin_shower', 'big_register', 'quest_done', 'shift_bonus',
  'horn', 'nitro', 'engine_start', 'ev_chime', 'heli_rotor',
  'nozzle_tick', 'spray', 'wrench', 'service_done',
  'buy_car_ice', 'buy_car_ev', 'buy_car_heli',
  'buy_upgrade', 'buy_building', 'unlock_region', 'exclusive_drop'
];

const SFX_COOLDOWN_MS = Object.freeze({
  wheel_tick: 45,
  nozzle_tick: 80,
  spray: 85,
  click: 145,
  tab_switch: 260,
  wrench: 120,
  cash: 160,
  coin: 180,
  modal_open: 220,
  modal_close: 280,
  error: 320,
  buy_upgrade: 220,
  cash_big: 260,
  service_done: 260,
  nitro: 280,
  engine_start: 350,
  ev_chime: 350,
  order_new: 400,
  buy_car: 450,
  heli_rotor: 450,
  horn: 550,
  coin_shower: 500,
  buy_building: 550,
  quest_done: 550,
  big_register: 650,
  shift_bonus: 650,
  fanfare: 650,
  warning: 900,
  unlock_region: 1200,
  exclusive_drop: 1200
});

const LOW_PRIORITY_SFX = new Set(['cash', 'order_new', 'service_done', 'nozzle_tick', 'spray', 'wheel_tick']);
const MAJOR_SFX = new Set(['buy_car', 'buy_building', 'unlock_region', 'exclusive_drop']);

let audioCtx = null;
let masterGain = null;
let sfxGain = null;
let musicGain = null;
let highpassNode = null;
let compressorNode = null;

let unlocked = false;
let iosPrimed = false;
let gestureListenersBound = false;
let preloadStarted = false;
let musicFetchStarted = false;
let musicBuffer = null;
let musicSource = null;
let musicPlaying = false;

let activeVoices = 0;
let activeClickNode = null;
let lastClickVariantIdx = -1;
let suppressMinorUntilMs = 0;
let cashStreakCount = 0;
let lastCashStreakMs = 0;
let lastCashRate = 1.0;

const sfxBuffers = new Map();
const lastSfxTsByKind = Object.create(null);
const lastStartTsBySoundKey = Object.create(null);
const activeSourceBySoundKey = new Map();
const recentSfxLog = [];

const GESTURE_EVENTS = ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'];
const GESTURE_OPTS = { capture: true, passive: true };

export function getLastCashPlaybackRate() {
  return lastCashRate;
}

export function getActiveVoicesCount() {
  return activeVoices;
}

export function getLoadedAudioStats() {
  return {
    sfxLoaded: sfxBuffers.size,
    sfxTotal: ALL_SFX_FILES.length,
    musicLoaded: Boolean(musicBuffer),
    musicPlaying
  };
}

export function getAudioDebugInfo() {
  return {
    state: audioCtx?.state || 'uninitialized',
    sampleRate: audioCtx?.sampleRate || 0,
    activeVoices,
    hasActiveClick: Boolean(activeClickNode),
    clickCooldownMs: SFX_COOLDOWN_MS.click,
    sfxLoaded: sfxBuffers.size,
    sfxTotal: ALL_SFX_FILES.length,
    musicLoaded: Boolean(musicBuffer),
    musicPlaying,
    compressor: compressorNode ? {
      threshold: compressorNode.threshold.value,
      knee: compressorNode.knee.value,
      ratio: compressorNode.ratio.value,
      attack: compressorNode.attack.value,
      release: compressorNode.release.value
    } : null
  };
}

export function getRecentSfxLog() {
  return recentSfxLog.slice(-20);
}

export function clearRecentSfxLog() {
  recentSfxLog.length = 0;
}

function normalizeSfxKey(kind) {
  if (kind === 'coin') return { slot: 'cash', sample: 'coin' };
  if (kind === 'breakdown') return { slot: 'warning', sample: 'warning' };
  if (kind === 'achievement' || kind === 'prestige' || kind === 'fanfare') {
    return { slot: 'quest_done', sample: 'quest_done' };
  }
  if (kind === 'build_work') return { slot: 'wrench', sample: 'wrench' };
  return { slot: kind, sample: kind };
}

function recordSfxEvent(sampleName, meta = null, perfMs = performance.now()) {
  const entry = { kind: sampleName, meta, voices: activeVoices, perfMs: Math.round(perfMs * 10) / 10, ts: Date.now() };
  recentSfxLog.push(entry);
  if (recentSfxLog.length > 40) recentSfxLog.shift();
  if (typeof window !== 'undefined' && window.__SFX_DEBUG__) {
    console.log('[SFX]', sampleName, entry.perfMs.toFixed(1), meta || '');
  }
}

function safeDisconnect(...nodes) {
  for (const n of nodes) {
    if (!n) continue;
    try { n.disconnect(); } catch {}
  }
}

function trackVoice(durationSec) {
  activeVoices += 1;
  let released = false;
  let timer = 0;
  const release = () => {
    if (released) return;
    released = true;
    if (timer) { clearTimeout(timer); timer = 0; }
    activeVoices = Math.max(0, activeVoices - 1);
  };
  timer = setTimeout(release, Math.max(250, Math.round((durationSec + 0.4) * 1000)));
  return release;
}

function canPlayAudioMaster() {
  if (typeof document !== 'undefined' && document.hidden) return false;
  const state = getState();
  const pr = state.runtime?.pauseReasons || {};
  const hardMuted = Boolean(pr.hidden || pr.blur || pr.ad || pr.sdkPause || pr.sdkVisibility || pr.authDialog || state.runtime?.platformAudioMuted);
  return Boolean(state.settings?.soundEnabled !== false && !state.runtime?.isBackgroundSim && !hardMuted);
}

function isSfxEnabled() {
  return canPlayAudioMaster() && getState().settings?.sfxEnabled !== false;
}

function isMusicAllowedNow() {
  const state = getState();
  const pr = state.runtime?.pauseReasons || {};
  const pausedForOverlay = Boolean(pr.manual || pr.ad || pr.hidden || pr.blur || pr.sdkPause || pr.sdkVisibility || pr.authDialog);
  return canPlayAudioMaster() && !pausedForOverlay && state.settings?.musicEnabled !== false;
}

function bindGestureListeners() {
  if (typeof window === 'undefined' || gestureListenersBound) return;
  gestureListenersBound = true;
  for (const evt of GESTURE_EVENTS) {
    window.addEventListener(evt, unlockAudioOnGesture, GESTURE_OPTS);
  }
}

function unbindGestureListeners() {
  if (typeof window === 'undefined' || !gestureListenersBound) return;
  gestureListenersBound = false;
  for (const evt of GESTURE_EVENTS) {
    window.removeEventListener(evt, unlockAudioOnGesture, GESTURE_OPTS);
  }
}

function ensureAudioContext() {
  if (typeof window === 'undefined') return null;
  if (audioCtx) return audioCtx;
  const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtxClass) return null;

  try {
    audioCtx = new AudioCtxClass({ latencyHint: 'playback' });
  } catch {
    audioCtx = new AudioCtxClass();
  }

  masterGain = audioCtx.createGain();
  masterGain.gain.value = canPlayAudioMaster() ? MASTER_GAIN : 0.0;

  sfxGain = audioCtx.createGain();
  sfxGain.gain.value = isSfxEnabled() ? 1.0 : 0.0;

  musicGain = audioCtx.createGain();
  musicGain.gain.value = 0.0;

  highpassNode = audioCtx.createBiquadFilter();
  highpassNode.type = 'highpass';
  highpassNode.frequency.value = 65;
  highpassNode.Q.value = 0.7;

  sfxGain.connect(masterGain);
  musicGain.connect(masterGain);
  masterGain.connect(highpassNode);

  if (typeof audioCtx.createDynamicsCompressor === 'function') {
    compressorNode = audioCtx.createDynamicsCompressor();
    compressorNode.threshold.value = -8;
    compressorNode.knee.value = 12;
    compressorNode.ratio.value = 4;
    compressorNode.attack.value = 0.008;
    compressorNode.release.value = 0.16;
    highpassNode.connect(compressorNode);
    compressorNode.connect(audioCtx.destination);
  } else {
    highpassNode.connect(audioCtx.destination);
  }

  audioCtx.onstatechange = () => {
    const st = audioCtx?.state;
    if (st === 'interrupted') iosPrimed = false;
    if ((st === 'interrupted' || st === 'suspended') && canPlayAudioMaster()) {
      bindGestureListeners();
    } else if (st === 'running' && unlocked && iosPrimed) {
      unbindGestureListeners();
    }
    syncAudioMuteState();
  };

  return audioCtx;
}

async function fetchAndDecode(ctx, relUrl) {
  try {
    const res = await fetch(relUrl);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return await ctx.decodeAudioData(arr);
  } catch {
    return null;
  }
}

function startPreloadAudio(ctx) {
  if (!ctx || preloadStarted || typeof fetch !== 'function') return;
  preloadStarted = true;
  (async () => {
    // Load high-frequency UI/economy samples first
    await Promise.all(PRIORITY_SFX.map(async (name) => {
      const buf = await fetchAndDecode(ctx, `./assets/audio/sfx/${name}.mp3`);
      if (buf) sfxBuffers.set(name, buf);
    }));
    // Then stream the rest in small batches so main thread stays snappy
    const rest = ALL_SFX_FILES.filter((n) => !PRIORITY_SFX.includes(n));
    for (let i = 0; i < rest.length; i += 4) {
      await Promise.all(rest.slice(i, i + 4).map(async (name) => {
        const buf = await fetchAndDecode(ctx, `./assets/audio/sfx/${name}.mp3`);
        if (buf) sfxBuffers.set(name, buf);
      }));
    }
  })().catch(() => {});

  if (!musicFetchStarted) {
    musicFetchStarted = true;
    fetchAndDecode(ctx, './assets/audio/music/city_loop.mp3').then((buf) => {
      if (!buf) return;
      musicBuffer = buf;
      tryStartMusicLoop();
    }).catch(() => {});
  }
}

function tryStartMusicLoop() {
  if (!unlocked || !audioCtx || !musicGain || !musicBuffer || musicPlaying) return;
  if (!isMusicAllowedNow() || audioCtx.state !== 'running') return;
  try {
    const src = audioCtx.createBufferSource();
    src.buffer = musicBuffer;
    src.loop = true;
    src.connect(musicGain);
    src.onended = () => {
      if (musicSource === src) {
        musicSource = null;
        musicPlaying = false;
      }
      safeDisconnect(src);
    };
    const now = audioCtx.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(0.0001, now);
    musicGain.gain.linearRampToValueAtTime(MUSIC_GAIN_DEFAULT, now + 1.5);
    src.start(0);
    musicSource = src;
    musicPlaying = true;
  } catch {}
}

function primeMobileAudioBuffer(ctx) {
  if (!ctx || iosPrimed) return;
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => safeDisconnect(source);
    source.start(0);
    iosPrimed = true;
  } catch {}
}

export function syncAudioMuteState() {
  if (!audioCtx || !masterGain) return;
  const masterOk = canPlayAudioMaster();
  const sfxOk = isSfxEnabled();
  const musicOk = isMusicAllowedNow();
  const now = audioCtx.currentTime;

  if (sfxGain) sfxGain.gain.setTargetAtTime(sfxOk ? 1.0 : 0.0, now, 0.015);
  if (musicGain) musicGain.gain.setTargetAtTime(musicOk && musicPlaying ? MUSIC_GAIN_DEFAULT : 0.0, now, musicOk ? 0.25 : 0.04);

  if (!masterOk) {
    masterGain.gain.setTargetAtTime(0.0, now, 0.008);
    if (audioCtx.state === 'running') audioCtx.suspend().catch(() => {});
  } else if (unlocked) {
    if (audioCtx.state !== 'running') {
      audioCtx.resume().then(() => {
        if (masterGain && audioCtx && canPlayAudioMaster() && audioCtx.state === 'running') {
          const t = audioCtx.currentTime;
          masterGain.gain.setTargetAtTime(MASTER_GAIN, t, 0.02);
          if (sfxGain) sfxGain.gain.setTargetAtTime(isSfxEnabled() ? 1.0 : 0.0, t, 0.015);
          if (!musicPlaying) tryStartMusicLoop();
          else if (musicGain) musicGain.gain.setTargetAtTime(isMusicAllowedNow() ? MUSIC_GAIN_DEFAULT : 0.0, t, 0.25);
        }
      }).catch(() => {});
    } else {
      masterGain.gain.setTargetAtTime(MASTER_GAIN, now, 0.02);
      if (musicOk && !musicPlaying) tryStartMusicLoop();
    }
  }
}

export function unlockAudioOnGesture() {
  if (unlocked && audioCtx?.state === 'running' && iosPrimed) {
    unbindGestureListeners();
    return;
  }
  unlocked = true;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  startPreloadAudio(ctx);
  const hiddenOrAd =
    (typeof document !== 'undefined' && document.hidden) ||
    Boolean(getState().runtime?.pauseReasons?.ad);
  if (!hiddenOrAd) {
    primeMobileAudioBuffer(ctx);
    if (ctx.state !== 'running') {
      ctx.resume().then(() => {
        if (ctx.state === 'running' && iosPrimed) unbindGestureListeners();
        syncAudioMuteState();
        tryStartMusicLoop();
      }).catch(() => {});
    } else if (iosPrimed) {
      unbindGestureListeners();
      tryStartMusicLoop();
    }
  }
  syncAudioMuteState();
}

function runWhenAudioReady(fn) {
  if (!isSfxEnabled()) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  if (!preloadStarted) startPreloadAudio(ctx);
  if (ctx.state === 'running') {
    unlocked = true;
    fn(ctx, sfxGain || masterGain);
  } else if (unlocked) {
    ctx.resume().then(() => {
      if (isSfxEnabled() && ctx.state === 'running') {
        fn(ctx, sfxGain || masterGain);
      }
    }).catch(() => {});
  }
}

function pickClickVariant() {
  let idx = Math.floor(Math.random() * 3);
  if (idx === lastClickVariantIdx) idx = (idx + 1) % 3;
  lastClickVariantIdx = idx;
  return `click_${idx + 1}`;
}

function playFallbackTone(ctx, dest, freq = 560, endFreq = 640, dur = 0.042, vol = 0.14) {
  const now = ctx.currentTime;
  const releaseVoice = trackVoice(dur + 0.02);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(vol, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(dest);
  osc.onended = () => { safeDisconnect(osc, gain); releaseVoice(); };
  osc.start(now);
  osc.stop(now + dur + 0.01);
}

function playClickSample(ctx, dest, variantName) {
  if (!ctx || !dest || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (activeClickNode) {
    const prev = activeClickNode;
    activeClickNode = null;
    try {
      prev.gain.gain.cancelScheduledValues(now);
      prev.gain.gain.setTargetAtTime(0.0001, now, 0.002);
      prev.src.stop(now + 0.012);
    } catch {}
  }

  const buf = sfxBuffers.get(variantName);
  if (!buf) {
    playFallbackTone(ctx, dest, 520, 640, 0.042, 0.14);
    return;
  }
  const releaseVoice = trackVoice(buf.duration);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.85, now);
  const handle = { src, gain };
  activeClickNode = handle;
  src.connect(gain);
  gain.connect(dest);
  src.onended = () => {
    if (activeClickNode === handle) activeClickNode = null;
    safeDisconnect(src, gain);
    releaseVoice();
  };
  src.start(now);
}

function playBufferSample(ctx, dest, name, { volume = 0.9, rate = 1.0, soundKey = name } = {}) {
  if (!ctx || !dest || ctx.state !== 'running') return false;
  const buf = sfxBuffers.get(name);
  if (!buf) return false;
  const safeRate = Math.max(0.6, Math.min(1.5, Number(rate) || 1.0));
  const durSec = buf.duration / safeRate;
  const releaseVoice = trackVoice(durSec);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = safeRate;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  const handle = { src, gain };
  activeSourceBySoundKey.set(soundKey, handle);
  let cleared = false;
  const clearKey = () => {
    if (cleared) return;
    cleared = true;
    if (activeSourceBySoundKey.get(soundKey) === handle) activeSourceBySoundKey.delete(soundKey);
    safeDisconnect(src, gain);
    releaseVoice();
  };
  const fallbackTimer = setTimeout(clearKey, Math.max(250, Math.round((durSec + 0.35) * 1000)));
  src.connect(gain);
  gain.connect(dest);
  src.onended = () => {
    clearTimeout(fallbackTimer);
    clearKey();
  };
  src.start(ctx.currentTime);
  return true;
}

export function initAudio() {
  subscribe('pause_changed', syncAudioMuteState);
  subscribe('settings_changed', syncAudioMuteState);
  subscribe('car_bought', (p) => playSfx('buy_car', { isEv: Boolean(p?.isEv), isHeli: Boolean(p?.isHeli) }));
  subscribe('upgrade_bought', (p) => playSfx('buy_upgrade', { level: p?.level || 1 }));
  subscribe('building_bought', () => playSfx('buy_building'));
  subscribe('city_unlocked', () => playSfx('unlock_region'));
  bindGestureListeners();
}

export function playSfx(kind, opts = null) {
  if (opts?.silent) return;
  const { slot, sample } = normalizeSfxKey(kind);
  const nowMs = performance.now();
  const prevTs = lastSfxTsByKind[slot] || 0;
  const prevStartTs = lastStartTsBySoundKey[slot] || 0;
  const cdMs = SFX_COOLDOWN_MS[slot] ?? 65;
  if (nowMs - prevTs < cdMs || nowMs - prevStartTs < cdMs) return;
  if (slot !== 'click' && activeSourceBySoundKey.has(slot)) return;
  if (nowMs < suppressMinorUntilMs && (slot === 'cash' || slot === 'quest_done')) return;
  if (activeVoices >= MAX_ACTIVE_VOICES && LOW_PRIORITY_SFX.has(slot)) return;

  lastSfxTsByKind[slot] = nowMs;
  lastStartTsBySoundKey[slot] = nowMs;
  if (MAJOR_SFX.has(slot)) suppressMinorUntilMs = nowMs + 420;

  if (slot === 'click') {
    const variant = pickClickVariant();
    recordSfxEvent(variant, opts, nowMs);
    runWhenAudioReady((ctx, dest) => playClickSample(ctx, dest, variant));
    return;
  }

  let sampleName = sample;
  let volume = 0.88;
  let rate = 1.0;

  if (slot === 'buy_car') {
    sampleName = opts?.isHeli ? 'buy_car_heli' : opts?.isEv ? 'buy_car_ev' : 'buy_car_ice';
    volume = 0.86;
  } else if (slot === 'buy_upgrade') {
    const lvl = Math.min(7, Math.max(1, Number(opts?.level) || 1));
    rate = Math.round((0.95 + ((lvl - 1) / 6) * 0.20) * 1000) / 1000;
    volume = 0.78;
  } else if (slot === 'cash') {
    cashStreakCount = lastCashStreakMs > 0 && nowMs - lastCashStreakMs <= CASH_STREAK_WINDOW_MS
      ? Math.min(6, cashStreakCount + 1)
      : 1;
    lastCashStreakMs = nowMs;
    lastCashRate = Math.min(1.24, Math.round((1 + (cashStreakCount - 1) * 0.045) * 1000) / 1000);
    rate = lastCashRate;
    // Softened coin/cash payouts so rapid streaks stay pleasant
    volume = sampleName === 'coin' ? 0.38 : 0.44;
  } else if (slot === 'cash_big') {
    volume = 0.52;
  } else if (slot === 'coin_shower') {
    volume = 0.46;
  } else if (slot === 'big_register') {
    volume = 0.52;
  } else if (slot === 'shift_bonus') {
    volume = 0.54;
  } else if (slot === 'quest_done') {
    volume = 0.56;
  } else if (slot === 'horn') {
    volume = 0.68;
  } else if (slot === 'exclusive_drop' || slot === 'unlock_region' || slot === 'buy_building') {
    volume = 0.90;
  } else if (LOW_PRIORITY_SFX.has(slot)) {
    volume = 0.62;
  }

  recordSfxEvent(sampleName, opts, nowMs);
  runWhenAudioReady((ctx, dest) => {
    const played = playBufferSample(ctx, dest, sampleName, { volume, rate, soundKey: slot });
    if (!played && !LOW_PRIORITY_SFX.has(slot)) {
      // Gentle fallback only if decoding hasn't finished yet
      playFallbackTone(ctx, dest, slot === 'error' ? 240 : 520, slot === 'error' ? 170 : 680, 0.09, 0.12);
    }
  });
}

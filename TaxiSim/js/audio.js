// js/audio.js
// Procedural WebAudio synthesizer: clean limiter bus, per-kind cooldowns, polyphony cap & node cleanup

import { getState, subscribe } from './state.js';

const MASTER_GAIN = 0.29;
const CASH_STREAK_WINDOW_MS = 9500;
const MAX_ACTIVE_VOICES = 8;

const SFX_COOLDOWN_MS = Object.freeze({
  wheel_tick: 45,
  click: 115,
  nozzle_tick: 80,
  spray: 85,
  wrench: 120,
  cash: 150,
  buy_upgrade: 200,
  service_done: 260,
  nitro: 280,
  order_new: 400,
  buy_car: 450,
  horn: 450,
  build_work: 500,
  buy_building: 550,
  fanfare: 650,
  achievement: 650,
  prestige: 650,
  warning: 900,
  unlock_region: 1200,
  exclusive_drop: 1200
});

const LOW_PRIORITY_SFX = new Set(['cash', 'order_new', 'service_done', 'nozzle_tick', 'spray', 'wheel_tick']);

let audioCtx = null;
let masterGain = null;
let highpassNode = null;
let compressorNode = null;
let noiseBuffer = null;
let unlocked = false;
let iosPrimed = false;
let gestureListenersBound = false;
let cashStreakCount = 0;
let lastCashStreakMs = 0;
let lastCashRate = 1.0;
let activeVoices = 0;
let activeClickNode = null;
const lastSfxTsByKind = Object.create(null);
const recentSfxLog = [];

const GESTURE_EVENTS = ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'];
const GESTURE_OPTS = { capture: true, passive: true };

export function getLastCashPlaybackRate() {
  return lastCashRate;
}

export function getActiveVoicesCount() {
  return activeVoices;
}

export function getAudioDebugInfo() {
  return {
    state: audioCtx?.state || 'uninitialized',
    sampleRate: audioCtx?.sampleRate || 0,
    activeVoices,
    hasActiveClick: Boolean(activeClickNode),
    clickCooldownMs: SFX_COOLDOWN_MS.click,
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

function normalizeSfxKind(kind) {
  if (kind === 'coin') return 'cash';
  if (kind === 'breakdown') return 'warning';
  return kind;
}

function recordSfxEvent(kind, meta = null, perfMs = performance.now()) {
  const entry = { kind, meta, voices: activeVoices, perfMs: Math.round(perfMs * 10) / 10, ts: Date.now() };
  recentSfxLog.push(entry);
  if (recentSfxLog.length > 40) recentSfxLog.shift();
  if (typeof window !== 'undefined' && window.__SFX_DEBUG__) {
    console.log('[SFX]', kind, entry.perfMs.toFixed(1), meta || '');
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
  // Safety fallback in case the context suspends before onended fires
  timer = setTimeout(release, Math.max(250, Math.round((durationSec + 0.5) * 1000)));
  return release;
}

function canPlaySound() {
  if (typeof document !== 'undefined' && document.hidden) return false;
  const state = getState();
  const pr = state.runtime?.pauseReasons || {};
  const hardMuted = Boolean(pr.hidden || pr.blur || pr.ad || pr.sdkPause || pr.sdkVisibility || pr.authDialog || state.runtime?.platformAudioMuted);
  return Boolean(state.settings?.soundEnabled && !state.runtime?.isBackgroundSim && !hardMuted);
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
  masterGain.gain.value = canPlaySound() ? MASTER_GAIN : 0.0;

  // Highpass keeps sub-bass rumble from pumping the limiter or phone speakers
  highpassNode = audioCtx.createBiquadFilter();
  highpassNode.type = 'highpass';
  highpassNode.frequency.value = 65;
  highpassNode.Q.value = 0.7;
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
    if ((st === 'interrupted' || st === 'suspended') && canPlaySound()) {
      bindGestureListeners();
    } else if (st === 'running' && unlocked && iosPrimed) {
      unbindGestureListeners();
    }
    syncAudioMuteState();
  };

  return audioCtx;
}

function getWhiteNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const len = Math.floor(ctx.sampleRate * 1.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buf;
  return buf;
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
  const allowed = canPlaySound();

  if (!allowed) {
    masterGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.005);
    if (audioCtx.state === 'running') audioCtx.suspend().catch(() => {});
  } else if (unlocked) {
    if (audioCtx.state !== 'running') {
      audioCtx.resume().then(() => {
        if (masterGain && audioCtx && canPlaySound() && audioCtx.state === 'running') {
          masterGain.gain.setTargetAtTime(MASTER_GAIN, audioCtx.currentTime, 0.015);
        }
      }).catch(() => {});
    } else {
      masterGain.gain.setTargetAtTime(MASTER_GAIN, audioCtx.currentTime, 0.015);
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
  const hiddenOrAd =
    (typeof document !== 'undefined' && document.hidden) ||
    Boolean(getState().runtime?.pauseReasons?.ad);
  if (!hiddenOrAd) {
    primeMobileAudioBuffer(ctx);
    if (ctx.state !== 'running') {
      ctx.resume().then(() => {
        if (ctx.state === 'running' && iosPrimed) unbindGestureListeners();
        syncAudioMuteState();
      }).catch(() => {});
    } else if (iosPrimed) {
      unbindGestureListeners();
    }
  }
  syncAudioMuteState();
}

function runWhenAudioReady(fn) {
  if (!canPlaySound()) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  if (ctx.state === 'running') {
    unlocked = true;
    fn(ctx, masterGain);
  } else if (unlocked) {
    ctx.resume().then(() => {
      if (canPlaySound() && ctx.state === 'running') {
        syncAudioMuteState();
        fn(ctx, masterGain);
      }
    }).catch(() => {});
  }
}

// Strictly monophonic soft UI click: chokes any prior click over ~4ms so fast taps never stack
function playClickSound(ctx, dest) {
  if (!ctx || !dest || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (activeClickNode) {
    const prev = activeClickNode;
    activeClickNode = null;
    try {
      prev.gain.gain.cancelScheduledValues(now);
      prev.gain.gain.setTargetAtTime(0.0001, now, 0.002);
      prev.osc.stop(now + 0.012);
    } catch {}
  }

  const releaseVoice = trackVoice(0.08);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const handle = { osc, gain };
  activeClickNode = handle;
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(640, now + 0.032);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.22, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.044);
  osc.connect(gain);
  gain.connect(dest);
  osc.onended = () => {
    if (activeClickNode === handle) activeClickNode = null;
    safeDisconnect(osc, gain);
    releaseVoice();
  };
  osc.start(now);
  osc.stop(now + 0.052);
}

function scheduleNotes(ctx, notes) {
  if (!ctx || !masterGain || ctx.state !== 'running') return;
  const baseTime = ctx.currentTime;
  const maxEnd = notes.reduce((acc, n) => Math.max(acc, (n.delay || 0) + (n.duration || 0.08) + 0.01), 0.1);
  const releaseVoice = trackVoice(maxEnd);
  let lastIdx = 0;
  notes.forEach((n, idx) => {
    const end = (n.delay || 0) + (n.duration || 0.08);
    const prevEnd = (notes[lastIdx].delay || 0) + (notes[lastIdx].duration || 0.08);
    if (end >= prevEnd) lastIdx = idx;
  });

  notes.forEach((note, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.type || 'sine';
    const startAt = baseTime + (note.delay || 0);
    const duration = note.duration || 0.08;
    osc.frequency.setValueAtTime(note.freq, startAt);
    if (note.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, note.endFreq), startAt + duration);
    const peak = note.volume ?? 0.24;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(peak, startAt + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.onended = () => {
      safeDisconnect(osc, gain);
      if (idx === lastIdx) releaseVoice();
    };
    osc.start(startAt);
    osc.stop(startAt + duration + 0.01);
  });
}

function spawnFilteredNoise(ctx, dest, { startAt, duration, filterType = 'bandpass', freqStart = 800, freqEnd = 800, q = 1.4, peak = 0.2, pan = 0 }) {
  const src = ctx.createBufferSource();
  src.buffer = getWhiteNoiseBuffer(ctx);
  const flt = ctx.createBiquadFilter();
  flt.type = filterType;
  flt.Q.value = q;
  flt.frequency.setValueAtTime(Math.max(40, freqStart), startAt);
  if (freqEnd !== freqStart) flt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startAt + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, startAt);
  g.gain.linearRampToValueAtTime(peak, startAt + Math.min(0.03, duration * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  let tail = g;
  if (typeof ctx.createStereoPanner === 'function' && pan !== 0) {
    const p = ctx.createStereoPanner();
    p.pan.setValueAtTime(pan, startAt);
    p.pan.linearRampToValueAtTime(-pan * 0.85, startAt + duration);
    g.connect(p);
    tail = p;
  }
  src.connect(flt);
  flt.connect(g);
  tail.connect(dest);
  src.onended = () => safeDisconnect(src, flt, g, tail !== g ? tail : null);
  src.start(startAt);
  src.stop(startAt + duration + 0.02);
}

// --- 5 EXCLUSIVE SYNTHESIZERS (safe headroom, clean node disposal) ---

function synthBuyCar(ctx, dest, { isEv = false, isHeli = false } = {}) {
  const t0 = ctx.currentTime;
  const releaseVoice = trackVoice(0.84);

  // 1. Key-fob double lock chirp
  for (const dt of [0, 0.085]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1480, t0 + dt);
    o.frequency.exponentialRampToValueAtTime(1920, t0 + dt + 0.035);
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.linearRampToValueAtTime(0.17, t0 + dt + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.05);
    o.connect(g);
    g.connect(dest);
    o.onended = () => safeDisconnect(o, g);
    o.start(t0 + dt);
    o.stop(t0 + dt + 0.058);
  }

  // 2. Vehicle-specific propulsion spinup
  if (isHeli) {
    spawnFilteredNoise(ctx, dest, { startAt: t0 + 0.14, duration: 0.48, filterType: 'bandpass', freqStart: 180, freqEnd: 520, q: 2.2, peak: 0.18 });
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const modGain = ctx.createGain();
    const envGain = ctx.createGain();
    const car = ctx.createOscillator();
    // Separate AM tremolo (0.47..0.97) from envelope so gain never goes negative
    lfo.type = 'triangle';
    lfo.frequency.setValueAtTime(5.5, t0 + 0.14);
    lfo.frequency.exponentialRampToValueAtTime(13.5, t0 + 0.62);
    modGain.gain.value = 0.72;
    lfoG.gain.value = 0.25;
    envGain.gain.setValueAtTime(0.0001, t0 + 0.14);
    envGain.gain.linearRampToValueAtTime(0.17, t0 + 0.24);
    envGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.64);
    car.type = 'sine';
    car.frequency.setValueAtTime(110, t0 + 0.14);
    car.frequency.exponentialRampToValueAtTime(165, t0 + 0.62);
    lfo.connect(lfoG);
    lfoG.connect(modGain.gain);
    car.connect(modGain);
    modGain.connect(envGain);
    envGain.connect(dest);
    car.onended = () => safeDisconnect(car, lfo, lfoG, modGain, envGain);
    lfo.start(t0 + 0.14);
    car.start(t0 + 0.14);
    lfo.stop(t0 + 0.65);
    car.stop(t0 + 0.65);
  } else if (isEv) {
    for (const [f0, f1, tp, vol] of [[240, 880, 'sine', 0.15], [360, 1320, 'triangle', 0.06]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = tp;
      o.frequency.setValueAtTime(f0, t0 + 0.15);
      o.frequency.exponentialRampToValueAtTime(f1, t0 + 0.56);
      g.gain.setValueAtTime(0.0001, t0 + 0.15);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.26);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.62);
      o.connect(g);
      g.connect(dest);
      o.onended = () => safeDisconnect(o, g);
      o.start(t0 + 0.15);
      o.stop(t0 + 0.64);
    }
  } else {
    const rev = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    rev.type = 'sawtooth';
    rev.frequency.setValueAtTime(68, t0 + 0.14);
    rev.frequency.exponentialRampToValueAtTime(165, t0 + 0.34);
    rev.frequency.exponentialRampToValueAtTime(92, t0 + 0.56);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(220, t0 + 0.14);
    flt.frequency.exponentialRampToValueAtTime(620, t0 + 0.32);
    flt.frequency.exponentialRampToValueAtTime(220, t0 + 0.56);
    g.gain.setValueAtTime(0.0001, t0 + 0.14);
    g.gain.linearRampToValueAtTime(0.17, t0 + 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.58);
    rev.connect(flt);
    flt.connect(g);
    g.connect(dest);
    rev.onended = () => safeDisconnect(rev, flt, g);
    rev.start(t0 + 0.14);
    rev.stop(t0 + 0.60);
  }

  // 3. Warm major confirmation bloom
  const bloomFreqs = [392, 493.88, 587.33];
  bloomFreqs.forEach((freq, idx) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t0 + 0.40);
    g.gain.setValueAtTime(0.0001, t0 + 0.40);
    g.gain.linearRampToValueAtTime(0.085, t0 + 0.43);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.78);
    o.connect(g);
    g.connect(dest);
    o.onended = () => {
      safeDisconnect(o, g);
      if (idx === bloomFreqs.length - 1) releaseVoice();
    };
    o.start(t0 + 0.40);
    o.stop(t0 + 0.80);
  });
}

function synthBuyUpgrade(ctx, dest, { level = 1 } = {}) {
  const t0 = ctx.currentTime;
  const lvlShift = Math.pow(1.045, Math.min(6, Math.max(0, (Number(level) || 1) - 1)));
  const releaseVoice = trackVoice(0.42);
  // 1. Crisp metallic ratchet click
  spawnFilteredNoise(ctx, dest, { startAt: t0, duration: 0.045, filterType: 'highpass', freqStart: 2000, freqEnd: 3000, q: 1.6, peak: 0.18 });
  // 2. Ascending crystalline arpeggio with softened shimmer overtone (capped below screech)
  const freqs = [659.25, 880, 1174.66, 1567.98].map((f) => Math.min(1980, f * lvlShift));
  freqs.forEach((f, idx) => {
    const dt = t0 + 0.035 + idx * 0.048;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const hg = ctx.createGain();
    const g = ctx.createGain();
    o.type = 'triangle';
    o2.type = 'sine';
    o.frequency.setValueAtTime(f, dt);
    o2.frequency.setValueAtTime(Math.min(3400, f * 2.0), dt);
    hg.gain.value = 0.22;
    g.gain.setValueAtTime(0.0001, dt);
    g.gain.linearRampToValueAtTime(0.105, dt + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, dt + 0.22);
    o.connect(g);
    o2.connect(hg);
    hg.connect(g);
    g.connect(dest);
    o.onended = () => {
      safeDisconnect(o, o2, hg, g);
      if (idx === freqs.length - 1) releaseVoice();
    };
    o.start(dt);
    o2.start(dt);
    o.stop(dt + 0.24);
    o2.stop(dt + 0.24);
  });
}

function synthBuyBuilding(ctx, dest) {
  const t0 = ctx.currentTime;
  const releaseVoice = trackVoice(0.96);
  // 1. Foundation sub-thump (headroom below -6 dB limiter)
  const sub = ctx.createOscillator();
  const sg = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(125, t0);
  sub.frequency.exponentialRampToValueAtTime(46, t0 + 0.26);
  sg.gain.setValueAtTime(0.0001, t0);
  sg.gain.linearRampToValueAtTime(0.26, t0 + 0.012);
  sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.30);
  sub.connect(sg);
  sg.connect(dest);
  sub.onended = () => safeDisconnect(sub, sg);
  sub.start(t0);
  sub.stop(t0 + 0.32);

  // 2. Textured construction placement impact
  spawnFilteredNoise(ctx, dest, { startAt: t0 + 0.04, duration: 0.16, filterType: 'bandpass', freqStart: 540, freqEnd: 260, q: 1.5, peak: 0.19 });

  // 3. Broad architectural warm chord + soft bell shimmer
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(820, t0 + 0.10);
  flt.frequency.exponentialRampToValueAtTime(1850, t0 + 0.65);
  flt.connect(dest);
  const chord = [
    [196, 'triangle', 0.06],
    [246.94, 'triangle', 0.08],
    [293.66, 'triangle', 0.08],
    [392, 'sine', 0.075],
    [587.33, 'sine', 0.05]
  ];
  chord.forEach(([f, tp, vol], idx) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tp;
    o.frequency.setValueAtTime(f, t0 + 0.10);
    g.gain.setValueAtTime(0.0001, t0 + 0.10);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.92);
    o.connect(g);
    g.connect(flt);
    o.onended = () => {
      safeDisconnect(o, g);
      if (idx === chord.length - 1) {
        safeDisconnect(flt);
        releaseVoice();
      }
    };
    o.start(t0 + 0.10);
    o.stop(t0 + 0.94);
  });
}

function synthUnlockRegion(ctx, dest) {
  const t0 = ctx.currentTime;
  const releaseVoice = trackVoice(1.7);
  // 1. Panoramic panning airliner swoosh
  spawnFilteredNoise(ctx, dest, { startAt: t0, duration: 0.56, filterType: 'bandpass', freqStart: 280, freqEnd: 2200, q: 1.1, peak: 0.16, pan: -0.75 });

  // 2. Deep warm bass foundation (D2 -> G2)
  const bass = ctx.createOscillator();
  const bFlt = ctx.createBiquadFilter();
  const bg = ctx.createGain();
  bass.type = 'triangle';
  bass.frequency.setValueAtTime(73.42, t0 + 0.18);
  bass.frequency.setValueAtTime(98.00, t0 + 0.62);
  bFlt.type = 'lowpass';
  bFlt.frequency.value = 300;
  bg.gain.setValueAtTime(0.0001, t0 + 0.18);
  bg.gain.linearRampToValueAtTime(0.22, t0 + 0.26);
  bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);
  bass.connect(bFlt);
  bFlt.connect(bg);
  bg.connect(dest);
  bass.onended = () => safeDisconnect(bass, bFlt, bg);
  bass.start(t0 + 0.18);
  bass.stop(t0 + 1.58);

  // 3. Layered Major9 fanfare chord progression (softened ~1.5x below limiter)
  const notes = [
    [293.66, 0.22, 0.42, 'triangle', 0.095], // D4
    [369.99, 0.34, 0.40, 'triangle', 0.095], // F#4
    [440.00, 0.46, 0.46, 'triangle', 0.10],  // A4
    [493.88, 0.62, 0.90, 'sawtooth', 0.032], // B4 soft lowpassed warmth
    [587.33, 0.62, 0.95, 'triangle', 0.095], // D5
    [659.25, 0.62, 0.95, 'sine', 0.08],      // E5 (add9)
    [880.00, 0.78, 0.80, 'sine', 0.075],     // A5
    [1318.51, 0.92, 0.72, 'sine', 0.06]      // E6 crystal chime tail
  ];
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(1400, t0 + 0.2);
  flt.frequency.exponentialRampToValueAtTime(3200, t0 + 1.0);
  flt.connect(dest);
  let longestIdx = 0;
  notes.forEach((n, idx) => {
    if (n[1] + n[2] >= notes[longestIdx][1] + notes[longestIdx][2]) longestIdx = idx;
  });
  notes.forEach(([f, d, dur, tp, vol], idx) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tp;
    o.frequency.setValueAtTime(f, t0 + d);
    g.gain.setValueAtTime(0.0001, t0 + d);
    g.gain.linearRampToValueAtTime(vol, t0 + d + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + dur);
    o.connect(g);
    g.connect(flt);
    o.onended = () => {
      safeDisconnect(o, g);
      if (idx === longestIdx) {
        safeDisconnect(flt);
        releaseVoice();
      }
    };
    o.start(t0 + d);
    o.stop(t0 + d + dur + 0.03);
  });
}

function synthExclusiveDrop(ctx, dest) {
  // Synced with 2.1s silhouette tease phase: playful upbeat buildup -> joyful Major9 jackpot fanfare (~4.6s total)
  const t0 = ctx.currentTime;
  const hitDelay = 2.08;
  const hit = t0 + hitDelay;
  const releaseVoice = trackVoice(hitDelay + 2.55);

  // 1. Anticipation shimmer sweep & gentle rising triangle glide
  spawnFilteredNoise(ctx, dest, { startAt: t0, duration: 1.05, filterType: 'bandpass', freqStart: 280, freqEnd: 1650, q: 1.9, peak: 0.11, pan: -0.45 });
  spawnFilteredNoise(ctx, dest, { startAt: t0 + 0.98, duration: 1.08, filterType: 'bandpass', freqStart: 950, freqEnd: 3400, q: 2.1, peak: 0.13, pan: 0.45 });

  const riser = ctx.createOscillator();
  const rFlt = ctx.createBiquadFilter();
  const rg = ctx.createGain();
  riser.type = 'triangle';
  riser.frequency.setValueAtTime(220, t0);
  riser.frequency.exponentialRampToValueAtTime(784, hit - 0.04);
  rFlt.type = 'lowpass';
  rFlt.frequency.setValueAtTime(900, t0);
  rFlt.frequency.exponentialRampToValueAtTime(2600, hit - 0.04);
  rg.gain.setValueAtTime(0.0001, t0);
  rg.gain.linearRampToValueAtTime(0.065, hit - 0.25);
  rg.gain.exponentialRampToValueAtTime(0.0001, hit + 0.02);
  riser.connect(rFlt);
  rFlt.connect(rg);
  rg.connect(dest);
  riser.onended = () => safeDisconnect(riser, rFlt, rg);
  riser.start(t0);
  riser.stop(hit + 0.04);

  // 2. Playful accelerating pentatonic roulette ticks during the tease
  const teaseTicks = [
    [523.25, 0.18], [587.33, 0.42], [659.25, 0.65], [783.99, 0.86],
    [880.00, 1.06], [1046.50, 1.24], [1174.66, 1.40], [1318.51, 1.54],
    [1396.91, 1.67], [1567.98, 1.79], [1760.00, 1.90], [1975.53, 1.99]
  ];
  for (let i = 0; i < teaseTicks.length; i += 1) {
    const [f, d] = teaseTicks[i];
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const st = t0 + d;
    o.type = i % 2 === 0 ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(f, st);
    o.frequency.exponentialRampToValueAtTime(f * 1.04, st + 0.09);
    const pk = 0.045 + (i / teaseTicks.length) * 0.032;
    g.gain.setValueAtTime(0.0001, st);
    g.gain.linearRampToValueAtTime(pk, st + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.13);
    o.connect(g);
    g.connect(dest);
    o.onended = () => safeDisconnect(o, g);
    o.start(st);
    o.stop(st + 0.15);
  }

  // 3. Reveal hit: velvet sub-drop + bright confetti burst (well below limiter)
  const sub = ctx.createOscillator();
  const sg = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(135, hit);
  sub.frequency.exponentialRampToValueAtTime(48, hit + 0.45);
  sg.gain.setValueAtTime(0.0001, hit);
  sg.gain.linearRampToValueAtTime(0.26, hit + 0.015);
  sg.gain.exponentialRampToValueAtTime(0.0001, hit + 0.52);
  sub.connect(sg);
  sg.connect(dest);
  sub.onended = () => safeDisconnect(sub, sg);
  sub.start(hit);
  sub.stop(hit + 0.55);

  spawnFilteredNoise(ctx, dest, { startAt: hit, duration: 0.22, filterType: 'highpass', freqStart: 2600, freqEnd: 4200, q: 1.2, peak: 0.085 });

  // 4. Shared lowpassed celebratory bus for warm joyful brass/pad + bouncy melody + sparkle tail
  const fanfareFlt = ctx.createBiquadFilter();
  fanfareFlt.type = 'lowpass';
  fanfareFlt.frequency.setValueAtTime(2200, hit);
  fanfareFlt.frequency.exponentialRampToValueAtTime(3600, hit + 0.9);
  fanfareFlt.frequency.exponentialRampToValueAtTime(2400, hit + 2.4);
  fanfareFlt.connect(dest);

  const voiceDefs = [
    // Warm sustained C Major9 pad foundation
    [261.63, 0.00, 1.95, 'triangle', 0.055], // C4
    [329.63, 0.02, 1.95, 'triangle', 0.050], // E4
    [392.00, 0.04, 1.95, 'sine', 0.052],     // G4
    [587.33, 0.08, 1.85, 'sine', 0.040],     // D5 (add9 sparkle)
    // Joyful bouncy victory melody (C5-E5-G5 -> A5-G5 -> B5-C6-E6-G6)
    [523.25, 0.00, 0.26, 'triangle', 0.085],
    [659.25, 0.13, 0.26, 'triangle', 0.085],
    [783.99, 0.26, 0.34, 'triangle', 0.090],
    [880.00, 0.44, 0.28, 'triangle', 0.082],
    [783.99, 0.58, 0.30, 'triangle', 0.080],
    [987.77, 0.74, 0.26, 'sine', 0.075],
    [1046.50, 0.88, 0.95, 'triangle', 0.092],
    [1318.51, 1.04, 1.15, 'sine', 0.078],
    [1567.98, 1.20, 1.25, 'sine', 0.068],
    // Soft twinkling glockenspiel tail (below 4.2 kHz)
    [2093.00, 1.38, 0.88, 'sine', 0.044],
    [1567.98, 1.58, 0.78, 'sine', 0.040],
    [2093.00, 1.76, 0.72, 'sine', 0.036]
  ];
  let longestIdx = 0;
  voiceDefs.forEach((n, idx) => {
    if (n[1] + n[2] >= voiceDefs[longestIdx][1] + voiceDefs[longestIdx][2]) longestIdx = idx;
  });
  voiceDefs.forEach(([f, d, dur, tp, vol], idx) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const st = hit + d;
    o.type = tp;
    o.frequency.setValueAtTime(f, st);
    g.gain.setValueAtTime(0.0001, st);
    g.gain.linearRampToValueAtTime(vol, st + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
    o.connect(g);
    g.connect(fanfareFlt);
    o.onended = () => {
      safeDisconnect(o, g);
      if (idx === longestIdx) {
        safeDisconnect(fanfareFlt);
        releaseVoice();
      }
    };
    o.start(st);
    o.stop(st + dur + 0.03);
  });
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
  const key = normalizeSfxKind(kind);
  const nowMs = performance.now();
  const prevTs = lastSfxTsByKind[key] || 0;
  const cdMs = SFX_COOLDOWN_MS[key] ?? 60;
  if (nowMs - prevTs < cdMs) return;
  if (activeVoices >= MAX_ACTIVE_VOICES && LOW_PRIORITY_SFX.has(key)) return;
  lastSfxTsByKind[key] = nowMs;
  recordSfxEvent(key, opts, nowMs);

  if (key === 'click') {
    runWhenAudioReady((ctx, dest) => playClickSound(ctx, dest));
    return;
  }

  if (key === 'buy_car') {
    runWhenAudioReady((ctx, dest) => synthBuyCar(ctx, dest, opts || {}));
    return;
  }
  if (key === 'buy_upgrade') {
    runWhenAudioReady((ctx, dest) => synthBuyUpgrade(ctx, dest, opts || {}));
    return;
  }
  if (key === 'buy_building') {
    runWhenAudioReady((ctx, dest) => synthBuyBuilding(ctx, dest));
    return;
  }
  if (key === 'unlock_region') {
    runWhenAudioReady((ctx, dest) => synthUnlockRegion(ctx, dest));
    return;
  }
  if (key === 'exclusive_drop') {
    runWhenAudioReady((ctx, dest) => synthExclusiveDrop(ctx, dest));
    return;
  }

  switch (key) {
    case 'nozzle_tick':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [{ freq: 390, endFreq: 470, duration: 0.045, type: 'sine', volume: 0.19 }]));
      break;
    case 'spray':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [{ freq: 820, endFreq: 520, duration: 0.055, type: 'triangle', volume: 0.19 }]));
      break;
    case 'wrench':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 310, endFreq: 490, duration: 0.05, type: 'square', volume: 0.12, delay: 0 },
        { freq: 490, endFreq: 650, duration: 0.06, type: 'triangle', volume: 0.16, delay: 0.055 }
      ]));
      break;
    case 'build_work':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 185, endFreq: 115, duration: 0.05, type: 'triangle', volume: 0.11, delay: 0 },
        { freq: 215, endFreq: 125, duration: 0.05, type: 'triangle', volume: 0.10, delay: 0.18 },
        { freq: 195, endFreq: 118, duration: 0.06, type: 'triangle', volume: 0.11, delay: 0.36 },
        { freq: 145, endFreq: 170, duration: 0.14, type: 'sawtooth', volume: 0.06, delay: 0.45 }
      ]));
      break;
    case 'horn':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 220, duration: 0.11, type: 'sawtooth', volume: 0.12, delay: 0 },
        { freq: 277, duration: 0.15, type: 'sawtooth', volume: 0.12, delay: 0.12 }
      ]));
      break;
    case 'cash': {
      cashStreakCount = lastCashStreakMs > 0 && nowMs - lastCashStreakMs <= CASH_STREAK_WINDOW_MS
        ? Math.min(6, cashStreakCount + 1)
        : 1;
      lastCashStreakMs = nowMs;
      lastCashRate = Math.min(1.28, Math.round((1 + (cashStreakCount - 1) * 0.055) * 1000) / 1000);
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 880 * lastCashRate, duration: 0.055, type: 'sine', volume: 0.22, delay: 0 },
        { freq: 1175 * lastCashRate, duration: 0.095, type: 'triangle', volume: 0.24, delay: 0.045 }
      ]));
      break;
    }
    case 'nitro':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 220, endFreq: 760, duration: 0.18, type: 'sawtooth', volume: 0.14, delay: 0 },
        { freq: 520, endFreq: 1240, duration: 0.16, type: 'triangle', volume: 0.17, delay: 0.05 }
      ]));
      break;
    case 'wheel_tick':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [{ freq: 920, endFreq: 540, duration: 0.025, type: 'triangle', volume: 0.15, delay: 0 }]));
      break;
    case 'fanfare':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 523, duration: 0.075, type: 'triangle', volume: 0.20, delay: 0 },
        { freq: 659, duration: 0.075, type: 'triangle', volume: 0.20, delay: 0.07 },
        { freq: 784, duration: 0.085, type: 'triangle', volume: 0.22, delay: 0.14 },
        { freq: 1046, duration: 0.22, type: 'sine', volume: 0.24, delay: 0.22 }
      ]));
      break;
    case 'order_new':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 587, duration: 0.055, type: 'triangle', volume: 0.20, delay: 0 },
        { freq: 784, duration: 0.08, type: 'triangle', volume: 0.20, delay: 0.06 }
      ]));
      break;
    case 'service_done':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 440, duration: 0.06, type: 'sine', volume: 0.19, delay: 0 },
        { freq: 554, duration: 0.06, type: 'sine', volume: 0.19, delay: 0.06 },
        { freq: 659, duration: 0.10, type: 'sine', volume: 0.21, delay: 0.12 }
      ]));
      break;
    case 'warning':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 240, endFreq: 165, duration: 0.14, type: 'sawtooth', volume: 0.13, delay: 0 },
        { freq: 190, endFreq: 130, duration: 0.18, type: 'sawtooth', volume: 0.13, delay: 0.15 }
      ]));
      break;
    case 'achievement':
    case 'prestige':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 523, duration: 0.08, type: 'triangle', volume: 0.21, delay: 0 },
        { freq: 659, duration: 0.08, type: 'triangle', volume: 0.21, delay: 0.08 },
        { freq: 784, duration: 0.08, type: 'triangle', volume: 0.22, delay: 0.16 },
        { freq: 1046, duration: 0.22, type: 'triangle', volume: 0.24, delay: 0.24 }
      ]));
      break;
    default:
      break;
  }
}

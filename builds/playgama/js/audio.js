// js/audio.js
// Procedural WebAudio synthesizer: core UI/gameplay cues + 4 exclusive purchase/unlock synths (Stage 7)

import { getState, subscribe } from './state.js';

const MASTER_GAIN = 0.48;
const CASH_STREAK_WINDOW_MS = 9500;

let audioCtx = null;
let masterGain = null;
let compressorNode = null;
let noiseBuffer = null;
let unlocked = false;
let iosPrimed = false;
let gestureListenersBound = false;
let cashStreakCount = 0;
let lastCashStreakMs = 0;
let lastCashRate = 1.0;
const lastSfxTsByKind = Object.create(null);
const recentSfxLog = [];

export function getLastCashPlaybackRate() {
  return lastCashRate;
}

export function getRecentSfxLog() {
  return recentSfxLog.slice(-20);
}

export function clearRecentSfxLog() {
  recentSfxLog.length = 0;
}

function recordSfxEvent(kind, meta = null) {
  recentSfxLog.push({ kind, meta, ts: Date.now() });
  if (recentSfxLog.length > 40) recentSfxLog.shift();
}

function canPlaySound() {
  if (typeof document !== 'undefined' && document.hidden) return false;
  const state = getState();
  const pr = state.runtime?.pauseReasons || {};
  const hardMuted = Boolean(pr.hidden || pr.blur || pr.ad || pr.sdkPause || pr.sdkVisibility || pr.authDialog || state.runtime?.platformAudioMuted);
  return Boolean(state.settings?.soundEnabled && !state.runtime?.isBackgroundSim && !hardMuted);
}

function ensureAudioContext() {
  if (typeof window === 'undefined') return null;
  if (audioCtx) return audioCtx;
  const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtxClass) return null;

  audioCtx = new AudioCtxClass();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = canPlaySound() ? MASTER_GAIN : 0.0;

  if (typeof audioCtx.createDynamicsCompressor === 'function') {
    compressorNode = audioCtx.createDynamicsCompressor();
    compressorNode.threshold.value = -14;
    compressorNode.knee.value = 18;
    compressorNode.ratio.value = 4;
    compressorNode.attack.value = 0.003;
    compressorNode.release.value = 0.12;
    masterGain.connect(compressorNode);
    compressorNode.connect(audioCtx.destination);
  } else {
    masterGain.connect(audioCtx.destination);
  }

  audioCtx.onstatechange = () => {
    if (audioCtx?.state === 'interrupted') iosPrimed = false;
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
  unlocked = true;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const hiddenOrAd =
    (typeof document !== 'undefined' && document.hidden) ||
    Boolean(getState().runtime?.pauseReasons?.ad);
  if (!hiddenOrAd) {
    primeMobileAudioBuffer(ctx);
    if (ctx.state !== 'running') ctx.resume().then(syncAudioMuteState).catch(() => {});
  }
  syncAudioMuteState();
}

function runWhenAudioReady(fn) {
  if (!canPlaySound()) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  if (ctx.state === 'running') {
    unlocked = true;
    syncAudioMuteState();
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

function scheduleNotes(ctx, notes) {
  if (!ctx || !masterGain || ctx.state !== 'running') return;
  const baseTime = ctx.currentTime;
  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.type || 'sine';
    const startAt = baseTime + (note.delay || 0);
    const duration = note.duration || 0.08;
    osc.frequency.setValueAtTime(note.freq, startAt);
    if (note.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, note.endFreq), startAt + duration);
    const peak = note.volume ?? 0.3;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(peak, startAt + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch {} };
    osc.start(startAt);
    osc.stop(startAt + duration + 0.01);
  }
}

function spawnFilteredNoise(ctx, dest, { startAt, duration, filterType = 'bandpass', freqStart = 800, freqEnd = 800, q = 1.4, peak = 0.25, pan = 0 }) {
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
  src.onended = () => { try { src.disconnect(); flt.disconnect(); g.disconnect(); if (tail !== g) tail.disconnect(); } catch {} };
  src.start(startAt);
  src.stop(startAt + duration + 0.02);
}

// --- 4 EXCLUSIVE BRAND-NEW SYNTHESIZERS (Stage 7A) ---

function synthBuyCar(ctx, dest, { isEv = false, isHeli = false } = {}) {
  const t0 = ctx.currentTime;
  // 1. Key-fob double lock chirp
  for (const dt of [0, 0.085]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1480, t0 + dt);
    o.frequency.exponentialRampToValueAtTime(1920, t0 + dt + 0.035);
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.linearRampToValueAtTime(0.22, t0 + dt + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.05);
    o.connect(g);
    g.connect(dest);
    o.start(t0 + dt);
    o.stop(t0 + dt + 0.058);
  }
  // 2. Vehicle-specific propulsion spinup
  if (isHeli) {
    spawnFilteredNoise(ctx, dest, { startAt: t0 + 0.14, duration: 0.48, filterType: 'bandpass', freqStart: 180, freqEnd: 520, q: 2.2, peak: 0.24 });
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const g = ctx.createGain();
    lfo.type = 'triangle';
    lfo.frequency.setValueAtTime(5.5, t0 + 0.14);
    lfo.frequency.exponentialRampToValueAtTime(13.5, t0 + 0.62);
    g.gain.setValueAtTime(0.0001, t0 + 0.14);
    g.gain.linearRampToValueAtTime(0.18, t0 + 0.24);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.64);
    const car = ctx.createOscillator();
    car.type = 'sine';
    car.frequency.setValueAtTime(110, t0 + 0.14);
    car.frequency.exponentialRampToValueAtTime(165, t0 + 0.62);
    lfo.connect(lfoG);
    lfoG.gain.value = 0.09;
    lfoG.connect(g.gain);
    car.connect(g);
    g.connect(dest);
    lfo.start(t0 + 0.14); car.start(t0 + 0.14);
    lfo.stop(t0 + 0.65); car.stop(t0 + 0.65);
  } else if (isEv) {
    for (const [f0, f1, tp, vol] of [[240, 880, 'sine', 0.19], [360, 1320, 'triangle', 0.08]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = tp;
      o.frequency.setValueAtTime(f0, t0 + 0.15);
      o.frequency.exponentialRampToValueAtTime(f1, t0 + 0.56);
      g.gain.setValueAtTime(0.0001, t0 + 0.15);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.26);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.62);
      o.connect(g); g.connect(dest);
      o.start(t0 + 0.15); o.stop(t0 + 0.64);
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
    flt.frequency.exponentialRampToValueAtTime(680, t0 + 0.32);
    flt.frequency.exponentialRampToValueAtTime(240, t0 + 0.56);
    g.gain.setValueAtTime(0.0001, t0 + 0.14);
    g.gain.linearRampToValueAtTime(0.24, t0 + 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.58);
    rev.connect(flt); flt.connect(g); g.connect(dest);
    rev.start(t0 + 0.14); rev.stop(t0 + 0.60);
  }
  // 3. Warm major confirmation bloom
  for (const freq of [392, 493.88, 587.33]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t0 + 0.40);
    g.gain.setValueAtTime(0.0001, t0 + 0.40);
    g.gain.linearRampToValueAtTime(0.11, t0 + 0.43);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.78);
    o.connect(g); g.connect(dest);
    o.start(t0 + 0.40); o.stop(t0 + 0.80);
  }
}

function synthBuyUpgrade(ctx, dest, { level = 1 } = {}) {
  const t0 = ctx.currentTime;
  const lvlShift = Math.pow(1.06, Math.min(8, Math.max(0, (Number(level) || 1) - 1)));
  // 1. Crisp metallic ratchet click (highpass transient)
  spawnFilteredNoise(ctx, dest, { startAt: t0, duration: 0.045, filterType: 'highpass', freqStart: 2200, freqEnd: 3400, q: 1.8, peak: 0.26 });
  // 2. Ascending crystalline arpeggio with shimmer overtone
  const freqs = [659.25, 880, 1174.66, 1567.98].map((f) => f * lvlShift);
  freqs.forEach((f, idx) => {
    const dt = t0 + 0.035 + idx * 0.048;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o2.type = 'sine';
    o.frequency.setValueAtTime(f, dt);
    o2.frequency.setValueAtTime(f * 2.0, dt);
    g.gain.setValueAtTime(0.0001, dt);
    g.gain.linearRampToValueAtTime(0.16, dt + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, dt + 0.22);
    o.connect(g); o2.connect(g); g.connect(dest);
    o.start(dt); o2.start(dt);
    o.stop(dt + 0.24); o2.stop(dt + 0.24);
  });
}

function synthBuyBuilding(ctx, dest) {
  const t0 = ctx.currentTime;
  // 1. Deep foundation sub-thump
  const sub = ctx.createOscillator();
  const sg = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(125, t0);
  sub.frequency.exponentialRampToValueAtTime(42, t0 + 0.26);
  sg.gain.setValueAtTime(0.0001, t0);
  sg.gain.linearRampToValueAtTime(0.42, t0 + 0.012);
  sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.30);
  sub.connect(sg); sg.connect(dest);
  sub.start(t0); sub.stop(t0 + 0.32);

  // 2. Textured construction placement impact
  spawnFilteredNoise(ctx, dest, { startAt: t0 + 0.04, duration: 0.16, filterType: 'bandpass', freqStart: 540, freqEnd: 260, q: 1.5, peak: 0.28 });

  // 3. Broad architectural warm chord + soft bell shimmer
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(900, t0 + 0.10);
  flt.frequency.exponentialRampToValueAtTime(2400, t0 + 0.65);
  flt.connect(dest);
  for (const [f, tp, vol] of [[196, 'sawtooth', 0.07], [246.94, 'triangle', 0.12], [293.66, 'triangle', 0.12], [392, 'sine', 0.11], [587.33, 'sine', 0.07]]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tp;
    o.frequency.setValueAtTime(f, t0 + 0.10);
    g.gain.setValueAtTime(0.0001, t0 + 0.10);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.92);
    o.connect(g); g.connect(flt);
    o.start(t0 + 0.10); o.stop(t0 + 0.94);
  }
}

function synthUnlockRegion(ctx, dest) {
  const t0 = ctx.currentTime;
  // 1. Panoramic panning airliner swoosh
  spawnFilteredNoise(ctx, dest, { startAt: t0, duration: 0.56, filterType: 'bandpass', freqStart: 280, freqEnd: 2400, q: 1.1, peak: 0.22, pan: -0.75 });

  // 2. Deep warm bass foundation (D2 -> G2)
  const bass = ctx.createOscillator();
  const bFlt = ctx.createBiquadFilter();
  const bg = ctx.createGain();
  bass.type = 'triangle';
  bass.frequency.setValueAtTime(73.42, t0 + 0.18);
  bass.frequency.setValueAtTime(98.00, t0 + 0.62);
  bFlt.type = 'lowpass'; bFlt.frequency.value = 320;
  bg.gain.setValueAtTime(0.0001, t0 + 0.18);
  bg.gain.linearRampToValueAtTime(0.32, t0 + 0.26);
  bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);
  bass.connect(bFlt); bFlt.connect(bg); bg.connect(dest);
  bass.start(t0 + 0.18); bass.stop(t0 + 1.58);

  // 3. Layered Major9 fanfare chord progression (unique timbre & melody vs fanfare/prestige)
  const notes = [
    [293.66, 0.22, 0.42, 'triangle', 0.14], // D4
    [369.99, 0.34, 0.40, 'triangle', 0.14], // F#4
    [440.00, 0.46, 0.46, 'triangle', 0.15], // A4
    [493.88, 0.62, 0.90, 'sawtooth', 0.06], // B4
    [587.33, 0.62, 0.95, 'triangle', 0.14], // D5
    [659.25, 0.62, 0.95, 'sine', 0.12],     // E5 (add9)
    [880.00, 0.78, 0.80, 'sine', 0.11],     // A5
    [1318.51, 0.92, 0.72, 'sine', 0.09]     // E6 crystal chime tail
  ];
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(1600, t0 + 0.2);
  flt.frequency.exponentialRampToValueAtTime(4200, t0 + 1.0);
  flt.connect(dest);
  for (const [f, d, dur, tp, vol] of notes) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tp;
    o.frequency.setValueAtTime(f, t0 + d);
    g.gain.setValueAtTime(0.0001, t0 + d);
    g.gain.linearRampToValueAtTime(vol, t0 + d + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + dur);
    o.connect(g); g.connect(flt);
    o.start(t0 + d); o.stop(t0 + d + dur + 0.03);
  }
}

function synthExclusiveDrop(ctx, dest) {
  const t0 = ctx.currentTime;
  // 1. Filtered shimmer riser (~0.65s) building anticipation under the silhouette
  spawnFilteredNoise(ctx, dest, { startAt: t0, duration: 0.65, filterType: 'bandpass', freqStart: 320, freqEnd: 3800, q: 2.2, peak: 0.22 });
  const riser = ctx.createOscillator();
  const rg = ctx.createGain();
  riser.type = 'sine';
  riser.frequency.setValueAtTime(196, t0);
  riser.frequency.exponentialRampToValueAtTime(784, t0 + 0.64);
  rg.gain.setValueAtTime(0.0001, t0);
  rg.gain.linearRampToValueAtTime(0.14, t0 + 0.52);
  rg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.68);
  riser.connect(rg); rg.connect(dest);
  riser.start(t0); riser.stop(t0 + 0.70);

  // 2. Velvet deep sub-drop at reveal moment (t = 0.66s)
  const hit = t0 + 0.66;
  const sub = ctx.createOscillator();
  const sg = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(140, hit);
  sub.frequency.exponentialRampToValueAtTime(46, hit + 0.48);
  sg.gain.setValueAtTime(0.0001, hit);
  sg.gain.linearRampToValueAtTime(0.42, hit + 0.015);
  sg.gain.exponentialRampToValueAtTime(0.0001, hit + 0.56);
  sub.connect(sg); sg.connect(dest);
  sub.start(hit); sub.stop(hit + 0.58);

  // 3. Broad crystalline chord + shimmering bell/harp arpeggio (~1.5s tail)
  const arp = [
    [523.25, 0.00, 1.35, 'triangle', 0.14], // C5
    [659.25, 0.06, 1.25, 'sine', 0.13],     // E5
    [783.99, 0.12, 1.25, 'triangle', 0.14], // G5
    [987.77, 0.19, 1.20, 'sine', 0.12],     // B5
    [1174.66, 0.27, 1.15, 'sine', 0.11],    // D6
    [1567.98, 0.36, 1.05, 'sine', 0.10],    // G6
    [2093.00, 0.46, 0.95, 'sine', 0.08]     // C7 bell sparkle
  ];
  for (const [f, d, dur, tp, vol] of arp) {
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    const st = hit + d;
    o.type = tp;
    o2.type = 'sine';
    o.frequency.setValueAtTime(f, st);
    o2.frequency.setValueAtTime(f * 2.0, st);
    g.gain.setValueAtTime(0.0001, st);
    g.gain.linearRampToValueAtTime(vol, st + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
    o.connect(g);
    const hg = ctx.createGain();
    hg.gain.value = 0.28;
    o2.connect(hg); hg.connect(g);
    g.connect(dest);
    o.onended = () => { try { o.disconnect(); o2.disconnect(); hg.disconnect(); g.disconnect(); } catch {} };
    o.start(st); o2.start(st);
    o.stop(st + dur + 0.03); o2.stop(st + dur + 0.03);
  }
}

export function initAudio() {
  subscribe('pause_changed', syncAudioMuteState);
  subscribe('settings_changed', syncAudioMuteState);
  subscribe('car_bought', (p) => playSfx('buy_car', { isEv: Boolean(p?.isEv), isHeli: Boolean(p?.isHeli) }));
  subscribe('upgrade_bought', (p) => playSfx('buy_upgrade', { level: p?.level || 1 }));
  subscribe('building_bought', () => playSfx('buy_building'));
  subscribe('city_unlocked', () => playSfx('unlock_region'));
  if (typeof window !== 'undefined' && !gestureListenersBound) {
    gestureListenersBound = true;
    const opts = { capture: true, passive: true };
    for (const evt of ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown']) {
      window.addEventListener(evt, unlockAudioOnGesture, opts);
    }
  }
}

export function playSfx(kind, opts = null) {
  const nowMs = performance.now();
  const prevTs = lastSfxTsByKind[kind] || 0;
  if (nowMs - prevTs < 45) return;
  lastSfxTsByKind[kind] = nowMs;
  recordSfxEvent(kind, opts);

  if (kind === 'buy_car') {
    runWhenAudioReady((ctx, dest) => synthBuyCar(ctx, dest, opts || {}));
    return;
  }
  if (kind === 'buy_upgrade') {
    runWhenAudioReady((ctx, dest) => synthBuyUpgrade(ctx, dest, opts || {}));
    return;
  }
  if (kind === 'buy_building') {
    runWhenAudioReady((ctx, dest) => synthBuyBuilding(ctx, dest));
    return;
  }
  if (kind === 'unlock_region') {
    runWhenAudioReady((ctx, dest) => synthUnlockRegion(ctx, dest));
    return;
  }
  if (kind === 'exclusive_drop') {
    runWhenAudioReady((ctx, dest) => synthExclusiveDrop(ctx, dest));
    return;
  }

  switch (kind) {
    case 'click':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [{ freq: 540, endFreq: 680, duration: 0.055, type: 'triangle', volume: 0.34 }]));
      break;
    case 'nozzle_tick':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [{ freq: 390, endFreq: 470, duration: 0.045, type: 'sine', volume: 0.24 }]));
      break;
    case 'spray':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [{ freq: 820, endFreq: 520, duration: 0.055, type: 'triangle', volume: 0.24 }]));
      break;
    case 'wrench':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 310, endFreq: 490, duration: 0.05, type: 'square', volume: 0.16, delay: 0 },
        { freq: 490, endFreq: 650, duration: 0.06, type: 'triangle', volume: 0.2, delay: 0.055 }
      ]));
      break;
    case 'build_work':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 185, endFreq: 115, duration: 0.05, type: 'triangle', volume: 0.13, delay: 0 },
        { freq: 215, endFreq: 125, duration: 0.05, type: 'triangle', volume: 0.12, delay: 0.18 },
        { freq: 195, endFreq: 118, duration: 0.06, type: 'triangle', volume: 0.13, delay: 0.36 },
        { freq: 145, endFreq: 170, duration: 0.14, type: 'sawtooth', volume: 0.08, delay: 0.45 }
      ]));
      break;
    case 'horn':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 220, duration: 0.11, type: 'sawtooth', volume: 0.18, delay: 0 },
        { freq: 277, duration: 0.15, type: 'sawtooth', volume: 0.18, delay: 0.12 }
      ]));
      break;
    case 'coin':
    case 'cash': {
      cashStreakCount = lastCashStreakMs > 0 && nowMs - lastCashStreakMs <= CASH_STREAK_WINDOW_MS
        ? Math.min(8, cashStreakCount + 1)
        : 1;
      lastCashStreakMs = nowMs;
      lastCashRate = Math.min(1.4, Math.round((1 + (cashStreakCount - 1) * 0.06) * 1000) / 1000);
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 880 * lastCashRate, duration: 0.055, type: 'sine', volume: 0.32, delay: 0 },
        { freq: 1175 * lastCashRate, duration: 0.095, type: 'triangle', volume: 0.36, delay: 0.045 }
      ]));
      break;
    }
    case 'nitro':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 220, endFreq: 760, duration: 0.18, type: 'sawtooth', volume: 0.22, delay: 0 },
        { freq: 520, endFreq: 1240, duration: 0.16, type: 'triangle', volume: 0.24, delay: 0.05 }
      ]));
      break;
    case 'wheel_tick':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [{ freq: 920, endFreq: 540, duration: 0.025, type: 'triangle', volume: 0.18, delay: 0 }]));
      break;
    case 'fanfare':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 523, duration: 0.075, type: 'triangle', volume: 0.28, delay: 0 },
        { freq: 659, duration: 0.075, type: 'triangle', volume: 0.28, delay: 0.07 },
        { freq: 784, duration: 0.085, type: 'triangle', volume: 0.30, delay: 0.14 },
        { freq: 1046, duration: 0.22, type: 'sine', volume: 0.34, delay: 0.22 }
      ]));
      break;
    case 'order_new':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 587, duration: 0.055, type: 'triangle', volume: 0.28, delay: 0 },
        { freq: 784, duration: 0.08, type: 'triangle', volume: 0.28, delay: 0.06 }
      ]));
      break;
    case 'service_done':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 440, duration: 0.06, type: 'sine', volume: 0.25, delay: 0 },
        { freq: 554, duration: 0.06, type: 'sine', volume: 0.25, delay: 0.06 },
        { freq: 659, duration: 0.10, type: 'sine', volume: 0.28, delay: 0.12 }
      ]));
      break;
    case 'warning':
    case 'breakdown':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 240, endFreq: 165, duration: 0.14, type: 'sawtooth', volume: 0.22, delay: 0 },
        { freq: 190, endFreq: 130, duration: 0.18, type: 'sawtooth', volume: 0.22, delay: 0.15 }
      ]));
      break;
    case 'achievement':
    case 'prestige':
      runWhenAudioReady((ctx) => scheduleNotes(ctx, [
        { freq: 523, duration: 0.08, type: 'triangle', volume: 0.3, delay: 0 },
        { freq: 659, duration: 0.08, type: 'triangle', volume: 0.3, delay: 0.08 },
        { freq: 784, duration: 0.08, type: 'triangle', volume: 0.32, delay: 0.16 },
        { freq: 1046, duration: 0.22, type: 'triangle', volume: 0.36, delay: 0.24 }
      ]));
      break;
    default:
      break;
  }
}

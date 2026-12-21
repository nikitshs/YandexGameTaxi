// js/audio.js
// Процедурный синтез звуков на WebAudio API (клики, касса, пистолет ТРК, мойка, гайковёрт, гудок грузовика)

import { getState, subscribe } from './state.js';

const MASTER_GAIN = 0.48;

let audioCtx = null;
let masterGain = null;
let compressorNode = null;
let unlocked = false;
let iosPrimed = false;
let gestureListenersBound = false;
const lastSfxTsByKind = Object.create(null);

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
    if (audioCtx?.state === 'interrupted') {
      iosPrimed = false;
    }
    syncAudioMuteState();
  };

  return audioCtx;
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
  } catch {
    // Игнорируем сбой прогрева буфера до первого полного жеста
  }
}

export function syncAudioMuteState() {
  if (!audioCtx || !masterGain) return;
  const allowed = canPlaySound();

  if (!allowed) {
    masterGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.005);
    if (audioCtx.state === 'running') {
      audioCtx.suspend().catch(() => {});
    }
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
    if (ctx.state !== 'running') {
      ctx.resume().then(syncAudioMuteState).catch(() => {});
    }
  }
  syncAudioMuteState();
}

export function initAudio() {
  subscribe('pause_changed', syncAudioMuteState);
  subscribe('settings_changed', syncAudioMuteState);
  if (typeof window !== 'undefined' && !gestureListenersBound) {
    gestureListenersBound = true;
    const opts = { capture: true, passive: true };
    for (const evt of ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown']) {
      window.addEventListener(evt, unlockAudioOnGesture, opts);
    }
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
    if (note.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, note.endFreq), startAt + duration);
    }

    const peak = note.volume ?? 0.3;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(peak, startAt + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {}
    };
    osc.start(startAt);
    osc.stop(startAt + duration + 0.01);
  }
}

function playToneSequence(notes) {
  if (!canPlaySound()) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;

  if (ctx.state === 'running') {
    unlocked = true;
    syncAudioMuteState();
    scheduleNotes(ctx, notes);
  } else if (unlocked) {
    ctx.resume().then(() => {
      if (canPlaySound() && ctx.state === 'running') {
        syncAudioMuteState();
        scheduleNotes(ctx, notes);
      }
    }).catch(() => {});
  }
}

const CASH_STREAK_WINDOW_MS = 9500;
let cashStreakCount = 0;
let lastCashStreakMs = 0;
let lastCashRate = 1.0;

export function getLastCashPlaybackRate() {
  return lastCashRate;
}

export function playSfx(kind) {
  const nowMs = performance.now();
  const prevTs = lastSfxTsByKind[kind] || 0;
  if (nowMs - prevTs < 45) return;
  lastSfxTsByKind[kind] = nowMs;

  switch (kind) {
    case 'click':
      playToneSequence([{ freq: 540, endFreq: 680, duration: 0.055, type: 'triangle', volume: 0.34 }]);
      break;
    case 'nozzle_tick':
      playToneSequence([{ freq: 390, endFreq: 470, duration: 0.045, type: 'sine', volume: 0.24 }]);
      break;
    case 'spray':
      playToneSequence([{ freq: 820, endFreq: 520, duration: 0.055, type: 'triangle', volume: 0.24 }]);
      break;
    case 'wrench':
      playToneSequence([
        { freq: 310, endFreq: 490, duration: 0.05, type: 'square', volume: 0.16, delay: 0 },
        { freq: 490, endFreq: 650, duration: 0.06, type: 'triangle', volume: 0.2, delay: 0.055 }
      ]);
      break;
    case 'build_work':
      playToneSequence([
        { freq: 185, endFreq: 115, duration: 0.05, type: 'triangle', volume: 0.13, delay: 0 },
        { freq: 215, endFreq: 125, duration: 0.05, type: 'triangle', volume: 0.12, delay: 0.18 },
        { freq: 195, endFreq: 118, duration: 0.06, type: 'triangle', volume: 0.13, delay: 0.36 },
        { freq: 145, endFreq: 170, duration: 0.14, type: 'sawtooth', volume: 0.08, delay: 0.45 }
      ]);
      break;
    case 'horn':
      playToneSequence([
        { freq: 220, duration: 0.11, type: 'sawtooth', volume: 0.18, delay: 0 },
        { freq: 277, duration: 0.15, type: 'sawtooth', volume: 0.18, delay: 0.12 }
      ]);
      break;
    case 'coin':
    case 'cash': {
      cashStreakCount = lastCashStreakMs > 0 && nowMs - lastCashStreakMs <= CASH_STREAK_WINDOW_MS
        ? Math.min(8, cashStreakCount + 1)
        : 1;
      lastCashStreakMs = nowMs;
      lastCashRate = Math.min(1.4, Math.round((1 + (cashStreakCount - 1) * 0.06) * 1000) / 1000);
      playToneSequence([
        { freq: 880 * lastCashRate, duration: 0.055, type: 'sine', volume: 0.32, delay: 0 },
        { freq: 1175 * lastCashRate, duration: 0.095, type: 'triangle', volume: 0.36, delay: 0.045 }
      ]);
      break;
    }
    case 'nitro':
      playToneSequence([
        { freq: 220, endFreq: 760, duration: 0.18, type: 'sawtooth', volume: 0.22, delay: 0 },
        { freq: 520, endFreq: 1240, duration: 0.16, type: 'triangle', volume: 0.24, delay: 0.05 }
      ]);
      break;
    case 'wheel_tick':
      playToneSequence([
        { freq: 920, endFreq: 540, duration: 0.025, type: 'triangle', volume: 0.18, delay: 0 }
      ]);
      break;
    case 'fanfare':
      playToneSequence([
        { freq: 523, duration: 0.075, type: 'triangle', volume: 0.28, delay: 0 },
        { freq: 659, duration: 0.075, type: 'triangle', volume: 0.28, delay: 0.07 },
        { freq: 784, duration: 0.085, type: 'triangle', volume: 0.30, delay: 0.14 },
        { freq: 1046, duration: 0.22, type: 'sine', volume: 0.34, delay: 0.22 }
      ]);
      break;
    case 'order_new':
      playToneSequence([
        { freq: 587, duration: 0.055, type: 'triangle', volume: 0.28, delay: 0 },
        { freq: 784, duration: 0.08, type: 'triangle', volume: 0.28, delay: 0.06 }
      ]);
      break;
    case 'service_done':
      playToneSequence([
        { freq: 440, duration: 0.06, type: 'sine', volume: 0.25, delay: 0 },
        { freq: 554, duration: 0.06, type: 'sine', volume: 0.25, delay: 0.06 },
        { freq: 659, duration: 0.10, type: 'sine', volume: 0.28, delay: 0.12 }
      ]);
      break;
    case 'warning':
    case 'breakdown':
      playToneSequence([
        { freq: 240, endFreq: 165, duration: 0.14, type: 'sawtooth', volume: 0.22, delay: 0 },
        { freq: 190, endFreq: 130, duration: 0.18, type: 'sawtooth', volume: 0.22, delay: 0.15 }
      ]);
      break;
    case 'achievement':
    case 'prestige':
      playToneSequence([
        { freq: 523, duration: 0.08, type: 'triangle', volume: 0.3, delay: 0 },
        { freq: 659, duration: 0.08, type: 'triangle', volume: 0.3, delay: 0.08 },
        { freq: 784, duration: 0.08, type: 'triangle', volume: 0.32, delay: 0.16 },
        { freq: 1046, duration: 0.22, type: 'triangle', volume: 0.36, delay: 0.24 }
      ]);
      break;
    default:
      break;
  }
}

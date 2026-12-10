// js/audio.js
// Процедурный синтез звуков на WebAudio API (клики, касса, пистолет ТРК, мойка, гайковёрт, гудок грузовика)

import { getState, subscribe } from './state.js';

let audioCtx = null;
let masterGain = null;
let unlocked = false;
const lastSfxTsByKind = Object.create(null);

function canPlaySound() {
  if (typeof document !== 'undefined' && document.hidden) return false;
  const state = getState();
  return Boolean(state.settings.soundEnabled && !state.runtime.isPaused && !state.runtime.isBackgroundSim);
}

function ensureAudioContext() {
  if (typeof window === 'undefined') return null;
  if (audioCtx) return audioCtx;
  const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtxClass) return null;

  audioCtx = new AudioCtxClass();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = canPlaySound() ? 0.24 : 0.0;
  masterGain.connect(audioCtx.destination);
  return audioCtx;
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
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().then(() => {
        if (masterGain && canPlaySound()) {
          masterGain.gain.setTargetAtTime(0.24, audioCtx.currentTime, 0.015);
        }
      }).catch(() => {});
    } else {
      masterGain.gain.setTargetAtTime(0.24, audioCtx.currentTime, 0.015);
    }
  }
}

export function unlockAudioOnGesture() {
  unlocked = true;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  if (canPlaySound() && ctx.state === 'suspended') {
    ctx.resume().then(syncAudioMuteState).catch(() => {});
  } else {
    syncAudioMuteState();
  }
}

export function initAudio() {
  subscribe('pause_changed', syncAudioMuteState);
  subscribe('settings_changed', syncAudioMuteState);
}

function playToneSequence(notes) {
  if (!canPlaySound() || !unlocked) return;
  const ctx = ensureAudioContext();
  if (!ctx || ctx.state !== 'running') return;

  const baseTime = ctx.currentTime;
  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = audioCtx.createGain();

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

export function playSfx(kind) {
  const nowMs = performance.now();
  const prevTs = lastSfxTsByKind[kind] || 0;
  if (nowMs - prevTs < 45) return;
  lastSfxTsByKind[kind] = nowMs;

  switch (kind) {
    case 'click':
      playToneSequence([{ freq: 540, endFreq: 680, duration: 0.04, type: 'triangle', volume: 0.2 }]);
      break;
    case 'nozzle_tick':
      playToneSequence([{ freq: 390, endFreq: 470, duration: 0.035, type: 'sine', volume: 0.16 }]);
      break;
    case 'spray':
      playToneSequence([{ freq: 820, endFreq: 520, duration: 0.05, type: 'triangle', volume: 0.15 }]);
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
    case 'cash':
      playToneSequence([
        { freq: 660, duration: 0.07, type: 'sine', volume: 0.3, delay: 0 },
        { freq: 880, duration: 0.11, type: 'sine', volume: 0.34, delay: 0.06 }
      ]);
      break;
    case 'order_new':
      playToneSequence([
        { freq: 587, duration: 0.055, type: 'triangle', volume: 0.18, delay: 0 },
        { freq: 784, duration: 0.08, type: 'triangle', volume: 0.2, delay: 0.06 }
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

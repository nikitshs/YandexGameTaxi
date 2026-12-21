// js/fx.js
// Lightweight 2D Canvas Juice FX: flying USD coins into HUD balance + confetti bursts

import { CONFIG } from './config.js';
import { subscribe, isBackgroundSim, getCurrentCityConfig } from './state.js';
import { getCurrencySymbol } from './i18n.js';

let canvasEl = null;
let ctx = null;
let rafId = 0;
let initialized = false;
let lastFrameMs = 0;
let vehicleScreenPosResolver = null;

export function setVehicleScreenPosResolver(fn) {
  vehicleScreenPosResolver = typeof fn === 'function' ? fn : null;
}

const confetti = [];
const coins = [];

const CONFETTI_COLORS = ['#ffb800', '#22c55e', '#38bdf8', '#f43f5e', '#a855f7', '#fde047'];

function resizeCanvas() {
  if (!canvasEl || typeof window === 'undefined') return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  canvasEl.width = Math.round(w * dpr);
  canvasEl.height = Math.round(h * dpr);
  canvasEl.style.width = `${w}px`;
  canvasEl.style.height = `${h}px`;
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function getHudMoneyTarget() {
  if (typeof document === 'undefined') return { x: 160, y: 28, el: null };
  const el =
    document.querySelector('#telemetry-pod .meter-money') ||
    document.getElementById('hud-money') ||
    document.querySelector('.meter-money');
  if (!el) return { x: 160, y: 28, el: null };
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return { x: 160, y: 28, el };
  return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5, el };
}

function triggerHudMoneyPop(el) {
  if (!el) return;
  el.classList.remove('money-pop');
  void el.offsetWidth;
  el.classList.add('money-pop');
}

function ensureLoop() {
  if (rafId || typeof window === 'undefined') return;
  lastFrameMs = performance.now();
  rafId = window.requestAnimationFrame(tickFx);
}

function tickFx(nowMs) {
  rafId = 0;
  if (!ctx || !canvasEl) return;

  const dt = Math.min(0.05, Math.max(0.008, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  const w = window.innerWidth || 1280;
  const h = window.innerHeight || 720;
  ctx.clearRect(0, 0, w, h);

  // Update confetti
  for (let i = confetti.length - 1; i >= 0; i -= 1) {
    const p = confetti[i];
    p.age += dt;
    if (p.age >= p.life) {
      confetti.splice(i, 1);
      continue;
    }
    p.vy += 420 * dt;
    p.vx *= 0.985;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vRot * dt;

    const alpha = Math.max(0, 1 - p.age / p.life);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
    ctx.restore();
  }

  // Update flying coins
  const target = coins.length > 0 ? getHudMoneyTarget() : null;
  for (let i = coins.length - 1; i >= 0; i -= 1) {
    const c = coins[i];
    c.age += dt;
    if (c.age < 0) continue; // staggered launch
    const t = Math.min(1, c.age / c.duration);
    if (t >= 1) {
      triggerHudMoneyPop(target?.el);
      coins.splice(i, 1);
      continue;
    }
    const ease = 1 - Math.pow(1 - t, 3);
    const tx = target ? target.x : c.tx;
    const ty = target ? target.y : c.ty;
    const inv = 1 - ease;
    const x = inv * inv * c.sx + 2 * inv * ease * c.cx + ease * ease * tx;
    const y = inv * inv * c.sy + 2 * inv * ease * c.cy + ease * ease * ty;
    const scale = (c.coinScale || 1) * (0.72 + Math.sin(t * Math.PI) * 0.42);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#92400e';
    ctx.stroke();

    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 11px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getCurrencySymbol(), 0, 0.5);
    ctx.restore();
  }

  if (confetti.length > 0 || coins.length > 0) {
    rafId = window.requestAnimationFrame(tickFx);
  }
}

export function spawnConfettiBurst(x, y, count = 42) {
  if (!ctx || typeof window === 'undefined') return;
  const cx = Number.isFinite(x) ? x : window.innerWidth * 0.5;
  const cy = Number.isFinite(y) ? y : window.innerHeight * 0.45;
  for (let i = 0; i < count; i += 1) {
    const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.45;
    const speed = 150 + Math.random() * 340;
    confetti.push({
      x: cx + (Math.random() - 0.5) * 18,
      y: cy + (Math.random() - 0.5) * 12,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 12,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      age: 0,
      life: 0.9 + Math.random() * 0.65
    });
  }
  ensureLoop();
}

export function spawnFlyingCoins(x, y, count = 7, { spread = 130, scale = 1.0 } = {}) {
  if (!ctx || typeof window === 'undefined') return;
  const sx = Number.isFinite(x) ? x : window.innerWidth * 0.5;
  const sy = Number.isFinite(y) ? y : window.innerHeight * 0.55;
  const target = getHudMoneyTarget();
  const capped = Math.min(28, Math.max(1, count));
  for (let i = 0; i < capped; i += 1) {
    const spreadX = (Math.random() - 0.5) * spread;
    const spreadY = -55 - Math.random() * (spread * 0.72);
    coins.push({
      sx: sx + (Math.random() - 0.5) * 28,
      sy: sy + (Math.random() - 0.5) * 18,
      cx: (sx + target.x) * 0.5 + spreadX,
      cy: Math.min(sy, target.y) + spreadY,
      tx: target.x,
      ty: target.y,
      coinScale: scale,
      age: -i * 0.036,
      duration: 0.52 + Math.random() * 0.2
    });
  }
  ensureLoop();
}

export function clearJuiceFx() {
  confetti.length = 0;
  coins.length = 0;
  if (ctx && canvasEl) {
    ctx.clearRect(0, 0, window.innerWidth || canvasEl.width, window.innerHeight || canvasEl.height);
  }
}

export function initJuiceFx() {
  if (typeof document === 'undefined' || initialized) return;
  initialized = true;
  canvasEl = document.getElementById('juice-fx-canvas');
  if (canvasEl) {
    ctx = canvasEl.getContext('2d');
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
  }

  subscribe('active_city_changed', clearJuiceFx);

  subscribe('juice_celebrate', (p) => {
    if (isBackgroundSim()) return;
    const cx = p?.screenPos?.x ?? window.innerWidth * 0.5;
    const cy = p?.screenPos?.y ?? window.innerHeight * 0.42;
    spawnConfettiBurst(cx, cy, p?.count || 42);
    if (Number(p?.coins) > 0) {
      spawnFlyingCoins(cx, cy, Number(p.coins));
    }
  });

  subscribe('car_nitro', (p) => {
    if (isBackgroundSim()) return;
    const sx = p?.screenPos?.x ?? window.innerWidth * 0.5;
    const sy = p?.screenPos?.y ?? window.innerHeight * 0.52;
    spawnFlyingCoins(sx, sy, Math.min(8, 3 + (p?.combo || 1)), { spread: 110, scale: 0.95 });
  });

  subscribe('trip_completed', (p) => {
    if (isBackgroundSim()) return;
    const payout = Math.max(0, Number(p?.payout) || 0);
    if (payout <= 0) return;
    const fareScale = getCurrentCityConfig()?.fareScale || 1;
    const baseRef = ((CONFIG.INITIAL?.MONEY || 0) >= 5000 ? 650 : 140) * fareScale;
    const ratio = payout / Math.max(1, baseRef);
    const pt = p?.screenPos || (p?.carId ? vehicleScreenPosResolver?.(p.carId) : null);
    const onScreen = pt && Number.isFinite(pt.x) && Number.isFinite(pt.y) && pt.x >= 0 && pt.x <= window.innerWidth && pt.y >= 0 && pt.y <= window.innerHeight;
    const sx = onScreen ? pt.x : window.innerWidth * 0.52;
    const sy = onScreen ? pt.y : window.innerHeight * 0.56;

    let count = 3;
    let spread = 85;
    let coinScale = 0.88;
    if (ratio >= 3.5) {
      count = Math.min(26, Math.round(16 + ratio * 2));
      spread = 230;
      coinScale = 1.24;
      spawnConfettiBurst(sx, sy, 26);
    } else if (ratio >= 1.8) {
      count = Math.round(10 + ratio * 2.5);
      spread = 185;
      coinScale = 1.12;
      spawnConfettiBurst(sx, sy, 12);
    } else if (ratio >= 0.85) {
      count = Math.round(5 + ratio * 3);
      spread = 135;
      coinScale = 1.0;
    }
    spawnFlyingCoins(sx, sy, count, { spread, scale: coinScale });
  });

  subscribe('street_event_claimed', (p) => {
    if (isBackgroundSim()) return;
    const sx = p?.screenPos?.x ?? window.innerWidth * 0.5;
    const sy = p?.screenPos?.y ?? window.innerHeight * 0.48;
    spawnConfettiBurst(sx, sy, 28);
  });

  subscribe('city_unlocked', () => {
    if (isBackgroundSim()) return;
    spawnConfettiBurst(window.innerWidth * 0.5, window.innerHeight * 0.38, 64);
  });

  subscribe('quest_changed', (q) => {
    if (isBackgroundSim()) return;
    if (q?.completed) {
      const qEl = document.getElementById('quest-pill') || document.querySelector('.quest-pill');
      const r = qEl?.getBoundingClientRect?.();
      const qx = r && r.width > 0 ? r.left + r.width * 0.5 : 120;
      const qy = r && r.height > 0 ? r.top + r.height * 0.5 : 95;
      spawnConfettiBurst(qx, qy, 22);
    }
  });
}

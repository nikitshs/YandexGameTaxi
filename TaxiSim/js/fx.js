// js/fx.js
// Lightweight 2D Canvas Juice FX: flying currency coins into HUD balance + confetti bursts

import { subscribe } from './state.js';
import { getCurrencySymbol } from './i18n.js';

let canvasEl = null;
let ctx = null;
let rafId = 0;
let initialized = false;
let lastFrameMs = 0;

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
    const scale = 0.72 + Math.sin(t * Math.PI) * 0.42;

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
    ctx.font = 'bold 11px Rubik, Montserrat, sans-serif';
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

export function spawnFlyingCoins(x, y, count = 7) {
  if (!ctx || typeof window === 'undefined') return;
  const sx = Number.isFinite(x) ? x : window.innerWidth * 0.5;
  const sy = Number.isFinite(y) ? y : window.innerHeight * 0.55;
  const target = getHudMoneyTarget();
  const capped = Math.min(18, Math.max(1, count));
  for (let i = 0; i < capped; i += 1) {
    const spreadX = (Math.random() - 0.5) * 130;
    const spreadY = -55 - Math.random() * 95;
    coins.push({
      sx: sx + (Math.random() - 0.5) * 24,
      sy: sy + (Math.random() - 0.5) * 16,
      cx: (sx + target.x) * 0.5 + spreadX,
      cy: Math.min(sy, target.y) + spreadY,
      tx: target.x,
      ty: target.y,
      age: -i * 0.045,
      duration: 0.55 + Math.random() * 0.18
    });
  }
  ensureLoop();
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

  subscribe('juice_celebrate', (p) => {
    const cx = p?.screenPos?.x ?? window.innerWidth * 0.5;
    const cy = p?.screenPos?.y ?? window.innerHeight * 0.42;
    spawnConfettiBurst(cx, cy, p?.count || 42);
    spawnFlyingCoins(cx, cy, p?.coins || 8);
  });

  subscribe('car_nitro', (p) => {
    const sx = p?.screenPos?.x ?? window.innerWidth * 0.5;
    const sy = p?.screenPos?.y ?? window.innerHeight * 0.52;
    spawnFlyingCoins(sx, sy, Math.min(8, 3 + (p?.combo || 1)));
  });

  subscribe('trip_completed', () => {
    spawnFlyingCoins(window.innerWidth * 0.52, window.innerHeight * 0.56, 4);
  });

  subscribe('street_event_claimed', (p) => {
    const sx = p?.screenPos?.x ?? window.innerWidth * 0.5;
    const sy = p?.screenPos?.y ?? window.innerHeight * 0.48;
    spawnConfettiBurst(sx, sy, 28);
    spawnFlyingCoins(sx, sy, 9);
  });

  subscribe('city_unlocked', () => {
    spawnConfettiBurst(window.innerWidth * 0.5, window.innerHeight * 0.38, 64);
    spawnFlyingCoins(window.innerWidth * 0.5, window.innerHeight * 0.45, 14);
  });

  subscribe('quest_changed', (q) => {
    if (q?.completed) {
      spawnFlyingCoins(120, 95, 5);
    }
  });
}

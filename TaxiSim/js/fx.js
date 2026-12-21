// js/fx.js
// Lightweight 2D Canvas Juice FX (Stage 4 & Stage 7B):
// - NO flying coins on ordinary trips (clean HUD balance pulse instead)
// - 4 distinct typed confetti/visual presets: confetti_buy_car, confetti_buy_upgrade, confetti_buy_building, confetti_unlock_region
// - Strict z-index below HUD/buttons/banners, hard particle cap, pauses on document.hidden / isBackgroundSim()

import { CONFIG } from './config.js';
import { subscribe, isBackgroundSim, getCurrentCityConfig } from './state.js';
import { getCurrencySymbol } from './i18n.js';

const MAX_PARTICLES = 180;
const CONFETTI_COLORS = ['#ffb800', '#22c55e', '#38bdf8', '#f43f5e', '#a855f7', '#fde047'];

let canvasEl = null;
let ctx = null;
let rafId = 0;
let initialized = false;
let lastFrameMs = 0;
let vehicleScreenPosResolver = null;
const confetti = [];
const coins = [];
const rings = [];
const fxLog = [];

export function getFxPresetLog() {
  return fxLog.slice(-15);
}

export function setVehicleScreenPosResolver(fn) {
  vehicleScreenPosResolver = typeof fn === 'function' ? fn : null;
}

function recordFx(preset) {
  fxLog.push({ preset, ts: Date.now() });
  if (fxLog.length > 30) fxLog.shift();
}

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

export function pulseHudBalance() {
  const el = getHudMoneyTarget().el;
  if (!el) return;
  el.classList.remove('money-pop');
  void el.offsetWidth;
  el.classList.add('money-pop');
}

function pushParticle(p) {
  if (confetti.length >= MAX_PARTICLES) confetti.shift();
  confetti.push(p);
}

function ensureLoop() {
  if (rafId || typeof window === 'undefined' || (typeof document !== 'undefined' && document.hidden)) return;
  lastFrameMs = performance.now();
  rafId = window.requestAnimationFrame(tickFx);
}

function tickFx(nowMs) {
  rafId = 0;
  if (!ctx || !canvasEl) return;
  if (typeof document !== 'undefined' && document.hidden) return;

  const dt = Math.min(0.05, Math.max(0.008, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  const w = window.innerWidth || 1280;
  const h = window.innerHeight || 720;
  ctx.clearRect(0, 0, w, h);

  // Expanding pulse rings (lightwave / dust puff)
  for (let i = rings.length - 1; i >= 0; i -= 1) {
    const r = rings[i];
    r.age += dt;
    if (r.age < 0) continue;
    if (r.age >= r.life) { rings.splice(i, 1); continue; }
    const t = r.age / r.life;
    const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - t, 3));
    ctx.save();
    ctx.globalAlpha = Math.max(0, (1 - t) * r.alpha);
    ctx.beginPath();
    ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.lw * (1 - t * 0.6);
    ctx.stroke();
    ctx.restore();
  }

  // Confetti, sparks, streamers & dust puffs
  for (let i = confetti.length - 1; i >= 0; i -= 1) {
    const p = confetti[i];
    p.age += dt;
    if (p.age < 0) continue;
    if (p.age >= p.life) { confetti.splice(i, 1); continue; }
    p.vy += (p.gravity ?? 400) * dt;
    const drag = p.drag ?? 0.985;
    p.vx *= drag;
    p.vy *= p.vyDrag ?? 1;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vRot * dt;

    const alpha = Math.max(0, 1 - p.age / p.life);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, p.w * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'diamond') {
      ctx.rotate(Math.PI * 0.25);
      ctx.fillRect(-p.w * 0.5, -p.w * 0.5, p.w, p.w);
    } else {
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
    }
    ctx.restore();
  }

  // Flying coins (reserved for big VIP/heli/manual/events — NOT regular auto rides)
  const target = coins.length > 0 ? getHudMoneyTarget() : null;
  for (let i = coins.length - 1; i >= 0; i -= 1) {
    const c = coins[i];
    c.age += dt;
    if (c.age < 0) continue;
    const t = Math.min(1, c.age / c.duration);
    if (t >= 1) {
      pulseHudBalance();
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

  if (confetti.length > 0 || coins.length > 0 || rings.length > 0) {
    rafId = window.requestAnimationFrame(tickFx);
  }
}

export function spawnConfettiBurst(x, y, count = 36) {
  if (!ctx || typeof window === 'undefined' || isBackgroundSim() || (typeof document !== 'undefined' && document.hidden)) return;
  const cx = Number.isFinite(x) ? x : window.innerWidth * 0.5;
  const cy = Number.isFinite(y) ? y : window.innerHeight * 0.45;
  for (let i = 0; i < Math.min(80, count); i += 1) {
    const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.45;
    const speed = 150 + Math.random() * 320;
    pushParticle({
      x: cx + (Math.random() - 0.5) * 18,
      y: cy + (Math.random() - 0.5) * 12,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      w: 6 + Math.random() * 5,
      h: 4 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 12,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      age: 0,
      life: 0.9 + Math.random() * 0.6
    });
  }
  ensureLoop();
}

// --- 4 TYPED CONFETTI & VISUAL PRESETS (Stage 7B) ---

export function spawnConfettiPreset(preset, screenPos = null, opts = null) {
  recordFx(preset);
  if (!ctx || typeof window === 'undefined' || isBackgroundSim() || (typeof document !== 'undefined' && document.hidden)) return;
  const w = window.innerWidth || 1280;
  const h = window.innerHeight || 720;
  const cx = Number.isFinite(screenPos?.x) ? screenPos.x : w * 0.5;
  const cy = Number.isFinite(screenPos?.y) ? screenPos.y : h * 0.46;

  if (preset === 'confetti_exclusive_drop') {
    const t = opts?.theme || {};
    const palette = ['#fbbf24', '#ffffff', t.a || '#a855f7', t.b || '#ec4899', t.c || '#06b6d4'];
    rings.push({ x: cx, y: cy, r0: 24, r1: Math.min(w, h) * 0.46, color: t.a || '#a855f7', lw: 8, alpha: 0.9, age: 0, life: 1.05 });
    rings.push({ x: cx, y: cy, r0: 14, r1: Math.min(w, h) * 0.34, color: '#fbbf24', lw: 5, alpha: 0.85, age: -0.22, life: 0.9 });
    rings.push({ x: cx, y: cy, r0: 20, r1: Math.min(w, h) * 0.52, color: t.b || '#ec4899', lw: 6, alpha: 0.78, age: -0.62, life: 1.1 });
    // Wave 1: dual royal cannons
    for (const side of [-1, 1]) {
      for (let i = 0; i < 34; i += 1) {
        const ang = (side > 0 ? -Math.PI * 0.28 : -Math.PI * 0.72) + (Math.random() - 0.5) * 0.78;
        const spd = 250 + Math.random() * 320;
        pushParticle({
          x: cx + side * 42, y: cy + 36,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 60,
          w: i % 3 === 0 ? 7 : 12, h: i % 3 === 0 ? 7 : 4.5,
          shape: i % 3 === 0 ? 'diamond' : 'rect',
          rot: Math.random() * Math.PI * 2, vRot: (Math.random() - 0.5) * 16,
          color: palette[i % palette.length], gravity: 245, drag: 0.975, vyDrag: 0.986,
          age: -Math.random() * 0.08, life: 2.1 + Math.random() * 0.75
        });
      }
    }
    // Wave 2: rising shimmering sparks
    for (let i = 0; i < 28; i += 1) {
      pushParticle({
        x: cx + (Math.random() - 0.5) * 260, y: cy + 60 + Math.random() * 90,
        vx: (Math.random() - 0.5) * 90, vy: -(120 + Math.random() * 210),
        w: 5 + Math.random() * 4, h: 5, shape: 'diamond',
        rot: Math.random() * Math.PI, vRot: (Math.random() - 0.5) * 10,
        color: i % 2 === 0 ? '#fde68a' : (t.b || '#ec4899'), gravity: -15, drag: 0.985,
        age: -0.22 - Math.random() * 0.45, life: 1.55 + Math.random() * 0.65
      });
    }
    // Wave 3: golden finale shower synced to melody tail
    for (let i = 0; i < 26; i += 1) {
      pushParticle({
        x: cx + (Math.random() - 0.5) * 320, y: cy - 110 - Math.random() * 50,
        vx: (Math.random() - 0.5) * 110, vy: 80 + Math.random() * 140,
        w: 6 + Math.random() * 4, h: 4, shape: i % 2 === 0 ? 'rect' : 'diamond',
        rot: Math.random() * Math.PI * 2, vRot: (Math.random() - 0.5) * 12,
        color: palette[i % palette.length], gravity: 155, drag: 0.982,
        age: -0.78 - Math.random() * 0.55, life: 1.7 + Math.random() * 0.7
      });
    }
    ensureLoop();
    return;
  }

  if (preset === 'confetti_buy_car') {
    const palette = ['#fbbf24', '#f8fafc', '#fde68a', '#f59e0b'];
    rings.push({ x: cx, y: cy, r0: 18, r1: 120, color: '#fbbf24', lw: 5, alpha: 0.85, age: 0, life: 0.58 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 20; i += 1) {
        const ang = (side > 0 ? -Math.PI * 0.25 : -Math.PI * 0.75) + (Math.random() - 0.5) * 0.75;
        const spd = 210 + Math.random() * 240;
        pushParticle({
          x: cx + side * 22, y: cy,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 40,
          w: i % 3 === 0 ? 5 : 10, h: i % 3 === 0 ? 5 : 3.5,
          shape: i % 3 === 0 ? 'diamond' : 'rect',
          rot: Math.random() * Math.PI, vRot: (Math.random() - 0.5) * 14,
          color: palette[i % palette.length], gravity: 380, age: 0, life: 0.95 + Math.random() * 0.45
        });
      }
    }
  } else if (preset === 'confetti_buy_upgrade') {
    const palette = ['#2dd4bf', '#38bdf8', '#fbbf24', '#fef08a'];
    for (let i = 0; i < 22; i += 1) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.1;
      const spd = 140 + Math.random() * 210;
      pushParticle({
        x: cx + (Math.random() - 0.5) * 24, y: cy,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        w: i % 2 === 0 ? 6 : 9, h: i % 2 === 0 ? 6 : 3,
        shape: i % 2 === 0 ? 'diamond' : 'rect',
        rot: Math.random() * Math.PI, vRot: (Math.random() - 0.5) * 10,
        color: palette[i % palette.length], gravity: 290, age: 0, life: 0.65 + Math.random() * 0.35
      });
    }
  } else if (preset === 'confetti_buy_building') {
    const palette = ['#ffb800', '#fef08a', '#f8fafc', '#f59e0b'];
    rings.push({ x: cx, y: cy, r0: 22, r1: 145, color: '#fde047', lw: 6, alpha: 0.80, age: 0, life: 0.68 });
    // Soft dust puffs
    for (let i = 0; i < 10; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      pushParticle({
        x: cx + Math.cos(ang) * 14, y: cy + Math.sin(ang) * 8,
        vx: Math.cos(ang) * (50 + Math.random() * 75), vy: Math.sin(ang) * 28 - 18,
        w: 14 + Math.random() * 10, h: 14, shape: 'circle',
        rot: 0, vRot: 0, color: '#cbd5e1', gravity: -20, drag: 0.94, age: 0, life: 0.55 + Math.random() * 0.25
      });
    }
    for (let i = 0; i < 34; i += 1) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
      const spd = 170 + Math.random() * 260;
      pushParticle({
        x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 45,
        w: 8 + Math.random() * 4, h: 4.5, shape: 'rect',
        rot: Math.random() * Math.PI * 2, vRot: (Math.random() - 0.5) * 13,
        color: palette[i % palette.length], gravity: 370, age: 0, life: 1.05 + Math.random() * 0.55
      });
    }
  } else if (preset === 'confetti_unlock_region') {
    const palette = ['#ffb800', '#38bdf8', '#22c55e', '#f43f5e', '#fde047', '#f8fafc'];
    rings.push({ x: w * 0.5, y: h * 0.42, r0: 28, r1: Math.min(w, h) * 0.42, color: '#fbbf24', lw: 7, alpha: 0.78, age: 0, life: 0.85 });
    // Dual side cannons + center wave (~2.2s parachuting drag)
    for (const side of [-1, 1]) {
      const ox = side < 0 ? 28 : w - 28;
      for (let i = 0; i < 32; i += 1) {
        const ang = side < 0 ? -Math.PI * 0.30 + (Math.random() - 0.5) * 0.55 : -Math.PI * 0.70 + (Math.random() - 0.5) * 0.55;
        const spd = 290 + Math.random() * 340;
        pushParticle({
          x: ox, y: h * 0.68, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
          w: 11 + Math.random() * 5, h: 4.5, shape: 'rect',
          rot: Math.random() * Math.PI * 2, vRot: (Math.random() - 0.5) * 15,
          color: palette[i % palette.length], gravity: 240, drag: 0.972, vyDrag: 0.985,
          age: -Math.random() * 0.25, life: 2.0 + Math.random() * 0.55
        });
      }
    }
    for (let i = 0; i < 24; i += 1) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.6;
      const spd = 180 + Math.random() * 240;
      pushParticle({
        x: w * 0.5, y: h * 0.38, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 30,
        w: 9, h: 4, shape: 'rect', rot: Math.random() * Math.PI, vRot: (Math.random() - 0.5) * 11,
        color: palette[i % palette.length], gravity: 210, drag: 0.975, vyDrag: 0.982,
        age: -0.22 - Math.random() * 0.18, life: 1.9 + Math.random() * 0.5
      });
    }
  } else {
    spawnConfettiBurst(cx, cy, 32);
  }
  ensureLoop();
}

export function spawnFlyingCoins(x, y, count = 7, { spread = 130, scale = 1.0 } = {}) {
  if (!ctx || typeof window === 'undefined' || isBackgroundSim() || (typeof document !== 'undefined' && document.hidden)) return;
  const sx = Number.isFinite(x) ? x : window.innerWidth * 0.5;
  const sy = Number.isFinite(y) ? y : window.innerHeight * 0.55;
  const target = getHudMoneyTarget();
  const capped = Math.min(24, Math.max(1, count));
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
  rings.length = 0;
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
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!document.hidden && (confetti.length || coins.length || rings.length)) {
      ensureLoop();
    }
  });

  subscribe('active_city_changed', clearJuiceFx);
  subscribe('car_bought', (p) => spawnConfettiPreset('confetti_buy_car', p?.screenPos || (p?.car?.id ? vehicleScreenPosResolver?.(p.car.id) : null)));
  subscribe('upgrade_bought', (p) => spawnConfettiPreset('confetti_buy_upgrade', p?.screenPos || null));
  subscribe('building_bought', (p) => spawnConfettiPreset('confetti_buy_building', p?.screenPos || null));
  subscribe('city_unlocked', () => spawnConfettiPreset('confetti_unlock_region'));

  subscribe('juice_celebrate', (p) => {
    if (isBackgroundSim()) return;
    if (p?.kind === 'upgrade') {
      spawnConfettiPreset('confetti_buy_upgrade', p?.screenPos || null);
      return;
    }
    const cx = p?.screenPos?.x ?? window.innerWidth * 0.5;
    const cy = p?.screenPos?.y ?? window.innerHeight * 0.42;
    spawnConfettiBurst(cx, cy, p?.count || 36);
    if (Number(p?.coins) > 0) spawnFlyingCoins(cx, cy, Number(p.coins));
  });

  subscribe('car_nitro', (p) => {
    if (isBackgroundSim()) return;
    const sx = p?.screenPos?.x ?? window.innerWidth * 0.5;
    const sy = p?.screenPos?.y ?? window.innerHeight * 0.52;
    spawnFlyingCoins(sx, sy, Math.min(6, 2 + (p?.combo || 1)), { spread: 95, scale: 0.92 });
  });

  // Stage 4: NO coin spam on ordinary trips — pulse HUD balance instead!
  // Only spawn flying coins/confetti for big VIP/heli trips (>= 3× base fare) or manual mini-game rides.
  subscribe('trip_completed', (p) => {
    if (isBackgroundSim()) return;
    const payout = Math.max(0, Number(p?.payout) || 0);
    if (payout <= 0) return;
    pulseHudBalance();
    const fareScale = getCurrentCityConfig()?.fareScale || 1;
    const baseRef = ((CONFIG.INITIAL?.MONEY || 0) >= 5000 ? 650 : 140) * fareScale;
    const ratio = payout / Math.max(1, baseRef);
    const isMajor = ratio >= 3.0 || Boolean(p?.isExclusive) || Boolean(p?.trip?.order?.isHeli) || Boolean(p?.trip?.isManualRide);
    if (!isMajor) return;

    const pt = p?.screenPos || (p?.carId ? vehicleScreenPosResolver?.(p.carId) : null);
    const onScreen = pt && Number.isFinite(pt.x) && Number.isFinite(pt.y) && pt.x >= 0 && pt.x <= window.innerWidth && pt.y >= 0 && pt.y <= window.innerHeight;
    const sx = onScreen ? pt.x : window.innerWidth * 0.52;
    const sy = onScreen ? pt.y : window.innerHeight * 0.56;
    spawnFlyingCoins(sx, sy, Math.min(18, Math.round(8 + ratio * 1.6)), { spread: 185, scale: 1.1 });
    spawnConfettiBurst(sx, sy, 18);
  });

  subscribe('street_event_claimed', (p) => {
    if (isBackgroundSim()) return;
    const sx = p?.screenPos?.x ?? window.innerWidth * 0.5;
    const sy = p?.screenPos?.y ?? window.innerHeight * 0.48;
    spawnConfettiBurst(sx, sy, 26);
  });

  subscribe('quest_changed', (q) => {
    if (isBackgroundSim()) return;
    if (q?.completed) {
      const qEl = document.getElementById('quest-pill') || document.querySelector('.quest-pill');
      const r = qEl?.getBoundingClientRect?.();
      spawnConfettiBurst(r && r.width > 0 ? r.left + r.width * 0.5 : 120, r && r.height > 0 ? r.top + r.height * 0.5 : 95, 22);
    }
  });
}

// js/events3d.js
// Timed active street micro-events on the 3D map:
// - Rewarded Video 3D events: Armored Cash Van ($ bag), Golden Sky Blimp (2x Income 5m)
// - Instant Free Click micro-events: Lost Cash Briefcase, VIP Curbside Hail, Green Wave (45% speed boost)

import { CONFIG } from './config.js';
import { getState, adjustMoney, emitEvent, pushFloatingFeedback, setAdRevenueBoost, bumpRushCombo, subscribe } from './state.js';
import { getCityFareScale } from './state.js';
import { formatRubles } from './economy.js';
import { showRewardedVideoAd, isRewardedAdSupported, getServerTimestamp, notifyHappyTime } from './sdk.js';
import { L } from './i18n.js';
import { getRewardedCashGrantAmount, getDevelopmentProgressMultiplier, scaleProgressionCash } from './tasks.js';
import { playSfx } from './audio.js';

let activeCashVan = null;    // { id, dir, x, z, ttlSec, maxTtlSec }
let activeSkyBlimp = null;   // { id, dir, x, y, z, ttlSec, maxTtlSec }
let activeMicroSpot = null;  // { id, kind: 'briefcase'|'vip_hail'|'green_wave', x, z, ttlSec, maxTtlSec, reward }

let nextVanTimerSec = 38;
let nextBlimpTimerSec = 70;
let nextMicroTimerSec = 999;
let firstMicroScheduled = false;
let microSubBound = false;
let evCounter = 1;

function ensureFirstMicroSubscription() {
  if (microSubBound) return;
  microSubBound = true;
  subscribe('trip_completed', () => {
    if (!firstMicroScheduled && !activeMicroSpot) {
      firstMicroScheduled = true;
      nextMicroTimerSec = 5 + Math.random() * 3;
    }
  });
}

export function getActive3DEventsSnapshot() {
  return {
    cashVan: activeCashVan ? { ...activeCashVan } : null,
    skyBlimp: activeSkyBlimp ? { ...activeSkyBlimp } : null,
    microSpot: activeMicroSpot ? { ...activeMicroSpot } : null
  };
}

export function spawnCashVanNow() {
  const dir = Math.random() < 0.5 ? 1 : -1;
  activeCashVan = {
    id: `van_${evCounter++}`,
    dir,
    x: dir > 0 ? -56 : 56,
    z: dir > 0 ? 27.6 : 24.4,
    ttlSec: 35,
    maxTtlSec: 35
  };
  emitEvent('street_events_changed', getActive3DEventsSnapshot());
  return activeCashVan;
}

export function spawnSkyBlimpNow() {
  const dir = Math.random() < 0.5 ? 1 : -1;
  activeSkyBlimp = {
    id: `blimp_${evCounter++}`,
    dir,
    x: dir > 0 ? -58 : 58,
    y: 19,
    z: -4,
    ttlSec: 35,
    maxTtlSec: 35
  };
  emitEvent('street_events_changed', getActive3DEventsSnapshot());
  return activeSkyBlimp;
}

export function spawnStreetMicroSpotNow(forcedKind = null) {
  const kinds = ['briefcase', 'vip_hail', 'green_wave'];
  const kind = forcedKind || kinds[Math.floor(Math.random() * kinds.length)];
  const spots = [
    { x: -12.5, z: 20.5 },
    { x: 12.5, z: 20.5 },
    { x: -28.0, z: 20.8 },
    { x: 28.0, z: 20.8 },
    { x: -16.0, z: 12.8 },
    { x: 16.0, z: 12.8 }
  ];
  const pt = spots[Math.floor(Math.random() * spots.length)];
  const baseRoll = 135 + Math.random() * 90;
  const progMult = getDevelopmentProgressMultiplier();
  const reward = scaleProgressionCash(baseRoll * (kind === 'vip_hail' ? 1.45 : 1), progMult);
  activeMicroSpot = {
    id: `micro_${evCounter++}`,
    kind,
    x: pt.x,
    z: pt.z,
    ttlSec: kind === 'green_wave' ? 14 : 13,
    maxTtlSec: kind === 'green_wave' ? 14 : 13,
    baseRoll,
    reward
  };
  playSfx('order_new');
  emitEvent('street_events_changed', getActive3DEventsSnapshot());
  return activeMicroSpot;
}

export function tickStreetEvents(dtSec) {
  ensureFirstMicroSubscription();
  const st = getState();
  if (st.runtime.isPaused || st.runtime.mainMenuOpen || st.runtime.guidedTutorial?.active) return;
  if (!firstMicroScheduled && (st.lifetimeStats?.totalTripsCompleted || 0) >= 1) {
    firstMicroScheduled = true;
    nextMicroTimerSec = 5 + Math.random() * 3;
  }

  if (activeCashVan) {
    activeCashVan.ttlSec -= dtSec;
    activeCashVan.x += activeCashVan.dir * (112 / activeCashVan.maxTtlSec) * dtSec;
    if (activeCashVan.ttlSec <= 0) {
      activeCashVan = null;
      emitEvent('street_events_changed', getActive3DEventsSnapshot());
    }
  } else if (isRewardedAdSupported()) {
    nextVanTimerSec -= dtSec;
    if (nextVanTimerSec <= 0) {
      nextVanTimerSec = 88 + Math.random() * 25;
      spawnCashVanNow();
    }
  }

  if (activeSkyBlimp) {
    activeSkyBlimp.ttlSec -= dtSec;
    activeSkyBlimp.x += activeSkyBlimp.dir * (116 / activeSkyBlimp.maxTtlSec) * dtSec;
    if (activeSkyBlimp.ttlSec <= 0) {
      activeSkyBlimp = null;
      emitEvent('street_events_changed', getActive3DEventsSnapshot());
    }
  } else if (isRewardedAdSupported()) {
    nextBlimpTimerSec -= dtSec;
    if (nextBlimpTimerSec <= 0) {
      nextBlimpTimerSec = 135 + Math.random() * 35;
      spawnSkyBlimpNow();
    }
  }

  if (activeMicroSpot) {
    activeMicroSpot.ttlSec -= dtSec;
    if (activeMicroSpot.ttlSec <= 0) {
      activeMicroSpot = null;
      emitEvent('street_events_changed', getActive3DEventsSnapshot());
    }
  } else {
    nextMicroTimerSec -= dtSec;
    if (nextMicroTimerSec <= 0) {
      nextMicroTimerSec = 26 + Math.random() * 14;
      spawnStreetMicroSpotNow();
    }
  }
}

function recordSessionTaskEvent(isGreenWave = false) {
  const st = getState();
  if (!st.runtime) return;
  if (!st.runtime.sessionTasks || typeof st.runtime.sessionTasks !== 'object') {
    st.runtime.sessionTasks = { trips: 0, events: 0, cleanRides: 0, greenWave: false, claimed: false };
  }
  st.runtime.sessionTasks.events = (Number(st.runtime.sessionTasks.events) || 0) + 1;
  if (isGreenWave) st.runtime.sessionTasks.greenWave = true;
  emitEvent('session_tasks_changed', st.runtime.sessionTasks);
}

export async function claimCashVanReward() {
  if (!activeCashVan) return { ok: false, reason: L('Инкассатор уже уехал!', 'Cash Van already left!') };
  if (!isRewardedAdSupported()) return { ok: false, reason: L('Реклама недоступна', 'Ads unavailable') };
  const amount = Math.max(scaleProgressionCash(1100), Math.round(getRewardedCashGrantAmount() * 1.35));
  const res = await showRewardedVideoAd('cash_van');
  if (!res.rewarded) return { ok: false, reason: res.reason };

  activeCashVan = null;
  adjustMoney(amount, 'bonus', { reason: 'armored_cash_van' });
  bumpRushCombo();
  recordSessionTaskEvent(false);
  playSfx('coin_shower');
  notifyHappyTime();
  pushFloatingFeedback({
    text: `${L('Инкассатор', 'Armored Cash Van')}: +${formatRubles(amount)}!`,
    color: '#4ade80'
  });
  emitEvent('street_events_changed', getActive3DEventsSnapshot());
  emitEvent('juice_celebrate', { kind: 'confetti', count: 48, label: `+${formatRubles(amount)}` });
  return { ok: true, amount };
}

export async function claimSkyBlimpReward() {
  if (!activeSkyBlimp) return { ok: false, reason: L('Дирижабль уже улетел!', 'Golden Blimp flew away!') };
  if (!isRewardedAdSupported()) return { ok: false, reason: L('Реклама недоступна', 'Ads unavailable') };
  const res = await showRewardedVideoAd('sky_blimp');
  if (!res.rewarded) return { ok: false, reason: res.reason };

  activeSkyBlimp = null;
  const now = getServerTimestamp();
  const baseTime = Math.max(now, getState().adBoosts.untilTimestamp || 0);
  setAdRevenueBoost(baseTime + (CONFIG.PROGRESSION.REWARDED_AD.REVENUE_BOOST_DURATION_MS || 300000));
  bumpRushCombo();
  recordSessionTaskEvent(false);
  playSfx('coin_shower');
  notifyHappyTime();
  pushFloatingFeedback({
    text: L('2× доход активен (5 мин)!', '2× Income Boost Active (5 min)!'),
    color: '#fbbf24'
  });
  emitEvent('street_events_changed', getActive3DEventsSnapshot());
  emitEvent('juice_celebrate', { kind: 'confetti', label: L('2× БУСТ!', '2× BOOST!') });
  return { ok: true };
}

export function claimStreetMicroSpot(screenPos = null) {
  if (!activeMicroSpot) return { ok: false };
  const ev = activeMicroSpot;
  activeMicroSpot = null;

  if (ev.kind === 'green_wave') {
    const st = getState();
    st.runtime.greenWaveUntilMs = Date.now() + 20000;
    bumpRushCombo();
    recordSessionTaskEvent(true);
    playSfx('nitro');
    pushFloatingFeedback({
      text: L('ЗЕЛЁНАЯ ВОЛНА! +45% к скорости (20 с)!', 'GREEN WAVE! +45% Fleet Speed (20s)!'),
      color: '#4ade80'
    });
    emitEvent('juice_celebrate', { kind: 'confetti', count: 32, screenPos, label: L('ЗЕЛЁНАЯ ВОЛНА!', 'GREEN WAVE!') });
    emitEvent('street_events_changed', getActive3DEventsSnapshot());
    return { ok: true, kind: ev.kind };
  }

  const liveReward = Math.max(
    ev.reward || 0,
    scaleProgressionCash((ev.baseRoll || 160) * (ev.kind === 'vip_hail' ? 1.45 : 1))
  );
  adjustMoney(liveReward, 'bonus', { reason: `micro_${ev.kind}` });
  bumpRushCombo();
  recordSessionTaskEvent(false);
  playSfx('coin_shower');
  pushFloatingFeedback({
    text: `${ev.kind === 'vip_hail' ? L('VIP-заказ', 'VIP Hail Bonus') : L('Найден кейс', 'Found Cash Case')}: +${formatRubles(liveReward)}!`,
    color: '#4ade80'
  });
  emitEvent('juice_celebrate', { kind: 'confetti', count: 34, screenPos, label: `+${formatRubles(liveReward)}` });
  emitEvent('street_events_changed', getActive3DEventsSnapshot());
  return { ok: true, kind: ev.kind, reward: liveReward };
}

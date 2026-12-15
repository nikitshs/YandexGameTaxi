// js/tasks.js
// Сквозная цепочка квестов (левый верхний угол HUD), 14 достижений, серия входов, видео-бонусы, покупки за Яны и Престиж

import { CONFIG } from './config.js';
import {
  getState,
  clamp,
  unlockAchievement,
  setLoginStreakState,
  addPrestigePoints,
  setAdRevenueBoost,
  resetStateForNewGame,
  adjustMoney,
  pushFloatingFeedback,
  dismissZeroMoneyOffer,
  forEachUnlockedPark,
  getCityFareScale,
  emitEvent,
  subscribe
} from './state.js';
import { L, formatNumber, getCurrencySymbol } from './i18n.js';
import { calculateParkValuation, formatRubles } from './economy.js';
import { getZoneLevel, getBaseStaffHiredCount, getDistinctStaffRolesHiredCount, getStaffLevel, getOwnedLandSectorsCount, getBuiltBuildingsCount } from './buildings.js';
import { fillAllWarehouseToMax } from './warehouse.js';
import { getMarketingBonuses, getNetworkSummary } from './tycoon.js';
import { isElectricCar, findBestCarForInstantAdRepair, applyInstantAdRepair, grantFreeCarByModelKey, tuneAllFleetInstant } from './cars.js';
import {
  showRewardedVideoAd,
  tryShowInterstitialAd,
  purchaseYandexProduct,
  consumeYandexPurchase,
  getServerTimestamp,
  notifyHappyTime
} from './sdk.js';
import { saveGame } from './save.js';
import { playSfx } from './audio.js';

// --- СКВОЗНАЯ ЦЕПОЧКА ЗАДАНИЙ (БЕСКОНЕЧНАЯ ПРОГРЕССИЯ) ---

function readQuestMetric(metric) {
  const state = getState();
  let total = 0;
  switch (metric) {
    case 'manual_or_auto_refuels':
      return state.lifetimeStats.refuelsDone || 0;
    case 'manual_or_auto_washes':
      return state.lifetimeStats.washesDone || 0;
    case 'trips_completed':
      return state.lifetimeStats.totalTripsCompleted || 0;
    case 'drivers_hired_count':
      forEachUnlockedPark(() => { total += state.drivers.length; });
      return total;
    case 'supply_orders_placed':
      return state.lifetimeStats.supplyOrdersPlaced || 0;
    case 'marketing_total_levels':
      forEachUnlockedPark(() => { total += getMarketingBonuses().totalLevels; });
      return total;
    case 'base_staff_count':
      forEachUnlockedPark(() => { total += getBaseStaffHiredCount(); });
      return total;
    case 'land_sectors_owned':
      forEachUnlockedPark(() => { total += getOwnedLandSectorsCount(); });
      return total;
    case 'built_buildings_count':
      forEachUnlockedPark(() => { total += getBuiltBuildingsCount(); });
      return total;
    case 'cars_count':
      forEachUnlockedPark(() => { total += state.cars.length; });
      return total;
    case 'ev_cars_count':
      forEachUnlockedPark(() => { total += state.cars.filter((c) => isElectricCar(c)).length; });
      return total;
    case 'research_count':
      forEachUnlockedPark(() => { total += Object.keys(state.research || {}).length; });
      return total;
    case 'has_operator':
      forEachUnlockedPark(() => { total = Math.max(total, getStaffLevel('dispatcher', { activeOnly: false }) >= 1 ? 1 : 0); });
      return total;
    case 'branches_total_levels':
      return getNetworkSummary().totalLevels;
    default:
      if (metric.startsWith('zone_')) {
        const zId = metric.replace('zone_', '');
        forEachUnlockedPark(() => { total = Math.max(total, getZoneLevel(zId)); });
        return total;
      }
      return 0;
  }
}

function getQuestDefinitionByIndex(index) {
  if (index < CONFIG.QUEST_CHAIN.length) {
    return CONFIG.QUEST_CHAIN[index];
  }
  // Бесконечные вехи развития после 20-го квеста (как на 150+ дне в «Моей заправке»)
  const extraStep = index - CONFIG.QUEST_CHAIN.length + 1;
  const kind = extraStep % 3;
  if (kind === 1) {
    const targetTrips = 25 + extraStep * 15;
    return {
      id: `inf_trips_${index}`,
      metric: 'trips_completed',
      target: targetTrips,
      reward: 45000 + extraStep * 18000,
      ru: `Довести общее число поездок до ${targetTrips}`,
      en: `Reach ${targetTrips} completed trips`
    };
  }
  if (kind === 2) {
    const targetMkt = 4 + Math.ceil(extraStep * 0.8);
    return {
      id: `inf_mkt_${index}`,
      metric: 'marketing_total_levels',
      target: Math.min(25, targetMkt),
      reward: 50000 + extraStep * 20000,
      ru: `Прокачать каналы рекламы до суммы уровней ${Math.min(25, targetMkt)}`,
      en: `Reach ${Math.min(25, targetMkt)} total marketing levels`
    };
  }
  const targetBranches = 2 + Math.floor(extraStep * 0.7);
  return {
    id: `inf_net_${index}`,
    metric: 'branches_total_levels',
    target: Math.min(25, targetBranches),
    reward: 65000 + extraStep * 24000,
    ru: `Развить сеть филиалов до суммы уровней ${Math.min(25, targetBranches)}`,
    en: `Expand Network branches to ${Math.min(25, targetBranches)} total levels`
  };
}

export function getCurrentQuestStatus() {
  const state = getState();
  const idx = state.quest.index || 0;
  const def = getQuestDefinitionByIndex(idx);
  const current = Math.min(def.target, readQuestMetric(def.metric));
  const completed = current >= def.target;

  return {
    index: idx,
    id: def.id,
    title: L(def.ru, def.en),
    current,
    target: def.target,
    reward: def.reward,
    completed
  };
}

export function claimCurrentQuestReward() {
  const status = getCurrentQuestStatus();
  if (!status.completed) {
    return { ok: false, reason: L('Цель ещё не выполнена', 'Quest not completed yet') };
  }

  const state = getState();
  state.quest.claimedUpTo = status.index;
  state.quest.index = status.index + 1;

  adjustMoney(status.reward, 'bonus', { reason: 'quest_chain', questId: status.id });
  playSfx('achievement');
  pushFloatingFeedback({
    text: `🎯 +${formatRubles(status.reward)}`,
    subtext: L('Награда за цель получена!', 'Quest reward claimed!'),
    color: '#fbbf24'
  });
  emitEvent('quest_changed', getCurrentQuestStatus());
  saveGame({ flushCloud: false });
  return { ok: true, reward: status.reward };
}

// --- РАЗВИТИЕ И МАСШТАБИРОВАНИЕ НАГРАД (События, Колесо удачи, Ежедневные награды) ---

export function getDevelopmentProgressMultiplier() {
  const state = getState();
  const net = getNetworkSummary();
  const fareScale = Math.max(1, getCityFareScale());
  const val = Math.max(0, calculateParkValuation());
  const cfg = CONFIG.PROGRESSION.REWARDED_AD || {};
  const valAnchor = cfg.PROGRESSION_VALUATION_ANCHOR || Math.max(120000, (cfg.CASH_BASE || 3000) * 85);
  const valFactor = Math.pow(Math.max(1, val / valAnchor), 0.72);
  const breadthFactor = 1 +
    Math.max(0, (net.unlockedCities || 1) - 1) * 0.55 +
    Math.max(0, (net.totalCars || 1) - 1) * 0.14 +
    Math.max(0, net.totalLevels || 0) * 0.04;
  const prestigeMult = 1 + (state.prestigePoints || 0) * 0.10;
  const raw = Math.max(fareScale, (valFactor * 0.55 + breadthFactor * 0.45) * Math.sqrt(fareScale)) * prestigeMult;
  return clamp(raw, 1.0, 250.0);
}

export function scaleProgressionCash(baseAmount, mult = getDevelopmentProgressMultiplier()) {
  const raw = Math.max(0, (Number(baseAmount) || 0) * Math.max(1, mult));
  if (raw <= 0) return 0;
  let step = 250;
  if (raw >= 100000) step = 5000;
  else if (raw >= 10000) step = 1000;
  return Math.max(step, Math.round(raw / step) * step);
}

export function getLuckySpinSliceCash(slice, mult = getDevelopmentProgressMultiplier()) {
  if (!slice || slice.type !== 'cash') return 0;
  return scaleProgressionCash(6000 * (slice.mult || 1), mult);
}

function formatCompactCash(amount, lang = 'ru', { withSymbol = true, space = true } = {}) {
  const n = Math.max(0, Math.round(Number(amount) || 0));
  const sym = withSymbol ? getCurrencySymbol() : '';
  const prefix = sym === '$' ? '$' : '';
  const suffix = sym && sym !== '$' ? `${space ? ' ' : ''}${sym}` : '';
  if (n >= 1000000) {
    const m = Math.round((n / 1000000) * 10) / 10;
    const str = Number.isInteger(m) ? String(m) : m.toFixed(1);
    return `${prefix}${str}${lang === 'ru' ? 'М' : 'M'}${suffix}`;
  }
  if (n >= 10000 || (!withSymbol && n >= 1000) || (withSymbol && !space && n >= 1000)) {
    const kVal = n >= 10000 ? Math.round(n / 1000) : Math.round((n / 1000) * 10) / 10;
    const str = Number.isInteger(kVal) ? String(kVal) : kVal.toFixed(1);
    return `${prefix}${str}${lang === 'ru' ? 'К' : 'K'}${suffix}`;
  }
  return `${prefix}${formatNumber(n)}${suffix}`;
}

export function resolveScaledDailyReward(entry, mult = getDevelopmentProgressMultiplier()) {
  if (!entry) return entry;
  const cash = entry.cash ? scaleProgressionCash(entry.cash, mult) : 0;
  const fallbackCash = entry.fallbackCash ? scaleProgressionCash(entry.fallbackCash, mult) : 0;
  let labelRu = entry.labelRu;
  let labelEn = entry.labelEn;
  if (entry.carKey && cash > 0) {
    labelRu = `Зикер EV + ${formatCompactCash(cash, 'ru', { withSymbol: false })}`;
    labelEn = `Ziker EV + ${formatCompactCash(cash, 'en', { withSymbol: false })}`;
  } else if (entry.boostMin && cash > 0) {
    labelRu = `2× ${entry.boostMin}м + ${formatCompactCash(cash, 'ru', { withSymbol: false })}`;
    labelEn = `2× ${entry.boostMin}m + ${formatCompactCash(cash, 'en', { withSymbol: false })}`;
  } else if (entry.cash && cash > 0 && !entry.carKey && !entry.freeUpgrade) {
    labelRu = `+${formatCompactCash(cash, 'ru', { withSymbol: true })}`;
    labelEn = `+${formatCompactCash(cash, 'en', { withSymbol: true })}`;
  }
  return {
    ...entry,
    ...(entry.cash !== undefined ? { cash } : {}),
    ...(entry.fallbackCash !== undefined ? { fallbackCash } : {}),
    labelRu,
    labelEn
  };
}

// --- 7-ДНЕВНАЯ СЕРИЯ ВХОДОВ И КОЛЕСО УДАЧИ ---

export function getDailyRewardsStatus() {
  const state = getState();
  const streak = clamp(Number(state.loginStreak) || 1, 1, 7);
  const canClaim = Boolean(state.pendingLoginReward);
  const progMult = getDevelopmentProgressMultiplier();
  const daysCfg = (Array.isArray(CONFIG.DAILY_REWARDS) ? CONFIG.DAILY_REWARDS : []).map((entry) =>
    resolveScaledDailyReward(entry, progMult)
  );
  if (state.pendingLoginReward) {
    const curDayEntry = daysCfg[streak - 1];
    const livePendingAmt = curDayEntry?.cash || curDayEntry?.fallbackCash;
    if (livePendingAmt) state.pendingLoginReward.amount = livePendingAmt;
  }
  return {
    currentDay: streak,
    canClaim,
    claimedToday: !canClaim,
    progressMult: progMult,
    freeUpgradeTokens: state.freeUpgradeTokens || 0,
    days: daysCfg.map((entry) => ({
      ...entry,
      isClaimed: entry.day < streak || (entry.day === streak && !canClaim),
      isCurrent: entry.day === streak,
      isClaimable: entry.day === streak && canClaim
    }))
  };
}

export async function claimDailyLoginReward({ doubledByAd = false } = {}) {
  const state = getState();
  const pending = state.pendingLoginReward;
  if (!pending) return { ok: false, reason: L('Уже получено сегодня', 'Already claimed today') };

  if (doubledByAd) {
    const adRes = await showRewardedVideoAd();
    if (!adRes.rewarded) return { ok: false, reason: adRes.reason || L('Реклама не досмотрена', 'Ad not completed') };
  }

  // Пересчитываем прогрессию развития прямо перед выдачей ежедневного подарка
  const day = clamp(Number(pending.day || state.loginStreak) || 1, 1, 7);
  const liveMult = getDevelopmentProgressMultiplier();
  const baseCfg = CONFIG.DAILY_REWARDS?.[day - 1] || {
    day,
    icon: '🎁',
    cash: pending.amount || CONFIG.PROGRESSION.LOGIN_REWARDS_7_DAYS[0],
    ru: 'Ежедневный бонус',
    en: 'Daily Bonus'
  };
  const cfg = resolveScaledDailyReward(baseCfg, liveMult);
  const mult = doubledByAd ? 2 : 1;

  setLoginStreakState(state.loginStreak, state.lastLoginDate, null);

  let feedbackSub = L(`Награда дня #${day}`, `Daily Reward Day ${day}`) + (doubledByAd ? L(' (2× за рекламу!)', ' (2× Ad!)') : '');
  let totalCash = 0;

  if (cfg.carKey) {
    const fallback = (cfg.fallbackCash || 180000) * mult;
    const grantRes = grantFreeCarByModelKey(cfg.carKey, { fallbackCash: fallback });
    const bonusCash = (cfg.cash || 0) * mult;
    if (bonusCash > 0) adjustMoney(bonusCash, 'bonus', { reason: 'login_streak_car_bonus', day });
    totalCash = bonusCash + (grantRes.asCash ? grantRes.grantedCash : 0);
    feedbackSub = grantRes.car
      ? `${L(grantRes.car.name, grantRes.car.nameEn)} ${L('добавлена в парк!', 'added to Fleet!')}${bonusCash > 0 ? ` + ${formatRubles(bonusCash)}` : ''}`
      : `${L('Мест нет → компенсация', 'Bay full → cash bonus')} ${formatRubles(totalCash)}`;
  } else if (cfg.freeUpgrade) {
    const tokens = (cfg.freeUpgrade || 1) * mult;
    state.freeUpgradeTokens = (state.freeUpgradeTokens || 0) + tokens;
    feedbackSub = `+${tokens} ${L('жетон бесплатного апгрейда базы!', 'Free Base Upgrade Token!')}`;
    emitEvent('zones_changed', { freeUpgradeTokens: state.freeUpgradeTokens });
  } else if (cfg.boostMin) {
    const boostMs = (cfg.boostMin || 10) * 60 * 1000 * mult;
    const now = getServerTimestamp();
    const baseTime = Math.max(now, state.adBoosts?.untilTimestamp || 0);
    setAdRevenueBoost(baseTime + boostMs);
    totalCash = (cfg.cash || 0) * mult;
    if (totalCash > 0) adjustMoney(totalCash, 'bonus', { reason: 'login_streak_boost', day, doubledByAd });
    feedbackSub = `${L('Выручка 2× на', '2× Revenue for')} ${(cfg.boostMin || 10) * mult} ${L('мин', 'min')}${totalCash > 0 ? ` + ${formatRubles(totalCash)}` : ''}`;
  } else {
    totalCash = (cfg.cash || pending.amount || CONFIG.PROGRESSION.LOGIN_REWARDS_7_DAYS[0]) * mult;
    adjustMoney(totalCash, 'bonus', { reason: 'login_streak', day, doubledByAd });
    feedbackSub = `+${formatRubles(totalCash)} (${feedbackSub})`;
  }

  playSfx('fanfare');
  notifyHappyTime();
  emitEvent('juice_celebrate', { kind: 'daily_reward', day, amount: totalCash });
  emitEvent('daily_reward_changed', getDailyRewardsStatus());
  pushFloatingFeedback({
    text: `${cfg.icon || '🎁'} ${L(cfg.ru, cfg.en)}!`,
    subtext: feedbackSub,
    color: '#fbbf24'
  });

  checkAllAchievements();
  saveGame({ flushCloud: true });
  return { ok: true, day, cfg, amount: totalCash, doubledByAd, progressMult: liveMult };
}

export function claimLoginStreakReward() {
  return claimDailyLoginReward({ doubledByAd: false });
}

export function getLuckySpinStatus(nowTs = getServerTimestamp()) {
  const state = getState();
  const ls = state.luckySpin || { nextFreeAtMs: 0, totalSpins: 0 };
  const totalSpins = Number(ls.totalSpins) || 0;
  const nextFreeAtMs = Number(ls.nextFreeAtMs) || 0;
  const canFreeSpin = totalSpins === 0 || nowTs >= nextFreeAtMs;
  const cooldownSec = canFreeSpin ? 0 : Math.ceil((nextFreeAtMs - nowTs) / 1000);
  const progMult = getDevelopmentProgressMultiplier();
  const slices = (CONFIG.LUCKY_SPIN?.SLICES || []).map((slice) => {
    if (slice.type !== 'cash') return slice;
    const cashAmount = getLuckySpinSliceCash(slice, progMult);
    return {
      ...slice,
      cashAmount,
      displayLabel: `+${formatCompactCash(cashAmount, L('ru', 'en'), { withSymbol: true, space: false })}`
    };
  });
  return {
    slices,
    canFreeSpin,
    cooldownSec,
    totalSpins,
    progressMult: progMult,
    lastSliceId: ls.lastSliceId || null
  };
}

function pickLuckySliceIndex(slices) {
  const weights = [20, 16, 15, 16, 12, 9, 7, 5];
  const total = slices.reduce((acc, _s, idx) => acc + (weights[idx] ?? 10), 0);
  let roll = Math.random() * total;
  for (let i = 0; i < slices.length; i += 1) {
    roll -= weights[i] ?? 10;
    if (roll <= 0) return i;
  }
  return 0;
}

export async function spinLuckyWheel({ useAd = false, deferCelebration = false } = {}) {
  const state = getState();
  const now = getServerTimestamp();
  const status = getLuckySpinStatus(now);
  const slices = status.slices;
  if (!slices.length) return { ok: false, reason: L('Колесо недоступно', 'Wheel unavailable') };

  if (useAd) {
    const adRes = await showRewardedVideoAd();
    if (!adRes.rewarded) return { ok: false, reason: adRes.reason || L('Реклама не просмотрена', 'Ad skipped') };
  } else {
    if (!status.canFreeSpin) {
      return { ok: false, reason: L(`След. бесплатно через ${status.cooldownSec}с`, `Next free spin in ${status.cooldownSec}s`) };
    }
    state.luckySpin.nextFreeAtMs = now + (CONFIG.LUCKY_SPIN?.COOLDOWN_MS || 300000);
  }

  const sliceIndex = pickLuckySliceIndex(slices);
  const slice = slices[sliceIndex];
  const prevTotalSpins = Number(state.luckySpin?.totalSpins) || 0;
  state.luckySpin.totalSpins = prevTotalSpins + 1;
  state.luckySpin.lastSliceId = slice.id;

  let prizeText = L(slice.labelRu || slice.label, slice.labelEn || slice.label);
  let cashWon = 0;

  if (slice.type === 'cash') {
    cashWon = getLuckySpinSliceCash(slice, getDevelopmentProgressMultiplier());
    adjustMoney(cashWon, 'bonus', { reason: 'lucky_spin', sliceId: slice.id });
    prizeText = `+${formatRubles(cashWon)}!`;
  } else if (slice.type === 'boost') {
    const baseTime = Math.max(now, state.adBoosts?.untilTimestamp || 0);
    setAdRevenueBoost(baseTime + (slice.boostMin || 5) * 60 * 1000);
    prizeText = `⚡ ${L('Выручка 2×', '2× Revenue')} (${slice.boostMin || 5} ${L('мин', 'min')})!`;
  } else if (slice.type === 'tune') {
    const res = tuneAllFleetInstant();
    prizeText = `🛠️ ${res.tunedCount || state.cars.length} ${L('авто обслужены 100%!', 'Cars Tuned 100%!')}`;
  } else if (slice.type === 'wave') {
    state.greenWaveUntilMs = Date.now() + (slice.durationMs || 45000);
    prizeText = L('🟢 Зелёная волна (+45% скорость)!', '🟢 Green Wave (+45% Speed)!');
    emitEvent('green_wave_changed', { untilMs: state.greenWaveUntilMs });
  } else if (slice.type === 'upgrade') {
    state.freeUpgradeTokens = (state.freeUpgradeTokens || 0) + 1;
    prizeText = L('🏗️ +1 жетон апгрейда!', '🏗️ +1 Free Upgrade Token!');
    emitEvent('zones_changed', { freeUpgradeTokens: state.freeUpgradeTokens });
  }

  const triggerCelebration = () => {
    playSfx('fanfare');
    notifyHappyTime();
    emitEvent('lucky_spin_result', { sliceIndex, slice, prizeText, cashWon });
    emitEvent('juice_celebrate', { kind: 'lucky_spin', sliceId: slice.id, amount: cashWon });
    pushFloatingFeedback({
      text: `${slice.icon} ${L(slice.labelRu || slice.label, slice.labelEn || slice.label)}`,
      subtext: prizeText,
      color: slice.color || '#fbbf24'
    });
  };

  if (!deferCelebration) {
    triggerCelebration();
  }

  saveGame({ flushCloud: false });

  if (!useAd && prevTotalSpins >= 1) {
    tryShowInterstitialAd({ trigger: 'lucky_spin_free' });
  }

  return { ok: true, sliceIndex, slice, prizeText, cashWon, celebrate: triggerCelebration };
}

// --- ДОСТИЖЕНИЯ ---

function tryGrantAchievement(id) {
  const cfg = CONFIG.PROGRESSION.ACHIEVEMENTS.find((a) => a.id === id);
  if (!cfg || !unlockAchievement(id)) return false;

  if (cfg.reward > 0) adjustMoney(cfg.reward, 'bonus', { reason: 'achievement', id });
  playSfx('achievement');
  pushFloatingFeedback({
    text: `🏆 ${L(cfg.ru, cfg.en)}`,
    subtext: `+${formatRubles(cfg.reward)}`,
    color: '#fbbf24'
  });
  return true;
}

export function checkAllAchievements() {
  const state = getState();
  const trips = state.lifetimeStats.totalTripsCompleted || 0;
  const net = getNetworkSummary();
  if (trips >= 1) tryGrantAchievement('first_trip');
  if (trips >= 100) tryGrantAchievement('trips_100');
  if ((state.lifetimeStats.manualServicesDone || 0) >= 3) tryGrantAchievement('tactile_pro');
  if (net.totalDrivers >= 1) tryGrantAchievement('first_driver');
  if (getDistinctStaffRolesHiredCount() >= 4) tryGrantAchievement('automated_base');
  if (net.totalCars >= 4) tryGrantAchievement('fleet_4');
  if (net.totalCars >= 10) tryGrantAchievement('fleet_10');
  if (state.cars.some((c) => isElectricCar(c))) tryGrantAchievement('ev_pioneer');
  if (state.cars.some((c) => c.class === 'comfort')) tryGrantAchievement('comfort_owner');
  if (state.cars.some((c) => c.class === 'business')) tryGrantAchievement('business_owner');

  if (getOwnedLandSectorsCount() >= Object.keys(CONFIG.LAND_SECTORS).length) tryGrantAchievement('all_plots');
  if (net.totalLevels >= 1) tryGrantAchievement('branch_owner');
  if (trips >= 15 && state.parkRating >= 4.8) tryGrantAchievement('vip_unlocked');
  if (!state.achievements.millionaire) {
    if (state.money >= 1000000 || calculateParkValuation() >= 1000000) {
      tryGrantAchievement('millionaire');
    }
  }
}

// --- БОНУСЫ ЗА ВИДЕОРЕКЛАМУ ---

export function getRewardedCashGrantAmount() {
  const state = getState();
  const cfg = CONFIG.PROGRESSION.REWARDED_AD;
  const val = calculateParkValuation();
  const raw = cfg.CASH_BASE + state.cars.length * cfg.CASH_PER_CAR + val * cfg.CASH_VALUATION_RATE;
  const rounded = Math.round(raw / 250) * 250;
  return Math.max(cfg.CASH_MIN, Math.min(cfg.CASH_MAX, rounded));
}

export function getRewardedCashCooldownSec(nowTimestamp = getServerTimestamp()) {
  const until = Number(getState().adBoosts?.nextCashAdTimestamp) || 0;
  const remMs = until - nowTimestamp;
  return remMs > 0 ? Math.ceil(remMs / 1000) : 0;
}

export async function activateRewardedCashGrant() {
  const cdSec = getRewardedCashCooldownSec();
  if (cdSec > 0) {
    return {
      ok: false,
      reason: L(`Следующая выплата за рекламу через ${cdSec} с`, `Next ad cash grant in ${cdSec}s`)
    };
  }

  const amount = getRewardedCashGrantAmount();
  const res = await showRewardedVideoAd();
  if (!res.rewarded) return { ok: false, reason: res.reason };

  const state = getState();
  state.adBoosts.nextCashAdTimestamp = getServerTimestamp() + CONFIG.PROGRESSION.REWARDED_AD.CASH_COOLDOWN_MS;
  adjustMoney(amount, 'bonus', { reason: 'rewarded_ad_cash' });
  playSfx('cash');
  pushFloatingFeedback({
    text: `+${formatRubles(amount)}`,
    subtext: L('Субсидия за просмотр рекламы', 'Ad sponsor payout'),
    color: '#4ade80'
  });
  saveGame({ flushCloud: false });
  return { ok: true, amount };
}

export async function activateZeroMoneyEmergencyAd() {
  const amount = CONFIG.PROGRESSION.REWARDED_AD.EMERGENCY_ZERO_MONEY_REWARD || 50000;
  const res = await showRewardedVideoAd();
  if (!res.rewarded) return { ok: false, reason: res.reason };

  dismissZeroMoneyOffer();
  adjustMoney(amount, 'bonus', { reason: 'zero_money_emergency_ad' });
  playSfx('cash');
  pushFloatingFeedback({
    text: `+${formatRubles(amount)}`,
    subtext: L('Экстренная помощь спонсора', 'Emergency sponsor bailout'),
    color: '#4ade80'
  });
  saveGame({ flushCloud: false });
  return { ok: true, amount };
}

export async function activateRewardedRevenueBoost() {
  const res = await showRewardedVideoAd();
  if (!res.rewarded) return { ok: false, reason: res.reason };

  const now = getServerTimestamp();
  const baseTime = Math.max(now, getState().adBoosts.untilTimestamp || 0);
  setAdRevenueBoost(baseTime + CONFIG.PROGRESSION.REWARDED_AD.REVENUE_BOOST_DURATION_MS);

  playSfx('achievement');
  pushFloatingFeedback({
    text: L('⚡ Выручка ×2 на 10 мин!', '⚡ 2x Revenue for 10 min!'),
    color: '#fbbf24'
  });
  saveGame({ flushCloud: false });
  return { ok: true };
}

export async function activateRewardedSupplyDrop() {
  const res = await showRewardedVideoAd();
  if (!res.rewarded) return { ok: false, reason: res.reason };

  fillAllWarehouseToMax({ ratio: CONFIG.PROGRESSION.REWARDED_AD.EMERGENCY_SUPPLY_RATIO });
  playSfx('service_done');
  pushFloatingFeedback({
    text: L('🚛 Склад пополнен на +50%!', '🚛 Warehouse restocked +50%!'),
    color: '#4ade80'
  });
  saveGame({ flushCloud: false });
  return { ok: true };
}

export async function activateRewardedInstantRepair(carId = null) {
  const candidate = carId ? getState().cars.find((c) => c.id === carId) : findBestCarForInstantAdRepair();
  if (!candidate) return { ok: false, reason: L('Все свободные авто исправны', 'All idle cars are healthy') };

  const res = await showRewardedVideoAd();
  if (!res.rewarded) return { ok: false, reason: res.reason };

  const repaired = applyInstantAdRepair(candidate.id);
  saveGame({ flushCloud: false });
  return { ok: Boolean(repaired) };
}

// --- ВНУТРИИГРОВЫЕ ПОКУПКИ ЗА ЯНЫ (YANDEX PAYMENTS) ---

let activeIapProductId = null;

export function getPendingIapProductId() {
  return activeIapProductId;
}

export function grantEntitlementFromProduct(productId, { grantCashAndConsumables = true, recovered = false } = {}) {
  const state = getState();
  const prod = CONFIG.IAP_PRODUCTS.find((p) => p.id === productId);
  if (!prod) return false;

  if (grantCashAndConsumables && prod.bonusCash) {
    adjustMoney(prod.bonusCash, 'bonus', { iap: productId });
  }

  if (recovered && prod.bonusCash) {
    pushFloatingFeedback({
      text: `${prod.icon} ${L(prod.ru, prod.en)}`,
      subtext: L('Незавершённая покупка зачислена!', 'Pending purchase credited!'),
      color: '#fbbf24'
    });
  }

  emitEvent('purchases_changed', state.purchases);
  return true;
}

export async function buyIapProduct(productId) {
  const prod = CONFIG.IAP_PRODUCTS.find((p) => p.id === productId);
  if (!prod) {
    return { ok: false, cancelled: false, reason: L('Товар не найден.', 'Product not found.') };
  }

  if (activeIapProductId) {
    return {
      ok: false,
      cancelled: true,
      reason: L('Дождитесь завершения текущей оплаты.', 'Please wait for the current payment to finish.')
    };
  }

  activeIapProductId = productId;
  try {
    const res = await purchaseYandexProduct(productId, false);
    if (!res.ok) return res;

    grantEntitlementFromProduct(productId, { grantCashAndConsumables: true });
    playSfx('achievement');
    pushFloatingFeedback({
      text: `${prod.icon} ${L(prod.ru, prod.en)}`,
      subtext: L('Покупка успешно зачислена!', 'Purchase credited!'),
      color: '#fbbf24'
    });
    await saveGame({ flushCloud: true });
    if (prod.consumable && res.purchaseToken) {
      await consumeYandexPurchase(res.purchaseToken);
    }
    return {
      ok: true,
      product: prod,
      message: L(`Зачислено: ${L(prod.ru, prod.en)}`, `Credited: ${L(prod.ru, prod.en)}`)
    };
  } finally {
    activeIapProductId = null;
  }
}

// --- ПРЕСТИЖ ---

export function getPrestigeStatus() {
  const valuation = calculateParkValuation();
  const minVal = CONFIG.PROGRESSION.PRESTIGE.MIN_PARK_VALUATION;
  const canPrestige = valuation >= minVal;
  const pointsToGain = canPrestige ? Math.max(1, Math.floor(valuation / CONFIG.PROGRESSION.PRESTIGE.VALUATION_DIVISOR)) : 0;
  const currentPoints = getState().prestigePoints;

  return {
    canPrestige,
    valuation,
    minValuation: minVal,
    missingRubles: Math.max(0, minVal - valuation),
    pointsToGain,
    currentPoints,
    currentBonusPercent: Math.round(currentPoints * CONFIG.PROGRESSION.PRESTIGE.REVENUE_BONUS_PER_POINT * 100)
  };
}

export async function executePrestigeReset() {
  const status = getPrestigeStatus();
  if (!status.canPrestige) {
    return {
      ok: false,
      reason: L(`Нужна оценка парка от ${formatNumber(status.minValuation)} ₽`, `Need ${formatNumber(status.minValuation)} $ valuation`)
    };
  }

  addPrestigePoints(status.pointsToGain);
  resetStateForNewGame({ preserveMeta: true });
  playSfx('prestige');
  pushFloatingFeedback({
    text: `🌟 ${L('Престиж', 'Prestige')} +${status.pointsToGain}!`,
    color: '#c084fc'
  });

  await saveGame({ flushCloud: true });
  tryShowInterstitialAd();
  return { ok: true, gainedPoints: status.pointsToGain };
}

let lastMoneyAchCheckMs = 0;

function checkMoneyAchievementsThrottled() {
  const state = getState();
  if (state.achievements.millionaire) return;
  const now = performance.now();
  if (state.money < 1000000 && now - lastMoneyAchCheckMs < 2000) return;
  lastMoneyAchCheckMs = now;
  checkAllAchievements();
}

export function initTasksAndProgression() {
  checkAllAchievements();
  subscribe('cars_changed', checkAllAchievements);
  subscribe('drivers_changed', checkAllAchievements);
  subscribe('staff_changed', checkAllAchievements);
  subscribe('zone_completed', checkAllAchievements);
  subscribe('branches_changed', checkAllAchievements);
  subscribe('car_service_completed', checkAllAchievements);
  subscribe('money_changed', checkMoneyAchievementsThrottled);
}

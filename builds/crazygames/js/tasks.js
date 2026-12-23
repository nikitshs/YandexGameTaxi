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
import { L, formatNumber, formatCompactUsd } from './i18n.js';
import { calculateParkValuation, formatRubles } from './economy.js';
import { getZoneLevel, getBaseStaffHiredCount, getDistinctStaffRolesHiredCount, getStaffLevel, getOwnedLandSectorsCount, getBuiltBuildingsCount, applyAdSpeedupToConstructions } from './buildings.js';
import { fillAllWarehouseToMax } from './warehouse.js';
import { getMarketingBonuses, getNetworkSummary } from './tycoon.js';
import {
  isElectricCar,
  findBestCarForInstantAdRepair,
  applyInstantAdRepair,
  tuneAllFleetInstant,
  grantFreeCarByModelKey,
  grantExclusiveDrop
} from './cars.js';
import {
  getPlatformDriver,
  showRewardedVideoAd,
  tryShowInterstitialAd,
  notifyHappyTime,
  purchaseYandexProduct,
  consumeYandexPurchase,
  getServerTimestamp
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
      reward: 5500 + extraStep * 2500,
      shortRu: 'Поездки',
      shortEn: 'Rides',
      ru: `Выполнить ${targetTrips} заказов`,
      en: `Reach ${targetTrips} completed trips`
    };
  }
  if (kind === 2) {
    const targetMkt = 4 + Math.ceil(extraStep * 0.8);
    return {
      id: `inf_mkt_${index}`,
      metric: 'marketing_total_levels',
      target: Math.min(25, targetMkt),
      reward: 6500 + extraStep * 3000,
      shortRu: 'Реклама',
      shortEn: 'Ads',
      ru: `Поднять уровни рекламы до ${Math.min(25, targetMkt)}`,
      en: `Reach ${Math.min(25, targetMkt)} total marketing levels`
    };
  }
  const targetBranches = 2 + Math.floor(extraStep * 0.7);
  return {
    id: `inf_net_${index}`,
    metric: 'branches_total_levels',
    target: Math.min(25, targetBranches),
    reward: 8500 + extraStep * 4000,
    shortRu: 'Филиалы',
    shortEn: 'Hubs',
    ru: `Развить филиалы до суммарного уровня ${Math.min(25, targetBranches)}`,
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
    shortLabel: L(def.shortRu || 'Цель', def.shortEn || 'Goal'),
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
  playSfx('quest_done');
  pushFloatingFeedback({
    text: `+${formatRubles(status.reward)}`,
    subtext: L('Награда за задание получена!', 'Quest reward claimed!'),
    color: '#fbbf24'
  });
  emitEvent('quest_changed', getCurrentQuestStatus());
  saveGame({ flushCloud: false });
  return { ok: true, reward: status.reward };
}

// --- DEVELOPMENT-SCALED REWARD PROGRESSION (Events, Lucky Spin, Daily Rewards) ---

export function getDevelopmentProgressMultiplier() {
  const state = getState();
  const net = getNetworkSummary();
  const fareScale = Math.max(1, getCityFareScale());
  const val = Math.max(0, calculateParkValuation());
  const cfg = CONFIG.PROGRESSION.REWARDED_AD || {};
  const valAnchor = cfg.PROGRESSION_VALUATION_ANCHOR || Math.max(2000, (cfg.CASH_BASE || 650) * 4);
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
  let step = 25;
  if (raw >= 100000) step = 2500;
  else if (raw >= 10000) step = 500;
  else if (raw >= 1000) step = 100;
  return Math.max(step, Math.round(raw / step) * step);
}

export function getLuckySpinSliceCash(slice, mult = getDevelopmentProgressMultiplier()) {
  if (!slice || slice.type !== 'cash') return 0;
  return scaleProgressionCash(300 * (slice.mult || 1), mult);
}

export function resolveScaledDailyReward(entry, mult = getDevelopmentProgressMultiplier()) {
  if (!entry) return entry;
  const amount = entry.amount ? scaleProgressionCash(entry.amount, mult) : 0;
  const cashBonus = entry.cashBonus ? scaleProgressionCash(entry.cashBonus, mult) : 0;
  const cashFallback = entry.cashFallback ? scaleProgressionCash(entry.cashFallback, mult) : 0;
  let label = L(entry.labelRu || entry.label, entry.label);
  if (entry.type === 'cash' && amount > 0) {
    label = `+${formatCompactUsd(amount)}`;
  } else if (entry.type === 'boost' && cashBonus > 0) {
    label = `2× ${entry.boostMin || 10}${L('м', 'm')} + ${formatCompactUsd(cashBonus)}`;
  } else if (entry.type === 'car_plus_cash' && cashBonus > 0) {
    label = `CyberCab + ${formatCompactUsd(cashBonus)}`;
  } else if (entry.type === 'exclusive_random') {
    label = cashBonus > 0 ? `${L('1 из 5 ★', '1 of 5 ★')} + ${formatCompactUsd(cashBonus)}` : L('1 из 5 ★', '1 of 5 ★');
  }
  return {
    ...entry,
    ...(entry.amount !== undefined ? { amount } : {}),
    ...(entry.cashBonus !== undefined ? { cashBonus } : {}),
    ...(entry.cashFallback !== undefined ? { cashFallback } : {}),
    label
  };
}

// --- 7-DAY DAILY REWARDS CALENDAR ---

export function getDailyRewardsStatus() {
  const state = getState();
  const rawStreak = Math.max(1, Number(state.loginStreak) || 1);
  const streak = ((rawStreak - 1) % 7) + 1;
  const canClaim = Boolean(state.pendingLoginReward);
  const progMult = getDevelopmentProgressMultiplier();
  const daysCfg = (Array.isArray(CONFIG.DAILY_REWARDS) ? CONFIG.DAILY_REWARDS : []).map((entry) =>
    resolveScaledDailyReward(entry, progMult)
  );
  if (state.pendingLoginReward) {
    const curDayEntry = daysCfg[streak - 1];
    const livePendingAmt = curDayEntry?.amount || curDayEntry?.cashBonus || curDayEntry?.cashFallback;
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
  if (!pending) return { ok: false, reason: L('Награда за сегодня уже получена', 'Already claimed today') };

  if (doubledByAd) {
    const adRes = await showRewardedVideoAd('daily_reward_2x');
    if (!adRes.rewarded) return { ok: false, reason: adRes.reason || L('Реклама не досмотрена', 'Ad not completed') };
  }

  // Recompute progression right before granting the daily gift
  const rawDay = Math.max(1, Number(pending.scaleDay || pending.day || state.loginStreak) || 1);
  const day = ((rawDay - 1) % 7) + 1;
  const liveMult = getDevelopmentProgressMultiplier();
  const baseCfg = CONFIG.DAILY_REWARDS?.[day - 1] || {
    day,
    type: 'cash',
    amount: pending.amount || CONFIG.PROGRESSION.LOGIN_REWARDS_7_DAYS[0],
    icon: '🎁',
    title: 'Daily Bonus',
    titleRu: 'Ежедневный бонус',
    label: `+$${pending.amount || 600}`
  };
  const cfg = resolveScaledDailyReward(baseCfg, liveMult);
  const mult = doubledByAd ? 2 : 1;

  setLoginStreakState(state.loginStreak, state.lastLoginDate, null);

  let feedbackSub = L(
    `Ежедневный бонус (день ${day})${doubledByAd ? ' (2× за рекламу!)' : ''}`,
    `Daily Reward Day ${day}${doubledByAd ? ' (2× Ad!)' : ''}`
  );
  let totalCash = 0;
  let exclusiveDrop = null;

  if (cfg.type === 'cash') {
    totalCash = (cfg.amount || 600) * mult;
    adjustMoney(totalCash, 'bonus', { reason: 'login_streak', day, doubledByAd });
    feedbackSub = `+${formatRubles(totalCash)} (${feedbackSub})`;
  } else if (cfg.type === 'boost') {
    const boostMs = (cfg.boostMin || 10) * 60 * 1000 * mult;
    const now = getServerTimestamp();
    const baseTime = Math.max(now, state.adBoosts?.untilTimestamp || 0);
    setAdRevenueBoost(baseTime + boostMs);
    totalCash = (cfg.cashBonus || 0) * mult;
    if (totalCash > 0) adjustMoney(totalCash, 'bonus', { reason: 'login_streak_boost', day });
    feedbackSub = L(
      `2× доход на ${(cfg.boostMin || 10) * mult} мин + ${formatRubles(totalCash)}`,
      `2× Revenue for ${(cfg.boostMin || 10) * mult} min + ${formatRubles(totalCash)}`
    );
  } else if (cfg.type === 'upgrade') {
    state.freeUpgradeTokens = (state.freeUpgradeTokens || 0) + mult;
    feedbackSub = L(
      `+${mult} бесплатный жетон улучшения!`,
      `+${mult} Free Base Upgrade Token${mult > 1 ? 's' : ''}!`
    );
    emitEvent('zones_changed', { freeUpgradeTokens: state.freeUpgradeTokens });
  } else if (cfg.type === 'exclusive_random') {
    const compBase = cfg.cashFallback || ((CONFIG.INITIAL?.MONEY || 0) >= 5000 ? 600000 : 60000);
    exclusiveDrop = grantExclusiveDrop({ source: 'daily_7', compensationCash: compBase });
    if (exclusiveDrop.mode === 'compensation' && exclusiveDrop.boostMin) {
      const baseTime = Math.max(getServerTimestamp(), state.adBoosts?.untilTimestamp || 0);
      setAdRevenueBoost(baseTime + exclusiveDrop.boostMin * 60 * 1000);
    }
    const bonusCash = (cfg.cashBonus || 0) * mult;
    if (bonusCash > 0) adjustMoney(bonusCash, 'bonus', { reason: 'login_streak_excl_bonus', day });
    totalCash = bonusCash + (exclusiveDrop.cashCompensation || 0);
    const mName = exclusiveDrop.model ? L(exclusiveDrop.model.ru, exclusiveDrop.model.en) : L('Эксклюзив', 'Exclusive');
    feedbackSub = exclusiveDrop.mode === 'compensation'
      ? L(`Все эксклюзивы ★3 → +${formatRubles(totalCash)} + 2× (15м)!`, `All Exclusives ★3 → +${formatRubles(totalCash)} + 2× (15m)!`)
      : exclusiveDrop.mode === 'star_up'
        ? L(`${mName} улучшен до ★${exclusiveDrop.stars}!`, `${mName} upgraded to ★${exclusiveDrop.stars}!`)
        : L(`★ ${mName} добавлен в автопарк!`, `★ ${mName} joined your Fleet!`);
  } else if (cfg.type === 'car' || cfg.type === 'car_plus_cash') {
    const fallback = (cfg.cashFallback || 5400) * mult;
    const grantRes = grantFreeCarByModelKey(cfg.carKey, { fallbackCash: fallback });
    const bonusCash = (cfg.cashBonus || 0) * mult;
    if (bonusCash > 0) adjustMoney(bonusCash, 'bonus', { reason: 'login_streak_car_bonus', day });
    totalCash = bonusCash + (grantRes.asCash ? grantRes.grantedCash : 0);
    feedbackSub = grantRes.car
      ? L(
          `${grantRes.car.nameRu || grantRes.car.nameEn} добавлен в парк!${bonusCash > 0 ? ` + ${formatRubles(bonusCash)}` : ''}`,
          `${grantRes.car.nameEn} added to Fleet!${bonusCash > 0 ? ` + ${formatRubles(bonusCash)}` : ''}`
        )
      : L(
          `Гараж полон → компенсация ${formatRubles(totalCash)}!`,
          `Bay full → ${formatRubles(totalCash)} Cash Equivalent!`
        );
  }

  if (exclusiveDrop?.ok) {
    // Suppress old fanfare when exclusive reveal plays its own exclusive_drop synth
    notifyHappyTime();
    emitEvent('exclusive_drop_reveal', exclusiveDrop);
  } else {
    playSfx('coin_shower');
    notifyHappyTime();
    emitEvent('juice_celebrate', { kind: 'daily_reward', day, amount: totalCash });
  }
  emitEvent('daily_reward_changed', getDailyRewardsStatus());
  pushFloatingFeedback({
    text: `${cfg.icon || '🎁'} ${L(cfg.titleRu || cfg.title, cfg.title)}!`,
    subtext: feedbackSub,
    color: exclusiveDrop ? '#e879f9' : '#fbbf24'
  });

  checkAllAchievements();
  saveGame({ flushCloud: true });
  return { ok: true, day, cfg, amount: totalCash, doubledByAd, progressMult: liveMult, exclusiveDrop };
}

export function claimLoginStreakReward() {
  return claimDailyLoginReward({ doubledByAd: false });
}

// --- 8-SLICE LUCKY SPIN WHEEL ---

export function getLuckySpinStatus(nowTs = getServerTimestamp()) {
  const state = getState();
  const ls = state.luckySpin || { nextFreeAtMs: 0, totalSpins: 0 };
  const forceExcl = Boolean(CONFIG.DEV_CHEATS?.ENABLED && state.runtime?.forceExclusiveDrop);
  const totalSpins = Number(ls.totalSpins) || 0;
  const nextFreeAtMs = Number(ls.nextFreeAtMs) || 0;
  const canFreeSpin = forceExcl || totalSpins === 0 || nowTs >= nextFreeAtMs;
  const cooldownSec = canFreeSpin ? 0 : Math.ceil((nextFreeAtMs - nowTs) / 1000);
  const progMult = getDevelopmentProgressMultiplier();
  const slices = (CONFIG.LUCKY_SPIN?.SLICES || []).map((slice) => {
    if (slice.type !== 'cash') return slice;
    const cashAmount = getLuckySpinSliceCash(slice, progMult);
    return {
      ...slice,
      cashAmount,
      displayLabel: `+${formatCompactUsd(cashAmount)}`
    };
  });
  const pityLimit = CONFIG.LUCKY_SPIN?.EXCLUSIVE_PITY_LIMIT || 25;
  const exclusivePity = Math.max(0, Number(state.exclusivePity) || 0);
  return {
    slices,
    canFreeSpin,
    cooldownSec,
    totalSpins,
    exclusivePity,
    pityLimit,
    exclusiveChancePct: CONFIG.LUCKY_SPIN?.EXCLUSIVE_CHANCE_PCT || 3,
    jackpotChancePct: CONFIG.LUCKY_SPIN?.JACKPOT_CHANCE_PCT || 4,
    progressMult: progMult,
    lastSliceId: ls.lastSliceId || null
  };
}

function pickLuckySliceIndex(slices) {
  const total = slices.reduce((acc, s) => acc + (Number(s.weight) || 10), 0);
  let roll = Math.random() * total;
  for (let i = 0; i < slices.length; i += 1) {
    roll -= Number(slices[i].weight) || 10;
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
    const adRes = await showRewardedVideoAd('lucky_spin');
    if (!adRes.rewarded) return { ok: false, reason: adRes.reason || L('Реклама пропущена', 'Ad skipped') };
  } else {
    if (!status.canFreeSpin) {
      return { ok: false, reason: L(`Бесплатно через ${status.cooldownSec} с`, `Next free spin in ${status.cooldownSec}s`) };
    }
    state.luckySpin.nextFreeAtMs = now + (CONFIG.LUCKY_SPIN?.COOLDOWN_MS || 300000);
  }

  const pityLimit = CONFIG.LUCKY_SPIN?.EXCLUSIVE_PITY_LIMIT || 25;
  const currentPity = Math.max(0, Number(state.exclusivePity) || 0);
  const exclIdx = slices.findIndex((s) => s.type === 'exclusive');
  const isCheatExcl = Boolean(CONFIG.DEV_CHEATS?.ENABLED && state.runtime?.forceExclusiveDrop);
  const isPityHit = exclIdx >= 0 && (isCheatExcl || currentPity + 1 >= pityLimit);
  const sliceIndex = isPityHit ? exclIdx : pickLuckySliceIndex(slices);
  const slice = slices[sliceIndex];
  const prevTotalSpins = Number(state.luckySpin?.totalSpins) || 0;
  state.luckySpin.totalSpins = prevTotalSpins + 1;
  state.luckySpin.lastSliceId = slice.id;

  let prizeText = L(slice.labelRu || slice.label, slice.labelEn || slice.label);
  let cashWon = 0;
  let exclusiveDrop = null;

  if (slice.type === 'exclusive') {
    state.exclusivePity = 0;
    const compBase = scaleProgressionCash((CONFIG.INITIAL?.MONEY || 0) >= 5000 ? 600000 : 60000, getDevelopmentProgressMultiplier());
    const wheelOnlyCar = CONFIG.CARS.CATALOG.find((m) => m.wheelOnly);
    const pickWheelOnly = (!isPityHit || isCheatExcl) && wheelOnlyCar && !state.exclusiveCollection?.[wheelOnlyCar.key] && Math.random() < 0.35;
    exclusiveDrop = grantExclusiveDrop({
      source: 'lucky_spin',
      forcedModelKey: pickWheelOnly ? wheelOnlyCar.key : null,
      compensationCash: compBase
    });
    if (exclusiveDrop.mode === 'compensation' && exclusiveDrop.boostMin) {
      const baseTime = Math.max(now, state.adBoosts?.untilTimestamp || 0);
      setAdRevenueBoost(baseTime + exclusiveDrop.boostMin * 60 * 1000);
    }
    cashWon = exclusiveDrop.cashCompensation || 0;
    const mName = exclusiveDrop.model ? L(exclusiveDrop.model.ru, exclusiveDrop.model.en) : L('Эксклюзив', 'Exclusive');
    prizeText = exclusiveDrop.mode === 'compensation'
      ? L(`+${formatRubles(cashWon)} + 2× (15м)!`, `+${formatRubles(cashWon)} + 2× (15m)!`)
      : exclusiveDrop.mode === 'star_up'
        ? L(`${mName} ★${exclusiveDrop.stars}!`, `${mName} ★${exclusiveDrop.stars}!`)
        : `★ ${mName}!`;
  } else {
    state.exclusivePity = currentPity + 1;
  }

  if (slice.type === 'cash') {
    cashWon = getLuckySpinSliceCash(slice, getDevelopmentProgressMultiplier());
    adjustMoney(cashWon, 'bonus', { reason: 'lucky_spin', sliceId: slice.id });
    prizeText = `+${formatRubles(cashWon)}!`;
  } else if (slice.type === 'boost') {
    const baseTime = Math.max(now, state.adBoosts?.untilTimestamp || 0);
    setAdRevenueBoost(baseTime + (slice.boostMin || 5) * 60 * 1000);
    prizeText = L(`⚡ 2× доход (${slice.boostMin || 5} мин)!`, `⚡ 2× Revenue (${slice.boostMin || 5} min)!`);
  } else if (slice.type === 'tune') {
    const res = tuneAllFleetInstant();
    prizeText = L(`🛠️ ${res.tunedCount || state.cars.length} авто улучшены на 100%!`, `🛠️ ${res.tunedCount || state.cars.length} Cars Tuned 100%!`);
  } else if (slice.type === 'wave') {
    state.greenWaveUntilMs = Date.now() + (slice.durationMs || 45000);
    prizeText = L('🟢 Зелёная волна (+45% к скорости)!', '🟢 Green Wave (+45% Speed)!');
    emitEvent('green_wave_changed', { untilMs: state.greenWaveUntilMs });
  } else if (slice.type === 'upgrade') {
    state.freeUpgradeTokens = (state.freeUpgradeTokens || 0) + 1;
    prizeText = L('🏗️ +1 бесплатный жетон улучшения!', '🏗️ +1 Free Upgrade Token!');
    emitEvent('zones_changed', { freeUpgradeTokens: state.freeUpgradeTokens });
  }

  const triggerCelebration = () => {
    notifyHappyTime();
    if (exclusiveDrop?.ok) {
      emitEvent('exclusive_drop_reveal', exclusiveDrop);
    } else {
      playSfx(slice.type === 'cash' || slice.isJackpot ? 'coin_shower' : 'quest_done');
      emitEvent('juice_celebrate', { kind: 'lucky_spin', sliceId: slice.id, amount: cashWon, jackpot: Boolean(slice.isJackpot) });
    }
    emitEvent('lucky_spin_result', { sliceIndex, slice, prizeText, cashWon, exclusiveDrop });
    pushFloatingFeedback({
      text: `${slice.icon} ${L(slice.labelRu || slice.label, slice.labelEn || slice.label)}`,
      subtext: prizeText,
      color: exclusiveDrop ? '#e879f9' : (slice.color || '#fbbf24')
    });
  };

  if (!deferCelebration) {
    triggerCelebration();
  }

  saveGame({ flushCloud: false });

  return { ok: true, sliceIndex, slice, prizeText, cashWon, exclusiveDrop, isPityHit, celebrate: triggerCelebration };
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
  if (trips >= 15 && state.parkRating >= 4.7) tryGrantAchievement('vip_unlocked');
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
  const res = await showRewardedVideoAd('cash_grant');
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
  const amount = CONFIG.PROGRESSION.REWARDED_AD.EMERGENCY_ZERO_MONEY_REWARD || 1200;
  const res = await showRewardedVideoAd('zero_money_bailout');
  if (!res.rewarded) return { ok: false, reason: res.reason };

  dismissZeroMoneyOffer();
  adjustMoney(amount, 'bonus', { reason: 'zero_money_emergency_ad' });
  playSfx('coin');
  notifyHappyTime();
  emitEvent('juice_celebrate', { kind: 'bailout', amount });
  pushFloatingFeedback({
    text: `+${formatRubles(amount)}`,
    subtext: L('Экстренная помощь спонсора', 'Emergency sponsor bailout'),
    color: '#4ade80'
  });
  saveGame({ flushCloud: false });
  return { ok: true, amount };
}

export async function activateRewardedRevenueBoost() {
  const res = await showRewardedVideoAd('revenue_boost');
  if (!res.rewarded) return { ok: false, reason: res.reason };

  const now = getServerTimestamp();
  const baseTime = Math.max(now, getState().adBoosts.untilTimestamp || 0);
  setAdRevenueBoost(baseTime + CONFIG.PROGRESSION.REWARDED_AD.REVENUE_BOOST_DURATION_MS);

  playSfx('fanfare');
  notifyHappyTime();
  emitEvent('juice_celebrate', { kind: 'boost' });
  pushFloatingFeedback({
    text: L('2× доход на 5 минут!', '2× Revenue for 5 min!'),
    color: '#fbbf24'
  });
  saveGame({ flushCloud: false });
  return { ok: true };
}

export async function activateRewardedSupplyDrop() {
  const res = await showRewardedVideoAd('supply_drop');
  if (!res.rewarded) return { ok: false, reason: res.reason };

  fillAllWarehouseToMax({ ratio: CONFIG.PROGRESSION.REWARDED_AD.EMERGENCY_SUPPLY_RATIO });
  playSfx('service_done');
  pushFloatingFeedback({
    text: L('Склад пополнен на 100%!', 'Warehouse restocked 100%!'),
    color: '#4ade80'
  });
  saveGame({ flushCloud: false });
  return { ok: true };
}

export async function activateRewardedInstantRepair(carId = null) {
  const candidate = carId ? getState().cars.find((c) => c.id === carId) : findBestCarForInstantAdRepair();
  if (!candidate) return { ok: false, reason: L('Все свободные авто исправны', 'All idle cars are healthy') };

  const res = await showRewardedVideoAd('instant_repair');
  if (!res.rewarded) return { ok: false, reason: res.reason };

  const repaired = applyInstantAdRepair(candidate.id);
  saveGame({ flushCloud: false });
  return { ok: Boolean(repaired) };
}

export function getCyberCabDaysLeft() {
  const st = getState();
  const raw = Math.max(1, Number(st.loginStreak) || 1);
  const cycleDay = ((raw - 1) % 7) + 1;
  const canClaimToday = Boolean(st.pendingLoginReward);
  return Math.max(0, 7 - (canClaimToday ? cycleDay - 1 : cycleDay));
}
export const getExclusiveDaysLeft = getCyberCabDaysLeft;

function ensureSessionTasksRuntime(st) {
  if (!st.runtime) st.runtime = {};
  if (!st.runtime.sessionTasks || typeof st.runtime.sessionTasks !== 'object') {
    st.runtime.sessionTasks = { trips: 0, events: 0, cleanRides: 0, greenWave: false, claimed: false };
  }
  return st.runtime.sessionTasks;
}

const SESSION_METRIC_ALIAS = Object.freeze({
  session_trips: 'trips',
  session_events: 'events',
  session_clean_rides: 'cleanRides'
});

export function getSessionTasksStatus() {
  const st = getState();
  const rt = ensureSessionTasksRuntime(st);
  const defs = CONFIG.PROGRESSION?.SESSION_TASKS || [
    { id: 'st_rides5', target: 5, metric: 'trips', ru: 'Серия заказов ×5', en: 'Complete 5 trips' },
    { id: 'st_wave', target: 1, metric: 'events', ru: 'Поймать событие', en: 'Catch a street event' },
    { id: 'st_clean3', target: 3, metric: 'cleanRides', ru: '3 чистые поездки', en: '3 clean rides' }
  ];
  const tasks = defs.map((d) => {
    const key = SESSION_METRIC_ALIAS[d.metric] || d.metric;
    const raw = key === 'greenWave' || key === 'events'
      ? (Number(rt.events) || 0) + (rt.greenWave && !(rt.events > 0) ? 1 : 0)
      : (Number(rt[key]) || 0);
    const current = Math.min(d.target || 1, raw);
    return {
      id: d.id,
      title: L(d.ru, d.en),
      current,
      target: d.target || 1,
      done: current >= (d.target || 1)
    };
  });
  const doneCount = tasks.filter((t) => t.done).length;
  return {
    tasks,
    doneCount,
    totalCount: tasks.length,
    allDone: doneCount >= tasks.length,
    claimed: Boolean(rt.claimed)
  };
}

export function claimSessionTasksReward() {
  const status = getSessionTasksStatus();
  if (!status.allDone || status.claimed) {
    return { ok: false, reason: L('Выполните все 3 задачи смены', 'Complete all 3 shift tasks') };
  }
  const st = getState();
  ensureSessionTasksRuntime(st).claimed = true;
  const now = getServerTimestamp();
  const baseTime = Math.max(now, st.adBoosts?.untilTimestamp || 0);
  setAdRevenueBoost(baseTime + 120000);
  if (st.luckySpin) st.luckySpin.nextFreeAtMs = 0;
  playSfx('shift_bonus');
  notifyHappyTime();
  emitEvent('juice_celebrate', { kind: 'session_tasks', count: 36 });
  pushFloatingFeedback({
    text: L('⚡ Смена 3/3! 2× доход (2 мин) + спин!', '⚡ Shift 3/3! 2× Income (2m) + Free Spin!'),
    color: '#fbbf24'
  });
  emitEvent('session_tasks_changed', getSessionTasksStatus());
  saveGame({ flushCloud: false });
  return { ok: true };
}

export async function claimOfflineEarnings({ doubledByAd = false } = {}) {
  const st = getState();
  const offer = st.runtime?.pendingOfflineOffer;
  if (!offer || !(offer.amount > 0)) return { ok: false };
  if (doubledByAd) {
    const adRes = await showRewardedVideoAd('offline_earnings_2x');
    if (!adRes.rewarded) return { ok: false, reason: adRes.reason };
  }
  const payout = Math.round(offer.amount * (doubledByAd ? 2 : 1));
  st.runtime.pendingOfflineOffer = null;
  adjustMoney(payout, 'bonus', { reason: 'offline_earnings', doubledByAd });
  playSfx('cash');
  notifyHappyTime();
  emitEvent('juice_celebrate', { kind: 'offline', count: 38 });
  emitEvent('offline_offer_changed', null);
  pushFloatingFeedback({
    text: `+${formatRubles(payout)}`,
    subtext: doubledByAd ? L('Офлайн-доход ×2!', 'Offline Earnings ×2!') : L('Офлайн-доход получен!', 'Offline Earnings collected!'),
    color: '#4ade80'
  });
  saveGame({ flushCloud: false });
  return { ok: true, amount: payout };
}

export async function activateShortfallCashAd(neededAmount) {
  const st = getState();
  const now = Date.now();
  const cooldownMs = 60000;
  if ((st.runtime?.lastShortfallAdAtMs || 0) > 0 && now - st.runtime.lastShortfallAdAtMs < cooldownMs) {
    const waitSec = Math.ceil((cooldownMs - (now - st.runtime.lastShortfallAdAtMs)) / 1000);
    return { ok: false, reason: L(`Доступно через ${waitSec}с`, `Available in ${waitSec}s`) };
  }
  const grant = Math.max(50, Math.round(Number(neededAmount) || 0));
  const res = await showRewardedVideoAd('shortfall_cash');
  if (!res.rewarded) return { ok: false, reason: res.reason };
  st.runtime.lastShortfallAdAtMs = Date.now();
  adjustMoney(grant, 'bonus', { reason: 'shortfall_cash_ad' });
  playSfx('cash');
  notifyHappyTime();
  emitEvent('juice_celebrate', { kind: 'confetti', count: 24 });
  pushFloatingFeedback({
    text: `+${formatRubles(grant)}`,
    subtext: L('Помощь на покупку!', 'Purchase boost claimed!'),
    color: '#4ade80'
  });
  saveGame({ flushCloud: false });
  return { ok: true, amount: grant };
}

export async function activateAdSpeedupConstruction(zoneId = null) {
  const res = await showRewardedVideoAd('speedup_build');
  if (!res.rewarded) return { ok: false, reason: res.reason };
  const result = applyAdSpeedupToConstructions(zoneId);
  playSfx('fanfare');
  notifyHappyTime();
  emitEvent('juice_celebrate', { kind: 'confetti', count: 28 });
  saveGame({ flushCloud: false });
  return { ok: true, ...result };
}

export async function activateTuneAllFleetAd() {
  const st = getState();
  const now = Date.now();
  const cooldownMs = 90000;
  if ((st.runtime?.lastTuneAllAdAtMs || 0) > 0 && now - st.runtime.lastTuneAllAdAtMs < cooldownMs) {
    const waitSec = Math.ceil((cooldownMs - (now - st.runtime.lastTuneAllAdAtMs)) / 1000);
    return { ok: false, reason: L(`Доступно через ${waitSec}с`, `Available in ${waitSec}s`) };
  }
  const res = await showRewardedVideoAd('tune_all_fleet');
  if (!res.rewarded) return { ok: false, reason: res.reason };
  st.runtime.lastTuneAllAdAtMs = Date.now();
  const count = tuneAllFleetInstant();
  playSfx('service_done');
  notifyHappyTime();
  emitEvent('juice_celebrate', { kind: 'confetti', count: 32 });
  pushFloatingFeedback({
    text: L(`🛠️ ${count} авто обслужены на 100%!`, `🛠️ ${count} Cars Tuned 100%!`),
    color: '#4ade80'
  });
  saveGame({ flushCloud: false });
  return { ok: true, count };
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
    if (prod.consumable) {
      await consumeYandexPurchase(getPlatformDriver() === 'yandex' ? (res.purchaseToken || '') : productId);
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
      reason: L(`Нужна оценка парка ${formatRubles(status.minValuation)}`, `Need ${formatRubles(status.minValuation)} valuation`)
    };
  }

  addPrestigePoints(status.pointsToGain);
  resetStateForNewGame({ preserveMeta: true });
  playSfx('prestige');
  notifyHappyTime();
  pushFloatingFeedback({
    text: `🌟 ${L('Престиж', 'Prestige')} +${status.pointsToGain}!`,
    color: '#c084fc'
  });

  await saveGame({ flushCloud: true });
  tryShowInterstitialAd({ trigger: 'city_unlock' });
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

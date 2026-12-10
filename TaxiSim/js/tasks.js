// js/tasks.js
// Сквозная цепочка квестов (левый верхний угол HUD), 14 достижений, серия входов, видео-бонусы, покупки за Яны и Престиж

import { CONFIG } from './config.js';
import {
  getState,
  unlockAchievement,
  setLoginStreakState,
  addPrestigePoints,
  setAdRevenueBoost,
  resetStateForNewGame,
  adjustMoney,
  pushFloatingFeedback,
  dismissZeroMoneyOffer,
  forEachUnlockedPark,
  emitEvent,
  subscribe
} from './state.js';
import { L, formatNumber } from './i18n.js';
import { calculateParkValuation, formatRubles } from './economy.js';
import { getZoneLevel, getBaseStaffHiredCount, getDistinctStaffRolesHiredCount, getStaffLevel, getOwnedLandSectorsCount, getBuiltBuildingsCount } from './buildings.js';
import { fillAllWarehouseToMax } from './warehouse.js';
import { getMarketingBonuses, getNetworkSummary } from './tycoon.js';
import { isElectricCar, findBestCarForInstantAdRepair, applyInstantAdRepair } from './cars.js';
import {
  showRewardedVideoAd,
  tryShowInterstitialAd,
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

// --- 7-ДНЕВНАЯ СЕРИЯ ВХОДОВ ---

export function claimLoginStreakReward() {
  const state = getState();
  const pending = state.pendingLoginReward;
  if (!pending) return { ok: false, reason: L('Уже получено сегодня', 'Already claimed today') };

  const amount = pending.amount || CONFIG.PROGRESSION.LOGIN_REWARDS_7_DAYS[0];
  setLoginStreakState(state.loginStreak, state.lastLoginDate, null);
  adjustMoney(amount, 'bonus', { reason: 'login_streak', streak: state.loginStreak });
  playSfx('achievement');
  pushFloatingFeedback({
    text: `🎁 +${formatRubles(amount)}`,
    subtext: L(`День входа #${state.loginStreak}`, `Login day #${state.loginStreak}`),
    color: '#fbbf24'
  });
  checkAllAchievements();
  saveGame({ flushCloud: true });
  return { ok: true, amount };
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

export function grantEntitlementFromProduct(productId, { grantCashAndConsumables = true } = {}) {
  const state = getState();
  const prod = CONFIG.IAP_PRODUCTS.find((p) => p.id === productId);
  if (!prod) return false;

  if (productId === 'no_ads') {
    if (state.purchases.noAds) return false;
    state.purchases.noAds = true;
  } else if (productId === 'starter_pack') {
    if (state.purchases.starterPack) return false;
    state.purchases.starterPack = true;
  } else if (productId === 'vip_magnate') {
    if (state.purchases.vipMagnate) return false;
    state.purchases.vipMagnate = true;
  }

  if (grantCashAndConsumables) {
    if (prod.bonusCash) {
      adjustMoney(prod.bonusCash, 'bonus', { iap: productId });
    }
    if (prod.fillWarehouse) {
      fillAllWarehouseToMax({ ratio: 1.0 });
    }
    if (prod.boostMin) {
      const now = getServerTimestamp();
      const base = Math.max(now, state.adBoosts.untilTimestamp || 0);
      setAdRevenueBoost(base + prod.boostMin * 60000);
    }
  }

  emitEvent('purchases_changed', state.purchases);
  return true;
}

export async function buyIapProduct(productId) {
  const prod = CONFIG.IAP_PRODUCTS.find((p) => p.id === productId);
  if (!prod) return { ok: false, reason: L('Товар не найден', 'Product not found') };

  const state = getState();
  if (!prod.consumable) {
    if (
      (productId === 'no_ads' && state.purchases.noAds) ||
      (productId === 'starter_pack' && state.purchases.starterPack) ||
      (productId === 'vip_magnate' && state.purchases.vipMagnate)
    ) {
      return { ok: false, reason: L('Этот пакет уже активирован навсегда', 'Already owned permanently') };
    }
  }

  const res = await purchaseYandexProduct(productId, false);
  if (!res.ok) return res;

  grantEntitlementFromProduct(productId, { grantCashAndConsumables: true });
  playSfx('achievement');
  pushFloatingFeedback({
    text: `${prod.icon} ${L(prod.ru, prod.en)}`,
    subtext: L('Покупка успешно зачислена!', 'Purchase activated!'),
    color: '#fbbf24'
  });
  await saveGame({ flushCloud: true });
  if (prod.consumable && res.purchaseToken) {
    await consumeYandexPurchase(res.purchaseToken);
  }
  return { ok: true };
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

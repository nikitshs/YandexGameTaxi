// js/economy.js
// Экономические расчёты: множители выручки, стоимость автопарка, суточный upkeep и P&L отчётность

import { CONFIG } from './config.js';
import {
  getState,
  adjustMoney,
  archiveAndResetDailyStats,
  setUnpaidUpkeepState,
  applyDirectRatingPenalty,
  pushFloatingFeedback,
  subscribe
} from './state.js';

export function formatRubles(amount) {
  const num = Math.round(Number(amount) || 0);
  const sign = num < 0 ? '−' : '';
  const formatted = Math.abs(num)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${formatted} ₽`;
}

export function isAdRevenueBoostActive(nowTimestamp = Date.now()) {
  const state = getState();
  return state.adBoosts.untilTimestamp > nowTimestamp;
}

export function getAdBoostRemainingSec(nowTimestamp = Date.now()) {
  const state = getState();
  const remMs = state.adBoosts.untilTimestamp - nowTimestamp;
  return remMs > 0 ? Math.ceil(remMs / 1000) : 0;
}

export function getPrestigeRevenueMultiplier() {
  const state = getState();
  return 1 + state.prestigePoints * CONFIG.PROGRESSION.PRESTIGE.REVENUE_BONUS_PER_POINT;
}

export function getTotalRevenueMultiplier(nowTimestamp = Date.now()) {
  const prestigeMult = getPrestigeRevenueMultiplier();
  const adMult = isAdRevenueBoostActive(nowTimestamp)
    ? CONFIG.PROGRESSION.REWARDED_AD.REVENUE_MULTIPLIER
    : 1.0;
  return Math.round(prestigeMult * adMult * 100) / 100;
}

export function calculateCarValuation(car) {
  if (!car) return 0;
  const conditionFactor = 0.35 + 0.65 * (car.condition / 100);
  const brokenFactor = car.isBroken ? 0.65 : 1.0;
  const baseVal = car.purchasePrice * CONFIG.CARS.DEPRECIATION_FACTOR_FOR_VALUATION;
  return Math.round(baseVal * conditionFactor * brokenFactor);
}

export function calculateBuildingsValuation(buildings = getState().buildings) {
  let total = 0;
  for (const b of buildings) {
    if (!b) continue;
    total += Math.round((b.investedCost || 0) * CONFIG.ECONOMY.BUILDING_RESALE_VALUATION_FACTOR);
  }
  return total;
}

export function calculateParkValuation() {
  const state = getState();
  let carsSum = 0;
  for (const car of state.cars) {
    carsSum += calculateCarValuation(car);
  }
  const buildingsSum = calculateBuildingsValuation(state.buildings);
  return Math.max(0, Math.round(state.money + carsSum + buildingsSum));
}

export function calculateDailyUpkeepTotal() {
  const state = getState();
  let sum = 0;
  for (const car of state.cars) {
    sum += car.dailyUpkeep || 0;
  }
  return sum;
}

export function canAfford(cost) {
  return getState().money >= Math.round(cost);
}

export function getDailyPnLSummary(stats = getState().dailyStats) {
  const totalIncome = stats.revenue + stats.bonuses;
  const operatingExpenses =
    stats.fuel +
    stats.wash +
    stats.salaries +
    stats.repairs +
    stats.upkeep;
  const capexExpenses = stats.construction + stats.carPurchases;
  const totalExpenses = operatingExpenses + capexExpenses;
  const operatingProfit = totalIncome - operatingExpenses;
  const netCashflow = totalIncome - totalExpenses;

  return {
    day: stats.day,
    revenue: stats.revenue,
    bonuses: stats.bonuses,
    totalIncome,
    fuel: stats.fuel,
    wash: stats.wash,
    salaries: stats.salaries,
    repairs: stats.repairs,
    upkeep: stats.upkeep,
    construction: stats.construction,
    carPurchases: stats.carPurchases,
    operatingExpenses,
    capexExpenses,
    totalExpenses,
    operatingProfit,
    netCashflow,
    ordersCompleted: stats.ordersCompleted,
    ordersBroken: stats.ordersBroken,
    hourlyNet: stats.hourlyNet
  };
}

export function processMidnightUpkeepAndRollover(newDay) {
  const state = getState();
  const totalUpkeep = calculateDailyUpkeepTotal();

  if (totalUpkeep > 0) {
    if (state.money >= totalUpkeep) {
      adjustMoney(-totalUpkeep, 'upkeep', { day: newDay - 1 });
      setUnpaidUpkeepState(0, false);
    } else {
      if (state.money > 0) {
        adjustMoney(-state.money, 'upkeep', { partial: true, day: newDay - 1 });
      }
      const nextUnpaidDays = state.unpaidUpkeepDays + 1;
      setUnpaidUpkeepState(nextUnpaidDays, true);
      applyDirectRatingPenalty(CONFIG.ECONOMY.UNPAID_UPKEEP_RATING_PENALTY);
      pushFloatingFeedback({
        text: `Просрочка содержания! −${CONFIG.ECONOMY.UNPAID_UPKEEP_RATING_PENALTY}★`,
        subtext: 'Машины простаивают без средств',
        color: '#ef5350'
      });
    }
  } else {
    setUnpaidUpkeepState(0, false);
  }

  archiveAndResetDailyStats(newDay);
}

export function initEconomy() {
  subscribe('midnight_passed', ({ newDay }) => {
    processMidnightUpkeepAndRollover(newDay);
  });
}

// js/economy.js
// Экономические расчёты v2: множители дохода, полная капитализация сети и базы, полуночный расчёт и P&L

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
import { L, formatNumber } from './i18n.js';
import { calculateCarValuation } from './cars.js';
import { calculateZonesValuation } from './buildings.js';
import { calculateWarehouseValuation } from './warehouse.js';
import { getNetworkSummary, hasResearch, processMidnightBankRollover } from './tycoon.js';

export function formatRubles(amount) {
  const num = Math.round(Number(amount) || 0);
  const sign = num < 0 ? '−' : '';
  return `${sign}${formatNumber(Math.abs(num))} ₽`;
}

export function isAdRevenueBoostActive(nowTimestamp = Date.now()) {
  return getState().adBoosts.untilTimestamp > nowTimestamp;
}

export function getAdBoostRemainingSec(nowTimestamp = Date.now()) {
  const remMs = getState().adBoosts.untilTimestamp - nowTimestamp;
  return remMs > 0 ? Math.ceil(remMs / 1000) : 0;
}

export function getPrestigeRevenueMultiplier() {
  return 1 + getState().prestigePoints * CONFIG.PROGRESSION.PRESTIGE.REVENUE_BONUS_PER_POINT;
}

export function getTotalRevenueMultiplier(nowTimestamp = Date.now()) {
  const state = getState();
  const prestigeMult = getPrestigeRevenueMultiplier();
  const netMult = 1 + getNetworkSummary().revenueBonus;
  const vipIapMult = state.purchases?.vipMagnate ? 1.25 : 1.0;
  const contractMult = hasResearch('vip_contracts') ? 1.15 : 1.0;
  const adMult = isAdRevenueBoostActive(nowTimestamp) ? CONFIG.PROGRESSION.REWARDED_AD.REVENUE_MULTIPLIER : 1.0;
  return Math.round(prestigeMult * netMult * vipIapMult * contractMult * adMult * 100) / 100;
}

export function calculateParkValuation() {
  const state = getState();
  let carsSum = 0;
  for (const c of state.cars) carsSum += calculateCarValuation(c);

  const zonesSum = calculateZonesValuation();
  const stockSum = calculateWarehouseValuation();
  const netSum = Math.round(getNetworkSummary().totalInvested * 0.85);
  const deposit = state.bank.depositBalance || 0;
  const debt = state.bank.activeLoans.reduce((s, l) => s + (l.remainingAmount || 0), 0);

  return Math.max(0, Math.round(state.money + carsSum + zonesSum + stockSum + netSum + deposit - debt));
}

export function calculateDailyUpkeepTotal() {
  return getState().cars.reduce((s, c) => s + (c.dailyUpkeep || 0), 0);
}

export function getDailyPnLSummary(stats = getState().dailyStats) {
  const totalIncome = stats.revenue + (stats.branchIncome || 0) + stats.bonuses;
  const operatingExpenses =
    stats.fuel +
    (stats.supplies || 0) +
    stats.wash +
    stats.salaries +
    stats.repairs +
    stats.upkeep +
    (stats.loanPayments || 0);
  const capexExpenses = stats.construction + stats.carPurchases;
  const totalExpenses = operatingExpenses + capexExpenses;

  return {
    day: stats.day,
    revenue: stats.revenue,
    branchIncome: stats.branchIncome || 0,
    bonuses: stats.bonuses,
    totalIncome,
    fuel: stats.fuel,
    supplies: stats.supplies || 0,
    wash: stats.wash,
    salaries: stats.salaries,
    repairs: stats.repairs,
    upkeep: stats.upkeep,
    loanPayments: stats.loanPayments || 0,
    construction: stats.construction,
    carPurchases: stats.carPurchases,
    operatingExpenses,
    capexExpenses,
    totalExpenses,
    operatingProfit: totalIncome - operatingExpenses,
    netCashflow: totalIncome - totalExpenses,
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
      if (state.money > 0) adjustMoney(-state.money, 'upkeep', { partial: true });
      setUnpaidUpkeepState(state.unpaidUpkeepDays + 1, true);
      applyDirectRatingPenalty(CONFIG.ECONOMY.UNPAID_UPKEEP_RATING_PENALTY);
      pushFloatingFeedback({
        text: L('⚠️ Долг по содержанию автопарка!', '⚠️ Unpaid daily fleet upkeep!'),
        color: '#ef4444'
      });
    }
  } else {
    setUnpaidUpkeepState(0, false);
  }

  processMidnightBankRollover();
  archiveAndResetDailyStats(newDay);
}

export function initEconomy() {
  subscribe('midnight_passed', ({ newDay }) => {
    processMidnightUpkeepAndRollover(newDay);
  });
}

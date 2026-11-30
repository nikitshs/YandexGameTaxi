// js/economy.js
// Экономические расчёты v3: раздельный учёт всех доходов и расходов (ЗП водителей, ЗП базы,
// топливо, расходники, штрафы, пени, земля, стройка), отчёт в 00:00 с паузой и мировой экономикой

import { CONFIG } from './config.js';
import {
  getState,
  adjustMoney,
  archiveAndResetDailyStats,
  setUnpaidUpkeepState,
  applyDirectRatingPenalty,
  setPauseReason,
  setDaySummaryReport,
  pushFloatingFeedback,
  subscribe
} from './state.js';
import { L, formatNumber } from './i18n.js';
import { calculateCarValuation, countCarsWithWrongSeasonTires, getRequiredTireTypeForSeason } from './cars.js';
import { calculateZonesValuation, getParkHqBonuses } from './buildings.js';
import { calculateWarehouseValuation } from './warehouse.js';
import { getNetworkSummary, hasResearch, processMidnightBankRollover } from './tycoon.js';
import { processMidnightFinePenalties } from './fines.js';
import { rollMidnightMarketHeadline } from './market.js';
import { getCurrentSeasonConfig } from './time.js';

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

  return Math.max(0, Math.round(state.money + carsSum + zonesSum + stockSum + netSum + deposit));
}

export function calculateDailyUpkeepTotal() {
  const hq = getParkHqBonuses();
  const base = getState().cars.reduce((s, c) => s + (c.dailyUpkeep || 0), 0);
  return Math.round(base * (1 - (hq.upkeepDiscount || 0)));
}

export function getDailyPnLSummary(stats = getState().dailyStats) {
  const tips = stats.tips || 0;
  const roadsideIncome = stats.roadsideIncome || 0;
  const branchIncome = stats.branchIncome || 0;
  const fines = stats.fines || 0;
  const finePenalties = stats.finePenalties || 0;
  const driverSalaries = stats.driverSalaries || 0;
  const staffSalaries = stats.staffSalaries || 0;
  const salaries = driverSalaries + staffSalaries || stats.salaries || 0;
  const consumables = stats.consumables ?? (stats.supplies || 0) + (stats.wash || 0);
  const landPurchases = stats.landPurchases || 0;

  const totalIncome = stats.revenue + tips + roadsideIncome + branchIncome + stats.bonuses;
  const operatingExpenses =
    stats.fuel +
    consumables +
    salaries +
    stats.repairs +
    stats.upkeep +
    fines +
    finePenalties;
  const capexExpenses = stats.construction + landPurchases + stats.carPurchases;
  const totalExpenses = operatingExpenses + capexExpenses;

  return {
    day: stats.day,
    revenue: stats.revenue,
    tips,
    roadsideIncome,
    branchIncome,
    bonuses: stats.bonuses,
    totalIncome,
    fuel: stats.fuel,
    consumables,
    driverSalaries,
    staffSalaries,
    salaries,
    repairs: stats.repairs,
    upkeep: stats.upkeep,
    fines,
    finePenalties,
    construction: stats.construction,
    landPurchases,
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
        text: L('Долг по содержанию автопарка!', 'Unpaid daily fleet upkeep!'),
        color: '#ef4444'
      });
    }
  } else {
    setUnpaidUpkeepState(0, false);
  }

  const penaltySummary = processMidnightFinePenalties(newDay);
  processMidnightBankRollover();

  // Собираем финальный P&L завершённого дня до архивации
  const finishedPnL = getDailyPnLSummary(state.dailyStats);
  const prevHistory = state.statsHistory[state.statsHistory.length - 1];
  const prevProfit = prevHistory ? getDailyPnLSummary(prevHistory).operatingProfit : null;

  archiveAndResetDailyStats(newDay);

  // Обновляем мировую экономику и прогноз для нового дня
  const worldEconomy = rollMidnightMarketHeadline(newDay);
  const season = getCurrentSeasonConfig(state.gameTime.seasonIndex);
  const wrongTiresCount = countCarsWithWrongSeasonTires();
  const reqTire = getRequiredTireTypeForSeason(state.gameTime.seasonIndex);

  const report = {
    finishedDay: newDay - 1,
    newDay,
    pnl: finishedPnL,
    prevProfit,
    balanceAfter: state.money,
    parkRating: state.parkRating,
    valuation: calculateParkValuation(),
    penaltySummary,
    worldEconomy,
    season: {
      id: season.id,
      ru: season.ru,
      en: season.en,
      requiredTire: reqTire,
      wrongTiresCount,
      graceHours: Math.round((state.plotOps?.tireSeasonGraceHours || 0) * 10) / 10
    },
    roadsideClientsToday: state.plotOps?.roadsideClientsToday || 0
  };

  setPauseReason('dayReport', true);
  setDaySummaryReport(report);
}

export function initEconomy() {
  subscribe('midnight_passed', ({ newDay }) => {
    processMidnightUpkeepAndRollover(newDay);
  });
}

// js/economy.js
// Economic calculations: USD compact/exact formatting, fleet valuation, daily P&L, and non-blocking midnight summary toast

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
  forEachUnlockedPark,
  getCityPriceScale,
  subscribe,
  emitEvent
} from './state.js';
import { L, formatExactUsd, formatCompactUsd } from './i18n.js';
import { calculateCarValuation, countCarsWithWrongSeasonTires, getRequiredTireTypeForSeason } from './cars.js';
import { calculateZonesValuation, getParkHqBonuses } from './buildings.js';
import { calculateWarehouseValuation } from './warehouse.js';
import { getNetworkSummary, hasResearch, processMidnightBankRollover } from './tycoon.js';
import { processMidnightFinePenalties } from './fines.js';
import { rollMidnightMarketHeadline } from './market.js';
import { getCurrentSeasonConfig } from './time.js';

export function formatRubles(amount, { exact = false } = {}) {
  const num = Number(amount) || 0;
  if (exact || Math.abs(num) < 10000) {
    return formatExactUsd(num);
  }
  return formatCompactUsd(num);
}

export function isAdRevenueBoostActive(nowTimestamp = Date.now()) {
  return getState().adBoosts.untilTimestamp > nowTimestamp;
}

export function getAdBoostRemainingSec(nowTimestamp = Date.now()) {
  const remMs = getState().adBoosts.untilTimestamp - nowTimestamp;
  return remMs > 0 ? Math.ceil(remMs / 1000) : 0;
}

export function isGreenWaveActive(nowTimestamp = Date.now()) {
  return (getState().runtime?.greenWaveUntilMs || 0) > nowTimestamp;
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
  let zonesSum = 0;
  let stockSum = 0;

  forEachUnlockedPark(() => {
    for (const c of state.cars) carsSum += calculateCarValuation(c);
    zonesSum += calculateZonesValuation();
    stockSum += calculateWarehouseValuation();
  });

  const netSum = Math.round(getNetworkSummary().totalInvested * 0.85);
  const deposit = state.bank.depositBalance || 0;
  const loanDebt = state.bank?.autoLoan?.active ? Math.max(0, state.bank.autoLoan.remaining || 0) : 0;

  return Math.max(0, Math.round(state.money + carsSum + zonesSum + stockSum + netSum + deposit - loanDebt));
}

export function calculateDailyUpkeepTotal() {
  const state = getState();
  let total = 0;
  forEachUnlockedPark(() => {
    const hq = getParkHqBonuses();
    const scale = getCityPriceScale();
    const base = state.cars.reduce((s, c) => s + (c.dailyUpkeep || 0) * scale, 0);
    total += Math.round(base * (1 - (hq.upkeepDiscount || 0)));
  });
  return total;
}

export function getDailyPnLSummary(stats = getState().dailyStats) {
  const tips = stats.tips || 0;
  const roadsideIncome = stats.roadsideIncome || 0;
  const branchIncome = stats.branchIncome || 0;
  const fines = stats.fines || 0;
  const finePenalties = stats.finePenalties || 0;
  const loanRepayments = stats.loanRepayments || 0;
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
    finePenalties +
    loanRepayments;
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
    loanRepayments,
    operatingExpenses,
    construction: stats.construction,
    landPurchases,
    carPurchases: stats.carPurchases,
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
  const totalUpkeep = newDay <= 2 ? 0 : calculateDailyUpkeepTotal();

  if (totalUpkeep > 0) {
    if (state.money >= totalUpkeep) {
      adjustMoney(-totalUpkeep, 'upkeep', { day: newDay - 1 });
      setUnpaidUpkeepState(0, false);
    } else {
      if (state.money > 0) adjustMoney(-state.money, 'upkeep', { partial: true });
      setUnpaidUpkeepState(state.unpaidUpkeepDays + 1, true);
      applyDirectRatingPenalty(CONFIG.ECONOMY.UNPAID_UPKEEP_RATING_PENALTY);
      pushFloatingFeedback({
        text: L('Неоплачено содержание автопарка!', 'Unpaid daily fleet upkeep!'),
        color: '#ef4444',
        critical: true
      });
    }
  } else {
    setUnpaidUpkeepState(0, false);
  }

  let penaltySummary = {
    newPenaltiesAccrued: 0,
    bailiffCount: 0,
    bailiffCollected: 0,
    remainingFinesCount: 0,
    remainingFinesTotal: 0
  };
  let wrongTiresCount = 0;
  let roadsideClientsToday = 0;
  forEachUnlockedPark(() => {
    const pSum = processMidnightFinePenalties(newDay);
    penaltySummary.newPenaltiesAccrued += pSum.newPenaltiesAccrued || 0;
    penaltySummary.bailiffCount += pSum.bailiffCount || 0;
    penaltySummary.bailiffCollected += pSum.bailiffCollected || 0;
    penaltySummary.remainingFinesCount += pSum.remainingFinesCount || 0;
    penaltySummary.remainingFinesTotal += pSum.remainingFinesTotal || 0;
    wrongTiresCount += countCarsWithWrongSeasonTires();
    roadsideClientsToday += state.plotOps?.roadsideClientsToday || 0;
  });
  processMidnightBankRollover();

  const finishedPnL = getDailyPnLSummary(state.dailyStats);
  const prevHistory = state.statsHistory[state.statsHistory.length - 1];
  const prevProfit = prevHistory ? getDailyPnLSummary(prevHistory).operatingProfit : null;

  archiveAndResetDailyStats(newDay);

  const worldEconomy = rollMidnightMarketHeadline(newDay);
  const season = getCurrentSeasonConfig(state.gameTime.seasonIndex);
  const reqTire = getRequiredTireTypeForSeason(state.gameTime.seasonIndex);

  const unlockNotices = {
    2: L('День 2: открыты Водители, Подарки и Колесо Удачи!', 'Day 2: Drivers, Daily Rewards & Lucky Spin unlocked!'),
    3: L('День 3: открыты Авто-сервис и Авто-склад!', 'Day 3: Auto-Service & Auto-Restock unlocked!'),
    4: L('День 4: открыты Сезоны, Шины и Штрафы (1 клик)!', 'Day 4: Seasons, Tires & 1-Click Fines unlocked!'),
    5: L('День 5: открыты Тендеры, Банк, R&D и Новые города!', 'Day 5: Tenders, Bank, R&D & City Expansion unlocked!')
  };
  const unlockedNote = unlockNotices[newDay] || '';

  const report = {
    day: newDay - 1,
    finishedDay: newDay - 1,
    newDay,
    pnl: finishedPnL,
    prevProfit,
    balanceAfter: state.money,
    parkRating: state.parkRating,
    valuation: calculateParkValuation(),
    penaltySummary,
    worldEconomy,
    unlockedNote,
    doubledByAd: false,
    season: {
      id: season.id,
      ru: season.ru,
      en: season.en,
      requiredTire: reqTire,
      wrongTiresCount,
      graceHours: Math.round((state.plotOps?.tireSeasonGraceHours || 0) * 10) / 10
    },
    roadsideClientsToday
  };

  state.runtime.latestDayReport = report;
  setPauseReason('dayReport', true);
  setDaySummaryReport(report);
  emitEvent('day_summary_toast', report);
  if (unlockedNote) {
    pushFloatingFeedback({ text: unlockedNote, color: '#38bdf8' });
  }
}

export function initEconomy() {
  subscribe('midnight_passed', ({ newDay }) => {
    processMidnightUpkeepAndRollover(newDay);
  });
}

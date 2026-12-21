// js/tycoon.js
// Экономические рычаги тайкуна: Тарифы и комиссия, Развитие (исследования), Реклама, Банк (кредиты/вклады) и Сеть филиалов

import { CONFIG } from './config.js';
import {
  getState,
  clamp,
  adjustMoney,
  pushFloatingFeedback,
  syncCurrentParkFromState,
  emitEvent
} from './state.js';
import { L, formatNumber, getCurrencySymbol } from './i18n.js';
import { getInflatableBonuses } from './buildings.js';
import { playSfx } from './audio.js';
import {
  getCompetitorFareMultiplier,
  getMarketResourceMultiplier,
  getActiveEventDemandMultiplier
} from './market.js';

let branchIncomeAcc = 0;

// --- 1. ТАРИФЫ И КОМИССИЯ ПАРКА ---

export function setClassFareOffset(carClass, offsetPercent) {
  const state = getState();
  if (!(carClass in state.pricing.classOffsets)) return;
  state.pricing.classOffsets[carClass] = clamp(
    Math.round(offsetPercent),
    CONFIG.MARKET.TARIFF_MIN_OFFSET,
    CONFIG.MARKET.TARIFF_MAX_OFFSET
  );
  emitEvent('pricing_changed', state.pricing);
}

export function setParkCommission(percent) {
  const state = getState();
  state.pricing.parkCommission = clamp(Math.round(percent), 15, 35);
  emitEvent('pricing_changed', state.pricing);
}

export function getClassFarePriceMultiplier(orderClass) {
  const state = getState();
  const mappedClass = orderClass === 'comfort_plus' ? 'comfort' : orderClass;
  const offset = state.pricing.classOffsets[mappedClass] ?? 0;
  return 1 + offset / 100;
}

// Сравнение тарифа парка с текущей ставкой конкурентов: демпинг забирает клиентов, завышение уводит заказы конкурентам
export function getPricingDemandMultiplier(orderClass = null) {
  let playerMult = 1.0;
  if (orderClass) {
    playerMult = getClassFarePriceMultiplier(orderClass);
  } else {
    const offsets = Object.values(getState().pricing.classOffsets);
    const avgOffset = offsets.reduce((s, v) => s + v, 0) / Math.max(1, offsets.length);
    playerMult = 1 + avgOffset / 100;
  }

  const compMult = getCompetitorFareMultiplier();
  const ratio = playerMult / Math.max(0.5, compMult);
  if (ratio <= 1.0) {
    return clamp(1 + (1 - ratio) * 1.65, 1.0, 1.65);
  }
  return clamp(1 - (ratio - 1) * 1.95, 0.22, 1.0);
}

// Доля выручки заказа, остающаяся таксопарку (при езде самого владельца — 100%, при работе наёмного водителя зависит от комиссии)
export function getParkTakeRateForTrip(isPlayerDriving) {
  if (isPlayerDriving) return 1.0;
  const comm = getState().pricing.parkCommission ?? 22;
  return clamp(0.68 + (comm - 15) * 0.014, 0.68, 0.96);
}

// Сильное завышение относительно конкурентов (>15%) или высокая комиссия (>27%) снижают оценки пассажиров
export function getPricingRatingDelta(orderClass) {
  const comm = getState().pricing.parkCommission ?? 22;
  const ratio = getClassFarePriceMultiplier(orderClass) / Math.max(0.5, getCompetitorFareMultiplier());

  let delta = 0;
  if (ratio > 1.15) delta -= (ratio - 1.15) * 1.1;
  if (ratio < 0.94) delta += Math.min(0.16, (0.94 - ratio) * 0.8);
  if (comm > 27) delta -= (comm - 27) * 0.02;
  return delta;
}

export function getTariffCompetitivenessSummary(orderClass = null) {
  let playerMult = 1.0;
  if (orderClass) {
    playerMult = getClassFarePriceMultiplier(orderClass);
  } else {
    const offsets = Object.values(getState().pricing.classOffsets);
    const avgOffset = offsets.reduce((s, v) => s + v, 0) / Math.max(1, offsets.length);
    playerMult = 1 + avgOffset / 100;
  }
  const compMult = getCompetitorFareMultiplier();
  const diffPct = Math.round(((playerMult / Math.max(0.5, compMult)) - 1) * 100);
  const fuelMult = getMarketResourceMultiplier('fuel');
  const marginWarning = fuelMult >= 1.25 && playerMult < fuelMult * 0.86;
  return {
    playerMult,
    compMult,
    diffPct,
    demandMult: getPricingDemandMultiplier(orderClass),
    marginWarning
  };
}

export function computeOptimalMarketOffsetForClass(clsId) {
  const compMult = getCompetitorFareMultiplier();
  const fuelMult = getMarketResourceMultiplier('fuel');
  const energyMult = getMarketResourceMultiplier('energy');
  const clsDemand = getActiveEventDemandMultiplier(clsId);

  let targetMult = compMult * 0.99;
  if (clsDemand >= 1.22) {
    targetMult += Math.min(0.08, (clsDemand - 1.0) * 0.15);
  } else if (clsDemand <= 0.95) {
    targetMult = compMult * 0.96;
  }

  if (clsId === 'electro') {
    if (energyMult <= 0.82) targetMult = Math.min(targetMult, compMult * 0.96);
    else if (energyMult >= 1.28) targetMult = Math.max(targetMult, energyMult * 0.90);
  } else if (fuelMult >= 1.25) {
    targetMult = Math.max(targetMult, fuelMult * 0.91);
  }

  targetMult = clamp(targetMult, compMult * 0.90, compMult * 1.14);
  const rawOffset = Math.round((targetMult - 1.0) * 100);
  return clamp(rawOffset, CONFIG.MARKET.TARIFF_MIN_OFFSET, CONFIG.MARKET.TARIFF_MAX_OFFSET);
}

export function autoAdjustTariffsToMarket({ silent = false } = {}) {
  const state = getState();
  const classes = ['economy', 'comfort', 'electro', 'business', 'heli'];
  for (const clsId of classes) {
    if (clsId in state.pricing.classOffsets) {
      state.pricing.classOffsets[clsId] = computeOptimalMarketOffsetForClass(clsId);
    }
  }

  const evKind = state.market?.activeEvent?.kind || state.market?.localEvent?.kind || '';
  const targetComm = evKind === 'boom' ? 24 : evKind === 'dumping' ? 20 : 22;
  state.pricing.parkCommission = clamp(targetComm, 15, 35);

  if (!silent) {
    playSfx('service_done');
    const avgOff = Math.round(
      classes.reduce((s, c) => s + (state.pricing.classOffsets[c] || 0), 0) / classes.length
    );
    pushFloatingFeedback({
      text: L(`Тарифы подстроены под рынок (${avgOff >= 0 ? `+${avgOff}%` : `${avgOff}%`})`, `Tariffs synced to market (${avgOff >= 0 ? `+${avgOff}%` : `${avgOff}%`})`),
      subtext: L('Оптимальный баланс маржи и потока заказов', 'Optimal margin & order demand balance'),
      color: '#4ade80'
    });
  }
  emitEvent('pricing_changed', state.pricing);
  return { ok: true, offsets: { ...state.pricing.classOffsets }, commission: state.pricing.parkCommission };
}

export function toggleAutoMarketPricing() {
  const state = getState();
  state.pricing.autoAdjustMarket = !state.pricing.autoAdjustMarket;
  if (state.pricing.autoAdjustMarket) {
    autoAdjustTariffsToMarket({ silent: true });
  }
  playSfx('click');
  pushFloatingFeedback({
    text: state.pricing.autoAdjustMarket
      ? L('Авторегулировка цен по рынку: ВКЛ', 'Auto market pricing: ON')
      : L('Авторегулировка цен по рынку: ВЫКЛ', 'Auto market pricing: OFF'),
    color: state.pricing.autoAdjustMarket ? '#4ade80' : '#94a3b8'
  });
  emitEvent('pricing_changed', state.pricing);
  return state.pricing.autoAdjustMarket;
}

// --- 2. РАЗВИТИЕ (ДЕРЕВО ТЕХНОЛОГИЙ) ---

export function hasResearch(researchId) {
  return Boolean(getState().research[researchId]);
}

export function buyResearchUpgrade(researchId) {
  const state = getState();
  const cfg = CONFIG.RESEARCH.find((r) => r.id === researchId);
  if (!cfg) return { ok: false, reason: L('Технология не найдена', 'Upgrade not found') };
  if (state.research[researchId]) return { ok: false, reason: L('Уже изучено', 'Already unlocked') };
  if (state.money < cfg.cost) {
    return { ok: false, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cfg.cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cfg.cost)}`) };
  }

  adjustMoney(-cfg.cost, 'construction', { researchId });
  state.research[researchId] = true;
  emitEvent('upgrade_bought', { kind: 'research', researchId, level: Object.keys(state.research).length });
  pushFloatingFeedback({
    text: `🔬 ${L(cfg.ru, cfg.en)}`,
    subtext: L('Технология внедрена!', 'Research unlocked!'),
    color: '#38bdf8'
  });
  emitEvent('research_changed', state.research);
  return { ok: true };
}

// --- 3. РЕКЛАМА (МАРКЕТИНГОВЫЕ КАНАЛЫ) ---

export function getMarketingUpgradeCost(channelId) {
  const state = getState();
  const cfg = CONFIG.MARKETING.find((c) => c.id === channelId);
  if (!cfg) return 0;
  const lvl = state.marketing[channelId] || 0;
  return Math.round(cfg.baseCost * Math.pow(cfg.costMult, lvl));
}

export function upgradeMarketingChannel(channelId) {
  const state = getState();
  const cfg = CONFIG.MARKETING.find((c) => c.id === channelId);
  if (!cfg) return { ok: false, reason: L('Канал не найден', 'Channel not found') };
  const lvl = state.marketing[channelId] || 0;
  if (lvl >= cfg.maxLevel) {
    return { ok: false, reason: L('Максимальный уровень', 'Max level reached') };
  }
  const cost = getMarketingUpgradeCost(channelId);
  if (state.money < cost) {
    return { ok: false, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cost)}`) };
  }

  adjustMoney(-cost, 'supplies', { marketingChannel: channelId, level: lvl + 1 });
  state.marketing[channelId] = lvl + 1;
  emitEvent('upgrade_bought', { kind: 'marketing', channelId, level: lvl + 1 });
  pushFloatingFeedback({
    text: `📣 ${L(cfg.ru, cfg.en)} → ${L('Ур.', 'Lvl')} ${lvl + 1}`,
    subtext: L('Поток заказов вырос!', 'Order flow increased!'),
    color: '#fbbf24'
  });
  emitEvent('marketing_changed', state.marketing);
  return { ok: true, level: lvl + 1 };
}

export function getMarketingBonuses() {
  const state = getState();
  let demandBonus = 0;
  let vipBonus = 0;
  let totalLevels = 0;

  for (const cfg of CONFIG.MARKETING) {
    const lvl = state.marketing[cfg.id] || 0;
    totalLevels += lvl;
    demandBonus += lvl * cfg.demandPerLvl;
    vipBonus += lvl * cfg.vipPerLvl;
  }

  const promoLvl = state.zones.promo_plaza?.level || 0;
  demandBonus += CONFIG.ZONES.promo_plaza?.demandBonus?.[promoLvl] || 0;
  const kioskLvl = state.zones.station_kiosk?.level || 0;
  demandBonus += CONFIG.ZONES.station_kiosk?.demandBonus?.[kioskLvl] || 0;
  const pierLvl = state.zones.resort_pier?.level || 0;
  demandBonus += CONFIG.ZONES.resort_pier?.demandBonus?.[pierLvl] || 0;
  const btqLvl = state.zones.street_boutique?.level || 0;
  demandBonus += CONFIG.ZONES.street_boutique?.demandBonus?.[btqLvl] || 0;
  const mediaLvl = state.zones.city_billboard_hub?.level || 0;
  demandBonus += CONFIG.ZONES.city_billboard_hub?.demandBonus?.[mediaLvl] || 0;
  vipBonus += CONFIG.ZONES.city_billboard_hub?.vipBonus?.[mediaLvl] || 0;
  demandBonus += getInflatableBonuses().demandBonus || 0;

  return {
    demandMultiplier: 1 + demandBonus,
    vipExtraChance: vipBonus,
    totalLevels
  };
}

// --- 4. БАНК (ДЕПОЗИТЫ И СТАРТОВЫЙ АВТОКРЕДИТ) ---

export function applyTripAutoLoanDeduction(grossPayout) {
  const state = getState();
  const loan = state.bank?.autoLoan;
  if (!loan || !loan.active || (loan.remaining || 0) <= 0 || grossPayout <= 0) {
    return { deducted: 0, paidOff: false };
  }
  const rate = CONFIG.BANK?.STARTER_AUTO_LOAN?.TRIP_REPAY_RATE ?? 0.20;
  const deducted = Math.min(loan.remaining, Math.max(1, Math.round(grossPayout * rate)));
  loan.remaining = Math.max(0, loan.remaining - deducted);
  loan.repaid = (loan.repaid || 0) + deducted;
  const paidOff = loan.remaining <= 0;
  if (paidOff) {
    loan.active = false;
    playSfx('achievement');
    pushFloatingFeedback({
      text: L('Автокредит полностью погашен!', 'Auto loan fully repaid!'),
      color: '#4ade80'
    });
  }
  emitEvent('bank_changed', state.bank);
  return { deducted, paidOff };
}

export function repayAutoLoanEarly(amount = 'all') {
  const state = getState();
  const loan = state.bank?.autoLoan;
  if (!loan || !loan.active || (loan.remaining || 0) <= 0) {
    return { ok: false, reason: L('Активный кредит не найден', 'No active auto loan') };
  }
  const maxPay = Math.min(state.money, loan.remaining);
  const pay = amount === 'all' ? maxPay : Math.min(maxPay, Math.floor(Number(amount) || 0));
  if (pay <= 0) {
    return { ok: false, reason: L('Недостаточно средств на счёте', 'Not enough cash to repay') };
  }
  adjustMoney(-pay, 'loan_repayment', { early: true, carId: loan.carId });
  loan.remaining = Math.max(0, loan.remaining - pay);
  loan.repaid = (loan.repaid || 0) + pay;
  const paidOff = loan.remaining <= 0;
  if (paidOff) {
    loan.active = false;
    playSfx('achievement');
    pushFloatingFeedback({
      text: L('Автокредит погашен досрочно!', 'Auto loan paid off early!'),
      color: '#4ade80'
    });
  } else {
    playSfx('cash');
  }
  emitEvent('bank_changed', state.bank);
  return { ok: true, paid: pay, paidOff };
}

export function depositToBank(amount) {
  const state = getState();
  const clean = Math.floor(Number(amount) || 0);
  if (clean < 1000 || state.money < clean) {
    return { ok: false, reason: L('Недостаточно средств для вклада', 'Not enough funds') };
  }

  adjustMoney(-clean, 'bank_transfer', { deposit: true });
  state.bank.depositBalance += clean;
  playSfx('click');
  emitEvent('bank_changed', state.bank);
  return { ok: true };
}

export function withdrawFromBank(amount) {
  const state = getState();
  const avail = state.bank.depositBalance || 0;
  const clean = amount === 'all' ? avail : Math.min(avail, Math.floor(Number(amount) || 0));
  if (clean <= 0) {
    return { ok: false, reason: L('На вкладе нет средств', 'No deposit balance') };
  }

  state.bank.depositBalance = Math.max(0, avail - clean);
  adjustMoney(clean, 'bank_transfer', { withdraw: true });
  playSfx('cash');
  emitEvent('bank_changed', state.bank);
  return { ok: true };
}

export function processMidnightBankRollover() {
  const state = getState();

  // Начисление +4% на вклад
  if (state.bank.depositBalance > 0) {
    const interest = Math.round(state.bank.depositBalance * CONFIG.BANK.DEPOSIT_DAILY_RATE);
    if (interest > 0) {
      state.bank.depositBalance += interest;
      state.dailyStats.bonuses += interest;
      pushFloatingFeedback({
        text: `🏦 +${getCurrencySymbol()}${formatNumber(interest)} (${L('проценты вклада', 'deposit interest')})`,
        color: '#38bdf8'
      });
    }
  }

  emitEvent('bank_changed', state.bank);
}

// --- 5. СЕТЬ ФИЛИАЛОВ ТАКСОПАРКА ---

export function getBranchUpgradeCost(branchId) {
  const state = getState();
  const cfg = CONFIG.BRANCHES.find((b) => b.id === branchId);
  if (!cfg) return 0;
  const lvl = state.branches[branchId] || 0;
  if (lvl === 0) return cfg.unlockCost;
  return Math.round(cfg.upgradeBase * Math.pow(1.65, lvl - 1));
}

export function upgradeBranch(branchId) {
  const state = getState();
  const cfg = CONFIG.BRANCHES.find((b) => b.id === branchId);
  if (!cfg) return { ok: false, reason: L('Филиал не найден', 'Branch not found') };
  const lvl = state.branches[branchId] || 0;
  if (lvl >= cfg.maxLevel) return { ok: false, reason: L('Максимальный уровень', 'Max level') };

  const cost = getBranchUpgradeCost(branchId);
  if (state.money < cost) {
    return { ok: false, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cost)}`) };
  }

  adjustMoney(-cost, 'construction', { branchId, level: lvl + 1 });
  state.branches[branchId] = lvl + 1;
  emitEvent('upgrade_bought', { kind: 'branch', branchId, level: lvl + 1 });
  pushFloatingFeedback({
    text: `${cfg.icon} ${L(cfg.ru, cfg.en)} (${L('Ур.', 'Lvl')} ${lvl + 1})`,
    subtext: L('Филиал приносит пассивную прибыль!', 'Branch generating passive income!'),
    color: '#fbbf24'
  });
  emitEvent('branches_changed', state.branches);
  return { ok: true, level: lvl + 1 };
}

export function getNetworkSummary() {
  const state = getState();
  syncCurrentParkFromState();
  const parks = Object.values(state.parks || {});
  const unlockedCount = parks.length;
  let totalCars = 0;
  let totalDrivers = 0;
  let totalInvested = 0;

  for (const p of parks) {
    totalCars += Array.isArray(p?.cars) ? p.cars.length : 0;
    totalDrivers += Array.isArray(p?.drivers) ? p.drivers.length : 0;
    const cfg = CONFIG.CITIES.find((c) => c.id === p?.id);
    if (cfg?.unlockCost) totalInvested += cfg.unlockCost;
  }

  const extraCities = Math.max(0, unlockedCount - 1);
  const revenueBonus = extraCities * (CONFIG.NETWORK_SIM?.CITY_SYNERGY_BONUS_PER_CITY || 0.06);

  return {
    unlockedCount,
    totalCities: CONFIG.CITIES.length,
    totalCars,
    totalDrivers,
    hourlyIncome: 0,
    revenueBonus,
    totalLevels: extraCities,
    totalInvested
  };
}

export function tickBranches() {
  // Реальная живая симуляция каждого открытого города идёт напрямую в main.js
}

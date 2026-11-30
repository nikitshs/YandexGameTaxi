// js/tycoon.js
// Экономические рычаги тайкуна: Тарифы и комиссия, Развитие (исследования), Реклама, Банк (кредиты/вклады) и Сеть филиалов

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  adjustMoney,
  pushFloatingFeedback,
  emitEvent
} from './state.js';
import { L, formatNumber } from './i18n.js';
import { playSfx } from './audio.js';

let branchIncomeAcc = 0;

// --- 1. ТАРИФЫ И КОМИССИЯ ПАРКА ---

export function setClassFareOffset(carClass, offsetPercent) {
  const state = getState();
  if (!(carClass in state.pricing.classOffsets)) return;
  state.pricing.classOffsets[carClass] = clamp(Math.round(offsetPercent), -20, 35);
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

// Чем выше наценка на тарифы, тем меньше поток заказов; демпинг (−10..−20%) наоборот привлекает клиентов
export function getPricingDemandMultiplier() {
  const offsets = Object.values(getState().pricing.classOffsets);
  const avgOffset = offsets.reduce((s, v) => s + v, 0) / Math.max(1, offsets.length);
  if (avgOffset <= 0) {
    return 1 + Math.abs(avgOffset) * 0.012; // до +24% спроса при скидках
  }
  return Math.max(0.52, 1 - avgOffset * 0.013); // до −45% спроса при завышении цен
}

// Доля выручки заказа, остающаяся таксопарку (при езде самого владельца — 100%, при работе наёмного водителя зависит от комиссии)
export function getParkTakeRateForTrip(isPlayerDriving) {
  if (isPlayerDriving) return 1.0;
  // Водитель получает почасовую ставку + долю с заказа; базовая маржа парка ~78% при 22% комиссии, сдвигается ползунком 15..35%
  const comm = getState().pricing.parkCommission ?? 22;
  return clamp(0.68 + (comm - 15) * 0.014, 0.68, 0.96);
}

// Высокая комиссия (>26%) или сильная наценка (>18%) делает пассажиров и водителей строже к оценкам
export function getPricingRatingDelta(orderClass) {
  const state = getState();
  const mapped = orderClass === 'comfort_plus' ? 'comfort' : orderClass;
  const offset = state.pricing.classOffsets[mapped] ?? 0;
  const comm = state.pricing.parkCommission ?? 22;

  let delta = 0;
  if (offset > 15) delta -= (offset - 15) * 0.015;
  if (offset < -5) delta += Math.min(0.15, Math.abs(offset + 5) * 0.01);
  if (comm > 27) delta -= (comm - 27) * 0.02;
  return delta;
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
    return { ok: false, reason: L(`Нужно ${formatNumber(cfg.cost)} ₽`, `Need ${formatNumber(cfg.cost)} ₽`) };
  }

  adjustMoney(-cfg.cost, 'construction', { researchId });
  state.research[researchId] = true;
  playSfx('achievement');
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
    return { ok: false, reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`) };
  }

  adjustMoney(-cost, 'supplies', { marketingChannel: channelId, level: lvl + 1 });
  state.marketing[channelId] = lvl + 1;
  playSfx('cash');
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
  demandBonus += CONFIG.ZONES.promo_plaza.demandBonus[promoLvl] || 0;

  return {
    demandMultiplier: 1 + demandBonus,
    vipExtraChance: vipBonus,
    totalLevels
  };
}

// --- 4. БАНК (КРЕДИТЫ И ДЕПОЗИТЫ) ---

export function takeBankLoan(planId) {
  const state = getState();
  const plan = CONFIG.BANK.LOANS.find((l) => l.id === planId);
  if (!plan) return { ok: false, reason: L('Кредитная линия не найдена', 'Loan plan not found') };

  if (state.bank.activeLoans.some((l) => l.planId === planId)) {
    return { ok: false, reason: L('Этот кредит уже открыт', 'This loan is already active') };
  }

  const dailyPayment = Math.round(plan.totalRepay / plan.days);
  state.bank.activeLoans.push({
    id: generateId('loan'),
    planId: plan.id,
    remainingAmount: plan.totalRepay,
    dailyPayment,
    daysLeft: plan.days
  });

  adjustMoney(plan.principal, 'bank_transfer', { loanTaken: plan.id });
  playSfx('cash');
  pushFloatingFeedback({
    text: `🏦 +${formatNumber(plan.principal)} ₽`,
    subtext: L('Кредит зачислен на счёт', 'Loan credited to balance'),
    color: '#4ade80'
  });
  emitEvent('bank_changed', state.bank);
  return { ok: true };
}

export function repayLoanEarly(loanId) {
  const state = getState();
  const idx = state.bank.activeLoans.findIndex((l) => l.id === loanId);
  if (idx === -1) return { ok: false, reason: L('Кредит не найден', 'Loan not found') };

  const loan = state.bank.activeLoans[idx];
  if (state.money < loan.remainingAmount) {
    return {
      ok: false,
      reason: L(`Нужно ${formatNumber(loan.remainingAmount)} ₽`, `Need ${formatNumber(loan.remainingAmount)} ₽`)
    };
  }

  adjustMoney(-loan.remainingAmount, 'loan', { earlyRepay: loan.planId });
  state.bank.activeLoans.splice(idx, 1);
  playSfx('service_done');
  pushFloatingFeedback({
    text: L('🏦 Кредит полностью погашен!', '🏦 Loan paid off!'),
    color: '#4ade80'
  });
  emitEvent('bank_changed', state.bank);
  return { ok: true };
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
        text: `🏦 +${formatNumber(interest)} ₽ (${L('проценты вклада', 'deposit interest')})`,
        color: '#38bdf8'
      });
    }
  }

  // Ежедневное списание по активным кредитам
  for (let i = state.bank.activeLoans.length - 1; i >= 0; i -= 1) {
    const loan = state.bank.activeLoans[i];
    const due = Math.min(loan.remainingAmount, loan.dailyPayment);
    const paid = Math.min(state.money, due);
    if (paid > 0) {
      adjustMoney(-paid, 'loan', { planId: loan.planId });
      loan.remainingAmount -= paid;
    }
    loan.daysLeft = Math.max(0, loan.daysLeft - 1);
    if (loan.remainingAmount <= 0) {
      state.bank.activeLoans.splice(i, 1);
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
    return { ok: false, reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`) };
  }

  adjustMoney(-cost, 'construction', { branchId, level: lvl + 1 });
  state.branches[branchId] = lvl + 1;
  playSfx('achievement');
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
  let hourlyIncome = 0;
  let revenueBonus = 0;
  let totalLevels = 0;
  let totalInvested = 0;

  for (const cfg of CONFIG.BRANCHES) {
    const lvl = state.branches[cfg.id] || 0;
    if (lvl <= 0) continue;
    totalLevels += lvl;
    hourlyIncome += lvl * cfg.hourlyIncomePerLvl;
    revenueBonus += lvl * cfg.globalMultPerLvl;
    totalInvested += cfg.unlockCost + (lvl - 1) * cfg.upgradeBase;
  }

  return { hourlyIncome, revenueBonus, totalLevels, totalInvested };
}

export function tickBranches(dtGameHours) {
  const net = getNetworkSummary();
  if (net.hourlyIncome <= 0 || dtGameHours <= 0) return;

  branchIncomeAcc += net.hourlyIncome * dtGameHours;
  if (branchIncomeAcc >= 25) {
    const payout = Math.floor(branchIncomeAcc);
    branchIncomeAcc -= payout;
    adjustMoney(payout, 'branch_income');
  }
}

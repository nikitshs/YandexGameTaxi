// js/market.js
// Живая рыночная экономика, конкуренты, события мира, интеракции построек за забором и требования повышения зарплаты

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  adjustMoney,
  getDriverById,
  removeDriver,
  pushFloatingFeedback,
  emitEvent
} from './state.js';
import { L, formatNumber } from './i18n.js';
import { playSfx } from './audio.js';

let raiseCheckAccSec = 0;

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

// --- 1. ЖИВОЙ РЫНОК ТОПЛИВА, КОНКУРЕНТЫ И ЭКОНОМИЧЕСКИЕ СОБЫТИЯ ---

export function getMarketResourceMultiplier(resId) {
  const m = getState().market;
  const drift = m?.priceMultipliers?.[resId] ?? 1.0;
  const evMult = m?.activeEvent?.resourceMults?.[resId] ?? 1.0;
  return clamp(drift * evMult, 0.45, 2.2);
}

export function getMarketResourceUnitCost(resId) {
  const cfg = CONFIG.WAREHOUSE.RESOURCES[resId];
  if (!cfg) return 10;
  return Math.max(1, Math.round(cfg.unitCost * getMarketResourceMultiplier(resId)));
}

export function getMarketContractorUnitCost(resId) {
  const cfg = CONFIG.WAREHOUSE.RESOURCES[resId];
  if (!cfg) return 20;
  return Math.max(2, Math.round(cfg.contractorCost * getMarketResourceMultiplier(resId)));
}

export function getCompetitorFareMultiplier() {
  const m = getState().market;
  const fuelPassThrough = 1 + (getMarketResourceMultiplier('fuel') - 1) * 0.45;
  const drift = m?.competitorDrift ?? 1.0;
  const evMult = m?.activeEvent?.competitorMult ?? 1.0;
  return clamp(fuelPassThrough * drift * evMult, 0.72, 1.58);
}

export function getCompetitorOffsetPercent() {
  return Math.round((getCompetitorFareMultiplier() - 1) * 100);
}

export function getActiveEventDemandMultiplier(orderClass = null) {
  const state = getState();
  const ev = state.market?.activeEvent;
  let mult = ev?.demandMult ?? 1.0;
  if (orderClass && ev?.classDemandMult?.[orderClass]) {
    mult *= ev.classDemandMult[orderClass];
  }
  const promoFocus = state.plotOps?.promoFocus || 'balanced';
  if (
    orderClass &&
    (state.zones.promo_plaza?.level || 0) >= 1 &&
    promoFocus !== 'balanced' &&
    (promoFocus === orderClass || (promoFocus === 'comfort' && orderClass === 'comfort_plus'))
  ) {
    mult *= 1.18;
  }
  return mult;
}

export function triggerWorldMarketEvent(eventId = null) {
  const state = getState();
  const events = CONFIG.MARKET.EVENTS;
  const prevId = state.market.activeEvent?.id || state.market.recentLog?.[0]?.id;

  let chosen = eventId ? events.find((e) => e.id === eventId) : null;
  if (!chosen) {
    const pool = events.filter((e) => e.id !== prevId);
    chosen = pool[Math.floor(Math.random() * pool.length)] || events[0];
  }

  state.market.activeEvent = {
    ...chosen,
    remainingHours: chosen.durationHours
  };
  state.market.recentLog = [
    {
      id: chosen.id,
      ru: chosen.ru,
      en: chosen.en,
      kind: chosen.kind,
      day: state.gameTime.day
    },
    ...(state.market.recentLog || []).slice(0, 3)
  ];

  const isNegative = chosen.kind === 'crisis' || chosen.kind === 'dumping';
  playSfx(isNegative ? 'warning' : 'order_new');
  pushFloatingFeedback({
    text: `📰 ${L(chosen.ru, chosen.en)}`,
    subtext: L(chosen.descRu, chosen.descEn),
    color: isNegative ? '#fbbf24' : '#38bdf8'
  });

  emitEvent('market_event_started', state.market.activeEvent);
  emitEvent('market_changed', state.market);
  return state.market.activeEvent;
}

export function tickMarket(dtGameHours) {
  if (dtGameHours <= 0) return;
  const state = getState();
  const m = state.market;
  let changed = false;

  if (m.activeEvent) {
    m.activeEvent.remainingHours -= dtGameHours;
    if (m.activeEvent.remainingHours <= 0) {
      const ended = m.activeEvent;
      m.activeEvent = null;
      changed = true;
      pushFloatingFeedback({
        text: L(`Рынок стабилизировался после: ${ended.ru}`, `Market settled after: ${ended.en}`),
        color: '#94a3b8'
      });
    }
  }

  m.nextDriftInHours -= dtGameHours;
  if (m.nextDriftInHours <= 0) {
    m.nextDriftInHours = CONFIG.MARKET.DRIFT_INTERVAL_HOURS;
    for (const resId of Object.keys(m.priceMultipliers)) {
      const cur = m.priceMultipliers[resId] ?? 1.0;
      const pulled = cur + (1.0 - cur) * 0.25 + randomRange(-0.14, 0.14);
      m.priceMultipliers[resId] = Math.round(clamp(pulled, 0.78, 1.28) * 100) / 100;
    }
    const curComp = m.competitorDrift ?? 1.0;
    m.competitorDrift = Math.round(
      clamp(curComp + (1.0 - curComp) * 0.28 + randomRange(-0.07, 0.07), 0.9, 1.14) * 100
    ) / 100;
    changed = true;
  }

  m.nextEventInHours -= dtGameHours;
  if (m.nextEventInHours <= 0) {
    m.nextEventInHours = randomRange(CONFIG.MARKET.EVENT_MIN_GAP_HOURS, CONFIG.MARKET.EVENT_MAX_GAP_HOURS);
    if (!m.activeEvent) {
      triggerWorldMarketEvent();
      return;
    }
  }

  if (changed) {
    emitEvent('market_changed', m);
  }
}

// --- 2. ВЗАИМОДЕЙСТВИЯ С ПОСТРОЙКАМИ ЗА ЗАБОРОМ ---

export function hasCafeSupplies() {
  const state = getState();
  return (state.zones.driver_cafe?.level || 0) >= 1 && (state.plotOps?.cafeStock || 0) > 0;
}

export function refillDriverCafe(ratio = 1.0) {
  const state = getState();
  if ((state.zones.driver_cafe?.level || 0) < 1) {
    return { ok: false, reason: L('Сначала постройте Кафе', 'Build Driver Cafe first') };
  }
  const cur = Math.round(state.plotOps.cafeStock || 0);
  const missing = Math.max(0, 100 - cur);
  if (missing < 2) {
    return { ok: false, reason: L('В кафе уже полный запас кофе и еды', 'Cafe already fully stocked') };
  }
  const addPct = ratio >= 1 ? missing : Math.min(missing, Math.max(10, Math.round(missing * ratio)));
  const cost = Math.max(150, Math.round(addPct * CONFIG.PLOT_OPS.CAFE_REFILL_COST_PER_PCT));
  if (state.money < cost) {
    return { ok: false, reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`) };
  }

  adjustMoney(-cost, 'supplies', { reason: 'cafe_refill', addPct });
  state.plotOps.cafeStock = clamp(cur + addPct, 0, 100);
  playSfx('cash');
  pushFloatingFeedback({
    text: `☕ ${L('Запасы кафе пополнены', 'Cafe restocked')} → ${state.plotOps.cafeStock}%`,
    subtext: `−${formatNumber(cost)} ₽`,
    color: '#4ade80'
  });
  emitEvent('plot_ops_changed', state.plotOps);
  return { ok: true, cost, cafeStock: state.plotOps.cafeStock };
}

export function setPromoPlazaFocus(mode) {
  const state = getState();
  if ((state.zones.promo_plaza?.level || 0) < 1) {
    return { ok: false, reason: L('Сначала постройте Стелу и зазывал', 'Build Promo Totem first') };
  }
  const valid = CONFIG.PLOT_OPS.PROMO_MODES.find((m) => m.id === mode);
  if (!valid) return { ok: false, reason: L('Неверный режим', 'Invalid mode') };

  state.plotOps.promoFocus = valid.id;
  playSfx('click');
  pushFloatingFeedback({
    text: `🎏 ${L('Акцент рекламы:', 'Promo focus:')} ${L(valid.ru, valid.en)}`,
    color: '#fbbf24'
  });
  emitEvent('plot_ops_changed', state.plotOps);
  return { ok: true, promoFocus: valid.id };
}

export function ensureTenderOffersPopulated() {
  const state = getState();
  if ((state.zones.dispatch_hub?.level || 0) < 1) return state.plotOps.tenderOffers;
  if (Array.isArray(state.plotOps.tenderOffers) && state.plotOps.tenderOffers.length > 0) {
    return state.plotOps.tenderOffers;
  }

  const hubLvl = state.zones.dispatch_hub.level || 1;
  const templates = [...CONFIG.PLOT_OPS.TENDER_TEMPLATES];
  const offers = templates.slice(0, 3).map((tpl) => ({
    id: generateId('tnd'),
    templateId: tpl.id,
    targetClass: tpl.targetClass,
    targetCount: tpl.count,
    hours: tpl.hours,
    reward: Math.round(tpl.reward * (1 + (hubLvl - 1) * 0.25)),
    ru: tpl.ru,
    en: tpl.en
  }));
  state.plotOps.tenderOffers = offers;
  return offers;
}

export function acceptCorporateTender(offerId) {
  const state = getState();
  if ((state.zones.dispatch_hub?.level || 0) < 1) {
    return { ok: false, reason: L('Сначала постройте IT-Диспетчерскую', 'Build Dispatch Hub first') };
  }
  if (state.plotOps.activeTender) {
    return { ok: false, reason: L('Сначала завершите текущий контракт', 'Finish active contract first') };
  }
  const idx = state.plotOps.tenderOffers.findIndex((o) => o.id === offerId);
  if (idx === -1) return { ok: false, reason: L('Контракт устарел', 'Contract expired') };

  const offer = state.plotOps.tenderOffers[idx];
  state.plotOps.activeTender = {
    ...offer,
    progress: 0,
    remainingHours: offer.hours
  };
  state.plotOps.tenderOffers = [];
  playSfx('click');
  pushFloatingFeedback({
    text: `📡 ${L('Взят корпоративный контракт!', 'Corporate contract started!')}`,
    subtext: `${L(offer.ru, offer.en)} (+${formatNumber(offer.reward)} ₽)`,
    color: '#38bdf8'
  });
  emitEvent('plot_ops_changed', state.plotOps);
  return { ok: true, tender: state.plotOps.activeTender };
}

export function recordTripForCorporateTender(orderClass) {
  const state = getState();
  const active = state.plotOps?.activeTender;
  if (!active) return false;

  const matches =
    active.targetClass === 'any' ||
    active.targetClass === orderClass ||
    (active.targetClass === 'comfort' && orderClass === 'comfort_plus');
  if (!matches) return false;

  active.progress = (active.progress || 0) + 1;
  if (active.progress >= active.targetCount) {
    const reward = active.reward || 15000;
    state.plotOps.activeTender = null;
    ensureTenderOffersPopulated();
    adjustMoney(reward, 'bonus', { reason: 'corporate_tender', tenderId: active.id });
    playSfx('achievement');
    pushFloatingFeedback({
      text: `📡 +${formatNumber(reward)} ₽!`,
      subtext: L('Корпоративный контракт выполнен', 'Corporate contract completed!'),
      color: '#4ade80'
    });
  }
  emitEvent('plot_ops_changed', state.plotOps);
  return true;
}

export function tickPlotOps(dtGameHours) {
  if (dtGameHours <= 0) return;
  const state = getState();
  const po = state.plotOps;

  if ((state.zones.driver_cafe?.level || 0) >= 1 && (po.cafeStock || 0) > 0) {
    const activeCount = Math.max(0.5, state.drivers.length);
    po.cafeStock = Math.max(0, po.cafeStock - activeCount * CONFIG.PLOT_OPS.CAFE_DRAIN_PER_DRIVER_HOUR * dtGameHours);
  }

  if ((state.zones.dispatch_hub?.level || 0) >= 1) {
    ensureTenderOffersPopulated();
    if (po.activeTender) {
      po.activeTender.remainingHours -= dtGameHours;
      if (po.activeTender.remainingHours <= 0) {
        po.activeTender = null;
        ensureTenderOffersPopulated();
        playSfx('warning');
        pushFloatingFeedback({
          text: L('📡 Время корпоративного контракта истекло', '📡 Corporate contract expired'),
          color: '#f87171'
        });
        emitEvent('plot_ops_changed', po);
      }
    }
  }
}

// --- 3. ТРЕБОВАНИЯ ПОВЫШЕНИЯ ЗАРПЛАТЫ И УВОЛЬНЕНИЕ СОТРУДНИКОВ ---

export function triggerRaiseDemandForTarget({ kind = null, targetId = null } = {}) {
  const state = getState();
  const pool = [];

  for (const d of state.drivers) {
    if (d.pendingQuit) continue;
    pool.push({
      kind: 'driver',
      targetId: d.id,
      name: d.name,
      roleTitleRu: L('Водитель', 'Driver'),
      currentWage: Math.round(d.salaryPerHour || d.baseSalaryPerHour || 24)
    });
  }

  for (const [roleId, sObj] of Object.entries(state.staff)) {
    if ((sObj.level || 0) < 1) continue;
    const cfg = CONFIG.STAFF_ROLES[roleId];
    if (!cfg) continue;
    const curWage = Math.round(
      cfg.hourlyWage * (1 + (sObj.level - 1) * 0.35) * (sObj.salaryBonusMult || 1.0)
    );
    pool.push({
      kind: 'staff',
      targetId: roleId,
      name: L(cfg.ru, cfg.en),
      roleTitleRu: `${sObj.level}★`,
      currentWage: curWage
    });
  }

  const target =
    kind && targetId
      ? pool.find((p) => p.kind === kind && p.targetId === targetId)
      : pool[Math.floor(Math.random() * pool.length)];

  if (!target) return null;

  const cfgR = CONFIG.RAISE_DEMANDS;
  const raisePct = Math.floor(randomRange(cfgR.RAISE_MIN_PCT, cfgR.RAISE_MAX_PCT + 1));
  const requestedWage = Math.max(
    target.currentWage + 4,
    Math.round(target.currentWage * (1 + raisePct / 100))
  );

  const demand = {
    id: generateId('raise'),
    kind: target.kind,
    targetId: target.targetId,
    name: target.name,
    roleTitle: target.roleTitleRu,
    currentWage: target.currentWage,
    requestedWage,
    raisePct,
    remainingSec: cfgR.TIMER_SEC,
    totalSec: cfgR.TIMER_SEC
  };

  state.raiseDemands.push(demand);
  playSfx('warning');
  pushFloatingFeedback({
    text: `⚠️ ${target.name} ${L('требует прибавку!', 'demands a raise!')}`,
    subtext: `+${raisePct}% (${target.currentWage} → ${requestedWage} ₽/${L('ч', 'h')})`,
    color: '#fbbf24'
  });
  emitEvent('raise_demands_changed', state.raiseDemands);
  return demand;
}

export function acceptRaiseDemand(demandId) {
  const state = getState();
  const idx = state.raiseDemands.findIndex((d) => d.id === demandId);
  if (idx === -1) return { ok: false, reason: L('Запрос уже закрыт', 'Request closed') };

  const [demand] = state.raiseDemands.splice(idx, 1);
  if (demand.kind === 'driver') {
    const drv = getDriverById(demand.targetId);
    if (drv) {
      drv.baseSalaryPerHour = Math.round((drv.baseSalaryPerHour || 24) * (1 + demand.raisePct / 100));
      drv.currentStamina = clamp((drv.currentStamina || 0) + 1.5, 0, drv.staminaMax || 10);
      emitEvent('drivers_changed', { action: 'raise', driver: drv });
    }
  } else if (demand.kind === 'staff') {
    const sObj = state.staff[demand.targetId];
    if (sObj) {
      sObj.salaryBonusMult = Math.round((sObj.salaryBonusMult || 1.0) * (1 + demand.raisePct / 100) * 100) / 100;
      emitEvent('staff_changed', { roleId: demand.targetId, level: sObj.level });
    }
  }

  playSfx('service_done');
  pushFloatingFeedback({
    text: `✓ ${demand.name} — ${L('ставка повышена', 'raise approved')} (+${demand.raisePct}%)`,
    color: '#4ade80'
  });
  emitEvent('raise_demands_changed', state.raiseDemands);
  return { ok: true, demand };
}

export function rejectRaiseDemand(demandId, { timedOut = false } = {}) {
  const state = getState();
  const idx = state.raiseDemands.findIndex((d) => d.id === demandId);
  if (idx === -1) return { ok: false, reason: L('Запрос уже закрыт', 'Request closed') };

  const [demand] = state.raiseDemands.splice(idx, 1);
  if (demand.kind === 'driver') {
    const drv = getDriverById(demand.targetId);
    if (drv) {
      const onTrip = state.activeTrips.some((t) => t.driverId === drv.id);
      if (onTrip) {
        drv.pendingQuit = true;
      } else {
        removeDriver(drv.id);
      }
    }
  } else if (demand.kind === 'staff') {
    const sObj = state.staff[demand.targetId];
    if (sObj) {
      sObj.level = 0;
      sObj.salaryBonusMult = 1.0;
      sObj.wageAcc = 0;
      emitEvent('staff_changed', { roleId: demand.targetId, level: 0, resigned: true });
    }
  }

  playSfx('warning');
  pushFloatingFeedback({
    text: `🚪 ${demand.name} ${timedOut ? L('уволился без ответа!', 'quit (no response)!') : L('уволился из-за зарплаты!', 'quit over pay!')}`,
    color: '#ef4444'
  });
  emitEvent('raise_demands_changed', state.raiseDemands);
  return { ok: true, resigned: true, demand };
}

export function tickRaiseDemands(dtSec) {
  if (dtSec <= 0) return;
  const state = getState();

  for (let i = state.raiseDemands.length - 1; i >= 0; i -= 1) {
    const d = state.raiseDemands[i];
    d.remainingSec -= dtSec;
    if (d.remainingSec <= 0) {
      rejectRaiseDemand(d.id, { timedOut: true });
    }
  }

  if (state.raiseDemands.length >= CONFIG.RAISE_DEMANDS.MAX_ACTIVE) {
    raiseCheckAccSec = 0;
    return;
  }

  const eligibleTime =
    state.gameTime.day >= CONFIG.RAISE_DEMANDS.MIN_DAY ||
    (state.lifetimeStats.totalTripsCompleted || 0) >= CONFIG.RAISE_DEMANDS.MIN_TRIPS;
  if (!eligibleTime) return;

  raiseCheckAccSec += dtSec;
  if (raiseCheckAccSec < CONFIG.RAISE_DEMANDS.CHECK_INTERVAL_SEC) return;
  raiseCheckAccSec = 0;

  const commPressure = (state.pricing?.parkCommission || 22) > 26 ? 0.14 : 0.04;
  const cafeReduction = hasCafeSupplies() ? 1 - CONFIG.PLOT_OPS.CAFE_RAISE_REDUCTION : 1.0;
  const chance = clamp((0.18 + commPressure) * cafeReduction, 0.05, 0.45);
  if (Math.random() < chance) {
    triggerRaiseDemandForTarget();
  }
}

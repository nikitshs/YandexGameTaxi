// js/market.js
// Мировая экономика, макро-события, прогноз для окна «Итоги дня», управление постройками
// и жёсткая система «Контроль директора» (анти-AFK: дисциплина, срочные инциденты, заморозка агрегатора)

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  adjustMoney,
  getDriverById,
  removeDriver,
  applyDirectRatingPenalty,
  pushFloatingFeedback,
  isBackgroundSim,
  forEachUnlockedPark,
  getParkRt,
  emitEvent
} from './state.js';
import { L, formatNumber, getCurrencySymbol } from './i18n.js';
import { getCafeBonuses } from './buildings.js';
import { autoAdjustTariffsToMarket } from './tycoon.js';
import { playSfx } from './audio.js';

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function hasBlockingModalOpen(state) {
  const rt = state?.runtime;
  if (!rt) return false;
  return Boolean(
    rt.daySummaryReport ||
    rt.pendingWaybillId ||
    rt.activeMiniGame ||
    rt.namingModalMode
  );
}

function hasActivePopupBanner(state) {
  return Boolean(
    state.director?.aggregatorFrozen ||
    state.director?.activeIncident ||
    (state.raiseDemands?.length || 0) > 0 ||
    state.runtime?.eventBanner ||
    state.runtime?.activeTopNotification
  );
}

function markPopupBannerClosed(state) {
  if (state?.runtime) {
    state.runtime.lastPopupBannerAtMs = Date.now();
  }
}

export function canSpawnPopupNotification(kind) {
  const state = getState();
  const rt = state.runtime || {};
  const cfg = CONFIG.NOTIFICATIONS;
  const now = Date.now();

  if (isBackgroundSim() || hasBlockingModalOpen(state) || hasActivePopupBanner(state)) {
    return false;
  }
  if (now - (rt.lastPopupBannerAtMs || 0) < cfg.GLOBAL_COOLDOWN_REAL_SEC * 1000) {
    return false;
  }
  if (
    kind === 'incident' &&
    (rt.lastIncidentAtMs || 0) > 0 &&
    now - rt.lastIncidentAtMs < cfg.INCIDENT_MIN_REAL_GAP_SEC * 1000
  ) {
    return false;
  }
  if (
    kind === 'raise' &&
    (rt.lastRaiseAtMs || 0) > 0 &&
    now - rt.lastRaiseAtMs < cfg.RAISE_MIN_REAL_GAP_SEC * 1000
  ) {
    return false;
  }
  if (
    kind === 'economy' &&
    (rt.lastEconomyBannerAtMs || 0) > 0 &&
    now - rt.lastEconomyBannerAtMs < cfg.ECONOMY_MIN_REAL_GAP_SEC * 1000
  ) {
    return false;
  }
  return true;
}

// --- 1. МИРОВАЯ ЭКОНОМИКА И СОБЫТИЯ ---

export function getMarketResourceMultiplier(resId) {
  const m = getState().market;
  const drift = m?.priceMultipliers?.[resId] ?? 1.0;
  const evMult = m?.activeEvent?.resourceMults?.[resId] ?? 1.0;
  const localMult = m?.localEvent?.resourceMults?.[resId] ?? 1.0;
  return clamp(drift * evMult * localMult, 0.42, 2.5);
}

export function getMarketResourceUnitCost(resId) {
  const cfg = CONFIG.WAREHOUSE.RESOURCES[resId];
  if (!cfg) return 10;
  return Math.max(1, Math.round(cfg.unitCost * getMarketResourceMultiplier(resId)));
}

export function getCompetitorFareMultiplier() {
  const m = getState().market;
  const fuelPassThrough = 1 + (getMarketResourceMultiplier('fuel') - 1) * 0.45;
  const drift = m?.competitorDrift ?? 1.0;
  const evMult = m?.activeEvent?.competitorMult ?? 1.0;
  const localMult = m?.localEvent?.competitorMult ?? 1.0;
  return clamp(fuelPassThrough * drift * evMult * localMult, 0.70, 1.72);
}

export function getCompetitorOffsetPercent() {
  return Math.round((getCompetitorFareMultiplier() - 1) * 100);
}

export function getActiveEventDemandMultiplier(orderClass = null) {
  const state = getState();
  const ev = state.market?.activeEvent;
  const localEv = state.market?.localEvent;
  let mult = (ev?.demandMult ?? 1.0) * (localEv?.demandMult ?? 1.0);
  if (orderClass && ev?.classDemandMult?.[orderClass]) {
    mult *= ev.classDemandMult[orderClass];
  }
  if (orderClass && localEv?.classDemandMult?.[orderClass]) {
    mult *= localEv.classDemandMult[orderClass];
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

function buildEconomyBannerPayload(ev, scope = 'world') {
  const chips = [];
  const resNames = {
    fuel: ['⛽ ГСМ', '⛽ Fuel'],
    energy: ['⚡ EV', '⚡ Power'],
    parts: ['🔧 Запчасти', '🔧 Parts'],
    tires: ['🛞 Шины', '🛞 Tires'],
    oil: ['🛢️ Масло', '🛢️ Oil'],
    chem: ['🧽 Химия', '🧽 Wash'],
    provisions: ['☕ Кафе', '☕ Food']
  };
  for (const [resId, val] of Object.entries(ev.resourceMults || {})) {
    const pct = Math.round((val - 1) * 100);
    if (pct === 0) continue;
    const lbl = L(resNames[resId]?.[0] || resId, resNames[resId]?.[1] || resId);
    chips.push({
      text: `${lbl} ${pct > 0 ? `+${pct}%` : `${pct}%`}`,
      good: pct < 0
    });
  }
  if (ev.competitorMult && Math.round((ev.competitorMult - 1) * 100) !== 0) {
    const pct = Math.round((ev.competitorMult - 1) * 100);
    chips.push({
      text: `${L('🚕 Конкуренты', '🚕 Rivals')} ${pct > 0 ? `+${pct}%` : `${pct}%`}`,
      good: pct > 0
    });
  }
  if (ev.demandMult && Math.round((ev.demandMult - 1) * 100) !== 0) {
    const pct = Math.round((ev.demandMult - 1) * 100);
    chips.push({
      text: `${L('📈 Спрос', '📈 Demand')} ${pct > 0 ? `+${pct}%` : `${pct}%`}`,
      good: pct > 0
    });
  }

  let actionTab = 'pricing';
  let actionTipRu = 'Проверьте тарифы во вкладке «Компания → Тарифы».';
  let actionTipEn = 'Check tariffs in Company → Pricing.';
  if (ev.kind === 'deal' && Object.keys(ev.resourceMults || {}).length > 0) {
    actionTab = 'warehouse';
    actionTipRu = 'Скидка на ресурсы — выгодно пополнить Склад сейчас!';
    actionTipEn = 'Discount window — great time to stock Warehouse now!';
  } else if (ev.kind === 'crisis' && (ev.resourceMults?.fuel || 1) > 1.15) {
    actionTab = 'pricing';
    actionTipRu = 'Расходы выросли — поднимите тариф, чтобы не ездить в минус!';
    actionTipEn = 'Costs rose — raise your tariff to keep trip margin!';
  } else if (ev.kind === 'dumping') {
    actionTab = 'pricing';
    actionTipRu = 'Конкуренты демпингуют — снизьте тариф, иначе поток заказов просядет.';
    actionTipEn = 'Rivals cut rates — lower tariffs to hold demand.';
  } else if (ev.kind === 'boom') {
    actionTab = 'pricing';
    actionTipRu = 'Высокий спрос — можно смело приподнять тариф за км!';
    actionTipEn = 'Strong demand — raise tariff per km for extra margin!';
  }

  const durSec = CONFIG.MARKET.EVENT_BANNER_DURATION_SEC || 40;
  return {
    id: ev.id,
    scope,
    kind: ev.kind,
    icon: ev.icon || (scope === 'world' ? '🌍' : '📊'),
    ru: ev.ru,
    en: ev.en,
    descRu: ev.descRu,
    descEn: ev.descEn,
    chips: chips.slice(0, 4),
    actionTab,
    actionTipRu,
    actionTipEn,
    remainingRealSec: durSec,
    totalRealSec: durSec
  };
}

export function dismissEconomyBanner() {
  const state = getState();
  if (!state.runtime.eventBanner) return;
  state.runtime.eventBanner = null;
  markPopupBannerClosed(state);
  emitEvent('economy_banner_changed', null);
}

export function tickEconomyBanner(realDtSec) {
  if (realDtSec <= 0) return;
  const state = getState();
  if (state.runtime?.activeMiniGame) return;
  const banner = state.runtime.eventBanner;
  if (!banner) return;
  if (state.runtime.activeTopNotification !== 'economy') return;
  banner.remainingRealSec = Math.max(0, banner.remainingRealSec - realDtSec);
  if (banner.remainingRealSec <= 0) {
    state.runtime.eventBanner = null;
    markPopupBannerClosed(state);
    emitEvent('economy_banner_changed', null);
  }
}

export function triggerLocalEconomyEvent(eventId = null, { showBanner = true } = {}) {
  const state = getState();
  const poolCfg = CONFIG.MARKET.LOCAL_EVENTS || [];
  if (poolCfg.length === 0) return null;
  const prevId = state.market.localEvent?.id || state.market.recentLog?.[0]?.id;
  let chosen = eventId ? poolCfg.find((e) => e.id === eventId) : null;
  if (!chosen) {
    const pool = poolCfg.filter((e) => e.id !== prevId);
    chosen = pool[Math.floor(Math.random() * pool.length)] || poolCfg[0];
  }

  state.market.localEvent = {
    ...chosen,
    remainingHours: chosen.durationHours
  };
  state.market.recentLog = [
    {
      id: chosen.id,
      ru: chosen.ru,
      en: chosen.en,
      descRu: chosen.descRu,
      descEn: chosen.descEn,
      kind: chosen.kind,
      day: state.gameTime.day
    },
    ...(state.market.recentLog || []).slice(0, 5)
  ];

  if (showBanner) {
    const banner = buildEconomyBannerPayload(chosen, 'local');
    state.runtime.eventBanner = banner;
    state.runtime.lastEconomyBannerAtMs = Date.now();
    playSfx(chosen.kind === 'crisis' || chosen.kind === 'dumping' ? 'warning' : 'order_new');
  emitEvent('economy_banner_started', banner);
  }
  forEachUnlockedPark(() => {
    if (getState().pricing?.autoAdjustMarket) autoAdjustTariffsToMarket({ silent: true });
  });
  emitEvent('market_changed', state.market);
  return state.market.localEvent;
}

export function triggerWorldMarketEvent(eventId = null, { showBanner = true } = {}) {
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
      descRu: chosen.descRu,
      descEn: chosen.descEn,
      kind: chosen.kind,
      day: state.gameTime.day
    },
    ...(state.market.recentLog || []).slice(0, 5)
  ];

  const isNegative = chosen.kind === 'crisis' || chosen.kind === 'dumping';
  if (showBanner) {
    const banner = buildEconomyBannerPayload(chosen, 'world');
    state.runtime.eventBanner = banner;
    state.runtime.lastEconomyBannerAtMs = Date.now();
    playSfx(isNegative ? 'warning' : 'order_new');
    emitEvent('economy_banner_started', banner);
  }

  emitEvent('market_event_started', state.market.activeEvent);
  forEachUnlockedPark(() => {
    if (getState().pricing?.autoAdjustMarket) autoAdjustTariffsToMarket({ silent: true });
  });
  emitEvent('market_changed', state.market);
  return state.market.activeEvent;
}

export function buildWorldEconomySnapshot() {
  const state = getState();
  const m = state.market;
  const resources = Object.values(CONFIG.WAREHOUSE.RESOURCES).map((res) => {
    const curMult = getMarketResourceMultiplier(res.id);
    const prevBase = m.prevPriceMultipliers?.[res.id] ?? 1.0;
    const curBase = m.priceMultipliers?.[res.id] ?? 1.0;
    const trend = curBase - prevBase > 0.03 ? 'up' : curBase - prevBase < -0.03 ? 'down' : 'flat';
    return {
      id: res.id,
      ru: res.ru,
      en: res.en,
      unitRu: res.unitRu,
      unitEn: res.unitEn,
      unitCost: getMarketResourceUnitCost(res.id),
      pct: Math.round((curMult - 1) * 100),
      trend
    };
  });

  return {
    activeEvent: m.activeEvent ? { ...m.activeEvent } : null,
    localEvent: m.localEvent ? { ...m.localEvent } : null,
    competitorPct: getCompetitorOffsetPercent(),
    resources,
    outlookRu: m.dailyOutlookRu || 'Рынок стабилен.',
    outlookEn: m.dailyOutlookEn || 'Market steady.',
    recentLog: m.recentLog || []
  };
}

export function rollMidnightMarketHeadline(newDay) {
  const state = getState();
  const m = state.market;
  m.prevPriceMultipliers = { ...m.priceMultipliers };

  // В начале каждого дня освежаем прогноз и при отсутствии активного события с шансом 35% запускаем новое мировое событие (без всплывающего баннера поверх Итогов дня)
  if (!m.activeEvent && Math.random() < 0.35) {
    triggerWorldMarketEvent(null, { showBanner: false });
  }

  const ev = m.activeEvent;
  if (ev) {
    m.dailyOutlookRu = `${ev.ru}: ${ev.descRu}`;
    m.dailyOutlookEn = `${ev.en}: ${ev.descEn}`;
  } else {
    const compPct = getCompetitorOffsetPercent();
    m.dailyOutlookRu =
      compPct > 8
        ? `Конкуренты держат тарифы на +${compPct}% выше базовых — отличный шанс забрать заказы.`
        : compPct < -6
          ? `Агрегаторы демпингуют (${compPct}%). Снизьте тарифы или удерживайте рейтинг VIP.`
          : `День #${newDay}: спокойный баланс цен на ГСМ и спроса в городе.`;
    m.dailyOutlookEn =
      compPct > 8
        ? `Rivals hold fares +${compPct}% above base — great opportunity to capture order flow.`
        : compPct < -6
          ? `Rivals are cutting fares (${compPct}%). Lower tariffs or focus on VIP rating.`
          : `Day #${newDay}: balanced fuel prices and steady city demand.`;
  }
  return buildWorldEconomySnapshot();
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

  if (m.localEvent) {
    m.localEvent.remainingHours -= dtGameHours;
    if (m.localEvent.remainingHours <= 0) {
      m.localEvent = null;
      changed = true;
    }
  }

  m.nextLocalEventHours = (m.nextLocalEventHours ?? 12.0) - dtGameHours;
  if (m.nextLocalEventHours <= 0) {
    if (!m.localEvent) {
      if (canSpawnPopupNotification('economy')) {
        m.nextLocalEventHours = randomRange(
          CONFIG.MARKET.LOCAL_EVENT_COOLDOWN_MIN_H || 18,
          CONFIG.MARKET.LOCAL_EVENT_COOLDOWN_MAX_H || 30
        );
        triggerLocalEconomyEvent();
      } else {
        m.nextLocalEventHours = 1.5;
      }
    } else {
      m.nextLocalEventHours = randomRange(
        CONFIG.MARKET.LOCAL_EVENT_COOLDOWN_MIN_H || 18,
        CONFIG.MARKET.LOCAL_EVENT_COOLDOWN_MAX_H || 30
      );
    }
  }

  m.nextDriftInHours -= dtGameHours;
  if (m.nextDriftInHours <= 0) {
    m.nextDriftInHours = CONFIG.MARKET.DRIFT_INTERVAL_HOURS;
    m.prevPriceMultipliers = { ...m.priceMultipliers };
    for (const resId of Object.keys(m.priceMultipliers)) {
      const cur = m.priceMultipliers[resId] ?? 1.0;
      const pulled = cur + (1.0 - cur) * 0.25 + randomRange(-0.14, 0.14);
      m.priceMultipliers[resId] = Math.round(clamp(pulled, 0.78, 1.32) * 100) / 100;
    }
    const curComp = m.competitorDrift ?? 1.0;
    m.competitorDrift = Math.round(
      clamp(curComp + (1.0 - curComp) * 0.28 + randomRange(-0.07, 0.07), 0.88, 1.16) * 100
    ) / 100;
    changed = true;
  }

  m.nextEventInHours -= dtGameHours;
  if (m.nextEventInHours <= 0) {
    if (!m.activeEvent) {
      if (canSpawnPopupNotification('economy')) {
        m.nextEventInHours = randomRange(CONFIG.MARKET.EVENT_MIN_GAP_HOURS, CONFIG.MARKET.EVENT_MAX_GAP_HOURS);
        triggerWorldMarketEvent();
        return;
      }
      m.nextEventInHours = 2.0;
    } else {
      m.nextEventInHours = randomRange(CONFIG.MARKET.EVENT_MIN_GAP_HOURS, CONFIG.MARKET.EVENT_MAX_GAP_HOURS);
    }
  }

  if (changed) {
    forEachUnlockedPark(() => {
      if (getState().pricing?.autoAdjustMarket) autoAdjustTariffsToMarket({ silent: true });
    });
    emitEvent('market_changed', m);
  }
}

// --- 2. ВЗАИМОДЕЙСТВИЯ С ПОСТРОЙКАМИ ---

export function hasCafeSupplies() {
  return getCafeBonuses().stocked;
}

export function setRoadsideReservePct(pct) {
  const state = getState();
  state.plotOps.roadsideReservePct = clamp(Math.round(pct), 0, 80);
  emitEvent('plot_ops_changed', state.plotOps);
}

export function toggleSeasonalTireOrder() {
  const state = getState();
  state.plotOps.seasonalTireOrder = !state.plotOps.seasonalTireOrder;
  playSfx('click');
  pushFloatingFeedback({
    text: state.plotOps.seasonalTireOrder
      ? L('Сезонный приказ на переобувку ВКЛ', 'Seasonal tire swap order ON')
      : L('Сезонный приказ на переобувку ВЫКЛ', 'Seasonal tire swap order OFF'),
    color: state.plotOps.seasonalTireOrder ? '#4ade80' : '#94a3b8'
  });
  emitEvent('plot_ops_changed', state.plotOps);
}

export function setPromoPlazaFocus(mode) {
  const state = getState();
  if ((state.zones.promo_plaza?.level || 0) < 1) {
    return { ok: false, reason: L('Сначала постройте Медиа-башню', 'Build Media Tower first') };
  }
  const valid = CONFIG.PLOT_OPS.PROMO_MODES.find((m) => m.id === mode);
  if (!valid) return { ok: false, reason: L('Неверный режим', 'Invalid mode') };

  state.plotOps.promoFocus = valid.id;
  playSfx('click');
  pushFloatingFeedback({
    text: `${L('Акцент рекламы:', 'Promo focus:')} ${L(valid.ru, valid.en)}`,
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
    text: L('Взят корпоративный контракт!', 'Corporate contract started!'),
    subtext: `${L(offer.ru, offer.en)} (+${formatNumber(offer.reward)} ${getCurrencySymbol()})`,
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
      text: `+${formatNumber(reward)} ${getCurrencySymbol()}!`,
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

  if ((po.tireSeasonGraceHours || 0) > 0) {
    po.tireSeasonGraceHours = Math.max(0, po.tireSeasonGraceHours - dtGameHours);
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
          text: L('Время корпоративного контракта истекло', 'Corporate contract expired'),
          color: '#f87171'
        });
        emitEvent('plot_ops_changed', po);
      }
    }
  }
}

// --- 3. КОНТРОЛЬ ДИРЕКТОРА (ЖЁСТКИЙ АНТИ-AFK: ДИСЦИПЛИНА, ИНЦИДЕНТЫ И ЗАМОРОЗКА АГРЕГАТОРА) ---

export function triggerDirectorIncident() {
  const state = getState();
  const dir = state.director;
  if (!dir || dir.activeIncident) return null;

  const list = CONFIG.DIRECTOR.INCIDENTS;
  const tpl = list[Math.floor(Math.random() * list.length)];
  state.runtime.lastIncidentAtMs = Date.now();
  dir.activeIncident = {
    id: generateId('inc'),
    templateId: tpl.id,
    ru: tpl.ru,
    en: tpl.en,
    descRu: tpl.descRu,
    descEn: tpl.descEn,
    choices: tpl.choices,
    remainingSec: CONFIG.DIRECTOR.INCIDENT_TIMER_REAL_SEC,
    totalSec: CONFIG.DIRECTOR.INCIDENT_TIMER_REAL_SEC
  };

  playSfx('warning');
  emitEvent('director_changed', dir);
  return dir.activeIncident;
}

export function resolveDirectorIncident(choiceIndex) {
  const state = getState();
  const dir = state.director;
  const inc = dir?.activeIncident;
  if (!inc) return { ok: false };

  const choice = inc.choices?.[choiceIndex];
  if (!choice) return { ok: false };

  dir.activeIncident = null;
  dir.ignoredCount = 0;
  markPopupBannerClosed(state);

  if (choice.money) {
    const cat = choice.money > 0 ? 'bonus' : 'fines';
    const delta = choice.money < 0 ? -Math.min(state.money, Math.abs(choice.money)) : choice.money;
    if (delta !== 0) adjustMoney(delta, cat, { incident: inc.templateId });
  }
  if (choice.rating) {
    if (choice.rating < 0) applyDirectRatingPenalty(Math.abs(choice.rating));
    else state.parkRating = clamp(Math.round((state.parkRating + choice.rating) * 100) / 100, 1.0, 5.0);
  }
  if (choice.fuelLoss && state.warehouse?.stock) {
    state.warehouse.stock.fuel = Math.max(0, Math.round((state.warehouse.stock.fuel - choice.fuelLoss) * 10) / 10);
  }

  playSfx('click');
  pushFloatingFeedback({
    text: L(inc.ru, inc.en),
    subtext: L(choice.ru, choice.en),
    color: (choice.money || 0) >= 0 && (choice.rating || 0) >= 0 ? '#4ade80' : '#fbbf24'
  });
  emitEvent('director_changed', dir);
  return { ok: true };
}

export function unfreezeAggregatorByDirector() {
  const state = getState();
  const dir = state.director;
  if (!dir?.aggregatorFrozen) return { ok: false };

  const fine = Math.min(state.money, CONFIG.DIRECTOR.UNFREEZE_FINE);
  if (fine > 0) adjustMoney(-fine, 'fines', { reason: 'aggregator_unfreeze' });
  dir.aggregatorFrozen = false;
  dir.ignoredCount = 0;
  markPopupBannerClosed(state);
  playSfx('service_done');
  pushFloatingFeedback({
    text: L('Доступ к агрегатору восстановлен!', 'Aggregator access restored!'),
    subtext: fine > 0 ? `−${formatNumber(fine)} ${getCurrencySymbol()}` : '',
    color: '#4ade80'
  });
  emitEvent('director_changed', dir);
  return { ok: true };
}

export function tickDirectorControl(realDtSec, dtGameHours) {
  const state = getState();
  if (state.runtime?.activeMiniGame) return;
  const dir = state.director;
  if (!dir) return;

  // 1. Падение дисциплины при бездействии > 2.5 реальных минут
  const dCfg = CONFIG.DIRECTOR;
  dir.idleRealSec += realDtSec;
  if (dir.idleRealSec > dCfg.IDLE_GRACE_REAL_SEC) {
    const over = dir.idleRealSec - dCfg.IDLE_GRACE_REAL_SEC;
    const t = clamp(over / dCfg.IDLE_FULL_DECAY_SEC, 0, 1);
    const nextDisc = Math.round((1.0 - t * (1.0 - dCfg.MIN_DISCIPLINE)) * 100) / 100;
    if (nextDisc !== dir.discipline) {
      dir.discipline = nextDisc;
      emitEvent('director_changed', dir);
    }
  }

  // 2. Срочный инцидент директора с таймером реального времени
  if (dir.activeIncident) {
    if (state.runtime.activeTopNotification === 'incident') {
      dir.activeIncident.remainingSec -= realDtSec;
      if (dir.activeIncident.remainingSec <= 0) {
        dir.activeIncident = null;
        dir.ignoredCount = (dir.ignoredCount || 0) + 1;
        markPopupBannerClosed(state);
        applyDirectRatingPenalty(0.08);
        playSfx('warning');
        pushFloatingFeedback({
          text: L(`Пропущен инцидент (${dir.ignoredCount}/${dCfg.MAX_IGNORED_BEFORE_FREEZE})!`, `Missed incident (${dir.ignoredCount}/${dCfg.MAX_IGNORED_BEFORE_FREEZE})!`),
          color: '#ef4444'
        });
        if (dir.ignoredCount >= dCfg.MAX_IGNORED_BEFORE_FREEZE) {
          dir.aggregatorFrozen = true;
          pushFloatingFeedback({
            text: L('АГРЕГАТОР ЗАМОРОЖЕН ИЗ-ЗА ПРОГУЛА ДИРЕКТОРА!', 'AGGREGATOR FROZEN — DIRECTOR ABSENT!'),
            color: '#ef4444'
          });
        }
        emitEvent('director_changed', dir);
      }
    }
  } else if (dtGameHours > 0 && (state.lifetimeStats.totalTripsCompleted || 0) >= 2) {
    dir.nextIncidentInHours -= dtGameHours;
    if (dir.nextIncidentInHours <= 0) {
      if (canSpawnPopupNotification('incident')) {
        dir.nextIncidentInHours = randomRange(dCfg.INCIDENT_MIN_HOURS, dCfg.INCIDENT_MAX_HOURS);
        triggerDirectorIncident();
      } else {
        dir.nextIncidentInHours = 0.75;
      }
    }
  }
}

// --- 4. ТРЕБОВАНИЯ ПОВЫШЕНИЯ ЗАРПЛАТЫ ---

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
      currentWage: Math.round(d.salaryPerHour || d.baseSalaryPerHour || CONFIG.DRIVERS.BASE_HOURLY_SALARY)
    });
  }

  if (pool.length === 0) return null;
  const target = kind && targetId ? pool.find((p) => p.kind === kind && p.targetId === targetId) : pool[Math.floor(Math.random() * pool.length)];
  if (!target) return null;

  const cfgR = CONFIG.RAISE_DEMANDS;
  const raisePct = Math.floor(randomRange(cfgR.RAISE_MIN_PCT, cfgR.RAISE_MAX_PCT + 1));
  const requestedWage = Math.max(target.currentWage + 15, Math.round(target.currentWage * (1 + raisePct / 100)));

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
  state.runtime.lastRaiseAtMs = Date.now();
  playSfx('warning');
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
      drv.baseSalaryPerHour = Math.round((drv.baseSalaryPerHour || CONFIG.DRIVERS.BASE_HOURLY_SALARY) * (1 + demand.raisePct / 100));
      drv.currentStamina = clamp((drv.currentStamina || 0) + 1.5, 0, drv.staminaMax || 10);
      emitEvent('drivers_changed', { action: 'raise', driver: drv });
    }
  }

  markPopupBannerClosed(state);
  playSfx('service_done');
  pushFloatingFeedback({
    text: `${demand.name} — ${L('ставка повышена', 'raise approved')} (+${demand.raisePct}%)`,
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
      if (onTrip) drv.pendingQuit = true;
      else removeDriver(drv.id);
    }
  }

  markPopupBannerClosed(state);
  playSfx('warning');
  pushFloatingFeedback({
    text: `${demand.name} ${timedOut ? L('уволился без ответа!', 'quit (no response)!') : L('уволился из-за зарплаты!', 'quit over pay!')}`,
    color: '#ef4444'
  });
  emitEvent('raise_demands_changed', state.raiseDemands);
  return { ok: true, resigned: true, demand };
}

export function tickRaiseDemands(realDtSec) {
  if (realDtSec <= 0 || isBackgroundSim()) return;
  const state = getState();
  if (state.runtime?.activeMiniGame) return;
  const rt = getParkRt();

  for (let i = state.raiseDemands.length - 1; i >= 0; i -= 1) {
    if (state.runtime.activeTopNotification !== 'raise') continue;
    const d = state.raiseDemands[i];
    d.remainingSec -= realDtSec;
    if (d.remainingSec <= 0) {
      rejectRaiseDemand(d.id, { timedOut: true });
    }
  }

  if (state.raiseDemands.length >= CONFIG.RAISE_DEMANDS.MAX_ACTIVE) {
    rt.raiseAcc = 0;
    return;
  }

  const eligibleTime =
    state.gameTime.day >= CONFIG.RAISE_DEMANDS.MIN_DAY &&
    (state.lifetimeStats.totalTripsCompleted || 0) >= CONFIG.RAISE_DEMANDS.MIN_TRIPS;
  if (!eligibleTime) return;

  rt.raiseAcc = (rt.raiseAcc || 0) + realDtSec;
  const interval = CONFIG.RAISE_DEMANDS.CHECK_INTERVAL_SEC;
  if (rt.raiseAcc < interval) return;
  if (!canSpawnPopupNotification('raise')) {
    rt.raiseAcc = Math.max(0, interval - 25);
    return;
  }
  rt.raiseAcc = 0;

  const commPressure = (state.pricing?.parkCommission || 22) > 26 ? 0.14 : 0.04;
  const cafeReduction = hasCafeSupplies() ? 1 - CONFIG.PLOT_OPS.CAFE_RAISE_REDUCTION : 1.0;
  const chance = clamp((0.10 + commPressure) * cafeReduction, 0.03, 0.28);
  if (Math.random() < chance) {
    triggerRaiseDemandForTarget();
  }
}

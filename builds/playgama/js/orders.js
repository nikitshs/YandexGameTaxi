// js/orders.js
// Генерация заказов, 2-сменный Оператор эфира с отлучками, дисциплина директора,
// проверка сезонных шин (5-мин штраф на СТО) и оценки пассажиров

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  getCarById,
  getCarDisplayName,
  getCityFareScale,
  isBackgroundSim,
  getParkRt,
  removeDriver,
  updateCar,
  addOrder,
  removeOrder,
  setOrderSpawnTimer,
  addActiveTrip,
  removeActiveTrip,
  setActiveMiniGame,
  tickAggregatorTimers,
  adjustMoney,
  pushPassengerRating,
  applyDirectRatingPenalty,
  incrementDailyTripCounters,
  pushFloatingFeedback,
  emitEvent,
  computeOverallCondition,
  getRushComboMultiplier,
  bumpRushCombo,
  isFeatureUnlocked
} from './state.js';
import { L, getLang } from './i18n.js';
import {
  getCurrentPeriodConfig,
  getCurrentSeasonConfig,
  getCombinedDemandMultiplier,
  getTimeFareMultiplier,
  isNightPeriod
} from './time.js';
import { getTotalRevenueMultiplier, formatRubles } from './economy.js';
import {
  checkCarReadyForTrip,
  isElectricCar,
  isExclusiveCar,
  getExclusiveStars,
  isHelicopter,
  evaluateTireSeasonFit,
  applyTripStepWearToCar,
  doesCarNeedBaseService,
  getAccidentRepairDurationSec
} from './cars.js';
import {
  getDriverAssignedToCar,
  isDriverTired,
  getDriverSpeedFactor,
  isDriverAvailableForDispatch,
  getDriverBreakLabel,
  calculateDriverAccidentChance,
  isDriverAccidentProne
} from './drivers.js';
import {
  getZoneLevel,
  getActiveShiftStatus,
  getMedStationBonuses,
  getTowingDepotBonuses,
  getCityUniqueBonuses
} from './buildings.js';
import { getResourceQualityScore } from './warehouse.js';
import {
  getClassFarePriceMultiplier,
  getPricingDemandMultiplier,
  getParkTakeRateForTrip,
  getPricingRatingDelta,
  getMarketingBonuses,
  hasResearch,
  applyTripAutoLoanDeduction
} from './tycoon.js';
import { checkAllAchievements } from './tasks.js';
import { playSfx } from './audio.js';
import { isDriverSuspendedByFines, calculateDriverTip, rollAndIssueFineForTrip } from './fines.js';
import {
  getActiveEventDemandMultiplier,
  getCompetitorFareMultiplier,
  getMarketResourceMultiplier,
  recordTripForCorporateTender
} from './market.js';

let rideModeBag = [];

function pickNextRideMiniGameMode(lastMode) {
  if (rideModeBag.length === 0) {
    rideModeBag = ['slalom', 'trunk', 'traffic', 'parking', 'navigator'];
    for (let i = rideModeBag.length - 1; i > 0; i -= 1) {
      const j = randomInt(0, i);
      [rideModeBag[i], rideModeBag[j]] = [rideModeBag[j], rideModeBag[i]];
    }
    if (rideModeBag[0] === lastMode) {
      [rideModeBag[0], rideModeBag[rideModeBag.length - 1]] = [rideModeBag[rideModeBag.length - 1], rideModeBag[0]];
    }
  }
  return rideModeBag.shift();
}

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function randomInt(min, max) {
  return Math.floor(randomRange(min, max + 1));
}

export function getMaxOrderQueueSize() {
  const hubLvl = getZoneLevel('dispatch_hub');
  return CONFIG.ORDERS.BASE_MAX_QUEUE_SIZE + (CONFIG.ZONES.dispatch_hub.extraQueue[hubLvl] || 0);
}

export function getOrderClassConfig(orderClass) {
  return CONFIG.ORDERS.CLASSES[orderClass] || CONFIG.ORDERS.CLASSES.economy;
}

export function getParkRatingFareMultiplier(parkRating = getState().parkRating) {
  const rCfg = CONFIG.ORDERS.RATING;
  return clamp(0.8 + (parkRating - 3) * 0.1, rCfg.FARE_MULT_MIN, rCfg.FARE_MULT_MAX);
}

export function getParkRatingDemandFactor(parkRating = getState().parkRating) {
  const rCfg = CONFIG.ORDERS.RATING;
  return clamp((parkRating - 2.5) / 2.5, rCfg.DEMAND_FACTOR_MIN, rCfg.DEMAND_FACTOR_MAX);
}

export function isVipUnlocked() {
  return getState().parkRating >= CONFIG.ORDERS.RATING.VIP_THRESHOLD;
}

export function isAutoDispatchUnlocked() {
  return getActiveShiftStatus('dispatcher').isHired;
}

export function isAutoDispatchActive() {
  const st = getActiveShiftStatus('dispatcher');
  return st.isAvailable && getState().settings.autoAssignOrders !== false;
}

export function estimateOrderDurationSec(distanceKm, speedFactor = 1.14, isHeli = false) {
  const baseSec = CONFIG.ORDERS.BASE_TRIP_SEC || 4.0;
  const raw = ((baseSec + distanceKm * CONFIG.ORDERS.REAL_SEC_PER_KM) / Math.max(0.5, speedFactor)) * (isHeli ? 0.62 : 1.0);
  return Math.max(7.5, Math.round(raw * 10) / 10);
}

const CLASS_RANK = Object.freeze({ economy: 1, comfort: 2, comfort_plus: 2, electro: 3, business: 4, exclusive: 5, heli: 6 });

export function canCarTakeOrderClass(car, order) {
  if (!car || !order) return { allowed: false, reason: L('Некорректные данные', 'Invalid data') };

  if (order.orderClass === 'heli') {
    return isHelicopter(car)
      ? { allowed: true, upgraded: false, reason: '' }
      : { allowed: false, reason: L('Для Авиа VIP заказа нужен вертолёт 🚁', 'Heli VIP order requires a helicopter 🚁') };
  }
  if (isHelicopter(car)) {
    if (order.isVip || order.orderClass === 'business') {
      return { allowed: true, upgraded: true, reason: '' };
    }
    return { allowed: false, reason: L('Вертолёт выполняет только Авиа VIP и VIP заказы 🚁', 'Helicopter takes Heli VIP & VIP orders 🚁') };
  }

  const carRank = CLASS_RANK[car.class] || 1;
  const orderRank = CLASS_RANK[order.orderClass] || 1;

  if (order.isVip && carRank < 2) {
    return { allowed: false, reason: L('VIP доступен для Комфорт, Бизнес и Электро EV', 'VIP requires Comfort, Business or EV') };
  }
  if (order.isVip && car.class === 'comfort' && (
    car.condition < CONFIG.CARS.THRESHOLDS.COMFORT_PLUS_MIN_CONDITION ||
    car.cleanliness < CONFIG.CARS.THRESHOLDS.COMFORT_PLUS_MIN_CLEANLINESS
  )) {
    return { allowed: false, reason: L('Для VIP нужна чистота ≥60% и исправность ≥65%', 'VIP needs ≥60% clean & ≥65% condition') };
  }

  if (order.orderClass === 'comfort_plus' && car.class === 'comfort' && (
    car.condition < CONFIG.CARS.THRESHOLDS.COMFORT_PLUS_MIN_CONDITION ||
    car.cleanliness < CONFIG.CARS.THRESHOLDS.COMFORT_PLUS_MIN_CLEANLINESS
  )) {
    return { allowed: false, reason: L('Нужна чистота ≥60% и исправность ≥65%', 'Needs ≥60% clean & ≥65% condition') };
  }

  if (carRank >= orderRank) {
    const isExact = car.class === order.orderClass || (order.orderClass === 'comfort_plus' && car.class === 'comfort');
    return { allowed: true, upgraded: !isExact && carRank > orderRank, reason: '' };
  }

  switch (order.orderClass) {
    case 'comfort':
      return { allowed: false, reason: L('Нужен класс Комфорт или выше', 'Needs Comfort or higher') };
    case 'comfort_plus':
      return { allowed: false, reason: L('Нужен ухоженный Комфорт / EV / Бизнес', 'Needs clean Comfort, EV or Business') };
    case 'electro':
      return { allowed: false, reason: L('Нужен электромобиль (Электро EV)', 'Requires Electro EV taxi') };
    case 'business':
      return { allowed: false, reason: L('Нужен класс Бизнес', 'Requires Business class') };
    case 'exclusive':
      return { allowed: false, reason: L('Нужен класс ★ Эксклюзив', 'Requires ★ Exclusive car') };
    default:
      return { allowed: false, reason: L('Неизвестный тариф', 'Unknown tariff') };
  }
}

export function findEligibleCrewForOrder(order, { allowPlayer = true } = {}) {
  const state = getState();
  const candidates = [];

  for (const car of state.cars) {
    if (!checkCarReadyForTrip(car).ready) continue;
    if (!canCarTakeOrderClass(car, order).allowed) continue;

    const driver = car.isAutonomous
      ? { id: 'ai_pilot', name: 'WayBot AI', isPlayer: false, skill: 5, politeness: 5, speed: 5, isAutonomous: true }
      : getDriverAssignedToCar(car.id, allowPlayer);
    if (!driver) continue;
    if (!driver.isPlayer && !driver.isAutonomous && !isDriverAvailableForDispatch(driver)) continue;
    if (!driver.isPlayer && !driver.isAutonomous && isDriverSuspendedByFines(driver.id)) continue;

    candidates.push({ car, driver });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const exactA = a.car.class === order.orderClass ? 80 : 0;
    const exactB = b.car.class === order.orderClass ? 80 : 0;
    const scoreA = exactA + a.car.cleanliness + a.car.condition + (a.driver.politeness || 3) * 10;
    const scoreB = exactB + b.car.cleanliness + b.car.condition + (b.driver.politeness || 3) * 10;
    return scoreB - scoreA;
  });
  return candidates[0];
}

export function checkOrderAcceptability(order) {
  const state = getState();
  if (state.upkeepHalted) {
    return { ok: false, reason: L('Парк остановлен из-за долга', 'Fleet halted due to unpaid upkeep') };
  }
  if (state.director?.aggregatorFrozen) {
    return { ok: false, reason: L('Агрегатор заморожен (верните контроль)', 'Aggregator frozen by director alert') };
  }

  const crew = findEligibleCrewForOrder(order, { allowPlayer: true });
  if (crew) return { ok: true, crew, reason: '' };

  const matchingCars = state.cars.filter((c) => canCarTakeOrderClass(c, order).allowed);
  if (matchingCars.length === 0) {
    const cls = getOrderClassConfig(order.orderClass);
    const targetCls = order.orderClass === 'comfort_plus' ? 'comfort' : order.orderClass;
    const catCar = (CONFIG.CARS.CATALOG || [])
      .filter((c) => c.carClass === targetCls)
      .sort((a, b) => (a.price || 0) - (b.price || 0))[0];
    return {
      ok: false,
      reason: L(`Нет подходящего авто «${cls.ru}»`, `No eligible ${cls.en} car`),
      quickFix: catCar
        ? { kind: 'buy_car', orderClass: targetCls, carKey: catCar.modelKey || catCar.id, cost: catCar.price || 0, label: L(`Купить ${cls.ru}`, `Buy ${cls.en}`) }
        : { kind: 'open_fleet', label: L('Открыть гараж', 'Open Fleet') }
    };
  }

  for (const car of matchingCars) {
    const ready = checkCarReadyForTrip(car);
    if (!ready.ready) {
      return {
        ok: false,
        reason: `${getCarDisplayName(car)}: ${ready.reason}`,
        quickFix: { kind: car.isBroken ? 'repair_car' : 'service_car', carId: car.id, label: L('В бокс', 'Send to Bay') }
      };
    }
    const drv = car.isAutonomous
      ? { id: 'ai_pilot', name: 'WayBot AI', isPlayer: false, skill: 5, politeness: 5, speed: 5 }
      : getDriverAssignedToCar(car.id, true);
    if (!drv) {
      return {
        ok: false,
        reason: L('Нет водителя на смене (выйдите на линию)', 'No driver on shift (go online)'),
        quickFix: { kind: 'hire_driver', carId: car.id, cost: Math.round((CONFIG.DRIVERS.HIRE_COST_PER_SKILL || 95) * 3), label: L('Нанять водителя', 'Hire Driver') }
      };
    }
    if (!drv.isPlayer && !isDriverAvailableForDispatch(drv)) {
      const brLbl = getDriverBreakLabel(drv) || L('отдыхает', 'is resting');
      return { ok: false, reason: `${drv.name}: ${brLbl}` };
    }
    if (!drv.isPlayer && isDriverSuspendedByFines(drv.id)) {
      return {
        ok: false,
        reason: L(`${drv.name} отстранён (неоплаченные штрафы ГИБДД)`, `${drv.name} suspended (unpaid fines)`),
        quickFix: { kind: 'pay_fines', label: L('Оплатить штрафы', 'Pay Fines') }
      };
    }
  }
  return { ok: false, reason: L('Все экипажи заняты', 'All crews busy') };
}

function pickSpawnOrderClass() {
  const state = getState();
  if (state.lifetimeStats.totalTripsCompleted < 2 && state.cars.length === 1) {
    return 'economy';
  }

  const ownedClasses = new Set(state.cars.map((c) => c.class));
  const maxOwnedRank = state.cars.reduce((mx, c) => Math.max(mx, CLASS_RANK[c.class] || 1), 1);
  const hasHigherBait = state.orders.some((o) => o.orderClass !== 'heli' && (CLASS_RANK[o.orderClass] || 1) > maxOwnedRank);
  if (Math.random() < 0.78 && ownedClasses.size > 0) {
    const pool = [];
    if (ownedClasses.has('economy')) pool.push('economy', 'economy');
    if (ownedClasses.has('comfort')) pool.push('comfort', 'comfort', 'comfort_plus');
    if (ownedClasses.has('electro')) pool.push('electro', 'electro', 'comfort_plus');
    if (ownedClasses.has('business')) pool.push('business', 'business');
    if (ownedClasses.has('exclusive')) pool.push('exclusive');
    if (ownedClasses.has('heli')) pool.push('heli', 'heli');
    if (pool.length > 0) return pool[randomInt(0, pool.length - 1)];
  }

  const entries = Object.values(CONFIG.ORDERS.CLASSES);
  const evClassMults = state.market?.activeEvent?.classDemandMult || {};
  const localClassMults = state.market?.localEvent?.classDemandMult || {};
  const promoFocus = (state.zones.promo_plaza?.level || 0) >= 1 ? state.plotOps?.promoFocus || 'balanced' : 'balanced';

  const weighted = entries.map((e) => {
    let w = e.weight;
    const rank = CLASS_RANK[e.id] || 1;
    if (e.id === 'heli' && !ownedClasses.has('heli')) w = 0;
    else if (e.id === 'exclusive' && !ownedClasses.has('exclusive')) w = 0;
    else if (rank > maxOwnedRank && (hasHigherBait || rank > maxOwnedRank + 1)) w = 0;
    if (evClassMults[e.id]) w *= evClassMults[e.id];
    if (localClassMults[e.id]) w *= localClassMults[e.id];
    if (promoFocus !== 'balanced' && (promoFocus === e.id || (promoFocus === 'comfort' && e.id === 'comfort_plus'))) {
      w *= 1.6;
    }
    return { id: e.id, w };
  });

  const totalWeight = weighted.reduce((s, e) => s + e.w, 0);
  if (totalWeight <= 0) return 'economy';
  let roll = Math.random() * totalWeight;
  for (const e of weighted) {
    roll -= e.w;
    if (roll <= 0) return e.id;
  }
  return 'economy';
}

function computeNextOrderSpawnDelaySec() {
  const state = getState();
  const timeDemand = getCombinedDemandMultiplier();
  const ratingFactor = getParkRatingDemandFactor();
  const mkt = getMarketingBonuses().demandMultiplier;
  const priceDemand = getPricingDemandMultiplier();
  const eventDemand = getActiveEventDemandMultiplier();
  const discipline = state.director?.discipline ?? 1.0;
  const fleetVisibility = 1 + Math.min(2.8, (state.cars.length - 1) * 0.34);

  const baseSec = randomRange(CONFIG.ORDERS.SPAWN_INTERVAL_MIN_SEC, CONFIG.ORDERS.SPAWN_INTERVAL_MAX_SEC);
  return clamp(baseSec / Math.max(0.12, timeDemand * ratingFactor * mkt * priceDemand * eventDemand * discipline * fleetVisibility), 0.45, 26);
}

export function spawnSingleOrder({ silent = false, isFlash = false } = {}) {
  const state = getState();
  if (state.orders.length >= getMaxOrderQueueSize()) return null;
  if (state.aggregatorBlockRemainingSec > 0 || state.director?.aggregatorFrozen) return null;

  if (
    state.lifetimeStats.totalTripsCompleted >= CONFIG.INITIAL.NOVICE_TRIPS_COUNT &&
    state.parkRating < CONFIG.ORDERS.RATING.LOW_RATING_THRESHOLD &&
    Math.random() < CONFIG.ORDERS.RATING.LOW_RATING_BLOCK_CHANCE
  ) {
    return null;
  }

  const orderClass = pickSpawnOrderClass();
  const clsCfg = getOrderClassConfig(orderClass);
  const season = getCurrentSeasonConfig();
  const period = getCurrentPeriodConfig();
  const mkt = getMarketingBonuses();
  const hubLvl = getZoneLevel('dispatch_hub');
  const uniq = getCityUniqueBonuses();
  const hubVipBonus = (CONFIG.ZONES.dispatch_hub.vipBonus[hubLvl] || 0) + (uniq.vipBonus || 0);
  const contractVipBonus = hasResearch('vip_contracts') ? 0.1 : 0;

  const distanceKm = Math.max(2.0, Math.round(randomRange(clsCfg.minKm, clsCfg.maxKm) * season.distanceMultiplier * 10) / 10);

  const isHeliOrder = orderClass === 'heli';
  const canBeVip = isHeliOrder || (isVipUnlocked() && ['comfort_plus', 'business', 'electro', 'exclusive'].includes(orderClass));
  const vipChance = CONFIG.ORDERS.RATING.VIP_BASE_CHANCE + mkt.vipExtraChance + hubVipBonus + contractVipBonus;
  const isVip = isHeliOrder || orderClass === 'exclusive' || (canBeVip && Math.random() < vipChance);

  const dispShift = getActiveShiftStatus('dispatcher');
  const dispLvl = dispShift.isAvailable ? dispShift.level : 0;
  const dispBonus = 1 + (CONFIG.STAFF_ROLES.dispatcher.fareBonus[dispLvl] || 0);
  const highClsBonus =
    ['comfort', 'comfort_plus', 'business', 'heli'].includes(orderClass) ? 1 + (uniq.fareBonusHighClass || 0) : 1.0;
  const tariffMult = getClassFarePriceMultiplier(orderClass);
  const timeMult = getTimeFareMultiplier();
  const ratingMult = getParkRatingFareMultiplier();
  const vipMult = isFlash
    ? (CONFIG.ORDERS.FLASH_FARE_MULTIPLIER || 2.2)
    : (isVip && !isHeliOrder ? CONFIG.ORDERS.RATING.VIP_FARE_MULTIPLIER : 1.0);

  const rawFare = ((clsCfg.boardingFare || 0) + clsCfg.baseFarePerKm * distanceKm) * getCityFareScale();
  const baseFare = Math.round(rawFare * tariffMult * dispBonus * highClsBonus * timeMult * ratingMult * vipMult);

  const fromRuArr = isHeliOrder ? CONFIG.ORDERS.HELI_POINTS_RU : CONFIG.ORDERS.STREETS_FROM_RU;
  const fromEnArr = isHeliOrder ? CONFIG.ORDERS.HELI_POINTS_EN : CONFIG.ORDERS.STREETS_FROM_EN;
  const toRuArr = isHeliOrder ? CONFIG.ORDERS.HELI_POINTS_RU : CONFIG.ORDERS.STREETS_TO_RU;
  const toEnArr = isHeliOrder ? CONFIG.ORDERS.HELI_POINTS_EN : CONFIG.ORDERS.STREETS_TO_EN;
  const fromIdx = randomInt(0, fromRuArr.length - 1);
  let toIdx = randomInt(0, toRuArr.length - 1);
  if (fromRuArr[fromIdx] === toRuArr[toIdx]) toIdx = (toIdx + 1) % toRuArr.length;

  const isNightUnpleasant =
    isNightPeriod() && Math.random() < CONFIG.ORDERS.BASE_UNPLEASANT_CHANCE * period.unpleasantChanceMultiplier;

  const ttlSec = isFlash
    ? (CONFIG.ORDERS.FLASH_ORDER_TTL_SEC || 15)
    : (
      CONFIG.ORDERS.ORDER_TTL_SEC +
      (CONFIG.STAFF_ROLES.dispatcher.ttlBonusSec?.[dispLvl] || 0) +
      (uniq.ttlBonusSec || 0)
    );

  const fromRu = fromRuArr[fromIdx];
  const fromEn = fromEnArr[fromIdx % fromEnArr.length];
  const toRu = toRuArr[toIdx];
  const toEn = toEnArr[toIdx % toEnArr.length];

  const maxOwnedRank = state.cars.reduce((mx, c) => Math.max(mx, CLASS_RANK[c.class] || 1), 1);
  const isBaitHigherClass = orderClass !== 'heli' && (CLASS_RANK[orderClass] || 1) > maxOwnedRank;
  const order = {
    id: generateId('ord'),
    orderClass,
    isVip: isVip || isFlash,
    isFlash: Boolean(isFlash),
    isBaitHigherClass,
    isHeli: isHeliOrder,
    fromRu,
    fromEn,
    toRu,
    toEn,
    from: L(fromRu, fromEn),
    to: L(toRu, toEn),
    distanceKm,
    fare: isBaitHigherClass ? Math.round(baseFare * 2) : baseFare,
    ttlSec,
    maxTtlSec: ttlSec,
    isNightUnpleasant
  };

  if (addOrder(order, { silent }) && !silent) {
    playSfx('order_new');
  }
  return order;
}

export function acceptOrderById(orderId, { manualClick = false } = {}) {
  const state = getState();
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, reason: L('Заказ уже ушёл', 'Order expired') };

  const check = checkOrderAcceptability(order);
  if (!check.ok) return check;

  const { car, driver } = check.crew;
  const clsFit = canCarTakeOrderClass(car, order);
  removeOrder(orderId);

  const carTpl = CONFIG.CARS.CATALOG.find((m) => m.key === car.modelKey);
  const speedBonusMult = carTpl?.speedBonusPct ? 1 + carTpl.speedBonusPct / 100 : 1.0;
  const speedFactor = getDriverSpeedFactor(driver) * speedBonusMult * (hasResearch('gps_dispatch') ? 1.15 : 1.0);
  const isManualRide = false; // Western 3D cruise: cab drives visibly on street so player can tap for Nitro!
  const isFounderShift = Boolean(driver.isPlayer);
  const durationSec = estimateOrderDurationSec(order.distanceKm, speedFactor, Boolean(order.isHeli || isHelicopter(car)));
  const startedAlreadyOut = Boolean(car.inCity);
  const rideMode = null;

  updateCar(car.id, (c) => {
    c.status = 'on_trip';
    c.parkedAtHomeBay = false;
  });

  const trip = {
    id: generateId('trip'),
    order,
    carId: car.id,
    driverId: driver.id,
    driverSnapshot: {
      id: driver.id,
      name: driver.name,
      isPlayer: isFounderShift,
      skill: driver.skill,
      politeness: driver.politeness,
      speed: driver.speed,
      wasTiredAtStart: isDriverTired(driver)
    },
    isManualRide,
    isClassUpgrade: Boolean(clsFit.upgraded),
    rideMode,
    departedView: startedAlreadyOut,
    manualMistakes: 0,
    manualBonusMult: isFounderShift ? 1.5 : 1.0,
    elapsedSec: 0,
    durationSec,
    kmDrivenSoFar: 0,
    brokeDown: false,
    tirePenaltyBroke: false
  };

  addActiveTrip(trip);
  if (manualClick) {
    // Manual dispatch plays horn for ground cars (no overlap with engine_start/ev_chime)
    playSfx(isHelicopter(car) ? 'heli_rotor' : 'horn');
    bumpRushCombo();
  }

  return {
    ok: true,
    trip,
    awaitingDeparture: !startedAlreadyOut
  };
}

export function markTripDepartedView(tripId) {
  const state = getState();
  const trip = state.activeTrips.find((t) => t.id === tripId);
  if (!trip || trip.departedView) return false;
  trip.departedView = true;

  if (trip.isManualRide) {
    const rideMode = trip.rideMode || pickNextRideMiniGameMode(state.runtime.lastRideMiniGameMode);
    state.runtime.lastRideMiniGameMode = rideMode;
    setActiveMiniGame({
      kind: 'ride',
      rideMode,
      tripId: trip.id,
      carId: trip.carId,
      order: trip.order
    });
  }
  emitEvent('trips_changed', { action: 'departed', trip });
  return true;
}

export function completeManualRide(tripId, { mistakes = 0 } = {}) {
  const state = getState();
  const trip = state.activeTrips.find((t) => t.id === tripId);
  if (!trip) return false;
  const car = getCarById(trip.carId);

  if (state.runtime.activeMiniGame?.tripId === tripId) {
    setActiveMiniGame(null);
  }

  if (car) {
    const dtGameHours = Math.max(0.05, trip.order.distanceKm * 0.045 * (1 + mistakes * 0.12));
    const wearRes = applyTripStepWearToCar(car, trip.order.distanceKm, trip.driverSnapshot.skill, dtGameHours);
    if (wearRes.brokeNow) {
      trip.brokeDown = true;
      trip.tirePenaltyBroke = wearRes.tirePenaltyBroke;
    }
  }

  trip.manualMistakes = Math.max(0, Number(mistakes) || 0);
  trip.manualBonusMult = trip.manualMistakes >= 2 ? 1.2 : 1.5;
  finalizeTrip(trip);
  return true;
}

export function cancelManualRide(tripId) {
  const state = getState();
  const trip = removeActiveTrip(tripId);
  if (!trip) return false;
  updateCar(trip.carId, { status: 'idle', inCity: false, parkedAtHomeBay: false });
  if (state.orders.length < getMaxOrderQueueSize() && trip.order) {
    addOrder(trip.order, { silent: true });
  }
  if (state.runtime.activeMiniGame?.tripId === tripId) {
    setActiveMiniGame(null);
  }
  return true;
}

export function calculatePassengerScore({ car, driverSnapshot, order, brokeDown, manualMistakes = 0 }) {
  const r = CONFIG.ORDERS.RATING;
  let score = r.BASE_SCORE;
  const reasons = [];
  const tow = getTowingDepotBonuses();
  const med = getMedStationBonuses();

  if (brokeDown) {
    score -= r.PENALTY_BREAKDOWN * tow.breakdownPenaltyMult;
    reasons.push(L('поломка в пути', 'breakdown'));
  }

  if (car.cleanliness < CONFIG.CARS.THRESHOLDS.DIRTY_PENALTY_SEVERE) {
    score -= r.PENALTY_DIRTY_SEVERE;
    reasons.push(L('грязный салон', 'filthy cabin'));
  } else if (car.cleanliness < CONFIG.CARS.THRESHOLDS.DIRTY_PENALTY_MILD) {
    score -= r.PENALTY_DIRTY_MILD;
    reasons.push(L('пыльный кузов', 'dusty car'));
  }

  if (car.parts.engine < CONFIG.CARS.THRESHOLDS.ENGINE_PENALTY_CONDITION) {
    score -= r.PENALTY_LOW_ENGINE;
    reasons.push(L('шум мотора', 'engine rattle'));
  }

  if (!isHelicopter(car)) {
    const tireFit = evaluateTireSeasonFit(car.tires.type);
    if (tireFit.wrongSeason) {
      score -= r.PENALTY_WRONG_SEASON_TIRES;
      reasons.push(L('шины не по сезону', 'wrong season tires'));
    }
  }

  score += r.POLITENESS_FACTOR * ((driverSnapshot.politeness - 3) / 2);
  score += ((driverSnapshot.skill || 3) - 3) * 0.16;
  if (isElectricCar(car)) score += r.EV_ECO_BONUS;
  if (hasResearch('driver_academy')) score += 0.2;
  score += med.ratingBonus || 0;

  // Бонус/штраф качества расходников со склада
  const avgQuality = (getResourceQualityScore(isElectricCar(car) ? 'energy' : 'fuel') + getResourceQualityScore('chem')) * 0.5;
  if (avgQuality >= 1.15) score += 0.12;
  else if (avgQuality <= 0.8) score -= 0.05;

  score += getPricingRatingDelta(order.orderClass);

  if (driverSnapshot.wasTiredAtStart) {
    score -= r.PENALTY_TIRED_DRIVER;
    reasons.push(L('уставший водитель', 'tired driver'));
  }
  if (order.isNightUnpleasant) {
    score -= r.PENALTY_NIGHT_UNPLEASANT;
    reasons.push(L('ночной пассажир', 'grumpy passenger'));
  }
  if (manualMistakes > 0) {
    score -= Math.min(2.0, manualMistakes * 0.45);
    reasons.push(L('ошибки в пути', 'driving errors'));
  }

  score += randomRange(-r.NOISE_AMPLITUDE, r.NOISE_AMPLITUDE);
  if (order?.isClassUpgrade) score += isExclusiveCar(car) ? 0.15 : 0.1;

  let finalScore = clamp(score, r.MIN_SCORE, r.MAX_SCORE);
  if (brokeDown) finalScore = Math.min(r.MAX_SCORE_ON_BREAKDOWN, finalScore);
  return { score: Math.round(finalScore * 10) / 10, reasons };
}

export function applyDriverAccidentToCar(car, liveDriver, { silent = false } = {}) {
  if (!car || !liveDriver || isHelicopter(car) || liveDriver.isPlayer || liveDriver.isPilot) return null;
  const state = getState();
  const aCfg = CONFIG.ACCIDENTS;

  liveDriver.accidentsCount = (liveDriver.accidentsCount || 0) + 1;
  const curDay = state.gameTime?.day || 1;
  const prevDay = liveDriver.lastAccidentDay || 0;
  liveDriver.recentAccidentsCount = prevDay > 0 && curDay - prevDay <= 3 ? (liveDriver.recentAccidentsCount || 1) + 1 : 1;
  liveDriver.lastAccidentDay = curDay;
  liveDriver.rating = clamp(Math.round(((Number(liveDriver.rating) || 3.8) - aCfg.DRIVER_RATING_PENALTY) * 100) / 100, 1.5, 5.0);

  applyDirectRatingPenalty(aCfg.PARK_RATING_PENALTY);

  const repairSec = getAccidentRepairDurationSec();
  updateCar(car.id, (c) => {
    c.parts.engine = Math.max(8, Math.round((c.parts.engine - aCfg.ENGINE_DROP) * 10) / 10);
    c.parts.suspension = Math.max(8, Math.round((c.parts.suspension - aCfg.SUSP_DROP) * 10) / 10);
    c.condition = computeOverallCondition(c.parts.engine, c.parts.suspension, c.tires?.condition ?? 100);
    c.isBroken = true;
    c.accidentBreakdown = true;
    c.accidentRepairSec = repairSec;
    c.brokenSinceMs = Date.now();
    c.status = 'idle';
    c.inCity = false;
    c.parkedAtHomeBay = false;
  });

  incrementDailyTripCounters({ broken: true });
  state.lifetimeStats.accidentsTotal = (state.lifetimeStats.accidentsTotal || 0) + 1;

  const shouldFire = isDriverAccidentProne(liveDriver);
  const payload = {
    driverId: liveDriver.id,
    driverName: liveDriver.name,
    carId: car.id,
    carName: getCarDisplayName(car),
    accidentsCount: liveDriver.accidentsCount,
    driverRating: liveDriver.rating,
    shouldFire,
    repairSec
  };

  emitEvent('driver_accident', payload);
  emitEvent('drivers_changed', { action: 'accident', driver: liveDriver });

  if (!silent && !isBackgroundSim() && !state.runtime?.activeMiniGame) {
    playSfx('breakdown');
    pushFloatingFeedback({
      text: L(`ДТП! ${liveDriver.name} (${liveDriver.rating.toFixed(2)}★)`, `CRASH! ${liveDriver.name} (${liveDriver.rating.toFixed(2)}★)`),
      subtext: shouldFire
        ? L('Водитель часто попадает в ДТП — увольте его! Машина → СТО', 'Dangerous driver — fire them! Car → Workshop')
        : L(`Минус рейтинг парка · Ремонт СТО ${Math.ceil(repairSec / 60)}м`, `Park rating lost · ${Math.ceil(repairSec / 60)}m Workshop repair`),
      color: '#ef4444',
      critical: true
    });
  }
  return payload;
}

function finalizeTrip(trip) {
  removeActiveTrip(trip.id);
  const state = getState();
  const car = getCarById(trip.carId);
  if (!car) return;

  const liveDriver = state.drivers.find((d) => d.id === trip.driverId);
  if (liveDriver && isDriverTired(liveDriver)) {
    trip.driverSnapshot.wasTiredAtStart = true;
  }

  const { score, reasons } = calculatePassengerScore({
    car,
    driverSnapshot: trip.driverSnapshot,
    order: trip.isClassUpgrade ? { ...trip.order, isClassUpgrade: true } : trip.order,
    brokeDown: trip.brokeDown,
    manualMistakes: trip.manualMistakes || 0
  });

  pushPassengerRating(score);

  if (trip.brokeDown) {
    updateCar(car.id, {
      isBroken: true,
      tirePenaltyBreakdown: false,
      hardLockRealSec: 0,
      brokenSinceMs: Date.now(),
      status: 'idle',
      inCity: false,
      parkedAtHomeBay: false
    });
    incrementDailyTripCounters({ broken: true });
    playSfx('breakdown');
    pushFloatingFeedback({
      text: `${getCarDisplayName(car)} (${score.toFixed(1)}★)`,
      subtext: L('Поломка! Эвакуация на пост СТО', 'Breakdown! Towed to Workshop'),
      color: '#ef4444',
      critical: true
    });
    return;
  }

  if (
    !isHelicopter(car) &&
    !trip.driverSnapshot.isPlayer &&
    liveDriver &&
    !state.runtime?.activeMiniGame &&
    state.lifetimeStats.totalTripsCompleted >= CONFIG.INITIAL.NOVICE_TRIPS_COUNT
  ) {
    const bgScale = isBackgroundSim() ? CONFIG.NETWORK_SIM.BG_FINE_MULT : 1.0;
    const accChance = calculateDriverAccidentChance(liveDriver, car, trip.driverSnapshot.wasTiredAtStart) * bgScale;
    if (Math.random() < accChance) {
      applyDriverAccidentToCar(car, liveDriver);
      return;
    }
  }

  const stayInCityWithOperator =
    !isHelicopter(car) &&
    !trip.driverSnapshot.isPlayer &&
    isAutoDispatchActive() &&
    !state.upkeepHalted &&
    !state.director?.aggregatorFrozen &&
    !doesCarNeedBaseService(car) &&
    Boolean(
      liveDriver &&
      liveDriver.assignedCarId === car.id &&
      isDriverAvailableForDispatch(liveDriver) &&
      liveDriver.currentStamina > 0.25
    );

  updateCar(car.id, { status: 'idle', inCity: stayInCityWithOperator, parkedAtHomeBay: false });

  const totalMult = getTotalRevenueMultiplier();
  const parkTake = getParkTakeRateForTrip(trip.driverSnapshot.isPlayer);
  const manualMult = trip.isManualRide ? (trip.manualBonusMult || 1.5) : 1.0;
  const disciplineMult = state.director?.discipline ?? 1.0;
  const rushMult = getRushComboMultiplier();
  const bgMult = isBackgroundSim() ? CONFIG.NETWORK_SIM.BG_REVENUE_MULT : 1.0;
  const carTpl = CONFIG.CARS.CATALOG.find((m) => m.key === car.modelKey);
  const isExcl = isExclusiveCar(car);
  const exclStars = isExcl ? getExclusiveStars(car, state) : 0;
  const starIncomeMult = isExcl ? 1 + (exclStars - 1) * 0.25 : 1.0;
  const modelFareBoost = carTpl?.fareMult && car.class === 'exclusive'
    ? Math.max(1.0, carTpl.fareMult / 1.76)
    : carTpl?.fareMult && carTpl?.wheelOnly
      ? carTpl.fareMult
      : 1.0;
  const payout = Math.max(50, Math.round(trip.order.fare * parkTake * totalMult * manualMult * disciplineMult * rushMult * bgMult * starIncomeMult * modelFareBoost));

  adjustMoney(payout, 'trip_revenue', { orderId: trip.order.id, carId: car.id, score });
  const loanRes = applyTripAutoLoanDeduction(payout);
  if (loanRes.deducted > 0) {
    adjustMoney(-loanRes.deducted, 'loan_repayment', { orderId: trip.order.id, carId: car.id });
  }

  let tipAmount = 0;
  if (!trip.driverSnapshot.isPlayer && liveDriver) {
    liveDriver.tripsCompleted = (liveDriver.tripsCompleted || 0) + 1;
    liveDriver.rating = clamp(
      Math.round(((liveDriver.rating || 4.0) * 0.88 + score * 0.12) * 100) / 100,
      1.5,
      5.0
    );
    tipAmount = calculateDriverTip(liveDriver.rating, payout, score, trip.order.isNightUnpleasant);
  }
  if (trip.isClassUpgrade) {
    tipAmount += Math.max(15, Math.round(payout * (isExcl ? 0.30 : 0.15)));
  }
  if (carTpl?.tipBonusPct) {
    tipAmount += Math.round(tipAmount * (carTpl.tipBonusPct / 100));
  }
  if (tipAmount > 0) {
    adjustMoney(tipAmount, 'tips', { driverId: liveDriver?.id || 'player', orderId: trip.order.id });
    if (liveDriver) liveDriver.tipsEarned = (liveDriver.tipsEarned || 0) + tipAmount;
    state.lifetimeStats.totalTipsEarned = (state.lifetimeStats.totalTipsEarned || 0) + tipAmount;
  }

  const season = getCurrentSeasonConfig();
  incrementDailyTripCounters({
    broken: false,
    distanceKm: trip.order.distanceKm,
    winterOnWinterTires: season.id === 'winter' && !isHelicopter(car) && car.tires.type === 'winter'
  });
  if (!isBackgroundSim() && state.runtime) {
    if (!state.runtime.sessionTasks || typeof state.runtime.sessionTasks !== 'object') {
      state.runtime.sessionTasks = { trips: 0, events: 0, cleanRides: 0, greenWave: false, claimed: false };
    }
    state.runtime.sessionTasks.trips = (Number(state.runtime.sessionTasks.trips) || 0) + 1;
    // Count clean ride if trip finished with no breakdown/accident and acceptable cleanliness (>= 60%)
    if (!trip.brokeDown && car.cleanliness >= 60) {
      state.runtime.sessionTasks.cleanRides = (Number(state.runtime.sessionTasks.cleanRides) || 0) + 1;
    }
    emitEvent('session_tasks_changed', state.runtime.sessionTasks);
  }

  checkAllAchievements();
  const totalEarned = payout + tipAmount;
  const avgCityFare = (CONFIG.ORDERS?.BASE_FARE_RANGE ? (CONFIG.ORDERS.BASE_FARE_RANGE[0] + CONFIG.ORDERS.BASE_FARE_RANGE[1]) * 0.5 : 140) * getCityFareScale();
  playSfx(trip.order?.isHeli || trip.order?.isVip || totalEarned >= avgCityFare * 3 ? 'cash_big' : 'cash');
  // Stage 4 anti-spam: 1 short line (+$6.9K) over the car, golden tint for big tips / 5.0★; no priceBadge popup above cars
  const isGold = score >= 4.95 || tipAmount >= payout * 0.2;
  pushFloatingFeedback({
    text: `+${formatRubles(totalEarned)}`,
    subtext: '',
    color: isExcl ? '#e879f9' : isGold ? '#fbbf24' : '#4ade80',
    exclusive: isExcl,
    priceBadge: null,
    worldPos: stayInCityWithOperator ? null : { x: 2.5, y: 0, z: 10.5 }
  });
  emitEvent('trip_completed', { trip, carId: car.id, isExclusive: isExcl, isClassUpgrade: Boolean(trip.isClassUpgrade), payout: totalEarned, score, priceBadge: null });

  if (!trip.driverSnapshot.isPlayer && liveDriver) {
    if (isFeatureUnlocked('fines', state)) {
      rollAndIssueFineForTrip({
        driver: liveDriver,
        car,
        order: trip.order,
        wasTired: trip.driverSnapshot.wasTiredAtStart
      });
    }
    if (liveDriver.pendingQuit) {
      removeDriver(liveDriver.id);
    }
  }
  if (isFeatureUnlocked('tenders', state)) {
    recordTripForCorporateTender(trip.order.orderClass);
  }
}

function tryAutoDispatchOrders() {
  const state = getState();
  if (!isAutoDispatchActive() || state.orders.length === 0 || state.upkeepHalted || state.director?.aggregatorFrozen) return;

  const sortedOrders = [...state.orders].sort((a, b) => b.fare - a.fare);
  for (const order of sortedOrders) {
    const crew = findEligibleCrewForOrder(order, { allowPlayer: false });
    if (crew) {
      acceptOrderById(order.id, { manualClick: false });
    }
  }
}

export function evaluatePostOrderPriceVerdict(orderClass) {
  const playerMult = getClassFarePriceMultiplier(orderClass);
  const compMult = getCompetitorFareMultiplier();
  const fuelMult = getMarketResourceMultiplier('fuel');
  const ratio = playerMult / Math.max(0.5, compMult);

  if (ratio <= 0.88 || (fuelMult >= 1.25 && playerMult < fuelMult * 0.88)) {
    return {
      kind: 'low',
      label: L('📉 Цена низкая — упускаете прибыль', '📉 Price too low — losing margin')
    };
  }
  if (ratio >= 1.18) {
    return {
      kind: 'high',
      label: L('🔥 Слишком дорого — спрос у конкурентов', '🔥 Price too high — losing demand')
    };
  }
  return null;
}

export function tickOrdersAndTrips(dtSec, dtGameHours) {
  const state = getState();
  const rt = getParkRt();
  const isBg = isBackgroundSim();
  tickAggregatorTimers(dtSec);

  for (let i = state.orders.length - 1; i >= 0; i -= 1) {
    state.orders[i].ttlSec -= dtSec;
    if (state.orders[i].ttlSec <= 0) {
      removeOrder(state.orders[i].id);
    }
  }

  if (state.aggregatorBlockRemainingSec <= 0 && !state.director?.aggregatorFrozen) {
    const nextSpawn = state.orderSpawnTimerSec - dtSec;
    if (nextSpawn <= 0) {
      spawnSingleOrder({ silent: isBg });
      setOrderSpawnTimer(computeNextOrderSpawnDelaySec());
    } else {
      state.orderSpawnTimerSec = nextSpawn;
    }

    if (!isBg && (state.lifetimeStats.totalTripsCompleted || 0) >= 1) {
      rt.nextFlashOrderSec = (rt.nextFlashOrderSec ?? (CONFIG.ORDERS.FLASH_ORDER_INTERVAL_SEC || 38)) - dtSec;
      if (rt.nextFlashOrderSec <= 0) {
        rt.nextFlashOrderSec = CONFIG.ORDERS.FLASH_ORDER_INTERVAL_SEC || 38;
        if (!state.orders.some((o) => o.isFlash)) {
          spawnSingleOrder({ silent: false, isFlash: true });
        }
      }
    }
  }

  if (isAutoDispatchActive()) {
    const dispShift = getActiveShiftStatus('dispatcher');
    const dispLvl = dispShift.isAvailable ? dispShift.level : 1;
    const dispatchInterval = CONFIG.STAFF_ROLES.dispatcher.dispatchIntervalSec[dispLvl] || 1.5;
    rt.autoAssignAcc = (rt.autoAssignAcc || 0) + dtSec;
    if (rt.autoAssignAcc >= dispatchInterval) {
      rt.autoAssignAcc = 0;
      tryAutoDispatchOrders();
    }
  } else {
    rt.autoAssignAcc = 0;
  }

  for (let i = state.activeTrips.length - 1; i >= 0; i -= 1) {
    const trip = state.activeTrips[i];
    if (trip.isManualRide) continue;
    if (!trip.departedView) {
      if (isBg) {
        trip.bgDepartSec = (trip.bgDepartSec ?? 1.8) - dtSec;
        if (trip.bgDepartSec <= 0) {
          trip.departedView = true;
        }
      }
      if (!trip.departedView) continue;
    }
    const car = getCarById(trip.carId);
    if (!car) {
      removeActiveTrip(trip.id);
      continue;
    }

    const nowMs = Date.now();
    const nitroActive = (car.nitroUntilMs || 0) > nowMs;
    const waveActive = Math.max(state.runtime?.greenWaveUntilMs || 0, state.greenWaveUntilMs || 0) > nowMs;
    const tripSpeedMult = (nitroActive ? (CONFIG.NITRO?.SPEED_MULT || 2.15) : 1.0) * (waveActive ? 1.45 : 1.0);
    const effectiveDtSec = dtSec * tripSpeedMult;
    const stepSec = Math.min(effectiveDtSec, Math.max(0, trip.durationSec - trip.elapsedSec));
    const stepRatio = stepSec / Math.max(0.1, trip.durationSec);
    const deltaKm = trip.order.distanceKm * stepRatio;
    trip.elapsedSec += effectiveDtSec;
    trip.kmDrivenSoFar += deltaKm;

    const wearRes = applyTripStepWearToCar(car, deltaKm, trip.driverSnapshot.skill, dtGameHours);
    if (wearRes.brokeNow) {
      trip.brokeDown = true;
      trip.tirePenaltyBroke = wearRes.tirePenaltyBroke;
      finalizeTrip(trip);
      continue;
    }

    if (trip.elapsedSec >= trip.durationSec) {
      finalizeTrip(trip);
    }
  }
}

// js/orders.js
// Генерация заказов, классовый матчинг, выполнение поездок, формула оценки пассажира и пороги агрегатора

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  getCarById,
  updateCar,
  addOrder,
  removeOrder,
  setOrderSpawnTimer,
  addActiveTrip,
  removeActiveTrip,
  tickAggregatorTimers,
  adjustMoney,
  pushPassengerRating,
  incrementDailyTripCounters,
  advanceTutorialByStepId,
  pushFloatingFeedback
} from './state.js';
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
  evaluateTireSeasonFit,
  applyTripStepWearToCar
} from './cars.js';
import {
  getDriverAssignedToCar,
  isDriverTired,
  getDriverSpeedFactor
} from './drivers.js';
import { recordDailyTaskProgress, checkAllAchievements } from './tasks.js';
import { playSfx } from './audio.js';

let autoAssignAccumulatorSec = 0;

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function randomInt(min, max) {
  return Math.floor(randomRange(min, max + 1));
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
  const state = getState();
  return state.parkRating >= CONFIG.ORDERS.RATING.VIP_THRESHOLD;
}

// Проверка: подходит ли конкретная машина под класс заказа (дорогая машина не возит эконом!)
export function canCarTakeOrderClass(car, order) {
  if (!car || !order) return { allowed: false, reason: 'Некорректные данные' };

  if (order.isVip) {
    if (car.class !== 'comfort' && car.class !== 'business') {
      return { allowed: false, reason: 'VIP-заказы доступны только для Комфорт+ и Бизнес' };
    }
    if (
      car.class === 'comfort' &&
      (car.condition < CONFIG.CARS.THRESHOLDS.COMFORT_PLUS_MIN_CONDITION ||
        car.cleanliness < CONFIG.CARS.THRESHOLDS.COMFORT_PLUS_MIN_CLEANLINESS)
    ) {
      return {
        allowed: false,
        reason: 'Для VIP на Комфорте нужна исправность ≥65% и чистота ≥60%'
      };
    }
  }

  switch (order.orderClass) {
    case 'economy':
      if (car.class !== 'economy') {
        return { allowed: false, reason: 'Машина выше классом не возит «Эконом»' };
      }
      return { allowed: true, reason: '' };

    case 'comfort':
      if (car.class !== 'comfort') {
        return {
          allowed: false,
          reason: car.class === 'economy'
            ? 'Нужен автомобиль класса «Комфорт»'
            : 'Бизнес-авто не берёт обычный «Комфорт»'
        };
      }
      return { allowed: true, reason: '' };

    case 'comfort_plus':
      if (car.class === 'comfort') {
        if (
          car.condition < CONFIG.CARS.THRESHOLDS.COMFORT_PLUS_MIN_CONDITION ||
          car.cleanliness < CONFIG.CARS.THRESHOLDS.COMFORT_PLUS_MIN_CLEANLINESS
        ) {
          return {
            allowed: false,
            reason: 'Для «Комфорт+» поддерживайте чистоту ≥60% и исправность ≥65%'
          };
        }
        return { allowed: true, reason: '' };
      }
      if (car.class === 'business' && order.isVip) {
        return { allowed: true, reason: '' };
      }
      return {
        allowed: false,
        reason: car.class === 'economy'
          ? 'Нужен ухоженный «Комфорт» (или VIP Бизнес)'
          : 'Бизнес-авто берёт «Комфорт+» только со статусом VIP'
      };

    case 'business':
      if (car.class !== 'business') {
        return { allowed: false, reason: 'Нужен автомобиль класса «Бизнес»' };
      }
      return { allowed: true, reason: '' };

    default:
      return { allowed: false, reason: 'Неизвестный тариф заказа' };
  }
}

// Поиск лучшего свободного экипажа (машина + водитель/владелец на линии) под заказ
export function findEligibleCrewForOrder(order, { allowPlayer = true } = {}) {
  const state = getState();
  const candidates = [];

  for (const car of state.cars) {
    const readyCheck = checkCarReadyForTrip(car);
    if (!readyCheck.ready) continue;

    const classCheck = canCarTakeOrderClass(car, order);
    if (!classCheck.allowed) continue;

    const driver = getDriverAssignedToCar(car.id, allowPlayer);
    if (!driver) continue;

    if (!driver.isPlayer && driver.status !== 'working') continue;

    candidates.push({ car, driver });
  }

  if (candidates.length === 0) return null;

  // Приоритет более свежему водителю и чистой машине
  candidates.sort((a, b) => {
    const scoreA = a.car.cleanliness + a.car.condition + (a.driver.politeness || 3) * 10;
    const scoreB = b.car.cleanliness + b.car.condition + (b.driver.politeness || 3) * 10;
    return scoreB - scoreA;
  });

  return candidates[0];
}

export function checkOrderAcceptability(order) {
  const state = getState();
  if (state.upkeepHalted) {
    return { ok: false, reason: 'Парк остановлен из-за долга по содержанию' };
  }

  const crew = findEligibleCrewForOrder(order, { allowPlayer: true });
  if (crew) {
    return { ok: true, crew, reason: '' };
  }

  // Формируем точную и понятную причину недоступности для игрока
  const matchingClassCars = state.cars.filter((c) => canCarTakeOrderClass(c, order).allowed);
  if (matchingClassCars.length === 0) {
    const clsName = getOrderClassConfig(order.orderClass).name;
    const hasSomeClassCar = state.cars.some((c) =>
      order.orderClass === 'comfort_plus' ? c.class === 'comfort' : c.class === order.orderClass
    );
    if (hasSomeClassCar && order.orderClass === 'comfort_plus') {
      return { ok: false, reason: 'Помойте и обслужите «Комфорт» (испр. ≥65%, чист. ≥60%)' };
    }
    return { ok: false, reason: `Нет подходящего авто под тариф «${clsName}»` };
  }

  for (const car of matchingClassCars) {
    const ready = checkCarReadyForTrip(car);
    if (!ready.ready) {
      return { ok: false, reason: `${car.name}: ${ready.reason}` };
    }
    const drv = getDriverAssignedToCar(car.id, true);
    if (!drv) {
      return { ok: false, reason: `На ${car.name} нет водителя (выйдите на линию или наймите)` };
    }
    if (!drv.isPlayer && drv.status === 'resting') {
      return { ok: false, reason: `Водитель ${drv.name} на обязательном отдыхе` };
    }
  }

  return { ok: false, reason: 'Нет свободного экипажа на линии' };
}

function pickSpawnOrderClass() {
  const state = getState();
  // На первых шагах обучения всегда выдаём «Эконом», чтобы игрок гарантированно мог взять первый заказ
  if (!state.tutorial.completed && state.tutorial.stepIndex <= 3) {
    return 'economy';
  }

  const ownedClasses = new Set(state.cars.map((c) => c.class));

  // 70% заказов генерируем под классы машин, которые уже есть в парке, 30% — общий пул города (мотивация к росту)
  if (Math.random() < 0.70 && ownedClasses.size > 0) {
    const pool = [];
    if (ownedClasses.has('economy')) pool.push('economy', 'economy');
    if (ownedClasses.has('comfort')) pool.push('comfort', 'comfort', 'comfort_plus');
    if (ownedClasses.has('business')) pool.push('business', 'business');
    if (pool.length > 0) {
      return pool[randomInt(0, pool.length - 1)];
    }
  }

  const entries = Object.values(CONFIG.ORDERS.CLASSES);
  const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll <= 0) return entry.id;
  }
  return 'economy';
}

function computeNextOrderSpawnDelaySec() {
  const demandMult = getCombinedDemandMultiplier();
  const ratingFactor = getParkRatingDemandFactor();
  const baseSec = randomRange(
    CONFIG.ORDERS.SPAWN_INTERVAL_MIN_SEC,
    CONFIG.ORDERS.SPAWN_INTERVAL_MAX_SEC
  );
  return clamp(baseSec / Math.max(0.12, demandMult * ratingFactor), 1.4, 28);
}

export function spawnSingleOrder({ silent = false } = {}) {
  const state = getState();
  if (state.orders.length >= CONFIG.ORDERS.MAX_QUEUE_SIZE) return null;
  if (state.aggregatorBlockRemainingSec > 0) return null;

  // При рейтинге < 3.5 агрегатор блокирует 40% входящих заказов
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

  const rawKm = randomRange(clsCfg.minKm, clsCfg.maxKm) * season.distanceMultiplier;
  const distanceKm = Math.max(2.0, Math.round(rawKm * 10) / 10);

  const canBeVip =
    isVipUnlocked() &&
    (orderClass === 'comfort_plus' || orderClass === 'business');
  const isVip = canBeVip && Math.random() < CONFIG.ORDERS.RATING.VIP_CHANCE;

  const timeMult = getTimeFareMultiplier();
  const ratingMult = getParkRatingFareMultiplier();
  const vipMult = isVip ? CONFIG.ORDERS.RATING.VIP_FARE_MULTIPLIER : 1.0;

  const baseFare = Math.round(
    clsCfg.baseFarePerKm * distanceKm * timeMult * ratingMult * vipMult
  );

  const fromIdx = randomInt(0, CONFIG.ORDERS.STREETS_FROM.length - 1);
  let toIdx = randomInt(0, CONFIG.ORDERS.STREETS_TO.length - 1);
  if (CONFIG.ORDERS.STREETS_FROM[fromIdx] === CONFIG.ORDERS.STREETS_TO[toIdx]) {
    toIdx = (toIdx + 1) % CONFIG.ORDERS.STREETS_TO.length;
  }

  const unpleasantChance =
    CONFIG.ORDERS.BASE_UNPLEASANT_CHANCE * period.unpleasantChanceMultiplier;
  const isNightUnpleasant =
    isNightPeriod() && Math.random() < unpleasantChance;

  const order = {
    id: generateId('ord'),
    orderClass,
    isVip,
    from: CONFIG.ORDERS.STREETS_FROM[fromIdx],
    to: CONFIG.ORDERS.STREETS_TO[toIdx],
    distanceKm,
    fare: baseFare,
    ttlSec: CONFIG.ORDERS.ORDER_TTL_SEC,
    maxTtlSec: CONFIG.ORDERS.ORDER_TTL_SEC,
    isNightUnpleasant
  };

  const added = addOrder(order, { silent });
  if (added && !silent) {
    playSfx('order_new');
  }
  return order;
}

export function acceptOrderById(orderId, { manualClick = false } = {}) {
  const state = getState();
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, reason: 'Заказ уже истёк или взят' };

  const check = checkOrderAcceptability(order);
  if (!check.ok) return check;

  const { car, driver } = check.crew;
  removeOrder(orderId);

  const speedFactor = getDriverSpeedFactor(driver);
  const durationSec = Math.max(
    4.0,
    Math.round(((order.distanceKm * CONFIG.ORDERS.REAL_SEC_PER_KM) / speedFactor) * 10) / 10
  );

  updateCar(car.id, { status: 'on_trip' });

  const trip = {
    id: generateId('trip'),
    order,
    carId: car.id,
    driverId: driver.id,
    driverSnapshot: {
      id: driver.id,
      name: driver.name,
      isPlayer: Boolean(driver.isPlayer),
      skill: driver.skill,
      politeness: driver.politeness,
      speed: driver.speed,
      wasTiredAtStart: isDriverTired(driver)
    },
    elapsedSec: 0,
    durationSec,
    kmDrivenSoFar: 0,
    brokeDown: false
  };

  addActiveTrip(trip);
  if (manualClick) {
    playSfx('click');
  }
  return { ok: true, trip };
}

// Строгий расчёт оценки пассажира по формуле ТЗ
export function calculatePassengerScore({ car, driverSnapshot, order, brokeDown }) {
  const r = CONFIG.ORDERS.RATING;
  let score = r.BASE_SCORE;
  const reasons = [];

  if (brokeDown) {
    score -= r.PENALTY_BREAKDOWN;
    reasons.push('поломка в пути');
  }

  if (car.cleanliness < CONFIG.CARS.THRESHOLDS.DIRTY_PENALTY_SEVERE) {
    score -= r.PENALTY_DIRTY_SEVERE;
    reasons.push('очень грязный салон');
  } else if (car.cleanliness < CONFIG.CARS.THRESHOLDS.DIRTY_PENALTY_MILD) {
    score -= r.PENALTY_DIRTY_MILD;
    reasons.push('грязный кузов');
  }

  if (car.parts.engine < CONFIG.CARS.THRESHOLDS.ENGINE_PENALTY_CONDITION) {
    score -= r.PENALTY_LOW_ENGINE;
    reasons.push('стук двигателя');
  }

  const tireFit = evaluateTireSeasonFit(car.tires.type);
  if (tireFit.wrongSeason) {
    score -= r.PENALTY_WRONG_SEASON_TIRES;
    reasons.push('шины не по сезону');
  }
  if (tireFit.missingWinterInWinter) {
    score -= r.PENALTY_WINTER_WITHOUT_WINTER_TIRES;
    reasons.push('зимой без зимней резины');
  }

  const politenessDelta = r.POLITENESS_FACTOR * ((driverSnapshot.politeness - 3) / 2);
  score += politenessDelta;

  if (driverSnapshot.wasTiredAtStart) {
    score -= r.PENALTY_TIRED_DRIVER;
    reasons.push('уставший водитель');
  }

  if (order.isNightUnpleasant) {
    score -= r.PENALTY_NIGHT_UNPLEASANT;
    reasons.push('капризный ночной пассажир');
  }

  const noise = randomRange(-r.NOISE_AMPLITUDE, r.NOISE_AMPLITUDE);
  score += noise;

  let finalScore = clamp(score, r.MIN_SCORE, r.MAX_SCORE);
  if (brokeDown) {
    finalScore = Math.min(r.MAX_SCORE_ON_BREAKDOWN, finalScore);
  }
  finalScore = Math.round(finalScore * 10) / 10;

  return { score: finalScore, reasons };
}

function finalizeTrip(trip) {
  removeActiveTrip(trip.id);
  const car = getCarById(trip.carId);
  if (!car) return;

  // Актуализируем усталость наёмного водителя к концу поездки
  const liveDriver = getState().drivers.find((d) => d.id === trip.driverId);
  if (liveDriver && isDriverTired(liveDriver)) {
    trip.driverSnapshot.wasTiredAtStart = true;
  }

  const { score, reasons } = calculatePassengerScore({
    car,
    driverSnapshot: trip.driverSnapshot,
    order: trip.order,
    brokeDown: trip.brokeDown
  });

  pushPassengerRating(score);

  if (trip.brokeDown) {
    // Поломка: заказ теряется, машина эвакуируется в ожидание аварийного капремонта
    updateCar(car.id, {
      isBroken: true,
      status: 'idle'
    });
    incrementDailyTripCounters({ broken: true });
    playSfx('breakdown');
    pushFloatingFeedback({
      text: `Поломка ${car.name}! (${score.toFixed(1)}★)`,
      subtext: 'Заказ сорван — нужен ремонт',
      color: '#ef5350'
    });
    return;
  }

  updateCar(car.id, { status: 'idle' });

  const totalMult = getTotalRevenueMultiplier();
  const payout = Math.round(trip.order.fare * totalMult);

  adjustMoney(payout, 'trip_revenue', {
    orderId: trip.order.id,
    carId: car.id,
    score
  });

  const season = getCurrentSeasonConfig();
  const winterOnWinterTires = season.id === 'winter' && car.tires.type === 'winter';

  incrementDailyTripCounters({
    broken: false,
    distanceKm: trip.order.distanceKm,
    winterOnWinterTires
  });

  recordDailyTaskProgress('complete_orders', 1);
  if (score >= 4.8) {
    recordDailyTaskProgress('high_rating_trips', 1);
  }
  advanceTutorialByStepId('complete_first_order');
  checkAllAchievements();

  playSfx('cash');
  const starColor = score >= 4.5 ? '#66bb6a' : score >= 3.5 ? '#ffd54f' : '#ff7043';
  pushFloatingFeedback({
    text: `+${formatRubles(payout)}  •  ${score.toFixed(1)}★`,
    subtext: reasons.length > 0 ? reasons[0] : `${car.name}`,
    color: starColor
  });
}

function tryAutoDispatchOrders() {
  const state = getState();
  if (state.orders.length === 0 || state.upkeepHalted) return;

  // На шаге 4 туториала оставляем взятие первого заказа вручную, чтобы научить игрока экрану «Заказы»
  const allowAutoForPlayer =
    Boolean(state.settings.autoAssignOrders) &&
    (state.tutorial.completed || state.tutorial.stepIndex > 3);

  // Сначала сортируем заказы по убыванию выручки (VIP и дорогие заказы берутся первыми)
  const sortedOrders = [...state.orders].sort((a, b) => b.fare - a.fare);

  for (const order of sortedOrders) {
    // Штатные водители всегда берут подходящие заказы автоматически; игрок — если включён автоприём
    const crew = findEligibleCrewForOrder(order, { allowPlayer: allowAutoForPlayer });
    if (crew) {
      acceptOrderById(order.id, { manualClick: false });
    }
  }
}

export function tickOrdersAndTrips(dtSec, dtGameHours) {
  const state = getState();

  tickAggregatorTimers(dtSec);

  // 1. Таймеры жизни заказов в очереди (90 сек)
  for (let i = state.orders.length - 1; i >= 0; i -= 1) {
    const ord = state.orders[i];
    ord.ttlSec -= dtSec;
    if (ord.ttlSec <= 0) {
      removeOrder(ord.id);
    }
  }

  // 2. Генерация новых заказов по Пуассон-подобному таймеру
  if (state.aggregatorBlockRemainingSec <= 0) {
    const nextSpawn = state.orderSpawnTimerSec - dtSec;
    if (nextSpawn <= 0) {
      spawnSingleOrder();
      setOrderSpawnTimer(computeNextOrderSpawnDelaySec());
    } else {
      state.orderSpawnTimerSec = nextSpawn;
    }
  }

  // 3. Автораспределение очереди свободным водителям на смене
  autoAssignAccumulatorSec += dtSec;
  if (autoAssignAccumulatorSec >= 0.8) {
    autoAssignAccumulatorSec = 0;
    tryAutoDispatchOrders();
  }

  // 4. Продвижение активных поездок, расчёт износа и проверок поломки
  for (let i = state.activeTrips.length - 1; i >= 0; i -= 1) {
    const trip = state.activeTrips[i];
    const car = getCarById(trip.carId);
    if (!car) {
      removeActiveTrip(trip.id);
      continue;
    }

    const stepSec = Math.min(dtSec, trip.durationSec - trip.elapsedSec);
    const stepRatio = stepSec / Math.max(0.1, trip.durationSec);
    const deltaKm = trip.order.distanceKm * stepRatio;
    trip.elapsedSec += dtSec;
    trip.kmDrivenSoFar += deltaKm;

    const brokeNow = applyTripStepWearToCar(
      car,
      deltaKm,
      trip.driverSnapshot.skill,
      dtGameHours
    );

    if (brokeNow) {
      trip.brokeDown = true;
      finalizeTrip(trip);
      continue;
    }

    if (trip.elapsedSec >= trip.durationSec) {
      finalizeTrip(trip);
    }
  }
}

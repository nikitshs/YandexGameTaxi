// js/state.js
// Единственный источник истины состояния игры; все мутации проходят через экспортируемые функции

import { CONFIG } from './config.js';

const listeners = new Map();
let uidCounter = 1;

export function generateId(prefix = 'id') {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}`;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createEmptyDailyStats(day = 1) {
  return {
    day,
    revenue: 0,
    fuel: 0,
    wash: 0,
    salaries: 0,
    repairs: 0,
    upkeep: 0,
    construction: 0,
    carPurchases: 0,
    bonuses: 0,
    ordersCompleted: 0,
    ordersBroken: 0,
    hourlyNet: new Array(24).fill(0)
  };
}

export function computeOverallCondition(engine, suspension, tireCondition) {
  return Math.round((engine + suspension + tireCondition) / 3);
}

export function createStarterCar() {
  const initCar = CONFIG.INITIAL.CAR;
  const classCfg = CONFIG.CARS.CLASSES[initCar.carClass];
  const condition = computeOverallCondition(
    initCar.engine,
    initCar.suspension,
    initCar.tireCondition
  );

  return {
    id: 'car_starter_1',
    modelKey: initCar.modelKey,
    name: initCar.name,
    class: initCar.carClass,
    condition, // исправность 60% = износ 40%
    parts: {
      engine: initCar.engine,
      suspension: initCar.suspension
    },
    fuel: initCar.fuel,
    cleanliness: initCar.cleanliness,
    tires: {
      type: initCar.tireType,
      condition: initCar.tireCondition
    },
    ownedTireSets: {
      allseason: true,
      winter: false,
      summer: false
    },
    mileage: initCar.mileage,
    isUsed: initCar.isUsed,
    hasHiddenDefect: initCar.hasHiddenDefect,
    defectRevealed: true,
    isBroken: false,
    status: 'idle', // idle | on_trip | in_repair | in_service
    serviceTask: null, // { type, remainingSec, totalSec, targetTireType }
    purchasePrice: initCar.purchasePrice,
    dailyUpkeep: classCfg.dailyUpkeep
  };
}

function createInitialStateObject(preserved = {}) {
  const startDay = CONFIG.INITIAL.START_DAY;
  return {
    version: CONFIG.SAVE_VERSION,
    money: CONFIG.INITIAL.MONEY,
    parkRating: CONFIG.INITIAL.PARK_RATING,
    lastRatings: [],
    cars: [createStarterCar()],
    drivers: [],
    buildings: new Array(CONFIG.INITIAL.BUILDING_SLOTS).fill(null),
    orders: [],
    activeTrips: [],
    gameTime: {
      day: startDay,
      seasonIndex: CONFIG.INITIAL.START_SEASON_INDEX,
      minuteOfDay: CONFIG.INITIAL.START_MINUTE_OF_DAY
    },
    dailyStats: createEmptyDailyStats(startDay),
    statsHistory: [], // последние 7 дней P&L
    lifetimeStats: {
      totalTripsCompleted: 0,
      totalTripsFailed: 0,
      totalRevenueEarned: 0,
      totalKmDriven: 0,
      winterTripsWithWinterTires: 0,
      maxMoneyReached: CONFIG.INITIAL.MONEY
    },
    playerDriver: {
      id: CONFIG.INITIAL.PLAYER_DRIVER.id,
      name: CONFIG.INITIAL.PLAYER_DRIVER.name,
      skill: CONFIG.INITIAL.PLAYER_DRIVER.skill,
      politeness: CONFIG.INITIAL.PLAYER_DRIVER.politeness,
      speed: CONFIG.INITIAL.PLAYER_DRIVER.speed,
      assignedCarId: null,
      isOnLine: false,
      status: 'idle' // idle | working
    },
    usedCarMarket: {
      offers: [],
      nextRefreshTotalHours: 0
    },
    driverCandidates: {
      list: [],
      nextRefreshTotalHours: 0
    },
    dailyTasks: {
      day: 0,
      items: []
    },
    achievements: preserved.achievements ? { ...preserved.achievements } : {},
    loginStreak: preserved.loginStreak ?? 0,
    lastLoginDate: preserved.lastLoginDate ?? null,
    pendingLoginReward: preserved.pendingLoginReward ?? null,
    prestigePoints: preserved.prestigePoints ?? 0,
    adBoosts: {
      untilTimestamp: preserved.adBoosts?.untilTimestamp ?? 0
    },
    tutorial: preserved.tutorial
      ? { ...preserved.tutorial }
      : {
          stepIndex: 0,
          completed: false,
          welcomeShown: false
        },
    settings: preserved.settings
      ? { ...preserved.settings }
      : {
          soundEnabled: true,
          autoAssignOrders: true,
          orderPopupsEnabled: true,
          compactCards: false
        },
    permanentWinterTiresUnlocked: false,
    unpaidUpkeepDays: 0,
    upkeepHalted: false,
    aggregatorBlockRemainingSec: 0,
    aggregatorCooldownRemainingSec: 0,
    orderSpawnTimerSec: 2.5,

    // Оперативное runtime-состояние (не сериализуется напрямую в сейв)
    runtime: {
      isPaused: false,
      pauseReasons: {
        manual: false,
        hidden: false,
        ad: false,
        modal: false,
        sdkPause: false,
        authDialog: false
      },
      activeTab: 'territory',
      selectedSlotIndex: null,
      floatingFeedbacks: [],
      lastInterstitialTimestamp: 0,
      auth: {
        sdkAvailable: false,
        isAuthorized: false,
        playerName: 'Гость',
        playerPhoto: '',
        uniqueId: '',
        cloudSyncState: 'local', // local | syncing | synced | error
        lastSavedAt: 0
      }
    }
  };
}

let state = createInitialStateObject();

export function getState() {
  return state;
}

export function subscribe(eventName, callback) {
  if (!listeners.has(eventName)) {
    listeners.set(eventName, new Set());
  }
  listeners.get(eventName).add(callback);
  return () => {
    const set = listeners.get(eventName);
    if (set) {
      set.delete(callback);
    }
  };
}

export function emitEvent(eventName, payload = null) {
  const set = listeners.get(eventName);
  if (!set) return;
  for (const cb of set) {
    cb(payload);
  }
}

export function resetStateForNewGame({ preserveMeta = false } = {}) {
  const preserved = preserveMeta
    ? {
        achievements: state.achievements,
        loginStreak: state.loginStreak,
        lastLoginDate: state.lastLoginDate,
        pendingLoginReward: state.pendingLoginReward,
        prestigePoints: state.prestigePoints,
        adBoosts: state.adBoosts,
        tutorial: { stepIndex: CONFIG.TUTORIAL.STEPS.length, completed: true },
        settings: state.settings
      }
    : {};

  const prevTab = state.runtime?.activeTab || 'territory';
  state = createInitialStateObject(preserved);
  state.runtime.activeTab = prevTab;
  emitEvent('state_reset', state);
  emitEvent('state_changed', { reason: 'reset' });
}

export function hydrateStateFromSave(loadedData) {
  const base = createInitialStateObject();

  state = {
    ...base,
    ...loadedData,
    gameTime: {
      ...base.gameTime,
      ...(loadedData.gameTime || {})
    },
    dailyStats: {
      ...base.dailyStats,
      ...(loadedData.dailyStats || {}),
      hourlyNet: Array.isArray(loadedData.dailyStats?.hourlyNet) && loadedData.dailyStats.hourlyNet.length === 24
        ? [...loadedData.dailyStats.hourlyNet]
        : new Array(24).fill(0)
    },
    lifetimeStats: {
      ...base.lifetimeStats,
      ...(loadedData.lifetimeStats || {})
    },
    playerDriver: {
      ...base.playerDriver,
      ...(loadedData.playerDriver || {})
    },
    adBoosts: {
      untilTimestamp: Number(loadedData.adBoosts?.untilTimestamp) || 0
    },
    tutorial: {
      ...base.tutorial,
      ...(loadedData.tutorial || {})
    },
    settings: {
      ...base.settings,
      ...(loadedData.settings || {})
    },
    buildings: Array.isArray(loadedData.buildings) && loadedData.buildings.length === CONFIG.INITIAL.BUILDING_SLOTS
      ? loadedData.buildings
      : new Array(CONFIG.INITIAL.BUILDING_SLOTS).fill(null),
    runtime: base.runtime
  };

  emitEvent('state_hydrated', state);
  emitEvent('state_changed', { reason: 'hydrate' });
}

// --- Мутации денег и дневного P&L ---

export function adjustMoney(delta, category = 'other', meta = {}) {
  const roundedDelta = Math.round(delta);
  if (roundedDelta === 0) return state.money;

  state.money = Math.max(0, state.money + roundedDelta);

  if (state.money > state.lifetimeStats.maxMoneyReached) {
    state.lifetimeStats.maxMoneyReached = state.money;
  }

  const currentHour = clamp(Math.floor(state.gameTime.minuteOfDay / 60), 0, 23);
  state.dailyStats.hourlyNet[currentHour] += roundedDelta;

  if (roundedDelta > 0) {
    if (category === 'trip_revenue') {
      state.dailyStats.revenue += roundedDelta;
      state.lifetimeStats.totalRevenueEarned += roundedDelta;
    } else {
      state.dailyStats.bonuses += roundedDelta;
    }
  } else {
    const absAmount = Math.abs(roundedDelta);
    switch (category) {
      case 'fuel':
        state.dailyStats.fuel += absAmount;
        break;
      case 'wash':
        state.dailyStats.wash += absAmount;
        break;
      case 'salaries':
        state.dailyStats.salaries += absAmount;
        break;
      case 'repairs':
        state.dailyStats.repairs += absAmount;
        break;
      case 'upkeep':
        state.dailyStats.upkeep += absAmount;
        break;
      case 'construction':
        state.dailyStats.construction += absAmount;
        break;
      case 'car_purchase':
        state.dailyStats.carPurchases += absAmount;
        break;
      default:
        break;
    }
  }

  // Если погасили дефицит при простое из-за upkeep, снимаем блокировку машин
  if (state.upkeepHalted && state.money > 0 && category !== 'upkeep') {
    state.upkeepHalted = false;
  }

  emitEvent('money_changed', { delta: roundedDelta, balance: state.money, category, meta });
  return state.money;
}

export function archiveAndResetDailyStats(newDay) {
  const finishedStats = {
    ...state.dailyStats,
    hourlyNet: [...state.dailyStats.hourlyNet]
  };
  state.statsHistory.push(finishedStats);
  if (state.statsHistory.length > 7) {
    state.statsHistory.shift();
  }
  state.dailyStats = createEmptyDailyStats(newDay);
  emitEvent('daily_stats_rolled', finishedStats);
}

export function incrementDailyTripCounters({ broken = false, distanceKm = 0, winterOnWinterTires = false } = {}) {
  if (broken) {
    state.dailyStats.ordersBroken += 1;
    state.lifetimeStats.totalTripsFailed += 1;
  } else {
    state.dailyStats.ordersCompleted += 1;
    state.lifetimeStats.totalTripsCompleted += 1;
    state.lifetimeStats.totalKmDriven = Math.round((state.lifetimeStats.totalKmDriven + distanceKm) * 10) / 10;
    if (winterOnWinterTires) {
      state.lifetimeStats.winterTripsWithWinterTires += 1;
    }
  }
}

export function setUnpaidUpkeepState(unpaidDays, halted) {
  state.unpaidUpkeepDays = Math.max(0, unpaidDays);
  state.upkeepHalted = Boolean(halted);
  emitEvent('upkeep_status_changed', {
    unpaidUpkeepDays: state.unpaidUpkeepDays,
    upkeepHalted: state.upkeepHalted
  });
}

// --- Мутации рейтинга и блокировок агрегатора ---

export function recalculateParkRating() {
  if (state.lastRatings.length === 0) {
    state.parkRating = CONFIG.INITIAL.PARK_RATING;
    return state.parkRating;
  }
  const sum = state.lastRatings.reduce((acc, val) => acc + val, 0);
  const avg = sum / state.lastRatings.length;
  state.parkRating = clamp(Math.round(avg * 100) / 100, 1.0, 5.0);
  return state.parkRating;
}

export function pushPassengerRating(score) {
  const clampedScore = clamp(Math.round(score * 100) / 100, 1.0, 5.0);
  state.lastRatings.push(clampedScore);
  if (state.lastRatings.length > CONFIG.INITIAL.RATING_WINDOW_SIZE) {
    state.lastRatings.shift();
  }
  const prevRating = state.parkRating;
  const nextRating = recalculateParkRating();

  // Проверка падения ниже критического порога 3.0 (после статуса новичка)
  const isNovice = state.lifetimeStats.totalTripsCompleted < CONFIG.INITIAL.NOVICE_TRIPS_COUNT;
  if (
    !isNovice &&
    nextRating < CONFIG.ORDERS.RATING.CRITICAL_RATING_THRESHOLD &&
    state.aggregatorBlockRemainingSec <= 0 &&
    state.aggregatorCooldownRemainingSec <= 0
  ) {
    state.aggregatorBlockRemainingSec = CONFIG.ORDERS.RATING.AGGREGATOR_BAN_DURATION_SEC;
    state.aggregatorCooldownRemainingSec =
      CONFIG.ORDERS.RATING.AGGREGATOR_BAN_DURATION_SEC + CONFIG.ORDERS.RATING.AGGREGATOR_POST_BAN_COOLDOWN_SEC;
    emitEvent('aggregator_blocked', { durationSec: state.aggregatorBlockRemainingSec });
  }

  emitEvent('rating_changed', {
    score: clampedScore,
    prevRating,
    parkRating: nextRating,
    isNovice
  });
  return nextRating;
}

export function applyDirectRatingPenalty(penalty) {
  if (penalty <= 0) return state.parkRating;
  // Добавляем штрафную запись или сдвигаем окно оценок для честного влияния на среднее
  const targetRating = clamp(state.parkRating - penalty, 1.0, 5.0);
  if (state.lastRatings.length === 0) {
    state.lastRatings.push(targetRating);
  } else {
    for (let i = 0; i < state.lastRatings.length; i += 1) {
      state.lastRatings[i] = clamp(Math.round((state.lastRatings[i] - penalty) * 100) / 100, 1.0, 5.0);
    }
  }
  return recalculateParkRating();
}

export function tickAggregatorTimers(dtSec) {
  if (state.aggregatorBlockRemainingSec > 0) {
    state.aggregatorBlockRemainingSec = Math.max(0, state.aggregatorBlockRemainingSec - dtSec);
  }
  if (state.aggregatorCooldownRemainingSec > 0) {
    state.aggregatorCooldownRemainingSec = Math.max(0, state.aggregatorCooldownRemainingSec - dtSec);
  }
}

// --- Мутации игрового времени ---

export function setGameTime(day, seasonIndex, minuteOfDay) {
  state.gameTime.day = day;
  state.gameTime.seasonIndex = seasonIndex;
  state.gameTime.minuteOfDay = minuteOfDay;
}

// --- Мутации автомобилей и б/у рынка ---

export function getCarById(carId) {
  return state.cars.find((c) => c.id === carId) || null;
}

export function addCar(carObj) {
  state.cars.push(carObj);
  emitEvent('cars_changed', { action: 'add', car: carObj });
}

export function removeCar(carId) {
  const idx = state.cars.findIndex((c) => c.id === carId);
  if (idx === -1) return false;
  const [removed] = state.cars.splice(idx, 1);

  // Отвязываем водителей и владельца
  for (const d of state.drivers) {
    if (d.assignedCarId === carId) {
      d.assignedCarId = null;
      if (d.status === 'working') {
        d.status = 'idle';
      }
    }
  }
  if (state.playerDriver.assignedCarId === carId) {
    state.playerDriver.assignedCarId = null;
    state.playerDriver.isOnLine = false;
    state.playerDriver.status = 'idle';
  }

  emitEvent('cars_changed', { action: 'remove', car: removed });
  return true;
}

export function updateCar(carId, patchOrUpdater) {
  const car = getCarById(carId);
  if (!car) return null;

  if (typeof patchOrUpdater === 'function') {
    patchOrUpdater(car);
  } else {
    Object.assign(car, patchOrUpdater);
  }

  car.parts.engine = clamp(car.parts.engine, 0, 100);
  car.parts.suspension = clamp(car.parts.suspension, 0, 100);
  car.tires.condition = clamp(car.tires.condition, 0, 100);
  car.fuel = clamp(car.fuel, 0, 100);
  car.cleanliness = clamp(car.cleanliness, 0, 100);
  car.condition = computeOverallCondition(
    car.parts.engine,
    car.parts.suspension,
    car.tires.condition
  );

  return car;
}

export function setUsedCarMarket(offers, nextRefreshTotalHours) {
  state.usedCarMarket.offers = offers;
  state.usedCarMarket.nextRefreshTotalHours = nextRefreshTotalHours;
  emitEvent('used_market_changed', state.usedCarMarket);
}

export function removeUsedCarOffer(offerId) {
  state.usedCarMarket.offers = state.usedCarMarket.offers.filter((o) => o.id !== offerId);
  emitEvent('used_market_changed', state.usedCarMarket);
}

export function unlockPermanentWinterTires() {
  state.permanentWinterTiresUnlocked = true;
  for (const car of state.cars) {
    car.ownedTireSets.winter = true;
  }
  emitEvent('permanent_winter_tires_unlocked');
}

// --- Мутации водителей и игрока-водителя ---

export function getDriverById(driverId) {
  return state.drivers.find((d) => d.id === driverId) || null;
}

export function addDriver(driverObj) {
  state.drivers.push(driverObj);
  emitEvent('drivers_changed', { action: 'add', driver: driverObj });
}

export function removeDriver(driverId) {
  const idx = state.drivers.findIndex((d) => d.id === driverId);
  if (idx === -1) return false;
  const [removed] = state.drivers.splice(idx, 1);
  emitEvent('drivers_changed', { action: 'remove', driver: removed });
  return true;
}

export function updateDriver(driverId, patchOrUpdater) {
  const driver = getDriverById(driverId);
  if (!driver) return null;
  if (typeof patchOrUpdater === 'function') {
    patchOrUpdater(driver);
  } else {
    Object.assign(driver, patchOrUpdater);
  }
  driver.currentStamina = clamp(driver.currentStamina, 0, driver.staminaMax);
  return driver;
}

export function setDriverCandidates(list, nextRefreshTotalHours) {
  state.driverCandidates.list = list;
  state.driverCandidates.nextRefreshTotalHours = nextRefreshTotalHours;
  emitEvent('driver_candidates_changed', state.driverCandidates);
}

export function removeDriverCandidate(candidateId) {
  state.driverCandidates.list = state.driverCandidates.list.filter((c) => c.id !== candidateId);
  emitEvent('driver_candidates_changed', state.driverCandidates);
}

export function setPlayerDriverState(patch) {
  Object.assign(state.playerDriver, patch);
  emitEvent('player_driver_changed', state.playerDriver);
}

// --- Мутации территории и строительства (8 слотов) ---

export function setBuildingSlot(slotIndex, buildingObjOrNull) {
  if (slotIndex < 0 || slotIndex >= CONFIG.INITIAL.BUILDING_SLOTS) return false;
  state.buildings[slotIndex] = buildingObjOrNull;
  emitEvent('buildings_changed', { slotIndex, building: buildingObjOrNull });
  return true;
}

export function updateBuildingSlot(slotIndex, patchOrUpdater) {
  if (slotIndex < 0 || slotIndex >= CONFIG.INITIAL.BUILDING_SLOTS) return null;
  const b = state.buildings[slotIndex];
  if (!b) return null;
  if (typeof patchOrUpdater === 'function') {
    patchOrUpdater(b);
  } else {
    Object.assign(b, patchOrUpdater);
  }
  return b;
}

// --- Мутации очереди заказов и активных поездок ---

export function addOrder(orderObj, { silent = false } = {}) {
  if (state.orders.length >= CONFIG.ORDERS.MAX_QUEUE_SIZE) return false;
  state.orders.push(orderObj);
  emitEvent('orders_changed', { action: 'add', order: orderObj, silent });
  return true;
}

export function removeOrder(orderId) {
  const idx = state.orders.findIndex((o) => o.id === orderId);
  if (idx === -1) return null;
  const [removed] = state.orders.splice(idx, 1);
  emitEvent('orders_changed', { action: 'remove', order: removed });
  return removed;
}

export function updateOrder(orderId, patchOrUpdater) {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return null;
  if (typeof patchOrUpdater === 'function') {
    patchOrUpdater(order);
  } else {
    Object.assign(order, patchOrUpdater);
  }
  return order;
}

export function setOrderSpawnTimer(sec) {
  state.orderSpawnTimerSec = Math.max(0.2, sec);
}

export function addActiveTrip(tripObj) {
  state.activeTrips.push(tripObj);
  emitEvent('trips_changed', { action: 'start', trip: tripObj });
}

export function updateActiveTrip(tripId, patchOrUpdater) {
  const trip = state.activeTrips.find((t) => t.id === tripId);
  if (!trip) return null;
  if (typeof patchOrUpdater === 'function') {
    patchOrUpdater(trip);
  } else {
    Object.assign(trip, patchOrUpdater);
  }
  return trip;
}

export function removeActiveTrip(tripId) {
  const idx = state.activeTrips.findIndex((t) => t.id === tripId);
  if (idx === -1) return null;
  const [removed] = state.activeTrips.splice(idx, 1);
  emitEvent('trips_changed', { action: 'end', trip: removed });
  return removed;
}

// --- Ежедневные задания, достижения, серия входов, реклама, престиж, туториал ---

export function setDailyTasks(day, items) {
  state.dailyTasks = { day, items };
  emitEvent('daily_tasks_changed', state.dailyTasks);
}

export function updateDailyTask(taskId, patchOrUpdater) {
  const task = state.dailyTasks.items.find((t) => t.id === taskId);
  if (!task) return null;
  if (typeof patchOrUpdater === 'function') {
    patchOrUpdater(task);
  } else {
    Object.assign(task, patchOrUpdater);
  }
  emitEvent('daily_tasks_changed', state.dailyTasks);
  return task;
}

export function unlockAchievement(achievementId) {
  if (state.achievements[achievementId]) return false;
  state.achievements[achievementId] = {
    unlockedAtDay: state.gameTime.day
  };
  emitEvent('achievement_unlocked', { id: achievementId });
  return true;
}

export function setLoginStreakState(streak, lastLoginDate, pendingRewardObj = null) {
  state.loginStreak = streak;
  state.lastLoginDate = lastLoginDate;
  state.pendingLoginReward = pendingRewardObj;
  emitEvent('login_streak_changed', {
    loginStreak: streak,
    lastLoginDate,
    pendingLoginReward: pendingRewardObj
  });
}

export function addPrestigePoints(points) {
  state.prestigePoints = Math.max(0, state.prestigePoints + points);
  emitEvent('prestige_changed', { prestigePoints: state.prestigePoints });
}

export function setAdRevenueBoost(untilTimestamp) {
  state.adBoosts.untilTimestamp = untilTimestamp;
  emitEvent('ad_boost_changed', state.adBoosts);
}

export function advanceTutorialByStepId(stepId) {
  if (state.tutorial.completed) return false;
  const currentStep = CONFIG.TUTORIAL.STEPS[state.tutorial.stepIndex];
  if (!currentStep || currentStep.id !== stepId) return false;

  state.tutorial.welcomeShown = true;
  state.tutorial.stepIndex += 1;
  if (state.tutorial.stepIndex >= CONFIG.TUTORIAL.STEPS.length) {
    state.tutorial.completed = true;
    emitEvent('tutorial_completed');
  }
  emitEvent('tutorial_changed', state.tutorial);
  return true;
}

export function acceptTutorialWelcome() {
  state.tutorial.welcomeShown = true;
  emitEvent('tutorial_changed', state.tutorial);
}

export function restartTutorial() {
  state.tutorial.stepIndex = 0;
  state.tutorial.completed = false;
  state.tutorial.welcomeShown = false;
  emitEvent('tutorial_changed', state.tutorial);
}

export function skipTutorial() {
  state.tutorial.stepIndex = CONFIG.TUTORIAL.STEPS.length;
  state.tutorial.completed = true;
  state.tutorial.welcomeShown = true;
  emitEvent('tutorial_changed', state.tutorial);
}

// --- Настройки и Runtime ---

export function updateSettings(patch) {
  Object.assign(state.settings, patch);
  emitEvent('settings_changed', state.settings);
}

export function setPauseReason(reasonKey, active) {
  if (!(reasonKey in state.runtime.pauseReasons)) return state.runtime.isPaused;
  state.runtime.pauseReasons[reasonKey] = Boolean(active);
  const nextPaused = Object.values(state.runtime.pauseReasons).some(Boolean);
  const changed = state.runtime.isPaused !== nextPaused;
  state.runtime.isPaused = nextPaused;
  if (changed) {
    emitEvent('pause_changed', {
      isPaused: state.runtime.isPaused,
      reasons: { ...state.runtime.pauseReasons }
    });
  }
  return state.runtime.isPaused;
}

export function setActiveTab(tabId) {
  state.runtime.activeTab = tabId;
  emitEvent('tab_changed', { tabId });
}

export function setSelectedSlotIndex(slotIndex) {
  state.runtime.selectedSlotIndex = slotIndex;
  emitEvent('slot_selected', { slotIndex });
}

export function setLastInterstitialTimestamp(ts) {
  state.runtime.lastInterstitialTimestamp = ts;
}

export function setAuthRuntimeState(patch) {
  Object.assign(state.runtime.auth, patch);
  emitEvent('auth_changed', { ...state.runtime.auth });
}

export function pushFloatingFeedback({ text, subtext = '', color = '#4caf50', xNorm = null, yNorm = null }) {
  const list = state.runtime.floatingFeedbacks;
  if (list.length >= 24) {
    list.shift();
  }
  list.push({
    id: generateId('fb'),
    text,
    subtext,
    color,
    xNorm: xNorm ?? 0.3 + Math.random() * 0.4,
    yNorm: yNorm ?? 0.42 + Math.random() * 0.2,
    ageSec: 0,
    ttlSec: 2.1
  });
  emitEvent('floating_feedback', list[list.length - 1]);
}

export function tickFloatingFeedbacks(dtSec) {
  const list = state.runtime.floatingFeedbacks;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    list[i].ageSec += dtSec;
    if (list[i].ageSec >= list[i].ttlSec) {
      list.splice(i, 1);
    }
  }
}

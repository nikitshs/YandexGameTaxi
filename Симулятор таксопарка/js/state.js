// js/state.js
// Единый источник состояния игры v3: автопарк, 7 ресурсов склада, 5 секторов земли, 12 слотов,
// 16 зданий, 2-сменный персонал с событиями отлучек, контроль директора и итоги дня

import { CONFIG } from './config.js';
import { L, setLang } from './i18n.js';

const listeners = new Map();
let uidCounter = 1;

export function generateId(prefix = 'id') {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}`;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function computeOverallCondition(engine, suspension, tireCondition) {
  return Math.round((engine + suspension + tireCondition) / 3);
}

export function generateLicensePlate() {
  const letters = ['А', 'В', 'Е', 'К', 'М', 'Н', 'О', 'Р', 'С', 'Т', 'У', 'Х'];
  const pick = () => letters[Math.floor(Math.random() * letters.length)];
  const num = String(100 + Math.floor(Math.random() * 900));
  const regions = ['777', '799', '797', '977', '198'];
  const reg = regions[Math.floor(Math.random() * regions.length)];
  return `${pick()} ${num} ${pick()}${pick()} ${reg}`;
}

export function createEmptyDailyStats(day = 1) {
  return {
    day,
    revenue: 0,
    tips: 0,
    roadsideIncome: 0,
    bonuses: 0,
    branchIncome: 0,
    fuel: 0,
    consumables: 0,
    supplies: 0,
    wash: 0,
    driverSalaries: 0,
    staffSalaries: 0,
    salaries: 0,
    repairs: 0,
    upkeep: 0,
    fines: 0,
    finePenalties: 0,
    construction: 0,
    landPurchases: 0,
    carPurchases: 0,
    ordersCompleted: 0,
    ordersBroken: 0,
    hourlyNet: new Array(24).fill(0)
  };
}

export function createStarterCar() {
  const initCar = CONFIG.INITIAL.CAR;
  const classCfg = CONFIG.CARS.CLASSES[initCar.carClass];
  const condition = computeOverallCondition(initCar.engine, initCar.suspension, initCar.tireCondition);

  return {
    id: 'car_starter_1',
    modelKey: initCar.modelKey,
    name: initCar.nameRu,
    nameEn: initCar.nameEn,
    plate: generateLicensePlate(),
    class: initCar.carClass,
    condition,
    parts: {
      engine: initCar.engine,
      suspension: initCar.suspension
    },
    fuel: initCar.fuel,
    cleanliness: initCar.cleanliness,
    tires: {
      type: initCar.tireType, // 'summer' | 'winter'
      condition: initCar.tireCondition
    },
    ownedTireSets: {
      summer: true,
      winter: false
    },
    mileage: initCar.mileage,
    isUsed: true,
    hasHiddenDefect: false,
    defectRevealed: true,
    isBroken: false,
    tirePenaltyBreakdown: false,
    hardLockRealSec: 0,
    status: 'idle', // idle | awaiting_manual | in_service | in_repair | on_trip
    inCity: false,
    serviceTask: null,
    purchasePrice: initCar.purchasePrice,
    dailyUpkeep: classCfg.dailyUpkeep
  };
}

function createInitialLandSectors() {
  const sectors = {};
  for (const id of Object.keys(CONFIG.LAND_SECTORS)) {
    sectors[id] = false;
  }
  return sectors;
}

function createInitialBuildSlots() {
  const slots = {};
  for (const cfg of Object.values(CONFIG.BUILD_SLOTS)) {
    slots[cfg.id] = {
      id: cfg.id,
      sectorId: cfg.sectorId,
      slotType: cfg.slotType,
      buildingId: null
    };
  }
  return slots;
}

function createInitialZones() {
  const zones = {};
  for (const [id, cfg] of Object.entries(CONFIG.ZONES)) {
    zones[id] = {
      id,
      slotId: null,
      level: cfg.startLevel,
      targetLevel: cfg.startLevel,
      isConstructing: false,
      buildRemainingSec: 0,
      buildTotalSec: 0,
      investedCost: 0,
      isBroken: false,
      usesSinceBreakdown: 0,
      totalServed: 0,
      todayRevenue: 0
    };
  }
  return zones;
}

function createInitialWarehouse() {
  const stock = {};
  const levels = {};
  const quality = {};
  for (const [id, cfg] of Object.entries(CONFIG.WAREHOUSE.RESOURCES)) {
    stock[id] = cfg.start;
    levels[id] = 1;
    quality[id] = 1.0;
  }
  return {
    stock,
    levels,
    quality,
    deliveries: [], // [{ id, resourceId, tierId, amount, remainingSec, totalSec, status: 'in_transit'|'awaiting_receive' }]
    lowAlertSent: {}
  };
}

function createShiftSlot() {
  return {
    level: 0,
    wageAcc: 0,
    salaryBonusMult: 1.0,
    breakKind: null, // null | 'lunch' | 'smoke' | 'restroom' | 'handover'
    breakRemainingSec: 0,
    breakTotalSec: 0,
    nextBreakInSec: 45 + Math.random() * 40,
    lunchTakenToday: false
  };
}

function createInitialStaff() {
  const staff = {};
  for (const id of Object.keys(CONFIG.STAFF_ROLES)) {
    staff[id] = {
      id,
      shifts: {
        day: createShiftSlot(),
        night: createShiftSlot()
      }
    };
  }
  return staff;
}

function createInitialMarket() {
  return {
    priceMultipliers: { fuel: 1.0, energy: 1.0, chem: 1.0, parts: 1.0, oil: 1.0, tires: 1.0, provisions: 1.0 },
    prevPriceMultipliers: { fuel: 1.0, energy: 1.0, chem: 1.0, parts: 1.0, oil: 1.0, tires: 1.0, provisions: 1.0 },
    competitorDrift: 1.0,
    activeEvent: null,
    nextEventInHours: CONFIG.MARKET.FIRST_EVENT_HOURS,
    nextDriftInHours: CONFIG.MARKET.DRIFT_INTERVAL_HOURS,
    recentLog: [],
    dailyOutlookRu: 'Рынок стабилен — следите за сменой сезонов и стоимостью топлива.',
    dailyOutlookEn: 'Market is steady — watch seasonal tire shifts and fuel benchmarks.'
  };
}

function createInitialPlotOps() {
  return {
    promoFocus: 'balanced',
    activeTender: null,
    tenderOffers: [],
    roadsideReservePct: 30,
    seasonalTireOrder: false,
    tireSeasonGraceHours: 0,
    lastTireWarningKey: '',
    selectedSupplierTier: 'standard',
    roadsideClientsToday: 0,
    trainingCooldowns: {}
  };
}

function createInitialDirector() {
  return {
    idleRealSec: 0,
    discipline: 1.0,
    activeIncident: null,
    nextIncidentInHours: CONFIG.DIRECTOR.INCIDENT_MIN_HOURS + 1.0,
    ignoredCount: 0,
    aggregatorFrozen: false
  };
}

function createInitialMarketing() {
  const m = {};
  for (const ch of CONFIG.MARKETING) m[ch.id] = 0;
  return m;
}

function createInitialBranches() {
  const b = {};
  for (const br of CONFIG.BRANCHES) b[br.id] = 0;
  return b;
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
    landSectors: createInitialLandSectors(),
    buildSlots: createInitialBuildSlots(),
    zones: createInitialZones(),
    warehouse: createInitialWarehouse(),
    staff: createInitialStaff(),
    pricing: {
      classOffsets: { economy: 0, comfort: 0, business: 0, electro: 0 },
      parkCommission: 22
    },
    research: {},
    marketing: createInitialMarketing(),
    bank: {
      depositBalance: 0
    },
    branches: createInitialBranches(),
    fines: [],
    market: createInitialMarket(),
    plotOps: createInitialPlotOps(),
    director: createInitialDirector(),
    raiseDemands: [],
    orders: [],
    activeTrips: [],
    gameTime: {
      day: startDay,
      seasonIndex: CONFIG.INITIAL.START_SEASON_INDEX,
      minuteOfDay: CONFIG.INITIAL.START_MINUTE_OF_DAY
    },
    dailyStats: createEmptyDailyStats(startDay),
    statsHistory: [],
    lifetimeStats: {
      totalTripsCompleted: 0,
      totalTripsFailed: 0,
      totalRevenueEarned: 0,
      totalTipsEarned: 0,
      finesPaidCount: 0,
      finesPaidTotal: 0,
      finePenaltiesPaidTotal: 0,
      totalKmDriven: 0,
      winterTripsWithWinterTires: 0,
      manualServicesDone: 0,
      refuelsDone: 0,
      washesDone: 0,
      repairsDone: 0,
      supplyOrdersPlaced: 0,
      maxMoneyReached: CONFIG.INITIAL.MONEY
    },
    playerDriver: {
      id: CONFIG.INITIAL.PLAYER_DRIVER.id,
      name: CONFIG.INITIAL.PLAYER_DRIVER.nameRu,
      skill: CONFIG.INITIAL.PLAYER_DRIVER.skill,
      politeness: CONFIG.INITIAL.PLAYER_DRIVER.politeness,
      speed: CONFIG.INITIAL.PLAYER_DRIVER.speed,
      assignedCarId: null,
      isOnLine: false,
      status: 'idle'
    },
    usedCarMarket: { offers: [], nextRefreshTotalHours: 0 },
    driverCandidates: { list: [], nextRefreshTotalHours: 0 },
    quest: {
      index: 0,
      claimedUpTo: -1,
      readyToClaim: false
    },
    achievements: preserved.achievements ? { ...preserved.achievements } : {},
    loginStreak: preserved.loginStreak ?? 0,
    lastLoginDate: preserved.lastLoginDate ?? null,
    pendingLoginReward: preserved.pendingLoginReward ?? null,
    prestigePoints: preserved.prestigePoints ?? 0,
    purchases: preserved.purchases
      ? { ...preserved.purchases }
      : { noAds: false, starterPack: false, vipMagnate: false },
    adBoosts: {
      untilTimestamp: preserved.adBoosts?.untilTimestamp ?? 0,
      nextCashAdTimestamp: preserved.adBoosts?.nextCashAdTimestamp ?? 0
    },
    settings: preserved.settings
      ? { ...preserved.settings }
      : {
          lang: 'ru',
          soundEnabled: true,
          lowGraphics: false,
          orderPopupsEnabled: true,
          autoAssignOrders: true
        },
    unpaidUpkeepDays: 0,
    upkeepHalted: false,
    aggregatorBlockRemainingSec: 0,
    aggregatorCooldownRemainingSec: 0,
    orderSpawnTimerSec: 2.2,

    runtime: {
      simSpeed: 1,
      isPaused: false,
      pauseReasons: {
        manual: false,
        hidden: false,
        ad: false,
        modal: false,
        sdkPause: false,
        authDialog: false,
        dayReport: false
      },
      activeModal: null, // null | 'garage' | 'supply' | 'staff' | 'fines' | 'empire' | 'orders' | 'building' | 'slot_build' | 'land_buy'
      modalSubTab: {},
      selectedBuildingId: null,
      selectedSlotId: null,
      selectedSectorId: null,
      daySummaryReport: null,
      pendingWaybillId: null,
      hoveredPick: null,
      activeMiniGame: null,
      lastRideMiniGameMode: '',
      floatingFeedbacks: [],
      lastInterstitialTimestamp: 0,
      auth: {
        sdkAvailable: false,
        isAuthorized: false,
        playerName: 'Гость',
        playerPhoto: '',
        uniqueId: '',
        cloudSyncState: 'local',
        lastSavedAt: 0
      }
    }
  };
}

let state = createInitialStateObject();

export function getState() {
  return state;
}

export function getCarDisplayName(car) {
  if (!car) return '';
  if (state.settings.lang === 'en' && car.nameEn) return car.nameEn;
  return car.name;
}

export function subscribe(eventName, callback) {
  if (!listeners.has(eventName)) {
    listeners.set(eventName, new Set());
  }
  listeners.get(eventName).add(callback);
  return () => listeners.get(eventName)?.delete(callback);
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
        purchases: state.purchases,
        adBoosts: state.adBoosts,
        settings: state.settings
      }
    : {
        purchases: state.purchases,
        settings: state.settings
      };

  state = createInitialStateObject(preserved);
  setLang(state.settings.lang || 'ru');
  emitEvent('state_reset', state);
  emitEvent('state_changed', { reason: 'reset' });
}

export function hydrateStateFromSave(loadedData) {
  const base = createInitialStateObject();

  const mergedLandSectors = { ...base.landSectors, ...(loadedData.landSectors || {}) };
  const mergedBuildSlots = createInitialBuildSlots();
  if (loadedData.buildSlots) {
    for (const key of Object.keys(mergedBuildSlots)) {
      if (loadedData.buildSlots[key]) {
        mergedBuildSlots[key] = { ...mergedBuildSlots[key], ...loadedData.buildSlots[key] };
      }
    }
  }

  const mergedZones = createInitialZones();
  if (loadedData.zones && typeof loadedData.zones === 'object') {
    for (const key of Object.keys(mergedZones)) {
      if (loadedData.zones[key]) {
        mergedZones[key] = {
          ...mergedZones[key],
          ...loadedData.zones[key],
          isBroken: Boolean(loadedData.zones[key].isBroken),
          usesSinceBreakdown: Number(loadedData.zones[key].usesSinceBreakdown) || 0,
          totalServed: Number(loadedData.zones[key].totalServed) || 0,
          todayRevenue: Number(loadedData.zones[key].todayRevenue) || 0
        };
      }
    }
  }

  const mergedStaff = createInitialStaff();
  if (loadedData.staff && typeof loadedData.staff === 'object') {
    for (const roleId of Object.keys(mergedStaff)) {
      const savedRole = loadedData.staff[roleId];
      if (!savedRole) continue;
      for (const shiftKey of ['day', 'night']) {
        if (savedRole.shifts?.[shiftKey]) {
          mergedStaff[roleId].shifts[shiftKey] = {
            ...mergedStaff[roleId].shifts[shiftKey],
            ...savedRole.shifts[shiftKey],
            level: clamp(Number(savedRole.shifts[shiftKey].level) || 0, 0, 5),
            salaryBonusMult: Math.max(1.0, Number(savedRole.shifts[shiftKey].salaryBonusMult) || 1.0)
          };
        }
      }
    }
  }

  const mergedWarehouse = createInitialWarehouse();
  if (loadedData.warehouse?.stock) {
    for (const key of Object.keys(mergedWarehouse.stock)) {
      if (Number.isFinite(Number(loadedData.warehouse.stock[key]))) {
        mergedWarehouse.stock[key] = Math.max(0, Number(loadedData.warehouse.stock[key]));
      }
    }
  }
  if (loadedData.warehouse?.levels) {
    for (const key of Object.keys(mergedWarehouse.levels)) {
      const lvl = Number(loadedData.warehouse.levels[key]);
      if (Number.isFinite(lvl) && lvl >= 1) {
        mergedWarehouse.levels[key] = clamp(Math.round(lvl), 1, CONFIG.WAREHOUSE.STORAGE_UPGRADES.MAX_LEVEL);
      }
    }
  }
  if (loadedData.warehouse?.quality) {
    for (const key of Object.keys(mergedWarehouse.quality)) {
      const q = Number(loadedData.warehouse.quality[key]);
      if (Number.isFinite(q) && q > 0) mergedWarehouse.quality[key] = clamp(q, 0.7, 1.3);
    }
  }
  if (Array.isArray(loadedData.warehouse?.deliveries)) {
    mergedWarehouse.deliveries = loadedData.warehouse.deliveries;
  }

  const mergedMarket = {
    ...base.market,
    ...(loadedData.market || {}),
    priceMultipliers: { ...base.market.priceMultipliers, ...(loadedData.market?.priceMultipliers || {}) },
    prevPriceMultipliers: { ...base.market.prevPriceMultipliers, ...(loadedData.market?.prevPriceMultipliers || {}) },
    recentLog: Array.isArray(loadedData.market?.recentLog) ? loadedData.market.recentLog : []
  };

  const mergedPlotOps = {
    ...base.plotOps,
    ...(loadedData.plotOps || {}),
    tenderOffers: Array.isArray(loadedData.plotOps?.tenderOffers) ? loadedData.plotOps.tenderOffers : [],
    trainingCooldowns: { ...(loadedData.plotOps?.trainingCooldowns || {}) }
  };

  const mergedDirector = {
    ...base.director,
    ...(loadedData.director || {})
  };

  state = {
    ...base,
    ...loadedData,
    landSectors: mergedLandSectors,
    buildSlots: mergedBuildSlots,
    zones: mergedZones,
    staff: mergedStaff,
    warehouse: mergedWarehouse,
    pricing: {
      ...base.pricing,
      ...(loadedData.pricing || {}),
      classOffsets: { ...base.pricing.classOffsets, ...(loadedData.pricing?.classOffsets || {}) }
    },
    research: { ...(loadedData.research || {}) },
    marketing: { ...base.marketing, ...(loadedData.marketing || {}) },
    bank: { depositBalance: Math.max(0, Number(loadedData.bank?.depositBalance) || 0) },
    branches: { ...base.branches, ...(loadedData.branches || {}) },
    fines: Array.isArray(loadedData.fines) ? loadedData.fines : [],
    market: mergedMarket,
    plotOps: mergedPlotOps,
    director: mergedDirector,
    raiseDemands: Array.isArray(loadedData.raiseDemands) ? loadedData.raiseDemands : [],
    gameTime: { ...base.gameTime, ...(loadedData.gameTime || {}) },
    dailyStats: {
      ...base.dailyStats,
      ...(loadedData.dailyStats || {}),
      hourlyNet:
        Array.isArray(loadedData.dailyStats?.hourlyNet) && loadedData.dailyStats.hourlyNet.length === 24
          ? [...loadedData.dailyStats.hourlyNet]
          : new Array(24).fill(0)
    },
    lifetimeStats: { ...base.lifetimeStats, ...(loadedData.lifetimeStats || {}) },
    playerDriver: { ...base.playerDriver, ...(loadedData.playerDriver || {}) },
    quest: { ...base.quest, ...(loadedData.quest || {}) },
    purchases: { ...base.purchases, ...(loadedData.purchases || {}) },
    adBoosts: {
      untilTimestamp: Number(loadedData.adBoosts?.untilTimestamp) || 0,
      nextCashAdTimestamp: Number(loadedData.adBoosts?.nextCashAdTimestamp) || 0
    },
    settings: { ...base.settings, ...(loadedData.settings || {}) },
    runtime: {
      ...base.runtime,
      auth: { ...state.runtime.auth }
    }
  };

  if (Array.isArray(state.cars)) {
    for (const c of state.cars) {
      c.inCity = Boolean(c.inCity);
      if (!c.plate) c.plate = generateLicensePlate();
      if (c.tires && c.tires.type !== 'winter' && c.tires.type !== 'summer') {
        c.tires.type = state.gameTime.seasonIndex >= 2 ? 'winter' : 'summer';
      }
      if (!c.ownedTireSets) {
        c.ownedTireSets = { summer: c.tires?.type === 'summer', winter: c.tires?.type === 'winter' };
      }
      c.tirePenaltyBreakdown = Boolean(c.tirePenaltyBreakdown);
      c.hardLockRealSec = Math.max(0, Number(c.hardLockRealSec) || 0);
      if (c.serviceTask && typeof c.serviceTask.arrivedAtBay !== 'boolean') {
        c.serviceTask.arrivedAtBay = true;
      }
    }
  }
  if (Array.isArray(state.drivers)) {
    for (const d of state.drivers) {
      if (!Number.isFinite(Number(d.rating))) {
        d.rating = clamp(Math.round((2.5 + (d.skill || 2) * 0.38 + (d.politeness || 3) * 0.14) * 100) / 100, 2.5, 4.95);
      }
      d.tripsCompleted = d.tripsCompleted || 0;
      d.finesCount = d.finesCount || 0;
      d.tipsEarned = d.tipsEarned || 0;
    }
  }
  if (Array.isArray(state.activeTrips)) {
    const cleaned = [];
    for (const t of state.activeTrips) {
      if (t.isManualRide) {
        const c = state.cars.find((car) => car.id === t.carId);
        if (c && c.status === 'on_trip') c.status = 'idle';
        continue;
      }
      if (typeof t.departedView !== 'boolean') t.departedView = true;
      cleaned.push(t);
    }
    state.activeTrips = cleaned;
  }

  setLang(state.settings.lang || 'ru');
  emitEvent('state_hydrated', state);
  emitEvent('state_changed', { reason: 'hydrate' });
}

export function adjustMoney(delta, category = 'other', meta = {}) {
  const roundedDelta = Math.round(delta);
  if (roundedDelta === 0) return state.money;

  state.money = Math.max(0, state.money + roundedDelta);
  if (state.money > state.lifetimeStats.maxMoneyReached) {
    state.lifetimeStats.maxMoneyReached = state.money;
  }

  const currentHour = clamp(Math.floor(state.gameTime.minuteOfDay / 60), 0, 23);
  if (category !== 'bank_transfer') {
    state.dailyStats.hourlyNet[currentHour] += roundedDelta;
  }

  if (roundedDelta > 0) {
    if (category === 'trip_revenue') {
      state.dailyStats.revenue += roundedDelta;
      state.lifetimeStats.totalRevenueEarned += roundedDelta;
    } else if (category === 'tips') {
      state.dailyStats.tips = (state.dailyStats.tips || 0) + roundedDelta;
      state.lifetimeStats.totalRevenueEarned += roundedDelta;
    } else if (category === 'roadside_income') {
      state.dailyStats.roadsideIncome = (state.dailyStats.roadsideIncome || 0) + roundedDelta;
      state.lifetimeStats.totalRevenueEarned += roundedDelta;
    } else if (category === 'branch_income') {
      state.dailyStats.branchIncome += roundedDelta;
      state.lifetimeStats.totalRevenueEarned += roundedDelta;
    } else if (category !== 'bank_transfer') {
      state.dailyStats.bonuses += roundedDelta;
    }
  } else if (category !== 'bank_transfer') {
    const absAmount = Math.abs(roundedDelta);
    switch (category) {
      case 'fuel':
        state.dailyStats.fuel += absAmount;
        break;
      case 'consumables':
      case 'supplies':
      case 'wash':
        state.dailyStats.consumables = (state.dailyStats.consumables || 0) + absAmount;
        state.dailyStats.supplies += absAmount;
        break;
      case 'driver_salaries':
        state.dailyStats.driverSalaries = (state.dailyStats.driverSalaries || 0) + absAmount;
        state.dailyStats.salaries += absAmount;
        break;
      case 'staff_salaries':
      case 'salaries':
        state.dailyStats.staffSalaries = (state.dailyStats.staffSalaries || 0) + absAmount;
        state.dailyStats.salaries += absAmount;
        break;
      case 'repairs':
        state.dailyStats.repairs += absAmount;
        break;
      case 'upkeep':
        state.dailyStats.upkeep += absAmount;
        break;
      case 'fines':
        state.dailyStats.fines = (state.dailyStats.fines || 0) + absAmount;
        break;
      case 'fine_penalties':
        state.dailyStats.finePenalties = (state.dailyStats.finePenalties || 0) + absAmount;
        break;
      case 'land_purchase':
        state.dailyStats.landPurchases = (state.dailyStats.landPurchases || 0) + absAmount;
        break;
      case 'construction':
        state.dailyStats.construction += absAmount;
        break;
      case 'car_purchase':
        state.dailyStats.carPurchases += absAmount;
        break;
      default:
        state.dailyStats.consumables = (state.dailyStats.consumables || 0) + absAmount;
        state.dailyStats.supplies += absAmount;
        break;
    }
  }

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
  for (const z of Object.values(state.zones)) {
    z.todayRevenue = 0;
  }
  if (state.plotOps) state.plotOps.roadsideClientsToday = 0;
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
}

export function recalculateParkRating() {
  if (state.lastRatings.length === 0) {
    state.parkRating = CONFIG.INITIAL.PARK_RATING;
    return state.parkRating;
  }
  const sum = state.lastRatings.reduce((acc, val) => acc + val, 0);
  state.parkRating = clamp(Math.round((sum / state.lastRatings.length) * 100) / 100, 1.0, 5.0);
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

  emitEvent('rating_changed', { score: clampedScore, prevRating, parkRating: nextRating, isNovice });
  return nextRating;
}

export function applyDirectRatingPenalty(penalty) {
  if (penalty <= 0) return state.parkRating;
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

export function setGameTime(day, seasonIndex, minuteOfDay) {
  state.gameTime.day = day;
  state.gameTime.seasonIndex = seasonIndex;
  state.gameTime.minuteOfDay = minuteOfDay;
}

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

  for (const d of state.drivers) {
    if (d.assignedCarId === carId) {
      d.assignedCarId = null;
      if (d.status === 'working') d.status = 'idle';
    }
  }
  if (state.playerDriver.assignedCarId === carId) {
    state.playerDriver.assignedCarId = null;
    state.playerDriver.isOnLine = false;
    state.playerDriver.status = 'idle';
  }
  if (state.runtime.activeMiniGame?.carId === carId) {
    state.runtime.activeMiniGame = null;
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
  car.condition = computeOverallCondition(car.parts.engine, car.parts.suspension, car.tires.condition);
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
  if (typeof patchOrUpdater === 'function') patchOrUpdater(driver);
  else Object.assign(driver, patchOrUpdater);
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

export function addOrder(orderObj, { silent = false } = {}) {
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

export function setOrderSpawnTimer(sec) {
  state.orderSpawnTimerSec = Math.max(0.2, sec);
}

export function addActiveTrip(tripObj) {
  state.activeTrips.push(tripObj);
  emitEvent('trips_changed', { action: 'start', trip: tripObj });
}

export function removeActiveTrip(tripId) {
  const idx = state.activeTrips.findIndex((t) => t.id === tripId);
  if (idx === -1) return null;
  const [removed] = state.activeTrips.splice(idx, 1);
  emitEvent('trips_changed', { action: 'end', trip: removed });
  return removed;
}

export function unlockAchievement(achievementId) {
  if (state.achievements[achievementId]) return false;
  state.achievements[achievementId] = { unlockedAtDay: state.gameTime.day };
  emitEvent('achievement_unlocked', { id: achievementId });
  return true;
}

export function setLoginStreakState(streak, lastLoginDate, pendingRewardObj = null) {
  state.loginStreak = streak;
  state.lastLoginDate = lastLoginDate;
  state.pendingLoginReward = pendingRewardObj;
  emitEvent('login_streak_changed', { loginStreak: streak, lastLoginDate, pendingLoginReward: pendingRewardObj });
}

export function addPrestigePoints(points) {
  state.prestigePoints = Math.max(0, state.prestigePoints + points);
  emitEvent('prestige_changed', { prestigePoints: state.prestigePoints });
}

export function setAdRevenueBoost(untilTimestamp) {
  state.adBoosts.untilTimestamp = untilTimestamp;
  emitEvent('ad_boost_changed', state.adBoosts);
}

export function updateSettings(patch) {
  Object.assign(state.settings, patch);
  if (patch.lang) {
    setLang(patch.lang);
  }
  emitEvent('settings_changed', state.settings);
}

export function setSimSpeed(mult) {
  const valid = CONFIG.SIMULATION.SPEED_MULTIPLIERS.includes(mult) ? mult : 1;
  state.runtime.simSpeed = valid;
  if (state.runtime.pauseReasons.manual) {
    setPauseReason('manual', false);
  }
  emitEvent('speed_changed', { simSpeed: valid });
}

export function setPauseReason(reasonKey, active) {
  if (!(reasonKey in state.runtime.pauseReasons)) return state.runtime.isPaused;
  state.runtime.pauseReasons[reasonKey] = Boolean(active);
  const nextPaused = Object.values(state.runtime.pauseReasons).some(Boolean);
  const changed = state.runtime.isPaused !== nextPaused;
  state.runtime.isPaused = nextPaused;
  if (changed) {
    emitEvent('pause_changed', { isPaused: state.runtime.isPaused, reasons: { ...state.runtime.pauseReasons } });
  }
  return state.runtime.isPaused;
}

export function setActiveModal(modalIdOrNull, subTab = null) {
  state.runtime.activeModal = modalIdOrNull;
  if (modalIdOrNull !== 'building') state.runtime.selectedBuildingId = null;
  if (modalIdOrNull !== 'slot_build') state.runtime.selectedSlotId = null;
  if (modalIdOrNull !== 'land_buy') state.runtime.selectedSectorId = null;
  if (modalIdOrNull && subTab) {
    state.runtime.modalSubTab[modalIdOrNull] = subTab;
  }
  emitEvent('modal_changed', { modalId: modalIdOrNull });
}

export function setSelectedBuilding(zoneId) {
  state.runtime.selectedBuildingId = zoneId;
  state.runtime.selectedSlotId = null;
  state.runtime.selectedSectorId = null;
  state.runtime.activeModal = zoneId ? 'building' : null;
  emitEvent('modal_changed', { modalId: state.runtime.activeModal, zoneId });
}

export function setSelectedSlot(slotId) {
  state.runtime.selectedSlotId = slotId;
  state.runtime.selectedBuildingId = null;
  state.runtime.selectedSectorId = null;
  state.runtime.activeModal = slotId ? 'slot_build' : null;
  emitEvent('modal_changed', { modalId: state.runtime.activeModal, slotId });
}

export function setSelectedSector(sectorId) {
  state.runtime.selectedSectorId = sectorId;
  state.runtime.selectedBuildingId = null;
  state.runtime.selectedSlotId = null;
  state.runtime.activeModal = sectorId ? 'land_buy' : null;
  emitEvent('modal_changed', { modalId: state.runtime.activeModal, sectorId });
}

export function setDaySummaryReport(reportObj) {
  state.runtime.daySummaryReport = reportObj;
  emitEvent('day_summary_changed', reportObj);
}

export function setPendingWaybill(deliveryIdOrNull) {
  state.runtime.pendingWaybillId = deliveryIdOrNull;
  emitEvent('waybill_changed', deliveryIdOrNull);
}

export function setHoveredPick(pickOrNull) {
  state.runtime.hoveredPick = pickOrNull;
}

export function recordDirectorActivity() {
  if (!state?.director) return;
  const hadDecay = state.director.discipline < 0.99;
  state.director.idleRealSec = 0;
  state.director.discipline = 1.0;
  if (hadDecay) {
    emitEvent('director_changed', state.director);
  }
}

export function setActiveMiniGame(miniGameOrNull) {
  state.runtime.activeMiniGame = miniGameOrNull;
  emitEvent('minigame_changed', miniGameOrNull);
}

export function setLastInterstitialTimestamp(ts) {
  state.runtime.lastInterstitialTimestamp = ts;
}

export function setAuthRuntimeState(patch) {
  Object.assign(state.runtime.auth, patch);
  emitEvent('auth_changed', { ...state.runtime.auth });
}

export function pushFloatingFeedback({ text, subtext = '', color = '#fbbf24', worldPos = null }) {
  const list = state.runtime.floatingFeedbacks;
  if (list.length >= 20) list.shift();
  list.push({
    id: generateId('fb'),
    text,
    subtext,
    color,
    worldPos,
    xNorm: 0.36 + Math.random() * 0.28,
    yNorm: 0.42 + Math.random() * 0.16,
    ageSec: 0,
    ttlSec: 2.2
  });
  emitEvent('floating_feedback', list[list.length - 1]);
}

export function tickFloatingFeedbacks(realDtSec) {
  const list = state.runtime.floatingFeedbacks;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    list[i].ageSec += realDtSec;
    if (list[i].ageSec >= list[i].ttlSec) {
      list.splice(i, 1);
    }
  }
}

export function getOwnerDisplayName() {
  return L(CONFIG.INITIAL.PLAYER_DRIVER.nameRu, CONFIG.INITIAL.PLAYER_DRIVER.nameEn);
}

export function addFine(fineObj) {
  state.fines.push(fineObj);
  emitEvent('fines_changed', { action: 'add', fine: fineObj });
  return fineObj;
}

export function removeFine(fineId) {
  const idx = state.fines.findIndex((f) => f.id === fineId);
  if (idx === -1) return null;
  const [removed] = state.fines.splice(idx, 1);
  emitEvent('fines_changed', { action: 'remove', fine: removed });
  return removed;
}

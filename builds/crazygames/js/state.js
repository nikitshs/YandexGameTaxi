// js/state.js
// Единый источник состояния игры v3: автопарк, 7 ресурсов склада, 5 секторов земли, 12 слотов,
// 16 зданий, 2-сменный персонал с событиями отлучек, контроль директора и итоги дня

import { CONFIG } from './config.js';
import { L, setLang, getLang } from './i18n.js';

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
  const letters = ['A', 'B', 'C', 'E', 'F', 'G', 'H', 'J', 'K', 'M', 'N', 'P', 'R', 'S', 'T', 'X', 'Y', 'Z'];
  const pick = () => letters[Math.floor(Math.random() * letters.length)];
  const num = String(100 + Math.floor(Math.random() * 900));
  return `${pick()}${pick()}${pick()}-${num}`;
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
    loanRepayments: 0,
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
    isUsed: false,
    isAutonomous: false,
    nitroUntilMs: 0,
    nitroCombo: 0,
    nitroLastTapMs: 0,
    hasHiddenDefect: false,
    defectRevealed: true,
    isBroken: false,
    tirePenaltyBreakdown: false,
    hardLockRealSec: 0,
    status: 'idle', // idle | awaiting_manual | in_service | in_repair | on_trip
    inCity: false,
    parkedAtHomeBay: true,
    serviceTask: null,
    purchasePrice: initCar.purchasePrice,
    dailyUpkeep: classCfg.dailyUpkeep
  };
}

export function getCityConfigById(cityId = null) {
  const id = cityId || state?.runtime?.simCityId || state?.activeCityId || CONFIG.CITIES[0].id;
  return CONFIG.CITIES.find((c) => c.id === id) || CONFIG.CITIES[0];
}

function createCityStarterCar(cityCfg, seasonIndex = CONFIG.INITIAL.START_SEASON_INDEX) {
  if (!cityCfg || cityCfg.id === CONFIG.CITIES[0].id) {
    return createStarterCar();
  }
  const tpl = CONFIG.CARS.CATALOG.find((m) => m.key === cityCfg.starterCarKey) || CONFIG.CARS.CATALOG[0];
  const classCfg = CONFIG.CARS.CLASSES[tpl.carClass] || CONFIG.CARS.CLASSES.economy;
  const reqTire = CONFIG.TIME.SEASONS[seasonIndex]?.requiredTire || 'summer';
  const isUsed = cityCfg.tier <= 2;
  const eng = isUsed ? 84 : 98;
  const susp = isUsed ? 82 : 98;
  const tireCond = isUsed ? 88 : 98;
  return {
    id: generateId('car'),
    modelKey: tpl.key,
    name: tpl.ru,
    nameEn: tpl.en,
    plate: generateLicensePlate(),
    class: tpl.carClass,
    condition: computeOverallCondition(eng, susp, tireCond),
    parts: { engine: eng, suspension: susp },
    fuel: 90,
    cleanliness: isUsed ? 82 : 98,
    tires: { type: reqTire, condition: tireCond },
    ownedTireSets: { summer: reqTire === 'summer', winter: reqTire === 'winter' },
    mileage: isUsed ? 48000 : 1200,
    isUsed,
    isAutonomous: Boolean(tpl.isAutonomous),
    nitroUntilMs: 0,
    nitroCombo: 0,
    nitroLastTapMs: 0,
    hasHiddenDefect: false,
    defectRevealed: true,
    isBroken: false,
    tirePenaltyBreakdown: false,
    hardLockRealSec: 0,
    status: 'idle',
    inCity: false,
    parkedAtHomeBay: true,
    serviceTask: null,
    purchasePrice: Math.round(tpl.price * (cityCfg.priceScale || 1)),
    dailyUpkeep: classCfg.dailyUpkeep
  };
}

function createParkRt() {
  return {
    bayAutoQueueAcc: 0,
    roadsideAcc: 0,
    lastShiftKey: null,
    raiseAcc: 0,
    lastCriticalToastTs: 0,
    truckDepartingSec: 0,
    lawyerAutoPayAcc: 0,
    passiveZoneAcc: 0,
    buildingEventAcc: CONFIG.BUILDING_EVENTS?.INITIAL_DELAY_REAL_SEC ?? 180,
    bgPassiveAcc: 0,
    bgEventCooldownHours: 4.0,
    bgPassiveHourlyRate: 0,
    bgEfficiencyPct: 100
  };
}

const PARK_SCOPED_KEYS = [
  'cars',
  'drivers',
  'landSectors',
  'buildSlots',
  'zones',
  'warehouse',
  'staff',
  'pricing',
  'research',
  'marketing',
  'orders',
  'activeTrips',
  'fines',
  'plotOps',
  'buildingEvents',
  'buildingActionCooldowns',
  'playerDriver',
  'usedCarMarket',
  'driverCandidates',
  'raiseDemands',
  'orderSpawnTimerSec',
  'aggregatorBlockRemainingSec',
  'aggregatorCooldownRemainingSec'
];

export function createCityParkState(cityId, customName = null, { unlockedAtDay = 1, seasonIndex = CONFIG.INITIAL.START_SEASON_INDEX } = {}) {
  const cityCfg = getCityConfigById(cityId);
  const name = (customName && String(customName).trim()) || L(cityCfg.defaultNameRu, cityCfg.defaultNameEn);
  const starterCar = createCityStarterCar(cityCfg, seasonIndex);
  return {
    id: cityCfg.id,
    name: name.slice(0, 24),
    unlockedAtDay,
    cars: [starterCar],
    drivers: [],
    landSectors: createInitialLandSectors(),
    buildSlots: createInitialBuildSlots(cityCfg.id),
    zones: createInitialZones(),
    warehouse: createInitialWarehouse(),
    staff: createInitialStaff(),
    pricing: {
      classOffsets: { economy: 0, comfort: 0, business: 0, electro: 0, heli: 0 },
      parkCommission: 22,
      autoAdjustMarket: false
    },
    research: {},
    marketing: createInitialMarketing(),
    orders: [],
    activeTrips: [],
    fines: [],
    plotOps: createInitialPlotOps(),
    buildingEvents: {},
    buildingActionCooldowns: {},
    playerDriver: {
      id: CONFIG.INITIAL.PLAYER_DRIVER.id,
      name: CONFIG.INITIAL.PLAYER_DRIVER.nameRu,
      skill: CONFIG.INITIAL.PLAYER_DRIVER.skill,
      politeness: CONFIG.INITIAL.PLAYER_DRIVER.politeness,
      speed: CONFIG.INITIAL.PLAYER_DRIVER.speed,
      assignedCarId: starterCar.id,
      isOnLine: true,
      status: 'idle'
    },
    usedCarMarket: { offers: [], nextRefreshTotalHours: 0 },
    driverCandidates: { list: [], nextRefreshTotalHours: 0, nextPilotAllowedTotalHours: 0 },
    raiseDemands: [],
    orderSpawnTimerSec: 2.2,
    aggregatorBlockRemainingSec: 0,
    aggregatorCooldownRemainingSec: 0,
    _rt: createParkRt()
  };
}

function createInitialLandSectors() {
  const sectors = {};
  for (const id of Object.keys(CONFIG.LAND_SECTORS)) {
    sectors[id] = false;
  }
  return sectors;
}

function createInitialBuildSlots(cityId = CONFIG.CITIES[0].id) {
  const cityCfg = getCityConfigById(cityId);
  const starterSet = new Set(cityCfg?.starterOwnedLots || ['slot_nc_1']);
  const slots = {};
  for (const cfg of Object.values(CONFIG.BUILD_SLOTS)) {
    slots[cfg.id] = {
      id: cfg.id,
      sectorId: cfg.sectorId,
      slotType: cfg.slotType,
      owned: (cfg.lotCost || 0) === 0 || starterSet.has(cfg.id),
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
      buildAdsRequired: 1,
      buildAdsWatched: 0,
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
    localEvent: null,
    nextEventInHours: CONFIG.MARKET.FIRST_EVENT_HOURS,
    nextLocalEventHours: 12,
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
  const starterPark = createCityParkState(CONFIG.CITIES[0].id, null, {
    unlockedAtDay: startDay,
    seasonIndex: CONFIG.INITIAL.START_SEASON_INDEX
  });
  const initNotifyRefMs =
    Date.now() -
    Math.max(
      0,
      (CONFIG.NOTIFICATIONS.GLOBAL_COOLDOWN_REAL_SEC - CONFIG.NOTIFICATIONS.STARTUP_GRACE_REAL_SEC) * 1000
    );
  return {
    version: CONFIG.SAVE_VERSION,
    money: CONFIG.INITIAL.MONEY,
    parkRating: CONFIG.INITIAL.PARK_RATING,
    lastRatings: [],
    activeCityId: starterPark.id,
    hasNamedStarterPark: false,
    tutorialCompleted: preserved.tutorialCompleted ?? false,
    personalBestValuation: 0,
    parks: {
      [starterPark.id]: starterPark
    },
    cars: starterPark.cars,
    drivers: starterPark.drivers,
    landSectors: starterPark.landSectors,
    buildSlots: starterPark.buildSlots,
    zones: starterPark.zones,
    warehouse: starterPark.warehouse,
    staff: starterPark.staff,
    pricing: starterPark.pricing,
    research: starterPark.research,
    marketing: starterPark.marketing,
    bank: {
      depositBalance: 0,
      starterAutoLoanUsed: false,
      autoLoan: null
    },
    branches: createInitialBranches(),
    fines: starterPark.fines,
    market: createInitialMarket(),
    plotOps: starterPark.plotOps,
    director: createInitialDirector(),
    raiseDemands: starterPark.raiseDemands,
    orders: starterPark.orders,
    activeTrips: starterPark.activeTrips,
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
      accidentsTotal: 0,
      supplyOrdersPlaced: 0,
      maxMoneyReached: CONFIG.INITIAL.MONEY
    },
    playerDriver: starterPark.playerDriver,
    usedCarMarket: starterPark.usedCarMarket,
    driverCandidates: starterPark.driverCandidates,
    quest: {
      index: 0,
      claimedUpTo: -1,
      readyToClaim: false
    },
    achievements: preserved.achievements ? { ...preserved.achievements } : {},
    loginStreak: preserved.loginStreak ?? 0,
    lastLoginDate: preserved.lastLoginDate ?? null,
    pendingLoginReward: preserved.pendingLoginReward ?? null,
    freeUpgradeTokens: Math.max(0, Number(preserved.freeUpgradeTokens) || 0),
    luckySpin: preserved.luckySpin
      ? { ...preserved.luckySpin }
      : { nextFreeAtMs: 0, totalSpins: 0, lastSliceId: null },
    exclusiveCollection: preserved.exclusiveCollection && typeof preserved.exclusiveCollection === 'object'
      ? JSON.parse(JSON.stringify(preserved.exclusiveCollection))
      : {},
    exclusivePity: Math.max(0, Number(preserved.exclusivePity) || 0),
    loginTotalDays: Math.max(0, Number(preserved.loginTotalDays) || 0),
    prestigePoints: preserved.prestigePoints ?? 0,
    purchases: preserved.purchases
      ? { ...preserved.purchases }
      : { noAds: false, starterPack: false, vipMagnate: false },
    adBoosts: {
      untilTimestamp: preserved.adBoosts?.untilTimestamp ?? 0,
      nextCashAdTimestamp: preserved.adBoosts?.nextCashAdTimestamp ?? 0
    },
    settings: preserved.settings
      ? { ...preserved.settings, lang: preserved.settings.lang || 'en' }
      : {
          lang: 'en',
          soundEnabled: true,
          lowGraphics: false,
          orderPopupsEnabled: true,
          autoAssignOrders: true
        },
    unpaidUpkeepDays: 0,
    upkeepHalted: false,
    aggregatorBlockRemainingSec: starterPark.aggregatorBlockRemainingSec,
    aggregatorCooldownRemainingSec: starterPark.aggregatorCooldownRemainingSec,
    orderSpawnTimerSec: starterPark.orderSpawnTimerSec,

    runtime: {
      simSpeed: 1,
      isPaused: false,
      simCityId: starterPark.id,
      isBackgroundSim: false,
      infiniteMoney: false,
      savedBalanceBeforeCheat: null,
      forceExclusiveDrop: false,
      eventBanner: null,
      activeTopNotification: null, // null | 'toast' | 'aggregator_frozen' | 'incident' | 'raise' | 'tire_wrong' | 'economy' | 'tire_soon'
      lastPopupBannerAtMs: initNotifyRefMs,
      lastIncidentAtMs: 0,
      lastRaiseAtMs: 0,
      lastEconomyBannerAtMs: 0,
      tireWarnSnoozeUntilMs: 0,
      dismissedTireSoonSeasonIdx: -1,
      selectedNetworkCityId: starterPark.id,
      namingModalMode: null, // null | 'starter' | 'rename'
      namingTargetCityId: null,
      tutorialOpen: false,
      tutorialStep: 0,
      guidedTutorial: {
        active: false,
        step: 0,
        targetCarId: null
      },
      dailyRewardsOpen: false,
      luckySpinOpen: false,
      luckySpinSpinning: false,
      exclusiveRevealQueue: [],
      activeExclusiveReveal: null,
      greenWaveUntilMs: 0,
      latestDayReport: null,
      dailyToastVisibleUntilMs: 0,
      sessionPlaySec: 0,
      rushCombo: 0,
      rushComboUntilMs: 0,
      pendingOfflineOffer: null,
      ordersPopoverOpen: false,
      menuPopoverOpen: false,
      sessionTasks: {
        trips: 0,
        events: 0,
        cleanRides: 0,
        claimed: false
      },
      lastShortfallAdAtMs: 0,
      lastTuneAllAdAtMs: 0,
      lastBoostPillShown: false,
      stateMapOpen: false,
      settingsOpen: false,
      leaderboardOpen: false,
      mainMenuOpen: false,
      hasExistingSave: false,
      mainMenuSubView: null,
      pendingZeroMoneyOffer: false,
      zeroMoneyOfferArmed: true,
      pauseReasons: {
        manual: false,
        hidden: false,
        blur: false,
        ad: false,
        modal: false,
        sdkPause: false,
        sdkVisibility: false,
        authDialog: false,
        dayReport: false,
        naming: false,
        tutorial: false,
        zeroMoneyAd: false,
        mainMenu: false
      },
      activeModal: null, // null | 'garage' | 'supply' | 'staff' | 'fines' | 'empire' | 'orders' | 'building' | 'slot_build' | 'land_buy' | 'car'
      modalSubTab: {},
      selectedBuildingId: null,
      selectedSlotId: null,
      selectedSectorId: null,
      selectedCarId: null,
      daySummaryReport: null,
      pendingWaybillId: null,
      hoveredPick: null,
      activeMiniGame: null,
      lastRideMiniGameMode: '',
      floatingFeedbacks: [],
      platformAudioMuted: false,
      snoozedBgCityAlertUntilMs: 0,
      lastInterstitialTimestamp: 0,
      auth: {
        sdkAvailable: false,
        isAuthorized: false,
        playerName: L('Гость', 'Guest'),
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

function syncVehicleModelNames(obj, isUsedSuffix = false) {
  if (!obj?.modelKey) return;
  const tpl = CONFIG.CARS.CATALOG.find((m) => m.key === obj.modelKey);
  if (!tpl) return;
  obj.name = isUsedSuffix ? `${tpl.en} (Used)` : tpl.en;
  obj.nameEn = isUsedSuffix ? `${tpl.en} (Used)` : tpl.en;
  obj.isAutonomous = Boolean(tpl.isAutonomous);
}

export function getCarDisplayName(car) {
  if (!car) return '';
  const tpl = car.modelKey ? CONFIG.CARS.CATALOG.find((m) => m.key === car.modelKey) : null;
  if (tpl) {
    const base = L(tpl.ru || tpl.en, tpl.en || tpl.ru);
    return car.isUsed ? `${base} ${L('(б/у)', '(Used)')}` : base;
  }
  return L(car.name || car.nameEn, car.nameEn || car.name) || '';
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
  const prevAuth = state?.runtime?.auth ? { ...state.runtime.auth } : null;
  const activeLang = state?.settings?.lang || getLang() || 'en';
  const preserved = preserveMeta
    ? {
        achievements: state.achievements,
        loginStreak: state.loginStreak,
        lastLoginDate: state.lastLoginDate,
        pendingLoginReward: state.pendingLoginReward,
        freeUpgradeTokens: state.freeUpgradeTokens || 0,
        exclusiveCollection: state.exclusiveCollection,
        exclusivePity: state.exclusivePity || 0,
        loginTotalDays: state.loginTotalDays || 0,
        prestigePoints: state.prestigePoints,
        purchases: state.purchases,
        adBoosts: state.adBoosts,
        settings: { ...state.settings, lang: activeLang },
        tutorialCompleted: state.tutorialCompleted
      }
    : {
        purchases: state.purchases,
        settings: { ...(state?.settings || {}), lang: activeLang }
      };

  state = createInitialStateObject(preserved);
  if (prevAuth) state.runtime.auth = prevAuth;
  setLang(state.settings.lang || 'en');
  emitEvent('state_reset', state);
  emitEvent('state_changed', { reason: 'reset' });
}

function normalizeParkState(rawPark = {}, cityId = CONFIG.CITIES[0].id, seasonIndex = CONFIG.INITIAL.START_SEASON_INDEX) {
  const src = rawPark && typeof rawPark === 'object' ? JSON.parse(JSON.stringify(rawPark)) : {};
  const basePark = createCityParkState(cityId, src?.name || null, {
    unlockedAtDay: Number(src?.unlockedAtDay) || 1,
    seasonIndex
  });

  const mergedLandSectors = { ...basePark.landSectors, ...(src.landSectors || {}) };
  const mergedBuildSlots = createInitialBuildSlots(cityId);
  for (const key of Object.keys(mergedBuildSlots)) {
    const saved = src.buildSlots?.[key];
    const legacySectorOwned = Boolean(mergedBuildSlots[key].sectorId && mergedLandSectors[mergedBuildSlots[key].sectorId]);
    if (saved) {
      mergedBuildSlots[key] = {
        ...mergedBuildSlots[key],
        ...saved,
        owned: Boolean(saved.owned || mergedBuildSlots[key].owned || legacySectorOwned || saved.buildingId)
      };
    } else if (legacySectorOwned) {
      mergedBuildSlots[key].owned = true;
    }
  }

  const mergedZones = createInitialZones();
  const skipCfg = CONFIG.CONSTRUCTION_AD_SKIP || { SHORT_MAX_SEC: 180, MEDIUM_MAX_SEC: 600, MAX_ADS: 3 };
  if (src.zones && typeof src.zones === 'object') {
    for (const key of Object.keys(mergedZones)) {
      if (src.zones[key]) {
        const rawZ = src.zones[key];
        const totalSec = Math.max(0, Number(rawZ.buildTotalSec) || 0);
        const computedReq = totalSec <= skipCfg.SHORT_MAX_SEC ? 1 : totalSec <= skipCfg.MEDIUM_MAX_SEC ? 2 : skipCfg.MAX_ADS;
        const reqAds = Number.isFinite(Number(rawZ.buildAdsRequired)) && Number(rawZ.buildAdsRequired) >= 1
          ? clamp(Math.round(Number(rawZ.buildAdsRequired)), 1, skipCfg.MAX_ADS)
          : (rawZ.isConstructing ? computedReq : 1);
        mergedZones[key] = {
          ...mergedZones[key],
          ...rawZ,
          buildAdsRequired: reqAds,
          buildAdsWatched: clamp(Math.round(Number(rawZ.buildAdsWatched) || 0), 0, reqAds),
          isBroken: Boolean(rawZ.isBroken),
          usesSinceBreakdown: Number(rawZ.usesSinceBreakdown) || 0,
          totalServed: Number(rawZ.totalServed) || 0,
          todayRevenue: Number(rawZ.todayRevenue) || 0
        };
      }
    }
  }

  const mergedStaff = createInitialStaff();
  if (src.staff && typeof src.staff === 'object') {
    for (const roleId of Object.keys(mergedStaff)) {
      const savedRole = src.staff[roleId];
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
  if (src.warehouse?.stock) {
    for (const key of Object.keys(mergedWarehouse.stock)) {
      if (Number.isFinite(Number(src.warehouse.stock[key]))) {
        mergedWarehouse.stock[key] = Math.max(0, Number(src.warehouse.stock[key]));
      }
    }
  }
  if (src.warehouse?.levels) {
    for (const key of Object.keys(mergedWarehouse.levels)) {
      const lvl = Number(src.warehouse.levels[key]);
      if (Number.isFinite(lvl) && lvl >= 1) {
        mergedWarehouse.levels[key] = clamp(Math.round(lvl), 1, CONFIG.WAREHOUSE.STORAGE_UPGRADES.MAX_LEVEL);
      }
    }
  }
  if (src.warehouse?.quality) {
    for (const key of Object.keys(mergedWarehouse.quality)) {
      const q = Number(src.warehouse.quality[key]);
      if (Number.isFinite(q) && q > 0) mergedWarehouse.quality[key] = clamp(q, 0.7, 1.3);
    }
  }
  if (Array.isArray(src.warehouse?.deliveries)) {
    mergedWarehouse.deliveries = src.warehouse.deliveries;
  }

  const mergedPlotOps = {
    ...basePark.plotOps,
    ...(src.plotOps || {}),
    tenderOffers: Array.isArray(src.plotOps?.tenderOffers) ? src.plotOps.tenderOffers : [],
    trainingCooldowns: { ...(src.plotOps?.trainingCooldowns || {}) }
  };

  // Перенос клиентской АЗС на большой участок через дорогу при загрузке старых сохранений
  const rFuelZone = mergedZones.roadside_fuel;
  if (rFuelZone && (rFuelZone.level >= 1 || rFuelZone.isConstructing)) {
    const prevSlot = rFuelZone.slotId;
    if (prevSlot && prevSlot !== 'slot_across_fuel' && mergedBuildSlots[prevSlot]?.buildingId === 'roadside_fuel') {
      mergedBuildSlots[prevSlot].buildingId = null;
    }
    rFuelZone.slotId = 'slot_across_fuel';
    if (mergedBuildSlots.slot_across_fuel) {
      mergedBuildSlots.slot_across_fuel.buildingId = 'roadside_fuel';
    }
  }

  const cars = Array.isArray(src.cars) && src.cars.length > 0 ? [...src.cars] : basePark.cars;
  for (const c of cars) {
    syncVehicleModelNames(c, Boolean(c.isUsed));
    c.inCity = Boolean(c.inCity);
    c.parkedAtHomeBay = Boolean(c.parkedAtHomeBay && c.status === 'idle' && !c.inCity);
    if (!c.plate) c.plate = generateLicensePlate();
    if (CONFIG.CARS.CLASSES[c.class]?.dailyUpkeep) {
      c.dailyUpkeep = CONFIG.CARS.CLASSES[c.class].dailyUpkeep;
    }
    if (c.tires && c.tires.type !== 'winter' && c.tires.type !== 'summer') {
      c.tires.type = seasonIndex >= 2 ? 'winter' : 'summer';
    }
    if (!c.ownedTireSets) {
      c.ownedTireSets = { summer: c.tires?.type === 'summer', winter: c.tires?.type === 'winter' };
    }
    c.tirePenaltyBreakdown = false;
    c.hardLockRealSec = 0;
    c.nitroUntilMs = Math.max(0, Number(c.nitroUntilMs) || 0);
    c.nitroCombo = Math.max(0, Number(c.nitroCombo) || 0);
    c.nitroLastTapMs = Math.max(0, Number(c.nitroLastTapMs) || 0);
    c.accidentBreakdown = Boolean(c.accidentBreakdown);
    c.accidentRepairSec = Math.max(0, Number(c.accidentRepairSec) || 0);
    c.brokenSinceMs = Math.max(0, Number(c.brokenSinceMs) || 0);
    if (c.serviceTask && typeof c.serviceTask.arrivedAtBay !== 'boolean') {
      c.serviceTask.arrivedAtBay = false;
    }
  }

  const drivers = Array.isArray(src.drivers) ? [...src.drivers] : [];
  for (const d of drivers) {
    if (!Number.isFinite(Number(d.rating))) {
      d.rating = clamp(Math.round((2.5 + (d.skill || 2) * 0.38 + (d.politeness || 3) * 0.14) * 100) / 100, 2.5, 4.95);
    }
    d.tripsCompleted = d.tripsCompleted || 0;
    d.finesCount = d.finesCount || 0;
    d.accidentsCount = Math.max(0, Number(d.accidentsCount) || 0);
    d.lastAccidentDay = Math.max(0, Number(d.lastAccidentDay) || 0);
    d.tipsEarned = d.tipsEarned || 0;
    d.breakKind = d.breakKind || null;
    d.breakRemainingSec = Math.max(0, Number(d.breakRemainingSec) || 0);
    d.breakTotalSec = Math.max(0, Number(d.breakTotalSec) || 0);
    d.breakArrived = Boolean(d.breakArrived);
    d.pendingBreakKind = d.pendingBreakKind || null;
    d.isPilot = Boolean(d.isPilot);
    d.nextBreakInSec = Number.isFinite(Number(d.nextBreakInSec)) ? Number(d.nextBreakInSec) : 70 + Math.random() * 55;
    d.lunchTakenToday = Boolean(d.lunchTakenToday);
  }

  const activeTrips = [];
  if (Array.isArray(src.activeTrips)) {
    for (const t of src.activeTrips) {
      if (t.isManualRide) {
        const c = cars.find((car) => car.id === t.carId);
        if (c && c.status === 'on_trip') c.status = 'idle';
        continue;
      }
      if (typeof t.departedView !== 'boolean') t.departedView = true;
      activeTrips.push(t);
    }
  }

  return {
    ...basePark,
    ...src,
    id: cityId,
    name: String(src.name || basePark.name).slice(0, 24),
    cars,
    drivers,
    landSectors: mergedLandSectors,
    buildSlots: mergedBuildSlots,
    zones: mergedZones,
    staff: mergedStaff,
    warehouse: mergedWarehouse,
    pricing: {
      ...basePark.pricing,
      ...(src.pricing || {}),
      autoAdjustMarket: Boolean(src.pricing?.autoAdjustMarket),
      classOffsets: { ...basePark.pricing.classOffsets, heli: 0, ...(src.pricing?.classOffsets || {}) }
    },
    buildingEvents: src.buildingEvents && typeof src.buildingEvents === 'object' ? { ...src.buildingEvents } : {},
    buildingActionCooldowns:
      src.buildingActionCooldowns && typeof src.buildingActionCooldowns === 'object' ? { ...src.buildingActionCooldowns } : {},
    research: { ...(src.research || {}) },
    marketing: { ...basePark.marketing, ...(src.marketing || {}) },
    fines: Array.isArray(src.fines) ? src.fines : [],
    plotOps: mergedPlotOps,
    playerDriver: { ...basePark.playerDriver, ...(src.playerDriver || {}) },
    usedCarMarket: (() => {
      const mergedUsed = { ...basePark.usedCarMarket, ...(src.usedCarMarket || {}) };
      if (Array.isArray(mergedUsed.offers)) {
        for (const off of mergedUsed.offers) syncVehicleModelNames(off, true);
      }
      return mergedUsed;
    })(),
    driverCandidates: {
      ...basePark.driverCandidates,
      ...(src.driverCandidates || {}),
      nextPilotAllowedTotalHours: Math.max(0, Number(src.driverCandidates?.nextPilotAllowedTotalHours) || 0)
    },
    raiseDemands: Array.isArray(src.raiseDemands) ? src.raiseDemands : [],
    orders: Array.isArray(src.orders) ? src.orders : [],
    activeTrips,
    orderSpawnTimerSec: Number.isFinite(Number(src.orderSpawnTimerSec)) ? Number(src.orderSpawnTimerSec) : 2.2,
    aggregatorBlockRemainingSec: Math.max(0, Number(src.aggregatorBlockRemainingSec) || 0),
    aggregatorCooldownRemainingSec: Math.max(0, Number(src.aggregatorCooldownRemainingSec) || 0),
    _rt: createParkRt()
  };
}

export function syncStateToPark(park) {
  if (!park || park.id !== getCurrentCityId()) return;
  for (const k of PARK_SCOPED_KEYS) {
    park[k] = state[k];
  }
}

export function syncCurrentParkFromState() {
  const curId = getCurrentCityId();
  const park = state?.parks?.[curId];
  if (park) syncStateToPark(park);
}

export function bindParkToState(park) {
  if (!park) return;
  for (const k of PARK_SCOPED_KEYS) {
    state[k] = park[k];
  }
}

export function getCurrentCityId() {
  return state?.runtime?.simCityId || state?.activeCityId || CONFIG.CITIES[0].id;
}

export function getCurrentCityConfig() {
  return getCityConfigById(getCurrentCityId());
}

export function getCurrentPark() {
  return state?.parks?.[getCurrentCityId()] || null;
}

export function getCityFareScale(cityId = null) {
  return getCityConfigById(cityId).fareScale || 1.0;
}

export function getCityPriceScale(cityId = null) {
  return getCityConfigById(cityId).priceScale || 1.0;
}

export function isBackgroundSim() {
  return Boolean(state?.runtime?.isBackgroundSim);
}

export function getParkRt() {
  const park = getCurrentPark();
  if (!park) return createParkRt();
  if (!park._rt) park._rt = createParkRt();
  return park._rt;
}

export function withCityContext(cityId, fn) {
  const targetPark = state?.parks?.[cityId];
  if (!targetPark) return undefined;
  const prevSimId = state.runtime.simCityId || state.activeCityId;
  if (prevSimId === cityId) {
    return fn(targetPark);
  }
  const prevPark = state.parks[prevSimId];
  if (prevPark) syncStateToPark(prevPark);
  bindParkToState(targetPark);
  state.runtime.simCityId = cityId;
  state.runtime.isBackgroundSim = cityId !== state.activeCityId;
  try {
    return fn(targetPark);
  } finally {
    syncStateToPark(targetPark);
    if (prevPark) bindParkToState(prevPark);
    state.runtime.simCityId = prevSimId;
    state.runtime.isBackgroundSim = prevSimId !== state.activeCityId;
  }
}

export function forEachUnlockedPark(fn) {
  const cityIds = Object.keys(state?.parks || {});
  for (const cityId of cityIds) {
    withCityContext(cityId, (park) => fn(park, cityId));
  }
}

export function getTotalNetworkCarsCount() {
  syncCurrentParkFromState();
  let total = 0;
  for (const park of Object.values(state.parks || {})) {
    total += Array.isArray(park.cars) ? park.cars.length : 0;
  }
  return total;
}

export function switchActiveCity(cityId) {
  const target = state.parks?.[cityId];
  if (!target) return { ok: false, reason: L('Город ещё не открыт', 'City not unlocked yet') };
  if (state.runtime.activeMiniGame) {
    return { ok: false, reason: L('Сначала завершите текущую мини-игру', 'Finish the current mini-game first') };
  }
  if (state.activeCityId === cityId) return { ok: true, cityId };

  const prevPark = state.parks[state.activeCityId];
  if (prevPark) syncStateToPark(prevPark);

  state.activeCityId = cityId;
  state.runtime.simCityId = cityId;
  state.runtime.isBackgroundSim = false;
  state.runtime.selectedNetworkCityId = cityId;
  state.runtime.selectedBuildingId = null;
  state.runtime.selectedSlotId = null;
  state.runtime.selectedSectorId = null;
  state.runtime.selectedCarId = null;
  state.runtime.floatingFeedbacks.length = 0;
  bindParkToState(target);

  emitEvent('active_city_changed', { cityId, park: target });
  emitEvent('zones_changed', { cityId });
  emitEvent('cars_changed', { action: 'city_switch', cityId });
  emitEvent('staff_changed', { cityId });
  emitEvent('orders_changed', { action: 'city_switch', cityId });
  return { ok: true, cityId };
}

export function renameCityPark(cityId, newName) {
  const park = state.parks?.[cityId];
  if (!park) return false;
  const clean = String(newName || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  if (!clean) return false;
  park.name = clean;
  if (cityId === CONFIG.CITIES[0].id) {
    state.hasNamedStarterPark = true;
  }
  emitEvent('park_renamed', { cityId, name: clean });
  return true;
}

export function canUnlockCityPark(cityId) {
  const cityIdx = CONFIG.CITIES.findIndex((c) => c.id === cityId);
  if (cityIdx < 0) return { ok: false, reason: L('Город не найден', 'City not found') };
  const cityCfg = CONFIG.CITIES[cityIdx];
  if (state.parks?.[cityId]) return { ok: false, reason: L('Таксопарк уже открыт', 'Park already unlocked') };
  if (cityIdx > 0) {
    const prevCfg = CONFIG.CITIES[cityIdx - 1];
    if (!state.parks?.[prevCfg.id]) {
      return {
        ok: false,
        cost: cityCfg.unlockCost,
        prevCityId: prevCfg.id,
        reason: L(`Сначала: ${prevCfg.emoji || ''} ${prevCfg.shortRu || prevCfg.ru}`, `Unlock ${prevCfg.shortEn || prevCfg.en} first`)
      };
    }
  }
  const netCars = getTotalNetworkCarsCount();
  if (netCars < cityCfg.minCars) {
    return {
      ok: false,
      cost: cityCfg.unlockCost,
      reason: L(`Нужно ${cityCfg.minCars} авто в сети (сейчас ${netCars})`, `Need ${cityCfg.minCars} fleet cars across network (${netCars})`)
    };
  }
  if (state.parkRating < cityCfg.minRating) {
    return {
      ok: false,
      cost: cityCfg.unlockCost,
      reason: L(`Нужен рейтинг от ${cityCfg.minRating.toFixed(1)}★`, `Need ${cityCfg.minRating.toFixed(1)}★ park rating`)
    };
  }
  if (state.money < cityCfg.unlockCost) {
    return {
      ok: false,
      cost: cityCfg.unlockCost,
      reason: L(
        `Нужно $${cityCfg.unlockCost.toLocaleString('ru-RU')}`,
        `Need $${cityCfg.unlockCost.toLocaleString('en-US')}`
      )
    };
  }
  return { ok: true, cost: cityCfg.unlockCost, reason: '' };
}

export function unlockCityPark(cityId, customName = null) {
  const check = canUnlockCityPark(cityId);
  if (!check.ok) return check;
  const cityCfg = getCityConfigById(cityId);
  if (check.cost > 0) {
    adjustMoney(-check.cost, 'construction', { cityUnlock: cityId });
  }
  syncCurrentParkFromState();
  const newPark = createCityParkState(cityId, customName, {
    unlockedAtDay: state.gameTime.day,
    seasonIndex: state.gameTime.seasonIndex
  });
  state.parks[cityId] = newPark;
  emitEvent('city_unlocked', { cityId, park: newPark });
  if (!state.runtime.activeMiniGame) {
    switchActiveCity(cityId);
  }
  return { ok: true, cityId, park: newPark };
}

export function toggleInfiniteMoneyCheat() {
  if (!CONFIG.DEV_CHEATS.ENABLED) return false;
  if (!state.runtime.infiniteMoney) {
    state.runtime.savedBalanceBeforeCheat = state.money;
    state.runtime.infiniteMoney = true;
    state.money = CONFIG.DEV_CHEATS.INFINITE_BALANCE;
  } else {
    state.runtime.infiniteMoney = false;
    state.money = Math.max(0, state.runtime.savedBalanceBeforeCheat ?? 18000);
    state.runtime.savedBalanceBeforeCheat = null;
  }
  emitEvent('money_changed', { delta: 0, balance: state.money, category: 'cheat', meta: {} });
  emitEvent('cheat_changed', { infiniteMoney: state.runtime.infiniteMoney });
  return state.runtime.infiniteMoney;
}

export function toggleForceExclusiveCheat() {
  if (!CONFIG.DEV_CHEATS.ENABLED) return false;
  state.runtime.forceExclusiveDrop = !state.runtime.forceExclusiveDrop;
  if (state.runtime.forceExclusiveDrop && state.luckySpin) {
    state.luckySpin.nextFreeAtMs = 0;
  }
  emitEvent('cheat_changed', { forceExclusiveDrop: state.runtime.forceExclusiveDrop });
  return state.runtime.forceExclusiveDrop;
}

export function hydrateStateFromSave(loadedData) {
  const base = createInitialStateObject();
  const seasonIdx = Number(loadedData.gameTime?.seasonIndex ?? base.gameTime.seasonIndex) || 0;

  const parks = {};
  if (loadedData.parks && typeof loadedData.parks === 'object') {
    for (const [cityId, rawPark] of Object.entries(loadedData.parks)) {
      if (!CONFIG.CITIES.some((c) => c.id === cityId)) continue;
      parks[cityId] = normalizeParkState(rawPark, cityId, seasonIdx);
    }
  }
  const starterId = CONFIG.CITIES[0].id;
  if (!parks[starterId]) {
    parks[starterId] = normalizeParkState(loadedData, starterId, seasonIdx);
  } else {
    const starter = parks[starterId];
    if (Object.keys(starter.research || {}).length === 0 && loadedData.research) {
      starter.research = { ...loadedData.research };
    }
    const hasSavedMkt = Object.values(starter.marketing || {}).some((v) => v > 0);
    if (!hasSavedMkt && loadedData.marketing) {
      starter.marketing = { ...starter.marketing, ...loadedData.marketing };
    }
  }

  // Авто-лечение ранее повреждённых сохранений, где в новые города протекали авто/постройки стартового парка
  const starterCarIds = new Set((parks[starterId]?.cars || []).map((c) => c.id));
  for (const [cityId, parkObj] of Object.entries(parks)) {
    if (cityId === starterId) continue;
    const carsList = Array.isArray(parkObj.cars) ? parkObj.cars : [];
    const hasStarterCar = carsList.some((c) => c.id === 'car_starter_1');
    const sharedWithStarter = carsList.some((c) => starterCarIds.has(c.id));
    if (hasStarterCar || sharedWithStarter) {
      parks[cityId] = createCityParkState(cityId, parkObj.name || null, {
        unlockedAtDay: parkObj.unlockedAtDay || 1,
        seasonIndex: seasonIdx
      });
    }
  }

  const activeCityId = loadedData.activeCityId && parks[loadedData.activeCityId]
    ? loadedData.activeCityId
    : starterId;
  const activePark = parks[activeCityId];

  const mergedMarket = {
    ...base.market,
    ...(loadedData.market || {}),
    priceMultipliers: { ...base.market.priceMultipliers, ...(loadedData.market?.priceMultipliers || {}) },
    prevPriceMultipliers: { ...base.market.prevPriceMultipliers, ...(loadedData.market?.prevPriceMultipliers || {}) },
    recentLog: Array.isArray(loadedData.market?.recentLog) ? loadedData.market.recentLog : []
  };

  const mergedDirector = {
    ...base.director,
    ...(loadedData.director || {})
  };

  const tutDone =
    typeof loadedData.tutorialCompleted === 'boolean'
      ? loadedData.tutorialCompleted
      : Number(loadedData.lifetimeStats?.totalTripsCompleted || 0) > 0;

  const wasMainMenu = Boolean(state?.runtime?.mainMenuOpen);
  const prevSubView = wasMainMenu ? state.runtime.mainMenuSubView : null;
  const zeroMoney = Number(loadedData.money ?? base.money) <= 0;

  state = {
    ...base,
    ...loadedData,
    activeCityId,
    hasNamedStarterPark: typeof loadedData.hasNamedStarterPark === 'boolean' ? loadedData.hasNamedStarterPark : true,
    tutorialCompleted: tutDone,
    personalBestValuation: Math.max(0, Number(loadedData.personalBestValuation) || 0),
    parks,
    bank: (() => {
      const rawLoan = loadedData.bank?.autoLoan;
      const loanRem = Math.max(0, Number(rawLoan?.remaining) || 0);
      const hasActiveLoan = Boolean(rawLoan && rawLoan.active && loanRem > 0);
      return {
        depositBalance: Math.max(0, Number(loadedData.bank?.depositBalance) || 0),
        starterAutoLoanUsed: Boolean(loadedData.bank?.starterAutoLoanUsed || rawLoan),
        autoLoan: hasActiveLoan
          ? {
              ...rawLoan,
              active: true,
              principal: Math.max(0, Number(rawLoan.principal) || 0),
              totalToRepay: Math.max(loanRem, Number(rawLoan.totalToRepay) || loanRem),
              remaining: loanRem,
              repaid: Math.max(0, Number(rawLoan.repaid) || 0)
            }
          : null
      };
    })(),
    branches: { ...base.branches, ...(loadedData.branches || {}) },
    market: mergedMarket,
    director: mergedDirector,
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
    quest: { ...base.quest, ...(loadedData.quest || {}) },
    freeUpgradeTokens: Math.max(0, Number(loadedData.freeUpgradeTokens) || 0),
    luckySpin: { ...base.luckySpin, ...(loadedData.luckySpin || {}) },
    exclusiveCollection: loadedData.exclusiveCollection && typeof loadedData.exclusiveCollection === 'object'
      ? { ...loadedData.exclusiveCollection }
      : {},
    exclusivePity: Math.max(0, Number(loadedData.exclusivePity) || 0),
    loginTotalDays: Math.max(0, Number(loadedData.loginTotalDays) || 0),
    purchases: { ...base.purchases, ...(loadedData.purchases || {}) },
    adBoosts: {
      untilTimestamp: Number(loadedData.adBoosts?.untilTimestamp) || 0,
      nextCashAdTimestamp: Number(loadedData.adBoosts?.nextCashAdTimestamp) || 0
    },
    settings: { ...base.settings, ...(loadedData.settings || {}) },
    runtime: {
      ...base.runtime,
      isPaused: wasMainMenu || zeroMoney,
      simCityId: activeCityId,
      isBackgroundSim: false,
      selectedNetworkCityId: activeCityId,
      mainMenuOpen: wasMainMenu,
      mainMenuSubView: prevSubView,
      hasExistingSave: true,
      pendingZeroMoneyOffer: zeroMoney,
      zeroMoneyOfferArmed: !zeroMoney,
      pauseReasons: {
        ...base.runtime.pauseReasons,
        mainMenu: wasMainMenu,
        zeroMoneyAd: zeroMoney
      },
      auth: { ...state.runtime.auth }
    }
  };

  bindParkToState(activePark);

  setLang(state.settings?.lang || getLang() || 'en');
  emitEvent('state_hydrated', state);
  emitEvent('state_changed', { reason: 'hydrate' });
}

export function adjustMoney(delta, category = 'other', meta = {}) {
  const roundedDelta = Math.round(delta);
  if (roundedDelta === 0) return state.money;

  const prevMoney = state.money;
  if (state.runtime?.infiniteMoney) {
    state.money = CONFIG.DEV_CHEATS.INFINITE_BALANCE;
  } else {
    state.money = Math.max(0, state.money + roundedDelta);
  }
  if (!state.runtime?.infiniteMoney) {
    if (state.money > 0) {
      state.runtime.zeroMoneyOfferArmed = true;
      if (state.runtime.pendingZeroMoneyOffer) {
        state.runtime.pendingZeroMoneyOffer = false;
        setPauseReason('zeroMoneyAd', false);
        emitEvent('zero_money_offer_changed', false);
      }
    } else if (state.money <= 0 && (prevMoney > 0 || state.runtime.zeroMoneyOfferArmed)) {
      state.runtime.zeroMoneyOfferArmed = false;
      state.runtime.pendingZeroMoneyOffer = true;
      if (!state.runtime.activeMiniGame) {
        emitEvent('zero_money_offer_changed', true);
      }
    }
  }
  if (!state.runtime?.infiniteMoney && state.money > state.lifetimeStats.maxMoneyReached) {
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
      case 'loan_repayment':
        state.dailyStats.loanRepayments = (state.dailyStats.loanRepayments || 0) + absAmount;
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
  const maxHistoryDays = CONFIG.PROGRESSION?.MAX_STATS_HISTORY_DAYS || 60;
  while (state.statsHistory.length > maxHistoryDays) {
    state.statsHistory.shift();
  }
  state.dailyStats = createEmptyDailyStats(newDay);
  forEachUnlockedPark(() => {
    for (const z of Object.values(state.zones)) {
      z.todayRevenue = 0;
    }
    if (state.plotOps) state.plotOps.roadsideClientsToday = 0;
  });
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
  if (state.runtime.selectedCarId === carId) {
    state.runtime.selectedCarId = null;
    if (state.runtime.activeModal === 'car') {
      state.runtime.activeModal = null;
      emitEvent('modal_changed', { modalId: null });
    }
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

export function setDriverCandidates(list, nextRefreshTotalHours, nextPilotAllowedTotalHours = undefined) {
  state.driverCandidates.list = list;
  state.driverCandidates.nextRefreshTotalHours = nextRefreshTotalHours;
  if (typeof nextPilotAllowedTotalHours === 'number') {
    state.driverCandidates.nextPilotAllowedTotalHours = nextPilotAllowedTotalHours;
  }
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
  if (modalIdOrNull !== 'car') state.runtime.selectedCarId = null;
  if (modalIdOrNull && subTab) {
    state.runtime.modalSubTab[modalIdOrNull] = subTab;
  }
  emitEvent('modal_changed', { modalId: modalIdOrNull });
}

export function setSelectedBuilding(zoneId) {
  state.runtime.selectedBuildingId = zoneId;
  state.runtime.selectedSlotId = null;
  state.runtime.selectedSectorId = null;
  state.runtime.selectedCarId = null;
  state.runtime.activeModal = zoneId ? 'building' : null;
  emitEvent('modal_changed', { modalId: state.runtime.activeModal, zoneId });
}

export function setSelectedSlot(slotId) {
  state.runtime.selectedSlotId = slotId;
  state.runtime.selectedBuildingId = null;
  state.runtime.selectedSectorId = null;
  state.runtime.selectedCarId = null;
  state.runtime.activeModal = slotId ? 'slot_build' : null;
  emitEvent('modal_changed', { modalId: state.runtime.activeModal, slotId });
}

export function setSelectedSector(sectorId) {
  state.runtime.selectedSectorId = sectorId;
  state.runtime.selectedBuildingId = null;
  state.runtime.selectedSlotId = null;
  state.runtime.selectedCarId = null;
  state.runtime.activeModal = sectorId ? 'land_buy' : null;
  emitEvent('modal_changed', { modalId: state.runtime.activeModal, sectorId });
}

export function setSelectedCar(carId) {
  state.runtime.selectedCarId = carId;
  state.runtime.selectedBuildingId = null;
  state.runtime.selectedSlotId = null;
  state.runtime.selectedSectorId = null;
  state.runtime.activeModal = carId ? 'car' : null;
  emitEvent('modal_changed', { modalId: state.runtime.activeModal, carId });
}

export function setDaySummaryReport(reportObj) {
  state.runtime.daySummaryReport = reportObj;
  emitEvent('day_summary_changed', reportObj);
}

const FEATURE_UNLOCK_DAY = Object.freeze({
  drivers: 2,
  bonusRail: 2,
  driverBreaks: 3,
  serviceAuto: 3,
  warehouseAuto: 3,
  seasons: 4,
  softTires: 4,
  fines: 4,
  raises: 5,
  incidents: 5,
  ecoCrises: 5,
  tenders: 5,
  marketing: 5,
  bank: 5,
  rd: 5,
  corporate: 5,
  cities: 5,
  prestige: 5,
  waybillManual: 99
});

export function isFeatureUnlocked(featureId, st = state) {
  const day = Math.max(1, Number(st?.gameTime?.day) || 1);
  if (day >= 5 && featureId !== 'waybillManual') return true;
  if (featureId === 'bonusRail') {
    return (
      day >= 2 ||
      (st?.quest?.claimedUpTo ?? -1) >= 1 ||
      (st?.runtime?.sessionPlaySec || 0) >= 120 ||
      (st?.lifetimeStats?.totalTripsCompleted || 0) >= 3
    );
  }
  if (featureId === 'drivers') {
    return (
      day >= 2 ||
      (st?.lifetimeStats?.totalTripsCompleted || 0) >= 2 ||
      (st?.cars?.length || 0) >= 2 ||
      (st?.drivers?.length || 0) > 0
    );
  }
  return day >= (FEATURE_UNLOCK_DAY[featureId] ?? 1);
}

export function getTotalCityVault() {
  let sum = 0;
  for (const [cid, park] of Object.entries(state.parks || {})) {
    if (cid === state.activeCityId) continue;
    sum += Math.max(0, Math.floor(Number(park?.cityVault) || 0));
  }
  return sum;
}

export function collectCityVault(cityId) {
  const park = state.parks?.[cityId];
  if (!park) return 0;
  const amt = Math.max(0, Math.floor(Number(park.cityVault) || 0));
  if (amt <= 0) return 0;
  park.cityVault = 0;
  adjustMoney(amt, 'bg_passive', { cityId, vault: true });
  emitEvent('city_vault_changed', { cityId, collected: amt, total: getTotalCityVault() });
  return amt;
}

export function collectAllCityVaults() {
  let total = 0;
  for (const [cid, park] of Object.entries(state.parks || {})) {
    const amt = Math.max(0, Math.floor(Number(park?.cityVault) || 0));
    if (amt > 0) {
      park.cityVault = 0;
      total += amt;
    }
  }
  if (total > 0) {
    adjustMoney(total, 'bg_passive', { allVaults: true });
    emitEvent('city_vault_changed', { collected: total, total: 0 });
  }
  return total;
}

export function getRushComboMultiplier(nowMs = Date.now()) {
  const rt = state.runtime || {};
  if ((rt.rushComboUntilMs || 0) <= nowMs || (rt.rushCombo || 0) <= 0) return 1.0;
  if (rt.rushCombo >= 4) return 2.0;
  if (rt.rushCombo >= 2) return 1.5;
  return 1.2;
}

export function bumpRushCombo(nowMs = Date.now()) {
  const rt = state.runtime || {};
  if ((rt.rushComboUntilMs || 0) <= nowMs) {
    rt.rushCombo = 1;
  } else {
    rt.rushCombo = Math.min(5, (rt.rushCombo || 0) + 1);
  }
  rt.rushComboUntilMs = nowMs + 14000;
  const mult = getRushComboMultiplier(nowMs);
  emitEvent('rush_combo_changed', { combo: rt.rushCombo, mult, untilMs: rt.rushComboUntilMs });
  return mult;
}

export function setPendingOfflineOffer(offerObj) {
  state.runtime.pendingOfflineOffer = offerObj || null;
  emitEvent('offline_offer_changed', state.runtime.pendingOfflineOffer);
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
  if (miniGameOrNull) {
    state.runtime.floatingFeedbacks.length = 0;
  }
  emitEvent('minigame_changed', miniGameOrNull);
  if (!miniGameOrNull && state.runtime.pendingZeroMoneyOffer) {
    emitEvent('zero_money_offer_changed', true);
  }
}

export function dismissZeroMoneyOffer() {
  state.runtime.pendingZeroMoneyOffer = false;
  setPauseReason('zeroMoneyAd', false);
  emitEvent('zero_money_offer_changed', false);
}

export function setTutorialOpen(open, step = null) {
  state.runtime.tutorialOpen = Boolean(open);
  if (typeof step === 'number') {
    state.runtime.tutorialStep = clamp(Math.round(step), 0, 4);
  }
  setPauseReason('tutorial', state.runtime.tutorialOpen);
  emitEvent('tutorial_changed', { open: state.runtime.tutorialOpen, step: state.runtime.tutorialStep });
}

export function completeTutorial() {
  state.tutorialCompleted = true;
  state.runtime.tutorialOpen = false;
  setPauseReason('tutorial', false);
  emitEvent('tutorial_changed', { open: false, completed: true });
}

export function setStateMapOpen(open, selectedCityId = null) {
  const next = Boolean(open);
  state.runtime.stateMapOpen = next;
  if (selectedCityId && CONFIG.CITIES.some((c) => c.id === selectedCityId)) {
    state.runtime.selectedNetworkCityId = selectedCityId;
  }
  emitEvent('state_map_changed', { open: next, selectedCityId: state.runtime.selectedNetworkCityId });
}

export function setSettingsOpen(open) {
  const next = Boolean(open);
  if (state.runtime.settingsOpen === next) return next;
  state.runtime.settingsOpen = next;
  emitEvent('settings_modal_changed', { open: next });
  return next;
}

export function setLeaderboardOpen(open) {
  const next = Boolean(open);
  if (state.runtime.leaderboardOpen === next) return next;
  state.runtime.leaderboardOpen = next;
  emitEvent('leaderboard_modal_changed', { open: next });
  return next;
}

export function setMainMenuOpen(open, opts = {}) {
  const next = Boolean(open);
  if (typeof opts.hasSave === 'boolean') {
    state.runtime.hasExistingSave = opts.hasSave;
  }
  state.runtime.mainMenuOpen = next;
  if (!next) state.runtime.mainMenuSubView = null;
  setPauseReason('mainMenu', next);
  emitEvent('main_menu_changed', { open: next, subView: state.runtime.mainMenuSubView });
  return next;
}

export function setMainMenuSubView(viewOrNull) {
  const next = viewOrNull === 'news' ? 'news' : null;
  if (state.runtime.mainMenuSubView === next) return next;
  state.runtime.mainMenuSubView = next;
  emitEvent('main_menu_changed', { open: state.runtime.mainMenuOpen, subView: next });
  return next;
}

export function setLastInterstitialTimestamp(ts) {
  state.runtime.lastInterstitialTimestamp = ts;
}

export function setAuthRuntimeState(patch) {
  Object.assign(state.runtime.auth, patch);
  emitEvent('auth_changed', { ...state.runtime.auth });
}

export function setPlatformAudioMuted(muted) {
  const next = Boolean(muted);
  if (state.runtime.platformAudioMuted === next) return next;
  state.runtime.platformAudioMuted = next;
  emitEvent('settings_changed', state.settings);
  return next;
}

export function snoozeInactiveCityAlerts(ms = 45000) {
  state.runtime.snoozedBgCityAlertUntilMs = Date.now() + Math.max(5000, ms);
  emitEvent('bg_city_alert_changed', getInactiveCitiesAlerts());
}

function getZonePassiveHourlyEstimate(park) {
  if (!park?.zones) return 0;
  let sum = 0;
  for (const [zId, zObj] of Object.entries(park.zones)) {
    const lvl = zObj?.level || 0;
    if (lvl <= 0 || zObj.isBroken || zObj.isConstructing) continue;
    const arr = CONFIG.ZONES[zId]?.hourlyPassiveIncome;
    if (Array.isArray(arr) && arr[lvl]) sum += arr[lvl];
  }
  return sum;
}

export function getParkPassiveStatus(cityId) {
  syncCurrentParkFromState();
  const park = state?.parks?.[cityId];
  if (!park) return null;
  const cityCfg = getCityConfigById(cityId);
  const cars = Array.isArray(park.cars) ? park.cars : [];
  const drivers = Array.isArray(park.drivers) ? park.drivers : [];
  const zones = park.zones || {};
  const stock = park.warehouse?.stock || {};
  const caps = park.warehouse?.capacity || {};

  let brokenCars = 0;
  let needsFuel = false;
  let needsEv = false;
  let operationalCars = 0;
  for (const c of cars) {
    if (c.isBroken) brokenCars += 1;
    else operationalCars += 1;
    const tpl = CONFIG.CAR_CATALOG?.[c.modelKey];
    if (tpl?.isElectric) needsEv = true;
    else if (!tpl?.isHelicopter) needsFuel = true;
  }

  const brokenZones = [];
  for (const zId of ['fuel_station', 'car_wash', 'workshop']) {
    const z = zones[zId];
    if (z && (z.level || 0) >= 1 && z.isBroken) brokenZones.push(zId);
  }

  const lowSupplies = [];
  const resChecks = [
    { id: 'fuel', req: needsFuel },
    { id: 'electric', req: needsEv },
    { id: 'chem', req: (zones.car_wash?.level || 0) >= 1 },
    { id: 'parts', req: (zones.workshop?.level || 0) >= 1 },
    { id: 'tires', req: (zones.tire_center?.level || 0) >= 1 }
  ];
  let outOfStockPenalty = false;
  for (const rc of resChecks) {
    if (!rc.req) continue;
    const qty = Number(stock[rc.id] ?? 0);
    const cap = Number(caps[rc.id] ?? CONFIG.WAREHOUSE_DEFAULTS?.capacity?.[rc.id] ?? 20);
    if (qty <= Math.max(2, cap * 0.12)) {
      lowSupplies.push(rc.id);
      if (qty <= 1) outOfStockPenalty = true;
    }
  }

  const penalty =
    Math.min(0.6, brokenCars * 0.2) +
    Math.min(0.45, brokenZones.length * 0.25) +
    (outOfStockPenalty ? 0.45 : lowSupplies.length > 0 ? 0.18 : 0);
  const efficiencyPct = Math.round(clamp(1 - penalty, 0.15, 1.0) * 100);

  const activePairs = Math.max(0, Math.min(operationalCars, Math.max(1, drivers.length)));
  const fareScale = cityCfg.fareScale || 1.0;
  const currencyRef = (CONFIG.INITIAL?.MONEY || 0) >= 5000 ? 680 : 135;
  const boostMult = (state.adBoosts?.untilTimestamp || 0) > Date.now() ? 2.0 : 1.0;
  const fallbackHourly =
    (activePairs * currencyRef * fareScale + getZonePassiveHourlyEstimate(park) * fareScale) *
    (efficiencyPct / 100) *
    boostMult;

  const rtRate = park._rt?.bgPassiveHourlyRate;
  const passivePerHour = Math.round(rtRate > 0 || activePairs === 0 ? (rtRate ?? fallbackHourly) : fallbackHourly);

  return {
    cityId,
    name: park.name || L(cityCfg.defaultNameRu, cityCfg.defaultNameEn),
    emoji: cityCfg.emoji || '📍',
    brokenCars,
    brokenZones,
    lowSupplies,
    efficiencyPct,
    passivePerHour,
    hasIssues: brokenCars > 0 || brokenZones.length > 0 || lowSupplies.length > 0
  };
}

export function getInactiveCitiesAlerts() {
  const alerts = [];
  for (const cityId of Object.keys(state?.parks || {})) {
    if (cityId === state.activeCityId) continue;
    const info = getParkPassiveStatus(cityId);
    if (!info || !info.hasIssues) continue;
    const issues = [];
    if (info.brokenCars > 0) {
      issues.push(L(`🔧 Поломка авто (${info.brokenCars})`, `🔧 ${info.brokenCars} broken car(s)`));
    }
    if (info.brokenZones.length > 0) {
      issues.push(L(`⚠️ Станция сломана (${info.brokenZones.length})`, `⚠️ ${info.brokenZones.length} station(s) down`));
    }
    if (info.lowSupplies.length > 0) {
      const names = info.lowSupplies
        .map((id) => {
          const cfg = CONFIG.RESOURCES?.[id];
          return cfg ? L(cfg.ru, cfg.en) : id;
        })
        .slice(0, 2)
        .join(', ');
      issues.push(L(`📦 Мало сырья: ${names}`, `📦 Low stock: ${names}`));
    }
    alerts.push({ ...info, issues });
  }
  alerts.sort((a, b) => (b.brokenCars + b.brokenZones.length) - (a.brokenCars + a.brokenZones.length));
  return alerts;
}

export function pushFloatingFeedback({ text, subtext = '', color = '#fbbf24', worldPos = null, priceBadge = null, critical = false, passiveBuilding = false }) {
  if (state.runtime?.activeMiniGame) return;
  let finalText = text;
  let finalWorldPos = worldPos;
  let finalBadge = priceBadge;

  if (state.runtime?.isBackgroundSim) {
    if (!critical) return;
    const park = getCurrentPark();
    const rt = getParkRt();
    const now = Date.now();
    if (now - (rt.lastCriticalToastTs || 0) < CONFIG.NETWORK_SIM.BG_CRITICAL_TOAST_COOLDOWN_MS) {
      return;
    }
    rt.lastCriticalToastTs = now;
    if (park?.name) finalText = `[${park.name}] ${text}`;
    finalWorldPos = null;
    finalBadge = null;
  }

  // Stage 4 anti-spam: suppress resource/service clutter, hide small passive building floats on phones, strip parenthetical building names
  const rawStr = String(finalText || '');
  if (/Мало ресурса|Low resource|Заправлено 100|Кузов сияет 100|Заряжено 100|Refueled 100|Sparkling clean 100|Charged 100/i.test(rawStr)) return;
  const isCompactVp = typeof window !== 'undefined' && (window.innerWidth <= 900 || window.innerHeight <= 520);
  if (passiveBuilding && isCompactVp) return;
  if (!critical) finalText = rawStr.replace(/\s*\([^)]*(?:Закусоч|Кафе|Киоск|АЗС|Пекарн|Бистро|Bistro|Cafe|Kiosk|Fuel|Market|Bakery)[^)]*\)/gi, '').trim();
  if (isCompactVp && !critical && (passiveBuilding || /^\+[$₽]?\d{1,2}(\s|$)/.test(finalText))) return;
  const list = state.runtime.floatingFeedbacks;
  const nowMs = Date.now();
  if (!critical && (state.runtime.simSpeed || 1) >= 2 && (state.cars?.length || 0) >= 8) {
    if (nowMs - (state.runtime.lastFloatAtMs || 0) < 1600) return;
  }
  state.runtime.lastFloatAtMs = nowMs;
  while (list.length >= 3) list.shift();
  const slotIdx = list.length;
  list.push({
    id: generateId('fb'),
    text: finalText,
    subtext: '',
    color,
    worldPos: finalWorldPos,
    priceBadge: null,
    xNorm: 0.42 + (slotIdx % 3) * 0.08,
    yNorm: 0.44 + slotIdx * 0.065,
    ageSec: 0,
    ttlSec: critical ? 1.8 : 1.15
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

// js/save.js
// Сериализация v3 (чистый старт ради нового баланса, земли и 16 зданий), облако Яндекс ID и ежедневный бонус входа

import { CONFIG } from './config.js';
import {
  getState,
  clamp,
  syncCurrentParkFromState,
  hydrateStateFromSave,
  setLoginStreakState,
  setAuthRuntimeState,
  updateSettings,
  pushFloatingFeedback,
  forEachUnlockedPark,
  emitEvent,
  subscribe
} from './state.js';
import { reconcileOfflineZoneConstructions } from './buildings.js';
import { L, normalizeLangCode } from './i18n.js';
import { calculateParkValuation } from './economy.js';
import {
  getPlatformDriver,
  isSdkAvailable,
  getServerTimestamp,
  getSdkDetectedLang,
  readLocalRaw,
  writeLocalRaw,
  fetchCloudSaveObject,
  pushCloudSaveObject,
  submitParkValuationLeaderboard,
  reconcilePendingYandexPurchases,
  registerOnAuthSuccess
} from './sdk.js';
import { grantEntitlementFromProduct } from './tasks.js';

const isCloudOnlyStorage = () => {
  const d = getPlatformDriver();
  return d === 'playgama' || d === 'crazygames';
};

const PLAYGAMA_AUTOSAVE_THROTTLE_SEC = 45;
let saveDirty = false;
let autosaveTimerSec = 0;
let dirtyTrackingBound = false;

function ensureDirtyTrackingBound() {
  if (dirtyTrackingBound) return;
  dirtyTrackingBound = true;
  const markSaveDirty = () => {
    saveDirty = true;
  };
  for (const evName of [
    'money_changed',
    'zones_changed',
    'zone_completed',
    'cars_changed',
    'drivers_changed',
    'staff_changed',
    'bank_changed',
    'research_changed',
    'marketing_changed',
    'settings_changed',
    'purchases_changed',
    'quest_changed',
    'active_city_changed',
    'park_renamed',
    'achievement_unlocked'
  ]) {
    subscribe(evName, markSaveDirty);
  }
  subscribe('zone_completed', () => {
    if (isCloudOnlyStorage() || getPlatformDriver() === 'yandex') {
      saveGame({ flushCloud: true });
    }
  });
  subscribe('daily_stats_rolled', () => {
    saveDirty = true;
    saveGame({ flushCloud: true });
  });
}

function deepCloneJson(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function formatCalendarDateKey(timestampMs = getServerTimestamp()) {
  const d = new Date(timestampMs);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function diffCalendarDays(prevDateStr, currentDateStr) {
  if (!prevDateStr || typeof prevDateStr !== 'string') return null;
  const p = prevDateStr.split('-').map(Number);
  const c = currentDateStr.split('-').map(Number);
  if (p.length !== 3 || c.length !== 3) return null;
  const utcPrev = Date.UTC(p[0], p[1] - 1, p[2]);
  const utcCurr = Date.UTC(c[0], c[1] - 1, c[2]);
  if (!Number.isFinite(utcPrev) || !Number.isFinite(utcCurr)) return null;
  return Math.round((utcCurr - utcPrev) / 86400000);
}

function serializeParkClean(park) {
  if (!park) return null;
  const copy = { ...park };
  delete copy._rt;
  return copy;
}

function serializeMarketClean(market) {
  if (!market || typeof market !== 'object') return {};
  return {
    ...market,
    recentLog: Array.isArray(market.recentLog) ? market.recentLog.slice(-30) : []
  };
}

function buildRawSaveObject(state = getState()) {
  syncCurrentParkFromState();
  const cleanParks = {};
  for (const [cityId, park] of Object.entries(state.parks || {})) {
    cleanParks[cityId] = serializeParkClean(park);
  }
  const persistMoney = state.runtime?.infiniteMoney
    ? (state.runtime.savedBalanceBeforeCheat ?? 18000)
    : state.money;
  const maxStatsDays = CONFIG.PROGRESSION?.MAX_STATS_HISTORY_DAYS || 60;
  const maxRatings = CONFIG.INITIAL?.RATING_WINDOW_SIZE || 40;

  const tsNow = getServerTimestamp();
  return {
    version: CONFIG.SAVE_VERSION,
    savedAtTimestamp: tsNow,
    lastActiveAt: tsNow,
    money: persistMoney,
    parkRating: state.parkRating,
    lastRatings: Array.isArray(state.lastRatings) ? state.lastRatings.slice(-maxRatings) : [],
    activeCityId: state.activeCityId,
    hasNamedStarterPark: Boolean(state.hasNamedStarterPark),
    tutorialCompleted: Boolean(state.tutorialCompleted),
    personalBestValuation: Math.max(state.personalBestValuation || 0, calculateParkValuation()),
    parks: cleanParks,
    research: state.research,
    marketing: state.marketing,
    bank: state.bank,
    branches: state.branches,
    market: serializeMarketClean(state.market),
    director: state.director,
    gameTime: state.gameTime,
    dailyStats: state.dailyStats,
    statsHistory: Array.isArray(state.statsHistory) ? state.statsHistory.slice(-maxStatsDays) : [],
    lifetimeStats: state.lifetimeStats,
    quest: state.quest,
    achievements: state.achievements,
    loginStreak: state.loginStreak,
    lastLoginDate: state.lastLoginDate,
    pendingLoginReward: state.pendingLoginReward,
    freeUpgradeTokens: state.freeUpgradeTokens || 0,
    luckySpin: state.luckySpin || { nextFreeAtMs: 0, totalSpins: 0, lastSliceId: null },
    exclusiveCollection: state.exclusiveCollection && typeof state.exclusiveCollection === 'object' ? state.exclusiveCollection : {},
    exclusivePity: Math.max(0, Number(state.exclusivePity) || 0),
    loginTotalDays: Math.max(0, Number(state.loginTotalDays) || 0),
    prestigePoints: state.prestigePoints,
    purchases: state.purchases,
    adBoosts: {
      untilTimestamp: state.adBoosts?.untilTimestamp || 0,
      nextCashAdTimestamp: state.adBoosts?.nextCashAdTimestamp || 0
    },
    settings: state.settings,
    unpaidUpkeepDays: state.unpaidUpkeepDays,
    upkeepHalted: state.upkeepHalted
  };
}

export function serializeState(state = getState()) {
  return deepCloneJson(buildRawSaveObject(state));
}

export function migrateSaveData(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const ver = Number(raw.version) || 1;
  if (ver < CONFIG.SAVE_VERSION) {
    return null;
  }

  const migrated = { ...raw };
  // Миграция v3 -> v4 (перенос одиночного таксопарка в сеть городов)
  if (ver === 3 || !migrated.parks || typeof migrated.parks !== 'object') {
    if (!Array.isArray(migrated.cars) || migrated.cars.length === 0) return null;
    const starterId = CONFIG.CITIES[0].id;
    migrated.activeCityId = starterId;
    migrated.hasNamedStarterPark = true;
    migrated.parks = {
      [starterId]: {
        id: starterId,
        name: CONFIG.CITIES[0].defaultNameRu,
        unlockedAtDay: 1,
        cars: migrated.cars,
        drivers: Array.isArray(migrated.drivers) ? migrated.drivers : [],
        landSectors: migrated.landSectors || {},
        buildSlots: migrated.buildSlots || {},
        zones: migrated.zones || {},
        warehouse: migrated.warehouse || {},
        staff: migrated.staff || {},
        pricing: migrated.pricing || { classOffsets: { economy: 0, comfort: 0, business: 0, electro: 0 }, parkCommission: 22, autoAdjustMarket: false },
        research: migrated.research || {},
        marketing: migrated.marketing || {},
        orders: Array.isArray(migrated.orders) ? migrated.orders : [],
        activeTrips: Array.isArray(migrated.activeTrips) ? migrated.activeTrips : [],
        fines: Array.isArray(migrated.fines) ? migrated.fines : [],
        plotOps: migrated.plotOps || {},
        playerDriver: migrated.playerDriver || {},
        usedCarMarket: migrated.usedCarMarket || { offers: [], nextRefreshTotalHours: 0 },
        driverCandidates: migrated.driverCandidates || { list: [], nextRefreshTotalHours: 0, nextPilotAllowedTotalHours: 0 },
        raiseDemands: Array.isArray(migrated.raiseDemands) ? migrated.raiseDemands : [],
        orderSpawnTimerSec: Number(migrated.orderSpawnTimerSec) || 2.2,
        aggregatorBlockRemainingSec: Number(migrated.aggregatorBlockRemainingSec) || 0,
        aggregatorCooldownRemainingSec: Number(migrated.aggregatorCooldownRemainingSec) || 0
      }
    };
  }

  const starterId = CONFIG.CITIES[0].id;
  if (!migrated.parks[starterId] || !Array.isArray(migrated.parks[starterId].cars) || migrated.parks[starterId].cars.length === 0) {
    return null;
  }
  migrated.bank = {
    ...(migrated.bank || {}),
    depositBalance: Math.max(0, Number(migrated.bank?.depositBalance) || 0)
  };
  if (!migrated.exclusiveCollection || typeof migrated.exclusiveCollection !== 'object') {
    migrated.exclusiveCollection = {};
  }
  migrated.exclusivePity = Math.max(0, Number(migrated.exclusivePity) || 0);
  migrated.loginTotalDays = Math.max(0, Number(migrated.loginTotalDays) || 0);
  migrated.version = CONFIG.SAVE_VERSION;
  return migrated;
}

function evaluateSaveProgressScore(saveObj) {
  if (!saveObj) return -1;
  const prestige = (Number(saveObj.prestigePoints) || 0) * 100000000;
  const trips = (Number(saveObj.lifetimeStats?.totalTripsCompleted) || 0) * 600;
  let totalCars = 0;
  if (saveObj.parks && typeof saveObj.parks === 'object') {
    for (const p of Object.values(saveObj.parks)) {
      if (Array.isArray(p?.cars)) totalCars += p.cars.length;
    }
  } else if (Array.isArray(saveObj.cars)) {
    totalCars = saveObj.cars.length;
  }
  const parksBonus = saveObj.parks ? Math.max(0, Object.keys(saveObj.parks).length - 1) * 40000 : 0;
  const questScore = (Number(saveObj.quest?.index) || 0) * 4000;
  const dayScore = (Number(saveObj.gameTime?.day) || 1) * 200;
  return prestige + trips + totalCars * 6000 + parksBonus + questScore + dayScore;
}

function chooseBestSave(localSave, cloudSave) {
  if (!localSave && !cloudSave) return { chosen: null, source: 'none' };
  if (localSave && !cloudSave) return { chosen: localSave, source: 'local' };
  if (!localSave && cloudSave) return { chosen: cloudSave, source: 'cloud' };

  const cloudScore = evaluateSaveProgressScore(cloudSave);
  const localScore = evaluateSaveProgressScore(localSave);
  if (cloudScore !== localScore) {
    return cloudScore > localScore ? { chosen: cloudSave, source: 'cloud' } : { chosen: localSave, source: 'local' };
  }
  return (Number(cloudSave.savedAtTimestamp) || 0) >= (Number(localSave.savedAtTimestamp) || 0)
    ? { chosen: cloudSave, source: 'cloud' }
    : { chosen: localSave, source: 'local' };
}

function readAndMigrateLocalSave() {
  const rawStr = readLocalRaw(CONFIG.STORAGE_KEY);
  if (!rawStr) return null;
  try {
    return migrateSaveData(JSON.parse(rawStr));
  } catch {
    return null;
  }
}

export function evaluateCalendarLoginOnBoot() {
  const state = getState();
  const todayStr = formatCalendarDateKey(getServerTimestamp());
  if (state.lastLoginDate === todayStr) return;

  const daysDiff = diffCalendarDays(state.lastLoginDate, todayStr);
  const nextStreak = daysDiff === 1 ? (state.loginStreak || 0) + 1 : 1;
  if (daysDiff === 0) return;

  const rewardTable = CONFIG.PROGRESSION.LOGIN_REWARDS_7_DAYS;
  const scaleDayIndex = (nextStreak - 1) % 7;
  const nextDayEntry = CONFIG.DAILY_REWARDS[scaleDayIndex] || CONFIG.DAILY_REWARDS[0];
  setLoginStreakState(nextStreak, todayStr, {
    streak: nextStreak,
    scaleDay: scaleDayIndex + 1,
    amount: nextDayEntry.amount || nextDayEntry.cashBonus || nextDayEntry.cashFallback || rewardTable[scaleDayIndex],
    rewardConfig: nextDayEntry
  });
}

export function computeOfflineEarningsOffer(savedObj, nowMs = getServerTimestamp()) {
  if (!savedObj || typeof savedObj !== 'object') return null;
  const lastAt = Number(savedObj.lastActiveAt || savedObj.savedAtTimestamp) || 0;
  if (!lastAt) return null;
  const minMs = (CONFIG.PROGRESSION?.OFFLINE_MIN_SEC ?? 180) * 1000;
  const maxMs = CONFIG.PROGRESSION?.OFFLINE_MAX_MS ?? 14400000;
  const eff = CONFIG.PROGRESSION?.OFFLINE_EFFICIENCY ?? 0.5;
  const dtMs = clamp(nowMs - lastAt, 0, maxMs);
  if (dtMs < minMs) return null;

  const dtHours = dtMs / 3600000;
  let totalHourly = 0;
  let activeParks = 0;
  for (const [cityId, park] of Object.entries(savedObj.parks || {})) {
    if (!park || !Array.isArray(park.cars) || !Array.isArray(park.drivers) || park.drivers.length === 0) continue;
    const cityCfg = CONFIG.CITIES?.find((c) => c.id === cityId);
    const fareScale = cityCfg?.fareScale || 1;
    const staffed = Math.min(park.cars.length, park.drivers.length);
    if (staffed <= 0) continue;
    const basePerDriver = (CONFIG.INITIAL?.MONEY || 0) >= 5000 ? 12000 : 180;
    totalHourly += staffed * basePerDriver * fareScale;
    activeParks += 1;
  }
  const amount = Math.round(totalHourly * dtHours * eff);
  if (amount <= 0 || activeParks <= 0) return null;
  return { amount, elapsedSec: Math.floor(dtMs / 1000), activeParks, efficiency: eff };
}

export async function saveGame({ flushCloud = false } = {}) {
  const st = getState();
  const val = calculateParkValuation();
  st.personalBestValuation = Math.max(st.personalBestValuation || 0, val);
  const saveObj = buildRawSaveObject();

  const driver = getPlatformDriver();
  const cloudOnly = isCloudOnlyStorage();
  if (cloudOnly) {
    // Write strictly once to platform cloud storage (never touch window.localStorage)
    const ok = await pushCloudSaveObject(saveObj, flushCloud);
    if (ok) {
      saveDirty = false;
      autosaveTimerSec = 0;
    }
    if (driver === 'playgama') {
      await submitParkValuationLeaderboard(val);
    }
  } else {
    writeLocalRaw(CONFIG.STORAGE_KEY, JSON.stringify(saveObj));
    if (driver === 'yandex') {
      if (flushCloud) await pushCloudSaveObject(saveObj, true);
      await submitParkValuationLeaderboard(val);
    } else {
      setAuthRuntimeState({ cloudSyncState: 'local', lastSavedAt: Date.now() });
    }
    saveDirty = false;
    autosaveTimerSec = 0;
  }

  emitEvent('game_saved', { timestamp: Date.now(), cloud: cloudOnly || driver === 'yandex' });
  return true;
}

export function maybeAutosaveOnTick(realDtSec) {
  if (realDtSec <= 0) return;
  autosaveTimerSec += realDtSec;
  if (isCloudOnlyStorage()) {
    if (saveDirty && autosaveTimerSec >= PLAYGAMA_AUTOSAVE_THROTTLE_SEC) {
      autosaveTimerSec = 0;
      saveGame({ flushCloud: false });
    }
    return;
  }
  const interval = CONFIG.SIMULATION.AUTOSAVE_INTERVAL_SEC || 10;
  if (autosaveTimerSec >= interval) {
    autosaveTimerSec = 0;
    saveGame({ flushCloud: false });
  }
}

export function isSaveDirtyForTest() {
  return saveDirty;
}

export function resetSaveDirtyStateForTest() {
  saveDirty = false;
  autosaveTimerSec = 0;
}

export async function syncProgressAfterYandexAuth() {
  const currentSnapshot = buildRawSaveObject();
  const cloudMigrated = migrateSaveData(await fetchCloudSaveObject());
  const { chosen, source } = chooseBestSave(currentSnapshot, cloudMigrated);

  if (source === 'cloud' && chosen) {
    hydrateStateFromSave(chosen);
    let finishedOffline = 0;
    forEachUnlockedPark(() => {
      finishedOffline += reconcileOfflineZoneConstructions(getServerTimestamp(), chosen.savedAtTimestamp || 0);
    });
    evaluateCalendarLoginOnBoot();
    if (!isCloudOnlyStorage()) {
      writeLocalRaw(CONFIG.STORAGE_KEY, JSON.stringify(buildRawSaveObject()));
    }
    pushFloatingFeedback({
      text: finishedOffline > 0 ? L('Стройка завершена!', 'Construction finished!') : L('Прогресс загружен', 'Progress loaded'),
      color: '#4ade80'
    });
  } else {
    await saveGame({ flushCloud: true });
  }

  await reconcilePendingYandexPurchases(grantEntitlementFromProduct);
  await submitParkValuationLeaderboard(calculateParkValuation(), { force: true });
}

export async function loadInitialGameSave() {
  ensureDirtyTrackingBound();
  registerOnAuthSuccess(syncProgressAfterYandexAuth);

  const driver = getPlatformDriver();
  const cloudOnly = isCloudOnlyStorage();
  let chosen = null;
  let source = 'none';

  if (cloudOnly) {
    chosen = migrateSaveData(await fetchCloudSaveObject());
    source = chosen ? 'cloud' : 'none';
  } else if (driver === 'yandex') {
    const localSave = readAndMigrateLocalSave();
    const cloudSave = migrateSaveData(await fetchCloudSaveObject());
    const best = chooseBestSave(localSave, cloudSave);
    chosen = best.chosen;
    source = best.source;
  } else {
    chosen = readAndMigrateLocalSave();
    source = chosen ? 'local' : 'none';
  }

  const platformLang = normalizeLangCode(getSdkDetectedLang());
  let offlineOffer = null;
  if (chosen) {
    offlineOffer = computeOfflineEarningsOffer(chosen, getServerTimestamp());
    hydrateStateFromSave(chosen);
    let finishedOffline = 0;
    forEachUnlockedPark(() => {
      finishedOffline += reconcileOfflineZoneConstructions(getServerTimestamp(), chosen.savedAtTimestamp || 0);
    });
    if (finishedOffline > 0) {
      pushFloatingFeedback({
        text: L('Стройка завершена оффлайн!', 'Construction finished!'),
        color: '#4ade80'
      });
    }
    updateSettings({ lang: platformLang });
  } else {
    updateSettings({ lang: platformLang });
  }

  const st = getState();
  const starterCfg = CONFIG.CITIES[0];
  if (!st.hasNamedStarterPark && st.parks?.[starterCfg.id]) {
    st.parks[starterCfg.id].name = L(starterCfg.defaultNameRu, starterCfg.defaultNameEn);
  }

  const recovered = await reconcilePendingYandexPurchases(grantEntitlementFromProduct);
  evaluateCalendarLoginOnBoot();

  if (recovered > 0) {
    await saveGame({ flushCloud: true });
  } else {
    saveDirty = false;
    autosaveTimerSec = 0;
  }

  if (isSdkAvailable() && chosen) {
    submitParkValuationLeaderboard(calculateParkValuation(), { force: true }).catch(() => {});
  }

  return { loaded: Boolean(chosen), source, offlineOffer };
}

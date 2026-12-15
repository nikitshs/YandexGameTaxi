// js/save.js
// Сериализация v3 (чистый старт ради нового баланса, земли и 16 зданий), облако Яндекс ID и ежедневный бонус входа

import { CONFIG } from './config.js';
import {
  getState,
  syncCurrentParkFromState,
  hydrateStateFromSave,
  resetStateForNewGame,
  setLoginStreakState,
  setAuthRuntimeState,
  updateSettings,
  pushFloatingFeedback,
  forEachUnlockedPark,
  emitEvent
} from './state.js';
import { reconcileOfflineZoneConstructions } from './buildings.js';
import { ensureUsedMarketPopulated } from './cars.js';
import { ensureDriverCandidatesPopulated } from './drivers.js';
import { spawnSingleOrder } from './orders.js';
import { L } from './i18n.js';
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
  registerOnAuthSuccess,
  registerOnAuthChange
} from './sdk.js';
import { grantEntitlementFromProduct } from './tasks.js';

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

  return {
    version: CONFIG.SAVE_VERSION,
    savedAtTimestamp: getServerTimestamp(),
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
  migrated.bank = { depositBalance: Math.max(0, Number(migrated.bank?.depositBalance) || 0) };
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
  const scaleDayIndex = Math.min(nextStreak, rewardTable.length) - 1;
  const nextDayEntry = CONFIG.DAILY_REWARDS[(scaleDayIndex) % CONFIG.DAILY_REWARDS.length] || CONFIG.DAILY_REWARDS[0];
  setLoginStreakState(nextStreak, todayStr, {
    streak: nextStreak,
    scaleDay: scaleDayIndex + 1,
    amount: nextDayEntry.amount || nextDayEntry.cashBonus || nextDayEntry.cashFallback || rewardTable[scaleDayIndex],
    rewardConfig: nextDayEntry
  });
}

export async function saveGame({ flushCloud = false } = {}) {
  const st = getState();
  const val = calculateParkValuation();
  st.personalBestValuation = Math.max(st.personalBestValuation || 0, val);
  const saveObj = buildRawSaveObject();

  const onCrazyGames = getPlatformDriver() === 'crazygames';
  if (onCrazyGames) {
    // Write strictly once to CrazyGames Data Module (never touch window.localStorage)
    await pushCloudSaveObject(saveObj, flushCloud);
  } else {
    writeLocalRaw(CONFIG.STORAGE_KEY, JSON.stringify(saveObj));
    setAuthRuntimeState({ cloudSyncState: 'local', lastSavedAt: Date.now() });
  }

  emitEvent('game_saved', { timestamp: Date.now(), cloud: onCrazyGames });
  return true;
}

function populateEmptyParksDefaults() {
  forEachUnlockedPark(() => {
    ensureUsedMarketPopulated();
    ensureDriverCandidatesPopulated();
    if (getState().orders.length === 0) {
      spawnSingleOrder({ silent: true });
      getState().orderSpawnTimerSec = 1.8;
    }
  });
}

export async function handlePlatformAuthChange({ prevAuth = { isAuthorized: false, uniqueId: '' }, nextAuth = { isAuthorized: false, uniqueId: '' } } = {}) {
  const targetSave = migrateSaveData(await fetchCloudSaveObject());

  if (targetSave) {
    hydrateStateFromSave(targetSave);
    let finishedOffline = 0;
    forEachUnlockedPark(() => {
      finishedOffline += reconcileOfflineZoneConstructions(getServerTimestamp(), targetSave.savedAtTimestamp || 0);
    });
    populateEmptyParksDefaults();
    evaluateCalendarLoginOnBoot();
    emitEvent('save_reloaded', { mode: 'loaded', auth: nextAuth });
    pushFloatingFeedback({
      text: finishedOffline > 0 ? L('Стройка завершена!', 'Construction finished!') : L('Прогресс загружен', 'Account progress loaded!'),
      color: '#4ade80'
    });
    return;
  }

  // No save exists in Data Module for the new account / guest
  if (!prevAuth?.isAuthorized && nextAuth?.isAuthorized) {
    // Guest -> newly signed-in empty account: preserve current session and save once
    evaluateCalendarLoginOnBoot();
    await saveGame({ flushCloud: true });
    emitEvent('save_reloaded', { mode: 'migrated_guest', auth: nextAuth });
    pushFloatingFeedback({
      text: L('Прогресс перенесён в аккаунт', 'Guest progress saved to account!'),
      color: '#4ade80'
    });
    return;
  }

  // Account A -> Empty Account B or Account A -> Guest: reset cleanly without leaking Account A
  resetStateForNewGame({ preserveMeta: false });
  updateSettings({ lang: getSdkDetectedLang() });
  const starterCfg = CONFIG.CITIES[0];
  const st = getState();
  if (st.parks?.[starterCfg.id]) {
    st.parks[starterCfg.id].name = L(starterCfg.defaultNameRu, starterCfg.defaultNameEn);
  }
  populateEmptyParksDefaults();
  evaluateCalendarLoginOnBoot();
  emitEvent('save_reloaded', { mode: 'reset_clean', auth: nextAuth });
  pushFloatingFeedback({
    text: nextAuth?.isAuthorized ? L('Новый аккаунт: чистый старт', 'Fresh park started for this account!') : L('Гостевой режим', 'Switched to Guest mode'),
    color: '#38bdf8'
  });
}

export async function syncProgressAfterYandexAuth() {
  return handlePlatformAuthChange({
    prevAuth: { isAuthorized: false, uniqueId: '' },
    nextAuth: {
      isAuthorized: Boolean(getState().runtime?.auth?.isAuthorized),
      uniqueId: getState().runtime?.auth?.uniqueId || ''
    }
  });
}

export async function loadInitialGameSave() {
  registerOnAuthChange(handlePlatformAuthChange);
  registerOnAuthSuccess(syncProgressAfterYandexAuth);

  const onCrazyGames = getPlatformDriver() === 'crazygames';
  let chosen = null;
  let source = 'none';

  if (onCrazyGames) {
    // CrazyGames reads strictly from cgSdk.data (never window.localStorage)
    chosen = migrateSaveData(await fetchCloudSaveObject());
    source = chosen ? 'cloud' : 'none';
  } else {
    chosen = readAndMigrateLocalSave();
    source = chosen ? 'local' : 'none';
  }

  if (chosen) {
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
    if (isSdkAvailable()) {
      updateSettings({ lang: getSdkDetectedLang() });
    }
  } else {
    updateSettings({ lang: getSdkDetectedLang() });
  }

  const st = getState();
  const starterCfg = CONFIG.CITIES[0];
  if (!st.hasNamedStarterPark && st.parks?.[starterCfg.id]) {
    st.parks[starterCfg.id].name = L(starterCfg.defaultNameRu, starterCfg.defaultNameEn);
  }

  await reconcilePendingYandexPurchases(grantEntitlementFromProduct);
  evaluateCalendarLoginOnBoot();

  return { loaded: Boolean(chosen), source };
}

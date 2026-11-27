// js/save.js
// Сериализация, миграции версий, синхронизация локального сейва с облаком Яндекс ID и серия входов

import { CONFIG } from './config.js';
import {
  getState,
  hydrateStateFromSave,
  setLoginStreakState,
  setAuthRuntimeState,
  pushFloatingFeedback,
  emitEvent
} from './state.js';
import { calculateParkValuation } from './economy.js';
import {
  isYandexAuthorized,
  getServerTimestamp,
  readLocalRaw,
  writeLocalRaw,
  fetchCloudSaveObject,
  pushCloudSaveObject,
  submitParkValuationLeaderboard,
  registerOnAuthSuccess
} from './sdk.js';

function deepCloneJson(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function formatCalendarDateKey(timestampMs = getServerTimestamp()) {
  const d = new Date(timestampMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function diffCalendarDays(prevDateStr, currentDateStr) {
  if (!prevDateStr || typeof prevDateStr !== 'string') return null;
  const partsPrev = prevDateStr.split('-').map(Number);
  const partsCurr = currentDateStr.split('-').map(Number);
  if (partsPrev.length !== 3 || partsCurr.length !== 3) return null;

  const utcPrev = Date.UTC(partsPrev[0], partsPrev[1] - 1, partsPrev[2]);
  const utcCurr = Date.UTC(partsCurr[0], partsCurr[1] - 1, partsCurr[2]);
  if (!Number.isFinite(utcPrev) || !Number.isFinite(utcCurr)) return null;

  return Math.round((utcCurr - utcPrev) / 86400000);
}

export function serializeState(state = getState()) {
  return deepCloneJson({
    version: CONFIG.SAVE_VERSION,
    savedAtTimestamp: getServerTimestamp(),
    money: state.money,
    parkRating: state.parkRating,
    lastRatings: state.lastRatings,
    cars: state.cars,
    drivers: state.drivers,
    buildings: state.buildings,
    orders: state.orders,
    activeTrips: state.activeTrips,
    gameTime: state.gameTime,
    dailyStats: state.dailyStats,
    statsHistory: state.statsHistory,
    lifetimeStats: state.lifetimeStats,
    playerDriver: state.playerDriver,
    usedCarMarket: state.usedCarMarket,
    driverCandidates: state.driverCandidates,
    dailyTasks: state.dailyTasks,
    achievements: state.achievements,
    loginStreak: state.loginStreak,
    lastLoginDate: state.lastLoginDate,
    pendingLoginReward: state.pendingLoginReward,
    prestigePoints: state.prestigePoints,
    adBoosts: {
      untilTimestamp: state.adBoosts?.untilTimestamp || 0
    },
    tutorial: state.tutorial,
    settings: state.settings,
    permanentWinterTiresUnlocked: state.permanentWinterTiresUnlocked,
    unpaidUpkeepDays: state.unpaidUpkeepDays,
    upkeepHalted: state.upkeepHalted,
    aggregatorBlockRemainingSec: state.aggregatorBlockRemainingSec,
    aggregatorCooldownRemainingSec: state.aggregatorCooldownRemainingSec,
    orderSpawnTimerSec: state.orderSpawnTimerSec
  });
}

export function migrateSaveData(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const migrated = { ...raw };
  let ver = Number(migrated.version) || 0;

  // Миграция v0 -> v1 (на случай ранних/неполных структур)
  if (ver < 1) {
    migrated.version = 1;
    if (!migrated.gameTime || typeof migrated.gameTime !== 'object') {
      migrated.gameTime = {
        day: CONFIG.INITIAL.START_DAY,
        seasonIndex: CONFIG.INITIAL.START_SEASON_INDEX,
        minuteOfDay: CONFIG.INITIAL.START_MINUTE_OF_DAY
      };
    }
    if (!Array.isArray(migrated.buildings) || migrated.buildings.length !== CONFIG.INITIAL.BUILDING_SLOTS) {
      migrated.buildings = new Array(CONFIG.INITIAL.BUILDING_SLOTS).fill(null);
    }
    if (!migrated.adBoosts || typeof migrated.adBoosts !== 'object') {
      migrated.adBoosts = { untilTimestamp: 0 };
    }
    ver = 1;
  }

  // Защита целостности массивов
  if (!Array.isArray(migrated.cars) || migrated.cars.length === 0) {
    return null;
  }
  if (!Array.isArray(migrated.drivers)) migrated.drivers = [];
  if (!Array.isArray(migrated.lastRatings)) migrated.lastRatings = [];
  if (!Array.isArray(migrated.orders)) migrated.orders = [];
  if (!Array.isArray(migrated.activeTrips)) migrated.activeTrips = [];

  migrated.version = CONFIG.SAVE_VERSION;
  return migrated;
}

function evaluateSaveProgressScore(saveObj) {
  if (!saveObj) return -1;
  const prestige = (Number(saveObj.prestigePoints) || 0) * 100000000;
  const trips = (Number(saveObj.lifetimeStats?.totalTripsCompleted) || 0) * 500;
  const carsScore = (Array.isArray(saveObj.cars) ? saveObj.cars.length : 0) * 5000;
  const buildingsScore = (Array.isArray(saveObj.buildings)
    ? saveObj.buildings.filter(Boolean).length
    : 0) * 15000;
  const dayScore = (Number(saveObj.gameTime?.day) || 1) * 200;
  const moneyScore = Math.min(500000, Math.floor((Number(saveObj.money) || 0) / 100));
  return prestige + trips + carsScore + buildingsScore + dayScore + moneyScore;
}

function chooseBestSave(localSave, cloudSave) {
  if (!localSave && !cloudSave) return { chosen: null, source: 'none' };
  if (localSave && !cloudSave) return { chosen: localSave, source: 'local' };
  if (!localSave && cloudSave) return { chosen: cloudSave, source: 'cloud' };

  const cloudScore = evaluateSaveProgressScore(cloudSave);
  const localScore = evaluateSaveProgressScore(localSave);

  if (cloudScore > localScore) {
    return { chosen: cloudSave, source: 'cloud' };
  }
  if (localScore > cloudScore) {
    return { chosen: localSave, source: 'local' };
  }

  const cloudTs = Number(cloudSave.savedAtTimestamp) || 0;
  const localTs = Number(localSave.savedAtTimestamp) || 0;
  return cloudTs >= localTs
    ? { chosen: cloudSave, source: 'cloud' }
    : { chosen: localSave, source: 'local' };
}

function readAndMigrateLocalSave() {
  const rawStr = readLocalRaw(CONFIG.STORAGE_KEY);
  if (!rawStr) return null;
  try {
    const parsed = JSON.parse(rawStr);
    return migrateSaveData(parsed);
  } catch {
    return null;
  }
}

// Сверка реальной календарной даты для 7-дневной серии входов (БЕЗ офлайн-дохода)
export function evaluateCalendarLoginOnBoot() {
  const state = getState();
  const todayStr = formatCalendarDateKey(getServerTimestamp());

  // Если награда уже ожидает получения сегодня, повторно не перезаписываем
  if (state.lastLoginDate === todayStr) {
    return;
  }

  const daysDiff = diffCalendarDays(state.lastLoginDate, todayStr);
  let nextStreak = 1;

  if (daysDiff === 1) {
    nextStreak = (state.loginStreak || 0) + 1;
  } else if (daysDiff === 0) {
    return;
  } else {
    // Первый вход или пропуск календарного дня — серия начинается с 1
    nextStreak = 1;
  }

  const rewardTable = CONFIG.PROGRESSION.LOGIN_REWARDS_7_DAYS;
  const scaleDayIndex = Math.min(nextStreak, rewardTable.length) - 1;
  const rewardAmount = rewardTable[scaleDayIndex];

  setLoginStreakState(nextStreak, todayStr, {
    streak: nextStreak,
    scaleDay: scaleDayIndex + 1,
    amount: rewardAmount
  });
}

export async function saveGame({ flushCloud = false } = {}) {
  const payload = serializeState();
  const jsonStr = JSON.stringify(payload);
  writeLocalRaw(CONFIG.STORAGE_KEY, jsonStr);

  if (isYandexAuthorized()) {
    await pushCloudSaveObject(payload, flushCloud);
    const valuation = calculateParkValuation();
    await submitParkValuationLeaderboard(valuation);
  } else {
    setAuthRuntimeState({
      cloudSyncState: 'local',
      lastSavedAt: Date.now()
    });
  }

  emitEvent('game_saved', {
    timestamp: Date.now(),
    cloud: isYandexAuthorized()
  });
  return true;
}

export async function syncProgressAfterYandexAuth() {
  const currentSnapshot = serializeState();
  const cloudRaw = await fetchCloudSaveObject();
  const cloudMigrated = migrateSaveData(cloudRaw);

  const { chosen, source } = chooseBestSave(currentSnapshot, cloudMigrated);

  if (source === 'cloud' && chosen) {
    hydrateStateFromSave(chosen);
    evaluateCalendarLoginOnBoot();
    writeLocalRaw(CONFIG.STORAGE_KEY, JSON.stringify(serializeState()));
    pushFloatingFeedback({
      text: 'Облачный прогресс загружен!',
      subtext: 'Яндекс ID синхронизирован',
      color: '#29b6f6'
    });
  } else {
    // Текущий прогресс богаче или облако пустое — немедленно закрепляем за Яндекс ID
    await saveGame({ flushCloud: true });
    pushFloatingFeedback({
      text: 'Прогресс сохранён в Яндекс ID!',
      subtext: 'Доступен на всех ваших устройствах',
      color: '#66bb6a'
    });
  }

  const valuation = calculateParkValuation();
  await submitParkValuationLeaderboard(valuation, { force: true });
}

export async function loadInitialGameSave() {
  // Регистрируем автоматическую синхронизацию сейва при входе через Яндекс ID в любой момент игры
  registerOnAuthSuccess(syncProgressAfterYandexAuth);

  const localSave = readAndMigrateLocalSave();
  let cloudSave = null;

  if (isYandexAuthorized()) {
    const rawCloud = await fetchCloudSaveObject();
    cloudSave = migrateSaveData(rawCloud);
  }

  const { chosen, source } = chooseBestSave(localSave, cloudSave);

  if (chosen) {
    hydrateStateFromSave(chosen);
  }

  evaluateCalendarLoginOnBoot();

  // Если загрузили более свежий локальный сейв при активном Яндекс ID — обновляем облако
  if (isYandexAuthorized() && source === 'local') {
    await saveGame({ flushCloud: true });
  } else {
    writeLocalRaw(CONFIG.STORAGE_KEY, JSON.stringify(serializeState()));
  }

  return { loaded: Boolean(chosen), source };
}

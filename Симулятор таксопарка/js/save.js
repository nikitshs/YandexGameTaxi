// js/save.js
// Сериализация v2, мягкая миграция старых сейвов v1, облако Яндекс ID и ежедневный бонус входа

import { CONFIG } from './config.js';
import {
  getState,
  hydrateStateFromSave,
  setLoginStreakState,
  setAuthRuntimeState,
  updateSettings,
  pushFloatingFeedback,
  emitEvent
} from './state.js';
import { L } from './i18n.js';
import { calculateParkValuation } from './economy.js';
import {
  isYandexAuthorized,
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

export function serializeState(state = getState()) {
  return deepCloneJson({
    version: CONFIG.SAVE_VERSION,
    savedAtTimestamp: getServerTimestamp(),
    money: state.money,
    parkRating: state.parkRating,
    lastRatings: state.lastRatings,
    cars: state.cars,
    drivers: state.drivers,
    zones: state.zones,
    warehouse: state.warehouse,
    staff: state.staff,
    pricing: state.pricing,
    research: state.research,
    marketing: state.marketing,
    bank: state.bank,
    branches: state.branches,
    fines: state.fines,
    market: state.market,
    plotOps: state.plotOps,
    raiseDemands: state.raiseDemands,
    orders: state.orders,
    activeTrips: state.activeTrips,
    gameTime: state.gameTime,
    dailyStats: state.dailyStats,
    statsHistory: state.statsHistory,
    lifetimeStats: state.lifetimeStats,
    playerDriver: state.playerDriver,
    usedCarMarket: state.usedCarMarket,
    driverCandidates: state.driverCandidates,
    quest: state.quest,
    achievements: state.achievements,
    loginStreak: state.loginStreak,
    lastLoginDate: state.lastLoginDate,
    pendingLoginReward: state.pendingLoginReward,
    prestigePoints: state.prestigePoints,
    purchases: state.purchases,
    adBoosts: {
      untilTimestamp: state.adBoosts?.untilTimestamp || 0,
      nextCashAdTimestamp: state.adBoosts?.nextCashAdTimestamp || 0
    },
    settings: state.settings,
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
  const ver = Number(migrated.version) || 1;

  // Миграция v1 -> v2: переносим капитал, машины, водителей, престиж и серию входов в новую архитектуру 3D-базы
  if (ver < 2) {
    const validStatuses = ['idle', 'on_trip'];
    if (Array.isArray(migrated.cars)) {
      for (const c of migrated.cars) {
        if (!validStatuses.includes(c.status)) {
          c.status = 'idle';
          c.serviceTask = null;
        }
      }
    }
    delete migrated.buildings;
    delete migrated.dailyTasks;
    delete migrated.tutorial;
    migrated.version = CONFIG.SAVE_VERSION;
  }

  if (!Array.isArray(migrated.cars) || migrated.cars.length === 0) return null;
  if (!Array.isArray(migrated.drivers)) migrated.drivers = [];
  if (!Array.isArray(migrated.fines)) migrated.fines = [];
  migrated.bank = { depositBalance: Math.max(0, Number(migrated.bank?.depositBalance) || 0) };
  if (!Array.isArray(migrated.orders)) migrated.orders = [];
  if (!Array.isArray(migrated.activeTrips)) migrated.activeTrips = [];

  migrated.version = CONFIG.SAVE_VERSION;
  return migrated;
}

function evaluateSaveProgressScore(saveObj) {
  if (!saveObj) return -1;
  const prestige = (Number(saveObj.prestigePoints) || 0) * 100000000;
  const trips = (Number(saveObj.lifetimeStats?.totalTripsCompleted) || 0) * 600;
  const carsScore = (Array.isArray(saveObj.cars) ? saveObj.cars.length : 0) * 6000;
  const questScore = (Number(saveObj.quest?.index) || 0) * 4000;
  const dayScore = (Number(saveObj.gameTime?.day) || 1) * 200;
  return prestige + trips + carsScore + questScore + dayScore;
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
  const rawStr = readLocalRaw(CONFIG.STORAGE_KEY) || readLocalRaw(CONFIG.LEGACY_STORAGE_KEY);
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
  setLoginStreakState(nextStreak, todayStr, {
    streak: nextStreak,
    scaleDay: scaleDayIndex + 1,
    amount: rewardTable[scaleDayIndex]
  });
}

export async function saveGame({ flushCloud = false } = {}) {
  const payload = serializeState();
  writeLocalRaw(CONFIG.STORAGE_KEY, JSON.stringify(payload));

  if (isYandexAuthorized()) {
    await pushCloudSaveObject(payload, flushCloud);
    await submitParkValuationLeaderboard(calculateParkValuation());
  } else {
    setAuthRuntimeState({ cloudSyncState: 'local', lastSavedAt: Date.now() });
  }

  emitEvent('game_saved', { timestamp: Date.now(), cloud: isYandexAuthorized() });
  return true;
}

export async function syncProgressAfterYandexAuth() {
  const currentSnapshot = serializeState();
  const cloudMigrated = migrateSaveData(await fetchCloudSaveObject());
  const { chosen, source } = chooseBestSave(currentSnapshot, cloudMigrated);

  if (source === 'cloud' && chosen) {
    hydrateStateFromSave(chosen);
    evaluateCalendarLoginOnBoot();
    writeLocalRaw(CONFIG.STORAGE_KEY, JSON.stringify(serializeState()));
    pushFloatingFeedback({
      text: L('Прогресс загружен ✅', 'Progress loaded ✅'),
      color: '#4ade80'
    });
  } else {
    await saveGame({ flushCloud: true });
  }

  await reconcilePendingYandexPurchases(grantEntitlementFromProduct);
  await submitParkValuationLeaderboard(calculateParkValuation(), { force: true });
}

export async function loadInitialGameSave() {
  registerOnAuthSuccess(syncProgressAfterYandexAuth);

  const localSave = readAndMigrateLocalSave();
  let cloudSave = null;
  if (isYandexAuthorized()) {
    cloudSave = migrateSaveData(await fetchCloudSaveObject());
  }

  const { chosen, source } = chooseBestSave(localSave, cloudSave);
  if (chosen) {
    hydrateStateFromSave(chosen);
  } else {
    // Если новая игра — подставляем язык из окружения Яндекс Игр
    updateSettings({ lang: getSdkDetectedLang() });
  }

  await reconcilePendingYandexPurchases(grantEntitlementFromProduct);
  evaluateCalendarLoginOnBoot();

  if (isYandexAuthorized() && source === 'local') {
    await saveGame({ flushCloud: true });
  } else {
    writeLocalRaw(CONFIG.STORAGE_KEY, JSON.stringify(serializeState()));
  }

  return { loaded: Boolean(chosen), source };
}

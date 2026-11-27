// js/sdk.js
// Полная интеграция Yandex Games SDK v2: Яндекс ID, облачные сохранения, реклама, лидерборд, события паузы и GameplayAPI

import { CONFIG } from './config.js';
import {
  getState,
  subscribe,
  setPauseReason,
  setLastInterstitialTimestamp,
  setAuthRuntimeState
} from './state.js';
import { syncAudioMuteState } from './audio.js';

let ysdk = null;
let player = null;
let safeStorage = null;
let loadingReadySent = false;
let gameplayRunning = false;
let lastLeaderboardSubmitTs = 0;
let authSuccessCallback = null;

function checkPlayerAuthorized(playerInstance) {
  if (!playerInstance) return false;
  if (typeof playerInstance.isAuthorized === 'function') {
    return Boolean(playerInstance.isAuthorized());
  }
  if (typeof playerInstance.getMode === 'function') {
    return playerInstance.getMode() !== 'lite';
  }
  return false;
}

function extractPlayerProfile(playerInstance) {
  const authorized = checkPlayerAuthorized(playerInstance);
  if (!authorized || !playerInstance) {
    return {
      isAuthorized: false,
      playerName: 'Гость (не авторизован)',
      playerPhoto: '',
      uniqueId: ''
    };
  }

  let name = '';
  let photo = '';
  let uniqueId = '';

  try {
    name = playerInstance.getName?.() || '';
  } catch {
    name = '';
  }
  try {
    photo = playerInstance.getPhoto?.('small') || '';
  } catch {
    photo = '';
  }
  try {
    uniqueId = playerInstance.getUniqueID?.() || '';
  } catch {
    uniqueId = '';
  }

  return {
    isAuthorized: true,
    playerName: name.trim() || 'Игрок Яндекс ID',
    playerPhoto: photo,
    uniqueId
  };
}

async function refreshPlayerInstance({ requestProfileScopes = false } = {}) {
  if (!ysdk || typeof ysdk.getPlayer !== 'function') {
    player = null;
    setAuthRuntimeState({
      sdkAvailable: Boolean(ysdk),
      isAuthorized: false,
      playerName: 'Локальный профиль',
      playerPhoto: '',
      uniqueId: '',
      cloudSyncState: 'local'
    });
    return false;
  }

  try {
    if (requestProfileScopes) {
      try {
        player = await ysdk.getPlayer({ scopes: true });
      } catch {
        // Игрок мог войти в Яндекс ID, но отклонить передачу имени/аватара — облачные сейвы всё равно работают
        player = await ysdk.getPlayer({ scopes: false });
      }
    } else {
      player = await ysdk.getPlayer({ scopes: false });
    }

    const profile = extractPlayerProfile(player);
    setAuthRuntimeState({
      sdkAvailable: true,
      ...profile,
      cloudSyncState: profile.isAuthorized ? 'synced' : 'local'
    });
    return profile.isAuthorized;
  } catch {
    player = null;
    setAuthRuntimeState({
      sdkAvailable: true,
      isAuthorized: false,
      playerName: 'Гость (не авторизован)',
      playerPhoto: '',
      uniqueId: '',
      cloudSyncState: 'local'
    });
    return false;
  }
}

export function registerOnAuthSuccess(callback) {
  authSuccessCallback = callback;
}

export function isSdkAvailable() {
  return Boolean(ysdk);
}

export function isYandexAuthorized() {
  return Boolean(ysdk && player && checkPlayerAuthorized(player));
}

export function getServerTimestamp() {
  if (ysdk && typeof ysdk.serverTime === 'function') {
    const ts = Number(ysdk.serverTime());
    if (Number.isFinite(ts) && ts > 0) {
      return ts;
    }
  }
  return Date.now();
}

export function syncGameplayApi() {
  if (!ysdk || !loadingReadySent) return;
  const gameplayApi = ysdk.features?.GameplayAPI;
  if (!gameplayApi) return;

  const shouldRun = !getState().runtime.isPaused;
  try {
    if (shouldRun && !gameplayRunning) {
      gameplayApi.start?.();
      gameplayRunning = true;
    } else if (!shouldRun && gameplayRunning) {
      gameplayApi.stop?.();
      gameplayRunning = false;
    }
  } catch {
    // Безопасное игнорирование ошибок окружения
  }
}

export function notifyLoadingReady() {
  if (loadingReadySent) return;
  loadingReadySent = true;

  if (ysdk) {
    try {
      ysdk.features?.LoadingAPI?.ready?.();
    } catch {
      // Без падения в нестандартном окружении
    }
  }
  syncGameplayApi();
}

export async function initYandexSdk() {
  subscribe('pause_changed', () => {
    syncGameplayApi();
  });

  if (typeof window === 'undefined' || !window.YaGames || typeof window.YaGames.init !== 'function') {
    setAuthRuntimeState({
      sdkAvailable: false,
      isAuthorized: false,
      playerName: 'Локальный режим',
      playerPhoto: '',
      uniqueId: '',
      cloudSyncState: 'local'
    });
    return false;
  }

  try {
    ysdk = await window.YaGames.init();

    // Безопасное хранилище Яндекс Игр (работает даже при блокировке cookies / Safari ITP)
    if (typeof ysdk.getStorage === 'function') {
      try {
        safeStorage = await ysdk.getStorage();
      } catch {
        safeStorage = null;
      }
    }

    // Системные события паузы/возобновления от платформы Яндекс Игры (модерация проверяет звук и симуляцию)
    if (typeof ysdk.on === 'function') {
      ysdk.on('game_api_pause', () => {
        setPauseReason('sdkPause', true);
        syncAudioMuteState();
        syncGameplayApi();
      });

      ysdk.on('game_api_resume', () => {
        setPauseReason('sdkPause', false);
        syncAudioMuteState();
        syncGameplayApi();
      });

      const eventsEnum = ysdk.EVENTS || {};
      if (eventsEnum.ACCOUNT_SELECTION_DIALOG_OPENED) {
        ysdk.on(eventsEnum.ACCOUNT_SELECTION_DIALOG_OPENED, () => {
          setPauseReason('authDialog', true);
          syncAudioMuteState();
        });
      }
      if (eventsEnum.ACCOUNT_SELECTION_DIALOG_CLOSED) {
        ysdk.on(eventsEnum.ACCOUNT_SELECTION_DIALOG_CLOSED, async () => {
          const wasAuth = isYandexAuthorized();
          const nowAuth = await refreshPlayerInstance({ requestProfileScopes: false });
          setPauseReason('authDialog', false);
          syncAudioMuteState();
          if (!wasAuth && nowAuth && typeof authSuccessCallback === 'function') {
            await authSuccessCallback();
          }
        });
      }
    }

    // Тихая проверка авторизации без вызова окна входа на старте (требование модерации Яндекс Игр)
    await refreshPlayerInstance({ requestProfileScopes: false });

    // Фиксируем стартовый таймер interstitial, чтобы реклама не выскакивала в первые секунды игры
    setLastInterstitialTimestamp(Date.now());
    return true;
  } catch {
    ysdk = null;
    setAuthRuntimeState({
      sdkAvailable: false,
      isAuthorized: false,
      playerName: 'Локальный режим',
      playerPhoto: '',
      uniqueId: '',
      cloudSyncState: 'local'
    });
    return false;
  }
}

// Вызывается СТРОГО по осознанному клику игрока на кнопку «Войти через Яндекс ID»
export async function openYandexAuthDialog() {
  if (!ysdk || !ysdk.auth || typeof ysdk.auth.openAuthDialog !== 'function') {
    return {
      ok: false,
      reason: 'Авторизация Яндекс ID доступна при запуске на платформе Яндекс Игры.'
    };
  }

  if (isYandexAuthorized()) {
    return { ok: true, alreadyAuthorized: true };
  }

  setPauseReason('authDialog', true);
  syncAudioMuteState();
  syncGameplayApi();

  try {
    await ysdk.auth.openAuthDialog();
    const authorized = await refreshPlayerInstance({ requestProfileScopes: true });

    if (authorized && typeof authSuccessCallback === 'function') {
      await authSuccessCallback();
    }

    return {
      ok: authorized,
      reason: authorized ? '' : 'Вход в Яндекс ID не был завершён.'
    };
  } catch {
    return {
      ok: false,
      reason: 'Окно входа в Яндекс ID было закрыто пользователем.'
    };
  } finally {
    setPauseReason('authDialog', false);
    syncAudioMuteState();
    syncGameplayApi();
  }
}

// --- Локальное безопасное хранилище (safeStorage + fallback localStorage) ---

export function readLocalRaw(key) {
  if (safeStorage && typeof safeStorage.getItem === 'function') {
    try {
      const val = safeStorage.getItem(key);
      if (val) return val;
    } catch {
      // Переходим к localStorage
    }
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocalRaw(key, valueStr) {
  let ok = false;
  if (safeStorage && typeof safeStorage.setItem === 'function') {
    try {
      safeStorage.setItem(key, valueStr);
      ok = true;
    } catch {
      // Переходим к localStorage
    }
  }
  try {
    window.localStorage.setItem(key, valueStr);
    ok = true;
  } catch {
    // В приватном режиме iframe полагаемся на safeStorage и облако
  }
  return ok;
}

// --- Облачные сохранения Яндекс ID (player.getData / player.setData) ---

export async function fetchCloudSaveObject() {
  if (!isYandexAuthorized() || !player || typeof player.getData !== 'function') {
    return null;
  }
  try {
    const data = await player.getData(['taxiParkSave']);
    if (data && data.taxiParkSave && typeof data.taxiParkSave === 'object') {
      return data.taxiParkSave;
    }
    return null;
  } catch {
    return null;
  }
}

export async function pushCloudSaveObject(saveObj, flush = true) {
  if (!isYandexAuthorized() || !player || typeof player.setData !== 'function') {
    return false;
  }
  setAuthRuntimeState({ cloudSyncState: 'syncing' });
  try {
    await player.setData({ taxiParkSave: saveObj }, Boolean(flush));
    setAuthRuntimeState({
      cloudSyncState: 'synced',
      lastSavedAt: Date.now()
    });
    return true;
  } catch {
    setAuthRuntimeState({ cloudSyncState: 'error' });
    return false;
  }
}

// --- Реклама: Rewarded Video и Interstitial (не чаще раза в 3 минуты) ---

export function showRewardedVideoAd() {
  if (!ysdk || !ysdk.adv || typeof ysdk.adv.showRewardedVideo !== 'function') {
    return Promise.resolve({
      rewarded: false,
      reason: 'Видеореклама доступна при запуске на платформе Яндекс Игры.'
    });
  }

  return new Promise((resolve) => {
    let isRewarded = false;
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      setPauseReason('ad', false);
      syncAudioMuteState();
      syncGameplayApi();
      resolve(result);
    };

    try {
      ysdk.adv.showRewardedVideo({
        callbacks: {
          onOpen: () => {
            setPauseReason('ad', true);
            syncAudioMuteState();
            syncGameplayApi();
          },
          onRewarded: () => {
            isRewarded = true;
          },
          onClose: () => {
            finish({
              rewarded: isRewarded,
              reason: isRewarded ? '' : 'Просмотр видео был прерван до получения награды.'
            });
          },
          onError: () => {
            finish({
              rewarded: false,
              reason: 'Рекламный ролик сейчас недоступен. Попробуйте чуть позже.'
            });
          }
        }
      });
    } catch {
      finish({
        rewarded: false,
        reason: 'Не удалось вызвать рекламный блок.'
      });
    }
  });
}

export function tryShowInterstitialAd() {
  if (!ysdk || !ysdk.adv || typeof ysdk.adv.showFullscreenAdv !== 'function') {
    return Promise.resolve(false);
  }

  const state = getState();
  // Не прерываем первые шаги туториала
  if (!state.tutorial.completed && state.tutorial.stepIndex < 4) {
    return Promise.resolve(false);
  }

  const now = Date.now();
  const elapsed = now - (state.runtime.lastInterstitialTimestamp || 0);
  if (elapsed < CONFIG.SIMULATION.INTERSTITIAL_COOLDOWN_MS) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (wasShown) => {
      if (settled) return;
      settled = true;
      setPauseReason('ad', false);
      syncAudioMuteState();
      syncGameplayApi();
      resolve(wasShown);
    };

    try {
      ysdk.adv.showFullscreenAdv({
        callbacks: {
          onOpen: () => {
            setLastInterstitialTimestamp(Date.now());
            setPauseReason('ad', true);
            syncAudioMuteState();
            syncGameplayApi();
          },
          onClose: (wasShown) => {
            if (wasShown) {
              setLastInterstitialTimestamp(Date.now());
            }
            finish(Boolean(wasShown));
          },
          onError: () => {
            finish(false);
          }
        }
      });
    } catch {
      finish(false);
    }
  });
}

// --- Лидерборды SDK v2 (ysdk.leaderboards) ---

export async function submitParkValuationLeaderboard(valuationRubles, { force = false } = {}) {
  if (!isYandexAuthorized() || !ysdk?.leaderboards?.setScore) {
    return false;
  }

  const now = Date.now();
  if (!force && now - lastLeaderboardSubmitTs < 15000) {
    return false;
  }

  const cleanScore = Math.max(0, Math.floor(Number(valuationRubles) || 0));
  try {
    await ysdk.leaderboards.setScore(CONFIG.LEADERBOARD_NAME, cleanScore);
    lastLeaderboardSubmitTs = now;
    return true;
  } catch {
    return false;
  }
}

export async function fetchParkLeaderboardEntries() {
  if (!ysdk?.leaderboards?.getEntries) {
    return {
      available: false,
      entries: [],
      userRank: null
    };
  }

  try {
    const includeUser = isYandexAuthorized();
    const res = await ysdk.leaderboards.getEntries(CONFIG.LEADERBOARD_NAME, {
      quantityTop: 7,
      includeUser,
      quantityAround: includeUser ? 2 : 0
    });

    const entries = (res?.entries || []).map((item) => ({
      rank: item.rank,
      score: item.score,
      name: item.player?.publicName || 'Владелец парка',
      isCurrentUser: Boolean(
        includeUser &&
        getState().runtime.auth.uniqueId &&
        item.player?.uniqueID === getState().runtime.auth.uniqueId
      )
    }));

    return {
      available: true,
      entries,
      userRank: res?.userRank || null
    };
  } catch {
    return {
      available: false,
      entries: [],
      userRank: null
    };
  }
}

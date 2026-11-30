// js/sdk.js
// Полная интеграция Yandex Games SDK v2: Яндекс ID, облако, реклама, лидерборды, покупки за Яны (Payments) и автоопределение языка i18n

import { CONFIG } from './config.js';
import {
  getState,
  subscribe,
  setPauseReason,
  setLastInterstitialTimestamp,
  setAuthRuntimeState
} from './state.js';
import { L, normalizeLangCode, setLang } from './i18n.js';
import { syncAudioMuteState } from './audio.js';

let ysdk = null;
let player = null;
let payments = null;
let safeStorage = null;
let sdkDetectedLang = 'ru';
let loadingReadySent = false;
let gameplayRunning = false;
let lastLeaderboardSubmitTs = 0;
let authSuccessCallback = null;
let catalogPriceMap = {};

function checkPlayerAuthorized(playerInstance) {
  if (!playerInstance) return false;
  if (typeof playerInstance.isAuthorized === 'function') return Boolean(playerInstance.isAuthorized());
  if (typeof playerInstance.getMode === 'function') return playerInstance.getMode() !== 'lite';
  return false;
}

function extractPlayerProfile(playerInstance) {
  const authorized = checkPlayerAuthorized(playerInstance);
  if (!authorized || !playerInstance) {
    return {
      isAuthorized: false,
      playerName: L('Гость', 'Guest'),
      playerPhoto: '',
      uniqueId: ''
    };
  }

  let name = '';
  let photo = '';
  let uniqueId = '';
  try { name = playerInstance.getName?.() || ''; } catch { name = ''; }
  try { photo = playerInstance.getPhoto?.('small') || ''; } catch { photo = ''; }
  try { uniqueId = playerInstance.getUniqueID?.() || ''; } catch { uniqueId = ''; }

  return {
    isAuthorized: true,
    playerName: name.trim() || 'Yandex ID',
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
      playerName: L('Локальный режим', 'Local Mode'),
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
    return false;
  }
}

async function initPaymentsAndCatalog() {
  if (!ysdk || typeof ysdk.getPayments !== 'function') return;
  try {
    payments = await ysdk.getPayments({ signed: true });
    if (typeof payments.getCatalog === 'function') {
      const catalog = await payments.getCatalog();
      if (Array.isArray(catalog)) {
        for (const item of catalog) {
          if (item?.id && item?.price) {
            catalogPriceMap[item.id] = item.price;
          }
        }
      }
    }
  } catch {
    payments = null;
  }
}

export async function reconcilePendingYandexPurchases(onGrantCallback) {
  if (!payments || typeof payments.getPurchases !== 'function') return;
  try {
    const purchases = await payments.getPurchases();
    if (!Array.isArray(purchases)) return;
    for (const p of purchases) {
      const prodCfg = CONFIG.IAP_PRODUCTS.find((x) => x.id === p.productID);
      if (!prodCfg) continue;
      if (prodCfg.consumable) {
        onGrantCallback?.(p.productID, { grantCashAndConsumables: true });
        await payments.consumePurchase?.(p.purchaseToken);
      } else {
        onGrantCallback?.(p.productID, { grantCashAndConsumables: false });
      }
    }
  } catch {
    // Игнорируем сбои в офлайн/песочнице
  }
}

export function getProductPriceLabel(productId, fallbackYan) {
  return catalogPriceMap[productId] || `${fallbackYan} ${L('Ян', 'Yan')}`;
}

export async function purchaseYandexProduct(productId, consumable = false) {
  if (!payments || typeof payments.purchase !== 'function') {
    return {
      ok: false,
      reason: L(
        'Оплата Янами доступна при запуске на платформе Яндекс Игры',
        'Yan purchases are available when running on Yandex Games'
      )
    };
  }

  setPauseReason('ad', true);
  syncAudioMuteState();
  syncGameplayApi();

  try {
    const purchase = await payments.purchase({ id: productId });
    if (consumable && purchase?.purchaseToken && typeof payments.consumePurchase === 'function') {
      await payments.consumePurchase(purchase.purchaseToken);
    }
    return { ok: true, purchase };
  } catch {
    return {
      ok: false,
      reason: L('Покупка была отменена пользователем', 'Purchase cancelled')
    };
  } finally {
    setPauseReason('ad', false);
    syncAudioMuteState();
    syncGameplayApi();
  }
}

export function getSdkDetectedLang() {
  return sdkDetectedLang;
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
    if (Number.isFinite(ts) && ts > 0) return ts;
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
    // Безопасно в песочнице
  }
}

export function notifyLoadingReady() {
  if (loadingReadySent) return;
  loadingReadySent = true;
  if (ysdk) {
    try { ysdk.features?.LoadingAPI?.ready?.(); } catch {}
  }
  syncGameplayApi();
}

export async function initYandexSdk() {
  subscribe('pause_changed', syncGameplayApi);

  if (typeof window === 'undefined' || !window.YaGames || typeof window.YaGames.init !== 'function') {
    const browserLang = typeof navigator !== 'undefined' ? navigator.language : 'ru';
    sdkDetectedLang = normalizeLangCode(browserLang);
    setLang(sdkDetectedLang);
    setAuthRuntimeState({
      sdkAvailable: false,
      isAuthorized: false,
      playerName: L('Локальный режим', 'Local Mode'),
      playerPhoto: '',
      uniqueId: '',
      cloudSyncState: 'local'
    });
    return false;
  }

  try {
    ysdk = await window.YaGames.init();

    const envLang = ysdk.environment?.i18n?.lang;
    if (envLang) {
      sdkDetectedLang = normalizeLangCode(envLang);
      setLang(sdkDetectedLang);
    }

    if (typeof ysdk.getStorage === 'function') {
      try { safeStorage = await ysdk.getStorage(); } catch { safeStorage = null; }
    }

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

    await refreshPlayerInstance({ requestProfileScopes: false });
    await initPaymentsAndCatalog();
    setLastInterstitialTimestamp(Date.now());
    return true;
  } catch {
    ysdk = null;
    return false;
  }
}

export async function openYandexAuthDialog() {
  if (!ysdk?.auth?.openAuthDialog) {
    return {
      ok: false,
      reason: L('Вход в Яндекс ID доступен на платформе Яндекс Игры', 'Yandex ID login is available on Yandex Games')
    };
  }
  if (isYandexAuthorized()) return { ok: true, alreadyAuthorized: true };

  setPauseReason('authDialog', true);
  syncAudioMuteState();
  syncGameplayApi();

  try {
    await ysdk.auth.openAuthDialog();
    const authorized = await refreshPlayerInstance({ requestProfileScopes: true });
    await initPaymentsAndCatalog();
    if (authorized && typeof authSuccessCallback === 'function') {
      await authSuccessCallback();
    }
    return { ok: authorized, reason: authorized ? '' : L('Вход отменён', 'Sign-in cancelled') };
  } catch {
    return { ok: false, reason: L('Окно входа закрыто', 'Sign-in dialog closed') };
  } finally {
    setPauseReason('authDialog', false);
    syncAudioMuteState();
    syncGameplayApi();
  }
}

export function readLocalRaw(key) {
  if (safeStorage?.getItem) {
    try {
      const val = safeStorage.getItem(key);
      if (val) return val;
    } catch {}
  }
  try { return window.localStorage.getItem(key); } catch { return null; }
}

export function writeLocalRaw(key, valueStr) {
  let ok = false;
  if (safeStorage?.setItem) {
    try { safeStorage.setItem(key, valueStr); ok = true; } catch {}
  }
  try { window.localStorage.setItem(key, valueStr); ok = true; } catch {}
  return ok;
}

export async function fetchCloudSaveObject() {
  if (!isYandexAuthorized() || !player?.getData) return null;
  try {
    const data = await player.getData(['taxiParkSaveV2', 'taxiParkSave']);
    return data?.taxiParkSaveV2 || data?.taxiParkSave || null;
  } catch {
    return null;
  }
}

export async function pushCloudSaveObject(saveObj, flush = true) {
  if (!isYandexAuthorized() || !player?.setData) return false;
  setAuthRuntimeState({ cloudSyncState: 'syncing' });
  try {
    await player.setData({ taxiParkSaveV2: saveObj }, Boolean(flush));
    setAuthRuntimeState({ cloudSyncState: 'synced', lastSavedAt: Date.now() });
    return true;
  } catch {
    setAuthRuntimeState({ cloudSyncState: 'error' });
    return false;
  }
}

export function showRewardedVideoAd() {
  if (!ysdk) {
    // shortcut: локальный тест вне Яндекс Игр (без window.YaGames) имитирует короткую паузу рекламы; на платформе работает только реальный SDK
    setPauseReason('ad', true);
    syncAudioMuteState();
    return new Promise((resolve) => {
      setTimeout(() => {
        setPauseReason('ad', false);
        syncAudioMuteState();
        resolve({ rewarded: true, simulatedLocal: true, reason: '' });
      }, 450);
    });
  }

  if (!ysdk.adv?.showRewardedVideo) {
    return Promise.resolve({
      rewarded: false,
      reason: L('Видеореклама временно недоступна', 'Rewarded video temporarily unavailable')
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
          onRewarded: () => { isRewarded = true; },
          onClose: () => {
            finish({
              rewarded: isRewarded,
              reason: isRewarded ? '' : L('Досмотрите ролик до конца для награды', 'Watch until the end for reward')
            });
          },
          onError: () => {
            finish({ rewarded: false, reason: L('Ролик временно недоступен', 'Ad temporarily unavailable') });
          }
        }
      });
    } catch {
      finish({ rewarded: false, reason: L('Ошибка показа рекламы', 'Ad error') });
    }
  });
}

export function tryShowInterstitialAd() {
  const state = getState();
  if (state.purchases?.noAds) return Promise.resolve(false);
  if (!ysdk?.adv?.showFullscreenAdv) return Promise.resolve(false);
  if (state.lifetimeStats.totalTripsCompleted < 2) return Promise.resolve(false);

  const now = Date.now();
  if (now - (state.runtime.lastInterstitialTimestamp || 0) < CONFIG.SIMULATION.INTERSTITIAL_COOLDOWN_MS) {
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
            if (wasShown) setLastInterstitialTimestamp(Date.now());
            finish(Boolean(wasShown));
          },
          onError: () => finish(false)
        }
      });
    } catch {
      finish(false);
    }
  });
}

export async function submitParkValuationLeaderboard(valuationRubles, { force = false } = {}) {
  if (!isYandexAuthorized() || !ysdk?.leaderboards?.setScore) return false;
  const now = Date.now();
  if (!force && now - lastLeaderboardSubmitTs < 15000) return false;

  try {
    await ysdk.leaderboards.setScore(CONFIG.LEADERBOARD_NAME, Math.max(0, Math.floor(Number(valuationRubles) || 0)));
    lastLeaderboardSubmitTs = now;
    return true;
  } catch {
    return false;
  }
}

export async function fetchParkLeaderboardEntries() {
  if (!ysdk?.leaderboards?.getEntries) {
    return { available: false, entries: [], userRank: null };
  }
  try {
    const includeUser = isYandexAuthorized();
    const res = await ysdk.leaderboards.getEntries(CONFIG.LEADERBOARD_NAME, {
      quantityTop: 8,
      includeUser,
      quantityAround: includeUser ? 2 : 0
    });

    const entries = (res?.entries || []).map((item) => ({
      rank: item.rank,
      score: item.score,
      name: item.player?.publicName || L('Владелец парка', 'Fleet Owner'),
      isCurrentUser: Boolean(
        includeUser && getState().runtime.auth.uniqueId && item.player?.uniqueID === getState().runtime.auth.uniqueId
      )
    }));
    return { available: true, entries, userRank: res?.userRank || null };
  } catch {
    return { available: false, entries: [], userRank: null };
  }
}

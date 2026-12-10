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
let catalogMap = Object.create(null);
let catalogLoaded = false;

function withTimeout(promise, ms, fallback = null) {
  let timerId = null;
  return Promise.race([
    Promise.resolve(promise).catch(() => fallback),
    new Promise((resolve) => {
      timerId = setTimeout(() => resolve(fallback), ms);
    })
  ]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

function applyLocalModeAuthState(sdkAvailable = false) {
  setAuthRuntimeState({
    sdkAvailable,
    isAuthorized: false,
    playerName: L('Локальный режим', 'Local Mode'),
    playerPhoto: '',
    uniqueId: '',
    cloudSyncState: 'local'
  });
}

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
    applyLocalModeAuthState(Boolean(ysdk));
    return false;
  }

  try {
    if (requestProfileScopes) {
      player = await withTimeout(ysdk.getPlayer({ scopes: true }), 2500, null);
      if (!player) {
        player = await withTimeout(ysdk.getPlayer({ scopes: false }), 2500, null);
      }
    } else {
      player = await withTimeout(ysdk.getPlayer({ scopes: false }), 2500, null);
    }

    if (!player) {
      applyLocalModeAuthState(true);
      return false;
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
    applyLocalModeAuthState(true);
    return false;
  }
}

async function initPaymentsAndCatalog() {
  if (!ysdk || typeof ysdk.getPayments !== 'function') return;
  try {
    payments = await withTimeout(ysdk.getPayments({ signed: false }), 2500, null);
    catalogMap = Object.create(null);
    catalogLoaded = false;
    if (payments && typeof payments.getCatalog === 'function') {
      const catalog = await withTimeout(payments.getCatalog(), 2500, null);
      if (Array.isArray(catalog)) {
        for (const item of catalog) {
          if (!item?.id) continue;
          let currencyIcon = '';
          try {
            currencyIcon = item.getPriceCurrencyImage?.('small') || item.getPriceCurrencyImage?.('svg') || '';
          } catch {}
          catalogMap[item.id] = {
            id: item.id,
            price: item.price || '',
            priceValue: item.priceValue ?? '',
            priceCurrencyCode: item.priceCurrencyCode || '',
            currencyIcon,
            title: item.title || '',
            description: item.description || ''
          };
        }
        catalogLoaded = Object.keys(catalogMap).length > 0;
      }
    }
  } catch {
    payments = null;
    catalogMap = Object.create(null);
    catalogLoaded = false;
  }
}

export function isPaymentsCatalogAvailable() {
  return Boolean(payments && catalogLoaded);
}

export function getCatalogProductInfo(productId) {
  return catalogMap[productId] || null;
}

export async function consumeYandexPurchase(purchaseToken) {
  if (!payments || !purchaseToken || typeof payments.consumePurchase !== 'function') return false;
  try {
    await payments.consumePurchase(purchaseToken);
    return true;
  } catch {
    return false;
  }
}

export async function reconcilePendingYandexPurchases(onGrantCallback) {
  if (!payments || typeof payments.getPurchases !== 'function') return;
  try {
    const purchases = await withTimeout(payments.getPurchases(), 2500, null);
    if (!Array.isArray(purchases)) return;
    for (const p of purchases) {
      const prodCfg = CONFIG.IAP_PRODUCTS.find((x) => x.id === p.productID);
      if (!prodCfg) continue;
      if (prodCfg.consumable) {
        await Promise.resolve(onGrantCallback?.(p.productID, { grantCashAndConsumables: true }));
        await consumeYandexPurchase(p.purchaseToken);
      } else {
        await Promise.resolve(onGrantCallback?.(p.productID, { grantCashAndConsumables: false }));
      }
    }
  } catch {
    // Игнорируем сбои в офлайн/песочнице
  }
}

export function getProductPriceLabel(productId) {
  return catalogMap[productId]?.price || '';
}

export async function purchaseYandexProduct(productId, consumable = false, { autoConsume = false } = {}) {
  if (!payments || typeof payments.purchase !== 'function') {
    return {
      ok: false,
      reason: L(
        'Внутриигровые покупки доступны на платформе Яндекс Игры',
        'In-app purchases are available on Yandex Games'
      )
    };
  }

  setPauseReason('ad', true);
  syncAudioMuteState();
  syncGameplayApi();

  try {
    const purchase = await payments.purchase({ id: productId });
    const purchaseToken = purchase?.purchaseToken || '';
    if (autoConsume && consumable && purchaseToken) {
      await consumeYandexPurchase(purchaseToken);
    }
    return { ok: true, purchase, purchaseToken };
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

export function getDeviceProfile() {
  const sdkDev = ysdk?.deviceInfo;
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const h = typeof window !== 'undefined' ? window.innerHeight : 720;
  const coarse = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
  const uaTv = /SmartTV|SMART-TV|Tizen|Web0S|WebOS|HbbTV|AppleTV|Android TV|BRAVIA|AFTB|AFTT|CrKey/i.test(ua);

  let type = 'desktop';
  if (typeof sdkDev?.isTV === 'function' && sdkDev.isTV()) type = 'tv';
  else if (typeof sdkDev?.isTablet === 'function' && sdkDev.isTablet()) type = 'tablet';
  else if (typeof sdkDev?.isMobile === 'function' && sdkDev.isMobile()) type = 'mobile';
  else if (typeof sdkDev?.type === 'string' && ['tv', 'tablet', 'mobile', 'desktop'].includes(sdkDev.type)) {
    type = sdkDev.type;
  } else if (uaTv) {
    type = 'tv';
  } else if (w <= 860 || (h <= 520 && w <= 960 && coarse)) {
    type = 'mobile';
  } else if (w <= 1180 && (coarse || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1))) {
    type = 'tablet';
  }

  return {
    type,
    isTV: type === 'tv',
    isMobile: type === 'mobile',
    isTablet: type === 'tablet',
    isDesktop: type === 'desktop',
    isTouch: coarse || type === 'mobile' || type === 'tablet'
  };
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
    applyLocalModeAuthState(false);
    return false;
  }

  try {
    ysdk = await withTimeout(window.YaGames.init(), 4000, null);
    if (!ysdk) {
      const browserLang = typeof navigator !== 'undefined' ? navigator.language : 'ru';
      sdkDetectedLang = normalizeLangCode(browserLang);
      setLang(sdkDetectedLang);
      applyLocalModeAuthState(false);
      return false;
    }

    const envLang = ysdk.environment?.i18n?.lang;
    if (envLang) {
      sdkDetectedLang = normalizeLangCode(envLang);
      setLang(sdkDetectedLang);
    }

    if (typeof ysdk.getStorage === 'function') {
      safeStorage = await withTimeout(ysdk.getStorage(), 2000, null);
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
    applyLocalModeAuthState(false);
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
    const data = await withTimeout(player.getData(['taxiParkSaveV2', 'taxiParkSave']), 3000, null);
    return data?.taxiParkSaveV2 || data?.taxiParkSave || null;
  } catch {
    return null;
  }
}

export async function pushCloudSaveObject(saveObj, flush = true) {
  if (!isYandexAuthorized() || !player?.setData) return false;
  setAuthRuntimeState({ cloudSyncState: 'syncing' });
  try {
    const ok = await withTimeout(
      Promise.resolve(player.setData({ taxiParkSaveV2: saveObj }, Boolean(flush))).then(() => true),
      3000,
      false
    );
    setAuthRuntimeState({
      cloudSyncState: ok ? 'synced' : 'error',
      ...(ok ? { lastSavedAt: Date.now() } : {})
    });
    return ok;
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
  const rt = state.runtime || {};
  if (state.purchases?.noAds) return Promise.resolve(false);
  if (!ysdk?.adv?.showFullscreenAdv) return Promise.resolve(false);
  if (state.lifetimeStats.totalTripsCompleted < 2) return Promise.resolve(false);
  if (
    rt.mainMenuOpen ||
    rt.activeMiniGame ||
    rt.namingModalMode ||
    rt.tutorialOpen ||
    rt.daySummaryReport ||
    rt.pendingWaybillId ||
    rt.pendingZeroMoneyOffer
  ) {
    return Promise.resolve(false);
  }

  const now = Date.now();
  if (now - (rt.lastInterstitialTimestamp || 0) < CONFIG.SIMULATION.INTERSTITIAL_COOLDOWN_MS) {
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

async function isSdkMethodAvailable(methodName) {
  if (!ysdk || typeof ysdk.isAvailableMethod !== 'function') return true;
  try {
    return Boolean(await withTimeout(ysdk.isAvailableMethod(methodName), 1000, true));
  } catch {
    return true;
  }
}

export async function submitParkValuationLeaderboard(valuationRubles, { force = false } = {}) {
  if (!isYandexAuthorized() || !ysdk?.leaderboards?.setScore) return false;
  const now = Date.now();
  if (!force && now - lastLeaderboardSubmitTs < 15000) return false;
  if (!(await isSdkMethodAvailable('leaderboards.setScore'))) return false;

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
    return { available: false, reason: 'no_sdk', entries: [], userRank: null };
  }
  if (!(await isSdkMethodAvailable('leaderboards.getEntries'))) {
    return { available: false, reason: 'unavailable', entries: [], userRank: null };
  }
  try {
    const includeUser = isYandexAuthorized();
    const opts = includeUser
      ? { quantityTop: 10, includeUser: true, quantityAround: 2 }
      : { quantityTop: 10, includeUser: false };
    const res = await ysdk.leaderboards.getEntries(CONFIG.LEADERBOARD_NAME, opts);

    const myUid = getState().runtime.auth.uniqueId || '';
    const entries = (res?.entries || []).map((item) => {
      const uid = item.player?.uniqueID || '';
      const isCurrentUser = Boolean(includeUser && myUid && uid === myUid);
      const rawName = String(item.player?.publicName || '').trim();
      const name = rawName || (isCurrentUser ? (getState().runtime.auth.playerName || L('Вы', 'You')) : L('Игрок', 'Player'));
      let avatar = '';
      try { avatar = item.player?.getAvatarSrc?.('small') || ''; } catch { avatar = ''; }
      return {
        rank: item.rank,
        score: item.score,
        name,
        avatar,
        isCurrentUser
      };
    });
    return { available: true, reason: 'ok', entries, userRank: res?.userRank || null };
  } catch {
    return { available: false, reason: 'error', entries: [], userRank: null };
  }
}

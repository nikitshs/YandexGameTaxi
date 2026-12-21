// js/sdk.js
// Полная интеграция Yandex Games SDK v2: Яндекс ID, облако, реклама, лидерборды, покупки за Яны (Payments) и автоопределение языка i18n

import { CONFIG } from './config.js';
import {
  getState,
  subscribe,
  emitEvent,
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
let paymentsInitPromise = null;
let paymentsLoading = false;
let lastPaymentsAttemptTs = 0;
let lastPendingGrantCallback = null;
let paymentsDiagnostics = {
  status: 'idle',
  error: '',
  catalogIds: [],
  matchedIds: [],
  isAuthorized: false,
  updatedAt: 0
};
let adInFlight = false;
let startupAdAttempted = false;
let startupAdWasShown = false;
let stickyBannerVisible = false;
let sdkListenersBound = false;
let authChangeCallback = null;

const AD_PRE_START_TIMEOUT_MS = 15000;
const LEADERBOARD_INT32_MAX = 2147483647;

export function getPlatformDriver() {
  return ysdk ? 'yandex' : 'local';
}

export function isAuthSupported() {
  return Boolean(ysdk && typeof ysdk.getPlayer === 'function');
}

export function isRewardedAdSupported() {
  return !ysdk || Boolean(ysdk?.adv?.showRewardedVideo);
}

export function isExternalLinksAllowed() {
  return false;
}

export function getLeaderboardMode() {
  return ysdk ? 'in_game' : 'league';
}

export function openNativeLeaderboardPopup() {
  return Promise.resolve(false);
}

export function setGameLoadingProgress() {}

export function notifyLoadingStart() {}

export function registerOnAuthChange(cb) {
  authChangeCallback = typeof cb === 'function' ? cb : null;
}

export function buildTaxiLeagueLeaderboard(valuation = 0) {
  const st = getState();
  const bestScore = Math.max(0, Math.floor(Number(valuation) || 0), Math.floor(Number(st.personalBestValuation) || 0));
  return {
    entries: [{
      rank: 1,
      score: bestScore,
      name: st.runtime?.auth?.playerName || L('Вы', 'You'),
      avatar: st.runtime?.auth?.playerPhoto || '',
      isCurrentUser: true
    }],
    userRank: 1
  };
}

export async function initPlatformSdk() {
  return initYandexSdk();
}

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

function updatePaymentsDiagnostics(status, error = '', extra = {}) {
  paymentsDiagnostics = {
    status,
    error: error ? String(error) : '',
    catalogIds: Array.isArray(extra.catalogIds) ? extra.catalogIds : [],
    matchedIds: Array.isArray(extra.matchedIds) ? extra.matchedIds : [],
    isAuthorized: isYandexAuthorized(),
    updatedAt: Date.now()
  };
}

async function runPaymentsInitOnce() {
  const finalize = (ok) => {
    paymentsLoading = false;
    paymentsInitPromise = null;
    emitEvent('payments_changed', {
      available: isPaymentsCatalogAvailable(),
      loading: false,
      diagnostics: paymentsDiagnostics
    });
    return ok;
  };

  if (!ysdk || (typeof ysdk.getPayments !== 'function' && !ysdk.payments)) {
    payments = null;
    catalogMap = Object.create(null);
    catalogLoaded = false;
    updatePaymentsDiagnostics('no_sdk');
    return finalize(false);
  }

  let lastErr = '';
  try {
    let nextPayments = null;
    if (typeof ysdk.getPayments === 'function') {
      nextPayments = await withTimeout(
        Promise.resolve().then(() => ysdk.getPayments({ signed: false })).catch((err) => {
          lastErr = err?.message || err?.code || String(err || '');
          return null;
        }),
        12000,
        null
      );
      if (!nextPayments) {
        nextPayments = await withTimeout(
          Promise.resolve().then(() => ysdk.getPayments()).catch((err) => {
            if (!lastErr) lastErr = err?.message || err?.code || String(err || '');
            return null;
          }),
          12000,
          null
        );
      }
    }
    if (!nextPayments && ysdk.payments) {
      nextPayments = ysdk.payments;
    }

    payments = nextPayments;
    catalogMap = Object.create(null);
    catalogLoaded = false;

    if (!payments || typeof payments.getCatalog !== 'function') {
      updatePaymentsDiagnostics('payments_unavailable', lastErr || 'getPayments returned null');
      console.warn('[TaxiSim IAP]', paymentsDiagnostics.status, paymentsDiagnostics.error, {
        isAuthorized: paymentsDiagnostics.isAuthorized
      });
      return finalize(false);
    }

    const catalog = await withTimeout(
      Promise.resolve().then(() => payments.getCatalog()).catch((err) => {
        lastErr = err?.message || err?.code || String(err || '');
        return null;
      }),
      12000,
      null
    );

    const rawList = Array.isArray(catalog)
      ? catalog
      : (Array.isArray(catalog?.products) ? catalog.products : null);

    const catalogIds = [];
    if (rawList) {
      for (const item of rawList) {
        const cleanId = item?.id ? String(item.id).trim() : '';
        if (!cleanId) continue;
        catalogIds.push(cleanId);
        let currencyIcon = '';
        try {
          currencyIcon = item.getPriceCurrencyImage?.('small') || item.getPriceCurrencyImage?.('svg') || '';
        } catch {}
        catalogMap[cleanId] = {
          id: cleanId,
          price: item.price || '',
          priceValue: item.priceValue ?? '',
          priceCurrencyCode: item.priceCurrencyCode || '',
          currencyIcon,
          imageURI: item.imageURI || '',
          title: item.title || '',
          description: item.description || ''
        };
      }
    }

    const matchedIds = CONFIG.IAP_PRODUCTS.filter((p) => Boolean(catalogMap[p.id])).map((p) => p.id);
    catalogLoaded = matchedIds.length > 0;

    if (catalogLoaded) {
      updatePaymentsDiagnostics('ready', '', { catalogIds, matchedIds });
    } else if (rawList === null) {
      updatePaymentsDiagnostics('error', lastErr || 'getCatalog failed or timed out', { catalogIds, matchedIds });
    } else if (catalogIds.length === 0) {
      updatePaymentsDiagnostics('empty_catalog', lastErr, { catalogIds, matchedIds });
    } else {
      updatePaymentsDiagnostics('id_mismatch', 'Catalog IDs do not match CONFIG.IAP_PRODUCTS', { catalogIds, matchedIds });
    }

    if (!catalogLoaded) {
      console.warn('[TaxiSim IAP]', paymentsDiagnostics.status, paymentsDiagnostics.error || '', {
        catalogIds,
        isAuthorized: paymentsDiagnostics.isAuthorized
      });
    }

    const ok = finalize(catalogLoaded);
    if (lastPendingGrantCallback) {
      reconcilePendingYandexPurchases(lastPendingGrantCallback).catch(() => {});
    }
    return ok;
  } catch (err) {
    payments = null;
    catalogMap = Object.create(null);
    catalogLoaded = false;
    updatePaymentsDiagnostics('error', err?.message || err?.code || String(err || 'unknown error'));
    console.warn('[TaxiSim IAP]', paymentsDiagnostics.status, paymentsDiagnostics.error, {
      isAuthorized: paymentsDiagnostics.isAuthorized
    });
    return finalize(false);
  }
}

export function ensurePaymentsCatalogLoaded({ force = false } = {}) {
  if (!ysdk || (typeof ysdk.getPayments !== 'function' && !ysdk.payments)) return Promise.resolve(false);
  if (!force && payments && catalogLoaded) return Promise.resolve(true);
  if (paymentsInitPromise) return paymentsInitPromise;
  if (!force && lastPaymentsAttemptTs > 0 && Date.now() - lastPaymentsAttemptTs < 4000) {
    return Promise.resolve(false);
  }

  paymentsLoading = true;
  lastPaymentsAttemptTs = Date.now();
  emitEvent('payments_changed', {
    available: isPaymentsCatalogAvailable(),
    loading: true,
    diagnostics: paymentsDiagnostics
  });

  paymentsInitPromise = runPaymentsInitOnce().finally(() => {
    paymentsInitPromise = null;
    paymentsLoading = false;
  });
  return paymentsInitPromise;
}

export function isPaymentsCatalogLoading() {
  return Boolean(paymentsLoading);
}

export function getPaymentsDiagnostics() {
  return { ...paymentsDiagnostics };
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
  if (typeof onGrantCallback === 'function') lastPendingGrantCallback = onGrantCallback;
  if (!payments || typeof payments.getPurchases !== 'function') return;
  try {
    const purchases = await withTimeout(payments.getPurchases(), 2500, null);
    if (!Array.isArray(purchases)) return;
    for (const p of purchases) {
      const prodCfg = CONFIG.IAP_PRODUCTS.find((x) => x.id === p.productID);
      if (!prodCfg) continue;
      if (prodCfg.consumable) {
        await Promise.resolve(onGrantCallback?.(p.productID, { grantCashAndConsumables: true, recovered: true }));
        await consumeYandexPurchase(p.purchaseToken);
      } else {
        await Promise.resolve(onGrantCallback?.(p.productID, { grantCashAndConsumables: false, recovered: true }));
      }
    }
  } catch {
    // Игнорируем сбои в офлайн/песочнице
  }
}

export function getProductPriceLabel(productId) {
  return getCatalogProductInfo(productId)?.price || '';
}

function classifyPurchaseError(err) {
  const raw = `${err?.code || ''} ${err?.name || ''} ${err?.message || ''}`.toLowerCase();
  if (
    raw.includes('cancel') ||
    raw.includes('abort') ||
    raw.includes('closed') ||
    raw.includes('dismiss') ||
    raw.includes('user_cancel')
  ) {
    return {
      cancelled: true,
      errorType: 'cancelled',
      reason: L('Покупка отменена.', 'Purchase was cancelled.')
    };
  }
  if (raw.includes('auth') || raw.includes('unauthorized') || raw.includes('login')) {
    return {
      cancelled: false,
      errorType: 'auth',
      reason: L(
        'Войдите в Яндекс ID, чтобы совершить покупку.',
        'Sign in with Yandex ID to complete the purchase.'
      )
    };
  }
  if (raw.includes('network') || raw.includes('timeout') || raw.includes('offline') || raw.includes('fetch')) {
    return {
      cancelled: false,
      errorType: 'network',
      reason: L(
        'Ошибка сети при оплате. Проверьте подключение и попробуйте снова.',
        'Network error during payment. Check your connection and try again.'
      )
    };
  }
  return {
    cancelled: false,
    errorType: 'failed',
    reason: L(
      'Покупка не прошла. Проверьте баланс янов или попробуйте позже.',
      'Purchase failed. Check your balance or try again later.'
    )
  };
}

export async function purchaseYandexProduct(productId, consumable = false, { autoConsume = false } = {}) {
  if (!payments || typeof payments.purchase !== 'function') {
    return {
      ok: false,
      cancelled: false,
      errorType: 'unavailable',
      reason: L(
        'Оплата не прошла: внутриигровые покупки доступны только на платформе Яндекс Игры.',
        'Payment failed: in-app purchases are only available on Yandex Games.'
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
  } catch (err) {
    return {
      ok: false,
      ...classifyPurchaseError(err)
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

export function syncStickyBanner() {
  if (!ysdk?.adv || !loadingReadySent) return;
  const noAds = Boolean(getState().purchases?.noAds);
  if (noAds) {
    if (stickyBannerVisible && typeof ysdk.adv.hideBannerAdv === 'function') {
      stickyBannerVisible = false;
      try { Promise.resolve(ysdk.adv.hideBannerAdv()).catch(() => {}); } catch {}
    }
    return;
  }
  if (!stickyBannerVisible && typeof ysdk.adv.showBannerAdv === 'function') {
    stickyBannerVisible = true;
    try { Promise.resolve(ysdk.adv.showBannerAdv()).catch(() => {}); } catch {}
  }
}

export function notifyLoadingReady() {
  if (loadingReadySent) return;
  loadingReadySent = true;
  if (ysdk) {
    try { ysdk.features?.LoadingAPI?.ready?.(); } catch {}
  }
  syncGameplayApi();
  syncStickyBanner();
  if (ysdk && !catalogLoaded && !paymentsLoading) {
    ensurePaymentsCatalogLoaded({ force: true }).catch(() => {});
  }
}

export async function initYandexSdk() {
  if (!sdkListenersBound) {
    sdkListenersBound = true;
    subscribe('pause_changed', () => {
      syncGameplayApi();
    });
  }

  payments = null;
  catalogMap = Object.create(null);
  catalogLoaded = false;
  paymentsInitPromise = null;
  paymentsLoading = false;
  lastPaymentsAttemptTs = 0;
  adInFlight = false;
  startupAdAttempted = false;
  startupAdWasShown = false;
  stickyBannerVisible = false;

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
          await ensurePaymentsCatalogLoaded({ force: true });
          if (!wasAuth && nowAuth && typeof authSuccessCallback === 'function') {
            await authSuccessCallback();
          }
        });
      }
    }

    await refreshPlayerInstance({ requestProfileScopes: false });
    const pInit = ensurePaymentsCatalogLoaded({ force: true });
    await withTimeout(pInit, 2500, null);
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
    await ensurePaymentsCatalogLoaded({ force: true });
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
  if (adInFlight) {
    return Promise.resolve({
      rewarded: false,
      reason: L('Реклама уже открыта', 'Ad is already open')
    });
  }

  if (!ysdk) {
    // shortcut: локальный тест вне Яндекс Игр (без window.YaGames) имитирует короткую паузу рекламы; на платформе работает только реальный SDK
    adInFlight = true;
    setPauseReason('ad', true);
    syncAudioMuteState();
    return new Promise((resolve) => {
      setTimeout(() => {
        adInFlight = false;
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

  adInFlight = true;
  setPauseReason('ad', true);
  syncAudioMuteState();
  syncGameplayApi();

  return new Promise((resolve) => {
    let isRewarded = false;
    let settled = false;
    let preStartTimer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (preStartTimer !== null) {
        clearTimeout(preStartTimer);
        preStartTimer = null;
      }
      adInFlight = false;
      setPauseReason('ad', false);
      syncAudioMuteState();
      syncGameplayApi();
      resolve(result);
    };

    preStartTimer = setTimeout(() => {
      finish({ rewarded: isRewarded, reason: isRewarded ? '' : L('Время загрузки рекламы истекло', 'Rewarded ad timed out') });
    }, AD_PRE_START_TIMEOUT_MS);

    try {
      ysdk.adv.showRewardedVideo({
        callbacks: {
          onOpen: () => {
            if (preStartTimer !== null) {
              clearTimeout(preStartTimer);
              preStartTimer = null;
            }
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

export function tryShowInterstitialAd({ trigger = 'default', ignoreCooldown = false } = {}) {
  const state = getState();
  const rt = state.runtime || {};
  if (state.purchases?.noAds) return Promise.resolve(false);
  if (!ysdk?.adv?.showFullscreenAdv) return Promise.resolve(false);
  if (adInFlight || rt.pauseReasons?.ad || rt.pauseReasons?.authDialog) return Promise.resolve(false);

  const isEntryTrigger = trigger === 'startup' || trigger === 'menu_start';
  if (
    rt.activeMiniGame ||
    rt.namingModalMode ||
    rt.tutorialOpen ||
    rt.pendingWaybillId ||
    rt.pendingZeroMoneyOffer ||
    (!isEntryTrigger && (rt.mainMenuOpen || rt.daySummaryReport || rt.settingsOpen || rt.leaderboardOpen))
  ) {
    return Promise.resolve(false);
  }

  const now = Date.now();
  if (!ignoreCooldown && rt.lastInterstitialTimestamp > 0 && now - rt.lastInterstitialTimestamp < CONFIG.SIMULATION.INTERSTITIAL_COOLDOWN_MS) {
    return Promise.resolve(false);
  }

  adInFlight = true;
  setPauseReason('ad', true);
  syncAudioMuteState();
  syncGameplayApi();

  return new Promise((resolve) => {
    let settled = false;
    let preStartTimer = null;
    const finish = (wasShown) => {
      if (settled) return;
      settled = true;
      if (preStartTimer !== null) {
        clearTimeout(preStartTimer);
        preStartTimer = null;
      }
      adInFlight = false;
      setPauseReason('ad', false);
      syncAudioMuteState();
      syncGameplayApi();
      resolve(wasShown);
    };

    preStartTimer = setTimeout(() => finish(false), AD_PRE_START_TIMEOUT_MS);

    try {
      ysdk.adv.showFullscreenAdv({
        callbacks: {
          onOpen: () => {
            if (preStartTimer !== null) {
              clearTimeout(preStartTimer);
              preStartTimer = null;
            }
            setLastInterstitialTimestamp(Date.now());
            setPauseReason('ad', true);
            syncAudioMuteState();
            syncGameplayApi();
          },
          onClose: (wasShown) => {
            const shown = Boolean(wasShown);
            if (shown) {
              setLastInterstitialTimestamp(Date.now());
              if (isEntryTrigger) startupAdWasShown = true;
            }
            finish(shown);
          },
          onError: () => finish(false)
        }
      });
    } catch {
      finish(false);
    }
  });
}

export function tryShowStartupAd() {
  if (startupAdAttempted) return Promise.resolve(false);
  startupAdAttempted = true;
  return tryShowInterstitialAd({ trigger: 'startup', ignoreCooldown: true });
}

export function tryShowMenuStartFallbackAd() {
  if (startupAdWasShown) return Promise.resolve(false);
  return tryShowInterstitialAd({ trigger: 'menu_start', ignoreCooldown: true });
}

async function isSdkMethodAvailable(methodName) {
  if (!ysdk || typeof ysdk.isAvailableMethod !== 'function') return true;
  try {
    return Boolean(await withTimeout(ysdk.isAvailableMethod(methodName), 1000, true));
  } catch {
    return true;
  }
}

async function getLeaderboardsApi() {
  if (!ysdk) return null;
  if (ysdk.leaderboards) return ysdk.leaderboards;
  if (typeof ysdk.getLeaderboards === 'function') {
    return withTimeout(ysdk.getLeaderboards(), 2000, null);
  }
  return null;
}

export async function submitParkValuationLeaderboard(valuationRubles, { force = false } = {}) {
  if (getState().runtime?.infiniteMoney) return false;
  if (!isYandexAuthorized() || !ysdk) return false;
  const now = Date.now();
  if (!force && now - lastLeaderboardSubmitTs < 15000) return false;
  if (!(await isSdkMethodAvailable('leaderboards.setScore'))) return false;

  const lb = await getLeaderboardsApi();
  if (!lb) return false;
  const safeScore = Math.min(LEADERBOARD_INT32_MAX, Math.max(0, Math.floor(Number(valuationRubles) || 0)));

  try {
    if (typeof lb.setScore === 'function') {
      await lb.setScore(CONFIG.LEADERBOARD_NAME, safeScore);
    } else if (typeof lb.setLeaderboardScore === 'function') {
      await lb.setLeaderboardScore(CONFIG.LEADERBOARD_NAME, safeScore);
    } else {
      return false;
    }
    lastLeaderboardSubmitTs = now;
    return true;
  } catch {
    return false;
  }
}

export async function fetchParkLeaderboardEntries() {
  if (!ysdk) {
    return { available: false, reason: 'no_sdk', entries: [], userRank: null };
  }
  const lb = await getLeaderboardsApi();
  if (!lb || (typeof lb.getEntries !== 'function' && typeof lb.getLeaderboardEntries !== 'function')) {
    return { available: false, reason: 'no_sdk', entries: [], userRank: null };
  }
  if (!(await isSdkMethodAvailable('leaderboards.getEntries'))) {
    return { available: false, reason: 'unavailable', entries: [], userRank: null };
  }
  try {
    const includeUser = isYandexAuthorized();
    const opts = includeUser
      ? { quantityTop: 15, includeUser: true, quantityAround: 3 }
      : { quantityTop: 15, includeUser: false };
    const res = typeof lb.getEntries === 'function'
      ? await lb.getEntries(CONFIG.LEADERBOARD_NAME, opts)
      : await lb.getLeaderboardEntries(CONFIG.LEADERBOARD_NAME, opts);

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

export function notifyHappyTime() {}

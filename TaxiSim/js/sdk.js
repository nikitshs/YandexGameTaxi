// js/sdk.js
// Unified Western Platform Adapter: CrazyGames SDK v3, Playgama Bridge v2, and Local Dev Fallback

import { CONFIG } from './config.js';
import {
  getState,
  subscribe,
  emitEvent,
  setPauseReason,
  setLastInterstitialTimestamp,
  setAuthRuntimeState,
  setPlatformAudioMuted
} from './state.js';
import { syncAudioMuteState } from './audio.js';
import { calculateParkValuation } from './economy.js';

let platformDriver = 'local'; // 'crazygames' | 'playgama' | 'local'
let cgSdk = null;
let bridgeSdk = null;
let sdkDetectedLang = 'en';
let loadingStartSent = false;
let loadingReadySent = false;
let gameplayRunning = false;
let firstGameplayAtMs = 0;
let bootTimestampMs = Date.now();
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
let sdkListenersBound = false;

const LEADERBOARD_INT32_MAX = 2147483647;
const ALLOWED_INTERSTITIAL_TRIGGERS = new Set(['city_unlock', 'day_report_close', 'lucky_spin_free']);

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

function setAdOverlayVisible(visible) {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('ad-loading-overlay');
  if (!el) return;
  el.style.display = visible ? 'flex' : 'none';
}

export function getPlatformDriver() {
  return platformDriver;
}

function applyLocalModeAuthState(sdkAvailable = false, name = 'Local Player') {
  setAuthRuntimeState({
    sdkAvailable,
    isAuthorized: false,
    playerName: name,
    playerPhoto: '',
    uniqueId: '',
    cloudSyncState: 'local'
  });
}

async function refreshPlatformUser() {
  if (platformDriver === 'crazygames' && cgSdk?.user) {
    try {
      const avail = typeof cgSdk.user.isUserAccountAvailable === 'boolean'
        ? cgSdk.user.isUserAccountAvailable
        : true;
      if (avail && typeof cgSdk.user.getUser === 'function') {
        const u = await withTimeout(cgSdk.user.getUser(), 2500, null);
        if (u && u.username) {
          setAuthRuntimeState({
            sdkAvailable: true,
            isAuthorized: true,
            playerName: String(u.username),
            playerPhoto: String(u.profilePictureUrl || ''),
            uniqueId: String(u.id || u.username),
            cloudSyncState: 'synced'
          });
          return true;
        }
      }
      applyLocalModeAuthState(true, 'CrazyGames Guest');
      return false;
    } catch {
      applyLocalModeAuthState(true, 'CrazyGames Guest');
      return false;
    }
  }

  if (platformDriver === 'playgama' && bridgeSdk?.player) {
    try {
      const bp = bridgeSdk.player;
      const authorized = Boolean(bp.isAuthorized);
      if (authorized) {
        const photos = Array.isArray(bp.photos) ? bp.photos : [];
        setAuthRuntimeState({
          sdkAvailable: true,
          isAuthorized: true,
          playerName: String(bp.name || 'Player').trim() || 'Player',
          playerPhoto: String(photos[0] || ''),
          uniqueId: String(bp.id || ''),
          cloudSyncState: 'synced'
        });
        return true;
      }
      applyLocalModeAuthState(Boolean(bp.isAuthorizationSupported), 'Guest');
      return false;
    } catch {
      applyLocalModeAuthState(true, 'Guest');
      return false;
    }
  }

  applyLocalModeAuthState(false, 'Local Player');
  return false;
}

function isDebugIapEnabled() {
  try {
    if (typeof window !== 'undefined') {
      if (window.__DEBUG_IAP__) return true;
      const params = new URLSearchParams(window.location.search);
      return params.get('debugIap') === '1';
    }
    return false;
  } catch {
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

  if (platformDriver !== 'playgama' || !bridgeSdk?.payments?.isSupported) {
    catalogMap = Object.create(null);
    catalogLoaded = false;
    updatePaymentsDiagnostics(platformDriver === 'crazygames' ? 'crazygames_ads_only' : 'unsupported');
    return finalize(false);
  }

  let lastErr = '';
  try {
    const rawCatalog = await withTimeout(
      Promise.resolve().then(() => bridgeSdk.payments.getCatalog()).catch((err) => {
        lastErr = err?.message || err?.code || String(err || '');
        return null;
      }),
      12000,
      null
    );

    catalogMap = Object.create(null);
    const list = Array.isArray(rawCatalog) ? rawCatalog : (Array.isArray(rawCatalog?.products) ? rawCatalog.products : null);
    const catalogIds = [];
    if (list) {
      for (const item of list) {
        const cleanId = item?.id ? String(item.id).trim() : '';
        if (!cleanId) continue;
        catalogIds.push(cleanId);
        catalogMap[cleanId] = {
          id: cleanId,
          price: item.price || '',
          priceValue: item.priceValue ?? '',
          priceCurrencyCode: item.priceCurrencyCode || 'USD',
          currencyIcon: item.priceCurrencyImage || '',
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
    } else if (list === null) {
      updatePaymentsDiagnostics('error', lastErr || 'bridge.payments.getCatalog failed', { catalogIds, matchedIds });
    } else if (catalogIds.length === 0) {
      updatePaymentsDiagnostics('empty_catalog', lastErr, { catalogIds, matchedIds });
    } else {
      updatePaymentsDiagnostics('id_mismatch', 'Catalog IDs do not match CONFIG.IAP_PRODUCTS', { catalogIds, matchedIds });
    }

    const ok = finalize(catalogLoaded);
    if (ok && lastPendingGrantCallback) {
      reconcilePendingYandexPurchases(lastPendingGrantCallback).catch(() => {});
    }
    return ok;
  } catch (err) {
    catalogMap = Object.create(null);
    catalogLoaded = false;
    updatePaymentsDiagnostics('error', err?.message || String(err || 'unknown error'));
    return finalize(false);
  }
}

export function ensurePaymentsCatalogLoaded({ force = false } = {}) {
  if (platformDriver !== 'playgama' || !bridgeSdk?.payments?.isSupported) return Promise.resolve(false);
  if (!force && catalogLoaded) return Promise.resolve(true);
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
  if (platformDriver === 'crazygames') return isDebugIapEnabled();
  if (platformDriver === 'playgama' && bridgeSdk?.payments?.isSupported && catalogLoaded) return true;
  return isDebugIapEnabled();
}

export function getCatalogProductInfo(productId) {
  if (catalogMap[productId]) return catalogMap[productId];
  if (isDebugIapEnabled()) {
    const prod = CONFIG.IAP_PRODUCTS.find((p) => p.id === productId);
    if (!prod) return null;
    return {
      id: prod.id,
      price: `$${Number(prod.priceUsd || 0.99).toFixed(2)}`,
      priceValue: Number(prod.priceUsd || 0.99).toFixed(2),
      priceCurrencyCode: 'USD',
      currencyIcon: '',
      imageURI: prod.image || '',
      title: prod.en || prod.ru,
      description: prod.descEn || prod.descRu
    };
  }
  return null;
}

export async function consumeYandexPurchase(purchaseToken) {
  if (platformDriver !== 'playgama' || !bridgeSdk?.payments?.isSupported || !purchaseToken) return false;
  try {
    await bridgeSdk.payments.consumePurchase(purchaseToken);
    return true;
  } catch {
    return false;
  }
}

export async function reconcilePendingYandexPurchases(onGrantCallback) {
  if (typeof onGrantCallback === 'function') lastPendingGrantCallback = onGrantCallback;
  if (platformDriver !== 'playgama' || !bridgeSdk?.payments?.isSupported || typeof bridgeSdk.payments.getPurchases !== 'function') {
    return;
  }
  try {
    const purchases = await withTimeout(bridgeSdk.payments.getPurchases(), 3000, null);
    if (!Array.isArray(purchases)) return;
    for (const p of purchases) {
      const pid = p?.id || p?.productID;
      const prodCfg = CONFIG.IAP_PRODUCTS.find((x) => x.id === pid);
      if (!prodCfg) continue;
      if (prodCfg.consumable) {
        await Promise.resolve(onGrantCallback?.(pid, { grantCashAndConsumables: true, recovered: true }));
        if (p.token || p.purchaseToken) {
          await consumeYandexPurchase(p.token || p.purchaseToken);
        }
      } else {
        await Promise.resolve(onGrantCallback?.(pid, { grantCashAndConsumables: false, recovered: true }));
      }
    }
  } catch {
    // Safe fallback
  }
}

export function getProductPriceLabel(productId) {
  return getCatalogProductInfo(productId)?.price || '';
}

export async function purchaseYandexProduct(productId, consumable = false, { autoConsume = false } = {}) {
  if (platformDriver !== 'playgama' || !bridgeSdk?.payments?.isSupported || typeof bridgeSdk.payments.purchase !== 'function') {
    return {
      ok: false,
      cancelled: false,
      errorType: 'unavailable',
      reason: 'In-app purchases are currently unavailable on this platform.'
    };
  }

  setPauseReason('ad', true);
  syncAudioMuteState();
  syncGameplayApi();
  setAdOverlayVisible(true);

  try {
    const purchase = await bridgeSdk.payments.purchase(productId);
    const purchaseToken = purchase?.token || purchase?.purchaseToken || '';
    if (autoConsume && consumable && purchaseToken) {
      await consumeYandexPurchase(purchaseToken);
    }
    return { ok: true, purchase, purchaseToken };
  } catch (err) {
    const raw = `${err?.code || ''} ${err?.message || ''}`.toLowerCase();
    const cancelled = raw.includes('cancel') || raw.includes('abort') || raw.includes('closed');
    return {
      ok: false,
      cancelled,
      errorType: cancelled ? 'cancelled' : 'failed',
      reason: cancelled ? 'Purchase cancelled.' : 'Purchase could not be completed. Please try again.'
    };
  } finally {
    setAdOverlayVisible(false);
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
  return platformDriver !== 'local';
}

export function getDeviceProfile() {
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const h = typeof window !== 'undefined' ? window.innerHeight : 720;
  const coarse = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
  const uaTv = /SmartTV|SMART-TV|Tizen|Web0S|WebOS|HbbTV|AppleTV|Android TV|BRAVIA|AFTB|AFTT|CrKey/i.test(ua);

  let type = 'desktop';
  if (platformDriver === 'playgama' && bridgeSdk?.device?.type) {
    const bt = String(bridgeSdk.device.type).toLowerCase();
    if (['tv', 'tablet', 'mobile', 'desktop'].includes(bt)) type = bt;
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
  return Boolean(getState().runtime?.auth?.isAuthorized);
}

export function getServerTimestamp() {
  return Date.now();
}

export function notifyLoadingStart() {
  if (loadingStartSent) return;
  loadingStartSent = true;
  if (platformDriver === 'crazygames') {
    try { cgSdk?.game?.loadingStart?.(); } catch {}
  }
}

export function syncGameplayApi() {
  if (!loadingReadySent) return;
  const rt = getState().runtime || {};
  const pr = rt.pauseReasons || {};
  const shouldRun = platformDriver === 'crazygames'
    ? Boolean(
        !rt.mainMenuOpen &&
        !pr.manual &&
        !pr.ad &&
        !pr.authDialog &&
        !pr.sdkPause &&
        !pr.hidden &&
        !pr.dayReport &&
        !pr.naming &&
        !pr.tutorial &&
        !pr.zeroMoneyAd
      )
    : Boolean(!rt.isPaused && !rt.mainMenuOpen);

  if (shouldRun && !firstGameplayAtMs) {
    firstGameplayAtMs = Date.now();
  }

  try {
    if (shouldRun && !gameplayRunning) {
      gameplayRunning = true;
      if (platformDriver === 'crazygames') cgSdk?.game?.gameplayStart?.();
      else if (platformDriver === 'playgama') bridgeSdk?.platform?.sendMessage?.('gameplay_started');
    } else if (!shouldRun && gameplayRunning) {
      gameplayRunning = false;
      if (platformDriver === 'crazygames') cgSdk?.game?.gameplayStop?.();
      else if (platformDriver === 'playgama') bridgeSdk?.platform?.sendMessage?.('gameplay_stopped');
    }
  } catch {
    // Safe fallback in sandbox
  }
}

export function notifyHappyTime() {
  try {
    if (platformDriver === 'crazygames') {
      cgSdk?.game?.happytime?.();
    }
  } catch {
    // Safe fallback
  }
}

export function syncStickyBanner() {
  // Sticky banners are not used on CrazyGames / Playgama Western Edition
}

export function notifyLoadingReady() {
  if (loadingReadySent) return;
  loadingReadySent = true;
  try {
    if (platformDriver === 'crazygames') {
      cgSdk?.game?.loadingStop?.();
    } else if (platformDriver === 'playgama') {
      bridgeSdk?.platform?.sendMessage?.('game_ready');
    }
  } catch {}
  syncGameplayApi();
}

export async function initPlatformSdk() {
  if (!sdkListenersBound) {
    sdkListenersBound = true;
    subscribe('pause_changed', () => {
      syncGameplayApi();
    });
    subscribe('main_menu_changed', () => {
      syncGameplayApi();
    });
  }

  bootTimestampMs = Date.now();
  firstGameplayAtMs = 0;
  loadingStartSent = false;
  loadingReadySent = false;
  gameplayRunning = false;
  adInFlight = false;
  catalogMap = Object.create(null);
  catalogLoaded = false;
  paymentsInitPromise = null;
  paymentsLoading = false;
  lastPaymentsAttemptTs = 0;
  sdkDetectedLang = 'en';
  platformDriver = 'local';
  cgSdk = null;
  bridgeSdk = null;
  setPlatformAudioMuted(false);

  // 1. Detect CrazyGames SDK v3
  const globalCg = typeof window !== 'undefined' ? window.CrazyGames?.SDK : null;
  if (globalCg && typeof globalCg.init === 'function') {
    try {
      await withTimeout(globalCg.init(), 4000, null);
      platformDriver = 'crazygames';
      cgSdk = globalCg;
      const qpMuted = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('muteAudio') === 'true';
      setPlatformAudioMuted(Boolean(cgSdk.game?.settings?.muteAudio || qpMuted));
      syncAudioMuteState();
      cgSdk.game?.addSettingsChangeListener?.((settings) => {
        if (settings && typeof settings.muteAudio === 'boolean') {
          setPlatformAudioMuted(settings.muteAudio);
          syncAudioMuteState();
        }
      });
      notifyLoadingStart();
      await refreshPlatformUser();
      updatePaymentsDiagnostics('crazygames_ads_only');
      return true;
    } catch {
      platformDriver = 'local';
      cgSdk = null;
    }
  }

  // 2. Detect Playgama Bridge v2
  const globalBridge = typeof window !== 'undefined' ? window.bridge : null;
  if (globalBridge && typeof globalBridge.initialize === 'function') {
    try {
      await withTimeout(globalBridge.initialize(), 5000, null);
      platformDriver = 'playgama';
      bridgeSdk = globalBridge;
      const rawLang = String(bridgeSdk.platform?.language || 'en').toLowerCase().slice(0, 2);
      sdkDetectedLang = rawLang === 'ru' ? 'ru' : 'en';
      if (bridgeSdk.platform?.isAudioEnabled === false) {
        setPlatformAudioMuted(true);
        syncAudioMuteState();
      }
      if (typeof bridgeSdk.platform?.on === 'function') {
        bridgeSdk.platform.on('pause_state_changed', (paused) => {
          setPauseReason('sdkPause', Boolean(paused));
          syncAudioMuteState();
          syncGameplayApi();
        });
        bridgeSdk.platform.on('audio_state_changed', (payload) => {
          const enabled = typeof payload === 'boolean'
            ? payload
            : (payload?.isEnabled ?? bridgeSdk.platform?.isAudioEnabled ?? true);
          setPlatformAudioMuted(!enabled);
          syncAudioMuteState();
        });
      }
      if (typeof bridgeSdk.game?.on === 'function') {
        bridgeSdk.game.on('visibility_state_changed', (vis) => {
          setPauseReason('sdkPause', vis === 'hidden');
          syncAudioMuteState();
          syncGameplayApi();
        });
      }
      try { bridgeSdk.advertisement?.setMinimumDelayBetweenInterstitial?.(180); } catch {}
      await refreshPlatformUser();
      const pInit = ensurePaymentsCatalogLoaded({ force: true });
      await withTimeout(pInit, 2500, null);
      return true;
    } catch {
      platformDriver = 'local';
      bridgeSdk = null;
    }
  }

  // 3. Local Dev fallback
  applyLocalModeAuthState(false, 'Local Player');
  updatePaymentsDiagnostics('local_mode');
  return false;
}

export async function initYandexSdk() {
  return initPlatformSdk();
}

export async function openYandexAuthDialog() {
  if (platformDriver === 'crazygames' && cgSdk?.user?.showAuthPrompt) {
    try {
      setPauseReason('authDialog', true);
      syncAudioMuteState();
      syncGameplayApi();
      const user = await cgSdk.user.showAuthPrompt();
      await refreshPlatformUser();
      if (user && typeof authSuccessCallback === 'function') {
        await authSuccessCallback();
      }
      return { ok: Boolean(user), reason: user ? '' : 'Sign-in cancelled.' };
    } catch {
      return { ok: false, reason: 'Sign-in dialog closed.' };
    } finally {
      setPauseReason('authDialog', false);
      syncAudioMuteState();
      syncGameplayApi();
    }
  }

  if (platformDriver === 'playgama' && bridgeSdk?.player?.authorize) {
    try {
      setPauseReason('authDialog', true);
      syncAudioMuteState();
      syncGameplayApi();
      await bridgeSdk.player.authorize();
      const ok = await refreshPlatformUser();
      await ensurePaymentsCatalogLoaded({ force: true });
      if (ok && typeof authSuccessCallback === 'function') {
        await authSuccessCallback();
      }
      return { ok, reason: ok ? '' : 'Sign-in cancelled.' };
    } catch {
      return { ok: false, reason: 'Sign-in dialog closed.' };
    } finally {
      setPauseReason('authDialog', false);
      syncAudioMuteState();
      syncGameplayApi();
    }
  }

  return { ok: false, reason: 'Account sign-in is only available on the portal.' };
}

export function readLocalRaw(key) {
  if (platformDriver === 'crazygames' && cgSdk?.data?.getItem) {
    try {
      const val = cgSdk.data.getItem(key);
      if (val) return val;
    } catch {}
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocalRaw(key, valueStr) {
  let ok = false;
  if (platformDriver === 'crazygames' && cgSdk?.data?.setItem) {
    try {
      cgSdk.data.setItem(key, valueStr);
      ok = true;
    } catch {}
  }
  try {
    window.localStorage.setItem(key, valueStr);
    ok = true;
  } catch {}
  return ok;
}

export async function fetchCloudSaveObject() {
  if (platformDriver === 'playgama' && bridgeSdk?.storage?.get) {
    try {
      const res = await withTimeout(bridgeSdk.storage.get(CONFIG.STORAGE_KEY), 3000, null);
      const raw = typeof res === 'string'
        ? res
        : Array.isArray(res)
          ? res[0]
          : (res?.[CONFIG.STORAGE_KEY] ?? null);
      if (!raw) return null;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return null;
    }
  }
  if (platformDriver === 'crazygames' && cgSdk?.data?.getItem) {
    try {
      const raw = cgSdk.data.getItem(CONFIG.STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function pushCloudSaveObject(saveObj, _flush = true) {
  if (platformDriver === 'playgama' && bridgeSdk?.storage?.set) {
    setAuthRuntimeState({ cloudSyncState: 'syncing' });
    try {
      const jsonStr = JSON.stringify(saveObj);
      const ok = await withTimeout(
        Promise.resolve(bridgeSdk.storage.set(CONFIG.STORAGE_KEY, jsonStr)).then(() => true),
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
  if (platformDriver === 'crazygames' && cgSdk?.data?.setItem) {
    try {
      cgSdk.data.setItem(CONFIG.STORAGE_KEY, JSON.stringify(saveObj));
      setAuthRuntimeState({ cloudSyncState: 'synced', lastSavedAt: Date.now() });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function showRewardedVideoAd() {
  if (adInFlight) {
    return Promise.resolve({ rewarded: false, reason: 'An ad is already in progress.' });
  }

  // CrazyGames SDK v3 Rewarded Ad
  if (platformDriver === 'crazygames' && cgSdk?.ad?.requestAd) {
    adInFlight = true;
    setAdOverlayVisible(true);

    return new Promise((resolve) => {
      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        adInFlight = false;
        setAdOverlayVisible(false);
        setPauseReason('ad', false);
        syncAudioMuteState();
        syncGameplayApi();
        resolve(result);
      };
      const safetyTimer = setTimeout(() => {
        done({ rewarded: false, reason: 'Rewarded ad timed out.' });
      }, 45000);
      try {
        cgSdk.ad.requestAd('rewarded', {
          adStarted: () => {
            setPauseReason('ad', true);
            syncAudioMuteState();
            syncGameplayApi();
          },
          adFinished: () => {
            done({ rewarded: true, reason: '' });
          },
          adError: () => {
            done({ rewarded: false, reason: 'Rewarded ad unavailable right now. Please try again.' });
          }
        });
      } catch {
        done({ rewarded: false, reason: 'Rewarded ad unavailable right now.' });
      }
    });
  }

  // Playgama Bridge v2 Rewarded Ad
  if (platformDriver === 'playgama' && bridgeSdk?.advertisement?.showRewarded) {
    if (bridgeSdk.advertisement.isRewardedSupported === false) {
      return Promise.resolve({ rewarded: false, reason: 'Rewarded ads are currently unavailable.' });
    }
    adInFlight = true;
    setAdOverlayVisible(true);

    return new Promise((resolve) => {
      let rewarded = false;
      let settled = false;
      const cleanup = () => {
        try {
          bridgeSdk.advertisement.off?.('rewarded_state_changed', stateHandler);
        } catch {}
        adInFlight = false;
        setAdOverlayVisible(false);
        setPauseReason('ad', false);
        syncAudioMuteState();
        syncGameplayApi();
      };
      const done = (ok, reason = '') => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        cleanup();
        resolve({ rewarded: Boolean(ok), reason });
      };
      const hasEvents = typeof bridgeSdk.advertisement.on === 'function';
      const stateHandler = (st) => {
        if (st === 'opened') {
          setPauseReason('ad', true);
          syncAudioMuteState();
          syncGameplayApi();
        } else if (st === 'rewarded') {
          rewarded = true;
        } else if (st === 'closed') {
          done(rewarded, rewarded ? '' : 'Watch the full video to claim your reward.');
        } else if (st === 'failed') {
          done(false, 'Rewarded ad unavailable right now.');
        }
      };
      const safetyTimer = setTimeout(() => {
        done(rewarded, rewarded ? '' : 'Rewarded ad timed out.');
      }, 45000);

      if (hasEvents) {
        try {
          bridgeSdk.advertisement.on('rewarded_state_changed', stateHandler);
        } catch {}
      }

      Promise.resolve(bridgeSdk.advertisement.showRewarded())
        .then((res) => {
          if (!hasEvents) {
            const ok = res === true || res?.rewarded === true;
            done(ok, ok ? '' : 'Watch the full video to claim your reward.');
          }
        })
        .catch(() => {
          done(false, 'Rewarded ad unavailable right now.');
        });
    });
  }

  // Local dev fallback simulation (no live SDK)
  if (platformDriver === 'local') {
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

  return Promise.resolve({ rewarded: false, reason: 'Rewarded ads are currently unavailable.' });
}

export function tryShowInterstitialAd({ trigger = 'default', ignoreCooldown = false } = {}) {
  const state = getState();
  const rt = state.runtime || {};
  if (state.purchases?.noAds) return Promise.resolve(false);
  if (platformDriver === 'local') return Promise.resolve(false);
  if (!ALLOWED_INTERSTITIAL_TRIGGERS.has(trigger)) return Promise.resolve(false);
  if (adInFlight || rt.pauseReasons?.ad || rt.pauseReasons?.authDialog) return Promise.resolve(false);

  if (rt.activeMiniGame || rt.guidedTutorial?.active || rt.tutorialOpen || rt.mainMenuOpen) {
    return Promise.resolve(false);
  }

  const now = Date.now();
  const firstDelay = CONFIG.SIMULATION.FIRST_INTERSTITIAL_DELAY_MS ?? 240000;
  const elapsedFromPlay = now - (firstGameplayAtMs || bootTimestampMs);
  if (!ignoreCooldown && elapsedFromPlay < firstDelay) {
    return Promise.resolve(false);
  }

  const cooldown = CONFIG.SIMULATION.INTERSTITIAL_COOLDOWN_MS ?? 180000;
  if (!ignoreCooldown && rt.lastInterstitialTimestamp > 0 && now - rt.lastInterstitialTimestamp < cooldown) {
    return Promise.resolve(false);
  }

  // CrazyGames SDK v3 Midgame Interstitial
  if (platformDriver === 'crazygames' && cgSdk?.ad?.requestAd) {
    adInFlight = true;
    setAdOverlayVisible(true);

    return new Promise((resolve) => {
      let settled = false;
      const done = (shown) => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        adInFlight = false;
        setAdOverlayVisible(false);
        setPauseReason('ad', false);
        syncAudioMuteState();
        syncGameplayApi();
        resolve(shown);
      };
      const safetyTimer = setTimeout(() => done(false), 30000);
      try {
        cgSdk.ad.requestAd('midgame', {
          adStarted: () => {
            setPauseReason('ad', true);
            syncAudioMuteState();
            syncGameplayApi();
            setLastInterstitialTimestamp(Date.now());
          },
          adFinished: () => {
            setLastInterstitialTimestamp(Date.now());
            done(true);
          },
          adError: () => {
            done(false);
          }
        });
      } catch {
        done(false);
      }
    });
  }

  // Playgama Bridge v2 Interstitial
  if (platformDriver === 'playgama' && bridgeSdk?.advertisement?.showInterstitial) {
    if (
      bridgeSdk.advertisement.isInterstitialSupported === false ||
      bridgeSdk.advertisement.interstitialState === 'loading' ||
      bridgeSdk.advertisement.interstitialState === 'opened'
    ) {
      return Promise.resolve(false);
    }
    adInFlight = true;
    setAdOverlayVisible(true);

    return new Promise((resolve) => {
      let settled = false;
      const hasEvents = typeof bridgeSdk.advertisement.on === 'function';
      const cleanup = () => {
        try {
          bridgeSdk.advertisement.off?.('interstitial_state_changed', stateHandler);
        } catch {}
        adInFlight = false;
        setAdOverlayVisible(false);
        setPauseReason('ad', false);
        syncAudioMuteState();
        syncGameplayApi();
      };
      const done = (shown) => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        cleanup();
        resolve(Boolean(shown));
      };
      const stateHandler = (st) => {
        if (st === 'opened') {
          setPauseReason('ad', true);
          syncAudioMuteState();
          syncGameplayApi();
          setLastInterstitialTimestamp(Date.now());
        } else if (st === 'closed') {
          setLastInterstitialTimestamp(Date.now());
          done(true);
        } else if (st === 'failed') {
          done(false);
        }
      };
      const safetyTimer = setTimeout(() => done(false), 30000);

      if (hasEvents) {
        try {
          bridgeSdk.advertisement.on('interstitial_state_changed', stateHandler);
        } catch {}
      }

      Promise.resolve(bridgeSdk.advertisement.showInterstitial())
        .then(() => {
          if (!hasEvents) {
            setLastInterstitialTimestamp(Date.now());
            done(true);
          }
        })
        .catch(() => done(false));
    });
  }

  return Promise.resolve(false);
}

// Western policy: NEVER show startup/menu interstitial ads
export function tryShowStartupAd() {
  return Promise.resolve(false);
}

export function tryShowMenuStartFallbackAd() {
  return Promise.resolve(false);
}

const RIVAL_FLEETS = Object.freeze([
  { id: 'rival_apex', name: 'Apex Metro Cab', score: 25000000 },
  { id: 'rival_sky', name: 'Skyline Autonomy', score: 12000000 },
  { id: 'rival_crown', name: 'Crown Royal Mobility', score: 6500000 },
  { id: 'rival_euro', name: 'EuroDrive Logistics', score: 3200000 },
  { id: 'rival_bay', name: 'Bayfront Express', score: 1500000 },
  { id: 'rival_sun', name: 'Sunset Cruisers', score: 750000 },
  { id: 'rival_harbor', name: 'Harbor Yellow Co.', score: 320000 },
  { id: 'rival_oak', name: 'Oakwood Dispatch', score: 140000 },
  { id: 'rival_maple', name: 'Maple Street Cabs', score: 60000 },
  { id: 'rival_pine', name: 'Pine Valley Rides', score: 24000 },
  { id: 'rival_brook', name: 'Brooklyn Meter', score: 9000 },
  { id: 'rival_starter', name: 'Sunny Lane Taxi', score: 2500 }
]);

export function buildTaxiLeagueLeaderboard(valuationUsd = 0) {
  const st = getState();
  const auth = st.runtime?.auth || {};
  const bestScore = Math.max(
    Math.floor(Number(valuationUsd) || 0),
    Math.floor(Number(st.personalBestValuation) || 0)
  );
  const myName = (auth.isAuthorized && auth.playerName)
    ? auth.playerName
    : (st.parks?.[st.activeCityId]?.name || 'Your Taxi Empire');

  const combined = [
    ...RIVAL_FLEETS.map((r) => ({
      rank: 0,
      score: r.score,
      name: r.name,
      avatar: '',
      isCurrentUser: false
    })),
    {
      rank: 0,
      score: bestScore,
      name: myName,
      avatar: auth.playerPhoto || '',
      isCurrentUser: true
    }
  ].sort((a, b) => b.score - a.score || (a.isCurrentUser ? -1 : 1));

  let userRank = null;
  combined.forEach((entry, idx) => {
    entry.rank = idx + 1;
    if (entry.isCurrentUser) userRank = entry.rank;
  });
  return { entries: combined, userRank };
}

export async function submitParkValuationLeaderboard(valuationUsd, { force = false } = {}) {
  if (getState().runtime?.infiniteMoney) return false;
  if (platformDriver !== 'playgama' || !bridgeSdk?.leaderboards?.isSupported) return false;
  const now = Date.now();
  if (!force && now - lastLeaderboardSubmitTs < 15000) return false;

  const safeScore = Math.min(LEADERBOARD_INT32_MAX, Math.max(0, Math.floor(Number(valuationUsd) || 0)));
  try {
    await bridgeSdk.leaderboards.setScore(CONFIG.LEADERBOARD_NAME, safeScore);
    lastLeaderboardSubmitTs = now;
    return true;
  } catch {
    return false;
  }
}

export async function fetchParkLeaderboardEntries() {
  if (platformDriver === 'playgama' && bridgeSdk?.leaderboards?.isSupported) {
    try {
      const res = await withTimeout(bridgeSdk.leaderboards.getEntries(CONFIG.LEADERBOARD_NAME), 3000, null);
      if (Array.isArray(res) && res.length > 0) {
        const myId = getState().runtime?.auth?.uniqueId || '';
        const entries = res.map((item) => ({
          rank: Number(item.rank) || 0,
          score: Number(item.score) || 0,
          name: String(item.name || 'Player').trim() || 'Player',
          avatar: String(item.photo || ''),
          isCurrentUser: Boolean(myId && item.id && String(item.id) === myId)
        }));
        const me = entries.find((e) => e.isCurrentUser);
        return { available: true, mode: 'global', reason: 'ok', entries, userRank: me?.rank || null };
      }
    } catch {
      // Fallback to Taxi Fleet League
    }
  }

  const league = buildTaxiLeagueLeaderboard(calculateParkValuation());
  return { available: true, mode: 'league', reason: 'league', entries: league.entries, userRank: league.userRank };
}

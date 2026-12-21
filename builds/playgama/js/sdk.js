// js/sdk.js
// Playgama Bridge v2 Platform Adapter with strict local development fallback

import { CONFIG } from './config.js';
import { L } from './i18n.js';
import {
  getState,
  subscribe,
  emitEvent,
  setPauseReason,
  setAuthRuntimeState,
  setPlatformAudioMuted
} from './state.js';
import { syncAudioMuteState } from './audio.js';
import { calculateParkValuation } from './economy.js';

let platformDriver = 'local'; // 'playgama' | 'local'
let bridgeSdk = null;
let sdkDetectedLang = 'en';
let loadingReadySent = false;
let lastLoadingProgress = -1;
let gameplayRunning = false;
let lastLeaderboardSubmitTs = 0;
let authSuccessCallback = null;
let authChangeCallback = null;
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
let reconcileInFlight = null;
const boundAdvTargets = new WeakSet();

const LEADERBOARD_INT32_MAX = 2147483647;
const ALLOWED_INTERSTITIAL_TRIGGERS = new Set(['city_unlock', 'day_report_close', 'return_main_menu']);
const BRIDGE_INIT_FAIL = Symbol('bridge_init_fail');
const BRIDGE_INIT_TIMEOUT_MS = 5000;
const AD_PRE_START_TIMEOUT_MS = 15000;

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
    sdkAvailable: Boolean(sdkAvailable),
    isAuthorized: false,
    playerName: name,
    playerPhoto: '',
    uniqueId: '',
    cloudSyncState: sdkAvailable ? 'synced' : 'local'
  });
}

async function refreshPlatformUser() {
  if (platformDriver === 'playgama' && bridgeSdk?.player) {
    try {
      const bp = bridgeSdk.player;
      const authorized = Boolean(bp.isAuthorized);
      if (authorized) {
        const photos = Array.isArray(bp.photos) ? bp.photos : [];
        setAuthRuntimeState({
          sdkAvailable: Boolean(bp.isAuthorizationSupported),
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
      applyLocalModeAuthState(false, 'Guest');
      return false;
    }
  }

  applyLocalModeAuthState(false, 'Local Player');
  return false;
}

export function isAuthSupported() {
  if (platformDriver !== 'playgama') return false;
  return Boolean(bridgeSdk?.player?.isAuthorizationSupported);
}

export function isRewardedAdSupported() {
  if (platformDriver !== 'playgama') return true;
  return bridgeSdk?.advertisement?.isRewardedSupported !== false;
}

export function isExternalLinksAllowed() {
  if (platformDriver !== 'playgama') return false;
  return Boolean(bridgeSdk?.platform?.isExternalLinksAllowed);
}

export function getLeaderboardMode() {
  if (platformDriver === 'playgama') {
    const t = String(bridgeSdk?.leaderboards?.type || 'not_available').toLowerCase();
    if (['in_game', 'native', 'native_popup', 'not_available'].includes(t)) {
      return t;
    }
    return 'not_available';
  }
  return 'league';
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
    updatePaymentsDiagnostics('unsupported');
    return finalize(false);
  }

  let lastErr = '';
  try {
    const rawCatalog = await withTimeout(
      Promise.resolve()
        .then(() => bridgeSdk.payments.getCatalog())
        .catch((err) => {
          lastErr = err?.message || err?.code || String(err || '');
          return null;
        }),
      12000,
      null
    );

    catalogMap = Object.create(null);
    const list = Array.isArray(rawCatalog)
      ? rawCatalog
      : Array.isArray(rawCatalog?.products)
        ? rawCatalog.products
        : null;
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
          priceCurrencyCode: item.priceCurrencyCode || '',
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
  return Boolean(platformDriver === 'playgama' && bridgeSdk?.payments?.isSupported && catalogLoaded);
}

export function getCatalogProductInfo(productId) {
  return catalogMap[productId] || null;
}

// In Playgama Bridge v2, consumePurchase takes the product ID (not purchaseToken)
export async function consumeYandexPurchase(productId) {
  if (
    platformDriver !== 'playgama' ||
    !bridgeSdk?.payments?.isSupported ||
    !productId ||
    typeof bridgeSdk.payments.consumePurchase !== 'function'
  ) {
    return false;
  }
  try {
    await bridgeSdk.payments.consumePurchase(productId);
    return true;
  } catch {
    return false;
  }
}

export async function reconcilePendingYandexPurchases(onGrantCallback) {
  if (typeof onGrantCallback === 'function') lastPendingGrantCallback = onGrantCallback;
  if (
    platformDriver !== 'playgama' ||
    !bridgeSdk?.payments?.isSupported ||
    typeof bridgeSdk.payments.getPurchases !== 'function'
  ) {
    return 0;
  }
  if (reconcileInFlight) {
    return reconcileInFlight;
  }

  reconcileInFlight = (async () => {
    let recoveredCount = 0;
    try {
      const purchases = await withTimeout(bridgeSdk.payments.getPurchases(), 3000, null);
      if (!Array.isArray(purchases)) return 0;
      for (const p of purchases) {
        const pid = p?.id || p?.productID;
        if (!pid) continue;
        const prodCfg = CONFIG.IAP_PRODUCTS.find((x) => x.id === pid);
        if (!prodCfg) continue;
        if (prodCfg.consumable) {
          await Promise.resolve(lastPendingGrantCallback?.(pid, { grantCashAndConsumables: true, recovered: true }));
          await consumeYandexPurchase(pid);
        } else {
          await Promise.resolve(lastPendingGrantCallback?.(pid, { grantCashAndConsumables: false, recovered: true }));
        }
        recoveredCount += 1;
      }
      return recoveredCount;
    } catch {
      return recoveredCount;
    } finally {
      reconcileInFlight = null;
    }
  })();

  return reconcileInFlight;
}

export function getProductPriceLabel(productId) {
  return getCatalogProductInfo(productId)?.price || '';
}

export async function purchaseYandexProduct(productId, consumable = false, { autoConsume = false } = {}) {
  if (
    platformDriver !== 'playgama' ||
    !bridgeSdk?.payments?.isSupported ||
    typeof bridgeSdk.payments.purchase !== 'function'
  ) {
    return {
      ok: false,
      cancelled: false,
      errorType: 'unavailable',
      reason: L(
        'Внутриигровые покупки сейчас недоступны на этой площадке.',
        'In-app purchases are currently unavailable on this platform.'
      )
    };
  }

  setPauseReason('ad', true);
  syncAudioMuteState();
  syncGameplayApi();
  setAdOverlayVisible(true);

  try {
    const purchase = await bridgeSdk.payments.purchase(productId);
    if (autoConsume && consumable) {
      await consumeYandexPurchase(productId);
    }
    return { ok: true, purchase, productId };
  } catch (err) {
    const raw = `${err?.code || ''} ${err?.message || ''}`.toLowerCase();
    const cancelled = raw.includes('cancel') || raw.includes('abort') || raw.includes('closed');
    return {
      ok: false,
      cancelled,
      errorType: cancelled ? 'cancelled' : 'failed',
      reason: cancelled
        ? L('Покупка отменена.', 'Purchase cancelled.')
        : L('Не удалось завершить покупку. Попробуйте ещё раз.', 'Purchase could not be completed. Please try again.')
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

export function registerOnAuthChange(callback) {
  authChangeCallback = typeof callback === 'function' ? callback : null;
}

export function isSdkAvailable() {
  return platformDriver === 'playgama';
}

export function getDeviceProfile() {
  if (platformDriver === 'playgama') {
    const raw = String(bridgeSdk?.device?.type || 'desktop').toLowerCase();
    const type = ['tv', 'tablet', 'mobile', 'desktop'].includes(raw) ? raw : 'desktop';
    return {
      type,
      isTV: type === 'tv',
      isMobile: type === 'mobile',
      isTablet: type === 'tablet',
      isDesktop: type === 'desktop',
      isTouch: type === 'mobile' || type === 'tablet'
    };
  }

  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const h = typeof window !== 'undefined' ? window.innerHeight : 720;
  const coarse = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
  const uaTv = /SmartTV|SMART-TV|Tizen|Web0S|WebOS|HbbTV|AppleTV|Android TV|BRAVIA|AFTB|AFTT|CrKey/i.test(ua);

  let type = 'desktop';
  if (uaTv) {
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

export function setGameLoadingProgress(percent) {
  if (platformDriver !== 'playgama') return;
  const val = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  if (val <= lastLoadingProgress) return;
  lastLoadingProgress = val;
  try {
    bridgeSdk?.setGameLoadingProgress?.(val);
  } catch {}
}

export function notifyLoadingStart() {
  // Playgama Bridge v2 starts with bridge.initialize() then setGameLoadingProgress()
}

export function syncGameplayApi() {
  if (!loadingReadySent) return;
  const rt = getState().runtime || {};
  const pr = rt.pauseReasons || {};
  const shouldRun = Boolean(
    !rt.mainMenuOpen &&
    !pr.mainMenu &&
    !pr.manual &&
    !pr.ad &&
    !pr.authDialog &&
    !pr.sdkPause &&
    !pr.sdkVisibility &&
    !pr.hidden &&
    !pr.blur &&
    !pr.dayReport &&
    !pr.naming &&
    !pr.tutorial &&
    !pr.zeroMoneyAd
  );

  if (platformDriver !== 'playgama') {
    gameplayRunning = shouldRun;
    return;
  }

  try {
    if (shouldRun && !gameplayRunning) {
      gameplayRunning = true;
      bridgeSdk?.platform?.sendMessage?.('gameplay_started');
    } else if (!shouldRun && gameplayRunning) {
      gameplayRunning = false;
      bridgeSdk?.platform?.sendMessage?.('gameplay_stopped');
    }
  } catch {
    // Safe fallback
  }
}

export function notifyHappyTime() {
  // Not required on Playgama Bridge v2
}

export function syncStickyBanner() {
  // Sticky banners not used
}

export function notifyLoadingReady() {
  if (loadingReadySent) return;
  loadingReadySent = true;
  if (platformDriver === 'playgama') {
    try {
      setGameLoadingProgress(100);
      bridgeSdk?.platform?.sendMessage?.('game_ready');
    } catch {}
  }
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

  loadingReadySent = false;
  lastLoadingProgress = -1;
  gameplayRunning = false;
  adInFlight = false;
  reconcileInFlight = null;
  catalogMap = Object.create(null);
  catalogLoaded = false;
  paymentsInitPromise = null;
  paymentsLoading = false;
  lastPaymentsAttemptTs = 0;
  sdkDetectedLang = 'en';
  platformDriver = 'local';
  bridgeSdk = null;
  setPlatformAudioMuted(false);

  const globalBridge = typeof window !== 'undefined' ? window.bridge : null;
  if (globalBridge && typeof globalBridge.initialize === 'function') {
    let initResult = BRIDGE_INIT_FAIL;
    try {
      initResult = await withTimeout(
        Promise.resolve(globalBridge.initialize())
          .then(() => 'ok')
          .catch(() => BRIDGE_INIT_FAIL),
        BRIDGE_INIT_TIMEOUT_MS,
        BRIDGE_INIT_FAIL
      );
    } catch {
      initResult = BRIDGE_INIT_FAIL;
    }

    if (initResult === 'ok') {
      try {
        platformDriver = 'playgama';
        bridgeSdk = globalBridge;

        const rawLang = String(bridgeSdk.platform?.language || 'en').toLowerCase().slice(0, 2);
        sdkDetectedLang = rawLang === 'ru' ? 'ru' : 'en';

        // Check initial Bridge v2 audio / pause / visibility / ad states immediately after initialize()
        if (bridgeSdk.platform?.isAudioEnabled === false) {
          setPlatformAudioMuted(true);
        }
        if (bridgeSdk.platform?.isPaused === true) {
          setPauseReason('sdkPause', true);
        }
        if (bridgeSdk.game?.visibilityState === 'hidden') {
          setPauseReason('sdkVisibility', true);
        }
        if (
          bridgeSdk.advertisement?.interstitialState === 'opened' ||
          bridgeSdk.advertisement?.interstitialState === 'loading' ||
          bridgeSdk.advertisement?.rewardedState === 'opened' ||
          bridgeSdk.advertisement?.rewardedState === 'loading'
        ) {
          setPauseReason('ad', true);
        }
        syncAudioMuteState();

        if (typeof bridgeSdk.platform?.on === 'function') {
          bridgeSdk.platform.on('pause_state_changed', (paused) => {
            setPauseReason('sdkPause', Boolean(paused));
            syncAudioMuteState();
            syncGameplayApi();
          });
          bridgeSdk.platform.on('audio_state_changed', (payload) => {
            const enabled =
              typeof payload === 'boolean'
                ? payload
                : payload?.isEnabled ?? bridgeSdk.platform?.isAudioEnabled ?? true;
            setPlatformAudioMuted(!enabled);
            syncAudioMuteState();
          });
        }
        if (typeof bridgeSdk.game?.on === 'function') {
          bridgeSdk.game.on('visibility_state_changed', (vis) => {
            setPauseReason('sdkVisibility', vis === 'hidden');
            syncAudioMuteState();
            syncGameplayApi();
          });
        }
        if (bridgeSdk.advertisement && typeof bridgeSdk.advertisement.on === 'function' && !boundAdvTargets.has(bridgeSdk.advertisement)) {
          boundAdvTargets.add(bridgeSdk.advertisement);
          const syncExternalAdState = (st) => {
            if (adInFlight) return;
            if (st === 'loading' || st === 'opened') {
              setPauseReason('ad', true);
              syncAudioMuteState();
              syncGameplayApi();
            } else if (st === 'closed' || st === 'failed') {
              setPauseReason('ad', false);
              syncAudioMuteState();
              syncGameplayApi();
            }
          };
          bridgeSdk.advertisement.on('interstitial_state_changed', syncExternalAdState);
          bridgeSdk.advertisement.on('rewarded_state_changed', syncExternalAdState);
        }

        await refreshPlatformUser();
        const pInit = ensurePaymentsCatalogLoaded({ force: true });
        await withTimeout(pInit, 2500, null);
        return true;
      } catch {
        platformDriver = 'local';
        bridgeSdk = null;
      }
    }
  }

  // Local Dev fallback
  if (typeof navigator !== 'undefined' && String(navigator.language || '').toLowerCase().startsWith('ru')) {
    sdkDetectedLang = 'ru';
  }
  applyLocalModeAuthState(false, 'Local Player');
  updatePaymentsDiagnostics('local_mode');
  return false;
}

export async function initYandexSdk() {
  return initPlatformSdk();
}

export async function openYandexAuthDialog() {
  if (platformDriver === 'playgama' && bridgeSdk?.player?.authorize && bridgeSdk.player.isAuthorizationSupported) {
    setPauseReason('authDialog', true);
    syncAudioMuteState();
    syncGameplayApi();
    try {
      await bridgeSdk.player.authorize();
      const ok = await refreshPlatformUser();
      await ensurePaymentsCatalogLoaded({ force: true });
      if (ok && typeof authSuccessCallback === 'function') {
        await authSuccessCallback();
      }
      return {
        ok,
        reason: ok ? '' : L('Авторизация отменена.', 'Sign-in cancelled.')
      };
    } catch {
      return {
        ok: false,
        reason: L('Окно входа закрыто.', 'Sign-in dialog closed.')
      };
    } finally {
      setPauseReason('authDialog', false);
      syncAudioMuteState();
      syncGameplayApi();
    }
  }

  return {
    ok: false,
    reason: L('Вход в аккаунт недоступен на этой площадке.', 'Account sign-in is unavailable on this platform.')
  };
}

export function readLocalRaw(key) {
  if (platformDriver === 'playgama') {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocalRaw(key, valueStr) {
  if (platformDriver === 'playgama') {
    return false;
  }
  try {
    window.localStorage.setItem(key, valueStr);
    return true;
  } catch {
    return false;
  }
}

export async function fetchCloudSaveObject() {
  if (platformDriver === 'playgama' && bridgeSdk?.storage?.get) {
    try {
      const res = await withTimeout(bridgeSdk.storage.get([CONFIG.STORAGE_KEY]), 3000, null);
      let raw = null;
      if (typeof res === 'string') {
        raw = res;
      } else if (Array.isArray(res)) {
        raw = res[0] ?? null;
      } else if (res && typeof res === 'object') {
        raw = res[CONFIG.STORAGE_KEY] ?? null;
      }
      if (!raw) return null;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return null;
    }
  }
  return null;
}

export async function pushCloudSaveObject(saveObj) {
  if (platformDriver === 'playgama' && bridgeSdk?.storage?.set) {
    setAuthRuntimeState({ cloudSyncState: 'syncing' });
    try {
      const jsonStr = JSON.stringify(saveObj);
      const ok = await withTimeout(
        Promise.resolve(bridgeSdk.storage.set([CONFIG.STORAGE_KEY], [jsonStr])).then(() => true),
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
  return false;
}

export function showRewardedVideoAd(placement = 'rewarded_bonus') {
  if (adInFlight) {
    return Promise.resolve({
      rewarded: false,
      reason: L('Реклама уже воспроизводится.', 'An ad is already in progress.')
    });
  }

  // Playgama Bridge v2 Rewarded Ad
  if (platformDriver === 'playgama' && bridgeSdk?.advertisement?.showRewarded) {
    if (bridgeSdk.advertisement.isRewardedSupported === false) {
      return Promise.resolve({
        rewarded: false,
        reason: L('Реклама за вознаграждение сейчас недоступна.', 'Rewarded ads are currently unavailable.')
      });
    }

    adInFlight = true;
    setAdOverlayVisible(true);
    setPauseReason('ad', true);
    syncAudioMuteState();
    syncGameplayApi();

    return new Promise((resolve) => {
      let rewarded = false;
      let settled = false;
      let preStartTimer = null;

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
        if (preStartTimer !== null) {
          clearTimeout(preStartTimer);
          preStartTimer = null;
        }
        cleanup();
        resolve({ rewarded: Boolean(ok), reason });
      };

      const hasEvents = typeof bridgeSdk.advertisement.on === 'function';
      const stateHandler = (st) => {
        if (st === 'loading') {
          setPauseReason('ad', true);
          syncAudioMuteState();
          syncGameplayApi();
        } else if (st === 'opened') {
          if (preStartTimer !== null) {
            clearTimeout(preStartTimer);
            preStartTimer = null;
          }
          setPauseReason('ad', true);
          syncAudioMuteState();
          syncGameplayApi();
        } else if (st === 'rewarded') {
          rewarded = true;
        } else if (st === 'closed') {
          done(
            rewarded,
            rewarded ? '' : L('Досмотрите видео до конца, чтобы получить награду.', 'Watch the full video to claim your reward.')
          );
        } else if (st === 'failed') {
          done(false, L('Видео-реклама сейчас недоступна.', 'Rewarded ad unavailable right now.'));
        }
      };

      // Pre-start timeout only (cleared once 'opened' arrives)
      preStartTimer = setTimeout(() => {
        done(rewarded, rewarded ? '' : L('Время загрузки рекламы истекло.', 'Rewarded ad timed out.'));
      }, AD_PRE_START_TIMEOUT_MS);

      if (hasEvents) {
        try {
          bridgeSdk.advertisement.on('rewarded_state_changed', stateHandler);
        } catch {}
      }

      Promise.resolve(bridgeSdk.advertisement.showRewarded(placement))
        .then((res) => {
          if (!hasEvents) {
            const ok = res === true || res?.rewarded === true;
            done(ok, ok ? '' : L('Досмотрите видео до конца, чтобы получить награду.', 'Watch the full video to claim your reward.'));
          }
        })
        .catch(() => {
          done(false, L('Видео-реклама сейчас недоступна.', 'Rewarded ad unavailable right now.'));
        });
    });
  }

  // Local dev fallback simulation
  if (platformDriver === 'local') {
    adInFlight = true;
    setPauseReason('ad', true);
    syncAudioMuteState();
    syncGameplayApi();
    return new Promise((resolve) => {
      setTimeout(() => {
        adInFlight = false;
        setPauseReason('ad', false);
        syncAudioMuteState();
        syncGameplayApi();
        resolve({ rewarded: true, simulatedLocal: true, reason: '' });
      }, 450);
    });
  }

  return Promise.resolve({
    rewarded: false,
    reason: L('Реклама за вознаграждение сейчас недоступна.', 'Rewarded ads are currently unavailable.')
  });
}

export function tryShowInterstitialAd({ trigger = 'default' } = {}) {
  const state = getState();
  const rt = state.runtime || {};
  if (state.purchases?.noAds) return Promise.resolve(false);
  if (platformDriver !== 'playgama' || !bridgeSdk?.advertisement?.showInterstitial) {
    return Promise.resolve(false);
  }
  if (!ALLOWED_INTERSTITIAL_TRIGGERS.has(trigger)) return Promise.resolve(false);
  if (adInFlight || rt.pauseReasons?.ad || rt.pauseReasons?.authDialog) return Promise.resolve(false);

  if (rt.activeMiniGame || rt.guidedTutorial?.active || rt.tutorialOpen) {
    return Promise.resolve(false);
  }
  if (rt.mainMenuOpen && trigger !== 'return_main_menu') {
    return Promise.resolve(false);
  }

  if (
    bridgeSdk.advertisement.isInterstitialSupported === false ||
    bridgeSdk.advertisement.interstitialState === 'loading' ||
    bridgeSdk.advertisement.interstitialState === 'opened'
  ) {
    return Promise.resolve(false);
  }

  adInFlight = true;
  setAdOverlayVisible(true);
  setPauseReason('ad', true);
  syncAudioMuteState();
  syncGameplayApi();

  return new Promise((resolve) => {
    let settled = false;
    let preStartTimer = null;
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
      if (preStartTimer !== null) {
        clearTimeout(preStartTimer);
        preStartTimer = null;
      }
      cleanup();
      resolve(Boolean(shown));
    };

    const stateHandler = (st) => {
      if (st === 'loading') {
        setPauseReason('ad', true);
        syncAudioMuteState();
        syncGameplayApi();
      } else if (st === 'opened') {
        if (preStartTimer !== null) {
          clearTimeout(preStartTimer);
          preStartTimer = null;
        }
        setPauseReason('ad', true);
        syncAudioMuteState();
        syncGameplayApi();
      } else if (st === 'closed') {
        done(true);
      } else if (st === 'failed') {
        done(false);
      }
    };

    // Pre-start timeout only (cleared once 'opened' arrives)
    preStartTimer = setTimeout(() => done(false), AD_PRE_START_TIMEOUT_MS);

    if (hasEvents) {
      try {
        bridgeSdk.advertisement.on('interstitial_state_changed', stateHandler);
      } catch {}
    }

    Promise.resolve(bridgeSdk.advertisement.showInterstitial(trigger))
      .then(() => {
        if (!hasEvents) done(true);
      })
      .catch(() => done(false));
  });
}

// Never show startup/menu interstitial ads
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
  const myName =
    auth.isAuthorized && auth.playerName
      ? auth.playerName
      : st.parks?.[st.activeCityId]?.name || L('Ваш таксопарк', 'Your Taxi Empire');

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
  if (platformDriver !== 'playgama') return false;
  const mode = getLeaderboardMode();
  if (mode === 'not_available' || typeof bridgeSdk?.leaderboards?.setScore !== 'function') {
    return false;
  }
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

export async function openNativeLeaderboardPopup() {
  if (platformDriver !== 'playgama') return false;
  const mode = getLeaderboardMode();
  if (mode !== 'native_popup' || typeof bridgeSdk?.leaderboards?.showNativePopup !== 'function') {
    return false;
  }
  try {
    await bridgeSdk.leaderboards.showNativePopup(CONFIG.LEADERBOARD_NAME);
    return true;
  } catch {
    return false;
  }
}

export async function fetchParkLeaderboardEntries() {
  if (platformDriver === 'playgama') {
    const mode = getLeaderboardMode();
    if (mode !== 'in_game' || typeof bridgeSdk?.leaderboards?.getEntries !== 'function') {
      return { available: false, mode, reason: mode, entries: [], userRank: null };
    }
    try {
      const res = await withTimeout(bridgeSdk.leaderboards.getEntries(CONFIG.LEADERBOARD_NAME), 3000, null);
      if (Array.isArray(res)) {
        const myId = getState().runtime?.auth?.uniqueId || '';
        const entries = res.map((item) => ({
          rank: Number(item.rank) || 0,
          score: Number(item.score) || 0,
          name: String(item.name || 'Player').trim() || 'Player',
          avatar: String(item.photo || ''),
          isCurrentUser: Boolean(myId && item.id && String(item.id) === myId)
        }));
        const me = entries.find((e) => e.isCurrentUser);
        return {
          available: true,
          mode: 'in_game',
          reason: 'ok',
          entries,
          userRank: me?.rank || null
        };
      }
      return { available: false, mode: 'in_game', reason: 'error', entries: [], userRank: null };
    } catch {
      return { available: false, mode: 'in_game', reason: 'error', entries: [], userRank: null };
    }
  }

  const league = buildTaxiLeagueLeaderboard(calculateParkValuation());
  return { available: true, mode: 'league', reason: 'league', entries: league.entries, userRank: league.userRank };
}

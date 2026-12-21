// js/sdk.js
// CrazyGames SDK v3 Platform Adapter with strict local development fallback

import { CONFIG } from './config.js';
import {
  getState,
  subscribe,
  setPauseReason,
  setLastInterstitialTimestamp,
  setAuthRuntimeState,
  setPlatformAudioMuted
} from './state.js';
import { syncAudioMuteState } from './audio.js';
import { calculateParkValuation } from './economy.js';

let platformDriver = 'local'; // 'crazygames' | 'local'
let cgSdk = null;
let sdkDetectedLang = 'en';
let loadingStartSent = false;
let loadingReadySent = false;
let gameplayRunning = false;
let firstGameplayAtMs = 0;
let bootTimestampMs = Date.now();
let authSuccessCallback = null;
let authChangeCallback = null;
let authTransitionQueue = Promise.resolve();
let lastKnownAuth = {
  isAuthorized: false,
  uniqueId: ''
};
let adInFlight = false;
let sdkListenersBound = false;

const LEADERBOARD_INT32_MAX = 2147483647;
const ALLOWED_INTERSTITIAL_TRIGGERS = new Set(['city_unlock', 'day_report_close']);
const AD_PRE_START_TIMEOUT_MS = 15000;
const CG_INIT_TIMEOUT_MS = 4000;
const CG_INIT_FAIL = Symbol('cg_init_fail');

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

function isMuteAudioQuerySet() {
  try {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('muteAudio') === 'true';
  } catch {
    return false;
  }
}

export function getPlatformDriver() {
  return platformDriver;
}

export function isAuthSupported() {
  if (platformDriver !== 'crazygames') return false;
  return Boolean(cgSdk?.user?.isUserAccountAvailable);
}

export function isRewardedAdSupported() {
  return platformDriver === 'local' || Boolean(cgSdk?.ad?.requestAd);
}

export function isExternalLinksAllowed() {
  return false;
}

export function getLeaderboardMode() {
  return 'league';
}

export function openNativeLeaderboardPopup() {
  return Promise.resolve(false);
}

export function setGameLoadingProgress() {}

function applyLocalModeAuthState(sdkAvailable = false, name = 'Local Player') {
  const next = {
    sdkAvailable: Boolean(sdkAvailable),
    isAuthorized: false,
    playerName: name,
    playerPhoto: '',
    uniqueId: '',
    cloudSyncState: sdkAvailable ? 'synced' : 'local'
  };
  lastKnownAuth = { isAuthorized: false, uniqueId: '' };
  setAuthRuntimeState(next);
  return next;
}

function applyCrazyGamesUserState(u) {
  if (u && (u.username || u.id)) {
    const uid = String(u.id || u.username);
    const next = {
      sdkAvailable: true,
      isAuthorized: true,
      playerName: String(u.username || 'Player'),
      playerPhoto: String(u.profilePictureUrl || ''),
      uniqueId: uid,
      cloudSyncState: 'synced'
    };
    lastKnownAuth = { isAuthorized: true, uniqueId: uid };
    setAuthRuntimeState(next);
    return next;
  }
  return applyLocalModeAuthState(true, 'CrazyGames Guest');
}

async function refreshPlatformUser() {
  if (platformDriver === 'crazygames' && cgSdk?.user) {
    try {
      const avail = typeof cgSdk.user.isUserAccountAvailable === 'boolean'
        ? cgSdk.user.isUserAccountAvailable
        : true;
      if (avail && typeof cgSdk.user.getUser === 'function') {
        const u = await withTimeout(cgSdk.user.getUser(), 2500, null);
        return applyCrazyGamesUserState(u).isAuthorized;
      }
      applyLocalModeAuthState(true, 'CrazyGames Guest');
      return false;
    } catch {
      applyLocalModeAuthState(true, 'CrazyGames Guest');
      return false;
    }
  }

  applyLocalModeAuthState(false, 'Local Player');
  return false;
}

function enqueueAuthTransition(userArg, { notifyIfChanged = true } = {}) {
  authTransitionQueue = authTransitionQueue
    .then(async () => {
      if (platformDriver !== 'crazygames' || !cgSdk?.user) return;
      const prevAuth = { ...lastKnownAuth };
      let resolvedUser = userArg;
      if (resolvedUser === undefined && typeof cgSdk.user.getUser === 'function') {
        try {
          resolvedUser = await withTimeout(cgSdk.user.getUser(), 2500, null);
        } catch {
          resolvedUser = null;
        }
      }
      const nextAuthState = applyCrazyGamesUserState(resolvedUser);
      const nextAuth = {
        isAuthorized: Boolean(nextAuthState.isAuthorized),
        uniqueId: nextAuthState.uniqueId || ''
      };
      const identityChanged =
        prevAuth.isAuthorized !== nextAuth.isAuthorized ||
        prevAuth.uniqueId !== nextAuth.uniqueId;

      if (!notifyIfChanged || !identityChanged) return;

      if (typeof authChangeCallback === 'function') {
        await authChangeCallback({ prevAuth, nextAuth, user: resolvedUser || null });
      } else if (nextAuth.isAuthorized && typeof authSuccessCallback === 'function') {
        await authSuccessCallback({ prevAuth, nextAuth, user: resolvedUser || null });
      }
    })
    .catch(() => {
      // Prevent unhandled rejections on auth callbacks
    });
  return authTransitionQueue;
}

// --- Payments / IAP stubs (Disabled on CrazyGames; Ads-only platform) ---

export function ensurePaymentsCatalogLoaded() {
  return Promise.resolve(false);
}

export function isPaymentsCatalogLoading() {
  return false;
}

export function getPaymentsDiagnostics() {
  return {
    status: platformDriver === 'crazygames' ? 'crazygames_ads_only' : 'local_mode',
    error: '',
    catalogIds: [],
    matchedIds: [],
    isAuthorized: isYandexAuthorized(),
    updatedAt: Date.now()
  };
}

export function isPaymentsCatalogAvailable() {
  return false;
}

export function getCatalogProductInfo() {
  return null;
}

export async function consumeYandexPurchase() {
  return false;
}

export async function reconcilePendingYandexPurchases() {
  return;
}

export function getProductPriceLabel() {
  return '';
}

export async function purchaseYandexProduct() {
  return {
    ok: false,
    cancelled: false,
    errorType: 'unavailable',
    reason: 'In-app purchases are not available on this platform.'
  };
}

export function getSdkDetectedLang() {
  return sdkDetectedLang;
}

export function registerOnAuthSuccess(callback) {
  authSuccessCallback = callback;
}

export function registerOnAuthChange(callback) {
  authChangeCallback = callback;
}

export function isSdkAvailable() {
  return platformDriver === 'crazygames';
}

export function getDeviceProfile() {
  if (platformDriver === 'crazygames') {
    const rawType = String(cgSdk?.user?.systemInfo?.device?.type || 'desktop').toLowerCase();
    const type = ['desktop', 'tablet', 'mobile'].includes(rawType) ? rawType : 'desktop';
    return {
      type,
      isTV: false,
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

export function notifyLoadingStart() {
  if (loadingStartSent) return;
  if (platformDriver === 'crazygames') {
    loadingStartSent = true;
    try {
      cgSdk?.game?.loadingStart?.();
    } catch {}
  }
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
    !pr.hidden &&
    !pr.blur &&
    !pr.dayReport &&
    !pr.naming &&
    !pr.tutorial &&
    !pr.zeroMoneyAd
  );

  if (shouldRun && !firstGameplayAtMs) {
    firstGameplayAtMs = Date.now();
  }

  if (platformDriver !== 'crazygames') {
    gameplayRunning = shouldRun;
    return;
  }

  try {
    if (shouldRun && !gameplayRunning) {
      gameplayRunning = true;
      cgSdk?.game?.gameplayStart?.();
    } else if (!shouldRun && gameplayRunning) {
      gameplayRunning = false;
      cgSdk?.game?.gameplayStop?.();
    }
  } catch {
    // Safe fallback in sandbox / disabled mode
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
  // Sticky banners are not used on CrazyGames
}

export function notifyLoadingReady() {
  if (loadingReadySent) return;
  loadingReadySent = true;
  if (platformDriver === 'crazygames') {
    try {
      cgSdk?.game?.loadingStop?.();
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

  bootTimestampMs = Date.now();
  firstGameplayAtMs = 0;
  loadingStartSent = false;
  loadingReadySent = false;
  gameplayRunning = false;
  adInFlight = false;
  authTransitionQueue = Promise.resolve();
  lastKnownAuth = { isAuthorized: false, uniqueId: '' };
  sdkDetectedLang = 'en';
  platformDriver = 'local';
  cgSdk = null;

  const qpMuted = isMuteAudioQuerySet();
  setPlatformAudioMuted(qpMuted);
  syncAudioMuteState();

  const globalCg = typeof window !== 'undefined' ? window.CrazyGames?.SDK : null;
  if (globalCg && typeof globalCg.init === 'function') {
    let initOutcome = CG_INIT_FAIL;
    try {
      initOutcome = await withTimeout(
        Promise.resolve(globalCg.init()).then(() => 'ok').catch(() => CG_INIT_FAIL),
        CG_INIT_TIMEOUT_MS,
        CG_INIT_FAIL
      );
    } catch {
      initOutcome = CG_INIT_FAIL;
    }

    const env = String(globalCg.environment || '').toLowerCase();
    if (initOutcome === 'ok' && env !== 'disabled') {
      try {
        platformDriver = 'crazygames';
        cgSdk = globalCg;
        try {
          setPlatformAudioMuted(Boolean(cgSdk.game?.settings?.muteAudio || qpMuted));
          syncAudioMuteState();
        } catch {}
        try {
          cgSdk.game?.addSettingsChangeListener?.((settings) => {
            if (settings && typeof settings.muteAudio === 'boolean') {
              setPlatformAudioMuted(settings.muteAudio);
              syncAudioMuteState();
            }
          });
        } catch {}

        notifyLoadingStart();
        await refreshPlatformUser();

        try {
          cgSdk.user?.addAuthListener?.((user) => {
            enqueueAuthTransition(user, { notifyIfChanged: true });
          });
        } catch {}

        return true;
      } catch {
        platformDriver = 'local';
        cgSdk = null;
      }
    }
  }

  platformDriver = 'local';
  cgSdk = null;
  applyLocalModeAuthState(false, 'Local Player');
  return false;
}

export async function initYandexSdk() {
  return initPlatformSdk();
}

export async function openYandexAuthDialog() {
  if (platformDriver === 'crazygames' && cgSdk?.user?.showAuthPrompt) {
    setPauseReason('authDialog', true);
    syncAudioMuteState();
    syncGameplayApi();
    try {
      const user = await cgSdk.user.showAuthPrompt();
      await enqueueAuthTransition(user, { notifyIfChanged: true });
      return { ok: Boolean(user), reason: user ? '' : 'Sign-in cancelled.' };
    } catch {
      return { ok: false, reason: 'Sign-in dialog closed.' };
    } finally {
      setPauseReason('authDialog', false);
      syncAudioMuteState();
      syncGameplayApi();
    }
  }

  return { ok: false, reason: 'Account sign-in is only available on CrazyGames.' };
}

export function readLocalRaw(key) {
  if (platformDriver === 'crazygames') {
    try {
      const val = cgSdk?.data?.getItem?.(key);
      return val ?? null;
    } catch {
      return null;
    }
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocalRaw(key, valueStr) {
  if (platformDriver === 'crazygames') {
    try {
      if (typeof cgSdk?.data?.setItem === 'function') {
        cgSdk.data.setItem(key, valueStr);
        return true;
      }
    } catch {}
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
  if (platformDriver === 'crazygames' && typeof cgSdk?.data?.getItem === 'function') {
    try {
      const raw = cgSdk.data.getItem(CONFIG.STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function pushCloudSaveObject(saveObj) {
  if (platformDriver === 'crazygames' && typeof cgSdk?.data?.setItem === 'function') {
    try {
      cgSdk.data.setItem(CONFIG.STORAGE_KEY, JSON.stringify(saveObj));
      setAuthRuntimeState({ cloudSyncState: 'synced', lastSavedAt: Date.now() });
      return true;
    } catch {
      setAuthRuntimeState({ cloudSyncState: 'error' });
      return false;
    }
  }
  return false;
}

function classifyCgAdError(err, kind = 'rewarded') {
  const raw = `${err?.code || ''} ${err?.name || ''} ${err?.message || ''}`.toLowerCase();
  if (raw.includes('adblock')) {
    return kind === 'rewarded'
      ? 'Ad blocked by AdBlock. Disable AdBlock to watch ads and claim rewards.'
      : 'Ad blocked by AdBlock.';
  }
  return kind === 'rewarded'
    ? 'Rewarded ad is unavailable right now. Please try again later.'
    : 'Ad is unavailable right now.';
}

export function showRewardedVideoAd() {
  if (adInFlight) {
    return Promise.resolve({ rewarded: false, reason: 'An ad is already in progress.' });
  }

  // CrazyGames SDK v3 Rewarded Ad
  if (platformDriver === 'crazygames' && cgSdk?.ad?.requestAd) {
    adInFlight = true;
    setAdOverlayVisible(true);
    setPauseReason('ad', true);
    syncAudioMuteState();
    syncGameplayApi();

    return new Promise((resolve) => {
      let settled = false;
      let preStartTimer = null;
      const done = (result) => {
        if (settled) return;
        settled = true;
        if (preStartTimer !== null) {
          clearTimeout(preStartTimer);
          preStartTimer = null;
        }
        adInFlight = false;
        setAdOverlayVisible(false);
        setPauseReason('ad', false);
        syncAudioMuteState();
        syncGameplayApi();
        resolve(result);
      };

      // Pre-start timeout only: protects against stalled auction before playback starts
      preStartTimer = setTimeout(() => {
        done({ rewarded: false, reason: 'Rewarded ad could not load in time. Please try again.' });
      }, AD_PRE_START_TIMEOUT_MS);

      try {
        cgSdk.ad.requestAd('rewarded', {
          adStarted: () => {
            if (preStartTimer !== null) {
              clearTimeout(preStartTimer);
              preStartTimer = null;
            }
            setPauseReason('ad', true);
            syncAudioMuteState();
            syncGameplayApi();
          },
          adFinished: () => {
            done({ rewarded: true, reason: '' });
          },
          adError: (err) => {
            done({ rewarded: false, reason: classifyCgAdError(err, 'rewarded') });
          }
        });
      } catch (err) {
        done({ rewarded: false, reason: classifyCgAdError(err, 'rewarded') });
      }
    });
  }

  // Local dev fallback simulation (when platformDriver === 'local')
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

  return Promise.resolve({ rewarded: false, reason: 'Rewarded ads are currently unavailable.' });
}

export function tryShowInterstitialAd({ trigger = 'default', ignoreCooldown = false } = {}) {
  const state = getState();
  const rt = state.runtime || {};
  if (state.purchases?.noAds) return Promise.resolve(false);
  if (platformDriver !== 'crazygames' || !cgSdk?.ad?.requestAd) return Promise.resolve(false);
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

  adInFlight = true;
  setAdOverlayVisible(true);
  setPauseReason('ad', true);
  syncAudioMuteState();
  syncGameplayApi();

  return new Promise((resolve) => {
    let settled = false;
    let preStartTimer = null;
    const done = (shown) => {
      if (settled) return;
      settled = true;
      if (preStartTimer !== null) {
        clearTimeout(preStartTimer);
        preStartTimer = null;
      }
      adInFlight = false;
      setAdOverlayVisible(false);
      setPauseReason('ad', false);
      syncAudioMuteState();
      syncGameplayApi();
      resolve(Boolean(shown));
    };

    // Pre-start timeout only: cleared as soon as midgame playback begins
    preStartTimer = setTimeout(() => done(false), AD_PRE_START_TIMEOUT_MS);

    try {
      cgSdk.ad.requestAd('midgame', {
        adStarted: () => {
          if (preStartTimer !== null) {
            clearTimeout(preStartTimer);
            preStartTimer = null;
          }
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

// CrazyGames policy: NEVER show startup/menu interstitial ads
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

export async function submitParkValuationLeaderboard() {
  return false;
}

export async function fetchParkLeaderboardEntries() {
  const league = buildTaxiLeagueLeaderboard(calculateParkValuation());
  return { available: true, mode: 'league', reason: 'league', entries: league.entries, userRank: league.userRank };
}

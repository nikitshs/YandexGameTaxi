// js/main.js
// Точка входа v3: фиксированный цикл, точная остановка в 00:00 для отчёта дня,
// реальный таймер для 5-мин штрафа СТО и трекер активности директора против AFK

import { CONFIG } from './config.js';
import { L } from './i18n.js';
import {
  getState,
  setPauseReason,
  setMainMenuOpen,
  recordDirectorActivity,
  tickFloatingFeedbacks,
  forEachUnlockedPark,
  toggleInfiniteMoneyCheat
} from './state.js';
import { tickGameTime } from './time.js';
import { initAudio, syncAudioMuteState } from './audio.js';
import { initEconomy } from './economy.js';
import { tickBuildings, tickZoneConstructionsRealTime } from './buildings.js';
import { initJuiceFx } from './fx.js';
import { tickStreetEvents } from './events3d.js';
import { tickWarehouse } from './warehouse.js';
import { tickBranches } from './tycoon.js';
import { tickCars, ensureUsedMarketPopulated } from './cars.js';
import { tickDrivers, ensureDriverCandidatesPopulated } from './drivers.js';
import { initTasksAndProgression } from './tasks.js';
import { tickOrdersAndTrips, spawnSingleOrder } from './orders.js';
import { tickMarket, tickPlotOps, tickRaiseDemands, tickDirectorControl, tickEconomyBanner } from './market.js';
import { initYandexSdk, notifyLoadingReady, tryShowStartupAd, tryShowInterstitialAd, syncStickyBanner } from './sdk.js';
import { loadInitialGameSave, saveGame } from './save.js';
import { initRenderer, renderTerritoryFrame, resizeTerritoryCanvas } from './render.js';
import { initMiniGames, tickMiniGames } from './minigames.js';
import { initFinesOverlay, tickLawyerAutoPay } from './fines.js';
import { initUi, tickUi, showToast } from './ui.js';

let lastFrameTimestamp = 0;
let accumulatorMs = 0;
let autosaveTimerSec = 0;
let hiddenStartedAtMs = 0;

function setupBrowserModerationGuards() {
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('dragstart', (e) => e.preventDefault());
  document.addEventListener('selectstart', (e) => {
    const tag = e.target?.tagName;
    if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') {
      e.preventDefault();
    }
  });
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space' && tag === 'BUTTON') return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
  });
}

function setupLifecycleAndVisibilityHandlers() {
  const onActivity = () => {
    recordDirectorActivity();
    if (typeof document !== 'undefined' && !document.hidden && getState().runtime.pauseReasons.hidden) {
      lastFrameTimestamp = performance.now();
      accumulatorMs = 0;
      setPauseReason('hidden', false);
      syncAudioMuteState();
    }
  };
  window.addEventListener('pointerdown', onActivity, { passive: true });
  window.addEventListener('keydown', onActivity, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenStartedAtMs = Date.now();
      setPauseReason('hidden', true);
      syncAudioMuteState();
      saveGame({ flushCloud: true });
    } else {
      const awayMs = hiddenStartedAtMs > 0 ? Date.now() - hiddenStartedAtMs : 0;
      hiddenStartedAtMs = 0;
      lastFrameTimestamp = performance.now();
      accumulatorMs = 0;
      setPauseReason('hidden', false);
      syncAudioMuteState();
      if (awayMs >= 2000) {
        tryShowInterstitialAd({ trigger: 'resume_from_minimize' });
      }
    }
  });

  window.addEventListener('blur', () => {
    setPauseReason('hidden', true);
    syncAudioMuteState();
  });

  window.addEventListener('focus', () => {
    if (!document.hidden) {
      lastFrameTimestamp = performance.now();
      accumulatorMs = 0;
      setPauseReason('hidden', false);
      syncAudioMuteState();
    }
  });

  window.addEventListener('pagehide', () => {
    setPauseReason('hidden', true);
    syncAudioMuteState();
    saveGame({ flushCloud: true });
  });

  window.addEventListener('orientationchange', () => {
    setTimeout(resizeTerritoryCanvas, 120);
  });
}

function stepFixedSimulation(dtSec, realStepSec) {
  const { dtGameHours, crossedMidnights } = tickGameTime(dtSec);
  tickMarket(dtGameHours);
  tickBranches(dtGameHours);

  // Живая одновременная симуляция всех открытых таксопарков в сети
  forEachUnlockedPark(() => {
    tickPlotOps(dtGameHours);
    tickBuildings(dtSec, dtGameHours, realStepSec);
    tickWarehouse(dtSec, dtGameHours);
    tickCars(dtSec, realStepSec);
    tickDrivers(dtSec, dtGameHours);
    tickLawyerAutoPay(dtSec);
    tickRaiseDemands(realStepSec);
    tickOrdersAndTrips(dtSec, dtGameHours);
  });

  return { dtGameHours, crossedMidnights };
}

function gameLoop(nowMs) {
  if (document.hidden) {
    lastFrameTimestamp = nowMs;
    window.requestAnimationFrame(gameLoop);
    return;
  }
  if (!lastFrameTimestamp) lastFrameTimestamp = nowMs;

  let rawDeltaMs = nowMs - lastFrameTimestamp;
  lastFrameTimestamp = nowMs;

  if (rawDeltaMs > CONFIG.SIMULATION.MAX_FRAME_DT_MS) rawDeltaMs = CONFIG.SIMULATION.MAX_FRAME_DT_MS;
  if (rawDeltaMs < 0) rawDeltaMs = 0;

  const realDtSec = rawDeltaMs / 1000;
  const state = getState();

  if (!state.runtime.isPaused) {
    const speedMult = state.runtime.simSpeed || 1;
    accumulatorMs += rawDeltaMs * speedMult;

    let steps = 0;
    let totalGameHoursThisFrame = 0;
    let hitMidnight = false;

    while (
      accumulatorMs >= CONFIG.SIMULATION.FIXED_DT_MS &&
      steps < CONFIG.SIMULATION.MAX_STEPS_PER_FRAME
    ) {
      const realStep = CONFIG.SIMULATION.FIXED_DT_SEC / speedMult;
      const stepRes = stepFixedSimulation(CONFIG.SIMULATION.FIXED_DT_SEC, realStep);
      totalGameHoursThisFrame += stepRes.dtGameHours;
      accumulatorMs -= CONFIG.SIMULATION.FIXED_DT_MS;
      steps += 1;
      if (stepRes.crossedMidnights > 0 || getState().runtime.isPaused) {
        hitMidnight = true;
        break;
      }
    }
    if (steps >= CONFIG.SIMULATION.MAX_STEPS_PER_FRAME || hitMidnight) {
      accumulatorMs = 0;
    }

    if (!getState().runtime.isPaused) {
      forEachUnlockedPark(() => {
        tickZoneConstructionsRealTime(realDtSec);
      });
      tickStreetEvents(realDtSec);
      tickDirectorControl(realDtSec, totalGameHoursThisFrame);
    }

    tickEconomyBanner(realDtSec);
    tickFloatingFeedbacks(realDtSec * speedMult);
    autosaveTimerSec += realDtSec;
    if (autosaveTimerSec >= CONFIG.SIMULATION.AUTOSAVE_INTERVAL_SEC) {
      autosaveTimerSec = 0;
      saveGame({ flushCloud: false });
    }
  } else {
    accumulatorMs = 0;
  }

  tickMiniGames(realDtSec);
  renderTerritoryFrame(realDtSec);
  tickUi(realDtSec);

  window.requestAnimationFrame(gameLoop);
}

async function bootstrapGame() {
  let uiReady = false;
  let saveRes = { loaded: false, source: 'none' };

  try {
    setupBrowserModerationGuards();
    initAudio();
    initEconomy();
    initJuiceFx();

    if (CONFIG.DEV_CHEATS.ENABLED && typeof window !== 'undefined') {
      window.cheatMoney = () => {
        const enabled = toggleInfiniteMoneyCheat();
        showToast(enabled ? 'DEV ∞ ₽ ON' : 'DEV ∞ ₽ OFF', enabled ? 'good' : 'warn');
        return enabled;
      };
    }

    try {
      await initYandexSdk();
    } catch (err) {
      console.error('SDK init failed, falling back to local mode:', err);
    }

    try {
      saveRes = await loadInitialGameSave();
    } catch (err) {
      console.error('Save load failed, starting fresh park:', err);
    }

    forEachUnlockedPark(() => {
      ensureUsedMarketPopulated();
      ensureDriverCandidatesPopulated();
      if (getState().orders.length === 0) {
        spawnSingleOrder({ silent: true });
        getState().orderSpawnTimerSec = 1.8;
      }
    });
    initTasksAndProgression();

    try {
      initRenderer(document.getElementById('territory-canvas'));
    } catch (err) {
      console.error('3D renderer init failed:', err);
    }

    const bootSt = getState();
    const hasSave = Boolean(
      saveRes.loaded &&
      (bootSt.hasNamedStarterPark ||
        (bootSt.lifetimeStats?.totalTripsCompleted || 0) > 0 ||
        (bootSt.gameTime?.day || 1) > 1 ||
        (bootSt.cars?.length || 0) > 1)
    );
    setMainMenuOpen(true, { hasSave });

    initMiniGames();
    initFinesOverlay();
    initUi();
    uiReady = true;
    setupLifecycleAndVisibilityHandlers();

    try {
      resizeTerritoryCanvas();
      renderTerritoryFrame(0);
    } catch (err) {
      console.error('Initial 3D frame render failed:', err);
    }

    const hideBootLoader = () => {
      const bootLoader = document.getElementById('boot-loader');
      if (bootLoader) {
        bootLoader.classList.add('hidden');
        bootLoader.style.display = 'none';
        bootLoader.remove();
      }
    };

    hideBootLoader();
    notifyLoadingReady();
    tryShowStartupAd();
    syncStickyBanner();
    lastFrameTimestamp = performance.now();
    window.requestAnimationFrame(gameLoop);
  } catch (err) {
    console.error('Fatal game bootstrap error:', err);
    const bootLoader = document.getElementById('boot-loader');
    if (bootLoader && !uiReady) {
      const box = bootLoader.querySelector('.boot-box');
      if (box) {
        const msg = String(err?.message || err || 'Unknown error');
        const title = L('Симулятор таксопарка', 'Taxi Park 3D');
        const errLbl = L('Ошибка запуска:', 'Startup error:');
        const reloadLbl = L('Перезагрузить', 'Reload');
        box.innerHTML = `
          <h1>${title}</h1>
          <p style="color:#f87171;">${errLbl} ${msg.replace(/[<>&]/g, '')}</p>
          <button type="button" onclick="location.reload()" style="margin-top:12px;padding:10px 18px;border-radius:10px;border:none;background:#ffb800;color:#121316;font-weight:800;cursor:pointer;">${reloadLbl}</button>
        `;
      }
    }
  } finally {
    if (uiReady) {
      const bootLoader = document.getElementById('boot-loader');
      if (bootLoader) {
        bootLoader.classList.add('hidden');
        setTimeout(() => bootLoader.remove(), 320);
      }
    }
  }
}

bootstrapGame();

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
  withCityContext,
  adjustMoney,
  emitEvent,
  getParkPassiveStatus,
  setPendingOfflineOffer,
  isFeatureUnlocked
} from './state.js';
import { tickGameTime } from './time.js';
import { initAudio, syncAudioMuteState } from './audio.js';
import { initEconomy } from './economy.js';
import { tickBuildings, tickZoneConstructionsRealTime } from './buildings.js';
import { tickWarehouse } from './warehouse.js';
import { tickBranches } from './tycoon.js';
import { tickCars, ensureUsedMarketPopulated } from './cars.js';
import { tickDrivers, ensureDriverCandidatesPopulated } from './drivers.js';
import { initTasksAndProgression } from './tasks.js';
import { tickOrdersAndTrips, spawnSingleOrder } from './orders.js';
import { tickMarket, tickPlotOps, tickRaiseDemands, tickDirectorControl, tickEconomyBanner } from './market.js';
import {
  initYandexSdk,
  setGameLoadingProgress,
  notifyLoadingReady,
  syncGameplayApi,
  syncStickyBanner
} from './sdk.js';
import { initJuiceFx, setVehicleScreenPosResolver } from './fx.js';
import { tickStreetEvents } from './events3d.js';
import { loadInitialGameSave, saveGame, maybeAutosaveOnTick } from './save.js';
import { initRenderer, renderTerritoryFrame, resizeTerritoryCanvas, getVehicleScreenPos } from './render.js';
import { initMiniGames, tickMiniGames } from './minigames.js';
import { initFinesOverlay, tickLawyerAutoPay } from './fines.js';
import { initUi, tickUi } from './ui.js';

let lastFrameTimestamp = 0;
let accumulatorMs = 0;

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
    if (e.ctrlKey || e.metaKey || e.altKey) return;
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
    const rt = getState().runtime;
    if (typeof document !== 'undefined' && !document.hidden && (rt.pauseReasons.hidden || rt.pauseReasons.blur)) {
      lastFrameTimestamp = performance.now();
      accumulatorMs = 0;
      setPauseReason('hidden', false);
      setPauseReason('blur', false);
      syncAudioMuteState();
      syncGameplayApi();
    }
  };
  window.addEventListener('pointerdown', onActivity, { passive: true });
  window.addEventListener('keydown', onActivity, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      setPauseReason('hidden', true);
      syncAudioMuteState();
      syncGameplayApi();
      saveGame({ flushCloud: true });
    } else {
      lastFrameTimestamp = performance.now();
      accumulatorMs = 0;
      setPauseReason('hidden', false);
      setPauseReason('blur', false);
      syncAudioMuteState();
      syncGameplayApi();
    }
  });

  window.addEventListener('blur', () => {
    setPauseReason('blur', true);
    syncAudioMuteState();
    syncGameplayApi();
  });

  window.addEventListener('focus', () => {
    if (!document.hidden) {
      lastFrameTimestamp = performance.now();
      accumulatorMs = 0;
      setPauseReason('hidden', false);
      setPauseReason('blur', false);
      syncAudioMuteState();
      syncGameplayApi();
    }
  });

  window.addEventListener('pagehide', () => {
    setPauseReason('hidden', true);
    syncAudioMuteState();
    syncGameplayApi();
    saveGame({ flushCloud: true });
  });

  window.addEventListener('orientationchange', () => {
    setTimeout(resizeTerritoryCanvas, 120);
  });
}

function tickInactiveParkPassive(park, cityId, dtGameHours) {
  if (!park || dtGameHours <= 0) return;
  const status = getParkPassiveStatus(cityId);
  if (!status) return;

  const rt = park._rt || (park._rt = {});
  rt.bgPassiveHourlyRate = status.passivePerHour;
  rt.bgEfficiencyPct = 100;

  // Positive-only background cities: accumulate passive revenue in cityVault with zero breakdowns
  if (status.passivePerHour > 0) {
    const maxVault = Math.max(2500, Math.round(status.passivePerHour * 24));
    const gain = status.passivePerHour * dtGameHours;
    const prev = Math.floor(Number(park.cityVault) || 0);
    const next = Math.min(maxVault, (Number(park.cityVault) || 0) + gain);
    park.cityVault = next;
    if (Math.floor(next) - prev >= Math.max(25, Math.round(status.passivePerHour * 0.25))) {
      emitEvent('city_vault_changed', { cityId, vault: Math.floor(next) });
    }
  }
}

function stepFixedSimulation(dtSec, realStepSec) {
  const { dtGameHours, crossedMidnights } = tickGameTime(dtSec);
  tickMarket(dtGameHours);
  tickBranches(dtGameHours);

  const activeId = getState().activeCityId;
  withCityContext(activeId, () => {
    tickPlotOps(dtGameHours);
    tickBuildings(dtSec, dtGameHours, realStepSec);
    tickWarehouse(dtSec, dtGameHours);
    tickCars(dtSec, realStepSec);
    tickDrivers(dtSec, dtGameHours);
    tickLawyerAutoPay(dtSec);
    tickRaiseDemands(realStepSec);
    tickOrdersAndTrips(dtSec, dtGameHours);
  });

  forEachUnlockedPark((park, cityId) => {
    if (cityId !== activeId) {
      tickInactiveParkPassive(park, cityId, dtGameHours);
    }
  });

  return { dtGameHours, crossedMidnights };
}

function gameLoop(nowMs) {
  if (document.hidden) {
    lastFrameTimestamp = nowMs;
    window.requestAnimationFrame(gameLoop);
    return;
  }
  try {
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
        state.runtime.sessionPlaySec = (state.runtime.sessionPlaySec || 0) + realDtSec;
        if (state.runtime.rushComboUntilMs > 0 && Date.now() > state.runtime.rushComboUntilMs) {
          state.runtime.rushCombo = 0;
          state.runtime.rushComboUntilMs = 0;
          emitEvent('rush_combo_changed', { combo: 0, mult: 1, untilMs: 0 });
        }
        forEachUnlockedPark(() => {
          tickZoneConstructionsRealTime(realDtSec);
        });
        if (isFeatureUnlocked('incidents')) {
          tickDirectorControl(realDtSec, totalGameHoursThisFrame);
        }
      }

      tickEconomyBanner(realDtSec);
      tickStreetEvents(realDtSec);
      tickFloatingFeedbacks(realDtSec * speedMult);
      maybeAutosaveOnTick(realDtSec);
    } else {
      accumulatorMs = 0;
    }

    tickMiniGames(realDtSec);
    renderTerritoryFrame(realDtSec);
    tickUi(realDtSec);
  } catch (err) {
    console.error('gameLoop error:', err);
  } finally {
    window.requestAnimationFrame(gameLoop);
  }
}

async function bootstrapGame() {
  let uiReady = false;
  let saveRes = { loaded: false, source: 'none' };

  try {
    // Playgama Bridge v2 Plain JS order: 1) initialize Bridge BEFORE any game/SDK methods
    try {
      await initYandexSdk();
    } catch (err) {
      console.error('SDK init failed, falling back to local mode:', err);
    }

    setGameLoadingProgress(10);
    setupBrowserModerationGuards();
    initAudio();
    initEconomy();

    try {
      saveRes = await loadInitialGameSave();
    } catch (err) {
      console.error('Save load failed, starting fresh park:', err);
    }
    setGameLoadingProgress(40);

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
    setGameLoadingProgress(75);

    const bootSt = getState();
    const hasSave = Boolean(
      saveRes.loaded &&
      (bootSt.hasNamedStarterPark ||
        (bootSt.lifetimeStats?.totalTripsCompleted || 0) > 0 ||
        (bootSt.gameTime?.day || 1) > 1 ||
        (bootSt.cars?.length || 0) > 1)
    );
    if (saveRes.offlineOffer && saveRes.offlineOffer.amount > 0) {
      setPendingOfflineOffer(saveRes.offlineOffer);
    }
    // New players drop straight into the live 3D city with the Guided Tutorial; returning players get the compact PLAY pill
    setMainMenuOpen(hasSave, { hasSave });

    initMiniGames();
    initFinesOverlay();
    initJuiceFx();
  setVehicleScreenPosResolver(getVehicleScreenPos);
    initUi();
    uiReady = true;
    setupLifecycleAndVisibilityHandlers();

    try {
      resizeTerritoryCanvas();
      renderTerritoryFrame(0);
    } catch (err) {
      console.error('Initial 3D frame render failed:', err);
    }
    setGameLoadingProgress(100);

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
    syncGameplayApi();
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
        const title = L('Таксопарк 3D: Империя', 'Taxi Empire 3D');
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

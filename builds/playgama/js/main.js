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
  toggleInfiniteMoneyCheat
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
  notifyLoadingStart,
  notifyLoadingReady,
  syncGameplayApi,
  syncStickyBanner
} from './sdk.js';
import { initJuiceFx } from './fx.js';
import { tickStreetEvents } from './events3d.js';
import { loadInitialGameSave, saveGame } from './save.js';
import { initRenderer, renderTerritoryFrame, resizeTerritoryCanvas } from './render.js';
import { initMiniGames, tickMiniGames } from './minigames.js';
import { initFinesOverlay, tickLawyerAutoPay } from './fines.js';
import { initUi, tickUi, showToast } from './ui.js';

let lastFrameTimestamp = 0;
let accumulatorMs = 0;
let autosaveTimerSec = 0;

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
    const rt = getState().runtime;
    if (typeof document !== 'undefined' && !document.hidden && (rt.pauseReasons.hidden || rt.pauseReasons.blur)) {
      lastFrameTimestamp = performance.now();
      accumulatorMs = 0;
      setPauseReason('hidden', false);
      setPauseReason('blur', false);
      syncAudioMuteState();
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
  });

  window.addEventListener('focus', () => {
    if (!document.hidden) {
      lastFrameTimestamp = performance.now();
      accumulatorMs = 0;
      setPauseReason('hidden', false);
      setPauseReason('blur', false);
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

function tickInactiveParkPassive(park, cityId, dtGameHours) {
  if (!park || dtGameHours <= 0) return;
  const status = getParkPassiveStatus(cityId);
  if (!status) return;

  const rt = park._rt || (park._rt = {});
  rt.bgPassiveHourlyRate = status.passivePerHour;
  rt.bgEfficiencyPct = status.efficiencyPct;

  const cars = Array.isArray(park.cars) ? park.cars : [];
  const drivers = Array.isArray(park.drivers) ? park.drivers : [];
  const zones = park.zones || {};
  const stock = park.warehouse?.stock;
  const opCars = cars.filter((c) => !c.isBroken);
  const activePairs = Math.max(0, Math.min(opCars.length, Math.max(1, drivers.length)));

  // 1. Silent passive income payout (no active-map floating pills or flying coins)
  if (status.passivePerHour > 0) {
    const cityCfg = CONFIG.CITIES.find((c) => c.id === cityId) || CONFIG.CITIES[0];
    const threshold = Math.max(80, Math.round(120 * (cityCfg?.fareScale || 1)));
    rt.bgPassiveAcc = (rt.bgPassiveAcc || 0) + status.passivePerHour * dtGameHours;
    if (rt.bgPassiveAcc >= threshold) {
      const payout = Math.floor(rt.bgPassiveAcc);
      rt.bgPassiveAcc -= payout;
      adjustMoney(payout, 'bg_passive', { cityId });
    }
  }

  // 2. Gradual warehouse depletion requiring occasional restock visits
  if (stock && activePairs > 0) {
    let hadLowBefore = status.lowSupplies.length > 0;
    let iceCount = 0;
    let evCount = 0;
    for (const c of opCars) {
      if (CONFIG.CAR_CATALOG?.[c.modelKey]?.isElectric) evCount += 1;
      else if (!CONFIG.CAR_CATALOG?.[c.modelKey]?.isHelicopter) iceCount += 1;
    }
    const fuelDraw = Math.min(activePairs, iceCount) * 0.42 * dtGameHours;
    const evDraw = Math.min(activePairs, evCount) * 0.65 * dtGameHours;
    if (stock.fuel !== undefined && fuelDraw > 0) stock.fuel = Math.max(0, stock.fuel - fuelDraw);
    if (stock.electric !== undefined && evDraw > 0) stock.electric = Math.max(0, stock.electric - evDraw);
    if (stock.chem !== undefined && (zones.car_wash?.level || 0) >= 1) {
      stock.chem = Math.max(0, stock.chem - activePairs * 0.14 * dtGameHours);
    }
    if (stock.parts !== undefined && (zones.workshop?.level || 0) >= 1) {
      stock.parts = Math.max(0, stock.parts - activePairs * 0.08 * dtGameHours);
    }
    if (stock.tires !== undefined && (zones.tire_center?.level || 0) >= 1) {
      stock.tires = Math.max(0, stock.tires - activePairs * 0.03 * dtGameHours);
    }
    if (!hadLowBefore && getParkPassiveStatus(cityId)?.lowSupplies.length > 0) {
      emitEvent('bg_city_alert_changed', { cityId });
    }
  }

  // 3. Rare breakdowns in collapsed cities requiring player repair attention
  rt.bgEventCooldownHours = (rt.bgEventCooldownHours ?? 4.5) - dtGameHours;
  if (rt.bgEventCooldownHours <= 0) {
    rt.bgEventCooldownHours = 4.5 + Math.random() * 3.5;
    const brokenSt = ['fuel_station', 'car_wash', 'workshop'].filter((zId) => (zones[zId]?.level || 0) >= 1 && zones[zId]?.isBroken);
    const workingSt = ['fuel_station', 'car_wash', 'workshop'].filter((zId) => (zones[zId]?.level || 0) >= 1 && !zones[zId]?.isBroken);
    if (status.brokenCars < 2 && brokenSt.length < 1 && (opCars.length > 0 || workingSt.length > 0)) {
      if (opCars.length > 0 && (workingSt.length === 0 || Math.random() < 0.65)) {
        const pick = opCars[Math.floor(Math.random() * opCars.length)];
        pick.isBroken = true;
        pick.condition = Math.min(pick.condition || 45, 35);
        if (pick.parts) pick.parts.engine = Math.min(pick.parts.engine || 45, 30);
        pick.status = 'idle';
        pick.serviceTask = null;
        emitEvent('bg_city_alert_changed', { cityId });
      } else if (workingSt.length > 0) {
        const zId = workingSt[Math.floor(Math.random() * workingSt.length)];
        zones[zId].isBroken = true;
        emitEvent('bg_city_alert_changed', { cityId });
      }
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
        forEachUnlockedPark(() => {
          tickZoneConstructionsRealTime(realDtSec);
        });
        tickDirectorControl(realDtSec, totalGameHoursThisFrame);
      }

      tickEconomyBanner(realDtSec);
      tickStreetEvents(realDtSec);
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
    notifyLoadingStart();
    setupBrowserModerationGuards();
    initAudio();
    initEconomy();

    if (CONFIG.DEV_CHEATS.ENABLED && typeof window !== 'undefined') {
      window.cheatMoney = () => {
        const enabled = toggleInfiniteMoneyCheat();
        showToast(enabled ? 'DEV ∞ $ ON' : 'DEV ∞ $ OFF', enabled ? 'good' : 'warn');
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
    // New players drop straight into the live 3D city with the Guided Tutorial; returning players get the compact PLAY pill
    setMainMenuOpen(hasSave, { hasSave });

    initMiniGames();
    initFinesOverlay();
    initJuiceFx();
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
        const title = L('Taxi Empire 3D', 'Taxi Empire 3D');
        const errLbl = L('Startup error:', 'Startup error:');
        const reloadLbl = L('Reload', 'Reload');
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

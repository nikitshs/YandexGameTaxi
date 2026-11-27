// js/main.js
// Точка входа, фиксированный игровой цикл (accumulator 100 мс), автосохранение и обработка сворачивания

import { CONFIG } from './config.js';
import {
  getState,
  setPauseReason,
  tickFloatingFeedbacks
} from './state.js';
import { tickGameTime } from './time.js';
import { initAudio, syncAudioMuteState } from './audio.js';
import { initEconomy } from './economy.js';
import { tickBuildings } from './buildings.js';
import { tickCars, ensureUsedMarketPopulated } from './cars.js';
import { tickDrivers, ensureDriverCandidatesPopulated } from './drivers.js';
import { initTasksAndProgression } from './tasks.js';
import { tickOrdersAndTrips, spawnSingleOrder } from './orders.js';
import { initYandexSdk, notifyLoadingReady } from './sdk.js';
import { loadInitialGameSave, saveGame } from './save.js';
import { initRenderer, renderTerritoryFrame, resizeTerritoryCanvas } from './render.js';
import { initUi, tickUi } from './ui.js';

let lastFrameTimestamp = 0;
let accumulatorMs = 0;
let autosaveTimerSec = 0;

function setupBrowserModerationGuards() {
  // Требование модерации Яндекс Игр: запрет контекстного меню и перетаскивания элементов
  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  document.addEventListener('dragstart', (e) => {
    e.preventDefault();
  });

  document.addEventListener('selectstart', (e) => {
    const tag = e.target?.tagName;
    if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') {
      e.preventDefault();
    }
  });
}

function setupLifecycleAndVisibilityHandlers() {
  // Никакого офлайн-прогресса: при потере фокуса или закрытии вкладки ставим паузу и сохраняем сейв
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      setPauseReason('hidden', true);
      syncAudioMuteState();
      saveGame({ flushCloud: true });
    } else {
      lastFrameTimestamp = performance.now();
      accumulatorMs = 0;
      setPauseReason('hidden', false);
      syncAudioMuteState();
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
}

function stepFixedSimulation(dtSec) {
  const { dtGameHours } = tickGameTime(dtSec);
  tickBuildings(dtSec);
  tickCars(dtSec);
  tickDrivers(dtSec, dtGameHours);
  tickOrdersAndTrips(dtSec, dtGameHours);
  tickFloatingFeedbacks(dtSec);

  autosaveTimerSec += dtSec;
  if (autosaveTimerSec >= CONFIG.SIMULATION.AUTOSAVE_INTERVAL_SEC) {
    autosaveTimerSec = 0;
    saveGame({ flushCloud: false });
  }
}

function gameLoop(nowMs) {
  if (!lastFrameTimestamp) {
    lastFrameTimestamp = nowMs;
  }

  let rawDeltaMs = nowMs - lastFrameTimestamp;
  lastFrameTimestamp = nowMs;

  // Защита от spiral of death при подвисании вкладки
  if (rawDeltaMs > CONFIG.SIMULATION.MAX_FRAME_DT_MS) {
    rawDeltaMs = CONFIG.SIMULATION.MAX_FRAME_DT_MS;
  }
  if (rawDeltaMs < 0) {
    rawDeltaMs = 0;
  }

  const state = getState();
  if (!state.runtime.isPaused) {
    accumulatorMs += rawDeltaMs;
    let steps = 0;
    while (
      accumulatorMs >= CONFIG.SIMULATION.FIXED_DT_MS &&
      steps < CONFIG.SIMULATION.MAX_STEPS_PER_FRAME
    ) {
      stepFixedSimulation(CONFIG.SIMULATION.FIXED_DT_SEC);
      accumulatorMs -= CONFIG.SIMULATION.FIXED_DT_MS;
      steps += 1;
    }
    if (steps >= CONFIG.SIMULATION.MAX_STEPS_PER_FRAME) {
      accumulatorMs = 0;
    }
  } else {
    accumulatorMs = 0;
  }

  const frameSec = rawDeltaMs / 1000;
  renderTerritoryFrame(frameSec);
  tickUi(frameSec);

  window.requestAnimationFrame(gameLoop);
}

async function bootstrapGame() {
  setupBrowserModerationGuards();
  initAudio();
  initEconomy();

  await initYandexSdk();
  await loadInitialGameSave();

  ensureUsedMarketPopulated();
  ensureDriverCandidatesPopulated();
  initTasksAndProgression();

  // На старте кладем 1 заказ тихо и ставим быстрый приход следующего, чтобы игрок сразу увидел живое уведомление
  if (getState().orders.length === 0) {
    spawnSingleOrder({ silent: true });
    getState().orderSpawnTimerSec = 1.6;
  }

  const canvasEl = document.getElementById('territory-canvas');
  initRenderer(canvasEl);
  initUi();
  setupLifecycleAndVisibilityHandlers();

  resizeTerritoryCanvas();
  renderTerritoryFrame(0);

  const bootLoader = document.getElementById('boot-loader');
  if (bootLoader) {
    bootLoader.classList.add('hidden');
    setTimeout(() => bootLoader.remove(), 350);
  }

  // Сообщаем Яндекс Играм, что игра полностью загружена и готова к взаимодействию
  notifyLoadingReady();

  lastFrameTimestamp = performance.now();
  window.requestAnimationFrame(gameLoop);
}

bootstrapGame();

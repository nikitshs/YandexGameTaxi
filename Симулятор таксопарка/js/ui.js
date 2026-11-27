// js/ui.js
// Управление всем пользовательским интерфейсом (DOM), обучением, уведомлениями о заказах, графиками P&L и Яндекс ID

import { CONFIG } from './config.js';
import {
  getState,
  subscribe,
  setActiveTab,
  setSelectedSlotIndex,
  setPauseReason,
  advanceTutorialByStepId,
  acceptTutorialWelcome,
  restartTutorial,
  skipTutorial,
  updateSettings,
  resetStateForNewGame
} from './state.js';
import {
  formatClock,
  getCurrentPeriodConfig,
  getCurrentSeasonConfig,
  getCombinedDemandMultiplier,
  getDayWithinSeason
} from './time.js';
import {
  formatRubles,
  getTotalRevenueMultiplier,
  isAdRevenueBoostActive,
  getAdBoostRemainingSec,
  calculateParkValuation,
  calculateDailyUpkeepTotal,
  getDailyPnLSummary
} from './economy.js';
import {
  getBuildingConfig,
  canStartBuildInSlot,
  startBuildInSlot,
  canUpgradeSlot,
  startUpgradeInSlot,
  demolishBuildingInSlot,
  hasAnyActiveConstruction
} from './buildings.js';
import {
  getCarClassConfig,
  getTireName,
  evaluateTireSeasonFit,
  canBuyNewCar,
  buyNewCar,
  canBuyUsedCar,
  buyUsedCar,
  canSellCar,
  sellCar,
  previewCarService,
  startCarService,
  findBestCarForInstantAdRepair,
  generateUsedCarOffers
} from './cars.js';
import {
  canHireCandidate,
  hireDriverCandidate,
  fireDriver,
  getDriverAssignedToCar,
  assignDriverToCar,
  autoAssignDriversToCars,
  togglePlayerDriverOnLine,
  sendDriverToRestNow
} from './drivers.js';
import {
  getOrderClassConfig,
  checkOrderAcceptability,
  acceptOrderById,
  isVipUnlocked
} from './orders.js';
import {
  claimDailyTaskReward,
  claimLoginStreakReward,
  activateRewardedRevenueBoost,
  activateRewardedInstantRepair,
  activateRewardedBuildSpeedup,
  getPrestigeStatus,
  executePrestigeReset,
  generateDailyTasksForDay
} from './tasks.js';
import {
  openYandexAuthDialog,
  fetchParkLeaderboardEntries,
  tryShowInterstitialAd
} from './sdk.js';
import { saveGame } from './save.js';
import { adjustCameraZoom, resetCameraView, resizeTerritoryCanvas } from './render.js';
import { playSfx, unlockAudioOnGesture } from './audio.js';

let panelDirty = true;
let orderPopupsDirty = false;
let hudTickerSec = 0;
let cachedLeaderboard = { loading: false, available: false, entries: [], userRank: null };
let toastTimeoutId = null;
let selectedTireByCar = {};

// Активные всплывающие карточки новых входящих заказов (до 2 одновременно)
const activeOrderPopups = [];
const ORDER_POPUP_TTL_SEC = 6.0;

const NAV_ITEMS = [
  { id: 'territory', icon: '🏗️', label: 'База' },
  { id: 'garage', icon: '🚕', label: 'Гараж' },
  { id: 'orders', icon: '📱', label: 'Заказы' },
  { id: 'drivers', icon: '👨‍✈️', label: 'Водители' },
  { id: 'dealership', icon: '🚘', label: 'Авторынок' },
  { id: 'construction', icon: '🧱', label: 'Стройка' },
  { id: 'stats', icon: '📊', label: 'Финансы' },
  { id: 'achievements', icon: '🏆', label: 'Цели' },
  { id: 'settings', icon: '⚙️', label: 'Профиль' }
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function starsString(count, max = 5) {
  const full = Math.round(count);
  return '★'.repeat(full) + '☆'.repeat(Math.max(0, max - full));
}

function progressBarHtml(percent, colorClass = 'good', labelLeft = '', labelRight = '') {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  return `
    <div class="stat-bar-wrap">
      <div class="stat-bar-labels">
        <span>${escapeHtml(labelLeft)}</span>
        <span>${escapeHtml(labelRight || `${p}%`)}</span>
      </div>
      <div class="stat-bar-track">
        <div class="stat-bar-fill ${colorClass}" style="width:${p}%"></div>
      </div>
    </div>
  `;
}

function conditionColorClass(val) {
  if (val >= 65) return 'good';
  if (val >= 35) return 'warn';
  return 'bad';
}

export function showToast(message, kind = 'info') {
  const el = document.getElementById('toast-banner');
  if (!el) return;
  el.textContent = message;
  el.className = `toast-banner visible ${kind}`;
  if (toastTimeoutId) clearTimeout(toastTimeoutId);
  toastTimeoutId = setTimeout(() => {
    el.classList.remove('visible');
  }, 3400);
}

function getActiveTutorialStep() {
  const state = getState();
  if (state.tutorial.completed) return null;
  return CONFIG.TUTORIAL.STEPS[state.tutorial.stepIndex] || null;
}

// Автоматическая синхронизация шагов обучения, если игрок выполнил действие чуть раньше
function reconcileTutorialWithState() {
  const state = getState();
  if (state.tutorial.completed) return;

  const step = getActiveTutorialStep();
  if (!step) return;

  const firstCar = state.cars[0];
  if (step.id === 'refuel_car' && firstCar && firstCar.fuel >= 98) {
    advanceTutorialByStepId('refuel_car');
  } else if (step.id === 'wash_car' && firstCar && firstCar.cleanliness >= 98) {
    advanceTutorialByStepId('wash_car');
  } else if (step.id === 'go_online' && state.playerDriver.isOnLine) {
    advanceTutorialByStepId('go_online');
  } else if (step.id === 'complete_first_order' && state.lifetimeStats.totalTripsCompleted >= 1) {
    advanceTutorialByStepId('complete_first_order');
  } else if (step.id === 'hire_first_driver' && state.drivers.length >= 1) {
    advanceTutorialByStepId('hire_first_driver');
  }
}

function syncTutorialWelcomeModal() {
  const modal = document.getElementById('tutorial-welcome-modal');
  if (!modal) return;

  const state = getState();
  const shouldShowModal = !state.tutorial.completed && !state.tutorial.welcomeShown;

  if (shouldShowModal) {
    modal.style.display = 'flex';
    setPauseReason('modal', true);
  } else {
    modal.style.display = 'none';
    if (state.runtime.pauseReasons.modal) {
      setPauseReason('modal', false);
    }
  }
}

// --- Всплывающие уведомления о новых заказах ---

function enqueueIncomingOrderPopup(order) {
  const state = getState();
  if (state.settings.orderPopupsEnabled === false) return;
  if (!state.tutorial.completed && !state.tutorial.welcomeShown) return;

  // Не дублируем один и тот же заказ
  if (activeOrderPopups.some((p) => p.orderId === order.id)) return;

  if (activeOrderPopups.length >= 2) {
    activeOrderPopups.shift();
  }

  activeOrderPopups.push({
    orderId: order.id,
    ageSec: 0,
    ttlSec: ORDER_POPUP_TTL_SEC
  });
  orderPopupsDirty = true;
  renderOrderPopupsDom();
}

function removeIncomingOrderPopup(orderId) {
  const idx = activeOrderPopups.findIndex((p) => p.orderId === orderId);
  if (idx !== -1) {
    activeOrderPopups.splice(idx, 1);
    orderPopupsDirty = true;
    renderOrderPopupsDom();
  }
}

function renderOrderPopupsDom() {
  orderPopupsDirty = false;
  const container = document.getElementById('order-alerts-stack');
  if (!container) return;

  const state = getState();
  if (activeOrderPopups.length === 0 || state.settings.orderPopupsEnabled === false) {
    container.innerHTML = '';
    return;
  }

  const revMult = getTotalRevenueMultiplier();
  const tutStep = getActiveTutorialStep();

  const html = activeOrderPopups
    .map((popup) => {
      const ord = state.orders.find((o) => o.id === popup.orderId);
      if (!ord) return '';

      const clsCfg = getOrderClassConfig(ord.orderClass);
      const check = checkOrderAcceptability(ord);
      const payout = Math.round(ord.fare * revMult);
      const lifePct = Math.max(0, Math.min(100, Math.round((1 - popup.ageSec / popup.ttlSec) * 100)));
      const highlightAccept = tutStep?.id === 'complete_first_order' && check.ok;

      return `
        <div class="order-popup-card ${ord.isVip ? 'vip' : ''}">
          <div class="order-popup-top">
            <div class="order-popup-badges">
              <span class="order-live-dot"></span>
              <span class="order-new-label">НОВЫЙ ЗАКАЗ</span>
              <span class="class-pill ${ord.orderClass}">${clsCfg.name}</span>
              ${ord.isVip ? '<span class="hud-tag vip">VIP ×1.8</span>' : ''}
            </div>
            <button class="order-popup-close" data-action="dismiss-order-popup" data-order-id="${ord.id}" title="Скрыть">✕</button>
          </div>

          <div class="order-popup-route">
            <span>${escapeHtml(ord.from)} → ${escapeHtml(ord.to)} (${ord.distanceKm} км)</span>
            <strong class="order-popup-price">+${formatRubles(payout)}</strong>
          </div>

          <div class="order-popup-actions">
            ${
              check.ok
                ? `<button class="btn primary sm full-w ${highlightAccept ? 'tut-highlight' : ''}" data-action="accept-order-from-popup" data-order-id="${ord.id}">
                    🚕 Принять сразу (${escapeHtml(check.crew.car.name)})
                  </button>`
                : `<button class="btn secondary xs full-w" data-action="open-orders-from-popup" data-order-id="${ord.id}">
                    📱 Открыть заказы • ${escapeHtml(check.reason)}
                  </button>`
            }
          </div>

          <div class="order-popup-timer-bar">
            <div style="width:${lifePct}%"></div>
          </div>
        </div>
      `;
    })
    .filter(Boolean)
    .join('');

  container.innerHTML = html;
}

// --- Крупная кнопка «ВЫЙТИ НА ЛИНИЮ» внизу экрана Базы ---

function updateGoOnlineDockDom() {
  const dock = document.getElementById('go-online-dock');
  if (!dock) return;

  const state = getState();
  if (state.runtime.activeTab !== 'territory') {
    dock.style.display = 'none';
    return;
  }

  dock.style.display = 'flex';
  const pd = state.playerDriver;
  const tutStep = getActiveTutorialStep();
  const car = state.cars.find((c) => c.id === pd.assignedCarId) || state.cars[0];
  const inTrip = state.activeTrips.find((t) => t.driverId === pd.id);

  // Подсвечиваем кнопку на шаге 3 туториала, когда мойка завершена
  const shouldPulse =
    tutStep?.id === 'go_online' &&
    !pd.isOnLine &&
    car &&
    car.status === 'idle' &&
    !car.isBroken;

  if (pd.isOnLine) {
    const tripSub = inTrip
      ? `Везёте пассажира (${Math.max(0, Math.ceil(inTrip.durationSec - inTrip.elapsedSec))} сек) • +${formatRubles(Math.round(inTrip.order.fare * getTotalRevenueMultiplier()))}`
      : `Ожидание заказов (${escapeHtml(car?.name || 'Авто')}) — нажмите, чтобы уйти с линии`;

    dock.innerHTML = `
      <button class="btn-online-active-hero" data-action="toggle-player-online">
        <span class="hero-main">🟢 ВЫ НА ЛИНИИ • ${escapeHtml(car?.name || 'Такси')}</span>
        <span class="hero-sub">${tripSub}</span>
      </button>
    `;
  } else {
    let subHint = 'Сесть за руль самому и зарабатывать без усталости';
    if (car?.status === 'in_service' || car?.status === 'in_repair') {
      const rem = Math.ceil(car.serviceTask?.remainingSec || 0);
      subHint = `Подождите окончания сервиса (${rem} сек)`;
    } else if (car?.isBroken) {
      subHint = 'Сначала отремонтируйте машину в Гараже';
    } else if (car && car.fuel <= 2) {
      subHint = 'Сначала заправьте бак в Гараже';
    }

    dock.innerHTML = `
      <button class="btn-go-online-hero ${shouldPulse ? 'tut-highlight' : ''}" data-action="toggle-player-online">
        <span class="hero-main">🚕 ВЫЙТИ НА ЛИНИЮ</span>
        <span class="hero-sub">${escapeHtml(subHint)}</span>
      </button>
    `;
  }
}

// --- Рендер верхней панели и карточки обучения ---

function updateTopBarDom() {
  reconcileTutorialWithState();
  syncTutorialWelcomeModal();

  const state = getState();
  const season = getCurrentSeasonConfig(state.gameTime.seasonIndex);
  const period = getCurrentPeriodConfig(state.gameTime.minuteOfDay);
  const demandMult = getCombinedDemandMultiplier(state.gameTime);
  const revMult = getTotalRevenueMultiplier();
  const adRemSec = getAdBoostRemainingSec();
  const isNovice = state.lifetimeStats.totalTripsCompleted < CONFIG.INITIAL.NOVICE_TRIPS_COUNT;

  const moneyEl = document.getElementById('hud-money');
  if (moneyEl) moneyEl.textContent = formatRubles(state.money);

  const ratingEl = document.getElementById('hud-rating');
  if (ratingEl) {
    let badge = '';
    if (state.aggregatorBlockRemainingSec > 0) {
      badge = ` <span class="hud-tag bad">Блок ${Math.ceil(state.aggregatorBlockRemainingSec)}с</span>`;
    } else if (isNovice) {
      badge = ' <span class="hud-tag neutral">Новичок</span>';
    } else if (isVipUnlocked()) {
      badge = ' <span class="hud-tag vip">VIP</span>';
    } else if (state.parkRating < CONFIG.ORDERS.RATING.LOW_RATING_THRESHOLD) {
      badge = ' <span class="hud-tag warn">−40% заказов</span>';
    }
    ratingEl.innerHTML = `★ ${state.parkRating.toFixed(2)}${badge}`;
  }

  const timeEl = document.getElementById('hud-time');
  if (timeEl) {
    const dayInSeason = getDayWithinSeason(state.gameTime.day);
    timeEl.innerHTML = `${season.icon} ${season.name} (${dayInSeason}/4) • Д.${state.gameTime.day} • <b>${formatClock(state.gameTime.minuteOfDay)}</b> <span class="hud-sub">(${period.label} ×${demandMult.toFixed(1)})</span>`;
  }

  const multEl = document.getElementById('hud-multiplier');
  if (multEl) {
    if (adRemSec > 0) {
      const mm = String(Math.floor(adRemSec / 60)).padStart(2, '0');
      const ss = String(adRemSec % 60).padStart(2, '0');
      multEl.innerHTML = `⚡ ×${revMult.toFixed(1)} (${mm}:${ss})`;
      multEl.classList.add('boost-active');
    } else {
      multEl.innerHTML = `×${revMult.toFixed(1)} выручка`;
      multEl.classList.remove('boost-active');
    }
  }

  const authBtn = document.getElementById('hud-auth-btn');
  if (authBtn) {
    const auth = state.runtime.auth;
    if (auth.isAuthorized) {
      const syncLabel = auth.cloudSyncState === 'syncing' ? '⏳' : '☁️✓';
      authBtn.innerHTML = `${syncLabel} <span>${escapeHtml(auth.playerName)}</span>`;
      authBtn.classList.add('authorized');
      authBtn.title = 'Прогресс синхронизируется с Яндекс ID';
    } else {
      authBtn.innerHTML = `🔑 <span>Войти в Яндекс ID</span>`;
      authBtn.classList.remove('authorized');
      authBtn.title = 'Войдите через Яндекс ID для облачного сохранения прогресса';
    }
  }

  const pauseBtn = document.getElementById('hud-pause-btn');
  if (pauseBtn) {
    const manualPaused = state.runtime.pauseReasons.manual;
    pauseBtn.innerHTML = manualPaused ? '▶ Пуск' : '⏸ Пауза';
    pauseBtn.classList.toggle('paused', manualPaused);
  }

  // Навигационные бейджи + подсветка целевой вкладки туториала
  const tutStep = getActiveTutorialStep();
  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    const tabId = btn.getAttribute('data-nav-tab');
    const isTutTarget = Boolean(
      tutStep &&
      tutStep.targetTab === tabId &&
      state.runtime.activeTab !== tabId
    );
    btn.classList.toggle('tut-nav-pulse', isTutTarget);
  });

  const ordersBadge = document.querySelectorAll('[data-nav-badge="orders"]');
  ordersBadge.forEach((el) => {
    const count = state.orders.length;
    el.textContent = count > 0 ? String(count) : '';
    el.style.display = count > 0 ? 'inline-flex' : 'none';
  });

  const goalsBadge = document.querySelectorAll('[data-nav-badge="achievements"]');
  goalsBadge.forEach((el) => {
    const unclaimedTasks = state.dailyTasks.items.filter((t) => t.completed && !t.claimed).length;
    const hasLoginBonus = state.pendingLoginReward ? 1 : 0;
    const totalAlerts = unclaimedTasks + hasLoginBonus;
    el.textContent = totalAlerts > 0 ? String(totalAlerts) : '';
    el.style.display = totalAlerts > 0 ? 'inline-flex' : 'none';
  });

  // Мини-сводка в левом нижнем углу сцены территории (скрывается в режиме стройки и открытых вкладках)
  const cornerHud = document.getElementById('territory-corner-summary');
  if (cornerHud) {
    cornerHud.style.display = state.runtime.activeTab === 'territory' ? 'block' : 'none';
    const onTripCount = state.cars.filter((c) => c.status === 'on_trip').length;
    const brokenCount = state.cars.filter((c) => c.isBroken).length;
    const workingDrivers = state.drivers.filter((d) => d.status === 'working').length + (state.playerDriver.isOnLine ? 1 : 0);
    cornerHud.innerHTML = `
      <div>🚕 Автопарк: <b>${state.cars.length}</b> (в рейсе: ${onTripCount}${brokenCount > 0 ? `, сломано: <span class="bad-txt">${brokenCount}</span>` : ''})</div>
      <div>👨‍✈️ На смене: <b>${workingDrivers}</b> • Очередь: <b>${state.orders.length}/${CONFIG.ORDERS.MAX_QUEUE_SIZE}</b></div>
      <div>🏢 Оценка парка: <b>${formatRubles(calculateParkValuation())}</b></div>
    `;
  }

  updateGoOnlineDockDom();
  updateTutorialBannerDom();
}

function updateTutorialBannerDom() {
  const banner = document.getElementById('tutorial-banner');
  if (!banner) return;
  const state = getState();

  // Награда за ежедневный вход (после прохождения или пропуска обучения)
  if (state.tutorial.completed && state.pendingLoginReward) {
    banner.style.display = 'flex';
    banner.innerHTML = `
      <div class="tut-body">
        <strong>🎁 Ежедневный бонус входа (День серии: ${state.pendingLoginReward.streak})</strong>
        <span>Заберите ${formatRubles(state.pendingLoginReward.amount)} на развитие таксопарка!</span>
      </div>
      <div class="tut-actions">
        <button class="btn primary sm" data-action="claim-login-streak">Забрать ${formatRubles(state.pendingLoginReward.amount)}</button>
      </div>
    `;
    return;
  }

  const step = getActiveTutorialStep();
  if (!step) {
    banner.style.display = 'none';
    return;
  }

  // Живые контекстные подсказки при ожидании сервисных таймеров или поездки
  const firstCar = state.cars[0];
  let liveHint = step.hint;
  if (step.id === 'wash_car' && firstCar?.status === 'in_service' && firstCar.serviceTask?.type === 'refuel') {
    liveHint = `⏳ Идёт заправка (${Math.ceil(firstCar.serviceTask.remainingSec)} сек)... Сразу после завершения нажмите кнопку «Помыть»!`;
  } else if (step.id === 'go_online' && firstCar?.status === 'in_service') {
    liveHint = `⏳ Мойка заканчивается (${Math.ceil(firstCar.serviceTask.remainingSec)} сек)... Затем жмите большую жёлтую кнопку «Выйти на линию»!`;
  } else if (step.id === 'complete_first_order' && state.activeTrips.length > 0) {
    const rem = Math.max(0, Math.ceil(state.activeTrips[0].durationSec - state.activeTrips[0].elapsedSec));
    liveHint = `🚕 Отлично! Вы выполняете первый заказ — расчёт с пассажиром через ${rem} сек!`;
  }

  const stepDotsHtml = CONFIG.TUTORIAL.STEPS.map((s, idx) => {
    const cls = idx < state.tutorial.stepIndex ? 'done' : idx === state.tutorial.stepIndex ? 'current' : '';
    return `<span class="tut-step-dot ${cls}">${idx < state.tutorial.stepIndex ? '✓' : idx + 1}</span>`;
  }).join('');

  const needSwitchTab = state.runtime.activeTab !== step.targetTab;
  const tabLabel = NAV_ITEMS.find((n) => n.id === step.targetTab)?.label || 'раздел';

  banner.style.display = 'flex';
  banner.innerHTML = `
    <div class="tut-body">
      <div class="tut-top-row">
        <div class="tut-dots">${stepDotsHtml}</div>
        <strong>🎓 ${escapeHtml(step.title)}</strong>
      </div>
      <span>${escapeHtml(liveHint)}</span>
    </div>
    <div class="tut-actions">
      ${
        needSwitchTab
          ? `<button class="btn accent sm tut-highlight" data-action="switch-tab" data-tab="${step.targetTab}">Открыть «${escapeHtml(tabLabel)}» →</button>`
          : ''
      }
      <button class="btn ghost sm skip-tut-btn" data-action="skip-tutorial" title="Завершить и скрыть обучение">Пропустить обучение ✕</button>
    </div>
  `;
}

// --- Генерация содержимого 9 экранов ---

function renderTerritoryOverlayControls() {
  const adActive = isAdRevenueBoostActive();
  const repairCandidate = findBestCarForInstantAdRepair();
  const hasBuild = hasAnyActiveConstruction();

  return `
    <div class="territory-quick-strip">
      <button class="btn accent sm" data-action="ad-boost-revenue">
        🎬 ${adActive ? 'Продлить ×2 выручку (+10 мин)' : '×2 выручки на 10 мин (Видео)'}
      </button>
      ${
        repairCandidate
          ? `<button class="btn secondary sm" data-action="ad-instant-repair">🎬 Мгновенный ремонт: ${escapeHtml(repairCandidate.name)}</button>`
          : ''
      }
      ${
        hasBuild
          ? `<button class="btn secondary sm" data-action="ad-speedup-build">🎬 Ускорить стройку −50%</button>`
          : ''
      }
    </div>
  `;
}

function renderGaragePanel() {
  const state = getState();
  const season = getCurrentSeasonConfig(state.gameTime.seasonIndex);
  const tutStep = getActiveTutorialStep();

  const cardsHtml = state.cars
    .map((car, idx) => {
      const clsCfg = getCarClassConfig(car.class);
      const driver = getDriverAssignedToCar(car.id, true);
      const tireFit = evaluateTireSeasonFit(car.tires.type, season.index);
      const selectedTire =
        selectedTireByCar[car.id] ||
        (season.id === 'winter' ? 'winter' : season.id === 'summer' ? 'summer' : 'allseason');

      const refuelPrev = previewCarService(car.id, 'refuel');
      const washPrev = previewCarService(car.id, 'wash');
      const maintPrev = previewCarService(car.id, 'maintenance');
      const repairPrev = previewCarService(car.id, 'repair');
      const tirePrev = previewCarService(car.id, 'tire_change', selectedTire);
      const sellCheck = canSellCar(car.id);

      let statusBadge = '<span class="badge idle">Свободна в парке</span>';
      if (car.isBroken) statusBadge = '<span class="badge bad">СЛОМАНА (нужен капремонт)</span>';
      else if (car.status === 'on_trip') statusBadge = '<span class="badge good">На заказе</span>';
      else if (car.status === 'in_service' || car.status === 'in_repair') {
        const rem = Math.ceil(car.serviceTask?.remainingSec || 0);
        const srvName = CONFIG.SERVICES[car.serviceTask?.type]?.name || 'Сервис';
        statusBadge = `<span class="badge warn">${escapeHtml(srvName)}: ${rem} сек</span>`;
      }

      const defectHtml = car.defectRevealed
        ? car.hasHiddenDefect
          ? '<div class="car-alert bad">⚠️ Выявлен скрытый дефект б/у (+риск поломки до капремонта)</div>'
          : ''
        : '<div class="car-alert warn">❔ Б/У без диагностики СТО (возможен скрытый дефект)</div>';

      const tireWarnHtml = tireFit.warningText
        ? `<div class="car-alert bad">❄️ ${escapeHtml(tireFit.warningText)}</div>`
        : '';

      const isPlayerHere = state.playerDriver.isOnLine && state.playerDriver.assignedCarId === car.id;
      const canDriveSelf = car.status === 'idle' && !car.isBroken && car.fuel > 2;

      const pulseRefuel = idx === 0 && tutStep?.id === 'refuel_car' && refuelPrev.ok;
      const pulseWash = idx === 0 && tutStep?.id === 'wash_car' && washPrev.ok;
      const pulseOnline = idx === 0 && tutStep?.id === 'go_online' && !isPlayerHere && canDriveSelf;

      return `
        <div class="game-card ${car.isBroken ? 'card-broken' : ''}">
          <div class="card-header">
            <div>
              <span class="class-pill ${car.class}">${clsCfg.name}</span>
              <strong class="card-title">${escapeHtml(car.name)}</strong>
              <div class="sub-meta">Пробег: ${Math.round(car.mileage).toLocaleString('ru-RU')} км • Содержание: ${formatRubles(car.dailyUpkeep)}/день</div>
            </div>
            <div>${statusBadge}</div>
          </div>

          <div class="driver-line">
            <span>👨‍✈️ Экипаж: <b>${driver ? escapeHtml(driver.name) : 'Без водителя'}</b></span>
          </div>

          <!-- Крупная заметная кнопка выхода на линию прямо в карточке автомобиля -->
          ${
            isPlayerHere
              ? `<button class="btn-online-active-hero full-w" data-action="toggle-player-online" data-car-id="${car.id}">
                  <span class="hero-main">🟢 ВЫ НА ЛИНИИ НА ЭТОМ АВТО</span>
                  <span class="hero-sub">Нажмите, чтобы завершить смену владельца</span>
                </button>`
              : `<button class="btn-go-online-hero full-w ${canDriveSelf ? '' : 'hero-disabled'} ${pulseOnline ? 'tut-highlight' : ''}" data-action="player-drive-this" data-car-id="${car.id}">
                  <span class="hero-main">🚕 ВЫЙТИ НА ЛИНИЮ САМОМУ</span>
                  <span class="hero-sub">${canDriveSelf ? 'Сесть за руль и принимать заказы (без усталости)' : 'Доступно, когда машина свободна, исправна и заправлена'}</span>
                </button>`
          }

          ${defectHtml}
          ${tireWarnHtml}

          <div class="bars-grid">
            ${progressBarHtml(car.fuel, conditionColorClass(car.fuel), '⛽ Топливо', `${Math.round(car.fuel)}%`)}
            ${progressBarHtml(car.cleanliness, conditionColorClass(car.cleanliness), '🚿 Чистота', `${Math.round(car.cleanliness)}%`)}
            ${progressBarHtml(car.parts.engine, conditionColorClass(car.parts.engine), '⚙️ Двигатель', `Испр. ${Math.round(car.parts.engine)}% (износ ${100 - Math.round(car.parts.engine)}%)`)}
            ${progressBarHtml(car.parts.suspension, conditionColorClass(car.parts.suspension), '🔩 Подвеска', `Испр. ${Math.round(car.parts.suspension)}%`)}
            ${progressBarHtml(car.tires.condition, conditionColorClass(car.tires.condition), `🛞 Шины: ${getTireName(car.tires.type)}`, `${Math.round(car.tires.condition)}%`)}
          </div>

          <div class="actions-grid">
            <button class="btn action-btn ${refuelPrev.ok ? 'primary' : 'disabled'} ${pulseRefuel ? 'tut-highlight' : ''}" data-action="car-service" data-service="refuel" data-car-id="${car.id}">
              <span>⛽ Заправить (${formatRubles(refuelPrev.cost || 0)})</span>
              <small>${refuelPrev.ok ? `${refuelPrev.durationSec}с ${refuelPrev.usedOwnBuilding ? '• Своя АЗС' : '• Подрядчик'}` : escapeHtml(refuelPrev.reason)}</small>
            </button>

            <button class="btn action-btn ${washPrev.ok ? 'primary' : 'disabled'} ${pulseWash ? 'tut-highlight' : ''}" data-action="car-service" data-service="wash" data-car-id="${car.id}">
              <span>🚿 Помыть (${formatRubles(washPrev.cost || 0)})</span>
              <small>${washPrev.ok ? `${washPrev.durationSec}с ${washPrev.usedOwnBuilding ? '• Своя мойка' : '• Подрядчик'}` : escapeHtml(washPrev.reason)}</small>
            </button>

            <button class="btn action-btn ${maintPrev.ok ? 'secondary' : 'disabled'}" data-action="car-service" data-service="maintenance" data-car-id="${car.id}">
              <span>🔧 Плановое ТО (${formatRubles(maintPrev.cost || 0)})</span>
              <small>${maintPrev.ok ? `${maintPrev.durationSec}с • Восстановит узлы` : escapeHtml(maintPrev.reason)}</small>
            </button>

            <button class="btn action-btn ${repairPrev.ok ? 'warn' : 'disabled'}" data-action="car-service" data-service="repair" data-car-id="${car.id}">
              <span>🛠️ Капремонт (${formatRubles(repairPrev.cost || 0)})</span>
              <small>${repairPrev.ok ? `${repairPrev.durationSec}с • Устранит поломку и дефекты` : escapeHtml(repairPrev.reason)}</small>
            </button>
          </div>

          <div class="tire-row">
            <select class="ui-select" data-action="select-tire-type" data-car-id="${car.id}">
              <option value="allseason" ${selectedTire === 'allseason' ? 'selected' : ''}>Всесезонные шины</option>
              <option value="winter" ${selectedTire === 'winter' ? 'selected' : ''}>Зимние шины (шипы) ${state.permanentWinterTiresUnlocked || car.ownedTireSets?.winter ? '✓ куплены' : ''}</option>
              <option value="summer" ${selectedTire === 'summer' ? 'selected' : ''}>Летние шины ${car.ownedTireSets?.summer ? '✓ куплены' : ''}</option>
            </select>
            <button class="btn action-btn ${tirePrev.ok ? 'secondary' : 'disabled'}" data-action="car-service" data-service="tire_change" data-car-id="${car.id}">
              <span>🛞 Переобуть (${formatRubles(tirePrev.cost || 0)})</span>
              <small>${tirePrev.ok ? `${tirePrev.durationSec}с ${tirePrev.includeSet ? '+ покупка комплекта' : '• свой комплект'}` : escapeHtml(tirePrev.reason)}</small>
            </button>
          </div>

          <div class="card-footer-row">
            ${
              car.isBroken || car.condition < 85
                ? `<button class="btn accent xs" data-action="ad-instant-repair" data-car-id="${car.id}">🎬 Мгновенный ремонт за видео</button>`
                : '<span></span>'
            }
            <button class="btn ghost xs ${sellCheck.ok ? '' : 'disabled'}" data-action="sell-car" data-car-id="${car.id}">
              Продать (${sellCheck.ok ? formatRubles(sellCheck.price) : escapeHtml(sellCheck.reason)})
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="panel-header">
      <div>
        <h2>🚕 Гараж таксопарка (${state.cars.length} авто)</h2>
        <p class="panel-sub">Суточное содержание в 00:00: <b>${formatRubles(calculateDailyUpkeepTotal())}</b>. Плановое ТО в 3 раза выгоднее аварийного ремонта!</p>
      </div>
    </div>
    <div class="cards-list">${cardsHtml}</div>
  `;
}

function renderOrdersPanel() {
  const state = getState();
  const revMult = getTotalRevenueMultiplier();
  const tutStep = getActiveTutorialStep();
  let highlightedFirstAccept = false;

  const activeTripsHtml = state.activeTrips.length
    ? state.activeTrips
        .map((t) => {
          const car = state.cars.find((c) => c.id === t.carId);
          const pct = Math.min(100, Math.round((t.elapsedSec / Math.max(0.5, t.durationSec)) * 100));
          const rem = Math.max(0, Math.ceil(t.durationSec - t.elapsedSec));
          const clsCfg = getOrderClassConfig(t.order.orderClass);
          return `
            <div class="game-card compact active-trip-card">
              <div class="card-header">
                <div>
                  <span class="class-pill ${t.order.orderClass}">${clsCfg.name}</span>
                  ${t.order.isVip ? '<span class="hud-tag vip">VIP ×1.8</span>' : ''}
                  <strong>${escapeHtml(t.order.from)} → ${escapeHtml(t.order.to)}</strong>
                </div>
                <strong class="price-tag">+${formatRubles(Math.round(t.order.fare * revMult))}</strong>
              </div>
              <div class="sub-meta">${escapeHtml(car?.name || 'Авто')} • Водитель: ${escapeHtml(t.driverSnapshot.name)} • Осталось ${rem} сек</div>
              ${progressBarHtml(pct, 'good', `${t.order.distanceKm} км`, `${pct}%`)}
            </div>
          `;
        })
        .join('')
    : '<div class="empty-hint">Сейчас нет активных поездок. Выйдите на линию или назначьте водителей!</div>';

  const queueHtml = state.orders.length
    ? state.orders
        .map((ord) => {
          const clsCfg = getOrderClassConfig(ord.orderClass);
          const check = checkOrderAcceptability(ord);
          const payout = Math.round(ord.fare * revMult);
          const ttlPct = Math.round((ord.ttlSec / ord.maxTtlSec) * 100);

          let pulseThisOrder = false;
          if (tutStep?.id === 'complete_first_order' && check.ok && !highlightedFirstAccept) {
            pulseThisOrder = true;
            highlightedFirstAccept = true;
          }

          return `
            <div class="game-card compact ${ord.isVip ? 'vip-border' : ''}">
              <div class="card-header">
                <div>
                  <span class="class-pill ${ord.orderClass}">${clsCfg.name}</span>
                  ${ord.isVip ? '<span class="hud-tag vip">VIP ×1.8</span>' : ''}
                  ${ord.isNightUnpleasant ? '<span class="hud-tag warn" title="Ночной пассажир может быть придирчив">🌙 Ночной</span>' : ''}
                  <strong>${escapeHtml(ord.from)} → ${escapeHtml(ord.to)}</strong>
                </div>
                <strong class="price-tag">${formatRubles(payout)}</strong>
              </div>
              <div class="sub-meta">Дистанция: ${ord.distanceKm} км • Уйдёт через ${Math.ceil(ord.ttlSec)} сек</div>
              ${progressBarHtml(ttlPct, ttlPct > 35 ? 'good' : 'warn', 'Ожидание подачи', `${Math.ceil(ord.ttlSec)}с`)}
              <button class="btn action-btn ${check.ok ? 'primary' : 'disabled'} ${pulseThisOrder ? 'tut-highlight' : ''}" data-action="accept-order" data-order-id="${ord.id}">
                <span>${check.ok ? `🚕 Принять заказ (${escapeHtml(check.crew.car.name)})` : '🔒 Заказ недоступен'}</span>
                <small>${check.ok ? `Водитель: ${escapeHtml(check.crew.driver.name)}` : escapeHtml(check.reason)}</small>
              </button>
            </div>
          `;
        })
        .join('')
    : `<div class="empty-hint">${
        state.aggregatorBlockRemainingSec > 0
          ? `⛔ Агрегатор приостановил поток заказов на ${Math.ceil(state.aggregatorBlockRemainingSec)} сек из-за рейтинга ниже 3.0!`
          : 'Ожидаем новые заказы от агрегатора...'
      }</div>`;

  return `
    <div class="panel-header">
      <div>
        <h2>📱 Диспетчерская и очередь заказов</h2>
        <p class="panel-sub">VIP-заказы (×1.8) открываются при рейтинге ≥ 4.80 для Комфорт+ и Бизнес. Дорогие машины не возят «Эконом».</p>
      </div>
      <label class="toggle-pill">
        <input type="checkbox" data-action="toggle-auto-orders" ${state.settings.autoAssignOrders ? 'checked' : ''}>
        <span>Автоприём для игрока</span>
      </label>
    </div>

    ${
      !state.playerDriver.isOnLine && state.drivers.length === 0
        ? `<div style="margin-bottom:12px;">
            <button class="btn-go-online-hero full-w" data-action="toggle-player-online">
              <span class="hero-main">🚕 ВЫЙТИ НА ЛИНИЮ САМОМУ</span>
              <span class="hero-sub">Чтобы принимать заказы без наёмных водителей, выйдите на смену</span>
            </button>
          </div>`
        : ''
    }

    <h3 class="section-title">В пути (${state.activeTrips.length})</h3>
    <div class="cards-list">${activeTripsHtml}</div>

    <h3 class="section-title">Очередь заказов (${state.orders.length}/${CONFIG.ORDERS.MAX_QUEUE_SIZE})</h3>
    <div class="cards-list">${queueHtml}</div>
  `;
}

function renderDriversPanel() {
  const state = getState();
  const pd = state.playerDriver;
  const playerCar = state.cars.find((c) => c.id === pd.assignedCarId);
  const tutStep = getActiveTutorialStep();
  let highlightedFirstHire = false;

  const hiredHtml = state.drivers.length
    ? state.drivers
        .map((drv) => {
          const stamPct = Math.round((drv.currentStamina / drv.staminaMax) * 100);
          let stBadge = '<span class="badge idle">Ожидает авто</span>';
          if (drv.status === 'working') stBadge = '<span class="badge good">На смене</span>';
          else if (drv.status === 'resting') {
            stBadge = `<span class="badge warn">Отдых (${drv.restRemainingHours.toFixed(1)} ч)</span>`;
          }

          const carOptions = [
            `<option value="">— Без автомобиля —</option>`,
            ...state.cars.map(
              (c) =>
                `<option value="${c.id}" ${drv.assignedCarId === c.id ? 'selected' : ''}>${escapeHtml(c.name)} (${getCarClassConfig(c.class).name})</option>`
            )
          ].join('');

          return `
            <div class="game-card compact">
              <div class="card-header">
                <div>
                  <strong class="card-title">${escapeHtml(drv.name)}</strong>
                  <div class="sub-meta">Ставка в смену: <b>${formatRubles(drv.salaryPerHour)}/ч</b></div>
                </div>
                ${stBadge}
              </div>
              <div class="stats-pills-row">
                <span>Мастерство: <b>${starsString(drv.skill)}</b></span>
                <span>Вежливость: <b>${starsString(drv.politeness)}</b></span>
                <span>Скорость: <b>${starsString(drv.speed)}</b></span>
              </div>
              ${progressBarHtml(
                stamPct,
                stamPct > 25 ? 'good' : 'bad',
                '⚡ Бодрость смены',
                `${drv.currentStamina.toFixed(1)} / ${drv.staminaMax} ч`
              )}
              <div class="tire-row">
                <select class="ui-select" data-action="assign-driver-car" data-driver-id="${drv.id}">
                  ${carOptions}
                </select>
                <button class="btn secondary xs" data-action="rest-driver" data-driver-id="${drv.id}" ${drv.status === 'resting' ? 'disabled' : ''}>Отдых</button>
                <button class="btn ghost xs" data-action="fire-driver" data-driver-id="${drv.id}">Уволить</button>
              </div>
            </div>
          `;
        })
        .join('')
    : '<div class="empty-hint">В штате пока нет наёмных водителей. Наймите кандидата ниже!</div>';

  const candidatesHtml = state.driverCandidates.list
    .map((cand) => {
      const check = canHireCandidate(cand.id);
      let pulseHire = false;
      if (tutStep?.id === 'hire_first_driver' && check.ok && !highlightedFirstHire) {
        pulseHire = true;
        highlightedFirstHire = true;
      }

      return `
        <div class="game-card compact">
          <div class="card-header">
            <div>
              <strong>${escapeHtml(cand.name)}</strong>
              <div class="sub-meta">Смена до ${cand.staminaMax} ч • Ожидание ЗП: ${formatRubles(cand.baseSalaryPerHour)}/ч</div>
            </div>
            <strong class="price-tag">${formatRubles(cand.hireCost)}</strong>
          </div>
          <div class="stats-pills-row">
            <span>Мастерство: <b>${starsString(cand.skill)}</b></span>
            <span>Вежливость: <b>${starsString(cand.politeness)}</b></span>
            <span>Скорость: <b>${starsString(cand.speed)}</b></span>
          </div>
          <button class="btn action-btn ${check.ok ? 'primary' : 'disabled'} ${pulseHire ? 'tut-highlight' : ''}" data-action="hire-candidate" data-candidate-id="${cand.id}">
            <span>👨‍✈️ Нанять в штат (${formatRubles(cand.hireCost)})</span>
            <small>${check.ok ? 'Готов приступить к смене' : escapeHtml(check.reason)}</small>
          </button>
        </div>
      `;
    })
    .join('');

  return `
    <div class="panel-header">
      <div>
        <h2>👨‍✈️ Водители и смены</h2>
        <p class="panel-sub">Мастерство снижает износ авто, вежливость повышает оценки, скорость ускоряет рейсы. После смены 8–12 ч нужен отдых 4 ч.</p>
      </div>
      <button class="btn secondary sm" data-action="auto-assign-drivers">⚡ Автоназначение</button>
    </div>

    <div class="game-card compact highlight-owner">
      <div class="card-header">
        <div>
          <strong>👑 ${escapeHtml(pd.name)}</strong>
          <div class="sub-meta">Не устаёт и не требует зарплаты • Мастерство ${pd.skill}★ • Вежливость ${pd.politeness}★</div>
        </div>
      </div>
      ${
        pd.isOnLine
          ? `<button class="btn-online-active-hero full-w" data-action="toggle-player-online">
              <span class="hero-main">🟢 ВЫ НА ЛИНИИ (${escapeHtml(playerCar?.name || 'Такси')})</span>
              <span class="hero-sub">Нажмите, чтобы завершить смену и освободить авто для штатного водителя</span>
            </button>`
          : `<button class="btn-go-online-hero full-w" data-action="toggle-player-online">
              <span class="hero-main">🚕 ВЫЙТИ НА ЛИНИЮ САМОМУ</span>
              <span class="hero-sub">Работать водителем лично без зарплаты и усталости</span>
            </button>`
      }
    </div>

    <h3 class="section-title">Штат таксопарка (${state.drivers.length})</h3>
    <div class="cards-list">${hiredHtml}</div>

    <h3 class="section-title">Биржа кандидатов</h3>
    <div class="cards-list">${candidatesHtml}</div>
  `;
}

function renderDealershipPanel() {
  const state = getState();
  const hasWorkshop = state.buildings.some((b) => b && !b.isConstructing && b.type === 'workshop');

  const usedHtml = state.usedCarMarket.offers
    .map((offer) => {
      const check = canBuyUsedCar(offer.id);
      const clsCfg = getCarClassConfig(offer.class);
      const defectTag = offer.defectRevealed
        ? offer.hasHiddenDefect
          ? '<span class="hud-tag bad">Скрытый дефект!</span>'
          : '<span class="hud-tag vip">Проверено СТО ✓</span>'
        : '<span class="hud-tag warn">Риск дефекта 25%</span>';

      return `
        <div class="game-card compact">
          <div class="card-header">
            <div>
              <span class="class-pill ${offer.class}">${clsCfg.name}</span>
              <strong>${escapeHtml(offer.name)}</strong>
              ${defectTag}
              <div class="sub-meta">Пробег: ${offer.mileage.toLocaleString('ru-RU')} км • Выгода −${offer.discountPercent}% • Исправность ${offer.condition}%</div>
            </div>
            <strong class="price-tag">${formatRubles(offer.price)}</strong>
          </div>
          <button class="btn action-btn ${check.ok ? 'secondary' : 'disabled'}" data-action="buy-used-car" data-offer-id="${offer.id}">
            <span>🔑 Купить б/у (${formatRubles(offer.price)})</span>
            <small>${check.ok ? `Вместо новой за ${formatRubles(offer.newPrice)}` : escapeHtml(check.reason)}</small>
          </button>
        </div>
      `;
    })
    .join('');

  const newHtml = CONFIG.CARS.CATALOG.map((item) => {
    const check = canBuyNewCar(item.key);
    const clsCfg = getCarClassConfig(item.carClass);
    return `
      <div class="game-card compact">
        <div class="card-header">
          <div>
            <span class="class-pill ${item.carClass}">${clsCfg.name}</span>
            <strong>${escapeHtml(item.name)} (Новая)</strong>
            <div class="sub-meta">Исправность 100% • Без дефектов • Содержание ${formatRubles(clsCfg.dailyUpkeep)}/день</div>
          </div>
          <strong class="price-tag">${formatRubles(item.price)}</strong>
        </div>
        <button class="btn action-btn ${check.ok ? 'primary' : 'disabled'}" data-action="buy-new-car" data-catalog-key="${item.key}">
          <span>🚘 Купить из салона (${formatRubles(item.price)})</span>
          <small>${check.ok ? 'Полный бак и идеальное состояние' : escapeHtml(check.reason)}</small>
        </button>
      </div>
    `;
  }).join('');

  return `
    <div class="panel-header">
      <div>
        <h2>🚘 Автосалон и Рынок Б/У</h2>
        <p class="panel-sub">${
          hasWorkshop
            ? '🔧 Ваша Автомастерская бесплатно проверяет все б/у машины на скрытые дефекты!'
            : 'Постройте Автомастерскую, чтобы бесплатно видеть скрытые дефекты б/у машин до покупки.'
        }</p>
      </div>
    </div>

    <h3 class="section-title">Рынок с пробегом (скидки 35–60%)</h3>
    <div class="cards-list">${usedHtml}</div>

    <h3 class="section-title">Официальный автосалон (новые)</h3>
    <div class="cards-list">${newHtml}</div>
  `;
}

function renderConstructionPanel() {
  const state = getState();
  const idx =
    state.runtime.selectedSlotIndex !== null && state.runtime.selectedSlotIndex >= 0
      ? state.runtime.selectedSlotIndex
      : 0;
  const buildingTypes = Object.values(CONFIG.BUILDINGS.TYPES);

  const slotTabsHtml = state.buildings
    .map((slotB, sIdx) => {
      let icon = '🪵';
      if (slotB) {
        icon = slotB.isConstructing ? '⏳' : getBuildingConfig(slotB.type)?.icon || '🏢';
      }
      const activeCls = sIdx === idx ? 'active' : '';
      return `
        <button class="slot-chip ${activeCls}" data-action="pick-build-slot" data-slot="${sIdx}">
          ${icon} #${sIdx + 1}
        </button>
      `;
    })
    .join('');

  const b = state.buildings[idx];
  let selectedSlotContent = '';

  if (!b) {
    const buildButtons = buildingTypes
      .map((bt) => {
        const check = canStartBuildInSlot(idx, bt.id);
        return `
          <button class="btn action-btn ${check.ok ? 'secondary' : 'disabled'}" data-action="build-slot" data-slot="${idx}" data-btype="${bt.id}">
            <span>${bt.icon} ${escapeHtml(bt.name)} (${formatRubles(bt.baseCost)})</span>
            <small>${check.ok ? escapeHtml(bt.description) : escapeHtml(check.reason)}</small>
          </button>
        `;
      })
      .join('');

    selectedSlotContent = `
      <div class="game-card compact vip-border">
        <div class="card-header">
          <strong>🪵 Участок #${idx + 1} — Выберите здание для постройки</strong>
          <span class="badge idle">Свободен</span>
        </div>
        <div class="build-dock-grid">${buildButtons}</div>
      </div>
    `;
  } else {
    const cfg = getBuildingConfig(b.type);
    if (b.isConstructing) {
      const pct = Math.round((1 - b.buildRemainingSec / Math.max(1, b.buildTotalSec)) * 100);
      selectedSlotContent = `
        <div class="game-card compact vip-border">
          <div class="card-header">
            <strong>${cfg.icon} Слот #${idx + 1}: ${escapeHtml(cfg.name)} (строится → Ур. ${b.targetLevel})</strong>
            <span class="badge warn">Осталось ${Math.ceil(b.buildRemainingSec)} сек</span>
          </div>
          ${progressBarHtml(pct, 'warn', 'Строительные работы', `${pct}%`)}
          <button class="btn accent sm" data-action="ad-speedup-build">🎬 Ускорить стройку на 50% (Видео)</button>
        </div>
      `;
    } else {
      const upgCheck = canUpgradeSlot(idx);
      const discPct = Math.round((CONFIG.BUILDINGS.LEVEL_DISCOUNTS[b.level] || 0.5) * 100);
      selectedSlotContent = `
        <div class="game-card compact vip-border">
          <div class="card-header">
            <div>
              <strong>${cfg.icon} Слот #${idx + 1}: ${escapeHtml(cfg.name)} — Уровень ${b.level}/${CONFIG.BUILDINGS.MAX_LEVEL}</strong>
              <div class="sub-meta">${escapeHtml(cfg.description)} (Текущая выгода: −${discPct}%)</div>
            </div>
            <span class="badge good">${'★'.repeat(b.level)}</span>
          </div>
          <div class="tire-row">
            <button class="btn action-btn ${upgCheck.ok ? 'primary' : 'disabled'}" data-action="upgrade-slot" data-slot="${idx}">
              <span>⬆️ Улучшить до ур. ${Math.min(3, b.level + 1)} ${upgCheck.cost ? `(${formatRubles(upgCheck.cost)})` : ''}</span>
              <small>${upgCheck.ok ? (b.level + 1 === 2 ? 'Скидка вырастет до 60%' : 'Скидка 70%, +20% скорости и 2 поста!') : escapeHtml(upgCheck.reason)}</small>
            </button>
            <button class="btn ghost xs" data-action="demolish-slot" data-slot="${idx}">Снести</button>
          </div>
        </div>
      `;
    }
  }

  return `
    <div class="build-mode-header">
      <div>
        <strong>🧱 РЕЖИМ СТРОЙКИ АКТИВЕН</strong>
        <span class="sub-meta"> — кликните по участку <b>+1..+8</b> прямо на 3D-карте или выберите слот:</span>
      </div>
    </div>
    <div class="slot-chips-bar">${slotTabsHtml}</div>
    ${selectedSlotContent}
  `;
}

function renderHourlyChartBars(hourlyNet) {
  const maxAbs = Math.max(500, ...hourlyNet.map((v) => Math.abs(v)));
  return hourlyNet
    .map((val, h) => {
      const hPct = Math.max(4, Math.round((Math.abs(val) / maxAbs) * 100));
      const cls = val >= 0 ? 'pos' : 'neg';
      return `
        <div class="chart-col" title="${String(h).padStart(2, '0')}:00 — ${formatRubles(val)}">
          <div class="chart-bar ${cls}" style="height:${hPct}%"></div>
          <span>${h % 3 === 0 ? h : ''}</span>
        </div>
      `;
    })
    .join('');
}

function renderStatsPanel() {
  const state = getState();
  const pnl = getDailyPnLSummary(state.dailyStats);
  const prestige = getPrestigeStatus();
  const auth = state.runtime.auth;

  const lbRowsHtml = cachedLeaderboard.entries.length
    ? cachedLeaderboard.entries
        .map(
          (e) => `
          <div class="lb-row ${e.isCurrentUser ? 'me' : ''}">
            <span>#${e.rank} ${escapeHtml(e.name)}</span>
            <b>${formatRubles(e.score)}</b>
          </div>
        `
        )
        .join('')
    : `<div class="sub-meta">${
        auth.isAuthorized
          ? 'Нажмите «Обновить таблицу», чтобы загрузить топ владельцев таксопарков.'
          : 'Войдите через Яндекс ID, чтобы ваш таксопарк попал в общую таблицу лидеров!'
      }</div>`;

  return `
    <div class="panel-header">
      <div>
        <h2>📊 Финансы (P&L), Престиж и Лидерборд</h2>
        <p class="panel-sub">Суммарная оценка таксопарка: <b>${formatRubles(prestige.valuation)}</b> • Выполнено поездок: <b>${state.lifetimeStats.totalTripsCompleted}</b></p>
      </div>
    </div>

    <div class="game-card">
      <strong class="card-title">Отчёт о прибылях и убытках (День ${pnl.day})</strong>
      <div class="pnl-table">
        <div class="pnl-row income"><span>Выручка с заказов (${pnl.ordersCompleted} рейсов)</span><b>+${formatRubles(pnl.revenue)}</b></div>
        <div class="pnl-row income"><span>Бонусы, задания и продажа авто</span><b>+${formatRubles(pnl.bonuses)}</b></div>
        <div class="pnl-row expense"><span>Топливо (заправки)</span><b>−${formatRubles(pnl.fuel)}</b></div>
        <div class="pnl-row expense"><span>Автомойка</span><b>−${formatRubles(pnl.wash)}</b></div>
        <div class="pnl-row expense"><span>Зарплаты и найм водителей</span><b>−${formatRubles(pnl.salaries)}</b></div>
        <div class="pnl-row expense"><span>ТО, ремонты и шины</span><b>−${formatRubles(pnl.repairs)}</b></div>
        <div class="pnl-row expense"><span>Суточное содержание парка</span><b>−${formatRubles(pnl.upkeep)}</b></div>
        <div class="pnl-row expense"><span>Строительство и покупка авто</span><b>−${formatRubles(pnl.construction + pnl.carPurchases)}</b></div>
        <div class="pnl-row total"><span>Операционная прибыль дня</span><b class="${pnl.operatingProfit >= 0 ? 'good-txt' : 'bad-txt'}">${formatRubles(pnl.operatingProfit)}</b></div>
        <div class="pnl-row total"><span>Чистый денежный поток</span><b class="${pnl.netCashflow >= 0 ? 'good-txt' : 'bad-txt'}">${formatRubles(pnl.netCashflow)}</b></div>
      </div>

      <div class="chart-title">Почасовой баланс за сутки (00:00 – 23:00)</div>
      <div class="hourly-chart">${renderHourlyChartBars(pnl.hourlyNet)}</div>
    </div>

    <div class="game-card">
      <div class="card-header">
        <div>
          <strong>🌟 Федеральная франшиза (Престиж)</strong>
          <div class="sub-meta">Очков престижа: <b>${prestige.currentPoints}</b> (постоянный бонус +${prestige.currentBonusPercent}% ко всей выручке)</div>
        </div>
      </div>
      <p class="sub-meta">При оценке парка от 10 000 000 ₽ можно продать региональную сеть и начать новую с постоянным множителем дохода (+10% за каждое очко). Достижения и серия входов сохраняются.</p>
      <button class="btn action-btn ${prestige.canPrestige ? 'accent' : 'disabled'}" data-action="do-prestige">
        <span>🌟 Совершить Престиж (+${Math.max(1, prestige.pointsToGain)} очк. → +${prestige.nextBonusPercent}% к выручке)</span>
        <small>${prestige.canPrestige ? 'Доступно прямо сейчас!' : `Не хватает оценки парка: ${formatRubles(prestige.missingRubles)}`}</small>
      </button>
    </div>

    <div class="game-card">
      <div class="card-header">
        <strong>🏅 Лидерборд по стоимости таксопарка</strong>
        <button class="btn secondary xs" data-action="refresh-leaderboard">Обновить таблицу</button>
      </div>
      ${!auth.isAuthorized ? `<button class="btn primary sm" data-action="yandex-login" style="margin-bottom:8px;">🔑 Войти через Яндекс ID для участия в рейтинге</button>` : ''}
      <div class="lb-list">${lbRowsHtml}</div>
    </div>
  `;
}

function renderAchievementsPanel() {
  const state = getState();
  const rewardsScale = CONFIG.PROGRESSION.LOGIN_REWARDS_7_DAYS;
  const activeScaleDay = ((Math.max(1, state.loginStreak) - 1) % rewardsScale.length) + 1;

  const streakDaysHtml = rewardsScale
    .map((amt, i) => {
      const dayNum = i + 1;
      const done = dayNum < activeScaleDay || (dayNum === activeScaleDay && !state.pendingLoginReward);
      const current = dayNum === activeScaleDay && Boolean(state.pendingLoginReward);
      return `
        <div class="streak-cell ${done ? 'done' : ''} ${current ? 'current' : ''}">
          <span>День ${dayNum}</span>
          <b>${formatRubles(amt)}</b>
        </div>
      `;
    })
    .join('');

  const tasksHtml = state.dailyTasks.items
    .map((t) => {
      const pct = Math.round((t.progress / Math.max(1, t.target)) * 100);
      return `
        <div class="game-card compact">
          <div class="card-header">
            <strong>📋 ${escapeHtml(t.title)}</strong>
            <strong class="price-tag">+${formatRubles(t.reward)}</strong>
          </div>
          ${progressBarHtml(pct, t.completed ? 'good' : 'warn', `${t.progress} / ${t.target}`, `${pct}%`)}
          <button class="btn action-btn ${t.completed && !t.claimed ? 'primary' : 'disabled'}" data-action="claim-daily-task" data-task-id="${t.id}">
            <span>${t.claimed ? '✓ Награда получена' : t.completed ? `Забрать ${formatRubles(t.reward)}` : 'В процессе выполнения'}</span>
            <small>${t.claimed ? 'Ждите новых заданий завтра в 00:00' : t.completed ? 'Готово к выдаче!' : `Осталось: ${Math.max(0, Math.round((t.target - t.progress) * 10) / 10)}`}</small>
          </button>
        </div>
      `;
    })
    .join('');

  const achHtml = CONFIG.PROGRESSION.ACHIEVEMENTS.map((a) => {
    const unlocked = Boolean(state.achievements[a.id]);
    return `
      <div class="game-card compact ${unlocked ? 'ach-unlocked' : 'ach-locked'}">
        <div class="card-header">
          <div>
            <strong>${unlocked ? '🏆' : '🔒'} ${escapeHtml(a.title)}</strong>
            <div class="sub-meta">${escapeHtml(a.desc)}</div>
          </div>
          <span class="badge ${unlocked ? 'good' : 'idle'}">${unlocked ? 'Открыто' : a.reward > 0 ? `+${formatRubles(a.reward)}` : 'Престиж'}</span>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="panel-header">
      <div>
        <h2>🏆 Ежедневные задания и Достижения</h2>
        <p class="panel-sub">Текущая серия календарных входов: <b>${state.loginStreak} дн.</b> (увеличивает награды ежедневных заданий!)</p>
      </div>
    </div>

    <div class="game-card">
      <div class="card-header">
        <strong>📅 7-дневная серия входов</strong>
        ${
          state.pendingLoginReward
            ? `<button class="btn primary sm" data-action="claim-login-streak">Забрать ${formatRubles(state.pendingLoginReward.amount)}</button>`
            : '<span class="badge good">Получено сегодня ✓</span>'
        }
      </div>
      <div class="streak-grid">${streakDaysHtml}</div>
    </div>

    <h3 class="section-title">Задания на День ${state.gameTime.day}</h3>
    <div class="cards-list">${tasksHtml}</div>

    <h3 class="section-title">Достижения (${Object.keys(state.achievements).length}/${CONFIG.PROGRESSION.ACHIEVEMENTS.length})</h3>
    <div class="cards-list">${achHtml}</div>
  `;
}

function renderSettingsPanel() {
  const state = getState();
  const auth = state.runtime.auth;

  return `
    <div class="panel-header">
      <div>
        <h2>⚙️ Профиль Яндекс ID и Настройки</h2>
        <p class="panel-sub">Симуляция работает только при открытой вкладке и автоматически сохраняется каждые 30 секунд.</p>
      </div>
    </div>

    <div class="game-card highlight-owner">
      <div class="card-header">
        <div>
          <strong>☁️ Аккаунт Яндекс ID: ${escapeHtml(auth.playerName)}</strong>
          <div class="sub-meta">
            ${
              auth.isAuthorized
                ? 'Ваш прогресс надёжно привязан к Яндекс ID и автоматически синхронизируется между всеми вашими устройствами.'
                : 'Войдите через Яндекс ID, чтобы сохранять таксопарк в облаке, не потерять прогресс при очистке браузера и участвовать в лидерборде.'
            }
          </div>
        </div>
        <span class="badge ${auth.isAuthorized ? 'good' : 'warn'}">${auth.isAuthorized ? 'Облако активно ✓' : 'Гостевой режим'}</span>
      </div>
      <div class="tire-row" style="margin-top:10px;">
        ${
          !auth.isAuthorized
            ? `<button class="btn primary" data-action="yandex-login">🔑 Войти через Яндекс ID (облачное сохранение)</button>`
            : ''
        }
        <button class="btn secondary" data-action="manual-save">💾 Сохранить прогресс сейчас</button>
      </div>
    </div>

    <div class="game-card">
      <strong class="card-title">Параметры игры</strong>
      <div class="settings-list">
        <label class="setting-item">
          <span>🔊 Звуковые эффекты (WebAudio)</span>
          <input type="checkbox" data-action="toggle-sound" ${state.settings.soundEnabled ? 'checked' : ''}>
        </label>
        <label class="setting-item">
          <span>📲 Всплывающие уведомления о новых заказах</span>
          <input type="checkbox" data-action="toggle-order-popups" ${state.settings.orderPopupsEnabled !== false ? 'checked' : ''}>
        </label>
        <label class="setting-item">
          <span>🚕 Автоматически принимать заказы, когда вы сами на линии</span>
          <input type="checkbox" data-action="toggle-auto-orders" ${state.settings.autoAssignOrders ? 'checked' : ''}>
        </label>
      </div>

      <div class="tire-row" style="margin-top:14px;">
        ${
          !state.tutorial.completed
            ? `<button class="btn secondary sm" data-action="skip-tutorial">⏭️ Пропустить обучение</button>`
            : ''
        }
        <button class="btn ghost sm" data-action="restart-tutorial">🎓 Пройти обучение заново</button>
        <button class="btn warn sm" data-action="hard-reset">🗑️ Начать новую игру с нуля</button>
      </div>
    </div>
  `;
}

export function renderActivePanel() {
  panelDirty = false;
  const state = getState();
  const activeTab = state.runtime.activeTab;

  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-nav-tab') === activeTab);
  });

  const drawer = document.getElementById('panel-drawer');
  const territoryHud = document.getElementById('territory-floating-controls');
  updateGoOnlineDockDom();

  if (!drawer) return;

  if (activeTab === 'territory') {
    drawer.classList.remove('open', 'build-mode-sheet');
    drawer.innerHTML = '';
    if (territoryHud) {
      territoryHud.style.display = 'flex';
      territoryHud.innerHTML = renderTerritoryOverlayControls();
    }
    return;
  }

  if (territoryHud) {
    territoryHud.style.display = 'none';
  }

  const isBuildSheet = activeTab === 'construction';
  drawer.classList.toggle('build-mode-sheet', isBuildSheet);

  let bodyHtml = '';
  switch (activeTab) {
    case 'garage':
      bodyHtml = renderGaragePanel();
      break;
    case 'orders':
      bodyHtml = renderOrdersPanel();
      break;
    case 'drivers':
      bodyHtml = renderDriversPanel();
      break;
    case 'dealership':
      bodyHtml = renderDealershipPanel();
      break;
    case 'construction':
      bodyHtml = renderConstructionPanel();
      break;
    case 'stats':
      bodyHtml = renderStatsPanel();
      break;
    case 'achievements':
      bodyHtml = renderAchievementsPanel();
      break;
    case 'settings':
      bodyHtml = renderSettingsPanel();
      break;
    default:
      bodyHtml = '';
      break;
  }

  drawer.classList.add('open');
  const closeBtnText =
    activeTab === 'construction' ? '✕ Выйти из режима стройки' : '✕ На карту базы';
  drawer.innerHTML = `
    <div class="drawer-inner">
      <button class="drawer-close-btn" data-action="close-drawer" title="Вернуться к обычному обзору базы">${closeBtnText}</button>
      ${bodyHtml}
    </div>
  `;
}

async function refreshLeaderboardData() {
  if (cachedLeaderboard.loading) return;
  cachedLeaderboard.loading = true;
  const data = await fetchParkLeaderboardEntries();
  cachedLeaderboard = { loading: false, ...data };
  if (getState().runtime.activeTab === 'stats') {
    renderActivePanel();
  }
}

function setupDelegatedEvents() {
  document.addEventListener('pointerdown', () => {
    unlockAudioOnGesture();
  }, { passive: true });

  document.addEventListener('click', async (e) => {
    const target = e.target.closest('[data-action], [data-nav-tab]');
    if (!target) return;

    const navTab = target.getAttribute('data-nav-tab');
    if (navTab) {
      playSfx('click');
      // Повторное нажатие на «Стройка» выключает режим стройки и возвращает к чистому обзору базы
      if (navTab === 'construction' && getState().runtime.activeTab === 'construction') {
        setActiveTab('territory');
        return;
      }
      if (navTab === 'construction' && getState().runtime.selectedSlotIndex === null) {
        const firstEmpty = getState().buildings.findIndex((b) => b === null);
        setSelectedSlotIndex(firstEmpty >= 0 ? firstEmpty : 0);
      }
      setActiveTab(navTab);
      if (navTab === 'stats') {
        refreshLeaderboardData();
      }
      if (navTab === 'territory') {
        tryShowInterstitialAd();
      }
      return;
    }

    const action = target.getAttribute('data-action');
    if (!action) return;

    switch (action) {
      case 'close-drawer':
        playSfx('click');
        setActiveTab('territory');
        break;

      case 'switch-tab': {
        const tab = target.getAttribute('data-tab') || 'garage';
        playSfx('click');
        setActiveTab(tab);
        break;
      }

      case 'start-tutorial-now': {
        playSfx('service_done');
        acceptTutorialWelcome();
        syncTutorialWelcomeModal();
        const step = getActiveTutorialStep();
        if (step?.targetTab) {
          setActiveTab(step.targetTab);
        }
        updateTopBarDom();
        renderActivePanel();
        break;
      }

      case 'skip-tutorial':
        playSfx('click');
        skipTutorial();
        syncTutorialWelcomeModal();
        updateTopBarDom();
        renderActivePanel();
        saveGame({ flushCloud: false });
        showToast('Обучение пропущено. Повторить можно в разделе «Профиль».', 'info');
        break;

      case 'restart-tutorial':
        playSfx('click');
        restartTutorial();
        syncTutorialWelcomeModal();
        updateTopBarDom();
        renderActivePanel();
        break;

      case 'dismiss-order-popup': {
        const orderId = target.getAttribute('data-order-id');
        removeIncomingOrderPopup(orderId);
        break;
      }

      case 'accept-order-from-popup': {
        const orderId = target.getAttribute('data-order-id');
        const res = acceptOrderById(orderId, { manualClick: true });
        removeIncomingOrderPopup(orderId);
        if (!res.ok) {
          playSfx('warning');
          showToast(res.reason, 'warn');
        } else {
          showToast('Заказ принят! Машина выехала на маршрут.', 'good');
        }
        panelDirty = true;
        break;
      }

      case 'open-orders-from-popup': {
        const orderId = target.getAttribute('data-order-id');
        removeIncomingOrderPopup(orderId);
        playSfx('click');
        setActiveTab('orders');
        break;
      }

      case 'toggle-pause': {
        const nextManual = !getState().runtime.pauseReasons.manual;
        setPauseReason('manual', nextManual);
        updateTopBarDom();
        break;
      }

      case 'zoom-in':
        adjustCameraZoom(0.14);
        break;

      case 'zoom-out':
        adjustCameraZoom(-0.14);
        break;

      case 'zoom-reset':
        resetCameraView();
        break;

      case 'yandex-login': {
        const res = await openYandexAuthDialog();
        if (!res.ok && res.reason) {
          showToast(res.reason, 'warn');
        } else if (res.ok) {
          showToast('Вы успешно авторизованы через Яндекс ID!', 'good');
          refreshLeaderboardData();
        }
        panelDirty = true;
        break;
      }

      case 'manual-save': {
        await saveGame({ flushCloud: true });
        playSfx('service_done');
        showToast(
          getState().runtime.auth.isAuthorized
            ? 'Сохранено локально и в облаке Яндекс ID!'
            : 'Сохранено локально (войдите в Яндекс ID для облака)',
          'good'
        );
        panelDirty = true;
        break;
      }

      case 'toggle-player-online': {
        const carId = target.getAttribute('data-car-id') || null;
        const res = togglePlayerDriverOnLine(carId);
        if (!res.ok) {
          playSfx('warning');
          showToast(res.reason, 'warn');
        }
        panelDirty = true;
        updateTopBarDom();
        renderOrderPopupsDom();
        break;
      }

      case 'player-drive-this': {
        const carId = target.getAttribute('data-car-id');
        if (getState().playerDriver.isOnLine) {
          togglePlayerDriverOnLine();
        }
        const res = togglePlayerDriverOnLine(carId);
        if (!res.ok) {
          playSfx('warning');
          showToast(res.reason, 'warn');
        }
        panelDirty = true;
        updateTopBarDom();
        renderOrderPopupsDom();
        break;
      }

      case 'car-service': {
        const carId = target.getAttribute('data-car-id');
        const srv = target.getAttribute('data-service');
        const season = getCurrentSeasonConfig();
        const fallbackTire = season.id === 'winter' ? 'winter' : season.id === 'summer' ? 'summer' : 'allseason';
        const chosenTire = selectedTireByCar[carId] || fallbackTire;
        const res = startCarService(carId, srv, srv === 'tire_change' ? chosenTire : null);
        if (!res.ok) {
          playSfx('warning');
          showToast(res.reason, 'warn');
        }
        panelDirty = true;
        break;
      }

      case 'sell-car': {
        const carId = target.getAttribute('data-car-id');
        const res = sellCar(carId);
        if (!res.ok) showToast(res.reason, 'warn');
        panelDirty = true;
        break;
      }

      case 'accept-order': {
        const orderId = target.getAttribute('data-order-id');
        const res = acceptOrderById(orderId, { manualClick: true });
        if (!res.ok) {
          playSfx('warning');
          showToast(res.reason, 'warn');
        }
        panelDirty = true;
        break;
      }

      case 'hire-candidate': {
        const candId = target.getAttribute('data-candidate-id');
        const res = hireDriverCandidate(candId);
        if (!res.ok) {
          playSfx('warning');
          showToast(res.reason, 'warn');
        }
        panelDirty = true;
        break;
      }

      case 'auto-assign-drivers':
        autoAssignDriversToCars();
        panelDirty = true;
        break;

      case 'rest-driver': {
        const drvId = target.getAttribute('data-driver-id');
        const res = sendDriverToRestNow(drvId);
        if (!res.ok) showToast(res.reason, 'warn');
        panelDirty = true;
        break;
      }

      case 'fire-driver': {
        const drvId = target.getAttribute('data-driver-id');
        const res = fireDriver(drvId);
        if (!res.ok) showToast(res.reason, 'warn');
        panelDirty = true;
        break;
      }

      case 'buy-new-car': {
        const key = target.getAttribute('data-catalog-key');
        const res = buyNewCar(key);
        if (!res.ok) {
          playSfx('warning');
          showToast(res.reason, 'warn');
        }
        panelDirty = true;
        break;
      }

      case 'buy-used-car': {
        const offerId = target.getAttribute('data-offer-id');
        const res = buyUsedCar(offerId);
        if (!res.ok) {
          playSfx('warning');
          showToast(res.reason, 'warn');
        }
        panelDirty = true;
        break;
      }

      case 'pick-build-slot': {
        const slot = Number(target.getAttribute('data-slot'));
        playSfx('click');
        setSelectedSlotIndex(slot);
        renderActivePanel();
        break;
      }

      case 'build-slot': {
        const slot = Number(target.getAttribute('data-slot'));
        const btype = target.getAttribute('data-btype');
        const res = startBuildInSlot(slot, btype);
        if (!res.ok) {
          playSfx('warning');
          showToast(res.reason, 'warn');
        }
        panelDirty = true;
        break;
      }

      case 'upgrade-slot': {
        const slot = Number(target.getAttribute('data-slot'));
        const res = startUpgradeInSlot(slot);
        if (!res.ok) {
          playSfx('warning');
          showToast(res.reason, 'warn');
        }
        panelDirty = true;
        break;
      }

      case 'demolish-slot': {
        const slot = Number(target.getAttribute('data-slot'));
        const res = demolishBuildingInSlot(slot);
        if (!res.ok) showToast(res.reason, 'warn');
        panelDirty = true;
        break;
      }

      case 'claim-daily-task': {
        const taskId = target.getAttribute('data-task-id');
        const res = claimDailyTaskReward(taskId);
        if (!res.ok) showToast(res.reason, 'warn');
        panelDirty = true;
        break;
      }

      case 'claim-login-streak': {
        const res = claimLoginStreakReward();
        if (!res.ok) showToast(res.reason, 'warn');
        panelDirty = true;
        updateTopBarDom();
        break;
      }

      case 'ad-boost-revenue': {
        const res = await activateRewardedRevenueBoost();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        panelDirty = true;
        updateTopBarDom();
        break;
      }

      case 'ad-instant-repair': {
        const carId = target.getAttribute('data-car-id') || null;
        const res = await activateRewardedInstantRepair(carId);
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        panelDirty = true;
        break;
      }

      case 'ad-speedup-build': {
        const res = await activateRewardedBuildSpeedup();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        panelDirty = true;
        break;
      }

      case 'do-prestige': {
        const res = await executePrestigeReset();
        if (!res.ok) showToast(res.reason, 'warn');
        else showToast(`Престиж выполнен! Получено очков: +${res.gainedPoints}`, 'good');
        panelDirty = true;
        break;
      }

      case 'refresh-leaderboard':
        playSfx('click');
        await refreshLeaderboardData();
        break;

      case 'hard-reset': {
        if (target.dataset.confirming !== '1') {
          target.dataset.confirming = '1';
          target.textContent = '⚠️ Нажмите ещё раз для полного сброса';
          setTimeout(() => {
            if (target.isConnected) {
              target.dataset.confirming = '0';
              target.textContent = '🗑️ Начать новую игру с нуля';
            }
          }, 4000);
          return;
        }
        activeOrderPopups.length = 0;
        renderOrderPopupsDom();
        resetStateForNewGame({ preserveMeta: false });
        generateUsedCarOffers();
        generateDailyTasksForDay(1);
        await saveGame({ flushCloud: true });
        syncTutorialWelcomeModal();
        showToast('Начата новая игра!', 'info');
        panelDirty = true;
        break;
      }

      default:
        break;
    }
  });

  document.addEventListener('change', (e) => {
    const target = e.target;
    const action = target.getAttribute('data-action');
    if (!action) return;

    if (action === 'select-tire-type') {
      const carId = target.getAttribute('data-car-id');
      selectedTireByCar[carId] = target.value;
      panelDirty = true;
      renderActivePanel();
    } else if (action === 'assign-driver-car') {
      const drvId = target.getAttribute('data-driver-id');
      const res = assignDriverToCar(drvId, target.value || null);
      if (!res.ok) showToast(res.reason, 'warn');
      panelDirty = true;
      renderActivePanel();
    } else if (action === 'toggle-sound') {
      updateSettings({ soundEnabled: target.checked });
    } else if (action === 'toggle-order-popups') {
      updateSettings({ orderPopupsEnabled: target.checked });
      if (!target.checked) {
        activeOrderPopups.length = 0;
      }
      renderOrderPopupsDom();
    } else if (action === 'toggle-auto-orders') {
      updateSettings({ autoAssignOrders: target.checked });
      panelDirty = true;
    }
  });
}

function buildNavBarsDom() {
  const sideNav = document.getElementById('desktop-side-nav');
  const bottomNav = document.getElementById('mobile-bottom-nav');

  const html = NAV_ITEMS.map(
    (item) => `
      <button class="nav-btn" data-nav-tab="${item.id}">
        <span class="nav-icon">${item.icon}</span>
        <span class="nav-label">${item.label}</span>
        ${
          item.id === 'orders' || item.id === 'achievements'
            ? `<span class="nav-badge" data-nav-badge="${item.id}" style="display:none"></span>`
            : ''
        }
      </button>
    `
  ).join('');

  if (sideNav) sideNav.innerHTML = html;
  if (bottomNav) bottomNav.innerHTML = html;
}

export function initUi() {
  buildNavBarsDom();
  setupDelegatedEvents();

  const markDirty = () => {
    panelDirty = true;
  };

  subscribe('tab_changed', () => {
    renderActivePanel();
    resizeTerritoryCanvas();
  });

  subscribe('canvas_slot_clicked', ({ slotIndex }) => {
    if (getState().runtime.activeTab !== 'construction') return;
    playSfx('click');
    setSelectedSlotIndex(slotIndex);
    renderActivePanel();
  });

  subscribe('orders_changed', (payload) => {
    markDirty();
    if (payload?.action === 'add' && payload.order && !payload.silent) {
      enqueueIncomingOrderPopup(payload.order);
    } else if (payload?.action === 'remove' && payload.order) {
      removeIncomingOrderPopup(payload.order.id);
    }
  });

  subscribe('tutorial_completed', () => {
    playSfx('achievement');
    showToast('🎉 Обучение завершено! Теперь развивайте таксопарк до 10 000 000 ₽!', 'good');
  });

  subscribe('cars_changed', markDirty);
  subscribe('car_service_started', markDirty);
  subscribe('car_service_completed', markDirty);
  subscribe('drivers_changed', markDirty);
  subscribe('player_driver_changed', markDirty);
  subscribe('buildings_changed', markDirty);
  subscribe('building_completed', markDirty);
  subscribe('trips_changed', markDirty);
  subscribe('daily_tasks_changed', markDirty);
  subscribe('achievement_unlocked', markDirty);
  subscribe('auth_changed', () => {
    updateTopBarDom();
    markDirty();
  });
  subscribe('tutorial_changed', () => {
    updateTopBarDom();
    markDirty();
  });
  subscribe('season_changed', ({ season }) => {
    showToast(`${season.icon} Наступил новый сезон: ${season.name}!`, 'info');
  });
  subscribe('aggregator_blocked', ({ durationSec }) => {
    showToast(`⛔ Рейтинг ниже 3.0! Агрегатор заблокировал заказы на ${durationSec} сек.`, 'bad');
  });

  updateTopBarDom();
  renderActivePanel();
  renderOrderPopupsDom();
}

export function tickUi(dtSec) {
  // Таймеры жизни всплывающих уведомлений о новых заказах
  if (activeOrderPopups.length > 0 && !getState().runtime.isPaused) {
    let changedPopup = false;
    for (let i = activeOrderPopups.length - 1; i >= 0; i -= 1) {
      activeOrderPopups[i].ageSec += dtSec;
      const stillInQueue = getState().orders.some((o) => o.id === activeOrderPopups[i].orderId);
      if (!stillInQueue || activeOrderPopups[i].ageSec >= activeOrderPopups[i].ttlSec) {
        activeOrderPopups.splice(i, 1);
        changedPopup = true;
      }
    }
    if (changedPopup || hudTickerSec >= 0.35) {
      orderPopupsDirty = true;
    }
  }

  hudTickerSec += dtSec;
  if (orderPopupsDirty) {
    renderOrderPopupsDom();
  }

  if (hudTickerSec < 0.35 && !panelDirty) return;

  const shouldRefreshLiveTab =
    hudTickerSec >= 0.75 &&
    ['orders', 'garage', 'construction', 'drivers', 'stats', 'territory'].includes(
      getState().runtime.activeTab
    );

  const activeElTag = document.activeElement?.tagName;
  const selectFocused = activeElTag === 'SELECT';

  if (hudTickerSec >= 0.35) {
    hudTickerSec = 0;
    updateTopBarDom();
  }

  if ((panelDirty || shouldRefreshLiveTab) && !selectFocused) {
    renderActivePanel();
  }
}

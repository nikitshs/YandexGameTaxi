// js/ui.js
// Авторский интерфейс «Бортовой пульт и Таксометр»:
// 1) Верхняя капсула телеметрии таксометра + коробка скоростей времени ⏸ / 1× / 2× / 4×
// 2) Правая лента рации заказов и контракта развития
// 3) Круговые приборные датчики склада с сигналом «Резерв» <25% + Док из 5 хабов с тумблером-шашкой «НА ЛИНИЮ»
// 4) Выезжающая слева консоль управления без затемнения 3D-мира (с чистыми контурными SVG-иконками, 0 эмодзи)

import { CONFIG } from './config.js';
import {
  getState,
  getCarDisplayName,
  subscribe,
  setSimSpeed,
  setPauseReason,
  setActiveModal,
  updateSettings,
  resetStateForNewGame
} from './state.js';
import { L, getLang, formatNumber, formatDecimal, onLangChange } from './i18n.js';
import { svgIcon, seasonSvg, resourceSvg, zoneSvg } from './icons.js';
import {
  formatClock,
  getCurrentPeriodConfig,
  getCurrentSeasonConfig,
  getCombinedDemandMultiplier
} from './time.js';
import {
  formatRubles,
  getTotalRevenueMultiplier,
  getAdBoostRemainingSec,
  calculateParkValuation,
  getDailyPnLSummary
} from './economy.js';
import {
  getParkingCapacity,
  canUpgradeZone,
  startZoneUpgrade,
  hasAnyActiveConstruction,
  applyAdSpeedupToConstructions,
  getStaffLevel,
  canUpgradeStaffRole,
  upgradeStaffRole,
  isStationBroken,
  openStationRepairMiniGame
} from './buildings.js';
import {
  getResourceCapacity,
  getResourceStock,
  getWarehouseStorageLevel,
  getWarehouseUpgradeCost,
  upgradeWarehouseStorage,
  sellDepotSurplus,
  previewSupplyOrder,
  placeSupplyOrder
} from './warehouse.js';
import {
  setClassFareOffset,
  setParkCommission,
  getPricingDemandMultiplier,
  getTariffCompetitivenessSummary,
  hasResearch,
  buyResearchUpgrade,
  getMarketingUpgradeCost,
  upgradeMarketingChannel,
  getMarketingBonuses,
  depositToBank,
  withdrawFromBank,
  getBranchUpgradeCost,
  upgradeBranch,
  getNetworkSummary
} from './tycoon.js';
import {
  getMarketResourceMultiplier,
  getMarketResourceUnitCost,
  getMarketContractorUnitCost,
  getCompetitorOffsetPercent,
  refillDriverCafe,
  setPromoPlazaFocus,
  ensureTenderOffersPopulated,
  acceptCorporateTender,
  acceptRaiseDemand,
  rejectRaiseDemand
} from './market.js';
import {
  getCarClassConfig,
  isElectricCar,
  getTireName,
  canBuyNewCar,
  buyNewCar,
  canBuyUsedCar,
  buyUsedCar,
  canSellCar,
  sellCar,
  sendCarToBay,
  openMiniGameForWaitingCar,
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
  getMaxOrderQueueSize,
  checkOrderAcceptability,
  acceptOrderById,
  isAutoDispatchUnlocked,
  isAutoDispatchActive,
  estimateOrderDurationSec
} from './orders.js';
import {
  getCurrentQuestStatus,
  claimCurrentQuestReward,
  claimLoginStreakReward,
  getRewardedCashGrantAmount,
  getRewardedCashCooldownSec,
  activateRewardedCashGrant,
  activateRewardedRevenueBoost,
  activateRewardedSupplyDrop,
  activateRewardedInstantRepair,
  buyIapProduct,
  getPrestigeStatus,
  executePrestigeReset
} from './tasks.js';
import {
  openYandexAuthDialog,
  fetchParkLeaderboardEntries,
  getProductPriceLabel,
  showRewardedVideoAd,
  tryShowInterstitialAd
} from './sdk.js';
import { saveGame } from './save.js';
import { resetCameraView } from './render.js';
import { playSfx, unlockAudioOnGesture } from './audio.js';
import {
  openFineDocumentModal,
  isFineDocumentOpen,
  isFineOverdue,
  isDriverSuspendedByFines,
  getUnpaidFinesForDriver,
  getTotalUnpaidFinesAmount,
  calculateDriverFineChance
} from './fines.js';

let consoleDirty = true;
let hudTickerSec = 0;
let toastTimeoutId = null;
let cachedLeaderboard = { loading: false, entries: [] };
let selectedTireByCar = {};
let lastConsoleKey = '';
let lastConsoleHeadHtml = '';
let lastConsoleTabsHtml = '';
let lastConsoleBodyHtml = '';
let pointerDownInConsole = false;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function barHtml(pct, cls, leftLabel, rightLabel) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return `
    <div class="stat-bar">
      <div class="stat-bar-head"><span>${escapeHtml(leftLabel)}</span><span>${escapeHtml(rightLabel)}</span></div>
      <div class="stat-bar-track"><div class="stat-bar-fill ${cls}" style="width:${p}%"></div></div>
    </div>
  `;
}

function condClass(val) {
  return val >= 65 ? 'good' : val >= 35 ? 'warn' : 'bad';
}

export function showToast(message, kind = 'good') {
  const el = document.getElementById('toast-banner');
  if (!el) return;
  const clean = String(message || '').replace(/✅/g, '').trim();
  el.textContent = clean;
  el.className = `toast-banner visible ${kind}`;
  if (toastTimeoutId) clearTimeout(toastTimeoutId);
  toastTimeoutId = setTimeout(() => el.classList.remove('visible'), 3200);
}

// --- РЕНДЕР БОРТОВОГО КОКПИТА ---

export function renderHudAll() {
  const state = getState();
  const season = getCurrentSeasonConfig(state.gameTime.seasonIndex);
  const period = getCurrentPeriodConfig(state.gameTime.minuteOfDay);
  const demandMult =
    getCombinedDemandMultiplier(state.gameTime) *
    getMarketingBonuses().demandMultiplier *
    getPricingDemandMultiplier();
  const revMult = getTotalRevenueMultiplier();
  const adRem = getAdBoostRemainingSec();
  const paused = state.runtime.pauseReasons.manual;
  const spd = state.runtime.simSpeed || 1;

  // 1. Верхняя капсула телеметрии таксометра
  const pod = document.getElementById('telemetry-pod');
  if (pod) {
    const multHtml =
      adRem > 0
        ? `<span class="meter-mult">×${revMult.toFixed(1)} · ${Math.ceil(adRem / 60)}m</span>`
        : revMult > 1.01
          ? `<span class="meter-mult">×${revMult.toFixed(2)}</span>`
          : '';

    pod.innerHTML = `
      <div class="checker-strip"></div>
      <div class="telemetry-inner">
        <div class="meter-block">
          ${svgIcon('wallet', 17)}
          <span class="meter-money">${formatRubles(state.money)}</span>
          ${multHtml}
        </div>

        <div class="meter-block">
          <span class="led-dot ${state.parkRating < 3.8 ? 'warn' : ''}"></span>
          <span class="meter-rating">${svgIcon('star', 15)} ${state.parkRating.toFixed(2)}</span>
        </div>

        <div class="meter-block meter-clock">
          <span class="meter-clock-top">
            ${seasonSvg(season.id, 15)}
            <span>${L('Д.', 'D.')}${state.gameTime.day} · ${formatClock(state.gameTime.minuteOfDay)}</span>
          </span>
          <span class="meter-clock-sub">${L(period.ru, period.en)} · ×${demandMult.toFixed(1)}</span>
        </div>

        <div class="gearbox-controls" role="group" aria-label="${L('Скорость симуляции', 'Simulation Speed')}">
          <button class="gear-btn ${paused ? 'paused' : ''}" data-action="pause-sim" aria-pressed="${paused}" aria-label="${L('Пауза', 'Pause')}">
            ${svgIcon('pause', 14)}
          </button>
          <button class="gear-btn ${!paused && spd === 1 ? 'active' : ''}" data-action="set-speed" data-speed="1" aria-pressed="${!paused && spd === 1}">1×</button>
          <button class="gear-btn ${!paused && spd === 2 ? 'active' : ''}" data-action="set-speed" data-speed="2" aria-pressed="${!paused && spd === 2}">2×</button>
          <button class="gear-btn ${!paused && spd === 4 ? 'active' : ''}" data-action="set-speed" data-speed="4" aria-pressed="${!paused && spd === 4}">4×</button>
          <button class="icon-ctrl-btn" data-action="toggle-mute" aria-label="${L('Звук', 'Sound')}">
            ${svgIcon(state.settings.soundEnabled ? 'volume' : 'mute', 15)}
          </button>
          <button class="icon-ctrl-btn" data-action="reset-cam" aria-label="${L('Центрировать камеру', 'Reset Camera')}">
            ${svgIcon('compass', 15)}
          </button>
        </div>
      </div>
    `;
  }

  // 2. Правая лента рации заказов и контракта развития
  const feed = document.getElementById('dispatch-feed');
  if (feed) {
    const quest = getCurrentQuestStatus();
    const loginHtml = state.pendingLoginReward
      ? `
        <div class="feed-card contract-card ready" data-action="claim-login-streak">
          <div class="contract-head">
            <span>${svgIcon('gift', 14)} ${L('ЕЖЕДНЕВНАЯ СМЕНА', 'SHIFT BONUS')} #${state.pendingLoginReward.streak}</span>
          </div>
          <div class="contract-foot">
            <span class="contract-prog">${L('Забрать бонус', 'Claim reward')}</span>
            <span class="contract-reward">+${formatRubles(state.pendingLoginReward.amount)}</span>
          </div>
        </div>
      `
      : '';

    const opCfg = CONFIG.STAFF_ROLES.dispatcher;
    const autoUnlocked = isAutoDispatchUnlocked();
    const autoActive = isAutoDispatchActive();
    const autoModeHtml = autoUnlocked
      ? `<button class="btn ${autoActive ? 'emerald' : 'ghost'} full radio-op-btn" data-action="toggle-auto-dispatch">
          ${svgIcon('radar', 13)} <span>${autoActive ? L('Оператор: Авто ВКЛ', 'Operator: Auto ON') : L('Оператор: Пауза', 'Operator: Paused')}</span>
        </button>`
      : `<button class="btn ghost full radio-op-btn" data-action="open-hub" data-hub="staff" data-sub="specialists">
          ${svgIcon('radar', 13)} <span>${L('Оператор эфира', 'Radio Operator')} · ${formatRubles(opCfg.costs[0])}</span>
        </button>`;

    const topOrders = state.orders
      .map((ord) => ({ ord, check: checkOrderAcceptability(ord) }))
      .sort((a, b) => Number(b.check.ok) - Number(a.check.ok))
      .slice(0, 2);
    const ordersHtml = topOrders.length
      ? topOrders
          .map(({ ord, check }) => {
            const cls = getOrderClassConfig(ord.orderClass);
            const isManualBonus = Boolean(check.ok && check.crew?.driver?.isPlayer);
            const payout = Math.round(ord.fare * revMult * (isManualBonus ? 1.5 : 1.0));
            return `
              <div class="radio-order-item">
                <div class="card-top">
                  <span class="pill ${ord.orderClass}">${L(cls.ru, cls.en)}${ord.isVip ? ' · VIP' : ''}</span>
                  <span class="radio-fare">+${formatRubles(payout)}${isManualBonus ? ' ×1.5' : ''}</span>
                </div>
                <div class="radio-route">
                  <span>${escapeHtml(ord.from)} → ${escapeHtml(ord.to)} · ${formatDecimal(ord.distanceKm, 1)} ${L('км', 'km')} (~${Math.round(estimateOrderDurationSec(ord.distanceKm))}${L('с', 's')})</span>
                </div>
                ${
                  check.ok
                    ? `<button class="btn amber full" data-action="accept-order" data-order-id="${ord.id}">
                        ${svgIcon('taxi', 14)} <span>${isManualBonus ? L('Поехать ×1.5', 'Drive ×1.5') : L('Подать', 'Dispatch')} (${escapeHtml(getCarDisplayName(check.crew.car))})</span>
                      </button>`
                    : `<div class="card-sub">${escapeHtml(check.reason)}</div>`
                }
              </div>
            `;
          })
          .join('')
      : `<div class="card-sub">${L('Ожидание вызовов по рации...', 'Listening for incoming calls...')}</div>`;

    const finesCount = (state.fines || []).length;
    const finesTotal = getTotalUnpaidFinesAmount();
    const finesAlertHtml = finesCount > 0
      ? `
        <div class="feed-card fine-alert-card" data-action="open-hub" data-hub="fines">
          <div class="contract-head">
            <span>${svgIcon('document', 14)} ${L('ШТРАФЫ ГИБДД', 'TRAFFIC FINES')} (${finesCount})</span>
            <span>${formatRubles(finesTotal)}</span>
          </div>
          <div class="contract-foot">
            <span class="contract-prog">${L('Откройте и подпишите квитанцию', 'Open & sign fine document')}</span>
            <span class="contract-reward">${L('ОПЛАТИТЬ', 'PAY')}</span>
          </div>
        </div>
      `
      : '';

    const fuelPrice = getMarketResourceUnitCost('fuel');
    const fuelPct = Math.round((getMarketResourceMultiplier('fuel') - 1) * 100);
    const compPct = getCompetitorOffsetPercent();
    const mktEv = state.market?.activeEvent;
    const fuelTag = fuelPct >= 0 ? `+${fuelPct}%` : `${fuelPct}%`;
    const compTag = compPct >= 0 ? `+${compPct}%` : `${compPct}%`;
    const marketHtml = `
      <div class="feed-card market-card ${mktEv ? `ev-${mktEv.kind}` : ''}">
        <div class="contract-head" data-action="open-hub" data-hub="empire" data-sub="pricing">
          <span>${svgIcon('chart', 13)} ${L('РЫНОК И КОНКУРЕНТЫ', 'MARKET TICKER')}</span>
          <span>${mktEv ? `${Math.ceil(mktEv.remainingHours)}${L('ч', 'h')}` : L('НОРМА', 'STABLE')}</span>
        </div>
        <div class="market-metrics-row">
          <button class="market-chip ${fuelPct > 15 ? 'surge' : fuelPct < -12 ? 'deal' : ''}" data-action="open-hub" data-hub="supply" data-sub="warehouse">
            ${L('АИ-95:', 'Fuel:')} <b>${fuelPrice}₽</b> (${fuelTag})
          </button>
          <button class="market-chip ${compPct >= 15 ? 'surge' : compPct <= -10 ? 'deal' : ''}" data-action="open-hub" data-hub="empire" data-sub="pricing">
            ${L('Рынок:', 'Rivals:')} <b>${compTag}</b>
          </button>
        </div>
        ${mktEv ? `<div class="market-ev-line">${escapeHtml(L(mktEv.ru, mktEv.en))}</div>` : ''}
      </div>
    `;

    feed.innerHTML = `
      <div class="feed-card contract-card ${quest.completed ? 'ready' : ''}" data-action="quest-card-click">
        <div class="contract-head">
          <span>${svgIcon('target', 14)} ${L('КОНТРАКТ РАЗВИТИЯ', 'PARK OBJECTIVE')}</span>
          <span>#${quest.index + 1}</span>
        </div>
        <div class="contract-title">${escapeHtml(quest.title)}</div>
        <div class="contract-foot">
          <span class="contract-prog">${quest.current} / ${quest.target}</span>
          <span class="contract-reward">${quest.completed ? L('ЗАБРАТЬ ', 'CLAIM ') : ''}+${formatRubles(quest.reward)}</span>
        </div>
      </div>
      ${marketHtml}
      ${finesAlertHtml}
      ${loginHtml}
      <div class="feed-card radio-feed-card">
        <div class="radio-header">
          <span>${svgIcon('radar', 14)} ${L('РАЦИЯ ЭФИРА', 'DISPATCH RADIO')} (${state.orders.length}/${getMaxOrderQueueSize()})</span>
          <button class="radio-header-btn" data-action="open-hub" data-hub="orders">${L('Все', 'All')}</button>
        </div>
        ${ordersHtml}
        ${autoModeHtml}
      </div>
    `;
  }

  // 2.5 Срочное предупреждение о требовании повышения зарплаты сотрудника
  const raiseEl = document.getElementById('raise-alert-banner');
  if (raiseEl) {
    const demand = (state.raiseDemands || [])[0];
    if (demand) {
      const pct = Math.max(0, Math.min(100, Math.round((demand.remainingSec / Math.max(1, demand.totalSec)) * 100)));
      raiseEl.innerHTML = `
        <div class="raise-alert-card">
          <div class="raise-alert-top">
            <strong>${svgIcon('alert', 16)} ${escapeHtml(demand.name)} (${escapeHtml(demand.roleTitle)}) ${L('требует прибавку!', 'demands a raise!')}</strong>
            <span class="pill bad">${Math.ceil(demand.remainingSec)}${L('с', 's')}</span>
          </div>
          <div class="raise-alert-sub">${L('Ставка:', 'Wage:')} ${demand.currentWage} → <b>${demand.requestedWage} ₽/${L('ч', 'h')}</b> (+${demand.raisePct}%). ${L('Если не повысить — уволится!', 'Refusal or timeout leads to resignation!')}</div>
          <div class="stat-bar-track"><div class="stat-bar-fill bad" style="width:${pct}%"></div></div>
          <div class="btn-row">
            <button class="btn emerald" style="flex:1" data-action="accept-raise" data-id="${demand.id}">${L('Повысить зарплату', 'Approve Raise')}</button>
            <button class="btn danger" data-action="reject-raise" data-id="${demand.id}">${L('Отказать', 'Decline')}</button>
          </div>
        </div>
      `;
    } else {
      raiseEl.innerHTML = '';
    }
  }

  // 3. Плашка вызова на ручной пост (только когда машина уже подъехала к точке поста)
  const alertPill = document.getElementById('bay-alert-pill');
  if (alertPill) {
    const waitingCar = state.cars.find((c) => c.status === 'awaiting_manual' && c.serviceTask?.arrivedAtBay);
    if (waitingCar) {
      const iconName = waitingCar.serviceTask.type === 'refuel' ? 'fuel' : waitingCar.serviceTask.type === 'wash' ? 'droplet' : 'wrench';
      alertPill.innerHTML = `
        <button class="bay-alert-btn" data-action="open-bay-minigame" data-car-id="${waitingCar.id}">
          ${svgIcon(iconName, 16)}
          <span>${L('Ручной пост ждёт:', 'Manual bay ready:')} ${escapeHtml(getCarDisplayName(waitingCar))}</span>
        </button>
      `;
    } else {
      alertPill.innerHTML = '';
    }
  }

  // 4. Круговые автомобильные датчики склада (с лампочкой резерва <25%)
  const gaugesEl = document.getElementById('instrument-gauges');
  if (gaugesEl) {
    const circumference = 75.4; // 2 * PI * 12
    gaugesEl.innerHTML = Object.values(CONFIG.WAREHOUSE.RESOURCES)
      .map((res) => {
        const cur = Math.round(getResourceStock(res.id));
        const cap = getResourceCapacity(res.id);
        const ratio = Math.max(0, Math.min(1, cur / Math.max(1, cap)));
        const offset = (circumference * (1 - ratio)).toFixed(1);
        const low = ratio < 0.25;
        const strokeColor = low ? '#ffb800' : res.color;

        return `
          <button class="gauge-dial ${low ? 'reserve' : ''}" data-action="open-hub" data-hub="supply" data-sub="warehouse" title="${escapeHtml(L(res.ru, res.en))}: ${cur}/${cap}">
            <span class="gauge-ring-wrap">
              <svg class="gauge-ring-svg" width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
                <circle cx="15" cy="15" r="12" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2.6"/>
                <circle cx="15" cy="15" r="12" fill="none" stroke="${strokeColor}" stroke-width="2.6" stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" stroke-linecap="round"/>
              </svg>
              ${resourceSvg(res.id, 13)}
            </span>
            <span class="gauge-val">${formatNumber(cur)}${L(res.unitRu, res.unitEn)}</span>
            ${low ? '<span class="reserve-lamp" aria-hidden="true"></span>' : ''}
          </button>
        `;
      })
      .join('');
  }

  // 5. Нижний автомобильный док хабов + центральный тумблер-шашка «НА ЛИНИЮ»
  const dockEl = document.getElementById('cockpit-dock');
  if (dockEl) {
    const activeHub = state.runtime.activeModal;
    const pd = state.playerDriver;
    const hasBroken = state.cars.some((c) => c.isBroken);
    const finesCount = (state.fines || []).length;

    dockEl.innerHTML = `
      <button class="dock-hub-btn ${activeHub === 'garage' ? 'active' : ''}" data-action="open-hub" data-hub="garage">
        ${svgIcon('taxi', 20)}
        <span>${L('Парк и База', 'Park & Cars')}</span>
        ${hasBroken ? '<span class="hub-alert-dot"></span>' : ''}
      </button>

      <button class="dock-hub-btn ${activeHub === 'supply' ? 'active' : ''}" data-action="open-hub" data-hub="supply">
        ${svgIcon('supply', 20)}
        <span>${L('Снабжение', 'Supply & P&L')}</span>
      </button>

      <button class="dock-taxi-switch ${pd.isOnLine ? 'online' : ''}" data-action="toggle-player-online">
        ${svgIcon('beacon', 20)}
        <span>${pd.isOnLine ? L('В СМЕНЕ', 'ON SHIFT') : L('НА ЛИНИЮ', 'GO ONLINE')}</span>
      </button>

      <button class="dock-hub-btn ${activeHub === 'staff' ? 'active' : ''}" data-action="open-hub" data-hub="staff">
        ${svgIcon('users', 20)}
        <span>${L('Сотрудники', 'Staff')}</span>
      </button>

      <button class="dock-hub-btn ${activeHub === 'fines' ? 'active' : ''}" data-action="open-hub" data-hub="fines">
        ${svgIcon('document', 20)}
        <span>${L('Штрафы', 'Fines')}</span>
        ${finesCount > 0 ? `<span class="hub-count-badge">${finesCount}</span>` : ''}
      </button>

      <button class="dock-hub-btn ${activeHub === 'empire' ? 'active' : ''}" data-action="open-hub" data-hub="empire">
        ${svgIcon('empire', 20)}
        <span>${L('Компания', 'Company')}</span>
      </button>
    `;
  }
}

// --- РЕНДЕР 5 ХАБОВ В БОКОВОЙ КОНСОЛИ СЛЕВА ---

function buildGarageHubView() {
  const state = getState();
  const sub = state.runtime.modalSubTab.garage || 'fleet';

  const tabsHtml = `
    <div class="console-tabs">
      <button class="subtab-btn ${sub === 'fleet' ? 'active' : ''}" data-action="hub-subtab" data-hub="garage" data-sub="fleet">
        ${svgIcon('taxi', 14)} <span>${L('Гараж', 'Fleet')} (${state.cars.length}/${getParkingCapacity()})</span>
      </button>
      <button class="subtab-btn ${sub === 'zones' ? 'active' : ''}" data-action="hub-subtab" data-hub="garage" data-sub="zones">
        ${svgIcon('building', 14)} <span>${L('Стройка базы', 'Base Zones')}</span>
      </button>
      <button class="subtab-btn ${sub === 'market' ? 'active' : ''}" data-action="hub-subtab" data-hub="garage" data-sub="market">
        ${svgIcon('tag', 14)} <span>${L('Автосалон', 'Dealership')}</span>
      </button>
    </div>
  `;

  if (sub === 'fleet') {
    const cards = state.cars
      .map((car) => {
        const cls = getCarClassConfig(car.class);
        const drv = getDriverAssignedToCar(car.id, true);
        const ev = isElectricCar(car);
        const sell = canSellCar(car.id);
        const tireChoice = selectedTireByCar[car.id] || car.tires.type;

        let statusHtml = `<span class="pill good">${L('На базе', 'Ready')}</span>`;
        if (car.isBroken) statusHtml = `<span class="pill bad">${L('Поломка', 'Broken')}</span>`;
        else if (car.status === 'on_trip') statusHtml = `<span class="pill comfort">${L('В рейсе', 'On Trip')}</span>`;
        else if (car.status === 'idle' && car.inCity) statusHtml = `<span class="pill good">${L('В городе', 'In City')}</span>`;
        else if (
          (car.status === 'awaiting_manual' || car.status === 'in_service' || car.status === 'in_repair') &&
          !car.serviceTask?.arrivedAtBay
        ) {
          statusHtml = `<span class="pill warn">${L('Едет на пост', 'Driving to bay')}</span>`;
        } else if (car.status === 'awaiting_manual') {
          statusHtml = `<button class="btn amber" data-action="open-bay-minigame" data-car-id="${car.id}">${L('Обслужить', 'Service')}</button>`;
        } else if (car.status === 'in_service' || car.status === 'in_repair') {
          statusHtml = `<span class="pill warn">${Math.ceil(car.serviceTask?.remainingSec || 0)}s</span>`;
        }

        return `
          <div class="game-card ${car.isBroken ? 'broken' : ''}">
            <div class="card-top">
              <div>
                <div class="card-title-row">
                  <span class="pill ${car.class}">${L(cls.ru, cls.en)}</span>
                  <span>${escapeHtml(getCarDisplayName(car))}</span>
                </div>
                <div class="card-sub">${L('Экипаж:', 'Crew:')} <b>${drv ? escapeHtml(drv.name) : L('Свободна', 'Unassigned')}</b> · ${formatNumber(car.mileage)} ${L('км', 'km')}</div>
              </div>
              ${statusHtml}
            </div>
            ${barHtml(car.fuel, condClass(car.fuel), ev ? L('Батарея EV', 'EV Battery') : L('Топливо', 'Fuel Tank'), `${Math.round(car.fuel)}%`)}
            ${barHtml(car.cleanliness, condClass(car.cleanliness), L('Чистота кузова', 'Cleanliness'), `${Math.round(car.cleanliness)}%`)}
            ${barHtml(car.condition, condClass(car.condition), L('Ресурс узлов', 'Condition'), `${car.condition}%`)}
            <div class="btn-row">
              <button class="btn ghost" data-action="send-car-bay" data-car-id="${car.id}" data-service="refuel">${svgIcon(ev ? 'bolt' : 'fuel', 14)} <span>${L('ТРК', 'Fuel')}</span></button>
              <button class="btn ghost" data-action="send-car-bay" data-car-id="${car.id}" data-service="wash">${svgIcon('droplet', 14)} <span>${L('Мойка', 'Wash')}</span></button>
              <button class="btn ghost" data-action="send-car-bay" data-car-id="${car.id}" data-service="maintenance">${svgIcon('wrench', 14)} <span>${car.isBroken ? L('Ремонт', 'Repair') : L('ТО', 'Service')}</span></button>
              <button class="btn amber" data-action="drive-this-car" data-car-id="${car.id}">${svgIcon('beacon', 14)} <span>${L('Сесть за руль', 'Drive')}</span></button>
            </div>
            <div class="btn-row">
              <select class="ui-select" style="flex:1" data-action="pick-tire" data-car-id="${car.id}" aria-label="${L('Тип шин', 'Tire Type')}">
                <option value="allseason" ${tireChoice === 'allseason' ? 'selected' : ''}>${getTireName('allseason')}</option>
                <option value="winter" ${tireChoice === 'winter' ? 'selected' : ''}>${getTireName('winter')}</option>
                <option value="summer" ${tireChoice === 'summer' ? 'selected' : ''}>${getTireName('summer')}</option>
              </select>
              <button class="btn ghost" data-action="send-car-bay" data-car-id="${car.id}" data-service="tire_change">${svgIcon('tire', 14)} <span>${L('Шины', 'Swap')}</span></button>
              <button class="btn danger" ${sell.ok ? '' : 'disabled'} data-action="sell-car" data-car-id="${car.id}">${L('Продать', 'Sell')}</button>
            </div>
          </div>
        `;
      })
      .join('');

    return { icon: 'taxi', title: L('Парк и Территория', 'Park & Fleet'), tabsHtml, bodyHtml: `<div class="cards-stack">${cards}</div>` };
  }

  if (sub === 'zones') {
    const speedup = hasAnyActiveConstruction()
      ? `<button class="btn ad-hero-cta full" data-action="ad-speedup-build">${svgIcon('video', 15)} <span>${L('Пропустить стройку мгновенно (Видео)', 'Skip Construction Instantly (Video)')}</span></button>`
      : '';

    const cards = Object.values(CONFIG.ZONES)
      .map((cfg) => {
        const z = state.zones[cfg.id];
        const lvl = z.level || 0;
        const check = canUpgradeZone(cfg.id);

        let actionHtml = '';
        if (z.isConstructing) {
          const pct = Math.round((1 - z.buildRemainingSec / Math.max(1, z.buildTotalSec)) * 100);
          actionHtml = `
            ${barHtml(pct, 'warn', L('Монтаж конструкции...', 'Building...'), `${Math.ceil(z.buildRemainingSec)}s`)}
            <button class="btn amber full" data-action="ad-speedup-build">${svgIcon('video', 14)} <span>${L('Завершить стройку за видео', 'Finish Now (Video)')}</span></button>
          `;
        } else if (lvl >= cfg.maxLevel) {
          actionHtml = `<span class="pill good">${svgIcon('check', 13)} ${L('Максимальный уровень', 'Max Level')}</span>`;
        } else {
          const lbl = lvl === 0 ? L('Выкупить и возвести', 'Unlock & Build') : `${L('Модернизировать до Ур.', 'Upgrade to Lvl')} ${lvl + 1}`;
          actionHtml = `<button class="btn amber full" ${check.ok ? '' : 'disabled'} data-action="upgrade-zone" data-zone="${cfg.id}">${lbl} — ${formatRubles(check.cost || 0)}</button>`;
        }

        const brokenHtml = z.isBroken
          ? `<button class="btn danger full" data-action="repair-station" data-zone-id="${cfg.id}">${svgIcon('wrench', 14)} <span>${L('Станция сломана — починить (мини-игра)', 'Station broken — Repair now')}</span></button>`
          : '';

        let plotControlHtml = '';
        if (lvl >= 1 && !z.isConstructing) {
          if (cfg.id === 'driver_cafe') {
            const cStock = Math.round(state.plotOps?.cafeStock || 0);
            const refillCost = Math.max(150, Math.round((100 - cStock) * CONFIG.PLOT_OPS.CAFE_REFILL_COST_PER_PCT));
            plotControlHtml = `
              ${barHtml(cStock, cStock > 25 ? 'good' : 'bad', L('Кофе и обеды водителям', 'Cafe Food & Coffee'), `${cStock}%`)}
              <button class="btn ${cStock < 40 ? 'amber' : 'ghost'} full" ${cStock >= 99 || state.money < refillCost ? 'disabled' : ''} data-action="refill-cafe">
                ${svgIcon('coffee', 14)} <span>${cStock >= 99 ? L('Запасы кафе полные', 'Cafe stocked') : `${L('Закупить продукты до 100%', 'Restock to 100%')} — ${formatRubles(refillCost)}`}</span>
              </button>
            `;
          } else if (cfg.id === 'promo_plaza') {
            const focus = state.plotOps?.promoFocus || 'balanced';
            const modeBtns = CONFIG.PLOT_OPS.PROMO_MODES.map((m) => `
              <button class="btn ${focus === m.id ? 'amber' : 'ghost'}" data-action="set-promo-focus" data-mode="${m.id}">${escapeHtml(L(m.ru, m.en))}</button>
            `).join('');
            plotControlHtml = `
              <div class="card-sub">${L('Акцент рекламы (+35% к заказам класса):', 'Ad target (+35% class demand):')}</div>
              <div class="btn-row">${modeBtns}</div>
            `;
          } else if (cfg.id === 'dispatch_hub') {
            const activeT = state.plotOps?.activeTender;
            if (activeT) {
              const tPct = Math.round((activeT.progress / Math.max(1, activeT.targetCount)) * 100);
              plotControlHtml = `
                <div class="card-sub"><b>${escapeHtml(L(activeT.ru, activeT.en))}</b> · +${formatRubles(activeT.reward)}</div>
                ${barHtml(tPct, 'good', `${activeT.progress}/${activeT.targetCount}`, `${Math.ceil(activeT.remainingHours)}${L('ч ост.', 'h left')}`)}
              `;
            } else {
              const offers = ensureTenderOffersPopulated();
              plotControlHtml = offers.map((tnd) => `
                <button class="btn ghost full" data-action="accept-tender" data-id="${tnd.id}">
                  <span>${escapeHtml(L(tnd.ru, tnd.en))}</span> <b>+${formatRubles(tnd.reward)}</b>
                </button>
              `).join('');
            }
          } else if (cfg.id === 'logistics_depot') {
            const fPrice = getMarketResourceUnitCost('fuel');
            const ePrice = getMarketResourceUnitCost('energy');
            plotControlHtml = `
              <div class="btn-row">
                <button class="btn ghost" style="flex:1" data-action="sell-depot-surplus" data-res="fuel">${L('Продать 50% АИ-95', 'Sell 50% Fuel')} (~${Math.round(fPrice * CONFIG.PLOT_OPS.DEPOT_SELL_FACTOR)}₽)</button>
                <button class="btn ghost" style="flex:1" data-action="sell-depot-surplus" data-res="energy">${L('Продать 50% EV', 'Sell 50% EV')} (~${Math.round(ePrice * CONFIG.PLOT_OPS.DEPOT_SELL_FACTOR)}₽)</button>
              </div>
            `;
          }
        }

        return `
          <div class="game-card ${z.isBroken ? 'broken' : lvl > 0 ? 'accent' : ''}">
            <div class="card-top">
              <div>
                <div class="card-title-row">${zoneSvg(cfg.id, 17)} <span>${escapeHtml(L(cfg.ru, cfg.en))}</span></div>
                <div class="card-sub">${escapeHtml(L(cfg.descRu, cfg.descEn))}</div>
              </div>
              <span class="pill ${lvl > 0 ? 'good' : 'warn'}">${lvl}/${cfg.maxLevel}</span>
            </div>
            ${brokenHtml}
            ${plotControlHtml}
            ${actionHtml}
          </div>
        `;
      })
      .join('');

    return { icon: 'building', title: L('Застройка территории', 'Base Architecture'), tabsHtml, bodyHtml: `${speedup}<div class="cards-stack">${cards}</div>` };
  }

  // sub === 'market'
  const usedCards = state.usedCarMarket.offers
    .map((o) => {
      const check = canBuyUsedCar(o.id);
      const cls = getCarClassConfig(o.class);
      const name = getLang() === 'en' ? o.nameEn : o.name;
      return `
        <div class="game-card">
          <div class="card-top">
            <div>
              <div class="card-title-row"><span class="pill ${o.class}">${L(cls.ru, cls.en)}</span> <span>${escapeHtml(name)}</span></div>
              <div class="card-sub">${L('Ресурс', 'Condition')} ${o.condition}% · −${o.discountPercent}%</div>
            </div>
            <span class="price-tag">${formatRubles(o.price)}</span>
          </div>
          <button class="btn full" ${check.ok ? '' : 'disabled'} data-action="buy-used-car" data-offer-id="${o.id}">
            ${check.ok ? L('Выкупить с пробегом', 'Buy Used') : escapeHtml(check.reason)}
          </button>
        </div>
      `;
    })
    .join('');

  const newCards = CONFIG.CARS.CATALOG.map((item) => {
    const check = canBuyNewCar(item.key);
    const cls = getCarClassConfig(item.carClass);
    return `
      <div class="game-card accent">
        <div class="card-top">
          <div>
            <div class="card-title-row"><span class="pill ${item.carClass}">${L(cls.ru, cls.en)}</span> <span>${escapeHtml(L(item.ru, item.en))}</span></div>
            <div class="card-sub">100% · ${L('Содержание', 'Upkeep')} ${formatRubles(cls.dailyUpkeep)}/${L('дн', 'd')}</div>
          </div>
          <span class="price-tag">${formatRubles(item.price)}</span>
        </div>
        <button class="btn amber full" ${check.ok ? '' : 'disabled'} data-action="buy-new-car" data-key="${item.key}">
          ${check.ok ? L('Купить из салона', 'Buy New') : escapeHtml(check.reason)}
        </button>
      </div>
    `;
  }).join('');

  return {
    icon: 'taxi',
    title: L('Автосалон и Электротакси', 'Car Market & EVs'),
    tabsHtml,
    bodyHtml: `
      <strong>${L('Вторичный рынок с пробегом', 'Used Market')}</strong>
      <div class="cards-stack">${usedCards}</div>
      <strong>${L('Новые автомобили и EV', 'New Dealership')}</strong>
      <div class="cards-stack">${newCards}</div>
    `
  };
}

function buildSupplyHubView() {
  const state = getState();
  const sub = state.runtime.modalSubTab.supply || 'warehouse';

  const tabsHtml = `
    <div class="console-tabs">
      <button class="subtab-btn ${sub === 'warehouse' ? 'active' : ''}" data-action="hub-subtab" data-hub="supply" data-sub="warehouse">
        ${svgIcon('supply', 14)} <span>${L('Склад и Закупка', 'Warehouse')}</span>
      </button>
      <button class="subtab-btn ${sub === 'report' ? 'active' : ''}" data-action="hub-subtab" data-hub="supply" data-sub="report">
        ${svgIcon('chart', 14)} <span>${L('Отчёт P&L', 'Daily P&L')}</span>
      </button>
    </div>
  `;

  if (sub === 'warehouse') {
    const transit = state.warehouse.deliveries
      .map((d) => `<span class="pill warn">${svgIcon('supply', 12)} +${formatDecimal(d.amount, 1)} (${Math.ceil(d.remainingSec)}s)</span>`)
      .join(' ');

    const cards = Object.values(CONFIG.WAREHOUSE.RESOURCES)
      .map((res) => {
        const cur = Math.round(getResourceStock(res.id));
        const cap = getResourceCapacity(res.id);
        const pct = Math.round((cur / Math.max(1, cap)) * 100);
        const sLvl = getWarehouseStorageLevel(res.id);
        const maxLvl = CONFIG.WAREHOUSE.STORAGE_UPGRADES.MAX_LEVEL;
        const upgCost = getWarehouseUpgradeCost(res.id);
        const marketUnit = getMarketResourceUnitCost(res.id);
        const marketContractor = getMarketContractorUnitCost(res.id);
        const marketPct = Math.round((getMarketResourceMultiplier(res.id) - 1) * 100);
        const marketCls = marketPct > 12 ? 'surge' : marketPct < -12 ? 'deal' : '';
        const marketBadge = marketPct !== 0
          ? `<span class="market-price-pill ${marketCls}">${marketPct > 0 ? `+${marketPct}%` : `${marketPct}%`}</span>`
          : '';

        const btns = CONFIG.WAREHOUSE.BATCHES.map((b) => {
          const prev = previewSupplyOrder(res.id, b.id);
          return `
            <button class="btn ${b.id === 'full' ? 'amber' : ''}" ${prev.ok ? '' : 'disabled'} data-action="order-supply" data-res="${res.id}" data-batch="${b.id}">
              ${L(b.ru.split(' ')[0], b.en.split(' ')[0])} ${prev.amount ? `(+${formatDecimal(prev.amount, 1)} · ${formatRubles(prev.cost)})` : ''}
            </button>
          `;
        }).join('');

        const upgradeBtnHtml = sLvl >= maxLvl
          ? `<span class="pill good">${L('Склад макс. Ур.', 'Max Storage Lvl')} ${sLvl}</span>`
          : `<button class="btn ghost full" ${state.money >= upgCost ? '' : 'disabled'} data-action="upgrade-warehouse" data-res="${res.id}">
              ${svgIcon('building', 14)} <span>${L('Расширить склад', 'Expand Storage')} (${L('Ур.', 'Lvl')} ${sLvl}→${sLvl + 1}) — ${formatRubles(upgCost)}</span>
            </button>`;

        return `
          <div class="game-card">
            <div class="card-top">
              <div class="card-title-row">${resourceSvg(res.id, 16)} <span>${escapeHtml(L(res.ru, res.en))}</span> ${marketBadge}</div>
              <span><b>${formatNumber(cur)} / ${formatNumber(cap)}</b> ${L(res.unitRu, res.unitEn)}</span>
            </div>
            ${barHtml(pct, pct >= 25 ? 'good' : 'bad', `${L('Рынок:', 'Market:')} ${marketUnit} ₽`, `${L('Подрядчик:', 'Emergency:')} ${marketContractor} ₽`)}
            <div class="btn-row">${btns}</div>
            ${upgradeBtnHtml}
          </div>
        `;
      })
      .join('');

    return {
      icon: 'supply',
      title: L('Снабжение базы', 'Base Logistics'),
      tabsHtml,
      bodyHtml: `
        <button class="btn emerald full" data-action="ad-supply-drop">${svgIcon('video', 15)} <span>${L('Пополнить все резервуары +50% (Видео)', 'Restock All Tanks +50% (Video)')}</span></button>
        ${transit ? `<div class="btn-row">${transit}</div>` : ''}
        <div class="cards-stack">${cards}</div>
      `
    };
  }

  const pnl = getDailyPnLSummary(state.dailyStats);
  const maxBar = Math.max(500, ...pnl.hourlyNet.map((v) => Math.abs(v)));
  const bars = pnl.hourlyNet
    .map((v, h) => {
      const pct = Math.max(4, Math.round((Math.abs(v) / maxBar) * 100));
      return `<div class="chart-col"><div class="chart-bar ${v >= 0 ? 'pos' : 'neg'}" style="height:${pct}%"></div><span>${h % 4 === 0 ? h : ''}</span></div>`;
    })
    .join('');

  return {
    icon: 'chart',
    title: `${L('Финансовая сводка дня', 'Financial Report')} #${pnl.day}`,
    tabsHtml,
    bodyHtml: `
      <div class="game-card accent">
        <div class="pnl-list">
          <div class="pnl-item"><span>${L('Выручка с рейсов', 'Ride Revenue')} (${pnl.ordersCompleted})</span><b style="color:#6ee7b7">+${formatRubles(pnl.revenue)}</b></div>
          <div class="pnl-item"><span>${L('Чаевые водителям', 'Driver Tips')}</span><b style="color:#6ee7b7">+${formatRubles(pnl.tips)}</b></div>
          <div class="pnl-item"><span>${L('Сеть филиалов', 'Branch Income')}</span><b style="color:#6ee7b7">+${formatRubles(pnl.branchIncome)}</b></div>
          <div class="pnl-item"><span>${L('Контракты и бонусы', 'Contracts & Interest')}</span><b style="color:#6ee7b7">+${formatRubles(pnl.bonuses)}</b></div>
          <div class="pnl-item"><span>${L('Снабжение ГСМ, EV и расходники', 'Supplies & Energy')}</span><b style="color:#fca5a5">−${formatRubles(pnl.fuel + pnl.supplies + pnl.wash + pnl.repairs)}</b></div>
          <div class="pnl-item"><span>${L('Фонд оплаты труда', 'Staff & Driver Payroll')}</span><b style="color:#fca5a5">−${formatRubles(pnl.salaries)}</b></div>
          <div class="pnl-item"><span>${L('Оплата штрафов ГИБДД', 'Traffic Fines Paid')}</span><b style="color:#fca5a5">−${formatRubles(pnl.fines)}</b></div>
          <div class="pnl-item"><span>${L('Содержание автопарка', 'Fleet Daily Upkeep')}</span><b style="color:#fca5a5">−${formatRubles(pnl.upkeep)}</b></div>
          <div class="pnl-item total"><span>${L('Операционная прибыль', 'Operating Profit')}</span><b>${formatRubles(pnl.operatingProfit)}</b></div>
        </div>
        <div class="hourly-chart">${bars}</div>
      </div>
    `
  };
}

function buildStaffHubView() {
  const state = getState();
  const sub = state.runtime.modalSubTab.staff || 'specialists';

  const tabsHtml = `
    <div class="console-tabs">
      <button class="subtab-btn ${sub === 'specialists' ? 'active' : ''}" data-action="hub-subtab" data-hub="staff" data-sub="specialists">
        ${svgIcon('wrench', 14)} <span>${L('Авто-посты', 'Station Staff')}</span>
      </button>
      <button class="subtab-btn ${sub === 'drivers' ? 'active' : ''}" data-action="hub-subtab" data-hub="staff" data-sub="drivers">
        ${svgIcon('users', 14)} <span>${L('Водители', 'Drivers')} (${state.drivers.length})</span>
      </button>
      <button class="subtab-btn ${sub === 'research' ? 'active' : ''}" data-action="hub-subtab" data-hub="staff" data-sub="research">
        ${svgIcon('cpu', 14)} <span>${L('Технологии', 'R&D Tech')}</span>
      </button>
    </div>
  `;

  if (sub === 'specialists') {
    const roleIcons = { fueler: 'fuel', washer: 'droplet', mechanic: 'wrench', dispatcher: 'radar' };
    const cards = Object.values(CONFIG.STAFF_ROLES)
      .map((role) => {
        const lvl = getStaffLevel(role.id);
        const sObj = state.staff[role.id];
        const check = canUpgradeStaffRole(role.id);
        const curWage = Math.round(
          role.hourlyWage * (lvl > 0 ? 1 + (lvl - 1) * 0.35 : 1) * (sObj?.salaryBonusMult || 1.0)
        );
        return `
          <div class="game-card ${lvl > 0 ? 'accent' : ''}">
            <div class="card-top">
              <div>
                <div class="card-title-row">${svgIcon(roleIcons[role.id] || 'users', 16)} <span>${escapeHtml(L(role.ru, role.en))}</span></div>
                <div class="card-sub">${escapeHtml(L(role.descRu, role.descEn))} · ${L('Ставка:', 'Wage:')} <b>${formatRubles(curWage)}/${L('ч', 'h')}</b></div>
              </div>
              <span class="pill ${lvl > 0 ? 'good' : 'warn'}">${lvl === 0 ? L('Ручной пост', 'Manual') : `${lvl}★`}</span>
            </div>
            ${
              lvl >= 3
                ? `<span class="pill good">${svgIcon('check', 13)} ${L('Мастер смены 3★', 'Master 3★')}</span>`
                : `<button class="btn amber full" ${check.ok ? '' : 'disabled'} data-action="upgrade-staff" data-role="${role.id}">
                    ${lvl === 0 ? L('Нанять на пост', 'Hire Specialist') : L('Повысить разряд', 'Promote')} — ${formatRubles(check.cost || 0)}
                  </button>`
            }
          </div>
        `;
      })
      .join('');

    return { icon: 'users', title: L('Сотрудники и Автоматизация', 'Staff & Automation'), tabsHtml, bodyHtml: `<div class="cards-stack">${cards}</div>` };
  }

  if (sub === 'drivers') {
    const hired = state.drivers
      .map((d) => {
        const carOpts = [
          `<option value="">— ${L('Резерв базы', 'Unassigned')} —</option>`,
          ...state.cars.map((c) => `<option value="${c.id}" ${d.assignedCarId === c.id ? 'selected' : ''}>${escapeHtml(getCarDisplayName(c))}</option>`)
        ].join('');
        const stamPct = Math.round((d.currentStamina / d.staminaMax) * 100);
        const drvRating = Number(d.rating || 3.8);
        const ratingCls = drvRating >= 4.4 ? 'good' : drvRating >= 3.6 ? 'warn' : 'bad';
        const finePct = Math.round(calculateDriverFineChance(drvRating, false) * 100);
        const unpaidDrvFines = getUnpaidFinesForDriver(d.id).length;
        const suspended = isDriverSuspendedByFines(d.id);
        return `
          <div class="game-card ${suspended ? 'broken' : ''}">
            <div class="card-top">
              <div>
                <div class="card-title-row">
                  <strong>${escapeHtml(d.name)}</strong>
                  <span class="pill ${ratingCls}">★ ${drvRating.toFixed(2)}</span>
                </div>
                <div class="card-sub">${L('Класс', 'Skill')} ${d.skill}★ · ${formatRubles(d.salaryPerHour)}/${L('ч', 'h')} · ${L('Риск штрафа:', 'Fine risk:')} <b>${finePct}%</b></div>
                <div class="card-sub">${L('Штрафы:', 'Fines:')} ${d.finesCount || 0} (${L('к оплате:', 'unpaid:')} ${unpaidDrvFines}) · ${L('Чаевые:', 'Tips:')} +${formatRubles(d.tipsEarned || 0)}</div>
              </div>
              <span class="pill ${suspended ? 'bad' : d.status === 'working' ? 'good' : 'warn'}">${suspended ? L('ОТСТРАНЁН', 'SUSPENDED') : d.status}</span>
            </div>
            ${barHtml(stamPct, stamPct > 25 ? 'good' : 'bad', L('Ресурс смены', 'Shift Stamina'), `${d.currentStamina.toFixed(1)}/${d.staminaMax}h`)}
            ${
              suspended
                ? `<button class="btn danger full" data-action="open-hub" data-hub="fines">${svgIcon('document', 14)} <span>${L('Оплатить штрафы для допуска на линию', 'Pay Fines to Resume Driving')}</span></button>`
                : ''
            }
            <div class="btn-row">
              <select class="ui-select" style="flex:1" data-action="assign-driver" data-driver-id="${d.id}" aria-label="${L('Назначить авто', 'Assign Car')}">${carOpts}</select>
              <button class="btn ghost" data-action="rest-driver" data-driver-id="${d.id}" title="${L('Отдых', 'Rest')}">${svgIcon('coffee', 15)}</button>
              <button class="btn danger" data-action="fire-driver" data-driver-id="${d.id}" title="${L('Уволить', 'Fire')}">${svgIcon('close', 15)}</button>
            </div>
          </div>
        `;
      })
      .join('');

    const cands = state.driverCandidates.list
      .map((c) => {
        const check = canHireCandidate(c.id);
        const candRating = Number(c.rating || (2.5 + c.skill * 0.38));
        const ratingCls = candRating >= 4.4 ? 'good' : candRating >= 3.6 ? 'warn' : 'bad';
        const finePct = Math.round(calculateDriverFineChance(candRating, false) * 100);
        const styleHint = candRating >= 4.2
          ? L('Чаевые от клиентов, редкие штрафы', 'Earns tips, rare fines')
          : L('Высокий риск штрафов ГИБДД!', 'High traffic fine risk!');
        return `
          <div class="game-card">
            <div class="card-top">
              <div>
                <div class="card-title-row">
                  <strong>${escapeHtml(c.name)}</strong>
                  <span class="pill ${ratingCls}">★ ${candRating.toFixed(2)}</span>
                </div>
                <div class="card-sub">${L('Навык', 'Skill')} ${c.skill}★ · ${L('Вежл.', 'Polite')} ${c.politeness}★ · ${formatRubles(c.baseSalaryPerHour)}/${L('ч', 'h')}</div>
                <div class="card-sub">${L('Штраф/рейс:', 'Fine/trip:')} ${finePct}% · ${styleHint}</div>
              </div>
              <span class="price-tag">${formatRubles(c.hireCost)}</span>
            </div>
            <button class="btn amber full" ${check.ok ? '' : 'disabled'} data-action="hire-driver" data-cand-id="${c.id}">
              ${check.ok ? L('Принять в штат', 'Hire Driver') : escapeHtml(check.reason)}
            </button>
          </div>
        `;
      })
      .join('');

    return {
      icon: 'users',
      title: L('Водители на линии', 'Fleet Drivers'),
      tabsHtml,
      bodyHtml: `
        <button class="btn full" data-action="auto-assign-drivers">${svgIcon('bolt', 15)} <span>${L('Автораспределение экипажей', 'Auto-Assign Crews')}</span></button>
        <div class="cards-stack">${hired}</div>
        <strong>${L('Кандидаты на собеседовании', 'Available Candidates')}</strong>
        <div class="cards-stack">${cands}</div>
      `
    };
  }

  // sub === 'research'
  const techCards = CONFIG.RESEARCH.map((tech) => {
    const owned = hasResearch(tech.id);
    const canAfford = state.money >= tech.cost;
    return `
      <div class="game-card ${owned ? 'accent' : ''}">
        <div class="card-top">
          <div>
            <div class="card-title-row">${svgIcon('cpu', 16)} <span>${escapeHtml(L(tech.ru, tech.en))}</span></div>
            <div class="card-sub">${escapeHtml(L(tech.descRu, tech.descEn))}</div>
          </div>
          <span class="pill ${owned ? 'good' : 'warn'}">${owned ? 'OK' : formatRubles(tech.cost)}</span>
        </div>
        ${
          owned
            ? `<span class="pill good">${svgIcon('check', 13)} ${L('Активно', 'Unlocked')}</span>`
            : `<button class="btn amber full" ${canAfford ? '' : 'disabled'} data-action="buy-research" data-id="${tech.id}">${L('Внедрить', 'Research')} — ${formatRubles(tech.cost)}</button>`
        }
      </div>
    `;
  }).join('');

  return { icon: 'cpu', title: L('Инженерный отдел R&D', 'R&D Upgrades'), tabsHtml, bodyHtml: `<div class="cards-stack">${techCards}</div>` };
}

function buildDisplayLeaderboardEntries() {
  if (cachedLeaderboard.entries.length > 0) {
    return { isLiveSdk: true, entries: cachedLeaderboard.entries };
  }

  const state = getState();
  const auth = state.runtime.auth;
  const myScore = calculateParkValuation();
  const myName = auth.isAuthorized && auth.playerName ? auth.playerName : L('Вы (Ваш таксопарк)', 'You (Your Fleet)');

  const rivals = [
    { ru: 'Такси «Империя Сити»', en: 'Empire City Taxi', score: 12500000 },
    { ru: 'Премиум-Кортеж 24', en: 'Prime Motorcade 24', score: 7800000 },
    { ru: 'Электро-Альянс EV', en: 'Electro Alliance EV', score: 4950000 },
    { ru: 'Волга-Экспресс', en: 'Volga Express', score: 3100000 },
    { ru: 'Столичный Борт', en: 'Metro Cab Co.', score: 1850000 },
    { ru: 'Таксопарк «Север»', en: 'North Fleet Hub', score: 1100000 },
    { ru: 'Служба «Зелёный луч»', en: 'Green Beam Rides', score: 650000 },
    { ru: 'Автолиния Плюс', en: 'AutoLine Plus', score: 380000 },
    { ru: 'Гараж «Форсаж»', en: 'Boost Garage Taxi', score: 210000 },
    { ru: 'Ночной Диспетчер', en: 'Night Dispatch', score: 115000 }
  ];

  const merged = rivals.map((r) => ({ name: L(r.ru, r.en), score: r.score, isCurrentUser: false }));
  merged.push({ name: myName, score: myScore, isCurrentUser: true });
  merged.sort((a, b) => b.score - a.score);

  return {
    isLiveSdk: false,
    entries: merged.map((item, idx) => ({ ...item, rank: idx + 1 }))
  };
}

function buildEmpireHubView() {
  const state = getState();
  const sub = state.runtime.modalSubTab.empire || 'pricing';
  const cashAdReady = getRewardedCashCooldownSec() === 0;

  const tabsHtml = `
    <div class="console-tabs">
      <button class="subtab-btn ${sub === 'pricing' ? 'active' : ''}" data-action="hub-subtab" data-hub="empire" data-sub="pricing">${svgIcon('tag', 13)} <span>${L('Тарифы', 'Tariffs')}</span></button>
      <button class="subtab-btn ${sub === 'marketing' ? 'active' : ''}" data-action="hub-subtab" data-hub="empire" data-sub="marketing">${svgIcon('megaphone', 13)} <span>${L('Реклама', 'Ads')}</span></button>
      <button class="subtab-btn ${sub === 'bank' ? 'active' : ''}" data-action="hub-subtab" data-hub="empire" data-sub="bank">${svgIcon('bank', 13)} <span>${L('Банк', 'Bank')}</span>${cashAdReady ? '<span class="tab-dot-badge">+₽</span>' : ''}</button>
      <button class="subtab-btn ${sub === 'network' ? 'active' : ''}" data-action="hub-subtab" data-hub="empire" data-sub="network">${svgIcon('empire', 13)} <span>${L('Сеть', 'Branches')}</span></button>
      <button class="subtab-btn ${sub === 'rank' ? 'active' : ''}" data-action="hub-subtab" data-hub="empire" data-sub="rank">${svgIcon('trophy', 13)} <span>${L('Рейтинг и Клуб', 'Leaderboard & VIP')}</span></button>
    </div>
  `;

  if (sub === 'pricing') {
    const compSummary = getTariffCompetitivenessSummary();
    const demandMult = compSummary.demandMult;
    const compPct = Math.round((compSummary.compMult - 1) * 100);
    const fuelPrice = getMarketResourceUnitCost('fuel');
    const fuelPct = Math.round((getMarketResourceMultiplier('fuel') - 1) * 100);
    const evPct = Math.round((getMarketResourceMultiplier('energy') - 1) * 100);
    const mktEv = state.market?.activeEvent;
    const comm = state.pricing.parkCommission ?? 22;
    const commPct = Math.round(((comm - 15) / 20) * 100);

    const strategyHint = compSummary.marginWarning
      ? L('Топливо подорожало, а ваши тарифы заметно ниже рынка — повышайте цены, чтобы не возить в убыток!', 'Fuel surged while your tariffs are low — raise fares to protect margins!')
      : compSummary.diffPct > 12
        ? L('Ваш ценник заметно выше конкурентов — часть клиентов уходит к соперникам!', 'Your fares are well above rivals — orders are flowing to competitors!')
        : compSummary.diffPct < -8
          ? L('Вы дешевле конкурентов — поток заказов повышен!', 'You are undercutting rivals — boosted order demand!')
          : L('Тарифы в балансе с конкурентами города.', 'Your fares match the current competitor average.');

    const sliders = ['economy', 'comfort', 'electro', 'business']
      .map((clsId) => {
        const cls = CONFIG.CARS.CLASSES[clsId];
        const ordCls = CONFIG.ORDERS.CLASSES[clsId];
        const offset = state.pricing.classOffsets[clsId] ?? 0;
        const effRate = Math.round(ordCls.baseFarePerKm * (1 + offset / 100));
        const pct = Math.round(((offset + 30) / 90) * 100);
        const clsComp = getTariffCompetitivenessSummary(clsId);
        const cmpBadge = clsComp.diffPct > 8
          ? `<span class="pill bad">+${clsComp.diffPct}% ${L('к рынку', 'vs market')}</span>`
          : clsComp.diffPct < -6
            ? `<span class="pill good">${clsComp.diffPct}% ${L('выгоднее', 'cheaper')}</span>`
            : `<span class="pill warn">${L('в рынке', 'market fit')}</span>`;

        return `
          <div class="game-card">
            <div class="card-top">
              <strong><span class="pill ${clsId}">${L(cls.ru, cls.en)}</span> <span id="lbl-rate-${clsId}">${effRate} ₽/${L('км', 'km')}</span></strong>
              <div class="btn-row">${cmpBadge}<span id="lbl-off-${clsId}" class="pill ${offset > 20 ? 'warn' : 'good'}">${offset >= 0 ? `+${offset}%` : `${offset}%`}</span></div>
            </div>
            <label class="card-sub" for="rng-${clsId}">${L('Тариф (−30%..+60%) · Ставка конкурентов:', 'Tariff (−30%..+60%) · Rivals:')} <b>${compPct >= 0 ? `+${compPct}%` : `${compPct}%`}</b></label>
            <div class="range-stepper">
              <button class="btn ghost stepper-btn" data-action="step-price-offset" data-class="${clsId}" data-delta="-5" aria-label="${L('Уменьшить тариф', 'Decrease tariff')}">−</button>
              <div class="range-wrap">
                <input id="rng-${clsId}" class="ui-range" style="--pct:${pct}%" type="range" min="-30" max="60" step="5" value="${offset}" data-action="price-offset" data-class="${clsId}">
                <div class="range-ticks"><span>−30%</span><span>0%</span><span>+60%</span></div>
              </div>
              <button class="btn amber stepper-btn" data-action="step-price-offset" data-class="${clsId}" data-delta="5" aria-label="${L('Увеличить тариф', 'Increase tariff')}">+</button>
            </div>
          </div>
        `;
      })
      .join('');

    return {
      icon: 'tag',
      title: L('Тарифная сетка и Рынок', 'Tariffs & Market'),
      tabsHtml,
      bodyHtml: `
        <div class="game-card ${compSummary.marginWarning ? 'broken' : 'accent'}">
          <div class="card-top">
            <strong>${L('Рыночная ситуация', 'Live Market Benchmark')}</strong>
            <span class="pill ${compPct >= 15 ? 'bad' : compPct <= -10 ? 'good' : 'warn'}">${L('Конкуренты:', 'Rivals:')} ${compPct >= 0 ? `+${compPct}%` : `${compPct}%`}</span>
          </div>
          <div class="card-sub">${L('АИ-95:', 'Fuel:')} <b>${fuelPrice} ₽</b> (${fuelPct >= 0 ? `+${fuelPct}%` : `${fuelPct}%`}) · ${L('Энергия EV:', 'EV Power:')} <b>${evPct >= 0 ? `+${evPct}%` : `${evPct}%`}</b></div>
          ${mktEv ? `<div class="card-sub"><b>${escapeHtml(L(mktEv.ru, mktEv.en))}:</b> ${escapeHtml(L(mktEv.descRu, mktEv.descEn))}</div>` : ''}
          <div class="card-sub">${strategyHint}</div>
        </div>
        <div class="game-card accent">
          <div class="card-top">
            <label for="rng-comm"><strong>${L('Комиссия парка с заказов', 'Park Ride Commission')}</strong></label>
            <span id="lbl-comm-val" class="pill warn">${comm}%</span>
          </div>
          <div class="range-stepper">
            <button class="btn ghost stepper-btn" data-action="step-commission" data-delta="-1" aria-label="${L('Снизить комиссию', 'Decrease commission')}">−</button>
            <div class="range-wrap">
              <input id="rng-comm" class="ui-range" style="--pct:${commPct}%" type="range" min="15" max="35" step="1" value="${comm}" data-action="park-commission">
              <div class="range-ticks"><span>15%</span><span>25%</span><span>35%</span></div>
            </div>
            <button class="btn amber stepper-btn" data-action="step-commission" data-delta="1" aria-label="${L('Повысить комиссию', 'Increase commission')}">+</button>
          </div>
          <div class="card-sub">${L('Спрос против конкурентов:', 'Demand vs competitors:')} <b id="lbl-demand-mult">×${demandMult.toFixed(2)}</b></div>
        </div>
        <div class="cards-stack">${sliders}</div>
      `
    };
  }

  if (sub === 'marketing') {
    const bonus = getMarketingBonuses();
    const cards = CONFIG.MARKETING.map((ch) => {
      const lvl = state.marketing[ch.id] || 0;
      const cost = getMarketingUpgradeCost(ch.id);
      const ok = lvl < ch.maxLevel && state.money >= cost;
      return `
        <div class="game-card ${lvl > 0 ? 'accent' : ''}">
          <div class="card-top">
            <div>
              <div class="card-title-row">${svgIcon('megaphone', 15)} <span>${escapeHtml(L(ch.ru, ch.en))}</span></div>
              <div class="card-sub">+${Math.round(ch.demandPerLvl * 100)}% ${L('поток заказов за ур.', 'order demand / lvl')}</div>
            </div>
            <span class="pill good">${lvl}/${ch.maxLevel}</span>
          </div>
          ${
            lvl >= ch.maxLevel
              ? `<span class="pill good">MAX</span>`
              : `<button class="btn amber full" ${ok ? '' : 'disabled'} data-action="upgrade-marketing" data-id="${ch.id}">${L('Усилить канал', 'Upgrade')} — ${formatRubles(cost)}</button>`
          }
        </div>
      `;
    }).join('');

    return {
      icon: 'megaphone',
      title: L('Маркетинг и Продвижение', 'Marketing Channels'),
      tabsHtml,
      bodyHtml: `<div class="card-sub">${L('Множитель потока вызовов:', 'Total demand boost:')} <b>×${bonus.demandMultiplier.toFixed(2)}</b></div><div class="cards-stack">${cards}</div>`
    };
  }

  if (sub === 'bank') {
    const bankCashGrant = getRewardedCashGrantAmount();
    const bankCashCd = getRewardedCashCooldownSec();
    const bankCdLabel = `${Math.floor(bankCashCd / 60)}:${String(bankCashCd % 60).padStart(2, '0')}`;

    return {
      icon: 'bank',
      title: L('Финансовый банк', 'Corporate Bank'),
      tabsHtml,
      bodyHtml: `
        <div class="ad-cash-hero">
          <div class="card-top">
            <div>
              <div class="ad-hero-kicker">${L('СУБСИДИЯ СПОНСОРА • БЕЗ ВОЗВРАТА', 'SPONSOR GRANT • INSTANT CASH')}</div>
              <strong>${L('Бонус валюты за просмотр видео', 'Watch Ad for Cash Bonus')}</strong>
            </div>
            <span class="ad-hero-amount">+${formatRubles(bankCashGrant)}</span>
          </div>
          <div class="card-sub">${L('Посмотрите короткий ролик — моментально зачислим сумму на счёт таксопарка.', 'Watch a short video and receive instant capital for your fleet.')}</div>
          <button class="btn ad-hero-cta full" ${bankCashCd > 0 ? 'disabled' : ''} data-action="ad-cash-grant">
            ${svgIcon('video', 17)}
            <span>${bankCashCd > 0 ? `${L('Следующая выплата через', 'Available again in')} ${bankCdLabel}` : `${L('Смотреть видео и получить', 'Watch Ad & Claim')} +${formatRubles(bankCashGrant)}`}</span>
          </button>
        </div>
        <div class="game-card accent">
          <div class="card-top">
            <div>
              <strong>${L('Депозит (+4% каждые сутки)', 'Deposit (+4% daily)')}</strong>
              <div class="card-sub">${L('Начисление в 00:00', 'Credited at midnight')}</div>
            </div>
            <span class="price-tag">${formatRubles(state.bank.depositBalance)}</span>
          </div>
          <div class="btn-row">
            <button class="btn" data-action="bank-deposit" data-amt="25000">+25 000 ₽</button>
            <button class="btn" data-action="bank-deposit" data-amt="100000">+100 000 ₽</button>
            <button class="btn emerald" data-action="bank-withdraw">${L('Снять всё', 'Withdraw All')}</button>
          </div>
        </div>
        <div class="card-sub">${L('Развитие парка строится на собственной прибыли, депозитах и управлении тарифами (кредиты отключены).', 'Grow through earnings, deposits & tariff strategy (loans are disabled).')}</div>
      `
    };
  }

  if (sub === 'network') {
    const net = getNetworkSummary();
    const prestige = getPrestigeStatus();
    const branches = CONFIG.BRANCHES.map((br) => {
      const lvl = state.branches[br.id] || 0;
      const cost = getBranchUpgradeCost(br.id);
      const ok = lvl < br.maxLevel && state.money >= cost;
      return `
        <div class="game-card ${lvl > 0 ? 'accent' : ''}">
          <div class="card-top">
            <div>
              <strong>${escapeHtml(L(br.ru, br.en))}</strong>
              <div class="card-sub">+${formatRubles(br.hourlyIncomePerLvl)}/${L('ч', 'h')} · +${Math.round(br.globalMultPerLvl * 100)}%</div>
            </div>
            <span class="pill good">${lvl}/${br.maxLevel}</span>
          </div>
          ${
            lvl >= br.maxLevel
              ? `<span class="pill good">MAX</span>`
              : `<button class="btn amber full" ${ok ? '' : 'disabled'} data-action="upgrade-branch" data-id="${br.id}">${lvl === 0 ? L('Открыть хаб', 'Open Hub') : L('Расширить', 'Expand')} — ${formatRubles(cost)}</button>`
          }
        </div>
      `;
    }).join('');

    return {
      icon: 'empire',
      title: L('Сеть филиалов и Франшиза', 'Regional Network'),
      tabsHtml,
      bodyHtml: `
        <div class="card-sub">${L('Пассивный поток:', 'Passive flow:')} <b>+${formatRubles(net.hourlyIncome)}/${L('ч', 'h')}</b></div>
        <div class="cards-stack">${branches}</div>
        <div class="game-card">
          <div class="card-top">
            <strong>${L('Продажа франшизы (Престиж)', 'Franchise Prestige')}</strong>
            <span class="pill warn">+${prestige.currentBonusPercent}%</span>
          </div>
          <div class="card-sub">${formatRubles(prestige.valuation)} / ${formatRubles(prestige.minValuation)}</div>
          <button class="btn amber full" ${prestige.canPrestige ? '' : 'disabled'} data-action="do-prestige">${L('Совершить Престиж', 'Execute Prestige')}</button>
        </div>
      `
    };
  }

  // sub === 'rank' (Яны, Лидерборд, Достижения, Язык, Облако)
  const iapCards = CONFIG.IAP_PRODUCTS.map((p) => {
    const owned =
      !p.consumable &&
      ((p.id === 'no_ads' && state.purchases.noAds) ||
        (p.id === 'starter_pack' && state.purchases.starterPack) ||
        (p.id === 'vip_magnate' && state.purchases.vipMagnate));
    const priceLabel = getProductPriceLabel(p.id, p.priceYan);
    return `
      <div class="game-card accent">
        <div class="card-top">
          <div>
            <div class="card-title-row">${svgIcon('diamond', 15)} <span>${escapeHtml(L(p.ru, p.en))}</span></div>
            <div class="card-sub">${escapeHtml(L(p.descRu, p.descEn))}</div>
          </div>
          <span class="pill warn">${escapeHtml(priceLabel)}</span>
        </div>
        ${
          owned
            ? `<span class="pill good">${svgIcon('check', 13)} ${L('Активировано', 'Active')}</span>`
            : `<button class="btn amber full" data-action="buy-iap" data-id="${p.id}">${L('Приобрести за', 'Unlock for')} ${escapeHtml(priceLabel)}</button>`
        }
      </div>
    `;
  }).join('');

  const lb = buildDisplayLeaderboardEntries();
  const myRowIdx = lb.entries.findIndex((e) => e.isCurrentUser);
  const aboveRow = myRowIdx > 0 ? lb.entries[myRowIdx - 1] : null;
  const lbRows = lb.entries
    .map((e) => {
      const rankCls = e.rank <= 3 ? `r${e.rank}` : '';
      return `
        <div class="lb-row ${e.isCurrentUser ? 'me' : ''}">
          <div class="lb-name-wrap">
            <span class="lb-rank ${rankCls}">#${e.rank}</span>
            <span>${escapeHtml(e.name)}</span>
          </div>
          <b>${formatRubles(e.score)}</b>
        </div>
      `;
    })
    .join('');

  const lbHint = aboveRow
    ? L(`До ${aboveRow.rank}-го места (${aboveRow.name}): +${formatRubles(Math.max(1, aboveRow.score - calculateParkValuation() + 1))}`, `To reach #${aboveRow.rank} (${aboveRow.name}): +${formatRubles(Math.max(1, aboveRow.score - calculateParkValuation() + 1))}`)
    : L('Вы на 1-м месте среди всех таксопарков!', 'You are #1 across all taxi fleets!');

  const auth = state.runtime.auth;
  return {
    icon: 'trophy',
    title: L('Рейтинг игроков, Яны и Система', 'Leaderboard, Store & System'),
    tabsHtml,
    bodyHtml: `
      <div class="game-card accent">
        <div class="card-top">
          <div>
            <strong>${svgIcon('trophy', 15)} ${L('Таблица рейтинга таксопарков', 'Fleet Valuation Leaderboard')}</strong>
            <div class="card-sub">${lb.isLiveSdk ? L('Мировой топ Яндекс Игр', 'Live Yandex Games Global Top') : L('Городская лига + ваш текущий капитал', 'City League + your live valuation')}</div>
          </div>
          <button class="btn ghost" data-action="refresh-lb">${L('Обновить', 'Refresh')}</button>
        </div>
        <div class="lb-table">${lbRows}</div>
        <div class="card-sub">${escapeHtml(lbHint)}</div>
      </div>

      <div class="btn-row">
        <button class="btn emerald" style="flex:1" data-action="ad-boost-rev">${svgIcon('video', 14)} <span>${L('×2 выручка (Видео)', '2x Revenue (Ad)')}</span></button>
        <button class="btn" style="flex:1" data-action="ad-instant-repair">${svgIcon('wrench', 14)} <span>${L('Ремонт авто (Видео)', 'Instant Fix (Ad)')}</span></button>
      </div>

      <div class="cards-stack">${iapCards}</div>

      <div class="game-card">
        <div class="card-top">
          <div>
            <strong>${svgIcon('cloud', 15)} Yandex ID: ${escapeHtml(auth.playerName)}</strong>
            <div class="card-sub">${auth.isAuthorized ? L('Облако синхронизировано', 'Cloud synced') : L('Гостевой профиль', 'Guest session')}</div>
          </div>
          ${!auth.isAuthorized ? `<button class="btn amber" data-action="yandex-login">${L('Войти', 'Sign In')}</button>` : ''}
        </div>
        <div class="btn-row">
          <button class="btn ${getLang() === 'ru' ? 'amber' : 'ghost'}" data-action="set-lang" data-lang="ru">RU</button>
          <button class="btn ${getLang() === 'en' ? 'amber' : 'ghost'}" data-action="set-lang" data-lang="en">EN</button>
          <button class="btn ${state.settings.lowGraphics ? 'amber' : 'ghost'}" data-action="toggle-low-gfx">${state.settings.lowGraphics ? L('Эконом 3D: ВКЛ', 'Eco 3D: ON') : L('Эконом 3D: ВЫКЛ', 'Eco 3D: OFF')}</button>
          <button class="btn emerald" data-action="manual-save">${L('Сохранить', 'Save')}</button>
        </div>
        <button class="btn danger full" data-action="hard-reset">${L('Сбросить прогресс и начать заново', 'Reset All Progress')}</button>
      </div>
    `
  };
}

function buildOrdersHubView() {
  const state = getState();
  const mult = getTotalRevenueMultiplier();
  const opCfg = CONFIG.STAFF_ROLES.dispatcher;
  const opCost = opCfg.costs[0];
  const autoUnlocked = isAutoDispatchUnlocked();
  const autoActive = isAutoDispatchActive();

  const autoCardHtml = autoUnlocked
    ? `
      <div class="game-card accent">
        <div class="card-top">
          <div class="card-title-row">${svgIcon('radar', 16)} <span>${escapeHtml(L(opCfg.ru, opCfg.en))}</span></div>
          <span class="pill ${autoActive ? 'good' : 'warn'}">${autoActive ? L('АВТО ВКЛ', 'AUTO ON') : L('ПАУЗА', 'OFF')}</span>
        </div>
        <div class="card-sub">${L('Водители сами берут заказы и не возвращаются зря в парк до ТО/отдыха.', 'Drivers chain orders in city and return only for service or rest.')}</div>
        <button class="btn ${autoActive ? 'emerald' : 'amber'} full" data-action="toggle-auto-dispatch">
          ${autoActive ? L('Поставить автоприём на паузу', 'Pause Operator') : L('Включить автоприём оператора', 'Resume Operator')}
        </button>
      </div>
    `
    : `
      <div class="game-card">
        <div class="card-top">
          <div>
            <div class="card-title-row">${svgIcon('radar', 16)} <span>${escapeHtml(L(opCfg.ru, opCfg.en))}</span></div>
            <div class="card-sub">${L('Без оператора заказы назначаются вручную, а водители возвращаются после каждого рейса.', 'Without Operator orders are manual & drivers return after every trip.')} · ${formatRubles(opCfg.hourlyWage)}/${L('ч', 'h')}</div>
          </div>
          <span class="pill warn">${formatRubles(opCost)}</span>
        </div>
        <button class="btn amber full" ${state.money >= opCost ? '' : 'disabled'} data-action="upgrade-staff" data-role="dispatcher">
          ${L('Нанять оператора', 'Hire Operator')} — ${formatRubles(opCost)}
        </button>
      </div>
    `;

  const activeHtml = state.activeTrips
    .map((t) => {
      const car = state.cars.find((c) => c.id === t.carId);
      const pct = Math.round((t.elapsedSec / Math.max(0.5, t.durationSec)) * 100);
      return `
        <div class="game-card accent">
          <div class="card-top">
            <strong>${escapeHtml(t.order.from)} → ${escapeHtml(t.order.to)}</strong>
            <span class="price-tag">+${formatRubles(Math.round(t.order.fare * mult))}</span>
          </div>
          <div class="card-sub">${escapeHtml(getCarDisplayName(car))} · ${escapeHtml(t.driverSnapshot.name)}</div>
          ${barHtml(pct, 'good', `${formatDecimal(t.order.distanceKm, 1)} km`, `${pct}%`)}
        </div>
      `;
    })
    .join('');

  const queueHtml = state.orders
    .map((ord) => ({ ord, check: checkOrderAcceptability(ord) }))
    .sort((a, b) => Number(b.check.ok) - Number(a.check.ok))
    .map(({ ord, check }) => {
      const cls = getOrderClassConfig(ord.orderClass);
      const isManualBonus = Boolean(check.ok && check.crew?.driver?.isPlayer);
      const dispFare = Math.round(ord.fare * mult * (isManualBonus ? 1.5 : 1.0));
      return `
        <div class="game-card">
          <div class="card-top">
            <div>
              <span class="pill ${ord.orderClass}">${L(cls.ru, cls.en)}${ord.isVip ? ' · VIP' : ''}</span>
              <div><strong>${escapeHtml(ord.from)} → ${escapeHtml(ord.to)} · ${formatDecimal(ord.distanceKm, 1)} ${L('км', 'km')} (~${Math.round(estimateOrderDurationSec(ord.distanceKm))}${L('с', 's')})</strong></div>
            </div>
            <span class="price-tag">+${formatRubles(dispFare)}${isManualBonus ? ' ×1.5' : ''}</span>
          </div>
          <button class="btn amber full" ${check.ok ? '' : 'disabled'} data-action="accept-order" data-order-id="${ord.id}">
            ${check.ok ? `${isManualBonus ? L('Поехать самому ×1.5', 'Drive Yourself ×1.5') : L('Отправить', 'Dispatch')} (${escapeHtml(getCarDisplayName(check.crew.car))})` : escapeHtml(check.reason)}
          </button>
        </div>
      `;
    })
    .join('');

  return {
    icon: 'radar',
    title: `${L('Полный эфир заказов', 'Live Order Queue')} (${state.orders.length}/${getMaxOrderQueueSize()})`,
    tabsHtml: '',
    bodyHtml: `
      ${autoCardHtml}
      ${activeHtml ? `<strong>${L('В пути', 'Active Rides')}</strong><div class="cards-stack">${activeHtml}</div>` : ''}
      <div class="cards-stack">${queueHtml || `<div class="card-sub">${L('Новые заказы поступают каждые несколько секунд...', 'Incoming calls arriving shortly...')}</div>`}</div>
    `
  };
}

function buildFinesHubView() {
  const state = getState();
  const fines = [...(state.fines || [])].sort((a, b) => Number(isFineOverdue(b)) - Number(isFineOverdue(a)));
  const totalDue = getTotalUnpaidFinesAmount();
  const paidCount = state.lifetimeStats.finesPaidCount || 0;
  const paidTotal = state.lifetimeStats.finesPaidTotal || 0;

  const summaryHtml = `
    <div class="game-card ${fines.length > 0 ? 'broken' : 'accent'}">
      <div class="card-top">
        <div>
          <strong>${L('Постановления ГИБДД к оплате', 'Pending Traffic Fines')}</strong>
          <div class="card-sub">${L('Водители с низким рейтингом нарушают чаще; отличники приносят чаевые и реже получают штрафы. 3 штрафа или просрочка 2+ дня отстраняют водителя.', 'Low-rated drivers get more fines; high-rated drivers bring tips & fewer fines. 3+ fines or 2d overdue suspend the driver.')}</div>
        </div>
        <span class="pill ${fines.length > 0 ? 'bad' : 'good'}">${fines.length} ${L('шт.', 'pcs')}</span>
      </div>
      <div class="pnl-list">
        <div class="pnl-item"><span>${L('К оплате сейчас', 'Total Due')}</span><b style="color:${totalDue > 0 ? '#fca5a5' : '#6ee7b7'}">${formatRubles(totalDue)}</b></div>
        <div class="pnl-item"><span>${L('Оплачено за всё время', 'Paid Lifetime')} (${paidCount})</span><b>${formatRubles(paidTotal)}</b></div>
      </div>
    </div>
  `;

  const listHtml = fines.length
    ? fines
        .map((f) => {
          const overdue = isFineOverdue(f);
          const article = getLang() === 'en' ? f.articleEn : f.articleRu;
          const carTitle = getLang() === 'en' ? f.carNameEn || f.carName : f.carName;
          return `
            <div class="game-card ${overdue ? 'broken' : 'accent'}">
              <div class="card-top">
                <div>
                  <div class="card-title-row">
                    <span class="pill ${overdue ? 'bad' : 'warn'}">${overdue ? L('ПРОСРОЧЕН', 'OVERDUE') : L('НЕ ОПЛАЧЕН', 'UNPAID')}</span>
                    <span>${escapeHtml(f.protocolNo)}</span>
                  </div>
                  <div class="card-sub"><b>${escapeHtml(f.driverName)}</b> (★ ${Number(f.driverRating || 3.5).toFixed(2)}) · ${escapeHtml(carTitle)} [${escapeHtml(f.carPlate)}]</div>
                  <div class="card-sub">${escapeHtml(article)} · ${L('День', 'Day')} ${f.day}, ${escapeHtml(f.timeStr)}</div>
                </div>
                <span class="price-tag" style="color:#fca5a5">${formatRubles(f.amount)}</span>
              </div>
              <button class="btn amber full" data-action="open-fine-doc" data-fine-id="${f.id}">
                ${svgIcon('pen', 15)} <span>${L('Открыть постановление и подписать', 'Open Ticket & Sign to Pay')}</span>
              </button>
            </div>
          `;
        })
        .join('')
    : `
      <div class="game-card">
        <div class="card-title-row">${svgIcon('check', 16)} <span>${L('Неоплаченных штрафов нет', 'No unpaid traffic fines')}</span></div>
        <div class="card-sub">${L('Новые постановления будут появляться здесь, если водитель попадёт под камеру на линии.', 'New citations will appear here whenever a driver commits a road violation.')}</div>
      </div>
    `;

  return {
    icon: 'document',
    title: L('Штрафы ГИБДД и Подпись', 'Traffic Fines Registry'),
    tabsHtml: '',
    bodyHtml: `${summaryHtml}<div class="cards-stack">${listHtml}</div>`
  };
}

export function renderSideConsole() {
  consoleDirty = false;
  const panel = document.getElementById('side-console');
  if (!panel) return;

  const runtime = getState().runtime;
  const hubId = runtime.activeModal;
  if (!hubId) {
    lastConsoleKey = '';
    lastConsoleHeadHtml = '';
    lastConsoleTabsHtml = '';
    lastConsoleBodyHtml = '';
    panel.classList.remove('open');
    return;
  }

  let view = null;
  switch (hubId) {
    case 'garage': view = buildGarageHubView(); break;
    case 'supply': view = buildSupplyHubView(); break;
    case 'staff': view = buildStaffHubView(); break;
    case 'fines': view = buildFinesHubView(); break;
    case 'empire': view = buildEmpireHubView(); break;
    case 'orders': view = buildOrdersHubView(); break;
    default: view = buildGarageHubView(); break;
  }

  const sub = runtime.modalSubTab[hubId] || '';
  const nextKey = `${hubId}:${sub}`;
  const headHtml = `<h2>${svgIcon(view.icon, 18)} <span>${escapeHtml(view.title)}</span></h2><button class="icon-ctrl-btn" data-action="close-console" aria-label="${L('Свернуть консоль', 'Close Console')}">${svgIcon('close', 16)}</button>`;
  const tabsHtml = view.tabsHtml || '';
  const bodyHtml = view.bodyHtml || '';

  panel.classList.add('open');

  let headEl = panel.querySelector('.console-head');
  let tabsSlot = panel.querySelector('.console-tabs-slot');
  let bodyEl = panel.querySelector('.console-body');

  if (!headEl || !tabsSlot || !bodyEl) {
    panel.innerHTML = `
      <div class="checker-strip"></div>
      <div class="console-head"></div>
      <div class="console-tabs-slot" style="display:contents"></div>
      <div class="console-body"></div>
    `;
    headEl = panel.querySelector('.console-head');
    tabsSlot = panel.querySelector('.console-tabs-slot');
    bodyEl = panel.querySelector('.console-body');
    lastConsoleKey = '';
    lastConsoleHeadHtml = '';
    lastConsoleTabsHtml = '';
    lastConsoleBodyHtml = '';
  }

  const tabSwitched = nextKey !== lastConsoleKey;
  lastConsoleKey = nextKey;

  if (headHtml !== lastConsoleHeadHtml) {
    lastConsoleHeadHtml = headHtml;
    headEl.innerHTML = headHtml;
  }
  if (tabsHtml !== lastConsoleTabsHtml) {
    lastConsoleTabsHtml = tabsHtml;
    tabsSlot.innerHTML = tabsHtml;
  }
  if (tabSwitched || bodyHtml !== lastConsoleBodyHtml) {
    const prevScroll = tabSwitched ? 0 : bodyEl.scrollTop;
    lastConsoleBodyHtml = bodyHtml;
    bodyEl.innerHTML = bodyHtml;
    bodyEl.scrollTop = prevScroll;
  }
}

async function refreshLeaderboard() {
  if (cachedLeaderboard.loading) return;
  cachedLeaderboard.loading = true;
  const data = await fetchParkLeaderboardEntries();
  cachedLeaderboard = { loading: false, entries: data.entries || [] };
  if (getState().runtime.activeModal === 'empire') renderSideConsole();
}

function handleQuestCardShortcut() {
  const quest = getCurrentQuestStatus();
  if (quest.completed) {
    claimCurrentQuestReward();
    renderHudAll();
    return;
  }

  const state = getState();
  const waitingArrived = state.cars.find((c) => c.status === 'awaiting_manual' && c.serviceTask?.arrivedAtBay);
  if (waitingArrived && (quest.id === 'q1_refuel' || quest.id === 'q2_wash')) {
    openMiniGameForWaitingCar(waitingArrived.id);
    return;
  }
  const waitingInTransit = state.cars.find((c) => c.status === 'awaiting_manual' && c.serviceTask && !c.serviceTask.arrivedAtBay);
  if (waitingInTransit && (quest.id === 'q1_refuel' || quest.id === 'q2_wash')) {
    showToast(L('Машина едет на пост — дождитесь подъезда', 'Car is driving to bay — wait for arrival'), 'warn');
    return;
  }

  if (quest.id.includes('operator') || quest.id.includes('staff')) setActiveModal('staff', 'specialists');
  else if (quest.id.includes('research')) setActiveModal('staff', 'research');
  else if (quest.id.includes('trip')) setActiveModal('orders');
  else if (quest.id.includes('driver')) setActiveModal('staff', 'drivers');
  else if (quest.id.includes('supply')) setActiveModal('supply', 'warehouse');
  else if (quest.id.includes('ad') || quest.id.includes('mkt')) setActiveModal('empire', 'marketing');
  else if (quest.id.includes('branch') || quest.id.includes('net')) setActiveModal('empire', 'network');
  else if (quest.id.includes('cars') || quest.id.includes('ev')) setActiveModal('garage', 'market');
  else setActiveModal('garage', 'zones');
}

function setupUiEvents() {
  document.addEventListener('pointerdown', (e) => {
    unlockAudioOnGesture();
    if (e.target.closest?.('#side-console')) {
      pointerDownInConsole = true;
    }
  }, { passive: true });

  const releaseConsoleDrag = () => {
    if (!pointerDownInConsole) return;
    pointerDownInConsole = false;
    if (consoleDirty) renderSideConsole();
  };
  window.addEventListener('pointerup', releaseConsoleDrag, { passive: true });
  window.addEventListener('pointercancel', releaseConsoleDrag, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && getState().runtime.activeModal && !getState().runtime.activeMiniGame && !isFineDocumentOpen()) {
      playSfx('click');
      setActiveModal(null);
    }
  });

  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.getAttribute('data-action');

    switch (action) {
      case 'open-hub': {
        const hub = el.getAttribute('data-hub');
        const sub = el.getAttribute('data-sub');
        playSfx('click');
        if (getState().runtime.activeModal === hub && !sub) {
          setActiveModal(null);
          tryShowInterstitialAd();
        } else {
          setActiveModal(hub, sub);
          if (hub === 'empire') refreshLeaderboard();
        }
        break;
      }
      case 'close-console':
        playSfx('click');
        setActiveModal(null);
        tryShowInterstitialAd();
        break;
      case 'hub-subtab':
        playSfx('click');
        setActiveModal(el.getAttribute('data-hub'), el.getAttribute('data-sub'));
        if (el.getAttribute('data-sub') === 'rank') refreshLeaderboard();
        break;
      case 'quest-card-click':
        handleQuestCardShortcut();
        break;
      case 'claim-login-streak':
        claimLoginStreakReward();
        renderHudAll();
        break;
      case 'open-bay-minigame':
        openMiniGameForWaitingCar(el.getAttribute('data-car-id'));
        break;
      case 'open-fine-doc':
        playSfx('click');
        openFineDocumentModal(el.getAttribute('data-fine-id'));
        break;
      case 'idle-car-no-driver': {
        const carId = el.getAttribute('data-car-id');
        if (!getState().playerDriver.isOnLine) {
          const res = togglePlayerDriverOnLine(carId);
          if (!res.ok) showToast(res.reason, 'warn');
        } else {
          playSfx('click');
          setActiveModal('staff', 'drivers');
        }
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'toggle-mute':
        updateSettings({ soundEnabled: !getState().settings.soundEnabled });
        renderHudAll();
        break;
      case 'reset-cam':
        playSfx('click');
        resetCameraView();
        break;
      case 'pause-sim':
        playSfx('click');
        setPauseReason('manual', !getState().runtime.pauseReasons.manual);
        renderHudAll();
        break;
      case 'set-speed':
        playSfx('click');
        setSimSpeed(Number(el.getAttribute('data-speed')) || 1);
        renderHudAll();
        break;
      case 'toggle-player-online': {
        const res = togglePlayerDriverOnLine();
        if (!res.ok) showToast(res.reason, 'warn');
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'drive-this-car': {
        const res = togglePlayerDriverOnLine(el.getAttribute('data-car-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        renderHudAll();
        break;
      }
      case 'upgrade-zone': {
        const res = startZoneUpgrade(el.getAttribute('data-zone'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'send-car-bay': {
        const carId = el.getAttribute('data-car-id');
        const srv = el.getAttribute('data-service');
        const res = sendCarToBay(carId, srv, srv === 'tire_change' ? selectedTireByCar[carId] || 'winter' : null);
        if (!res.ok) showToast(res.reason, 'warn');
        else showToast(L('Машина направлена на пост — дождитесь подъезда', 'Car heading to bay — wait for arrival'), 'good');
        consoleDirty = true;
        break;
      }
      case 'buy-new-car': {
        const res = buyNewCar(el.getAttribute('data-key'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'buy-used-car': {
        const res = buyUsedCar(el.getAttribute('data-offer-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'sell-car': {
        const res = sellCar(el.getAttribute('data-car-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'accept-order': {
        const res = acceptOrderById(el.getAttribute('data-order-id'), { manualClick: true });
        if (!res.ok) showToast(res.reason, 'warn');
        else if (res.awaitingDeparture) {
          showToast(L('Такси выезжает на трассу — заказ начнётся после выезда', 'Taxi departing — ride begins once off-site'), 'good');
        }
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'repair-station':
        if (!openStationRepairMiniGame(el.getAttribute('data-zone-id'))) {
          showToast(L('Эта станция сейчас исправна', 'Station is already operational'), 'warn');
        }
        break;
      case 'upgrade-warehouse': {
        const res = upgradeWarehouseStorage(el.getAttribute('data-res'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'refill-cafe': {
        const res = refillDriverCafe(1.0);
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'set-promo-focus': {
        const res = setPromoPlazaFocus(el.getAttribute('data-mode'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'accept-tender': {
        const res = acceptCorporateTender(el.getAttribute('data-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'sell-depot-surplus': {
        const res = sellDepotSurplus(el.getAttribute('data-res'), 0.5);
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'accept-raise': {
        const res = acceptRaiseDemand(el.getAttribute('data-id'));
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'reject-raise': {
        const res = rejectRaiseDemand(el.getAttribute('data-id'), { timedOut: false });
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'toggle-auto-dispatch':
        if (!isAutoDispatchUnlocked()) {
          setActiveModal('staff', 'specialists');
        } else {
          playSfx('click');
          updateSettings({ autoAssignOrders: getState().settings.autoAssignOrders === false });
        }
        renderHudAll();
        consoleDirty = true;
        break;
      case 'order-supply': {
        const res = placeSupplyOrder(el.getAttribute('data-res'), el.getAttribute('data-batch'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'buy-research': {
        const res = buyResearchUpgrade(el.getAttribute('data-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'upgrade-staff': {
        const res = upgradeStaffRole(el.getAttribute('data-role'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'hire-driver': {
        const res = hireDriverCandidate(el.getAttribute('data-cand-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'auto-assign-drivers':
        autoAssignDriversToCars();
        consoleDirty = true;
        break;
      case 'rest-driver':
        sendDriverToRestNow(el.getAttribute('data-driver-id'));
        consoleDirty = true;
        break;
      case 'fire-driver': {
        const res = fireDriver(el.getAttribute('data-driver-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'upgrade-marketing': {
        const res = upgradeMarketingChannel(el.getAttribute('data-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'bank-deposit': {
        const res = depositToBank(Number(el.getAttribute('data-amt')));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'bank-withdraw': {
        const res = withdrawFromBank('all');
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'upgrade-branch': {
        const res = upgradeBranch(el.getAttribute('data-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'do-prestige': {
        const res = await executePrestigeReset();
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'buy-iap': {
        const res = await buyIapProduct(el.getAttribute('data-id'));
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'ad-cash-grant': {
        const res = await activateRewardedCashGrant();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'ad-boost-rev': {
        const res = await activateRewardedRevenueBoost();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'ad-supply-drop': {
        const res = await activateRewardedSupplyDrop();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'ad-instant-repair': {
        const res = await activateRewardedInstantRepair();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'ad-speedup-build': {
        const ad = await showRewardedVideoAd();
        if (!ad.rewarded) showToast(ad.reason, 'warn');
        else applyAdSpeedupToConstructions();
        consoleDirty = true;
        break;
      }
      case 'step-commission': {
        const cur = getState().pricing.parkCommission ?? 22;
        const delta = Number(el.getAttribute('data-delta')) || 0;
        setParkCommission(cur + delta);
        playSfx('click');
        consoleDirty = true;
        break;
      }
      case 'step-price-offset': {
        const clsId = el.getAttribute('data-class');
        const cur = getState().pricing.classOffsets[clsId] ?? 0;
        const delta = Number(el.getAttribute('data-delta')) || 0;
        setClassFareOffset(clsId, cur + delta);
        playSfx('click');
        consoleDirty = true;
        break;
      }
      case 'refresh-lb':
        await refreshLeaderboard();
        break;
      case 'yandex-login': {
        const res = await openYandexAuthDialog();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        else if (res.ok) showToast(L('Яндекс ID подключён', 'Yandex ID connected'), 'good');
        consoleDirty = true;
        break;
      }
      case 'manual-save':
        await saveGame({ flushCloud: true });
        showToast(L('Прогресс сохранён', 'Progress saved'), 'good');
        break;
      case 'set-lang':
        updateSettings({ lang: el.getAttribute('data-lang') });
        await saveGame({ flushCloud: false });
        renderHudAll();
        renderSideConsole();
        break;
      case 'toggle-low-gfx':
        updateSettings({ lowGraphics: !getState().settings.lowGraphics });
        consoleDirty = true;
        break;
      case 'hard-reset': {
        if (el.dataset.confirm !== '1') {
          el.dataset.confirm = '1';
          el.textContent = L('Нажмите повторно для полного сброса', 'Tap again to confirm reset');
          return;
        }
        resetStateForNewGame({ preserveMeta: false });
        generateUsedCarOffers();
        await saveGame({ flushCloud: true });
        setActiveModal(null);
        showToast(L('Новая смена открыта', 'New game started'), 'good');
        break;
      }
      default:
        break;
    }

    if (consoleDirty) renderSideConsole();
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    const act = t.getAttribute('data-action');
    if (act === 'price-offset') {
      const clsId = t.getAttribute('data-class');
      const val = Number(t.value);
      setClassFareOffset(clsId, val);
      t.style.setProperty('--pct', `${Math.round(((val + 30) / 90) * 100)}%`);
      const rateEl = document.getElementById(`lbl-rate-${clsId}`);
      if (rateEl) {
        const effRate = Math.round(CONFIG.ORDERS.CLASSES[clsId].baseFarePerKm * (1 + val / 100));
        rateEl.textContent = `${effRate} ₽/${L('км', 'km')}`;
      }
      const offEl = document.getElementById(`lbl-off-${clsId}`);
      if (offEl) {
        offEl.textContent = val >= 0 ? `+${val}%` : `${val}%`;
        offEl.className = `pill ${val > 20 ? 'warn' : 'good'}`;
      }
      const demEl = document.getElementById('lbl-demand-mult');
      if (demEl) demEl.textContent = `×${getPricingDemandMultiplier().toFixed(2)}`;
    } else if (act === 'park-commission') {
      const val = Number(t.value);
      setParkCommission(val);
      t.style.setProperty('--pct', `${Math.round(((val - 15) / 20) * 100)}%`);
      const commEl = document.getElementById('lbl-comm-val');
      if (commEl) commEl.textContent = `${val}%`;
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    const act = t.getAttribute('data-action');
    if (act === 'price-offset' || act === 'park-commission') {
      renderSideConsole();
    } else if (act === 'pick-tire') {
      selectedTireByCar[t.getAttribute('data-car-id')] = t.value;
    } else if (act === 'assign-driver') {
      assignDriverToCar(t.getAttribute('data-driver-id'), t.value || null);
      renderSideConsole();
    }
  });
}

export function initUi() {
  setupUiEvents();

  subscribe('modal_changed', () => {
    renderHudAll();
    renderSideConsole();
  });

  subscribe('orders_changed', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('fines_changed', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('car_arrived_at_bay', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('market_changed', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('market_event_started', (ev) => {
    if (ev) {
      showToast(`${L('Событие рынка:', 'Market news:')} ${L(ev.ru, ev.en)}`, ev.kind === 'crisis' || ev.kind === 'dumping' ? 'warn' : 'good');
    }
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('plot_ops_changed', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('raise_demands_changed', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('station_broken', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('station_repaired', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('trips_changed', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('season_changed', ({ seasonIndex }) => {
    const s = getCurrentSeasonConfig(seasonIndex);
    const tip = s.id === 'winter'
      ? L('Наступила зима — переобуйте авто в зимние шины!', 'Winter arrived — equip winter tires!')
      : `${L('Новый сезон:', 'New season:')} ${L(s.ru, s.en)}`;
    showToast(tip, s.id === 'winter' ? 'warn' : 'good');
    renderHudAll();
  });

  onLangChange(() => {
    renderHudAll();
    renderSideConsole();
  });

  renderHudAll();
  renderSideConsole();
}

export function tickUi(realDtSec) {
  hudTickerSec += realDtSec;
  if (hudTickerSec < 0.35 && !consoleDirty) return;

  if (hudTickerSec >= 0.35) {
    hudTickerSec = 0;
    renderHudAll();
  }

  const focusedTag = document.activeElement?.tagName;
  const interactingInput = focusedTag === 'SELECT' || focusedTag === 'INPUT';
  if (getState().runtime.activeModal && !interactingInput && !pointerDownInConsole) {
    renderSideConsole();
  }
}

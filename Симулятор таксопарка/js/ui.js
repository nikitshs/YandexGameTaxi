// js/ui.js
// Бортовой пульт v3: персональное меню каждого здания, меню покупки земли/слотов,
// окно «Итоги дня» ровно в 00:00 с разделом мировой экономики, ручная приёмка груза,
// 2 смены персонала с отлучками, инциденты директора и предупреждения по шинам

import { CONFIG } from './config.js';
import {
  getState,
  getCarDisplayName,
  getCurrentCityConfig,
  getCurrentPark,
  getCityFareScale,
  getCityPriceScale,
  getTotalNetworkCarsCount,
  switchActiveCity,
  renameCityPark,
  canUnlockCityPark,
  unlockCityPark,
  toggleInfiniteMoneyCheat,
  dismissZeroMoneyOffer,
  syncCurrentParkFromState,
  setTutorialOpen,
  completeTutorial,
  subscribe,
  setSimSpeed,
  setPauseReason,
  setActiveModal,
  setSelectedBuilding,
  setSelectedSlot,
  setSelectedSector,
  setDaySummaryReport,
  setPendingWaybill,
  updateSettings,
  resetStateForNewGame
} from './state.js';
import { L, getLang, formatNumber, formatDecimal, onLangChange } from './i18n.js';
import { svgIcon, seasonSvg, resourceSvg, zoneSvg } from './icons.js';
import {
  formatClock,
  getCurrentPeriodConfig,
  getCurrentSeasonConfig,
  getCombinedDemandMultiplier,
  getHoursUntilNextTireSeasonChange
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
  getServiceBayCapacity,
  getZoneConfig,
  getZoneState,
  getZoneLevel,
  canBuyLandSector,
  buyLandSector,
  getSlotConfig,
  getAvailableBuildingsForSlot,
  canBuildInSlot,
  startBuildInSlot,
  canUpgradeZone,
  startZoneUpgrade,
  hasAnyActiveConstruction,
  applyAdSpeedupToConstructions,
  canDemolishZone,
  demolishZone,
  getParkFenceLevel,
  getCurrentShiftKey,
  getShiftWorker,
  getActiveShiftStatus,
  getBreakReasonLabel,
  getRoleServiceDurationSec,
  getStaffShiftHourlyWage,
  canUpgradeStaffShift,
  upgradeStaffShift,
  getAcademyBonuses,
  getZoneConsumableMultiplier,
  isStationBroken,
  openStationRepairMiniGame,
  getInflatableBonuses
} from './buildings.js';
import {
  getResourceCapacity,
  getResourceStock,
  getWarehouseStorageLevel,
  getWarehouseUpgradeCost,
  upgradeWarehouseStorage,
  sellDepotSurplus,
  previewSupplyOrder,
  placeSupplyOrder,
  getSupplierTierConfig,
  setSelectedSupplierTier,
  getAwaitingReceiveDeliveries,
  openWaybillModal,
  confirmReceiveDelivery
} from './warehouse.js';
import {
  setClassFareOffset,
  setParkCommission,
  autoAdjustTariffsToMarket,
  toggleAutoMarketPricing,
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
  getCompetitorOffsetPercent,
  buildWorldEconomySnapshot,
  dismissEconomyBanner,
  setRoadsideReservePct,
  toggleSeasonalTireOrder,
  setPromoPlazaFocus,
  ensureTenderOffersPopulated,
  acceptCorporateTender,
  acceptRaiseDemand,
  rejectRaiseDemand,
  resolveDirectorIncident,
  unfreezeAggregatorByDirector
} from './market.js';
import {
  getCarClassConfig,
  isElectricCar,
  getTireName,
  getEffectiveNewCarPrice,
  getRequiredTireTypeForSeason,
  countCarsWithWrongSeasonTires,
  canBuyNewCar,
  buyNewCar,
  canBuyUsedCar,
  buyUsedCar,
  canSellCar,
  sellCar,
  sendCarToBay,
  openMiniGameForWaitingCar,
  getManualBayActionLabel,
  generateUsedCarOffers
} from './cars.js';
import {
  canHireCandidate,
  hireDriverCandidate,
  trainDriverInAcademy,
  fireDriver,
  getDriverAssignedToCar,
  assignDriverToCar,
  autoAssignDriversToCars,
  togglePlayerDriverOnLine,
  sendDriverToRestNow,
  isDriverOnActiveBreak,
  getDriverBreakLabel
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
  activateZeroMoneyEmergencyAd,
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
  getTotalUnpaidFinePenaltiesAmount,
  calculateDriverFineChance,
  getLawyerStatus
} from './fines.js';

let consoleDirty = true;
let hudDirty = true;
let hudDirtyCooldownSec = 0;
let hudTickerSec = 0;
let toastTimeoutId = null;
let toastActive = false;
let lastHudBannerTopPx = -1;
let cachedLeaderboard = { loading: false, entries: [] };
let selectedTireByCar = {};
let lastConsoleKey = '';
let lastConsoleHeadHtml = '';
let lastConsoleTabsHtml = '';
let lastConsoleBodyHtml = '';
let pointerDownInConsole = false;
let moneyClickCount = 0;
let moneyLastClickTs = 0;
let cheatKeyBuf = '';
let lastEcoBannerKey = '';
let lastEcoBannerSec = -1;
let lastEcoBannerPct = -1;
const hudHtmlCache = Object.create(null);

function setHtmlIfChanged(el, cacheKey, html) {
  if (!el) return;
  if (hudHtmlCache[cacheKey] === html) return;
  hudHtmlCache[cacheKey] = html;
  el.innerHTML = html;
}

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

function syncHudBannerTopOffset() {
  if (typeof document === 'undefined') return;
  const pod = document.getElementById('telemetry-pod');
  const podRect = pod?.getBoundingClientRect();
  let anchorBottom = podRect ? podRect.bottom : 58;
  if (typeof window !== 'undefined' && window.innerWidth <= 860) {
    const feed = document.getElementById('dispatch-feed');
    const feedRect = feed?.getBoundingClientRect();
    if (feedRect && feedRect.height > 0) {
      anchorBottom = Math.max(anchorBottom, feedRect.bottom);
    }
  }
  const nextTop = Math.max(68, Math.ceil(anchorBottom + 10));
  if (nextTop !== lastHudBannerTopPx) {
    lastHudBannerTopPx = nextTop;
    document.documentElement.style.setProperty('--hud-banner-top', `${nextTop}px`);
  }
}

export function resolveActiveTopNotificationSlot(
  state,
  {
    toastActive: isToast = false,
    hasBlockingOverlay = false,
    wrongCount = 0,
    hrsLeft = Infinity,
    nowMs = Date.now()
  } = {}
) {
  if (state.runtime?.activeMiniGame || hasBlockingOverlay) return null;
  if (isToast) return 'toast';
  if (state.director?.aggregatorFrozen) return 'aggregator_frozen';
  if (state.director?.activeIncident) return 'incident';
  if ((state.raiseDemands || []).length > 0) return 'raise';
  if (wrongCount > 0 && nowMs >= (state.runtime?.tireWarnSnoozeUntilMs || 0)) {
    return 'tire_wrong';
  }
  if (state.runtime?.eventBanner) return 'economy';
  if (
    hrsLeft <= (CONFIG.NOTIFICATIONS?.TIRE_SOON_WARN_HOURS ?? 4.0) &&
    state.runtime?.dismissedTireSoonSeasonIdx !== state.gameTime?.seasonIndex
  ) {
    return 'tire_soon';
  }
  return null;
}

function clearEconomyBannerDom(el) {
  if (!el) return;
  if (lastEcoBannerKey !== '' || el.className !== 'economy-event-banner') {
    lastEcoBannerKey = '';
    lastEcoBannerSec = -1;
    lastEcoBannerPct = -1;
    el.innerHTML = '';
    el.className = 'economy-event-banner';
  }
}

export function showToast(message, kind = 'good') {
  if (getState().runtime?.activeMiniGame) return;
  const el = document.getElementById('toast-banner');
  if (!el) return;
  const clean = String(message || '').trim();
  toastActive = true;
  renderTopNotifications();
  el.textContent = clean;
  el.className = `toast-banner visible ${kind}`;
  if (toastTimeoutId) clearTimeout(toastTimeoutId);
  toastTimeoutId = setTimeout(() => {
    toastActive = false;
    el.classList.remove('visible');
    renderTopNotifications();
  }, CONFIG.NOTIFICATIONS.TOAST_DURATION_MS || 2800);
}

export function renderTopNotifications() {
  syncHudBannerTopOffset();
  const state = getState();
  const hasBlockingOverlay = Boolean(
    state.runtime.daySummaryReport ||
    state.runtime.pendingWaybillId ||
    state.runtime.activeMiniGame ||
    state.runtime.namingModalMode ||
    state.runtime.pendingZeroMoneyOffer ||
    state.runtime.tutorialOpen ||
    isFineDocumentOpen()
  );
  const wrongCount = countCarsWithWrongSeasonTires();
  const hrsLeft = getHoursUntilNextTireSeasonChange(state.gameTime);
  const slot = resolveActiveTopNotificationSlot(state, {
    toastActive,
    hasBlockingOverlay,
    wrongCount,
    hrsLeft,
    nowMs: Date.now()
  });
  state.runtime.activeTopNotification = slot;

  // 1. Экономический баннер
  const ecoEl = document.getElementById('economy-event-banner');
  if (ecoEl) {
    const banner = slot === 'economy' ? state.runtime.eventBanner : null;
    if (!banner) {
      clearEconomyBannerDom(ecoEl);
    } else {
      const pct = Math.max(0, Math.min(100, Math.round((banner.remainingRealSec / Math.max(1, banner.totalRealSec || 14)) * 100)));
      const remSec = Math.max(0, Math.ceil(banner.remainingRealSec));
      const key = `${banner.id}_${banner.scope}_${getLang()}`;

      if (key === lastEcoBannerKey) {
        if (remSec !== lastEcoBannerSec) {
          lastEcoBannerSec = remSec;
          const secEl = ecoEl.querySelector('.eco-timer-sec');
          if (secEl) secEl.textContent = `${remSec}${L('с', 's')}`;
        }
        if (pct !== lastEcoBannerPct) {
          lastEcoBannerPct = pct;
          const barEl = ecoEl.querySelector('.eco-timer-bar');
          if (barEl) barEl.style.width = `${pct}%`;
        }
      } else {
        lastEcoBannerKey = key;
        lastEcoBannerSec = remSec;
        lastEcoBannerPct = pct;
        const chipsHtml = (banner.chips || [])
          .map((c) => `<span class="eco-impact-chip ${c.good ? 'good' : 'bad'}">${escapeHtml(c.text)}</span>`)
          .join('');
        const scopeLabel =
          banner.scope === 'world'
            ? L('МИРОВОЕ СОБЫТИЕ', 'GLOBAL MARKET EVENT')
            : L('СОБЫТИЕ ЭКОНОМИКИ', 'CITY ECONOMY SHIFT');
        const goSub = banner.actionTab === 'warehouse' ? 'supply' : 'empire';
        const goSubTab = banner.actionTab === 'warehouse' ? 'warehouse' : 'pricing';
        const goLabel = banner.actionTab === 'warehouse' ? L('К складу', 'Warehouse') : L('К тарифам', 'Tariffs');

        ecoEl.className = `economy-event-banner visible scope-${banner.scope} kind-${banner.kind}`;
        ecoEl.innerHTML = `
          <div class="eco-banner-card">
            <div class="eco-banner-head">
              <div class="eco-banner-title-row">
                <span class="eco-scope-pill">${banner.icon} ${scopeLabel}</span>
                <strong>${escapeHtml(L(banner.ru, banner.en))}</strong>
              </div>
              <div class="eco-banner-ctrls">
                <span class="eco-timer-sec">${remSec}${L('с', 's')}</span>
                <button class="eco-close-btn" data-action="dismiss-economy-banner" aria-label="${L('Закрыть', 'Close')}">×</button>
              </div>
            </div>
            <div class="eco-banner-desc">${escapeHtml(L(banner.descRu, banner.descEn))}</div>
            <div class="eco-banner-foot">
              <div class="eco-chips-row">${chipsHtml}</div>
              <div class="eco-action-row">
                <span class="eco-tip-text">${escapeHtml(L(banner.actionTipRu, banner.actionTipEn))}</span>
                ${banner.actionTab !== 'warehouse' ? `<button class="btn amber" data-action="auto-adjust-prices">${svgIcon('bolt', 13)} <span>${L('Авто-цены', 'Auto-Price')}</span></button>` : ''}
                <button class="btn ${banner.kind === 'crisis' || banner.kind === 'dumping' ? 'amber' : 'emerald'}" data-action="open-hub" data-hub="${goSub}" data-sub="${goSubTab}">${goLabel}</button>
              </div>
            </div>
            <div class="eco-timer-track"><div class="eco-timer-bar" style="width:${pct}%"></div></div>
          </div>
        `;
      }
    }
  }

  // 2. Предупреждение по шинам или заморозка агрегатора
  const tireWarnEl = document.getElementById('tire-warning-banner');
  if (tireWarnEl) {
    let tireHtml = '';
    if (slot === 'aggregator_frozen') {
      tireHtml = `
        <div class="tire-alert-card bad">
          <div>
            <strong>${svgIcon('alert', 15)} ${L('АГРЕГАТОР ЗАМОРОЖЕН ИЗ-ЗА ПРОПУСКА ИНЦИДЕНТОВ!', 'AGGREGATOR FROZEN — DIRECTOR ABSENT!')}</strong>
            <div class="card-sub">${L('Новые заказы не поступают. Восстановите контроль парка.', 'Orders halted. Restore fleet control.')}</div>
          </div>
          <button class="btn amber" data-action="unfreeze-aggregator">${L('Восстановить', 'Restore')} (−${formatRubles(CONFIG.DIRECTOR.UNFREEZE_FINE)})</button>
        </div>
      `;
    } else if (slot === 'tire_wrong') {
      const grace = state.plotOps?.tireSeasonGraceHours || 0;
      const reqTire = getRequiredTireTypeForSeason(state.gameTime.seasonIndex);
      const reqLabel = reqTire === 'winter' ? L('Зимние шипы', 'Winter Studded') : L('Летние', 'Summer');
      tireHtml = `
        <div class="tire-alert-card warn">
          <div>
            <strong>${svgIcon('tire', 15)} ${L(`СРОЧНО ПЕРЕОБУЙТЕ ${wrongCount} АВТО (${reqLabel})!`, `SWAP TIRES ON ${wrongCount} CAR(S) (${reqLabel})!`)}</strong>
            <div class="card-sub">${grace > 0 ? L(`Льготное окно: ${grace.toFixed(1)} ч, затем поломки на 5 мин!`, `Grace window: ${grace.toFixed(1)}h before 5m lock!`) : L('Окно истекло! Машины ломаются в рейсе на 5 минут в СТО!', 'Grace expired! Cars break down for 5m in Workshop!')}</div>
          </div>
          <div class="tire-alert-actions">
            <button class="btn amber" data-action="open-hub" data-hub="garage" data-sub="fleet">${L('В гараж', 'Garage')}</button>
            <button class="eco-close-btn" data-action="snooze-tire-warning" aria-label="${L('Отложить', 'Snooze')}">×</button>
          </div>
        </div>
      `;
    } else if (slot === 'tire_soon') {
      const nextS = getCurrentSeasonConfig((state.gameTime.seasonIndex + 1) % 4);
      const nextTireLbl = nextS.requiredTire === 'winter' ? L('Зимние', 'Winter') : L('Летние', 'Summer');
      tireHtml = `
        <div class="tire-alert-card info">
          <div>
            <strong>${svgIcon('tire', 15)} ${L(`Через ${Math.ceil(hrsLeft)}ч смена сезона (${nextS.ru})!`, `Season shifts to ${nextS.en} in ${Math.ceil(hrsLeft)}h!`)}</strong>
            <div class="card-sub">${L(`Закупите ${nextTireLbl} шины на склад заранее.`, `Stock ${nextTireLbl} tires in Warehouse ahead of time.`)}</div>
          </div>
          <div class="tire-alert-actions">
            <button class="btn ghost" data-action="open-hub" data-hub="supply" data-sub="warehouse">${L('Склад', 'Warehouse')}</button>
            <button class="eco-close-btn" data-action="dismiss-tire-soon" aria-label="${L('Закрыть', 'Close')}">×</button>
          </div>
        </div>
      `;
    }
    setHtmlIfChanged(tireWarnEl, 'tireWarn', tireHtml);
  }

  // 3. Срочный инцидент директора
  const incEl = document.getElementById('incident-alert-banner');
  if (incEl) {
    const inc = slot === 'incident' ? state.director?.activeIncident : null;
    let incHtml = '';
    if (inc) {
      const pct = Math.max(0, Math.min(100, Math.round((inc.remainingSec / Math.max(1, inc.totalSec)) * 100)));
      const btns = inc.choices
        .map((c, idx) => `<button class="btn ${idx === 0 ? 'amber' : 'ghost'}" style="flex:1" data-action="resolve-incident" data-idx="${idx}">${escapeHtml(L(c.ru, c.en))}</button>`)
        .join('');
      incHtml = `
        <div class="raise-alert-card incident">
          <div class="raise-alert-top">
            <strong>${svgIcon('alert', 16)} ${L('РЕШЕНИЕ ДИРЕКТОРА:', 'DIRECTOR CALL:')} ${escapeHtml(L(inc.ru, inc.en))}</strong>
            <span class="pill bad">${Math.ceil(inc.remainingSec)}с</span>
          </div>
          <div class="raise-alert-sub">${escapeHtml(L(inc.descRu, inc.descEn))} (${L('Пропусков:', 'Missed:')} ${state.director.ignoredCount}/${CONFIG.DIRECTOR.MAX_IGNORED_BEFORE_FREEZE})</div>
          <div class="stat-bar-track"><div class="stat-bar-fill warn" style="width:${pct}%"></div></div>
          <div class="btn-row">${btns}</div>
        </div>
      `;
    }
    setHtmlIfChanged(incEl, 'incident', incHtml);
  }

  // 4. Требование повышения зарплаты
  const raiseEl = document.getElementById('raise-alert-banner');
  if (raiseEl) {
    const demand = slot === 'raise' ? (state.raiseDemands || [])[0] : null;
    let raiseHtml = '';
    if (demand) {
      const pct = Math.max(0, Math.min(100, Math.round((demand.remainingSec / Math.max(1, demand.totalSec)) * 100)));
      raiseHtml = `
        <div class="raise-alert-card">
          <div class="raise-alert-top">
            <strong>${svgIcon('alert', 16)} ${escapeHtml(demand.name)} (${escapeHtml(demand.roleTitle)}) ${L('требует прибавку!', 'demands a raise!')}</strong>
            <span class="pill bad">${Math.ceil(demand.remainingSec)}с</span>
          </div>
          <div class="raise-alert-sub">${L('Ставка:', 'Wage:')} ${demand.currentWage} → <b>${demand.requestedWage} ₽/${L('ч', 'h')}</b> (+${demand.raisePct}%).</div>
          <div class="stat-bar-track"><div class="stat-bar-fill bad" style="width:${pct}%"></div></div>
          <div class="btn-row">
            <button class="btn emerald" style="flex:1" data-action="accept-raise" data-id="${demand.id}">${L('Повысить зарплату', 'Approve Raise')}</button>
            <button class="btn danger" data-action="reject-raise" data-id="${demand.id}">${L('Отказать', 'Decline')}</button>
          </div>
        </div>
      `;
    }
    setHtmlIfChanged(raiseEl, 'raise', raiseHtml);
  }
}

export function renderEconomyEventBanner() {
  renderTopNotifications();
}

export function openParkNamingModal(mode = 'starter', cityId = getCurrentCityConfig().id) {
  const state = getState();
  state.runtime.namingModalMode = mode;
  state.runtime.namingTargetCityId = cityId;
  if (mode === 'starter') {
    setPauseReason('naming', true);
  }
  renderParkNameOverlay();
}

export function renderParkNameOverlay() {
  const el = document.getElementById('park-name-overlay');
  if (!el) return;
  const state = getState();
  const mode = state.runtime.namingModalMode;
  if (!mode) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }

  const cityId = state.runtime.namingTargetCityId || state.activeCityId;
  const cityCfg = CONFIG.CITIES.find((c) => c.id === cityId) || CONFIG.CITIES[0];
  const park = state.parks?.[cityId];
  const currentName = park?.name || L(cityCfg.defaultNameRu, cityCfg.defaultNameEn);
  const isStarter = mode === 'starter';

  el.style.display = 'flex';
  el.innerHTML = `
    <div class="park-name-card" role="dialog" aria-modal="true" aria-labelledby="pn-title">
      <div class="checker-strip"></div>
      <div class="ds-kicker">${escapeHtml(L(cityCfg.ru, cityCfg.en))} · ${L('Ур. местности', 'Tier')} ${cityCfg.tier}/5</div>
      <h2 id="pn-title">${isStarter ? L('Назовите ваш первый таксопарк', 'Name Your First Taxi Park') : L('Новое название таксопарка', 'Rename Taxi Park')}</h2>
      <p class="card-sub">${L('Это название будет отображаться на карте городов и на вывеске КПП вашей базы в 3D-мире.', 'This custom name appears on the city map and your 3D gate entrance sign.')}</p>
      <input id="park-name-input" class="park-name-input" type="text" maxlength="24" value="${escapeHtml(currentName)}" placeholder="${escapeHtml(L(cityCfg.defaultNameRu, cityCfg.defaultNameEn))}" />
      <div class="btn-row" style="margin-top:12px;">
        ${!isStarter ? `<button class="btn ghost" data-action="close-park-name">${L('Отмена', 'Cancel')}</button>` : ''}
        <button class="btn amber" style="flex:1" data-action="submit-park-name">${isStarter ? L('Открыть таксопарк и начать смену', 'Open Taxi Park & Start') : L('Сохранить название', 'Save Name')}</button>
      </div>
    </div>
  `;
  setTimeout(() => {
    const inp = document.getElementById('park-name-input');
    if (inp) {
      inp.focus();
      inp.select();
    }
  }, 40);
}

export function renderZeroMoneyOverlay() {
  const el = document.getElementById('zero-money-overlay');
  if (!el) return;
  const state = getState();
  const shouldShow = Boolean(
    state.runtime.pendingZeroMoneyOffer &&
    !state.runtime.activeMiniGame &&
    !state.runtime.namingModalMode &&
    !state.runtime.daySummaryReport &&
    !state.runtime.tutorialOpen &&
    !state.runtime.infiniteMoney
  );

  if (!shouldShow) {
    if (state.runtime.pauseReasons.zeroMoneyAd && !state.runtime.pendingZeroMoneyOffer) {
      setPauseReason('zeroMoneyAd', false);
    }
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }

  if (!state.runtime.pauseReasons.zeroMoneyAd) {
    setPauseReason('zeroMoneyAd', true);
  }
  const grant = CONFIG.PROGRESSION.REWARDED_AD.EMERGENCY_ZERO_MONEY_REWARD || 50000;
  el.style.display = 'flex';
  el.innerHTML = `
    <div class="waybill-card zero-money-card" role="dialog" aria-modal="true" aria-labelledby="zm-title">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${L('ЭКСТРЕННАЯ СУБСИДИЯ ИНВЕСТОРА · БАЛАНС 0 ₽', 'INVESTOR BAILOUT · ZERO BALANCE')}</div>
          <h3 id="zm-title">${svgIcon('wallet', 18)} <span>${L('Касса таксопарка опустела (0 ₽)!', 'Out of Cash (0 ₽)!')}</span></h3>
        </div>
      </div>
      <div class="waybill-body">
        <div class="ad-cash-hero" style="margin:0;">
          <div class="card-top">
            <div>
              <div class="ad-hero-kicker">${L('МГНОВЕННАЯ ПОДДЕРЖКА БЕЗ ДОЛГОВ', 'INSTANT DEBT-FREE GRANT')}</div>
              <strong>${L('Получить антикризисный транш за видео-рекламу', 'Watch Video Ad for Emergency Capital')}</strong>
            </div>
            <span class="ad-hero-amount">+${formatRubles(grant)}</span>
          </div>
          <div class="card-sub">${L('Посмотрите короткую видео-рекламу и сразу получите 50 000 ₽ на закупку топлива, оплату штрафов и развитие парка.', 'Watch a short video ad to immediately receive 50,000 ₽ for fuel, fines, and fleet operations.')}</div>
        </div>
        <button class="btn ad-hero-cta full" data-action="claim-zero-money-ad">
          ${svgIcon('video', 17)} <span>${L('Смотреть видео и получить +50 000 ₽', 'Watch Video & Claim +50,000 ₽')}</span>
        </button>
        <button class="btn ghost full" data-action="dismiss-zero-money-ad">
          ${L('Продолжить самостоятельно', 'Continue Without Bonus')}
        </button>
      </div>
    </div>
  `;
}

// --- КРАТКОЕ СТАРТОВОЕ ОБУЧЕНИЕ (С ПРОПУСКОМ) ---

const TUTORIAL_STEPS = [
  {
    icon: 'taxi',
    ru: 'Заказы и первый заработок',
    en: 'Orders & First Revenue',
    textRu: 'В правой колонке «Рация эфира» появляются вызовы клиентов. Нажмите «Поехать ×1.5», чтобы самому сесть за руль первой машины и сразу заработать.',
    textEn: 'Incoming ride calls appear in the Dispatch Radio on the right. Click "Drive ×1.5" to drive your first car personally and earn bonus fare.',
    tipsRu: [
      'Сверху показан баланс, рейтинг парка, время суток и кнопки ускорения (1× / 2× / 4×).',
      'Если машина свободна, но без водителя — нажмите на жёлтый маркер над ней прямо в 3D-мире.'
    ],
    tipsEn: [
      'Top bar shows cash balance, rating, time of day, and simulation speed (1× / 2× / 4×).',
      'Click any 3D building or car directly in the scene to inspect or act quickly.'
    ]
  },
  {
    icon: 'fuel',
    ru: 'АЗС, Мойка, СТО и посты',
    en: 'Fuel, Wash, Workshop & Bays',
    textRu: 'После рейсов авто расходует топливо, пачкается и изнашивается. Обслуживание (автоматическое и ручное) начинается только ПОСЛЕ того, как машина физически подъедет на пост.',
    textEn: 'Trips consume fuel and wear. Refueling, washing, and repairs start ONLY after the car physically drives up to its bay.',
    tipsRu: [
      'Пока на смене нет работника — на кнопке будет указано прямое действие: «Заправить», «Помыть», «Починить».',
      'Когда наймёте сменщиков в здании, они будут обслуживать авто сами (или подмените их во время обеда/перекура).'
    ],
    tipsEn: [
      'With no shift worker hired, bay buttons show the direct action ("Refuel", "Wash", "Repair").',
      'Once hired, shift workers automate bays — cover for them manually while they take breaks.'
    ]
  },
  {
    icon: 'radar',
    ru: 'Водители и Оператор (IT-Диспетчерская)',
    en: 'Drivers & Radio Operator',
    textRu: 'Наймите наёмного водителя в разделе «Люди → Водители», чтобы машина ездила без вас. А для автоприёма заказов нужен Оператор эфира.',
    textEn: 'Hire fleet drivers under Staff → Drivers to run shifts automatically. To automate dispatching, you need a Radio Operator.',
    tipsRu: [
      'Важно: чтобы нанять Оператора, сначала выкупите участок земли и постройте здание «IT-Диспетчерская»!',
      'Штатные водители уходят на обед/перекур только после полной остановки на своём парковочном месте.'
    ],
    tipsEn: [
      'Important: build the "IT Dispatch Center" on an owned land slot first to unlock hiring an Operator!',
      'Drivers only start meal or smoke breaks after coming to a full stop in their parking bay.'
    ]
  },
  {
    icon: 'supply',
    ru: 'Склад, рынок и штрафы ГИБДД',
    en: 'Warehouse, Market & Fines',
    textRu: 'Следите за 7 датчиками внизу — топливо, химия, запчасти и масло тратятся при каждом обслуживании и работе построек.',
    textEn: 'Watch the 7 bottom gauges — fuel, wash chem, parts, and oil deplete on every service and building operation.',
    tipsRu: [
      'Ловите скидки на рынке ресурсов и регулируйте тарифы в «Компания → Тарифы» (есть кнопка «Авто-цены»).',
      'Приходящие штрафы ГИБДД требуют подписи от руки в бланке — за просрочку начисляются пени.'
    ],
    tipsEn: [
      'Watch dynamic market events and adjust tariffs under Company → Tariffs (or use Auto-Price).',
      'Sign incoming traffic fine tickets by hand to pay them before overdue penalties accrue.'
    ]
  },
  {
    icon: 'empire',
    ru: 'Земля, придорожные зазывалы и города',
    en: 'Expansion, Inflatables & Cities',
    textRu: 'Выкупайте землю, ставьте вдоль дороги надувных зазывал и АЗС/магазины, а затем открывайте новые таксопарки на карте России.',
    textEn: 'Buy land plots, place roadside inflatable air-dancers, shops & highway fuel plazas, and expand your network to new cities.',
    tipsRu: [
      'Надувные фигуры у трассы привлекают больше машин в придорожные магазины, кафе и на АЗС.',
      'В разделе «Компания → Сеть» каждый новый город развивается с нуля со своей архитектурой.'
    ],
    tipsEn: [
      'Inflatable air-dancers along the road pull extra passing traffic to your shops, cafe, and fuel plaza.',
      'Under Company → Branches, each new city starts fresh with its own layout and unique building.'
    ]
  }
];

export function renderTutorialOverlay() {
  const el = document.getElementById('tutorial-overlay');
  if (!el) return;
  const state = getState();
  const show = Boolean(
    state.runtime.tutorialOpen &&
    !state.runtime.namingModalMode &&
    !state.runtime.daySummaryReport
  );
  if (!show) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }

  const total = TUTORIAL_STEPS.length;
  const idx = Math.max(0, Math.min(total - 1, Number(state.runtime.tutorialStep) || 0));
  const step = TUTORIAL_STEPS[idx];
  const isLast = idx >= total - 1;
  const tips = getLang() === 'en' ? step.tipsEn : step.tipsRu;

  const dotsHtml = TUTORIAL_STEPS.map((_, i) =>
    `<span class="tutorial-dot ${i === idx ? 'active' : i < idx ? 'done' : ''}"></span>`
  ).join('');

  el.style.display = 'flex';
  el.innerHTML = `
    <div class="waybill-card tutorial-card" role="dialog" aria-modal="true" aria-labelledby="tut-title">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${L('ОБУЧЕНИЕ · ШАГ', 'TUTORIAL · STEP')} ${idx + 1} / ${total}</div>
          <h3 id="tut-title">${svgIcon(step.icon, 18)} <span>${escapeHtml(L(step.ru, step.en))}</span></h3>
        </div>
        <button class="btn ghost" data-action="skip-tutorial">${L('Пропустить обучение', 'Skip Tutorial')}</button>
      </div>
      <div class="waybill-body">
        <div class="tutorial-steps-dots" aria-hidden="true">${dotsHtml}</div>
        <p class="tutorial-lead">${escapeHtml(L(step.textRu, step.textEn))}</p>
        <ul class="tutorial-list">
          ${tips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
        </ul>
        <div class="btn-row tutorial-actions">
          ${idx > 0 ? `<button class="btn ghost" data-action="prev-tutorial-step">${L('Назад', 'Back')}</button>` : ''}
          <button class="btn amber" style="flex:1" data-action="next-tutorial-step">
            ${isLast ? `${svgIcon('play', 15)} <span>${L('Начать работу!', 'Start Playing!')}</span>` : `${L('Далее', 'Next')} (${idx + 2}/${total}) →`}
          </button>
        </div>
      </div>
    </div>
  `;
}

// --- ОКНО «ИТОГИ ДНЯ» В 00:00 (С ПАУЗОЙ И МИРОВОЙ ЭКОНОМИКОЙ) ---

export function renderDaySummaryOverlay() {
  const el = document.getElementById('day-summary-overlay');
  if (!el) return;
  const report = getState().runtime.daySummaryReport;
  if (!report) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }

  const p = report.pnl;
  const eco = report.worldEconomy;
  const pen = report.penaltySummary;
  const prevDiff = report.prevProfit !== null ? p.operatingProfit - report.prevProfit : null;
  const diffStr =
    prevDiff !== null
      ? `<span class="pill ${prevDiff >= 0 ? 'good' : 'bad'}">${prevDiff >= 0 ? '+' : ''}${formatRubles(prevDiff)} ${L('к вчерашнему', 'vs yesterday')}</span>`
      : '';

  const resRows = eco.resources
    .map((r) => {
      const cls = r.pct > 12 ? 'bad' : r.pct < -12 ? 'good' : 'warn';
      const arrow = r.trend === 'up' ? '↑' : r.trend === 'down' ? '↓' : '→';
      return `
        <div class="ds-eco-chip">
          <div class="ds-eco-top">${resourceSvg(r.id, 13)} <span>${escapeHtml(L(r.ru, r.en))}</span></div>
          <div class="ds-eco-val"><b>${formatNumber(r.unitCost)} ₽/${L(r.unitRu, r.unitEn)}</b> <span class="pill ${cls}">${r.pct >= 0 ? `+${r.pct}%` : `${r.pct}%`} ${arrow}</span></div>
        </div>
      `;
    })
    .join('');

  const evHtml = eco.activeEvent
    ? `
      <div class="ds-event-box ${eco.activeEvent.kind}">
        <strong>${svgIcon('alert', 15)} ${escapeHtml(L(eco.activeEvent.ru, eco.activeEvent.en))}</strong>
        <div>${escapeHtml(L(eco.activeEvent.descRu, eco.activeEvent.descEn))}</div>
      </div>
    `
    : `<div class="ds-outlook-box">${escapeHtml(L(eco.outlookRu, eco.outlookEn))}</div>`;

  const alerts = [];
  if (pen.newPenaltiesAccrued > 0) {
    alerts.push(`<div class="ds-alert warn">${L(`Начислены пени за просроченные штрафы: +${formatRubles(pen.newPenaltiesAccrued)}`, `Late fine penalties accrued: +${formatRubles(pen.newPenaltiesAccrued)}`)}</div>`);
  }
  if (pen.bailiffCount > 0) {
    alerts.push(`<div class="ds-alert bad">${L(`Приставы списали ${pen.bailiffCount} просроч. штраф(а) на ${formatRubles(pen.bailiffCollected)} (−0.18★)`, `Bailiffs forcibly collected ${pen.bailiffCount} overdue fine(s): ${formatRubles(pen.bailiffCollected)}`)}</div>`);
  }
  if (report.season.wrongTiresCount > 0) {
    const reqLbl = report.season.requiredTire === 'winter' ? L('Зимние', 'Winter') : L('Летние', 'Summer');
    alerts.push(`<div class="ds-alert bad">${L(`Внимание! ${report.season.wrongTiresCount} авто на несезонных шинах! Нужны: ${reqLbl}. Иначе — поломка на 5 мин в СТО!`, `Warning! ${report.season.wrongTiresCount} car(s) on wrong-season tires (${reqLbl} required)!`)}</div>`);
  }

  el.style.display = 'flex';
  el.innerHTML = `
    <div class="day-summary-card" role="dialog" aria-modal="true" aria-labelledby="ds-title">
      <div class="checker-strip"></div>
      <div class="ds-head">
        <div>
          <div class="ds-kicker">${L('ПАУЗА В 00:00 · ЕЖЕДНЕВНЫЙ ОТЧЁТ ДИРЕКТОРА', 'MIDNIGHT PAUSE 00:00 · DIRECTOR REPORT')}</div>
          <h2 id="ds-title">${svgIcon('chart', 20)} ${L(`Итоги Дня #${report.finishedDay}`, `Day #${report.finishedDay} Summary`)}</h2>
        </div>
        <div class="ds-head-right">
          ${diffStr}
          <span class="pill ${p.operatingProfit >= 0 ? 'good' : 'bad'}">${L('Опер. прибыль:', 'Op. Profit:')} ${formatRubles(p.operatingProfit)}</span>
        </div>
      </div>

      ${alerts.length ? `<div class="ds-alerts">${alerts.join('')}</div>` : ''}

      <div class="ds-grid">
        <div class="ds-panel">
          <h3>${svgIcon('wallet', 15)} ${L('Доходы за сутки', 'Daily Income')}</h3>
          <div class="pnl-list">
            <div class="pnl-item"><span>${L('Выручка с рейсов', 'Taxi Trips')} (${p.ordersCompleted} ${L('вып.', 'ok')} / ${p.ordersBroken} ${L('пол.', 'fail')})</span><b style="color:#6ee7b7">+${formatRubles(p.revenue)}</b></div>
            <div class="pnl-item"><span>${L('Чаевые водителям', 'Driver Tips')}</span><b style="color:#6ee7b7">+${formatRubles(p.tips)}</b></div>
            <div class="pnl-item"><span>${L('Придорожный бизнес (АЗС / Drive-Thru)', 'Roadside Business')} (${report.roadsideClientsToday})</span><b style="color:#6ee7b7">+${formatRubles(p.roadsideIncome)}</b></div>
            <div class="pnl-item"><span>${L('Сеть филиалов', 'Regional Branches')}</span><b style="color:#6ee7b7">+${formatRubles(p.branchIncome)}</b></div>
            <div class="pnl-item"><span>${L('Контракты, банк и бонусы', 'Contracts, Bank & Bonuses')}</span><b style="color:#6ee7b7">+${formatRubles(p.bonuses)}</b></div>
            <div class="pnl-item total"><span>${L('ИТОГО ДОХОДОВ', 'TOTAL INCOME')}</span><b style="color:#6ee7b7">+${formatRubles(p.totalIncome)}</b></div>
          </div>
        </div>

        <div class="ds-panel">
          <h3>${svgIcon('document', 15)} ${L('Расходы (раздельно по статьям)', 'Itemized Expenses')}</h3>
          <div class="pnl-list">
            <div class="pnl-item"><span>${L('Зарплаты водителей такси', 'Taxi Driver Salaries')}</span><b style="color:#fca5a5">−${formatRubles(p.driverSalaries)}</b></div>
            <div class="pnl-item"><span>${L('Зарплаты персонала смен (АЗС/Мойка/СТО/Дисп.)', 'Base Shift Staff Wages')}</span><b style="color:#fca5a5">−${formatRubles(p.staffSalaries)}</b></div>
            <div class="pnl-item"><span>${L('Топливо АИ-95 и заряд EV', 'Fuel & EV Charging')}</span><b style="color:#fca5a5">−${formatRubles(p.fuel)}</b></div>
            <div class="pnl-item"><span>${L('Расходники (химия, запчасти, масло, шины, еда)', 'Supplies (Foam, Parts, Oil, Tires, Food)')}</span><b style="color:#fca5a5">−${formatRubles(p.consumables)}</b></div>
            <div class="pnl-item"><span>${L('Содержание автопарка и ремонты', 'Fleet Upkeep & Repairs')}</span><b style="color:#fca5a5">−${formatRubles(p.upkeep + p.repairs)}</b></div>
            <div class="pnl-item"><span>${L('Штрафы ГИБДД', 'Traffic Fines')}</span><b style="color:#fca5a5">−${formatRubles(p.fines)}</b></div>
            <div class="pnl-item"><span>${L('Пени по просрочке штрафов', 'Late Fine Penalties')}</span><b style="color:#fca5a5">−${formatRubles(p.finePenalties)}</b></div>
            <div class="pnl-item"><span>${L('Стройка, земля и покупка авто (CapEx)', 'Construction, Land & Cars (CapEx)')}</span><b style="color:#fcd34d">−${formatRubles(p.capexExpenses)}</b></div>
            <div class="pnl-item total"><span>${L('ЧИСТЫЙ ПОТОК ДНЯ', 'NET CASHFLOW')}</span><b style="color:${p.netCashflow >= 0 ? '#6ee7b7' : '#fca5a5'}">${formatRubles(p.netCashflow)}</b></div>
          </div>
        </div>
      </div>

      <div class="ds-panel ds-eco-panel">
        <div class="card-top">
          <h3>${svgIcon('empire', 15)} ${L('Ситуация во внутриигровой экономике и события мира', 'World Economy & Market Events')}</h3>
          <span class="pill ${eco.competitorPct > 10 ? 'good' : eco.competitorPct < -6 ? 'bad' : 'warn'}">${L('Тарифы конкурентов:', 'Rival Fares:')} ${eco.competitorPct >= 0 ? `+${eco.competitorPct}%` : `${eco.competitorPct}%`}</span>
        </div>
        ${evHtml}
        <div class="ds-eco-grid">${resRows}</div>
      </div>

      <div class="ds-footer">
        <div class="ds-footer-stats">
          <span>${L('Баланс на утро:', 'Morning Cash:')} <b>${formatRubles(report.balanceAfter)}</b></span>
          <span>${L('Рейтинг:', 'Rating:')} <b>★ ${report.parkRating.toFixed(2)}</b></span>
          <span>${L('Капитализация:', 'Valuation:')} <b>${formatRubles(report.valuation)}</b></span>
        </div>
        <button class="btn amber ds-continue-btn" data-action="close-day-summary">
          ${svgIcon('play', 16)} <span>${L(`Начать День #${report.newDay}`, `Start Day #${report.newDay}`)}</span>
        </button>
      </div>
    </div>
  `;
}

// --- ОКНО РУЧНОЙ ПРИЁМКИ НАКЛАДНОЙ ---

export function renderWaybillOverlay() {
  const el = document.getElementById('waybill-overlay');
  if (!el) return;
  const id = getState().runtime.pendingWaybillId;
  const d = id ? (getState().warehouse.deliveries || []).find((x) => x.id === id) : null;
  if (!d) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }

  const resCfg = CONFIG.WAREHOUSE.RESOURCES[d.resourceId];
  const tierCfg = getSupplierTierConfig(d.tierId || 'standard');

  el.style.display = 'flex';
  el.innerHTML = `
    <div class="waybill-card" role="dialog" aria-modal="true">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${L('СКЛАД БАЗЫ · КОНТРОЛЬ ПОСТАВОК', 'WAREHOUSE GATE · CARGO RECEIPT')}</div>
          <h3>${svgIcon('box', 18)} <span>${L('Товарная накладная на разгрузку', 'Incoming Supply Waybill')}</span></h3>
        </div>
        <button class="icon-ctrl-btn" data-action="close-waybill" aria-label="${L('Закрыть', 'Close')}">${svgIcon('close', 16)}</button>
      </div>
      <div class="waybill-body">
        <div class="pnl-list">
          <div class="pnl-item"><span>${L('Наименование ресурса', 'Resource')}</span><b>${escapeHtml(L(resCfg.ru, resCfg.en))}</b></div>
          <div class="pnl-item"><span>${L('Объём партии', 'Delivered Quantity')}</span><b>+${formatDecimal(d.amount, 1)} ${L(resCfg.unitRu, resCfg.unitEn)}</b></div>
          <div class="pnl-item"><span>${L('Категория качества', 'Supplier Tier')}</span><span class="pill ${tierCfg.id === 'premium' ? 'good' : tierCfg.id === 'economy' ? 'warn' : 'comfort'}">${escapeHtml(L(tierCfg.ru, tierCfg.en))}</span></div>
          <div class="pnl-item"><span>${L('Эффект качества', 'Quality Effect')}</span><small>${escapeHtml(L(tierCfg.descRu, tierCfg.descEn))}</small></div>
        </div>
        <button class="btn emerald full" data-action="confirm-waybill" data-id="${d.id}">
          ${svgIcon('check', 16)} <span>${L('Подписать накладную и принять на склад', 'Sign Waybill & Unload to Stock')}</span>
        </button>
      </div>
    </div>
  `;
}

// --- РЕНДЕР БОРТОВОГО КОКПИТА ---

export function renderHudAll() {
  hudDirty = false;
  hudDirtyCooldownSec = 0;
  const state = getState();
  const season = getCurrentSeasonConfig(state.gameTime.seasonIndex);
  const period = getCurrentPeriodConfig(state.gameTime.minuteOfDay);
  const demandMult =
    getCombinedDemandMultiplier(state.gameTime) *
    getMarketingBonuses().demandMultiplier *
    getPricingDemandMultiplier();
  const revMult = getTotalRevenueMultiplier();
  const adRem = getAdBoostRemainingSec();
  const paused = state.runtime.pauseReasons.manual || state.runtime.pauseReasons.dayReport;
  const spd = state.runtime.simSpeed || 1;
  const discPct = Math.round((state.director?.discipline ?? 1.0) * 100);

  // 1. Верхняя капсула телеметрии
  const pod = document.getElementById('telemetry-pod');
  if (pod) {
    const multHtml =
      adRem > 0
        ? `<span class="meter-mult">×${revMult.toFixed(1)} · ${Math.ceil(adRem / 60)}m</span>`
        : revMult > 1.01
          ? `<span class="meter-mult">×${revMult.toFixed(2)}</span>`
          : '';
    const discHtml = discPct < 98
      ? `<span class="pill bad" title="${L('Снизилось от бездействия', 'Dropped due to AFK')}">${L('Дисц.', 'Disc.')} ${discPct}%</span>`
      : '';

    const cheatBadgeHtml = state.runtime?.infiniteMoney
      ? `<span class="dev-cheat-badge">DEV ∞</span>`
      : '';
    const curCity = getCurrentCityConfig();
    const curPark = getCurrentPark();

    setHtmlIfChanged(pod, 'pod', `
      <div class="checker-strip"></div>
      <div class="telemetry-inner">
        <div class="meter-block meter-money-btn" data-action="money-pill-click" title="${L('Баланс компании', 'Company Balance')}">
          ${svgIcon('wallet', 17)}
          <span class="meter-money">${state.runtime?.infiniteMoney ? '∞ ₽' : formatRubles(state.money)}</span>
          ${cheatBadgeHtml}
          ${multHtml}
          ${discHtml}
        </div>

        <div class="hud-park-chip">
          <button class="hud-park-btn" data-action="open-hub" data-hub="empire" data-sub="network" title="${escapeHtml(L(curCity.ru, curCity.en))}">
            <span>📍 ${escapeHtml(curPark?.name || L(curCity.defaultNameRu, curCity.defaultNameEn))}</span>
            <small>${Object.keys(state.parks || {}).length}/${CONFIG.CITIES.length}</small>
          </button>
          <button class="hud-park-edit" data-action="open-park-rename" data-city-id="${curCity.id}" title="${L('Переименовать парк', 'Rename Park')}">✎</button>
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
    `);
  }

  // 2. Правая лента рации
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

    const dispStatus = getActiveShiftStatus('dispatcher');
    const autoActive = isAutoDispatchActive();
    let autoModeHtml = '';
    if (!dispStatus.isHired) {
      const hubBuilt = getZoneLevel('dispatch_hub') >= 1;
      autoModeHtml = `<button class="btn ghost full radio-op-btn" data-action="inspect-building" data-zone="dispatch_hub">
        ${svgIcon('radar', 13)} <span>${L('Оператор не нанят (Смена)', 'No Operator on Shift')}</span>
      </button>${!hubBuilt ? `<div class="req-red-text">${L('Для найма оператора нужно построить IT-Диспетчерскую!', 'Build IT Dispatch Center to hire an Operator!')}</div>` : ''}`;
    } else if (dispStatus.isOnBreak) {
      autoModeHtml = `<button class="btn amber full radio-op-btn" data-action="open-hub" data-hub="orders">
        ${svgIcon('coffee', 13)} <span>${getBreakReasonLabel(dispStatus.breakKind)} (${Math.ceil(dispStatus.breakRemainingSec)}с) · ${L('Вручную', 'Manual')}</span>
      </button>`;
    } else {
      autoModeHtml = `<button class="btn ${autoActive ? 'emerald' : 'ghost'} full radio-op-btn" data-action="toggle-auto-dispatch">
        ${svgIcon('radar', 13)} <span>${autoActive ? L('Оператор: Авто ВКЛ', 'Operator: Auto ON') : L('Оператор: Пауза', 'Operator: Paused')}</span>
      </button>`;
    }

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
                  <span>${escapeHtml(ord.from)} → ${escapeHtml(ord.to)} · ${formatDecimal(ord.distanceKm, 1)} ${L('км', 'km')}</span>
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

    const awaitingTrucks = getAwaitingReceiveDeliveries();
    const waybillAlertHtml = awaitingTrucks.length > 0
      ? `
        <div class="feed-card contract-card ready" data-action="open-waybill" data-id="${awaitingTrucks[0].id}">
          <div class="contract-head">
            <span>${svgIcon('box', 14)} ${L('ПРИБЫЛ ГРУЗОВИК', 'CARGO ARRIVED')} (${awaitingTrucks.length})</span>
            <span class="pill warn">${L('ЖДЁТ', 'WAIT')}</span>
          </div>
          <div class="contract-foot">
            <span class="contract-prog">${L('Подпишите накладную у склада', 'Sign waybill to unload')}</span>
            <span class="contract-reward">${L('ПРИНЯТЬ', 'ACCEPT')}</span>
          </div>
        </div>
      `
      : '';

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
            <span class="contract-prog">${L('Пени +20%/дн. при просрочке', 'Late penalty +20%/day')}</span>
            <span class="contract-reward">${L('ОПЛАТИТЬ', 'PAY')}</span>
          </div>
        </div>
      `
      : '';

    const fuelPrice = getMarketResourceUnitCost('fuel');
    const fuelPct = Math.round((getMarketResourceMultiplier('fuel') - 1) * 100);
    const compPct = getCompetitorOffsetPercent();
    const mktEv = state.market?.activeEvent;
    const marketHtml = `
      <div class="feed-card market-card ${mktEv ? `ev-${mktEv.kind}` : ''}">
        <div class="contract-head" data-action="open-hub" data-hub="empire" data-sub="pricing">
          <span>${svgIcon('chart', 13)} ${L('РЫНОК И ЭКОНОМИКА', 'MARKET & ECONOMY')}</span>
          <span>${mktEv ? `${Math.ceil(mktEv.remainingHours)}${L('ч', 'h')}` : L('НОРМА', 'STABLE')}</span>
        </div>
        <div class="market-metrics-row">
          <button class="market-chip ${fuelPct > 15 ? 'surge' : fuelPct < -12 ? 'deal' : ''}" data-action="open-hub" data-hub="supply" data-sub="warehouse">
            ${L('АИ-95:', 'Fuel:')} <b>${fuelPrice}₽</b> (${fuelPct >= 0 ? `+${fuelPct}%` : `${fuelPct}%`})
          </button>
          <button class="market-chip ${compPct >= 15 ? 'surge' : compPct <= -10 ? 'deal' : ''}" data-action="open-hub" data-hub="empire" data-sub="pricing">
            ${L('Рынок:', 'Rivals:')} <b>${compPct >= 0 ? `+${compPct}%` : `${compPct}%`}</b>
          </button>
        </div>
        ${mktEv ? `<div class="market-ev-line">${escapeHtml(L(mktEv.ru, mktEv.en))}</div>` : ''}
      </div>
    `;

    setHtmlIfChanged(feed, 'feed', `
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
      ${waybillAlertHtml}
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
    `);
  }

  // Единый слот верхних уведомлений (максимум 1 баннер одновременно)
  renderTopNotifications();

  // 3. Плашка ручного поста / подмены при отлучке работника
  const alertPill = document.getElementById('bay-alert-pill');
  if (alertPill) {
    const waitingCar = state.cars.find(
      (c) =>
        !c.tirePenaltyBreakdown &&
        c.serviceTask?.arrivedAtBay &&
        (c.status === 'awaiting_manual' || ((c.status === 'in_service' || c.status === 'in_repair') && c.serviceTask.pausedWorkerAway))
    );
    let pillHtml = '';
    if (waitingCar) {
      const iconName = waitingCar.serviceTask.type === 'refuel' ? 'fuel' : waitingCar.serviceTask.type === 'wash' ? 'droplet' : waitingCar.serviceTask.type === 'tire_change' ? 'tire' : 'wrench';
      const actionLbl = getManualBayActionLabel(waitingCar);
      pillHtml = `
        <button class="bay-alert-btn" data-action="open-bay-minigame" data-car-id="${waitingCar.id}">
          ${svgIcon(iconName, 16)}
          <span>${escapeHtml(actionLbl)}: ${escapeHtml(getCarDisplayName(waitingCar))}</span>
        </button>
      `;
    }
    setHtmlIfChanged(alertPill, 'bayPill', pillHtml);
  }

  // 4. 7 круговых датчиков склада
  const gaugesEl = document.getElementById('instrument-gauges');
  if (gaugesEl) {
    const circumference = 75.4;
    const gaugesHtml = Object.values(CONFIG.WAREHOUSE.RESOURCES)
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
    setHtmlIfChanged(gaugesEl, 'gauges', gaugesHtml);
  }

  // 5. Нижний док хабов
  const dockEl = document.getElementById('cockpit-dock');
  if (dockEl) {
    const activeHub = state.runtime.activeModal;
    const pd = state.playerDriver;
    const hasBroken = state.cars.some((c) => c.isBroken);
    const finesCount = (state.fines || []).length;

    setHtmlIfChanged(dockEl, 'dock', `
      <button class="dock-hub-btn ${activeHub === 'garage' ? 'active' : ''}" data-action="open-hub" data-hub="garage">
        ${svgIcon('taxi', 20)}
        <span>${L('Парк и База', 'Park & Base')}</span>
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
    `);
  }
}

// --- ИНСПЕКТОР ЗДАНИЯ ПО КЛИКУ НА 3D-ЗДАНИЕ ---

function buildShiftWorkerCardHtml(roleId, shiftKey) {
  const cfg = CONFIG.STAFF_ROLES[roleId];
  const shiftCfg = CONFIG.STAFF_SHIFTS[shiftKey];
  const slot = getShiftWorker(roleId, shiftKey);
  const lvl = slot?.level || 0;
  const check = canUpgradeStaffShift(roleId, shiftKey);
  const isCurrent = getCurrentShiftKey() === shiftKey;
  const activeSt = getActiveShiftStatus(roleId);

  let statusPill = `<span class="pill warn">${L('Не нанят', 'Vacant')}</span>`;
  if (lvl >= 1) {
    if (!isCurrent) {
      statusPill = `<span class="pill comfort">${L('Смена вне графика', 'Off-Shift')}</span>`;
    } else if (activeSt.isOnBreak) {
      statusPill = `<span class="pill bad">${getBreakReasonLabel(activeSt.breakKind)} (${Math.ceil(activeSt.breakRemainingSec)}с)</span>`;
    } else {
      statusPill = `<span class="pill good">${L('На посту', 'Active')}</span>`;
    }
  }

  const speedText = cfg.serviceSecByLevel
    ? `${L('Время работы:', 'Service time:')} <b>${cfg.serviceSecByLevel[Math.max(1, lvl)]}с</b>${lvl < 5 && lvl >= 1 ? ` → ${cfg.serviceSecByLevel[lvl + 1]}с` : ''}`
    : cfg.autoSettleChanceByLevel
      ? `${L('Штрафов −60% · Авто-оплата:', 'Fines −60% · Auto-pay:')} <b>${Math.round((cfg.autoSettleChanceByLevel[Math.max(1, lvl)] || 0.45) * 100)}%</b> (−${Math.round((cfg.fineDiscountByLevel?.[Math.max(1, lvl)] || 0) * 100)}%)`
      : `${L('Интервал:', 'Dispatch:')} <b>${cfg.dispatchIntervalSec[Math.max(1, lvl)]}с</b> (+${Math.round((cfg.fareBonus[Math.max(1, lvl)] || 0) * 100)}%)`;

  const wage = getStaffShiftHourlyWage(roleId, shiftKey);
  const shiftWageTotal = wage * 12;

  return `
    <div class="game-card ${isCurrent && lvl > 0 ? 'accent' : ''}">
      <div class="card-top">
        <div>
          <div class="card-title-row">
            ${svgIcon(shiftKey === 'day' ? 'sun' : 'moon', 15)}
            <strong>${escapeHtml(L(shiftCfg.ru, shiftCfg.en))}</strong>
          </div>
          <div class="card-sub">${L('Уровень:', 'Skill:')} <b>${lvl}/5 ★</b> · ${speedText}</div>
          <div class="card-sub">${L('Зарплата:', 'Wage:')} <b>${formatRubles(wage)}/${L('ч', 'h')}</b> (~${formatRubles(shiftWageTotal)}/${L('смену', 'shift')})</div>
        </div>
        ${statusPill}
      </div>
      ${
        lvl >= 5
          ? `<span class="pill good">${svgIcon('check', 13)} ${L('Максимальный навык 5★', 'Max Skill 5★')}</span>`
          : `<button class="btn amber full" ${check.ok ? '' : 'disabled'} data-action="upgrade-staff-shift" data-role="${roleId}" data-shift="${shiftKey}">
              ${lvl === 0 ? L('Нанять на смену', 'Hire for Shift') : `${L('Повысить скилл до', 'Upgrade Skill to')} ${lvl + 1}★`} — ${formatRubles(check.cost || 0)}
            </button>`
      }
    </div>
  `;
}

function buildBuildingInspectorView() {
  const state = getState();
  const zoneId = state.runtime.selectedBuildingId;
  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  if (!cfg || !z) return buildGarageHubView();

  const lvl = z.level || 0;
  const check = canUpgradeZone(zoneId);
  const nextVisual = L(cfg.levelVisualRu?.[lvl + 1] || '', cfg.levelVisualEn?.[lvl + 1] || '');
  const curVisual = L(cfg.levelVisualRu?.[lvl] || '', cfg.levelVisualEn?.[lvl] || '');

  // 1. Показатели здания
  const metricsRows = [];
  if (cfg.baysByLevel) {
    metricsRows.push(`<div class="pnl-item"><span>${L('Вместимость / постов', 'Bays Capacity')}</span><b>${cfg.baysByLevel[lvl]}</b></div>`);
  }
  if (cfg.consumableMult && lvl > 0) {
    const savePct = Math.round((1 - getZoneConsumableMultiplier(zoneId)) * 100);
    metricsRows.push(`<div class="pnl-item"><span>${L('Экономия расходников', 'Supply Savings')}</span><b>${savePct > 0 ? `−${savePct}%` : '0%'}</b></div>`);
  }
  if (z.totalServed > 0) {
    metricsRows.push(`<div class="pnl-item"><span>${L('Всего обслужено', 'Total Served')}</span><b>${formatNumber(z.totalServed)}</b></div>`);
  }
  if (z.todayRevenue > 0) {
    metricsRows.push(`<div class="pnl-item"><span>${L('Выручка сегодня', 'Revenue Today')}</span><b style="color:#6ee7b7">+${formatRubles(z.todayRevenue)}</b></div>`);
  }
  if (zoneId === 'car_showroom') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Скидка на покупку авто', 'Car Purchase Discount')}</span><b>−${Math.round((cfg.discountByLevel[lvl] || 0) * 100)}%</b></div>`);
  } else if (zoneId === 'training_academy') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Снижение риска штрафов', 'Fine Risk Reduction')}</span><b>−${Math.round((cfg.fineReduction[lvl] || 0) * 100)}%</b></div>`);
  } else if (zoneId === 'park_hq') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Снижение пеней по штрафам', 'Penalty Reduction')}</span><b>−${Math.round((cfg.penaltyReduction[lvl] || 0) * 100)}%</b></div>`);
    metricsRows.push(`<div class="pnl-item"><span>${L('Скидка содержания авто', 'Fleet Upkeep Discount')}</span><b>−${Math.round((cfg.upkeepDiscount[lvl] || 0) * 100)}%</b></div>`);
  } else if (zoneId === 'med_station') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Бонус смены водителей', 'Driver Stamina Boost')}</span><b>+${Math.round((cfg.staminaBonus[lvl] || 0) * 100)}%</b></div>`);
    metricsRows.push(`<div class="pnl-item"><span>${L('Бонус к оценкам', 'Passenger Rating Bonus')}</span><b>+${(cfg.ratingBonus[lvl] || 0).toFixed(2)}★</b></div>`);
  } else if (zoneId === 'towing_depot') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Ускорение поставок', 'Delivery Speedup')}</span><b>−${Math.round((1 - (cfg.deliverySpeedMult[lvl] || 1)) * 100)}%</b></div>`);
  } else if (zoneId === 'logistics_depot') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Множитель склада', 'Storage Multiplier')}</span><b>×${cfg.capMult[lvl]}</b></div>`);
    metricsRows.push(`<div class="pnl-item"><span>${L('Солнечная СЭС днём', 'Daytime Solar')}</span><b>+${cfg.solarKwhPerHour[lvl]} кВт·ч/ч</b></div>`);
  } else if (zoneId === 'driver_cafe') {
    const food = Math.round(getResourceStock('provisions'));
    metricsRows.push(`<div class="pnl-item"><span>${L('Кофе и продукты на складе', 'Coffee & Food Stock')}</span><b>${food}</b></div>`);
    metricsRows.push(`<div class="pnl-item"><span>${L('Скорость отдыха', 'Rest Speed')}</span><b>×${cfg.restSpeed[lvl]}</b></div>`);
  } else if (zoneId === 'tractor_garage') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Защита подвески автопарка', 'Suspension Wear Reduction')}</span><b>−${Math.round((cfg.suspWearReduction?.[lvl] || 0) * 100)}%</b></div>`);
    metricsRows.push(`<div class="pnl-item"><span>${L('Подряды сельхозтехники', 'Agro Service Income')}</span><b style="color:#6ee7b7">+${formatRubles(cfg.passiveIncomePerHour?.[lvl] || 0)}/${L('ч', 'h')}</b></div>`);
  } else if (zoneId === 'farmers_bazaar') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Бодрость водителей смены', 'Driver Stamina Bonus')}</span><b>+${Math.round((cfg.staminaBonus?.[lvl] || 0) * 100)}%</b></div>`);
  } else if (zoneId === 'station_kiosk') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Приток заказов с вокзала', 'Station Order Demand')}</span><b>+${Math.round((cfg.demandBonus?.[lvl] || 0) * 100)}%</b></div>`);
    metricsRows.push(`<div class="pnl-item"><span>${L('Ожидание клиентов в эфире', 'Order Patience Bonus')}</span><b>+${cfg.ttlBonusSec?.[lvl] || 0}с</b></div>`);
  } else if (zoneId === 'business_lounge') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Надбавка к чеку Комфорт/Бизнес', 'Comfort/Business Fare Bonus')}</span><b>+${Math.round((cfg.comfortBizFareBonus?.[lvl] || 0) * 100)}%</b></div>`);
    metricsRows.push(`<div class="pnl-item"><span>${L('Чистота салонов в рейсах', 'Cabin Dirt Reduction')}</span><b>−${Math.round((cfg.cleanWearReduction?.[lvl] || 0) * 100)}%</b></div>`);
  } else if (zoneId === 'heli_vip_pad') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Шанс VIP-трансферов', 'VIP Transfer Chance')}</span><b>+${Math.round((cfg.vipBonus?.[lvl] || 0) * 100)}%</b></div>`);
    metricsRows.push(`<div class="pnl-item"><span>${L('Чартерные сборы площадки', 'Helipad Charter Fees')}</span><b style="color:#6ee7b7">+${formatRubles(cfg.passiveIncomePerHour?.[lvl] || 0)}/${L('ч', 'h')}</b></div>`);
  } else if (zoneId === 'inflatable_fuel') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Заезд машин с трассы на АЗС', 'Highway Fuel Plaza Traffic')}</span><b style="color:#6ee7b7">+${Math.round((cfg.trafficBonus?.[lvl] || 0) * 100)}%</b></div>`);
  } else if (zoneId === 'inflatable_shop') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Покупатели придорожных магазинов', 'Roadside Shop Customers')}</span><b style="color:#6ee7b7">+${Math.round((cfg.trafficBonus?.[lvl] || 0) * 100)}%</b></div>`);
  } else if (zoneId === 'inflatable_cafe') {
    metricsRows.push(`<div class="pnl-item"><span>${L('Поток гостей кафе и заказов такси', 'Cafe Guests & Ride Demand')}</span><b style="color:#6ee7b7">+${Math.round((cfg.cafeBonus?.[lvl] || 0) * 100)}%</b></div>`);
    metricsRows.push(`<div class="pnl-item"><span>${L('Прирост заказов парка', 'Park Orders Demand')}</span><b>+${Math.round((cfg.demandBonus?.[lvl] || 0) * 100)}%</b></div>`);
  }

  let unbuiltAlertHtml = '';
  if (lvl === 0 && cfg.placement !== 'core') {
    const redMsg = zoneId === 'dispatch_hub'
      ? L('ДЛЯ НАЙМА ОПЕРАТОРА НУЖНО ПОСТРОИТЬ IT-ДИСПЕТЧЕРСКУЮ! Выкупите участок земли в разделе «Парк → Земля и Здания» и постройте IT-Диспетчерскую на свободном слоте.', 'BUILD IT DISPATCH CENTER FIRST TO HIRE AN OPERATOR! Buy a land sector in Park → Land & Buildings and place IT Dispatch Center on a slot.')
      : L(`Здание «${cfg.ru}» ещё не построено. Выкупите участок земли и постройте его на свободном слоте.`, `"${cfg.en}" is not built yet. Buy a land plot and build it on an open slot.`);
    unbuiltAlertHtml = `
      <div class="req-red-alert">
        <div>${escapeHtml(redMsg)}</div>
        <button class="btn amber full" style="margin-top:8px;" data-action="open-hub" data-hub="garage" data-sub="zones">
          ${svgIcon('land', 14)} <span>${L('Перейти к земле и слотам', 'Open Land & Slots')}</span>
        </button>
      </div>
    `;
  }

  // 2. Сотрудники этого здания (Дневная и Ночная смена)
  const staffHtml = cfg.staffRole
    ? `
      <strong>${svgIcon('users', 14)} ${L('Персонал здания (2 смены по 12 часов)', 'Building Staff (Day / Night Shifts)')}</strong>
      <div class="cards-stack">
        ${buildShiftWorkerCardHtml(cfg.staffRole, 'day')}
        ${buildShiftWorkerCardHtml(cfg.staffRole, 'night')}
      </div>
    `
    : '';

  // 3. Специальные действия здания
  let specialHtml = '';
  if (zoneId === 'fuel_station' || zoneId === 'car_wash' || zoneId === 'workshop' || zoneId === 'tire_center') {
    const waitingCar = state.cars.find(
      (c) =>
        !c.tirePenaltyBreakdown &&
        c.serviceTask?.zoneId === zoneId &&
        c.serviceTask?.arrivedAtBay &&
        (c.status === 'awaiting_manual' || c.serviceTask.pausedWorkerAway)
    );
    if (waitingCar) {
      const actionLbl = getManualBayActionLabel(waitingCar);
      specialHtml += `
        <button class="btn amber full" data-action="open-bay-minigame" data-car-id="${waitingCar.id}">
          ${svgIcon('wrench', 15)} <span>${escapeHtml(actionLbl)} (${escapeHtml(getCarDisplayName(waitingCar))})</span>
        </button>
      `;
    }
  }
  if (zoneId === 'workshop' || zoneId === 'tire_center') {
    const on = Boolean(state.plotOps?.seasonalTireOrder);
    specialHtml += `
      <div class="game-card">
        <div class="card-top">
          <div>
            <strong>${L('Сезонный приказ переобувки', 'Seasonal Tire Swap Order')}</strong>
            <div class="card-sub">${L('Автоматически переобувает машины, если на складе есть шины.', 'Auto-swaps seasonal tires when tires are in warehouse stock.')}</div>
          </div>
          <span class="pill ${on ? 'good' : 'warn'}">${on ? 'ВКЛ' : 'ВЫКЛ'}</span>
        </div>
        <button class="btn ${on ? 'emerald' : 'amber'} full" data-action="toggle-tire-order">
          ${on ? L('Отключить авто-приказ', 'Disable Auto-Swap Order') : L('Включить авто-приказ переобувки', 'Enable Seasonal Swap Order')}
        </button>
      </div>
    `;
  }
  if (zoneId === 'roadside_fuel' || zoneId === 'roadside_market' || zoneId === 'farmers_bazaar') {
    const resPct = state.plotOps?.roadsideReservePct ?? 30;
    specialHtml += `
      <div class="game-card">
        <div class="card-top">
          <strong>${L('Защитный резерв склада для парка', 'Fleet Reserve Threshold')}</strong>
          <span id="lbl-reserve-pct" class="pill warn">${resPct}%</span>
        </div>
        <div class="card-sub">${L('Внешние клиенты с шоссе не забирают ресурс ниже этого остатка.', 'Highway clients stop buying if warehouse stock drops below this limit.')}</div>
        <input type="range" class="ui-range" style="--pct:${(resPct / 80) * 100}%" min="0" max="80" step="5" value="${resPct}" data-action="roadside-reserve">
      </div>
    `;
  }
  if (zoneId === 'promo_plaza') {
    const focus = state.plotOps?.promoFocus || 'balanced';
    const modeBtns = CONFIG.PLOT_OPS.PROMO_MODES.map((m) => `
      <button class="btn ${focus === m.id ? 'amber' : 'ghost'}" data-action="set-promo-focus" data-mode="${m.id}">${escapeHtml(L(m.ru, m.en))}</button>
    `).join('');
    specialHtml += `<div class="game-card"><div class="card-sub">${L('Акцент рекламы:', 'Promo Target:')}</div><div class="btn-row">${modeBtns}</div></div>`;
  }
  if (zoneId === 'dispatch_hub') {
    const activeT = state.plotOps?.activeTender;
    if (activeT) {
      const tPct = Math.round((activeT.progress / Math.max(1, activeT.targetCount)) * 100);
      specialHtml += `
        <div class="game-card accent">
          <div class="card-sub"><b>${escapeHtml(L(activeT.ru, activeT.en))}</b> · +${formatRubles(activeT.reward)}</div>
          ${barHtml(tPct, 'good', `${activeT.progress}/${activeT.targetCount}`, `${Math.ceil(activeT.remainingHours)}ч`)}
        </div>
      `;
    } else {
      const offers = ensureTenderOffersPopulated();
      specialHtml += `<div class="cards-stack">${offers.map((tnd) => `
        <button class="btn ghost full" data-action="accept-tender" data-id="${tnd.id}">
          <span>${escapeHtml(L(tnd.ru, tnd.en))}</span> <b>+${formatRubles(tnd.reward)}</b>
        </button>
      `).join('')}</div>`;
    }
  }
  if (zoneId === 'logistics_depot') {
    specialHtml += `
      <div class="btn-row">
        <button class="btn ghost" style="flex:1" data-action="sell-depot-surplus" data-res="fuel">${L('Продать 50% АИ-95', 'Sell 50% Fuel')}</button>
        <button class="btn ghost" style="flex:1" data-action="sell-depot-surplus" data-res="energy">${L('Продать 50% EV', 'Sell 50% EV')}</button>
      </div>
    `;
  }
  if (zoneId === 'training_academy') {
    const trainCost = getAcademyBonuses().trainCost;
    const drvCards = state.drivers.length
      ? state.drivers.map((d) => `
          <div class="pnl-item">
            <span>${escapeHtml(d.name)} (${d.skill}★ · ${Number(d.rating).toFixed(2)})</span>
            <button class="btn amber" data-action="train-driver" data-driver-id="${d.id}">${L('Обучить', 'Train')} (${formatRubles(trainCost)})</button>
          </div>
        `).join('')
      : `<div class="card-sub">${L('Наймите водителей для обучения в Автошколе.', 'Hire drivers first to train them.')}</div>`;
    specialHtml += `<div class="game-card"><strong>${L('Курсы повышения мастерства', 'Driver Training Courses')}</strong><div class="pnl-list">${drvCards}</div></div>`;
  }

  // 4. Улучшение и архитектура здания
  let upgradeHtml = '';
  if (z.isConstructing) {
    const pct = Math.round((1 - z.buildRemainingSec / Math.max(1, z.buildTotalSec)) * 100);
    upgradeHtml = `
      ${barHtml(pct, 'warn', L('Строительство и расширение...', 'Building expansion...'), `${Math.ceil(z.buildRemainingSec)}s`)}
      <button class="btn amber full" data-action="ad-speedup-build">${svgIcon('video', 14)} <span>${L('Ускорить стройку (Видео)', 'Finish Now (Video)')}</span></button>
    `;
  } else if (lvl === 0 && cfg.placement !== 'core') {
    upgradeHtml = '';
  } else if (lvl >= cfg.maxLevel) {
    upgradeHtml = `<span class="pill good">${svgIcon('check', 14)} ${L('Максимальный архитектурный уровень', 'Max Architectural Level')}</span>`;
  } else {
    upgradeHtml = `
      <div class="game-card accent">
        <strong>${L('Следующее расширение:', 'Next Expansion:')} ${L('Уровень', 'Level')} ${lvl + 1}</strong>
        <div class="card-sub">${escapeHtml(nextVisual)}</div>
        <button class="btn amber full" ${check.ok ? '' : 'disabled'} data-action="upgrade-zone" data-zone="${zoneId}">
          ${L('Модернизировать здание', 'Upgrade Building')} — ${formatRubles(check.cost || 0)}
        </button>
      </div>
    `;
  }

  const brokenHtml = z.isBroken
    ? `<button class="btn danger full" data-action="repair-station" data-zone-id="${zoneId}">${svgIcon('wrench', 15)} <span>${L('Авария станции — починить!', 'Station Broken — Repair!')}</span></button>`
    : '';

  const demCheck = canDemolishZone(zoneId);
  let demolishHtml = '';
  if (demCheck.ok) {
    const demLabel = demCheck.isFullDemolish
      ? L(`Снести здание (возврат +${formatRubles(demCheck.refund)})`, `Demolish Building (+${formatRubles(demCheck.refund)})`)
      : z.isConstructing
        ? L(`Отменить стройку (возврат +${formatRubles(demCheck.refund)})`, `Cancel Build (+${formatRubles(demCheck.refund)})`)
        : L(`Демонтировать уровень (возврат +${formatRubles(demCheck.refund)})`, `Downgrade Level (+${formatRubles(demCheck.refund)})`);
    demolishHtml = `
      <div class="game-card demolish-card">
        <div class="card-sub">${L('Освобождение площадки или откат расширения с возвратом 50% вложений:', 'Free up the build slot or roll back an upgrade with a 50% refund:')}</div>
        <button class="btn danger full" data-action="demolish-zone" data-zone="${zoneId}">
          ${svgIcon('trash', 14)} <span>${demLabel}</span>
        </button>
      </div>
    `;
  } else if (cfg.placement !== 'core' && demCheck.reason) {
    demolishHtml = `<div class="card-sub">${escapeHtml(demCheck.reason)}</div>`;
  }

  return {
    icon: 'building',
    title: `${L(cfg.ru, cfg.en)} (${L('Ур.', 'Lvl')} ${lvl}/${cfg.maxLevel})`,
    tabsHtml: '',
    bodyHtml: `
      ${unbuiltAlertHtml}
      <div class="game-card">
        <div class="card-sub">${escapeHtml(L(cfg.descRu, cfg.descEn))}</div>
        ${curVisual ? `<div class="card-sub" style="margin-top:4px;color:#fcd34d;"><b>${L('Архитектура:', 'Architecture:')}</b> ${escapeHtml(curVisual)}</div>` : ''}
        <div class="pnl-list" style="margin-top:8px;">${metricsRows.join('')}</div>
      </div>
      ${brokenHtml}
      ${specialHtml}
      ${staffHtml}
      ${upgradeHtml}
      ${demolishHtml}
    `
  };
}

function buildSlotBuilderView() {
  const slotId = getState().runtime.selectedSlotId;
  const slotCfg = getSlotConfig(slotId);
  if (!slotCfg) return buildGarageHubView();

  const avail = getAvailableBuildingsForSlot(slotId);
  const cards = avail.length
    ? avail.map((zCfg) => {
        const check = canBuildInSlot(slotId, zCfg.id);
        return `
          <div class="game-card accent">
            <div class="card-top">
              <div>
                <div class="card-title-row">${zoneSvg(zCfg.id, 17)} <span>${escapeHtml(L(zCfg.ru, zCfg.en))}</span></div>
                <div class="card-sub">${escapeHtml(L(zCfg.descRu, zCfg.descEn))}</div>
                <div class="card-sub" style="color:#fcd34d;">${escapeHtml(L(zCfg.levelVisualRu?.[1] || '', zCfg.levelVisualEn?.[1] || ''))}</div>
              </div>
              <span class="price-tag">${formatRubles(check.cost ?? zCfg.costs[0])}</span>
            </div>
            <button class="btn amber full" ${check.ok ? '' : 'disabled'} data-action="build-in-slot" data-slot="${slotId}" data-zone="${zCfg.id}">
              ${check.ok ? `${L('Построить здесь', 'Build Here')} — ${formatRubles(check.cost)}` : escapeHtml(check.reason)}
            </button>
          </div>
        `;
      }).join('')
    : `<div class="game-card"><div class="card-sub">${L('Все здания этого типа уже построены на вашей территории.', 'All buildings of this category are already built.')}</div></div>`;

  return {
    icon: 'land',
    title: `${L('Застройка слота:', 'Build on Slot:')} ${L(slotCfg.ru, slotCfg.en)}`,
    tabsHtml: '',
    bodyHtml: `
      <div class="card-sub">${slotCfg.slotType === 'across_road' ? L('Крупный выделенный участок на противоположной стороне шоссе с заездами для транзитного потока.', 'Dedicated large plaza across the highway with slip lanes for passing traffic.') : slotCfg.slotType === 'inflatable' ? L('Обочина вдоль трассы для ярких надувных фигур-зазывал, привлекающих проезжие машины в магазины, кафе и на АЗС.', 'Roadside shoulder spot for animated inflatable air-dancers that lure passing traffic to shops, cafe & fuel plaza.') : slotCfg.slotType === 'roadside' ? L('Придорожная полоса с парковкой у шоссе и потоком покупателей.', 'Highway frontage slot with customer parking bays.') : L('Внутренний сектор единого комплекса таксопарка.', 'Internal courtyard slot within your fenced taxi complex.')}</div>
      <div class="cards-stack">${cards}</div>
    `
  };
}

function buildLandBuyView() {
  const sectorId = getState().runtime.selectedSectorId;
  const cfg = CONFIG.LAND_SECTORS[sectorId];
  if (!cfg) return buildGarageHubView();
  const check = canBuyLandSector(sectorId);

  const secCost = check.cost ?? Math.round((cfg.cost * getCityPriceScale()) / 500) * 500;
  return {
    icon: 'land',
    title: L(cfg.ru, cfg.en),
    tabsHtml: '',
    bodyHtml: `
      <div class="game-card accent">
        <div class="card-top">
          <strong>${L('Расширение территории таксопарка', 'Expand Taxi Base Territory')}</strong>
          <span class="price-tag">${formatRubles(secCost)}</span>
        </div>
        <div class="card-sub">${escapeHtml(L(cfg.descRu, cfg.descEn))}</div>
        <div class="pnl-list" style="margin-top:8px;">
          <div class="pnl-item"><span>${L('Тип территории', 'Zone Type')}</span><b>${cfg.slotType === 'roadside' ? L('Придорожная (у шоссе)', 'Highway Frontage') : L('Дворовая (база)', 'Base Courtyard')}</b></div>
          <div class="pnl-item"><span>${L('Слотов под здания', 'Build Slots')}</span><b>+${cfg.slotIds.length}</b></div>
        </div>
        <button class="btn amber full" style="margin-top:10px;" ${check.ok ? '' : 'disabled'} data-action="buy-land-sector" data-sector="${sectorId}">
          ${check.ok ? `${L('Выкупить участок земли', 'Purchase Land Sector')} — ${formatRubles(secCost)}` : escapeHtml(check.reason)}
        </button>
      </div>
    `
  };
}

// --- 5 ГЛАВНЫХ ХАБОВ КОНСОЛИ ---

function buildGarageHubView() {
  const state = getState();
  const sub = state.runtime.modalSubTab.garage || 'fleet';

  const tabsHtml = `
    <div class="console-tabs">
      <button class="subtab-btn ${sub === 'fleet' ? 'active' : ''}" data-action="hub-subtab" data-hub="garage" data-sub="fleet">
        ${svgIcon('taxi', 14)} <span>${L('Гараж', 'Fleet')} (${state.cars.length}/${getParkingCapacity()})</span>
      </button>
      <button class="subtab-btn ${sub === 'zones' ? 'active' : ''}" data-action="hub-subtab" data-hub="garage" data-sub="zones">
        ${svgIcon('land', 14)} <span>${L('Земля и Здания', 'Land & Buildings')}</span>
      </button>
      <button class="subtab-btn ${sub === 'market' ? 'active' : ''}" data-action="hub-subtab" data-hub="garage" data-sub="market">
        ${svgIcon('tag', 14)} <span>${L('Автосалон', 'Dealership')}</span>
      </button>
    </div>
  `;

  if (sub === 'fleet') {
    const reqTire = getRequiredTireTypeForSeason(state.gameTime.seasonIndex);
    const cards = state.cars
      .map((car) => {
        const cls = getCarClassConfig(car.class);
        const drv = getDriverAssignedToCar(car.id, true);
        const ev = isElectricCar(car);
        const sell = canSellCar(car.id);
        const tireChoice = selectedTireByCar[car.id] || car.tires.type;
        const wrongTire = car.tires?.type !== reqTire;

        let statusHtml = `<span class="pill good">${L('На базе', 'Ready')}</span>`;
        if (car.tirePenaltyBreakdown) {
          const rem = Math.max(0, Math.ceil(car.hardLockRealSec || 0));
          statusHtml = `<span class="pill bad">${L('Штраф шины', 'Tire Lock')} ${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, '0')}</span>`;
        } else if (car.isBroken) statusHtml = `<span class="pill bad">${L('Поломка', 'Broken')}</span>`;
        else if (car.status === 'on_trip') statusHtml = `<span class="pill comfort">${L('В рейсе', 'On Trip')}</span>`;
        else if (car.status === 'idle' && car.inCity) statusHtml = `<span class="pill good">${L('В городе', 'In City')}</span>`;
        else if ((car.status === 'awaiting_manual' || car.status === 'in_service' || car.status === 'in_repair') && !car.serviceTask?.arrivedAtBay) {
          statusHtml = `<span class="pill warn">${L('Едет на пост', 'Driving to bay')}</span>`;
        } else if (car.status === 'awaiting_manual' || car.serviceTask?.pausedWorkerAway) {
          statusHtml = `<button class="btn amber" data-action="open-bay-minigame" data-car-id="${car.id}">${escapeHtml(getManualBayActionLabel(car, { short: true }))}</button>`;
        } else if (car.status === 'in_service' || car.status === 'in_repair') {
          statusHtml = `<span class="pill warn">${Math.ceil(car.serviceTask?.remainingSec || 0)}s</span>`;
        }

        return `
          <div class="game-card ${car.isBroken || wrongTire ? 'broken' : ''}">
            <div class="card-top">
              <div>
                <div class="card-title-row">
                  <span class="pill ${car.class}">${L(cls.ru, cls.en)}</span>
                  <span>${escapeHtml(getCarDisplayName(car))}</span>
                </div>
                <div class="card-sub">${L('Кузов:', 'Body:')} <b>${escapeHtml(L(CONFIG.CARS.CATALOG.find((m) => m.key === car.modelKey)?.bodyRu || 'Седан', CONFIG.CARS.CATALOG.find((m) => m.key === car.modelKey)?.bodyEn || 'Sedan'))}</b> · ${L('Экипаж:', 'Crew:')} <b>${drv ? escapeHtml(drv.name) : L('Свободна', 'Unassigned')}</b> · ${formatNumber(car.mileage)} ${L('км', 'km')}</div>
                <div class="card-sub">${L('Шины:', 'Tires:')} <b style="color:${wrongTire ? '#fca5a5' : '#6ee7b7'}">${getTireName(car.tires.type)}</b> (${Math.round(car.tires.condition)}%)</div>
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
              <button class="btn amber" data-action="drive-this-car" data-car-id="${car.id}">${svgIcon('beacon', 14)} <span>${L('За руль', 'Drive')}</span></button>
            </div>
            <div class="btn-row">
              <select class="ui-select" style="flex:1" data-action="pick-tire" data-car-id="${car.id}" aria-label="${L('Тип шин', 'Tire Type')}">
                <option value="summer" ${tireChoice === 'summer' ? 'selected' : ''}>${getTireName('summer')}</option>
                <option value="winter" ${tireChoice === 'winter' ? 'selected' : ''}>${getTireName('winter')}</option>
              </select>
              <button class="btn ${wrongTire ? 'amber' : 'ghost'}" data-action="send-car-bay" data-car-id="${car.id}" data-service="tire_change">${svgIcon('tire', 14)} <span>${L('Переобуть', 'Swap Tires')}</span></button>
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
      ? `<button class="btn ad-hero-cta full" data-action="ad-speedup-build">${svgIcon('video', 15)} <span>${L('Завершить стройку мгновенно (Видео)', 'Skip Construction Instantly (Video)')}</span></button>`
      : '';

    const fenceLvl = getParkFenceLevel(state);
    const fenceNamesRu = ['', 'Деревянный штакетник', 'Профнастил на столбах', 'Кованая стальная секция', 'Капитальный кирпично-стальной забор', 'Охраняемый LED-периметр комплекса'];
    const fenceNamesEn = ['', 'Wooden Picket Fence', 'Corrugated Metal Fence', 'Wrought Iron Perimeter', 'Brick & Steel Compound Wall', 'Guarded LED Security Perimeter'];
    const curCity = getCurrentCityConfig();
    const uniqCfg = curCity.uniqueZoneId ? CONFIG.ZONES[curCity.uniqueZoneId] : null;
    const uniqBuilt = uniqCfg && (state.zones[uniqCfg.id]?.level || 0) >= 1;

    const compoundCardHtml = `
      <div class="game-card accent">
        <div class="card-top">
          <div>
            <strong>${L('Единый комплекс и периметр базы', 'Unified Complex & Perimeter Fence')}</strong>
            <div class="card-sub">${escapeHtml(L(fenceNamesRu[fenceLvl], fenceNamesEn[fenceLvl]))} · ${L('Улучшается автоматически по мере застройки парка.', 'Upgrades automatically as your park expands.')}</div>
            ${uniqCfg ? `<div class="card-sub" style="color:#fcd34d;margin-top:3px;">★ ${L('Уникальная постройка города:', 'City-exclusive building:')} <b>${escapeHtml(L(uniqCfg.ru, uniqCfg.en))}</b> (${uniqBuilt ? L('построено', 'built') : L('доступно на слотах', 'buildable')})</div>` : ''}
          </div>
          <span class="pill good">${L('Забор Ур.', 'Fence Lvl')} ${fenceLvl}/5</span>
        </div>
      </div>
    `;

    const acrossSlotUsed = Boolean(state.buildSlots?.slot_across_fuel?.buildingId);
    const rfCfg = CONFIG.ZONES.roadside_fuel;
    const acrossFuelCardHtml = !acrossSlotUsed && rfCfg
      ? `
        <div class="game-card accent">
          <div class="card-top">
            <div>
              <div class="card-title-row">${zoneSvg('roadside_fuel', 17)} <span>${escapeHtml(L(rfCfg.ru, rfCfg.en))}</span></div>
              <div class="card-sub">${L('Выделенная площадка на противоположной стороне дороги: заезжают машины с трассы и приносят пассивную выручку.', 'Large dedicated plot across the highway — passing cars pull into the pumps and pay for fuel & EV.')}</div>
            </div>
            <span class="pill good">${L('Через дорогу', 'Across Road')}</span>
          </div>
          <button class="btn amber full" data-action="open-slot-build" data-slot="slot_across_fuel">
            ${svgIcon('fuel', 14)} <span>${L('Построить большую АЗС через дорогу', 'Build Highway Fuel Plaza Across Road')}</span>
          </button>
        </div>
      `
      : '';

    const sectorsHtml = Object.values(CONFIG.LAND_SECTORS).map((sec) => {
      const owned = Boolean(state.landSectors?.[sec.id]);
      const check = canBuyLandSector(sec.id);
      const secCost = check.cost ?? Math.round((sec.cost * getCityPriceScale()) / 500) * 500;
      const freeSlotId = sec.slotIds.find((sid) => !state.buildSlots?.[sid]?.buildingId);
      return `
        <div class="game-card ${owned ? 'accent' : ''}">
          <div class="card-top">
            <div>
              <div class="card-title-row">${svgIcon('land', 16)} <span>${escapeHtml(L(sec.ru, sec.en))}</span></div>
              <div class="card-sub">${escapeHtml(L(sec.descRu, sec.descEn))}</div>
            </div>
            <span class="pill ${owned ? 'good' : 'warn'}">${owned ? L('Куплено', 'Owned') : formatRubles(secCost)}</span>
          </div>
          ${
            owned
              ? (freeSlotId
                  ? `<button class="btn amber full" data-action="open-slot-build" data-slot="${freeSlotId}">${L('Построить на свободном слоте', 'Build on Open Slot')}</button>`
                  : `<span class="pill good">${L('Все слоты сектора застроены', 'All sector slots built')}</span>`)
              : `<button class="btn amber full" ${check.ok ? '' : 'disabled'} data-action="buy-land-sector" data-sector="${sec.id}">${L('Выкупить территорию', 'Buy Land')} — ${formatRubles(secCost)}</button>`
          }
        </div>
      `;
    }).join('');

    const builtHtml = Object.values(CONFIG.ZONES)
      .filter((cfg) => (state.zones[cfg.id]?.level || 0) >= 1 || state.zones[cfg.id]?.isConstructing)
      .map((cfg) => {
        const z = state.zones[cfg.id];
        const dem = canDemolishZone(cfg.id);
        return `
          <div class="game-card ${z.isBroken ? 'broken' : 'accent'}">
            <div class="card-top">
              <div>
                <div class="card-title-row">${zoneSvg(cfg.id, 17)} <span>${escapeHtml(L(cfg.ru, cfg.en))}</span></div>
                <div class="card-sub">${escapeHtml(L(cfg.levelVisualRu?.[z.level] || cfg.descRu, cfg.levelVisualEn?.[z.level] || cfg.descEn))}</div>
              </div>
              <span class="pill good">${z.level}/${cfg.maxLevel}</span>
            </div>
            <div class="btn-row">
              <button class="btn ghost" style="flex:1" data-action="inspect-building" data-zone="${cfg.id}">
                ${svgIcon('settings', 14)} <span>${L('Управление зданием', 'Manage Building')}</span>
              </button>
              ${
                dem.ok && cfg.placement !== 'core'
                  ? `<button class="btn danger" data-action="demolish-zone" data-zone="${cfg.id}" title="${L('Снести здание (+50% возврат)', 'Demolish (+50% refund)')}">${svgIcon('trash', 14)} <span>${L('Снести', 'Demolish')}</span></button>`
                  : ''
              }
            </div>
          </div>
        `;
      }).join('');

    const infl = getInflatableBonuses();
    const inflSlotIds = ['slot_infl_west', 'slot_infl_east', 'slot_infl_across'];
    const inflRowsHtml = inflSlotIds.map((sid) => {
      const sCfg = getSlotConfig(sid);
      const bId = state.buildSlots?.[sid]?.buildingId;
      const bZone = bId ? state.zones[bId] : null;
      const bCfg = bId ? CONFIG.ZONES[bId] : null;
      return `
        <div class="pnl-item">
          <span>${escapeHtml(L(sCfg?.ru || sid, sCfg?.en || sid))}${bCfg ? ` — <b>${escapeHtml(L(bCfg.ru, bCfg.en))} (${L('Ур.', 'Lvl')} ${bZone?.level || 1})</b>` : ''}</span>
          ${
            bCfg
              ? `<button class="btn ghost" data-action="inspect-building" data-zone="${bId}">${L('Открыть', 'Open')}</button>`
              : `<button class="btn amber" data-action="open-slot-build" data-slot="${sid}">${L('Установить', 'Install')}</button>`
          }
        </div>
      `;
    }).join('');
    const inflBonusSummary = [];
    if (infl.fuelTrafficBonus > 0) inflBonusSummary.push(`${L('АЗС:', 'Fuel:')} +${Math.round(infl.fuelTrafficBonus * 100)}%`);
    if (infl.shopTrafficBonus > 0) inflBonusSummary.push(`${L('Магазины:', 'Shops:')} +${Math.round(infl.shopTrafficBonus * 100)}%`);
    if (infl.cafeBonus > 0) inflBonusSummary.push(`${L('Кафе:', 'Cafe:')} +${Math.round(infl.cafeBonus * 100)}%`);
    if (infl.demandBonus > 0) inflBonusSummary.push(`${L('Спрос:', 'Demand:')} +${Math.round(infl.demandBonus * 100)}%`);

    const inflatablesCardHtml = `
      <div class="game-card accent">
        <div class="card-top">
          <div>
            <div class="card-title-row">${zoneSvg('inflatable_shop', 17)} <span>${L('Надувные зазывалы вдоль дороги', 'Roadside Inflatable Air-Dancers')}</span></div>
            <div class="card-sub">${L('Привлекают машины с трассы в придорожные магазины, кафе, на АЗС и повышают поток заказов.', 'Lure passing traffic to highway shops, cafe & fuel plaza while boosting park demand.')}${inflBonusSummary.length ? ` <b>(${inflBonusSummary.join(' · ')})</b>` : ''}</div>
          </div>
        </div>
        <div class="pnl-list" style="margin-top:6px;">${inflRowsHtml}</div>
      </div>
    `;

    return {
      icon: 'land',
      title: L('Земля и Постройки базы', 'Territory & Buildings'),
      tabsHtml,
      bodyHtml: `
        ${speedup}
        ${compoundCardHtml}
        ${acrossFuelCardHtml}
        ${inflatablesCardHtml}
        <strong>${L('Построенные здания (нажмите или кликните в 3D)', 'Active Buildings (or click in 3D)')}</strong>
        <div class="cards-stack">${builtHtml}</div>
        <strong>${L('Участки земли для покупки и застройки', 'Land Expansion Sectors')}</strong>
        <div class="cards-stack">${sectorsHtml}</div>
      `
    };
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
    const effPrice = getEffectiveNewCarPrice(item.price);
    const upkeepScaled = Math.round(cls.dailyUpkeep * getCityPriceScale());
    return `
      <div class="game-card accent">
        <div class="card-top">
          <div>
            <div class="card-title-row"><span class="pill ${item.carClass}">${L(cls.ru, cls.en)}</span> <span>${escapeHtml(L(item.ru, item.en))}</span></div>
            <div class="card-sub">${escapeHtml(L(item.bodyRu, item.bodyEn))} · ${L('Содержание', 'Upkeep')} ${formatRubles(upkeepScaled)}/${L('дн', 'd')}</div>
          </div>
          <span class="price-tag">${formatRubles(effPrice)}</span>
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
    const activeTier = state.plotOps?.selectedSupplierTier || 'standard';
    const tierBtns = Object.values(CONFIG.WAREHOUSE.SUPPLIER_TIERS)
      .map((t) => `<button class="btn ${activeTier === t.id ? 'amber' : 'ghost'}" style="flex:1" data-action="set-supplier-tier" data-tier="${t.id}">${escapeHtml(L(t.ru, t.en))}</button>`)
      .join('');
    const tierInfo = getSupplierTierConfig(activeTier);

    let qIdx = 0;
    const transit = state.warehouse.deliveries
      .map((d) => {
        if (d.status === 'awaiting_receive') {
          return `<button class="btn amber" data-action="open-waybill" data-id="${d.id}">${svgIcon('box', 13)} <span>${L('Принять накладную', 'Sign Waybill')} (+${formatDecimal(d.amount, 1)})</span></button>`;
        }
        if (d.status === 'queued') {
          qIdx += 1;
          return `<span class="pill comfort">${svgIcon('supply', 12)} ${L(`Очередь #${qIdx}`, `Queue #${qIdx}`)} (+${formatDecimal(d.amount, 1)})</span>`;
        }
        return `<span class="pill warn">${svgIcon('supply', 12)} ${L('В пути:', 'En route:')} +${formatDecimal(d.amount, 1)} (${Math.ceil(d.remainingSec)}с)</span>`;
      })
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
        const marketPct = Math.round((getMarketResourceMultiplier(res.id) - 1) * 100);
        const marketCls = marketPct > 12 ? 'surge' : marketPct < -12 ? 'deal' : '';
        const marketBadge = marketPct !== 0
          ? `<span class="market-price-pill ${marketCls}">${marketPct > 0 ? `+${marketPct}%` : `${marketPct}%`}</span>`
          : '';

        const btns = CONFIG.WAREHOUSE.BATCHES.map((b) => {
          const prev = previewSupplyOrder(res.id, b.id, activeTier);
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
          <div class="game-card ${pct <= 15 ? 'broken' : ''}">
            <div class="card-top">
              <div class="card-title-row">${resourceSvg(res.id, 16)} <span>${escapeHtml(L(res.ru, res.en))}</span> ${marketBadge}</div>
              <span><b>${formatNumber(cur)} / ${formatNumber(cap)}</b> ${L(res.unitRu, res.unitEn)}</span>
            </div>
            ${barHtml(pct, pct >= 25 ? 'good' : 'bad', `${L('Рынок:', 'Market:')} ${marketUnit} ₽`, `${L('Уровень:', 'Storage:')} ${sLvl}/${maxLvl}`)}
            <div class="btn-row">${btns}</div>
            ${upgradeBtnHtml}
          </div>
        `;
      })
      .join('');

    return {
      icon: 'supply',
      title: L('Снабжение 7 ресурсов', 'Base Supply (7 Resources)'),
      tabsHtml,
      bodyHtml: `
        <div class="game-card accent">
          <strong>${L('Качество поставщика (влияет на цену, износ и оценку)', 'Supplier Quality Tier')}</strong>
          <div class="btn-row" style="margin-top:6px;">${tierBtns}</div>
          <div class="card-sub" style="margin-top:4px;">${escapeHtml(L(tierInfo.descRu, tierInfo.descEn))}</div>
        </div>
        <button class="btn emerald full" data-action="ad-supply-drop">${svgIcon('video', 15)} <span>${L('Экстренно пополнить склад +50% (Видео)', 'Emergency Restock +50% (Video)')}</span></button>
        ${transit ? `<div class="btn-row">${transit}</div>` : ''}
        <div class="cards-stack">${cards}</div>
      `
    };
  }

  const pnl = getDailyPnLSummary(state.dailyStats);
  const maxBar = Math.max(1000, ...pnl.hourlyNet.map((v) => Math.abs(v)));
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
          <div class="pnl-item"><span>${L('Придорожный бизнес', 'Roadside Income')}</span><b style="color:#6ee7b7">+${formatRubles(pnl.roadsideIncome)}</b></div>
          <div class="pnl-item"><span>${L('Сеть и бонусы', 'Branches & Bonuses')}</span><b style="color:#6ee7b7">+${formatRubles(pnl.branchIncome + pnl.bonuses)}</b></div>
          <div class="pnl-item"><span>${L('Зарплаты водителей', 'Driver Salaries')}</span><b style="color:#fca5a5">−${formatRubles(pnl.driverSalaries)}</b></div>
          <div class="pnl-item"><span>${L('Зарплаты смен базы', 'Base Shift Staff')}</span><b style="color:#fca5a5">−${formatRubles(pnl.staffSalaries)}</b></div>
          <div class="pnl-item"><span>${L('Топливо и заряд EV', 'Fuel & EV')}</span><b style="color:#fca5a5">−${formatRubles(pnl.fuel)}</b></div>
          <div class="pnl-item"><span>${L('Расходники склада', 'Consumables')}</span><b style="color:#fca5a5">−${formatRubles(pnl.consumables)}</b></div>
          <div class="pnl-item"><span>${L('Штрафы и пени', 'Fines & Penalties')}</span><b style="color:#fca5a5">−${formatRubles(pnl.fines + pnl.finePenalties)}</b></div>
          <div class="pnl-item"><span>${L('Содержание и ремонты', 'Upkeep & Repairs')}</span><b style="color:#fca5a5">−${formatRubles(pnl.upkeep + pnl.repairs)}</b></div>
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
        ${svgIcon('wrench', 14)} <span>${L('Смены постов', 'Post Shifts')}</span>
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
    const cards = Object.values(CONFIG.STAFF_ROLES)
      .map((role) => {
        const zBuilt = !role.zoneId || getZoneLevel(role.zoneId) >= 1;
        const reqZoneCfg = role.zoneId ? CONFIG.ZONES[role.zoneId] : null;
        return `
          <div class="game-card ${zBuilt ? '' : 'broken'}">
            <div class="card-top">
              <div>
                <strong>${escapeHtml(L(role.ru, role.en))}</strong>
                <div class="card-sub">${escapeHtml(L(role.descRu, role.descEn))}</div>
              </div>
              ${!zBuilt && reqZoneCfg ? `<span class="pill warn">${L('Нет здания', 'Need Building')}</span>` : ''}
            </div>
            ${
              !zBuilt && reqZoneCfg
                ? `<div class="req-red-alert">${escapeHtml(
                    role.id === 'dispatcher'
                      ? L('Для найма Оператора нужно построить IT-Диспетчерскую!', 'Build IT Dispatch Center first to hire an Operator!')
                      : L(`Для найма сначала постройте «${reqZoneCfg.ru}»!`, `Build "${reqZoneCfg.en}" first to hire!`)
                  )}</div>
                  <button class="btn ghost full" data-action="open-hub" data-hub="garage" data-sub="zones">${svgIcon('building', 14)} <span>${L(`Сначала постройте «${reqZoneCfg.ru}»`, `Build "${reqZoneCfg.en}" first`)}</span></button>`
                : `${buildShiftWorkerCardHtml(role.id, 'day')}${buildShiftWorkerCardHtml(role.id, 'night')}`
            }
          </div>
        `;
      })
      .join('');

    return { icon: 'users', title: L('Персонал смен (День / Ночь)', 'Shift Staff (Day / Night)'), tabsHtml, bodyHtml: `<div class="cards-stack">${cards}</div>` };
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
        const dailyPayEst = Math.round(d.salaryPerHour * 16);
        const brkLabel = getDriverBreakLabel(d);
        const statusPillText = suspended
          ? L('ОТСТРАНЁН', 'SUSPENDED')
          : brkLabel
            ? `${brkLabel}${d.breakKind ? ` (${Math.ceil(d.breakRemainingSec || 0)}с)` : ''}`
            : d.status === 'working'
              ? L('На линии', 'Working')
              : L('Готов', 'Ready');
        return `
          <div class="game-card ${suspended ? 'broken' : ''}">
            <div class="card-top">
              <div>
                <div class="card-title-row">
                  <strong>${escapeHtml(d.name)}</strong>
                  <span class="pill ${ratingCls}">★ ${drvRating.toFixed(2)}</span>
                </div>
                <div class="card-sub">${L('Класс', 'Skill')} ${d.skill}★ · <b>${formatRubles(d.salaryPerHour)}/${L('ч', 'h')}</b> (~${formatRubles(dailyPayEst)}/${L('дн', 'd')}) · ${L('Штраф:', 'Fine:')} ${finePct}%</div>
                <div class="card-sub">${L('Штрафы:', 'Fines:')} ${d.finesCount || 0} (${L('к оплате:', 'unpaid:')} ${unpaidDrvFines}) · ${L('Чаевые:', 'Tips:')} +${formatRubles(d.tipsEarned || 0)}</div>
              </div>
              <span class="pill ${suspended ? 'bad' : (isDriverOnActiveBreak(d) || d.pendingBreakKind) ? 'warn' : 'good'}">${escapeHtml(statusPillText)}</span>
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
        return `
          <div class="game-card">
            <div class="card-top">
              <div>
                <div class="card-title-row">
                  <strong>${escapeHtml(c.name)}</strong>
                  <span class="pill ${ratingCls}">★ ${candRating.toFixed(2)}</span>
                </div>
                <div class="card-sub">${L('Навык', 'Skill')} ${c.skill}★ · ${L('Вежл.', 'Polite')} ${c.politeness}★ · <b>${formatRubles(c.baseSalaryPerHour)}/${L('ч', 'h')}</b> (~${formatRubles(c.baseSalaryPerHour * 16)}/${L('дн', 'd')})</div>
                <div class="card-sub">${L('Риск штрафа/рейс:', 'Fine risk:')} ${finePct}%</div>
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
      ? L('Топливо подорожало, а ваши тарифы заметно ниже рынка — повышайте цены!', 'Fuel surged while tariffs are low — raise fares!')
      : compSummary.diffPct > 12
        ? L('Ваш ценник выше конкурентов — часть клиентов уходит к соперникам.', 'Your fares are above rivals — orders go to competitors.')
        : compSummary.diffPct < -8
          ? L('Вы дешевле конкурентов — поток заказов повышен!', 'You undercut rivals — boosted demand!')
          : L('Тарифы в балансе с конкурентами города.', 'Your fares match competitor average.');

    const sliders = ['economy', 'comfort', 'electro', 'business']
      .map((clsId) => {
        const cls = CONFIG.CARS.CLASSES[clsId];
        const ordCls = CONFIG.ORDERS.CLASSES[clsId];
        const offset = state.pricing.classOffsets[clsId] ?? 0;
        const effRate = Math.round(ordCls.baseFarePerKm * getCityFareScale() * (1 + offset / 100));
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
            <label class="card-sub" for="rng-${clsId}">${L('Тариф (−30%..+60%) · Конкуренты:', 'Tariff (−30%..+60%) · Rivals:')} <b>${compPct >= 0 ? `+${compPct}%` : `${compPct}%`}</b></label>
            <div class="range-stepper">
              <button class="btn ghost stepper-btn" data-action="step-price-offset" data-class="${clsId}" data-delta="-5">−</button>
              <div class="range-wrap">
                <input id="rng-${clsId}" class="ui-range" style="--pct:${pct}%" type="range" min="-30" max="60" step="5" value="${offset}" data-action="price-offset" data-class="${clsId}">
                <div class="range-ticks"><span>−30%</span><span>0%</span><span>+60%</span></div>
              </div>
              <button class="btn amber stepper-btn" data-action="step-price-offset" data-class="${clsId}" data-delta="5">+</button>
            </div>
          </div>
        `;
      })
      .join('');

    const autoSyncOn = Boolean(state.pricing.autoAdjustMarket);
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
          <div class="btn-row" style="margin-top:8px;">
            <button class="btn amber" style="flex:1" data-action="auto-adjust-prices">
              ${svgIcon('bolt', 15)} <span>${L('Авторегулировка цен по рынку', 'Auto-Adjust Prices to Market')}</span>
            </button>
            <button class="btn ${autoSyncOn ? 'emerald' : 'ghost'}" data-action="toggle-auto-prices" title="${L('Автоматически подстраивать тарифы при смене цен рынка', 'Auto-sync fares when market shifts')}">
              ${autoSyncOn ? L('Авто: ВКЛ', 'Auto: ON') : L('Авто: ВЫКЛ', 'Auto: OFF')}
            </button>
          </div>
        </div>
        <div class="game-card accent">
          <div class="card-top">
            <label for="rng-comm"><strong>${L('Комиссия парка с заказов', 'Park Ride Commission')}</strong></label>
            <span id="lbl-comm-val" class="pill warn">${comm}%</span>
          </div>
          <div class="range-stepper">
            <button class="btn ghost stepper-btn" data-action="step-commission" data-delta="-1">−</button>
            <div class="range-wrap">
              <input id="rng-comm" class="ui-range" style="--pct:${commPct}%" type="range" min="15" max="35" step="1" value="${comm}" data-action="park-commission">
              <div class="range-ticks"><span>15%</span><span>25%</span><span>35%</span></div>
            </div>
            <button class="btn amber stepper-btn" data-action="step-commission" data-delta="1">+</button>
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
              <strong>${L('Депозит (+3.5% каждые сутки)', 'Deposit (+3.5% daily)')}</strong>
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
      `
    };
  }

  if (sub === 'network') {
    syncCurrentParkFromState();
    const net = getNetworkSummary();
    const prestige = getPrestigeStatus();
    const selCityId = state.runtime.selectedNetworkCityId || state.activeCityId;
    const selCfg = CONFIG.CITIES.find((c) => c.id === selCityId) || CONFIG.CITIES[0];
    const selPark = state.parks?.[selCityId] || null;
    const isSelActive = selCityId === state.activeCityId;
    const netCars = getTotalNetworkCarsCount();
    const selUniqCfg = selCfg.uniqueZoneId ? CONFIG.ZONES[selCfg.uniqueZoneId] : null;

    // Кривые федеральных трасс между 5 городами (в координатах viewBox 0..400 x 0..240)
    const segPaths = [
      { idx: 0, d: 'M 56 187 C 84 168, 102 140, 128 120', shieldX: 92, shieldY: 154, code: 'Р-132' },
      { idx: 1, d: 'M 128 120 C 160 132, 180 156, 208 173', shieldX: 168, shieldY: 146, code: 'А-108' },
      { idx: 2, d: 'M 208 173 C 238 154, 256 124, 280 101', shieldX: 244, shieldY: 138, code: 'М-5' },
      { idx: 3, d: 'M 280 101 C 306 84, 326 62, 344 46', shieldX: 312, shieldY: 74, code: 'М-11' }
    ];

    const highwaySvgParts = segPaths.map((seg) => {
      const nextCity = CONFIG.CITIES[seg.idx + 1];
      const opened = Boolean(state.parks?.[nextCity.id]);
      return `
        <path d="${seg.d}" class="gmap-hwy-casing ${opened ? 'opened' : ''}" />
        <path d="${seg.d}" class="gmap-hwy-fill ${opened ? 'opened' : ''}" />
        <g transform="translate(${seg.shieldX}, ${seg.shieldY})">
          <rect x="-15" y="-6.5" width="30" height="13" rx="3.5" class="gmap-shield-bg ${opened ? 'opened' : ''}" />
          <text x="0" y="3" text-anchor="middle" class="gmap-shield-txt">${seg.code}</text>
        </g>
      `;
    }).join('');

    const pinsHtml = CONFIG.CITIES.map((c) => {
      const p = state.parks?.[c.id];
      const isActive = c.id === state.activeCityId;
      const isSelected = c.id === selCityId;
      const hasIssue = p && (
        (p.cars || []).some((car) => car.isBroken || car.tirePenaltyBreakdown) ||
        (p.fines || []).length >= 2 ||
        (p.warehouse?.stock?.fuel ?? 99) < 12
      );
      const label = p ? p.name : L(c.ru, c.en);
      const subTerrain = L(c.terrainRu || '', c.terrainEn || '');
      const sideCls = c.mapPos?.labelSide === 'left' ? 'pin-left' : '';
      return `
        <button
          class="map-city-pin ${sideCls} ${p ? 'unlocked' : 'locked'} ${isActive ? 'active-city' : ''} ${isSelected ? 'selected' : ''}"
          style="left:${c.mapPos.x}%;top:${c.mapPos.y}%"
          data-action="select-network-city"
          data-city-id="${c.id}"
          title="${escapeHtml(L(c.ru, c.en))} — ${escapeHtml(subTerrain)}"
        >
          <span class="gmap-pin-marker" aria-hidden="true">
            <svg width="18" height="24" viewBox="0 0 18 24">
              <path d="M9 1C4.58 1 1 4.58 1 9c0 5.75 8 13.8 8 13.8S17 14.75 17 9c0-4.42-3.58-8-8-8z" class="gmap-pin-drop"/>
              <circle cx="9" cy="9" r="3.4" fill="#ffffff"/>
            </svg>
          </span>
          <span class="gmap-pin-card">
            <span class="pin-name">${escapeHtml(label)}</span>
            <span class="pin-terrain">${escapeHtml(subTerrain)}</span>
          </span>
          ${hasIssue ? '<span class="map-alert-dot">!</span>' : ''}
        </button>
      `;
    }).join('');

    let detailHtml = '';
    if (selPark) {
      const brokenCnt = (selPark.cars || []).filter((c) => c.isBroken || c.tirePenaltyBreakdown).length;
      detailHtml = `
        <div class="game-card accent">
          <div class="card-top">
            <div>
              <div class="card-title-row">
                <strong>${escapeHtml(selPark.name)}</strong>
                <button class="icon-mini-btn" data-action="open-park-rename" data-city-id="${selCityId}" title="${L('Переименовать', 'Rename')}">✎</button>
              </div>
              <div class="card-sub">${escapeHtml(L(selCfg.ru, selCfg.en))} · ${escapeHtml(L(selCfg.terrainRu || '', selCfg.terrainEn || ''))} · ${L('Чеки', 'Fares')} ×${selCfg.fareScale.toFixed(2)}</div>
              ${selUniqCfg ? `<div class="card-sub" style="color:#fcd34d;">★ ${L('Уникальное здание:', 'Unique building:')} <b>${escapeHtml(L(selUniqCfg.ru, selUniqCfg.en))}</b></div>` : ''}
            </div>
            <span class="pill ${isSelActive ? 'good' : 'comfort'}">${isSelActive ? L('ТЕКУЩИЙ ВИД', 'ACTIVE 3D') : L('АВТОНОМНО (LIVE)', 'BACKGROUND LIVE')}</span>
          </div>
          <div class="pnl-list" style="margin:6px 0;">
            <div class="pnl-item"><span>${L('Автопарк / Водители города', 'City Fleet / Drivers')}</span><b>${(selPark.cars || []).length} / ${(selPark.drivers || []).length}</b></div>
            <div class="pnl-item"><span>${L('Активные рейсы / Штрафы', 'Active Trips / Fines')}</span><b>${(selPark.activeTrips || []).length} / ${(selPark.fines || []).length}</b></div>
            ${brokenCnt > 0 ? `<div class="pnl-item"><span style="color:#fca5a5">${L('Требуют ремонта СТО', 'Needs Workshop')}</span><b style="color:#fca5a5">${brokenCnt}</b></div>` : ''}
          </div>
          ${!isSelActive ? `<div class="card-sub" style="margin-bottom:8px;">${L('Каждый город развивается полностью отдельно со своей планировкой и архитектурой.', 'Each city operates independently with its own layout, buildings, and fleet.')}</div>` : ''}
          <button class="btn ${isSelActive ? 'ghost' : 'amber'} full" ${isSelActive ? 'disabled' : ''} data-action="switch-city" data-city-id="${selCityId}">
            ${isSelActive ? L('Вы сейчас управляете этим таксопарком', 'Currently Viewing This City') : L('Перейти в 3D-вид этого таксопарка', 'Switch to This Taxi Park (3D)')}
          </button>
        </div>
      `;
    } else {
      const check = canUnlockCityPark(selCityId);
      const carsOk = netCars >= selCfg.minCars;
      const ratingOk = state.parkRating >= selCfg.minRating;
      const moneyOk = state.money >= selCfg.unlockCost;
      detailHtml = `
        <div class="game-card">
          <div class="card-top">
            <div>
              <strong>${escapeHtml(L(selCfg.ru, selCfg.en))} (${escapeHtml(L(selCfg.terrainRu || '', selCfg.terrainEn || ''))})</strong>
              <div class="card-sub">${L('Чеки', 'Fares')} <b>×${selCfg.fareScale.toFixed(2)}</b> · ${L('Цены и расходы', 'Prices & Costs')} <b>×${selCfg.priceScale.toFixed(2)}</b></div>
            </div>
            <span class="price-tag">${formatRubles(selCfg.unlockCost)}</span>
          </div>
          <div class="card-sub" style="margin:4px 0 6px;">${escapeHtml(L(selCfg.descRu, selCfg.descEn))}</div>
          <div class="card-sub" style="color:#fcd34d;margin-bottom:8px;">
            ${L('Новый город строится полностью с нуля: своя планировка базы, свой облик всех зданий', 'Starts completely from scratch: unique park layout, distinct architecture')}
            ${selUniqCfg ? ` + <b>${escapeHtml(L(selUniqCfg.ru, selUniqCfg.en))}</b>.` : '.'}
          </div>
          <div class="pnl-list" style="margin-bottom:8px;">
            <div class="pnl-item"><span>${L('Авто в сети', 'Network Fleet')}</span><b style="color:${carsOk ? '#6ee7b7' : '#fca5a5'}">${netCars}/${selCfg.minCars}</b></div>
            <div class="pnl-item"><span>${L('Рейтинг парка', 'Park Rating')}</span><b style="color:${ratingOk ? '#6ee7b7' : '#fca5a5'}">${state.parkRating.toFixed(2)}/${selCfg.minRating.toFixed(1)}★</b></div>
            <div class="pnl-item"><span>${L('Капитал для открытия', 'Opening Capital')}</span><b style="color:${moneyOk ? '#6ee7b7' : '#fca5a5'}">${formatRubles(selCfg.unlockCost)}</b></div>
          </div>
          <label class="card-sub" for="unlock-city-name-input">${L('Придумайте название нового таксопарка:', 'Custom name for your new taxi park:')}</label>
          <input id="unlock-city-name-input" class="park-name-input" type="text" maxlength="24" value="${escapeHtml(L(selCfg.defaultNameRu, selCfg.defaultNameEn))}" />
          <button class="btn amber full" style="margin-top:8px;" ${check.ok ? '' : 'disabled'} data-action="unlock-city" data-city-id="${selCityId}">
            ${check.ok ? `${L('Открыть новый таксопарк с нуля', 'Open New Taxi Park From Scratch')} — ${formatRubles(selCfg.unlockCost)}` : escapeHtml(check.reason)}
          </button>
        </div>
      `;
    }

    return {
      icon: 'empire',
      title: L('Топографическая карта сети', 'Topographic Network Map'),
      tabsHtml,
      bodyHtml: `
        <div class="card-sub">${L('Открыто городов:', 'Cities unlocked:')} <b>${net.unlockedCount}/${net.totalCities}</b> · ${L('Бонус синергии:', 'Network synergy:')} <b>+${Math.round(net.revenueBonus * 100)}%</b></div>
        <div class="network-map-stage gmap-topo-stage">
          <svg class="network-map-svg" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
            <!-- Базовый рельеф и низменности -->
            <rect x="0" y="0" width="400" height="240" fill="#efeae1" />
            <path d="M 0 135 Q 95 120 185 150 T 400 175 L 400 240 L 0 240 Z" fill="#e5eedc" />

            <!-- Топографические горизонтали высот (холмы и возвышенности) -->
            <ellipse cx="128" cy="120" rx="52" ry="30" fill="#e7decb" stroke="#cbbba0" stroke-width="0.8" stroke-dasharray="3 2" />
            <ellipse cx="126" cy="118" rx="30" ry="18" fill="#dfd2ba" stroke="#bfa989" stroke-width="0.8" />
            <ellipse cx="92" cy="52" rx="64" ry="32" fill="#e6ddcb" stroke="#cbbba0" stroke-width="0.8" stroke-dasharray="4 2" />
            <ellipse cx="90" cy="50" rx="38" ry="18" fill="#ddd0b7" stroke="#bfa989" stroke-width="0.8" />
            <ellipse cx="344" cy="46" rx="56" ry="32" fill="#e8e2d5" stroke="#cbc2b2" stroke-width="0.8" />

            <!-- Лесные массивы и заповедники -->
            <path d="M 14 146 Q 42 126 78 142 Q 92 162 66 172 Q 28 174 14 146 Z" fill="#cce3b5" opacity="0.85" />
            <path d="M 145 48 Q 186 30 218 54 Q 224 82 186 88 Q 148 82 145 48 Z" fill="#c5dfb0" opacity="0.85" />
            <path d="M 278 158 Q 318 142 368 158 Q 388 184 352 206 Q 294 202 278 158 Z" fill="#cce3b5" opacity="0.85" />

            <!-- Городская квартальная застройка вокруг РЦ, Облцентра и Мегаполиса -->
            <g fill="#dfd9cf" stroke="#cfcac0" stroke-width="0.6">
              <rect x="192" y="158" width="32" height="28" rx="3" />
              <rect x="258" y="84" width="44" height="34" rx="4" />
              <rect x="315" y="24" width="58" height="44" rx="5" />
            </g>
            <!-- Уличная сетка и кольца агломераций -->
            <circle cx="280" cy="101" r="22" fill="none" stroke="#ffffff" stroke-width="1.5" opacity="0.85" />
            <circle cx="344" cy="46" r="26" fill="none" stroke="#fcd34d" stroke-width="2.0" opacity="0.9" />
            <circle cx="344" cy="46" r="15" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.9" />
            <path d="M 260 90 L 300 112 M 264 114 L 296 86 M 322 34 L 368 58 M 324 60 L 366 32" stroke="#ffffff" stroke-width="1.2" opacity="0.8" />

            <!-- Река Быстрая и водохранилище Светлое -->
            <path d="M 176 0 C 184 38, 166 74, 190 112 C 216 150, 172 194, 186 240" fill="none" stroke="#7cc4fa" stroke-width="11" stroke-linecap="round" />
            <path d="M 176 0 C 184 38, 166 74, 190 112 C 216 150, 172 194, 186 240" fill="none" stroke="#9ad4ff" stroke-width="8" stroke-linecap="round" />
            <ellipse cx="248" cy="198" rx="26" ry="14" fill="#9ad4ff" stroke="#7cc4fa" stroke-width="1.5" />

            <!-- Второстепенные региональные дороги -->
            <path d="M 18 214 L 56 187 L 94 218 M 128 120 L 92 66 L 208 118 M 208 173 L 284 190 L 378 158 M 280 101 L 376 116" fill="none" stroke="#cbd5e1" stroke-width="3.0" stroke-linecap="round" />
            <path d="M 18 214 L 56 187 L 94 218 M 128 120 L 92 66 L 208 118 M 208 173 L 284 190 L 378 158 M 280 101 L 376 116" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" />

            <!-- Главные автомагистрали и индексы трасс -->
            ${highwaySvgParts}

            <!-- Топографические подписи рельефа и высот -->
            <text x="88" y="54" class="gmap-topo-label">▲ 214 м</text>
            <text x="128" y="106" class="gmap-topo-label">▲ 168 м</text>
            <text x="248" y="201" text-anchor="middle" class="gmap-water-label">${L('оз. Светлое', 'Clear Lake')}</text>
            <text x="166" y="68" class="gmap-water-label">${L('р. Быстрая', 'Swift R.')}</text>
            <text x="330" y="184" text-anchor="middle" class="gmap-forest-label">${L('Зелёный бор', 'Pine Forest')}</text>
          </svg>

          <div class="gmap-ui-pill">${svgIcon('map', 12)} <span>${L('Карта · Рельеф', 'Map · Terrain')}</span></div>
          <div class="gmap-compass" aria-hidden="true"><span>N</span></div>
          <div class="gmap-scale-bar" aria-hidden="true"><span>10 ${L('км', 'km')}</span><i></i></div>

          ${pinsHtml}
        </div>
        ${detailHtml}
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

  // sub === 'rank'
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
          </div>
          <button class="btn ghost" data-action="refresh-lb">${L('Обновить', 'Refresh')}</button>
        </div>
        <div class="lb-table">${lbRows}</div>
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
        <button class="btn ghost full" data-action="open-tutorial">${svgIcon('info', 14)} <span>${L('Открыть обучение заново', 'Replay Tutorial')}</span></button>
        <button class="btn danger full" data-action="hard-reset">${L('Сбросить прогресс и начать заново', 'Reset All Progress')}</button>
      </div>
    `
  };
}

function buildOrdersHubView() {
  const state = getState();
  const mult = getTotalRevenueMultiplier();
  const dispStatus = getActiveShiftStatus('dispatcher');
  const autoActive = isAutoDispatchActive();

  const autoCardHtml = dispStatus.isHired
    ? `
      <div class="game-card accent">
        <div class="card-top">
          <div class="card-title-row">${svgIcon('radar', 16)} <span>${L('Оператор эфира', 'Radio Operator')} (${dispStatus.level}★)</span></div>
          <span class="pill ${dispStatus.isOnBreak ? 'bad' : autoActive ? 'good' : 'warn'}">${dispStatus.isOnBreak ? getBreakReasonLabel(dispStatus.breakKind) : autoActive ? L('АВТО ВКЛ', 'AUTO ON') : L('ПАУЗА', 'OFF')}</span>
        </div>
        <button class="btn ${autoActive ? 'emerald' : 'amber'} full" data-action="toggle-auto-dispatch">
          ${autoActive ? L('Поставить автоприём на паузу', 'Pause Operator') : L('Включить автоприём оператора', 'Resume Operator')}
        </button>
      </div>
    `
    : `
      <div class="game-card ${getZoneLevel('dispatch_hub') < 1 ? 'broken' : ''}">
        <div class="card-top">
          <div>
            <div class="card-title-row">${svgIcon('radar', 16)} <span>${L('Оператор эфира не нанят на смену', 'No Radio Operator on Shift')}</span></div>
            <div class="${getZoneLevel('dispatch_hub') < 1 ? 'req-red-text' : 'card-sub'}" style="margin-top:4px;">${L('Для найма оператора нужно построить IT-Диспетчерскую на купленном слоте и нанять Дневную/Ночную смену!', 'Build IT Dispatch Center on a bought slot first to hire a Day/Night Radio Operator!')}</div>
          </div>
        </div>
        ${getZoneLevel('dispatch_hub') < 1 ? `<button class="btn amber full" style="margin-top:8px;" data-action="open-hub" data-hub="garage" data-sub="zones">${svgIcon('land', 14)} <span>${L('Перейти к постройке IT-Диспетчерской', 'Go Build IT Dispatch Center')}</span></button>` : ''}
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
  const totalPen = getTotalUnpaidFinePenaltiesAmount();
  const paidCount = state.lifetimeStats.finesPaidCount || 0;
  const paidTotal = (state.lifetimeStats.finesPaidTotal || 0) + (state.lifetimeStats.finePenaltiesPaidTotal || 0);
  const law = getLawyerStatus();

  const lawyerCardHtml = !law.hqBuilt
    ? `
      <div class="game-card">
        <div class="card-top">
          <div>
            <strong>${L('Штатный юрист (Юротдел УК)', 'In-House Lawyer (HQ Legal Dept)')}</strong>
            <div class="card-sub">${L('Постройте «Офис УК и Юротдел», чтобы нанять Юриста: на 60% меньше штрафов и автоматическое урегулирование части постановлений.', 'Build "HQ & Legal Office" to hire a Lawyer: −60% incoming fines and automatic settlement of routine tickets.')}</div>
          </div>
          <span class="pill warn">${L('Не построен', 'Locked')}</span>
        </div>
        <button class="btn ghost full" data-action="open-hub" data-hub="garage" data-sub="zones">
          ${svgIcon('building', 14)} <span>${L('Перейти к постройке Офиса УК', 'Go to Territory & Buildings')}</span>
        </button>
      </div>
    `
    : `
      <div class="game-card ${law.isActive ? 'accent' : ''}">
        <div class="card-top">
          <div>
            <strong>${L('Штатный юрист таксопарка', 'In-House Legal Counsel')}</strong>
            <div class="card-sub">${
              law.isActive
                ? L(`Штрафы приходят на 60% реже · Авто-оплата ~${Math.round(law.autoSettleChance * 100)}% обычных штрафов (скидка −${Math.round(law.discount * 100)}%). Грубые нарушения подписывает директор лично.`, `60% fewer incoming fines · Auto-pays ~${Math.round(law.autoSettleChance * 100)}% of standard tickets (−${Math.round(law.discount * 100)}% discount). Severe tickets require Director signature.`)
                : law.isHired
                  ? L('Юрист сейчас на перерыве — дождитесь возвращения на пост или подпишите вручную.', 'Lawyer is on a short break — wait or sign manually.')
                  : L('Офис УК построен! Наймите Юриста на дневную/ночную смену для снижения штрафов на 60% и авто-оплаты.', 'HQ built! Hire a Lawyer for Day/Night shifts for −60% fines & auto-pay.')
            }</div>
          </div>
          <span class="pill ${law.isActive ? 'good' : 'warn'}">${law.isActive ? `${L('В СМЕНЕ', 'ACTIVE')} ${law.level}★` : law.isHired ? L('ПЕРЕРЫВ', 'BREAK') : L('ВАКАНСИЯ', 'VACANT')}</span>
        </div>
        <button class="btn ${law.isHired ? 'ghost' : 'amber'} full" data-action="inspect-building" data-zone="park_hq">
          ${svgIcon('users', 14)} <span>${law.isHired ? L('Смены и прокачка Юриста', 'Manage Lawyer Shifts') : L('Нанять Юриста в Офисе УК', 'Hire Lawyer in HQ')}</span>
        </button>
      </div>
    `;

  const summaryHtml = `
    ${lawyerCardHtml}
    <div class="game-card ${fines.length > 0 ? 'broken' : 'accent'}">
      <div class="card-top">
        <div>
          <strong>${L('Постановления ГИБДД и Пени', 'Traffic Fines & Late Penalties')}</strong>
          <div class="card-sub">${L('1 день без пеней, далее +20%/сутки! На 4-й день просрочки — принудительное списание приставами и штраф к рейтингу.', '1 grace day, then +20%/day penalty! Day 4 overdue triggers bailiff seizure & rating loss.')}</div>
        </div>
        <span class="pill ${fines.length > 0 ? 'bad' : 'good'}">${fines.length} ${L('шт.', 'pcs')}</span>
      </div>
      <div class="pnl-list">
        <div class="pnl-item"><span>${L('К оплате сейчас (в т.ч. пени)', 'Total Due (incl. penalties)')}</span><b style="color:${totalDue > 0 ? '#fca5a5' : '#6ee7b7'}">${formatRubles(totalDue)} (${formatRubles(totalPen)} ${L('пени', 'pen.')})</b></div>
        <div class="pnl-item"><span>${L('Оплачено за всё время', 'Paid Lifetime')} (${paidCount})</span><b>${formatRubles(paidTotal)}</b></div>
      </div>
    </div>
  `;

  const listHtml = fines.length
    ? fines
        .map((f) => {
          const overdue = isFineOverdue(f);
          const penAmt = f.penaltyAmount || 0;
          const article = getLang() === 'en' ? f.articleEn : f.articleRu;
          const carTitle = getLang() === 'en' ? f.carNameEn || f.carName : f.carName;
          const dirOnly = Boolean(f.requiresDirectorSign || (f.severity || 1) >= 3);
          return `
            <div class="game-card ${overdue ? 'broken' : 'accent'}">
              <div class="card-top">
                <div>
                  <div class="card-title-row">
                    <span class="pill ${overdue ? 'bad' : 'warn'}">${overdue ? L(`ПРОСРОЧЕН (${f.overdueDays || 1}д)`, `OVERDUE (${f.overdueDays || 1}d)`) : L('НЕ ОПЛАЧЕН', 'UNPAID')}</span>
                    ${dirOnly ? `<span class="pill bad">${L('Подпись директора', 'Director Sign Only')}</span>` : ''}
                    <span>${escapeHtml(f.protocolNo)}</span>
                  </div>
                  <div class="card-sub"><b>${escapeHtml(f.driverName)}</b> · ${escapeHtml(carTitle)} [${escapeHtml(f.carPlate)}]</div>
                  <div class="card-sub">${escapeHtml(article)} · ${L('День', 'Day')} ${f.day}${penAmt > 0 ? ` · <b>${L('Пени:', 'Penalty:')} +${formatRubles(penAmt)}</b>` : ''}</div>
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
      </div>
    `;

  return {
    icon: 'document',
    title: L('Штрафы ГИБДД и Пени', 'Traffic Fines Registry'),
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
    case 'building': view = buildBuildingInspectorView(); break;
    case 'slot_build': view = buildSlotBuilderView(); break;
    case 'land_buy': view = buildLandBuyView(); break;
    case 'garage': view = buildGarageHubView(); break;
    case 'supply': view = buildSupplyHubView(); break;
    case 'staff': view = buildStaffHubView(); break;
    case 'fines': view = buildFinesHubView(); break;
    case 'empire': view = buildEmpireHubView(); break;
    case 'orders': view = buildOrdersHubView(); break;
    default: view = buildGarageHubView(); break;
  }

  const sub = runtime.modalSubTab[hubId] || runtime.selectedBuildingId || runtime.selectedSlotId || runtime.selectedSectorId || '';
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
      case 'close-day-summary':
        playSfx('click');
        setDaySummaryReport(null);
        setPauseReason('dayReport', false);
        saveGame({ flushCloud: false });
        renderDaySummaryOverlay();
        renderHudAll();
        break;
      case 'open-waybill':
        openWaybillModal(el.getAttribute('data-id'));
        renderWaybillOverlay();
        break;
      case 'close-waybill':
        playSfx('click');
        setPendingWaybill(null);
        renderWaybillOverlay();
        break;
      case 'confirm-waybill': {
        const res = confirmReceiveDelivery(el.getAttribute('data-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        renderWaybillOverlay();
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'inspect-building':
        playSfx('click');
        setSelectedBuilding(el.getAttribute('data-zone'));
        break;
      case 'open-slot-build':
        playSfx('click');
        setSelectedSlot(el.getAttribute('data-slot'));
        break;
      case 'build-in-slot': {
        const res = startBuildInSlot(el.getAttribute('data-slot'), el.getAttribute('data-zone'));
        if (!res.ok) showToast(res.reason, 'warn');
        else setSelectedBuilding(el.getAttribute('data-zone'));
        consoleDirty = true;
        break;
      }
      case 'buy-land-sector': {
        const res = buyLandSector(el.getAttribute('data-sector'));
        if (!res.ok) showToast(res.reason, 'warn');
        else setActiveModal('garage', 'zones');
        consoleDirty = true;
        break;
      }
      case 'upgrade-staff-shift': {
        const res = upgradeStaffShift(el.getAttribute('data-role'), el.getAttribute('data-shift'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'set-supplier-tier':
        playSfx('click');
        setSelectedSupplierTier(el.getAttribute('data-tier'));
        consoleDirty = true;
        break;
      case 'toggle-tire-order':
        toggleSeasonalTireOrder();
        consoleDirty = true;
        break;
      case 'train-driver': {
        const res = trainDriverInAcademy(el.getAttribute('data-driver-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'resolve-incident':
        resolveDirectorIncident(Number(el.getAttribute('data-idx')));
        renderHudAll();
        consoleDirty = true;
        break;
      case 'unfreeze-aggregator':
        unfreezeAggregatorByDirector();
        renderHudAll();
        break;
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
        const res = sendCarToBay(carId, srv, srv === 'tire_change' ? selectedTireByCar[carId] || getRequiredTireTypeForSeason() : null);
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
        const tier = getState().plotOps?.selectedSupplierTier || 'standard';
        const res = placeSupplyOrder(el.getAttribute('data-res'), el.getAttribute('data-batch'), tier);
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
      case 'money-pill-click': {
        if (!CONFIG.DEV_CHEATS.ENABLED) break;
        const now = Date.now();
        if (now - moneyLastClickTs > 2000) moneyClickCount = 0;
        moneyLastClickTs = now;
        moneyClickCount += 1;
        if (moneyClickCount >= 5) {
          moneyClickCount = 0;
          const on = toggleInfiniteMoneyCheat();
          showToast(on ? L('Читкод: бесконечные деньги ВКЛ', 'DEV Infinite Money ON') : L('Читкод: бесконечные деньги ВЫКЛ', 'DEV Infinite Money OFF'), on ? 'good' : 'warn');
          renderHudAll();
          consoleDirty = true;
        }
        break;
      }
      case 'open-park-rename': {
        openParkNamingModal('rename', el.getAttribute('data-city-id') || getCurrentCityConfig().id);
        break;
      }
      case 'close-park-name': {
        const st = getState();
        st.runtime.namingModalMode = null;
        st.runtime.namingTargetCityId = null;
        setPauseReason('naming', false);
        renderParkNameOverlay();
        break;
      }
      case 'submit-park-name': {
        const st = getState();
        const inp = document.getElementById('park-name-input');
        const cId = st.runtime.namingTargetCityId || st.activeCityId;
        const val = inp?.value?.trim();
        if (val) {
          renameCityPark(cId, val);
          showToast(`${L('Название сохранено:', 'Park named:')} ${val}`, 'good');
        }
        st.runtime.namingModalMode = null;
        st.runtime.namingTargetCityId = null;
        setPauseReason('naming', false);
        renderParkNameOverlay();
        if (!st.tutorialCompleted) {
          setTutorialOpen(true, 0);
        }
        renderHudAll();
        consoleDirty = true;
        await saveGame({ flushCloud: false });
        break;
      }
      case 'next-tutorial-step': {
        playSfx('click');
        const st = getState();
        const curStep = Number(st.runtime.tutorialStep) || 0;
        if (curStep >= TUTORIAL_STEPS.length - 1) {
          completeTutorial();
          await saveGame({ flushCloud: false });
        } else {
          setTutorialOpen(true, curStep + 1);
        }
        break;
      }
      case 'prev-tutorial-step': {
        playSfx('click');
        const curStep = Number(getState().runtime.tutorialStep) || 0;
        setTutorialOpen(true, Math.max(0, curStep - 1));
        break;
      }
      case 'skip-tutorial': {
        playSfx('click');
        completeTutorial();
        await saveGame({ flushCloud: false });
        break;
      }
      case 'open-tutorial': {
        playSfx('click');
        setActiveModal(null);
        setTutorialOpen(true, 0);
        break;
      }
      case 'select-network-city': {
        getState().runtime.selectedNetworkCityId = el.getAttribute('data-city-id');
        playSfx('click');
        consoleDirty = true;
        break;
      }
      case 'switch-city': {
        const cId = el.getAttribute('data-city-id');
        const res = switchActiveCity(cId);
        if (!res.ok) showToast(res.reason, 'warn');
        else {
          playSfx('click');
          showToast(`${L('Переключено на парк:', 'Switched to park:')} ${getCurrentPark()?.name || ''}`, 'good');
        }
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'unlock-city': {
        const cId = el.getAttribute('data-city-id');
        const inp = document.getElementById('unlock-city-name-input');
        const customName = inp?.value?.trim() || null;
        const res = unlockCityPark(cId, customName);
        if (!res.ok) showToast(res.reason, 'warn');
        else {
          playSfx('achievement');
          showToast(`${L('Открыт новый таксопарк:', 'New taxi park opened:')} ${res.park.name}`, 'good');
          await saveGame({ flushCloud: true });
        }
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'dismiss-economy-banner': {
        dismissEconomyBanner();
        renderTopNotifications();
        break;
      }
      case 'snooze-tire-warning': {
        const st = getState();
        st.runtime.tireWarnSnoozeUntilMs = Date.now() + (CONFIG.NOTIFICATIONS.TIRE_SNOOZE_REAL_SEC || 180) * 1000;
        st.runtime.lastPopupBannerAtMs = Date.now();
        renderTopNotifications();
        break;
      }
      case 'dismiss-tire-soon': {
        const st = getState();
        st.runtime.dismissedTireSoonSeasonIdx = st.gameTime.seasonIndex;
        st.runtime.lastPopupBannerAtMs = Date.now();
        renderTopNotifications();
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
      case 'auto-adjust-prices': {
        autoAdjustTariffsToMarket();
        playSfx('coin');
        showToast(L('Тарифы и комиссия выровнены под текущую ситуацию на рынке', 'Tariffs & commission adjusted to current market'), 'good');
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'toggle-auto-prices': {
        const nextOn = toggleAutoMarketPricing();
        playSfx('click');
        showToast(nextOn ? L('Авторегулировка цен по рынку включена', 'Auto market pricing enabled') : L('Авторегулировка цен отключена', 'Auto market pricing disabled'), 'good');
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'demolish-zone': {
        const zId = el.getAttribute('data-zone');
        if (el.dataset.confirm !== '1') {
          el.dataset.confirm = '1';
          const chk = canDemolishZone(zId);
          el.innerHTML = `${svgIcon('trash', 14)} <span>${L(`Подтвердить снос (+${formatRubles(chk.refund || 0)})`, `Tap again to demolish (+${formatRubles(chk.refund || 0)})`)}</span>`;
          playSfx('click');
          return;
        }
        const res = demolishZone(zId);
        if (!res.ok) {
          showToast(res.reason, 'warn');
        } else {
          showToast(L(`Демонтаж выполнен · возврат +${formatRubles(res.refund)}`, `Demolished · refunded +${formatRubles(res.refund)}`), 'good');
          if (res.fullDemolish && getState().runtime.activeModal === 'building') {
            setActiveModal('garage', 'zones');
          }
        }
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'claim-zero-money-ad': {
        const res = await activateZeroMoneyEmergencyAd();
        if (!res.ok && res.reason) {
          showToast(res.reason, 'warn');
        } else if (res.ok) {
          setPauseReason('zeroMoneyAd', false);
          renderZeroMoneyOverlay();
        }
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'dismiss-zero-money-ad': {
        playSfx('click');
        dismissZeroMoneyOffer();
        setPauseReason('zeroMoneyAd', false);
        renderZeroMoneyOverlay();
        renderHudAll();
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
        renderDaySummaryOverlay();
        renderWaybillOverlay();
        renderTutorialOverlay();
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
        openParkNamingModal('starter', getState().activeCityId);
        showToast(L('Новая смена открыта', 'New game started'), 'good');
        break;
      }
      default:
        break;
    }

    if (consoleDirty) {
      renderSideConsole();
      renderHudAll();
    } else if (hudDirty) {
      renderHudAll();
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    const act = t.getAttribute('data-action');
    if (act === 'roadside-reserve') {
      const val = Number(t.value);
      setRoadsideReservePct(val);
      t.style.setProperty('--pct', `${(val / 80) * 100}%`);
      const lbl = document.getElementById('lbl-reserve-pct');
      if (lbl) lbl.textContent = `${val}%`;
    } else if (act === 'price-offset') {
      const clsId = t.getAttribute('data-class');
      const val = Number(t.value);
      setClassFareOffset(clsId, val);
      t.style.setProperty('--pct', `${Math.round(((val + 30) / 90) * 100)}%`);
      const rateEl = document.getElementById(`lbl-rate-${clsId}`);
      if (rateEl) {
        const effRate = Math.round(CONFIG.ORDERS.CLASSES[clsId].baseFarePerKm * getCityFareScale() * (1 + val / 100));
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
    if (act === 'price-offset' || act === 'park-commission' || act === 'roadside-reserve') {
      renderSideConsole();
    } else if (act === 'pick-tire') {
      selectedTireByCar[t.getAttribute('data-car-id')] = t.value;
    } else if (act === 'assign-driver') {
      assignDriverToCar(t.getAttribute('data-driver-id'), t.value || null);
      renderSideConsole();
    }
  });

  // Горячие клавиши: Enter в окне имени парка и читкод для разработки ('money' / Ctrl+Shift+M)
  document.addEventListener('keydown', (e) => {
    const activeEl = document.activeElement;
    if (activeEl?.id === 'park-name-input' && e.key === 'Enter') {
      e.preventDefault();
      document.querySelector('[data-action="submit-park-name"]')?.click();
      return;
    }
    const tag = activeEl?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!CONFIG.DEV_CHEATS.ENABLED) return;

    if (e.ctrlKey && e.shiftKey && e.code === 'KeyM') {
      e.preventDefault();
      const on = toggleInfiniteMoneyCheat();
      showToast(on ? L('Читкод: бесконечные деньги ВКЛ', 'DEV Infinite Money ON') : L('Читкод: бесконечные деньги ВЫКЛ', 'DEV Infinite Money OFF'), on ? 'good' : 'warn');
      renderHudAll();
      consoleDirty = true;
      return;
    }

    if (e.key && e.key.length === 1 && /^[a-zA-Z]$/.test(e.key)) {
      cheatKeyBuf = (cheatKeyBuf + e.key.toLowerCase()).slice(-5);
      if (cheatKeyBuf === 'money') {
        cheatKeyBuf = '';
        const on = toggleInfiniteMoneyCheat();
        showToast(on ? L('Читкод: бесконечные деньги ВКЛ', 'DEV Infinite Money ON') : L('Читкод: бесконечные деньги ВЫКЛ', 'DEV Infinite Money OFF'), on ? 'good' : 'warn');
        renderHudAll();
        consoleDirty = true;
      }
    }
  });
}

export function initUi() {
  setupUiEvents();

  subscribe('modal_changed', () => {
    renderHudAll();
    renderSideConsole();
  });

  subscribe('day_summary_changed', () => {
    renderDaySummaryOverlay();
    renderZeroMoneyOverlay();
    renderHudAll();
  });

  subscribe('waybill_changed', () => {
    renderWaybillOverlay();
    renderHudAll();
  });

  subscribe('zero_money_offer_changed', () => {
    renderZeroMoneyOverlay();
    renderTopNotifications();
    hudDirty = true;
  });

  subscribe('minigame_changed', () => {
    if (getState().runtime?.activeMiniGame) {
      toastActive = false;
      if (toastTimeoutId) clearTimeout(toastTimeoutId);
      const tEl = document.getElementById('toast-banner');
      if (tEl) tEl.classList.remove('visible');
    }
    renderTopNotifications();
    renderZeroMoneyOverlay();
  });

  const markDirty = () => {
    hudDirty = true;
    consoleDirty = true;
  };
  subscribe('director_changed', markDirty);
  subscribe('staff_changed', markDirty);
  subscribe('zones_changed', markDirty);
  subscribe('orders_changed', markDirty);
  subscribe('fines_changed', markDirty);
  subscribe('car_arrived_at_bay', markDirty);
  subscribe('market_changed', markDirty);
  subscribe('market_event_started', () => {
    markDirty();
  });
  subscribe('plot_ops_changed', markDirty);
  subscribe('raise_demands_changed', markDirty);
  subscribe('station_broken', markDirty);
  subscribe('station_repaired', markDirty);
  subscribe('trips_changed', markDirty);

  subscribe('economy_banner_started', () => {
    lastEcoBannerKey = '';
    lastEcoBannerSec = -1;
    lastEcoBannerPct = -1;
    renderTopNotifications();
    hudDirty = true;
  });

  subscribe('economy_banner_changed', () => {
    renderTopNotifications();
  });

  subscribe('active_city_changed', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('park_renamed', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('cheat_changed', () => {
    consoleDirty = true;
    renderHudAll();
  });

  subscribe('tutorial_changed', () => {
    renderTutorialOverlay();
    renderZeroMoneyOverlay();
    renderTopNotifications();
    renderHudAll();
  });

  subscribe('season_changed', ({ seasonIndex }) => {
    const st = getState();
    st.runtime.tireWarnSnoozeUntilMs = 0;
    st.runtime.dismissedTireSoonSeasonIdx = -1;
    if (countCarsWithWrongSeasonTires() === 0) {
      const s = getCurrentSeasonConfig(seasonIndex);
      const reqLbl = s.requiredTire === 'winter' ? L('Зимние шины', 'Winter tires') : L('Летние шины', 'Summer tires');
      showToast(L(`Новый сезон: ${s.ru}! Требуются ${reqLbl}!`, `New season: ${s.en}! Equip ${reqLbl}!`), 'warn');
    }
    renderHudAll();
  });

  window.addEventListener('resize', syncHudBannerTopOffset);

  onLangChange(() => {
    renderHudAll();
    renderSideConsole();
    renderDaySummaryOverlay();
    renderWaybillOverlay();
    renderZeroMoneyOverlay();
    renderTutorialOverlay();
  });

  renderHudAll();
  renderSideConsole();
  renderDaySummaryOverlay();
  renderWaybillOverlay();
  renderZeroMoneyOverlay();
  renderTutorialOverlay();

  if (!getState().hasNamedStarterPark) {
    openParkNamingModal('starter', getState().activeCityId);
  } else if (!getState().tutorialCompleted) {
    setTutorialOpen(true, 0);
  }
}

export function tickUi(realDtSec) {
  const state = getState();
  if (
    state.runtime.eventBanner ||
    state.director?.activeIncident ||
    (state.raiseDemands && state.raiseDemands.length > 0)
  ) {
    renderTopNotifications();
  }

  const isPaused = Boolean(state.runtime.isPaused);
  hudDirtyCooldownSec += realDtSec;
  if (!isPaused) {
    hudTickerSec += realDtSec;
  }

  let shouldRenderHud = false;
  let shouldRenderConsole = consoleDirty;

  if (hudDirty && hudDirtyCooldownSec >= 0.20) {
    shouldRenderHud = true;
  } else if (!isPaused && hudTickerSec >= 0.50) {
    hudTickerSec = 0;
    shouldRenderHud = true;
    shouldRenderConsole = true;
  }

  if (shouldRenderHud) {
    renderHudAll();
  }

  if (shouldRenderConsole && state.runtime.activeModal) {
    const focusedTag = document.activeElement?.tagName;
    const interactingInput = focusedTag === 'SELECT' || focusedTag === 'INPUT';
    if (!interactingInput && !pointerDownInConsole) {
      renderSideConsole();
    }
  }
}

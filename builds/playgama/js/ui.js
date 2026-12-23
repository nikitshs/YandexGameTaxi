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
  toggleForceExclusiveCheat,
  dismissZeroMoneyOffer,
  syncCurrentParkFromState,
  setTutorialOpen,
  completeTutorial,
  setStateMapOpen,
  setSettingsOpen,
  setLeaderboardOpen,
  setMainMenuOpen,
  setMainMenuSubView,
  subscribe,
  setSimSpeed,
  setPauseReason,
  setActiveModal,
  setSelectedBuilding,
  setSelectedSlot,
  setSelectedSector,
  setSelectedCar,
  setDaySummaryReport,
  setPendingWaybill,
  updateSettings,
  emitEvent,
  resetStateForNewGame,
  adjustMoney,
  getInactiveCitiesAlerts,
  getParkPassiveStatus,
  snoozeInactiveCityAlerts,
  isFeatureUnlocked,
  getTotalCityVault,
  collectCityVault,
  collectAllCityVaults,
  getRushComboMultiplier,
  setPendingOfflineOffer
} from './state.js';
import { L, getLang, formatNumber, formatDecimal, getCurrencySymbol, onLangChange } from './i18n.js';
import { svgIcon, seasonSvg, resourceSvg, zoneSvg, colorSvg, emojizeToSvg, installEmojiSvgObserver } from './icons.js';
import {
  formatClock,
  getCurrentPeriodConfig,
  getCurrentSeasonConfig,
  getCombinedDemandMultiplier,
  getHoursUntilNextTireSeasonChange,
  getTotalGameHoursElapsed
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
  getHelipadCapacity,
  getServiceBayCapacity,
  getZoneConfig,
  getZoneState,
  getZoneLevel,
  canBuyLandSector,
  buyLandSector,
  getSlotConfig,
  getCityLotIds,
  isSlotOwned,
  getBuildSlotPurchaseCost,
  canBuyBuildSlot,
  buyBuildSlot,
  getAvailableBuildingsForSlot,
  canBuildInSlot,
  startBuildInSlot,
  computeBuildDurationSec,
  getNextZoneBuildDuration,
  canUpgradeZone,
  startZoneUpgrade,
  hasAnyActiveConstruction,
  getZoneAdSkipInfo,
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
  getBuildingInteractionSpec,
  getActiveBuildingEvent,
  getBuildingActionCooldownRemainingHours,
  openBuildingInteraction,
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
  confirmReceiveDelivery,
  previewRestockAllCost,
  restockAllSuppliesInstant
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
  repayAutoLoanEarly,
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
  isExclusiveCar,
  getExclusivePool,
  getExclusiveTheme,
  getExclusiveStars,
  getExtraExclusiveCarsCount,
  findExclusiveCarLocation,
  transferExclusiveCarToCity,
  isHelicopter,
  getGroundCarsCount,
  getHeliCarsCount,
  getTireName,
  getEffectiveNewCarPrice,
  getRequiredTireTypeForSeason,
  countCarsWithWrongSeasonTires,
  canBuyNewCar,
  buyNewCar,
  canBuyUsedCar,
  buyUsedCar,
  canTakeStarterAutoLoan,
  buyUsedCarOnLoan,
  canSellCar,
  sellCar,
  calculateCarValuation,
  isCarNeedsOrInWorkshop,
  sendCarToBay,
  swapAllFleetSeasonalTires,
  openMiniGameForWaitingCar,
  getManualBayActionLabel,
  generateUsedCarOffers,
  activateCarNitro,
  tuneAllFleetInstant,
  completeCarBayService
} from './cars.js';
import {
  canHireCandidate,
  hireDriverCandidate,
  canRefreshDriverCandidates,
  refreshDriverCandidatesPaid,
  trainDriverInAcademy,
  fireDriver,
  getDriverAssignedToCar,
  assignDriverToCar,
  autoAssignDriversToCars,
  togglePlayerDriverOnLine,
  sendDriverToRestNow,
  isDriverOnActiveBreak,
  getDriverBreakLabel,
  calculateDriverAccidentChance,
  isDriverAccidentProne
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
  getDailyRewardsStatus,
  claimDailyLoginReward,
  getLuckySpinStatus,
  spinLuckyWheel,
  getRewardedCashGrantAmount,
  getRewardedCashCooldownSec,
  activateRewardedCashGrant,
  activateRewardedRevenueBoost,
  activateRewardedSupplyDrop,
  activateRewardedInstantRepair,
  activateZeroMoneyEmergencyAd,
  getCyberCabDaysLeft,
  getSessionTasksStatus,
  claimSessionTasksReward,
  claimOfflineEarnings,
  activateShortfallCashAd,
  activateAdSpeedupConstruction,
  activateTuneAllFleetAd,
  buyIapProduct,
  getPendingIapProductId,
  getPrestigeStatus,
  executePrestigeReset
} from './tasks.js';
import {
  getPlatformDriver,
  notifyHappyTime,
  syncGameplayApi,
  openYandexAuthDialog,
  fetchParkLeaderboardEntries,
  submitParkValuationLeaderboard,
  isPaymentsCatalogAvailable,
  getPaymentsDiagnostics,
  ensurePaymentsCatalogLoaded,
  getCatalogProductInfo,
  getProductPriceLabel,
  showRewardedVideoAd,
  tryShowInterstitialAd,
  syncStickyBanner,
  getDeviceProfile,
  isAuthSupported,
  isRewardedAdSupported,
  getLeaderboardMode,
  openNativeLeaderboardPopup
} from './sdk.js';
import {
  getActive3DEventsSnapshot,
  claimCashVanReward,
  claimSkyBlimpReward,
  claimStreetMicroSpot
} from './events3d.js';
import { saveGame } from './save.js';
import { resetCameraView, focusCameraOnCar, setCameraKeyState, clearCameraKeys } from './render.js';
import { playSfx, unlockAudioOnGesture } from './audio.js';
import { spawnConfettiPreset } from './fx.js';
import { getCarWearTier } from './cars3d.js';
import { mountDriverCarPreview, unmountDriverCarPreview } from './preview3d.js';
import {
  openFineDocumentModal,
  openPayAllFinesModal,
  isFineDocumentOpen,
  isFineOverdue,
  isDriverSuspendedByFines,
  getUnpaidFinesForDriver,
  getTotalUnpaidFinesAmount,
  getTotalUnpaidFinePenaltiesAmount,
  calculateDriverFineChance,
  getLawyerStatus,
  payAllFinesInstant
} from './fines.js';

let consoleDirty = true;
let hudDirty = true;
let hudDirtyCooldownSec = 0;
let hudTickerSec = 0;
let toastTimeoutId = null;
let toastActive = false;
let luckySpinAngleDeg = 0;
let luckySpinResultInfo = null;
let dailyToastTimerId = null;
let lastNitroUsedAtMs = Date.now();
let idleWithOrdersSec = 0;
let smartHintAccSec = 10;
const smartHintLastShownMs = Object.create(null);
let lastHudPodBottomPx = -1;
let lastHudBannerTopPx = -1;
let hudLayoutRafPending = false;
let mobileDockMenuOpen = false;
let cachedLeaderboard = { loading: false, loaded: false, available: false, mode: 'global', reason: '', entries: [], userRank: null };
let lastConsoleKey = '';
let lastConsoleHeadHtml = '';
let lastConsoleTabsHtml = '';
let lastConsoleBodyHtml = '';
let consoleRenderRafId = 0;
let pointerDownInConsole = false;
let moneyClickCount = 0;
let moneyLastClickTs = 0;
let cheatKeyBuf = '';
let lastEcoBannerKey = '';
let lastEcoBannerSec = -1;
let lastEcoBannerPct = -1;
let lastIncidentKey = '';
let lastIncidentSec = -1;
let lastIncidentPct = -1;
let lastRaiseKey = '';
let lastRaiseSec = -1;
let lastRaisePct = -1;
let driverFilter = 'all';
let fleetClassFilter = 'all';
let marketClassFilter = 'all';
let openPostDetailRoleId = null;
const hudHtmlCache = Object.create(null);

const EQUIPMENT_PREVIEW_IDS = new Set([
  'fuel_station', 'car_wash', 'workshop', 'tire_center',
  'ev_supercharger', 'dispatch_hub', 'park_hq'
]);
const ORDER_CLASS_PREVIEW_IDS = new Set(['economy', 'comfort', 'business', 'electro', 'heli']);
let exclusiveRevealPhaseTimer = null;

function exclStyleAttr(carOrModel) {
  const t = getExclusiveTheme(carOrModel);
  return `style="--excl-a:${t.a};--excl-b:${t.b};--excl-c:${t.c};--excl-glow:${t.glow};"`;
}

function getExclusiveSourceLabel(src) {
  if (src === 'daily_7') return L('Награда: День 7', 'Reward: Day 7');
  return L('Колесо удачи', 'Lucky Wheel');
}

function getExclusiveModelStatChips(tpl, stars = 1) {
  if (!tpl) return [];
  const starMult = 1 + (Math.max(1, stars) - 1) * 0.25;
  const out = [];
  if (tpl.capacity) out.push({ text: `${tpl.capacity} ${L('мест', 'seats')}` });
  if (tpl.fareMult) out.push({ cls: 'good', text: `×${(tpl.fareMult * starMult).toFixed(2)}` });
  if (tpl.isEv) out.push({ cls: 'good', text: '⚡ EV' });
  if (tpl.speedBonusPct) out.push({ cls: 'amber', text: `+${tpl.speedBonusPct}% ${L('скор.', 'spd')}` });
  if (tpl.tipBonusPct) out.push({ cls: 'amber', text: `+${tpl.tipBonusPct}% ${L('чай', 'tips')}` });
  if (tpl.wearMult && tpl.wearMult < 1) out.push({ cls: 'good', text: `−${Math.round((1 - tpl.wearMult) * 100)}% ${L('износ', 'wear')}` });
  return out;
}

export function showNextExclusiveReveal() {
  const st = getState();
  if (st.runtime.activeExclusiveReveal || !st.runtime.exclusiveRevealQueue?.length) return;
  const drop = st.runtime.exclusiveRevealQueue.shift();
  st.runtime.activeExclusiveReveal = drop;
  renderExclusiveRevealOverlay('tease');
  playSfx('exclusive_drop');
  if (exclusiveRevealPhaseTimer) clearTimeout(exclusiveRevealPhaseTimer);
  exclusiveRevealPhaseTimer = setTimeout(() => {
    exclusiveRevealPhaseTimer = null;
    if (!getState().runtime.activeExclusiveReveal) return;
    renderExclusiveRevealOverlay('reveal');
    const t = getExclusiveTheme(drop.model || drop.car);
    spawnConfettiPreset('confetti_exclusive_drop', { x: window.innerWidth * 0.5, y: window.innerHeight * 0.44 }, { theme: t });
  }, 2100);
}

export function closeExclusiveRevealOverlay({ focusCity = false } = {}) {
  if (exclusiveRevealPhaseTimer) {
    clearTimeout(exclusiveRevealPhaseTimer);
    exclusiveRevealPhaseTimer = null;
  }
  const st = getState();
  const prev = st.runtime.activeExclusiveReveal;
  st.runtime.activeExclusiveReveal = null;
  unmountDriverCarPreview();
  const el = document.getElementById('exclusive-reveal-overlay');
  if (el) {
    el.style.display = 'none';
    el.innerHTML = '';
  }
  syncModalBodyClass();
  if (focusCity && prev?.car?.id) {
    setActiveModal(null);
    st.runtime.dailyRewardsOpen = false;
    st.runtime.luckySpinOpen = false;
    renderDailyRewardsOverlay();
    renderLuckySpinOverlay();
    if (prev.cityId && prev.cityId !== st.activeCityId) {
      const sw = switchActiveCity(prev.cityId);
      if (!sw.ok) showToast(sw.reason, 'warn');
    }
    focusCameraOnCar(prev.car.id);
  } else if (st.runtime.exclusiveRevealQueue?.length > 0) {
    setTimeout(showNextExclusiveReveal, 180);
  }
}

export function renderExclusiveRevealOverlay(phase = 'reveal') {
  const el = document.getElementById('exclusive-reveal-overlay');
  if (!el) return;
  const drop = getState().runtime.activeExclusiveReveal;
  if (!drop) {
    el.style.display = 'none';
    el.innerHTML = '';
    syncModalBodyClass();
    return;
  }
  syncModalBodyClass();
  const model = drop.model || CONFIG.CARS.CATALOG.find((m) => m.key === drop.car?.modelKey);
  const theme = getExclusiveTheme(model || drop.car);
  const name = model ? L(model.ru, model.en) : getCarDisplayName(drop.car);
  const stars = drop.stars || 1;
  const isTease = phase === 'tease';
  const modeBadge = drop.mode === 'compensation'
    ? L('КОМПЕНСАЦИЯ', 'MAX COMPENSATION')
    : drop.mode === 'star_up'
      ? L(`АПГРЕЙД ★${stars}!`, `STAR UP ★${stars}!`)
      : L('НОВАЯ МОДЕЛЬ', 'NEW MODEL');
  const stageHtml = isTease
    ? `<div class="excl-reveal-tease">
         <div class="excl-reveal-sil-wrap">${previewImg(`cars/${model?.key || 'excl_aether_gtx'}.webp`, '?', 'preview-thumb--reveal excl-silhouette')}</div>
         <div class="excl-reveal-q">?</div>
       </div>
       <div class="excl-reveal-bar"><span></span></div>`
    : `<div id="excl-reveal-3d-host" class="excl-reveal-3d-host"></div>`;

  el.style.display = 'flex';
  el.innerHTML = `
    <div class="excl-reveal-aurora" ${exclStyleAttr(model || drop.car)}></div>
    <section class="excl-reveal-card ${isTease ? 'is-tease' : 'is-revealed'}" role="dialog" aria-modal="true" aria-label="${L('Эксклюзивное авто', 'Exclusive Car')}" ${exclStyleAttr(model || drop.car)}>
      <div class="excl-reveal-ribbon">★ ${model?.wheelOnly ? L('ЭКСКЛЮЗИВ КОЛЕСА', 'WHEEL EXCLUSIVE') : L('ЭКСКЛЮЗИВ', 'EXCLUSIVE')}</div>
      <div class="excl-reveal-mode">${modeBadge} · ${escapeHtml(getExclusiveSourceLabel(drop.source))}</div>
      ${stageHtml}
      <h2 class="excl-reveal-title">${isTease ? L('Раскрытие...', 'Revealing...') : escapeHtml(name)}</h2>
      ${!isTease ? `
        <div class="excl-stars">${'★'.repeat(stars)}${'☆'.repeat(Math.max(0, 3 - stars))}</div>
        ${chipsHtml(getExclusiveModelStatChips(model, stars))}
        ${drop.mode === 'compensation' && drop.cashCompensation > 0 ? `<div class="excl-comp-pill">+${formatRubles(drop.cashCompensation)} + 2× (15${L('м', 'm')})</div>` : ''}
        <div class="btn-row" style="width:100%;margin-top:10px;">
          ${drop.car?.id ? `<button class="btn ghost" style="flex:1" data-action="excl-reveal-show-city">${svgIcon('radar', 14)} <span>${L('Показать в городе', 'Show in City')}</span></button>` : ''}
          <button class="btn amber" style="flex:1" data-action="excl-reveal-close">★ ${L('Забрать', 'Claim')}</button>
        </div>
      ` : ''}
    </section>
  `;
  if (!isTease) {
    const host = el.querySelector('#excl-reveal-3d-host');
    if (host && (drop.car || model)) {
      mountDriverCarPreview(host, drop.car || model, { exclusiveAccent: theme.a });
    }
  }
}

function previewImg(relPath, alt = '', cls = '') {
  return `<div class="preview-thumb${cls ? ` ${cls}` : ''}"><img src="./assets/previews/${relPath}" alt="${escapeHtml(alt)}" decoding="async" /></div>`;
}

function getCarPreviewPath(carOrKey, forceUsed = false) {
  const key = typeof carOrKey === 'string' ? carOrKey : carOrKey?.modelKey;
  if (!key) return 'cars/econ_crown_cab.webp';
  const cat = CONFIG.CARS.CATALOG.find((m) => m.key === key);
  const isHeli = cat?.carClass === 'heli' || (typeof carOrKey === 'object' && isHelicopter(carOrKey));
  if (!isHeli && (forceUsed || (typeof carOrKey === 'object' && getCarWearTier(carOrKey) >= 2))) {
    return `cars/${key}_used.webp`;
  }
  return `cars/${key}.webp`;
}

function getCityPreviewSrc(cityId) {
  return `./assets/previews/cities/${cityId}.webp`;
}

function getCarSeatsAndBodyLabel(carOrCat) {
  const key = typeof carOrCat === 'string' ? carOrCat : carOrCat?.modelKey || carOrCat?.key;
  const cat = CONFIG.CARS.CATALOG.find((m) => m.key === key) || (typeof carOrCat === 'object' ? carOrCat : null);
  const style = cat?.bodyStyle || '';
  if (style === 'helicopter_vip') return L('6 мест', '6 seats');
  if (style === 'helicopter') return L('3 места', '3 seats');
  if (style === 'minivan_vip') return L('7 мест', '7 seats');
  if (style === 'luxury_suv' || style === 'crossover' || style === 'crossover_ev' || style === 'crossover_ev_lux') return L('5 мест · Внедорожн.', '5 seats · SUV');
  if (style === 'wagon') return L('5 мест · Унив.', '5 seats · Wagon');
  if (style === 'excl_limo') return L('6 мест · Лимузин', '6 seats · Limo');
  if (style === 'excl_6x6') return L('7 мест · 6×6 VIP', '7 seats · 6×6 VIP');
  if (style === 'excl_hypercar') return L('2 места · Гиперкар', '2 seats · Hypercar');
  if (style === 'excl_spyder') return L('2 места · Кабриолет', '2 seats · Roadster');
  if (style === 'excl_shuttle') return L('5 мест · Шаттл', '5 seats · Shuttle');
  if (cat?.isAutonomous) return L('4 места · ИИ', '4 seats · AI');
  return L('4 места', '4 seats');
}

function getCarClassBonusBadge(carClass, modelKeyOrTpl = null) {
  const econRate = Math.max(1, CONFIG.ORDERS.CLASSES?.economy?.baseFarePerKm || 24);
  const ordCls = CONFIG.ORDERS.CLASSES?.[carClass];
  if (!ordCls) return null;
  const tpl = typeof modelKeyOrTpl === 'string'
    ? CONFIG.CARS.CATALOG.find((m) => m.key === modelKeyOrTpl)
    : modelKeyOrTpl;
  const modelMult = tpl?.fareMult && carClass !== 'exclusive' ? tpl.fareMult : 1.0;
  const ratio = (ordCls.baseFarePerKm / econRate) * modelMult;
  if (ratio <= 1.01) return { text: L('Тариф ×1.00', 'Fare ×1.00') };
  const bonusPct = Math.round((ratio - 1) * 100);
  return { cls: 'good', text: L(`Тариф ×${ratio.toFixed(2)} (+${bonusPct}%)`, `Fare ×${ratio.toFixed(2)} (+${bonusPct}%)`) };
}

function carMatchesClassFilter(carOrClass, filterId, carObj = null) {
  if (filterId === 'all') return true;
  if (filterId === 'needs_service') {
    if (!carObj) return true;
    const reqTire = getRequiredTireTypeForSeason(getState().gameTime.seasonIndex);
    const wrongTire = !isHelicopter(carObj) && carObj.tires?.type !== reqTire;
    return Boolean(carObj.isBroken || wrongTire || carObj.fuel < 45 || carObj.cleanliness < 62 || carObj.condition < 64);
  }
  if (filterId === 'exclusive') return isExclusiveCar(carObj || carOrClass);
  return carOrClass === filterId;
}

function buildClassFilterBarHtml(active, items, actionName, { showNeedsService = false, needsCount = 0, exclusiveCount = 0, showExclusive = true } = {}) {
  const req = [
    { id: 'all', label: L('Все', 'All'), count: items.length },
    ...(showExclusive ? [{ id: 'exclusive', label: L('★ Эксклюзив', '★ Exclusive'), count: exclusiveCount }] : []),
    { id: 'economy', label: L('Эконом', 'Economy'), count: items.filter((c) => c === 'economy').length },
    { id: 'comfort', label: L('Комфорт', 'Comfort'), count: items.filter((c) => c === 'comfort').length },
    { id: 'business', label: L('Бизнес', 'Business'), count: items.filter((c) => c === 'business').length },
    { id: 'electro', label: L('Электро EV', 'Electro EV'), count: items.filter((c) => c === 'electro').length },
    { id: 'heli', label: L('Вертолёты', 'Choppers'), count: items.filter((c) => c === 'heli').length }
  ];
  if (showNeedsService) {
    req.push({ id: 'needs_service', label: L('Нужно ТО', 'Needs Care'), count: needsCount });
  }
  const chips = req
    .map((r) => `<button class="drv-filter-chip class-filter-chip ${active === r.id ? 'active' : ''} ${r.id === 'exclusive' ? 'is-exclusive-chip' : ''} ${r.id === 'needs_service' && r.count > 0 ? 'warn' : ''}" data-action="${actionName}" data-filter="${r.id}">${r.label} (${r.count})</button>`)
    .join('');
  return `<div class="class-filter-bar" role="tablist" aria-label="${L('Фильтр по классам', 'Filter by class')}">${chips}</div>`;
}

function syncModalBodyClass() {
  if (typeof document === 'undefined') return false;
  const st = getState();
  const rt = st.runtime || {};
  const hasModal = Boolean(
    rt.activeModal ||
    rt.mainMenuOpen ||
    rt.daySummaryReport ||
    rt.pendingWaybillId ||
    rt.activeMiniGame ||
    rt.namingModalMode ||
    rt.pendingZeroMoneyOffer ||
    rt.tutorialOpen ||
    rt.stateMapOpen ||
    rt.settingsOpen ||
    rt.leaderboardOpen ||
    rt.dailyRewardsOpen ||
    rt.luckySpinOpen ||
    rt.activeExclusiveReveal ||
    rt.pendingOfflineOffer ||
    isFineDocumentOpen()
  );
  document.body.classList.toggle('has-open-modal', hasModal);
  return hasModal;
}

function getEquipmentPreviewPath(zoneId) {
  return `equipment/${EQUIPMENT_PREVIEW_IDS.has(zoneId) ? zoneId : 'park_hq'}.webp`;
}

function setHtmlIfChanged(el, cacheKey, html) {
  if (!el) return;
  if (hudHtmlCache[cacheKey] === html) return;
  hudHtmlCache[cacheKey] = html;
  el.innerHTML = emojizeToSvg(html);
}

function isLeaderboardUiVisible() {
  if (getPlatformDriver() !== 'playgama') return true;
  const mode = getLeaderboardMode();
  return mode === 'in_game' || mode === 'native_popup';
}

function buildOrderQuickFixBtnHtml(check, ord) {
  const qf = check?.quickFix;
  if (!qf) return `<div class="card-sub">${escapeHtml(check?.reason || '')}</div>`;
  const priceTag = qf.cost ? ` (${formatShortRubles(qf.cost)})` : '';
  return `<button class="btn ghost full" data-action="quick-fix-order" data-fix-kind="${escapeHtml(qf.kind)}" data-car-id="${escapeHtml(qf.carId || '')}" data-car-key="${escapeHtml(qf.carKey || '')}" data-order-class="${escapeHtml(ord?.orderClass || '')}">${escapeHtml(qf.label || check.reason)}${priceTag}</button>`;
}

function buildShortfallAdBtnHtml(price) {
  if (!isRewardedAdSupported()) return '';
  const st = getState();
  const cost = Math.max(0, Number(price) || 0);
  const short = cost - Math.max(0, Number(st.money) || 0);
  const maxRatio = CONFIG.PROGRESSION?.SHORTFALL_AD_MAX_RATIO ?? 0.45;
  if (short <= 0 || cost <= 0 || short / cost > maxRatio) return '';
  return `<button class="btn emerald full" style="margin-top:5px;" data-action="ad-shortfall-cash" data-amount="${Math.ceil(short)}">${svgIcon('video', 13)} <span>+${formatShortRubles(short)} (${L('Видео', 'Ad')})</span></button>`;
}

export function renderOfflineEarningsOverlay() {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('offline-earnings-overlay');
  const offer = getState().runtime?.pendingOfflineOffer;
  if (!offer || !(offer.amount > 0)) {
    if (el) {
      el.style.display = 'none';
      el.innerHTML = '';
    }
    syncModalBodyClass();
    return;
  }
  syncModalBodyClass();
  if (!el) {
    el = document.createElement('div');
    el.id = 'offline-earnings-overlay';
    el.className = 'waybill-overlay';
    document.body.appendChild(el);
  }
  const mins = Math.max(1, Math.floor((offer.elapsedSec || 0) / 60));
  const hrs = Math.floor(mins / 60);
  const timeLbl = hrs > 0 ? `${hrs}${L('ч', 'h')} ${mins % 60}${L('м', 'm')}` : `${mins}${L('м', 'm')}`;
  el.style.display = 'flex';
  el.innerHTML = `
    <div class="waybill-card" role="dialog" aria-modal="true" aria-labelledby="off-title">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${L('С ВОЗВРАЩЕНИЕМ!', 'WELCOME BACK!')}</div>
          <h3 id="off-title">💰 ${L(`Офлайн-доход за ${timeLbl}`, `Offline Earnings (${timeLbl})`)}</h3>
        </div>
      </div>
      <div class="waybill-body">
        <div class="game-card accent" style="text-align:center;">
          ${previewImg('misc/safe_vault.webp', L('Сейф таксопарка', 'Park Vault'), 'preview-thumb--vault')}
          <div style="font-size:28px;font-weight:800;color:#4ade80;">+${formatRubles(offer.amount)}</div>
          <div class="card-sub">${L(`Водители работали в ${offer.activeParks} парк(ах) (50% эфф.)`, `Drivers ran ${offer.activeParks} city park(s) at 50% efficiency`)}</div>
        </div>
        <div class="btn-row">
          <button class="btn amber" style="flex:1" data-action="claim-offline">${L('Забрать', 'Claim')} ${formatShortRubles(offer.amount)}</button>
          ${isRewardedAdSupported() ? `<button class="btn emerald" style="flex:1" data-action="claim-offline-2x">${svgIcon('video', 15)} <span>${L('Забрать ×2 (Видео)', 'Claim ×2 (Video)')}</span></button>` : ''}
        </div>
      </div>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatOrderRoute(ord) {
  if (!ord) return '';
  const from = ord.fromRu && ord.fromEn ? L(ord.fromRu, ord.fromEn) : ord.from;
  const to = ord.toRu && ord.toEn ? L(ord.toRu, ord.toEn) : ord.to;
  return `${escapeHtml(from)} → ${escapeHtml(to)}`;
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

function formatShortRubles(val) {
  const n = Math.round(Number(val) || 0);
  const sym = getCurrencySymbol();
  if (n >= 1000000) {
    const m = n / 1000000;
    return `${sym}${Number.isInteger(m) ? m : m.toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (n >= 1000) {
    const k = n / 1000;
    return `${sym}${Number.isInteger(k) ? k : k.toFixed(0)}${L('К', 'K')}`;
  }
  return `${sym}${n}`;
}

function formatDurationCompact(sec) {
  const total = Math.max(1, Math.ceil(Number(sec) || 0));
  if (total < 60) return `${total}${L('с', 's')}`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}${L('м', 'm')} ${String(s).padStart(2, '0')}${L('с', 's')}`;
}

function formatBuildSkipBtnText(skipInfo) {
  if (!skipInfo || skipInfo.required <= 1) {
    return L('Завершить стройку (Видео)', 'Finish Now (Ad)');
  }
  return `${L('Ускорить (Видео', 'Skip Build (Ad')} ${skipInfo.watched}/${skipInfo.required})`;
}

function buildCarTireSwapButtonHtml(car, reqTire, tireStock, { full = false } = {}) {
  if (!car || isHelicopter(car)) return '';
  if (car.tirePenaltyBreakdown) {
    return `<button class="btn ghost${full ? ' full' : ''}" disabled>${svgIcon('tire', 14)} <span>${L('Штраф СТО', 'Tire Lock')}</span></button>`;
  }
  if (
    car.serviceTask?.type === 'tire_change' &&
    car.serviceTask?.arrivedAtBay &&
    (car.status === 'awaiting_manual' || car.serviceTask.pausedWorkerAway)
  ) {
    return `<button class="btn amber${full ? ' full' : ''}" data-action="open-bay-minigame" data-car-id="${car.id}">${svgIcon('tire', 14)} <span>${L('Переобуть вручную', 'Swap Tires Now')}</span></button>`;
  }
  if (car.serviceTask?.type === 'tire_change') {
    return `<button class="btn ghost${full ? ' full' : ''}" disabled>${svgIcon('tire', 14)} <span>${L('Переобувается...', 'Swapping...')}</span></button>`;
  }
  const wrongTire = car.tires?.type !== reqTire;
  const targetTire = wrongTire ? reqTire : (car.tires?.type === 'winter' ? 'summer' : 'winter');
  const ownedSet = Boolean(car.ownedTireSets?.[targetTire] && (car.tires?.condition ?? 100) >= 50);
  const btnLbl = targetTire === 'winter'
    ? L('Переобуть на зимние', 'Swap to Winter')
    : L('Переобуть на летние', 'Swap to Summer');
  const stockTag = ownedSet ? L('Свои', 'Owned') : L(`${tireStock} кмп`, `${tireStock} st`);
  return `<button class="btn ${wrongTire ? 'amber' : 'ghost'}${full ? ' full' : ''}" data-action="send-car-bay" data-car-id="${car.id}" data-service="tire_change" data-tire="${targetTire}">${svgIcon('tire', 14)} <span>${btnLbl} (${stockTag})</span></button>`;
}

function chipsHtml(items = []) {
  if (!items || items.length === 0) return '';
  return `<div class="ui-chips-row">${items.filter(Boolean).map((it) => {
    const cls = typeof it === 'object' ? (it.cls || '') : '';
    const txt = typeof it === 'object' ? it.text : it;
    return `<span class="stat-chip ${cls}">${escapeHtml(txt)}</span>`;
  }).join('')}</div>`;
}

function getZonePreviewChips(zCfg, lvl = 1) {
  if (!zCfg) return [];
  const res = [];
  if (zCfg.demandBonus?.[lvl]) res.push({ cls: 'good', text: `📈 +${Math.round(zCfg.demandBonus[lvl] * 100)}%` });
  if (zCfg.vipBonus?.[lvl]) res.push({ cls: 'amber', text: `👑 +${Math.round(zCfg.vipBonus[lvl] * 100)}% VIP` });
  if (zCfg.fareBonusHighClass?.[lvl]) res.push({ cls: 'good', text: `💎 +${Math.round(zCfg.fareBonusHighClass[lvl] * 100)}% ${L('чек', 'fare')}` });
  if (zCfg.hourlyPassiveIncome?.[lvl]) res.push({ cls: 'good', text: `💰 +${formatShortRubles(zCfg.hourlyPassiveIncome[lvl])}/${L('ч', 'h')}` });
  if (zCfg.clientsPerHour?.[lvl]) res.push({ cls: 'good', text: `🛍️ ${zCfg.clientsPerHour[lvl]}/${L('ч', 'h')}` });
  if (zCfg.trafficBonus?.[lvl]) res.push({ cls: 'good', text: `🎈 +${Math.round(zCfg.trafficBonus[lvl] * 100)}% ${L('трафик', 'traffic')}` });
  if (zCfg.cafeBonus?.[lvl]) res.push({ cls: 'good', text: `☕ +${Math.round(zCfg.cafeBonus[lvl] * 100)}%` });
  if (zCfg.restSpeed?.[lvl]) res.push({ cls: 'good', text: `☕ ${L('Отдых', 'Rest')} ×${zCfg.restSpeed[lvl]}` });
  if (zCfg.discountByLevel?.[lvl]) res.push({ cls: 'good', text: `🏷️ −${Math.round(zCfg.discountByLevel[lvl] * 100)}%` });
  if (zCfg.capMult?.[lvl] && zCfg.capMult[lvl] > 1) res.push({ cls: 'good', text: `📦 ×${zCfg.capMult[lvl]}` });
  if (zCfg.solarKwhPerHour?.[lvl]) res.push({ cls: 'good', text: `⚡ +${zCfg.solarKwhPerHour[lvl]} ${L('кВт/ч', 'kWh/h')}` });
  if (zCfg.fineReduction?.[lvl]) res.push({ cls: 'good', text: `🛡️ −${Math.round(zCfg.fineReduction[lvl] * 100)}% ${L('штр.', 'fines')}` });
  if (zCfg.upkeepDiscount?.[lvl]) res.push({ cls: 'good', text: `⚖️ −${Math.round(zCfg.upkeepDiscount[lvl] * 100)}% ${L('сод.', 'upkeep')}` });
  if (zCfg.staminaBonus?.[lvl]) res.push({ cls: 'good', text: `❤️ +${Math.round(zCfg.staminaBonus[lvl] * 100)}%` });
  if (zCfg.deliverySpeedMult?.[lvl] && zCfg.deliverySpeedMult[lvl] < 1) res.push({ cls: 'good', text: `🚛 −${Math.round((1 - zCfg.deliverySpeedMult[lvl]) * 100)}%` });
  if (zCfg.suspWearMult?.[lvl] && zCfg.suspWearMult[lvl] < 1) res.push({ cls: 'good', text: `🚜 −${Math.round((1 - zCfg.suspWearMult[lvl]) * 100)}%` });
  if (zCfg.dirtMult?.[lvl] && zCfg.dirtMult[lvl] < 1) res.push({ cls: 'good', text: `✨ −${Math.round((1 - zCfg.dirtMult[lvl]) * 100)}% ${L('грязи', 'dirt')}` });
  if (zCfg.baysByLevel?.[lvl]) res.push({ text: `🔧 ${zCfg.baysByLevel[lvl]} ${L('пост.', 'bays')}` });
  if (zCfg.staffRole) res.push({ cls: 'amber', text: L('👤 Смена', '👤 Shift') });
  if ((zCfg.minCityTier || 1) > 1) res.push({ text: `🏙️ ${L('Тир', 'Tier')} ${zCfg.minCityTier}+` });
  return res.slice(0, 4);
}

function syncHudBannerTopOffset() {
  if (typeof document === 'undefined') return;
  const pod = document.getElementById('telemetry-pod');
  const podRect = pod?.getBoundingClientRect();
  const dockEl = document.getElementById('cockpit-dock');
  const dockRect = dockEl?.getBoundingClientRect();
  if (podRect && podRect.width > 80 && typeof window !== 'undefined' && window.innerWidth > 640 && window.innerHeight > 500) {
    document.documentElement.style.setProperty('--hud-pod-w', `${Math.ceil(podRect.width)}px`);
  }
  if (dockRect && dockRect.width > 80) {
    document.documentElement.style.setProperty('--cockpit-dock-w', `${Math.ceil(dockRect.width)}px`);
  }
  const podBottom = Math.max(46, Math.ceil((podRect ? podRect.bottom : 58) + 6));
  if (podBottom !== lastHudPodBottomPx) {
    lastHudPodBottomPx = podBottom;
    document.documentElement.style.setProperty('--hud-pod-bottom', `${podBottom}px`);
  }
  let anchorBottom = podRect ? podRect.bottom : 58;
  if (typeof window !== 'undefined' && window.innerWidth <= 860 && window.innerHeight > 520) {
    const feed = document.getElementById('dispatch-feed');
    const feedRect = feed?.getBoundingClientRect();
    if (feedRect && feedRect.height > 0) {
      anchorBottom = Math.max(anchorBottom, feedRect.bottom);
    }
  }
  const nextTop = Math.max(64, Math.ceil(anchorBottom + 8));
  if (nextTop !== lastHudBannerTopPx) {
    lastHudBannerTopPx = nextTop;
    document.documentElement.style.setProperty('--hud-banner-top', `${nextTop}px`);
  }
}

function scheduleHudOffsetSync() {
  syncHudBannerTopOffset();
  if (!hudLayoutRafPending && typeof requestAnimationFrame === 'function') {
    hudLayoutRafPending = true;
    requestAnimationFrame(() => {
      hudLayoutRafPending = false;
      syncHudBannerTopOffset();
    });
  }
}

function setMobileDockMenuOpen(open) {
  mobileDockMenuOpen = Boolean(open);
  if (typeof document === 'undefined') return;
  const drawer = document.getElementById('mobile-dock-drawer');
  if (drawer) drawer.classList.toggle('open', mobileDockMenuOpen);
  const toggleBtn = document.querySelector('#cockpit-dock .dock-menu-toggle');
  if (toggleBtn) {
    toggleBtn.classList.toggle('active', mobileDockMenuOpen);
    toggleBtn.setAttribute('aria-expanded', String(mobileDockMenuOpen));
  }
}

function ensureTelemetryPodShell(pod) {
  if (!pod || pod.dataset.shellReady === '1') return;
  pod.dataset.shellReady = '1';
  pod.innerHTML = `
    <div class="telemetry-pod-chrome" aria-hidden="true"><div class="checker-strip"></div></div>
    <div class="telemetry-inner telemetry-compact">
      <div class="meter-block meter-money-btn" data-pod-slot="money" data-action="money-pill-click"></div>
      <div class="meter-block meter-rating-slot" data-pod-slot="rating"></div>
      <div class="meter-block meter-clock" data-pod-slot="clock"></div>
      <div class="gearbox-controls" role="group" data-pod-slot="gearbox"></div>
    </div>
  `;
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
  if (state.runtime?.activeMiniGame || state.runtime?.guidedTutorial?.active || hasBlockingOverlay) return null;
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
  if (nowMs >= (state.runtime?.snoozedBgCityAlertUntilMs || 0) && getInactiveCitiesAlerts().length > 0) {
    return 'bg_city_alert';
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

export function showToast(message, kind = 'good', { position = 'top', durationMs = null } = {}) {
  const el = document.getElementById('toast-banner');
  if (!el) return;
  const st = getState();
  const hasBlocking = Boolean(st.runtime.daySummaryReport || st.runtime.mainMenuOpen || st.runtime.settingsOpen || st.runtime.menuPopoverOpen);
  if (hasBlocking) {
    toastActive = false;
    el.classList.remove('visible');
    return;
  }
  const clean = String(message || '').trim();
  const isCompact = typeof window !== 'undefined' && (window.innerWidth <= 900 || window.innerHeight <= 520);
  const ttl = durationMs ?? (isCompact ? 2200 : (CONFIG.NOTIFICATIONS.TOAST_DURATION_MS || 2600));
  toastActive = true;
  if (position !== 'bottom') renderTopNotifications();
  el.textContent = clean;
  el.className = `toast-banner visible ${kind}${position === 'bottom' ? ' toast-banner--bottom' : ''}`;
  if (toastTimeoutId) clearTimeout(toastTimeoutId);
  toastTimeoutId = setTimeout(() => {
    toastActive = false;
    el.classList.remove('visible', 'toast-banner--bottom');
    renderTopNotifications();
  }, ttl);
}

export function renderTopNotifications() {
  const state = getState();
  const hasBlockingOverlay = syncModalBodyClass();
  const wrongCount = countCarsWithWrongSeasonTires();
  const hrsLeft = getHoursUntilNextTireSeasonChange(state.gameTime);
  const slot = resolveActiveTopNotificationSlot(state, {
    toastActive,
    hasBlockingOverlay,
    wrongCount,
    hrsLeft,
    nowMs: Date.now()
  });
  const slotChanged = state.runtime.activeTopNotification !== slot;
  state.runtime.activeTopNotification = slot;
  if (slotChanged || lastHudBannerTopPx < 0) {
    syncHudBannerTopOffset();
  }
  if (hasBlockingOverlay && toastActive) {
    toastActive = false;
    document.getElementById('toast-banner')?.classList.remove('visible');
  }

  // 1. Экономический баннер (компактная 2-строчная карточка, на тике обновляется только таймер)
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
        const goSub = banner.actionTab === 'warehouse' ? 'supply' : 'empire';
        const goSubTab = banner.actionTab === 'warehouse' ? 'warehouse' : 'pricing';

        ecoEl.className = `economy-event-banner visible scope-${banner.scope} kind-${banner.kind}`;
        ecoEl.innerHTML = `
          <div class="eco-banner-pill eco-banner-card-v2">
            <div class="eco-banner-row-top">
              <span class="eco-pill-title">${banner.icon} <strong>${escapeHtml(L(banner.ru, banner.en))}</strong> <span class="eco-sep">·</span> <span class="eco-timer-sec">${remSec}${L('с', 's')}</span></span>
              <button type="button" class="eco-close-btn" data-action="dismiss-economy-banner" aria-label="${L('Закрыть', 'Close')}">×</button>
            </div>
            <div class="eco-banner-row-bot">
              <div class="eco-chips-inline">${chipsHtml}</div>
              ${banner.actionTab !== 'warehouse'
                ? `<button type="button" class="btn amber eco-pill-btn" data-action="auto-adjust-prices">${L('Авто-цены', 'Auto Prices')}</button>`
                : `<button type="button" class="btn amber eco-pill-btn" data-action="open-hub" data-hub="${goSub}" data-sub="${goSubTab}">${L('Склад', 'Depot')}</button>`}
            </div>
            <div class="eco-timer-track"><div class="eco-timer-bar" style="width:${pct}%"></div></div>
          </div>
        `;
      }
    }
  }

  // 2. Предупреждение по шинам, заморозка агрегатора или алерт другого города
  const tireWarnEl = document.getElementById('tire-warning-banner');
  if (tireWarnEl) {
    let tireHtml = '';
    if (slot === 'aggregator_frozen') {
      tireHtml = `
        <div class="tire-alert-pill bad">
          <span class="eco-pill-title">${svgIcon('alert', 14)} <strong>${L('Агрегатор на паузе', 'Aggregator Frozen')}</strong></span>
          <div class="tire-alert-actions">
            <button type="button" class="btn amber eco-pill-btn" data-action="unfreeze-aggregator">−${formatShortRubles(CONFIG.DIRECTOR.UNFREEZE_FINE)}</button>
          </div>
        </div>
      `;
    } else if (slot === 'tire_wrong') {
      const reqTire = getRequiredTireTypeForSeason(state.gameTime.seasonIndex);
      const currentDesc = reqTire === 'winter'
        ? L(`${wrongCount} авто на летней резине`, `${wrongCount} cars need winter tires`)
        : L(`${wrongCount} авто на зимней резине`, `${wrongCount} cars need summer tires`);
      tireHtml = `
        <div class="tire-alert-pill warn">
          <span class="eco-pill-title">${svgIcon('tire', 14)} <strong>${currentDesc}</strong></span>
          <div class="tire-alert-actions">
            <button type="button" class="btn emerald eco-pill-btn" data-action="swap-all-tires">${L('Переобуть', 'Swap')}</button>
            <button type="button" class="eco-close-btn" data-action="snooze-tire-warning" aria-label="${L('Отложить', 'Snooze')}">×</button>
          </div>
        </div>
      `;
    } else if (slot === 'tire_soon') {
      const nextS = getCurrentSeasonConfig((state.gameTime.seasonIndex + 1) % 4);
      tireHtml = `
        <div class="tire-alert-pill info">
          <span class="eco-pill-title">${svgIcon('tire', 14)} <strong>${L(`${nextS.ru} через ${Math.ceil(hrsLeft)} ч`, `${nextS.en} in ${Math.ceil(hrsLeft)}h`)}</strong></span>
          <div class="tire-alert-actions">
            <button type="button" class="btn ghost eco-pill-btn" data-action="open-hub" data-hub="supply" data-sub="warehouse">${L('Склад', 'Depot')}</button>
            <button type="button" class="eco-close-btn" data-action="dismiss-tire-soon" aria-label="${L('Закрыть', 'Close')}">×</button>
          </div>
        </div>
      `;
    } else if (slot === 'bg_city_alert') {
      const topAlert = getInactiveCitiesAlerts()[0];
      if (topAlert) {
        const cityCfg = CONFIG.CITIES.find((c) => c.id === topAlert.cityId);
        const shortName = cityCfg ? L(cityCfg.shortRu || cityCfg.ru, cityCfg.shortEn || cityCfg.en) : topAlert.name;
        tireHtml = `
          <div class="tire-alert-pill warn">
            <span class="eco-pill-title">${svgIcon('alert', 14)} <strong>${escapeHtml(shortName)} · ${topAlert.efficiencyPct}% ${L('загрузки', 'load')}</strong></span>
            <div class="tire-alert-actions">
              <button type="button" class="btn amber eco-pill-btn" data-action="switch-city" data-city-id="${topAlert.cityId}">${L('Перейти', 'Open')}</button>
              <button type="button" class="eco-close-btn" data-action="snooze-bg-city-alert" aria-label="${L('Отложить', 'Snooze')}">×</button>
            </div>
          </div>
        `;
      }
    }
    setHtmlIfChanged(tireWarnEl, 'tireWarn', tireHtml);
  }

  // 3. Срочный инцидент директора (обновляем только таймер и полоску, не пересоздаём кнопки)
  const incEl = document.getElementById('incident-alert-banner');
  if (incEl) {
    const inc = slot === 'incident' ? state.director?.activeIncident : null;
    if (!inc) {
      if (lastIncidentKey !== '') {
        lastIncidentKey = '';
        lastIncidentSec = -1;
        lastIncidentPct = -1;
        incEl.innerHTML = '';
      }
    } else {
      const pct = Math.max(0, Math.min(100, Math.round((inc.remainingSec / Math.max(1, inc.totalSec)) * 100)));
      const remSec = Math.max(0, Math.ceil(inc.remainingSec));
      const key = `${inc.id || inc.ru}_${state.director.ignoredCount}_${getLang()}`;
      if (key === lastIncidentKey) {
        if (remSec !== lastIncidentSec) {
          lastIncidentSec = remSec;
          const secEl = incEl.querySelector('.eco-timer-sec');
          if (secEl) secEl.textContent = `${remSec}${L('с', 's')}`;
        }
        if (pct !== lastIncidentPct) {
          lastIncidentPct = pct;
          const barEl = incEl.querySelector('.stat-bar-fill');
          if (barEl) barEl.style.width = `${pct}%`;
        }
      } else {
        lastIncidentKey = key;
        lastIncidentSec = remSec;
        lastIncidentPct = pct;
        const btns = (Array.isArray(inc.choices) ? inc.choices : [])
          .map((c, idx) => `<button type="button" class="btn ${idx === 0 ? 'amber' : 'ghost'} eco-pill-btn" style="flex:1" data-action="resolve-incident" data-idx="${idx}">${escapeHtml(L(c.ru, c.en))}</button>`)
          .join('');
        incEl.innerHTML = `
          <div class="raise-alert-card incident">
            <div class="raise-alert-top">
              <strong>${svgIcon('alert', 14)} ${escapeHtml(L(inc.ru, inc.en))} · ${state.director.ignoredCount}/${CONFIG.DIRECTOR.MAX_IGNORED_BEFORE_FREEZE}</strong>
              <span class="pill bad eco-timer-sec">${remSec}${L('с', 's')}</span>
            </div>
            <div class="stat-bar-track"><div class="stat-bar-fill warn" style="width:${pct}%"></div></div>
            <div class="btn-row">${btns}</div>
          </div>
        `;
      }
    }
  }

  // 4. Требование повышения зарплаты (обновляем только таймер и полоску)
  const raiseEl = document.getElementById('raise-alert-banner');
  if (raiseEl) {
    const demand = slot === 'raise' ? (state.raiseDemands || [])[0] : null;
    if (!demand) {
      if (lastRaiseKey !== '') {
        lastRaiseKey = '';
        lastRaiseSec = -1;
        lastRaisePct = -1;
        raiseEl.innerHTML = '';
      }
    } else {
      const pct = Math.max(0, Math.min(100, Math.round((demand.remainingSec / Math.max(1, demand.totalSec)) * 100)));
      const remSec = Math.max(0, Math.ceil(demand.remainingSec));
      const key = `${demand.id}_${getLang()}`;
      if (key === lastRaiseKey) {
        if (remSec !== lastRaiseSec) {
          lastRaiseSec = remSec;
          const secEl = raiseEl.querySelector('.eco-timer-sec');
          if (secEl) secEl.textContent = `${remSec}${L('с', 's')}`;
        }
        if (pct !== lastRaisePct) {
          lastRaisePct = pct;
          const barEl = raiseEl.querySelector('.stat-bar-fill');
          if (barEl) barEl.style.width = `${pct}%`;
        }
      } else {
        lastRaiseKey = key;
        lastRaiseSec = remSec;
        lastRaisePct = pct;
        raiseEl.innerHTML = `
          <div class="raise-alert-card">
            <div class="raise-alert-top">
              <strong>${svgIcon('alert', 14)} ${escapeHtml(demand.name)} · +${demand.raisePct}%</strong>
              <span class="pill bad eco-timer-sec">${remSec}${L('с', 's')}</span>
            </div>
            <div class="stat-bar-track"><div class="stat-bar-fill bad" style="width:${pct}%"></div></div>
            <div class="btn-row">
              <button type="button" class="btn emerald eco-pill-btn" style="flex:1" data-action="accept-raise" data-id="${demand.id}">${L('Повысить', 'Approve')}</button>
              <button type="button" class="btn danger eco-pill-btn" data-action="reject-raise" data-id="${demand.id}">${L('Отказать', 'Decline')}</button>
            </div>
          </div>
        `;
      }
    }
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
  const isStarter = mode === 'starter';
  const currentName =
    isStarter && !state.hasNamedStarterPark
      ? L(cityCfg.defaultNameRu, cityCfg.defaultNameEn)
      : (park?.name || L(cityCfg.defaultNameRu, cityCfg.defaultNameEn));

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
    isRewardedAdSupported() &&
    state.runtime.pendingZeroMoneyOffer &&
    !state.runtime.mainMenuOpen &&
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
          <div class="mg-kicker">${L('ЭКСТРЕННАЯ СУБСИДИЯ ИНВЕСТОРА · БАЛАНС $0', 'INVESTOR BAILOUT · ZERO BALANCE')}</div>
          <h3 id="zm-title">${svgIcon('wallet', 18)} <span>${L('Касса таксопарка опустела ($0)!', 'Out of Cash ($0)!')}</span></h3>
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
          <div class="card-sub">${L(`Посмотрите короткую видео-рекламу и сразу получите +${formatRubles(grant)} на топливо, штрафы и работу парка.`, `Watch a short video ad to immediately receive ${formatRubles(grant)} for fuel, citations, and fleet operations.`)}</div>
        </div>
        <button class="btn ad-hero-cta full" data-action="claim-zero-money-ad">
          ${svgIcon('video', 17)} <span>${L(`Смотреть видео и забрать +${formatRubles(grant)}`, `Watch Video & Claim +${formatRubles(grant)}`)}</span>
        </button>
        <button class="btn ghost full zero-money-dismiss-btn" data-action="dismiss-zero-money-ad">
          ${L('Продолжить без бонуса', 'Continue Without Bonus')}
        </button>
      </div>
    </div>
  `;
}

// --- КРАТКОЕ СТАРТОВОЕ ОБУЧЕНИЕ (С ПРОПУСКОМ) ---

const TUTORIAL_STEPS = [
  {
    icon: 'taxi',
    ru: 'Заказы и Старт',
    en: 'Orders & Quick Start',
    textRu: 'Принимай заказы в правой рации 📻 и жми «Поехать ×1.5», чтобы сразу заработать первые деньги!',
    textEn: 'Accept calls in Dispatch Radio 📻 on the right or press Drive ×1.5 to earn fast!',
    tipsRu: [
      '⚡ Кнопки 1× / 2× / 4× ускоряют время.',
      '🎯 Карточка контракта сверху подсказывает следующий шаг.'
    ],
    tipsEn: [
      '⚡ Speed buttons 1× / 2× / 4× fast-forward simulation.',
      '🎯 Top contract card guides your next milestone.'
    ]
  },
  {
    icon: 'fuel',
    ru: 'Посты и Подмена',
    en: 'Service Bays',
    textRu: 'Машина обслуживается ТОЛЬКО после того, как подъедет на пост. Без сменщика кнопка сразу покажет «Заправить / Помыть / Починить».',
    textEn: 'Cars start service ONLY after pulling into a bay. Without a worker, click the bay action directly.',
    tipsRu: [
      '☕ Нанятый персонал сам обслуживает авто, кроме обеда и перекура.',
      '🛠️ Во время перерыва сотрудника жми «Подменить вручную».'
    ],
    tipsEn: [
      '☕ Hired workers automate bays unless on a break.',
      '🛠️ Cover manually whenever a worker steps away.'
    ]
  },
  {
    icon: 'radar',
    ru: 'Водители и Оператор',
    en: 'Drivers & Operator',
    textRu: 'Найми водителя в «👥 Люди», чтобы авто ездили сами. Для автоприёма заказов нужен Оператор.',
    textEn: 'Hire drivers in Staff to automate rides. Hire an Operator for auto-dispatch.',
    tipsRu: [
      '🔴 Важно: для Оператора сперва построй «📡 IT-Диспетчерская» на участке!',
      '☕ Отдых водителей начинается только на парковке после рейса.'
    ],
    tipsEn: [
      '🔴 Important: build "📡 IT Dispatch" on a lot before hiring an Operator!',
      '☕ Driver breaks begin only after parking at home bay.'
    ]
  },
  {
    icon: 'supply',
    ru: 'Склад и Цены',
    en: 'Supply & Tariffs',
    textRu: 'Следи за 7 датчиками внизу! Пополняй топливо и расходники со скидкой, а в «📈 Бизнес → Тарифы» есть кнопка «⚡ Авто-цены».',
    textEn: 'Watch the 7 bottom gauges! Buy cheap fuel surges and use ⚡ Auto-Price in Tariffs.',
    tipsRu: [
      '📄 Оплачивай штрафы ГИБДД (с подписью) или найми Юриста.',
      '🎈 Надувные зазывалы вдоль дороги ведут больше клиентов с трассы!'
    ],
    tipsEn: [
      '📄 Sign incoming traffic fines or hire a Lawyer in HQ.',
      '🎈 Inflatable tube-men pull highway traffic to shops & fuel plaza.'
    ]
  },
  {
    icon: 'empire',
    ru: 'Участки и Карта штата',
    en: 'Street Lots & State Map',
    textRu: 'Выкупай отдельные участки прямо на улицах и открывай новые локации по цепочке на Карте штата — от Трассы к Аэропорту!',
    textEn: 'Buy individual street lots across the city and unlock new State Map zones from Highway to Airport!',
    tipsRu: [
      '🏙️ Чем выше уровень локации — тем больше улиц, участков (4 → 16) и зданий!',
      '🏗️ Каждый новый город стартует с нуля со своим биомом.'
    ],
    tipsEn: [
      '🏙️ Higher-tier locations unlock mini-city streets, more lots (4 → 16) & buildings!',
      '🏗️ Each location starts fresh with its own unique biome.'
    ]
  }
];

export function renderStateMapOverlay() {
  const el = document.getElementById('state-map-overlay');
  if (!el) return;
  const state = getState();
  if (!state.runtime.stateMapOpen) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }

  syncCurrentParkFromState();
  const net = getNetworkSummary();
  const valuation = calculateParkValuation();
  const selId = state.runtime.selectedNetworkCityId || state.activeCityId;
  const selIdx = CONFIG.CITIES.findIndex((c) => c.id === selId);
  const selCfg = CONFIG.CITIES[Math.max(0, selIdx)] || CONFIG.CITIES[0];
  const selPark = state.parks?.[selCfg.id] || null;
  const isSelActive = selCfg.id === state.activeCityId;
  const netCars = getTotalNetworkCarsCount();
  const selUniqCfg = selCfg.uniqueZoneId ? CONFIG.ZONES[selCfg.uniqueZoneId] : null;

  // Координаты 8 точек штата (в SVG viewBox 0..640 x 0..380)
  const pts = CONFIG.CITIES.map((c) => ({
    cfg: c,
    x: Math.round((c.mapPos.x / 100) * 640),
    y: Math.round((c.mapPos.y / 100) * 380)
  }));

  // Highway chain (Suburbia -> Miami -> NYC -> London -> Tokyo -> Dubai) + hub feeder arcs
  const centerPt = pts[Math.min(4, Math.max(0, pts.length - 1))];
  const hubFeeders = pts
    .map((p, i) => (p && centerPt && i !== 4 && i !== 5 ? `M ${p.x} ${p.y} Q ${(p.x + centerPt.x) * 0.5} ${(p.y + centerPt.y) * 0.5 - 8} ${centerPt.x} ${centerPt.y}` : ''))
    .filter(Boolean);
  const hubSvg = hubFeeders.map((d) => `
    <path d="${d}" class="smap-road-casing dim" />
    <path d="${d}" class="smap-road-dash dim" />
  `).join('');

  const chainSvg = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5 - 10;
    const d = `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
    const opened = Boolean(state.parks?.[b.cfg.id]);
    const nextReach = Boolean(state.parks?.[a.cfg.id]) && !opened;
    chainSvg.push(`
      <path d="${d}" class="smap-road-casing ${opened ? 'opened' : nextReach ? 'next' : ''}" />
      <path d="${d}" class="smap-road-dash ${opened ? 'opened' : nextReach ? 'next' : ''}" />
    `);
  }

  const bgAlertsMap = new Map(getInactiveCitiesAlerts().map((a) => [a.cityId, a]));
  const totalVault = getTotalCityVault();

  const nodesHtml = pts.map(({ cfg: c }, idx) => {
    const park = state.parks?.[c.id];
    const isActive = c.id === state.activeCityId;
    const isSelected = c.id === selCfg.id;
    const prevUnlocked = idx === 0 || Boolean(state.parks?.[CONFIG.CITIES[idx - 1].id]);
    const alertInfo = bgAlertsMap.get(c.id);
    const badgeSub = park
      ? (isActive ? L('ЗДЕСЬ', 'ACTIVE') : alertInfo ? `⚠️ ${alertInfo.efficiencyPct}%` : L('СВОЙ', 'OPEN'))
      : prevUnlocked
        ? formatShortRubles(c.unlockCost)
        : `🔒 ${formatShortRubles(c.unlockCost)}`;
    const titleShort = park ? park.name : L(c.shortRu || c.ru, c.shortEn || c.en);

    return `
      <button
        class="state-node-btn ${park ? 'unlocked' : prevUnlocked ? 'next-unlock' : 'locked'} ${isActive ? 'active' : ''} ${isSelected ? 'selected' : ''} ${alertInfo ? 'has-alert' : ''}"
        style="left:${c.mapPos.x}%;top:${c.mapPos.y}%;"
        data-action="select-network-city"
        data-city-id="${c.id}"
      >
        <span class="state-node-circle" aria-hidden="true">${c.emoji || '📍'}${alertInfo ? '<span class="state-node-alert-tag" aria-hidden="true">!</span>' : ''}</span>
        <span class="state-node-label">${escapeHtml(titleShort)}</span>
        <span class="state-node-price">${escapeHtml(badgeSub)}</span>
      </button>
    `;
  }).join('');

  let footerHtml = '';
  if (selPark) {
    const ownLots = Object.entries(selPark.buildSlots || {}).filter(([id, s]) => getCityLotIds(selCfg).includes(id) && s?.owned).length;
    const totLots = getCityLotIds(selCfg).length;
    const bgStat = !isSelActive ? getParkPassiveStatus(selCfg.id) : null;
    const bgAlert = !isSelActive ? bgAlertsMap.get(selCfg.id) : null;
    const chips = [
      { cls: 'good', text: `💰 ×${selCfg.fareScale.toFixed(1)}` },
      { text: `🚕 ${(selPark.cars || []).length}` },
      { text: `👥 ${(selPark.drivers || []).length}` },
      { text: `🏗️ ${ownLots}/${totLots}` },
      bgStat ? { cls: bgStat.efficiencyPct < 80 ? 'bad' : 'good', text: `💤 +${formatShortRubles(bgStat.passivePerHour)}/${L('ч', 'h')} (${bgStat.efficiencyPct}%)` } : null,
      ...(bgAlert ? bgAlert.issues.map((iss) => ({ cls: 'bad', text: iss })) : []),
      selUniqCfg ? { cls: 'amber', text: `${selUniqCfg.emoji || '★'} ${L(selUniqCfg.ru, selUniqCfg.en)}` } : null
    ];
    footerHtml = `
      <div class="smap-footer-card">
        ${previewImg(`cities/${selCfg.id}.webp`, L(selCfg.ru, selCfg.en), 'preview-thumb--city')}
        <div class="smap-footer-info">
          <div class="card-title-row">
            <span><b>${escapeHtml(selPark.name)}</b></span>
            <button class="icon-mini-btn" data-action="open-park-rename" data-city-id="${selCfg.id}" title="${L('Переименовать', 'Rename')}">✎</button>
          </div>
          ${chipsHtml(chips)}
        </div>
        <button class="btn ${isSelActive ? 'ghost' : 'amber'}" ${isSelActive ? 'disabled' : ''} data-action="switch-city" data-city-id="${selCfg.id}">
          ${isSelActive ? L('📍 Вы уже здесь', '📍 Viewing') : L('🚀 Перейти в 3D', '🚀 Switch to 3D')}
        </button>
      </div>
    `;
  } else {
    const check = canUnlockCityPark(selCfg.id);
    const chips = [
      { cls: 'good', text: `💰 ×${selCfg.fareScale.toFixed(1)}` },
      { text: `🏗️ ${getCityLotIds(selCfg).length} ${L('уч.', 'lots')}` },
      { cls: netCars >= selCfg.minCars ? 'good' : 'bad', text: `🚕 ${netCars}/${selCfg.minCars}` },
      { cls: state.parkRating >= selCfg.minRating ? 'good' : 'bad', text: `⭐ ${selCfg.minRating.toFixed(1)}` },
      selUniqCfg ? { cls: 'amber', text: `${selUniqCfg.emoji || '★'} ${L(selUniqCfg.ru, selUniqCfg.en)}` } : null
    ];
    footerHtml = `
      <div class="smap-footer-card">
        ${previewImg(`cities/${selCfg.id}.webp`, L(selCfg.ru, selCfg.en), 'preview-thumb--city')}
        <div class="smap-footer-info">
          <div class="card-title-row"><span><b>${escapeHtml(L(selCfg.ru, selCfg.en))}</b></span></div>
          ${chipsHtml(chips)}
        </div>
        <div class="smap-unlock-actions">
          ${check.ok ? `<input id="unlock-city-name-input" class="park-name-input smap-name-inp" type="text" maxlength="20" value="${escapeHtml(L(selCfg.defaultNameRu, selCfg.defaultNameEn))}" />` : ''}
          <button class="btn amber ${check.ok ? 'affordable-pulse' : ''}" ${check.ok ? '' : 'disabled'} data-action="unlock-city" data-city-id="${selCfg.id}">
            ${check.ok ? `🔓 ${formatShortRubles(selCfg.unlockCost)}` : escapeHtml(check.reason)}
          </button>
        </div>
      </div>
    `;
  }

  el.style.display = 'flex';
  el.innerHTML = `
    <div class="state-map-modal" role="dialog" aria-modal="true">
      <div class="state-map-summary-bar">
        <div class="smap-sum-top">
          <div class="smap-sum-metrics">
            <span>📍 ${L('Точек:', 'Parks:')} <b>${net.unlockedCount}/${net.totalCities}</b></span>
            <span>·</span>
            <span>💰 ${L('Касса:', 'Cash:')} <b>${state.runtime?.infiniteMoney ? `${getCurrencySymbol()}∞` : formatRubles(state.money)}</b></span>
            <span>·</span>
            <span>🏆 ${L('Капитал:', 'Net Worth:')} <b>${formatRubles(valuation)}</b></span>
          </div>
          <div class="smap-sum-actions">
            ${totalVault > 0 ? `<button class="btn emerald smap-collect-btn smap-collect-desktop" data-action="collect-all-vaults">💰 ${L('Собрать сейфы', 'Collect All')} (+${formatShortRubles(totalVault)})</button>` : ''}
            <button class="smap-close-btn" data-action="close-state-map" aria-label="${L('Закрыть', 'Close')}">✕</button>
          </div>
        </div>
        ${totalVault > 0 ? `<button class="btn emerald full smap-collect-btn smap-collect-mobile" data-action="collect-all-vaults">💰 ${L('Собрать сейфы', 'Collect All')} (+${formatShortRubles(totalVault)})</button>` : ''}
      </div>

      <div class="state-map-canvas">
        <svg class="state-map-svg" viewBox="0 0 640 380" preserveAspectRatio="none" aria-hidden="true">
          <rect x="0" y="0" width="640" height="380" fill="#a2cc6b" />
          <!-- Восточное песчаное побережье и море -->
          <path d="M 480 0 Q 515 110, 526 205 Q 535 290, 560 380 L 640 380 L 640 0 Z" fill="#efe4b6" />
          <path d="M 498 0 Q 530 110, 540 205 Q 548 290, 574 380 L 640 380 L 640 0 Z" fill="#5da6ea" />

          <!-- Северная извилистая река -->
          <path d="M 0 38 Q 145 55, 290 42 T 518 68" fill="none" stroke="#5da6ea" stroke-width="14" stroke-linecap="round" />

          <!-- Окраины: Лесной массив на северо-западе -->
          <g fill="#749e47" opacity="0.88">
            <circle cx="80" cy="72" r="18" /><circle cx="112" cy="60" r="14" />
            <circle cx="144" cy="74" r="16" /><circle cx="70" cy="112" r="15" />
            <circle cx="102" cy="148" r="12" /><circle cx="164" cy="128" r="13" />
          </g>

          <!-- Деревенские домики на севере -->
          <g fill="#b47b54">
            <rect x="206" y="138" width="12" height="9" rx="1.5" />
            <rect x="236" y="148" width="12" height="9" rx="1.5" />
            <rect x="256" y="122" width="13" height="9" rx="1.5" />
          </g>

          <!-- Промзона: серые цеха -->
          <g fill="#787d82">
            <rect x="172" y="232" width="22" height="14" rx="2" />
            <rect x="228" y="264" width="20" height="13" rx="2" />
          </g>

          <!-- Жилой Город и плотный деловой Центр -->
          <g fill="#bdb9ad" opacity="0.92">
            <rect x="294" y="246" width="18" height="16" rx="2" />
            <rect x="336" y="242" width="20" height="16" rx="2" />
            <rect x="326" y="160" width="22" height="18" rx="2" />
            <rect x="366" y="154" width="22" height="22" rx="2" />
            <rect x="380" y="190" width="24" height="20" rx="2" />
            <rect x="330" y="192" width="20" height="20" rx="2" />
            <rect x="352" y="134" width="18" height="16" rx="2" />
          </g>

          <!-- Сеть шоссе и строгая дорожная цепочка -->
          <path d="M 0 212 L 70 209" class="smap-road-casing opened" />
          <path d="M 0 212 L 70 209" class="smap-road-dash opened" />
          ${hubSvg}
          ${chainSvg.join('')}
        </svg>

        ${nodesHtml}
      </div>

      ${footerHtml}
    </div>
  `;
}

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
        ${idx === 0 ? `<div class="btn-row" style="gap:8px;justify-content:center;">
          ${previewImg('events/cash_van.webp', L('Инкассаторский фургон', 'Cash Van'), 'preview-thumb--event')}
          ${previewImg('events/sky_blimp.webp', L('Золотой дирижабль', 'Sky Blimp'), 'preview-thumb--event')}
          ${previewImg('events/briefcase.webp', L('Потерянный кейс', 'Lost Briefcase'), 'preview-thumb--event')}
        </div>` : ''}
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

const MAIN_MENU_NEWS = Object.freeze([
  {
    tagRu: 'Новое · Меню и Топ',
    tagEn: 'New · Menu & Rank',
    titleRu: 'Главное меню и рейтинг реальных игроков',
    titleEn: 'Main Menu & Real-Player Leaderboard',
    bodyRu: 'Добавлен мгновенный запуск 3D-города, ежедневные награды, колесо удачи и глобальный рейтинг игроков.',
    bodyEn: 'Added instant 3D launch, Daily Rewards, Lucky Spin, and a live global player leaderboard.'
  },
  {
    tagRu: 'Геймплей · СТО',
    tagEn: 'Gameplay · Service',
    titleRu: 'Механика ДТП, отстойник СТО и лимит постов',
    titleEn: 'Crashes, Repair Queue Lot & Bay Limits',
    bodyRu: 'Водители с низким рейтингом чаще попадают в ДТП. Повреждённые машины ждут своей очереди на спецстоянке СТО; любой ремонт можно ускорить рекламой.',
    bodyEn: 'Low-rating drivers crash more often. Damaged cabs wait on the dedicated repair queue lot; any service bay repair can be skipped via ad.'
  },
  {
    tagRu: '3D-мир · Автопарк',
    tagEn: '3D World · Fleet',
    titleRu: 'Подсветка машин по классу и инспектор авто',
    titleEn: 'Class-Colored Highlights & Car Inspector',
    bodyRu: 'Наведите на любое авто или вертолёт в 3D-мире, чтобы увидеть цвет класса и кликнуть для просмотра характеристик и водителя.',
    bodyEn: 'Hover any car or helicopter in 3D to see its class highlight and click to inspect vehicle & driver details.'
  }
]);

export function renderMainMenuOverlay() {
  const el = document.getElementById('main-menu-overlay');
  if (!el) return;
  const state = getState();
  if (!state.runtime.mainMenuOpen) {
    el.style.display = 'none';
    el.classList.remove('compact-play-mode');
    el.innerHTML = '';
    return;
  }

  const hasSave = Boolean(state.runtime.hasExistingSave);
  const inNews = state.runtime.mainMenuSubView === 'news';
  const parkName = getCurrentPark()?.name || L('Такси Оаквуд', 'Oakwood Cabs');
  const continueSub = hasSave
    ? `${escapeHtml(parkName)} · ${L('День', 'Day')} ${state.gameTime.day} · ${formatShortRubles(state.money)}`
    : L('Постройте мировую империю такси', 'Start your global taxi empire');

  el.style.display = 'flex';
  el.classList.add('compact-play-mode');

  if (inNews) {
    const cards = MAIN_MENU_NEWS.map(
      (n) => `
        <article class="menu-news-item">
          <span class="pill warn">${escapeHtml(L(n.tagRu, n.tagEn))}</span>
          <strong>${escapeHtml(L(n.titleRu, n.titleEn))}</strong>
          <p>${escapeHtml(L(n.bodyRu, n.bodyEn))}</p>
        </article>
      `
    ).join('');
    el.innerHTML = `
      <div class="main-menu-bg" aria-hidden="true"></div>
      <section class="play-pill-card" role="dialog" aria-modal="true" aria-labelledby="main-menu-title" style="text-align:left;align-items:stretch;">
        <div class="main-menu-head">
          <div>
            <div class="mg-kicker">${L('ЧТО НОВОГО', 'WHATS NEW')}</div>
            <h2 id="main-menu-title">${svgIcon('radar', 17)} <span>${L('Обновления', 'Updates')}</span></h2>
          </div>
          <button class="btn ghost" data-action="menu-close-news">${L('Назад', 'Back')}</button>
        </div>
        <div class="menu-news-list">${cards}</div>
      </section>
    `;
    return;
  }

  el.innerHTML = `
    <div class="main-menu-bg" aria-hidden="true"></div>
    <section class="play-pill-card" role="dialog" aria-modal="true" aria-labelledby="main-menu-title">
      <img class="play-pill-banner" src="./assets/banner_en.jpg" alt="${L('Таксопарк 3D: Империя', 'Taxi Empire 3D')}" />
      <div>
        <div class="mg-kicker">${L('МИРОВОЙ 3D-СИМУЛЯТОР ТАКСОПАРКА', 'GLOBAL 3D TAXI TYCOON')}</div>
        <h1 id="main-menu-title" style="margin:2px 0 4px;font-size:24px;">${L('Таксопарк 3D: Империя', 'Taxi Empire 3D')}</h1>
        <div class="card-sub">${continueSub}</div>
      </div>
      <button class="play-pill-btn" data-action="${hasSave ? 'menu-continue' : 'menu-new-game'}">
        ▶ ${hasSave ? L('ИГРАТЬ', 'PLAY') : L('НАЧАТЬ ИГРУ', 'START FLEET')}
      </button>
      <div class="play-pill-subrow">
        <button class="btn ghost" style="flex:1" data-action="menu-new-game">${svgIcon('taxi', 14)} <span>${L('Новая игра', 'New Game')}</span></button>
        ${isLeaderboardUiVisible() ? `<button class="btn ghost" style="flex:1" data-action="open-leaderboard">${svgIcon('trophy', 14)} <span>${L('Топ', 'Top')}</span></button>` : ''}
        <button class="btn ghost" data-action="menu-open-settings" aria-label="${L('Настройки', 'Settings')}">${svgIcon('settings', 15)}</button>
      </div>
    </section>
  `;
}

// --- 4-STEP SPOTLIGHT GUIDED TUTORIAL, DAILY REWARDS & LUCKY SPIN ---

export function startGuidedTutorial() {
  const st = getState();
  if (st.tutorialCompleted) return;
  st.runtime.guidedTutorial = { active: true, step: 0, targetCarId: null };
  st.hasNamedStarterPark = true;
  renderGuidedTutorial();
}

export function finishGuidedTutorial({ rewardBonus = true } = {}) {
  const st = getState();
  if (!st.runtime.guidedTutorial?.active && st.tutorialCompleted) return;
  st.runtime.guidedTutorial = { active: false, step: 3, targetCarId: null };
  st.tutorialCompleted = true;
  st.hasNamedStarterPark = true;
  if (rewardBonus) {
    adjustMoney(300, 'bonus', { reason: 'guided_tutorial_complete' });
    playSfx('fanfare');
    notifyHappyTime();
    emitEvent('juice_celebrate', { kind: 'tutorial_complete', count: 56 });
    showToast(L(`🎉 Обучение завершено! +${formatRubles(300)} стартовый бонус!`, `🎉 Onboarding Complete! +${formatRubles(300)} Starter Bonus!`), 'good');
  }
  renderGuidedTutorial();
  saveGame({ flushCloud: false });
}

export function advanceGuidedTutorial(targetStep) {
  const st = getState();
  const gt = st.runtime.guidedTutorial;
  if (!gt || !gt.active) return;
  if (targetStep >= 3) {
    finishGuidedTutorial({ rewardBonus: true });
    return;
  }
  if (gt.step < targetStep) {
    gt.step = targetStep;
    playSfx('coin');
    renderGuidedTutorial();
  }
}

export function renderGuidedTutorial() {
  const layer = document.getElementById('guided-tutorial-layer');
  if (!layer) return;
  const st = getState();
  const gt = st.runtime.guidedTutorial;
  const bonusRailEl = document.getElementById('bonus-action-rail');
  if (!gt || !gt.active || st.runtime.mainMenuOpen || st.runtime.dailyRewardsOpen || st.runtime.luckySpinOpen) {
    bonusRailEl?.classList.remove('is-tutorial-hidden');
    layer.style.display = 'none';
    layer.innerHTML = '';
    return;
  }
  bonusRailEl?.classList.add('is-tutorial-hidden');

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  let targetEl = null;
  let title = '';
  let desc = '';
  let ctaHtml = '';

  if (gt.step === 0) {
    targetEl = document.querySelector('[data-action="toggle-orders-popover"]') || document.querySelector('#quest-pill') || document.querySelector('#dispatch-feed');
    title = L('Примите первый заказ!', 'Accept Your First Ride!');
    desc = L('Нажмите «Заказы», чтобы отправить такси в город.', 'Tap Orders to send your Yellow Cab onto the street.');
    ctaHtml = `<button class="btn ghost" data-action="tutorial-finish">${L('Пропустить', 'Skip')}</button>`;
  } else if (gt.step === 1) {
    const hasTouch = Boolean(getDeviceProfile?.().isTouch) || vw <= 900;
    title = L('Ускоряйте поездку Нитро!', 'Boost Trips with Nitro!');
    desc = hasTouch
      ? L('Тапните по пустому месту — Нитро + бонус!', 'Tap empty ground for Nitro + bonus!')
      : L('Кликните пустое место или Пробел — ×2.15 скорость + бонус!', 'Click empty ground or Space for 2.15× speed + cash!');
    ctaHtml = `
      <button class="btn amber" data-action="tutorial-nitro">⚡ Nitro!</button>
      <button class="btn ghost" data-action="tutorial-finish">${L('Пропустить', 'Skip')}</button>
    `;
  } else {
    const deskGarage = document.querySelector('#cockpit-dock [data-action="open-hub"][data-hub="garage"]');
    const deskRect = deskGarage?.getBoundingClientRect();
    targetEl = (deskRect && deskRect.width > 0)
      ? deskGarage
      : (document.querySelector('#cockpit-dock .dock-menu-toggle') || document.querySelector('.cockpit-dock'));
    title = L('Развивайте таксопарк!', 'Grow Your Taxi Empire!');
    desc = L('Откройте раздел «Парк», чтобы улучшать здания, строить слоты и покупать новые такси.', 'Open Park to upgrade buildings, build new lots, or buy another taxi.');
    ctaHtml = `
      <button class="btn emerald" data-action="open-hub" data-hub="garage" data-sub="market">🚕 ${L('Открыть Парк', 'Open Park')}</button>
      <button class="btn amber" data-action="tutorial-finish">${L('Забрать', 'Claim')} +${formatRubles(300)}!</button>
      <button class="btn ghost" data-action="tutorial-finish">${L('Пропустить', 'Skip')}</button>
    `;
  }

  if (gt.step === 1) {
    layer.style.display = 'block';
    layer.innerHTML = `
      <div class="gt-tooltip-card gt-step-center">
        <div class="gt-step-badge">${L('ШАГ 2 / 3 · НИТРО', 'STEP 2 / 3 · NITRO')}</div>
        <strong>${escapeHtml(title)}</strong>
        <p>${escapeHtml(desc)}</p>
        <div class="gt-tap-hint" aria-hidden="true">👆 ${L('Тап по карте / Пробел', 'Tap Map / Spacebar')}</div>
        <div class="gt-actions">${ctaHtml}</div>
      </div>
    `;
    return;
  }

  let rect = { left: vw * 0.5 - 120, top: vh * 0.45 - 40, width: 240, height: 80 };
  if (targetEl) {
    const r = targetEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      rect = {
        left: Math.max(8, r.left - 6),
        top: Math.max(8, r.top - 6),
        width: Math.min(vw - 16, r.width + 12),
        height: Math.min(vh - 16, r.height + 12)
      };
    }
  }

  const tipWidth = Math.min(310, vw - 24);
  const placeLeft = gt.step === 0 && rect.left > tipWidth + 28;
  const tipLeft = placeLeft
    ? rect.left - tipWidth - 18
    : Math.max(12, Math.min(vw - tipWidth - 12, rect.left + rect.width * 0.5 - tipWidth * 0.5));
  const showAbove = rect.top > vh * 0.52;
  const tipTop = placeLeft
    ? Math.max(12, Math.min(vh - 170, rect.top - 24))
    : showAbove
      ? Math.max(12, rect.top - 172)
      : Math.min(vh - 175, rect.top + rect.height + 14);

  const handLeft = Math.max(12, Math.min(vw - 44, rect.left + rect.width * 0.5 - 14));
  const handTop = Math.max(12, Math.min(vh - 44, rect.top + rect.height * 0.5 - 10));

  layer.style.display = 'block';
  layer.innerHTML = `
    <div class="gt-spotlight-box" style="left:${Math.round(rect.left)}px;top:${Math.round(rect.top)}px;width:${Math.round(rect.width)}px;height:${Math.round(rect.height)}px;"></div>
    <div class="gt-hand-pointer" style="left:${Math.round(handLeft)}px;top:${Math.round(handTop)}px;">👆</div>
    <div class="gt-tooltip-card" style="left:${Math.round(tipLeft)}px;top:${Math.round(tipTop)}px;">
      <div class="gt-step-badge">${L(`ШАГ ${gt.step + 1} / 3 · БЫСТРЫЙ СТАРТ`, `STEP ${gt.step + 1} / 3 · QUICK START`)}</div>
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(desc)}</p>
      <div class="gt-actions">${ctaHtml}</div>
    </div>
  `;
}

export function renderDailyRewardsOverlay() {
  const el = document.getElementById('daily-rewards-overlay');
  if (!el) return;
  const st = getState();
  if (!st.runtime.dailyRewardsOpen) {
    el.style.display = 'none';
    el.innerHTML = '';
    syncModalBodyClass();
    return;
  }
  syncModalBodyClass();
  const dr = getDailyRewardsStatus();
  const cardsHtml = dr.days.map((d) => {
    const cls = [
      'daily-day-card',
      d.day === 7 ? 'day-7' : '',
      d.isCurrent ? 'is-current' : '',
      d.isClaimed ? 'is-claimed' : ''
    ].filter(Boolean).join(' ');
    const badge = d.isClaimed
      ? `<span class="pill good">✓ ${L('Получено', 'Claimed')}</span>`
      : d.isClaimable
        ? `<span class="pill warn">${L('ГОТОВО!', 'READY!')}</span>`
        : `<span class="pill">${L('День', 'Day')} ${d.day}</span>`;
    return `
      <div class="${cls}" ${d.day === 7 ? 'data-excl-day7="1"' : ''}>
        ${badge}
        ${d.day === 7
          ? `<div class="excl-day7-fan">${previewImg('cars/excl_aether_gtx.webp', 'Exclusive', 'preview-thumb--trophy excl-silhouette')}<span class="excl-day7-star">★</span></div>`
          : `<div class="daily-day-icon">${d.icon}</div>`}
        <div class="daily-day-label">${escapeHtml(d.label)}</div>
        <div class="card-sub">${d.day === 7 ? L('Сначала новые модели', 'Unowned models first') : escapeHtml(L(d.titleRu || d.title, d.title))}</div>
      </div>
    `;
  }).join('');

  const exclDays = getCyberCabDaysLeft();
  const ownedExclCount = getExclusivePool({ includeWheelOnly: false }).filter((m) => Boolean(st.exclusiveCollection?.[m.key])).length;
  el.style.display = 'flex';
  el.innerHTML = `
    <section class="daily-rewards-card" role="dialog" aria-modal="true" aria-label="${L('Ежедневные награды за 7 дней', '7-Day Daily Rewards')}">
      <div class="card-top">
        <div>
          <div class="mg-kicker">${L('СЕРИЯ ВХОДОВ · 7 ДНЕЙ', '7-DAY STREAK CALENDAR')}</div>
          <h3 style="margin:2px 0 0;font-size:20px;">🎁 ${L('Ежедневные награды', 'Daily Login Rewards')}</h3>
        </div>
        <button class="icon-ctrl-btn" data-action="close-daily-rewards" aria-label="${L('Закрыть', 'Close')}">${svgIcon('close', 16)}</button>
      </div>
      <div class="daily-grid">${cardsHtml}</div>
      <div class="cybercab-teaser">★ ${L(`До случайного Эксклюзива: ${exclDays} дн. · Коллекция ${ownedExclCount}/5`, `${exclDays}d to Random Exclusive · Collection ${ownedExclCount}/5`)}</div>
      ${
        dr.canClaim
          ? `<div class="btn-row">
              <button class="btn amber" style="flex:1" data-action="claim-daily-reward">🎁 ${L(`Забрать (День ${dr.currentDay})`, `Claim Day ${dr.currentDay}`)}</button>
              ${isRewardedAdSupported() ? `<button class="btn emerald" style="flex:1" data-action="claim-daily-reward-2x">${svgIcon('video', 15)} <span>${L('2× Награда (Видео)', '2× Reward (Ad)')}</span></button>` : ''}
            </div>`
          : `<div class="card-sub" style="text-align:center;">${L(`Сегодняшняя награда получена! Возвращайтесь завтра за днём ${Math.min(7, dr.currentDay + 1)}.`, `Today's reward collected! Come back tomorrow for Day ${Math.min(7, dr.currentDay + 1)}.`)}</div>`
      }
    </section>
  `;
}

function buildLuckyWheelSvg(slices) {
  const n = slices.length || 8;
  const cx = 150;
  const cy = 150;
  const r = 146;
  const sliceDeg = 360 / n;
  const paths = slices.map((s, idx) => {
    const a0 = ((idx * sliceDeg - 90 - sliceDeg * 0.5) * Math.PI) / 180;
    const a1 = (((idx + 1) * sliceDeg - 90 - sliceDeg * 0.5) * Math.PI) / 180;
    const x0 = cx + r * Math.cos(a0);
    const y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy + r * Math.sin(a1);
    const midDeg = idx * sliceDeg;
    const rawLabel = String(s.displayLabel || L(s.labelRu || s.label, s.labelEn || s.label)).trim();
    const parts = rawLabel.includes(' ')
      ? (() => {
          const sp = rawLabel.indexOf(' ');
          return [rawLabel.slice(0, sp), rawLabel.slice(sp + 1)];
        })()
      : rawLabel.includes('-') && rawLabel.length > 8
        ? (() => {
            const hy = rawLabel.indexOf('-');
            return [rawLabel.slice(0, hy + 1), rawLabel.slice(hy + 1)];
          })()
        : [rawLabel];
    const isMoney = rawLabel.startsWith('+') || rawLabel.startsWith('$') || rawLabel.endsWith('₽');
    const fontSize = isMoney ? 11 : parts.length > 1 ? 8.8 : 9.5;
    const textHtml = parts.length > 1
      ? `<text x="0" y="9" text-anchor="middle" fill="#0f172a" font-family="Fredoka,Rubik,sans-serif" font-weight="800" font-size="${fontSize}">${escapeHtml(parts[0])}</text>
         <text x="0" y="19" text-anchor="middle" fill="#0f172a" font-family="Fredoka,Rubik,sans-serif" font-weight="800" font-size="${fontSize}">${escapeHtml(parts[1])}</text>`
      : `<text x="0" y="14" text-anchor="middle" fill="#0f172a" font-family="Fredoka,Rubik,sans-serif" font-weight="800" font-size="${fontSize}">${escapeHtml(parts[0])}</text>`;
    const fillAttr = s.isExclusive ? 'url(#wheelExclGrad)' : s.isJackpot ? 'url(#wheelJackpotGrad)' : s.color;
    const strokeAttr = s.isExclusive ? '#fde68a' : s.isJackpot ? '#fef08a' : '#0f172a';
    const strokeW = s.isExclusive || s.isJackpot ? '3' : '2';
    const wIcon = s.isExclusive
      ? '<polygon points="0,-19 2.8,-13.4 9,-12.5 4.5,-8.1 5.6,-2 0,-4.9 -5.6,-2 -4.5,-8.1 -9,-12.5 -2.8,-13.4" fill="#fef08a" stroke="#0f172a" stroke-width="1.3"/>'
      : s.isJackpot
        ? '<path d="M-9,-4 L-10,-15 L-4,-10 L0,-18 L4,-10 L10,-15 L9,-4 Z" fill="#fef9c3" stroke="#0f172a" stroke-width="1.3" stroke-linejoin="round"/>'
        : s.type === 'boost' || s.type === 'green_wave'
          ? '<path d="M2,-20 L-6,-9 H0 L-2,-2 L7,-13 H1 Z" fill="#0f172a"/>'
          : s.type === 'free_upgrade' || s.type === 'tune'
            ? '<path d="M-6,-15 L0,-20 L6,-15 M0,-20 V-4 M-8,-6 H8" fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'
            : '<rect x="-9" y="-17" width="18" height="12" rx="2.5" fill="none" stroke="#0f172a" stroke-width="2"/><circle cx="0" cy="-11" r="2.6" fill="#0f172a"/>';
    return `
      <g>
        <path d="M ${cx} ${cy} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z" fill="${fillAttr}" stroke="${strokeAttr}" stroke-width="${strokeW}" />
        <g transform="translate(${cx},${cy}) rotate(${midDeg}) translate(0,-108)">
          ${wIcon}
          ${textHtml}
        </g>
      </g>
    `;
  }).join('');
  return `<svg viewBox="0 0 300 300" width="100%" height="100%" aria-hidden="true">
    <defs>
      <linearGradient id="wheelExclGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#a855f7"/><stop offset="50%" stop-color="#ec4899"/><stop offset="100%" stop-color="#fbbf24"/>
      </linearGradient>
      <linearGradient id="wheelJackpotGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f59e0b"/><stop offset="50%" stop-color="#fde047"/><stop offset="100%" stop-color="#fb923c"/>
      </linearGradient>
    </defs>
    ${paths}
  </svg>`;
}

export function renderLuckySpinOverlay() {
  const el = document.getElementById('lucky-spin-overlay');
  if (!el) return;
  const st = getState();
  if (!st.runtime.luckySpinOpen) {
    el.style.display = 'none';
    el.innerHTML = '';
    syncModalBodyClass();
    return;
  }
  syncModalBodyClass();
  const ls = getLuckySpinStatus();
  const isSpinning = Boolean(st.runtime.luckySpinSpinning);
  if (isSpinning && document.getElementById('lucky-wheel-rotator')) {
    el.querySelectorAll('button').forEach((btn) => { btn.disabled = true; });
    return;
  }
  const cdMin = Math.floor(ls.cooldownSec / 60);
  const cdSec = String(ls.cooldownSec % 60).padStart(2, '0');

  el.style.display = 'flex';
  el.innerHTML = `
    <section class="lucky-spin-card" role="dialog" aria-modal="true" aria-label="${L('Колесо удачи', 'Lucky Spin Wheel')}">
      <div class="card-top" style="width:100%;">
        <div style="text-align:left;">
          <div class="mg-kicker">${L('КАЖДЫЕ 5 МИН · КРУПНЫЕ ПРИЗЫ', 'EVERY 5 MIN · BIG PRIZES')}</div>
          <h3 style="margin:2px 0 0;font-size:20px;">🎡 ${L('Колесо удачи', 'Lucky Spin Wheel')}</h3>
        </div>
        <button class="icon-ctrl-btn" data-action="close-lucky-spin" aria-label="${L('Закрыть', 'Close')}" ${isSpinning ? 'disabled' : ''}>${svgIcon('close', 16)}</button>
      </div>
      <div class="wheel-stage">
        <div class="wheel-pointer"></div>
        <div class="wheel-rotator" id="lucky-wheel-rotator" style="transform:rotate(${luckySpinAngleDeg}deg);">
          ${buildLuckyWheelSvg(ls.slices)}
        </div>
        <div class="wheel-center-cap">${L('КРУТИ', 'SPIN')}</div>
      </div>
      <div id="lucky-spin-result-box" class="card-sub" style="min-height:22px;font-weight:700;color:#fde68a;">
        ${luckySpinResultInfo ? `${escapeHtml(luckySpinResultInfo)}` : L('Крутите колесо: деньги, 2× доход, Зелёная волна и бесплатные апгрейды!', 'Spin to win Cash, 2× Surge, Green Wave, or Free Upgrades!')}
      </div>
      <div class="wheel-pity-box">
        <div class="wheel-pity-head">
          <span>★ ${L('Гарант Эксклюзива', 'Exclusive Pity')}: <b>${ls.exclusivePity}/${ls.pityLimit}</b></span>
          <span class="pill" style="font-size:10px;">${L('Экскл.', 'Excl.')} ~${ls.exclusiveChancePct}% · ${L('Джекпот', 'Jackpot')} ~${ls.jackpotChancePct}%</span>
        </div>
        <div class="stat-bar-track" style="height:6px;"><div class="stat-bar-fill is-excl-fill" style="width:${Math.min(100, Math.round((ls.exclusivePity / Math.max(1, ls.pityLimit)) * 100))}%"></div></div>
      </div>
      <div class="wheel-prize-strip">
        ${previewImg('events/cash_van.webp', L('Джекпот', 'Jackpot'), 'preview-thumb--event')}
        ${previewImg('cars/excl_aether_gtx.webp', L('Эксклюзив', 'Exclusive'), 'preview-thumb--event')}
        ${previewImg('cars/biz_roulette_gt.webp', L('Трофей колеса', 'Wheel Trophy'), 'preview-thumb--event')}
      </div>
      ${CONFIG.DEV_CHEATS?.ENABLED ? `
        <button class="dev-cheat-excl-btn ${st.runtime?.forceExclusiveDrop ? 'active' : ''}" data-action="toggle-excl-cheat" ${isSpinning ? 'disabled' : ''}>
          ${st.runtime?.forceExclusiveDrop ? `DEV: ★100% ${L('ВКЛ', 'ON')}` : `DEV: ★100% ${L('ВЫКЛ', 'OFF')}`}
        </button>
      ` : ''}
      <div class="btn-row" style="width:100%;">
        <button class="btn amber" style="flex:1" data-action="spin-lucky-free" ${ls.canFreeSpin && !isSpinning ? '' : 'disabled'}>
          ${ls.canFreeSpin ? `🎡 ${L('КРУТИТЬ БЕСПЛАТНО!', 'FREE SPIN!')}` : `⏳ ${L('Через', 'Free in')} ${cdMin}:${cdSec}`}
        </button>
        ${isRewardedAdSupported() ? `<button class="btn emerald" style="flex:1" data-action="spin-lucky-ad" ${isSpinning ? 'disabled' : ''}>
          ${svgIcon('video', 15)} <span>${L('Крутить (Видео)', 'Ad Spin!')}</span>
        </button>` : ''}
      </div>
    </section>
  `;
}

export function showMidnightToastBanner(report) {
  const el = document.getElementById('daily-toast-banner');
  if (!el || !report) return;
  if (dailyToastTimerId) clearTimeout(dailyToastTimerId);
  const dayNum = report.finishedDay ?? report.day ?? report.pnl?.day ?? 1;
  const profit = report.pnl?.operatingProfit ?? 0;
  const sign = profit >= 0 ? '+' : '';
  el.style.display = 'flex';
  el.innerHTML = `
    <div>
      <strong style="font-family:Fredoka,Rubik,sans-serif;color:#fde68a;">🌙 ${L(`День #${dayNum} завершён!`, `Day #${dayNum} Wrapped!`)}</strong>
      <div class="card-sub">${report.pnl?.ordersCompleted || 0} ${L('рейс.', 'rides')} · ${L('Итог', 'Net')} ${sign}${formatRubles(profit)}</div>
    </div>
    <button class="eco-close-btn" data-action="close-daily-toast" aria-label="${L('Закрыть', 'Close')}">×</button>
  `;
  dailyToastTimerId = setTimeout(() => {
    el.style.display = 'none';
  }, 6000);
}

export function renderSettingsOverlay() {
  const el = document.getElementById('settings-overlay');
  if (!el) return;
  const state = getState();
  if (!state.runtime.settingsOpen) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }

  const soundOn = state.settings.soundEnabled !== false;
  const sfxOn = state.settings.sfxEnabled !== false;
  const musicOn = state.settings.musicEnabled !== false;
  const platformMuted = Boolean(state.runtime.platformAudioMuted);
  const effectiveSoundOn = soundOn && !platformMuted;
  const lowGfx = Boolean(state.settings.lowGraphics);
  const inMainMenu = Boolean(state.runtime.mainMenuOpen);

  const inGameActionsHtml = inMainMenu
    ? ''
    : `
        <div class="btn-row" style="margin-top:4px;">
          <button class="btn emerald" style="flex:1" data-action="manual-save">${svgIcon('check', 15)} <span>${L('Сохранить', 'Save Game')}</span></button>
          <button class="btn ghost" style="flex:1" data-action="open-tutorial">${svgIcon('target', 15)} <span>${L('Обучение', 'Tutorial')}</span></button>
          <button class="btn ghost" style="flex:1" data-action="reset-cam">${svgIcon('compass', 15)} <span>${L('Камера', 'Reset Cam')}</span></button>
        </div>
        <button class="btn ghost full" data-action="return-main-menu">${svgIcon('empire', 15)} <span>${L('В главное меню', 'Main Menu')}</span></button>
        <button class="btn danger full" data-action="hard-reset">${svgIcon('trash', 15)} <span>${L('Сбросить прогресс и начать заново', 'Reset All Progress')}</span></button>
      `;

  el.style.display = 'flex';
  el.innerHTML = `
    <div class="waybill-card settings-card" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${L('СИСТЕМА И ПАРАМЕТРЫ', 'SYSTEM & PREFERENCES')}</div>
          <h3 id="settings-title">${svgIcon('settings', 18)} <span>${L('Настройки', 'Settings')}</span></h3>
        </div>
        <button class="icon-ctrl-btn" data-action="close-settings" aria-label="${L('Закрыть', 'Close')}">${svgIcon('close', 16)}</button>
      </div>

      <div class="waybill-body settings-body">
        <div class="settings-row">
          <div>
            <strong>${L('Звук и эффекты', 'Master Audio')}</strong>
            <div class="card-sub">${platformMuted ? L('Звук отключён площадкой', 'Muted by platform') : soundOn ? L('Общий канал звука включён', 'Master audio enabled') : L('Весь звук выключен', 'All audio muted')}</div>
          </div>
          <button class="btn ${effectiveSoundOn ? 'emerald' : 'danger'}" data-action="toggle-mute">
            ${svgIcon(effectiveSoundOn ? 'volume' : 'mute', 15)} <span>${effectiveSoundOn ? L('ВКЛ', 'ON') : L('ВЫКЛ', 'OFF')}</span>
          </button>
        </div>

        <div class="settings-row">
          <div>
            <strong>${L('Звуковые эффекты (SFX)', 'Sound Effects (SFX)')}</strong>
            <div class="card-sub">${L('Клики, касса, машины и события', 'Clicks, cash, vehicles & events')}</div>
          </div>
          <button class="btn ${sfxOn && effectiveSoundOn ? 'emerald' : 'ghost'}" data-action="toggle-sfx">
            ${sfxOn ? L('ВКЛ', 'ON') : L('ВЫКЛ', 'OFF')}
          </button>
        </div>

        <div class="settings-row">
          <div>
            <strong>${L('Фоновая музыка', 'Background Music')}</strong>
            <div class="card-sub">${L('Городской саундтрек Sunny Tycoon', 'Sunny Tycoon city loop')}</div>
          </div>
          <button class="btn ${musicOn && effectiveSoundOn ? 'emerald' : 'ghost'}" data-action="toggle-music">
            ${musicOn ? L('ВКЛ', 'ON') : L('ВЫКЛ', 'OFF')}
          </button>
        </div>

        <div class="settings-row">
          <div>
            <strong>${L('Эко 3D-графика', 'Eco 3D Graphics')}</strong>
            <div class="card-sub">${L('Отключает тени и лишние эффекты для плавного FPS', 'Disables shadows & extra FX for smoother FPS')}</div>
          </div>
          <button class="btn ${lowGfx ? 'amber' : 'ghost'}" data-action="toggle-low-gfx">
            ${lowGfx ? L('ВКЛ', 'ON') : L('ВЫКЛ', 'OFF')}
          </button>
        </div>

        ${inGameActionsHtml}
      </div>
    </div>
  `;
}

function buildLeaderboardContentHtml() {
  const state = getState();
  const auth = state.runtime.auth;
  const lb = buildDisplayLeaderboardEntries();
  if (lb.loading && !lb.loaded) {
    return `<div class="card-sub">${L('Загрузка глобального рейтинга...', 'Loading global leaderboard...')}</div>`;
  }
  if (lb.entries.length > 0) {
    const lbRows = lb.entries
      .map((e) => {
        const rankCls = e.rank <= 3 ? `r${e.rank}` : '';
        const avatarHtml = e.avatar
          ? `<img class="lb-avatar" src="${escapeHtml(e.avatar)}" alt="" loading="lazy">`
          : '';
        return `
          <div class="lb-row ${e.isCurrentUser ? 'me' : ''}">
            <div class="lb-name-wrap">
              <span class="lb-rank ${rankCls}">#${e.rank}</span>
              ${avatarHtml}
              <span>${escapeHtml(e.name)}</span>
            </div>
            <b>${formatRubles(e.score)}</b>
          </div>
        `;
      })
      .join('');
    return `<div class="lb-table">${lbRows}</div>`;
  }
  if (lb.available) {
    return `<div class="card-sub">${
      auth.isAuthorized
        ? L('Ваш результат ещё синхронизируется — нажмите «Обновить» через несколько секунд.', 'Your score is syncing — click Refresh in a moment.')
        : L('Таблица лидеров пока пуста. Войдите в аккаунт, чтобы попасть в топ игроков.', 'The leaderboard is empty. Sign in to claim a spot.')
    }</div>`;
  }
  return `<div class="card-sub">${
    getPlatformDriver() === 'playgama'
      ? L('Глобальный рейтинг сейчас недоступен. Попробуйте обновить позже.', 'Global leaderboard is currently unavailable. Try refreshing later.')
      : L(`Глобальный рейтинг активируется после публикации на портале (таблица ${CONFIG.LEADERBOARD_NAME}).`, `The global leaderboard goes live when published on the portal (board: ${CONFIG.LEADERBOARD_NAME}).`)
  }</div>`;
}

export function renderLeaderboardOverlay() {
  const el = document.getElementById('leaderboard-overlay');
  if (!el) return;
  const state = getState();
  if (!state.runtime.leaderboardOpen || !isLeaderboardUiVisible()) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }

  const auth = state.runtime.auth;
  const lb = buildDisplayLeaderboardEntries();
  const isLeague = lb.mode === 'league';
  const myValuation = calculateParkValuation();
  const displayScore = isLeague ? Math.max(myValuation, Number(state.personalBestValuation) || 0) : myValuation;
  const myRankBadge = lb.userRank ? ` · #${lb.userRank}` : '';

  el.style.display = 'flex';
  el.innerHTML = `
    <div class="waybill-card leaderboard-card" role="dialog" aria-modal="true" aria-labelledby="leaderboard-title">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${isLeague ? L('ЛИГА ТАКСОПАРКОВ · КАПИТАЛ', 'TAXI FLEET LEAGUE · NET WORTH') : L('ГЛОБАЛЬНЫЙ РЕЙТИНГ · РЕАЛЬНЫЕ ИГРОКИ', 'GLOBAL · REAL PLAYERS')}</div>
          <h3 id="leaderboard-title">${svgIcon('trophy', 18)} <span>${isLeague ? L('Лига таксопарков', 'Fleet League') : L('Топ игроков', 'Top Players')}</span></h3>
        </div>
        <div class="btn-row">
          <button class="btn ghost" data-action="refresh-lb">${lb.loading ? '...' : L('Обновить', 'Refresh')}</button>
          <button class="icon-ctrl-btn" data-action="close-leaderboard" aria-label="${L('Закрыть', 'Close')}">${svgIcon('close', 16)}</button>
        </div>
      </div>

      <div class="waybill-body">
        <div class="game-card accent">
          <div class="card-top">
            <div>
              <strong>${isLeague ? L('Ваш рекорд капитала', 'Your Best Capital') : L('Ваш общий капитал', 'Your Total Capital')}</strong>
              <div class="card-sub">${isLeague ? L('Личный рекорд сохранён в облаке · Обойдите соперников', 'Personal best synced to cloud · Climb past rival empires') : L('Место и общий капитал в рейтинге платформы', 'Rank & net worth synced with platform leaderboard')}</div>
            </div>
            <span class="pill warn">${formatRubles(displayScore)}${myRankBadge}</span>
          </div>
        </div>
        ${buildLeaderboardContentHtml()}
        ${!isLeague && !auth.isAuthorized && isAuthSupported() ? `<button class="btn amber full" data-action="yandex-login">${L('Войти в аккаунт для участия в рейтинге', 'Sign In to Rank')}</button>` : ''}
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
          <div class="ds-eco-val"><b>${getCurrencySymbol()}${formatNumber(r.unitCost)}/${L(r.unitRu, r.unitEn)}</b> <span class="pill ${cls}">${r.pct >= 0 ? `+${r.pct}%` : `${r.pct}%`} ${arrow}</span></div>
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
    alerts.push(`<div class="ds-alert warn">${L(`Внимание! ${report.season.wrongTiresCount} авто на несезонных шинах! Нужны: ${reqLbl} (мягкий износ).`, `Tip: ${report.season.wrongTiresCount} car(s) on wrong-season tires (${reqLbl} recommended).`)}</div>`);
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
            <div class="pnl-item"><span>${L('Придорожный бизнес (АЗС / Автокафе)', 'Roadside Business')} (${report.roadsideClientsToday})</span><b style="color:#6ee7b7">+${formatRubles(p.roadsideIncome)}</b></div>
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
            ${(p.loanRepayments || 0) > 0 ? `<div class="pnl-item"><span>${L('Выплаты по автокредиту', 'Auto Loan Repayments')}</span><b style="color:#fcd34d">−${formatRubles(p.loanRepayments)}</b></div>` : ''}
            <div class="pnl-item"><span>${L('Стройка, земля и покупка авто (капзатраты)', 'Construction, Land & Cars (CapEx)')}</span><b style="color:#fcd34d">−${formatRubles(p.capexExpenses)}</b></div>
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
          <span class="cybercab-teaser-inline">★ ${L(`До Эксклюзива: ${getCyberCabDaysLeft()} дн.`, `${getCyberCabDaysLeft()}d to Exclusive`)}</span>
          ${(() => {
            const topExcl = getState().cars.find((c) => isExclusiveCar(c));
            return topExcl ? `<span class="pill is-exclusive-pill" ${exclStyleAttr(topExcl)}>★ ${escapeHtml(getCarDisplayName(topExcl))} ★${getExclusiveStars(topExcl)}</span>` : '';
          })()}
          ${(report.unlockNotices || []).map((n) => `<span class="pill good">🔓 ${escapeHtml(L(n.ru, n.en))}</span>`).join('')}
        </div>
        <div class="btn-row">
          ${isRewardedAdSupported() && !report.doubledByAd && (p.revenue || 0) > 0 ? `<button class="btn emerald ds-ad-btn" data-action="double-day-summary-ad">${svgIcon('video', 16)} <span>${L('Удвоить выручку дня (Видео)', '2× Day Revenue (Video)')}</span></button>` : ''}
          <button class="btn amber ds-continue-btn" data-action="close-day-summary">
            ${svgIcon('play', 16)} <span>${L(`Начать День #${report.newDay}`, `Start Day #${report.newDay}`)}</span>
          </button>
        </div>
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

function bonusGiftSvg() {
  return `<svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <rect x="6" y="15" width="24" height="16" rx="3" fill="#fef08a" stroke="#451a03" stroke-width="2"/>
    <rect x="4" y="10" width="28" height="6.5" rx="2.5" fill="#fde047" stroke="#451a03" stroke-width="2"/>
    <rect x="15.2" y="10" width="5.6" height="21" fill="#e11d48" stroke="#451a03" stroke-width="1.6"/>
    <path d="M18 10C15 5.2 9 4.5 9 8.2C9 10 14 10 18 10Z" fill="#f43f5e" stroke="#451a03" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M18 10C21 5.2 27 4.5 27 8.2C27 10 22 10 18 10Z" fill="#f43f5e" stroke="#451a03" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M8.5 5.5L9.3 3.5L10.1 5.5L12.1 6.3L10.1 7.1L9.3 9.1L8.5 7.1L6.5 6.3Z" fill="#ffffff"/>
    <path d="M29.5 18.5L30.1 17L30.7 18.5L32.2 19.1L30.7 19.7L30.1 21.2L29.5 19.7L28 19.1Z" fill="#ffffff"/>
  </svg>`;
}

function bonusWheelSvg() {
  return `<svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <circle cx="18" cy="18" r="14.5" fill="#1e1b4b" stroke="#fde047" stroke-width="2"/>
    <g class="bonus-wheel-rotor">
      <path d="M18 18L18 5.5A12.5 12.5 0 0 1 26.8 9.2Z" fill="#f59e0b"/>
      <path d="M18 18L26.8 9.2A12.5 12.5 0 0 1 30.5 18Z" fill="#ec4899"/>
      <path d="M18 18L30.5 18A12.5 12.5 0 0 1 26.8 26.8Z" fill="#10b981"/>
      <path d="M18 18L26.8 26.8A12.5 12.5 0 0 1 18 30.5Z" fill="#38bdf8"/>
      <path d="M18 18L18 30.5A12.5 12.5 0 0 1 9.2 26.8Z" fill="#a855f7"/>
      <path d="M18 18L9.2 26.8A12.5 12.5 0 0 1 5.5 18Z" fill="#fb7185"/>
      <path d="M18 18L5.5 18A12.5 12.5 0 0 1 9.2 9.2Z" fill="#facc15"/>
      <path d="M18 18L9.2 9.2A12.5 12.5 0 0 1 18 5.5Z" fill="#34d399"/>
      <circle cx="18" cy="18" r="12.5" stroke="#0f172a" stroke-width="1.3"/>
    </g>
    <circle cx="18" cy="18" r="4.2" fill="#fde047" stroke="#451a03" stroke-width="1.8"/>
    <polygon points="18,7 14.5,1.5 21.5,1.5" fill="#ef4444" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/>
  </svg>`;
}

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

  // 1. Верхняя капсула телеметрии (слотовое обновление, чтобы не сбрасывался горизонтальный скролл)
  const pod = document.getElementById('telemetry-pod');
  if (pod) {
    ensureTelemetryPodShell(pod);
    const multHtml =
      adRem > 0
        ? `<span class="meter-mult">×${revMult.toFixed(1)} · ${Math.ceil(adRem / 60)}m</span>`
        : revMult > 1.01
          ? `<span class="meter-mult">×${revMult.toFixed(2)}</span>`
          : '';
    const discHtml = discPct < 98
      ? `<span class="pill bad" title="${L('Снизилось от бездействия', 'Dropped due to AFK')}">${L('Дисц.', 'Disc.')} ${discPct}%</span>`
      : '';

    const cheatBadgeHtml = [
      state.runtime?.infiniteMoney ? '<span class="dev-cheat-badge">DEV ∞</span>' : '',
      CONFIG.DEV_CHEATS?.ENABLED && state.runtime?.forceExclusiveDrop ? '<span class="dev-cheat-badge is-excl">DEV ★100%</span>' : ''
    ].filter(Boolean).join('');
    const curCity = getCurrentCityConfig();
    const curPark = getCurrentPark();

    const moneySlot = pod.querySelector('[data-pod-slot="money"]');
    const ratingSlot = pod.querySelector('[data-pod-slot="rating"]');
    const clockSlot = pod.querySelector('[data-pod-slot="clock"]');
    const gearSlot = pod.querySelector('[data-pod-slot="gearbox"]');

    if (moneySlot) {
      moneySlot.title = L('Баланс компании', 'Company Balance');
      setHtmlIfChanged(moneySlot, 'pod_money', `
        ${svgIcon('wallet', 16)}
        <span class="meter-money">${state.runtime?.infiniteMoney ? `${getCurrencySymbol()}∞` : formatRubles(state.money)}</span>
        ${isPaymentsCatalogAvailable() ? `<button class="hud-cash-plus-btn" data-action="open-hub" data-hub="empire" data-sub="system" title="${L('Пополнить баланс', 'Store')}" aria-label="${L('Магазин', 'Store')}">+</button>` : ''}
        ${cheatBadgeHtml}
        ${multHtml}
        ${discHtml}
      `);
    }
    if (ratingSlot) {
      setHtmlIfChanged(ratingSlot, 'pod_rating', `
        <span class="meter-rating">${svgIcon('star', 14)} ${state.parkRating.toFixed(2)}</span>
      `);
    }
    if (clockSlot) {
      setHtmlIfChanged(clockSlot, 'pod_clock', `
        <span class="meter-clock-top" title="${L('День', 'Day')} ${state.gameTime.day} · ${L(season.ru, season.en)}">
          ${seasonSvg(season.id, 14)}
          <span>${formatClock(state.gameTime.minuteOfDay)}</span>
        </span>
      `);
    }
    if (gearSlot) {
      const menuOpen = Boolean(state.runtime.menuPopoverOpen);
      const parkBgAlerts = getInactiveCitiesAlerts();
      const totalVault = getTotalCityVault();
      const curCity = getCurrentCityConfig();
      const soundOn = state.settings.soundEnabled !== false && !state.runtime.platformAudioMuted;
      const sfxOn = state.settings.sfxEnabled !== false;
      const musicOn = state.settings.musicEnabled !== false;
      gearSlot.setAttribute('aria-label', 'Menu');
      const speedSegHtml = `
        <div class="speed-seg-ctrl" role="group" aria-label="${L('Скорость симуляции', 'Simulation speed')}">
          <button class="speed-seg-btn ${paused ? 'paused' : ''}" data-action="pause-sim" aria-label="${L('Пауза', 'Pause')}" title="${paused ? L('Продолжить', 'Resume') : L('Пауза', 'Pause')}">${paused ? svgIcon('play', 11) : svgIcon('pause', 11)}</button>
          <button class="speed-seg-btn ${!paused && spd === 1 ? 'active' : ''}" data-action="set-speed" data-speed="1">1×</button>
          <button class="speed-seg-btn ${!paused && spd === 2 ? 'active' : ''}" data-action="set-speed" data-speed="2">2×</button>
          <button class="speed-seg-btn ${!paused && spd === 4 ? 'active' : ''}" data-action="set-speed" data-speed="4">4×</button>
        </div>
        <button class="speed-cycle-compact ${paused ? 'paused' : spd >= 2 ? 'fast' : ''}" data-action="cycle-speed-incl-pause" aria-label="${L('Скорость симуляции', 'Simulation speed')}" title="${L('Скорость: 1× → 2× → 4× → Пауза', 'Speed: 1× → 2× → 4× → Pause')}">
          ${paused ? svgIcon('pause', 11) : `${spd}×`}
        </button>
      `;
      setHtmlIfChanged(gearSlot, 'pod_gear', `
        ${speedSegHtml}
        <div class="hud-menu-wrap">
          <button class="icon-ctrl-btn hud-menu-btn ${menuOpen ? 'active' : ''}" data-action="toggle-menu-popover" aria-expanded="${menuOpen}" aria-label="${L('Меню и пауза', 'Menu & Pause')}" title="${L('Меню', 'Menu')}">
            ${svgIcon('menu', 15)}
            ${parkBgAlerts.length > 0 || totalVault > 0 ? '<span class="hub-alert-dot"></span>' : ''}
          </button>
          ${menuOpen ? `
            <div class="hud-menu-popover" role="menu">
              <div class="hud-pop-day-row">${seasonSvg(season.id, 13)} <span>${L(`День ${state.gameTime.day}`, `Day ${state.gameTime.day}`)} · ${L(season.ru, season.en)} ${formatClock(state.gameTime.minuteOfDay)}</span></div>
              <div class="hud-pop-rating-row">${svgIcon('star', 13)} <span>${L('Рейтинг парка:', 'Park Rating:')}</span> <b>${state.parkRating.toFixed(2)}</b></div>
              <button class="hud-pop-item" data-action="pause-sim">${svgIcon(paused ? 'play' : 'pause', 14)} <span>${paused ? L('Продолжить', 'Resume') : L('Пауза', 'Pause')}</span></button>
              <button class="hud-pop-item" data-action="toggle-mute">${svgIcon(soundOn ? 'volume' : 'mute', 14)} <span>${soundOn ? L('Звук: ВКЛ', 'Sound: ON') : L('Звук: ВЫКЛ', 'Sound: OFF')}</span></button>
              <button class="hud-pop-item" data-action="toggle-sfx">${svgIcon('volume', 14)} <span>${sfxOn ? L('SFX: ВКЛ', 'SFX: ON') : L('SFX: ВЫКЛ', 'SFX: OFF')}</span></button>
              <button class="hud-pop-item" data-action="toggle-music">${svgIcon('music', 14)} <span>${musicOn ? L('Музыка: ВКЛ', 'Music: ON') : L('Музыка: ВЫКЛ', 'Music: OFF')}</span></button>
              <button class="hud-pop-item" data-action="open-state-map">${svgIcon('map', 14)} <span>${L('Карта городов', 'City Map')}${totalVault > 0 ? ` (+${formatShortRubles(totalVault)})` : ''}</span></button>
              ${isLeaderboardUiVisible() ? `<button class="hud-pop-item" data-action="open-leaderboard">${svgIcon('trophy', 14)} <span>${L('Топ игроков', 'Leaderboard')}</span></button>` : ''}
              <button class="hud-pop-item" data-action="open-park-rename" data-city-id="${curCity.id}">${svgIcon('taxi', 14)} <span>${L('Название парка', 'Rename Park')}</span></button>
              <button class="hud-pop-item" data-action="open-settings">${svgIcon('settings', 14)} <span>${L('Настройки', 'Settings')}</span></button>
            </div>
          ` : ''}
        </div>
      `);
    }
  }

  // 1b. Outer bonus rail kept empty (rendered inside unified top-left #dispatch-feed card)
  const bonusRail = document.getElementById('bonus-action-rail');
  if (bonusRail) {
    bonusRail.style.display = 'none';
    setHtmlIfChanged(bonusRail, 'bonus_rail', '');
  }

  // 2. Unified top-left HUD block (quest + progress bar, Orders + Tasks 0/3, inline Gift & Spin icons)
  const feed = document.getElementById('dispatch-feed');
  if (feed) {
    const quest = getCurrentQuestStatus();
    const qPct = Math.max(0, Math.min(100, Math.round((quest.current / Math.max(1, quest.target)) * 100)));
    const sTasks = getSessionTasksStatus();
    const rushMult = getRushComboMultiplier();
    const rushRemSec = Math.max(0, Math.ceil(((state.runtime?.rushComboUntilMs || 0) - Date.now()) / 1000));
    const readyOrders = state.orders.filter((o) => checkOrderAcceptability(o).ok).length;
    const popOpen = Boolean(state.runtime.ordersPopoverOpen);
    const stPopOpen = Boolean(state.runtime.sessionTasksOpen);
    const showBoostChip = isRewardedAdSupported() && adRem <= 0 && (state.lifetimeStats?.totalTripsCompleted || 0) >= 2;
    const constructingList = Object.values(state.zones).filter((z) => z.isConstructing && z.buildRemainingSec > 0);
    const finesCount = isFeatureUnlocked('fines', state) ? (state.fines || []).length : 0;
    const bonusUnlocked = isFeatureUnlocked('bonusRail', state);
    const dailyCanClaim = Boolean(state.pendingLoginReward);
    const spinStatus = getLuckySpinStatus();
    const showBonusInline = bonusUnlocked && !state.runtime.activeModal && !state.runtime.guidedTutorial?.active;
    const exclDaysLeft = getCyberCabDaysLeft();
    const dailyBtnTitle = L(`Ежедневные награды · До Эксклюзива: ${exclDaysLeft} дн.`, `Daily Rewards · ${exclDaysLeft}d to Exclusive`);
    const bonusInlineHtml = showBonusInline ? `
      <div class="bonus-rail-inline" aria-label="${L('Бонусы', 'Bonuses')}">
        <button class="bonus-fab bonus-fab--compact bonus-fab--daily ${dailyCanClaim ? 'is-ready' : ''}" data-action="open-daily-rewards" title="${escapeHtml(dailyBtnTitle)}" aria-label="${escapeHtml(dailyBtnTitle)}">
          <span class="bonus-fab-art" aria-hidden="true">${bonusGiftSvg()}</span>
          ${dailyCanClaim ? '<span class="bonus-fab-badge" aria-hidden="true">!</span>' : `<span class="bonus-fab-badge" style="background:#a855f7;color:#fff;font-size:9px;" aria-hidden="true">${exclDaysLeft}${L('д', 'd')}</span>`}
        </button>
        <button class="bonus-fab bonus-fab--compact bonus-fab--spin ${spinStatus.canFreeSpin ? 'is-ready' : ''}" data-action="open-lucky-spin" title="${L('Колесо удачи', 'Lucky Spin')}" aria-label="${L('Колесо удачи', 'Lucky Spin')}">
          <span class="bonus-fab-art" aria-hidden="true">${bonusWheelSvg()}</span>
          ${spinStatus.canFreeSpin ? '<span class="bonus-fab-badge" aria-hidden="true">1</span>' : ''}
        </button>
      </div>
    ` : '';

    let popoverHtml = '';
    if (popOpen) {
      const topOrders = state.orders
        .map((ord) => ({ ord, check: checkOrderAcceptability(ord) }))
        .sort((a, b) => Number(Boolean(b.ord.isFlash)) - Number(Boolean(a.ord.isFlash)) || Number(b.check.ok) - Number(a.check.ok))
        .slice(0, 4);
      const ordRows = topOrders.length
        ? topOrders.map(({ ord, check }) => {
            const cls = getOrderClassConfig(ord.orderClass);
            const isExclOrd = ord.orderClass === 'exclusive';
            const exclTakesLower = !isExclOrd && check.ok && isExclusiveCar(check.crew?.car);
            const clsKey = isExclOrd ? 'business' : (ORDER_CLASS_PREVIEW_IDS.has(ord.orderClass) ? ord.orderClass : 'economy');
            const isManualBonus = Boolean(check.ok && check.crew?.driver?.isPlayer);
            const payout = Math.round(ord.fare * revMult * (isManualBonus ? 1.5 : 1.0));
            const actionBtn = check.ok
              ? `<button class="btn amber full ${ord.isFlash ? 'affordable-pulse' : ''}" data-action="accept-order" data-order-id="${ord.id}">
                  ${svgIcon('taxi', 13)} <span>${isManualBonus ? L('За руль ×1.5', 'Drive ×1.5') : L('Отправить', 'Dispatch')} · +${formatRubles(payout)}</span>
                </button>`
              : buildOrderQuickFixBtnHtml(check, ord);
            return `
              <div class="radio-order-item ${isExclOrd ? 'is-exclusive-card' : (ord.isFlash ? 'flash-order-card' : '')}" ${isExclOrd ? exclStyleAttr(null) : ''}>
                <div class="card-top" style="align-items:center;gap:8px;">
                  ${isExclOrd ? previewImg('cars/excl_sovereign_v12.webp', L(cls.ru, cls.en), 'preview-thumb--order') : previewImg(`misc/class_${clsKey}.webp`, L(cls.ru, cls.en), 'preview-thumb--order')}
                  <div style="flex:1;min-width:0;">
                    <div class="card-top">
                      <span class="pill ${isExclOrd ? 'is-exclusive-pill' : ord.orderClass}">${ord.isFlash ? '⚡ ' : ord.isBaitHigherClass ? '×2 ' : ''}${L(cls.ru, cls.en)}${ord.isVip ? ' · VIP' : ''}</span>
                      <span class="radio-fare">+${formatRubles(payout)}</span>
                    </div>
                    <div class="radio-route"><span>${formatOrderRoute(ord)} · ${formatDecimal(ord.distanceKm, 1)} ${L('км', 'km')}${exclTakesLower ? ` · +30% ${L('чай', 'tips')}` : ''}</span></div>
                  </div>
                </div>
                ${actionBtn}
              </div>
            `;
          }).join('')
        : `<div class="card-sub">${L('Ожидание вызовов...', 'Listening for rides...')}</div>`;
      popoverHtml = `
        <div class="orders-popover" role="region" aria-label="${L('Заказы', 'Orders')}">
          <div class="card-top">
            <strong>📡 ${L('Заказы', 'Orders')} (${state.orders.length}/${getMaxOrderQueueSize()})</strong>
            <div class="btn-row">
              <button class="radio-header-btn" data-action="open-hub" data-hub="orders">${L('Все', 'All')}</button>
              <button class="eco-close-btn" data-action="toggle-orders-popover" aria-label="${L('Закрыть', 'Close')}">×</button>
            </div>
          </div>
          ${ordRows}
        </div>
      `;
    } else if (stPopOpen) {
      const taskRows = sTasks.tasks.map((t) => `
        <div class="shift-task-row ${t.done ? 'done' : ''}">
          <span>${t.done ? '✅' : '○'} ${escapeHtml(t.title)}</span>
          <b>${t.current}/${t.target}</b>
        </div>
      `).join('');
      popoverHtml = `
        <div class="orders-popover shift-tasks-popover" role="region" aria-label="${L('Задачи смены', 'Shift Tasks')}">
          <div class="card-top">
            <strong>⚡ ${L(`Задачи смены (День ${state.gameTime.day})`, `Shift Tasks (Day ${state.gameTime.day})`)} · ${sTasks.doneCount}/${sTasks.totalCount}</strong>
            <button type="button" class="eco-close-btn" data-action="toggle-session-tasks" aria-label="${L('Закрыть', 'Close')}">×</button>
          </div>
          ${taskRows}
          ${sTasks.allDone && !sTasks.claimed ? `<button class="btn amber full" data-action="claim-session-tasks">🎁 ${L('Забрать: 2× (2м) + Спин', 'Claim: 2× (2m) + Spin')}</button>` : ''}
        </div>
      `;
    }

    const subPillsHtml = [
      rushMult > 1.01 ? `<span class="hud-chip rush-chip">🔥 ×${rushMult.toFixed(1)} · ${rushRemSec}${L('с', 's')}</span>` : '',
      showBoostChip ? `<button class="hud-chip boost-video-chip affordable-pulse" data-action="ad-revenue-boost">${svgIcon('video', 12)} <span>2× (5${L('м', 'm')})</span></button>` : '',
      constructingList.length > 0 && isRewardedAdSupported() ? `<button class="hud-chip build-chip" data-action="ad-speedup-build" data-zone="${constructingList[0].id}">${svgIcon('video', 12)} <span>${formatDurationCompact(constructingList[0].buildRemainingSec)}</span></button>` : '',
      finesCount > 0 ? `<button class="hud-chip fine-chip" data-action="open-hub" data-hub="fines">📄 ${finesCount}</button>` : ''
    ].filter(Boolean).join('');

    setHtmlIfChanged(feed, 'feed', `
      <div class="hud-left-mobile-rail" aria-label="${L('Быстрые действия', 'Quick Actions')}">
        <button class="hud-mrail-btn ${popOpen ? 'active' : ''} ${readyOrders > 0 ? 'has-ready' : ''}" data-action="toggle-orders-popover" title="${L('Заказы', 'Orders')}" aria-label="${L('Заказы', 'Orders')}">
          ${svgIcon('radar', 14)}
          <span class="hud-mrail-badge">${state.orders.length}</span>
        </button>
        <button class="hud-mrail-btn ${quest.completed ? 'ready' : ''}" data-action="quest-card-click" title="${escapeHtml(quest.title)}" aria-label="${escapeHtml(quest.shortLabel)}: ${escapeHtml(quest.title)}">
          ${colorSvg(quest.completed ? 'check' : 'target', 16)}
          <span class="hud-mrail-dot ${quest.completed ? 'ready' : ''}"></span>
        </button>
        <button class="hud-mrail-btn ${sTasks.allDone && !sTasks.claimed ? 'ready' : ''}" data-action="toggle-session-tasks" title="${L('Задачи смены', 'Shift Tasks')}" aria-label="${L('Задачи', 'Tasks')}">
          ${colorSvg('bolt', 15)}
          <span class="hud-mrail-badge">${sTasks.doneCount}/${sTasks.totalCount}</span>
        </button>
        ${finesCount > 0 ? `<button class="hud-mrail-btn fine" data-action="open-hub" data-hub="fines" title="${L('Штрафы', 'Fines')}" aria-label="${L('Штрафы', 'Fines')}">${colorSvg('doc', 15)}<span class="hud-mrail-badge">${finesCount}</span></button>` : ''}
        ${showBonusInline ? `
          <button class="hud-mrail-btn bonus-fab bonus-fab--daily hud-mrail-bonus ${dailyCanClaim ? 'is-ready' : ''}" data-action="open-daily-rewards" title="${L('Ежедневные награды', 'Daily Rewards')}" aria-label="${L('Ежедневные награды', 'Daily Rewards')}">
            <span class="bonus-fab-art" aria-hidden="true">${bonusGiftSvg()}</span>
            ${dailyCanClaim ? '<span class="bonus-fab-badge" aria-hidden="true">!</span>' : ''}
          </button>
          <button class="hud-mrail-btn bonus-fab bonus-fab--spin hud-mrail-bonus ${spinStatus.canFreeSpin ? 'is-ready' : ''}" data-action="open-lucky-spin" title="${L('Колесо удачи', 'Lucky Spin')}" aria-label="${L('Колесо удачи', 'Lucky Spin')}">
            <span class="bonus-fab-art" aria-hidden="true">${bonusWheelSvg()}</span>
            ${spinStatus.canFreeSpin ? '<span class="bonus-fab-badge" aria-hidden="true">1</span>' : ''}
          </button>
        ` : ''}
      </div>
      <div class="hud-left-card">
        <button id="quest-pill" class="hud-quest-row ${quest.completed ? 'ready' : ''}" data-action="quest-card-click" title="${escapeHtml(quest.title)}">
          <div class="hud-quest-head">
            <span class="hud-quest-label">${colorSvg(quest.completed ? 'check' : 'target', 14)} <span>${quest.completed ? L('Забрать', 'Claim') : escapeHtml(quest.shortLabel)} ${quest.current}/${quest.target}</span></span>
            <span class="hud-quest-right"><span class="hud-quest-rew">+${formatShortRubles(quest.reward)}</span><span class="hud-quest-chev">›</span></span>
          </div>
          <div class="hud-quest-bar"><div class="hud-quest-fill" style="width:${qPct}%"></div></div>
        </button>
        <div class="hud-left-actions">
          <button class="hud-left-btn orders-pill ${popOpen ? 'active' : ''} ${readyOrders > 0 ? 'has-ready' : ''}" data-action="toggle-orders-popover">
            ${svgIcon('radar', 12)}
            <span>${L('Заказы', 'Orders')}</span>
            <span class="hud-chip-count">${state.orders.length}</span>
          </button>
          <button class="hud-left-btn shift-pill ${sTasks.allDone && !sTasks.claimed ? 'ready' : ''}" data-action="toggle-session-tasks" title="${L('Задачи смены', 'Shift Tasks')}">
            ${colorSvg('bolt', 13)} <span>${L('Задачи', 'Tasks')} ${sTasks.doneCount}/${sTasks.totalCount}</span>
          </button>
        </div>
        ${subPillsHtml ? `<div class="hud-left-subpills">${subPillsHtml}</div>` : ''}
      </div>
      ${popoverHtml}
      ${bonusInlineHtml}
    `);
  }

  // Единый слот верхних уведомлений (максимум 1 баннер одновременно)
  renderTopNotifications();

  // 3. Manual Bay Alert Pill: DIY only (no Auto skip button — automation is strictly via hired staff)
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
        <div class="bay-alert-choice">
          <button class="bay-alert-btn" data-action="open-bay-minigame" data-car-id="${waitingCar.id}">
            ${svgIcon(iconName, 14)}
            <span>${escapeHtml(actionLbl)} · +40%</span>
          </button>
        </div>
      `;
    }
    setHtmlIfChanged(alertPill, 'bayPill', pillHtml);
  }

  // 4. Hide permanent instrument gauges (supplies live in Supply tab + red dot on More dock)
  const gaugesEl = document.getElementById('instrument-gauges');
  const resStates = Object.values(CONFIG.WAREHOUSE.RESOURCES).map((res) => {
    const cur = Math.round(getResourceStock(res.id));
    const cap = getResourceCapacity(res.id);
    const ratio = Math.max(0, Math.min(1, cur / Math.max(1, cap)));
    return { res, cur, cap, ratio, low: ratio < 0.25 };
  });
  const anyLowRes = resStates.some((r) => r.low);
  const awaitingDeliveryCount = getAwaitingReceiveDeliveries().length;

  if (gaugesEl) {
    gaugesEl.style.display = 'none';
    setHtmlIfChanged(gaugesEl, 'gauges', '');
  }

  // 5. Streamlined 4-button dock: Fleet · Base · Staff · More
  const activeHub = state.runtime.activeModal;
  const activeSub = state.runtime.modalSubTab?.[activeHub] || '';
  const pd = state.playerDriver;
  const hasBroken = state.cars.some((c) => c.isBroken);
  const hasBadDrivers = (state.drivers || []).some((d) => isDriverAccidentProne(d));
  const finesCount = isFeatureUnlocked('fines', state) ? (state.fines || []).length : 0;
  const bgAlertsCount = getInactiveCitiesAlerts().length;
  const totalVault = getTotalCityVault();
  const opp = computeSmartOpportunities(state, anyLowRes);
  const moreAlerts = finesCount + (awaitingDeliveryCount > 0 ? 1 : 0) + (anyLowRes ? 1 : 0) + bgAlertsCount;

  const seen = state.runtime.seenBadges || (state.runtime.seenBadges = {});
  const fleetDot = hasBroken && !seen.garage ? '<span class="hub-alert-dot"></span>' : opp.parkReady && !seen.garage ? '<span class="hub-ready-dot"></span>' : '';
  const staffDot = hasBadDrivers && !seen.staff ? '<span class="hub-alert-dot"></span>' : opp.canHireStaff && !seen.staff ? '<span class="hub-ready-dot"></span>' : '';
  const supplyDot = anyLowRes && !seen.supply ? '<span class="hub-alert-dot"></span>' : '';
  const moreDot = (anyLowRes && !seen.supply) ? '<span class="hub-alert-dot"></span>' : (moreAlerts > 0 && !(seen.supply && seen.fines)) ? `<span class="hub-count-badge">${moreAlerts}</span>` : opp.canUnlockCity ? '<span class="hub-ready-dot"></span>' : '';

  const mobileDrawerEl = document.getElementById('mobile-dock-drawer');
  if (mobileDrawerEl) {
    const moreHtml = `
      <div class="mobile-drawer-grid">
        <button class="mobile-drawer-btn ${activeHub === 'supply' && activeSub !== 'report' ? 'active' : ''}" data-action="open-hub" data-hub="supply" data-sub="warehouse">
          ${svgIcon('supply', 16)} <span>${L('Склад', 'Supply')}</span>
          ${supplyDot}
        </button>
        <button class="mobile-drawer-btn ${activeHub === 'supply' && activeSub === 'report' ? 'active' : ''}" data-action="open-hub" data-hub="supply" data-sub="report">
          ${svgIcon('chart', 16)} <span>${L('Финансы', 'Finance')}</span>
        </button>
        <button class="mobile-drawer-btn ${state.runtime.stateMapOpen ? 'active' : ''}" data-action="open-state-map">
          ${svgIcon('map', 16)} <span>${L('Города', 'Cities')}${totalVault > 0 ? ' 💰' : ''}</span>
          ${opp.canUnlockCity ? '<span class="hub-ready-dot"></span>' : ''}
        </button>
        <button class="mobile-drawer-btn ${activeHub === 'empire' ? 'active' : ''}" data-action="open-hub" data-hub="empire">
          ${svgIcon('empire', 16)} <span>${L('R&D / Марк.', 'R&D / Mkt')}</span>
        </button>
        ${isFeatureUnlocked('fines', state) ? `<button class="mobile-drawer-btn ${activeHub === 'fines' ? 'active' : ''}" data-action="open-hub" data-hub="fines">
          ${svgIcon('document', 16)} <span>${L('Штрафы', 'Fines')}</span>
          ${finesCount > 0 ? `<span class="hub-count-badge">${finesCount}</span>` : ''}
        </button>` : ''}
        <button class="mobile-drawer-btn ${pd.isOnLine ? 'active' : ''}" data-action="toggle-player-online">
          ${svgIcon('beacon', 16)} <span>${pd.isOnLine ? L('В смене', 'On Shift') : L('На линию', 'Go Online')}</span>
        </button>
      </div>
    `;
    setHtmlIfChanged(mobileDrawerEl, 'mobileDrawer', moreHtml);
    mobileDrawerEl.classList.toggle('open', mobileDockMenuOpen);
  }

  const dockEl = document.getElementById('cockpit-dock');
  if (dockEl) {
    const fleetActive = activeHub === 'garage' && activeSub !== 'zones';
    const baseActive = activeHub === 'garage' && activeSub === 'zones';
    setHtmlIfChanged(dockEl, 'dock', `
      <button class="dock-hub-btn ${fleetActive ? 'active' : ''}" data-action="open-hub" data-hub="garage" data-sub="fleet">
        ${svgIcon('taxi', 18)}
        <span>${L('Автопарк', 'Fleet')}</span>
        ${fleetDot}
      </button>

      <button class="dock-hub-btn ${baseActive ? 'active' : ''}" data-action="open-hub" data-hub="garage" data-sub="zones">
        ${svgIcon('building', 18)}
        <span>${L('База', 'Base')}</span>
      </button>

      <button class="dock-hub-btn ${activeHub === 'staff' ? 'active' : ''}" data-action="open-hub" data-hub="staff">
        ${svgIcon('users', 18)}
        <span>${L('Персонал', 'Staff')}</span>
        ${staffDot}
      </button>

      <button class="dock-hub-btn dock-menu-toggle ${mobileDockMenuOpen ? 'active' : ''}" data-action="toggle-mobile-menu" aria-expanded="${mobileDockMenuOpen}">
        ${svgIcon('menu', 18)}
        <span>${L('Ещё', 'More')}</span>
        ${moreDot}
      </button>
    `);
  }

  scheduleHudOffsetSync();
}

// --- ИНСПЕКТОР ЗДАНИЯ ПО КЛИКУ НА 3D-ЗДАНИЕ ---

function buildShiftWorkerCardHtml(roleId, shiftKey) {
  const shiftCfg = CONFIG.STAFF_SHIFTS[shiftKey];
  const slot = getShiftWorker(roleId, shiftKey);
  const lvl = slot?.level || 0;
  const check = canUpgradeStaffShift(roleId, shiftKey);
  const isCurrent = getCurrentShiftKey() === shiftKey;
  const hoursLbl = shiftKey === 'day' ? '08–20' : '20–08';
  const shiftWord = L('смена', 'shift');
  const sunMoon = shiftKey === 'day' ? '☀' : '☾';

  return `
    <div class="post-shift-col ${isCurrent ? 'is-now' : ''}">
      <div class="post-shift-head">
        <span>${sunMoon} ${shiftWord} ${hoursLbl}</span>
        ${isCurrent ? `<span class="post-now-dot" title="${escapeHtml(L(shiftCfg.ru, shiftCfg.en))}">●</span>` : ''}
      </div>
      ${
        lvl >= 5
          ? `<div class="post-max-badge">5/5 ★</div>`
          : `<button class="btn amber full" style="min-height:30px;padding:4px 6px;font-size:11.5px;" ${check.ok ? '' : 'disabled'} data-action="upgrade-staff-shift" data-role="${roleId}" data-shift="${shiftKey}">
              ${lvl === 0 ? `${L('Нанять', 'Hire')} · ${formatShortRubles(check.cost || 0)}` : `${L('Ур.', 'Lvl')} ${lvl} → ${formatShortRubles(check.cost || 0)}`}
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
    metricsRows.push(`<div class="pnl-item"><span>${L('Солнечная СЭС днём', 'Daytime Solar')}</span><b>+${cfg.solarKwhPerHour[lvl]} ${L('кВт·ч/ч', 'kWh/h')}</b></div>`);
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
    metricsRows.push(`<div class="pnl-item"><span>${L('Ожидание клиентов в эфире', 'Order Patience Bonus')}</span><b>+${cfg.ttlBonusSec?.[lvl] || 0}${L('с', 's')}</b></div>`);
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
      ? L('🔴 Для найма Оператора сперва постройте «📡 IT-Диспетчерская» на любом купленном участке!', '🔴 Build "📡 IT Dispatch" on any bought lot first to hire an Operator!')
      : L(`🏗️ Здание «${cfg.ru}» ещё не построено. Выкупите участок и постройте его.`, `🏗️ "${cfg.en}" is not built yet. Buy a street lot and build it.`);
    unbuiltAlertHtml = `
      <div class="req-red-alert">
        <div>${escapeHtml(redMsg)}</div>
        <button class="btn amber full" style="margin-top:8px;" data-action="open-hub" data-hub="garage" data-sub="zones">
          ${svgIcon('land', 14)} <span>${L('К участкам и стройке', 'Open Lots & Build')}</span>
        </button>
      </div>
    `;
  }

  // 2. Сотрудники этого здания (Дневная и Ночная смена)
  const staffHtml = cfg.staffRole
    ? `
      <strong>${svgIcon('users', 14)} ${L('Смены (День / Ночь)', 'Shifts (Day / Night)')}</strong>
      <div class="posts-shift-grid">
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
          <span class="pill ${on ? 'good' : 'warn'}">${on ? L('ВКЛ', 'ON') : L('ВЫКЛ', 'OFF')}</span>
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

  if (lvl >= 1 && !z.isConstructing && !z.isBroken) {
    const bSpec = getBuildingInteractionSpec(zoneId);
    if (bSpec) {
      const activeEv = getActiveBuildingEvent(zoneId);
      if (activeEv) {
        specialHtml += `
          <button class="btn amber full" data-action="building-interact" data-zone="${zoneId}">
            ${svgIcon('bolt', 15)} <span>⚡ ${escapeHtml(L(bSpec.eventTitleRu, bSpec.eventTitleEn))} (+${getCurrencySymbol()})</span>
          </button>
        `;
      } else {
        const cd = getBuildingActionCooldownRemainingHours(zoneId);
        specialHtml += `
          <button class="btn ghost full" ${cd > 0.05 ? 'disabled' : ''} data-action="building-interact" data-zone="${zoneId}" data-ondemand="1">
            ${svgIcon('wrench', 14)} <span>${escapeHtml(L(bSpec.actionRu, bSpec.actionEn))}${cd > 0.05 ? ` (${cd.toFixed(1)} ${L('ч', 'h')})` : ` (+${getCurrencySymbol()})`}</span>
          </button>
        `;
      }
    }
  }

  // 4. Улучшение и архитектура здания
  let upgradeHtml = '';
  if (z.isConstructing) {
    const pct = Math.round((1 - z.buildRemainingSec / Math.max(1, z.buildTotalSec)) * 100);
    const skipInfo = getZoneAdSkipInfo(z.id);
    upgradeHtml = `
      ${barHtml(pct, 'warn', L('Строительство и расширение...', 'Building expansion...'), formatDurationCompact(z.buildRemainingSec))}
      ${isRewardedAdSupported() ? `<button class="btn ad-hero-cta full" data-action="ad-speedup-build" data-zone="${z.id}">${svgIcon('video', 14)} <span>${formatBuildSkipBtnText(skipInfo)}</span></button>` : ''}
    `;
  } else if (lvl === 0 && cfg.placement !== 'core') {
    upgradeHtml = '';
  } else if (lvl >= cfg.maxLevel) {
    upgradeHtml = `<span class="pill good">${svgIcon('check', 14)} ${L('Максимальный уровень постройки', 'Max Architectural Level')}</span>`;
  } else {
    const upgDur = getNextZoneBuildDuration(zoneId);
    const hasToken = (state.freeUpgradeTokens || 0) > 0;
    upgradeHtml = `
      <div class="game-card accent">
        <div class="card-top">
          <strong>${L(`Следующее расширение: Ур. ${lvl + 1}`, `Next Expansion: Lvl ${lvl + 1}`)}</strong>
          <span class="pill warn">⏱️ ${formatDurationCompact(upgDur)}</span>
        </div>
        <div class="card-sub">${escapeHtml(nextVisual)}</div>
        <button class="btn amber full ${check.ok ? 'affordable-pulse' : ''}" style="margin-top:6px;" ${check.ok ? '' : 'disabled'} data-action="upgrade-zone" data-zone="${zoneId}">
          ${L('Улучшить здание', 'Upgrade Building')} — ${formatRubles(check.cost || 0)}
        </button>
        ${hasToken ? `<button class="btn emerald full affordable-pulse" style="margin-top:6px;" data-action="upgrade-zone-free" data-zone="${zoneId}">🎟️ ${L('Бесплатный купон', 'Use Free Upgrade Token')} (${state.freeUpgradeTokens})</button>` : ''}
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
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;">
          ${previewImg(getEquipmentPreviewPath(zoneId), L(cfg.ru, cfg.en), 'preview-thumb--eq')}
          <div class="card-sub" style="flex:1;">${escapeHtml(L(cfg.descRu, cfg.descEn))}</div>
        </div>
        ${chipsHtml(getZonePreviewChips(cfg, Math.max(1, lvl)))}
        ${curVisual ? `<div class="card-sub" style="margin-top:5px;color:#fcd34d;">🏗️ ${escapeHtml(curVisual)}</div>` : ''}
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

  const curTier = getCurrentCityConfig().tier || 1;
  const allForSlot = getAvailableBuildingsForSlot(slotId, { includeLockedTiers: true });
  const lotTypeChip =
    slotCfg.slotType === 'street' ? { cls: 'amber', text: L('🌆 Улица города', '🌆 City Street') }
    : slotCfg.slotType === 'roadside' ? { cls: 'amber', text: L('🛣️ У трассы', '🛣️ Roadside') }
    : slotCfg.slotType === 'across_road' ? { cls: 'good', text: L('⛽ За дорогой', '⛽ Across Rd') }
    : slotCfg.slotType === 'inflatable' ? { cls: 'good', text: L('🎈 Промо-обочина', '🎈 Promo Spot') }
    : { text: L('🏢 Двор базы', '🏢 Courtyard') };

  if (!isSlotOwned(slotId)) {
    const check = canBuyBuildSlot(slotId);
    const cost = check.cost ?? getBuildSlotPurchaseCost(slotId);
    const unlockedCnt = allForSlot.filter((z) => (z.minCityTier || 1) <= curTier).length;
    return {
      icon: 'land',
      title: `${L(slotCfg.ru, slotCfg.en)}`,
      tabsHtml: '',
      bodyHtml: `
        <div class="game-card accent">
          <div class="card-top">
            <div class="card-title-row"><span>📐 <b>${escapeHtml(L(slotCfg.ru, slotCfg.en))}</b></span></div>
            <span class="price-tag">${formatRubles(cost)}</span>
          </div>
          ${chipsHtml([lotTypeChip, { text: `🏗️ ${unlockedCnt} ${L('зд. доступно', 'buildings ready')}` }])}
          <button class="btn amber full" style="margin-top:10px;" ${check.ok ? '' : 'disabled'} data-action="buy-build-slot" data-slot="${slotId}">
            ${check.ok ? `💰 ${L('Выкупить участок', 'Buy Lot')} — ${formatRubles(cost)}` : escapeHtml(check.reason)}
          </button>
          ${buildShortfallAdBtnHtml(cost)}
        </div>
      `
    };
  }

  const unlockedList = allForSlot.filter((z) => (z.minCityTier || 1) <= curTier);
  const lockedList = allForSlot.filter((z) => (z.minCityTier || 1) > curTier);

  const cards = unlockedList.length
    ? unlockedList.map((zCfg) => {
        const check = canBuildInSlot(slotId, zCfg.id);
        const durSec = computeBuildDurationSec(zCfg.id, 1, check.cost);
        return `
          <div class="game-card slot-build-card accent">
            ${previewImg(`buildings/${zCfg.id}.webp`, L(zCfg.ru, zCfg.en), 'preview-thumb--building')}
            <div class="card-top" style="margin-top:4px;">
              <div class="card-title-row"><span><b>${escapeHtml(L(zCfg.ru, zCfg.en))}</b></span></div>
              <span class="price-tag">${formatShortRubles(check.cost ?? zCfg.costs[0])}</span>
            </div>
            ${chipsHtml([{ text: `⏱️ ${formatDurationCompact(durSec)}` }, ...getZonePreviewChips(zCfg, 1)])}
            <button class="btn amber full slot-build-btn" ${check.ok ? '' : 'disabled'} data-action="build-in-slot" data-slot="${slotId}" data-zone="${zCfg.id}">
              ${check.ok ? `🔨 ${formatRubles(check.cost)}` : escapeHtml(check.reason)}
            </button>
            ${!check.ok ? buildShortfallAdBtnHtml(check.cost ?? zCfg.costs[0]) : ''}
          </div>
        `;
      }).join('')
    : `<div class="game-card"><div class="card-sub">${L('✅ Все доступные постройки этого типа уже возведены.', '✅ All available buildings of this type are built.')}</div></div>`;

  const lockedCards = lockedList.length
    ? lockedList.map((zCfg) => `
        <div class="game-card slot-build-card" style="opacity:0.72;">
          ${previewImg(`buildings/${zCfg.id}.webp`, L(zCfg.ru, zCfg.en), 'preview-thumb--building')}
          <div class="card-top" style="margin-top:4px;">
            <div class="card-title-row"><span><b>${escapeHtml(L(zCfg.ru, zCfg.en))}</b></span></div>
            <span class="pill warn">🔒 ${L('Тир', 'Tier')} ${zCfg.minCityTier}+</span>
          </div>
          ${chipsHtml(getZonePreviewChips(zCfg, 1))}
        </div>
      `).join('')
    : '';

  return {
    icon: 'land',
    title: `${L(slotCfg.ru, slotCfg.en)}`,
    tabsHtml: '',
    bodyHtml: `
      ${chipsHtml([lotTypeChip, { cls: 'good', text: `✅ ${L('Участок ваш', 'Lot Owned')}` }])}
      <div class="cards-grid-2">${cards}</div>
      ${lockedCards ? `<strong>🔒 ${L('Откроется в следующих городах', 'Unlocks in Higher Tiers')}</strong><div class="cards-grid-2">${lockedCards}</div>` : ''}
    `
  };
}

function buildLandBuyView() {
  getState().runtime.modalSubTab.garage = 'zones';
  return buildGarageHubView();
}

function getCarStatusBadgeHtml(car) {
  const heli = isHelicopter(car);
  if (car.tirePenaltyBreakdown) {
    const rem = Math.max(0, Math.ceil(car.hardLockRealSec || 0));
    return `<span class="pill bad">${L('Штраф шины', 'Tire Lock')} ${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, '0')}</span>`;
  }
  if (car.accidentBreakdown && car.serviceTask) {
    const rem = Math.max(0, Math.ceil(car.serviceTask.remainingSec || car.accidentRepairSec || 0));
    return `<span class="pill bad">${L('ДТП · СТО', 'Crash · CTO')} ${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, '0')}</span>`;
  }
  if (car.isBroken && car.status === 'idle') {
    return `<span class="pill bad">${car.accidentBreakdown ? L('Очередь СТО (ДТП)', 'Queue (Crash)') : L('Очередь СТО', 'Repair Queue')}</span>`;
  }
  if (car.isBroken) return `<span class="pill bad">${L('Поломка', 'Broken')}</span>`;
  if (car.status === 'on_trip') return `<span class="pill comfort">${heli ? L('В небе', 'Flying') : L('В рейсе', 'On Trip')}</span>`;
  if (car.status === 'idle' && car.inCity) return `<span class="pill good">${L('В городе', 'In City')}</span>`;
  if ((car.status === 'awaiting_manual' || car.status === 'in_service' || car.status === 'in_repair') && !car.serviceTask?.arrivedAtBay) {
    return `<span class="pill warn">${L('Едет на пост', 'Driving to bay')}</span>`;
  }
  if (car.status === 'awaiting_manual' || car.serviceTask?.pausedWorkerAway) {
    return `<button class="btn amber" data-action="open-bay-minigame" data-car-id="${car.id}">${escapeHtml(getManualBayActionLabel(car, { short: true }))}</button>`;
  }
  if (car.status === 'in_service' || car.status === 'in_repair') {
    return `<span class="pill warn">${Math.ceil(car.serviceTask?.remainingSec || 0)}s</span>`;
  }
  return `<span class="pill good">${L('На базе', 'Ready')}</span>`;
}

function buildCarInspectorView() {
  const state = getState();
  const car = state.cars.find((c) => c.id === state.runtime.selectedCarId);
  if (!car) return buildGarageHubView();

  const cls = getCarClassConfig(car.class);
  const catItem = CONFIG.CARS.CATALOG.find((m) => m.key === car.modelKey);
  const drv = getDriverAssignedToCar(car.id, true);
  const ev = isElectricCar(car);
  const heli = isHelicopter(car);
  const reqTire = getRequiredTireTypeForSeason(state.gameTime.seasonIndex);
  const wrongTire = !heli && car.tires?.type !== reqTire;
  const tireStock = Math.floor(getResourceStock('tires'));
  const val = calculateCarValuation(car);
  const needsWorkshop = isCarNeedsOrInWorkshop(car);
  const sell = canSellCar(car.id);

  let driverHtml = '';
  if (drv && drv.isPlayer) {
    driverHtml = `
      <div class="game-card accent">
        <div class="card-top">
          <div>
            <div class="card-title-row">
              <strong>${escapeHtml(drv.name)}</strong>
              <span class="pill comfort">${L('Владелец · ×1.5', 'Owner · ×1.5')}</span>
            </div>
          </div>
          <span class="pill good">${L('За рулём', 'Driving')}</span>
        </div>
        <button class="btn ghost full" data-action="toggle-player-online">${L('Сойти с линии', 'Go Off Duty')}</button>
      </div>
    `;
  } else if (drv) {
    const drvRating = Number(drv.rating || 3.8);
    const stamPct = Math.max(0, Math.min(100, Math.round((drv.currentStamina / Math.max(1, drv.staminaMax)) * 100)));
    const badDrv = isDriverAccidentProne(drv, car);
    const brkLabel = getDriverBreakLabel(drv);
    const online = drv.status === 'working' && !isDriverOnActiveBreak(drv) && !isDriverSuspendedByFines(drv.id);
    const dStatus = isDriverSuspendedByFines(drv.id)
      ? L('ОТСТРАНЁН', 'SUSPENDED')
      : brkLabel || (online ? L('В смене', 'On Shift') : L('Готов', 'Ready'));
    driverHtml = `
      <button class="drv-row-card ${badDrv ? 'is-risk' : ''}" data-action="open-car-driver-detail" data-driver-id="${drv.id}">
        <div class="drv-row-top">
          <span class="drv-row-name">
            <span class="drv-status-dot ${online ? 'online' : ''}"></span>
            <span>${escapeHtml(drv.name)}</span>
            <span style="color:#fde68a;font-size:11.5px;">★ ${drvRating.toFixed(2)}</span>
          </span>
          <span class="pill ${badDrv ? 'bad' : online ? 'good' : ''}" style="font-size:10.5px;">${escapeHtml(dStatus)} ›</span>
        </div>
        <div class="drv-row-meta">
          <span>${drv.isPilot ? L('Пилот', 'Pilot') : `${drv.skill}★`} · ${formatRubles(drv.salaryPerHour)}/${L('ч', 'h')}</span>
          <span>${drv.currentStamina.toFixed(1)}/${drv.staminaMax}${L('ч', 'h')}</span>
        </div>
        <div class="stat-bar-track" style="height:4px;"><div class="stat-bar-fill ${stamPct > 25 ? 'good' : 'bad'}" style="width:${stamPct}%"></div></div>
      </button>
    `;
  } else {
    const freeCompatible = (state.drivers || []).filter(
      (d) => !d.assignedCarId && Boolean(d.isPilot) === heli
    );
    const assignSelectHtml = freeCompatible.length > 0
      ? `<select class="ui-select" style="flex:1" data-action="assign-car-driver" data-car-id="${car.id}" aria-label="${L('Назначить водителя', 'Assign Driver')}">
          <option value="">— ${L('Выбрать свободного водителя', 'Assign available driver')} —</option>
          ${freeCompatible.map((d) => `<option value="${d.id}">${escapeHtml(d.name)} (★${Number(d.rating || 3.8).toFixed(1)})</option>`).join('')}
        </select>`
      : '';
    driverHtml = `
      <div class="game-card">
        <div class="card-top">
          <strong>${heli ? L('Пилот не назначен', 'No Pilot Assigned') : L('Водитель не закреплён', 'No Driver Assigned')}</strong>
          <span class="pill warn">${L('Свободно', 'Empty')}</span>
        </div>
        <div class="btn-row">
          ${assignSelectHtml}
          <button class="btn ghost" data-action="open-hub" data-hub="staff" data-sub="drivers">${svgIcon('users', 14)} <span>${L('Штат', 'Staff')}</span></button>
        </div>
      </div>
    `;
  }

  const skipWorkshopBtn = needsWorkshop && isRewardedAdSupported()
    ? `<button class="btn ad-hero-cta full" data-action="ad-instant-repair" data-car-id="${car.id}">${svgIcon('video', 14)} <span>${L('Пропустить СТО (Видео)', 'Skip Workshop (Ad)')}</span></button>`
    : '';
  const bonusBadge = getCarClassBonusBadge(car.class);
  const carIsExcl = isExclusiveCar(car);
  const carStars = carIsExcl ? getExclusiveStars(car) : 0;
  const otherUnlockedCities = carIsExcl
    ? Object.keys(state.parks || {}).filter((cid) => cid !== state.activeCityId)
        .map((cid) => ({ id: cid, name: state.parks[cid]?.name || L(CONFIG.CITIES.find((c) => c.id === cid)?.shortRu || cid, CONFIG.CITIES.find((c) => c.id === cid)?.shortEn || cid) }))
    : [];
  const transferRowHtml = otherUnlockedCities.length > 0
    ? `<div class="btn-row" style="margin-top:6px;">
         <select class="ui-select" id="car-transfer-city-select" style="flex:1" aria-label="${L('Переместить в город', 'Transfer to city')}">
           ${otherUnlockedCities.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('')}
         </select>
         <button class="btn excl-nav-btn" data-action="transfer-excl-city" data-car-id="${car.id}">⇄ ${L('Перенести', 'Transfer')}</button>
       </div>`
    : '';
  const sellBtnHtml = carIsExcl
    ? `<button class="btn danger" ${sell.ok ? '' : 'disabled'} data-action="sell-car-confirm" data-car-id="${car.id}">🔒 ${L('Продать', 'Sell')}</button>`
    : `<button class="btn danger" ${sell.ok ? '' : 'disabled'} data-action="sell-car" data-car-id="${car.id}">${L('Продать', 'Sell')}</button>`;

  return {
    icon: 'taxi',
    title: `${carIsExcl ? '★ ' : ''}${getCarDisplayName(car)}`,
    tabsHtml: '',
    bodyHtml: `
      <button class="btn ghost" style="align-self:flex-start;" data-action="open-hub" data-hub="garage" data-sub="fleet">← ${L('Назад к автопарку', 'Back to Fleet')}</button>
      <div id="drv-3d-preview-host" class="drv-preview-box ${carIsExcl ? 'is-exclusive-box' : ''}" data-car-id="${escapeHtml(car.id)}" ${carIsExcl ? exclStyleAttr(car) : ''}><span class="drv-preview-hint">${L('↻ Тяните', '↻ Drag')}</span></div>
      <div class="game-card ${carIsExcl ? 'is-exclusive-card' : (car.isBroken || wrongTire ? 'broken' : 'accent')}" ${carIsExcl ? exclStyleAttr(car) : ''}>
        <div class="card-top">
          <div style="min-width:0;">
            <div class="card-title-row">
              <span class="pill ${carIsExcl ? 'is-exclusive-pill' : car.class}">${L(cls.ru, cls.en)}${carIsExcl ? ` · ★${carStars}` : ''}</span>
              <strong>${escapeHtml(car.plate || '—')}</strong>
            </div>
            ${chipsHtml([
              { text: getCarSeatsAndBodyLabel(car) },
              bonusBadge,
              carIsExcl ? { cls: 'amber', text: getExclusiveSourceLabel(car.obtainedSource) } : null,
              { text: `🛣️ ${formatNumber(car.mileage)} ${L('км', 'km')}` },
              { text: `🏷️ ${formatRubles(val)}` },
              heli ? { cls: 'good', text: `🛫 ${L('Площадка H', 'Helipad')}` } : { cls: wrongTire ? 'bad' : 'good', text: `🛞 ${getTireName(car.tires.type)} ${Math.round(car.tires.condition)}%` }
            ])}
          </div>
          ${getCarStatusBadgeHtml(car)}
        </div>
        ${barHtml(car.fuel, condClass(car.fuel), ev ? L('Батарея EV', 'EV Battery') : heli ? L('Авиатопливо', 'Aviation Fuel') : L('Топливо', 'Fuel Tank'), `${Math.round(car.fuel)}%`)}
        ${barHtml(car.cleanliness, condClass(car.cleanliness), heli ? L('Фюзеляж', 'Airframe') : L('Чистота кузова', 'Cleanliness'), `${Math.round(car.cleanliness)}%`)}
        ${barHtml(car.parts?.engine ?? car.condition, condClass(car.parts?.engine ?? car.condition), L('Двигатель', 'Engine'), `${Math.round(car.parts?.engine ?? car.condition)}%`)}
        ${barHtml(car.parts?.suspension ?? car.condition, condClass(car.parts?.suspension ?? car.condition), L('Подвеска', 'Suspension'), `${Math.round(car.parts?.suspension ?? car.condition)}%`)}
        ${barHtml(car.condition, condClass(car.condition), L('Общее состояние', 'Overall Condition'), `${car.condition}%`)}
        ${skipWorkshopBtn}
        <div class="btn-row">
          <button class="btn ghost" data-action="send-car-bay" data-car-id="${car.id}" data-service="refuel">${svgIcon(ev ? 'bolt' : 'fuel', 14)} <span>${L('ТРК', 'Fuel')}</span></button>
          <button class="btn ghost" data-action="send-car-bay" data-car-id="${car.id}" data-service="wash">${svgIcon('droplet', 14)} <span>${L('Мойка', 'Wash')}</span></button>
          <button class="btn ghost" data-action="send-car-bay" data-car-id="${car.id}" data-service="maintenance">${svgIcon('wrench', 14)} <span>${car.isBroken ? L('Ремонт', 'Repair') : L('ТО', 'Service')}</span></button>
          ${heli ? '' : `<button class="btn amber" data-action="drive-this-car" data-car-id="${car.id}">${svgIcon('beacon', 14)} <span>${L('За руль', 'Drive')}</span></button>`}
        </div>
        ${buildCarTireSwapButtonHtml(car, reqTire, tireStock, { full: true })}
        ${transferRowHtml}
      </div>
      <strong>${svgIcon('users', 15)} ${heli ? L('Закреплённый пилот', 'Assigned Pilot') : L('Закреплённый водитель', 'Assigned Driver')}</strong>
      ${driverHtml}
      <div class="btn-row">
        <button class="btn ghost" style="flex:1" data-action="open-hub" data-hub="garage" data-sub="fleet">${svgIcon('taxi', 14)} <span>${L('Весь автопарк', 'Full Fleet')}</span></button>
        ${sellBtnHtml}
      </div>
    `
  };
}

// --- 5 ГЛАВНЫХ ХАБОВ КОНСОЛИ ---

function buildGarageHubView() {
  const state = getState();
  const sub = state.runtime.modalSubTab.garage || 'fleet';

  const gCount = getGroundCarsCount();
  const gCap = getParkingCapacity();
  const exExtra = getExtraExclusiveCarsCount();
  const hCap = getHelipadCapacity();
  const hCount = getHeliCarsCount();
  const ownedExclMainCount = getExclusivePool({ includeWheelOnly: false }).filter((m) => Boolean(state.exclusiveCollection?.[m.key])).length;

  const tabsHtml = `
    <div class="console-tabs">
      <button class="subtab-btn ${sub === 'fleet' ? 'active' : ''}" data-action="hub-subtab" data-hub="garage" data-sub="fleet">
        ${svgIcon('taxi', 14)} <span>${L('Авто', 'Fleet')} (${gCount}/${gCap}${exExtra > 0 ? ` +★${exExtra}` : ''}${hCap > 0 ? ` · 🚁 ${hCount}/${hCap}` : ''})</span>
      </button>
      <button class="subtab-btn ${sub === 'zones' ? 'active' : ''}" data-action="hub-subtab" data-hub="garage" data-sub="zones">
        ${svgIcon('land', 14)} <span>${L('Участки', 'Lots')}</span>
      </button>
      <button class="subtab-btn ${sub === 'market' ? 'active' : ''}" data-action="hub-subtab" data-hub="garage" data-sub="market">
        ${svgIcon('tag', 14)} <span>${L('Салон', 'Market')}</span>
      </button>
      <button class="subtab-btn is-exclusive-tab ${sub === 'exclusive' ? 'active' : ''}" data-action="hub-subtab" data-hub="garage" data-sub="exclusive">
        <span>★ ${L('Эксклюзив', 'Exclusive')} (${ownedExclMainCount}/5)</span>
      </button>
    </div>
  `;

  if (sub === 'fleet') {
    const reqTire = getRequiredTireTypeForSeason(state.gameTime.seasonIndex);
    const tireStock = Math.floor(getResourceStock('tires'));
    const wrongCount = countCarsWithWrongSeasonTires();
    const tireBannerHtml = wrongCount > 0
      ? `
        <div class="game-card broken">
          <div class="card-top">
            <div>
              <strong>🛞 ${L(`Требуются: ${getTireName(reqTire)}`, `Required: ${getTireName(reqTire)}`)}</strong>
              <div class="card-sub">${L(`Не переобуто авто: ${wrongCount} · на складе: ${tireStock} компл.`, `Cars needing swap: ${wrongCount} · warehouse: ${tireStock} sets`)}</div>
            </div>
            <span class="pill bad">${wrongCount}</span>
          </div>
          <div class="btn-row">
            <button class="btn amber" style="flex:1" data-action="swap-all-tires">${svgIcon('tire', 14)} <span>${L(`Переобуть все (${wrongCount})`, `Swap All (${wrongCount})`)}</span></button>
            ${tireStock <= 0 ? `<button class="btn ghost" data-action="open-hub" data-hub="supply" data-sub="warehouse">${svgIcon('supply', 14)} <span>${L('Заказать шины', 'Order Tires')}</span></button>` : ''}
          </div>
        </div>
      `
      : '';

    const needsServiceCount = state.cars.filter((c) => carMatchesClassFilter(c.class, 'needs_service', c)).length;
    const fleetExclCount = state.cars.filter((c) => isExclusiveCar(c)).length;
    const fleetFilterBarHtml = buildClassFilterBarHtml(
      fleetClassFilter,
      state.cars.map((c) => c.class),
      'fleet-class-filter',
      { showNeedsService: true, needsCount: needsServiceCount, exclusiveCount: fleetExclCount }
    );
    const filteredCars = state.cars
      .filter((c) => carMatchesClassFilter(c.class, fleetClassFilter, c))
      .sort((a, b) => Number(isExclusiveCar(b)) - Number(isExclusiveCar(a)));
    const cards = filteredCars.length
      ? filteredCars
          .map((car) => {
            const cls = getCarClassConfig(car.class);
            const drv = getDriverAssignedToCar(car.id, true);
            const ev = isElectricCar(car);
            const heli = isHelicopter(car);
            const carIsExcl = isExclusiveCar(car);
            const carStars = carIsExcl ? getExclusiveStars(car) : 0;
            const wrongTire = !heli && car.tires?.type !== reqTire;
            const needsCare = Boolean(car.isBroken || wrongTire || car.fuel < 45 || car.cleanliness < 62 || car.condition < 64);
            const statusText = car.isBroken
              ? L('Поломка', 'Broken')
              : car.status === 'on_trip'
                ? (heli ? L('В небе', 'Flying') : L('В рейсе', 'On Trip'))
                : car.status === 'idle' && car.inCity
                  ? L('В городе', 'In City')
                  : (car.status === 'in_service' || car.status === 'in_repair' || car.status === 'awaiting_manual')
                    ? L('На посте', 'At Bay')
                    : L('На базе', 'Ready');
            const statusCls = car.isBroken ? 'bad' : car.status === 'on_trip' ? 'comfort' : (car.status === 'in_service' || car.status === 'in_repair' || car.status === 'awaiting_manual') ? 'warn' : 'good';
            const minPct = Math.min(Math.round(car.fuel), Math.round(car.cleanliness), Math.round(car.condition));
            return `
              <button class="car-row-card ${carIsExcl ? 'is-exclusive-card' : (car.isBroken || wrongTire ? 'is-broken' : '')}" ${carIsExcl ? exclStyleAttr(car) : ''} data-action="inspect-car" data-car-id="${car.id}">
                <div class="car-compact-head">
                  ${previewImg(getCarPreviewPath(car), getCarDisplayName(car), 'preview-thumb--car-compact')}
                  <div class="car-compact-meta">
                    <div class="car-row-top">
                      <div class="card-title-row" style="min-width:0;">
                        <span class="pill ${carIsExcl ? 'is-exclusive-pill' : car.class}">${carIsExcl ? `★${carStars} ${L('Эксклюзив', 'Exclusive')}` : L(cls.ru, cls.en)}</span>
                        <span class="car-compact-name">${escapeHtml(getCarDisplayName(car))}</span>
                      </div>
                      <span class="pill ${statusCls}" style="flex-shrink:0;">${statusText} ›</span>
                    </div>
                    <div class="car-row-sub">
                      <span>${drv ? escapeHtml(drv.name) : (heli ? L('Без пилота', 'No pilot') : L('Без вод.', 'No driver'))}</span>
                      <span>·</span>
                      <span>${colorSvg(ev ? 'bolt' : 'fuel', 12)} ${Math.round(car.fuel)}%</span>
                      <span>·</span>
                      <span>${Math.round(car.condition)}%</span>
                      ${(() => {
                        const t = CONFIG.CARS.CATALOG.find((m) => m.key === car.modelKey);
                        const mult = t?.fareMult && !carIsExcl ? t.fareMult : 1.0;
                        return mult > 1.01 ? `<span class="pill good" style="font-size:10px;padding:1px 5px;">×${mult.toFixed(2)}</span>` : '';
                      })()}
                      ${wrongTire ? `<span class="pill bad" style="font-size:10px;padding:1px 5px;">${L('Шины', 'Tires')}</span>` : ''}
                    </div>
                    <div class="stat-bar-track" style="height:4px;"><div class="stat-bar-fill ${needsCare ? (car.isBroken || minPct < 35 ? 'bad' : 'warn') : 'good'}" style="width:${Math.max(0, Math.min(100, minPct))}%"></div></div>
                  </div>
                </div>
              </button>
            `;
          })
          .join('')
      : `<div class="game-card"><div class="card-sub">${L('В этой категории пока нет машин.', 'No vehicles in this category yet.')}</div></div>`;

    const tuneAllCost = Math.round(state.cars.length * ((CONFIG.INITIAL?.MONEY || 0) >= 5000 ? 4500 : 120));
    const tuneAllBannerHtml = state.cars.length >= 2
      ? `
        <div class="game-card accent">
          <div class="card-top">
            <strong>🛠️ ${L('Обслужить весь парк', 'Tune All Fleet')} (${state.cars.length})</strong>
            <div class="btn-row" style="flex-wrap:nowrap;flex-shrink:0;">
              <button class="btn amber" ${state.money >= tuneAllCost ? '' : 'disabled'} data-action="tune-all-cash" data-cost="${tuneAllCost}">${formatShortRubles(tuneAllCost)}</button>
              ${isRewardedAdSupported() ? `<button class="btn emerald" data-action="ad-tune-all">${svgIcon('video', 13)} <span>${L('Видео', 'Ad')}</span></button>` : ''}
            </div>
          </div>
        </div>
      `
      : '';

    return { icon: 'taxi', title: L('Парк и Территория', 'Park & Fleet'), tabsHtml, bodyHtml: `<div class="cards-stack">${tuneAllBannerHtml}${fleetFilterBarHtml}${tireBannerHtml}${cards}</div>` };
  }

  if (sub === 'zones') {
    const activeBuilds = Object.values(state.zones).filter((bz) => bz.isConstructing && bz.buildRemainingSec > 0);
    const speedup = isRewardedAdSupported()
      ? activeBuilds
          .map((bz) => {
            const bCfg = CONFIG.ZONES[bz.id];
            const skipInfo = getZoneAdSkipInfo(bz.id);
            const prefix = activeBuilds.length > 1 && bCfg ? `${escapeHtml(L(bCfg.ru, bCfg.en))}: ` : '';
            return `<button class="btn ad-hero-cta full" data-action="ad-speedup-build" data-zone="${bz.id}">${svgIcon('video', 15)} <span>${prefix}${formatBuildSkipBtnText(skipInfo)}</span></button>`;
          })
          .join('')
      : '';

    const fenceLvl = getParkFenceLevel(state);
    const curCity = getCurrentCityConfig();
    const lotIds = getCityLotIds(curCity);
    const ownedCount = lotIds.filter((sid) => isSlotOwned(sid)).length;
    const uniqCfg = curCity.uniqueZoneId ? CONFIG.ZONES[curCity.uniqueZoneId] : null;
    const uniqBuilt = uniqCfg && (state.zones[uniqCfg.id]?.level || 0) >= 1;

    const compoundCardHtml = `
      <div class="game-card accent">
        <div class="card-top">
          <strong>${curCity.emoji || '🏢'} ${escapeHtml(L(curCity.shortRu || curCity.ru, curCity.shortEn || curCity.en))} · ${L('База', 'Base')}</strong>
          <span class="pill good">🧱 ${fenceLvl}/5</span>
        </div>
        ${chipsHtml([
          { cls: 'good', text: `📐 ${L('Участки', 'Lots')}: ${ownedCount}/${lotIds.length}` },
          { cls: 'amber', text: `💰 ${L('Чек', 'Fare')} ×${curCity.fareScale.toFixed(1)}` },
          uniqCfg ? { cls: uniqBuilt ? 'good' : 'amber', text: `${uniqCfg.emoji || '★'} ${L(uniqCfg.ru, uniqCfg.en)}` } : null
        ])}
      </div>
    `;

    const acrossSlotUsed = Boolean(state.buildSlots?.slot_across_fuel?.buildingId);
    const rfCfg = CONFIG.ZONES.roadside_fuel;
    const acrossFuelCardHtml = !acrossSlotUsed && rfCfg
      ? `
        <div class="game-card slot-build-card accent">
          ${previewImg('buildings/roadside_fuel.webp', L(rfCfg.ru, rfCfg.en), 'preview-thumb--building')}
          <div class="card-top" style="margin-top:4px;">
            <div class="card-title-row"><span><b>${escapeHtml(L(rfCfg.ru, rfCfg.en))}</b></span></div>
            <span class="pill good">${L('Через дорогу', 'Across Rd')}</span>
          </div>
          ${chipsHtml(getZonePreviewChips(rfCfg, 1))}
          <button class="btn amber full slot-build-btn" data-action="open-slot-build" data-slot="slot_across_fuel">
            ⛽ ${L('Построить АЗС', 'Build Fuel Plaza')}
          </button>
        </div>
      `
      : '';

    const unbuiltLots = lotIds.filter((sid) => !state.buildSlots?.[sid]?.buildingId);
    const lotsHtml = unbuiltLots.length
      ? unbuiltLots.map((sid) => {
          const sCfg = getSlotConfig(sid);
          const owned = isSlotOwned(sid);
          if (owned) {
            return `
              <div class="game-card slot-build-card accent">
                ${previewImg('misc/lot_open.webp', L(sCfg?.ru || sid, sCfg?.en || sid), 'preview-thumb--lot')}
                <div class="card-top" style="margin-top:4px;">
                  <div class="card-title-row"><span><b>${escapeHtml(L(sCfg?.ru || sid, sCfg?.en || sid))}</b></span></div>
                  <span class="pill good">${L('Свободен', 'Open')}</span>
                </div>
                <button class="btn amber full slot-build-btn" data-action="open-slot-build" data-slot="${sid}">
                  🏗️ ${L('Построить', 'Build')}
                </button>
              </div>
            `;
          }
          const check = canBuyBuildSlot(sid);
          const cost = check.cost ?? getBuildSlotPurchaseCost(sid);
          return `
            <div class="game-card slot-build-card">
              ${previewImg('misc/lot_buy.webp', L(sCfg?.ru || sid, sCfg?.en || sid), 'preview-thumb--lot')}
              <div class="card-top" style="margin-top:4px;">
                <div class="card-title-row"><span><b>${escapeHtml(L(sCfg?.ru || sid, sCfg?.en || sid))}</b></span></div>
                <span class="pill warn">${formatShortRubles(cost)}</span>
              </div>
              <button class="btn amber full slot-build-btn" ${check.ok ? '' : 'disabled'} data-action="buy-build-slot" data-slot="${sid}">
                ${check.ok ? `💰 ${L('Купить', 'Buy')} ${formatShortRubles(cost)}` : escapeHtml(check.reason)}
              </button>
            </div>
          `;
        }).join('')
      : `<div class="game-card"><span class="pill good">✅ ${L('Все участки застроены', 'All lots built')}</span></div>`;

    const builtHtml = Object.values(CONFIG.ZONES)
      .filter((cfg) => (state.zones[cfg.id]?.level || 0) >= 1 || state.zones[cfg.id]?.isConstructing)
      .map((cfg) => {
        const z = state.zones[cfg.id];
        const dem = canDemolishZone(cfg.id);
        return `
          <div class="game-card ${z.isBroken ? 'broken' : 'accent'}">
            ${previewImg(`buildings/${cfg.id}.webp`, L(cfg.ru, cfg.en), 'preview-thumb--building')}
            <div class="card-top" style="margin-top:6px;">
              <div class="card-title-row"><b>${escapeHtml(L(cfg.ru, cfg.en))}</b></div>
              <span class="pill good">${z.level}/${cfg.maxLevel}</span>
            </div>
            ${chipsHtml(getZonePreviewChips(cfg, Math.max(1, z.level)))}
            <div class="btn-row" style="margin-top:6px;">
              <button class="btn ghost" style="flex:1" data-action="inspect-building" data-zone="${cfg.id}">
                ${L('Открыть', 'Open')}
              </button>
              ${
                dem.ok && cfg.placement !== 'core'
                  ? `<button class="btn danger" data-action="demolish-zone" data-zone="${cfg.id}" title="${L('Снести (+50%)', 'Demolish (+50%)')}">${svgIcon('trash', 13)}</button>`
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
          <span>${bCfg ? `${bCfg.emoji || '🎈'} ` : '🎈 '}${escapeHtml(L(sCfg?.ru || sid, sCfg?.en || sid))}${bCfg ? ` · <b>${escapeHtml(L(bCfg.ru, bCfg.en))} (${bZone?.level || 1})</b>` : ''}</span>
          ${
            bCfg
              ? `<button class="btn ghost" data-action="inspect-building" data-zone="${bId}">${L('Открыть', 'Open')}</button>`
              : `<button class="btn amber" data-action="open-slot-build" data-slot="${sid}">+ ${L('Поставить', 'Add')}</button>`
          }
        </div>
      `;
    }).join('');
    const inflChips = [
      infl.fuelTrafficBonus > 0 ? { cls: 'good', text: `⛽ +${Math.round(infl.fuelTrafficBonus * 100)}%` } : null,
      infl.shopTrafficBonus > 0 ? { cls: 'good', text: `🛍️ +${Math.round(infl.shopTrafficBonus * 100)}%` } : null,
      infl.cafeBonus > 0 ? { cls: 'good', text: `☕ +${Math.round(infl.cafeBonus * 100)}%` } : null,
      infl.demandBonus > 0 ? { cls: 'good', text: `📈 +${Math.round(infl.demandBonus * 100)}%` } : null
    ];

    const inflatablesCardHtml = `
      <div class="game-card accent">
        <div class="card-top">
          <strong>🎈 ${L('Надувные зазывалы', 'Air-Dancers')}</strong>
        </div>
        ${chipsHtml(inflChips)}
        <div class="pnl-list" style="margin-top:6px;">${inflRowsHtml}</div>
      </div>
    `;

    return {
      icon: 'land',
      title: L('Участки и Здания', 'Lots & Buildings'),
      tabsHtml,
      bodyHtml: `
        ${speedup}
        ${compoundCardHtml}
        <strong>📍 ${L('Свободные участки', 'Available Lots')} (${unbuiltLots.length})</strong>
        <div class="cards-grid-2">${lotsHtml}</div>
        ${acrossFuelCardHtml}
        ${inflatablesCardHtml}
        <strong>🏢 ${L('Активные здания', 'Active Buildings')}</strong>
        <div class="cards-grid-2">${builtHtml}</div>
      `
    };
  }

  if (sub === 'exclusive') {
    const exclCatalog = getExclusivePool({ includeWheelOnly: true });
    const hasWheelTrophy = Boolean(state.exclusiveCollection?.biz_roulette_gt);
    const unlockedCount = Object.keys(state.parks || {}).length;
    const cityLabel = (cid) => {
      const p = state.parks?.[cid];
      const cfg = CONFIG.CITIES.find((c) => c.id === cid);
      return p?.name || L(cfg?.shortRu || cfg?.ru || cid, cfg?.shortEn || cfg?.en || cid);
    };
    const exclGridHtml = exclCatalog.map((tpl) => {
      const entry = state.exclusiveCollection?.[tpl.key];
      const loc = findExclusiveCarLocation(tpl.key, state);
      const ownedCar = loc?.car || null;
      const isOwned = Boolean(entry || ownedCar);
      const stars = isOwned ? getExclusiveStars(tpl.key) : 0;
      const inOtherCity = Boolean(loc && !loc.isActiveCity);
      const modelChips = getExclusiveModelStatChips(tpl, stars || 1);
      if (ownedCar && unlockedCount > 1) {
        modelChips.push({ cls: inOtherCity ? 'amber' : 'good', text: `📍 ${cityLabel(loc.cityId)}` });
      }
      return `
        <div class="game-card excl-col-card ${isOwned ? 'is-exclusive-card' : 'is-locked'}" ${exclStyleAttr(tpl)}>
          <div class="excl-col-top">
            <span class="pill ${isOwned ? 'is-exclusive-pill' : ''}">${tpl.wheelOnly ? L('🎡 Колесо', '🎡 Wheel Only') : `★ ${L('Эксклюзив', 'Exclusive')}`}</span>
            ${isOwned ? `<span class="excl-stars-sm">${'★'.repeat(stars)}${'☆'.repeat(Math.max(0, 3 - stars))}</span>` : '<span class="excl-stars-sm">?</span>'}
          </div>
          <div class="excl-col-img">
            ${previewImg(`cars/${tpl.key}.webp`, isOwned ? L(tpl.ru, tpl.en) : '?', isOwned ? 'preview-thumb--car-compact' : 'preview-thumb--car-compact excl-silhouette')}
          </div>
          <div class="excl-col-name">${escapeHtml(L(tpl.ru, tpl.en))}</div>
          ${chipsHtml(modelChips)}
          <div class="card-bottom-actions">
            ${isOwned && ownedCar
              ? (inOtherCity
                ? `<button class="btn excl-nav-btn full" data-action="move-excl-here" data-car-id="${ownedCar.id}">⇄ ${L('Перенести сюда', 'Move Here')}</button>`
                : `<button class="btn amber full" data-action="inspect-car" data-car-id="${ownedCar.id}">${L('К машине ›', 'Open Car ›')}</button>`)
              : tpl.wheelOnly
                ? `<button class="btn excl-nav-btn full" data-action="open-lucky-spin">🎡 ${L('К Колесу удачи', 'Go to Lucky Wheel')}</button>`
                : `<div class="btn-row" style="width:100%;">
                     <button class="btn excl-nav-btn" style="flex:1" data-action="open-lucky-spin">🎡 ${L('Колесо', 'Wheel')}</button>
                     <button class="btn ghost" style="flex:1" data-action="open-daily-rewards">🎁 ${L('День 7', 'Day 7')}</button>
                   </div>`
            }
          </div>
        </div>
      `;
    }).join('');
    return {
      icon: 'diamond',
      title: L('Коллекция Эксклюзивов', 'Exclusive Collection'),
      tabsHtml,
      bodyHtml: `
        <div class="game-card is-exclusive-card">
          <div class="excl-section-head" style="margin:0;">
            <div>
              <strong>★ ${L(`Собрано эксклюзивов: ${ownedExclMainCount}/5`, `Exclusives Collected: ${ownedExclMainCount}/5`)}</strong>
              <div class="card-sub">${L('Не продаются в салоне — получайте в Колесе удачи и на 7-й день наград.', 'Not sold in the dealership — earn them via Lucky Wheel and Day 7 rewards.')}</div>
            </div>
            <span class="pill is-exclusive-pill">${hasWheelTrophy ? L('Трофей: есть', 'Trophy: owned') : L('Не продаются', 'Not for sale')}</span>
          </div>
        </div>
        <div class="excl-collection-grid">${exclGridHtml}</div>
      `
    };
  }

  // sub === 'market'
  if (marketClassFilter === 'exclusive') marketClassFilter = 'all';
  const loanCfg = CONFIG.BANK?.STARTER_AUTO_LOAN || { MARKUP_RATE: 0.15, TRIP_REPAY_RATE: 0.20 };
  const loanAvailable = !state.bank?.starterAutoLoanUsed;
  const loanMarkupPct = Math.round((loanCfg.MARKUP_RATE || 0.15) * 100);
  const loanTripPct = Math.round((loanCfg.TRIP_REPAY_RATE || 0.20) * 100);
  const loanPromoHtml = loanAvailable
    ? `
      <div class="game-card accent loan-promo-card">
        <div class="card-top">
          <div>
            <div class="card-title-row"><span>🏦 <b>${L('Стартовый автокредит $0', 'Starter Auto Loan $0')}</b></span></div>
            <div class="card-sub">${L(`1 раз за игру: любое Б/У авто класса Эконом с первым взносом $0 (+${loanMarkupPct}% переплата, автоматическое списание ${loanTripPct}% с заказов).`, `One-time per game: any Used Economy car with $0 down (+${loanMarkupPct}% markup, ${loanTripPct}% auto-deducted from trips).`)}</div>
          </div>
          <span class="pill good">${L('Доступен', 'Available')}</span>
        </div>
      </div>
    `
    : '';

  const marketRegularCatalog = CONFIG.CARS.CATALOG.filter((item) => !item.shopHidden);
  const marketAllClasses = [
    ...state.usedCarMarket.offers.map((o) => o.class),
    ...marketRegularCatalog.map((item) => item.carClass)
  ];
  const marketFilterBarHtml = buildClassFilterBarHtml(marketClassFilter, marketAllClasses, 'market-class-filter', { showExclusive: false });
  const filteredUsed = state.usedCarMarket.offers.filter((o) => carMatchesClassFilter(o.class, marketClassFilter));
  const usedCards = filteredUsed.length
    ? filteredUsed
        .map((o) => {
          const check = canBuyUsedCar(o.id);
          const loanCheck = o.class === 'economy' && loanAvailable ? canTakeStarterAutoLoan(o.id) : null;
          const loanTotal = Math.round(o.price * (1 + (loanCfg.MARKUP_RATE ?? 0.15)));
          const cls = getCarClassConfig(o.class);
          const name = getLang() === 'en' ? o.nameEn : o.name;
          const bonusBadge = getCarClassBonusBadge(o.class);
          const actionBtn = check.reasonCode === 'parking_full'
            ? `<button class="btn ghost full" style="margin-top:6px;" data-action="open-hub" data-hub="garage" data-sub="zones">${escapeHtml(check.reason)}</button>`
            : `<button class="btn full" style="margin-top:6px;" ${check.ok ? '' : 'disabled'} data-action="buy-used-car" data-offer-id="${o.id}">${check.ok ? `🚕 ${formatRubles(o.price)}` : escapeHtml(check.reason)}</button>`;
          return `
            <div class="game-card car-compact-card ${o.class === 'economy' && loanAvailable ? 'accent' : ''}">
              <div class="car-compact-head">
                ${previewImg(getCarPreviewPath(o.modelKey, true), name, 'preview-thumb--car-compact')}
                <div class="car-compact-meta">
                  <div class="card-top" style="gap:6px;align-items:flex-start;">
                    <div class="card-title-row"><span class="pill ${o.class}">${L(cls.ru, cls.en)}</span> <span class="car-compact-name">${escapeHtml(name)}</span></div>
                    <span class="price-tag">${formatShortRubles(o.price)}</span>
                  </div>
                  ${chipsHtml([{ text: getCarSeatsAndBodyLabel(o.modelKey) }, getCarClassBonusBadge(o.class, o.modelKey), { text: `🔧 ${o.condition}%` }, { cls: 'good', text: `🏷️ −${o.discountPercent}%` }])}
                </div>
              </div>
              <div class="card-bottom-actions">
                ${actionBtn}
                ${!check.ok && check.reasonCode !== 'parking_full' ? buildShortfallAdBtnHtml(o.price) : ''}
                ${
                  loanCheck
                    ? `<button class="btn emerald full" style="margin-top:5px;" ${loanCheck.ok ? '' : 'disabled'} data-action="buy-used-car-loan" data-offer-id="${o.id}">
                        ${loanCheck.ok ? `🏦 ${L('В кредит ($0)', 'Loan ($0)')} · ${formatShortRubles(loanTotal)}` : escapeHtml(loanCheck.reason)}
                      </button>`
                    : ''
                }
              </div>
            </div>
          `;
        })
        .join('')
    : `<div class="game-card"><div class="card-sub">${L('Нет предложений этого класса на вторичном рынке.', 'No used listings in this class.')}</div></div>`;

  const filteredNew = marketRegularCatalog.filter((item) => carMatchesClassFilter(item.carClass, marketClassFilter));
  const newCards = filteredNew.length
    ? filteredNew.map((item) => {
        const check = canBuyNewCar(item.key);
        const cls = getCarClassConfig(item.carClass);
        const effPrice = getEffectiveNewCarPrice(item.price);
        const upkeepScaled = Math.round(cls.dailyUpkeep * getCityPriceScale());
        const bonusBadge = getCarClassBonusBadge(item.carClass, item);
        const actionBtn = check.reasonCode === 'parking_full'
          ? `<button class="btn ghost full" style="margin-top:6px;" data-action="open-hub" data-hub="garage" data-sub="zones">${escapeHtml(check.reason)}</button>`
          : `<button class="btn amber full ${check.ok ? 'affordable-pulse' : ''}" style="margin-top:6px;" ${check.ok ? '' : 'disabled'} data-action="buy-new-car" data-key="${item.key}">${check.ok ? `🛒 ${formatRubles(effPrice)}` : escapeHtml(check.reason)}</button>`;
        return `
          <div class="game-card car-compact-card accent">
            <div class="car-compact-head">
              ${previewImg(getCarPreviewPath(item.key, false), L(item.ru, item.en), 'preview-thumb--car-compact')}
              <div class="car-compact-meta">
                <div class="card-top" style="gap:6px;align-items:flex-start;">
                  <div class="card-title-row"><span class="pill ${item.carClass}">${L(cls.ru, cls.en)}</span> <span class="car-compact-name">${escapeHtml(L(item.ru, item.en))}</span></div>
                  <span class="price-tag">${formatShortRubles(effPrice)}</span>
                </div>
                ${chipsHtml([
                  { text: getCarSeatsAndBodyLabel(item) },
                  bonusBadge,
                  { text: `🔧 ${formatShortRubles(upkeepScaled)}/${L('дн', 'd')}` }
                ])}
              </div>
            </div>
            <div class="card-bottom-actions">
              ${actionBtn}
              ${!check.ok && check.reasonCode !== 'parking_full' ? buildShortfallAdBtnHtml(effPrice) : ''}
            </div>
          </div>
        `;
      }).join('')
    : `<div class="game-card"><div class="card-sub">${L('В салоне нет моделей этого класса.', 'No dealership models in this class.')}</div></div>`;

  return {
    icon: 'taxi',
    title: L('Автосалон', 'Dealership'),
    tabsHtml,
    bodyHtml: `
      ${marketFilterBarHtml}
      ${loanPromoHtml}
      <strong>🚕 ${L('С пробегом', 'Used Market')}</strong>
      <div class="cards-stack">${usedCards}</div>
      <strong>✨ ${L('Новые авто и EV', 'New Cars & EVs')}</strong>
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
    const restockAll = previewRestockAllCost();

    let qIdx = 0;
    const transit = state.warehouse.deliveries
      .map((d) => {
        if (d.status === 'queued') {
          qIdx += 1;
          return `<span class="pill comfort">${svgIcon('supply', 12)} ${L('Очередь', 'Queue')} #${qIdx} (+${formatDecimal(d.amount, 1)})</span>`;
        }
        return `<span class="pill warn">${svgIcon('supply', 12)} ${L('В пути:', 'En route:')} +${formatDecimal(d.amount, 1)} (${Math.ceil(d.remainingSec)}${L('с', 's')})</span>`;
      })
      .join(' ');

    const renderResCard = (res) => {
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
            ${L(b.ru, b.en).split(' ')[0]} ${prev.amount ? `(+${formatDecimal(prev.amount, 1)} · ${formatRubles(prev.cost)})` : ''}
          </button>
        `;
      }).join('');

      const upgradeBtnHtml = sLvl >= maxLvl
        ? `<span class="pill good">${L('Макс. склад', 'Max Storage')} ${L('Ур.', 'Lvl')} ${sLvl}</span>`
        : `<button class="btn ghost full" ${state.money >= upgCost ? '' : 'disabled'} data-action="upgrade-warehouse" data-res="${res.id}">
            ${svgIcon('building', 14)} <span>${L(`Расширить склад (Ур. ${sLvl}→${sLvl + 1})`, `Expand Storage (Lvl ${sLvl}→${sLvl + 1})`)} — ${formatRubles(upgCost)}</span>
          </button>`;

      return `
        <div class="game-card ${pct <= 15 ? 'broken' : ''}">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
            ${previewImg(`resources/${res.id}.webp`, L(res.ru, res.en), 'preview-thumb--res')}
            <div style="flex:1;min-width:0;">
              <div class="card-title-row" style="font-size:12.5px;"><span>${escapeHtml(L(res.ru, res.en))}</span> ${marketBadge}</div>
              <div style="font-size:11.5px;color:#e2e8f0;margin-top:2px;"><b>${formatNumber(cur)}/${formatNumber(cap)}</b> ${L(res.unitRu, res.unitEn)}</div>
            </div>
          </div>
          ${barHtml(pct, pct >= 25 ? 'good' : 'bad', `${getCurrencySymbol()}${marketUnit}`, `${L('Скл.', 'Lvl')} ${sLvl}/${maxLvl}`)}
          <div class="btn-row">${btns}</div>
          ${upgradeBtnHtml}
        </div>
      `;
    };

    const allResources = Object.values(CONFIG.WAREHOUSE.RESOURCES);
    const fuelCards = allResources.filter((r) => r.group === 'fuel').map(renderResCard).join('');
    const serviceCards = allResources.filter((r) => r.group !== 'fuel').map(renderResCard).join('');

    return {
      icon: 'supply',
      title: L('Склад и Закупки (2 группы)', 'Supply Depot (2 Groups)'),
      tabsHtml,
      bodyHtml: `
        <div class="game-card accent">
          <strong>🏭 ${L('Поставщик', 'Supplier Tier')}</strong>
          <div class="btn-row" style="margin-top:6px;">${tierBtns}</div>
          <div class="card-sub" style="margin-top:4px;">${escapeHtml(L(tierInfo.descRu, tierInfo.descEn))}</div>
        </div>
        <div class="btn-row">
          <button class="btn amber ${restockAll.ok && restockAll.orderCount > 0 ? 'affordable-pulse' : ''}" style="flex:1" ${restockAll.ok && restockAll.orderCount > 0 ? '' : 'disabled'} data-action="restock-all-supplies">
            ⚡ <span>${restockAll.orderCount > 0 ? `${L('Закупить всё', 'Restock All')} (${formatRubles(restockAll.totalCost)})` : L('Склад заполнен', 'All Stocks Full')}</span>
          </button>
          ${isRewardedAdSupported() ? `<button class="btn emerald" style="flex:1" data-action="ad-supply-drop">${svgIcon('video', 15)} <span>${L('Снабжение +100% (Видео)', 'Free +100% (Ad)')}</span></button>` : ''}
        </div>
        ${isFeatureUnlocked('warehouseAuto', state) ? `
          <div class="game-card">
            <div class="card-top">
              <span>🤖 <b>${L('Авто-заказ склада (<28%)', 'Auto-Restock (<28%)')}</b></span>
              <button class="btn ${state.warehouse?.autoRestock ? 'emerald' : 'ghost'}" data-action="toggle-auto-restock">${state.warehouse?.autoRestock ? L('ВКЛ', 'ON') : L('ВЫКЛ', 'OFF')}</button>
            </div>
          </div>
        ` : ''}
        ${transit ? `<div class="btn-row">${transit}</div>` : ''}
        <strong>⛽ ${L('Топливо и Электроэнергия', 'Fuel & EV Power')}</strong>
        <div class="cards-grid-2">${fuelCards}</div>
        <strong>🛠️ ${L('Сервис и Обслуживание', 'Service & Care')}</strong>
        <div class="cards-grid-2">${serviceCards}</div>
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
        ${svgIcon('wrench', 14)} <span>${L('Посты', 'Posts')}</span>
      </button>
      <button class="subtab-btn ${sub === 'drivers' ? 'active' : ''}" data-action="hub-subtab" data-hub="staff" data-sub="drivers">
        ${svgIcon('users', 14)} <span>${L('Водители', 'Drivers')} (${state.drivers.length})</span>
      </button>
      <button class="subtab-btn ${sub === 'research' ? 'active' : ''}" data-action="hub-subtab" data-hub="staff" data-sub="research">
        ${svgIcon('cpu', 14)} <span>${L('Наука', 'R&D')}</span>
      </button>
    </div>
  `;

  if (sub === 'specialists') {
    const cards = Object.values(CONFIG.STAFF_ROLES)
      .map((role) => {
        const zBuilt = !role.zoneId || getZoneLevel(role.zoneId) >= 1;
        const reqZoneCfg = role.zoneId ? CONFIG.ZONES[role.zoneId] : null;
        const detailOpen = openPostDetailRoleId === role.id;
        const curShiftKey = getCurrentShiftKey();
        const curLvl = Math.max(1, getShiftWorker(role.id, curShiftKey)?.level || 1);
        const wage = getStaffShiftHourlyWage(role.id, curShiftKey);
        const spdTxt = role.serviceSecByLevel
          ? `${L('Работа:', 'Time:')} ${role.serviceSecByLevel[curLvl]}${L('с', 's')}`
          : role.dispatchIntervalSec
            ? `${L('Эфир:', 'Dispatch:')} ${role.dispatchIntervalSec[curLvl]}${L('с', 's')}`
            : `${L('Штрафы −60%', 'Fines −60%')}`;
        const detailHtml = detailOpen
          ? `
            <div class="post-detail-popover">
              ${previewImg(getEquipmentPreviewPath(role.zoneId || 'park_hq'), L(role.ru, role.en), 'preview-thumb--eq')}
              <div class="card-sub">
                <div><b>${spdTxt}</b> · ${formatRubles(wage)}/${L('ч', 'h')} (~${formatRubles(wage * 12)}/${L('смену', 'shift')})</div>
                <div>${escapeHtml(L(role.descRu, role.descEn))}</div>
              </div>
            </div>
          `
          : '';
        const fullDesc = String(L(role.descRu, role.descEn) || '').trim();
        const shortDesc = fullDesc.split(/(?:\.\s|!\s)/)[0].replace(/\.$/, '').trim();
        return `
          <div class="game-card ${zBuilt ? '' : 'broken'}" style="padding:9px 10px;">
            <div class="card-top">
              <button class="posts-role-title-btn" data-action="toggle-post-detail" data-role="${role.id}" title="${L('Подробности поста', 'Post details')}">
                <span>${escapeHtml(L(role.ru, role.en))}</span>
                <span style="font-size:11px;color:#94a3b8;">${detailOpen ? '▴' : '▾'}</span>
              </button>
              ${!zBuilt && reqZoneCfg ? `<span class="pill warn">${L('Нет здания', 'Locked')}</span>` : ''}
            </div>
            ${shortDesc ? `<div class="post-role-desc">${escapeHtml(shortDesc)}</div>` : ''}
            ${detailHtml}
            ${
              !zBuilt && reqZoneCfg
                ? `<button class="btn ghost full" style="margin-top:6px;" data-action="open-hub" data-hub="garage" data-sub="zones">${svgIcon('building', 14)} <span>${L(`Построить «${reqZoneCfg.ru}»`, `Build "${reqZoneCfg.en}"`)}</span></button>`
                : `<div class="posts-shift-grid">${buildShiftWorkerCardHtml(role.id, 'day')}${buildShiftWorkerCardHtml(role.id, 'night')}</div>`
            }
          </div>
        `;
      })
      .join('');

    return { icon: 'users', title: L('Посты (День / Ночь)', 'Posts (Day / Night)'), tabsHtml, bodyHtml: `<div class="cards-stack">${cards}</div>` };
  }

  if (sub === 'drivers') {
    const detailId = state.runtime.driverDetailId;
    const detailDrv = detailId ? state.drivers.find((d) => d.id === detailId) : null;
    if (detailDrv) {
      const compatibleCars = state.cars.filter((c) => Boolean(detailDrv.isPilot) === isHelicopter(c));
      const assignedCarObj = detailDrv.assignedCarId ? state.cars.find((c) => c.id === detailDrv.assignedCarId) : null;
      const carOpts = [
        `<option value="">— ${L('Без машины', 'Unassigned')} —</option>`,
        ...compatibleCars.map((c) => `<option value="${c.id}" ${detailDrv.assignedCarId === c.id ? 'selected' : ''}>${escapeHtml(getCarDisplayName(c))}</option>`)
      ].join('');
      const drvRating = Number(detailDrv.rating || 3.8);
      const stamPct = Math.round((detailDrv.currentStamina / detailDrv.staminaMax) * 100);
      const crashPct = detailDrv.isPilot ? 0 : Math.round(calculateDriverAccidentChance(detailDrv, assignedCarObj, false) * 100);
      const finePct = detailDrv.isPilot ? 0 : Math.round(calculateDriverFineChance(drvRating, false) * 100);
      const unpaidDrvFines = getUnpaidFinesForDriver(detailDrv.id).length;
      const suspended = isDriverSuspendedByFines(detailDrv.id);
      const badDrv = isDriverAccidentProne(detailDrv, assignedCarObj);
      const dailyPayEst = Math.round(detailDrv.salaryPerHour * 16);
      const previewContent = assignedCarObj
        ? `<div id="drv-3d-preview-host" class="drv-preview-box" data-car-id="${escapeHtml(assignedCarObj.id)}"><span class="drv-preview-hint">${L('↻ Тяните', '↻ Drag')}</span></div>`
        : `<div class="drv-preview-box">
            <div class="card-sub" style="font-weight:700;">${L('Без машины', 'No Car Assigned')}</div>
            <button class="btn amber" data-action="focus-drv-car-select">${L('Назначить', 'Assign')}</button>
          </div>`;
      const assignedExcl = assignedCarObj && isExclusiveCar(assignedCarObj);
      return {
        icon: 'users',
        title: detailDrv.name,
        tabsHtml,
        bodyHtml: `
          <button class="btn ghost" style="align-self:flex-start;" data-action="close-driver-detail">← ${L('Назад к списку', 'Back to Drivers')}</button>
          ${previewContent}
          ${assignedCarObj ? `<button class="btn ${assignedExcl ? 'is-exclusive-btn' : 'ghost'} full" ${assignedExcl ? exclStyleAttr(assignedCarObj) : ''} data-action="inspect-car" data-car-id="${escapeHtml(assignedCarObj.id)}">${svgIcon('taxi', 14)} <span>${assignedExcl ? '★ ' : ''}${L('Открыть машину:', 'Open Car:')} ${escapeHtml(getCarDisplayName(assignedCarObj))} ›</span></button>` : ''}
          <div class="game-card ${suspended || badDrv ? 'broken' : 'accent'}">
            <div class="card-top">
              <div class="card-title-row">
                <span class="drv-status-dot ${detailDrv.status === 'working' ? 'online' : ''}"></span>
                <strong>${escapeHtml(detailDrv.name)}</strong>
                <span class="pill ${drvRating >= 4.4 ? 'good' : drvRating >= 3.6 ? 'warn' : 'bad'}">★ ${drvRating.toFixed(2)}</span>
                ${badDrv ? `<span class="pill bad">⚠ ${L('Риск', 'Risk')}</span>` : ''}
              </div>
              <span class="pill">${detailDrv.skill}★</span>
            </div>
            ${barHtml(stamPct, stamPct > 25 ? 'good' : 'bad', L('Ресурс смены', 'Shift Stamina'), `${detailDrv.currentStamina.toFixed(1)}/${detailDrv.staminaMax}${L('ч', 'h')}`)}
            <div class="pnl-list" style="margin-top:6px;">
              <div class="pnl-item"><span>${L('Ставка', 'Wage')}</span><b>${formatRubles(detailDrv.salaryPerHour)}/${L('ч', 'h')} (~${formatRubles(dailyPayEst)}/${L('дн', 'd')})</b></div>
              <div class="pnl-item"><span>${L('Риск ДТП / Штраф', 'Crash / Fine Risk')}</span><b style="color:${crashPct >= 6 ? '#fca5a5' : '#6ee7b7'}">${crashPct}% / ${finePct}%</b></div>
              <div class="pnl-item"><span>${L('Штрафы (к оплате)', 'Fines (unpaid)')}</span><b>${detailDrv.finesCount || 0} (${unpaidDrvFines})</b></div>
              <div class="pnl-item"><span>${L('ДТП всего', 'Total Crashes')}</span><b>${detailDrv.accidentsCount || 0}</b></div>
              <div class="pnl-item"><span>${L('Чаевые', 'Tips Earned')}</span><b style="color:#6ee7b7">+${formatRubles(detailDrv.tipsEarned || 0)}</b></div>
            </div>
            ${suspended ? `<button class="btn danger full" style="margin-top:6px;" data-action="open-hub" data-hub="fines">${svgIcon('document', 14)} <span>${L('Оплатить штрафы', 'Pay Fines')}</span></button>` : ''}
            <div class="btn-row" style="margin-top:8px;">
              <select id="drv-detail-car-select" class="ui-select" style="flex:1" data-action="assign-driver" data-driver-id="${detailDrv.id}" aria-label="${L('Назначить авто', 'Assign Car')}">${carOpts}</select>
              <button class="btn ghost" data-action="rest-driver" data-driver-id="${detailDrv.id}" title="${L('Отдых', 'Rest')}">${svgIcon('coffee', 15)}</button>
            </div>
            <button class="btn danger full" style="margin-top:6px;" data-action="fire-driver" data-driver-id="${detailDrv.id}">${svgIcon('close', 14)} <span>${L('Уволить', 'Fire')}</span></button>
          </div>
        `
      };
    }

    const driverCarMap = new Map(state.cars.map((c) => [c.id, c]));
    const isRiskFn = (d) => isDriverAccidentProne(d, d.assignedCarId ? driverCarMap.get(d.assignedCarId) : null);
    const badDrivers = (state.drivers || []).filter(isRiskFn);
    const tiredDrivers = (state.drivers || []).filter((d) => (d.currentStamina / Math.max(1, d.staminaMax)) < 0.35);
    const badBannerHtml = badDrivers.length > 0
      ? `<div class="drv-risk-banner">${L('⚠ Опасное вождение — проверьте выделенных водителей', '⚠ Unsafe driving — check highlighted drivers')}</div>`
      : '';

    const visibleDrivers = state.drivers.filter((d) => {
      if (driverFilter === 'risk') return isRiskFn(d);
      if (driverFilter === 'tired') return (d.currentStamina / Math.max(1, d.staminaMax)) < 0.35;
      return true;
    });

    const hired = visibleDrivers
      .map((d) => {
        const assignedCar = d.assignedCarId ? driverCarMap.get(d.assignedCarId) : null;
        const shortCar = assignedCar ? getCarDisplayName(assignedCar).split(' ').slice(0, 2).join(' ') : L('Без авто', 'No car');
        const stamPct = Math.max(0, Math.min(100, Math.round((d.currentStamina / Math.max(1, d.staminaMax)) * 100)));
        const drvRating = Number(d.rating || 3.8);
        const badDrv = isRiskFn(d);
        const online = d.status === 'working' && !isDriverOnActiveBreak(d) && !isDriverSuspendedByFines(d.id);
        const drvExcl = assignedCar && isExclusiveCar(assignedCar);
        return `
          <button class="drv-row-card ${drvExcl ? 'is-exclusive-drv' : ''} ${badDrv ? 'is-risk' : ''}" ${drvExcl ? exclStyleAttr(assignedCar) : ''} data-action="open-driver-detail" data-driver-id="${d.id}">
            <div class="drv-row-top">
              <span class="drv-row-name">
                <span class="drv-status-dot ${online ? 'online' : ''}"></span>
                <span>${escapeHtml(d.name)}</span>
                <span style="color:#fde68a;font-size:11.5px;">★ ${drvRating.toFixed(2)}</span>
              </span>
              ${badDrv ? `<span class="pill bad" style="font-size:10.5px;">⚠ ${L('Риск', 'Risk')}</span>` : `<span style="font-size:12px;font-weight:800;color:#fbbf24;">${formatRubles(d.salaryPerHour)}/${L('ч', 'h')}</span>`}
            </div>
            <div class="drv-row-meta">
              <span>${drvExcl ? `<span class="excl-drv-chip" ${exclStyleAttr(assignedCar)}>★ ${escapeHtml(shortCar)}</span>` : escapeHtml(shortCar)} · ${d.skill}★</span>
              <span>${d.currentStamina.toFixed(1)}/${d.staminaMax}${L('ч', 'h')}</span>
            </div>
            <div class="stat-bar-track" style="height:4px;"><div class="stat-bar-fill ${stamPct > 25 ? 'good' : 'bad'}" style="width:${stamPct}%"></div></div>
          </button>
        `;
      })
      .join('');

    const candsHtml = state.driverCandidates.list
      .map((c) => {
        const check = canHireCandidate(c.id);
        const candRating = Number(c.rating || (2.5 + c.skill * 0.38));
        const ratingCls = candRating >= 4.4 ? 'good' : candRating >= 3.6 ? 'warn' : 'bad';
        const finePct = c.isPilot ? 0 : Math.round(calculateDriverFineChance(candRating, false) * 100);
        return `
          <div class="game-card ${c.isPilot ? 'accent' : ''}">
            <div class="card-top">
              <div>
                <div class="card-title-row">
                  <strong>${escapeHtml(c.name)}</strong>
                  ${c.isPilot ? `<span class="pill heli">🚁 ${L('Пилот', 'Pilot')}</span>` : ''}
                  <span class="pill ${ratingCls}">★ ${candRating.toFixed(2)}</span>
                </div>
                <div class="card-sub">${L('Навык', 'Skill')} ${c.skill}★ · <b>${formatRubles(c.baseSalaryPerHour)}/${L('ч', 'h')}</b> (~${formatRubles(c.baseSalaryPerHour * 16)}/${L('дн', 'd')})</div>
                <div class="card-sub">${c.isPilot ? L('Допуск: только вертолёты Авиа VIP', 'Certified: Heli VIP aircraft only') : `${L('Риск штрафа/рейс:', 'Fine risk:')} ${finePct}%`}</div>
              </div>
              <span class="price-tag">${formatRubles(c.hireCost)}</span>
            </div>
            <button class="btn amber full" ${check.ok ? '' : 'disabled'} data-action="hire-driver" data-cand-id="${c.id}">
              ${check.ok ? (c.isPilot ? L('Нанять пилота 🚁', 'Hire Pilot 🚁') : L('Принять в штат', 'Hire Driver')) : escapeHtml(check.reason)}
            </button>
          </div>
        `;
      })
      .join('');

    const totalHrs = getTotalGameHoursElapsed();
    const refreshCheck = canRefreshDriverCandidates();
    const hrsToRefresh = Math.max(1, Math.ceil((state.driverCandidates.nextRefreshTotalHours || 0) - totalHrs));
    const hasHelipad = getZoneLevel('heli_vip_pad') >= 1;
    const hasPilotInList = state.driverCandidates.list.some((c) => c.isPilot);
    const hrsToPilot = Math.max(0, Math.ceil((state.driverCandidates.nextPilotAllowedTotalHours || 0) - totalHrs));
    const pilotNoteHtml =
      hasHelipad && !hasPilotInList && hrsToPilot > 0
        ? `<div class="card-sub">🚁 ${L(`Пилот: через ${hrsToPilot}ч (раз в 2 сут.)`, `Pilot: in ${hrsToPilot}h (once per 2 days)`)}</div>`
        : '';
    const emptyCandsHtml = state.driverCandidates.list.length === 0
      ? `<div class="card-sub">${L(`Все кандидаты наняты. Обновление ежедневно или сейчас за ${formatRubles(CONFIG.DRIVERS.CANDIDATES_MANUAL_REFRESH_COST)}.`, `All candidates hired. Pool refreshes daily or immediately for ${formatRubles(CONFIG.DRIVERS.CANDIDATES_MANUAL_REFRESH_COST)}.`)}</div>`
      : '';

    return {
      icon: 'users',
      title: L('Водители на линии', 'Fleet Drivers'),
      tabsHtml,
      bodyHtml: `
        ${badBannerHtml}
        <button class="btn full" data-action="auto-assign-drivers">${svgIcon('bolt', 15)} <span>${L('Автораспределение экипажей', 'Auto-Assign Crews')}</span></button>
        <div class="drv-filter-row">
          <button class="drv-filter-chip ${driverFilter === 'all' ? 'active' : ''}" data-action="driver-filter" data-filter="all">${L('Все', 'All')} (${state.drivers.length})</button>
          <button class="drv-filter-chip ${driverFilter === 'risk' ? 'active' : ''}" data-action="driver-filter" data-filter="risk">${L('Опасные', 'At Risk')} (${badDrivers.length})</button>
          <button class="drv-filter-chip ${driverFilter === 'tired' ? 'active' : ''}" data-action="driver-filter" data-filter="tired">${L('Устали', 'Tired')} (${tiredDrivers.length})</button>
        </div>
        <div class="cards-stack">${hired || `<div class="card-sub">${L('Нет водителей по фильтру', 'No drivers match filter')}</div>`}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:4px;">
          <div>
            <strong>${L('Кандидаты на собеседовании', 'Available Candidates')}</strong>
            <div class="card-sub">${L(`Обновл. через ${hrsToRefresh}ч`, `Next in ${hrsToRefresh}h`)}</div>
          </div>
          <button class="btn ghost" ${refreshCheck.ok ? '' : 'disabled'} data-action="refresh-driver-candidates" title="${escapeHtml(refreshCheck.reason)}">
            ${svgIcon('radar', 14)} <span>${L('Обновить', 'Refresh')} · ${formatRubles(refreshCheck.cost)}</span>
          </button>
        </div>
        ${pilotNoteHtml}
        <div class="cards-stack">${candsHtml || emptyCandsHtml}</div>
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

  return { icon: 'cpu', title: L('Наука и R&D', 'R&D Tech'), tabsHtml, bodyHtml: `<div class="cards-grid-2">${techCards}</div>` };
}

function buildDisplayLeaderboardEntries() {
  return {
    loading: Boolean(cachedLeaderboard.loading),
    loaded: Boolean(cachedLeaderboard.loaded),
    available: Boolean(cachedLeaderboard.available),
    mode: cachedLeaderboard.mode || 'global',
    reason: cachedLeaderboard.reason || '',
    entries: Array.isArray(cachedLeaderboard.entries) ? cachedLeaderboard.entries : [],
    userRank: cachedLeaderboard.userRank || null
  };
}

function buildEmpireHubView() {
  const state = getState();
  const sub = state.runtime.modalSubTab.empire || 'pricing';
  const cashAdReady = getRewardedCashCooldownSec() === 0;
  const showIapShop = getPlatformDriver() === 'playgama' && isPaymentsCatalogAvailable();
  const sysActive = sub === 'system' || sub === 'rank';

  const tabsHtml = `
    <div class="console-tabs">
      <button class="subtab-btn ${sub === 'pricing' ? 'active' : ''}" data-action="hub-subtab" data-hub="empire" data-sub="pricing">${svgIcon('tag', 13)} <span>${L('Тарифы', 'Tariffs')}</span></button>
      <button class="subtab-btn ${sub === 'marketing' ? 'active' : ''}" data-action="hub-subtab" data-hub="empire" data-sub="marketing">${svgIcon('megaphone', 13)} <span>${L('Реклама', 'Ads')}</span></button>
      <button class="subtab-btn ${sub === 'bank' ? 'active' : ''}" data-action="hub-subtab" data-hub="empire" data-sub="bank">${svgIcon('bank', 13)} <span>${L('Банк', 'Bank')}</span>${cashAdReady ? `<span class="tab-dot-badge">+${getCurrencySymbol()}</span>` : ''}</button>
      <button class="subtab-btn ${sub === 'network' ? 'active' : ''}" data-action="hub-subtab" data-hub="empire" data-sub="network">${svgIcon('empire', 13)} <span>${L('Сеть', 'Map')}</span></button>
      <button class="subtab-btn ${sysActive ? 'active' : ''}" data-action="hub-subtab" data-hub="empire" data-sub="system">${svgIcon(showIapShop ? 'diamond' : 'settings', 13)} <span>${showIapShop ? L('Магазин', 'Store') : L('Система', 'System')}</span></button>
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

    const tariffClsList = ['economy', 'comfort', 'electro', 'business'];
    if (getZoneLevel('heli_vip_pad') >= 1 || getHeliCarsCount() > 0) {
      tariffClsList.push('heli');
    }
    const sliders = tariffClsList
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
              <strong><span class="pill ${clsId}">${L(cls.ru, cls.en)}</span> <span id="lbl-rate-${clsId}">${getCurrencySymbol()}${effRate}/${L('км', 'km')}</span></strong>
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
          <div class="card-sub">${L('АИ-95:', 'Fuel:')} <b>${getCurrencySymbol()}${fuelPrice}</b> (${fuelPct >= 0 ? `+${fuelPct}%` : `${fuelPct}%`}) · ${L('Энергия EV:', 'EV Power:')} <b>${evPct >= 0 ? `+${evPct}%` : `${evPct}%`}</b></div>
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
      title: L('Реклама', 'Marketing'),
      tabsHtml,
      bodyHtml: `<div class="card-sub">📈 ${L('Спрос:', 'Demand:')} <b>×${bonus.demandMultiplier.toFixed(2)}</b></div><div class="cards-grid-2">${cards}</div>`
    };
  }

  if (sub === 'bank') {
    const bankCashGrant = getRewardedCashGrantAmount();
    const bankCashCd = getRewardedCashCooldownSec();
    const bankCdLabel = `${Math.floor(bankCashCd / 60)}:${String(bankCashCd % 60).padStart(2, '0')}`;
    const loanCfg = CONFIG.BANK?.STARTER_AUTO_LOAN || { MARKUP_RATE: 0.15, TRIP_REPAY_RATE: 0.20 };
    const loan = state.bank?.autoLoan;
    const loanTripPct = Math.round((loanCfg.TRIP_REPAY_RATE || 0.20) * 100);
    const loanMarkupPct = Math.round((loanCfg.MARKUP_RATE || 0.15) * 100);
    let autoLoanCardHtml = '';
    if (!state.bank?.starterAutoLoanUsed) {
      autoLoanCardHtml = `
        <div class="game-card accent">
          <div class="card-top">
            <div>
              <strong>🏦 ${L('Стартовый автокредит $0', 'Starter Auto Loan $0')}</strong>
              <div class="card-sub">${L(`Одноразовая программа: возьмите Б/У Эконом авто сейчас за $0 (+${loanMarkupPct}%, погашение ${loanTripPct}% от чека поездок).`, `One-time program: get a Used Economy car for $0 down (+${loanMarkupPct}%, ${loanTripPct}% auto-paid from trip payouts).`)}</div>
            </div>
            <span class="pill good">${L('Доступен', 'Available')}</span>
          </div>
          <button class="btn amber full" style="margin-top:6px;" data-action="open-hub" data-hub="garage" data-sub="market">
            ${svgIcon('taxi', 14)} <span>${L('Выбрать авто в Б/У рынке', 'Pick Car in Used Market')}</span>
          </button>
        </div>
      `;
    } else if (loan?.active && (loan.remaining || 0) > 0) {
      const totalLoan = Math.max(1, loan.totalToRepay || loan.remaining);
      const pctPaid = Math.round(((loan.repaid || 0) / totalLoan) * 100);
      const loanCarLabel = getLang() === 'en' ? (loan.carNameEn || loan.carName) : loan.carName;
      const canPayAll = state.money >= loan.remaining;
      autoLoanCardHtml = `
        <div class="game-card broken">
          <div class="card-top">
            <div>
              <strong>💳 ${L('Активный автокредит', 'Active Auto Loan')} · ${escapeHtml(loanCarLabel || L('Такси', 'Taxi'))}</strong>
              <div class="card-sub">${L(`Автосписание ${loanTripPct}% с каждой поездки · Выплачено ${formatRubles(loan.repaid || 0)}`, `Auto-deducts ${loanTripPct}% per trip · Repaid ${formatRubles(loan.repaid || 0)}`)}</div>
            </div>
            <span class="price-tag">${formatRubles(loan.remaining)}</span>
          </div>
          ${barHtml(pctPaid, 'good', L('Погашение кредита', 'Loan Repayment'), `${pctPaid}%`)}
          <div class="btn-row" style="margin-top:6px;">
            <button class="btn emerald" style="flex:1" ${state.money <= 0 ? 'disabled' : ''} data-action="repay-auto-loan" data-amount="all">
              ${canPayAll ? `${svgIcon('check', 14)} <span>${L('Погасить полностью', 'Pay Off Full')} (${formatShortRubles(loan.remaining)})</span>` : `${svgIcon('check', 14)} <span>${L('Внести всё доступное', 'Pay Available')} (${formatShortRubles(Math.floor(state.money))})</span>`}
            </button>
          </div>
        </div>
      `;
    } else {
      const loanCarLabel = getLang() === 'en' ? (loan?.carNameEn || loan?.carName) : loan?.carName;
      autoLoanCardHtml = `
        <div class="game-card accent">
          <div class="card-top">
            <div>
              <strong>✅ ${L('Стартовый автокредит погашен', 'Starter Auto Loan Repaid')}</strong>
              <div class="card-sub">${loanCarLabel ? `${escapeHtml(loanCarLabel)} · ` : ''}${L('Льготная одноразовая программа полностью закрыта.', 'One-time starter financing fully paid off.')}</div>
            </div>
            <span class="pill good">${L('Закрыт', 'Closed')}</span>
          </div>
        </div>
      `;
    }

    return {
      icon: 'bank',
      title: L('Финансовый банк', 'Corporate Bank'),
      tabsHtml,
      bodyHtml: `
        ${isRewardedAdSupported() ? `<div class="ad-cash-hero">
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
        </div>` : ''}
        ${showIapShop ? `<button class="btn amber full" data-action="hub-subtab" data-hub="empire" data-sub="system">${svgIcon('diamond', 15)} <span>${L('Магазин пакетов валюты', 'Currency Store Packs')}</span></button>` : ''}
        ${autoLoanCardHtml}
        <div class="game-card accent">
          <div class="card-top">
            <div>
              <strong>${L('Банковский вклад (+4.0% в день)', 'Deposit (+4.0% daily)')}</strong>
              <div class="card-sub">${L('Начисление процентов в 00:00', 'Credited at midnight')}</div>
            </div>
            <span class="price-tag">${formatRubles(state.bank.depositBalance)}</span>
          </div>
          <div class="btn-row">
            <button class="btn" data-action="bank-deposit" data-amt="500">+$500</button>
            <button class="btn" data-action="bank-deposit" data-amt="2500">+$2,500</button>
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
    const netCars = getTotalNetworkCarsCount();
    const nextCfg = CONFIG.CITIES.find((c) => !state.parks?.[c.id]) || null;

    const allCitiesCards = CONFIG.CITIES
      .map((c) => {
        const p = state.parks?.[c.id] || null;
        const isActive = c.id === state.activeCityId;
        const isUnlocked = Boolean(p);
        const lotIds = getCityLotIds(c);
        const ownLots = p ? Object.entries(p.buildSlots || {}).filter(([id, s]) => lotIds.includes(id) && s?.owned).length : 0;
        const title = p ? p.name : L(c.ru, c.en);
        const badgeText = isActive ? L('ЗДЕСЬ', 'ACTIVE') : isUnlocked ? L('ОТКРЫТ', 'OPEN') : L('ЗАКРЫТ', 'LOCKED');
        const badgeCls = isActive ? 'good' : isUnlocked ? 'comfort' : 'warn';
        const btnHtml = isUnlocked
          ? `<button class="btn ${isActive ? 'ghost' : 'amber'} full network-city-btn" ${isActive ? 'disabled' : ''} data-action="switch-city" data-city-id="${c.id}">
              ${isActive ? L('Вы здесь', 'Viewing') : L('В 3D-вид', 'Switch')}
            </button>`
          : `<button class="btn amber full network-city-btn" data-action="select-network-city" data-city-id="${c.id}">
              ${L(`Открыть (${formatShortRubles(c.unlockCost)})`, `Unlock (${formatShortRubles(c.unlockCost)})`)}
            </button>`;
        return `
          <div class="game-card network-city-card ${isActive ? 'accent' : isUnlocked ? '' : 'locked-city-card'}">
            <div class="preview-thumb preview-thumb--network-city">
              <img src="${getCityPreviewSrc(c.id)}" alt="${escapeHtml(title)}" decoding="async" />
            </div>
            <div class="card-top network-city-head">
              <div class="card-title-row network-city-title"><b>${escapeHtml(title)}</b></div>
              <span class="pill ${badgeCls}">${badgeText}</span>
            </div>
            ${chipsHtml([
              { cls: 'good', text: `×${c.fareScale.toFixed(1)}` },
              isUnlocked ? { text: `${L('Авто', 'Cars')}: ${(p.cars || []).length}` } : { text: L('Не открыт', 'Locked') },
              isUnlocked ? { text: `${L('Уч.', 'Lots')}: ${ownLots}/${lotIds.length}` } : null
            ])}
            ${btnHtml}
          </div>
        `;
      }).join('');

    return {
      icon: 'empire',
      title: L('Сеть по штату', 'State Network'),
      tabsHtml,
      bodyHtml: `
        <div class="game-card accent">
          <div class="card-top">
            <strong>${svgIcon('map', 14)} ${L('Карта штата', 'State Map')}</strong>
            <span class="pill good">${net.unlockedCount}/${net.totalCities}</span>
          </div>
          ${chipsHtml([
            { cls: 'good', text: `+${Math.round(net.revenueBonus * 100)}% ${L('синергия', 'synergy')}` },
            { text: `${netCars} ${L('в сети', 'in net')}` },
            nextCfg ? { cls: 'amber', text: `${L('Далее:', 'Next:')} ${L(nextCfg.shortRu, nextCfg.shortEn)} (${formatShortRubles(nextCfg.unlockCost)})` } : { cls: 'good', text: L('Все 6 городов открыты', 'All 6 Cities Open') }
          ])}
          <button class="btn amber full" style="margin-top:8px;" data-action="open-state-map">
            ${svgIcon('map', 15)} <span>${L('Открыть большую карту штата', 'Open State Map')}</span>
          </button>
        </div>

        <div class="cards-grid-2 network-cities-grid">${allCitiesCards}</div>

        <div class="game-card">
          <div class="card-top">
            <strong>${svgIcon('trophy', 14)} ${L('Престиж франшизы', 'Prestige')}</strong>
            <span class="pill warn">+${prestige.currentBonusPercent}%</span>
          </div>
          <div class="card-sub">${formatRubles(prestige.valuation)} / ${formatRubles(prestige.minValuation)}</div>
          <button class="btn amber full" style="margin-top:6px;" ${prestige.canPrestige ? '' : 'disabled'} data-action="do-prestige">${L('Совершить Престиж', 'Execute Prestige')}</button>
        </div>
      `
    };
  }

  // sub === 'system' (или legacy 'rank') — Магазин валюты, видео-усиления и система (без топа игроков)
  const pendingIapId = getPendingIapProductId();
  const iapCards = showIapShop
    ? CONFIG.IAP_PRODUCTS.map((p) => {
        const cat = getCatalogProductInfo(p.id);
        if (!cat) return '';
        const priceHtml =
          cat.currencyIcon && cat.priceValue !== ''
            ? `${escapeHtml(String(cat.priceValue))} <img class="yan-currency-icon" src="${escapeHtml(cat.currencyIcon)}" alt="${escapeHtml(cat.priceCurrencyCode || '')}">`
            : escapeHtml(cat.price || getProductPriceLabel(p.id));
        const titleText = cat.title || L(p.ru, p.en);
        const descText = cat.description || L(p.descRu, p.descEn);
        const badgeText = L(p.badgeRu || '', p.badgeEn || '');
        const primaryImg = cat.imageURI || p.image || '';
        const fallbackImg = p.image || '';
        const fallbackAttr =
          fallbackImg && primaryImg !== fallbackImg
            ? ` onerror="this.onerror=null;this.src='${escapeHtml(fallbackImg)}'"`
            : '';
        const isThisPending = pendingIapId === p.id;
        const isAnyPending = Boolean(pendingIapId);
        return `
          <div class="game-card accent iap-card${p.id === 'cash_100m' ? ' iap-card-top' : ''}">
            <div class="iap-card-head">
              ${
                primaryImg
                  ? `<div class="iap-pack-thumb"><img class="iap-pack-img" src="${escapeHtml(primaryImg)}" alt="${escapeHtml(titleText)}" loading="lazy"${fallbackAttr}></div>`
                  : `<div class="iap-pack-thumb iap-pack-emoji">${escapeHtml(p.icon || '💰')}</div>`
              }
              <div class="iap-card-info">
                <div class="iap-title-row">
                  <span class="iap-card-title">${escapeHtml(titleText)}</span>
                  ${badgeText ? `<span class="pill good iap-badge">${escapeHtml(badgeText)}</span>` : ''}
                </div>
                <div class="card-sub iap-card-desc">${escapeHtml(descText)}</div>
              </div>
            </div>
            <button class="btn amber full iap-buy-btn${isThisPending ? ' is-loading' : ''}" data-action="buy-iap" data-id="${p.id}"${isAnyPending ? ' disabled' : ''}>
              ${
                isThisPending
                  ? `<span class="iap-spinner" aria-hidden="true"></span><span>${L('Оплата…', 'Processing…')}</span>`
                  : `<span>${L('Купить за', 'Buy for')}</span> <span class="iap-btn-price">${priceHtml}</span>`
              }
            </button>
          </div>
        `;
      }).join('')
    : '';

  const auth = state.runtime.auth;
  const authSupported = isAuthSupported();
  const onPlaygama = getPlatformDriver() === 'playgama';
  const displayAuthName = auth.isAuthorized
    ? auth.playerName
    : authSupported
      ? L('Гость', 'Guest')
      : onPlaygama
        ? L('Облако SDK', 'Cloud Profile')
        : L('Локальный режим', 'Local Mode');
  const drvName = onPlaygama ? 'Playgama' : L('Профиль', 'Profile');
  const authTitle = authSupported || onPlaygama
    ? `${drvName}: ${escapeHtml(displayAuthName)}`
    : `${L('Профиль', 'Profile')}: ${escapeHtml(displayAuthName)}`;
  const authDesc = auth.isAuthorized
    ? L('Облачные сохранения и рейтинг синхронизированы.', 'Cloud saves & leaderboard synced.')
    : authSupported
      ? L('Войдите в аккаунт площадки для облачных сохранений.', 'Sign in with your platform account to sync cloud saves.')
      : onPlaygama
        ? L('Сохранения синхронизированы через облако Playgama.', 'Progress syncs automatically via Playgama Cloud.')
        : L('Прогресс сохраняется автоматически.', 'Progress is saved automatically.');

  return {
    icon: showIapShop ? 'diamond' : 'settings',
    title: showIapShop ? L('Магазин и Система', 'Store & System') : L('Система и Профиль', 'System & Profile'),
    tabsHtml,
    bodyHtml: `
      ${iapCards ? `<div class="cards-stack iap-cards-stack">${iapCards}</div>` : ''}

      ${isRewardedAdSupported() ? `<div class="btn-row">
        <button class="btn emerald" style="flex:1" data-action="ad-boost-rev">${svgIcon('video', 14)} <span>${L('2× Доход (5м · Видео)', '2× Revenue (5m Ad)')}</span></button>
        <button class="btn" style="flex:1" data-action="ad-instant-repair">${svgIcon('video', 14)} <span>${L('Быстрый ремонт (Видео)', 'Instant Fix (Ad)')}</span></button>
      </div>` : ''}

      <div class="game-card">
        <div class="card-top">
          <div>
            <strong>${svgIcon('cloud', 15)} ${authTitle}</strong>
            <div class="card-sub">${authDesc}</div>
          </div>
          ${authSupported && !auth.isAuthorized ? `<button class="btn amber" data-action="yandex-login">${L('Войти', 'Sign In')}</button>` : ''}
        </div>
        <div class="btn-row">
          <button class="btn ${state.settings.lowGraphics ? 'amber' : 'ghost'}" data-action="toggle-low-gfx">${state.settings.lowGraphics ? L('Эко 3D: ВКЛ', 'Eco 3D: ON') : L('Эко 3D: ВЫКЛ', 'Eco 3D: OFF')}</button>
          <button class="btn emerald" data-action="manual-save">${L('Сохранить', 'Save')}</button>
        </div>
        <button class="btn ghost full" data-action="open-tutorial">${svgIcon('info', 14)} <span>${L('Повторить обучение', 'Replay Quick Guide')}</span></button>
        <button class="btn danger full" data-action="hard-reset">${L('Сбросить весь прогресс', 'Reset All Progress')}</button>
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
            <strong>${formatOrderRoute(t.order)}</strong>
            <span class="price-tag">+${formatRubles(Math.round(t.order.fare * mult))}</span>
          </div>
          <div class="card-sub">${escapeHtml(getCarDisplayName(car))} · ${escapeHtml(t.driverSnapshot.name)}</div>
          ${barHtml(pct, 'good', `${formatDecimal(t.order.distanceKm, 1)} ${L('км', 'km')}`, `${pct}%`)}
        </div>
      `;
    })
    .join('');

  const queueHtml = state.orders
    .map((ord) => ({ ord, check: checkOrderAcceptability(ord) }))
    .sort((a, b) => Number(Boolean(b.ord.isFlash)) - Number(Boolean(a.ord.isFlash)) || Number(b.check.ok) - Number(a.check.ok))
    .map(({ ord, check }) => {
      const cls = getOrderClassConfig(ord.orderClass);
      const clsKey = ord.orderClass === 'exclusive' ? 'business' : (ORDER_CLASS_PREVIEW_IDS.has(ord.orderClass) ? ord.orderClass : 'economy');
      const isExclOrd = ord.orderClass === 'exclusive';
      const exclTakesLower = !isExclOrd && check.ok && isExclusiveCar(check.crew?.car);
      const isManualBonus = Boolean(check.ok && check.crew?.driver?.isPlayer);
      const dispFare = Math.round(ord.fare * mult * (isManualBonus ? 1.5 : 1.0));
      const flashRem = ord.isFlash ? Math.max(0, Math.ceil(ord.ttlSec || 0)) : 0;
      return `
        <div class="game-card ${isExclOrd ? 'is-exclusive-card' : (ord.isFlash ? 'flash-order-card' : '')}" ${isExclOrd ? exclStyleAttr(null) : ''}>
          <div class="card-top" style="align-items:center;gap:8px;">
            ${isExclOrd ? previewImg('cars/excl_sovereign_v12.webp', L(cls.ru, cls.en), 'preview-thumb--order') : previewImg(`misc/class_${clsKey}.webp`, L(cls.ru, cls.en), 'preview-thumb--order')}
            <div style="flex:1;min-width:0;">
              <span class="pill ${isExclOrd ? 'is-exclusive-pill' : ord.orderClass}">${ord.isFlash ? `<span class="flash-badge">⚡ 2.2× FLASH · ${flashRem}${L('с', 's')}</span> ` : ''}${ord.isHeli ? '🚁 ' : ''}${L(cls.ru, cls.en)}${ord.isVip ? ' · VIP' : ''}</span>${exclTakesLower ? ` <span class="pill is-exclusive-pill" style="font-size:10px;">+30% ${L('чай', 'tips')}</span>` : ''}
              <div><strong>${formatOrderRoute(ord)} · ${formatDecimal(ord.distanceKm, 1)} ${L('км', 'km')} (~${Math.round(estimateOrderDurationSec(ord.distanceKm, 1.14, Boolean(ord.isHeli)))}${L('с', 's')})</strong></div>
            </div>
            <span class="price-tag">+${formatRubles(dispFare)}${isManualBonus ? ' ×1.5' : ''}</span>
          </div>
          ${
            check.ok
              ? `<button class="btn amber full ${ord.isFlash ? 'affordable-pulse' : ''}" data-action="accept-order" data-order-id="${ord.id}">
                  ${isManualBonus ? L('За руль ×1.5', 'Drive Yourself ×1.5') : L('Отправить', 'Dispatch')} (${escapeHtml(getCarDisplayName(check.crew.car))})
                </button>`
              : buildOrderQuickFixBtnHtml(check, ord)
          }
        </div>
      `;
    })
    .join('');

  return {
    icon: 'radar',
    title: `${L('Полный эфир заказов', 'Live Order Queue')} (${state.orders.length}/${getMaxOrderQueueSize()})`,
    tabsHtml: '',
    bodyHtml: `
      <div class="cards-stack">${queueHtml || `<div class="card-sub">${L('Новые заказы поступают каждые несколько секунд...', 'Incoming calls arriving shortly...')}</div>`}</div>
      ${activeHtml ? `<strong>${L('В пути', 'Active Rides')}</strong><div class="cards-stack">${activeHtml}</div>` : ''}
      ${autoCardHtml}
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
          <strong>${L('Штрафы и Квитанции ДПС', 'Traffic Citations & Fines')}</strong>
          <div class="card-sub">${L('Мгновенная оплата в 1 клик. Пеня начисляется мягко спустя 2 дня просрочки.', '1-click instant ticket resolution. Late fees accrue gently after 2 days.')}</div>
        </div>
        <span class="pill ${fines.length > 0 ? 'bad' : 'good'}">${fines.length}</span>
      </div>
      <div class="pnl-list">
        <div class="pnl-item"><span>${L('К оплате (с пенёй)', 'Total Due (incl. fees)')}</span><b style="color:${totalDue > 0 ? '#fca5a5' : '#6ee7b7'}">${formatRubles(totalDue)}</b></div>
        <div class="pnl-item"><span>${L('Оплачено всего', 'Paid Lifetime')} (${paidCount})</span><b>${formatRubles(paidTotal)}</b></div>
      </div>
      ${fines.length > 0 ? `<button class="btn emerald full ${state.money >= totalDue ? 'affordable-pulse' : ''}" style="margin-top:8px;" ${state.money >= totalDue ? '' : 'disabled'} data-action="pay-all-fines">⚡ ${L('Оплатить все штрафы', 'Pay All Citations')} (${formatRubles(totalDue)})</button>` : ''}
    </div>
  `;

  const listHtml = fines.length
    ? fines
        .map((f) => {
          const overdue = isFineOverdue(f);
          const penAmt = f.penaltyAmount || 0;
          const article = L(f.articleRu || f.articleEn, f.articleEn || f.articleRu);
          const carTitle = L(f.carName || f.carNameEn, f.carNameEn || f.carName);
          return `
            <div class="game-card ${overdue ? 'broken' : 'accent'}">
              <div class="card-top">
                <div>
                  <div class="card-title-row">
                    <span class="pill ${overdue ? 'bad' : 'warn'}">${overdue ? `${L('ПРОСРОЧЕН', 'OVERDUE')} (${f.overdueDays || 1}${L('д', 'd')})` : L('НЕ ОПЛАЧЕН', 'UNPAID')}</span>
                    <span>${escapeHtml(f.protocolNo)}</span>
                  </div>
                  <div class="card-sub"><b>${escapeHtml(f.driverName)}</b> · ${escapeHtml(carTitle)} [${escapeHtml(f.carPlate)}]</div>
                  <div class="card-sub">${escapeHtml(article)} · ${L('День', 'Day')} ${f.day}${penAmt > 0 ? ` · <b>${L('Пеня:', 'Fee:')} +${formatRubles(penAmt)}</b>` : ''}</div>
                </div>
                <span class="price-tag" style="color:#fca5a5">${formatRubles(f.amount)}</span>
              </div>
              <button class="btn amber full" data-action="open-fine-doc" data-fine-id="${f.id}">
                ${svgIcon('check', 15)} <span>${L('Оплатить квитанцию', 'Pay Ticket')} (${formatRubles((f.amount || 0) + penAmt)})</span>
              </button>
            </div>
          `;
        })
        .join('')
    : `
      <div class="game-card">
        <div class="card-title-row">${svgIcon('check', 16)} <span>${L('Нет неоплаченных штрафов', 'No unpaid traffic citations')}</span></div>
      </div>
    `;

  return {
    icon: 'document',
    title: L('Штрафы ГИБДД и Пени', 'Traffic Fines Registry'),
    tabsHtml: '',
    bodyHtml: `${summaryHtml}<div class="cards-stack">${listHtml}</div>`
  };
}

// Defer heavy modal DOM rebuilds off the click tick so click audio triggers cleanly without Long Task stutter
function scheduleSideConsoleRender() {
  if (consoleRenderRafId) return;
  consoleRenderRafId = requestAnimationFrame(() => {
    consoleRenderRafId = 0;
    if (hudDirty) {
      hudDirty = false;
      renderHudAll();
    }
    if (consoleDirty) {
      consoleDirty = false;
      renderSideConsole();
    }
  });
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
    if (!runtime.activeExclusiveReveal) unmountDriverCarPreview();
    panel.classList.remove('open');
    syncModalBodyClass();
    return;
  }

  let view = null;
  switch (hubId) {
    case 'building': view = buildBuildingInspectorView(); break;
    case 'slot_build': view = buildSlotBuilderView(); break;
    case 'land_buy': view = buildLandBuyView(); break;
    case 'car': view = buildCarInspectorView(); break;
    case 'garage': view = buildGarageHubView(); break;
    case 'supply': view = buildSupplyHubView(); break;
    case 'staff': view = buildStaffHubView(); break;
    case 'fines': view = buildFinesHubView(); break;
    case 'empire': view = buildEmpireHubView(); break;
    case 'orders': view = buildOrdersHubView(); break;
    default: view = buildGarageHubView(); break;
  }

  const sub = runtime.modalSubTab[hubId] || runtime.selectedCarId || runtime.selectedBuildingId || runtime.selectedSlotId || runtime.selectedSectorId || '';
  const extraKey = hubId === 'staff'
    ? `:${runtime.driverDetailId || ''}:${driverFilter}:${openPostDetailRoleId || ''}`
    : hubId === 'garage'
      ? `:${sub === 'fleet' ? fleetClassFilter : sub === 'market' ? marketClassFilter : ''}`
      : '';
  const nextKey = `${hubId}:${sub}${extraKey}`;
  const headHtml = `<h2>${svgIcon(view.icon, 18)} <span>${escapeHtml(view.title)}</span></h2><button class="icon-ctrl-btn" data-action="close-console" aria-label="${L('Свернуть консоль', 'Close Console')}">${svgIcon('close', 16)}</button>`;
  const tabsHtml = view.tabsHtml || '';
  const bodyHtml = view.bodyHtml || '';

  panel.classList.add('open');
  syncModalBodyClass();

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
    headEl.innerHTML = emojizeToSvg(headHtml);
  }
  if (tabSwitched || tabsHtml !== lastConsoleTabsHtml) {
    lastConsoleTabsHtml = tabsHtml;
    tabsSlot.innerHTML = emojizeToSvg(tabsHtml);
  }
  const canCachePane = hubId === 'garage' && (sub === 'fleet' || sub === 'zones' || sub === 'market' || sub === 'exclusive');
  if (canCachePane) {
    // Clear any non-pane children from a prior non-garage hub
    for (const child of [...bodyEl.children]) {
      if (!child.classList.contains('console-view-pane')) child.remove();
    }
    let activePane = null;
    for (const child of bodyEl.children) {
      if (child.dataset.pane === nextKey) {
        activePane = child;
        child.hidden = false;
      } else {
        if (!child.hidden) child._scrollTop = bodyEl.scrollTop;
        child.hidden = true;
      }
    }
    if (!activePane) {
      activePane = document.createElement('div');
      activePane.className = 'console-view-pane';
      activePane.dataset.pane = nextKey;
      activePane._cachedHtml = '';
      bodyEl.appendChild(activePane);
    }
    if (activePane._cachedHtml !== bodyHtml) {
      const prevScroll = tabSwitched ? (activePane._scrollTop || 0) : bodyEl.scrollTop;
      const prevFilterScroll = activePane.querySelector('.class-filter-bar')?.scrollLeft || 0;
      activePane._cachedHtml = bodyHtml;
      activePane.innerHTML = emojizeToSvg(bodyHtml);
      bodyEl.scrollTop = prevScroll;
      const nextFilterBar = activePane.querySelector('.class-filter-bar');
      if (nextFilterBar && prevFilterScroll > 0) nextFilterBar.scrollLeft = prevFilterScroll;
    } else if (tabSwitched) {
      bodyEl.scrollTop = activePane._scrollTop || 0;
    }
    activePane._scrollTop = bodyEl.scrollTop;
    lastConsoleBodyHtml = bodyHtml;
  } else if (tabSwitched || bodyHtml !== lastConsoleBodyHtml || bodyEl.querySelector('.console-view-pane')) {
    const prevScroll = tabSwitched ? 0 : bodyEl.scrollTop;
    const prevFilterScroll = bodyEl.querySelector('.class-filter-bar')?.scrollLeft || 0;
    lastConsoleBodyHtml = bodyHtml;
    bodyEl.innerHTML = emojizeToSvg(bodyHtml);
    bodyEl.scrollTop = prevScroll;
    const nextFilterBar = bodyEl.querySelector('.class-filter-bar');
    if (nextFilterBar && prevFilterScroll > 0) nextFilterBar.scrollLeft = prevFilterScroll;
  }

  // Mount/unmount single reusable WebGL 3D car preview (never steal canvas from Exclusive Reveal overlay)
  if (!runtime.activeExclusiveReveal) {
    const previewHost = bodyEl.querySelector('#drv-3d-preview-host');
    if (((hubId === 'staff' && runtime.modalSubTab.staff === 'drivers') || hubId === 'car') && previewHost) {
      const pCarId = previewHost.getAttribute('data-car-id');
      const pCar = getState().cars.find((c) => c.id === pCarId) || null;
      if (pCar) mountDriverCarPreview(previewHost, pCar, { exclusiveAccent: isExclusiveCar(pCar) ? getExclusiveTheme(pCar).a : null });
      else unmountDriverCarPreview();
    } else {
      unmountDriverCarPreview();
    }
  }
}

async function refreshLeaderboard() {
  if (cachedLeaderboard.loading) return;
  cachedLeaderboard = { ...cachedLeaderboard, loading: true };
  if (getState().runtime.leaderboardOpen) renderLeaderboardOverlay();

  if (getState().runtime.auth?.isAuthorized) {
    await submitParkValuationLeaderboard(calculateParkValuation(), { force: true });
  }
  const data = await fetchParkLeaderboardEntries();
  cachedLeaderboard = {
    loading: false,
    loaded: true,
    available: Boolean(data.available),
    mode: data.mode || 'global',
    reason: data.reason || '',
    entries: data.entries || [],
    userRank: data.userRank || null
  };
  if (getState().runtime.leaderboardOpen) renderLeaderboardOverlay();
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
  else if (quest.id.includes('branch') || quest.id.includes('net')) setStateMapOpen(true);
  else if (quest.id.includes('cars') || quest.id.includes('ev')) setActiveModal('garage', 'market');
  else setActiveModal('garage', 'zones');
}

function setupUiEvents() {
  document.addEventListener('pointerdown', (e) => {
    unlockAudioOnGesture();
    if (e.target.closest?.('#side-console')) {
      pointerDownInConsole = true;
    }
    const fbar = e.target.closest?.('.class-filter-bar');
    if (fbar && e.pointerType === 'mouse') {
      fbar._dragX = e.clientX;
      fbar._dragScroll = fbar.scrollLeft;
      fbar._dragMoved = false;
      fbar._isDragging = true;
    }
  }, { passive: true });

  document.addEventListener('pointermove', (e) => {
    const fbar = document.querySelector('#side-console .console-view-pane:not([hidden]) .class-filter-bar, #side-console > .console-body > .class-filter-bar');
    if (!fbar || !fbar._isDragging) return;
    const dx = e.clientX - (fbar._dragX || 0);
    if (Math.abs(dx) > 5) fbar._dragMoved = true;
    if (fbar._dragMoved) fbar.scrollLeft = (fbar._dragScroll || 0) - dx;
  }, { passive: true });

  document.addEventListener('wheel', (e) => {
    const fbar = e.target.closest?.('.class-filter-bar');
    if (!fbar || fbar.scrollWidth <= fbar.clientWidth + 1) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      fbar.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }, { passive: false });

  document.addEventListener('click', (e) => {
    const fbar = e.target.closest?.('.class-filter-bar');
    if (fbar?._dragMoved) {
      fbar._dragMoved = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  const releaseConsoleDrag = () => {
    const fbar = document.querySelector('#side-console .console-view-pane:not([hidden]) .class-filter-bar, #side-console > .console-body > .class-filter-bar');
    if (fbar) fbar._isDragging = false;
    if (!pointerDownInConsole) return;
    pointerDownInConsole = false;
    if (consoleDirty) renderSideConsole();
  };
  window.addEventListener('pointerup', releaseConsoleDrag, { passive: true });
  window.addEventListener('pointercancel', releaseConsoleDrag, { passive: true });

  window.addEventListener('blur', clearCameraKeys);
  window.addEventListener('keyup', (e) => setCameraKeyState(e.code, false));

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const activeEl = document.activeElement;
    const tag = activeEl?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const st = getState();
    const isBack = e.code === 'Escape' || e.code === 'GoBack' || (e.code === 'Backspace' && !st.runtime.namingModalMode);
    if (isBack && !st.runtime.activeMiniGame && !isFineDocumentOpen()) {
      if (mobileDockMenuOpen) {
        if (e.code !== 'Escape') e.preventDefault();
        playSfx('click');
        setMobileDockMenuOpen(false);
        return;
      }
      if (st.runtime.dailyRewardsOpen) {
        if (e.code !== 'Escape') e.preventDefault();
        playSfx('click');
        st.runtime.dailyRewardsOpen = false;
        renderDailyRewardsOverlay();
        return;
      }
      if (st.runtime.luckySpinOpen && !st.runtime.luckySpinSpinning) {
        if (e.code !== 'Escape') e.preventDefault();
        playSfx('click');
        st.runtime.luckySpinOpen = false;
        renderLuckySpinOverlay();
        return;
      }
      if (st.runtime.settingsOpen) {
        if (e.code !== 'Escape') e.preventDefault();
        playSfx('click');
        setSettingsOpen(false);
        return;
      }
      if (st.runtime.tutorialOpen) {
        if (e.code !== 'Escape') e.preventDefault();
        playSfx('click');
        completeTutorial();
        renderTutorialOverlay();
        return;
      }
      if (st.runtime.stateMapOpen) {
        if (e.code !== 'Escape') e.preventDefault();
        playSfx('click');
        setStateMapOpen(false);
        return;
      }
      if (st.runtime.activeModal) {
        if (e.code !== 'Escape') e.preventDefault();
        playSfx('click');
        setActiveModal(null);
        return;
      }
    }

    // Определение активного модального окна / консоли для клавиатурной и ТВ D-Pad навигации
    const activeScope = [
      'settings-overlay',
      'tutorial-overlay',
      'state-map-overlay',
      'day-summary-overlay',
      'waybill-overlay',
      'zero-money-overlay',
      'fine-doc-overlay',
      'minigame-overlay'
    ]
      .map((id) => document.getElementById(id))
      .find((el) => el && el.style.display !== 'none' && el.innerHTML.trim() !== '') ||
      (st.runtime.activeModal ? document.getElementById('side-console') : null);

    if (activeScope) clearCameraKeys();

    if (activeScope && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      const focusables = Array.from(
        activeScope.querySelectorAll('button:not([disabled]), [data-action]:not([disabled]), input, select')
      ).filter((el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0);
      if (focusables.length > 0) {
        e.preventDefault();
        const curIdx = focusables.indexOf(activeEl);
        if (curIdx < 0) {
          focusables[0].focus();
          focusables[0].scrollIntoView?.({ block: 'nearest' });
          return;
        }
        const curRect = activeEl.getBoundingClientRect();
        const cx = curRect.left + curRect.width * 0.5;
        const cy = curRect.top + curRect.height * 0.5;
        const dir = e.code === 'ArrowRight' ? [1, 0] : e.code === 'ArrowLeft' ? [-1, 0] : e.code === 'ArrowDown' ? [0, 1] : [0, -1];
        let bestEl = null;
        let bestScore = Infinity;
        for (const cand of focusables) {
          if (cand === activeEl) continue;
          const r = cand.getBoundingClientRect();
          const dx = r.left + r.width * 0.5 - cx;
          const dy = r.top + r.height * 0.5 - cy;
          const proj = dx * dir[0] + dy * dir[1];
          if (proj <= 6) continue;
          const ortho = Math.abs(dx * dir[1] - dy * dir[0]);
          const score = proj + ortho * 2.2;
          if (score < bestScore) {
            bestScore = score;
            bestEl = cand;
          }
        }
        if (!bestEl) {
          const step = e.code === 'ArrowRight' || e.code === 'ArrowDown' ? 1 : -1;
          bestEl = focusables[(curIdx + step + focusables.length) % focusables.length];
        }
        bestEl.focus();
        bestEl.scrollIntoView?.({ block: 'nearest' });
      }
      return;
    }

    if (activeScope && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Select') && activeEl?.click) {
      e.preventDefault();
      activeEl.click();
      return;
    }

    // PC Camera controls & Keyboard hotkeys
    if (!activeScope && !st.runtime.activeMiniGame && !st.runtime.namingModalMode && !st.runtime.mainMenuOpen) {
      const camKeys = new Set([
        'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
        'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE',
        'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'ChannelUp', 'ChannelDown'
      ]);
      if (camKeys.has(e.code)) {
        e.preventDefault();
        setCameraKeyState(e.code, true);
      } else if (e.code === 'KeyR' || e.code === 'Digit0') {
        e.preventDefault();
        resetCameraView();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        setStateMapOpen(true);
      } else if (e.code === 'KeyG') {
        e.preventDefault();
        setActiveModal('garage', 'fleet');
      } else if (e.code === 'KeyB') {
        e.preventDefault();
        setActiveModal('garage', 'zones');
      } else if (e.code === 'KeyL') {
        e.preventDefault();
        st.runtime.luckySpinOpen = !st.runtime.luckySpinOpen;
        renderLuckySpinOverlay();
      } else if (e.code === 'KeyK') {
        e.preventDefault();
        st.runtime.dailyRewardsOpen = !st.runtime.dailyRewardsOpen;
        renderDailyRewardsOverlay();
      } else if (e.code === 'Space') {
        e.preventDefault();
        const nowMs = Date.now();
        const drivingCar =
          st.cars.find((c) => c.status === 'on_trip' && (c.nitroUntilMs || 0) <= nowMs) ||
          st.cars.find((c) => c.status === 'on_trip');
        if (drivingCar) {
          activateCarNitro(drivingCar.id, { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 });
        }
      } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].includes(e.code)) {
        const hubs = ['garage', 'supply', 'staff', 'fines', 'empire'];
        const pick = hubs[Number(e.code.slice(5)) - 1];
        if (pick) {
          e.preventDefault();
          setActiveModal(pick);
        }
      }
    }
  });

  document.addEventListener('click', async (e) => {
    if (mobileDockMenuOpen && !e.target.closest('.cockpit-bottom')) {
      setMobileDockMenuOpen(false);
    }
    const rtClick = getState().runtime;
    if (rtClick.menuPopoverOpen && !e.target.closest('.hud-menu-wrap')) {
      rtClick.menuPopoverOpen = false;
      renderHudAll();
    }
    if ((rtClick.ordersPopoverOpen || rtClick.sessionTasksOpen) && !e.target.closest('#dispatch-feed')) {
      rtClick.ordersPopoverOpen = false;
      rtClick.sessionTasksOpen = false;
      renderHudAll();
    }
    if (e.target?.id === 'state-map-overlay' && getState().runtime.stateMapOpen) {
      playSfx('click');
      setStateMapOpen(false);
      return;
    }
    if (e.target?.id === 'settings-overlay' && getState().runtime.settingsOpen) {
      playSfx('click');
      setSettingsOpen(false);
      return;
    }
    if (e.target?.id === 'daily-rewards-overlay' && getState().runtime.dailyRewardsOpen) {
      playSfx('click');
      getState().runtime.dailyRewardsOpen = false;
      renderDailyRewardsOverlay();
      renderGuidedTutorial();
      return;
    }
    if (e.target?.id === 'lucky-spin-overlay' && getState().runtime.luckySpinOpen && !getState().runtime.luckySpinSpinning) {
      playSfx('click');
      getState().runtime.luckySpinOpen = false;
      renderLuckySpinOverlay();
      renderGuidedTutorial();
      return;
    }
    if (e.target?.id === 'leaderboard-overlay' && getState().runtime.leaderboardOpen) {
      playSfx('click');
      setLeaderboardOpen(false);
      return;
    }
    const el = e.target.closest('[data-action]');
    if (!el) return;
    if (el.closest('#economy-event-banner, #tire-warning-banner, #incident-alert-banner, #raise-alert-banner')) {
      e.stopPropagation();
    }
    const action = el.getAttribute('data-action');

    switch (action) {
      case 'close-day-summary':
        playSfx('click');
        setDaySummaryReport(null);
        setPauseReason('dayReport', false);
        saveGame({ flushCloud: false });
        submitParkValuationLeaderboard(calculateParkValuation(), { force: true }).catch(() => {});
        renderDaySummaryOverlay();
        renderHudAll();
        tryShowInterstitialAd({ trigger: 'day_report_close' });
        break;
      case 'close-daily-toast': {
        playSfx('click');
        const tEl = document.getElementById('daily-toast-banner');
        if (tEl) tEl.style.display = 'none';
        if (dailyToastTimerId) clearTimeout(dailyToastTimerId);
        tryShowInterstitialAd({ trigger: 'day_report_close' });
        break;
      }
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
        else {
          showToast(L('🏗️ Стройка началась!', '🏗️ Construction started!'), 'good');
          setActiveModal(null);
        }
        consoleDirty = true;
        break;
      }
      case 'inspect-slot': {
        playSfx('click');
        setSelectedSlot(el.getAttribute('data-slot'));
        break;
      }
      case 'buy-build-slot': {
        const sId = el.getAttribute('data-slot');
        const res = buyBuildSlot(sId);
        if (!res.ok) showToast(res.reason, 'warn');
        else {
          showToast(L('✅ Участок выкуплен! Выберите здание для постройки.', '✅ Lot bought! Choose a building.'), 'good');
          if (getState().runtime.activeModal === 'slot_build') setSelectedSlot(sId);
          else setActiveModal('garage', 'zones');
        }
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
      case 'open-state-map': {
        playSfx('click');
        setMobileDockMenuOpen(false);
        const willOpen = !getState().runtime.stateMapOpen;
        if (willOpen && getState().runtime.activeModal) setActiveModal(null);
        setStateMapOpen(willOpen);
        renderStateMapOverlay();
        renderHudAll();
        break;
      }
      case 'close-state-map': {
        playSfx('click');
        setStateMapOpen(false);
        renderStateMapOverlay();
        renderHudAll();
        break;
      }
      case 'open-hub': {
        const hub = el.getAttribute('data-hub');
        const sub = el.getAttribute('data-sub');
        setMobileDockMenuOpen(false);
        const rtOpen = getState().runtime;
        rtOpen.seenBadges = rtOpen.seenBadges || {};
        if (hub) rtOpen.seenBadges[hub] = true;
        if (hub === 'staff' && sub === 'drivers') rtOpen.driverDetailId = null;
        if (rtOpen.stateMapOpen) setStateMapOpen(false);
        if (rtOpen.activeModal === hub && !sub) {
          playSfx('modal_close');
          setActiveModal(null);
          tryShowInterstitialAd();
        } else if (sub && rtOpen.activeModal === hub && rtOpen.modalSubTab[hub] === sub) {
          playSfx('click');
          hudDirty = true;
          scheduleSideConsoleRender();
        } else {
          playSfx(rtOpen.activeModal ? 'click' : 'modal_open');
          setActiveModal(hub, sub);
          if (hub === 'empire' && !isPaymentsCatalogAvailable()) {
            ensurePaymentsCatalogLoaded().catch(() => {});
          }
        }
        break;
      }
      case 'inspect-car': {
        const carId = el.getAttribute('data-car-id');
        if (carId) {
          playSfx('click');
          setMobileDockMenuOpen(false);
          if (getState().runtime.stateMapOpen) setStateMapOpen(false);
          setSelectedCar(carId);
        }
        break;
      }
      case 'close-console':
        playSfx('modal_close');
        setActiveModal(null);
        tryShowInterstitialAd();
        break;
      case 'hub-subtab': {
        playSfx('tab_switch');
        const nextHub = el.getAttribute('data-hub');
        const nextSub = el.getAttribute('data-sub');
        const rtSub = getState().runtime;
        if (rtSub.activeModal === nextHub && rtSub.modalSubTab[nextHub] === nextSub) break;
        setActiveModal(nextHub, nextSub);
        if (nextHub === 'empire' && !isPaymentsCatalogAvailable()) {
          ensurePaymentsCatalogLoaded().catch(() => {});
        }
        break;
      }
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
      case 'open-settings':
        playSfx('modal_open');
        if (getState().runtime.leaderboardOpen) setLeaderboardOpen(false);
        setSettingsOpen(true);
        break;
      case 'close-settings':
        playSfx('modal_close');
        setSettingsOpen(false);
        break;
      case 'open-leaderboard':
        if (!isLeaderboardUiVisible()) break;
        playSfx('modal_open');
        if (getPlatformDriver() === 'playgama' && getLeaderboardMode() === 'native_popup') {
          await submitParkValuationLeaderboard(calculateParkValuation(), { force: true });
          await openNativeLeaderboardPopup();
          break;
        }
        if (getState().runtime.settingsOpen) setSettingsOpen(false);
        setLeaderboardOpen(true);
        refreshLeaderboard();
        break;
      case 'close-leaderboard':
        playSfx('modal_close');
        setLeaderboardOpen(false);
        break;
      case 'toggle-mute':
        updateSettings({ soundEnabled: !getState().settings.soundEnabled });
        renderHudAll();
        renderSettingsOverlay();
        break;
      case 'toggle-sfx': {
        const nextSfx = getState().settings.sfxEnabled === false;
        updateSettings({ sfxEnabled: nextSfx });
        if (nextSfx) playSfx('click');
        renderHudAll();
        renderSettingsOverlay();
        break;
      }
      case 'toggle-music':
        updateSettings({ musicEnabled: getState().settings.musicEnabled === false });
        renderHudAll();
        renderSettingsOverlay();
        break;
      case 'reset-cam':
        playSfx('click');
        resetCameraView();
        break;
      case 'toggle-mobile-menu':
        playSfx('click');
        setMobileDockMenuOpen(!mobileDockMenuOpen);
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
        if (!res.ok) { playSfx('error'); showToast(res.reason, 'warn'); }
        else if (getState().runtime.guidedTutorial?.active && getState().runtime.guidedTutorial.step === 2) {
          advanceGuidedTutorial(3);
        }
        consoleDirty = true;
        break;
      }
      case 'open-driver-detail': {
        playSfx('click');
        getState().runtime.driverDetailId = el.getAttribute('data-driver-id');
        consoleDirty = true;
        break;
      }
      case 'open-car-driver-detail': {
        const drvId = el.getAttribute('data-driver-id');
        if (drvId) {
          playSfx('click');
          getState().runtime.driverDetailId = drvId;
          setActiveModal('staff', 'drivers');
          consoleDirty = true;
        }
        break;
      }
      case 'close-driver-detail': {
        playSfx('click');
        getState().runtime.driverDetailId = null;
        if (!getState().runtime.activeExclusiveReveal) unmountDriverCarPreview();
        consoleDirty = true;
        break;
      }
      case 'focus-drv-car-select': {
        document.getElementById('drv-detail-car-select')?.focus();
        break;
      }
      case 'driver-filter': {
        playSfx('tab_switch');
        driverFilter = el.getAttribute('data-filter') || 'all';
        consoleDirty = true;
        break;
      }
      case 'fleet-class-filter': {
        playSfx('tab_switch');
        fleetClassFilter = el.getAttribute('data-filter') || 'all';
        consoleDirty = true;
        break;
      }
      case 'market-class-filter': {
        playSfx('tab_switch');
        marketClassFilter = el.getAttribute('data-filter') || 'all';
        consoleDirty = true;
        break;
      }
      case 'toggle-post-detail': {
        playSfx('click');
        const rId = el.getAttribute('data-role');
        openPostDetailRoleId = openPostDetailRoleId === rId ? null : rId;
        consoleDirty = true;
        break;
      }
      case 'upgrade-zone-free': {
        const res = startZoneUpgrade(el.getAttribute('data-zone'), { useFreeToken: true });
        if (!res.ok) showToast(res.reason, 'warn');
        else {
          showToast(L('🎟️ Бесплатное улучшение запущено!', '🎟️ Free Upgrade Started!'), 'good');
          if (getState().runtime.guidedTutorial?.active && getState().runtime.guidedTutorial.step === 2) {
            advanceGuidedTutorial(3);
          }
        }
        consoleDirty = true;
        break;
      }
      case 'open-daily-rewards': {
        playSfx('modal_open');
        getState().runtime.dailyRewardsOpen = true;
        renderDailyRewardsOverlay();
        renderGuidedTutorial();
        break;
      }
      case 'close-daily-rewards': {
        playSfx('modal_close');
        getState().runtime.dailyRewardsOpen = false;
        renderDailyRewardsOverlay();
        renderGuidedTutorial();
        break;
      }
      case 'claim-daily-reward':
      case 'claim-daily-reward-2x': {
        const res = await claimDailyLoginReward({ doubledByAd: action === 'claim-daily-reward-2x' });
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        renderDailyRewardsOverlay();
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'open-lucky-spin': {
        playSfx('modal_open');
        luckySpinResultInfo = null;
        getState().runtime.luckySpinOpen = true;
        renderLuckySpinOverlay();
        renderGuidedTutorial();
        break;
      }
      case 'close-lucky-spin': {
        if (getState().runtime.luckySpinSpinning) break;
        playSfx('modal_close');
        getState().runtime.luckySpinOpen = false;
        renderLuckySpinOverlay();
        renderGuidedTutorial();
        break;
      }
      case 'spin-lucky-free':
      case 'spin-lucky-ad': {
        const st = getState();
        if (st.runtime.luckySpinSpinning) break;
        const startAngle = luckySpinAngleDeg;
        st.runtime.luckySpinSpinning = true;
        luckySpinResultInfo = null;
        renderLuckySpinOverlay();
        const res = await spinLuckyWheel({ useAd: action === 'spin-lucky-ad', deferCelebration: true });
        if (!res.ok) {
          st.runtime.luckySpinSpinning = false;
          if (res.reason) showToast(res.reason, 'warn');
          renderLuckySpinOverlay();
          break;
        }
        const nSlices = CONFIG.LUCKY_SPIN?.SLICES?.length || 8;
        const sliceDeg = 360 / nSlices;
        const desiredMod = (360 - res.sliceIndex * sliceDeg) % 360;
        const curMod = ((startAngle % 360) + 360) % 360;
        const delta = (desiredMod - curMod + 360) % 360;
        const targetAngle = startAngle + 360 * 5 + delta;
        luckySpinAngleDeg = targetAngle;

        const rotator = document.getElementById('lucky-wheel-rotator');
        if (rotator) {
          rotator.style.transform = `rotate(${startAngle}deg)`;
          void rotator.getBoundingClientRect();
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              const elRot = document.getElementById('lucky-wheel-rotator');
              if (elRot) elRot.style.transform = `rotate(${targetAngle}deg)`;
            });
          });
        }
        for (const delay of [120, 260, 420, 610, 830, 1090, 1390, 1740, 2150, 2620, 3120]) {
          setTimeout(() => playSfx('wheel_tick'), delay);
        }
        setTimeout(() => {
          res.celebrate?.();
          st.runtime.luckySpinSpinning = false;
          luckySpinResultInfo = `🎉 ${res.slice.icon} ${L(res.slice.labelRu || res.slice.label, res.slice.labelEn || res.slice.label)}: ${res.prizeText}`;
          renderLuckySpinOverlay();
          renderHudAll();
        }, 3480);
        break;
      }
      case 'claim-cash-van': {
        const res = await claimCashVanReward();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        renderHudAll();
        break;
      }
      case 'claim-sky-blimp': {
        const res = await claimSkyBlimpReward();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        renderHudAll();
        break;
      }
      case 'claim-micro-event': {
        const r = el.getBoundingClientRect();
        claimStreetMicroSpot({ x: r.left + r.width * 0.5, y: r.top });
        renderHudAll();
        break;
      }
      case 'restock-all-supplies': {
        const res = restockAllSuppliesInstant();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        else showToast(L(`⚡ Заказано позиций: ${res.orderedCount} (${formatRubles(res.totalCost)})!`, `⚡ Ordered ${res.orderedCount} supplies (${formatRubles(res.totalCost)})!`), 'good');
        consoleDirty = true;
        renderHudAll();
        break;
      }
      case 'pay-all-fines': {
        if ((getState().fines || []).length === 0) {
          showToast(L('Нет неоплаченных штрафов', 'No open traffic tickets'), 'warn');
          break;
        }
        openPayAllFinesModal();
        break;
      }
      case 'tutorial-nitro': {
        const st = getState();
        const drivingCar = st.cars.find((c) => c.status === 'on_trip') || st.cars[0];
        if (drivingCar) {
          activateCarNitro(drivingCar.id, { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 });
        }
        advanceGuidedTutorial(2);
        break;
      }
      case 'tutorial-finish': {
        finishGuidedTutorial({ rewardBonus: true });
        break;
      }
      case 'send-car-bay': {
        const carId = el.getAttribute('data-car-id');
        const srv = el.getAttribute('data-service');
        const tireArg = srv === 'tire_change' ? (el.getAttribute('data-tire') || getRequiredTireTypeForSeason()) : null;
        const res = sendCarToBay(carId, srv, tireArg);
        if (!res.ok) {
          showToast(res.reason, 'warn');
        } else if (srv === 'tire_change' && res.manualWait) {
          setActiveModal(null);
          showToast(L('Авто едет на шиномонтаж — после подъезда нажмите «Переобуть вручную»', 'Car heading to tire bay — tap Manual Swap once it arrives'), 'good');
        } else {
          showToast(L('Машина направлена на пост — дождитесь подъезда', 'Car heading to bay — wait for arrival'), 'good');
        }
        consoleDirty = true;
        break;
      }
      case 'swap-all-tires': {
        const res = swapAllFleetSeasonalTires();
        if (!res.ok) {
          const msg = res.reason || (res.busyOrQueued > 0
            ? L('Машины на линии или посты сейчас заняты', 'Cars are busy or bays are occupied')
            : L('Нет доступных авто для переобувки', 'No eligible idle cars to dispatch'));
          showToast(msg, 'warn');
          if (res.outOfStockCount > 0 && !getState().runtime.activeModal) {
            setActiveModal('supply', 'warehouse');
          }
        } else {
          const parts = [L(`Направлено авто: ${res.dispatched}`, `Dispatched: ${res.dispatched}`)];
          if (res.manualWaitCount > 0) parts.push(L(`ожидают ручной замены: ${res.manualWaitCount}`, `manual swap needed: ${res.manualWaitCount}`));
          if (res.busyOrQueued > 0) parts.push(L(`в рейсе/очереди: ${res.busyOrQueued}`, `busy/queued: ${res.busyOrQueued}`));
          if (res.outOfStockCount > 0) parts.push(L(`нет шин: ${res.outOfStockCount}`, `out of stock: ${res.outOfStockCount}`));
          showToast(parts.join(' · '), res.outOfStockCount > 0 || res.brokenBay ? 'warn' : 'good');
          if (res.manualWaitCount > 0) {
            setActiveModal(null);
          }
        }
        consoleDirty = true;
        hudDirty = true;
        break;
      }
      case 'buy-new-car': {
        const res = buyNewCar(el.getAttribute('data-key'));
        if (!res.ok) { playSfx('error'); showToast(res.reason, 'warn'); }
        consoleDirty = true;
        break;
      }
      case 'buy-used-car': {
        const res = buyUsedCar(el.getAttribute('data-offer-id'));
        if (!res.ok) { playSfx('error'); showToast(res.reason, 'warn'); }
        consoleDirty = true;
        break;
      }
      case 'buy-used-car-loan': {
        const res = buyUsedCarOnLoan(el.getAttribute('data-offer-id'));
        if (!res.ok) { playSfx('error'); showToast(res.reason, 'warn'); }
        else {
          const total = res.autoLoan?.totalToRepay || 0;
          showToast(L(`Авто оформлено в кредит $0 (к выплате ${formatRubles(total)})`, `Car financed $0 down (${formatRubles(total)} total)`), 'good');
        }
        consoleDirty = true;
        hudDirty = true;
        break;
      }
      case 'repay-auto-loan': {
        const res = repayAutoLoanEarly(el.getAttribute('data-amount') || 'all');
        if (!res.ok) showToast(res.reason, 'warn');
        else if (res.paidOff) showToast(L(`Автокредит полностью погашен (−${formatRubles(res.paid)})`, `Auto loan fully paid off (−${formatRubles(res.paid)})`), 'good');
        else showToast(L(`Внесено по кредиту: ${formatRubles(res.paid)}`, `Paid toward auto loan: ${formatRubles(res.paid)}`), 'good');
        consoleDirty = true;
        hudDirty = true;
        break;
      }
      case 'sell-car': {
        const res = sellCar(el.getAttribute('data-car-id'));
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'transfer-excl-city': {
        const cId = el.getAttribute('data-car-id');
        const targetCityId = document.getElementById('car-transfer-city-select')?.value;
        const res = transferExclusiveCarToCity(cId, targetCityId);
        if (!res.ok) showToast(res.reason, 'warn');
        else {
          playSfx('click');
          const tName = getState().parks?.[targetCityId]?.name || targetCityId;
          showToast(L(`⇄ Перенесена в: ${tName}`, `⇄ Transferred to: ${tName}`), 'good');
          setActiveModal('garage', 'exclusive');
          renderHudAll();
        }
        consoleDirty = true;
        break;
      }
      case 'move-excl-here': {
        const cId = el.getAttribute('data-car-id');
        const targetCityId = getState().activeCityId;
        const res = transferExclusiveCarToCity(cId, targetCityId);
        if (!res.ok) showToast(res.reason, 'warn');
        else {
          playSfx('click');
          showToast(L('⇄ Эксклюзив доставлен в текущий город!', '⇄ Exclusive delivered to this city!'), 'good');
          renderHudAll();
        }
        consoleDirty = true;
        break;
      }
      case 'sell-car-confirm': {
        const cId = el.getAttribute('data-car-id');
        if (el.getAttribute('data-armed') !== '1') {
          el.setAttribute('data-armed', '1');
          el.textContent = L('Точно продать? (Нельзя купить!)', 'Sure? Cannot buy back!');
          setTimeout(() => {
            if (el.isConnected) {
              el.removeAttribute('data-armed');
              el.textContent = `🔒 ${L('Продать', 'Sell')}`;
            }
          }, 4500);
          break;
        }
        const res = sellCar(cId, { confirmExclusive: true });
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        break;
      }
      case 'excl-reveal-close': {
        playSfx('click');
        closeExclusiveRevealOverlay({ focusCity: false });
        consoleDirty = true;
        hudDirty = true;
        break;
      }
      case 'excl-reveal-show-city': {
        playSfx('click');
        closeExclusiveRevealOverlay({ focusCity: true });
        consoleDirty = true;
        hudDirty = true;
        break;
      }
      case 'accept-order': {
        const res = acceptOrderById(el.getAttribute('data-order-id'), { manualClick: true });
        if (!res.ok) showToast(res.reason, 'warn');
        else if (res.trip?.isManualRide) {
          getState().runtime.ordersPopoverOpen = false;
          if (getState().runtime.activeModal === 'orders') setActiveModal(null);
        }
        renderHudAll();
        consoleDirty = true;
        break;
      }
      case 'cycle-speed-incl-pause': {
        playSfx('click');
        const st = getState();
        const isPausedNow = Boolean(st.runtime.pauseReasons.manual);
        const curSpd = st.runtime.simSpeed || 1;
        if (isPausedNow) {
          setPauseReason('manual', false);
          setSimSpeed(1);
        } else if (curSpd === 1) {
          setSimSpeed(2);
        } else if (curSpd === 2) {
          setSimSpeed(4);
        } else {
          setPauseReason('manual', true);
        }
        renderHudAll();
        break;
      }
      case 'cycle-speed': {
        playSfx('click');
        const st = getState();
        const speeds = CONFIG.SIMULATION?.SPEED_MULTIPLIERS || [1, 2, 4];
        const curIdx = speeds.indexOf(st.runtime.simSpeed || 1);
        const nextSpd = speeds[(curIdx + 1) % speeds.length];
        setPauseReason('manual', false);
        setSimSpeed(nextSpd);
        renderHudAll();
        break;
      }
      case 'toggle-menu-popover': {
        playSfx('click');
        const rt = getState().runtime;
        rt.menuPopoverOpen = !rt.menuPopoverOpen;
        if (rt.menuPopoverOpen) {
          rt.ordersPopoverOpen = false;
          rt.sessionTasksOpen = false;
          toastActive = false;
          document.getElementById('toast-banner')?.classList.remove('visible', 'toast-banner--bottom');
        }
        renderHudAll();
        break;
      }
      case 'toggle-orders-popover': {
        playSfx('click');
        const rt = getState().runtime;
        rt.ordersPopoverOpen = !rt.ordersPopoverOpen;
        if (rt.ordersPopoverOpen) {
          rt.menuPopoverOpen = false;
          rt.sessionTasksOpen = false;
        }
        renderHudAll();
        break;
      }
      case 'toggle-session-tasks': {
        playSfx('click');
        const rt = getState().runtime;
        rt.sessionTasksOpen = !rt.sessionTasksOpen;
        if (rt.sessionTasksOpen) {
          rt.ordersPopoverOpen = false;
          rt.menuPopoverOpen = false;
        }
        renderHudAll();
        break;
      }
      case 'claim-session-tasks': {
        const res = claimSessionTasksReward();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        getState().runtime.sessionTasksOpen = false;
        hudDirty = true;
        break;
      }
      case 'claim-offline':
      case 'claim-offline-2x': {
        const res = await claimOfflineEarnings({ doubledByAd: action === 'claim-offline-2x' });
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        renderOfflineEarningsOverlay();
        hudDirty = true;
        break;
      }
      case 'double-day-summary-ad': {
        const report = getState().runtime.daySummaryReport;
        if (!report || report.doubledByAd) break;
        const ad = await showRewardedVideoAd('day_summary_2x');
        if (!ad.rewarded) {
          if (ad.reason) showToast(ad.reason, 'warn');
          break;
        }
        const bonus = Math.max(50, Math.round(report.pnl?.revenue || 0));
        report.doubledByAd = true;
        adjustMoney(bonus, 'bonus', { reason: 'day_summary_2x_ad' });
        report.balanceAfter = getState().money;
        playSfx('fanfare');
        notifyHappyTime();
        emitEvent('juice_celebrate', { kind: 'confetti', count: 44 });
        showToast(`+${formatRubles(bonus)} (2×)!`, 'good');
        renderDaySummaryOverlay();
        hudDirty = true;
        break;
      }
      case 'collect-all-vaults': {
        const total = collectAllCityVaults();
        if (total > 0) {
          playSfx('big_register');
          emitEvent('juice_celebrate', { kind: 'confetti', count: 38 });
          showToast(`+${formatRubles(total)}!`, 'good');
        }
        renderStateMapOverlay();
        hudDirty = true;
        break;
      }
      case 'ad-shortfall-cash': {
        const res = await activateShortfallCashAd(Number(el.getAttribute('data-amount')) || 0);
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        consoleDirty = true;
        hudDirty = true;
        break;
      }
      case 'ad-tune-all': {
        const res = await activateTuneAllFleetAd();
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        consoleDirty = true;
        hudDirty = true;
        break;
      }
      case 'tune-all-cash': {
        const cost = Math.max(0, Number(el.getAttribute('data-cost')) || 0);
        if (getState().money < cost) {
          showToast(L('Недостаточно средств', 'Not enough cash'), 'warn');
          break;
        }
        adjustMoney(-cost, 'repairs', { reason: 'tune_all_fleet' });
        const cnt = tuneAllFleetInstant();
        playSfx('service_done');
        showToast(L(`🛠️ ${cnt} авто обслужены!`, `🛠️ ${cnt} cars tuned!`), 'good');
        consoleDirty = true;
        hudDirty = true;
        break;
      }
      case 'toggle-auto-restock': {
        const st = getState();
        st.warehouse.autoRestock = !st.warehouse.autoRestock;
        playSfx('click');
        consoleDirty = true;
        break;
      }
      case 'quick-fix-order': {
        const kind = el.getAttribute('data-fix-kind');
        const carId = el.getAttribute('data-car-id');
        if (kind === 'service_car' || kind === 'repair_car') {
          if (carId) sendCarToBay(carId, kind === 'repair_car' ? 'maintenance' : 'auto');
          setActiveModal(null);
        } else if (kind === 'hire_driver') {
          setActiveModal('staff');
        } else if (kind === 'pay_fines') {
          openPayAllFinesModal();
        } else {
          setActiveModal('garage', 'market');
        }
        hudDirty = true;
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
      case 'building-interact': {
        const zId = el.getAttribute('data-zone');
        const onDemand = el.getAttribute('data-ondemand') === '1';
        const res = openBuildingInteraction(zId, { onDemand });
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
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
      case 'refresh-driver-candidates': {
        const res = refreshDriverCandidatesPaid();
        if (!res.ok) showToast(res.reason, 'warn');
        consoleDirty = true;
        hudDirty = true;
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
        const fId = el.getAttribute('data-driver-id');
        const res = fireDriver(fId);
        if (!res.ok) showToast(res.reason, 'warn');
        else if (getState().runtime.driverDetailId === fId) {
          getState().runtime.driverDetailId = null;
          if (!getState().runtime.activeExclusiveReveal) unmountDriverCarPreview();
        }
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
      case 'toggle-excl-cheat': {
        if (!CONFIG.DEV_CHEATS?.ENABLED) break;
        const on = toggleForceExclusiveCheat();
        showToast(on ? L('Читкод: 100% эксклюзив на колесе ВКЛ', 'DEV 100% Exclusive Drop ON') : L('Читкод: 100% эксклюзив на колесе ВЫКЛ', 'DEV 100% Exclusive Drop OFF'), on ? 'good' : 'warn');
        renderLuckySpinOverlay();
        renderHudAll();
        consoleDirty = true;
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
        setSettingsOpen(false);
        setActiveModal(null);
        setTutorialOpen(true, 0);
        break;
      }
      case 'select-network-city': {
        getState().runtime.selectedNetworkCityId = el.getAttribute('data-city-id');
        if (!getState().runtime.stateMapOpen) {
          setStateMapOpen(true);
        }
        playSfx('click');
        renderStateMapOverlay();
        consoleDirty = true;
        break;
      }
      case 'switch-city': {
        const cId = el.getAttribute('data-city-id');
        const res = switchActiveCity(cId);
        if (!res.ok) showToast(res.reason, 'warn');
        else {
          playSfx('click');
          setStateMapOpen(false);
          showToast(`${L('📍 Парк:', '📍 Park:')} ${getCurrentPark()?.name || ''}`, 'good');
        }
        renderStateMapOverlay();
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
          notifyHappyTime();
          setStateMapOpen(false);
          showToast(L(`🎉 Открыт город: ${res.park.name}`, `🎉 Opened: ${res.park.name}`), 'good');
          tryShowInterstitialAd({ trigger: 'city_unlock' });
          await saveGame({ flushCloud: true });
        }
        renderStateMapOverlay();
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
      case 'snooze-bg-city-alert': {
        snoozeInactiveCityAlerts(45000);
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
        const productId = el.getAttribute('data-id');
        const buyPromise = buyIapProduct(productId);
        consoleDirty = true;
        renderSideConsole();
        const res = await buyPromise;
        if (!res.ok) {
          showToast(
            res.reason || L('Покупка не прошла. Попробуйте позже.', 'Purchase failed. Please try again later.'),
            res.cancelled ? 'warn' : 'bad'
          );
        } else {
          showToast(res.message || L('Покупка успешно зачислена!', 'Purchase credited!'), 'good');
          renderHudAll();
          syncStickyBanner();
        }
        consoleDirty = true;
        renderSideConsole();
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
        const res = await activateRewardedInstantRepair(el.getAttribute('data-car-id') || null);
        if (!res.ok && res.reason) showToast(res.reason, 'warn');
        consoleDirty = true;
        hudDirty = true;
        break;
      }
      case 'ad-speedup-build': {
        const ad = await showRewardedVideoAd('build_speedup');
        if (!ad.rewarded) showToast(ad.reason, 'warn');
        else applyAdSpeedupToConstructions(el.getAttribute('data-zone') || null);
        renderHudAll();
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
        dismissEconomyBanner();
        playSfx('cash');
        showToast(L('Тарифы и комиссия выровнены под текущую ситуацию на рынке', 'Tariffs & commission adjusted to current market'), 'good');
        renderTopNotifications();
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
        else if (res.ok) showToast(L('Аккаунт подключён', 'Account connected'), 'good');
        consoleDirty = true;
        renderHudAll();
        renderSideConsole();
        break;
      }
      case 'retry-iap-catalog': {
        ensurePaymentsCatalogLoaded({ force: true }).catch(() => {});
        break;
      }
      case 'manual-save':
        await saveGame({ flushCloud: true });
        showToast(L('Прогресс сохранён', 'Progress saved'), 'good');
        break;
      case 'set-lang': {
        const nextLang = el.getAttribute('data-lang') === 'en' ? 'en' : 'ru';
        const st = getState();
        let renamedAny = false;
        syncCurrentParkFromState();
        for (const c of CONFIG.CITIES) {
          const p = st.parks?.[c.id];
          if (p && (p.name === c.defaultNameRu || p.name === c.defaultNameEn)) {
            p.name = nextLang === 'en' ? c.defaultNameEn : c.defaultNameRu;
            renamedAny = true;
          }
        }
        updateSettings({ lang: nextLang });
        if (renamedAny) emitEvent('park_renamed', { cityId: st.activeCityId });
        await saveGame({ flushCloud: false });
        renderHudAll();
        renderSideConsole();
        renderSettingsOverlay();
        renderLeaderboardOverlay();
        renderDaySummaryOverlay();
        renderWaybillOverlay();
        renderTutorialOverlay();
        renderDailyRewardsOverlay();
        renderLuckySpinOverlay();
        renderZeroMoneyOverlay();
        renderStateMapOverlay();
        renderMainMenuOverlay();
        break;
      }
      case 'menu-continue': {
        if (!getState().runtime.hasExistingSave) break;
        playSfx('click');
        setMainMenuOpen(false);
        syncGameplayApi();
        if (!getState().tutorialCompleted) {
          startGuidedTutorial();
        }
        break;
      }
      case 'menu-new-game': {
        const hadSave = Boolean(getState().runtime.hasExistingSave);
        if (hadSave && el.dataset.confirm !== '1') {
          el.dataset.confirm = '1';
          el.innerHTML = `${svgIcon('alert', 16)} <span>${L('Нажмите повторно для сброса и новой игры', 'Tap again to Reset & Start Fresh')}</span>`;
          playSfx('click');
          return;
        }
        playSfx('click');
        if (hadSave) {
          resetStateForNewGame({ preserveMeta: false });
          generateUsedCarOffers();
          await saveGame({ flushCloud: true });
        }
        setMainMenuOpen(false, { hasSave: false });
        syncGameplayApi();
        startGuidedTutorial();
        break;
      }
      case 'menu-open-news':
        playSfx('click');
        setMainMenuSubView('news');
        break;
      case 'menu-close-news':
        playSfx('click');
        setMainMenuSubView(null);
        break;
      case 'menu-open-settings':
        playSfx('click');
        setSettingsOpen(true);
        break;
      case 'return-main-menu': {
        playSfx('click');
        setSettingsOpen(false);
        setActiveModal(null);
        await saveGame({ flushCloud: false });
        const curSt = getState();
        const canContinue = Boolean(
          curSt.hasNamedStarterPark ||
          (curSt.lifetimeStats?.totalTripsCompleted || 0) > 0 ||
          (curSt.gameTime?.day || 1) > 1 ||
          (curSt.cars?.length || 0) > 1
        );
        setMainMenuOpen(true, { hasSave: canContinue });
        tryShowInterstitialAd({ trigger: 'return_main_menu' });
        break;
      }
      case 'toggle-low-gfx':
        updateSettings({ lowGraphics: !getState().settings.lowGraphics });
        renderSettingsOverlay();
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
        setSettingsOpen(false);
        renderSettingsOverlay();
        setActiveModal(null);
        startGuidedTutorial();
        showToast(L('Новая смена открыта', 'New game started'), 'good');
        break;
      }
      default:
        break;
    }

    if (consoleDirty || hudDirty) {
      scheduleSideConsoleRender();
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
        rateEl.textContent = `${getCurrencySymbol()}${effRate}/${L('км', 'km')}`;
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
    } else if (act === 'assign-driver') {
      assignDriverToCar(t.getAttribute('data-driver-id'), t.value || null);
      renderSideConsole();
    } else if (act === 'assign-car-driver') {
      if (t.value) assignDriverToCar(t.value, t.getAttribute('data-car-id'));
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

    if (e.ctrlKey && e.shiftKey && e.code === 'KeyE') {
      e.preventDefault();
      const on = toggleForceExclusiveCheat();
      showToast(on ? L('Читкод: 100% эксклюзив на колесе ВКЛ', 'DEV 100% Exclusive Drop ON') : L('Читкод: 100% эксклюзив на колесе ВЫКЛ', 'DEV 100% Exclusive Drop OFF'), on ? 'good' : 'warn');
      if (getState().runtime?.luckySpinOpen) renderLuckySpinOverlay();
      renderHudAll();
      consoleDirty = true;
      return;
    }

    if (e.key && e.key.length === 1 && /^[a-zA-Z]$/.test(e.key)) {
      cheatKeyBuf = (cheatKeyBuf + e.key.toLowerCase()).slice(-5);
      if (cheatKeyBuf.endsWith('money')) {
        cheatKeyBuf = '';
        const on = toggleInfiniteMoneyCheat();
        showToast(on ? L('Читкод: бесконечные деньги ВКЛ', 'DEV Infinite Money ON') : L('Читкод: бесконечные деньги ВЫКЛ', 'DEV Infinite Money OFF'), on ? 'good' : 'warn');
        renderHudAll();
        consoleDirty = true;
      } else if (cheatKeyBuf.endsWith('excl')) {
        cheatKeyBuf = '';
        const on = toggleForceExclusiveCheat();
        showToast(on ? L('Читкод: 100% эксклюзив на колесе ВКЛ', 'DEV 100% Exclusive Drop ON') : L('Читкод: 100% эксклюзив на колесе ВЫКЛ', 'DEV 100% Exclusive Drop OFF'), on ? 'good' : 'warn');
        if (getState().runtime?.luckySpinOpen) renderLuckySpinOverlay();
        renderHudAll();
        consoleDirty = true;
      }
    }
  });
}

export function syncDeviceBodyClasses() {
  if (typeof document === 'undefined' || !document.body) return;
  const dev = getDeviceProfile();
  document.body.classList.remove('device-mobile', 'device-tablet', 'device-desktop', 'device-tv');
  document.body.classList.add(`device-${dev.type}`);
  document.body.classList.toggle('touch-device', Boolean(dev.isTouch));
}

export function initUi() {
  installEmojiSvgObserver();
  syncDeviceBodyClasses();
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => {
      syncDeviceBodyClasses();
      scheduleHudOffsetSync();
    }, { passive: true });
  }
  setupUiEvents();

  subscribe('modal_changed', () => {
    if (getState().runtime.activeModal) {
      setMobileDockMenuOpen(false);
      getState().runtime.menuPopoverOpen = false;
      getState().runtime.ordersPopoverOpen = false;
      getState().runtime.sessionTasksOpen = false;
      clearCameraKeys();
    }
    hudDirty = true;
    consoleDirty = true;
    scheduleSideConsoleRender();
  });

  subscribe('empty_scene_click', () => {
    const rt = getState().runtime;
    if (rt.activeModal) setActiveModal(null);
    if (rt.menuPopoverOpen || rt.ordersPopoverOpen || rt.sessionTasksOpen) {
      rt.menuPopoverOpen = false;
      rt.ordersPopoverOpen = false;
      rt.sessionTasksOpen = false;
      hudDirty = true;
    }
  });
  subscribe('offline_offer_changed', renderOfflineEarningsOverlay);
  subscribe('session_tasks_changed', () => { hudDirty = true; });
  subscribe('city_vault_changed', () => { hudDirty = true; });

  subscribe('day_summary_changed', (rep) => {
    if (rep && (rep.pnl?.operatingProfit ?? 0) > 0) playSfx('big_register');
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
  subscribe('trips_changed', () => {
    markDirty();
    const gt = getState().runtime.guidedTutorial;
    if (gt?.active && gt.step === 0 && getState().activeTrips.length > 0) {
      advanceGuidedTutorial(1);
    }
  });
  subscribe('car_nitro', () => {
    lastNitroUsedAtMs = Date.now();
    getState().nitroUsedOnce = true;
    markDirty();
    const gt = getState().runtime.guidedTutorial;
    if (gt?.active && gt.step === 1) {
      advanceGuidedTutorial(2);
    }
  });
  subscribe('trip_completed', () => {
    const gt = getState().runtime.guidedTutorial;
    if (gt?.active && gt.step === 1) {
      advanceGuidedTutorial(2);
    }
  });
  subscribe('cars_changed', () => {
    markDirty();
    const gt = getState().runtime.guidedTutorial;
    if (gt?.active && gt.step === 2 && getState().cars.length >= 2) {
      advanceGuidedTutorial(3);
    }
  });
  subscribe('street_events_changed', () => { hudDirty = true; });
  subscribe('daily_reward_changed', () => {
    renderDailyRewardsOverlay();
    hudDirty = true;
  });
  subscribe('exclusive_drop_reveal', (drop) => {
    if (!drop?.ok) return;
    const rt = getState().runtime;
    if (!Array.isArray(rt.exclusiveRevealQueue)) rt.exclusiveRevealQueue = [];
    rt.exclusiveRevealQueue.push(drop);
    showNextExclusiveReveal();
  });
  subscribe('exclusive_collection_changed', () => {
    markDirty();
  });
  subscribe('day_summary_toast', (report) => {
    showMidnightToastBanner(report);
    hudDirty = true;
  });
  subscribe('driver_accident', (ev) => {
    markDirty();
    if (!getState().runtime?.activeMiniGame && ev) {
      const msg = ev.shouldFire
        ? L(`⚠️ ${ev.driverName} попал в ДТП (${ev.accidentsCount}) — водит плохо, увольте в разделе Штат!`, `⚠️ ${ev.driverName} crashed (${ev.accidentsCount}) — fire them in Staff!`)
        : L(`ДТП! ${ev.driverName} повредил ${ev.carName} → СТО`, `Crash! ${ev.driverName} damaged ${ev.carName} → Workshop`);
      showToast(msg, 'bad');
    }
  });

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
    renderStateMapOverlay();
    renderTopNotifications();
    renderHudAll();
  });

  subscribe('park_renamed', () => {
    consoleDirty = true;
    renderStateMapOverlay();
    renderHudAll();
  });

  subscribe('state_map_changed', () => {
    renderStateMapOverlay();
    renderTopNotifications();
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

  subscribe('settings_changed', () => {
    renderHudAll();
    if (getState().runtime.settingsOpen) renderSettingsOverlay();
  });

  subscribe('settings_modal_changed', () => {
    renderSettingsOverlay();
    renderTopNotifications();
    renderHudAll();
  });

  subscribe('leaderboard_modal_changed', () => {
    renderLeaderboardOverlay();
    renderTopNotifications();
    renderHudAll();
  });

  subscribe('auth_changed', () => {
    renderLeaderboardOverlay();
    consoleDirty = true;
  });

  subscribe('bg_city_alert_changed', () => {
    renderTopNotifications();
    renderHudAll();
    if (getState().runtime.stateMapOpen) renderStateMapOverlay();
  });

  subscribe('main_menu_changed', () => {
    renderMainMenuOverlay();
    renderSettingsOverlay();
    renderLeaderboardOverlay();
    renderTopNotifications();
    renderHudAll();
  });

  subscribe('state_hydrated', () => {
    renderMainMenuOverlay();
    renderSettingsOverlay();
    renderLeaderboardOverlay();
    renderHudAll();
  });

  subscribe('bank_changed', markDirty);
  subscribe('payments_changed', () => {
    hudDirty = true;
    consoleDirty = true;
    scheduleSideConsoleRender();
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

  window.addEventListener('resize', () => {
    syncHudBannerTopOffset();
    renderGuidedTutorial();
  });
  window.addEventListener('orientationchange', () => {
    scheduleHudOffsetSync();
    setTimeout(renderGuidedTutorial, 140);
  });
  window.visualViewport?.addEventListener('resize', scheduleHudOffsetSync);

  onLangChange(() => {
    renderHudAll();
    renderSideConsole();
    renderMainMenuOverlay();
    renderSettingsOverlay();
    renderLeaderboardOverlay();
    renderDaySummaryOverlay();
    renderWaybillOverlay();
    renderZeroMoneyOverlay();
    renderDailyRewardsOverlay();
    renderLuckySpinOverlay();
    renderTutorialOverlay();
    renderStateMapOverlay();
  });

  renderHudAll();
  renderSideConsole();
  renderMainMenuOverlay();
  renderSettingsOverlay();
  renderLeaderboardOverlay();
  renderDaySummaryOverlay();
  renderWaybillOverlay();
  renderOfflineEarningsOverlay();
  renderZeroMoneyOverlay();
  renderDailyRewardsOverlay();
  renderLuckySpinOverlay();
  renderStateMapOverlay();

  if (!getState().runtime.mainMenuOpen && !getState().tutorialCompleted) {
    startGuidedTutorial();
  }
}

function computeSmartOpportunities(state, anyLowResHint = null) {
  const canBuyCar = (CONFIG.CARS?.CATALOG || []).some((c) => canBuyNewCar(c.key).ok);
  const canUpgradeBuilding = Object.values(state.zones || {}).some((z) => z && z.level >= 1 && !z.isConstructing && canUpgradeZone(z.id).ok);
  const cityCfg = getCurrentCityConfig();
  const canBuyLot = getCityLotIds(cityCfg).some((slotId) => !isSlotOwned(slotId) && canBuyBuildSlot(slotId).ok) ||
    Object.keys(state.landSectors || {}).some((secId) => canBuyLandSector(secId).ok);
  const shiftKey = getCurrentShiftKey();
  const canHireShift = Object.keys(CONFIG.STAFF_ROLES || {}).some((roleId) => canUpgradeStaffShift(roleId, shiftKey).ok);
  const unassignedCars = (state.cars || []).some((c) => !c.isAutonomous && !getDriverAssignedToCar(c.id));
  const canHireDriver = unassignedCars && (state.driverCandidates?.list || []).some((cand) => canHireCandidate(cand.id).ok);
  const canHireStaff = canHireShift || canHireDriver;
  const canUnlockCity = (CONFIG.CITIES || []).some((c) => !state.parks?.[c.id] && canUnlockCityPark(c.id).ok);
  const needsRestock = anyLowResHint !== null
    ? anyLowResHint
    : Object.values(CONFIG.WAREHOUSE?.RESOURCES || {}).some((res) => {
        const cap = Math.max(1, getResourceCapacity(res.id));
        return getResourceStock(res.id) / cap < 0.25;
      });
  const idleCarWithOrders = (state.orders || []).length > 0 &&
    !isAutoDispatchActive() &&
    (state.cars || []).some((c) => c.status === 'idle' && !c.isBroken && !isCarNeedsOrInWorkshop(c));
  const drivingCarNeedsNitro = (state.cars || []).some((c) => c.status === 'on_trip') && (Date.now() - lastNitroUsedAtMs) > 45000;
  const parkReady = canBuyCar || canUpgradeBuilding || canBuyLot;
  const anyReady = parkReady || canHireStaff || canUnlockCity;
  return {
    canBuyCar,
    canUpgradeBuilding,
    canBuyLot,
    canHireStaff,
    canUnlockCity,
    needsRestock,
    idleCarWithOrders,
    drivingCarNeedsNitro,
    parkReady,
    anyReady
  };
}

function tickSmartHints(realDtSec) {
  const st = getState();
  if (
    st.runtime.isPaused ||
    st.runtime.mainMenuOpen ||
    st.runtime.guidedTutorial?.active ||
    st.runtime.activeModal ||
    st.runtime.stateMapOpen ||
    st.runtime.dailyRewardsOpen ||
    st.runtime.luckySpinOpen ||
    st.runtime.settingsOpen ||
    st.runtime.leaderboardOpen ||
    st.runtime.activeMiniGame ||
    toastActive
  ) {
    return;
  }

  const opp = computeSmartOpportunities(st);
  if (opp.idleCarWithOrders) idleWithOrdersSec += realDtSec;
  else idleWithOrdersSec = 0;

  smartHintAccSec += realDtSec;
  if (smartHintAccSec < 26) return;
  smartHintAccSec = 0;

  const now = Date.now();
  const canShow = (key, cdMs = 90000) => now - (smartHintLastShownMs[key] || 0) >= cdMs;
  const hasTouch = Boolean(getDeviceProfile?.().isTouch);
  const pickHint = () => {
    if (opp.idleCarWithOrders && idleWithOrdersSec >= 18 && canShow('idle_orders', 75000)) {
      return { key: 'idle_orders', msg: L('📡 Есть заказы в Эфире, а такси ждёт — отправьте машину!', '📡 Orders waiting in Radio while a cab sits idle — dispatch a ride!') };
    }
    if (opp.needsRestock && canShow('low_supply', 90000)) {
      return { key: 'low_supply', msg: L('⛽ Запасы на Складе заканчиваются — пополните ресурсы!', '⛽ Supply Depot running low — restock fuel & parts!') };
    }
    if (
      opp.drivingCarNeedsNitro &&
      !st.nitroUsedOnce &&
      (st.nitroHintCount || 0) < 2 &&
      canShow('nitro', 95000)
    ) {
      const mobileHint = hasTouch || (typeof window !== 'undefined' && window.innerWidth <= 900);
      return {
        key: 'nitro',
        position: 'bottom',
        onShow: () => { st.nitroHintCount = (st.nitroHintCount || 0) + 1; },
        msg: mobileHint
          ? L('⚡ Тапните по пустому месту — Нитро', '⚡ Tap empty ground for Nitro')
          : L('⚡ Кликните пустое место или Пробел — Нитро', '⚡ Click empty ground or Space for Nitro')
      };
    }
    if (opp.canUnlockCity && canShow('unlock_city', 110000)) {
      return { key: 'unlock_city', msg: L('🗺️ Можно открыть новый город на Карте сети!', '🗺️ Enough funds to unlock a new City on the World Map!') };
    }
    if (opp.canBuyCar && canShow('buy_car', 95000)) {
      return { key: 'buy_car', msg: L('🚕 Хватает денег на новое такси в разделе Парк!', '🚕 You can afford a new taxi in Park!') };
    }
    if (opp.canUpgradeBuilding && canShow('upgrade_zone', 95000)) {
      return { key: 'upgrade_zone', msg: L('🏗️ Доступно улучшение здания в разделе Парк!', '🏗️ Building upgrade available in Park!') };
    }
    if (opp.canBuyLot && canShow('buy_lot', 110000)) {
      return { key: 'buy_lot', msg: L('📐 Хватает на покупку нового участка в разделе Парк!', '📐 Ready to buy a new building lot in Park!') };
    }
    if (opp.canHireStaff && canShow('hire_staff', 100000)) {
      return { key: 'hire_staff', msg: L('👥 Можно нанять сотрудника или водителя в разделе Штат!', '👥 Hire staff or a driver in the Staff tab!') };
    }
    return null;
  };

  const hint = pickHint();
  if (hint) {
    smartHintLastShownMs[hint.key] = now;
    hint.onShow?.();
    showToast(hint.msg, 'good', { position: hint.position || 'top', durationMs: hint.position === 'bottom' ? 3200 : null });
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

  if (!isPaused) {
    tickSmartHints(realDtSec);
  }
}

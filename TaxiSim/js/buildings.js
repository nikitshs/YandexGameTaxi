// js/buildings.js
// Управление расширенной территорией (5 секторов земли, 12 слотов, 16 зданий),
// 2-сменным персоналом (День/Ночь, 5 уровней навыка 30->15с / 40->20с / 60->30с),
// отлучками работников (обед, перекур, туалет, пересменка) и придорожным бизнесом

import { CONFIG } from './config.js';
import {
  getState,
  clamp,
  adjustMoney,
  pushFloatingFeedback,
  setActiveMiniGame,
  getCurrentCityId,
  getCurrentCityConfig,
  getCityPriceScale,
  getCityFareScale,
  isBackgroundSim,
  getParkRt,
  emitEvent
} from './state.js';
import { L, formatNumber, getCurrencySymbol } from './i18n.js';
import { getTotalGameHoursElapsed } from './time.js';
import { hasResearch } from './tycoon.js';
import { tryConsumeWarehouseResource, getResourceStock, getResourceCapacity } from './warehouse.js';
import { getMarketResourceUnitCost } from './market.js';
import { playSfx } from './audio.js';
import { notifyHappyTime } from './sdk.js';

let buildSoundAcc = 0;

function roundCityCost(rawCost) {
  if (!rawCost) return 0;
  const scaled = rawCost * getCityPriceScale();
  if (scaled < 1000) return Math.round(scaled / 10) * 10;
  if (scaled < 5000) return Math.round(scaled / 50) * 50;
  return Math.round(scaled / 100) * 100;
}

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

// --- ТОЧЕЧНЫЕ УЧАСТКИ ЗАСТРОЙКИ ПО УЛИЦАМ И ТЕРРИТОРИИ ---

export function getCityLotIds(cityCfg = getCurrentCityConfig()) {
  if (Array.isArray(cityCfg?.lotIds) && cityCfg.lotIds.length > 0) {
    return cityCfg.lotIds;
  }
  return Object.keys(CONFIG.BUILD_SLOTS).filter(
    (id) => !CONFIG.BUILD_SLOTS[id].lotCost || CONFIG.BUILD_SLOTS[id].slotType !== 'street'
  );
}

export function isCityLotEnabled(slotId, cityCfg = getCurrentCityConfig()) {
  const cfg = CONFIG.BUILD_SLOTS[slotId];
  if (!cfg) return false;
  if (cfg.slotType === 'across_road' || cfg.slotType === 'inflatable') return true;
  return getCityLotIds(cityCfg).includes(slotId);
}

export function isSlotOwned(slotId) {
  const st = getState().buildSlots?.[slotId];
  if (!st) return false;
  const cfg = CONFIG.BUILD_SLOTS[slotId];
  if (cfg && (cfg.lotCost || 0) === 0) return true;
  return Boolean(st.owned || st.buildingId);
}

export function getBuildSlotPurchaseCost(slotId) {
  const cfg = CONFIG.BUILD_SLOTS[slotId];
  if (!cfg || !cfg.lotCost) return 0;
  return roundCityCost(cfg.lotCost);
}

export function canBuyBuildSlot(slotId) {
  const state = getState();
  const cfg = CONFIG.BUILD_SLOTS[slotId];
  if (!cfg) return { ok: false, reason: L('Участок не найден', 'Lot not found') };
  if (!isCityLotEnabled(slotId)) {
    return { ok: false, reason: L('Недоступен в этой локации', 'Unavailable in this city') };
  }
  if (isSlotOwned(slotId)) {
    return { ok: false, reason: L('Уже выкуплен', 'Already owned') };
  }
  const cost = getBuildSlotPurchaseCost(slotId);
  if (state.money < cost) {
    return { ok: false, cost, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cost)}`) };
  }
  return { ok: true, cost, reason: '' };
}

export function buyBuildSlot(slotId) {
  const check = canBuyBuildSlot(slotId);
  if (!check.ok) return check;
  const state = getState();
  const cfg = CONFIG.BUILD_SLOTS[slotId];
  adjustMoney(-check.cost, 'land_purchase', { slotId });
  state.buildSlots[slotId].owned = true;
  emitEvent('building_bought', { kind: 'slot', slotId });
  pushFloatingFeedback({
    text: `🏗️ ${L(cfg.ru, cfg.en)}!`,
    subtext: L('Участок готов к застройке', 'Lot unlocked for building'),
    color: '#4ade80'
  });
  emitEvent('zones_changed', { slotId });
  return { ok: true, slotId };
}

export function isLandSectorOwned(sectorId) {
  if (!sectorId) return true;
  const st = getState();
  if (st.landSectors?.[sectorId]) return true;
  const lotIds = getCityLotIds();
  return lotIds.some((sid) => CONFIG.BUILD_SLOTS[sid]?.sectorId === sectorId && st.buildSlots?.[sid]?.owned);
}

export function getSectorBounds(sectorCfg, cityCfg = getCurrentCityConfig()) {
  if (!sectorCfg) return { cx: 0, cz: 0, w: 10, d: 10 };
  const shift = cityCfg?.layout?.slotShift || {};
  let { cx, cz, w, d } = sectorCfg.bounds;
  if (sectorCfg.id === 'north_courtyard') cx += shift.ncX || 0;
  else if (sectorCfg.id === 'west_industrial') cz += shift.wiZ || 0;
  else if (sectorCfg.id === 'east_industrial') cz += shift.eiZ || 0;
  return { cx, cz, w, d };
}

export function getParkFenceLevel(state = getState()) {
  let zoneScore = 0;
  for (const z of Object.values(state.zones || {})) {
    zoneScore += Number(z.level) || 0;
  }
  const ownedLots = Object.entries(state.buildSlots || {}).filter(
    ([id, s]) => (CONFIG.BUILD_SLOTS[id]?.lotCost || 0) > 0 && s?.owned
  ).length;
  const totalScore = zoneScore + ownedLots;
  if (totalScore >= 24) return 5;
  if (totalScore >= 17) return 4;
  if (totalScore >= 11) return 3;
  if (totalScore >= 6) return 2;
  return 1;
}

export function getOwnedLandSectorsCount() {
  const st = getState();
  const cityCfg = getCurrentCityConfig();
  const starterSet = new Set(cityCfg?.starterOwnedLots || []);
  let extraBought = 0;
  for (const id of getCityLotIds(cityCfg)) {
    const cfg = CONFIG.BUILD_SLOTS[id];
    if ((cfg?.lotCost || 0) > 0 && st.buildSlots?.[id]?.owned && !starterSet.has(id)) {
      extraBought += 1;
    }
  }
  return Math.max(extraBought, Object.values(st.landSectors || {}).filter(Boolean).length);
}

export function canBuyLandSector(sectorId) {
  const state = getState();
  const cfg = CONFIG.LAND_SECTORS[sectorId];
  if (!cfg) return { ok: false, reason: L('Участок не найден', 'Land sector not found') };
  if (state.landSectors?.[sectorId]) {
    return { ok: false, reason: L('Участок уже выкуплен', 'Already owned') };
  }
  const cost = roundCityCost(cfg.cost);
  if (state.money < cost) {
    return { ok: false, cost, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cost)}`) };
  }
  return { ok: true, cost, reason: '' };
}

export function buyLandSector(sectorId) {
  const check = canBuyLandSector(sectorId);
  if (!check.ok) return check;
  const state = getState();
  const cfg = CONFIG.LAND_SECTORS[sectorId];

  adjustMoney(-check.cost, 'land_purchase', { sectorId });
  state.landSectors[sectorId] = true;
  for (const sid of cfg.slotIds || []) {
    if (state.buildSlots?.[sid]) state.buildSlots[sid].owned = true;
  }
  emitEvent('building_bought', { kind: 'sector', sectorId });
  pushFloatingFeedback({
    text: `${L('Выкуплена земля:', 'Land purchased:')} ${L(cfg.ru, cfg.en)}!`,
    subtext: L(`Открыто участков: ${cfg.slotIds.length}`, `Unlocked ${cfg.slotIds.length} build lots`),
    color: '#4ade80'
  });
  emitEvent('zones_changed', { sectorId });
  return { ok: true, sectorId };
}

export function getSlotConfig(slotId, cityCfg = getCurrentCityConfig()) {
  const base = CONFIG.BUILD_SLOTS[slotId];
  if (!base) return null;
  const lay = cityCfg?.layout;
  if (slotId === 'slot_across_fuel') {
    return {
      ...base,
      x: lay?.acrossFuelX ?? base.x
    };
  }
  if (slotId === 'slot_infl_across') {
    const afX = lay?.acrossFuelX ?? 18.0;
    return {
      ...base,
      x: afX > 0 ? afX - 10.6 : afX + 10.6
    };
  }
  const shift = lay?.slotShift || {};
  if (base.sectorId === 'north_courtyard' && shift.ncX) {
    return { ...base, x: base.x + shift.ncX };
  }
  if (base.sectorId === 'west_industrial' && shift.wiZ) {
    return { ...base, z: base.z + shift.wiZ };
  }
  if (base.sectorId === 'east_industrial' && shift.eiZ) {
    return { ...base, z: base.z + shift.eiZ };
  }
  return base;
}

export function getSlotState(slotId) {
  return getState().buildSlots?.[slotId] || null;
}

function isPlacementCompatible(slotType, zonePlacement) {
  if (slotType === 'across_road' || zonePlacement === 'across_road') {
    return slotType === zonePlacement;
  }
  if (slotType === 'inflatable' || zonePlacement === 'inflatable') {
    return slotType === zonePlacement;
  }
  if (slotType === 'street') {
    return zonePlacement === 'street' || zonePlacement === 'roadside' || zonePlacement === 'courtyard';
  }
  if (slotType === 'roadside') {
    return zonePlacement === 'roadside' || zonePlacement === 'street';
  }
  return zonePlacement === slotType;
}

export function getAvailableBuildingsForSlot(slotId, { includeLockedTiers = false } = {}) {
  const slotCfg = getSlotConfig(slotId);
  if (!slotCfg) return [];
  const state = getState();
  const cityCfg = getCurrentCityConfig();
  const cityId = cityCfg.id;
  const cityTier = cityCfg.tier || 1;
  return Object.values(CONFIG.ZONES).filter((zCfg) => {
    if (!isPlacementCompatible(slotCfg.slotType, zCfg.placement)) return false;
    if (zCfg.cityOnly && zCfg.cityOnly !== cityId) return false;
    if (!includeLockedTiers && (zCfg.minCityTier || 1) > cityTier) return false;
    const zState = state.zones[zCfg.id];
    return zState && zState.level === 0 && !zState.isConstructing && !zState.slotId;
  });
}

export function canBuildInSlot(slotId, zoneId, { useFreeToken = false } = {}) {
  const state = getState();
  const cityCfg = getCurrentCityConfig();
  const slotCfg = getSlotConfig(slotId, cityCfg);
  const slotSt = getSlotState(slotId);
  const zCfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);

  if (!slotCfg || !slotSt || !isCityLotEnabled(slotId, cityCfg)) {
    return { ok: false, reason: L('Участок не найден', 'Lot not found') };
  }
  if (!isSlotOwned(slotId)) {
    return { ok: false, reason: L('Сначала купите участок', 'Buy this lot first') };
  }
  if (slotSt.buildingId) {
    return { ok: false, reason: L('Участок уже застроен', 'Lot already built') };
  }
  if (!zCfg || !z || !isPlacementCompatible(slotCfg.slotType, zCfg.placement)) {
    return { ok: false, reason: L('Неподходящий тип участка', 'Incompatible lot type') };
  }
  if (zCfg.cityOnly && zCfg.cityOnly !== cityCfg.id) {
    return { ok: false, reason: L('Относится к другому городу', 'Belongs to another city') };
  }
  const reqTier = zCfg.minCityTier || 1;
  if ((cityCfg.tier || 1) < reqTier) {
    return { ok: false, reason: L(`Откроется на ${reqTier}+ тире города`, `Unlocks at City Tier ${reqTier}+`) };
  }
  if (z.level > 0 || z.isConstructing) {
    return { ok: false, reason: L('Уже построено', 'Already built') };
  }
  const hasFree = useFreeToken && (state.freeUpgradeTokens || 0) > 0;
  const cost = hasFree ? 0 : roundCityCost(zCfg.costs[0] || 0);
  if (!hasFree && state.money < cost) {
    return { ok: false, cost, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cost)}`) };
  }
  return { ok: true, cost, usedFreeToken: hasFree, reason: '' };
}

export function computeBuildDurationSec(zoneId, targetLevel = 1, costOverride = null) {
  const cfg = getZoneConfig(zoneId);
  const lvlIdx = Math.max(0, Math.min((cfg?.costs?.length || 1) - 1, targetLevel - 1));
  if (Array.isArray(cfg?.buildSec) && Number.isFinite(cfg.buildSec[lvlIdx])) {
    return Math.max(20, Math.round(cfg.buildSec[lvlIdx]));
  }
  const cost = costOverride ?? roundCityCost(cfg?.costs?.[lvlIdx] || 1500);
  const costSec = 24 + Math.pow(Math.max(200, cost) / 200, 0.55) * 8.5;
  const levelMult = 1 + Math.max(0, targetLevel - 1) * 0.4;
  const typeMult = zoneId?.startsWith('inflatable_') ? 0.65 : 1.0;
  return Math.min(300, Math.max(30, Math.round(costSec * levelMult * typeMult)));
}

function formatBuildTimeShort(sec) {
  const total = Math.max(1, Math.ceil(Number(sec) || 0));
  if (total < 60) return `${total} ${L('сек', 's')}`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return s > 0 ? `${m}${L('м', 'm')} ${s}${L('с', 's')}` : `${m}${L('м', 'm')}`;
}

export function getRequiredAdsForBuildDuration(totalSec) {
  const sec = Math.max(0, Number(totalSec) || 0);
  return sec <= 180 ? 1 : 2;
}

export function getZoneAdSkipInfo(zoneId) {
  const z = getZoneState(zoneId);
  if (!z || !z.isConstructing) {
    return { isConstructing: false, required: 1, watched: 0, remainingAds: 0 };
  }
  const required = Math.max(
    1,
    z.buildAdsRequired || getRequiredAdsForBuildDuration(z.buildTotalSec || z.buildRemainingSec || 60)
  );
  const watched = clamp(z.buildAdsWatched || 0, 0, required);
  return {
    isConstructing: true,
    required,
    watched,
    remainingAds: Math.max(0, required - watched)
  };
}

export function startBuildInSlot(slotId, zoneId, { useFreeToken = false } = {}) {
  const check = canBuildInSlot(slotId, zoneId, { useFreeToken });
  if (!check.ok) return check;

  const state = getState();
  const slotSt = getSlotState(slotId);
  const zCfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  const durationSec = check.usedFreeToken ? 3 : computeBuildDurationSec(zoneId, 1, check.cost);

  if (check.usedFreeToken) {
    state.freeUpgradeTokens = Math.max(0, (state.freeUpgradeTokens || 0) - 1);
  } else {
    adjustMoney(-check.cost, 'construction', { zoneId, slotId, targetLevel: 1 });
  }
  slotSt.buildingId = zoneId;
  z.slotId = slotId;
  z.targetLevel = 1;
  z.isConstructing = true;
  z.buildRemainingSec = durationSec;
  z.buildTotalSec = durationSec;
  z.buildEndsAtMs = Date.now() + durationSec * 1000;
  z.buildAdsRequired = getRequiredAdsForBuildDuration(durationSec);
  z.buildAdsWatched = 0;
  z.investedCost = (z.investedCost || 0) + check.cost;

  emitEvent('building_bought', { kind: 'zone', zoneId, slotId });
  pushFloatingFeedback({
    text: `${L('Стройка:', 'Building:')} ${L(zCfg.ru, zCfg.en)}`,
    subtext: formatBuildTimeShort(durationSec),
    color: '#fbbf24'
  });
  emitEvent('zones_changed', { zoneId, slotId });
  return { ok: true, cost: check.cost };
}

// --- ЗДАНИЯ ---

function completeZoneConstruction(z, state = getState()) {
  const cfg = getZoneConfig(z.id);
  z.level = z.targetLevel;
  z.isConstructing = false;
  z.buildRemainingSec = 0;
  z.buildEndsAtMs = 0;
  z.buildAdsRequired = 1;
  z.buildAdsWatched = 0;

  if (z.id === 'workshop' && z.level >= 2) {
    for (const car of state.cars) {
      car.defectRevealed = true;
    }
  }

  if (!isBackgroundSim()) {
    emitEvent('building_bought', { kind: 'complete', zoneId: z.id, level: z.level });
    if (cfg) {
      pushFloatingFeedback({
        text: `${L(cfg.ru, cfg.en)} — ${L('Ур.', 'Lvl')} ${z.level}!`,
        subtext: L('Строительство завершено', 'Construction complete'),
        color: '#4ade80'
      });
    }
    notifyHappyTime();
    emitEvent('zone_upgraded_bounce', { zoneId: z.id, level: z.level });
  }
  emitEvent('zone_completed', { zoneId: z.id, level: z.level });
  emitEvent('zones_changed', { zoneId: z.id });
}

export function getZoneConfig(zoneId) {
  return CONFIG.ZONES[zoneId] || null;
}

export function getZoneState(zoneId) {
  return getState().zones[zoneId] || null;
}

export function getZoneLevel(zoneId) {
  const z = getZoneState(zoneId);
  return z ? z.level || 0 : 0;
}

export function getBuiltBuildingsCount() {
  return Object.values(getState().zones).filter((z) => (z.level || 0) >= 1).length;
}

export function getParkingCapacity() {
  const lvl = Math.max(1, getZoneLevel('parking_canopy'));
  return CONFIG.ZONES.parking_canopy.baysByLevel[lvl] || 3;
}

export function getHelipadCapacity() {
  const lvl = getZoneLevel('heli_vip_pad');
  if (lvl < 1) return 0;
  return CONFIG.ZONES.heli_vip_pad?.baysByLevel?.[lvl] || lvl;
}

export function getServiceBayCapacity(zoneId) {
  const cfg = getZoneConfig(zoneId);
  const lvl = getZoneLevel(zoneId);
  if (!cfg || !cfg.baysByLevel) return 1;
  return cfg.baysByLevel[lvl] || 1;
}

// Экономия расходников на постах от уровня здания и технологии «Экономичные форсунки»
export function getZoneConsumableMultiplier(zoneId) {
  const cfg = getZoneConfig(zoneId);
  const lvl = Math.max(1, getZoneLevel(zoneId));
  const zoneMult = cfg?.consumableMult?.[lvl] ?? 1.0;
  const techMult = hasResearch('fast_nozzles') ? 0.85 : 1.0;
  return zoneMult * techMult;
}

export function getInflatableBonuses() {
  const zFuel = getZoneState('inflatable_fuel');
  const zShop = getZoneState('inflatable_shop');
  const zCafe = getZoneState('inflatable_cafe');
  const fLvl = zFuel && !zFuel.isConstructing ? (zFuel.level || 0) : 0;
  const sLvl = zShop && !zShop.isConstructing ? (zShop.level || 0) : 0;
  const cLvl = zCafe && !zCafe.isConstructing ? (zCafe.level || 0) : 0;
  return {
    fuelTrafficBonus: CONFIG.ZONES.inflatable_fuel?.trafficBonus?.[fLvl] || 0,
    shopTrafficBonus: CONFIG.ZONES.inflatable_shop?.trafficBonus?.[sLvl] || 0,
    cafeBonus: CONFIG.ZONES.inflatable_cafe?.cafeBonus?.[cLvl] || 0,
    demandBonus: CONFIG.ZONES.inflatable_cafe?.demandBonus?.[cLvl] || 0
  };
}

// Профильные бонусы новых зданий
export function getCafeBonuses() {
  const lvl = getZoneLevel('driver_cafe');
  const inflCafe = getInflatableBonuses().cafeBonus || 0;
  if (lvl <= 0) {
    return {
      hasCafe: false,
      level: 0,
      stocked: false,
      restSpeedMultiplier: 1.0,
      salaryDiscountRatio: 0.0,
      lunchMultiplier: 1.0
    };
  }
  const stocked = getResourceStock('provisions') >= 1;
  const cfg = CONFIG.ZONES.driver_cafe;
  return {
    hasCafe: true,
    stocked,
    level: lvl,
    restSpeedMultiplier: (stocked ? (cfg.restSpeed[lvl] || 1.85) : 1.15) * (1 + inflCafe),
    salaryDiscountRatio: stocked ? (cfg.salaryDisc[lvl] || 0.08) : 0.02,
    lunchMultiplier: stocked ? (cfg.lunchReduction[lvl] || 0.78) : 1.0
  };
}

export function getShowroomDiscount() {
  const lvl = getZoneLevel('car_showroom');
  return CONFIG.ZONES.car_showroom.discountByLevel[lvl] || 0;
}

export function getAcademyBonuses() {
  const lvl = getZoneLevel('training_academy');
  const cfg = CONFIG.ZONES.training_academy;
  return {
    level: lvl,
    fineReduction: cfg.fineReduction[lvl] || 0,
    trainCost: roundCityCost(cfg.trainCost[lvl] || 6500)
  };
}

export function getParkHqBonuses() {
  const lvl = getZoneLevel('park_hq');
  const cfg = CONFIG.ZONES.park_hq;
  return {
    level: lvl,
    penaltyReduction: cfg.penaltyReduction[lvl] || 0,
    extraGraceDays: cfg.extraGraceDays[lvl] || 0,
    upkeepDiscount: cfg.upkeepDiscount[lvl] || 0
  };
}

export function getMedStationBonuses() {
  const lvl = getZoneLevel('med_station');
  const cfg = CONFIG.ZONES.med_station;
  return {
    level: lvl,
    staminaBonus: cfg.staminaBonus[lvl] || 0,
    ratingBonus: cfg.ratingBonus[lvl] || 0
  };
}

export function getTowingDepotBonuses() {
  const lvl = getZoneLevel('towing_depot');
  const cfg = CONFIG.ZONES.towing_depot;
  return {
    level: lvl,
    deliverySpeedMult: cfg.deliverySpeedMult[lvl] || 1.0,
    breakdownPenaltyMult: cfg.breakdownPenaltyMult[lvl] || 1.0
  };
}

export function getCityUniqueBonuses() {
  const tractorLvl = getZoneLevel('tractor_garage');
  const campLvl = getZoneLevel('eco_glamping');
  const bazaarLvl = getZoneLevel('farmers_bazaar');
  const cargoLvl = getZoneLevel('cargo_hub');
  const kioskLvl = getZoneLevel('station_kiosk');
  const pierLvl = getZoneLevel('resort_pier');
  const loungeLvl = getZoneLevel('business_lounge');
  const heliLvl = getZoneLevel('heli_vip_pad');
  const aeroLvl = getZoneLevel('aero_express');
  const btqLvl = getZoneLevel('street_boutique');
  const evHubLvl = getZoneLevel('ev_supercharger');
  const spaLvl = getZoneLevel('vip_auto_spa');
  const mediaLvl = getZoneLevel('city_billboard_hub');

  const combinedDirt =
    (CONFIG.ZONES.business_lounge?.dirtMult?.[loungeLvl] ?? 1.0) *
    (CONFIG.ZONES.vip_auto_spa?.dirtMult?.[spaLvl] ?? 1.0);

  return {
    suspWearMult: CONFIG.ZONES.tractor_garage?.suspWearMult?.[tractorLvl] ?? 1.0,
    staminaBonus:
      (CONFIG.ZONES.farmers_bazaar?.staminaBonus?.[bazaarLvl] ?? 0) +
      (CONFIG.ZONES.eco_glamping?.staminaBonus?.[campLvl] ?? 0),
    demandBonus:
      (CONFIG.ZONES.station_kiosk?.demandBonus?.[kioskLvl] ?? 0) +
      (CONFIG.ZONES.resort_pier?.demandBonus?.[pierLvl] ?? 0) +
      (CONFIG.ZONES.street_boutique?.demandBonus?.[btqLvl] ?? 0) +
      (CONFIG.ZONES.city_billboard_hub?.demandBonus?.[mediaLvl] ?? 0),
    ttlBonusSec: CONFIG.ZONES.station_kiosk?.ttlBonusSec?.[kioskLvl] ?? 0,
    fareBonusHighClass:
      (CONFIG.ZONES.business_lounge?.fareBonusHighClass?.[loungeLvl] ?? 0) +
      (CONFIG.ZONES.aero_express?.fareBonusHighClass?.[aeroLvl] ?? 0),
    dirtMult: combinedDirt,
    vipBonus:
      (CONFIG.ZONES.heli_vip_pad?.vipBonus?.[heliLvl] ?? 0) +
      (CONFIG.ZONES.aero_express?.vipBonus?.[aeroLvl] ?? 0) +
      (CONFIG.ZONES.city_billboard_hub?.vipBonus?.[mediaLvl] ?? 0),
    hourlyPassiveIncome:
      (CONFIG.ZONES.tractor_garage?.hourlyPassiveIncome?.[tractorLvl] ?? 0) +
      (CONFIG.ZONES.eco_glamping?.hourlyPassiveIncome?.[campLvl] ?? 0) +
      (CONFIG.ZONES.cargo_hub?.hourlyPassiveIncome?.[cargoLvl] ?? 0) +
      (CONFIG.ZONES.resort_pier?.hourlyPassiveIncome?.[pierLvl] ?? 0) +
      (CONFIG.ZONES.heli_vip_pad?.hourlyPassiveIncome?.[heliLvl] ?? 0) +
      (CONFIG.ZONES.aero_express?.hourlyPassiveIncome?.[aeroLvl] ?? 0) +
      (CONFIG.ZONES.street_boutique?.hourlyPassiveIncome?.[btqLvl] ?? 0) +
      (CONFIG.ZONES.ev_supercharger?.hourlyPassiveIncome?.[evHubLvl] ?? 0) +
      (CONFIG.ZONES.vip_auto_spa?.hourlyPassiveIncome?.[spaLvl] ?? 0)
  };
}

export function canDemolishZone(zoneId) {
  const state = getState();
  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  if (!cfg || !z) return { ok: false, refund: 0, reason: L('Здание не найдено', 'Building not found') };

  const refundRatio = CONFIG.ECONOMY.DEMOLISH_REFUND_RATIO ?? 0.5;

  if (cfg.placement === 'core') {
    if (!z.isConstructing && (z.level || 1) <= 1) {
      return {
        ok: false,
        refund: 0,
        isCoreDowngrade: true,
        reason: L('Базовый 1-й уровень поста снести нельзя', 'Base Level 1 core station cannot be removed')
      };
    }
    if (!z.isConstructing && zoneId === 'parking_canopy') {
      const prevCap = cfg.baysByLevel[z.level - 1] || 3;
      const groundCount = state.cars.filter((c) => c.class !== 'heli').length;
      if (groundCount > prevCap) {
        return {
          ok: false,
          refund: 0,
          isCoreDowngrade: true,
          reason: L(`Сначала продайте лишние авто (останется ${prevCap} мест)`, `Sell extra cars first (${prevCap} bays at Lvl ${z.level - 1})`)
        };
      }
    }
    const lastStepCost = roundCityCost(cfg.costs[z.isConstructing ? z.level : z.level - 1] || 0);
    const refund = Math.max(0, Math.round(lastStepCost * refundRatio));
    return { ok: true, refund, isCoreDowngrade: true, isFullDemolish: false, reason: '' };
  }

  if (zoneId === 'heli_vip_pad' && state.cars.some((c) => c.class === 'heli')) {
    return {
      ok: false,
      refund: 0,
      isCoreDowngrade: false,
      isFullDemolish: false,
      reason: L('Сначала продайте вертолёты парка!', 'Sell fleet helicopters before demolishing helipad!')
    };
  }

  if ((z.level || 0) <= 0 && !z.isConstructing) {
    return { ok: false, refund: 0, isCoreDowngrade: false, isFullDemolish: false, reason: L('Здание ещё не построено', 'Building not built') };
  }

  let estInvested = z.investedCost || 0;
  if (estInvested <= 0) {
    const upto = z.isConstructing ? z.targetLevel : z.level;
    for (let i = 0; i < upto; i += 1) {
      estInvested += roundCityCost(cfg.costs[i] || 0);
    }
  }
  const refund = Math.max(0, Math.round(estInvested * refundRatio));
  return { ok: true, refund, isCoreDowngrade: false, isFullDemolish: true, reason: '' };
}

export function demolishZone(zoneId) {
  const check = canDemolishZone(zoneId);
  if (!check.ok) return check;

  const state = getState();
  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);

  if (cfg.placement === 'core') {
    const stepCost = roundCityCost(cfg.costs[z.isConstructing ? z.level : z.level - 1] || 0);
    if (z.isConstructing) {
      z.isConstructing = false;
      z.buildRemainingSec = 0;
      z.buildTotalSec = 0;
      z.buildAdsRequired = 1;
      z.buildAdsWatched = 0;
      z.targetLevel = z.level;
    } else {
      z.level = Math.max(1, z.level - 1);
      z.targetLevel = z.level;
    }
    z.investedCost = Math.max(0, (z.investedCost || 0) - stepCost);
    if (check.refund > 0) {
      adjustMoney(check.refund, 'bonus', { reason: 'demolish_refund', zoneId });
    }
    playSfx('warning');
    pushFloatingFeedback({
      text: `${L('Демонтаж уровня:', 'Downgraded:')} ${L(cfg.ru, cfg.en)}`,
      subtext: check.refund > 0 ? `+${getCurrencySymbol()}${formatNumber(check.refund)} (${L('возврат 50%', '50% refund')})` : '',
      color: '#fbbf24'
    });
    emitEvent('zones_changed', { zoneId, demolished: true });
    return { ok: true, refund: check.refund, completelyRemoved: false, fullDemolish: false };
  }

  // Возвращаем машины из сносимого Шиномонтажа на парковку
  for (const car of state.cars) {
    if (car.serviceTask?.zoneId === zoneId) {
      if (car.serviceTask.type === 'tire_change' && car.serviceTask.tiresPreReserved) {
        const cap = getResourceCapacity('tires');
        state.warehouse.stock.tires = Math.min(cap, Math.round((getResourceStock('tires') + 1) * 100) / 100);
        emitEvent('warehouse_changed', state.warehouse);
      }
      car.status = 'idle';
      car.serviceTask = null;
      if (state.runtime.activeMiniGame?.carId === car.id) {
        setActiveMiniGame(null);
      }
    }
  }
  if (state.runtime.activeMiniGame?.kind === 'station_repair' && state.runtime.activeMiniGame?.zoneId === zoneId) {
    setActiveMiniGame(null);
  }

  const prevSlotId = z.slotId;
  if (prevSlotId && state.buildSlots?.[prevSlotId]) {
    state.buildSlots[prevSlotId].buildingId = null;
  }
  z.slotId = null;
  z.level = 0;
  z.targetLevel = 0;
  z.isConstructing = false;
  z.buildRemainingSec = 0;
  z.buildTotalSec = 0;
  z.buildAdsRequired = 1;
  z.buildAdsWatched = 0;
  z.investedCost = 0;
  z.isBroken = false;
  z.usesSinceBreakdown = 0;

  if (check.refund > 0) {
    adjustMoney(check.refund, 'bonus', { reason: 'demolish_refund', zoneId });
  }

  playSfx('warning');
  pushFloatingFeedback({
    text: `${L('Здание снесено:', 'Building demolished:')} ${L(cfg.ru, cfg.en)}`,
    subtext: check.refund > 0 ? `+${getCurrencySymbol()}${formatNumber(check.refund)} (${L('возврат 50%', '50% refund')})` : '',
    color: '#fbbf24'
  });
  emitEvent('zones_changed', { zoneId, slotId: prevSlotId, demolished: true });
  emitEvent('staff_changed', { zoneId, demolished: true });
  return { ok: true, refund: check.refund, completelyRemoved: true, fullDemolish: true };
}

export function isStationBroken(zoneId) {
  return Boolean(getState().zones?.[zoneId]?.isBroken);
}

export function recordStationUseAndMaybeBreak(zoneId) {
  const state = getState();
  const z = state.zones?.[zoneId];
  if (!z || z.isBroken || z.isConstructing) return false;
  if (!['fuel_station', 'car_wash', 'workshop', 'tire_center'].includes(zoneId)) return false;

  const stats = state.lifetimeStats || {};
  const totalServices = (stats.refuelsDone || 0) + (stats.washesDone || 0) + (stats.repairsDone || 0);
  if (totalServices < CONFIG.STATION_BREAKDOWN.MIN_TOTAL_SERVICES) return false;

  z.usesSinceBreakdown = (z.usesSinceBreakdown || 0) + 1;
  const br = CONFIG.STATION_BREAKDOWN;
  if (z.usesSinceBreakdown < br.MIN_USES_BEFORE_BREAK) return false;

  const chance =
    z.usesSinceBreakdown >= br.MAX_USES_GUARANTEED
      ? 1.0
      : br.BASE_CHANCE_AT_MIN + (z.usesSinceBreakdown - br.MIN_USES_BEFORE_BREAK) * br.STEP_CHANCE;

  if (Math.random() < chance) {
    z.isBroken = true;
    const cfg = getZoneConfig(zoneId);
    playSfx('breakdown');
    pushFloatingFeedback({
      text: `${L('Поломка поста:', 'Station breakdown:')} ${cfg ? L(cfg.ru, cfg.en) : zoneId}!`,
      subtext: L('Почините станцию в мини-игре', 'Repair station via mini-game'),
      color: '#ef4444',
      critical: true
    });
    emitEvent('station_broken', { zoneId });
    emitEvent('zones_changed', { zoneId });
    return true;
  }
  return false;
}

export function openStationRepairMiniGame(zoneId) {
  const state = getState();
  const z = state.zones?.[zoneId];
  if (!z || !z.isBroken) return false;
  const cfg = getZoneConfig(zoneId);
  setActiveMiniGame({
    kind: 'station_repair',
    zoneId,
    zoneTitle: cfg ? L(cfg.ru, cfg.en) : zoneId
  });
  playSfx('click');
  return true;
}

export function completeStationRepair(zoneId) {
  const state = getState();
  const z = state.zones?.[zoneId];
  if (!z) return false;
  z.isBroken = false;
  z.usesSinceBreakdown = 0;
  if (state.runtime.activeMiniGame?.kind === 'station_repair' && state.runtime.activeMiniGame?.zoneId === zoneId) {
    setActiveMiniGame(null);
  }
  const cfg = getZoneConfig(zoneId);
  playSfx('service_done');
  pushFloatingFeedback({
    text: `${cfg ? L(cfg.ru, cfg.en) : zoneId} ${L('снова работает!', 'repaired!')}`,
    color: '#4ade80'
  });
  emitEvent('station_repaired', { zoneId });
  emitEvent('zones_changed', { zoneId });
  return true;
}

export function hasWorkshopDiagnostic() {
  return getZoneLevel('workshop') >= 2;
}

export function getNextZoneUpgradeCost(zoneId) {
  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  if (!cfg || !z || z.level >= cfg.maxLevel) return 0;
  return roundCityCost(cfg.costs[z.level] || 0);
}

export function getNextZoneBuildDuration(zoneId) {
  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  if (!cfg || !z) return 45;
  return computeBuildDurationSec(zoneId, (z.level || 0) + 1, getNextZoneUpgradeCost(zoneId));
}

export function canUpgradeZone(zoneId, { useFreeToken = false } = {}) {
  const state = getState();
  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  if (!cfg || !z) return { ok: false, reason: L('Здание не найдено', 'Zone not found') };
  if (z.isConstructing) return { ok: false, reason: L('Идёт строительство', 'Construction in progress') };
  if (z.level >= cfg.maxLevel) return { ok: false, reason: L('Достигнут макс. уровень', 'Max level reached') };
  if (z.level === 0 && cfg.placement !== 'core') {
    return { ok: false, reason: L('Выберите свободный участок на карте', 'Choose an open land slot on the map') };
  }

  const hasFree = useFreeToken && (state.freeUpgradeTokens || 0) > 0;
  const cost = hasFree ? 0 : getNextZoneUpgradeCost(zoneId);
  if (!hasFree && state.money < cost) {
    return { ok: false, cost, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cost)}`) };
  }
  return { ok: true, cost, usedFreeToken: hasFree, nextLevel: z.level + 1, reason: '' };
}

export function startZoneUpgrade(zoneId, { useFreeToken = false } = {}) {
  const check = canUpgradeZone(zoneId, { useFreeToken });
  if (!check.ok) return check;

  const state = getState();
  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  const durationSec = check.usedFreeToken ? 3 : getNextZoneBuildDuration(zoneId);

  if (check.usedFreeToken) {
    state.freeUpgradeTokens = Math.max(0, (state.freeUpgradeTokens || 0) - 1);
  } else {
    adjustMoney(-check.cost, 'construction', { zoneId, targetLevel: check.nextLevel });
  }
  z.targetLevel = check.nextLevel;
  z.isConstructing = true;
  z.buildRemainingSec = durationSec;
  z.buildTotalSec = durationSec;
  z.buildEndsAtMs = Date.now() + durationSec * 1000;
  z.buildAdsRequired = getRequiredAdsForBuildDuration(durationSec);
  z.buildAdsWatched = 0;
  z.investedCost = (z.investedCost || 0) + check.cost;

  emitEvent('upgrade_bought', { kind: 'zone', zoneId, level: check.nextLevel });
  pushFloatingFeedback({
    text: `${L(cfg.ru, cfg.en)} → ${L('Ур.', 'Lvl')} ${check.nextLevel}`,
    subtext: formatBuildTimeShort(durationSec),
    color: '#fbbf24'
  });
  emitEvent('zones_changed', { zoneId });
  return { ok: true, cost: check.cost };
}

export function hasAnyActiveConstruction() {
  return Object.values(getState().zones).some((z) => z.isConstructing && z.buildRemainingSec > 0);
}

export function applyAdSpeedupToConstructions(zoneId = null) {
  const state = getState();
  const targets = zoneId
    ? [state.zones[zoneId]].filter((z) => z && z.isConstructing)
    : Object.values(state.zones).filter((z) => z.isConstructing);

  let completedCount = 0;
  let advancedCount = 0;
  let lastProgress = null;

  for (const z of targets) {
    const req = Math.max(1, z.buildAdsRequired || getRequiredAdsForBuildDuration(z.buildTotalSec || z.buildRemainingSec || 60));
    z.buildAdsRequired = req;
    z.buildAdsWatched = Math.min(req, (z.buildAdsWatched || 0) + 1);
    if (z.buildAdsWatched >= req) {
      completeZoneConstruction(z, state);
      completedCount += 1;
      lastProgress = { zoneId: z.id, watched: req, required: req, completed: true };
    } else {
      advancedCount += 1;
      lastProgress = { zoneId: z.id, watched: z.buildAdsWatched, required: req, completed: false };
    }
  }

  if (completedCount > 0) {
    pushFloatingFeedback({
      text: L('Стройка завершена мгновенно!', 'Construction finished instantly!'),
      color: '#4ade80'
    });
  } else if (advancedCount > 0 && lastProgress) {
    const rem = lastProgress.required - lastProgress.watched;
    playSfx('click');
    pushFloatingFeedback({
      text: `${L('Реклама засчитана', 'Ad counted')} (${lastProgress.watched}/${lastProgress.required})`,
      subtext: L(`Осталось просмотров: ${rem}`, `Remaining ads: ${rem}`),
      color: '#ffb800'
    });
    emitEvent('zones_changed', { zoneId: lastProgress.zoneId, adProgress: lastProgress });
  }
  return { completedCount, advancedCount, zoneProgress: lastProgress };
}

// --- 2-СМЕННЫЙ ПЕРСОНАЛ (ДЕНЬ 08:00-20:00 / НОЧЬ 20:00-08:00), 5 УРОВНЕЙ И СОБЫТИЯ ОТЛУЧЕК ---

export function getCurrentShiftKey(minuteOfDay = getState().gameTime.minuteOfDay) {
  const hour = Math.floor(minuteOfDay / 60) % 24;
  return hour >= 8 && hour < 20 ? 'day' : 'night';
}

export function getShiftWorker(roleId, shiftKey = getCurrentShiftKey()) {
  return getState().staff?.[roleId]?.shifts?.[shiftKey] || null;
}

export function getActiveShiftStatus(roleId) {
  const cfg = CONFIG.STAFF_ROLES[roleId];
  const zoneBuilt = !cfg?.zoneId || getZoneLevel(cfg.zoneId) >= 1;
  const shiftKey = getCurrentShiftKey();
  const worker = getShiftWorker(roleId, shiftKey);
  const level = zoneBuilt ? (worker?.level || 0) : 0;
  const isHired = level >= 1;
  const breakKind = isHired ? worker.breakKind || null : null;
  const breakRemainingSec = isHired && breakKind ? Math.max(0, worker.breakRemainingSec || 0) : 0;
  const isOnBreak = isHired && Boolean(breakKind) && breakRemainingSec > 0;
  const breakArrived = Boolean(isOnBreak && (worker.breakArrived || breakKind === 'handover'));
  return {
    roleId,
    shiftKey,
    worker,
    level,
    isHired,
    isOnBreak,
    breakKind,
    breakRemainingSec,
    breakArrived,
    isAvailable: isHired && !isOnBreak
  };
}

export function markStaffArrivedAtBreak(roleId, shiftKey = null) {
  const key = shiftKey || getCurrentShiftKey();
  const slot = getShiftWorker(roleId, key);
  if (!slot || !slot.breakKind || (slot.breakRemainingSec || 0) <= 0) return false;
  if (slot.breakArrived) return true;
  slot.breakArrived = true;
  emitEvent('staff_changed', { roleId, shiftKey: key, arrived: true });
  return true;
}

export function getBreakReasonLabel(breakKind) {
  if (!breakKind) return '';
  if (breakKind === 'handover') return L('Пересменка', 'Shift handover');
  const cfg = CONFIG.STAFF_SHIFTS.BREAKS[breakKind];
  return cfg ? L(cfg.ru, cfg.en) : L('Перерыв', 'Break');
}

// Совместимость: возвращает текущий активный уровень (если смена нанята) или максимальный среди смен для квестов
export function getStaffLevel(roleId, { activeOnly = true } = {}) {
  const roleObj = getState().staff?.[roleId];
  if (!roleObj?.shifts) return 0;
  if (activeOnly) {
    return roleObj.shifts[getCurrentShiftKey()]?.level || 0;
  }
  return Math.max(roleObj.shifts.day?.level || 0, roleObj.shifts.night?.level || 0);
}

export function getBaseStaffHiredCount() {
  let count = 0;
  for (const roleObj of Object.values(getState().staff || {})) {
    if ((roleObj.shifts?.day?.level || 0) >= 1) count += 1;
    if ((roleObj.shifts?.night?.level || 0) >= 1) count += 1;
  }
  return count;
}

export function getDistinctStaffRolesHiredCount() {
  let count = 0;
  for (const roleObj of Object.values(getState().staff || {})) {
    if ((roleObj.shifts?.day?.level || 0) >= 1 || (roleObj.shifts?.night?.level || 0) >= 1) count += 1;
  }
  return count;
}

// Время обслуживания строго по таблице навыка (30->15с, 40->20с, 60->30с, 35->15с)
export function getRoleServiceDurationSec(roleId, serviceType = null) {
  const active = getActiveShiftStatus(roleId);
  const lvl = Math.max(1, active.level || 1);
  const cfg = CONFIG.STAFF_ROLES[roleId];
  if (!cfg?.serviceSecByLevel) return 30;
  const baseSec = cfg.serviceSecByLevel[lvl] || cfg.serviceSecByLevel[1];
  if (serviceType === 'tire_change' && roleId === 'mechanic') {
    return Math.round(baseSec * 0.7 * 10) / 10;
  }
  return baseSec;
}

export function getStaffShiftHourlyWage(roleId, shiftKey) {
  const cfg = CONFIG.STAFF_ROLES[roleId];
  const slot = getShiftWorker(roleId, shiftKey);
  if (!cfg) return 0;
  const lvl = Math.max(1, slot?.level || 1);
  const nightMult = shiftKey === 'night' ? 1.15 : 1.0;
  return Math.round(cfg.hourlyWage * getCityPriceScale() * (1 + (lvl - 1) * 0.18) * nightMult * (slot?.salaryBonusMult || 1.0));
}

export function getStaffUpgradeCost(roleId, shiftKey = 'day') {
  const cfg = CONFIG.STAFF_ROLES[roleId];
  const slot = getShiftWorker(roleId, shiftKey);
  const lvl = slot?.level || 0;
  if (!cfg || lvl >= 5) return 0;
  return roundCityCost(cfg.costs[lvl] || 0);
}

export function canUpgradeStaffShift(roleId, shiftKey = 'day') {
  const state = getState();
  const cfg = CONFIG.STAFF_ROLES[roleId];
  const slot = getShiftWorker(roleId, shiftKey);
  if (!cfg || !slot) return { ok: false, reason: L('Специалист не найден', 'Role not found') };

  if (cfg.zoneId && getZoneLevel(cfg.zoneId) < 1) {
    const zCfg = getZoneConfig(cfg.zoneId);
    return {
      ok: false,
      reason: L(`Сначала постройте: ${zCfg?.ru || cfg.zoneId}`, `Build ${zCfg?.en || cfg.zoneId} first`)
    };
  }

  if (slot.level >= 5) return { ok: false, reason: L('Макс. мастерство 5★', 'Max rank 5★') };
  const cost = getStaffUpgradeCost(roleId, shiftKey);
  if (state.money < cost) {
    return { ok: false, cost, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cost)}`) };
  }
  return { ok: true, cost, nextLevel: slot.level + 1, reason: '' };
}

export function upgradeStaffShift(roleId, shiftKey = 'day') {
  const check = canUpgradeStaffShift(roleId, shiftKey);
  if (!check.ok) return check;

  const cfg = CONFIG.STAFF_ROLES[roleId];
  const slot = getShiftWorker(roleId, shiftKey);
  adjustMoney(-check.cost, 'staff_salaries', { staffRole: roleId, shiftKey, level: check.nextLevel });
  slot.level = check.nextLevel;
  slot.breakKind = null;
  slot.breakRemainingSec = 0;
  slot.nextBreakInSec = randomRange(42, 70);

  const shiftTitle = L(CONFIG.STAFF_SHIFTS[shiftKey].ru.split(' ')[0], CONFIG.STAFF_SHIFTS[shiftKey].en.split(' ')[0]);
  emitEvent('upgrade_bought', { kind: 'staff', roleId, shiftKey, level: check.nextLevel });
  pushFloatingFeedback({
    text: `${L(cfg.ru, cfg.en)} (${shiftTitle} ${check.nextLevel}★)`,
    subtext:
      check.nextLevel === 1
        ? L('Специалист вышел в смену!', 'Specialist hired for shift!')
        : L('Навык и скорость обслуживания выросли!', 'Skill & service speed improved!'),
    color: '#4ade80'
  });
  emitEvent('staff_changed', { roleId, shiftKey, level: check.nextLevel });
  return { ok: true, level: check.nextLevel };
}

// Совместимость со старым вызовом
export function canUpgradeStaffRole(roleId) {
  return canUpgradeStaffShift(roleId, getCurrentShiftKey());
}
export function upgradeStaffRole(roleId) {
  return upgradeStaffShift(roleId, getCurrentShiftKey());
}

export function calculateZonesValuation() {
  const priceScale = getCityPriceScale();
  let total = 0;
  for (const z of Object.values(getState().zones)) {
    total += Math.round((z.investedCost || 0) * CONFIG.ECONOMY.ZONE_VALUATION_FACTOR);
  }
  for (const [id, st] of Object.entries(getState().buildSlots || {})) {
    const sc = CONFIG.BUILD_SLOTS[id];
    if (sc && (sc.lotCost || 0) > 0 && st?.owned) {
      total += Math.round(sc.lotCost * priceScale * 0.9);
    }
  }
  return total;
}

function canStationWorkerStartBreak(state, currentShiftKey) {
  let hiredCount = 0;
  let onBreakCount = 0;
  for (const [roleId, roleObj] of Object.entries(state.staff || {})) {
    const rCfg = CONFIG.STAFF_ROLES[roleId];
    if (rCfg?.zoneId && getZoneLevel(rCfg.zoneId) < 1) continue;
    const slot = roleObj.shifts?.[currentShiftKey];
    if (!slot || (slot.level || 0) <= 0) continue;
    hiredCount += 1;
    if (slot.breakKind && (slot.breakRemainingSec || 0) > 0) onBreakCount += 1;
  }
  if (hiredCount <= 1) return onBreakCount === 0;
  const maxAllowed = Math.max(1, Math.min(hiredCount - 1, Math.floor(hiredCount * 0.4)));
  return onBreakCount < maxAllowed;
}

function triggerWorkerBreak(roleId, shiftSlot, breakKind, durationSec) {
  shiftSlot.breakKind = breakKind;
  shiftSlot.breakRemainingSec = durationSec;
  shiftSlot.breakTotalSec = durationSec;
  shiftSlot.breakArrived = breakKind === 'handover' || isBackgroundSim();
  shiftSlot.breakWalkSec = 0;
  const cfg = CONFIG.STAFF_ROLES[roleId];
  const reasonLabel = getBreakReasonLabel(breakKind);
  if (cfg) {
    pushFloatingFeedback({
      text: `${L(cfg.ru, cfg.en)}: ${reasonLabel} (${Math.ceil(durationSec)}с)`,
      subtext: L('Пост открыт для ручной подмены!', 'Manual mini-game available!'),
      color: '#fbbf24'
    });
  }
  emitEvent('staff_changed', { roleId, breakKind });
}

function tickRoadsideBusinesses(dtSec, dtGameHours) {
  if (dtGameHours <= 0) return;
  const state = getState();
  const rt = getParkRt();
  rt.roadsideAcc = (rt.roadsideAcc || 0) + dtSec;
  if (rt.roadsideAcc < 3.0) return;

  const stepHours = dtGameHours * (rt.roadsideAcc / Math.max(0.05, dtSec));
  rt.roadsideAcc = 0;

  const reserveRatio = (state.plotOps?.roadsideReservePct ?? 30) / 100;
  const bgRevMult = isBackgroundSim() ? CONFIG.NETWORK_SIM.BG_REVENUE_MULT : 1.0;
  const fareScale = getCityFareScale() * bgRevMult;
  const infl = getInflatableBonuses();

  // 1. Клиентская АЗС/EV у трассы
  const rFuel = getZoneState('roadside_fuel');
  if (rFuel && rFuel.level >= 1 && !rFuel.isConstructing) {
    const cfg = CONFIG.ZONES.roadside_fuel;
    const expectedClients = (cfg.clientsPerHour[rFuel.level] || 3) * (1 + infl.fuelTrafficBonus) * stepHours;
    if (Math.random() < expectedClients) {
      const isEvClient = Math.random() < 0.30;
      const resId = isEvClient ? 'energy' : 'fuel';
      const cap = getResourceCapacity(resId);
      const stock = getResourceStock(resId);
      const minKeep = cap * reserveRatio;
      const qty = isEvClient ? 22 : 18;
      if (stock - qty >= minKeep) {
        const res = tryConsumeWarehouseResource(resId, qty);
        if (res.consumed > 0.5) {
          const baseUnit = getMarketResourceUnitCost(resId);
          const revenue = Math.round(res.consumed * baseUnit * (cfg.markupMult[rFuel.level] || 1.42) * fareScale);
          adjustMoney(revenue, 'roadside_income', { zoneId: 'roadside_fuel', resId });
          rFuel.totalServed = (rFuel.totalServed || 0) + 1;
          rFuel.todayRevenue = (rFuel.todayRevenue || 0) + revenue;
          state.plotOps.roadsideClientsToday = (state.plotOps.roadsideClientsToday || 0) + 1;
          const slotCfg = rFuel.slotId ? getSlotConfig(rFuel.slotId) : null;
          pushFloatingFeedback({
            text: `+${getCurrencySymbol()}${formatNumber(revenue)}`,
            color: '#34d399',
            worldPos: slotCfg ? { x: slotCfg.x, y: 1.5, z: slotCfg.z } : null,
            passiveBuilding: true
          });
        }
      }
    }
  }

  // 2. Придорожный Drive-Thru маркет, Фермерская пекарня и Уличное бистро
  for (const shopZoneId of ['roadside_market', 'farmers_bazaar', 'street_bistro']) {
    const rMarket = getZoneState(shopZoneId);
    if (rMarket && rMarket.level >= 1 && !rMarket.isConstructing) {
      const cfg = CONFIG.ZONES[shopZoneId];
      const expectedClients = (cfg.clientsPerHour[rMarket.level] || 4) * (1 + infl.shopTrafficBonus) * stepHours;
      if (Math.random() < expectedClients) {
        const cap = getResourceCapacity('provisions');
        const stock = getResourceStock('provisions');
        const minKeep = cap * reserveRatio;
        const qty = 2;
        if (stock - qty >= minKeep) {
          const res = tryConsumeWarehouseResource('provisions', qty);
          if (res.consumed >= 1) {
            const baseUnit = getMarketResourceUnitCost('provisions');
            const revenue = Math.round(res.consumed * baseUnit * (cfg.markupMult[rMarket.level] || 1.9) * fareScale);
            adjustMoney(revenue, 'roadside_income', { zoneId: shopZoneId });
            rMarket.totalServed = (rMarket.totalServed || 0) + 1;
            rMarket.todayRevenue = (rMarket.todayRevenue || 0) + revenue;
            state.plotOps.roadsideClientsToday = (state.plotOps.roadsideClientsToday || 0) + 1;
            const slotCfg = rMarket.slotId ? getSlotConfig(rMarket.slotId) : null;
            pushFloatingFeedback({
              text: `+${getCurrencySymbol()}${formatNumber(revenue)}`,
              color: '#fbbf24',
              worldPos: slotCfg ? { x: slotCfg.x, y: 1.5, z: slotCfg.z } : null,
              passiveBuilding: true
            });
          }
        }
      }
    }
  }

  // 2b. Заезд гостей в Кафе по придорожному надувному зазывале Кафе
  const rCafe = getZoneState('driver_cafe');
  if (rCafe && rCafe.level >= 1 && !rCafe.isConstructing && infl.cafeBonus > 0) {
    const expectedCafeGuests = (2.2 + infl.cafeBonus * 8.0) * stepHours;
    if (Math.random() < expectedCafeGuests) {
      const stock = getResourceStock('provisions');
      const qty = 2;
      if (stock >= qty + 4) {
        const res = tryConsumeWarehouseResource('provisions', qty);
        if (res.consumed >= 1) {
          const baseUnit = getMarketResourceUnitCost('provisions');
          const revenue = Math.round(res.consumed * baseUnit * 1.8 * fareScale);
          adjustMoney(revenue, 'roadside_income', { zoneId: 'driver_cafe' });
          rCafe.totalServed = (rCafe.totalServed || 0) + 1;
          rCafe.todayRevenue = (rCafe.todayRevenue || 0) + revenue;
        }
      }
    }
  }

  // 3. Пассивный доход уникальных и уличных коммерческих зданий локации
  const uniq = getCityUniqueBonuses();
  if (uniq.hourlyPassiveIncome > 0) {
    rt.passiveZoneAcc = (rt.passiveZoneAcc || 0) + uniq.hourlyPassiveIncome * fareScale * stepHours;
    if (rt.passiveZoneAcc >= 200) {
      const payout = Math.floor(rt.passiveZoneAcc);
      rt.passiveZoneAcc -= payout;
      adjustMoney(payout, 'roadside_income', { reason: 'unique_city_zone' });
      const passiveIds = [
        'aero_express', 'heli_vip_pad', 'resort_pier', 'vip_auto_spa',
        'street_boutique', 'ev_supercharger', 'cargo_hub', 'eco_glamping', 'tractor_garage'
      ];
      for (const pid of passiveIds) {
        const pz = getZoneState(pid);
        if (pz && pz.level >= 1) {
          pz.todayRevenue = (pz.todayRevenue || 0) + payout;
          break;
        }
      }
    }
  }
}

export function tickZoneConstructionsRealTime(realDtSec) {
  const state = getState();
  const isBg = isBackgroundSim();
  const step = Math.max(0, Number(realDtSec) || 0);
  if (step <= 0) return;

  const nowMs = Date.now();
  let anyConstructing = false;
  for (const z of Object.values(state.zones)) {
    if (!z.isConstructing) continue;
    anyConstructing = true;
    z.buildRemainingSec -= step;
    z.buildEndsAtMs = nowMs + Math.max(0, z.buildRemainingSec) * 1000;
    if (z.buildRemainingSec <= 0) {
      completeZoneConstruction(z, state);
    }
  }

  if (anyConstructing && !isBg) {
    buildSoundAcc += step;
    if (buildSoundAcc >= 2.4) {
      buildSoundAcc = 0;
      playSfx('build_work');
    }
  } else if (!isBg) {
    buildSoundAcc = 0;
  }
}

export function reconcileOfflineZoneConstructions(nowMs = Date.now(), savedAtMs = 0) {
  const state = getState();
  const elapsedOfflineSec = savedAtMs > 0 ? Math.max(0, (nowMs - savedAtMs) / 1000) : 0;
  let completedCount = 0;

  for (const z of Object.values(state.zones)) {
    if (!z.isConstructing) continue;
    let remaining = Number(z.buildRemainingSec) || 0;
    if (Number(z.buildEndsAtMs) > 0) {
      remaining = Math.min(remaining, Math.max(0, (z.buildEndsAtMs - nowMs) / 1000));
    } else if (elapsedOfflineSec > 0) {
      remaining = Math.max(0, remaining - elapsedOfflineSec);
    }
    z.buildRemainingSec = remaining;
    if (z.buildRemainingSec <= 0) {
      completeZoneConstruction(z, state);
      completedCount += 1;
    } else {
      z.buildEndsAtMs = nowMs + z.buildRemainingSec * 1000;
    }
  }
  return completedCount;
}

export function tickBuildings(dtSec, dtGameHours, realDtSec = dtSec) {
  const state = getState();
  const rt = getParkRt();
  const isBg = isBackgroundSim();
  const breakGapMult = isBg ? 1 / CONFIG.NETWORK_SIM.BG_BREAK_MULT : 1.0;

  // 1. Смены, события отлучек (обед/перекур/туалет/пересменка) и ЗП текущей активной смены
  const currentShiftKey = getCurrentShiftKey();
  const shiftJustChanged = rt.lastShiftKey !== null && rt.lastShiftKey !== currentShiftKey;
  rt.lastShiftKey = currentShiftKey;

  const hourFloat = (state.gameTime.minuteOfDay / 60) % 24;
  const cafeBonuses = getCafeBonuses();

  for (const [roleId, roleObj] of Object.entries(state.staff)) {
    const activeSlot = roleObj.shifts?.[currentShiftKey];
    const otherKey = currentShiftKey === 'day' ? 'night' : 'day';
    const otherSlot = roleObj.shifts?.[otherKey];
    if (otherSlot) {
      otherSlot.breakKind = null;
      otherSlot.breakRemainingSec = 0;
      otherSlot.lunchTakenToday = false;
    }
    if (!activeSlot || activeSlot.level <= 0) continue;
    const rCfg = CONFIG.STAFF_ROLES[roleId];
    if (rCfg?.zoneId && getZoneLevel(rCfg.zoneId) < 1) continue;

    if (shiftJustChanged) {
      activeSlot.lunchTakenToday = false;
      triggerWorkerBreak(roleId, activeSlot, 'handover', CONFIG.STAFF_SHIFTS.HANDOVER_SEC);
      continue;
    }

    if (activeSlot.breakKind) {
      if (!activeSlot.breakArrived && !isBg && activeSlot.breakKind !== 'handover') {
        activeSlot.breakWalkSec = (activeSlot.breakWalkSec || 0) + dtSec;
        if (activeSlot.breakWalkSec >= 20) {
          activeSlot.breakArrived = true;
        }
      }
      if (activeSlot.breakArrived || isBg || activeSlot.breakKind === 'handover') {
        activeSlot.breakRemainingSec -= dtSec;
      }
      if (activeSlot.breakRemainingSec <= 0) {
        activeSlot.breakKind = null;
        activeSlot.breakRemainingSec = 0;
        activeSlot.breakArrived = false;
        activeSlot.breakWalkSec = 0;
        activeSlot.nextBreakInSec = randomRange(42, 75) * breakGapMult;
        emitEvent('staff_changed', { roleId, returned: true });
      }
      continue;
    }

    // Проверка на обед в середине смены (работники уходят по очереди, никогда не все разом)
    const inLunchWindow =
      currentShiftKey === 'day' ? hourFloat >= 13.0 && hourFloat <= 15.2 : hourFloat >= 1.0 && hourFloat <= 3.2;
    if (inLunchWindow && !activeSlot.lunchTakenToday) {
      if (canStationWorkerStartBreak(state, currentShiftKey)) {
        activeSlot.lunchTakenToday = true;
        if (!isBg || Math.random() < CONFIG.NETWORK_SIM.BG_BREAK_MULT) {
          const bCfg = CONFIG.STAFF_SHIFTS.BREAKS.lunch;
          const baseDur = randomRange(bCfg.minSec, bCfg.maxSec);
          triggerWorkerBreak(roleId, activeSlot, 'lunch', Math.max(20, Math.round(baseDur * cafeBonuses.lunchMultiplier)));
          continue;
        }
      }
    }

    // Регулярные короткие отлучки (перекур / туалет) — по очереди и на 60% реже в свёрнутом городе
    activeSlot.nextBreakInSec = (activeSlot.nextBreakInSec ?? 55 * breakGapMult) - dtSec;
    if (activeSlot.nextBreakInSec <= 0) {
      if (canStationWorkerStartBreak(state, currentShiftKey)) {
        const kind = Math.random() < 0.55 ? 'smoke' : 'restroom';
        const bCfg = CONFIG.STAFF_SHIFTS.BREAKS[kind];
        triggerWorkerBreak(roleId, activeSlot, kind, Math.round(randomRange(bCfg.minSec, bCfg.maxSec)));
        continue;
      }
      activeSlot.nextBreakInSec = randomRange(18, 34);
    }

    // Начисление почасовой ЗП активному работнику на посту
    if (dtGameHours > 0) {
      const hourly = getStaffShiftHourlyWage(roleId, currentShiftKey);
      activeSlot.wageAcc = (activeSlot.wageAcc || 0) + hourly * dtGameHours;
      if (activeSlot.wageAcc >= 20) {
        const pay = Math.min(state.money, Math.floor(activeSlot.wageAcc));
        activeSlot.wageAcc -= Math.floor(activeSlot.wageAcc);
        if (pay > 0) {
          adjustMoney(-pay, 'staff_salaries', { staffRole: roleId, shiftKey: currentShiftKey });
        }
      }
    }
  }

  // 3. Придорожные бизнесы (Клиентская АЗС и Drive-Thru)
  tickRoadsideBusinesses(dtSec, dtGameHours);

  // 4. Периодические интерактивные события зданий (по реальному времени, макс. 1 активное, без спама)
  const evCfg = CONFIG.BUILDING_EVENTS || {
    MAX_ACTIVE: 1,
    INITIAL_DELAY_REAL_SEC: 180,
    MIN_GAP_REAL_SEC: 240,
    MAX_GAP_REAL_SEC: 360
  };
  if (!isBg && !state.runtime?.activeMiniGame && !state.runtime?.tutorialOpen) {
    state.buildingEvents = state.buildingEvents || {};
    for (const evZoneId of Object.keys(state.buildingEvents)) {
      const z = state.zones?.[evZoneId];
      if (!z || (z.level || 0) < 1 || z.isConstructing || z.isBroken) {
        delete state.buildingEvents[evZoneId];
      }
    }
    const activeCount = Object.keys(state.buildingEvents).length;
    if (activeCount < evCfg.MAX_ACTIVE) {
      rt.buildingEventAcc = (rt.buildingEventAcc ?? evCfg.INITIAL_DELAY_REAL_SEC) - realDtSec;
      if (rt.buildingEventAcc <= 0) {
        rt.buildingEventAcc = randomRange(evCfg.MIN_GAP_REAL_SEC, evCfg.MAX_GAP_REAL_SEC);
        const candidates = Object.values(state.zones || {}).filter(
          (z) =>
            z &&
            (z.level || 0) >= 1 &&
            !z.isConstructing &&
            !z.isBroken &&
            !state.buildingEvents[z.id] &&
            BUILDING_INTERACTION_MAP[z.id]
        );
        if (candidates.length > 0) {
          const picked = candidates[Math.floor(Math.random() * candidates.length)];
          const spec = BUILDING_INTERACTION_MAP[picked.id];
          state.buildingEvents[picked.id] = {
            zoneId: picked.id,
            mode: spec.mode,
            startedAtMs: Date.now()
          };
          const zCfg = getZoneConfig(picked.id);
          pushFloatingFeedback({
            text: `⚡ ${zCfg ? L(zCfg.ru, zCfg.en) : picked.id}`,
            subtext: L(spec.eventTitleRu, spec.eventTitleEn),
            color: '#fbbf24'
          });
          emitEvent('zones_changed', { buildingEventAdded: picked.id });
        }
      }
    }
  }
}

// --- ИНТЕРАКТИВНЫЕ СОБЫТИЯ И ДЕЙСТВИЯ ДЛЯ ВСЕХ 33 ЗДАНИЙ ---

export const BUILDING_INTERACTION_MAP = Object.freeze({
  fuel_station: { mode: 'wires', eventTitleRu: 'Проверка автоматов ТРК', eventTitleEn: 'Pump Breaker Check', actionRu: 'Проверить автоматы ТРК', actionEn: 'Check Pump Breakers', rewardBase: 140, ratingBonus: 0.02 },
  car_wash: { mode: 'pipes', eventTitleRu: 'Промывка труб мойки', eventTitleEn: 'Flush Wash Pipes', actionRu: 'Промыть клапаны мойки', actionEn: 'Flush Wash Valves', rewardBase: 130, ratingBonus: 0.02 },
  workshop: { mode: 'hydraulics', eventTitleRu: 'Калибровка подъёмников', eventTitleEn: 'Calibrate Lifts', actionRu: 'Откалибровать давление', actionEn: 'Calibrate Lift Pressure', rewardBase: 160, ratingBonus: 0.02 },
  tire_center: { mode: 'hydraulics', eventTitleRu: 'Баланс пневмолинии', eventTitleEn: 'Air Line Balance', actionRu: 'Настроить давление шин', actionEn: 'Tune Tire Pressures', rewardBase: 150, ratingBonus: 0.02 },
  roadside_fuel: { mode: 'hydraulics', eventTitleRu: 'Настройка колонок', eventTitleEn: 'Forecourt Pump Tune', actionRu: 'Откалибровать колонки', actionEn: 'Calibrate Pumps', rewardBase: 185, ratingBonus: 0.02 },

  inflatable_fuel: { mode: 'blower_pump', eventTitleRu: 'Падение давления надувного', eventTitleEn: 'Blower Pressure Drop', actionRu: 'Подкачать аэромэна', actionEn: 'Pump Up Air-Dancer', rewardBase: 95, ratingBonus: 0.01 },
  inflatable_shop: { mode: 'blower_pump', eventTitleRu: 'Подкачка надувной фигуры', eventTitleEn: 'Refill Air-Dancer Fan', actionRu: 'Настроить вентилятор', actionEn: 'Tune Blower Fan', rewardBase: 95, ratingBonus: 0.01 },
  inflatable_cafe: { mode: 'blower_pump', eventTitleRu: 'Стабилизация фигуры кафе', eventTitleEn: 'Stabilize Cafe Dancer', actionRu: 'Подкачать фигуру кафе', actionEn: 'Pump Cafe Dancer', rewardBase: 95, ratingBonus: 0.01 },

  ev_supercharger: { mode: 'voltage_grid', eventTitleRu: 'Скачок сети EV', eventTitleEn: 'EV Grid Load Spike', actionRu: 'Сбалансировать сеть EV', actionEn: 'Balance EV Grid', rewardBase: 260, ratingBonus: 0.02 },
  logistics_depot: { mode: 'voltage_grid', eventTitleRu: 'Баланс питания склада', eventTitleEn: 'Depot Power Rebalance', actionRu: 'Сбалансировать щиток', actionEn: 'Rebalance Depot Grid', rewardBase: 175, ratingBonus: 0.02 },
  city_billboard_hub: { mode: 'voltage_grid', eventTitleRu: 'Проверка питания LED', eventTitleEn: 'LED Billboard Power Check', actionRu: 'Сбалансировать нагрузку', actionEn: 'Balance LED Load', rewardBase: 240, ratingBonus: 0.02 },
  dispatch_hub: { mode: 'voltage_grid', eventTitleRu: 'Скачок на сервере рации', eventTitleEn: 'Radio Server Surge', actionRu: 'Балансировать стойку', actionEn: 'Balance Server Rack', rewardBase: 210, ratingBonus: 0.02 },

  driver_cafe: { mode: 'barista_order', eventTitleRu: 'Час пик в кафе', eventTitleEn: 'Cafe Rush Order', actionRu: 'Собрать обед', actionEn: 'Prepare Lunch Order', rewardBase: 145, ratingBonus: 0.02 },
  street_bistro: { mode: 'barista_order', eventTitleRu: 'Заказ Drive-Thru', eventTitleEn: 'Drive-Thru Rush Order', actionRu: 'Выдать заказ бистро', actionEn: 'Serve Bistro Order', rewardBase: 175, ratingBonus: 0.02 },
  roadside_market: { mode: 'barista_order', eventTitleRu: 'Очередь на кассе', eventTitleEn: 'Market Checkout Wave', actionRu: 'Собрать заказ гостя', actionEn: 'Pack Guest Order', rewardBase: 165, ratingBonus: 0.02 },
  farmers_bazaar: { mode: 'barista_order', eventTitleRu: 'Очередь в пекарне', eventTitleEn: 'Bakery Counter Rush', actionRu: 'Собрать корзину', actionEn: 'Fill Bakery Basket', rewardBase: 180, ratingBonus: 0.02 },
  eco_glamping: { mode: 'barista_order', eventTitleRu: 'Завтрак в глэмпинг', eventTitleEn: 'Glamping Breakfast Pack', actionRu: 'Собрать корзину гостю', actionEn: 'Prepare Guest Basket', rewardBase: 160, ratingBonus: 0.02 },
  resort_pier: { mode: 'barista_order', eventTitleRu: 'Кейтеринг на пирсе', eventTitleEn: 'Pier Yacht Catering', actionRu: 'Подготовить набор', actionEn: 'Prepare Pier Set', rewardBase: 270, ratingBonus: 0.02 },

  cargo_hub: { mode: 'cargo_sort', eventTitleRu: 'Сортировка паллет', eventTitleEn: 'Container Pallet Sort', actionRu: 'Разобрать срочный груз', actionEn: 'Sort Priority Crates', rewardBase: 220, ratingBonus: 0.02 },
  street_boutique: { mode: 'cargo_sort', eventTitleRu: 'Проверка витрины бутика', eventTitleEn: 'Boutique Display Check', actionRu: 'Разобрать товар', actionEn: 'Sort Retail Items', rewardBase: 260, ratingBonus: 0.02 },
  car_showroom: { mode: 'cargo_sort', eventTitleRu: 'Осмотр новых авто', eventTitleEn: 'New Fleet Inspection', actionRu: 'Осмотреть партию', actionEn: 'Inspect Arrivals', rewardBase: 210, ratingBonus: 0.02 },
  vip_auto_spa: { mode: 'cargo_sort', eventTitleRu: 'Проверка детейлинга', eventTitleEn: 'Detailing Defect Check', actionRu: 'Осмотреть пост', actionEn: 'Inspect Detailing Pad', rewardBase: 280, ratingBonus: 0.02 },
  station_kiosk: { mode: 'cargo_sort', eventTitleRu: 'Пополнение киоска', eventTitleEn: 'Kiosk Shelf Restock', actionRu: 'Разобрать товар киоска', actionEn: 'Sort Kiosk Stock', rewardBase: 185, ratingBonus: 0.02 },
  tractor_garage: { mode: 'cargo_sort', eventTitleRu: 'Учёт техники', eventTitleEn: 'Tractor Yard Inventory', actionRu: 'Разобрать инструмент', actionEn: 'Sort Farm Tools', rewardBase: 150, ratingBonus: 0.02 },
  towing_depot: { mode: 'cargo_sort', eventTitleRu: 'Проверка эвакуатора', eventTitleEn: 'Tow Rig Gear Check', actionRu: 'Проверить оснастку', actionEn: 'Inspect Tow Rig Gear', rewardBase: 175, ratingBonus: 0.02 },
  parking_canopy: { mode: 'cargo_sort', eventTitleRu: 'Осмотр парковки', eventTitleEn: 'Terminal Bay Check', actionRu: 'Осмотреть места базы', actionEn: 'Inspect Terminal Bays', rewardBase: 140, ratingBonus: 0.02 },

  med_station: { mode: 'doc_stamp', eventTitleRu: 'Предрейсовый медосмотр', eventTitleEn: 'Pre-Trip Med Sign-Off', actionRu: 'Заверить допуск', actionEn: 'Stamp Med Clearance', rewardBase: 165, ratingBonus: 0.03 },
  park_hq: { mode: 'doc_stamp', eventTitleRu: 'Подпись юрдоговора', eventTitleEn: 'Legal Contract Sign-Off', actionRu: 'Подписать документ', actionEn: 'Sign Legal Brief', rewardBase: 220, ratingBonus: 0.02 },
  business_lounge: { mode: 'doc_stamp', eventTitleRu: 'Пропуск бизнес-зала', eventTitleEn: 'Corporate Lounge Pass', actionRu: 'Одобрить VIP-пропуск', actionEn: 'Approve VIP Pass', rewardBase: 310, ratingBonus: 0.02 },
  aero_express: { mode: 'doc_stamp', eventTitleRu: 'Допуск в аэропорт', eventTitleEn: 'Airport Gate Clearance', actionRu: 'Заверить пропуск', actionEn: 'Stamp Aero Gate Pass', rewardBase: 380, ratingBonus: 0.03 },
  heli_vip_pad: { mode: 'doc_stamp', eventTitleRu: 'План вылета VIP', eventTitleEn: 'Flight Plan Clearance', actionRu: 'Утвердить вылет 🚁', actionEn: 'Clear Flight Plan 🚁', rewardBase: 350, ratingBonus: 0.03 },
  training_academy: { mode: 'doc_stamp', eventTitleRu: 'Экзамен водителей', eventTitleEn: 'Driver License Sign-Off', actionRu: 'Подписать протокол', actionEn: 'Sign Exam Protocol', rewardBase: 185, ratingBonus: 0.03 },
  promo_plaza: { mode: 'doc_stamp', eventTitleRu: 'Согласование промо', eventTitleEn: 'Promo Campaign Approval', actionRu: 'Утвердить акцию', actionEn: 'Approve Promo Order', rewardBase: 170, ratingBonus: 0.02 }
});

export function getBuildingInteractionSpec(zoneId) {
  return BUILDING_INTERACTION_MAP[zoneId] || null;
}

export function getActiveBuildingEvent(zoneId) {
  return getState().buildingEvents?.[zoneId] || null;
}

export function getBuildingActionCooldownRemainingHours(zoneId) {
  const until = getState().buildingActionCooldowns?.[zoneId] || 0;
  return Math.max(0, until - getTotalGameHoursElapsed());
}

export function openBuildingInteraction(zoneId, { onDemand = false } = {}) {
  const state = getState();
  const z = getZoneState(zoneId);
  const cfg = getZoneConfig(zoneId);
  const spec = getBuildingInteractionSpec(zoneId);
  if (!z || !cfg || !spec) return { ok: false, reason: L('Здание не найдено', 'Building not found') };
  if ((z.level || 0) < 1 || z.isConstructing) {
    return { ok: false, reason: L('Здание ещё строится', 'Building not ready') };
  }
  if (z.isBroken) {
    openStationRepairMiniGame(zoneId);
    return { ok: true };
  }
  const activeEv = getActiveBuildingEvent(zoneId);
  if (!activeEv && onDemand) {
    const cd = getBuildingActionCooldownRemainingHours(zoneId);
    if (cd > 0.05) {
      return {
        ok: false,
        reason: L(`Будет доступно через ${cd.toFixed(1)} ч`, `Available in ${cd.toFixed(1)} h`)
      };
    }
  }

  const isLegacyRepairUi = spec.mode === 'wires' || spec.mode === 'pipes' || spec.mode === 'hydraulics';
  setActiveMiniGame({
    kind: isLegacyRepairUi ? 'station_repair' : 'building_event',
    mode: spec.mode,
    zoneId,
    zoneTitle: L(cfg.ru, cfg.en),
    titleRu: activeEv ? spec.eventTitleRu : spec.actionRu,
    titleEn: activeEv ? spec.eventTitleEn : spec.actionEn,
    isBuildingEvent: true,
    wasEvent: Boolean(activeEv)
  });
  playSfx('click');
  return { ok: true };
}

export function completeBuildingInteraction(zoneId, { wasEvent = false } = {}) {
  const state = getState();
  const cfg = getZoneConfig(zoneId);
  const spec = getBuildingInteractionSpec(zoneId);
  if (!spec) return { ok: false, payout: 0 };

  const hadActiveEvent = Boolean(state.buildingEvents?.[zoneId]);
  if (state.buildingEvents && zoneId in state.buildingEvents) {
    delete state.buildingEvents[zoneId];
  }

  const mult = wasEvent || hadActiveEvent ? 1.0 : 0.45;
  const payout = Math.max(40, Math.round((spec.rewardBase * getCityPriceScale() * mult) / 10) * 10);
  adjustMoney(payout, 'bonus', { reason: 'building_interaction', zoneId });

  if ((wasEvent || hadActiveEvent) && spec.ratingBonus > 0) {
    state.parkRating = clamp(Math.round((state.parkRating + spec.ratingBonus) * 100) / 100, 1, 5);
  }

  state.buildingActionCooldowns = state.buildingActionCooldowns || {};
  state.buildingActionCooldowns[zoneId] = getTotalGameHoursElapsed() + 3.0;

  const z = getZoneState(zoneId);
  if (z) {
    z.totalServed = (z.totalServed || 0) + 1;
    z.todayRevenue = (z.todayRevenue || 0) + payout;
  }

  if (state.runtime.activeMiniGame?.zoneId === zoneId) {
    setActiveMiniGame(null);
  }

  playSfx('service_done');
  pushFloatingFeedback({
    text: `+${getCurrencySymbol()}${formatNumber(payout)}`,
    subtext: cfg ? L(cfg.ru, cfg.en) : zoneId,
    color: '#4ade80'
  });
  emitEvent('zones_changed', { zoneId, interactionCompleted: true });
  return { ok: true, payout };
}

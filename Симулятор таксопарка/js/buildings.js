// js/buildings.js
// Управление расширенной территорией (5 секторов земли, 12 слотов, 16 зданий),
// 2-сменным персоналом (День/Ночь, 5 уровней навыка 30->15с / 40->20с / 60->30с),
// отлучками работников (обед, перекур, туалет, пересменка) и придорожным бизнесом

import { CONFIG } from './config.js';
import {
  getState,
  adjustMoney,
  pushFloatingFeedback,
  setActiveMiniGame,
  getCityPriceScale,
  getCityFareScale,
  isBackgroundSim,
  getParkRt,
  emitEvent
} from './state.js';
import { L, formatNumber } from './i18n.js';
import { hasResearch } from './tycoon.js';
import { tryConsumeWarehouseResource, getResourceStock, getResourceCapacity } from './warehouse.js';
import { getMarketResourceUnitCost } from './market.js';
import { playSfx } from './audio.js';

let buildSoundAcc = 0;

function roundCityCost(rawCost) {
  if (!rawCost) return 0;
  const scaled = rawCost * getCityPriceScale();
  return scaled >= 5000 ? Math.round(scaled / 500) * 500 : Math.round(scaled / 100) * 100;
}

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

// --- ЗЕМЕЛЬНЫЕ СЕКТОРА И СЛОТЫ ПОД ЗАСТРОЙКУ ---

export function isLandSectorOwned(sectorId) {
  return Boolean(getState().landSectors?.[sectorId]);
}

export function getOwnedLandSectorsCount() {
  return Object.values(getState().landSectors || {}).filter(Boolean).length;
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
    return { ok: false, cost, reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`) };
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
  playSfx('achievement');
  pushFloatingFeedback({
    text: `${L('Выкуплена земля:', 'Land purchased:')} ${L(cfg.ru, cfg.en)}!`,
    subtext: L(`Открыто слотов: ${cfg.slotIds.length}`, `Unlocked ${cfg.slotIds.length} build slots`),
    color: '#4ade80'
  });
  emitEvent('zones_changed', { sectorId });
  return { ok: true, sectorId };
}

export function getSlotConfig(slotId) {
  return CONFIG.BUILD_SLOTS[slotId] || null;
}

export function getSlotState(slotId) {
  return getState().buildSlots?.[slotId] || null;
}

export function getAvailableBuildingsForSlot(slotId) {
  const slotCfg = getSlotConfig(slotId);
  if (!slotCfg) return [];
  const state = getState();
  return Object.values(CONFIG.ZONES).filter((zCfg) => {
    if (zCfg.placement !== slotCfg.slotType) return false;
    const zState = state.zones[zCfg.id];
    return zState && zState.level === 0 && !zState.isConstructing && !zState.slotId;
  });
}

export function canBuildInSlot(slotId, zoneId) {
  const state = getState();
  const slotCfg = getSlotConfig(slotId);
  const slotSt = getSlotState(slotId);
  const zCfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);

  if (!slotCfg || !slotSt) return { ok: false, reason: L('Слот не найден', 'Slot not found') };
  if (!isLandSectorOwned(slotCfg.sectorId)) {
    return { ok: false, reason: L('Сначала выкупите этот участок земли', 'Buy this land sector first') };
  }
  if (slotSt.buildingId) {
    return { ok: false, reason: L('Слот уже занят постройкой', 'Slot already occupied') };
  }
  if (!zCfg || !z || zCfg.placement !== slotCfg.slotType) {
    return { ok: false, reason: L('Здание не подходит для этого участка', 'Building does not match slot type') };
  }
  if (z.level > 0 || z.isConstructing) {
    return { ok: false, reason: L('Это здание уже построено на базе', 'Building already built on base') };
  }
  const cost = roundCityCost(zCfg.costs[0] || 0);
  if (state.money < cost) {
    return { ok: false, cost, reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`) };
  }
  return { ok: true, cost, reason: '' };
}

export function startBuildInSlot(slotId, zoneId) {
  const check = canBuildInSlot(slotId, zoneId);
  if (!check.ok) return check;

  const state = getState();
  const slotSt = getSlotState(slotId);
  const zCfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  const durationSec = zCfg.buildSec[0] || 18;

  adjustMoney(-check.cost, 'construction', { zoneId, slotId, targetLevel: 1 });
  slotSt.buildingId = zoneId;
  z.slotId = slotId;
  z.targetLevel = 1;
  z.isConstructing = true;
  z.buildRemainingSec = durationSec;
  z.buildTotalSec = durationSec;
  z.investedCost = (z.investedCost || 0) + check.cost;

  playSfx('build_work');
  pushFloatingFeedback({
    text: `${L('Стройка:', 'Building:')} ${L(zCfg.ru, zCfg.en)}`,
    subtext: `${durationSec} ${L('сек', 's')}`,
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

  if (z.id === 'workshop' && z.level >= 2) {
    for (const car of state.cars) {
      car.defectRevealed = true;
    }
  }

  playSfx('service_done');
  if (cfg) {
    pushFloatingFeedback({
      text: `${L(cfg.ru, cfg.en)} — ${L('Ур.', 'Lvl')} ${z.level}!`,
      subtext: L('Строительство завершено', 'Construction complete'),
      color: '#4ade80'
    });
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

// Профильные бонусы новых зданий
export function getCafeBonuses() {
  const lvl = getZoneLevel('driver_cafe');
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
    restSpeedMultiplier: stocked ? (cfg.restSpeed[lvl] || 1.85) : 1.15,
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
  if (!cfg || !z) return 20;
  return cfg.buildSec[z.level] || 22;
}

export function canUpgradeZone(zoneId) {
  const state = getState();
  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  if (!cfg || !z) return { ok: false, reason: L('Зона не найдена', 'Zone not found') };
  if (z.isConstructing) return { ok: false, reason: L('Уже идёт стройка', 'Construction in progress') };
  if (z.level >= cfg.maxLevel) return { ok: false, reason: L('Максимальный уровень', 'Max level reached') };
  if (z.level === 0 && cfg.placement !== 'core') {
    return { ok: false, reason: L('Выберите свободный слот на земле', 'Choose an open land slot on the map') };
  }

  const cost = getNextZoneUpgradeCost(zoneId);
  if (state.money < cost) {
    return { ok: false, cost, reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`) };
  }
  return { ok: true, cost, nextLevel: z.level + 1, reason: '' };
}

export function startZoneUpgrade(zoneId) {
  const check = canUpgradeZone(zoneId);
  if (!check.ok) return check;

  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  const durationSec = getNextZoneBuildDuration(zoneId);

  adjustMoney(-check.cost, 'construction', { zoneId, targetLevel: check.nextLevel });
  z.targetLevel = check.nextLevel;
  z.isConstructing = true;
  z.buildRemainingSec = durationSec;
  z.buildTotalSec = durationSec;
  z.investedCost = (z.investedCost || 0) + check.cost;

  playSfx('build_work');
  pushFloatingFeedback({
    text: `${L(cfg.ru, cfg.en)} → ${L('Ур.', 'Lvl')} ${check.nextLevel}`,
    subtext: `${durationSec} ${L('сек', 's')}`,
    color: '#fbbf24'
  });
  emitEvent('zones_changed', { zoneId });
  return { ok: true, cost: check.cost };
}

export function hasAnyActiveConstruction() {
  return Object.values(getState().zones).some((z) => z.isConstructing && z.buildRemainingSec > 0);
}

export function applyAdSpeedupToConstructions() {
  const state = getState();
  let count = 0;
  for (const z of Object.values(state.zones)) {
    if (z.isConstructing) {
      completeZoneConstruction(z, state);
      count += 1;
    }
  }
  if (count > 0) {
    pushFloatingFeedback({
      text: L('Стройка завершена мгновенно!', 'Construction finished instantly!'),
      color: '#4ade80'
    });
  }
  return count;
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
  const shiftKey = getCurrentShiftKey();
  const worker = getShiftWorker(roleId, shiftKey);
  const level = worker?.level || 0;
  const isHired = level >= 1;
  const breakKind = isHired ? worker.breakKind || null : null;
  const breakRemainingSec = isHired && breakKind ? Math.max(0, worker.breakRemainingSec || 0) : 0;
  const isOnBreak = isHired && Boolean(breakKind) && breakRemainingSec > 0;
  return {
    roleId,
    shiftKey,
    worker,
    level,
    isHired,
    isOnBreak,
    breakKind,
    breakRemainingSec,
    isAvailable: isHired && !isOnBreak
  };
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
    return { ok: false, cost, reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`) };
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
  playSfx('achievement');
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
  for (const [sectorId, owned] of Object.entries(getState().landSectors || {})) {
    if (owned && CONFIG.LAND_SECTORS[sectorId]) {
      total += Math.round(CONFIG.LAND_SECTORS[sectorId].cost * priceScale * 0.9);
    }
  }
  return total;
}

function triggerWorkerBreak(roleId, shiftSlot, breakKind, durationSec) {
  shiftSlot.breakKind = breakKind;
  shiftSlot.breakRemainingSec = durationSec;
  shiftSlot.breakTotalSec = durationSec;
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

  // 1. Клиентская АЗС/EV у трассы
  const rFuel = getZoneState('roadside_fuel');
  if (rFuel && rFuel.level >= 1 && !rFuel.isConstructing) {
    const cfg = CONFIG.ZONES.roadside_fuel;
    const expectedClients = (cfg.clientsPerHour[rFuel.level] || 3) * stepHours;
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
            text: `+${formatNumber(revenue)} ₽ (${L('АЗС-трасса', 'Highway Fuel')})`,
            color: '#34d399',
            worldPos: slotCfg ? { x: slotCfg.x, y: 1.5, z: slotCfg.z } : null
          });
        }
      }
    }
  }

  // 2. Придорожный Drive-Thru маркет
  const rMarket = getZoneState('roadside_market');
  if (rMarket && rMarket.level >= 1 && !rMarket.isConstructing) {
    const cfg = CONFIG.ZONES.roadside_market;
    const expectedClients = (cfg.clientsPerHour[rMarket.level] || 4) * stepHours;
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
          adjustMoney(revenue, 'roadside_income', { zoneId: 'roadside_market' });
          rMarket.totalServed = (rMarket.totalServed || 0) + 1;
          rMarket.todayRevenue = (rMarket.todayRevenue || 0) + revenue;
          state.plotOps.roadsideClientsToday = (state.plotOps.roadsideClientsToday || 0) + 1;
          const slotCfg = rMarket.slotId ? getSlotConfig(rMarket.slotId) : null;
          pushFloatingFeedback({
            text: `+${formatNumber(revenue)} ₽ (${L('Drive-Thru', 'Drive-Thru')})`,
            color: '#fbbf24',
            worldPos: slotCfg ? { x: slotCfg.x, y: 1.5, z: slotCfg.z } : null
          });
        }
      }
    }
  }
}

export function tickBuildings(dtSec, dtGameHours) {
  const state = getState();
  const rt = getParkRt();
  const isBg = isBackgroundSim();
  const breakGapMult = isBg ? 1 / CONFIG.NETWORK_SIM.BG_BREAK_MULT : 1.0;

  // 1. Завершение строек и апгрейдов
  let anyConstructing = false;
  for (const z of Object.values(state.zones)) {
    if (!z.isConstructing) continue;
    anyConstructing = true;
    z.buildRemainingSec -= dtSec;
    if (z.buildRemainingSec <= 0) {
      completeZoneConstruction(z, state);
    }
  }

  if (anyConstructing && !isBg) {
    buildSoundAcc += dtSec;
    if (buildSoundAcc >= 2.4) {
      buildSoundAcc = 0;
      playSfx('build_work');
    }
  } else if (!isBg) {
    buildSoundAcc = 0;
  }

  // 2. Смены, события отлучек (обед/перекур/туалет/пересменка) и ЗП текущей активной смены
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

    if (shiftJustChanged) {
      activeSlot.lunchTakenToday = false;
      triggerWorkerBreak(roleId, activeSlot, 'handover', CONFIG.STAFF_SHIFTS.HANDOVER_SEC);
      continue;
    }

    if (activeSlot.breakKind) {
      activeSlot.breakRemainingSec -= dtSec;
      if (activeSlot.breakRemainingSec <= 0) {
        activeSlot.breakKind = null;
        activeSlot.breakRemainingSec = 0;
        activeSlot.nextBreakInSec = randomRange(42, 75) * breakGapMult;
        emitEvent('staff_changed', { roleId, returned: true });
      }
      continue;
    }

    // Проверка на обед в середине смены (день ~13:00-14:30, ночь ~01:00-02:30; в свёрнутом парке реже)
    const inLunchWindow =
      currentShiftKey === 'day' ? hourFloat >= 13.0 && hourFloat <= 14.5 : hourFloat >= 1.0 && hourFloat <= 2.5;
    if (inLunchWindow && !activeSlot.lunchTakenToday) {
      activeSlot.lunchTakenToday = true;
      if (!isBg || Math.random() < CONFIG.NETWORK_SIM.BG_BREAK_MULT) {
        const bCfg = CONFIG.STAFF_SHIFTS.BREAKS.lunch;
        const baseDur = randomRange(bCfg.minSec, bCfg.maxSec);
        triggerWorkerBreak(roleId, activeSlot, 'lunch', Math.max(20, Math.round(baseDur * cafeBonuses.lunchMultiplier)));
        continue;
      }
    }

    // Регулярные короткие отлучки (перекур / туалет) — на 60% реже в свёрнутом городе
    activeSlot.nextBreakInSec = (activeSlot.nextBreakInSec ?? 55 * breakGapMult) - dtSec;
    if (activeSlot.nextBreakInSec <= 0) {
      const kind = Math.random() < 0.55 ? 'smoke' : 'restroom';
      const bCfg = CONFIG.STAFF_SHIFTS.BREAKS[kind];
      triggerWorkerBreak(roleId, activeSlot, kind, Math.round(randomRange(bCfg.minSec, bCfg.maxSec)));
      continue;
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
}

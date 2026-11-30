// js/buildings.js
// Управление спланированными 3D-зонами базы (навес парковки, АЗС/EV, мойка, СТО и 4 участка за забором) и персоналом постов

import { CONFIG } from './config.js';
import {
  getState,
  adjustMoney,
  pushFloatingFeedback,
  setActiveMiniGame,
  emitEvent
} from './state.js';
import { L, formatNumber } from './i18n.js';
import { hasResearch } from './tycoon.js';
import { hasCafeSupplies } from './market.js';
import { playSfx } from './audio.js';

let buildSoundAcc = 0;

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
      text: `${cfg.icon} ${L(cfg.ru, cfg.en)} — ${L('Ур.', 'Lvl')} ${z.level}!`,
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
  if (!z) return 0;
  return z.level || 0;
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

export function getStationSpeedMultiplier(zoneId) {
  const cfg = getZoneConfig(zoneId);
  const lvl = Math.max(1, getZoneLevel(zoneId));
  const baseMult = cfg?.speedMult?.[lvl] || 1.0;
  const techMult = hasResearch('fast_nozzles') ? 1.6 : 1.0;
  return baseMult * techMult;
}

export function getCafeBonuses() {
  const lvl = getZoneLevel('driver_cafe');
  if (lvl <= 0) {
    return { hasCafe: false, level: 0, restSpeedMultiplier: 1.0, salaryDiscountRatio: 0.0, stocked: false };
  }
  const stocked = hasCafeSupplies();
  return {
    hasCafe: true,
    stocked,
    level: lvl,
    restSpeedMultiplier: stocked ? (CONFIG.ZONES.driver_cafe.restSpeed[lvl] || 2.0) : 1.15,
    salaryDiscountRatio: stocked ? (CONFIG.ZONES.driver_cafe.salaryDisc[lvl] || 0.1) : 0.03
  };
}

export function isStationBroken(zoneId) {
  return Boolean(getState().zones?.[zoneId]?.isBroken);
}

export function recordStationUseAndMaybeBreak(zoneId) {
  const state = getState();
  const z = state.zones?.[zoneId];
  if (!z || z.isBroken || z.isConstructing) return false;
  if (!['fuel_station', 'car_wash', 'workshop'].includes(zoneId)) return false;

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
      text: `⚠️ ${L('Поломка поста:', 'Station breakdown:')} ${cfg ? L(cfg.ru, cfg.en) : zoneId}!`,
      subtext: L('Почините станцию в мини-игре', 'Repair station via mini-game'),
      color: '#ef4444'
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
    text: `✓ ${cfg ? L(cfg.ru, cfg.en) : zoneId} ${L('снова работает!', 'repaired!')}`,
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
  if (!cfg || !z) return 0;
  if (z.level >= cfg.maxLevel) return 0;

  // Для стартовых зон (startLevel=1) индекс апгрейда = z.level (1 -> costs[1]); для участков (startLevel=0) индекс = z.level (0 -> costs[0])
  const idx = cfg.startLevel === 1 ? z.level : z.level;
  return cfg.costs[idx] || 0;
}

export function getNextZoneBuildDuration(zoneId) {
  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  if (!cfg || !z) return 20;
  const idx = cfg.startLevel === 1 ? z.level : z.level;
  return cfg.buildSec[idx] || 22;
}

export function canUpgradeZone(zoneId) {
  const state = getState();
  const cfg = getZoneConfig(zoneId);
  const z = getZoneState(zoneId);
  if (!cfg || !z) return { ok: false, reason: L('Зона не найдена', 'Zone not found') };
  if (z.isConstructing) {
    return { ok: false, reason: L('Уже идёт стройка на этом участке', 'Construction in progress') };
  }
  if (z.level >= cfg.maxLevel) {
    return { ok: false, reason: L('Максимальный уровень', 'Max level reached') };
  }

  const cost = getNextZoneUpgradeCost(zoneId);
  if (state.money < cost) {
    return {
      ok: false,
      cost,
      reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`)
    };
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
    text: `🏗️ ${L(cfg.ru, cfg.en)} → ${L('Ур.', 'Lvl')} ${check.nextLevel}`,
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
      text: L('🏗️ Стройка завершена мгновенно!', '🏗️ Construction finished instantly!'),
      color: '#4ade80'
    });
  }
  return count;
}

// --- ПЕРСОНАЛ ПОСТОВ БАЗЫ (ЗАПРАВЩИК, МОЙЩИК, МЕХАНИК, ДИСПЕТЧЕР) ---

export function getStaffLevel(roleId) {
  return getState().staff[roleId]?.level || 0;
}

export function getBaseStaffHiredCount() {
  return Object.values(getState().staff).filter((s) => s.level >= 1).length;
}

export function getStaffUpgradeCost(roleId) {
  const cfg = CONFIG.STAFF_ROLES[roleId];
  const lvl = getStaffLevel(roleId);
  if (!cfg || lvl >= 3) return 0;
  return cfg.costs[lvl] || 0;
}

export function canUpgradeStaffRole(roleId) {
  const state = getState();
  const cfg = CONFIG.STAFF_ROLES[roleId];
  if (!cfg) return { ok: false, reason: L('Специалист не найден', 'Role not found') };
  const lvl = getStaffLevel(roleId);
  if (lvl >= 3) return { ok: false, reason: L('Макс. квалификация 3★', 'Max rank 3★') };

  const cost = getStaffUpgradeCost(roleId);
  if (state.money < cost) {
    return {
      ok: false,
      cost,
      reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`)
    };
  }
  return { ok: true, cost, nextLevel: lvl + 1, reason: '' };
}

export function upgradeStaffRole(roleId) {
  const check = canUpgradeStaffRole(roleId);
  if (!check.ok) return check;

  const state = getState();
  const cfg = CONFIG.STAFF_ROLES[roleId];
  adjustMoney(-check.cost, 'salaries', { staffRole: roleId, level: check.nextLevel });
  state.staff[roleId].level = check.nextLevel;

  playSfx('achievement');
  pushFloatingFeedback({
    text: `${cfg.icon} ${L(cfg.ru, cfg.en)} (${check.nextLevel}★)`,
    subtext: check.nextLevel === 1 ? L('Пост теперь работает автоматически!', 'Post is now automated!') : L('Скорость работы выросла!', 'Service speed increased!'),
    color: '#4ade80'
  });
  emitEvent('staff_changed', { roleId, level: check.nextLevel });
  return { ok: true, level: check.nextLevel };
}

export function calculateZonesValuation() {
  let total = 0;
  for (const z of Object.values(getState().zones)) {
    total += Math.round((z.investedCost || 0) * CONFIG.ECONOMY.ZONE_VALUATION_FACTOR);
  }
  return total;
}

export function tickBuildings(dtSec, dtGameHours) {
  const state = getState();

  // 1. Завершение строек и апгрейдов зон 3D-территории
  let anyConstructing = false;
  for (const z of Object.values(state.zones)) {
    if (!z.isConstructing) continue;
    anyConstructing = true;
    z.buildRemainingSec -= dtSec;
    if (z.buildRemainingSec <= 0) {
      completeZoneConstruction(z, state);
    }
  }

  if (anyConstructing) {
    buildSoundAcc += dtSec;
    if (buildSoundAcc >= 2.4) {
      buildSoundAcc = 0;
      playSfx('build_work');
    }
  } else {
    buildSoundAcc = 0;
  }

  // 2. Почасовая зарплата персонала базы
  if (dtGameHours > 0) {
    for (const [roleId, sObj] of Object.entries(state.staff)) {
      if (sObj.level <= 0) continue;
      const cfg = CONFIG.STAFF_ROLES[roleId];
      const hourly = cfg.hourlyWage * (1 + (sObj.level - 1) * 0.35) * (sObj.salaryBonusMult || 1.0);
      sObj.wageAcc = (sObj.wageAcc || 0) + hourly * dtGameHours;
      if (sObj.wageAcc >= 8) {
        const pay = Math.min(state.money, Math.floor(sObj.wageAcc));
        sObj.wageAcc -= Math.floor(sObj.wageAcc);
        if (pay > 0) {
          adjustMoney(-pay, 'salaries', { staffRole: roleId });
        }
      }
    }
  }
}

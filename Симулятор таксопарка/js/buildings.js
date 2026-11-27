// js/buildings.js
// Управление 8 слотами застройки территории, апгрейдами зданий до 3 уровня и расчётом бонусов услуг

import { CONFIG } from './config.js';
import {
  getState,
  adjustMoney,
  setBuildingSlot,
  updateBuildingSlot,
  unlockPermanentWinterTires,
  pushFloatingFeedback,
  emitEvent
} from './state.js';
import { playSfx } from './audio.js';

export function getBuildingConfig(type) {
  return CONFIG.BUILDINGS.TYPES[type] || null;
}

// Возвращает максимальный уровень готового (достроенного) здания указанного типа
export function getHighestActiveBuildingLevel(type) {
  const state = getState();
  let maxLevel = 0;
  for (const b of state.buildings) {
    if (!b || b.type !== type) continue;
    const effectiveLevel = b.isConstructing ? (b.level || 0) : b.level;
    if (effectiveLevel > maxLevel) {
      maxLevel = effectiveLevel;
    }
  }
  return maxLevel;
}

// Считает суммарное число постов обслуживания данного типа здания (несколько одинаковых зданий = параллельные боксы)
export function getServiceBaysCapacity(type) {
  const state = getState();
  let bays = 0;
  for (const b of state.buildings) {
    if (!b || b.type !== type) continue;
    const activeLvl = b.isConstructing ? (b.level || 0) : b.level;
    if (activeLvl >= 1) {
      bays += activeLvl === 3 ? 2 : 1;
    }
  }
  return bays;
}

export function getActiveServiceTasksCountForBuilding(buildingType) {
  const state = getState();
  let count = 0;
  for (const car of state.cars) {
    if ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask) {
      const srvCfg = CONFIG.SERVICES[car.serviceTask.type];
      if (srvCfg && srvCfg.buildingType === buildingType && car.serviceTask.usedOwnBuilding) {
        count += 1;
      }
    }
  }
  return count;
}

// Расчёт стоимости и длительности сервисной услуги (своя база или внешний подрядчик)
export function calculateServiceTerms(serviceType, { fuelMissingRatio = 1, includeTireSetPurchase = false } = {}) {
  const srv = CONFIG.SERVICES[serviceType];
  if (!srv) {
    return { cost: 0, durationSec: 10, usedOwnBuilding: false, discountPercent: 0, busyOwnBays: false };
  }

  const buildingType = srv.buildingType;
  const maxLvl = getHighestActiveBuildingLevel(buildingType);
  const totalBays = getServiceBaysCapacity(buildingType);
  const busyBays = getActiveServiceTasksCountForBuilding(buildingType);
  const hasFreeOwnBay = maxLvl >= 1 && busyBays < totalBays;

  let baseMoney = 0;
  if (serviceType === 'refuel') {
    baseMoney = Math.max(srv.minCost, Math.round(srv.baseCostFull * fuelMissingRatio));
  } else {
    baseMoney = srv.baseCost;
  }

  let extraSetCost = 0;
  if (serviceType === 'tire_change' && includeTireSetPurchase) {
    extraSetCost = srv.tireSetCost;
  }

  if (hasFreeOwnBay) {
    const discount = CONFIG.BUILDINGS.LEVEL_DISCOUNTS[maxLvl] || 0.5;
    const speedMult = CONFIG.BUILDINGS.LEVEL_SPEED_MULTIPLIERS[maxLvl] || 1.0;
    const discountedServiceCost = Math.round(baseMoney * (1 - discount));
    const discountedSetCost = Math.round(extraSetCost * (1 - discount * 0.5));
    const durationSec = Math.max(4, Math.round((srv.baseDurationSec / speedMult) * 10) / 10);

    return {
      cost: discountedServiceCost + discountedSetCost,
      durationSec,
      usedOwnBuilding: true,
      buildingLevel: maxLvl,
      discountPercent: Math.round(discount * 100),
      busyOwnBays: false
    };
  }

  return {
    cost: Math.round(baseMoney + extraSetCost),
    durationSec: Math.round(srv.baseDurationSec * CONFIG.SERVICES.CONTRACTOR_TIME_MULTIPLIER),
    usedOwnBuilding: false,
    buildingLevel: 0,
    discountPercent: 0,
    busyOwnBays: maxLvl >= 1 && busyBays >= totalBays
  };
}

export function getCafeBonuses() {
  const lvl = getHighestActiveBuildingLevel('driver_cafe');
  if (lvl <= 0) {
    return {
      hasCafe: false,
      level: 0,
      restSpeedMultiplier: 1.0,
      salaryDiscountRatio: 0.0
    };
  }
  return {
    hasCafe: true,
    level: lvl,
    restSpeedMultiplier: CONFIG.BUILDINGS.CAFE_REST_SPEED_BY_LEVEL[lvl] || 2.0,
    salaryDiscountRatio: CONFIG.BUILDINGS.CAFE_SALARY_DISCOUNT_BY_LEVEL[lvl] || 0.10
  };
}

export function hasWorkshopDiagnostic() {
  return getHighestActiveBuildingLevel('workshop') >= 1;
}

export function hasTireShopBuilt() {
  return getHighestActiveBuildingLevel('tire_shop') >= 1;
}

export function getBuildCost(type) {
  const cfg = getBuildingConfig(type);
  return cfg ? cfg.baseCost : 0;
}

export function getUpgradeCost(slotBuilding) {
  if (!slotBuilding) return 0;
  const cfg = getBuildingConfig(slotBuilding.type);
  if (!cfg) return 0;
  const nextLevel = slotBuilding.level + 1;
  if (nextLevel > CONFIG.BUILDINGS.MAX_LEVEL) return 0;
  const factor = CONFIG.BUILDINGS.UPGRADE_COST_FACTORS[nextLevel] || 1.0;
  return Math.round(cfg.baseCost * factor);
}

export function canStartBuildInSlot(slotIndex, type) {
  const state = getState();
  if (slotIndex < 0 || slotIndex >= CONFIG.INITIAL.BUILDING_SLOTS) {
    return { ok: false, reason: 'Некорректный слот территории' };
  }
  if (state.buildings[slotIndex] !== null) {
    return { ok: false, reason: 'Слот уже занят другим зданием' };
  }
  const cfg = getBuildingConfig(type);
  if (!cfg) {
    return { ok: false, reason: 'Неизвестный тип постройки' };
  }
  if (state.money < cfg.baseCost) {
    return { ok: false, reason: `Не хватает ${Math.round(cfg.baseCost - state.money).toLocaleString('ru-RU')} ₽` };
  }
  return { ok: true, reason: '' };
}

export function startBuildInSlot(slotIndex, type) {
  const check = canStartBuildInSlot(slotIndex, type);
  if (!check.ok) return check;

  const cfg = getBuildingConfig(type);
  adjustMoney(-cfg.baseCost, 'construction', { slotIndex, type, level: 1 });

  setBuildingSlot(slotIndex, {
    slotIndex,
    type,
    level: 0,
    targetLevel: 1,
    isConstructing: true,
    buildRemainingSec: cfg.buildDurationSec,
    buildTotalSec: cfg.buildDurationSec,
    investedCost: cfg.baseCost
  });

  playSfx('click');
  pushFloatingFeedback({
    text: `Стройка: ${cfg.name}`,
    subtext: `Слот #${slotIndex + 1}`,
    color: '#ffb74d'
  });

  return { ok: true, reason: '' };
}

export function canUpgradeSlot(slotIndex) {
  const state = getState();
  const b = state.buildings[slotIndex];
  if (!b) return { ok: false, reason: 'В слоте нет здания' };
  if (b.isConstructing) return { ok: false, reason: 'Строительные работы ещё не завершены' };
  if (b.level >= CONFIG.BUILDINGS.MAX_LEVEL) return { ok: false, reason: 'Достигнут максимальный 3-й уровень' };

  const cost = getUpgradeCost(b);
  if (state.money < cost) {
    return { ok: false, reason: `Не хватает ${Math.round(cost - state.money).toLocaleString('ru-RU')} ₽` };
  }
  return { ok: true, cost, reason: '' };
}

export function startUpgradeInSlot(slotIndex) {
  const check = canUpgradeSlot(slotIndex);
  if (!check.ok) return check;

  const state = getState();
  const b = state.buildings[slotIndex];
  const cfg = getBuildingConfig(b.type);
  const nextLevel = b.level + 1;
  const durationSec = Math.round(cfg.buildDurationSec * (0.85 + nextLevel * 0.25));

  adjustMoney(-check.cost, 'construction', { slotIndex, type: b.type, level: nextLevel });

  updateBuildingSlot(slotIndex, (slot) => {
    slot.targetLevel = nextLevel;
    slot.isConstructing = true;
    slot.buildRemainingSec = durationSec;
    slot.buildTotalSec = durationSec;
    slot.investedCost = (slot.investedCost || 0) + check.cost;
  });

  playSfx('click');
  pushFloatingFeedback({
    text: `Улучшение до ур. ${nextLevel}`,
    subtext: cfg.name,
    color: '#4fc3f7'
  });

  return { ok: true, reason: '' };
}

export function demolishBuildingInSlot(slotIndex) {
  const state = getState();
  const b = state.buildings[slotIndex];
  if (!b) return { ok: false, reason: 'Слот уже пуст' };
  if (b.isConstructing) return { ok: false, reason: 'Дождитесь окончания стройки' };

  const cfg = getBuildingConfig(b.type);
  const refund = Math.round((b.investedCost || 0) * CONFIG.ECONOMY.DEMOLISH_REFUND_FACTOR);
  setBuildingSlot(slotIndex, null);
  if (refund > 0) {
    adjustMoney(refund, 'bonus', { reason: 'demolish', slotIndex });
  }
  playSfx('warning');
  pushFloatingFeedback({
    text: `Снос: +${refund.toLocaleString('ru-RU')} ₽`,
    subtext: cfg ? cfg.name : '',
    color: '#cfd8dc'
  });
  return { ok: true, refund };
}

// Ускорение всех активных строек на 50% за просмотр Rewarded Video
export function hasAnyActiveConstruction() {
  return getState().buildings.some((b) => Boolean(b && b.isConstructing && b.buildRemainingSec > 1));
}

export function applyAdSpeedupToConstructions() {
  const state = getState();
  let affected = 0;
  for (let i = 0; i < state.buildings.length; i += 1) {
    const b = state.buildings[i];
    if (b && b.isConstructing && b.buildRemainingSec > 0) {
      updateBuildingSlot(i, (slot) => {
        slot.buildRemainingSec = Math.max(
          0.5,
          slot.buildRemainingSec * (1 - CONFIG.PROGRESSION.REWARDED_AD.BUILD_SPEEDUP_FACTOR)
        );
      });
      affected += 1;
    }
  }
  if (affected > 0) {
    emitEvent('buildings_changed', { speedup: true });
    pushFloatingFeedback({
      text: 'Стройка ускорена на 50%!',
      subtext: `Ускорено объектов: ${affected}`,
      color: '#ffd54f'
    });
  }
  return affected;
}

export function tickBuildings(dtSec) {
  const state = getState();
  for (let i = 0; i < state.buildings.length; i += 1) {
    const b = state.buildings[i];
    if (!b || !b.isConstructing) continue;

    const nextRem = b.buildRemainingSec - dtSec;
    if (nextRem <= 0) {
      const cfg = getBuildingConfig(b.type);
      const finishedLevel = b.targetLevel || 1;
      updateBuildingSlot(i, (slot) => {
        slot.level = finishedLevel;
        slot.isConstructing = false;
        slot.buildRemainingSec = 0;
      });

      // Если построили Автомастерскую — все скрытые дефекты текущих б/у машин парка выявляются бесплатно
      if (b.type === 'workshop') {
        for (const car of state.cars) {
          car.defectRevealed = true;
        }
      }
      // Если построили Шиномонтаж и уже покупали зимнюю резину хотя бы одной машине — закрепляем комплект навсегда
      if (b.type === 'tire_shop') {
        const anyWinter = state.cars.some((c) => c.ownedTireSets?.winter || c.tires.type === 'winter');
        if (anyWinter && !state.permanentWinterTiresUnlocked) {
          unlockPermanentWinterTires();
        }
      }

      playSfx('service_done');
      pushFloatingFeedback({
        text: `${cfg ? cfg.name : 'Здание'} готово! (Ур. ${finishedLevel})`,
        subtext: `Слот #${i + 1}`,
        color: '#81c784'
      });
      emitEvent('building_completed', { slotIndex: i, type: b.type, level: finishedLevel });
    } else {
      b.buildRemainingSec = nextRem;
    }
  }
}

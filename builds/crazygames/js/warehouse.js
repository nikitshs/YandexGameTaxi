// js/warehouse.js
// Склад 7 ресурсов базы, 3 уровня качества поставщиков, плавный расход зданий,
// ручная приёмка прибывших грузовиков снабжения (без бесконечного авто-подрядчика)

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  adjustMoney,
  pushFloatingFeedback,
  setPendingWaybill,
  getCityPriceScale,
  getParkRt,
  emitEvent
} from './state.js';
import { L, formatNumber, formatDecimal, getCurrencySymbol } from './i18n.js';
import { playSfx } from './audio.js';
import {
  getMarketResourceMultiplier,
  getMarketResourceUnitCost
} from './market.js';

function getCityResourceTierMult() {
  return 1 + (getCityPriceScale() - 1) * 0.35;
}

export function getResourceConfig(resId) {
  return CONFIG.WAREHOUSE.RESOURCES[resId] || null;
}

export function getSupplierTierConfig(tierId = null) {
  const chosen = tierId || getState().plotOps?.selectedSupplierTier || 'standard';
  return CONFIG.WAREHOUSE.SUPPLIER_TIERS[chosen] || CONFIG.WAREHOUSE.SUPPLIER_TIERS.standard;
}

export function setSelectedSupplierTier(tierId) {
  if (!CONFIG.WAREHOUSE.SUPPLIER_TIERS[tierId]) return;
  getState().plotOps.selectedSupplierTier = tierId;
  emitEvent('warehouse_changed', getState().warehouse);
}

export function getWarehouseStorageLevel(resId) {
  return Math.max(1, Number(getState().warehouse.levels?.[resId]) || 1);
}

export function getResourceQualityScore(resId) {
  return clamp(Number(getState().warehouse.quality?.[resId]) || 1.0, 0.72, 1.25);
}

export function getWarehouseUpgradeCost(resId) {
  const up = CONFIG.WAREHOUSE.STORAGE_UPGRADES;
  const lvl = getWarehouseStorageLevel(resId);
  if (lvl >= up.MAX_LEVEL) return 0;
  const base = up.BASE_COSTS[resId] || 20000;
  return Math.round((base * Math.pow(up.COST_MULT, lvl - 1) * getCityPriceScale()) / 500) * 500;
}

export function upgradeWarehouseStorage(resId) {
  const state = getState();
  const cfg = getResourceConfig(resId);
  const up = CONFIG.WAREHOUSE.STORAGE_UPGRADES;
  if (!cfg) return { ok: false, reason: L('Ресурс не найден', 'Resource not found') };
  const lvl = getWarehouseStorageLevel(resId);
  if (lvl >= up.MAX_LEVEL) {
    return { ok: false, reason: L('Максимальный уровень склада', 'Max storage level') };
  }
  const cost = getWarehouseUpgradeCost(resId);
  if (state.money < cost) {
    return { ok: false, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cost)}`) };
  }

  adjustMoney(-cost, 'construction', { warehouseUpgrade: resId, level: lvl + 1 });
  state.warehouse.levels = state.warehouse.levels || {};
  state.warehouse.levels[resId] = lvl + 1;
  playSfx('service_done');
  pushFloatingFeedback({
    text: `${L('Склад расширен', 'Storage upgraded')} (${L('Ур.', 'Lvl')} ${lvl + 1})`,
    subtext: `−${getCurrencySymbol()}${formatNumber(cost)}`,
    color: '#4ade80'
  });
  emitEvent('warehouse_changed', state.warehouse);
  return { ok: true, level: lvl + 1, cost };
}

export function getResourceCapacity(resId) {
  const state = getState();
  const cfg = getResourceConfig(resId);
  if (!cfg) return 100;

  const depotLvl = state.zones.logistics_depot?.level || 0;
  const cargoLvl = state.zones.cargo_hub?.level || 0;
  const depotMult = (CONFIG.ZONES.logistics_depot.capMult[depotLvl] || 1.0) * (CONFIG.ZONES.cargo_hub?.capMult?.[cargoLvl] || 1.0);
  const storageLvl = getWarehouseStorageLevel(resId);
  const storageMult = CONFIG.WAREHOUSE.STORAGE_UPGRADES.CAPACITY_MULTS[storageLvl] || 1.0;

  let extra = 0;
  if (resId === 'fuel') {
    const fuelLvl = state.zones.fuel_station?.level || 1;
    if (fuelLvl === 2) extra += 600;
    if (fuelLvl >= 3) extra += 1800;
  } else if (resId === 'energy') {
    const fuelLvl = state.zones.fuel_station?.level || 1;
    if (fuelLvl >= 3) extra += 500;
  }

  return Math.round((cfg.baseCap + extra) * depotMult * storageMult);
}

export function getResourceStock(resId) {
  return Math.max(0, Number(getState().warehouse.stock[resId]) || 0);
}

export function getPendingDeliveryAmount(resId) {
  const deliveries = getState().warehouse.deliveries || [];
  return deliveries
    .filter((d) => d.resourceId === resId)
    .reduce((sum, d) => sum + d.amount, 0);
}

export function getAwaitingReceiveDeliveries() {
  return (getState().warehouse.deliveries || []).filter((d) => d.status === 'awaiting_receive');
}

export function getWholesaleDiscountRatio() {
  return getState().research.bulk_contracts ? 0.18 : 0.0;
}

export function previewSupplyOrder(resId, batchId = 'medium', tierId = null) {
  const state = getState();
  const cfg = getResourceConfig(resId);
  const batch = CONFIG.WAREHOUSE.BATCHES.find((b) => b.id === batchId) || CONFIG.WAREHOUSE.BATCHES[1];
  const tier = getSupplierTierConfig(tierId);
  if (!cfg) return { ok: false, reason: L('Ресурс не найден', 'Resource not found') };

  const cap = getResourceCapacity(resId);
  const current = getResourceStock(resId);
  const inTransit = getPendingDeliveryAmount(resId);
  const freeSpace = Math.max(0, Math.round((cap - current - inTransit) * 10) / 10);

  if (freeSpace < 1) {
    return {
      ok: false,
      amount: 0,
      cost: 0,
      reason: L('Склад уже полон (или едет доставка)', 'Storage full (or truck waiting)')
    };
  }

  const rawWanted = batch.id === 'full' ? freeSpace : Math.ceil(cap * batch.fillRatio);
  const amount = Math.round(clamp(rawWanted, 1, freeSpace) * 10) / 10;

  const researchDisc = getWholesaleDiscountRatio();
  const marketUnit = getMarketResourceUnitCost(resId) * getCityResourceTierMult();
  const unitPrice = marketUnit * tier.costMult * (1 - batch.discount) * (1 - researchDisc);
  const cost = Math.max(60, Math.round(amount * unitPrice));
  const marketMult = getMarketResourceMultiplier(resId);

  const towingLvl = state.zones.towing_depot?.level || 0;
  const towMult = CONFIG.ZONES.towing_depot.deliverySpeedMult[towingLvl] || 1.0;
  const autoLogMult = state.research.auto_logistics ? 0.85 : 1.0;
  const deliverySec = Math.max(6, Math.round(batch.deliverySec * tier.deliveryMult * towMult * autoLogMult));

  if (state.money < cost) {
    return {
      ok: false,
      amount,
      cost,
      unitPrice: Math.round(unitPrice),
      marketMult,
      deliverySec,
      tierId: tier.id,
      reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cost)}`)
    };
  }

  return {
    ok: true,
    amount,
    cost,
    unitPrice: Math.round(unitPrice),
    marketMult,
    deliverySec,
    tierId: tier.id,
    reason: ''
  };
}

export function placeSupplyOrder(resId, batchId = 'medium', tierId = null, { silent = false } = {}) {
  const check = previewSupplyOrder(resId, batchId, tierId);
  if (!check.ok) return check;

  const state = getState();
  const cfg = getResourceConfig(resId);
  const category = resId === 'fuel' || resId === 'energy' ? 'fuel' : 'consumables';

  adjustMoney(-check.cost, category, { resId, amount: check.amount, tierId: check.tierId });

  const hasActiveOrDepartingTruck =
    state.warehouse.deliveries.some((d) => d.status === 'in_transit' || d.status === 'awaiting_receive');

  const delivery = {
    id: generateId('dlv'),
    resourceId: resId,
    tierId: check.tierId,
    isTanker: resId === 'fuel' || resId === 'oil',
    amount: check.amount,
    cost: check.cost,
    remainingSec: check.deliverySec,
    totalSec: check.deliverySec,
    status: hasActiveOrDepartingTruck ? 'queued' : 'in_transit' // queued | in_transit | awaiting_receive
  };

  state.warehouse.deliveries.push(delivery);
  state.lifetimeStats.supplyOrdersPlaced = (state.lifetimeStats.supplyOrdersPlaced || 0) + 1;

  if (!silent) {
    playSfx('horn');
    pushFloatingFeedback({
      text: hasActiveOrDepartingTruck
        ? `${L('В очереди на доставку:', 'Queued delivery:')} +${formatDecimal(check.amount, 1)} ${L(cfg.unitRu, cfg.unitEn)}`
        : `${L('Выехал снабженец:', 'Supply truck dispatched:')} +${formatDecimal(check.amount, 1)} ${L(cfg.unitRu, cfg.unitEn)}`,
      subtext: hasActiveOrDepartingTruck
        ? L('Приедет после отъезда текущего грузовика', 'Dispatches after current truck departs')
        : `−${getCurrencySymbol()}${formatNumber(check.cost)}`,
      color: '#38bdf8'
    });
  }

  emitEvent('warehouse_changed', state.warehouse);
  return { ok: true, delivery, cost: check.cost };
}

// Ручная приёмка груза и подписание накладной (обязательно против AFK)
export function openWaybillModal(deliveryId) {
  const d = (getState().warehouse.deliveries || []).find((x) => x.id === deliveryId && x.status === 'awaiting_receive');
  if (!d) return false;
  setPendingWaybill(d.id);
  playSfx('click');
  return true;
}

export function confirmReceiveDelivery(deliveryId) {
  const state = getState();
  const idx = (state.warehouse.deliveries || []).findIndex((d) => d.id === deliveryId);
  if (idx === -1) return { ok: false, reason: L('Накладная не найдена', 'Waybill not found') };

  const d = state.warehouse.deliveries[idx];
  state.warehouse.deliveries.splice(idx, 1);

  const rt = getParkRt();
  rt.truckDepartingSec = 0; // No 7s blocking pause between supply trucks

  const cap = getResourceCapacity(d.resourceId);
  const prevStock = getResourceStock(d.resourceId);
  const nextStock = Math.min(cap, Math.round((prevStock + d.amount) * 100) / 100);
  const added = Math.max(0, nextStock - prevStock);

  const tierCfg = getSupplierTierConfig(d.tierId || 'standard');
  const prevQuality = getResourceQualityScore(d.resourceId);
  const blendedQuality = (prevStock * prevQuality + added * tierCfg.qualityScore) / Math.max(0.1, prevStock + added);

  state.warehouse.stock[d.resourceId] = nextStock;
  state.warehouse.quality = state.warehouse.quality || {};
  state.warehouse.quality[d.resourceId] = Math.round(clamp(blendedQuality, 0.72, 1.25) * 100) / 100;
  if (state.warehouse.lowAlertSent) state.warehouse.lowAlertSent[d.resourceId] = false;

  if (state.runtime.pendingWaybillId === deliveryId) {
    setPendingWaybill(null);
  }

  const cfg = getResourceConfig(d.resourceId);
  playSfx('service_done');
  pushFloatingFeedback({
    text: `+${formatDecimal(added, 1)} ${L(cfg.unitRu, cfg.unitEn)} ${L('принято на склад!', 'received!')}`,
    subtext: L(cfg.ru, cfg.en),
    color: '#4ade80',
    worldPos: { x: -12, y: 0, z: -6 }
  });
  emitEvent('warehouse_changed', state.warehouse);
  return { ok: true, added, resourceId: d.resourceId };
}

// Строгое списание со склада: если ресурса не хватает, возвращает shortage > 0 (никакой авто-покупки подрядчиком)
export function tryConsumeWarehouseResource(resId, neededAmount) {
  const state = getState();
  const cfg = getResourceConfig(resId);
  if (!cfg || neededAmount <= 0) {
    return { consumed: 0, shortage: 0, quality: 1.0 };
  }

  const available = getResourceStock(resId);
  const consumed = Math.min(available, neededAmount);
  const shortage = Math.max(0, neededAmount - consumed);
  const nextVal = Math.max(0, Math.round((available - consumed) * 100) / 100);
  state.warehouse.stock[resId] = nextVal;

  if (Math.floor(available) !== Math.floor(nextVal) || (nextVal === 0 && available > 0) || shortage > 0) {
    emitEvent('warehouse_changed', state.warehouse);
  }
  return {
    consumed,
    shortage,
    quality: getResourceQualityScore(resId)
  };
}

export function sellDepotSurplus(resId, ratio = 0.5) {
  const state = getState();
  if ((state.zones.logistics_depot?.level || 0) < 1) {
    return { ok: false, reason: L('Сначала постройте Склад и СЭС', 'Build Logistics Depot first') };
  }
  if (resId !== 'fuel' && resId !== 'energy') {
    return { ok: false, reason: L('На биржу продаются только топливо и EV', 'Only fuel and EV energy can be sold') };
  }
  const stock = getResourceStock(resId);
  const amount = Math.floor(stock * clamp(ratio, 0.1, 0.9));
  if (amount < 15) {
    return { ok: false, reason: L('Недостаточно излишков на складе', 'Not enough surplus in stock') };
  }

  const unitMarket = getMarketResourceUnitCost(resId);
  const payout = Math.max(100, Math.round(amount * unitMarket * CONFIG.PLOT_OPS.DEPOT_SELL_FACTOR));
  state.warehouse.stock[resId] = Math.round((stock - amount) * 10) / 10;
  adjustMoney(payout, 'bonus', { reason: 'depot_surplus_sale', resId, amount });

  const cfg = getResourceConfig(resId);
  playSfx('cash');
  pushFloatingFeedback({
    text: `+${getCurrencySymbol()}${formatNumber(payout)}`,
    subtext: `${L('Биржа:', 'Market sale:')} −${formatNumber(amount)} ${L(cfg.unitRu, cfg.unitEn)}`,
    color: '#4ade80'
  });
  emitEvent('warehouse_changed', state.warehouse);
  return { ok: true, amount, payout };
}

export function fillAllWarehouseToMax({ ratio = 1.0 } = {}) {
  const state = getState();
  for (const resId of Object.keys(CONFIG.WAREHOUSE.RESOURCES)) {
    const cap = getResourceCapacity(resId);
    if (ratio >= 1.0) {
      state.warehouse.stock[resId] = cap;
    } else {
      state.warehouse.stock[resId] = Math.min(cap, Math.round(getResourceStock(resId) + cap * ratio));
    }
  }
  emitEvent('warehouse_changed', state.warehouse);
}

export function previewRestockAllCost(groupFilter = null) {
  const state = getState();
  let totalCost = 0;
  let missingCount = 0;
  const discRatio = getWholesaleDiscountRatio();
  for (const res of Object.values(CONFIG.WAREHOUSE.RESOURCES)) {
    if (groupFilter && res.group !== groupFilter) continue;
    const cap = getResourceCapacity(res.id);
    const cur = getResourceStock(res.id);
    const need = Math.max(0, cap - cur);
    if (need > 0.5) {
      const unitCost = getMarketResourceUnitCost(res.id);
      totalCost += Math.round(need * unitCost * (1 - discRatio) * 0.92);
      missingCount += 1;
    }
  }
  const roundedCost = Math.max(0, totalCost);
  return {
    ok: missingCount > 0 && state.money >= roundedCost,
    totalCost: roundedCost,
    missingCount,
    orderCount: missingCount
  };
}

export function restockAllSuppliesInstant(groupFilter = null) {
  const state = getState();
  const { totalCost, missingCount } = previewRestockAllCost(groupFilter);
  if (missingCount === 0) {
    return { ok: false, reason: L('Запасы уже заполнены на 100%!', 'Supplies are already at full capacity!') };
  }
  if (state.money < totalCost) {
    return { ok: false, reason: L(`Нужно $${formatNumber(totalCost)} для пополнения`, `Need $${formatNumber(totalCost)} to restock`) };
  }
  if (totalCost > 0) adjustMoney(-totalCost, 'consumables', { reason: 'instant_restock_all', groupFilter });
  for (const res of Object.values(CONFIG.WAREHOUSE.RESOURCES)) {
    if (groupFilter && res.group !== groupFilter) continue;
    state.warehouse.stock[res.id] = getResourceCapacity(res.id);
    if (state.warehouse.lowAlertSent) state.warehouse.lowAlertSent[res.id] = false;
  }
  state.lifetimeStats.supplyOrdersPlaced = (state.lifetimeStats.supplyOrdersPlaced || 0) + 1;
  playSfx('cash');
  pushFloatingFeedback({
    text: L(`Пополнено! −$${formatNumber(totalCost)}`, `Restocked! −$${formatNumber(totalCost)}`),
    subtext: L('Все резервуары заполнены на 100%', 'All bays topped up to 100%'),
    color: '#4ade80'
  });
  emitEvent('warehouse_changed', state.warehouse);
  return { ok: true, totalCost, orderedCount: missingCount };
}

export function calculateWarehouseValuation() {
  let sum = 0;
  for (const resId of Object.keys(CONFIG.WAREHOUSE.RESOURCES)) {
    sum += getResourceStock(resId) * getMarketResourceUnitCost(resId);
  }
  return Math.round(sum);
}

export function tickWarehouse(dtSec, dtGameHours) {
  const state = getState();
  const rt = getParkRt();

  // 1. Солнечная генерация СЭС и городских EV-хабов днём
  const depotLvl = state.zones.logistics_depot?.level || 0;
  const evHubLvl = state.zones.ev_supercharger?.level || 0;
  const totalSolarRate =
    (depotLvl >= 1 ? CONFIG.ZONES.logistics_depot.solarKwhPerHour[depotLvl] || 0 : 0) +
    (evHubLvl >= 1 ? CONFIG.ZONES.ev_supercharger?.solarKwhPerHour?.[evHubLvl] || 0 : 0);
  if (totalSolarRate > 0 && dtGameHours > 0) {
    const hour = state.gameTime.minuteOfDay / 60;
    if (hour >= 7 && hour <= 19) {
      const kwhGain = totalSolarRate * dtGameHours;
      const cap = getResourceCapacity('energy');
      state.warehouse.stock.energy = Math.round(Math.min(cap, (state.warehouse.stock.energy || 0) + kwhGain) * 100) / 100;
    }
  }

  // 2. Медленный операционный расход расходников на работу самих зданий (аккумулируем раз в 1с)
  if (dtGameHours > 0) {
    rt.buildingDrainHoursAcc = (rt.buildingDrainHoursAcc || 0) + dtGameHours;
    rt.buildingDrainRealAcc = (rt.buildingDrainRealAcc || 0) + dtSec;
    if (rt.buildingDrainRealAcc >= 1.0) {
      const flushHours = rt.buildingDrainHoursAcc;
      rt.buildingDrainHoursAcc = 0;
      rt.buildingDrainRealAcc = 0;
      const drain = CONFIG.WAREHOUSE.BUILDING_HOURLY_DRAIN;
      let builtCount = 0;
      for (const z of Object.values(state.zones)) {
        if ((z.level || 0) >= 1 && !z.isConstructing) builtCount += 1;
      }
      if (builtCount > 0) {
        tryConsumeWarehouseResource('energy', builtCount * drain.energyPerActiveBuilding * flushHours * 0.85);
      }
      if ((state.zones.driver_cafe?.level || 0) >= 1 && state.drivers.length > 0) {
        tryConsumeWarehouseResource('provisions', Math.max(0.4, state.drivers.length * 0.35) * drain.provisionsPerCafeHour * flushHours);
      }
      if ((state.zones.workshop?.level || 0) >= 1) {
        tryConsumeWarehouseResource('oil', drain.oilPerWorkshopHour * flushHours);
      }
    }
  }

  // 3. Очередь грузовиков снабжения с авто-разгрузкой (без 7с блокировки)
  rt.truckDepartingSec = 0;

  const deliveries = state.warehouse.deliveries;
  let activeTruck = deliveries.find((d) => d.status === 'awaiting_receive' || d.status === 'in_transit');

  if (activeTruck && activeTruck.status === 'awaiting_receive') {
    confirmReceiveDelivery(activeTruck.id);
    activeTruck = null;
  }
  if (!activeTruck) {
    const nextQueued = deliveries.find((d) => d.status === 'queued');
    if (nextQueued) {
      nextQueued.status = 'in_transit';
      activeTruck = nextQueued;
      emitEvent('warehouse_changed', state.warehouse);
    }
  }

  // Optional auto-restock contractor (enabled by player toggle once Day 3+ unlocked)
  if (state.warehouse.autoRestock && dtSec > 0) {
    rt.autoRestockAcc = (rt.autoRestockAcc || 0) + dtSec;
    if (rt.autoRestockAcc >= 8.0) {
      rt.autoRestockAcc = 0;
      for (const resId of Object.keys(CONFIG.WAREHOUSE.RESOURCES)) {
        const ratio = getResourceStock(resId) / Math.max(1, getResourceCapacity(resId));
        if (ratio < 0.28 && !deliveries.some((d) => d.resourceId === resId)) {
          placeSupplyOrder(resId, 'medium', 'standard', { silent: true });
          break;
        }
      }
    }
  }

  if (activeTruck && activeTruck.status === 'in_transit') {
    activeTruck.remainingSec -= dtSec;
    if (activeTruck.remainingSec <= 0) {
      activeTruck.remainingSec = 0;
      confirmReceiveDelivery(activeTruck.id);
    }
  }

  // 4. Предупреждение о низком остатке (особенно при исследовании auto_logistics)
  rt.lowStockAlertAcc = (rt.lowStockAlertAcc || 0) + dtSec;
  if (rt.lowStockAlertAcc >= 4.0) {
    rt.lowStockAlertAcc = 0;
    const threshold = state.research.auto_logistics ? 0.30 : 0.15;
    state.warehouse.lowAlertSent = state.warehouse.lowAlertSent || {};
    for (const resId of Object.keys(CONFIG.WAREHOUSE.RESOURCES)) {
      const cap = getResourceCapacity(resId);
      const ratio = getResourceStock(resId) / Math.max(1, cap);
      if (ratio < threshold && !state.warehouse.lowAlertSent[resId]) {
        state.warehouse.lowAlertSent[resId] = true;
        const cfg = getResourceConfig(resId);
        pushFloatingFeedback({
          text: `${L('Мало ресурса:', 'Low stock:')} ${L(cfg.ru, cfg.en)}!`,
          subtext: L('Закажите поставку в Снабжении', 'Order restock in Supply'),
          color: '#fbbf24',
          critical: ratio < 0.03
        });
      } else if (ratio >= threshold + 0.1) {
        state.warehouse.lowAlertSent[resId] = false;
      }
    }
  }
}

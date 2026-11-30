// js/warehouse.js
// Склад 5 ресурсов базы (Бензин, Заряд EV, Автохимия, Запчасти, Шины), доставка бензовозом/фургоном и солнечная генерация

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  adjustMoney,
  pushFloatingFeedback,
  emitEvent
} from './state.js';
import { L, formatNumber, formatDecimal } from './i18n.js';
import { playSfx } from './audio.js';
import {
  getMarketResourceMultiplier,
  getMarketResourceUnitCost,
  getMarketContractorUnitCost
} from './market.js';

let autoRestockCheckSec = 0;

export function getResourceConfig(resId) {
  return CONFIG.WAREHOUSE.RESOURCES[resId] || null;
}

export function getWarehouseStorageLevel(resId) {
  return Math.max(1, Number(getState().warehouse.levels?.[resId]) || 1);
}

export function getWarehouseUpgradeCost(resId) {
  const up = CONFIG.WAREHOUSE.STORAGE_UPGRADES;
  const lvl = getWarehouseStorageLevel(resId);
  if (lvl >= up.MAX_LEVEL) return 0;
  const base = up.BASE_COSTS[resId] || 15000;
  return Math.round(base * Math.pow(up.COST_MULT, lvl - 1));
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
    return { ok: false, reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`) };
  }

  adjustMoney(-cost, 'construction', { warehouseUpgrade: resId, level: lvl + 1 });
  state.warehouse.levels = state.warehouse.levels || {};
  state.warehouse.levels[resId] = lvl + 1;
  playSfx('service_done');
  pushFloatingFeedback({
    text: `${cfg.icon} ${L('Склад расширен', 'Storage upgraded')} (${L('Ур.', 'Lvl')} ${lvl + 1})`,
    subtext: `−${formatNumber(cost)} ₽`,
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
  const depotMult = CONFIG.ZONES.logistics_depot.capMult[depotLvl] || 1.0;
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

export function getWholesaleDiscountRatio() {
  const state = getState();
  return state.research.bulk_contracts ? 0.18 : 0.0;
}

export function previewSupplyOrder(resId, batchId = 'medium') {
  const state = getState();
  const cfg = getResourceConfig(resId);
  const batch = CONFIG.WAREHOUSE.BATCHES.find((b) => b.id === batchId) || CONFIG.WAREHOUSE.BATCHES[1];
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
      reason: L('Склад уже заполнен (или едет доставка)', 'Storage full (or truck in transit)')
    };
  }

  const rawWanted = batch.id === 'full' ? freeSpace : Math.ceil(cap * batch.fillRatio);
  const amount = Math.round(clamp(rawWanted, 1, freeSpace) * 10) / 10;

  const researchDisc = getWholesaleDiscountRatio();
  const marketUnit = getMarketResourceUnitCost(resId);
  const unitPrice = marketUnit * (1 - batch.discount) * (1 - researchDisc);
  const cost = Math.max(50, Math.round(amount * unitPrice));
  const marketMult = getMarketResourceMultiplier(resId);

  if (state.money < cost) {
    return {
      ok: false,
      amount,
      cost,
      unitPrice: marketUnit,
      marketMult,
      deliverySec: batch.deliverySec,
      reason: L(`Нужно ${formatNumber(cost)} ₽`, `Need ${formatNumber(cost)} ₽`)
    };
  }

  return {
    ok: true,
    amount,
    cost,
    unitPrice: marketUnit,
    marketMult,
    deliverySec: batch.deliverySec,
    reason: ''
  };
}

export function placeSupplyOrder(resId, batchId = 'medium', { silent = false } = {}) {
  const check = previewSupplyOrder(resId, batchId);
  if (!check.ok) return check;

  const state = getState();
  const cfg = getResourceConfig(resId);

  adjustMoney(-check.cost, resId === 'fuel' || resId === 'energy' ? 'fuel' : 'supplies', {
    resId,
    amount: check.amount
  });

  const delivery = {
    id: generateId('dlv'),
    resourceId: resId,
    isTanker: resId === 'fuel',
    amount: check.amount,
    remainingSec: check.deliverySec,
    totalSec: check.deliverySec
  };

  state.warehouse.deliveries.push(delivery);
  state.lifetimeStats.supplyOrdersPlaced = (state.lifetimeStats.supplyOrdersPlaced || 0) + 1;

  if (!silent) {
    playSfx('horn');
    pushFloatingFeedback({
      text: `${cfg.icon} ${L('Выехал снабженец', 'Supply truck dispatched')}: +${formatDecimal(check.amount, 1)} ${L(cfg.unitRu, cfg.unitEn)}`,
      subtext: `−${formatNumber(check.cost)} ₽`,
      color: '#38bdf8'
    });
  }

  emitEvent('warehouse_changed', state.warehouse);
  return { ok: true, delivery, cost: check.cost };
}

// Списывает ресурс со склада; если на складе не хватает — докупает недостачу у внешнего подрядчика по повышенной цене
export function consumeWarehouseResource(resId, neededAmount, moneyCategory = 'supplies') {
  const state = getState();
  const cfg = getResourceConfig(resId);
  if (!cfg || neededAmount <= 0) {
    return { fromStock: 0, fromContractor: 0, contractorCost: 0 };
  }

  const available = getResourceStock(resId);
  const fromStock = Math.min(available, neededAmount);
  const missing = Math.max(0, neededAmount - fromStock);

  state.warehouse.stock[resId] = Math.round((available - fromStock) * 10) / 10;

  let contractorCost = 0;
  if (missing > 0) {
    const rawContractor = Math.round(missing * getMarketContractorUnitCost(resId));
    contractorCost = Math.min(state.money, rawContractor);
    if (contractorCost > 0) {
      adjustMoney(-contractorCost, moneyCategory, { contractorFallback: true, resId });
    }
  }

  emitEvent('warehouse_changed', state.warehouse);
  return { fromStock, fromContractor: missing, contractorCost };
}

export function sellDepotSurplus(resId, ratio = 0.5) {
  const state = getState();
  if ((state.zones.logistics_depot?.level || 0) < 1) {
    return { ok: false, reason: L('Сначала постройте Склад и СЭС', 'Build Depot & Solar first') };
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
    text: `📈 +${formatNumber(payout)} ₽`,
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

export function calculateWarehouseValuation() {
  let sum = 0;
  for (const resId of Object.keys(CONFIG.WAREHOUSE.RESOURCES)) {
    sum += getResourceStock(resId) * getMarketResourceUnitCost(resId);
  }
  return Math.round(sum);
}

export function tickWarehouse(dtSec, dtGameHours) {
  const state = getState();

  // 1. Солнечная электростанция на участке «Склад и СЭС» бесплатно копит кВт·ч днём
  const depotLvl = state.zones.logistics_depot?.level || 0;
  if (depotLvl >= 1 && dtGameHours > 0) {
    const hour = state.gameTime.minuteOfDay / 60;
    if (hour >= 7 && hour <= 19) {
      const kwhGain = (CONFIG.ZONES.logistics_depot.solarKwhPerHour[depotLvl] || 0) * dtGameHours;
      const cap = getResourceCapacity('energy');
      state.warehouse.stock.energy = Math.round(Math.min(cap, (state.warehouse.stock.energy || 0) + kwhGain) * 10) / 10;
    }
  }

  // 2. Движение машин доставки (бензовоз и фургон)
  const deliveries = state.warehouse.deliveries;
  for (let i = deliveries.length - 1; i >= 0; i -= 1) {
    const d = deliveries[i];
    d.remainingSec -= dtSec;
    if (d.remainingSec <= 0) {
      deliveries.splice(i, 1);
      const cap = getResourceCapacity(d.resourceId);
      state.warehouse.stock[d.resourceId] = Math.min(
        cap,
        Math.round(((state.warehouse.stock[d.resourceId] || 0) + d.amount) * 10) / 10
      );
      const cfg = getResourceConfig(d.resourceId);
      playSfx('service_done');
      pushFloatingFeedback({
        text: `${cfg.icon} +${formatNumber(d.amount)} ${L(cfg.unitRu, cfg.unitEn)} ${L('на складе!', 'delivered!')}`,
        color: '#4ade80',
        worldPos: { x: -10.5, y: 0, z: -6.5 }
      });
      emitEvent('warehouse_changed', state.warehouse);
    }
  }

  // 3. Авто-логистика склада (если открыта технология auto_logistics)
  if (state.research.auto_logistics) {
    autoRestockCheckSec += dtSec;
    if (autoRestockCheckSec >= 3.0) {
      autoRestockCheckSec = 0;
      for (const resId of Object.keys(CONFIG.WAREHOUSE.RESOURCES)) {
        const cap = getResourceCapacity(resId);
        const total = getResourceStock(resId) + getPendingDeliveryAmount(resId);
        if (total / cap < 0.2) {
          placeSupplyOrder(resId, 'medium', { silent: true });
        }
      }
    }
  }
}

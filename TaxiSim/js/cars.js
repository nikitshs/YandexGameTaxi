// js/cars.js
// Автопарк, плавный посекундный расход ресурсов на постах (30->15с / 40->20с / 60->30с),
// отлучки персонала с ручной подменой, только Летние/Зимние шины и жёсткие 5 минут на СТО

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  generateLicensePlate,
  clamp,
  computeOverallCondition,
  getCarById,
  getCarDisplayName,
  getCityPriceScale,
  getCityFareScale,
  isBackgroundSim,
  getParkRt,
  addCar,
  removeCar,
  updateCar,
  setUsedCarMarket,
  removeUsedCarOffer,
  setActiveMiniGame,
  adjustMoney,
  pushFloatingFeedback,
  syncCurrentParkFromState,
  emitEvent
} from './state.js';
import { L, formatNumber, getCurrencySymbol } from './i18n.js';
import { getTotalGameHoursElapsed, getCurrentSeasonConfig } from './time.js';
import {
  getParkingCapacity,
  getHelipadCapacity,
  getServiceBayCapacity,
  getZoneLevel,
  getZoneState,
  getZoneConsumableMultiplier,
  getRoleServiceDurationSec,
  getActiveShiftStatus,
  getBreakReasonLabel,
  getShowroomDiscount,
  getCityUniqueBonuses,
  hasWorkshopDiagnostic,
  isStationBroken,
  recordStationUseAndMaybeBreak
} from './buildings.js';
import { tryConsumeWarehouseResource, getResourceStock, getResourceCapacity, getResourceQualityScore } from './warehouse.js';
import { hasResearch } from './tycoon.js';
import { playSfx } from './audio.js';

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function randomInt(min, max) {
  return Math.floor(randomRange(min, max + 1));
}

export function getCarClassConfig(carClass) {
  return CONFIG.CARS.CLASSES[carClass] || CONFIG.CARS.CLASSES.economy;
}

export function isElectricCar(car) {
  if (!car) return false;
  if (typeof car.isEv === 'boolean') return car.isEv;
  const tpl = CONFIG.CARS.CATALOG.find((m) => m.key === (car.modelKey || car.key));
  if (tpl && typeof tpl.isEv === 'boolean') return tpl.isEv;
  return Boolean(getCarClassConfig(car.class || car.carClass).isEv);
}

export function isExclusiveCar(carOrModel) {
  if (!carOrModel) return false;
  if (carOrModel.class === 'exclusive' || carOrModel.carClass === 'exclusive' || carOrModel.isExclusive || carOrModel.exclusiveTheme) return true;
  const key = carOrModel.modelKey || carOrModel.key;
  if (!key) return false;
  const tpl = CONFIG.CARS.CATALOG.find((m) => m.key === key);
  return Boolean(tpl && (tpl.carClass === 'exclusive' || tpl.exclusiveTheme));
}

export function getExclusivePool({ includeWheelOnly = false } = {}) {
  return (CONFIG.CARS.CATALOG || []).filter((m) =>
    includeWheelOnly
      ? (m.carClass === 'exclusive' || m.wheelOnly)
      : (m.carClass === 'exclusive' && !m.wheelOnly)
  );
}

export function getExclusiveTheme(carOrModel) {
  const fallback = { a: '#a855f7', b: '#ec4899', c: '#fbbf24', glow: 'rgba(168,85,247,0.55)' };
  if (!carOrModel) return fallback;
  if (carOrModel.exclusiveTheme) return carOrModel.exclusiveTheme;
  const key = typeof carOrModel === 'string' ? carOrModel : (carOrModel.modelKey || carOrModel.key);
  const tpl = key ? CONFIG.CARS.CATALOG.find((m) => m.key === key) : null;
  return tpl?.exclusiveTheme || fallback;
}

export function getExclusiveStars(carOrKey, s = getState()) {
  const key = typeof carOrKey === 'string' ? carOrKey : (carOrKey?.modelKey || carOrKey?.key);
  if (!key) return 1;
  const colStars = Number(s?.exclusiveCollection?.[key]?.stars) || 0;
  const carStars = typeof carOrKey === 'object' ? (Number(carOrKey?.stars) || 0) : 0;
  return clamp(Math.max(colStars, carStars, 1), 1, 3);
}

export function getExtraExclusiveCarsCount(s = getState()) {
  return (s.cars || []).filter((c) => !isHelicopter(c) && Boolean(c.ignoresBayLimit || isExclusiveCar(c))).length;
}

export function isHelicopter(carOrModel) {
  return Boolean(carOrModel && (carOrModel.class === 'heli' || carOrModel.carClass === 'heli'));
}

export function getGroundCarsCount(s = getState()) {
  return (s.cars || []).filter((c) => !isHelicopter(c) && !c.ignoresBayLimit && !isExclusiveCar(c)).length;
}

export function getHeliCarsCount(s = getState()) {
  return (s.cars || []).filter((c) => isHelicopter(c)).length;
}

export function getTireName(tireType) {
  const cfg = CONFIG.CARS.TIRES[tireType] || CONFIG.CARS.TIRES.summer;
  return L(cfg.ru, cfg.en);
}

export function getRequiredTireTypeForSeason(seasonIndex = getState().gameTime.seasonIndex) {
  return seasonIndex >= 2 ? 'winter' : 'summer';
}

export function calculateCarValuation(car) {
  if (!car) return 0;
  const conditionFactor = 0.35 + 0.65 * (car.condition / 100);
  const brokenFactor = car.isBroken ? 0.65 : 1.0;
  return Math.round(car.purchasePrice * CONFIG.CARS.DEPRECIATION_FACTOR_FOR_VALUATION * conditionFactor * brokenFactor);
}

export function evaluateTireSeasonFit(tireType, seasonIndex = getState().gameTime.seasonIndex) {
  const required = getRequiredTireTypeForSeason(seasonIndex);
  const cleanType = tireType === 'winter' ? 'winter' : 'summer';
  if (cleanType === required) {
    return {
      wrongSeason: false,
      requiredTire: required,
      wearMultiplier: 1.0,
      warningText: ''
    };
  }
  return {
    wrongSeason: true,
    requiredTire: required,
    wearMultiplier: CONFIG.CARS.THRESHOLDS.WRONG_SEASON_TIRE_WEAR_MULTIPLIER,
    warningText:
      required === 'winter'
        ? L('Нужны ЗИМНИЕ шины! Срочно переобуйте авто!', 'WINTER tires required! Swap immediately!')
        : L('Нужны ЛЕТНИЕ шины! Срочно переобуйте авто!', 'SUMMER tires required! Swap immediately!')
  };
}

export function countCarsWithWrongSeasonTires() {
  const state = getState();
  const req = getRequiredTireTypeForSeason(state.gameTime.seasonIndex);
  return state.cars.filter((c) => !isHelicopter(c) && c.tires?.type !== req).length;
}

export function checkCarReadyForTrip(car) {
  if (!car) return { ready: false, reason: L('Авто не найдено', 'Car not found') };
  const state = getState();
  if (state.upkeepHalted) {
    return { ready: false, reason: L('Парк остановлен из-за долга', 'Fleet halted due to unpaid upkeep') };
  }
  if (car.isBroken || car.accidentBreakdown) {
    return {
      ready: false,
      reason: car.accidentBreakdown
        ? L(`Ремонт после ДТП (${Math.ceil(car.accidentRepairSec || 0)}с)`, `Crash repair (${Math.ceil(car.accidentRepairSec || 0)}s)`)
        : L('Сломана — нужен пост СТО', 'Broken — needs Workshop')
    };
  }
  if (car.status === 'on_trip') return { ready: false, reason: L('Уже в рейсе', 'Already on a trip') };
  if (car.status === 'awaiting_manual') return { ready: false, reason: L('Ждёт обслуживания на посту', 'Waiting at service bay') };
  if (car.status === 'in_service' || car.status === 'in_repair') return { ready: false, reason: L('Обслуживается на посту', 'In service bay') };
  if (car.fuel <= 5) {
    return { ready: false, reason: isElectricCar(car) ? L('Разряжена батарея', 'Battery empty') : L('Пустой бак', 'Empty fuel tank') };
  }
  if (!isHelicopter(car) && car.tires.condition <= 4) return { ready: false, reason: L('Шины изношены', 'Tires worn out') };
  return { ready: true, reason: '' };
}

// --- ПОКУПКА И ПРОДАЖА АВТОМОБИЛЕЙ ---

export function generateUsedCarOffers() {
  const state = getState();
  const catalog = CONFIG.CARS.CATALOG.filter((c) => !c.shopHidden);
  const econPool = catalog.filter((c) => c.carClass === 'economy');
  const comfPool = catalog.filter((c) => c.carClass === 'comfort');
  const evPool = catalog.filter((c) => c.carClass === 'electro');
  const highPool = catalog.filter((c) => c.carClass === 'business' || c.carClass === 'electro');
  const needStarterEcon = !state.bank?.starterAutoLoanUsed || (state.cars?.length || 0) <= 2;
  const pools = needStarterEcon
    ? [econPool, econPool, comfPool, evPool]
    : [econPool, comfPool, evPool, highPool];
  const um = CONFIG.CARS.USED_MARKET;
  const workshopReveals = hasWorkshopDiagnostic();
  const disc = getShowroomDiscount();
  const offers = [];

  for (let i = 0; i < um.OFFERS_COUNT; i += 1) {
    const pool = pools[i] && pools[i].length > 0 ? pools[i] : catalog;
    const template = pool[randomInt(0, pool.length - 1)];
    const discount = randomRange(um.DISCOUNT_MIN, um.DISCOUNT_MAX);
    const wearAvg = randomRange(um.INITIAL_WEAR_MIN, um.INITIAL_WEAR_MAX);

    const engine = clamp(Math.round(100 - wearAvg + randomRange(-8, 8)), 28, 86);
    const suspension = clamp(Math.round(100 - wearAvg + randomRange(-8, 8)), 28, 86);
    const tireCondition = clamp(Math.round(100 - wearAvg + randomRange(-10, 10)), 30, 88);
    const condition = computeOverallCondition(engine, suspension, tireCondition);
    const mileage = randomInt(um.MILEAGE_MIN, um.MILEAGE_MAX);
    const hasHiddenDefect = Math.random() < um.HIDDEN_DEFECT_CHANCE;
    const priceScale = getCityPriceScale();
    const scaledNewPrice = Math.round((template.price * priceScale) / 1000) * 1000;
    const rawPrice = Math.round((scaledNewPrice * (1 - discount) * (1 - disc)) / 1000) * 1000;

    offers.push({
      id: generateId('used'),
      modelKey: template.key,
      name: `${template.ru} (б/у)`,
      nameEn: `${template.en} (Used)`,
      class: template.carClass,
      price: rawPrice,
      newPrice: scaledNewPrice,
      discountPercent: Math.round(discount * 100),
      condition,
      parts: { engine, suspension },
      tireType: getRequiredTireTypeForSeason(),
      tireCondition,
      mileage,
      hasHiddenDefect,
      defectRevealed: workshopReveals
    });
  }

  setUsedCarMarket(offers, getTotalGameHoursElapsed() + um.REFRESH_HOURS);
  return offers;
}

export function ensureUsedMarketPopulated() {
  const state = getState();
  const totalHours = getTotalGameHoursElapsed();
  if (state.usedCarMarket.offers.length === 0 || totalHours >= state.usedCarMarket.nextRefreshTotalHours) {
    generateUsedCarOffers();
  } else if (hasWorkshopDiagnostic()) {
    for (const o of state.usedCarMarket.offers) o.defectRevealed = true;
  }
}

export function getEffectiveNewCarPrice(basePrice) {
  return Math.round((basePrice * getCityPriceScale() * (1 - getShowroomDiscount())) / 500) * 500;
}

export function canBuyNewCar(catalogKey) {
  const state = getState();
  const item = CONFIG.CARS.CATALOG.find((c) => c.key === catalogKey);
  if (!item) return { ok: false, reason: L('Модель не найдена', 'Model not found') };
  if (item.shopHidden) {
    return {
      ok: false,
      reasonCode: 'exclusive_only',
      reason: item.wheelOnly
        ? L('Только из Колеса удачи', 'Lucky Wheel only')
        : L('Только Колесо удачи / День 7', 'Lucky Wheel / Day 7 only')
    };
  }
  if (isHelicopter(item)) {
    const heliLvl = getZoneLevel('heli_vip_pad');
    if (heliLvl < 1) {
      return {
        ok: false,
        reason: L('Сначала постройте VIP-площадку (Тир 5+)', 'Build VIP Helipad first (Tier 5+)')
      };
    }
    const hCap = getHelipadCapacity();
    const hCount = getHeliCarsCount();
    if (hCount >= hCap) {
      return {
        ok: false,
        reason: L(`Вертолётная площадка заполнена (${hCount}/${hCap}) — улучшите её`, `Helipad full (${hCount}/${hCap}) — upgrade pad`)
      };
    }
  } else {
    const cap = getParkingCapacity();
    const gCount = getGroundCarsCount();
    if (gCount >= cap) {
      return {
        ok: false,
        reasonCode: 'parking_full',
        reason: L(`Нет мест (${gCount}/${cap}) · Расширить`, `Full (${gCount}/${cap}) · Expand`)
      };
    }
  }
  const finalPrice = getEffectiveNewCarPrice(item.price);
  if (state.money < finalPrice) {
    return { ok: false, price: finalPrice, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(finalPrice)}`, `Need ${getCurrencySymbol()}${formatNumber(finalPrice)}`) };
  }
  return { ok: true, item, price: finalPrice, reason: '' };
}

export function buyNewCar(catalogKey) {
  const check = canBuyNewCar(catalogKey);
  if (!check.ok) return check;
  const { item, price } = check;
  const classCfg = getCarClassConfig(item.carClass);
  const seasonTire = getRequiredTireTypeForSeason();

  adjustMoney(-price, 'car_purchase', { modelKey: item.key, isUsed: false });

  const car = {
    id: generateId('car'),
    modelKey: item.key,
    name: item.ru,
    nameEn: item.en,
    plate: generateLicensePlate(),
    class: item.carClass,
    condition: 100,
    parts: { engine: 100, suspension: 100 },
    fuel: 100,
    cleanliness: 100,
    tires: { type: seasonTire, condition: 100 },
    ownedTireSets: { summer: seasonTire === 'summer', winter: seasonTire === 'winter' },
    mileage: 12,
    isUsed: false,
    isAutonomous: Boolean(item.isAutonomous),
    nitroUntilMs: 0,
    nitroCombo: 0,
    nitroLastTapMs: 0,
    hasHiddenDefect: false,
    defectRevealed: true,
    isBroken: false,
    tirePenaltyBreakdown: false,
    hardLockRealSec: 0,
    accidentBreakdown: false,
    accidentRepairSec: 0,
    brokenSinceMs: 0,
    status: 'idle',
    inCity: false,
    parkedAtHomeBay: true,
    serviceTask: null,
    purchasePrice: price,
    dailyUpkeep: classCfg.dailyUpkeep
  };

  addCar(car);
  emitEvent('car_bought', { car, isEv: isElectricCar(car), isHeli: isHelicopter(car) });
  pushFloatingFeedback({
    text: `${getCarDisplayName(car)}!`,
    subtext: L(classCfg.ru, classCfg.en),
    color: '#4ade80'
  });
  return { ok: true, car };
}

export function grantFreeCarByModelKey(catalogKey, { fallbackCash = 0, source = 'reward', ignoreLimit = false } = {}) {
  const item = CONFIG.CARS.CATALOG.find((c) => c.key === catalogKey);
  if (!item) return { ok: false, grantedCash: fallbackCash };
  const heli = isHelicopter(item);
  const ignoresLimit = Boolean(ignoreLimit || item.ignoresBayLimit || item.carClass === 'exclusive');
  const hasSlot = ignoresLimit
    ? true
    : heli
      ? getZoneLevel('heli_vip_pad') >= 1 && getHeliCarsCount() < getHelipadCapacity()
      : getGroundCarsCount() < getParkingCapacity();

  if (!hasSlot) {
    if (fallbackCash > 0) adjustMoney(fallbackCash, 'bonus', { reason: 'free_car_fallback', modelKey: catalogKey });
    return { ok: true, asCash: true, grantedCash: fallbackCash, car: null };
  }

  const classCfg = getCarClassConfig(item.carClass);
  const seasonTire = getRequiredTireTypeForSeason();
  const isExcl = Boolean(item.carClass === 'exclusive' || item.exclusiveTheme);
  const car = {
    id: generateId('car'),
    modelKey: item.key,
    name: item.ru,
    nameEn: item.en,
    plate: generateLicensePlate(),
    class: item.carClass,
    isEv: typeof item.isEv === 'boolean' ? item.isEv : Boolean(classCfg.isEv),
    isExclusive: isExcl,
    ignoresBayLimit: ignoresLimit,
    stars: isExcl ? 1 : 0,
    obtainedAt: Date.now(),
    obtainedSource: isExcl ? source : null,
    exclusiveTheme: item.exclusiveTheme || null,
    wheelOnly: Boolean(item.wheelOnly),
    condition: 100,
    parts: { engine: 100, suspension: 100 },
    fuel: 100,
    cleanliness: 100,
    tires: { type: seasonTire, condition: 100 },
    ownedTireSets: { summer: seasonTire === 'summer', winter: seasonTire === 'winter' },
    mileage: 0,
    isUsed: false,
    isAutonomous: Boolean(item.isAutonomous),
    nitroUntilMs: 0,
    nitroCombo: 0,
    nitroLastTapMs: 0,
    hasHiddenDefect: false,
    defectRevealed: true,
    isBroken: false,
    tirePenaltyBreakdown: false,
    hardLockRealSec: 0,
    accidentBreakdown: false,
    accidentRepairSec: 0,
    brokenSinceMs: 0,
    status: 'idle',
    inCity: false,
    parkedAtHomeBay: true,
    serviceTask: null,
    purchasePrice: item.price,
    dailyUpkeep: isExcl && item.carClass !== 'exclusive' ? Math.min(40, classCfg.dailyUpkeep) : classCfg.dailyUpkeep
  };
  addCar(car);
  return { ok: true, asCash: false, grantedCash: 0, car };
}

export function findExclusiveCarLocation(modelKey, s = getState()) {
  if (!modelKey) return null;
  const activeId = s.activeCityId || CONFIG.CITIES[0].id;
  const inActive = (s.cars || []).find((c) => c.modelKey === modelKey);
  if (inActive) return { cityId: activeId, car: inActive, isActiveCity: true };
  for (const [cityId, park] of Object.entries(s.parks || {})) {
    if (cityId === activeId) continue;
    const found = (park?.cars || []).find((c) => c.modelKey === modelKey);
    if (found) return { cityId, car: found, isActiveCity: false };
  }
  return null;
}

export function transferExclusiveCarToCity(carId, targetCityId) {
  const state = getState();
  syncCurrentParkFromState();
  const targetPark = state.parks?.[targetCityId];
  if (!targetPark) return { ok: false, reason: L('Город ещё не открыт', 'City not unlocked yet') };
  const activeId = state.activeCityId || CONFIG.CITIES[0].id;

  let fromCityId = null;
  let fromCars = null;
  let fromDrivers = null;
  let carIdx = -1;
  let car = null;
  for (const [cityId, park] of Object.entries(state.parks || {})) {
    const carsArr = cityId === activeId ? state.cars : (park?.cars || []);
    const idx = carsArr.findIndex((c) => c.id === carId);
    if (idx >= 0) {
      fromCityId = cityId;
      fromCars = carsArr;
      fromDrivers = cityId === activeId ? state.drivers : (park?.drivers || []);
      carIdx = idx;
      car = carsArr[idx];
      break;
    }
  }
  if (!car) return { ok: false, reason: L('Машина не найдена', 'Car not found') };
  const tpl = CONFIG.CARS.CATALOG.find((m) => m.key === car.modelKey);
  if (!isExclusiveCar(car) && !car.ignoresBayLimit && !tpl?.wheelOnly) {
    return { ok: false, reason: L('Переносить можно только эксклюзивные авто', 'Only exclusive cars can transfer cities') };
  }
  if (fromCityId === targetCityId) return { ok: true, fromCityId, toCityId: targetCityId, car };
  if (car.status === 'on_trip' || car.inCity || state.runtime.activeMiniGame?.carId === car.id) {
    return { ok: false, reason: L('Сначала завершите текущий рейс машины', 'Finish the car trip first') };
  }

  const targetCars = targetCityId === activeId ? state.cars : (targetPark.cars || (targetPark.cars = []));
  // Deduplicate any accidental copies of the same exclusive model across both parks
  for (let i = targetCars.length - 1; i >= 0; i -= 1) {
    if (targetCars[i].id === car.id || (car.modelKey && targetCars[i].modelKey === car.modelKey)) {
      if ((Number(targetCars[i].stars) || 1) > (Number(car.stars) || 1)) car.stars = targetCars[i].stars;
      targetCars.splice(i, 1);
    }
  }
  fromCars.splice(carIdx, 1);
  for (let i = fromCars.length - 1; i >= 0; i -= 1) {
    if (car.modelKey && fromCars[i].modelKey === car.modelKey) {
      if ((Number(fromCars[i].stars) || 1) > (Number(car.stars) || 1)) car.stars = fromCars[i].stars;
      fromCars.splice(i, 1);
    }
  }
  for (const d of fromDrivers || []) {
    if (d.assignedCarId === car.id) d.assignedCarId = null;
  }

  car.status = 'idle';
  car.inCity = false;
  car.parkedAtHomeBay = true;
  car.serviceTask = null;
  car.stars = Math.max(Number(car.stars) || 1, Number(state.exclusiveCollection?.[car.modelKey]?.stars) || 1);
  targetCars.push(car);
  syncCurrentParkFromState();
  emitEvent('cars_changed', { action: 'transfer_exclusive', carId: car.id, fromCityId, toCityId: targetCityId });
  emitEvent('staff_changed', { action: 'transfer_exclusive', cityId: fromCityId });
  return { ok: true, fromCityId, toCityId: targetCityId, car };
}

export function grantExclusiveDrop({ source = 'lucky_spin', forcedModelKey = null, compensationCash = 60000 } = {}) {
  const state = getState();
  if (!state.exclusiveCollection || typeof state.exclusiveCollection !== 'object') {
    state.exclusiveCollection = {};
  }
  const col = state.exclusiveCollection;
  const now = Date.now();
  const activeId = state.activeCityId || CONFIG.CITIES[0].id;

  const ensureSingleInstance = (tpl, stars) => {
    const loc = findExclusiveCarLocation(tpl.key, state);
    if (loc?.car) {
      loc.car.stars = Math.max(stars, Number(loc.car.stars) || 1);
      return { car: loc.car, cityId: loc.cityId };
    }
    const g = grantFreeCarByModelKey(tpl.key, { source, ignoreLimit: true });
    if (g.car) g.car.stars = stars;
    return { car: g.car, cityId: activeId };
  };

  if (forcedModelKey) {
    const tpl = CONFIG.CARS.CATALOG.find((m) => m.key === forcedModelKey);
    if (!tpl) return { ok: false, mode: 'none' };
    const existing = col[tpl.key];
    if (!existing) {
      col[tpl.key] = { stars: 1, obtainedAt: now, source };
      const inst = ensureSingleInstance(tpl, 1);
      emitEvent('exclusive_collection_changed', { key: tpl.key, stars: 1, mode: 'new' });
      return { ok: true, mode: 'new', model: tpl, car: inst.car, cityId: inst.cityId, stars: 1, source, cashCompensation: 0 };
    }
    if ((existing.stars || 1) < 3) {
      const nextStars = Math.min(3, (existing.stars || 1) + 1);
      existing.stars = nextStars;
      const inst = ensureSingleInstance(tpl, nextStars);
      emitEvent('exclusive_collection_changed', { key: tpl.key, stars: nextStars, mode: 'star_up' });
      return { ok: true, mode: 'star_up', model: tpl, car: inst.car, cityId: inst.cityId, stars: nextStars, source, cashCompensation: 0 };
    }
    const loc = findExclusiveCarLocation(tpl.key, state);
    if (compensationCash > 0) adjustMoney(compensationCash, 'bonus', { reason: 'exclusive_max_comp', modelKey: tpl.key });
    return { ok: true, mode: 'compensation', model: tpl, car: loc?.car || null, cityId: loc?.cityId || activeId, stars: 3, source, cashCompensation: compensationCash, boostMin: 15 };
  }

  const pool = getExclusivePool({ includeWheelOnly: false });
  if (!pool.length) return { ok: false, mode: 'none' };

  const unowned = pool.filter((m) => !col[m.key]);
  if (unowned.length > 0) {
    const picked = unowned[Math.floor(Math.random() * unowned.length)];
    col[picked.key] = { stars: 1, obtainedAt: now, source };
    const inst = ensureSingleInstance(picked, 1);
    emitEvent('exclusive_collection_changed', { key: picked.key, stars: 1, mode: 'new' });
    return { ok: true, mode: 'new', model: picked, car: inst.car, cityId: inst.cityId, stars: 1, source, cashCompensation: 0 };
  }

  const upgradable = pool.filter((m) => (col[m.key]?.stars || 1) < 3);
  if (upgradable.length > 0) {
    const picked = upgradable[Math.floor(Math.random() * upgradable.length)];
    const nextStars = Math.min(3, (col[picked.key].stars || 1) + 1);
    col[picked.key].stars = nextStars;
    const inst = ensureSingleInstance(picked, nextStars);
    emitEvent('exclusive_collection_changed', { key: picked.key, stars: nextStars, mode: 'star_up' });
    return { ok: true, mode: 'star_up', model: picked, car: inst.car, cityId: inst.cityId, stars: nextStars, source, cashCompensation: 0 };
  }

  const fallbackModel = pool[Math.floor(Math.random() * pool.length)];
  const loc = findExclusiveCarLocation(fallbackModel.key, state);
  if (compensationCash > 0) adjustMoney(compensationCash, 'bonus', { reason: 'exclusive_max_comp', modelKey: fallbackModel.key });
  return { ok: true, mode: 'compensation', model: fallbackModel, car: loc?.car || null, cityId: loc?.cityId || activeId, stars: 3, source, cashCompensation: compensationCash, boostMin: 15 };
}

export function canBuyUsedCar(offerId) {
  const state = getState();
  const offer = state.usedCarMarket.offers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: L('Уже продано', 'Offer expired') };
  const cap = getParkingCapacity();
  const gCount = getGroundCarsCount();
  if (gCount >= cap) {
    return { ok: false, reasonCode: 'parking_full', reason: L(`Нет мест (${gCount}/${cap}) · Расширить`, `Full (${gCount}/${cap}) · Expand`) };
  }
  if (state.money < offer.price) {
    return { ok: false, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(offer.price)}`, `Need ${getCurrencySymbol()}${formatNumber(offer.price)}`) };
  }
  return { ok: true, offer, reason: '' };
}

export function buyUsedCar(offerId) {
  const check = canBuyUsedCar(offerId);
  if (!check.ok) return check;
  const { offer } = check;
  const classCfg = getCarClassConfig(offer.class);
  const tType = offer.tireType === 'winter' ? 'winter' : 'summer';

  adjustMoney(-offer.price, 'car_purchase', { modelKey: offer.modelKey, isUsed: true });
  removeUsedCarOffer(offer.id);

  const car = {
    id: generateId('car'),
    modelKey: offer.modelKey,
    name: offer.name,
    nameEn: offer.nameEn,
    plate: generateLicensePlate(),
    class: offer.class,
    condition: offer.condition,
    parts: { engine: offer.parts.engine, suspension: offer.parts.suspension },
    fuel: randomInt(38, 76),
    cleanliness: randomInt(46, 82),
    tires: { type: tType, condition: offer.tireCondition },
    ownedTireSets: { summer: tType === 'summer', winter: tType === 'winter' },
    mileage: offer.mileage,
    isUsed: true,
    hasHiddenDefect: offer.hasHiddenDefect,
    defectRevealed: hasWorkshopDiagnostic() || offer.defectRevealed,
    isBroken: false,
    tirePenaltyBreakdown: false,
    hardLockRealSec: 0,
    accidentBreakdown: false,
    accidentRepairSec: 0,
    brokenSinceMs: 0,
    status: 'idle',
    inCity: false,
    parkedAtHomeBay: true,
    serviceTask: null,
    purchasePrice: offer.price,
    dailyUpkeep: classCfg.dailyUpkeep
  };

  addCar(car);
  emitEvent('car_bought', { car, isEv: isElectricCar(car), isHeli: isHelicopter(car), isUsed: true });
  pushFloatingFeedback({
    text: `${getCarDisplayName(car)}`,
    subtext: L('Покупка с пробегом', 'Used car acquired'),
    color: '#86efac'
  });
  return { ok: true, car };
}

export function canTakeStarterAutoLoan(offerId) {
  const state = getState();
  if (state.bank?.starterAutoLoanUsed || state.bank?.autoLoan?.active) {
    return { ok: false, reason: L('Стартовый автокредит уже использован', 'Starter auto loan already used') };
  }
  const offer = (state.usedCarMarket?.offers || []).find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: L('Уже продано', 'Offer expired') };
  const eligClass = CONFIG.BANK?.STARTER_AUTO_LOAN?.ELIGIBLE_CLASS || 'economy';
  if (offer.class !== eligClass) {
    return { ok: false, reason: L('Кредит действует только на авто Эконом', 'Loan is valid for Economy cars only') };
  }
  const cap = getParkingCapacity();
  const gCount = getGroundCarsCount();
  if (gCount >= cap) {
    return { ok: false, reasonCode: 'parking_full', reason: L(`Нет мест (${gCount}/${cap}) · Расширить`, `Full (${gCount}/${cap}) · Expand`) };
  }
  return { ok: true, offer, reason: '' };
}

export function buyUsedCarOnLoan(offerId) {
  const check = canTakeStarterAutoLoan(offerId);
  if (!check.ok) return check;
  const state = getState();
  const { offer } = check;
  const classCfg = getCarClassConfig(offer.class);
  const tType = offer.tireType === 'winter' ? 'winter' : 'summer';
  const loanCfg = CONFIG.BANK?.STARTER_AUTO_LOAN || { MARKUP_RATE: 0.15, TRIP_REPAY_RATE: 0.20 };
  const totalToRepay = Math.round(offer.price * (1 + loanCfg.MARKUP_RATE));

  removeUsedCarOffer(offer.id);

  const car = {
    id: generateId('car'),
    modelKey: offer.modelKey,
    name: offer.name,
    nameEn: offer.nameEn,
    plate: generateLicensePlate(),
    class: offer.class,
    condition: offer.condition,
    parts: { engine: offer.parts.engine, suspension: offer.parts.suspension },
    fuel: randomInt(45, 80),
    cleanliness: randomInt(52, 85),
    tires: { type: tType, condition: offer.tireCondition },
    ownedTireSets: { summer: tType === 'summer', winter: tType === 'winter' },
    mileage: offer.mileage,
    isUsed: true,
    hasHiddenDefect: offer.hasHiddenDefect,
    defectRevealed: hasWorkshopDiagnostic() || offer.defectRevealed,
    isBroken: false,
    tirePenaltyBreakdown: false,
    hardLockRealSec: 0,
    accidentBreakdown: false,
    accidentRepairSec: 0,
    brokenSinceMs: 0,
    status: 'idle',
    inCity: false,
    parkedAtHomeBay: true,
    serviceTask: null,
    purchasePrice: offer.price,
    dailyUpkeep: classCfg.dailyUpkeep
  };

  state.bank.starterAutoLoanUsed = true;
  state.bank.autoLoan = {
    active: true,
    principal: offer.price,
    totalToRepay,
    remaining: totalToRepay,
    repaid: 0,
    carId: car.id,
    carName: car.name,
    carNameEn: car.nameEn,
    takenDay: state.gameTime?.day || 1
  };

  addCar(car);
  emitEvent('car_bought', { car, isEv: isElectricCar(car), isHeli: isHelicopter(car), isUsed: true });
  pushFloatingFeedback({
    text: `💳 ${getCarDisplayName(car)}`,
    subtext: L(`Оформлено в кредит ($0 сейчас · ${getCurrencySymbol()}${formatNumber(totalToRepay)} к выплате)`, `Financed ($0 down · ${getCurrencySymbol()}${formatNumber(totalToRepay)} total)`),
    color: '#38bdf8'
  });
  emitEvent('bank_changed', state.bank);
  return { ok: true, car, autoLoan: state.bank.autoLoan };
}

export function canSellCar(carId) {
  const state = getState();
  if (state.cars.length <= 1) return { ok: false, reason: L('Последняя машина парка', 'Cannot sell last car') };
  const car = getCarById(carId);
  if (!car) return { ok: false, reason: L('Авто не найдено', 'Car not found') };
  if (car.status === 'on_trip') return { ok: false, reason: L('Машина в поездке', 'Car is on a trip') };
  if (car.accidentBreakdown) return { ok: false, reason: L('Машина на аварийном ремонте СТО после ДТП', 'Car is in crash repair at Workshop') };
  return { ok: true, price: Math.round(calculateCarValuation(car) * 0.85), reason: '' };
}

export function sellCar(carId, { confirmExclusive = false } = {}) {
  const check = canSellCar(carId);
  if (!check.ok) return check;
  const car = getCarById(carId);
  if (isExclusiveCar(car) && !confirmExclusive) {
    return {
      ok: false,
      requiresExclusiveConfirm: true,
      reason: L('Эксклюзив нельзя купить обратно! Подтвердите продажу.', 'Exclusive cars cannot be bought back! Confirm sale.')
    };
  }
  removeCar(carId);
  adjustMoney(check.price, 'bonus', { reason: 'sell_car', carId });
  playSfx('cash');
  pushFloatingFeedback({
    text: `+${getCurrencySymbol()}${formatNumber(check.price)}`,
    subtext: getCarDisplayName(car),
    color: '#fbbf24'
  });
  return { ok: true, price: check.price };
}

// --- ОБСЛУЖИВАНИЕ НА ПОСТАХ: 30->15с / 40->20с / 60->30с, ПЛАВНЫЙ РАСХОД, ОТЛУЧКИ И 5 МИН СТО ---

export function getZoneAndRoleForService(serviceType) {
  if (serviceType === 'refuel') return { zoneId: 'fuel_station', roleId: 'fueler' };
  if (serviceType === 'wash') return { zoneId: 'car_wash', roleId: 'washer' };
  if (serviceType === 'tire_change' && getZoneLevel('tire_center') >= 1) {
    return { zoneId: 'tire_center', roleId: 'tire_master' };
  }
  return { zoneId: 'workshop', roleId: 'mechanic' };
}

export function getManualBayActionLabel(car, { short = false, uppercase = false } = {}) {
  const task = car?.serviceTask;
  if (!task) return L('Обслужить', 'Service');
  const sh = getActiveShiftStatus(task.roleId);
  let label = '';

  if (!sh.isHired) {
    if (task.type === 'refuel') label = isElectricCar(car) ? L('Зарядить', 'Charge EV') : L('Заправить', 'Refuel');
    else if (task.type === 'wash') label = L('Помыть', 'Wash');
    else if (task.type === 'tire_change') label = L('Переобуть', 'Swap Tires');
    else if (task.type === 'repair') label = L('Починить', 'Repair');
    else label = L('Обслужить ТО', 'Service');
  } else if (sh.isOnBreak && !short) {
    label = `${getBreakReasonLabel(sh.breakKind)} (${Math.ceil(sh.breakRemainingSec)}с) · ${L('Подменить вручную', 'Cover manually')}`;
  } else {
    label = L('Подменить вручную', 'Cover manually');
  }

  return uppercase ? label.toUpperCase() : label;
}

export function getActiveCarsInZone(zoneId) {
  return getState().cars.filter(
    (c) =>
      (c.status === 'awaiting_manual' || c.status === 'in_service' || c.status === 'in_repair') &&
      c.serviceTask?.zoneId === zoneId
  );
}

export function isCarArrivedAtBay(car) {
  return Boolean(car?.serviceTask?.arrivedAtBay);
}

export function markCarArrivedAtBay(carId) {
  const car = getCarById(carId);
  if (!car || !car.serviceTask || car.serviceTask.arrivedAtBay) return false;
  car.serviceTask.arrivedAtBay = true;
  emitEvent('car_arrived_at_bay', {
    carId: car.id,
    zoneId: car.serviceTask.zoneId,
    type: car.serviceTask.type
  });
  return true;
}

function buildServiceTaskConsumption(car, actualType, zoneId, targetTireType) {
  const mult = getZoneConsumableMultiplier(zoneId);
  if (actualType === 'refuel') {
    const ev = isElectricCar(car);
    const resId = ev ? 'energy' : 'fuel';
    const fullUnits = ev ? CONFIG.WAREHOUSE.RESOURCES.energy.kwhPerCar : CONFIG.WAREHOUSE.RESOURCES.fuel.tankLitersPerCar;
    const needed = Math.max(2, Math.round(((100 - car.fuel) / 100) * fullUnits * mult * 10) / 10);
    return { resId, totalUnits: needed, secondResId: null, secondTotalUnits: 0 };
  }
  if (actualType === 'wash') {
    const needed = Math.max(0.5, Math.round(CONFIG.WAREHOUSE.RESOURCES.chem.perWash * mult * 10) / 10);
    return { resId: 'chem', totalUnits: needed, secondResId: null, secondTotalUnits: 0 };
  }
  if (actualType === 'tire_change') {
    const desired = targetTireType || getRequiredTireTypeForSeason();
    const needNewSet = !car.ownedTireSets?.[desired] || car.tires.condition < 50;
    return { resId: needNewSet ? 'tires' : null, totalUnits: needNewSet ? 1 : 0, secondResId: null, secondTotalUnits: 0 };
  }
  const parts = Math.max(1, Math.round((actualType === 'repair' ? CONFIG.WAREHOUSE.RESOURCES.parts.perRepair : CONFIG.WAREHOUSE.RESOURCES.parts.perMaint) * mult));
  const oil = Math.max(1, Math.round((actualType === 'repair' ? CONFIG.WAREHOUSE.RESOURCES.oil.perRepair : CONFIG.WAREHOUSE.RESOURCES.oil.perMaint) * mult * 10) / 10);
  return { resId: 'parts', totalUnits: parts, secondResId: 'oil', secondTotalUnits: oil };
}

export function getAccidentRepairDurationSec() {
  const lvl = clamp(getZoneLevel('workshop'), 1, 3);
  return CONFIG.ACCIDENTS?.REPAIR_SEC_BY_WORKSHOP_LVL?.[lvl] || 180;
}

export function enforceServiceStationCapacities() {
  const state = getState();
  const zones = ['fuel_station', 'car_wash', 'workshop', 'tire_center'];
  for (const zoneId of zones) {
    const cap = Math.max(1, getServiceBayCapacity(zoneId));
    const active = getActiveCarsInZone(zoneId);
    const usedSlots = new Set();
    for (const car of active) {
      const slot = Number.isInteger(car.serviceTask?.baySlotIndex) && car.serviceTask.baySlotIndex >= 0 && car.serviceTask.baySlotIndex < cap
        ? car.serviceTask.baySlotIndex
        : -1;
      if (usedSlots.size < cap && slot >= 0 && !usedSlots.has(slot)) {
        usedSlots.add(slot);
      } else {
        let freeSlot = -1;
        for (let s = 0; s < cap; s += 1) {
          if (!usedSlots.has(s)) {
            freeSlot = s;
            break;
          }
        }
        if (freeSlot >= 0) {
          car.serviceTask.baySlotIndex = freeSlot;
          usedSlots.add(freeSlot);
        } else {
          if (car.serviceTask?.type === 'tire_change' && car.serviceTask?.tiresPreReserved) {
            const cap = getResourceCapacity('tires');
            state.warehouse.stock.tires = Math.min(cap, Math.round((getResourceStock('tires') + 1) * 100) / 100);
            emitEvent('warehouse_changed', state.warehouse);
          }
          updateCar(car.id, (c) => {
            if (c.tirePenaltyBreakdown && c.serviceTask?.remainingSec > 0) {
              c.hardLockRealSec = c.serviceTask.remainingSec;
            }
            if (c.accidentBreakdown && c.serviceTask?.remainingSec > 0) {
              c.accidentRepairSec = c.serviceTask.remainingSec;
            }
            c.status = 'idle';
            c.inCity = false;
            c.parkedAtHomeBay = false;
            c.serviceTask = null;
          });
        }
      }
    }
  }
}

export function sendCarToBay(
  carId,
  serviceType,
  targetTireType = null,
  { silent = false, forceTirePenalty = false, forceAccidentRepair = false } = {}
) {
  const car = getCarById(carId);
  if (!car) return { ok: false, reason: L('Авто не найдено', 'Car not found') };
  if (isHelicopter(car) && serviceType === 'tire_change') {
    return { ok: false, reason: L('Вертолёту не требуются шины', 'Helicopters have no tires') };
  }
  if (car.status === 'on_trip') return { ok: false, reason: L('Машина выполняет заказ', 'Car is on a trip') };
  if (car.status !== 'idle') return { ok: false, reason: L('Уже на посту обслуживания', 'Already in bay') };

  if (serviceType === 'refuel' && car.fuel >= 98) return { ok: false, reason: L('Бак уже полон', 'Tank already full') };
  if (serviceType === 'wash' && car.cleanliness >= 97) return { ok: false, reason: L('Кузов уже чистый', 'Already clean') };
  if (
    serviceType === 'maintenance' &&
    !car.isBroken &&
    car.parts.engine >= 96 &&
    car.parts.suspension >= 96 &&
    car.tires.condition >= 90
  ) {
    return { ok: false, reason: L('ТО пока не требуется', 'Maintenance not needed') };
  }

  const isTirePen = false; // Western Balanced Sim: no 5-minute tire lockouts
  const isAccRep = Boolean(!isTirePen && (forceAccidentRepair || car.accidentBreakdown));
  const actualType = isAccRep
    ? 'accident_repair'
    : serviceType === 'maintenance' && car.isBroken
      ? 'repair'
      : serviceType;
  const { zoneId, roleId } = getZoneAndRoleForService(actualType);

  if (isStationBroken(zoneId) && !isTirePen && !isAccRep) {
    return { ok: false, reason: L('Станция сломана — почините её на карте!', 'Station broken — repair it first!') };
  }

  const busyInZone = getActiveCarsInZone(zoneId);
  const bayCap = Math.max(1, getServiceBayCapacity(zoneId));
  if (busyInZone.length >= bayCap) {
    return { ok: false, queued: true, reason: L('Все посты этой зоны заняты — ожидание в очереди', 'All bays busy — waiting in queue') };
  }

  const usedIdx = new Set(busyInZone.map((c) => c.serviceTask?.baySlotIndex ?? 0));
  let baySlotIndex = 0;
  for (let s = 0; s < bayCap; s += 1) {
    if (!usedIdx.has(s)) {
      baySlotIndex = s;
      break;
    }
  }
  const shiftStatus = getActiveShiftStatus(roleId);

  let desiredTireType = targetTireType || car.tires.type;
  let tiresPreReserved = false;
  if (actualType === 'tire_change' && !isTirePen && !isAccRep) {
    desiredTireType = targetTireType || getRequiredTireTypeForSeason();
    if (car.tires.type === desiredTireType) {
      return { ok: false, reason: L('На машине уже стоят эти шины', 'Car already has these tires') };
    }
    const needsStockSet = !car.ownedTireSets?.[desiredTireType] || car.tires.condition < 50;
    if (needsStockSet) {
      if (getResourceStock('tires') < 1) {
        return {
          ok: false,
          noTires: true,
          reason: L('Нет шин на складе! Закажите «Сезонные шины» в Снабжении.', 'Out of tires! Order Season Tires in Supply.')
        };
      }
      tryConsumeWarehouseResource('tires', 1);
      tiresPreReserved = true;
    }
  }

  const cons = tiresPreReserved || (actualType === 'tire_change' && !isTirePen && !isAccRep)
    ? { resId: null, totalUnits: 0, secondResId: null, secondTotalUnits: 0 }
    : buildServiceTaskConsumption(car, actualType === 'accident_repair' ? 'repair' : actualType, zoneId, desiredTireType);
  const durationSec = getRoleServiceDurationSec(roleId, actualType);
  const startArrivedOnPad = isHelicopter(car);

  // Аварийный долгий ремонт СТО после ДТП
  if (isAccRep) {
    const baseDur = getAccidentRepairDurationSec();
    const remSec = Math.max(10, car.accidentRepairSec || baseDur);
    const totalDur = Math.max(remSec, baseDur);
    updateCar(car.id, (c) => {
      c.isBroken = true;
      c.accidentBreakdown = true;
      c.accidentRepairSec = remSec;
      c.status = 'in_repair';
      c.inCity = false;
      c.parkedAtHomeBay = false;
      c.serviceTask = {
        type: 'accident_repair',
        zoneId: 'workshop',
        roleId: 'mechanic',
        baySlotIndex,
        remainingSec: remSec,
        totalSec: totalDur,
        startEngine: c.parts.engine,
        startSusp: c.parts.suspension,
        targetTireType: c.tires.type,
        arrivedAtBay: startArrivedOnPad,
        resId: cons.resId,
        totalUnitsToConsume: cons.totalUnits,
        consumedUnits: 0,
        secondResId: cons.secondResId,
        secondTotalUnits: cons.secondTotalUnits,
        secondConsumedUnits: 0,
        pausedNoStock: false,
        pausedWorkerAway: false
      };
    });
    if (!silent) playSfx('click');
    emitEvent('car_service_started', { carId: car.id, serviceType: 'accident_repair', manualWait: false });
    return { ok: true, accidentRepair: true };
  }

  // Soft tire-season penalty only: never hard-lock a car on a 5-min real timer
  if (isTirePen) {
    updateCar(car.id, (c) => {
      c.tirePenaltyBreakdown = false;
      c.hardLockRealSec = 0;
      c.tires.type = getRequiredTireTypeForSeason();
      c.tires.condition = 100;
      c.status = 'idle';
      c.parkedAtHomeBay = true;
      c.serviceTask = null;
    });
    return { ok: true, tireSwapped: true };
  }

  if (shiftStatus.isAvailable) {
    updateCar(car.id, (c) => {
      c.status = actualType === 'repair' ? 'in_repair' : 'in_service';
      c.inCity = false;
      c.parkedAtHomeBay = false;
      c.serviceTask = {
        type: actualType,
        zoneId,
        roleId,
        baySlotIndex,
        remainingSec: durationSec,
        totalSec: durationSec,
        startFuel: c.fuel,
        startClean: c.cleanliness,
        startEngine: c.parts.engine,
        startSusp: c.parts.suspension,
        targetTireType: desiredTireType,
        tiresPreReserved,
        arrivedAtBay: startArrivedOnPad,
        resId: cons.resId,
        totalUnitsToConsume: cons.totalUnits,
        consumedUnits: 0,
        secondResId: cons.secondResId,
        secondTotalUnits: cons.secondTotalUnits,
        secondConsumedUnits: 0,
        pausedNoStock: false,
        pausedWorkerAway: false
      };
    });
  } else {
    updateCar(car.id, (c) => {
      c.status = 'awaiting_manual';
      c.inCity = false;
      c.parkedAtHomeBay = false;
      c.serviceTask = {
        type: actualType,
        zoneId,
        roleId,
        baySlotIndex,
        remainingSec: durationSec,
        totalSec: durationSec,
        startFuel: c.fuel,
        startClean: c.cleanliness,
        startEngine: c.parts.engine,
        startSusp: c.parts.suspension,
        targetTireType: desiredTireType,
        tiresPreReserved,
        arrivedAtBay: startArrivedOnPad,
        resId: cons.resId,
        totalUnitsToConsume: cons.totalUnits,
        consumedUnits: 0,
        secondResId: cons.secondResId,
        secondTotalUnits: cons.secondTotalUnits,
        secondConsumedUnits: 0,
        pausedNoStock: false,
        pausedWorkerAway: true
      };
    });
  }

  if (!silent) playSfx('click');
  emitEvent('car_service_started', { carId: car.id, serviceType: actualType, manualWait: !shiftStatus.isAvailable });
  return { ok: true, manualWait: !shiftStatus.isAvailable };
}

export function openMiniGameForWaitingCar(carId) {
  const car = getCarById(carId);
  if (!car || !car.serviceTask || !car.serviceTask.arrivedAtBay) return false;
  if (car.tirePenaltyBreakdown || car.accidentBreakdown) return false; // 5-минутный штраф за шины и аварийный ремонт ДТП нельзя скипнуть мини-игрой

  const canAssist =
    car.status === 'awaiting_manual' ||
    ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask.pausedWorkerAway);
  if (!canAssist) return false;
  if (isStationBroken(car.serviceTask.zoneId)) return false;

  const task = car.serviceTask;
  const reqRes = task.resId;
  if (reqRes && !(task.type === 'tire_change' && task.tiresPreReserved) && getResourceStock(reqRes) < 0.2) {
    pushFloatingFeedback({
      text: L('Склад пуст! Закажите расходники', 'Out of stock! Order supplies first'),
      color: '#ef4444'
    });
    return false;
  }

  const kind = task.type === 'refuel' ? 'refuel' : task.type === 'wash' ? 'wash' : 'repair';
  const remainingUnits = Math.max(2, (task.totalUnitsToConsume || 10) - (task.consumedUnits || 0));
  const fullCapUnits = isElectricCar(car)
    ? CONFIG.WAREHOUSE.RESOURCES.energy.kwhPerCar
    : CONFIG.WAREHOUSE.RESOURCES.fuel.tankLitersPerCar;

  setActiveMiniGame({
    carId: car.id,
    kind,
    serviceType: task.type,
    targetTireType: task.targetTireType || getRequiredTireTypeForSeason(),
    isEv: isElectricCar(car),
    targetUnits: Math.max(4, Math.round(remainingUnits)),
    maxUnits: fullCapUnits,
    alreadyCleanRatio: task.type === 'wash' ? clamp(car.cleanliness / 100, 0, 0.75) : 0
  });
  playSfx('click');
  return true;
}

export function completeCarBayService(carId, { manual = false, qualityGrade = 'good', overfillUnits = 0 } = {}) {
  const state = getState();
  const car = getCarById(carId);
  if (!car || !car.serviceTask) return null;

  const task = car.serviceTask;
  let feedbackText = '';

  // Списываем остаток ещё не списанных в процессе работы ресурсов (при ручном завершении или финале)
  if (task.resId && task.totalUnitsToConsume > 0 && !(task.type === 'tire_change' && task.tiresPreReserved)) {
    const remUnits = Math.max(0, task.totalUnitsToConsume - (task.consumedUnits || 0) + Math.max(0, overfillUnits));
    if (remUnits > 0.05) {
      if (manual && getResourceStock(task.resId) < Math.min(0.95, remUnits)) {
        pushFloatingFeedback({
          text: L('Недостаточно расходников на складе!', 'Not enough stock in warehouse!'),
          color: '#ef4444'
        });
        if (state.runtime.activeMiniGame?.carId === car.id) {
          setActiveMiniGame(null);
        }
        return null;
      }
      const res = tryConsumeWarehouseResource(task.resId, remUnits);
      task.consumedUnits = (task.consumedUnits || 0) + res.consumed;
    }
  }
  if (task.secondResId && task.secondTotalUnits > 0) {
    const rem2 = Math.max(0, task.secondTotalUnits - (task.secondConsumedUnits || 0));
    if (rem2 > 0.05) {
      const res2 = tryConsumeWarehouseResource(task.secondResId, rem2);
      task.secondConsumedUnits = (task.secondConsumedUnits || 0) + res2.consumed;
    }
  }

  if (task.type === 'refuel') {
    const ev = isElectricCar(car);
    updateCar(car.id, (c) => {
      c.fuel = 100;
      c.status = 'idle';
      c.parkedAtHomeBay = false;
      c.serviceTask = null;
    });
    state.lifetimeStats.refuelsDone = (state.lifetimeStats.refuelsDone || 0) + 1;
    feedbackText = '✓';
  } else if (task.type === 'wash') {
    updateCar(car.id, (c) => {
      c.cleanliness = 100;
      c.status = 'idle';
      c.parkedAtHomeBay = false;
      c.serviceTask = null;
    });
    state.lifetimeStats.washesDone = (state.lifetimeStats.washesDone || 0) + 1;
    feedbackText = '✓';
  } else if (task.type === 'maintenance' || task.type === 'repair' || task.type === 'tire_penalty_repair' || task.type === 'accident_repair') {
    const wasTirePenalty = Boolean(car.tirePenaltyBreakdown);
    const wasAccidentRepair = Boolean(car.accidentBreakdown || task.type === 'accident_repair');
    const desiredTire = getRequiredTireTypeForSeason();
    updateCar(car.id, (c) => {
      c.isBroken = false;
      c.tirePenaltyBreakdown = false;
      c.hardLockRealSec = 0;
      c.accidentBreakdown = false;
      c.accidentRepairSec = 0;
      c.brokenSinceMs = 0;
      c.hasHiddenDefect = false;
      c.defectRevealed = true;
      c.parts.engine = 100;
      c.parts.suspension = 100;
      if (wasTirePenalty) {
        c.tires.type = desiredTire;
        c.tires.condition = 90;
        c.ownedTireSets[desiredTire] = true;
      } else {
        c.tires.condition = Math.max(c.tires.condition, 90);
      }
      c.status = 'idle';
      c.parkedAtHomeBay = false;
      c.serviceTask = null;
    });
    state.lifetimeStats.repairsDone = (state.lifetimeStats.repairsDone || 0) + 1;
    feedbackText = wasTirePenalty
      ? L('Штрафной ремонт СТО завершён!', '5m tire repair finished!')
      : wasAccidentRepair
        ? L('Кузов и узлы восстановлены после ДТП!', 'Restored after accident!')
        : L('Узлы 100% исправны!', 'Restored to 100%!');
  } else if (task.type === 'tire_change') {
    const desired = task.targetTireType || getRequiredTireTypeForSeason();
    updateCar(car.id, (c) => {
      c.tires.type = desired;
      c.tires.condition = 100;
      c.ownedTireSets[desired] = true;
      c.status = 'idle';
      c.parkedAtHomeBay = false;
      c.serviceTask = null;
    });
    state.lifetimeStats.repairsDone = (state.lifetimeStats.repairsDone || 0) + 1;
    feedbackText = `${getTireName(desired)}!`;
  }

  const zSt = getZoneState(task.zoneId);
  if (zSt) zSt.totalServed = (zSt.totalServed || 0) + 1;

  if (manual) {
    state.lifetimeStats.manualServicesDone = (state.lifetimeStats.manualServicesDone || 0) + 1;
    if (qualityGrade === 'perfect') {
      adjustMoney(450, 'bonus', { reason: 'perfect_manual' });
      feedbackText += ` (+${getCurrencySymbol()}${formatNumber(450)})`;
    }
  }

  if (state.runtime.activeMiniGame?.carId === car.id) {
    setActiveMiniGame(null);
  }

  playSfx('service_done');
  pushFloatingFeedback({
    text: feedbackText,
    subtext: getCarDisplayName(car),
    color: '#4ade80'
  });

  recordStationUseAndMaybeBreak(task.zoneId);
  emitEvent('car_service_completed', { carId: car.id, serviceType: task.type, manual });
  return car;
}

export function isCarNeedsOrInWorkshop(car) {
  return Boolean(
    car &&
    (car.isBroken ||
      car.tirePenaltyBreakdown ||
      car.accidentBreakdown ||
      car.status === 'in_repair' ||
      car.serviceTask?.zoneId === 'workshop')
  );
}

export function findBestCarForInstantAdRepair() {
  const state = getState();
  // Любой ремонт в СТО (включая шины, ДТП и очередь сломанных авто) можно пропустить за просмотр видео
  const workshopCar = state.cars.find((c) => c.status !== 'on_trip' && isCarNeedsOrInWorkshop(c)) ||
    state.cars.find((c) => isCarNeedsOrInWorkshop(c));
  if (workshopCar) return workshopCar;
  let worst = null;
  for (const c of state.cars) {
    if (c.status === 'on_trip') continue;
    if (c.condition < 85 && (!worst || c.condition < worst.condition)) worst = c;
  }
  return worst;
}

export function applyInstantAdRepair(carId = null) {
  const target = carId ? getCarById(carId) : findBestCarForInstantAdRepair();
  if (!target) return null;

  const wasTirePenalty = Boolean(target.tirePenaltyBreakdown);
  const desiredTire = getRequiredTireTypeForSeason();

  updateCar(target.id, (c) => {
    c.isBroken = false;
    c.tirePenaltyBreakdown = false;
    c.hardLockRealSec = 0;
    c.accidentBreakdown = false;
    c.accidentRepairSec = 0;
    c.brokenSinceMs = 0;
    c.hasHiddenDefect = false;
    c.defectRevealed = true;
    c.parts.engine = 100;
    c.parts.suspension = 100;
    c.tires.condition = 100;
    if (wasTirePenalty && !isHelicopter(c)) {
      c.tires.type = desiredTire;
      c.ownedTireSets[desiredTire] = true;
    }
    c.condition = 100;
    c.fuel = 100;
    c.cleanliness = 100;
    if (c.status !== 'on_trip') {
      c.status = 'idle';
      c.parkedAtHomeBay = false;
      c.serviceTask = null;
    }
  });

  const state = getState();
  state.lifetimeStats.repairsDone = (state.lifetimeStats.repairsDone || 0) + 1;
  if (state.runtime.activeMiniGame?.carId === target.id) {
    setActiveMiniGame(null);
  }

  playSfx('service_done');
  pushFloatingFeedback({
    text: `${getCarDisplayName(target)} — 100%!`,
    subtext: L('СТО пропущено за видео · авто готово', 'Workshop skipped (Ad) · Ready'),
    color: '#4ade80'
  });
  emitEvent('car_service_completed', { carId: target.id, serviceType: 'repair', viaAd: true });
  return target;
}

export function applyTripStepWearToCar(car, deltaKm, driverSkill = 3, dtGameHours = 0) {
  const state = getState();
  const classCfg = getCarClassConfig(car.class);
  const season = getCurrentSeasonConfig();
  const heli = isHelicopter(car);
  const tireFit = heli ? { wrongSeason: false, wearMultiplier: 1.0 } : evaluateTireSeasonFit(car.tires.type, season.index);

  const skillFactor = Math.max(0.55, 1 - (driverSkill - 1) * CONFIG.DRIVERS.SKILL_WEAR_REDUCTION_PER_STAR);
  const uniq = getCityUniqueBonuses();
  const waxFactor = (hasResearch('ceramic_wax') ? 0.7 : 1.0) * (uniq.dirtMult || 1.0);
  const oilFactor = hasResearch('synthetic_oil') ? 0.75 : 1.0;
  const suspUniqueMult = uniq.suspWearMult || 1.0;

  // Учёт качества топлива и масла со склада (Эконом ускоряет износ, Премиум снижает)
  const fuelQ = getResourceQualityScore(isElectricCar(car) ? 'energy' : 'fuel');
  const oilQ = getResourceQualityScore('oil');
  const partsQ = getResourceQualityScore('parts');
  const qualityWearMult = clamp(2.0 - (oilQ * 0.5 + partsQ * 0.5), 0.80, 1.18);
  const fuelQualityMult = clamp(2.0 - fuelQ, 0.85, 1.15);

  const modelTpl = CONFIG.CARS.CATALOG.find((m) => m.key === car.modelKey);
  const modelWearMult = modelTpl?.wearMult ?? 1.0;
  const fuelUsed = deltaKm * classCfg.fuelPerKm * season.fuelMultiplier * fuelQualityMult * (isExclusiveCar(car) ? 0.85 : 1.0);
  const dirtAdded = deltaKm * classCfg.dirtPerKm * season.dirtMultiplier * waxFactor * modelWearMult;
  const engineWear = deltaKm * classCfg.wearEnginePerKm * skillFactor * oilFactor * qualityWearMult * modelWearMult;
  const suspensionWear = deltaKm * classCfg.wearSuspensionPerKm * skillFactor * oilFactor * qualityWearMult * suspUniqueMult * modelWearMult;
  const tireWear = heli ? 0 : deltaKm * classCfg.wearTiresPerKm * season.tireWearMultiplier * tireFit.wearMultiplier * skillFactor * modelWearMult;

  let brokeNow = false;
  let tirePenaltyBroke = false;

  updateCar(car.id, (c) => {
    c.mileage = Math.round((c.mileage + deltaKm) * 10) / 10;
    c.fuel -= fuelUsed;
    c.cleanliness -= dirtAdded;
    c.parts.engine -= engineWear;
    c.parts.suspension -= suspensionWear;
    c.tires.condition -= tireWear;

    if (c.parts.engine <= 0 || c.parts.suspension <= 0 || c.tires.condition <= 0) {
      c.isBroken = true;
      brokeNow = true;
    }
  });

  if (!brokeNow && dtGameHours > 0) {
    let hourlyRisk = 0;
    if (car.hasHiddenDefect) {
      hourlyRisk += CONFIG.CARS.USED_MARKET.HIDDEN_DEFECT_BREAKDOWN_PER_GAME_HOUR;
    }
    const minPart = Math.min(car.parts.engine, car.parts.suspension, car.tires.condition);
    if (minPart < CONFIG.CARS.THRESHOLDS.BREAKDOWN_RISK_START_CONDITION) {
      const sev =
        (CONFIG.CARS.THRESHOLDS.BREAKDOWN_RISK_START_CONDITION - minPart) /
        CONFIG.CARS.THRESHOLDS.BREAKDOWN_RISK_START_CONDITION;
      hourlyRisk += sev * CONFIG.CARS.THRESHOLDS.BASE_LOW_CONDITION_BREAKDOWN_PER_HOUR;
    }
    // Wrong-season tires apply soft wear multiplier only (no hard lockout breakdown)

    if (hourlyRisk > 0 && Math.random() < hourlyRisk * dtGameHours) {
      updateCar(car.id, (c) => {
        c.isBroken = true;
        c.defectRevealed = true;
      });
      brokeNow = true;
      tirePenaltyBroke = false;
    }
  }

  return { brokeNow, tirePenaltyBroke };
}

export function doesCarNeedBaseService(car) {
  if (!car) return false;
  const heli = isHelicopter(car);
  if (car.isBroken || car.tirePenaltyBreakdown || car.accidentBreakdown) return true;
  if (car.fuel < CONFIG.CARS.THRESHOLDS.AUTO_REFUEL_BELOW) return true;
  if (car.cleanliness < CONFIG.CARS.THRESHOLDS.AUTO_WASH_BELOW) return true;
  const minWear = heli ? Math.min(car.parts.engine, car.parts.suspension) : Math.min(car.parts.engine, car.parts.suspension, car.tires.condition);
  if (minWear < CONFIG.CARS.THRESHOLDS.AUTO_MAINT_BELOW) {
    return true;
  }
  const state = getState();
  const reqTire = getRequiredTireTypeForSeason();
  if (!heli && state.plotOps?.seasonalTireOrder && car.tires.type !== reqTire && getResourceStock('tires') >= 1) {
    return true;
  }
  return false;
}

function autoDispatchIdleCarsToBays() {
  const state = getState();
  const reqTire = getRequiredTireTypeForSeason();
  const dispStatus = getActiveShiftStatus('dispatcher');
  const operatorActive = dispStatus.isAvailable && state.settings.autoAssignOrders !== false;

  const idleBrokenQueue = state.cars
    .filter((c) => c.status === 'idle' && (c.isBroken || c.tirePenaltyBreakdown || c.accidentBreakdown))
    .sort((a, b) => (a.brokenSinceMs || 0) - (b.brokenSinceMs || 0));

  for (const car of idleBrokenQueue) {
    car.inCity = false;
    car.parkedAtHomeBay = false;
    sendCarToBay(car.id, 'repair', null, {
      silent: true,
      forceTirePenalty: Boolean(car.tirePenaltyBreakdown),
      forceAccidentRepair: Boolean(car.accidentBreakdown)
    });
  }

  for (const car of state.cars) {
    if (car.status !== 'idle') continue;
    if (car.isBroken || car.tirePenaltyBreakdown || car.accidentBreakdown) continue;

    if (car.inCity) {
      const assignedDrv = state.drivers.find((d) => d.assignedCarId === car.id);
      const keepInCity =
        operatorActive &&
        !state.upkeepHalted &&
        !doesCarNeedBaseService(car) &&
        Boolean(
          assignedDrv &&
          assignedDrv.status === 'working' &&
          !assignedDrv.breakKind &&
          !assignedDrv.pendingBreakKind &&
          assignedDrv.currentStamina > 0.25
        );
      if (keepInCity) continue;
      car.inCity = false;
      car.parkedAtHomeBay = false;
    }

    // 2. Заправка / Зарядка
    const isStarterRefuelHook =
      state.lifetimeStats.refuelsDone === 0 && car.id === 'car_starter_1' && car.fuel < 60;
    if (car.fuel < CONFIG.CARS.THRESHOLDS.AUTO_REFUEL_BELOW || isStarterRefuelHook) {
      sendCarToBay(car.id, 'refuel', null, { silent: true });
      continue;
    }

    // 3. Мойка
    const isStarterWashHook =
      state.lifetimeStats.refuelsDone >= 1 &&
      state.lifetimeStats.washesDone === 0 &&
      car.id === 'car_starter_1' &&
      car.cleanliness < 75;
    if (car.cleanliness < CONFIG.CARS.THRESHOLDS.AUTO_WASH_BELOW || isStarterWashHook) {
      sendCarToBay(car.id, 'wash', null, { silent: true });
      continue;
    }

    // 4. Сезонная переобувка — ТОЛЬКО если игрок включил сезонный приказ И на складе есть шины (или комплект уже куплен на авто)!
    if (
      !isHelicopter(car) &&
      state.plotOps?.seasonalTireOrder &&
      car.tires.type !== reqTire &&
      (car.ownedTireSets?.[reqTire] || getResourceStock('tires') >= 1)
    ) {
      const { roleId } = getZoneAndRoleForService('tire_change');
      if (getActiveShiftStatus(roleId).isAvailable) {
        sendCarToBay(car.id, 'tire_change', reqTire, { silent: true });
        continue;
      }
    }

    // 5. Плановое ТО (только если активный механик на смене и доступен)
    const minCond = isHelicopter(car)
      ? Math.min(car.parts.engine, car.parts.suspension)
      : Math.min(car.parts.engine, car.parts.suspension, car.tires.condition);
    if (
      minCond < CONFIG.CARS.THRESHOLDS.AUTO_MAINT_BELOW &&
      getActiveShiftStatus('mechanic').isAvailable
    ) {
      sendCarToBay(car.id, 'maintenance', null, { silent: true });
    }
  }
}

function stepGradualBayProgress(car, dtSec) {
  const task = car.serviceTask;
  const totalSec = Math.max(1, task.totalSec || 30);
  const prevElapsed = clamp(totalSec - task.remainingSec, 0, totalSec);
  const nextRemaining = Math.max(0, task.remainingSec - dtSec);
  const nextElapsed = clamp(totalSec - nextRemaining, 0, totalSec);
  const nextRatio = nextElapsed / totalSec;

  // Плавное пошаговое списание основного ресурса со склада
  if (task.resId && task.totalUnitsToConsume > 0) {
    const targetConsumed = task.totalUnitsToConsume * nextRatio;
    const deltaNeed = Math.max(0, targetConsumed - (task.consumedUnits || 0));
    if (deltaNeed > 0.01) {
      const res = tryConsumeWarehouseResource(task.resId, deltaNeed);
      task.consumedUnits = (task.consumedUnits || 0) + res.consumed;
      if (res.shortage > 0.02 && res.consumed <= 0.001) {
        task.pausedNoStock = true;
        return;
      }
    }
  }

  // Плавное списание второго ресурса (например, масла при ТО)
  if (task.secondResId && task.secondTotalUnits > 0) {
    const target2 = task.secondTotalUnits * nextRatio;
    const delta2 = Math.max(0, target2 - (task.secondConsumedUnits || 0));
    if (delta2 > 0.01) {
      const res2 = tryConsumeWarehouseResource(task.secondResId, delta2);
      task.secondConsumedUnits = (task.secondConsumedUnits || 0) + res2.consumed;
      if (res2.shortage > 0.02 && res2.consumed <= 0.001) {
        task.pausedNoStock = true;
        return;
      }
    }
  }

  task.pausedNoStock = false;
  task.remainingSec = nextRemaining;

  // Плавное визуальное пополнение шкалы машины в реальном времени
  if (task.type === 'refuel') {
    const startVal = task.startFuel ?? car.fuel;
    car.fuel = clamp(startVal + (100 - startVal) * nextRatio, 0, 100);
  } else if (task.type === 'wash') {
    const startVal = task.startClean ?? car.cleanliness;
    car.cleanliness = clamp(startVal + (100 - startVal) * nextRatio, 0, 100);
  } else if (task.type === 'maintenance' || task.type === 'repair') {
    const sEng = task.startEngine ?? car.parts.engine;
    const sSusp = task.startSusp ?? car.parts.suspension;
    car.parts.engine = clamp(sEng + (100 - sEng) * nextRatio, 0, 100);
    car.parts.suspension = clamp(sSusp + (100 - sSusp) * nextRatio, 0, 100);
    car.condition = computeOverallCondition(car.parts.engine, car.parts.suspension, car.tires.condition);
  }

  if (task.remainingSec <= 0) {
    completeCarBayService(car.id, { manual: false });
  }
}

export function tickCars(dtSec, realDtSec = dtSec) {
  ensureUsedMarketPopulated();
  enforceServiceStationCapacities();
  const state = getState();
  const rt = getParkRt();
  const isBg = isBackgroundSim();

  rt.bayAutoQueueAcc = (rt.bayAutoQueueAcc || 0) + dtSec;
  if (rt.bayAutoQueueAcc >= 0.9) {
    rt.bayAutoQueueAcc = 0;
    autoDispatchIdleCarsToBays();
  }

  for (const car of state.cars) {
    if (!car.serviceTask) continue;

    // В свёрнутом городе машины доезжают до поста без участия 3D-рендера
    if (isBg && state.runtime.simCityId !== state.activeCityId && !car.serviceTask.arrivedAtBay) {
      car.serviceTask.bgArriveSec = (car.serviceTask.bgArriveSec ?? 2.2) - dtSec;
      if (car.serviceTask.bgArriveSec <= 0) {
        car.serviceTask.arrivedAtBay = true;
      }
    }

    // Clear legacy tire lockouts immediately so cars never stall on a real-time timer
    if (car.tirePenaltyBreakdown || car.serviceTask.type === 'tire_penalty_repair') {
      car.tirePenaltyBreakdown = false;
      car.hardLockRealSec = 0;
      if (car.serviceTask.type === 'tire_penalty_repair') {
        completeCarBayService(car.id, { manual: false });
        continue;
      }
    }

    // 1b. Длительный аварийный ремонт СТО после ДТП (идёт в СТО даже если механик временно отошёл)
    if (car.accidentBreakdown && car.serviceTask.type === 'accident_repair') {
      if (!car.serviceTask.arrivedAtBay || isStationBroken(car.serviceTask.zoneId)) continue;
      const mechShift = getActiveShiftStatus('mechanic');
      const hasParts = getResourceStock('parts') >= 0.2;
      const rate = (mechShift.isAvailable ? 1.2 : 1.0) * (hasParts ? 1.0 : 0.6);
      const task = car.serviceTask;
      const totalSec = Math.max(1, task.totalSec || getAccidentRepairDurationSec());
      const nextRem = Math.max(0, task.remainingSec - dtSec * rate);
      const ratio = clamp((totalSec - nextRem) / totalSec, 0, 1);
      if (hasParts && task.resId && task.totalUnitsToConsume > 0) {
        const targetUsed = task.totalUnitsToConsume * ratio;
        const deltaNeed = Math.max(0, targetUsed - (task.consumedUnits || 0));
        if (deltaNeed > 0.01) {
          const res = tryConsumeWarehouseResource(task.resId, deltaNeed);
          task.consumedUnits = (task.consumedUnits || 0) + res.consumed;
        }
      }
      task.pausedNoStock = !hasParts;
      task.remainingSec = nextRem;
      car.accidentRepairSec = nextRem;
      const sEng = task.startEngine ?? car.parts.engine;
      const sSusp = task.startSusp ?? car.parts.suspension;
      car.parts.engine = clamp(sEng + (100 - sEng) * ratio, 0, 100);
      car.parts.suspension = clamp(sSusp + (100 - sSusp) * ratio, 0, 100);
      car.condition = computeOverallCondition(car.parts.engine, car.parts.suspension, car.tires.condition);
      if (nextRem <= 0) {
        completeCarBayService(car.id, { manual: false });
      }
      continue;
    }

    const shiftStatus = getActiveShiftStatus(car.serviceTask.roleId);

    // 2. Ожидает ручного обслуживания, но если сменный работник вышел/вернулся — он перехватывает (если не открыта мини-игра)
    if (car.status === 'awaiting_manual') {
      if (shiftStatus.isAvailable && state.runtime.activeMiniGame?.carId !== car.id) {
        const dur = getRoleServiceDurationSec(car.serviceTask.roleId, car.serviceTask.type);
        car.status = car.serviceTask.type === 'repair' ? 'in_repair' : 'in_service';
        car.serviceTask.remainingSec = dur;
        car.serviceTask.totalSec = dur;
        car.serviceTask.pausedWorkerAway = false;
      } else {
        car.serviceTask.pausedWorkerAway = !shiftStatus.isAvailable;
      }
      continue;
    }

    // 3. Автообслуживание на посту (проверка подъезда, поломки станции, отлучки работника и наличия расходников)
    if (car.status === 'in_service' || car.status === 'in_repair') {
      if (!car.serviceTask.arrivedAtBay || isStationBroken(car.serviceTask.zoneId)) continue;

      if (!shiftStatus.isAvailable) {
        car.serviceTask.pausedWorkerAway = true;
        continue;
      }
      car.serviceTask.pausedWorkerAway = false;
      stepGradualBayProgress(car, dtSec);
    }
  }
}

export function swapAllFleetSeasonalTires() {
  const state = getState();
  const reqTire = getRequiredTireTypeForSeason();
  state.plotOps.seasonalTireOrder = true;
  emitEvent('plot_ops_changed', state.plotOps);

  const wrongCars = state.cars.filter((c) => !isHelicopter(c) && c.tires?.type !== reqTire);
  if (wrongCars.length === 0) {
    return {
      ok: true,
      dispatched: 0,
      manualWaitCount: 0,
      busyOrQueued: 0,
      outOfStockCount: 0,
      brokenBay: false,
      reason: L('Все авто уже на сезонной резине', 'All vehicles already use seasonal tires')
    };
  }

  let dispatched = 0;
  let manualWaitCount = 0;
  let busyOrQueued = 0;
  let outOfStockCount = 0;
  let brokenBay = false;

  for (const car of wrongCars) {
    if (car.serviceTask?.type === 'tire_change' || car.tirePenaltyBreakdown) {
      continue;
    }
    if (car.status !== 'idle') {
      busyOrQueued += 1;
      continue;
    }
    const res = sendCarToBay(car.id, 'tire_change', reqTire, { silent: true });
    if (res.ok) {
      dispatched += 1;
      if (res.manualWait) manualWaitCount += 1;
    } else if (res.noTires) {
      outOfStockCount += 1;
    } else if (res.queued) {
      busyOrQueued += 1;
    } else if ((res.reason || '').includes('сломан') || (res.reason || '').toLowerCase().includes('broken')) {
      brokenBay = true;
    }
  }

  if (dispatched > 0) {
    playSfx('click');
  }
  return {
    ok: dispatched > 0,
    dispatched,
    manualWaitCount,
    busyOrQueued,
    outOfStockCount,
    brokenBay,
    reason:
      outOfStockCount > 0 && dispatched === 0
        ? L('Закончились шины! Закажите их на Складе.', 'Out of tires! Order Season Tires in Supply.')
        : brokenBay && dispatched === 0
          ? L('СТО или шиномонтаж сломаны — сначала почините пост!', 'Workshop / Tire Bay is broken — repair it first!')
          : ''
  };
}

export function activateCarNitro(carId, screenPos = null) {
  const car = getCarById(carId);
  if (!car || car.isBroken || car.status !== 'on_trip') return { ok: false };
  const now = Date.now();
  const cfg = CONFIG.NITRO;
  const combo = (car.nitroLastTapMs || 0) > 0 && now - car.nitroLastTapMs <= cfg.COMBO_WINDOW_MS
    ? Math.min(cfg.MAX_COMBO, (car.nitroCombo || 0) + 1)
    : 1;

  car.nitroUntilMs = now + cfg.DURATION_MS;
  car.nitroCombo = combo;
  car.nitroLastTapMs = now;

  const bonusCash = Math.max(
    15,
    Math.round(cfg.BASE_TAP_BONUS * (1 + (combo - 1) * 0.35) * getCityFareScale())
  );
  adjustMoney(bonusCash, 'bonus', { reason: 'car_nitro', carId: car.id, combo });
  playSfx('nitro');
  emitEvent('car_nitro', { car, combo, bonusCash, screenPos });
  return { ok: true, car, combo, bonusCash };
}

export function tuneAllFleetInstant() {
  const state = getState();
  let count = 0;
  for (const car of state.cars) {
    car.fuel = 100;
    car.cleanliness = 100;
    car.parts.engine = 100;
    car.parts.suspension = 100;
    car.tires.condition = 100;
    car.isBroken = false;
    car.tirePenaltyBreakdown = false;
    car.hardLockRealSec = 0;
    car.accidentBreakdown = false;
    car.accidentRepairSec = 0;
    car.condition = 100;
    if (car.status === 'awaiting_manual' || car.status === 'in_repair' || car.status === 'in_service') {
      car.status = 'idle';
      car.serviceTask = null;
      car.parkedAtHomeBay = true;
    }
    count += 1;
  }
  emitEvent('cars_changed', { action: 'tune_all', count });
  return count;
}

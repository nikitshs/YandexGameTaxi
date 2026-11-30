// js/cars.js
// Автопарк (Эконом, Комфорт, Бизнес, Электро EV), рынок б/у и обслуживание на постах (ручные мини-механики + авто-персонал)

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  generateLicensePlate,
  clamp,
  computeOverallCondition,
  getCarById,
  getCarDisplayName,
  addCar,
  removeCar,
  updateCar,
  setUsedCarMarket,
  removeUsedCarOffer,
  setActiveMiniGame,
  adjustMoney,
  pushFloatingFeedback,
  emitEvent
} from './state.js';
import { L, formatNumber } from './i18n.js';
import { getTotalGameHoursElapsed, getCurrentSeasonConfig } from './time.js';
import {
  getParkingCapacity,
  getServiceBayCapacity,
  getStationSpeedMultiplier,
  getStaffLevel,
  hasWorkshopDiagnostic,
  isStationBroken,
  recordStationUseAndMaybeBreak
} from './buildings.js';
import { consumeWarehouseResource } from './warehouse.js';
import { hasResearch } from './tycoon.js';
import { playSfx } from './audio.js';

let bayAutoQueueTimerSec = 0;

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
  return Boolean(car && getCarClassConfig(car.class).isEv);
}

export function getTireName(tireType) {
  const cfg = CONFIG.CARS.TIRES[tireType] || CONFIG.CARS.TIRES.allseason;
  return L(cfg.ru, cfg.en);
}

export function calculateCarValuation(car) {
  if (!car) return 0;
  const conditionFactor = 0.35 + 0.65 * (car.condition / 100);
  const brokenFactor = car.isBroken ? 0.65 : 1.0;
  return Math.round(car.purchasePrice * CONFIG.CARS.DEPRECIATION_FACTOR_FOR_VALUATION * conditionFactor * brokenFactor);
}

export function evaluateTireSeasonFit(tireType, seasonIndex = getState().gameTime.seasonIndex) {
  const season = getCurrentSeasonConfig(seasonIndex);

  if (season.id === 'winter') {
    if (tireType === 'winter') {
      return { wrongSeason: false, missingWinterInWinter: false, wearMultiplier: 1.0, warningText: '' };
    }
    if (tireType === 'summer') {
      return {
        wrongSeason: true,
        missingWinterInWinter: true,
        wearMultiplier: CONFIG.CARS.THRESHOLDS.WRONG_SEASON_TIRE_WEAR_MULTIPLIER,
        warningText: L('Летние шины зимой! (−1.15★)', 'Summer tires in winter! (−1.15★)')
      };
    }
    return {
      wrongSeason: false,
      missingWinterInWinter: true,
      wearMultiplier: 1.25,
      warningText: L('Зимой нужны зимние шины (−0.75★)', 'Winter tires needed in winter (−0.75★)')
    };
  }

  if (season.id === 'summer' && tireType === 'winter') {
    return {
      wrongSeason: true,
      missingWinterInWinter: false,
      wearMultiplier: CONFIG.CARS.THRESHOLDS.WRONG_SEASON_TIRE_WEAR_MULTIPLIER,
      warningText: L('Шипы летом! Быстрый износ (−0.4★)', 'Studded tires in summer! (−0.4★)')
    };
  }

  return {
    wrongSeason: false,
    missingWinterInWinter: false,
    wearMultiplier: season.id === 'summer' && tireType === 'summer' ? 0.85 : 1.0,
    warningText: ''
  };
}

export function checkCarReadyForTrip(car) {
  if (!car) return { ready: false, reason: L('Авто не найдено', 'Car not found') };
  const state = getState();
  if (state.upkeepHalted) {
    return { ready: false, reason: L('Парк остановлен из-за долга', 'Fleet halted due to unpaid upkeep') };
  }
  if (car.isBroken) {
    return { ready: false, reason: L('Сломана — нужен пост СТО', 'Broken — needs Workshop') };
  }
  if (car.status === 'on_trip') {
    return { ready: false, reason: L('Уже в рейсе', 'Already on a trip') };
  }
  if (car.status === 'awaiting_manual') {
    return { ready: false, reason: L('Ждёт обслуживания на посту базы', 'Waiting at service bay') };
  }
  if (car.status === 'in_service' || car.status === 'in_repair') {
    return { ready: false, reason: L('Обслуживается на посту', 'In service bay') };
  }
  if (car.fuel <= 4) {
    return { ready: false, reason: isElectricCar(car) ? L('Разряжена батарея', 'Battery empty') : L('Пустой бак', 'Empty fuel tank') };
  }
  if (car.tires.condition <= 3) {
    return { ready: false, reason: L('Шины изношены', 'Tires worn out') };
  }
  return { ready: true, reason: '' };
}

// --- ПОКУПКА И ПРОДАЖА АВТОМОБИЛЕЙ (С УЧЁТОМ ВМЕСТИМОСТИ НАВЕСА ПАРКОВКИ) ---

export function generateUsedCarOffers() {
  const catalog = CONFIG.CARS.CATALOG;
  const econPool = catalog.filter((c) => c.carClass === 'economy');
  const comfPool = catalog.filter((c) => c.carClass === 'comfort');
  const evPool = catalog.filter((c) => c.carClass === 'electro');
  const highPool = catalog.filter((c) => c.carClass === 'business' || c.carClass === 'electro');
  const pools = [econPool, comfPool, evPool, highPool];
  const um = CONFIG.CARS.USED_MARKET;
  const workshopReveals = hasWorkshopDiagnostic();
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
    const price = Math.round((template.price * (1 - discount)) / 1000) * 1000;

    offers.push({
      id: generateId('used'),
      modelKey: template.key,
      name: `${template.ru} (б/у)`,
      nameEn: `${template.en} (Used)`,
      class: template.carClass,
      price,
      newPrice: template.price,
      discountPercent: Math.round(discount * 100),
      condition,
      parts: { engine, suspension },
      tireType: 'allseason',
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

export function canBuyNewCar(catalogKey) {
  const state = getState();
  const item = CONFIG.CARS.CATALOG.find((c) => c.key === catalogKey);
  if (!item) return { ok: false, reason: L('Модель не найдена', 'Model not found') };
  const cap = getParkingCapacity();
  if (state.cars.length >= cap) {
    return {
      ok: false,
      reason: L(`Нет мест под навесом (${state.cars.length}/${cap}) — расширьте парковку`, `Parking full (${state.cars.length}/${cap}) — expand Canopy`)
    };
  }
  if (state.money < item.price) {
    return { ok: false, reason: L(`Нужно ${formatNumber(item.price)} ₽`, `Need ${formatNumber(item.price)} ₽`) };
  }
  return { ok: true, item, reason: '' };
}

export function buyNewCar(catalogKey) {
  const check = canBuyNewCar(catalogKey);
  if (!check.ok) return check;
  const { item } = check;
  const classCfg = getCarClassConfig(item.carClass);

  adjustMoney(-item.price, 'car_purchase', { modelKey: item.key, isUsed: false });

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
    tires: {
      type: getState().gameTime.seasonIndex === 3 ? 'winter' : 'allseason',
      condition: 100
    },
    ownedTireSets: { allseason: true, winter: getState().gameTime.seasonIndex === 3, summer: false },
    mileage: 12,
    isUsed: false,
    hasHiddenDefect: false,
    defectRevealed: true,
    isBroken: false,
    status: 'idle',
    inCity: false,
    serviceTask: null,
    purchasePrice: item.price,
    dailyUpkeep: classCfg.dailyUpkeep
  };

  addCar(car);
  playSfx('cash');
  pushFloatingFeedback({
    text: `🚘 ${getCarDisplayName(car)}!`,
    subtext: L(classCfg.ru, classCfg.en),
    color: '#4ade80'
  });
  return { ok: true, car };
}

export function canBuyUsedCar(offerId) {
  const state = getState();
  const offer = state.usedCarMarket.offers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: L('Уже продано', 'Offer expired') };
  const cap = getParkingCapacity();
  if (state.cars.length >= cap) {
    return {
      ok: false,
      reason: L(`Нет мест под навесом (${state.cars.length}/${cap})`, `Parking full (${state.cars.length}/${cap})`)
    };
  }
  if (state.money < offer.price) {
    return { ok: false, reason: L(`Нужно ${formatNumber(offer.price)} ₽`, `Need ${formatNumber(offer.price)} ₽`) };
  }
  return { ok: true, offer, reason: '' };
}

export function buyUsedCar(offerId) {
  const check = canBuyUsedCar(offerId);
  if (!check.ok) return check;
  const { offer } = check;
  const classCfg = getCarClassConfig(offer.class);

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
    tires: { type: offer.tireType, condition: offer.tireCondition },
    ownedTireSets: { allseason: true, winter: false, summer: false },
    mileage: offer.mileage,
    isUsed: true,
    hasHiddenDefect: offer.hasHiddenDefect,
    defectRevealed: hasWorkshopDiagnostic() || offer.defectRevealed,
    isBroken: false,
    status: 'idle',
    inCity: false,
    serviceTask: null,
    purchasePrice: offer.price,
    dailyUpkeep: classCfg.dailyUpkeep
  };

  addCar(car);
  playSfx('cash');
  pushFloatingFeedback({
    text: `🔑 ${getCarDisplayName(car)}`,
    subtext: L('Покупка с пробегом', 'Used car acquired'),
    color: '#86efac'
  });
  return { ok: true, car };
}

export function canSellCar(carId) {
  const state = getState();
  if (state.cars.length <= 1) return { ok: false, reason: L('Последняя машина парка', 'Cannot sell last car') };
  const car = getCarById(carId);
  if (!car) return { ok: false, reason: L('Авто не найдено', 'Car not found') };
  if (car.status === 'on_trip') return { ok: false, reason: L('Машина в поездке', 'Car is on a trip') };
  return { ok: true, price: Math.round(calculateCarValuation(car) * 0.85), reason: '' };
}

export function sellCar(carId) {
  const check = canSellCar(carId);
  if (!check.ok) return check;
  const car = getCarById(carId);
  removeCar(carId);
  adjustMoney(check.price, 'bonus', { reason: 'sell_car', carId });
  playSfx('cash');
  pushFloatingFeedback({
    text: `+${formatNumber(check.price)} ₽`,
    subtext: getCarDisplayName(car),
    color: '#fbbf24'
  });
  return { ok: true, price: check.price };
}

// --- ОБСЛУЖИВАНИЕ НА 3D-ПОСТАХ БАЗЫ (РУЧНЫЕ МИНИ-МЕХАНИКИ + АВТО-ПЕРСОНАЛ) ---

export function getZoneAndRoleForService(serviceType) {
  if (serviceType === 'refuel') return { zoneId: 'fuel_station', roleId: 'fueler' };
  if (serviceType === 'wash') return { zoneId: 'car_wash', roleId: 'washer' };
  return { zoneId: 'workshop', roleId: 'mechanic' };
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

export function sendCarToBay(carId, serviceType, targetTireType = null, { silent = false } = {}) {
  const car = getCarById(carId);
  if (!car) return { ok: false, reason: L('Авто не найдено', 'Car not found') };
  if (car.status === 'on_trip') return { ok: false, reason: L('Машина выполняет заказ', 'Car is on a trip') };
  if (car.status !== 'idle') return { ok: false, reason: L('Уже на посту обслуживания', 'Already in bay') };

  if (serviceType === 'refuel' && car.fuel >= 98) {
    return { ok: false, reason: L('Бак уже полон', 'Tank already full') };
  }
  if (serviceType === 'wash' && car.cleanliness >= 97) {
    return { ok: false, reason: L('Кузов уже чистый', 'Already clean') };
  }
  if (
    serviceType === 'maintenance' &&
    !car.isBroken &&
    car.parts.engine >= 96 &&
    car.parts.suspension >= 96 &&
    car.tires.condition >= 90
  ) {
    return { ok: false, reason: L('ТО пока не требуется', 'Maintenance not needed') };
  }

  const actualType = serviceType === 'maintenance' && car.isBroken ? 'repair' : serviceType;
  const { zoneId, roleId } = getZoneAndRoleForService(actualType);

  if (isStationBroken(zoneId)) {
    return {
      ok: false,
      reason: L('Станция сломана — почините её на 3D-карте!', 'Station broken — repair it on the map!')
    };
  }

  const busyInZone = getActiveCarsInZone(zoneId);
  const bayCap = getServiceBayCapacity(zoneId);
  if (busyInZone.length >= bayCap) {
    return {
      ok: false,
      reason: L('Все посты этой зоны заняты', 'All bays in this station are busy')
    };
  }

  const baySlotIndex = busyInZone.length;
  const staffLvl = getStaffLevel(roleId);

  if (staffLvl >= 1) {
    // На посту есть сотрудник — авто едет к посту, обслуживание стартует строго после подъезда
    const roleCfg = CONFIG.STAFF_ROLES[roleId];
    const baseSec = roleCfg.serviceSecByLevel[staffLvl] || 5.0;
    const speedMult = getStationSpeedMultiplier(zoneId);
    const durationSec = Math.max(1.2, Math.round(((actualType === 'repair' ? baseSec * 1.45 : baseSec) / speedMult) * 10) / 10);

    updateCar(car.id, (c) => {
      c.status = actualType === 'repair' ? 'in_repair' : 'in_service';
      c.inCity = false;
      c.serviceTask = {
        type: actualType,
        zoneId,
        roleId,
        baySlotIndex,
        remainingSec: durationSec,
        totalSec: durationSec,
        targetTireType: targetTireType || c.tires.type,
        arrivedAtBay: false
      };
    });
  } else {
    // На посту нет сотрудника — машина едет в бокс и откроет мини-игру только после подъезда к точке
    updateCar(car.id, (c) => {
      c.status = 'awaiting_manual';
      c.inCity = false;
      c.serviceTask = {
        type: actualType,
        zoneId,
        roleId,
        baySlotIndex,
        remainingSec: 0,
        totalSec: 0,
        targetTireType: targetTireType || c.tires.type,
        arrivedAtBay: false
      };
    });
  }

  if (!silent) {
    playSfx('click');
  }
  emitEvent('car_service_started', { carId: car.id, serviceType: actualType, manualWait: staffLvl === 0 });
  return { ok: true, manualWait: staffLvl === 0 };
}

export function openMiniGameForWaitingCar(carId) {
  const car = getCarById(carId);
  if (!car || car.status !== 'awaiting_manual' || !car.serviceTask || !car.serviceTask.arrivedAtBay) return false;
  if (isStationBroken(car.serviceTask.zoneId)) return false;

  const taskType = car.serviceTask.type;
  const kind = taskType === 'refuel' ? 'refuel' : taskType === 'wash' ? 'wash' : 'repair';

  // Рассчитываем целевой объём для мини-игры
  const missingRatio = clamp((100 - car.fuel) / 100, 0.12, 0.95);
  const fullCapUnits = isElectricCar(car)
    ? CONFIG.WAREHOUSE.RESOURCES.energy.kwhPerCar
    : CONFIG.WAREHOUSE.RESOURCES.fuel.tankLitersPerCar;
  const targetUnits = Math.max(6, Math.round(fullCapUnits * missingRatio));

  setActiveMiniGame({
    carId: car.id,
    kind,
    serviceType: taskType,
    isEv: isElectricCar(car),
    targetUnits,
    maxUnits: fullCapUnits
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
  let contractorUsed = false;

  if (task.type === 'refuel') {
    const ev = isElectricCar(car);
    const resId = ev ? 'energy' : 'fuel';
    const fullUnits = ev
      ? CONFIG.WAREHOUSE.RESOURCES.energy.kwhPerCar
      : CONFIG.WAREHOUSE.RESOURCES.fuel.tankLitersPerCar;
    const needed = Math.max(2, ((100 - car.fuel) / 100) * fullUnits + Math.max(0, overfillUnits));
    const res = consumeWarehouseResource(resId, needed, 'fuel');
    contractorUsed = res.fromContractor > 0.1;

    updateCar(car.id, (c) => {
      c.fuel = 100;
      c.status = 'idle';
      c.serviceTask = null;
    });

    state.lifetimeStats.refuelsDone = (state.lifetimeStats.refuelsDone || 0) + 1;
    feedbackText = ev
      ? L('⚡ Заряжено 100%!', '⚡ Charged 100%!')
      : qualityGrade === 'perfect'
        ? L('⛽ Точно в цель! Бак 100%', '⛽ Bullseye! Tank 100%')
        : L('⛽ Заправлено 100%!', '⛽ Refueled 100%!');
  } else if (task.type === 'wash') {
    const res = consumeWarehouseResource('chem', CONFIG.WAREHOUSE.RESOURCES.chem.perWash, 'wash');
    contractorUsed = res.fromContractor > 0.1;

    updateCar(car.id, (c) => {
      c.cleanliness = 100;
      c.status = 'idle';
      c.serviceTask = null;
    });

    state.lifetimeStats.washesDone = (state.lifetimeStats.washesDone || 0) + 1;
    feedbackText = L('🚿 Кузов сияет 100%!', '🚿 Sparkling clean 100%!');
  } else if (task.type === 'maintenance' || task.type === 'repair') {
    const kits =
      task.type === 'repair'
        ? CONFIG.WAREHOUSE.RESOURCES.parts.perRepair
        : CONFIG.WAREHOUSE.RESOURCES.parts.perMaint;
    const res = consumeWarehouseResource('parts', kits, 'repairs');
    contractorUsed = res.fromContractor > 0.1;

    updateCar(car.id, (c) => {
      c.isBroken = false;
      c.hasHiddenDefect = false;
      c.defectRevealed = true;
      c.parts.engine = 100;
      c.parts.suspension = 100;
      c.tires.condition = Math.max(c.tires.condition, 88);
      c.status = 'idle';
      c.serviceTask = null;
    });

    state.lifetimeStats.repairsDone = (state.lifetimeStats.repairsDone || 0) + 1;
    feedbackText = L('🔧 Узлы 100% исправны!', '🔧 Restored to 100%!');
  } else if (task.type === 'tire_change') {
    const desired = task.targetTireType || car.tires.type;
    const needNewSet = !car.ownedTireSets?.[desired] || car.tires.condition < 55;
    if (needNewSet) {
      const res = consumeWarehouseResource('tires', 1, 'repairs');
      contractorUsed = res.fromContractor > 0.1;
    }

    updateCar(car.id, (c) => {
      c.tires.type = desired;
      c.tires.condition = needNewSet ? 100 : Math.max(c.tires.condition, 88);
      c.ownedTireSets[desired] = true;
      c.status = 'idle';
      c.serviceTask = null;
    });

    state.lifetimeStats.repairsDone = (state.lifetimeStats.repairsDone || 0) + 1;
    feedbackText = `🛞 ${getTireName(desired)}!`;
  }

  if (manual) {
    state.lifetimeStats.manualServicesDone = (state.lifetimeStats.manualServicesDone || 0) + 1;
    if (qualityGrade === 'perfect') {
      adjustMoney(250, 'bonus', { reason: 'perfect_manual' });
      feedbackText += ' (+250 ₽)';
    }
  }

  if (state.runtime.activeMiniGame?.carId === car.id) {
    setActiveMiniGame(null);
  }

  playSfx('service_done');
  pushFloatingFeedback({
    text: feedbackText,
    subtext: contractorUsed
      ? L('Пустой склад — оплачено подрядчику', 'Empty stock — contractor billed')
      : getCarDisplayName(car),
    color: contractorUsed ? '#fbbf24' : '#4ade80'
  });

  recordStationUseAndMaybeBreak(task.zoneId);
  emitEvent('car_service_completed', { carId: car.id, serviceType: task.type, manual });
  return car;
}

export function findBestCarForInstantAdRepair() {
  const state = getState();
  const broken = state.cars.find((c) => c.isBroken || c.status === 'in_repair');
  if (broken) return broken;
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

  updateCar(target.id, (c) => {
    c.isBroken = false;
    c.hasHiddenDefect = false;
    c.defectRevealed = true;
    c.parts.engine = 100;
    c.parts.suspension = 100;
    c.tires.condition = 100;
    c.fuel = 100;
    c.cleanliness = 100;
    if (c.status !== 'on_trip') {
      c.status = 'idle';
      c.serviceTask = null;
    }
  });

  if (getState().runtime.activeMiniGame?.carId === target.id) {
    setActiveMiniGame(null);
  }

  playSfx('service_done');
  pushFloatingFeedback({
    text: `🎬 ${getCarDisplayName(target)} — 100%!`,
    subtext: L('Полное ТО, мойка и бак', 'Full repair, wash & tank'),
    color: '#4ade80'
  });
  emitEvent('car_service_completed', { carId: target.id, serviceType: 'repair', viaAd: true });
  return target;
}

export function applyTripStepWearToCar(car, deltaKm, driverSkill = 3, dtGameHours = 0) {
  const classCfg = getCarClassConfig(car.class);
  const season = getCurrentSeasonConfig();
  const tireFit = evaluateTireSeasonFit(car.tires.type, season.index);

  const skillFactor = Math.max(0.55, 1 - (driverSkill - 1) * CONFIG.DRIVERS.SKILL_WEAR_REDUCTION_PER_STAR);
  const waxFactor = hasResearch('ceramic_wax') ? 0.7 : 1.0;
  const oilFactor = hasResearch('synthetic_oil') ? 0.75 : 1.0;

  const fuelUsed = deltaKm * classCfg.fuelPerKm * season.fuelMultiplier;
  const dirtAdded = deltaKm * classCfg.dirtPerKm * season.dirtMultiplier * waxFactor;
  const engineWear = deltaKm * classCfg.wearEnginePerKm * skillFactor * oilFactor;
  const suspensionWear = deltaKm * classCfg.wearSuspensionPerKm * skillFactor * oilFactor;
  const tireWear =
    deltaKm * classCfg.wearTiresPerKm * season.tireWearMultiplier * tireFit.wearMultiplier * skillFactor;

  let brokeNow = false;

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
    if (tireFit.missingWinterInWinter) {
      hourlyRisk += CONFIG.CARS.THRESHOLDS.WINTER_NO_WINTER_TIRES_EXTRA_BREAKDOWN;
    }

    if (hourlyRisk > 0 && Math.random() < hourlyRisk * dtGameHours) {
      updateCar(car.id, (c) => {
        c.isBroken = true;
        c.defectRevealed = true;
      });
      brokeNow = true;
    }
  }

  return brokeNow;
}

export function doesCarNeedBaseService(car) {
  if (!car) return false;
  if (car.isBroken) return true;
  if (car.fuel < CONFIG.CARS.THRESHOLDS.AUTO_REFUEL_BELOW) return true;
  if (car.cleanliness < CONFIG.CARS.THRESHOLDS.AUTO_WASH_BELOW) return true;
  if (Math.min(car.parts.engine, car.parts.suspension, car.tires.condition) < CONFIG.CARS.THRESHOLDS.AUTO_MAINT_BELOW) {
    return true;
  }
  const season = getCurrentSeasonConfig();
  if (season.id === 'winter' && car.tires.type !== 'winter') return true;
  if (season.id === 'summer' && car.tires.type === 'winter') return true;
  return false;
}

function autoDispatchIdleCarsToBays() {
  const state = getState();
  const season = getCurrentSeasonConfig();
  const operatorActive = getStaffLevel('dispatcher') >= 1 && state.settings.autoAssignOrders !== false;

  for (const car of state.cars) {
    if (car.status !== 'idle') continue;

    if (car.inCity) {
      const assignedDrv = state.drivers.find((d) => d.assignedCarId === car.id);
      const keepInCity =
        operatorActive &&
        !state.upkeepHalted &&
        !doesCarNeedBaseService(car) &&
        Boolean(assignedDrv && assignedDrv.status === 'working' && assignedDrv.currentStamina > 0.25);
      if (keepInCity) continue;
      car.inCity = false;
    }

    // 1. Поломка — сразу на пост СТО
    if (car.isBroken) {
      sendCarToBay(car.id, 'repair', null, { silent: true });
      continue;
    }

    // 2. В самом начале игры мягко подаём стартовую Гранту сначала на ТРК, а затем на Мойку, чтобы показать тактильные посты!
    const isStarterRefuelHook =
      state.lifetimeStats.refuelsDone === 0 && car.id === 'car_starter_1' && car.fuel < 60;
    if (car.fuel < CONFIG.CARS.THRESHOLDS.AUTO_REFUEL_BELOW || isStarterRefuelHook) {
      sendCarToBay(car.id, 'refuel', null, { silent: true });
      continue;
    }

    const isStarterWashHook =
      state.lifetimeStats.refuelsDone >= 1 &&
      state.lifetimeStats.washesDone === 0 &&
      car.id === 'car_starter_1' &&
      car.cleanliness < 75;
    if (car.cleanliness < CONFIG.CARS.THRESHOLDS.AUTO_WASH_BELOW || isStarterWashHook) {
      sendCarToBay(car.id, 'wash', null, { silent: true });
      continue;
    }

    // 3. Сезонная переобувка при наличии механика СТО (зимой — шипы, летом — снятие шипов)
    if (getStaffLevel('mechanic') >= 1) {
      if (season.id === 'winter' && car.tires.type !== 'winter') {
        sendCarToBay(car.id, 'tire_change', 'winter', { silent: true });
        continue;
      }
      if (season.id === 'summer' && car.tires.type === 'winter') {
        const summerChoice = car.ownedTireSets?.summer ? 'summer' : 'allseason';
        sendCarToBay(car.id, 'tire_change', summerChoice, { silent: true });
        continue;
      }
    }

    // 4. Плановое ТО при износе узлов или шин
    if (
      Math.min(car.parts.engine, car.parts.suspension, car.tires.condition) < CONFIG.CARS.THRESHOLDS.AUTO_MAINT_BELOW &&
      getStaffLevel('mechanic') >= 1
    ) {
      sendCarToBay(car.id, 'maintenance', null, { silent: true });
    }
  }
}

export function tickCars(dtSec) {
  ensureUsedMarketPopulated();
  const state = getState();

  bayAutoQueueTimerSec += dtSec;
  if (bayAutoQueueTimerSec >= 0.9) {
    bayAutoQueueTimerSec = 0;
    autoDispatchIdleCarsToBays();
  }

  for (const car of state.cars) {
    // Если машина ждала ручного обслуживания, но игрок только что нанял сотрудника на этот пост — сотрудник перехватывает!
    if (car.status === 'awaiting_manual' && car.serviceTask) {
      const staffLvl = getStaffLevel(car.serviceTask.roleId);
      if (staffLvl >= 1 && state.runtime.activeMiniGame?.carId !== car.id) {
        const roleCfg = CONFIG.STAFF_ROLES[car.serviceTask.roleId];
        const dur = Math.max(
          1.2,
          (roleCfg.serviceSecByLevel[staffLvl] || 4.5) / getStationSpeedMultiplier(car.serviceTask.zoneId)
        );
        car.status = car.serviceTask.type === 'repair' ? 'in_repair' : 'in_service';
        car.serviceTask.remainingSec = dur;
        car.serviceTask.totalSec = dur;
      }
      continue;
    }

    if ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask) {
      if (!car.serviceTask.arrivedAtBay || isStationBroken(car.serviceTask.zoneId)) continue;
      car.serviceTask.remainingSec -= dtSec;
      if (car.serviceTask.remainingSec <= 0) {
        completeCarBayService(car.id, { manual: false });
      }
    }
  }
}

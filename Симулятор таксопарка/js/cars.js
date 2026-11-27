// js/cars.js
// Управление автопарком: покупка новых и б/у машин, износ 3 узлов, топливо, чистота, шины, ТО и ремонт

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  computeOverallCondition,
  getCarById,
  addCar,
  removeCar,
  updateCar,
  setUsedCarMarket,
  removeUsedCarOffer,
  unlockPermanentWinterTires,
  adjustMoney,
  advanceTutorialByStepId,
  pushFloatingFeedback,
  emitEvent
} from './state.js';
import { getTotalGameHoursElapsed, getCurrentSeasonConfig } from './time.js';
import {
  calculateServiceTerms,
  hasWorkshopDiagnostic,
  hasTireShopBuilt
} from './buildings.js';
import { calculateCarValuation } from './economy.js';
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

export function getTireName(tireType) {
  return CONFIG.CARS.TIRES[tireType]?.name || 'Всесезонные';
}

// Проверка соответствия шин текущему сезону
export function evaluateTireSeasonFit(tireType, seasonIndex = getState().gameTime.seasonIndex) {
  const season = getCurrentSeasonConfig(seasonIndex);

  if (season.id === 'winter') {
    if (tireType === 'winter') {
      return {
        wrongSeason: false,
        missingWinterInWinter: false,
        wearMultiplier: 1.0,
        warningText: ''
      };
    }
    if (tireType === 'summer') {
      return {
        wrongSeason: true,
        missingWinterInWinter: true,
        wearMultiplier: CONFIG.CARS.THRESHOLDS.WRONG_SEASON_TIRE_WEAR_MULTIPLIER,
        warningText: 'Летняя резина зимой! Опасно (−1.2★ и быстрый износ)'
      };
    }
    // Всесезонная зимой: не запрещённая как летняя, но даёт зимний штраф −0.8★ без зимних шин
    return {
      wrongSeason: false,
      missingWinterInWinter: true,
      wearMultiplier: 1.25,
      warningText: 'Зимой нужна зимняя резина (штраф −0.8★)'
    };
  }

  if (season.id === 'summer') {
    if (tireType === 'winter') {
      return {
        wrongSeason: true,
        missingWinterInWinter: false,
        wearMultiplier: CONFIG.CARS.THRESHOLDS.WRONG_SEASON_TIRE_WEAR_MULTIPLIER,
        warningText: 'Зимние шипы летом! Штраф −0.4★ и быстрый износ'
      };
    }
    if (tireType === 'summer') {
      return {
        wrongSeason: false,
        missingWinterInWinter: false,
        wearMultiplier: CONFIG.CARS.THRESHOLDS.SUMMER_TIRES_OPTIMAL_WEAR_MULTIPLIER,
        warningText: ''
      };
    }
    return {
      wrongSeason: false,
      missingWinterInWinter: false,
      wearMultiplier: 1.0,
      warningText: ''
    };
  }

  // Весна / Осень
  return {
    wrongSeason: false,
    missingWinterInWinter: false,
    wearMultiplier: 1.0,
    warningText: ''
  };
}

// Может ли машина выйти на линию и взять заказ прямо сейчас
export function checkCarReadyForTrip(car) {
  if (!car) return { ready: false, reason: 'Автомобиль не найден' };
  const state = getState();
  if (state.upkeepHalted) {
    return { ready: false, reason: 'Парк остановлен: нет денег на суточное содержание' };
  }
  if (car.isBroken) {
    return { ready: false, reason: 'Машина сломана — требуется капремонт' };
  }
  if (car.status === 'on_trip') {
    return { ready: false, reason: 'Уже выполняет заказ' };
  }
  if (car.status === 'in_service' || car.status === 'in_repair') {
    return { ready: false, reason: 'Находится на обслуживании' };
  }
  if (car.fuel <= 2) {
    return { ready: false, reason: 'Пустой бак — нужна заправка' };
  }
  if (car.tires.condition <= 2) {
    return { ready: false, reason: 'Шины полностью стёрты — нужен шиномонтаж' };
  }
  return { ready: true, reason: '' };
}

// Генерация предложений рынка б/у автомобилей
export function generateUsedCarOffers() {
  const catalog = CONFIG.CARS.CATALOG;
  const um = CONFIG.CARS.USED_MARKET;
  const workshopReveals = hasWorkshopDiagnostic();
  const offers = [];

  for (let i = 0; i < um.OFFERS_COUNT; i += 1) {
    const template = catalog[randomInt(0, catalog.length - 1)];
    const discount = randomRange(um.DISCOUNT_MIN, um.DISCOUNT_MAX);
    const wearAvg = randomRange(um.INITIAL_WEAR_MIN, um.INITIAL_WEAR_MAX);

    const engine = clamp(Math.round(100 - wearAvg + randomRange(-10, 10)), 22, 82);
    const suspension = clamp(Math.round(100 - wearAvg + randomRange(-10, 10)), 22, 82);
    const tireCondition = clamp(Math.round(100 - wearAvg + randomRange(-12, 12)), 25, 85);
    const condition = computeOverallCondition(engine, suspension, tireCondition);

    const mileage = randomInt(um.MILEAGE_MIN, um.MILEAGE_MAX);
    const hasHiddenDefect = Math.random() < um.HIDDEN_DEFECT_CHANCE;
    const price = Math.round((template.price * (1 - discount)) / 1000) * 1000;

    offers.push({
      id: generateId('used'),
      modelKey: template.key,
      name: `${template.name} (б/у)`,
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

  const nextRefresh = getTotalGameHoursElapsed() + um.REFRESH_HOURS;
  setUsedCarMarket(offers, nextRefresh);
  return offers;
}

export function ensureUsedMarketPopulated() {
  const state = getState();
  const totalHours = getTotalGameHoursElapsed();
  if (
    state.usedCarMarket.offers.length === 0 ||
    totalHours >= state.usedCarMarket.nextRefreshTotalHours
  ) {
    generateUsedCarOffers();
  } else if (hasWorkshopDiagnostic()) {
    // Если построили мастерскую — открываем скрытые дефекты в текущем списке
    for (const offer of state.usedCarMarket.offers) {
      offer.defectRevealed = true;
    }
  }
}

export function canBuyNewCar(catalogKey) {
  const item = CONFIG.CARS.CATALOG.find((c) => c.key === catalogKey);
  if (!item) return { ok: false, reason: 'Модель не найдена' };
  const state = getState();
  if (state.money < item.price) {
    return {
      ok: false,
      reason: `Не хватает ${Math.round(item.price - state.money).toLocaleString('ru-RU')} ₽`
    };
  }
  return { ok: true, item, reason: '' };
}

export function buyNewCar(catalogKey) {
  const check = canBuyNewCar(catalogKey);
  if (!check.ok) return check;

  const { item } = check;
  const classCfg = getCarClassConfig(item.carClass);
  const state = getState();

  adjustMoney(-item.price, 'car_purchase', { modelKey: item.key, isUsed: false });

  const car = {
    id: generateId('car'),
    modelKey: item.key,
    name: item.name,
    class: item.carClass,
    condition: 100,
    parts: { engine: 100, suspension: 100 },
    fuel: 100,
    cleanliness: 100,
    tires: {
      type: state.gameTime.seasonIndex === 3 && state.permanentWinterTiresUnlocked ? 'winter' : 'allseason',
      condition: 100
    },
    ownedTireSets: {
      allseason: true,
      winter: Boolean(state.permanentWinterTiresUnlocked),
      summer: false
    },
    mileage: 15,
    isUsed: false,
    hasHiddenDefect: false,
    defectRevealed: true,
    isBroken: false,
    status: 'idle',
    serviceTask: null,
    purchasePrice: item.price,
    dailyUpkeep: classCfg.dailyUpkeep
  };

  addCar(car);
  playSfx('cash');
  pushFloatingFeedback({
    text: `Куплено: ${car.name}!`,
    subtext: `Класс «${classCfg.name}»`,
    color: '#66bb6a'
  });

  return { ok: true, car };
}

export function canBuyUsedCar(offerId) {
  const state = getState();
  const offer = state.usedCarMarket.offers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: 'Предложение уже куплено или обновилось' };
  if (state.money < offer.price) {
    return {
      ok: false,
      reason: `Не хватает ${Math.round(offer.price - state.money).toLocaleString('ru-RU')} ₽`
    };
  }
  return { ok: true, offer, reason: '' };
}

export function buyUsedCar(offerId) {
  const check = canBuyUsedCar(offerId);
  if (!check.ok) return check;

  const { offer } = check;
  const classCfg = getCarClassConfig(offer.class);
  const state = getState();

  adjustMoney(-offer.price, 'car_purchase', { modelKey: offer.modelKey, isUsed: true });
  removeUsedCarOffer(offer.id);

  const car = {
    id: generateId('car'),
    modelKey: offer.modelKey,
    name: offer.name,
    class: offer.class,
    condition: offer.condition,
    parts: {
      engine: offer.parts.engine,
      suspension: offer.parts.suspension
    },
    fuel: randomInt(35, 80),
    cleanliness: randomInt(50, 85),
    tires: {
      type: offer.tireType,
      condition: offer.tireCondition
    },
    ownedTireSets: {
      allseason: true,
      winter: Boolean(state.permanentWinterTiresUnlocked),
      summer: false
    },
    mileage: offer.mileage,
    isUsed: true,
    hasHiddenDefect: offer.hasHiddenDefect,
    defectRevealed: hasWorkshopDiagnostic() || offer.defectRevealed,
    isBroken: false,
    status: 'idle',
    serviceTask: null,
    purchasePrice: offer.price,
    dailyUpkeep: classCfg.dailyUpkeep
  };

  addCar(car);
  playSfx('cash');
  pushFloatingFeedback({
    text: `Сделка на б/у рынке!`,
    subtext: car.name,
    color: '#81c784'
  });

  return { ok: true, car };
}

export function canSellCar(carId) {
  const state = getState();
  if (state.cars.length <= 1) {
    return { ok: false, reason: 'Нельзя продать единственную машину таксопарка' };
  }
  const car = getCarById(carId);
  if (!car) return { ok: false, reason: 'Машина не найдена' };
  if (car.status !== 'idle') {
    return { ok: false, reason: 'Машина занята (в поездке или сервисе)' };
  }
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
    text: `Продано: +${check.price.toLocaleString('ru-RU')} ₽`,
    subtext: car?.name || '',
    color: '#ffd54f'
  });
  return { ok: true, price: check.price };
}

// --- Сервисные операции (Заправка, Мойка, ТО, Ремонт, Шиномонтаж) ---

export function previewCarService(carId, serviceType, targetTireType = null) {
  const car = getCarById(carId);
  if (!car) return { ok: false, reason: 'Автомобиль не найден' };
  if (car.status === 'on_trip') return { ok: false, reason: 'Машина сейчас на заказе' };
  if (car.status === 'in_service' || car.status === 'in_repair') {
    return { ok: false, reason: 'Уже на обслуживании' };
  }

  const state = getState();

  if (serviceType === 'refuel') {
    if (car.fuel >= 99) return { ok: false, reason: 'Бак уже полон (100%)' };
    const missingRatio = (100 - car.fuel) / 100;
    const terms = calculateServiceTerms('refuel', { fuelMissingRatio: missingRatio });
    if (state.money < terms.cost) {
      return { ok: false, ...terms, reason: `Нужно ${terms.cost.toLocaleString('ru-RU')} ₽` };
    }
    return { ok: true, ...terms, reason: '' };
  }

  if (serviceType === 'wash') {
    if (car.cleanliness >= 98) return { ok: false, reason: 'Кузов и салон уже чистые' };
    const terms = calculateServiceTerms('wash');
    if (state.money < terms.cost) {
      return { ok: false, ...terms, reason: `Нужно ${terms.cost.toLocaleString('ru-RU')} ₽` };
    }
    return { ok: true, ...terms, reason: '' };
  }

  if (serviceType === 'maintenance') {
    if (car.isBroken) return { ok: false, reason: 'Машина сломана — нужен капремонт' };
    if (car.parts.engine >= 98 && car.parts.suspension >= 98) {
      return { ok: false, reason: 'Узлы в отличном состоянии, ТО не требуется' };
    }
    const terms = calculateServiceTerms('maintenance');
    if (state.money < terms.cost) {
      return { ok: false, ...terms, reason: `Нужно ${terms.cost.toLocaleString('ru-RU')} ₽` };
    }
    return { ok: true, ...terms, reason: '' };
  }

  if (serviceType === 'repair') {
    if (!car.isBroken && !car.hasHiddenDefect) {
      return { ok: false, reason: 'Машина не сломана (используйте плановое ТО в 3 раза дешевле)' };
    }
    const terms = calculateServiceTerms('repair');
    if (state.money < terms.cost) {
      return { ok: false, ...terms, reason: `Нужно ${terms.cost.toLocaleString('ru-RU')} ₽` };
    }
    return { ok: true, ...terms, reason: '' };
  }

  if (serviceType === 'tire_change') {
    const desiredType = targetTireType || car.tires.type;
    const sameTypeFresh = desiredType === car.tires.type && car.tires.condition >= 96;
    if (sameTypeFresh) {
      return { ok: false, reason: 'Эти шины уже установлены и почти новые' };
    }

    const alreadyOwned =
      Boolean(car.ownedTireSets?.[desiredType]) ||
      (desiredType === 'winter' && state.permanentWinterTiresUnlocked);

    // Если тот же тип просто износился (<55%), докупаем новый протектор (если это не вечный зимний комплект с Шиномонтажом)
    const wearReplacementNeeded =
      desiredType === car.tires.type &&
      car.tires.condition < 55 &&
      !(desiredType === 'winter' && state.permanentWinterTiresUnlocked);

    const includeSet = !alreadyOwned || wearReplacementNeeded;
    const terms = calculateServiceTerms('tire_change', { includeTireSetPurchase: includeSet });
    if (state.money < terms.cost) {
      return { ok: false, ...terms, includeSet, reason: `Нужно ${terms.cost.toLocaleString('ru-RU')} ₽` };
    }
    return { ok: true, ...terms, includeSet, desiredType, reason: '' };
  }

  return { ok: false, reason: 'Неизвестная услуга' };
}

export function startCarService(carId, serviceType, targetTireType = null) {
  const preview = previewCarService(carId, serviceType, targetTireType);
  if (!preview.ok) return preview;

  const categoryMap = {
    refuel: 'fuel',
    wash: 'wash',
    maintenance: 'repairs',
    repair: 'repairs',
    tire_change: 'repairs'
  };

  adjustMoney(-preview.cost, categoryMap[serviceType] || 'repairs', { carId, serviceType });

  updateCar(carId, (car) => {
    car.status = serviceType === 'repair' ? 'in_repair' : 'in_service';
    car.serviceTask = {
      type: serviceType,
      remainingSec: preview.durationSec,
      totalSec: preview.durationSec,
      usedOwnBuilding: preview.usedOwnBuilding,
      targetTireType: preview.desiredType || car.tires.type,
      includeSet: Boolean(preview.includeSet)
    };
  });

  if (serviceType === 'refuel') {
    advanceTutorialByStepId('refuel_car');
    emitEvent('car_service_started', { carId, serviceType: 'refuel' });
  } else if (serviceType === 'wash') {
    advanceTutorialByStepId('wash_car');
    emitEvent('car_service_started', { carId, serviceType: 'wash' });
  } else {
    emitEvent('car_service_started', { carId, serviceType });
  }

  playSfx('click');
  return { ok: true, ...preview };
}

function finishCarService(car) {
  const task = car.serviceTask;
  if (!task) return;

  updateCar(car.id, (c) => {
    switch (task.type) {
      case 'refuel':
        c.fuel = 100;
        break;
      case 'wash':
        c.cleanliness = 100;
        break;
      case 'maintenance':
        c.parts.engine = 100;
        c.parts.suspension = 100;
        break;
      case 'repair':
        c.isBroken = false;
        c.hasHiddenDefect = false; // первый капремонт полностью устраняет скрытый дефект б/у авто
        c.defectRevealed = true;
        c.parts.engine = 100;
        c.parts.suspension = 100;
        c.tires.condition = Math.max(c.tires.condition, 75);
        break;
      case 'tire_change': {
        const nextType = task.targetTireType || c.tires.type;
        c.tires.type = nextType;
        if (task.includeSet || (nextType === 'winter' && getState().permanentWinterTiresUnlocked)) {
          c.tires.condition = 100;
        } else {
          c.tires.condition = Math.max(c.tires.condition, 88);
        }
        c.ownedTireSets[nextType] = true;
        // При построенном Шиномонтаже покупка зимнего комплекта открывает его навсегда для всего парка
        if (nextType === 'winter' && hasTireShopBuilt()) {
          unlockPermanentWinterTires();
        }
        break;
      }
      default:
        break;
    }
    c.status = 'idle';
    c.serviceTask = null;
  });

  playSfx('service_done');
  emitEvent('car_service_completed', { carId: car.id, serviceType: task.type });
}

// Мгновенный ремонт сломанной или самой изношенной машины за Rewarded Video
export function findBestCarForInstantAdRepair() {
  const state = getState();
  const broken = state.cars.find((c) => c.isBroken || c.status === 'in_repair');
  if (broken) return broken;

  let worst = null;
  for (const car of state.cars) {
    if (car.status === 'on_trip') continue;
    if (car.condition < 85 && (!worst || car.condition < worst.condition)) {
      worst = car;
    }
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
    if (c.status === 'in_repair' || c.status === 'in_service') {
      c.status = 'idle';
      c.serviceTask = null;
    }
  });

  playSfx('service_done');
  pushFloatingFeedback({
    text: `Мгновенный ремонт: ${target.name}!`,
    subtext: 'Исправность 100%',
    color: '#66bb6a'
  });
  emitEvent('car_service_completed', { carId: target.id, serviceType: 'repair', viaAd: true });
  return target;
}

// Применение износа, расхода топлива и загрязнения во время поездки на шаг deltaKm
export function applyTripStepWearToCar(car, deltaKm, driverSkill = 3, dtGameHours = 0) {
  const classCfg = getCarClassConfig(car.class);
  const season = getCurrentSeasonConfig();
  const tireFit = evaluateTireSeasonFit(car.tires.type, season.index);

  // Водитель с высоким skill снижает износ узлов
  const skillFactor = Math.max(
    0.55,
    1 - (driverSkill - 1) * CONFIG.DRIVERS.SKILL_WEAR_REDUCTION_PER_STAR
  );

  const fuelUsed = deltaKm * classCfg.fuelPerKm * season.fuelMultiplier;
  const dirtAdded = deltaKm * classCfg.dirtPerKm * season.dirtMultiplier;
  const engineWear = deltaKm * classCfg.wearEnginePerKm * skillFactor;
  const suspensionWear = deltaKm * classCfg.wearSuspensionPerKm * skillFactor;
  const tireWear =
    deltaKm *
    classCfg.wearTiresPerKm *
    season.tireWearMultiplier *
    tireFit.wearMultiplier *
    skillFactor;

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
    let hourlyBreakdownRisk = 0;

    if (car.hasHiddenDefect) {
      hourlyBreakdownRisk += CONFIG.CARS.USED_MARKET.HIDDEN_DEFECT_BREAKDOWN_PER_GAME_HOUR;
    }

    const minPart = Math.min(car.parts.engine, car.parts.suspension, car.tires.condition);
    if (minPart < CONFIG.CARS.THRESHOLDS.BREAKDOWN_RISK_START_CONDITION) {
      const severity =
        (CONFIG.CARS.THRESHOLDS.BREAKDOWN_RISK_START_CONDITION - minPart) /
        CONFIG.CARS.THRESHOLDS.BREAKDOWN_RISK_START_CONDITION;
      hourlyBreakdownRisk += severity * CONFIG.CARS.THRESHOLDS.BASE_LOW_CONDITION_BREAKDOWN_PER_HOUR;
    }

    if (tireFit.missingWinterInWinter) {
      hourlyBreakdownRisk += CONFIG.CARS.THRESHOLDS.WINTER_NO_WINTER_TIRES_EXTRA_BREAKDOWN;
    }

    if (hourlyBreakdownRisk > 0 && Math.random() < hourlyBreakdownRisk * dtGameHours) {
      updateCar(car.id, (c) => {
        c.isBroken = true;
        c.defectRevealed = true;
      });
      brokeNow = true;
    }
  }

  return brokeNow;
}

export function tickCars(dtSec) {
  ensureUsedMarketPopulated();
  const state = getState();

  for (const car of state.cars) {
    if ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask) {
      car.serviceTask.remainingSec -= dtSec;
      if (car.serviceTask.remainingSec <= 0) {
        finishCarService(car);
      }
    }
  }
}

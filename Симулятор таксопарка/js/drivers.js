// js/drivers.js
// Управление водителями: кандидаты, найм, смены, усталость, обязательный отдых, зарплаты и выход владельца на линию

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  getCarById,
  getDriverById,
  addDriver,
  removeDriver,
  updateDriver,
  setDriverCandidates,
  removeDriverCandidate,
  setPlayerDriverState,
  adjustMoney,
  advanceTutorialByStepId,
  pushFloatingFeedback
} from './state.js';
import { getTotalGameHoursElapsed } from './time.js';
import { getCafeBonuses } from './buildings.js';
import { checkCarReadyForTrip } from './cars.js';
import { playSfx } from './audio.js';

function randomInt(min, max) {
  return Math.floor(min + Math.random() * (max - min + 1));
}

function generateDriverName() {
  const first = CONFIG.DRIVERS.FIRST_NAMES[randomInt(0, CONFIG.DRIVERS.FIRST_NAMES.length - 1)];
  const last = CONFIG.DRIVERS.LAST_NAMES[randomInt(0, CONFIG.DRIVERS.LAST_NAMES.length - 1)];
  return `${first} ${last}`;
}

export function calculateDriverEffectiveSalary(baseSalaryPerHour) {
  const cafe = getCafeBonuses();
  return Math.max(20, Math.round(baseSalaryPerHour * (1 - cafe.salaryDiscountRatio)));
}

export function generateDriverCandidates() {
  const dCfg = CONFIG.DRIVERS;
  const list = [];

  for (let i = 0; i < dCfg.CANDIDATES_POOL_SIZE; i += 1) {
    // Гарантируем в первом слоте новичка 1★ (2000 ₽), чтобы после заправки и мойки сразу хватало на найм в туториале
    const skill = i === 0 ? 1 : randomInt(1, 5);
    const politeness = randomInt(2, 5);
    const speed = randomInt(1, 5);
    const staminaMax = randomInt(dCfg.STAMINA_HOURS_MIN, dCfg.STAMINA_HOURS_MAX);

    const statSum = skill + politeness + speed;
    const baseSalary = dCfg.BASE_HOURLY_SALARY + statSum * dCfg.SALARY_PER_STAT_POINT;
    const hireCost = skill * dCfg.HIRE_COST_PER_SKILL;

    list.push({
      id: generateId('cand'),
      name: generateDriverName(),
      skill,
      politeness,
      speed,
      staminaMax,
      baseSalaryPerHour: baseSalary,
      hireCost
    });
  }

  const nextRefresh = getTotalGameHoursElapsed() + dCfg.CANDIDATES_REFRESH_HOURS;
  setDriverCandidates(list, nextRefresh);
  return list;
}

export function ensureDriverCandidatesPopulated() {
  const state = getState();
  const totalHours = getTotalGameHoursElapsed();
  if (
    state.driverCandidates.list.length === 0 ||
    totalHours >= state.driverCandidates.nextRefreshTotalHours
  ) {
    generateDriverCandidates();
  }
}

export function canHireCandidate(candidateId) {
  const state = getState();
  const cand = state.driverCandidates.list.find((c) => c.id === candidateId);
  if (!cand) return { ok: false, reason: 'Кандидат уже нанят другим таксопарком' };
  if (state.money < cand.hireCost) {
    return {
      ok: false,
      reason: `Не хватает ${Math.round(cand.hireCost - state.money).toLocaleString('ru-RU')} ₽`
    };
  }
  return { ok: true, cand, reason: '' };
}

export function hireDriverCandidate(candidateId) {
  const check = canHireCandidate(candidateId);
  if (!check.ok) return check;

  const { cand } = check;
  adjustMoney(-cand.hireCost, 'salaries', { reason: 'hire_bonus', candidateId });
  removeDriverCandidate(cand.id);

  const effectiveSalary = calculateDriverEffectiveSalary(cand.baseSalaryPerHour);

  const driver = {
    id: generateId('drv'),
    name: cand.name,
    skill: cand.skill,
    politeness: cand.politeness,
    speed: cand.speed,
    staminaMax: cand.staminaMax,
    currentStamina: cand.staminaMax,
    restRemainingHours: 0,
    baseSalaryPerHour: cand.baseSalaryPerHour,
    salaryPerHour: effectiveSalary,
    salaryFractionAcc: 0,
    assignedCarId: null,
    status: 'idle' // working | resting | idle
  };

  addDriver(driver);

  // Если есть свободная машина без водителя (или на ней сидел сам владелец, и у парка 1 авто) — подскажем/назначим
  const state = getState();
  const freeCar = state.cars.find((c) => !getDriverAssignedToCar(c.id, true));
  if (freeCar) {
    assignDriverToCar(driver.id, freeCar.id);
  }

  advanceTutorialByStepId('hire_first_driver');
  playSfx('cash');
  pushFloatingFeedback({
    text: `В штате: ${driver.name}`,
    subtext: `Мастерство ${driver.skill}★`,
    color: '#64b5f6'
  });

  return { ok: true, driver };
}

export function fireDriver(driverId) {
  const state = getState();
  const drv = getDriverById(driverId);
  if (!drv) return { ok: false, reason: 'Водитель не найден' };

  const activeTrip = state.activeTrips.find((t) => t.driverId === driverId);
  if (activeTrip) {
    return { ok: false, reason: 'Нельзя уволить водителя прямо во время выполнения заказа' };
  }

  removeDriver(driverId);
  playSfx('warning');
  return { ok: true };
}

export function getDriverAssignedToCar(carId, includePlayer = true) {
  const state = getState();
  if (includePlayer && state.playerDriver.isOnLine && state.playerDriver.assignedCarId === carId) {
    return {
      isPlayer: true,
      ...state.playerDriver,
      currentStamina: 100,
      staminaMax: 100,
      salaryPerHour: 0
    };
  }
  const drv = state.drivers.find((d) => d.assignedCarId === carId);
  if (drv) {
    return { isPlayer: false, ...drv };
  }
  return null;
}

export function assignDriverToCar(driverId, carIdOrNull) {
  const state = getState();
  const driver = getDriverById(driverId);
  if (!driver) return { ok: false, reason: 'Водитель не найден' };

  const inTrip = state.activeTrips.some((t) => t.driverId === driverId);
  if (inTrip) {
    return { ok: false, reason: 'Водитель сейчас в поездке с пассажиром' };
  }

  if (!carIdOrNull) {
    updateDriver(driverId, (d) => {
      d.assignedCarId = null;
      if (d.status === 'working') d.status = 'idle';
    });
    return { ok: true };
  }

  const car = getCarById(carIdOrNull);
  if (!car) return { ok: false, reason: 'Автомобиль не найден' };
  if (car.status === 'on_trip') {
    return { ok: false, reason: 'Эта машина сейчас на заказе' };
  }

  // Снимаем с этой машины другого штатного водителя или владельца
  for (const other of state.drivers) {
    if (other.id !== driverId && other.assignedCarId === carIdOrNull) {
      updateDriver(other.id, (o) => {
        o.assignedCarId = null;
        if (o.status === 'working') o.status = 'idle';
      });
    }
  }
  if (state.playerDriver.assignedCarId === carIdOrNull) {
    setPlayerDriverState({
      assignedCarId: null,
      isOnLine: false,
      status: 'idle'
    });
  }

  updateDriver(driverId, (d) => {
    d.assignedCarId = carIdOrNull;
    if (d.status !== 'resting' && d.currentStamina > 0) {
      d.status = 'working';
    }
  });

  playSfx('click');
  return { ok: true };
}

export function autoAssignDriversToCars() {
  const state = getState();
  // Сортируем машины: Бизнес -> Комфорт -> Эконом, чтобы лучшие водители садились на дорогие авто
  const classPriority = { business: 3, comfort: 2, economy: 1 };
  const availableCars = state.cars
    .filter((c) => c.status !== 'on_trip' && !c.isBroken)
    .filter((c) => !(state.playerDriver.isOnLine && state.playerDriver.assignedCarId === c.id))
    .sort((a, b) => (classPriority[b.class] || 0) - (classPriority[a.class] || 0));

  const freeDrivers = state.drivers
    .filter((d) => !d.assignedCarId && d.status !== 'resting')
    .sort((a, b) => (b.skill + b.politeness) - (a.skill + a.politeness));

  let assignedCount = 0;
  for (const car of availableCars) {
    const existing = state.drivers.find((d) => d.assignedCarId === car.id && d.status !== 'resting');
    if (existing) continue;

    const nextDriver = freeDrivers.shift();
    if (!nextDriver) break;

    const res = assignDriverToCar(nextDriver.id, car.id);
    if (res.ok) assignedCount += 1;
  }

  playSfx('click');
  pushFloatingFeedback({
    text: assignedCount > 0 ? `Автоназначено: ${assignedCount}` : 'Все доступные экипажи распределены',
    color: assignedCount > 0 ? '#66bb6a' : '#90a4ae'
  });

  return { ok: true, assignedCount };
}

// Выход самого игрока (владельца) на линию на выбранной машине
export function togglePlayerDriverOnLine(preferredCarId = null) {
  const state = getState();
  const pd = state.playerDriver;

  if (pd.isOnLine) {
    const inTrip = state.activeTrips.some((t) => t.driverId === pd.id);
    if (inTrip) {
      return { ok: false, reason: 'Сначала завершите текущую поездку с пассажиром' };
    }
    setPlayerDriverState({
      isOnLine: false,
      assignedCarId: null,
      status: 'idle'
    });
    playSfx('click');
    return { ok: true, isOnLine: false };
  }

  let targetCar = preferredCarId ? getCarById(preferredCarId) : null;
  if (!targetCar) {
    targetCar =
      state.cars.find((c) => checkCarReadyForTrip(c).ready && !getDriverAssignedToCar(c.id, false)) ||
      state.cars.find((c) => checkCarReadyForTrip(c).ready) ||
      state.cars[0];
  }

  if (!targetCar) {
    return { ok: false, reason: 'В гараже нет автомобилей' };
  }

  const readyCheck = checkCarReadyForTrip(targetCar);
  if (!readyCheck.ready) {
    return { ok: false, reason: readyCheck.reason };
  }

  // Освобождаем машину от наёмного водителя, если он там сидел
  for (const drv of state.drivers) {
    if (drv.assignedCarId === targetCar.id) {
      updateDriver(drv.id, (d) => {
        d.assignedCarId = null;
        if (d.status === 'working') d.status = 'idle';
      });
    }
  }

  setPlayerDriverState({
    isOnLine: true,
    assignedCarId: targetCar.id,
    status: 'working'
  });

  advanceTutorialByStepId('go_online');
  playSfx('service_done');
  pushFloatingFeedback({
    text: 'Вы вышли на линию!',
    subtext: targetCar.name,
    color: '#ffd54f'
  });

  return { ok: true, isOnLine: true, car: targetCar };
}

export function isDriverTired(driverObj) {
  if (!driverObj || driverObj.isPlayer || driverObj.id === 'player') return false;
  if (!driverObj.staminaMax) return false;
  return driverObj.currentStamina / driverObj.staminaMax < CONFIG.DRIVERS.LOW_STAMINA_THRESHOLD_RATIO;
}

export function getDriverSpeedFactor(driverObj) {
  const speedStars = driverObj?.speed || 3;
  return 1 + (speedStars - 1) * CONFIG.DRIVERS.SPEED_DURATION_BONUS_PER_STAR;
}

export function sendDriverToRestNow(driverId) {
  const state = getState();
  const drv = getDriverById(driverId);
  if (!drv) return { ok: false, reason: 'Водитель не найден' };
  if (drv.status === 'resting') return { ok: false, reason: 'Водитель уже отдыхает' };
  if (drv.currentStamina >= drv.staminaMax - 0.2) {
    return { ok: false, reason: 'Водитель полностью бодр' };
  }
  const inTrip = state.activeTrips.some((t) => t.driverId === driverId);
  if (inTrip) return { ok: false, reason: 'Завершает заказ на линии' };

  updateDriver(driverId, (d) => {
    d.status = 'resting';
    d.restRemainingHours = CONFIG.DRIVERS.MANDATORY_REST_HOURS;
  });
  playSfx('click');
  return { ok: true };
}

export function tickDrivers(dtSec, dtGameHours) {
  ensureDriverCandidatesPopulated();
  const state = getState();
  const cafe = getCafeBonuses();

  for (const drv of state.drivers) {
    drv.salaryPerHour = calculateDriverEffectiveSalary(drv.baseSalaryPerHour);
    const inActiveTrip = state.activeTrips.some((t) => t.driverId === drv.id);

    if (drv.status === 'resting') {
      drv.restRemainingHours = Math.max(
        0,
        (drv.restRemainingHours || CONFIG.DRIVERS.MANDATORY_REST_HOURS) -
          dtGameHours * cafe.restSpeedMultiplier
      );
      const restProgress =
        1 - drv.restRemainingHours / CONFIG.DRIVERS.MANDATORY_REST_HOURS;
      drv.currentStamina = clamp(
        drv.staminaMax * clamp(restProgress, 0, 1),
        0,
        drv.staminaMax
      );

      if (drv.restRemainingHours <= 0) {
        drv.currentStamina = drv.staminaMax;
        drv.restRemainingHours = 0;
        drv.status = drv.assignedCarId ? 'working' : 'idle';
      }
      continue;
    }

    if (!drv.assignedCarId) {
      drv.status = 'idle';
      // На базе без машины водитель медленно восстанавливает силы бесплатно
      drv.currentStamina = clamp(drv.currentStamina + dtGameHours * 0.6, 0, drv.staminaMax);
      continue;
    }

    const car = getCarById(drv.assignedCarId);
    const carOperational = car && !car.isBroken && !state.upkeepHalted;

    if (carOperational || inActiveTrip) {
      drv.status = 'working';
      drv.currentStamina = Math.max(0, drv.currentStamina - dtGameHours);

      // Почасовая оплата смены (накапливаем дробные рубли для точности при dt=0.1с)
      drv.salaryFractionAcc = (drv.salaryFractionAcc || 0) + drv.salaryPerHour * dtGameHours;
      if (drv.salaryFractionAcc >= 5) {
        const payNow = Math.floor(drv.salaryFractionAcc);
        drv.salaryFractionAcc -= payNow;
        if (state.money >= payNow) {
          adjustMoney(-payNow, 'salaries', { driverId: drv.id });
        } else if (!inActiveTrip) {
          // Если совсем нет денег платить зарплату в смену — водитель снимается со смены в ожидание
          drv.status = 'idle';
          drv.assignedCarId = null;
          pushFloatingFeedback({
            text: `${drv.name}: нет средств на смену!`,
            color: '#ef5350'
          });
        }
      }

      // Если стамина исчерпана и заказ завершён — уходит на обязательный 4-часовой отдых
      if (drv.currentStamina <= 0 && !inActiveTrip) {
        drv.status = 'resting';
        drv.restRemainingHours = CONFIG.DRIVERS.MANDATORY_REST_HOURS;
        pushFloatingFeedback({
          text: `${drv.name} ушёл на отдых (4 ч)`,
          subtext: cafe.hasCafe ? 'Кафе ускоряет отдых!' : 'Смена окончена',
          color: '#ffb74d'
        });
      }
    } else {
      drv.status = 'idle';
    }
  }
}

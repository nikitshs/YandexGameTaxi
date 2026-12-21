// js/drivers.js
// Водители таксопарка: высокие зарплаты (>= 3 000 ₽/день), биржа, смены, медпункт, автошкола и выход владельца на линию

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  getCarById,
  getCarDisplayName,
  getDriverById,
  getOwnerDisplayName,
  getCityPriceScale,
  isBackgroundSim,
  addDriver,
  removeDriver,
  updateDriver,
  setDriverCandidates,
  removeDriverCandidate,
  setPlayerDriverState,
  adjustMoney,
  pushFloatingFeedback,
  emitEvent
} from './state.js';
import { L, getLang, formatNumber } from './i18n.js';
import { getTotalGameHoursElapsed, getCurrentSeasonConfig } from './time.js';
import { getCafeBonuses, getMedStationBonuses, getAcademyBonuses, getCityUniqueBonuses, getZoneLevel } from './buildings.js';
import { checkCarReadyForTrip, isHelicopter } from './cars.js';
import { playSfx } from './audio.js';

function randomInt(min, max) {
  return Math.floor(min + Math.random() * (max - min + 1));
}

function rollWeightedStat(weights) {
  let total = 0;
  for (let i = 0; i < weights.length; i += 1) total += weights[i];
  let roll = Math.random() * total;
  for (let i = 0; i < weights.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return i + 1;
  }
  return weights.length;
}

function generateDriverName() {
  if (getLang() === 'en') {
    const first = CONFIG.DRIVERS.FIRST_NAMES_EN[randomInt(0, CONFIG.DRIVERS.FIRST_NAMES_EN.length - 1)];
    const last = CONFIG.DRIVERS.LAST_NAMES_EN[randomInt(0, CONFIG.DRIVERS.LAST_NAMES_EN.length - 1)];
    return `${first} ${last}`;
  }
  const first = CONFIG.DRIVERS.FIRST_NAMES_RU[randomInt(0, CONFIG.DRIVERS.FIRST_NAMES_RU.length - 1)];
  const last = CONFIG.DRIVERS.LAST_NAMES_RU[randomInt(0, CONFIG.DRIVERS.LAST_NAMES_RU.length - 1)];
  return `${first} ${last}`;
}

export function calculateDriverEffectiveSalary(baseSalaryPerHour) {
  const cafe = getCafeBonuses();
  const minFloor = Math.round(CONFIG.DRIVERS.MIN_EFFECTIVE_HOURLY * getCityPriceScale());
  return Math.max(minFloor, Math.round(baseSalaryPerHour * (1 - cafe.salaryDiscountRatio)));
}

export function calculateDriverAccidentChance(driver, car = null, wasTired = false) {
  if (!driver || driver.isPlayer || driver.isPilot || (car && isHelicopter(car))) return 0;
  const aCfg = CONFIG.ACCIDENTS;
  const rating = Number(driver.rating || 3.8);
  const t = clamp((4.85 - rating) / (4.85 - 2.3), 0, 1);
  let chance = aCfg.MIN_CHANCE + (aCfg.MAX_CHANCE - aCfg.MIN_CHANCE) * Math.pow(t, 1.45);
  if ((driver.skill || 1) <= 1) chance += aCfg.CHEAP_DRIVER_BONUS;
  if (wasTired) chance += aCfg.TIRED_EXTRA_CHANCE;
  if (car && !isHelicopter(car)) {
    const reqTire = getCurrentSeasonConfig().requiredTire;
    if (car.tires?.type !== reqTire) chance += aCfg.WRONG_TIRE_EXTRA_CHANCE;
  }
  return clamp(chance, aCfg.MIN_CHANCE, aCfg.MAX_CAPPED_CHANCE);
}

export function isDriverAccidentProne(driver, car = null) {
  if (!driver || driver.isPlayer || driver.isPilot) return false;
  const rating = Number(driver.rating || 3.8);
  const day = Number(getState()?.gameTime?.day) || 1;
  const assigned = car || (driver.assignedCarId ? getCarById(driver.assignedCarId) : null);
  const crashRisk = calculateDriverAccidentChance(driver, assigned, false);
  const recentAccDay = Number(driver.lastAccidentDay) || 0;
  const hasRecentCrash = recentAccDay > 0 && day - recentAccDay <= 3;
  const recentCount = Number(driver.recentAccidentsCount) || (hasRecentCrash ? 1 : 0);

  // Never flag safe high-rating drivers with near-zero live crash risk over ancient lifetime history
  if (crashRisk < 0.018 && rating >= 4.2 && !hasRecentCrash) return false;
  return crashRisk >= 0.055 || recentCount >= 2 || (hasRecentCrash && rating < 3.6) || rating < 2.95;
}

export function generateDriverCandidates() {
  const state = getState();
  const dCfg = CONFIG.DRIVERS;
  const priceScale = getCityPriceScale();
  const totalHours = getTotalGameHoursElapsed();
  const hasHelipad = getZoneLevel('heli_vip_pad') >= 1;
  const nextPilotAt = Number(state.driverCandidates?.nextPilotAllowedTotalHours) || 0;
  const canSpawnPilot = hasHelipad && totalHours >= nextPilotAt;
  const list = [];
  let spawnedPilot = false;

  for (let i = 0; i < dCfg.CANDIDATES_POOL_SIZE; i += 1) {
    const isPilot = canSpawnPilot && i === dCfg.CANDIDATES_POOL_SIZE - 1;
    if (isPilot) spawnedPilot = true;

    const skill = isPilot
      ? rollWeightedStat([0, 28, 42, 22, 8])
      : i === 0
        ? 1
        : rollWeightedStat([32, 35, 21, 9, 3]);
    const politeness = isPilot
      ? rollWeightedStat([0, 25, 42, 24, 9])
      : i === 0
        ? rollWeightedStat([20, 45, 25, 8, 2])
        : rollWeightedStat([18, 36, 28, 13, 5]);
    const speed = isPilot
      ? rollWeightedStat([0, 25, 42, 24, 9])
      : i === 0
        ? rollWeightedStat([35, 38, 19, 6, 2])
        : rollWeightedStat([26, 36, 24, 10, 4]);
    const staminaMax = randomInt(dCfg.STAMINA_HOURS_MIN, dCfg.STAMINA_HOURS_MAX);

    const statSum = skill + politeness + speed;
    const baseSalary = Math.round((dCfg.BASE_HOURLY_SALARY + statSum * dCfg.SALARY_PER_STAT_POINT) * priceScale * (isPilot ? 1.55 : 1.0));
    const hireCost = Math.round((skill * dCfg.HIRE_COST_PER_SKILL * priceScale * (isPilot ? 1.6 : 1.0)) / 100) * 100;
    const rating = isPilot
      ? clamp(Math.round((3.75 + skill * 0.22 + politeness * 0.06 + (Math.random() * 0.2 - 0.1)) * 100) / 100, 3.7, 4.96)
      : clamp(
          Math.round((2.45 + skill * 0.36 + politeness * 0.16 + speed * 0.04 + (Math.random() * 0.45 - 0.25)) * 100) / 100,
          2.3,
          4.95
        );

    list.push({
      id: generateId('cand'),
      name: generateDriverName(),
      skill,
      politeness,
      speed,
      rating,
      staminaMax,
      baseSalaryPerHour: baseSalary,
      hireCost,
      isPilot
    });
  }

  const nextPilotAllowed = spawnedPilot ? totalHours + dCfg.PILOT_COOLDOWN_HOURS : nextPilotAt;
  setDriverCandidates(list, totalHours + dCfg.CANDIDATES_REFRESH_HOURS, nextPilotAllowed);
  return list;
}

export function ensureDriverCandidatesPopulated() {
  const state = getState();
  const totalHours = getTotalGameHoursElapsed();
  const noInitialPoolYet = state.driverCandidates.list.length === 0 && !state.driverCandidates.nextRefreshTotalHours;
  if (noInitialPoolYet || totalHours >= state.driverCandidates.nextRefreshTotalHours) {
    generateDriverCandidates();
  }
}

export function canRefreshDriverCandidates() {
  const state = getState();
  const cost = CONFIG.DRIVERS.CANDIDATES_MANUAL_REFRESH_COST;
  if (state.money < cost) {
    return {
      ok: false,
      cost,
      reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cost)}`, `Need ${getCurrencySymbol()}${formatNumber(cost)}`)
    };
  }
  return { ok: true, cost, reason: '' };
}

export function refreshDriverCandidatesPaid() {
  const check = canRefreshDriverCandidates();
  if (!check.ok) return check;
  adjustMoney(-check.cost, 'driver_salaries', { reason: 'refresh_driver_candidates' });
  const list = generateDriverCandidates();
  playSfx('click');
  pushFloatingFeedback({
    text: L('Список кандидатов обновлён', 'Candidate list refreshed'),
    color: '#38bdf8'
  });
  return { ok: true, list };
}

export function canHireCandidate(candidateId) {
  const state = getState();
  const cand = state.driverCandidates.list.find((c) => c.id === candidateId);
  if (!cand) return { ok: false, reason: L('Кандидат уже нанят', 'Candidate unavailable') };
  if (state.money < cand.hireCost) {
    return { ok: false, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(cand.hireCost)}`, `Need ${getCurrencySymbol()}${formatNumber(cand.hireCost)}`) };
  }
  return { ok: true, cand, reason: '' };
}

export function hireDriverCandidate(candidateId) {
  const check = canHireCandidate(candidateId);
  if (!check.ok) return check;
  const { cand } = check;
  const med = getMedStationBonuses();
  const uniq = getCityUniqueBonuses();

  adjustMoney(-cand.hireCost, 'driver_salaries', { reason: 'hire_driver', candidateId });
  removeDriverCandidate(cand.id);

  const effectiveStaminaMax = Math.round(cand.staminaMax * (1 + med.staminaBonus + uniq.staminaBonus) * 10) / 10;
  const driver = {
    id: generateId('drv'),
    name: cand.name,
    skill: cand.skill,
    politeness: cand.politeness,
    speed: cand.speed,
    rating: cand.rating ?? clamp(Math.round((2.5 + cand.skill * 0.38 + cand.politeness * 0.14) * 100) / 100, 2.5, 4.95),
    tripsCompleted: 0,
    finesCount: 0,
    accidentsCount: 0,
    lastAccidentDay: 0,
    tipsEarned: 0,
    baseStaminaMax: cand.staminaMax,
    staminaMax: effectiveStaminaMax,
    currentStamina: effectiveStaminaMax,
    restRemainingHours: 0,
    breakKind: null,
    breakRemainingSec: 0,
    breakTotalSec: 0,
    pendingBreakKind: null,
    nextBreakInSec: randomInt(CONFIG.DRIVERS.BREAK_MIN_GAP_SEC || 65, CONFIG.DRIVERS.BREAK_MAX_GAP_SEC || 120),
    lunchTakenToday: false,
    baseSalaryPerHour: cand.baseSalaryPerHour,
    salaryPerHour: calculateDriverEffectiveSalary(cand.baseSalaryPerHour),
    salaryFractionAcc: 0,
    isPilot: Boolean(cand.isPilot),
    assignedCarId: null,
    status: 'idle'
  };

  addDriver(driver);

  const state = getState();
  const freeCar =
    state.cars.find(
      (c) =>
        Boolean(driver.isPilot) === isHelicopter(c) &&
        !getDriverAssignedToCar(c.id, false) &&
        !(state.playerDriver.isOnLine && state.playerDriver.assignedCarId === c.id)
    ) || null;

  if (freeCar) {
    assignDriverToCar(driver.id, freeCar.id);
  }

  playSfx('cash');
  pushFloatingFeedback({
    text: `${driver.name}`,
    subtext: L('Водитель вышел в смену!', 'Driver joined fleet!'),
    color: '#38bdf8'
  });
  return { ok: true, driver };
}

export function trainDriverInAcademy(driverId) {
  const state = getState();
  const acad = getAcademyBonuses();
  if (acad.level < 1) {
    return { ok: false, reason: L('Сначала постройте Учебный центр', 'Build Driver Training Academy first') };
  }
  const drv = getDriverById(driverId);
  if (!drv) return { ok: false, reason: L('Водитель не найден', 'Driver not found') };
  if (drv.skill >= 5 && drv.rating >= 4.9) {
    return { ok: false, reason: L('Водитель уже достиг мастерства', 'Driver already at peak mastery') };
  }
  const lastTrainDay = state.plotOps?.trainingCooldowns?.[driverId] || 0;
  if (lastTrainDay >= state.gameTime.day) {
    return { ok: false, reason: L('Этот водитель уже прошёл курс сегодня', 'Already trained today') };
  }
  if (state.money < acad.trainCost) {
    return { ok: false, reason: L(`Нужно ${getCurrencySymbol()}${formatNumber(acad.trainCost)}`, `Need ${getCurrencySymbol()}${formatNumber(acad.trainCost)}`) };
  }

  adjustMoney(-acad.trainCost, 'supplies', { reason: 'driver_training', driverId });
  state.plotOps.trainingCooldowns = state.plotOps.trainingCooldowns || {};
  state.plotOps.trainingCooldowns[driverId] = state.gameTime.day;
  if (drv.skill < 5) drv.skill += 1;
  drv.rating = clamp(Math.round(((drv.rating || 3.5) + 0.25) * 100) / 100, 1.5, 5.0);

  playSfx('achievement');
  pushFloatingFeedback({
    text: `${drv.name} → ${drv.skill}★ (${drv.rating.toFixed(2)})`,
    subtext: L('Повысил квалификацию в Автошколе!', 'Completed Academy training!'),
    color: '#4ade80'
  });
  emitEvent('drivers_changed', { action: 'trained', driver: drv });
  return { ok: true, driver: drv };
}

export function fireDriver(driverId) {
  const state = getState();
  const drv = getDriverById(driverId);
  if (!drv) return { ok: false, reason: L('Водитель не найден', 'Driver not found') };
  if (state.activeTrips.some((t) => t.driverId === driverId)) {
    return { ok: false, reason: L('Сначала дождитесь завершения рейса', 'Driver is currently on a trip') };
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
      name: getOwnerDisplayName(),
      currentStamina: 100,
      staminaMax: 100,
      salaryPerHour: 0
    };
  }
  const drv = state.drivers.find((d) => d.assignedCarId === carId);
  return drv ? { isPlayer: false, ...drv } : null;
}

export function assignDriverToCar(driverId, carIdOrNull) {
  const state = getState();
  const driver = getDriverById(driverId);
  if (!driver) return { ok: false, reason: L('Водитель не найден', 'Driver not found') };
  if (state.activeTrips.some((t) => t.driverId === driverId)) {
    return { ok: false, reason: L('Водитель в поездке', 'Driver is on a trip') };
  }

  if (!carIdOrNull) {
    updateDriver(driverId, (d) => {
      d.assignedCarId = null;
      if (d.status === 'working') d.status = 'idle';
    });
    return { ok: true };
  }

  const car = getCarById(carIdOrNull);
  if (!car) return { ok: false, reason: L('Авто не найдено', 'Car not found') };
  if (Boolean(driver.isPilot) !== isHelicopter(car)) {
    return {
      ok: false,
      reason: isHelicopter(car)
        ? L('Вертолётом может управлять только Пилот 🚁', 'Helicopters require a licensed Pilot 🚁')
        : L('Пилот 🚁 управляет только вертолётами', 'Pilots only operate helicopters 🚁')
    };
  }

  for (const other of state.drivers) {
    if (other.id !== driverId && other.assignedCarId === carIdOrNull) {
      updateDriver(other.id, (o) => {
        o.assignedCarId = null;
        if (o.status === 'working') o.status = 'idle';
      });
    }
  }
  if (state.playerDriver.assignedCarId === carIdOrNull) {
    setPlayerDriverState({ assignedCarId: null, isOnLine: false, status: 'idle' });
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
  const classPriority = { heli: 5, business: 4, electro: 3, comfort: 2, economy: 1 };
  const availableCars = state.cars
    .filter((c) => !c.isBroken)
    .filter((c) => !(state.playerDriver.isOnLine && state.playerDriver.assignedCarId === c.id))
    .sort((a, b) => (classPriority[b.class] || 0) - (classPriority[a.class] || 0));

  const freeDrivers = state.drivers
    .filter((d) => !d.assignedCarId && d.status !== 'resting')
    .sort((a, b) => b.skill + b.politeness - (a.skill + a.politeness));

  let assignedCount = 0;
  for (const car of availableCars) {
    const existing = state.drivers.find((d) => d.assignedCarId === car.id && d.status !== 'resting');
    if (existing) continue;
    const drvIdx = freeDrivers.findIndex((d) => Boolean(d.isPilot) === isHelicopter(car));
    if (drvIdx === -1) continue;
    const [nextDriver] = freeDrivers.splice(drvIdx, 1);
    if (assignDriverToCar(nextDriver.id, car.id).ok) assignedCount += 1;
  }

  playSfx('click');
  pushFloatingFeedback({
    text: assignedCount > 0 ? L(`Назначено экипажей: ${assignedCount}`, `Crews assigned: ${assignedCount}`) : L('Все свободные экипажи на местах', 'All crews already assigned'),
    color: assignedCount > 0 ? '#4ade80' : '#94a3b8'
  });
  return { ok: true, assignedCount };
}

export function togglePlayerDriverOnLine(preferredCarId = null) {
  const state = getState();
  const pd = state.playerDriver;

  if (pd.isOnLine && !preferredCarId) {
    if (state.activeTrips.some((t) => t.driverId === pd.id)) {
      return { ok: false, reason: L('Дождитесь окончания текущего рейса', 'Finish current trip first') };
    }
    const vacatedCarId = pd.assignedCarId;
    setPlayerDriverState({ isOnLine: false, assignedCarId: null, status: 'idle' });
    if (vacatedCarId) {
      const vacCar = getCarById(vacatedCarId);
      const idleDrv = state.drivers.find((d) => !d.assignedCarId && d.status !== 'resting' && (!vacCar || Boolean(d.isPilot) === isHelicopter(vacCar)));
      if (idleDrv) assignDriverToCar(idleDrv.id, vacatedCarId);
    }
    playSfx('click');
    return { ok: true, isOnLine: false };
  }

  let targetCar = preferredCarId ? getCarById(preferredCarId) : null;
  if (!targetCar) {
    targetCar =
      state.cars.find((c) => !isHelicopter(c) && checkCarReadyForTrip(c).ready && !getDriverAssignedToCar(c.id, false)) ||
      state.cars.find((c) => !isHelicopter(c) && checkCarReadyForTrip(c).ready) ||
      state.cars.find((c) => !isHelicopter(c));
  }
  if (!targetCar) return { ok: false, reason: L('Нет автомобилей', 'No cars in fleet') };
  if (isHelicopter(targetCar)) {
    return { ok: false, reason: L('Вертолётом управляет наёмный Пилот 🚁', 'Hire a Pilot to fly helicopters 🚁') };
  }

  const readyCheck = checkCarReadyForTrip(targetCar);
  if (!readyCheck.ready) return { ok: false, reason: readyCheck.reason };

  for (const drv of state.drivers) {
    if (drv.assignedCarId === targetCar.id) {
      updateDriver(drv.id, (d) => {
        d.assignedCarId = null;
        if (d.status === 'working') d.status = 'idle';
      });
    }
  }

  setPlayerDriverState({ isOnLine: true, assignedCarId: targetCar.id, status: 'working' });
  playSfx('service_done');
  pushFloatingFeedback({
    text: L('Вы вышли на линию!', 'You are now online!'),
    subtext: getCarDisplayName(targetCar),
    color: '#fbbf24'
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

export function isDriverOnActiveBreak(driverObj) {
  if (!driverObj || driverObj.isPlayer) return false;
  return Boolean(driverObj.breakKind && (driverObj.breakRemainingSec || 0) > 0);
}

export function isDriverAvailableForDispatch(driverObj) {
  if (!driverObj) return false;
  if (driverObj.isPlayer) return true;
  if (driverObj.status !== 'working') return false;
  if (isDriverOnActiveBreak(driverObj) || driverObj.pendingBreakKind) return false;
  return true;
}

export function getDriverBreakLabel(driverObj) {
  if (!driverObj || driverObj.isPlayer) return '';
  if (driverObj.status === 'resting') return L('Отдых', 'Resting');
  if (isDriverOnActiveBreak(driverObj)) {
    const bCfg = CONFIG.DRIVERS.BREAKS?.[driverObj.breakKind] || CONFIG.STAFF_SHIFTS.BREAKS?.[driverObj.breakKind];
    const title = bCfg ? L(bCfg.ru, bCfg.en) : L('Перерыв', 'Break');
    if (driverObj.breakArrived === false) {
      return `${L('Идёт:', 'Walking:')} ${title}`;
    }
    return `${title} (${Math.ceil(driverObj.breakRemainingSec)}с)`;
  }
  if (driverObj.pendingBreakKind) {
    return L('Едет на парковку', 'Returning to park');
  }
  return '';
}

export function markDriverArrivedAtBreak(driverId) {
  const drv = getDriverById(driverId);
  if (!drv || !isDriverOnActiveBreak(drv)) return false;
  if (drv.breakArrived) return true;
  drv.breakArrived = true;
  emitEvent('drivers_changed', { action: 'break_arrived', driver: drv });
  return true;
}

function isDriverCarStoppedAtParkingSpot(drv, state) {
  if (!drv.assignedCarId) return true;
  if (state.activeTrips.some((t) => t.driverId === drv.id || t.carId === drv.assignedCarId)) {
    return false;
  }
  const car = getCarById(drv.assignedCarId);
  if (!car) return true;
  return Boolean(car.status === 'idle' && !car.inCity && !car.serviceTask && car.parkedAtHomeBay === true);
}

export function getMaxConcurrentDriverBreaks(totalDrivers = getState().drivers.length) {
  if (totalDrivers <= 0) return 0;
  if (totalDrivers === 1) return 1;
  return Math.max(1, Math.min(totalDrivers - 1, Math.floor(totalDrivers * 0.35)));
}

function countOtherDriversOnOrPendingBreak(state, excludeDriverId = null) {
  let count = 0;
  for (const d of state.drivers) {
    if (d.id === excludeDriverId) continue;
    if (d.status === 'resting' || isDriverOnActiveBreak(d) || d.pendingBreakKind) {
      count += 1;
    }
  }
  return count;
}

function canDriverTakeBreakSlot(state, driverId) {
  const maxAllowed = getMaxConcurrentDriverBreaks(state.drivers.length);
  return countOtherDriversOnOrPendingBreak(state, driverId) < maxAllowed;
}

export function sendDriverToRestNow(driverId) {
  const state = getState();
  const drv = getDriverById(driverId);
  if (!drv) return { ok: false, reason: L('Водитель не найден', 'Driver not found') };
  if (drv.status === 'resting' || drv.pendingBreakKind === 'resting') {
    return { ok: false, reason: L('Уже отдыхает (или паркуется)', 'Already resting or parking') };
  }
  if (!canDriverTakeBreakSlot(state, driverId)) {
    return { ok: false, reason: L('Другие водители уже на перерыве — дождитесь смены', 'Other drivers are on break — wait for return') };
  }

  if (isDriverCarStoppedAtParkingSpot(drv, state)) {
    updateDriver(driverId, (d) => {
      d.breakKind = null;
      d.breakRemainingSec = 0;
      d.pendingBreakKind = null;
      d.status = 'resting';
      d.restRemainingHours = CONFIG.DRIVERS.MANDATORY_REST_HOURS;
    });
  } else {
    const car = drv.assignedCarId ? getCarById(drv.assignedCarId) : null;
    if (car && car.status === 'idle' && car.inCity) {
      car.inCity = false;
      car.parkedAtHomeBay = false;
    }
    updateDriver(driverId, (d) => {
      d.pendingBreakKind = 'resting';
    });
  }
  playSfx('click');
  return { ok: true };
}

export function tickDrivers(dtSec, dtGameHours) {
  ensureDriverCandidatesPopulated();
  const state = getState();
  const isBg = isBackgroundSim();
  const breakGapMult = isBg ? 1 / CONFIG.NETWORK_SIM.BG_BREAK_MULT : 1.0;
  const cafe = getCafeBonuses();
  const med = getMedStationBonuses();
  const uniq = getCityUniqueBonuses();
  const hourFloat = (state.gameTime.minuteOfDay / 60) % 24;
  const inLunchWindow = (hourFloat >= 12.5 && hourFloat <= 15.0) || (hourFloat >= 0.5 && hourFloat <= 3.0);

  // В свёрнутом городе машины доезжают до парковочного места по таймеру
  if (isBg && state.runtime.simCityId !== state.activeCityId) {
    for (const c of state.cars) {
      if (c.status === 'idle' && !c.inCity && !c.parkedAtHomeBay) {
        c.bgParkArriveSec = (c.bgParkArriveSec ?? 2.2) - dtSec;
        if (c.bgParkArriveSec <= 0) {
          c.bgParkArriveSec = 0;
          c.parkedAtHomeBay = true;
        }
      }
    }
  }

  for (const drv of state.drivers) {
    if (!drv.baseStaminaMax) drv.baseStaminaMax = drv.staminaMax || 10;
    drv.staminaMax = Math.round(drv.baseStaminaMax * (1 + med.staminaBonus + uniq.staminaBonus) * 10) / 10;
    drv.salaryPerHour = calculateDriverEffectiveSalary(drv.baseSalaryPerHour);
    const inActiveTrip = state.activeTrips.some((t) => t.driverId === drv.id);

    if (!inLunchWindow && hourFloat >= 6.0 && hourFloat < 11.5) {
      drv.lunchTakenToday = false;
    }

    // 1. Полноценный отдых смены (уже на парковочном месте)
    if (drv.status === 'resting') {
      drv.restRemainingHours = Math.max(
        0,
        (drv.restRemainingHours || CONFIG.DRIVERS.MANDATORY_REST_HOURS) - dtGameHours * cafe.restSpeedMultiplier
      );
      const progress = 1 - drv.restRemainingHours / CONFIG.DRIVERS.MANDATORY_REST_HOURS;
      drv.currentStamina = clamp(drv.staminaMax * clamp(progress, 0, 1), 0, drv.staminaMax);
      if (drv.restRemainingHours <= 0) {
        drv.currentStamina = drv.staminaMax;
        drv.restRemainingHours = 0;
        drv.nextBreakInSec = randomInt(CONFIG.DRIVERS.BREAK_MIN_GAP_SEC || 65, CONFIG.DRIVERS.BREAK_MAX_GAP_SEC || 120) * breakGapMult;
        if (!drv.assignedCarId) {
          const freeCar = state.cars.find(
            (c) => !c.isBroken && Boolean(drv.isPilot) === isHelicopter(c) && !getDriverAssignedToCar(c.id, true)
          );
          if (freeCar) drv.assignedCarId = freeCar.id;
        }
        drv.status = drv.assignedCarId ? 'working' : 'idle';
        emitEvent('drivers_changed', { action: 'rest_done', driver: drv });
      }
      continue;
    }

    // 2. Активный короткий перерыв (обед, перекур, туалет) — таймер запускается ТОЛЬКО после подхода к месту перерыва
    if (isDriverOnActiveBreak(drv)) {
      if (!drv.breakArrived && !isBg) {
        drv.breakWalkSec = (drv.breakWalkSec || 0) + dtSec;
        if (drv.breakWalkSec >= 20) {
          drv.breakArrived = true;
        }
      }
      if (drv.breakArrived || isBg) {
        drv.breakRemainingSec = Math.max(0, drv.breakRemainingSec - dtSec);
        if (drv.breakKind === 'lunch') {
          drv.currentStamina = clamp(drv.currentStamina + dtGameHours * 1.4, 0, drv.staminaMax);
        }
      }
      if (drv.breakRemainingSec <= 0) {
        drv.breakKind = null;
        drv.breakRemainingSec = 0;
        drv.breakTotalSec = 0;
        drv.breakArrived = false;
        drv.breakWalkSec = 0;
        drv.nextBreakInSec = randomInt(CONFIG.DRIVERS.BREAK_MIN_GAP_SEC || 65, CONFIG.DRIVERS.BREAK_MAX_GAP_SEC || 120) * breakGapMult;
        emitEvent('drivers_changed', { action: 'break_done', driver: drv });
      }
      continue;
    }

    // 3. Ожидание остановки на парковочном месте для начала перерыва/отдыха
    if (drv.pendingBreakKind) {
      const assignedCar = drv.assignedCarId ? getCarById(drv.assignedCarId) : null;
      if (assignedCar && assignedCar.status === 'idle' && assignedCar.inCity && !inActiveTrip) {
        assignedCar.inCity = false;
        assignedCar.parkedAtHomeBay = false;
      }
      if (isDriverCarStoppedAtParkingSpot(drv, state)) {
        if (canDriverTakeBreakSlot(state, drv.id)) {
          const kind = drv.pendingBreakKind;
          drv.pendingBreakKind = null;
          if (kind === 'resting') {
            drv.status = 'resting';
            drv.restRemainingHours = CONFIG.DRIVERS.MANDATORY_REST_HOURS;
          } else {
            const bCfg = CONFIG.DRIVERS.BREAKS?.[kind] || CONFIG.DRIVERS.BREAKS?.smoke || { minSec: 16, maxSec: 24 };
            const rawDur = randomInt(bCfg.minSec, bCfg.maxSec);
            const dur = kind === 'lunch' ? Math.max(14, Math.round(rawDur * cafe.lunchMultiplier)) : rawDur;
            drv.breakKind = kind;
            drv.breakTotalSec = dur;
            drv.breakRemainingSec = dur;
            drv.breakArrived = isBackgroundSim();
            drv.breakWalkSec = 0;
            if (kind === 'lunch') drv.lunchTakenToday = true;
          }
          emitEvent('drivers_changed', { action: 'break_started', driver: drv });
          continue;
        } else {
          // Лимит одновременных перерывов занят — откладываем перерыв, водитель продолжает работать
          drv.pendingBreakKind = null;
          drv.nextBreakInSec = randomInt(25, 45);
          if (drv.currentStamina <= 0) drv.currentStamina = 0.45;
        }
      }
    }

    if (!drv.assignedCarId) {
      const freeCar = state.cars.find((c) => !c.isBroken && Boolean(drv.isPilot) === isHelicopter(c) && !getDriverAssignedToCar(c.id, true));
      if (freeCar && drv.currentStamina > 0) {
        drv.assignedCarId = freeCar.id;
        drv.status = 'working';
      } else {
        drv.status = 'idle';
        drv.currentStamina = clamp(drv.currentStamina + dtGameHours * 0.6, 0, drv.staminaMax);
        continue;
      }
    }

    const car = getCarById(drv.assignedCarId);
    const carOperational = car && !car.isBroken && !state.upkeepHalted;

    if (carOperational || inActiveTrip) {
      drv.status = 'working';
      drv.currentStamina = Math.max(0, drv.currentStamina - dtGameHours);

      drv.salaryFractionAcc = (drv.salaryFractionAcc || 0) + drv.salaryPerHour * dtGameHours;
      if (drv.salaryFractionAcc >= 20) {
        const payNow = Math.floor(drv.salaryFractionAcc);
        drv.salaryFractionAcc -= payNow;
        if (state.money >= payNow) {
          adjustMoney(-payNow, 'driver_salaries', { driverId: drv.id });
        } else if (!inActiveTrip) {
          drv.status = 'idle';
          drv.assignedCarId = null;
        }
      }

      // Если устал до 0 — ставим запрос на отдых, который начнётся строго на парковочном месте с учётом очереди
      if (drv.currentStamina <= 0 && !drv.pendingBreakKind) {
        if (canDriverTakeBreakSlot(state, drv.id)) {
          drv.pendingBreakKind = 'resting';
          if (car && car.status === 'idle' && car.inCity && !inActiveTrip) {
            car.inCity = false;
            car.parkedAtHomeBay = false;
          }
        } else {
          drv.currentStamina = 0.4;
        }
        continue;
      }

      // Планирование обеда / перекура / туалета (отключены в Дни 1–2 для мягкого старта)
      if (!drv.pendingBreakKind && (state.gameTime?.day || 1) >= 3) {
        if (inLunchWindow && !drv.lunchTakenToday && canDriverTakeBreakSlot(state, drv.id)) {
          drv.pendingBreakKind = 'lunch';
          if (car && car.status === 'idle' && car.inCity && !inActiveTrip) {
            car.inCity = false;
            car.parkedAtHomeBay = false;
          }
        } else {
          drv.nextBreakInSec = (drv.nextBreakInSec ?? 85 * breakGapMult) - dtSec;
          if (drv.nextBreakInSec <= 0) {
            if (canDriverTakeBreakSlot(state, drv.id)) {
              drv.pendingBreakKind = Math.random() < 0.55 ? 'smoke' : 'restroom';
              if (car && car.status === 'idle' && car.inCity && !inActiveTrip) {
                car.inCity = false;
                car.parkedAtHomeBay = false;
              }
            } else {
              drv.nextBreakInSec = randomInt(25, 45);
            }
          }
        }
      }
    } else {
      drv.status = 'idle';
    }
  }
}

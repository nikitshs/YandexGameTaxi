// js/tasks.js
// Ежедневные задания, 7-дневная серия входов, 14 достижений, бонусы за Rewarded Video и система Престижа

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  setDailyTasks,
  updateDailyTask,
  unlockAchievement,
  setLoginStreakState,
  addPrestigePoints,
  setAdRevenueBoost,
  resetStateForNewGame,
  adjustMoney,
  pushFloatingFeedback,
  subscribe
} from './state.js';
import { calculateParkValuation, formatRubles } from './economy.js';
import {
  applyAdSpeedupToConstructions,
  hasAnyActiveConstruction
} from './buildings.js';
import {
  findBestCarForInstantAdRepair,
  applyInstantAdRepair
} from './cars.js';
import {
  showRewardedVideoAd,
  tryShowInterstitialAd,
  getServerTimestamp
} from './sdk.js';
import { saveGame } from './save.js';
import { playSfx } from './audio.js';

function shuffleCopy(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateDailyTasksForDay(day = getState().gameTime.day) {
  const state = getState();
  const templates = shuffleCopy(CONFIG.PROGRESSION.DAILY_TASK_TEMPLATES).slice(
    0,
    CONFIG.PROGRESSION.DAILY_TASKS_PER_DAY
  );

  // Сложность и награда растут от числа машин и текущей серии входов
  const fleetScale = Math.min(2, Math.floor((state.cars.length - 1) / 3));
  const streakBonusMult = 1 + Math.min(0.7, Math.max(0, state.loginStreak - 1) * 0.1);
  const prestigeMult = 1 + state.prestigePoints * CONFIG.PROGRESSION.PRESTIGE.REVENUE_BONUS_PER_POINT;

  const items = templates.map((tpl) => {
    const tierIdx = Math.min(tpl.targets.length - 1, fleetScale);
    const target = tpl.targets[tierIdx];
    const reward = Math.round(tpl.baseReward * (1 + tierIdx * 0.45) * streakBonusMult * prestigeMult);

    return {
      id: generateId('dtask'),
      type: tpl.type,
      title: tpl.title,
      target,
      progress: 0,
      reward,
      completed: false,
      claimed: false
    };
  });

  setDailyTasks(day, items);
  return items;
}

export function ensureDailyTasksCurrent() {
  const state = getState();
  if (state.dailyTasks.day !== state.gameTime.day || state.dailyTasks.items.length === 0) {
    generateDailyTasksForDay(state.gameTime.day);
  }
}

export function recordDailyTaskProgress(type, amount = 1) {
  ensureDailyTasksCurrent();
  const state = getState();

  for (const task of state.dailyTasks.items) {
    if (task.type !== type || task.completed) continue;

    updateDailyTask(task.id, (t) => {
      t.progress = Math.min(t.target, Math.round((t.progress + amount) * 10) / 10);
      if (t.progress >= t.target) {
        t.completed = true;
      }
    });

    if (task.completed) {
      playSfx('service_done');
      pushFloatingFeedback({
        text: `Задание выполнено!`,
        subtext: task.title,
        color: '#ffd54f'
      });
    }
  }
}

export function claimDailyTaskReward(taskId) {
  const state = getState();
  const task = state.dailyTasks.items.find((t) => t.id === taskId);
  if (!task) return { ok: false, reason: 'Задание не найдено' };
  if (!task.completed) return { ok: false, reason: 'Задание ещё не выполнено' };
  if (task.claimed) return { ok: false, reason: 'Награда уже получена' };

  updateDailyTask(taskId, { claimed: true });
  adjustMoney(task.reward, 'bonus', { reason: 'daily_task', taskId });
  playSfx('cash');
  pushFloatingFeedback({
    text: `+${formatRubles(task.reward)}`,
    subtext: 'Награда за задание',
    color: '#66bb6a'
  });
  return { ok: true, reward: task.reward };
}

// --- 7-дневная шкала наград за ежедневный вход ---

export function claimLoginStreakReward() {
  const state = getState();
  const pending = state.pendingLoginReward;
  if (!pending) {
    return { ok: false, reason: 'Награда за сегодня уже получена' };
  }

  const amount = pending.amount || CONFIG.PROGRESSION.LOGIN_REWARDS_7_DAYS[0];
  setLoginStreakState(state.loginStreak, state.lastLoginDate, null);
  adjustMoney(amount, 'bonus', { reason: 'login_streak', streak: state.loginStreak });

  playSfx('achievement');
  pushFloatingFeedback({
    text: `+${formatRubles(amount)}`,
    subtext: `Серия входов: ${state.loginStreak} дн.`,
    color: '#ffd54f'
  });

  checkAllAchievements();
  saveGame({ flushCloud: true });
  return { ok: true, amount };
}

// --- Достижения (14 штук) ---

function tryGrantAchievement(id) {
  const cfg = CONFIG.PROGRESSION.ACHIEVEMENTS.find((a) => a.id === id);
  if (!cfg) return false;
  const newlyUnlocked = unlockAchievement(id);
  if (!newlyUnlocked) return false;

  if (cfg.reward > 0) {
    adjustMoney(cfg.reward, 'bonus', { reason: 'achievement', id });
  }
  playSfx('achievement');
  pushFloatingFeedback({
    text: `🏆 ${cfg.title}`,
    subtext: cfg.reward > 0 ? `+${formatRubles(cfg.reward)}` : 'Достижение открыто!',
    color: '#ffd54f'
  });
  return true;
}

export function checkAllAchievements() {
  const state = getState();
  const trips = state.lifetimeStats.totalTripsCompleted;
  const valuation = calculateParkValuation();

  if (trips >= 1) tryGrantAchievement('first_trip');
  if (trips >= 100) tryGrantAchievement('trips_100');
  if (state.drivers.length >= 1) tryGrantAchievement('first_driver');
  if (state.cars.length >= 3) tryGrantAchievement('fleet_3');
  if (state.cars.length >= 8) tryGrantAchievement('fleet_8');
  if (state.cars.some((c) => c.class === 'comfort')) tryGrantAchievement('comfort_owner');
  if (state.cars.some((c) => c.class === 'business')) tryGrantAchievement('business_owner');

  const builtBuildings = state.buildings.filter((b) => b && !b.isConstructing && b.level >= 1);
  if (builtBuildings.length >= 1) tryGrantAchievement('first_building');
  if (builtBuildings.length >= CONFIG.INITIAL.BUILDING_SLOTS) tryGrantAchievement('full_territory');

  if (trips >= 15 && state.parkRating >= CONFIG.ORDERS.RATING.VIP_THRESHOLD) {
    tryGrantAchievement('vip_unlocked');
  }
  if (state.lifetimeStats.winterTripsWithWinterTires >= 1) {
    tryGrantAchievement('winter_survivor');
  }
  if (state.money >= 1000000 || valuation >= 1000000) {
    tryGrantAchievement('millionaire');
  }
  if (state.loginStreak >= 7) {
    tryGrantAchievement('streak_7');
  }
  if (state.prestigePoints >= 1) {
    tryGrantAchievement('first_prestige');
  }
}

// --- Бонусы за просмотр Rewarded Video ---

export async function activateRewardedRevenueBoost() {
  const res = await showRewardedVideoAd();
  if (!res.rewarded) {
    return { ok: false, reason: res.reason };
  }

  const now = getServerTimestamp();
  const currentUntil = getState().adBoosts.untilTimestamp || 0;
  const baseTime = Math.max(now, currentUntil);
  const nextUntil = baseTime + CONFIG.PROGRESSION.REWARDED_AD.REVENUE_BOOST_DURATION_MS;

  setAdRevenueBoost(nextUntil);
  playSfx('achievement');
  pushFloatingFeedback({
    text: 'Выручка ×2 на 10 минут!',
    subtext: 'Бонус активирован',
    color: '#ffd54f'
  });
  saveGame({ flushCloud: false });
  return { ok: true };
}

export async function activateRewardedInstantRepair(carId = null) {
  const candidate = carId ? getState().cars.find((c) => c.id === carId) : findBestCarForInstantAdRepair();
  if (!candidate) {
    return { ok: false, reason: 'Все свободные машины в отличном состоянии (≥85%)' };
  }

  const res = await showRewardedVideoAd();
  if (!res.rewarded) {
    return { ok: false, reason: res.reason };
  }

  const repaired = applyInstantAdRepair(candidate.id);
  saveGame({ flushCloud: false });
  return { ok: Boolean(repaired), car: repaired };
}

export async function activateRewardedBuildSpeedup() {
  if (!hasAnyActiveConstruction()) {
    return { ok: false, reason: 'Сейчас нет активных строительных работ' };
  }

  const res = await showRewardedVideoAd();
  if (!res.rewarded) {
    return { ok: false, reason: res.reason };
  }

  applyAdSpeedupToConstructions();
  saveGame({ flushCloud: false });
  return { ok: true };
}

// --- Престиж (при стоимости парка ≥ 10 млн ₽) ---

export function getPrestigeStatus() {
  const valuation = calculateParkValuation();
  const minVal = CONFIG.PROGRESSION.PRESTIGE.MIN_PARK_VALUATION;
  const canPrestige = valuation >= minVal;
  const pointsToGain = canPrestige
    ? Math.max(1, Math.floor(valuation / CONFIG.PROGRESSION.PRESTIGE.VALUATION_DIVISOR))
    : 0;
  const currentPoints = getState().prestigePoints;

  return {
    canPrestige,
    valuation,
    minValuation: minVal,
    missingRubles: Math.max(0, minVal - valuation),
    pointsToGain,
    currentPoints,
    currentBonusPercent: Math.round(currentPoints * CONFIG.PROGRESSION.PRESTIGE.REVENUE_BONUS_PER_POINT * 100),
    nextBonusPercent: Math.round(
      (currentPoints + Math.max(1, pointsToGain)) *
        CONFIG.PROGRESSION.PRESTIGE.REVENUE_BONUS_PER_POINT *
        100
    )
  };
}

export async function executePrestigeReset() {
  const status = getPrestigeStatus();
  if (!status.canPrestige) {
    return {
      ok: false,
      reason: `Нужна оценка стоимости парка от ${formatRubles(status.minValuation)}`
    };
  }

  addPrestigePoints(status.pointsToGain);
  tryGrantAchievement('first_prestige');

  resetStateForNewGame({ preserveMeta: true });
  generateDailyTasksForDay(1);

  playSfx('prestige');
  pushFloatingFeedback({
    text: `Престиж +${status.pointsToGain}!`,
    subtext: `Постоянный бонус выручки +${getState().prestigePoints * 10}%`,
    color: '#ce93d8'
  });

  await saveGame({ flushCloud: true });
  // Естественная пауза после престижа — подходящий момент для interstitial (с проверкой 3-мин лимита)
  tryShowInterstitialAd();

  return { ok: true, gainedPoints: status.pointsToGain };
}

export function initTasksAndProgression() {
  ensureDailyTasksCurrent();
  checkAllAchievements();

  subscribe('midnight_passed', ({ newDay }) => {
    generateDailyTasksForDay(newDay);
  });

  subscribe('car_service_completed', ({ serviceType }) => {
    if (serviceType === 'wash') {
      recordDailyTaskProgress('wash_cars', 1);
    } else if (serviceType === 'refuel') {
      recordDailyTaskProgress('refuel_cars', 1);
    }
  });

  subscribe('cars_changed', () => checkAllAchievements());
  subscribe('drivers_changed', () => checkAllAchievements());
  subscribe('building_completed', () => checkAllAchievements());
  subscribe('money_changed', ({ delta, category }) => {
    if (delta > 0 && category === 'trip_revenue') {
      recordDailyTaskProgress('earn_money', delta);
    }
    checkAllAchievements();
  });
}

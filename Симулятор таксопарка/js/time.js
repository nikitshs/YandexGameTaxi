// js/time.js
// Игровое время, суточные пики спроса, сезоны, предупреждения о смене шин и плавное освещение 3D-мира

import { CONFIG } from './config.js';
import { getState, setGameTime, emitEvent, clamp, pushFloatingFeedback } from './state.js';
import { L } from './i18n.js';

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

function rgbToHex(r, g, b) {
  const toHex = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function lerpColor(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const k = clamp(t, 0, 1);
  return rgbToHex(a.r + (b.r - a.r) * k, a.g + (b.g - a.g) * k, a.b + (b.b - a.b) * k);
}

export function computeSeasonIndexForDay(day) {
  const zeroBasedDay = Math.max(0, day - 1);
  return Math.floor(zeroBasedDay / CONFIG.TIME.DAYS_PER_SEASON) % CONFIG.TIME.SEASONS.length;
}

export function getDayWithinSeason(day) {
  const zeroBasedDay = Math.max(0, day - 1);
  return (zeroBasedDay % CONFIG.TIME.DAYS_PER_SEASON) + 1;
}

export function getHoursUntilNextTireSeasonChange(gameTime = getState().gameTime) {
  const dayInSeason = getDayWithinSeason(gameTime.day);
  const daysPerSeason = CONFIG.TIME.DAYS_PER_SEASON;
  const sIdx = gameTime.seasonIndex;
  // Шинный режим меняется при переходе Лето(1)->Осень(2) и Зима(3)->Весна(0)
  const isTransitionSeason = sIdx === 1 || sIdx === 3;
  if (!isTransitionSeason) {
    return (daysPerSeason - dayInSeason + daysPerSeason) * 24 + (24 - gameTime.minuteOfDay / 60);
  }
  const daysLeft = daysPerSeason - dayInSeason;
  return daysLeft * 24 + (24 - gameTime.minuteOfDay / 60);
}

export function getCurrentHour(gameTime = getState().gameTime) {
  return clamp(Math.floor(gameTime.minuteOfDay / CONFIG.TIME.MINUTES_PER_HOUR), 0, 23);
}

export function getTotalGameHoursElapsed(gameTime = getState().gameTime) {
  return (gameTime.day - 1) * CONFIG.TIME.HOURS_PER_DAY + gameTime.minuteOfDay / CONFIG.TIME.MINUTES_PER_HOUR;
}

export function formatClock(minuteOfDay = getState().gameTime.minuteOfDay) {
  const totalMinutes = Math.floor(minuteOfDay) % CONFIG.TIME.MINUTES_PER_DAY;
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getCurrentPeriodConfig(minuteOfDay = getState().gameTime.minuteOfDay) {
  const hour = clamp(Math.floor(minuteOfDay / 60), 0, 23);
  for (const period of CONFIG.TIME.PERIODS) {
    if (hour >= period.startHour && hour <= period.endHour) return period;
  }
  return CONFIG.TIME.PERIODS[2];
}

export function getCurrentSeasonConfig(seasonIndex = getState().gameTime.seasonIndex) {
  return CONFIG.TIME.SEASONS[seasonIndex] || CONFIG.TIME.SEASONS[0];
}

export function isNightPeriod(minuteOfDay = getState().gameTime.minuteOfDay) {
  return getCurrentPeriodConfig(minuteOfDay).id === 'night';
}

export function getCombinedDemandMultiplier(gameTime = getState().gameTime) {
  const period = getCurrentPeriodConfig(gameTime.minuteOfDay);
  const season = getCurrentSeasonConfig(gameTime.seasonIndex);
  return period.demandMultiplier * season.demandMultiplier;
}

export function getTimeFareMultiplier(minuteOfDay = getState().gameTime.minuteOfDay) {
  return getCurrentPeriodConfig(minuteOfDay).fareMultiplier;
}

let cachedSkyKey = '';
let cachedSkyState = null;

export function getSkyLightingState(
  minuteOfDay = getState().gameTime.minuteOfDay,
  seasonIndex = getState().gameTime.seasonIndex
) {
  const skyKey = `${seasonIndex}|${Math.round(minuteOfDay * 2)}`;
  if (skyKey === cachedSkyKey && cachedSkyState) {
    return cachedSkyState;
  }

  const hourFloat = clamp(minuteOfDay / 60, 0, 24);
  const frames = CONFIG.TIME.SKY_KEYFRAMES;

  let prevFrame = frames[0];
  let nextFrame = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i += 1) {
    if (hourFloat >= frames[i].hour && hourFloat <= frames[i + 1].hour) {
      prevFrame = frames[i];
      nextFrame = frames[i + 1];
      break;
    }
  }

  const span = Math.max(0.001, nextFrame.hour - prevFrame.hour);
  const t = clamp((hourFloat - prevFrame.hour) / span, 0, 1);

  const skyTop = lerpColor(prevFrame.skyTop, nextFrame.skyTop, t);
  const skyBottom = lerpColor(prevFrame.skyBottom, nextFrame.skyBottom, t);
  const sunIntensity = prevFrame.sunIntensity + (nextFrame.sunIntensity - prevFrame.sunIntensity) * t;
  const ambientIntensity = prevFrame.ambientIntensity + (nextFrame.ambientIntensity - prevFrame.ambientIntensity) * t;

  const season = getCurrentSeasonConfig(seasonIndex);
  const streetLights = hourFloat < 6.5 || hourFloat >= 19.5;
  const nightBlend = clamp(1 - (sunIntensity - 0.14) / 0.9, 0, 1);
  const groundColor = lerpColor(season.groundColorDay, season.groundColorNight, nightBlend);
  const fogColor = lerpColor(season.fogDay, season.fogNight, nightBlend);

  cachedSkyKey = skyKey;
  cachedSkyState = {
    hourFloat,
    skyTop,
    skyBottom,
    groundColor,
    fogColor,
    sunIntensity,
    ambientIntensity,
    streetLights,
    nightBlend,
    season
  };
  return cachedSkyState;
}

export function tickGameTime(dtSec) {
  const state = getState();
  const prevDay = state.gameTime.day;
  const prevSeason = state.gameTime.seasonIndex;
  const prevMinute = state.gameTime.minuteOfDay;
  const prevHour = Math.floor(prevMinute / 60);

  const deltaMinutes = dtSec * CONFIG.TIME.GAME_MINUTES_PER_REAL_SEC;
  const dtGameHours = deltaMinutes / CONFIG.TIME.MINUTES_PER_HOUR;

  let nextMinute = prevMinute + deltaMinutes;
  let nextDay = prevDay;
  let crossedMidnights = 0;

  while (nextMinute >= CONFIG.TIME.MINUTES_PER_DAY) {
    nextMinute -= CONFIG.TIME.MINUTES_PER_DAY;
    nextDay += 1;
    crossedMidnights += 1;
  }

  // Фиксируем ровное значение 00:00 в момент перехода через полночь
  if (crossedMidnights > 0) {
    nextMinute = 0;
  }

  const nextSeason = computeSeasonIndexForDay(nextDay);
  const nextHour = Math.floor(nextMinute / 60);
  const seasonChanged = nextSeason !== prevSeason;

  setGameTime(nextDay, nextSeason, nextMinute);

  // Предупреждение за 6 часов до смены шинного сезона (Лето->Осень или Зима->Весна)
  const hrsToTireShift = getHoursUntilNextTireSeasonChange(state.gameTime);
  const warnKey = `${nextDay}:${nextSeason}`;
  if (hrsToTireShift <= 6.2 && hrsToTireShift > 0.1 && state.plotOps.lastTireWarningKey !== warnKey) {
    state.plotOps.lastTireWarningKey = warnKey;
    const nextSeasonObj = getCurrentSeasonConfig((nextSeason + 1) % CONFIG.TIME.SEASONS.length);
    const reqTire = nextSeasonObj.requiredTire === 'winter' ? L('Зимние', 'Winter') : L('Летние', 'Summer');
    pushFloatingFeedback({
      text: L(`Через 6ч смена сезона! Подготовьте ${reqTire} шины`, `Season shifts in 6h! Prepare ${reqTire} tires`),
      subtext: L('Закупите шины на склад до полуночи', 'Stock tires before midnight'),
      color: '#ffb800'
    });
  }

  if (nextHour !== prevHour || crossedMidnights > 0) {
    emitEvent('hour_changed', { day: nextDay, hour: nextHour, seasonIndex: nextSeason });
  }

  if (seasonChanged) {
    const prevReq = prevSeason >= 2 ? 'winter' : 'summer';
    const nextReq = nextSeason >= 2 ? 'winter' : 'summer';
    if (prevReq !== nextReq) {
      state.plotOps.tireSeasonGraceHours = CONFIG.CARS.THRESHOLDS.TIRE_SEASON_GRACE_HOURS;
    }
    emitEvent('season_changed', {
      previousSeasonIndex: prevSeason,
      seasonIndex: nextSeason,
      season: getCurrentSeasonConfig(nextSeason)
    });
  }

  if (crossedMidnights > 0) {
    emitEvent('midnight_passed', {
      previousDay: prevDay,
      newDay: nextDay,
      seasonIndex: nextSeason
    });
  }

  return { dtGameHours, crossedMidnights, seasonChanged };
}

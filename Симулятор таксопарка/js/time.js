// js/time.js
// Управление игровым временем, суточными пиками спроса, сменой сезонов и расчётом освещения

import { CONFIG } from './config.js';
import { getState, setGameTime, emitEvent, clamp } from './state.js';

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

function lerpColor(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const k = clamp(t, 0, 1);
  return rgbToHex(
    a.r + (b.r - a.r) * k,
    a.g + (b.g - a.g) * k,
    a.b + (b.b - a.b) * k
  );
}

export function computeSeasonIndexForDay(day) {
  const zeroBasedDay = Math.max(0, day - 1);
  const seasonBlock = Math.floor(zeroBasedDay / CONFIG.TIME.DAYS_PER_SEASON);
  return seasonBlock % CONFIG.TIME.SEASONS.length;
}

export function getDayWithinSeason(day) {
  const zeroBasedDay = Math.max(0, day - 1);
  return (zeroBasedDay % CONFIG.TIME.DAYS_PER_SEASON) + 1;
}

export function getCurrentHour(gameTime = getState().gameTime) {
  return clamp(Math.floor(gameTime.minuteOfDay / CONFIG.TIME.MINUTES_PER_HOUR), 0, 23);
}

export function getCurrentMinute(gameTime = getState().gameTime) {
  return clamp(Math.floor(gameTime.minuteOfDay % CONFIG.TIME.MINUTES_PER_HOUR), 0, 59);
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
    if (hour >= period.startHour && hour <= period.endHour) {
      return period;
    }
  }
  return CONFIG.TIME.PERIODS[2]; // День по умолчанию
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

export function getSkyLightingState(
  minuteOfDay = getState().gameTime.minuteOfDay,
  seasonIndex = getState().gameTime.seasonIndex
) {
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
  const ambientAlpha = prevFrame.ambientAlpha + (nextFrame.ambientAlpha - prevFrame.ambientAlpha) * t;

  const season = getCurrentSeasonConfig(seasonIndex);
  const nightBlend = clamp(ambientAlpha / 0.52, 0, 1);
  const groundColor = lerpColor(season.groundColorDay, season.groundColorNight, nightBlend);
  const streetLights = hourFloat < 6.5 || hourFloat >= 19.5;

  return {
    hourFloat,
    skyTop,
    skyBottom,
    groundColor,
    ambientAlpha,
    streetLights,
    season
  };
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

  const nextSeason = computeSeasonIndexForDay(nextDay);
  const nextHour = Math.floor(nextMinute / 60);
  const seasonChanged = nextSeason !== prevSeason;

  setGameTime(nextDay, nextSeason, nextMinute);

  if (nextHour !== prevHour || crossedMidnights > 0) {
    emitEvent('hour_changed', {
      day: nextDay,
      hour: nextHour,
      seasonIndex: nextSeason
    });
  }

  if (crossedMidnights > 0) {
    for (let m = 0; m < crossedMidnights; m += 1) {
      const rolledDay = prevDay + m + 1;
      emitEvent('midnight_passed', {
        previousDay: rolledDay - 1,
        newDay: rolledDay,
        seasonIndex: computeSeasonIndexForDay(rolledDay)
      });
    }
  }

  if (seasonChanged) {
    const seasonCfg = getCurrentSeasonConfig(nextSeason);
    emitEvent('season_changed', {
      previousSeasonIndex: prevSeason,
      seasonIndex: nextSeason,
      season: seasonCfg
    });
  }

  return {
    dtGameHours,
    crossedMidnights,
    seasonChanged
  };
}

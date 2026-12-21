// js/minigames.js
// Тактильные приборные мини-механики на постах (с векторными SVG-иконками, без эмодзи):
// 1) ТРК / EV: удержание пистолета по цифровому таксометру литров
// 2) Аква-бокс: смыв грязи струёй высокого давления на Canvas
// 3) Техцентр: динамометрический гайковёрт на 3 узла

import {
  getCarById,
  getCarDisplayName,
  setActiveMiniGame,
  subscribe
} from './state.js';
import { L, getCurrencySymbol } from './i18n.js';
import { svgIcon } from './icons.js';
import { completeCarBayService } from './cars.js';
import { completeStationRepair, completeBuildingInteraction } from './buildings.js';
import { hasResearch } from './tycoon.js';
import { completeManualRide, cancelManualRide } from './orders.js';
import { playSfx } from './audio.js';

let rootEl = null;
let session = null;

function closeMiniGameModal() {
  const prev = session;
  session = null;
  setActiveMiniGame(null);
  if (rootEl) {
    rootEl.style.display = 'none';
    rootEl.innerHTML = '';
  }
  // Smoothly convert unfinished manual rides into auto-trips (never cancel player's order/cash)
  if (prev && prev.kind === 'ride' && !prev.finished && prev.tripId) {
    const trip = (getState().activeTrips || []).find((t) => t.id === prev.tripId);
    if (trip) {
      trip.isManualRide = false;
      trip.manualBonusMult = 1.0;
    }
  }
}

function startSessionFromState(mg) {
  if (!mg) {
    session = null;
    if (rootEl) {
      rootEl.style.display = 'none';
      rootEl.innerHTML = '';
    }
    return;
  }

  if (mg.kind === 'station_repair') {
    startStationRepairMiniGame(mg);
    return;
  }

  if (mg.kind === 'building_event') {
    startBuildingEventMiniGame(mg);
    return;
  }

  const car = getCarById(mg.carId);
  if (!car) {
    closeMiniGameModal();
    return;
  }

  if (mg.kind === 'refuel') {
    const target = mg.targetUnits || 28;
    const tol = Math.max(1.8, Math.round(target * 0.08 * 10) / 10);
    session = {
      kind: 'refuel',
      carId: car.id,
      carName: getCarDisplayName(car),
      isEv: Boolean(mg.isEv),
      pumped: 0,
      target,
      minGreen: Math.max(1, Math.round((target - tol) * 10) / 10),
      maxGreen: Math.round((target + tol) * 10) / 10,
      maxLimit: Math.round((target + tol * 2.8) * 10) / 10,
      holding: false,
      tickSoundAcc: 0,
      finished: false
    };
    renderRefuelMiniGameShell();
  } else if (mg.kind === 'wash') {
    const spots = [];
    const alreadyClean = Number(mg.alreadyCleanRatio) || 0;
    const spotsCount = Math.max(5, Math.round(12 * (1 - alreadyClean * 0.7)));
    for (let i = 0; i < spotsCount; i += 1) {
      spots.push({
        nx: 0.17 + (i % 4) * 0.21 + (Math.random() - 0.5) * 0.06,
        ny: 0.28 + Math.floor(i / 4) * 0.21 + (Math.random() - 0.5) * 0.05,
        r: 22 + Math.random() * 10,
        dirt: 1.0
      });
    }
    session = {
      kind: 'wash',
      carId: car.id,
      carName: getCarDisplayName(car),
      spots,
      spraying: false,
      pointerX: 180,
      pointerY: 95,
      foamBubbles: [],
      elapsedSec: 0,
      soundAcc: 0,
      cleanPct: 0,
      finished: false
    };
    renderWashMiniGameShell();
  } else if (mg.kind === 'ride') {
    startRideMiniGame(mg, car);
  } else {
    const totalBolts = mg.serviceType === 'tire_change' ? 4 : 3;
    session = {
      kind: 'repair',
      carId: car.id,
      carName: getCarDisplayName(car),
      serviceType: mg.serviceType,
      targetTireType: mg.targetTireType || 'winter',
      boltsDone: 0,
      totalBolts,
      misses: 0,
      needlePos: 0.15,
      needleDir: 1,
      needleSpeed: hasResearch('fast_nozzles') ? 1.15 : 1.35,
      zoneStart: 0.36,
      zoneEnd: hasResearch('fast_nozzles') ? 0.68 : 0.64,
      finished: false
    };
    renderRepairMiniGameShell();
  }
}

function renderRefuelMiniGameShell() {
  if (!rootEl || !session) return;
  const unitLabel = session.isEv ? L('кВт·ч', 'kWh') : L('л', 'L');
  const title = session.isEv ? L('Терминал быстрой зарядки EV', 'EV Fast-Charge Terminal') : L('Топливная колонка ТРК', 'Fuel Dispenser Terminal');

  rootEl.style.display = 'flex';
  rootEl.innerHTML = `
    <div class="mg-card">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${L('РУЧНОЙ ПОСТ • ДО НАЙМА ЗАПРАВЩИКА', 'MANUAL BAY • UNTIL ATTENDANT HIRED')}</div>
          <h3>${svgIcon(session.isEv ? 'bolt' : 'fuel', 18)} <span>${title} — ${session.carName}</span></h3>
        </div>
        <button class="icon-ctrl-btn" data-mg-action="close" aria-label="${L('Закрыть', 'Close')}">${svgIcon('close', 16)}</button>
      </div>

      <div class="mg-pump-screen">
        <div class="mg-pump-row">
          <span>${L('СЧЁТЧИК ПОДАЧИ', 'METER OUTPUT')}</span>
          <strong id="mg-pumped-val">0.0 ${unitLabel}</strong>
        </div>
        <div class="mg-pump-row target">
          <span>${L('ЗЕЛЁНЫЙ ДОПУСК', 'TARGET RANGE')}</span>
          <strong>${session.minGreen.toFixed(1)} – ${session.maxGreen.toFixed(1)} ${unitLabel}</strong>
        </div>
      </div>

      <div class="mg-gauge-track">
        <div class="mg-gauge-green" style="left:${(session.minGreen / session.maxLimit) * 100}%; width:${((session.maxGreen - session.minGreen) / session.maxLimit) * 100}%"></div>
        <div class="mg-gauge-fill" id="mg-fuel-fill" style="width:0%"></div>
      </div>

      <div class="mg-hint" id="mg-refuel-hint">${L('Удерживайте клавишу подачи (или ПРОБЕЛ) и отпустите внутри зелёного допуска', 'Hold dispense trigger (or SPACE) and release inside the green window')}</div>

      <button class="mg-hold-btn" id="mg-nozzle-btn">
        ${svgIcon(session.isEv ? 'bolt' : 'fuel', 18)}
        <span>${session.isEv ? L('УДЕРЖИВАТЬ КОННЕКТОР', 'HOLD EV CONNECTOR') : L('УДЕРЖИВАТЬ ПИСТОЛЕТ ТРК', 'HOLD FUEL TRIGGER')}</span>
      </button>
    </div>
  `;

  const btn = rootEl.querySelector('#mg-nozzle-btn');
  if (btn) {
    const beginHold = (e) => {
      e.preventDefault();
      if (!session || session.finished) return;
      session.holding = true;
      btn.classList.add('active');
    };
    const endHold = (e) => {
      e.preventDefault();
      releaseRefuelNozzle();
    };
    btn.addEventListener('pointerdown', beginHold);
    btn.addEventListener('pointerup', endHold);
    btn.addEventListener('pointerleave', endHold);
    btn.addEventListener('pointercancel', endHold);
  }
}

function releaseRefuelNozzle() {
  if (!session || session.kind !== 'refuel' || !session.holding || session.finished) return;
  session.holding = false;
  rootEl?.querySelector('#mg-nozzle-btn')?.classList.remove('active');

  // Credit proportional fuel pumped on early release instead of rejecting the player
  if (session.pumped > 0.2 && session.pumped < session.minGreen) {
    session.finished = true;
    completeCarBayService(session.carId, {
      manual: true,
      qualityGrade: 'good',
      overfillUnits: 0
    });
    return;
  }
  if (session.pumped < session.minGreen) {
    const hintEl = rootEl?.querySelector('#mg-refuel-hint');
    if (hintEl) {
      hintEl.textContent = L(
        'Удерживайте кнопку подачи (или ПРОБЕЛ)',
        'Hold the dispense trigger (or SPACE)'
      );
    }
    return;
  }
  finishRefuelSession();
}

function finishRefuelSession() {
  if (!session || session.finished) return;
  session.finished = true;
  const isPerfect = session.pumped >= session.minGreen && session.pumped <= session.maxGreen;
  const overfill = Math.max(0, session.pumped - session.maxGreen);
  completeCarBayService(session.carId, {
    manual: true,
    qualityGrade: isPerfect ? 'perfect' : 'good',
    overfillUnits: overfill
  });
}

function renderWashMiniGameShell() {
  if (!rootEl || !session) return;
  rootEl.style.display = 'flex';
  rootEl.innerHTML = `
    <div class="mg-card">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${L('РУЧНОЙ ПОСТ • ДО НАЙМА МОЙЩИКА', 'MANUAL BAY • UNTIL WASHER HIRED')}</div>
          <h3>${svgIcon('droplet', 18)} <span>${L('Аква-бокс высокого давления', 'High-Pressure Aqua Bay')} — ${session.carName}</span></h3>
        </div>
        <button class="icon-ctrl-btn" data-mg-action="close" aria-label="${L('Закрыть', 'Close')}">${svgIcon('close', 16)}</button>
      </div>

      <div class="mg-wash-bar-row">
        <span>${L('Чистота кузова', 'Body Cleanliness')}</span>
        <strong id="mg-wash-pct">0%</strong>
      </div>

      <canvas id="mg-wash-canvas" class="mg-wash-canvas" width="380" height="180"></canvas>

      <div class="mg-hint">${L('Проведите струёй воды по грязным зонам кузова (или нажмите «Быстрый смыв»)', 'Sweep the pressure jet across mud spots (or tap Quick Rinse)')}</div>
      <button class="btn ghost full" id="mg-wash-assist-btn">${svgIcon('droplet', 15)} <span>${L('Импульс давления (+35%)', 'Pressure Pulse (+35%)')}</span></button>
    </div>
  `;

  const cvs = rootEl.querySelector('#mg-wash-canvas');
  if (cvs) {
    const updatePointer = (e) => {
      const rect = cvs.getBoundingClientRect();
      session.pointerX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * cvs.width;
      session.pointerY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * cvs.height;
    };

    cvs.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!session || session.finished) return;
      session.spraying = true;
      updatePointer(e);
      cvs.setPointerCapture?.(e.pointerId);
    });

    cvs.addEventListener('pointermove', (e) => {
      if (!session || session.finished) return;
      updatePointer(e);
      if (e.pointerType === 'mouse') session.spraying = true;
    });

    const stopSpray = () => { if (session) session.spraying = false; };
    cvs.addEventListener('pointerup', stopSpray);
    cvs.addEventListener('pointerleave', stopSpray);
  }

  // Доступная кнопочная/клавиатурная альтернатива жесту перетаскивания (WCAG 2.2 dragging-alternative!)
  rootEl.querySelector('#mg-wash-assist-btn')?.addEventListener('click', () => {
    if (!session || session.finished) return;
    playSfx('spray');
    for (const sp of session.spots) {
      sp.dirt = Math.max(0, sp.dirt - 0.36);
    }
  });
}

function tickWashMiniGame(dtSec) {
  const cvs = rootEl?.querySelector('#mg-wash-canvas');
  if (!cvs || !session) return;
  const ctx = cvs.getContext('2d');
  const W = cvs.width;
  const H = cvs.height;

  session.elapsedSec += dtSec;

  if (session.spraying && !session.finished) {
    session.soundAcc += dtSec;
    if (session.soundAcc >= 0.09) {
      session.soundAcc = 0;
      playSfx('spray');
    }
    const washSpeed = hasResearch('fast_nozzles') ? 4.3 : 3.6;
    for (const sp of session.spots) {
      if (sp.dirt <= 0) continue;
      if (Math.hypot(session.pointerX - sp.nx * W, session.pointerY - sp.ny * H) < sp.r + 28) {
        sp.dirt = Math.max(0, sp.dirt - dtSec * washSpeed);
      }
    }
    if (session.foamBubbles.length < 26) {
      session.foamBubbles.push({
        x: session.pointerX + (Math.random() - 0.5) * 26,
        y: session.pointerY + (Math.random() - 0.5) * 26,
        r: 4 + Math.random() * 8,
        life: 0.42
      });
    }
  }

  for (let i = session.foamBubbles.length - 1; i >= 0; i -= 1) {
    session.foamBubbles[i].life -= dtSec;
    if (session.foamBubbles[i].life <= 0) session.foamBubbles.splice(i, 1);
  }

  const cleanRatio = 1 - session.spots.reduce((s, p) => s + p.dirt, 0) / session.spots.length;
  session.cleanPct = Math.min(100, Math.round(cleanRatio * 100));
  const pctEl = rootEl.querySelector('#mg-wash-pct');
  if (pctEl) pctEl.textContent = `${session.cleanPct}%`;

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#121316';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#ffb800';
  ctx.beginPath();
  ctx.roundRect(42, 32, W - 84, H - 64, 24);
  ctx.fill();

  ctx.fillStyle = '#181b22';
  ctx.beginPath();
  ctx.roundRect(96, 46, W - 192, H - 92, 12);
  ctx.fill();

  ctx.fillStyle = '#121316';
  for (let k = 0; k < 5; k += 1) {
    ctx.fillRect(150 + k * 14, H * 0.5 - 6, 8, 6);
    ctx.fillRect(157 + k * 14, H * 0.5, 8, 6);
  }

  for (const sp of session.spots) {
    if (sp.dirt <= 0.02) continue;
    ctx.fillStyle = `rgba(88, 62, 38, ${sp.dirt * 0.88})`;
    ctx.beginPath();
    ctx.arc(sp.nx * W, sp.ny * H, sp.r * (0.45 + 0.55 * sp.dirt), 0, Math.PI * 2);
    ctx.fill();
  }

  for (const b of session.foamBubbles) {
    ctx.fillStyle = `rgba(224, 242, 254, ${b.life * 1.8})`;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (session.spraying) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(W * 0.5, H);
    ctx.lineTo(session.pointerX, session.pointerY);
    ctx.stroke();
  }

  if (cleanRatio >= 0.86 && !session.finished) {
    session.finished = true;
    completeCarBayService(session.carId, {
      manual: true,
      qualityGrade: session.elapsedSec <= 5.5 ? 'perfect' : 'good'
    });
  }
}

function renderRepairMiniGameShell() {
  if (!rootEl || !session) return;
  const isTire = session.serviceType === 'tire_change';
  const tireTargetLbl = session.targetTireType === 'winter'
    ? L('Зимние шипы', 'Winter Studded')
    : L('Летние', 'Summer Tires');
  const nodeNames = isTire
    ? [
        L('Болт 1/4: Переднее левое колесо', 'Bolt 1/4: Front Left Wheel'),
        L('Болт 2/4: Переднее правое колесо', 'Bolt 2/4: Front Right Wheel'),
        L('Болт 3/4: Заднее левое колесо', 'Bolt 3/4: Rear Left Wheel'),
        L('Болт 4/4: Заднее правое колесо', 'Bolt 4/4: Rear Right Wheel')
      ]
    : [
        L('Узел 1/3: Ступица и колёса', 'Node 1/3: Wheel Hub'),
        L('Узел 2/3: Рычаги подвески', 'Node 2/3: Suspension Struts'),
        L('Узел 3/3: Моторный блок', 'Node 3/3: Engine Mount')
      ];

  rootEl.style.display = 'flex';
  rootEl.innerHTML = `
    <div class="mg-card">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${isTire ? L('ШИНОМОНТАЖ • РУЧНАЯ ПЕРЕОБУВКА', 'TIRE BAY • MANUAL SWAP') : L('РУЧНОЙ ПОСТ / ПОДМЕНА РАБОТНИКА', 'MANUAL BAY / COVERING WORKER')}</div>
          <h3>${svgIcon(isTire ? 'tire' : 'wrench', 18)} <span>${isTire ? `${L('Переобувка:', 'Tire Swap:')} ${tireTargetLbl}` : L('Техцентр таксопарка', 'Fleet Tech Bay')} — ${session.carName}</span></h3>
        </div>
        <button class="icon-ctrl-btn" data-mg-action="close" aria-label="${L('Закрыть', 'Close')}">${svgIcon('close', 16)}</button>
      </div>

      <div class="mg-bolts-row">
        ${Array.from({ length: session.totalBolts }, (_, idx) => `<div class="mg-bolt-chip ${idx === 0 ? 'current' : ''}">${svgIcon('wrench', 13)} <span>#${idx + 1}</span></div>`).join('')}
      </div>

      <div class="mg-node-label" id="mg-node-label">${nodeNames[0]}</div>

      <div class="mg-torque-bar">
        <div class="mg-torque-green" id="mg-torque-green" style="left:${session.zoneStart * 100}%; width:${(session.zoneEnd - session.zoneStart) * 100}%"></div>
        <div class="mg-torque-needle" id="mg-torque-needle" style="left:15%"></div>
      </div>

      <div class="mg-hint">${L('Нажмите «ЗАТЯНУТЬ» (или ПРОБЕЛ), когда стрелка динамометра в зелёном секторе', 'Press TIGHTEN (or SPACE) while the torque needle is inside the green sector')}</div>

      <button class="mg-hold-btn" id="mg-wrench-btn">${svgIcon(isTire ? 'tire' : 'wrench', 18)} <span>${isTire ? L('ЗАТЯНУТЬ ГАЙКУ', 'TORQUE LUG NUT') : L('ЗАТЯНУТЬ МОМЕНТ', 'TIGHTEN TORQUE')}</span></button>
    </div>
  `;

  rootEl.querySelector('#mg-wrench-btn')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    strikeTorqueWrench();
  });
}

function strikeTorqueWrench() {
  if (!session || session.kind !== 'repair' || session.finished) return;

  if (session.needlePos >= session.zoneStart && session.needlePos <= session.zoneEnd) {
    playSfx('wrench');
    session.boltsDone += 1;
    if (session.boltsDone >= session.totalBolts) {
      session.finished = true;
      completeCarBayService(session.carId, {
        manual: true,
        qualityGrade: session.misses === 0 ? 'perfect' : 'good'
      });
      return;
    }

    session.zoneStart = 0.22 + Math.random() * 0.42;
    session.zoneEnd = session.zoneStart + 0.24;
    session.needleSpeed += 0.22;

    const greenEl = rootEl?.querySelector('#mg-torque-green');
    if (greenEl) {
      greenEl.style.left = `${session.zoneStart * 100}%`;
      greenEl.style.width = `${(session.zoneEnd - session.zoneStart) * 100}%`;
    }

    rootEl?.querySelectorAll('.mg-bolt-chip').forEach((el, idx) => {
      el.classList.toggle('done', idx < session.boltsDone);
      el.classList.toggle('current', idx === session.boltsDone);
    });

    const nodeNames = session.serviceType === 'tire_change'
      ? [
          L('Болт 1/4: Переднее левое колесо', 'Bolt 1/4: Front Left Wheel'),
          L('Болт 2/4: Переднее правое колесо', 'Bolt 2/4: Front Right Wheel'),
          L('Болт 3/4: Заднее левое колесо', 'Bolt 3/4: Rear Left Wheel'),
          L('Болт 4/4: Заднее правое колесо', 'Bolt 4/4: Rear Right Wheel')
        ]
      : [
          L('Узел 1/3: Ступица и колёса', 'Node 1/3: Wheel Hub'),
          L('Узел 2/3: Рычаги подвески', 'Node 2/3: Suspension Struts'),
          L('Узел 3/3: Моторный блок', 'Node 3/3: Engine Mount')
        ];
    const lbl = rootEl?.querySelector('#mg-node-label');
    if (lbl) lbl.textContent = nodeNames[session.boltsDone] || '';
  } else {
    session.misses += 1;
    playSfx('warning');
  }
}

export function initMiniGames() {
  rootEl = document.getElementById('minigame-overlay');
  if (!rootEl) return;

  rootEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-mg-action="close"]')) {
      playSfx('click');
      closeMiniGameModal();
      return;
    }
    const actEl = e.target.closest('[data-ride-act]');
    if (actEl && session?.kind === 'ride' && !session.finished) {
      handleRideAction(actEl.getAttribute('data-ride-act'), actEl.getAttribute('data-val'));
      return;
    }
    const stEl = e.target.closest('[data-st-act]');
    if (stEl && session?.kind === 'station_repair' && !session.finished) {
      handleStationRepairClick(stEl.getAttribute('data-st-act'), stEl.getAttribute('data-val'));
      return;
    }
    const evEl = e.target.closest('[data-ev-act]');
    if (evEl && session?.kind === 'building_event' && !session.finished) {
      handleBuildingEventClick(evEl.getAttribute('data-ev-act'), evEl.getAttribute('data-val'));
    }
  });

  rootEl.addEventListener('input', (e) => {
    const sl = e.target.closest('[data-hydro-idx]');
    if (sl && session?.kind === 'station_repair' && session.stationMode === 'hydraulics' && !session.finished) {
      const idx = Number(sl.getAttribute('data-hydro-idx'));
      handleHydraulicSliderInput(idx, Number(sl.value));
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!session || session.finished) return;
    if (session.kind === 'ride') {
      if (e.code === 'Escape') {
        closeMiniGameModal();
        return;
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        if (session.rideMode === 'slalom') session.targetX = Math.max(46, session.targetX - 46);
        else if (session.rideMode === 'navigator' && !e.repeat) handleRideAction('fork', '0');
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        if (session.rideMode === 'slalom') session.targetX = Math.min(334, session.targetX + 46);
        else if (session.rideMode === 'navigator' && !e.repeat) handleRideAction('fork', '2');
      } else if ((e.code === 'ArrowUp' || e.code === 'KeyW') && session.rideMode === 'navigator' && !e.repeat) {
        e.preventDefault();
        handleRideAction('fork', '1');
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (session.rideMode === 'traffic') session.gasHeld = true;
        else if (session.rideMode === 'parking') session.gasHeld = true;
        else if (session.rideMode === 'trunk' && !e.repeat) triggerCurrentTrunkStep();
      } else if ((e.code === 'ArrowDown' || e.code === 'ShiftLeft') && session.rideMode === 'parking') {
        e.preventDefault();
        session.brakeHeld = true;
        session.gasHeld = false;
      }
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (session.kind === 'refuel' && !session.holding) {
        session.holding = true;
        rootEl?.querySelector('#mg-nozzle-btn')?.classList.add('active');
      } else if (session.kind === 'wash') {
        playSfx('spray');
        for (const sp of session.spots) sp.dirt = Math.max(0, sp.dirt - 0.36);
      } else if (session.kind === 'repair' && !e.repeat) {
        strikeTorqueWrench();
      }
    } else if (e.code === 'Escape') {
      closeMiniGameModal();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (!session || session.finished) return;
    if (session.kind === 'ride' && e.code === 'Space') {
      session.gasHeld = false;
    } else if (session.kind === 'ride' && (e.code === 'ArrowDown' || e.code === 'ShiftLeft')) {
      session.brakeHeld = false;
    } else if (e.code === 'Space' && session.kind === 'refuel') {
      e.preventDefault();
      releaseRefuelNozzle();
    }
  });

  subscribe('minigame_changed', startSessionFromState);
}

// --- 3 МИНИ-ИГРЫ ПОЧИНКИ СТАНЦИЙ ОБСЛУЖИВАНИЯ ---

function finishStationRepairSession() {
  if (!session || session.kind !== 'station_repair' || session.finished) return;
  session.finished = true;
  if (session.isBuildingEvent) {
    completeBuildingInteraction(session.zoneId, { wasEvent: Boolean(session.wasEvent) });
  } else {
    completeStationRepair(session.zoneId);
  }
}

function renderStationRepairShell(subtitle, innerHtml) {
  if (!rootEl || !session) return;
  rootEl.style.display = 'flex';
  const kicker = session.isBuildingEvent
    ? L('ОБСЛУЖИВАНИЕ ОБЪЕКТА', 'FACILITY OPERATION')
    : L('АВАРИЙНЫЙ РЕМОНТ СТАНЦИИ', 'STATION EMERGENCY REPAIR');
  rootEl.innerHTML = `
    <div class="mg-card">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${kicker}</div>
          <h3>${svgIcon('wrench', 18)} <span>${session.zoneTitle} — ${subtitle}</span></h3>
        </div>
        <button class="icon-ctrl-btn" data-mg-action="close" aria-label="${L('Закрыть', 'Close')}">${svgIcon('close', 16)}</button>
      </div>
      ${innerHtml}
    </div>
  `;
}

function startStationRepairMiniGame(mg) {
  const zoneId = mg.zoneId || 'fuel_station';
  const zoneTitle = mg.zoneTitle || zoneId;
  const mode = mg.mode || (zoneId === 'fuel_station' ? 'wires' : zoneId === 'car_wash' ? 'pipes' : 'hydraulics');

  if (mode === 'wires') {
    const colors = [
      { id: 'amber', hex: '#ffb800', ru: 'Питание +24В', en: 'Power +24V' },
      { id: 'sky', hex: '#38bdf8', ru: 'Датчик давления', en: 'Pressure Sensor' },
      { id: 'red', hex: '#ef4444', ru: 'Фаза ТРК', en: 'Pump Phase' }
    ];
    const rightOrder = [0, 1, 2];
    for (let i = rightOrder.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [rightOrder[i], rightOrder[j]] = [rightOrder[j], rightOrder[i]];
    }
    if (rightOrder.every((v, idx) => v === idx)) {
      [rightOrder[0], rightOrder[1]] = [rightOrder[1], rightOrder[0]];
    }
    session = {
      kind: 'station_repair',
      stationMode: 'wires',
      zoneId,
      zoneTitle,
      isBuildingEvent: Boolean(mg.isBuildingEvent),
      wasEvent: Boolean(mg.wasEvent),
      colors,
      rightOrder,
      selectedLeft: null,
      matched: [false, false, false],
      finished: false
    };
    renderWiresBoard();
  } else if (mode === 'pipes') {
    session = {
      kind: 'station_repair',
      stationMode: 'pipes',
      zoneId,
      zoneTitle,
      isBuildingEvent: Boolean(mg.isBuildingEvent),
      wasEvent: Boolean(mg.wasEvent),
      leaksSealed: [false, false, false, false],
      finished: false
    };
    renderPipesBoard();
  } else {
    const bands = [0, 1, 2].map(() => {
      const min = 14 + Math.floor(Math.random() * 58);
      return { min, max: min + 18, val: Math.random() < 0.5 ? 6 : 94 };
    });
    session = {
      kind: 'station_repair',
      stationMode: 'hydraulics',
      zoneId,
      zoneTitle,
      isBuildingEvent: Boolean(mg.isBuildingEvent),
      wasEvent: Boolean(mg.wasEvent),
      bands,
      finished: false
    };
    renderHydraulicsBoard();
  }
}

function renderWiresBoard() {
  if (!session || session.stationMode !== 'wires') return;
  const rows = [0, 1, 2].map((rIdx) => {
    const lc = session.colors[rIdx];
    const rcIdx = session.rightOrder[rIdx];
    const rc = session.colors[rcIdx];
    const lDone = session.matched[rIdx];
    const rDone = session.matched[rcIdx];
    const lSel = session.selectedLeft === rIdx;
    return `
      <div class="mg-wire-row">
        <button class="mg-wire-btn ${lSel ? 'selected' : ''} ${lDone ? 'done' : ''}" data-st-act="wire-left" data-val="${rIdx}" ${lDone ? 'disabled' : ''}>
          <span class="mg-wire-dot" style="background:${lc.hex}"></span>
          <span>${L(lc.ru, lc.en)}</span>
        </button>
        <span class="mg-wire-arrow">${lDone ? '━━━✓' : '···'}</span>
        <button class="mg-wire-btn ${rDone ? 'done' : ''}" data-st-act="wire-right" data-val="${rcIdx}" ${rDone ? 'disabled' : ''}>
          <span class="mg-wire-dot" style="background:${rc.hex}"></span>
          <span>${L('Клемма', 'Port')} #${rcIdx + 1}</span>
        </button>
      </div>
    `;
  }).join('');

  renderStationRepairShell(L('Электрощит', 'Breaker Box'), `
    <div class="mg-wires-grid">${rows}</div>
    <div class="mg-hint">${L('Нажмите провод слева и затем клемму такого же цвета справа', 'Select a wire on the left, then click the matching color terminal on the right')}</div>
  `);
}

function renderPipesBoard() {
  if (!session || session.stationMode !== 'pipes') return;
  const sealedCount = session.leaksSealed.filter(Boolean).length;
  const valvesHtml = session.leaksSealed.map((sealed, idx) => `
    <button class="mg-leak-valve ${sealed ? 'sealed' : 'leaking'}" data-st-act="seal-leak" data-val="${idx}" ${sealed ? 'disabled' : ''}>
      ${svgIcon(sealed ? 'check' : 'droplet', 18)}
      <span>${sealed ? L('Перекрыто', 'Sealed') : `${L('Вентиль', 'Valve')} #${idx + 1}`}</span>
    </button>
  `).join('');

  renderStationRepairShell(L('Трубопровод мойки', 'Wash Pipeline'), `
    <div class="mg-ride-stats">
      <span>${L('Перекрыто течей:', 'Leaks sealed:')} <b>${sealedCount}/4</b></span>
      <span class="pill ${sealedCount === 4 ? 'good' : 'bad'}">${sealedCount === 4 ? 'OK' : L('АВАРИЯ', 'LEAK')}</span>
    </div>
    <div class="mg-pipe-board">${valvesHtml}</div>
    <div class="mg-hint">${L('Перекройте все 4 прорвавшихся водяных вентиля по очереди', 'Click all 4 bursting water valves to stop the leaks')}</div>
  `);
}

function renderHydraulicsBoard() {
  if (!session || session.stationMode !== 'hydraulics') return;
  const allOk = session.bands.every((b) => b.val >= b.min && b.val <= b.max);
  const rows = session.bands.map((b, idx) => {
    const inGreen = b.val >= b.min && b.val <= b.max;
    return `
      <div class="mg-hydro-row">
        <div class="stat-bar-head">
          <span>${L('Стойка подъёмника', 'Lift Cylinder')} #${idx + 1} (${b.min}–${b.max} bar)</span>
          <b id="mg-hydro-val-${idx}" class="pill ${inGreen ? 'good' : 'warn'}">${b.val} bar</b>
        </div>
        <div class="mg-hydro-track-wrap">
          <div class="mg-hydro-green" style="left:${b.min}%;width:${b.max - b.min}%"></div>
          <input type="range" class="ui-range" style="--pct:${b.val}%" min="0" max="100" value="${b.val}" data-hydro-idx="${idx}">
        </div>
      </div>
    `;
  }).join('');

  renderStationRepairShell(L('Калибровка СТО', 'Lift Calibration'), `
    <div class="mg-qte-grid">${rows}</div>
    <div class="mg-hint">${L('Выставьте все 3 датчика давления в зелёные зоны', 'Align all 3 hydraulic gauges into the green pressure zones')}</div>
    <button class="btn emerald" id="mg-hydro-confirm" data-st-act="confirm-hydro" ${allOk ? '' : 'disabled'}>
      ${svgIcon('check', 15)} <span>${L('Зафиксировать калибровку', 'Confirm Calibration')}</span>
    </button>
  `);
}

function handleHydraulicSliderInput(idx, val) {
  if (!session || session.stationMode !== 'hydraulics') return;
  const band = session.bands[idx];
  if (!band) return;
  band.val = val;

  const sl = rootEl?.querySelector(`[data-hydro-idx="${idx}"]`);
  if (sl) sl.style.setProperty('--pct', `${val}%`);
  const inGreen = val >= band.min && val <= band.max;
  const valEl = rootEl?.querySelector(`#mg-hydro-val-${idx}`);
  if (valEl) {
    valEl.textContent = `${val} bar`;
    valEl.className = `pill ${inGreen ? 'good' : 'warn'}`;
  }
  const allOk = session.bands.every((b) => b.val >= b.min && b.val <= b.max);
  const btn = rootEl?.querySelector('#mg-hydro-confirm');
  if (btn) btn.disabled = !allOk;
}

function handleStationRepairClick(act, val) {
  if (!session || session.kind !== 'station_repair' || session.finished) return;
  if (act === 'wire-left') {
    session.selectedLeft = Number(val);
    playSfx('click');
    renderWiresBoard();
  } else if (act === 'wire-right') {
    if (session.selectedLeft === null) return;
    const rightColorIdx = Number(val);
    if (session.selectedLeft === rightColorIdx) {
      session.matched[rightColorIdx] = true;
      session.selectedLeft = null;
      playSfx('wrench');
      renderWiresBoard();
      if (session.matched.every(Boolean)) {
        finishStationRepairSession();
      }
    } else {
      session.selectedLeft = null;
      playSfx('warning');
      renderWiresBoard();
    }
  } else if (act === 'seal-leak') {
    const idx = Number(val);
    if (!session.leaksSealed[idx]) {
      session.leaksSealed[idx] = true;
      playSfx('wrench');
      renderPipesBoard();
      if (session.leaksSealed.every(Boolean)) {
        finishStationRepairSession();
      }
    }
  } else if (act === 'confirm-hydro') {
    if (session.bands.every((b) => b.val >= b.min && b.val <= b.max)) {
      finishStationRepairSession();
    }
  }
}

// --- 5 МИНИ-ИГР ПО 10 СЕКУНД ДЛЯ РУЧНОЙ ПОЕЗДКИ ВЛАДЕЛЬЦА (ВЫПЛАТА ×1.5) ---

function rideStatsBarHtml(remSec, mistakes) {
  const mult = mistakes >= 2 ? '×1.2' : '×1.5';
  return `
    <div class="mg-ride-stats">
      <span id="mg-ride-timer">${L('В пути:', 'Time:')} <b>${Math.max(0, remSec).toFixed(1)}s</b></span>
      <span id="mg-ride-mistakes">${L('Ошибки:', 'Errors:')} <b>${mistakes}</b></span>
      <span id="mg-ride-mult" class="pill ${mistakes >= 2 ? 'warn' : 'good'}">${L('Бонус', 'Bonus')} ${mult}</span>
    </div>
  `;
}

function updateRideStatsDom() {
  if (!rootEl || !session || session.kind !== 'ride') return;
  const rem = Math.max(0, session.duration - session.elapsed);
  const tEl = rootEl.querySelector('#mg-ride-timer b');
  const mEl = rootEl.querySelector('#mg-ride-mistakes b');
  const xEl = rootEl.querySelector('#mg-ride-mult');
  if (tEl) tEl.textContent = `${rem.toFixed(1)}s`;
  if (mEl) mEl.textContent = String(session.mistakes);
  if (xEl) {
    const mult = session.mistakes >= 2 ? '×1.2' : '×1.5';
    xEl.textContent = `${L('Бонус', 'Bonus')} ${mult}`;
    xEl.className = `pill ${session.mistakes >= 2 ? 'warn' : 'good'}`;
  }
}

function finishRideSession() {
  if (!session || session.kind !== 'ride' || session.finished) return;
  session.finished = true;
  completeManualRide(session.tripId, { mistakes: session.mistakes });
}

function startRideMiniGame(mg, car) {
  const carName = getCarDisplayName(car);
  const route = mg.order ? `${mg.order.from} → ${mg.order.to}` : carName;
  const mode = mg.rideMode || 'slalom';

  if (mode === 'slalom') {
    session = {
      kind: 'ride', rideMode: 'slalom', tripId: mg.tripId, carId: car.id, carName, route,
      elapsed: 0, duration: 10.0, mistakes: 0, finished: false,
      carX: 190, targetX: 190, spawnAcc: 0, hitInvuln: 0, obstacles: []
    };
    renderRideShell(L('Объезд препятствий', 'Obstacle Slalom'), `
      <canvas id="mg-ride-canvas" class="mg-ride-canvas" width="380" height="205"></canvas>
      <div class="mg-hint">${L('Двигайте мышкой, пальцем или ← / → чтобы объезжать конусы и ямы', 'Move mouse, touch or ← / → to dodge cones & potholes')}</div>
    `);
    const cvs = rootEl.querySelector('#mg-ride-canvas');
    const moveCar = (e) => {
      if (!session || session.finished) return;
      const r = cvs.getBoundingClientRect();
      session.targetX = Math.max(46, Math.min(334, ((e.clientX - r.left) / Math.max(1, r.width)) * 380));
    };
    cvs?.addEventListener('pointerdown', (e) => { e.preventDefault(); moveCar(e); });
    cvs?.addEventListener('pointermove', moveCar);
  } else if (mode === 'trunk') {
    session = {
      kind: 'ride', rideMode: 'trunk', tripId: mg.tripId, carId: car.id, carName, route,
      elapsed: 0, duration: 10.0, mistakes: 0, finished: false,
      step: 0, bagsLoaded: [false, false, false]
    };
    renderTrunkQteBody();
  } else if (mode === 'traffic') {
    session = {
      kind: 'ride', rideMode: 'traffic', tripId: mg.tripId, carId: car.id, carName, route,
      elapsed: 0, duration: 12.0, mistakes: 0, finished: false,
      pos: 20, speed: 0, gasHeld: false, flashRed: 0,
      lights: [
        { x: 245, phase: 0.4, crossed: false },
        { x: 515, phase: 2.3, crossed: false },
        { x: 785, phase: 1.2, crossed: false }
      ]
    };
    renderRideShell(L('Зелёная волна (Светофоры)', 'Traffic Light Wave'), `
      <canvas id="mg-ride-canvas" class="mg-ride-canvas" width="380" height="190"></canvas>
      <div class="mg-hint">${L('Удерживайте ГАЗ на зелёный и притормаживайте перед красным светом', 'Hold GAS on green and stop before red lights')}</div>
      <button class="mg-hold-btn" id="mg-gas-btn">${svgIcon('taxi', 16)} <span>${L('УДЕРЖИВАТЬ ГАЗ (ПРОБЕЛ)', 'HOLD GAS (SPACE)')}</span></button>
    `);
    bindHoldButton('#mg-gas-btn', 'gasHeld');
  } else if (mode === 'parking') {
    session = {
      kind: 'ride', rideMode: 'parking', tripId: mg.tripId, carId: car.id, carName, route,
      elapsed: 0, duration: 12.0, mistakes: 0, finished: false,
      stopIndex: 0, carX: 28, speed: 0, targetX: 265, gasHeld: false, brakeHeld: false, msg: ''
    };
    renderRideShell(L('Точная подача к подъезду', 'Precision Curb Stop'), `
      <canvas id="mg-ride-canvas" class="mg-ride-canvas" width="380" height="190"></canvas>
      <div class="mg-hint" id="mg-park-hint">${L('Остановка 1/2 (Посадка): разгонитесь и остановитесь в жёлтой зоне!', 'Stop 1/2 (Pickup): roll forward & brake inside the yellow zone!')}</div>
      <div class="btn-row" style="margin:0 16px;">
        <button class="mg-hold-btn" style="flex:1;margin:0;" id="mg-gas-btn"><span>${L('ГАЗ', 'GAS')}</span></button>
        <button class="btn danger" style="min-height:46px;flex:1;" id="mg-brake-btn"><span>${L('ТОРМОЗ', 'BRAKE')}</span></button>
      </div>
    `);
    bindHoldButton('#mg-gas-btn', 'gasHeld');
    bindHoldButton('#mg-brake-btn', 'brakeHeld');
  } else {
    // navigator
    session = {
      kind: 'ride', rideMode: 'navigator', tripId: mg.tripId, carId: car.id, carName, route,
      elapsed: 0, duration: 10.0, mistakes: 0, finished: false,
      forkIdx: 0, totalForks: 4, forkElapsed: 0, forkLimit: 2.5,
      clearLane: Math.floor(Math.random() * 3)
    };
    renderNavigatorForkBody();
  }
}

function bindHoldButton(selector, prop) {
  const btn = rootEl?.querySelector(selector);
  if (!btn) return;
  const down = (e) => {
    e.preventDefault();
    if (!session || session.finished) return;
    session[prop] = true;
    if (prop === 'brakeHeld') session.gasHeld = false;
    btn.classList.add('active');
  };
  const up = (e) => {
    e.preventDefault();
    if (session) session[prop] = false;
    btn.classList.remove('active');
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointerleave', up);
  btn.addEventListener('pointercancel', up);
}

function renderRideShell(title, innerBodyHtml) {
  if (!rootEl || !session) return;
  rootEl.style.display = 'flex';
  rootEl.innerHTML = `
    <div class="mg-card">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${L('ВЫПОЛНЕНИЕ ЗАКАЗА ВРУЧНУЮ • ВЫПЛАТА ×1.5', 'MANUAL RIDE • ×1.5 PAYOUT')}</div>
          <h3>${svgIcon('taxi', 18)} <span>${title}</span></h3>
          <div class="card-sub">${session.route}</div>
        </div>
        <button class="icon-ctrl-btn" data-mg-action="close" aria-label="${L('Отменить', 'Cancel')}">${svgIcon('close', 16)}</button>
      </div>
      ${rideStatsBarHtml(session.duration - session.elapsed, session.mistakes)}
      ${innerBodyHtml}
    </div>
  `;
}

function renderTrunkQteBody() {
  if (!session) return;
  const labels = [
    L('1. Откройте багажник такси', '1. Open the taxi trunk'),
    L('2. Уложите все 3 чемодана пассажира', '2. Load all 3 luggage bags'),
    L('3. Закройте багажник до щелчка', '3. Close the trunk latch'),
    L('4. Откройте дверь и посадите пассажира', '4. Open door & seat the passenger')
  ];
  const s = session.step;
  renderRideShell(L('Багаж и посадка клиента', 'Luggage & Boarding'), `
    <div class="mg-qte-grid">
      <div class="mg-node-label">${labels[s] || ''}</div>
      <button class="btn ${s === 0 ? 'amber' : 'ghost'} full" data-ride-act="trunk-open">
        ${s > 0 ? L('Багажник открыт', 'Trunk Open') : L('ОТКРЫТЬ БАГАЖНИК', 'OPEN TRUNK')}
      </button>
      <div class="mg-luggage-row">
        ${[0, 1, 2].map((i) => {
          const done = session.bagsLoaded[i];
          return `<button class="btn ${done ? 'emerald' : s === 1 ? 'amber' : 'ghost'}" ${done ? 'disabled' : ''} data-ride-act="bag" data-val="${i}">${done ? 'OK' : `${L('Багаж', 'Bag')} #${i + 1}`}</button>`;
        }).join('')}
      </div>
      <button class="btn ${s === 2 ? 'amber' : 'ghost'} full" data-ride-act="trunk-close">
        ${s > 2 ? L('Багажник закрыт', 'Trunk Closed') : L('ЗАКРЫТЬ БАГАЖНИК', 'CLOSE TRUNK')}
      </button>
      <button class="btn ${s === 3 ? 'amber' : 'ghost'} full" data-ride-act="door-board">
        ${L('ОТКРЫТЬ ДВЕРЬ И ПОЕХАТЬ!', 'OPEN DOOR & GO!')}
      </button>
    </div>
  `);
}

function triggerCurrentTrunkStep() {
  if (!session || session.rideMode !== 'trunk') return;
  if (session.step === 0) handleRideAction('trunk-open');
  else if (session.step === 1) {
    const nextBag = session.bagsLoaded.findIndex((b) => !b);
    if (nextBag >= 0) handleRideAction('bag', String(nextBag));
  } else if (session.step === 2) handleRideAction('trunk-close');
  else handleRideAction('door-board');
}

function renderNavigatorForkBody() {
  if (!session) return;
  const laneNames = [L('Налево', 'Left'), L('Прямо', 'Straight'), L('Направо', 'Right')];
  const arrows = ['←', '↑', '→'];
  const lanesHtml = [0, 1, 2]
    .map((idx) => {
      const isClear = idx === session.clearLane;
      return `
        <div class="mg-lane-card ${isClear ? 'clear' : 'jam'}">
          <div>${arrows[idx]} ${laneNames[idx]}</div>
          <small>${isClear ? L('Свободно', 'Clear') : L('Пробка', 'Jam')}</small>
        </div>
      `;
    })
    .join('');

  renderRideShell(L('Развилки навигатора', 'GPS Route Forks'), `
    <div class="mg-qte-grid">
      <div class="mg-node-label">${L('Развилка', 'Fork')} ${session.forkIdx + 1} / ${session.totalForks}</div>
      <div class="mg-fork-lanes">${lanesHtml}</div>
      <div class="mg-fork-lanes">
        ${[0, 1, 2].map((idx) => `<button class="btn ${idx === session.clearLane ? 'emerald' : 'amber'}" data-ride-act="fork" data-val="${idx}">${arrows[idx]} ${laneNames[idx]}</button>`).join('')}
      </div>
      <div class="mg-hint">${L('Выберите зелёный объезд (← / ↑ / →) быстрее чем за 2.5 с!', 'Pick the green lane (← / ↑ / →) before 2.5s!')}</div>
    </div>
  `);
}

function handleRideAction(act, val) {
  if (!session || session.kind !== 'ride' || session.finished) return;

  if (session.rideMode === 'trunk') {
    if (act === 'trunk-open') {
      if (session.step === 0) { session.step = 1; playSfx('click'); renderTrunkQteBody(); }
      else { session.mistakes += 1; playSfx('warning'); updateRideStatsDom(); }
    } else if (act === 'bag') {
      const idx = Number(val);
      if (session.step === 1 && !session.bagsLoaded[idx]) {
        session.bagsLoaded[idx] = true;
        playSfx('click');
        if (session.bagsLoaded.every(Boolean)) session.step = 2;
        renderTrunkQteBody();
      } else {
        session.mistakes += 1;
        playSfx('warning');
        updateRideStatsDom();
      }
    } else if (act === 'trunk-close') {
      if (session.step === 2) { session.step = 3; playSfx('wrench'); renderTrunkQteBody(); }
      else { session.mistakes += 1; playSfx('warning'); updateRideStatsDom(); }
    } else if (act === 'door-board') {
      if (session.step === 3) {
        playSfx('service_done');
        finishRideSession();
      } else {
        session.mistakes += 1;
        playSfx('warning');
        updateRideStatsDom();
      }
    }
    return;
  }

  if (session.rideMode === 'navigator' && act === 'fork') {
    const picked = Number(val);
    if (picked !== session.clearLane) {
      session.mistakes += 1;
      playSfx('warning');
    } else {
      playSfx('click');
    }
    session.forkIdx += 1;
    session.forkElapsed = 0;
    if (session.forkIdx >= session.totalForks) {
      finishRideSession();
    } else {
      session.clearLane = Math.floor(Math.random() * 3);
      renderNavigatorForkBody();
    }
  }
}

function tickRideMiniGame(realDtSec) {
  if (!session || session.kind !== 'ride' || session.finished) return;
  session.elapsed += realDtSec;
  updateRideStatsDom();

  if (session.rideMode === 'slalom') {
    const cvs = rootEl?.querySelector('#mg-ride-canvas');
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    const W = cvs.width;
    const H = cvs.height;

    session.carX += (session.targetX - session.carX) * Math.min(1, realDtSec * 12);
    if (session.hitInvuln > 0) session.hitInvuln -= realDtSec;

    session.spawnAcc += realDtSec;
    if (session.spawnAcc >= 0.72) {
      session.spawnAcc = 0;
      const laneCenters = [76, 152, 228, 304];
      const lx = laneCenters[Math.floor(Math.random() * laneCenters.length)] + (Math.random() - 0.5) * 18;
      session.obstacles.push({ x: lx, y: -22, r: 14, kind: Math.random() < 0.55 ? 'cone' : 'hole' });
    }

    for (let i = session.obstacles.length - 1; i >= 0; i -= 1) {
      const ob = session.obstacles[i];
      ob.y += 195 * realDtSec;
      if (session.hitInvuln <= 0 && Math.hypot(ob.x - session.carX, ob.y - 166) < ob.r + 14) {
        session.mistakes += 1;
        session.hitInvuln = 0.75;
        playSfx('warning');
        session.obstacles.splice(i, 1);
        continue;
      }
      if (ob.y > H + 26) session.obstacles.splice(i, 1);
    }

    ctx.fillStyle = '#181c24';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffb800';
    ctx.fillRect(22, 0, 5, H);
    ctx.fillRect(W - 27, 0, 5, H);
    const dashOffset = (session.elapsed * 220) % 36;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let lx = 114; lx < W - 40; lx += 76) {
      for (let dy = -36 + dashOffset; dy < H; dy += 36) ctx.fillRect(lx, dy, 3, 18);
    }

    for (const ob of session.obstacles) {
      ctx.fillStyle = ob.kind === 'cone' ? '#f97316' : '#0b0d11';
      ctx.beginPath();
      ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2);
      ctx.fill();
      if (ob.kind === 'cone') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ob.x - 5, ob.y - 2, 10, 4);
      }
    }

    const flash = session.hitInvuln > 0 && Math.floor(session.hitInvuln * 16) % 2 === 0;
    ctx.fillStyle = flash ? '#ef4444' : '#ffb800';
    ctx.beginPath();
    ctx.roundRect(session.carX - 15, 146, 30, 42, 7);
    ctx.fill();
    ctx.fillStyle = '#121316';
    ctx.fillRect(session.carX - 10, 155, 20, 12);

    if (session.elapsed >= session.duration) finishRideSession();
    return;
  }

  if (session.rideMode === 'trunk') {
    if (session.elapsed >= session.duration) {
      session.mistakes += 1;
      finishRideSession();
    }
    return;
  }

  if (session.rideMode === 'navigator') {
    session.forkElapsed += realDtSec;
    if (session.forkElapsed >= session.forkLimit) {
      session.mistakes += 1;
      playSfx('warning');
      session.forkIdx += 1;
      session.forkElapsed = 0;
      if (session.forkIdx >= session.totalForks) {
        finishRideSession();
      } else {
        session.clearLane = Math.floor(Math.random() * 3);
        renderNavigatorForkBody();
      }
    }
    return;
  }

  if (session.rideMode === 'traffic') {
    const cvs = rootEl?.querySelector('#mg-ride-canvas');
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    const W = cvs.width;
    const H = cvs.height;

    const targetSpeed = session.gasHeld ? 128 : 0;
    session.speed += (targetSpeed - session.speed) * Math.min(1, realDtSec * 8);
    session.pos += session.speed * realDtSec;
    if (session.flashRed > 0) session.flashRed -= realDtSec;

    const getLightState = (lt) => {
      const cyc = (session.elapsed + lt.phase) % 4.0;
      if (cyc < 2.1) return 'green';
      if (cyc < 2.6) return 'yellow';
      return 'red';
    };

    for (const lt of session.lights) {
      if (!lt.crossed && session.pos >= lt.x) {
        lt.crossed = true;
        if (getLightState(lt) === 'red') {
          session.mistakes += 1;
          session.flashRed = 0.65;
          playSfx('warning');
        } else {
          playSfx('click');
        }
      }
    }

    const camX = Math.max(0, session.pos - 85);
    ctx.fillStyle = session.flashRed > 0 ? '#3f151a' : '#181c24';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#282d38';
    ctx.fillRect(0, 108, W, 54);

    for (const lt of session.lights) {
      const sx = lt.x - camX;
      if (sx < -40 || sx > W + 40) continue;
      const st = getLightState(lt);
      ctx.fillStyle = '#ffffff';
      for (let z = 112; z <= 154; z += 12) ctx.fillRect(sx - 4, z, 18, 6);
      ctx.fillStyle = '#111318';
      ctx.fillRect(sx + 2, 34, 22, 62);
      ctx.fillStyle = st === 'red' ? '#ef4444' : '#3a1d20';
      ctx.beginPath(); ctx.arc(sx + 13, 47, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = st === 'yellow' ? '#ffb800' : '#3a3017';
      ctx.beginPath(); ctx.arc(sx + 13, 65, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = st === 'green' ? '#10b981' : '#123326';
      ctx.beginPath(); ctx.arc(sx + 13, 83, 6, 0, Math.PI * 2); ctx.fill();
    }

    const carDrawX = session.pos - camX;
    ctx.fillStyle = '#ffb800';
    ctx.beginPath();
    ctx.roundRect(carDrawX - 24, 122, 48, 22, 5);
    ctx.fill();
    ctx.fillStyle = '#121316';
    ctx.fillRect(carDrawX - 10, 114, 22, 10);

    if (session.pos >= 865 || session.elapsed >= session.duration) {
      finishRideSession();
    }
    return;
  }

  if (session.rideMode === 'parking') {
    const cvs = rootEl?.querySelector('#mg-ride-canvas');
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    const W = cvs.width;
    const H = cvs.height;

    if (session.gasHeld) {
      session.speed = Math.min(135, session.speed + 165 * realDtSec);
    } else if (session.brakeHeld) {
      session.speed = Math.max(0, session.speed - 280 * realDtSec);
    } else {
      session.speed = Math.max(0, session.speed - 75 * realDtSec);
    }
    session.carX += session.speed * realDtSec;

    const advanceStop = (isError) => {
      if (isError) {
        session.mistakes += 1;
        playSfx('warning');
      } else {
        playSfx('service_done');
      }
      session.stopIndex += 1;
      if (session.stopIndex >= 2) {
        finishRideSession();
        return true;
      }
      session.carX = 28;
      session.speed = 0;
      session.gasHeld = false;
      session.brakeHeld = false;
      session.targetX = 235 + Math.random() * 65;
      const hint = rootEl?.querySelector('#mg-park-hint');
      if (hint) hint.textContent = L('Остановка 2/2 (Высадка): затормозите в жёлтой зоне!', 'Stop 2/2 (Drop-off): brake inside the yellow zone!');
      return false;
    };

    if (session.carX > session.targetX + 56) {
      if (advanceStop(true)) return;
    } else if (session.brakeHeld && session.speed <= 2 && session.carX > 55) {
      const ok = Math.abs(session.carX - session.targetX) <= 36;
      if (advanceStop(!ok)) return;
    }

    ctx.fillStyle = '#181c24';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#282d38';
    ctx.fillRect(0, 104, W, 62);
    ctx.fillStyle = 'rgba(255, 184, 0, 0.28)';
    ctx.fillRect(session.targetX - 36, 106, 72, 58);
    ctx.strokeStyle = '#ffb800';
    ctx.lineWidth = 2;
    ctx.strokeRect(session.targetX - 36, 106, 72, 58);

    // Фигурка пассажира у бордюра
    ctx.fillStyle = '#10b981';
    ctx.fillRect(session.targetX - 6, 78, 12, 20);
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath(); ctx.arc(session.targetX, 71, 6, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#ffb800';
    ctx.beginPath();
    ctx.roundRect(session.carX - 24, 124, 48, 22, 5);
    ctx.fill();
    ctx.fillStyle = '#121316';
    ctx.fillRect(session.carX - 10, 116, 22, 10);

    if (session.elapsed >= session.duration) finishRideSession();
  }
}

export function tickMiniGames(realDtSec) {
  if (!session || session.finished) return;

  if (session.kind === 'ride') {
    tickRideMiniGame(realDtSec);
  } else if (session.kind === 'refuel') {
    if (session.holding) {
      const nozzleBoost = hasResearch('fast_nozzles') ? 1.2 : 1.0;
      const flowSpeed = Math.max(10, session.target * 0.52 * nozzleBoost);
      session.pumped = Math.min(session.maxLimit, session.pumped + flowSpeed * realDtSec);
      session.tickSoundAcc += realDtSec;
      if (session.tickSoundAcc >= 0.08) {
        session.tickSoundAcc = 0;
        playSfx('nozzle_tick');
      }

      const unitLabel = session.isEv ? L('кВт·ч', 'kWh') : L('л', 'L');
      const valEl = rootEl?.querySelector('#mg-pumped-val');
      if (valEl) valEl.textContent = `${session.pumped.toFixed(1)} ${unitLabel}`;

      const fillEl = rootEl?.querySelector('#mg-fuel-fill');
      if (fillEl) {
        fillEl.style.width = `${Math.min(100, (session.pumped / session.maxLimit) * 100)}%`;
        fillEl.classList.toggle('in-green', session.pumped >= session.minGreen && session.pumped <= session.maxGreen);
        fillEl.classList.toggle('over', session.pumped > session.maxGreen);
      }

      if (session.pumped >= session.maxLimit) {
        playSfx('warning');
        finishRefuelSession();
      }
    }
  } else if (session.kind === 'wash') {
    tickWashMiniGame(realDtSec);
  } else if (session.kind === 'repair') {
    session.needlePos += session.needleDir * session.needleSpeed * realDtSec;
    if (session.needlePos >= 0.96) {
      session.needlePos = 0.96;
      session.needleDir = -1;
    } else if (session.needlePos <= 0.04) {
      session.needlePos = 0.04;
      session.needleDir = 1;
    }
    const needleEl = rootEl?.querySelector('#mg-torque-needle');
    if (needleEl) needleEl.style.left = `${session.needlePos * 100}%`;
  } else if (session.kind === 'building_event' && session.evMode === 'blower_pump') {
    session.needle += session.needleDir * 1.15 * realDtSec;
    if (session.needle >= 0.96) {
      session.needle = 0.96;
      session.needleDir = -1;
    } else if (session.needle <= 0.04) {
      session.needle = 0.04;
      session.needleDir = 1;
    }
    const el = rootEl?.querySelector('#bldg-pump-needle');
    if (el) el.style.left = `${session.needle * 100}%`;
  }
}

// --- 5 ТЕМАТИЧЕСКИХ МИНИ-ИГР ОБСЛУЖИВАНИЯ ЗДАНИЙ ---

function finishBuildingEventSession() {
  if (!session || session.kind !== 'building_event' || session.finished) return;
  session.finished = true;
  completeBuildingInteraction(session.zoneId, { wasEvent: Boolean(session.wasEvent) });
}

function renderBuildingEventShell(subtitle, innerHtml) {
  if (!rootEl || !session) return;
  rootEl.style.display = 'flex';
  rootEl.innerHTML = `
    <div class="mg-card">
      <div class="checker-strip"></div>
      <div class="mg-header">
        <div>
          <div class="mg-kicker">${L('ИНТЕРАКТИВ ЗДАНИЯ • НАГРАДА +$', 'BUILDING OPERATION • BONUS +$')}</div>
          <h3>${svgIcon('bolt', 18)} <span>${session.zoneTitle} — ${subtitle}</span></h3>
        </div>
        <button class="icon-ctrl-btn" data-mg-action="close" aria-label="${L('Закрыть', 'Close')}">${svgIcon('close', 16)}</button>
      </div>
      ${innerHtml}
    </div>
  `;
}

function startBuildingEventMiniGame(mg) {
  const zoneId = mg.zoneId || 'driver_cafe';
  const zoneTitle = mg.zoneTitle || zoneId;
  const evMode = mg.mode || 'doc_stamp';
  const base = {
    kind: 'building_event',
    evMode,
    zoneId,
    zoneTitle,
    eventTitle: L(mg.titleRu || 'Обслуживание', mg.titleEn || 'Operation'),
    wasEvent: Boolean(mg.wasEvent),
    finished: false
  };

  if (evMode === 'blower_pump') {
    session = { ...base, hits: 0, total: 4, needle: 0.15, needleDir: 1, flash: '' };
    renderBlowerPumpBoard();
  } else if (evMode === 'voltage_grid') {
    const weights = [15, 25, 30, 40];
    const combos = [[0, 2], [1, 2], [1, 3], [0, 1, 2], [2, 3]];
    const pick = combos[Math.floor(Math.random() * combos.length)];
    const targetKw = pick.reduce((s, idx) => s + weights[idx], 0);
    session = { ...base, weights, states: [false, false, false, false], targetKw };
    renderVoltageGridBoard();
  } else if (evMode === 'barista_order') {
    const items = [
      { id: 0, emoji: '☕', ru: 'Кофе', en: 'Coffee' },
      { id: 1, emoji: '🥐', ru: 'Круассан', en: 'Pastry' },
      { id: 2, emoji: '🧃', ru: 'Фреш', en: 'Juice' },
      { id: 3, emoji: '🥪', ru: 'Сэндвич', en: 'Sandwich' },
      { id: 4, emoji: '🍰', ru: 'Десерт', en: 'Cake' },
      { id: 5, emoji: '🧊', ru: 'Айс-чай', en: 'Iced Tea' }
    ];
    const orderIdx = [];
    for (let i = 0; i < 3; i += 1) orderIdx.push(Math.floor(Math.random() * items.length));
    session = { ...base, items, orderIdx, step: 0 };
    renderBaristaOrderBoard();
  } else if (evMode === 'cargo_sort') {
    const indices = [0, 1, 2, 3, 4, 5];
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const urgentSet = new Set(indices.slice(0, 4));
    session = {
      ...base,
      tiles: [0, 1, 2, 3, 4, 5].map((id) => ({ id, urgent: urgentSet.has(id), cleared: false }))
    };
    renderCargoSortBoard();
  } else {
    session = { ...base, checks: [false, false], stamped: false };
    renderDocStampBoard();
  }
}

function renderBlowerPumpBoard() {
  if (!session || session.evMode !== 'blower_pump') return;
  renderBuildingEventShell(session.eventTitle, `
    <div class="bldg-mg-wrap">
      <div class="mg-ride-stats">
        <span>${L('Успешные качки:', 'Pressure boosts:')} <b>${session.hits}/${session.total}</b></span>
        <span class="pill ${session.flash === 'bad' ? 'bad' : 'good'}">${L('Зелёная зона 38%–72%', 'Green Zone 38%–72%')}</span>
      </div>
      <div class="bldg-mg-track">
        <div class="bldg-mg-green" style="left:38%;width:34%;"></div>
        <div class="bldg-mg-needle" id="bldg-pump-needle" style="left:${session.needle * 100}%"></div>
      </div>
      <button class="btn amber full" data-ev-act="pump">🎈 ${L('ПОДКАЧАТЬ ДАВЛЕНИЕ', 'PUMP AIR')}</button>
    </div>
  `);
}

function renderVoltageGridBoard() {
  if (!session || session.evMode !== 'voltage_grid') return;
  const curKw = session.weights.reduce((sum, w, idx) => sum + (session.states[idx] ? w : 0), 0);
  const btns = session.weights.map((w, idx) => `
    <button class="bldg-mg-tile ${session.states[idx] ? 'active' : ''}" data-ev-act="toggle-brk" data-val="${idx}">
      <span>⚡ ${L('Рубильник', 'Breaker')} #${idx + 1}</span>
      <b>+${w} кВт · ${session.states[idx] ? L('ВКЛ', 'ON') : L('ВЫКЛ', 'OFF')}</b>
    </button>
  `).join('');
  renderBuildingEventShell(session.eventTitle, `
    <div class="bldg-mg-wrap">
      <div class="mg-ride-stats">
        <span>${L('Текущая нагрузка:', 'Current load:')} <b>${curKw} кВт</b></span>
        <span class="pill ${curKw === session.targetKw ? 'good' : 'warn'}">${L('Цель:', 'Target:')} ${session.targetKw} кВт</span>
      </div>
      <div class="bldg-mg-grid-2">${btns}</div>
      <div class="mg-hint">${L('Включите нужную комбинацию рубильников, чтобы набрать ровно целевую мощность.', 'Toggle breakers so total load matches target kW.')}</div>
    </div>
  `);
}

function renderBaristaOrderBoard() {
  if (!session || session.evMode !== 'barista_order') return;
  const seqHtml = session.orderIdx.map((itemIdx, pos) => {
    const it = session.items[itemIdx];
    const done = pos < session.step;
    const cur = pos === session.step;
    return `<span class="pill ${done ? 'good' : cur ? 'amber' : ''}">${it.emoji} ${L(it.ru, it.en)}${done ? ' ✓' : ''}</span>`;
  }).join(' → ');
  const btns = session.items.map((it) => `
    <button class="bldg-mg-tile" data-ev-act="pick-item" data-val="${it.id}">
      <span style="font-size:20px;">${it.emoji}</span>
      <b>${L(it.ru, it.en)}</b>
    </button>
  `).join('');
  renderBuildingEventShell(session.eventTitle, `
    <div class="bldg-mg-wrap">
      <div class="bldg-mg-order-strip">${seqHtml}</div>
      <div class="bldg-mg-grid-3">${btns}</div>
      <div class="mg-hint">${L('Нажмите позиции заказа строго по порядку слева направо.', 'Tap the requested order items in exact sequence.')}</div>
    </div>
  `);
}

function renderCargoSortBoard() {
  if (!session || session.evMode !== 'cargo_sort') return;
  const clearedCount = session.tiles.filter((t) => t.urgent && t.cleared).length;
  const tilesHtml = session.tiles.map((t) => {
    const cls = t.cleared ? 'done' : t.urgent ? 'urgent' : '';
    const icon = t.cleared ? '✅' : t.urgent ? '⚠️' : '📦';
    const label = t.cleared ? L('Отобрано', 'Sorted') : t.urgent ? L('СРОЧНО', 'PRIORITY') : L('Обычный', 'Standard');
    return `
      <button class="bldg-mg-tile ${cls}" data-ev-act="pick-cargo" data-val="${t.id}" ${t.cleared ? 'disabled' : ''}>
        <span style="font-size:20px;">${icon}</span>
        <b>${label} #${t.id + 1}</b>
      </button>
    `;
  }).join('');
  renderBuildingEventShell(session.eventTitle, `
    <div class="bldg-mg-wrap">
      <div class="mg-ride-stats">
        <span>${L('Отмечено позиций:', 'Priority cleared:')} <b>${clearedCount}/4</b></span>
        <span class="pill ${clearedCount === 4 ? 'good' : 'warn'}">${L('Выберите все ⚠️', 'Tap all ⚠️ tiles')}</span>
      </div>
      <div class="bldg-mg-grid-3">${tilesHtml}</div>
    </div>
  `);
}

function renderDocStampBoard() {
  if (!session || session.evMode !== 'doc_stamp') return;
  const ready = session.checks[0] && session.checks[1];
  renderBuildingEventShell(session.eventTitle, `
    <div class="bldg-mg-wrap">
      <div class="bldg-mg-doc">
        <div class="bldg-mg-doc-title">📄 ${L('ОФИЦИАЛЬНЫЙ ПРОТОКОЛ / ДОПУСК', 'OFFICIAL PERMIT & SIGN-OFF')}</div>
        <div class="card-sub">${escapeHtmlSimple(session.eventTitle)} · ${escapeHtmlSimple(session.zoneTitle)}</div>
        <label class="bldg-mg-check">
          <input type="checkbox" ${session.checks[0] ? 'checked' : ''} data-ev-act="toggle-doc" data-val="0">
          <span>${L('Проверено соответствие регламенту и техсостоянию', 'Verified compliance & safety standards')}</span>
        </label>
        <label class="bldg-mg-check">
          <input type="checkbox" ${session.checks[1] ? 'checked' : ''} data-ev-act="toggle-doc" data-val="1">
          <span>${L('Подтверждаю смену и выпуск в работу под личную подпись', 'Confirm dispatch clearance under director seal')}</span>
        </label>
        ${session.stamped ? `<div class="bldg-mg-stamp-seal">${L('УТВЕРЖДЕНО ✓', 'APPROVED ✓')}</div>` : ''}
      </div>
      <button class="btn ${ready ? 'emerald' : 'ghost'} full" ${ready && !session.stamped ? '' : 'disabled'} data-ev-act="stamp-doc">
        ✒️ ${L('ПОСТАВИТЬ ПЕЧАТЬ И ПОДПИСАТЬ', 'STAMP & APPROVE')}
      </button>
    </div>
  `);
}

function escapeHtmlSimple(str) {
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function handleBuildingEventClick(act, val) {
  if (!session || session.kind !== 'building_event' || session.finished) return;
  if (act === 'pump' && session.evMode === 'blower_pump') {
    if (session.needle >= 0.38 && session.needle <= 0.72) {
      session.hits += 1;
      session.flash = 'ok';
      playSfx('wrench');
      if (session.hits >= session.total) {
        finishBuildingEventSession();
      } else {
        renderBlowerPumpBoard();
      }
    } else {
      session.flash = 'bad';
      playSfx('warning');
      renderBlowerPumpBoard();
    }
  } else if (act === 'toggle-brk' && session.evMode === 'voltage_grid') {
    const idx = Number(val);
    session.states[idx] = !session.states[idx];
    playSfx('click');
    const curKw = session.weights.reduce((sum, w, i) => sum + (session.states[i] ? w : 0), 0);
    renderVoltageGridBoard();
    if (curKw === session.targetKw) {
      finishBuildingEventSession();
    }
  } else if (act === 'pick-item' && session.evMode === 'barista_order') {
    const picked = Number(val);
    if (picked === session.orderIdx[session.step]) {
      session.step += 1;
      playSfx('click');
      renderBaristaOrderBoard();
      if (session.step >= session.orderIdx.length) {
        finishBuildingEventSession();
      }
    } else {
      playSfx('warning');
    }
  } else if (act === 'pick-cargo' && session.evMode === 'cargo_sort') {
    const id = Number(val);
    const tile = session.tiles[id];
    if (tile && tile.urgent && !tile.cleared) {
      tile.cleared = true;
      playSfx('wrench');
      renderCargoSortBoard();
      if (session.tiles.every((t) => !t.urgent || t.cleared)) {
        finishBuildingEventSession();
      }
    } else {
      playSfx('warning');
    }
  } else if (act === 'toggle-doc' && session.evMode === 'doc_stamp') {
    const idx = Number(val);
    session.checks[idx] = !session.checks[idx];
    playSfx('click');
    renderDocStampBoard();
  } else if (act === 'stamp-doc' && session.evMode === 'doc_stamp') {
    if (session.checks[0] && session.checks[1] && !session.stamped) {
      session.stamped = true;
      playSfx('service_done');
      renderDocStampBoard();
      setTimeout(() => {
        finishBuildingEventSession();
      }, 220);
    }
  }
}

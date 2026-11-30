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
import { L } from './i18n.js';
import { svgIcon } from './icons.js';
import { completeCarBayService } from './cars.js';
import { playSfx } from './audio.js';

let rootEl = null;
let session = null;

function closeMiniGameModal() {
  session = null;
  setActiveMiniGame(null);
  if (rootEl) {
    rootEl.style.display = 'none';
    rootEl.innerHTML = '';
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
    for (let i = 0; i < 12; i += 1) {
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
  } else {
    session = {
      kind: 'repair',
      carId: car.id,
      carName: getCarDisplayName(car),
      boltsDone: 0,
      totalBolts: 3,
      misses: 0,
      needlePos: 0.15,
      needleDir: 1,
      needleSpeed: 1.35,
      zoneStart: 0.38,
      zoneEnd: 0.64,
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

  if (session.pumped < session.minGreen) {
    const hintEl = rootEl?.querySelector('#mg-refuel-hint');
    if (hintEl) {
      hintEl.textContent = L(
        `Долейте до зелёного допуска (${session.minGreen.toFixed(1)}+)`,
        `Keep holding until the green mark (${session.minGreen.toFixed(1)}+)`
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
    for (const sp of session.spots) {
      if (sp.dirt <= 0) continue;
      if (Math.hypot(session.pointerX - sp.nx * W, session.pointerY - sp.ny * H) < sp.r + 28) {
        sp.dirt = Math.max(0, sp.dirt - dtSec * 3.6);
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

  if (cleanRatio >= 0.94 && !session.finished) {
    session.finished = true;
    completeCarBayService(session.carId, {
      manual: true,
      qualityGrade: session.elapsedSec <= 5.5 ? 'perfect' : 'good'
    });
  }
}

function renderRepairMiniGameShell() {
  if (!rootEl || !session) return;
  const nodeNames = [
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
          <div class="mg-kicker">${L('РУЧНОЙ ПОСТ • ДО НАЙМА МЕХАНИКА', 'MANUAL BAY • UNTIL MECHANIC HIRED')}</div>
          <h3>${svgIcon('wrench', 18)} <span>${L('Техцентр таксопарка', 'Fleet Tech Bay')} — ${session.carName}</span></h3>
        </div>
        <button class="icon-ctrl-btn" data-mg-action="close" aria-label="${L('Закрыть', 'Close')}">${svgIcon('close', 16)}</button>
      </div>

      <div class="mg-bolts-row">
        ${[0, 1, 2].map((idx) => `<div class="mg-bolt-chip ${idx === 0 ? 'current' : ''}">${svgIcon('wrench', 13)} <span>#${idx + 1}</span></div>`).join('')}
      </div>

      <div class="mg-node-label" id="mg-node-label">${nodeNames[0]}</div>

      <div class="mg-torque-bar">
        <div class="mg-torque-green" id="mg-torque-green" style="left:${session.zoneStart * 100}%; width:${(session.zoneEnd - session.zoneStart) * 100}%"></div>
        <div class="mg-torque-needle" id="mg-torque-needle" style="left:15%"></div>
      </div>

      <div class="mg-hint">${L('Нажмите «ЗАТЯНУТЬ» (или ПРОБЕЛ), когда стрелка динамометра в зелёном секторе', 'Press TIGHTEN (or SPACE) while the torque needle is inside the green sector')}</div>

      <button class="mg-hold-btn" id="mg-wrench-btn">${svgIcon('wrench', 18)} <span>${L('ЗАТЯНУТЬ МОМЕНТ', 'TIGHTEN TORQUE')}</span></button>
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

    const nodeNames = [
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
    }
  });

  window.addEventListener('keydown', (e) => {
    if (!session || session.finished) return;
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
    if (e.code === 'Space' && session.kind === 'refuel') {
      e.preventDefault();
      releaseRefuelNozzle();
    }
  });

  subscribe('minigame_changed', startSessionFromState);
}

export function tickMiniGames(realDtSec) {
  if (!session || session.finished) return;

  if (session.kind === 'refuel') {
    if (session.holding) {
      const flowSpeed = Math.max(10, session.target * 0.52);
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
  }
}

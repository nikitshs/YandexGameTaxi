// js/render.js
// Изометрический low-poly 3D-подобный рендер территории таксопарка на чистом Canvas 2D

import { CONFIG } from './config.js';
import {
  getState,
  clamp,
  setSelectedSlotIndex,
  emitEvent
} from './state.js';
import { getSkyLightingState } from './time.js';

const ISO_COS = 0.88;
const ISO_SIN = 0.45;

// Координаты 8 фиксированных слотов застройки на изометрической площадке (wx, wy, w, d)
const SLOT_LAYOUT = [
  { index: 0, wx: -13.5, wy: -12.5, w: 5.8, d: 4.8, row: 'back' },
  { index: 1, wx: -6.5,  wy: -12.5, w: 5.8, d: 4.8, row: 'back' },
  { index: 2, wx: 0.5,   wy: -12.5, w: 5.8, d: 4.8, row: 'back' },
  { index: 3, wx: 7.5,   wy: -12.5, w: 5.8, d: 4.8, row: 'back' },
  { index: 4, wx: -13.5, wy: -5.2,  w: 5.8, d: 5.0, row: 'mid' },
  { index: 5, wx: -6.2,  wy: -5.2,  w: 6.2, d: 5.0, row: 'mid' },
  { index: 6, wx: 1.2,   wy: -5.2,  w: 5.8, d: 5.0, row: 'mid' },
  { index: 7, wx: 8.2,   wy: -5.2,  w: 5.4, d: 5.0, row: 'mid' }
];

// Декоративные low-poly деревья по периметру базы
const PERIMETER_TREES = [
  { wx: -16.8, wy: -13.5, scale: 1.05 },
  { wx: -16.5, wy: -7.0,  scale: 0.9 },
  { wx: -16.5, wy: 0.5,   scale: 1.1 },
  { wx: -10.0, wy: -15.6, scale: 0.95 },
  { wx: -2.0,  wy: -15.8, scale: 1.15 },
  { wx: 5.5,   wy: -15.6, scale: 0.92 },
  { wx: 13.5,  wy: -15.2, scale: 1.08 },
  { wx: 15.6,  wy: -9.5,  scale: 1.0 },
  { wx: 15.8,  wy: -2.0,  scale: 1.12 },
  { wx: 15.8,  wy: 4.2,   scale: 0.95 }
];

// Уличные Г-образные фонари (как на референсе)
const STREET_LAMPS = [
  { wx: -11.5, wy: 6.4, dirX: 0, dirY: 1 },
  { wx: -2.5,  wy: 6.4, dirX: 0, dirY: 1 },
  { wx: 6.5,   wy: 6.4, dirX: 0, dirY: 1 },
  { wx: -9.2,  wy: -0.2, dirX: 0, dirY: 1 },
  { wx: 4.5,   wy: -0.2, dirX: 0, dirY: 1 }
];

let canvas = null;
let ctx = null;
let dpr = 1;
let viewW = 800;
let viewH = 500;

const camera = {
  panX: 0,
  panY: 18,
  zoom: 1.0,
  baseScale: 20,
  isDragging: false,
  dragMoved: false,
  startClientX: 0,
  startClientY: 0,
  startPanX: 0,
  startPanY: 0,
  hoveredSlot: -1
};

// Фоновый городской трафик на внешнем проспекте и погодные частицы (всего < 45 объектов)
const ambientVehicles = [
  { kind: 'truck', wx: -22, wy: 9.2, speed: 3.1, dir: 1, cabColor: '#1b5e20', boxColor: '#b0bec5', roofColor: '#8d5518' },
  { kind: 'sedan', wx: 20,  wy: 11.4, speed: 4.6, dir: -1, bodyColor: '#1e40af' }
];

const weatherParticles = [];
let animClockSec = 0;

function shadeHex(hex, factor) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = clamp(Math.round(((num >> 16) & 255) * factor), 0, 255);
  const g = clamp(Math.round(((num >> 8) & 255) * factor), 0, 255);
  const b = clamp(Math.round((num & 255) * factor), 0, 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function getEffectiveScale() {
  return camera.baseScale * camera.zoom;
}

function isoProject(wx, wy, wz = 0) {
  const s = getEffectiveScale();
  const originX = viewW * 0.5 + camera.panX;
  const originY = viewH * 0.50 + camera.panY;
  return {
    x: originX + (wx - wy) * ISO_COS * s,
    y: originY + (wx + wy) * ISO_SIN * s - wz * s
  };
}

function screenToWorldGround(sx, sy) {
  const s = getEffectiveScale();
  const originX = viewW * 0.5 + camera.panX;
  const originY = viewH * 0.50 + camera.panY;
  const dx = (sx - originX) / (ISO_COS * s);
  const dy = (sy - originY) / (ISO_SIN * s);
  return {
    wx: (dx + dy) * 0.5,
    wy: (dy - dx) * 0.5
  };
}

function fillIsoQuad(p1, p2, p3, p4, fillStyle, strokeStyle = null, lineWidth = 1) {
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.lineTo(p4.x, p4.y);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

// Рисует объёмный изометрический параллелепипед (wx..wx+w, wy..wy+d, z0..z0+h)
function drawIsoBox(wx, wy, z0, w, d, h, baseColor, { topColor = null, leftColor = null, rightColor = null, outline = false } = {}) {
  const z1 = z0 + h;
  const topCol = topColor || shadeHex(baseColor, 1.12);
  const leftCol = leftColor || shadeHex(baseColor, 0.78);
  const rightCol = rightColor || shadeHex(baseColor, 0.62);
  const stroke = outline ? 'rgba(0,0,0,0.22)' : null;

  const t00 = isoProject(wx, wy, z1);
  const t10 = isoProject(wx + w, wy, z1);
  const t11 = isoProject(wx + w, wy + d, z1);
  const t01 = isoProject(wx, wy + d, z1);

  const b10 = isoProject(wx + w, wy, z0);
  const b11 = isoProject(wx + w, wy + d, z0);
  const b01 = isoProject(wx, wy + d, z0);

  // Передняя левая грань (wy + d)
  fillIsoQuad(t01, t11, b11, b01, leftCol, stroke);
  // Передняя правая грань (wx + w)
  fillIsoQuad(t11, t10, b10, b11, rightCol, stroke);
  // Верхняя грань (крыша)
  fillIsoQuad(t00, t10, t11, t01, topCol, stroke);
}

// Рисует плоский прямоугольник на высоте z
function drawGroundRect(wx, wy, w, d, fillStyle, z = 0, strokeStyle = null, lineWidth = 1) {
  const p00 = isoProject(wx, wy, z);
  const p10 = isoProject(wx + w, wy, z);
  const p11 = isoProject(wx + w, wy + d, z);
  const p01 = isoProject(wx, wy + d, z);
  fillIsoQuad(p00, p10, p11, p01, fillStyle, strokeStyle, lineWidth);
}

// Изометрическая стрелка разметки на асфальте (как белые стрелки на скрине)
function drawAsphaltArrow(wx, wy, dir = 'up') {
  ctx.save();
  const color = 'rgba(220, 228, 236, 0.48)';
  if (dir === 'up') {
    // Направление к глубине двора (-wy)
    drawGroundRect(wx - 0.16, wy - 0.4, 0.32, 0.95, color, 0.01);
    const tip = isoProject(wx, wy - 0.95, 0.01);
    const l = isoProject(wx - 0.48, wy - 0.35, 0.01);
    const r = isoProject(wx + 0.48, wy - 0.35, 0.01);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  } else if (dir === 'right') {
    // Направление вдоль +wx
    drawGroundRect(wx - 0.55, wy - 0.15, 0.95, 0.30, color, 0.01);
    const tip = isoProject(wx + 0.95, wy, 0.01);
    const l = isoProject(wx + 0.35, wy - 0.45, 0.01);
    const r = isoProject(wx + 0.35, wy + 0.45, 0.01);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}

// Белая П-образная парковочная разметка (как справа на скрине)
function drawParkingBayLines(wx, wy, w, d) {
  const lineCol = 'rgba(226, 232, 240, 0.42)';
  const a = isoProject(wx, wy + d, 0.01);
  const b = isoProject(wx, wy, 0.01);
  const c = isoProject(wx + w, wy, 0.01);
  const e = isoProject(wx + w, wy + d, 0.01);

  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(e.x, e.y);
  ctx.strokeStyle = lineCol;
  ctx.lineWidth = Math.max(1.2, getEffectiveScale() * 0.08);
  ctx.stroke();
}

// Деревянный забор вокруг незастроенного участка земли (точь-в-точь как на скрине)
// Интерактивные пины «+1..+8» и рамки выбора показываются СТРОГО в режиме «Стройка»
function drawWoodenFencePlot(slot, isHovered, isSelected, buildMode = false) {
  const { wx, wy, w, d, index } = slot;
  const borderCol = buildMode
    ? isSelected
      ? '#ffd54f'
      : isHovered
        ? '#38bdf8'
        : 'rgba(251, 191, 36, 0.45)'
    : 'rgba(0,0,0,0.35)';
  const borderWidth = buildMode && isSelected ? 2.8 : buildMode ? 1.6 : 1.2;

  // Вспаханная земля со следами борозд
  drawGroundRect(wx, wy, w, d, '#4b3621', 0.02, borderCol, borderWidth);
  for (let i = 1; i < 6; i += 1) {
    const fy = wy + (d * i) / 6;
    const p1 = isoProject(wx + 0.25, fy, 0.03);
    const p2 = isoProject(wx + w - 0.25, fy, 0.03);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.strokeStyle = 'rgba(38, 25, 13, 0.55)';
    ctx.lineWidth = Math.max(1, getEffectiveScale() * 0.06);
    ctx.stroke();
  }

  // Столбики и перекладины по периметру
  const postColor = '#5d4037';
  const railColor = '#6d4c41';
  const postH = 0.52;

  const corners = [
    [wx, wy], [wx + w * 0.5, wy], [wx + w - 0.14, wy],
    [wx, wy + d * 0.5], [wx + w - 0.14, wy + d * 0.5],
    [wx, wy + d - 0.14], [wx + w * 0.35, wy + d - 0.14], [wx + w - 0.14, wy + d - 0.14]
  ];

  // Горизонтальные рейки забора
  const drawRail = (x1, y1, x2, y2, z) => {
    const a = isoProject(x1, y1, z);
    const b = isoProject(x2, y2, z);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = railColor;
    ctx.lineWidth = Math.max(1.4, getEffectiveScale() * 0.08);
    ctx.stroke();
  };

  for (const rz of [0.22, 0.42]) {
    drawRail(wx, wy, wx + w, wy, rz);
    drawRail(wx, wy, wx, wy + d, rz);
    drawRail(wx + w, wy, wx + w, wy + d, rz);
    // Оставляем проём-ворота спереди по центру
    drawRail(wx, wy + d, wx + w * 0.36, wy + d, rz);
    drawRail(wx + w * 0.64, wy + d, wx + w, wy + d, rz);
  }

  for (const [px, py] of corners) {
    drawIsoBox(px, py, 0, 0.14, 0.14, postH, postColor);
  }

  // Пин выбора участка отображается только после включения режима «Стройка»
  if (buildMode) {
    const center = isoProject(wx + w * 0.5, wy + d * 0.5, 0.68);
    drawPinBubble(
      center.x,
      center.y,
      `+${index + 1}`,
      isSelected ? '#fbbf24' : isHovered ? '#bae6fd' : '#f8fafc',
      '#0f172a',
      0.9
    );
  }
}

// Круглый белый/цветной пин-баббл над зданием (как белый пин с чашкой кофе на скрине)
function drawPinBubble(sx, sy, text, bgColor = '#f8fafc', textColor = '#1e293b', scaleFactor = 1.0) {
  const r = clamp(getEffectiveScale() * 0.62 * scaleFactor, 10, 18);
  ctx.save();

  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;

  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = bgColor;
  ctx.fill();

  // Острый хвостик снизу пина
  ctx.beginPath();
  ctx.moveTo(sx - r * 0.38, sy + r * 0.78);
  ctx.lineTo(sx + r * 0.38, sy + r * 0.78);
  ctx.lineTo(sx, sy + r * 1.32);
  ctx.closePath();
  ctx.fillStyle = bgColor;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = textColor;
  ctx.font = `700 ${Math.round(r * 0.92)}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, sx, sy + 0.5);

  ctx.restore();
}

// Световая вывеска на фасаде здания (как «АЗС СВОЯ» и «КОФЕ» на скрине)
function drawGlowingFasciaSign(wx1, wy1, wx2, wy2, zBottom, zTop, bgColor, glowColor, labelText) {
  const p1 = isoProject(wx1, wy1, zTop);
  const p2 = isoProject(wx2, wy2, zTop);
  const p3 = isoProject(wx2, wy2, zBottom);
  const p4 = isoProject(wx1, wy1, zBottom);

  ctx.save();
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 10;
  fillIsoQuad(p1, p2, p3, p4, bgColor);
  ctx.shadowBlur = 0;

  // Надпись вдоль наклона изометрической грани
  const cx = (p1.x + p3.x) * 0.5;
  const cy = (p1.y + p3.y) * 0.5;
  const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const widthPx = Math.hypot(p2.x - p1.x, p2.y - p1.y);

  if (widthPx > 26) {
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = '#ffffff';
    const fontSize = clamp(Math.round(widthPx * 0.16), 7, 12);
    ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 0, 0);
  }
  ctx.restore();
}

// Отрисовка стройплощадки во время строительства или апгрейда
function drawConstructingBuilding(slot, building) {
  const { wx, wy, w, d } = slot;
  drawGroundRect(wx, wy, w, d, '#3e352f', 0.03, '#ffb74d', 1.8);

  // Бетонный фундамент и строительные леса
  drawIsoBox(wx + 0.4, wy + 0.4, 0.03, w - 0.8, d - 0.8, 0.35, '#607d8b');
  const progress = clamp(1 - building.buildRemainingSec / Math.max(1, building.buildTotalSec), 0.1, 0.98);
  const frameH = 0.5 + progress * 1.4;

  // Оранжевые стойки каркаса
  for (const [cx, cy] of [
    [wx + 0.6, wy + 0.6],
    [wx + w - 0.8, wy + 0.6],
    [wx + 0.6, wy + d - 0.8],
    [wx + w - 0.8, wy + d - 0.8]
  ]) {
    drawIsoBox(cx, cy, 0.38, 0.18, 0.18, frameH, '#f59e0b');
  }

  const pinPos = isoProject(wx + w * 0.5, wy + d * 0.5, frameH + 0.95);
  const pct = Math.round(progress * 100);
  drawPinBubble(pinPos.x, pinPos.y, `${pct}%`, '#fbbf24', '#1e293b', 0.95);
}

// Отрисовка готовых изометрических low-poly 3D-зданий (в стиле скриншота!)
function drawCompletedBuilding(slot, building, streetLightsOn, isSelected) {
  const { wx, wy, w, d } = slot;
  const lvl = building.level || 1;
  const bobOffset = Math.sin(animClockSec * 2.4 + slot.index) * 0.12;

  // Асфальтовая площадка слота
  drawGroundRect(
    wx - 0.15,
    wy - 0.15,
    w + 0.3,
    d + 0.3,
    '#252b33',
    0.02,
    isSelected ? '#ffd54f' : 'rgba(255,255,255,0.1)',
    isSelected ? 2.2 : 1
  );

  if (building.type === 'gas_station') {
    // АЗС как на референсе: длинный серый навес на белых колоннах, зелёная светящаяся полоса «АЗС СВОЯ» и колонки
    const colPositions = [wx + 0.7, wx + w * 0.5 - 0.12, wx + w - 0.9];
    for (const cx of colPositions) {
      drawIsoBox(cx, wy + 0.7, 0.02, 0.22, 0.22, 2.05, '#cbd5e1');
      drawIsoBox(cx, wy + d - 1.0, 0.02, 0.22, 0.22, 2.05, '#cbd5e1');
    }

    // Топливные колонки на островках
    for (const px of [wx + w * 0.28, wx + w * 0.65]) {
      drawIsoBox(px - 0.2, wy + d * 0.45, 0.02, 0.75, 0.55, 0.12, '#64748b');
      drawIsoBox(px, wy + d * 0.48, 0.14, 0.38, 0.32, 0.78, '#e2e8f0');
      drawIsoBox(px + 0.02, wy + d * 0.49, 0.62, 0.34, 0.30, 0.26, '#ea580c');
    }

    // Горизонтальные белые цистерны ГСМ сбоку (как слева вверху на скрине)
    if (lvl >= 2) {
      drawIsoBox(wx + 0.2, wy + 0.15, 0.05, 1.4, 0.65, 0.55, '#cfd8dc');
      drawIsoBox(wx + 0.5, wy + 0.35, 0.60, 0.18, 0.18, 0.12, '#ef4444');
      drawIsoBox(wx + 0.9, wy + 0.35, 0.60, 0.18, 0.18, 0.12, '#3b82f6');
    }

    // Плоская крыша-навес АЗС с зелёным фризом
    drawIsoBox(wx + 0.2, wy + 0.35, 2.05, w - 0.4, d - 0.55, 0.34, '#78828c', {
      topColor: '#858f99',
      leftColor: '#1b5e20',
      rightColor: '#144518'
    });

    drawGlowingFasciaSign(
      wx + 0.35,
      wy + d - 0.19,
      wx + w - 0.35,
      wy + d - 0.19,
      2.08,
      2.36,
      '#22c55e',
      streetLightsOn ? 'rgba(74, 222, 128, 0.85)' : 'rgba(34, 197, 94, 0.35)',
      `АЗС «СВОЯ» ${'★'.repeat(lvl)}`
    );

    const pin = isoProject(wx + w * 0.5, wy + d * 0.5, 3.05 + bobOffset);
    drawPinBubble(pin.x, pin.y, '⛽', '#f8fafc', '#16a34a', 0.92);
    return;
  }

  if (building.type === 'driver_cafe') {
    // Уютный коричневый павильон с красной крышей, вывеской «КОФЕ», лавочками и белым бабблом ☕ (как на скрине!)
    drawIsoBox(wx + 1.1, wy + 0.9, 0.02, w - 2.2, d - 1.8, 1.65, '#5c341d');
    // Светящееся окно раздачи
    const winGlow = streetLightsOn ? '#fde047' : '#bae6fd';
    drawGlowingFasciaSign(
      wx + 1.65,
      wy + d - 0.89,
      wx + w - 1.65,
      wy + d - 0.89,
      0.52,
      1.15,
      winGlow,
      streetLightsOn ? 'rgba(253, 224, 71, 0.7)' : 'transparent',
      ''
    );
    // Красный козырёк крыши
    drawIsoBox(wx + 0.85, wy + 0.65, 1.65, w - 1.7, d - 1.3, 0.32, '#991b1b', {
      topColor: '#b91c1c',
      leftColor: '#7f1d1d',
      rightColor: '#631717'
    });
    // Вытяжная труба на крыше
    drawIsoBox(wx + w * 0.62, wy + d * 0.38, 1.97, 0.32, 0.32, 0.38, '#cbd5e1');

    // Лавочки перед кафе
    drawIsoBox(wx + 0.45, wy + d - 1.2, 0.02, 0.5, 0.95, 0.28, '#78350f');
    drawIsoBox(wx + w - 0.95, wy + d - 1.2, 0.02, 0.5, 0.95, 0.28, '#78350f');

    drawGlowingFasciaSign(
      wx + 1.4,
      wy + d - 0.64,
      wx + w - 1.4,
      wy + d - 0.64,
      1.67,
      1.96,
      '#ef4444',
      'rgba(248, 113, 113, 0.85)',
      `КОФЕ ${'★'.repeat(lvl)}`
    );

    const pin = isoProject(wx + w * 0.5, wy + d * 0.5, 2.75 + bobOffset);
    drawPinBubble(pin.x, pin.y, '☕', '#ffffff', '#78350f', 0.96);
    return;
  }

  if (building.type === 'tire_shop') {
    // Бокс Шиномонтажа с тёмно-зелёной крышей и стопками чёрных покрышек у входа (как вверху на скрине!)
    drawIsoBox(wx + 0.8, wy + 0.7, 0.02, w - 1.6, d - 1.5, 1.7, '#7c857e');
    // Тёмный проём ворот бокса
    drawGlowingFasciaSign(
      wx + 1.45,
      wy + d - 0.79,
      wx + w - 1.45,
      wy + d - 0.79,
      0.04,
      1.22,
      '#111827',
      'transparent',
      ''
    );
    // Зелёная выступающая крыша
    drawIsoBox(wx + 0.6, wy + 0.5, 1.7, w - 1.2, d - 1.1, 0.32, '#14532d', {
      topColor: '#166534',
      leftColor: '#14532d',
      rightColor: '#0f3f22'
    });
    // Стопки шин снаружи бокса
    drawIsoBox(wx + 0.35, wy + d - 1.25, 0.02, 0.45, 0.45, 0.58, '#1e293b');
    drawIsoBox(wx + w - 0.8, wy + d - 1.25, 0.02, 0.45, 0.45, 0.42, '#1e293b');

    drawGlowingFasciaSign(
      wx + 1.0,
      wy + d - 0.59,
      wx + w - 1.0,
      wy + d - 0.59,
      1.72,
      1.98,
      '#10b981',
      'rgba(52, 211, 153, 0.8)',
      `ШИНЫ ${'★'.repeat(lvl)}`
    );

    const pin = isoProject(wx + w * 0.5, wy + d * 0.5, 2.75 + bobOffset);
    drawPinBubble(pin.x, pin.y, '🛞', '#f8fafc', '#0f766e', 0.92);
    return;
  }

  if (building.type === 'car_wash') {
    // Современный туннель Автомойки с голубым световым козырьком
    drawIsoBox(wx + 0.7, wy + 0.65, 0.02, w - 1.4, d - 1.3, 1.85, '#64748b');
    // Голубой водяной проём
    drawGlowingFasciaSign(
      wx + 1.35,
      wy + d - 0.64,
      wx + w - 1.35,
      wy + d - 0.64,
      0.04,
      1.38,
      'rgba(14, 165, 233, 0.42)',
      streetLightsOn ? 'rgba(56, 189, 248, 0.6)' : 'transparent',
      ''
    );
    drawIsoBox(wx + 0.55, wy + 0.5, 1.85, w - 1.1, d - 1.0, 0.30, '#0284c7', {
      topColor: '#0ea5e9',
      leftColor: '#0369a1',
      rightColor: '#075985'
    });

    drawGlowingFasciaSign(
      wx + 0.9,
      wy + d - 0.49,
      wx + w - 0.9,
      wy + d - 0.49,
      1.87,
      2.13,
      '#06b6d4',
      'rgba(34, 211, 238, 0.85)',
      `МОЙКА ${'★'.repeat(lvl)}`
    );

    const pin = isoProject(wx + w * 0.5, wy + d * 0.5, 2.85 + bobOffset);
    drawPinBubble(pin.x, pin.y, '🚿', '#f8fafc', '#0284c7', 0.92);
    return;
  }

  // Автомастерская (СТО на 2 поста с жёлтыми подъёмниками)
  drawIsoBox(wx + 0.5, wy + 0.6, 0.02, w - 1.0, d - 1.2, 1.95, '#4b5563');
  // Два въездных бокса
  drawGlowingFasciaSign(wx + 0.95, wy + d - 0.59, wx + w * 0.46, wy + d - 0.59, 0.04, 1.35, '#111827', 'transparent', '');
  drawGlowingFasciaSign(wx + w * 0.54, wy + d - 0.59, wx + w - 0.95, wy + d - 0.59, 0.04, 1.35, '#111827', 'transparent', '');

  drawIsoBox(wx + 0.35, wy + 0.45, 1.95, w - 0.7, d - 0.9, 0.34, '#ca8a04', {
    topColor: '#eab308',
    leftColor: '#a16207',
    rightColor: '#854d0e'
  });

  drawGlowingFasciaSign(
    wx + 0.7,
    wy + d - 0.44,
    wx + w - 0.7,
    wy + d - 0.44,
    1.97,
    2.25,
    '#f59e0b',
    'rgba(251, 191, 36, 0.85)',
    `АВТОСЕРВИС ${'★'.repeat(lvl)}`
  );

  const pin = isoProject(wx + w * 0.5, wy + d * 0.5, 3.0 + bobOffset);
  drawPinBubble(pin.x, pin.y, '🔧', '#f8fafc', '#b45309', 0.94);
}

// Low-poly гранёное дерево (как многогранные серые/зелёные кроны на скрине)
function drawLowPolyTree(wx, wy, scale = 1.0, seasonIndex = 0) {
  // Ствол
  drawIsoBox(wx - 0.14 * scale, wy - 0.14 * scale, 0, 0.28 * scale, 0.28 * scale, 0.85 * scale, '#4e342e');

  const crownPalettes = [
    ['#688f65', '#527350', '#3f593d'], // Весна
    ['#558b2f', '#33691e', '#264d16'], // Лето
    ['#c67c2b', '#9e5d19', '#78440e'], // Осень
    ['#cfd8dc', '#b0bec5', '#90a4ae']  // Зима
  ];
  const [topC, leftC, rightC] = crownPalettes[seasonIndex] || crownPalettes[0];

  const cCenter = isoProject(wx, wy, 1.55 * scale);
  const rPx = getEffectiveScale() * 0.88 * scale;

  // Гранёный шестиугольник с 3 плоскостями освещения (low-poly вид!)
  const pts = [];
  for (let i = 0; i < 6; i += 1) {
    const ang = (Math.PI / 3) * i - Math.PI / 2;
    pts.push({
      x: cCenter.x + Math.cos(ang) * rPx,
      y: cCenter.y + Math.sin(ang) * rPx * 0.86
    });
  }

  // Верхняя светлая грань
  ctx.beginPath();
  ctx.moveTo(cCenter.x, cCenter.y);
  ctx.lineTo(pts[5].x, pts[5].y);
  ctx.lineTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.closePath();
  ctx.fillStyle = topC;
  ctx.fill();

  // Левая средняя грань
  ctx.beginPath();
  ctx.moveTo(cCenter.x, cCenter.y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.lineTo(pts[4].x, pts[4].y);
  ctx.lineTo(pts[5].x, pts[5].y);
  ctx.closePath();
  ctx.fillStyle = leftC;
  ctx.fill();

  // Правая теневая грань
  ctx.beginPath();
  ctx.moveTo(cCenter.x, cCenter.y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.closePath();
  ctx.fillStyle = rightC;
  ctx.fill();
}

// Г-образный уличный фонарь со световым пятном на асфальте в сумерки и ночью
function drawStreetLamp(lamp, lightsOn) {
  const { wx, wy, dirX, dirY } = lamp;

  if (lightsOn) {
    const spot = isoProject(wx + dirX * 0.9, wy + dirY * 0.9, 0.02);
    const rad = getEffectiveScale() * 2.6;
    const grad = ctx.createRadialGradient(spot.x, spot.y, 2, spot.x, spot.y, rad);
    grad.addColorStop(0, 'rgba(253, 224, 71, 0.24)');
    grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.save();
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(spot.x, spot.y, rad, rad * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Мачта фонаря
  drawIsoBox(wx - 0.07, wy - 0.07, 0, 0.14, 0.14, 2.35, '#374151');
  // Консоль светильника
  drawIsoBox(wx - 0.07, wy - 0.07, 2.30, 0.14 + dirX * 0.7, 0.14 + dirY * 0.7, 0.10, '#4b5563');

  if (lightsOn) {
    const bulb = isoProject(wx + dirX * 0.65, wy + dirY * 0.65, 2.26);
    ctx.save();
    ctx.fillStyle = '#fef08a';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(bulb.x, bulb.y, Math.max(2.5, getEffectiveScale() * 0.14), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Изометрический 3D легковой автомобиль такси (с фарами, красными стоп-сигналами и шашечкой!)
function drawIsoSedanCar({ wx, wy, axis = 'y', facing = 1, bodyColor = '#eab308', isTaxi = true, lightsOn = false, isBroken = false, badge = '' }) {
  const alongX = axis === 'x';
  const w = alongX ? 1.95 : 1.02;
  const d = alongX ? 1.02 : 1.95;
  const x0 = wx - w * 0.5;
  const y0 = wy - d * 0.5;

  // Тень под кузовом
  drawGroundRect(x0 - 0.08, y0 - 0.08, w + 0.16, d + 0.16, 'rgba(0,0,0,0.36)', 0.01);

  // Колёса
  drawIsoBox(x0 + 0.15, y0 + 0.15, 0, 0.28, 0.28, 0.22, '#111827');
  drawIsoBox(x0 + w - 0.43, y0 + 0.15, 0, 0.28, 0.28, 0.22, '#111827');
  drawIsoBox(x0 + 0.15, y0 + d - 0.43, 0, 0.28, 0.28, 0.22, '#111827');
  drawIsoBox(x0 + w - 0.43, y0 + d - 0.43, 0, 0.28, 0.28, 0.22, '#111827');

  // Нижняя часть кузова
  drawIsoBox(x0, y0, 0.14, w, d, 0.36, bodyColor, { outline: true });

  // Верхняя кабина с тёмным остеклением
  const cabW = alongX ? w * 0.54 : w * 0.84;
  const cabD = alongX ? d * 0.84 : d * 0.54;
  drawIsoBox(
    wx - cabW * 0.5,
    wy - cabD * 0.5,
    0.50,
    cabW,
    cabD,
    0.30,
    '#1e293b',
    { topColor: shadeHex(bodyColor, 1.08) }
  );

  // Оранжевый фонарь-шашечка такси на крыше
  if (isTaxi) {
    drawIsoBox(wx - 0.14, wy - 0.14, 0.80, 0.28, 0.28, 0.11, '#fbbf24');
  }

  // Светящиеся габариты и фары (как красные стоп-огни на синем седане со скрина)
  const drawLampDot = (lx, ly, lz, col, glow) => {
    const pt = isoProject(lx, ly, lz);
    ctx.save();
    ctx.fillStyle = col;
    if (glow) {
      ctx.shadowColor = col;
      ctx.shadowBlur = 7;
    }
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1.8, getEffectiveScale() * 0.09), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  if (alongX) {
    const frontX = facing > 0 ? x0 + w : x0;
    const rearX = facing > 0 ? x0 : x0 + w;
    drawLampDot(frontX, wy - 0.28, 0.34, '#fef9c3', lightsOn);
    drawLampDot(frontX, wy + 0.28, 0.34, '#fef9c3', lightsOn);
    drawLampDot(rearX, wy - 0.28, 0.34, '#ef4444', true);
    drawLampDot(rearX, wy + 0.28, 0.34, '#ef4444', true);
  } else {
    const frontY = facing > 0 ? y0 + d : y0;
    const rearY = facing > 0 ? y0 : y0 + d;
    drawLampDot(wx - 0.28, frontY, 0.34, '#fef9c3', lightsOn);
    drawLampDot(wx + 0.28, frontY, 0.34, '#fef9c3', lightsOn);
    drawLampDot(wx - 0.28, rearY, 0.34, '#ef4444', true);
    drawLampDot(wx + 0.28, rearY, 0.34, '#ef4444', true);
  }

  if (isBroken) {
    // Дымок поломки над капотом
    const puffPhase = (animClockSec * 1.4) % 1;
    const smokePos = isoProject(wx, wy, 0.95 + puffPhase * 0.7);
    ctx.save();
    ctx.fillStyle = `rgba(148, 163, 184, ${(1 - puffPhase) * 0.65})`;
    ctx.beginPath();
    ctx.arc(smokePos.x, smokePos.y, getEffectiveScale() * (0.18 + puffPhase * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (badge) {
    const bPos = isoProject(wx, wy, 1.38);
    drawPinBubble(bPos.x, bPos.y, badge, isBroken ? '#ef4444' : '#ffffff', isBroken ? '#ffffff' : '#0f172a', 0.76);
  }
}

// Изометрический грузовичок-фургон для живого трафика на проспекте (как на референсе!)
function drawIsoDeliveryTruck(v, lightsOn) {
  const x0 = v.wx - 1.65;
  const y0 = v.wy - 0.62;
  drawGroundRect(x0 - 0.1, y0 - 0.1, 3.3, 1.24, 'rgba(0,0,0,0.38)', 0.01);

  // Колёса
  for (const dx of [0.4, 1.5, 2.6]) {
    drawIsoBox(x0 + dx, y0 + 0.08, 0, 0.32, 0.32, 0.25, '#111827');
    drawIsoBox(x0 + dx, y0 + 0.84, 0, 0.32, 0.32, 0.25, '#111827');
  }

  if (v.dir > 0) {
    // Будка сзади, зелёная кабина спереди (+wx)
    drawIsoBox(x0, y0, 0.2, 2.25, 1.24, 1.28, v.boxColor, { topColor: v.roofColor, outline: true });
    drawIsoBox(x0 + 2.28, y0 + 0.06, 0.2, 0.92, 1.12, 0.95, v.cabColor, { outline: true });
  } else {
    drawIsoBox(x0 + 1.02, y0, 0.2, 2.25, 1.24, 1.28, v.boxColor, { topColor: v.roofColor, outline: true });
    drawIsoBox(x0, y0 + 0.06, 0.2, 0.92, 1.12, 0.95, v.cabColor, { outline: true });
  }

  if (lightsOn) {
    const fx = v.dir > 0 ? x0 + 3.22 : x0;
    const p1 = isoProject(fx, v.wy - 0.35, 0.42);
    const p2 = isoProject(fx, v.wy + 0.35, 0.42);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(p1.x - 2, p1.y - 2, 4, 4);
    ctx.fillRect(p2.x - 2, p2.y - 2, 4, 4);
  }
}

// Плавные визуальные координаты машин для живой езды по территории без рывков
const carVisMap = new Map();

function getCarPaintColor(car) {
  if (car.class === 'business') return '#1e293b';
  if (car.class === 'comfort') return '#e2e8f0';
  if (car.modelKey === 'econ_sedan_old') return '#1d4ed8'; // Синий седан как на скрине!
  if (car.modelKey === 'econ_logan') return '#0f766e';
  return '#eab308';
}

// Будка КПП Диспетчерской, шлагбаум, знак парковки [P] и урна (делают базу живой с первой секунды!)
function drawDispatchGatehouseAndProps(lightsOn, hasActiveTrips) {
  // 1. КПП / Диспетчерская у въезда (wx = -0.35, wy = 4.35)
  const gx = -0.35;
  const gy = 4.35;
  drawIsoBox(gx, gy, 0.02, 2.2, 1.55, 1.55, '#475569');
  // Светящееся окно диспетчера
  drawGlowingFasciaSign(
    gx + 0.35,
    gy + 1.56,
    gx + 1.85,
    gy + 1.56,
    0.55,
    1.15,
    lightsOn ? '#fde047' : '#7dd3fc',
    lightsOn ? 'rgba(253, 224, 71, 0.65)' : 'transparent',
    ''
  );
  // Крыша КПП с жёлтым козырьком такси
  drawIsoBox(gx - 0.15, gy - 0.15, 1.55, 2.5, 1.85, 0.26, '#ca8a04', {
    topColor: '#eab308',
    leftColor: '#a16207',
    rightColor: '#854d0e'
  });
  drawGlowingFasciaSign(
    gx + 0.1,
    gy + 1.71,
    gx + 2.1,
    gy + 1.71,
    1.56,
    1.80,
    '#f59e0b',
    'rgba(251, 191, 36, 0.8)',
    'ТАКСОПАРК'
  );

  // Тумба шлагбаума у выездной полосы
  drawIsoBox(-0.65, 5.75, 0.02, 0.28, 0.28, 0.85, '#dc2626');
  if (hasActiveTrips) {
    // Поднятая стрела шлагбаума
    drawIsoBox(-0.60, 5.80, 0.85, 0.12, 0.12, 1.45, '#f8fafc');
  } else {
    // Опущенная стрела шлагбаума над въездом
    drawIsoBox(-2.55, 5.82, 0.72, 1.95, 0.10, 0.10, '#f8fafc');
  }

  // 2. Синий дорожный знак парковки [P] и зелёная урна (как на референсе!)
  drawIsoBox(-8.65, 0.95, 0, 0.10, 0.10, 1.45, '#94a3b8');
  const signPos = isoProject(-8.60, 1.0, 1.68);
  drawPinBubble(signPos.x, signPos.y, 'P', '#1d4ed8', '#ffffff', 0.72);

  // Небольшая зелёная урна слева на асфальте
  drawIsoBox(-12.2, 2.4, 0, 0.34, 0.34, 0.48, '#166534', { topColor: '#111827' });
}

// Вычисление и плавная интерполяция мировой позиции каждой машины парка
function buildFleetDrawables(state, lightsOn, dtSec) {
  const drawables = [];
  const buildings = state.buildings;
  const moveSpeed = 9.5; // ед./сек по двору
  const activeIds = new Set(state.cars.map((c) => c.id));

  for (const key of carVisMap.keys()) {
    if (!activeIds.has(key)) carVisMap.delete(key);
  }

  const findSlotForService = (serviceType) => {
    const bType = CONFIG.SERVICES[serviceType]?.buildingType;
    if (!bType) return null;
    const idx = buildings.findIndex((b) => b && !b.isConstructing && b.type === bType);
    return idx >= 0 ? SLOT_LAYOUT[idx] : null;
  };

  let idleIndex = 0;
  for (let i = 0; i < state.cars.length; i += 1) {
    const car = state.cars[i];
    const color = getCarPaintColor(car);

    let targetX = 0;
    let targetY = 0;
    let targetAxis = 'y';
    let targetFacing = -1;
    let badge = '';
    let directTrack = false;

    if (car.status === 'on_trip') {
      const trip = state.activeTrips.find((t) => t.carId === car.id);
      if (trip) {
        directTrack = true;
        const progress = clamp(trip.elapsedSec / Math.max(0.5, trip.durationSec), 0, 1);
        if (progress < 0.18) {
          const t = progress / 0.18;
          targetX = -1.9;
          targetY = 2.0 + t * 7.2;
          targetAxis = 'y';
          targetFacing = 1;
        } else if (progress < 0.82) {
          const t = (progress - 0.18) / 0.64;
          targetX = -15.0 + t * 30.0;
          targetY = 9.2;
          targetAxis = 'x';
          targetFacing = 1;
        } else {
          const t = (progress - 0.82) / 0.18;
          targetX = 3.6;
          targetY = 9.2 - t * 7.0;
          targetAxis = 'y';
          targetFacing = -1;
        }
        badge = trip.order.isVip ? 'VIP' : '';
      }
    } else if ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask) {
      const slot = findSlotForService(car.serviceTask.type);
      targetX = slot ? slot.wx + slot.w * 0.5 : -11.4 + (i % 3) * 2.3;
      targetY = slot ? slot.wy + slot.d + 0.65 : 2.9;
      targetAxis = 'y';
      targetFacing = -1;
      const iconMap = {
        refuel: '⛽',
        wash: '🚿',
        maintenance: '🔧',
        repair: '🛠️',
        tire_change: '🛞'
      };
      badge = iconMap[car.serviceTask.type] || '🔧';
    } else {
      const bayCol = idleIndex % 6;
      const bayRow = Math.floor(idleIndex / 6);
      idleIndex += 1;

      targetX = -6.8 + bayCol * 2.65;
      targetY = 2.15 + bayRow * 2.85;
      targetAxis = 'y';
      targetFacing = -1;

      if (car.isBroken) badge = '!';
      else if (car.fuel <= 12) badge = '⛽';
      else if (car.cleanliness < 25) badge = '🚿';
    }

    let vis = carVisMap.get(car.id);
    if (!vis) {
      vis = { wx: targetX, wy: targetY, axis: targetAxis, facing: targetFacing };
      carVisMap.set(car.id, vis);
    } else if (directTrack || state.runtime.isPaused) {
      vis.wx = targetX;
      vis.wy = targetY;
      vis.axis = targetAxis;
      vis.facing = targetFacing;
    } else {
      // Плавный проезд по осям площадки к целевому посту или парковочному месту
      const dx = targetX - vis.wx;
      const dy = targetY - vis.wy;
      const step = moveSpeed * Math.max(0.016, dtSec);

      if (Math.abs(dx) > 0.08) {
        const moveX = Math.sign(dx) * Math.min(Math.abs(dx), step);
        vis.wx += moveX;
        vis.axis = 'x';
        vis.facing = dx > 0 ? 1 : -1;
      } else if (Math.abs(dy) > 0.08) {
        vis.wx = targetX;
        const moveY = Math.sign(dy) * Math.min(Math.abs(dy), step);
        vis.wy += moveY;
        vis.axis = 'y';
        vis.facing = dy > 0 ? 1 : -1;
      } else {
        vis.wx = targetX;
        vis.wy = targetY;
        vis.axis = targetAxis;
        vis.facing = targetFacing;
      }
    }

    const isMovingNow = Math.hypot(targetX - vis.wx, targetY - vis.wy) > 0.1 || car.status === 'on_trip';
    const drawX = vis.wx;
    const drawY = vis.wy;
    const drawAxis = vis.axis;
    const drawFacing = vis.facing;

    drawables.push({
      depth: drawX + drawY,
      render: () =>
        drawIsoSedanCar({
          wx: drawX,
          wy: drawY,
          axis: drawAxis,
          facing: drawFacing,
          bodyColor: color,
          isTaxi: true,
          lightsOn: lightsOn || isMovingNow,
          isBroken: car.isBroken,
          badge
        })
    });
  }

  return drawables;
}

function updateAmbientWorld(dtSec, seasonIndex) {
  animClockSec += dtSec;

  for (const v of ambientVehicles) {
    v.wx += v.dir * v.speed * dtSec;
    if (v.dir > 0 && v.wx > 25) v.wx = -25;
    if (v.dir < 0 && v.wx < -25) v.wx = 25;
  }

  // Лёгкие сезонные частицы (листопад осенью / снежинки зимой, максимум 28 штук)
  const wantParticles = seasonIndex === 2 || seasonIndex === 3;
  if (wantParticles && weatherParticles.length < 28 && Math.random() < 0.35) {
    weatherParticles.push({
      x: Math.random() * viewW,
      y: -8,
      vx: (Math.random() - 0.3) * 22,
      vy: seasonIndex === 3 ? 28 + Math.random() * 20 : 34 + Math.random() * 24,
      size: seasonIndex === 3 ? 2.2 + Math.random() * 2 : 3.2 + Math.random() * 2,
      kind: seasonIndex === 3 ? 'snow' : 'leaf'
    });
  }

  for (let i = weatherParticles.length - 1; i >= 0; i -= 1) {
    const p = weatherParticles[i];
    p.x += p.vx * dtSec;
    p.y += p.vy * dtSec;
    if (p.y > viewH + 12 || p.x < -20 || p.x > viewW + 20) {
      weatherParticles.splice(i, 1);
    }
  }
}

export function resizeTerritoryCanvas() {
  if (!canvas) return;
  const rect = canvas.parentElement?.getBoundingClientRect();
  if (!rect || rect.width < 10 || rect.height < 10) return;

  dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = Math.floor(rect.width);
  viewH = Math.floor(rect.height);

  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);

  // Адаптивный базовый масштаб под экран от 360px до широкого монитора
  const minSide = Math.min(viewW, viewH * 1.35);
  camera.baseScale = clamp(minSide / 29, 12.5, 25);
}

export function adjustCameraZoom(deltaZoom) {
  camera.zoom = clamp(Math.round((camera.zoom + deltaZoom) * 100) / 100, 0.7, 1.55);
}

export function resetCameraView() {
  camera.panX = 0;
  camera.panY = 18;
  camera.zoom = 1.0;
}

function findSlotAtScreenPoint(clientX, clientY) {
  if (!canvas) return -1;
  const rect = canvas.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const { wx, wy } = screenToWorldGround(sx, sy);

  for (const slot of SLOT_LAYOUT) {
    if (wx >= slot.wx - 0.3 && wx <= slot.wx + slot.w + 0.3 && wy >= slot.wy - 0.3 && wy <= slot.wy + slot.d + 0.3) {
      return slot.index;
    }
  }
  return -1;
}

function isBuildModeEnabled() {
  return getState().runtime.activeTab === 'construction';
}

function bindCanvasInput() {
  if (!canvas) return;

  canvas.addEventListener('pointerdown', (e) => {
    camera.isDragging = true;
    camera.dragMoved = false;
    camera.startClientX = e.clientX;
    camera.startClientY = e.clientY;
    camera.startPanX = camera.panX;
    camera.startPanY = camera.panY;
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!camera.isDragging) {
      if (isBuildModeEnabled()) {
        camera.hoveredSlot = findSlotAtScreenPoint(e.clientX, e.clientY);
        canvas.style.cursor = camera.hoveredSlot >= 0 ? 'pointer' : 'grab';
      } else {
        camera.hoveredSlot = -1;
        canvas.style.cursor = 'grab';
      }
      return;
    }
    const dx = e.clientX - camera.startClientX;
    const dy = e.clientY - camera.startClientY;
    if (Math.hypot(dx, dy) > 6) {
      camera.dragMoved = true;
      canvas.style.cursor = 'grabbing';
    }
    camera.panX = clamp(camera.startPanX + dx, -viewW * 0.45, viewW * 0.45);
    camera.panY = clamp(camera.startPanY + dy, -viewH * 0.35, viewH * 0.45);
  });

  const finishPointer = (e) => {
    if (!camera.isDragging) return;
    camera.isDragging = false;
    canvas.style.cursor = 'grab';

    // Выбор слота кликом по 3D-карте доступен ТОЛЬКО в режиме «Стройка»
    if (!camera.dragMoved && isBuildModeEnabled()) {
      const clickedSlot = findSlotAtScreenPoint(e.clientX, e.clientY);
      if (clickedSlot >= 0) {
        setSelectedSlotIndex(clickedSlot);
        emitEvent('canvas_slot_clicked', { slotIndex: clickedSlot });
      }
    }
  };

  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', () => {
    camera.isDragging = false;
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      adjustCameraZoom(e.deltaY < 0 ? 0.1 : -0.1);
    },
    { passive: false }
  );
}

export function initRenderer(canvasElement) {
  canvas = canvasElement;
  if (!canvas) return;
  ctx = canvas.getContext('2d');
  resizeTerritoryCanvas();
  bindCanvasInput();
  window.addEventListener('resize', resizeTerritoryCanvas);
}

export function renderTerritoryFrame(dtSec) {
  if (!ctx || !canvas) return;
  const state = getState();

  if (!state.runtime.isPaused) {
    updateAmbientWorld(dtSec, state.gameTime.seasonIndex);
  }

  const lighting = getSkyLightingState(state.gameTime.minuteOfDay, state.gameTime.seasonIndex);
  const lightsOn = lighting.streetLights;

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Фоновый приглушённый ландшафт в духе референса с плавной сменой времени суток и сезона
  const bgGrad = ctx.createLinearGradient(0, 0, 0, viewH);
  bgGrad.addColorStop(0, shadeHex(lighting.groundColor, 0.72));
  bgGrad.addColorStop(1, shadeHex(lighting.groundColor, 0.56));
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Асфальтовая территория таксопарка и городской проспект спереди
  const yardAsphalt = lightsOn ? '#232931' : '#2d353f';
  const roadAsphalt = lightsOn ? '#1d2229' : '#262d36';

  // Главная база (-14.8..14.8, -13.6..6.2)
  drawGroundRect(-14.8, -13.6, 29.6, 19.8, yardAsphalt, 0, 'rgba(255,255,255,0.06)', 1.2);

  // Городской проспект перед базой (-26..26, 7.2..13.0)
  drawGroundRect(-26, 7.2, 52, 5.8, roadAsphalt, 0);

  // Светло-серый бетонный тротуар-бордюр с въездными воротами (как внизу слева на скрине!)
  drawIsoBox(-24, 6.2, 0, 20.5, 1.0, 0.14, '#7c858e');
  drawIsoBox(-0.5, 6.2, 0, 2.6, 1.0, 0.14, '#7c858e');
  drawIsoBox(5.2, 6.2, 0, 20.0, 1.0, 0.14, '#7c858e');

  // Прерывистая осевая линия проспекта
  for (let rx = -22; rx <= 22; rx += 3.2) {
    drawGroundRect(rx, 10.0, 1.6, 0.14, 'rgba(226, 232, 240, 0.35)', 0.01);
  }

  // Белые стрелки движения во дворе (как на скрине!)
  drawAsphaltArrow(-2.0, 4.6, 'up');
  drawAsphaltArrow(-2.0, 0.4, 'up');
  drawAsphaltArrow(3.6, 4.6, 'up');
  drawAsphaltArrow(-8.8, 0.2, 'right');
  drawAsphaltArrow(8.5, 0.2, 'right');

  // Белые П-образные парковочные карманы
  for (let b = 0; b < 6; b += 1) {
    drawParkingBayLines(-7.8 + b * 2.65, 1.15, 2.05, 2.15);
  }

  // 3. Собираем все 3D-объекты и сортируем по глубине (алгоритм художника wx + wy)
  const sceneObjects = [];

  for (const tree of PERIMETER_TREES) {
    sceneObjects.push({
      depth: tree.wx + tree.wy,
      render: () => drawLowPolyTree(tree.wx, tree.wy, tree.scale, state.gameTime.seasonIndex)
    });
  }

  const buildMode = isBuildModeEnabled();
  for (const slot of SLOT_LAYOUT) {
    const b = state.buildings[slot.index];
    const isHovered = buildMode && camera.hoveredSlot === slot.index;
    const isSelected = buildMode && state.runtime.selectedSlotIndex === slot.index;

    sceneObjects.push({
      depth: slot.wx + slot.w * 0.5 + slot.wy + slot.d * 0.5,
      render: () => {
        if (!b) {
          drawWoodenFencePlot(slot, isHovered, isSelected, buildMode);
        } else if (b.isConstructing) {
          drawConstructingBuilding(slot, b);
        } else {
          drawCompletedBuilding(slot, b, lightsOn, isSelected || isHovered);
        }
      }
    });
  }

  for (const lamp of STREET_LAMPS) {
    sceneObjects.push({
      depth: lamp.wx + lamp.wy + 0.4,
      render: () => drawStreetLamp(lamp, lightsOn)
    });
  }

  // КПП Диспетчерской, шлагбаум, знак [P] и урна
  sceneObjects.push({
    depth: 0.8 + 5.1,
    render: () => drawDispatchGatehouseAndProps(lightsOn, state.activeTrips.length > 0)
  });

  // Машины нашего таксопарка (с плавным проездом по территории)
  const fleetItems = buildFleetDrawables(state, lightsOn, dtSec);
  sceneObjects.push(...fleetItems);

  // Фоновый трафик на проспекте
  for (const av of ambientVehicles) {
    sceneObjects.push({
      depth: av.wx + av.wy,
      render: () => {
        if (av.kind === 'truck') {
          drawIsoDeliveryTruck(av, lightsOn);
        } else {
          drawIsoSedanCar({
            wx: av.wx,
            wy: av.wy,
            axis: 'x',
            facing: av.dir,
            bodyColor: av.bodyColor,
            isTaxi: false,
            lightsOn
          });
        }
      }
    });
  }

  sceneObjects.sort((a, b) => a.depth - b.depth);
  for (const obj of sceneObjects) {
    obj.render();
  }

  // 4. Сезонные частицы (снег / осенняя листва)
  for (const p of weatherParticles) {
    ctx.fillStyle = p.kind === 'snow' ? 'rgba(241, 245, 249, 0.8)' : 'rgba(245, 158, 11, 0.78)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Мягкая ночная дымка атмосферы
  if (lighting.ambientAlpha > 0.02) {
    ctx.fillStyle = `rgba(9, 14, 28, ${lighting.ambientAlpha * 0.35})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // 6. Всплывающий игровой фидбек (+₽ и звёзды оценок) прямо поверх сцены
  for (const fb of state.runtime.floatingFeedbacks) {
    const progress = clamp(fb.ageSec / fb.ttlSec, 0, 1);
    const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
    const fx = viewW * fb.xNorm;
    const fy = viewH * fb.yNorm - progress * 42;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.font = '800 15px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = fb.color || '#4ade80';
    ctx.fillText(fb.text, fx, fy);

    if (fb.subtext) {
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(fb.subtext, fx, fy + 16);
    }
    ctx.restore();
  }

  ctx.restore();
}

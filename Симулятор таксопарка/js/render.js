// js/render.js
// Авторский 3D WebGL-мир таксопарка на Three.js в корпоративной графитово-янтарной эстетике:
// городские стройплощадки с жёлто-чёрными отбойниками и конусами, стеклянная остановка со сквером через дорогу,
// графитово-янтарные павильоны ТРК/EV, мойки и СТО, вращающиеся пилоны с шашечкой такси и 3D-маячки в форме плафона

import * as THREE from './vendor/three.module.min.js';
import { CONFIG } from './config.js';
import {
  getState,
  clamp,
  setActiveModal,
  subscribe
} from './state.js';
import { L } from './i18n.js';
import { svgIcon } from './icons.js';
import { getSkyLightingState } from './time.js';
import { getZoneLevel, getStaffLevel, isStationBroken, openStationRepairMiniGame } from './buildings.js';
import { isElectricCar, checkCarReadyForTrip, doesCarNeedBaseService, openMiniGameForWaitingCar, markCarArrivedAtBay } from './cars.js';
import { getDriverAssignedToCar } from './drivers.js';
import { isAutoDispatchActive, markTripDepartedView } from './orders.js';

let canvas = null;
let markersLayer = null;
let renderer = null;
let scene = null;
let camera = null;
let sunLight = null;
let hemiLight = null;
let groundMesh = null;

let worldStaticGroup = null;
let dynamicZonesGroup = null;
let zonesSignature = '';

const taxiActors = new Map();
const deliveryActors = new Map();
const ambientTraffic = [];
const spinningBeacons = [];
const lampBulbs = [];
const fasciaMaterials = [];
const constructionAnimators = [];
let barrierArmPivot = null;
let radarDishMesh = null;
let weatherPoints = null;
let animClock = 0;
let lastMarkersHtml = '';

const camCtrl = {
  targetX: 0,
  targetZ: 1.2,
  distance: 37,
  yaw: 0.38,
  pitch: 0.60,
  isDragging: false,
  dragMoved: false,
  button: 0,
  startX: 0,
  startY: 0,
  startTargetX: 0,
  startTargetZ: 0,
  startYaw: 0.38,
  pinchDist: 0
};

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const clickablePickTargets = [];

const PARKING_BAYS = [
  { x: -6.2, z: 0.5, yaw: Math.PI },
  { x: -3.7, z: 0.5, yaw: Math.PI },
  { x: -1.2, z: 0.5, yaw: Math.PI },
  { x: 1.3, z: 0.5, yaw: Math.PI },
  { x: 3.8, z: 0.5, yaw: Math.PI },
  { x: 6.3, z: 0.5, yaw: Math.PI },
  { x: -6.2, z: -3.6, yaw: Math.PI },
  { x: -3.7, z: -3.6, yaw: Math.PI },
  { x: -1.2, z: -3.6, yaw: Math.PI },
  { x: 1.3, z: -3.6, yaw: Math.PI },
  { x: 3.8, z: -3.6, yaw: Math.PI },
  { x: 6.3, z: -3.6, yaw: Math.PI },
  { x: -8.7, z: 0.5, yaw: Math.PI },
  { x: 8.8, z: 0.5, yaw: Math.PI }
];

const SERVICE_BAY_SPOTS = {
  fuel_station: [
    { x: -14.2, z: -3.2, yaw: Math.PI },
    { x: -11.4, z: -3.2, yaw: Math.PI },
    { x: -14.2, z: -7.2, yaw: Math.PI }
  ],
  car_wash: [
    { x: 13.6, z: 0.6, yaw: Math.PI },
    { x: 16.6, z: 0.6, yaw: Math.PI }
  ],
  workshop: [
    { x: 11.8, z: -8.2, yaw: 0 },
    { x: 15.0, z: -8.2, yaw: 0 }
  ]
};

const matCache = new Map();
function getLambertMat(hex, opts = {}) {
  const key = `${hex}_${opts.transparent ? opts.opacity : 1}`;
  if (!matCache.has(key)) {
    matCache.set(
      key,
      new THREE.MeshLambertMaterial({
        color: hex,
        transparent: Boolean(opts.transparent),
        opacity: opts.opacity ?? 1
      })
    );
  }
  return matCache.get(key);
}

// Вывеска высокого разрешения с защитой от растяжения и размытия под углом (anisotropy)
function makeSignTexture(text, bgHex = '#14161b', fgHex = '#ffb800', worldW = 4.0, worldH = 0.6) {
  const pxH = 224;
  const pxW = clamp(Math.round(pxH * (worldW / Math.max(0.25, worldH))), 384, 2048);
  const cvs = document.createElement('canvas');
  cvs.width = pxW;
  cvs.height = pxH;
  const c = cvs.getContext('2d');

  c.fillStyle = bgHex;
  c.fillRect(0, 0, pxW, pxH);

  // Фирменная шашечная полоска сверху и тонкая полоса снизу
  const sq = Math.max(18, Math.round(pxH * 0.1));
  const stripeH = Math.round(pxH * 0.09);
  for (let x = 0; x < pxW; x += sq) {
    c.fillStyle = Math.floor(x / sq) % 2 === 0 ? '#ffb800' : '#14161b';
    c.fillRect(x, 0, sq, stripeH);
  }
  c.fillStyle = fgHex;
  c.fillRect(0, pxH - 8, pxW, 8);

  // Автоподбор кегля, чтобы текст никогда не обрезался и оставался чётким
  let fontPx = Math.round(pxH * 0.46);
  const maxTextW = pxW - 44;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  while (fontPx > 28) {
    c.font = `900 ${fontPx}px "Segoe UI", Roboto, system-ui, sans-serif`;
    if (c.measureText(text).width <= maxTextW) break;
    fontPx -= 4;
  }

  c.lineWidth = Math.max(4, Math.round(fontPx * 0.1));
  c.strokeStyle = 'rgba(0, 0, 0, 0.72)';
  c.strokeText(text, pxW * 0.5, pxH * 0.55);
  c.fillStyle = fgHex;
  c.fillText(text, pxW * 0.5, pxH * 0.55);

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, renderer?.capabilities?.getMaxAnisotropy?.() || 8);
  tex.needsUpdate = true;
  return tex;
}

function addBox(parent, w, h, d, hex, x, y, z, { castShadow = true, receiveShadow = true, ry = 0 } = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), getLambertMat(hex));
  mesh.position.set(x, y + h * 0.5, z);
  mesh.rotation.y = ry;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addGroundPlane(parent, w, d, hex, x, y, z, ry = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), getLambertMat(hex));
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = ry;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addRoadArrow(parent, x, z, yaw = 0, hex = '#ffb800') {
  const grp = new THREE.Group();
  grp.position.set(x, 0.035, z);
  grp.rotation.y = yaw;
  addGroundPlane(grp, 0.32, 1.3, hex, 0, 0, 0.25);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.85, 3), getLambertMat(hex));
  tip.rotation.x = -Math.PI / 2;
  tip.scale.set(1, 1, 0.05);
  tip.position.set(0, 0.01, -0.52);
  grp.add(tip);
  parent.add(grp);
}

// Объёмный 3D-световой короб вывески с корпусом и рамкой
function addSignBoard(parent, text, w, h, bgHex, fgHex, x, y, z, ry = 0) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  grp.rotation.y = ry;

  addBox(grp, w + 0.18, h + 0.16, 0.24, '#0f1117', 0, -(h + 0.16) * 0.5, 0);
  addBox(grp, w + 0.2, 0.08, 0.26, fgHex, 0, h * 0.5 + 0.02, 0, { castShadow: false });
  addBox(grp, w + 0.2, 0.06, 0.26, '#262b36', 0, -h * 0.5 - 0.08, 0, { castShadow: false });

  const tex = makeSignTexture(text, bgHex, fgHex, w, h);
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  fasciaMaterials.push(mat);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  face.position.set(0, 0, 0.125);
  grp.add(face);

  parent.add(grp);
  return grp;
}

function addUrbanTree(parent, x, z, scale = 1.0, seasonIndex = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  addBox(g, 0.9 * scale, 0.14, 0.9 * scale, '#3f4652', 0, 0, 0); // приствольная решётка
  addBox(g, 0.28 * scale, 1.15 * scale, 0.28 * scale, '#4a3728', 0, 0.1, 0);

  const palettes = ['#5c9454', '#468238', '#c4782b', '#d4dee8'];
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12 * scale, 0), getLambertMat(palettes[seasonIndex] || palettes[0]));
  crown.position.y = 1.9 * scale;
  crown.castShadow = true;
  g.add(crown);
  parent.add(g);
}

function addStaffWorkerFigure(parent, x, z, accentHex, yaw = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  addBox(g, 0.36, 0.55, 0.24, '#181a20', 0, 0, 0);
  addBox(g, 0.44, 0.56, 0.28, '#262a33', 0, 0.55, 0);
  addBox(g, 0.46, 0.14, 0.30, accentHex, 0, 0.82, 0); // сигнальный жилет
  addBox(g, 0.32, 0.32, 0.32, '#fed7aa', 0, 1.14, 0);
  addBox(g, 0.36, 0.12, 0.38, '#ffb800', 0, 1.44, 0.03);
  parent.add(g);
  return g;
}

// Городская резервная площадка под застройку: щебёночно-бетонное основание, жёлто-чёрные отбойники и дорожные конусы
function buildUrbanConstructionPad(parent, cx, cz, w, d, zoneId) {
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);

  const pad = addBox(g, w, 0.09, d, '#3a404a', 0, 0, 0, { castShadow: false });
  clickablePickTargets.push({ mesh: pad, kind: 'zone', zoneId });

  // Диагональная сигнальная разметка внутри резервного участка
  addGroundPlane(g, w - 0.9, d - 0.9, '#2c313a', 0, 0.1, 0);
  addGroundPlane(g, w * 0.5, 0.22, '#ffb800', 0, 0.105, 0, 0.35);

  const hw = w * 0.5 - 0.22;
  const hd = d * 0.5 - 0.22;

  // Бетонные блоки-отбойники с янтарными полосами по углам
  const barriers = [
    [-hw * 0.65, -hd, 2.0, 0.28],
    [hw * 0.65, -hd, 2.0, 0.28],
    [-hw, 0, 0.28, 2.2],
    [hw, 0, 0.28, 2.2],
    [-hw * 0.72, hd, 1.6, 0.28],
    [hw * 0.72, hd, 1.6, 0.28]
  ];
  for (const [bx, bz, bw, bd] of barriers) {
    addBox(g, bw, 0.48, bd, '#64748b', bx, 0.08, bz);
    addBox(g, bw * 0.6, 0.14, bd + 0.02, '#ffb800', bx, 0.38, bz);
  }

  // Оранжевые дорожные конусы у въезда на площадку
  for (const cxOff of [-0.95, 0.95]) {
    addBox(g, 0.32, 0.06, 0.32, '#ea580c', cxOff, 0.09, hd);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.46, 8), getLambertMat('#f97316'));
    cone.position.set(cxOff, 0.36, hd);
    cone.castShadow = true;
    g.add(cone);
  }

  parent.add(g);
}

function getZoneScaffoldBounds(zoneId, state = getState()) {
  const z = state.zones[zoneId];
  switch (zoneId) {
    case 'parking_canopy': {
      const targetLvl = z?.targetLevel || z?.level || 1;
      if (targetLvl <= 1) return { cx: -3.7, cz: 0.5, w: 8.6, d: 4.3, h: 4.1 };
      if (targetLvl === 2) return { cx: 0.05, cz: 0.5, w: 16.0, d: 4.3, h: 4.1 };
      if (targetLvl === 3) return { cx: 0.05, cz: -1.5, w: 16.0, d: 8.4, h: 4.1 };
      return { cx: 0.05, cz: -1.5, w: 20.8, d: 8.4, h: 4.1 };
    }
    case 'fuel_station': return { cx: -13.0, cz: -4.8, w: 7.4, d: 8.6, h: 4.1 };
    case 'car_wash': return { cx: 14.8, cz: 0.6, w: 6.8, d: 5.8, h: 3.9 };
    case 'workshop': return { cx: 13.4, cz: -8.6, w: 7.6, d: 6.2, h: 4.0 };
    case 'driver_cafe': return { cx: -3.8, cz: -10.5, w: 7.0, d: 4.8, h: 3.3 };
    case 'dispatch_hub': return { cx: 4.4, cz: -10.5, w: 6.8, d: 4.8, h: 4.2 };
    case 'logistics_depot': return { cx: -13.0, cz: -12.6, w: 7.8, d: 4.4, h: 3.4 };
    case 'promo_plaza': return { cx: -24.0, cz: 6.6, w: 9.0, d: 3.8, h: 4.8 };
    default: return { cx: 0, cz: 0, w: 5.0, d: 4.0, h: 3.6 };
  }
}

function addConstructionScaffolding(parent, zoneId, bounds) {
  const { cx, cz, w, d, h } = bounds;
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  const hw = w * 0.5 - 0.15;
  const hd = d * 0.5 - 0.15;

  // Металлические стойки лесов по периметру (без перекрытия парковки) и 2 яруса деревянных настилов
  const corners = [
    [-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd],
    [0, -hd], [0, hd]
  ];
  for (const [px, pz] of corners) {
    addBox(g, 0.14, h, 0.14, '#94a3b8', px, 0.08, pz);
    addBox(g, 0.24, 0.4, 0.24, '#ffb800', px, 0.08, pz);
  }
  for (const tierY of [1.55, Math.min(2.95, h - 0.85)]) {
    addBox(g, w - 0.3, 0.09, 0.45, '#d97706', 0, tierY, -hd + 0.18);
    addBox(g, w - 0.3, 0.09, 0.45, '#d97706', 0, tierY, hd - 0.18);
    addBox(g, 0.45, 0.09, d - 0.4, '#d97706', -hw + 0.18, tierY, 0);
    addBox(g, 0.45, 0.09, d - 0.4, '#d97706', hw - 0.18, tierY, 0);
  }

  // Мини-кран / подъёмник на верхнем ярусе
  const hoistPivot = new THREE.Group();
  hoistPivot.position.set(-hw * 0.45, h - 0.25, -hd * 0.35);
  addBox(hoistPivot, 0.18, 0.75, 0.18, '#ffb800', 0, 0, 0);
  addBox(hoistPivot, 1.85, 0.14, 0.16, '#ffb800', 0.8, 0.65, 0);
  const hoistLoad = new THREE.Group();
  hoistLoad.position.set(1.55, 0.15, 0);
  addBox(hoistLoad, 0.05, 0.65, 0.05, '#cbd5e1', 0, 0, 0);
  addBox(hoistLoad, 0.65, 0.38, 0.55, '#475569', 0, -0.38, 0);
  hoistPivot.add(hoistLoad);
  g.add(hoistPivot);

  // Сигнальный маячок стройки
  const warnBeacon = new THREE.Group();
  warnBeacon.position.set(hw - 0.2, h + 0.15, hd - 0.2);
  addBox(warnBeacon, 0.34, 0.26, 0.22, '#ffb800', 0, 0, 0);
  g.add(warnBeacon);

  // Два рабочих в касках (один на нижнем ярусе, второй с анимированным молотком на лесах)
  addStaffWorkerFigure(g, -hw * 0.5, hd + 0.38, '#ffb800', Math.PI);
  const builderPivot = new THREE.Group();
  builderPivot.position.set(hw * 0.4, 1.62, hd - 0.18);
  addStaffWorkerFigure(builderPivot, 0, 0, '#ffb800', Math.PI);
  const hammerArm = addBox(builderPivot, 0.12, 0.12, 0.46, '#e2e8f0', 0.25, 0.92, -0.18);
  g.add(builderPivot);

  // Пыль стройки
  const dustMesh = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.45, 0),
    getLambertMat('#cbd5e1', { transparent: true, opacity: 0.45 })
  );
  dustMesh.position.set(0, 1.0, 0);
  g.add(dustMesh);

  parent.add(g);
  constructionAnimators.push({
    zoneId,
    phase: Math.random() * Math.PI * 2,
    hoistPivot,
    hoistLoad,
    warnBeacon,
    hammerArm,
    dustMesh
  });
}

function rebuildStaticEnvironment() {
  if (!scene) return;
  if (worldStaticGroup) scene.remove(worldStaticGroup);
  lampBulbs.length = 0;

  worldStaticGroup = new THREE.Group();
  const state = getState();

  // 1. Тёмно-графитовый асфальт территории таксопарка с янтарным контуром периметра
  addBox(worldStaticGroup, 39.2, 0.07, 25.6, '#ffb800', 0, 0, -2.5, { castShadow: false });
  addBox(worldStaticGroup, 38.6, 0.08, 25.0, '#22262e', 0, 0, -2.5, { castShadow: false });

  // 2. Городской проспект (Z = 14.2)
  addBox(worldStaticGroup, 150, 0.08, 8.8, '#1b1f26', 0, 0, 14.2, { castShadow: false });
  addBox(worldStaticGroup, 4.8, 0.085, 4.2, '#22262e', -6.5, 0, 10.6, { castShadow: false });
  addBox(worldStaticGroup, 4.8, 0.085, 4.2, '#22262e', 8.5, 0, 10.6, { castShadow: false });

  // Городские гранитные тротуары
  addBox(worldStaticGroup, 58, 0.2, 1.4, '#525b69', -38, 0.02, 9.6, { castShadow: false });
  addBox(worldStaticGroup, 10.2, 0.2, 1.4, '#525b69', 1.0, 0.02, 9.6, { castShadow: false });
  addBox(worldStaticGroup, 58, 0.2, 1.4, '#525b69', 40, 0.02, 9.6, { castShadow: false });

  for (let rx = -60; rx <= 60; rx += 5.5) {
    addGroundPlane(worldStaticGroup, 2.6, 0.2, '#e2e8f0', rx, 0.095, 14.2);
  }
  // Выделенная полоса общественного транспорта и такси (А-полоса с жёлтой линией!)
  addGroundPlane(worldStaticGroup, 130, 0.14, '#ffb800', 0, 0.094, 11.4);

  // Фирменные жёлтые направляющие стрелки по двору таксопарка
  addRoadArrow(worldStaticGroup, -6.5, 9.2, 0, '#ffb800');
  addRoadArrow(worldStaticGroup, -6.5, 4.6, 0, '#ffb800');
  addRoadArrow(worldStaticGroup, 8.5, 5.2, Math.PI, '#ffb800');
  addRoadArrow(worldStaticGroup, 8.5, 9.4, Math.PI, '#ffb800');
  addRoadArrow(worldStaticGroup, -11.0, 3.6, Math.PI / 2, '#94a3b8');
  addRoadArrow(worldStaticGroup, 11.2, 3.6, -Math.PI / 2, '#94a3b8');

  // 3. Современный модульный КПП таксопарка со шлагбаумом
  const gateX = -3.1;
  const gateZ = 8.4;
  addBox(worldStaticGroup, 2.9, 2.35, 2.1, '#181b22', gateX, 0.08, gateZ);
  addBox(worldStaticGroup, 3.25, 0.32, 2.45, '#ffb800', gateX, 2.43, gateZ);
  addBox(worldStaticGroup, 1.9, 0.9, 0.08, '#38bdf8', gateX, 1.1, gateZ + 1.04);
  addSignBoard(worldStaticGroup, L('КПП ТАКСОПАРКА', 'TAXI DISPATCH'), 3.1, 0.56, '#14161b', '#ffb800', gateX, 2.75, gateZ + 1.25);

  addBox(worldStaticGroup, 0.38, 1.15, 0.38, '#ffb800', -4.5, 0.08, 9.2);
  barrierArmPivot = new THREE.Group();
  barrierArmPivot.position.set(-4.5, 1.1, 9.2);
  addBox(barrierArmPivot, 3.4, 0.14, 0.14, '#181b22', -1.7, -0.07, 0);
  addBox(barrierArmPivot, 0.75, 0.15, 0.15, '#ffb800', -0.9, -0.07, 0);
  addBox(barrierArmPivot, 0.75, 0.15, 0.15, '#ffb800', -2.4, -0.07, 0);
  worldStaticGroup.add(barrierArmPivot);

  // 4. Через дорогу — современный городской сквер и стеклянная остановка такси/транспорта (никаких красных ларьков!)
  addBox(worldStaticGroup, 22.0, 0.14, 6.2, '#475569', -2.0, 0.02, 21.8, { castShadow: false });
  // Стеклянный павильон городской остановки такси
  addBox(worldStaticGroup, 5.4, 2.3, 0.14, '#38bdf8', -5.5, 0.16, 20.6);
  addBox(worldStaticGroup, 5.8, 0.22, 2.1, '#181b22', -5.5, 2.46, 19.9);
  addBox(worldStaticGroup, 5.85, 0.08, 0.12, '#10b981', -5.5, 2.58, 18.88); // изумрудная полоса «Такси Сити»
  addBox(worldStaticGroup, 3.6, 0.45, 0.55, '#92400e', -5.5, 0.16, 20.1); // скамья ожидания
  // Городские скамейки и газонные клумбы сквера
  addBox(worldStaticGroup, 4.2, 0.25, 3.2, '#3f6212', 4.2, 0.14, 22.2);
  addUrbanTree(worldStaticGroup, 4.2, 22.2, 0.95, state.gameTime.seasonIndex);
  addUrbanTree(worldStaticGroup, -11.2, 22.4, 0.9, state.gameTime.seasonIndex);

  // 5. Современные LED-мачты освещения
  const lampPositions = [
    [-19, 9.6, 0], [-10, 9.6, 0], [4.2, 9.6, 0], [16, 9.6, 0],
    [-17.5, -1.5, Math.PI / 2], [18.5, -2.5, -Math.PI / 2]
  ];
  for (const [lx, lz, lyaw] of lampPositions) {
    const lg = new THREE.Group();
    lg.position.set(lx, 0, lz);
    lg.rotation.y = lyaw;
    addBox(lg, 0.16, 4.4, 0.16, '#1e222b', 0, 0, 0);
    addBox(lg, 0.18, 0.12, 1.25, '#2d3340', 0, 4.35, 0.5);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.5), new THREE.MeshBasicMaterial({ color: 0xffe58f }));
    bulb.position.set(0, 4.3, 0.92);
    lg.add(bulb);
    lampBulbs.push(bulb);
    worldStaticGroup.add(lg);
  }

  // 6. Городское озеленение по периметру
  const treeCoords = [
    [-25, -14, 1.1], [-18, -18, 0.95], [-8, -19, 1.15], [3, -19, 1.0],
    [14, -18, 1.08], [23, -13, 1.0], [25, -3, 0.9], [24, 5, 1.05],
    [-26, -4, 1.0], [-29, 4, 1.1]
  ];
  for (const [tx, tz, sc] of treeCoords) {
    addUrbanTree(worldStaticGroup, tx, tz, sc, state.gameTime.seasonIndex);
  }

  scene.add(worldStaticGroup);
}

function rebuildDynamicZones() {
  if (!scene) return;
  if (dynamicZonesGroup) scene.remove(dynamicZonesGroup);
  clickablePickTargets.length = 0;
  spinningBeacons.length = 0;
  constructionAnimators.length = 0;
  radarDishMesh = null;

  dynamicZonesGroup = new THREE.Group();

  // --- A. ФИРМЕННЫЙ ГРАФИТОВО-ЯНТАРНЫЙ НАВЕС ТАКСОПАРКА (3..14 мест) ---
  // Межстоечные промежутки парковки ровно между местами [-9.95, -7.45, -4.95, -2.45, 0.05, 2.55, 5.05, 7.55, 10.05]
  // Стойки ставим строго за линией стопа (z = -1.25 и z = -5.35), чтобы никогда не мешать машинам!
  const canopyLvl = Math.max(1, getZoneLevel('parking_canopy'));
  const baysCount = CONFIG.ZONES.parking_canopy.baysByLevel[canopyLvl] || 3;

  for (let i = 0; i < baysCount; i += 1) {
    const bp = PARKING_BAYS[i];
    if (!bp) continue;
    addGroundPlane(dynamicZonesGroup, 0.1, 3.1, '#ffb800', bp.x - 1.1, 0.092, bp.z);
    addGroundPlane(dynamicZonesGroup, 0.1, 3.1, '#ffb800', bp.x + 1.1, 0.092, bp.z);
    addGroundPlane(dynamicZonesGroup, 2.3, 0.12, '#10b981', bp.x, 0.092, bp.z - 1.5);
  }

  const frontSpanW = canopyLvl === 1 ? 8.2 : canopyLvl <= 3 ? 15.8 : 20.8;
  const frontCenterX = canopyLvl === 1 ? -3.7 : 0.05;
  const frontPillarXs =
    canopyLvl === 1
      ? [-7.45, -4.95, -2.45, 0.05]
      : canopyLvl <= 3
        ? [-7.45, -2.45, 2.55, 7.55]
        : [-9.95, -4.95, 0.05, 5.05, 10.05];

  for (const px of frontPillarXs) {
    addBox(dynamicZonesGroup, 0.24, 3.35, 0.24, '#2d3340', px, 0.08, -1.25);
    addBox(dynamicZonesGroup, 0.28, 0.48, 0.28, '#ffb800', px, 0.12, -1.25);
    addBox(dynamicZonesGroup, 0.22, 0.24, 3.9, '#2d3340', px, 3.22, 0.55);
  }
  const roof1 = addBox(dynamicZonesGroup, frontSpanW, 0.38, 4.1, '#181b22', frontCenterX, 3.38, 0.5);
  addBox(dynamicZonesGroup, frontSpanW + 0.14, 0.18, 4.2, '#ffb800', frontCenterX, 3.76, 0.5);
  addSignBoard(
    dynamicZonesGroup,
    `${L('ТЕРМИНАЛ ТАКСИ', 'TAXI TERMINAL')} • ${baysCount}`,
    Math.min(11.5, Math.max(5.2, frontSpanW * 0.72)),
    0.64,
    '#14161b',
    '#ffb800',
    frontCenterX,
    3.82,
    2.62
  );
  clickablePickTargets.push({ mesh: roof1, kind: 'zone', zoneId: 'parking_canopy' });

  if (canopyLvl >= 3) {
    const backSpanW = 15.8;
    const backCenterX = 0.05;
    for (const px of [-7.45, -2.45, 2.55, 7.55]) {
      addBox(dynamicZonesGroup, 0.24, 3.35, 0.24, '#2d3340', px, 0.08, -5.35);
      addBox(dynamicZonesGroup, 0.28, 0.44, 0.28, '#ffb800', px, 0.12, -5.35);
      addBox(dynamicZonesGroup, 0.20, 0.22, 3.7, '#2d3340', px, 3.22, -3.6);
    }
    addBox(dynamicZonesGroup, backSpanW, 0.36, 3.8, '#181b22', backCenterX, 3.38, -3.6);
    addBox(dynamicZonesGroup, backSpanW + 0.1, 0.14, 3.9, '#ffb800', backCenterX, 3.74, -3.6);
  }

  // --- B. ТОПЛИВНО-ЭНЕРГЕТИЧЕСКИЙ МОДУЛЬ ПАРКА (ТРК + EV) ---
  const fuelLvl = Math.max(1, getZoneLevel('fuel_station'));
  const fuelGrp = new THREE.Group();
  const fuelPad = addBox(fuelGrp, 7.6, 0.06, 9.2, '#1c2028', -13.0, 0.06, -4.8, { castShadow: false });
  clickablePickTargets.push({ mesh: fuelPad, kind: 'bay', zoneId: 'fuel_station' });

  const pumpSpots = [[-15.5, -3.2]];
  if (fuelLvl >= 2) pumpSpots.push([-12.7, -3.2]);
  for (const [px, pz] of pumpSpots) {
    addBox(fuelGrp, 0.9, 0.18, 2.4, '#3a414e', px, 0.1, pz);
    const pumpMesh = addBox(fuelGrp, 0.55, 1.55, 0.75, '#181b22', px, 0.28, pz);
    addBox(fuelGrp, 0.58, 0.42, 0.78, '#ffb800', px, 1.42, pz);
    clickablePickTargets.push({ mesh: pumpMesh, kind: 'bay', zoneId: 'fuel_station' });
  }

  const tankCount = fuelLvl === 1 ? 1 : fuelLvl === 2 ? 3 : 4;
  for (let t = 0; t < tankCount; t += 1) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.6, 12), getLambertMat('#2d3340'));
    cyl.rotation.z = Math.PI / 2;
    cyl.position.set(-14.8 + (t % 2) * 3.1, 0.78, -8.5 - Math.floor(t / 2) * 1.5);
    cyl.castShadow = true;
    fuelGrp.add(cyl);
  }

  if (fuelLvl >= 2) {
    addBox(fuelGrp, 0.26, 3.5, 0.26, '#2d3340', -15.8, 0.1, -3.2);
    addBox(fuelGrp, 0.26, 3.5, 0.26, '#2d3340', -10.2, 0.1, -3.2);
    const fRoof = addBox(fuelGrp, 7.2, 0.42, 5.4, '#181b22', -13.0, 3.55, -4.2);
    addBox(fuelGrp, 7.3, 0.12, 5.5, '#10b981', -13.0, 3.97, -4.2);
    addSignBoard(fuelGrp, L('АЗС И ЗАРЯД EV', 'TAXI FUEL & EV'), 6.6, 0.66, '#14161b', '#10b981', -13.0, 4.02, -1.48);
    clickablePickTargets.push({ mesh: fRoof, kind: 'bay', zoneId: 'fuel_station' });
  } else {
    addBox(fuelGrp, 0.18, 2.65, 0.18, '#2d3340', -15.5, 0.1, -1.8);
    addSignBoard(fuelGrp, L('АЗС И EV', 'FUEL & EV'), 3.2, 0.58, '#14161b', '#10b981', -14.2, 2.75, -1.75);
  }

  if (fuelLvl >= 3) {
    addGroundPlane(fuelGrp, 2.2, 3.0, '#065f46', -14.2, 0.13, -7.2);
    addBox(fuelGrp, 0.52, 1.7, 0.46, '#10b981', -15.6, 0.12, -7.2);
  }

  if (isStationBroken('fuel_station')) {
    addBox(fuelGrp, 0.6, 0.7, 0.6, '#ef4444', -13.0, 0.1, -0.6);
    addBox(fuelGrp, 0.5, 0.5, 0.5, '#ef4444', -15.5, 2.1, -3.2);
  }

  if (getStaffLevel('fueler') >= 1) {
    addStaffWorkerFigure(fuelGrp, -15.5, -1.8, '#10b981', 0.4);
  }
  dynamicZonesGroup.add(fuelGrp);

  // --- C. ДЕТЕЙЛИНГ-МОЙКА ТАКСОПАРКА (графит + бирюзовое стекло) ---
  const washLvl = Math.max(1, getZoneLevel('car_wash'));
  const washGrp = new THREE.Group();
  const washPad = addBox(washGrp, 6.8, 0.06, 6.2, '#1c232d', 14.8, 0.06, 0.6, { castShadow: false });
  clickablePickTargets.push({ mesh: washPad, kind: 'bay', zoneId: 'car_wash' });

  if (washLvl === 1) {
    addBox(washGrp, 0.24, 2.8, 0.24, '#181b22', 12.2, 0.1, 0.6);
    addBox(washGrp, 0.24, 2.8, 0.24, '#181b22', 15.0, 0.1, 0.6);
    const arch = addBox(washGrp, 3.1, 0.3, 0.34, '#38bdf8', 13.6, 2.85, 0.6);
    addSignBoard(washGrp, L('АВТОМОЙКА', 'CAR WASH'), 3.4, 0.58, '#14161b', '#38bdf8', 13.6, 3.45, 0.76);
    clickablePickTargets.push({ mesh: arch, kind: 'bay', zoneId: 'car_wash' });
  } else {
    const tunW = washLvl >= 3 ? 6.4 : 3.8;
    const tunX = washLvl >= 3 ? 15.1 : 13.6;
    addBox(washGrp, 0.32, 3.1, 5.4, '#181b22', tunX - tunW * 0.5, 0.1, 0.6);
    addBox(washGrp, 0.32, 3.1, 5.4, '#181b22', tunX + tunW * 0.5, 0.1, 0.6);
    const wRoof = addBox(washGrp, tunW + 0.5, 0.48, 5.6, '#1e2430', tunX, 3.15, 0.6);
    addBox(washGrp, tunW + 0.56, 0.14, 5.66, '#38bdf8', tunX, 3.63, 0.6);
    addSignBoard(washGrp, L('АКВА-БОКС ТАКСИ', 'TAXI AQUA-WASH'), Math.max(4.4, tunW), 0.64, '#14161b', '#38bdf8', tunX, 3.65, 3.42);
    clickablePickTargets.push({ mesh: wRoof, kind: 'bay', zoneId: 'car_wash' });
  }

  if (isStationBroken('car_wash')) {
    addBox(washGrp, 0.6, 0.7, 0.6, '#ef4444', 13.6, 0.1, 3.1);
    addBox(washGrp, 0.5, 0.5, 0.5, '#ef4444', 13.6, 3.3, 0.6);
  }

  if (getStaffLevel('washer') >= 1) {
    addStaffWorkerFigure(washGrp, 11.9, 2.2, '#38bdf8', -0.5);
  }
  dynamicZonesGroup.add(washGrp);

  // --- D. РЕМОНТНЫЙ ЦЕХ И ШИНОМОНТАЖ (графит + янтарный кант) ---
  const wsLvl = Math.max(1, getZoneLevel('workshop'));
  const wsGrp = new THREE.Group();
  const wsPad = addBox(wsGrp, 7.6, 0.06, 6.4, '#1d2129', 13.4, 0.06, -8.5, { castShadow: false });
  clickablePickTargets.push({ mesh: wsPad, kind: 'bay', zoneId: 'workshop' });

  addBox(wsGrp, 0.65, 0.9, 0.65, '#111318', 9.9, 0.1, -6.5);
  addBox(wsGrp, 0.65, 0.6, 0.65, '#111318', 10.7, 0.1, -6.5);

  if (wsLvl === 1) {
    addBox(wsGrp, 0.24, 2.55, 0.24, '#ffb800', 10.6, 0.1, -8.2);
    addBox(wsGrp, 0.24, 2.55, 0.24, '#ffb800', 13.4, 0.1, -8.2);
    addBox(wsGrp, 3.2, 0.24, 0.28, '#181b22', 12.0, 2.55, -8.2);
    addBox(wsGrp, 1.2, 1.2, 0.55, '#262b36', 14.5, 0.1, -9.8);
    addSignBoard(wsGrp, L('СТО И ШИНЫ', 'WORKSHOP'), 3.4, 0.58, '#14161b', '#ffb800', 12.0, 3.0, -8.06);
  } else {
    const garBody = addBox(wsGrp, 7.2, 3.2, 5.2, '#181b22', 13.4, 0.1, -9.2);
    addBox(wsGrp, 7.5, 0.45, 5.5, '#262b36', 13.4, 3.3, -9.2);
    addBox(wsGrp, 7.56, 0.16, 5.56, '#ffb800', 13.4, 3.75, -9.2);
    addBox(wsGrp, 2.5, 2.4, 0.12, '#0b0d11', 11.8, 0.12, -6.58);
    addBox(wsGrp, 2.5, 2.4, 0.12, '#0b0d11', 15.0, 0.12, -6.58);
    addSignBoard(wsGrp, L('ТЕХЦЕНТР ПАРКА', 'FLEET WORKSHOP'), 6.4, 0.64, '#14161b', '#ffb800', 13.4, 3.78, -6.42);
    clickablePickTargets.push({ mesh: garBody, kind: 'bay', zoneId: 'workshop' });
  }

  if (isStationBroken('workshop')) {
    addBox(wsGrp, 0.6, 0.7, 0.6, '#ef4444', 12.0, 0.1, -5.8);
    addBox(wsGrp, 0.5, 0.5, 0.5, '#ef4444', 13.4, 2.8, -6.5);
  }

  if (getStaffLevel('mechanic') >= 1) {
    addStaffWorkerFigure(wsGrp, 10.2, -5.8, '#ffb800', 0.2);
  }
  dynamicZonesGroup.add(wsGrp);

  // --- E. 4 ГОРОДСКИХ РЕЗЕРВНЫХ УЧАСТКА ---

  const cafeLvl = getZoneLevel('driver_cafe');
  if (cafeLvl <= 0) {
    buildUrbanConstructionPad(dynamicZonesGroup, -3.8, -10.5, 7.4, 5.2, 'driver_cafe');
  } else {
    const cg = new THREE.Group();
    const cBody = addBox(cg, 4.6, 2.5, 3.4, '#1e222b', -4.8, 0.1, -10.8);
    addBox(cg, 4.9, 0.35, 3.8, '#ffb800', -4.8, 2.6, -10.8);
    addBox(cg, 2.2, 1.15, 0.1, '#fde68a', -4.8, 1.0, -9.06);
    addSignBoard(cg, L('КАФЕ И ОТДЫХ', 'DRIVER CAFE'), 4.6, 0.6, '#14161b', '#ffb800', -4.8, 3.05, -8.86);
    addBox(cg, 1.3, 0.65, 1.1, '#334155', -1.4, 0.1, -10.2);
    if (cafeLvl >= 2) addBox(cg, 1.3, 0.65, 1.1, '#334155', -1.4, 0.1, -11.8);
    clickablePickTargets.push({ mesh: cBody, kind: 'zone', zoneId: 'driver_cafe' });
    dynamicZonesGroup.add(cg);
  }

  const hubLvl = getZoneLevel('dispatch_hub');
  if (hubLvl <= 0) {
    buildUrbanConstructionPad(dynamicZonesGroup, 4.4, -10.5, 7.2, 5.2, 'dispatch_hub');
  } else {
    const hg = new THREE.Group();
    const hFloors = 2.9 + (hubLvl - 1) * 0.85;
    const hBody = addBox(hg, 5.6, hFloors, 3.8, '#14171f', 4.4, 0.1, -10.6);
    addBox(hg, 5.8, 0.28, 4.0, '#10b981', 4.4, hFloors + 0.1, -10.6);
    addBox(hg, 4.6, hFloors * 0.55, 0.1, '#38bdf8', 4.4, hFloors * 0.35, -8.66);
    addSignBoard(hg, `IT-ДИСПЕТЧЕР ${'★'.repeat(hubLvl)}`, 5.2, 0.62, '#14161b', '#10b981', 4.4, hFloors + 0.45, -8.58);

    radarDishMesh = new THREE.Group();
    radarDishMesh.position.set(5.6, hFloors + 0.45, -10.6);
    addBox(radarDishMesh, 0.18, 0.7, 0.18, '#cbd5e1', 0, 0, 0);
    addBox(radarDishMesh, 1.1, 0.45, 0.16, '#ffb800', 0, 0.65, 0);
    hg.add(radarDishMesh);

    if (getStaffLevel('dispatcher') >= 1) {
      addStaffWorkerFigure(hg, 2.2, -8.1, '#10b981', 0);
    }
    clickablePickTargets.push({ mesh: hBody, kind: 'zone', zoneId: 'dispatch_hub' });
    dynamicZonesGroup.add(hg);
  }

  const depLvl = getZoneLevel('logistics_depot');
  if (depLvl <= 0) {
    buildUrbanConstructionPad(dynamicZonesGroup, -13.0, -12.6, 8.2, 4.4, 'logistics_depot');
  } else {
    const dg = new THREE.Group();
    const dBody = addBox(dg, 4.6, 2.7, 3.6, '#1e222b', -14.6, 0.1, -12.6);
    addBox(dg, 4.9, 0.28, 3.9, '#ffb800', -14.6, 2.8, -12.6);
    addSignBoard(dg, L('СКЛАД И СЭС', 'DEPOT & SOLAR'), 4.5, 0.58, '#14161b', '#ffb800', -14.6, 3.02, -10.65);
    for (let s = 0; s < depLvl + 1; s += 1) {
      const panel = addBox(dg, 1.5, 0.1, 2.2, '#0284c7', -11.4 + (s % 2) * 1.8, 0.85, -11.8 - Math.floor(s / 2) * 1.9);
      panel.rotation.x = 0.42;
    }
    clickablePickTargets.push({ mesh: dBody, kind: 'zone', zoneId: 'logistics_depot' });
    dynamicZonesGroup.add(dg);
  }

  // Промо-стела таксопарка с вращающимися светящимися плафонами-шашечками у шоссе
  const promoLvl = getZoneLevel('promo_plaza');
  if (promoLvl <= 0) {
    buildUrbanConstructionPad(dynamicZonesGroup, -24.5, 6.2, 9.2, 4.4, 'promo_plaza');
  } else {
    const pg = new THREE.Group();
    addBox(pg, 10.5, 0.12, 4.2, '#282d38', -25.0, 0.05, 6.8, { castShadow: false });

    const totem = addBox(pg, 2.1, 5.0, 0.56, '#14161b', -19.4, 0.1, 7.5);
    addSignBoard(pg, 'TAXI 24/7', 2.0, 0.68, '#14161b', '#ffb800', -19.4, 4.25, 7.82);
    addSignBoard(pg, 'ECO / EV', 2.0, 0.58, '#052e16', '#10b981', -19.4, 3.35, 7.82);
    addSignBoard(pg, 'VIP LINE', 2.0, 0.58, '#082f49', '#38bdf8', -19.4, 2.5, 7.82);
    clickablePickTargets.push({ mesh: totem, kind: 'zone', zoneId: 'promo_plaza' });

    const count = Math.min(3, promoLvl);
    for (let i = 0; i < count; i += 1) {
      const px = -22.6 - i * 2.8;
      addBox(pg, 0.24, 3.0, 0.24, '#2d3340', px, 0.12, 7.2);
      const beacon = new THREE.Group();
      beacon.position.set(px, 3.25, 7.2);
      addBox(beacon, 1.15, 0.48, 0.55, '#ffb800', 0, 0, 0);
      addBox(beacon, 0.35, 0.50, 0.57, '#14161b', 0, 0, 0);
      pg.add(beacon);
      spinningBeacons.push({ beacon, speed: 1.4 + i * 0.25 });
    }
    dynamicZonesGroup.add(pg);
  }

  // --- F. СТРОИТЕЛЬНЫЕ ЛЕСА И АНИМАЦИЯ ДЛЯ ВСЕХ АКТИВНЫХ СТРОЕК ---
  const zonesNow = getState().zones;
  for (const z of Object.values(zonesNow)) {
    if (z.isConstructing) {
      addConstructionScaffolding(dynamicZonesGroup, z.id, getZoneScaffoldBounds(z.id));
    }
  }

  scene.add(dynamicZonesGroup);
}

function createTaxiMeshGroup(bodyHex, isTaxi = true, isEv = false) {
  const g = new THREE.Group();
  const bodyMesh = addBox(g, 1.48, 0.52, 3.05, bodyHex, 0, 0.24, 0);
  addBox(g, 1.24, 0.44, 1.65, '#14171f', 0, 0.76, -0.1);
  addBox(g, 1.18, 0.06, 1.5, bodyHex, 0, 1.2, -0.1);

  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.20, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = getLambertMat('#0b0d11');
  for (const [wx, wy, wz] of [
    [-0.75, 0.23, 0.95], [0.75, 0.23, 0.95],
    [-0.75, 0.23, -0.95], [0.75, 0.23, -0.95]
  ]) {
    const wMesh = new THREE.Mesh(wheelGeo, wheelMat);
    wMesh.position.set(wx, wy, wz);
    g.add(wMesh);
    wheels.push(wMesh);
  }

  if (isTaxi) {
    const checkerHex = isEv ? '#10b981' : '#ffb800';
    addBox(g, 0.52, 0.18, 0.24, checkerHex, 0, 1.26, 0.05);
  }

  const headMat = new THREE.MeshBasicMaterial({ color: isEv ? 0xa7f3d0 : 0xffe58f });
  const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.06), headMat);
  const h2 = h1.clone();
  h1.position.set(-0.48, 0.5, -1.54);
  h2.position.set(0.48, 0.5, -1.54);
  g.add(h1, h2);

  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), tailMat);
  const t2 = t1.clone();
  t1.position.set(-0.48, 0.52, 1.54);
  t2.position.set(0.48, 0.52, 1.54);
  g.add(t1, t2);

  const smoke = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.38, 0),
    getLambertMat('#94a3b8', { transparent: true, opacity: 0.75 })
  );
  smoke.position.set(0, 1.3, -1.0);
  smoke.visible = false;
  g.add(smoke);

  return { group: g, bodyMesh, wheels, headlights: [h1, h2], smoke };
}

function createSupplyTruckGroup(isTanker = true) {
  const g = new THREE.Group();
  addBox(g, 1.85, 1.65, 1.65, '#181b22', 0, 0.28, -2.0);
  addBox(g, 1.88, 0.26, 1.68, '#ffb800', 0, 0.65, -2.0);
  addBox(g, 1.65, 0.65, 0.1, '#38bdf8', 0, 1.15, -2.84);

  if (isTanker) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 4.1, 14), getLambertMat('#e2e8f0'));
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 1.28, 0.95);
    tank.castShadow = true;
    g.add(tank);
    addBox(g, 1.9, 0.22, 4.0, '#ffb800', 0, 1.22, 0.95);
  } else {
    addBox(g, 1.95, 2.05, 4.1, '#262b36', 0, 0.35, 0.95);
    addBox(g, 1.98, 0.3, 4.12, '#10b981', 0, 1.4, 0.95);
  }

  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.24, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = getLambertMat('#0b0d11');
  for (const wz of [-2.0, 0.1, 2.1]) {
    for (const wx of [-0.92, 0.92]) {
      const wMesh = new THREE.Mesh(wheelGeo, wheelMat);
      wMesh.position.set(wx, 0.28, wz);
      g.add(wMesh);
      wheels.push(wMesh);
    }
  }
  return { group: g, wheels };
}

function getPaintHexForCar(car) {
  if (isElectricCar(car)) return '#10b981';
  if (car.class === 'business') return '#181b22';
  if (car.class === 'comfort') return '#f4f5f7';
  return '#ffb800';
}

function angleDiff(a, b) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function lerpAngle(a, b, t) {
  return a + angleDiff(a, b) * clamp(t, 0, 1);
}

// Строит плавный маршрут по проездам двора (основная магистраль двора Z = 5.2) без срезания сквозь здания
function buildYardWaypoints(fromX, fromZ, toX, toZ, finalYaw = null) {
  const raw = [];
  const laneZ = 5.2;

  // Если машина ещё на шоссе — сначала заводим её по А-полосе (Z = 12.8) через левые ворота КПП (-6.5, 5.2)
  let startX = fromX;
  let startZ = fromZ;
  if (startZ > 9.5) {
    if (Math.abs(startX + 6.5) > 1.0 || startZ > 14.0) {
      raw.push({ x: -6.5, z: 12.8 });
    }
    raw.push({ x: -6.5, z: laneZ });
    startX = -6.5;
    startZ = laneZ;
  }

  if (Math.hypot(toX - startX, toZ - startZ) < 0.45 && raw.length === 0) {
    return [{ x: toX, z: toZ, finalYaw }];
  }

  // Выезд из глубоких зон (2-й ряд навеса или цех СТО) на главную линию двора
  if (Math.abs(toX - startX) > 0.9 || Math.abs(toZ - startZ) > 0.9) {
    if (startZ < -2.0 && startX > 8.5) {
      raw.push({ x: 9.6, z: -5.2 });
      raw.push({ x: 9.6, z: laneZ });
    } else if (startZ < -2.0 && Math.abs(startX) <= 8.5) {
      raw.push({ x: startX, z: -1.6 });
      raw.push({ x: -9.8, z: -1.6 });
      raw.push({ x: -9.8, z: laneZ });
    } else if (Math.abs(startZ - laneZ) > 0.9) {
      raw.push({ x: startX, z: laneZ });
    }

    // Проезд вдоль главной линии двора к нужному сектору
    if (toZ < -2.0 && toX > 8.5) {
      raw.push({ x: 9.6, z: laneZ });
      raw.push({ x: 9.6, z: -5.2 });
      raw.push({ x: toX, z: -5.2 });
    } else if (toZ < -2.0 && Math.abs(toX) <= 8.5) {
      raw.push({ x: -9.8, z: laneZ });
      raw.push({ x: -9.8, z: -1.6 });
      raw.push({ x: toX, z: -1.6 });
    } else {
      raw.push({ x: toX, z: laneZ });
    }
  }

  raw.push({ x: toX, z: toZ, finalYaw });

  const pts = [];
  for (const pt of raw) {
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.z - prev.z) < 0.25) {
      pts[pts.length - 1] = pt;
    } else {
      pts.push(pt);
    }
  }
  return pts;
}

// shortcut: машины не уступают друг другу внутри проезда Z=5.2; добавить дистанцию в очереди при парке >16 авто
// Плавное движение автомобиля по точкам маршрута с разбиением больших dt при 4× ускорении времени
function stepVehicleKinematics(actor, totalDtSec) {
  if (totalDtSec <= 0 || !actor.waypoints || actor.waypoints.length === 0) {
    actor.speed = 0;
    return false;
  }

  let movedAny = false;
  let remaining = totalDtSec;
  while (remaining > 0.0001 && actor.waypoints.length > 0) {
    const dtSec = Math.min(0.04, remaining);
    remaining -= dtSec;

    // Сглаживание поворотов: переключаемся на следующую промежуточную точку заранее за 1.45 м
    while (actor.waypoints.length > 1) {
      const wp0 = actor.waypoints[0];
      if (Math.hypot(wp0.x - actor.x, wp0.z - actor.z) < 1.45) {
        actor.waypoints.shift();
      } else {
        break;
      }
    }

    const wp = actor.waypoints[0];
    const dx = wp.x - actor.x;
    const dz = wp.z - actor.z;
    const dist = Math.hypot(dx, dz);
    const isFinal = actor.waypoints.length === 1;

    if (isFinal && dist < 0.05) {
      actor.x = wp.x;
      actor.z = wp.z;
      actor.speed = 0;
      if (typeof wp.finalYaw === 'number') {
        actor.yaw = lerpAngle(actor.yaw, wp.finalYaw, 1 - Math.exp(-10 * dtSec));
        if (Math.abs(angleDiff(actor.yaw, wp.finalYaw)) < 0.02) {
          actor.yaw = wp.finalYaw;
          actor.waypoints.length = 0;
        }
      } else {
        actor.waypoints.length = 0;
      }
      break;
    }

    const targetYaw = Math.atan2(-dx, -dz);
    const turnDelta = Math.abs(angleDiff(actor.yaw, targetYaw));
    const onHighway = actor.z > 10.5 && wp.z > 10.5;

    let desiredSpeed = onHighway ? 14.2 : 8.8;
    if (turnDelta > 0.35 && !isFinal) {
      desiredSpeed *= clamp(1 - turnDelta * 0.28, 0.42, 0.85);
    }
    if (isFinal && wp.stopAtEnd !== false) {
      desiredSpeed = Math.min(desiredSpeed, clamp(dist * 3.6, 0.45, desiredSpeed));
    }

    actor.speed += (desiredSpeed - actor.speed) * (1 - Math.exp(-7.5 * dtSec));
    const steerRate = isFinal && dist < 1.4 ? 13.0 : 9.5;
    actor.yaw = lerpAngle(actor.yaw, targetYaw, 1 - Math.exp(-steerRate * dtSec));

    const stepDist = Math.min(dist, actor.speed * dtSec);
    const fwdX = -Math.sin(actor.yaw);
    const fwdZ = -Math.cos(actor.yaw);
    const dirX = dx / Math.max(0.0001, dist);
    const dirZ = dz / Math.max(0.0001, dist);
    const turnBlend = turnDelta > 0.9 ? clamp((turnDelta - 0.9) / 1.2, 0, 0.75) : 0;
    const arrivalBlend = isFinal && dist < 1.2 ? clamp(1 - dist / 1.2, 0, 1) : 0;
    const directBlend = Math.max(turnBlend, arrivalBlend);

    const moveX = fwdX * (1 - directBlend) + dirX * directBlend;
    const moveZ = fwdZ * (1 - directBlend) + dirZ * directBlend;
    const norm = Math.hypot(moveX, moveZ) || 1;

    actor.x += (moveX / norm) * stepDist;
    actor.z += (moveZ / norm) * stepDist;

    if (actor.wheels) {
      const spin = stepDist / 0.23;
      for (const w of actor.wheels) {
        w.rotation.x -= spin;
      }
    }
    if (stepDist > 0.001) movedAny = true;
  }
  return movedAny;
}

function updateFleetActors(state, simDtSec, streetLightsOn) {
  const activeIds = new Set(state.cars.map((c) => c.id));
  for (const [id, actor] of taxiActors.entries()) {
    if (!activeIds.has(id)) {
      scene.remove(actor.group);
      taxiActors.delete(id);
    }
  }

  for (let i = 0; i < state.cars.length; i += 1) {
    const car = state.cars[i];
    const paint = getPaintHexForCar(car);
    const homeBay = PARKING_BAYS[i % PARKING_BAYS.length];
    let actor = taxiActors.get(car.id);

    if (!actor || actor.lastPaint !== paint) {
      const baySpawn =
        !actor &&
        (car.status === 'awaiting_manual' || car.status === 'in_service' || car.status === 'in_repair') &&
        car.serviceTask?.arrivedAtBay;
      const baySpot = baySpawn
        ? (SERVICE_BAY_SPOTS[car.serviceTask.zoneId] || SERVICE_BAY_SPOTS.fuel_station)[
            (car.serviceTask.baySlotIndex || 0) %
              (SERVICE_BAY_SPOTS[car.serviceTask.zoneId] || SERVICE_BAY_SPOTS.fuel_station).length
          ]
        : null;
      const prevX = actor ? actor.x : (baySpot ? baySpot.x : homeBay.x);
      const prevZ = actor ? actor.z : (baySpot ? baySpot.z : homeBay.z);
      const prevYaw = actor ? actor.yaw : (baySpot ? baySpot.yaw : homeBay.yaw);
      if (actor) scene.remove(actor.group);
      const built = createTaxiMeshGroup(paint, true, isElectricCar(car));
      built.bodyMesh.userData.carId = car.id;
      scene.add(built.group);
      actor = {
        ...built,
        x: prevX,
        z: prevZ,
        yaw: prevYaw,
        speed: 0,
        goalKey: baySpot ? `bay:${car.serviceTask.zoneId}:${(car.serviceTask.baySlotIndex || 0) % (SERVICE_BAY_SPOTS[car.serviceTask.zoneId] || SERVICE_BAY_SPOTS.fuel_station).length}` : '',
        tripPhase: 'none',
        waypoints: [],
        lastPaint: paint
      };
      taxiActors.set(car.id, actor);
    }

    let bayTarget = null;
    if (car.status === 'on_trip') {
      const trip = state.activeTrips.find((t) => t.carId === car.id);
      const remSec = trip ? Math.max(0, trip.durationSec - trip.elapsedSec) : 0;
      const isManual = Boolean(trip?.isManualRide);

      if (actor.goalKey !== 'on_trip') {
        actor.goalKey = 'on_trip';
        if (car.inCity && actor.x >= 56) {
          actor.tripPhase = 'city_wait';
          actor.waypoints = [];
        } else {
          actor.tripPhase = 'outbound';
          const wps = actor.z < 14.2
            ? buildYardWaypoints(actor.x, actor.z, 8.5, 5.2, null)
            : [];
          if (actor.z < 14.2) wps.push({ x: 8.5, z: 15.6 });
          wps.push({ x: 58, z: 15.6, stopAtEnd: false });
          actor.waypoints = wps;
        }
      }

      // Когда такси полностью скрылось за правым краем (X >= 56), переводим его на обратную А-полосу (+58, Z = 12.8)
      if (actor.tripPhase === 'outbound' && actor.x >= 56) {
        actor.x = 58;
        actor.z = 12.8;
        actor.yaw = Math.PI / 2;
        actor.waypoints = [];
        actor.tripPhase = 'city_wait';
      }

      if (trip && !trip.departedView) {
        if (actor.z >= 14.5 && actor.x >= 18 && camera) {
          projVec.set(actor.x, 0.8, actor.z).project(camera);
          if (projVec.x > 1.08 || projVec.x < -1.08 || actor.x >= 54) {
            markTripDepartedView(trip.id);
          }
        } else if (actor.tripPhase === 'city_wait' || actor.x >= 54) {
          markTripDepartedView(trip.id);
        }
      }

      const willChainInCity =
        !isManual &&
        isAutoDispatchActive() &&
        !state.upkeepHalted &&
        !doesCarNeedBaseService(car);
      if (actor.tripPhase === 'city_wait' && !willChainInCity && remSec <= 3.6) {
        actor.tripPhase = 'inbound';
        actor.waypoints = [
          { x: -6.5, z: 12.8 },
          { x: -6.5, z: 5.2, finalYaw: Math.PI }
        ];
      }
    } else if (car.status === 'idle' && car.inCity) {
      // Водитель под управлением Оператора ждёт следующий заказ прямо в городе без пустого прогона на базу
      actor.goalKey = 'city_standby';
      actor.tripPhase = 'city_wait';
      actor.x = 58;
      actor.z = 12.8;
      actor.yaw = Math.PI / 2;
      actor.waypoints = [];
    } else {
      // Целевая точка во дворе: либо пост сервиса, либо закреплённое за машиной парковочное место homeBay
      let destX = homeBay.x;
      let destZ = homeBay.z;
      let destYaw = homeBay.yaw;
      let nextKey = `park:${i}`;

      if (
        (car.status === 'awaiting_manual' || car.status === 'in_service' || car.status === 'in_repair') &&
        car.serviceTask
      ) {
        const spots = SERVICE_BAY_SPOTS[car.serviceTask.zoneId] || SERVICE_BAY_SPOTS.fuel_station;
        const idx = (car.serviceTask.baySlotIndex || 0) % spots.length;
        destX = spots[idx].x;
        destZ = spots[idx].z;
        destYaw = spots[idx].yaw;
        nextKey = `bay:${car.serviceTask.zoneId}:${idx}`;
        bayTarget = { nextKey, destX, destZ };
      }

      if (actor.goalKey !== nextKey) {
        // Если заказ завершился, пока машина ещё уезжала по проспекту вправо — даём ей плавно скрыться за экраном и вернуться по А-полосе без телепорта!
        if (actor.goalKey === 'on_trip' && actor.z > 14.0 && actor.x < 56) {
          // Доезжаем до X >= 56 без рывка
        } else {
          if (actor.goalKey === 'on_trip' && (actor.x >= 56 || actor.tripPhase === 'city_wait')) {
            actor.x = 58;
            actor.z = 12.8;
            actor.yaw = Math.PI / 2;
          }
          actor.goalKey = nextKey;
          actor.tripPhase = 'none';
          actor.waypoints = buildYardWaypoints(actor.x, actor.z, destX, destZ, destYaw);
        }
      }
    }

    const isMoving = stepVehicleKinematics(actor, simDtSec);
    if (
      bayTarget &&
      car.serviceTask &&
      !car.serviceTask.arrivedAtBay &&
      actor.goalKey === bayTarget.nextKey &&
      actor.waypoints.length === 0 &&
      Math.hypot(actor.x - bayTarget.destX, actor.z - bayTarget.destZ) <= 0.35
    ) {
      markCarArrivedAtBay(car.id);
    }
    actor.group.position.set(actor.x, 0.08, actor.z);
    actor.group.rotation.y = actor.yaw;

    for (const hl of actor.headlights) hl.visible = streetLightsOn || isMoving;

    if (car.isBroken) {
      actor.smoke.visible = true;
      const puff = (animClock * 1.6) % 1;
      actor.smoke.position.y = 1.2 + puff * 1.1;
      actor.smoke.scale.setScalar(0.7 + puff * 0.8);
    } else {
      actor.smoke.visible = false;
    }
  }
}

function updateSupplyDeliveries(state, simDtSec) {
  const deliveries = state.warehouse.deliveries || [];
  const activeIds = new Set(deliveries.map((d) => d.id));

  for (const d of deliveries) {
    let actor = deliveryActors.get(d.id);
    if (!actor) {
      const built = createSupplyTruckGroup(Boolean(d.isTanker));
      built.group.visible = false;
      scene.add(built.group);
      actor = {
        group: built.group,
        wheels: built.wheels,
        x: 72,
        z: 12.8,
        yaw: Math.PI / 2,
        speed: 9.5,
        dispatchedIn: false,
        departing: false,
        waypoints: []
      };
      deliveryActors.set(d.id, actor);
    }

    // Первые ~40% времени машина едет со склада поставщика за экраном, затем въезжает на базу и паркуется у резервуаров
    if (!actor.dispatchedIn && d.remainingSec <= Math.min(12.0, d.totalSec * 0.68)) {
      actor.dispatchedIn = true;
      actor.group.visible = true;
      actor.waypoints = [
        { x: -6.5, z: 12.8 },
        { x: -6.5, z: 5.2 },
        { x: -10.2, z: 5.2 },
        { x: -10.2, z: -5.2, finalYaw: Math.PI }
      ];
    }
  }

  // Когда разгрузка завершена и заказ исчез из state.warehouse.deliveries — НЕ удаляем грузовик мгновенно, а плавно выводим его на проспект!
  for (const [id, actor] of deliveryActors.entries()) {
    if (!activeIds.has(id) && !actor.departing) {
      actor.departing = true;
      actor.group.visible = true;
      if (actor.z > 10.5 && actor.x > 10) {
        // Если стройка/ускорение закончило доставку до въезда на базу
        actor.waypoints = [{ x: -6.5, z: 12.8 }, { x: 8.5, z: 12.8 }, { x: 70, z: 15.6, stopAtEnd: false }];
      } else {
        actor.waypoints = [
          { x: -10.2, z: 5.2 },
          { x: 8.5, z: 5.2 },
          { x: 8.5, z: 15.6 },
          { x: 70, z: 15.6, stopAtEnd: false }
        ];
      }
    }

    if (actor.group.visible) {
      stepVehicleKinematics(actor, simDtSec);
      actor.group.position.set(actor.x, 0.08, actor.z);
      actor.group.rotation.y = actor.yaw;
    }

    if (actor.departing && (actor.x >= 66 || actor.waypoints.length === 0)) {
      scene.remove(actor.group);
      deliveryActors.delete(id);
    }
  }
}

function initAmbientHighwayTraffic() {
  ambientTraffic.length = 0;
  const specs = [
    { x: -35, z: 15.6, speed: 9.5, dir: 1, color: '#3b82f6' },
    { x: 18, z: 15.6, speed: 11.2, dir: 1, color: '#e2e8f0' },
    { x: 30, z: 12.8, speed: 10.4, dir: -1, color: '#64748b' }
  ];
  for (const sp of specs) {
    const built = createTaxiMeshGroup(sp.color, false, false);
    scene.add(built.group);
    ambientTraffic.push({ ...sp, group: built.group, wheels: built.wheels, headlights: built.headlights });
  }
}

function initWeatherParticles() {
  const count = 90;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 60;
    positions[i * 3 + 1] = Math.random() * 18 + 1;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 45;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  weatherPoints = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.28, transparent: true, opacity: 0.8 })
  );
  weatherPoints.visible = false;
  scene.add(weatherPoints);
}

function syncCameraTransform() {
  if (!camera) return;
  const horiz = Math.cos(camCtrl.pitch) * camCtrl.distance;
  const height = Math.sin(camCtrl.pitch) * camCtrl.distance;
  camera.position.set(
    camCtrl.targetX + Math.sin(camCtrl.yaw) * horiz,
    height,
    camCtrl.targetZ + Math.cos(camCtrl.yaw) * horiz
  );
  camera.lookAt(camCtrl.targetX, 0.6, camCtrl.targetZ);
}

export function adjustCameraZoom(delta) {
  camCtrl.distance = clamp(camCtrl.distance - delta * 18, 18, 62);
  syncCameraTransform();
}

export function resetCameraView() {
  camCtrl.targetX = 0;
  camCtrl.targetZ = 1.2;
  camCtrl.distance = 37;
  camCtrl.yaw = 0.38;
  syncCameraTransform();
}

function handleSceneClick(clientX, clientY) {
  if (!canvas || !camera) return;
  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointerNdc, camera);

  const state = getState();
  for (const car of state.cars) {
    if (car.status !== 'awaiting_manual' || !car.serviceTask?.arrivedAtBay) continue;
    const actor = taxiActors.get(car.id);
    if (actor && raycaster.intersectObjects(actor.group.children, true).length > 0) {
      openMiniGameForWaitingCar(car.id);
      return;
    }
  }

  const hits = raycaster.intersectObjects(clickablePickTargets.map((t) => t.mesh), false);
  if (hits.length > 0) {
    const found = clickablePickTargets.find((t) => t.mesh === hits[0].object);
    if (!found) return;
    if (found.kind === 'bay') {
      if (isStationBroken(found.zoneId)) {
        openStationRepairMiniGame(found.zoneId);
        return;
      }
      const waitingCar = state.cars.find(
        (c) => c.status === 'awaiting_manual' && c.serviceTask?.zoneId === found.zoneId && c.serviceTask?.arrivedAtBay
      );
      if (waitingCar) {
        openMiniGameForWaitingCar(waitingCar.id);
        return;
      }
    }
    setActiveModal('garage', 'zones');
  }
}

function bindCanvasControls() {
  if (!canvas) return;

  canvas.addEventListener('pointerdown', (e) => {
    camCtrl.isDragging = true;
    camCtrl.dragMoved = false;
    camCtrl.button = e.button;
    camCtrl.startX = e.clientX;
    camCtrl.startY = e.clientY;
    camCtrl.startTargetX = camCtrl.targetX;
    camCtrl.startTargetZ = camCtrl.targetZ;
    camCtrl.startYaw = camCtrl.yaw;
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!camCtrl.isDragging) return;
    const dx = e.clientX - camCtrl.startX;
    const dy = e.clientY - camCtrl.startY;
    if (Math.hypot(dx, dy) > 5) camCtrl.dragMoved = true;

    if (camCtrl.button === 2) {
      camCtrl.yaw = clamp(camCtrl.startYaw - dx * 0.006, -0.45, 1.15);
    } else {
      const panScale = camCtrl.distance * 0.0016;
      const cosY = Math.cos(camCtrl.yaw);
      const sinY = Math.sin(camCtrl.yaw);
      camCtrl.targetX = clamp(camCtrl.startTargetX - (dx * cosY + dy * sinY) * panScale, -22, 22);
      camCtrl.targetZ = clamp(camCtrl.startTargetZ - (-dx * sinY + dy * cosY) * panScale, -14, 16);
    }
    syncCameraTransform();
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!camCtrl.isDragging) return;
    camCtrl.isDragging = false;
    if (!camCtrl.dragMoved && e.button === 0) handleSceneClick(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointercancel', () => { camCtrl.isDragging = false; });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      adjustCameraZoom(e.deltaY < 0 ? 0.18 : -0.18);
    },
    { passive: false }
  );

  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      camCtrl.pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    }
  }, { passive: true });

  canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && camCtrl.pinchDist > 0) {
      const nextDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      adjustCameraZoom((nextDist - camCtrl.pinchDist) * 0.005);
      camCtrl.pinchDist = nextDist;
    }
  }, { passive: true });
}

const projVec = new THREE.Vector3();
function projectWorldToScreen(x, y, z, width, height) {
  projVec.set(x, y, z).project(camera);
  if (projVec.z > 1) return null;
  return {
    x: (projVec.x * 0.5 + 0.5) * width,
    y: (-projVec.y * 0.5 + 0.5) * height
  };
}

// 3D-маячки в форме плафона такси с векторными SVG-иконками
function renderSceneDomMarkers() {
  if (!markersLayer || !camera || !canvas) return;
  const state = getState();
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width < 10) return;

  const htmlParts = [];

  for (const car of state.cars) {
    const actor = taxiActors.get(car.id);
    if (!actor) continue;

    if (car.status === 'awaiting_manual' && car.serviceTask) {
      const pt = projectWorldToScreen(actor.x, 2.55, actor.z, width, height);
      if (!pt) continue;
      const iconName = car.serviceTask.type === 'refuel' ? 'fuel' : car.serviceTask.type === 'wash' ? 'droplet' : 'wrench';
      if (!car.serviceTask.arrivedAtBay) {
        htmlParts.push(`
          <div class="taxi-beacon-pin resting" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px">
            ${svgIcon(iconName, 13)}
            <span>${L('ЕДЕТ НА ПОСТ', 'TO BAY')}</span>
          </div>
        `);
      } else {
        const label =
          car.serviceTask.type === 'refuel'
            ? L('ЗАПРАВИТЬ', 'REFUEL')
            : car.serviceTask.type === 'wash'
              ? L('ПОМЫТЬ', 'WASH')
              : L('ОБСЛУЖИТЬ', 'SERVICE');

        htmlParts.push(`
          <button class="taxi-beacon-pin manual" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="open-bay-minigame" data-car-id="${car.id}">
            ${svgIcon(iconName, 15)}
            <span>${label}</span>
          </button>
        `);
      }
    } else if ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask) {
      const pt = projectWorldToScreen(actor.x, 2.35, actor.z, width, height);
      if (!pt) continue;
      const iconName = car.serviceTask.type === 'refuel' ? 'fuel' : car.serviceTask.type === 'wash' ? 'droplet' : 'wrench';
      if (!car.serviceTask.arrivedAtBay) {
        htmlParts.push(`
          <div class="taxi-beacon-pin resting" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px">
            ${svgIcon(iconName, 13)}
            <span>${L('ЕДЕТ НА ПОСТ', 'TO BAY')}</span>
          </div>
        `);
      } else {
        const pct = Math.round(
          clamp(1 - car.serviceTask.remainingSec / Math.max(0.5, car.serviceTask.totalSec), 0, 1) * 100
        );
        htmlParts.push(`
          <div class="taxi-beacon-pin progress" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px">
            ${svgIcon(iconName, 13)}
            <span>${pct}%</span>
          </div>
        `);
      }
    } else if (car.status === 'idle' && !car.isBroken && actor.z <= 9.5 && checkCarReadyForTrip(car).ready) {
      const pt = projectWorldToScreen(actor.x, 2.35, actor.z, width, height);
      if (!pt) continue;
      const driver = getDriverAssignedToCar(car.id, true);
      if (!driver) {
        htmlParts.push(`
          <button class="taxi-beacon-pin nodriver" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="idle-car-no-driver" data-car-id="${car.id}">
            ${svgIcon('users', 13)}
            <span>${L('НЕТ ВОДИТЕЛЯ', 'NO DRIVER')}</span>
          </button>
        `);
      } else if (!driver.isPlayer && driver.status === 'resting') {
        htmlParts.push(`
          <button class="taxi-beacon-pin resting" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="open-hub" data-hub="staff" data-sub="drivers">
            ${svgIcon('coffee', 13)}
            <span>${L('ОТДЫХ', 'RESTING')}</span>
          </button>
        `);
      } else if (!isAutoDispatchActive()) {
        htmlParts.push(`
          <button class="taxi-beacon-pin free" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="open-hub" data-hub="orders">
            ${svgIcon('taxi', 13)}
            <span>${L('СВОБОДНА', 'FREE')}</span>
          </button>
        `);
      }
    } else if (car.status === 'on_trip' && actor.z <= 18 && actor.x < 54) {
      const trip = state.activeTrips.find((t) => t.carId === car.id);
      if (trip && !trip.departedView) {
        const pt = projectWorldToScreen(actor.x, 2.25, actor.z, width, height);
        if (pt) {
          htmlParts.push(`
            <div class="taxi-beacon-pin resting" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px">
              ${svgIcon('taxi', 13)}
              <span>${L('ВЫЕЗД НА ЗАКАЗ', 'DEPARTING')}</span>
            </div>
          `);
        }
      }
    }
  }

  for (const stationId of ['fuel_station', 'car_wash', 'workshop']) {
    if (!isStationBroken(stationId)) continue;
    const b = getZoneScaffoldBounds(stationId, state);
    const pt = projectWorldToScreen(b.cx, 3.3, b.cz + 1.5, width, height);
    if (!pt) continue;
    htmlParts.push(`
      <button class="taxi-beacon-pin broken-station" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="repair-station" data-zone-id="${stationId}">
        ${svgIcon('alert', 14)}
        <span>${L('ПОЛОМКА • ПОЧИНИТЬ', 'BROKEN • REPAIR')}</span>
      </button>
    `);
  }

  for (const z of Object.values(state.zones)) {
    if (!z.isConstructing) continue;
    const b = getZoneScaffoldBounds(z.id, state);
    const pt = projectWorldToScreen(b.cx, b.h + 0.6, b.cz, width, height);
    if (!pt) continue;
    const pct = Math.round(clamp(1 - z.buildRemainingSec / Math.max(1, z.buildTotalSec), 0, 1) * 100);
    htmlParts.push(`
      <button class="taxi-beacon-pin manual" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="open-hub" data-hub="garage" data-sub="zones">
        ${svgIcon('wrench', 14)}
        <span>${L('СТРОЙКА', 'BUILD')} ${pct}%</span>
      </button>
    `);
  }

  for (const fb of state.runtime.floatingFeedbacks) {
    const p = clamp(fb.ageSec / fb.ttlSec, 0, 1);
    const alpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
    let sx = width * fb.xNorm;
    let sy = height * fb.yNorm;
    if (fb.worldPos) {
      const proj = projectWorldToScreen(fb.worldPos.x, 1.8, fb.worldPos.z, width, height);
      if (proj) {
        sx = proj.x;
        sy = proj.y;
      }
    }
    const cleanText = String(fb.text || '').replace(/[^\p{L}\p{N}\s+−•★%₽.,:!-]/gu, '').trim();
    htmlParts.push(`
      <div class="scene-float-text" style="left:${Math.round(sx)}px;top:${Math.round(sy - p * 38)}px;opacity:${alpha.toFixed(2)};color:${fb.color}">
        <strong>${cleanText || fb.text}</strong>
        ${fb.subtext ? `<small>${fb.subtext}</small>` : ''}
      </div>
    `);
  }

  const nextHtml = htmlParts.join('');
  if (nextHtml !== lastMarkersHtml) {
    lastMarkersHtml = nextHtml;
    markersLayer.innerHTML = nextHtml;
  }
}

export function applyGraphicsSettings() {
  if (!renderer) return;
  const low = Boolean(getState().settings.lowGraphics);
  renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !low;
  if (sunLight) sunLight.castShadow = !low;
  resizeTerritoryCanvas();
}

export function resizeTerritoryCanvas() {
  if (!canvas || !renderer || !camera) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w < 10 || h < 10) return;

  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function computeZonesSignature(state) {
  const zPart = Object.values(state.zones)
    .map((z) => `${z.id}:${z.level}:${z.isConstructing ? 1 : 0}:${z.isBroken ? 1 : 0}`)
    .join('|');
  const sPart = Object.values(state.staff)
    .map((s) => `${s.id}:${s.level > 0 ? 1 : 0}`)
    .join('|');
  return `${zPart}__${sPart}__${state.plotOps?.promoFocus || 'balanced'}__${state.settings.lang}`;
}

export function initRenderer(canvasElement) {
  canvas = canvasElement;
  markersLayer = document.getElementById('scene-markers-layer');
  if (!canvas) return;

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !getState().settings.lowGraphics,
    powerPreference: 'high-performance'
  });
  renderer.shadowMap.enabled = !getState().settings.lowGraphics;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#b8c8be');
  scene.fog = new THREE.Fog('#b8c8be', 50, 130);

  camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 220);
  syncCameraTransform();

  hemiLight = new THREE.HemisphereLight(0xe2f1ff, 0x262b36, 0.78);
  scene.add(hemiLight);

  sunLight = new THREE.DirectionalLight(0xfffbeb, 1.08);
  sunLight.position.set(28, 38, 22);
  sunLight.castShadow = !getState().settings.lowGraphics;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 110;
  const d = 32;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0006;
  scene.add(sunLight);

  groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    new THREE.MeshLambertMaterial({ color: '#586e54' })
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  rebuildStaticEnvironment();
  rebuildDynamicZones();
  zonesSignature = computeZonesSignature(getState());
  initAmbientHighwayTraffic();
  initWeatherParticles();

  applyGraphicsSettings();
  bindCanvasControls();

  window.addEventListener('resize', resizeTerritoryCanvas);
  subscribe('season_changed', () => rebuildStaticEnvironment());
  subscribe('settings_changed', () => {
    applyGraphicsSettings();
    rebuildStaticEnvironment();
    rebuildDynamicZones();
  });
}

export function renderTerritoryFrame(realDtSec) {
  if (!renderer || !scene || !camera) return;
  const state = getState();
  const clampedRealDt = Math.min(0.08, Math.max(0, realDtSec));
  const simSpeed = state.runtime.isPaused ? 0 : (state.runtime.simSpeed || 1);
  const simDt = Math.min(0.36, clampedRealDt * simSpeed);

  if (simDt > 0) animClock += simDt;

  const sig = computeZonesSignature(state);
  if (sig !== zonesSignature) {
    zonesSignature = sig;
    rebuildDynamicZones();
  }

  const light = getSkyLightingState(state.gameTime.minuteOfDay, state.gameTime.seasonIndex);
  scene.background.set(light.fogColor);
  scene.fog.color.set(light.fogColor);
  groundMesh.material.color.set(light.groundColor);
  sunLight.intensity = light.sunIntensity;
  hemiLight.intensity = light.ambientIntensity;

  for (const bulb of lampBulbs) bulb.visible = light.streetLights;

  updateFleetActors(state, simDt, light.streetLights);
  updateSupplyDeliveries(state, simDt);

  if (barrierArmPivot) {
    let vehicleAtGate = false;
    for (const a of taxiActors.values()) {
      if (Math.abs(a.x + 6.5) < 4.5 && a.z > 4.2 && a.z < 14.0) {
        vehicleAtGate = true;
        break;
      }
    }
    if (!vehicleAtGate) {
      for (const d of deliveryActors.values()) {
        if (Math.abs(d.x + 6.5) < 5.0 && d.z > 4.0 && d.z < 14.2) {
          vehicleAtGate = true;
          break;
        }
      }
    }
    const gateOpen = vehicleAtGate || state.activeTrips.length > 0;
    const targetRotZ = gateOpen ? -1.32 : 0;
    barrierArmPivot.rotation.z += (targetRotZ - barrierArmPivot.rotation.z) * (1 - Math.exp(-8 * Math.max(0.001, simDt || clampedRealDt)));
  }

  if (simDt > 0) {
    if (radarDishMesh) {
      radarDishMesh.rotation.y += simDt * 1.4;
    }
    for (const sb of spinningBeacons) {
      sb.beacon.rotation.y += simDt * sb.speed;
    }
    for (const ca of constructionAnimators) {
      ca.warnBeacon.rotation.y += simDt * 4.5;
      ca.hoistPivot.rotation.y = Math.sin(animClock * 0.8 + ca.phase) * 0.25;
      ca.hoistLoad.position.y = 0.12 + Math.sin(animClock * 1.9 + ca.phase) * 0.28;
      ca.hammerArm.rotation.x = Math.sin(animClock * 9.0 + ca.phase) * 0.55;
      const dp = (animClock * 0.85 + ca.phase) % 1;
      ca.dustMesh.position.y = 0.6 + dp * 2.1;
      ca.dustMesh.scale.setScalar(0.65 + dp * 0.9);
      ca.dustMesh.rotation.y += simDt * 1.6;
    }
    for (const tv of ambientTraffic) {
      const dist = tv.speed * simDt;
      tv.x += tv.dir * dist;
      if (tv.dir > 0 && tv.x > 65) tv.x = -65;
      if (tv.dir < 0 && tv.x < -65) tv.x = 65;
      tv.group.position.set(tv.x, 0.08, tv.z);
      tv.group.rotation.y = tv.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      for (const w of tv.wheels) w.rotation.x -= dist / 0.23;
      for (const hl of tv.headlights) hl.visible = light.streetLights;
    }
  }

  if (weatherPoints) {
    const showWeather = !state.settings.lowGraphics && (state.gameTime.seasonIndex === 2 || state.gameTime.seasonIndex === 3);
    weatherPoints.visible = showWeather;
    if (showWeather && simDt > 0) {
      weatherPoints.material.color.set(state.gameTime.seasonIndex === 3 ? 0xf8fafc : 0xffb800);
      const posAttr = weatherPoints.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i += 1) {
        let py = posAttr.getY(i) - simDt * 4.2;
        if (py < 0.2) py = 18;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }
  }

  renderer.render(scene, camera);
  renderSceneDomMarkers();
}

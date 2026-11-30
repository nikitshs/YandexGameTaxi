// js/render.js
// Расширенный 3D WebGL-мир таксопарка на Three.js:
// увеличенный двор (56x35.5), шоссе на Z=24, 5 секторов земли, 12 слотов и 16 зданий с подсветкой наведения

import * as THREE from './vendor/three.module.min.js';
import { CONFIG } from './config.js';
import {
  getState,
  clamp,
  setSelectedBuilding,
  setSelectedSlot,
  setSelectedSector,
  setHoveredPick,
  subscribe
} from './state.js';
import { L } from './i18n.js';
import { svgIcon } from './icons.js';
import { getSkyLightingState } from './time.js';
import {
  getZoneLevel,
  getActiveShiftStatus,
  getBreakReasonLabel,
  isStationBroken,
  openStationRepairMiniGame,
  getSlotConfig
} from './buildings.js';
import { isElectricCar, checkCarReadyForTrip, doesCarNeedBaseService, openMiniGameForWaitingCar, markCarArrivedAtBay } from './cars.js';
import { getDriverAssignedToCar } from './drivers.js';
import { openWaybillModal } from './warehouse.js';
import { isAutoDispatchActive, markTripDepartedView } from './orders.js';
import {
  getLambertMat,
  addBox,
  addGroundPlane,
  addRoadArrow,
  addSignBoard,
  addStaffWorkerFigure,
  buildLandSectorVisual,
  buildEmptySlotPad,
  buildOptionalBuilding3D,
  buildCoreBuildings3D
} from './buildings3d.js';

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
let hoverHighlightMesh = null;
let zonesSignature = '';

const taxiActors = new Map();
const deliveryActors = new Map();
const ambientTraffic = [];
const spinningBeacons = [];
const lampBulbs = [];
const fasciaMaterials = [];
const constructionAnimators = [];
const radarDishes = [];
let barrierArmPivot = null;
let weatherPoints = null;
let animClock = 0;
let lastMarkersHtml = '';
let lastHoverRayMs = 0;

const camCtrl = {
  targetX: 0,
  targetZ: -1.5,
  distance: 52,
  yaw: 0.35,
  pitch: 0.62,
  isDragging: false,
  dragMoved: false,
  button: 0,
  startX: 0,
  startY: 0,
  startTargetX: 0,
  startTargetZ: 0,
  startYaw: 0.35,
  pinchDist: 0
};

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const clickablePickTargets = [];

// Просторные места парковки внутри увеличенного двора
const PARKING_BAYS = [
  { x: -7.0, z: -0.3, yaw: Math.PI },
  { x: -4.2, z: -0.3, yaw: Math.PI },
  { x: -1.4, z: -0.3, yaw: Math.PI },
  { x: 1.4, z: -0.3, yaw: Math.PI },
  { x: 4.2, z: -0.3, yaw: Math.PI },
  { x: 7.0, z: -0.3, yaw: Math.PI },
  { x: -7.0, z: -5.8, yaw: Math.PI },
  { x: -4.2, z: -5.8, yaw: Math.PI },
  { x: -1.4, z: -5.8, yaw: Math.PI },
  { x: 1.4, z: -5.8, yaw: Math.PI },
  { x: 4.2, z: -5.8, yaw: Math.PI },
  { x: 7.0, z: -5.8, yaw: Math.PI },
  { x: -9.8, z: -0.3, yaw: Math.PI },
  { x: 9.8, z: -0.3, yaw: Math.PI }
];

function getServiceBaySpots(zoneId) {
  if (zoneId === 'fuel_station') {
    return [
      { x: -18.2, z: -3.6, yaw: Math.PI },
      { x: -14.9, z: -3.6, yaw: Math.PI },
      { x: -19.8, z: -7.8, yaw: Math.PI }
    ];
  }
  if (zoneId === 'car_wash') {
    return [
      { x: 18.1, z: 1.0, yaw: Math.PI },
      { x: 21.5, z: 1.0, yaw: Math.PI }
    ];
  }
  if (zoneId === 'tire_center') {
    const slotId = getState().zones.tire_center?.slotId;
    const slotCfg = slotId ? getSlotConfig(slotId) : null;
    if (slotCfg) {
      return [
        { x: slotCfg.x - 1.4, z: slotCfg.z + 3.4, yaw: 0 },
        { x: slotCfg.x + 1.4, z: slotCfg.z + 3.4, yaw: 0 },
        { x: slotCfg.x, z: slotCfg.z + 3.4, yaw: 0 }
      ];
    }
  }
  // workshop
  return [
    { x: 16.5, z: -10.5, yaw: 0 },
    { x: 20.4, z: -10.5, yaw: 0 }
  ];
}

function addUrbanTree(parent, x, z, scale = 1.0, seasonIndex = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  addBox(g, 0.9 * scale, 0.14, 0.9 * scale, '#3f4652', 0, 0, 0);
  addBox(g, 0.28 * scale, 1.15 * scale, 0.28 * scale, '#4a3728', 0, 0.1, 0);

  const palettes = ['#5c9454', '#468238', '#c4782b', '#d4dee8'];
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12 * scale, 0), getLambertMat(palettes[seasonIndex] || palettes[0]));
  crown.position.y = 1.9 * scale;
  crown.castShadow = true;
  g.add(crown);
  parent.add(g);
}

function getZoneScaffoldBounds(zoneId, state = getState()) {
  const z = state.zones[zoneId];
  if (z?.slotId) {
    const s = getSlotConfig(z.slotId);
    if (s) return { cx: s.x, cz: s.z, w: 6.8, d: 5.6, h: 4.5 };
  }
  switch (zoneId) {
    case 'parking_canopy': {
      const targetLvl = z?.targetLevel || z?.level || 1;
      if (targetLvl <= 1) return { cx: -4.0, cz: -0.3, w: 9.8, d: 4.8, h: 4.2 };
      if (targetLvl === 2) return { cx: 0, cz: -0.3, w: 18.0, d: 4.8, h: 4.2 };
      return { cx: 0, cz: -3.0, w: 18.0, d: 10.2, h: 4.4 };
    }
    case 'fuel_station': return { cx: -19.5, cz: -6.0, w: 10.2, d: 12.2, h: 4.4 };
    case 'car_wash': return { cx: 19.5, cz: 1.0, w: 9.2, d: 8.0, h: 4.2 };
    case 'workshop': return { cx: 18.5, cz: -10.5, w: 10.2, d: 8.2, h: 4.4 };
    default: return { cx: 0, cz: 0, w: 6.4, d: 5.2, h: 4.0 };
  }
}

function addConstructionScaffolding(parent, zoneId, bounds) {
  const { cx, cz, w, d, h } = bounds;
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  const hw = w * 0.5 - 0.15;
  const hd = d * 0.5 - 0.15;

  const corners = [
    [-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd],
    [0, -hd], [0, hd]
  ];
  for (const [px, pz] of corners) {
    addBox(g, 0.16, h, 0.16, '#94a3b8', px, 0.08, pz);
    addBox(g, 0.26, 0.4, 0.26, '#ffb800', px, 0.08, pz);
  }
  for (const tierY of [1.65, Math.min(3.15, h - 0.85)]) {
    addBox(g, w - 0.3, 0.1, 0.45, '#d97706', 0, tierY, -hd + 0.18);
    addBox(g, w - 0.3, 0.1, 0.45, '#d97706', 0, tierY, hd - 0.18);
    addBox(g, 0.45, 0.1, d - 0.4, '#d97706', -hw + 0.18, tierY, 0);
    addBox(g, 0.45, 0.1, d - 0.4, '#d97706', hw - 0.18, tierY, 0);
  }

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

  const warnBeacon = new THREE.Group();
  warnBeacon.position.set(hw - 0.2, h + 0.15, hd - 0.2);
  addBox(warnBeacon, 0.34, 0.26, 0.22, '#ffb800', 0, 0, 0);
  g.add(warnBeacon);

  addStaffWorkerFigure(g, -hw * 0.5, hd + 0.38, '#ffb800', Math.PI);
  const builderPivot = new THREE.Group();
  builderPivot.position.set(hw * 0.4, 1.72, hd - 0.18);
  addStaffWorkerFigure(builderPivot, 0, 0, '#ffb800', Math.PI);
  const hammerArm = addBox(builderPivot, 0.12, 0.12, 0.46, '#e2e8f0', 0.25, 0.92, -0.18);
  g.add(builderPivot);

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

  // 1. Расширенный асфальтированный двор базы 56 x 35.5 (Z = -18..+17.5)
  addBox(worldStaticGroup, 57.0, 0.07, 36.2, '#ffb800', 0, 0, -0.25, { castShadow: false });
  addBox(worldStaticGroup, 56.2, 0.08, 35.4, '#22262e', 0, 0, -0.25, { castShadow: false });

  // 2. Широкий городской проспект (Z = 24.0) и выезды с базы (X = -8.5 и X = +10.5)
  addBox(worldStaticGroup, 210, 0.08, 9.6, '#1b1f26', 0, 0, 24.0, { castShadow: false });
  addBox(worldStaticGroup, 5.2, 0.085, 6.2, '#22262e', -8.5, 0, 18.2, { castShadow: false });
  addBox(worldStaticGroup, 5.2, 0.085, 6.2, '#22262e', 10.5, 0, 18.2, { castShadow: false });

  // Гранитные тротуары вдоль трассы
  addBox(worldStaticGroup, 84, 0.2, 1.4, '#525b69', -53, 0.02, 19.3, { castShadow: false });
  addBox(worldStaticGroup, 13.8, 0.2, 1.4, '#525b69', 1.0, 0.02, 19.3, { castShadow: false });
  addBox(worldStaticGroup, 84, 0.2, 1.4, '#525b69', 55, 0.02, 19.3, { castShadow: false });

  for (let rx = -92; rx <= 92; rx += 5.5) {
    addGroundPlane(worldStaticGroup, 2.8, 0.22, '#e2e8f0', rx, 0.095, 24.0);
  }
  addGroundPlane(worldStaticGroup, 190, 0.14, '#ffb800', 0, 0.094, 21.0);

  // Дорожные стрелки на широких внутренних проездах
  addRoadArrow(worldStaticGroup, -8.5, 16.0, 0, '#ffb800');
  addRoadArrow(worldStaticGroup, -8.5, 8.2, 0, '#ffb800');
  addRoadArrow(worldStaticGroup, 10.5, 8.2, Math.PI, '#ffb800');
  addRoadArrow(worldStaticGroup, 10.5, 16.0, Math.PI, '#ffb800');
  addRoadArrow(worldStaticGroup, -14.0, 6.2, Math.PI / 2, '#94a3b8');
  addRoadArrow(worldStaticGroup, 14.0, 6.2, -Math.PI / 2, '#94a3b8');

  // 3. Современный КПП таксопарка со шлагбаумом (Z = 14.8)
  const gateX = -4.2;
  const gateZ = 14.8;
  addBox(worldStaticGroup, 3.2, 2.5, 2.3, '#181b22', gateX, 0.08, gateZ);
  addBox(worldStaticGroup, 3.55, 0.34, 2.65, '#ffb800', gateX, 2.58, gateZ);
  addBox(worldStaticGroup, 2.1, 1.0, 0.08, '#38bdf8', gateX, 1.15, gateZ + 1.16);
  addSignBoard(worldStaticGroup, L('КПП ТАКСОПАРКА', 'TAXI DISPATCH'), 3.4, 0.58, '#14161b', '#ffb800', gateX, 2.95, gateZ + 1.4, 0, { renderer, fasciaMaterials });

  addBox(worldStaticGroup, 0.4, 1.2, 0.4, '#ffb800', -6.0, 0.08, 15.6);
  barrierArmPivot = new THREE.Group();
  barrierArmPivot.position.set(-6.0, 1.15, 15.6);
  addBox(barrierArmPivot, 4.2, 0.14, 0.14, '#181b22', -2.1, -0.07, 0);
  addBox(barrierArmPivot, 0.85, 0.15, 0.15, '#ffb800', -1.0, -0.07, 0);
  addBox(barrierArmPivot, 0.85, 0.15, 0.15, '#ffb800', -3.0, -0.07, 0);
  worldStaticGroup.add(barrierArmPivot);

  // 4. Сквер и стеклянная остановка через дорогу (Z = 31.8)
  addBox(worldStaticGroup, 26.0, 0.14, 6.6, '#475569', -2.0, 0.02, 31.8, { castShadow: false });
  addBox(worldStaticGroup, 6.0, 2.4, 0.14, '#38bdf8', -6.0, 0.16, 30.6);
  addBox(worldStaticGroup, 6.4, 0.24, 2.2, '#181b22', -6.0, 2.56, 29.8);
  addBox(worldStaticGroup, 6.45, 0.09, 0.14, '#10b981', -6.0, 2.7, 28.75);
  addBox(worldStaticGroup, 4.0, 0.45, 0.55, '#92400e', -6.0, 0.16, 30.1);
  addBox(worldStaticGroup, 4.6, 0.25, 3.4, '#3f6212', 4.6, 0.14, 32.2);
  addUrbanTree(worldStaticGroup, 4.6, 32.2, 1.0, state.gameTime.seasonIndex);
  addUrbanTree(worldStaticGroup, -12.8, 32.4, 0.95, state.gameTime.seasonIndex);

  // 5. LED-мачты освещения по расширенному периметру
  const lampPositions = [
    [-26, 17.6, 0], [-14, 17.6, 0], [4.2, 17.6, 0], [22, 17.6, 0],
    [-26.5, -2.5, Math.PI / 2], [26.5, -2.5, -Math.PI / 2]
  ];
  for (const [lx, lz, lyaw] of lampPositions) {
    const lg = new THREE.Group();
    lg.position.set(lx, 0, lz);
    lg.rotation.y = lyaw;
    addBox(lg, 0.18, 4.8, 0.18, '#1e222b', 0, 0, 0);
    addBox(lg, 0.2, 0.14, 1.35, '#2d3340', 0, 4.75, 0.55);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.55), new THREE.MeshBasicMaterial({ color: 0xffe58f }));
    bulb.position.set(0, 4.68, 1.0);
    lg.add(bulb);
    lampBulbs.push(bulb);
    worldStaticGroup.add(lg);
  }

  // 6. Городское озеленение по дальнему периметру (вне застраиваемых участков)
  const treeCoords = [
    [-46, -24, 1.2], [-34, -32, 1.1], [-18, -34, 1.15], [2, -34, 1.05],
    [20, -34, 1.1], [38, -28, 1.2], [46, -12, 1.05], [46, 6, 1.15],
    [-46, -4, 1.05], [-46, 10, 1.15]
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
  radarDishes.length = 0;

  dynamicZonesGroup = new THREE.Group();
  const state = getState();
  const ctx = { renderer, fasciaMaterials, spinningBeacons, radarDishes };

  // Разметка парковочных мест терминала
  const canopyLvl = Math.max(1, getZoneLevel('parking_canopy'));
  const baysCount = CONFIG.ZONES.parking_canopy.baysByLevel[canopyLvl] || 3;
  for (let i = 0; i < baysCount; i += 1) {
    const bp = PARKING_BAYS[i];
    if (!bp) continue;
    addGroundPlane(dynamicZonesGroup, 0.12, 3.2, '#ffb800', bp.x - 1.2, 0.094, bp.z);
    addGroundPlane(dynamicZonesGroup, 0.12, 3.2, '#ffb800', bp.x + 1.2, 0.094, bp.z);
    addGroundPlane(dynamicZonesGroup, 2.5, 0.14, '#10b981', bp.x, 0.094, bp.z - 1.6);
  }

  // 4 стартовых здания базы
  buildCoreBuildings3D(
    dynamicZonesGroup,
    state,
    {
      isFuelerAvail: getActiveShiftStatus('fueler').isAvailable,
      isWasherAvail: getActiveShiftStatus('washer').isAvailable,
      isMechAvail: getActiveShiftStatus('mechanic').isAvailable
    },
    clickablePickTargets,
    ctx
  );

  // 5 земельных секторов и 12 слотов (пустых или застроенных)
  for (const sectorCfg of Object.values(CONFIG.LAND_SECTORS)) {
    const owned = Boolean(state.landSectors?.[sectorCfg.id]);
    buildLandSectorVisual(dynamicZonesGroup, sectorCfg, owned, clickablePickTargets, ctx);
    if (!owned) continue;

    for (const slotId of sectorCfg.slotIds) {
      const slotCfg = CONFIG.BUILD_SLOTS[slotId];
      const slotState = state.buildSlots?.[slotId];
      if (!slotCfg || !slotState) continue;

      if (!slotState.buildingId) {
        buildEmptySlotPad(dynamicZonesGroup, slotCfg, clickablePickTargets, ctx);
      } else {
        const zId = slotState.buildingId;
        const zObj = state.zones[zId];
        if (zObj && zObj.level >= 1) {
          const zCfg = CONFIG.ZONES[zId];
          const isWorkerAvail = zCfg?.staffRole ? getActiveShiftStatus(zCfg.staffRole).isAvailable : true;
          buildOptionalBuilding3D(dynamicZonesGroup, zId, zObj.level, slotCfg, isWorkerAvail, clickablePickTargets, ctx);
        }
      }
    }
  }

  // Строительные леса и анимация для всех активных строек
  for (const z of Object.values(state.zones)) {
    if (z.isConstructing) {
      addConstructionScaffolding(dynamicZonesGroup, z.id, getZoneScaffoldBounds(z.id, state));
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
  const cab = addBox(g, 1.85, 1.65, 1.65, '#181b22', 0, 0.28, -2.0);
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
  return { group: g, cab, wheels };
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

// Маршрутизатор по широкому двору (главная магистраль двора Z = 6.2)
function buildYardWaypoints(fromX, fromZ, toX, toZ, finalYaw = null) {
  const raw = [];
  const laneZ = 6.2;

  let startX = fromX;
  let startZ = fromZ;
  if (startZ > 16.5) {
    if (Math.abs(startX + 8.5) > 1.0 || startZ > 21.0) {
      raw.push({ x: -8.5, z: 22.5 });
    }
    raw.push({ x: -8.5, z: laneZ });
    startX = -8.5;
    startZ = laneZ;
  }

  if (Math.hypot(toX - startX, toZ - startZ) < 0.45 && raw.length === 0) {
    return [{ x: toX, z: toZ, finalYaw }];
  }

  if (Math.abs(toX - startX) > 0.9 || Math.abs(toZ - startZ) > 0.9) {
    if (startZ < -2.5 && startX > 11.5) {
      raw.push({ x: 12.8, z: -6.2 });
      raw.push({ x: 12.8, z: laneZ });
    } else if (startZ < -2.5 && Math.abs(startX) <= 11.5) {
      raw.push({ x: startX, z: -2.8 });
      raw.push({ x: -12.6, z: -2.8 });
      raw.push({ x: -12.6, z: laneZ });
    } else if (Math.abs(startZ - laneZ) > 0.9) {
      raw.push({ x: startX, z: laneZ });
    }

    if (toZ < -2.5 && toX > 11.5) {
      raw.push({ x: 12.8, z: laneZ });
      raw.push({ x: 12.8, z: -6.2 });
      raw.push({ x: toX, z: -6.2 });
    } else if (toZ < -2.5 && Math.abs(toX) <= 11.5) {
      raw.push({ x: -12.6, z: laneZ });
      raw.push({ x: -12.6, z: -2.8 });
      raw.push({ x: toX, z: -2.8 });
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
    const onHighway = actor.z > 19.5 && wp.z > 19.5;

    let desiredSpeed = onHighway ? 16.5 : 10.2;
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
      for (const w of actor.wheels) w.rotation.x -= spin;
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
      const spots = baySpawn ? getServiceBaySpots(car.serviceTask.zoneId) : null;
      const baySpot = spots ? spots[(car.serviceTask.baySlotIndex || 0) % spots.length] : null;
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
        goalKey: baySpot ? `bay:${car.serviceTask.zoneId}:${(car.serviceTask.baySlotIndex || 0) % spots.length}` : '',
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
        if (car.inCity && actor.x >= 72) {
          actor.tripPhase = 'city_wait';
          actor.waypoints = [];
        } else {
          actor.tripPhase = 'outbound';
          const wps = actor.z < 23.0 ? buildYardWaypoints(actor.x, actor.z, 10.5, 6.2, null) : [];
          if (actor.z < 23.0) wps.push({ x: 10.5, z: 25.5 });
          wps.push({ x: 76, z: 25.5, stopAtEnd: false });
          actor.waypoints = wps;
        }
      }

      if (actor.tripPhase === 'outbound' && actor.x >= 72) {
        actor.x = 76;
        actor.z = 22.5;
        actor.yaw = Math.PI / 2;
        actor.waypoints = [];
        actor.tripPhase = 'city_wait';
      }

      if (trip && !trip.departedView) {
        if (actor.z >= 23.5 && actor.x >= 26 && camera) {
          projVec.set(actor.x, 0.8, actor.z).project(camera);
          if (projVec.x > 1.08 || projVec.x < -1.08 || actor.x >= 68) {
            markTripDepartedView(trip.id);
          }
        } else if (actor.tripPhase === 'city_wait' || actor.x >= 68) {
          markTripDepartedView(trip.id);
        }
      }

      const willChainInCity =
        !isManual &&
        isAutoDispatchActive() &&
        !state.upkeepHalted &&
        !state.director?.aggregatorFrozen &&
        !doesCarNeedBaseService(car);
      if (actor.tripPhase === 'city_wait' && !willChainInCity && remSec <= 4.0) {
        actor.tripPhase = 'inbound';
        actor.waypoints = [
          { x: -8.5, z: 22.5 },
          { x: -8.5, z: 6.2, finalYaw: Math.PI }
        ];
      }
    } else if (car.status === 'idle' && car.inCity) {
      actor.goalKey = 'city_standby';
      actor.tripPhase = 'city_wait';
      actor.x = 76;
      actor.z = 22.5;
      actor.yaw = Math.PI / 2;
      actor.waypoints = [];
    } else {
      let destX = homeBay.x;
      let destZ = homeBay.z;
      let destYaw = homeBay.yaw;
      let nextKey = `park:${i}`;

      if (
        (car.status === 'awaiting_manual' || car.status === 'in_service' || car.status === 'in_repair') &&
        car.serviceTask
      ) {
        const spots = getServiceBaySpots(car.serviceTask.zoneId);
        const idx = (car.serviceTask.baySlotIndex || 0) % spots.length;
        destX = spots[idx].x;
        destZ = spots[idx].z;
        destYaw = spots[idx].yaw;
        nextKey = `bay:${car.serviceTask.zoneId}:${idx}`;
        bayTarget = { nextKey, destX, destZ };
      }

      if (actor.goalKey !== nextKey) {
        if (actor.goalKey === 'on_trip' && actor.z > 23.0 && actor.x < 72) {
          // Доезжаем до X >= 72 без рывка
        } else {
          if (actor.goalKey === 'on_trip' && (actor.x >= 72 || actor.tripPhase === 'city_wait')) {
            actor.x = 76;
            actor.z = 22.5;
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
      Math.hypot(actor.x - bayTarget.destX, actor.z - bayTarget.destZ) <= 0.45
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
        cab: built.cab,
        wheels: built.wheels,
        x: 84,
        z: 22.5,
        yaw: Math.PI / 2,
        speed: 10.5,
        dispatchedIn: false,
        departing: false,
        waypoints: []
      };
      deliveryActors.set(d.id, actor);
    }

    if (!actor.dispatchedIn && (d.status === 'awaiting_receive' || d.remainingSec <= Math.min(12.0, d.totalSec * 0.7))) {
      actor.dispatchedIn = true;
      actor.group.visible = true;
      actor.waypoints = [
        { x: -8.5, z: 22.5 },
        { x: -8.5, z: 6.2 },
        { x: -13.2, z: 6.2 },
        { x: -13.2, z: -6.2, finalYaw: Math.PI }
      ];
    }
  }

  for (const [id, actor] of deliveryActors.entries()) {
    if (!activeIds.has(id) && !actor.departing) {
      actor.departing = true;
      actor.group.visible = true;
      if (actor.z > 18.0 && actor.x > 12) {
        actor.waypoints = [{ x: -8.5, z: 22.5 }, { x: 10.5, z: 22.5 }, { x: 84, z: 25.5, stopAtEnd: false }];
      } else {
        actor.waypoints = [
          { x: -13.2, z: 6.2 },
          { x: 10.5, z: 6.2 },
          { x: 10.5, z: 25.5 },
          { x: 84, z: 25.5, stopAtEnd: false }
        ];
      }
    }

    if (actor.group.visible) {
      stepVehicleKinematics(actor, simDtSec);
      actor.group.position.set(actor.x, 0.08, actor.z);
      actor.group.rotation.y = actor.yaw;
    }

    if (actor.departing && (actor.x >= 80 || actor.waypoints.length === 0)) {
      scene.remove(actor.group);
      deliveryActors.delete(id);
    }
  }
}

function initAmbientHighwayTraffic() {
  ambientTraffic.length = 0;
  const specs = [
    { x: -45, z: 25.5, speed: 11.0, dir: 1, color: '#3b82f6' },
    { x: 24, z: 25.5, speed: 12.6, dir: 1, color: '#e2e8f0' },
    { x: 38, z: 22.5, speed: 11.4, dir: -1, color: '#64748b' },
    { x: -20, z: 22.5, speed: 10.5, dir: -1, color: '#94a3b8' }
  ];
  for (const sp of specs) {
    const built = createTaxiMeshGroup(sp.color, false, false);
    scene.add(built.group);
    ambientTraffic.push({ ...sp, group: built.group, wheels: built.wheels, headlights: built.headlights });
  }
}

function initWeatherParticles() {
  const count = 110;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 90;
    positions[i * 3 + 1] = Math.random() * 22 + 1;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 70;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  weatherPoints = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.30, transparent: true, opacity: 0.8 })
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
  camCtrl.distance = clamp(camCtrl.distance - delta * 20, 22, 85);
  syncCameraTransform();
}

export function resetCameraView() {
  camCtrl.targetX = 0;
  camCtrl.targetZ = -1.5;
  camCtrl.distance = 52;
  camCtrl.yaw = 0.35;
  syncCameraTransform();
}

function updateHoverHighlight(clientX, clientY) {
  if (!canvas || !camera || !hoverHighlightMesh) return;
  const now = performance.now();
  if (now - lastHoverRayMs < 35) return;
  lastHoverRayMs = now;

  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);

  const hits = raycaster.intersectObjects(clickablePickTargets.map((t) => t.mesh), false);
  if (hits.length > 0) {
    const found = clickablePickTargets.find((t) => t.mesh === hits[0].object);
    if (found && found.bounds) {
      hoverHighlightMesh.visible = true;
      hoverHighlightMesh.position.set(found.bounds.cx, 0.16, found.bounds.cz);
      hoverHighlightMesh.scale.set(found.bounds.w, 1, found.bounds.d);
      canvas.style.cursor = 'pointer';
      setHoveredPick({
        kind: found.kind,
        zoneId: found.zoneId || null,
        slotId: found.slotId || null,
        sectorId: found.sectorId || null,
        title: found.title || '',
        sub: found.sub || '',
        worldX: found.bounds.cx,
        worldZ: found.bounds.cz
      });
      return;
    }
  }

  hoverHighlightMesh.visible = false;
  canvas.style.cursor = camCtrl.isDragging ? 'grabbing' : 'grab';
  setHoveredPick(null);
}

function handleSceneClick(clientX, clientY) {
  if (!canvas || !camera) return;
  const rect = canvas.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);

  const state = getState();

  // 1. Клик по ожидающему приёмки грузовику снабжения
  for (const d of state.warehouse.deliveries || []) {
    if (d.status !== 'awaiting_receive') continue;
    const actor = deliveryActors.get(d.id);
    if (actor && raycaster.intersectObjects(actor.group.children, true).length > 0) {
      openWaybillModal(d.id);
      return;
    }
  }

  // 2. Клик по машине, ждущей ручной подмены/обслуживания на посту
  for (const car of state.cars) {
    const canManual =
      car.status === 'awaiting_manual' ||
      ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask?.pausedWorkerAway);
    if (!canManual || !car.serviceTask?.arrivedAtBay || car.tirePenaltyBreakdown) continue;
    const actor = taxiActors.get(car.id);
    if (actor && raycaster.intersectObjects(actor.group.children, true).length > 0) {
      openMiniGameForWaitingCar(car.id);
      return;
    }
  }

  // 3. Клик по зданиям, свободным слотам или некупленной земле
  const hits = raycaster.intersectObjects(clickablePickTargets.map((t) => t.mesh), false);
  if (hits.length > 0) {
    const found = clickablePickTargets.find((t) => t.mesh === hits[0].object);
    if (!found) return;

    if (found.kind === 'building' && found.zoneId) {
      if (isStationBroken(found.zoneId)) {
        openStationRepairMiniGame(found.zoneId);
        return;
      }
      setSelectedBuilding(found.zoneId);
      return;
    }
    if (found.kind === 'slot' && found.slotId) {
      setSelectedSlot(found.slotId);
      return;
    }
    if (found.kind === 'sector' && found.sectorId) {
      setSelectedSector(found.sectorId);
    }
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
    if (!camCtrl.isDragging) {
      updateHoverHighlight(e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - camCtrl.startX;
    const dy = e.clientY - camCtrl.startY;
    if (Math.hypot(dx, dy) > 5) camCtrl.dragMoved = true;

    if (camCtrl.button === 2) {
      camCtrl.yaw = clamp(camCtrl.startYaw - dx * 0.006, -0.55, 1.25);
    } else {
      const panScale = camCtrl.distance * 0.0016;
      const cosY = Math.cos(camCtrl.yaw);
      const sinY = Math.sin(camCtrl.yaw);
      camCtrl.targetX = clamp(camCtrl.startTargetX - (dx * cosY + dy * sinY) * panScale, -42, 42);
      camCtrl.targetZ = clamp(camCtrl.startTargetZ - (-dx * sinY + dy * cosY) * panScale, -32, 24);
    }
    syncCameraTransform();
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!camCtrl.isDragging) return;
    camCtrl.isDragging = false;
    if (!camCtrl.dragMoved && e.button === 0) handleSceneClick(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointercancel', () => { camCtrl.isDragging = false; });
  canvas.addEventListener('pointerleave', () => {
    if (hoverHighlightMesh) hoverHighlightMesh.visible = false;
    setHoveredPick(null);
  });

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

// Срочные 3D-маячки + всплывающая hover-табличка при наведении на здание/слот/землю
function renderSceneDomMarkers() {
  if (!markersLayer || !camera || !canvas) return;
  const state = getState();
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width < 10) return;

  const htmlParts = [];

  // 1. Всплывающая подсказка наведённого объекта
  const hov = state.runtime.hoveredPick;
  if (hov && !state.runtime.activeMiniGame && !state.runtime.daySummaryReport) {
    const pt = projectWorldToScreen(hov.worldX, 3.6, hov.worldZ, width, height);
    if (pt) {
      htmlParts.push(`
        <div class="building-hover-tooltip" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px">
          <strong>${hov.title}</strong>
          <span>${hov.sub} · ${L('Клик — открыть', 'Click to open')}</span>
        </div>
      `);
    }
  }

  // 2. Грузовики снабжения, ждущие ручной приёмки накладной
  for (const d of state.warehouse.deliveries || []) {
    if (d.status !== 'awaiting_receive') continue;
    const actor = deliveryActors.get(d.id);
    if (!actor) continue;
    const pt = projectWorldToScreen(actor.x, 2.8, actor.z, width, height);
    if (!pt) continue;
    htmlParts.push(`
      <button class="taxi-beacon-pin manual" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="open-waybill" data-id="${d.id}">
        ${svgIcon('box', 15)}
        <span>${L('ПРИНЯТЬ ГРУЗ', 'SIGN WAYBILL')}</span>
      </button>
    `);
  }

  // 3. Маркеры машин: перерыв, ручная подмена, 5-мин штраф СТО, нехватка расходников
  for (const car of state.cars) {
    const actor = taxiActors.get(car.id);
    if (!actor) continue;

    if (car.tirePenaltyBreakdown && car.serviceTask) {
      const pt = projectWorldToScreen(actor.x, 2.55, actor.z, width, height);
      if (!pt) continue;
      const rem = Math.max(0, Math.ceil(car.hardLockRealSec || car.serviceTask.remainingSec || 0));
      const mm = Math.floor(rem / 60);
      const ss = String(rem % 60).padStart(2, '0');
      htmlParts.push(`
        <div class="taxi-beacon-pin broken-station" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px">
          ${svgIcon('tire', 14)}
          <span>${L('СТО ШТРАФ', 'TIRE LOCK')} ${mm}:${ss}</span>
        </div>
      `);
      continue;
    }

    if (car.status === 'awaiting_manual' && car.serviceTask) {
      const pt = projectWorldToScreen(actor.x, 2.55, actor.z, width, height);
      if (!pt) continue;
      const iconName = car.serviceTask.type === 'refuel' ? 'fuel' : car.serviceTask.type === 'wash' ? 'droplet' : car.serviceTask.type === 'tire_change' ? 'tire' : 'wrench';
      if (!car.serviceTask.arrivedAtBay) {
        htmlParts.push(`
          <div class="taxi-beacon-pin resting" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px">
            ${svgIcon(iconName, 13)}
            <span>${L('ЕДЕТ НА ПОСТ', 'TO BAY')}</span>
          </div>
        `);
      } else {
        const sh = getActiveShiftStatus(car.serviceTask.roleId);
        const reason = sh.isOnBreak
          ? `${getBreakReasonLabel(sh.breakKind).toUpperCase()} (${Math.ceil(sh.breakRemainingSec)}с)`
          : L('ПОДМЕНИТЬ ВРУЧНУЮ', 'MANUAL SERVICE');
        htmlParts.push(`
          <button class="taxi-beacon-pin manual" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="open-bay-minigame" data-car-id="${car.id}">
            ${svgIcon(iconName, 15)}
            <span>${reason}</span>
          </button>
        `);
      }
    } else if ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask) {
      const pt = projectWorldToScreen(actor.x, 2.45, actor.z, width, height);
      if (!pt) continue;
      const iconName = car.serviceTask.type === 'refuel' ? 'fuel' : car.serviceTask.type === 'wash' ? 'droplet' : car.serviceTask.type === 'tire_change' ? 'tire' : 'wrench';
      if (!car.serviceTask.arrivedAtBay) {
        htmlParts.push(`
          <div class="taxi-beacon-pin resting" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px">
            ${svgIcon(iconName, 13)}
            <span>${L('ЕДЕТ НА ПОСТ', 'TO BAY')}</span>
          </div>
        `);
      } else if (car.serviceTask.pausedNoStock) {
        htmlParts.push(`
          <button class="taxi-beacon-pin broken-station" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="open-hub" data-hub="supply" data-sub="warehouse">
            ${svgIcon('alert', 14)}
            <span>${L('НЕТ РАСХОДНИКОВ!', 'NO SUPPLIES!')}</span>
          </button>
        `);
      } else if (car.serviceTask.pausedWorkerAway) {
        const sh = getActiveShiftStatus(car.serviceTask.roleId);
        const reason = sh.isOnBreak
          ? `${getBreakReasonLabel(sh.breakKind)} ${Math.ceil(sh.breakRemainingSec)}с · ${L('ПОДМЕНИТЬ', 'COVER')}`
          : L('СМЕНА УШЛА · ДОДЕЛАТЬ', 'SHIFT OFF · FINISH');
        htmlParts.push(`
          <button class="taxi-beacon-pin manual" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="open-bay-minigame" data-car-id="${car.id}">
            ${svgIcon(iconName, 14)}
            <span>${reason}</span>
          </button>
        `);
      } else {
        const rem = Math.ceil(car.serviceTask.remainingSec || 0);
        const pct = Math.round(clamp(1 - car.serviceTask.remainingSec / Math.max(0.5, car.serviceTask.totalSec), 0, 1) * 100);
        htmlParts.push(`
          <div class="taxi-beacon-pin progress" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px">
            ${svgIcon(iconName, 13)}
            <span>${pct}% (${rem}с)</span>
          </div>
        `);
      }
    } else if (car.status === 'idle' && !car.isBroken && actor.z <= 17.5 && checkCarReadyForTrip(car).ready) {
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
      }
    }
  }

  // 4. Значки поломок станций и строек
  for (const stationId of ['fuel_station', 'car_wash', 'workshop', 'tire_center']) {
    if (!isStationBroken(stationId)) continue;
    const b = getZoneScaffoldBounds(stationId, state);
    const pt = projectWorldToScreen(b.cx, 3.6, b.cz + 1.5, width, height);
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
      <button class="taxi-beacon-pin manual" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="inspect-building" data-zone="${z.id}">
        ${svgIcon('wrench', 14)}
        <span>${L('СТРОЙКА', 'BUILD')} ${pct}%</span>
      </button>
    `);
  }

  // 5. Значки отлучек работников над зданиями, когда там нет машины на посту
  for (const roleCfg of Object.values(CONFIG.STAFF_ROLES)) {
    if (roleCfg.zoneId && getZoneLevel(roleCfg.zoneId) < 1) continue;
    const sh = getActiveShiftStatus(roleCfg.id);
    if (!sh.isOnBreak) continue;
    const b = getZoneScaffoldBounds(roleCfg.zoneId, state);
    const pt = projectWorldToScreen(b.cx, 4.4, b.cz, width, height);
    if (!pt) continue;
    htmlParts.push(`
      <button class="taxi-beacon-pin resting" style="left:${Math.round(pt.x)}px;top:${Math.round(pt.y)}px" data-action="inspect-building" data-zone="${roleCfg.zoneId}">
        ${svgIcon('coffee', 13)}
        <span>${getBreakReasonLabel(sh.breakKind)} (${Math.ceil(sh.breakRemainingSec)}с)</span>
      </button>
    `);
  }

  // 6. Плавающие фидбеки денег и событий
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
    .map((z) => `${z.id}:${z.level}:${z.slotId || ''}:${z.isConstructing ? 1 : 0}:${z.isBroken ? 1 : 0}`)
    .join('|');
  const lPart = Object.entries(state.landSectors || {})
    .map(([k, v]) => `${k}:${v ? 1 : 0}`)
    .join('|');
  const sPart = Object.keys(state.staff)
    .map((roleId) => {
      const sh = getActiveShiftStatus(roleId);
      return `${roleId}:${sh.isAvailable ? 1 : 0}`;
    })
    .join('|');
  return `${zPart}__${lPart}__${sPart}__${state.settings.lang}`;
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
  scene.fog = new THREE.Fog('#b8c8be', 70, 180);

  camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 280);
  syncCameraTransform();

  hemiLight = new THREE.HemisphereLight(0xe2f1ff, 0x262b36, 0.78);
  scene.add(hemiLight);

  sunLight = new THREE.DirectionalLight(0xfffbeb, 1.08);
  sunLight.position.set(36, 48, 28);
  sunLight.castShadow = !getState().settings.lowGraphics;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 150;
  const d = 56;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0006;
  scene.add(sunLight);

  groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(360, 360),
    new THREE.MeshLambertMaterial({ color: '#586e54' })
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // Лёгкая 3D-рамка подсветки при наведении мыши на здание/слот/землю
  const ringGeo = new THREE.BoxGeometry(1, 0.28, 1);
  const edges = new THREE.EdgesGeometry(ringGeo);
  hoverHighlightMesh = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0xffb800 })
  );
  hoverHighlightMesh.visible = false;
  scene.add(hoverHighlightMesh);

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
      if (Math.abs(a.x + 8.5) < 5.0 && a.z > 9.0 && a.z < 22.0) {
        vehicleAtGate = true;
        break;
      }
    }
    if (!vehicleAtGate) {
      for (const d of deliveryActors.values()) {
        if (Math.abs(d.x + 8.5) < 5.5 && d.z > 8.5 && d.z < 22.0) {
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
    for (const rd of radarDishes) rd.rotation.y += simDt * 1.4;
    for (const sb of spinningBeacons) sb.beacon.rotation.y += simDt * sb.speed;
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
      if (tv.dir > 0 && tv.x > 88) tv.x = -88;
      if (tv.dir < 0 && tv.x < -88) tv.x = 88;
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
        if (py < 0.2) py = 22;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }
  }

  renderer.render(scene, camera);
  renderSceneDomMarkers();
}

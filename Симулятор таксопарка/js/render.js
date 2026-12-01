// js/render.js
// Расширенный 3D WebGL-мир таксопарка на Three.js:
// увеличенный двор (56x35.5), шоссе на Z=24, 5 секторов земли, 12 слотов и 16 зданий с подсветкой наведения

import * as THREE from './vendor/three.module.min.js';
import { CONFIG } from './config.js';
import {
  getState,
  clamp,
  getCurrentCityConfig,
  getCurrentPark,
  getParkRt,
  isBackgroundSim,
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
  getSlotConfig,
  getSectorBounds,
  getParkFenceLevel,
  getInflatableBonuses
} from './buildings.js';
import {
  isElectricCar,
  checkCarReadyForTrip,
  doesCarNeedBaseService,
  openMiniGameForWaitingCar,
  markCarArrivedAtBay,
  getManualBayActionLabel
} from './cars.js';
import { getDriverAssignedToCar, isDriverOnActiveBreak, getDriverBreakLabel } from './drivers.js';
import { openWaybillModal } from './warehouse.js';
import { isAutoDispatchActive, markTripDepartedView } from './orders.js';
import {
  SHARED_GEOS,
  PICK_MAT,
  getLambertMat,
  getBasicMat,
  addBox,
  addGroundPlane,
  addRoadArrow,
  addSignBoard,
  addStaffWorkerFigure,
  addShopParkingPocket,
  buildLandSectorVisual,
  buildEmptySlotPad,
  buildOptionalBuilding3D,
  buildCoreBuildings3D,
  getCoreDelta
} from './buildings3d.js';
import { createDetailedCarMesh, getCarVisualKey } from './cars3d.js';

const TRUCK_WHEEL_GEO = new THREE.CylinderGeometry(0.28, 0.28, 0.24, 12);
TRUCK_WHEEL_GEO.rotateZ(Math.PI / 2);
TRUCK_WHEEL_GEO.userData.shared = true;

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
let zonesDirty = true;

const taxiActors = new Map();
const deliveryActors = new Map();
const ambientTraffic = [];
const commercialVisitors = [];
let visitorSpawnAcc = 1.5;
const spinningBeacons = [];
const lampBulbs = [];
const nightWindowMatCache = new Map();
const constructionAnimators = [];
const radarDishes = [];
const inflatableAnimators = [];
const staffFigures = Object.create(null);
let barrierArmPivot = null;
let weatherPoints = null;
let animClock = 0;

let lastHoverRayMs = 0;
let lastHoveredPickKey = '';
let hoverCursor = 'grab';

let viewportWidth = 1280;
let viewportHeight = 720;
let sceneDirty = true;
let shadowNeedsUpdate = true;
let markersForceUpdate = true;
let lastRenderMs = 0;
let lastShadowMs = 0;
let lastMarkersMs = 0;
let lastLightingKey = '';
let lastWeatherSeason = -1;
let lastAppliedLowGraphics = null;
let lastAppliedLang = null;

let cachedParkingBaysCityId = '';
let cachedParkingBays = [];

const activeCarIdsSet = new Set();
const activeDeliveryIdsSet = new Set();
const markerNodes = new Map();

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
const clickablePickMeshes = [];

function escapeMarkerHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (typeof obj.dispose === 'function' && obj.isInstancedMesh) {
      obj.dispose();
    }
    if (obj.geometry && !obj.geometry.userData?.shared) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !m.userData?.shared) {
          m.map?.dispose();
          m.dispose();
        }
      }
    }
  });
}

function optimizeStaticGroup(group, dynamicRootsSet = new Set()) {
  if (!group) return;
  group.updateMatrixWorld(true);
  const buckets = new Map();

  function walk(obj, insideDynamic) {
    const isDyn = insideDynamic || dynamicRootsSet.has(obj);
    if (!isDyn && obj.isMesh && obj.material !== PICK_MAT) {
      const geo = obj.geometry;
      if (geo === SHARED_GEOS.UNIT_BOX || geo === SHARED_GEOS.UNIT_PLANE) {
        const mat = obj.material;
        const key = `${geo.uuid}|${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
        let b = buckets.get(key);
        if (!b) {
          b = { geo, mat, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, items: [] };
          buckets.set(key, b);
        }
        b.items.push({ mesh: obj, matrix: obj.matrixWorld.clone() });
      } else {
        obj.matrixAutoUpdate = false;
      }
    }
    if (obj.children && obj.children.length > 0) {
      for (let i = 0; i < obj.children.length; i += 1) {
        walk(obj.children[i], isDyn);
      }
    }
  }

  walk(group, false);

  for (const b of buckets.values()) {
    if (b.items.length < 2) {
      b.items[0].mesh.matrixAutoUpdate = false;
      continue;
    }
    const im = new THREE.InstancedMesh(b.geo, b.mat, b.items.length);
    im.castShadow = b.castShadow;
    im.receiveShadow = b.receiveShadow;
    im.frustumCulled = false;
    im.matrixAutoUpdate = false;
    for (let i = 0; i < b.items.length; i += 1) {
      im.setMatrixAt(i, b.items[i].matrix);
      const m = b.items[i].mesh;
      if (m.parent) m.parent.remove(m);
    }
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  }

  function pruneEmptyGroups(obj) {
    for (let i = obj.children.length - 1; i >= 0; i -= 1) {
      const child = obj.children[i];
      if (!dynamicRootsSet.has(child) && child.isGroup) {
        pruneEmptyGroups(child);
        if (child.children.length === 0) {
          obj.remove(child);
        }
      }
    }
  }
  pruneEmptyGroups(group);
}

function getNightWindowMat(litHex = 0xfef08a) {
  const key = String(litHex);
  if (!nightWindowMatCache.has(key)) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    mat.userData = { shared: true, litHex, dayHex: 0x334155 };
    nightWindowMatCache.set(key, mat);
  }
  return nightWindowMatCache.get(key);
}

function syncStaffFiguresVisibility() {
  let changed = false;
  for (const [roleId, fig] of Object.entries(staffFigures)) {
    if (!fig) continue;
    const avail = getActiveShiftStatus(roleId).isAvailable;
    if (fig.visible !== avail) {
      fig.visible = avail;
      changed = true;
    }
  }
  if (changed) sceneDirty = true;
}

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

function getParkingBaysForCity(cityCfg = getCurrentCityConfig()) {
  const id = cityCfg?.id || '';
  if (cachedParkingBaysCityId === id && cachedParkingBays.length > 0) {
    return cachedParkingBays;
  }
  const d = getCoreDelta('parking_canopy', cityCfg);
  cachedParkingBaysCityId = id;
  cachedParkingBays = PARKING_BAYS.map((bp) => ({ x: bp.x + d.dx, z: bp.z + d.dz, yaw: bp.yaw }));
  return cachedParkingBays;
}

function getServiceBaySpots(zoneId) {
  const cityCfg = getCurrentCityConfig();
  if (zoneId === 'tire_center') {
    const slotId = getState().zones.tire_center?.slotId;
    const slotCfg = slotId ? getSlotConfig(slotId, cityCfg) : null;
    if (slotCfg) {
      const yaw = slotCfg.yaw || 0;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const fwdZ = 3.5;
      return [-1.4, 1.4, 0].map((lx) => ({
        x: slotCfg.x + lx * cosY + fwdZ * sinY,
        z: slotCfg.z - lx * sinY + fwdZ * cosY,
        yaw
      }));
    }
  }
  const d = getCoreDelta(zoneId, cityCfg);
  if (zoneId === 'fuel_station') {
    return [
      { x: -18.2 + d.dx, z: -3.6 + d.dz, yaw: Math.PI },
      { x: -14.9 + d.dx, z: -3.6 + d.dz, yaw: Math.PI },
      { x: -19.8 + d.dx, z: -7.8 + d.dz, yaw: Math.PI }
    ];
  }
  if (zoneId === 'car_wash') {
    return [
      { x: 18.1 + d.dx, z: 1.0 + d.dz, yaw: Math.PI },
      { x: 21.5 + d.dx, z: 1.0 + d.dz, yaw: Math.PI }
    ];
  }
  const wsLvl = getZoneLevel('workshop');
  if (wsLvl <= 1) {
    return [
      { x: 17.2 + d.dx, z: -10.5 + d.dz, yaw: 0 },
      { x: 17.2 + d.dx, z: -6.8 + d.dz, yaw: 0 }
    ];
  }
  return [
    { x: 16.5 + d.dx, z: -6.8 + d.dz, yaw: 0 },
    { x: 20.4 + d.dx, z: -6.8 + d.dz, yaw: 0 }
  ];
}

function addUrbanTree(parent, x, z, scale = 1.0, seasonIndex = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const castS = Math.abs(x) <= 36 && Math.abs(z) <= 26;
  addBox(g, 0.9 * scale, 0.14, 0.9 * scale, '#3f4652', 0, 0, 0, { castShadow: false });
  addBox(g, 0.28 * scale, 1.15 * scale, 0.28 * scale, '#4a3728', 0, 0.1, 0, { castShadow: castS });

  const palettes = ['#5c9454', '#468238', '#c4782b', '#d4dee8'];
  const crown = new THREE.Mesh(SHARED_GEOS.UNIT_ICO, getLambertMat(palettes[seasonIndex] || palettes[0]));
  crown.scale.setScalar(1.12 * scale);
  crown.position.y = 1.9 * scale;
  crown.castShadow = castS;
  g.add(crown);
  parent.add(g);
}

function getZoneScaffoldBounds(zoneId, state = getState()) {
  const z = state.zones[zoneId];
  if (z?.slotId) {
    const s = getSlotConfig(z.slotId);
    if (s) {
      if (zoneId === 'roadside_fuel' || s.slotType === 'across_road') {
        return { cx: s.x, cz: s.z, w: 16.6, d: 11.0, h: 5.4 };
      }
      if (s.slotType === 'inflatable' || zoneId.startsWith('inflatable_')) {
        return { cx: s.x, cz: s.z, w: 2.6, d: 2.6, h: 3.6 };
      }
      return { cx: s.x, cz: s.z, w: 6.8, d: 5.6, h: 4.5 };
    }
  }
  const d = getCoreDelta(zoneId);
  switch (zoneId) {
    case 'parking_canopy': {
      const targetLvl = z?.targetLevel || z?.level || 1;
      if (targetLvl <= 1) return { cx: -4.0 + d.dx, cz: -0.3 + d.dz, w: 9.8, d: 4.8, h: 4.2 };
      if (targetLvl === 2) return { cx: 0 + d.dx, cz: -0.3 + d.dz, w: 18.0, d: 4.8, h: 4.2 };
      return { cx: 0 + d.dx, cz: -3.0 + d.dz, w: 18.0, d: 10.2, h: 4.4 };
    }
    case 'fuel_station': return { cx: -19.5 + d.dx, cz: -6.0 + d.dz, w: 10.2, d: 12.2, h: 4.4 };
    case 'car_wash': return { cx: 19.5 + d.dx, cz: 1.0 + d.dz, w: 9.2, d: 8.0, h: 4.2 };
    case 'workshop': return { cx: 18.5 + d.dx, cz: -10.5 + d.dz, w: 10.2, d: 8.2, h: 4.4 };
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
    SHARED_GEOS.UNIT_DODEC,
    getLambertMat('#cbd5e1', { transparent: true, opacity: 0.45 })
  );
  dustMesh.position.set(0, 1.0, 0);
  g.add(dustMesh);

  parent.add(g);
  constructionAnimators.push({
    root: g,
    zoneId,
    phase: Math.random() * Math.PI * 2,
    hoistPivot,
    hoistLoad,
    warnBeacon,
    hammerArm,
    dustMesh
  });
}

function addSurroundingBuilding(parent, w, h, d, wallHex, trimHex, x, z, floors = 3, winHex = 0xfef08a, beaconTop = false) {
  addBox(parent, w, h, d, wallHex, x, 0, z, { castShadow: false });
  addBox(parent, w + 0.3, 0.35, d + 0.3, trimHex, x, h, z, { castShadow: false });
  const winMat = getNightWindowMat(winHex);
  for (let f = 0; f < floors; f += 1) {
    const wy = 1.1 + f * ((h - 1.4) / Math.max(1, floors));
    const strip = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, winMat);
    strip.scale.set(Math.max(0.001, w * 0.78), 0.52, d + 0.08);
    strip.position.set(x, wy, z);
    strip.castShadow = false;
    strip.receiveShadow = false;
    parent.add(strip);
  }
  if (beaconTop) {
    const b = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, getBasicMat(0xef4444));
    b.scale.set(0.45, 0.45, 0.45);
    b.position.set(x, h + 0.7, z);
    b.castShadow = false;
    b.receiveShadow = false;
    parent.add(b);
  }
}

function getAmbientRoadsideShopsForCity(cityCfg = getCurrentCityConfig()) {
  const lay = cityCfg.layout;
  const fuelRight = (lay?.acrossFuelX ?? 18.0) > 0;
  const biome = cityCfg.biome || 'rural';
  const titles = {
    rural: [
      { ru: 'СЕЛЬПО • ПРОДУКТЫ', en: 'COUNTRY GROCERY', wall: '#6b5b4b', accent: '#eab308' },
      { ru: 'ХОЗТОВАРЫ И ХЛЕБ', en: 'FARM HARDWARE', wall: '#78350f', accent: '#f59e0b' }
    ],
    village: [
      { ru: 'СЕЛЬМАГ 24', en: 'VILLAGE MARKET', wall: '#7c3f2c', accent: '#22c55e' },
      { ru: 'СВЕЖАЯ ВЫПЕЧКА', en: 'FRESH BAKERY', wall: '#854d0e', accent: '#fbbf24' }
    ],
    town: [
      { ru: 'ГАСТРОНОМ «У ДОМА»', en: 'TOWN GROCER', wall: '#475569', accent: '#38bdf8' },
      { ru: 'АПТЕКА • МАРКЕТ', en: 'PHARMACY & SHOP', wall: '#334155', accent: '#10b981' }
    ],
    city: [
      { ru: 'СУПЕРМАРКЕТ 24/7', en: 'SUPERMARKET 24/7', wall: '#1e293b', accent: '#f59e0b' },
      { ru: 'КОФЕЙНЯ • ЭКСПРЕСС', en: 'COFFEE EXPRESS', wall: '#172554', accent: '#38bdf8' }
    ],
    metro: [
      { ru: 'СИТИ-МАРКЕТ 24/7', en: 'CITY EXPRESS 24/7', wall: '#0f172a', accent: '#22d3ee' },
      { ru: 'ГАСТРО-БУТИК', en: 'GASTRO BOUTIQUE', wall: '#111827', accent: '#10b981' }
    ]
  };
  const pair = titles[biome] || titles.rural;
  const x1 = fuelRight ? -24.0 : 24.0;
  const x2 = fuelRight ? 43.0 : -43.0;
  return [
    { id: 'amb_shop_1', x: x1, z: 40.6, yaw: Math.PI, ...pair[0] },
    { id: 'amb_shop_2', x: x2, z: 40.6, yaw: Math.PI, ...pair[1] }
  ];
}

function buildAmbientRoadsideShop3D(parent, shopSpec) {
  const g = new THREE.Group();
  g.position.set(shopSpec.x, 0, shopSpec.z);
  g.rotation.y = shopSpec.yaw || Math.PI;

  addBox(g, 7.2, 0.1, 5.4, '#272c35', 0, 0, 0, { castShadow: false });
  addShopParkingPocket(g, 4.4, 2); // Парковка у магазина на 2 авто + дорожка ко входу
  // Сплошной асфальтовый съезд с шоссе к парковке магазина
  addBox(g, 7.2, 0.072, 3.0, '#1b1f26', 0, 0.01, 6.9, { castShadow: false });

  addBox(g, 5.8, 2.8, 3.4, shopSpec.wall, 0, 0.1, -0.4);
  addBox(g, 6.05, 0.24, 3.65, '#11161f', 0, 2.9, -0.4);
  addBox(g, 6.1, 0.1, 3.7, shopSpec.accent, 0, 3.14, -0.4, { castShadow: false });
  // Витрины и входная дверь магазина
  addBox(g, 1.8, 1.4, 0.12, '#bae6fd', -1.55, 0.75, 1.28, { castShadow: false });
  addBox(g, 1.8, 1.4, 0.12, '#bae6fd', 1.55, 0.75, 1.28, { castShadow: false });
  addBox(g, 1.15, 2.0, 0.14, '#0f172a', 0, 0.12, 1.28);
  addBox(g, 2.2, 0.2, 1.2, shopSpec.accent, 0, 2.2, 1.55);
  addSignBoard(g, L(shopSpec.ru, shopSpec.en), 5.2, 0.62, '#11161f', shopSpec.accent, 0, 3.55, 1.35, 0, { renderer });
  parent.add(g);
}

function buildBiomeSurroundings(parent, cityCfg, seasonIndex) {
  const biome = cityCfg.biome || 'rural';

  // Придорожные магазины вдоль трассы с собственными парковками для покупателей
  for (const shopSpec of getAmbientRoadsideShopsForCity(cityCfg)) {
    buildAmbientRoadsideShop3D(parent, shopSpec);
  }

  if (biome === 'rural') {
    const fieldHex = seasonIndex === 3 ? '#cbd5e1' : seasonIndex === 2 ? '#8f7543' : '#9a8c45';
    addGroundPlane(parent, 52, 34, fieldHex, -74, 0.02, -52);
    addGroundPlane(parent, 52, 34, '#6b8042', 74, 0.02, -52);
    addBox(parent, 9.5, 4.6, 7.2, '#7f2d22', -64, 0.05, -46, { castShadow: false });
    addBox(parent, 10.2, 0.8, 7.8, '#4a3728', -64, 4.65, -46, { castShadow: false });
    const silo = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#94a3b8'));
    silo.scale.set(1.9, 8.2, 1.9);
    silo.position.set(-56, 4.1, -47);
    silo.castShadow = false;
    parent.add(silo);
    // Уникальная сельская водонапорная башня и ветряк
    addBox(parent, 1.4, 7.0, 1.4, '#57534e', 62, 0.05, -46, { castShadow: false });
    const waterTank = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#7c4a2d'));
    waterTank.scale.set(2.2, 2.6, 2.2);
    waterTank.position.set(62, 8.3, -46);
    waterTank.castShadow = false;
    parent.add(waterTank);
    for (const [hx, hz] of [[-60, -8], [-57, -12], [60, -12], [64, 5]]) {
      const hay = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#ca8a04'));
      hay.scale.set(0.95, 1.6, 0.95);
      hay.rotation.z = Math.PI / 2;
      hay.position.set(hx, 0.9, hz);
      hay.castShadow = false;
      parent.add(hay);
    }
    for (const [tx, tz, sc] of [[-56, -26, 1.2], [-36, -42, 1.15], [-10, -44, 1.2], [14, -44, 1.1], [46, -40, 1.2], [58, -24, 1.1], [-58, 8, 1.1], [58, 10, 1.1]]) {
      addUrbanTree(parent, tx, tz, sc, seasonIndex);
    }
  } else if (biome === 'village') {
    const cottages = [
      [-62, -44, '#8b5e3c', '#7c2d12'], [-46, -48, '#d6ccb8', '#334155'], [-24, -48, '#92400e', '#1e293b'],
      [8, -48, '#cbd5e1', '#7f1d1d'], [34, -48, '#a16207', '#1e293b'], [58, -44, '#78716c', '#14532d'],
      [-60, -14, '#b45309', '#1e293b'], [60, -12, '#d6d3d1', '#7c2d12'],
      [-36, 55, '#9a6b42', '#334155'], [32, 55, '#cbd5e1', '#7f1d1d']
    ];
    for (const [cx, cz, wall, roof] of cottages) {
      addSurroundingBuilding(parent, 6.4, 3.2, 5.2, wall, roof, cx, cz, 1, 0xfef08a);
      addBox(parent, 0.7, 1.2, 0.7, '#475569', cx + 1.4, 3.5, cz - 1.0, { castShadow: false });
    }
    // Деревенская часовня-башня на пригорке
    addBox(parent, 4.2, 6.8, 4.2, '#f8fafc', 0, 0.05, -50, { castShadow: false });
    addBox(parent, 2.2, 3.4, 2.2, '#eab308', 0, 6.85, -50, { castShadow: false });
    for (const [tx, tz, sc] of [[-55, -30, 1.15], [-14, -43, 1.1], [22, -43, 1.15], [55, -30, 1.15], [-56, 4, 1.1], [56, 4, 1.1]]) {
      addUrbanTree(parent, tx, tz, sc, seasonIndex);
    }
  } else if (biome === 'town') {
    const blocks = [
      [-60, -48, 14, 10.5, 8.5, '#64748b', '#334155', 4],
      [-28, -50, 16, 11.5, 8.5, '#7c5342', '#292524', 4],
      [6, -50, 15, 11.0, 8.5, '#6b7280', '#1e293b', 4],
      [42, -48, 15, 12.0, 8.5, '#57534e', '#1e293b', 4],
      [-62, -14, 10, 9.5, 14.0, '#64748b', '#1e293b', 3],
      [62, -14, 10, 10.0, 14.0, '#78716c', '#1e293b', 3],
      [-36, 56, 15, 10.0, 8.0, '#64748b', '#334155', 4],
      [32, 56, 16, 10.5, 8.0, '#7c5342', '#1e293b', 4]
    ];
    for (const [bx, bz, bw, bh, bd, wall, trim, fl] of blocks) {
      addSurroundingBuilding(parent, bw, bh, bd, wall, trim, bx, bz, fl, 0xfde68a);
    }
    for (const [tx, tz, sc] of [[-52, 35, 1.05], [4, 36, 1.05], [54, 35, 1.05], [-10, -40, 1.0], [22, -40, 1.0]]) {
      addUrbanTree(parent, tx, tz, sc, seasonIndex);
    }
  } else if (biome === 'city') {
    const towers = [
      [-64, -52, 14, 19, 12, '#334155', '#1e293b', 7],
      [-36, -54, 15, 22, 12, '#273244', '#0f172a', 8],
      [-4, -54, 16, 20, 12, '#3b4252', '#1e293b', 7],
      [28, -54, 15, 24, 12, '#1e293b', '#0284c7', 9],
      [62, -52, 14, 21, 12, '#334155', '#0f172a', 8],
      [-64, -14, 11, 16, 16, '#2b3445', '#1e293b', 6],
      [64, -14, 11, 17, 16, '#2b3445', '#1e293b', 6],
      [-38, 58, 18, 13, 10, '#1e293b', '#ffb800', 5],
      [34, 58, 18, 15, 10, '#273244', '#38bdf8', 5]
    ];
    for (const [bx, bz, bw, bh, bd, wall, trim, fl] of towers) {
      addSurroundingBuilding(parent, bw, bh, bd, wall, trim, bx, bz, fl, 0xbae6fd, bh >= 22);
    }
    addSignBoard(parent, L('ТРЦ «ЦЕНТР»', 'CITY MALL'), 6.2, 0.72, '#0f172a', '#38bdf8', -38, 12.2, 52.6, 0, { renderer });
  } else {
    const sky = [
      [-68, -56, 16, 32, 14, '#0f172a', '#38bdf8', 11],
      [-40, -58, 16, 38, 14, '#111827', '#10b981', 13],
      [-10, -58, 18, 42, 15, '#0b1120', '#38bdf8', 14],
      [22, -58, 16, 36, 14, '#111827', '#fbbf24', 12],
      [54, -56, 17, 34, 15, '#0f172a', '#38bdf8', 12],
      [-68, -16, 12, 26, 16, '#151e30', '#38bdf8', 9],
      [-68, 8, 12, 20, 14, '#1e293b', '#10b981', 7],
      [68, -16, 12, 28, 16, '#151e30', '#ffb800', 10],
      [68, 8, 12, 22, 14, '#1e293b', '#38bdf8', 8],
      [-42, 60, 18, 24, 12, '#0f172a', '#38bdf8', 8],
      [36, 60, 20, 26, 12, '#111827', '#ffb800', 9]
    ];
    for (const [bx, bz, bw, bh, bd, wall, trim, fl] of sky) {
      addSurroundingBuilding(parent, bw, bh, bd, wall, trim, bx, bz, fl, 0x67e8f9, true);
    }
    addBox(parent, 195, 1.1, 2.2, '#1e293b', 0, 11.0, -41.5, { castShadow: false });
    addBox(parent, 195, 0.25, 2.3, '#38bdf8', 0, 12.15, -41.5, { castShadow: false });
    for (let px = -76; px <= 76; px += 25) {
      addBox(parent, 1.2, 11.0, 1.2, '#334155', px, 0, -41.5, { castShadow: false });
    }
  }
}

function rebuildStaticEnvironment() {
  if (!scene) return;
  if (worldStaticGroup) {
    scene.remove(worldStaticGroup);
    disposeObject3D(worldStaticGroup);
  }
  lampBulbs.length = 0;

  worldStaticGroup = new THREE.Group();
  const state = getState();
  const cityCfg = getCurrentCityConfig();
  const lay = cityCfg.layout;
  const parkName = (getCurrentPark()?.name || L('КПП ТАКСОПАРКА', 'TAXI DISPATCH')).toUpperCase();

  // 1. Просторное покрытие основного комплекса (60.4 x 34.6)
  const yardEdgeHex = cityCfg.tier <= 1 ? '#856d42' : cityCfg.tier >= 5 ? '#38bdf8' : '#ffb800';
  const yardFillHex = cityCfg.tier <= 1 ? '#3b3935' : cityCfg.tier === 2 ? '#2e2b29' : cityCfg.tier >= 5 ? '#18202c' : '#22262e';
  addBox(worldStaticGroup, 60.8, 0.06, 35.0, yardEdgeHex, 0, 0, -3.2, { castShadow: false });
  addBox(worldStaticGroup, 60.0, 0.07, 34.2, yardFillHex, 0, 0, -3.2, { castShadow: false });

  // 2. Широкое шоссе на Z = 28.0 и въезды/выезды в комплекс
  const leftGate = Math.min(lay.entryX, lay.exitX);
  const rightGate = Math.max(lay.entryX, lay.exitX);
  addBox(worldStaticGroup, 210, 0.08, 9.6, cityCfg.tier <= 1 ? '#2b2d30' : '#1b1f26', 0, 0, 28.0, { castShadow: false });
  addBox(worldStaticGroup, 5.2, 0.085, 10.4, '#1b1f26', lay.entryX, 0, 19.0, { castShadow: false });
  addBox(worldStaticGroup, 5.2, 0.085, 10.4, '#1b1f26', lay.exitX, 0, 19.0, { castShadow: false });

  // Съезды через дорогу к участку большой АЗС
  const afX = lay.acrossFuelX ?? 18.0;
  addBox(worldStaticGroup, 4.6, 0.082, 5.6, '#1b1f26', afX - 5.6, 0, 34.8, { castShadow: false, ry: -0.22 });
  addBox(worldStaticGroup, 4.6, 0.082, 5.6, '#1b1f26', afX + 5.6, 0, 34.8, { castShadow: false, ry: 0.22 });
  addRoadArrow(worldStaticGroup, afX - 5.6, 34.6, Math.PI, '#10b981');
  addRoadArrow(worldStaticGroup, afX + 5.6, 34.6, 0, '#ffb800');

  // Тротуары вдоль ближней стороны трассы (Z = 22.8) с разрывами под ворота и придорожные парковки
  const curbHex = cityCfg.tier <= 1 ? '#645d54' : cityCfg.tier >= 5 ? '#334155' : '#525b69';
  const midStart = leftGate + 2.9;
  const midEnd = rightGate - 2.9;
  if (midEnd > midStart + 0.5) {
    addBox(worldStaticGroup, midEnd - midStart, 0.18, 1.1, curbHex, (midStart + midEnd) * 0.5, 0.02, 22.7, { castShadow: false });
  }
  addBox(worldStaticGroup, 48, 0.18, 1.1, curbHex, -66, 0.02, 22.7, { castShadow: false });
  addBox(worldStaticGroup, 48, 0.18, 1.1, curbHex, 66, 0.02, 22.7, { castShadow: false });

  for (let rx = -92; rx <= 92; rx += 5.5) {
    addGroundPlane(worldStaticGroup, 2.8, 0.22, '#e2e8f0', rx, 0.095, 28.0);
  }
  addGroundPlane(worldStaticGroup, 195, 0.14, cityCfg.tier >= 5 ? '#38bdf8' : '#ffb800', 0, 0.094, 24.0);
  addGroundPlane(worldStaticGroup, 195, 0.14, '#cbd5e1', 0, 0.094, 32.0);

  // Дорожные стрелки на въезде и выезде комплекса
  addRoadArrow(worldStaticGroup, lay.entryX, 18.5, 0, '#ffb800');
  addRoadArrow(worldStaticGroup, lay.entryX, lay.laneZ + 2.2, 0, '#ffb800');
  addRoadArrow(worldStaticGroup, lay.exitX, lay.laneZ + 2.2, Math.PI, '#ffb800');
  addRoadArrow(worldStaticGroup, lay.exitX, 18.5, Math.PI, '#ffb800');

  // 3. КПП таксопарка со шлагбаумом и вывеской парка
  const gateX = lay.kpp.x;
  const gateZ = lay.kpp.z;
  addBox(worldStaticGroup, 3.2, 2.5, 2.3, cityCfg.tier <= 1 ? '#3b3732' : '#181b22', gateX, 0.08, gateZ);
  addBox(worldStaticGroup, 3.55, 0.34, 2.65, yardEdgeHex, gateX, 2.58, gateZ);
  addBox(worldStaticGroup, 2.1, 1.0, 0.08, '#38bdf8', gateX, 1.15, gateZ + 1.16, { castShadow: false });
  addSignBoard(worldStaticGroup, parkName, 4.2, 0.62, '#14161b', '#ffb800', gateX, 2.95, gateZ + 1.4, 0, { renderer });

  const bX = lay.barrierX;
  const armSign = lay.entryX < bX ? -1 : 1;
  addBox(worldStaticGroup, 0.4, 1.2, 0.4, '#ffb800', bX, 0.08, 14.4);
  barrierArmPivot = new THREE.Group();
  barrierArmPivot.position.set(bX, 1.15, 14.4);
  addBox(barrierArmPivot, 4.2, 0.14, 0.14, '#181b22', armSign * 2.1, -0.07, 0);
  addBox(barrierArmPivot, 0.85, 0.15, 0.15, '#ffb800', armSign * 1.0, -0.07, 0);
  addBox(barrierArmPivot, 0.85, 0.15, 0.15, '#ffb800', armSign * 3.0, -0.07, 0);
  worldStaticGroup.add(barrierArmPivot);

  // 4. Автобусная остановка на другой стороне дороги (рядом с переходом, в стороне от большой АЗС)
  const stopX = afX > 0 ? -3.2 : 3.2;
  addBox(worldStaticGroup, 13.5, 0.14, 5.2, cityCfg.tier <= 1 ? '#57534e' : '#475569', stopX, 0.02, 35.6, { castShadow: false });
  addBox(worldStaticGroup, 5.6, 2.4, 0.14, cityCfg.tier <= 1 ? '#7c5333' : '#38bdf8', stopX, 0.16, 35.2);
  addBox(worldStaticGroup, 6.0, 0.24, 2.1, '#181b22', stopX, 2.56, 34.4);
  addBox(worldStaticGroup, 3.8, 0.45, 0.55, '#92400e', stopX, 0.16, 34.7);
  addUrbanTree(worldStaticGroup, stopX - 5.4, 36.2, 0.95, state.gameTime.seasonIndex);

  // 5. Мачты освещения по территории комплекса и вдоль трассы
  const lampPositions = [
    [-26, 21.8, 0], [-13, 21.8, 0], [13, 21.8, 0], [26, 21.8, 0],
    [-28.5, -2.5, Math.PI / 2], [28.5, -2.5, -Math.PI / 2],
    [-14.2, -16.5, 0], [14.2, -16.5, 0]
  ];
  const bulbMat = getBasicMat(cityCfg.tier >= 5 ? 0xbae6fd : 0xffe58f);
  for (const [lx, lz, lyaw] of lampPositions) {
    const lg = new THREE.Group();
    lg.position.set(lx, 0, lz);
    lg.rotation.y = lyaw;
    addBox(lg, 0.18, 4.8, 0.18, cityCfg.tier <= 1 ? '#4b453f' : '#1e222b', 0, 0, 0);
    addBox(lg, 0.2, 0.14, 1.35, '#2d3340', 0, 4.75, 0.55);
    const bulb = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, bulbMat);
    bulb.scale.set(0.36, 0.1, 0.55);
    bulb.position.set(0, 4.68, 1.0);
    bulb.castShadow = false;
    bulb.receiveShadow = false;
    lg.add(bulb);
    lampBulbs.push(bulb);
    worldStaticGroup.add(lg);
  }

  // 6. Окружение выбранного города/местности вокруг базы
  buildBiomeSurroundings(worldStaticGroup, cityCfg, state.gameTime.seasonIndex);

  const staticDynSet = new Set(barrierArmPivot ? [barrierArmPivot, ...lampBulbs] : lampBulbs);
  optimizeStaticGroup(worldStaticGroup, staticDynSet);

  scene.add(worldStaticGroup);
  shadowNeedsUpdate = true;
  sceneDirty = true;
}

function addInternalRoadStrip(parent, x1, z1, x2, z2, width = 3.8, roadHex = '#171b22', curbHex = '#4b5563', dashed = true) {
  const isHoriz = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
  if (isHoriz) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const len = Math.max(0.5, maxX - minX);
    const cx = (minX + maxX) * 0.5;
    const cz = (z1 + z2) * 0.5;
    addGroundPlane(parent, len + 0.4, width + 0.36, curbHex, cx, 0.082, cz);
    addGroundPlane(parent, len, width, roadHex, cx, 0.086, cz);
    if (dashed && len >= 5.0) {
      for (let dx = minX + 1.8; dx <= maxX - 1.8; dx += 3.6) {
        addGroundPlane(parent, 1.4, 0.12, '#eab308', dx, 0.091, cz);
      }
    }
  } else {
    const minZ = Math.min(z1, z2);
    const maxZ = Math.max(z1, z2);
    const len = Math.max(0.5, maxZ - minZ);
    const cx = (x1 + x2) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    addGroundPlane(parent, width + 0.36, len + 0.4, curbHex, cx, 0.082, cz);
    addGroundPlane(parent, width, len, roadHex, cx, 0.086, cz);
    if (dashed && len >= 5.0) {
      for (let dz = minZ + 1.8; dz <= maxZ - 1.8; dz += 3.6) {
        addGroundPlane(parent, 0.12, 1.4, '#eab308', cx, 0.091, dz);
      }
    }
  }
}

// Внутренняя дорожная сеть, объединяющая все здания таксопарка в единый комплекс
function buildCompoundRoadNetwork(parent, state, cityCfg) {
  const lay = cityCfg.layout;
  const roadHex = cityCfg.tier <= 1 ? '#262523' : cityCfg.tier >= 5 ? '#111827' : '#171b22';
  const curbHex = cityCfg.tier <= 1 ? '#57534e' : cityCfg.tier >= 5 ? '#38bdf8' : '#475569';
  const laneZ = lay.laneZ || 7.2;

  // Главная поперечная магистраль двора и подъезды к воротам
  addInternalRoadStrip(parent, -27.2, laneZ, 27.2, laneZ, 4.1, roadHex, curbHex, true);
  addInternalRoadStrip(parent, lay.entryX, laneZ, lay.entryX, 14.2, 4.2, roadHex, curbHex, false);
  addInternalRoadStrip(parent, lay.exitX, laneZ, lay.exitX, 14.2, 4.2, roadHex, curbHex, false);

  // Два продольных проезда между парковочным терминалом и сервисными зданиями
  addInternalRoadStrip(parent, -14.0, -18.2, -14.0, laneZ, 3.8, roadHex, curbHex, true);
  addInternalRoadStrip(parent, 14.0, -18.2, 14.0, laneZ, 3.8, roadHex, curbHex, true);
  addInternalRoadStrip(parent, -14.0, -17.6, 14.0, -17.6, 3.4, roadHex, curbHex, false);

  // Подъездные карманы ко всем 4 базовым комплексам города
  for (const coreId of ['fuel_station', 'car_wash', 'workshop', 'parking_canopy']) {
    const pos = lay.core[coreId];
    if (!pos) continue;
    const nearAisleX = pos.x < -4 ? -14.0 : pos.x > 4 ? 14.0 : pos.x;
    if (Math.abs(pos.x - nearAisleX) > 1.5) {
      addInternalRoadStrip(parent, nearAisleX, pos.z, pos.x, pos.z, 3.4, roadHex, curbHex, false);
    }
  }

  // Зебра пешеходного перехода у КПП
  for (let zx = -1.5; zx <= 1.5; zx += 0.6) {
    addGroundPlane(parent, 0.32, 1.7, '#e2e8f0', lay.kpp.x + zx, 0.092, laneZ + 2.8);
  }

  // Дороги к выкупленным секторам расширения (чтобы все постройки были связаны дорогами)
  if (state.landSectors?.north_courtyard) {
    addInternalRoadStrip(parent, -14.0, -22.0, -14.0, -17.6, 3.6, roadHex, curbHex, false);
    addInternalRoadStrip(parent, 14.0, -22.0, 14.0, -17.6, 3.6, roadHex, curbHex, false);
    addInternalRoadStrip(parent, -16.5, -22.0, 16.5, -22.0, 3.6, roadHex, curbHex, true);
    for (const sid of ['slot_nc_1', 'slot_nc_2', 'slot_nc_3']) {
      const sc = getSlotConfig(sid, cityCfg);
      if (sc) addInternalRoadStrip(parent, sc.x, -25.4, sc.x, -22.0, 3.0, roadHex, curbHex, false);
    }
  }
  if (state.landSectors?.west_industrial) {
    addInternalRoadStrip(parent, -32.6, laneZ, -27.2, laneZ, 3.6, roadHex, curbHex, false);
    addInternalRoadStrip(parent, -32.6, -18.0, -32.6, 8.0, 3.6, roadHex, curbHex, true);
    for (const sid of ['slot_wi_1', 'slot_wi_2', 'slot_wi_3']) {
      const sc = getSlotConfig(sid, cityCfg);
      if (sc) addInternalRoadStrip(parent, -36.0, sc.z, -32.6, sc.z, 3.0, roadHex, curbHex, false);
    }
  }
  if (state.landSectors?.east_industrial) {
    addInternalRoadStrip(parent, 27.2, laneZ, 32.6, laneZ, 3.6, roadHex, curbHex, false);
    addInternalRoadStrip(parent, 32.6, -16.0, 32.6, 7.5, 3.6, roadHex, curbHex, true);
    for (const sid of ['slot_ei_1', 'slot_ei_2']) {
      const sc = getSlotConfig(sid, cityCfg);
      if (sc) addInternalRoadStrip(parent, 32.6, sc.z, 36.0, sc.z, 3.0, roadHex, curbHex, false);
    }
  }
}

function addFenceSpan(parent, x1, z1, x2, z2, fenceLvl) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.8) return;
  const isHoriz = Math.abs(dx) >= Math.abs(dz);
  const cx = (x1 + x2) * 0.5;
  const cz = (z1 + z2) * 0.5;
  const w = isHoriz ? len : 0.22;
  const d = isHoriz ? 0.22 : len;

  // Ур. 1: Деревянный штакетник/рабица -> Ур. 2: Профнастил -> Ур. 3: Кирпич и ковка -> Ур. 4: Бетон и ламели -> Ур. 5: Хай-тек стекло и LED
  if (fenceLvl === 1) {
    addBox(parent, isHoriz ? len : 0.12, 0.14, isHoriz ? 0.12 : len, '#78553a', cx, 0.55, cz);
    addBox(parent, isHoriz ? len : 0.12, 0.14, isHoriz ? 0.12 : len, '#6b4c35', cx, 1.18, cz);
    addBox(parent, isHoriz ? len : 0.08, 1.35, isHoriz ? 0.08 : len, '#57534e', cx, 0.08, cz, { castShadow: false });
  } else if (fenceLvl === 2) {
    addBox(parent, w, 1.68, d, '#475569', cx, 0.06, cz);
    addBox(parent, isHoriz ? len : 0.26, 0.12, isHoriz ? 0.26 : len, '#eab308', cx, 1.74, cz, { castShadow: false });
  } else if (fenceLvl === 3) {
    addBox(parent, isHoriz ? len : 0.34, 0.48, isHoriz ? 0.34 : len, '#64748b', cx, 0.04, cz);
    addBox(parent, isHoriz ? len : 0.14, 1.25, isHoriz ? 0.14 : len, '#1e293b', cx, 0.52, cz);
    addBox(parent, isHoriz ? len : 0.28, 0.12, isHoriz ? 0.28 : len, '#b45309', cx, 1.77, cz);
  } else if (fenceLvl === 4) {
    addBox(parent, isHoriz ? len : 0.38, 0.58, isHoriz ? 0.38 : len, '#1e2430', cx, 0.04, cz);
    addBox(parent, w, 1.32, d, '#0f172a', cx, 0.62, cz);
    addBox(parent, isHoriz ? len : 0.32, 0.12, isHoriz ? 0.32 : len, '#f59e0b', cx, 1.94, cz, { castShadow: false });
  } else {
    addBox(parent, isHoriz ? len : 0.40, 0.52, isHoriz ? 0.40 : len, '#e2e8f0', cx, 0.04, cz);
    addBox(parent, isHoriz ? len : 0.16, 1.42, isHoriz ? 0.16 : len, '#0ea5e9', cx, 0.56, cz, { castShadow: false });
    addBox(parent, isHoriz ? len : 0.34, 0.14, isHoriz ? 0.34 : len, '#0f172a', cx, 1.98, cz);
    addBox(parent, isHoriz ? len : 0.38, 0.08, isHoriz ? 0.38 : len, '#22d3ee', cx, 2.12, cz, { castShadow: false });
  }

  const step = 4.2;
  const posts = Math.max(2, Math.round(len / step) + 1);
  const postHex =
    fenceLvl === 1 ? '#5c4033' : fenceLvl === 2 ? '#1e293b' : fenceLvl === 3 ? '#7c2d12' : fenceLvl === 4 ? '#334155' : '#f8fafc';
  const postW = fenceLvl >= 3 ? 0.44 : 0.26;
  const postH = fenceLvl === 1 ? 1.55 : fenceLvl === 2 ? 1.9 : fenceLvl === 3 ? 2.05 : fenceLvl === 4 ? 2.15 : 2.3;
  for (let i = 0; i < posts; i += 1) {
    const t = posts === 1 ? 0 : i / (posts - 1);
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    addBox(parent, postW, postH, postW, postHex, px, 0.04, pz);
    if (fenceLvl >= 4) {
      addBox(parent, postW + 0.08, 0.12, postW + 0.08, fenceLvl === 5 ? '#22d3ee' : '#ffb800', px, postH + 0.04, pz, { castShadow: false });
    }
  }
}

// Прогрессивный забор вокруг всей освоенной территории таксопарка (расширяется и улучшается по мере роста парка)
function buildProgressivePerimeterFence(parent, state, cityCfg) {
  const fenceLvl = getParkFenceLevel(state);
  const lay = cityCfg.layout;
  const hasNorth = Boolean(state.landSectors?.north_courtyard);
  const hasWest = Boolean(state.landSectors?.west_industrial);
  const hasEast = Boolean(state.landSectors?.east_industrial);

  const baseW = -30.2;
  const baseE = 30.2;
  const baseN = -20.5;
  const frontZ = 13.8;

  const westOuterX = -46.0;
  const eastOuterX = 46.0;
  const northOuterZ = -34.0;
  const ncBounds = getSectorBounds(CONFIG.LAND_SECTORS.north_courtyard, cityCfg);
  const ncW = ncBounds.cx - ncBounds.w * 0.5 - 0.3;
  const ncE = ncBounds.cx + ncBounds.w * 0.5 + 0.3;
  const wiBounds = getSectorBounds(CONFIG.LAND_SECTORS.west_industrial, cityCfg);
  const wiN = Math.min(baseN, wiBounds.cz - wiBounds.d * 0.5 - 0.3);
  const wiS = Math.max(frontZ, wiBounds.cz + wiBounds.d * 0.5 + 0.3);
  const eiBounds = getSectorBounds(CONFIG.LAND_SECTORS.east_industrial, cityCfg);
  const eiN = Math.min(baseN, eiBounds.cz - eiBounds.d * 0.5 - 0.3);
  const eiS = Math.max(frontZ, eiBounds.cz + eiBounds.d * 0.5 + 0.3);

  // 1. Северный контур
  if (hasNorth) {
    addFenceSpan(parent, hasWest ? westOuterX : baseW, baseN, ncW, baseN, fenceLvl);
    addFenceSpan(parent, ncW, baseN, ncW, northOuterZ, fenceLvl);
    addFenceSpan(parent, ncW, northOuterZ, ncE, northOuterZ, fenceLvl);
    addFenceSpan(parent, ncE, northOuterZ, ncE, baseN, fenceLvl);
    addFenceSpan(parent, ncE, baseN, hasEast ? eastOuterX : baseE, baseN, fenceLvl);
  } else {
    addFenceSpan(parent, hasWest ? westOuterX : baseW, baseN, hasEast ? eastOuterX : baseE, baseN, fenceLvl);
  }

  // 2. Западный контур
  if (hasWest) {
    if (wiN < baseN) addFenceSpan(parent, westOuterX, wiN, baseW, wiN, fenceLvl);
    addFenceSpan(parent, westOuterX, Math.min(wiN, baseN), westOuterX, wiS, fenceLvl);
    addFenceSpan(parent, westOuterX, wiS, baseW, wiS, fenceLvl);
    if (wiS > frontZ) addFenceSpan(parent, baseW, frontZ, baseW, wiS, fenceLvl);
  } else {
    addFenceSpan(parent, baseW, baseN, baseW, frontZ, fenceLvl);
  }

  // 3. Восточный контур
  if (hasEast) {
    if (eiN < baseN) addFenceSpan(parent, baseE, eiN, eastOuterX, eiN, fenceLvl);
    addFenceSpan(parent, eastOuterX, Math.min(eiN, baseN), eastOuterX, eiS, fenceLvl);
    addFenceSpan(parent, baseE, eiS, eastOuterX, eiS, fenceLvl);
    if (eiS > frontZ) addFenceSpan(parent, baseE, frontZ, baseE, eiS, fenceLvl);
  } else {
    addFenceSpan(parent, baseE, baseN, baseE, frontZ, fenceLvl);
  }

  // 4. Южный фасадный контур с воротами под въезд и выезд
  const g1 = Math.min(lay.entryX, lay.exitX);
  const g2 = Math.max(lay.entryX, lay.exitX);
  const gap = 3.1;
  addFenceSpan(parent, baseW, frontZ, g1 - gap, frontZ, fenceLvl);
  if (g2 - gap > g1 + gap + 0.6) {
    addFenceSpan(parent, g1 + gap, frontZ, g2 - gap, frontZ, fenceLvl);
  }
  addFenceSpan(parent, g2 + gap, frontZ, baseE, frontZ, fenceLvl);
}

function rebuildDynamicZones() {
  if (!scene) return;
  if (dynamicZonesGroup) {
    scene.remove(dynamicZonesGroup);
    disposeObject3D(dynamicZonesGroup);
  }
  clickablePickTargets.length = 0;
  clickablePickMeshes.length = 0;
  spinningBeacons.length = 0;
  constructionAnimators.length = 0;
  radarDishes.length = 0;
  inflatableAnimators.length = 0;
  for (const k of Object.keys(staffFigures)) delete staffFigures[k];

  dynamicZonesGroup = new THREE.Group();
  const state = getState();
  const cityCfg = getCurrentCityConfig();
  const ctx = { renderer, spinningBeacons, radarDishes, staffFigures, inflatableAnimators };

  // 1. Внутренние дороги комплекса и прогрессивный забор по периметру территории
  buildCompoundRoadNetwork(dynamicZonesGroup, state, cityCfg);
  buildProgressivePerimeterFence(dynamicZonesGroup, state, cityCfg);

  // 2. Разметка парковочных мест терминала с учётом планировки города
  const canopyLvl = Math.max(1, getZoneLevel('parking_canopy'));
  const baysCount = CONFIG.ZONES.parking_canopy.baysByLevel[canopyLvl] || 3;
  const cityBays = getParkingBaysForCity(cityCfg);
  for (let i = 0; i < baysCount; i += 1) {
    const bp = cityBays[i];
    if (!bp) continue;
    addGroundPlane(dynamicZonesGroup, 0.12, 3.2, '#ffb800', bp.x - 1.2, 0.094, bp.z);
    addGroundPlane(dynamicZonesGroup, 0.12, 3.2, '#ffb800', bp.x + 1.2, 0.094, bp.z);
    addGroundPlane(dynamicZonesGroup, 2.5, 0.14, '#10b981', bp.x, 0.094, bp.z - 1.6);
  }

  // 3. 4 стартовых здания базы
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

  // 4. 5 земельных секторов и их 12 слотов (пустых или застроенных)
  for (const sectorCfg of Object.values(CONFIG.LAND_SECTORS)) {
    const owned = Boolean(state.landSectors?.[sectorCfg.id]);
    buildLandSectorVisual(dynamicZonesGroup, sectorCfg, owned, clickablePickTargets, ctx);
    if (!owned) continue;

    for (const slotId of sectorCfg.slotIds) {
      const slotCfg = getSlotConfig(slotId, cityCfg);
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

  // 5. Большой участок под АЗС на другой стороне дороги (slot_across_fuel)
  const acrossSlotCfg = getSlotConfig('slot_across_fuel', cityCfg);
  const acrossSlotSt = state.buildSlots?.slot_across_fuel;
  if (acrossSlotCfg && acrossSlotSt) {
    const rfObj = state.zones.roadside_fuel;
    if (acrossSlotSt.buildingId === 'roadside_fuel' && rfObj && rfObj.level >= 1) {
      buildOptionalBuilding3D(dynamicZonesGroup, 'roadside_fuel', rfObj.level, acrossSlotCfg, true, clickablePickTargets, ctx);
    } else if (!rfObj?.isConstructing) {
      buildEmptySlotPad(dynamicZonesGroup, acrossSlotCfg, clickablePickTargets, ctx);
    } else {
      addBox(dynamicZonesGroup, 16.4, 0.1, 11.0, '#262b33', acrossSlotCfg.x, 0, acrossSlotCfg.z, { castShadow: false });
    }
  }

  // 5b. Обочины вдоль дороги под надувных зазывал (3 точки)
  for (const inflSlotId of ['slot_infl_west', 'slot_infl_east', 'slot_infl_across']) {
    const inflCfg = getSlotConfig(inflSlotId, cityCfg);
    const inflSt = state.buildSlots?.[inflSlotId];
    if (!inflCfg || !inflSt) continue;
    if (inflSt.buildingId) {
      const iz = state.zones[inflSt.buildingId];
      if (iz && iz.level >= 1) {
        buildOptionalBuilding3D(dynamicZonesGroup, inflSt.buildingId, iz.level, inflCfg, true, clickablePickTargets, ctx);
      } else {
        addBox(dynamicZonesGroup, 2.6, 0.08, 2.6, '#262b33', inflCfg.x, 0, inflCfg.z, { castShadow: false });
      }
    } else {
      buildEmptySlotPad(dynamicZonesGroup, inflCfg, clickablePickTargets, ctx);
    }
  }

  // 6. Строительные леса и анимация для всех активных строек
  for (const z of Object.values(state.zones)) {
    if (z.isConstructing) {
      addConstructionScaffolding(dynamicZonesGroup, z.id, getZoneScaffoldBounds(z.id, state));
    }
  }

  for (const pt of clickablePickTargets) {
    clickablePickMeshes.push(pt.mesh);
  }

  const dynSet = new Set([
    ...radarDishes,
    ...spinningBeacons.map((sb) => sb.beacon),
    ...constructionAnimators.map((ca) => ca.root),
    ...inflatableAnimators.map((ia) => ia.root),
    ...Object.values(staffFigures),
    ...clickablePickMeshes
  ]);
  optimizeStaticGroup(dynamicZonesGroup, dynSet);

  scene.add(dynamicZonesGroup);
  zonesDirty = false;
  shadowNeedsUpdate = true;
  sceneDirty = true;
  markersForceUpdate = true;
}

function createSupplyTruckGroup(isTanker = true) {
  const g = new THREE.Group();
  const cab = addBox(g, 1.85, 1.65, 1.65, '#181b22', 0, 0.28, -2.0);
  addBox(g, 1.88, 0.26, 1.68, '#ffb800', 0, 0.65, -2.0, { castShadow: false });
  addBox(g, 1.65, 0.65, 0.1, '#38bdf8', 0, 1.15, -2.84, { castShadow: false });

  if (isTanker) {
    const tank = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#e2e8f0'));
    tank.scale.set(0.92, 4.1, 0.92);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 1.28, 0.95);
    tank.castShadow = true;
    g.add(tank);
    addBox(g, 1.9, 0.22, 4.0, '#ffb800', 0, 1.22, 0.95, { castShadow: false });
  } else {
    addBox(g, 1.95, 2.05, 4.1, '#262b36', 0, 0.35, 0.95);
    addBox(g, 1.98, 0.3, 4.12, '#10b981', 0, 1.4, 0.95, { castShadow: false });
  }

  const wheels = [];
  const wheelMat = getLambertMat('#0b0d11');
  for (const wz of [-2.0, 0.1, 2.1]) {
    for (const wx of [-0.92, 0.92]) {
      const wMesh = new THREE.Mesh(TRUCK_WHEEL_GEO, wheelMat);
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

// Маршрутизатор по широкому двору (подстраивается под 5 городских планировок)
function buildYardWaypoints(fromX, fromZ, toX, toZ, finalYaw = null) {
  const lay = getCurrentCityConfig().layout;
  const raw = [];
  const laneZ = lay.laneZ || 6.2;

  let startX = fromX;
  let startZ = fromZ;
  if (startZ > 18.5) {
    if (Math.abs(startX - lay.entryX) > 1.0 || startZ > 24.0) {
      raw.push({ x: lay.entryX, z: 26.0 });
    }
    raw.push({ x: lay.entryX, z: laneZ });
    startX = lay.entryX;
    startZ = laneZ;
  }

  if (Math.hypot(toX - startX, toZ - startZ) < 0.45 && raw.length === 0) {
    return [{ x: toX, z: toZ, finalYaw }];
  }

  // Правостороннее движение по проездам таксопарка: встречные потоки расходятся по разным полосам
  const hLaneZ = toX >= startX ? laneZ + 0.95 : laneZ - 0.95;
  const aisleOffset = (zFrom, zTo) => (zTo >= zFrom ? -0.85 : 0.85);

  if (Math.abs(toX - startX) > 0.9 || Math.abs(toZ - startZ) > 0.9) {
    if (startZ < -2.5 && Math.abs(startX) > 13.5) {
      const aisleX = (startX > 0 ? 14.0 : -14.0) + aisleOffset(startZ, laneZ);
      raw.push({ x: aisleX, z: Math.min(laneZ - 2.0, startZ + 3.2) });
      raw.push({ x: aisleX, z: hLaneZ });
    } else if (startZ < -2.5) {
      const aisleX = (startX >= 0 ? 14.0 : -14.0) + aisleOffset(startZ, laneZ);
      raw.push({ x: startX, z: startZ + 2.8 });
      raw.push({ x: aisleX, z: startZ + 2.8 });
      raw.push({ x: aisleX, z: hLaneZ });
    } else if (Math.abs(startZ - laneZ) > 0.9) {
      raw.push({ x: startX, z: hLaneZ });
    }

    if (toZ < -2.5 && Math.abs(toX) > 13.5) {
      const aisleX = (toX > 0 ? 14.0 : -14.0) + aisleOffset(laneZ, toZ);
      raw.push({ x: aisleX, z: hLaneZ });
      raw.push({ x: aisleX, z: Math.min(laneZ - 2.0, toZ + 3.2) });
      raw.push({ x: toX, z: Math.min(laneZ - 2.0, toZ + 3.2) });
    } else if (toZ < -2.5) {
      const aisleX = (toX >= 0 ? 14.0 : -14.0) + aisleOffset(laneZ, toZ);
      raw.push({ x: aisleX, z: hLaneZ });
      raw.push({ x: aisleX, z: toZ + 2.8 });
      raw.push({ x: toX, z: toZ + 2.8 });
    } else {
      raw.push({ x: toX, z: hLaneZ });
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

const frameVehicles = [];

function rebuildFrameVehicles(state) {
  frameVehicles.length = 0;
  const carById = new Map();
  if (state?.cars) {
    for (const c of state.cars) carById.set(c.id, c);
  }
  for (const [id, a] of taxiActors.entries()) {
    const car = carById.get(id);
    if (a.tripPhase === 'city_wait' || (car?.status === 'idle' && car?.inCity)) continue;
    const fx = -Math.sin(a.yaw);
    const fz = -Math.cos(a.yaw);
    const isParked = Boolean((!a.waypoints || a.waypoints.length === 0) && a.speed < 0.08);
    frameVehicles.push({ id: `taxi:${id}`, x: a.x, z: a.z, fx, fz, speed: a.speed || 0, isParked, radius: 1.55 });
  }
  for (const [id, d] of deliveryActors.entries()) {
    if (!d.group?.visible) continue;
    const fx = -Math.sin(d.yaw);
    const fz = -Math.cos(d.yaw);
    const isParked = Boolean((!d.waypoints || d.waypoints.length === 0) && d.speed < 0.08);
    frameVehicles.push({ id: `deliv:${id}`, x: d.x, z: d.z, fx, fz, speed: d.speed || 0, isParked, radius: 2.05 });
  }
  for (let i = 0; i < commercialVisitors.length; i += 1) {
    const v = commercialVisitors[i];
    if (!v._vid) v._vid = `vis:${Math.random().toString(36).slice(2, 8)}`;
    const fx = -Math.sin(v.yaw);
    const fz = -Math.cos(v.yaw);
    const isParked = Boolean(v.phase !== 'arriving' && v.phase !== 'departing');
    frameVehicles.push({ id: v._vid, x: v.x, z: v.z, fx, fz, speed: v.speed || 0, isParked, radius: 1.55 });
  }
  for (let i = 0; i < ambientTraffic.length; i += 1) {
    const tv = ambientTraffic[i];
    frameVehicles.push({
      id: `amb:${i}`,
      x: tv.x,
      z: tv.z + (tv.latOffset || 0),
      fx: tv.dir > 0 ? 1 : -1,
      fz: 0,
      speed: tv.curSpeed ?? tv.speed,
      isParked: false,
      radius: 1.6
    });
  }
}

function updateFrameVehicleEntry(vehicleId, x, z, yaw, speed, isParked) {
  if (!vehicleId) return;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  for (let i = 0; i < frameVehicles.length; i += 1) {
    if (frameVehicles[i].id === vehicleId) {
      frameVehicles[i].x = x;
      frameVehicles[i].z = z;
      frameVehicles[i].fx = fx;
      frameVehicles[i].fz = fz;
      frameVehicles[i].speed = speed;
      frameVehicles[i].isParked = isParked;
      return;
    }
  }
}

function computeTrafficAvoidance(x, z, fx, fz, vehicleId, allowSteer = true, ignoreParked = false) {
  if (!vehicleId || frameVehicles.length === 0) return { speedScale: 1, steerRight: 0 };
  const rx = -fz;
  const rz = fx;
  let speedScale = 1;
  let steerRight = 0;

  for (let i = 0; i < frameVehicles.length; i += 1) {
    const o = frameVehicles[i];
    if (o.id === vehicleId) continue;
    if (ignoreParked && o.isParked) continue;
    const dx = o.x - x;
    const dz = o.z - z;
    if (dx * dx + dz * dz > 81) continue;

    const along = dx * fx + dz * fz;
    if (along < -0.4 || along > 8.0) continue;
    const lat = dx * rx + dz * rz;
    const laneHalf = o.radius + 0.65;
    if (Math.abs(lat) > laneHalf + 0.9) continue;

    if (Math.abs(lat) < laneHalf && along > 0.2) {
      const headingDot = fx * o.fx + fz * o.fz;
      const safeGap = o.radius + 2.0;
      if (along < safeGap) {
        if (headingDot < -0.25) {
          speedScale = Math.min(speedScale, 0.35);
          if (allowSteer) steerRight += lat >= 0 ? -0.85 : 1.05;
        } else {
          speedScale = Math.min(speedScale, along < safeGap - 0.65 ? 0.08 : 0.3);
          if (allowSteer) steerRight += lat >= 0 ? -0.5 : 0.65;
        }
      } else {
        const t = clamp((along - safeGap) / 4.2, 0.25, 1);
        speedScale = Math.min(speedScale, t);
        if (allowSteer && Math.abs(lat) < laneHalf * 0.7) {
          steerRight += (lat >= 0 ? -0.25 : 0.45) * (1 - t);
        }
      }
    }
  }
  return { speedScale, steerRight: clamp(steerRight, -1.05, 1.05) };
}

function stepVehicleKinematics(actor, totalDtSec, vehicleId = null) {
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

    const curFx = -Math.sin(actor.yaw);
    const curFz = -Math.cos(actor.yaw);
    const avoid = computeTrafficAvoidance(
      actor.x,
      actor.z,
      curFx,
      curFz,
      vehicleId,
      !(isFinal && dist < 3.0),
      isFinal && dist < 3.0
    );

    const targetYaw = Math.atan2(-dx, -dz);
    const turnDelta = Math.abs(angleDiff(actor.yaw, targetYaw));
    const onHighway = actor.z > 23.0 && wp.z > 23.0;

    let desiredSpeed = (onHighway ? 16.5 : 10.2) * avoid.speedScale;
    if (turnDelta > 0.35 && !isFinal) {
      desiredSpeed *= clamp(1 - turnDelta * 0.28, 0.42, 0.85);
    }
    if (isFinal && wp.stopAtEnd !== false) {
      desiredSpeed = Math.min(desiredSpeed, clamp(dist * 3.6, 0.45, desiredSpeed || 0.45));
    }

    actor.speed += (desiredSpeed - actor.speed) * (1 - Math.exp(-7.5 * dtSec));
    const steerRate = isFinal && dist < 1.4 ? 13.0 : 9.5;
    actor.yaw = lerpAngle(actor.yaw, targetYaw, 1 - Math.exp(-steerRate * dtSec));

    const stepDist = Math.min(dist, actor.speed * dtSec);
    const fwdX = -Math.sin(actor.yaw);
    const fwdZ = -Math.cos(actor.yaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const dirX = dx / Math.max(0.0001, dist);
    const dirZ = dz / Math.max(0.0001, dist);
    const turnBlend = turnDelta > 0.9 ? clamp((turnDelta - 0.9) / 1.2, 0, 0.75) : 0;
    const arrivalBlend = isFinal && dist < 1.2 ? clamp(1 - dist / 1.2, 0, 1) : 0;
    const directBlend = Math.max(turnBlend, arrivalBlend);

    const steerShift = avoid.steerRight * 0.48 * (1 - arrivalBlend);
    const moveX = fwdX * (1 - directBlend) + dirX * directBlend + rightX * steerShift;
    const moveZ = fwdZ * (1 - directBlend) + dirZ * directBlend + rightZ * steerShift;
    const norm = Math.hypot(moveX, moveZ) || 1;

    actor.x += (moveX / norm) * stepDist;
    actor.z += (moveZ / norm) * stepDist;

    if (actor.wheels) {
      const spin = stepDist / 0.23;
      for (const w of actor.wheels) w.rotation.x -= spin;
    }
    if (stepDist > 0.001) movedAny = true;
  }
  updateFrameVehicleEntry(vehicleId, actor.x, actor.z, actor.yaw, actor.speed, !actor.waypoints || actor.waypoints.length === 0);
  return movedAny;
}

function updateFleetActors(state, simDtSec, streetLightsOn) {
  const lay = getCurrentCityConfig().layout;
  const cityBays = getParkingBaysForCity();
  activeCarIdsSet.clear();
  for (let i = 0; i < state.cars.length; i += 1) activeCarIdsSet.add(state.cars[i].id);
  for (const [id, actor] of taxiActors.entries()) {
    if (!activeCarIdsSet.has(id)) {
      scene.remove(actor.group);
      disposeObject3D(actor.group);
      taxiActors.delete(id);
      sceneDirty = true;
    }
  }

  for (let i = 0; i < state.cars.length; i += 1) {
    const car = state.cars[i];
    const paint = getPaintHexForCar(car);
    const vKey = getCarVisualKey(car, paint, true);
    const homeBay = cityBays[i % cityBays.length];
    let actor = taxiActors.get(car.id);

    if (!actor || actor.visualKey !== vKey) {
      const baySpawn =
        !actor &&
        (car.status === 'awaiting_manual' || car.status === 'in_service' || car.status === 'in_repair') &&
        car.serviceTask?.arrivedAtBay;
      const spots = baySpawn ? getServiceBaySpots(car.serviceTask.zoneId) : null;
      const baySpot = spots ? spots[(car.serviceTask.baySlotIndex || 0) % spots.length] : null;
      const gateSpawn = !actor && !baySpot && car.parkedAtHomeBay === false && !car.inCity && car.status === 'idle';
      const prevX = actor ? actor.x : (baySpot ? baySpot.x : gateSpawn ? lay.entryX : homeBay.x);
      const prevZ = actor ? actor.z : (baySpot ? baySpot.z : gateSpawn ? lay.laneZ : homeBay.z);
      const prevYaw = actor ? actor.yaw : (baySpot ? baySpot.yaw : gateSpawn ? Math.PI : homeBay.yaw);
      if (actor) {
        scene.remove(actor.group);
        disposeObject3D(actor.group);
      }
      const built = createDetailedCarMesh(car, paint, true);
      built.bodyMesh.userData.carId = car.id;
      scene.add(built.group);
      sceneDirty = true;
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
      car.parkedAtHomeBay = false;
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
          const wps = actor.z < 26.5 ? buildYardWaypoints(actor.x, actor.z, lay.exitX, lay.laneZ, null) : [];
          if (actor.z < 26.5) wps.push({ x: lay.exitX, z: 30.0 });
          wps.push({ x: 76, z: 30.0, stopAtEnd: false });
          actor.waypoints = wps;
        }
      }

      if (actor.tripPhase === 'outbound' && actor.x >= 72) {
        actor.x = 76;
        actor.z = 26.0;
        actor.yaw = Math.PI / 2;
        actor.waypoints = [];
        actor.tripPhase = 'city_wait';
      }

      if (trip && !trip.departedView) {
        if (actor.z >= 26.8 && actor.x >= 26 && camera) {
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
          { x: lay.entryX, z: 26.0 },
          { x: lay.entryX, z: lay.laneZ, finalYaw: Math.PI }
        ];
      }
    } else if (car.status === 'idle' && car.inCity) {
      car.parkedAtHomeBay = false;
      actor.goalKey = 'city_standby';
      actor.tripPhase = 'city_wait';
      actor.x = 76;
      actor.z = 26.0;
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
        bayTarget = { nextKey, destX, destZ, destYaw };
      }

      if (actor.goalKey !== nextKey) {
        if (actor.goalKey === 'on_trip' && actor.z > 26.5 && actor.x < 72) {
          // Доезжаем до X >= 72 без рывка
        } else {
          if (actor.goalKey === 'on_trip' && (actor.x >= 72 || actor.tripPhase === 'city_wait')) {
            actor.x = 76;
            actor.z = 26.0;
            actor.yaw = Math.PI / 2;
          }
          actor.goalKey = nextKey;
          actor.tripPhase = 'none';
          actor.waypoints = buildYardWaypoints(actor.x, actor.z, destX, destZ, destYaw);
        }
      }
    }

    const isMoving = stepVehicleKinematics(actor, simDtSec, `taxi:${car.id}`);
    if (
      bayTarget &&
      car.serviceTask &&
      !car.serviceTask.arrivedAtBay &&
      actor.goalKey === bayTarget.nextKey &&
      actor.waypoints.length === 0 &&
      actor.speed < 0.05 &&
      Math.hypot(actor.x - bayTarget.destX, actor.z - bayTarget.destZ) <= 0.25 &&
      Math.abs(angleDiff(actor.yaw, bayTarget.destYaw)) <= 0.12
    ) {
      markCarArrivedAtBay(car.id);
    }

    car.parkedAtHomeBay = Boolean(
      car.status === 'idle' &&
      !car.inCity &&
      !car.serviceTask &&
      actor.goalKey === `park:${i}` &&
      actor.waypoints.length === 0 &&
      actor.speed < 0.05 &&
      Math.hypot(actor.x - homeBay.x, actor.z - homeBay.z) <= 0.25 &&
      Math.abs(angleDiff(actor.yaw, homeBay.yaw)) <= 0.12
    );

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
  const lay = getCurrentCityConfig().layout;
  const fuelCenter = lay.core.fuel_station;
  const dockX = fuelCenter.x > 0 ? fuelCenter.x - 6.3 : fuelCenter.x + 6.3;
  const dockZ = fuelCenter.z;
  const deliveries = state.warehouse.deliveries || [];
  activeDeliveryIdsSet.clear();
  for (let i = 0; i < deliveries.length; i += 1) {
    if (deliveries[i].status !== 'queued') {
      activeDeliveryIdsSet.add(deliveries[i].id);
    }
  }

  for (const d of deliveries) {
    if (d.status === 'queued') continue;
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
        z: 26.0,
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
      sceneDirty = true;
      actor.waypoints = [
        { x: lay.entryX, z: 26.0 },
        { x: lay.entryX, z: lay.laneZ },
        { x: dockX, z: lay.laneZ },
        { x: dockX, z: dockZ, finalYaw: Math.PI }
      ];
    }
  }

  for (const [id, actor] of deliveryActors.entries()) {
    if (!activeDeliveryIdsSet.has(id) && !actor.departing) {
      actor.departing = true;
      actor.group.visible = true;
      sceneDirty = true;
      if (actor.z > 21.0 && actor.x > 12) {
        actor.waypoints = [{ x: lay.entryX, z: 26.0 }, { x: lay.exitX, z: 30.0 }, { x: 84, z: 30.0, stopAtEnd: false }];
      } else {
        actor.waypoints = [
          { x: dockX, z: lay.laneZ },
          { x: lay.exitX, z: lay.laneZ },
          { x: lay.exitX, z: 30.0 },
          { x: 84, z: 30.0, stopAtEnd: false }
        ];
      }
    }

    if (actor.group.visible) {
      stepVehicleKinematics(actor, simDtSec, `deliv:${id}`);
      actor.group.position.set(actor.x, 0.08, actor.z);
      actor.group.rotation.y = actor.yaw;
    }

    if (actor.departing && (actor.x >= 80 || actor.waypoints.length === 0)) {
      scene.remove(actor.group);
      disposeObject3D(actor.group);
      deliveryActors.delete(id);
      getParkRt().truckDepartingSec = 0;
      sceneDirty = true;
    }
  }
}

function createShopperPedestrian(shirtHex = '#38bdf8', bagHex = '#ffb800') {
  const g = new THREE.Group();
  addBox(g, 0.16, 0.44, 0.16, '#1e293b', -0.09, 0.0, 0);
  addBox(g, 0.16, 0.44, 0.16, '#1e293b', 0.09, 0.0, 0);
  addBox(g, 0.36, 0.48, 0.22, shirtHex, 0, 0.44, 0);
  addBox(g, 0.24, 0.24, 0.24, '#f1c27d', 0, 0.94, 0);
  addBox(g, 0.26, 0.10, 0.26, '#334155', 0, 1.16, 0);
  // Пакет с покупками (появляется на выходе из магазина)
  const bag = addBox(g, 0.22, 0.28, 0.16, bagHex, 0.28, 0.38, 0.04);
  bag.visible = false;
  g.visible = false;
  return { group: g, bag };
}

function collectCommercialDestinations(state) {
  const cityCfg = getCurrentCityConfig();
  const lay = cityCfg.layout;
  const list = [];

  // 1. Большая АЗС через дорогу (как построенная, так и стройплощадка при возведении)
  const rf = state.zones.roadside_fuel;
  const afX = lay.acrossFuelX ?? 18.0;
  if (rf && rf.level >= 1) {
    const islandXs = rf.level === 1 ? [-3.4, 2.4] : [-4.4, 0.0, 4.4];
    for (let i = 0; i < islandXs.length; i += 1) {
      const pumpWorldX = afX - islandXs[i];
      list.push(
        {
          key: `fuel_outer_${i}`,
          kind: 'fuel',
          weight: 3,
          side: 'across',
          entryX: afX - 5.6,
          exitX: afX + 5.6,
          bayX: pumpWorldX,
          bayZ: 37.45,
          bayYaw: -Math.PI / 2,
          doorX: afX + 0.8,
          doorZ: 42.3
        },
        {
          key: `fuel_inner_${i}`,
          kind: 'fuel',
          weight: 2,
          side: 'across',
          entryX: afX - 5.6,
          exitX: afX + 5.6,
          bayX: pumpWorldX,
          bayZ: 40.65,
          bayYaw: -Math.PI / 2,
          doorX: afX + 0.8,
          doorZ: 42.3
        }
      );
    }
  } else if (rf && rf.isConstructing) {
    list.push({
      key: 'fuel_construct_visit',
      kind: 'fuel_inspect',
      weight: 3,
      side: 'across',
      entryX: afX - 5.6,
      exitX: afX + 5.6,
      bayX: afX - 1.5,
      bayZ: 35.1,
      bayYaw: -Math.PI / 2,
      doorX: afX - 1.5,
      doorZ: 36.2
    });
  }

  // 2. Придорожные магазины вдоль трассы (на другой стороне дороги)
  const ambShops = getAmbientRoadsideShopsForCity(cityCfg);
  for (const sh of ambShops) {
    for (const [bIdx, offX] of [[0, -1.45], [1, 1.45]]) {
      list.push({
        key: `${sh.id}_bay_${bIdx}`,
        kind: 'shop',
        weight: 1.5,
        side: 'across',
        entryX: sh.x - 2.2,
        exitX: sh.x + 2.2,
        bayX: sh.x + offX,
        bayZ: 36.2,
        bayYaw: Math.PI,
        doorX: sh.x,
        doorZ: 39.2
      });
    }
  }

  // 3. Построенные игроком придорожные магазины со своими парковками
  for (const zId of ['roadside_market', 'farmers_bazaar', 'car_showroom', 'station_kiosk']) {
    const z = state.zones[zId];
    if (!z || z.level < 1 || !z.slotId) continue;
    const sCfg = getSlotConfig(z.slotId, cityCfg);
    if (!sCfg || sCfg.slotType !== 'roadside') continue;
    for (const [bIdx, offX] of [[0, -1.45], [1, 1.45]]) {
      list.push({
        key: `${zId}_bay_${bIdx}`,
        kind: 'shop',
        weight: 2.6,
        side: 'near',
        entryX: sCfg.x + 2.2,
        exitX: sCfg.x - 2.2,
        bayX: sCfg.x + offX,
        bayZ: 21.2,
        bayYaw: 0,
        doorX: sCfg.x,
        doorZ: 18.2
      });
    }
  }

  // Надувные зазывалы вдоль дороги повышают частоту заезда прохожих машин на АЗС и в магазины
  const infl = getInflatableBonuses();
  for (const d of list) {
    if (d.kind === 'fuel' || d.kind === 'fuel_inspect') {
      d.weight *= 1 + infl.fuelTrafficBonus;
    } else if (d.kind === 'shop') {
      d.weight *= 1 + infl.shopTrafficBonus;
    }
  }

  return list;
}

const VISITOR_CAR_SPECS = [
  { color: '#38bdf8', modelKey: 'comf_octavia', carClass: 'comfort', shirt: '#facc15', bag: '#fb7185' },
  { color: '#f8fafc', modelKey: 'comf_jolion', carClass: 'comfort', shirt: '#38bdf8', bag: '#10b981' },
  { color: '#ef4444', modelKey: 'econ_rio', carClass: 'economy', shirt: '#a855f7', bag: '#f59e0b' },
  { color: '#10b981', modelKey: 'ev_zeekr', carClass: 'electro', shirt: '#22c55e', bag: '#38bdf8' },
  { color: '#94a3b8', modelKey: 'econ_logan', carClass: 'economy', shirt: '#fb923c', bag: '#eab308' },
  { color: '#1e293b', modelKey: 'biz_camry', carClass: 'business', shirt: '#e2e8f0', bag: '#10b981' }
];

function tickCommercialVisitors(state, simDtSec, streetLightsOn) {
  if (!scene || simDtSec <= 0) return;

  const infl = getInflatableBonuses();
  const hasInfl = infl.fuelTrafficBonus > 0 || infl.shopTrafficBonus > 0 || infl.cafeBonus > 0;
  const maxVisitors = hasInfl ? 5 : 4;

  visitorSpawnAcc -= simDtSec;
  if (visitorSpawnAcc <= 0 && commercialVisitors.length < maxVisitors) {
    visitorSpawnAcc = (hasInfl ? 1.85 : 2.4) + Math.random() * 1.6;
    const occupied = new Set(commercialVisitors.map((v) => v.dest.key));
    const candidates = collectCommercialDestinations(state).filter((d) => !occupied.has(d.key));
    if (candidates.length > 0) {
      let totalW = 0;
      for (const c of candidates) totalW += c.weight;
      let r = Math.random() * totalW;
      let chosen = candidates[0];
      for (const c of candidates) {
        r -= c.weight;
        if (r <= 0) {
          chosen = c;
          break;
        }
      }
      const sp = VISITOR_CAR_SPECS[Math.floor(Math.random() * VISITOR_CAR_SPECS.length)];
      const built = createDetailedCarMesh(
        { modelKey: sp.modelKey, class: sp.carClass, isUsed: false, condition: 96, cleanliness: 96 },
        sp.color,
        false
      );
      const ped = createShopperPedestrian(sp.shirt, sp.bag);
      scene.add(built.group);
      scene.add(ped.group);

      const fromLeft = chosen.side === 'across';
      const spawnX = fromLeft ? -84 : 84;
      const laneZ = fromLeft ? 30.0 : 26.0;
      const startYaw = fromLeft ? -Math.PI / 2 : Math.PI / 2;

      const wps = fromLeft
        ? [
            { x: chosen.entryX, z: 30.0 },
            { x: chosen.entryX, z: 34.8 },
            { x: chosen.bayX, z: chosen.bayZ, finalYaw: chosen.bayYaw }
          ]
        : [
            { x: chosen.entryX, z: 26.0 },
            { x: chosen.entryX, z: 22.8 },
            { x: chosen.bayX, z: chosen.bayZ, finalYaw: chosen.bayYaw }
          ];

      built.group.position.set(spawnX, 0.08, laneZ);
      built.group.rotation.y = startYaw;
      commercialVisitors.push({
        dest: chosen,
        group: built.group,
        wheels: built.wheels,
        headlights: built.headlights,
        ped,
        x: spawnX,
        z: laneZ,
        yaw: startYaw,
        speed: 11.5,
        waypoints: wps,
        phase: 'arriving',
        timer: 0,
        pedX: chosen.bayX,
        pedZ: chosen.bayZ,
        willWalkShop: chosen.kind === 'shop' || (chosen.kind === 'fuel' && Math.random() < 0.65)
      });
      sceneDirty = true;
    }
  }

  for (let i = commercialVisitors.length - 1; i >= 0; i -= 1) {
    const v = commercialVisitors[i];
    if (!v._vid) v._vid = `vis:${i}:${Math.round(v.x * 10)}`;
    if (v.phase === 'arriving' || v.phase === 'departing') {
      const moving = stepVehicleKinematics(v, simDtSec, v._vid);
      v.group.position.set(v.x, 0.08, v.z);
      v.group.rotation.y = v.yaw;
      for (const hl of v.headlights) hl.visible = streetLightsOn || moving;

      if (v.phase === 'arriving' && v.waypoints.length === 0) {
        if (v.willWalkShop) {
          v.phase = 'walk_in';
          v.pedX = v.dest.bayX + (v.dest.side === 'across' ? -0.75 : 0.75);
          v.pedZ = v.dest.bayZ;
          v.ped.bag.visible = false;
          v.ped.group.visible = true;
          v.ped.group.position.set(v.pedX, 0.08, v.pedZ);
        } else {
          v.phase = 'refueling';
          v.timer = 3.8 + Math.random() * 2.0;
        }
        sceneDirty = true;
      } else if (v.phase === 'departing' && (Math.abs(v.x) >= 82 || v.waypoints.length === 0)) {
        scene.remove(v.group);
        disposeObject3D(v.group);
        scene.remove(v.ped.group);
        disposeObject3D(v.ped.group);
        commercialVisitors.splice(i, 1);
        sceneDirty = true;
      }
    } else if (v.phase === 'refueling') {
      for (const hl of v.headlights) hl.visible = false;
      v.timer -= simDtSec;
      if (v.timer <= 0) {
        v.phase = 'departing';
        v.waypoints =
          v.dest.side === 'across'
            ? [
                { x: v.dest.exitX, z: 34.8 },
                { x: v.dest.exitX + 2.5, z: 30.0 },
                { x: 86, z: 30.0, stopAtEnd: false }
              ]
            : [
                { x: v.dest.exitX, z: 22.8 },
                { x: v.dest.exitX - 2.5, z: 26.0 },
                { x: -86, z: 26.0, stopAtEnd: false }
              ];
      }
    } else if (v.phase === 'walk_in' || v.phase === 'walk_out') {
      for (const hl of v.headlights) hl.visible = false;
      const tx = v.phase === 'walk_in' ? v.dest.doorX : v.dest.bayX + (v.dest.side === 'across' ? -0.75 : 0.75);
      const tz = v.phase === 'walk_in' ? v.dest.doorZ : v.dest.bayZ;
      const dx = tx - v.pedX;
      const dz = tz - v.pedZ;
      const dist = Math.hypot(dx, dz);
      const step = Math.min(dist, 2.35 * simDtSec);
      if (dist > 0.04) {
        v.pedX += (dx / dist) * step;
        v.pedZ += (dz / dist) * step;
        const bob = Math.abs(Math.sin(animClock * 9.5 + i)) * 0.08;
        v.ped.group.position.set(v.pedX, 0.08 + bob, v.pedZ);
        v.ped.group.rotation.y = Math.atan2(dx, dz);
        sceneDirty = true;
      } else if (v.phase === 'walk_in') {
        v.phase = 'shopping';
        v.ped.group.visible = false;
        v.timer = 2.2 + Math.random() * 1.6;
        sceneDirty = true;
      } else {
        v.ped.group.visible = false;
        v.phase = 'departing';
        v.waypoints =
          v.dest.side === 'across'
            ? [
                { x: v.dest.exitX, z: 34.8 },
                { x: v.dest.exitX + 2.5, z: 30.0 },
                { x: 86, z: 30.0, stopAtEnd: false }
              ]
            : [
                { x: v.dest.exitX, z: 22.8 },
                { x: v.dest.exitX - 2.5, z: 26.0 },
                { x: -86, z: 26.0, stopAtEnd: false }
              ];
        sceneDirty = true;
      }
    } else if (v.phase === 'shopping') {
      v.timer -= simDtSec;
      if (v.timer <= 0) {
        v.phase = 'walk_out';
        v.ped.bag.visible = true;
        v.ped.group.visible = true;
        sceneDirty = true;
      }
    }
  }
}

function initAmbientHighwayTraffic() {
  ambientTraffic.length = 0;
  const specs = [
    { x: -45, z: 30.0, speed: 11.0, dir: 1, color: '#3b82f6', modelKey: 'comf_octavia', carClass: 'comfort' },
    { x: 24, z: 30.0, speed: 12.6, dir: 1, color: '#e2e8f0', modelKey: 'comf_jolion', carClass: 'comfort' },
    { x: 38, z: 26.0, speed: 11.4, dir: -1, color: '#64748b', modelKey: 'econ_logan', carClass: 'economy' },
    { x: -20, z: 26.0, speed: 10.5, dir: -1, color: '#1e293b', modelKey: 'biz_bmw_x5', carClass: 'business' }
  ];
  for (const sp of specs) {
    const built = createDetailedCarMesh({ modelKey: sp.modelKey, class: sp.carClass, isUsed: false, condition: 95, cleanliness: 95 }, sp.color, false);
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
  sceneDirty = true;
  markersForceUpdate = true;
}

export function adjustCameraZoom(delta) {
  camCtrl.distance = clamp(camCtrl.distance - delta * 20, 22, 98);
  syncCameraTransform();
}

export function resetCameraView() {
  camCtrl.targetX = 0;
  camCtrl.targetZ = 1.0;
  camCtrl.distance = 56;
  camCtrl.yaw = 0.35;
  syncCameraTransform();
}

function updateHoverHighlight(clientX, clientY) {
  if (!canvas || !camera || !hoverHighlightMesh) return;
  const now = performance.now();
  if (now - lastHoverRayMs < 35) return;
  lastHoverRayMs = now;

  const rect = canvas.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return;
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);

  const hits = raycaster.intersectObjects(clickablePickMeshes, false);
  if (hits.length > 0) {
    const found = clickablePickTargets.find((t) => t.mesh === hits[0].object);
    if (found && found.bounds) {
      const nextKey = `${found.kind}:${found.zoneId || found.slotId || found.sectorId || ''}`;
      if (nextKey !== lastHoveredPickKey || !hoverHighlightMesh.visible) {
        lastHoveredPickKey = nextKey;
        hoverHighlightMesh.visible = true;
        hoverHighlightMesh.position.set(found.bounds.cx, 0.16, found.bounds.cz);
        hoverHighlightMesh.scale.set(found.bounds.w, 1, found.bounds.d);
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
        sceneDirty = true;
        markersForceUpdate = true;
      }
      if (hoverCursor !== 'pointer') {
        hoverCursor = 'pointer';
        canvas.style.cursor = 'pointer';
      }
      return;
    }
  }

  const nextCursor = camCtrl.isDragging ? 'grabbing' : 'grab';
  if (hoverCursor !== nextCursor) {
    hoverCursor = nextCursor;
    canvas.style.cursor = nextCursor;
  }
  if (lastHoveredPickKey !== '' || hoverHighlightMesh.visible) {
    lastHoveredPickKey = '';
    hoverHighlightMesh.visible = false;
    setHoveredPick(null);
    sceneDirty = true;
    markersForceUpdate = true;
  }
}

function handleSceneClick(clientX, clientY) {
  if (!canvas || !camera) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return;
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
  const hits = raycaster.intersectObjects(clickablePickMeshes, false);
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
      camCtrl.targetX = clamp(camCtrl.startTargetX - (dx * cosY + dy * sinY) * panScale, -52, 52);
      camCtrl.targetZ = clamp(camCtrl.startTargetZ - (-dx * sinY + dy * cosY) * panScale, -38, 45);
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
    if (hoverHighlightMesh && hoverHighlightMesh.visible) {
      hoverHighlightMesh.visible = false;
      sceneDirty = true;
    }
    if (lastHoveredPickKey !== '') {
      lastHoveredPickKey = '';
      setHoveredPick(null);
      markersForceUpdate = true;
    }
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

const seenMarkerKeys = new Set();

function upsertMarker(key, tag, cls, attrs, rx, ry, contentKey, buildHtml, opacity = '', color = '') {
  seenMarkerKeys.add(key);
  let entry = markerNodes.get(key);
  if (!entry || entry.tag !== tag) {
    const el = document.createElement(tag);
    if (entry?.el) entry.el.remove();
    entry = {
      el,
      tag,
      cls: '',
      attrSig: '',
      attrKeys: [],
      x: null,
      y: null,
      contentKey: null,
      opacity: '',
      color: ''
    };
    markersLayer.appendChild(el);
    markerNodes.set(key, entry);
  }

  const el = entry.el;
  if (entry.cls !== cls) {
    entry.cls = cls;
    el.className = cls;
  }

  const nextAttrSig = attrs ? Object.entries(attrs).map(([k, v]) => `${k}=${v}`).join('|') : '';
  if (entry.attrSig !== nextAttrSig) {
    for (const prevKey of entry.attrKeys) {
      if (!attrs || !(prevKey in attrs)) {
        el.removeAttribute(prevKey);
      }
    }
    const nextKeys = [];
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
        nextKeys.push(k);
      }
    }
    entry.attrSig = nextAttrSig;
    entry.attrKeys = nextKeys;
  }

  if (entry.x !== rx) {
    entry.x = rx;
    el.style.left = `${rx}px`;
  }
  if (entry.y !== ry) {
    entry.y = ry;
    el.style.top = `${ry}px`;
  }
  if (entry.opacity !== opacity) {
    entry.opacity = opacity;
    el.style.opacity = opacity;
  }
  if (entry.color !== color) {
    entry.color = color;
    el.style.color = color;
  }

  if (entry.contentKey !== contentKey) {
    entry.contentKey = contentKey;
    el.innerHTML = buildHtml();
  }
}

// Срочные 3D-маячки + всплывающая hover-табличка (ключевой DOM-пул с diff-обновлением)
function renderSceneDomMarkers(state = getState()) {
  if (!markersLayer || !camera || !canvas) return;
  const width = viewportWidth;
  const height = viewportHeight;
  if (width < 10 || height < 10) return;

  seenMarkerKeys.clear();

  // Во время любой мини-игры не показываем никаких 3D-уведомлений и всплывающих плашек
  if (state.runtime.activeMiniGame) {
    for (const [key, entry] of markerNodes.entries()) {
      entry.el.remove();
      markerNodes.delete(key);
    }
    return;
  }

  // 1. Всплывающая подсказка наведённого объекта
  const hov = state.runtime.hoveredPick;
  if (hov && !state.runtime.activeMiniGame && !state.runtime.daySummaryReport) {
    const pt = projectWorldToScreen(hov.worldX, 3.6, hov.worldZ, width, height);
    if (pt) {
      const clickHint = L('Клик — открыть', 'Click to open');
      const contentKey = `${hov.title}|${hov.sub}|${clickHint}`;
      upsertMarker(
        'hover',
        'div',
        'building-hover-tooltip',
        null,
        Math.round(pt.x),
        Math.round(pt.y),
        contentKey,
        () => `<strong>${escapeMarkerHtml(hov.title)}</strong><span>${escapeMarkerHtml(hov.sub)} · ${clickHint}</span>`
      );
    }
  }

  // 2. Грузовики снабжения, ждущие ручной приёмки накладной
  for (const d of state.warehouse.deliveries || []) {
    if (d.status !== 'awaiting_receive') continue;
    const actor = deliveryActors.get(d.id);
    if (!actor) continue;
    const pt = projectWorldToScreen(actor.x, 2.8, actor.z, width, height);
    if (!pt) continue;
    const lbl = L('ПРИНЯТЬ ГРУЗ', 'SIGN WAYBILL');
    upsertMarker(
      `dlv:${d.id}`,
      'button',
      'taxi-beacon-pin manual',
      { 'data-action': 'open-waybill', 'data-id': d.id },
      Math.round(pt.x),
      Math.round(pt.y),
      `waybill:${lbl}`,
      () => `${svgIcon('box', 15)}<span>${lbl}</span>`
    );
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
      const lbl = `${L('СТО ШТРАФ', 'TIRE LOCK')} ${mm}:${ss}`;
      upsertMarker(
        `car:${car.id}`,
        'div',
        'taxi-beacon-pin broken-station',
        null,
        Math.round(pt.x),
        Math.round(pt.y),
        `lock:${lbl}`,
        () => `${svgIcon('tire', 14)}<span>${lbl}</span>`
      );
      continue;
    }

    if (car.status === 'awaiting_manual' && car.serviceTask) {
      const pt = projectWorldToScreen(actor.x, 2.55, actor.z, width, height);
      if (!pt) continue;
      const iconName = car.serviceTask.type === 'refuel' ? 'fuel' : car.serviceTask.type === 'wash' ? 'droplet' : car.serviceTask.type === 'tire_change' ? 'tire' : 'wrench';
      if (!car.serviceTask.arrivedAtBay) {
        const lbl = L('ЕДЕТ НА ПОСТ', 'TO BAY');
        upsertMarker(
          `car:${car.id}`,
          'div',
          'taxi-beacon-pin resting',
          null,
          Math.round(pt.x),
          Math.round(pt.y),
          `tobay:${iconName}:${lbl}`,
          () => `${svgIcon(iconName, 13)}<span>${lbl}</span>`
        );
      } else {
        const sh = getActiveShiftStatus(car.serviceTask.roleId);
        const reason = sh.isOnBreak
          ? `${getBreakReasonLabel(sh.breakKind).toUpperCase()} (${Math.ceil(sh.breakRemainingSec)}с)`
          : getManualBayActionLabel(car, { uppercase: true });
        upsertMarker(
          `car:${car.id}`,
          'button',
          'taxi-beacon-pin manual',
          { 'data-action': 'open-bay-minigame', 'data-car-id': car.id },
          Math.round(pt.x),
          Math.round(pt.y),
          `manual:${iconName}:${reason}`,
          () => `${svgIcon(iconName, 15)}<span>${escapeMarkerHtml(reason)}</span>`
        );
      }
    } else if ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask) {
      const pt = projectWorldToScreen(actor.x, 2.45, actor.z, width, height);
      if (!pt) continue;
      const iconName = car.serviceTask.type === 'refuel' ? 'fuel' : car.serviceTask.type === 'wash' ? 'droplet' : car.serviceTask.type === 'tire_change' ? 'tire' : 'wrench';
      if (!car.serviceTask.arrivedAtBay) {
        const lbl = L('ЕДЕТ НА ПОСТ', 'TO BAY');
        upsertMarker(
          `car:${car.id}`,
          'div',
          'taxi-beacon-pin resting',
          null,
          Math.round(pt.x),
          Math.round(pt.y),
          `tobay:${iconName}:${lbl}`,
          () => `${svgIcon(iconName, 13)}<span>${lbl}</span>`
        );
      } else if (car.serviceTask.pausedNoStock) {
        const lbl = L('НЕТ РАСХОДНИКОВ!', 'NO SUPPLIES!');
        upsertMarker(
          `car:${car.id}`,
          'button',
          'taxi-beacon-pin broken-station',
          { 'data-action': 'open-hub', 'data-hub': 'supply', 'data-sub': 'warehouse' },
          Math.round(pt.x),
          Math.round(pt.y),
          `nostock:${lbl}`,
          () => `${svgIcon('alert', 14)}<span>${lbl}</span>`
        );
      } else if (car.serviceTask.pausedWorkerAway) {
        const sh = getActiveShiftStatus(car.serviceTask.roleId);
        const reason = sh.isOnBreak
          ? `${getBreakReasonLabel(sh.breakKind)} ${Math.ceil(sh.breakRemainingSec)}с · ${L('ПОДМЕНИТЬ', 'COVER')}`
          : L('СМЕНА УШЛА · ДОДЕЛАТЬ', 'SHIFT OFF · FINISH');
        upsertMarker(
          `car:${car.id}`,
          'button',
          'taxi-beacon-pin manual',
          { 'data-action': 'open-bay-minigame', 'data-car-id': car.id },
          Math.round(pt.x),
          Math.round(pt.y),
          `away:${iconName}:${reason}`,
          () => `${svgIcon(iconName, 14)}<span>${escapeMarkerHtml(reason)}</span>`
        );
      } else {
        const rem = Math.ceil(car.serviceTask.remainingSec || 0);
        const pct = Math.round(clamp(1 - car.serviceTask.remainingSec / Math.max(0.5, car.serviceTask.totalSec), 0, 1) * 100);
        upsertMarker(
          `car:${car.id}`,
          'div',
          'taxi-beacon-pin progress',
          null,
          Math.round(pt.x),
          Math.round(pt.y),
          `prog:${iconName}:${pct}:${rem}`,
          () => `${svgIcon(iconName, 13)}<span>${pct}% (${rem}с)</span>`
        );
      }
    } else if (car.status === 'idle' && !car.isBroken && actor.z <= 21.5 && checkCarReadyForTrip(car).ready) {
      const pt = projectWorldToScreen(actor.x, 2.35, actor.z, width, height);
      if (!pt) continue;
      const driver = getDriverAssignedToCar(car.id, true);
      if (!driver) {
        const lbl = L('НЕТ ВОДИТЕЛЯ', 'NO DRIVER');
        upsertMarker(
          `car:${car.id}`,
          'button',
          'taxi-beacon-pin nodriver',
          { 'data-action': 'idle-car-no-driver', 'data-car-id': car.id },
          Math.round(pt.x),
          Math.round(pt.y),
          `nodrv:${lbl}`,
          () => `${svgIcon('users', 13)}<span>${lbl}</span>`
        );
      } else if (!driver.isPlayer && (isDriverOnActiveBreak(driver) || driver.pendingBreakKind)) {
        const brkLabel = getDriverBreakLabel(driver) || L('ОТДЫХ', 'RESTING');
        const rem = driver.breakKind && !/\d+с\)/.test(brkLabel) ? ` (${Math.ceil(driver.breakRemainingSec || 0)}с)` : '';
        const fullLbl = `${brkLabel.toUpperCase()}${rem}`;
        upsertMarker(
          `car:${car.id}`,
          'button',
          'taxi-beacon-pin resting',
          { 'data-action': 'open-hub', 'data-hub': 'staff', 'data-sub': 'drivers' },
          Math.round(pt.x),
          Math.round(pt.y),
          `rest:${fullLbl}`,
          () => `${svgIcon('coffee', 13)}<span>${escapeMarkerHtml(fullLbl)}</span>`
        );
      }
    }
  }

  // 4. Значки поломок станций и строек
  for (const stationId of ['fuel_station', 'car_wash', 'workshop', 'tire_center']) {
    if (!isStationBroken(stationId)) continue;
    const b = getZoneScaffoldBounds(stationId, state);
    const pt = projectWorldToScreen(b.cx, 3.6, b.cz + 1.5, width, height);
    if (!pt) continue;
    const lbl = L('ПОЛОМКА • ПОЧИНИТЬ', 'BROKEN • REPAIR');
    upsertMarker(
      `brk:${stationId}`,
      'button',
      'taxi-beacon-pin broken-station',
      { 'data-action': 'repair-station', 'data-zone-id': stationId },
      Math.round(pt.x),
      Math.round(pt.y),
      `brk:${lbl}`,
      () => `${svgIcon('alert', 14)}<span>${lbl}</span>`
    );
  }

  for (const z of Object.values(state.zones)) {
    if (!z.isConstructing) continue;
    const b = getZoneScaffoldBounds(z.id, state);
    const pt = projectWorldToScreen(b.cx, b.h + 0.6, b.cz, width, height);
    if (!pt) continue;
    const pct = Math.round(clamp(1 - z.buildRemainingSec / Math.max(1, z.buildTotalSec), 0, 1) * 100);
    const lbl = `${L('СТРОЙКА', 'BUILD')} ${pct}%`;
    upsertMarker(
      `bld:${z.id}`,
      'button',
      'taxi-beacon-pin manual',
      { 'data-action': 'inspect-building', 'data-zone': z.id },
      Math.round(pt.x),
      Math.round(pt.y),
      `bld:${lbl}`,
      () => `${svgIcon('wrench', 14)}<span>${lbl}</span>`
    );
  }

  // 5. Значки отлучек работников над зданиями
  for (const roleCfg of Object.values(CONFIG.STAFF_ROLES)) {
    if (roleCfg.zoneId && getZoneLevel(roleCfg.zoneId) < 1) continue;
    const sh = getActiveShiftStatus(roleCfg.id);
    if (!sh.isOnBreak) continue;
    const b = getZoneScaffoldBounds(roleCfg.zoneId, state);
    const pt = projectWorldToScreen(b.cx, 4.4, b.cz, width, height);
    if (!pt) continue;
    const lbl = `${getBreakReasonLabel(sh.breakKind)} (${Math.ceil(sh.breakRemainingSec)}с)`;
    upsertMarker(
      `staffbrk:${roleCfg.id}`,
      'button',
      'taxi-beacon-pin resting',
      { 'data-action': 'inspect-building', 'data-zone': roleCfg.zoneId },
      Math.round(pt.x),
      Math.round(pt.y),
      `sbrk:${lbl}`,
      () => `${svgIcon('coffee', 13)}<span>${escapeMarkerHtml(lbl)}</span>`
    );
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
    upsertMarker(
      `fb:${fb.id}`,
      'div',
      'scene-float-text',
      null,
      Math.round(sx),
      Math.round(sy - p * 38),
      'static',
      () => {
        const cleanText = String(fb.text || '').replace(/[^\p{L}\p{N}\s+−•★%₽.,:!()\[\]-]/gu, '').trim();
        const badgeHtml = fb.priceBadge
          ? `<div class="price-verdict-pill ${fb.priceBadge.kind}">${escapeMarkerHtml(fb.priceBadge.label)}</div>`
          : '';
        return `<strong>${escapeMarkerHtml(cleanText || fb.text)}</strong>${fb.subtext ? `<small>${escapeMarkerHtml(fb.subtext)}</small>` : ''}${badgeHtml}`;
      },
      alpha.toFixed(2),
      fb.color || ''
    );
  }

  for (const [key, entry] of markerNodes.entries()) {
    if (!seenMarkerKeys.has(key)) {
      entry.el.remove();
      markerNodes.delete(key);
    }
  }
}

export function applyGraphicsSettings() {
  if (!renderer) return;
  const low = Boolean(getState().settings.lowGraphics);
  lastAppliedLowGraphics = low;
  document.body?.classList.toggle('low-gfx', low);
  renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = !low;
  if (sunLight) sunLight.castShadow = !low;
  shadowNeedsUpdate = true;
  sceneDirty = true;
  resizeTerritoryCanvas();
}

export function resizeTerritoryCanvas() {
  if (!canvas || !renderer || !camera) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w < 10 || h < 10) return;

  viewportWidth = w;
  viewportHeight = h;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  sceneDirty = true;
  markersForceUpdate = true;
}

function computeZonesSignature(state) {
  const zPart = Object.values(state.zones)
    .map((z) => `${z.id}:${z.level}:${z.slotId || ''}:${z.isConstructing ? 1 : 0}:${z.isBroken ? 1 : 0}`)
    .join('|');
  const lPart = Object.entries(state.landSectors || {})
    .map(([k, v]) => `${k}:${v ? 1 : 0}`)
    .join('|');
  return `${state.activeCityId || 'rural_plain'}__${getCurrentPark()?.name || ''}__f${getParkFenceLevel(state)}__${zPart}__${lPart}__${state.settings.lang}`;
}

function clearSceneActorsAndMarkers() {
  for (const actor of taxiActors.values()) {
    scene?.remove(actor.group);
    disposeObject3D(actor.group);
  }
  taxiActors.clear();
  for (const actor of deliveryActors.values()) {
    scene?.remove(actor.group);
    disposeObject3D(actor.group);
  }
  deliveryActors.clear();
  for (const v of commercialVisitors) {
    scene?.remove(v.group);
    disposeObject3D(v.group);
    scene?.remove(v.ped.group);
    disposeObject3D(v.ped.group);
  }
  commercialVisitors.length = 0;
  visitorSpawnAcc = 1.0;
  for (const entry of markerNodes.values()) entry.el.remove();
  markerNodes.clear();
}

export function initRenderer(canvasElement) {
  canvas = canvasElement;
  markersLayer = document.getElementById('scene-markers-layer');
  if (!canvas) return;

  const settings = getState().settings;
  lastAppliedLowGraphics = Boolean(settings.lowGraphics);
  lastAppliedLang = settings.lang || 'ru';

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !settings.lowGraphics,
    powerPreference: 'high-performance'
  });
  renderer.shadowMap.enabled = !settings.lowGraphics;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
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
  sunLight.castShadow = !settings.lowGraphics;
  sunLight.shadow.mapSize.set(1024, 1024);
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
  ringGeo.dispose();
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

  subscribe('zones_changed', () => {
    if (!isBackgroundSim()) {
      zonesDirty = true;
      markersForceUpdate = true;
    }
  });
  subscribe('zone_completed', () => {
    if (!isBackgroundSim()) {
      zonesDirty = true;
      markersForceUpdate = true;
    }
  });
  subscribe('staff_changed', () => {
    if (!isBackgroundSim()) {
      syncStaffFiguresVisibility();
      markersForceUpdate = true;
    }
  });
  subscribe('hour_changed', () => {
    if (!isBackgroundSim()) {
      syncStaffFiguresVisibility();
    }
  });
  subscribe('cars_changed', () => {
    if (!isBackgroundSim()) {
      sceneDirty = true;
      markersForceUpdate = true;
    }
  });
  subscribe('car_service_started', () => {
    if (!isBackgroundSim()) {
      sceneDirty = true;
      markersForceUpdate = true;
    }
  });
  subscribe('car_service_completed', () => {
    if (!isBackgroundSim()) {
      sceneDirty = true;
      markersForceUpdate = true;
    }
  });
  subscribe('trips_changed', () => {
    if (!isBackgroundSim()) {
      sceneDirty = true;
      markersForceUpdate = true;
    }
  });
  subscribe('warehouse_changed', () => {
    if (!isBackgroundSim()) markersForceUpdate = true;
  });
  subscribe('day_summary_changed', () => { markersForceUpdate = true; });
  subscribe('minigame_changed', () => { markersForceUpdate = true; });
  subscribe('waybill_changed', () => { markersForceUpdate = true; });
  subscribe('floating_feedback', () => {
    if (!isBackgroundSim()) markersForceUpdate = true;
  });

  subscribe('season_changed', () => {
    if (!isBackgroundSim()) {
      lastLightingKey = '';
      lastWeatherSeason = -1;
      rebuildStaticEnvironment();
    }
  });
  subscribe('park_renamed', () => {
    if (!isBackgroundSim()) {
      zonesDirty = true;
      rebuildStaticEnvironment();
    }
  });
  const rebuildWholeSceneForState = () => {
    clearSceneActorsAndMarkers();
    cachedParkingBaysCityId = '';
    lastLightingKey = '';
    lastWeatherSeason = -1;
    zonesSignature = '';
    rebuildStaticEnvironment();
    rebuildDynamicZones();
    zonesSignature = computeZonesSignature(getState());
    resetCameraView();
  };
  subscribe('active_city_changed', rebuildWholeSceneForState);
  subscribe('state_hydrated', rebuildWholeSceneForState);
  subscribe('state_reset', rebuildWholeSceneForState);

  subscribe('settings_changed', (nextSettings) => {
    const nextLow = Boolean(nextSettings?.lowGraphics);
    const nextLang = nextSettings?.lang || 'ru';
    if (nextLow !== lastAppliedLowGraphics) {
      applyGraphicsSettings();
    }
    if (nextLang !== lastAppliedLang) {
      lastAppliedLang = nextLang;
      rebuildStaticEnvironment();
      zonesDirty = true;
      rebuildDynamicZones();
      zonesSignature = computeZonesSignature(getState());
    }
  });
}

export function renderTerritoryFrame(realDtSec) {
  if (!renderer || !scene || !camera) return;
  const state = getState();
  const clampedRealDt = Math.min(0.08, Math.max(0, realDtSec));
  const simSpeed = state.runtime.isPaused ? 0 : (state.runtime.simSpeed || 1);
  const simDt = Math.min(0.36, clampedRealDt * simSpeed);

  if (simDt > 0) animClock += simDt;

  if (zonesDirty) {
    zonesDirty = false;
    const sig = computeZonesSignature(state);
    if (sig !== zonesSignature) {
      zonesSignature = sig;
      rebuildDynamicZones();
    }
  }

  const light = getSkyLightingState(state.gameTime.minuteOfDay, state.gameTime.seasonIndex);
  const lightingKey = `${state.gameTime.seasonIndex}|${Math.round(state.gameTime.minuteOfDay * 2)}`;
  if (lightingKey !== lastLightingKey) {
    lastLightingKey = lightingKey;
    scene.background.set(light.fogColor);
    scene.fog.color.set(light.fogColor);
    groundMesh.material.color.set(light.groundColor);
    sunLight.intensity = light.sunIntensity;
    hemiLight.intensity = light.ambientIntensity;

    for (const bulb of lampBulbs) bulb.visible = light.streetLights;
    for (const wMat of nightWindowMatCache.values()) {
      wMat.color.setHex(light.streetLights ? (wMat.userData?.litHex || 0xfef08a) : (wMat.userData?.dayHex || 0x334155));
    }
    sceneDirty = true;
  }

  if (simDt > 0 || sceneDirty) {
    if (simDt > 0) rebuildFrameVehicles(state);
    updateFleetActors(state, simDt, light.streetLights);
    updateSupplyDeliveries(state, simDt);
    tickCommercialVisitors(state, simDt, light.streetLights);
  }

  if (barrierArmPivot) {
    const lay = getCurrentCityConfig().layout;
    let vehicleAtGate = false;
    for (const a of taxiActors.values()) {
      if ((Math.abs(a.x - lay.entryX) < 5.0 || Math.abs(a.x - lay.exitX) < 5.0) && a.z > 9.0 && a.z < 25.5) {
        vehicleAtGate = true;
        break;
      }
    }
    if (!vehicleAtGate) {
      for (const d of deliveryActors.values()) {
        if ((Math.abs(d.x - lay.entryX) < 5.5 || Math.abs(d.x - lay.exitX) < 5.5) && d.z > 8.5 && d.z < 25.5) {
          vehicleAtGate = true;
          break;
        }
      }
    }
    const gateOpen = vehicleAtGate || state.activeTrips.length > 0;
    const armSign = lay.entryX < lay.barrierX ? -1 : 1;
    const targetRotZ = gateOpen ? armSign * 1.32 : 0;
    const diff = targetRotZ - barrierArmPivot.rotation.z;
    if (Math.abs(diff) > 0.002) {
      barrierArmPivot.rotation.z += diff * (1 - Math.exp(-8 * Math.max(0.001, simDt || clampedRealDt)));
      sceneDirty = true;
    } else if (diff !== 0) {
      barrierArmPivot.rotation.z = targetRotZ;
    }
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
    for (const ia of inflatableAnimators) {
      const t = animClock * 4.2 + ia.phase;
      if (ia.segs[0]) {
        ia.segs[0].rotation.z = Math.sin(t) * 0.16;
        ia.segs[0].rotation.x = Math.cos(t * 0.85) * 0.12;
      }
      if (ia.segs[1]) {
        ia.segs[1].rotation.z = Math.sin(t + 1.1) * 0.24;
        ia.segs[1].rotation.x = Math.cos(t * 1.15 + 0.7) * 0.18;
      }
      if (ia.segs[2]) {
        ia.segs[2].rotation.z = Math.sin(t + 2.2) * 0.28;
        ia.segs[2].rotation.x = Math.cos(t * 1.4 + 1.3) * 0.22;
      }
      if (ia.leftArm) {
        ia.leftArm.rotation.z = 0.65 + Math.sin(t * 1.9 + 0.4) * 0.75;
        ia.leftArm.rotation.x = Math.cos(t * 1.4) * 0.35;
      }
      if (ia.rightArm) {
        ia.rightArm.rotation.z = -0.65 - Math.sin(t * 1.85 + 1.7) * 0.75;
        ia.rightArm.rotation.x = Math.sin(t * 1.35) * 0.35;
      }
    }
    for (let i = 0; i < ambientTraffic.length; i += 1) {
      const tv = ambientTraffic[i];
      const av = computeTrafficAvoidance(
        tv.x,
        tv.z + (tv.latOffset || 0),
        tv.dir > 0 ? 1 : -1,
        0,
        `amb:${i}`,
        true,
        true
      );
      const targetSpd = tv.speed * av.speedScale;
      tv.curSpeed = (tv.curSpeed ?? tv.speed) + (targetSpd - (tv.curSpeed ?? tv.speed)) * (1 - Math.exp(-7 * simDt));
      const targetLat = clamp(av.steerRight * (tv.dir > 0 ? 1 : -1) * 0.75, -0.85, 0.85);
      tv.latOffset = (tv.latOffset || 0) + (targetLat - (tv.latOffset || 0)) * (1 - Math.exp(-6 * simDt));
      const dist = tv.curSpeed * simDt;
      tv.x += tv.dir * dist;
      if (tv.dir > 0 && tv.x > 88) {
        tv.x = -88;
        tv.latOffset = 0;
      }
      if (tv.dir < 0 && tv.x < -88) {
        tv.x = 88;
        tv.latOffset = 0;
      }
      tv.group.position.set(tv.x, 0.08, tv.z + tv.latOffset);
      tv.group.rotation.y = tv.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      for (const w of tv.wheels) w.rotation.x -= dist / 0.23;
      for (const hl of tv.headlights) hl.visible = light.streetLights;
    }
  }

  if (weatherPoints) {
    const sIdx = state.gameTime.seasonIndex;
    const showWeather = !state.settings.lowGraphics && (sIdx === 2 || sIdx === 3);
    if (weatherPoints.visible !== showWeather) {
      weatherPoints.visible = showWeather;
      sceneDirty = true;
    }
    if (showWeather && lastWeatherSeason !== sIdx) {
      lastWeatherSeason = sIdx;
      weatherPoints.material.color.set(sIdx === 3 ? 0xf8fafc : 0xffb800);
    }
    if (showWeather && simDt > 0) {
      const posAttr = weatherPoints.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i += 1) {
        let py = posAttr.getY(i) - simDt * 4.2;
        if (py < 0.2) py = 22;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }
  }

  const nowMs = performance.now();
  const minRenderIntervalMs = state.settings.lowGraphics ? 32 : 15.5;
  const needsRender = sceneDirty || (simDt > 0 && nowMs - lastRenderMs >= minRenderIntervalMs);
  if (needsRender) {
    if (renderer.shadowMap.enabled && (shadowNeedsUpdate || (simDt > 0 && nowMs - lastShadowMs >= 66))) {
      renderer.shadowMap.needsUpdate = true;
      shadowNeedsUpdate = false;
      lastShadowMs = nowMs;
    }
    renderer.render(scene, camera);
    lastRenderMs = nowMs;
    sceneDirty = false;
  }

  if (markersForceUpdate || (simDt > 0 && nowMs - lastMarkersMs >= 50)) {
    renderSceneDomMarkers(state);
    lastMarkersMs = nowMs;
    markersForceUpdate = false;
  }
}

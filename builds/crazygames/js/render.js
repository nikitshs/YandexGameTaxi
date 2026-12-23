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
  getCarDisplayName,
  isBackgroundSim,
  setSelectedBuilding,
  setSelectedSlot,
  setSelectedSector,
  setSelectedCar,
  setHoveredPick,
  subscribe,
  emitEvent
} from './state.js';
import { L, onLangChange } from './i18n.js';
import { svgIcon, colorSvg } from './icons.js';
import { getSkyLightingState, getDayWithinSeason } from './time.js';
import {
  getZoneLevel,
  getActiveShiftStatus,
  markStaffArrivedAtBreak,
  getBreakReasonLabel,
  isStationBroken,
  openStationRepairMiniGame,
  getActiveBuildingEvent,
  getBuildingInteractionSpec,
  openBuildingInteraction,
  getSlotConfig,
  getCityLotIds,
  isSlotOwned,
  isLandSectorOwned,
  getBuildSlotPurchaseCost,
  getSectorBounds,
  getParkFenceLevel,
  getInflatableBonuses
} from './buildings.js';
import {
  isElectricCar,
  isHelicopter,
  checkCarReadyForTrip,
  doesCarNeedBaseService,
  openMiniGameForWaitingCar,
  markCarArrivedAtBay,
  getManualBayActionLabel,
  activateCarNitro
} from './cars.js';
import {
  getActive3DEventsSnapshot,
  claimCashVanReward,
  claimSkyBlimpReward,
  claimStreetMicroSpot
} from './events3d.js';
import {
  getDriverAssignedToCar,
  isDriverOnActiveBreak,
  getDriverBreakLabel,
  markDriverArrivedAtBreak
} from './drivers.js';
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
  setBuildingNightEmissive,
  getSpinningWashBrushes,
  getCoreDelta
} from './buildings3d.js';
import { setTextureMaxAnisotropy, getGrassTexture, getWaterRippleTexture, sharedSnowUniform, applyWorldSurfaceShader } from './textures3d.js';
import { initModels3D, getModelsDebugInfo, hasCarGlb, hasEnvGlb, cloneEnvGlb, setGlbNightEmissive } from './models3d.js';
import {
  createDetailedCarMesh,
  createDetailedHelicopterMesh,
  getCarVisualKey,
  getCarWearTier,
  getAdditiveGlowMat,
  getRadialGlowTexture,
  getVehicleShadowMat,
  setVehicleShadowOpacity
} from './cars3d.js';
import { getDeviceProfile } from './sdk.js';

const HORIZON_X = 158;
const TRUCK_WHEEL_GEO = new THREE.CylinderGeometry(0.28, 0.28, 0.24, 12);
TRUCK_WHEEL_GEO.rotateZ(Math.PI / 2);
TRUCK_WHEEL_GEO.userData.shared = true;
const LIGHT_POOL_GEO = new THREE.PlaneGeometry(1, 1);
LIGHT_POOL_GEO.rotateX(-Math.PI / 2);
LIGHT_POOL_GEO.userData.shared = true;

let canvas = null;
let markersLayer = null;
let renderer = null;
let scene = null;
let camera = null;
let sunLight = null;
let hemiLight = null;
let yardHubLight = null;
let serviceBayLight = null;
let smokingZoneLight = null;
let groundMesh = null;

let worldStaticGroup = null;
let dynamicZonesGroup = null;
let cityLifeGroup = null;
let hoverHighlightMesh = null;
let carHoverHighlightRig = null;
let carSelectedHighlightRig = null;
let cashVanRig = null;
let skyBlimpRig = null;
let microSpotRig = null;
let eventRigsGlbKey = '';
let eventRigsLang = '';
let envGlbDirtyAt = 0;
let buildingsGlbDirtyAt = 0;
const animatedWaterTextures = [];
const STATIC_ENV_GLBS = new Set(['kpp_booth', 'boat_cruiser', 'water_buoy', 'quay_wall', 'mooring_bollard', 'tube_man_a', 'tube_man_b', 'tube_man_c']);
const zoneBounceTimers = new Map();
let zonesSignature = '';
let lastStreetCutoutSig = '';
let zonesDirty = true;

const taxiActors = new Map();
const deliveryActors = new Map();
const staffActors = new Map();
const driverBreakActors = new Map();
const breakSlotAssignments = new Map();
export const SMOKING_AREA_CENTER = Object.freeze({ x: -19.2, z: 12.0 });
export const WC_CABIN_CENTER = Object.freeze({ x: -26.2, z: 12.2 });
export const EAST_REST_CENTER = Object.freeze({ x: 20.0, z: 12.0 });
const courtyardBreakSpots = {
  smoke: { x: SMOKING_AREA_CENTER.x, z: SMOKING_AREA_CENTER.z },
  restroom: { x: WC_CABIN_CENTER.x, z: 11.1 },
  lunchFallback: { x: EAST_REST_CENTER.x, z: 11.45 }
};
const ambientTraffic = [];
const cityStreetTraffic = [];
const cityPedestrians = [];
const commercialVisitors = [];
const visitorPool = [];
let visitorSpawnAcc = 1.5;
const spinningBeacons = [];
const lampBulbs = [];
const staticNightGlowMeshes = [];
const zoneNightGlowMeshes = [];
const trafficLightSignals = [];
const nightWindowMatCache = new Map();
const constructionAnimators = [];
const radarDishes = [];
const inflatableAnimators = [];
const garageDoors = [];
const staffFigures = Object.create(null);
let barrierArmPivot = null;
let weatherPoints = null;
let animClock = 0;
let peopleAnimClock = 0;

let lastHoverRayMs = 0;
let lastHoveredPickKey = '';
let hoveredCarId = null;
let hoverCursor = 'grab';

let viewportWidth = 1280;
let viewportHeight = 720;
let sceneDirty = true;
let shadowNeedsUpdate = true;
let markersForceUpdate = true;
let lastRenderMs = 0;
let lastMarkersMs = 0;
let lastLightingKey = '';
let lastShadowKey = '';
let lastStreetLightsState = null;
let lastWeatherSeason = -1;
let lastAppliedLowGraphics = null;
let lastAppliedLang = null;

let cachedParkingBaysCityId = '';
let cachedParkingBays = [];
let cachedObstaclesKey = '';
let cachedObstacles = [];

const exclSparkPool = [];
const activeCarIdsSet = new Set();
const activeDeliveryIdsSet = new Set();
const markerNodes = new Map();

const camCtrl = {
  targetX: 0,
  targetZ: -1.5,
  distance: 52,
  yaw: 0.35,
  goalTargetX: 0,
  goalTargetZ: -1.5,
  goalDistance: 52,
  goalYaw: 0.35,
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
const heldCameraKeys = new Set();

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

export function getParkingBaysForCity(cityCfg = getCurrentCityConfig()) {
  const id = cityCfg?.id || '';
  if (cachedParkingBaysCityId === id && cachedParkingBays.length > 0) {
    return cachedParkingBays;
  }
  const d = getCoreDelta('parking_canopy', cityCfg);
  cachedParkingBaysCityId = id;
  cachedParkingBays = PARKING_BAYS.map((bp) => ({ x: bp.x + d.dx, z: bp.z + d.dz, yaw: bp.yaw }));
  return cachedParkingBays;
}

const BROKEN_LOT_COORDS = Object.freeze({
  // Western (Playgama / CrazyGames)
  suburbia: [-21.5, 2.2],
  miami: [21.5, 2.2],
  new_york: [-21.5, -13.0],
  london: [-21.5, -13.0],
  tokyo: [21.5, 2.2],
  dubai: [21.5, -13.0],
  // Yandex RU
  rural_plain: [-21.5, 2.2],
  forest_outpost: [21.5, 2.2],
  village_town: [21.5, 2.2],
  industrial_zone: [-21.5, -13.0],
  provincial_city: [-21.5, -13.0],
  waterfront_bay: [21.5, 2.2],
  regional_center: [21.5, 2.2],
  capital_metro: [21.5, -13.0]
});

export function getBrokenCarLotLayout(cityCfg = getCurrentCityConfig()) {
  const [x, z] = BROKEN_LOT_COORDS[cityCfg?.id] || [-21.5, 2.2];
  const yaw = z > 0 ? Math.PI : 0;
  return {
    x,
    z,
    w: 10.2,
    d: 4.4,
    yaw,
    spots: [-3.6, -1.2, 1.2, 3.6].map((dx) => ({ x: x + dx, z, yaw }))
  };
}

function getBrokenQueueSpotMap(state, cityCfg) {
  const lot = getBrokenCarLotLayout(cityCfg);
  const queued = (state.cars || [])
    .filter((c) => !isHelicopter(c) && c.isBroken && c.status === 'idle')
    .sort((a, b) => (a.brokenSinceMs || 0) - (b.brokenSinceMs || 0));
  const map = new Map();
  for (let i = 0; i < queued.length; i += 1) {
    if (i < lot.spots.length) {
      map.set(queued[i].id, { idx: i, spot: lot.spots[i] });
    }
  }
  return map;
}

export function getServiceBaySpots(zoneId) {
  const cityCfg = getCurrentCityConfig();
  if (zoneId === 'tire_center') {
    const slotId = getState().zones.tire_center?.slotId;
    const tcLvl = Math.max(1, getState().zones.tire_center?.level || 1);
    const slotCfg = slotId ? getSlotConfig(slotId, cityCfg) : null;
    if (slotCfg) {
      const yaw = slotCfg.yaw || 0;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const lxArr = tcLvl >= 3 ? [-2.65, 0, 2.65] : tcLvl === 2 ? [-1.75, 1.75] : [0];
      const fwdZ = -0.75;
      const approachZ = 5.4;
      return lxArr.map((lx) => ({
        x: slotCfg.x + lx * cosY + fwdZ * sinY,
        z: slotCfg.z - lx * sinY + fwdZ * cosY,
        yaw,
        approachX: slotCfg.x + lx * cosY + approachZ * sinY,
        approachZ: slotCfg.z - lx * sinY + approachZ * cosY
      }));
    }
  }
  const d = getCoreDelta(zoneId, cityCfg);
  if (zoneId === 'fuel_station') {
    return [
      { x: -18.2 + d.dx, z: -3.6 + d.dz, yaw: Math.PI, approachX: -18.2 + d.dx, approachZ: -0.2 + d.dz },
      { x: -14.9 + d.dx, z: -3.6 + d.dz, yaw: Math.PI, approachX: -14.9 + d.dx, approachZ: -0.2 + d.dz },
      { x: -19.8 + d.dx, z: -7.8 + d.dz, yaw: Math.PI, approachX: (d.dx > 20 ? -24.5 : -14.4) + d.dx, approachZ: -7.8 + d.dz }
    ];
  }
  if (zoneId === 'car_wash') {
    return [
      { x: 18.1 + d.dx, z: 1.0 + d.dz, yaw: Math.PI, approachX: 18.1 + d.dx, approachZ: 5.0 + d.dz },
      { x: 21.5 + d.dx, z: 1.0 + d.dz, yaw: Math.PI, approachX: 21.5 + d.dx, approachZ: 5.0 + d.dz }
    ];
  }
  const wsLvl = getZoneLevel('workshop');
  if (wsLvl <= 1) {
    return [
      { x: 17.2 + d.dx, z: -10.5 + d.dz, yaw: 0, approachX: 17.2 + d.dx, approachZ: -6.2 + d.dz },
      { x: 17.2 + d.dx, z: -6.8 + d.dz, yaw: 0, approachX: 17.2 + d.dx, approachZ: -4.2 + d.dz }
    ];
  }
  return [
    { x: 16.5 + d.dx, z: -10.55 + d.dz, yaw: 0, approachX: 16.5 + d.dx, approachZ: -5.4 + d.dz },
    { x: 20.4 + d.dx, z: -10.55 + d.dz, yaw: 0, approachX: 20.4 + d.dx, approachZ: -5.4 + d.dz }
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

const STAFF_SHIRT_COLORS = Object.freeze({
  fueler: '#10b981',
  washer: '#38bdf8',
  mechanic: '#ffb800',
  tire_master: '#f97316',
  dispatcher: '#22c55e',
  lawyer: '#eab308'
});

function createArticulatedPersonMesh(shirtHex = '#38bdf8', pantsHex = '#1e293b', hatHex = null) {
  const g = new THREE.Group();
  const bodyRoot = new THREE.Group();
  g.add(bodyRoot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.09, 0.42, 0);
  addBox(leftLegPivot, 0.14, 0.42, 0.15, pantsHex, 0, -0.42, 0, { castShadow: false });
  bodyRoot.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.09, 0.42, 0);
  addBox(rightLegPivot, 0.14, 0.42, 0.15, pantsHex, 0, -0.42, 0, { castShadow: false });
  bodyRoot.add(rightLegPivot);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.42, 0);
  bodyRoot.add(torsoPivot);

  addBox(torsoPivot, 0.34, 0.48, 0.22, shirtHex, 0, 0, 0, { castShadow: false });

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.50, 0);
  addBox(headPivot, 0.24, 0.24, 0.24, '#f1c27d', 0, 0, 0, { castShadow: false });
  if (hatHex) {
    addBox(headPivot, 0.27, 0.09, 0.28, hatHex, 0, 0.22, 0.02, { castShadow: false });
  }
  torsoPivot.add(headPivot);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.22, 0.42, 0);
  addBox(leftArmPivot, 0.11, 0.40, 0.12, shirtHex, 0, -0.36, 0, { castShadow: false });
  torsoPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.22, 0.42, 0);
  addBox(rightArmPivot, 0.11, 0.40, 0.12, shirtHex, 0, -0.36, 0, { castShadow: false });
  torsoPivot.add(rightArmPivot);

  // Съёмные 3D-инструменты и атрибуты
  const props = {};

  // 1. Заправочный пистолет + шланг + индикатор потока (fueler)
  const nozzle = new THREE.Group();
  addBox(nozzle, 0.07, 0.07, 0.36, '#0f172a', 0, -0.36, 0.18, { castShadow: false });
  addBox(nozzle, 0.05, 0.05, 0.24, '#94a3b8', 0, -0.33, 0.38, { castShadow: false });
  addBox(nozzle, 0.04, 0.22, 0.04, '#1e293b', 0, -0.48, 0.08, { castShadow: false });
  const fuelFlowDot = addBox(nozzle, 0.06, 0.06, 0.06, '#10b981', 0, -0.31, 0.24, { castShadow: false });
  nozzle.visible = false;
  rightArmPivot.add(nozzle);
  props.nozzle = nozzle;
  props.fuelFlowDot = fuelFlowDot;

  // 2. Пистолет Керхера и струя пены (washer)
  const karcher = new THREE.Group();
  addBox(karcher, 0.08, 0.10, 0.42, '#facc15', 0, -0.36, 0.22, { castShadow: false });
  addBox(karcher, 0.04, 0.04, 0.42, '#cbd5e1', 0, -0.34, 0.56, { castShadow: false });
  const spray = new THREE.Group();
  const mistMatA = getLambertMat('#bae6fd', { transparent: true, opacity: 0.65 });
  const mistMatB = getLambertMat('#f8fafc', { transparent: true, opacity: 0.55 });
  for (let s = 0; s < 4; s += 1) {
    const p = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, s % 2 === 0 ? mistMatA : mistMatB);
    p.scale.set(0.14 + s * 0.05, 0.14 + s * 0.04, 0.18);
    p.position.set(0, -0.32, 0.78 + s * 0.25);
    p.castShadow = false;
    spray.add(p);
  }
  karcher.add(spray);
  karcher.visible = false;
  rightArmPivot.add(karcher);
  props.karcher = karcher;
  props.karcherSpray = spray;

  // 3. Гаечный ключ + мягкий импульс работы (mechanic)
  const wrench = new THREE.Group();
  addBox(wrench, 0.06, 0.06, 0.40, '#e2e8f0', 0, -0.36, 0.20, { castShadow: false });
  addBox(wrench, 0.11, 0.05, 0.10, '#94a3b8', 0, -0.36, 0.41, { castShadow: false });
  const spark = addBox(wrench, 0.14, 0.14, 0.14, '#fbbf24', 0, -0.34, 0.44, { castShadow: false });
  spark.visible = false;
  wrench.visible = false;
  rightArmPivot.add(wrench);
  props.wrench = wrench;
  props.wrenchSpark = spark;

  // 4. Пневматический гайковёрт (tire_master — откручивание/затяжка гаек)
  const impactGun = new THREE.Group();
  addBox(impactGun, 0.11, 0.14, 0.26, '#f97316', 0, -0.34, 0.16, { castShadow: false });
  addBox(impactGun, 0.06, 0.14, 0.07, '#0f172a', 0, -0.45, 0.08, { castShadow: false });
  addBox(impactGun, 0.06, 0.06, 0.18, '#cbd5e1', 0, -0.34, 0.34, { castShadow: false });
  impactGun.visible = false;
  rightArmPivot.add(impactGun);
  props.impactGun = impactGun;

  // 5. Запасное колесо в двух руках (tire_master — установка колеса)
  const tireProp = new THREE.Mesh(SHARED_GEOS.UNIT_TORUS_TIRE, getLambertMat('#0b0d11'));
  tireProp.scale.setScalar(0.72);
  tireProp.position.set(0, 0.24, 0.36);
  tireProp.visible = false;
  torsoPivot.add(tireProp);
  props.tire = tireProp;

  // 6. Планшет и ручка (dispatcher / lawyer)
  const clipboard = new THREE.Group();
  addBox(clipboard, 0.24, 0.04, 0.30, '#1e293b', 0, -0.34, 0.18, { castShadow: false });
  addBox(clipboard, 0.18, 0.045, 0.24, '#f8fafc', 0, -0.335, 0.19, { castShadow: false });
  clipboard.visible = false;
  leftArmPivot.add(clipboard);
  props.clipboard = clipboard;

  const pen = addBox(rightArmPivot, 0.03, 0.03, 0.18, '#38bdf8', 0, -0.35, 0.14, { castShadow: false });
  pen.visible = false;
  props.pen = pen;

  // 7. Сигарета и клубы дыма (перекур)
  const cigGrp = new THREE.Group();
  addBox(cigGrp, 0.04, 0.04, 0.16, '#f8fafc', 0, -0.36, 0.12, { castShadow: false });
  addBox(cigGrp, 0.045, 0.045, 0.04, '#ef4444', 0, -0.36, 0.21, { castShadow: false });
  const smokePuffs = [];
  for (let sp = 0; sp < 3; sp += 1) {
    const puff = new THREE.Mesh(
      SHARED_GEOS.UNIT_ICO,
      getLambertMat('#cbd5e1', { transparent: true, opacity: 0.65 })
    );
    puff.scale.setScalar(0.08 + sp * 0.03);
    puff.position.set(0, -0.2 + sp * 0.2, 0.22);
    cigGrp.add(puff);
    smokePuffs.push(puff);
  }
  cigGrp.visible = false;
  rightArmPivot.add(cigGrp);
  props.cigarette = cigGrp;
  props.smokePuffs = smokePuffs;

  // 8. Стаканчик кофе (обед)
  const coffee = addBox(rightArmPivot, 0.10, 0.16, 0.10, '#f59e0b', 0, -0.36, 0.12, { castShadow: false });
  coffee.visible = false;
  props.coffee = coffee;

  return {
    group: g,
    bodyRoot,
    torsoPivot,
    headPivot,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    props
  };
}

function setPersonActiveProp(actor, activeName = '') {
  for (const key of ['nozzle', 'karcher', 'wrench', 'impactGun', 'tire', 'clipboard', 'cigarette', 'coffee']) {
    if (actor.props[key]) {
      actor.props[key].visible = key === activeName;
    }
  }
  if (actor.props.pen) {
    actor.props.pen.visible = activeName === 'clipboard';
  }
  if (actor.props.wrenchSpark && activeName !== 'wrench') {
    actor.props.wrenchSpark.visible = false;
  }
}

function getCourtyardLunchSpot(state) {
  const cafe = state.zones?.driver_cafe;
  if (cafe && cafe.level >= 1 && cafe.slotId) {
    const sCfg = getSlotConfig(cafe.slotId, getCurrentCityConfig());
    if (sCfg && sCfg.slotType !== 'street') {
      return { x: sCfg.x, z: sCfg.z + 2.4 };
    }
  }
  return courtyardBreakSpots.lunchFallback;
}

function checkLotOwnedInState(slotId, state, cityCfg) {
  const lotIds = getCityLotIds(cityCfg);
  if (!lotIds.includes(slotId)) return false;
  const st = state?.buildSlots?.[slotId];
  const cfg = CONFIG.BUILD_SLOTS?.[slotId];
  if (cfg && (cfg.lotCost || 0) === 0) return true;
  return Boolean(st?.owned || st?.buildingId);
}

export function getCompoundFenceRegions(state = getState(), cityCfg = getCurrentCityConfig()) {
  const hasNorth = ['slot_nc_1', 'slot_nc_2', 'slot_nc_3'].some((sid) => checkLotOwnedInState(sid, state, cityCfg));
  const hasWest = ['slot_wi_1', 'slot_wi_2', 'slot_wi_3'].some((sid) => checkLotOwnedInState(sid, state, cityCfg));
  const hasEast = ['slot_ei_1', 'slot_ei_2'].some((sid) => checkLotOwnedInState(sid, state, cityCfg));

  const baseW = -30.2;
  const baseE = 30.2;
  const baseN = -20.5;
  const frontZ = 13.8;
  const regions = [
    { id: 'main', minX: baseW, maxX: baseE, minZ: baseN, maxZ: frontZ, hasNorth, hasWest, hasEast }
  ];

  if (hasNorth) {
    const ncBounds = getSectorBounds(CONFIG.LAND_SECTORS.north_courtyard, cityCfg);
    regions.push({
      id: 'north',
      minX: ncBounds.cx - ncBounds.w * 0.5 - 0.3,
      maxX: ncBounds.cx + ncBounds.w * 0.5 + 0.3,
      minZ: -34.0,
      maxZ: baseN
    });
  }
  if (hasWest) {
    const wiBounds = getSectorBounds(CONFIG.LAND_SECTORS.west_industrial, cityCfg);
    regions.push({
      id: 'west',
      minX: -44.8,
      maxX: baseW,
      minZ: Math.min(baseN, wiBounds.cz - wiBounds.d * 0.5 - 0.3),
      maxZ: Math.max(frontZ, wiBounds.cz + wiBounds.d * 0.5 + 0.3)
    });
  }
  if (hasEast) {
    const eiBounds = getSectorBounds(CONFIG.LAND_SECTORS.east_industrial, cityCfg);
    regions.push({
      id: 'east',
      minX: baseE,
      maxX: 44.8,
      minZ: Math.min(baseN, eiBounds.cz - eiBounds.d * 0.5 - 0.3),
      maxZ: Math.max(frontZ, eiBounds.cz + eiBounds.d * 0.5 + 0.3)
    });
  }
  return regions;
}

function getInsetFenceBoxes(state, cityCfg, margin = 0.65) {
  const raw = getCompoundFenceRegions(state, cityCfg);
  const main = raw[0];
  return raw.map((r) => {
    if (r.id === 'main') {
      return {
        minX: r.hasWest ? r.minX - margin : r.minX + margin,
        maxX: r.hasEast ? r.maxX + margin : r.maxX - margin,
        minZ: r.hasNorth ? r.minZ - margin : r.minZ + margin,
        maxZ: r.maxZ - margin
      };
    }
    if (r.id === 'north') {
      return { minX: r.minX + margin, maxX: r.maxX - margin, minZ: r.minZ + margin, maxZ: r.maxZ + margin };
    }
    if (r.id === 'west') {
      return { minX: r.minX + margin, maxX: r.maxX + margin, minZ: r.minZ + margin, maxZ: r.maxZ - margin };
    }
    return { minX: r.minX - margin, maxX: r.maxX - margin, minZ: r.minZ + margin, maxZ: r.maxZ - margin };
  });
}

export function isInsideCompoundFence(x, z, state = getState(), cityCfg = getCurrentCityConfig(), margin = 0.65) {
  const boxes = getInsetFenceBoxes(state, cityCfg, margin);
  for (let i = 0; i < boxes.length; i += 1) {
    const b = boxes[i];
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return true;
  }
  return false;
}

export function clampInsideCompoundFence(x, z, state = getState(), cityCfg = getCurrentCityConfig(), margin = 0.72) {
  const boxes = getInsetFenceBoxes(state, cityCfg, margin);
  let bestX = clamp(x, boxes[0].minX, boxes[0].maxX);
  let bestZ = clamp(z, boxes[0].minZ, boxes[0].maxZ);
  let bestDist2 = (bestX - x) ** 2 + (bestZ - z) ** 2;
  for (let i = 1; i < boxes.length; i += 1) {
    const b = boxes[i];
    const cx = clamp(x, b.minX, b.maxX);
    const cz = clamp(z, b.minZ, b.maxZ);
    const d2 = (cx - x) ** 2 + (cz - z) ** 2;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      bestX = cx;
      bestZ = cz;
    }
  }
  return { x: bestX, z: bestZ };
}

export function getSmokingAreaSlots() {
  return [
    { x: -21.3, z: 11.4, yaw: 0 },
    { x: -19.9, z: 11.4, yaw: 0 },
    { x: -18.5, z: 11.4, yaw: 0 },
    { x: -17.1, z: 11.4, yaw: 0 },
    { x: -20.7, z: 12.6, yaw: Math.PI },
    { x: -19.3, z: 12.6, yaw: Math.PI },
    { x: -17.9, z: 12.6, yaw: Math.PI },
    { x: -16.5, z: 12.6, yaw: Math.PI }
  ];
}

export function getWcQueueSlots() {
  return [
    { x: -26.2, z: 10.9, yaw: 0 },
    { x: -24.8, z: 11.2, yaw: -Math.PI / 2 },
    { x: -27.5, z: 11.2, yaw: Math.PI / 2 }
  ];
}

export function getShiftChangeSlots(cityCfg = getCurrentCityConfig()) {
  const kppX = cityCfg?.layout?.kpp?.x ?? 0;
  return [-1.5, 0, 1.5].map((ox) => ({
    x: clamp(kppX + ox, -28.8, 28.8),
    z: 11.45,
    yaw: 0
  }));
}

export function getRestAreaSlots(state = getState(), cityCfg = getCurrentCityConfig()) {
  const cafe = state?.zones?.driver_cafe;
  if (cafe && cafe.level >= 1 && cafe.slotId) {
    const sCfg = getSlotConfig(cafe.slotId, cityCfg);
    if (sCfg && sCfg.slotType !== 'street') {
      const yaw = sCfg.yaw || 0;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);
      return [-2.2, -1.1, 0, 1.1, 2.2].map((lat) => {
        const pt = clampInsideCompoundFence(
          sCfg.x + fx * 3.15 + rx * lat,
          sCfg.z + fz * 3.15 + rz * lat,
          state,
          cityCfg,
          0.72
        );
        return { x: pt.x, z: pt.z, yaw: yaw + Math.PI };
      });
    }
  }
  return [17.6, 18.9, 20.2, 21.5, 22.8].map((x) => ({ x, z: 11.45, yaw: 0 }));
}

export function getCourtyardObstacles(state = getState(), cityCfg = getCurrentCityConfig()) {
  const obsKey = `${cityCfg?.id || ''}|${zonesSignature}`;
  if (obsKey === cachedObstaclesKey && cachedObstacles.length > 0) {
    return cachedObstacles;
  }
  const list = [];
  const lay = cityCfg.layout;
  const parkZones = state?.zones || {};

  // Основные постройки двора (парковка, мойка, СТО, КПП, санузел)
  const wash = lay.core.car_wash;
  const shop = lay.core.workshop;
  const fuel = lay.core.fuel_station;
  if (wash) {
    const dWash = getCoreDelta('car_wash', cityCfg);
    const washLvl = Math.max(1, parkZones.car_wash?.level || 1);
    const minX = (washLvl === 1 ? 16.0 : washLvl >= 3 ? 19.8 - 3.9 : 18.1 - 2.3) + dWash.dx;
    const maxX = (washLvl === 1 ? 23.1 : washLvl >= 3 ? 19.8 + 3.9 : 18.1 + 2.3) + dWash.dx;
    const minZ = (washLvl === 1 ? -0.8 : -2.2) + dWash.dz;
    const maxZ = (washLvl === 1 ? 2.8 : 4.2) + dWash.dz;
    list.push({ zoneId: 'car_wash', minX, maxX, minZ, maxZ });
  }
  if (shop) {
    const dWs = getCoreDelta('workshop', cityCfg);
    list.push({
      zoneId: 'workshop',
      minX: 13.9 + dWs.dx,
      maxX: 23.1 + dWs.dx,
      minZ: -14.2 + dWs.dz,
      maxZ: -8.0 + dWs.dz
    });
  }
  if (fuel) {
    // Real 3D operator booth & far-left price totem pylon (OUTSIDE drive/exit lanes!)
    const dFuel = getCoreDelta('fuel_station', cityCfg);
    const boothX = -22.8 + dFuel.dx;
    const boothZ = -8.9 + dFuel.dz;
    list.push({ zoneId: 'fuel_station', minX: boothX - 1.8, maxX: boothX + 1.8, minZ: boothZ - 1.8, maxZ: boothZ + 1.8 });
    list.push({ zoneId: 'fuel_totem', minX: -25.1 + dFuel.dx, maxX: -24.1 + dFuel.dx, minZ: -1.9 + dFuel.dz, maxZ: -0.9 + dFuel.dz });
  }
  const brokenLot = getBrokenCarLotLayout(cityCfg);
  if (brokenLot) {
    list.push({
      zoneId: 'broken_lot',
      minX: brokenLot.x - brokenLot.w * 0.5,
      maxX: brokenLot.x + brokenLot.w * 0.5,
      minZ: brokenLot.z - brokenLot.d * 0.5,
      maxZ: brokenLot.z + brokenLot.d * 0.5
    });
  }
  list.push({ zoneId: 'wc', minX: WC_CABIN_CENTER.x - 1.05, maxX: WC_CABIN_CENTER.x + 1.05, minZ: WC_CABIN_CENTER.z - 1.0, maxZ: WC_CABIN_CENTER.z + 1.0 });

  for (const sid of getCityLotIds(cityCfg)) {
    const sc = getSlotConfig(sid, cityCfg);
    const zId = state?.buildSlots?.[sid]?.buildingId;
    if (!sc || !zId || sc.slotType === 'street' || sc.slotType === 'roadside') continue;
    const zObj = parkZones[zId];
    if (!zObj || zObj.level < 1) continue;
    const cosY = Math.abs(Math.cos(sc.yaw || 0));
    const sinY = Math.abs(Math.sin(sc.yaw || 0));
    let localW = 2.75;
    let localD = 2.15;
    let zOff = 0;
    if (zId === 'tire_center') {
      const tcLvl = Math.max(1, zObj.level || 1);
      localW = (tcLvl >= 3 ? 9.0 : tcLvl === 2 ? 7.4 : 5.4) * 0.5 + 0.1;
      localD = 2.75;
      zOff = -0.65;
    }
    const wx = sc.x + zOff * Math.sin(sc.yaw || 0);
    const wz = sc.z + zOff * Math.cos(sc.yaw || 0);
    const hw = localW * cosY + localD * sinY;
    const hd = localW * sinY + localD * cosY;
    list.push({ zoneId: zId, minX: wx - hw, maxX: wx + hw, minZ: wz - hd, maxZ: wz + hd });
  }
  cachedObstaclesKey = obsKey;
  cachedObstacles = list;
  return list;
}

function getObstaclesForStaff(obstacles, exemptZoneId = null) {
  if (!exemptZoneId) return obstacles;
  return obstacles.filter((o) => o.zoneId !== exemptZoneId);
}

function segmentCrossesObstacle(ax, az, bx, bz, obs, pad = 0.28) {
  const minX = obs.minX - pad;
  const maxX = obs.maxX + pad;
  const minZ = obs.minZ - pad;
  const maxZ = obs.maxZ + pad;
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;
  for (const [p, q] of [[-dx, ax - minX], [dx, maxX - ax], [-dz, az - minZ], [dz, maxZ - az]]) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

function isSegmentClearForPerson(ax, az, bx, bz, state, cityCfg, obstacles) {
  const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 2.2));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const pz = az + (bz - az) * t;
    if (!isInsideCompoundFence(px, pz, state, cityCfg, 0.55)) return false;
  }
  for (let i = 0; i < obstacles.length; i += 1) {
    if (segmentCrossesObstacle(ax, az, bx, bz, obstacles[i], 0.24)) return false;
  }
  return true;
}

export function buildPersonWalkPath(fromX, fromZ, toX, toZ, state = getState(), cityCfg = getCurrentCityConfig(), customObstacles = null) {
  const start = clampInsideCompoundFence(fromX, fromZ, state, cityCfg, 0.72);
  const goal = clampInsideCompoundFence(toX, toZ, state, cityCfg, 0.72);
  const directDist = Math.hypot(goal.x - start.x, goal.z - start.z);
  if (directDist < 0.35) return [{ x: goal.x, z: goal.z }];

  const obstacles = Array.isArray(customObstacles) ? customObstacles : getCourtyardObstacles(state, cityCfg);
  if (directDist < 9.5 && isSegmentClearForPerson(start.x, start.z, goal.x, goal.z, state, cityCfg, obstacles)) {
    return [{ x: goal.x, z: goal.z }];
  }

  const lay = cityCfg.layout;
  const laneZ = lay.laneZ || 7.2;
  const zS = Math.min(10.55, laneZ + 2.35);
  const zN = Math.max(laneZ - 2.35, 3.8);
  const kppX = clamp(lay.kpp?.x ?? 0, -24, 24);

  const nodes = [
    { id: 's_w2', x: -27.2, z: zS },
    { id: 's_wc', x: -26.2, z: zS },
    { id: 's_sm', x: -19.2, z: zS },
    { id: 's_wl', x: -14.0, z: zS },
    { id: 's_kpp', x: kppX, z: zS },
    { id: 's_c', x: 0, z: zS },
    { id: 's_el', x: 14.0, z: zS },
    { id: 's_rest', x: 20.0, z: zS },
    { id: 's_e2', x: 27.2, z: zS },

    { id: 'n_w2', x: -27.2, z: zN },
    { id: 'n_wl', x: -14.0, z: zN },
    { id: 'n_c', x: 0, z: zN },
    { id: 'n_el', x: 14.0, z: zN },
    { id: 'n_e2', x: 27.2, z: zN },

    { id: 'w_mid', x: -14.0, z: -2.5 },
    { id: 'w_up', x: -14.0, z: -10.5 },
    { id: 'w_top', x: -14.0, z: -17.6 },
    { id: 'e_mid', x: 14.0, z: -2.5 },
    { id: 'e_up', x: 14.0, z: -10.5 },
    { id: 'e_top', x: 14.0, z: -17.6 },
    { id: 'top_c', x: 0, z: -17.6 }
  ];

  const edges = [
    ['s_w2', 's_wc'], ['s_wc', 's_sm'], ['s_sm', 's_wl'], ['s_wl', 's_kpp'],
    ['s_kpp', 's_c'], ['s_c', 's_el'], ['s_el', 's_rest'], ['s_rest', 's_e2'],
    ['n_w2', 'n_wl'], ['n_wl', 'n_c'], ['n_c', 'n_el'], ['n_el', 'n_e2'],
    ['s_wl', 'n_wl'], ['s_el', 'n_el'], ['s_kpp', 'n_c'],
    ['n_wl', 'w_mid'], ['w_mid', 'w_up'], ['w_up', 'w_top'],
    ['n_el', 'e_mid'], ['e_mid', 'e_up'], ['e_up', 'e_top'],
    ['w_top', 'top_c'], ['top_c', 'e_top']
  ];

  // Коридоры к 3 сервисным зданиям от продольных аллей (-14 / +14)
  for (const coreId of ['fuel_station', 'car_wash', 'workshop', 'parking_canopy']) {
    const cp = lay.core?.[coreId];
    if (!cp) continue;
    const doorX = coreId === 'parking_canopy' ? cp.x : cp.x + (cp.x > 0 ? -4.3 : 4.3);
    const doorZ = clamp(cp.z + (coreId === 'parking_canopy' ? 2.4 : 1.5), -19.2, zN);
    const nid = `core_${coreId}`;
    nodes.push({ id: nid, x: doorX, z: doorZ });
    if (coreId === 'parking_canopy') {
      edges.push([nid, 'n_c']);
    } else if (doorX < 0) {
      edges.push([nid, 'n_wl'], [nid, 'w_mid'], [nid, 'w_up']);
    } else {
      edges.push([nid, 'n_el'], [nid, 'e_mid'], [nid, 'e_up']);
    }
  }

  const hasNorth = ['slot_nc_1', 'slot_nc_2', 'slot_nc_3'].some((sid) => checkLotOwnedInState(sid, state, cityCfg));
  if (hasNorth) {
    nodes.push(
      { id: 'nc_wl', x: -14.0, z: -22.0 },
      { id: 'nc_c', x: 0, z: -22.0 },
      { id: 'nc_el', x: 14.0, z: -22.0 }
    );
    edges.push(['w_top', 'nc_wl'], ['e_top', 'nc_el'], ['nc_wl', 'nc_c'], ['nc_c', 'nc_el']);
    for (const sid of ['slot_nc_1', 'slot_nc_2', 'slot_nc_3']) {
      if (!checkLotOwnedInState(sid, state, cityCfg)) continue;
      const sc = getSlotConfig(sid, cityCfg);
      if (!sc) continue;
      nodes.push({ id: sid, x: sc.x, z: sc.z + 3.3 });
      edges.push([sid, sc.x < -5 ? 'nc_wl' : sc.x > 5 ? 'nc_el' : 'nc_c']);
    }
  }

  const hasWest = ['slot_wi_1', 'slot_wi_2', 'slot_wi_3'].some((sid) => checkLotOwnedInState(sid, state, cityCfg));
  if (hasWest) {
    nodes.push(
      { id: 'wi_s', x: -32.6, z: zS },
      { id: 'wi_n', x: -32.6, z: zN },
      { id: 'wi_mid', x: -32.6, z: -5.5 },
      { id: 'wi_top', x: -32.6, z: -16.5 }
    );
    edges.push(['s_w2', 'wi_s'], ['n_w2', 'wi_n'], ['wi_s', 'wi_n'], ['wi_n', 'wi_mid'], ['wi_mid', 'wi_top']);
    for (const sid of ['slot_wi_1', 'slot_wi_2', 'slot_wi_3']) {
      if (!checkLotOwnedInState(sid, state, cityCfg)) continue;
      const sc = getSlotConfig(sid, cityCfg);
      if (!sc) continue;
      nodes.push({ id: sid, x: sc.x + 3.3, z: sc.z });
      edges.push([sid, sc.z < -10 ? 'wi_top' : sc.z < 1 ? 'wi_mid' : 'wi_n']);
    }
  }

  const hasEast = ['slot_ei_1', 'slot_ei_2'].some((sid) => checkLotOwnedInState(sid, state, cityCfg));
  if (hasEast) {
    nodes.push(
      { id: 'ei_s', x: 32.6, z: zS },
      { id: 'ei_n', x: 32.6, z: zN },
      { id: 'ei_mid', x: 32.6, z: -4.0 },
      { id: 'ei_top', x: 32.6, z: -13.2 }
    );
    edges.push(['s_e2', 'ei_s'], ['n_e2', 'ei_n'], ['ei_s', 'ei_n'], ['ei_n', 'ei_mid'], ['ei_mid', 'ei_top']);
    for (const sid of ['slot_ei_1', 'slot_ei_2']) {
      if (!checkLotOwnedInState(sid, state, cityCfg)) continue;
      const sc = getSlotConfig(sid, cityCfg);
      if (!sc) continue;
      nodes.push({ id: sid, x: sc.x - 3.3, z: sc.z });
      edges.push([sid, sc.z < -6 ? 'ei_top' : 'ei_mid']);
    }
  }

  const adj = new Map();
  const nodeMap = new Map();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
    adj.set(n.id, []);
  }
  for (const [aId, bId] of edges) {
    const a = nodeMap.get(aId);
    const b = nodeMap.get(bId);
    if (!a || !b) continue;
    const w = Math.hypot(b.x - a.x, b.z - a.z);
    adj.get(aId).push({ to: bId, w });
    adj.get(bId).push({ to: aId, w });
  }

  const connectEndpoint = (epId, pt) => {
    nodeMap.set(epId, pt);
    adj.set(epId, []);
    const ranked = nodes
      .map((n) => ({ n, d: Math.hypot(n.x - pt.x, n.z - pt.z) }))
      .sort((u, v) => u.d - v.d);
    let added = 0;
    for (const item of ranked) {
      if (isSegmentClearForPerson(pt.x, pt.z, item.n.x, item.n.z, state, cityCfg, obstacles)) {
        adj.get(epId).push({ to: item.n.id, w: item.d });
        adj.get(item.n.id).push({ to: epId, w: item.d });
        added += 1;
        if (added >= 3) break;
      }
    }
    if (added === 0 && ranked.length > 0) {
      adj.get(epId).push({ to: ranked[0].n.id, w: ranked[0].d });
      adj.get(ranked[0].n.id).push({ to: epId, w: ranked[0].d });
    }
  };

  connectEndpoint('__start', start);
  connectEndpoint('__goal', goal);

  const dist = new Map([['__start', 0]]);
  const prev = new Map();
  const visited = new Set();

  while (true) {
    let cur = null;
    let bestD = Infinity;
    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < bestD) {
        bestD = d;
        cur = id;
      }
    }
    if (!cur || cur === '__goal') break;
    visited.add(cur);
    for (const e of adj.get(cur) || []) {
      if (visited.has(e.to)) continue;
      const nd = bestD + e.w;
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd);
        prev.set(e.to, cur);
      }
    }
  }

  const routeIds = [];
  let trace = '__goal';
  while (trace && trace !== '__start') {
    routeIds.push(trace);
    trace = prev.get(trace);
  }
  routeIds.reverse();
  if (routeIds.length === 0 || routeIds[routeIds.length - 1] !== '__goal') {
    return [{ x: goal.x, z: goal.z }];
  }

  const out = [];
  for (const id of routeIds) {
    const pt = nodeMap.get(id);
    if (!pt) continue;
    const last = out[out.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.z - last.z) >= 0.35) {
      out.push({ x: pt.x, z: pt.z });
    }
  }
  if (out.length === 0) out.push({ x: goal.x, z: goal.z });
  else out[out.length - 1] = { x: goal.x, z: goal.z };
  return out;
}

export function getStaffGarageSideDoors(roleId, state, cityCfg, targetX = null) {
  if (roleId === 'washer') {
    const washLvl = Math.max(1, state.zones?.car_wash?.level || 1);
    if (washLvl < 2) return null;
    const dWash = getCoreDelta('car_wash', cityCfg);
    const tunW = washLvl >= 3 ? 7.6 : 4.4;
    const tunX = (washLvl >= 3 ? 19.8 : 18.1) + dWash.dx;
    const minX = tunX - tunW * 0.5 - 0.1;
    const maxX = tunX + tunW * 0.5 + 0.1;
    const minZ = -2.2 + dWash.dz;
    const maxZ = 4.15 + dWash.dz;
    const mouthX = clamp(typeof targetX === 'number' ? targetX : 18.1 + dWash.dx, minX + 0.65, maxX - 0.65);
    return {
      out: clampInsideCompoundFence(mouthX, maxZ + 0.85, state, cityCfg, 0.72),
      inPt: { x: mouthX, z: maxZ - 0.75 },
      isInsideFn: (px, pz) => px > minX && px < maxX && pz > minZ && pz < maxZ
    };
  }
  if (roleId === 'mechanic') {
    const wsLvl = Math.max(1, state.zones?.workshop?.level || 1);
    if (wsLvl < 2) return null;
    const dWs = getCoreDelta('workshop', cityCfg);
    const doorOnRight = (cityCfg?.layout?.core?.workshop?.x ?? 18.5) < 0;
    const outX = (doorOnRight ? 23.95 : 13.05) + dWs.dx;
    const inX = (doorOnRight ? 22.05 : 14.95) + dWs.dx;
    const doorZ = -9.70 + dWs.dz;
    return {
      doorOnRight,
      out: clampInsideCompoundFence(outX, doorZ, state, cityCfg, 0.72),
      inPt: { x: inX, z: doorZ },
      corridorZ: -9.55 + dWs.dz,
      isInsideFn: (px, pz) => px > 14.12 + dWs.dx && px < 22.88 + dWs.dx && pz > -14.0 + dWs.dz && pz < -8.05 + dWs.dz
    };
  }
  if (roleId === 'tire_master') {
    const tcObj = state.zones?.tire_center;
    if (!tcObj || tcObj.level < 1 || !tcObj.slotId) return null;
    const sCfg = getSlotConfig(tcObj.slotId, cityCfg);
    if (!sCfg) return null;
    const shellW = tcObj.level >= 3 ? 9.0 : tcObj.level === 2 ? 7.4 : 5.4;
    const yaw = sCfg.yaw || 0;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => ({
      x: sCfg.x + lx * cosY + lz * sinY,
      z: sCfg.z - lx * sinY + lz * cosY
    });
    const toLocal = (wx, wz) => {
      const dx = wx - sCfg.x;
      const dz = wz - sCfg.z;
      return {
        lx: dx * cosY - dz * sinY,
        lz: dx * sinY + dz * cosY
      };
    };
    const rawOut = toWorld(-(shellW * 0.5 + 0.75), 1.25);
    return {
      shellW,
      toWorld,
      toLocal,
      out: clampInsideCompoundFence(rawOut.x, rawOut.z, state, cityCfg, 0.72),
      inPt: toWorld(-(shellW * 0.5 - 0.70), 1.25),
      corridorZLocal: 1.25,
      isInsideFn: (px, pz) => {
        const l = toLocal(px, pz);
        return l.lx > -shellW * 0.5 + 0.14 && l.lx < shellW * 0.5 - 0.14 && l.lz > -3.15 && l.lz < 2.02;
      }
    };
  }
  return null;
}

function getStaffHomeSpot(roleId, state, cityCfg) {
  const lay = cityCfg.layout;
  let spot = null;
  if (roleId === 'fueler') {
    const dFuel = getCoreDelta('fuel_station', cityCfg);
    spot = { x: -18.8 + dFuel.dx, z: -0.2 + dFuel.dz };
  } else if (roleId === 'washer') {
    const dWash = getCoreDelta('car_wash', cityCfg);
    const washLvl = Math.max(1, state.zones?.car_wash?.level || 1);
    if (washLvl >= 2) {
      spot = { x: (washLvl >= 3 ? 16.5 : 15.6) + dWash.dx, z: 5.0 + dWash.dz };
    } else {
      spot = { x: 15.6 + dWash.dx, z: 2.5 + dWash.dz };
    }
  } else if (roleId === 'mechanic') {
    const door = getStaffGarageSideDoors('mechanic', state, cityCfg);
    if (door) return door.out;
    const p = lay.core.workshop;
    spot = { x: p.x + (p.x > 0 ? -4.3 : 4.3), z: p.z + 1.5 };
  } else if (roleId === 'tire_master') {
    const door = getStaffGarageSideDoors('tire_master', state, cityCfg);
    if (door) return door.out;
    return null;
  } else {
    const zoneId = CONFIG.STAFF_ROLES[roleId]?.zoneId;
    const zObj = zoneId ? state.zones?.[zoneId] : null;
    if (!zObj || zObj.level < 1 || !zObj.slotId) return null;
    const sCfg = getSlotConfig(zObj.slotId, cityCfg);
    if (!sCfg) return null;
    const yaw = sCfg.yaw || 0;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    spot = { x: sCfg.x + fx * 3.3, z: sCfg.z + fz * 3.3 };
  }
  return clampInsideCompoundFence(spot.x, spot.z, state, cityCfg, 0.72);
}

function pushOutOfObstacles(x, z, obstacles, radius = 0.36) {
  let px = x;
  let pz = z;
  for (let i = 0; i < obstacles.length; i += 1) {
    const o = obstacles[i];
    const minX = o.minX - radius;
    const maxX = o.maxX + radius;
    const minZ = o.minZ - radius;
    const maxZ = o.maxZ + radius;
    if (px > minX && px < maxX && pz > minZ && pz < maxZ) {
      const dLeft = px - minX;
      const dRight = maxX - px;
      const dTop = pz - minZ;
      const dBot = maxZ - pz;
      const minD = Math.min(dLeft, dRight, dTop, dBot);
      if (minD === dLeft) px = minX;
      else if (minD === dRight) px = maxX;
      else if (minD === dTop) pz = minZ;
      else pz = maxZ;
    }
  }
  return { x: px, z: pz };
}

function checkYieldForApproachingVehicle(actor) {
  let threat = null;
  let bestD2 = Infinity;
  for (let i = 0; i < frameVehicles.length; i += 1) {
    const v = frameVehicles[i];
    if (v.isParked || (v.speed || 0) < 0.35) continue;
    const dx = actor.x - v.x;
    const dz = actor.z - v.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > 58) continue;
    const along = dx * v.fx + dz * v.fz;
    const rx = -v.fz;
    const rz = v.fx;
    const lat = dx * rx + dz * rz;
    if (along >= -0.9 && along <= 6.8 && Math.abs(lat) <= 2.35 && d2 < bestD2) {
      bestD2 = d2;
      threat = { v, lat, rx, rz };
    }
  }
  return threat;
}

function dampWalkNeutralPosture(actor, dtSec, resetLimbs = true) {
  const k = 1 - Math.exp(-10 * Math.max(0.016, dtSec));
  const damp = (obj, prop) => { obj[prop] += (0 - obj[prop]) * k; };
  if (actor.bodyRoot) damp(actor.bodyRoot.position, 'y');
  if (actor.torsoPivot) {
    damp(actor.torsoPivot.rotation, 'x');
    damp(actor.torsoPivot.rotation, 'y');
  }
  if (actor.headPivot) {
    damp(actor.headPivot.rotation, 'x');
    damp(actor.headPivot.rotation, 'y');
  }
  damp(actor.leftArmPivot.rotation, 'y');
  damp(actor.leftArmPivot.rotation, 'z');
  damp(actor.rightArmPivot.rotation, 'y');
  damp(actor.rightArmPivot.rotation, 'z');
  if (resetLimbs) {
    damp(actor.leftLegPivot.rotation, 'x');
    damp(actor.rightLegPivot.rotation, 'x');
    damp(actor.leftArmPivot.rotation, 'x');
    damp(actor.rightArmPivot.rotation, 'x');
  }
}

function stepPersonAlongPath(actor, actorKey, targetX, targetZ, dtSec, walkSpeed, faceYaw, state, cityCfg, obstacles, allPeople, opts = {}) {
  const { skipYield = false, arrivalRadius = 0.24 } = opts;
  const goal = clampInsideCompoundFence(targetX, targetZ, state, cityCfg, 0.72);
  const obsSig = `${obstacles.length}:${obstacles.map((o) => o.zoneId).join(',')}`;
  if (
    !actor.waypoints ||
    actor.waypoints.length === 0 ||
    actor._obsSig !== obsSig ||
    Math.hypot((actor.wpGoalX ?? -999) - goal.x, (actor.wpGoalZ ?? -999) - goal.z) > 0.45
  ) {
    actor.waypoints = buildPersonWalkPath(actor.x, actor.z, goal.x, goal.z, state, cityCfg, obstacles);
    actor.wpGoalX = goal.x;
    actor.wpGoalZ = goal.z;
    actor._obsSig = obsSig;
    actor._stuckSec = 0;
  }

  while (actor.waypoints.length > 1 && Math.hypot(actor.waypoints[0].x - actor.x, actor.waypoints[0].z - actor.z) < 0.32) {
    actor.waypoints.shift();
  }

  const finalWp = actor.waypoints[actor.waypoints.length - 1] || goal;
  const distToFinal = Math.hypot(finalWp.x - actor.x, finalWp.z - actor.z);
  const wp = actor.waypoints[0] || goal;
  const dx = wp.x - actor.x;
  const dz = wp.z - actor.z;
  const dist = Math.hypot(dx, dz);

  // 1. Пропуск приближающегося транспорта + шаг в сторону с полосы
  const vehicleThreat = !skipYield && distToFinal > arrivalRadius ? checkYieldForApproachingVehicle(actor) : null;
  if (vehicleThreat) {
    actor.wasArrived = false;
    dampWalkNeutralPosture(actor, dtSec, true);
    const vAngle = Math.atan2(vehicleThreat.v.x - actor.x, vehicleThreat.v.z - actor.z);
    actor.yaw = lerpAngle(actor.yaw, vAngle, 1 - Math.exp(-8 * dtSec));
    if (Math.abs(vehicleThreat.lat) < 1.45) {
      const sideSign = vehicleThreat.lat >= 0 ? 1 : -1;
      const sideStep = 0.95 * dtSec * sideSign;
      const moved = clampInsideCompoundFence(
        actor.x + vehicleThreat.rx * sideStep,
        actor.z + vehicleThreat.rz * sideStep,
        state,
        cityCfg,
        0.72
      );
      const safe = pushOutOfObstacles(moved.x, moved.z, obstacles, 0.35);
      actor.x = safe.x;
      actor.z = safe.z;
    }
    return false;
  }

  const arrivedThreshold = actor.wasArrived ? arrivalRadius + 0.14 : arrivalRadius;
  if (distToFinal <= arrivedThreshold) {
    actor.wasArrived = true;
    actor.waypoints = [];
    if (typeof faceYaw === 'number') {
      actor.yaw = lerpAngle(actor.yaw, faceYaw, 1 - Math.exp(-8 * dtSec));
    }
    return true;
  }
  actor.wasArrived = false;

  // 2. Движение по маршруту + мягкое отталкивание от встречных людей
  let dirX = dist > 1e-4 ? dx / dist : 0;
  let dirZ = dist > 1e-4 ? dz / dist : 0;
  let sepX = 0;
  let sepZ = 0;
  for (let i = 0; i < allPeople.length; i += 1) {
    const p = allPeople[i];
    if (p.key === actorKey) continue;
    const ox = actor.x - p.x;
    const oz = actor.z - p.z;
    const d = Math.hypot(ox, oz);
    if (d < 1.05 && d > 1e-4) {
      const w = (1.05 - d) / 1.05;
      sepX += (ox / d) * w * 1.4 - (oz / d) * w * 0.45;
      sepZ += (oz / d) * w * 1.4 + (ox / d) * w * 0.45;
    } else if (d <= 1e-4) {
      sepX += 0.5;
    }
  }

  const prevX = actor.x;
  const prevZ = actor.z;
  const moveX = dirX + sepX * 0.85;
  const moveZ = dirZ + sepZ * 0.85;
  const moveLen = Math.hypot(moveX, moveZ) || 1;
  const step = Math.min(dist, walkSpeed * dtSec);
  const rawNextX = actor.x + (moveX / moveLen) * step;
  const rawNextZ = actor.z + (moveZ / moveLen) * step;
  const unblocked = pushOutOfObstacles(rawNextX, rawNextZ, obstacles, 0.35);
  const clamped = clampInsideCompoundFence(unblocked.x, unblocked.z, state, cityCfg, 0.72);
  actor.x = clamped.x;
  actor.z = clamped.z;
  actor.yaw = lerpAngle(actor.yaw, Math.atan2(dx, dz), 1 - Math.exp(-10 * dtSec));

  const actualMoved = Math.hypot(actor.x - prevX, actor.z - prevZ);
  if (actualMoved < 0.002) {
    actor._stuckSec = (actor._stuckSec || 0) + dtSec;
    if (actor._stuckSec > 0.35 && distToFinal > arrivalRadius) {
      actor.waypoints = [];
      actor._stuckSec = 0;
    }
    dampWalkNeutralPosture(actor, dtSec, true);
  } else {
    actor._stuckSec = 0;
    dampWalkNeutralPosture(actor, dtSec, false);
    const swing = Math.sin(peopleAnimClock * 7.2 + actor.phase) * 0.52;
    actor.leftLegPivot.rotation.x = swing;
    actor.rightLegPivot.rotation.x = -swing;
    actor.leftArmPivot.rotation.x = -swing * 0.65;
    actor.rightArmPivot.rotation.x = swing * 0.48;
  }
  return false;
}

function reserveBreakSlot(actorKey, breakKind, state, cityCfg) {
  const slots =
    breakKind === 'smoke'
      ? getSmokingAreaSlots()
      : breakKind === 'lunch'
        ? getRestAreaSlots(state, cityCfg)
        : breakKind === 'handover'
          ? getShiftChangeSlots(cityCfg)
          : getWcQueueSlots();

  const existing = breakSlotAssignments.get(actorKey);
  if (existing && existing.kind === breakKind && existing.idx < slots.length) {
    let takenByOther = false;
    for (const [k, rec] of breakSlotAssignments.entries()) {
      if (k !== actorKey && rec.kind === breakKind && rec.idx === existing.idx) {
        takenByOther = true;
        break;
      }
    }
    if (!takenByOther) {
      const s = slots[existing.idx];
      existing.x = s.x;
      existing.z = s.z;
      existing.yaw = s.yaw;
      return existing;
    }
  }

  const used = new Set();
  for (const [k, rec] of breakSlotAssignments.entries()) {
    if (k !== actorKey && rec.kind === breakKind) used.add(rec.idx);
  }
  let pickIdx = 0;
  for (let i = 0; i < slots.length; i += 1) {
    if (!used.has(i)) {
      pickIdx = i;
      break;
    }
  }
  const chosen = slots[pickIdx];
  const assigned = { kind: breakKind, idx: pickIdx, x: chosen.x, z: chosen.z, yaw: chosen.yaw };
  breakSlotAssignments.set(actorKey, assigned);
  return assigned;
}

function animatePersonActivity(actor, propName = 'idle', dtSec = 0.016) {
  const t = peopleAnimClock + (actor.phase || 0);
  const k = 1 - Math.exp(-9.5 * Math.max(0.016, dtSec));
  const pose = {
    bodyY: 0,
    torsoX: 0,
    torsoY: 0,
    headX: 0,
    headY: 0,
    lLegX: 0,
    rLegX: 0,
    lArmX: 0,
    lArmY: 0,
    lArmZ: 0,
    rArmX: 0,
    rArmY: 0,
    rArmZ: 0
  };

  if (propName === 'nozzle') {
    // Заправщик: спокойно держит пистолет у лючка, вторая рука придерживает шланг, взгляд то на колонку, то на бак
    const meterLook = Math.sin(t * 0.75);
    pose.torsoX = 0.08;
    pose.headY = meterLook * 0.28;
    pose.headX = 0.08 - Math.max(0, meterLook) * 0.14;
    pose.rArmX = -1.04 + Math.sin(t * 1.4) * 0.035;
    pose.rArmY = 0.06;
    pose.lArmX = -0.52;
    pose.lArmY = 0.24;
    pose.lArmZ = 0.10;
    if (actor.props.fuelFlowDot) {
      actor.props.fuelFlowDot.scale.setScalar(0.06 * (0.82 + Math.sin(t * 5.0) * 0.25));
    }
  } else if (propName === 'karcher') {
    // Мойщик: ведёт пистолет Керхера двумя руками по борту с плавной пульсацией струи
    const sweep = Math.sin(t * 1.75);
    const vert = Math.sin(t * 2.35) * 0.14;
    pose.bodyY = -0.04;
    pose.torsoX = 0.12;
    pose.torsoY = sweep * 0.22;
    pose.headY = sweep * 0.18;
    pose.rArmX = -1.06 + vert;
    pose.rArmY = sweep * 0.34;
    pose.rArmZ = -0.06;
    pose.lArmX = -0.94 + vert * 0.85;
    pose.lArmY = 0.28 + sweep * 0.26;
    pose.lArmZ = 0.16;
    pose.lLegX = Math.sin(t * 2.2) * 0.14;
    pose.rLegX = -pose.lLegX;
    if (actor.props.karcherSpray) {
      actor.props.karcherSpray.scale.set(
        0.95 + Math.sin(t * 6.0) * 0.12,
        0.95 + Math.cos(t * 6.0) * 0.12,
        0.82 + Math.abs(Math.sin(t * 7.5)) * 0.35
      );
    }
  } else if (propName === 'wrench') {
    // Механик: наклонился под капот, левая рука на крыле, правая ритмично тянет трещотку ключа
    const cyc = (t * 0.72) % 1;
    let pull = 0;
    if (cyc < 0.45) pull = cyc / 0.45;
    else if (cyc < 0.62) pull = 1;
    else pull = 1 - (cyc - 0.62) / 0.38;
    const smoothPull = pull * pull * (3 - 2 * pull);
    pose.bodyY = -0.07;
    pose.torsoX = 0.42;
    pose.headX = 0.22;
    pose.headY = Math.sin(t * 0.9) * 0.12;
    pose.lArmX = -0.82;
    pose.lArmY = 0.18;
    pose.lArmZ = 0.10;
    pose.rArmX = -0.78 - smoothPull * 0.48;
    pose.rArmZ = (smoothPull - 0.5) * 0.28;
    if (actor.props.wrenchSpark) {
      const flash = cyc > 0.38 && cyc < 0.48;
      actor.props.wrenchSpark.visible = flash;
      if (flash) actor.props.wrenchSpark.scale.setScalar(0.14);
    }
  } else if (propName === 'impactGun') {
    // Шиномонтажник (фаза 1): присел у колеса с пневмогайковёртом и двумя короткими импульсами на цикл
    const cyc = (t * 0.85) % 1;
    const burstOn = (cyc > 0.15 && cyc < 0.34) || (cyc > 0.52 && cyc < 0.72);
    const vib = burstOn ? Math.sin(t * 28.0) * 0.035 : 0;
    pose.bodyY = -0.22;
    pose.lLegX = -0.58;
    pose.rLegX = 0.38;
    pose.torsoX = 0.34;
    pose.headX = 0.18;
    pose.rArmX = -1.18 + vib;
    pose.rArmY = -0.08;
    pose.lArmX = -0.96;
    pose.lArmY = 0.24;
    pose.lArmZ = 0.12;
  } else if (propName === 'tire') {
    // Шиномонтажник (фаза 2): держит запасное колесо двумя руками и навешивает на ступицу
    const lift = Math.sin(t * 2.2);
    pose.bodyY = -0.10 + lift * 0.04;
    pose.lLegX = -0.28;
    pose.rLegX = -0.28;
    pose.torsoX = 0.20;
    pose.headX = 0.14;
    pose.lArmX = -1.08 + lift * 0.05;
    pose.lArmY = 0.22;
    pose.lArmZ = 0.18;
    pose.rArmX = -1.08 + lift * 0.05;
    pose.rArmY = -0.22;
    pose.rArmZ = -0.18;
    if (actor.props.tire) {
      actor.props.tire.position.z = 0.35 + Math.sin(t * 2.6) * 0.04;
    }
  } else if (propName === 'clipboard') {
    // Диспетчер / Юрист: держит планшет левой рукой и делает пометки правой, осматривая парк
    pose.torsoX = 0.06;
    pose.headX = 0.12;
    pose.headY = Math.sin(t * 0.75) * 0.30;
    pose.lArmX = -0.82;
    pose.lArmY = 0.28;
    pose.lArmZ = 0.08;
    pose.rArmX = -0.76 + Math.sin(t * 2.6) * 0.07;
    pose.rArmY = -0.32 + Math.cos(t * 2.1) * 0.06;
    pose.rArmZ = -0.06;
  } else if (propName === 'cigarette') {
    const raw = clamp((Math.sin(t * 1.1) + 0.25) / 0.85, 0, 1);
    const raise = raw * raw * (3 - 2 * raw);
    pose.rArmX = -0.35 - raise * 0.80;
    pose.rArmY = 0.12 * raise;
    if (actor.props.smokePuffs) {
      for (let i = 0; i < actor.props.smokePuffs.length; i += 1) {
        const pf = actor.props.smokePuffs[i];
        const age = (peopleAnimClock * 0.65 + i * 0.33 + (actor.phase || 0)) % 1;
        pf.position.y = -0.15 + age * 0.85;
        pf.position.x = Math.sin(age * 6 + i) * 0.06;
        pf.scale.setScalar(0.06 + age * 0.09);
      }
    }
  } else if (propName === 'coffee') {
    const raw = clamp((Math.sin(t * 1.0) + 0.2) / 0.85, 0, 1);
    const sip = raw * raw * (3 - 2 * raw);
    pose.rArmX = -0.52 - sip * 0.56;
    pose.headX = -0.06 * sip;
  } else {
    // Спокойное ожидание на посту
    pose.bodyY = Math.sin(t * 1.6) * 0.014;
    pose.headY = Math.sin(t * 0.55) * 0.26;
  }

  if (actor.bodyRoot) actor.bodyRoot.position.y += (pose.bodyY - actor.bodyRoot.position.y) * k;
  if (actor.torsoPivot) {
    actor.torsoPivot.rotation.x += (pose.torsoX - actor.torsoPivot.rotation.x) * k;
    actor.torsoPivot.rotation.y += (pose.torsoY - actor.torsoPivot.rotation.y) * k;
  }
  if (actor.headPivot) {
    actor.headPivot.rotation.x += (pose.headX - actor.headPivot.rotation.x) * k;
    actor.headPivot.rotation.y += (pose.headY - actor.headPivot.rotation.y) * k;
  }
  actor.leftLegPivot.rotation.x += (pose.lLegX - actor.leftLegPivot.rotation.x) * k;
  actor.rightLegPivot.rotation.x += (pose.rLegX - actor.rightLegPivot.rotation.x) * k;
  actor.leftArmPivot.rotation.x += (pose.lArmX - actor.leftArmPivot.rotation.x) * k;
  actor.leftArmPivot.rotation.y += (pose.lArmY - actor.leftArmPivot.rotation.y) * k;
  actor.leftArmPivot.rotation.z += (pose.lArmZ - actor.leftArmPivot.rotation.z) * k;
  actor.rightArmPivot.rotation.x += (pose.rArmX - actor.rightArmPivot.rotation.x) * k;
  actor.rightArmPivot.rotation.y += (pose.rArmY - actor.rightArmPivot.rotation.y) * k;
  actor.rightArmPivot.rotation.z += (pose.rArmZ - actor.rightArmPivot.rotation.z) * k;
}

function resolveGarageTransitGoal(actor, roleId, goalX, goalZ, sideDoor, fullObstacles, bayObstacles) {
  if (!sideDoor) return { gx: goalX, gz: goalZ, obs: bayObstacles, enteringOrExiting: false };
  const isActIn = sideDoor.isInsideFn(actor.x, actor.z);
  const isGoalIn = sideDoor.isInsideFn(goalX, goalZ);

  if (!isActIn && isGoalIn) {
    const vx = sideDoor.inPt.x - sideDoor.out.x;
    const vz = sideDoor.inPt.z - sideDoor.out.z;
    const len = Math.max(0.1, Math.hypot(vx, vz));
    const ux = vx / len;
    const uz = vz / len;
    const dx = actor.x - sideDoor.out.x;
    const dz = actor.z - sideDoor.out.z;
    const along = dx * ux + dz * uz;
    const lat = Math.abs(dx * -uz + dz * ux);
    if (along >= -0.85 && along <= len + 0.45 && lat <= 0.55) {
      return { gx: sideDoor.inPt.x, gz: sideDoor.inPt.z, obs: bayObstacles, enteringOrExiting: true };
    }
    return { gx: sideDoor.out.x, gz: sideDoor.out.z, obs: fullObstacles, enteringOrExiting: true };
  }

  if (isActIn && !isGoalIn) {
    if (roleId === 'tire_master' && sideDoor.toLocal) {
      const lCur = sideDoor.toLocal(actor.x, actor.z);
      if (lCur.lz < 0.85) {
        const wpExit = sideDoor.toWorld(lCur.lx, sideDoor.corridorZLocal);
        return { gx: wpExit.x, gz: wpExit.z, obs: bayObstacles, enteringOrExiting: true };
      }
    }
    if (Math.hypot(actor.x - sideDoor.inPt.x, actor.z - sideDoor.inPt.z) > 0.78) {
      return { gx: sideDoor.inPt.x, gz: sideDoor.inPt.z, obs: bayObstacles, enteringOrExiting: true };
    }
    return { gx: sideDoor.out.x, gz: sideDoor.out.z, obs: bayObstacles, enteringOrExiting: true };
  }

  if (isActIn && isGoalIn) {
    if (roleId === 'tire_master' && sideDoor.toLocal) {
      const lCur = sideDoor.toLocal(actor.x, actor.z);
      const lTgt = sideDoor.toLocal(goalX, goalZ);
      if (Math.abs(lCur.lx - lTgt.lx) > 1.35) {
        if (lCur.lz < 0.85) {
          const wpFront = sideDoor.toWorld(lCur.lx, sideDoor.corridorZLocal);
          return { gx: wpFront.x, gz: wpFront.z, obs: bayObstacles, enteringOrExiting: true };
        }
        const wpCorr = sideDoor.toWorld(lTgt.lx, sideDoor.corridorZLocal);
        return { gx: wpCorr.x, gz: wpCorr.z, obs: bayObstacles, enteringOrExiting: true };
      }
    } else if (roleId === 'mechanic' && sideDoor.corridorZ) {
      if (Math.abs(actor.x - goalX) > 2.2 && Math.abs(actor.z - sideDoor.corridorZ) > 0.65) {
        return { gx: goalX, gz: sideDoor.corridorZ, obs: bayObstacles, enteringOrExiting: true };
      }
    }
  }

  return { gx: goalX, gz: goalZ, obs: bayObstacles, enteringOrExiting: false };
}

function updateLivingPeopleActors(state, simDt) {
  if (!scene) return;
  const cityCfg = getCurrentCityConfig();
  const lay = cityCfg.layout;
  const roleKeys = Object.keys(CONFIG.STAFF_ROLES);
  const obstacles = getCourtyardObstacles(state, cityCfg);
  const dt = Math.max(0.016, simDt);

  // Собираем текущие координаты всех людей во дворе для взаимного расхождения
  const allPeople = [];
  for (const [roleId, a] of staffActors.entries()) {
    allPeople.push({ key: `staff:${roleId}`, x: a.x, z: a.z });
  }
  for (const [drvId, a] of driverBreakActors.entries()) {
    allPeople.push({ key: `drv:${drvId}`, x: a.x, z: a.z });
  }

  const updatePersonEntry = (key, x, z) => {
    for (let i = 0; i < allPeople.length; i += 1) {
      if (allPeople[i].key === key) {
        allPeople[i].x = x;
        allPeople[i].z = z;
        return;
      }
    }
    allPeople.push({ key, x, z });
  };

  // 1. Персонал базы (заправщик, мойщик, механик, шиномонтажник, диспетчер, юрист)
  for (let rIdx = 0; rIdx < roleKeys.length; rIdx += 1) {
    const roleId = roleKeys[rIdx];
    const rCfg = CONFIG.STAFF_ROLES[roleId];
    const sh = getActiveShiftStatus(roleId);
    const home = getStaffHomeSpot(roleId, state, cityCfg);
    const actorKey = `staff:${roleId}`;
    let actor = staffActors.get(roleId);

    if (!sh.isHired || !home) {
      breakSlotAssignments.delete(actorKey);
      if (actor) {
        scene.remove(actor.group);
        disposeObject3D(actor.group);
        staffActors.delete(roleId);
        sceneDirty = true;
      }
      continue;
    }

    if (!actor) {
      const mesh = createArticulatedPersonMesh(
        STAFF_SHIRT_COLORS[roleId] || '#38bdf8',
        '#1e293b',
        roleId === 'mechanic' || roleId === 'tire_master' ? '#facc15' : '#0f172a'
      );
      mesh.group.position.set(home.x, 0.08, home.z);
      scene.add(mesh.group);
      actor = {
        ...mesh,
        x: home.x,
        z: home.z,
        yaw: 0,
        phase: rIdx * 1.15,
        patrolLeg: 0,
        waypoints: []
      };
      staffActors.set(roleId, actor);
      updatePersonEntry(actorKey, actor.x, actor.z);
      sceneDirty = true;
    }

    let targetX = home.x;
    let targetZ = home.z;
    let faceYaw = null;
    let activeProp = '';

    const sideDoorAll = getStaffGarageSideDoors(roleId, state, cityCfg);
    if (sh.isOnBreak && sh.breakKind !== 'handover') {
      actor.servicingCarId = null;
      const bKind = sh.breakKind === 'smoke' || sh.breakKind === 'lunch' ? sh.breakKind : 'restroom';
      const slot = reserveBreakSlot(actorKey, bKind, state, cityCfg);
      targetX = slot.x;
      targetZ = slot.z;
      faceYaw = slot.yaw;

      const tr = resolveGarageTransitGoal(
        actor, roleId, targetX, targetZ, sideDoorAll,
        obstacles, getObstaclesForStaff(obstacles, rCfg.zoneId)
      );
      const arrivedBreak = stepPersonAlongPath(actor, actorKey, tr.gx, tr.gz, dt, 2.75, faceYaw, state, cityCfg, tr.obs, allPeople);
      const arrived = arrivedBreak && !tr.enteringOrExiting;
      if (arrived) {
        if (!sh.breakArrived) {
          markStaffArrivedAtBreak(roleId, sh.shiftKey);
        }
        activeProp = bKind === 'smoke' ? 'cigarette' : bKind === 'lunch' ? 'coffee' : 'idle';
      }
      setPersonActiveProp(actor, activeProp === 'idle' ? '' : activeProp);
      if (arrived) animatePersonActivity(actor, activeProp, dt);
    } else {
      breakSlotAssignments.delete(actorKey);
      if (roleId === 'fueler' || roleId === 'washer' || roleId === 'mechanic' || roleId === 'tire_master') {
        const svcCar = state.cars.find(
          (c) =>
            (c.status === 'in_service' || c.status === 'in_repair') &&
            c.serviceTask?.zoneId === rCfg.zoneId &&
            c.serviceTask?.arrivedAtBay &&
            !c.serviceTask?.pausedWorkerAway &&
            !c.serviceTask?.pausedNoStock
        );
        const ca = svcCar ? taxiActors.get(svcCar.id) : null;
        if (ca && ca.group?.visible && isInsideCompoundFence(ca.x, ca.z, state, cityCfg, 0.3)) {
          const frontX = -Math.sin(ca.yaw);
          const frontZ = -Math.cos(ca.yaw);
          const rightX = Math.cos(ca.yaw);
          const rightZ = -Math.sin(ca.yaw);
          const bayObstacles = getObstaclesForStaff(obstacles, rCfg.zoneId);
          let lookX = ca.x;
          let lookZ = ca.z;

          if (roleId === 'washer') {
            const anchorX = ca.x - rightX * 1.22;
            const anchorZ = ca.z - rightZ * 1.22;
            const washDoor = getStaffGarageSideDoors('washer', state, cityCfg, anchorX);
            activeProp = 'karcher';

            if (actor.servicingCarId === svcCar.id || Math.hypot(actor.x - anchorX, actor.z - anchorZ) < 0.38) {
              actor.servicingCarId = svcCar.id;
              actor.waypoints = [];
              const slide = Math.sin(peopleAnimClock * 0.65 + actor.phase) * 0.95;
              const dest = clampInsideCompoundFence(anchorX + frontX * slide, anchorZ + frontZ * slide, state, cityCfg, 0.72);
              const slideK = Math.min(1, 5.5 * dt);
              actor.x += (dest.x - actor.x) * slideK;
              actor.z += (dest.z - actor.z) * slideK;
              const aimX = ca.x + frontX * slide;
              const aimZ = ca.z + frontZ * slide;
              actor.yaw = lerpAngle(actor.yaw, Math.atan2(aimX - actor.x, aimZ - actor.z), 1 - Math.exp(-9 * dt));
              setPersonActiveProp(actor, 'karcher');
              animatePersonActivity(actor, 'karcher', dt);
            } else {
              const tr = resolveGarageTransitGoal(actor, roleId, anchorX, anchorZ, washDoor, obstacles, bayObstacles);
              const arrived = stepPersonAlongPath(
                actor, actorKey, tr.gx, tr.gz, dt, 2.9,
                Math.atan2(ca.x - actor.x, ca.z - actor.z),
                state, cityCfg, tr.obs, allPeople,
                { skipYield: true, arrivalRadius: 0.32 }
              );
              const reachedBay = arrived && !tr.enteringOrExiting;
              setPersonActiveProp(actor, reachedBay ? 'karcher' : '');
              if (reachedBay) {
                actor.servicingCarId = svcCar.id;
                animatePersonActivity(actor, 'karcher', dt);
              }
            }
          } else {
            actor.servicingCarId = svcCar.id;
            const sideDoor = getStaffGarageSideDoors(roleId, state, cityCfg);
            if (roleId === 'fueler') {
              targetX = ca.x + rightX * 1.04 - frontX * 0.65;
              targetZ = ca.z + rightZ * 1.04 - frontZ * 0.65;
              lookX = ca.x - frontX * 0.65;
              lookZ = ca.z - frontZ * 0.65;
              activeProp = 'nozzle';
            } else if (roleId === 'mechanic') {
              const sideSign = sideDoor?.doorOnRight ? 1 : -1;
              targetX = ca.x + rightX * sideSign * 1.08 + frontX * 1.05;
              targetZ = ca.z + rightZ * sideSign * 1.08 + frontZ * 1.05;
              lookX = ca.x + frontX * 1.12;
              lookZ = ca.z + frontZ * 1.12;
              activeProp = 'wrench';
            } else {
              targetX = ca.x - rightX * 1.02 - frontX * 0.45;
              targetZ = ca.z - rightZ * 1.02 - frontZ * 0.45;
              lookX = ca.x - rightX * 0.65 - frontX * 0.45;
              lookZ = ca.z - rightZ * 0.65 - frontZ * 0.45;
              const phaseCycle = (peopleAnimClock * 0.22 + actor.phase) % 1;
              activeProp = phaseCycle < 0.58 ? 'impactGun' : 'tire';
            }
            const tr = resolveGarageTransitGoal(actor, roleId, targetX, targetZ, sideDoor, obstacles, bayObstacles);
            faceYaw = Math.atan2(lookX - actor.x, lookZ - actor.z);
            const arrived = stepPersonAlongPath(
              actor, actorKey, tr.gx, tr.gz, dt, 2.9, faceYaw,
              state, cityCfg, tr.obs, allPeople,
              { skipYield: true, arrivalRadius: 0.28 }
            );
            const atFinalSpot = arrived && !tr.enteringOrExiting;
            setPersonActiveProp(actor, atFinalSpot ? activeProp : roleId === 'tire_master' ? 'tire' : '');
            if (atFinalSpot) animatePersonActivity(actor, activeProp, dt);
          }
        } else {
          actor.servicingCarId = null;
          const sideDoor = getStaffGarageSideDoors(roleId, state, cityCfg);
          const tr = resolveGarageTransitGoal(
            actor, roleId, home.x, home.z, sideDoor,
            obstacles, getObstaclesForStaff(obstacles, rCfg.zoneId)
          );
          const arrived = stepPersonAlongPath(actor, actorKey, tr.gx, tr.gz, dt, 2.6, 0, state, cityCfg, tr.obs, allPeople);
          setPersonActiveProp(actor, '');
          if (arrived && !tr.enteringOrExiting) animatePersonActivity(actor, 'idle', dt);
        }
      } else {
        actor.servicingCarId = null;
        // Диспетчер и Юрист с планшетом ходят по дорожкам между своим зданием и внутренней стороной КПП
        const patrolEnd = clampInsideCompoundFence(
          lay.kpp.x + (roleId === 'lawyer' ? 2.1 : -2.1),
          Math.min(11.3, (lay.laneZ || 7.2) + 2.8),
          state,
          cityCfg,
          0.72
        );
        const pt = actor.patrolLeg === 0 ? home : patrolEnd;
        const arrived = stepPersonAlongPath(actor, actorKey, pt.x, pt.z, dt, 2.15, 0, state, cityCfg, obstacles, allPeople);
        if (arrived) {
          actor.patrolPause = (actor.patrolPause || 0) + dt;
          if (actor.patrolPause >= 2.2) {
            actor.patrolPause = 0;
            actor.patrolLeg = actor.patrolLeg === 0 ? 1 : 0;
          }
        }
        setPersonActiveProp(actor, 'clipboard');
        if (arrived) animatePersonActivity(actor, 'clipboard', dt);
      }
    }

    updatePersonEntry(actorKey, actor.x, actor.z);
    actor.group.position.set(actor.x, 0.08, actor.z);
    actor.group.rotation.y = actor.yaw;
  }

  // 2. Водители таксопарка на перерывах (выходят из припаркованного авто и идут в Курилку/Отдых/WC строго по дорожкам)
  const driversById = new Map();
  for (let dIdx = 0; dIdx < (state.drivers || []).length; dIdx += 1) {
    const d = state.drivers[dIdx];
    driversById.set(d.id, { drv: d, idx: dIdx });
    if (!isDriverOnActiveBreak(d) || d.status === 'resting') continue;

    const actorKey = `drv:${d.id}`;
    let actor = driverBreakActors.get(d.id);
    const carActor = d.assignedCarId ? taxiActors.get(d.assignedCarId) : null;
    if (!actor) {
      const bayCenter = lay.core.parking_canopy;
      const rawSpawnX = carActor && carActor.group?.visible && isInsideCompoundFence(carActor.x, carActor.z, state, cityCfg, 0.3)
        ? carActor.x - 1.05
        : bayCenter.x;
      const rawSpawnZ = carActor && carActor.group?.visible && isInsideCompoundFence(carActor.x, carActor.z, state, cityCfg, 0.3)
        ? carActor.z
        : bayCenter.z + 1.8;
      const clampedSpawn = clampInsideCompoundFence(rawSpawnX, rawSpawnZ, state, cityCfg, 0.72);
      const mesh = createArticulatedPersonMesh('#f8fafc', '#1e293b', '#ffb800');
      mesh.group.position.set(clampedSpawn.x, 0.08, clampedSpawn.z);
      scene.add(mesh.group);
      actor = {
        ...mesh,
        x: clampedSpawn.x,
        z: clampedSpawn.z,
        yaw: 0,
        phase: dIdx * 1.4,
        returning: false,
        breakKind: d.breakKind,
        waypoints: []
      };
      driverBreakActors.set(d.id, actor);
      updatePersonEntry(actorKey, actor.x, actor.z);
      sceneDirty = true;
    }

    actor.returning = false;
    actor.breakKind = d.breakKind;
    const bKind = d.breakKind === 'smoke' || d.breakKind === 'lunch' ? d.breakKind : 'restroom';
    const slot = reserveBreakSlot(actorKey, bKind, state, cityCfg);

    const arrived = stepPersonAlongPath(actor, actorKey, slot.x, slot.z, dt, 2.65, slot.yaw, state, cityCfg, obstacles, allPeople);
    if (arrived) {
      if (!d.breakArrived) {
        markDriverArrivedAtBreak(d.id);
      }
      const prop = bKind === 'smoke' ? 'cigarette' : bKind === 'lunch' ? 'coffee' : 'idle';
      setPersonActiveProp(actor, prop === 'idle' ? '' : prop);
      animatePersonActivity(actor, prop, dt);
    } else {
      setPersonActiveProp(actor, '');
    }

    updatePersonEntry(actorKey, actor.x, actor.z);
    actor.group.position.set(actor.x, 0.08, actor.z);
    actor.group.rotation.y = actor.yaw;
  }

  // Возврат водителей обратно к двери своей машины после завершения перерыва
  for (const [drvId, actor] of driverBreakActors.entries()) {
    const rec = driversById.get(drvId);
    const d = rec?.drv;
    const actorKey = `drv:${drvId}`;
    if (!d) {
      breakSlotAssignments.delete(actorKey);
      scene.remove(actor.group);
      disposeObject3D(actor.group);
      driverBreakActors.delete(drvId);
      sceneDirty = true;
      continue;
    }
    if (isDriverOnActiveBreak(d) && d.status !== 'resting') continue;

    breakSlotAssignments.delete(actorKey);
    const assignedCar = d.assignedCarId ? state.cars.find((c) => c.id === d.assignedCarId) : null;
    if (assignedCar && assignedCar.status !== 'idle') {
      scene.remove(actor.group);
      disposeObject3D(actor.group);
      driverBreakActors.delete(drvId);
      sceneDirty = true;
      continue;
    }

    const carActor = d.assignedCarId ? taxiActors.get(d.assignedCarId) : null;
    const carInside = Boolean(carActor && carActor.group?.visible && isInsideCompoundFence(carActor.x, carActor.z, state, cityCfg, 0.3));
    const retTarget = clampInsideCompoundFence(
      carInside ? carActor.x - 1.0 : lay.kpp.x,
      carInside ? carActor.z : 11.4,
      state,
      cityCfg,
      0.72
    );
    setPersonActiveProp(actor, '');
    const backHome = stepPersonAlongPath(actor, actorKey, retTarget.x, retTarget.z, dt, 2.85, Math.PI / 2, state, cityCfg, obstacles, allPeople);
    updatePersonEntry(actorKey, actor.x, actor.z);
    actor.group.position.set(actor.x, 0.08, actor.z);
    actor.group.rotation.y = actor.yaw;
    if (backHome) {
      scene.remove(actor.group);
      disposeObject3D(actor.group);
      driverBreakActors.delete(drvId);
      sceneDirty = true;
    }
  }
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

function addAnimatedWaterPlane(parent, w, d, colorHex, x, y, z, { foamEdge = false } = {}) {
  const baseTexSrc = getWaterRippleTexture(0);
  const tex = baseTexSrc ? baseTexSrc.clone() : null;
  if (tex) {
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(2, Math.round(w / 18)), Math.max(1, Math.round(d / 10)));
    animatedWaterTextures.push({ tex, vx: 0.045, vy: 0.01 });
  }
  const mat = new THREE.MeshLambertMaterial({ color: colorHex, map: tex || null });
  const plane = new THREE.Mesh(SHARED_GEOS.UNIT_PLANE, mat);
  plane.rotation.x = -Math.PI * 0.5;
  plane.scale.set(w, d, 1);
  plane.position.set(x, y, z);
  plane.receiveShadow = true;
  parent.add(plane);
  if (foamEdge) {
    const fTexSrc = getWaterRippleTexture(1);
    const fTex = fTexSrc ? fTexSrc.clone() : null;
    if (fTex) {
      fTex.needsUpdate = true;
      fTex.repeat.set(Math.max(4, Math.round(w / 14)), 1);
      animatedWaterTextures.push({ tex: fTex, vx: -0.06, vy: 0.0 });
    }
    const fMat = new THREE.MeshBasicMaterial({ map: fTex || null, color: 0xe0f2fe, transparent: true, opacity: 0.52, depthWrite: false });
    const foam = new THREE.Mesh(SHARED_GEOS.UNIT_PLANE, fMat);
    foam.rotation.x = -Math.PI * 0.5;
    foam.scale.set(w, Math.min(4.2, d * 0.25), 1);
    foam.position.set(x, y + 0.015, z - d * 0.5 + Math.min(2.1, d * 0.125));
    parent.add(foam);
  }
  return plane;
}

function addConstructionScaffolding(parent, zoneId, bounds) {
  const { cx, cz, w, d, h } = bounds;
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  const hw = w * 0.5 - 0.15;
  const hd = d * 0.5 - 0.15;

  const glbSite = cloneEnvGlb('construction_site', { baseY: 0.06 });
  if (glbSite) {
    const box = new THREE.Box3().setFromObject(glbSite);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    const sc = Math.min((w - 0.2) / Math.max(0.1, sz.x), (d - 0.2) / Math.max(0.1, sz.z));
    glbSite.scale.setScalar(Math.max(0.4, Math.min(2.4, sc)));
    g.add(glbSite);
  } else {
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
  }

  const hoistPivot = new THREE.Group();
  hoistPivot.position.set(-hw * 0.45, h - 0.25, -hd * 0.35);
  addBox(hoistPivot, 0.18, 0.75, 0.18, '#ffb800', 0, 0, 0, { castShadow: false });
  addBox(hoistPivot, 1.85, 0.14, 0.16, '#ffb800', 0.8, 0.65, 0, { castShadow: false });
  const hoistLoad = new THREE.Group();
  hoistLoad.position.set(1.55, 0.15, 0);
  addBox(hoistLoad, 0.05, 0.65, 0.05, '#cbd5e1', 0, 0, 0, { castShadow: false });
  addBox(hoistLoad, 0.65, 0.38, 0.55, '#475569', 0, -0.38, 0, { castShadow: false });
  hoistPivot.add(hoistLoad);
  g.add(hoistPivot);

  const warnBeacon = new THREE.Group();
  warnBeacon.position.set(hw - 0.2, h + 0.15, hd - 0.2);
  addBox(warnBeacon, 0.34, 0.26, 0.22, '#ffb800', 0, 0, 0);
  g.add(warnBeacon);

  const groundWorkerY = 0.08;
  const wkL = addStaffWorkerFigure(g, -hw * 0.52, hd + 0.58, '#ffb800', Math.PI);
  wkL.position.y = groundWorkerY;
  const builderPivot = new THREE.Group();
  // Grounded cleanly on lot ground outside scaffold frame (never hovering in mid-air!)
  builderPivot.position.set(hw * 0.48, glbSite ? groundWorkerY : 1.75, glbSite ? hd + 0.52 : hd - 0.18);
  addStaffWorkerFigure(builderPivot, 0, 0, '#f97316', Math.PI);
  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0.24, 0.96, -0.02);
  addBox(hammerPivot, 0.10, 0.10, 0.32, '#ffb800', 0, -0.05, -0.14, { castShadow: false });
  addBox(hammerPivot, 0.05, 0.05, 0.28, '#92400e', 0, -0.04, -0.34, { castShadow: false });
  addBox(hammerPivot, 0.14, 0.10, 0.09, '#e2e8f0', 0, -0.04, -0.46, { castShadow: false });
  builderPivot.add(hammerPivot);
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
    hammerArm: hammerPivot,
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
  const biome = cityCfg.biome || 'village';
  const titles = {
    village: [
      { ru: 'ПРОДУКТЫ 24', en: 'OAKWOOD GROCERY', wall: '#c2593f', accent: '#eab308' },
      { ru: 'СВЕЖАЯ ВЫПЕЧКА', en: 'SUNRISE DONUTS', wall: '#78350f', accent: '#f59e0b' }
    ],
    waterfront: [
      { ru: 'ПЛЯЖ МАРКЕТ 24', en: 'OCEAN MART 24', wall: '#fff1f2', accent: '#14b8a6' },
      { ru: 'КОФЕ И СЁРФ', en: 'BAYSIDE COFFEE', wall: '#fef3c7', accent: '#fb7185' }
    ],
    town: [
      { ru: 'МЕТРО ДЕЛИ 24/7', en: 'NYC DELI 24/7', wall: '#475569', accent: '#38bdf8' },
      { ru: 'БРОДВЕЙ МАРТ', en: 'MIDTOWN EXPRESS', wall: '#334155', accent: '#ffb800' }
    ],
    industrial: [
      { ru: 'ЧАЙ И ПАБ', en: 'CORNER MARKET', wall: '#883426', accent: '#fbbf24' },
      { ru: 'КОФЕЙНЯ СОХО', en: 'SOHO ESPRESSO', wall: '#4c1d18', accent: '#38bdf8' }
    ],
    metro_center: [
      { ru: 'КОНБИНИ 24/7', en: 'TOKYO KONBINI 24', wall: '#0f172a', accent: '#22d3ee' },
      { ru: 'РАМЕН-БАР 24', en: 'SHIBUYA EXPRESS', wall: '#1e293b', accent: '#ec4899' }
    ],
    airport: [
      { ru: 'ГОЛД ПЛАЗА 24/7', en: 'GOLD PLAZA 24/7', wall: '#f8fafc', accent: '#f59e0b' },
      { ru: 'ЛЮКС ЛАУНЖ', en: 'ROYAL CAFE', wall: '#1e293b', accent: '#fbbf24' }
    ]
  };
  const pair = titles[biome] || titles.village;
  const x1 = fuelRight ? -24.0 : 24.0;
  const x2 = fuelRight ? 38.5 : -38.5;
  return [
    { id: 'amb_shop_1', x: x1, z: 41.6, yaw: Math.PI, ...pair[0] },
    { id: 'amb_shop_2', x: x2, z: 41.6, yaw: Math.PI, ...pair[1] }
  ];
}

function buildAmbientRoadsideShop3D(parent, shopSpec) {
  const g = new THREE.Group();
  g.position.set(shopSpec.x, 0, shopSpec.z);
  g.rotation.y = shopSpec.yaw || Math.PI;

  addBox(g, 7.2, 0.1, 5.4, '#272c35', 0, 0, 0, { castShadow: false });
  addShopParkingPocket(g, 4.65, 2, 3.8); // Парковка за южным тротуаром (worldZ 35.05..38.85)
  // Сплошной асфальтовый съезд от шоссе (worldZ 32.8..35.2) без заезда на проезжую часть
  addBox(g, 5.8, 0.073, 2.4, '#1b1f26', 0, 0.004, 7.6, { castShadow: false });

  addBox(g, 5.8, 2.8, 3.4, shopSpec.wall, 0, 0.1, -0.4);
  addBox(g, 6.05, 0.24, 3.65, '#11161f', 0, 2.9, -0.4);
  addBox(g, 6.1, 0.1, 3.7, shopSpec.accent, 0, 3.14, -0.4, { castShadow: false });
  // Витрины и входная дверь магазина
  addBox(g, 1.8, 1.4, 0.12, '#bae6fd', -1.55, 0.75, 1.28, { castShadow: false });
  addBox(g, 1.8, 1.4, 0.12, '#bae6fd', 1.55, 0.75, 1.28, { castShadow: false });
  addBox(g, 1.15, 2.0, 0.14, '#0f172a', 0, 0.12, 1.28);
  addBox(g, 2.2, 0.2, 1.2, shopSpec.accent, 0, 2.2, 1.55);
  addSignBoard(g, L(shopSpec.ru, shopSpec.en), 5.2, 0.56, '#11161f', shopSpec.accent, 0, 3.06, 1.48, 0, { renderer, attachDepth: 0.24 });
  parent.add(g);
}

function addPalmTree(parent, x, z, scale = 1.0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  addBox(g, 0.34 * scale, 2.2 * scale, 0.34 * scale, '#7c4a2d', 0, 0, 0, { castShadow: false });
  addBox(g, 0.28 * scale, 2.0 * scale, 0.28 * scale, '#8b5a2b', 0.25 * scale, 2.0 * scale, 0, { castShadow: false });
  for (const [fx, fz, ry] of [[-1.1, 0, 0.3], [1.1, 0, -0.3], [0, -1.1, -0.3], [0, 1.1, 0.3]]) {
    addBox(g, 2.2 * scale, 0.22 * scale, 0.65 * scale, '#16a34a', 0.25 * scale + fx * scale * 0.5, 4.0 * scale, fz * scale * 0.5, { castShadow: false, ry });
  }
  parent.add(g);
}

function addPassengerJet3D(parent, x, z, ry = 0, airlineHex = '#0284c7') {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  const fuse = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#f8fafc'));
  fuse.scale.set(1.5, 16.5, 1.5);
  fuse.rotation.z = Math.PI / 2;
  fuse.position.set(0, 2.2, 0);
  g.add(fuse);
  addBox(g, 4.2, 0.28, 17.5, '#cbd5e1', 0, 1.75, 0, { castShadow: false }); // Крылья
  addBox(g, 2.8, 3.6, 0.38, airlineHex, -6.8, 2.8, 0, { castShadow: false }); // Хвостовое оперение
  addBox(g, 1.8, 0.65, 1.0, '#0f172a', 6.4, 2.35, 0, { castShadow: false }); // Остекление кабины
  addBox(g, 1.4, 1.0, 1.2, '#334155', 1.2, 0.9, -4.4, { castShadow: false }); // Двигатель L
  addBox(g, 1.4, 1.0, 1.2, '#334155', 1.2, 0.9, 4.4, { castShadow: false }); // Двигатель R
  parent.add(g);
}

function addGroundLightPool(parent, x, z, radius = 4.6, hex = 0xffe58f, opacity = 0.34, y = 0.112, glowList = staticNightGlowMeshes) {
  const mat = getAdditiveGlowMat(hex, opacity, 'radial');
  const pool = new THREE.Mesh(LIGHT_POOL_GEO, mat);
  pool.scale.set(radius * 2, 1, radius * 2);
  pool.position.set(x, y, z);
  pool.renderOrder = 2;
  pool.visible = false;
  parent.add(pool);
  glowList.push(pool);
  return pool;
}

function addLampPost(parent, x, z, ry = 0, { height = 4.8, warmHex = 0xffe58f, poleHex = '#1e222b', doubleArm = false } = {}, glowList = staticNightGlowMeshes) {
  const lg = new THREE.Group();
  lg.position.set(x, 0, z);
  lg.rotation.y = ry;
  addBox(lg, 0.18, height, 0.18, poleHex, 0, 0, 0, { castShadow: false });
  const bulbMat = getBasicMat(warmHex);

  const armOffsets = doubleArm ? [-0.65, 0.65] : [0.55];
  for (const az of armOffsets) {
    addBox(lg, 0.2, 0.14, 1.35, '#2d3340', 0, height - 0.05, az, { castShadow: false });
    const bulb = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, bulbMat);
    bulb.scale.set(0.38, 0.12, 0.56);
    bulb.position.set(0, height - 0.12, az + (az >= 0 ? 0.45 : -0.45));
    bulb.castShadow = false;
    bulb.receiveShadow = false;
    lg.add(bulb);
    lampBulbs.push(bulb);
  }
  parent.add(lg);

  const poolOffset = doubleArm ? 0 : 1.1;
  const px = x + Math.sin(ry) * poolOffset;
  const pz = z + Math.cos(ry) * poolOffset;
  addGroundLightPool(parent, px, pz, 5.2, warmHex, 0.36, 0.114, glowList);
}

function addStreetBench(parent, x, z, ry = 0, woodHex = '#92400e', frameHex = '#1e293b') {
  const g = new THREE.Group();
  g.position.set(x, 0.12, z);
  g.rotation.y = ry;
  addBox(g, 1.55, 0.09, 0.48, woodHex, 0, 0.36, 0, { castShadow: false });
  addBox(g, 1.55, 0.38, 0.09, woodHex, 0, 0.44, -0.2, { castShadow: false });
  addBox(g, 0.1, 0.36, 0.42, frameHex, -0.62, 0, 0, { castShadow: false });
  addBox(g, 0.1, 0.36, 0.42, frameHex, 0.62, 0, 0, { castShadow: false });
  // Рядом небольшая урна
  addBox(g, 0.34, 0.52, 0.34, '#334155', 1.08, 0, 0, { castShadow: false });
  addBox(g, 0.38, 0.07, 0.38, '#ffb800', 1.08, 0.52, 0, { castShadow: false });
  parent.add(g);
}

function addTrafficLightPole(parent, x, z, ry = 0, axisGroup = 'ew') {
  const g = new THREE.Group();
  g.position.set(x, 0.1, z);
  g.rotation.y = ry;
  addBox(g, 0.18, 4.1, 0.18, '#334155', 0, 0, 0, { castShadow: false });
  addBox(g, 0.14, 0.14, 1.45, '#334155', 0, 3.85, 0.65, { castShadow: false });
  addBox(g, 0.36, 1.15, 0.32, '#0f172a', 0, 3.15, 1.25, { castShadow: false });

  const red = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, getBasicMat(0xef4444));
  const amber = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, getBasicMat(0xf59e0b));
  const green = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, getBasicMat(0x22c55e));
  for (const [m, ly] of [[red, 4.02], [amber, 3.68], [green, 3.34]]) {
    m.scale.set(0.22, 0.22, 0.36);
    m.position.set(0, ly, 1.25);
    m.castShadow = false;
    g.add(m);
  }
  parent.add(g);
  trafficLightSignals.push({ axisGroup, red, amber, green });
}

function getBiomeStreetTheme(cityCfg, seasonIndex) {
  const biome = cityCfg.biome || 'highway_rural';
  const tier = cityCfg.tier || 1;
  if (biome === 'highway_rural' || biome === 'forest') {
    return {
      walkHex: seasonIndex === 3 ? '#7c828d' : '#645c50',
      curbHex: '#4b453d',
      benchHex: '#78350f',
      poleHex: '#4b453f',
      lampHex: 0xfde68a
    };
  }
  if (biome === 'village') {
    return {
      walkHex: '#786e62',
      curbHex: '#94a3b8',
      benchHex: '#92400e',
      poleHex: '#334155',
      lampHex: 0xffe58f
    };
  }
  if (biome === 'waterfront') {
    return {
      walkHex: '#cbd5e1',
      curbHex: '#0284c7',
      benchHex: '#b45309',
      poleHex: '#e2e8f0',
      lampHex: 0xfef08a
    };
  }
  if (tier >= 7) {
    return {
      walkHex: '#334155',
      curbHex: '#38bdf8',
      benchHex: '#64748b',
      poleHex: '#0f172a',
      lampHex: 0xbae6fd
    };
  }
  return {
    walkHex: '#475569',
    curbHex: '#64748b',
    benchHex: '#854d0e',
    poleHex: '#1e222b',
    lampHex: 0xfef08a
  };
}

export function getRoadAlignedBuildingSpecs(cityCfg = getCurrentCityConfig()) {
  const biome = cityCfg?.biome || 'highway_rural';
  const streetsLvl = cityCfg?.layout?.streetsLevel || 1;
  const afX = cityCfg?.layout?.acrossFuelX ?? 18.0;
  const fuelRight = afX > 0;
  const specs = [];

  const palettes = {
    highway_rural: { kind: 'cottage', h: 3.4, floors: 1, wall: '#7c4a2d', trim: '#4a3728', accent: '#eab308', win: 0xfef08a },
    forest: { kind: 'cabin', h: 3.8, floors: 1, wall: '#6b4226', trim: '#3f2e21', accent: '#22c55e', win: 0xfef08a },
    village: { kind: 'cottage', h: 4.2, floors: 2, wall: '#a86944', trim: '#7c2d12', accent: '#f59e0b', win: 0xfde68a },
    industrial: { kind: 'warehouse', h: 6.4, floors: 2, wall: '#57534e', trim: '#1e293b', accent: '#f59e0b', win: 0xfde047 },
    town: { kind: 'midrise', h: 9.2, floors: 4, wall: '#64748b', trim: '#334155', accent: '#38bdf8', win: 0xfde68a },
    waterfront: { kind: 'resort', h: 11.5, floors: 5, wall: '#e2e8f0', trim: '#0284c7', accent: '#06b6d4', win: 0xfef9c3 },
    metro_center: { kind: 'tower', h: 18.5, floors: 7, wall: '#1e293b', trim: '#0f172a', accent: '#38bdf8', win: 0x67e8f9 },
    airport: { kind: 'terminal', h: 13.5, floors: 5, wall: '#0f172a', trim: '#1e293b', accent: '#22d3ee', win: 0xbae6fd }
  };
  const pal = palettes[biome] || palettes.town;

  // 1. Вдоль южного шоссе (z = 41.6, фасад к тротуару z = 33.4 — гарантированно вне проспектов ±48.5, Южного бульвара 51.5 и магазинов)
  const hwyXs = [fuelRight ? -34.0 : 34.0, -66.0, 66.0];
  for (let i = 0; i < hwyXs.length; i += 1) {
    specs.push({
      ...pal,
      x: hwyXs[i],
      z: 41.6,
      w: i === 0 ? 8.2 : 9.4,
      d: 6.6,
      h: pal.h + (i % 2) * 1.4,
      yaw: Math.PI,
      hasParking: i > 0,
      hasBench: true,
      roadSideZ: 35.0
    });
  }

  // 2. Вдоль Северной улицы (z = -50.4, фасад к тротуару z = -43.6 — вне slot_city_n1 (-18) и n2 (+18))
  if (streetsLvl >= 2) {
    const northXs = [-63.5, -35.0, 0.0, 35.0, 63.5];
    for (let i = 0; i < northXs.length; i += 1) {
      if (northXs[i] === 0 && biome === 'village') continue; // Пруд в деревне по центру севера
      specs.push({
        ...pal,
        x: northXs[i],
        z: -50.4,
        w: 9.8,
        d: 7.2,
        h: pal.h + (i % 3) * 2.1,
        yaw: 0,
        hasParking: i % 2 === 1,
        hasBench: true,
        roadSideZ: -43.6
      });
    }

    // Вдоль Западного проспекта (x = -63.0 — строго между slot_city_nw (-24) и slot_city_sw (+11))
    specs.push({
      ...pal,
      x: -63.0,
      z: -8.5,
      w: 7.2,
      d: 9.6,
      h: pal.h + 1.8,
      yaw: Math.PI / 2,
      hasParking: true,
      hasBench: true,
      roadSideX: -53.6
    });
  }

  // 3. Вдоль Восточного проспекта (x = +63.0 — между slot_city_ne и slot_city_se)
  if (streetsLvl >= 3) {
    specs.push({
      ...pal,
      x: 63.0,
      z: -8.5,
      w: 7.2,
      d: 9.6,
      h: pal.h + 2.2,
      yaw: -Math.PI / 2,
      hasParking: true,
      hasBench: true,
      roadSideX: 53.6
    });
  }

  // 4. Вдоль Южного бульвара (z = 64.0 — вне проспектов ±48.5 и пляжа)
  if (streetsLvl >= 4 && biome !== 'waterfront') {
    for (const sx of [-66.0, -32.0, -14.0, 14.0, 32.0, 66.0]) {
      specs.push({
        ...pal,
        x: sx,
        z: 64.0,
        w: 10.6,
        d: 8.0,
        h: pal.h + (Math.abs(sx) < 25 ? 4.5 : 1.5),
        yaw: Math.PI,
        hasParking: Math.abs(sx) < 20,
        hasBench: true,
        roadSideZ: 56.6
      });
    }
  }

  return specs;
}

function buildRoadAlignedBuilding3D(parent, spec, theme, seasonIndex) {
  const g = new THREE.Group();
  g.position.set(spec.x, 0, spec.z);
  g.rotation.y = spec.yaw || 0;

  const isRotated = Math.abs(Math.sin(spec.yaw || 0)) > 0.7;
  const bw = isRotated ? spec.d : spec.w;
  const bd = isRotated ? spec.w : spec.d;

  // Отмостка и точная дорожка до внешнего края тротуара (+Z локальная сторона)
  const rawWalk =
    spec.roadSideZ != null
      ? Math.abs(spec.z - spec.roadSideZ) - bd * 0.5
      : spec.roadSideX != null
        ? Math.abs(spec.x - spec.roadSideX) - bd * 0.5
        : 3.4;
  const walkLen = Math.max(1.2, rawWalk);
  addBox(g, bw + 1.4, 0.08, bd + 2.4, '#272c35', 0, 0.01, 0.6, { castShadow: false });
  addGroundPlane(g, 2.2, walkLen, theme.walkHex, 0, 0.093, bd * 0.5 + walkLen * 0.5);

  // Основное здание, цоколь, кровля и светящиеся окна
  addSurroundingBuilding(g, bw, spec.h, bd, spec.wall, spec.trim, 0, 0, spec.floors, spec.win, spec.h >= 12);
  // Входной козырёк и стеклянная дверь
  addBox(g, 1.6, 2.1, 0.14, '#0f172a', 0, 0.1, bd * 0.5 + 0.06, { castShadow: false });
  addBox(g, 2.4, 0.22, 1.3, spec.accent, 0, 2.25, bd * 0.5 + 0.5, { castShadow: false });

  // Скатная крыша для загородных домов/коттеджей
  if (spec.kind === 'cottage' || spec.kind === 'cabin') {
    addBox(g, bw * 0.85, 0.7, bd * 0.72, spec.trim, 0, spec.h + 0.3, 0, { castShadow: false });
  }

  // Парковочный карман сбоку от входа с припаркованным авто
  if (spec.hasParking) {
    addGroundPlane(g, 3.2, 4.2, '#1b1f26', bw * 0.5 + 1.8, 0.092, 1.4);
    addGroundPlane(g, 0.12, 3.8, '#e2e8f0', bw * 0.5 + 0.4, 0.096, 1.4);
    addGroundPlane(g, 0.12, 3.8, '#e2e8f0', bw * 0.5 + 3.2, 0.096, 1.4);
    addBox(g, 1.45, 0.85, 2.8, spec.accent, bw * 0.5 + 1.8, 0.12, 1.4, { castShadow: false });
  }

  if (spec.hasBench) {
    addStreetBench(g, -bw * 0.28, bd * 0.5 + 1.15, 0, theme.benchHex);
    addUrbanTree(g, bw * 0.36, bd * 0.5 + 1.2, 0.78, seasonIndex);
  }
  parent.add(g);

  // Тёплый пул света перед входом ночью
  const fx = Math.sin(spec.yaw || 0);
  const fz = Math.cos(spec.yaw || 0);
  addGroundLightPool(
    parent,
    spec.x + fx * (bd * 0.5 + 1.6),
    spec.z + fz * (bd * 0.5 + 1.6),
    3.6,
    spec.win,
    0.26,
    0.114
  );
}

function subtractIntervals(minV, maxV, gaps) {
  let spans = [[minV, maxV]];
  for (const [gMin, gMax] of gaps) {
    if (gMax <= gMin) continue;
    const next = [];
    for (const [a, b] of spans) {
      if (gMax <= a || gMin >= b) {
        next.push([a, b]);
      } else {
        if (gMin > a + 0.05) next.push([a, gMin]);
        if (gMax < b - 0.05) next.push([gMax, b]);
      }
    }
    spans = next;
  }
  return spans.filter(([a, b]) => b - a > 0.25);
}

function isInGaps(val, halfLen, gaps) {
  for (const [gMin, gMax] of gaps) {
    if (val + halfLen > gMin && val - halfLen < gMax) return true;
  }
  return false;
}

function addSegmentedLine(parent, axis, fixedCoord, minC, maxC, thickness, hex, y, gaps) {
  for (const [a, b] of subtractIntervals(minC, maxC, gaps)) {
    const len = b - a;
    const c = (a + b) * 0.5;
    if (axis === 'x') {
      addGroundPlane(parent, len, thickness, hex, c, y, fixedCoord);
    } else {
      addGroundPlane(parent, thickness, len, hex, fixedCoord, y, c);
    }
  }
}

function addZebraCrosswalk(parent, cx, cz, axis, roadSpan, depth = 2.0, y = 0.096) {
  const stripeW = 0.42;
  const count = roadSpan >= 8.0 ? 9 : 6;
  const pitch = roadSpan >= 8.0 ? 0.94 : 0.90;
  const start = -((count - 1) * pitch) * 0.5;
  for (let i = 0; i < count; i += 1) {
    const off = start + i * pitch;
    if (axis === 'x') {
      addGroundPlane(parent, stripeW, depth, '#f8fafc', cx + off, y, cz);
    } else {
      addGroundPlane(parent, depth, stripeW, '#f8fafc', cx, y, cz + off);
    }
  }
}

function computeStreetCutoutSignature(state = getState(), cityCfg = getCurrentCityConfig()) {
  const built = [];
  for (const sid of getCityLotIds(cityCfg)) {
    const sc = getSlotConfig(sid, cityCfg);
    if (!sc || (sc.slotType !== 'roadside' && sc.slotType !== 'street')) continue;
    const zId = state?.buildSlots?.[sid]?.buildingId;
    if (zId && (state?.zones?.[zId]?.level || 0) >= 1) built.push(sid);
  }
  built.sort();
  return `${cityCfg?.id || ''}|${built.join(',')}`;
}

function buildStreetInfrastructure(parent, cityCfg, seasonIndex, state = getState()) {
  const lay = cityCfg.layout;
  const streetsLvl = lay.streetsLevel || 1;
  const theme = getBiomeStreetTheme(cityCfg, seasonIndex);
  const leftGate = Math.min(lay.entryX, lay.exitX);
  const rightGate = Math.max(lay.entryX, lay.exitX);
  const afX = lay.acrossFuelX ?? 18.0;
  const fuelRight = afX > 0;
  const stopX = fuelRight ? -3.2 : 3.2;
  const isAirportBiome = cityCfg.biome === 'airport';
  const curbT = 0.24;

  // Встроенные бордюры лежат строго внутри полосы тротуара, не вылезая на асфальт
  const addSidewalkStripH = (x1, x2, z, d) => {
    const w = x2 - x1;
    if (w < 0.4) return;
    const cx = (x1 + x2) * 0.5;
    const off = d * 0.5 - curbT * 0.5;
    addGroundPlane(parent, w, d, theme.walkHex, cx, 0.096, z);
    addBox(parent, w, 0.13, curbT, theme.curbHex, cx, 0.02, z - off, { castShadow: false });
    addBox(parent, w, 0.13, curbT, theme.curbHex, cx, 0.02, z + off, { castShadow: false });
  };
  const addSidewalkStripV = (z1, z2, x, w) => {
    const d = z2 - z1;
    if (d < 0.4) return;
    const cz = (z1 + z2) * 0.5;
    const off = w * 0.5 - curbT * 0.5;
    addGroundPlane(parent, w, d, theme.walkHex, x, 0.096, cz);
    addBox(parent, curbT, 0.13, d, theme.curbHex, x - off, 0.02, cz, { castShadow: false });
    addBox(parent, curbT, 0.13, d, theme.curbHex, x + off, 0.02, cz, { castShadow: false });
  };
  const addSegmentedSidewalkH = (xMin, xMax, z, d, gaps) => {
    for (const [a, b] of subtractIntervals(xMin, xMax, gaps)) {
      addSidewalkStripH(a, b, z, d);
    }
  };
  const addSegmentedSidewalkV = (zMin, zMax, x, w, gaps) => {
    for (const [a, b] of subtractIntervals(zMin, zMax, gaps)) {
      addSidewalkStripV(a, b, x, w);
    }
  };
  // Чистые угловые стыки тротуаров без перекрещивающихся бордюров
  const addSidewalkCorner = (cx, cz, w, d, outerCurbs = {}) => {
    addGroundPlane(parent, w, d, theme.walkHex, cx, 0.096, cz);
    const hw = w * 0.5 - curbT * 0.5;
    const hd = d * 0.5 - curbT * 0.5;
    if (outerCurbs.n) addBox(parent, w, 0.13, curbT, theme.curbHex, cx, 0.02, cz - hd, { castShadow: false });
    if (outerCurbs.s) addBox(parent, w, 0.13, curbT, theme.curbHex, cx, 0.02, cz + hd, { castShadow: false });
    if (outerCurbs.w) addBox(parent, curbT, 0.13, d, theme.curbHex, cx - hw, 0.02, cz, { castShadow: false });
    if (outerCurbs.e) addBox(parent, curbT, 0.13, d, theme.curbHex, cx + hw, 0.02, cz, { castShadow: false });
  };

  // Застроенные придорожные и уличные слоты, чьи выезды пересекают тротуар
  const roadsideCutoutsX = [];
  const northAveCutoutsX = [];
  const westAveCutoutsZ = [];
  const eastAveCutoutsZ = [];
  for (const sid of getCityLotIds(cityCfg)) {
    const sc = getSlotConfig(sid, cityCfg);
    if (!sc) continue;
    const zId = state?.buildSlots?.[sid]?.buildingId;
    if (!zId || (state?.zones?.[zId]?.level || 0) < 1) continue;
    if (sc.slotType === 'roadside') {
      roadsideCutoutsX.push([sc.x - 2.95, sc.x + 2.95]);
    } else if (sc.slotType === 'street') {
      if (sc.x < -50) westAveCutoutsZ.push([sc.z - 2.95, sc.z + 2.95]);
      else if (sc.x > 50) eastAveCutoutsZ.push([sc.z - 2.95, sc.z + 2.95]);
      else if (sc.z < -40) northAveCutoutsX.push([sc.x - 2.95, sc.x + 2.95]);
    }
  }

  const ambX1 = fuelRight ? -24.0 : 24.0;
  const ambX2 = fuelRight ? 38.5 : -38.5;
  const inflAcrossX = afX > 0 ? afX - 10.6 : afX + 10.6;

  // Разрывы в тротуарах на перекрёстках, угловых плитках, въездах КПП, АЗС и магазинах
  const westRoadAndCornerGap = [-53.6, -45.6];
  const eastRoadAndCornerGap = [45.6, 53.6];
  const westRoadOnlyGap = [-51.4, -45.6];
  const eastRoadOnlyGap = [45.6, 51.4];

  // 1. Южный тротуар вдоль шоссе (z = 33.9, ширина 2.2 => z 32.8..35.0, строго за кромкой шоссе 32.8)
  const southHwyGaps = [
    [afX - 8.1, afX - 3.1],
    [afX + 3.1, afX + 8.1],
    [ambX1 - 3.05, ambX1 + 3.05],
    [ambX2 - 3.05, ambX2 + 3.05]
  ];
  if (streetsLvl >= 4) {
    southHwyGaps.push(westRoadAndCornerGap);
    southHwyGaps.push(eastRoadAndCornerGap);
  }
  addSegmentedSidewalkH(-157, 157, 33.9, 2.2, southHwyGaps);

  // 2. Северный тротуар вдоль шоссе (z = 22.3, ширина 1.8 => z 21.4..23.2)
  const northHwyGaps = [
    [leftGate - 2.75, leftGate + 2.75],
    [rightGate - 2.75, rightGate + 2.75],
    ...roadsideCutoutsX
  ];
  if (streetsLvl >= 2) northHwyGaps.push(westRoadAndCornerGap);
  if (streetsLvl >= 3) northHwyGaps.push(eastRoadAndCornerGap);
  addSegmentedSidewalkH(-157, 157, 22.3, 1.8, northHwyGaps);

  // 3. Северная улица (z = -42.5, ширина 2.2 => z -43.6..-41.4) и Западный проспект (x = -52.5, ширина 2.2 => x -53.6..-51.4)
  const sideWalkMinZ = isAirportBiome ? -56 : -114;
  const sideWalkMaxZ = streetsLvl >= 4 ? 110 : 21.4;
  if (streetsLvl >= 2) {
    const northAveGaps = [westRoadAndCornerGap, ...northAveCutoutsX];
    if (streetsLvl >= 3) northAveGaps.push(eastRoadAndCornerGap);
    addSegmentedSidewalkH(-157, 157, -42.5, 2.2, northAveGaps);

    const westWalkGaps = [[-43.6, -35.6], ...westAveCutoutsZ];
    if (cityCfg.biome === 'industrial') westWalkGaps.push([-59.4, -56.6]);
    if (streetsLvl >= 4) {
      westWalkGaps.push([21.4, 35.0]);
      westWalkGaps.push([48.6, 56.6]);
    }
    addSegmentedSidewalkV(sideWalkMinZ, sideWalkMaxZ, -52.5, 2.2, westWalkGaps);

    // Угловые плиты Западного проспекта и разметка зебр на проезжих частях (поверх асфальта, без перекрытия тротуаром!)
    addSidewalkCorner(-52.5, -42.5, 2.2, 2.2, {});
    addSidewalkCorner(-52.5, 22.3, 2.2, 1.8, {});
    addZebraCrosswalk(parent, -48.5, -42.5, 'x', 5.8, 2.0, 0.096);
    addZebraCrosswalk(parent, -52.5, -38.5, 'z', 5.8, 2.0, 0.096);
    addZebraCrosswalk(parent, -48.5, 22.3, 'x', 5.8, 1.6, 0.096);
    addZebraCrosswalk(parent, -52.5, 28.0, 'z', 9.6, 2.0, 0.096);

    // Светофоры стоят строго на тротуаре с запасом от проезжих частей и зебр
    addTrafficLightPole(parent, -52.2, 21.8, 0, 'ns');
    addTrafficLightPole(parent, -44.8, 34.4, Math.PI, 'ns');
    addTrafficLightPole(parent, -53.0, 34.4, Math.PI / 2, 'ew');
    addTrafficLightPole(parent, -44.8, -43.0, -Math.PI / 2, 'ew');
    addTrafficLightPole(parent, -53.0, -34.8, 0, 'ns');
  }

  // 4. Восточный проспект (x = +52.5, ширина 2.2 => x 51.4..53.6)
  if (streetsLvl >= 3) {
    const eastWalkGaps = [[-43.6, -35.6], ...eastAveCutoutsZ];
    if (streetsLvl >= 4) {
      eastWalkGaps.push([21.4, 35.0]);
      eastWalkGaps.push([48.6, 56.6]);
    }
    addSegmentedSidewalkV(sideWalkMinZ, sideWalkMaxZ, 52.5, 2.2, eastWalkGaps);

    addSidewalkCorner(52.5, -42.5, 2.2, 2.2, {});
    addSidewalkCorner(52.5, 22.3, 2.2, 1.8, {});
    addZebraCrosswalk(parent, 48.5, -42.5, 'x', 5.8, 2.0, 0.096);
    addZebraCrosswalk(parent, 52.5, -38.5, 'z', 5.8, 2.0, 0.096);
    addZebraCrosswalk(parent, 48.5, 22.3, 'x', 5.8, 1.6, 0.096);
    addZebraCrosswalk(parent, 52.5, 28.0, 'z', 9.6, 2.0, 0.096);

    addTrafficLightPole(parent, 52.2, 21.8, 0, 'ns');
    addTrafficLightPole(parent, 44.8, 34.4, Math.PI, 'ns');
    addTrafficLightPole(parent, 53.0, 34.4, -Math.PI / 2, 'ew');
    addTrafficLightPole(parent, 44.8, -43.0, Math.PI / 2, 'ew');
    addTrafficLightPole(parent, 53.0, -34.8, 0, 'ns');
  }

  // 5. Южный бульвар (z = 55.5, ширина 2.2 => z 54.4..56.6)
  if (streetsLvl >= 4) {
    addSegmentedSidewalkH(-157, 157, 55.5, 2.2, [westRoadAndCornerGap, eastRoadAndCornerGap]);
    addSidewalkCorner(-52.5, 33.9, 2.2, 2.2, {});
    addSidewalkCorner(52.5, 33.9, 2.2, 2.2, {});
    addSidewalkCorner(-52.5, 55.5, 2.2, 2.2, {});
    addSidewalkCorner(52.5, 55.5, 2.2, 2.2, {});

    addZebraCrosswalk(parent, -48.5, 33.9, 'x', 5.8, 2.0, 0.096);
    addZebraCrosswalk(parent, 48.5, 33.9, 'x', 5.8, 2.0, 0.096);
    addZebraCrosswalk(parent, -52.5, 51.5, 'z', 5.8, 2.0, 0.096);
    addZebraCrosswalk(parent, 52.5, 51.5, 'z', 5.8, 2.0, 0.096);
    addZebraCrosswalk(parent, -48.5, 55.5, 'x', 5.8, 2.0, 0.096);
    addZebraCrosswalk(parent, 48.5, 55.5, 'x', 5.8, 2.0, 0.096);

    addTrafficLightPole(parent, -53.0, 56.0, Math.PI / 2, 'ew');
    addTrafficLightPole(parent, -44.8, 56.0, Math.PI, 'ns');
    addTrafficLightPole(parent, 53.0, 56.0, -Math.PI / 2, 'ew');
    addTrafficLightPole(parent, 44.8, 56.0, Math.PI, 'ns');
  } else {
    if (streetsLvl >= 2) {
      // На уровнях 2-3 южный тротуар проходит сплошняком мимо окончания Западного проспекта, поэтому здесь есть зебра
      void westRoadOnlyGap;
    }
    if (streetsLvl >= 3) {
      void eastRoadOnlyGap;
    }
  }

  // 6. Придорожная застройка и единая матрица занятых зон для скамеек, фонарей и деревьев
  const alignedBuildings = getRoadAlignedBuildingSpecs(cityCfg);
  for (const bSpec of alignedBuildings) {
    buildRoadAlignedBuilding3D(parent, bSpec, theme, seasonIndex);
  }

  const blockedZones = [
    [stopX - 9.0, stopX + 7.2, 34.4, 40.0], // остановка и её дерево
    [ambX1 - 3.8, ambX1 + 3.8, 32.8, 44.5],
    [ambX2 - 3.8, ambX2 + 3.8, 32.8, 44.5],
    [afX - 8.6, afX + 8.6, 32.8, 47.0],
    [inflAcrossX - 1.8, inflAcrossX + 1.8, 34.8, 38.4]
  ];
  if (streetsLvl >= 2) {
    blockedZones.push([-55.5, -43.2, -190, 190]); // Западный проспект + перекрёстки, светофоры и отступ от углов
    blockedZones.push([-240, 240, -41.8, -35.2]); // Северная улица
  }
  if (streetsLvl >= 3) {
    blockedZones.push([43.2, 55.5, -190, 190]); // Восточный проспект + перекрёстки, светофоры и отступ от углов
  }
  if (streetsLvl >= 4) {
    blockedZones.push([-240, 240, 48.2, 54.8]); // Южный бульвар
  }
  if (cityCfg.biome === 'industrial') {
    blockedZones.push([-105, 105, -60.2, -55.8]);
  }
  // Въезды застроенных уличных слотов + дорожки ко входам придорожных зданий
  for (const [cx1, cx2] of northAveCutoutsX) blockedZones.push([cx1 - 0.6, cx2 + 0.6, -45.0, -41.0]);
  for (const [cz1, cz2] of westAveCutoutsZ) blockedZones.push([-55.0, -51.0, cz1 - 0.6, cz2 + 0.6]);
  for (const [cz1, cz2] of eastAveCutoutsZ) blockedZones.push([51.0, 55.0, cz1 - 0.6, cz2 + 0.6]);
  for (const bSpec of alignedBuildings) {
    if (bSpec.roadSideZ === 35.0) blockedZones.push([bSpec.x - 1.6, bSpec.x + 1.6, 34.0, 38.6]);
    else if (bSpec.roadSideZ === -43.6) blockedZones.push([bSpec.x - 1.6, bSpec.x + 1.6, -47.2, -42.8]);
    else if (bSpec.roadSideZ === 56.6) blockedZones.push([bSpec.x - 1.6, bSpec.x + 1.6, 55.6, 60.2]);
    else if (bSpec.roadSideX === -53.6) blockedZones.push([-59.8, -52.8, bSpec.z - 1.6, bSpec.z + 1.6]);
    else if (bSpec.roadSideX === 53.6) blockedZones.push([52.8, 59.8, bSpec.z - 1.6, bSpec.z + 1.6]);
  }

  const isAreaFree = (cx, cz, hw, hd) =>
    blockedZones.every(([x1, x2, z1, z2]) => cx + hw <= x1 || cx - hw >= x2 || cz + hd <= z1 || cz - hd >= z2);

  // Южный тротуар: скамейки, фонари, деревья (каждый объект проверяется отдельно)
  for (let px = -78; px <= 78; px += 16) {
    if (isAreaFree(px, 34.4, 1.4, 0.5)) {
      addStreetBench(parent, px, 34.4, Math.PI, theme.benchHex);
    }
    if (isAreaFree(px + 4.8, 34.6, 0.5, 0.5)) {
      addLampPost(parent, px + 4.8, 34.6, Math.PI, { warmHex: theme.lampHex, poleHex: theme.poleHex });
    }
    if (isAreaFree(px - 4.2, 36.2, 1.0, 1.0)) {
      addUrbanTree(parent, px - 4.2, 36.2, 0.92, seasonIndex);
    }
  }

  if (streetsLvl >= 2) {
    for (const nx of [-74, -60, -31, -6, 6, 31, 60, 74]) {
      if (isAreaFree(nx, -43.2, 0.5, 0.5)) {
        addLampPost(parent, nx, -43.2, 0, { warmHex: theme.lampHex, poleHex: theme.poleHex });
      }
      if (Math.abs(nx + 18) > 7 && Math.abs(nx - 18) > 7 && isAreaFree(nx + 2.4, -43.0, 1.4, 0.5)) {
        addStreetBench(parent, nx + 2.4, -43.0, 0, theme.benchHex);
      }
    }
    for (const wz of [-31, -15, -1, 16]) {
      if (isAreaFree(-53.2, wz, 0.5, 0.5)) {
        addLampPost(parent, -53.2, wz, Math.PI / 2, { warmHex: theme.lampHex, poleHex: theme.poleHex });
      }
      if (Math.abs(wz + 24) > 7 && Math.abs(wz - 11) > 7 && isAreaFree(-53.0, wz + 3.0, 0.5, 1.4)) {
        addStreetBench(parent, -53.0, wz + 3.0, Math.PI / 2, theme.benchHex);
      }
    }
  }

  if (streetsLvl >= 3) {
    for (const ez of [-31, -15, -1, 16]) {
      if (isAreaFree(53.2, ez, 0.5, 0.5)) {
        addLampPost(parent, 53.2, ez, -Math.PI / 2, { warmHex: theme.lampHex, poleHex: theme.poleHex });
      }
      if (Math.abs(ez + 24) > 7 && Math.abs(ez - 11) > 7 && isAreaFree(53.0, ez + 3.0, 0.5, 1.4)) {
        addStreetBench(parent, 53.0, ez + 3.0, -Math.PI / 2, theme.benchHex);
      }
    }
  }

  if (streetsLvl >= 4) {
    for (const bx of [-68, -38, -18, 0, 18, 38, 68]) {
      if (isAreaFree(bx, 56.0, 0.5, 0.5)) {
        addLampPost(parent, bx, 56.0, Math.PI, { warmHex: theme.lampHex, poleHex: theme.poleHex });
      }
      if (isAreaFree(bx + 2.8, 55.9, 1.4, 0.5)) {
        addStreetBench(parent, bx + 2.8, 55.9, Math.PI, theme.benchHex);
      }
    }
  }
}

function buildBiomeSurroundings(parent, cityCfg, seasonIndex, state = getState()) {
  const biome = cityCfg.biome || 'highway_rural';

  // Придорожные магазины вдоль трассы + уличная инфраструктура и застройка вдоль проспектов
  for (const shopSpec of getAmbientRoadsideShopsForCity(cityCfg)) {
    buildAmbientRoadsideShop3D(parent, shopSpec);
  }
  buildStreetInfrastructure(parent, cityCfg, seasonIndex, state);

  if (biome === 'highway_rural') {
    const fieldHex = seasonIndex === 3 ? '#cbd5e1' : seasonIndex === 2 ? '#8f7543' : '#9a8c45';
    addGroundPlane(parent, 58, 36, fieldHex, -78, 0.02, -60);
    addGroundPlane(parent, 58, 36, '#6b8042', 78, 0.02, -60);
    // Красный амбар + силосная башня + водонапорка (вне слотов)
    addBox(parent, 9.5, 4.6, 7.2, '#7f2d22', -68, 0.05, -62, { castShadow: false });
    addBox(parent, 10.2, 0.8, 7.8, '#4a3728', -68, 4.65, -62, { castShadow: false });
    const silo = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#94a3b8'));
    silo.scale.set(1.9, 8.2, 1.9);
    silo.position.set(-59, 4.1, -63);
    silo.castShadow = false;
    parent.add(silo);
    addBox(parent, 1.4, 7.0, 1.4, '#57534e', 68, 0.05, -62, { castShadow: false });
    const waterTank = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#7c4a2d'));
    waterTank.scale.set(2.2, 2.6, 2.2);
    waterTank.position.set(68, 8.3, -62);
    waterTank.castShadow = false;
    parent.add(waterTank);
    for (const [hx, hz] of [[-62, -12], [-58, -16], [62, -14], [65, 5]]) {
      const hay = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#ca8a04'));
      hay.scale.set(0.95, 1.6, 0.95);
      hay.rotation.z = Math.PI / 2;
      hay.position.set(hx, 0.9, hz);
      hay.castShadow = false;
      parent.add(hay);
    }
    for (const [tx, tz, sc] of [[-64, -32.5, 1.2], [-34, -56, 1.15], [34, -56, 1.15], [64, -32.5, 1.2], [-66, 6, 1.1], [66, 8, 1.1]]) {
      addUrbanTree(parent, tx, tz, sc, seasonIndex);
    }
  } else if (biome === 'forest') {
    // Густой хвойный бор, лесная речка с мостиком на сваях, лесопилка и палаточный привал
    if (seasonIndex === 3) addGroundPlane(parent, 180, 10, '#bfdbfe', 0, 0.03, -62);
    else addAnimatedWaterPlane(parent, 180, 10, '#5ec8f2', 0, 0.03, -62);
    addBox(parent, 7.5, 0.26, 12.5, '#78350f', 0, 0.06, -62, { castShadow: false }); // Деревянный мост
    for (const [px, pz] of [[-3.1, -67.0], [3.1, -67.0], [-3.1, -57.0], [3.1, -57.0]]) {
      addBox(parent, 0.38, 0.55, 0.38, '#451a03', px, -0.22, pz, { castShadow: false });
    }
    addBox(parent, 8.5, 3.8, 6.4, '#7c2d12', -76, 0.05, -60, { castShadow: false }); // Лесопилка
    for (let l = 0; l < 4; l += 1) {
      const log = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#854d0e'));
      log.scale.set(0.65, 5.2, 0.65);
      log.rotation.z = Math.PI / 2;
      log.position.set(-76, 0.65 + (l % 2) * 1.0, -50 + l * 1.4);
      parent.add(log);
    }
    addBox(parent, 2.4, 9.5, 2.4, '#78350f', 76, 0.05, -58, { castShadow: false });
    addBox(parent, 3.6, 2.2, 3.6, '#15803d', 76, 9.5, -58, { castShadow: false });
    addBox(parent, 3.4, 2.1, 3.2, '#f97316', 76, 0.05, 8, { castShadow: false });
    addBox(parent, 3.4, 2.1, 3.2, '#22c55e', -76, 0.05, 8, { castShadow: false });
    const pineGrid = [
      [-74, -32], [-74, -18], [-76, -4], [-74, 45.5], [-44, -56], [-22, -56], [20, -56], [44, -56],
      [74, -34], [74, -18], [76, -4], [74, 45.5], [-56.5, -46.5], [56.5, -46.5], [-12, -55], [12, -55]
    ];
    for (const [tx, tz] of pineGrid) {
      addUrbanTree(parent, tx, tz, 1.32, seasonIndex);
    }
  } else if (biome === 'village') {
    const cottages = [
      [-78, -62, '#8b5e3c', '#7c2d12'], [-35, -64, '#d6ccb8', '#334155'], [35, -64, '#cbd5e1', '#7f1d1d'],
      [78, -62, '#a16207', '#1e293b'], [-78, -12, '#b45309', '#1e293b'], [78, -12, '#d6d3d1', '#7c2d12'],
      [-35, 62, '#9a6b42', '#334155'], [35, 62, '#cbd5e1', '#7f1d1d']
    ];
    for (const [cx, cz, wall, roof] of cottages) {
      addSurroundingBuilding(parent, 6.4, 3.2, 5.2, wall, roof, cx, cz, 1, 0xfef08a);
      addBox(parent, 0.7, 1.2, 0.7, '#475569', cx + 1.4, 3.5, cz - 1.0, { castShadow: false });
    }
    // Пруд с пристанью на сваях (утоплена в воду без висящего прямоугольника) и белая сельская часовня
    addAnimatedWaterPlane(parent, 22, 12, '#62ccf5', 0, 0.025, -63);
    addBox(parent, 3.2, 0.18, 5.5, '#7c4a2d', 0, 0.02, -57, { castShadow: false });
    addBox(parent, 3.32, 0.06, 0.24, '#5c341d', 0, 0.20, -59.65, { castShadow: false });
    for (const [px, pz] of [[-1.3, -59.4], [1.3, -59.4], [-1.3, -57.0], [1.3, -57.0], [-1.3, -54.7], [1.3, -54.7]]) {
      addBox(parent, 0.28, 0.42, 0.28, '#451a03', px, -0.2, pz, { castShadow: false });
      const mb = cloneEnvGlb('mooring_bollard', { scale: 0.72, baseY: 0.18, castShadow: false });
      if (mb && pz === -59.4) { mb.position.set(px, 0, pz); parent.add(mb); }
    }
    addBox(parent, 4.4, 7.2, 4.4, '#f8fafc', -26, 0.05, -64, { castShadow: false });
    addBox(parent, 2.2, 3.4, 2.2, '#eab308', -26, 7.2, -64, { castShadow: false });
    for (const [tx, tz, sc] of [[-56, -59, 1.15], [56, -59, 1.15], [-60, 48, 1.1], [60, 48, 1.1], [18, -64, 1.15]]) {
      addUrbanTree(parent, tx, tz, sc, seasonIndex);
    }
  } else if (biome === 'industrial') {
    addSurroundingBuilding(parent, 18, 9.5, 11, '#57534e', '#1e293b', -76, -66, 3, 0xfef08a);
    addSurroundingBuilding(parent, 22, 10.5, 11, '#64748b', '#0f172a', 2, -66, 3, 0xfde047);
    addSurroundingBuilding(parent, 18, 9.5, 11, '#7c2d12', '#1e293b', 76, -66, 3, 0xfef08a);
    for (const sx of [-78, -6, 10, 78]) {
      const stack = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#94a3b8'));
      stack.scale.set(0.85, 15.0, 0.85);
      stack.position.set(sx, 7.5, -69);
      parent.add(stack);
      addBox(parent, 1.85, 1.2, 1.85, '#dc2626', sx, 13.5, -69, { castShadow: false });
    }
    // Насыпь ж/д прерывается на переезде Западного проспекта и тротуара [-53.8..-45.4], где уложены утопленные рельсы
    for (const [rx1, rx2] of subtractIntervals(-100, 100, [[-53.8, -45.4]])) {
      const rLen = rx2 - rx1;
      const rCx = (rx1 + rx2) * 0.5;
      addBox(parent, rLen, 0.14, 2.8, '#292524', rCx, 0.04, -58, { castShadow: false });
      addBox(parent, rLen, 0.1, 0.22, '#94a3b8', rCx, 0.18, -58.7, { castShadow: false });
      addBox(parent, rLen, 0.1, 0.22, '#94a3b8', rCx, 0.18, -57.3, { castShadow: false });
    }
    addGroundPlane(parent, 8.4, 2.6, '#262b34', -49.6, 0.082, -58);
    addGroundPlane(parent, 8.4, 0.16, '#cbd5e1', -49.6, 0.085, -58.7);
    addGroundPlane(parent, 8.4, 0.16, '#cbd5e1', -49.6, 0.085, -57.3);
    for (const [wx, col] of [[-60.5, '#dc2626'], [-38.0, '#f59e0b'], [38.0, '#0284c7'], [60.5, '#16a34a']]) {
      addBox(parent, 11.5, 3.0, 2.5, col, wx, 0.35, -58, { castShadow: false });
    }
    for (const [cx, cz, col] of [[-78, -10, '#ef4444'], [-78, -4, '#3b82f6'], [78, -10, '#eab308'], [78, -4, '#10b981']]) {
      addBox(parent, 5.2, 2.4, 2.4, col, cx, 0.06, cz, { castShadow: false });
    }
  } else if (biome === 'town') {
    const blocks = [
      [-78, -66, 15, 11, 10, '#64748b', '#334155', 4],
      [-33, -68, 14, 12, 10, '#7c5342', '#292524', 4],
      [33, -68, 14, 12, 10, '#6b7280', '#1e293b', 4],
      [78, -66, 15, 11, 10, '#57534e', '#1e293b', 4],
      [-78, -8, 11, 10, 14, '#64748b', '#1e293b', 3],
      [78, -8, 11, 10, 14, '#78716c', '#1e293b', 3],
      [-33, 63, 14, 10, 9, '#64748b', '#334155', 4],
      [33, 63, 14, 11, 9, '#7c5342', '#1e293b', 4]
    ];
    for (const [bx, bz, bw, bh, bd, wall, trim, fl] of blocks) {
      addSurroundingBuilding(parent, bw, bh, bd, wall, trim, bx, bz, fl, 0xfde68a);
    }
    addGroundPlane(parent, 22, 14, '#4d7c3f', 0, 0.03, -66);
    addBox(parent, 5.2, 0.45, 5.2, '#cbd5e1', 0, 0.05, -66, { castShadow: false });
    addGroundPlane(parent, 4.2, 4.2, '#38bdf8', 0, 0.51, -66);
    for (const [tx, tz, sc] of [[-54, 38, 1.05], [4, 41.0, 1.05], [54, 38, 1.05], [-9, -62, 1.1], [9, -62, 1.1]]) {
      addUrbanTree(parent, tx, tz, sc, seasonIndex);
    }
  } else if (biome === 'waterfront') {
    addGroundPlane(parent, 260, 22, '#f5e6b3', 0, 0.02, 68);
    addAnimatedWaterPlane(parent, 260, 56, '#5cc6ee', 0, 0.03, 104, { foamEdge: true });
    // 3-tier quay wall along shoreline when GLB loaded
    if (hasEnvGlb('quay_wall')) {
      for (let qx = -72; qx <= 72; qx += 18) {
        const qw = cloneEnvGlb('quay_wall', { scale: 1.5, baseY: -0.05, castShadow: false });
        if (qw) { qw.position.set(qx, 0, 76); parent.add(qw); }
      }
    }
    addBox(parent, 5.4, 0.28, 34, '#7c4a2d', 0, 0.06, 78, { castShadow: false });
    for (const [px, pz] of [[-2.3, 64], [2.3, 64], [-2.3, 74], [2.3, 74], [-2.3, 84], [2.3, 84], [-2.3, 93], [2.3, 93]]) {
      addBox(parent, 0.42, 0.55, 0.42, '#451a03', px, -0.22, pz, { castShadow: false });
    }
    if (hasEnvGlb('boat_cruiser')) {
      const b1 = cloneEnvGlb('boat_cruiser', { scale: 1.65, rotY: 0.22, baseY: 0.04, castShadow: false });
      const b2 = cloneEnvGlb('boat_cruiser', { scale: 1.55, rotY: -0.18, baseY: 0.04, castShadow: false });
      if (b1) { b1.position.set(-10, 0, 86); parent.add(b1); }
      if (b2) { b2.position.set(10, 0, 84); parent.add(b2); }
    } else {
      addBox(parent, 3.2, 1.1, 8.2, '#ffffff', -8, 0.12, 86, { castShadow: false });
      addBox(parent, 0.25, 4.5, 2.8, '#e2e8f0', -8, 1.2, 86, { castShadow: false });
      addBox(parent, 3.2, 1.1, 8.2, '#ffffff', 8, 0.12, 84, { castShadow: false });
      addBox(parent, 0.25, 4.5, 2.8, '#38bdf8', 8, 1.2, 84, { castShadow: false });
    }
    if (hasEnvGlb('water_buoy')) {
      for (const [bx, bz] of [[-24, 88], [24, 92]]) {
        const buoy = cloneEnvGlb('water_buoy', { scale: 1.1, baseY: 0.03, castShadow: false });
        if (buoy) { buoy.position.set(bx, 0, bz); parent.add(buoy); }
      }
    }
    const lh = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#f8fafc'));
    lh.scale.set(1.6, 13, 1.6);
    lh.position.set(-64, 6.5, 63);
    parent.add(lh);
    addBox(parent, 3.5, 2.0, 3.5, '#ef4444', -64, 7.0, 63, { castShadow: false });
    addBox(parent, 2.8, 1.6, 2.8, '#fef08a', -64, 13.0, 63, { castShadow: false });
    addGroundLightPool(parent, -64, 63, 7.5, 0xfef08a, 0.35, 0.14);
    for (const px of [-48, -32, -16, 16, 32, 48, 64]) {
      addPalmTree(parent, px, 58.5, 1.05);
    }
    const hotels = [
      [-78, -66, 16, 16, 12, '#f8fafc', '#06b6d4', 6],
      [-33, -68, 14, 18, 12, '#e2e8f0', '#0284c7', 7],
      [33, -68, 14, 18, 12, '#f1f5f9', '#06b6d4', 7],
      [78, -66, 16, 15, 12, '#e2e8f0', '#38bdf8', 6],
      [-78, -8, 11, 14, 16, '#f8fafc', '#0284c7', 5],
      [78, -8, 11, 14, 16, '#f1f5f9', '#06b6d4', 5]
    ];
    for (const [bx, bz, bw, bh, bd, wall, trim, fl] of hotels) {
      addSurroundingBuilding(parent, bw, bh, bd, wall, trim, bx, bz, fl, 0xfef9c3, true);
    }
  } else if (biome === 'metro_center') {
    const towers = [
      [-78, -68, 15, 28, 13, '#1e293b', '#38bdf8', 10],
      [-32, -70, 14, 34, 14, '#0f172a', '#ffb800', 12],
      [0, -70, 18, 38, 14, '#111827', '#22d3ee', 13],
      [32, -70, 14, 32, 14, '#0f172a', '#38bdf8', 11],
      [78, -68, 15, 29, 13, '#1e293b', '#10b981', 10],
      [-80, -12, 12, 24, 16, '#151e30', '#38bdf8', 9],
      [-80, 12, 12, 20, 14, '#1e293b', '#10b981', 7],
      [80, -12, 12, 25, 16, '#151e30', '#ffb800', 9],
      [80, 12, 12, 21, 14, '#1e293b', '#38bdf8', 8],
      [-31, 76, 16, 22, 12, '#0f172a', '#38bdf8', 8],
      [31, 76, 16, 24, 12, '#111827', '#ffb800', 9]
    ];
    for (const [bx, bz, bw, bh, bd, wall, trim, fl] of towers) {
      addSurroundingBuilding(parent, bw, bh, bd, wall, trim, bx, bz, fl, 0x67e8f9, true);
    }
    addBox(parent, 200, 1.0, 2.2, '#1e293b', 0, 9.5, -58, { castShadow: false });
    addBox(parent, 200, 0.25, 2.3, '#38bdf8', 0, 10.5, -58, { castShadow: false });
    addBox(parent, 24, 1.7, 1.8, '#f8fafc', 12, 10.8, -58, { castShadow: false });
    for (const px of [-76, -60, -34, 0, 34, 60, 76]) {
      addBox(parent, 1.2, 9.5, 1.2, '#334155', px, 0, -58, { castShadow: false });
    }
    addSignBoard(parent, L('ДЕЛОВОЙ ЦЕНТР', 'DOWNTOWN CORE'), 6.4, 0.78, '#090d16', '#38bdf8', -31, 13.5, 69.5, 0, { renderer });
  } else {
    addBox(parent, 210, 0.1, 15.0, '#1e2430', 0, 0.02, -70, { castShadow: false });
    for (let rx = -92; rx <= 92; rx += 7.5) {
      addGroundPlane(parent, 3.8, 0.35, '#f8fafc', rx, 0.13, -70);
    }
    for (const lz of [-76.8, -63.2]) {
      addGroundPlane(parent, 205, 0.25, '#38bdf8', 0, 0.13, lz);
    }
    addPassengerJet3D(parent, -34, -70, 0.15, '#0284c7');
    addPassengerJet3D(parent, 36, -70, -0.25, '#ef4444');
    addBox(parent, 4.2, 24, 4.2, '#e2e8f0', -76, 0.06, -58, { castShadow: false });
    addBox(parent, 7.6, 3.4, 7.6, '#0284c7', -76, 24, -58, { castShadow: false });
    addSurroundingBuilding(parent, 22, 12, 14, '#e2e8f0', '#38bdf8', 84, -58, 4, 0xbae6fd, true);
    const sky = [
      [-80, -12, 12, 26, 16, '#151e30', '#38bdf8', 9],
      [-80, 12, 12, 20, 14, '#1e293b', '#10b981', 7],
      [80, -12, 12, 28, 16, '#151e30', '#ffb800', 10],
      [80, 12, 12, 22, 14, '#1e293b', '#38bdf8', 8],
      [-31, 76, 16, 22, 12, '#0f172a', '#38bdf8', 8],
      [31, 76, 16, 24, 12, '#111827', '#ffb800', 9]
    ];
    for (const [bx, bz, bw, bh, bd, wall, trim, fl] of sky) {
      addSurroundingBuilding(parent, bw, bh, bd, wall, trim, bx, bz, fl, 0x67e8f9, true);
    }
    addSignBoard(parent, L('АЭРОПОРТ VIP', 'SKYPORT AERO-VIP'), 7.2, 0.85, '#090d16', '#38bdf8', 84, 13.5, -49.5, 0, { renderer });
  }
}

function rebuildStaticEnvironment() {
  if (!scene) return;
  if (worldStaticGroup) {
    scene.remove(worldStaticGroup);
    disposeObject3D(worldStaticGroup);
  }
  lampBulbs.length = 0;
  staticNightGlowMeshes.length = 0;
  trafficLightSignals.length = 0;
  animatedWaterTextures.length = 0;

  worldStaticGroup = new THREE.Group();
  const state = getState();
  const cityCfg = getCurrentCityConfig();
  const lay = cityCfg.layout;
  const parkName = (getCurrentPark()?.name || 'TAXI DISPATCH').toUpperCase();

  // 1. Просторное покрытие основного комплекса (60.4 x 34.6)
  const yardEdgeHex = cityCfg.tier <= 1 ? '#856d42' : cityCfg.tier >= 5 ? '#38bdf8' : '#ffb800';
  const yardFillHex = cityCfg.tier <= 1 ? '#454a54' : cityCfg.tier === 2 ? '#3f444f' : cityCfg.tier >= 5 ? '#2c3645' : '#3a414c';
  addBox(worldStaticGroup, 60.8, 0.06, 35.0, yardEdgeHex, 0, 0, -3.2, { castShadow: false });
  addBox(worldStaticGroup, 60.0, 0.07, 34.2, yardFillHex, 0, 0, -3.2, { castShadow: false });

  // 2. Широкое шоссе до самого горизонта на Z = 28.0 и въезды/выезды в комплекс (чистый слоёный Y без z-fighting)
  const streetsLvl = lay.streetsLevel || 1;
  const afX = lay.acrossFuelX ?? 18.0;
  const fuelRight = afX > 0;
  const ambX1 = fuelRight ? -24.0 : 24.0;
  const ambX2 = fuelRight ? 38.5 : -38.5;
  const leftGate = Math.min(lay.entryX, lay.exitX);
  const rightGate = Math.max(lay.entryX, lay.exitX);

  addBox(worldStaticGroup, 480, 0.080, 9.6, cityCfg.tier <= 1 ? '#3c424d' : '#343b47', 0, 0, 28.0, { castShadow: false });
  addBox(worldStaticGroup, 5.2, 0.079, 9.4, '#363d48', lay.entryX, 0, 18.5, { castShadow: false });
  addBox(worldStaticGroup, 5.2, 0.079, 9.4, '#363d48', lay.exitX, 0, 18.5, { castShadow: false });

  // Съезды через дорогу к участку большой АЗС — строго перпендикулярно и вплотную к бордюру Z = 32.8
  addBox(worldStaticGroup, 4.2, 0.079, 4.0, '#4c5563', afX - 5.6, 0, 34.8, { castShadow: false });
  addBox(worldStaticGroup, 4.2, 0.079, 4.0, '#4c5563', afX + 5.6, 0, 34.8, { castShadow: false });
  addRoadArrow(worldStaticGroup, afX - 5.6, 34.7, Math.PI, '#22c58b', 0.080);
  addRoadArrow(worldStaticGroup, afX + 5.6, 34.7, 0, '#f5b82e', 0.080);

  const hwyDashGaps = [];
  if (streetsLvl >= 2) hwyDashGaps.push([-54.8, -44.2]);
  if (streetsLvl >= 3) hwyDashGaps.push([44.2, 54.8]);
  for (let rx = -210; rx <= 210; rx += 6.0) {
    if (isInGaps(rx, 1.5, hwyDashGaps)) continue;
    addGroundPlane(worldStaticGroup, 2.8, 0.22, '#e2e8f0', rx, 0.090, 28.0);
  }

  // Сегментированные краевые линии шоссе с разрывами на всех перекрёстках, КПП, заправках и магазинах
  const builtRoadsideGaps = [];
  for (const sid of getCityLotIds(cityCfg)) {
    const sc = getSlotConfig(sid, cityCfg);
    if (!sc || sc.slotType !== 'roadside') continue;
    const zId = state.buildSlots?.[sid]?.buildingId;
    if (zId && (state.zones?.[zId]?.level || 0) >= 1) {
      builtRoadsideGaps.push([sc.x - 3.0, sc.x + 3.0]);
    }
  }
  const northEdgeGaps = [
    [leftGate - 2.8, leftGate + 2.8],
    [rightGate - 2.8, rightGate + 2.8],
    ...builtRoadsideGaps
  ];
  if (streetsLvl >= 2) northEdgeGaps.push([-54.2, -45.2]);
  if (streetsLvl >= 3) northEdgeGaps.push([45.2, 54.2]);
  addSegmentedLine(worldStaticGroup, 'x', 24.0, -230, 230, 0.14, cityCfg.tier >= 5 ? '#38bdf8' : '#ffb800', 0.088, northEdgeGaps);

  const southEdgeGaps = [
    [afX - 8.1, afX - 3.1],
    [afX + 3.1, afX + 8.1],
    [ambX1 - 3.0, ambX1 + 3.0],
    [ambX2 - 3.0, ambX2 + 3.0]
  ];
  if (streetsLvl >= 4) southEdgeGaps.push([-54.2, -45.2]);
  else if (streetsLvl >= 2) southEdgeGaps.push([-54.0, -51.0]);
  if (streetsLvl >= 4) southEdgeGaps.push([45.2, 54.2]);
  else if (streetsLvl >= 3) southEdgeGaps.push([51.0, 54.0]);
  addSegmentedLine(worldStaticGroup, 'x', 32.0, -230, 230, 0.14, '#cbd5e1', 0.088, southEdgeGaps);

  // Дорожные стрелки на въезде и выезде комплекса
  addRoadArrow(worldStaticGroup, lay.entryX, 18.5, 0, '#ffb800');
  addRoadArrow(worldStaticGroup, lay.entryX, lay.laneZ + 2.2, 0, '#ffb800');
  addRoadArrow(worldStaticGroup, lay.exitX, lay.laneZ + 2.2, Math.PI, '#ffb800');
  addRoadArrow(worldStaticGroup, lay.exitX, 18.5, Math.PI, '#ffb800');

  // 3. КПП таксопарка со шлагбаумом и вывеской парка + ночная подсветка КПП
  const gateX = lay.kpp.x;
  const gateZ = lay.kpp.z;
  const glbKpp = cloneEnvGlb('kpp_booth', { scale: 1.05, baseY: 0.08, castShadow: true });
  if (glbKpp) {
    glbKpp.position.set(gateX, 0, gateZ);
    worldStaticGroup.add(glbKpp);
  } else {
    addBox(worldStaticGroup, 3.2, 2.5, 2.3, cityCfg.tier <= 1 ? '#3b3732' : '#181b22', gateX, 0.08, gateZ);
    addBox(worldStaticGroup, 3.55, 0.34, 2.65, yardEdgeHex, gateX, 2.58, gateZ);
    addBox(worldStaticGroup, 2.1, 1.0, 0.08, '#38bdf8', gateX, 1.15, gateZ + 1.16, { castShadow: false });
  }
  addSignBoard(worldStaticGroup, parkName, 4.2, 0.62, '#14161b', '#ffb800', gateX, 2.95, gateZ + 1.4, 0, { renderer });
  addGroundLightPool(worldStaticGroup, gateX, gateZ + 2.4, 4.4, 0x38bdf8, 0.32, 0.114);
  addGroundLightPool(worldStaticGroup, gateX, gateZ - 2.4, 3.8, 0xffe58f, 0.28, 0.114);

  const bX = lay.barrierX;
  const armSign = lay.entryX < bX ? -1 : 1;
  addBox(worldStaticGroup, 0.4, 1.2, 0.4, '#ffb800', bX, 0.08, 14.4);
  barrierArmPivot = new THREE.Group();
  barrierArmPivot.position.set(bX, 1.15, 14.4);
  addBox(barrierArmPivot, 4.2, 0.14, 0.14, '#181b22', armSign * 2.1, -0.07, 0, { castShadow: false });
  addBox(barrierArmPivot, 0.85, 0.15, 0.15, '#ffb800', armSign * 1.0, -0.07, 0, { castShadow: false });
  addBox(barrierArmPivot, 0.85, 0.15, 0.15, '#ffb800', armSign * 3.0, -0.07, 0, { castShadow: false });
  worldStaticGroup.add(barrierArmPivot);

  // 4. Автобусная остановка строго за южным тротуаром (Z >= 35.0, дерево вынесено за край навеса)
  const stopX = fuelRight ? -3.2 : 3.2;
  addBox(worldStaticGroup, 13.5, 0.12, 4.4, cityCfg.tier <= 1 ? '#57534e' : '#475569', stopX, 0.02, 37.2, { castShadow: false });
  addBox(worldStaticGroup, 5.6, 2.4, 0.14, cityCfg.tier <= 1 ? '#7c5333' : '#38bdf8', stopX, 0.14, 36.8);
  addBox(worldStaticGroup, 6.0, 0.24, 2.1, '#181b22', stopX, 2.54, 36.0);
  addBox(worldStaticGroup, 3.8, 0.45, 0.55, '#92400e', stopX, 0.14, 36.3);
  addUrbanTree(worldStaticGroup, stopX - 7.8, 36.8, 0.95, state.gameTime.seasonIndex);
  addGroundLightPool(worldStaticGroup, stopX, 35.4, 4.6, 0xffe58f, 0.34, 0.114);

  // 5. Мачты освещения по территории комплекса и вдоль трассы (строго вне проезжих частей, выездов и зазывал)
  const lampHex = cityCfg.tier >= 5 ? 0xbae6fd : 0xffe58f;
  const poleHex = cityCfg.tier <= 1 ? '#4b453f' : '#1e222b';
  const inflXs = ['slot_infl_west', 'slot_infl_east']
    .map((id) => getSlotConfig(id, cityCfg))
    .filter(Boolean)
    .map((sc) => [sc.x - 1.6, sc.x + 1.6]);
  const frontBlockedX = [
    [leftGate - 3.1, leftGate + 3.1],
    [rightGate - 3.1, rightGate + 3.1],
    ...builtRoadsideGaps.map(([a, b]) => [a - 0.5, b + 0.5]),
    ...inflXs
  ];
  const lampPositions = [
    [-28.5, -2.5, Math.PI / 2], [28.5, -2.5, -Math.PI / 2],
    [-28.5, -19.6, 0], [28.5, -19.6, 0]
  ];
  for (const fx of [leftGate - 3.3, rightGate + 3.3, -35.5, 35.5]) {
    if (!isInGaps(fx, 0.5, frontBlockedX)) {
      lampPositions.push([fx, 21.6, 0]);
    }
  }
  for (const [lx, lz, lyaw] of lampPositions) {
    addLampPost(worldStaticGroup, lx, lz, lyaw, { warmHex: lampHex, poleHex });
  }

  // 5b. Отдельная просторная Курилка (-19.2, 12.0), WC (-26.2, 12.2) и Восточная зона отдыха (+20.0, 12.0) строго внутри забора
  const laneZ = lay.laneZ || 7.2;
  const smX = SMOKING_AREA_CENTER.x;
  const smZ = SMOKING_AREA_CENTER.z;
  addGroundPlane(worldStaticGroup, 6.6, 2.8, '#334155', smX, 0.094, smZ);
  addGroundPlane(worldStaticGroup, 1.8, Math.max(1.2, smZ - laneZ - 1.2), '#334155', smX, 0.092, (smZ + laneZ) * 0.5);
  for (const [px, pz] of [[-3.0, -1.1], [3.0, -1.1], [-3.0, 1.1], [3.0, 1.1]]) {
    addBox(worldStaticGroup, 0.16, 2.35, 0.16, '#475569', smX + px, 0.08, smZ + pz);
  }
  addBox(worldStaticGroup, 6.4, 0.16, 2.6, '#78350f', smX, 2.38, smZ, { snow: true });
  addBox(worldStaticGroup, 4.4, 0.42, 0.48, '#92400e', smX, 0.12, smZ - 0.1, { castShadow: false });
  addBox(worldStaticGroup, 0.34, 0.85, 0.34, '#1e293b', smX + 2.55, 0.12, smZ + 0.45, { castShadow: false });
  addBox(worldStaticGroup, 0.24, 0.08, 0.24, '#f97316', smX + 2.55, 0.98, smZ + 0.45, { castShadow: false });
  addSignBoard(worldStaticGroup, L('ЗОНА ОТДЫХА', 'BREAK PATIO'), 2.8, 0.44, '#0f172a', '#fbbf24', smX, 2.52, smZ + 1.32, 0, { renderer, attachDepth: 0.16 });
  addGroundLightPool(worldStaticGroup, smX, smZ, 4.6, 0xfbbf24, 0.36, 0.114);

  const wcX = WC_CABIN_CENTER.x;
  const wcZ = WC_CABIN_CENTER.z;
  addGroundPlane(worldStaticGroup, 3.2, 2.4, '#334155', wcX, 0.094, wcZ);
  addGroundPlane(worldStaticGroup, 1.5, Math.max(1.2, wcZ - laneZ - 1.2), '#334155', wcX, 0.092, (wcZ + laneZ) * 0.5);
  addBox(worldStaticGroup, 1.9, 2.25, 1.7, '#f8fafc', wcX, 0.12, wcZ);
  addBox(worldStaticGroup, 2.04, 0.22, 1.84, '#0284c7', wcX, 2.36, wcZ, { snow: true });
  addBox(worldStaticGroup, 0.85, 1.75, 0.1, '#0284c7', wcX, 0.14, wcZ - 0.85, { castShadow: false });
  addSignBoard(worldStaticGroup, 'WC', 1.2, 0.4, '#082f49', '#38bdf8', wcX, 2.75, wcZ - 0.88, Math.PI, { renderer });

  const rsX = EAST_REST_CENTER.x;
  const rsZ = EAST_REST_CENTER.z;
  addGroundPlane(worldStaticGroup, 6.4, 2.6, '#334155', rsX, 0.094, rsZ);
  addGroundPlane(worldStaticGroup, 1.8, Math.max(1.2, rsZ - laneZ - 1.2), '#334155', rsX, 0.092, (rsZ + laneZ) * 0.5);
  addStreetBench(worldStaticGroup, rsX - 1.4, rsZ + 0.45, Math.PI, '#92400e');
  addStreetBench(worldStaticGroup, rsX + 1.4, rsZ + 0.45, Math.PI, '#92400e');
  addGroundLightPool(worldStaticGroup, rsX, rsZ, 4.2, 0xffe58f, 0.30, 0.114);

  // 5c. Отдельная стоянка для сломанных машин (очередь на СТО без коллизий в других авто)
  const bLot = getBrokenCarLotLayout(cityCfg);
  if (bLot) {
    const aisleX = bLot.x < 0 ? -14.0 : 14.0;
    const connLen = Math.max(0.8, Math.abs(bLot.x - aisleX) - bLot.w * 0.5 + 1.4);
    const connMidX = bLot.x < 0 ? (aisleX - connLen * 0.5) : (aisleX + connLen * 0.5);
    addGroundPlane(worldStaticGroup, connLen, 3.2, '#333a45', connMidX, 0.089, bLot.z);
    addBox(worldStaticGroup, bLot.w, 0.08, bLot.d, '#2e3540', bLot.x, 0.06, bLot.z, { castShadow: false });
    addGroundPlane(worldStaticGroup, bLot.w - 0.15, 0.14, '#f59e0b', bLot.x, 0.095, bLot.z - bLot.d * 0.5 + 0.12);
    addGroundPlane(worldStaticGroup, bLot.w - 0.15, 0.14, '#f59e0b', bLot.x, 0.095, bLot.z + bLot.d * 0.5 - 0.12);
    for (let s = 0; s < bLot.spots.length; s += 1) {
      const sp = bLot.spots[s];
      addGroundPlane(worldStaticGroup, 0.08, bLot.d - 0.7, '#94a3b8', sp.x - 1.15, 0.096, sp.z);
      addGroundPlane(worldStaticGroup, 0.08, bLot.d - 0.7, '#94a3b8', sp.x + 1.15, 0.096, sp.z);
      addBox(worldStaticGroup, 0.24, 0.38, 0.24, '#f97316', sp.x - 1.05, 0.1, bLot.z + (bLot.yaw === 0 ? -bLot.d * 0.42 : bLot.d * 0.42), { castShadow: false });
    }
    const signZ = bLot.z + (bLot.yaw === 0 ? -bLot.d * 0.5 - 0.35 : bLot.d * 0.5 + 0.35);
    addBox(worldStaticGroup, 0.16, 2.5, 0.16, '#475569', bLot.x, 0.08, signZ);
    addSignBoard(worldStaticGroup, L('ОЧЕРЕДЬ СТО', 'REPAIR QUEUE'), 4.6, 0.54, '#14161b', '#ef4444', bLot.x, 2.7, signZ, 0, { renderer });
    addGroundLightPool(worldStaticGroup, bLot.x, bLot.z, 5.2, 0xf87171, 0.24, 0.114);
  }

  // Пешеходный тротуар вдоль южной границы основного двора (соединяет Курилку, WC, КПП и Зону отдыха)
  const yardSidewalkZ = Math.min(10.55, laneZ + 2.35);
  addGroundPlane(worldStaticGroup, 54.4, 1.5, '#334155', 0, 0.091, yardSidewalkZ);

  // Подсветка базовых сервисных зон
  for (const [cid, cHex] of [['fuel_station', 0x34d399], ['car_wash', 0x38bdf8], ['workshop', 0xfbbf24]]) {
    const cp = lay.core?.[cid];
    if (cp) addGroundLightPool(worldStaticGroup, cp.x, cp.z, 6.2, cHex, 0.28, 0.114);
  }

  courtyardBreakSpots.smoke = { x: smX, z: smZ };
  courtyardBreakSpots.restroom = { x: wcX, z: 10.9 };
  courtyardBreakSpots.lunchFallback = { x: rsX, z: 11.45 };

  // 6. Окружение выбранного города/местности и сетка городских улиц мини-города
  const stRoadHex = cityCfg.tier >= 5 ? '#2b3444' : '#353c48';
  const stDashHex = cityCfg.tier >= 5 ? '#38bdf8' : '#e2e8f0';
  const nsDashGaps = [[-44.6, -34.6], [20.6, 36.0]];
  if (streetsLvl >= 4) nsDashGaps.push([47.6, 57.6]);
  if (cityCfg.biome === 'industrial') nsDashGaps.push([-60.5, -55.5]);

  if (streetsLvl >= 2) {
    // Северная улица (z = -38.5) до горизонта
    addBox(worldStaticGroup, 480, 0.076, 5.8, stRoadHex, 0, 0, -38.5, { castShadow: false });
    for (let rx = -210; rx <= 210; rx += 6.5) {
      if (isInGaps(rx, 1.4, hwyDashGaps)) continue;
      addGroundPlane(worldStaticGroup, 2.6, 0.18, stDashHex, rx, 0.088, -38.5);
    }
    // Западный проспект (x = -48.5) до горизонта (в Аэропорту не пересекает северную ВПП z=-70)
    const westStartZ = cityCfg.biome === 'airport' ? -56 : -180;
    const westEndZ = streetsLvl >= 4 ? 180 : 32;
    const westLen = westEndZ - westStartZ;
    addBox(worldStaticGroup, 5.8, 0.078, westLen, stRoadHex, -48.5, 0, (westStartZ + westEndZ) * 0.5, { castShadow: false });
    for (let rz = westStartZ + 10; rz <= westEndZ - 4; rz += 6.5) {
      if (isInGaps(rz, 1.3, nsDashGaps)) continue;
      addGroundPlane(worldStaticGroup, 0.18, 2.4, stDashHex, -48.5, 0.088, rz);
    }
  }
  if (streetsLvl >= 3) {
    // Восточный проспект (x = 48.5) до горизонта (в Аэропорту не пересекает северную ВПП z=-70)
    const eastStartZ = cityCfg.biome === 'airport' ? -56 : -180;
    const eastEndZ = streetsLvl >= 4 ? 180 : 32;
    const eastLen = eastEndZ - eastStartZ;
    addBox(worldStaticGroup, 5.8, 0.078, eastLen, stRoadHex, 48.5, 0, (eastStartZ + eastEndZ) * 0.5, { castShadow: false });
    for (let rz = eastStartZ + 10; rz <= eastEndZ - 4; rz += 6.5) {
      if (isInGaps(rz, 1.3, nsDashGaps)) continue;
      addGroundPlane(worldStaticGroup, 0.18, 2.4, stDashHex, 48.5, 0.088, rz);
    }
  }
  if (streetsLvl >= 4) {
    // Южный проспект/бульвар (z = 51.5) до горизонта
    addBox(worldStaticGroup, 480, 0.076, 5.8, stRoadHex, 0, 0, 51.5, { castShadow: false });
    for (let rx = -210; rx <= 210; rx += 6.5) {
      if (isInGaps(rx, 1.4, hwyDashGaps)) continue;
      addGroundPlane(worldStaticGroup, 2.6, 0.18, stDashHex, rx, 0.088, 51.5);
    }
  }

  buildBiomeSurroundings(worldStaticGroup, cityCfg, state.gameTime.seasonIndex, state);
  lastStreetCutoutSig = computeStreetCutoutSignature(state, cityCfg);
  rebuildCityLifeActors(cityCfg, Boolean(state.settings?.lowGraphics));

  // Позиционируем 3 лёгких динамических источника света под ночной режим
  if (yardHubLight) yardHubLight.position.set(gateX, 4.5, gateZ - 2.5);
  if (serviceBayLight) {
    const fc = lay.core?.fuel_station || { x: -19, z: -6 };
    serviceBayLight.position.set(fc.x, 4.8, fc.z + 2);
  }
  if (smokingZoneLight) smokingZoneLight.position.set(smX, 3.8, smZ);

  const staticDynSet = new Set([
    ...(barrierArmPivot ? [barrierArmPivot] : []),
    ...lampBulbs,
    ...staticNightGlowMeshes,
    ...trafficLightSignals.flatMap((s) => [s.red, s.amber, s.green])
  ]);
  optimizeStaticGroup(worldStaticGroup, staticDynSet);

  const isNightInit = getSkyLightingState(state.gameTime.minuteOfDay, state.gameTime.seasonIndex).streetLights;
  for (const bulb of lampBulbs) bulb.visible = isNightInit;
  for (const glow of staticNightGlowMeshes) glow.visible = isNightInit;

  scene.add(worldStaticGroup);
  lastStreetLightsState = null;
  lastShadowKey = '';
  shadowNeedsUpdate = true;
  sceneDirty = true;
}

function addInternalRoadStrip(parent, x1, z1, x2, z2, width = 3.8, roadHex = '#4c5563', curbHex = '#64748b', dashed = true) {
  const isHoriz = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
  // Distinct non-coplanar Y layers prevent Z-fighting / black horizontal seam at laneZ intersections
  const roadY = isHoriz ? 0.088 : 0.085;
  const curbY = isHoriz ? 0.081 : 0.079;
  if (isHoriz) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const len = Math.max(0.5, maxX - minX);
    const cx = (minX + maxX) * 0.5;
    const cz = (z1 + z2) * 0.5;
    addGroundPlane(parent, len + 0.4, width + 0.36, curbHex, cx, curbY, cz);
    addGroundPlane(parent, len, width, roadHex, cx, roadY, cz);
    if (dashed && len >= 5.0) {
      for (let dx = minX + 1.8; dx <= maxX - 1.8; dx += 3.6) {
        addGroundPlane(parent, 1.4, 0.12, '#eab308', dx, 0.095, cz);
      }
    }
  } else {
    const minZ = Math.min(z1, z2);
    const maxZ = Math.max(z1, z2);
    const len = Math.max(0.5, maxZ - minZ);
    const cx = (x1 + x2) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    addGroundPlane(parent, width + 0.36, len + 0.4, curbHex, cx, curbY, cz);
    addGroundPlane(parent, width, len, roadHex, cx, roadY, cz);
    if (dashed && len >= 5.0) {
      for (let dz = minZ + 1.8; dz <= maxZ - 1.8; dz += 3.6) {
        addGroundPlane(parent, 0.12, 1.4, '#eab308', cx, 0.095, dz);
      }
    }
  }
}

// Внутренняя дорожная сеть, объединяющая все здания таксопарка в единый комплекс
function buildCompoundRoadNetwork(parent, state, cityCfg) {
  const lay = cityCfg.layout;
  const roadHex = cityCfg.tier >= 5 ? '#2b3444' : '#4c5563';
  const curbHex = cityCfg.tier <= 1 ? '#57534e' : cityCfg.tier >= 5 ? '#38bdf8' : '#475569';
  const laneZ = lay.laneZ || 7.2;

  // Главная поперечная магистраль двора и подъезды к воротам
  addInternalRoadStrip(parent, -27.2, laneZ, 27.2, laneZ, 4.1, roadHex, curbHex, false);
  addInternalRoadStrip(parent, lay.entryX, laneZ, lay.entryX, 14.2, 4.2, roadHex, curbHex, false);
  addInternalRoadStrip(parent, lay.exitX, laneZ, lay.exitX, 14.2, 4.2, roadHex, curbHex, false);

  // Жёлтая пунктирная осевая магистрали двора (с разрывами у КПП-зебры, въезда, выезда и продольных проездов)
  const kppX = lay.kpp?.x ?? 0;
  for (let dx = -25.4; dx <= 25.4; dx += 3.6) {
    if (
      Math.abs(dx - kppX) < 1.8 ||
      Math.abs(dx - lay.entryX) < 2.2 ||
      Math.abs(dx - lay.exitX) < 2.2 ||
      Math.abs(dx + 14.0) < 1.9 ||
      Math.abs(dx - 14.0) < 1.9
    ) {
      continue;
    }
    addGroundPlane(parent, 1.4, 0.12, '#eab308', dx, 0.091, laneZ);
  }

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

  // Чёткая зебра пешеходного перехода прямо по проезду двора напротив КПП
  for (const dz of [-1.4, -0.7, 0.0, 0.7, 1.4]) {
    addGroundPlane(parent, 1.8, 0.34, '#e2e8f0', kppX, 0.093, laneZ + dz);
  }

  // Дороги к открытым/купленным дворовым участкам
  const ownedLots = new Set(getCityLotIds(cityCfg).filter((sid) => isSlotOwned(sid) || state.buildSlots?.[sid]?.buildingId));
  const hasNorthAny = ['slot_nc_1', 'slot_nc_2', 'slot_nc_3'].some((sid) => ownedLots.has(sid));
  if (hasNorthAny) {
    addInternalRoadStrip(parent, -14.0, -22.0, -14.0, -17.6, 3.6, roadHex, curbHex, false);
    addInternalRoadStrip(parent, 14.0, -22.0, 14.0, -17.6, 3.6, roadHex, curbHex, false);
    addInternalRoadStrip(parent, -16.5, -22.0, 16.5, -22.0, 3.6, roadHex, curbHex, true);
    for (const sid of ['slot_nc_1', 'slot_nc_2', 'slot_nc_3']) {
      if (!ownedLots.has(sid)) continue;
      const sc = getSlotConfig(sid, cityCfg);
      if (sc) addGroundPlane(parent, 3.2, 2.4, roadHex, sc.x, 0.085, -24.4);
    }
  }
  const hasWestAny = ['slot_wi_1', 'slot_wi_2', 'slot_wi_3'].some((sid) => ownedLots.has(sid));
  if (hasWestAny) {
    addInternalRoadStrip(parent, -32.6, laneZ, -27.2, laneZ, 3.6, roadHex, curbHex, false);
    addInternalRoadStrip(parent, -32.6, -18.0, -32.6, 8.0, 3.6, roadHex, curbHex, true);
    for (const sid of ['slot_wi_1', 'slot_wi_2', 'slot_wi_3']) {
      if (!ownedLots.has(sid)) continue;
      const sc = getSlotConfig(sid, cityCfg);
      if (sc) addGroundPlane(parent, 2.4, 3.2, roadHex, -35.2, 0.085, sc.z);
    }
  }
  const hasEastAny = ['slot_ei_1', 'slot_ei_2'].some((sid) => ownedLots.has(sid));
  if (hasEastAny) {
    addInternalRoadStrip(parent, 27.2, laneZ, 32.6, laneZ, 3.6, roadHex, curbHex, false);
    addInternalRoadStrip(parent, 32.6, -16.0, 32.6, 7.5, 3.6, roadHex, curbHex, true);
    for (const sid of ['slot_ei_1', 'slot_ei_2']) {
      if (!ownedLots.has(sid)) continue;
      const sc = getSlotConfig(sid, cityCfg);
      if (sc) addGroundPlane(parent, 2.4, 3.2, roadHex, 35.2, 0.085, sc.z);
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
  const lotIds = getCityLotIds(cityCfg);
  const ownedFn = (sid) => isSlotOwned(sid) || Boolean(state.buildSlots?.[sid]?.buildingId);
  const hasNorth = ['slot_nc_1', 'slot_nc_2', 'slot_nc_3'].some((sid) => lotIds.includes(sid) && ownedFn(sid));
  const hasWest = ['slot_wi_1', 'slot_wi_2', 'slot_wi_3'].some((sid) => lotIds.includes(sid) && ownedFn(sid));
  const hasEast = ['slot_ei_1', 'slot_ei_2'].some((sid) => lotIds.includes(sid) && ownedFn(sid));

  const baseW = -30.2;
  const baseE = 30.2;
  const baseN = -20.5;
  const frontZ = 13.8;

  const westOuterX = -44.8;
  const eastOuterX = 44.8;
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
  garageDoors.length = 0;
  zoneNightGlowMeshes.length = 0;
  for (const k of Object.keys(staffFigures)) delete staffFigures[k];

  dynamicZonesGroup = new THREE.Group();
  const state = getState();
  const cityCfg = getCurrentCityConfig();
  const ctx = { renderer, spinningBeacons, radarDishes, staffFigures, inflatableAnimators, garageDoors };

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

  // 4. Точечные участки текущей локации (от 4 на окраине до 16 по улицам мегаполиса)
  for (const slotId of getCityLotIds(cityCfg)) {
    const slotCfg = getSlotConfig(slotId, cityCfg);
    const slotState = state.buildSlots?.[slotId];
    if (!slotCfg || !slotState) continue;

    const owned = isSlotOwned(slotId);
    const lotCost = getBuildSlotPurchaseCost(slotId);
    if (!slotState.buildingId) {
      buildEmptySlotPad(dynamicZonesGroup, slotCfg, clickablePickTargets, ctx, { owned, lotCost });
    } else {
      const zId = slotState.buildingId;
      const zObj = state.zones[zId];
      if (zObj && zObj.level >= 1) {
        const zCfg = CONFIG.ZONES[zId];
        const isWorkerAvail = zCfg?.staffRole ? getActiveShiftStatus(zCfg.staffRole).isAvailable : true;
        buildOptionalBuilding3D(dynamicZonesGroup, zId, zObj.level, slotCfg, isWorkerAvail, clickablePickTargets, ctx);
        const fx = Math.sin(slotCfg.yaw || 0);
        const fz = Math.cos(slotCfg.yaw || 0);
        const zGlowHex = zId === 'heli_vip_pad' ? 0x22d3ee : zId === 'ev_supercharger' ? 0x34d399 : 0xfde68a;
        addGroundLightPool(dynamicZonesGroup, slotCfg.x + fx * 2.2, slotCfg.z + fz * 2.2, 4.0, zGlowHex, 0.28, 0.116, zoneNightGlowMeshes);
      } else {
        addBox(dynamicZonesGroup, 6.4, 0.1, 5.4, '#262b33', slotCfg.x, 0, slotCfg.z, { castShadow: false });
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
      addGroundLightPool(dynamicZonesGroup, acrossSlotCfg.x, acrossSlotCfg.z - 2.0, 7.2, 0xfef08a, 0.34, 0.116, zoneNightGlowMeshes);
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
    ...garageDoors.map((gd) => gd.doorPivot),
    ...Object.values(staffFigures),
    ...clickablePickMeshes,
    ...zoneNightGlowMeshes
  ]);
  optimizeStaticGroup(dynamicZonesGroup, dynSet);

  const isZoneNightInit = getSkyLightingState(state.gameTime.minuteOfDay, state.gameTime.seasonIndex).streetLights;
  for (const glow of zoneNightGlowMeshes) glow.visible = isZoneNightInit;

  scene.add(dynamicZonesGroup);
  zonesDirty = false;
  lastStreetLightsState = null;
  cachedObstaclesKey = '';
  shadowNeedsUpdate = true;
  sceneDirty = true;
  markersForceUpdate = true;
}

function setVehicleLightsVisible(actor, frontOn, rearOn = false, lowGfx = false) {
  if (!actor) return;
  const sig = `${frontOn ? 1 : 0}${rearOn ? 1 : 0}${lowGfx ? 1 : 0}`;
  if (actor._lightsSig === sig) return;
  actor._lightsSig = sig;
  if (actor.headlights) {
    for (let i = 0; i < actor.headlights.length; i += 1) {
      actor.headlights[i].visible = frontOn;
    }
  }
  if (actor.headlightBeams) {
    const showBeam = frontOn && !lowGfx;
    for (let i = 0; i < actor.headlightBeams.length; i += 1) {
      actor.headlightBeams[i].visible = showBeam;
    }
  }
  if (actor.taillightGlows) {
    const showTail = rearOn && !lowGfx;
    for (let i = 0; i < actor.taillightGlows.length; i += 1) {
      actor.taillightGlows[i].visible = showTail;
    }
  }
}

function createSupplyTruckGroup(isTanker = true) {
  const g = new THREE.Group();
  const cab = addBox(g, 1.85, 1.65, 1.65, '#181b22', 0, 0.28, -2.0, { castShadow: false });
  addBox(g, 1.88, 0.26, 1.68, '#ffb800', 0, 0.65, -2.0, { castShadow: false });
  addBox(g, 1.65, 0.65, 0.1, '#38bdf8', 0, 1.15, -2.84, { castShadow: false });

  const shadowMesh = new THREE.Mesh(LIGHT_POOL_GEO, getVehicleShadowMat());
  shadowMesh.scale.set(2.55, 1, 7.6);
  shadowMesh.position.set(0, 0.054, -0.1);
  shadowMesh.renderOrder = 1;
  g.add(shadowMesh);

  const hMat = getBasicMat(0xffe58f);
  const h1 = addBox(g, 0.3, 0.16, 0.08, 0xffe58f, -0.62, 0.45, -2.84, { castShadow: false });
  h1.material = hMat;
  const h2 = addBox(g, 0.3, 0.16, 0.08, 0xffe58f, 0.62, 0.45, -2.84, { castShadow: false });
  h2.material = hMat;
  const beam = new THREE.Mesh(LIGHT_POOL_GEO, getAdditiveGlowMat(0xffe58f, 0.44, 'beam'));
  beam.scale.set(2.8, 1, 6.2);
  beam.position.set(0, 0.062, -5.9);
  beam.renderOrder = 2;
  beam.visible = false;
  g.add(beam);

  const tailGlow = new THREE.Mesh(LIGHT_POOL_GEO, getAdditiveGlowMat(0xef4444, 0.28, 'radial'));
  tailGlow.scale.set(2.2, 1, 1.8);
  tailGlow.position.set(0, 0.062, 3.35);
  tailGlow.renderOrder = 2;
  tailGlow.visible = false;
  g.add(tailGlow);

  if (isTanker) {
    const tank = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#e2e8f0'));
    tank.scale.set(0.92, 4.1, 0.92);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 1.28, 0.95);
    tank.castShadow = false;
    tank.receiveShadow = true;
    g.add(tank);
    addBox(g, 1.9, 0.22, 4.0, '#ffb800', 0, 1.22, 0.95, { castShadow: false });
  } else {
    addBox(g, 1.95, 2.05, 4.1, '#262b36', 0, 0.35, 0.95, { castShadow: false });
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
  return { group: g, cab, shadowMesh, wheels, headlights: [h1, h2], headlightBeams: [beam], taillightGlows: [tailGlow] };
}

function getPaintHexForCar(car) {
  if (isHelicopter(car)) return '#06b6d4';
  if (isElectricCar(car)) return '#10b981';
  if (car.class === 'business') return '#181b22';
  if (car.class === 'comfort') return '#f4f5f7';
  return '#ffb800';
}

function getHelipadParkingPose(state, heliIndex = 0) {
  const cityCfg = getCurrentCityConfig();
  const hz = state.zones?.heli_vip_pad;
  const lvl = Math.max(1, hz?.level || 1);
  const slotCfg = hz?.slotId ? getSlotConfig(hz.slotId, cityCfg) : null;
  const deckFloors = lvl >= 2 ? 2 : 1;
  const padY = 0.2 + deckFloors * 2.4 + 0.38;
  const offsets = [0, -2.1, 2.1];
  const offX = offsets[heliIndex % offsets.length] || 0;
  return {
    x: (slotCfg?.x || 0) + offX,
    y: padY,
    z: (slotCfg?.z || -16) - 0.3,
    yaw: slotCfg?.yaw || 0
  };
}

function angleDiff(a, b) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function lerpAngle(a, b, t) {
  return a + angleDiff(a, b) * clamp(t, 0, 1);
}

function pointInBox(px, pz, b, pad = 0.0) {
  return px >= b.minX - pad && px <= b.maxX + pad && pz >= b.minZ - pad && pz <= b.maxZ + pad;
}

export function getVehicleBuildingObstacles(state = getState(), cityCfg = getCurrentCityConfig()) {
  const list = [];
  const lay = cityCfg.layout;
  const parkZones = state?.zones || {};

  // 1. Core service complexes & canopy
  const dWash = getCoreDelta('car_wash', cityCfg);
  const washLvl = Math.max(1, parkZones.car_wash?.level || 1);
  if (lay.core?.car_wash) {
    list.push({
      zoneId: 'car_wash',
      minX: (washLvl === 1 ? 15.8 : washLvl >= 3 ? 19.8 - 4.0 : 18.1 - 2.4) + dWash.dx,
      maxX: (washLvl === 1 ? 23.2 : washLvl >= 3 ? 19.8 + 4.0 : 18.1 + 2.4) + dWash.dx,
      minZ: (washLvl === 1 ? -0.9 : -2.3) + dWash.dz,
      maxZ: (washLvl === 1 ? 2.8 : 4.25) + dWash.dz
    });
  }

  const dWs = getCoreDelta('workshop', cityCfg);
  if (lay.core?.workshop) {
    list.push({
      zoneId: 'workshop',
      minX: 13.85 + dWs.dx,
      maxX: 23.15 + dWs.dx,
      minZ: -14.25 + dWs.dz,
      maxZ: -7.95 + dWs.dz
    });
  }

  const dFuel = getCoreDelta('fuel_station', cityCfg);
  if (lay.core?.fuel_station) {
    // Solid operator booth & tank farm (drive-through pump lanes remain clear via fuel bay approach)
    list.push({
      zoneId: 'fuel_booth',
      minX: -24.1 + dFuel.dx,
      maxX: -20.6 + dFuel.dx,
      minZ: -4.3 + dFuel.dz,
      maxZ: -0.9 + dFuel.dz
    });
    list.push({
      zoneId: 'fuel_tanks',
      minX: -22.2 + dFuel.dx,
      maxX: -15.5 + dFuel.dx,
      minZ: -12.4 + dFuel.dz,
      maxZ: -8.7 + dFuel.dz
    });
    list.push({
      zoneId: 'fuel_pumps',
      minX: -20.8 + dFuel.dx,
      maxX: -15.6 + dFuel.dx,
      minZ: -5.1 + dFuel.dz,
      maxZ: -2.1 + dFuel.dz
    });
  }

  const dCanopy = getCoreDelta('parking_canopy', cityCfg);
  const canopyLvl = Math.max(1, parkZones.parking_canopy?.level || 1);
  if (lay.core?.parking_canopy) {
    const frontSpanW = canopyLvl === 1 ? 9.6 : canopyLvl <= 3 ? 17.8 : 21.4;
    const frontCenterX = canopyLvl === 1 ? -4.0 : 0.0;
    list.push({
      zoneId: 'parking_canopy',
      minX: frontCenterX - frontSpanW * 0.5 + dCanopy.dx,
      maxX: frontCenterX + frontSpanW * 0.5 + dCanopy.dx,
      minZ: (canopyLvl >= 3 ? -8.1 : -2.6) + dCanopy.dz,
      maxZ: 2.1 + dCanopy.dz
    });
  }

  const brokenLot = getBrokenCarLotLayout(cityCfg);
  if (brokenLot) {
    list.push({
      zoneId: 'broken_lot',
      minX: brokenLot.x - brokenLot.w * 0.5,
      maxX: brokenLot.x + brokenLot.w * 0.5,
      minZ: brokenLot.z - brokenLot.d * 0.5,
      maxZ: brokenLot.z + brokenLot.d * 0.5
    });
  }

  for (const sid of getCityLotIds(cityCfg)) {
    const sc = getSlotConfig(sid, cityCfg);
    const zId = state?.buildSlots?.[sid]?.buildingId;
    if (!sc || !zId || sc.slotType === 'street' || sc.slotType === 'roadside') continue;
    const zObj = parkZones[zId];
    if (!zObj || zObj.level < 1) continue;
    const cosY = Math.abs(Math.cos(sc.yaw || 0));
    const sinY = Math.abs(Math.sin(sc.yaw || 0));
    let lw = 3.6;
    let ld = 2.85;
    let zOff = 0;
    if (zId === 'tire_center') {
      const tcLvl = Math.max(1, zObj.level || 1);
      lw = (tcLvl >= 3 ? 9.0 : tcLvl === 2 ? 7.4 : 5.4) * 0.5 + 0.15;
      ld = 2.75;
      zOff = -0.65;
    }
    const wx = sc.x + zOff * Math.sin(sc.yaw || 0);
    const wz = sc.z + zOff * Math.cos(sc.yaw || 0);
    const hw = lw * cosY + ld * sinY;
    const hd = lw * sinY + ld * cosY;
    list.push({ zoneId: `${zId}:${sid}`, minX: wx - hw, maxX: wx + hw, minZ: wz - hd, maxZ: wz + hd });
  }
  return list;
}

function isVehicleSegmentClear(ax, az, bx, bz, obstacles, pad = 0.78) {
  for (let i = 0; i < obstacles.length; i += 1) {
    if (segmentCrossesObstacle(ax, az, bx, bz, obstacles[i], pad)) return false;
  }
  return true;
}

// Obstacle-aware yard road network router covering all 6 Western + 8 Main city layouts
export function buildYardWaypoints(fromX, fromZ, toX, toZ, finalYaw = null, state = getState(), cityCfg = getCurrentCityConfig()) {
  const lay = cityCfg.layout;
  const raw = [];
  const laneZ = lay.laneZ || 7.2;

  let startX = fromX;
  let startZ = fromZ;
  if (startZ < -25.0) {
    const aveX = startX >= 0 ? 49.9 : -47.1;
    raw.push({ x: startX, z: -37.2 });
    raw.push({ x: aveX, z: -37.2 });
    raw.push({ x: aveX, z: 26.0 });
    raw.push({ x: lay.entryX, z: 26.0 });
    raw.push({ x: lay.entryX, z: laneZ });
    startX = lay.entryX;
    startZ = laneZ;
  } else if (Math.abs(startX) > 36.0 && startZ <= 18.5) {
    const aveX = startX >= 0 ? 49.9 : -47.1;
    raw.push({ x: aveX, z: startZ });
    raw.push({ x: aveX, z: 26.0 });
    raw.push({ x: lay.entryX, z: 26.0 });
    raw.push({ x: lay.entryX, z: laneZ });
    startX = lay.entryX;
    startZ = laneZ;
  } else if (startZ > 18.5) {
    if (Math.abs(startX - lay.entryX) > 1.0 || startZ > 24.0) {
      raw.push({ x: lay.entryX, z: 26.0 });
    }
    raw.push({ x: lay.entryX, z: laneZ });
    startX = lay.entryX;
    startZ = laneZ;
  }

  if (Math.hypot(toX - startX, toZ - startZ) < 0.45) {
    raw.push({ x: toX, z: toZ, finalYaw });
    return raw;
  }

  const allObs = getVehicleBuildingObstacles(state, cityCfg);
  const endpointObs = allObs.filter((o) => !pointInBox(startX, startZ, o, 0.35) && !pointInBox(toX, toZ, o, 0.35));

  const dCanopy = getCoreDelta('parking_canopy', cityCfg);
  const canopyBackThresh = -3.0 + dCanopy.dz;
  const canopyObs = allObs.find((o) => o.zoneId === 'parking_canopy');
  const pushCanopyExitIfNeeded = (pt) => {
    if (!canopyObs || !pointInBox(pt.x, pt.z, canopyObs, 0.25)) return pt;
    if (pt.z < canopyBackThresh) {
      return { x: pt.x, z: Math.max(-17.8, canopyObs.minZ - 1.15) };
    }
    return { x: pt.x, z: Math.min(laneZ, canopyObs.maxZ + 1.05) };
  };

  const bLotObs = allObs.find((o) => o.zoneId === 'broken_lot');
  const pushBrokenLotBridge = (pt) => {
    if (!bLotObs || !pointInBox(pt.x, pt.z, bLotObs, 0.25)) return pt;
    const aisleX = pt.x < 0 ? -14.0 : 14.0;
    return { x: aisleX, z: clamp(pt.z, -18.0, laneZ) };
  };

  let sBridge = pushBrokenLotBridge(pushCanopyExitIfNeeded({ x: startX, z: startZ }));
  let gBridge = pushBrokenLotBridge(pushCanopyExitIfNeeded({ x: toX, z: toZ }));
  const sClearObs = allObs.filter((o) => !pointInBox(startX, startZ, o, 0.35));
  const gClearObs = allObs.filter((o) => !pointInBox(toX, toZ, o, 0.35));

  // Direct clear hop inside unobstructed open apron
  if (
    sBridge.x === startX && sBridge.z === startZ &&
    gBridge.x === toX && gBridge.z === toZ &&
    Math.hypot(toX - startX, toZ - startZ) < 11.0 &&
    isVehicleSegmentClear(startX, startZ, toX, toZ, endpointObs, 0.85)
  ) {
    raw.push({ x: toX, z: toZ, finalYaw });
    return raw;
  }

  const hasNorth = Math.min(startZ, toZ) < -18.5 ||
    ['slot_nc_1', 'slot_nc_2', 'slot_nc_3'].some((sid) => checkLotOwnedInState(sid, state, cityCfg));
  const hasWest = Math.min(startX, toX) < -28.0 ||
    ['slot_wi_1', 'slot_wi_2', 'slot_wi_3'].some((sid) => checkLotOwnedInState(sid, state, cityCfg));
  const hasEast = Math.max(startX, toX) > 28.0 ||
    ['slot_ei_1', 'slot_ei_2'].some((sid) => checkLotOwnedInState(sid, state, cityCfg));

  const nodes = [];
  const nodeMap = new Map();
  const adj = new Map();
  const addNode = (id, x, z) => {
    if (nodeMap.has(id)) return id;
    const n = { id, x, z };
    nodes.push(n);
    nodeMap.set(id, n);
    adj.set(id, []);
    return id;
  };
  const addEdge = (aId, bId) => {
    const a = nodeMap.get(aId);
    const b = nodeMap.get(bId);
    if (!a || !b) return;
    if (!isVehicleSegmentClear(a.x, a.z, b.x, b.z, allObs, 0.72)) return;
    const w = Math.hypot(b.x - a.x, b.z - a.z);
    if (!adj.get(aId).some((e) => e.to === bId)) adj.get(aId).push({ to: bId, w });
    if (!adj.get(bId).some((e) => e.to === aId)) adj.get(bId).push({ to: aId, w });
  };
  const chainRow = (prefix, xs, zVal) => {
    const uniq = [...new Set(xs.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);
    const ids = uniq.map((x, idx) => addNode(`${prefix}_${idx}`, x, zVal));
    for (let i = 0; i < ids.length - 1; i += 1) addEdge(ids[i], ids[i + 1]);
    return ids;
  };
  const chainCol = (prefix, xVal, zs) => {
    const uniq = [...new Set(zs.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);
    const ids = uniq.map((z, idx) => addNode(`${prefix}_${idx}`, xVal, z));
    for (let i = 0; i < ids.length - 1; i += 1) addEdge(ids[i], ids[i + 1]);
    return ids;
  };

  const laneXs = [-21.5, -14.0, -7.0, 0, 7.0, 14.0, 21.5, lay.entryX, lay.exitX];
  if (hasWest) laneXs.push(-33.2);
  if (hasEast) laneXs.push(33.2);
  chainRow('lane', laneXs, laneZ);

  const aisleZs = [-18.0, -13.0, -7.8, -5.4, -2.0, 2.2, 5.0, laneZ];
  if (hasNorth) aisleZs.push(-22.0);
  chainCol('aisleW', -14.0, aisleZs);
  chainCol('aisleE', 14.0, aisleZs);

  chainRow('topN', [-14.0, 0, 14.0], -18.0);
  if (hasNorth) {
    chainRow('northYard', [-14.0, -13.0, -10.35, -2.65, 0, 2.65, 10.35, 13.0, 14.0], -22.0);
    // Connect aisles to north road explicitly
    const nW = nodes.find((n) => Math.abs(n.x + 14.0) < 0.05 && Math.abs(n.z + 22.0) < 0.05);
    const nE = nodes.find((n) => Math.abs(n.x - 14.0) < 0.05 && Math.abs(n.z + 22.0) < 0.05);
    if (nW) for (const m of nodes) if (m.id.startsWith('northYard') && Math.abs(m.x - nW.x) < 0.05) addEdge(nW.id, m.id);
    if (nE) for (const m of nodes) if (m.id.startsWith('northYard') && Math.abs(m.x - nE.x) < 0.05) addEdge(nE.id, m.id);
  }
  if (hasWest) {
    chainCol('westInd', -33.2, [-19.2, -16.5, -13.85, -8.15, -5.5, -2.85, 2.85, 5.5, 8.15, laneZ]);
  }
  if (hasEast) {
    chainCol('eastInd', 33.2, [-15.85, -13.2, -10.55, -5.5, -0.85, 1.8, 4.45, laneZ]);
  }

  // Ensure intersecting road nodes at shared coordinates share edges even with distinct prefixes
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      if (Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z) < 0.15) {
        adj.get(nodes[i].id).push({ to: nodes[j].id, w: 0.01 });
        adj.get(nodes[j].id).push({ to: nodes[i].id, w: 0.01 });
      }
    }
  }

  const connectBridge = (epId, pt, clearObs) => {
    addNode(epId, pt.x, pt.z);
    // Add projection anchor nodes onto open lanes so approach points on wing buildings drop straight onto road axes
    const projCands = [
      { id: `${epId}_pLane`, x: pt.x, z: laneZ },
      { id: `${epId}_pW`, x: -14.0, z: pt.z },
      { id: `${epId}_pE`, x: 14.0, z: pt.z },
      ...(hasNorth ? [{ id: `${epId}_pN`, x: pt.x, z: -22.0 }] : []),
      ...(hasWest ? [{ id: `${epId}_pWI`, x: -33.2, z: pt.z }] : []),
      ...(hasEast ? [{ id: `${epId}_pEI`, x: 33.2, z: pt.z }] : [])
    ];
    for (const pc of projCands) {
      if (isVehicleSegmentClear(pt.x, pt.z, pc.x, pc.z, clearObs, 0.72)) {
        addNode(pc.id, pc.x, pc.z);
        const w = Math.hypot(pc.x - pt.x, pc.z - pt.z);
        adj.get(epId).push({ to: pc.id, w });
        adj.get(pc.id).push({ to: epId, w });
        for (const n of nodes) {
          if (n.id === epId || n.id === pc.id) continue;
          if (
            (Math.abs(n.x - pc.x) < 0.12 || Math.abs(n.z - pc.z) < 0.12) &&
            isVehicleSegmentClear(pc.x, pc.z, n.x, n.z, allObs, 0.72)
          ) {
            const nw = Math.hypot(n.x - pc.x, n.z - pc.z);
            adj.get(pc.id).push({ to: n.id, w: nw });
            adj.get(n.id).push({ to: pc.id, w: nw });
          }
        }
      }
    }
    const ranked = nodes
      .filter((n) => n.id !== epId)
      .map((n) => ({ n, d: Math.hypot(n.x - pt.x, n.z - pt.z) }))
      .sort((a, b) => a.d - b.d);
    let added = 0;
    for (const item of ranked) {
      if (isVehicleSegmentClear(pt.x, pt.z, item.n.x, item.n.z, clearObs, 0.72)) {
        adj.get(epId).push({ to: item.n.id, w: item.d });
        adj.get(item.n.id).push({ to: epId, w: item.d });
        added += 1;
        if (added >= 4) break;
      }
    }
    if (added === 0 && ranked.length > 0) {
      adj.get(epId).push({ to: ranked[0].n.id, w: ranked[0].d });
      adj.get(ranked[0].n.id).push({ to: epId, w: ranked[0].d });
    }
  };

  connectBridge('__s', sBridge, sClearObs);
  connectBridge('__g', gBridge, gClearObs);

  const dist = new Map([['__s', 0]]);
  const prev = new Map();
  const visited = new Set();
  while (true) {
    let cur = null;
    let bestD = Infinity;
    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < bestD) {
        bestD = d;
        cur = id;
      }
    }
    if (!cur || cur === '__g') break;
    visited.add(cur);
    for (const e of adj.get(cur) || []) {
      if (visited.has(e.to)) continue;
      const nd = bestD + e.w;
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd);
        prev.set(e.to, cur);
      }
    }
  }

  const route = [];
  let trace = '__g';
  while (trace && trace !== '__s') {
    route.push(trace);
    trace = prev.get(trace);
  }
  route.reverse();

  if (sBridge.x !== startX || sBridge.z !== startZ) {
    raw.push({ x: sBridge.x, z: sBridge.z });
  }
  if (route.length > 0 && route[route.length - 1] === '__g') {
    for (const id of route) {
      const pt = nodeMap.get(id);
      if (pt) raw.push({ x: pt.x, z: pt.z });
    }
  } else {
    raw.push({ x: gBridge.x, z: gBridge.z });
  }
  if (gBridge.x !== toX || gBridge.z !== toZ) {
    raw.push({ x: gBridge.x, z: gBridge.z });
  }
  raw.push({ x: toX, z: toZ, finalYaw });

  // Deduplicate near-identical points & remove collinear middle waypoints
  const dedup = [];
  for (const pt of raw) {
    const last = dedup[dedup.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.z - last.z) < 0.25) {
      dedup[dedup.length - 1] = pt;
    } else {
      dedup.push(pt);
    }
  }
  const clean = [];
  for (let i = 0; i < dedup.length; i += 1) {
    if (i === 0 || i === dedup.length - 1) {
      clean.push(dedup[i]);
      continue;
    }
    const p0 = clean[clean.length - 1];
    const p1 = dedup[i];
    const p2 = dedup[i + 1];
    const v1x = p1.x - p0.x;
    const v1z = p1.z - p0.z;
    const v2x = p2.x - p1.x;
    const v2z = p2.z - p1.z;
    const cross = Math.abs(v1x * v2z - v1z * v2x);
    const dot = v1x * v2x + v1z * v2z;
    if (cross < 0.12 && dot >= 0) continue;
    clean.push(p1);
  }
  if (clean.length > 0) clean[clean.length - 1].finalYaw = finalYaw;
  return clean;
}

const frameVehicles = [];
const frameCarById = new Map();

function setFrameVehicleAt(idx, id, x, z, fx, fz, speed, isParked, radius) {
  let rec = frameVehicles[idx];
  if (!rec) {
    rec = { id: '', x: 0, z: 0, fx: 0, fz: 0, speed: 0, isParked: false, radius: 1.5 };
    frameVehicles[idx] = rec;
  }
  rec.id = id;
  rec.x = x;
  rec.z = z;
  rec.fx = fx;
  rec.fz = fz;
  rec.speed = speed;
  rec.isParked = isParked;
  rec.radius = radius;
}

function rebuildFrameVehicles(state) {
  frameCarById.clear();
  if (state?.cars) {
    for (let i = 0; i < state.cars.length; i += 1) {
      frameCarById.set(state.cars[i].id, state.cars[i]);
    }
  }
  let count = 0;
  for (const [id, a] of taxiActors.entries()) {
    const car = frameCarById.get(id);
    if (isHelicopter(car) || a.isHeli || a.tripPhase === 'city_wait' || (car?.status === 'idle' && car?.inCity)) continue;
    const isParked = Boolean((!a.waypoints || a.waypoints.length === 0) && a.speed < 0.08);
    setFrameVehicleAt(count++, `taxi:${id}`, a.x, a.z, -Math.sin(a.yaw), -Math.cos(a.yaw), a.speed || 0, isParked, 1.55);
  }
  for (const [id, d] of deliveryActors.entries()) {
    if (!d.group?.visible) continue;
    const isParked = Boolean((!d.waypoints || d.waypoints.length === 0) && d.speed < 0.08);
    setFrameVehicleAt(count++, `deliv:${id}`, d.x, d.z, -Math.sin(d.yaw), -Math.cos(d.yaw), d.speed || 0, isParked, 2.05);
  }
  for (let i = 0; i < commercialVisitors.length; i += 1) {
    const v = commercialVisitors[i];
    if (!v._vid) v._vid = `vis:${Math.random().toString(36).slice(2, 8)}`;
    const isParked = Boolean(v.phase !== 'arriving' && v.phase !== 'departing');
    setFrameVehicleAt(count++, v._vid, v.x, v.z, -Math.sin(v.yaw), -Math.cos(v.yaw), v.speed || 0, isParked, 1.55);
  }
  for (let i = 0; i < ambientTraffic.length; i += 1) {
    const tv = ambientTraffic[i];
    setFrameVehicleAt(count++, `amb:${i}`, tv.x, tv.z + (tv.latOffset || 0), tv.dir > 0 ? 1 : -1, 0, tv.curSpeed ?? tv.speed, false, 1.6);
  }
  for (let i = 0; i < cityStreetTraffic.length; i += 1) {
    const ct = cityStreetTraffic[i];
    setFrameVehicleAt(count++, `citycar:${i}`, ct.x, ct.z, ct.fx, ct.fz, ct.curSpeed ?? ct.speed, false, 1.5);
  }
  frameVehicles.length = count;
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
    const disableSideSteer = Boolean(wp.isBayLeg || (isFinal && dist < 3.5));
    const avoid = computeTrafficAvoidance(
      actor.x,
      actor.z,
      curFx,
      curFz,
      vehicleId,
      !disableSideSteer,
      disableSideSteer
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
      const spin = (stepDist / 0.23) * (actor.wheelSpinSign || 1);
      for (const w of actor.wheels) w.rotation.x -= spin;
    }
    if (stepDist > 0.001) movedAny = true;
  }
  updateFrameVehicleEntry(vehicleId, actor.x, actor.z, actor.yaw, actor.speed, !actor.waypoints || actor.waypoints.length === 0);
  return movedAny;
}

function updateFleetActors(state, simDtSec, streetLightsOn, lowGfx = false) {
  const cityCfg = getCurrentCityConfig();
  const lay = cityCfg.layout;
  const cityBays = getParkingBaysForCity(cityCfg);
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

  const brokenQueueMap = getBrokenQueueSpotMap(state, cityCfg);
  let heliSlotCursor = 0;
  for (let i = 0; i < state.cars.length; i += 1) {
    const car = state.cars[i];
    const heli = isHelicopter(car);
    const heliIdx = heli ? heliSlotCursor++ : 0;
    const paint = getPaintHexForCar(car);
    const vKey = heli ? `heli|${car.modelKey || 'heli'}|${paint}|w${getCarWearTier(car)}|${car.isBroken ? 1 : 0}|g${hasCarGlb(car.modelKey) ? 1 : 0}` : getCarVisualKey(car, paint, true);
    const homeBay = cityBays[i % cityBays.length];
    let actor = taxiActors.get(car.id);

    if (!actor || actor.visualKey !== vKey) {
      if (heli) {
        const pad = getHelipadParkingPose(state, heliIdx);
        if (actor) {
          scene.remove(actor.group);
          disposeObject3D(actor.group);
        }
        const built = createDetailedHelicopterMesh(car, paint);
        built.bodyMesh.userData.carId = car.id;
        scene.add(built.group);
        sceneDirty = true;
        actor = {
          ...built,
          x: actor ? actor.x : pad.x,
          y: actor ? (actor.y ?? pad.y) : pad.y,
          z: actor ? actor.z : pad.z,
          yaw: actor ? actor.yaw : pad.yaw,
          pitch: actor ? (actor.pitch || 0) : 0,
          rotorSpeed: actor ? (actor.rotorSpeed || 0.8) : 0.8,
          speed: 0,
          goalKey: actor ? actor.goalKey : `heli_pad:${heliIdx}`,
          tripPhase: actor ? actor.tripPhase : 'none',
          waypoints: [],
          lastPaint: paint
        };
        taxiActors.set(car.id, actor);
      } else {
        const baySpawn =
          !actor &&
          (car.status === 'awaiting_manual' || car.status === 'in_service' || car.status === 'in_repair') &&
          car.serviceTask?.arrivedAtBay;
        const spots = baySpawn ? getServiceBaySpots(car.serviceTask.zoneId) : null;
        const baySpot = spots ? spots[(car.serviceTask.baySlotIndex || 0) % spots.length] : null;
        const brokenEntry = !baySpot ? brokenQueueMap.get(car.id) : null;
        const brokenSpot = brokenEntry ? brokenEntry.spot : null;
        const gateSpawn = !actor && !baySpot && !brokenSpot && car.parkedAtHomeBay === false && !car.inCity && car.status === 'idle';
        const prevX = actor ? actor.x : (baySpot ? baySpot.x : brokenSpot ? brokenSpot.x : gateSpawn ? lay.entryX : homeBay.x);
        const prevZ = actor ? actor.z : (baySpot ? baySpot.z : brokenSpot ? brokenSpot.z : gateSpawn ? lay.laneZ : homeBay.z);
        const prevYaw = actor ? actor.yaw : (baySpot ? baySpot.yaw : brokenSpot ? brokenSpot.yaw : gateSpawn ? Math.PI : homeBay.yaw);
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
          y: 0.08,
          z: prevZ,
          yaw: prevYaw,
          speed: 0,
          goalKey: baySpot ? `bay:${car.serviceTask.zoneId}:${(car.serviceTask.baySlotIndex || 0) % spots.length}` : brokenEntry ? `broken_lot:${brokenEntry.idx}` : '',
          bayExitPoint: baySpot?.approachX !== undefined ? { x: baySpot.approachX, z: baySpot.approachZ } : null,
          tripPhase: 'none',
          waypoints: [],
          lastPaint: paint
        };
        taxiActors.set(car.id, actor);
      }
    }

    if (heli) {
      const pad = getHelipadParkingPose(state, heliIdx);
      let targetRotor = car.status === 'idle' && !car.isBroken ? 1.2 : 0;
      let targetPitch = 0;

      if (car.status === 'on_trip') {
        car.parkedAtHomeBay = false;
        const trip = state.activeTrips.find((t) => t.carId === car.id);
        const remSec = trip ? Math.max(0, trip.durationSec - trip.elapsedSec) : 0;
        targetRotor = 22.0;

        if (actor.goalKey !== 'on_trip') {
          actor.goalKey = 'on_trip';
          actor.tripPhase = 'heli_takeoff';
          actor.group.visible = true;
        }

        if (actor.tripPhase === 'heli_takeoff') {
          actor.y += Math.min(16.5 - actor.y, 6.2 * simDtSec);
          if (actor.y >= 15.9) {
            actor.y = 16.5;
            actor.tripPhase = 'heli_outbound';
          }
        } else if (actor.tripPhase === 'heli_outbound') {
          targetPitch = 0.22;
          const outX = HORIZON_X + 12;
          const outZ = -18;
          const dx = outX - actor.x;
          const dz = outZ - actor.z;
          const dist = Math.hypot(dx, dz) || 1;
          const step = Math.min(dist, 28.0 * simDtSec);
          actor.x += (dx / dist) * step;
          actor.z += (dz / dist) * step;
          actor.y += (17.5 - actor.y) * (1 - Math.exp(-3 * Math.max(0.016, simDtSec)));
          actor.yaw = lerpAngle(actor.yaw, Math.atan2(-dx, -dz), 1 - Math.exp(-5 * simDtSec));

          if (trip && !trip.departedView && actor.x >= 52) {
            markTripDepartedView(trip.id);
          }
          if (actor.x >= HORIZON_X) {
            actor.tripPhase = 'city_wait';
            actor.group.visible = false;
            if (trip && !trip.departedView) markTripDepartedView(trip.id);
          }
        } else if (actor.tripPhase === 'city_wait') {
          actor.group.visible = false;
          if (remSec <= 6.2) {
            actor.tripPhase = 'heli_inbound';
            actor.x = -HORIZON_X;
            actor.y = 17.5;
            actor.z = -14;
            actor.yaw = Math.atan2(-(pad.x - actor.x), -(pad.z - actor.z));
            actor.group.visible = true;
          }
        } else if (actor.tripPhase === 'heli_inbound') {
          targetPitch = 0.20;
          const dx = pad.x - actor.x;
          const dz = pad.z - actor.z;
          const dist = Math.hypot(dx, dz);
          const step = Math.min(dist, 28.0 * simDtSec);
          if (dist > 0.4) {
            actor.x += (dx / dist) * step;
            actor.z += (dz / dist) * step;
            actor.yaw = lerpAngle(actor.yaw, Math.atan2(-dx, -dz), 1 - Math.exp(-6 * simDtSec));
          } else {
            actor.x = pad.x;
            actor.z = pad.z;
            actor.tripPhase = 'heli_landing';
          }
        } else if (actor.tripPhase === 'heli_landing') {
          targetPitch = 0;
          actor.yaw = lerpAngle(actor.yaw, pad.yaw, 1 - Math.exp(-6 * simDtSec));
          actor.y -= Math.min(actor.y - pad.y, 5.2 * simDtSec);
        }
      } else {
        if (actor.tripPhase === 'city_wait' || actor.tripPhase === 'heli_outbound') {
          actor.tripPhase = 'heli_inbound';
          actor.x = -HORIZON_X;
          actor.y = 17.5;
          actor.z = -14;
          actor.group.visible = true;
        }
        actor.goalKey = `heli_pad:${heliIdx}`;

        const dx = pad.x - actor.x;
        const dz = pad.z - actor.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          targetRotor = 20.0;
          targetPitch = 0.18;
          const step = Math.min(dist, 26.0 * simDtSec);
          actor.x += (dx / dist) * step;
          actor.z += (dz / dist) * step;
          actor.yaw = lerpAngle(actor.yaw, Math.atan2(-dx, -dz), 1 - Math.exp(-6 * simDtSec));
        } else {
          actor.x = pad.x;
          actor.z = pad.z;
          actor.yaw = lerpAngle(actor.yaw, pad.yaw, 1 - Math.exp(-8 * simDtSec));
          if (actor.y > pad.y + 0.05) {
            targetRotor = 18.0;
            actor.y -= Math.min(actor.y - pad.y, 5.2 * simDtSec);
          } else {
            actor.y = pad.y;
            actor.tripPhase = 'none';
          }
        }
      }

      actor.rotorSpeed = (actor.rotorSpeed || 0) + (targetRotor - (actor.rotorSpeed || 0)) * (1 - Math.exp(-3.5 * Math.max(0.016, simDtSec)));
      actor.pitch = (actor.pitch || 0) + (targetPitch - (actor.pitch || 0)) * (1 - Math.exp(-5.0 * Math.max(0.016, simDtSec)));
      if (simDtSec > 0) {
        if (actor.mainRotor) actor.mainRotor.rotation.y += simDtSec * actor.rotorSpeed;
        if (actor.tailRotor) actor.tailRotor.rotation.x += simDtSec * actor.rotorSpeed * 1.6;
      }

      car.parkedAtHomeBay = Boolean(car.status === 'idle' && !car.inCity && !car.serviceTask && Math.abs(actor.y - pad.y) <= 0.25);
      actor.group.position.set(actor.x, actor.y, actor.z);
      actor.group.rotation.set(actor.pitch || 0, actor.yaw, 0, 'YXZ');
      if (actor.shadowMesh) {
        const nearPad = Math.hypot(actor.x - pad.x, actor.z - pad.z) < 4.5;
        const groundY = nearPad ? pad.y : 0.08;
        const alt = Math.max(0, actor.y - groundY);
        actor.shadowMesh.position.y = Math.max(groundY - actor.y + 0.054, -18);
        actor.shadowMesh.rotation.x = -(actor.pitch || 0);
        const sc = Math.max(0.42, 1 - alt * 0.032);
        actor.shadowMesh.scale.set(3.0 * sc, 1, 4.2 * sc);
      }
      setVehicleLightsVisible(actor, streetLightsOn || car.status === 'on_trip', streetLightsOn || car.status === 'on_trip', lowGfx);
      if (car.isBroken) {
        actor.smoke.visible = true;
        const puff = (animClock * 1.6) % 1;
        actor.smoke.position.y = 1.2 + puff * 1.1;
        actor.smoke.scale.setScalar(0.7 + puff * 0.8);
      } else {
        actor.smoke.visible = false;
      }
      continue;
    }

    let bayTarget = null;
    if (car.status === 'on_trip') {
      car.parkedAtHomeBay = false;
      const trip = state.activeTrips.find((t) => t.carId === car.id);
      const remSec = trip ? Math.max(0, trip.durationSec - trip.elapsedSec) : 0;
      const isManual = Boolean(trip?.isManualRide);

      if (actor.goalKey !== 'on_trip') {
        actor.goalKey = 'on_trip';
        if (car.inCity && actor.x >= HORIZON_X - 6) {
          actor.tripPhase = 'city_wait';
          actor.waypoints = [];
          actor.group.visible = false;
        } else {
          actor.tripPhase = 'outbound';
          actor.group.visible = true;
          const exitPt = actor.bayExitPoint;
          actor.bayExitPoint = null;
          const startX = exitPt ? exitPt.x : actor.x;
          const startZ = exitPt ? exitPt.z : actor.z;
          const wps = startZ < 26.5 ? buildYardWaypoints(startX, startZ, lay.exitX, lay.laneZ, null) : [];
          if (exitPt) wps.unshift({ x: exitPt.x, z: exitPt.z, isBayLeg: true });
          const stLvl = lay.streetsLevel || 1;
          if (stLvl >= 3 && Math.random() < 0.42) {
            // Выезд через городскую сеть улиц (Восточный/Западный проспект -> Северный бульвар)
            if (actor.z < 26.5) wps.push({ x: lay.exitX, z: 30.0 });
            const aveX = Math.random() < 0.5 ? 49.9 : -47.1;
            wps.push({ x: aveX, z: 30.0 });
            wps.push({ x: aveX, z: -37.2 });
            wps.push({ x: HORIZON_X, z: -37.2, stopAtEnd: false });
          } else {
            if (actor.z < 26.5) wps.push({ x: lay.exitX, z: 30.0 });
            wps.push({ x: HORIZON_X, z: 30.0, stopAtEnd: false });
          }
          actor.waypoints = wps;
        }
      }

      if (actor.tripPhase === 'outbound' && actor.x >= HORIZON_X - 4) {
        actor.x = HORIZON_X;
        actor.z = 26.0;
        actor.yaw = Math.PI / 2;
        actor.speed = 0;
        actor.waypoints = [];
        actor.tripPhase = 'city_wait';
        actor.group.visible = false;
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
      if (actor.tripPhase === 'city_wait' && !willChainInCity && remSec <= 8.5) {
        actor.tripPhase = 'inbound';
        actor.x = HORIZON_X;
        actor.z = 26.0;
        actor.yaw = Math.PI / 2;
        actor.speed = 16.5;
        actor.group.visible = true;
        actor.waypoints = [
          { x: lay.entryX, z: 26.0 },
          { x: lay.entryX, z: lay.laneZ, finalYaw: Math.PI }
        ];
      }
    } else if (car.status === 'idle' && car.inCity) {
      car.parkedAtHomeBay = false;
      actor.goalKey = 'city_standby';
      actor.tripPhase = 'city_wait';
      actor.x = HORIZON_X;
      actor.z = 26.0;
      actor.yaw = Math.PI / 2;
      actor.speed = 0;
      actor.waypoints = [];
      actor.group.visible = false;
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
        const chosenSpot = spots[idx];
        destX = chosenSpot.x;
        destZ = chosenSpot.z;
        destYaw = chosenSpot.yaw;
        nextKey = `bay:${car.serviceTask.zoneId}:${idx}`;
        bayTarget = { nextKey, destX, destZ, destYaw, chosenSpot };
      } else if (car.isBroken && car.status === 'idle') {
        const qEntry = brokenQueueMap.get(car.id);
        if (qEntry) {
          destX = qEntry.spot.x;
          destZ = qEntry.spot.z;
          destYaw = qEntry.spot.yaw;
          nextKey = `broken_lot:${qEntry.idx}`;
        }
      }

      if (actor.goalKey !== nextKey) {
        if (actor.goalKey === 'on_trip' && actor.z > 26.5 && actor.x < HORIZON_X - 6) {
          // Доезжаем до горизонта без рывка
        } else {
          const prevExit = actor.bayExitPoint;
          if (actor.tripPhase === 'city_wait' || (actor.goalKey === 'on_trip' && actor.x >= HORIZON_X - 6)) {
            actor.x = HORIZON_X;
            actor.z = 26.0;
            actor.yaw = Math.PI / 2;
            actor.speed = 16.5;
          }
          actor.group.visible = true;
          actor.goalKey = nextKey;
          actor.tripPhase = 'none';
          const approachX = bayTarget?.chosenSpot?.approachX;
          const approachZ = bayTarget?.chosenSpot?.approachZ;
          const routeStartX = prevExit ? prevExit.x : actor.x;
          const routeStartZ = prevExit ? prevExit.z : actor.z;
          let wps;
          if (approachX !== undefined && approachZ !== undefined) {
            wps = buildYardWaypoints(routeStartX, routeStartZ, approachX, approachZ, destYaw);
            wps.push({ x: destX, z: destZ, finalYaw: destYaw, isBayLeg: true });
            actor.bayExitPoint = { x: approachX, z: approachZ };
          } else {
            wps = buildYardWaypoints(routeStartX, routeStartZ, destX, destZ, destYaw);
            actor.bayExitPoint = null;
          }
          if (prevExit) wps.unshift({ x: prevExit.x, z: prevExit.z, isBayLeg: true });
          actor.waypoints = wps;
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

    const lightsActive = (streetLightsOn && !car.parkedAtHomeBay) || isMoving;
    setVehicleLightsVisible(actor, lightsActive, lightsActive, lowGfx);

    if (car.isBroken || car.accidentBreakdown || (actor.wearTier === 3)) {
      const showSmoke = typeof document === 'undefined' || !document.hidden;
      actor.smoke.visible = showSmoke;
      if (showSmoke && actor.smoke.children?.length) {
        for (let pi = 0; pi < actor.smoke.children.length; pi += 1) {
          const p = actor.smoke.children[pi];
          const phase = (animClock * 1.15 + pi * 0.34) % 1;
          p.position.y = phase * 0.95;
          p.position.x = Math.sin(animClock * 2.2 + pi * 2.1) * 0.14;
          p.scale.setScalar(0.55 + phase * 0.72);
        }
      }
    } else if (actor.smoke) {
      actor.smoke.visible = false;
    }

    if (actor.nitroFlame) {
      const nitroActive = (car.nitroUntilMs || 0) > Date.now() && !car.isBroken && car.status === 'on_trip';
      actor.nitroFlame.visible = nitroActive;
      if (nitroActive) {
        actor.nitroFlame.scale.z = 0.85 + Math.sin(animClock * 42) * 0.35;
      }
    }
    if (actor.exclCrystal) {
      actor.exclCrystal.rotation.y += simDtSec * 1.9;
      actor.exclCrystal.position.y += Math.sin(animClock * 3.1 + i) * 0.0025;
      if (isMoving && !lowGfx && typeof document !== 'undefined' && !document.hidden && actor.exclSparkHex) {
        actor.sparkTimer = (actor.sparkTimer || 0) - simDtSec;
        if (actor.sparkTimer <= 0 && exclSparkPool.length < 28) {
          actor.sparkTimer = 0.14;
          const sp = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, getBasicMat(actor.exclSparkHex));
          sp.scale.setScalar(0.14);
          sp.position.set(
            actor.x + Math.sin(actor.yaw) * 1.85 + (Math.random() - 0.5) * 0.6,
            0.35 + Math.random() * 0.25,
            actor.z + Math.cos(actor.yaw) * 1.85 + (Math.random() - 0.5) * 0.6
          );
          scene.add(sp);
          exclSparkPool.push({ mesh: sp, life: 0.45, age: 0 });
        }
      }
    }
  }
  if (exclSparkPool.length > 0) {
    for (let si = exclSparkPool.length - 1; si >= 0; si -= 1) {
      const sp = exclSparkPool[si];
      sp.age += simDtSec;
      if (sp.age >= sp.life) {
        scene.remove(sp.mesh);
        exclSparkPool.splice(si, 1);
      } else {
        const k = 1 - sp.age / sp.life;
        sp.mesh.scale.setScalar(0.14 * k);
        sp.mesh.position.y += simDtSec * 0.8;
        sp.mesh.rotation.y += simDtSec * 4.0;
      }
    }
  }
}

function updateSupplyDeliveries(state, simDtSec, streetLightsOn = false, lowGfx = false) {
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
        headlights: built.headlights,
        headlightBeams: built.headlightBeams,
        taillightGlows: built.taillightGlows,
        x: HORIZON_X,
        z: 26.0,
        yaw: Math.PI / 2,
        speed: 11.5,
        dispatchedIn: false,
        departing: false,
        waypoints: []
      };
      deliveryActors.set(d.id, actor);
    }

    if (!actor.dispatchedIn && (d.status === 'awaiting_receive' || d.remainingSec <= Math.min(14.0, d.totalSec * 0.75))) {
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
        actor.waypoints = [{ x: lay.entryX, z: 26.0 }, { x: lay.exitX, z: 30.0 }, { x: HORIZON_X, z: 30.0, stopAtEnd: false }];
      } else {
        actor.waypoints = [
          { x: dockX, z: lay.laneZ },
          { x: lay.exitX, z: lay.laneZ },
          { x: lay.exitX, z: 30.0 },
          { x: HORIZON_X, z: 30.0, stopAtEnd: false }
        ];
      }
    }

    if (actor.group.visible) {
      const truckMoving = stepVehicleKinematics(actor, simDtSec, `deliv:${id}`);
      actor.group.position.set(actor.x, 0.08, actor.z);
      actor.group.rotation.y = actor.yaw;
      setVehicleLightsVisible(actor, streetLightsOn || truckMoving, streetLightsOn || truckMoving, lowGfx);
    }

    if (actor.departing && (actor.x >= HORIZON_X - 4 || actor.waypoints.length === 0)) {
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
    for (const [bIdx, offX] of [[0, -1.325], [1, 1.325]]) {
      list.push({
        key: `${sh.id}_bay_${bIdx}`,
        kind: 'shop',
        weight: 1.5,
        side: 'across',
        entryX: sh.x - 1.5,
        exitX: sh.x + 1.5,
        bayX: sh.x + offX,
        bayZ: 36.95,
        bayYaw: Math.PI,
        doorX: sh.x,
        doorZ: 40.3
      });
    }
  }

  // 3. Все построенные игроком придорожные здания с парковками (кроме надувных фигур и стел)
  for (const z of Object.values(state.zones)) {
    if (!z || z.level < 1 || !z.slotId) continue;
    if (z.id.startsWith('inflatable_') || z.id === 'promo_plaza' || z.id === 'city_billboard_hub') continue;
    const sCfg = getSlotConfig(z.slotId, cityCfg);
    if (!sCfg || sCfg.slotType !== 'roadside') continue;
    for (const [bIdx, offX] of [[0, -1.325], [1, 1.325]]) {
      list.push({
        key: `${z.id}_bay_${bIdx}`,
        kind: 'shop',
        weight: 2.6,
        side: 'near',
        entryX: sCfg.x + 1.5,
        exitX: sCfg.x - 1.5,
        bayX: sCfg.x + offX,
        bayZ: 21.25,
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

function tickCommercialVisitors(state, simDtSec, streetLightsOn, lowGfx = false) {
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
      const specIdx = Math.floor(Math.random() * VISITOR_CAR_SPECS.length);
      let pooled = null;
      const poolMatchIdx = visitorPool.findIndex((p) => p.specIdx === specIdx);
      if (poolMatchIdx >= 0) {
        pooled = visitorPool.splice(poolMatchIdx, 1)[0];
      } else if (visitorPool.length > 0 && visitorPool.length >= 6) {
        pooled = visitorPool.pop();
      }

      let built;
      let ped;
      let finalSpecIdx = specIdx;
      if (pooled) {
        built = pooled.built;
        ped = pooled.ped;
        finalSpecIdx = pooled.specIdx;
        built.group.visible = true;
        ped.group.visible = false;
      } else {
        const sp = VISITOR_CAR_SPECS[specIdx];
        built = createDetailedCarMesh(
          { modelKey: sp.modelKey, class: sp.carClass, isUsed: false, condition: 96, cleanliness: 96 },
          sp.color,
          false
        );
        ped = createShopperPedestrian(sp.shirt, sp.bag);
        ped.group.visible = false;
        scene.add(built.group);
        scene.add(ped.group);
      }

      const fromLeft = chosen.side === 'across';
      const spawnX = fromLeft ? -HORIZON_X : HORIZON_X;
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
        specIdx: finalSpecIdx,
        built,
        dest: chosen,
        group: built.group,
        wheels: built.wheels,
        headlights: built.headlights,
        headlightBeams: built.headlightBeams,
        taillightGlows: built.taillightGlows,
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
      setVehicleLightsVisible(v, streetLightsOn || moving, streetLightsOn || moving, lowGfx);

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
      } else if (v.phase === 'departing' && (Math.abs(v.x) >= HORIZON_X - 4 || v.waypoints.length === 0)) {
        v.group.visible = false;
        v.ped.group.visible = false;
        if (visitorPool.length < 8 && v.built) {
          visitorPool.push({ specIdx: v.specIdx, built: v.built, ped: v.ped });
        } else {
          scene.remove(v.group);
          disposeObject3D(v.group);
          scene.remove(v.ped.group);
          disposeObject3D(v.ped.group);
        }
        commercialVisitors.splice(i, 1);
        sceneDirty = true;
      }
    } else if (v.phase === 'refueling') {
      setVehicleLightsVisible(v, false, false, lowGfx);
      v.timer -= simDtSec;
      if (v.timer <= 0) {
        v.phase = 'departing';
        v.waypoints =
          v.dest.side === 'across'
            ? [
                { x: v.dest.exitX, z: 34.8 },
                { x: v.dest.exitX + 2.5, z: 30.0 },
                { x: HORIZON_X, z: 30.0, stopAtEnd: false }
              ]
            : [
                { x: v.dest.exitX, z: 22.8 },
                { x: v.dest.exitX - 2.5, z: 26.0 },
                { x: -HORIZON_X, z: 26.0, stopAtEnd: false }
              ];
      }
    } else if (v.phase === 'walk_in' || v.phase === 'walk_out') {
      setVehicleLightsVisible(v, false, false, lowGfx);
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
                { x: HORIZON_X, z: 30.0, stopAtEnd: false }
              ]
            : [
                { x: v.dest.exitX, z: 22.8 },
                { x: v.dest.exitX - 2.5, z: 26.0 },
                { x: -HORIZON_X, z: 26.0, stopAtEnd: false }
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

export function getPedestrianWalkRoutes(streetsLvl = 1) {
  // Пешеходы ходят строго по ровным тротуарам вне периметра забора (без прохода сквозь АЗС-съезды на Z=33.9 за ±10)
  const list = [{ x1: -42, z1: 33.9, x2: 42, z2: 33.9, minStreets: 1 }];
  if (streetsLvl >= 2) {
    list.push({ x1: -52.5, z1: -34, x2: -52.5, z2: 20.5, minStreets: 2 });
    list.push({ x1: -42, z1: -42.5, x2: 42, z2: -42.5, minStreets: 2 });
  }
  if (streetsLvl >= 3) {
    list.push({ x1: 52.5, z1: -34, x2: 52.5, z2: 20.5, minStreets: 3 });
  }
  if (streetsLvl >= 4) {
    list.push({ x1: -42, z1: 55.5, x2: 42, z2: 55.5, minStreets: 4 });
  }
  return list;
}

function rebuildCityLifeActors(cityCfg, lowGfx = false) {
  if (!scene) return;
  if (cityLifeGroup) {
    scene.remove(cityLifeGroup);
    disposeObject3D(cityLifeGroup);
  }
  cityLifeGroup = new THREE.Group();
  cityStreetTraffic.length = 0;
  cityPedestrians.length = 0;

  const streetsLvl = cityCfg?.layout?.streetsLevel || 1;
  const tier = cityCfg?.tier || 1;

  // 1. Пешеходы строго вдоль благоустроенных городских тротуаров с лавочками и бордюрами
  const pedTotal = lowGfx ? Math.min(4, tier + 1) : Math.min(12, tier + 3);
  const pedWalks = getPedestrianWalkRoutes(streetsLvl);
  const shirts = ['#38bdf8', '#fb7185', '#facc15', '#34d399', '#a78bfa', '#f97316'];
  for (let i = 0; i < pedTotal; i += 1) {
    const path = pedWalks[i % pedWalks.length];
    const g = new THREE.Group();
    const shHex = shirts[i % shirts.length];
    addBox(g, 0.24, 0.42, 0.20, '#1e293b', 0, 0.0, 0, { castShadow: false });
    addBox(g, 0.34, 0.48, 0.22, shHex, 0, 0.42, 0, { castShadow: false });
    addBox(g, 0.24, 0.24, 0.24, '#f1c27d', 0, 0.92, 0, { castShadow: false });
    const t = Math.random();
    const px = path.x1 + (path.x2 - path.x1) * t;
    const pz = path.z1 + (path.z2 - path.z1) * t;
    g.position.set(px, 0.06, pz);
    cityLifeGroup.add(g);
    cityPedestrians.push({
      group: g,
      ...path,
      t,
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: 1.5 + Math.random() * 0.8,
      phase: Math.random() * Math.PI * 2
    });
  }

  // 2. Городской трафик на проспектах мини-города (Северная, Западная, Восточная улицы до горизонта)
  const carCount = streetsLvl < 2 ? 0 : lowGfx ? 2 : streetsLvl === 2 ? 3 : streetsLvl === 3 ? 5 : 6;
  const nsMinZ = cityCfg?.biome === 'airport' ? -52 : -160;
  const routes = [
    { axis: 'x', z: -37.1, fx: 1, fz: 0, yaw: -Math.PI / 2, min: -HORIZON_X, max: HORIZON_X, color: '#38bdf8', modelKey: 'comf_camry', carClass: 'comfort' },
    { axis: 'x', z: -39.9, fx: -1, fz: 0, yaw: Math.PI / 2, min: -HORIZON_X, max: HORIZON_X, color: '#f8fafc', modelKey: 'econ_crown_cab', carClass: 'economy' },
    { axis: 'z', x: -49.9, fx: 0, fz: 1, yaw: Math.PI, min: nsMinZ, max: streetsLvl >= 4 ? 160 : 28, color: '#a855f7', modelKey: 'ev_tesla_3', carClass: 'electro' },
    { axis: 'z', x: 49.9, fx: 0, fz: -1, yaw: 0, min: nsMinZ, max: streetsLvl >= 4 ? 160 : 28, color: '#ef4444', modelKey: 'comf_ravix', carClass: 'comfort' },
    { axis: 'z', x: 47.1, fx: 0, fz: 1, yaw: Math.PI, min: nsMinZ, max: streetsLvl >= 4 ? 160 : 28, color: '#94a3b8', modelKey: 'econ_euro_hatch', carClass: 'economy' },
    { axis: 'x', z: 50.1, fx: -1, fz: 0, yaw: Math.PI / 2, min: -HORIZON_X, max: HORIZON_X, color: '#1e293b', modelKey: 'biz_merc_e', carClass: 'business' }
  ];
  for (let i = 0; i < carCount; i += 1) {
    const rt = routes[i % routes.length];
    if (rt.x > 40 && streetsLvl < 3) continue;
    if (rt.z > 45 && streetsLvl < 4) continue;
    const built = createDetailedCarMesh({ modelKey: rt.modelKey, class: rt.carClass, isUsed: false, condition: 95, cleanliness: 95 }, rt.color, false);
    const pos = rt.min + Math.random() * (rt.max - rt.min);
    const x = rt.axis === 'x' ? pos : rt.x;
    const z = rt.axis === 'z' ? pos : rt.z;
    built.group.position.set(x, 0.08, z);
    built.group.rotation.y = rt.yaw;
    cityLifeGroup.add(built.group);
    cityStreetTraffic.push({
      ...rt,
      x,
      z,
      speed: 9.5 + (i % 3) * 1.4,
      curSpeed: 9.5,
      group: built.group,
      wheels: built.wheels,
      headlights: built.headlights,
      headlightBeams: built.headlightBeams,
      taillightGlows: built.taillightGlows
    });
  }

  scene.add(cityLifeGroup);
  sceneDirty = true;
}

function tickCityLifeActors(simDtSec, streetLightsOn, lowGfx = false) {
  if (simDtSec <= 0) return;
  for (let i = 0; i < cityPedestrians.length; i += 1) {
    const p = cityPedestrians[i];
    const len = Math.max(1, Math.hypot(p.x2 - p.x1, p.z2 - p.z1));
    p.t += p.dir * (p.speed / len) * simDtSec;
    if (p.t >= 1) {
      p.t = 1;
      p.dir = -1;
    } else if (p.t <= 0) {
      p.t = 0;
      p.dir = 1;
    }
    const x = p.x1 + (p.x2 - p.x1) * p.t;
    const z = p.z1 + (p.z2 - p.z1) * p.t;
    const bob = Math.abs(Math.sin(animClock * 8.5 + p.phase)) * 0.06;
    p.group.position.set(x, 0.06 + bob, z);
    p.group.rotation.y = Math.atan2((p.x2 - p.x1) * p.dir, (p.z2 - p.z1) * p.dir);
  }
  for (let i = 0; i < cityStreetTraffic.length; i += 1) {
    const ct = cityStreetTraffic[i];
    const av = computeTrafficAvoidance(ct.x, ct.z, ct.fx, ct.fz, `citycar:${i}`, false, true);
    const targetSpd = ct.speed * av.speedScale;
    ct.curSpeed = (ct.curSpeed ?? ct.speed) + (targetSpd - (ct.curSpeed ?? ct.speed)) * (1 - Math.exp(-7 * simDtSec));
    const step = ct.curSpeed * simDtSec;
    ct.x += ct.fx * step;
    ct.z += ct.fz * step;
    if (ct.axis === 'x') {
      if (ct.fx > 0 && ct.x > ct.max) ct.x = ct.min;
      if (ct.fx < 0 && ct.x < ct.min) ct.x = ct.max;
    } else {
      if (ct.fz > 0 && ct.z > ct.max) ct.z = ct.min;
      if (ct.fz < 0 && ct.z < ct.min) ct.z = ct.max;
    }
    ct.group.position.set(ct.x, 0.08, ct.z);
    for (const w of ct.wheels) w.rotation.x -= step / 0.23;
    setVehicleLightsVisible(ct, streetLightsOn, streetLightsOn, lowGfx);
  }
}

function initAmbientHighwayTraffic() {
  ambientTraffic.length = 0;
  const specs = [
    { x: -45, z: 30.0, speed: 11.0, dir: 1, color: '#3b82f6', modelKey: 'comf_camry', carClass: 'comfort' },
    { x: 24, z: 30.0, speed: 12.6, dir: 1, color: '#e2e8f0', modelKey: 'comf_ravix', carClass: 'comfort' },
    { x: 38, z: 26.0, speed: 11.4, dir: -1, color: '#64748b', modelKey: 'econ_civix', carClass: 'economy' },
    { x: -20, z: 26.0, speed: 10.5, dir: -1, color: '#1e293b', modelKey: 'biz_bmw5', carClass: 'business' }
  ];
  for (const sp of specs) {
    const built = createDetailedCarMesh({ modelKey: sp.modelKey, class: sp.carClass, isUsed: false, condition: 95, cleanliness: 95 }, sp.color, false);
    scene.add(built.group);
    ambientTraffic.push({
      ...sp,
      group: built.group,
      wheels: built.wheels,
      headlights: built.headlights,
      headlightBeams: built.headlightBeams,
      taillightGlows: built.taillightGlows
    });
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
  camCtrl.goalDistance = clamp(camCtrl.goalDistance - delta * 22, 20, 112);
  sceneDirty = true;
}

export function panCameraBy(screenDx, screenDy) {
  const stepScale = camCtrl.distance * 0.04;
  const cosY = Math.cos(camCtrl.yaw);
  const sinY = Math.sin(camCtrl.yaw);
  camCtrl.goalTargetX = clamp(camCtrl.goalTargetX + (screenDx * cosY + screenDy * sinY) * stepScale, -76, 76);
  camCtrl.goalTargetZ = clamp(camCtrl.goalTargetZ + (-screenDx * sinY + screenDy * cosY) * stepScale, -62, 60);
  sceneDirty = true;
}

export function rotateCameraBy(deltaYaw) {
  camCtrl.goalYaw += deltaYaw;
  sceneDirty = true;
}

export function setCameraKeyState(code, isDown) {
  if (!code) return;
  if (isDown) heldCameraKeys.add(code);
  else heldCameraKeys.delete(code);
  sceneDirty = true;
}

export function clearCameraKeys() {
  heldCameraKeys.clear();
}

export function getCameraDebugState() {
  return {
    yaw: camCtrl.yaw,
    goalYaw: camCtrl.goalYaw,
    distance: camCtrl.distance,
    goalDistance: camCtrl.goalDistance,
    targetX: camCtrl.targetX,
    targetZ: camCtrl.targetZ
  };
}

export function focusCameraOnWorldPoint(x, z, distance = 22, yaw = null) {
  camCtrl.goalTargetX = clamp(Number(x) || 0, -76, 76);
  camCtrl.goalTargetZ = clamp(Number(z) || 0, -62, 60);
  camCtrl.targetX = camCtrl.goalTargetX;
  camCtrl.targetZ = camCtrl.goalTargetZ;
  if (typeof distance === 'number') {
    camCtrl.goalDistance = clamp(distance, 20, 112);
    camCtrl.distance = camCtrl.goalDistance;
  }
  if (typeof yaw === 'number') {
    camCtrl.goalYaw = yaw;
    camCtrl.yaw = yaw;
  }
  syncCameraTransform();
  sceneDirty = true;
}

export function focusCameraOnCar(carId) {
  const actor = taxiActors.get(carId);
  if (actor) {
    focusCameraOnWorldPoint(actor.x, actor.z, 20, null);
    return true;
  }
  const bays = getParkingBaysForCity();
  if (bays[0]) {
    focusCameraOnWorldPoint(bays[0].x, bays[0].z, 24, null);
  }
  return false;
}

export function getStaffActorsSnapshot() {
  const out = {};
  for (const [roleId, a] of staffActors.entries()) {
    out[roleId] = { x: a.x, z: a.z, yaw: a.yaw, servicingCarId: a.servicingCarId || null, activeProp: a.activeProp || '' };
  }
  return out;
}

function stepCameraSmoothing(dtSec) {
  if (dtSec <= 0) return;

  if (heldCameraKeys.size > 0) {
    let yawVel = 0;
    if (heldCameraKeys.has('KeyQ')) yawVel -= 1.25;
    if (heldCameraKeys.has('KeyE')) yawVel += 1.25;
    if (yawVel !== 0) {
      camCtrl.goalYaw += yawVel * dtSec;
    }

    let zoomVel = 0;
    if (heldCameraKeys.has('Equal') || heldCameraKeys.has('NumpadAdd') || heldCameraKeys.has('ChannelUp')) zoomVel -= 38;
    if (heldCameraKeys.has('Minus') || heldCameraKeys.has('NumpadSubtract') || heldCameraKeys.has('ChannelDown')) zoomVel += 38;
    if (zoomVel !== 0) {
      camCtrl.goalDistance = clamp(camCtrl.goalDistance + zoomVel * dtSec, 20, 112);
    }

    let px = 0;
    let py = 0;
    if (heldCameraKeys.has('ArrowLeft') || heldCameraKeys.has('KeyA')) px -= 1;
    if (heldCameraKeys.has('ArrowRight') || heldCameraKeys.has('KeyD')) px += 1;
    if (heldCameraKeys.has('ArrowUp') || heldCameraKeys.has('KeyW')) py -= 1;
    if (heldCameraKeys.has('ArrowDown') || heldCameraKeys.has('KeyS')) py += 1;
    if (px !== 0 || py !== 0) {
      const len = Math.hypot(px, py) || 1;
      const spd = camCtrl.distance * 0.85 * dtSec;
      const sx = (px / len) * spd;
      const sy = (py / len) * spd;
      const cosY = Math.cos(camCtrl.yaw);
      const sinY = Math.sin(camCtrl.yaw);
      camCtrl.goalTargetX = clamp(camCtrl.goalTargetX + (sx * cosY + sy * sinY), -76, 76);
      camCtrl.goalTargetZ = clamp(camCtrl.goalTargetZ + (-sx * sinY + sy * cosY), -62, 60);
    }
  }

  const alpha = 1 - Math.exp(-10.5 * dtSec);
  const dyaw = camCtrl.goalYaw - camCtrl.yaw;
  const ddist = camCtrl.goalDistance - camCtrl.distance;
  const dx = camCtrl.goalTargetX - camCtrl.targetX;
  const dz = camCtrl.goalTargetZ - camCtrl.targetZ;

  let changed = false;
  if (Math.abs(dyaw) > 0.0004 || Math.abs(ddist) > 0.01 || Math.abs(dx) > 0.005 || Math.abs(dz) > 0.005) {
    camCtrl.yaw = Math.abs(dyaw) < 0.0004 ? camCtrl.goalYaw : camCtrl.yaw + dyaw * alpha;
    camCtrl.distance = Math.abs(ddist) < 0.01 ? camCtrl.goalDistance : camCtrl.distance + ddist * alpha;
    camCtrl.targetX = Math.abs(dx) < 0.005 ? camCtrl.goalTargetX : camCtrl.targetX + dx * alpha;
    camCtrl.targetZ = Math.abs(dz) < 0.005 ? camCtrl.goalTargetZ : camCtrl.targetZ + dz * alpha;
    changed = true;
  }
  if (changed) {
    syncCameraTransform();
  }
}

export function resetCameraView(instant = false) {
  const streetsLvl = getCurrentCityConfig()?.layout?.streetsLevel || 1;
  const vw = renderer?.domElement?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const vh = Math.max(1, renderer?.domElement?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720));
  const isPortrait = vw / vh < 0.75;
  camCtrl.goalTargetX = 0;
  camCtrl.goalTargetZ = streetsLvl >= 3 ? -3.0 : (isPortrait ? 0.5 : 1.0);
  camCtrl.goalDistance = isPortrait
    ? (streetsLvl >= 3 ? 90 : 82)
    : (streetsLvl >= 3 ? 66 : 56);
  if (instant) {
    camCtrl.targetX = camCtrl.goalTargetX;
    camCtrl.targetZ = camCtrl.goalTargetZ;
    camCtrl.distance = camCtrl.goalDistance;
    camCtrl.yaw = 0.35;
    camCtrl.goalYaw = 0.35;
    syncCameraTransform();
  } else {
    camCtrl.goalYaw = camCtrl.yaw + angleDiff(camCtrl.yaw, 0.35);
    sceneDirty = true;
  }
}

function createCarHighlightRig({ colorHex, wireHex, borderThickness = 0.15, glowOpacity = 0.44, showBeacon = false }) {
  const group = new THREE.Group();
  group.visible = false;

  const frameGroup = new THREE.Group();
  group.add(frameGroup);

  const borderMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false
  });
  const mkBar = () => {
    const m = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, borderMat);
    m.renderOrder = 4;
    frameGroup.add(m);
    return m;
  };
  const barL = mkBar();
  const barR = mkBar();
  const barF = mkBar();
  const barB = mkBar();

  const wireUnitGeo = new THREE.BoxGeometry(1, 1, 1);
  const wireEdges = new THREE.EdgesGeometry(wireUnitGeo);
  wireUnitGeo.dispose();
  const wireMat = new THREE.LineBasicMaterial({
    color: wireHex,
    transparent: true,
    opacity: 0.8
  });
  const wireMesh = new THREE.LineSegments(wireEdges, wireMat);
  wireMesh.renderOrder = 4;
  frameGroup.add(wireMesh);

  const glowTex = getRadialGlowTexture();
  const baseGlowOpacity = glowTex ? glowOpacity : glowOpacity * 0.45;
  const glowMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    map: glowTex || null,
    transparent: true,
    opacity: baseGlowOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const glowMesh = new THREE.Mesh(LIGHT_POOL_GEO, glowMat);
  glowMesh.position.y = 0.06;
  glowMesh.renderOrder = 3;
  frameGroup.add(glowMesh);

  let beaconGroup = null;
  if (showBeacon) {
    beaconGroup = new THREE.Group();
    const arrowGeo = new THREE.ConeGeometry(0.32, 0.56, 4);
    const arrowMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95
    });
    const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
    arrowMesh.rotation.x = Math.PI;
    arrowMesh.renderOrder = 5;
    beaconGroup.add(arrowMesh);

    const ringGeo = new THREE.RingGeometry(0.34, 0.48, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: wireHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.34;
    ringMesh.renderOrder = 5;
    beaconGroup.add(ringMesh);
    frameGroup.add(beaconGroup);
  }

  return {
    group,
    frameGroup,
    barL,
    barR,
    barF,
    barB,
    borderMat,
    borderThickness,
    wireMesh,
    wireMat,
    glowMesh,
    glowMat,
    baseGlowOpacity,
    beaconGroup
  };
}

function positionCarHighlightRig(rig, actor, pulsePhase = null) {
  if (!rig || !actor) return;
  const isHeli = Boolean(actor.isHeli);
  const w = isHeli ? 2.65 : (actor.bodyMesh?.scale.x || 1.54) + 0.54;
  const d = isHeli ? 4.65 : (actor.bodyMesh?.scale.z || 3.24) + 0.66;
  const h = isHeli ? 1.75 : 1.38;
  const zOff = isHeli ? 0.55 : 0;
  const beaconY = isHeli ? 2.65 : 2.15;

  rig.group.position.set(actor.x, actor.y ?? 0.08, actor.z);
  rig.group.rotation.set(0, actor.yaw || 0, 0);
  rig.frameGroup.position.set(0, 0, zOff);

  const t = rig.borderThickness;
  const barH = 0.055;
  const barY = 0.09;
  rig.barL.scale.set(t, barH, d + t);
  rig.barL.position.set(-w * 0.5, barY, 0);
  rig.barR.scale.set(t, barH, d + t);
  rig.barR.position.set(w * 0.5, barY, 0);
  rig.barF.scale.set(w + t, barH, t);
  rig.barF.position.set(0, barY, -d * 0.5);
  rig.barB.scale.set(w + t, barH, t);
  rig.barB.position.set(0, barY, d * 0.5);

  rig.wireMesh.scale.set(w, h, d);
  rig.wireMesh.position.set(0, h * 0.5 + 0.06, 0);
  rig.glowMesh.scale.set(w * 1.9, 1, d * 1.55);

  if (pulsePhase !== null) {
    const pulse = 0.5 + 0.5 * Math.sin(pulsePhase);
    rig.borderMat.opacity = 0.72 + pulse * 0.28;
    rig.wireMat.opacity = 0.52 + pulse * 0.34;
    rig.glowMat.opacity = rig.baseGlowOpacity * (0.78 + pulse * 0.42);
    if (rig.beaconGroup) {
      rig.beaconGroup.position.set(0, beaconY + Math.sin(pulsePhase * 1.15) * 0.14, 0);
      rig.beaconGroup.rotation.y = pulsePhase * 0.6;
    }
  }
}

export const CAR_CLASS_HOVER_PALETTE = Object.freeze({
  economy: Object.freeze({ colorHex: 0xffb800, wireHex: 0xfde68a, cssHex: '#ffb800' }),
  comfort: Object.freeze({ colorHex: 0x3b82f6, wireHex: 0x93c5fd, cssHex: '#3b82f6' }),
  comfort_plus: Object.freeze({ colorHex: 0x3b82f6, wireHex: 0x93c5fd, cssHex: '#3b82f6' }),
  electro: Object.freeze({ colorHex: 0x10b981, wireHex: 0x6ee7b7, cssHex: '#10b981' }),
  business: Object.freeze({ colorHex: 0xa855f7, wireHex: 0xd8b4fe, cssHex: '#a855f7' }),
  heli: Object.freeze({ colorHex: 0x06b6d4, wireHex: 0x67e8f9, cssHex: '#06b6d4' })
});

export function getCarHoverPalette(car) {
  if (!car) return CAR_CLASS_HOVER_PALETTE.economy;
  if (isHelicopter(car) || car.class === 'heli') return CAR_CLASS_HOVER_PALETTE.heli;
  if (isElectricCar(car) || car.class === 'electro') return CAR_CLASS_HOVER_PALETTE.electro;
  return CAR_CLASS_HOVER_PALETTE[car.class] || CAR_CLASS_HOVER_PALETTE.economy;
}

function applyCarHighlightRigPalette(rig, palette) {
  if (!rig || !palette || rig.currentColorHex === palette.colorHex) return;
  rig.currentColorHex = palette.colorHex;
  rig.currentCssHex = palette.cssHex;
  rig.borderMat.color.setHex(palette.colorHex);
  rig.wireMat.color.setHex(palette.wireHex);
  rig.glowMat.color.setHex(palette.colorHex);
}

function getCarPickChildren(actor) {
  if (!actor || !actor.group) return [];
  if (!actor.pickChildren) {
    const beams = actor.headlightBeams || [];
    const tails = actor.taillightGlows || [];
    actor.pickChildren = actor.group.children.filter(
      (c) => c !== actor.smoke && c !== actor.shadowMesh && !beams.includes(c) && !tails.includes(c)
    );
  }
  return actor.pickChildren;
}

function pickVisibleCarByRay(state) {
  let bestHit = null;
  let bestDist = Infinity;
  for (const car of state.cars) {
    const actor = taxiActors.get(car.id);
    if (!actor || !actor.group?.visible) continue;
    const targets = getCarPickChildren(actor);
    if (targets.length === 0) continue;
    const hits = raycaster.intersectObjects(targets, true);
    if (hits.length > 0 && hits[0].distance < bestDist) {
      bestDist = hits[0].distance;
      bestHit = { car, actor, distance: bestDist };
    }
  }
  return bestHit;
}

function getCarHoverSubtitle(state, car) {
  const isManualReady =
    (car.status === 'awaiting_manual' ||
      ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask?.pausedWorkerAway)) &&
    car.serviceTask?.arrivedAtBay &&
    !car.tirePenaltyBreakdown &&
    !car.accidentBreakdown;
  if (isManualReady) {
    return getManualBayActionLabel(car) || 'Manual service';
  }
  const drv = getDriverAssignedToCar(car.id, state);
  const driverPart = drv ? drv.name : (car.isAutonomous ? 'AI RoboPilot' : 'No driver');
  return car.plate ? `${driverPart} · ${car.plate}` : driverPart;
}

function syncCarHighlights(state, nowMs) {
  const selectedId = state.runtime.activeModal === 'car' ? state.runtime.selectedCarId : null;
  const lowGfx = Boolean(state.settings?.lowGraphics);

  if (carSelectedHighlightRig) {
    const selActor = selectedId ? taxiActors.get(selectedId) : null;
    if (selActor && selActor.group?.visible) {
      positionCarHighlightRig(carSelectedHighlightRig, selActor, lowGfx ? 1.0 : nowMs * 0.0042);
      if (!carSelectedHighlightRig.group.visible) {
        carSelectedHighlightRig.group.visible = true;
        sceneDirty = true;
      }
    } else if (carSelectedHighlightRig.group.visible) {
      carSelectedHighlightRig.group.visible = false;
      sceneDirty = true;
    }
  }

  if (carHoverHighlightRig) {
    const hovActor = hoveredCarId ? taxiActors.get(hoveredCarId) : null;
    const hovCar = hoveredCarId ? state.cars.find((c) => c.id === hoveredCarId) : null;
    if (hoveredCarId && (!hovActor || !hovActor.group?.visible || !hovCar)) {
      hoveredCarId = null;
      if (state.runtime.hoveredPick?.kind === 'car') {
        lastHoveredPickKey = '';
        setHoveredPick(null);
        markersForceUpdate = true;
      }
    }

    if (hovActor && hovCar && hovActor.group?.visible && hoveredCarId !== selectedId) {
      applyCarHighlightRigPalette(carHoverHighlightRig, getCarHoverPalette(hovCar));
      positionCarHighlightRig(carHoverHighlightRig, hovActor, lowGfx ? 1.0 : nowMs * 0.0055);
      if (!carHoverHighlightRig.group.visible) {
        carHoverHighlightRig.group.visible = true;
        sceneDirty = true;
      }
      if (state.runtime.hoveredPick?.kind === 'car' && state.runtime.hoveredPick.carId === hoveredCarId) {
        state.runtime.hoveredPick.worldX = hovActor.x;
        state.runtime.hoveredPick.worldY = (hovActor.y ?? 0.08) + (hovActor.isHeli ? 2.55 : 2.1);
        state.runtime.hoveredPick.worldZ = hovActor.z;
      }
    } else if (carHoverHighlightRig.group.visible) {
      carHoverHighlightRig.group.visible = false;
      sceneDirty = true;
    }
  }
}

export function getCarHighlightState() {
  const state = getState();
  return {
    hoveredCarId,
    hoverVisible: Boolean(carHoverHighlightRig?.group.visible),
    hoverColorHex: carHoverHighlightRig?.group.visible ? (carHoverHighlightRig.currentCssHex || '#ffd54f') : null,
    selectedCarId: state.runtime.activeModal === 'car' ? state.runtime.selectedCarId : null,
    selectedVisible: Boolean(carSelectedHighlightRig?.group.visible)
  };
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

  // Лёгкая проверка наведения на авто/вертолёт в мире (приоритетнее подсветки здания под ним)
  const state = getState();
  const carHit = pickVisibleCarByRay(state);
  if (carHit) {
    if (hoverHighlightMesh.visible) {
      hoverHighlightMesh.visible = false;
      sceneDirty = true;
    }
    if (hoveredCarId !== carHit.car.id) {
      hoveredCarId = carHit.car.id;
      sceneDirty = true;
    }
    const carClass = isHelicopter(carHit.car) ? 'heli' : (isElectricCar(carHit.car) ? 'electro' : (carHit.car.class || 'economy'));
    const sub = getCarHoverSubtitle(state, carHit.car);
    const nextKey = `car:${carHit.car.id}:${carClass}:${sub}`;
    if (nextKey !== lastHoveredPickKey) {
      lastHoveredPickKey = nextKey;
      setHoveredPick({
        kind: 'car',
        carId: carHit.car.id,
        carClass,
        title: getCarDisplayName(carHit.car),
        sub,
        worldX: carHit.actor.x,
        worldY: (carHit.actor.y ?? 0.08) + (carHit.actor.isHeli ? 2.55 : 2.1),
        worldZ: carHit.actor.z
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

  if (hoveredCarId !== null) {
    hoveredCarId = null;
    sceneDirty = true;
  }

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

  // 0. Click active 3D Street & Sky Bonus Events (Armored Cash Van, Sky Blimp, Micro-Spot)
  if (cashVanRig?.visible && raycaster.intersectObjects(cashVanRig.children, true).length > 0) {
    claimCashVanReward();
    return;
  }
  if (skyBlimpRig?.visible && raycaster.intersectObjects(skyBlimpRig.children, true).length > 0) {
    claimSkyBlimpReward();
    return;
  }
  if (microSpotRig?.visible && raycaster.intersectObjects(microSpotRig.children, true).length > 0) {
    claimStreetMicroSpot({ x: clientX, y: clientY });
    return;
  }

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
    if (!canManual || !car.serviceTask?.arrivedAtBay || car.tirePenaltyBreakdown || car.accidentBreakdown) continue;
    const actor = taxiActors.get(car.id);
    if (actor && actor.group?.visible && raycaster.intersectObjects(getCarPickChildren(actor), true).length > 0) {
      openMiniGameForWaitingCar(car.id);
      return;
    }
  }

  // 2b. Click any visible taxi -> open Car Inspector (including driving cabs)
  const pickedCar = pickVisibleCarByRay(state);
  if (pickedCar) {
    setSelectedCar(pickedCar.car.id);
    return;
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
      if (getActiveBuildingEvent(found.zoneId)) {
        openBuildingInteraction(found.zoneId);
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
      return;
    }
  }

  // 4. Empty 3D map tap -> close side-console & activate Nitro on a driving cab
  emitEvent('empty_scene_click', { x: clientX, y: clientY });
  const nowMs = Date.now();
  const drivingCar =
    state.cars.find((c) => c.status === 'on_trip' && (c.nitroUntilMs || 0) <= nowMs) ||
    state.cars.find((c) => c.status === 'on_trip');
  if (drivingCar) {
    activateCarNitro(drivingCar.id, { x: clientX, y: clientY });
  }
}

function bindCanvasControls() {
  if (!canvas) return;

  const activePointers = new Map();
  let pinchStartAngle = 0;
  let wasMultiTouch = false;

  const getPinchMetrics = () => {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return null;
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    return { dist: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) };
  };

  canvas.addEventListener('pointerdown', (e) => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture?.(e.pointerId);

    if (activePointers.size >= 2) {
      wasMultiTouch = true;
      camCtrl.isDragging = false;
      const m = getPinchMetrics();
      if (m) {
        camCtrl.pinchDist = m.dist;
        pinchStartAngle = m.angle;
      }
      return;
    }

    wasMultiTouch = false;
    camCtrl.isDragging = true;
    camCtrl.dragMoved = false;
    camCtrl.button = e.button;
    camCtrl.startX = e.clientX;
    camCtrl.startY = e.clientY;
    camCtrl.startTargetX = camCtrl.targetX;
    camCtrl.startTargetZ = camCtrl.targetZ;
    camCtrl.startYaw = camCtrl.yaw;
  });

  canvas.addEventListener('pointermove', (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activePointers.size >= 2) {
      const m = getPinchMetrics();
      if (m && camCtrl.pinchDist > 0) {
        adjustCameraZoom((m.dist - camCtrl.pinchDist) * 0.005);
        const da = angleDiff(pinchStartAngle, m.angle);
        if (Math.abs(da) > 0.004 && Math.abs(da) < 0.6) {
          camCtrl.goalYaw -= da * 0.9;
          sceneDirty = true;
        }
        camCtrl.pinchDist = m.dist;
        pinchStartAngle = m.angle;
      }
      return;
    }

    if (!camCtrl.isDragging) {
      updateHoverHighlight(e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - camCtrl.startX;
    const dy = e.clientY - camCtrl.startY;
    if (Math.hypot(dx, dy) > 6) camCtrl.dragMoved = true;

    if (camCtrl.button === 2) {
      camCtrl.yaw = camCtrl.startYaw - dx * 0.006;
      camCtrl.goalYaw = camCtrl.yaw;
    } else {
      const panScale = camCtrl.distance * 0.0016;
      const cosY = Math.cos(camCtrl.yaw);
      const sinY = Math.sin(camCtrl.yaw);
      camCtrl.targetX = clamp(camCtrl.startTargetX - (dx * cosY + dy * sinY) * panScale, -76, 76);
      camCtrl.targetZ = clamp(camCtrl.startTargetZ - (-dx * sinY + dy * cosY) * panScale, -62, 60);
      camCtrl.goalTargetX = camCtrl.targetX;
      camCtrl.goalTargetZ = camCtrl.targetZ;
    }
    syncCameraTransform();
  });

  const endPointer = (e, allowClick) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 1) {
      const rem = Array.from(activePointers.values())[0];
      camCtrl.pinchDist = 0;
      camCtrl.isDragging = true;
      camCtrl.dragMoved = true;
      camCtrl.startX = rem.x;
      camCtrl.startY = rem.y;
      camCtrl.startTargetX = camCtrl.targetX;
      camCtrl.startTargetZ = camCtrl.targetZ;
      return;
    }
    if (activePointers.size === 0) {
      camCtrl.pinchDist = 0;
      const wasDragging = camCtrl.isDragging;
      const moved = camCtrl.dragMoved || wasMultiTouch;
      camCtrl.isDragging = false;
      wasMultiTouch = false;
      if (allowClick && wasDragging && !moved && (e.button === 0 || e.pointerType !== 'mouse')) {
        handleSceneClick(e.clientX, e.clientY);
      }
    }
  };

  canvas.addEventListener('pointerup', (e) => endPointer(e, true));
  canvas.addEventListener('pointercancel', (e) => endPointer(e, false));
  canvas.addEventListener('pointerleave', () => {
    if (hoverHighlightMesh && hoverHighlightMesh.visible) {
      hoverHighlightMesh.visible = false;
      sceneDirty = true;
    }
    if (hoveredCarId !== null) {
      hoveredCarId = null;
      sceneDirty = true;
    }
    if (carHoverHighlightRig && carHoverHighlightRig.group.visible) {
      carHoverHighlightRig.group.visible = false;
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
}

const projVec = new THREE.Vector3();
export function projectWorldToScreen(x, y, z, width = viewportWidth, height = viewportHeight) {
  if (!camera || !width || !height) return null;
  projVec.set(x, y, z).project(camera);
  if (projVec.z > 1) return null;
  return {
    x: (projVec.x * 0.5 + 0.5) * width,
    y: (-projVec.y * 0.5 + 0.5) * height
  };
}

export function getVehicleScreenPos(carId) {
  const actor = taxiActors.get(carId);
  if (!actor || !actor.group?.visible || !camera) return null;
  return projectWorldToScreen(actor.group.position.x, actor.group.position.y + 1.85, actor.group.position.z, viewportWidth, viewportHeight);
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

  let nextAttrSig = '';
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      nextAttrSig += `${k}=${v}|`;
    }
  }
  if (entry.attrSig !== nextAttrSig) {
    for (let i = 0; i < entry.attrKeys.length; i += 1) {
      const prevKey = entry.attrKeys[i];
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

  const isCompactHud = width <= 900 || height <= 520;
  const pinCandidates = [];
  const queuePin = (prio, key, tag, cls, attrs, x, y, contentKey, iconName, labelText, opts = {}) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const padX = isCompactHud ? 22 : 48;
    const padTop = isCompactHud ? 58 : 66;
    const padBot = isCompactHud ? 78 : 88;
    if (!opts.clampEdge) {
      if (x < padX || x > width - padX || y < padTop || y > height - padBot) return;
    }
    const cx = Math.round(clamp(x, padX, width - padX));
    const cy = Math.round(clamp(y, padTop, height - padBot));
    const iconOnly = Boolean(isCompactHud && !opts.keepTextOnMobile);
    pinCandidates.push({
      prio,
      key,
      tag,
      cls: iconOnly ? `${cls} taxi-beacon-pin--icon` : cls,
      attrs,
      x: cx,
      y: cy,
      contentKey: `${iconOnly ? 'i:' : ''}${contentKey}`,
      renderHtml: opts.renderHtml || (iconOnly
        ? () => `${svgIcon(iconName, 13)}`
        : () => `${svgIcon(iconName, 12)}<span>${escapeMarkerHtml(labelText)}</span>`),
      title: labelText
    });
  };

  // 1. Всплывающая подсказка наведённого объекта
  const hov = state.runtime.hoveredPick;
  const isAlreadySelectedCar =
    hov?.kind === 'car' && state.runtime.activeModal === 'car' && state.runtime.selectedCarId === hov.carId;
  if (hov && !isCompactHud && !isAlreadySelectedCar && !state.runtime.activeMiniGame && !state.runtime.daySummaryReport) {
    const pt = projectWorldToScreen(hov.worldX, hov.worldY ?? 3.6, hov.worldZ, width, height);
    if (pt) {
      const clickHint = L('Открыть', 'Click to open');
      const tipClass = hov.kind === 'car' && hov.carClass ? `building-hover-tooltip car-cls-${hov.carClass}` : 'building-hover-tooltip';
      const contentKey = `${hov.title}|${hov.sub}|${clickHint}`;
      upsertMarker(
        'hover',
        'div',
        tipClass,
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
    const lbl = L('Груз готов', 'Cargo ready');
    queuePin(72, `dlv:${d.id}`, 'button', 'taxi-beacon-pin manual', { 'data-action': 'open-waybill', 'data-id': d.id }, pt.x, pt.y, `waybill:${lbl}`, 'box', lbl);
  }

  // 3. Маркеры машин: перерыв, ручная подмена, 5-мин штраф СТО, нехватка расходников
  for (const car of state.cars) {
    const actor = taxiActors.get(car.id);
    if (!actor || !actor.group?.visible) continue;
    const pinY = (actor.y || 0.08) + (isHelicopter(car) ? 2.15 : 2.35);

    if ((car.tirePenaltyBreakdown || car.accidentBreakdown) && car.serviceTask) {
      const pt = projectWorldToScreen(actor.x, pinY, actor.z, width, height);
      if (!pt) continue;
      const rem = Math.max(0, Math.ceil(
        car.tirePenaltyBreakdown
          ? (car.hardLockRealSec || car.serviceTask.remainingSec || 0)
          : (car.serviceTask.remainingSec || car.accidentRepairSec || 0)
      ));
      const mm = Math.floor(rem / 60);
      const ss = String(rem % 60).padStart(2, '0');
      const lbl = car.tirePenaltyBreakdown
        ? `${L('СТО', 'SERVICE')} ${mm}:${ss}`
        : `${L('Ремонт', 'Repair')} ${mm}:${ss}`;
      queuePin(92, `car:${car.id}`, 'button', 'taxi-beacon-pin broken-station', { 'data-action': 'inspect-car', 'data-car-id': car.id }, pt.x, pt.y, `lock:${lbl}`, car.tirePenaltyBreakdown ? 'tire' : 'wrench', lbl);
      continue;
    }

    if (car.isBroken && car.status === 'idle') {
      const pt = projectWorldToScreen(actor.x, pinY, actor.z, width, height);
      if (!pt) continue;
      const lbl = L('Поломка', 'Repair');
      queuePin(96, `car:${car.id}`, 'button', 'taxi-beacon-pin broken-station', { 'data-action': 'inspect-car', 'data-car-id': car.id }, pt.x, pt.y, `bqueue:${lbl}`, 'wrench', lbl);
      continue;
    }

    if (car.status === 'awaiting_manual' && car.serviceTask) {
      const pt = projectWorldToScreen(actor.x, pinY, actor.z, width, height);
      if (!pt) continue;
      const iconName = car.serviceTask.type === 'refuel' ? 'fuel' : car.serviceTask.type === 'wash' ? 'droplet' : car.serviceTask.type === 'tire_change' ? 'tire' : 'wrench';
      if (!car.serviceTask.arrivedAtBay) {
        const lbl = L('На пост', 'To bay');
        queuePin(40, `car:${car.id}`, 'div', 'taxi-beacon-pin resting', null, pt.x, pt.y, `tobay:${iconName}:${lbl}`, iconName, lbl);
      } else {
        const sh = getActiveShiftStatus(car.serviceTask.roleId);
        const reason = sh.isOnBreak
          ? (sh.breakArrived === false
            ? `${L('Идёт:', 'Walk:')} ${getBreakReasonLabel(sh.breakKind)}`
            : `${getBreakReasonLabel(sh.breakKind)} (${Math.ceil(sh.breakRemainingSec)}${L('с', 's')})`)
          : getManualBayActionLabel(car, { uppercase: false });
        queuePin(82, `car:${car.id}`, 'button', 'taxi-beacon-pin manual', { 'data-action': 'open-bay-minigame', 'data-car-id': car.id }, pt.x, pt.y, `manual:${iconName}:${reason}`, iconName, reason);
      }
    } else if ((car.status === 'in_service' || car.status === 'in_repair') && car.serviceTask) {
      const pt = projectWorldToScreen(actor.x, pinY, actor.z, width, height);
      if (!pt) continue;
      const iconName = car.serviceTask.type === 'refuel' ? 'fuel' : car.serviceTask.type === 'wash' ? 'droplet' : car.serviceTask.type === 'tire_change' ? 'tire' : 'wrench';
      if (!car.serviceTask.arrivedAtBay) {
        const lbl = L('На пост', 'To bay');
        queuePin(38, `car:${car.id}`, 'div', 'taxi-beacon-pin resting', null, pt.x, pt.y, `tobay:${iconName}:${lbl}`, iconName, lbl);
      } else if (car.serviceTask.pausedNoStock) {
        const lbl = L('Нет склада', 'No stock');
        queuePin(88, `car:${car.id}`, 'button', 'taxi-beacon-pin broken-station', { 'data-action': 'open-hub', 'data-hub': 'supply', 'data-sub': 'warehouse' }, pt.x, pt.y, `nostock:${lbl}`, 'alert', lbl);
      } else if (car.serviceTask.pausedWorkerAway) {
        const sh = getActiveShiftStatus(car.serviceTask.roleId);
        const reason = sh.isOnBreak
          ? `${getBreakReasonLabel(sh.breakKind)} ${Math.ceil(sh.breakRemainingSec)}${L('с', 's')}`
          : L('Подмена', 'Cover');
        queuePin(78, `car:${car.id}`, 'button', 'taxi-beacon-pin manual', { 'data-action': 'open-bay-minigame', 'data-car-id': car.id }, pt.x, pt.y, `away:${iconName}:${reason}`, iconName, reason);
      } else {
        const rem = Math.ceil(car.serviceTask.remainingSec || 0);
        const pct = Math.round(clamp(1 - car.serviceTask.remainingSec / Math.max(0.5, car.serviceTask.totalSec), 0, 1) * 100);
        const lbl = `${pct}% (${rem}${L('с', 's')})`;
        queuePin(45, `car:${car.id}`, 'div', 'taxi-beacon-pin progress', null, pt.x, pt.y, `prog:${iconName}:${pct}:${rem}`, iconName, lbl);
      }
    } else if (car.status === 'idle' && !car.isBroken && (isHelicopter(car) || actor.z <= 21.5) && checkCarReadyForTrip(car).ready) {
      const pt = projectWorldToScreen(actor.x, pinY, actor.z, width, height);
      if (!pt) continue;
      const driver = getDriverAssignedToCar(car.id, true);
      if (!driver) {
        const lbl = L('Нет водителя', 'No driver');
        queuePin(85, `car:${car.id}`, 'button', 'taxi-beacon-pin nodriver', { 'data-action': 'idle-car-no-driver', 'data-car-id': car.id }, pt.x, pt.y - 12, `nodrv:${lbl}`, 'users', lbl);
      } else if (!driver.isPlayer && (isDriverOnActiveBreak(driver) || driver.pendingBreakKind)) {
        const brkLabel = getDriverBreakLabel(driver) || L('Отдых', 'Rest');
        const rem = driver.breakKind && driver.breakArrived !== false && !/\d+[сs]\)/.test(brkLabel)
          ? ` (${Math.ceil(driver.breakRemainingSec || 0)}${L('с', 's')})`
          : '';
        const fullLbl = `${brkLabel}${rem}`;
        queuePin(30, `car:${car.id}`, 'button', 'taxi-beacon-pin resting', { 'data-action': 'open-hub', 'data-hub': 'staff', 'data-sub': 'drivers' }, pt.x, pt.y, `rest:${fullLbl}`, 'coffee', fullLbl);
      }
    }
  }

  // 4. Station breakdowns & Constructions (single priority state: never show repair while constructing!)
  for (const stationId of ['fuel_station', 'car_wash', 'workshop', 'tire_center']) {
    if (state.zones[stationId]?.isConstructing || !isStationBroken(stationId)) continue;
    const b = getZoneScaffoldBounds(stationId, state);
    const pt = projectWorldToScreen(b.cx, 3.6, b.cz + 1.5, width, height);
    if (!pt) continue;
    const lbl = L('Поломка', 'Repair');
    queuePin(100, `brk:${stationId}`, 'button', 'taxi-beacon-pin broken-station', { 'data-action': 'repair-station', 'data-zone-id': stationId }, pt.x, pt.y, `brk:${lbl}`, 'alert', lbl);
  }

  for (const z of Object.values(state.zones)) {
    if (!z.isConstructing) continue;
    const b = getZoneScaffoldBounds(z.id, state);
    const pt = projectWorldToScreen(b.cx, b.h + 0.6, b.cz, width, height);
    if (!pt) continue;
    const pct = Math.round(clamp(1 - z.buildRemainingSec / Math.max(1, z.buildTotalSec), 0, 1) * 100);
    const rem = Math.max(0, Math.ceil(z.buildRemainingSec));
    const timeStr = `${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, '0')}`;
    const lbl = `${L('Стройка', 'Build')} ${pct}% · ${timeStr}`;
    queuePin(52, `bld:${z.id}`, 'button', 'taxi-beacon-pin manual', { 'data-action': 'inspect-building', 'data-zone': z.id }, pt.x, pt.y, `bld:${lbl}`, 'wrench', lbl);
  }

  // 5. Staff break badges (lowest priority; icon-only on mobile, clipped strictly inside viewport)
  for (const roleCfg of Object.values(CONFIG.STAFF_ROLES)) {
    if (roleCfg.zoneId && getZoneLevel(roleCfg.zoneId) < 1) continue;
    const sh = getActiveShiftStatus(roleCfg.id);
    if (!sh.isOnBreak) continue;
    const b = getZoneScaffoldBounds(roleCfg.zoneId, state);
    const pt = projectWorldToScreen(b.cx, 4.4, b.cz, width, height);
    if (!pt) continue;
    const lbl = sh.breakArrived === false
      ? `${L('Идёт:', 'Walk:')} ${getBreakReasonLabel(sh.breakKind)}`
      : `${getBreakReasonLabel(sh.breakKind)} (${Math.ceil(sh.breakRemainingSec)}${L('с', 's')})`;
    queuePin(25, `staffbrk:${roleCfg.id}`, 'button', 'taxi-beacon-pin resting', { 'data-action': 'inspect-building', 'data-zone': roleCfg.zoneId }, pt.x, pt.y, `sbrk:${lbl}`, 'coffee', lbl);
  }

  // 5b. Интерактивные события зданий (активные поручения с наградой)
  for (const [evZoneId, evObj] of Object.entries(state.buildingEvents || {})) {
    const z = state.zones?.[evZoneId];
    if (!z || z.level < 1 || z.isConstructing || z.isBroken) continue;
    const spec = getBuildingInteractionSpec(evZoneId);
    if (!spec) continue;
    const b = getZoneScaffoldBounds(evZoneId, state);
    const pt = projectWorldToScreen(b.cx, b.h + 1.0, b.cz, width, height);
    if (!pt) continue;
    const lbl = L(spec.eventTitleRu, spec.eventTitleEn);
    queuePin(70, `bldev:${evZoneId}`, 'button', 'taxi-beacon-pin manual', { 'data-action': 'building-interact', 'data-zone': evZoneId }, pt.x, pt.y, `bev:${evObj.mode}:${lbl}`, 'bolt', lbl);
  }

  // Sort by priority (Поломка > Нет водителя > Событие > Перерыв), enforce hard cap + AABB collision dedup
  pinCandidates.sort((a, b) => b.prio - a.prio);
  const maxPins = isCompactHud ? 3 : 6;
  const placedBoxes = [];
  const boxW = isCompactHud ? 30 : 104;
  const boxH = isCompactHud ? 30 : 24;
  for (const cand of pinCandidates) {
    if (placedBoxes.length >= maxPins) break;
    const collides = placedBoxes.some((b) => Math.abs(b.x - cand.x) < boxW && Math.abs(b.y - cand.y) < boxH);
    if (collides) continue;
    placedBoxes.push({ x: cand.x, y: cand.y });
    const attrs = cand.attrs ? { ...cand.attrs, title: cand.title } : { title: cand.title };
    upsertMarker(cand.key, cand.tag, cand.cls, attrs, cand.x, cand.y, cand.contentKey, cand.renderHtml);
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
      fb.exclusive ? 'scene-float-text is-exclusive' : 'scene-float-text',
      null,
      Math.round(sx),
      Math.round(sy - p * 38),
      'static',
      () => {
        const cleanText = String(fb.text || '').replace(/[^\p{L}\p{N}\s+−•★%$.,:!()\[\]-]/gu, '').trim();
        return `<strong>${escapeMarkerHtml(cleanText || fb.text)}</strong>`;
      },
      alpha.toFixed(2),
      fb.color || ''
    );
  }

  // 6. Active 3D Street & Sky Bonus Events (with off-screen edge arrows)
  const evSnap = getActive3DEventsSnapshot();
  const clampEdgePt = (pt, fallbackDir) => {
    const padX = 46;
    const padY = 82;
    if (!pt) {
      return { x: fallbackDir > 0 ? padX : width - padX, y: Math.round(height * 0.42), off: true, dir: fallbackDir > 0 ? '◀' : '▶' };
    }
    const offLeft = pt.x < padX;
    const offRight = pt.x > width - padX;
    const offTop = pt.y < padY;
    const offBot = pt.y > height - padY;
    if (!offLeft && !offRight && !offTop && !offBot) {
      return { x: Math.round(pt.x), y: Math.round(pt.y), off: false, dir: '▼' };
    }
    return {
      x: Math.round(clamp(pt.x, padX, width - padX)),
      y: Math.round(clamp(pt.y, padY, height - padY)),
      off: true,
      dir: offLeft ? '◀' : offRight ? '▶' : offTop ? '▲' : '▼'
    };
  };
  if (evSnap.cashVan) {
    const rawPt = projectWorldToScreen(evSnap.cashVan.x, 3.2, evSnap.cashVan.z, width, height);
    const ePt = clampEdgePt(rawPt, evSnap.cashVan.x < 0 ? 1 : -1);
    upsertMarker(
      'ev3d:van',
      'div',
      `event-3d-beacon event-van${ePt.off ? ' offscreen-edge' : ''}`,
      {},
      ePt.x,
      ePt.y,
      `evvan:${evSnap.cashVan.id}:${ePt.dir}:${lastAppliedLang}`,
      () => `<span class="ev-beacon-icon">${colorSvg('money', 16)}</span><span>${L('ФУРГОН', 'CASH VAN')}</span><span class="ev-beacon-arrow">${ePt.dir}</span>`
    );
  }
  if (evSnap.skyBlimp) {
    const rawPt = projectWorldToScreen(evSnap.skyBlimp.x, evSnap.skyBlimp.y - 2.6, evSnap.skyBlimp.z, width, height);
    const ePt = clampEdgePt(rawPt, evSnap.skyBlimp.x < 0 ? 1 : -1);
    upsertMarker(
      'ev3d:blimp',
      'div',
      `event-3d-beacon event-blimp${ePt.off ? ' offscreen-edge' : ''}`,
      {},
      ePt.x,
      ePt.y,
      `evblimp:${evSnap.skyBlimp.id}:${ePt.dir}:${lastAppliedLang}`,
      () => `<span class="ev-beacon-icon">${colorSvg('blimp', 16)}</span><span>2× 5${L('м', 'm')}</span><span class="ev-beacon-arrow">${ePt.dir}</span>`
    );
  }
  if (evSnap.microSpot) {
    const pt = projectWorldToScreen(evSnap.microSpot.x, 2.55, evSnap.microSpot.z, width, height);
    if (pt) {
      const m = evSnap.microSpot;
      const lbl = m.kind === 'green_wave'
        ? `${colorSvg('dot_green', 13)} ${L('Волна', 'Wave')}`
        : m.kind === 'vip_hail'
          ? `${colorSvg('sparkle', 13)} VIP`
          : colorSvg('briefcase', 15);
      const ePt = clampEdgePt(pt, m.x < 0 ? 1 : -1);
      upsertMarker(
        'ev3d:micro',
        'div',
        `event-3d-beacon event-micro${isCompactHud ? ' event-3d-beacon--compact' : ''}`,
        {},
        ePt.x,
        ePt.y,
        `evmicro:${m.id}:${lbl}`,
        () => `<span>${lbl}</span><span class="ev-beacon-arrow">▼</span>`
      );
    }
  }

  // 7. Subtle spatial goal hologram over the next logical empty slot/building (Days 1-3)
  if ((state.gameTime?.day || 1) <= 3 && !state.runtime?.guidedTutorial?.active) {
    let bestSlot = null;
    for (const sid of getCityLotIds()) {
      if (state.buildSlots?.[sid]?.buildingId) continue;
      const cfg = getSlotConfig(sid);
      if (!cfg || !isLandSectorOwned(cfg.sectorId)) continue;
      const cost = isSlotOwned(sid) ? 0 : getBuildSlotPurchaseCost(sid);
      if (!bestSlot || cost < bestSlot.cost) {
        bestSlot = { sid, cfg, cost };
      }
    }
    if (bestSlot) {
      const pt = projectWorldToScreen(bestSlot.cfg.x, 2.1, bestSlot.cfg.z, width, height);
      if (pt && pt.x > 40 && pt.x < width - 40 && pt.y > 108 && pt.y < height - 74) {
        const goalLbl = bestSlot.cost > 0 ? `$${bestSlot.cost}` : L('Построить', 'Build');
        upsertMarker(
          'goal:slot',
          'button',
          'spatial-goal-holo',
          { 'data-action': 'inspect-slot', 'data-slot': bestSlot.sid },
          Math.round(pt.x),
          Math.round(pt.y),
          `goal:${bestSlot.sid}:${goalLbl}`,
          () => `${svgIcon('building', 12)}<span>${escapeMarkerHtml(goalLbl)}</span>`
        );
      }
    }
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
  renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  if (sunLight) {
    sunLight.castShadow = !low;
    const isMobile = getDeviceProfile().isMobile;
    const mapSize = low || isMobile ? 1024 : 2048;
    if (sunLight.shadow.mapSize.x !== mapSize) {
      sunLight.shadow.mapSize.set(mapSize, mapSize);
      sunLight.shadow.map?.dispose();
      sunLight.shadow.map = null;
    }
  }
  lastLightingKey = '';
  lastShadowKey = '';
  lastStreetLightsState = null;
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
  const sPart = Object.values(state.buildSlots || {})
    .map((s) => `${s.id}:${s.owned ? 1 : 0}:${s.buildingId || ''}`)
    .join('|');
  return `${state.activeCityId || 'suburbia'}__${getCurrentPark()?.name || ''}__f${getParkFenceLevel(state)}__${zPart}__${sPart}__${state.settings.lang}`;
}

function clearSceneActorsAndMarkers() {
  for (const actor of taxiActors.values()) {
    scene?.remove(actor.group);
    disposeObject3D(actor.group);
  }
  taxiActors.clear();
  for (const sp of exclSparkPool) scene?.remove(sp.mesh);
  exclSparkPool.length = 0;
  for (const actor of deliveryActors.values()) {
    scene?.remove(actor.group);
    disposeObject3D(actor.group);
  }
  deliveryActors.clear();
  for (const actor of staffActors.values()) {
    scene?.remove(actor.group);
    disposeObject3D(actor.group);
  }
  staffActors.clear();
  for (const actor of driverBreakActors.values()) {
    scene?.remove(actor.group);
    disposeObject3D(actor.group);
  }
  driverBreakActors.clear();
  breakSlotAssignments.clear();
  for (const v of commercialVisitors) {
    scene?.remove(v.group);
    disposeObject3D(v.group);
    scene?.remove(v.ped.group);
    disposeObject3D(v.ped.group);
  }
  commercialVisitors.length = 0;
  for (const p of visitorPool) {
    scene?.remove(p.built.group);
    disposeObject3D(p.built.group);
    scene?.remove(p.ped.group);
    disposeObject3D(p.ped.group);
  }
  visitorPool.length = 0;
  visitorSpawnAcc = 1.0;
  for (const entry of markerNodes.values()) entry.el.remove();
  markerNodes.clear();
  hoveredCarId = null;
  lastHoveredPickKey = '';
  if (hoverHighlightMesh) hoverHighlightMesh.visible = false;
  if (carHoverHighlightRig) carHoverHighlightRig.group.visible = false;
  if (carSelectedHighlightRig) carSelectedHighlightRig.group.visible = false;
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
  renderer.shadowMap.type = settings.lowGraphics ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  // Live shadow updates so moving cars never leave frozen/ghost shadows
  renderer.shadowMap.autoUpdate = !settings.lowGraphics;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
  canvas.addEventListener('webglcontextrestored', () => { shadowNeedsUpdate = true; sceneDirty = true; }, false);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { shadowNeedsUpdate = true; sceneDirty = true; }
    });
  }
  setTextureMaxAnisotropy(renderer.capabilities?.getMaxAnisotropy?.() || 2);
  initModels3D((kind, id) => {
    // Clear zonesSignature so arriving Sculta GLBs ALWAYS replace procedural fallback buildings on startup
    if (kind === 'buildings') {
      zonesSignature = '';
      zonesDirty = true;
      buildingsGlbDirtyAt = performance.now() + 180;
    } else if (kind === 'env' && STATIC_ENV_GLBS.has(id)) {
      envGlbDirtyAt = performance.now() + 260;
    } else if (kind === 'env' && (id === 'event_cash_van' || id === 'event_sky_blimp' || id === 'event_briefcase')) {
      eventRigsGlbKey = '';
    }
    sceneDirty = true;
  }).finally(() => {
    zonesSignature = '';
    zonesDirty = true;
    buildingsGlbDirtyAt = 0;
    rebuildStaticEnvironment();
    rebuildDynamicZones();
    zonesSignature = computeZonesSignature(getState());
    shadowNeedsUpdate = true;
    sceneDirty = true;
  });

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#b8c8be');
  scene.fog = new THREE.Fog('#b8c8be', 78, 178);

  camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 360);
  syncCameraTransform();

  hemiLight = new THREE.HemisphereLight(0xe2f1ff, 0x262b36, 0.78);
  scene.add(hemiLight);

  sunLight = new THREE.DirectionalLight(0xfffbeb, 1.08);
  sunLight.position.set(36, 48, 28);
  sunLight.castShadow = !settings.lowGraphics;
  const initMapSize = !settings.lowGraphics && !getDeviceProfile().isMobile ? 2048 : 1024;
  sunLight.shadow.mapSize.set(initMapSize, initMapSize);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 165;
  const d = 60;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);

  // 3 лёгких динамических точечных светильника для ночного освещения двора
  yardHubLight = new THREE.PointLight(0x7dd3fc, 0, 26, 1.6);
  serviceBayLight = new THREE.PointLight(0xffe58f, 0, 28, 1.6);
  smokingZoneLight = new THREE.PointLight(0xfbbf24, 0, 18, 1.7);
  scene.add(yardHubLight, serviceBayLight, smokingZoneLight);

  const groundMat = new THREE.MeshLambertMaterial({ color: '#7cb84b', map: getGrassTexture() || null });
  applyWorldSurfaceShader(groundMat, { snowStrength: 0.98, isGround: true });
  groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(640, 640), groundMat);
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

  carHoverHighlightRig = createCarHighlightRig({
    colorHex: 0xffd54f,
    wireHex: 0xffe082,
    borderThickness: 0.14,
    glowOpacity: 0.42,
    showBeacon: false
  });
  scene.add(carHoverHighlightRig.group);

  carSelectedHighlightRig = createCarHighlightRig({
    colorHex: 0x38bdf8,
    wireHex: 0x7dd3fc,
    borderThickness: 0.19,
    glowOpacity: 0.58,
    showBeacon: true
  });
  scene.add(carSelectedHighlightRig.group);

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
  subscribe('modal_changed', () => {
    sceneDirty = true;
    markersForceUpdate = true;
  });
  subscribe('waybill_changed', () => { markersForceUpdate = true; });
  subscribe('floating_feedback', () => {
    if (!isBackgroundSim()) markersForceUpdate = true;
  });

  subscribe('season_changed', () => {
    if (!isBackgroundSim()) {
      lastLightingKey = '';
      lastShadowKey = '';
      lastStreetLightsState = null;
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
    cachedObstaclesKey = '';
    lastLightingKey = '';
    lastShadowKey = '';
    lastStreetLightsState = null;
    lastWeatherSeason = -1;
    zonesSignature = '';
    rebuildStaticEnvironment();
    rebuildDynamicZones();
    zonesSignature = computeZonesSignature(getState());
    resetCameraView(true);
  };
  subscribe('active_city_changed', rebuildWholeSceneForState);
  subscribe('state_hydrated', rebuildWholeSceneForState);
  subscribe('state_reset', rebuildWholeSceneForState);
  subscribe('zone_upgraded_bounce', (p) => {
    if (p?.zoneId) zoneBounceTimers.set(p.zoneId, 0.45);
  });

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
      markersForceUpdate = true;
      sceneDirty = true;
    }
  });

  onLangChange((nextLang) => {
    if (nextLang !== lastAppliedLang) {
      lastAppliedLang = nextLang;
      rebuildStaticEnvironment();
      zonesDirty = true;
      rebuildDynamicZones();
      zonesSignature = computeZonesSignature(getState());
    }
    markersForceUpdate = true;
    sceneDirty = true;
  });
}

function ensureStreetEventRigs() {
  if (!scene) return;
  const wantKey = `${hasEnvGlb('event_cash_van') ? 1 : 0}${hasEnvGlb('event_sky_blimp') ? 1 : 0}${hasEnvGlb('event_briefcase') ? 1 : 0}`;
  const curLang = lastAppliedLang || getState().settings?.lang || 'ru';
  if ((eventRigsGlbKey && eventRigsGlbKey !== wantKey) || (eventRigsLang && eventRigsLang !== curLang)) {
    for (const r of [cashVanRig, skyBlimpRig, microSpotRig]) {
      if (r) { scene.remove(r); disposeObject3D(r); }
    }
    cashVanRig = null; skyBlimpRig = null; microSpotRig = null;
  }
  eventRigsGlbKey = wantKey;
  eventRigsLang = curLang;
  if (!cashVanRig) {
    cashVanRig = new THREE.Group();
    const glbVan = cloneEnvGlb('event_cash_van', { scale: 1.0, rotY: Math.PI * 0.5, baseY: 0.0 });
    if (glbVan) {
      const vb = new THREE.Box3().setFromObject(glbVan);
      const vs = new THREE.Vector3();
      vb.getSize(vs);
      const sc = 5.4 / Math.max(0.1, vs.x);
      glbVan.scale.setScalar(sc);
      const wheels = [];
      glbVan.traverse((o) => {
        if (/^wheel[_-]?(fl|fr|rl|rr)$/i.test(o.name || '')) wheels.push(o);
      });
      cashVanRig.userData.wheels = wheels;
      cashVanRig.add(glbVan);
      // Iconic armored security side emblems mounted flush on both vault flanks
      const bankLbl = L('$ БАНК', '$ BANK');
      addSignBoard(cashVanRig, bankLbl, 1.95, 0.52, '#14532d', '#fde047', -1.25, 1.80, 1.24, 0, { renderer });
      addSignBoard(cashVanRig, bankLbl, 1.95, 0.52, '#14532d', '#fde047', -1.25, 1.80, -1.24, Math.PI, { renderer });
      // Animated flashing roof beacon glow discs
      const flashA = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.20, 0.40),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      flashA.position.set(0.48, 2.52, 0.28);
      const flashB = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.20, 0.40),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      flashB.position.set(0.48, 2.52, -0.28);
      cashVanRig.add(flashA, flashB);
      cashVanRig.userData.flashA = flashA;
      cashVanRig.userData.flashB = flashB;
    } else {
    // Armored Bank Truck chassis & bumpers
    addBox(cashVanRig, 4.75, 0.28, 2.02, '#334155', -0.05, 0.34, 0);
    addBox(cashVanRig, 0.24, 0.28, 2.08, '#cbd5e1', 2.38, 0.36, 0, { castShadow: false });
    addBox(cashVanRig, 0.22, 0.26, 2.06, '#64748b', -2.42, 0.36, 0, { castShadow: false });

    // 4 heavy armored wheels + alloy hubs
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 14);
    const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.34, 10);
    for (const [wx, wz] of [[1.48, 1.0], [1.48, -1.0], [-1.35, 1.0], [-1.35, -1.0]]) {
      const tire = new THREE.Mesh(wheelGeo, getLambertMat('#111827'));
      tire.rotation.x = Math.PI * 0.5;
      tire.position.set(wx, 0.42, wz);
      tire.castShadow = true;
      cashVanRig.add(tire);
      const hub = new THREE.Mesh(hubGeo, getLambertMat('#cbd5e1'));
      hub.rotation.x = Math.PI * 0.5;
      hub.position.set(wx, 0.42, wz);
      cashVanRig.add(hub);
    }

    // Front armored hood + cab
    addBox(cashVanRig, 1.05, 0.84, 1.88, '#1e3a8a', 1.82, 0.58, 0);
    addBox(cashVanRig, 0.16, 0.46, 1.38, '#64748b', 2.35, 0.78, 0, { castShadow: false }); // radiator grille
    addBox(cashVanRig, 1.32, 1.48, 1.92, '#1d4ed8', 1.02, 0.58, 0); // armored driver cab
    // Windshield & side windows
    addBox(cashVanRig, 0.14, 0.56, 1.66, '#7dd3fc', 1.66, 1.38, 0, { castShadow: false });
    addBox(cashVanRig, 0.84, 0.48, 1.96, '#7dd3fc', 1.04, 1.40, 0, { castShadow: false });
    // Headlights & taillights
    addBox(cashVanRig, 0.10, 0.22, 0.34, '#fef08a', 2.36, 0.72, 0.68, { castShadow: false });
    addBox(cashVanRig, 0.10, 0.22, 0.34, '#fef08a', 2.36, 0.72, -0.68, { castShadow: false });
    addBox(cashVanRig, 0.10, 0.24, 0.32, '#ef4444', -2.35, 0.74, 0.72, { castShadow: false });
    addBox(cashVanRig, 0.10, 0.24, 0.32, '#ef4444', -2.35, 0.74, -0.72, { castShadow: false });

    // Tall Armored Vault Rear Box
    addBox(cashVanRig, 2.95, 1.86, 2.02, '#1e3a8a', -0.82, 0.58, 0);
    // Gold security stripe + steel side ribs + rear vault doors
    addBox(cashVanRig, 3.00, 0.24, 2.06, '#fbbf24', -0.82, 1.12, 0, { castShadow: false });
    addBox(cashVanRig, 0.12, 1.66, 2.06, '#334155', 0.15, 0.66, 0, { castShadow: false });
    addBox(cashVanRig, 0.12, 1.66, 2.06, '#334155', -1.80, 0.66, 0, { castShadow: false });
    addBox(cashVanRig, 0.12, 1.48, 1.62, '#475569', -2.30, 0.68, 0, { castShadow: false });
    addBox(cashVanRig, 0.14, 1.48, 0.08, '#94a3b8', -2.31, 0.68, 0, { castShadow: false });
    // Bold "$ BANK" side signs
    addSignBoard(cashVanRig, '$ BANK', 1.85, 0.54, '#0f172a', '#fbbf24', -0.82, 1.86, 0.96, 0);
    addSignBoard(cashVanRig, '$ BANK', 1.85, 0.54, '#0f172a', '#fbbf24', -0.82, 1.86, -0.96, Math.PI);

    // Roof Lightbar Siren (amber + sky rotating beacon)
    const siren = new THREE.Group();
    siren.position.set(1.06, 2.12, 0);
    addBox(siren, 0.32, 0.22, 0.42, '#fbbf24', 0, 0, 0.26, { castShadow: false });
    addBox(siren, 0.32, 0.22, 0.42, '#38bdf8', 0, 0, -0.26, { castShadow: false });
    cashVanRig.add(siren);
    cashVanRig.userData.siren = siren;
    }

    // Generous click hitbox for easy raycast capture
    const vanHitbox = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.4, 3.2), PICK_MAT);
    vanHitbox.position.set(0, 1.4, 0);
    cashVanRig.add(vanHitbox);

    cashVanRig.visible = false;
    scene.add(cashVanRig);
  }
  if (!skyBlimpRig) {
    skyBlimpRig = new THREE.Group();
    const glbBlimp = cloneEnvGlb('event_sky_blimp', { scale: 1.0, rotY: Math.PI * 0.5, baseY: -2.2 });
    if (glbBlimp) {
      const bb = new THREE.Box3().setFromObject(glbBlimp);
      const bs = new THREE.Vector3();
      bb.getSize(bs);
      glbBlimp.scale.setScalar(8.6 / Math.max(0.1, bs.x));
      skyBlimpRig.add(glbBlimp);
    } else {
      const hull = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.75, 4.4, 8, 14),
        getLambertMat('#fbbf24')
      );
      hull.rotation.z = Math.PI * 0.5;
      hull.castShadow = true;
      skyBlimpRig.add(hull);
      addBox(skyBlimpRig, 2.6, 0.85, 1.15, '#1e293b', 0, -2.05, 0);
      addBox(skyBlimpRig, 1.4, 1.35, 0.14, '#ef4444', -3.0, 0.9, 0, { castShadow: false });
      addBox(skyBlimpRig, 1.2, 0.14, 1.9, '#ef4444', -3.0, 0, 0, { castShadow: false });
    }
    const blimpHitbox = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.2, 4.8), PICK_MAT);
    skyBlimpRig.add(blimpHitbox);
    skyBlimpRig.visible = false;
    scene.add(skyBlimpRig);
  }
  if (!microSpotRig) {
    microSpotRig = new THREE.Group();
    const caseGroup = new THREE.Group();
    caseGroup.position.set(0, 0.78, 0);
    const glbCase = cloneEnvGlb('event_briefcase', { scale: 1.0, baseY: -0.4 });
    if (glbCase) {
      const cb = new THREE.Box3().setFromObject(glbCase);
      const cs = new THREE.Vector3();
      cb.getSize(cs);
      glbCase.scale.setScalar(1.3 / Math.max(0.1, Math.max(cs.x, cs.z)));
      caseGroup.add(glbCase);
    } else {
      addBox(caseGroup, 1.22, 0.82, 0.50, '#d97706', 0, -0.41, 0);
      addBox(caseGroup, 1.26, 0.14, 0.54, '#fde047', 0, 0.02, 0, { castShadow: false });
      addBox(caseGroup, 0.18, 0.22, 0.56, '#fde047', -0.34, -0.05, 0, { castShadow: false });
      addBox(caseGroup, 0.18, 0.22, 0.56, '#fde047', 0.34, -0.05, 0, { castShadow: false });
      addBox(caseGroup, 0.44, 0.18, 0.18, '#78350f', 0, 0.42, 0, { castShadow: false });
    }
    microSpotRig.add(caseGroup);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.85, 3.2, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    beam.position.y = 1.65;
    microSpotRig.add(beam);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.32, 24),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.08;
    microSpotRig.add(ring);

    const microHitbox = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.0, 3.4), PICK_MAT);
    microHitbox.position.set(0, 1.3, 0);
    microSpotRig.add(microHitbox);

    microSpotRig.userData.caseBody = caseGroup;
    microSpotRig.userData.ring = ring;
    microSpotRig.visible = false;
    scene.add(microSpotRig);
  }
}

function updateGarageDoors(state, dtSec) {
  if (!garageDoors.length) return;
  const cars = state?.cars || [];
  const k = 1 - Math.exp(-6.5 * Math.max(0.016, dtSec));

  for (let i = 0; i < garageDoors.length; i += 1) {
    const gd = garageDoors[i];
    let wantOpen = false;
    for (let c = 0; c < cars.length; c += 1) {
      const car = cars[c];
      const actor = taxiActors.get(car.id);
      if (!actor || !actor.group?.visible) continue;
      const distToDoor = Math.hypot(actor.x - gd.worldX, actor.z - gd.worldZ);
      const isThisBay =
        car.serviceTask &&
        car.serviceTask.zoneId === gd.zoneId &&
        ((car.serviceTask.baySlotIndex || 0) % Math.max(1, gd.bayCount)) === gd.bayIndex;
      if ((isThisBay && distToDoor < 9.5) || distToDoor < 3.6) {
        wantOpen = true;
        break;
      }
    }
    const target = wantOpen ? 1 : 0;
    if (Math.abs(target - gd.openAmt) > 0.002) {
      gd.openAmt += (target - gd.openAmt) * k;
      gd.doorPivot.scale.y = 1 - gd.openAmt * 0.91;
      sceneDirty = true;
    } else if (gd.openAmt !== target) {
      gd.openAmt = target;
      gd.doorPivot.scale.y = 1 - gd.openAmt * 0.91;
      sceneDirty = true;
    }
  }
}

function updateStreetEventsVisuals(tSec) {
  const evSnap = getActive3DEventsSnapshot();
  if (evSnap.cashVan || evSnap.skyBlimp || evSnap.microSpot) {
    ensureStreetEventRigs();
  }
  if (cashVanRig) {
    if (evSnap.cashVan) {
      cashVanRig.visible = true;
      cashVanRig.position.set(evSnap.cashVan.x, 0.08, evSnap.cashVan.z);
      cashVanRig.rotation.y = evSnap.cashVan.dir > 0 ? 0 : Math.PI;
      if (cashVanRig.userData.siren) {
        cashVanRig.userData.siren.rotation.y = tSec * 8;
      }
      if (cashVanRig.userData.wheels) {
        const spin = evSnap.cashVan.dir > 0 ? tSec * 7.5 : -tSec * 7.5;
        for (const w of cashVanRig.userData.wheels) w.rotation.x = spin;
      }
      if (cashVanRig.userData.flashA && cashVanRig.userData.flashB) {
        const blink = Math.floor(tSec * 6) % 2 === 0;
        cashVanRig.userData.flashA.visible = blink;
        cashVanRig.userData.flashB.visible = !blink;
      }
      sceneDirty = true;
    } else {
      cashVanRig.visible = false;
    }
  }
  if (skyBlimpRig) {
    if (evSnap.skyBlimp) {
      skyBlimpRig.visible = true;
      skyBlimpRig.position.set(
        evSnap.skyBlimp.x,
        evSnap.skyBlimp.y + Math.sin(tSec * 1.6) * 0.65,
        evSnap.skyBlimp.z
      );
      skyBlimpRig.rotation.y = evSnap.skyBlimp.dir > 0 ? 0 : Math.PI;
      sceneDirty = true;
    } else {
      skyBlimpRig.visible = false;
    }
  }
  if (microSpotRig) {
    if (evSnap.microSpot) {
      microSpotRig.visible = true;
      microSpotRig.position.set(evSnap.microSpot.x, 0.08, evSnap.microSpot.z);
      if (microSpotRig.userData.caseBody) {
        microSpotRig.userData.caseBody.rotation.y = tSec * 2.4;
        microSpotRig.userData.caseBody.position.y = 0.75 + Math.sin(tSec * 4.2) * 0.22;
      }
      if (microSpotRig.userData.ring) {
        const s = 1 + Math.sin(tSec * 5) * 0.14;
        microSpotRig.userData.ring.scale.setScalar(s);
        microSpotRig.userData.ring.material.color.setHex(
          evSnap.microSpot.kind === 'green_wave' ? 0x22c55e : evSnap.microSpot.kind === 'vip_hail' ? 0xf59e0b : 0x38bdf8
        );
      }
      sceneDirty = true;
    } else {
      microSpotRig.visible = false;
    }
  }
}

export function renderTerritoryFrame(realDtSec) {
  if (!renderer || !scene || !camera) return;
  const state = getState();
  const clampedRealDt = Math.min(0.08, Math.max(0, realDtSec));
  stepCameraSmoothing(clampedRealDt);
  const simSpeed = state.runtime.isPaused ? 0 : (state.runtime.simSpeed || 1);
  const simDt = Math.min(0.36, clampedRealDt * simSpeed);

  if (simDt > 0) {
    animClock += simDt;
    peopleAnimClock += clampedRealDt * Math.min(1.65, Math.max(1.0, simSpeed * 0.55));
  }

  if (zonesDirty) {
    zonesDirty = false;
    const sig = computeZonesSignature(state);
    if (sig !== zonesSignature) {
      zonesSignature = sig;
      const scSig = computeStreetCutoutSignature(state, getCurrentCityConfig());
      if (scSig !== lastStreetCutoutSig) {
        rebuildStaticEnvironment();
      }
      rebuildDynamicZones();
    }
  }

  const lowGfx = Boolean(state.settings?.lowGraphics);
  const minuteFloat = state.gameTime.minuteOfDay || 0;
  const light = getSkyLightingState(minuteFloat, state.gameTime.seasonIndex);
  const lightingKey = `${state.gameTime.seasonIndex}|${Math.floor(minuteFloat / 6)}|${lowGfx ? 1 : 0}`;
  if (lightingKey !== lastLightingKey) {
    lastLightingKey = lightingKey;
    scene.background.set(light.fogColor);
    scene.fog.color.set(light.fogColor);
    groundMesh.material.color.set(light.groundColor);
    sunLight.intensity = light.sunIntensity;
    hemiLight.intensity = light.ambientIntensity;

    // Плавная дуга солнца / луны и оттенок света по времени суток
    const min = minuteFloat;
    const isNight = min < 330 || min > 1230;
    const isGolden = (min >= 330 && min <= 495) || (min >= 1080 && min <= 1230);
    sunLight.color.setHex(isNight ? 0xb4ccf5 : isGolden ? 0xffcb8c : 0xfffbeb);
    const sunArc = ((clamp(min, 330, 1230) - 330) / 900) * Math.PI - Math.PI * 0.5;
    sunLight.position.set(isNight ? -26 : Math.sin(sunArc) * 44, isNight ? 44 : 36 + Math.cos(sunArc) * 18, 28);
    setBuildingNightEmissive(light.streetLights ? 1.18 : isGolden ? 0.45 : 0.0);
    setGlbNightEmissive(light.streetLights ? 1.18 : isGolden ? 0.50 : 0.08);

    const nightLightsActive = light.streetLights && !lowGfx;
    if (yardHubLight) {
      yardHubLight.color.setHex(0xffd28a);
      yardHubLight.intensity = nightLightsActive ? 2.15 : 0;
    }
    if (serviceBayLight) {
      serviceBayLight.color.setHex(0xffd99e);
      serviceBayLight.intensity = nightLightsActive ? 1.95 : 0;
    }
    if (smokingZoneLight) {
      smokingZoneLight.color.setHex(0xffc978);
      smokingZoneLight.intensity = nightLightsActive ? 1.55 : 0;
    }

    if (lastStreetLightsState !== light.streetLights) {
      lastStreetLightsState = light.streetLights;
      for (const bulb of lampBulbs) bulb.visible = light.streetLights;
      for (const glow of staticNightGlowMeshes) glow.visible = light.streetLights;
      for (const glow of zoneNightGlowMeshes) glow.visible = light.streetLights;
      for (const wMat of nightWindowMatCache.values()) {
        wMat.color.setHex(light.streetLights ? (wMat.userData?.litHex || 0xfef08a) : (wMat.userData?.dayHex || 0x334155));
      }
      setVehicleShadowOpacity(light.streetLights ? 0.34 : 0.50);
    }
    const shadowKey = `${state.gameTime.seasonIndex}|${Math.floor(minuteFloat / 30)}|${lowGfx ? 1 : 0}`;
    if (shadowKey !== lastShadowKey) {
      lastShadowKey = shadowKey;
      shadowNeedsUpdate = true;
    }
    sceneDirty = true;
  }

  if (buildingsGlbDirtyAt && performance.now() >= buildingsGlbDirtyAt) {
    buildingsGlbDirtyAt = 0;
    zonesSignature = '';
    zonesDirty = true;
  }
  if (envGlbDirtyAt && performance.now() >= envGlbDirtyAt) {
    envGlbDirtyAt = 0;
    rebuildStaticEnvironment();
    sceneDirty = true;
  }
  const brushes = getSpinningWashBrushes();
  if (brushes.length > 0 && !document.hidden && !isBackgroundSim()) {
    for (let i = 0; i < brushes.length; i += 1) {
      brushes[i].rotation.y = animClock * 4.5 + i * 1.1;
    }
  }
  if (animatedWaterTextures.length > 0 && !document.hidden && !isBackgroundSim()) {
    for (let i = 0; i < animatedWaterTextures.length; i += 1) {
      const wt = animatedWaterTextures[i];
      wt.tex.offset.x = (wt.tex.offset.x + wt.vx * clampedRealDt) % 1;
      wt.tex.offset.y = (wt.tex.offset.y + wt.vy * clampedRealDt) % 1;
    }
    sceneDirty = true;
  }
  if (trafficLightSignals.length > 0) {
    const cycleSec = animClock % 14.0;
    const nsGreen = cycleSec < 5.6;
    const nsAmber = cycleSec >= 5.6 && cycleSec < 7.0;
    const ewGreen = cycleSec >= 7.0 && cycleSec < 12.6;
    const ewAmber = cycleSec >= 12.6;
    for (let i = 0; i < trafficLightSignals.length; i += 1) {
      const sig = trafficLightSignals[i];
      if (sig.axisGroup === 'ns') {
        sig.green.visible = nsGreen;
        sig.amber.visible = nsAmber;
        sig.red.visible = !nsGreen && !nsAmber;
      } else {
        sig.green.visible = ewGreen;
        sig.amber.visible = ewAmber;
        sig.red.visible = !ewGreen && !ewAmber;
      }
    }
  }

  if (simDt > 0 || sceneDirty) {
    if (simDt > 0) rebuildFrameVehicles(state);
    updateFleetActors(state, simDt, light.streetLights, lowGfx);
    updateSupplyDeliveries(state, simDt, light.streetLights, lowGfx);
    tickCommercialVisitors(state, simDt, light.streetLights, lowGfx);
    updateLivingPeopleActors(state, simDt);
    updateGarageDoors(state, simDt || clampedRealDt);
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
      const hCyc = (peopleAnimClock * 1.15 + ca.phase) % 1;
      const hLift = hCyc < 0.55
        ? (hCyc / 0.55)
        : hCyc < 0.72
          ? 1 - ((hCyc - 0.55) / 0.17)
          : 0;
      ca.hammerArm.rotation.x = -0.15 + hLift * 0.82;
      const dp = (animClock * 0.85 + ca.phase) % 1;
      ca.dustMesh.position.y = 0.6 + dp * 2.1;
      ca.dustMesh.scale.setScalar(0.65 + dp * 0.9);
      ca.dustMesh.rotation.y += simDt * 1.6;
    }
    for (const ia of inflatableAnimators) {
      const t = animClock * 4.4 + ia.phase;
      if (ia.root) {
        const bSy = ia.baseScaleY || 1.0;
        ia.root.scale.y = bSy * (1 + Math.sin(t * 2.1) * 0.035);
      }
      if (ia.segs[0]) {
        ia.segs[0].rotation.z = Math.sin(t) * 0.14;
        ia.segs[0].rotation.x = Math.cos(t * 0.85) * 0.10;
      }
      if (ia.segs[1]) {
        ia.segs[1].rotation.z = Math.sin(t + 0.95) * 0.22;
        ia.segs[1].rotation.x = Math.cos(t * 1.15 + 0.7) * 0.16;
      }
      if (ia.segs[2]) {
        ia.segs[2].rotation.z = Math.sin(t + 1.9) * 0.26;
        ia.segs[2].rotation.x = Math.cos(t * 1.4 + 1.3) * 0.20;
      }
      if (ia.head) {
        ia.head.rotation.z = Math.sin(t * 2.3 + 2.4) * 0.28;
        ia.head.rotation.x = Math.cos(t * 2.7 + 1.1) * 0.18;
      }
      if (ia.leftArm) {
        ia.leftArm.rotation.z = 0.55 + Math.sin(t * 2.1 + 0.4) * 0.72;
        ia.leftArm.rotation.x = Math.cos(t * 1.6) * 0.32;
      }
      if (ia.leftTip) {
        ia.leftTip.rotation.z = Math.sin(t * 3.1 + 1.3) * 0.65;
      }
      if (ia.rightArm) {
        ia.rightArm.rotation.z = -0.55 - Math.sin(t * 1.95 + 1.9) * 0.72;
        ia.rightArm.rotation.x = Math.sin(t * 1.45) * 0.32;
      }
      if (ia.rightTip) {
        ia.rightTip.rotation.z = -Math.sin(t * 2.9 + 2.2) * 0.65;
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
      if (tv.dir > 0 && tv.x > HORIZON_X) {
        tv.x = -HORIZON_X;
        tv.latOffset = 0;
      }
      if (tv.dir < 0 && tv.x < -HORIZON_X) {
        tv.x = HORIZON_X;
        tv.latOffset = 0;
      }
      tv.group.position.set(tv.x, 0.08, tv.z + tv.latOffset);
      tv.group.rotation.y = tv.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      for (const w of tv.wheels) w.rotation.x -= dist / 0.23;
      setVehicleLightsVisible(tv, light.streetLights, light.streetLights, lowGfx);
    }
    tickCityLifeActors(simDt, light.streetLights, lowGfx);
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
  // Progressive winter snow coverage: ground blankets quickly, buildings/roofs accumulate gradually, melts in spring
  const dayInSeason = getDayWithinSeason(state.gameTime.day || 1);
  const targetSnow = state.gameTime.seasonIndex === 3
    ? clamp(0.38 + ((dayInSeason - 1) * 1440 + minuteFloat) / 1440 * 0.62, 0.38, 1.0)
    : 0.0;
  const curSnow = sharedSnowUniform.value;
  if (Math.abs(targetSnow - curSnow) > 0.002) {
    const step = simDt > 0 ? Math.min(1, simDt * (targetSnow > curSnow ? 0.14 : 0.22)) : 0.08;
    sharedSnowUniform.value = curSnow + (targetSnow - curSnow) * step;
    sceneDirty = true;
  }

  const nowMs = performance.now();
  updateStreetEventsVisuals(nowMs * 0.001);
  if (zoneBounceTimers.size > 0) {
    for (const [zId, rem] of zoneBounceTimers.entries()) {
      const next = Math.max(0, rem - clampedRealDt);
      const t = 1 - next / 0.45;
      const scaleY = next <= 0 ? 1 : 1 + Math.sin(t * Math.PI) * 0.16;
      for (const target of clickablePickTargets) {
        if (target.zoneId === zId && target.group) {
          target.group.scale.y = scaleY;
        }
      }
      if (next <= 0) zoneBounceTimers.delete(zId);
      else zoneBounceTimers.set(zId, next);
      sceneDirty = true;
    }
  }
  syncCarHighlights(state, nowMs);

  const highlightPulseActive =
    !state.settings.lowGraphics &&
    (carSelectedHighlightRig?.group.visible || carHoverHighlightRig?.group.visible);
  const minRenderIntervalMs = state.settings.lowGraphics ? 32 : 15.5;
  const needsRender =
    sceneDirty ||
    (simDt > 0 && nowMs - lastRenderMs >= minRenderIntervalMs) ||
    (highlightPulseActive && nowMs - lastRenderMs >= 33);
  if (needsRender) {
    if (renderer.shadowMap.enabled && shadowNeedsUpdate) {
      renderer.shadowMap.needsUpdate = true;
      shadowNeedsUpdate = false;
    }
    renderer.render(scene, camera);
    lastRenderMs = nowMs;
    sceneDirty = false;
  }

  const markerIntervalMs = lowGfx ? 130 : 85;
  if (markersForceUpdate || (simDt > 0 && nowMs - lastMarkersMs >= markerIntervalMs)) {
    renderSceneDomMarkers(state);
    lastMarkersMs = nowMs;
    markersForceUpdate = false;
  }
}

export function getRendererDebugInfo() {
  if (!renderer) return null;
  const info = renderer.info || {};
  return {
    drawCalls: info.render?.calls ?? 0,
    triangles: info.render?.triangles ?? 0,
    lines: info.render?.lines ?? 0,
    points: info.render?.points ?? 0,
    geometries: info.memory?.geometries ?? 0,
    textures: info.memory?.textures ?? 0,
    programs: info.programs?.length ?? 0,
    lowGraphics: Boolean(getState().settings?.lowGraphics),
    models: getModelsDebugInfo()
  };
}

// js/cars3d.js
// Low-poly 3D fleet models (Stage 6): distinct class silhouettes, flagship VIP/EV light signatures,
// CyberCab trophy wedge, and multi-tier wear/rust/defects/hood smoke with shared material caching.

import * as THREE from './vendor/three.module.min.js';
import { CONFIG } from './config.js';
import { getLambertMat, getBasicMat, SHARED_GEOS } from './buildings3d.js';
import {
  getCarPaintTexture,
  getCarGlassTexture,
  getTaxiCheckTexture,
  getTireTreadTexture,
  getCarbonTexture,
  getContactShadowTexture
} from './textures3d.js';
import { hasCarGlb, cloneCarGlb } from './models3d.js';

function markSharedGeo(geo) {
  geo.userData.shared = true;
  return geo;
}

const TIRE_GEO_STD = markSharedGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.19, 10));
TIRE_GEO_STD.rotateZ(Math.PI / 2);
const TIRE_GEO_PREM = markSharedGeo(new THREE.CylinderGeometry(0.255, 0.255, 0.19, 10));
TIRE_GEO_PREM.rotateZ(Math.PI / 2);
const TIRE_GEO_SUV = markSharedGeo(new THREE.CylinderGeometry(0.285, 0.285, 0.22, 10));
TIRE_GEO_SUV.rotateZ(Math.PI / 2);

const RIM_GEO_STD = markSharedGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.205, 8));
RIM_GEO_STD.rotateZ(Math.PI / 2);
const RIM_GEO_LOWPROF = markSharedGeo(new THREE.CylinderGeometry(0.185, 0.185, 0.205, 10));
RIM_GEO_LOWPROF.rotateZ(Math.PI / 2);
const RIM_GEO_SUV = markSharedGeo(new THREE.CylinderGeometry(0.195, 0.195, 0.235, 10));
RIM_GEO_SUV.rotateZ(Math.PI / 2);
const SPOKE_GEO = markSharedGeo(new THREE.BoxGeometry(0.032, 0.29, 0.045));
const HUB_CAP_GEO = markSharedGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 8));
HUB_CAP_GEO.rotateZ(Math.PI / 2);
const ARCH_GEO_STD = markSharedGeo(new THREE.CylinderGeometry(0.30, 0.30, 0.10, 8, 1, false, 0, Math.PI));
ARCH_GEO_STD.rotateZ(Math.PI / 2);
const cabinGeoCache = new Map();
const extraMatCache = new Map();

function getCabinExtrudeGeo(spec) {
  const halfLen = spec.cabinLen * 0.5;
  const frontRake = spec.isVan ? 0.18 : spec.isSuv ? 0.24 : spec.isSport ? 0.42 : 0.30;
  const rearRake = spec.isVan ? 0.06 : spec.isSuv ? 0.10 : spec.slopedRear ? 0.48 : 0.22;
  const key = `${spec.bodyStyle}|${spec.cabinW.toFixed(2)}|${spec.cabinH.toFixed(2)}|${spec.cabinLen.toFixed(2)}`;
  if (!cabinGeoCache.has(key)) {
    const shape = new THREE.Shape();
    shape.moveTo(-halfLen, 0);
    shape.lineTo(-halfLen + Math.min(frontRake, halfLen * 0.55), spec.cabinH);
    shape.lineTo(halfLen - Math.min(rearRake, halfLen * 0.58), spec.cabinH);
    shape.lineTo(halfLen, 0);
    shape.closePath();
    const depth = Math.max(0.4, spec.cabinW - 0.05);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.024,
      bevelSegments: 1,
      curveSegments: 1
    });
    geo.translate(0, 0, -depth * 0.5);
    // Maps shape +X -> +Z (rear), -X -> -Z (front)
    geo.rotateY(-Math.PI / 2);
    // Normalize UVs cleanly for glass glint texture
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i += 1) {
        uv.setXY(i, (pos.getZ(i) / spec.cabinLen) + 0.5, pos.getY(i) / Math.max(0.1, spec.cabinH));
      }
      uv.needsUpdate = true;
    }
    geo.userData.shared = true;
    cabinGeoCache.set(key, geo);
  }
  return cabinGeoCache.get(key);
}

function getTexturedSharedMat(key, factory) {
  if (!extraMatCache.has(key)) {
    const m = factory();
    m.userData = { shared: true };
    extraMatCache.set(key, m);
  }
  return extraMatCache.get(key);
}

const SMOKE_GEO = markSharedGeo(new THREE.DodecahedronGeometry(0.24, 0));
const CRYSTAL_GEO = markSharedGeo(new THREE.OctahedronGeometry(0.18, 0));
const BEAM_PLANE_GEO = markSharedGeo(new THREE.PlaneGeometry(2.6, 5.8));
BEAM_PLANE_GEO.rotateX(-Math.PI / 2);
const GLOW_PLANE_GEO = markSharedGeo(new THREE.PlaneGeometry(1, 1));
GLOW_PLANE_GEO.rotateX(-Math.PI / 2);

let radialGlowTex = null;
let headlightBeamTex = null;
let vehicleShadowTex = null;
let vehicleShadowMat = null;
const glowMatCache = new Map();
const phongMatCache = new Map();
const smokeMatCache = new Map();

function getSmokeMat(opacity = 0.58) {
  const key = opacity.toFixed(2);
  if (!smokeMatCache.has(key)) {
    const m = new THREE.MeshBasicMaterial({
      color: 0x6b7280,
      transparent: true,
      opacity,
      depthWrite: false
    });
    m.userData = { shared: true };
    smokeMatCache.set(key, m);
  }
  return smokeMatCache.get(key);
}

export function getVehicleShadowTexture() {
  if (vehicleShadowTex) return vehicleShadowTex;
  vehicleShadowTex = getContactShadowTexture('rect');
  return vehicleShadowTex;
}

export function getVehicleShadowMat() {
  if (!vehicleShadowMat) {
    const tex = getVehicleShadowTexture();
    vehicleShadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      map: tex || null,
      transparent: true,
      opacity: tex ? 0.50 : 0.25,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    vehicleShadowMat.userData = { shared: true, hasTex: Boolean(tex) };
  }
  return vehicleShadowMat;
}

export function setVehicleShadowOpacity(dayOpacity = 0.50) {
  if (!vehicleShadowMat) return;
  vehicleShadowMat.opacity = vehicleShadowMat.userData?.hasTex ? dayOpacity : dayOpacity * 0.5;
}

export function getRadialGlowTexture() {
  if (radialGlowTex) return radialGlowTex;
  if (typeof document === 'undefined') return null;
  const cvs = document.createElement('canvas');
  cvs.width = 64;
  cvs.height = 64;
  const ctx = cvs.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.52)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  radialGlowTex = new THREE.CanvasTexture(cvs);
  radialGlowTex.userData = { shared: true };
  return radialGlowTex;
}

export function getHeadlightBeamTexture() {
  if (headlightBeamTex) return headlightBeamTex;
  if (typeof document === 'undefined') return null;
  const cvs = document.createElement('canvas');
  cvs.width = 64;
  cvs.height = 96;
  const ctx = cvs.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createLinearGradient(0, 96, 0, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.42, 'rgba(255,255,255,0.42)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(22, 96);
  ctx.lineTo(42, 96);
  ctx.lineTo(64, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
  headlightBeamTex = new THREE.CanvasTexture(cvs);
  headlightBeamTex.userData = { shared: true };
  return headlightBeamTex;
}

export function getAdditiveGlowMat(hex, opacity = 0.36, kind = 'radial') {
  const key = `${kind}_${hex}_${opacity.toFixed(2)}`;
  if (!glowMatCache.has(key)) {
    const tex = kind === 'beam' ? getHeadlightBeamTexture() : getRadialGlowTexture();
    const mat = new THREE.MeshBasicMaterial({
      color: hex,
      map: tex || null,
      transparent: true,
      opacity: tex ? opacity : opacity * 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    mat.userData = { shared: true, baseOpacity: tex ? opacity : opacity * 0.45 };
    glowMatCache.set(key, mat);
  }
  return glowMatCache.get(key);
}

// Blend paint hex toward dusty grey-brown for worn/used cars (cached per tier)
function fadeHexColor(hex, amount = 0.28) {
  if (amount <= 0) return hex;
  const c = new THREE.Color(hex);
  const dust = new THREE.Color('#6c6862');
  c.lerp(dust, Math.min(0.65, amount));
  return `#${c.getHexString()}`;
}

function getCarMat(hex, glossy = false, wearTier = 0, isExclusive = false) {
  const fadedHex = wearTier >= 2 ? fadeHexColor(hex, wearTier === 3 ? 0.34 : 0.22) : wearTier === 1 ? fadeHexColor(hex, 0.12) : hex;
  const map = getCarPaintTexture(wearTier, isExclusive);
  const useGloss = glossy && wearTier === 0;
  const key = `${useGloss ? 'phong' : 'lam'}_${fadedHex}_w${wearTier}_${isExclusive ? 1 : 0}`;
  if (!phongMatCache.has(key)) {
    const mat = useGloss
      ? new THREE.MeshPhongMaterial({
          color: fadedHex,
          map: map || null,
          shininess: isExclusive ? 128 : 96,
          specular: isExclusive ? 0x94a3b8 : 0x525e70
        })
      : new THREE.MeshLambertMaterial({
          color: fadedHex,
          map: map || null
        });
    mat.userData.shared = true;
    phongMatCache.set(key, mat);
  }
  return phongMatCache.get(key);
}

function addPart(parent, w, h, d, mat, x, y, z, { castShadow = false, rx = 0, ry = 0, rz = 0 } = {}) {
  const m = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y + h * 0.5, z);
  if (rx) m.rotation.x = rx;
  if (ry) m.rotation.y = ry;
  if (rz) m.rotation.z = rz;
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function getCarWearTier(car) {
  if (!car) return 0;
  const cond = Number(car.condition ?? 100);
  const mileage = Number(car.mileage ?? 0);
  if (car.isBroken || car.accidentBreakdown || cond < 42) return 3;
  if (cond < 68 || (car.isUsed && cond < 78) || mileage > 130000) return 2;
  if (car.isUsed || cond < 86 || mileage > 75000) return 1;
  return 0;
}

function getBodySpec(car, modelCfg) {
  const style = modelCfg?.bodyStyle || 'sedan_compact';
  const base = {
    bodyStyle: style,
    length: 3.12,
    width: 1.50,
    sillY: 0.22,
    lowerH: 0.44,
    hoodH: 0.36,
    hoodZ: -0.96,
    hoodLen: 1.12,
    cabinW: 1.24,
    cabinH: 0.42,
    cabinZ: 0.04,
    cabinLen: 1.46,
    roofW: 1.16,
    roofZ: 0.06,
    roofLen: 1.24,
    wheelBase: 0.96,
    wheelRadius: 0.24,
    hasTrunk: true,
    slopedRear: false,
    roofRails: false,
    isSuv: false,
    isVan: false,
    isSport: false,
    isCyber: car?.modelKey === 'ev_cybercab',
    isExcl: Boolean(car?.class === 'exclusive' || modelCfg?.carClass === 'exclusive' || modelCfg?.exclusiveTheme),
    isEv: typeof modelCfg?.isEv === 'boolean' ? modelCfg.isEv : (car?.class === 'electro'),
    isBiz: car?.class === 'business',
    isWheelOnly: Boolean(modelCfg?.wheelOnly || car?.wheelOnly),
    exclTheme: modelCfg?.exclusiveTheme || car?.exclusiveTheme || null,
    isFlagship: ['ev_cybercab', 'ev_lucid', 'ev_robotaxi', 'ev_waybot', 'biz_merc_v', 'biz_escalade', 'biz_merc_e', 'biz_roulette_gt'].includes(car?.modelKey)
  };

  switch (style) {
    case 'sedan_boxy':
      return { ...base, length: 3.06, width: 1.48, lowerH: 0.45, cabinH: 0.44 };
    case 'sedan_compact':
      return { ...base, length: 2.98, width: 1.46, lowerH: 0.42, cabinH: 0.43 };
    case 'wagon':
      return { ...base, length: 3.24, width: 1.50, lowerH: 0.45, cabinH: 0.49, cabinZ: 0.28, cabinLen: 1.98, roofZ: 0.30, roofLen: 1.88, hasTrunk: false, roofRails: true };
    case 'liftback':
      return { ...base, length: 3.22, width: 1.52, cabinZ: 0.08, cabinLen: 1.56, roofLen: 1.15, slopedRear: true, hasTrunk: false };
    case 'fastback':
      return { ...base, length: 3.52, width: 1.58, sillY: 0.17, lowerH: 0.39, hoodLen: 1.32, cabinH: 0.35, cabinZ: 0.16, cabinLen: 1.66, roofLen: 1.04, slopedRear: true, hasTrunk: false, isSport: true };
    case 'sedan_sleek':
      return { ...base, length: 3.16, width: 1.49, lowerH: 0.42, cabinH: 0.40 };
    case 'sedan_wide':
      return { ...base, length: 3.42, width: 1.58, lowerH: 0.43, hoodLen: 1.26, cabinLen: 1.54, wheelBase: 1.06 };
    case 'crossover':
    case 'crossover_ev':
    case 'crossover_ev_lux':
      return { ...base, length: 3.30, width: 1.62, sillY: 0.28, lowerH: 0.50, hoodH: 0.42, cabinW: 1.34, cabinH: 0.45, cabinZ: 0.24, cabinLen: 1.80, roofW: 1.26, roofZ: 0.26, roofLen: 1.58, wheelBase: 1.02, wheelRadius: 0.285, hasTrunk: false, roofRails: true, isSuv: true };
    case 'sedan_ev':
      return { ...base, length: 3.34, width: 1.54, sillY: 0.19, lowerH: 0.41, cabinH: 0.39, hoodLen: 1.20, wheelBase: 1.06, isSport: true };
    case 'shooting_brake':
      // Sleek stretched low wedge silhouette (CyberCab flagship gets extra sharp wedge accents)
      return { ...base, length: 3.64, width: 1.66, sillY: 0.18, lowerH: 0.40, hoodLen: 1.24, cabinW: 1.36, cabinH: 0.36, cabinZ: 0.20, cabinLen: 1.92, roofW: 1.26, roofZ: 0.16, roofLen: 1.52, wheelBase: 1.14, slopedRear: true, hasTrunk: false, isSport: true };
    case 'exec_sedan':
    case 'exec_sedan_sport':
      return { ...base, length: 3.72, width: 1.62, sillY: 0.17, lowerH: 0.40, hoodLen: 1.38, hoodZ: -1.10, cabinW: 1.32, cabinH: 0.37, cabinZ: 0.14, cabinLen: 1.64, roofW: 1.24, roofZ: 0.12, roofLen: 1.38, wheelBase: 1.18, isSport: style === 'exec_sedan_sport' };
    case 'minivan_vip':
      return { ...base, length: 3.68, width: 1.68, sillY: 0.24, lowerH: 0.56, hoodH: 0.46, hoodLen: 0.80, hoodZ: -1.36, cabinW: 1.50, cabinH: 0.58, cabinZ: 0.34, cabinLen: 2.48, roofW: 1.42, roofZ: 0.36, roofLen: 2.34, wheelBase: 1.18, hasTrunk: false, roofRails: true, isVan: true };
    case 'luxury_suv':
      return { ...base, length: 3.64, width: 1.74, sillY: 0.30, lowerH: 0.56, hoodH: 0.46, hoodLen: 1.24, hoodZ: -1.10, cabinW: 1.46, cabinH: 0.50, cabinZ: 0.30, cabinLen: 1.98, roofW: 1.36, roofZ: 0.32, roofLen: 1.80, wheelBase: 1.14, wheelRadius: 0.285, hasTrunk: false, roofRails: true, isSuv: true };
    case 'excl_hypercar':
      return { ...base, length: 3.92, width: 1.82, sillY: 0.14, lowerH: 0.34, hoodH: 0.28, hoodLen: 1.42, hoodZ: -1.12, cabinW: 1.32, cabinH: 0.30, cabinZ: 0.08, cabinLen: 1.44, roofW: 1.14, roofZ: 0.06, roofLen: 1.05, wheelBase: 1.24, wheelRadius: 0.255, slopedRear: true, hasTrunk: false, isSport: true };
    case 'excl_limo':
      return { ...base, length: 4.58, width: 1.70, sillY: 0.18, lowerH: 0.44, hoodH: 0.42, hoodLen: 1.38, hoodZ: -1.48, cabinW: 1.42, cabinH: 0.41, cabinZ: 0.34, cabinLen: 2.38, roofW: 1.34, roofZ: 0.34, roofLen: 2.16, wheelBase: 1.56, wheelRadius: 0.26, hasTrunk: true };
    case 'excl_spyder':
      return { ...base, length: 3.74, width: 1.74, sillY: 0.16, lowerH: 0.36, hoodH: 0.32, hoodLen: 1.44, hoodZ: -1.04, cabinW: 1.36, cabinH: 0.26, cabinZ: 0.16, cabinLen: 1.30, roofW: 0, roofZ: 0.16, roofLen: 0, wheelBase: 1.18, wheelRadius: 0.255, isSport: true };
    case 'excl_6x6':
      return { ...base, length: 4.28, width: 1.88, sillY: 0.36, lowerH: 0.62, hoodH: 0.52, hoodLen: 1.28, hoodZ: -1.36, cabinW: 1.56, cabinH: 0.54, cabinZ: 0.12, cabinLen: 2.04, roofW: 1.46, roofZ: 0.12, roofLen: 1.88, wheelBase: 1.22, wheelRadius: 0.295, hasTrunk: false, roofRails: true, isSuv: true, is6x6: true };
    case 'excl_shuttle':
      return { ...base, length: 4.10, width: 1.78, sillY: 0.20, lowerH: 0.46, hoodH: 0.34, hoodLen: 0.68, hoodZ: -1.56, cabinW: 1.54, cabinH: 0.56, cabinZ: 0.10, cabinLen: 2.74, roofW: 1.42, roofZ: 0.10, roofLen: 2.38, wheelBase: 1.30, wheelRadius: 0.255, hasTrunk: false, slopedRear: true, isVan: true };
    default:
      return base;
  }
}

export function getCarVisualKey(car, paintHex, isTaxi = true) {
  const wearTier = getCarWearTier(car);
  const dirty = (car?.cleanliness ?? 100) < 55 ? 1 : 0;
  const broken = car?.isBroken || car?.accidentBreakdown ? 1 : 0;
  const stars = Number(car?.stars || 1);
  const glbFlag = hasCarGlb(car?.modelKey) ? 1 : 0;
  return `${car?.modelKey || car?.class || 'sedan'}|${paintHex}|w${wearTier}|d${dirty}|b${broken}|s${stars}|${isTaxi ? 1 : 0}|g${glbFlag}`;
}

export function createDetailedCarMesh(car, paintHex, isTaxi = true) {
  const modelCfg = CONFIG.CARS.CATALOG.find((m) => m.key === car?.modelKey);
  const spec = getBodySpec(car || {}, modelCfg);

  const isEconomy = (car?.class || 'economy') === 'economy';
  const rawWearTier = getCarWearTier(car);
  // Trophy exclusives NEVER show ugly rust, primer panels or crooked bumpers!
  const wearTier = spec.isExcl ? (rawWearTier >= 3 ? 1 : 0) : rawWearTier;
  const isBroken = Boolean(!spec.isExcl && (car?.isBroken || car?.accidentBreakdown));
  const isWorn = wearTier >= 1;
  const isDirty = !spec.isExcl && (car?.cleanliness ?? 100) < 55;
  const isPremium = spec.isExcl || (!isEconomy && (spec.isBiz || spec.isEv || !car?.isUsed));
  const usePremTrim = isPremium && wearTier <= 1;
  const exclStars = spec.isExcl ? Math.max(1, Math.min(3, Number(car?.stars) || 1)) : 0;
  const themeA = spec.exclTheme?.a || '#a855f7';
  const themeB = spec.exclTheme?.b || '#ec4899';
  const themeC = spec.exclTheme?.c || '#fbbf24';
  const effectivePaint = spec.isExcl
    ? (spec.bodyStyle === 'excl_limo' || spec.isWheelOnly ? '#0f172a'
      : spec.bodyStyle === 'excl_6x6' ? '#064e3b'
      : spec.bodyStyle === 'excl_spyder' ? '#be123c'
      : spec.bodyStyle === 'excl_shuttle' ? '#0e7490'
      : '#2e1065')
    : paintHex;

  const g = new THREE.Group();
  const bodyRoot = new THREE.Group();
  g.add(bodyRoot);

  // Subtle suspension roll tilt when broken / critically worn
  if (isBroken) bodyRoot.rotation.z = 0.055;
  else if (wearTier === 3) bodyRoot.rotation.z = -0.036;

  // Optional self-contained binary .glb override (falls back silently to procedural mesh below)
  const glbCar = cloneCarGlb(car?.modelKey, spec);
  if (glbCar) {
    bodyRoot.add(glbCar.root);
    const totalH = spec.sillY + spec.lowerH + spec.cabinH;
    const hitMat = getTexturedSharedMat('car_glb_pick', () => new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false
    }));
    const bodyMesh = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, hitMat);
    bodyMesh.scale.set(spec.width, totalH, spec.length);
    bodyMesh.position.set(0, totalH * 0.5, 0);
    bodyRoot.add(bodyMesh);

    const headHex = wearTier >= 2 ? 0xc8a45c : spec.isCyber ? 0x67e8f9 : spec.isEv ? 0x6ee7b7 : spec.isBiz ? 0xe0f2fe : 0xffe58f;
    if ((spec.isExcl || spec.isEv) && !isBroken) {
      const ugHex = spec.isExcl ? new THREE.Color(themeA).getHex() : (spec.isCyber ? 0x22d3ee : 0x10b981);
      const ugOp = spec.isExcl ? Math.min(0.62, 0.36 + exclStars * 0.08) : 0.28;
      const ug = new THREE.Mesh(GLOW_PLANE_GEO, getAdditiveGlowMat(ugHex, ugOp, 'radial'));
      ug.scale.set(spec.width * 1.44, 1, spec.length * 1.18);
      ug.position.set(0, 0.056, 0);
      ug.renderOrder = 1;
      g.add(ug);
    }
    const shadowMesh = new THREE.Mesh(GLOW_PLANE_GEO, getVehicleShadowMat());
    shadowMesh.scale.set(spec.width * 1.48, 1, spec.length * 1.32);
    shadowMesh.position.set(0, 0.054, 0);
    shadowMesh.renderOrder = 1;
    g.add(shadowMesh);

    const beam = new THREE.Mesh(BEAM_PLANE_GEO, getAdditiveGlowMat(headHex, wearTier >= 2 ? 0.26 : 0.44, 'beam'));
    beam.position.set(0, 0.062, -spec.length * 0.5 - 2.85);
    beam.renderOrder = 2;
    beam.visible = false;
    g.add(beam);

    const tailGlow = new THREE.Mesh(GLOW_PLANE_GEO, getAdditiveGlowMat(0xef4444, 0.32, 'radial'));
    tailGlow.scale.set(spec.width * 1.45, 1, 1.45);
    tailGlow.position.set(0, 0.062, spec.length * 0.5 + 0.45);
    tailGlow.renderOrder = 2;
    tailGlow.visible = false;
    g.add(tailGlow);

    const smoke = new THREE.Group();
    smoke.position.set(0, spec.sillY + spec.lowerH + 0.12, spec.hoodZ);
    for (let i = 0; i < 3; i += 1) {
      const puff = new THREE.Mesh(SMOKE_GEO, getSmokeMat(0.62 - i * 0.15));
      puff.position.set((i - 1) * 0.16, i * 0.28, 0);
      puff.scale.setScalar(0.72 + i * 0.24);
      smoke.add(puff);
    }
    smoke.visible = isBroken || wearTier === 3;
    g.add(smoke);

    const nitroFlame = new THREE.Group();
    nitroFlame.position.set(0, spec.sillY + 0.14, spec.length * 0.5 + 0.10);
    addPart(nitroFlame, 0.22, 0.14, 0.56, getBasicMat(0x38bdf8), -0.22, 0, 0.22, { castShadow: false });
    addPart(nitroFlame, 0.22, 0.14, 0.56, getBasicMat(0x38bdf8), 0.22, 0, 0.22, { castShadow: false });
    nitroFlame.visible = false;
    g.add(nitroFlame);

    if (spec.isExcl && !isBroken) {
      const cTopY = spec.bodyStyle === 'excl_spyder' ? spec.sillY + spec.lowerH + 0.56 : spec.sillY + spec.lowerH + spec.cabinH + 0.42;
      const exclCrystal = new THREE.Mesh(CRYSTAL_GEO, getBasicMat(new THREE.Color(themeC).getHex()));
      exclCrystal.position.set(0, cTopY, spec.roofZ);
      exclCrystal.scale.setScalar(0.85 + exclStars * 0.16);
      g.add(exclCrystal);
      bodyRoot.userData.exclCrystal = exclCrystal;
    }
    if (wearTier >= 2 && !spec.isExcl) {
      // Subtle flush wear/rust tint patches along lower sill & hood edge (NEVER applied to any of the 5 exclusives!)
      const rustMat = getTexturedSharedMat('glb_rust_tint', () => new THREE.MeshLambertMaterial({ color: 0x7c4427, transparent: true, opacity: 0.58 }));
      addPart(bodyRoot, spec.width * 0.42, 0.008, 0.28, rustMat, -0.18, spec.sillY + spec.lowerH - 0.008, spec.hoodZ + 0.14, { castShadow: false });
      addPart(bodyRoot, 0.008, 0.09, 0.62, rustMat, -spec.width * 0.5 - 0.003, spec.sillY + 0.04, 0.12, { castShadow: false });
      addPart(bodyRoot, 0.008, 0.08, 0.52, rustMat, spec.width * 0.5 + 0.003, spec.sillY + 0.04, -0.08, { castShadow: false });
    }
    return {
      group: g,
      bodyMesh,
      shadowMesh,
      wheels: glbCar.wheels,
      wheelSpinSign: glbCar.wheelSpinSign || 1,
      headlights: [],
      headlightBeams: [beam],
      taillightGlows: [tailGlow],
      smoke,
      nitroFlame,
      exclCrystal: bodyRoot.userData.exclCrystal || null,
      isExclusive: spec.isExcl,
      isGlb: true,
      exclSparkHex: spec.isExcl ? new THREE.Color(themeB).getHex() : null,
      wearTier,
      visualKey: getCarVisualKey(car, paintHex, isTaxi)
    };
  }

  const bodyMat = getCarMat(effectivePaint, isPremium, wearTier, spec.isExcl);
  const exclGlowMatA = spec.isExcl ? getBasicMat(new THREE.Color(themeA).getHex()) : null;
  const exclGlowMatB = spec.isExcl ? getBasicMat(new THREE.Color(themeB).getHex()) : null;
  const exclGlowMatC = spec.isExcl ? getBasicMat(new THREE.Color(themeC).getHex()) : null;
  const lowerToneMat = (spec.isFlagship || spec.isExcl) && wearTier === 0
    ? getCarMat(spec.isExcl ? themeC : (spec.isCyber ? '#1e293b' : '#0f172a'), true, 0, spec.isExcl)
    : bodyMat;
  const carbonMat = getTexturedSharedMat('carbon_trim', () => new THREE.MeshPhongMaterial({
    color: wearTier >= 2 ? '#3b3734' : '#1b202b',
    map: getCarbonTexture() || null,
    shininess: 68,
    specular: 0x334155
  }));
  const darkTrimMat = (spec.isBiz || spec.isSport || spec.isExcl) ? carbonMat : getLambertMat(wearTier >= 2 ? '#2f2b28' : '#161b24');
  const glassMat = getTexturedSharedMat(`car_glass_${isPremium ? 1 : 0}_w${wearTier >= 2 ? 1 : 0}`, () => new THREE.MeshPhongMaterial({
    // Unified deep metallic-slate windows (#162230) — zero bright neon blue on NPC or fallback cars
    color: wearTier >= 2 ? '#2c3745' : '#162230',
    map: getCarGlassTexture() || null,
    shininess: usePremTrim ? 110 : 80,
    specular: 0x9fb8d4
  }));
  const panoRoofMat = getCarMat('#080d18', true, wearTier >= 2 ? 1 : 0, spec.isExcl);
  const chromeMat = getCarMat(usePremTrim ? '#e2e8f0' : '#64748b', usePremTrim, 0, false);
  const goldTrimMat = getCarMat('#eab308', true, wearTier >= 2 ? 2 : 0, spec.isExcl);
  const claddingMat = getLambertMat(isDirty ? '#5c4b3b' : wearTier >= 2 ? '#3f3834' : '#262b34');
  const plateMat = getLambertMat(wearTier >= 2 ? '#cbd5e1' : '#f8fafc');
  const taxiCheckMat = getTexturedSharedMat('taxi_check_stripe', () => new THREE.MeshLambertMaterial({ map: getTaxiCheckTexture() || null }));

  // 1. Lower body + two-tone / rocker panels
  const bodyMesh = addPart(bodyRoot, spec.width, spec.lowerH, spec.length, bodyMat, 0, spec.sillY, 0);
  addPart(bodyRoot, spec.width + 0.05, 0.11, spec.length + 0.04, spec.isFlagship ? lowerToneMat : claddingMat, 0, spec.sillY - 0.03, 0, { castShadow: false });

  // Gold/chrome beltline for flagship VIP cars
  if (spec.isFlagship && !isEconomy && wearTier <= 1) {
    const beltMat = spec.isBiz ? goldTrimMat : chromeMat;
    addPart(bodyRoot, 0.025, 0.045, spec.length * 0.92, beltMat, -spec.width * 0.5 - 0.008, spec.sillY + spec.lowerH * 0.65, 0, { castShadow: false });
    addPart(bodyRoot, 0.025, 0.045, spec.length * 0.92, beltMat, spec.width * 0.5 + 0.008, spec.sillY + spec.lowerH * 0.65, 0, { castShadow: false });
  }

  // Side skirts, front splitter, rear spoiler & dual exhaust for sport/business/fastback/shooting_brake
  if (spec.isBiz || spec.isSport) {
    addPart(bodyRoot, spec.width + 0.08, 0.055, spec.length * 0.68, darkTrimMat, 0, spec.sillY - 0.04, 0.04, { castShadow: false });
    addPart(bodyRoot, spec.width + 0.08, 0.05, 0.18, darkTrimMat, 0, spec.sillY - 0.03, -spec.length * 0.5 - 0.07, { castShadow: false });
    // Rear lip spoiler
    addPart(bodyRoot, spec.width * 0.88, 0.05, 0.22, spec.isCyber ? getBasicMat(0x22d3ee) : darkTrimMat, 0, spec.sillY + spec.lowerH + 0.02, spec.length * 0.5 - 0.12, { castShadow: false });
    // Dual exhaust pipes (non-EV)
    if (!spec.isEv) {
      addPart(bodyRoot, 0.12, 0.08, 0.10, chromeMat, -spec.width * 0.30, spec.sillY + 0.03, spec.length * 0.5 + 0.07, { castShadow: false });
      addPart(bodyRoot, 0.12, 0.08, 0.10, chromeMat, spec.width * 0.30, spec.sillY + 0.03, spec.length * 0.5 + 0.07, { castShadow: false });
    }
  }

  // Wheel arches & running boards for SUV / Luxury Van
  if (spec.isSuv || spec.isVan) {
    for (const side of [-1, 1]) {
      addPart(bodyRoot, 0.12, 0.06, spec.wheelBase * 1.45, spec.isVan ? chromeMat : claddingMat, side * (spec.width * 0.5 + 0.05), spec.sillY - 0.05, 0, { castShadow: false });
      for (const wz of [-spec.wheelBase, spec.wheelBase]) {
        addPart(bodyRoot, 0.11, 0.22, 0.68, claddingMat, side * (spec.width * 0.5 + 0.02), spec.sillY - 0.01, wz, { castShadow: false });
      }
    }
  }

  // Subtle rounded wheel arches around every wheel for sculpted stance
  const archCoords = spec.is6x6 ? [-spec.wheelBase - 0.14, 0.56, 1.38] : [-spec.wheelBase, spec.wheelBase];
  const archScale = spec.wheelRadius / 0.24;
  for (const side of [-1, 1]) {
    for (const wz of archCoords) {
      const arch = new THREE.Mesh(ARCH_GEO_STD, spec.isSuv || spec.isVan ? claddingMat : bodyMat);
      arch.scale.set(1, archScale, archScale);
      arch.position.set(side * (spec.width * 0.5 - 0.01), spec.wheelRadius + 0.02, wz);
      arch.castShadow = false;
      arch.receiveShadow = true;
      bodyRoot.add(arch);
    }
  }

  // Front & rear license plates + door seam trim
  const frontZPlate = -spec.length * 0.5 - 0.088;
  const rearZPlate = spec.length * 0.5 + 0.088;
  addPart(bodyRoot, 0.36, 0.10, 0.02, plateMat, 0, spec.sillY + 0.05, frontZPlate, { castShadow: false });
  addPart(bodyRoot, 0.36, 0.10, 0.02, plateMat, 0, spec.sillY + 0.08, rearZPlate, { castShadow: false });
  addPart(bodyRoot, 0.015, spec.lowerH * 0.65, 0.02, darkTrimMat, -spec.width * 0.5 - 0.004, spec.sillY + 0.08, 0.02, { castShadow: false });
  addPart(bodyRoot, 0.015, spec.lowerH * 0.65, 0.02, darkTrimMat, spec.width * 0.5 + 0.004, spec.sillY + 0.08, 0.02, { castShadow: false });

  // Bumpers (slightly crooked when broken!)
  const frontBumper = addPart(bodyRoot, spec.width + 0.02, 0.16, 0.12, darkTrimMat, 0, spec.sillY + 0.02, -spec.length * 0.5 - 0.02);
  const rearBumper = addPart(bodyRoot, spec.width + 0.02, 0.16, 0.12, darkTrimMat, 0, spec.sillY + 0.02, spec.length * 0.5 + 0.02);
  if (isBroken) {
    frontBumper.rotation.z = 0.07;
    frontBumper.position.y -= 0.04;
    rearBumper.rotation.z = -0.05;
  }

  // Hood + Cabin + Panoramic Gloss Black Roof (skipped on open-top Spyder!)
  addPart(bodyRoot, spec.width * 0.92, 0.06, spec.hoodLen, spec.bodyStyle === 'excl_limo' ? getCarMat(themeC, true, 0) : bodyMat, 0, spec.sillY + spec.lowerH - 0.01, spec.hoodZ);
  const glassTopY = spec.sillY + spec.lowerH;
  if (spec.bodyStyle === 'excl_spyder') {
    // Open-top luxury roadster: visible cream/burgundy cabin, steering wheel, low windshield, roll hoops & speedster humps
    const creamMat = getLambertMat('#fef3c7');
    const burgMat = getLambertMat('#881337');
    // Interior tub + seats + headrests + steering wheel
    addPart(bodyRoot, spec.cabinW, 0.08, spec.cabinLen, burgMat, 0, glassTopY - 0.04, spec.cabinZ + 0.05, { castShadow: false });
    addPart(bodyRoot, 0.42, 0.24, 0.48, creamMat, -0.34, glassTopY + 0.02, spec.cabinZ + 0.14, { castShadow: false });
    addPart(bodyRoot, 0.42, 0.24, 0.48, creamMat, 0.34, glassTopY + 0.02, spec.cabinZ + 0.14, { castShadow: false });
    addPart(bodyRoot, 0.24, 0.16, 0.14, creamMat, -0.34, glassTopY + 0.22, spec.cabinZ + 0.34, { castShadow: false });
    addPart(bodyRoot, 0.24, 0.16, 0.14, creamMat, 0.34, glassTopY + 0.22, spec.cabinZ + 0.34, { castShadow: false });
    addPart(bodyRoot, 0.22, 0.16, 0.05, darkTrimMat, -0.34, glassTopY + 0.14, spec.cabinZ - 0.34, { castShadow: false });
    // Raked low tinted windshield
    addPart(bodyRoot, spec.cabinW * 0.98, 0.26, 0.08, glassMat, 0, glassTopY + 0.04, spec.cabinZ - spec.cabinLen * 0.44, { rx: 0.46, castShadow: false });
    // Twin illuminated chrome roll hoops & speedster humps behind seats
    for (const sx of [-0.36, 0.36]) {
      addPart(bodyRoot, 0.10, 0.28, 0.10, chromeMat, sx, glassTopY + 0.04, spec.cabinZ + 0.56, { castShadow: false });
      addPart(bodyRoot, 0.22, 0.06, 0.08, exclGlowMatC || goldTrimMat, sx, glassTopY + 0.29, spec.cabinZ + 0.56, { castShadow: false });
      addPart(bodyRoot, 0.34, 0.18, 0.62, bodyMat, sx, glassTopY, spec.cabinZ + 0.88, { castShadow: false });
    }
  } else {
    // Beveled extruded cabin with sloped windshield & rear glass (no flat boxy cube!)
    const cabMesh = new THREE.Mesh(getCabinExtrudeGeo(spec), glassMat);
    cabMesh.position.set(0, glassTopY - 0.02, spec.cabinZ);
    cabMesh.castShadow = false;
    cabMesh.receiveShadow = true;
    bodyRoot.add(cabMesh);
    const usePano = (spec.isEv || spec.isBiz || spec.isExcl) && wearTier <= 2;
    const roofCapLen = Math.max(0.55, spec.roofLen * (spec.slopedRear ? 0.78 : 0.88));
    addPart(bodyRoot, spec.roofW - 0.04, 0.055, roofCapLen, usePano ? panoRoofMat : bodyMat, 0, glassTopY + spec.cabinH - 0.005, spec.roofZ);
  }

  // Unique sculpted silhouettes for the remaining 4 Exclusive models
  if (spec.bodyStyle === 'excl_hypercar') {
    // Wide rear fenders, dual-tier GT wing, side blades & glowing V-roof fin
    for (const side of [-1, 1]) {
      addPart(bodyRoot, 0.16, 0.22, 1.12, bodyMat, side * (spec.width * 0.5 + 0.06), spec.sillY + 0.06, 1.02, { castShadow: false });
      addPart(bodyRoot, 0.06, 0.08, 1.24, exclGlowMatB, side * (spec.width * 0.5 + 0.05), spec.sillY + 0.16, 0.0, { castShadow: false });
      addPart(bodyRoot, 0.08, 0.26, 0.16, darkTrimMat, side * 0.58, glassTopY, spec.length * 0.43, { castShadow: false });
    }
    // Dual-tier rear GT wing
    addPart(bodyRoot, spec.width * 1.04, 0.05, 0.30, darkTrimMat, 0, glassTopY + 0.25, spec.length * 0.44, { castShadow: false });
    addPart(bodyRoot, spec.width * 0.96, 0.035, 0.18, exclGlowMatA, 0, glassTopY + 0.36, spec.length * 0.47, { castShadow: false });
    // Thin glowing V roof-fin
    addPart(bodyRoot, 0.05, 0.11, spec.roofLen * 1.15, exclGlowMatC, 0, glassTopY + spec.cabinH + 0.04, spec.roofZ + 0.18, { castShadow: false });
  } else if (spec.bodyStyle === 'excl_limo') {
    // Gold beltline, panoramic roof rim, glowing royal crown & dual side exhausts
    for (const side of [-1, 1]) {
      addPart(bodyRoot, 0.04, 0.06, spec.length * 0.94, goldTrimMat, side * (spec.width * 0.5 + 0.015), spec.sillY + spec.lowerH * 0.72, 0, { castShadow: false });
      addPart(bodyRoot, 0.12, 0.07, 1.25, chromeMat, side * (spec.width * 0.5 + 0.06), spec.sillY + 0.04, 0.35, { castShadow: false });
    }
    addPart(bodyRoot, spec.roofW + 0.08, 0.035, spec.roofLen + 0.08, goldTrimMat, 0, glassTopY + spec.cabinH + 0.035, spec.roofZ, { castShadow: false });
    // Royal grille accent
    addPart(bodyRoot, 0.62, 0.34, 0.08, exclGlowMatC, 0, spec.sillY + 0.14, -spec.length * 0.5 - 0.04, { castShadow: false });
  } else if (spec.bodyStyle === 'excl_6x6') {
    // Titanium bullbar, roof LED bar, dual sunroof & lit running boards
    addPart(bodyRoot, spec.width * 0.88, 0.24, 0.14, chromeMat, 0, spec.sillY + 0.16, -spec.length * 0.5 - 0.10, { castShadow: false });
    addPart(bodyRoot, spec.roofW * 0.88, 0.07, 0.12, exclGlowMatC, 0, glassTopY + spec.cabinH + 0.06, spec.roofZ - spec.roofLen * 0.42, { castShadow: false });
    addPart(bodyRoot, spec.roofW * 0.66, 0.05, 0.58, getCarMat('#0ea5e9', true, 0), 0, glassTopY + spec.cabinH + 0.04, spec.roofZ - 0.36, { castShadow: false });
    addPart(bodyRoot, spec.roofW * 0.66, 0.05, 0.58, getCarMat('#0ea5e9', true, 0), 0, glassTopY + spec.cabinH + 0.04, spec.roofZ + 0.38, { castShadow: false });
    for (const side of [-1, 1]) {
      addPart(bodyRoot, 0.14, 0.06, 1.18, exclGlowMatA, side * (spec.width * 0.5 + 0.06), spec.sillY + 0.04, -0.40, { castShadow: false });
    }
  } else if (spec.bodyStyle === 'excl_shuttle') {
    // Continuous holographic neon strip & half-shrouded floating aero wheel pods
    for (const side of [-1, 1]) {
      addPart(bodyRoot, 0.05, 0.055, spec.length * 0.94, exclGlowMatA, side * (spec.width * 0.5 + 0.02), spec.sillY + 0.30, 0, { castShadow: false });
      addPart(bodyRoot, 0.14, 0.24, 0.72, darkTrimMat, side * (spec.width * 0.5 + 0.04), spec.sillY - 0.02, -spec.wheelBase, { castShadow: false });
      addPart(bodyRoot, 0.14, 0.24, 0.72, darkTrimMat, side * (spec.width * 0.5 + 0.04), spec.sillY - 0.02, spec.wheelBase, { castShadow: false });
      addPart(bodyRoot, 0.05, 0.035, spec.roofLen * 0.96, exclGlowMatC, side * (spec.roofW * 0.48), glassTopY + spec.cabinH + 0.045, spec.roofZ, { castShadow: false });
    }
  } else if (spec.isWheelOnly) {
    // Gold/cyan signature stripe for the Wheel-only Business Trophy sedan
    for (const side of [-1, 1]) {
      addPart(bodyRoot, 0.035, 0.055, spec.length * 0.92, exclGlowMatA, side * (spec.width * 0.5 + 0.014), spec.sillY + spec.lowerH * 0.62, 0, { castShadow: false });
    }
    addPart(bodyRoot, spec.width * 0.94, 0.05, 0.24, exclGlowMatB, 0, glassTopY + 0.08, spec.length * 0.46, { castShadow: false });
  }

  if (spec.slopedRear) {
    addPart(bodyRoot, spec.cabinW * 0.92, 0.24, 0.58, glassMat, 0, glassTopY + 0.06, spec.cabinZ + spec.cabinLen * 0.42, { rx: -0.45 });
  }

  // CyberCab angular wedge flanks & glowing cyan contour
  if (spec.isCyber) {
    const cyberGlow = getBasicMat(0x22d3ee);
    addPart(bodyRoot, spec.width * 0.96, 0.03, spec.length * 0.96, cyberGlow, 0, spec.sillY + spec.lowerH + 0.01, 0, { castShadow: false });
    addPart(bodyRoot, spec.roofW * 1.02, 0.03, spec.roofLen * 0.96, cyberGlow, 0, glassTopY + spec.cabinH + 0.045, spec.roofZ, { castShadow: false });
    addPart(bodyRoot, spec.width * 0.88, 0.14, 0.44, panoRoofMat, 0, spec.sillY + spec.lowerH + 0.03, -spec.length * 0.34, { rx: 0.28, castShadow: false });
  }

  if (spec.roofRails) {
    const railMat = wearTier >= 2 ? darkTrimMat : chromeMat;
    addPart(bodyRoot, 0.06, 0.06, spec.roofLen * 0.88, railMat, -spec.roofW * 0.42, glassTopY + spec.cabinH + 0.04, spec.roofZ, { castShadow: false });
    addPart(bodyRoot, 0.06, 0.06, spec.roofLen * 0.88, railMat, spec.roofW * 0.42, glassTopY + spec.cabinH + 0.04, spec.roofZ, { castShadow: false });
  }

  // 2. Multi-tier rust, oxidized primer panels & worn patches (disabled for exclusive trophies!)
  if (wearTier >= 1 && !spec.isExcl) {
    const rustDark = getLambertMat('#6e3219');
    const rustMid = getLambertMat('#8a411f');
    const primerMat = getLambertMat('#64748b');
    // Tier 1: mild scuffs on lower sills & wheel arches
    addPart(bodyRoot, 0.03, 0.11, 0.48, rustMid, -spec.width * 0.5 - 0.006, spec.sillY + 0.06, 0.35, { castShadow: false });
    addPart(bodyRoot, 0.03, 0.09, 0.34, rustDark, spec.width * 0.5 + 0.006, spec.sillY + 0.05, -0.35, { castShadow: false });
    if (wearTier >= 2) {
      // Tier 2: obvious rust spots on hood, roof edge, doors & wheel arches
      addPart(bodyRoot, 0.54, 0.025, 0.42, rustDark, -0.24, spec.sillY + spec.lowerH + 0.052, spec.hoodZ + 0.12, { castShadow: false });
      addPart(bodyRoot, 0.04, 0.22, 0.72, rustMid, -spec.width * 0.5 - 0.008, spec.sillY + 0.12, -0.45, { castShadow: false });
      addPart(bodyRoot, 0.44, 0.022, 0.26, rustDark, 0.22, glassTopY + spec.cabinH + 0.045, spec.roofZ - 0.28, { castShadow: false });
      addPart(bodyRoot, 0.04, 0.16, 0.62, rustDark, spec.width * 0.5 + 0.008, spec.sillY + 0.08, 0.55, { castShadow: false });
    }
    if (wearTier >= 3) {
      // Tier 3: mismatched grey primer hood/fender patch + extra corrosion
      addPart(bodyRoot, spec.width * 0.46, 0.03, spec.hoodLen * 0.78, primerMat, spec.width * 0.19, spec.sillY + spec.lowerH + 0.055, spec.hoodZ, { castShadow: false });
      addPart(bodyRoot, 0.045, 0.32, 0.88, primerMat, spec.width * 0.5 + 0.009, spec.sillY + 0.12, -0.78, { castShadow: false });
      addPart(bodyRoot, 0.045, 0.20, 0.56, rustDark, -spec.width * 0.5 - 0.009, spec.sillY + 0.20, 0.72, { castShadow: false });
    }
  }

  // 3. Signature front grilles (-Z = front)
  const frontZ = -spec.length * 0.5 - 0.03;
  const grillY = spec.sillY + 0.18;
  if (spec.bodyStyle === 'exec_sedan_sport' || spec.bodyStyle === 'luxury_suv') {
    const bw = spec.bodyStyle === 'luxury_suv' ? 0.25 : 0.21;
    const bh = spec.bodyStyle === 'luxury_suv' ? 0.22 : 0.16;
    addPart(bodyRoot, bw, bh, 0.06, darkTrimMat, -0.15, grillY, frontZ, { castShadow: false });
    addPart(bodyRoot, bw, bh, 0.06, darkTrimMat, 0.15, grillY, frontZ, { castShadow: false });
    addPart(bodyRoot, bw + 0.04, bh + 0.03, 0.04, chromeMat, -0.15, grillY - 0.01, frontZ + 0.015, { castShadow: false });
    addPart(bodyRoot, bw + 0.04, bh + 0.03, 0.04, chromeMat, 0.15, grillY - 0.01, frontZ + 0.015, { castShadow: false });
  } else if (spec.bodyStyle === 'exec_sedan' || spec.bodyStyle === 'minivan_vip') {
    addPart(bodyRoot, 0.72, 0.22, 0.05, chromeMat, 0, grillY, frontZ, { castShadow: false });
    addPart(bodyRoot, 0.58, 0.04, 0.06, darkTrimMat, 0, grillY + 0.05, frontZ - 0.005, { castShadow: false });
    addPart(bodyRoot, 0.58, 0.04, 0.06, darkTrimMat, 0, grillY + 0.13, frontZ - 0.005, { castShadow: false });
  } else if (spec.isEv) {
    // Full-width glowing LED strip across EV nose
    const evLedMat = getBasicMat(spec.isCyber ? 0x22d3ee : 0x34d399);
    addPart(bodyRoot, spec.width * 0.84, 0.05, 0.055, evLedMat, 0, grillY + 0.06, frontZ, { castShadow: false });
    addPart(bodyRoot, 0.64, 0.10, 0.04, darkTrimMat, 0, grillY - 0.07, frontZ, { castShadow: false });
  } else {
    addPart(bodyRoot, 0.62, 0.15, 0.05, darkTrimMat, 0, grillY, frontZ, { castShadow: false });
    if (usePremTrim) {
      addPart(bodyRoot, 0.64, 0.03, 0.055, chromeMat, 0, grillY + 0.12, frontZ - 0.005, { castShadow: false });
    }
  }

  // Mirrors on all vehicles for crisp top-down silhouette
  const mirrorY = glassTopY + 0.04;
  const mirrorZ = spec.cabinZ - spec.cabinLen * 0.34;
  addPart(bodyRoot, 0.14, 0.08, 0.12, bodyMat, -spec.width * 0.5 - 0.055, mirrorY, mirrorZ, { castShadow: false });
  addPart(bodyRoot, 0.14, 0.08, 0.12, bodyMat, spec.width * 0.5 + 0.055, mirrorY, mirrorZ, { castShadow: false });

  // 4. Wheels (larger chrome rims & low-profile tires on EV/Business; plain steelies/spare on worn cars)
  const wheels = [];
  const tireGeo = spec.isSuv ? TIRE_GEO_SUV : (spec.isBiz || spec.isEv) ? TIRE_GEO_PREM : TIRE_GEO_STD;
  const rimGeo = spec.isSuv ? RIM_GEO_SUV : (spec.isBiz || spec.isEv) ? RIM_GEO_LOWPROF : RIM_GEO_STD;
  const wheelMat = getTexturedSharedMat('tire_tread', () => new THREE.MeshLambertMaterial({
    color: '#1e242e',
    map: getTireTreadTexture() || null
  }));
  const wheelX = spec.width * 0.5 + 0.015;
  const wheelY = spec.wheelRadius;
  const alloyMat = spec.isExcl
    ? getCarMat(themeC, true, 0, true)
    : getCarMat(spec.isBiz || spec.isEv ? '#f1f5f9' : '#cbd5e1', true, 0);
  const steelMat = getLambertMat('#475569');

  const wheelCoords = spec.is6x6
    ? [
        [-wheelX, -spec.wheelBase - 0.14],
        [wheelX, -spec.wheelBase - 0.14],
        [-wheelX, 0.56],
        [wheelX, 0.56],
        [-wheelX, 1.38],
        [wheelX, 1.38]
      ]
    : [
        [-wheelX, spec.wheelBase],
        [wheelX, spec.wheelBase],
        [-wheelX, -spec.wheelBase],
        [wheelX, -spec.wheelBase]
      ];
  const outerOffset = (spec.isSuv ? 0.112 : 0.098);
  for (let i = 0; i < wheelCoords.length; i += 1) {
    const [wx, wz] = wheelCoords[i];
    const side = wx < 0 ? -1 : 1;
    const wg = new THREE.Group();
    wg.position.set(wx, wheelY, wz);
    wg.add(new THREE.Mesh(tireGeo, wheelMat));
    const useAlloy = (isPremium || spec.isExcl || wearTier === 0);
    if (useAlloy) {
      wg.add(new THREE.Mesh(rimGeo, getLambertMat('#0f172a')));
      // 5-spoke star alloy wheel on outer face
      const spokeCount = spec.isBiz || spec.isExcl ? 5 : 4;
      const spokeScale = spec.wheelRadius / 0.24;
      for (let sp = 0; sp < spokeCount; sp += 1) {
        const sk = new THREE.Mesh(SPOKE_GEO, alloyMat);
        sk.position.set(side * outerOffset, 0, 0);
        sk.scale.set(1, spokeScale * 0.92, 1);
        sk.rotation.x = (sp * Math.PI) / spokeCount;
        wg.add(sk);
      }
      const hub = new THREE.Mesh(HUB_CAP_GEO, spec.isExcl ? exclGlowMatC || alloyMat : chromeMat);
      hub.position.set(side * (outerOffset + 0.008), 0, 0);
      wg.add(hub);
    } else {
      // Mismatched spare rim on one corner for heavily worn cars
      wg.add(new THREE.Mesh(RIM_GEO_STD, wearTier === 3 && i === 0 ? getLambertMat('#7c2d12') : steelMat));
    }
    g.add(wg);
    wheels.push(wg);
  }

  // 5. Roof signs (class-distinct; exclusives get a spinning glowing crown/crystal instead of taxi cube!)
  let exclCrystal = null;
  if (spec.isExcl) {
    const cTopY = (spec.bodyStyle === 'excl_spyder' ? glassTopY + 0.55 : glassTopY + spec.cabinH + 0.42);
    exclCrystal = new THREE.Mesh(CRYSTAL_GEO, exclGlowMatC || getBasicMat(0xfbbf24));
    exclCrystal.position.set(0, cTopY, spec.roofZ);
    exclCrystal.scale.setScalar(0.85 + exclStars * 0.18);
    g.add(exclCrystal);
    if (spec.bodyStyle === 'excl_limo') {
      addPart(bodyRoot, 0.46, 0.10, 0.16, goldTrimMat, 0, glassTopY + spec.cabinH + 0.04, spec.roofZ, { castShadow: false });
    }
  } else if (isTaxi) {
    const roofTopY = glassTopY + spec.cabinH + 0.03;
    if (car?.modelKey === 'ev_waybot' || car?.modelKey === 'ev_robotaxi' || modelCfg?.isAutonomous) {
      const sensorBase = getLambertMat('#0f172a');
      const lidarMat = getBasicMat(0x22d3ee);
      addPart(bodyRoot, 0.34, 0.08, 0.34, sensorBase, 0, roofTopY, spec.roofZ - 0.05, { castShadow: false });
      addPart(bodyRoot, 0.22, 0.12, 0.22, lidarMat, 0, roofTopY + 0.08, spec.roofZ - 0.05, { castShadow: false });
    } else if (spec.isCyber) {
      const cyberLed = getBasicMat(0x22d3ee);
      addPart(bodyRoot, 0.68, 0.07, 0.14, getLambertMat('#0f172a'), 0, roofTopY, spec.roofZ - 0.05, { castShadow: false });
      addPart(bodyRoot, 0.62, 0.035, 0.09, cyberLed, 0, roofTopY + 0.06, spec.roofZ - 0.05, { castShadow: false });
    } else if (spec.isBiz) {
      addPart(bodyRoot, 0.56, 0.065, 0.15, getLambertMat('#0f172a'), 0, roofTopY, spec.roofZ - 0.08, { castShadow: false });
      addPart(bodyRoot, 0.48, 0.03, 0.10, goldTrimMat, 0, roofTopY + 0.058, spec.roofZ - 0.08, { castShadow: false });
    } else if (spec.isEv) {
      addPart(bodyRoot, 0.64, 0.07, 0.14, getLambertMat('#0f172a'), 0, roofTopY, spec.roofZ - 0.05, { castShadow: false });
      addPart(bodyRoot, 0.56, 0.035, 0.08, getBasicMat(0x34d399), 0, roofTopY + 0.06, spec.roofZ - 0.05, { castShadow: false });
    } else {
      const signHex = wearTier >= 2 ? '#b48a34' : '#ffb800';
      addPart(bodyRoot, 0.54, 0.16, 0.24, getLambertMat(signHex), 0, roofTopY + 0.01, spec.roofZ - 0.05, { castShadow: false });
      addPart(bodyRoot, 0.56, 0.035, 0.26, darkTrimMat, 0, roofTopY, spec.roofZ - 0.05, { castShadow: false });
      if (isEconomy) {
        addPart(bodyRoot, 0.025, 0.11, spec.length * 0.62, taxiCheckMat, -spec.width * 0.5 - 0.008, spec.sillY + 0.22, 0, { castShadow: false });
        addPart(bodyRoot, 0.025, 0.11, spec.length * 0.62, taxiCheckMat, spec.width * 0.5 + 0.008, spec.sillY + 0.22, 0, { castShadow: false });
      }
    }
  }

  // 6. Headlights, EV cyan underglow, solid tailbar & beams
  const headHex = wearTier >= 2 ? 0xc8a45c : spec.isCyber ? 0x67e8f9 : spec.isEv ? 0x6ee7b7 : spec.isBiz ? 0xe0f2fe : 0xffe58f;
  const headMat = getBasicMat(headHex);
  const hw = spec.isBiz || spec.isEv ? 0.38 : 0.25;
  const hh = spec.isBiz || spec.isEv ? 0.08 : 0.14;
  const h1 = addPart(bodyRoot, hw, hh, 0.06, headMat, -spec.width * 0.34, spec.sillY + 0.22, -spec.length * 0.5 - 0.02, { castShadow: false });
  const h2 = addPart(bodyRoot, hw, hh, 0.06, wearTier >= 3 ? getBasicMat(0x7a6638) : headMat, spec.width * 0.34, spec.sillY + 0.22, -spec.length * 0.5 - 0.02, { castShadow: false });

  // Soft EV / Exclusive underglow (additive glow plane under chassis)
  if ((spec.isExcl || spec.isEv) && !isBroken) {
    const ugHex = spec.isExcl ? new THREE.Color(themeA).getHex() : (spec.isCyber ? 0x22d3ee : 0x10b981);
    const ugOp = spec.isExcl ? Math.min(0.62, 0.36 + exclStars * 0.08) : 0.28;
    const ugScaleBoost = spec.isExcl ? (1.1 + exclStars * 0.06) : 1.0;
    const ug = new THREE.Mesh(GLOW_PLANE_GEO, getAdditiveGlowMat(ugHex, ugOp, 'radial'));
    ug.scale.set(spec.width * 1.44 * ugScaleBoost, 1, spec.length * 1.18 * ugScaleBoost);
    ug.position.set(0, 0.056, 0);
    ug.renderOrder = 1;
    g.add(ug);
  }

  const shadowMesh = new THREE.Mesh(GLOW_PLANE_GEO, getVehicleShadowMat());
  shadowMesh.scale.set(spec.width * 1.48, 1, spec.length * 1.32);
  shadowMesh.position.set(0, 0.054, 0);
  shadowMesh.renderOrder = 1;
  g.add(shadowMesh);

  const beamMat = getAdditiveGlowMat(headHex, wearTier >= 2 ? 0.26 : 0.44, 'beam');
  const beam = new THREE.Mesh(BEAM_PLANE_GEO, beamMat);
  beam.position.set(0, 0.062, -spec.length * 0.5 - 2.85);
  beam.renderOrder = 2;
  beam.visible = false;
  g.add(beam);

  const tailGlowMat = getAdditiveGlowMat(0xef4444, 0.32, 'radial');
  const tailGlow = new THREE.Mesh(GLOW_PLANE_GEO, tailGlowMat);
  tailGlow.scale.set(spec.width * 1.45, 1, 1.45);
  tailGlow.position.set(0, 0.062, spec.length * 0.5 + 0.45);
  tailGlow.renderOrder = 2;
  tailGlow.visible = false;
  g.add(tailGlow);

  const tailMat = getBasicMat(0xef4444);
  if (spec.isEv || spec.isBiz || spec.isSport) {
    addPart(bodyRoot, spec.width * 0.90, 0.07, 0.055, tailMat, 0, spec.sillY + 0.28, spec.length * 0.5 + 0.02, { castShadow: false });
  } else {
    addPart(bodyRoot, 0.30, 0.13, 0.05, tailMat, -spec.width * 0.34, spec.sillY + 0.26, spec.length * 0.5 + 0.02, { castShadow: false });
    addPart(bodyRoot, 0.30, 0.13, 0.05, tailMat, spec.width * 0.34, spec.sillY + 0.26, spec.length * 0.5 + 0.02, { castShadow: false });
  }

  // 7. Pooled low-poly hood smoke (3 puffs) shown when broken or wearTier === 3
  const smoke = new THREE.Group();
  smoke.position.set(0, spec.sillY + spec.lowerH + 0.12, spec.hoodZ);
  for (let i = 0; i < 3; i += 1) {
    const puff = new THREE.Mesh(SMOKE_GEO, getSmokeMat(0.62 - i * 0.15));
    puff.position.set((i - 1) * 0.16, i * 0.28, 0);
    puff.scale.setScalar(0.72 + i * 0.24);
    smoke.add(puff);
  }
  smoke.visible = isBroken || wearTier === 3;
  g.add(smoke);

  const nitroFlame = new THREE.Group();
  nitroFlame.position.set(0, spec.sillY + 0.14, spec.length * 0.5 + 0.10);
  const flameOuterMat = getBasicMat(0x38bdf8);
  const flameCoreMat = getBasicMat(0xfef08a);
  addPart(nitroFlame, 0.22, 0.14, 0.56, flameOuterMat, -0.22, 0, 0.22, { castShadow: false });
  addPart(nitroFlame, 0.22, 0.14, 0.56, flameOuterMat, 0.22, 0, 0.22, { castShadow: false });
  addPart(nitroFlame, 0.12, 0.08, 0.36, flameCoreMat, -0.22, 0.02, 0.14, { castShadow: false });
  addPart(nitroFlame, 0.12, 0.08, 0.36, flameCoreMat, 0.22, 0.02, 0.14, { castShadow: false });
  nitroFlame.visible = false;
  g.add(nitroFlame);

  return {
    group: g,
    bodyMesh,
    shadowMesh,
    wheels,
    headlights: [h1, h2],
    headlightBeams: [beam],
    taillightGlows: [tailGlow],
    smoke,
    nitroFlame,
    exclCrystal,
    isExclusive: spec.isExcl,
    exclSparkHex: spec.isExcl ? new THREE.Color(themeB).getHex() : null,
    wearTier,
    visualKey: getCarVisualKey(car, paintHex, isTaxi)
  };
}

export function createDetailedHelicopterMesh(car, paintHex = '#06b6d4') {
  const g = new THREE.Group();
  const isVip = car?.modelKey === 'heli_aerojet' || car?.modelKey === 'heli_airbus_h130';
  const wearTier = getCarWearTier(car);
  const glbHeli = cloneCarGlb(car?.modelKey, { length: 4.8 });
  if (glbHeli) {
    g.add(glbHeli.root);
    const hitMat = getTexturedSharedMat('heli_glb_pick', () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    const bodyMesh = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, hitMat);
    bodyMesh.scale.set(1.8, 1.6, 4.6);
    bodyMesh.position.set(0, 0.85, 0.35);
    g.add(bodyMesh);
    const shadowMesh = new THREE.Mesh(GLOW_PLANE_GEO, getVehicleShadowMat());
    shadowMesh.scale.set(3.0, 1, 4.2);
    shadowMesh.position.set(0, 0.054, 0.45);
    shadowMesh.renderOrder = 1;
    g.add(shadowMesh);
    const heliBeam = new THREE.Mesh(BEAM_PLANE_GEO, getAdditiveGlowMat(0xfef08a, 0.34, 'beam'));
    heliBeam.position.set(0, 0.062, -3.9);
    heliBeam.renderOrder = 2;
    heliBeam.visible = false;
    g.add(heliBeam);
    const smoke = new THREE.Group();
    smoke.position.set(0, 1.35, 0.4);
    smoke.add(new THREE.Mesh(SMOKE_GEO, getSmokeMat(0.6)));
    smoke.visible = Boolean(car?.isBroken);
    g.add(smoke);
    return {
      group: g,
      bodyMesh,
      shadowMesh,
      wheels: [],
      headlights: [],
      headlightBeams: [heliBeam],
      taillightGlows: [],
      smoke,
      mainRotor: glbHeli.rotorMain || null,
      tailRotor: glbHeli.rotorTail || null,
      isHeli: true,
      isGlb: true,
      wearTier,
      visualKey: `heli|${car?.modelKey || 'heli'}|${paintHex}|w${wearTier}|${car?.isBroken ? 1 : 0}|g1`
    };
  }
  const mainMat = getCarMat(isVip ? '#0f172a' : paintHex, true, wearTier);
  const trimMat = getCarMat(isVip ? '#eab308' : '#38bdf8', wearTier === 0, 0);
  const glassMat = getCarMat('#162230', true, 0);
  const skidMat = getLambertMat('#94a3b8');

  const bodyMesh = addPart(g, 1.15, 0.95, 2.2, mainMat, 0, 0.32, 0);
  addPart(g, 1.02, 0.62, 0.85, glassMat, 0, 0.56, -1.05, { castShadow: false });
  addPart(g, 1.20, 0.14, 2.25, trimMat, 0, 0.72, 0, { castShadow: false });
  addPart(g, 0.30, 0.32, 2.15, mainMat, 0, 0.68, 1.85);
  addPart(g, 0.14, 0.78, 0.52, trimMat, 0, 0.82, 2.75, { castShadow: false });
  addPart(g, 0.10, 0.09, 2.35, skidMat, -0.52, 0.0, -0.05, { castShadow: false });
  addPart(g, 0.10, 0.09, 2.35, skidMat, 0.52, 0.0, -0.05, { castShadow: false });
  for (const sz of [-0.65, 0.65]) {
    addPart(g, 0.08, 0.32, 0.08, skidMat, -0.50, 0.06, sz, { castShadow: false });
    addPart(g, 0.08, 0.32, 0.08, skidMat, 0.50, 0.06, sz, { castShadow: false });
  }

  const shadowMesh = new THREE.Mesh(GLOW_PLANE_GEO, getVehicleShadowMat());
  shadowMesh.scale.set(3.0, 1, 4.2);
  shadowMesh.position.set(0, 0.054, 0.45);
  shadowMesh.renderOrder = 1;
  g.add(shadowMesh);

  const head = addPart(g, 0.24, 0.14, 0.12, getBasicMat(0xfef08a), 0, 0.38, -1.42, { castShadow: false });
  addPart(g, 0.14, 0.12, 0.14, getBasicMat(0xef4444), 0, 1.12, 2.8, { castShadow: false });
  const heliBeam = new THREE.Mesh(BEAM_PLANE_GEO, getAdditiveGlowMat(0xfef08a, 0.34, 'beam'));
  heliBeam.position.set(0, 0.062, -3.9);
  heliBeam.renderOrder = 2;
  heliBeam.visible = false;
  g.add(heliBeam);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.46, 0);
  addPart(mainRotor, 0.22, 0.20, 0.22, getLambertMat('#334155'), 0, -0.18, 0, { castShadow: false });
  addPart(mainRotor, 4.35, 0.05, 0.18, getLambertMat('#e2e8f0'), 0, 0, 0, { castShadow: false });
  addPart(mainRotor, 0.18, 0.05, 4.35, getLambertMat('#e2e8f0'), 0, 0, 0, { castShadow: false });
  g.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.16, 1.22, 2.75);
  addPart(tailRotor, 0.05, 0.92, 0.12, getLambertMat('#cbd5e1'), 0, -0.46, 0, { castShadow: false });
  addPart(tailRotor, 0.05, 0.12, 0.92, getLambertMat('#cbd5e1'), 0, -0.06, 0, { castShadow: false });
  g.add(tailRotor);

  const smoke = new THREE.Group();
  smoke.position.set(0, 1.35, 0.4);
  const puff = new THREE.Mesh(SMOKE_GEO, getSmokeMat(0.6));
  smoke.add(puff);
  smoke.visible = Boolean(car?.isBroken);
  g.add(smoke);

  return {
    group: g,
    bodyMesh,
    shadowMesh,
    wheels: [],
    headlights: [head],
    headlightBeams: [heliBeam],
    taillightGlows: [],
    smoke,
    mainRotor,
    tailRotor,
    isHeli: true,
    wearTier,
    visualKey: `heli|${car?.modelKey || 'heli'}|${paintHex}|w${wearTier}|${car?.isBroken ? 1 : 0}`
  };
}

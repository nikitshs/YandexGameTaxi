// js/cars3d.js
// Оптимизированные 3D-модели 17 автомобилей разных классов и кузовов (седан, универсал,
// лифтбэк, фастбэк, кроссовер, шутинг-брейк EV, бизнес-седан, минивэн, SUV) с визуальным износом

import * as THREE from './vendor/three.module.min.js';
import { CONFIG } from './config.js';
import { getLambertMat, getBasicMat, SHARED_GEOS } from './buildings3d.js';

function markSharedGeo(geo) {
  geo.userData.shared = true;
  return geo;
}

const TIRE_GEO_STD = markSharedGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.19, 10));
TIRE_GEO_STD.rotateZ(Math.PI / 2);
const TIRE_GEO_SUV = markSharedGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10));
TIRE_GEO_SUV.rotateZ(Math.PI / 2);
const RIM_GEO = markSharedGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.205, 8));
RIM_GEO.rotateZ(Math.PI / 2);
const SMOKE_GEO = markSharedGeo(new THREE.DodecahedronGeometry(0.38, 0));
const BEAM_PLANE_GEO = markSharedGeo(new THREE.PlaneGeometry(2.6, 5.8));
BEAM_PLANE_GEO.rotateX(-Math.PI / 2);
const GLOW_PLANE_GEO = markSharedGeo(new THREE.PlaneGeometry(1, 1));
GLOW_PLANE_GEO.rotateX(-Math.PI / 2);

let radialGlowTex = null;
let headlightBeamTex = null;
let vehicleShadowTex = null;
let vehicleShadowMat = null;
const glowMatCache = new Map();

export function getVehicleShadowTexture() {
  if (vehicleShadowTex) return vehicleShadowTex;
  if (typeof document === 'undefined') return null;
  const cvs = document.createElement('canvas');
  cvs.width = 64;
  cvs.height = 64;
  const ctx = cvs.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 64, 64);
  const drawRounded = (pad, r, alpha) => {
    const x = pad;
    const y = pad;
    const w = 64 - pad * 2;
    const h = 64 - pad * 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    ctx.fill();
  };
  drawRounded(6, 13, 0.22);
  drawRounded(10, 10, 0.34);
  drawRounded(14, 7, 0.44);
  vehicleShadowTex = new THREE.CanvasTexture(cvs);
  vehicleShadowTex.userData = { shared: true };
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

const phongMatCache = new Map();

function getCarMat(hex, glossy = false) {
  if (!glossy) return getLambertMat(hex);
  const key = `phong_${hex}`;
  if (!phongMatCache.has(key)) {
    const mat = new THREE.MeshPhongMaterial({
      color: hex,
      shininess: 88,
      specular: 0x3b4252
    });
    mat.userData.shared = true;
    phongMatCache.set(key, mat);
  }
  return phongMatCache.get(key);
}

function addPart(parent, w, h, d, mat, x, y, z, { castShadow = false, rx = 0 } = {}) {
  const m = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y + h * 0.5, z);
  if (rx) m.rotation.x = rx;
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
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
    isEv: car.class === 'electro'
  };

  switch (style) {
    case 'sedan_boxy':
      return { ...base, length: 3.04, width: 1.48, lowerH: 0.45, cabinH: 0.44 };
    case 'sedan_compact':
      return { ...base, length: 3.00, width: 1.46, lowerH: 0.42, cabinH: 0.43 };
    case 'wagon':
      return {
        ...base,
        length: 3.24,
        width: 1.50,
        lowerH: 0.45,
        cabinH: 0.49,
        cabinZ: 0.28,
        cabinLen: 1.98,
        roofZ: 0.30,
        roofLen: 1.88,
        hasTrunk: false,
        roofRails: true
      };
    case 'liftback':
      return {
        ...base,
        length: 3.22,
        width: 1.52,
        cabinZ: 0.08,
        cabinLen: 1.56,
        roofLen: 1.15,
        slopedRear: true,
        hasTrunk: false
      };
    case 'fastback':
      return {
        ...base,
        length: 3.36,
        width: 1.56,
        sillY: 0.20,
        lowerH: 0.42,
        hoodLen: 1.22,
        cabinH: 0.38,
        cabinZ: 0.14,
        cabinLen: 1.62,
        roofLen: 1.06,
        slopedRear: true,
        hasTrunk: false
      };
    case 'sedan_sleek':
      return { ...base, length: 3.14, width: 1.49, lowerH: 0.42, cabinH: 0.40 };
    case 'sedan_wide':
      return { ...base, length: 3.38, width: 1.58, lowerH: 0.44, hoodLen: 1.24, cabinLen: 1.54, wheelBase: 1.05 };
    case 'crossover':
    case 'crossover_ev':
    case 'crossover_ev_lux':
      return {
        ...base,
        length: 3.24,
        width: 1.60,
        sillY: 0.29,
        lowerH: 0.50,
        hoodH: 0.42,
        cabinW: 1.32,
        cabinH: 0.46,
        cabinZ: 0.24,
        cabinLen: 1.76,
        roofW: 1.24,
        roofZ: 0.26,
        roofLen: 1.56,
        wheelBase: 1.0,
        wheelRadius: 0.28,
        hasTrunk: false,
        roofRails: true,
        isSuv: true
      };
    case 'sedan_ev':
      return { ...base, length: 3.24, width: 1.52, lowerH: 0.43, cabinH: 0.41, hoodLen: 1.14 };
    case 'shooting_brake':
      return {
        ...base,
        length: 3.44,
        width: 1.62,
        sillY: 0.22,
        lowerH: 0.43,
        hoodLen: 1.16,
        cabinW: 1.34,
        cabinH: 0.40,
        cabinZ: 0.22,
        cabinLen: 1.84,
        roofW: 1.24,
        roofZ: 0.18,
        roofLen: 1.48,
        wheelBase: 1.08,
        slopedRear: true,
        hasTrunk: false
      };
    case 'exec_sedan':
    case 'exec_sedan_sport':
      return {
        ...base,
        length: 3.52,
        width: 1.60,
        sillY: 0.21,
        lowerH: 0.44,
        hoodLen: 1.28,
        hoodZ: -1.04,
        cabinW: 1.32,
        cabinH: 0.41,
        cabinZ: 0.12,
        cabinLen: 1.58,
        roofW: 1.22,
        roofZ: 0.10,
        roofLen: 1.32,
        wheelBase: 1.10
      };
    case 'minivan_vip':
      return {
        ...base,
        length: 3.58,
        width: 1.64,
        sillY: 0.25,
        lowerH: 0.56,
        hoodH: 0.46,
        hoodLen: 0.80,
        hoodZ: -1.32,
        cabinW: 1.48,
        cabinH: 0.58,
        cabinZ: 0.34,
        cabinLen: 2.42,
        roofW: 1.40,
        roofZ: 0.36,
        roofLen: 2.30,
        wheelBase: 1.14,
        hasTrunk: false,
        isVan: true
      };
    case 'luxury_suv':
      return {
        ...base,
        length: 3.50,
        width: 1.70,
        sillY: 0.31,
        lowerH: 0.54,
        hoodH: 0.46,
        hoodLen: 1.20,
        hoodZ: -1.06,
        cabinW: 1.42,
        cabinH: 0.50,
        cabinZ: 0.30,
        cabinLen: 1.92,
        roofW: 1.32,
        roofZ: 0.32,
        roofLen: 1.74,
        wheelBase: 1.10,
        wheelRadius: 0.28,
        hasTrunk: false,
        roofRails: true,
        isSuv: true
      };
    default:
      return base;
  }
}

export function getCarVisualKey(car, paintHex, isTaxi = true) {
  const worn = Boolean(car?.isUsed) || (car?.condition ?? 100) < 62 || car?.class === 'economy' ? 1 : 0;
  const dirty = (car?.cleanliness ?? 100) < 55 ? 1 : 0;
  const broken = car?.isBroken ? 1 : 0;
  return `${car?.modelKey || car?.class || 'sedan'}|${paintHex}|${worn}|${dirty}|${broken}|${isTaxi ? 1 : 0}`;
}

export function createDetailedCarMesh(car, paintHex, isTaxi = true) {
  const modelCfg = CONFIG.CARS.CATALOG.find((m) => m.key === car?.modelKey);
  const spec = getBodySpec(car || {}, modelCfg);

  const isEconomy = (car?.class || 'economy') === 'economy';
  const isWorn = Boolean(car?.isUsed) || (car?.condition ?? 100) < 62 || (isEconomy && (car?.condition ?? 100) < 88);
  const isDirty = (car?.cleanliness ?? 100) < 55;
  const isPremium = !isEconomy && (car?.class === 'business' || car?.class === 'electro' || !car?.isUsed);

  const g = new THREE.Group();
  const bodyMat = getCarMat(paintHex, isPremium && !isWorn);
  const darkTrimMat = getLambertMat(isWorn ? '#1e2026' : '#111318');
  const glassMat = getCarMat(isPremium ? '#0f172a' : '#18202c', isPremium);
  const chromeMat = getCarMat(isPremium ? '#cbd5e1' : '#64748b', true);
  const claddingMat = getLambertMat(isDirty ? '#5c4b3b' : '#262b34');

  // 1. Нижняя силовая часть кузова + пороги (dirty/worn получают потёртые пороги и ржавые пятна)
  const bodyMesh = addPart(g, spec.width, spec.lowerH, spec.length, bodyMat, 0, spec.sillY, 0);
  addPart(g, spec.width + 0.04, 0.11, spec.length + 0.04, claddingMat, 0, spec.sillY - 0.03, 0, { castShadow: false });

  // Бамперы спереди (-Z) и сзади (+Z)
  addPart(g, spec.width + 0.02, 0.16, 0.12, darkTrimMat, 0, spec.sillY + 0.02, -spec.length * 0.5 - 0.02);
  addPart(g, spec.width + 0.02, 0.16, 0.12, darkTrimMat, 0, spec.sillY + 0.02, spec.length * 0.5 + 0.02);

  // Капот (слегка профилированный)
  addPart(g, spec.width * 0.92, 0.06, spec.hoodLen, bodyMat, 0, spec.sillY + spec.lowerH - 0.01, spec.hoodZ);

  // Остекление салона + крыша
  const glassTopY = spec.sillY + spec.lowerH;
  addPart(g, spec.cabinW, spec.cabinH, spec.cabinLen, glassMat, 0, glassTopY, spec.cabinZ);
  addPart(g, spec.roofW, 0.06, spec.roofLen, bodyMat, 0, glassTopY + spec.cabinH - 0.02, spec.roofZ);

  if (spec.slopedRear) {
    // Плавный покатый срез стекла для лифтбэка / фастбэка / Zeekr
    addPart(g, spec.cabinW * 0.92, 0.24, 0.58, glassMat, 0, glassTopY + 0.06, spec.cabinZ + spec.cabinLen * 0.42, {
      rx: -0.45
    });
  }

  if (spec.roofRails) {
    addPart(g, 0.06, 0.06, spec.roofLen * 0.88, chromeMat, -spec.roofW * 0.42, glassTopY + spec.cabinH + 0.04, spec.roofZ, {
      castShadow: false
    });
    addPart(g, 0.06, 0.06, spec.roofLen * 0.88, chromeMat, spec.roofW * 0.42, glassTopY + spec.cabinH + 0.04, spec.roofZ, {
      castShadow: false
    });
  }

  // Пятна потёртости и ржавчины на б/у и изношенных машинах
  if (isWorn) {
    const rustMat = getLambertMat('#7c4a2d');
    const primerMat = getLambertMat('#64748b');
    addPart(g, 0.04, 0.14, 0.42, rustMat, -spec.width * 0.5 - 0.005, spec.sillY + 0.09, 0.48, { castShadow: false });
    addPart(g, 0.04, 0.12, 0.36, primerMat, spec.width * 0.5 + 0.005, spec.sillY + 0.18, -0.42, { castShadow: false });
    addPart(g, 0.38, 0.02, 0.28, primerMat, -0.22, spec.sillY + spec.lowerH + 0.052, spec.hoodZ + 0.1, {
      castShadow: false
    });
  }

  // 2. Узнаваемая решётка радиатора по реальным прототипам (перед = -Z)
  const frontZ = -spec.length * 0.5 - 0.03;
  const grillY = spec.sillY + 0.18;
  if (spec.bodyStyle === 'exec_sedan_sport' || spec.bodyStyle === 'luxury_suv') {
    // BMW twin-kidney
    const bw = spec.bodyStyle === 'luxury_suv' ? 0.25 : 0.21;
    const bh = spec.bodyStyle === 'luxury_suv' ? 0.22 : 0.16;
    addPart(g, bw, bh, 0.06, darkTrimMat, -0.15, grillY, frontZ, { castShadow: false });
    addPart(g, bw, bh, 0.06, darkTrimMat, 0.15, grillY, frontZ, { castShadow: false });
    addPart(g, bw + 0.04, bh + 0.03, 0.04, chromeMat, -0.15, grillY - 0.01, frontZ + 0.015, { castShadow: false });
    addPart(g, bw + 0.04, bh + 0.03, 0.04, chromeMat, 0.15, grillY - 0.01, frontZ + 0.015, { castShadow: false });
  } else if (spec.bodyStyle === 'exec_sedan' || spec.bodyStyle === 'minivan_vip') {
    // Mercedes хромированная многоламельная решётка
    addPart(g, 0.68, 0.22, 0.05, chromeMat, 0, grillY, frontZ, { castShadow: false });
    addPart(g, 0.56, 0.04, 0.06, darkTrimMat, 0, grillY + 0.05, frontZ - 0.005, { castShadow: false });
    addPart(g, 0.56, 0.04, 0.06, darkTrimMat, 0, grillY + 0.13, frontZ - 0.005, { castShadow: false });
  } else if (spec.isEv) {
    // Гладкий нос EV с бирюзовой или чёрной вставкой
    const evAccent = getCarMat('#10b981', true);
    addPart(g, 0.72, 0.06, 0.05, evAccent, 0, grillY + 0.04, frontZ, { castShadow: false });
    addPart(g, 0.64, 0.11, 0.04, darkTrimMat, 0, grillY - 0.06, frontZ, { castShadow: false });
  } else {
    addPart(g, 0.62, 0.15, 0.05, darkTrimMat, 0, grillY, frontZ, { castShadow: false });
    if (isPremium) {
      addPart(g, 0.64, 0.03, 0.055, chromeMat, 0, grillY + 0.12, frontZ - 0.005, { castShadow: false });
    }
  }

  // Зеркала и молдинги у Comfort/EV/Business
  if (isPremium || spec.bodyStyle !== 'sedan_compact') {
    const mirrorY = glassTopY + 0.04;
    const mirrorZ = spec.cabinZ - spec.cabinLen * 0.34;
    addPart(g, 0.13, 0.08, 0.12, bodyMat, -spec.width * 0.5 - 0.05, mirrorY, mirrorZ, { castShadow: false });
    addPart(g, 0.13, 0.08, 0.12, bodyMat, spec.width * 0.5 + 0.05, mirrorY, mirrorZ, { castShadow: false });
  }
  if (spec.bodyStyle === 'exec_sedan' || spec.bodyStyle === 'sedan_wide' || spec.bodyStyle === 'exec_sedan_sport') {
    addPart(g, 0.03, 0.04, spec.cabinLen, chromeMat, -spec.cabinW * 0.5 - 0.01, glassTopY, spec.cabinZ, {
      castShadow: false
    });
    addPart(g, 0.03, 0.04, spec.cabinLen, chromeMat, spec.cabinW * 0.5 + 0.01, glassTopY, spec.cabinZ, {
      castShadow: false
    });
  }

  // 3. Колёса (литые серебристые диски на премиум/комфорт, чёрные штамповки на экономе)
  const wheels = [];
  const tireGeo = spec.isSuv ? TIRE_GEO_SUV : TIRE_GEO_STD;
  const wheelMat = getLambertMat('#0b0d11');
  const wheelX = spec.width * 0.5 + 0.01;
  const wheelY = spec.wheelRadius;
  const showAlloys = isPremium && !isWorn;
  const alloyMat = getCarMat(spec.bodyStyle === 'luxury_suv' || spec.bodyStyle === 'shooting_brake' ? '#e2e8f0' : '#94a3b8', true);

  for (const [wx, wz] of [
    [-wheelX, spec.wheelBase],
    [wheelX, spec.wheelBase],
    [-wheelX, -spec.wheelBase],
    [wheelX, -spec.wheelBase]
  ]) {
    const wg = new THREE.Group();
    wg.position.set(wx, wheelY, wz);
    const tireMesh = new THREE.Mesh(tireGeo, wheelMat);
    wg.add(tireMesh);
    if (showAlloys) {
      const rim = new THREE.Mesh(RIM_GEO, alloyMat);
      wg.add(rim);
    }
    g.add(wg);
    wheels.push(wg);
  }

  // 4. Taxi roof signs & iconic Western livery accents
  if (isTaxi) {
    const roofTopY = glassTopY + spec.cabinH + 0.03;
    if (car?.modelKey === 'ev_waybot' || modelCfg?.isAutonomous) {
      // Autonomous RoboTaxi cyan LiDAR sensor dome + front scanner strip
      const sensorBase = getLambertMat('#0f172a');
      const lidarMat = getBasicMat(0x22d3ee);
      addPart(g, 0.34, 0.08, 0.34, sensorBase, 0, roofTopY, spec.roofZ - 0.05, { castShadow: false });
      addPart(g, 0.22, 0.12, 0.22, lidarMat, 0, roofTopY + 0.08, spec.roofZ - 0.05, { castShadow: false });
      addPart(g, 0.56, 0.04, 0.04, lidarMat, 0, spec.sillY + 0.30, -spec.length * 0.5 - 0.035, { castShadow: false });
    } else if (car?.modelKey === 'ev_cybercab') {
      // Sleek CyberCab wedge lightbar
      const cyberLed = getBasicMat(0x22d3ee);
      addPart(g, spec.width * 0.78, 0.05, 0.06, cyberLed, 0, spec.sillY + 0.32, -spec.length * 0.5 - 0.035, { castShadow: false });
      addPart(g, 0.58, 0.10, 0.16, getLambertMat('#0f172a'), 0, roofTopY, spec.roofZ - 0.05, { castShadow: false });
      addPart(g, 0.52, 0.04, 0.10, cyberLed, 0, roofTopY + 0.07, spec.roofZ - 0.05, { castShadow: false });
    } else if (car?.class === 'business') {
      addPart(g, 0.42, 0.11, 0.20, getLambertMat('#1e293b'), 0, roofTopY, spec.roofZ - 0.1, { castShadow: false });
      addPart(g, 0.36, 0.05, 0.14, getLambertMat('#fbbf24'), 0, roofTopY + 0.09, spec.roofZ - 0.1, {
        castShadow: false
      });
    } else if (spec.isEv) {
      addPart(g, 0.56, 0.13, 0.22, getCarMat('#10b981', true), 0, roofTopY, spec.roofZ - 0.05, { castShadow: false });
    } else {
      addPart(g, 0.52, 0.17, 0.25, getLambertMat('#ffb800'), 0, roofTopY, spec.roofZ - 0.05, { castShadow: false });
      if (car?.modelKey === 'econ_crown_cab') {
        // Classic NYC/Chicago black-and-white checker side trim
        const blk = getLambertMat('#0f172a');
        const wht = getLambertMat('#f8fafc');
        for (let ci = 0; ci < 5; ci += 1) {
          const cz = -0.65 + ci * 0.32;
          const mat = ci % 2 === 0 ? blk : wht;
          addPart(g, 0.03, 0.11, 0.26, mat, -spec.width * 0.5 - 0.008, spec.sillY + 0.24, cz, { castShadow: false });
          addPart(g, 0.03, 0.11, 0.26, mat, spec.width * 0.5 + 0.008, spec.sillY + 0.24, cz, { castShadow: false });
        }
      }
    }
  }

  // 5. Фары, световые пучки на асфальт и задние габариты
  const headHex = spec.bodyStyle === 'fastback' ? 0xf59e0b : spec.isEv ? 0x6ee7b7 : isPremium ? 0xf0f9ff : 0xffe58f;
  const headMat = getBasicMat(headHex);
  const hw = isPremium ? 0.34 : 0.25;
  const hh = isPremium ? 0.11 : 0.14;
  const h1 = addPart(g, hw, hh, 0.06, headMat, -spec.width * 0.34, spec.sillY + 0.22, -spec.length * 0.5 - 0.02, {
    castShadow: false
  });
  const h2 = addPart(g, hw, hh, 0.06, headMat, spec.width * 0.34, spec.sillY + 0.22, -spec.length * 0.5 - 0.02, {
    castShadow: false
  });

  const shadowMesh = new THREE.Mesh(GLOW_PLANE_GEO, getVehicleShadowMat());
  shadowMesh.scale.set(spec.width * 1.48, 1, spec.length * 1.32);
  shadowMesh.position.set(0, 0.054, 0);
  shadowMesh.renderOrder = 1;
  g.add(shadowMesh);

  const beamMat = getAdditiveGlowMat(headHex, 0.44, 'beam');
  const beam = new THREE.Mesh(BEAM_PLANE_GEO, beamMat);
  beam.position.set(0, 0.062, -spec.length * 0.5 - 2.85);
  beam.renderOrder = 2;
  beam.visible = false;
  g.add(beam);

  const tailGlowMat = getAdditiveGlowMat(0xef4444, 0.30, 'radial');
  const tailGlow = new THREE.Mesh(GLOW_PLANE_GEO, tailGlowMat);
  tailGlow.scale.set(spec.width * 1.45, 1, 1.45);
  tailGlow.position.set(0, 0.062, spec.length * 0.5 + 0.45);
  tailGlow.renderOrder = 2;
  tailGlow.visible = false;
  g.add(tailGlow);

  const tailMat = getBasicMat(0xef4444);
  if (spec.isEv || spec.bodyStyle === 'fastback' || spec.bodyStyle === 'shooting_brake') {
    // Сплошная LED-монобровь сзади
    addPart(g, spec.width * 0.86, 0.08, 0.05, tailMat, 0, spec.sillY + 0.28, spec.length * 0.5 + 0.02, {
      castShadow: false
    });
  } else {
    addPart(g, 0.30, 0.13, 0.05, tailMat, -spec.width * 0.34, spec.sillY + 0.26, spec.length * 0.5 + 0.02, {
      castShadow: false
    });
    addPart(g, 0.30, 0.13, 0.05, tailMat, spec.width * 0.34, spec.sillY + 0.26, spec.length * 0.5 + 0.02, {
      castShadow: false
    });
  }

  const smoke = new THREE.Mesh(
    SMOKE_GEO,
    getLambertMat('#94a3b8', { transparent: true, opacity: 0.75 })
  );
  smoke.position.set(0, 1.3, -1.0);
  smoke.visible = false;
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
    visualKey: getCarVisualKey(car, paintHex, isTaxi)
  };
}

export function createDetailedHelicopterMesh(car, paintHex = '#06b6d4') {
  const g = new THREE.Group();
  const isVip = car?.modelKey === 'heli_airbus_h130';
  const mainMat = getCarMat(isVip ? '#0f172a' : paintHex, true);
  const trimMat = getLambertMat(isVip ? '#eab308' : '#38bdf8');
  const glassMat = getLambertMat('#22d3ee');
  const skidMat = getLambertMat('#94a3b8');

  // Фюзеляж и обтекаемая кабина (−Z = нос вперёд по направлению движения)
  const bodyMesh = addPart(g, 1.15, 0.95, 2.2, mainMat, 0, 0.32, 0);
  addPart(g, 1.02, 0.62, 0.85, glassMat, 0, 0.56, -1.05, { castShadow: false });
  addPart(g, 1.20, 0.14, 2.25, trimMat, 0, 0.72, 0, { castShadow: false });

  // Хвостовая балка и киль
  addPart(g, 0.30, 0.32, 2.15, mainMat, 0, 0.68, 1.85);
  addPart(g, 0.14, 0.78, 0.52, trimMat, 0, 0.82, 2.75, { castShadow: false });

  // Полозья шасси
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

  // Навигационный фонарь, фара-прожектор и световой луч
  const head = addPart(g, 0.24, 0.14, 0.12, getBasicMat(0xfef08a), 0, 0.38, -1.42, { castShadow: false });
  addPart(g, 0.14, 0.12, 0.14, getBasicMat(0xef4444), 0, 1.12, 2.8, { castShadow: false });
  const heliBeam = new THREE.Mesh(BEAM_PLANE_GEO, getAdditiveGlowMat(0xfef08a, 0.34, 'beam'));
  heliBeam.position.set(0, 0.062, -3.9);
  heliBeam.renderOrder = 2;
  heliBeam.visible = false;
  g.add(heliBeam);

  // Несущий 4-лопастной винт
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.46, 0);
  addPart(mainRotor, 0.22, 0.20, 0.22, getLambertMat('#334155'), 0, -0.18, 0, { castShadow: false });
  addPart(mainRotor, 4.35, 0.05, 0.18, getLambertMat('#e2e8f0'), 0, 0, 0, { castShadow: false });
  addPart(mainRotor, 0.18, 0.05, 4.35, getLambertMat('#e2e8f0'), 0, 0, 0, { castShadow: false });
  g.add(mainRotor);

  // Хвостовой рулевой винт
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.16, 1.22, 2.75);
  addPart(tailRotor, 0.05, 0.92, 0.12, getLambertMat('#cbd5e1'), 0, -0.46, 0, { castShadow: false });
  addPart(tailRotor, 0.05, 0.12, 0.92, getLambertMat('#cbd5e1'), 0, -0.06, 0, { castShadow: false });
  g.add(tailRotor);

  const smoke = new THREE.Mesh(
    SMOKE_GEO,
    getLambertMat('#94a3b8', { transparent: true, opacity: 0.75 })
  );
  smoke.position.set(0, 1.4, 0.4);
  smoke.visible = false;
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
    visualKey: `heli|${car?.modelKey || 'heli'}|${paintHex}|${car?.isBroken ? 1 : 0}`
  };
}

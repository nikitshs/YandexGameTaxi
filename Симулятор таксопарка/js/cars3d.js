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

function addPart(parent, w, h, d, mat, x, y, z, { castShadow = true, rx = 0 } = {}) {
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

  // 4. Шашечки такси (классический плафон на экономе, обтекаемый на комфорте/EV, стикер-плашка на VIP)
  if (isTaxi) {
    const roofTopY = glassTopY + spec.cabinH + 0.03;
    if (car?.class === 'business') {
      addPart(g, 0.42, 0.11, 0.20, getLambertMat('#1e293b'), 0, roofTopY, spec.roofZ - 0.1, { castShadow: false });
      addPart(g, 0.36, 0.05, 0.14, getLambertMat('#fbbf24'), 0, roofTopY + 0.09, spec.roofZ - 0.1, {
        castShadow: false
      });
    } else if (spec.isEv) {
      addPart(g, 0.56, 0.13, 0.22, getCarMat('#10b981', true), 0, roofTopY, spec.roofZ - 0.05, { castShadow: false });
    } else {
      addPart(g, 0.50, 0.16, 0.24, getLambertMat('#ffb800'), 0, roofTopY, spec.roofZ - 0.05, { castShadow: false });
    }
  }

  // 5. Фары и задние фонари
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

  return {
    group: g,
    bodyMesh,
    wheels,
    headlights: [h1, h2],
    smoke,
    visualKey: getCarVisualKey(car, paintHex, isTaxi)
  };
}

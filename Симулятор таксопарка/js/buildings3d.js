// js/buildings3d.js
// Архитектура 16 полноценных 3D-зданий таксопарка с индивидуальным визуальным развитием по уровням,
// 5 земельных участков, 12 слотов застройки и 3D-примитивы

import * as THREE from './vendor/three.module.min.js';
import { CONFIG } from './config.js';
import { clamp, getCurrentCityConfig, getCityPriceScale } from './state.js';
import { L } from './i18n.js';
import { getSectorBounds } from './buildings.js';

export const BASE_CORE_POSITIONS = Object.freeze({
  parking_canopy: { x: 0.0, z: -0.3 },
  fuel_station: { x: -19.5, z: -6.0 },
  car_wash: { x: 19.5, z: 1.0 },
  workshop: { x: 18.5, z: -10.5 }
});

export function getCoreDelta(zoneId, cityCfg = getCurrentCityConfig()) {
  const base = BASE_CORE_POSITIONS[zoneId];
  const target = cityCfg?.layout?.core?.[zoneId];
  if (!base || !target) return { dx: 0, dz: 0 };
  return { dx: target.x - base.x, dz: target.z - base.z };
}

export function getVisualTierPalette(cityTier = 1, level = 1, archStyle = null) {
  const style = archStyle || getCurrentCityConfig()?.archStyle || 'rural_shed';
  const quality = clamp((cityTier - 1) * 0.22 + (level - 1) * 0.28, 0, 1);

  switch (style) {
    case 'rural_shed':
      return {
        style,
        quality,
        isWorn: level <= 2,
        isHiTech: false,
        wall: level >= 3 ? '#57534e' : '#665e54',
        wallDark: '#443e37',
        trim: '#4d463e',
        roof: '#5c4033',
        gableHex: '#7c4a2d',
        accent: level >= 3 ? '#eab308' : '#b88628',
        rust: '#8b4a26',
        glass: '#36586e'
      };
    case 'village_brick':
      return {
        style,
        quality,
        isWorn: false,
        isHiTech: false,
        wall: level >= 3 ? '#8c4630' : '#7c3f2c',
        wallDark: '#592b1d',
        trim: '#d6cbb9',
        roof: '#1f472a',
        gableHex: '#275935',
        accent: '#f59e0b',
        rust: '#6b4423',
        glass: '#60a5fa'
      };
    case 'soviet_panel':
      return {
        style,
        quality,
        isWorn: false,
        isHiTech: false,
        wall: level >= 3 ? '#94a3b8' : '#78828f',
        wallDark: '#475569',
        trim: '#334155',
        roof: '#1e293b',
        gableHex: '#2563eb',
        accent: '#2563eb',
        rust: '#64748b',
        glass: '#38bdf8'
      };
    case 'business_steel':
      return {
        style,
        quality,
        isWorn: false,
        isHiTech: level >= 2,
        wall: '#1b2332',
        wallDark: '#111722',
        trim: '#b45309',
        roof: '#0f172a',
        gableHex: '#f59e0b',
        accent: '#f59e0b',
        rust: '#94a3b8',
        glass: '#38bdf8'
      };
    default: // metro_hitech
      return {
        style: 'metro_hitech',
        quality: Math.max(0.8, quality),
        isWorn: false,
        isHiTech: true,
        wall: '#e2e8f0',
        wallDark: '#0f172a',
        trim: '#0f172a',
        roof: '#0b1120',
        gableHex: '#06b6d4',
        accent: '#06b6d4',
        rust: '#cbd5e1',
        glass: '#22d3ee'
      };
  }
}

let activeBuildPalette = null;

function markShared(resource) {
  resource.userData.shared = true;
  return resource;
}

export const SHARED_GEOS = Object.freeze({
  UNIT_BOX: markShared(new THREE.BoxGeometry(1, 1, 1)),
  UNIT_PLANE: markShared(new THREE.PlaneGeometry(1, 1)),
  UNIT_CONE_ARROW: markShared(new THREE.ConeGeometry(0.55, 0.9, 3)),
  UNIT_CONE_TRAFFIC: markShared(new THREE.ConeGeometry(0.16, 0.5, 8)),
  UNIT_CYL_12: markShared(new THREE.CylinderGeometry(1, 1, 1, 12)),
  UNIT_TORUS_TIRE: markShared(new THREE.TorusGeometry(0.32, 0.14, 8, 12)),
  UNIT_ICO: markShared(new THREE.IcosahedronGeometry(1, 0)),
  UNIT_DODEC: markShared(new THREE.DodecahedronGeometry(0.45, 0))
});

export const PICK_MAT = markShared(
  new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
);

const matCache = new Map();
const basicMatCache = new Map();
const signMatCache = new Map();
const MAX_SIGN_CACHE = 48;

export function getLambertMat(hex, opts = {}) {
  const key = `${hex}_${opts.transparent ? opts.opacity : 1}`;
  if (!matCache.has(key)) {
    const mat = new THREE.MeshLambertMaterial({
      color: hex,
      transparent: Boolean(opts.transparent),
      opacity: opts.opacity ?? 1
    });
    mat.userData.shared = true;
    matCache.set(key, mat);
  }
  return matCache.get(key);
}

export function getBasicMat(hex) {
  const key = String(hex);
  if (!basicMatCache.has(key)) {
    const mat = new THREE.MeshBasicMaterial({ color: hex });
    mat.userData.shared = true;
    basicMatCache.set(key, mat);
  }
  return basicMatCache.get(key);
}

export function addBox(parent, w, h, d, hex, x, y, z, { castShadow = true, receiveShadow = true, ry = 0 } = {}) {
  const sw = Math.max(0.001, Math.abs(w));
  const sh = Math.max(0.001, Math.abs(h));
  const sd = Math.max(0.001, Math.abs(d));
  const mesh = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, getLambertMat(hex));
  mesh.scale.set(sw, sh, sd);
  mesh.position.set(x, y + h * 0.5, z);
  mesh.rotation.y = ry;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

export function addGroundPlane(parent, w, d, hex, x, y, z, ry = 0) {
  const sw = Math.max(0.001, Math.abs(w));
  const sd = Math.max(0.001, Math.abs(d));
  const mesh = new THREE.Mesh(SHARED_GEOS.UNIT_PLANE, getLambertMat(hex));
  mesh.scale.set(sw, sd, 1);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = ry;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function addRoadArrow(parent, x, z, yaw = 0, hex = '#ffb800') {
  const grp = new THREE.Group();
  grp.position.set(x, 0.035, z);
  grp.rotation.y = yaw;
  addGroundPlane(grp, 0.34, 1.5, hex, 0, 0, 0.25);
  const tip = new THREE.Mesh(SHARED_GEOS.UNIT_CONE_ARROW, getLambertMat(hex));
  tip.rotation.x = -Math.PI / 2;
  tip.scale.set(1, 1, 0.05);
  tip.position.set(0, 0.01, -0.55);
  grp.add(tip);
  parent.add(grp);
}

function getCachedSignMaterial(text, bgHex = '#14161b', fgHex = '#ffb800', worldW = 4.0, worldH = 0.6, renderer = null) {
  const pxH = 96;
  const pxW = Math.max(192, Math.min(640, Math.round(pxH * (worldW / Math.max(0.25, worldH)))));
  const key = `${text}|${bgHex}|${fgHex}|${pxW}x${pxH}`;

  if (signMatCache.has(key)) {
    const cached = signMatCache.get(key);
    signMatCache.delete(key);
    signMatCache.set(key, cached);
    return cached;
  }

  const cvs = document.createElement('canvas');
  cvs.width = pxW;
  cvs.height = pxH;
  const c = cvs.getContext('2d');

  c.fillStyle = bgHex;
  c.fillRect(0, 0, pxW, pxH);

  const sq = Math.max(10, Math.round(pxH * 0.1));
  const stripeH = Math.round(pxH * 0.09);
  for (let x = 0; x < pxW; x += sq) {
    c.fillStyle = Math.floor(x / sq) % 2 === 0 ? '#ffb800' : '#14161b';
    c.fillRect(x, 0, sq, stripeH);
  }
  c.fillStyle = fgHex;
  c.fillRect(0, pxH - 4, pxW, 4);

  let fontPx = Math.round(pxH * 0.45);
  const maxTextW = pxW - 22;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  while (fontPx > 14) {
    c.font = `900 ${fontPx}px "Segoe UI", Roboto, system-ui, sans-serif`;
    if (c.measureText(text).width <= maxTextW) break;
    fontPx -= 2;
  }

  c.lineWidth = Math.max(2, Math.round(fontPx * 0.1));
  c.strokeStyle = 'rgba(0, 0, 0, 0.72)';
  c.strokeText(text, pxW * 0.5, pxH * 0.55);
  c.fillStyle = fgHex;
  c.fillText(text, pxW * 0.5, pxH * 0.55);

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  tex.needsUpdate = true;

  const mat = new THREE.MeshBasicMaterial({ map: tex });
  mat.userData.shared = true;
  signMatCache.set(key, mat);

  if (signMatCache.size > MAX_SIGN_CACHE) {
    const oldestKey = signMatCache.keys().next().value;
    const oldMat = signMatCache.get(oldestKey);
    signMatCache.delete(oldestKey);
    if (oldMat) {
      oldMat.map?.dispose();
      oldMat.dispose();
    }
  }
  return mat;
}

export function addSignBoard(parent, text, w, h, bgHex, fgHex, x, y, z, ry = 0, ctx = {}) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  grp.rotation.y = ry;

  addBox(grp, w + 0.18, h + 0.16, 0.24, '#0f1117', 0, -(h + 0.16) * 0.5, 0, { castShadow: false });
  addBox(grp, w + 0.2, 0.08, 0.26, fgHex, 0, h * 0.5 + 0.02, 0, { castShadow: false });
  addBox(grp, w + 0.2, 0.06, 0.26, '#262b36', 0, -h * 0.5 - 0.08, 0, { castShadow: false });

  const mat = getCachedSignMaterial(text, bgHex, fgHex, w, h, ctx.renderer);
  const face = new THREE.Mesh(SHARED_GEOS.UNIT_PLANE, mat);
  face.scale.set(Math.max(0.001, Math.abs(w)), Math.max(0.001, Math.abs(h)), 1);
  face.position.set(0, 0, 0.125);
  grp.add(face);

  parent.add(grp);
  return grp;
}

export function addStaffWorkerFigure(parent, x, z, accentHex, yaw = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  addBox(g, 0.36, 0.55, 0.24, '#181a20', 0, 0, 0);
  addBox(g, 0.44, 0.56, 0.28, '#262a33', 0, 0.55, 0);
  addBox(g, 0.46, 0.14, 0.30, accentHex, 0, 0.82, 0);
  addBox(g, 0.32, 0.32, 0.32, '#fed7aa', 0, 1.14, 0);
  addBox(g, 0.36, 0.12, 0.38, '#ffb800', 0, 1.44, 0.03);
  parent.add(g);
  return g;
}

// Вспомогательный архитектурный блок с цоколем, пилястрами, остеклением и индивидуальным стилем каждого города
function addArchitecturalBlock(grp, w, h, d, bodyHex, accentHex, glassHex, x, y, z, { windowsFront = true, windowsSide = false } = {}) {
  const pal = activeBuildPalette;
  const effWall = pal ? pal.wall : bodyHex;
  const effTrim = pal ? pal.trim : '#2d3340';
  const effRoof = pal ? pal.roof : '#111318';
  const effAccent = pal?.style === 'metro_hitech' || pal?.style === 'soviet_panel' ? pal.accent : (pal?.isWorn ? pal.accent : accentHex);
  const effGlass = pal ? pal.glass : glassHex;

  addBox(grp, w + 0.3, 0.24, d + 0.3, effTrim, x, y, z); // цоколь
  const body = addBox(grp, w, h, d, effWall, x, y + 0.24, z);
  addBox(grp, w + 0.22, 0.22, d + 0.22, effRoof, x, y + 0.24 + h, z); // парапет
  addBox(grp, w + 0.26, 0.09, d + 0.26, effAccent, x, y + 0.46 + h, z, { castShadow: false });

  // Узнаваемый силуэт крыши/фасада по стилю города
  if (pal?.style === 'rural_shed') {
    const shed = addBox(grp, w + 0.42, 0.16, d + 0.42, pal.gableHex, x, y + 0.54 + h, z);
    shed.rotation.x = 0.06;
    if (pal.isWorn && w >= 2.0) {
      addBox(grp, w * 0.34, 0.26, 0.05, pal.rust, x - w * 0.22, y + 0.36, z + d * 0.5 + 0.02, { castShadow: false });
    }
  } else if (pal?.style === 'village_brick' && w >= 2.2) {
    // Двускатный конёк зелёной черепичной крыши
    addBox(grp, w * 0.88, 0.34, d * 0.62, pal.gableHex, x, y + 0.55 + h, z);
    addBox(grp, w * 0.62, 0.26, d * 0.34, pal.roof, x, y + 0.88 + h, z);
  } else if (pal?.style === 'soviet_panel' && w >= 2.4) {
    // Ребристый модернистский фриз автокомбината
    addBox(grp, w + 0.30, 0.28, d + 0.30, '#cbd5e1', x, y + 0.52 + h, z);
    addBox(grp, w * 0.92, 0.10, d + 0.34, pal.accent, x, y + 0.80 + h, z, { castShadow: false });
  } else if (pal?.style === 'business_steel' && w >= 2.4) {
    // Бронзовые вертикальные ламели делового центра
    for (const fx of [-w * 0.32, 0, w * 0.32]) {
      addBox(grp, 0.10, h + 0.35, 0.18, pal.gableHex, x + fx, y + 0.22, z + d * 0.5 + 0.06, { castShadow: false });
    }
  } else if (pal?.style === 'metro_hitech' && w >= 2.4) {
    // Двойной световой хай-тек ореол и тёмный тех-карниз
    addBox(grp, w + 0.32, 0.16, d + 0.32, '#0f172a', x, y + 0.55 + h, z, { castShadow: false });
    addBox(grp, w + 0.36, 0.07, d + 0.36, '#22d3ee', x, y + 0.72 + h, z, { castShadow: false });
  }

  // Вертикальные пилястры по углам
  const px = w * 0.5 - 0.12;
  const pz = d * 0.5 - 0.12;
  for (const [cx, cz] of [[-px, -pz], [px, -pz], [-px, pz], [px, pz]]) {
    addBox(grp, 0.26, h + 0.12, 0.26, effTrim, x + cx, y + 0.2, z + cz);
  }

  if (windowsFront && w >= 2.6 && h >= 1.8) {
    addBox(grp, w - 0.9, h * 0.56, 0.12, effGlass, x, y + 0.24 + h * 0.22, z + d * 0.5 - 0.01, { castShadow: false });
    const mullions = Math.max(1, Math.floor((w - 1.2) / 1.4));
    for (let m = 1; m <= mullions; m += 1) {
      const mx = x - (w - 1.0) * 0.5 + (m / (mullions + 1)) * (w - 1.0);
      addBox(grp, 0.08, h * 0.58, 0.16, '#14171f', mx, y + 0.24 + h * 0.21, z + d * 0.5, { castShadow: false });
    }
  }
  if (windowsSide && d >= 2.6 && h >= 1.8) {
    addBox(grp, 0.12, h * 0.52, d - 1.0, effGlass, x - w * 0.5 + 0.01, y + 0.24 + h * 0.24, z, { castShadow: false });
    addBox(grp, 0.12, h * 0.52, d - 1.0, effGlass, x + w * 0.5 - 0.01, y + 0.24 + h * 0.24, z, { castShadow: false });
  }
  return body;
}

// Карман гостевой парковки перед придорожными магазинами (2 размеченных места + дорожка ко входу)
export function addShopParkingPocket(grp, localZ = 4.4, bays = 2) {
  const pocketW = bays * 3.1 + 1.0;
  addBox(grp, pocketW, 0.075, 4.4, '#1b1f26', 0, 0.01, localZ, { castShadow: false });
  addGroundPlane(grp, 1.5, 1.8, '#475569', 0, 0.092, localZ - 2.3); // тротуар ко входу в магазин
  for (let i = 0; i < bays; i += 1) {
    const bx = (i - (bays - 1) * 0.5) * 3.0;
    addGroundPlane(grp, 0.11, 3.3, '#f8fafc', bx - 1.35, 0.094, localZ);
    addGroundPlane(grp, 0.11, 3.3, '#f8fafc', bx + 1.35, 0.094, localZ);
    addBox(grp, 1.9, 0.12, 0.18, '#ffb800', bx, 0.08, localZ - 1.45, { castShadow: false }); // колесоотбойник
  }
}

function registerPickBox(grp, pickTargets, meta, w, h, d, cx = 0, cz = 0) {
  const hitMesh = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, PICK_MAT);
  hitMesh.scale.set(Math.max(0.001, Math.abs(w)), Math.max(0.001, Math.abs(h)), Math.max(0.001, Math.abs(d)));
  hitMesh.position.set(cx, h * 0.5, cz);
  hitMesh.castShadow = false;
  hitMesh.receiveShadow = false;
  hitMesh.matrixAutoUpdate = false;
  hitMesh.updateMatrix();
  grp.add(hitMesh);
  pickTargets.push({ mesh: hitMesh, ...meta });
  return hitMesh;
}

// --- Отрисовка некупленных секторов земли и пустых слотов ---
export function buildLandSectorVisual(parent, sectorCfg, owned, pickTargets, ctx) {
  const cityCfg = getCurrentCityConfig();
  const { cx, cz, w, d } = getSectorBounds(sectorCfg, cityCfg);
  const priceScale = getCityPriceScale();
  const scaledCost = Math.round((sectorCfg.cost * priceScale) / 500) * 500;
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);

  if (owned) {
    const padHex = cityCfg.tier <= 2 ? '#3b3f47' : '#2a303a';
    const innerHex = cityCfg.tier <= 2 ? '#2c3037' : '#21262e';
    addBox(g, w, 0.07, d, padHex, 0, 0, 0, { castShadow: false });
    addBox(g, w - 0.6, 0.08, d - 0.6, innerHex, 0, 0, 0, { castShadow: false });
  } else {
    addBox(g, w, 0.06, d, '#3b4248', 0, 0, 0, { castShadow: false });
    addGroundPlane(g, w - 0.8, d - 0.8, cityCfg.tier <= 2 ? '#546148' : '#3d4652', 0, 0.07, 0);

    const hw = w * 0.5 - 0.2;
    const hd = d * 0.5 - 0.2;
    const segs = [
      [0, -hd, w - 0.4, 0.18],
      [0, hd, w - 0.4, 0.18],
      [-hw, 0, 0.18, d - 0.4],
      [hw, 0, 0.18, d - 0.4]
    ];
    for (const [bx, bz, bw, bd] of segs) {
      addBox(g, bw, 0.55, bd, '#64748b', bx, 0.05, bz);
      addBox(g, bw, 0.14, bd + 0.02, '#ffb800', bx, 0.62, bz);
    }

    addBox(g, 0.16, 2.2, 0.16, '#1e222b', -1.4, 0.06, 0);
    addBox(g, 0.16, 2.2, 0.16, '#1e222b', 1.4, 0.06, 0);
    addSignBoard(
      g,
      `${L('УЧАСТОК', 'LAND')} · ${Math.round(scaledCost / 1000)}K ₽`,
      3.8,
      0.72,
      '#14161b',
      '#ffb800',
      0,
      2.15,
      0.1,
      0,
      ctx
    );

    registerPickBox(
      g,
      pickTargets,
      {
        kind: 'sector',
        sectorId: sectorCfg.id,
        title: L(sectorCfg.ru, sectorCfg.en),
        sub: L(`Выкуп земли: ${scaledCost.toLocaleString('ru-RU')} ₽`, `Buy land: ${scaledCost} ₽`),
        bounds: { cx, cz, w, d }
      },
      w,
      2.6,
      d
    );
  }
  parent.add(g);
}

export function buildEmptySlotPad(parent, slotCfg, pickTargets, ctx) {
  const isAcrossFuel = slotCfg.slotType === 'across_road';
  const isInflatable = slotCfg.slotType === 'inflatable';
  const padW = isAcrossFuel ? 16.0 : isInflatable ? 2.6 : 6.4;
  const padD = isAcrossFuel ? 10.2 : isInflatable ? 2.6 : 5.4;
  const g = new THREE.Group();
  g.position.set(slotCfg.x, 0, slotCfg.z);
  g.rotation.y = slotCfg.yaw || 0;

  addBox(g, padW, 0.1, padD, '#363d47', 0, 0, 0, { castShadow: false });
  addGroundPlane(g, padW - 0.5, padD - 0.5, '#262b33', 0, 0.11, 0);
  if (isInflatable) {
    const ring = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#10b981'));
    ring.scale.set(0.65, 0.16, 0.65);
    ring.position.set(0, 0.18, 0);
    g.add(ring);
    addSignBoard(g, L('+ ЗАЗЫВАЛА', '+ AIR DANCER'), 2.5, 0.48, '#0f172a', '#ffb800', 0, 1.05, 0, 0, ctx);
  } else {
    addGroundPlane(g, isAcrossFuel ? 5.2 : 2.8, 0.28, '#10b981', 0, 0.12, 0);
    addGroundPlane(g, 0.28, isAcrossFuel ? 4.2 : 2.8, '#10b981', 0, 0.12, 0);

    const cX = padW * 0.5 - 0.5;
    const cZ = padD * 0.5 - 0.5;
    for (const [cx, cz] of [[-cX, -cZ], [cX, -cZ], [-cX, cZ], [cX, cZ]]) {
      addBox(g, 0.34, 0.55, 0.34, '#ffb800', cx, 0.1, cz);
    }
    addSignBoard(
      g,
      isAcrossFuel
        ? L('+ ПОСТРОИТЬ БОЛЬШУЮ АЗС У ТРАССЫ', '+ BUILD GRAND HIGHWAY FUEL PLAZA')
        : slotCfg.slotType === 'roadside'
          ? L('+ ПРИДОРОЖНЫЙ СЛОТ', '+ ROADSIDE SLOT')
          : L('+ СЛОТ ЗАСТРОЙКИ', '+ BUILD SLOT'),
      isAcrossFuel ? 6.8 : 3.8,
      isAcrossFuel ? 0.78 : 0.58,
      '#052e16',
      '#34d399',
      0,
      isAcrossFuel ? 1.85 : 1.35,
      0,
      0,
      ctx
    );
  }

  registerPickBox(
    g,
    pickTargets,
    {
      kind: 'slot',
      slotId: slotCfg.id,
      title: L(slotCfg.ru, slotCfg.en),
      sub: isAcrossFuel
        ? L('Участок под большую АЗС на другой стороне дороги — нажмите для постройки', 'Across-highway fuel station plot — click to build')
        : isInflatable
          ? L('Обочина под надувную фигуру-зазывалу — нажмите для установки', 'Roadside promo spot — click to install inflatable dancer')
          : L('Свободная площадка — нажмите для выбора здания', 'Empty slot — click to build'),
      bounds: { cx: slotCfg.x, cz: slotCfg.z, w: padW + 0.4, d: padD + 0.4 }
    },
    padW,
    2.6,
    padD
  );

  parent.add(g);
}

function buildInflatableFigureMesh(parent, x, z, mainHex, accentHex, scale = 1.0, ctx) {
  const figRoot = new THREE.Group();
  figRoot.position.set(x, 0.48, z);
  figRoot.scale.setScalar(scale);

  // Воздуходувка под фигурой
  const blower = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#1e293b'));
  blower.scale.set(0.46, 0.42, 0.46);
  blower.position.set(0, -0.18, 0);
  figRoot.add(blower);

  const segHeights = [1.15, 1.1, 1.05];
  const segs = [];
  let curParent = figRoot;

  for (let i = 0; i < segHeights.length; i += 1) {
    const h = segHeights[i];
    const pivot = new THREE.Group();
    pivot.position.set(0, i === 0 ? 0.02 : segHeights[i - 1], 0);
    const bodyCol = i === 1 ? accentHex : mainHex;
    const cyl = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat(bodyCol));
    const r = 0.31 - i * 0.025;
    cyl.scale.set(r, h, r);
    cyl.position.set(0, h * 0.5, 0);
    cyl.castShadow = true;
    pivot.add(cyl);
    curParent.add(pivot);
    segs.push(pivot);
    curParent = pivot;
  }

  // Голова, глаза, улыбка и пучок волос на верхнем сегменте
  const head = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat(mainHex));
  head.scale.set(0.28, 0.62, 0.28);
  head.position.set(0, 1.32, 0);
  curParent.add(head);
  addBox(curParent, 0.08, 0.1, 0.06, '#0f172a', -0.1, 1.34, 0.26, { castShadow: false });
  addBox(curParent, 0.08, 0.1, 0.06, '#0f172a', 0.1, 1.34, 0.26, { castShadow: false });
  addBox(curParent, 0.22, 0.06, 0.06, '#0f172a', 0, 1.18, 0.26, { castShadow: false });
  for (const hx of [-0.12, 0, 0.12]) {
    addBox(curParent, 0.07, 0.34, 0.07, accentHex, hx, 1.62, 0, { castShadow: false });
  }

  // Машущие рукава-руки
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.26, 0.92, 0);
  const armCylL = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat(accentHex));
  armCylL.scale.set(0.11, 1.15, 0.11);
  armCylL.position.set(0, 0.52, 0);
  leftArm.add(armCylL);
  curParent.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.26, 0.92, 0);
  const armCylR = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat(accentHex));
  armCylR.scale.set(0.11, 1.15, 0.11);
  armCylR.position.set(0, 0.52, 0);
  rightArm.add(armCylR);
  curParent.add(rightArm);

  parent.add(figRoot);
  ctx.inflatableAnimators?.push({
    root: figRoot,
    segs,
    leftArm,
    rightArm,
    phase: Math.random() * Math.PI * 2
  });
}

// --- ИНДИВИДУАЛЬНАЯ 3D-АРХИТЕКТУРА ВСЕХ ЗДАНИЙ ---

export function buildOptionalBuilding3D(parent, zoneId, level, slotCfg, isWorkerAvail, pickTargets, ctx) {
  const cityCfg = getCurrentCityConfig();
  activeBuildPalette = getVisualTierPalette(cityCfg.tier || 1, level);
  const g = new THREE.Group();
  g.position.set(slotCfg.x, 0, slotCfg.z);
  g.rotation.y = slotCfg.yaw || 0;

  const cfg = CONFIG.ZONES[zoneId];
  const title = L(cfg.ru, cfg.en);
  const sub = `${L('Уровень', 'Level')} ${level}/${cfg.maxLevel}`;
  const isInflatable = zoneId.startsWith('inflatable_');
  let w = zoneId === 'roadside_fuel' ? 16.8 : isInflatable ? 2.6 : 6.6;
  let d = zoneId === 'roadside_fuel' ? 11.4 : isInflatable ? 2.6 : 5.4;

  // Бетонная отмостка основания для всех зданий
  if (zoneId !== 'roadside_fuel' && !isInflatable) {
    addBox(g, 6.8, 0.1, 5.6, activeBuildPalette.isWorn ? '#3b3a36' : '#262b34', 0, 0, 0, { castShadow: false });
  }

  switch (zoneId) {
    case 'dispatch_hub': {
      // Этажность растёт 1 -> 2 -> 3 этажа + серверная пристройка + вращающаяся РЛС на крыше
      const floorH = 2.1;
      for (let f = 0; f < level; f += 1) {
        const fw = 5.4 - f * 0.35;
        const fd = 4.2 - f * 0.25;
        addArchitecturalBlock(g, fw, floorH, fd, '#161b24', '#10b981', '#38bdf8', 0, 0.1 + f * 2.34, 0, { windowsFront: true, windowsSide: true });
      }
      if (level >= 2) {
        // Боковое серверное крыло с кондиционерами
        addBox(g, 1.4, 2.8, 3.0, '#1e2430', -3.0, 0.1, -0.2);
        addBox(g, 0.8, 0.6, 0.8, '#64748b', -3.0, 2.9, -0.4);
      }
      const topY = 0.2 + level * 2.34;
      addSignBoard(g, `IT-ДИСПЕТЧЕР ${'★'.repeat(level)}`, 4.8, 0.62, '#14161b', '#10b981', 0, topY + 0.55, 2.15, 0, ctx);
      const radar = new THREE.Group();
      radar.position.set(1.2, topY + 0.35, -0.5);
      addBox(radar, 0.22, 0.8, 0.22, '#cbd5e1', 0, 0, 0);
      addBox(radar, 1.35, 0.5, 0.18, '#ffb800', 0, 0.72, 0);
      g.add(radar);
      ctx.radarDishes?.push(radar);
      const dispFig = addStaffWorkerFigure(g, -2.4, 2.4, '#10b981', 0);
      dispFig.visible = Boolean(isWorkerAvail);
      if (ctx.staffFigures) ctx.staffFigures.dispatcher = dispFig;
      break;
    }

    case 'driver_cafe': {
      // Ур.1 панорамное бистро + терраса; Ур.2 зимний сад и веранда; Ур.3 второй этаж лаунж-клуб на крыше
      addArchitecturalBlock(g, 4.6, 2.5, 3.6, '#2a221b', '#ffb800', '#fde68a', -0.7, 0.1, -0.5, { windowsFront: true, windowsSide: true });
      // Деревянный подиум летней веранды с зонтиками
      addBox(g, 2.6, 0.16, 4.2, '#78350f', 2.0, 0.1, 0);
      addBox(g, 1.0, 0.55, 1.0, '#d97706', 2.0, 0.26, -0.9);
      addBox(g, 1.0, 0.55, 1.0, '#d97706', 2.0, 0.26, 0.9);
      if (level >= 2) {
        addBox(g, 2.7, 0.14, 4.3, '#ffb800', 2.0, 2.45, 0); // пергола веранды
        addBox(g, 0.16, 2.2, 0.16, '#1e222b', 3.1, 0.25, 1.9);
        addBox(g, 0.16, 2.2, 0.16, '#1e222b', 3.1, 0.25, -1.9);
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 4.0, 1.9, 3.0, '#1e222b', '#ffb800', '#fde68a', -0.7, 2.84, -0.5, { windowsFront: true });
        addBox(g, 2.4, 0.65, 2.6, '#38bdf8', 1.8, 2.6, 0); // стеклянный скай-лаунж
      }
      addSignBoard(g, L('КАФЕ И ЛАУНЖ', 'DRIVER CAFE'), 4.6, 0.6, '#14161b', '#ffb800', -0.5, level >= 3 ? 5.25 : 3.25, 1.45, 0, ctx);
      break;
    }

    case 'promo_plaza': {
      // Ур.1 стела с флагами -> Ур.2 арка медиафасада -> Ур.3 высокая трёхгранная башня с плафоном
      addBox(g, 5.4, 0.22, 3.4, '#1e222b', 0, 0.1, 0);
      if (level === 1) {
        addBox(g, 1.6, 4.6, 0.65, '#14161b', 0, 0.3, 0);
        addSignBoard(g, 'TAXI 24/7', 2.4, 0.72, '#14161b', '#ffb800', 0, 4.1, 0.4, 0, ctx);
        addSignBoard(g, 'ECO / VIP', 2.4, 0.62, '#052e16', '#10b981', 0, 3.1, 0.4, 0, ctx);
      } else if (level === 2) {
        addBox(g, 0.6, 4.4, 0.6, '#181b22', -2.1, 0.3, 0);
        addBox(g, 0.6, 4.4, 0.6, '#181b22', 2.1, 0.3, 0);
        addBox(g, 5.2, 1.3, 0.7, '#14161b', 0, 4.5, 0);
        addSignBoard(g, 'TAXI MEGA 24/7', 4.8, 0.9, '#14161b', '#ffb800', 0, 5.15, 0.42, 0, ctx);
      } else {
        addBox(g, 2.4, 6.8, 1.8, '#11141b', 0, 0.3, 0);
        addSignBoard(g, 'VIP TAXI 24/7', 2.8, 0.8, '#14161b', '#ffb800', 0, 6.1, 0.95, 0, ctx);
        addSignBoard(g, 'ECO EV HUB', 2.6, 0.7, '#052e16', '#10b981', 0, 4.9, 0.95, 0, ctx);
        addSignBoard(g, 'EXPRESS', 2.6, 0.7, '#082f49', '#38bdf8', 0, 3.7, 0.95, 0, ctx);
      }
      const bCount = level;
      for (let i = 0; i < bCount; i += 1) {
        const bx = -1.8 + i * 1.8;
        const beacon = new THREE.Group();
        beacon.position.set(bx, level === 3 ? 7.6 : 5.9, 0);
        addBox(beacon, 1.1, 0.45, 0.55, '#ffb800', 0, 0, 0);
        addBox(beacon, 0.35, 0.47, 0.57, '#14161b', 0, 0, 0);
        g.add(beacon);
        ctx.spinningBeacons?.push({ beacon, speed: 1.5 + i * 0.3 });
      }
      break;
    }

    case 'roadside_fuel': {
      // Крупный красивый комплекс АЗС + Маркет через дорогу (смотрит на шоссе при yaw = Math.PI -> фасад в +Z локально)
      addBox(g, 16.8, 0.12, 11.4, '#1b1f27', 0, 0.02, 0, { castShadow: false });
      addGroundPlane(g, 15.8, 4.6, '#141820', 0, 0.13, 2.4); // широкие полосы заправки под навесом

      // Панорамный магазин и кафе АЗС на заднем плане за колонками
      const shopW = level === 1 ? 8.2 : level === 2 ? 10.6 : 12.2;
      addArchitecturalBlock(g, shopW, 3.0, 3.8, '#161b24', '#10b981', '#38bdf8', -0.8, 0.12, -3.1, { windowsFront: true, windowsSide: true });
      addBox(g, 2.2, 0.22, 1.3, '#10b981', -0.8, 2.45, -0.95); // козырёк входа в маркет АЗС
      if (level >= 3) {
        addArchitecturalBlock(g, 7.6, 2.0, 3.0, '#111622', '#ffb800', '#67e8f9', -0.8, 3.35, -3.1, { windowsFront: true });
      }
      addSignBoard(g, L('АЗС МАРКЕТ • КАФЕ 24', 'FUEL MARKET • CAFE 24'), Math.min(7.6, shopW - 0.6), 0.64, '#052e16', '#34d399', -0.8, level >= 3 ? 5.85 : 3.7, -1.12, 0, ctx);

      // Подземно-наземные резервуары и техблок сбоку
      for (let t = 0; t < level + 1; t += 1) {
        const tank = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#cbd5e1'));
        tank.scale.set(0.62, 2.6, 0.62);
        tank.rotation.z = Math.PI / 2;
        tank.position.set(6.2, 0.78, -3.6 + t * 1.45);
        tank.castShadow = true;
        g.add(tank);
      }

      // Островки ТРК и EV-суперчарджеров
      const islandXs = level === 1 ? [-3.4, 2.4] : [-4.4, 0.0, 4.4];
      for (let i = 0; i < islandXs.length; i += 1) {
        const ix = islandXs[i];
        const isEvPump = level >= 3 && i === islandXs.length - 1;
        addBox(g, 2.6, 0.18, 1.05, '#334155', ix, 0.12, 2.4); // островок
        addBox(g, 0.22, 0.72, 0.22, '#ffb800', ix - 1.15, 0.28, 2.4); // отбойник
        addBox(g, 0.22, 0.72, 0.22, '#ffb800', ix + 1.15, 0.28, 2.4);
        addBox(g, 0.85, 1.85, 0.62, '#11161f', ix, 0.30, 2.4); // корпус колонки
        addBox(g, 0.90, 0.48, 0.66, isEvPump ? '#06b6d4' : '#10b981', ix, 1.62, 2.4); // световой топ ТРК
        addBox(g, 0.56, 0.36, 0.68, '#bae6fd', ix, 1.12, 2.4, { castShadow: false }); // табло литров
      }

      // Высокий архитектурный навес с LED-фризом и плафонами освещения
      const canW = level === 1 ? 12.2 : level === 2 ? 14.4 : 15.8;
      const canD = level >= 2 ? 5.8 : 5.0;
      const colXs = level === 1 ? [-4.6, 3.6] : [-5.8, 0.0, 5.8];
      for (const cx of colXs) {
        addBox(g, 0.42, 4.35, 0.42, '#e2e8f0', cx, 0.14, 2.4);
        addBox(g, 0.54, 0.75, 0.54, '#10b981', cx, 0.14, 2.4);
      }
      addBox(g, canW, 0.52, canD, '#0f172a', -0.2, 4.45, 2.4);
      addBox(g, canW + 0.28, 0.20, canD + 0.28, '#10b981', -0.2, 4.98, 2.4, { castShadow: false });
      addBox(g, canW + 0.34, 0.10, canD + 0.34, '#ffb800', -0.2, 5.20, 2.4, { castShadow: false });
      for (const lx of [-4.2, 0.0, 4.2]) {
        addBox(g, 1.8, 0.07, 0.9, '#fef9c3', lx, 4.40, 2.4, { castShadow: false }); // яркие плафоны под навесом
      }
      addSignBoard(
        g,
        level >= 3 ? 'GRAND FUEL • SUPERCHARGER 24/7' : L('АЗС • ТОПЛИВО И EV 24/7', 'HIGHWAY FUEL & EV 24/7'),
        Math.min(11.5, canW - 1.4),
        0.78,
        '#0b1320',
        '#10b981',
        -0.2,
        4.92,
        2.4 + canD * 0.5 + 0.08,
        0,
        ctx
      );

      // Высокая светящаяся ценовая стела у кромки трассы
      addBox(g, 1.55, 6.4, 0.58, '#0f172a', -7.0, 0.14, 4.4);
      addBox(g, 1.65, 0.18, 0.66, '#10b981', -7.0, 6.54, 4.4, { castShadow: false });
      addSignBoard(g, 'АИ-95  54.9', 1.42, 0.52, '#052e16', '#4ade80', -7.0, 5.6, 4.72, 0, ctx);
      addSignBoard(g, 'АИ-98  62.4', 1.42, 0.52, '#1e293b', '#ffb800', -7.0, 4.85, 4.72, 0, ctx);
      addSignBoard(g, 'EV ⚡  14.0', 1.42, 0.52, '#083344', '#38bdf8', -7.0, 4.1, 4.72, 0, ctx);
      break;
    }

    case 'roadside_market': {
      // Drive-Thru маркет с гостевой парковкой, входом и окном выдачи
      addShopParkingPocket(g, 4.4, 2);
      addArchitecturalBlock(g, 5.0, 2.7, 3.2, '#1f1c28', '#fb7185', '#fde68a', 0, 0.12, -0.4, { windowsFront: true, windowsSide: true });
      addBox(g, 1.1, 1.95, 0.16, '#0f172a', 0, 0.15, 1.22); // стеклянная входная дверь для покупателей
      addBox(g, 2.1, 0.22, 1.25, '#fb7185', 0, 2.15, 1.4); // козырёк входа
      if (level >= 2) {
        addBox(g, 1.5, 2.4, 2.6, '#262b36', -2.8, 0.12, -0.4);
        addBox(g, 0.95, 0.55, 0.95, '#d97706', 2.7, 0.12, 0.5);
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 4.2, 1.8, 2.4, '#181b22', '#ffb800', '#38bdf8', 0, 3.02, -0.4, { windowsFront: true });
      }
      addSignBoard(g, 'МАРКЕТ 24/7', 4.6, 0.62, '#14161b', '#fb7185', 0, level >= 3 ? 5.3 : 3.35, 1.25, 0, ctx);
      break;
    }

    case 'car_showroom': {
      // Автошоурум со стеклянным фасадом, демонстрационным такси и гостевой парковкой
      addShopParkingPocket(g, 4.4, 2);
      addArchitecturalBlock(g, 5.8, 3.0, 4.0, '#161a24', '#38bdf8', '#93c5fd', 0, 0.12, -0.3, { windowsFront: true, windowsSide: true });
      addBox(g, 2.2, 0.24, 1.6, '#334155', -1.6, 0.12, 1.85);
      addBox(g, 1.05, 0.36, 1.85, '#ffb800', -1.6, 0.38, 1.85, { ry: 0.45 });
      addBox(g, 0.85, 0.3, 0.95, '#111318', -1.6, 0.74, 1.85, { ry: 0.45 });
      if (level >= 2) {
        addArchitecturalBlock(g, 2.0, 2.8, 3.2, '#1e2430', '#ffb800', '#38bdf8', -3.0, 0.12, -0.3, { windowsFront: true });
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 5.0, 2.0, 3.2, '#14171f', '#ffb800', '#93c5fd', 0, 3.36, -0.3, { windowsFront: true });
      }
      addSignBoard(g, L('АВТОШОУРУМ', 'AUTO SHOWROOM'), 5.0, 0.64, '#14161b', '#38bdf8', 0, level >= 3 ? 5.8 : 3.65, 1.75, 0, ctx);
      break;
    }

    case 'logistics_depot': {
      // Ангар склада с пандусом + солнечные батареи
      const wScale = level >= 2 ? 5.4 : 4.2;
      addArchitecturalBlock(g, wScale, 2.8, 3.8, '#1e222b', '#ffb800', '#38bdf8', -0.6, 0.12, -0.4, { windowsFront: false, windowsSide: true });
      addBox(g, 2.4, 2.1, 0.14, '#334155', -0.6, 0.15, 1.52); // ворота пандуса
      addBox(g, 2.8, 0.25, 1.2, '#475569', -0.6, 0.12, 2.1);
      const panels = level * 2 + 1;
      for (let s = 0; s < panels; s += 1) {
        const px = level >= 3 ? -2.2 + (s % 4) * 1.4 : 2.3;
        const py = level >= 3 ? 3.45 : 0.75 + Math.floor(s / 2) * 0.1;
        const pz = level >= 3 ? -1.1 + Math.floor(s / 4) * 1.6 : -1.5 + (s % 3) * 1.4;
        const pMesh = addBox(g, 1.25, 0.1, 1.5, '#0284c7', px, py, pz);
        pMesh.rotation.x = 0.35;
      }
      addSignBoard(g, L('СКЛАД И СЭС', 'DEPOT & SOLAR'), 4.4, 0.6, '#14161b', '#ffb800', -0.6, 3.4, 1.55, 0, ctx);
      break;
    }

    case 'tire_center': {
      // Отдельный Шиномонтаж с постами и стойками шин
      addArchitecturalBlock(g, 5.6, 2.9, 4.0, '#1b1f27', '#f97316', '#38bdf8', 0, 0.12, -0.3, { windowsFront: false, windowsSide: true });
      const doors = Math.min(3, level);
      for (let i = 0; i < doors; i += 1) {
        const dx = (i - (doors - 1) * 0.5) * 1.75;
        addBox(g, 1.35, 2.2, 0.14, '#0f1218', dx, 0.15, 1.72);
        addBox(g, 1.4, 0.18, 0.25, '#f97316', dx, 2.38, 1.75);
      }
      // Стеллаж с шинами снаружи
      for (let t = 0; t < level + 1; t += 1) {
        const wheel = new THREE.Mesh(SHARED_GEOS.UNIT_TORUS_TIRE, getLambertMat('#0b0d11'));
        wheel.position.set(2.9, 0.42 + t * 0.28, 1.2);
        wheel.rotation.x = Math.PI / 2;
        g.add(wheel);
      }
      addSignBoard(g, L('ШИНОМОНТАЖ', 'TIRE CENTER'), 4.8, 0.62, '#14161b', '#f97316', 0, 3.45, 1.75, 0, ctx);
      const tireFig = addStaffWorkerFigure(g, -2.5, 2.2, '#f97316', 0);
      tireFig.visible = Boolean(isWorkerAvail);
      if (ctx.staffFigures) ctx.staffFigures.tire_master = tireFig;
      break;
    }

    case 'training_academy': {
      // Автошкола: учебный корпус + полигон с конусами (Ур.2: 2 этажа; Ур.3: диспетчерская вышка полигона)
      addArchitecturalBlock(g, 4.6, 2.6, 3.2, '#1a2332', '#38bdf8', '#bae6fd', 0, 0.12, -0.8, { windowsFront: true, windowsSide: true });
      if (level >= 2) {
        addArchitecturalBlock(g, 4.0, 2.0, 2.8, '#1e293b', '#ffb800', '#bae6fd', 0, 2.94, -0.8, { windowsFront: true });
      }
      if (level >= 3) {
        addBox(g, 1.4, 5.4, 1.4, '#14171f', 2.4, 0.12, -1.2); // вышка инструктора
        addBox(g, 1.7, 1.0, 1.7, '#38bdf8', 2.4, 5.5, -1.2);
      }
      // Учебные конусы на площадке перед зданием
      for (const cxOff of [-1.8, -0.6, 0.6, 1.8]) {
        const cone = new THREE.Mesh(SHARED_GEOS.UNIT_CONE_TRAFFIC, getLambertMat('#f97316'));
        cone.position.set(cxOff, 0.35, 1.75);
        g.add(cone);
      }
      addSignBoard(g, L('АВТОШКОЛА', 'ACADEMY'), 4.4, 0.6, '#14161b', '#38bdf8', 0, level >= 2 ? 5.35 : 3.2, 0.85, 0, ctx);
      break;
    }

    case 'park_hq': {
      // Офис УК и Юротдел: строгие колонны и этажи
      addArchitecturalBlock(g, 5.0, 2.7, 3.6, '#1d212b', '#eab308', '#cbd5e1', 0, 0.12, -0.2, { windowsFront: true, windowsSide: true });
      // Колоннада входа
      for (const cxOff of [-1.6, -0.6, 0.6, 1.6]) {
        addBox(g, 0.24, 2.6, 0.24, '#e2e8f0', cxOff, 0.12, 1.8);
      }
      addBox(g, 3.8, 0.26, 0.8, '#14161b', 0, 2.72, 1.8);
      if (level >= 2) {
        addArchitecturalBlock(g, 4.6, 2.2, 3.2, '#181c24', '#eab308', '#cbd5e1', 0, 3.04, -0.2, { windowsFront: true });
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 3.8, 2.0, 2.8, '#14171f', '#ffb800', '#38bdf8', 0, 5.44, -0.2, { windowsFront: true });
        addBox(g, 0.1, 1.8, 0.1, '#cbd5e1', -1.8, 7.6, 0);
        addBox(g, 0.7, 0.42, 0.08, '#ffb800', -1.45, 8.95, 0);
      }
      addSignBoard(g, L('ОФИС УК • ПРАВО', 'HQ & LEGAL'), 4.6, 0.6, '#14161b', '#eab308', 0, level === 1 ? 3.2 : level === 2 ? 5.65 : 7.8, 1.65, 0, ctx);
      const lawFig = addStaffWorkerFigure(g, 2.3, 2.15, '#eab308', 0);
      lawFig.visible = Boolean(isWorkerAvail);
      if (ctx.staffFigures) ctx.staffFigures.lawyer = lawFig;
      break;
    }

    case 'med_station': {
      // Медпункт с белым фасадом и объёмным красным крестом
      addArchitecturalBlock(g, 4.8, 2.6, 3.4, '#e2e8f0', '#ef4444', '#38bdf8', 0, 0.12, -0.4, { windowsFront: true, windowsSide: true });
      // Объёмный красный крест на фасаде
      addBox(g, 0.9, 0.3, 0.16, '#ef4444', 0, 2.1, 1.36);
      addBox(g, 0.3, 0.9, 0.16, '#ef4444', 0, 1.8, 1.36);
      if (level >= 2) {
        addBox(g, 2.4, 2.5, 2.6, '#cbd5e1', -2.8, 0.12, -0.2); // крыло лаборатории
        addBox(g, 2.8, 0.22, 1.8, '#ef4444', 1.8, 2.3, 1.4); // навес скорой
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 4.2, 1.9, 2.8, '#f1f5f9', '#ef4444', '#38bdf8', 0, 2.94, -0.4, { windowsFront: true });
      }
      addSignBoard(g, L('МЕДПУНКТ', 'MED STATION'), 4.4, 0.58, '#ffffff', '#ef4444', 0, level >= 3 ? 5.25 : 3.2, 1.35, 0, ctx);
      break;
    }

    case 'towing_depot': {
      // Депо эвакуаторов с 3D-эвакуатором на стоянке
      addArchitecturalBlock(g, 5.2, 2.8, 3.8, '#1f242e', '#f59e0b', '#38bdf8', -0.4, 0.12, -0.5, { windowsFront: false, windowsSide: true });
      addBox(g, 2.0, 2.2, 0.14, '#0f1218', -1.4, 0.14, 1.42);
      if (level >= 2) {
        addBox(g, 2.0, 2.2, 0.14, '#0f1218', 0.9, 0.14, 1.42);
      }
      // Мини-эвакуатор на площадке
      addBox(g, 1.15, 0.95, 1.2, '#f59e0b', 2.2, 0.14, 0.4);
      addBox(g, 1.2, 0.35, 2.1, '#334155', 2.2, 0.14, 1.85);
      addBox(g, 0.45, 0.2, 0.25, '#38bdf8', 2.2, 1.12, 0.4);
      if (level >= 3) {
        addBox(g, 4.6, 0.35, 2.0, '#f59e0b', -0.4, 3.05, 1.4);
      }
      addSignBoard(g, L('ДЕПО ЭВАКУАЦИИ', 'TOWING DEPOT'), 4.8, 0.62, '#14161b', '#f59e0b', -0.2, 3.45, 1.48, 0, ctx);
      break;
    }

    case 'tractor_garage': {
      // Эксклюзив Сельской равнины: деревянно-шиферный мехдвор с цистерной и кран-балкой
      addArchitecturalBlock(g, 4.8, 2.7, 3.8, '#6b5b4b', '#eab308', '#38bdf8', -0.5, 0.12, -0.3, { windowsFront: false, windowsSide: true });
      addBox(g, 2.2, 2.1, 0.14, '#3f342b', -0.5, 0.14, 1.62);
      const drum = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#8b4a26'));
      drum.scale.set(0.55, 1.8, 0.55);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(2.35, 1.25, -0.6);
      g.add(drum);
      addBox(g, 0.18, 0.9, 1.1, '#44403c', 2.35, 0.12, -0.6);
      if (level >= 2) {
        addBox(g, 2.2, 0.18, 3.2, '#78350f', 2.2, 2.55, 0.4); // навес
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 3.6, 1.7, 2.8, '#57534e', '#eab308', '#38bdf8', -0.5, 3.05, -0.3, { windowsFront: true });
      }
      addSignBoard(g, L('АГРО-МЕХБАЗА', 'AGRO MECH BARN'), 4.4, 0.58, '#292524', '#facc15', -0.4, level >= 3 ? 5.25 : 3.35, 1.68, 0, ctx);
      break;
    }

    case 'farmers_bazaar': {
      // Эксклюзив Большой деревни: фермерская пекарня с трубой, навесом и парковкой для покупателей
      addShopParkingPocket(g, 4.4, 2);
      addArchitecturalBlock(g, 5.0, 2.7, 3.2, '#8c3f2b', '#f59e0b', '#fef08a', 0, 0.12, -0.4, { windowsFront: true, windowsSide: true });
      addBox(g, 4.6, 0.22, 1.35, '#dc2626', 0, 2.18, 1.45); // красно-жёлтый козырёк пекарни
      addBox(g, 4.65, 0.08, 1.38, '#fef08a', 0, 2.32, 1.45, { castShadow: false });
      addBox(g, 0.55, 1.6, 0.55, '#592b1d', 1.8, 2.9, -0.9); // печная труба
      // Деревянные лотки с продуктами у входа
      addBox(g, 1.1, 0.55, 0.65, '#92400e', -1.6, 0.12, 1.55);
      addBox(g, 1.1, 0.55, 0.65, '#b45309', 1.6, 0.12, 1.55);
      if (level >= 3) {
        addArchitecturalBlock(g, 4.0, 1.8, 2.5, '#7c3f2c', '#f59e0b', '#fef08a', 0, 3.08, -0.4, { windowsFront: true });
      }
      addSignBoard(g, L('ПЕКАРНЯ • ЯРМАРКА', 'FARM BAKERY'), 4.6, 0.6, '#451a03', '#fde68a', 0, level >= 3 ? 5.35 : 3.4, 1.3, 0, ctx);
      break;
    }

    case 'station_kiosk': {
      // Эксклюзив Провинциального города: вокзальный павильон с часовой башней и парковкой
      addShopParkingPocket(g, 4.4, 2);
      addArchitecturalBlock(g, 5.2, 2.7, 3.2, '#64748b', '#2563eb', '#bae6fd', -0.4, 0.12, -0.4, { windowsFront: true, windowsSide: true });
      // Часовая башня
      const towerH = level === 1 ? 4.8 : level === 2 ? 5.8 : 6.8;
      addBox(g, 1.45, towerH, 1.45, '#475569', 2.0, 0.12, -0.4);
      addBox(g, 1.68, 0.35, 1.68, '#1e293b', 2.0, towerH + 0.12, -0.4);
      addSignBoard(g, '12:00', 1.1, 0.55, '#f8fafc', '#0f172a', 2.0, towerH - 0.55, 0.36, 0, ctx);
      addSignBoard(g, L('ВОКЗАЛ • ТАКСИ', 'STATION TAXI'), 4.4, 0.6, '#0f172a', '#60a5fa', -0.4, 3.35, 1.28, 0, ctx);
      break;
    }

    case 'business_lounge': {
      // Эксклюзив Областного центра: стеклянный конгресс-атриум с бронзовым порталом
      addArchitecturalBlock(g, 5.4, 3.0, 3.8, '#172030', '#f59e0b', '#38bdf8', 0, 0.12, -0.3, { windowsFront: true, windowsSide: true });
      addBox(g, 3.6, 0.24, 1.8, '#b45309', 0, 2.45, 1.9); // консольный портал valet-подачи
      addBox(g, 0.24, 2.35, 0.24, '#f59e0b', -1.5, 0.12, 2.55);
      addBox(g, 0.24, 2.35, 0.24, '#f59e0b', 1.5, 0.12, 2.55);
      if (level >= 2) {
        addArchitecturalBlock(g, 4.6, 2.1, 3.1, '#111827', '#f59e0b', '#67e8f9', 0, 3.38, -0.3, { windowsFront: true });
      }
      addSignBoard(g, L('БИЗНЕС-КОНГРЕСС', 'VIP CONGRESS'), 4.8, 0.62, '#0f172a', '#fbbf24', 0, level >= 2 ? 5.95 : 3.6, 1.65, 0, ctx);
      break;
    }

    case 'heli_vip_pad': {
      // Эксклюзив Столичного мегаполиса: вертолётный скай-терминал с вертолётом на крыше
      const deckFloors = level >= 2 ? 2 : 1;
      for (let f = 0; f < deckFloors; f += 1) {
        addArchitecturalBlock(g, 5.4 - f * 0.3, 2.2, 4.2 - f * 0.2, '#e2e8f0', '#06b6d4', '#22d3ee', 0, 0.12 + f * 2.44, 0, { windowsFront: true, windowsSide: true });
      }
      const padY = 0.2 + deckFloors * 2.44;
      addBox(g, 5.8, 0.26, 4.8, '#1e293b', 0, padY, 0);
      addBox(g, 6.0, 0.09, 5.0, '#06b6d4', 0, padY + 0.26, 0, { castShadow: false });
      // Знак «H» на площадке
      addGroundPlane(g, 0.32, 2.0, '#ffb800', -0.7, padY + 0.36, 0);
      addGroundPlane(g, 0.32, 2.0, '#ffb800', 0.7, padY + 0.36, 0);
      addGroundPlane(g, 1.4, 0.32, '#ffb800', 0, padY + 0.36, 0);

      // Бизнес-вертолёт с вращающимся несущим винтом
      const heliY = padY + 0.42;
      addBox(g, 1.15, 0.95, 2.2, '#0f172a', 0, heliY + 0.22, -0.1); // кабина
      addBox(g, 1.05, 0.55, 0.9, '#38bdf8', 0, heliY + 0.48, 0.65, { castShadow: false }); // остекление носа
      addBox(g, 0.34, 0.36, 2.1, '#1e293b', 0, heliY + 0.52, -1.9); // хвостовая балка
      addBox(g, 0.9, 0.08, 2.0, '#94a3b8', 0, heliY, 0); // лыжи шасси
      const rotor = new THREE.Group();
      rotor.position.set(0, heliY + 1.28, 0);
      addBox(rotor, 4.4, 0.06, 0.22, '#cbd5e1', 0, 0, 0, { castShadow: false });
      addBox(rotor, 0.22, 0.06, 4.4, '#cbd5e1', 0, 0, 0, { castShadow: false });
      g.add(rotor);
      ctx.spinningBeacons?.push({ beacon: rotor, speed: 9.2 });

      addSignBoard(g, 'VIP HELIPAD • SKY TAXI', 5.0, 0.62, '#090d16', '#22d3ee', 0, padY - 0.35, 2.25, 0, ctx);
      break;
    }

    case 'inflatable_fuel':
    case 'inflatable_shop':
    case 'inflatable_cafe': {
      addBox(g, 2.5, 0.12, 2.5, '#1e2430', 0, 0, 0, { castShadow: false });
      const signText =
        zoneId === 'inflatable_fuel'
          ? L('АЗС 24/7 →', 'FUEL 24/7 →')
          : zoneId === 'inflatable_shop'
            ? L('МАРКЕТ • ЕДА', 'MARKET • FOOD')
            : L('КАФЕ • ТАКСИ', 'CAFE • TAXI');
      addBox(g, 2.2, 0.14, 0.55, cfg.themeColor, 0, 0.12, 0.9, { castShadow: false });
      addSignBoard(g, signText, 2.35, 0.52, '#0f172a', cfg.themeColor, 0, 1.05, 0.95, 0, ctx);
      if (level >= 2) {
        addBox(g, 0.35, 0.22, 0.35, '#0f172a', -0.95, 0.12, 0.9);
        addBox(g, 0.35, 0.22, 0.35, '#0f172a', 0.95, 0.12, 0.9);
        addBox(g, 0.24, 0.12, 0.24, '#fef9c3', -0.95, 0.34, 0.9, { castShadow: false });
        addBox(g, 0.24, 0.12, 0.24, '#fef9c3', 0.95, 0.34, 0.9, { castShadow: false });
      }
      const figScale = level === 1 ? 0.95 : level === 2 ? 1.12 : 1.18;
      if (level >= 3) {
        buildInflatableFigureMesh(g, -0.52, -0.25, cfg.themeColor, cfg.accentColor, figScale, ctx);
        buildInflatableFigureMesh(g, 0.58, -0.25, cfg.accentColor, cfg.themeColor, 0.92, ctx);
      } else {
        buildInflatableFigureMesh(g, 0, -0.2, cfg.themeColor, cfg.accentColor, figScale, ctx);
      }
      break;
    }

    default: {
      addArchitecturalBlock(g, 5.0, 2.8, 3.6, '#1e222b', '#ffb800', '#38bdf8', 0, 0.12, 0, { windowsFront: true });
      addSignBoard(g, title, 4.4, 0.6, '#14161b', '#ffb800', 0, 3.4, 1.85, 0, ctx);
    }
  }

  registerPickBox(
    g,
    pickTargets,
    {
      kind: 'building',
      zoneId,
      title,
      sub,
      bounds: { cx: slotCfg.x, cz: slotCfg.z, w, d }
    },
    w,
    5.5,
    d
  );

  parent.add(g);
  activeBuildPalette = null;
}

// --- 4 СТАРТОВЫХ ЗДАНИЯ БАЗЫ (учитывают городскую планировку и визуальный износ/класс города) ---
export function buildCoreBuildings3D(parent, state, activeCheckers, pickTargets, ctx) {
  const { isFuelerAvail, isWasherAvail, isMechAvail } = activeCheckers;
  const cityCfg = getCurrentCityConfig();
  const tier = cityCfg.tier || 1;

  // 1. ПАРКОВОЧНЫЙ ТЕРМИНАЛ
  const dCanopy = getCoreDelta('parking_canopy', cityCfg);
  const canopyLvl = Math.max(1, state.zones.parking_canopy?.level || 1);
  const palCanopy = getVisualTierPalette(tier, canopyLvl);
  const baysCount = CONFIG.ZONES.parking_canopy.baysByLevel[canopyLvl] || 3;
  const frontSpanW = canopyLvl === 1 ? 9.6 : canopyLvl <= 3 ? 17.8 : 23.0;
  const frontCenterX = canopyLvl === 1 ? -4.0 : 0.0;
  const frontPillarXs =
    canopyLvl === 1
      ? [-8.4, -5.5, -2.5, 0.5]
      : canopyLvl <= 3
        ? [-8.4, -2.8, 2.8, 8.4]
        : [-11.0, -5.5, 0.0, 5.5, 11.0];

  const canopyGrp = new THREE.Group();
  canopyGrp.position.set(dCanopy.dx, 0, dCanopy.dz);
  const colHex = palCanopy.style === 'village_brick' ? '#7c3f2c' : palCanopy.style === 'metro_hitech' ? '#e2e8f0' : palCanopy.trim;
  for (const px of frontPillarXs) {
    addBox(canopyGrp, 0.36, 3.55, 0.36, colHex, px, 0.08, -2.4);
    addBox(canopyGrp, 0.46, 0.55, 0.46, palCanopy.isWorn ? palCanopy.rust : palCanopy.accent, px, 0.1, -2.4);
    addBox(canopyGrp, 0.24, 0.28, 4.4, colHex, px, 3.4, -0.35);
  }
  addBox(canopyGrp, frontSpanW, 0.44, 4.7, palCanopy.style === 'metro_hitech' ? '#f8fafc' : palCanopy.roof, frontCenterX, 3.58, -0.3);
  addBox(canopyGrp, frontSpanW + 0.18, 0.16, 4.8, palCanopy.isWorn ? palCanopy.rust : palCanopy.accent, frontCenterX, 4.02, -0.3);
  if (palCanopy.style === 'village_brick') {
    addBox(canopyGrp, frontSpanW * 0.92, 0.36, 2.8, palCanopy.gableHex, frontCenterX, 4.18, -0.3);
  } else if (palCanopy.style === 'soviet_panel') {
    addBox(canopyGrp, frontSpanW + 0.22, 0.28, 4.86, '#cbd5e1', frontCenterX, 4.16, -0.3);
  } else if (palCanopy.style === 'metro_hitech') {
    addBox(canopyGrp, frontSpanW + 0.26, 0.08, 4.92, '#22d3ee', frontCenterX, 4.24, -0.3, { castShadow: false });
  } else if (palCanopy.isWorn) {
    addBox(canopyGrp, 2.4, 0.06, 1.8, palCanopy.rust, frontCenterX - 1.6, 4.18, -0.4, { castShadow: false });
    addBox(canopyGrp, 1.6, 0.06, 1.2, '#474440', frontCenterX + 1.8, 4.18, 0.2, { castShadow: false });
  }
  addSignBoard(
    canopyGrp,
    `${L('ТЕРМИНАЛ ТАКСИ', 'TAXI TERMINAL')} · ${baysCount} ${L('МЕСТ', 'BAYS')}`,
    Math.min(12.5, Math.max(6.2, frontSpanW * 0.72)),
    0.68,
    '#14161b',
    palCanopy.isWorn ? '#e5b84b' : '#ffb800',
    frontCenterX,
    4.08,
    2.12,
    0,
    ctx
  );

  if (canopyLvl >= 3) {
    const backSpanW = 17.8;
    for (const px of [-8.4, -2.8, 2.8, 8.4]) {
      addBox(canopyGrp, 0.32, 3.55, 0.32, palCanopy.trim, px, 0.08, -7.8);
      addBox(canopyGrp, 0.22, 0.26, 4.2, palCanopy.trim, px, 3.4, -5.8);
    }
    addBox(canopyGrp, backSpanW, 0.4, 4.5, palCanopy.roof, 0, 3.58, -5.8);
    addBox(canopyGrp, backSpanW + 0.14, 0.14, 4.6, '#10b981', 0, 3.98, -5.8);
    addBox(canopyGrp, 3.2, 1.4, 4.4, palCanopy.glass, 0, 4.15, -3.0);
  }
  if (canopyLvl >= 4) {
    for (let sx = -9; sx <= 9; sx += 3.0) {
      addBox(canopyGrp, 2.4, 0.12, 3.6, '#0284c7', sx, 4.24, -0.3);
    }
  }
  registerPickBox(
    canopyGrp,
    pickTargets,
    {
      kind: 'building',
      zoneId: 'parking_canopy',
      title: L(CONFIG.ZONES.parking_canopy.ru, CONFIG.ZONES.parking_canopy.en),
      sub: `${L('Ур.', 'Lvl')} ${canopyLvl}/4 · ${state.cars.length}/${baysCount} ${L('мест', 'bays')}`,
      bounds: {
        cx: frontCenterX + dCanopy.dx,
        cz: (canopyLvl >= 3 ? -3.0 : -0.3) + dCanopy.dz,
        w: frontSpanW,
        d: canopyLvl >= 3 ? 10.5 : 5.2
      }
    },
    frontSpanW,
    4.6,
    canopyLvl >= 3 ? 10.2 : 5.0,
    frontCenterX,
    canopyLvl >= 3 ? -3.0 : -0.3
  );
  parent.add(canopyGrp);

  // 2. СВОЯ АЗС И EV-ХАБ
  const dFuel = getCoreDelta('fuel_station', cityCfg);
  const fuelLvl = Math.max(1, state.zones.fuel_station?.level || 1);
  activeBuildPalette = getVisualTierPalette(tier, fuelLvl);
  const fuelGrp = new THREE.Group();
  fuelGrp.position.set(dFuel.dx, 0, dFuel.dz);
  addBox(fuelGrp, 10.2, 0.08, 12.2, activeBuildPalette.isWorn ? '#363430' : '#1c2028', -19.5, 0.06, -6.0, { castShadow: false });
  addArchitecturalBlock(
    fuelGrp,
    fuelLvl >= 2 ? 3.4 : 2.2,
    fuelLvl >= 2 ? 2.8 : 2.3,
    fuelLvl >= 2 ? 3.2 : 2.2,
    '#181b22',
    '#10b981',
    '#38bdf8',
    -22.4,
    0.1,
    -2.6,
    { windowsFront: true, windowsSide: true }
  );

  const pumpSpots = [[-19.8, -3.6]];
  if (fuelLvl >= 2) pumpSpots.push([-16.4, -3.6]);
  for (const [px, pz] of pumpSpots) {
    addBox(fuelGrp, 1.0, 0.18, 2.5, activeBuildPalette.trim, px, 0.1, pz);
    addBox(fuelGrp, 0.58, 1.65, 0.78, activeBuildPalette.wallDark, px, 0.28, pz);
    addBox(fuelGrp, 0.62, 0.44, 0.82, activeBuildPalette.isWorn ? activeBuildPalette.rust : '#ffb800', px, 1.48, pz);
  }

  const tankCount = fuelLvl === 1 ? 1 : fuelLvl === 2 ? 3 : 4;
  for (let t = 0; t < tankCount; t += 1) {
    const cyl = new THREE.Mesh(
      SHARED_GEOS.UNIT_CYL_12,
      getLambertMat(activeBuildPalette.isWorn ? '#7c4a2d' : '#2d3340')
    );
    cyl.scale.set(0.68, 2.8, 0.68);
    cyl.rotation.z = Math.PI / 2;
    cyl.position.set(-20.4 + (t % 2) * 3.3, 0.84, -9.8 - Math.floor(t / 2) * 1.65);
    cyl.castShadow = true;
    fuelGrp.add(cyl);
  }

  if (fuelLvl >= 2) {
    for (const [cx, cz] of [[-22.0, -3.6], [-14.8, -3.6], [-22.0, -6.4], [-14.8, -6.4]]) {
      addBox(fuelGrp, 0.28, 3.7, 0.28, activeBuildPalette.trim, cx, 0.1, cz);
    }
    addBox(fuelGrp, 9.4, 0.44, 6.2, activeBuildPalette.roof, -18.4, 3.75, -4.9);
    addBox(fuelGrp, 9.5, 0.14, 6.3, '#10b981', -18.4, 4.19, -4.9);
    addSignBoard(fuelGrp, L('АЗС И ЗАРЯД EV', 'TAXI FUEL & EV'), 7.2, 0.68, '#14161b', '#10b981', -18.4, 4.24, -1.75, 0, ctx);
  } else {
    addBox(fuelGrp, 0.2, 2.9, 0.2, activeBuildPalette.trim, -20.8, 0.1, -1.6);
    addSignBoard(fuelGrp, L('АЗС И EV', 'FUEL & EV'), 3.6, 0.6, '#14161b', '#10b981', -19.2, 3.0, -1.55, 0, ctx);
  }
  if (fuelLvl >= 3) {
    addGroundPlane(fuelGrp, 2.4, 3.2, '#065f46', -19.8, 0.13, -7.8);
    addBox(fuelGrp, 0.6, 1.85, 0.5, '#10b981', -21.4, 0.12, -7.8);
    addBox(fuelGrp, 0.9, 5.2, 0.55, '#14161b', -14.8, 0.1, -1.2);
  }
  if (state.zones.fuel_station?.isBroken) {
    addBox(fuelGrp, 0.7, 0.8, 0.7, '#ef4444', -18.0, 0.12, -0.6);
  }
  const fuelFig = addStaffWorkerFigure(fuelGrp, -21.2, -1.4, '#10b981', 0.4);
  fuelFig.visible = Boolean(isFuelerAvail);
  if (ctx.staffFigures) ctx.staffFigures.fueler = fuelFig;

  registerPickBox(
    fuelGrp,
    pickTargets,
    {
      kind: 'building',
      zoneId: 'fuel_station',
      title: L(CONFIG.ZONES.fuel_station.ru, CONFIG.ZONES.fuel_station.en),
      sub: `${L('Ур.', 'Lvl')} ${fuelLvl}/3`,
      bounds: { cx: -19.5 + dFuel.dx, cz: -6.0 + dFuel.dz, w: 10.4, d: 12.4 }
    },
    10.2,
    4.6,
    12.2,
    -19.5,
    -6.0
  );
  parent.add(fuelGrp);

  // 3. ДЕТЕЙЛИНГ-АВТОМОЙКА
  const dWash = getCoreDelta('car_wash', cityCfg);
  const washLvl = Math.max(1, state.zones.car_wash?.level || 1);
  activeBuildPalette = getVisualTierPalette(tier, washLvl);
  const washGrp = new THREE.Group();
  washGrp.position.set(dWash.dx, 0, dWash.dz);
  addBox(washGrp, 9.2, 0.08, 8.0, activeBuildPalette.isWorn ? '#363430' : '#1c232d', 19.5, 0.06, 1.0, { castShadow: false });

  if (washLvl === 1) {
    addBox(washGrp, 0.28, 3.1, 0.28, activeBuildPalette.trim, 16.4, 0.1, 1.0);
    addBox(washGrp, 0.28, 3.1, 0.28, activeBuildPalette.trim, 19.8, 0.1, 1.0);
    addBox(washGrp, 3.8, 0.34, 0.42, activeBuildPalette.glass, 18.1, 3.15, 1.0);
    addArchitecturalBlock(washGrp, 2.2, 2.4, 3.2, '#1e2430', '#38bdf8', '#93c5fd', 21.8, 0.1, 1.0, { windowsFront: true });
    addSignBoard(washGrp, L('АВТОМОЙКА', 'CAR WASH'), 3.8, 0.62, '#14161b', '#38bdf8', 18.1, 3.75, 1.18, 0, ctx);
  } else {
    const tunW = washLvl >= 3 ? 7.6 : 4.4;
    const tunX = washLvl >= 3 ? 19.8 : 18.1;
    addBox(washGrp, 0.34, 3.4, 6.2, activeBuildPalette.wall, tunX - tunW * 0.5, 0.1, 1.0);
    addBox(washGrp, 0.34, 3.4, 6.2, activeBuildPalette.wall, tunX + tunW * 0.5, 0.1, 1.0);
    addBox(washGrp, 0.16, 2.1, 4.4, activeBuildPalette.glass, tunX - tunW * 0.5 - 0.1, 0.7, 1.0);
    addBox(washGrp, 0.16, 2.1, 4.4, activeBuildPalette.glass, tunX + tunW * 0.5 + 0.1, 0.7, 1.0);
    addBox(washGrp, tunW + 0.6, 0.52, 6.4, activeBuildPalette.roof, tunX, 3.45, 1.0);
    addBox(washGrp, tunW + 0.68, 0.16, 6.48, '#38bdf8', tunX, 3.97, 1.0);
    const brush = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#0ea5e9'));
    brush.scale.set(0.42, 2.4, 0.42);
    brush.position.set(tunX - 0.9, 1.4, 1.0);
    washGrp.add(brush);
    addSignBoard(washGrp, washLvl >= 3 ? L('АКВА-ЦЕНТР ×2', 'TWIN AQUA WASH') : L('АКВА-ТУННЕЛЬ', 'AQUA TUNNEL'), Math.max(4.8, tunW), 0.66, '#14161b', '#38bdf8', tunX, 3.98, 4.24, 0, ctx);
  }
  if (state.zones.car_wash?.isBroken) {
    addBox(washGrp, 0.7, 0.8, 0.7, '#ef4444', 18.1, 0.12, 4.2);
  }
  const washFig = addStaffWorkerFigure(washGrp, 15.6, 3.2, '#38bdf8', -0.5);
  washFig.visible = Boolean(isWasherAvail);
  if (ctx.staffFigures) ctx.staffFigures.washer = washFig;

  registerPickBox(
    washGrp,
    pickTargets,
    {
      kind: 'building',
      zoneId: 'car_wash',
      title: L(CONFIG.ZONES.car_wash.ru, CONFIG.ZONES.car_wash.en),
      sub: `${L('Ур.', 'Lvl')} ${washLvl}/3`,
      bounds: { cx: 19.5 + dWash.dx, cz: 1.0 + dWash.dz, w: 9.4, d: 8.2 }
    },
    9.2,
    4.5,
    8.0,
    19.5,
    1.0
  );
  parent.add(washGrp);

  // 4. ТЕХЦЕНТР СТО
  const dWs = getCoreDelta('workshop', cityCfg);
  const wsLvl = Math.max(1, state.zones.workshop?.level || 1);
  activeBuildPalette = getVisualTierPalette(tier, wsLvl);
  const wsGrp = new THREE.Group();
  wsGrp.position.set(dWs.dx, 0, dWs.dz);
  addBox(wsGrp, 10.2, 0.08, 8.2, activeBuildPalette.isWorn ? '#363430' : '#1d2129', 18.5, 0.06, -10.5, { castShadow: false });

  if (wsLvl === 1) {
    addBox(wsGrp, 0.28, 2.9, 0.28, activeBuildPalette.isWorn ? activeBuildPalette.rust : '#ffb800', 15.6, 0.1, -10.5);
    addBox(wsGrp, 0.28, 2.9, 0.28, activeBuildPalette.isWorn ? activeBuildPalette.rust : '#ffb800', 18.8, 0.1, -10.5);
    addBox(wsGrp, 3.6, 0.28, 0.34, activeBuildPalette.roof, 17.2, 2.95, -10.5);
    addArchitecturalBlock(wsGrp, 3.0, 2.5, 3.6, '#262b36', '#ffb800', '#38bdf8', 21.4, 0.1, -11.0, { windowsFront: true });
    addSignBoard(wsGrp, L('ПОСТ СТО', 'WORKSHOP BAY'), 4.2, 0.62, '#14161b', '#ffb800', 17.2, 3.45, -10.3, 0, ctx);
  } else {
    addArchitecturalBlock(wsGrp, 9.2, 3.4, 6.0, '#181b22', '#ffb800', '#38bdf8', 18.5, 0.1, -11.2, { windowsFront: false, windowsSide: true });
    addBox(wsGrp, 2.8, 2.5, 0.16, '#0b0d11', 16.5, 0.12, -8.18);
    addBox(wsGrp, 2.8, 2.5, 0.16, '#0b0d11', 20.4, 0.12, -8.18);
    if (wsLvl >= 3) {
      addArchitecturalBlock(wsGrp, 4.4, 2.1, 4.2, '#1f2430', '#ffb800', '#38bdf8', 18.5, 3.74, -11.6, { windowsFront: true });
    }
    addSignBoard(wsGrp, L('ТЕХЦЕНТР СТО', 'FLEET TECH CENTER'), 7.4, 0.68, '#14161b', '#ffb800', 18.5, wsLvl >= 3 ? 6.25 : 4.0, -8.0, 0, ctx);
  }
  if (state.zones.workshop?.isBroken) {
    addBox(wsGrp, 0.7, 0.8, 0.7, '#ef4444', 16.5, 0.12, -6.8);
  }
  const mechFig = addStaffWorkerFigure(wsGrp, 14.5, -7.2, '#ffb800', 0.2);
  mechFig.visible = Boolean(isMechAvail);
  if (ctx.staffFigures) ctx.staffFigures.mechanic = mechFig;

  registerPickBox(
    wsGrp,
    pickTargets,
    {
      kind: 'building',
      zoneId: 'workshop',
      title: L(CONFIG.ZONES.workshop.ru, CONFIG.ZONES.workshop.en),
      sub: `${L('Ур.', 'Lvl')} ${wsLvl}/3`,
      bounds: { cx: 18.5 + dWs.dx, cz: -10.5 + dWs.dz, w: 10.4, d: 8.4 }
    },
    10.2,
    5.5,
    8.2,
    18.5,
    -10.5
  );
  parent.add(wsGrp);
  activeBuildPalette = null;
}

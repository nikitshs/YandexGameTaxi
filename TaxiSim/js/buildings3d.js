// js/buildings3d.js
// Архитектура 16 полноценных 3D-зданий таксопарка с индивидуальным визуальным развитием по уровням,
// 5 земельных участков, 12 слотов застройки и 3D-примитивы

import * as THREE from './vendor/three.module.min.js';
import { CONFIG } from './config.js';
import { clamp, getCurrentCityConfig, getCityPriceScale } from './state.js';
import { L, getCurrencySymbol } from './i18n.js';
import { getSectorBounds } from './buildings.js';
import {
  getAsphaltTexture,
  getParkingYardTexture,
  getSidewalkTexture,
  getFacadeTextures,
  getRoofTexture,
  getAwningTexture,
  getBuildingShadowMat,
  applyWorldSurfaceShader
} from './textures3d.js';
import { cloneBuildingGlb, cloneEnvGlb, cloneTubeManGlb } from './models3d.js';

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
  const style = archStyle || getCurrentCityConfig()?.archStyle || 'suburban_us';
  const quality = clamp((cityTier - 1) * 0.22 + (level - 1) * 0.28, 0, 1);

  switch (style) {
    case 'suburban_us':
      return {
        style,
        quality,
        isWorn: level <= 1,
        isHiTech: false,
        wall: level >= 3 ? '#c2593f' : '#d6c7b2',
        wallDark: '#7c4a32',
        trim: '#f8fafc',
        roof: '#334155',
        gableHex: '#991b1b',
        accent: '#f59e0b',
        rust: '#92400e',
        glass: '#38bdf8'
      };
    case 'miami_deco':
      return {
        style,
        quality,
        isWorn: false,
        isHiTech: level >= 3,
        wall: level >= 3 ? '#fff1f2' : '#fef3c7',
        wallDark: '#fb7185',
        trim: '#ffffff',
        roof: '#0f766e',
        gableHex: '#14b8a6',
        accent: '#06b6d4',
        rust: '#f43f5e',
        glass: '#22d3ee'
      };
    case 'nyc_metro':
      return {
        style,
        quality,
        isWorn: false,
        isHiTech: level >= 2,
        wall: level >= 3 ? '#64748b' : '#78350f',
        wallDark: '#334155',
        trim: '#e2e8f0',
        roof: '#0f172a',
        gableHex: '#b45309',
        accent: '#ffb800',
        rust: '#94a3b8',
        glass: '#60a5fa'
      };
    case 'london_brick':
      return {
        style,
        quality,
        isWorn: false,
        isHiTech: level >= 3,
        wall: level >= 3 ? '#9f3a2b' : '#883426',
        wallDark: '#4c1d18',
        trim: '#f5f0e6',
        roof: '#1e293b',
        gableHex: '#065f46',
        accent: '#fbbf24',
        rust: '#78350f',
        glass: '#7dd3fc'
      };
    case 'tokyo_neon':
      return {
        style,
        quality: Math.max(0.7, quality),
        isWorn: false,
        isHiTech: true,
        wall: '#1e293b',
        wallDark: '#0f172a',
        trim: '#38bdf8',
        roof: '#090d16',
        gableHex: '#ec4899',
        accent: '#22d3ee',
        rust: '#94a3b8',
        glass: '#38bdf8'
      };
    case 'dubai_lux':
    default:
      return {
        style: 'dubai_lux',
        quality: Math.max(0.85, quality),
        isWorn: false,
        isHiTech: true,
        wall: '#f8fafc',
        wallDark: '#1e293b',
        trim: '#f59e0b',
        roof: '#0b1120',
        gableHex: '#fbbf24',
        accent: '#fbbf24',
        rust: '#cbd5e1',
        glass: '#38bdf8'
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
const facadeMatCache = new Map();
const roofMatCache = new Map();
const awningMatCache = new Map();
const signMatCache = new Map();
const spinningWashBrushes = [];
const MAX_SIGN_CACHE = 96;
let currentNightEmissive = 0;

export function getSpinningWashBrushes() {
  return spinningWashBrushes;
}

export function setBuildingNightEmissive(intensity = 0) {
  const next = Math.max(0, Math.min(1.5, Number(intensity) || 0));
  if (Math.abs(next - currentNightEmissive) < 0.02) return;
  currentNightEmissive = next;
  for (const m of facadeMatCache.values()) {
    m.emissiveIntensity = next;
  }
}

export function getFacadeMat(hex, style = 'stucco') {
  const key = `${style}|${hex}`;
  if (!facadeMatCache.has(key)) {
    const { map, emissiveMap } = getFacadeTextures(style);
    const mat = new THREE.MeshLambertMaterial({
      color: hex,
      map: map || null,
      emissive: 0xffd27a,
      emissiveMap: emissiveMap || null,
      emissiveIntensity: currentNightEmissive
    });
    mat.userData.shared = true;
    facadeMatCache.set(key, mat);
  }
  return facadeMatCache.get(key);
}

export function getRoofMat(hex, style = 'metal') {
  const key = `${style}|${hex}`;
  if (!roofMatCache.has(key)) {
    const mat = new THREE.MeshLambertMaterial({
      color: hex,
      map: getRoofTexture(style) || null
    });
    applyWorldSurfaceShader(mat, { snowStrength: 0.94 });
    mat.userData.shared = true;
    roofMatCache.set(key, mat);
  }
  return roofMatCache.get(key);
}

export function getAwningMat(hex = '#ef4444') {
  if (!awningMatCache.has(hex)) {
    const mat = new THREE.MeshLambertMaterial({
      map: getAwningTexture(hex) || null
    });
    applyWorldSurfaceShader(mat, { snowStrength: 0.85 });
    mat.userData.shared = true;
    awningMatCache.set(hex, mat);
  }
  return awningMatCache.get(hex);
}

export function addBuildingShadow(parent, w, d, x, z, y = 0.088) {
  const mesh = new THREE.Mesh(SHARED_GEOS.UNIT_PLANE, getBuildingShadowMat());
  mesh.scale.set(w * 1.24, d * 1.24, 1);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.renderOrder = 1;
  parent.add(mesh);
  return mesh;
}

export function getLambertMat(hex, opts = {}) {
  const key = `${hex}_${opts.transparent ? opts.opacity : 1}_${opts.snow ? 's' : 'n'}`;
  if (!matCache.has(key)) {
    const mat = new THREE.MeshLambertMaterial({
      color: hex,
      transparent: Boolean(opts.transparent),
      opacity: opts.opacity ?? 1
    });
    if (opts.snow) applyWorldSurfaceShader(mat, { snowStrength: 0.92 });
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

export function addBox(parent, w, h, d, hex, x, y, z, { castShadow = true, receiveShadow = true, ry = 0, snow = false } = {}) {
  const sw = Math.max(0.001, Math.abs(w));
  const sh = Math.max(0.001, Math.abs(h));
  const sd = Math.max(0.001, Math.abs(d));
  const mat = (!castShadow && sh <= 0.10 && sw >= 3.0 && sd >= 3.0) ? getGroundTexMat(hex) : getLambertMat(hex, { snow });
  const mesh = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, mat);
  mesh.scale.set(sw, sh, sd);
  mesh.position.set(x, y + h * 0.5, z);
  mesh.rotation.y = ry;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

const ASPHALT_HEXES = new Set([
  '#171b22', '#1b1f26', '#1f242c', '#262b34', '#2b313c', '#334155', '#1c232d', '#1d2129',
  '#323a46', '#343b46', '#3a414c', '#2e3540', '#333a45', '#363d48', '#3c424d', '#343b47',
  '#353c48', '#2b3444', '#263142', '#4c5563'
]);
const YARD_HEXES = new Set(['#1e2430', '#222834', '#454a54', '#3f444f', '#2c3645', '#3f4550']);
const SIDEWALK_HEXES = new Set(['#4b5563', '#64748b', '#94a3b8', '#cbd5e1', '#d6d3cd', '#c8c4bc']);
const groundTexMatCache = new Map();

function getGroundTexMat(hex) {
  const low = String(hex || '').toLowerCase();
  const key = `gt_${low}`;
  if (groundTexMatCache.has(key)) return groundTexMatCache.get(key);
  let tex = null;
  let tint = 0xffffff;
  let worldTileScale = 0.14;
  let snowStrength = 0.45;
  if (ASPHALT_HEXES.has(low)) {
    tex = getAsphaltTexture();
    tint = low === '#263142' || low === '#2b3444' ? 0xd2dceb : 0xffffff;
    worldTileScale = 0.16;
    snowStrength = 0.44;
  } else if (YARD_HEXES.has(low)) {
    tex = getParkingYardTexture();
    tint = low === '#2c3645' ? 0xcfd9e8 : 0xffffff;
    worldTileScale = 0.08;
    snowStrength = 0.68;
  } else if (SIDEWALK_HEXES.has(low)) {
    tex = getSidewalkTexture();
    tint = 0xe8e4dc;
    worldTileScale = 0.18;
    snowStrength = 0.78;
  }
  if (!tex) return getLambertMat(hex);
  const mat = new THREE.MeshLambertMaterial({ color: tint, map: tex });
  applyWorldSurfaceShader(mat, { worldTileScale, snowStrength });
  mat.userData.shared = true;
  groundTexMatCache.set(key, mat);
  return mat;
}

export function addGroundPlane(parent, w, d, hex, x, y, z, ry = 0) {
  const sw = Math.max(0.001, Math.abs(w));
  const sd = Math.max(0.001, Math.abs(d));
  const mesh = new THREE.Mesh(SHARED_GEOS.UNIT_PLANE, getGroundTexMat(hex));
  mesh.scale.set(sw, sd, 1);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = ry;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

let cachedFlatArrowGeo = null;
const flatArrowMatCache = new Map();
function getFlatArrowGeo() {
  if (cachedFlatArrowGeo) return cachedFlatArrowGeo;
  const s = new THREE.Shape();
  s.moveTo(-0.18, -0.92);
  s.lineTo(0.18, -0.92);
  s.lineTo(0.18, 0.12);
  s.lineTo(0.56, 0.12);
  s.lineTo(0, 0.98);
  s.lineTo(-0.56, 0.12);
  s.lineTo(-0.18, 0.12);
  s.closePath();
  cachedFlatArrowGeo = new THREE.ShapeGeometry(s);
  cachedFlatArrowGeo.rotateX(-Math.PI / 2);
  cachedFlatArrowGeo.userData.shared = true;
  return cachedFlatArrowGeo;
}

export function addRoadArrow(parent, x, z, yaw = 0, hex = '#f5b82e', roadY = 0.088) {
  const key = String(hex);
  let mat = flatArrowMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color: hex,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    mat.userData.shared = true;
    flatArrowMatCache.set(key, mat);
  }
  const m = new THREE.Mesh(getFlatArrowGeo(), mat);
  m.position.set(x, roadY + 0.02, z);
  m.rotation.y = yaw;
  m.castShadow = false;
  m.receiveShadow = false;
  m.renderOrder = 3;
  parent.add(m);
  return m;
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

  addBox(grp, w + 0.18, h + 0.16, 0.22, '#0f1117', 0, -(h + 0.16) * 0.5, 0, { castShadow: false });
  addBox(grp, w + 0.2, 0.08, 0.24, fgHex, 0, h * 0.5 + 0.02, 0, { castShadow: false });
  addBox(grp, w + 0.2, 0.06, 0.24, '#262b36', 0, -h * 0.5 - 0.08, 0, { castShadow: false });

  // Physical mounting brackets anchoring the sign tightly back to the wall/canopy (zero floating gap)
  if (typeof ctx.attachDepth === 'number' && ctx.attachDepth > 0.05) {
    const bx = Math.min(w * 0.36, 1.8);
    addBox(grp, 0.12, 0.12, ctx.attachDepth, '#334155', -bx, -0.06, -0.10 - ctx.attachDepth * 0.5, { castShadow: false });
    addBox(grp, 0.12, 0.12, ctx.attachDepth, '#334155', bx, -0.06, -0.10 - ctx.attachDepth * 0.5, { castShadow: false });
  }

  const mat = getCachedSignMaterial(text, bgHex, fgHex, w, h, ctx.renderer);
  const face = new THREE.Mesh(SHARED_GEOS.UNIT_PLANE, mat);
  face.scale.set(Math.max(0.001, Math.abs(w)), Math.max(0.001, Math.abs(h)), 1);
  face.position.set(0, 0, 0.115);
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

// Вспомогательный архитектурный блок с цоколем, пилястрами, остеклением и сохранением индивидуальной палитры здания
function addArchitecturalBlock(
  grp,
  w,
  h,
  d,
  bodyHex,
  accentHex,
  glassHex,
  x,
  y,
  z,
  { windowsFront = true, windowsSide = false, useCityWall = false, customRoof = false, noLamellas = false } = {}
) {
  const pal = activeBuildPalette;
  const effWall = useCityWall && pal ? pal.wall : bodyHex;
  const effTrim = useCityWall && pal ? pal.trim : (pal?.isWorn ? '#5c5346' : '#2d3646');
  const effRoof = useCityWall && pal ? pal.roof : '#1e2430';
  const effAccent = useCityWall && pal ? pal.accent : accentHex;
  const effGlass = useCityWall && pal ? pal.glass : glassHex;

  const facadeStyle = (pal?.style === 'tokyo_neon' || pal?.style === 'dubai_lux')
    ? 'glass'
    : (pal?.style === 'london_brick' || pal?.style === 'nyc_metro')
      ? 'brick'
      : (pal?.style === 'suburban_us' && !pal.isWorn)
        ? 'concrete'
        : 'stucco';
  const roofStyle = pal?.style === 'london_brick' ? 'tile' : pal?.style === 'suburban_us' ? 'wood' : 'metal';

  if (y <= 0.14 && w >= 1.6 && d >= 1.6) {
    addBuildingShadow(grp, w + 0.5, d + 0.5, x, z, Math.max(0.06, y + 0.01));
  }
  addBox(grp, w + 0.3, 0.24, d + 0.3, effTrim, x, y, z); // цоколь
  const body = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, getFacadeMat(effWall, facadeStyle));
  body.scale.set(Math.max(0.001, w), Math.max(0.001, h), Math.max(0.001, d));
  body.position.set(x, y + 0.24 + h * 0.5, z);
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);
  const parapet = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, getRoofMat(effRoof, roofStyle));
  parapet.scale.set(w + 0.22, 0.22, d + 0.22);
  parapet.position.set(x, y + 0.24 + h + 0.11, z);
  parapet.castShadow = true;
  parapet.receiveShadow = true;
  grp.add(parapet);
  addBox(grp, w + 0.26, 0.09, d + 0.26, effAccent, x, y + 0.46 + h, z, { castShadow: false });
  // Striped storefront awning on ground-level facades matching toy-diorama icon style
  if (windowsFront && y <= 0.14 && w >= 2.2 && !noLamellas) {
    const awColor = pal?.style === 'miami_deco' ? '#14b8a6' : '#ef4444';
    const aw = new THREE.Mesh(SHARED_GEOS.UNIT_BOX, getAwningMat(awColor));
    aw.scale.set(Math.min(w * 0.68, 3.2), 0.10, 0.65);
    aw.position.set(x, y + 1.18, z + d * 0.5 + 0.28);
    aw.rotation.x = 0.28;
    aw.castShadow = false;
    grp.add(aw);
  }
  // Subtle rooftop AC/vent unit for top-down architectural depth
  if (!customRoof && w >= 2.8 && d >= 2.4) {
    addBox(grp, 0.68, 0.34, 0.54, '#cbd5e1', x - w * 0.24, y + 0.55 + h, z - d * 0.18, { castShadow: false });
    addBox(grp, 0.36, 0.24, 0.36, '#475569', x + w * 0.22, y + 0.55 + h, z - d * 0.22, { castShadow: false });
  }

  // Узнаваемый силуэт крыши/фасада по стилю города (не перебивает кастомную архитектуру)
  if (!customRoof) {
    if (pal?.style === 'suburban_us') {
      const shed = addBox(grp, w + 0.42, 0.20, d + 0.42, useCityWall ? pal.gableHex : effRoof, x, y + 0.54 + h, z);
      shed.rotation.x = 0.04;
    } else if (pal?.style === 'london_brick' && w >= 2.2) {
      addBox(grp, w * 0.88, 0.32, d * 0.62, useCityWall ? pal.gableHex : effAccent, x, y + 0.55 + h, z);
      addBox(grp, w * 0.62, 0.24, d * 0.34, effRoof, x, y + 0.86 + h, z);
    } else if (pal?.style === 'miami_deco' && w >= 2.2) {
      addBox(grp, w + 0.28, 0.18, d + 0.28, '#14b8a6', x, y + 0.52 + h, z);
      addBox(grp, w * 0.44, 0.42, d * 0.36, '#fb7185', x, y + 0.70 + h, z, { castShadow: false });
    } else if ((pal?.style === 'tokyo_neon' || pal?.style === 'dubai_lux') && w >= 2.4) {
      addBox(grp, w + 0.32, 0.14, d + 0.32, '#0f172a', x, y + 0.55 + h, z, { castShadow: false });
      addBox(grp, w + 0.36, 0.08, d + 0.36, effAccent, x, y + 0.70 + h, z, { castShadow: false });
    }
  }
  if (!noLamellas && (pal?.style === 'nyc_metro' || pal?.style === 'dubai_lux') && w >= 2.4) {
    for (const fx of [-w * 0.32, 0, w * 0.32]) {
      addBox(grp, 0.09, h + 0.32, 0.14, effAccent, x + fx, y + 0.22, z + d * 0.5 + 0.05, { castShadow: false });
    }
  }

  // Вертикальные пилястры по углам
  const px = w * 0.5 - 0.12;
  const pz = d * 0.5 - 0.12;
  for (const [cx, cz] of [[-px, -pz], [px, -pz], [-px, pz], [px, pz]]) {
    addBox(grp, 0.26, h + 0.12, 0.26, effAccent, x + cx, y + 0.2, z + cz);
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

function addGlassEntranceDoor(g, x, y, z, frameHex, canopyHex, w = 1.35, h = 2.05) {
  addBox(g, w + 0.24, h + 0.16, 0.18, frameHex, x, y, z);
  addBox(g, w, h, 0.14, '#7dd3fc', x, y + 0.04, z + 0.04, { castShadow: false });
  addBox(g, 0.08, h, 0.18, '#0f172a', x, y + 0.04, z + 0.05, { castShadow: false });
  addBox(g, w * 0.65, 0.25, 0.06, '#fef3c7', x, y + 0.02, z + 0.22, { castShadow: false });
  if (canopyHex) {
    addBox(g, w + 0.9, 0.18, 1.15, canopyHex, x, y + h + 0.14, z + 0.45);
    addBox(g, 0.06, 0.06, 1.0, '#cbd5e1', x - (w + 0.5) * 0.5, y + h + 0.48, z + 0.35, { castShadow: false });
    addBox(g, 0.06, 0.06, 1.0, '#cbd5e1', x + (w + 0.5) * 0.5, y + h + 0.48, z + 0.35, { castShadow: false });
  }
}

function addStripedAwning(g, x, y, z, w, d, colA = '#dc2626', colB = '#fef3c7') {
  const count = Math.max(4, Math.round(w / 0.65));
  const sw = w / count;
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  grp.rotation.x = 0.22;
  for (let i = 0; i < count; i += 1) {
    const sx = -w * 0.5 + (i + 0.5) * sw;
    addBox(grp, sw + 0.01, 0.16, d, i % 2 === 0 ? colA : colB, sx, 0, 0);
  }
  addBox(grp, w + 0.08, 0.1, 0.1, '#1e293b', 0, -0.05, d * 0.5, { castShadow: false });
  g.add(grp);
}

function addOutdoorTableSet(g, x, y, z, umbrellaHex = '#ef4444') {
  addBox(g, 0.85, 0.08, 0.85, '#f8fafc', x, y + 0.55, z);
  addBox(g, 0.12, 0.55, 0.12, '#334155', x, y, z, { castShadow: false });
  addBox(g, 0.38, 0.36, 0.38, '#92400e', x - 0.62, y, z, { castShadow: false });
  addBox(g, 0.38, 0.36, 0.38, '#92400e', x + 0.62, y, z, { castShadow: false });
  addBox(g, 0.07, 1.45, 0.07, '#cbd5e1', x, y + 0.6, z, { castShadow: false });
  const canopy = new THREE.Mesh(SHARED_GEOS.UNIT_CONE_TRAFFIC, getLambertMat(umbrellaHex));
  canopy.scale.set(4.6, 1.0, 4.6);
  canopy.position.set(x, y + 2.02, z);
  canopy.castShadow = true;
  g.add(canopy);
}

function addPlanterShrub(g, x, y, z, flowerHex = '#f472b6') {
  addBox(g, 1.05, 0.34, 0.72, '#64748b', x, y, z);
  addBox(g, 0.92, 0.08, 0.58, '#3f2e21', x, y + 0.32, z, { castShadow: false });
  const bush = new THREE.Mesh(SHARED_GEOS.UNIT_DODEC, getLambertMat('#22c55e'));
  bush.scale.set(0.75, 0.58, 0.58);
  bush.position.set(x, y + 0.56, z);
  bush.castShadow = true;
  g.add(bush);
  if (flowerHex) {
    addBox(g, 0.14, 0.14, 0.14, flowerHex, x - 0.16, y + 0.64, z + 0.12, { castShadow: false });
    addBox(g, 0.14, 0.14, 0.14, flowerHex, x + 0.18, y + 0.66, z - 0.08, { castShadow: false });
  }
}

function addBuildingLampPost(g, x, y, z, glowHex = '#fef08a') {
  addBox(g, 0.18, 0.24, 0.18, '#334155', x, y, z, { castShadow: false });
  addBox(g, 0.09, 2.85, 0.09, '#1e293b', x, y + 0.24, z, { castShadow: false });
  addBox(g, 0.52, 0.1, 0.14, '#1e293b', x - 0.2, y + 3.05, z, { castShadow: false });
  addBox(g, 0.28, 0.08, 0.18, glowHex, x - 0.32, y + 2.98, z, { castShadow: false });
}

function addRoofHvac(g, x, y, z) {
  addBox(g, 0.95, 0.52, 0.78, '#94a3b8', x, y, z);
  const fan = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#334155'));
  fan.scale.set(0.28, 0.12, 0.28);
  fan.position.set(x, y + 0.54, z);
  g.add(fan);
}

// Карман гостевой парковки перед зданиями (размеченные места + тротуар + бордюр + знак P)
export function addShopParkingPocket(grp, localZ = 4.75, bays = 2, pocketD = 3.8) {
  const pocketW = Math.min(5.5, bays * 2.75);
  const curbD = pocketD + 0.14;
  addBox(grp, pocketW + 0.28, 0.072, curbD, '#475569', 0, 0.005, localZ, { castShadow: false });
  addBox(grp, pocketW, 0.074, pocketD, '#3a414c', 0, 0.008, localZ, { castShadow: false });
  // Дорожка от парковки ко входу (поверх асфальта кармана, стыкуется с отмосткой здания)
  addGroundPlane(grp, 1.65, 1.4, '#64748b', 0, 0.090, localZ - pocketD * 0.5 - 0.1);
  const stripeLen = Math.max(1.8, pocketD - 0.7);
  const stopZ = localZ - pocketD * 0.36;
  for (let i = 0; i < bays; i += 1) {
    const bx = (i - (bays - 1) * 0.5) * 2.65;
    addGroundPlane(grp, 0.1, stripeLen, '#f8fafc', bx - 1.18, 0.088, localZ);
    addGroundPlane(grp, 0.1, stripeLen, '#f8fafc', bx + 1.18, 0.088, localZ);
    addBox(grp, 1.65, 0.09, 0.14, '#ffb800', bx, 0.080, stopZ, { castShadow: false });
  }
  // Знак парковки P на краю кармана
  const signX = -pocketW * 0.5 + 0.22;
  const signZ = localZ - pocketD * 0.42;
  addBox(grp, 0.08, 1.55, 0.08, '#94a3b8', signX, 0.08, signZ, { castShadow: false });
  addBox(grp, 0.48, 0.48, 0.07, '#2563eb', signX, 1.55, signZ, { castShadow: false });
  addBox(grp, 0.22, 0.28, 0.09, '#f8fafc', signX, 1.66, signZ, { castShadow: false });
}

// Благоустройство территории вокруг любого участка: отмостка, парковка, подъезд, фонарь, скамейка, клумбы и техблок
function addBuildingSiteGrounds(g, slotCfg, opts = {}) {
  const isWorn = Boolean(activeBuildPalette?.isWorn);
  const padColor = opts.padColor || (isWorn ? '#3c3a35' : '#2a303b');
  const walkColor = opts.walkColor || '#475569';
  const trimColor = opts.trimColor || '#64748b';
  const flowerHex = opts.industrial ? null : (opts.flowerHex || '#f472b6');

  if (opts.driveInGarage) {
    // Clean drive-in service apron with no curbs, bollards, or shrubs in the garage bay path
    addBox(g, 9.4, 0.1, 6.2, padColor, 0, 0, -0.45, { castShadow: false });
    addBox(g, 9.56, 0.07, 6.36, trimColor, 0, 0, -0.45, { castShadow: false });
    addBox(g, 8.8, 0.078, 2.7, '#3a414c', 0, 0.008, 3.45, { castShadow: false });
    addBuildingLampPost(g, 4.45, 0.1, 2.65, opts.glowHex || '#f97316');
    addBox(g, 0.42, 0.62, 0.75, '#94a3b8', 4.75, 0.35, -1.25);
    addBox(g, 0.08, 0.42, 0.42, '#334155', 4.95, 0.45, -1.25, { castShadow: false });
    return;
  }

  // Замощённая площадка и тротуарный бордюр по периметру
  addBox(g, 7.2, 0.1, 5.7, padColor, 0, 0, 0, { castShadow: false });
  addBox(g, 7.36, 0.07, 5.86, trimColor, 0, 0, 0, { castShadow: false });
  addGroundPlane(g, 6.4, 1.25, walkColor, 0, 0.105, 2.25);

  if (slotCfg.slotType === 'roadside') {
    addShopParkingPocket(g, 4.45, 2, 3.2);
    // Асфальтовый выезд до кромки шоссе (Z = 23.2, без заезда на проезжую часть)
    addBox(g, 5.5, 0.073, 0.8, '#3a414c', 0, 0.004, 6.0, { castShadow: false });
  } else if (slotCfg.slotType === 'street') {
    addShopParkingPocket(g, 4.75, 2, 3.8);
    // Точный асфальтовый выезд до кромки проспекта (51.4 по X, -41.4 по Z)
    const roadDist = Math.abs(slotCfg.x) > 50 ? 9.2 : 9.0;
    const apronD = Math.max(0.8, roadDist - 6.5);
    const apronZ = (6.5 + roadDist) * 0.5;
    addBox(g, 5.5, 0.073, apronD, '#3a414c', 0, 0.004, apronZ, { castShadow: false });
  } else {
    // Компактный парковочный карман и стык со внутренним проездом для дворовых слотов
    addBox(g, 5.4, 0.078, 1.55, '#3a414c', 0, 0.008, 3.625, { castShadow: false });
    for (const bx of [-1.35, 1.35]) {
      addGroundPlane(g, 0.09, 1.25, '#e2e8f0', bx - 1.0, 0.092, 3.625);
      addGroundPlane(g, 0.09, 1.25, '#e2e8f0', bx + 1.0, 0.092, 3.625);
      addBox(g, 1.4, 0.09, 0.14, '#ffb800', bx, 0.08, 2.98, { castShadow: false });
    }
  }

  // Живые детали вокруг здания: фонарь, клумбы, скамейка, урна и внешний блок кондиционера
  addBuildingLampPost(g, 2.95, 0.1, 2.35, opts.glowHex || '#fef08a');
  if (!opts.skipPlanters) {
    addPlanterShrub(g, -3.05, 0.1, 1.85, flowerHex);
    addPlanterShrub(g, 3.05, 0.1, 1.85, flowerHex);
  }
  if (!opts.industrial) {
    addBox(g, 1.25, 0.12, 0.42, '#92400e', -2.15, 0.34, 2.15, { castShadow: false });
    addBox(g, 0.14, 0.24, 0.36, '#1e293b', -2.62, 0.1, 2.15, { castShadow: false });
    addBox(g, 0.14, 0.24, 0.36, '#1e293b', -1.68, 0.1, 2.15, { castShadow: false });
    addBox(g, 0.28, 0.42, 0.28, '#1e293b', -1.25, 0.1, 2.15, { castShadow: false });
  } else {
    for (const bx of [-2.8, 2.8]) {
      addBox(g, 0.2, 0.72, 0.2, '#ffb800', bx, 0.1, 2.35, { castShadow: false });
      addBox(g, 0.22, 0.16, 0.22, '#0f172a', bx, 0.5, 2.35, { castShadow: false });
    }
  }
  addBox(g, 0.42, 0.62, 0.75, '#94a3b8', 3.35, 0.35, -0.9);
  addBox(g, 0.08, 0.42, 0.42, '#334155', 3.55, 0.45, -0.9, { castShadow: false });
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
  if (meta?.zoneId) grp.userData.zoneId = meta.zoneId;
  pickTargets.push({ mesh: hitMesh, group: grp, ...meta });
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
    const kCost = scaledCost >= 1000 ? `${Math.round(scaledCost / 1000)}K` : `${scaledCost}`;
    addSignBoard(
      g,
      L(`УЧАСТОК · $${kCost}`, `LAND · $${kCost}`),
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
        sub: L(`Купить землю: $${scaledCost.toLocaleString('en-US')}`, `Buy land: $${scaledCost.toLocaleString('en-US')}`),
        bounds: { cx, cz, w, d }
      },
      w,
      2.6,
      d
    );
  }
  parent.add(g);
}

export function buildEmptySlotPad(parent, slotCfg, pickTargets, ctx, { owned = true, lotCost = 0 } = {}) {
  const isAcrossFuel = slotCfg.slotType === 'across_road';
  const isInflatable = slotCfg.slotType === 'inflatable';
  const padW = isAcrossFuel ? 16.0 : isInflatable ? 2.6 : 6.4;
  const padD = isAcrossFuel ? 10.2 : isInflatable ? 2.6 : 5.4;
  const g = new THREE.Group();
  g.position.set(slotCfg.x, 0, slotCfg.z);
  g.rotation.y = slotCfg.yaw || 0;

  addBox(g, padW, 0.1, padD, owned ? '#363d47' : '#3a311e', 0, 0, 0, { castShadow: false });
  addGroundPlane(g, padW - 0.5, padD - 0.5, owned ? '#262b33' : '#1d1912', 0, 0.11, 0);
  if (isInflatable) {
    const ring = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#10b981'));
    ring.scale.set(0.65, 0.16, 0.65);
    ring.position.set(0, 0.18, 0);
    g.add(ring);
    addSignBoard(g, L('+ ЗАЗЫВАЛА', '+ AIR DANCER'), 2.5, 0.48, '#0f172a', '#ffb800', 0, 1.05, 0, 0, ctx);
  } else if (!owned) {
    const glbLot = cloneBuildingGlb('lot_border', { width: padW, depth: padD, baseY: 0.08 }) || cloneEnvGlb('lot_border', { baseY: 0.08 });
    if (glbLot && glbLot.root) {
      g.add(glbLot.root);
    } else if (glbLot && glbLot.isObject3D) {
      glbLot.scale.set(padW / 6.2, 1, padD / 5.2);
      g.add(glbLot);
    } else {
      const cX = padW * 0.5 - 0.45;
      const cZ = padD * 0.5 - 0.45;
      for (const [cx, cz] of [[-cX, -cZ], [cX, -cZ], [-cX, cZ], [cX, cZ]]) {
        addBox(g, 0.36, 0.72, 0.36, '#f59e0b', cx, 0.1, cz);
      }
      // Connect corner posts with perimeter curb rails so lots never look like floating posts
      addBox(g, padW - 0.9, 0.16, 0.12, '#64748b', 0, 0.34, -cZ, { castShadow: false });
      addBox(g, padW - 0.9, 0.16, 0.12, '#64748b', 0, 0.34, cZ, { castShadow: false });
      addBox(g, 0.12, 0.16, padD - 0.9, '#64748b', -cX, 0.34, 0, { castShadow: false });
      addBox(g, 0.12, 0.16, padD - 0.9, '#64748b', cX, 0.34, 0, { castShadow: false });
    }
    const kPrice = lotCost >= 1000 ? `${Math.round(lotCost / 1000)}K` : `${lotCost}`;
    addSignBoard(
      g,
      L(`КУПИТЬ · $${kPrice}`, `BUY LOT · $${kPrice}`),
      4.3,
      0.66,
      '#241908',
      '#fbbf24',
      0,
      1.35,
      0,
      0,
      ctx
    );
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
        ? L('+ АЗС ПЛАЗА', '+ FUEL PLAZA')
        : slotCfg.slotType === 'street'
          ? L('+ УЧАСТОК', '+ STREET LOT')
          : slotCfg.slotType === 'roadside'
            ? L('+ У ТРАССЫ', '+ ROADSIDE')
            : L('+ СТРОИТЬ', '+ BUILD'),
      isAcrossFuel ? 5.8 : 3.6,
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
      sub: !owned
        ? `Buy lot: $${lotCost.toLocaleString('en-US')}`
        : isAcrossFuel
          ? 'Across-highway fuel plaza'
          : isInflatable
            ? 'Inflatable promo spot'
            : 'Open build lot',
      bounds: { cx: slotCfg.x, cz: slotCfg.z, w: padW + 0.4, d: padD + 0.4 }
    },
    padW,
    2.6,
    padD
  );

  parent.add(g);
}

function buildInflatableFigureMesh(parent, x, z, mainHex, accentHex, scale = 1.0, ctx, variant = 'a') {
  const glbTm = cloneTubeManGlb(variant, scale);
  if (glbTm) {
    glbTm.root.position.set(x, 0.08, z);
    parent.add(glbTm.root);
    ctx.inflatableAnimators?.push({
      ...glbTm,
      phase: Math.random() * Math.PI * 2,
      baseScaleY: scale
    });
    return;
  }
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

const BUILDING_SITE_THEMES = Object.freeze({
  dispatch_hub: { glowHex: '#34d399', flowerHex: '#34d399' },
  driver_cafe: { glowHex: '#fbbf24', flowerHex: '#fbbf24', skipPlanters: false },
  promo_plaza: { glowHex: '#ffb800', industrial: true },
  roadside_market: { glowHex: '#fb7185', flowerHex: '#fb7185' },
  car_showroom: { glowHex: '#38bdf8', flowerHex: '#38bdf8' },
  logistics_depot: { glowHex: '#ffb800', industrial: true },
  tire_center: { glowHex: '#f97316', industrial: true, skipPlanters: true, driveInGarage: true },
  training_academy: { glowHex: '#38bdf8', flowerHex: '#38bdf8' },
  park_hq: { glowHex: '#fde047', flowerHex: '#fbbf24' },
  med_station: { glowHex: '#f8fafc', flowerHex: '#ef4444' },
  towing_depot: { glowHex: '#f59e0b', industrial: true },
  tractor_garage: { glowHex: '#eab308', industrial: true },
  farmers_bazaar: { glowHex: '#fef08a', flowerHex: '#f59e0b' },
  station_kiosk: { glowHex: '#60a5fa', flowerHex: '#60a5fa' },
  business_lounge: { glowHex: '#fbbf24', flowerHex: '#f59e0b' },
  heli_vip_pad: { glowHex: '#22d3ee', flowerHex: '#22d3ee' },
  eco_glamping: { glowHex: '#4ade80', skipPlanters: true },
  cargo_hub: { glowHex: '#fbbf24', industrial: true },
  resort_pier: { glowHex: '#22d3ee', flowerHex: '#f472b6', skipPlanters: true },
  aero_express: { glowHex: '#38bdf8', flowerHex: '#38bdf8' },
  street_bistro: { glowHex: '#fbbf24', flowerHex: '#ef4444', skipPlanters: true },
  street_boutique: { glowHex: '#f9a8d4', flowerHex: '#ec4899' },
  ev_supercharger: { glowHex: '#34d399', industrial: true },
  vip_auto_spa: { glowHex: '#22d3ee', industrial: true },
  city_billboard_hub: { glowHex: '#38bdf8', industrial: true }
});

export function buildOptionalBuilding3D(parent, zoneId, level, slotCfg, isWorkerAvail, pickTargets, ctx) {
  const cityCfg = getCurrentCityConfig();
  activeBuildPalette = getVisualTierPalette(cityCfg.tier || 1, level);
  const g = new THREE.Group();
  g.position.set(slotCfg.x, 0, slotCfg.z);
  g.rotation.y = slotCfg.yaw || 0;

  const cfg = CONFIG.ZONES[zoneId];
  const title = L(cfg.ru, cfg.en);
  const sub = L(`Уровень ${level}/${cfg.maxLevel}`, `Level ${level}/${cfg.maxLevel}`);
  const isInflatable = zoneId.startsWith('inflatable_');
  const w = zoneId === 'roadside_fuel' ? 16.8 : isInflatable ? 2.6 : zoneId === 'tire_center' ? 9.4 : 7.2;
  const d = zoneId === 'roadside_fuel' ? 11.4 : isInflatable ? 2.6 : zoneId === 'tire_center' ? 6.2 : 5.7;

  // Живая благоустроенная территория: парковка, подъезд к дороге, фонари, клумбы, скамейка и техблок
  if (zoneId !== 'roadside_fuel' && !isInflatable) {
    addBuildingSiteGrounds(g, slotCfg, BUILDING_SITE_THEMES[zoneId] || {});
  }

  // Optional self-contained binary .glb override (falls back silently to procedural architecture below)
  const glbBuilding = cloneBuildingGlb(zoneId, {
    width: Math.max(2.4, w - 1.2),
    depth: Math.max(2.4, d - 1.2),
    baseY: zoneId === 'roadside_fuel' || isInflatable ? 0 : 0.12
  });
  if (glbBuilding) {
    g.add(glbBuilding.root);
    if (!isInflatable) addBuildingShadow(g, w - 0.6, d - 0.8, 0, -0.1, 0.112);
    const wb = glbBuilding.wallBounds || glbBuilding.bounds;
    const wMaxY = wb && Number.isFinite(wb.max.y) ? wb.max.y : 2.9;
    const wMaxZ = wb && Number.isFinite(wb.max.z) ? wb.max.z : 1.6;
    const wWidth = wb && Number.isFinite(wb.max.x - wb.min.x) ? Math.max(2.2, wb.max.x - wb.min.x) : 4.2;
    // Anchor every signboard flush onto the REAL structural wall Box3 (never floating over patio awnings/umbrellas!)
    if (zoneId === 'car_showroom') {
      addSignBoard(g, L('АВТОСАЛОН', 'AUTO SHOWROOM'), Math.min(4.4, wWidth * 0.84), 0.44, '#090d16', '#38bdf8', 0, wMaxY + 0.08, wMaxZ + 0.02, 0, { ...ctx, attachDepth: 0.26 });
    } else if (!isInflatable && zoneId !== 'heli_vip_pad' && zoneId !== 'promo_plaza' && zoneId !== 'city_billboard_hub' && zoneId !== 'roadside_fuel') {
      const signW = Math.min(4.2, Math.max(2.6, wWidth * 0.78));
      const signY = Math.max(1.90, wMaxY - (wMaxY > 4.2 ? 0.92 : 0.66));
      addSignBoard(g, title.toUpperCase().slice(0, 18), signW, 0.42, '#0f172a', '#ffb800', 0, signY, wMaxZ + 0.12, 0, { ...ctx, attachDepth: 0.24 });
    }
    // Grounded upgrade accents snapped to exact structural wall bounds
    if (level >= 2 && !isInflatable && wb) {
      addBox(g, wWidth * 0.86, 0.09, 0.12, '#ffb800', 0, wMaxY - 0.08, wb.max.z - 0.10, { castShadow: false });
    }
    if (level >= 3 && !isInflatable && wb) {
      addBox(g, 0.28, 0.65, 0.28, '#ffb800', wb.max.x - 0.55, wMaxY - 0.02, wb.min.z + 0.65, { castShadow: false });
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
    return;
  }

  switch (zoneId) {
    case 'dispatch_hub': {
      // Многоуровневый центр управления с бирюзовым остеклением, антенным полем и вращающейся РЛС
      const floorH = 2.05;
      for (let f = 0; f < level; f += 1) {
        const fw = 5.4 - f * 0.45;
        const fd = 3.8 - f * 0.3;
        addArchitecturalBlock(g, fw, floorH, fd, '#0f172a', '#10b981', '#34d399', 0, 0.1 + f * 2.3, -0.35, {
          windowsFront: true,
          windowsSide: true,
          noLamellas: true
        });
      }
      addGlassEntranceDoor(g, 0, 0.12, 1.56, '#10b981', '#065f46', 1.35, 1.9);
      // Светящиеся мониторы диспетчерской за стеклом
      addBox(g, 3.6, 0.72, 0.08, '#10b981', 0, 1.05, 1.52, { castShadow: false });
      addRoofHvac(g, -1.7, 0.56 + level * 2.3, -0.5);
      if (level >= 2) {
        addBox(g, 1.35, 2.7, 2.6, '#1e293b', -2.95, 0.1, -0.4);
        addBox(g, 0.25, 0.75, 0.25, '#34d399', -2.95, 2.8, -0.4, { castShadow: false });
      }
      const topY = 0.2 + level * 2.3;
      addBox(g, 0.12, 1.9, 0.12, '#cbd5e1', -1.8, topY + 0.35, -0.3);
      addBox(g, 0.45, 0.12, 0.45, '#10b981', -1.8, topY + 2.25, -0.3, { castShadow: false });
      addSignBoard(g, `${L('ДИСПЕТЧЕР', 'DISPATCH')} ${level}`, 4.8, 0.62, '#052e16', '#34d399', 0, topY + 0.52, 1.85, 0, ctx);
      const radar = new THREE.Group();
      radar.position.set(1.25, topY + 0.35, -0.35);
      addBox(radar, 0.22, 0.85, 0.22, '#cbd5e1', 0, 0, 0);
      addBox(radar, 1.45, 0.52, 0.16, '#ffb800', 0, 0.75, 0);
      g.add(radar);
      ctx.radarDishes?.push(radar);
      break;
    }

    case 'driver_cafe': {
      // Уютное кафе с полосатым маркизом, деревянной верандой, зонтиками и гигантской чашкой кофе на крыше
      addArchitecturalBlock(g, 4.4, 2.45, 3.3, '#5c341f', '#ffb800', '#fef08a', -0.8, 0.1, -0.5, {
        windowsFront: true,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addStripedAwning(g, -0.8, 2.15, 1.55, 4.2, 1.15, '#b45309', '#fef3c7');
      addGlassEntranceDoor(g, -0.8, 0.12, 1.16, '#78350f', null, 1.25, 1.85);
      // Деревянная веранда и летние столики с зонтами
      addBox(g, 2.5, 0.16, 3.7, '#92400e', 2.1, 0.1, -0.15);
      addOutdoorTableSet(g, 2.1, 0.26, -0.9, '#f59e0b');
      addOutdoorTableSet(g, 2.1, 0.26, 0.85, '#ea580c');
      // Гигантская чашка кофе на крыше (узнаваемый символ кафе)
      const cupY = level >= 3 ? 5.15 : 2.95;
      const cup = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#f8fafc'));
      cup.scale.set(0.55, 0.88, 0.55);
      cup.position.set(-1.5, cupY + 0.44, -0.5);
      cup.castShadow = true;
      g.add(cup);
      addBox(g, 0.28, 0.48, 0.12, '#f8fafc', -0.92, cupY + 0.22, -0.5);
      addBox(g, 0.9, 0.08, 0.9, '#78350f', -1.5, cupY + 0.88, -0.5, { castShadow: false });
      if (level >= 2) {
        addBox(g, 2.6, 0.14, 3.8, '#78350f', 2.1, 2.45, -0.15);
        for (const pz of [-1.85, 1.55]) {
          addBox(g, 0.14, 2.2, 0.14, '#1e222b', 3.2, 0.25, pz);
        }
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 3.8, 1.85, 2.8, '#2a221b', '#ffb800', '#fde68a', -0.8, 2.8, -0.5, {
          windowsFront: true,
          customRoof: true,
          noLamellas: true
        });
      }
      addSignBoard(g, L('КАФЕ ВОДИТЕЛЕЙ', 'DRIVER DINER'), 4.4, 0.58, '#451a03', '#fbbf24', -0.5, level >= 3 ? 5.15 : 3.22, 1.28, 0, ctx);
      break;
    }

    case 'promo_plaza': {
      // Медиа-площадь: круглое освещённое основание + стелы/арка/башня с вращающимся прожектором
      addBox(g, 5.4, 0.22, 3.2, '#1e293b', 0, 0.1, -0.35);
      addBox(g, 1.8, 0.16, 1.8, '#ffb800', 0, 0.32, -0.35, { castShadow: false });
      if (level === 1) {
        addBox(g, 1.5, 4.6, 0.62, '#111827', 0, 0.45, -0.35);
        addSignBoard(g, L('ТАКСИ 24/7', 'TAXI 24/7'), 2.6, 0.76, '#14161b', '#ffb800', 0, 4.2, 0.05, 0, ctx);
        addSignBoard(g, L('ЭКО / VIP', 'ECO / VIP'), 2.4, 0.62, '#052e16', '#34d399', 0, 3.15, 0.05, 0, ctx);
      } else if (level === 2) {
        addBox(g, 0.58, 4.4, 0.58, '#181b22', -2.1, 0.3, -0.35);
        addBox(g, 0.58, 4.4, 0.58, '#181b22', 2.1, 0.3, -0.35);
        addBox(g, 5.2, 1.35, 0.72, '#0f172a', 0, 4.55, -0.35);
        addSignBoard(g, L('ТАКСИ МЕГА 24/7', 'TAXI MEGA 24/7'), 4.8, 0.92, '#14161b', '#ffb800', 0, 5.2, 0.08, 0, ctx);
      } else {
        addBox(g, 2.4, 6.8, 1.8, '#0f172a', 0, 0.3, -0.35);
        addSignBoard(g, L('VIP ТАКСИ 24/7', 'VIP TAXI 24/7'), 2.8, 0.82, '#14161b', '#ffb800', 0, 6.1, 0.6, 0, ctx);
        addSignBoard(g, L('ЭКО EV ХАБ', 'ECO EV HUB'), 2.6, 0.7, '#052e16', '#10b981', 0, 4.9, 0.6, 0, ctx);
        addSignBoard(g, L('ЭКСПРЕСС', 'EXPRESS'), 2.6, 0.7, '#082f49', '#38bdf8', 0, 3.7, 0.6, 0, ctx);
      }
      const bCount = level;
      for (let i = 0; i < bCount; i += 1) {
        const bx = -1.6 + i * 1.6;
        const beacon = new THREE.Group();
        beacon.position.set(bx, level === 3 ? 7.6 : 5.95, -0.35);
        addBox(beacon, 1.05, 0.44, 0.52, '#ffb800', 0, 0, 0);
        addBox(beacon, 0.32, 0.46, 0.54, '#14161b', 0, 0, 0);
        g.add(beacon);
        ctx.spinningBeacons?.push({ beacon, speed: 1.6 + i * 0.3 });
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
      addSignBoard(g, L('АЗС ПЛАЗА • 24/7', 'FUEL PLAZA • 24/7'), Math.min(7.6, shopW - 0.6), 0.64, '#052e16', '#34d399', -0.8, level >= 3 ? 5.85 : 3.7, -1.12, 0, ctx);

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
        level >= 3 ? L('ГРАНД АЗС • EV 24/7', 'GRAND FUEL • EV 24/7') : L('ТРАССА АЗС И EV 24/7', 'HIGHWAY GAS & EV 24/7'),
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

      // Highway LED fuel & EV price totem
      addBox(g, 1.55, 6.4, 0.58, '#0f172a', -7.0, 0.14, 4.4);
      addBox(g, 1.65, 0.18, 0.66, '#10b981', -7.0, 6.54, 4.4, { castShadow: false });
      addSignBoard(g, 'REG 87  $3.29', 1.42, 0.52, '#052e16', '#4ade80', -7.0, 5.6, 4.72, 0, ctx);
      addSignBoard(g, 'PRM 93  $3.89', 1.42, 0.52, '#1e293b', '#ffb800', -7.0, 4.85, 4.72, 0, ctx);
      addSignBoard(g, 'EV  $0.29', 1.42, 0.52, '#083344', '#38bdf8', -7.0, 4.1, 4.72, 0, ctx);
      break;
    }

    case 'roadside_market': {
      // Уютный круглосуточный мини-маркет с розово-белым маркизом, холодильником напитков и стеклянным входом
      addArchitecturalBlock(g, 5.0, 2.6, 3.2, '#f8fafc', '#fb7185', '#bae6fd', 0, 0.12, -0.5, {
        windowsFront: true,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addStripedAwning(g, 0, 2.25, 1.45, 4.8, 1.05, '#f43f5e', '#fff1f2');
      addGlassEntranceDoor(g, 0, 0.12, 1.12, '#be123c', null, 1.25, 1.9);
      addBox(g, 0.65, 1.5, 0.52, '#38bdf8', 1.85, 0.14, 1.18, { castShadow: false });
      addBox(g, 0.65, 0.25, 0.52, '#0284c7', 1.85, 1.64, 1.18, { castShadow: false });
      addBox(g, 0.72, 1.0, 0.5, '#f59e0b', -1.85, 0.14, 1.18);
      if (level >= 2) {
        addBox(g, 1.45, 2.35, 2.5, '#ffe4e6', -2.7, 0.12, -0.5);
        addRoofHvac(g, 1.5, 2.95, -0.5);
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 4.2, 1.75, 2.4, '#e2e8f0', '#fb7185', '#bae6fd', 0, 2.95, -0.5, {
          windowsFront: true,
          customRoof: true,
          noLamellas: true
        });
      }
      addSignBoard(g, L('МАРКЕТ 24/7', 'MARKET 24/7'), 4.6, 0.6, '#881337', '#fda4af', 0, level >= 3 ? 5.2 : 3.28, 1.22, 0, ctx);
      break;
    }

    case 'car_showroom': {
      // Современный стеклянный автосалон с вращающимся подиумом с такси и флагами у входа
      addArchitecturalBlock(g, 5.8, 3.0, 3.8, '#0f172a', '#38bdf8', '#7dd3fc', 0, 0.12, -0.45, {
        windowsFront: true,
        windowsSide: true,
        noLamellas: true
      });
      addGlassEntranceDoor(g, 1.25, 0.12, 1.48, '#38bdf8', '#0284c7', 1.5, 2.15);
      addBox(g, 2.3, 0.22, 1.85, '#1e293b', -1.55, 0.12, 1.82);
      const turnCar = new THREE.Group();
      turnCar.position.set(-1.55, 0.34, 1.82);
      addBox(turnCar, 0.98, 0.34, 1.75, '#ffb800', 0, 0, 0);
      addBox(turnCar, 0.82, 0.28, 0.9, '#111827', 0, 0.34, 0, { castShadow: false });
      addBox(turnCar, 0.28, 0.14, 0.14, '#fef08a', 0, 0.62, 0, { castShadow: false });
      g.add(turnCar);
      ctx.spinningBeacons?.push({ beacon: turnCar, speed: 0.7 });
      for (const fx of [-2.85, 2.85]) {
        addBox(g, 0.08, 3.6, 0.08, '#cbd5e1', fx, 0.12, 1.9, { castShadow: false });
        addBox(g, 0.6, 0.9, 0.05, '#38bdf8', fx + 0.3, 2.75, 1.9, { castShadow: false });
      }
      if (level >= 2) {
        addArchitecturalBlock(g, 2.0, 2.8, 3.0, '#1e293b', '#ffb800', '#38bdf8', -3.0, 0.12, -0.45, {
          windowsFront: true,
          noLamellas: true
        });
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 4.8, 1.95, 3.0, '#172554', '#ffb800', '#93c5fd', 0, 3.34, -0.45, {
          windowsFront: true,
          noLamellas: true
        });
      }
      addSignBoard(g, L('АВТОСАЛОН', 'AUTO SHOWROOM'), 5.0, 0.64, '#090d16', '#38bdf8', 0, level >= 3 ? 5.75 : 3.62, 1.6, 0, ctx);
      break;
    }

    case 'logistics_depot': {
      // Логистический хаб с эстакадой, рулонными воротами, паллетами и наклонным полем солнечных панелей
      const wScale = level >= 2 ? 5.4 : 4.2;
      addArchitecturalBlock(g, wScale, 2.8, 3.6, '#334155', '#ffb800', '#38bdf8', -0.6, 0.12, -0.5, {
        windowsFront: false,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addBox(g, 2.5, 2.1, 0.16, '#1e293b', -0.6, 0.18, 1.32);
      for (const ry of [0.65, 1.15, 1.65]) {
        addBox(g, 2.35, 0.08, 0.18, '#64748b', -0.6, ry, 1.34, { castShadow: false });
      }
      addBox(g, 3.0, 0.24, 1.05, '#475569', -0.6, 0.12, 1.85);
      addBox(g, 0.16, 0.28, 0.18, '#ffb800', -1.85, 0.14, 2.35, { castShadow: false });
      addBox(g, 0.16, 0.28, 0.18, '#ffb800', 0.65, 0.14, 2.35, { castShadow: false });
      addBox(g, 0.65, 0.55, 0.65, '#d97706', 1.4, 0.14, 1.45);
      addBox(g, 0.52, 0.45, 0.52, '#f59e0b', 1.4, 0.69, 1.45);
      const panels = level * 2 + 1;
      for (let s = 0; s < panels; s += 1) {
        const px = level >= 3 ? -2.2 + (s % 4) * 1.4 : 2.3;
        const py = level >= 3 ? 3.45 : 0.78 + Math.floor(s / 2) * 0.1;
        const pz = level >= 3 ? -1.1 + Math.floor(s / 4) * 1.5 : -1.45 + (s % 3) * 1.3;
        const pMesh = addBox(g, 1.25, 0.1, 1.42, '#0284c7', px, py, pz);
        pMesh.rotation.x = 0.35;
      }
      addSignBoard(g, L('СКЛАД И ПАНЕЛИ', 'DEPOT & SOLAR'), 4.4, 0.6, '#14161b', '#ffb800', -0.6, 3.38, 1.45, 0, ctx);
      break;
    }

    case 'tire_center': {
      // Hollow drive-in Tire Pitstop with roll-up bay doors, clear interior front walkway & staff side entrance
      const bayCenters = level >= 3 ? [-2.65, 0, 2.65] : level === 2 ? [-1.75, 1.75] : [0];
      const shellW = level >= 3 ? 9.0 : level === 2 ? 7.4 : 5.4;
      const doorW = level >= 3 ? 2.10 : level === 2 ? 2.40 : 2.80;
      const shellD = 5.4;
      const shellZc = -0.65;
      const doorZ = 2.05;
      const doorH = 2.25;
      const doorTopY = 0.10 + doorH;

      // Bay interior concrete pad & painted guides
      addBox(g, shellW - 0.24, 0.08, shellD - 0.24, '#161b24', 0, 0.08, shellZc, { castShadow: false });
      for (const bx of bayCenters) {
        addBox(g, doorW * 0.72, 0.09, 3.0, '#1f2937', bx, 0.08, -0.75, { castShadow: false });
        addBox(g, 1.1, 0.06, 0.14, '#fef08a', bx, 2.91, -0.15, { castShadow: false });
      }
      // Back & right walls
      addBox(g, shellW, 2.95, 0.28, '#262b34', 0, 0.10, -3.21);
      addBox(g, 0.28, 2.95, shellD, '#262b34', shellW * 0.5 - 0.14, 0.10, shellZc);

      // Left wall with dedicated pedestrian staff doorway (gap at z = +0.52 .. +1.95)
      const leftX = -shellW * 0.5 + 0.14;
      addBox(g, 0.28, 2.95, 3.70, '#262b34', leftX, 0.10, -1.35);
      addBox(g, 0.28, 0.78, 1.55, '#262b34', leftX, 2.27, 1.28);
      addBox(g, 0.34, 2.15, 0.12, '#0f172a', leftX, 0.10, 0.54);
      addBox(g, 0.34, 2.15, 0.12, '#0f172a', leftX, 0.10, 1.92);
      addBox(g, 0.58, 0.08, 1.35, '#475569', leftX - 0.32, 0.08, 1.25, { castShadow: false });
      addBox(g, 0.68, 0.14, 1.65, '#f97316', leftX - 0.38, 2.20, 1.25);
      addBox(g, 0.14, 0.14, 0.14, '#10b981', leftX - 0.18, 2.38, 1.25, { castShadow: false });

      // Front lintel, corner piers & rear bay dividers (leaving front interior corridor open)
      addBox(g, shellW, 0.72, 0.34, '#262b34', 0, doorTopY, doorZ);
      addBox(g, 0.42, doorH, 0.34, '#334155', -shellW * 0.5 + 0.21, 0.10, doorZ);
      addBox(g, 0.42, doorH, 0.34, '#334155', shellW * 0.5 - 0.21, 0.10, doorZ);
      for (let i = 0; i < bayCenters.length - 1; i += 1) {
        const divX = (bayCenters[i] + bayCenters[i + 1]) * 0.5;
        addBox(g, 0.34, doorH, 1.9, '#1e2430', divX, 0.10, -2.12);
        addBox(g, 0.34, doorH, 0.34, '#334155', divX, 0.10, doorZ);
      }

      // Animated roll-up garage doors (one per bay)
      const yaw = slotCfg.yaw || 0;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      for (let i = 0; i < bayCenters.length; i += 1) {
        const dx = bayCenters[i];
        const doorPivot = new THREE.Group();
        doorPivot.position.set(dx, doorTopY, doorZ);
        addBox(doorPivot, doorW, doorH, 0.12, '#334155', 0, -doorH, 0, { castShadow: false });
        addBox(doorPivot, doorW, 0.20, 0.14, '#f97316', 0, -doorH, 0, { castShadow: false });
        g.add(doorPivot);
        ctx.garageDoors?.push({
          zoneId: 'tire_center',
          bayIndex: i,
          bayCount: bayCenters.length,
          doorPivot,
          worldX: slotCfg.x + dx * cosY + doorZ * sinY,
          worldZ: slotCfg.z - dx * sinY + doorZ * cosY,
          openAmt: 0
        });
      }

      // Roof slab, orange cornice, giant tire sculpture & stacked tires
      addBox(g, shellW + 0.35, 0.24, shellD + 0.35, '#1e2430', 0, 3.05, shellZc);
      addBox(g, shellW + 0.42, 0.14, shellD + 0.42, '#f97316', 0, 3.29, shellZc);
      const roofWheel = new THREE.Mesh(SHARED_GEOS.UNIT_TORUS_TIRE, getLambertMat('#111827'));
      roofWheel.scale.set(2.1, 2.1, 2.1);
      roofWheel.position.set(shellW * 0.28, 3.92, -0.4);
      roofWheel.castShadow = true;
      g.add(roofWheel);
      const hub = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#f97316'));
      hub.scale.set(0.32, 0.35, 0.32);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(shellW * 0.28, 3.92, -0.4);
      g.add(hub);
      for (let t = 0; t < level + 1; t += 1) {
        const wheel = new THREE.Mesh(SHARED_GEOS.UNIT_TORUS_TIRE, getLambertMat('#0b0d11'));
        wheel.position.set(shellW * 0.5 + 0.42, 0.32 + t * 0.28, -0.9);
        wheel.rotation.x = Math.PI / 2;
        g.add(wheel);
      }
      addSignBoard(g, L('ШИНОМОНТАЖ', 'TIRE PITSTOP'), Math.min(6.4, shellW - 0.4), 0.62, '#14161b', '#f97316', 0, 3.62, doorZ + 0.16, 0, ctx);
      break;
    }

    case 'training_academy': {
      // Автошкола: сине-белый корпус, учебные конусы и настоящий светофор на площадке
      addArchitecturalBlock(g, 4.6, 2.55, 3.1, '#1d4ed8', '#38bdf8', '#e0f2fe', 0, 0.12, -0.75, {
        windowsFront: true,
        windowsSide: true,
        noLamellas: true
      });
      addGlassEntranceDoor(g, 0, 0.12, 0.82, '#e2e8f0', '#38bdf8', 1.25, 1.85);
      if (level >= 2) {
        addArchitecturalBlock(g, 4.0, 1.95, 2.6, '#1e3a8a', '#ffb800', '#bae6fd', 0, 2.88, -0.75, {
          windowsFront: true,
          noLamellas: true
        });
      }
      if (level >= 3) {
        addBox(g, 1.35, 5.2, 1.35, '#0f172a', 2.4, 0.12, -1.05);
        addBox(g, 1.65, 0.95, 1.65, '#38bdf8', 2.4, 5.3, -1.05);
      }
      for (const cxOff of [-1.8, -0.6, 0.6, 1.8]) {
        const cone = new THREE.Mesh(SHARED_GEOS.UNIT_CONE_TRAFFIC, getLambertMat('#f97316'));
        cone.position.set(cxOff, 0.35, 1.55);
        g.add(cone);
      }
      addBox(g, 0.1, 2.2, 0.1, '#334155', -2.6, 0.12, 1.35, { castShadow: false });
      addBox(g, 0.3, 0.85, 0.25, '#0f172a', -2.6, 1.8, 1.35, { castShadow: false });
      addBox(g, 0.16, 0.16, 0.08, '#ef4444', -2.6, 2.42, 1.48, { castShadow: false });
      addBox(g, 0.16, 0.16, 0.08, '#facc15', -2.6, 2.18, 1.48, { castShadow: false });
      addBox(g, 0.16, 0.16, 0.08, '#22c55e', -2.6, 1.94, 1.48, { castShadow: false });
      addSignBoard(g, L('АКАДЕМИЯ', 'PRO ACADEMY'), 4.4, 0.6, '#0f172a', '#38bdf8', 0, level >= 2 ? 5.25 : 3.15, 0.92, 0, ctx);
      break;
    }

    case 'park_hq': {
      // Престижный Офис УК: светло-серый фасад, золотая отделка, белая колоннада и парадная лестница
      addArchitecturalBlock(g, 5.0, 2.7, 3.4, '#334155', '#eab308', '#fef9c3', 0, 0.12, -0.45, {
        windowsFront: true,
        windowsSide: true,
        noLamellas: true
      });
      addGlassEntranceDoor(g, 0, 0.14, 1.28, '#eab308', '#1e293b', 1.4, 2.05);
      addBox(g, 3.6, 0.14, 0.7, '#cbd5e1', 0, 0.1, 1.58, { castShadow: false });
      for (const cxOff of [-1.65, -0.75, 0.75, 1.65]) {
        addBox(g, 0.24, 2.6, 0.24, '#f1f5f9', cxOff, 0.12, 1.52);
      }
      addBox(g, 3.9, 0.26, 0.85, '#1e293b', 0, 2.72, 1.52);
      if (level >= 2) {
        addArchitecturalBlock(g, 4.6, 2.15, 3.0, '#1e293b', '#eab308', '#fef9c3', 0, 3.04, -0.45, {
          windowsFront: true,
          noLamellas: true
        });
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 3.8, 1.95, 2.6, '#0f172a', '#ffb800', '#38bdf8', 0, 5.4, -0.45, {
          windowsFront: true,
          noLamellas: true
        });
        addBox(g, 0.1, 1.8, 0.1, '#cbd5e1', -1.8, 7.55, -0.3);
        addBox(g, 0.7, 0.42, 0.08, '#ffb800', -1.45, 8.9, -0.3);
      }
      addSignBoard(g, L('ОФИС И ЮРИСТЫ', 'HQ & LEGAL'), 4.6, 0.6, '#14161b', '#eab308', 0, level === 1 ? 3.2 : level === 2 ? 5.65 : 7.8, 1.4, 0, ctx);
      break;
    }

    case 'med_station': {
      // Медпункт: белоснежное здание, красный козырёк скорой помощи, объёмный крест и мини-реанимобиль
      addArchitecturalBlock(g, 4.8, 2.6, 3.3, '#f8fafc', '#ef4444', '#7dd3fc', -0.25, 0.12, -0.45, {
        windowsFront: true,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addGlassEntranceDoor(g, -0.25, 0.12, 1.22, '#ef4444', '#dc2626', 1.25, 1.9);
      addBox(g, 0.9, 0.28, 0.16, '#ef4444', -0.25, 2.45, 1.24);
      addBox(g, 0.28, 0.9, 0.16, '#ef4444', -0.25, 2.14, 1.24);
      addBox(g, 1.05, 0.85, 1.9, '#f8fafc', 2.45, 0.14, 0.35);
      addBox(g, 1.08, 0.14, 1.92, '#ef4444', 2.45, 0.56, 0.35, { castShadow: false });
      addBox(g, 0.35, 0.15, 0.22, '#38bdf8', 2.45, 0.99, 0.5, { castShadow: false });
      if (level >= 2) {
        addBox(g, 1.9, 2.45, 2.5, '#e2e8f0', -2.75, 0.12, -0.35);
        addBox(g, 2.4, 0.2, 1.7, '#ef4444', 2.1, 2.25, 0.9);
      }
      if (level >= 3) {
        addArchitecturalBlock(g, 4.2, 1.85, 2.7, '#f1f5f9', '#ef4444', '#38bdf8', -0.25, 2.94, -0.45, {
          windowsFront: true,
          customRoof: true,
          noLamellas: true
        });
      }
      addSignBoard(g, L('МЕДПУНКТ', 'WELLNESS HUB'), 4.4, 0.58, '#ffffff', '#ef4444', -0.2, level >= 3 ? 5.25 : 3.2, 1.25, 0, ctx);
      break;
    }

    case 'towing_depot': {
      // Депо эвакуации с оранжевой полосой боксов, кран-стрелой на 3D-эвакуаторе и мигалкой
      addArchitecturalBlock(g, 5.0, 2.8, 3.6, '#1f2937', '#f59e0b', '#38bdf8', -0.5, 0.12, -0.55, {
        windowsFront: false,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addBox(g, 1.95, 2.2, 0.14, '#0f1218', -1.5, 0.14, 1.26);
      if (level >= 2) addBox(g, 1.95, 2.2, 0.14, '#0f1218', 0.75, 0.14, 1.26);
      addBox(g, 1.12, 0.95, 1.15, '#f59e0b', 2.25, 0.14, 0.25);
      addBox(g, 1.18, 0.35, 2.0, '#334155', 2.25, 0.14, 1.6);
      const boom = addBox(g, 0.22, 0.22, 1.65, '#f59e0b', 2.25, 0.85, 1.2);
      boom.rotation.x = 0.38;
      const towBeacon = new THREE.Group();
      towBeacon.position.set(2.25, 1.16, 0.25);
      addBox(towBeacon, 0.5, 0.18, 0.24, '#ffb800', 0, 0, 0, { castShadow: false });
      g.add(towBeacon);
      ctx.spinningBeacons?.push({ beacon: towBeacon, speed: 3.5 });
      if (level >= 3) addBox(g, 4.6, 0.35, 1.9, '#f59e0b', -0.5, 3.05, 1.2);
      addSignBoard(g, L('ЭВАКУАТОРЫ', 'TOWING DEPOT'), 4.8, 0.62, '#14161b', '#f59e0b', -0.2, 3.45, 1.34, 0, ctx);
      break;
    }

    case 'tractor_garage': {
      // Деревянно-шиферный мехдвор с двускатной кровлей, бочкой ГСМ и мини-трактором
      addArchitecturalBlock(g, 4.6, 2.6, 3.5, '#78553a', '#eab308', '#fde68a', -0.55, 0.12, -0.45, {
        windowsFront: false,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addBox(g, 4.9, 0.45, 2.8, '#5c4033', -0.55, 2.95, -0.45);
      addBox(g, 2.2, 2.1, 0.14, '#3f342b', -0.55, 0.14, 1.32);
      const drum = new THREE.Mesh(SHARED_GEOS.UNIT_CYL_12, getLambertMat('#b45309'));
      drum.scale.set(0.55, 1.75, 0.55);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(2.25, 1.2, -0.55);
      g.add(drum);
      addBox(g, 0.18, 0.85, 1.05, '#44403c', 2.25, 0.12, -0.55);
      addBox(g, 0.95, 0.65, 1.3, '#16a34a', 2.25, 0.22, 0.95);
      addBox(g, 0.72, 0.65, 0.75, '#facc15', 2.25, 0.87, 0.85);
      if (level >= 2) addBox(g, 2.2, 0.18, 3.0, '#78350f', 2.15, 2.5, 0.25);
      if (level >= 3) {
        addArchitecturalBlock(g, 3.6, 1.7, 2.6, '#57534e', '#eab308', '#38bdf8', -0.55, 3.0, -0.45, {
          windowsFront: true,
          customRoof: true,
          noLamellas: true
        });
      }
      addSignBoard(g, L('ПРИГОРОД ГАРАЖ', 'SUBURB GARAGE'), 4.4, 0.58, '#292524', '#facc15', -0.4, level >= 3 ? 5.2 : 3.35, 1.4, 0, ctx);
      break;
    }

    case 'farmers_bazaar': {
      // Краснокирпичная пекарня-ярмарка с полосатым маркизом, печной трубой и прилавками с товаром
      addArchitecturalBlock(g, 5.0, 2.6, 3.1, '#9a3412', '#f59e0b', '#fef08a', 0, 0.12, -0.5, {
        windowsFront: true,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addStripedAwning(g, 0, 2.18, 1.4, 4.8, 1.15, '#dc2626', '#fef08a');
      addGlassEntranceDoor(g, 0, 0.12, 1.06, '#451a03', null, 1.2, 1.85);
      addBox(g, 0.55, 1.7, 0.55, '#592b1d', 1.85, 2.85, -0.9);
      addBox(g, 1.15, 0.55, 0.65, '#92400e', -1.55, 0.12, 1.38);
      addBox(g, 0.35, 0.22, 0.35, '#ef4444', -1.75, 0.67, 1.38, { castShadow: false });
      addBox(g, 0.35, 0.22, 0.35, '#22c55e', -1.35, 0.67, 1.38, { castShadow: false });
      addBox(g, 1.15, 0.55, 0.65, '#b45309', 1.55, 0.12, 1.38);
      addBox(g, 0.65, 0.22, 0.35, '#facc15', 1.55, 0.67, 1.38, { castShadow: false });
      if (level >= 3) {
        addArchitecturalBlock(g, 4.0, 1.75, 2.4, '#7c2d12', '#f59e0b', '#fef08a', 0, 2.98, -0.5, {
          windowsFront: true,
          customRoof: true,
          noLamellas: true
        });
      }
      addSignBoard(g, L('КОФЕ И ПОНЧИКИ', 'DONUT & COFFEE'), 4.6, 0.6, '#451a03', '#fde68a', 0, level >= 3 ? 5.25 : 3.32, 1.2, 0, ctx);
      break;
    }

    case 'station_kiosk': {
      // Вокзальный павильон с синей арочной кровлей, стеклянным залом ожидания и часовой башней
      addArchitecturalBlock(g, 4.8, 2.7, 3.1, '#475569', '#3b82f6', '#bae6fd', -0.5, 0.12, -0.5, {
        windowsFront: true,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addBox(g, 4.6, 0.25, 1.4, '#1d4ed8', -0.5, 2.25, 1.35);
      addGlassEntranceDoor(g, -0.5, 0.12, 1.06, '#60a5fa', null, 1.35, 1.9);
      const towerH = level === 1 ? 4.8 : level === 2 ? 5.8 : 6.8;
      addBox(g, 1.45, towerH, 1.45, '#334155', 2.0, 0.12, -0.45);
      addBox(g, 1.72, 0.45, 1.72, '#1e3a8a', 2.0, towerH + 0.12, -0.45);
      addSignBoard(g, '12:00', 1.1, 0.55, '#f8fafc', '#0f172a', 2.0, towerH - 0.55, 0.32, 0, ctx);
      addSignBoard(g, L('КИОСК МЕТРО', 'METRO KIOSK'), 4.4, 0.6, '#0f172a', '#60a5fa', -0.5, 3.3, 1.18, 0, ctx);
      break;
    }

    case 'business_lounge': {
      // Деловой конгресс-центр с латунными пилястрами, красной ковровой дорожкой и VIP-козырьком
      addArchitecturalBlock(g, 5.4, 3.0, 3.6, '#111827', '#f59e0b', '#38bdf8', 0, 0.12, -0.45, {
        windowsFront: true,
        windowsSide: true
      });
      addBox(g, 1.35, 0.04, 1.9, '#b91c1c', 0, 0.12, 1.95, { castShadow: false });
      addGlassEntranceDoor(g, 0, 0.14, 1.36, '#f59e0b', '#b45309', 1.5, 2.15);
      addBox(g, 3.6, 0.24, 1.5, '#b45309', 0, 2.45, 1.75);
      addBox(g, 0.2, 2.35, 0.2, '#fbbf24', -1.5, 0.12, 2.3);
      addBox(g, 0.2, 2.35, 0.2, '#fbbf24', 1.5, 0.12, 2.3);
      if (level >= 2) {
        addArchitecturalBlock(g, 4.6, 2.1, 2.9, '#0f172a', '#f59e0b', '#67e8f9', 0, 3.38, -0.45, {
          windowsFront: true
        });
      }
      addSignBoard(g, L('VIP ЛАУНЖ', 'VIP LOUNGE'), 4.8, 0.62, '#0f172a', '#fbbf24', 0, level >= 2 ? 5.95 : 3.6, 1.5, 0, ctx);
      break;
    }

    case 'heli_vip_pad': {
      const deckFloors = level >= 2 ? 2 : 1;
      for (let f = 0; f < deckFloors; f += 1) {
        addArchitecturalBlock(g, 5.2 - f * 0.3, 2.15, 3.8 - f * 0.2, '#e2e8f0', '#06b6d4', '#22d3ee', 0, 0.12 + f * 2.4, -0.3, {
          windowsFront: true,
          windowsSide: true,
          customRoof: true,
          noLamellas: true
        });
      }
      addGlassEntranceDoor(g, 0, 0.12, 1.62, '#06b6d4', '#0891b2', 1.4, 1.95);
      const padY = 0.2 + deckFloors * 2.4;
      const padW = level >= 3 ? 7.6 : level >= 2 ? 6.8 : 5.6;
      addBox(g, padW, 0.26, 4.6, '#1e293b', 0, padY, -0.3);
      addBox(g, padW + 0.2, 0.09, 4.8, '#06b6d4', 0, padY + 0.26, -0.3, { castShadow: false });
      for (const [lx, lz] of [[-padW * 0.45, -2.3], [padW * 0.45, -2.3], [-padW * 0.45, 1.7], [padW * 0.45, 1.7]]) {
        addBox(g, 0.24, 0.16, 0.24, '#facc15', lx, padY + 0.35, lz, { castShadow: false });
      }
      addGroundPlane(g, 0.32, 1.9, '#ffb800', -0.7, padY + 0.36, -0.3);
      addGroundPlane(g, 0.32, 1.9, '#ffb800', 0.7, padY + 0.36, -0.3);
      addGroundPlane(g, 1.4, 0.32, '#ffb800', 0, padY + 0.36, -0.3);

      addSignBoard(g, L('VIP ВЕРТОДРОМ', 'VIP HELIPAD • SKY TAXI'), 5.0, 0.62, '#090d16', '#22d3ee', 0, padY - 0.35, 2.0, 0, ctx);
      break;
    }

    case 'inflatable_fuel':
    case 'inflatable_shop':
    case 'inflatable_cafe': {
      addBox(g, 2.6, 0.1, 2.6, '#1e293b', 0, 0, 0, { castShadow: false });
      addBox(g, 2.75, 0.06, 2.75, '#475569', 0, 0, 0, { castShadow: false });
      for (const [bx, bz] of [[-1.12, -1.12], [1.12, -1.12], [-1.12, 1.12], [1.12, 1.12]]) {
        addBox(g, 0.14, 0.48, 0.14, '#ffb800', bx, 0.06, bz, { castShadow: false });
      }
      const signText =
        zoneId === 'inflatable_fuel'
          ? L('АЗС И EV →', 'GAS & EV →')
          : zoneId === 'inflatable_shop'
            ? L('МАРКЕТ • ЕДА', 'MART • FOOD')
            : L('КАФЕ • ТАКСИ', 'DINER • TAXI');
      addBox(g, 2.2, 0.14, 0.55, cfg.themeColor, 0, 0.12, 0.9, { castShadow: false });
      addSignBoard(g, signText, 2.35, 0.52, '#0f172a', cfg.themeColor, 0, 1.05, 0.95, 0, ctx);
      if (level >= 2) {
        addBox(g, 0.35, 0.22, 0.35, '#0f172a', -0.95, 0.12, 0.9);
        addBox(g, 0.35, 0.22, 0.35, '#0f172a', 0.95, 0.12, 0.9);
        addBox(g, 0.24, 0.12, 0.24, '#fef9c3', -0.95, 0.34, 0.9, { castShadow: false });
        addBox(g, 0.24, 0.12, 0.24, '#fef9c3', 0.95, 0.34, 0.9, { castShadow: false });
      }
      const tmVar = zoneId === 'inflatable_fuel' ? 'a' : zoneId === 'inflatable_shop' ? 'b' : 'c';
      const figScale = level === 1 ? 0.95 : level === 2 ? 1.12 : 1.18;
      if (level >= 3) {
        buildInflatableFigureMesh(g, -0.52, -0.25, cfg.themeColor, cfg.accentColor, figScale, ctx, tmVar);
        buildInflatableFigureMesh(g, 0.58, -0.25, cfg.accentColor, cfg.themeColor, 0.92, ctx, tmVar === 'a' ? 'c' : 'a');
      } else {
        buildInflatableFigureMesh(g, 0, -0.2, cfg.themeColor, cfg.accentColor, figScale, ctx, tmVar);
      }
      break;
    }

    case 'eco_glamping': {
      // Деревянный альпийский A-фрейм домик, 2 гео-купола, кострище и сосны
      addBox(g, 3.6, 0.18, 3.4, '#78350f', -1.2, 0.1, -0.65);
      addBox(g, 3.0, 2.1, 2.8, '#92400e', -1.2, 0.28, -0.75);
      const rLeft = addBox(g, 2.2, 0.18, 3.2, '#14532d', -2.0, 2.2, -0.75);
      rLeft.rotation.z = 0.62;
      const rRight = addBox(g, 2.2, 0.18, 3.2, '#14532d', -0.4, 2.2, -0.75);
      rRight.rotation.z = -0.62;
      addBox(g, 1.35, 1.15, 0.12, '#fef08a', -1.2, 0.65, 0.68, { castShadow: false });
      for (const [dx, dz, hex] of [[2.0, -1.0, '#fef3c7'], [2.0, 0.85, '#34d399']]) {
        const dome = new THREE.Mesh(SHARED_GEOS.UNIT_ICO, getLambertMat(hex));
        dome.scale.set(0.95, 0.85, 0.95);
        dome.position.set(dx, 0.75, dz);
        dome.castShadow = true;
        g.add(dome);
      }
      addBox(g, 0.85, 0.14, 0.85, '#64748b', -1.2, 0.12, 1.55, { castShadow: false });
      addBox(g, 0.38, 0.28, 0.38, '#f97316', -1.2, 0.26, 1.55, { castShadow: false });
      for (const [px, pz] of [[-3.15, -1.8], [3.15, -1.9]]) {
        addBox(g, 0.24, 1.1, 0.24, '#5c4033', px, 0.1, pz, { castShadow: false });
        const pine = new THREE.Mesh(SHARED_GEOS.UNIT_CONE_TRAFFIC, getLambertMat('#15803d'));
        pine.scale.set(4.6, 3.6, 4.6);
        pine.position.set(px, 2.0, pz);
        g.add(pine);
      }
      addSignBoard(g, L('ПЛЯЖ КАБАНА', 'BEACH CABANA'), 4.2, 0.58, '#052e16', '#4ade80', -0.2, 3.45, 1.0, 0, ctx);
      break;
    }

    case 'cargo_hub': {
      // Пром-склад с пилообразной крышей, разноцветными морскими контейнерами, козловым краном и погрузчиком
      addArchitecturalBlock(g, 5.4, 2.6, 3.1, '#334155', '#f59e0b', '#38bdf8', 0, 0.12, -0.75, {
        windowsFront: true,
        customRoof: true,
        noLamellas: true
      });
      for (const sx of [-1.6, 0, 1.6]) {
        const saw = addBox(g, 1.5, 0.55, 2.9, '#475569', sx, 2.95, -0.75);
        saw.rotation.z = -0.28;
      }
      addBox(g, 2.1, 1.05, 1.0, '#dc2626', -1.7, 0.12, 1.25);
      addBox(g, 2.1, 1.05, 1.0, '#0284c7', 1.7, 0.12, 1.25);
      if (level >= 2) {
        addBox(g, 2.0, 1.0, 0.95, '#f59e0b', -1.7, 1.17, 1.25);
        addBox(g, 0.34, 4.1, 0.34, '#f59e0b', -2.6, 0.12, 1.25);
        addBox(g, 0.34, 4.1, 0.34, '#f59e0b', 2.6, 0.12, 1.25);
        addBox(g, 5.8, 0.45, 0.65, '#f59e0b', 0, 4.2, 1.25);
        addBox(g, 0.55, 0.5, 0.5, '#1e293b', 0.4, 3.7, 1.25, { castShadow: false });
      }
      addBox(g, 0.68, 0.72, 0.85, '#eab308', 0, 0.14, 1.35);
      addBox(g, 0.12, 1.05, 0.45, '#0f172a', 0, 0.14, 1.9, { castShadow: false });
      addSignBoard(g, L('КАРГО ХАБ', 'CARGO HUB'), 4.4, 0.6, '#11161f', '#fbbf24', 0, 3.6, 0.92, 0, ctx);
      break;
    }

    case 'resort_pier': {
      // Средиземноморский курортный павильон: белоснежные стены, бирюзовый маркиз, деревянный настил и полосатый маяк
      addBox(g, 6.2, 0.16, 4.2, '#b45309', 0, 0.1, -0.25);
      addArchitecturalBlock(g, 4.4, 2.55, 3.1, '#ffffff', '#06b6d4', '#38bdf8', -0.75, 0.26, -0.45, {
        windowsFront: true,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addStripedAwning(g, -0.75, 2.25, 1.4, 4.2, 1.05, '#0284c7', '#f8fafc');
      addGlassEntranceDoor(g, -0.75, 0.26, 1.12, '#06b6d4', null, 1.25, 1.85);
      const lhH = 3.2 + level * 0.75;
      addBox(g, 0.95, lhH, 0.95, '#ffffff', 2.35, 0.26, -0.2);
      addBox(g, 0.98, 0.55, 0.98, '#ef4444', 2.35, 1.15, -0.2, { castShadow: false });
      addBox(g, 0.98, 0.55, 0.98, '#ef4444', 2.35, 2.35, -0.2, { castShadow: false });
      const lhBeacon = new THREE.Group();
      lhBeacon.position.set(2.35, lhH + 0.48, -0.2);
      addBox(lhBeacon, 0.78, 0.42, 0.48, '#fef08a', 0, 0, 0, { castShadow: false });
      g.add(lhBeacon);
      ctx.spinningBeacons?.push({ beacon: lhBeacon, speed: 2.2 });
      addBox(g, 0.18, 1.5, 0.18, '#7c4a2d', 2.55, 0.26, 1.45, { castShadow: false });
      addBox(g, 1.2, 0.16, 0.35, '#16a34a', 2.55, 1.75, 1.45, { castShadow: false, ry: 0.5 });
      addBox(g, 1.2, 0.16, 0.35, '#16a34a', 2.55, 1.75, 1.45, { castShadow: false, ry: -0.9 });
      addSignBoard(g, L('ПИРС МАРИНА', 'MARINA PIER'), 4.2, 0.58, '#082f49', '#22d3ee', -0.55, 3.45, 1.22, 0, ctx);
      break;
    }

    case 'aero_express': {
      // Футуристичный аэро-терминал «крыло чайки», диспетчерская вышка КДП и скульптура самолёта на пилоне
      const h = 2.6 + level * 0.7;
      addArchitecturalBlock(g, 4.8, h, 3.2, '#f1f5f9', '#0284c7', '#38bdf8', -0.6, 0.12, -0.5, {
        windowsFront: true,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addGlassEntranceDoor(g, -0.6, 0.12, 1.12, '#0284c7', '#38bdf8', 1.55, 2.05);
      const wingRoofL = addBox(g, 3.2, 0.2, 4.0, '#ffffff', -2.0, h + 0.55, -0.35);
      wingRoofL.rotation.z = -0.18;
      const wingRoofR = addBox(g, 3.2, 0.2, 4.0, '#ffffff', 0.8, h + 0.55, -0.35);
      wingRoofR.rotation.z = 0.18;
      addBox(g, 0.95, h + 2.4, 0.95, '#334155', 2.45, 0.12, -0.6);
      addBox(g, 1.45, 0.72, 1.45, '#38bdf8', 2.45, h + 2.45, -0.6, { castShadow: false });
      const atcRadar = new THREE.Group();
      atcRadar.position.set(2.45, h + 3.45, -0.6);
      addBox(atcRadar, 1.15, 0.35, 0.14, '#ffb800', 0, 0, 0);
      g.add(atcRadar);
      ctx.radarDishes?.push(atcRadar);
      addBox(g, 0.2, 1.55, 0.2, '#64748b', -2.75, 0.12, 1.55);
      addBox(g, 0.35, 0.32, 1.65, '#f8fafc', -2.75, 1.62, 1.55, { castShadow: false });
      addBox(g, 1.75, 0.09, 0.45, '#0284c7', -2.75, 1.68, 1.45, { castShadow: false });
      addSignBoard(g, L('АЭРО VIP', 'AERO VIP'), 4.6, 0.62, '#090d16', '#38bdf8', -0.5, h + 0.35, 1.3, 0, ctx);
      break;
    }

    case 'street_bistro': {
      // Тёплое кирпично-терракотовое уличное бистро: полосатый маркиз, летние столики с зонтами и меню-штендер
      addArchitecturalBlock(g, 4.4, 2.45, 3.0, '#9a3412', '#fbbf24', '#fef08a', -0.85, 0.12, -0.55, {
        windowsFront: true,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addStripedAwning(g, -0.85, 2.15, 1.25, 4.2, 1.05, '#dc2626', '#fef3c7');
      addGlassEntranceDoor(g, -0.85, 0.12, 0.96, '#78350f', null, 1.25, 1.85);
      addBox(g, 2.35, 0.16, 3.4, '#78350f', 2.05, 0.1, -0.2);
      addOutdoorTableSet(g, 2.05, 0.26, -0.95, '#ef4444');
      addOutdoorTableSet(g, 2.05, 0.26, 0.65, '#f59e0b');
      addBox(g, 0.55, 0.85, 0.12, '#0f172a', -2.35, 0.12, 1.55, { castShadow: false });
      addBox(g, 0.42, 0.55, 0.14, '#fef08a', -2.35, 0.35, 1.57, { castShadow: false });
      addBox(g, 0.42, 1.2, 0.42, '#475569', -2.2, 2.75, -1.0);
      if (level >= 2) {
        addArchitecturalBlock(g, 3.8, 1.75, 2.5, '#7c2d12', '#fbbf24', '#fde68a', -0.85, 2.75, -0.55, {
          windowsFront: true,
          customRoof: true,
          noLamellas: true
        });
      }
      addSignBoard(g, L('БУРГЕР 24', 'BURGER 24'), 4.2, 0.58, '#451a03', '#fbbf24', -0.7, level >= 2 ? 4.92 : 3.12, 1.15, 0, ctx);
      break;
    }

    case 'street_boutique': {
      // Стильный светлый ТЦ-бутик с витриной манекенов, розово-золотыми акцентами и стеклянным куполом на крыше
      const fl = level >= 2 ? 2 : 1;
      addArchitecturalBlock(g, 5.2, fl * 2.25, 3.3, '#f1f5f9', '#ec4899', '#312e81', 0, 0.12, -0.45, {
        windowsFront: true,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      addGlassEntranceDoor(g, 0, 0.12, 1.22, '#f472b6', '#be185d', 1.45, 2.0);
      for (const vx of [-1.75, 1.75]) {
        addBox(g, 1.2, 1.55, 0.36, '#312e81', vx, 0.35, 1.32, { castShadow: false });
        addBox(g, 0.32, 0.95, 0.25, '#f9a8d4', vx, 0.48, 1.38, { castShadow: false });
      }
      const roofY = 0.36 + fl * 2.25;
      addBox(g, 2.8, 0.55, 1.9, '#38bdf8', 0, roofY + 0.12, -0.45, { castShadow: false });
      addBox(g, 0.22, 1.5, 0.48, '#ec4899', -2.75, 1.2, 0.65, { castShadow: false });
      addSignBoard(g, L('ПЛАЗА ШОП', 'PLAZA SHOP'), 4.4, 0.6, '#500724', '#f9a8d4', 0, roofY + 0.72, 1.32, 0, ctx);
      break;
    }

    case 'ev_supercharger': {
      // Ультрасовременный EV Supercharger Hub с наклонным солнечным крылом, светящимися стойками и батарейным блоком
      addBox(g, 5.8, 0.14, 3.9, '#0f172a', 0, 0.1, -0.15, { castShadow: false });
      addGroundPlane(g, 5.2, 0.14, '#10b981', 0, 0.25, 1.55);
      const count = level + 1;
      for (let c = 0; c < count; c += 1) {
        const cx = -1.8 + c * (3.6 / Math.max(1, count - 1));
        addBox(g, 0.46, 1.85, 0.42, '#f8fafc', cx, 0.18, -0.4);
        addBox(g, 0.5, 0.36, 0.46, '#10b981', cx, 1.55, -0.4, { castShadow: false });
        addBox(g, 0.14, 0.8, 0.08, '#22d3ee', cx, 0.7, -0.17, { castShadow: false });
        addGroundPlane(g, 1.1, 1.65, '#065f46', cx, 0.25, 0.65);
      }
      const wing = addBox(g, 5.6, 0.2, 3.4, '#1e293b', 0, 3.25, -0.2);
      wing.rotation.x = -0.14;
      const pv = addBox(g, 5.2, 0.08, 2.9, '#0284c7', 0, 3.38, -0.2, { castShadow: false });
      pv.rotation.x = -0.14;
      addBox(g, 0.28, 3.05, 0.28, '#e2e8f0', -2.35, 0.18, -1.25);
      addBox(g, 0.28, 3.05, 0.28, '#e2e8f0', 2.35, 0.18, -1.25);
      addBox(g, 1.15, 1.6, 0.95, '#e2e8f0', -2.85, 0.18, -1.55);
      addSignBoard(g, L('EV ЗАРЯДКА 24/7', 'EV SUPER 24/7'), 4.6, 0.58, '#052e16', '#34d399', 0, 3.9, 1.45, 0, ctx);
      break;
    }

    case 'vip_auto_spa': {
      // Элитный Детейлинг-SPA: чёрный хай-тек павильон со светящимися неоновыми арками боксов
      addArchitecturalBlock(g, 5.5, 2.75, 3.6, '#090d16', '#22d3ee', '#a5f3fc', 0, 0.12, -0.5, {
        windowsFront: false,
        windowsSide: true,
        customRoof: true,
        noLamellas: true
      });
      for (const dx of [-1.45, 1.45]) {
        addBox(g, 1.85, 2.15, 0.14, '#0f172a', dx, 0.14, 1.32);
        addBox(g, 2.02, 0.16, 0.24, '#22d3ee', dx, 2.32, 1.34, { castShadow: false });
        addBox(g, 0.14, 2.18, 0.24, '#22d3ee', dx - 0.94, 0.14, 1.34, { castShadow: false });
        addBox(g, 0.14, 2.18, 0.24, '#22d3ee', dx + 0.94, 0.14, 1.34, { castShadow: false });
      }
      addBox(g, 5.8, 0.22, 3.9, '#cbd5e1', 0, 2.98, -0.5);
      if (level >= 2) addBox(g, 5.9, 0.12, 4.0, '#22d3ee', 0, 3.22, -0.5, { castShadow: false });
      addSignBoard(g, L('VIP ДЕТЕЙЛИНГ', 'VIP AUTO SPA'), 4.8, 0.6, '#090d16', '#22d3ee', 0, 3.65, 1.45, 0, ctx);
      break;
    }

    case 'city_billboard_hub': {
      // Двухэкранный цифровой мегабилборд на ферме с техпавильоном у подножия
      const th = 3.2 + level * 0.95;
      addBox(g, 3.0, 1.45, 2.2, '#1e293b', 0, 0.12, -0.75);
      addBox(g, 1.35, th, 1.35, '#0f172a', 0, 0.12, -0.3);
      addBox(g, 5.3, 2.4, 0.42, '#090d16', 0, th - 0.65, 0.55);
      addBox(g, 2.4, 2.05, 0.12, '#38bdf8', -1.25, th - 0.5, 0.78, { castShadow: false });
      addBox(g, 2.4, 2.05, 0.12, '#f472b6', 1.25, th - 0.5, 0.78, { castShadow: false });
      addBox(g, 5.5, 0.12, 0.65, '#475569', 0, th - 0.85, 0.85, { castShadow: false });
      addSignBoard(g, L('СИТИ МЕДИА', 'CITY MEDIA'), 4.6, 0.72, '#0f172a', '#ffb800', 0, th + 1.85, 0.55, 0, ctx);
      break;
    }

    default: {
      addArchitecturalBlock(g, 5.0, 2.7, 3.4, '#334155', '#ffb800', '#38bdf8', 0, 0.12, -0.4, { windowsFront: true });
      addGlassEntranceDoor(g, 0, 0.12, 1.32, '#ffb800', '#1e293b', 1.3, 1.9);
      addSignBoard(g, title, 4.4, 0.6, '#14161b', '#ffb800', 0, 3.38, 1.45, 0, ctx);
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
  spinningWashBrushes.length = 0;
  const { isFuelerAvail, isWasherAvail, isMechAvail } = activeCheckers;
  const cityCfg = getCurrentCityConfig();
  const tier = cityCfg.tier || 1;

  // 1. ПАРКОВОЧНЫЙ ТЕРМИНАЛ
  const dCanopy = getCoreDelta('parking_canopy', cityCfg);
  const canopyLvl = Math.max(1, state.zones.parking_canopy?.level || 1);
  const palCanopy = getVisualTierPalette(tier, canopyLvl);
  const baysCount = CONFIG.ZONES.parking_canopy.baysByLevel[canopyLvl] || 3;
  const frontSpanW = canopyLvl === 1 ? 9.6 : canopyLvl <= 3 ? 17.8 : 21.4;
  const frontCenterX = canopyLvl === 1 ? -4.0 : 0.0;
  const frontPillarXs =
    canopyLvl === 1
      ? [-8.4, -5.5, -2.5, 0.5]
      : canopyLvl <= 3
        ? [-8.4, -2.8, 2.8, 8.4]
        : [-10.2, -5.1, 0.0, 5.1, 10.2];

  const canopyGrp = new THREE.Group();
  canopyGrp.position.set(dCanopy.dx, 0, dCanopy.dz);
  const canopyTier = canopyLvl === 1 ? 1 : canopyLvl <= 3 ? 2 : 3;
  const glbCanopy = cloneBuildingGlb('parking_canopy', { tier: canopyTier, preserveWorldOrigin: true });
  if (glbCanopy) {
    canopyGrp.add(glbCanopy.root);
    // Flush onto real front fascia of parking_canopy deck (no floating gap!)
    addSignBoard(canopyGrp, L(`ТЕРМИНАЛ · ${baysCount} МЕСТ`, `TAXI TERMINAL · ${baysCount} BAYS`), Math.min(12.2, Math.max(6.2, frontSpanW * 0.72)), 0.60, '#14161b', palCanopy.isWorn ? '#e5b84b' : '#ffb800', frontCenterX, 3.96, 2.08, 0, { ...ctx, attachDepth: 0.42 });
  } else {
  const colHex = palCanopy.style === 'london_brick' ? '#7c3f2c' : (palCanopy.style === 'tokyo_neon' || palCanopy.style === 'dubai_lux') ? '#e2e8f0' : palCanopy.trim;
  for (const px of frontPillarXs) {
    addBox(canopyGrp, 0.36, 3.55, 0.36, colHex, px, 0.08, -2.4);
    addBox(canopyGrp, 0.46, 0.55, 0.46, palCanopy.isWorn ? palCanopy.rust : palCanopy.accent, px, 0.1, -2.4);
    addBox(canopyGrp, 0.24, 0.28, 4.4, colHex, px, 3.4, -0.35);
  }
  addBox(canopyGrp, frontSpanW, 0.44, 4.7, palCanopy.style === 'dubai_lux' ? '#f8fafc' : palCanopy.roof, frontCenterX, 3.58, -0.3);
  addBox(canopyGrp, frontSpanW + 0.18, 0.16, 4.8, palCanopy.isWorn ? palCanopy.rust : palCanopy.accent, frontCenterX, 4.02, -0.3);
  if (palCanopy.style === 'london_brick') {
    addBox(canopyGrp, frontSpanW * 0.92, 0.36, 2.8, palCanopy.gableHex, frontCenterX, 4.18, -0.3);
  } else if (palCanopy.style === 'miami_deco') {
    addBox(canopyGrp, frontSpanW + 0.22, 0.28, 4.86, '#14b8a6', frontCenterX, 4.16, -0.3);
  } else if (palCanopy.style === 'tokyo_neon' || palCanopy.style === 'dubai_lux') {
    addBox(canopyGrp, frontSpanW + 0.26, 0.08, 4.92, '#22d3ee', frontCenterX, 4.24, -0.3, { castShadow: false });
  } else if (palCanopy.isWorn) {
    addBox(canopyGrp, 2.4, 0.06, 1.8, palCanopy.rust, frontCenterX - 1.6, 4.18, -0.4, { castShadow: false });
    addBox(canopyGrp, 1.6, 0.06, 1.2, '#474440', frontCenterX + 1.8, 4.18, 0.2, { castShadow: false });
  }
  addSignBoard(
    canopyGrp,
    L(`ТЕРМИНАЛ · ${baysCount} МЕСТ`, `TAXI TERMINAL · ${baysCount} BAYS`),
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
  }
  registerPickBox(
    canopyGrp,
    pickTargets,
    {
      kind: 'building',
      zoneId: 'parking_canopy',
      title: L(CONFIG.ZONES.parking_canopy.ru, CONFIG.ZONES.parking_canopy.en),
      sub: L(`Ур. ${canopyLvl}/4 · ${state.cars.length}/${baysCount} мест`, `Lvl ${canopyLvl}/4 · ${state.cars.length}/${baysCount} bays`),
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
  addBox(fuelGrp, 10.2, 0.075, 10.6, activeBuildPalette.isWorn ? '#3f4550' : '#3a414c', -19.5, 0.005, -6.35, { castShadow: false });
  const glbFuel = cloneBuildingGlb('fuel_station', { tier: Math.min(3, fuelLvl), preserveWorldOrigin: true });
  if (glbFuel) {
    glbFuel.root.position.set(-19.5, 0, -6.0);
    fuelGrp.add(glbFuel.root);
    addSignBoard(fuelGrp, L('АЗС И EV', 'GAS & EV'), fuelLvl >= 2 ? 6.8 : 3.2, 0.58, '#14161b', '#10b981', fuelLvl >= 2 ? -18.4 : -22.8, fuelLvl >= 2 ? 4.10 : 2.75, fuelLvl >= 2 ? -1.78 : -4.45, 0, { ...ctx, attachDepth: 0.42 });
  } else {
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
    { windowsFront: true, windowsSide: true, useCityWall: true }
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
    // Warm under-canopy LED strips
    addBox(fuelGrp, 7.6, 0.05, 0.26, '#fef9c3', -18.4, 3.69, -4.2, { castShadow: false });
    addBox(fuelGrp, 7.6, 0.05, 0.26, '#fef9c3', -18.4, 3.69, -5.6, { castShadow: false });
    addSignBoard(fuelGrp, L('АЗС И EV', 'GAS & EV'), 7.2, 0.68, '#14161b', '#10b981', -18.4, 4.24, -1.75, 0, ctx);
  } else {
    addBox(fuelGrp, 0.2, 2.9, 0.2, activeBuildPalette.trim, -20.8, 0.1, -1.6);
    addSignBoard(fuelGrp, L('АЗС И EV', 'GAS & EV'), 3.6, 0.6, '#14161b', '#10b981', -19.2, 3.0, -1.55, 0, ctx);
  }
  // Roadside price totem pylon
  addBox(fuelGrp, 0.72, 3.8, 0.30, '#1e293b', -14.2, 0.1, -1.4);
  addBox(fuelGrp, 0.56, 0.9, 0.34, '#10b981', -14.2, 2.6, -1.4, { castShadow: false });
  addBox(fuelGrp, 0.56, 0.5, 0.34, '#ffb800', -14.2, 1.9, -1.4, { castShadow: false });
  if (fuelLvl >= 3) {
    addGroundPlane(fuelGrp, 2.4, 3.2, '#065f46', -19.8, 0.13, -7.8);
    addBox(fuelGrp, 0.6, 1.85, 0.5, '#10b981', -21.4, 0.12, -7.8);
    addBox(fuelGrp, 0.9, 5.2, 0.55, '#14161b', -14.8, 0.1, -1.2);
  }
  }
  if (state.zones.fuel_station?.isBroken && !state.zones.fuel_station?.isConstructing) {
    addBox(fuelGrp, 0.7, 0.8, 0.7, '#ef4444', -18.0, 0.12, -0.6);
  }

  registerPickBox(
    fuelGrp,
    pickTargets,
    {
      kind: 'building',
      zoneId: 'fuel_station',
      title: L(CONFIG.ZONES.fuel_station.ru, CONFIG.ZONES.fuel_station.en),
      sub: L(`Ур. ${fuelLvl}/3`, `Lvl ${fuelLvl}/3`),
      bounds: { cx: -19.5 + dFuel.dx, cz: -6.0 + dFuel.dz, w: 10.4, d: 12.4 }
    },
    10.2,
    4.6,
    12.2,
    -19.5,
    -6.0
  );
  parent.add(fuelGrp);

  // 3. DETAILING CAR WASH
  const dWash = getCoreDelta('car_wash', cityCfg);
  const washLvl = Math.max(1, state.zones.car_wash?.level || 1);
  activeBuildPalette = getVisualTierPalette(tier, washLvl);
  const washGrp = new THREE.Group();
  washGrp.position.set(dWash.dx, 0, dWash.dz);
  addBox(washGrp, 9.2, 0.075, 7.2, activeBuildPalette.isWorn ? '#3f4550' : '#3a414c', 19.5, 0.005, 0.8, { castShadow: false });
  const glbWash = cloneBuildingGlb('car_wash', { tier: Math.min(3, washLvl), preserveWorldOrigin: true });
  if (glbWash) {
    glbWash.root.position.set(18.1, 0, 1.0);
    washGrp.add(glbWash.root);
    for (const br of glbWash.brushes || []) spinningWashBrushes.push(br);
    addSignBoard(washGrp, washLvl >= 3 ? L('ДВОЙНАЯ МОЙКА', 'TWIN AQUA WASH') : washLvl >= 2 ? L('АКВА-ТУННЕЛЬ', 'AQUA TUNNEL') : L('АВТОМОЙКА', 'CAR WASH'), washLvl >= 3 ? 6.2 : 4.0, 0.58, '#14161b', '#38bdf8', 18.1, washLvl >= 2 ? 3.82 : 3.45, washLvl >= 2 ? 4.18 : 1.24, 0, { ...ctx, attachDepth: 0.42 });
  } else {
  if (washLvl === 1) {
    addBox(washGrp, 0.28, 3.1, 0.28, activeBuildPalette.trim, 16.4, 0.1, 1.0);
    addBox(washGrp, 0.28, 3.1, 0.28, activeBuildPalette.trim, 19.8, 0.1, 1.0);
    addBox(washGrp, 3.8, 0.34, 0.42, activeBuildPalette.glass, 18.1, 3.15, 1.0);
    addArchitecturalBlock(washGrp, 2.2, 2.4, 3.2, '#1e2430', '#38bdf8', '#93c5fd', 21.8, 0.1, 1.0, { windowsFront: true, useCityWall: true });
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
    // Overhead spray rails mounted at ceiling height so cars & washers pass cleanly without clipping
    addBox(washGrp, 0.16, 0.14, 4.4, '#0ea5e9', tunX - tunW * 0.26, 3.24, 1.0, { castShadow: false });
    addBox(washGrp, 0.16, 0.14, 4.4, '#0ea5e9', tunX + tunW * 0.26, 3.24, 1.0, { castShadow: false });
    addSignBoard(washGrp, washLvl >= 3 ? L('ДВОЙНАЯ МОЙКА', 'TWIN AQUA WASH') : L('АКВА-ТУННЕЛЬ', 'AQUA TUNNEL'), Math.max(4.8, tunW), 0.66, '#14161b', '#38bdf8', tunX, 3.98, 4.24, 0, ctx);
  }
  // Animated rotating blue detailing brushes mounted cleanly clear of pillars and center lane
  for (const bx of [16.95, 19.25]) {
    const brush = new THREE.Group();
    brush.position.set(bx, 1.4, 1.0);
    const cyl = new THREE.Mesh(SHARED_GEOS.UNIT_CYL, getLambertMat('#0284c7'));
    cyl.scale.set(0.30, 2.1, 0.30);
    brush.add(cyl);
    addBox(brush, 0.74, 1.85, 0.10, '#38bdf8', 0, -0.92, 0, { castShadow: false });
    addBox(brush, 0.10, 1.85, 0.74, '#7dd3fc', 0, -0.92, 0, { castShadow: false });
    washGrp.add(brush);
    spinningWashBrushes.push(brush);
  }
  }
  if (state.zones.car_wash?.isBroken && !state.zones.car_wash?.isConstructing) {
    addBox(washGrp, 0.7, 0.8, 0.7, '#ef4444', 18.1, 0.12, 4.2);
  }

  registerPickBox(
    washGrp,
    pickTargets,
    {
      kind: 'building',
      zoneId: 'car_wash',
      title: L(CONFIG.ZONES.car_wash.ru, CONFIG.ZONES.car_wash.en),
      sub: L(`Ур. ${washLvl}/3`, `Lvl ${washLvl}/3`),
      bounds: { cx: 19.5 + dWash.dx, cz: 1.0 + dWash.dz, w: 9.4, d: 8.2 }
    },
    9.2,
    4.5,
    8.0,
    19.5,
    1.0
  );
  parent.add(washGrp);

  // 4. AUTO SERVICE SHOP
  const dWs = getCoreDelta('workshop', cityCfg);
  const wsLvl = Math.max(1, state.zones.workshop?.level || 1);
  activeBuildPalette = getVisualTierPalette(tier, wsLvl);
  const wsGrp = new THREE.Group();
  wsGrp.position.set(dWs.dx, 0, dWs.dz);
  addBox(wsGrp, 10.2, 0.075, 7.4, activeBuildPalette.isWorn ? '#3f4550' : '#3a414c', 18.5, 0.005, -10.9, { castShadow: false });
  const glbWs = cloneBuildingGlb('workshop', { tier: Math.min(3, wsLvl), preserveWorldOrigin: true });
  if (glbWs) {
    glbWs.root.position.set(18.5, 0, -10.5);
    wsGrp.add(glbWs.root);
    addSignBoard(wsGrp, wsLvl === 1 ? L('АВТОСЕРВИС', 'AUTO SHOP') : L('ТЕХЦЕНТР ПАРКА', 'FLEET TECH CENTER'), wsLvl === 1 ? 3.8 : 7.0, 0.58, '#14161b', '#ffb800', wsLvl === 1 ? 17.3 : 18.5, wsLvl >= 3 ? 5.95 : wsLvl >= 2 ? 3.90 : 3.16, wsLvl === 1 ? -10.22 : -7.42, 0, { ...ctx, attachDepth: 0.42 });
  } else {
  if (wsLvl === 1) {
    addBox(wsGrp, 0.28, 2.9, 0.28, activeBuildPalette.isWorn ? activeBuildPalette.rust : '#ffb800', 15.6, 0.1, -10.5);
    addBox(wsGrp, 0.28, 2.9, 0.28, activeBuildPalette.isWorn ? activeBuildPalette.rust : '#ffb800', 18.8, 0.1, -10.5);
    addBox(wsGrp, 3.6, 0.28, 0.34, activeBuildPalette.roof, 17.2, 2.95, -10.5);
    addArchitecturalBlock(wsGrp, 3.0, 2.5, 3.6, '#262b36', '#ffb800', '#38bdf8', 21.4, 0.1, -11.0, { windowsFront: true, useCityWall: true });
    addSignBoard(wsGrp, L('АВТОСЕРВИС', 'AUTO SHOP'), 4.2, 0.62, '#14161b', '#ffb800', 17.2, 3.45, -10.3, 0, ctx);
  } else {
    // Hollow 2-bay drive-in garage with animated roll-up doors, lit ceiling strips & separate courtyard-facing staff door
    const doorOnRight = (cityCfg?.layout?.core?.workshop?.x ?? 18.5) < 0;
    const wsFloor = '#161b24';
    const wsWall = activeBuildPalette.wall || '#222834';
    const wsDoorZ = -8.05;
    const wsDoorH = 2.52;
    const wsDoorTopY = 0.10 + wsDoorH;

    addBox(wsGrp, 9.0, 0.08, 6.0, wsFloor, 18.5, 0.08, -11.1, { castShadow: false });
    addBox(wsGrp, 9.2, 3.42, 0.34, wsWall, 18.5, 0.10, -14.03);
    addBox(wsGrp, 0.46, 3.42, 3.2, '#1e2430', 18.45, 0.10, -12.45);
    addBox(wsGrp, 0.46, wsDoorH, 0.38, activeBuildPalette.trim, 18.45, 0.10, wsDoorZ);

    const doorWallX = doorOnRight ? 22.93 : 14.07;
    const solidWallX = doorOnRight ? 14.07 : 22.93;
    const stepX = doorOnRight ? 23.38 : 13.62;
    const awningX = doorOnRight ? 23.45 : 13.55;
    const beaconX = doorOnRight ? 23.20 : 13.80;

    // Solid outer side wall
    addBox(wsGrp, 0.34, 3.42, 6.1, wsWall, solidWallX, 0.10, -11.1);

    // Courtyard-facing wall with dedicated pedestrian staff entrance (z = -9.70)
    addBox(wsGrp, 0.34, 3.42, 3.75, wsWall, doorWallX, 0.10, -12.325);
    addBox(wsGrp, 0.34, 3.42, 0.90, wsWall, doorWallX, 0.10, -8.50);
    addBox(wsGrp, 0.34, 1.18, 1.50, wsWall, doorWallX, 2.34, -9.70);
    addBox(wsGrp, 0.40, 2.22, 0.14, '#0f172a', doorWallX, 0.10, -10.42);
    addBox(wsGrp, 0.40, 2.22, 0.14, '#0f172a', doorWallX, 0.10, -8.98);
    addBox(wsGrp, 0.62, 0.08, 1.45, '#475569', stepX, 0.08, -9.70, { castShadow: false });
    addBox(wsGrp, 0.72, 0.14, 1.72, '#ffb800', awningX, 2.36, -9.70);
    addBox(wsGrp, 0.16, 0.16, 0.16, '#10b981', beaconX, 2.54, -9.70, { castShadow: false });

    // Front corner piers, lintel, roof & ceiling bay lights
    addBox(wsGrp, 0.56, wsDoorH, 0.38, activeBuildPalette.trim, 14.28, 0.10, wsDoorZ);
    addBox(wsGrp, 0.56, wsDoorH, 0.38, activeBuildPalette.trim, 22.72, 0.10, wsDoorZ);
    addBox(wsGrp, 9.2, 0.90, 0.38, wsWall, 18.5, wsDoorTopY, wsDoorZ);
    addBox(wsGrp, 9.5, 0.34, 6.4, activeBuildPalette.roof, 18.5, 3.52, -11.1);
    addBox(wsGrp, 9.56, 0.14, 6.46, '#ffb800', 18.5, 3.86, -11.1);

    const bayXs = [16.5, 20.4];
    for (let bIdx = 0; bIdx < bayXs.length; bIdx += 1) {
      const bx = bayXs[bIdx];
      addBox(wsGrp, 1.7, 0.08, 0.22, '#fde68a', bx, 3.40, -10.8, { castShadow: false });
      addBox(wsGrp, 2.4, 0.09, 3.6, '#1e293b', bx, 0.08, -10.6, { castShadow: false });
      const doorPivot = new THREE.Group();
      doorPivot.position.set(bx, wsDoorTopY, wsDoorZ);
      addBox(doorPivot, 3.10, wsDoorH, 0.14, '#334155', 0, -wsDoorH, 0, { castShadow: false });
      addBox(doorPivot, 3.10, 0.22, 0.16, '#ffb800', 0, -wsDoorH, 0, { castShadow: false });
      wsGrp.add(doorPivot);
      ctx.garageDoors?.push({
        zoneId: 'workshop',
        bayIndex: bIdx,
        bayCount: 2,
        doorPivot,
        worldX: bx + dWs.dx,
        worldZ: wsDoorZ + dWs.dz,
        openAmt: 0
      });
    }

    if (wsLvl >= 3) {
      addArchitecturalBlock(wsGrp, 4.4, 2.1, 4.2, '#1f2430', '#ffb800', '#38bdf8', 18.5, 3.98, -11.6, { windowsFront: true, useCityWall: true });
    }
    addSignBoard(wsGrp, L('ТЕХЦЕНТР ПАРКА', 'FLEET TECH CENTER'), 7.4, 0.68, '#14161b', '#ffb800', 18.5, wsLvl >= 3 ? 6.45 : 4.25, -7.8, 0, ctx);
  }
  }
  if (state.zones.workshop?.isBroken && !state.zones.workshop?.isConstructing) {
    addBox(wsGrp, 0.7, 0.8, 0.7, '#ef4444', 16.5, 0.12, -6.8);
  }

  registerPickBox(
    wsGrp,
    pickTargets,
    {
      kind: 'building',
      zoneId: 'workshop',
      title: L(CONFIG.ZONES.workshop.ru, CONFIG.ZONES.workshop.en),
      sub: L(`Ур. ${wsLvl}/3`, `Lvl ${wsLvl}/3`),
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

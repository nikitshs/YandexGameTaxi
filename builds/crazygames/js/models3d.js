// js/models3d.js
// Optional self-contained binary .glb loader (Three.js r160, zero CDN) with procedural fallback.
// Supports cars (+Z->-Z front norm, Wheel_FL/FR/RL/RR/ML/MR, Rotor_Main/Rotor_Tail),
// tiered buildings (t1/t2/t3, Brush_L/R/Top), env props, and runtime night emissive control.

import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import {
  getSolarPanelTexture,
  getCorrugatedTexture,
  getStuccoWallTexture,
  getGlbWindowTextures,
  getAsphaltTexture,
  applyWorldSurfaceShader
} from './textures3d.js';

const MANIFEST_URL = './assets/models/manifest.json';
const MODELS_BASE_URL = './assets/models/';
const WHEEL_NODE_RE = /^wheel[_-]?(fl|fr|rl|rr|ml|mr)$/i;
const ROTOR_MAIN_RE = /^rotor[_-]?main$/i;
const ROTOR_TAIL_RE = /^rotor[_-]?tail$/i;
const BRUSH_NODE_RE = /^brush[_-]?(l|r|top)$/i;

const EMISSIVE_MAT_BOOST = Object.freeze({
  win_glow:  { hex: 0xfde68a, night: 0.95, dusk: 0.45 },
  win_glass: { hex: 0xfef08a, night: 0.55, dusk: 0.25 },
  sky_glass: { hex: 0xbae6fd, night: 0.35, dusk: 0.15 },
  led:       { hex: 0xfff3b0, night: 1.0,  dusk: 0.50 },
  led_f:     { hex: 0x67e8f9, night: 1.15, dusk: 0.55 },
  led_r:     { hex: 0xf87171, night: 1.0,  dusk: 0.45 },
  led_s:     { hex: 0xf472b6, night: 0.95, dusk: 0.45 },
  led_roof:  { hex: 0xf472b6, night: 1.0,  dusk: 0.50 },
  led_b:     { hex: 0x38bdf8, night: 1.1,  dusk: 0.55 },
  led_p:     { hex: 0xf472b6, night: 1.1,  dusk: 0.55 },
  hl:        { hex: 0xfef08a, night: 1.15, dusk: 0.50 },
  tl:        { hex: 0xef4444, night: 0.95, dusk: 0.40 },
  beacon:    { hex: 0xfef08a, night: 0.95, dusk: 0.45 },
  lidar:     { hex: 0x22d3ee, night: 1.0,  dusk: 0.45 },
  lamp_glow: { hex: 0xfef08a, night: 1.35, dusk: 0.65 },
  sig_r:     { hex: 0xef4444, night: 0.85, dusk: 0.40 },
  sig_y:     { hex: 0xfbbf24, night: 0.85, dusk: 0.40 },
  sig_g:     { hex: 0x22c55e, night: 0.85, dusk: 0.40 },
  ev_blue:   { hex: 0x38bdf8, night: 0.90, dusk: 0.40 },
  ev_cyan:   { hex: 0x22d3ee, night: 1.0,  dusk: 0.45 }
});

const gltfLoader = new GLTFLoader();
const carCache = new Map();      // modelKey -> { template, cfg, stats }
const buildingCache = new Map(); // zoneId or zoneId#tier -> { template, cfg, stats }
const envCache = new Map();      // name -> { template, cfg, stats }
const nightEmissiveMats = new Set();

let initPromise = null;
let manifestLoaded = false;
let lastEmissiveLevel = -1;

function normalizeEntry(entry) {
  if (typeof entry === 'string') return { path: entry };
  if (entry && typeof entry === 'object' && (typeof entry.path === 'string' || Array.isArray(entry.tiers))) return entry;
  return null;
}

function applyBoxProjectedUVs(geo, tileScale = 0.35) {
  const pos = geo?.attributes?.position;
  if (!pos || pos.count === 0) return;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
    let u = 0, v = 0;
    if (ny >= nx && ny >= nz) { u = px * tileScale; v = pz * tileScale; }
    else if (nx >= nz) { u = pz * tileScale; v = py * tileScale; }
    else { u = px * tileScale; v = py * tileScale; }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function registerGlbMaterials(root, category = 'env') {
  let tris = 0;
  let meshes = 0;
  let wheelNodes = 0;
  let rotorNodes = 0;
  let brushNodes = 0;
  let texMax = 0;
  const seenTex = new Set();
  const wheelNames = [];
  const winPair = getGlbWindowTextures();
  const solarTex = getSolarPanelTexture();
  const corrTex = getCorrugatedTexture();
  const stuccoTex = getStuccoWallTexture();
  const asphaltTex = getAsphaltTexture();

  root.traverse((obj) => {
    const nm = obj.name || '';
    if (WHEEL_NODE_RE.test(nm)) { wheelNodes += 1; wheelNames.push(nm); }
    if (ROTOR_MAIN_RE.test(nm) || ROTOR_TAIL_RE.test(nm)) rotorNodes += 1;
    if (BRUSH_NODE_RE.test(nm)) brushNodes += 1;
    if (!obj.isMesh) return;
    meshes += 1;
    const geo = obj.geometry;
    if (geo) {
      tris += geo.index ? geo.index.count / 3 : (geo.attributes.position?.count || 0) / 3;
      geo.userData = geo.userData || {};
      geo.userData.shared = true;
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      m.userData = m.userData || {};
      m.userData.shared = true;
      const matName = String(m.name || '').toLowerCase();

      // Box-projected procedural UVs + textures for crisp buildings, windows, roofs & solar panels
      if (category === 'buildings' || category === 'env') {
        if (geo && !geo.attributes.uv) {
          if (matName === 'solar') {
            geo.computeBoundingBox();
            const bb = geo.boundingBox;
            const span = bb ? Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z, 0.5) : 2.0;
            applyBoxProjectedUVs(geo, 1 / span);
          } else {
            applyBoxProjectedUVs(geo, matName === 'win_glass' || matName === 'win_glow' || matName === 'glass_sky' ? 0.42 : 0.34);
          }
        }
        if (matName === 'solar' && solarTex && !m.map) {
          m.map = solarTex;
          m.color?.setHex(0xffffff);
          m.needsUpdate = true;
        } else if ((matName === 'win_glass' || matName === 'glass_sky') && winPair.map && !m.map) {
          m.map = winPair.map;
          m.emissiveMap = winPair.emissiveMap || null;
          m.color?.setHex(0xffffff);
          m.roughness = 0.22;
          m.needsUpdate = true;
        } else if ((matName === 'wall' || matName === 'wall2' || matName === 'parapet' || matName === 'concrete' || matName === 'plinth') && stuccoTex && !m.map) {
          m.map = stuccoTex;
          m.needsUpdate = true;
        } else if ((matName === 'bay_door' || matName === 'roof' || matName === 'metal_wall' || matName === 'shutter') && corrTex && !m.map) {
          m.map = corrTex;
          m.needsUpdate = true;
        } else if ((matName === 'floor' || matName === 'wet_floor') && asphaltTex && !m.map) {
          m.map = asphaltTex;
          m.roughness = matName === 'wet_floor' ? 0.25 : 0.85;
          m.needsUpdate = true;
        }
      } else if (category === 'cars' && (matName === 'glass' || matName === 'win_glass')) {
        // Unified deep metallic-slate windows (#162230) across ALL cars (zero bright neon blue!)
        m.color?.setHex(0x162230);
        m.roughness = 0.20;
        m.metalness = 0.28;
        m.needsUpdate = true;
      }

      if (category === 'buildings' || category === 'env') {
        const noSnow = matName === 'win_glass' || matName === 'win_glow' || matName === 'glass_sky' || matName.startsWith('led') || matName === 'lamp_glow' || matName.startsWith('sig_') || matName === 'beacon' || matName.startsWith('ev_');
        if (!noSnow) {
          const sAmt = (matName === 'floor' || matName === 'wet_floor') ? 0.42 : 0.92;
          applyWorldSurfaceShader(m, { snowStrength: sAmt });
        }
      } else if (category === 'cars' && matName !== 'glass' && matName !== 'win_glass' && matName !== 'tire' && matName !== 'rim' && matName !== 'hl' && matName !== 'tl' && !matName.startsWith('led')) {
        applyWorldSurfaceShader(m, { snowStrength: 0.28 });
      }

      const boost = EMISSIVE_MAT_BOOST[matName];
      if (boost && m.emissive && !(category === 'cars' && (matName === 'glass' || matName === 'win_glass'))) {
        m.emissive.setHex(boost.hex);
        m.emissiveIntensity = Math.max(0, lastEmissiveLevel >= 0 ? (lastEmissiveLevel > 0.7 ? boost.night : lastEmissiveLevel > 0.2 ? boost.dusk : 0.08) : 0.08);
        m.userData.emissiveSpec = boost;
        nightEmissiveMats.add(m);
      }
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
        const tex = m[k];
        if (!tex || seenTex.has(tex.uuid)) continue;
        seenTex.add(tex.uuid);
        const img = tex.image;
        const maxDim = Math.max(img?.width || 0, img?.height || 0);
        if (maxDim > texMax) texMax = maxDim;
      }
    }
  });

  return { tris: Math.round(tris), meshes, wheelNodes, wheelNames, rotorNodes, brushNodes, texMax };
}

export function setGlbNightEmissive(intensity = 0) {
  const clamped = Math.max(0, Math.min(1.5, Number(intensity) || 0));
  if (Math.abs(clamped - lastEmissiveLevel) < 0.05) return;
  lastEmissiveLevel = clamped;
  for (const m of nightEmissiveMats) {
    const spec = m.userData?.emissiveSpec;
    if (!spec || !m.emissive) continue;
    m.emissiveIntensity = clamped > 0.7 ? spec.night : clamped > 0.2 ? spec.dusk : (spec.hex === 0x67e8f9 || spec.hex === 0x22d3ee ? 0.14 : 0.04);
  }
}

function parseGlbBuffer(buffer, baseUrl = MODELS_BASE_URL) {
  return new Promise((resolve) => {
    try {
      gltfLoader.parse(buffer, baseUrl, (gltf) => resolve(gltf?.scene || null), () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

async function fetchAndStore(cache, key, relPath, cfg, baseUrl = MODELS_BASE_URL, category = 'env') {
  const url = relPath.startsWith('./') || relPath.startsWith('/') || relPath.startsWith('../')
    ? relPath
    : `${baseUrl}${relPath.replace(/^\/+/, '')}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    const scene = await parseGlbBuffer(buf, baseUrl);
    if (!scene) return null;
    const stats = { ...registerGlbMaterials(scene, category), bytes: buf.byteLength, path: relPath };
    const record = { template: scene, cfg, stats };
    cache.set(key, record);
    return record;
  } catch {
    return null;
  }
}

export function initModels3D(onModelReady = null, baseUrl = MODELS_BASE_URL) {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const manifestUrl = baseUrl === MODELS_BASE_URL ? MANIFEST_URL : `${baseUrl}manifest.json`;
      const res = await fetch(manifestUrl);
      if (!res.ok) return;
      const manifest = await res.json();
      manifestLoaded = true;

      // Priority batch: starter cab + core buildings so frame 1 upgrades immediately
      const runBatch = async (entries) => {
        for (let i = 0; i < entries.length; i += 8) {
          await Promise.all(entries.slice(i, i + 8).map(async (fn) => fn()));
        }
      };

      const prioJobs = [];
      const restJobs = [];

      for (const [id, raw] of Object.entries(manifest?.cars || {})) {
        const cfg = normalizeEntry(raw);
        if (!cfg?.path) continue;
        const job = () => fetchAndStore(carCache, id, cfg.path, cfg, baseUrl, 'cars').then((rec) => {
          if (rec && onModelReady) onModelReady('cars', id, rec.stats);
        });
        if (id === 'econ_crown_cab' || id === 'excl_aether_gtx') prioJobs.push(job);
        else restJobs.push(job);
      }

      for (const [id, raw] of Object.entries(manifest?.buildings || {})) {
        const cfg = normalizeEntry(raw);
        if (!cfg) continue;
        if (Array.isArray(cfg.tiers)) {
          cfg.tiers.forEach((rel, idx) => {
            const tierNum = idx + 1;
            const job = () => fetchAndStore(buildingCache, `${id}#t${tierNum}`, rel, cfg, baseUrl, 'buildings').then((rec) => {
              if (rec && onModelReady) onModelReady('buildings', `${id}#t${tierNum}`, rec.stats);
            });
            prioJobs.push(job);
          });
        } else if (cfg.path) {
          const job = () => fetchAndStore(buildingCache, id, cfg.path, cfg, baseUrl, 'buildings').then((rec) => {
            if (rec && onModelReady) onModelReady('buildings', id, rec.stats);
          });
          if (id === 'car_showroom') prioJobs.push(job);
          else restJobs.push(job);
        }
      }

      for (const [id, raw] of Object.entries(manifest?.env || {})) {
        const cfg = normalizeEntry(raw);
        if (!cfg?.path) continue;
        restJobs.push(() => fetchAndStore(envCache, id, cfg.path, cfg, baseUrl, 'env').then((rec) => {
          if (rec && onModelReady) onModelReady('env', id, rec.stats);
        }));
      }

      await runBatch(prioJobs);
      await runBatch(restJobs);
    } catch {
      // Missing manifest or offline -> procedural fallback remains active
    }
  })();
  return initPromise;
}

export function hasCarGlb(modelKey) { return Boolean(modelKey && carCache.has(modelKey)); }
export function hasBuildingGlb(zoneId, tier = 0) {
  if (!zoneId) return false;
  if (tier > 0 && buildingCache.has(`${zoneId}#t${Math.min(3, tier)}`)) return true;
  return buildingCache.has(zoneId);
}
export function hasEnvGlb(name) { return Boolean(name && envCache.has(name)); }

function fitTemplateInstance(record, { targetLength = 0, targetWidth = 0, targetDepth = 0, baseY = 0, rotY = 0, uniformScale = null, preserveWorldOrigin = false }) {
  const wrapper = new THREE.Group();
  const model = record.template.clone(true);
  if (rotY) model.rotation.y = rotY;
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
  });

  wrapper.add(model);
  if (preserveWorldOrigin) return { root: wrapper, model };

  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  let s = 1;
  if (typeof uniformScale === 'number' && uniformScale > 0) s = uniformScale;
  else if (targetLength > 0 && size.z > 0.001) s = targetLength / size.z;
  else if (targetWidth > 0 && targetDepth > 0 && size.x > 0.001 && size.z > 0.001) {
    s = Math.min(targetWidth / size.x, targetDepth / size.z);
  }

  model.scale.multiplyScalar(s);
  wrapper.updateMatrixWorld(true);
  box.setFromObject(model);
  box.getCenter(center);
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y += baseY - box.min.y;
  return { root: wrapper, model };
}

export function cloneCarGlb(modelKey, spec) {
  const rec = modelKey ? carCache.get(modelKey) : null;
  if (!rec) return null;
  const frontAxis = String(rec.cfg.front || '+Z').toUpperCase();
  const rotY = typeof rec.cfg.rotY === 'number' ? rec.cfg.rotY : (frontAxis === '+Z' ? Math.PI : 0);
  const { root, model } = fitTemplateInstance(rec, {
    targetLength: spec?.length || 3.2,
    baseY: typeof rec.cfg.baseY === 'number' ? rec.cfg.baseY : 0,
    rotY,
    uniformScale: rec.cfg.scale
  });

  const wheels = [];
  let rotorMain = null;
  let rotorTail = null;
  model.traverse((obj) => {
    const nm = obj.name || '';
    if (WHEEL_NODE_RE.test(nm)) wheels.push(obj);
    else if (ROTOR_MAIN_RE.test(nm)) rotorMain = obj;
    else if (ROTOR_TAIL_RE.test(nm)) rotorTail = obj;
  });
  const wheelSpinSign = Math.abs(Math.cos(rotY)) < 0.2 ? -1 : 1;
  return { root, wheels, rotorMain, rotorTail, wheelSpinSign, stats: rec.stats };
}

export function cloneBuildingGlb(zoneId, { width = 5.8, depth = 4.4, baseY = 0.12, tier = 0, preserveWorldOrigin = false } = {}) {
  const key = tier > 0 && buildingCache.has(`${zoneId}#t${Math.min(3, tier)}`)
    ? `${zoneId}#t${Math.min(3, tier)}`
    : zoneId;
  const rec = key ? buildingCache.get(key) : null;
  if (!rec) return null;
  const rotY = typeof rec.cfg.rotY === 'number' ? rec.cfg.rotY : 0;
  const { root, model } = fitTemplateInstance(rec, {
    targetWidth: typeof rec.cfg.width === 'number' ? rec.cfg.width : width,
    targetDepth: typeof rec.cfg.depth === 'number' ? rec.cfg.depth : depth,
    baseY: typeof rec.cfg.baseY === 'number' ? rec.cfg.baseY : baseY,
    rotY,
    uniformScale: rec.cfg.scale,
    preserveWorldOrigin
  });
  const brushes = [];
  const wallBounds = new THREE.Box3();
  const WALL_MAT_RE = /^(wall|wall2|parapet|metal_wall|bay_door|shutter|roof|pillar|trim|trim_band)$/;
  model.traverse((obj) => {
    if (BRUSH_NODE_RE.test(obj.name || '')) brushes.push(obj);
    if (!obj.isMesh || !obj.geometry) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const isWall = mats.some((m) => WALL_MAT_RE.test(String(m?.name || '').toLowerCase()));
    if (isWall) wallBounds.expandByObject(obj);
  });
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  const finalWallBounds = wallBounds.isEmpty() ? bounds : wallBounds;
  return { root, brushes, bounds, wallBounds: finalWallBounds, stats: rec.stats };
}

export function cloneEnvGlb(name, { scale = 1, rotY = 0, baseY = 0, castShadow = true } = {}) {
  const rec = name ? envCache.get(name) : null;
  if (!rec) return null;
  const model = rec.template.clone(true);
  if (rotY) model.rotation.y = rotY;
  if (scale !== 1) model.scale.multiplyScalar(scale);
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = true;
  });
  const wrap = new THREE.Group();
  wrap.add(model);
  wrap.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  if (Number.isFinite(box.min.y)) model.position.y += baseY - box.min.y;
  return wrap;
}

export function cloneTubeManGlb(variant = 'a', scale = 1.0) {
  const key = `tube_man_${variant}`;
  const rec = envCache.get(key) || envCache.get('tube_man_a');
  if (!rec) return null;
  const src = rec.template.clone(true);
  src.updateMatrixWorld(true);
  const byName = new Map();
  src.traverse((o) => {
    if (o.name) byName.set(o.name, o);
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  const take = (nm) => byName.get(nm) || null;
  const wrapPivot = (names, pivotPos) => {
    const p = new THREE.Group();
    p.position.copy(pivotPos);
    for (const nm of names) {
      const m = take(nm);
      if (!m) continue;
      m.position.sub(pivotPos);
      p.add(m);
    }
    return p;
  };
  const bMinY = (nm) => {
    const o = take(nm);
    if (!o) return 0;
    const b = new THREE.Box3().setFromObject(o);
    return b.min.y;
  };
  const bCenter = (nm) => {
    const o = take(nm);
    const v = new THREE.Vector3();
    if (o) new THREE.Box3().setFromObject(o).getCenter(v);
    return v;
  };

  const root = new THREE.Group();
  root.scale.setScalar(scale);
  const blower = take('Base_Blower');
  if (blower) root.add(blower);

  const pLowPos = new THREE.Vector3(0, bMinY('Torso_Lower') || 0.48, 0);
  const pMidPos = new THREE.Vector3(0, bMinY('Torso_Mid') || 1.30, 0);
  const pUpPos = new THREE.Vector3(0, bMinY('Torso_Upper') || 2.12, 0);
  const pHeadPos = new THREE.Vector3(0, bMinY('Head') || 2.94, 0);
  const alB = take('Arm_L_Base');
  const arB = take('Arm_R_Base');
  const pALPos = alB ? new THREE.Vector3(new THREE.Box3().setFromObject(alB).max.x, bCenter('Arm_L_Base').y, 0) : new THREE.Vector3(-0.24, 2.74, 0);
  const pARPos = arB ? new THREE.Vector3(new THREE.Box3().setFromObject(arB).min.x, bCenter('Arm_R_Base').y, 0) : new THREE.Vector3(0.24, 2.74, 0);
  const alT = take('Arm_L_Tip');
  const arT = take('Arm_R_Tip');
  const pALTPos = alT ? new THREE.Vector3(new THREE.Box3().setFromObject(alT).max.x, bCenter('Arm_L_Tip').y, 0) : new THREE.Vector3(-0.90, 2.74, 0);
  const pARTPos = arT ? new THREE.Vector3(new THREE.Box3().setFromObject(arT).min.x, bCenter('Arm_R_Tip').y, 0) : new THREE.Vector3(0.90, 2.74, 0);

  const pLow = wrapPivot(['Torso_Lower'], pLowPos);
  const pMid = wrapPivot(['Torso_Mid'], pMidPos);
  const pUp = wrapPivot(['Torso_Upper'], pUpPos);
  const pHead = wrapPivot(['Head', 'Head_Hair'], pHeadPos);
  const pAL = wrapPivot(['Arm_L_Base'], pALPos);
  const pALT = wrapPivot(['Arm_L_Tip'], pALTPos);
  const pAR = wrapPivot(['Arm_R_Base'], pARPos);
  const pART = wrapPivot(['Arm_R_Tip'], pARTPos);

  pALT.position.sub(pALPos); pAL.add(pALT);
  pART.position.sub(pARPos); pAR.add(pART);
  pAL.position.sub(pUpPos); pUp.add(pAL);
  pAR.position.sub(pUpPos); pUp.add(pAR);
  pHead.position.sub(pUpPos); pUp.add(pHead);
  pUp.position.sub(pMidPos); pMid.add(pUp);
  pMid.position.sub(pLowPos); pLow.add(pMid);
  root.add(pLow);

  return { root, segs: [pLow, pMid, pUp], head: pHead, leftArm: pAL, leftTip: pALT, rightArm: pAR, rightTip: pART };
}

export function getModelsDebugInfo() {
  const cars = {};
  for (const [k, rec] of carCache.entries()) cars[k] = rec.stats;
  const buildings = {};
  for (const [k, rec] of buildingCache.entries()) buildings[k] = rec.stats;
  const env = {};
  for (const [k, rec] of envCache.entries()) env[k] = rec.stats;
  return {
    manifestLoaded,
    carsLoaded: Object.keys(cars),
    buildingsLoaded: Object.keys(buildings),
    envLoaded: Object.keys(env),
    cars,
    buildings,
    env
  };
}

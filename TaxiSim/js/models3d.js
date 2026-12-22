// js/models3d.js
// Optional self-contained binary .glb loader with automatic procedural fallback.
// Reads ./assets/models/manifest.json once (zero 404 console spam when empty), caches parsed
// GLB scenes with shared geometries/materials, normalizes +Z->-Z car front, Y=0 ground,
// uniform Box3 fitting, and extracts Wheel_FL/FR/RL/RR(/ML/MR) nodes for spinning.

import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';

const MANIFEST_URL = './assets/models/manifest.json';
const MODELS_BASE_URL = './assets/models/';
const WHEEL_NODE_RE = /^wheel[_-]?(fl|fr|rl|rr|ml|mr)$/i;

const gltfLoader = new GLTFLoader();
const carCache = new Map();      // modelKey -> { template, cfg, stats }
const buildingCache = new Map(); // zoneId   -> { template, cfg, stats }

let initPromise = null;
let manifestLoaded = false;

function normalizeEntry(entry) {
  if (typeof entry === 'string') return { path: entry };
  if (entry && typeof entry === 'object' && typeof entry.path === 'string') return entry;
  return null;
}

function measureObject(root) {
  let tris = 0;
  let meshes = 0;
  let wheelNodes = 0;
  let texMax = 0;
  const seenTex = new Set();
  const seenWheels = [];

  root.traverse((obj) => {
    if (WHEEL_NODE_RE.test(obj.name || '')) {
      wheelNodes += 1;
      seenWheels.push(obj.name);
    }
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

  return {
    tris: Math.round(tris),
    meshes,
    wheelNodes,
    wheelNames: seenWheels,
    texMax
  };
}

function parseGlbBuffer(buffer, url) {
  return new Promise((resolve) => {
    try {
      gltfLoader.parse(
        buffer,
        MODELS_BASE_URL,
        (gltf) => resolve(gltf?.scene || null),
        () => resolve(null)
      );
    } catch {
      resolve(null);
    }
    void url;
  });
}

async function fetchAndLoadGlb(kind, id, rawEntry) {
  const cfg = normalizeEntry(rawEntry);
  if (!cfg || !cfg.path) return null;
  const url = cfg.path.startsWith('./') || cfg.path.startsWith('/')
    ? cfg.path
    : `${MODELS_BASE_URL}${cfg.path.replace(/^\/+/, '')}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    const scene = await parseGlbBuffer(buf, url);
    if (!scene) return null;
    const stats = { ...measureObject(scene), bytes: buf.byteLength, path: cfg.path };
    const record = { template: scene, cfg, stats };
    if (kind === 'cars') carCache.set(id, record);
    else buildingCache.set(id, record);
    return record;
  } catch {
    return null;
  }
}

export function initModels3D(onModelReady = null) {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const res = await fetch(MANIFEST_URL);
      if (!res.ok) return;
      const manifest = await res.json();
      manifestLoaded = true;
      const jobs = [];
      for (const [id, entry] of Object.entries(manifest?.cars || {})) {
        jobs.push(
          fetchAndLoadGlb('cars', id, entry).then((rec) => {
            if (rec && typeof onModelReady === 'function') onModelReady('cars', id, rec.stats);
          })
        );
      }
      for (const [id, entry] of Object.entries(manifest?.buildings || {})) {
        jobs.push(
          fetchAndLoadGlb('buildings', id, entry).then((rec) => {
            if (rec && typeof onModelReady === 'function') onModelReady('buildings', id, rec.stats);
          })
        );
      }
      await Promise.all(jobs);
    } catch {
      // No manifest or offline/corrupt -> procedural fallback stays active
    }
  })();
  return initPromise;
}

export function hasCarGlb(modelKey) {
  return Boolean(modelKey && carCache.has(modelKey));
}

export function hasBuildingGlb(zoneId) {
  return Boolean(zoneId && buildingCache.has(zoneId));
}

function fitTemplateInstance(record, { targetLength = 0, targetWidth = 0, targetDepth = 0, baseY = 0, rotY = 0, uniformScale = null }) {
  const wrapper = new THREE.Group();
  const model = record.template.clone(true);
  if (rotY) model.rotation.y = rotY;
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
  });

  wrapper.add(model);
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  let s = 1;
  if (typeof uniformScale === 'number' && uniformScale > 0) {
    s = uniformScale;
  } else if (targetLength > 0 && size.z > 0.001) {
    s = targetLength / size.z;
  } else if (targetWidth > 0 && targetDepth > 0 && size.x > 0.001 && size.z > 0.001) {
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
  // cars3d.js expects front = -Z; Sculta/GLTF convention is +Z so rotate Y by PI by default
  const frontAxis = String(rec.cfg.front || '+Z').toUpperCase();
  const rotY = typeof rec.cfg.rotY === 'number' ? rec.cfg.rotY : (frontAxis === '+Z' ? Math.PI : 0);
  const { root, model } = fitTemplateInstance(rec, {
    targetLength: spec?.length || 3.2,
    baseY: typeof rec.cfg.baseY === 'number' ? rec.cfg.baseY : 0,
    rotY,
    uniformScale: rec.cfg.scale
  });

  const wheels = [];
  model.traverse((obj) => {
    if (WHEEL_NODE_RE.test(obj.name || '')) {
      wheels.push(obj);
    }
  });
  const wheelSpinSign = Math.abs(Math.cos(rotY)) < 0.2 ? -1 : 1;
  return { root, wheels, wheelSpinSign, stats: rec.stats };
}

export function cloneBuildingGlb(zoneId, { width = 5.8, depth = 4.4, baseY = 0.12 } = {}) {
  const rec = zoneId ? buildingCache.get(zoneId) : null;
  if (!rec) return null;
  const rotY = typeof rec.cfg.rotY === 'number' ? rec.cfg.rotY : 0;
  const { root } = fitTemplateInstance(rec, {
    targetWidth: typeof rec.cfg.width === 'number' ? rec.cfg.width : width,
    targetDepth: typeof rec.cfg.depth === 'number' ? rec.cfg.depth : depth,
    baseY: typeof rec.cfg.baseY === 'number' ? rec.cfg.baseY : baseY,
    rotY,
    uniformScale: rec.cfg.scale
  });
  return { root, stats: rec.stats };
}

export function getModelsDebugInfo() {
  const cars = {};
  for (const [k, rec] of carCache.entries()) cars[k] = rec.stats;
  const buildings = {};
  for (const [k, rec] of buildingCache.entries()) buildings[k] = rec.stats;
  return {
    manifestLoaded,
    carsLoaded: Object.keys(cars),
    buildingsLoaded: Object.keys(buildings),
    cars,
    buildings
  };
}

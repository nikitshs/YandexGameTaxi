// js/preview3d.js
// Single reusable WebGL preview renderer (singleton) for the Driver Detail 3D vehicle card.
// Launches requestAnimationFrame ONLY while mounted and stops immediately on unmount/close.

import * as THREE from './vendor/three.module.min.js';
import { createDetailedCarMesh, createDetailedHelicopterMesh } from './cars3d.js';
import { CONFIG } from './config.js';

let singleton = null;
let rafId = 0;
let activeCanvasHost = null;
let currentModelGroup = null;
let currentVisualKey = '';
let userYaw = 0.72;
let dragging = false;
let lastPointerX = 0;
let lastTimeMs = 0;
let boundHostListeners = false;

function disposeTempGroup(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && !obj.geometry.userData?.shared) obj.geometry.dispose();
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

function ensureSingleton() {
  if (singleton) return singleton;
  if (typeof document === 'undefined') return null;

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(320, 152, false);
  renderer.domElement.className = 'drv-preview-canvas';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'pan-y';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 320 / 152, 0.1, 40);
  camera.position.set(0, 2.05, 5.4);
  camera.lookAt(0, 0.58, 0);

  const hemi = new THREE.HemisphereLight(0xfff7ed, 0x334155, 1.35);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff3d6, 1.45);
  key.position.set(5, 8, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7dd3fc, 0.55);
  rim.position.set(-5, 3, -4);
  scene.add(rim);

  // Soft studio podium disc
  const podiumGeo = new THREE.CylinderGeometry(2.35, 2.48, 0.14, 24);
  const podiumMat = new THREE.MeshLambertMaterial({ color: 0x1e2532 });
  const podium = new THREE.Mesh(podiumGeo, podiumMat);
  podium.position.y = -0.07;
  scene.add(podium);

  const ringGeo = new THREE.RingGeometry(2.15, 2.46, 36);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.0, side: THREE.DoubleSide });
  const podiumRing = new THREE.Mesh(ringGeo, ringMat);
  podiumRing.position.y = 0.012;
  scene.add(podiumRing);

  const pivot = new THREE.Group();
  scene.add(pivot);

  singleton = { renderer, scene, camera, pivot, podiumRing, contextLost: false };
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (singleton) singleton.contextLost = true;
    stopDriverPreviewLoop();
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    if (singleton) singleton.contextLost = false;
  });

  return singleton;
}

function getPaintHexForCar(car) {
  if (!car) return '#f59e0b';
  if (car.color) return car.color;
  const cls = CONFIG.CARS?.CLASSES?.[car.class];
  return cls?.color || '#f59e0b';
}

function tickPreview(nowMs) {
  rafId = 0;
  if (!activeCanvasHost || !singleton || singleton.contextLost) return;
  if (!document.body.contains(activeCanvasHost)) {
    unmountDriverCarPreview();
    return;
  }
  const dt = Math.min(0.05, Math.max(0.008, (nowMs - lastTimeMs) / 1000));
  lastTimeMs = nowMs;
  if (!dragging) userYaw += dt * 0.52;
  singleton.pivot.rotation.y = userYaw;
  if (currentModelGroup?.userData?.mainRotor) {
    currentModelGroup.userData.mainRotor.rotation.y += dt * 6.5;
  }
  if (currentModelGroup?.userData?.tailRotor) {
    currentModelGroup.userData.tailRotor.rotation.x += dt * 10.4;
  }
  if (currentModelGroup?.userData?.exclCrystal) {
    currentModelGroup.userData.exclCrystal.rotation.y += dt * 1.8;
  }
  singleton.renderer.render(singleton.scene, singleton.camera);
  rafId = window.requestAnimationFrame(tickPreview);
}

export function stopDriverPreviewLoop() {
  if (rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

export function mountDriverCarPreview(hostEl, car, { exclusiveAccent = null } = {}) {
  if (!hostEl || !car) {
    unmountDriverCarPreview();
    return false;
  }
  const s = ensureSingleton();
  if (!s || s.contextLost) return false;

  const paint = getPaintHexForCar(car);
  const isHeli = car.class === 'heli' || car.carClass === 'heli' || car.modelKey?.startsWith('heli_');
  const nextKey = `${car.id || car.key}|${car.modelKey || car.key}|${paint}|${car.stars || 1}|${Math.round(car.condition || 100)}|${Math.round(car.cleanliness || 100)}|${car.isUsed ? 1 : 0}|${car.isBroken ? 1 : 0}`;

  if (s.podiumRing) {
    const accentHex = exclusiveAccent || car.exclusiveTheme?.a || null;
    if (accentHex) {
      s.podiumRing.material.color.set(accentHex);
      s.podiumRing.material.opacity = 0.85;
    } else {
      s.podiumRing.material.opacity = 0.0;
    }
  }

  if (nextKey !== currentVisualKey || !currentModelGroup) {
    if (currentModelGroup) {
      s.pivot.remove(currentModelGroup);
      disposeTempGroup(currentModelGroup);
      currentModelGroup = null;
    }
    const carObj = car.modelKey ? car : { ...car, modelKey: car.key, class: car.carClass || car.class, condition: 100, cleanliness: 100 };
    const built = isHeli ? createDetailedHelicopterMesh(carObj, paint) : createDetailedCarMesh(carObj, paint, true);
    built.group.userData.mainRotor = built.mainRotor || null;
    built.group.userData.tailRotor = built.tailRotor || null;
    built.group.userData.exclCrystal = built.exclCrystal || null;
    built.group.position.set(0, isHeli ? 0.14 : 0, 0);
    const scaleFactor = isHeli ? 0.84 : (carObj.modelKey === 'excl_sovereign_v12' ? 0.88 : 1.0);
    built.group.scale.setScalar(scaleFactor);
    s.pivot.add(built.group);
    currentModelGroup = built.group;
    currentVisualKey = nextKey;
  }

  const w = Math.max(200, Math.round(hostEl.clientWidth || 320));
  const h = Math.max(120, Math.round(hostEl.clientHeight || 152));
  s.camera.aspect = w / h;
  s.camera.updateProjectionMatrix();
  s.renderer.setSize(w, h, false);

  if (activeCanvasHost !== hostEl || !hostEl.contains(s.renderer.domElement)) {
    hostEl.innerHTML = '';
    hostEl.appendChild(s.renderer.domElement);
    activeCanvasHost = hostEl;
  }

  if (!boundHostListeners) {
    boundHostListeners = true;
    const dom = s.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastPointerX = e.clientX;
      dom.setPointerCapture?.(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      userYaw += (e.clientX - lastPointerX) * 0.015;
      lastPointerX = e.clientX;
    });
    const endDrag = () => { dragging = false; };
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);
  }

  if (!rafId) {
    lastTimeMs = performance.now();
    rafId = window.requestAnimationFrame(tickPreview);
  }
  return true;
}

export function unmountDriverCarPreview() {
  stopDriverPreviewLoop();
  activeCanvasHost = null;
  dragging = false;
  if (singleton?.renderer?.domElement?.parentNode) {
    singleton.renderer.domElement.parentNode.removeChild(singleton.renderer.domElement);
  }
}

export function getPreviewRendererDebugInfo() {
  return {
    created: Boolean(singleton),
    running: Boolean(rafId),
    mounted: Boolean(activeCanvasHost),
    contextLost: Boolean(singleton?.contextLost),
    visualKey: currentVisualKey
  };
}

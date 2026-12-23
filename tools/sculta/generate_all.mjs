// tools/sculta/generate_all.mjs
// Batch parametric Sculta-Pipe WASM generator for Taxi Empire 3D (Waves 1-4).
// Uses real Sculta pure-Rust kernel (watertight solids, semantic bevels/cuts, exact Wheel_*/Rotor_* pivots)
// Outputs compact binary .glb assets into builds/playgama/assets/models/ and writes manifest.json.

import fs from 'node:fs';
import path from 'node:path';
import { loadSculta } from 'file:///C:/Users/razic_m8ot1/AppData/Roaming/npm/node_modules/sculta-3d/lib/index.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT_ROOT = path.join(ROOT, 'builds', 'playgama', 'assets', 'models');
const CARS_DIR = path.join(OUT_ROOT, 'cars');
const BLD_DIR = path.join(OUT_ROOT, 'buildings');
const ENV_DIR = path.join(OUT_ROOT, 'env');
const ONLY_FILTER = (() => {
  const arg = process.argv.find((a) => a.startsWith('--only='));
  return arg ? new Set(arg.slice(7).split(',').map((s) => s.trim()).filter(Boolean)) : null;
})();
for (const d of [CARS_DIR, BLD_DIR, ENV_DIR]) {
  if (!ONLY_FILTER) fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(d, { recursive: true });
}

const stats = [];
let enginePromise = null;

async function buildGlb(outPath, code, label, category) {
  if (!enginePromise) enginePromise = loadSculta();
  const engine = await enginePromise;
  const s = engine.createSession();
  let obs;
  try {
    obs = s.eval(code, { strict: true });
  } catch (err) {
    console.error(`[SCULTA FAIL] ${label}:`, err?.message || err);
    throw err;
  }
  const bytes = s.exportSceneBytes('glb');
  fs.writeFileSync(outPath, Buffer.from(bytes));
  const faceMatches = [...String(obs).matchAll(/F=(\d+)/g)];
  const faces = faceMatches.reduce((acc, m) => acc + Number(m[1]), 0);
  const rel = path.relative(OUT_ROOT, outPath).replace(/\\/g, '/');
  stats.push({ category, label, rel, bytes: bytes.byteLength, faces });
  return { rel, bytes: bytes.byteLength, faces };
}

function rgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return `(${(((n >> 16) & 255) / 255).toFixed(3)}, ${(((n >> 8) & 255) / 255).toFixed(3)}, ${((n & 255) / 255).toFixed(3)})`;
}

// ---------- WAVE 1 & 2: VEHICLE GENERATORS ----------

function wheelDef(r, w, rimHex, isAlloy = true) {
  const rimR = (r * (isAlloy ? 0.64 : 0.56)).toFixed(3);
  const spW = (r * 1.12).toFixed(3);
  const spT = (r * 0.16).toFixed(3);
  const hw = (w + 0.025).toFixed(3);
  const hubR = (r * 0.22).toFixed(3);
  return `def mw(wx, wy, wz) = (cyl(${r.toFixed(3)}, ${w.toFixed(3)}, segs=10, axis=x, at=(wx, wy, wz)) | mat("tire", color=(0.11,0.12,0.15), metallic=0.05, roughness=0.90)) | add((cyl(${rimR}, ${(w + 0.014).toFixed(3)}, segs=8, axis=x, at=(wx, wy, wz)) | add(box(${hw}, ${spT}, ${spW}, at=(wx, wy, wz))) | add(box(${hw}, ${spW}, ${spT}, at=(wx, wy, wz))) | add(cyl(${hubR}, ${(w + 0.035).toFixed(3)}, segs=8, axis=x, at=(wx, wy, wz)))) | mat("rim", color=${rgb(rimHex)}, metallic=0.25, roughness=0.32)) | pivot("center")`;
}

function carScript(cfg) {
  const {
    L, W, sillY, lowerH, cabH, cabZ, cabL, roofL, wheelR, wheelBase,
    paint, accent = '#1e293b', rim = '#d4d8df', trim = '#1b2029',
    glass = '#162230', isEv = false, isBiz = false, isTaxi = false,
    isExcl = false, isSuv = false, isVan = false, isWagon = false,
    isSport = false, isCyber = false, isAuto = false, isSpyder = false,
    is6x6 = false, isLimo = false, isShuttle = false, isWheelOnly = false,
    checker = false, spoiler = false, roofRails = false, bullbar = false,
    crown = false, ledFront = '#38bdf8', ledSide = null, roofTop = null,
    noseSlant = 0.08, rearSlant = 0.08, hoodDrop = 0.04, trunkDrop = 0.02
  } = cfg;

  const hL = L * 0.5;
  const hW = W * 0.5;
  const beltY = sillY + lowerH;
  // Slightly wider fenders than wheel outer faces so wheels sit tucked inside arches!
  const archX = is6x6 ? hW + 0.02 : hW - 0.02;
  const wheelX = is6x6 ? hW - 0.04 : hW - 0.08;
  const wheelW = isSuv || is6x6 ? 0.21 : 0.175;
  const archR = wheelR + 0.045;
  const archCuts = is6x6
    ? [[-archX, -wheelBase - 0.14, wheelR], [archX, -wheelBase - 0.14, wheelR], [-archX, 0.58, wheelR], [archX, 0.58, wheelR], [-archX, 1.38, wheelR], [archX, 1.38, wheelR]]
    : [[-archX, -wheelBase, wheelR], [archX, -wheelBase, wheelR], [-archX, wheelBase, wheelR], [archX, wheelBase, wheelR]];
  const wheelCalls = is6x6
    ? [
        `Wheel_FL = mw(${(-wheelX).toFixed(3)}, ${(-wheelBase - 0.14).toFixed(3)}, ${wheelR.toFixed(3)})`,
        `Wheel_FR = mw(${wheelX.toFixed(3)}, ${(-wheelBase - 0.14).toFixed(3)}, ${wheelR.toFixed(3)})`,
        `Wheel_ML = mw(${(-wheelX).toFixed(3)}, 0.580, ${wheelR.toFixed(3)})`,
        `Wheel_MR = mw(${wheelX.toFixed(3)}, 0.580, ${wheelR.toFixed(3)})`,
        `Wheel_RL = mw(${(-wheelX).toFixed(3)}, 1.380, ${wheelR.toFixed(3)})`,
        `Wheel_RR = mw(${wheelX.toFixed(3)}, 1.380, ${wheelR.toFixed(3)})`
      ]
    : [
        `Wheel_FL = mw(${(-wheelX).toFixed(3)}, ${(-wheelBase).toFixed(3)}, ${wheelR.toFixed(3)})`,
        `Wheel_FR = mw(${wheelX.toFixed(3)}, ${(-wheelBase).toFixed(3)}, ${wheelR.toFixed(3)})`,
        `Wheel_RL = mw(${(-wheelX).toFixed(3)}, ${wheelBase.toFixed(3)}, ${wheelR.toFixed(3)})`,
        `Wheel_RR = mw(${wheelX.toFixed(3)}, ${wheelBase.toFixed(3)}, ${wheelR.toFixed(3)})`
      ];

  // Side profile in (+X -> -Y front, -X -> +Y rear) after rot(90, 0, -90)
  const frontTopY = (beltY - hoodDrop).toFixed(3);
  const rearTopY = (beltY - trunkDrop).toFixed(3);
  const midHoodX = (isShuttle ? hL - 0.35 : hL - 0.42).toFixed(3);
  const prof = isCyber
    ? `[(-${(hL - 0.04).toFixed(3)}, ${(sillY + 0.06).toFixed(3)}), (-${hL.toFixed(3)}, ${(beltY + 0.05).toFixed(3)}), (-${(hL * 0.25).toFixed(3)}, ${(beltY + cabH + 0.02).toFixed(3)}), (${(hL * 0.55).toFixed(3)}, ${(beltY + 0.02).toFixed(3)}), (${hL.toFixed(3)}, ${(sillY + 0.14).toFixed(3)}), (${(hL - 0.05).toFixed(3)}, ${sillY.toFixed(3)}), (-${(hL - 0.08).toFixed(3)}, ${sillY.toFixed(3)})]`
    : `[(-${(hL - 0.04).toFixed(3)}, ${(sillY + 0.05).toFixed(3)}), (-${hL.toFixed(3)}, ${(beltY - rearSlant).toFixed(3)}), (-${(hL - 0.28).toFixed(3)}, ${rearTopY}), (${midHoodX}, ${beltY.toFixed(3)}), (${(hL - 0.12).toFixed(3)}, ${frontTopY}), (${hL.toFixed(3)}, ${(sillY + 0.14 + (isSport ? 0 : noseSlant)).toFixed(3)}), (${(hL - 0.05).toFixed(3)}, ${sillY.toFixed(3)}), (-${(hL - 0.08).toFixed(3)}, ${sillY.toFixed(3)})]`;

  const cabW = (W * (isSuv || isVan || isShuttle ? 0.86 : 0.80)).toFixed(3);
  const cabHW = (Number(cabW) * 0.5).toFixed(3);
  const cabFrontX = (-(cabZ - cabL * 0.5)).toFixed(3);
  const cabRearX = (-(cabZ + cabL * 0.5)).toFixed(3);
  const cabFrontRake = isVan || isShuttle ? 0.24 : isSuv ? 0.26 : isSport || isExcl ? 0.44 : 0.30;
  const cabRearRake = isVan ? 0.08 : isWagon || isSuv ? 0.14 : isSport || isExcl ? 0.46 : 0.26;
  const roofFrontX = (Number(cabFrontX) - cabFrontRake).toFixed(3);
  const roofRearX = (Number(cabRearX) + cabRearRake).toFixed(3);
  const roofY = (beltY + cabH).toFixed(3);
  const roofCenterY = -(Number(roofFrontX) + Number(roofRearX)) * 0.5;
  const actualRoofL = Math.max(0.45, Math.abs(Number(roofFrontX) - Number(roofRearX)) - 0.04);

  const lines = [
    'units("m")',
    `_prof = ${prof}`,
    `_body_raw = extrude2d(_prof, z0=${(-hW).toFixed(3)}, z1=${hW.toFixed(3)}) | rot(90, 0, -90) | bevel(outer_rim, 0.02, segs=1)`,
    `_arch = cyl(${archR.toFixed(3)}, 0.28, segs=10, axis=x)`,
    `body = _body_raw | cut(_arch, at=[${archCuts.map((p) => `(${p.map((v) => v.toFixed(3)).join(',')})`).join(', ')}]) | mat("paint", color=${rgb(paint)}, metallic=${isExcl ? 0.24 : isBiz || isEv ? 0.18 : 0.10}, roughness=${isExcl ? 0.28 : isBiz ? 0.32 : 0.42})`,
    `bumper_f = box(${(W + 0.02).toFixed(3)}, 0.14, 0.13, at=(0, ${(-hL - 0.01).toFixed(3)}, 0), z0=${(sillY - 0.01).toFixed(3)}) | mat("trim", color=${rgb(trim)}, metallic=0.12, roughness=0.58)`,
    `bumper_r = box(${(W + 0.02).toFixed(3)}, 0.14, 0.13, at=(0, ${(hL + 0.01).toFixed(3)}, 0), z0=${(sillY - 0.01).toFixed(3)}) | mat("trim", color=${rgb(trim)}, metallic=0.12, roughness=0.58)`,
    `grille = box(${(W * 0.46).toFixed(3)}, 0.08, 0.12, at=(0, ${(-hL - 0.01).toFixed(3)}, 0), z0=${(sillY + 0.13).toFixed(3)}) | mat("grille", color=(0.06,0.08,0.11), metallic=0.1, roughness=0.55)`,
    `plate_f = box(0.32, 0.03, 0.09, at=(0, ${(-hL - 0.065).toFixed(3)}, 0), z0=${(sillY + 0.02).toFixed(3)}) | mat("plate", color=(0.92,0.94,0.96), metallic=0.05, roughness=0.65)`,
    `plate_r = box(0.32, 0.03, 0.09, at=(0, ${(hL + 0.065).toFixed(3)}, 0), z0=${(sillY + 0.04).toFixed(3)}) | mat("plate", color=(0.92,0.94,0.96), metallic=0.05, roughness=0.65)`,
    `mirror_l = box(0.18, 0.12, 0.08, at=(${(-hW - 0.03).toFixed(3)}, ${(cabZ - cabL * 0.34).toFixed(3)}, 0), z0=${(beltY - 0.03).toFixed(3)}) | mat("paint", color=${rgb(paint)}, metallic=0.12, roughness=0.40)`,
    `mirror_r = box(0.18, 0.12, 0.08, at=(${(hW + 0.03).toFixed(3)}, ${(cabZ - cabL * 0.34).toFixed(3)}, 0), z0=${(beltY - 0.03).toFixed(3)}) | mat("paint", color=${rgb(paint)}, metallic=0.12, roughness=0.40)`
  ];

  // Headlights & Taillights
  if (isEv || isCyber || isShuttle || isExcl) {
    lines.push(`led_f = box(${(W * 0.84).toFixed(3)}, 0.08, 0.055, at=(0, ${(-hL - 0.005).toFixed(3)}, 0), z0=${(sillY + 0.22).toFixed(3)}) | mat("led_f", color=${rgb(ledFront)}, metallic=0.05, roughness=0.20)`);
    lines.push(`led_r = box(${(W * 0.84).toFixed(3)}, 0.08, 0.06, at=(0, ${(hL + 0.005).toFixed(3)}, 0), z0=${(beltY - 0.12).toFixed(3)}) | mat("led_r", color=(0.95,0.20,0.24), metallic=0.05, roughness=0.22)`);
  } else {
    const hlColor = isBiz ? '(0.88,0.95,1.0)' : '(1.0,0.94,0.62)';
    const hlW = isBiz ? '0.32' : '0.26';
    lines.push(`head_l = box(${hlW}, 0.07, 0.12, at=(${(-W * 0.34).toFixed(3)}, ${(-hL - 0.005).toFixed(3)}, 0), z0=${(sillY + 0.17).toFixed(3)}) | mat("hl", color=${hlColor}, metallic=0.05, roughness=0.22)`);
    lines.push(`head_r = box(${hlW}, 0.07, 0.12, at=(${(W * 0.34).toFixed(3)}, ${(-hL - 0.005).toFixed(3)}, 0), z0=${(sillY + 0.17).toFixed(3)}) | mat("hl", color=${hlColor}, metallic=0.05, roughness=0.22)`);
    lines.push(`tail_l = box(0.28, 0.07, 0.11, at=(${(-W * 0.33).toFixed(3)}, ${(hL + 0.005).toFixed(3)}, 0), z0=${(sillY + 0.19).toFixed(3)}) | mat("tl", color=(0.94,0.22,0.22), metallic=0.05, roughness=0.24)`);
    lines.push(`tail_r = box(0.28, 0.07, 0.11, at=(${(W * 0.33).toFixed(3)}, ${(hL + 0.005).toFixed(3)}, 0), z0=${(sillY + 0.19).toFixed(3)}) | mat("tl", color=(0.94,0.22,0.22), metallic=0.05, roughness=0.24)`);
  }

  // Thin crisp checker stripe on Economy Yellow Cab (replacing 4 chunky door squares!)
  if (checker) {
    const chN = 8;
    const step = (cabL * 0.88) / chN;
    const startY = cabZ - cabL * 0.44 + step * 0.5;
    const pts = [];
    for (let i = 0; i < chN; i += 1) {
      pts.push(`(${(startY + i * step).toFixed(3)}, ${(sillY + lowerH * 0.54 + (i % 2) * 0.04).toFixed(3)})`);
    }
    const chCodeL = `[box(0.025, ${(step * 0.96).toFixed(3)}, 0.042, at=(${(-hW - 0.005).toFixed(3)}, y, z)) for (y,z) in [${pts.join(', ')}]]`;
    void chCodeL;
    // Sculta comprehensions take a single loop var; emit compact 2-row staggered stripe via linear step!
    const topY = (sillY + lowerH * 0.58).toFixed(3);
    const botY = (sillY + lowerH * 0.49).toFixed(3);
    lines.push(`check_l1 = [box(0.022, 0.095, 0.036, at=(${(-hW - 0.006).toFixed(3)}, ${(-0.56).toFixed(3)} + i * 0.21, ${topY})) for i in range(6)] | mat("trim", color=(0.11,0.12,0.15), metallic=0.1, roughness=0.55)`);
    lines.push(`check_l2 = [box(0.022, 0.095, 0.036, at=(${(-hW - 0.006).toFixed(3)}, ${(-0.455).toFixed(3)} + i * 0.21, ${botY})) for i in range(6)] | mat("trim", color=(0.11,0.12,0.15), metallic=0.1, roughness=0.55)`);
    lines.push(`check_r1 = [box(0.022, 0.095, 0.036, at=(${(hW + 0.006).toFixed(3)}, ${(-0.56).toFixed(3)} + i * 0.21, ${topY})) for i in range(6)] | mat("trim", color=(0.11,0.12,0.15), metallic=0.1, roughness=0.55)`);
    lines.push(`check_r2 = [box(0.022, 0.095, 0.036, at=(${(hW + 0.006).toFixed(3)}, ${(-0.455).toFixed(3)} + i * 0.21, ${botY})) for i in range(6)] | mat("trim", color=(0.11,0.12,0.15), metallic=0.1, roughness=0.55)`);
  }

  // Cabin / Spyder open interior / Cyber wedge
  if (isSpyder) {
    lines.push(`tub = box(${(Number(cabW) - 0.02).toFixed(3)}, ${(cabL * 0.92).toFixed(3)}, 0.12, at=(0, ${(cabZ + 0.08).toFixed(3)}, 0), z0=${(beltY - 0.04).toFixed(3)}) | mat("interior", color=(0.45,0.09,0.18), metallic=0.05, roughness=0.72)`);
    lines.push(`seat_l = box(0.38, 0.44, 0.26, at=(-0.28, ${(cabZ + 0.12).toFixed(3)}, 0), z0=${(beltY + 0.02).toFixed(3)}) | mat("leather", color=(0.94,0.89,0.74), metallic=0.05, roughness=0.65)`);
    lines.push(`seat_r = box(0.38, 0.44, 0.26, at=(0.28, ${(cabZ + 0.12).toFixed(3)}, 0), z0=${(beltY + 0.02).toFixed(3)}) | mat("leather", color=(0.94,0.89,0.74), metallic=0.05, roughness=0.65)`);
    lines.push(`steer = cyl(0.11, 0.04, segs=10, axis=y, at=(-0.28, ${(cabZ - 0.28).toFixed(3)}, ${(beltY + 0.20).toFixed(3)})) | mat("trim", color=(0.12,0.14,0.18), metallic=0.15, roughness=0.45)`);
    lines.push(`windshield = box(${(Number(cabW) * 0.94).toFixed(3)}, 0.07, 0.26) | rot(-32, 0, 0) | move(0, ${(cabZ - cabL * 0.36).toFixed(3)}, ${(beltY + 0.12).toFixed(3)}) | mat("glass", color=${rgb(glass)}, metallic=0.20, roughness=0.28)`);
    lines.push(`hoop_l = box(0.08, 0.08, 0.24, at=(-0.28, ${(cabZ + 0.46).toFixed(3)}, 0), z0=${(beltY + 0.04).toFixed(3)}) | mat("chrome", color=(0.86,0.88,0.92), metallic=0.35, roughness=0.26)`);
    lines.push(`hoop_r = box(0.08, 0.08, 0.24, at=(0.28, ${(cabZ + 0.46).toFixed(3)}, 0), z0=${(beltY + 0.04).toFixed(3)}) | mat("chrome", color=(0.86,0.88,0.92), metallic=0.35, roughness=0.26)`);
  } else if (!isCyber) {
    lines.push(`cabin = extrude2d([(${cabRearX}, ${(beltY - 0.02).toFixed(3)}), (${roofRearX}, ${roofY}), (${roofFrontX}, ${roofY}), (${cabFrontX}, ${(beltY - 0.02).toFixed(3)})], z0=-${cabHW}, z1=${cabHW}) | rot(90, 0, -90) | bevel(outer_rim, 0.02, segs=1) | mat("glass", color=${rgb(glass)}, metallic=0.20, roughness=0.28)`);
    const roofCapHex = (isBiz || isEv || isExcl || isLimo) ? '#0c111d' : paint;
    lines.push(`roof_cap = box(${(Number(cabW) - 0.06).toFixed(3)}, ${actualRoofL.toFixed(3)}, 0.055, at=(0, ${roofCenterY.toFixed(3)}, 0), z0=${(Number(roofY) - 0.015).toFixed(3)}) | mat("roof", color=${rgb(roofCapHex)}, metallic=0.14, roughness=0.35)`);
    // Sculpted body-colored A-pillars hugging the raked windshield!
    const apLen = Math.hypot(cabFrontRake, cabH) * 0.96;
    const apAng = -(90 - Math.atan2(cabH, cabFrontRake) * 180 / Math.PI);
    const apY = ((Number(cabFrontX) + Number(roofFrontX)) * -0.5).toFixed(3);
    const apZ = (beltY + cabH * 0.5).toFixed(3);
    const apX = (Number(cabHW) - 0.025).toFixed(3);
    lines.push(`pillar_al = box(0.055, 0.06, ${apLen.toFixed(3)}) | rot(${apAng.toFixed(1)}, 0, 0) | move(-${apX}, ${apY}, ${apZ}) | mat("paint", color=${rgb(paint)}, metallic=0.12, roughness=0.40)`);
    lines.push(`pillar_ar = box(0.055, 0.06, ${apLen.toFixed(3)}) | rot(${apAng.toFixed(1)}, 0, 0) | move(${apX}, ${apY}, ${apZ}) | mat("paint", color=${rgb(paint)}, metallic=0.12, roughness=0.40)`);
  }

  // Distinct trim / class details
  if (isTaxi && !isExcl && !isAuto && !isBiz && !isEv) {
    lines.push(`taxi_base = box(0.44, 0.20, 0.035, at=(0, ${roofCenterY.toFixed(3)}, 0), z0=${(Number(roofY) + 0.035).toFixed(3)}) | mat("trim", color=${rgb(trim)}, metallic=0.1, roughness=0.6)`);
    lines.push(`taxi_sign = box(0.40, 0.16, 0.11, at=(0, ${roofCenterY.toFixed(3)}, 0), z0=${(Number(roofY) + 0.06).toFixed(3)}) | mat("beacon", color=(1.0,0.85,0.20), metallic=0.05, roughness=0.30)`);
  } else if (isAuto) {
    lines.push(`lidar_base = cyl(0.18, 0.08, segs=10, at=(0, ${roofCenterY.toFixed(3)}, 0), z0=${(Number(roofY) + 0.03).toFixed(3)}) | mat("trim", color=(0.08,0.10,0.14), metallic=0.15, roughness=0.5)`);
    lines.push(`lidar_dome = cyl(0.12, 0.10, segs=10, at=(0, ${roofCenterY.toFixed(3)}, 0), z0=${(Number(roofY) + 0.10).toFixed(3)}) | mat("lidar", color=(0.18,0.84,0.96), metallic=0.05, roughness=0.22)`);
  } else if (isBiz && !isExcl) {
    lines.push(`biz_bar = box(0.48, 0.13, 0.045, at=(0, ${(roofCenterY - 0.06).toFixed(3)}, 0), z0=${(Number(roofY) + 0.035).toFixed(3)}) | mat("gold_badge", color=(0.82,0.62,0.14), metallic=0.25, roughness=0.34)`);
  }
  if (isExcl && roofTop === 'bar') {
    // Sleek flush transverse lightbar across panoramic roof (NO longitudinal dorsal fin!)
    lines.push(`roof_bar = box(${(Number(cabW) - 0.18).toFixed(3)}, 0.10, 0.032, at=(0, ${(roofCenterY + 0.14).toFixed(3)}, 0), z0=${(Number(roofY) + 0.038).toFixed(3)}) | mat("led_roof", color=${rgb(accent)}, metallic=0.05, roughness=0.20)`);
  }
  if (ledSide) {
    lines.push(`led_sl = box(0.04, ${(L * 0.44).toFixed(3)}, 0.045, at=(${(-hW - 0.008).toFixed(3)}, 0, 0), z0=${(sillY + 0.08).toFixed(3)}) | mat("led_s", color=${rgb(ledSide)}, metallic=0.05, roughness=0.22)`);
    lines.push(`led_sr = box(0.04, ${(L * 0.44).toFixed(3)}, 0.045, at=(${(hW + 0.008).toFixed(3)}, 0, 0), z0=${(sillY + 0.08).toFixed(3)}) | mat("led_s", color=${rgb(ledSide)}, metallic=0.05, roughness=0.22)`);
  }
  if (spoiler) {
    lines.push(`sp_pl = box(0.08, 0.18, 0.30, at=(${(-W * 0.30).toFixed(3)}, ${(hL - 0.30).toFixed(3)}, 0), z0=${(beltY - 0.04).toFixed(3)}) | mat("trim", color=${rgb(trim)}, metallic=0.15, roughness=0.45)`);
    lines.push(`sp_pr = box(0.08, 0.18, 0.30, at=(${(W * 0.30).toFixed(3)}, ${(hL - 0.30).toFixed(3)}, 0), z0=${(beltY - 0.04).toFixed(3)}) | mat("trim", color=${rgb(trim)}, metallic=0.15, roughness=0.45)`);
    lines.push(`sp_wing = box(${(W + 0.10).toFixed(3)}, 0.28, 0.05, at=(0, ${(hL - 0.26).toFixed(3)}, 0), z0=${(beltY + 0.22).toFixed(3)}) | mat("accent", color=${rgb(accent)}, metallic=0.18, roughness=0.28)`);
  }
  if (roofRails) {
    lines.push(`rail_l = box(0.05, ${(actualRoofL * 0.85).toFixed(3)}, 0.05, at=(${(-Number(cabHW) + 0.10).toFixed(3)}, ${roofCenterY.toFixed(3)}, 0), z0=${(Number(roofY) + 0.035).toFixed(3)}) | mat("chrome", color=(0.82,0.85,0.89), metallic=0.28, roughness=0.3)`);
    lines.push(`rail_r = box(0.05, ${(actualRoofL * 0.85).toFixed(3)}, 0.05, at=(${(Number(cabHW) - 0.10).toFixed(3)}, ${roofCenterY.toFixed(3)}, 0), z0=${(Number(roofY) + 0.035).toFixed(3)}) | mat("chrome", color=(0.82,0.85,0.89), metallic=0.28, roughness=0.3)`);
  }
  if (bullbar) {
    lines.push(`bullbar = box(${(W * 0.88).toFixed(3)}, 0.12, 0.28, at=(0, ${(-hL - 0.08).toFixed(3)}, 0), z0=${(sillY + 0.08).toFixed(3)}) | mat("chrome", color=(0.82,0.85,0.89), metallic=0.3, roughness=0.3)`);
    lines.push(`roof_led = box(${(Number(cabW) * 0.86).toFixed(3)}, 0.10, 0.07, at=(0, ${(Number(roofFrontX) * -1 + 0.06).toFixed(3)}, 0), z0=${(Number(roofY) + 0.04).toFixed(3)}) | mat("led_f", color=(1.0,0.94,0.65), metallic=0.05, roughness=0.22)`);
  }
  if (crown) {
    lines.push(`gold_belt_l = box(0.025, ${(L * 0.90).toFixed(3)}, 0.04, at=(${(-hW - 0.006).toFixed(3)}, 0, 0), z0=${(beltY - 0.12).toFixed(3)}) | mat("gold", color=(0.95,0.74,0.16), metallic=0.28, roughness=0.28)`);
    lines.push(`gold_belt_r = box(0.025, ${(L * 0.90).toFixed(3)}, 0.04, at=(${(hW + 0.006).toFixed(3)}, 0, 0), z0=${(beltY - 0.12).toFixed(3)}) | mat("gold", color=(0.95,0.74,0.16), metallic=0.28, roughness=0.28)`);
    lines.push(`crown_base = box(0.42, 0.18, 0.06, at=(0, ${roofCenterY.toFixed(3)}, 0), z0=${(Number(roofY) + 0.038).toFixed(3)}) | mat("gold", color=(0.98,0.78,0.18), metallic=0.28, roughness=0.26)`);
  }
  if (isWheelOnly) {
    lines.push(`gt_sl = box(0.03, ${(L * 0.86).toFixed(3)}, 0.045, at=(${(-hW - 0.006).toFixed(3)}, 0, 0), z0=${(sillY + 0.18).toFixed(3)}) | mat("gold", color=(0.98,0.75,0.15), metallic=0.25, roughness=0.28)`);
    lines.push(`gt_sr = box(0.03, ${(L * 0.86).toFixed(3)}, 0.045, at=(${(hW + 0.006).toFixed(3)}, 0, 0), z0=${(sillY + 0.18).toFixed(3)}) | mat("gold", color=(0.98,0.75,0.15), metallic=0.25, roughness=0.28)`);
  }

  lines.push(wheelDef(wheelR, wheelW, rim, isBiz || isEv || isExcl || isSport));
  lines.push(...wheelCalls);
  return lines.join('\n');
}

function heliScript(isVip) {
  const main = isVip ? '#162032' : '#0284c7';
  const trim = isVip ? '#f59e0b' : '#38bdf8';
  return `
units("m")
fuselage = box(1.16, 2.25, 0.92, at=(0, 0, 0), z0=0.38) | bevel(outer_rim, 0.12, segs=1) | mat("body", color=${rgb(main)}, metallic=0.20, roughness=0.32)
cockpit = box(1.04, 0.86, 0.62, at=(0, -1.04, 0), z0=0.52) | bevel(outer_rim, 0.10, segs=1) | mat("glass", color=(0.09,0.14,0.20), metallic=0.22, roughness=0.25)
belt = box(1.22, 2.28, 0.14, at=(0, 0, 0), z0=0.72) | mat("trim", color=${rgb(trim)}, metallic=0.22, roughness=0.30)
boom = box(0.28, 2.10, 0.30, at=(0, 1.85, 0), z0=0.72) | mat("body", color=${rgb(main)}, metallic=0.20, roughness=0.32)
tail_fin = box(0.14, 0.54, 0.82, at=(0, 2.75, 0), z0=0.76) | mat("trim", color=${rgb(trim)}, metallic=0.20, roughness=0.30)
skid_l = box(0.10, 2.38, 0.09, at=(-0.54, -0.05, 0), z0=0) | mat("skid", color=(0.60,0.65,0.72), metallic=0.25, roughness=0.45)
skid_r = box(0.10, 2.38, 0.09, at=(0.54, -0.05, 0), z0=0) | mat("skid", color=(0.60,0.65,0.72), metallic=0.25, roughness=0.45)
struts = [box(0.08, 0.08, 0.38, at=(sx, sy, 0), z0=0.06) for (sx, sy) in [(-0.50,-0.65)]] | mat("skid", color=(0.60,0.65,0.72), metallic=0.25, roughness=0.45)
strut_a = box(0.08, 0.08, 0.38, at=(-0.50, -0.65, 0), z0=0.06) | mat("skid", color=(0.60,0.65,0.72), metallic=0.25, roughness=0.45)
strut_b = box(0.08, 0.08, 0.38, at=(0.50, -0.65, 0), z0=0.06) | mat("skid", color=(0.60,0.65,0.72), metallic=0.25, roughness=0.45)
strut_c = box(0.08, 0.08, 0.38, at=(-0.50, 0.65, 0), z0=0.06) | mat("skid", color=(0.60,0.65,0.72), metallic=0.25, roughness=0.45)
strut_d = box(0.08, 0.08, 0.38, at=(0.50, 0.65, 0), z0=0.06) | mat("skid", color=(0.60,0.65,0.72), metallic=0.25, roughness=0.45)
mast = cyl(0.12, 0.24, segs=8, at=(0, 0, 0), z0=1.28) | mat("trim", color=(0.20,0.24,0.30), metallic=0.25, roughness=0.45)
Rotor_Main = (box(4.20, 0.17, 0.045, at=(0, 0, 1.50)) | add(box(0.17, 4.20, 0.045, at=(0, 0, 1.50))) | add(cyl(0.18, 0.09, segs=8, at=(0, 0, 1.50)))) | mat("rotor", color=(0.86,0.89,0.94), metallic=0.20, roughness=0.35) | pivot("center")
Rotor_Tail = (box(0.045, 0.88, 0.11, at=(0.14, 2.75, 1.26)) | add(box(0.045, 0.11, 0.88, at=(0.14, 2.75, 1.26)))) | mat("rotor", color=(0.82,0.85,0.90), metallic=0.20, roughness=0.35) | pivot("center")
`.replace(/^struts =.*\n/m, '');
}

const CAR_DEFS = [
  // Economy (4)
  { key: 'econ_crown_cab',   L: 3.06, W: 1.48, sillY: 0.20, lowerH: 0.42, cabH: 0.36, cabZ: 0.04, cabL: 1.48, wheelR: 0.24, wheelBase: 0.96, paint: '#f5b800', isTaxi: true, checker: true },
  { key: 'econ_euro_hatch',  L: 2.90, W: 1.46, sillY: 0.20, lowerH: 0.42, cabH: 0.38, cabZ: 0.16, cabL: 1.62, wheelR: 0.23, wheelBase: 0.92, paint: '#f59e0b', isTaxi: true, rearSlant: 0.03 },
  { key: 'econ_civix',       L: 3.16, W: 1.49, sillY: 0.19, lowerH: 0.40, cabH: 0.36, cabZ: 0.04, cabL: 1.50, wheelR: 0.24, wheelBase: 0.98, paint: '#eab308', isTaxi: true, noseSlant: 0.06 },
  { key: 'econ_focus',       L: 3.24, W: 1.50, sillY: 0.20, lowerH: 0.42, cabH: 0.40, cabZ: 0.26, cabL: 1.94, wheelR: 0.24, wheelBase: 0.98, paint: '#fbbf24', isTaxi: true, isWagon: true, roofRails: true },
  // Comfort (4)
  { key: 'comf_prios',       L: 3.22, W: 1.52, sillY: 0.19, lowerH: 0.40, cabH: 0.37, cabZ: 0.10, cabL: 1.60, wheelR: 0.245, wheelBase: 1.00, paint: '#e2e8f0', isTaxi: true, noseSlant: 0.06 },
  { key: 'comf_camry',       L: 3.42, W: 1.56, sillY: 0.18, lowerH: 0.41, cabH: 0.37, cabZ: 0.06, cabL: 1.56, wheelR: 0.25, wheelBase: 1.06, paint: '#cbd5e1', isTaxi: true },
  { key: 'comf_accordia',    L: 3.50, W: 1.58, sillY: 0.17, lowerH: 0.39, cabH: 0.35, cabZ: 0.12, cabL: 1.64, wheelR: 0.25, wheelBase: 1.10, paint: '#94a3b8', isTaxi: true, isSport: true },
  { key: 'comf_ravix',       L: 3.34, W: 1.62, sillY: 0.26, lowerH: 0.48, cabH: 0.44, cabZ: 0.22, cabL: 1.82, wheelR: 0.28, wheelBase: 1.04, paint: '#f1f5f9', isTaxi: true, isSuv: true, roofRails: true },
  // Electro EV (4)
  { key: 'ev_tesla_3',       L: 3.36, W: 1.54, sillY: 0.18, lowerH: 0.40, cabH: 0.36, cabZ: 0.06, cabL: 1.58, wheelR: 0.25, wheelBase: 1.06, paint: '#10b981', isEv: true, ledFront: '#6ee7b7' },
  { key: 'ev_cybercab',      L: 3.60, W: 1.64, sillY: 0.18, lowerH: 0.38, cabH: 0.36, cabZ: 0.12, cabL: 1.82, wheelR: 0.255, wheelBase: 1.14, paint: '#64748b', isEv: true, isCyber: true, ledFront: '#22d3ee' },
  { key: 'ev_lucid',         L: 3.52, W: 1.62, sillY: 0.24, lowerH: 0.46, cabH: 0.40, cabZ: 0.20, cabL: 1.82, wheelR: 0.275, wheelBase: 1.10, paint: '#059669', isEv: true, isSuv: true, roofRails: true, ledFront: '#34d399' },
  { key: 'ev_robotaxi',      L: 3.40, W: 1.60, sillY: 0.24, lowerH: 0.46, cabH: 0.42, cabZ: 0.18, cabL: 1.88, wheelR: 0.27, wheelBase: 1.08, paint: '#e0f2fe', isEv: true, isSuv: true, isAuto: true, ledFront: '#22d3ee' },
  // Business (4 + wheel trophy)
  { key: 'biz_merc_e',       L: 3.70, W: 1.62, sillY: 0.17, lowerH: 0.40, cabH: 0.36, cabZ: 0.12, cabL: 1.64, wheelR: 0.255, wheelBase: 1.18, paint: '#1e293b', isBiz: true, rim: '#e2e8f0' },
  { key: 'biz_bmw5',         L: 3.72, W: 1.62, sillY: 0.17, lowerH: 0.39, cabH: 0.35, cabZ: 0.12, cabL: 1.62, wheelR: 0.255, wheelBase: 1.18, paint: '#334155', isBiz: true, isSport: true, rim: '#e2e8f0' },
  { key: 'biz_escalade',     L: 3.66, W: 1.72, sillY: 0.28, lowerH: 0.52, cabH: 0.46, cabZ: 0.28, cabL: 1.98, wheelR: 0.285, wheelBase: 1.14, paint: '#0f172a', isBiz: true, isSuv: true, roofRails: true, rim: '#f8fafc' },
  { key: 'biz_merc_v',       L: 3.68, W: 1.68, sillY: 0.24, lowerH: 0.52, cabH: 0.50, cabZ: 0.30, cabL: 2.38, wheelR: 0.26, wheelBase: 1.18, paint: '#1f2937', isBiz: true, isVan: true, roofRails: true, rim: '#e2e8f0' },
  { key: 'biz_roulette_gt',  L: 3.72, W: 1.64, sillY: 0.16, lowerH: 0.38, cabH: 0.35, cabZ: 0.12, cabL: 1.62, wheelR: 0.255, wheelBase: 1.18, paint: '#111827', isBiz: true, isSport: true, isWheelOnly: true, spoiler: true, accent: '#f59e0b', rim: '#fbbf24' },
  // 5 Trophy Exclusives (NO rust, NO yellow taxi cube, sleek 0.62-0.68 height ratio!)
  { key: 'excl_aether_gtx',      L: 3.92, W: 1.62, sillY: 0.16, lowerH: 0.38, cabH: 0.34, cabZ: 0.04, cabL: 1.88, wheelR: 0.255, wheelBase: 1.24, paint: '#5b21b6', accent: '#ec4899', rim: '#f59e0b', isEv: true, isExcl: true, isSport: true, spoiler: true, roofTop: 'bar', ledFront: '#22d3ee', ledSide: '#ec4899', hoodDrop: 0.04 },
  { key: 'excl_sovereign_v12',   L: 4.54, W: 1.68, sillY: 0.18, lowerH: 0.44, cabH: 0.38, cabZ: 0.28, cabL: 2.28, wheelR: 0.26, wheelBase: 1.56, paint: '#0f172a', accent: '#fbbf24', rim: '#fbbf24', isExcl: true, isLimo: true, crown: true, ledFront: '#fef08a' },
  { key: 'excl_solstice_spyder', L: 3.74, W: 1.68, sillY: 0.16, lowerH: 0.38, cabH: 0.28, cabZ: 0.12, cabL: 1.32, wheelR: 0.255, wheelBase: 1.18, paint: '#be123c', accent: '#fb7185', rim: '#fde68a', isExcl: true, isSport: true, isSpyder: true, ledFront: '#fed7aa' },
  { key: 'excl_nova_6x6',        L: 4.24, W: 1.82, sillY: 0.30, lowerH: 0.56, cabH: 0.46, cabZ: 0.08, cabL: 2.02, wheelR: 0.295, wheelBase: 1.22, paint: '#065f46', accent: '#34d399', rim: '#fbbf24', isExcl: true, isSuv: true, is6x6: true, roofRails: true, bullbar: true, ledFront: '#6ee7b7', ledSide: '#10b981' },
  { key: 'excl_chronos_pod',     L: 4.06, W: 1.72, sillY: 0.20, lowerH: 0.44, cabH: 0.44, cabZ: 0.06, cabL: 2.52, wheelR: 0.255, wheelBase: 1.30, paint: '#0e7490', accent: '#22d3ee', rim: '#f472b6', isEv: true, isExcl: true, isShuttle: true, roofTop: 'bar', ledFront: '#67e8f9', ledSide: '#22d3ee' }
];

// ---------- WAVE 3: BUILDINGS, TIERS, CONSTRUCTION, LOT & FENCES ----------

function buildingBlockScript(w, d, h, wall, roof, accent, { windowsFront = true, sideDoor = false, hvac = true, canopy = false, skylight = false, signBand = true, awning = null, garageBays = 0, upperFloor = false, terrace = false } = {}) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const lines = [
    'units("m")',
    `plinth = box(${(w + 0.4).toFixed(2)}, ${(d + (canopy ? 1.2 : 0.4)).toFixed(2)}, 0.18, at=(0, ${(canopy ? -0.35 : 0).toFixed(2)}, 0), z0=0) | bevel(top_rim, 0.03, segs=1) | mat("plinth", color=(0.30,0.34,0.40), metallic=0.05, roughness=0.88)`,
    `_shell = box(${w.toFixed(2)}, ${d.toFixed(2)}, ${h.toFixed(2)}, at=(0, 0.20, 0), z0=0.18) | bevel(vertical, 0.05, segs=1)`
  ];
  if (windowsFront && garageBays === 0) {
    lines.push(`_cut = box(${(w - 0.64).toFixed(2)}, 0.36, ${(h - 0.72).toFixed(2)}, at=(0, ${(-hd + 0.24).toFixed(2)}, 0), z0=0.34)`);
    lines.push(`main = _shell | cut(_cut) | mat("wall", color=${rgb(wall)}, metallic=0.05, roughness=0.76)`);
    lines.push(`glass = box(${(w - 0.70).toFixed(2)}, 0.10, ${(h - 0.76).toFixed(2)}, at=(0, ${(-hd + 0.32).toFixed(2)}, 0), z0=0.36) | mat("win_glass", color=(0.14,0.24,0.34), metallic=0.18, roughness=0.30)`);
    lines.push(`glow_in = box(${(w - 0.72).toFixed(2)}, 0.10, ${(h - 0.80).toFixed(2)}, at=(0, ${(-hd + 0.44).toFixed(2)}, 0), z0=0.38) | mat("win_glow", color=(0.24,0.42,0.56), metallic=0.05, roughness=0.65)`);
    lines.push(`muls = [box(0.10, 0.16, ${(h - 0.70).toFixed(2)}, at=(${(-w * 0.32).toFixed(2)} + i * ${(w * 0.32).toFixed(2)}, ${(-hd + 0.29).toFixed(2)}, 0), z0=0.33) for i in range(3)] | mat("mullion", color=(0.16,0.20,0.26), metallic=0.18, roughness=0.45)`);
    lines.push(`transom = box(${(w - 0.62).toFixed(2)}, 0.15, 0.09, at=(0, ${(-hd + 0.29).toFixed(2)}, 0), z0=${(h * 0.62).toFixed(2)}) | mat("mullion", color=(0.16,0.20,0.26), metallic=0.18, roughness=0.45)`);
  } else {
    lines.push(`main = _shell | mat("wall", color=${rgb(wall)}, metallic=0.05, roughness=0.76)`);
  }

  // Pilasters / architectural moldings for crisp side relief (never blank boxes!)
  lines.push(`pil_l = [box(0.13, 0.22, ${h.toFixed(2)}, at=(${(-hw - 0.01).toFixed(2)}, ${(-hd * 0.65).toFixed(2)} + i * ${(hd * 0.65).toFixed(2)} + 0.20, 0), z0=0.18) for i in range(3)] | mat("trim", color=(0.20,0.24,0.31), metallic=0.10, roughness=0.65)`);
  lines.push(`pil_r = [box(0.13, 0.22, ${h.toFixed(2)}, at=(${(hw + 0.01).toFixed(2)}, ${(-hd * 0.65).toFixed(2)} + i * ${(hd * 0.65).toFixed(2)} + 0.20, 0), z0=0.18) for i in range(3)] | mat("trim", color=(0.20,0.24,0.31), metallic=0.10, roughness=0.65)`);
  if (sideDoor) {
    lines.push(`sdoor = box(0.10, 0.90, 1.88, at=(${hw.toFixed(2)}, 0.60, 0), z0=0.18) | mat("door", color=(0.16,0.20,0.26), metallic=0.15, roughness=0.52)`);
    lines.push(`sframe = box(0.14, 0.08, 0.28, at=(${(hw + 0.05).toFixed(2)}, 0.30, 0), z0=0.95) | mat("handle", color=(0.82,0.85,0.89), metallic=0.28, roughness=0.32)`);
    lines.push(`molding = box(0.08, ${(d - 0.3).toFixed(2)}, 0.09, at=(${(hw + 0.03).toFixed(2)}, 0.20, 0), z0=1.22) | mat("trim_band", color=${rgb(accent)}, metallic=0.10, roughness=0.48)`);
    lines.push(`molding_l = box(0.08, ${(d - 0.3).toFixed(2)}, 0.09, at=(${(-hw - 0.03).toFixed(2)}, 0.20, 0), z0=1.22) | mat("trim_band", color=${rgb(accent)}, metallic=0.10, roughness=0.48)`);
  }
  if (garageBays > 0) {
    const bw = (w - 0.8) / garageBays;
    for (let i = 0; i < garageBays; i += 1) {
      const bx = -w * 0.5 + 0.4 + bw * (i + 0.5);
      lines.push(`bay_${i} = box(${(bw - 0.26).toFixed(2)}, 0.14, ${(h - 0.62).toFixed(2)}, at=(${bx.toFixed(2)}, ${(-hd + 0.17).toFixed(2)}, 0), z0=0.18) | mat("bay_door", color=(0.18,0.22,0.28), metallic=0.18, roughness=0.50)`);
      lines.push(`bay_rib_${i} = [box(${(bw - 0.30).toFixed(2)}, 0.18, 0.07, at=(${bx.toFixed(2)}, ${(-hd + 0.16).toFixed(2)}, 0.65 + j * 0.52)) for j in range(3)] | mat("bay_rib", color=(0.35,0.40,0.48), metallic=0.18, roughness=0.45)`);
    }
  }
  if (canopy) {
    lines.push(`canopy = box(${(w + 0.2).toFixed(2)}, 1.15, 0.20, at=(0, ${(-hd - 0.30).toFixed(2)}, 0), z0=${(h - 0.36).toFixed(2)}) | bevel(outer_rim, 0.03, segs=1) | mat("canopy", color=(0.12,0.16,0.22), metallic=0.14, roughness=0.48)`);
    lines.push(`col_l = box(0.18, 0.18, ${(h - 0.34).toFixed(2)}, at=(${(-hw + 0.26).toFixed(2)}, ${(-hd - 0.66).toFixed(2)}, 0), z0=0.16) | mat("col", color=(0.40,0.45,0.52), metallic=0.18, roughness=0.45)`);
    lines.push(`col_r = box(0.18, 0.18, ${(h - 0.34).toFixed(2)}, at=(${(hw - 0.26).toFixed(2)}, ${(-hd - 0.66).toFixed(2)}, 0), z0=0.16) | mat("col", color=(0.40,0.45,0.52), metallic=0.18, roughness=0.45)`);
    lines.push(`brk_l = box(0.12, 0.68, 0.12) | rot(-34, 0, 0) | move(${(-hw * 0.44).toFixed(2)}, ${(-hd - 0.10).toFixed(2)}, ${(h - 0.56).toFixed(2)}) | mat("col", color=(0.40,0.45,0.52), metallic=0.18, roughness=0.45)`);
    lines.push(`brk_r = box(0.12, 0.68, 0.12) | rot(-34, 0, 0) | move(${(hw * 0.44).toFixed(2)}, ${(-hd - 0.10).toFixed(2)}, ${(h - 0.56).toFixed(2)}) | mat("col", color=(0.40,0.45,0.52), metallic=0.18, roughness=0.45)`);
  }
  if (awning) {
    lines.push(`awning = box(${(w - 0.3).toFixed(2)}, 0.85, 0.12) | rot(-18, 0, 0) | move(0, ${(-hd - 0.20).toFixed(2)}, 2.02) | mat("awning", color=${rgb(awning)}, metallic=0.05, roughness=0.68)`);
  }
  const roofY = h + 0.18;
  lines.push(`roof = box(${(w + 0.18).toFixed(2)}, ${(d + 0.18).toFixed(2)}, 0.18, at=(0, 0.20, 0), z0=${(roofY - 0.02).toFixed(2)}) | mat("roof", color=${rgb(roof)}, metallic=0.08, roughness=0.82)`);
  lines.push(`parapet = (box(${(w + 0.26).toFixed(2)}, ${(d + 0.26).toFixed(2)}, 0.30, at=(0, 0.20, 0), z0=${(roofY + 0.08).toFixed(2)}) | cut(box(${(w - 0.22).toFixed(2)}, ${(d - 0.22).toFixed(2)}, 0.44, at=(0, 0.20, 0), z0=${(roofY + 0.10).toFixed(2)}))) | mat("parapet", color=(0.24,0.29,0.36), metallic=0.10, roughness=0.72)`);
  lines.push(`brand_cap = box(${(w + 0.30).toFixed(2)}, 0.14, 0.07, at=(0, ${(-hd + 0.12).toFixed(2)}, 0), z0=${(roofY + 0.36).toFixed(2)}) | mat("accent", color=${rgb(accent)}, metallic=0.10, roughness=0.35)`);
  if (signBand) {
    // Grounded fascia mounted directly onto wall/canopy front (zero floating gap!)
    const fz = canopy ? -hd - 0.80 : -hd + 0.14;
    lines.push(`fascia = box(${(w - 0.6).toFixed(2)}, 0.16, 0.50, at=(0, ${fz.toFixed(2)}, 0), z0=${(h - 0.42).toFixed(2)}) | bevel(outer_rim, 0.02, segs=1) | mat("sign_bg", color=(0.06,0.09,0.14), metallic=0.12, roughness=0.42)`);
    lines.push(`fascia_t = box(${(w - 0.56).toFixed(2)}, 0.18, 0.06, at=(0, ${(fz - 0.01).toFixed(2)}, 0), z0=${(h + 0.07).toFixed(2)}) | mat("accent", color=${rgb(accent)}, metallic=0.10, roughness=0.28)`);
  }
  if (hvac) {
    lines.push(`hvac = box(1.10, 0.84, 0.44, at=(${(-w * 0.22).toFixed(2)}, 0.40, 0), z0=${(roofY + 0.14).toFixed(2)}) | bevel(top_rim, 0.03, segs=1) | mat("hvac", color=(0.56,0.61,0.68), metallic=0.15, roughness=0.62)`);
    lines.push(`hvac_fan = cyl(0.26, 0.06, segs=10, at=(${(-w * 0.22).toFixed(2)}, 0.40, 0), z0=${(roofY + 0.56).toFixed(2)}) | mat("hvac_dark", color=(0.16,0.20,0.26), metallic=0.2, roughness=0.55)`);
  }
  if (skylight) {
    lines.push(`skylight = box(1.22, 0.88, 0.15, at=(${(w * 0.25).toFixed(2)}, -0.12, 0), z0=${(roofY + 0.14).toFixed(2)}) | mat("sky_glass", color=(0.24,0.46,0.64), metallic=0.15, roughness=0.30)`);
  }
  if (upperFloor) {
    lines.push(`top_floor = box(${(w * 0.72).toFixed(2)}, ${(d * 0.68).toFixed(2)}, 1.65, at=(0, 0.36, 0), z0=${(roofY + 0.12).toFixed(2)}) | bevel(vertical, 0.04, segs=1) | mat("wall2", color=${rgb(wall)}, metallic=0.05, roughness=0.72)`);
    lines.push(`top_win = box(${(w * 0.60).toFixed(2)}, 0.12, 1.05, at=(0, ${(-d * 0.34 + 0.34).toFixed(2)}, 0), z0=${(roofY + 0.42).toFixed(2)}) | mat("win_glass", color=(0.14,0.24,0.34), metallic=0.18, roughness=0.30)`);
    lines.push(`top_cap = box(${(w * 0.76).toFixed(2)}, ${(d * 0.72).toFixed(2)}, 0.16, at=(0, 0.36, 0), z0=${(roofY + 1.76).toFixed(2)}) | mat("accent", color=${rgb(accent)}, metallic=0.12, roughness=0.36)`);
  }
  if (terrace) {
    lines.push(`umb_pole = cyl(0.06, 1.85, segs=8, at=(-1.6, ${(-hd - 0.90).toFixed(2)}, 0), z0=0.18) | mat("trim", color=(0.25,0.30,0.36), metallic=0.2, roughness=0.5)`);
    lines.push(`umb_top = cone(1.05, 0.08, 0.48, segs=8, at=(-1.6, ${(-hd - 0.90).toFixed(2)}, 0), z0=1.85) | mat("accent", color=${rgb(accent)}, metallic=0.05, roughness=0.65)`);
  }
  return lines.join('\n');
}

function coreTerminalScript(tier) {
  // Exact match to parking_canopy bays: T1=w9.6 cx=-4.0; T2=w17.8 cx=0; T3=two-row glazed dispatch hub + sloped solar panels!
  const w = tier === 1 ? 9.6 : tier === 2 ? 17.8 : 20.6;
  const cx = tier === 1 ? -4.0 : 0;
  const roofHex = tier === 1 ? '#38414f' : tier === 2 ? '#2b3444' : '#e2e8f0';
  const accentHex = tier === 3 ? '#10b981' : '#ffb800';
  const pillarXs = tier === 1 ? [-8.4, -5.5, -2.5, 0.4] : tier === 2 ? [-8.4, -2.8, 2.8, 8.4] : [-9.8, -4.9, 0, 4.9, 9.8];
  const lines = [
    'units("m")',
    `deck = box(${w.toFixed(2)}, 4.70, 0.36, at=(${cx}, 0.30, 0), z0=3.58) | bevel(outer_rim, 0.04, segs=1) | mat("roof", color=${rgb(roofHex)}, metallic=0.14, roughness=0.55)`,
    `fascia = box(${(w + 0.16).toFixed(2)}, 4.86, 0.22, at=(${cx}, 0.30, 0), z0=3.92) | mat("accent", color=${rgb(accentHex)}, metallic=0.12, roughness=0.35)`,
    `parapet_f = box(${(w + 0.20).toFixed(2)}, 0.18, 0.26, at=(${cx}, -2.02, 0), z0=4.08) | mat("parapet", color=(0.24,0.29,0.36), metallic=0.12, roughness=0.65)`,
    `parapet_b = box(${(w + 0.20).toFixed(2)}, 0.18, 0.26, at=(${cx}, 2.62, 0), z0=4.08) | mat("parapet", color=(0.24,0.29,0.36), metallic=0.12, roughness=0.65)`,
    // Steel cross-beams / truss ribs & warm bay ceiling lamps
    `truss_f = box(${(w - 0.3).toFixed(2)}, 0.24, 0.22, at=(${cx}, -1.55, 0), z0=3.36) | mat("pillar_d", color=(0.22,0.26,0.33), metallic=0.22, roughness=0.45)`,
    `truss_b = box(${(w - 0.3).toFixed(2)}, 0.24, 0.22, at=(${cx}, 1.95, 0), z0=3.36) | mat("pillar_d", color=(0.22,0.26,0.33), metallic=0.22, roughness=0.45)`,
    `led_under = box(${(w - 1.0).toFixed(2)}, 0.26, 0.06, at=(${cx}, -1.10, 0), z0=3.52) | mat("led", color=(1.0,0.94,0.72), metallic=0.05, roughness=0.20)`
  ];
  pillarXs.forEach((px, i) => {
    lines.push(`p_${i} = box(0.34, 0.34, 3.55, at=(${px}, 2.40, 0), z0=0.05) | mat("pillar", color=(0.76,0.80,0.86), metallic=0.18, roughness=0.45)`);
    lines.push(`pb_${i} = box(0.48, 0.48, 0.56, at=(${px}, 2.40, 0), z0=0.05) | mat("accent", color=${rgb(accentHex)}, metallic=0.1, roughness=0.42)`);
    lines.push(`beam_${i} = box(0.24, 4.40, 0.26, at=(${px}, 0.35, 0), z0=3.36) | mat("pillar_d", color=(0.24,0.28,0.35), metallic=0.16, roughness=0.50)`);
    lines.push(`bin_${i} = cyl(0.18, 0.52, segs=8, at=(${(px + 0.55).toFixed(2)}, 2.55, 0.05)) | mat("dark", color=(0.20,0.24,0.30), metallic=0.16, roughness=0.58)`);
  });
  if (tier >= 2) {
    lines.push(`booth = box(2.50, 1.90, 2.55, at=(${cx}, 1.85, 0), z0=0.08) | mat("wall", color=(0.24,0.29,0.36), metallic=0.10, roughness=0.62)`);
    lines.push(`booth_win = box(2.15, 0.12, 1.20, at=(${cx}, 0.88, 0), z0=1.20) | mat("win_glass", color=(0.18,0.42,0.58), metallic=0.18, roughness=0.28)`);
    lines.push(`arch_l = box(0.22, 4.86, 0.50, at=(${(cx - w * 0.5 + 0.18).toFixed(2)}, 0.30, 0), z0=3.96) | mat("accent", color=(0.98,0.72,0.05), metallic=0.10, roughness=0.35)`);
    lines.push(`arch_r = box(0.22, 4.86, 0.50, at=(${(cx + w * 0.5 - 0.18).toFixed(2)}, 0.30, 0), z0=3.96) | mat("accent", color=(0.98,0.72,0.05), metallic=0.10, roughness=0.35)`);
  }
  if (tier >= 3) {
    lines.push(`back_deck = box(19.6, 4.40, 0.38, at=(0, 5.75, 0), z0=3.58) | bevel(outer_rim, 0.04, segs=1) | mat("roof", color=${rgb(roofHex)}, metallic=0.14, roughness=0.55)`);
    // Panoramic glazed dispatch tower + rooftop AC + comms mast & rail
    lines.push(`skybridge = box(4.80, 4.80, 1.95, at=(0, 2.95, 0), z0=4.08) | bevel(vertical, 0.05, segs=1) | mat("wall", color=(0.24,0.30,0.38), metallic=0.12, roughness=0.56)`);
    lines.push(`sky_win_f = box(4.30, 0.14, 1.25, at=(0, 0.50, 0), z0=4.44) | mat("win_glass", color=(0.22,0.44,0.62), metallic=0.20, roughness=0.22)`);
    lines.push(`sky_win_b = box(4.30, 0.14, 1.25, at=(0, 5.40, 0), z0=4.44) | mat("win_glass", color=(0.22,0.44,0.62), metallic=0.20, roughness=0.22)`);
    lines.push(`sky_win_l = box(0.14, 4.20, 1.25, at=(-2.42, 2.95, 0), z0=4.44) | mat("win_glass", color=(0.22,0.44,0.62), metallic=0.20, roughness=0.22)`);
    lines.push(`sky_win_r = box(0.14, 4.20, 1.25, at=(2.42, 2.95, 0), z0=4.44) | mat("win_glass", color=(0.22,0.44,0.62), metallic=0.20, roughness=0.22)`);
    lines.push(`sky_cap = box(5.10, 5.10, 0.22, at=(0, 2.95, 0), z0=6.00) | mat("accent", color=(0.06,0.72,0.50), metallic=0.12, roughness=0.30)`);
    lines.push(`ant_mast = cyl(0.06, 1.85, segs=8, at=(1.6, 3.6, 6.22)) | mat("metal", color=(0.82,0.85,0.90), metallic=0.3, roughness=0.35)`);
    lines.push(`ant_dish = cyl(0.36, 0.10, segs=10, axis=y, at=(1.6, 3.4, 7.65)) | mat("accent", color=(0.98,0.72,0.05), metallic=0.15, roughness=0.32)`);
    lines.push(`ac_top = box(1.05, 0.78, 0.42, at=(-1.2, 3.4, 0), z0=6.22) | mat("hvac", color=(0.56,0.61,0.68), metallic=0.18, roughness=0.55)`);
    // Sloped solar panel array with frame mounts
    lines.push(`solar_l = [box(2.35, 3.10, 0.10) | rot(-14, 0, 0) | move(-7.4 + i * 3.1, 0.35, 4.42) for i in range(2)] | mat("solar", color=(0.12,0.40,0.75), metallic=0.20, roughness=0.28)`);
    lines.push(`solar_r = [box(2.35, 3.10, 0.10) | rot(-14, 0, 0) | move(4.3 + i * 3.1, 0.35, 4.42) for i in range(2)] | mat("solar", color=(0.12,0.40,0.75), metallic=0.20, roughness=0.28)`);
  }
  return lines.join('\n');
}

function coreFuelScript(tier) {
  // Centered around local (-19.5, -6.0); price totem MOVED far left OUTSIDE car drive/exit lane!
  const lines = [
    'units("m")',
    `kiosk = box(${tier >= 2 ? 3.2 : 2.4}, ${tier >= 2 ? 3.0 : 2.4}, 2.55, at=(-3.3, -2.9, 0), z0=0.08) | bevel(vertical, 0.05, segs=1) | mat("wall", color=(0.86,0.88,0.90), metallic=0.05, roughness=0.72)`,
    `kiosk_plinth = box(${tier >= 2 ? 3.35 : 2.55}, ${tier >= 2 ? 3.15 : 2.55}, 0.28, at=(-3.3, -2.9, 0), z0=0.08) | mat("concrete", color=(0.30,0.34,0.40), metallic=0.05, roughness=0.86)`,
    `kiosk_win = box(${tier >= 2 ? 2.45 : 1.75}, 0.12, 1.25, at=(-3.3, -1.36, 0), z0=0.98) | mat("win_glass", color=(0.18,0.42,0.56), metallic=0.18, roughness=0.24)`,
    `kiosk_door = box(0.75, 0.12, 1.85, at=(-2.15, -1.36, 0), z0=0.16) | mat("bay_door", color=(0.16,0.22,0.28), metallic=0.18, roughness=0.45)`,
    `kiosk_awn = box(${tier >= 2 ? 3.4 : 2.6}, 0.72, 0.12) | rot(-16, 0, 0) | move(-3.3, -1.05, 2.26) | mat("accent", color=(0.06,0.72,0.50), metallic=0.10, roughness=0.35)`,
    `kiosk_cap = box(${tier >= 2 ? 3.5 : 2.7}, ${tier >= 2 ? 3.3 : 2.7}, 0.22, at=(-3.3, -2.9, 0), z0=2.62) | mat("parapet", color=(0.20,0.25,0.32), metallic=0.10, roughness=0.65)`,
    `kiosk_ac = box(0.82, 0.64, 0.34, at=(-3.5, -3.1, 0), z0=2.84) | mat("hvac", color=(0.56,0.61,0.68), metallic=0.18, roughness=0.58)`,
    // Enclosed clean fuel tank pad with painted white/emerald storage tanks, pipes & bund wall
    `bund = box(${tier >= 2 ? 6.4 : 4.2}, 2.40, 0.36, at=(0.4, 3.8, 0), z0=0.08) | mat("concrete", color=(0.42,0.46,0.52), metallic=0.05, roughness=0.86)`,
    `tank_0 = cyl(0.60, 2.50, segs=12, axis=x, at=(${tier >= 2 ? -1.0 : 0.4}, 3.8, 0.96)) | mat("tank_white", color=(0.88,0.91,0.94), metallic=0.18, roughness=0.38)`,
    `tank_band_0 = cyl(0.62, 0.32, segs=12, axis=x, at=(${tier >= 2 ? -1.0 : 0.4}, 3.8, 0.96)) | mat("accent", color=(0.06,0.72,0.50), metallic=0.10, roughness=0.36)`,
    `pipe_0 = cyl(0.08, 1.4, segs=8, at=(${tier >= 2 ? -1.0 : 0.4}, 2.95, 0.44)) | mat("metal", color=(0.68,0.72,0.78), metallic=0.28, roughness=0.35)`,
    // Pump 1 island + yellow protective bollards + hose nozzle
    `isle_0 = box(1.10, 2.30, 0.18, at=(-0.2, -2.4, 0), z0=0.08) | mat("concrete", color=(0.46,0.50,0.56), metallic=0.05, roughness=0.82)`,
    `pump_0 = box(0.60, 0.72, 1.62, at=(-0.2, -2.4, 0), z0=0.26) | mat("pump_body", color=(0.90,0.92,0.96), metallic=0.12, roughness=0.42)`,
    `pump_scr0 = box(0.42, 0.08, 0.32, at=(-0.2, -2.02, 0), z0=1.22) | mat("ev_cyan", color=(0.18,0.78,0.96), metallic=0.08, roughness=0.22)`,
    `pump_h0 = box(0.66, 0.80, 0.40, at=(-0.2, -2.4, 0), z0=1.54) | mat("accent", color=(0.06,0.72,0.50), metallic=0.10, roughness=0.32)`,
    `bol_0a = cyl(0.09, 0.65, segs=8, at=(-0.2, -3.45, 0.08)) | mat("amber", color=(0.98,0.74,0.06), metallic=0.12, roughness=0.40)`,
    `bol_0b = cyl(0.09, 0.65, segs=8, at=(-0.2, -1.35, 0.08)) | mat("amber", color=(0.98,0.74,0.06), metallic=0.12, roughness=0.40)`,
    // Price totem pylon safely on FAR-LEFT grassy side corner (OUTSIDE car lanes & turns!)
    `totem = box(0.76, 0.32, 3.85, at=(-5.1, -4.6, 0), z0=0.08) | mat("dark", color=(0.12,0.16,0.22), metallic=0.14, roughness=0.48)`,
    `totem_ev = box(0.62, 0.36, 0.88, at=(-5.1, -4.6, 0), z0=2.70) | mat("accent", color=(0.06,0.72,0.50), metallic=0.05, roughness=0.25)`,
    `totem_g = box(0.62, 0.36, 0.56, at=(-5.1, -4.6, 0), z0=1.92) | mat("amber", color=(0.98,0.72,0.05), metallic=0.05, roughness=0.25)`
  ];
  if (tier >= 2) {
    lines.push(`tank_1 = cyl(0.60, 2.50, segs=12, axis=x, at=(2.0, 3.8, 0.96)) | mat("tank_white", color=(0.88,0.91,0.94), metallic=0.18, roughness=0.38)`);
    lines.push(`tank_band_1 = cyl(0.62, 0.32, segs=12, axis=x, at=(2.0, 3.8, 0.96)) | mat("amber", color=(0.98,0.72,0.05), metallic=0.10, roughness=0.36)`);
    lines.push(`isle_1 = box(1.10, 2.30, 0.18, at=(3.0, -2.4, 0), z0=0.08) | mat("concrete", color=(0.46,0.50,0.56), metallic=0.05, roughness=0.82)`);
    lines.push(`pump_1 = box(0.60, 0.72, 1.62, at=(3.0, -2.4, 0), z0=0.26) | mat("pump_body", color=(0.90,0.92,0.96), metallic=0.12, roughness=0.42)`);
    lines.push(`pump_scr1 = box(0.42, 0.08, 0.32, at=(3.0, -2.02, 0), z0=1.22) | mat("ev_cyan", color=(0.18,0.78,0.96), metallic=0.08, roughness=0.22)`);
    lines.push(`pump_h1 = box(0.66, 0.80, 0.40, at=(3.0, -2.4, 0), z0=1.54) | mat("ev_blue", color=(0.22,0.74,0.97), metallic=0.10, roughness=0.30)`);
    lines.push(`canopy = box(8.8, 5.8, 0.34, at=(1.1, -1.3, 0), z0=3.70) | bevel(outer_rim, 0.04, segs=1) | mat("roof", color=(0.16,0.20,0.28), metallic=0.14, roughness=0.50)`);
    lines.push(`c_trim = box(8.92, 5.92, 0.22, at=(1.1, -1.3, 0), z0=4.02) | mat("accent", color=(0.06,0.72,0.50), metallic=0.10, roughness=0.32)`);
    lines.push(`c_led = box(7.2, 0.28, 0.06, at=(1.1, -1.3, 0), z0=3.64) | mat("led", color=(0.98,0.96,0.78), metallic=0.05, roughness=0.20)`);
    for (const [cx, cy] of [[-2.4, -2.4], [4.5, -2.4], [-2.4, 0.4], [4.5, 0.4]]) {
      const k = `col_${cx}_${cy}`.replace(/[-.]/g, '_');
      lines.push(`${k} = box(0.28, 0.28, 3.62, at=(${cx}, ${cy}, 0), z0=0.08) | mat("pillar", color=(0.78,0.82,0.88), metallic=0.18, roughness=0.45)`);
      lines.push(`${k}_g = box(0.42, 0.42, 0.46, at=(${cx}, ${cy}, 0), z0=0.08) | mat("amber", color=(0.98,0.74,0.06), metallic=0.12, roughness=0.42)`);
    }
  }
  if (tier >= 3) {
    lines.push(`solar = [box(2.1, 3.4, 0.10) | rot(-14, 0, 0) | move(-1.8 + i * 2.9, -1.3, 4.46) for i in range(3)] | mat("solar", color=(0.12,0.40,0.75), metallic=0.20, roughness=0.28)`);
    lines.push(`ev_arch = box(8.92, 0.22, 0.22, at=(1.1, -4.15, 0), z0=4.22) | mat("ev_blue", color=(0.22,0.74,0.97), metallic=0.05, roughness=0.22)`);
  }
  return lines.join('\n');
}

function coreWashScript(tier) {
  // Open glazed drive-through portal with wet floor, payment kiosk, chemical drums & separate Brush_L/R/Top
  const lines = [
    'units("m")',
    `floor = box(${tier >= 3 ? 8.2 : 5.4}, 6.2, 0.08, at=(0, 0, 0), z0=0.02) | mat("wet_floor", color=(0.18,0.28,0.38), metallic=0.20, roughness=0.20)`,
    `drain = box(${tier >= 3 ? 6.6 : 3.2}, 0.26, 0.03, at=(0, 0, 0), z0=0.10) | mat("dark", color=(0.08,0.10,0.14), metallic=0.28, roughness=0.45)`,
    `Brush_L = (cyl(0.26, 2.05, segs=10, at=(-1.20, 0, 1.32)) | add(box(0.68, 0.10, 1.85, at=(-1.20, 0, 1.32))) | add(box(0.10, 0.68, 1.85, at=(-1.20, 0, 1.32)))) | mat("brush", color=(0.18,0.70,0.96), metallic=0.05, roughness=0.52) | pivot("center")`,
    `Brush_R = (cyl(0.26, 2.05, segs=10, at=(1.20, 0, 1.32)) | add(box(0.68, 0.10, 1.85, at=(1.20, 0, 1.32))) | add(box(0.10, 0.68, 1.85, at=(1.20, 0, 1.32)))) | mat("brush", color=(0.18,0.70,0.96), metallic=0.05, roughness=0.52) | pivot("center")`,
    `Brush_Top = cyl(0.24, 2.40, segs=10, axis=x, at=(0, 0.60, 2.55)) | mat("brush", color=(0.22,0.78,0.98), metallic=0.05, roughness=0.48) | pivot("center")`,
    `chem_a = cyl(0.16, 0.48, segs=8, at=(2.0, -2.55, 0.10)) | mat("ev_blue", color=(0.18,0.58,0.96), metallic=0.06, roughness=0.50)`,
    `chem_b = cyl(0.16, 0.48, segs=8, at=(2.36, -2.55, 0.10)) | mat("amber", color=(0.98,0.74,0.08), metallic=0.06, roughness=0.50)`
  ];
  if (tier === 1) {
    lines.push(`arch_l = box(0.28, 0.36, 3.10, at=(-1.85, 0, 0), z0=0.06) | mat("pillar", color=(0.78,0.82,0.88), metallic=0.18, roughness=0.45)`);
    lines.push(`arch_r = box(0.28, 0.36, 3.10, at=(1.85, 0, 0), z0=0.06) | mat("pillar", color=(0.78,0.82,0.88), metallic=0.18, roughness=0.45)`);
    lines.push(`arch_top = box(4.10, 0.56, 0.42, at=(0, 0, 0), z0=3.14) | mat("accent", color=(0.14,0.68,0.96), metallic=0.10, roughness=0.32)`);
    lines.push(`office = box(1.90, 2.80, 2.35, at=(3.05, 0, 0), z0=0.06) | bevel(vertical, 0.04, segs=1) | mat("wall", color=(0.82,0.86,0.90), metallic=0.06, roughness=0.68)`);
    lines.push(`office_win = box(1.30, 0.12, 1.05, at=(3.05, -1.40, 0), z0=0.95) | mat("win_glass", color=(0.18,0.42,0.58), metallic=0.18, roughness=0.24)`);
    lines.push(`office_cap = box(2.10, 3.00, 0.16, at=(3.05, 0, 0), z0=2.40) | mat("accent", color=(0.14,0.68,0.96), metallic=0.10, roughness=0.34)`);
  } else {
    const tw = tier >= 3 ? 7.6 : 4.5;
    lines.push(`wall_l = box(0.32, 6.0, 3.35, at=(${(-tw * 0.5).toFixed(2)}, 0, 0), z0=0.06) | mat("bay_door", color=(0.30,0.36,0.44), metallic=0.12, roughness=0.60)`);
    lines.push(`wall_r = box(0.32, 6.0, 3.35, at=(${(tw * 0.5).toFixed(2)}, 0, 0), z0=0.06) | mat("bay_door", color=(0.30,0.36,0.44), metallic=0.12, roughness=0.60)`);
    lines.push(`glass_l = box(0.16, 4.4, 2.05, at=(${(-tw * 0.5 - 0.14).toFixed(2)}, 0, 0), z0=0.66) | mat("win_glass", color=(0.18,0.46,0.64), metallic=0.18, roughness=0.22)`);
    lines.push(`glass_r = box(0.16, 4.4, 2.05, at=(${(tw * 0.5 + 0.14).toFixed(2)}, 0, 0), z0=0.66) | mat("win_glass", color=(0.18,0.46,0.64), metallic=0.18, roughness=0.22)`);
    lines.push(`roof = box(${(tw + 0.56).toFixed(2)}, 6.3, 0.38, at=(0, 0, 0), z0=3.40) | bevel(outer_rim, 0.04, segs=1) | mat("roof", color=(0.18,0.24,0.32), metallic=0.14, roughness=0.50)`);
    lines.push(`trim = box(${(tw + 0.68).toFixed(2)}, 6.42, 0.22, at=(0, 0, 0), z0=3.78) | mat("accent", color=(0.22,0.74,0.97), metallic=0.10, roughness=0.28)`);
    lines.push(`vent = box(0.95, 0.72, 0.36, at=(-1.1, 1.5, 0), z0=4.00) | mat("hvac", color=(0.58,0.62,0.68), metallic=0.18, roughness=0.55)`);
    if (tier >= 3) {
      lines.push(`solar = [box(2.1, 3.2, 0.10) | rot(-14, 0, 0) | move(-1.8 + i * 3.6, -0.4, 4.22) for i in range(2)] | mat("solar", color=(0.12,0.40,0.75), metallic=0.20, roughness=0.28)`);
    }
  }
  return lines.join('\n');
}

function coreWorkshopScript(tier) {
  // Industrial corrugated steel workshop (NO apartment windows!) with 2-post lift, compressor & dispatch mezzanine
  const lines = [
    'units("m")',
    `floor = box(9.2, 6.2, 0.08, at=(0, 0, 0), z0=0.02) | mat("floor", color=(0.24,0.28,0.34), metallic=0.05, roughness=0.88)`,
    `tire_stack = [cyl(0.32, 0.22, segs=10, at=(-3.9, 2.1, 0.18 + i * 0.23)) for i in range(3)] | mat("tire", color=(0.11,0.12,0.15), metallic=0.05, roughness=0.90)`,
    `tool_cab = box(1.10, 0.50, 1.15, at=(3.7, 2.1, 0), z0=0.10) | mat("tool_red", color=(0.76,0.16,0.18), metallic=0.15, roughness=0.45)`,
    `comp = cyl(0.24, 0.85, segs=10, axis=x, at=(3.6, 0.8, 0.36)) | mat("ev_blue", color=(0.16,0.52,0.88), metallic=0.20, roughness=0.40)`,
    // 2-post hydraulic lift inside bay
    `lift_l = box(0.18, 0.22, 2.45, at=(-2.55, 0.2, 0), z0=0.10) | mat("amber", color=(0.98,0.72,0.05), metallic=0.18, roughness=0.42)`,
    `lift_r = box(0.18, 0.22, 2.45, at=(-0.15, 0.2, 0), z0=0.10) | mat("amber", color=(0.98,0.72,0.05), metallic=0.18, roughness=0.42)`
  ];
  if (tier === 1) {
    lines.push(`frame_l = box(0.26, 0.26, 2.95, at=(-2.8, -0.2, 0), z0=0.08) | mat("amber", color=(0.98,0.72,0.05), metallic=0.12, roughness=0.42)`);
    lines.push(`frame_r = box(0.26, 0.26, 2.95, at=(0.4, -0.2, 0), z0=0.08) | mat("amber", color=(0.98,0.72,0.05), metallic=0.12, roughness=0.42)`);
    lines.push(`beam = box(3.55, 0.34, 0.36, at=(-1.2, -0.2, 0), z0=2.98) | mat("roof", color=(0.18,0.22,0.28), metallic=0.16, roughness=0.52)`);
    lines.push(`office = box(2.8, 3.6, 2.6, at=(2.8, 0.4, 0), z0=0.08) | mat("bay_door", color=(0.34,0.40,0.48), metallic=0.14, roughness=0.62)`);
    lines.push(`office_win = box(2.0, 0.12, 0.90, at=(2.8, -1.42, 0), z0=1.20) | mat("win_glass", color=(0.18,0.38,0.52), metallic=0.18, roughness=0.25)`);
    lines.push(`office_cap = box(3.0, 3.8, 0.16, at=(2.8, 0.4, 0), z0=2.66) | mat("amber", color=(0.98,0.72,0.05), metallic=0.12, roughness=0.36)`);
  } else {
    lines.push(`wall_back = box(9.2, 0.34, 3.45, at=(0, 2.92, 0), z0=0.08) | mat("bay_door", color=(0.34,0.40,0.48), metallic=0.14, roughness=0.62)`);
    lines.push(`wall_l = box(0.34, 6.0, 3.45, at=(-4.43, 0.08, 0), z0=0.08) | mat("bay_door", color=(0.34,0.40,0.48), metallic=0.14, roughness=0.62)`);
    lines.push(`wall_r = box(0.34, 6.0, 3.45, at=(4.43, 0.08, 0), z0=0.08) | mat("bay_door", color=(0.34,0.40,0.48), metallic=0.14, roughness=0.62)`);
    lines.push(`divider = box(0.42, 3.2, 3.45, at=(0, 1.35, 0), z0=0.08) | mat("dark", color=(0.16,0.20,0.26), metallic=0.12, roughness=0.60)`);
    lines.push(`lintel = box(9.2, 0.38, 0.90, at=(0, -2.92, 0), z0=2.62) | mat("wall", color=(0.28,0.34,0.42), metallic=0.10, roughness=0.66)`);
    lines.push(`roof = box(9.5, 6.3, 0.34, at=(0, 0.08, 0), z0=3.50) | bevel(outer_rim, 0.04, segs=1) | mat("roof", color=(0.18,0.22,0.30), metallic=0.14, roughness=0.55)`);
    lines.push(`roof_trim = box(9.62, 6.42, 0.22, at=(0, 0.08, 0), z0=3.84) | mat("amber", color=(0.98,0.72,0.05), metallic=0.12, roughness=0.35)`);
    lines.push(`exh_pipe = cyl(0.14, 1.35, segs=8, at=(-3.4, 1.8, 3.92)) | mat("metal", color=(0.68,0.72,0.78), metallic=0.32, roughness=0.36)`);
    if (tier >= 3) {
      lines.push(`diag_bay = box(4.6, 3.8, 1.95, at=(0, 0.65, 0), z0=3.96) | bevel(vertical, 0.05, segs=1) | mat("wall2", color=(0.26,0.32,0.40), metallic=0.10, roughness=0.60)`);
      lines.push(`diag_glass = box(3.9, 0.14, 1.05, at=(0, -1.26, 0), z0=4.42) | mat("win_glass", color=(0.18,0.44,0.62), metallic=0.18, roughness=0.22)`);
      lines.push(`mull = [box(0.10, 0.18, 1.12, at=(-1.2 + i * 1.2, -1.26, 0), z0=4.38) for i in range(3)] | mat("dark", color=(0.12,0.16,0.22), metallic=0.18, roughness=0.45)`);
      lines.push(`diag_cap = box(4.8, 4.0, 0.16, at=(0, 0.65, 0), z0=5.90) | mat("amber", color=(0.98,0.72,0.05), metallic=0.12, roughness=0.34)`);
    }
  }
  return lines.join('\n');
}

// ---------- WAVE 4: ENV PROPS, WATERFRONT, CITY BLOCKS, 3D EVENTS ----------

const ENV_DEFS = {
  tree_deciduous: `units("m")\ntrunk = cyl(0.22, 1.45, segs=8, at=(0,0,0), z0=0) | mat("bark", color=(0.40,0.26,0.16), metallic=0.02, roughness=0.92)\ncrown_a = icosphere(1.05, subdiv=1) | move(0,0,2.15) | mat("leaf", color=(0.24,0.58,0.24), metallic=0.02, roughness=0.84)\ncrown_b = icosphere(0.76, subdiv=1) | move(0.55,0.25,1.88) | mat("leaf2", color=(0.30,0.66,0.28), metallic=0.02, roughness=0.84)`,
  tree_pine: `units("m")\ntrunk = cyl(0.19, 1.10, segs=8, at=(0,0,0), z0=0) | mat("bark", color=(0.38,0.24,0.14), metallic=0.02, roughness=0.92)\nc1 = cone(1.18, 0.10, 1.55, segs=8, at=(0,0,0), z0=0.82) | mat("pine", color=(0.12,0.40,0.20), metallic=0.02, roughness=0.86)\nc2 = cone(0.92, 0.08, 1.40, segs=8, at=(0,0,0), z0=1.80) | mat("pine2", color=(0.16,0.48,0.24), metallic=0.02, roughness=0.86)\nc3 = cone(0.62, 0.05, 1.25, segs=8, at=(0,0,0), z0=2.66) | mat("pine", color=(0.18,0.52,0.26), metallic=0.02, roughness=0.86)`,
  tree_palm: `units("m")\ntrunk = cyl(0.18, 3.60, segs=8, at=(0,0,0), z0=0) | mat("bark", color=(0.54,0.36,0.20), metallic=0.02, roughness=0.90)\nf = [box(0.46, 1.75, 0.08) | rot(18, 0, i * 60) | move(0, 0, 3.55) for i in range(6)] | mat("palm", color=(0.20,0.64,0.26), metallic=0.02, roughness=0.78)`,
  bush_hedge: `units("m")\nb1 = icosphere(0.55, subdiv=1) | scale(1.5, 0.9, 0.8) | move(0,0,0.40) | mat("bush", color=(0.20,0.54,0.24), metallic=0.02, roughness=0.88)`,
  planter_box: `units("m")\npot = box(1.0, 1.0, 0.42, z0=0) | bevel(top_rim, 0.04, segs=1) | mat("pot", color=(0.45,0.48,0.54), metallic=0.05, roughness=0.85)\nsoil = box(0.84, 0.84, 0.08, z0=0.38) | mat("soil", color=(0.28,0.20,0.14), metallic=0.02, roughness=0.95)\nplant = icosphere(0.36, subdiv=1) | move(0,0,0.66) | mat("bush", color=(0.22,0.60,0.26), metallic=0.02, roughness=0.82)`,
  street_lamp: `units("m")\nbase = cyl(0.18, 0.28, segs=8, z0=0) | mat("pole", color=(0.18,0.21,0.27), metallic=0.22, roughness=0.50)\npole = cyl(0.08, 3.80, segs=8, z0=0.26) | mat("pole", color=(0.18,0.21,0.27), metallic=0.22, roughness=0.50)\narm = box(0.10, 0.95, 0.10, at=(0, 0.42, 0), z0=3.95) | mat("pole", color=(0.18,0.21,0.27), metallic=0.22, roughness=0.50)\nbulb = box(0.26, 0.42, 0.10, at=(0, 0.72, 0), z0=3.86) | mat("lamp_glow", color=(1.0,0.94,0.68), metallic=0.05, roughness=0.20)`,
  traffic_light: `units("m")\npole = cyl(0.09, 3.90, segs=8, z0=0) | mat("pole", color=(0.22,0.26,0.32), metallic=0.22, roughness=0.50)\narm = box(0.12, 1.35, 0.12, at=(0, 0.62, 0), z0=3.65) | mat("pole", color=(0.22,0.26,0.32), metallic=0.22, roughness=0.50)\nhead = box(0.34, 0.30, 1.05, at=(0, 1.22, 0), z0=3.10) | mat("dark", color=(0.09,0.11,0.15), metallic=0.12, roughness=0.50)\nl_r = cyl(0.10, 0.08, segs=8, axis=y, at=(0, 1.06, 3.92)) | mat("sig_r", color=(0.95,0.22,0.22), metallic=0.05, roughness=0.25)\nl_y = cyl(0.10, 0.08, segs=8, axis=y, at=(0, 1.06, 3.62)) | mat("sig_y", color=(0.98,0.78,0.12), metallic=0.05, roughness=0.25)\nl_g = cyl(0.10, 0.08, segs=8, axis=y, at=(0, 1.06, 3.32)) | mat("sig_g", color=(0.14,0.82,0.38), metallic=0.05, roughness=0.25)`,
  road_sign: `units("m")\npole = cyl(0.05, 2.00, segs=8, z0=0) | mat("metal", color=(0.68,0.72,0.78), metallic=0.25, roughness=0.45)\nboard = box(0.56, 0.07, 0.56, at=(0, 0, 0), z0=1.72) | mat("sign_blue", color=(0.15,0.42,0.88), metallic=0.08, roughness=0.38)`,
  bench_wood: `units("m")\nseat = box(1.50, 0.46, 0.09, z0=0.38) | mat("wood", color=(0.56,0.34,0.16), metallic=0.02, roughness=0.80)\nback = box(1.50, 0.09, 0.36, at=(0, 0.18, 0), z0=0.48) | mat("wood", color=(0.56,0.34,0.16), metallic=0.02, roughness=0.80)\nleg_l = box(0.09, 0.42, 0.38, at=(-0.60, 0, 0), z0=0) | mat("iron", color=(0.18,0.20,0.25), metallic=0.2, roughness=0.55)\nleg_r = box(0.09, 0.42, 0.38, at=(0.60, 0, 0), z0=0) | mat("iron", color=(0.18,0.20,0.25), metallic=0.2, roughness=0.55)`,
  trash_bin: `units("m")\nbody = cyl(0.22, 0.62, segs=10, z0=0) | mat("bin", color=(0.24,0.28,0.34), metallic=0.18, roughness=0.55)\nrim = cyl(0.25, 0.08, segs=10, z0=0.60) | mat("amber", color=(0.98,0.72,0.05), metallic=0.10, roughness=0.38)`,
  hydrant: `units("m")\nbase = cyl(0.16, 0.10, segs=8, z0=0) | mat("red", color=(0.82,0.16,0.16), metallic=0.15, roughness=0.45)\nbody = cyl(0.12, 0.56, segs=8, z0=0.08) | mat("red", color=(0.82,0.16,0.16), metallic=0.15, roughness=0.45)\ncap = cone(0.14, 0.04, 0.14, segs=8, z0=0.62) | mat("red", color=(0.82,0.16,0.16), metallic=0.15, roughness=0.45)`,
  bollard: `units("m")\npost = cyl(0.10, 0.72, segs=8, z0=0) | mat("amber", color=(0.96,0.70,0.08), metallic=0.12, roughness=0.42)\nstripe = cyl(0.108, 0.12, segs=8, z0=0.50) | mat("dark", color=(0.10,0.12,0.16), metallic=0.10, roughness=0.55)`,
  kpp_booth: `units("m")\nbase = box(2.0, 1.8, 0.14, z0=0) | mat("concrete", color=(0.36,0.40,0.46), metallic=0.05, roughness=0.86)\nwall = box(1.75, 1.55, 2.20, z0=0.14) | mat("wall", color=(0.82,0.85,0.89), metallic=0.05, roughness=0.72)\nwin = box(1.50, 1.30, 0.85, z0=1.08) | mat("win_glass", color=(0.16,0.28,0.40), metallic=0.18, roughness=0.28)\nroof = box(2.15, 1.95, 0.20, z0=2.32) | bevel(outer_rim, 0.03, segs=1) | mat("amber", color=(0.98,0.72,0.05), metallic=0.10, roughness=0.38)`,
  quay_wall: `units("m")\nwet = box(4.0, 0.65, 0.45, at=(0, -0.1, 0), z0=0) | mat("wet_wall", color=(0.18,0.23,0.28), metallic=0.08, roughness=0.42)\nwall = box(4.0, 0.60, 0.72, at=(0, -0.05, 0), z0=0.44) | mat("concrete", color=(0.54,0.58,0.62), metallic=0.05, roughness=0.82)\ncap = box(4.0, 0.85, 0.14, z0=1.14) | mat("coping", color=(0.72,0.76,0.80), metallic=0.05, roughness=0.76)\npost_l = box(0.12, 0.12, 0.72, at=(-1.85, -0.22, 0), z0=1.26) | mat("iron", color=(0.18,0.22,0.28), metallic=0.22, roughness=0.48)\npost_r = box(0.12, 0.12, 0.72, at=(1.85, -0.22, 0), z0=1.26) | mat("iron", color=(0.18,0.22,0.28), metallic=0.22, roughness=0.48)\nrail = box(3.82, 0.08, 0.08, at=(0, -0.22, 0), z0=1.88) | mat("iron", color=(0.18,0.22,0.28), metallic=0.22, roughness=0.48)`,
  mooring_bollard: `units("m")\nplate = box(0.38, 0.38, 0.06, z0=0) | mat("iron", color=(0.20,0.22,0.26), metallic=0.25, roughness=0.55)\npost = cyl(0.09, 0.32, segs=8, z0=0.06) | mat("iron", color=(0.20,0.22,0.26), metallic=0.25, roughness=0.55)\ncap = cyl(0.13, 0.07, segs=8, z0=0.36) | mat("amber", color=(0.95,0.72,0.12), metallic=0.15, roughness=0.40)`,
  boat_cruiser: `units("m")\nhull = extrude2d([(-1.7, 0.1), (-1.9, 0.55), (1.3, 0.55), (1.9, 0.65), (1.4, 0.1)], z0=-0.68, z1=0.68) | rot(90, 0, -90) | mat("hull", color=(0.94,0.96,0.98), metallic=0.08, roughness=0.40)\nstripe = box(1.40, 3.10, 0.12, at=(0, 0.1, 0), z0=0.32) | mat("stripe", color=(0.08,0.52,0.88), metallic=0.1, roughness=0.38)\ncab = box(1.02, 1.35, 0.55, at=(0, 0.25, 0), z0=0.55) | bevel(top_rim, 0.06, segs=1) | mat("cab", color=(0.94,0.96,0.98), metallic=0.08, roughness=0.40)\nwin = box(1.06, 0.85, 0.24, at=(0, 0.12, 0), z0=0.72) | mat("win_glass", color=(0.14,0.24,0.34), metallic=0.2, roughness=0.28)`,
  water_buoy: `units("m")\nbase = cyl(0.32, 0.24, segs=10, z0=0) | mat("buoy_red", color=(0.92,0.22,0.20), metallic=0.08, roughness=0.45)\ntower = cone(0.22, 0.08, 0.55, segs=8, z0=0.22) | mat("buoy_white", color=(0.94,0.95,0.98), metallic=0.06, roughness=0.42)\nlight = cyl(0.08, 0.12, segs=8, z0=0.76) | mat("lamp_glow", color=(1.0,0.88,0.32), metallic=0.05, roughness=0.20)`,
  fuel_tank_group: `units("m")\nbund = box(3.8, 2.2, 0.30, z0=0) | mat("concrete", color=(0.38,0.42,0.48), metallic=0.05, roughness=0.88)\nt1 = cyl(0.55, 2.8, segs=12, axis=x, at=(0, -0.45, 0.84)) | mat("tank_w", color=(0.86,0.89,0.92), metallic=0.18, roughness=0.38)\nt2 = cyl(0.55, 2.8, segs=12, axis=x, at=(0, 0.45, 0.84)) | mat("tank_w", color=(0.86,0.89,0.92), metallic=0.18, roughness=0.38)\nband = box(0.30, 2.0, 0.18, at=(0, 0, 0), z0=1.28) | mat("accent", color=(0.06,0.72,0.50), metallic=0.1, roughness=0.38)`,
  tire_stack: `units("m")\nt = [cyl(0.32, 0.22, segs=10, at=(0, 0, i * 0.23)) for i in range(4)] | mat("tire", color=(0.11,0.12,0.15), metallic=0.05, roughness=0.90)`,
  supply_pallet: `units("m")\nbase = box(1.20, 1.00, 0.14, z0=0) | mat("wood", color=(0.62,0.44,0.22), metallic=0.02, roughness=0.86)\ncrate1 = box(0.52, 0.86, 0.56, at=(-0.28, 0, 0), z0=0.14) | mat("box_a", color=(0.84,0.58,0.18), metallic=0.02, roughness=0.80)\ncrate2 = box(0.50, 0.62, 0.44, at=(0.28, -0.10, 0), z0=0.14) | mat("box_b", color=(0.28,0.52,0.72), metallic=0.05, roughness=0.72)`,
  tool_cabinet: `units("m")\ncab = box(1.10, 0.52, 1.18, z0=0) | bevel(outer_rim, 0.02, segs=1) | mat("red", color=(0.76,0.16,0.18), metallic=0.16, roughness=0.44)\ndrawers = [box(0.96, 0.06, 0.16, at=(0, -0.25, 0.16 + i * 0.24)) for i in range(4)] | mat("metal", color=(0.80,0.84,0.88), metallic=0.28, roughness=0.35)`,
  wheel_stop: `units("m")\nbar = box(1.55, 0.18, 0.14, z0=0) | bevel(top_rim, 0.03, segs=1) | mat("amber", color=(0.98,0.72,0.05), metallic=0.08, roughness=0.52)`,
  flagpole: `units("m")\npole = cyl(0.05, 3.80, segs=8, z0=0) | mat("metal", color=(0.82,0.85,0.90), metallic=0.25, roughness=0.35)\nflag = box(0.92, 0.05, 0.60, at=(0.48, 0, 0), z0=3.10) | mat("flag", color=(0.22,0.74,0.97), metallic=0.05, roughness=0.60)`,
  construction_site: `units("m")
pad = box(5.8, 4.8, 0.10, z0=0) | mat("dirt", color=(0.40,0.36,0.30), metallic=0.02, roughness=0.92)
barrier_f = box(5.6, 0.14, 0.34, at=(0, -2.30, 0), z0=0.10) | mat("amber", color=(0.98,0.72,0.05), metallic=0.10, roughness=0.45)
barrier_b = box(5.6, 0.14, 0.34, at=(0, 2.30, 0), z0=0.10) | mat("dark", color=(0.14,0.16,0.20), metallic=0.10, roughness=0.58)
posts = [box(0.12, 0.12, 2.55, at=(-2.5 + (i % 2) * 5.0, -2.0 + (i // 2) * 4.0, 0), z0=0.10) for i in range(4)] | mat("steel", color=(0.68,0.72,0.78), metallic=0.28, roughness=0.42)
deck_1 = box(5.1, 0.56, 0.10, at=(0, -2.0, 0), z0=1.42) | mat("wood", color=(0.68,0.48,0.24), metallic=0.02, roughness=0.84)
deck_2 = box(5.1, 0.56, 0.10, at=(0, 2.0, 0), z0=1.42) | mat("wood", color=(0.68,0.48,0.24), metallic=0.02, roughness=0.84)
rail_f = box(5.1, 0.08, 0.08, at=(0, -2.25, 0), z0=2.30) | mat("amber", color=(0.98,0.72,0.05), metallic=0.12, roughness=0.42)
brace_a = box(0.06, 0.06, 2.85) | rot(0, 52, 0) | move(-1.3, -2.0, 1.35) | mat("steel", color=(0.68,0.72,0.78), metallic=0.28, roughness=0.42)
brace_b = box(0.06, 0.06, 2.85) | rot(0, -52, 0) | move(1.3, -2.0, 1.35) | mat("steel", color=(0.68,0.72,0.78), metallic=0.28, roughness=0.42)
pal_base = box(1.25, 0.95, 0.12, at=(-1.45, 0.1, 0), z0=0.10) | mat("wood", color=(0.62,0.42,0.20), metallic=0.02, roughness=0.86)
bricks = box(0.95, 0.72, 0.52, at=(-1.45, 0.1, 0), z0=0.22) | mat("brick", color=(0.74,0.34,0.20), metallic=0.02, roughness=0.88)
mixer_drum = cyl(0.32, 0.58, segs=10, axis=x, at=(1.35, -0.45, 0.56)) | mat("amber", color=(0.96,0.52,0.08), metallic=0.14, roughness=0.45)
mixer_stand = box(0.46, 0.34, 0.34, at=(1.35, -0.45, 0), z0=0.10) | mat("dark", color=(0.18,0.22,0.28), metallic=0.18, roughness=0.55)
cone_a = cone(0.18, 0.04, 0.44, segs=8, at=(-2.15, -1.35, 0.10)) | mat("orange", color=(0.98,0.40,0.06), metallic=0.05, roughness=0.48)
cone_b = cone(0.18, 0.04, 0.44, segs=8, at=(2.15, -1.35, 0.10)) | mat("orange", color=(0.98,0.40,0.06), metallic=0.05, roughness=0.48)
toolbox = box(0.64, 0.32, 0.28, at=(0.35, -0.85, 0), z0=0.10) | mat("tool_red", color=(0.78,0.16,0.16), metallic=0.15, roughness=0.45)
crane_m = box(0.28, 0.28, 3.65, at=(1.55, 1.05, 0), z0=0.10) | mat("amber", color=(0.98,0.72,0.05), metallic=0.18, roughness=0.42)
crane_j = box(2.55, 0.20, 0.20, at=(0.65, 1.05, 0), z0=3.68) | mat("amber", color=(0.98,0.72,0.05), metallic=0.18, roughness=0.42)`,
  lot_border: `units("m")\nframe = (box(6.2, 5.2, 0.42, z0=0) | cut(box(5.7, 4.7, 0.60, z0=-0.05))) | mat("rail_slate", color=(0.32,0.38,0.46), metallic=0.10, roughness=0.72)\ntop_rail = (box(6.3, 5.3, 0.12, z0=0.42) | cut(box(5.7, 4.7, 0.30, z0=0.38))) | mat("amber", color=(0.98,0.72,0.05), metallic=0.12, roughness=0.38)`,
  fence_t1: `units("m")\nbase = box(4.0, 0.22, 0.35, z0=0) | mat("conc", color=(0.44,0.48,0.52), metallic=0.05, roughness=0.88)\npanel = box(3.8, 0.10, 1.35, z0=0.35) | mat("mesh", color=(0.32,0.38,0.44), metallic=0.12, roughness=0.70)\npost = box(0.26, 0.28, 1.85, at=(-1.95, 0, 0), z0=0) | mat("post", color=(0.24,0.29,0.36), metallic=0.12, roughness=0.68)`,
  fence_t2: `units("m")\nbase = box(4.0, 0.28, 0.55, z0=0) | mat("conc", color=(0.36,0.40,0.46), metallic=0.05, roughness=0.84)\npanel = box(3.8, 0.16, 1.35, z0=0.55) | mat("wall", color=(0.22,0.27,0.34), metallic=0.10, roughness=0.64)\ncap = box(4.02, 0.30, 0.14, z0=1.88) | mat("amber", color=(0.98,0.72,0.05), metallic=0.12, roughness=0.36)\npost = box(0.32, 0.34, 2.08, at=(-1.95, 0, 0), z0=0) | mat("post", color=(0.18,0.22,0.29), metallic=0.14, roughness=0.58)`,
  fence_t3: `units("m")\nbase = box(4.0, 0.30, 0.65, z0=0) | mat("conc", color=(0.30,0.35,0.42), metallic=0.08, roughness=0.75)\nglass = box(3.8, 0.12, 1.35, z0=0.65) | mat("win_glass", color=(0.18,0.40,0.56), metallic=0.20, roughness=0.25)\ncap = box(4.02, 0.28, 0.14, z0=1.98) | mat("led", color=(0.22,0.78,0.96), metallic=0.08, roughness=0.25)\npost = box(0.32, 0.36, 2.22, at=(-1.95, 0, 0), z0=0) | mat("post", color=(0.76,0.80,0.86), metallic=0.22, roughness=0.38)`,
  // Background city variants
  city_house: buildingBlockScript(6.2, 5.2, 3.4, '#d6c8b4', '#8b3a2e', '#eab308', { windowsFront: true, sideDoor: false, hvac: false, skylight: false, signBand: false }),
  city_shop: buildingBlockScript(6.8, 5.2, 3.8, '#cbd5e1', '#1e293b', '#38bdf8', { windowsFront: true, sideDoor: true, awning: '#dc2626', hvac: true, signBand: true }),
  city_midrise: buildingBlockScript(8.4, 6.4, 8.8, '#64748b', '#1e293b', '#38bdf8', { windowsFront: true, hvac: true, skylight: true, signBand: false }),
  city_tower: buildingBlockScript(8.2, 7.6, 15.5, '#1e293b', '#0f172a', '#22d3ee', { windowsFront: true, hvac: true, signBand: false }),
  // 3D Events
  event_cash_van: `units("m")
chassis = box(1.74, 4.55, 0.28, at=(0, 0.10, 0), z0=0.30) | mat("dark", color=(0.14,0.16,0.20), metallic=0.18, roughness=0.68)
bumper_f = box(2.08, 0.34, 0.32, at=(0, -2.32, 0), z0=0.34) | bevel(outer_rim, 0.03, segs=1) | mat("dark", color=(0.12,0.14,0.17), metallic=0.28, roughness=0.52)
bumper_r = box(2.10, 0.26, 0.22, at=(0, 2.48, 0), z0=0.34) | mat("chrome", color=(0.68,0.72,0.78), metallic=0.40, roughness=0.34)
step_l = box(0.24, 0.78, 0.32, at=(-0.98, -0.58, 0), z0=0.36) | mat("chrome", color=(0.72,0.76,0.82), metallic=0.42, roughness=0.30)
step_r = box(0.24, 0.78, 0.32, at=(0.98, -0.58, 0), z0=0.36) | mat("chrome", color=(0.72,0.76,0.82), metallic=0.42, roughness=0.30)
hood = box(1.36, 1.18, 0.76, at=(0, -1.60, 0), z0=0.56) | bevel(top_rim, 0.10, segs=1) | mat("armor_white", color=(0.82,0.84,0.87), metallic=0.12, roughness=0.44)
fender_l = box(0.38, 1.24, 0.56, at=(-0.85, -1.58, 0), z0=0.50) | bevel(top_rim, 0.08, segs=1) | mat("armor_green", color=(0.35,0.64,0.10), metallic=0.14, roughness=0.40)
fender_r = box(0.38, 1.24, 0.56, at=(0.85, -1.58, 0), z0=0.50) | bevel(top_rim, 0.08, segs=1) | mat("armor_green", color=(0.35,0.64,0.10), metallic=0.14, roughness=0.40)
grille_frame = box(1.06, 0.12, 0.62, at=(0, -2.18, 0), z0=0.64) | mat("dark", color=(0.11,0.13,0.16), metallic=0.25, roughness=0.50)
grille_slats = [box(0.06, 0.06, 0.52, at=(-0.36 + i * 0.144, -2.23, 0), z0=0.69) for i in range(6)] | mat("chrome", color=(0.76,0.80,0.86), metallic=0.45, roughness=0.28)
head_l = box(0.28, 0.10, 0.20, at=(-0.80, -2.20, 0), z0=0.72) | mat("hl", color=(1.0,0.94,0.68), metallic=0.05, roughness=0.20)
head_r = box(0.28, 0.10, 0.20, at=(0.80, -2.20, 0), z0=0.72) | mat("hl", color=(1.0,0.94,0.68), metallic=0.05, roughness=0.20)
pole_l = cyl(0.025, 0.78, segs=6, at=(-1.00, -2.22, 0.66)) | mat("dark", color=(0.10,0.12,0.15), metallic=0.20, roughness=0.50)
pole_r = cyl(0.025, 0.78, segs=6, at=(1.00, -2.22, 0.66)) | mat("dark", color=(0.10,0.12,0.15), metallic=0.20, roughness=0.50)
cab = box(1.94, 1.06, 1.56, at=(0, -0.58, 0), z0=0.56) | bevel(top_rim, 0.05, segs=1) | mat("armor_white", color=(0.84,0.86,0.89), metallic=0.12, roughness=0.42)
cab_visor = box(2.04, 1.24, 0.18, at=(0, -0.66, 0), z0=2.04) | bevel(outer_rim, 0.03, segs=1) | mat("armor_dark", color=(0.10,0.22,0.13), metallic=0.16, roughness=0.48)
wind_l = box(0.70, 0.10, 0.44, at=(-0.44, -1.10, 0), z0=1.42) | mat("win_glass", color=(0.09,0.14,0.20), metallic=0.25, roughness=0.22)
wind_r = box(0.70, 0.10, 0.44, at=(0.44, -1.10, 0), z0=1.42) | mat("win_glass", color=(0.09,0.14,0.20), metallic=0.25, roughness=0.22)
side_win_l = box(0.08, 0.64, 0.46, at=(-0.97, -0.62, 0), z0=1.42) | mat("win_glass", color=(0.09,0.14,0.20), metallic=0.25, roughness=0.22)
side_win_r = box(0.08, 0.64, 0.46, at=(0.97, -0.62, 0), z0=1.42) | mat("win_glass", color=(0.09,0.14,0.20), metallic=0.25, roughness=0.22)
mirror_arm_l = box(0.24, 0.05, 0.05, at=(-1.08, -1.00, 0), z0=1.62) | mat("dark", color=(0.12,0.14,0.17), metallic=0.35, roughness=0.36)
mirror_arm_r = box(0.24, 0.05, 0.05, at=(1.08, -1.00, 0), z0=1.62) | mat("dark", color=(0.12,0.14,0.17), metallic=0.35, roughness=0.36)
mirror_l = cyl(0.11, 0.06, segs=8, axis=y, at=(-1.20, -1.02, 1.62)) | mat("chrome", color=(0.82,0.86,0.90), metallic=0.55, roughness=0.20)
mirror_r = cyl(0.11, 0.06, segs=8, axis=y, at=(1.20, -1.02, 1.62)) | mat("chrome", color=(0.82,0.86,0.90), metallic=0.55, roughness=0.20)
vault = box(2.08, 2.52, 1.84, at=(0, 1.18, 0), z0=0.56) | bevel(outer_rim, 0.05, segs=1) | mat("armor_white", color=(0.83,0.85,0.88), metallic=0.14, roughness=0.42)
vault_cap = box(2.14, 2.60, 0.24, at=(0, 1.18, 0), z0=2.34) | bevel(top_rim, 0.04, segs=1) | mat("armor_dark", color=(0.10,0.22,0.13), metallic=0.16, roughness=0.48)
vault_band = box(2.12, 2.54, 0.56, at=(0, 1.18, 0), z0=0.68) | mat("armor_green", color=(0.35,0.64,0.10), metallic=0.14, roughness=0.40)
vault_stripe = box(2.13, 2.54, 0.12, at=(0, 1.18, 0), z0=1.24) | mat("gold", color=(0.98,0.76,0.16), metallic=0.28, roughness=0.28)
vault_win_fl = box(0.08, 0.42, 0.34, at=(-1.03, 0.56, 0), z0=1.74) | mat("win_glass", color=(0.09,0.14,0.20), metallic=0.25, roughness=0.22)
vault_win_fr = box(0.08, 0.42, 0.34, at=(1.03, 0.56, 0), z0=1.74) | mat("win_glass", color=(0.09,0.14,0.20), metallic=0.25, roughness=0.22)
vault_slit_l = box(0.08, 0.16, 0.38, at=(-1.03, 1.62, 0), z0=1.72) | mat("dark", color=(0.11,0.13,0.16), metallic=0.22, roughness=0.50)
vault_slit_r = box(0.08, 0.16, 0.38, at=(1.03, 1.62, 0), z0=1.72) | mat("dark", color=(0.11,0.13,0.16), metallic=0.22, roughness=0.50)
rear_doors = box(1.76, 0.10, 1.56, at=(0, 2.42, 0), z0=0.68) | mat("armor_white", color=(0.76,0.79,0.83), metallic=0.18, roughness=0.44)
rear_lock = box(0.10, 0.12, 1.48, at=(0, 2.45, 0), z0=0.72) | mat("chrome", color=(0.74,0.78,0.84), metallic=0.45, roughness=0.28)
tail_l = box(0.28, 0.08, 0.22, at=(-0.78, 2.46, 0), z0=0.76) | mat("tl", color=(0.94,0.26,0.26), metallic=0.05, roughness=0.22)
tail_r = box(0.28, 0.08, 0.22, at=(0.78, 2.46, 0), z0=0.76) | mat("tl", color=(0.94,0.26,0.26), metallic=0.05, roughness=0.22)
beacon_base = box(0.92, 0.26, 0.10, at=(0, -0.45, 0), z0=2.22) | mat("dark", color=(0.12,0.14,0.18), metallic=0.25, roughness=0.45)
beacon_l = box(0.38, 0.22, 0.18, at=(-0.26, -0.45, 0), z0=2.30) | mat("beacon", color=(0.98,0.76,0.14), metallic=0.06, roughness=0.20)
beacon_r = box(0.38, 0.22, 0.18, at=(0.26, -0.45, 0), z0=2.30) | mat("ev_blue", color=(0.22,0.74,0.97), metallic=0.06, roughness=0.20)
def aw(wx, wy, wz) = (cyl(0.42, 0.30, segs=12, axis=x, at=(wx, wy, wz)) | mat("tire", color=(0.10,0.11,0.14), metallic=0.05, roughness=0.90)) | add(cyl(0.25, 0.33, segs=10, axis=x, at=(wx, wy, wz)) | mat("chrome", color=(0.82,0.86,0.90), metallic=0.52, roughness=0.24)) | pivot("center")
Wheel_FL = aw(-0.92, -1.56, 0.42)
Wheel_FR = aw(0.92, -1.56, 0.42)
Wheel_RL = aw(-0.92, 1.38, 0.42)
Wheel_RR = aw(0.92, 1.38, 0.42)`,
  event_sky_blimp: `units("m")\nenv = sphere(1.45, segs=14, rings=10) | scale(0.95, 2.35, 0.90) | move(0, 0, 1.50) | mat("gold", color=(0.98,0.76,0.14), metallic=0.22, roughness=0.30)\nband = cyl(1.36, 0.58, segs=14, axis=y, at=(0, 0, 1.50)) | mat("amber_dark", color=(0.16,0.20,0.28), metallic=0.14, roughness=0.45)\nfin_t = box(0.12, 1.05, 0.72, at=(0, 2.55, 0), z0=1.80) | mat("amber", color=(0.98,0.52,0.10), metallic=0.12, roughness=0.42)\nfin_l = box(0.82, 0.95, 0.10, at=(-1.05, 2.55, 0), z0=1.45) | mat("amber", color=(0.98,0.52,0.10), metallic=0.12, roughness=0.42)\nfin_r = box(0.82, 0.95, 0.10, at=(1.05, 2.55, 0), z0=1.45) | mat("amber", color=(0.98,0.52,0.10), metallic=0.12, roughness=0.42)\ngondola = box(0.62, 1.35, 0.42, at=(0, -0.1, 0), z0=0.0) | mat("dark", color=(0.14,0.18,0.26), metallic=0.14, roughness=0.45)`,
  // Detailed cheerful Inflatable Air Dancer variants (hierarchical animation nodes!)
  tube_man_a: `units("m")
Base_Blower = (cyl(0.46, 0.34, segs=8, z0=0) | add(cyl(0.32, 0.16, segs=8, z0=0.34))) | mat("blower", color=(0.14,0.18,0.24), metallic=0.22, roughness=0.48)
Torso_Lower = cyl(0.28, 0.85, segs=10, z0=0.48) | mat("tm_main", color=(0.06,0.78,0.52), metallic=0.04, roughness=0.62)
Torso_Mid = cyl(0.26, 0.85, segs=10, z0=1.30) | mat("tm_stripe", color=(0.98,0.78,0.14), metallic=0.04, roughness=0.62)
Torso_Upper = cyl(0.24, 0.85, segs=10, z0=2.12) | mat("tm_main", color=(0.06,0.78,0.52), metallic=0.04, roughness=0.62)
Head = (cyl(0.24, 0.56, segs=10, z0=2.94) | add(box(0.08, 0.06, 0.10, at=(-0.09, -0.24, 3.24))) | add(box(0.08, 0.06, 0.10, at=(0.09, -0.24, 3.24))) | add(box(0.22, 0.06, 0.06, at=(0, -0.24, 3.06)))) | mat("tm_main", color=(0.06,0.78,0.52), metallic=0.04, roughness=0.60)
Head_Hair = (box(0.06, 0.06, 0.28, at=(-0.10, 0, 3.60)) | add(box(0.06, 0.06, 0.34, at=(0, 0, 3.63))) | add(box(0.06, 0.06, 0.28, at=(0.10, 0, 3.60)))) | mat("tm_stripe", color=(0.98,0.78,0.14), metallic=0.04, roughness=0.62)
Arm_L_Base = cyl(0.095, 0.68, segs=8, z0=0) | rot(0, -90, 0) | move(-0.24, 0, 2.74) | mat("tm_stripe", color=(0.98,0.78,0.14), metallic=0.04, roughness=0.62)
Arm_L_Tip = cyl(0.085, 0.62, segs=8, z0=0) | rot(0, -90, 0) | move(-0.90, 0, 2.74) | mat("tm_main", color=(0.06,0.78,0.52), metallic=0.04, roughness=0.62)
Arm_R_Base = cyl(0.095, 0.68, segs=8, z0=0) | rot(0, 90, 0) | move(0.24, 0, 2.74) | mat("tm_stripe", color=(0.98,0.78,0.14), metallic=0.04, roughness=0.62)
Arm_R_Tip = cyl(0.085, 0.62, segs=8, z0=0) | rot(0, 90, 0) | move(0.90, 0, 2.74) | mat("tm_main", color=(0.06,0.78,0.52), metallic=0.04, roughness=0.62)`,
  tube_man_b: `units("m")
Base_Blower = (cyl(0.46, 0.34, segs=8, z0=0) | add(cyl(0.32, 0.16, segs=8, z0=0.34))) | mat("blower", color=(0.14,0.18,0.24), metallic=0.22, roughness=0.48)
Torso_Lower = cyl(0.28, 0.85, segs=10, z0=0.48) | mat("tm_main", color=(0.96,0.32,0.46), metallic=0.04, roughness=0.62)
Torso_Mid = cyl(0.26, 0.85, segs=10, z0=1.30) | mat("tm_stripe", color=(0.98,0.86,0.24), metallic=0.04, roughness=0.62)
Torso_Upper = cyl(0.24, 0.85, segs=10, z0=2.12) | mat("tm_main", color=(0.96,0.32,0.46), metallic=0.04, roughness=0.62)
Head = (cyl(0.24, 0.56, segs=10, z0=2.94) | add(box(0.08, 0.06, 0.10, at=(-0.09, -0.24, 3.24))) | add(box(0.08, 0.06, 0.10, at=(0.09, -0.24, 3.24))) | add(box(0.22, 0.06, 0.06, at=(0, -0.24, 3.06)))) | mat("tm_main", color=(0.96,0.32,0.46), metallic=0.04, roughness=0.60)
Head_Hair = (box(0.06, 0.06, 0.28, at=(-0.10, 0, 3.60)) | add(box(0.06, 0.06, 0.34, at=(0, 0, 3.63))) | add(box(0.06, 0.06, 0.28, at=(0.10, 0, 3.60)))) | mat("tm_stripe", color=(0.98,0.86,0.24), metallic=0.04, roughness=0.62)
Arm_L_Base = cyl(0.095, 0.68, segs=8, z0=0) | rot(0, -90, 0) | move(-0.24, 0, 2.74) | mat("tm_stripe", color=(0.98,0.86,0.24), metallic=0.04, roughness=0.62)
Arm_L_Tip = cyl(0.085, 0.62, segs=8, z0=0) | rot(0, -90, 0) | move(-0.90, 0, 2.74) | mat("tm_main", color=(0.96,0.32,0.46), metallic=0.04, roughness=0.62)
Arm_R_Base = cyl(0.095, 0.68, segs=8, z0=0) | rot(0, 90, 0) | move(0.24, 0, 2.74) | mat("tm_stripe", color=(0.98,0.86,0.24), metallic=0.04, roughness=0.62)
Arm_R_Tip = cyl(0.085, 0.62, segs=8, z0=0) | rot(0, 90, 0) | move(0.90, 0, 2.74) | mat("tm_main", color=(0.96,0.32,0.46), metallic=0.04, roughness=0.62)`,
  tube_man_c: `units("m")
Base_Blower = (cyl(0.46, 0.34, segs=8, z0=0) | add(cyl(0.32, 0.16, segs=8, z0=0.34))) | mat("blower", color=(0.14,0.18,0.24), metallic=0.22, roughness=0.48)
Torso_Lower = cyl(0.28, 0.85, segs=10, z0=0.48) | mat("tm_main", color=(0.20,0.72,0.98), metallic=0.04, roughness=0.62)
Torso_Mid = cyl(0.26, 0.85, segs=10, z0=1.30) | mat("tm_stripe", color=(0.98,0.72,0.06), metallic=0.04, roughness=0.62)
Torso_Upper = cyl(0.24, 0.85, segs=10, z0=2.12) | mat("tm_main", color=(0.20,0.72,0.98), metallic=0.04, roughness=0.62)
Head = (cyl(0.24, 0.56, segs=10, z0=2.94) | add(box(0.08, 0.06, 0.10, at=(-0.09, -0.24, 3.24))) | add(box(0.08, 0.06, 0.10, at=(0.09, -0.24, 3.24))) | add(box(0.22, 0.06, 0.06, at=(0, -0.24, 3.06)))) | mat("tm_main", color=(0.20,0.72,0.98), metallic=0.04, roughness=0.60)
Head_Hair = (box(0.06, 0.06, 0.28, at=(-0.10, 0, 3.60)) | add(box(0.06, 0.06, 0.34, at=(0, 0, 3.63))) | add(box(0.06, 0.06, 0.28, at=(0.10, 0, 3.60)))) | mat("tm_stripe", color=(0.98,0.72,0.06), metallic=0.04, roughness=0.62)
Arm_L_Base = cyl(0.095, 0.68, segs=8, z0=0) | rot(0, -90, 0) | move(-0.24, 0, 2.74) | mat("tm_stripe", color=(0.98,0.72,0.06), metallic=0.04, roughness=0.62)
Arm_L_Tip = cyl(0.085, 0.62, segs=8, z0=0) | rot(0, -90, 0) | move(-0.90, 0, 2.74) | mat("tm_main", color=(0.20,0.72,0.98), metallic=0.04, roughness=0.62)
Arm_R_Base = cyl(0.095, 0.68, segs=8, z0=0) | rot(0, 90, 0) | move(0.24, 0, 2.74) | mat("tm_stripe", color=(0.98,0.72,0.06), metallic=0.04, roughness=0.62)
Arm_R_Tip = cyl(0.085, 0.62, segs=8, z0=0) | rot(0, 90, 0) | move(0.90, 0, 2.74) | mat("tm_main", color=(0.20,0.72,0.98), metallic=0.04, roughness=0.62)`,
  event_briefcase: `units("m")\ncase_b = box(0.92, 0.30, 0.64, z0=0) | bevel(outer_rim, 0.04, segs=1) | mat("leather", color=(0.48,0.26,0.12), metallic=0.08, roughness=0.52)\nclasp_l = box(0.12, 0.34, 0.10, at=(-0.24, 0, 0), z0=0.52) | mat("gold", color=(0.98,0.78,0.18), metallic=0.28, roughness=0.28)\nclasp_r = box(0.12, 0.34, 0.10, at=(0.24, 0, 0), z0=0.52) | mat("gold", color=(0.98,0.78,0.18), metallic=0.28, roughness=0.28)\nhandle = box(0.32, 0.08, 0.16, at=(0, 0, 0), z0=0.62) | mat("gold", color=(0.98,0.78,0.18), metallic=0.28, roughness=0.28)`
};

const SLOT_BUILDINGS = {
  car_showroom: buildingBlockScript(5.6, 3.2, 2.8, '#cfd6df', '#1e293b', '#38bdf8', { windowsFront: true, sideDoor: true, hvac: true, canopy: true, skylight: true }),
  promo_plaza: `units("m")\nbase = box(2.4, 2.2, 0.40, z0=0) | mat("conc", color=(0.30,0.34,0.40), metallic=0.05, roughness=0.86)\npost = box(0.95, 0.55, 3.60, z0=0.40) | mat("dark", color=(0.12,0.15,0.20), metallic=0.14, roughness=0.52)\nscreen = box(1.85, 0.24, 1.85, at=(0, -0.32, 0), z0=2.35) | mat("led", color=(0.98,0.72,0.05), metallic=0.06, roughness=0.24)`,
  roadside_fuel: coreFuelScript(2),
  roadside_market: buildingBlockScript(4.8, 3.2, 2.5, '#f5e9dc', '#3b2f2f', '#fb7185', { windowsFront: true, sideDoor: true, awning: '#fb7185', terrace: true }),
  driver_cafe: buildingBlockScript(5.0, 3.4, 2.6, '#eadbc8', '#334155', '#fbbf24', { windowsFront: true, sideDoor: true, awning: '#d97706', terrace: true }),
  dispatch_hub: buildingBlockScript(4.8, 3.4, 3.1, '#cbd5e1', '#1e293b', '#10b981', { windowsFront: true, sideDoor: true, hvac: true, upperFloor: true }),
  logistics_depot: buildingBlockScript(5.4, 3.6, 2.8, '#475569', '#1e293b', '#ffb800', { windowsFront: false, sideDoor: true, garageBays: 2, hvac: true }),
  tire_center: buildingBlockScript(6.2, 3.8, 2.9, '#334155', '#1e293b', '#f97316', { windowsFront: false, sideDoor: true, garageBays: 2, hvac: true }),
  training_academy: buildingBlockScript(5.4, 3.4, 2.9, '#cbd5e1', '#1e293b', '#38bdf8', { windowsFront: true, sideDoor: true, canopy: true, upperFloor: false }),
  park_hq: buildingBlockScript(5.4, 3.6, 3.4, '#e2e8f0', '#0f172a', '#fbbf24', { windowsFront: true, sideDoor: true, canopy: true, upperFloor: true, skylight: true }),
  med_station: buildingBlockScript(4.8, 3.4, 2.7, '#f1f5f9', '#334155', '#ef4444', { windowsFront: true, sideDoor: true, canopy: true, hvac: true }),
  towing_depot: buildingBlockScript(5.4, 3.6, 2.9, '#3b4252', '#1e293b', '#f59e0b', { windowsFront: false, sideDoor: true, garageBays: 2, hvac: true }),
  street_bistro: buildingBlockScript(5.0, 3.4, 2.6, '#fce7d2', '#7c2d12', '#f59e0b', { windowsFront: true, sideDoor: true, awning: '#dc2626', terrace: true }),
  street_boutique: buildingBlockScript(5.2, 3.4, 2.9, '#fce7f3', '#334155', '#ec4899', { windowsFront: true, sideDoor: true, canopy: true, awning: '#ec4899' }),
  ev_supercharger: `units("m")\nplinth = box(5.8, 4.0, 0.16, z0=0) | mat("conc", color=(0.30,0.34,0.40), metallic=0.05, roughness=0.86)\ncanopy = box(5.6, 3.2, 0.24, z0=3.05) | bevel(outer_rim, 0.03, segs=1) | mat("roof", color=(0.12,0.18,0.24), metallic=0.14, roughness=0.45)\nled = box(5.7, 3.3, 0.10, z0=3.28) | mat("accent", color=(0.06,0.78,0.52), metallic=0.08, roughness=0.25)\np1 = box(0.24, 0.24, 2.92, at=(-2.1, 0, 0), z0=0.16) | mat("col", color=(0.76,0.80,0.86), metallic=0.18, roughness=0.42)\np2 = box(0.24, 0.24, 2.92, at=(2.1, 0, 0), z0=0.16) | mat("col", color=(0.76,0.80,0.86), metallic=0.18, roughness=0.42)\nch1 = box(0.55, 0.45, 1.55, at=(-1.1, 0, 0), z0=0.16) | mat("ch", color=(0.90,0.94,0.96), metallic=0.10, roughness=0.35)\nch2 = box(0.55, 0.45, 1.55, at=(1.1, 0, 0), z0=0.16) | mat("ch", color=(0.90,0.94,0.96), metallic=0.10, roughness=0.35)`,
  vip_auto_spa: buildingBlockScript(5.6, 3.6, 3.0, '#1e293b', '#0f172a', '#22d3ee', { windowsFront: true, sideDoor: true, canopy: true, skylight: true }),
  city_billboard_hub: `units("m")\nbase = box(3.2, 2.4, 1.45, z0=0) | mat("dark", color=(0.14,0.18,0.24), metallic=0.12, roughness=0.58)\ntower = box(1.25, 1.25, 3.80, z0=1.45) | mat("dark2", color=(0.10,0.12,0.17), metallic=0.18, roughness=0.48)\nframe = box(5.4, 0.48, 2.55, at=(0, -0.42, 0), z0=3.15) | mat("dark", color=(0.08,0.10,0.15), metallic=0.14, roughness=0.42)\nsc_l = box(2.40, 0.14, 2.10, at=(-1.25, -0.68, 0), z0=3.38) | mat("led_b", color=(0.22,0.74,0.97), metallic=0.05, roughness=0.22)\nsc_r = box(2.40, 0.14, 2.10, at=(1.25, -0.68, 0), z0=3.38) | mat("led_p", color=(0.95,0.45,0.72), metallic=0.05, roughness=0.22)`,
  farmers_bazaar: buildingBlockScript(5.0, 3.4, 2.6, '#d99a6c', '#7c2d12', '#f59e0b', { windowsFront: true, sideDoor: true, awning: '#dc2626', terrace: true }),
  resort_pier: buildingBlockScript(5.2, 3.4, 2.7, '#f8fafc', '#0284c7', '#22d3ee', { windowsFront: true, sideDoor: true, canopy: true, terrace: true }),
  station_kiosk: buildingBlockScript(5.4, 3.4, 3.1, '#d6cfc2', '#1e293b', '#38bdf8', { windowsFront: true, sideDoor: true, canopy: true, upperFloor: true }),
  cargo_hub: buildingBlockScript(5.8, 3.8, 3.0, '#64748b', '#1e293b', '#ffb800', { windowsFront: false, sideDoor: true, garageBays: 2, hvac: true }),
  business_lounge: buildingBlockScript(5.2, 3.6, 3.4, '#1e293b', '#0f172a', '#22d3ee', { windowsFront: true, sideDoor: true, canopy: true, upperFloor: true }),
  heli_vip_pad: `units("m")\npad = box(5.6, 5.2, 0.24, z0=0) | bevel(top_rim, 0.04, segs=1) | mat("conc", color=(0.24,0.29,0.36), metallic=0.06, roughness=0.78)\nh_l = box(0.28, 2.40, 0.04, at=(-0.92, 0, 0), z0=0.24) | mat("amber", color=(0.98,0.74,0.08), metallic=0.05, roughness=0.40)\nh_r = box(0.28, 2.40, 0.04, at=(0.92, 0, 0), z0=0.24) | mat("amber", color=(0.98,0.74,0.08), metallic=0.05, roughness=0.40)\nh_m = box(1.85, 0.28, 0.04, at=(0, 0, 0), z0=0.24) | mat("amber", color=(0.98,0.74,0.08), metallic=0.05, roughness=0.40)\nbeacons = [cyl(0.14, 0.16, segs=8, at=(-2.45 + (i % 2) * 4.90, -2.25 + (i // 2) * 4.50, 0.24)) for i in range(4)] | mat("led", color=(0.14,0.88,0.96), metallic=0.05, roughness=0.20)\nterm = box(1.5, 2.4, 1.9, at=(2.0, 1.2, 0), z0=0.24) | mat("wall", color=(0.16,0.22,0.30), metallic=0.10, roughness=0.58)`,
  aero_express: buildingBlockScript(5.8, 3.8, 3.3, '#f1f5f9', '#0f172a', '#fbbf24', { windowsFront: true, sideDoor: true, canopy: true, upperFloor: true, skylight: true })
};

(async () => {
  const t0 = performance.now();
  const manifestPath = path.join(OUT_ROOT, 'manifest.json');
  const manifest = ONLY_FILTER && fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : { cars: {}, buildings: {}, env: {} };

  // 1. All 22 wheeled cars
  for (const cfg of CAR_DEFS) {
    if (ONLY_FILTER && !ONLY_FILTER.has(cfg.key)) continue;
    const out = path.join(CARS_DIR, `${cfg.key}.glb`);
    await buildGlb(out, carScript(cfg), cfg.key, 'cars');
    manifest.cars[cfg.key] = { path: `cars/${cfg.key}.glb`, front: '+Z' };
  }
  // 2. Helicopters
  for (const [k, isVip] of [['heli_skybell', false], ['heli_aerojet', true]]) {
    if (ONLY_FILTER && !ONLY_FILTER.has(k)) continue;
    const out = path.join(CARS_DIR, `${k}.glb`);
    await buildGlb(out, heliScript(isVip), k, 'heli');
    manifest.cars[k] = { path: `cars/${k}.glb`, front: '+Z', isHeli: true };
  }
  // 3. Core tiered buildings (4 x 3 tiers)
  if (!ONLY_FILTER) {
    for (const tier of [1, 2, 3]) {
      await buildGlb(path.join(BLD_DIR, `parking_canopy_t${tier}.glb`), coreTerminalScript(tier), `parking_canopy_t${tier}`, 'core');
      await buildGlb(path.join(BLD_DIR, `fuel_station_t${tier}.glb`), coreFuelScript(tier), `fuel_station_t${tier}`, 'core');
      await buildGlb(path.join(BLD_DIR, `car_wash_t${tier}.glb`), coreWashScript(tier), `car_wash_t${tier}`, 'core');
      await buildGlb(path.join(BLD_DIR, `workshop_t${tier}.glb`), coreWorkshopScript(tier), `workshop_t${tier}`, 'core');
    }
    manifest.buildings.parking_canopy = { tiers: ['buildings/parking_canopy_t1.glb', 'buildings/parking_canopy_t2.glb', 'buildings/parking_canopy_t3.glb'] };
    manifest.buildings.fuel_station = { tiers: ['buildings/fuel_station_t1.glb', 'buildings/fuel_station_t2.glb', 'buildings/fuel_station_t3.glb'] };
    manifest.buildings.car_wash = { tiers: ['buildings/car_wash_t1.glb', 'buildings/car_wash_t2.glb', 'buildings/car_wash_t3.glb'] };
    manifest.buildings.workshop = { tiers: ['buildings/workshop_t1.glb', 'buildings/workshop_t2.glb', 'buildings/workshop_t3.glb'] };
  }

  // 4. All optional/landmark/inflatable slot buildings
  for (const [zoneId, code] of Object.entries(SLOT_BUILDINGS)) {
    if (ONLY_FILTER && !ONLY_FILTER.has(zoneId)) continue;
    const out = path.join(BLD_DIR, `${zoneId}.glb`);
    const fileName = zoneId === 'car_showroom' ? 'auto_showroom.glb' : `${zoneId}.glb`;
    const finalOut = path.join(BLD_DIR, fileName);
    void out;
    await buildGlb(finalOut, code, zoneId, 'slot');
    manifest.buildings[zoneId] = {
      path: `buildings/${fileName}`,
      width: zoneId === 'roadside_fuel' ? 10.0 : zoneId.startsWith('inflatable_') ? 1.8 : 5.8,
      depth: zoneId === 'roadside_fuel' ? 8.5 : zoneId.startsWith('inflatable_') ? 1.8 : 4.4,
      baseY: zoneId === 'roadside_fuel' || zoneId.startsWith('inflatable_') ? 0.0 : 0.12
    };
  }

  // 5. Environment, waterfront, construction, fences, city blocks, 3D events
  for (const [name, code] of Object.entries(ENV_DEFS)) {
    if (ONLY_FILTER && !ONLY_FILTER.has(name)) continue;
    const out = path.join(ENV_DIR, `${name}.glb`);
    await buildGlb(out, code, name, 'env');
    manifest.env[name] = `env/${name}.glb`;
  }

  fs.writeFileSync(path.join(OUT_ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  const totalBytes = stats.reduce((a, s) => a + s.bytes, 0);
  const dtMs = Math.round(performance.now() - t0);
  console.log(`Generated ${stats.length} Sculta GLBs in ${dtMs} ms — TOTAL ${(totalBytes / 1024 / 1024).toFixed(2)} MB (${totalBytes} B)`);
  fs.writeFileSync(path.join(ROOT, 'tools', 'sculta', 'asset_stats.json'), JSON.stringify({ totalBytes, count: stats.length, items: stats }, null, 2));
})().catch((e) => { console.error(e); process.exit(1); });

// js/textures3d.js
// Cached procedural low-poly / toy-diorama CanvasTextures (256-512px) with shared flags & GPU anisotropy.

import * as THREE from './vendor/three.module.min.js';

const texCache = new Map();
let maxAniso = 2;

export function setTextureMaxAnisotropy(rendererMaxAniso = 2) {
  maxAniso = Math.max(1, Math.min(4, Math.floor(rendererMaxAniso || 2)));
  for (const tex of texCache.values()) {
    if (tex && tex.isTexture) {
      tex.anisotropy = maxAniso;
      tex.needsUpdate = true;
    }
  }
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  return cvs;
}

function finalizeTex(cvs, { repeatX = 1, repeatY = 1, srgb = true, clamp = false } = {}) {
  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  if (srgb && 'SRGBColorSpace' in THREE) tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  return tex;
}

function seededRand(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function cached(key, factory) {
  if (texCache.has(key)) return texCache.get(key);
  const val = factory();
  texCache.set(key, val);
  return val;
}

// --- ROADS, PAVERS & GROUND ---

export const sharedSnowUniform = { value: 0 };

// World-space XZ UV tiling (stops stretched/smeared road textures on any aspect ratio & InstancedMesh)
// + progressive upward-facing winter snow accumulation across ground, roads, roofs & GLBs.
export function applyWorldSurfaceShader(mat, { worldTileScale = 0, snowStrength = 0.85, isGround = false } = {}) {
  if (!mat || mat.userData?.snowShaderApplied) return mat;
  mat.userData = { ...(mat.userData || {}), snowShaderApplied: true };
  const cacheKey = `ws_${worldTileScale.toFixed(3)}_${snowStrength.toFixed(2)}_${isGround ? 1 : 0}`;
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSnowAmount = sharedSnowUniform;
    shader.uniforms.uSnowStrength = { value: snowStrength };
    shader.uniforms.uWorldTileScale = { value: worldTileScale };
    shader.uniforms.uIsSnowGround = { value: isGround ? 1.0 : 0.0 };
    shader.vertexShader =
      'varying vec2 vSnowWorldXZ;\nvarying vec3 vSnowWorldN;\n' +
      shader.vertexShader
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 sWp = vec4( transformed, 1.0 );
          vec3 sWn = objectNormal;
          #ifdef USE_INSTANCING
            sWp = instanceMatrix * sWp;
            sWn = mat3( instanceMatrix ) * sWn;
          #endif
          sWp = modelMatrix * sWp;
          vSnowWorldXZ = sWp.xz;
          vSnowWorldN = normalize( mat3( modelMatrix ) * sWn );`
        );
    shader.fragmentShader =
      'uniform float uSnowAmount;\nuniform float uSnowStrength;\nuniform float uWorldTileScale;\nuniform float uIsSnowGround;\nvarying vec2 vSnowWorldXZ;\nvarying vec3 vSnowWorldN;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec2 sMapUv = uWorldTileScale > 0.0 ? (vSnowWorldXZ * uWorldTileScale) : vMapUv;
          diffuseColor *= texture2D( map, sMapUv );
        #endif
        if ( uSnowAmount > 0.005 ) {
          float sUp = smoothstep( 0.56, 0.88, vSnowWorldN.y );
          float sNoise = 0.5 + 0.3 * sin( vSnowWorldXZ.x * 0.23 + vSnowWorldXZ.y * 0.17 )
                       + 0.2 * cos( vSnowWorldXZ.x * 0.61 - vSnowWorldXZ.y * 0.47 );
          float sEdge = smoothstep( 1.05 - uSnowAmount * 1.25, 1.18 - uSnowAmount * 0.85, sNoise );
          float sMask = clamp( sUp * uSnowStrength * mix( sEdge, 1.0, uSnowAmount * 0.95 ) * uSnowAmount, 0.0, 0.96 );
          vec3 sTint = uIsSnowGround > 0.5 ? vec3( 0.93, 0.96, 0.99 ) : vec3( 0.90, 0.94, 0.98 );
          diffuseColor.rgb = mix( diffuseColor.rgb, sTint, sMask );
        }`
      );
  };
  mat.needsUpdate = true;
  return mat;
}

export function getAsphaltTexture() {
  return cached('asphalt', () => {
    const cvs = makeCanvas(512, 512);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    const rnd = seededRand(101);
    // Pure isotropic fine asphalt grain (zero directional tire tracks or curb stripes!)
    ctx.fillStyle = '#4f5866';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 16000; i += 1) {
      const bright = rnd() > 0.46;
      const sz = rnd() > 0.82 ? 2 : 1;
      ctx.fillStyle = bright
        ? `rgba(176,186,202,${0.045 + rnd() * 0.065})`
        : `rgba(28,33,40,${0.055 + rnd() * 0.075})`;
      ctx.fillRect(rnd() * 512, rnd() * 512, sz, sz);
    }
    return finalizeTex(cvs, { repeatX: 1, repeatY: 1 });
  });
}

export function getParkingYardTexture() {
  return cached('parking_yard', () => {
    const cvs = makeCanvas(512, 512);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    const rnd = seededRand(202);
    ctx.fillStyle = '#5a6372';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(30,36,46,0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    for (let i = 0; i < 11000; i += 1) {
      const bright = rnd() > 0.48;
      ctx.fillStyle = bright
        ? `rgba(205,212,222,${0.04 + rnd() * 0.055})`
        : `rgba(34,40,48,${0.05 + rnd() * 0.06})`;
      ctx.fillRect(rnd() * 512, rnd() * 512, 2, 2);
    }
    return finalizeTex(cvs, { repeatX: 1, repeatY: 1 });
  });
}

export function getWaterRippleTexture(variant = 0) {
  return cached(`water_ripple_${variant}`, () => {
    const cvs = makeCanvas(256, 256);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    const rnd = seededRand(variant === 0 ? 707 : 808);
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = variant === 0 ? '#1d9bc4' : 'rgba(186,230,253,0.18)';
    if (variant === 0) ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < (variant === 0 ? 110 : 65); i += 1) {
      const x = rnd() * 256;
      const y = rnd() * 256;
      const w = 16 + rnd() * 34;
      const h = 3 + rnd() * 4;
      ctx.fillStyle = variant === 0
        ? (rnd() > 0.5 ? 'rgba(125,211,252,0.22)' : 'rgba(14,116,144,0.26)')
        : 'rgba(224,242,254,0.32)';
      ctx.fillRect(x, y, w, h);
    }
    return finalizeTex(cvs, { repeatX: 12, repeatY: 4 });
  });
}

export function getSidewalkTexture() {
  return cached('sidewalk', () => {
    const cvs = makeCanvas(256, 256);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    const rnd = seededRand(303);
    ctx.fillStyle = '#c8c4bc';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        const shade = Math.round((rnd() - 0.5) * 14);
        ctx.fillStyle = `rgb(${202 + shade},${198 + shade},${190 + shade})`;
        ctx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
    for (let i = 0; i < 1200; i += 1) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(60,55,50,0.06)';
      ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
    return finalizeTex(cvs, { repeatX: 4, repeatY: 4 });
  });
}

export function getGrassTexture() {
  return cached('grass', () => {
    const cvs = makeCanvas(512, 512);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    const rnd = seededRand(404);
    ctx.fillStyle = '#538343';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle lawn strips (zero muddy dark olive blobs)
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = (y / 64) % 2 === 0 ? 'rgba(255,250,200,0.035)' : 'rgba(28,58,20,0.035)';
      ctx.fillRect(0, y, 512, 32);
    }
    // Fine stylized grass blade strokes
    for (let i = 0; i < 3800; i += 1) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const r = rnd();
      ctx.fillStyle = r < 0.5 ? 'rgba(98,150,74,0.32)' : 'rgba(66,110,50,0.24)';
      ctx.fillRect(x, y, 1.8, 3.5 + rnd() * 2.5);
    }
    return finalizeTex(cvs, { repeatX: 16, repeatY: 16 });
  });
}

// --- BUILDING FACADES (PAIRED DIFFUSE + WINDOW EMISSIVE) & ROOFS ---

export function getFacadeTextures(style = 'stucco') {
  return cached(`facade_${style}`, () => {
    const dif = makeCanvas(256, 256);
    const emi = makeCanvas(256, 256);
    if (!dif || !emi) return { map: null, emissiveMap: null };
    const ctx = dif.getContext('2d');
    const ectx = emi.getContext('2d');
    const rnd = seededRand(style.charCodeAt(0) * 131 + style.charCodeAt(1) * 17);

    // Base surface
    if (style === 'brick') {
      ctx.fillStyle = '#d4d0cb';
      ctx.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 16; row += 1) {
        const y = row * 16;
        const off = row % 2 === 0 ? 0 : 16;
        for (let col = -1; col < 9; col += 1) {
          const v = Math.round((rnd() - 0.5) * 22);
          ctx.fillStyle = `rgb(${215 + v},${198 + v},${188 + v})`;
          ctx.fillRect(col * 32 + off + 1, y + 1, 30, 14);
        }
      }
    } else if (style === 'glass') {
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, '#c8d6e5');
      grad.addColorStop(0.5, '#dde8f2');
      grad.addColorStop(1, '#b8cadb');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      // Mullion grid
      ctx.fillStyle = 'rgba(70,92,118,0.32)';
      for (let i = 0; i <= 256; i += 32) {
        ctx.fillRect(i, 0, 3, 256);
        ctx.fillRect(0, i, 256, 4);
      }
    } else if (style === 'concrete') {
      ctx.fillStyle = '#e5e2dc';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(80,84,92,0.18)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
      }
      for (let i = 0; i < 900; i += 1) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(60,60,65,0.06)';
        ctx.fillRect(rnd() * 256, rnd() * 256, 3, 3);
      }
    } else {
      // stucco
      ctx.fillStyle = '#ede7dc';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1400; i += 1) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,250,235,0.12)' : 'rgba(130,115,95,0.07)';
        ctx.fillRect(rnd() * 256, rnd() * 256, 3, 2);
      }
    }

    // Window bays + paired night emissive map
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 256, 256);
    const cols = style === 'glass' ? 4 : 4;
    const rows = style === 'glass' ? 4 : 3;
    const cellW = 256 / cols;
    const cellH = 256 / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const padX = style === 'glass' ? 5 : 14;
        const padY = style === 'glass' ? 7 : 15;
        const wx = c * cellW + padX;
        const wy = r * cellH + padY;
        const ww = cellW - padX * 2;
        const wh = cellH - padY * 2;
        // Frame + sill
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        // Daylight glass gradient
        const wg = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        wg.addColorStop(0, '#60a5fa');
        wg.addColorStop(0.5, '#3b82f6');
        wg.addColorStop(1, '#1e40af');
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);
        // Specular diagonal glint
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.moveTo(wx + 2, wy + 2);
        ctx.lineTo(wx + ww * 0.45, wy + 2);
        ctx.lineTo(wx + 2, wy + wh * 0.55);
        ctx.closePath();
        ctx.fill();
        // Sill
        ctx.fillStyle = 'rgba(50,55,65,0.35)';
        ctx.fillRect(wx - 3, wy + wh + 1, ww + 6, 4);
        // Paired night window glow (~68% lit for cozy readable night city)
        if (rnd() < 0.68) {
          const eg = ectx.createLinearGradient(wx, wy, wx, wy + wh);
          const warm = rnd() < 0.78;
          eg.addColorStop(0, warm ? '#fde68a' : '#bae6fd');
          eg.addColorStop(1, warm ? '#f59e0b' : '#38bdf8');
          ectx.fillStyle = eg;
          ectx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
        }
      }
    }

    return {
      map: finalizeTex(dif, { repeatX: 1, repeatY: 1 }),
      emissiveMap: finalizeTex(emi, { repeatX: 1, repeatY: 1 })
    };
  });
}

export function getRoofTexture(style = 'metal') {
  return cached(`roof_${style}`, () => {
    const cvs = makeCanvas(128, 128);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    const rnd = seededRand(style.charCodeAt(0) * 73);
    ctx.fillStyle = '#dde1e8';
    ctx.fillRect(0, 0, 128, 128);
    if (style === 'tile') {
      for (let y = 0; y < 128; y += 16) {
        for (let x = 0; x < 128; x += 16) {
          const sh = Math.round((rnd() - 0.5) * 18);
          ctx.fillStyle = `rgb(${212 + sh},${210 + sh},${214 + sh})`;
          ctx.fillRect(x + 1, y + 1, 14, 14);
        }
      }
    } else if (style === 'wood') {
      for (let y = 0; y < 128; y += 16) {
        const sh = Math.round((rnd() - 0.5) * 20);
        ctx.fillStyle = `rgb(${218 + sh},${196 + sh},${168 + sh})`;
        ctx.fillRect(0, y, 128, 15);
      }
    } else {
      // ribbed standing-seam metal / gravel membrane
      for (let x = 0; x < 128; x += 16) {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, 0, 2, 128);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + 2, 0, 2, 128);
      }
      for (let i = 0; i < 400; i += 1) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(20,25,35,0.06)';
        ctx.fillRect(rnd() * 128, rnd() * 128, 2, 2);
      }
    }
    return finalizeTex(cvs, { repeatX: 2, repeatY: 2 });
  });
}

export function getAwningTexture(colorHex = '#ef4444') {
  return cached(`awning_${colorHex}`, () => {
    const cvs = makeCanvas(128, 64);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    for (let x = 0; x < 128; x += 16) {
      ctx.fillStyle = (x / 16) % 2 === 0 ? colorHex : '#fffaf0';
      ctx.fillRect(x, 0, 16, 64);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, 54, 128, 10);
    return finalizeTex(cvs, { repeatX: 2, repeatY: 1, clamp: false });
  });
}

// --- VEHICLE TEXTURES ---

export function getCarPaintTexture(wearTier = 0, isExclusive = false) {
  const key = `carpaint_${isExclusive ? 'ex' : 'std'}_w${wearTier}`;
  return cached(key, () => {
    const cvs = makeCanvas(256, 256);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    const rnd = seededRand(900 + wearTier * 37 + (isExclusive ? 5 : 0));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    // Subtle metallic flake (clean & glossy for tier 0 / exclusive)
    if (wearTier === 0 || isExclusive) {
      for (let i = 0; i < 600; i += 1) {
        ctx.fillStyle = `rgba(255,255,255,${0.03 + rnd() * 0.04})`;
        ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
      }
      // Exclusive gets subtle sheen bands; never rust
      if (isExclusive && wearTier >= 1) {
        ctx.fillStyle = 'rgba(195,185,172,0.14)';
        ctx.fillRect(0, 180, 256, 76);
      }
      return finalizeTex(cvs, { repeatX: 1, repeatY: 1 });
    }
    if (wearTier === 1) {
      // Light road dust & muted sheen
      ctx.fillStyle = 'rgba(182,168,148,0.16)';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i += 1) {
        ctx.fillStyle = `rgba(120,104,84,${0.05 + rnd() * 0.08})`;
        ctx.fillRect(rnd() * 256, rnd() * 256, 3, 2);
      }
      return finalizeTex(cvs, { repeatX: 1, repeatY: 1 });
    }
    // wearTier >= 2: faded paint + tasteful edge rust + primer speckles (non-exclusive only)
    ctx.fillStyle = 'rgba(155,142,126,0.28)';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 36; i += 1) {
      const rx = rnd() * 256;
      const ry = rnd() > 0.35 ? 190 + rnd() * 62 : rnd() * 256;
      const rr = 6 + rnd() * 18;
      const g = ctx.createRadialGradient(rx, ry, 1, rx, ry, rr);
      g.addColorStop(0, 'rgba(124,62,32,0.62)');
      g.addColorStop(1, 'rgba(124,62,32,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Slight mismatched primer edge strip
    ctx.fillStyle = 'rgba(115,120,128,0.22)';
    ctx.fillRect(0, 224, 256, 32);
    return finalizeTex(cvs, { repeatX: 1, repeatY: 1 });
  });
}

export function getCarGlassTexture() {
  return cached('car_glass', () => {
    const cvs = makeCanvas(128, 128);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, '#93c5fd');
    g.addColorStop(0.55, '#3b82f6');
    g.addColorStop(1, '#1e293b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    // Crisp diagonal glint
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(52, 0);
    ctx.lineTo(0, 74);
    ctx.lineTo(0, 36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(80, 0);
    ctx.lineTo(0, 114);
    ctx.lineTo(0, 94);
    ctx.closePath();
    ctx.fill();
    return finalizeTex(cvs, { repeatX: 1, repeatY: 1, clamp: true });
  });
}

export function getTaxiCheckTexture() {
  return cached('taxi_check', () => {
    const cvs = makeCanvas(128, 32);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, 0, 128, 32);
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        if ((r + c) % 2 === 0) {
          ctx.fillStyle = '#111827';
          ctx.fillRect(c * 16, r * 16, 16, 16);
        }
      }
    }
    return finalizeTex(cvs, { repeatX: 1, repeatY: 1 });
  });
}

export function getTireTreadTexture() {
  return cached('tire_tread', () => {
    const cvs = makeCanvas(64, 64);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#1e222a';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#0f1218';
    for (let y = 0; y < 64; y += 8) {
      ctx.fillRect(4, y, 22, 3);
      ctx.fillRect(38, y + 3, 22, 3);
    }
    return finalizeTex(cvs, { repeatX: 1, repeatY: 3 });
  });
}

export function getCarbonTexture() {
  return cached('carbon', () => {
    const cvs = makeCanvas(64, 64);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#181c24';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#272c38' : '#11151d';
        ctx.fillRect(x, y, 7, 7);
      }
    }
    return finalizeTex(cvs, { repeatX: 2, repeatY: 2 });
  });
}

// --- REUSABLE SOFT CONTACT SHADOWS ---

export function getContactShadowTexture(shape = 'rect') {
  return cached(`contact_shadow_${shape}`, () => {
    const cvs = makeCanvas(128, 128);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    if (shape === 'round') {
      const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
      g.addColorStop(0, 'rgba(0,0,0,0.52)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    } else {
      const drawR = (pad, r, a) => {
        const w = 128 - pad * 2;
        const h = 128 - pad * 2;
        ctx.beginPath();
        ctx.moveTo(pad + r, pad);
        ctx.lineTo(pad + w - r, pad);
        ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + r);
        ctx.lineTo(pad + w, pad + h - r);
        ctx.quadraticCurveTo(pad + w, pad + h, pad + w - r, pad + h);
        ctx.lineTo(pad + r, pad + h);
        ctx.quadraticCurveTo(pad, pad + h, pad, pad + h - r);
        ctx.lineTo(pad, pad + r);
        ctx.quadraticCurveTo(pad, pad, pad + r, pad);
        ctx.closePath();
        ctx.fillStyle = `rgba(0,0,0,${a})`;
        ctx.fill();
      };
      drawR(8, 22, 0.16);
      drawR(16, 18, 0.24);
      drawR(24, 12, 0.32);
    }
    return finalizeTex(cvs, { repeatX: 1, repeatY: 1, srgb: false, clamp: true });
  });
}

let cachedBuildingShadowMat = null;
export function getBuildingShadowMat() {
  if (!cachedBuildingShadowMat) {
    cachedBuildingShadowMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      map: getContactShadowTexture('rect'),
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    cachedBuildingShadowMat.userData = { shared: true };
  }
  return cachedBuildingShadowMat;
}

export function getSolarPanelTexture() {
  return cached('solar_panel', () => {
    const cvs = makeCanvas(256, 256);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#0f3f7a');
    grad.addColorStop(0.5, '#13529c');
    grad.addColorStop(1, '#0c305e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(218,236,255,0.72)';
    ctx.lineWidth = 3;
    for (let x = 0; x <= 256; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(226,232,240,0.92)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 246);
    return finalizeTex(cvs, { repeatX: 1, repeatY: 1 });
  });
}

export function getCorrugatedTexture() {
  return cached('corrugated', () => {
    const cvs = makeCanvas(256, 256);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#c8d0dc';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x, 0, 6, 256);
      ctx.fillStyle = 'rgba(30,38,48,0.24)';
      ctx.fillRect(x + 8, 0, 6, 256);
    }
    const ao = ctx.createLinearGradient(0, 180, 0, 256);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(0,0,0,0.26)');
    ctx.fillStyle = ao;
    ctx.fillRect(0, 180, 256, 76);
    return finalizeTex(cvs, { repeatX: 1, repeatY: 1 });
  });
}

export function getStuccoWallTexture() {
  return cached('stucco_neutral', () => {
    const cvs = makeCanvas(256, 256);
    if (!cvs) return null;
    const ctx = cvs.getContext('2d');
    const rnd = seededRand(515);
    ctx.fillStyle = '#edeae4';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i += 1) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(80,75,68,0.10)';
      ctx.fillRect(rnd() * 256, rnd() * 256, 3, 2);
    }
    ctx.strokeStyle = 'rgba(60,66,76,0.12)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= 256; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    const ao = ctx.createLinearGradient(0, 185, 0, 256);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(0,0,0,0.20)');
    ctx.fillStyle = ao;
    ctx.fillRect(0, 185, 256, 71);
    return finalizeTex(cvs, { repeatX: 1, repeatY: 1 });
  });
}

export function getGlbWindowTextures() {
  return cached('glb_win_pair', () => {
    const dif = makeCanvas(256, 256);
    const emi = makeCanvas(256, 256);
    if (!dif || !emi) return { map: null, emissiveMap: null };
    const ctx = dif.getContext('2d');
    const ectx = emi.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#1e324a');
    grad.addColorStop(0.5, '#2b4764');
    grad.addColorStop(1, '#142233');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    // Crisp diagonal sky reflection bands
    ctx.fillStyle = 'rgba(186,230,253,0.20)';
    ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(76, 0); ctx.lineTo(0, 160); ctx.lineTo(0, 90); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(148, 0); ctx.lineTo(192, 0); ctx.lineTo(76, 256); ctx.lineTo(28, 256); ctx.closePath(); ctx.fill();
    // Structural mullions + transom
    ctx.fillStyle = '#0f172a';
    for (let x = 0; x <= 256; x += 64) ctx.fillRect(x - 3, 0, 6, 256);
    for (let y = 0; y <= 256; y += 128) ctx.fillRect(0, y - 4, 256, 8);
    // Warm lit night panes
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 256, 256);
    const litPanes = [[0, 0], [1, 0], [2, 1], [3, 0], [0, 1], [2, 0]];
    for (const [cx, cy] of litPanes) {
      const g = ectx.createLinearGradient(cx * 64, cy * 128, cx * 64, cy * 128 + 128);
      g.addColorStop(0, '#fff3b0');
      g.addColorStop(1, '#e8a23c');
      ectx.fillStyle = g;
      ectx.fillRect(cx * 64 + 6, cy * 128 + 6, 52, 116);
    }
    return {
      map: finalizeTex(dif, { repeatX: 1, repeatY: 1 }),
      emissiveMap: finalizeTex(emi, { repeatX: 1, repeatY: 1 })
    };
  });
}

export function getTexturesDebugList() {
  return [...texCache.keys()];
}

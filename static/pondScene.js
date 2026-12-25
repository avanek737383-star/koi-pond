import * as THREE from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { KoiAgent } from './koi.js';

export const POND_STYLES = {
  zen: {
    label: 'Zen Stone',
    floorPhoto: '/static/textures/bed-zen.jpg', floorNormal: '/static/textures/bed-zen-normal.jpg', floorTint: '#d9dfe3',
    floorBase: '#495a57',
    floorSpeck1: '#313d3b',
    floorSpeck2: '#6b7e7a',
    waterShallow: '#21757a',
    waterDeep: '#0f3d47',
    waterNightShallow: '#16465e',
    waterNightDeep: '#0a2234',
    fogDay: '#174d56',
    fogNight: '#0c273b',
    rockColor: '#697476',
    padColor: '#41894f',
  },
  lush: {
    label: 'Lush Garden',
    floorPhoto: '/static/textures/bed-lush.jpg', floorNormal: '/static/textures/bed-lush-normal.jpg', floorTint: '#d3e2c6',
    floorBase: '#3c5038',
    floorSpeck1: '#283825',
    floorSpeck2: '#5c7852',
    waterShallow: '#257d60',
    waterDeep: '#0f3d2f',
    waterNightShallow: '#134c43',
    waterNightDeep: '#092622',
    fogDay: '#144c3a',
    fogNight: '#0b2b25',
    rockColor: '#5c6b56',
    padColor: '#489c4e',
  },
  crystal: {
    label: 'Crystal Spring',
    floorPhoto: '/static/textures/bed-crystal.jpg', floorNormal: '/static/textures/bed-crystal-normal.jpg', floorTint: '#ffffff',
    floorBase: '#878b7e',
    floorSpeck1: '#686d62',
    floorSpeck2: '#aeb2a3',
    waterShallow: '#2998ab',
    waterDeep: '#10536b',
    waterNightShallow: '#185472',
    waterNightDeep: '#0b2b40',
    fogDay: '#1a6178',
    fogNight: '#0c2e44',
    rockColor: '#8d9289',
    padColor: '#4d9857',
  },
  lantern: {
    label: 'Midnight Lantern',
    floorPhoto: '/static/textures/bed-lantern.jpg', floorNormal: '/static/textures/bed-lantern-normal.jpg', floorTint: '#9fb0cc',
    floorBase: '#38404d',
    floorSpeck1: '#232933',
    floorSpeck2: '#535d6e',
    waterShallow: '#245c8d',
    waterDeep: '#0e2c4f',
    waterNightShallow: '#1b4772',
    waterNightDeep: '#0c233f',
    fogDay: '#153a60',
    fogNight: '#0c213b',
    rockColor: '#556072',
    padColor: '#377c57',
  },
};

const MAX_RIPPLES = 16;

const floorTextureLoader = new THREE.TextureLoader();
function loadPhotoTexture(path, srgb, onError) {
  const tex = floorTextureLoader.load(path, undefined, undefined, onError);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorTexture(style) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = style.floorBase;
  ctx.fillRect(0, 0, size, size);

  let seed = 4219;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const base = new THREE.Color(style.floorBase);
  const speck1 = new THREE.Color(style.floorSpeck1);
  const speck2 = new THREE.Color(style.floorSpeck2);
  const css = (c, a) => `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${a})`;

  // Large soft tonal patches so the bed undulates instead of reading flat
  for (let i = 0; i < 52; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 90 + rng() * 280;
    const tone = rng() > 0.5 ? speck1 : speck2;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(tone, 0.13));
    g.addColorStop(1, css(tone, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Pebble palette: the style's own tones plus warm/cool stone variants
  const palette = [
    speck1.clone(),
    speck2.clone(),
    base.clone().offsetHSL(0, 0, 0.05),
    base.clone().offsetHSL(0, 0, -0.05),
    speck1.clone().offsetHSL(0.03, 0.06, 0.03),
    speck2.clone().offsetHSL(-0.03, 0.03, -0.02),
    speck2.clone().offsetHSL(0.05, 0.04, 0.06),
  ];

  const drawPebble = (x, y, r, color) => {
    const squash = 0.66 + rng() * 0.38;
    const rot = rng() * Math.PI;
    // Contact shadow the pebble casts on the bed
    ctx.fillStyle = 'rgba(10, 12, 10, 0.20)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.16, y + r * 0.30, r * 1.04, r * squash * 1.04, rot, 0, Math.PI * 2);
    ctx.fill();
    // Shaded body: lit from upper-left, darker rim
    const light = color.clone().offsetHSL(0, 0.01, 0.10 + rng() * 0.05);
    const dark = color.clone().offsetHSL(0, 0.01, -0.09 - rng() * 0.04);
    const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.38, r * 0.1, x, y, r * 1.25);
    g.addColorStop(0, css(light, 1));
    g.addColorStop(0.55, css(color, 1));
    g.addColorStop(1, css(dark, 1));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * squash, rot, 0, Math.PI * 2);
    ctx.fill();
    // Small specular kiss so the stone reads wet
    ctx.fillStyle = `rgba(255, 255, 255, ${0.05 + rng() * 0.09})`;
    ctx.beginPath();
    ctx.ellipse(x - r * 0.34, y - r * 0.36, r * 0.30, r * 0.18, rot, 0, Math.PI * 2);
    ctx.fill();
  };

  // Size hierarchy: mostly fine gravel, fewer mid stones, rare larger ones
  for (let i = 0; i < 950; i++) drawPebble(rng() * size, rng() * size, 1.2 + rng() * 2.2, palette[(rng() * palette.length) | 0]);
  for (let i = 0; i < 430; i++) drawPebble(rng() * size, rng() * size, 3.2 + rng() * 3.6, palette[(rng() * palette.length) | 0]);
  for (let i = 0; i < 130; i++) drawPebble(rng() * size, rng() * size, 6.5 + rng() * 6.0, palette[(rng() * palette.length) | 0]);

  // Sand grain over everything, so close-ups still have texture
  for (let i = 0; i < 5200; i++) {
    const tone = rng() > 0.5 ? speck1 : speck2;
    ctx.fillStyle = css(tone, 0.05 + rng() * 0.10);
    ctx.fillRect(rng() * size, rng() * size, 1.4, 1.4);
  }

  // Sparse organic litter: soft leaf smudges and a few twig strokes
  const litter = speck1.clone().offsetHSL(0.06, 0.10, -0.10);
  for (let i = 0; i < 26; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 7 + rng() * 15;
    ctx.fillStyle = css(litter, 0.05 + rng() * 0.06);
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.4 + rng() * 0.3), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = css(litter, 0.16);
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 10; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const a = rng() * Math.PI * 2;
    const len = 18 + rng() * 30;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 + (rng() * 6 - 3), x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function createLilyPadTexture(baseHex, seed = 1) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  let s = (seed * 2654435761) >>> 0;
  const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  const c = new THREE.Color(baseHex);
  const cx = size * 0.5;
  const cy = size * 0.5;

  const rad = ctx.createRadialGradient(cx, cy, 10, cx, cy, size * 0.52);
  rad.addColorStop(0, c.clone().offsetHSL(0.015, 0.06, 0.10).getStyle());
  rad.addColorStop(0.7, c.getStyle());
  rad.addColorStop(1, c.clone().offsetHSL(-0.02, 0.05, -0.10).getStyle());
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Mottling (Andrew, Dec 8 2026): the CC0 photo pads carried hard striped
  // lines from the source photo - he asked for pure green with proper
  // mottling instead. Hundreds of soft cloudy blotches, no lines.
  for (let i = 0; i < 300; i++) {
    const a = rng() * Math.PI * 2;
    const rr = Math.pow(rng(), 0.6) * size * 0.48;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    const r = 8 + rng() * 44;
    const tone = rng();
    const col = tone < 0.45
      ? c.clone().offsetHSL(0.02, 0.05, 0.07 + rng() * 0.05)
      : tone < 0.85
        ? c.clone().offsetHSL(-0.01, 0.04, -0.06 - rng() * 0.05)
        : c.clone().offsetHSL(0.06, 0.10, 0.03);
    const style = col.getStyle();
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, style.replace('rgb', 'rgba').replace(')', `,${(0.05 + rng() * 0.09).toFixed(3)})`));
    g.addColorStop(1, style.replace('rgb', 'rgba').replace(')', ',0)'));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint CURVED veins - botanical, not spokes
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + (rng() - 0.5) * 0.2;
    const bend = (rng() - 0.5) * 0.35;
    const x2 = cx + Math.cos(a) * size * 0.47;
    const y2 = cy + Math.sin(a) * size * 0.47;
    const mx = cx + Math.cos(a + bend) * size * 0.24;
    const my = cy + Math.sin(a + bend) * size * 0.24;
    ctx.strokeStyle = `rgba(225, 250, 205, ${(0.045 + rng() * 0.03).toFixed(3)})`;
    ctx.lineWidth = 1.6 + rng() * 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(mx, my, x2, y2);
    ctx.stroke();
  }

  // Fine grain
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,230,0.05)' : 'rgba(0,40,0,0.05)';
    ctx.fillRect(rng() * size, rng() * size, 1.6, 1.6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBambooTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, '#3c6b34');
  g.addColorStop(0.5, '#5d8c4e');
  g.addColorStop(1, '#3c6b34');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  // Node rings: bamboo reads as bamboo because of its joints
  for (let y = 26; y < 256; y += 58) {
    ctx.fillStyle = 'rgba(28, 50, 22, 0.55)';
    ctx.fillRect(0, y, 64, 5);
    ctx.fillStyle = 'rgba(216, 240, 190, 0.35)';
    ctx.fillRect(0, y + 5, 64, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  return tex;
}

function loadPadTexture(style, onFallback) {
  // Mottled-green painter is the pad texture now (see createLilyPadTexture).
  // The photo stays on disk under /static/textures/ but is no longer loaded.
  return createLilyPadTexture(style.padColor, 7);
}

function createLilyPadGeometry(radius) {
  const shape = new THREE.Shape();
  const notchAngle = 0.28;
  shape.moveTo(0, 0);
  shape.absarc(0, 0, radius, notchAngle, Math.PI * 2 - notchAngle, false);
  shape.lineTo(0, 0);
  const geom = new THREE.ShapeGeometry(shape, 32);
  geom.rotateX(-Math.PI / 2);

  // Map planar UVs centered in [0..1]
  const pos = geom.attributes.position;
  const uvs = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uvs.push(x / (radius * 2) + 0.5, z / (radius * 2) + 0.5);
  }
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geom;
}

function createLotusPetalTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  // Cream at the base blushing to pink at the tip (canvas bottom maps
  // to the petal base through the texture flip).
  const g = ctx.createLinearGradient(0, 256, 0, 0);
  g.addColorStop(0.0, '#fff6ec');
  g.addColorStop(0.45, '#fdeef4');
  g.addColorStop(0.8, '#f9c3d8');
  g.addColorStop(1.0, '#f28bb4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  // Soft blush pooled at the base
  const rg = ctx.createRadialGradient(64, 252, 4, 64, 252, 150);
  rg.addColorStop(0, 'rgba(240, 140, 180, 0.35)');
  rg.addColorStop(1, 'rgba(240, 140, 180, 0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, 128, 256);
  // Faint veins running base to tip
  ctx.strokeStyle = 'rgba(214, 120, 160, 0.18)';
  ctx.lineWidth = 1.4;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(64 + i * 8, 256);
    ctx.quadraticCurveTo(64 + i * 16, 128, 64 + i * 22, 10);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLotusPetalGeometry() {
  // A bent plane: cupped across its width, tip curling back - the two
  // curves that make a petal read as a petal instead of a cone.
  const geom = new THREE.PlaneGeometry(0.13, 0.3, 3, 6);
  geom.translate(0, 0.15, 0); // base at origin, tip at +0.30
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = y / 0.3;
    const cup = (x / 0.065) * (x / 0.065) * 0.028;
    const curl = v * v * 0.12;
    pos.setZ(i, cup + curl);
  }
  geom.computeVertexNormals();
  return geom;
}

function buildLotusFlower() {
  // Round 5 (Andrew, Dec 9 2026): the old flowers were a ring of pink
  // cones around a ball - at pond scale they read as little star
  // decals. This is a real lotus silhouette: two rings of shaped,
  // gradient petals opening around a seed pod.
  const flower = new THREE.Group();
  const petalGeom = createLotusPetalGeometry();
  const petalMat = new THREE.MeshStandardMaterial({
    map: createLotusPetalTexture(),
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  const addRing = (count, radius, tilt, scale, y, phase) => {
    for (let i = 0; i < count; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = phase + (i / count) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeom, petalMat);
      petal.position.set(0, y, radius);
      petal.rotation.x = tilt;
      petal.scale.setScalar(scale);
      pivot.add(petal);
      flower.add(pivot);
    }
  };
  addRing(8, 0.055, 1.02, 1.0, 0.0, 0);
  addRing(6, 0.026, 0.48, 0.72, 0.035, Math.PI / 6);
  const pod = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xd9b23a, roughness: 0.5 })
  );
  pod.scale.set(1, 0.72, 1);
  pod.position.y = 0.085;
  flower.add(pod);
  return flower;
}


// Vegetation boost (Andrew, Dec 16 2026): "koi pond needs lots more
// vegetation like a LOT" - the bed read as bare gravel with pads
// sprinkled on it. Everything below is instanced (one draw call per
// layer) so lush does not cost frame rate.
function createBladeGeometry() {
  // Tapered, gently bent grass blade, base at origin, tip at +1.
  // Vertex colors run dark at the root to bright at the tip.
  const geom = new THREE.PlaneGeometry(0.09, 1, 1, 5);
  geom.translate(0, 0.5, 0);
  const pos = geom.attributes.position;
  const colors = [];
  const base = new THREE.Color('#1d4a26');
  const tip = new THREE.Color('#5da653');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setX(i, pos.getX(i) * (1 - y * 0.88));
    pos.setZ(i, y * y * 0.2);
    const c = base.clone().lerp(tip, y);
    colors.push(c.r, c.g, c.b);
  }
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

function createSoftDiscTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

// Blade material with a cheap vertex-shader sway: tips move, roots
// stay planted, phase comes from each instance's world position.
function createSwayMaterial(amp) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSwayTime = { value: 0 };
    shader.vertexShader = 'uniform float uSwayTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         float swayPhase = instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2] * 2.3;
         float swayAmt = position.y * position.y * ${amp.toFixed(3)};
         transformed.x += sin(uSwayTime * 1.25 + swayPhase) * swayAmt;
         transformed.z += cos(uSwayTime * 0.95 + swayPhase * 1.3) * swayAmt * 0.7;
       #endif`
    );
    mat.userData.shader = shader;
  };
  return mat;
}

function createSmoothRiverRockGeometry(seedOffset) {
  const geom = new THREE.IcosahedronGeometry(1, 2);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      1.0 +
      0.11 * Math.sin(x * 3.1 + seedOffset) +
      0.08 * Math.cos(z * 2.7 - seedOffset) +
      0.06 * Math.sin(y * 4.0 + x * 2.0);
    pos.setXYZ(i, x * n, y * n * 0.68, z * n);
  }
  geom.computeVertexNormals();
  return geom;
}

export class PondScene {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    // Adaptive quality (Andrew, Dec 25 2026: after ~12 min on his phone
    // the fish went super glitchy and the launcher Awake tap stopped
    // landing). The pond renders the scene three times a frame (shadow
    // map, refraction target, main pass) at up to DPR 2, so a phone
    // heats up, throttles, and frame times fall apart. Touch devices
    // start one step down (DPR cap 1.5, smaller refraction target,
    // 1024 shadow map) and the frame-time monitor below steps quality
    // down further -- never back up mid-session, so it cannot oscillate
    // -- if frames stay slow. Fish keep swimming; only pixels give.
    this._coarsePointer = !!(
      window.matchMedia && window.matchMedia('(pointer: coarse)').matches
    );
    this._quality = this._coarsePointer ? 1 : 0;
    this._frameEmaMs = 16;
    this._frameCount = 0;
    this._lastResizeKey = '';
    this._lastSize = { w: 0, h: 0 };

    this.scene = new THREE.Scene();
    // Orthographic straight top-down (Andrew, Dec 17 2026): same scale
    // everywhere, no perspective warping toward the edges. Frustum is
    // sized to the pond bounds in resize(); up = -Z so screen-up stays
    // pond-north exactly as the old top view had it.
    this.camera = new THREE.OrthographicCamera(-8.5, 8.5, 5.5, -5.5, 2, 60);
    this.camera.up.set(0, 0, -1);
    this.camera.position.set(0, 40, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    // RenderTarget for real-time water refraction
    this.refractionRT = new THREE.WebGLRenderTarget(512, 512, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.475;
    this.controls.minPolarAngle = 0.06;
    this.controls.minDistance = 4.0;
    this.controls.maxDistance = 36;
    this.controls.enabled = false;

    this.bounds = {
      halfW: 8.5,
      halfD: 5.5,
      floorY: -2.3,
    };
    // Visible frustum half-extents (set by _computeViewBounds/resize).
    // Vegetation is planted to these edges, not the fixed design box.
    this.viewHalfW = 8.5;
    this.viewHalfH = 5.5;
    this._vegScale = { x: 1, z: 1 };
    this._sceneryBuilt = false;
    this._vegRebuildTimer = null;

    this.viewMode = 'top';
    this.cameraLerp = {
      active: false,
      targetPos: new THREE.Vector3(0, 15, 0.01),
      targetLook: new THREE.Vector3(0, 0, 0),
    };

    this.options = {
      style: 'zen',
      koiCount: 10,
      leaves: true,
      rocks: true,
      reeds: true,
      ripples: true,
      ambient: true,
      shimmer: true,
    };

    this.shimmerTime = 0;
    // Moving Light fade level (round 5): 1 = full dappled look,
    // 0 = evenly lit pond. Eased toward the toggle state every frame.
    this.dappleLevel = 1;
    this.sunFactor = {
      daylight: 0.9,
      goldenHour: 0.0,
    };

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.koiList = [];
    this.pellets = [];
    this.rippleSlots = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -999, 0));
    this.rippleCursor = 0;
    this.nextRainTime = 2.0;

    this.raycaster = new THREE.Raycaster();
    this.waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this.scene.fog = new THREE.FogExp2(0x174d56, 0.018);

    // Size bounds/frustum to the real screen BEFORE planting, so a
    // big Mac window gets vegetation to its edges on first paint
    // (Andrew, Dec 24 2026: fixed-box planting left a bare clump in
    // the middle of the Mac screen).
    this._computeViewBounds(
      canvas.clientWidth || window.innerWidth,
      canvas.clientHeight || window.innerHeight
    );
    this._initLights();
    this._initEnvironment();
    this._initDragonfly();
    this.applyStyle(this.options.style);
    this.setKoiCount(this.options.koiCount);

    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
    this._snapCameraToMode(this.viewMode);
  }

  _initLights() {
    this.ambientLight = new THREE.AmbientLight(0xd9efff, 0.55);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xcbeeff, 0x2f5350, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 1.85);
    this.sunLight.position.set(7, 15, 6);
    this.sunLight.castShadow = true;
    const shadowSize = this._coarsePointer ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 42;
    const d = 11.5; // tighter shadow frustum = crisper, less crawling
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    // Round 5: slightly deeper bias offsets - the gray koi in the Dec 9
    // recording showed crawling shadow acne on its curved flank.
    this.sunLight.shadow.bias = -0.0002;
    this.sunLight.shadow.normalBias = 0.03;
    if ('intensity' in this.sunLight.shadow) this.sunLight.shadow.intensity = 0.55;
    this.scene.add(this.sunLight);

    // Wide warm garden-pond lantern fill lights so night mode is rich and visible
    this.pondGlowA = new THREE.PointLight(0xffcb88, 0.0, 42, 0.9);
    this.pondGlowA.position.set(-4, 3.2, -2);
    this.pondGlowB = new THREE.PointLight(0x9ed4ff, 0.0, 42, 0.9);
    this.pondGlowB.position.set(4, 3.2, 2);
    this.scene.add(this.pondGlowA, this.pondGlowB);
  }

  _initEnvironment() {
    // Expansive pond riverbed (never shows harsh edges)
    const floorGeom = new THREE.PlaneGeometry(140, 140, 1, 1);
    floorGeom.rotateX(-Math.PI / 2);
    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.03,
    });
    this.floorMesh = new THREE.Mesh(floorGeom, this.floorMat);
    this.floorMesh.position.y = this.bounds.floorY;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Bounded, zero-division, artifact-free caustic shimmer
    this.causticUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 0.34 },
      uColor: { value: new THREE.Color('#aef6f0') },
    };
    // Daylight-driven caustic strength before the Moving Light fade is
    // applied each frame (round 5): effective = base x dappleLevel.
    this.causticBaseIntensity = 0.34;
    const causticMat = new THREE.ShaderMaterial({
      uniforms: this.causticUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vWorldXZ;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldXZ = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform vec3 uColor;
        varying vec2 vWorldXZ;

        void main() {
          vec2 p = vWorldXZ * 0.72;
          float t = uTime * 0.75;
          float w1 = sin(p.x * 1.4 + t + cos(p.y * 1.2 - t * 0.7));
          float w2 = cos(p.y * 1.6 - t * 0.8 + sin(p.x * 1.3 + t * 0.5));
          float w3 = sin((p.x + p.y) * 1.1 - t * 0.65);
          float combined = (w1 * w2 + w3 * 0.5) * 0.5 + 0.5;
          // Round 5 (Andrew, Dec 9 2026): MORE of the big soft
          // sunlight-through-clouds patches, LESS of the hard webbing
          // lines. A low-frequency cloud field - broad soft pools of
          // light drifting slowly - now carries most of the brightness
          // and covers more of the bed; the fine ridge webbing is
          // fainter and mostly lives inside the bright pools, as
          // texture rather than streaks.
          vec2 q = vWorldXZ * 0.16;
          float ct = uTime * 0.16;
          float c1 = sin(q.x * 1.35 + ct + cos(q.y * 1.05 - ct * 0.8));
          float c2 = cos(q.y * 1.55 - ct * 0.85 + sin(q.x * 0.95 + ct * 0.6));
          float c3 = sin((q.x - q.y) * 0.8 + ct * 0.5);
          float cloudField = (c1 * c2 + c3 * 0.45) * 0.5 + 0.5;
          float cloud = smoothstep(0.52, 0.96, cloudField);
          float ridge = smoothstep(0.80, 0.995, combined) * (0.25 + 0.75 * cloud);
          float alpha = clamp((cloud * 0.85 + ridge * 0.30) * uIntensity, 0.0, 0.46);
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    this.causticMesh = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), causticMat);
    this.causticMesh.rotation.x = -Math.PI / 2;
    this.causticMesh.position.y = this.bounds.floorY + 0.02;
    this.scene.add(this.causticMesh);

    // Subtle underwater god-rays for Side View atmosphere
    this.lightShaftsGroup = new THREE.Group();
    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0xa6ecff,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < 6; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1 + (i % 3) * 0.45, 3.2, 16, 1, true), shaftMat);
      cone.position.set(-4.5 + i * 1.8, -0.95, -1.5 + (i % 2) * 2.2);
      cone.rotation.z = -0.14;
      this.lightShaftsGroup.add(cone);
    }
    this.lightShaftsGroup.visible = false;
    this.scene.add(this.lightShaftsGroup);

    // Real-time Refractive Water Surface Shader (above-water & underwater modes)
    this.waterUniforms = {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color('#21757a') },
      uDeepColor: { value: new THREE.Color('#0f3d47') },
      uSunColor: { value: new THREE.Color('#fff2d6') },
      uSunDir: { value: new THREE.Vector3(0.35, 0.85, 0.3).normalize() },
      uDaylight: { value: 0.9 },
      uCalm: { value: 1.0 },
      uBreezeTime: { value: 0 },
      uDapple: { value: 1.0 },
      uRipples: { value: this.rippleSlots },
      uRipplesEnabled: { value: 1.0 },
      uRefractionTex: { value: this.refractionRT.texture },
      uUseRefraction: { value: 1.0 },
    };

    const waterMat = new THREE.ShaderMaterial({
      uniforms: this.waterUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec4 vClipPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vClipPos = projectionMatrix * viewMatrix * wp;
          gl_Position = vClipPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uDaylight;
        uniform float uCalm;
        uniform float uBreezeTime;
        uniform float uDapple;
        uniform vec4 uRipples[${MAX_RIPPLES}];
        uniform float uRipplesEnabled;
        uniform sampler2D uRefractionTex;
        uniform float uUseRefraction;
        varying vec3 vWorldPos;
        varying vec4 vClipPos;

        void main() {
          vec2 p = vWorldPos.xz;
          // Gentle continuous surface breeze ripples. Round 5: the whole
          // breeze wobble is gated by uDapple (the Moving Light level) -
          // at zero the surface goes glass-flat so the pond reads as
          // evenly lit, with no moving distortion or glint.
          float bt = uBreezeTime * uCalm;
          float nx = (sin(p.x * 1.55 + bt * 1.5) * 0.018 + cos(p.y * 2.1 - bt * 1.12) * 0.014) * uDapple;
          float nz = (cos(p.y * 1.65 + bt * 1.25) * 0.018 + sin(p.x * 1.85 + bt * 0.95) * 0.014) * uDapple;

          float rippleHighlight = 0.0;
          if (uRipplesEnabled > 0.5) {
            for (int i = 0; i < ${MAX_RIPPLES}; i++) {
              vec4 r = uRipples[i];
              float age = uTime - r.z;
              if (age >= 0.0 && age < 1.9 && r.w > 0.001) {
                vec2 dVec = p - r.xy;
                float dist = length(dVec);
                float radius = age * 5.2;
                float band1 = abs(dist - radius);
                float band2 = abs(dist - (radius - 0.55));
                float band3 = abs(dist - (radius - 1.05));
                float ring1 = exp(-band1 * band1 * 22.0);
                float ring2 = exp(-band2 * band2 * 26.0) * 0.55;
                float ring3 = exp(-band3 * band3 * 30.0) * 0.28;
                float fade = max(0.0, 1.0 - age / 1.9) * r.w;
                float wave = (ring1 + ring2 + ring3) * fade;
                vec2 dir = dist > 0.002 ? dVec / dist : vec2(0.0);
                nx += dir.x * wave * 0.32;
                nz += dir.y * wave * 0.32;
                rippleHighlight += wave;
              }
            }
          }

          vec3 N = normalize(vec3(-nx, 1.0, -nz));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float ndotv = clamp(abs(dot(N, V)), 0.001, 1.0);
          float fresnel = pow(clamp(1.0 - ndotv, 0.0, 1.0), 3.0);

          vec3 H = normalize(uSunDir + V);
          float ndoth = clamp(dot(N, H), 0.0, 1.0);
          // The sun glint is part of the moving-light look: it fades out
          // with uDapple so OFF leaves no localized hot spot on the water.
          float spec = pow(ndoth, 64.0) * (0.28 + 0.45 * uDaylight) * uDapple;

          float distCenter = clamp(length(p) / 18.0, 0.0, 1.0);
          vec3 waterTint = mix(uShallowColor, uDeepColor, distCenter * 0.65);

          if (uUseRefraction > 0.5) {
            vec2 ndc = vClipPos.xy / max(vClipPos.w, 0.0001);
            vec2 screenUV = ndc * 0.5 + 0.5;
            vec2 refractedUV = clamp(screenUV + vec2(nx, nz) * mix(0.04, 0.17, uCalm), vec2(0.002), vec2(0.998));
            vec3 underCol = texture2D(uRefractionTex, refractedUV).rgb;

            // Blend refracted underwater scene with subtle water surface sheen & ripple glints
            vec3 finalCol = mix(underCol, waterTint, 0.14 + fresnel * 0.36);
            finalCol += uSunColor * spec;
            finalCol += mix(vec3(0.55, 0.82, 0.98), uSunColor, 0.35) * rippleHighlight * 0.24 * mix(0.35, 1.0, uCalm);
            gl_FragColor = vec4(finalCol, 1.0);
          } else {
            // Underwater ceiling look when viewed from Side View
            vec3 finalCol = waterTint + uSunColor * (spec * 0.8 + rippleHighlight * 0.22 * mix(0.35, 1.0, uCalm));
            float alpha = clamp(0.22 + fresnel * 0.4 + rippleHighlight * 0.18, 0.18, 0.68);
            gl_FragColor = vec4(finalCol, alpha);
          }
        }
      `,
    });

    this.waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = 0;
    this.waterMesh.renderOrder = 1;
    this.scene.add(this.waterMesh);

    this.rocksGroup = new THREE.Group();
    this.leavesGroup = new THREE.Group();
    this.reedsGroup = new THREE.Group();
    this.pelletsGroup = new THREE.Group();
    this.koiGroup = new THREE.Group();
    this.ambientGroup = new THREE.Group();

    // Lily pads & reeds above water render cleanly after waterMesh
    this.leavesGroup.renderOrder = 2;
    this.reedsGroup.renderOrder = 2;

    this.scene.add(
      this.rocksGroup,
      this.koiGroup,
      this.pelletsGroup,
      this.leavesGroup,
      this.reedsGroup,
      this.ambientGroup
    );

    this._buildScenery();
  }

  _buildScenery() {
    // Planting scale: design box is x ±8.5 / z ±5.5. On screens
    // whose frustum is wider/taller (Mac), stretch PLACEMENT (never
    // pad shapes) so surface vegetation runs edge to edge and crops
    // off-screen, which Andrew explicitly said is fine. Never shrink
    // below 1: portrait phones already crop the design box.
    const SX = Math.max(1, this.viewHalfW / 8.5);
    const SZ = Math.max(1, this.viewHalfH / 5.5);
    this._vegScale = { x: SX, z: SZ };
    // Dispose the old planting's GPU resources: clear() alone orphaned
    // geometries/materials/textures on every resize replant, so a long
    // session that rotated/resized kept growing GPU memory (Dec 25).
    for (const group of [this.rocksGroup, this.leavesGroup, this.reedsGroup]) {
      group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      });
      group.clear();
    }
    this.lilyPads = [];
    this.reeds = [];

    // 1. Smooth Sculpted River Stones across the pond bed
    this.rockMat = new THREE.MeshStandardMaterial({
      color: 0x697476,
      roughness: 0.78,
      metalness: 0.05,
    });

    let seed = 1091;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 28; i++) {
      const rockGeom = createSmoothRiverRockGeometry(i * 1.7);
      const m = new THREE.Mesh(rockGeom, this.rockMat);
      const scaleXZ = 0.24 + rng() * 0.68;
      const scaleY = scaleXZ * (0.45 + rng() * 0.35);
      const angle = rng() * Math.PI * 2;
      const dist = i < 16 ? 3.2 + rng() * 9.5 : 0.8 + rng() * 4.8;
      m.position.set(
        Math.cos(angle) * dist * 1.25 * SX,
        this.bounds.floorY + scaleY * 0.38,
        Math.sin(angle) * dist * 0.9 * SZ
      );
      m.scale.set(scaleXZ * (0.9 + rng() * 0.35), scaleY, scaleXZ * (0.9 + rng() * 0.35));
      m.rotation.set(rng() * 0.2, rng() * Math.PI * 2, rng() * 0.2);
      m.castShadow = true;
      m.receiveShadow = true;
      this.rocksGroup.add(m);
    }

    // 2. Veined Floating Lily Pads + Stems + Lotus Flowers
    const style = POND_STYLES[this.options.style] || POND_STYLES.zen;
    this.padTex = loadPadTexture(style, () => {
      this.padTex = createLilyPadTexture(style.padColor);
      this.padMat.map = this.padTex;
      this.padMat.color.set('#ffffff');
      this.padMat.needsUpdate = true;
    });
    this.padMat = new THREE.MeshStandardMaterial({
      map: this.padTex,
      roughness: 0.52,
      metalness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.padMat.color.set('#ffffff');
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x2a5233,
      roughness: 0.72,
    });
    const padMats = [this.padMat];
    for (const tint of ['#dfeeda', '#cfe0c2']) {
      const m = this.padMat.clone();
      m.color.set(tint);
      padMats.push(m);
    }
    this.padMats = padMats;

    const padSpots = [
      [-4.6, -2.6, 0.74, true],
      [-3.5, -3.4, 0.52, false],
      [-5.5, -1.8, 0.46, false],
      [4.5, 2.4, 0.78, true],
      [5.4, 1.6, 0.54, false],
      [3.7, 3.2, 0.44, false],
      [-4.1, 2.8, 0.64, true],
      [4.8, -2.8, 0.7, true],
      [5.8, -2.1, 0.46, false],
      [0.6, -3.9, 0.58, true],
      [-1.4, 3.7, 0.5, true],
      [1.9, 3.9, 0.62, false],
      [-2.6, -3.8, 0.55, false],
      [6.1, 0.4, 0.5, true],
      [-6.2, 0.6, 0.57, false],
      [2.8, -3.5, 0.47, false],
      [-0.8, -4.4, 0.44, false],
      [0.2, 4.4, 0.52, true],
      // Round 5 (Andrew, Dec 9 2026): more pads - 18 -> 30 - spread
      // wider, including pads that crop at the edges of the top view,
      // which he explicitly said is fine. Pad look itself unchanged.
      [7.4, 2.9, 0.55, false],
      [-7.5, -0.9, 0.6, false],
      [7.6, -1.2, 0.48, false],
      [-7.3, 3.1, 0.5, true],
      [0.9, 4.9, 0.55, false],
      [-3.2, 4.6, 0.47, false],
      [3.4, -4.7, 0.52, false],
      [-1.9, -4.8, 0.5, false],
      [6.9, 4.3, 0.44, false],
      [-6.8, -4.2, 0.52, true],
      [1.3, 1.1, 0.4, false],
      [-1.6, -1.3, 0.43, false],
    ].map(([x, z, r, f]) => [x * SX, z * SZ, r, f]);

    for (let i = 0; i < padSpots.length; i++) {
      const [px, pz, rad, hasFlower] = padSpots[i];
      const padGroup = new THREE.Group();
      padGroup.position.set(px, 0.034 + i * 0.0016, pz);
      padGroup.userData.baseY = padGroup.position.y;

      const padMesh = new THREE.Mesh(createLilyPadGeometry(rad), padMats[i % padMats.length]);
      padMesh.rotation.y = rng() * Math.PI * 2;
      padMesh.castShadow = true;
      padMesh.receiveShadow = false; // flat pad self-shadow acne
      padGroup.add(padMesh);

      const stemH = Math.abs(this.bounds.floorY);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.036, stemH, 8),
        stemMat
      );
      stem.position.y = -stemH * 0.5;
      padGroup.add(stem);

      if (hasFlower) {
        const flower = buildLotusFlower();
        flower.position.y = 0.045;
        padGroup.add(flower);
      }

      padGroup.userData.baseX = px;
      padGroup.userData.baseZ = pz;
      padGroup.userData.phase = rng() * Math.PI * 2;
      this.leavesGroup.add(padGroup);
      this.lilyPads.push(padGroup);
    }

    // 3. Bamboo & Cattail Reeds
    const reedMat = new THREE.MeshStandardMaterial({ color: 0x3d6b3a, roughness: 0.6 });
    const bambooMat = new THREE.MeshStandardMaterial({ map: createBambooTexture(), roughness: 0.5 });
    const reedHeadMat = new THREE.MeshStandardMaterial({ color: 0x66442d, roughness: 0.88 });

    // Round 5 (Andrew, Dec 9 2026): denser planting - the six corner
    // clusters grow, and four mid-edge clusters join them, so cattails
    // and bamboo ring the pond instead of sprinkling the corners.
    // Stalk count 36 -> 71.
    const reedClusters = [
      [-6.5, -3.7, 15],
      [6.7, -3.6, 13],
      [-6.3, 3.8, 13],
      [6.5, 3.7, 15],
      [-7.0, 0.2, 11],
      [7.1, -0.3, 11],
      [-2.5, -4.6, 10],
      [2.8, -4.7, 10],
      [-2.8, 4.7, 10],
      [3.1, 4.6, 9],
      [-4.8, -4.8, 8],
      [5.0, 4.8, 8],
      [-5.1, 4.9, 7],
      [4.9, -4.9, 7],
    ].map(([x, z, c]) => [x * SX, z * SZ, c]);

    for (const [cx, cz, count] of reedClusters) {
      for (let i = 0; i < count; i++) {
        const isBamboo = i % 2 === 0;
        const height = isBamboo ? 2.6 + rng() * 1.1 : 2.0 + rng() * 0.8;
        const stalk = new THREE.Group();
        stalk.position.set(
          cx + (rng() - 0.5) * 1.25,
          this.bounds.floorY,
          cz + (rng() - 0.5) * 1.25
        );

        let shaftMat = bambooMat;
        if (!isBamboo) {
          shaftMat = reedMat.clone();
          shaftMat.color.offsetHSL((rng() - 0.5) * 0.03, 0.02, (rng() - 0.5) * 0.06);
        }
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(isBamboo ? 0.026 : 0.013, isBamboo ? 0.036 : 0.02, height, 8),
          shaftMat
        );
        shaft.position.y = height * 0.5;
        shaft.castShadow = true;
        stalk.add(shaft);

        if (!isBamboo) {
          const head = new THREE.Mesh(
            new THREE.CylinderGeometry(0.034, 0.034, 0.34, 8),
            reedHeadMat
          );
          head.position.y = height - 0.2;
          stalk.add(head);
        }

        stalk.userData.phase = rng() * Math.PI * 2;
        stalk.userData.baseRotX = (rng() - 0.5) * 0.14;
        stalk.userData.baseRotZ = (rng() - 0.5) * 0.14;
        this.reedsGroup.add(stalk);
        this.reeds.push(stalk);
      }
    }

    // 4. Vegetation boost (Andrew, Dec 16 2026): LOTS more plants.
    // Instanced layers - cluster pads, duckweed, underwater beds,
    // edge grass with cattails, bed algae - so the pond reads lush
    // from the top view without burying the fish: the center lane
    // stays comparatively open, planting thickens toward the edges
    // and around the hero pads. Toggles: leaves = pads/duckweed/
    // underwater/algae, reeds = edge grass/cattails.
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const gauss = () => (rng() + rng() + rng()) / 3 * 2 - 1; // -1..1, center-weighted
    const keepLaneClear = (x, z) => {
      // Nudge planting out of the central open-water lane.
      if (Math.abs(x) < 2.3 && Math.abs(z) < 1.7) {
        x += (x >= 0 ? 1 : -1) * (2.3 - Math.abs(x) + rng() * 0.7);
      }
      return [Math.max(-8.8 * SX, Math.min(8.8 * SX, x)), Math.max(-5.8 * SZ, Math.min(5.8 * SZ, z))];
    };

    // 4a. Cluster lily pads: small pads rafted around the hero pads
    // and along the edges (84 instanced, bobbing in the render loop).
    const clusterCount = 170;
    const clusterMat = this.padMat.clone();
    this.padMats.push(clusterMat); // style changes retint it too
    const clusterPads = new THREE.InstancedMesh(
      createLilyPadGeometry(1), clusterMat, clusterCount
    );
    clusterPads.castShadow = true;
    clusterPads.receiveShadow = false;
    const clusterStems = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.014, 0.024, Math.abs(this.bounds.floorY), 6),
      stemMat, clusterCount
    );
    this.clusterPadItems = [];
    for (let i = 0; i < clusterCount; i++) {
      let x, z;
      if (i % 3 === 2) {
        // Edge band pad
        const side = Math.floor(rng() * 4);
        if (side === 0) { x = (-8.4 + rng() * 1.6) * SX; z = gauss() * 5.2 * SZ; }
        else if (side === 1) { x = (6.8 + rng() * 1.6) * SX; z = gauss() * 5.2 * SZ; }
        else if (side === 2) { x = gauss() * 8.0 * SX; z = (-5.5 + rng() * 1.3) * SZ; }
        else { x = gauss() * 8.0 * SX; z = (4.2 + rng() * 1.3) * SZ; }
      } else {
        const [hx, hz] = padSpots[Math.floor(rng() * padSpots.length)];
        x = hx + gauss() * 1.35 * SX;
        z = hz + gauss() * 1.1 * SZ;
      }
      [x, z] = keepLaneClear(x, z);
      const scale = 0.17 + rng() * 0.3;
      const rot = rng() * Math.PI * 2;
      const phase = rng() * Math.PI * 2;
      this.clusterPadItems.push({ x, z, scale, rot, phase, y: 0.024 + (i % 24) * 0.0009 });
      dummy.position.set(x, 0.024 + (i % 24) * 0.0009, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      clusterPads.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.32 + rng() * 0.05, 0.32, 0.82 + rng() * 0.18);
      clusterPads.setColorAt(i, tint);
      dummy.position.set(x, this.bounds.floorY * 0.5, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      clusterStems.setMatrixAt(i, dummy.matrix);
    }
    this.clusterPadsMesh = clusterPads;
    this.leavesGroup.add(clusterStems, clusterPads);

    // 4b. Duckweed + floating leaves: hundreds of tiny discs in
    // patches rafted against pads and edges (one instanced draw).
    const duckCount = 1500;
    const duckweed = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ roughness: 0.65 }),
      duckCount
    );
    const patchCenters = [];
    for (let i = 0; i < 30; i++) {
      const [hx, hz] = padSpots[Math.floor(rng() * padSpots.length)];
      patchCenters.push(keepLaneClear(hx + gauss() * 1.5 * SX, hz + gauss() * 1.2 * SZ));
    }
    for (let i = 0; i < duckCount; i++) {
      const [cx, cz] = patchCenters[i % patchCenters.length];
      const x = cx + gauss() * 0.85 * SX;
      const z = cz + gauss() * 0.7 * SZ;
      dummy.position.set(x, 0.016 + rng() * 0.014, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.setScalar(0.028 + rng() * 0.062);
      dummy.updateMatrix();
      duckweed.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.27 + rng() * 0.09, 0.55 + rng() * 0.3, 0.3 + rng() * 0.24);
      duckweed.setColorAt(i, tint);
    }
    this.leavesGroup.add(duckweed);

    // 4c. Floating blossoms: small pink/white petals scattered near
    // the flowering pads.
    const blossomCount = 90;
    const blossoms = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 8).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ roughness: 0.55 }),
      blossomCount
    );
    const flowerSpots = padSpots.filter((s) => s[3]);
    for (let i = 0; i < blossomCount; i++) {
      const [hx, hz] = flowerSpots[Math.floor(rng() * flowerSpots.length)];
      dummy.position.set(hx + gauss() * 1.15 * SX, 0.032, hz + gauss() * 0.95 * SZ);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(0.05 + rng() * 0.06, 1, 0.04 + rng() * 0.05);
      dummy.updateMatrix();
      blossoms.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.92 + rng() * 0.05, 0.55, 0.78 + rng() * 0.16);
      blossoms.setColorAt(i, tint);
    }
    this.leavesGroup.add(blossoms);

    // 4d. Underwater plant beds: swaying blades + broad sword leaves
    // rooted in the bed, thickest toward the edges and rocks.
    this.swayMats = [];
    const bladeGeom = createBladeGeometry();
    const underMat = createSwayMaterial(0.07);
    this.swayMats.push(underMat);
    const bedCenters = [];
    for (let i = 0; i < 34; i++) {
      const a = rng() * Math.PI * 2;
      const d = 2.6 + rng() * 5.6;
      bedCenters.push(keepLaneClear(Math.cos(a) * d * 1.22 * SX, Math.sin(a) * d * 0.82 * SZ));
    }
    const bladeCount = 1050;
    const blades = new THREE.InstancedMesh(bladeGeom, underMat, bladeCount);
    blades.receiveShadow = true;
    for (let i = 0; i < bladeCount; i++) {
      const [cx, cz] = bedCenters[i % bedCenters.length];
      dummy.position.set(
        cx + gauss() * 0.75,
        this.bounds.floorY,
        cz + gauss() * 0.6
      );
      dummy.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI * 2, (rng() - 0.5) * 0.35);
      dummy.scale.set(0.8 + rng() * 0.9, 0.75 + rng() * 1.35, 1);
      dummy.updateMatrix();
      blades.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.33 + rng() * 0.06, 0.45, 0.75 + rng() * 0.45);
      blades.setColorAt(i, tint);
    }
    this.leavesGroup.add(blades);

    const swordCount = 220;
    const swords = new THREE.InstancedMesh(bladeGeom, underMat, swordCount);
    swords.receiveShadow = true;
    for (let i = 0; i < swordCount; i++) {
      const [cx, cz] = bedCenters[Math.floor(rng() * bedCenters.length)];
      dummy.position.set(cx + gauss() * 0.9, this.bounds.floorY, cz + gauss() * 0.7);
      dummy.rotation.set((rng() - 0.5) * 0.5, rng() * Math.PI * 2, (rng() - 0.5) * 0.5);
      dummy.scale.set(2.6 + rng() * 1.8, 0.55 + rng() * 0.85, 1);
      dummy.updateMatrix();
      swords.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.36 + rng() * 0.05, 0.5, 0.7 + rng() * 0.4);
      swords.setColorAt(i, tint);
    }
    this.leavesGroup.add(swords);

    // 4e. Bed algae/moss patches: soft dark-green discs carpeting
    // the gravel so bare bed stops dominating the top view.
    const algaeCount = 280;
    const algae = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        map: createSoftDiscTexture(),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        roughness: 1,
      }),
      algaeCount
    );
    algae.renderOrder = 0;
    for (let i = 0; i < algaeCount; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.pow(rng(), 0.6) * 7.6;
      dummy.position.set(
        Math.cos(a) * d * 1.2 * SX,
        this.bounds.floorY + 0.035 + rng() * 0.02,
        Math.sin(a) * d * 0.8 * SZ
      );
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(0.55 + rng() * 1.5, 1, 0.45 + rng() * 1.1);
      dummy.updateMatrix();
      algae.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.34 + rng() * 0.07, 0.5, 0.16 + rng() * 0.14);
      algae.setColorAt(i, tint);
    }
    this.leavesGroup.add(algae);

    // 4f. Edge grass + cattails: a thick fringe ringing the pond,
    // blades breaking the surface, brown heads on the tallest.
    const edgeMat = createSwayMaterial(0.035);
    this.swayMats.push(edgeMat);
    const grassCount = 720;
    const grass = new THREE.InstancedMesh(bladeGeom, edgeMat, grassCount);
    grass.castShadow = true;
    const headSpots = [];
    for (let i = 0; i < grassCount; i++) {
      const side = Math.floor(rng() * 4);
      let x, z;
      if (side === 0) { x = (-8.7 + rng() * 1.9) * SX; z = gauss() * 5.4 * SZ; }
      else if (side === 1) { x = (6.8 + rng() * 1.9) * SX; z = gauss() * 5.4 * SZ; }
      else if (side === 2) { x = gauss() * 8.4 * SX; z = (-5.7 + rng() * 1.6) * SZ; }
      else { x = gauss() * 8.4 * SX; z = (4.1 + rng() * 1.6) * SZ; }
      const h = 2.55 + rng() * 1.35;
      dummy.position.set(x, this.bounds.floorY, z);
      dummy.rotation.set((rng() - 0.5) * 0.22, rng() * Math.PI * 2, (rng() - 0.5) * 0.22);
      dummy.scale.set(0.9 + rng() * 0.8, h, 1);
      dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.3 + rng() * 0.07, 0.48, 0.7 + rng() * 0.5);
      grass.setColorAt(i, tint);
      if (h > 3.25 && headSpots.length < 110) headSpots.push([x, z, h]);
    }
    this.reedsGroup.add(grass);

    const heads = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.36, 8),
      reedHeadMat, headSpots.length
    );
    heads.castShadow = true;
    for (let i = 0; i < headSpots.length; i++) {
      const [x, z, h] = headSpots[i];
      dummy.position.set(x, this.bounds.floorY + h - 0.28, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      heads.setMatrixAt(i, dummy.matrix);
    }
    this.reedsGroup.add(heads);
    this._sceneryBuilt = true;
    this._vegStats = { clusterCount, duckCount, blossomCount, bladeCount, grassCount };
  }

  vegetationExtent() {
    return {
      viewHalfW: +this.viewHalfW.toFixed(2),
      viewHalfH: +this.viewHalfH.toFixed(2),
      vegScaleX: +this._vegScale.x.toFixed(2),
      vegScaleZ: +this._vegScale.z.toFixed(2),
      ...(this._vegStats || {}),
    };
  }

  _initDragonfly() {
    this.dragonfly = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.012, 0.36, 8),
      new THREE.MeshStandardMaterial({ color: 0x4ad7e8, metalness: 0.4, roughness: 0.22 })
    );
    body.rotation.x = Math.PI / 2;
    this.dragonfly.add(body);

    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xeef9ff,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const wingGeom = new THREE.PlaneGeometry(0.32, 0.07);
    this.dfWingL = new THREE.Mesh(wingGeom, wingMat);
    this.dfWingL.rotation.x = -Math.PI / 2;
    this.dfWingL.position.set(0.16, 0.02, 0.04);
    this.dfWingR = new THREE.Mesh(wingGeom, wingMat);
    this.dfWingR.rotation.x = -Math.PI / 2;
    this.dfWingR.position.set(-0.16, 0.02, 0.04);
    this.dragonfly.add(this.dfWingL, this.dfWingR);

    this.dragonfly.position.set(0, 0.65, 0);
    this.ambientGroup.add(this.dragonfly);
  }

  applyStyle(styleKey) {
    const style = POND_STYLES[styleKey] || POND_STYLES.zen;
    this.options.style = POND_STYLES[styleKey] ? styleKey : 'zen';

    if (this.floorMat.map) this.floorMat.map.dispose();
    if (this.floorMat.normalMap) this.floorMat.normalMap.dispose();
    if (style.floorPhoto) {
      // Photographic bed (Andrew, Dec 8, 2026): real pond-bed photographs
      // with normal maps, the way the reference app cheats. The painted
      // canvas texture stays as the fallback if a photo fails to load.
      const fallback = () => {
        this.floorMat.map = createFloorTexture(style);
        this.floorMat.normalMap = null;
        this.floorMat.needsUpdate = true;
      };
      this.floorMat.map = loadPhotoTexture(style.floorPhoto, true, fallback);
      this.floorMat.normalMap = loadPhotoTexture(style.floorNormal, false, undefined);
      // ambientCG normals are DirectX-flavored; negative Y converts them.
      this.floorMat.normalScale.set(0.85, -0.85);
    } else {
      this.floorMat.map = createFloorTexture(style);
      this.floorMat.normalMap = null;
    }
    this.floorMat.color.set(style.floorTint || '#ffffff');
    this.floorMat.needsUpdate = true;

    this.rockMat.color.set(style.rockColor);
    if (this.padTex) this.padTex.dispose();
    this.padTex = loadPadTexture(style, () => {
      this.padTex = createLilyPadTexture(style.padColor);
      this.padMat.map = this.padTex;
      this.padMat.color.set('#ffffff');
      this.padMat.needsUpdate = true;
    });
    this.padMat.map = this.padTex;
    this.padMat.color.set('#ffffff');
    this.padMat.needsUpdate = true;
    for (const m of this.padMats || []) { if (m !== this.padMat) { m.map = this.padTex; m.needsUpdate = true; } }

    this._updateLightingFromSun();
  }

  setOptions(partial) {
    Object.assign(this.options, partial);
    if (partial.style) {
      this.applyStyle(partial.style);
    }
    if (typeof partial.koiCount === 'number') {
      this.setKoiCount(partial.koiCount);
    }
    this.leavesGroup.visible = Boolean(this.options.leaves);
    this.rocksGroup.visible = Boolean(this.options.rocks);
    this.reedsGroup.visible = Boolean(this.options.reeds);
    this.ambientGroup.visible = Boolean(this.options.ambient);
    this.waterUniforms.uRipplesEnabled.value = this.options.ripples ? 1.0 : 0.0;
  }

  setKoiCount(count) {
    const target = Math.max(3, Math.min(40, Math.round(count)));
    this.options.koiCount = target;
    while (this.koiList.length < target) {
      const koi = new KoiAgent(this.koiList.length, this.bounds);
      this.koiList.push(koi);
      this.koiGroup.add(koi.group);
    }
    while (this.koiList.length > target) {
      const removed = this.koiList.pop();
      this.koiGroup.remove(removed.group);
      removed.dispose();
    }
  }

  setSunFactor(daylight, goldenHour) {
    this.sunFactor.daylight = daylight;
    this.sunFactor.goldenHour = goldenHour;
    this._updateLightingFromSun();
  }

  _updateLightingFromSun() {
    const style = POND_STYLES[this.options.style] || POND_STYLES.zen;
    const d = this.sunFactor.daylight;
    const g = this.sunFactor.goldenHour;

    const dayShallow = new THREE.Color(style.waterShallow);
    const dayDeep = new THREE.Color(style.waterDeep);
    const nightShallow = new THREE.Color(style.waterNightShallow);
    const nightDeep = new THREE.Color(style.waterNightDeep);
    const fogDay = new THREE.Color(style.fogDay);
    const fogNight = new THREE.Color(style.fogNight);

    const finalShallow = nightShallow.clone().lerp(dayShallow, d);
    const finalDeep = nightDeep.clone().lerp(dayDeep, d);
    const bgCol = fogNight.clone().lerp(fogDay, d);

    this.scene.background = bgCol;
    if (this.scene.fog) {
      this.scene.fog.color.copy(bgCol);
    }
    this.waterUniforms.uShallowColor.value.copy(finalShallow);
    this.waterUniforms.uDeepColor.value.copy(finalDeep);
    this.waterUniforms.uDaylight.value = 0.35 + d * 0.65;
    this.waterUniforms.uCalm.value = 0.3 + d * 0.7;

    const sunDayCol = new THREE.Color('#fff5e0');
    const sunGoldenCol = new THREE.Color('#ffa258');
    const moonCol = new THREE.Color('#bcd7ff');
    const activeLightCol = moonCol
      .clone()
      .lerp(sunDayCol, d)
      .lerp(sunGoldenCol, g * 0.72);

    this.sunLight.color.copy(activeLightCol);
    this.waterUniforms.uSunColor.value.copy(activeLightCol);

    // Keep night well-illuminated and legible, never pitch black!
    this.sunLight.intensity = 1.05 + d * 1.1;
    this.hemiLight.intensity = 0.92 + d * 0.38;
    this.hemiLight.color.copy(new THREE.Color('#7ca8de').lerp(new THREE.Color('#d2f0ff'), d));
    this.ambientLight.intensity = 0.52 + (1.0 - d) * 0.22;

    const lanternBoost = this.options.style === 'lantern' ? 1.5 : 1.0;
    this.pondGlowA.intensity = (1.0 - d) * 1.8 * lanternBoost;
    this.pondGlowB.intensity = (1.0 - d) * 1.4 * lanternBoost;

    this.causticBaseIntensity = 0.20 + d * 0.30;
    this.causticUniforms.uColor.value.copy(
      new THREE.Color('#8bb8f2').lerp(new THREE.Color('#a6f4ef'), d)
    );
  }

  // Quality ladder: [DPR cap, refraction scale]. Scale 0 = skip the
  // refraction pass entirely (water falls back to its tint shading).
  _qualitySettings() {
    return [
      { dprCap: 2, refraction: 0.65 },
      { dprCap: 1.5, refraction: 0.5 },
      { dprCap: 1.25, refraction: 0.4 },
      { dprCap: 1, refraction: 0 },
    ][this._quality];
  }

  resize(width, height) {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const { dprCap, refraction } = this._qualitySettings();
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    // Same-size resize is a no-op (Dec 25 2026): ResizeObserver +
    // visualViewport + the settle timer could re-fire resize with the
    // identical size, and every call reallocates the refraction target
    // and drawing buffer -- a visible hitch each time on the phone.
    const key = `${w}x${h}@${dpr}q${this._quality}`;
    if (key === this._lastResizeKey) return;
    this._lastResizeKey = key;
    this._lastSize = { w, h };

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    if (refraction > 0) {
      this.refractionRT.setSize(Math.max(256, Math.round(w * dpr * refraction)), Math.max(256, Math.round(h * dpr * refraction)));
    }

    const { frustumHalfW, frustumHalfH } = this._computeViewBounds(w, h);
    this.camera.left = -frustumHalfW;
    this.camera.right = frustumHalfW;
    this.camera.top = frustumHalfH;
    this.camera.bottom = -frustumHalfH;
    this.camera.updateProjectionMatrix();

    if (!this.cameraLerp.active && this.viewMode !== '3d') {
      this._snapCameraToMode(this.viewMode);
    }

    // Shadow frustum follows the wider Mac frustum so edge pads
    // still cast/receive correctly.
    if (this.sunLight) {
      const d = Math.max(11.5, frustumHalfW + 1.5, frustumHalfH + 1.5);
      const sc = this.sunLight.shadow.camera;
      if (Math.abs(sc.right - d) > 0.01) {
        sc.left = -d; sc.right = d; sc.top = d; sc.bottom = -d;
        sc.updateProjectionMatrix();
      }
    }

    // Replant (debounced) when the screen grows/shrinks enough that
    // vegetation would stop reaching the edges - e.g. dragging the
    // Mac window bigger or rotating a tablet.
    if (this._sceneryBuilt) {
      const needX = Math.max(1, this.viewHalfW / 8.5);
      const needZ = Math.max(1, this.viewHalfH / 5.5);
      if (Math.abs(needX / this._vegScale.x - 1) > 0.06 ||
          Math.abs(needZ / this._vegScale.z - 1) > 0.06) {
        clearTimeout(this._vegRebuildTimer);
        this._vegRebuildTimer = setTimeout(() => {
          this._buildScenery();
          const style = POND_STYLES[this.options.style] || POND_STYLES.zen;
          this.rockMat.color.set(style.rockColor);
          document.body.dataset.vegExtent = JSON.stringify(this.vegetationExtent());
        }, 450);
      }
    }
  }

  _computeViewBounds(w, h) {
    // Scale pond size dynamically from screen resolution and aspect
    // ratio (never a rigid fixed box).
    const aspect = Math.max(1, w) / Math.max(1, h);
    const areaScale = Math.max(0.78, Math.min(1.38, Math.sqrt((w * h) / (1280 * 760))));
    const baseHalfD = (5.4 * areaScale) / Math.pow(Math.min(aspect, 1.0), 0.36);
    this.bounds.halfD = Math.max(4.4, Math.min(10.5, baseHalfD));
    this.bounds.halfW = Math.max(3.1, Math.min(17.0, this.bounds.halfD * aspect));
    // Orthographic frustum covers pond bounds with screen aspect
    // matched exactly (no anisotropic stretch in portrait).
    const frustumHalfH = Math.max(this.bounds.halfD, this.bounds.halfW / aspect);
    const frustumHalfW = frustumHalfH * aspect;
    this.viewHalfW = frustumHalfW;
    this.viewHalfH = frustumHalfH;
    return { frustumHalfW, frustumHalfH };
  }

  _computeModeCamera(mode) {
    // Orthographic camera has no fov: frustum size (set in resize)
    // determines framing, height only needs to clear the pond and stay
    // inside near/far. Reading camera.fov here gave NaN height and a
    // blank pond (v1.2.1 regression, Dec 17 2026).
    const topCamH = 30;

    if (mode === 'top') {
      return {
        pos: new THREE.Vector3(0, topCamH, 0.001),
        look: new THREE.Vector3(0, 0, 0),
      };
    }
    if (mode === 'side') {
      // Intimate underwater nature-cam framing a scenic portion of the pond
      return {
        pos: new THREE.Vector3(0, -0.82, 6.2),
        look: new THREE.Vector3(0, -0.95, -2.5),
      };
    }
    const d = Math.max(9.0, this.bounds.halfD * 1.42);
    return {
      pos: new THREE.Vector3(d * 0.4, d * 0.66, d * 0.92),
      look: new THREE.Vector3(0, -0.55, 0),
    };
  }

  _snapCameraToMode(mode) {
    const target = this._computeModeCamera(mode);
    this.camera.position.copy(target.pos);
    this.controls.target.copy(target.look);
    this.camera.lookAt(target.look);
    this.controls.update();
    this._applyViewAtmosphere(mode);
  }

  _applyViewAtmosphere(mode) {
    this.lightShaftsGroup.visible = mode === 'side';
    if (this.scene.fog) {
      this.scene.fog.density = mode === 'side' ? 0.055 : 0.006;
    }
  }

  setViewMode(mode) {
    if (!['top', 'side', '3d'].includes(mode)) return;
    this.viewMode = mode;
    const target = this._computeModeCamera(mode);
    this.cameraLerp.targetPos.copy(target.pos);
    this.cameraLerp.targetLook.copy(target.look);
    this.cameraLerp.active = true;
    this.controls.enabled = mode === '3d';
    this._applyViewAtmosphere(mode);
  }

  spawnRipple(x, z, strength = 0.85) {
    if (!this.options.ripples) return;
    this.rippleSlots[this.rippleCursor].set(x, z, this.elapsed, strength);
    this.rippleCursor = (this.rippleCursor + 1) % MAX_RIPPLES;
  }

  spawnFeedPellets(normX, normY, count = 6, feedEventId = null) {
    const wx = (normX * 2 - 1) * this.bounds.halfW;
    const wz = (normY * 2 - 1) * this.bounds.halfD;
    this.spawnRipple(wx, wz, 1.05);

    // Shared geometry/material (Dec 25 2026): a fresh pair per feeding
    // was never disposed when pellets were eaten, leaking GPU buffers
    // a little more with every double-tap.
    if (!this._pelletGeom) {
      this._pelletGeom = new THREE.SphereGeometry(0.068, 10, 10);
      this._pelletMat = new THREE.MeshStandardMaterial({
        color: 0xd99248,
        roughness: 0.72,
      });
    }
    const pelletGeom = this._pelletGeom;
    const pelletMat = this._pelletMat;

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * 0.65;
      const px = Math.max(-this.bounds.halfW * 0.94, Math.min(this.bounds.halfW * 0.94, wx + Math.cos(ang) * rad));
      const pz = Math.max(-this.bounds.halfD * 0.94, Math.min(this.bounds.halfD * 0.94, wz + Math.sin(ang) * rad));
      const mesh = new THREE.Mesh(pelletGeom, pelletMat);
      mesh.position.set(px, -0.03, pz);
      mesh.castShadow = true;
      this.pelletsGroup.add(mesh);

      this.pellets.push({
        mesh,
        pos: mesh.position,
        age: 0,
        eaten: false,
        feedEventId,
        sinkSpeed: 0.055 + Math.random() * 0.03,
        driftX: (Math.random() - 0.5) * 0.12,
        driftZ: (Math.random() - 0.5) * 0.12,
      });
    }
  }

  worldToNormalized(x, z) {
    const nx = (x / this.bounds.halfW + 1) * 0.5;
    const ny = (z / this.bounds.halfD + 1) * 0.5;
    return {
      normX: Math.max(0.04, Math.min(0.96, nx)),
      normY: Math.max(0.04, Math.min(0.96, ny)),
    };
  }

  pickWaterPoint(ndcX, ndcY) {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = new THREE.Vector3();
    const ok = this.raycaster.ray.intersectPlane(this.waterPlane, hit);
    if (!ok) {
      return { x: 0, z: 0, normX: 0.5, normY: 0.5 };
    }
    const cx = Math.max(-this.bounds.halfW * 0.94, Math.min(this.bounds.halfW * 0.94, hit.x));
    const cz = Math.max(-this.bounds.halfD * 0.94, Math.min(this.bounds.halfD * 0.94, hit.z));
    const norm = this.worldToNormalized(cx, cz);
    return { x: cx, z: cz, ...norm };
  }

  handleSingleTap(ndcX, ndcY) {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = this.raycaster.intersectObjects(this.koiGroup.children, true);
    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj && obj.userData.koiIndex === undefined) {
        obj = obj.parent;
      }
      if (obj && obj.userData.koiIndex !== undefined) {
        const koi = this.koiList[obj.userData.koiIndex];
        if (koi) {
          koi.startle(hits[0].point, this.bounds);
          this.spawnRipple(hits[0].point.x, hits[0].point.z, 1.35);
          this.callbacks.onStartle(koi);
          return { hitKoi: true };
        }
      }
    }

    const pt = this.pickWaterPoint(ndcX, ndcY);
    this.spawnRipple(pt.x, pt.z, 0.95);
    return { hitKoi: false, point: pt };
  }

  handleDoubleTap(ndcX, ndcY) {
    return this.pickWaterPoint(ndcX, ndcY);
  }

  updateAndRender() {
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;
    this._frameCount++;
    // Frame-time monitor (Dec 25 2026): ignore the first second and
    // any huge gap (tab switch / screen lock is not slowness), then if
    // frames average worse than ~42fps over a sustained window, step
    // quality down once and re-check. Down-only: thermal throttling
    // does not recover because we asked nicely, and stepping back up
    // would just re-heat the phone and oscillate.
    if (this._frameCount > 60 && rawDt > 0 && rawDt < 0.25) {
      this._frameEmaMs += (rawDt * 1000 - this._frameEmaMs) * 0.04;
      if (
        this._frameCount % 120 === 0 &&
        this._frameEmaMs > 24 &&
        this._quality < 3
      ) {
        this._quality++;
        this._frameEmaMs = 16;
        document.body.dataset.pondQuality = String(this._quality);
        if (this._lastSize.w) this.resize(this._lastSize.w, this._lastSize.h);
      }
    }

    this.waterUniforms.uTime.value = this.elapsed;
    // Moving light (Andrew, Dec 8 2026): the drifting daylight/moonlight
    // dapple runs on its own clock so Options can freeze it; tap ripples
    // keep real time on uTime.
    // Round 5 (Andrew, Dec 9 2026): OFF no longer just freezes the
    // dapple - the dapple level fades to zero, taking the caustic light
    // patches, the surface sun glint and the breeze wobble with it, so
    // the pond is lit EVENLY with no localized hot spot. ON fades the
    // full dappled moving-light look back in.
    const dappleTarget = this.options.shimmer === false ? 0 : 1;
    this.dappleLevel +=
      (dappleTarget - this.dappleLevel) * Math.min(1, dt * 2.2);
    if (Math.abs(dappleTarget - this.dappleLevel) < 0.002) {
      this.dappleLevel = dappleTarget;
    }
    if (this.dappleLevel > 0.01) this.shimmerTime += dt * this.dappleLevel;
    this.waterUniforms.uBreezeTime.value = this.shimmerTime;
    this.waterUniforms.uDapple.value = this.dappleLevel;
    this.causticUniforms.uTime.value = this.shimmerTime;
    this.causticUniforms.uIntensity.value =
      this.causticBaseIntensity * this.dappleLevel;
    this.causticMesh.visible = this.dappleLevel > 0.01;

    if (this.cameraLerp.active) {
      const k = Math.min(1, dt * 4.8);
      this.camera.position.lerp(this.cameraLerp.targetPos, k);
      this.controls.target.lerp(this.cameraLerp.targetLook, k);
      if (this.viewMode !== '3d') {
        this.camera.lookAt(this.controls.target);
      }
      if (this.camera.position.distanceTo(this.cameraLerp.targetPos) < 0.03) {
        this.camera.position.copy(this.cameraLerp.targetPos);
        this.controls.target.copy(this.cameraLerp.targetLook);
        this.cameraLerp.active = false;
      }
    }
    if (this.controls.enabled) {
      this.controls.update();
    }

    for (let i = this.pellets.length - 1; i >= 0; i--) {
      const p = this.pellets[i];
      p.age += dt;
      if (p.age > 0.7) {
        p.pos.y -= p.sinkSpeed * dt;
      } else {
        p.pos.y = -0.03 + Math.sin(this.elapsed * 4.5 + i) * 0.012;
      }
      p.pos.x += p.driftX * dt;
      p.pos.z += p.driftZ * dt;

      if (p.eaten || p.pos.y <= this.bounds.floorY + 0.08 || p.age > 35) {
        this.pelletsGroup.remove(p.mesh);
        this.pellets.splice(i, 1);
      }
    }

    // Sun over the viewer's shoulder (Andrew, Dec 8 2026): the key light
    // follows the camera azimuth, so shadows fall away from whoever is
    // looking - any device, any view - instead of one fixed world angle.
    if (this.camera && this.sunLight) {
      const camAz = Math.atan2(this.camera.position.x, this.camera.position.z);
      this.sunLight.position.set(Math.sin(camAz) * 9.2, 15, Math.cos(camAz) * 9.2);
    }

    const koiCallbacks = {
      onEatPellet: (pellet, koi) => {
        if (pellet.eaten) return;
        pellet.eaten = true;
        this.spawnRipple(pellet.pos.x, pellet.pos.z, 0.75);
        this.callbacks.onPelletEaten(pellet, koi);
      },
      onSwimRipple: (x, z, strength) => {
        this.spawnRipple(x, z, strength);
      },
    };
    for (let i = 0; i < this.koiList.length; i++) {
      this.koiList[i].update(dt, this.elapsed, this.bounds, this.koiList, this.pellets, koiCallbacks, this._frameCount);
    }

    if (this.options.leaves) {
      for (let i = 0; i < this.lilyPads.length; i++) {
        const pad = this.lilyPads[i];
        const ph = pad.userData.phase;
        pad.position.y = (pad.userData.baseY || 0.034) + Math.sin(this.elapsed * 1.4 + ph) * 0.004;
        pad.rotation.z = Math.sin(this.elapsed * 1.1 + ph) * 0.025;
      }
      if (this.clusterPadsMesh && this.clusterPadItems && this._frameCount % 2 === 0) {
        const dummy = this._padDummy || (this._padDummy = new THREE.Object3D());
        for (let i = 0; i < this.clusterPadItems.length; i++) {
          const it = this.clusterPadItems[i];
          dummy.position.set(
            it.x,
            (it.y || 0.024) + Math.sin(this.elapsed * 1.35 + it.phase) * 0.003,
            it.z
          );
          dummy.rotation.set(
            Math.sin(this.elapsed * 1.05 + it.phase) * 0.02,
            it.rot,
            Math.cos(this.elapsed * 0.9 + it.phase) * 0.02
          );
          dummy.scale.setScalar(it.scale);
          dummy.updateMatrix();
          this.clusterPadsMesh.setMatrixAt(i, dummy.matrix);
        }
        this.clusterPadsMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (this.swayMats) {
      for (const m of this.swayMats) {
        if (m.userData.shader) m.userData.shader.uniforms.uSwayTime.value = this.elapsed;
      }
    }

    if (this.options.reeds) {
      for (let i = 0; i < this.reeds.length; i++) {
        const r = this.reeds[i];
        const ph = r.userData.phase;
        r.rotation.x = r.userData.baseRotX + Math.sin(this.elapsed * 1.15 + ph) * 0.035;
        r.rotation.z = r.userData.baseRotZ + Math.cos(this.elapsed * 0.95 + ph) * 0.035;
      }
    }

    if (this.options.ambient) {
      const dfT = this.elapsed * 0.42;
      const x = Math.sin(dfT) * this.bounds.halfW * 0.55;
      const z = Math.sin(dfT * 1.7 + 1.2) * this.bounds.halfD * 0.52;
      const dx = Math.cos(dfT) * this.bounds.halfW * 0.55 * 0.42;
      const dz = Math.cos(dfT * 1.7 + 1.2) * this.bounds.halfD * 0.52 * 0.42 * 1.7;
      this.dragonfly.position.set(x, 0.52 + Math.sin(this.elapsed * 3.1) * 0.14, z);
      this.dragonfly.rotation.y = Math.atan2(dx, dz);
      const wingBuzz = Math.sin(this.elapsed * 48) * 0.32;
      this.dfWingL.rotation.z = wingBuzz;
      this.dfWingR.rotation.z = -wingBuzz;

      if (this.elapsed > this.nextRainTime) {
        this.nextRainTime = this.elapsed + 1.4 + Math.random() * 2.2;
        if (this.options.ripples) {
          this.spawnRipple(
            (Math.random() * 2 - 1) * this.bounds.halfW * 0.85,
            (Math.random() * 2 - 1) * this.bounds.halfD * 0.85,
            0.48
          );
        }
      }
    }

    // Real water refraction pass when camera is above water surface
    const aboveWater =
      this.camera.position.y > 0.08 && this._qualitySettings().refraction > 0;
    this.waterUniforms.uUseRefraction.value = aboveWater ? 1.0 : 0.0;
    if (aboveWater) {
      // Above-water vegetation must NOT be in the refraction target:
      // the water shader samples it with a wobble offset, so pads/reeds
      // appeared twice - a shifted ghost under the real pad - which
      // read as pads redrawing/flickering (Andrew, Dec 17 2026).
      const leavesWas = this.leavesGroup.visible;
      const reedsWas = this.reedsGroup.visible;
      this.waterMesh.visible = false;
      this.leavesGroup.visible = false;
      this.reedsGroup.visible = false;
      this.renderer.setRenderTarget(this.refractionRT);
      this.renderer.render(this.scene, this.camera);
      this.renderer.setRenderTarget(null);
      this.waterMesh.visible = true;
      this.leavesGroup.visible = leavesWas;
      this.reedsGroup.visible = reedsWas;
    }

    this.renderer.render(this.scene, this.camera);
  }
}

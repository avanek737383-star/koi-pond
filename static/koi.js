import * as THREE from './vendor/three/three.module.min.js';

const VARIETIES = [
  'kohaku',
  'sanke',
  'showa',
  'yamabuki',
  'tancho',
  'asagi',
  'platinum',
  'ki_utsuri',
];

function seededRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createKoiTexture(variety, seed) {
  const rng = seededRng(seed);
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  let baseColor = '#faf7f0';
  let bellyColor = '#ece5d8';
  if (variety === 'showa') {
    baseColor = '#25272e';
    bellyColor = '#464954';
  } else if (variety === 'yamabuki') {
    baseColor = '#f7c844';
    bellyColor = '#fde79c';
  } else if (variety === 'asagi') {
    baseColor = '#6682a4';
    bellyColor = '#f0713d';
  } else if (variety === 'platinum') {
    baseColor = '#fcfdff';
    bellyColor = '#e6edf6';
  } else if (variety === 'ki_utsuri') {
    baseColor = '#23242a';
    bellyColor = '#e8aa2f';
  }

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, bellyColor);
  grad.addColorStop(0.22, baseColor);
  grad.addColorStop(0.5, baseColor);
  grad.addColorStop(0.78, baseColor);
  grad.addColorStop(1.0, bellyColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const paintBlob = (color, cx, cy, rx, ry, rot = 0) => {
    // Feathered edges (Andrew, Dec 8 2026): hard vector ellipses read as
    // fake - real koi markings bleed softly into the base color.
    for (const [scale, alpha] of [[1.3, 0.3], [1.12, 0.5], [1.0, 0.92]]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * scale, ry * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };

  const paintPattern = (color, count, minR, maxR) => {
    for (let i = 0; i < count; i++) {
      const cy = h * 0.11 + rng() * h * 0.74;
      const cx = w * (0.26 + rng() * 0.48);
      const rx = (minR + rng() * (maxR - minR)) * (w / 512);
      const ry = (minR * 0.9 + rng() * (maxR - minR) * 1.25) * (w / 512);
      const rot = (rng() - 0.5) * 0.85;
      paintBlob(color, cx, cy, rx, ry, rot);
      paintBlob(
        color,
        cx + (rng() - 0.5) * rx * 0.9,
        cy + (rng() - 0.5) * ry * 0.9,
        rx * 0.72,
        ry * 0.78,
        rot
      );
      paintBlob(
        color,
        cx + (rng() - 0.5) * rx * 0.7,
        cy + (rng() - 0.5) * ry * 0.7,
        rx * 0.54,
        ry * 0.58,
        rot + 0.3
      );
    }
  };

  if (variety === 'kohaku') {
    paintPattern('#e64526', 5 + Math.floor(rng() * 3), 26, 56);
  } else if (variety === 'sanke') {
    paintPattern('#e54324', 4, 28, 54);
    paintPattern('#202228', 5, 11, 24);
  } else if (variety === 'showa') {
    paintPattern('#faf7f0', 4, 28, 56);
    paintPattern('#e94b28', 4, 26, 50);
  } else if (variety === 'tancho') {
    paintBlob('#de2a1d', w * 0.5, h * 0.125, 60, 44, 0);
  } else if (variety === 'ki_utsuri') {
    paintPattern('#f3b22d', 5, 28, 56);
  } else if (variety === 'asagi') {
    paintBlob('#ec6932', w * 0.14, h * 0.45, 42, 82, 0);
    paintBlob('#ec6932', w * 0.86, h * 0.45, 42, 82, 0);
  }

  // Fine body mottle so the flanks are not flat vector color
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(20,16,8,0.045)';
    ctx.fillRect(rng() * w, rng() * h, 2.2, 2.2);
  }

  // Subtle dorsal sheen & delicate scale pattern
  // Round 5: the sheen band was tight enough to read as a painted white
  // stripe down the back in the Dec 9 recording - softer and wider now.
  const sheen = ctx.createLinearGradient(0, 0, w, 0);
  sheen.addColorStop(0.0, 'rgba(0,0,0,0.08)');
  sheen.addColorStop(0.32, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.07)');
  sheen.addColorStop(0.68, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(1.0, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle =
    variety === 'showa' || variety === 'ki_utsuri'
      ? 'rgba(255,255,255,0.055)'
      : 'rgba(25,35,45,0.055)';
  ctx.lineWidth = 1.2;
  const stepX = 18;
  const stepY = 14;
  for (let y = 36; y < h - 12; y += stepY) {
    const offset = ((y / stepY) % 2) * (stepX * 0.5);
    for (let x = 36 + offset; x < w - 36; x += stepX) {
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.quadraticCurveTo(x + 8, y, x, y + 6);
      ctx.quadraticCurveTo(x - 8, y, x, y - 6);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFinTexture(tintHex) {
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // u (x): 0 = base attached to body, 1 = outer feathered tip
  // v (y): 0..1 across fin span
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  const c = new THREE.Color(tintHex);
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  // Round 5 (Andrew, Dec 9 2026): fins were nearly opaque at the base and
  // blew out to pale blobs under the sun from the top view. More
  // translucent overall so they read as membrane, not attachments.
  grad.addColorStop(0.0, `rgba(${r},${g},${b},0.62)`);
  grad.addColorStop(0.55, `rgba(${r},${g},${b},0.44)`);
  grad.addColorStop(0.88, `rgba(${r},${g},${b},0.16)`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Delicate translucent fin rays
  ctx.strokeStyle = `rgba(255,255,255,0.22)`;
  ctx.lineWidth = 1.2;
  for (let i = 1; i < 14; i++) {
    const y = (i / 14) * h;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5 + (y - h * 0.5) * 0.35);
    ctx.lineTo(w * 0.92, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getFinTint(variety) {
  switch (variety) {
    case 'yamabuki':
      return 0xfbe082;
    case 'showa':
      return 0xe6e3dc;
    case 'ki_utsuri':
      return 0xf0be4c;
    case 'asagi':
      return 0xf39266;
    case 'platinum':
      return 0xf9fcff;
    default:
      return 0xfaf5ec;
  }
}

function buildBodyGeometry(length) {
  const segsZ = 36;
  const segsR = 24;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= segsZ; iz++) {
    const t = iz / segsZ; // 0 = snout, 1 = tail peduncle
    const z = (0.5 - t) * length;

    // Fuller, plumper organic koi silhouette
    let rx;
    let ry;
    if (t < 0.27) {
      const k = t / 0.27;
      const ease = Math.sin(k * Math.PI * 0.5);
      rx = (0.022 + 0.155 * Math.pow(ease, 0.68)) * length;
      ry = (0.018 + 0.138 * Math.pow(ease, 0.72)) * length;
    } else {
      const k = (t - 0.27) / 0.73;
      rx = 0.177 * Math.pow(1 - k * 0.84, 1.38) * length;
      ry = 0.156 * Math.pow(1 - k * 0.74, 1.15) * length;
    }

    const yOffset = Math.sin(t * Math.PI) * 0.018 * length;

    for (let ir = 0; ir <= segsR; ir++) {
      const u = ir / segsR;
      const theta = (u - 0.5) * Math.PI * 2;
      // Slightly broader dorsal shoulders, smoother belly
      const shoulder = Math.cos(theta) > 0 ? 1.04 : 0.94;
      const x = Math.sin(theta) * rx * shoulder;
      const y = Math.cos(theta) * ry + yOffset;
      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  for (let iz = 0; iz < segsZ; iz++) {
    for (let ir = 0; ir < segsR; ir++) {
      const a = iz * (segsR + 1) + ir;
      const b = a + segsR + 1;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c);
      indices.push(c, b, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.userData.restPos = new Float32Array(positions);
  return geom;
}

function buildTailFinGeometry(length) {
  const segsZ = 14;
  const segsY = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= segsZ; iz++) {
    const k = iz / segsZ;
    const t = 0.96 + k * 0.36;
    const z = (0.5 - t) * length;
    const span = (0.045 + Math.pow(k, 0.82) * 0.21) * length;

    for (let iy = 0; iy <= segsY; iy++) {
      const v = iy / segsY;
      const centered = v * 2 - 1;
      // Soft rounded-fork butterfly tail silhouette
      const forkPull = Math.pow(k, 1.1) * (1 - centered * centered) * 0.1 * length;
      const y = centered * span;
      positions.push(0, y, z + forkPull);
      uvs.push(k, v);
    }
  }

  for (let iz = 0; iz < segsZ; iz++) {
    for (let iy = 0; iy < segsY; iy++) {
      const a = iz * (segsY + 1) + iy;
      const b = a + segsY + 1;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c);
      indices.push(c, b, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.userData.restPos = new Float32Array(positions);
  return geom;
}

function buildDorsalFinGeometry(length) {
  const segsZ = 14;
  const segsY = 4;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= segsZ; iz++) {
    const k = iz / segsZ;
    const t = 0.34 + k * 0.38;
    const z = (0.5 - t) * length;
    const baseHeight = Math.sin(Math.pow(k, 0.78) * Math.PI) * 0.115 * length + 0.015 * length;
    const baseY = 0.105 * length * (1 - k * 0.48);

    for (let iy = 0; iy <= segsY; iy++) {
      const v = iy / segsY;
      const y = baseY + v * baseHeight;
      const sweepZ = z - v * (0.045 + k * 0.055) * length;
      positions.push(0, y, sweepZ);
      uvs.push(v, k);
    }
  }

  for (let iz = 0; iz < segsZ; iz++) {
    for (let iy = 0; iy < segsY; iy++) {
      const a = iz * (segsY + 1) + iy;
      const b = a + segsY + 1;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c);
      indices.push(c, b, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.userData.restPos = new Float32Array(positions);
  return geom;
}

function buildPectoralFinGeometry(length, side, scale = 1.0) {
  // Smooth organic fan with radial UV (u = 0 at root, 1 at outer rim)
  const segR = 8;
  const segA = 12;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ir = 0; ir <= segR; ir++) {
    const u = ir / segR;
    for (let ia = 0; ia <= segA; ia++) {
      const v = ia / segA;
      const angle = -0.55 + v * 1.55; // fan sweep backward
      const reach = (0.24 * scale * length) * u * (0.75 + 0.35 * Math.sin(v * Math.PI));
      const x = side * Math.cos(angle) * reach;
      const z = -Math.sin(angle) * reach;
      const y = -0.02 * u * length + Math.sin(v * Math.PI) * 0.015 * u * length;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let ir = 0; ir < segR; ir++) {
    for (let ia = 0; ia < segA; ia++) {
      const a = ir * (segA + 1) + ia;
      const b = a + segA + 1;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c);
      indices.push(c, b, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export class KoiAgent {
  constructor(index, bounds) {
    this.index = index;
    this.variety = VARIETIES[index % VARIETIES.length];
    this.length = 1.12 + (index % 4) * 0.14 + Math.random() * 0.15;

    this.group = new THREE.Group();
    this.group.userData.koiIndex = index;

    const tex = createKoiTexture(this.variety, 9137 + index * 7919);
    const bodyMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.34,
      metalness: this.variety === 'yamabuki' || this.variety === 'platinum' ? 0.18 : 0.05,
    });

    const finTex = createFinTexture(getFinTint(this.variety));
    // Round 5 (Andrew, Dec 9 2026): from the top view the fins read as
    // fake - pale shapes showing through/over the body. depthWrite back
    // ON so fins occlude and are occluded like real anatomy instead of
    // ghosting, and a rougher finish so they stop blowing out to white
    // discs under the sun.
    const finMat = new THREE.MeshStandardMaterial({
      map: finTex,
      transparent: true,
      roughness: 0.62,
      side: THREE.DoubleSide,
      depthWrite: true,
    });

    this.bodyGeom = buildBodyGeometry(this.length);
    this.bodyMesh = new THREE.Mesh(this.bodyGeom, bodyMat);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = false; // self-shadow acne flicker
    this.bodyMesh.userData.koiIndex = index;
    this.group.add(this.bodyMesh);

    this.tailGeom = buildTailFinGeometry(this.length);
    this.tailMesh = new THREE.Mesh(this.tailGeom, finMat);
    this.tailMesh.userData.koiIndex = index;
    this.group.add(this.tailMesh);

    this.dorsalGeom = buildDorsalFinGeometry(this.length);
    this.dorsalMesh = new THREE.Mesh(this.dorsalGeom, finMat);
    this.dorsalMesh.userData.koiIndex = index;
    this.group.add(this.dorsalMesh);

    // Round 5: stronger downward dihedral on the paired fins. Lying near
    // flat, they caught the sun full-face from above and read as white
    // discs glued to the shoulders; angled down they foreshorten from
    // the top view and sit like fins again. (update() animates rotation
    // x/y only, so these z tilts persist.)
    this.leftFin = new THREE.Mesh(buildPectoralFinGeometry(this.length, 1, 1.0), finMat);
    this.leftFin.position.set(0.11 * this.length, -0.05 * this.length, 0.22 * this.length);
    this.leftFin.rotation.z = -0.52;
    this.group.add(this.leftFin);

    this.rightFin = new THREE.Mesh(buildPectoralFinGeometry(this.length, -1, 1.0), finMat);
    this.rightFin.position.set(-0.11 * this.length, -0.05 * this.length, 0.22 * this.length);
    this.rightFin.rotation.z = 0.52;
    this.group.add(this.rightFin);

    // Smaller pelvic fins
    this.pelvicL = new THREE.Mesh(buildPectoralFinGeometry(this.length, 1, 0.52), finMat);
    this.pelvicL.position.set(0.06 * this.length, -0.095 * this.length, -0.02 * this.length);
    this.pelvicL.rotation.z = -0.58;
    this.group.add(this.pelvicL);

    this.pelvicR = new THREE.Mesh(buildPectoralFinGeometry(this.length, -1, 0.52), finMat);
    this.pelvicR.position.set(-0.06 * this.length, -0.095 * this.length, -0.02 * this.length);
    this.pelvicR.rotation.z = 0.58;
    this.group.add(this.pelvicR);

    // Subtle integrated eyes
    const eyeGeom = new THREE.SphereGeometry(0.018 * this.length, 10, 10);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.12 });
    const eyeL = new THREE.Mesh(eyeGeom, eyeMat);
    eyeL.position.set(0.078 * this.length, 0.032 * this.length, 0.38 * this.length);
    const eyeR = new THREE.Mesh(eyeGeom, eyeMat);
    eyeR.position.set(-0.078 * this.length, 0.032 * this.length, 0.38 * this.length);
    this.group.add(eyeL, eyeR);

    this.pos = new THREE.Vector3(
      (Math.random() - 0.5) * bounds.halfW * 1.4,
      -0.38 - Math.random() * 1.15,
      (Math.random() - 0.5) * bounds.halfD * 1.4
    );
    this.heading = Math.random() * Math.PI * 2;
    this.pitch = 0;
    this.baseCruiseSpeed = 0.92 + Math.random() * 0.32;
    this.speed = this.baseCruiseSpeed;
    this.swimPhase = Math.random() * Math.PI * 2;
    this.glideClock = Math.random() * 6.0;
    this.wanderAngle = (Math.random() - 0.5) * 0.8;
    this.wanderTimer = 1.5 + Math.random() * 2.5;
    this.turnRate = 0;
    this.smoothedTurn = 0;
    // Round 5 natural-motion state (Andrew, Dec 9 2026): yaw velocity so
    // turns ease in and out instead of snapping to a constant rate, a
    // low-passed steering vector so target/wander changes never demand
    // an instant heading change, and a drift cycle so a cruising fish
    // sometimes just coasts nearly still.
    this.yawVel = 0;
    this.steerX = Math.sin(this.heading);
    this.steerZ = Math.cos(this.heading);
    this.driftTimer = 4 + Math.random() * 9;
    this.driftTime = 0;

    this.state = 'cruise'; // 'cruise' | 'feed' | 'startle'
    this.startleVec = new THREE.Vector2(0, 1);
    this.startleElapsed = 0;
    this.lastRippleTime = 0;

    this.target = new THREE.Vector3();
    this.pickCruiseTarget(bounds);
    this.group.position.copy(this.pos);
  }

  pickCruiseTarget(bounds) {
    const padX = Math.max(1.0, bounds.halfW * 0.88);
    const padZ = Math.max(1.0, bounds.halfD * 0.88);
    const targetY =
      bounds.floorY + 0.42 + Math.random() * (Math.abs(bounds.floorY) - 0.68);
    // Round 5: sample a few candidate points and keep the one that asks
    // for the least turning - mostly ahead of the fish, a little farther
    // away. A target picked blind could sit directly behind the fish and
    // demand a U-turn; real koi wander forward.
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < 6; i++) {
      const cx = (Math.random() * 2 - 1) * padX;
      const cz = (Math.random() * 2 - 1) * padZ;
      const dx = cx - this.pos.x;
      const dz = cz - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.4) continue;
      let dd = Math.atan2(dx, dz) - this.heading;
      while (dd > Math.PI) dd -= Math.PI * 2;
      while (dd < -Math.PI) dd += Math.PI * 2;
      const score = Math.cos(dd) * 1.25 + dist * 0.06 + Math.random() * 0.35;
      if (score > bestScore) {
        bestScore = score;
        best = { x: cx, z: cz };
      }
    }
    if (best) {
      this.target.set(best.x, targetY, best.z);
    } else {
      this.target.set(
        (Math.random() * 2 - 1) * padX,
        targetY,
        (Math.random() * 2 - 1) * padZ
      );
    }
  }

  startle(tapPoint, bounds) {
    this.state = 'startle';
    this.startleElapsed = 0;
    const away = new THREE.Vector2(this.pos.x - tapPoint.x, this.pos.z - tapPoint.z);
    if (away.lengthSq() < 0.01) {
      away.set(Math.sin(this.heading), Math.cos(this.heading));
    }
    away.normalize();
    this.startleVec.copy(away);

    const escapeDist = Math.hypot(bounds.halfW, bounds.halfD) + 6.0;
    this.target.set(
      this.pos.x + away.x * escapeDist,
      Math.max(bounds.floorY + 0.45, Math.min(-0.07 - 0.25 * this.length, this.pos.y)),
      this.pos.z + away.y * escapeDist
    );
    // Immediate constant burst velocity!
    this.speed = 5.4;
  }

  update(dt, time, bounds, allKoi, pellets, callbacks, frameCount = 0) {
    const safeDt = Math.min(dt, 0.05);
    this.glideClock += safeDt;

    if (this.state === 'startle') {
      this.startleElapsed += safeDt;
      // Stay at constant escape velocity until completely off-screen!
      const marginOffscreen = this.length * 1.45;
      const exitedScreen =
        Math.abs(this.pos.x) > bounds.halfW + marginOffscreen ||
        Math.abs(this.pos.z) > bounds.halfD + marginOffscreen;
      if ((exitedScreen && this.startleElapsed > 0.45) || this.startleElapsed > 5.0) {
        this.state = 'cruise';
        this.pickCruiseTarget(bounds);
      }
    } else {
      let bestPellet = null;
      let bestDistSq = Infinity;
      for (let i = 0; i < pellets.length; i++) {
        const p = pellets[i];
        if (p.eaten) continue;
        const d2 = this.pos.distanceToSquared(p.pos);
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestPellet = p;
        }
      }
      if (bestPellet) {
        this.state = 'feed';
        this.target.copy(bestPellet.pos);
        if (bestDistSq < 0.36 * this.length * this.length) {
          callbacks.onEatPellet(bestPellet, this);
        }
      } else {
        if (this.state === 'feed') {
          this.state = 'cruise';
          this.pickCruiseTarget(bounds);
        }
        this.wanderTimer -= safeDt;
        if (this.wanderTimer <= 0) {
          this.wanderTimer = 1.6 + Math.random() * 2.4;
          this.wanderAngle = (Math.random() - 0.5) * 0.85;
        }
        // Round 5 drift cycle (cruise only): count down to the next
        // coast, or count down the coast itself.
        if (this.driftTime > 0) {
          this.driftTime -= safeDt;
        } else {
          this.driftTimer -= safeDt;
          if (this.driftTimer <= 0) {
            this.driftTime = 1.4 + Math.random() * 2.4;
            this.driftTimer = 7 + Math.random() * 10;
          }
        }
        const distToTargetSq =
          (this.pos.x - this.target.x) ** 2 + (this.pos.z - this.target.z) ** 2;
        if (distToTargetSq < 2.8) {
          this.pickCruiseTarget(bounds);
        }
      }
    }

    // Desired steering direction
    let desiredX;
    let desiredZ;
    if (this.state === 'startle') {
      desiredX = this.startleVec.x;
      desiredZ = this.startleVec.y;
    } else {
      desiredX = this.target.x - this.pos.x;
      desiredZ = this.target.z - this.pos.z;
      const lenXZ = Math.hypot(desiredX, desiredZ) || 1;
      desiredX /= lenXZ;
      desiredZ /= lenXZ;

      // Subtle organic meandering curve during cruise
      if (this.state === 'cruise') {
        const perpX = -desiredZ;
        const perpZ = desiredX;
        const sway = Math.sin(this.glideClock * 0.75 + this.index) * 0.25 + this.wanderAngle * 0.22;
        desiredX += perpX * sway;
        desiredZ += perpZ * sway;
      }

      // Smooth separation between neighboring koi
      for (let i = 0; i < allKoi.length; i++) {
        const other = allKoi[i];
        if (other === this) continue;
        const dx = this.pos.x - other.pos.x;
        const dz = this.pos.z - other.pos.z;
        const d2 = dx * dx + dz * dz;
        const minDist = 1.15 * this.length;
        if (d2 > 0.0001 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const push = ((minDist - d) / minDist) * 1.15;
          desiredX += (dx / d) * push;
          desiredZ += (dz / d) * push;
        }
      }

      // Soft curved turn-back near edges (no sharp box bounce)
      const softX = bounds.halfW * 0.88;
      const softZ = bounds.halfD * 0.88;
      if (Math.abs(this.pos.x) > softX) {
        desiredX -= Math.sign(this.pos.x) * ((Math.abs(this.pos.x) - softX) * 1.6 + 0.6);
      }
      if (Math.abs(this.pos.z) > softZ) {
        desiredZ -= Math.sign(this.pos.z) * ((Math.abs(this.pos.z) - softZ) * 1.6 + 0.6);
      }
    }

    // Round 5 natural turning (Andrew, Dec 9 2026): two layers of
    // smoothing between "where the fish wants to go" and its heading.
    // (1) The desired direction itself is low-passed, so a new target, a
    // wander change or a neighbour's push bends the demand gradually
    // instead of stepping it. (2) The heading chases the demand through
    // a yaw velocity with limited angular acceleration, so turns ease
    // in, arc, and ease out - no constant-rate robotic pivots. Startle
    // bypasses both layers: a C-start is supposed to snap.
    let desiredHeading;
    if (this.state === 'startle') {
      desiredHeading = Math.atan2(desiredX, desiredZ);
      this.steerX = Math.sin(this.heading);
      this.steerZ = Math.cos(this.heading);
    } else {
      const steerTau = this.state === 'feed' ? 0.28 : 0.7;
      const blend = 1 - Math.exp(-safeDt / steerTau);
      this.steerX += (desiredX - this.steerX) * blend;
      this.steerZ += (desiredZ - this.steerZ) * blend;
      const sLen = Math.hypot(this.steerX, this.steerZ);
      desiredHeading =
        sLen > 0.001
          ? Math.atan2(this.steerX / sLen, this.steerZ / sLen)
          : this.heading;
    }
    let angleDiff = desiredHeading - this.heading;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    const baseTurnRate =
      this.state === 'startle' ? 11.5 : this.state === 'feed' ? 3.8 : 1.25;
    // A fish turns by swimming through the turn (Andrew, Dec 8 2026):
    // turn authority scales with forward speed, so a gliding fish arcs
    // wide and lazy instead of pivoting in place. Startle keeps its snap -
    // a real fish's C-start is the one honest pivot it owns.
    const speedAuthority = this.state === 'startle'
      ? 1
      : Math.min(1, Math.max(0.18, this.speed / Math.max(this.baseCruiseSpeed, 0.001)));
    const maxTurnRate = baseTurnRate * speedAuthority;
    if (this.state === 'startle') {
      const deltaHeading = Math.max(
        -maxTurnRate * safeDt,
        Math.min(maxTurnRate * safeDt, angleDiff)
      );
      this.heading += deltaHeading;
      this.yawVel = deltaHeading / Math.max(safeDt, 0.001);
    } else {
      const demanded = Math.max(
        -maxTurnRate,
        Math.min(maxTurnRate, angleDiff * 2.0)
      );
      const maxYawAccel = this.state === 'feed' ? 7.0 : 1.7;
      const dv = demanded - this.yawVel;
      this.yawVel += Math.max(
        -maxYawAccel * safeDt,
        Math.min(maxYawAccel * safeDt, dv)
      );
      this.heading += this.yawVel * safeDt;
    }
    this.turnRate = this.yawVel;
    this.smoothedTurn += (this.turnRate - this.smoothedTurn) * Math.min(1, safeDt * 6.5);

    // Burst-and-glide cadence for natural cruise; constant high speed for startle
    if (this.state === 'startle') {
      this.speed = 5.4;
    } else if (this.state === 'feed') {
      const targetSpeed = this.baseCruiseSpeed * 2.35;
      this.speed += (targetSpeed - this.speed) * Math.min(1, safeDt * 4.5);
    } else {
      // Natural stroke -> glide cadence, plus the round-5 drift cycle:
      // every so often a cruising fish stops swimming and just coasts.
      const cadence = 0.78 + 0.34 * Math.max(0, Math.sin(this.glideClock * 1.35 + this.index));
      let targetSpeed = this.baseCruiseSpeed * cadence;
      let ease = 2.4;
      if (this.driftTime > 0) {
        targetSpeed = this.baseCruiseSpeed * 0.13;
        ease = 1.5; // settle into the coast gently, no braking jolt
      }
      this.speed += (targetSpeed - this.speed) * Math.min(1, safeDt * ease);
    }

    const dirX = Math.sin(this.heading);
    const dirZ = Math.cos(this.heading);

    this.pos.x += dirX * this.speed * safeDt;
    this.pos.z += dirZ * this.speed * safeDt;

    // Keep the whole fish under the surface: dorsal fin top sits
    // ~0.24*length above center, so center must stay below that plus
    // clearance - otherwise backs/fins randomly break the surface
    // mid-cruise instead of swimming out (Andrew, Dec 17 2026).
    const surfaceCeiling = -0.07 - 0.25 * this.length;
    const desiredY = Math.max(
      bounds.floorY + 0.34,
      Math.min(surfaceCeiling, this.target.y)
    );
    const dy = desiredY - this.pos.y;
    const vertRate = this.state === 'feed' ? 2.8 : 0.85;
    this.pos.y += dy * Math.min(1, safeDt * vertRate);
    this.pos.y = Math.max(bounds.floorY + 0.3, Math.min(surfaceCeiling, this.pos.y));

    const targetPitch = Math.max(-0.34, Math.min(0.34, -dy * 0.42));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, safeDt * 4.5);

    const bankRoll = Math.max(-0.24, Math.min(0.24, -this.smoothedTurn * 0.11));
    this.group.position.copy(this.pos);
    this.group.rotation.set(this.pitch, this.heading, bankRoll, 'YXZ');

    // Subtle surface swim wake ripples
    const rippleInterval = this.state === 'startle' ? 0.09 : 0.65;
    if (this.pos.y > -0.7 && time - this.lastRippleTime > rippleInterval) {
      this.lastRippleTime = time;
      if (this.state === 'startle' || Math.random() < 0.45) {
        callbacks.onSwimRipple(
          this.pos.x + dirX * 0.25 * this.length,
          this.pos.z + dirZ * 0.25 * this.length,
          this.state === 'startle' ? 0.62 : 0.2
        );
      }
    }

    // Spine tail beat + glide attenuation
    const beatBoost =
      this.state === 'startle'
        ? 1.4
        : this.state === 'feed'
        ? 1.15
        : 0.55 + 0.45 * Math.max(0, Math.sin(this.glideClock * 1.35 + this.index));
    const freq = 1.5 + this.speed * 2.9;
    this.swimPhase += freq * safeDt;
    // Round 5: tail effort follows actual speed - a drifting fish's tail
    // goes nearly still instead of beating on at cruise amplitude, and
    // the beat itself slows as the fish slows.
    const effort =
      this.state === 'startle'
        ? 1
        : Math.max(0.22, Math.min(1.1, this.speed / Math.max(this.baseCruiseSpeed, 0.001)));
    const tailAmp = 0.068 * this.length * beatBoost * effort;
    const turnBend = Math.max(-0.2, Math.min(0.2, -this.smoothedTurn * 0.055)) * this.length;

    const spineDeform = (zLocal) => {
      const t = Math.max(0, Math.min(1.38, 0.5 - zLocal / this.length));
      const amp = Math.pow(Math.max(0, t - 0.12), 1.48) * tailAmp;
      const wave = Math.sin(this.swimPhase - t * 5.0) * amp;
      const curve = turnBend * t * t;
      return wave + curve;
    };

    const deformGeom = (geom) => {
      const posAttr = geom.attributes.position;
      const rest = geom.userData.restPos;
      for (let i = 0; i < posAttr.count; i++) {
        const i3 = i * 3;
        const rx = rest[i3];
        const ry = rest[i3 + 1];
        const rz = rest[i3 + 2];
        posAttr.array[i3] = rx + spineDeform(rz);
        posAttr.array[i3 + 1] = ry;
        posAttr.array[i3 + 2] = rz;
      }
      posAttr.needsUpdate = true;
    };

    deformGeom(this.bodyGeom);
    // Round 5: the body is CPU-deformed every frame but its normals were
    // left at the rest pose, so light and received shadows were sampled
    // against a shape the fish no longer had - the crawling shadow and
    // specular artifacts on the gray koi in the Dec 9 recording.
    // Recompute so shading rides the actual swimming surface -- but
    // staggered (Dec 25 2026): half the fish per frame, alternating, so
    // normals refresh at ~30Hz per fish instead of every fish paying
    // computeVertexNormals every frame on a hot phone. The deform
    // itself still runs every frame, so swimming never steps.
    if ((frameCount + this.index) % 2 === 0) {
      this.bodyGeom.computeVertexNormals();
    }
    deformGeom(this.tailGeom);
    deformGeom(this.dorsalGeom);

    // Sculling fins (Andrew, Dec 8 2026): EVERY fin must visibly move -
    // the pelvic fins were built but never animated and read as glued on.
    // Pectorals row; pelvics trail a half-beat behind.
    const finStroke = Math.sin(this.swimPhase * 0.72) * 0.24;
    this.leftFin.rotation.y = finStroke;
    this.rightFin.rotation.y = -finStroke;
    this.leftFin.rotation.x = Math.sin(this.swimPhase * 0.72 - 0.55) * 0.10;
    this.rightFin.rotation.x = Math.sin(this.swimPhase * 0.72 - 0.55) * 0.10;
    const pelvicStroke = Math.sin(this.swimPhase * 0.72 - 0.95) * 0.16;
    this.pelvicL.rotation.y = pelvicStroke;
    this.pelvicR.rotation.y = -pelvicStroke;
  }

  dispose() {
    this.bodyGeom.dispose();
    this.tailGeom.dispose();
    this.dorsalGeom.dispose();
    this.leftFin.geometry.dispose();
    this.rightFin.geometry.dispose();
    this.pelvicL.geometry.dispose();
    this.pelvicR.geometry.dispose();
    if (this.bodyMesh.material.map) {
      this.bodyMesh.material.map.dispose();
    }
    this.bodyMesh.material.dispose();
    if (this.tailMesh.material.map) {
      this.tailMesh.material.map.dispose();
    }
    this.tailMesh.material.dispose();
  }
}

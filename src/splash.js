// The splash a cart throws up as it drives into a pond: a ring of droplets
// flung out around the cart across the water and up into the air, falling
// back under their own weight, and a foam ring growing out over the pond's
// face — the picture of the splash the pond's own sound plays (see
// src/ambience.js). The droplets are one pool of points and the foam rings
// two flat rings, so a splash is a handful of draw calls and nothing is
// loaded from disk: the droplet is a soft round blob drawn into a canvas.
//
// The splash is only ever drawn: nothing in the race's physics sees it,
// and a cart held in the pond throws one up only as it drives in — never
// again every frame it sits in the water.

import * as THREE from 'three';

const MAX_DROPS = 120; // droplets the pool holds at once
const RING_COUNT = 2; // foam rings thrown up with one splash
const GRAVITY = 9.8; // m/s² the droplets fall at
const DRAG = 1.2; // 1/s, which holds the spray back as it flies
const DROP_SIZE = 0.24; // m, one droplet's own glow
const SPRAY_UP = 4.2; // m/s the fastest droplet is thrown up at
const SPRAY_OUT = 2.6; // m/s the furthest one flies out from the cart
const DROP_LIFE = 0.8; // s a droplet flies before it is gone
const RING_FROM = 0.75; // m a foam ring starts at, round the cart's rim
const RING_SPREAD = 2.6; // m it grows out across the pond by
const RING_LIFE = 0.75; // s a foam ring grows and fades for
const RING_DELAY = 0.14; // s between the first foam ring and the second
// The water's own colour: a pale blue-white spray, bright against the pond.
const DROP_R = 0.88;
const DROP_G = 0.96;
const DROP_B = 1;

export class WaterSplash {
  constructor() {
    this.positions = new Float32Array(MAX_DROPS * 3);
    this.colors = new Float32Array(MAX_DROPS * 4);
    this.velocities = new Float32Array(MAX_DROPS * 3);
    this.life = new Float32Array(MAX_DROPS);
    this.max = new Float32Array(MAX_DROPS);
    this.floor = new Float32Array(MAX_DROPS);
    for (let i = 0; i < MAX_DROPS; i++) this.positions[i * 3 + 1] = -999;

    const geometry = new THREE.BufferGeometry();
    this.positionAttr = new THREE.BufferAttribute(this.positions, 3);
    this.positionAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.positionAttr);
    this.colorAttr = new THREE.BufferAttribute(this.colors, 4);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('color', this.colorAttr);

    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      map: dropTexture(),
      size: DROP_SIZE,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      fog: false
    }));
    // A droplet is moved out of the box its first positions gave the
    // geometry, so no culling box may be left behind to hide it.
    points.frustumCulled = false;

    this.cursor = 0;
    this.rings = [];
    this.group = new THREE.Group();
    this.group.add(points);
    for (let r = 0; r < RING_COUNT; r++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#eaf7ff',
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        mat,
        x: 0,
        y: 0,
        z: 0,
        age: 0,
        life: 0,
        from: RING_FROM,
        spread: RING_SPREAD,
        strength: 1
      });
    }
  }

  /// Throws one splash up from (x, y, z) — the pond's water surface — of
  /// `strength` 0.4..1: droplets flung from the cart's own rim, all the way
  /// round it, out across the water and up into the air, and a foam ring
  /// growing out over the pond's face. `vx, vz` is the cart's own velocity,
  /// so the spray is carried a little ahead of it, as the cart throws it.
  splash(x, y, z, strength = 1, vx = 0, vz = 0) {
    const power = Math.min(1, Math.max(0.2, strength));
    const count = Math.round(20 + 34 * power);
    const spin = Math.random() * Math.PI * 2;
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (i + 1) % MAX_DROPS;
      const j = i * 3;
      const k = i * 4;
      // Out from the cart's own rim, all the way round it: the ring of
      // water is thrown up around the cart rather than out of one point.
      const angle = spin + (n / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const rim = 0.55 + Math.random() * 0.4;
      this.positions[j] = x + Math.cos(angle) * rim;
      this.positions[j + 1] = y + 0.06;
      this.positions[j + 2] = z + Math.sin(angle) * rim;
      const out = SPRAY_OUT * (0.4 + Math.random() * 0.6) * power;
      this.velocities[j] = Math.cos(angle) * out + vx * 0.25;
      this.velocities[j + 1] = SPRAY_UP * (0.35 + Math.random() * 0.65) * power;
      this.velocities[j + 2] = Math.sin(angle) * out + vz * 0.25;
      const life = DROP_LIFE * (0.65 + Math.random() * 0.45);
      this.life[i] = life;
      this.max[i] = life;
      this.floor[i] = y;
      this.colors[k] = DROP_R;
      this.colors[k + 1] = DROP_G;
      this.colors[k + 2] = DROP_B;
      this.colors[k + 3] = 0.9;
    }
    this.positionAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;

    // The foam rings: one at once round the cart's rim, and a second a
    // moment later, smaller and quicker, so the splash reads as a ripple
    // running out across the pond.
    for (let r = 0; r < this.rings.length; r++) {
      const ring = this.rings[r];
      ring.x = x;
      ring.y = y;
      ring.z = z;
      ring.age = -r * RING_DELAY;
      ring.life = RING_LIFE * (1 - r * 0.2);
      ring.from = RING_FROM * power * (1 - r * 0.25);
      ring.spread = RING_SPREAD * power * (1 - r * 0.25);
      ring.strength = power;
      ring.mesh.visible = false;
      ring.mat.opacity = 0;
    }
  }

  update(dt) {
    // The droplets: each is held back by the air, pulled down by its own
    // weight, and fades out over the last of its flight.
    const drag = Math.exp(-dt * DRAG);
    let moved = false;
    for (let i = 0; i < MAX_DROPS; i++) {
      if (this.life[i] <= 0) continue;
      moved = true;
      this.life[i] -= dt;
      const j = i * 3;
      const k = i * 4;
      if (this.life[i] <= 0) {
        this.positions[j + 1] = -999;
        this.colors[k + 3] = 0;
        continue;
      }
      this.velocities[j] *= drag;
      this.velocities[j + 1] -= GRAVITY * dt;
      this.velocities[j + 2] *= drag;
      this.positions[j] += this.velocities[j] * dt;
      this.positions[j + 1] += this.velocities[j + 1] * dt;
      this.positions[j + 2] += this.velocities[j + 2] * dt;
      // Back into the water it came from: a droplet that falls to the
      // pond's own line is gone with the splash rather than sinking.
      if (this.positions[j + 1] <= this.floor[i]) {
        this.life[i] = 0;
        this.positions[j + 1] = -999;
        this.colors[k + 3] = 0;
        continue;
      }
      const t = this.life[i] / this.max[i];
      this.colors[k + 3] = 0.9 * Math.min(1, t / 0.45);
    }
    if (moved) {
      this.positionAttr.needsUpdate = true;
      this.colorAttr.needsUpdate = true;
    }

    // The foam rings: each grows out across the pond's face and fades as
    // it goes, lying a hair over the water and its ripples.
    for (const ring of this.rings) {
      if (ring.life <= 0) continue;
      if (ring.age < 0) {
        ring.age += dt;
        continue;
      }
      ring.age += dt;
      const t = Math.min(1, ring.age / ring.life);
      ring.mesh.visible = true;
      ring.mesh.position.set(ring.x, ring.y + 0.06, ring.z);
      ring.mesh.scale.setScalar(ring.from + ring.spread * (1 - (1 - t) * (1 - t)));
      ring.mat.opacity = 0.75 * ring.strength * (1 - t) * (1 - t);
      if (t >= 1) {
        ring.life = 0;
        ring.mesh.visible = false;
        ring.mat.opacity = 0;
      }
    }
  }

  /// Every droplet and ring goes at once, so a restart throws its own
  /// splashes from nothing: the pond it is driven back into is dry of the
  /// last race's spray.
  reset() {
    this.life.fill(0);
    for (let i = 0; i < MAX_DROPS; i++) {
      this.positions[i * 3 + 1] = -999;
      this.colors[i * 4 + 3] = 0;
    }
    this.positionAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    for (const ring of this.rings) {
      ring.age = 0;
      ring.life = 0;
      ring.mesh.visible = false;
      ring.mat.opacity = 0;
    }
  }
}

/// A round droplet: a soft blob with a bright core, so a spray of them
/// reads as water thrown up rather than as sparks.
function dropTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.42, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(0.74, 'rgba(255,255,255,0.3)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

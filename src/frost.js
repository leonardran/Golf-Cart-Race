// The frost a Chill Cone leaves on the rival carts: each frozen rival is
// glazed in a block of pale ice with rime along its edges and frost crystals
// jutting off it, and steams as the frost wears off. Drawn only — what the
// frost does to the rival's driving is the race's own (see src/rivals.js).

import * as THREE from 'three';

export const FROST_TIME = 3; // s a Chill Cone leaves a rival crawling
export const FROST_CRAWL = 2.6; // m/s a frosted rival crawls at, a walking pace
export const FROST_PUSH = 0.35; // share of its throttle a frosted rival keeps
export const FROST_THAW = 0.9; // s the ice steams and fades away after

// The ice glaze: a block a little larger than the cart it wraps, standing on
// the ground, pale enough that the cart inside still reads through it.
const ICE_W = 1.66; // m across
const ICE_H = 2.46; // m tall
const ICE_L = 3.36; // m long
const ICE_FLOOR = 0.05; // m the glaze starts above the ground
const ICE_OPACITY = 0.3;
const RIM_OPACITY = 0.8;
const CRYSTAL_OPACITY = 0.85;

// The frost crystals on the glaze: where each sits and how it tilts, in the
// cart's own frame — across the top, down the sides and at the corners.
const CRYSTALS = [
  [0.42, 2.52, 0.72, 0.16, 0.34],
  [-0.4, 2.5, -0.42, -0.12, -0.28],
  [0.08, 2.48, -1.12, 0.18, 0.1],
  [0.8, 1.05, 0.62, 0.0, -0.95],
  [-0.8, 1.15, -0.5, 0.0, 0.95],
  [0.22, 0.62, 1.72, 0.9, 0.0]
];

/// The ice a frozen rival cart is glazed in: a group to add to the cart's
/// own, hidden until the frost grips it. `setGlow(1)` frosts the cart over
/// and `setGlow(0)` clears the glaze away, with everything between fading
/// with the glow.
export function createFrostShell() {
  const group = new THREE.Group();
  const iceGeometry = new THREE.BoxGeometry(ICE_W, ICE_H, ICE_L);
  const iceMat = new THREE.MeshBasicMaterial({
    color: '#bfe8ff',
    transparent: true,
    opacity: ICE_OPACITY,
    depthWrite: false
  });
  const ice = new THREE.Mesh(iceGeometry, iceMat);
  ice.position.y = ICE_FLOOR + ICE_H / 2;
  group.add(ice);

  // The rime along the glaze's edges: crisp white lines read the block of
  // ice from a distance, even in bright daylight.
  const rimMat = new THREE.LineBasicMaterial({
    color: '#f3fcff',
    transparent: true,
    opacity: RIM_OPACITY,
    depthWrite: false
  });
  const rim = new THREE.LineSegments(new THREE.EdgesGeometry(iceGeometry), rimMat);
  rim.position.copy(ice.position);
  group.add(rim);

  // Frost crystals jutting off the glaze.
  const crystalMat = new THREE.MeshBasicMaterial({
    color: '#e9f8ff',
    transparent: true,
    opacity: CRYSTAL_OPACITY,
    depthWrite: false
  });
  const crystalGeometry = new THREE.ConeGeometry(0.13, 0.46, 5);
  for (const [x, y, z, rx, rz] of CRYSTALS) {
    const shard = new THREE.Mesh(crystalGeometry, crystalMat);
    shard.position.set(x, y, z);
    shard.rotation.set(rx, 0, rz);
    group.add(shard);
  }

  group.visible = false;
  return {
    group,
    /// Sets how frosted the cart is, 1 while the ice holds and 0 once it has
    /// thawed: the glaze, its rime and the crystals fade with it.
    setGlow(glow) {
      const g = Math.max(0, Math.min(1, glow));
      group.visible = g > 0.02;
      iceMat.opacity = ICE_OPACITY * g;
      rimMat.opacity = RIM_OPACITY * g;
      crystalMat.opacity = CRYSTAL_OPACITY * g;
    }
  };
}

// The steam: a fixed pool of soft puffs that rise off a frosted rival and
// fade, recycled as they settle. One draw call, no per-puff sprites.
const STEAM_COUNT = 48;
const STEAM_LIFE = 0.9; // s a puff rises for
const STEAM_RISE = 1.5; // m/s it drifts up at
const STEAM_SIZE = 0.95; // m across a puff

/// A soft round puff, for a breath of steam: white in the middle and gone
/// at its rim.
function puffTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
  gradient.addColorStop(0.5, 'rgba(236,248,255,0.45)');
  gradient.addColorStop(1, 'rgba(236,248,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

/// The pool of steam puffs the frosted rivals breathe out: `spawn` puts one
/// in the air at (x, y, z), drifting with the cart's own (vx, vz), and
/// `update(dt)` carries the puffs up and fades them out.
export function createFrostSteam() {
  const positions = new Float32Array(STEAM_COUNT * 3);
  const velocities = new Float32Array(STEAM_COUNT * 3);
  const life = new Float32Array(STEAM_COUNT);
  for (let i = 0; i < STEAM_COUNT; i++) positions[i * 3 + 1] = -999;

  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(positions, 3);
  attribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', attribute);

  const material = new THREE.PointsMaterial({
    map: puffTexture(),
    color: '#f2fbff',
    size: STEAM_SIZE,
    transparent: true,
    opacity: 0.62,
    depthWrite: false
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  const group = new THREE.Group();
  group.add(points);
  let cursor = 0;

  return {
    group,

    spawn(x, y, z, vx, vz) {
      const i = cursor;
      cursor = (cursor + 1) % STEAM_COUNT;
      const j = i * 3;
      positions[j] = x + (Math.random() - 0.5) * 0.7;
      positions[j + 1] = y + Math.random() * 0.4;
      positions[j + 2] = z + (Math.random() - 0.5) * 0.9;
      velocities[j] = vx * 0.45 + (Math.random() - 0.5) * 0.8;
      velocities[j + 1] = STEAM_RISE + Math.random() * 0.8;
      velocities[j + 2] = vz * 0.45 + (Math.random() - 0.5) * 0.8;
      life[i] = STEAM_LIFE * (0.7 + Math.random() * 0.5);
    },

    update(dt) {
      const drag = Math.exp(-dt * 1.5);
      for (let i = 0; i < STEAM_COUNT; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        const j = i * 3;
        if (life[i] <= 0) {
          positions[j + 1] = -999;
          continue;
        }
        velocities[j] *= drag;
        velocities[j + 2] *= drag;
        positions[j] += velocities[j] * dt;
        positions[j + 1] += velocities[j + 1] * dt;
        positions[j + 2] += velocities[j + 2] * dt;
      }
      attribute.needsUpdate = true;
    },

    reset() {
      life.fill(0);
      for (let i = 0; i < STEAM_COUNT; i++) positions[i * 3 + 1] = -999;
      attribute.needsUpdate = true;
    }
  };
}

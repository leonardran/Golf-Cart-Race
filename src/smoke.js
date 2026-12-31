// The Smoke Puff: a thick cloud of white tyre smoke spilling from the back of
// the cart and rolling over the road behind it for a few seconds, thinning and
// fading on its own. Drawn only — what the cloud does to a rival that drives
// through it is the race's own (see src/rivals.js).

import * as THREE from 'three';

export const SMOKE_TIME = 0.6; // s the cart keeps spilling smoke from its tyres
export const SMOKE_LIFE = 3.6; // s a puff lies over the road before it has thinned away
export const SMOKE_REACH = 1.9; // m from a puff's middle that counts as inside the cloud
export const SMOKE_RATE = 40; // puffs a second the cart spills while the puff pours out
export const SMOKE_BURST = 14; // puffs of the thick first belch as the puff is spent

// The pool of puffs the smoke is drawn from. Each is a soft white point that
// rolls out slowly, eases up off the road and thins away over its own life —
// one draw call, no per-puff sprites.
const SMOKE_COUNT = 96;
const SMOKE_SIZE = 2.4; // m across a puff
const SMOKE_RISE = 0.55; // m/s a puff eases up off the road
const SMOKE_PEAK = 0.5; // how white a fresh puff is at its middle
const SMOKE_THICK = 0.75; // share of its life a puff still catches a cart
const SMOKE_DRAG = 1.2; // 1/s the smoke slows as it rolls out

/// A soft round puff of smoke: white at its middle and gone at its rim.
function puffTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
  gradient.addColorStop(0.45, 'rgba(248,250,252,0.6)');
  gradient.addColorStop(1, 'rgba(241,245,249,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/// The cloud of white tyre smoke a Smoke Puff spills from the back of the
/// cart: `puff` puts one in the air at (x, y, z) rolling off with (vx, vz),
/// `inside` answers whether a spot (x, z) lies in smoke still thick enough to
/// catch a cart driving through it, and `update(dt)` rolls and thins them.
export function createSmokeCloud() {
  const positions = new Float32Array(SMOKE_COUNT * 3);
  const colors = new Float32Array(SMOKE_COUNT * 4);
  const velocities = new Float32Array(SMOKE_COUNT * 3);
  const age = new Float32Array(SMOKE_COUNT);
  const life = new Float32Array(SMOKE_COUNT);
  for (let i = 0; i < SMOKE_COUNT; i++) positions[i * 3 + 1] = -999;

  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(positions, 3);
  positionAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttr);
  // Each puff carries its own alpha in the colour's fourth channel, so the
  // cloud thins away one puff at a time in the same draw call.
  const colorAttr = new THREE.BufferAttribute(colors, 4);
  colorAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('color', colorAttr);

  const material = new THREE.PointsMaterial({
    map: puffTexture(),
    size: SMOKE_SIZE,
    transparent: true,
    depthWrite: false,
    vertexColors: true
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  const group = new THREE.Group();
  group.add(points);
  let cursor = 0;

  return {
    group,
    points,
    positions,
    colors,
    age,
    life,
    count: SMOKE_COUNT,

    /// Spills one puff of white tyre smoke at (x, y, z), rolling off with
    /// (vx, vz): thick at once, easing up and out, and thinning over the
    /// seconds of its life until it is gone.
    puff(x, y, z, vx, vz) {
      const i = cursor;
      cursor = (cursor + 1) % SMOKE_COUNT;
      const j = i * 3;
      const k = i * 4;
      positions[j] = x;
      positions[j + 1] = y;
      positions[j + 2] = z;
      velocities[j] = vx;
      velocities[j + 1] = SMOKE_RISE + Math.random() * 0.35;
      velocities[j + 2] = vz;
      age[i] = 0;
      life[i] = SMOKE_LIFE * (0.8 + Math.random() * 0.4);
      colors[k] = 0.96;
      colors[k + 1] = 0.97;
      colors[k + 2] = 0.99;
      colors[k + 3] = SMOKE_PEAK;
    },

    /// Whether a spot (x, z) lies in smoke still thick enough to catch a
    /// cart driving through it.
    inside(x, z) {
      const reach2 = SMOKE_REACH * SMOKE_REACH;
      for (let i = 0; i < SMOKE_COUNT; i++) {
        if (life[i] <= 0 || age[i] > life[i] * SMOKE_THICK) continue;
        const j = i * 3;
        const dx = positions[j] - x;
        const dz = positions[j + 2] - z;
        if (dx * dx + dz * dz <= reach2) return true;
      }
      return false;
    },

    update(dt) {
      const drag = Math.exp(-dt * SMOKE_DRAG);
      for (let i = 0; i < SMOKE_COUNT; i++) {
        if (life[i] <= 0) continue;
        age[i] += dt;
        const j = i * 3;
        const k = i * 4;
        if (age[i] >= life[i]) {
          life[i] = 0;
          positions[j + 1] = -999;
          colors[k + 3] = 0;
          continue;
        }
        velocities[j] *= drag;
        velocities[j + 1] *= drag;
        velocities[j + 2] *= drag;
        positions[j] += velocities[j] * dt;
        positions[j + 1] += velocities[j + 1] * dt;
        positions[j + 2] += velocities[j + 2] * dt;
        // Thick as it spills out, then thinning away on its own.
        const t = age[i] / life[i];
        colors[k + 3] = SMOKE_PEAK * Math.pow(1 - t, 1.6);
      }
      positionAttr.needsUpdate = true;
      colorAttr.needsUpdate = true;
    },

    reset() {
      life.fill(0);
      age.fill(0);
      colors.fill(0);
      for (let i = 0; i < SMOKE_COUNT; i++) positions[i * 3 + 1] = -999;
      positionAttr.needsUpdate = true;
      colorAttr.needsUpdate = true;
    }
  };
}

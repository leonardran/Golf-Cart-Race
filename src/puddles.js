// The puddles rain leaves in the low spots of the cart path: shallow pools
// that gather wherever the path dips. A cart driven into one throws up a
// splash of spray, is dragged a little to one side for a breath, and its
// tyres hiss as they come out of it. The puddles drain away as soon as the
// rain stops or another weather is picked, a restart leaves them freshly
// pooled, and a time attack or free drive sees them on the course like any
// other race.
//
// The pools are only ever seen: nothing in the race's physics moves them,
// and what a puddle does to the cart is the race's own (see
// src/scenes/PlayScene.js). Their faces take the colour of the sky they
// mirror, as the ponds do.

import * as THREE from 'three';

const MAX_PUDDLES = 8; // pools a course holds at the most
const LOW_WINDOW = 14; // samples either side a low spot is searched in
const LOW_DEPTH = 0.04; // metres the path must drop below the ground either side
const SPACING = 34; // samples kept clear between one puddle and the next
const START_CLEAR = 16; // samples kept clear of the start line and the grid
const RAMP_CLEAR = 2.2; // metres kept clear of a ramp's boards
const PAD_CLEAR = 7; // samples kept clear of a boost pad
const LUCK_CLEAR = 7; // samples kept clear of a luck block
const ALONG_MIN = 2.2; // metres a puddle reaches up the path at the least
const ALONG_MAX = 3.2; // and at the most
const ACROSS_MIN = 1.25; // metres it reaches across the path at the least
const ACROSS_MAX = 1.8; // and at the most
const POINTS = 14; // points round a puddle's shore
const SHORE_MIN = 0.86; // the shore's own reach at the narrowest
const SHORE_MAX = 0.98; // and at the widest
const LIFT = 0.065; // metres the face lies over the path under it
const OPACITY = 0.68; // the pool's own face, full and pooled
const RISE = 0.5; // seconds a puddle takes to pool full again
const DRAIN = 0.7; // seconds it takes to drain away
const REACH = 0.72; // the share of a puddle's reach a cart is in at (0.85 × 0.85)
const DEEP = '#3b4a52'; // the dark of the water under any sky it mirrors

/// Builds the puddles into `root` for a race rolled under `weather`, kept
/// clear of the `ramps`' boards, the `pads` and the `luck` blocks on the
/// path. Returns the group with the pools, and what the race reads:
/// `contains(x, z)` is the puddle (x, z) lies in, or null, `update(dt, env)`
/// pools or drains them with the weather and tints them with the sky, and
/// `reset(raining)` leaves them freshly pooled for a restart.
export function createPuddles(layout, { weather = 'clear', ramps = [], pads = [], luck = [] } = {}) {
  const group = new THREE.Group();
  const puddles = [];
  const count = layout.count;
  const heights = layout.sampleHeights;
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#7f97a2',
    roughness: 0.06,
    metalness: 0.25,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  waterMat.color.copy(DEEP);
  let wet = weather === 'rain' ? 1 : 0;
  group.visible = weather === 'rain';
  waterMat.opacity = OPACITY * wet;

  // The samples no puddle may lie on: the start line with the grid behind
  // it, the pads and the luck blocks, and the boards of the ramps.
  const blocked = new Array(count).fill(false);
  const block = (index, reach) => {
    for (let k = -reach; k <= reach; k++) {
      blocked[((index + k) % count + count) % count] = true;
    }
  };
  block(0, START_CLEAR);
  for (const pad of pads) block(layout.nearest(pad.x, pad.z).index, PAD_CLEAR);
  for (const item of luck) block(layout.nearest(item.x, item.z).index, LUCK_CLEAR);
  for (const ramp of ramps) {
    for (let i = 0; i < count; i++) {
      if (blocked[i]) continue;
      const p = layout.points[i];
      const along = ramp.along(p.x, p.z);
      if (along < -RAMP_CLEAR || along > ramp.length + RAMP_CLEAR) continue;
      if (Math.abs(ramp.across(p.x, p.z)) < ramp.halfWidth + RAMP_CLEAR) blocked[i] = true;
    }
  }

  // The low spots: a sample below every other one within the window round
  // it, and a clear dip below the ground either side of it.
  const spots = [];
  for (let i = 0; i < count; i++) {
    if (blocked[i]) continue;
    let low = true;
    let high = heights[i];
    for (let k = -LOW_WINDOW; k <= LOW_WINDOW; k++) {
      const j = ((i + k) % count + count) % count;
      if (heights[j] < heights[i]) {
        low = false;
        break;
      }
      if (Math.abs(k) > 2 && heights[j] > high) high = heights[j];
    }
    if (!low || high - heights[i] < LOW_DEPTH) continue;
    spots.push({ index: i, depth: high - heights[i] });
  }
  spots.sort((a, b) => b.depth - a.depth);

  // The deepest low spots take the pools, kept a stretch apart so one long
  // dip holds several pools rather than a string of them nose to tail.
  for (const spot of spots) {
    if (puddles.length >= MAX_PUDDLES) break;
    let clear = true;
    for (const other of puddles) {
      const gap = Math.abs(spot.index - other.index);
      if (Math.min(gap, count - gap) < SPACING) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;

    const p = layout.points[spot.index];
    const t = layout.tangents[spot.index];
    const n = layout.normals[spot.index];
    // A pool of a shape of its own, seeded by the spot it lies in, so the
    // same low spot pools the same puddle every race.
    let seed = (spot.index * 9301 + 49297) % 233280;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const along = ALONG_MIN + rand() * (ALONG_MAX - ALONG_MIN);
    const across = ACROSS_MIN + rand() * (ACROSS_MAX - ACROSS_MIN);
    const phase = rand() * Math.PI * 2;
    const shape = new THREE.Shape();
    for (let k = 0; k < POINTS; k++) {
      const a = phase + (k / POINTS) * Math.PI * 2;
      const reach = SHORE_MIN + rand() * (SHORE_MAX - SHORE_MIN);
      const lx = Math.cos(a) * along * reach;
      const ly = -Math.sin(a) * across * reach;
      // The path's own frame, laid in the shape's flat plane: the seed
      // turns the pool to the way the path runs there. The shore runs
      // counterclockwise in the shape's plane, so its face looks up.
      const x = t.x * lx + n.x * ly;
      const y = -(t.z * lx + n.z * ly);
      if (k === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), waterMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(p.x, layout.heightAt(p.x, p.z) + LIFT, p.z);
    group.add(mesh);
    puddles.push({
      x: p.x,
      z: p.z,
      y: mesh.position.y,
      fx: t.x,
      fz: t.z,
      nx: n.x,
      nz: n.z,
      along,
      across,
      index: spot.index,
      // The side the pool drags a cart to: one pool pulls left, the next
      // right, so the puddles on a course do not all shove the same way.
      dragSide: puddles.length % 2 === 0 ? 1 : -1
    });
  }

  const tmpTop = new THREE.Color();
  const tmpHorizon = new THREE.Color();
  const deep = new THREE.Color(DEEP);

  /// The puddle (x, z) lies in, or null: the pool's own reach, kept off the
  /// tyres until the cart is well into the water.
  function contains(x, z) {
    if (wet <= 0) return null;
    for (const puddle of puddles) {
      const dx = x - puddle.x;
      const dz = z - puddle.z;
      const along = (dx * puddle.fx + dz * puddle.fz) / puddle.along;
      const across = (dx * puddle.nx + dz * puddle.nz) / puddle.across;
      if (along * along + across * across < REACH) return puddle;
    }
    return null;
  }

  /// Pools or drains the puddles with the weather the race runs under, a
  /// restart having left them pooled, and tints the water with the sky it
  /// mirrors — a grey sky leaves the pools grey with it.
  function update(dt, env) {
    if (env) {
      env.skyInto(tmpTop, tmpHorizon);
      waterMat.color.copy(tmpHorizon).lerp(tmpTop, 0.3).lerp(deep, 0.45);
    }
    const target = env && env.weatherName === 'rain' ? 1 : 0;
    if (wet < target) wet = Math.min(target, wet + dt / RISE);
    else if (wet > target) wet = Math.max(target, wet - dt / DRAIN);
    const show = wet > 0.01;
    if (group.visible !== show) group.visible = show;
    waterMat.opacity = OPACITY * wet;
  }

  /// A restart leaves the puddles freshly pooled in the rain, full to their
  /// shores again, or drained away on any other weather.
  function reset(raining = weather === 'rain') {
    wet = raining ? 1 : 0;
    group.visible = raining;
    waterMat.opacity = OPACITY * wet;
  }

  return { group, puddles, contains, update, reset };
}

// The slalom: two lines of traffic cones either side of a narrow run of
// the cart path between two neighbouring checkpoints. Threading the run —
// driving between the lines from one checkpoint to the next without
// touching a cone — banks a style bonus into the score and lights the
// whole line up for a moment; clipping one knocks it tumbling across the
// ground and empties the style meter as any hit does. The cones stand
// again at a restart, and the run is there in a race, a time attack and a
// free drive alike.
//
// The run takes the straightest stretch of the path between two gates
// that keeps clear of the hazards, the luck blocks and the kicker ramps,
// so its lines lie along the path's own width rather than across a
// corner or over another feature of the course. The cones of a line
// stand closer together than twice the reach a cart clips one at, so no
// cart can slip out between two cones without touching the line.

import * as THREE from 'three';
import { CART_RADIUS } from './collision.js';

// Where the lines stand: either side of the path's centre line, just off
// the kerb of the paved cart path (its road runs 2.7 m either side of
// the centre line, in src/course/course.js), so the run is the road
// itself, narrowed by the cones. A cone is the reach its base makes, and
// the cart touches one within that reach plus its own radius.
const RUN_HALF = 2.9; // metres either side of the path's centre line
const CONE_RADIUS = 0.2; // metres the cone's base reaches
const CONE_HEIGHT = 0.72; // metres the cone stands
const CONE_SPACING = 2.5; // metres between the cones along a line
const HIT_REACH = CART_RADIUS + CONE_RADIUS; // how close the cart touches a cone

// Where the run goes between two gates: clear of the checkpoints at both
// ends, of the ponds, bunkers and greens, and of the kicker ramps and
// the ground they throw the cart over. A stretch too short for a slalom
// holds no cones at all. The luck blocks hover in the path itself, so
// the lines break around the block rather than standing through it.
const END_CLEAR = 6.5; // metres kept clear of the checkpoint at either end
const MIN_LENGTH = 14; // metres the stretch between the gates must run
const HAZARD_CLEAR = 2; // metres the lines keep clear of a hazard's own edge
const LUCK_CLEAR = 1.9; // metres a cone keeps clear of a luck block's own middle
const RAMP_RUN_UP = 5; // metres kept clear before a kicker ramp's foot
const RAMP_LANDING = 16; // metres kept clear past its lip, where the cart lands

// Knocking a cone: the cart shoves it away from itself, tipping it over
// the way it goes and sliding it across the ground until it lies still
// on its side. The harder the cart is going, the further and faster the
// cone tumbles. The cone turns about the middle of its base, so the
// ground lifts it by however far its base's rim or its tip hangs below
// that middle as it tips.
const KNOCK_SPIN = 6.5; // rad/s the cone tips over at from a standing cart
const KNOCK_SPIN_GAIN = 0.4; // rad/s more for every m/s the cart is going
const KNOCK_SPIN_MAX = 12; // rad/s
const KNOCK_SLIDE = 1.1; // m/s the cone is shoved across the ground at
const KNOCK_SLIDE_GAIN = 0.28; // m/s more for every m/s the cart is going
const KNOCK_SLIDE_MAX = 5.5; // m/s
const KNOCK_FRICTION = 4.5; // 1/s the sliding cone is slowed on the ground
const KNOCK_SPRING = 50; // the spring that brings the tipping cone to its side
const KNOCK_DAMP = 7; // how quickly the rocking cone settles
const KNOCK_TILT = 0.04; // rad the cone is still within as it settles
const KNOCK_STOP = 0.06; // m/s under which the sliding cone has stopped
const HALF_PI = Math.PI / 2;

// The line lighting up when the run is threaded: the cones jump to a
// bright glow for a moment and sink back to the low glow they hold.
const FLASH_TIME = 1.2; // s the line stays lit
const CONE_GLOW = 0.06; // emissive the cones hold at any time
const FLASH_GLOW = 1.9; // emissive the line jumps to as it lights up

/// Builds the slalom into the course and returns it: `group` is what is
/// added to the scene; `update(dt, s)` moves the knocked cones, flashes
/// the line and reads the cart against the run, returning { hit, threaded }
/// on the frame either happens (null otherwise); `reset()` stands every
/// cone back up and puts the run back to the start for a fresh race.
export function createSlalom(layout, gates, { luck = [], ramps = [] } = {}) {
  const run = pickRun(layout, gates, ramps);
  const cones = run ? layCones(layout, run, luck) : [];

  const group = new THREE.Group();
  const geometry = new THREE.ConeGeometry(CONE_RADIUS, CONE_HEIGHT, 12);
  // The cone is built with its base at its own middle: moved up by half
  // its height, it stands on the ground it is set down on.
  geometry.translate(0, CONE_HEIGHT / 2, 0);
  const mat = new THREE.MeshStandardMaterial({
    map: coneTexture(),
    roughness: 0.62,
    metalness: 0,
    emissive: '#ffd166',
    emissiveIntensity: CONE_GLOW
  });
  const mesh = new THREE.InstancedMesh(geometry, mat, cones.length);
  const dummy = new THREE.Object3D();
  if (cones.length > 0) group.add(mesh);

  // Each cone's matrix: standing upright on its ground, or tumbling away
  // on its side where the cart knocked it.
  const writeCone = (cone) => {
    if (cone.standing) {
      dummy.position.set(cone.x, cone.y, cone.z);
      dummy.quaternion.identity();
    } else {
      const x = cone.x + cone.dirX * cone.slide;
      const z = cone.z + cone.dirZ * cone.slide;
      const lift = Math.max(
        CONE_RADIUS * Math.abs(Math.sin(cone.tilt)),
        CONE_HEIGHT * Math.max(0, -Math.cos(cone.tilt))
      );
      dummy.position.set(x, cone.y + lift, z);
      dummy.quaternion.setFromAxisAngle(cone.axis, cone.tilt);
    }
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    mesh.setMatrixAt(cone.index, dummy.matrix);
  };

  // Knocks a cone the cart has reached: it is shoved away from the cart,
  // away from its own middle, and tumbles across the ground.
  const knock = (cone, s) => {
    let dx = cone.x - s.x;
    let dz = cone.z - s.z;
    let dist = Math.hypot(dx, dz);
    if (dist < 0.001) {
      // Dead centre: shoved the way the cart's nose is pointing.
      dx = Math.sin(s.heading ?? 0);
      dz = Math.cos(s.heading ?? 0);
      dist = 1;
    }
    cone.dirX = dx / dist;
    cone.dirZ = dz / dist;
    cone.axis.set(cone.dirZ, 0, -cone.dirX);
    const speed = Math.abs(s.speed);
    cone.standing = false;
    cone.settled = false;
    cone.tilt = 0;
    cone.slide = 0;
    cone.tiltVel = Math.min(KNOCK_SPIN_MAX, KNOCK_SPIN + speed * KNOCK_SPIN_GAIN);
    cone.slideVel = Math.min(KNOCK_SLIDE_MAX, KNOCK_SLIDE + speed * KNOCK_SLIDE_GAIN);
    writeCone(cone);
  };

  for (const cone of cones) writeCone(cone);
  if (cones.length > 0) mesh.instanceMatrix.needsUpdate = true;

  // Where the cart is on the run: 'out' of it, 'in' it threading between
  // the lines, or 'spoiled' — a cone clipped or a line crossed on the way
  // out — so this pass banks nothing. The flash is what is left of the
  // line's lighting after a run threaded cleanly.
  let state = 'out';
  let flash = 0;

  const update = (dt, s) => {
    // The line's glow runs down by itself after the run is threaded,
    // pulsing as it fades before the cones sink back to their own glow.
    if (flash > 0 || mat.emissiveIntensity !== CONE_GLOW) {
      flash = Math.max(0, flash - dt);
      if (flash > 0) {
        const left = flash / FLASH_TIME;
        const pulse = 0.78 + 0.22 * Math.sin(flash * 24);
        mat.emissiveIntensity = CONE_GLOW + (FLASH_GLOW - CONE_GLOW) * left * pulse;
      } else {
        mat.emissiveIntensity = CONE_GLOW;
      }
    }

    // The knocked cones tip onto their sides and slide to a stop on their
    // own: the shove drags across the ground and the spring rocks the
    // cone down until it lies still.
    let moved = false;
    for (const cone of cones) {
      if (cone.standing || cone.settled) continue;
      if (cone.slideVel > KNOCK_STOP) {
        cone.slideVel *= Math.exp(-KNOCK_FRICTION * dt);
        cone.slide += cone.slideVel * dt;
      } else {
        cone.slideVel = 0;
      }
      cone.tiltVel += ((HALF_PI - cone.tilt) * KNOCK_SPRING - cone.tiltVel * KNOCK_DAMP) * dt;
      cone.tilt += cone.tiltVel * dt;
      if (cone.tilt < 0) {
        cone.tilt = 0;
        cone.tiltVel = 0;
      }
      if (Math.abs(HALF_PI - cone.tilt) < KNOCK_TILT
        && Math.abs(cone.tiltVel) < KNOCK_TILT && cone.slideVel === 0) {
        cone.tilt = HALF_PI;
        cone.tiltVel = 0;
        cone.settled = true;
      }
      writeCone(cone);
      moved = true;
    }
    if (moved) mesh.instanceMatrix.needsUpdate = true;

    if (!run || !s) return null;

    const near = layout.nearest(s.x, s.z);

    // A standing cone the cart reaches is knocked tumbling away from it,
    // and a run the cart was threading is spoiled by the touch.
    let hit = false;
    for (const cone of cones) {
      if (!cone.standing) continue;
      const dx = s.x - cone.x;
      const dz = s.z - cone.z;
      if (dx * dx + dz * dz > HIT_REACH * HIT_REACH) continue;
      knock(cone, s);
      hit = true;
      if (state === 'in') state = 'spoiled';
    }
    if (hit) mesh.instanceMatrix.needsUpdate = true;

    // The cart is between the lines of the run while it is on the run's
    // own stretch of the path and no further from the centre line than
    // the lines stand.
    const onStretch = near.index >= run.from && near.index <= run.to;
    const inside = onStretch && near.dist <= RUN_HALF + 0.05;
    let threaded = false;
    if (inside) {
      // In between the lines: the pass starts threading the run.
      if (state === 'out') state = 'in';
    } else if (state !== 'out') {
      if (near.index > run.to) {
        // Out the far end of the run: a pass that clipped no cone and
        // stayed between the lines all the way banks its bonus.
        if (state === 'in' && near.dist <= RUN_HALF + 0.05) threaded = true;
        state = 'out';
      } else if (near.index < run.from) {
        // Back out of the near end: this pass banks nothing, and the run
        // waits for the cart to come into it again.
        state = 'out';
      } else {
        // Still along the stretch but off past a line of cones: the pass
        // is spoiled even though no cone was clipped on the way out.
        state = 'spoiled';
      }
    }

    if (threaded) flash = FLASH_TIME;
    if (!hit && !threaded) return null;
    return { hit, threaded };
  };

  const reset = () => {
    for (const cone of cones) {
      cone.standing = true;
      cone.settled = false;
      cone.tilt = 0;
      cone.tiltVel = 0;
      cone.slide = 0;
      cone.slideVel = 0;
      writeCone(cone);
    }
    if (cones.length > 0) mesh.instanceMatrix.needsUpdate = true;
    state = 'out';
    flash = 0;
    mat.emissiveIntensity = CONE_GLOW;
  };

  return {
    group,
    cones,
    run,
    /// Whether the cart is threading the run between the lines right now,
    /// with no cone clipped and no line crossed on the way.
    get threading() { return state === 'in'; },
    update,
    reset
  };
}

/// The stretch of the path the run takes: between two neighbouring
/// gates, with room for the lines between the ends and their clearance,
/// clear of the hazards and the kicker ramps, and the straightest of the
/// stretches that are left. Null when no stretch holds a slalom.
function pickRun(layout, gates, ramps) {
  const count = layout.count;
  const points = layout.points;
  const gateIndices = (gates ?? [])
    .map((gate) => layout.nearest(gate.x, gate.z).index)
    .sort((a, b) => a - b);
  if (gateIndices.length < 2) return null;

  // The path's own sample: the metres between two samples on average
  // round the loop, which is what the clearances are counted in.
  let loop = 0;
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 1) % count];
    loop += Math.hypot(b.x - a.x, b.z - a.z);
  }
  const sample = loop / count;

  // The samples kept clear of something: a kicker ramp's boards, its
  // run-up and the ground past its lip where the cart comes down. The
  // shortcut's own ramp is on the dirt, not on the cart path.
  const blocked = new Array(count).fill(false);
  const block = (index, metres) => {
    const reach = Math.ceil(metres / sample);
    for (let k = -reach; k <= reach; k++) {
      blocked[((index + k) % count + count) % count] = true;
    }
  };
  for (const ramp of ramps) {
    const foot = layout.nearest(ramp.x, ramp.z);
    if (foot.dist > ramp.halfWidth + 0.5) continue;
    const lip = layout.nearest(
      ramp.x + ramp.fx * ramp.length,
      ramp.z + ramp.fz * ramp.length
    ).index;
    const low = Math.min(foot.index, lip);
    const high = Math.max(foot.index, lip);
    for (let i = low; i <= high; i++) blocked[i % count] = true;
    block(low, RAMP_RUN_UP);
    block(high, RAMP_LANDING);
  }

  const endKeep = Math.ceil(END_CLEAR / sample);
  const minSpan = Math.ceil(MIN_LENGTH / sample);

  let best = null;
  for (let k = 0; k < gateIndices.length - 1; k++) {
    const from = gateIndices[k] + endKeep;
    const to = gateIndices[k + 1] - endKeep;
    if (to - from + 1 < minSpan) continue;
    let clear = true;
    for (let i = from; i <= to && clear; i++) {
      if (blocked[i]) clear = false;
      else if (!clearOfHazards(layout, points[i], layout.normals[i])) clear = false;
    }
    if (!clear) continue;
    // The straightest stretch takes the run: the path wanders least off
    // the straight line through the first of its samples.
    const off = pathWander(points, layout.tangents, from, to - from, count);
    if (!best || off < best.off) best = { from, to, off };
  }
  if (!best) return null;
  return { from: best.from, to: best.to };
}

/// The cones of the run: a pair either side of the path at every step
/// of CONE_SPACING metres along the stretch, from its first sample to
/// its last, leaving out any pair a luck block hovers through. Each
/// cone carries the ground it stands on.
function layCones(layout, run, luck) {
  const cones = [];
  let along = 0;
  let next = 0;
  for (let i = run.from; i <= run.to; i++) {
    if (i > run.from) {
      const a = layout.points[i - 1];
      const b = layout.points[i];
      along += Math.hypot(b.x - a.x, b.z - a.z);
    }
    if (along + 0.001 < next) continue;
    next = along + CONE_SPACING;
    const p = layout.points[i];
    const n = layout.normals[i];
    const pair = [];
    for (const side of [-1, 1]) {
      const x = p.x + n.x * side * RUN_HALF;
      const z = p.z + n.z * side * RUN_HALF;
      if (luck.some((item) => Math.hypot(x - item.x, z - item.z) < LUCK_CLEAR)) {
        pair.length = 0;
        break;
      }
      pair.push({ x, z });
    }
    for (const { x, z } of pair) {
      cones.push({
        index: cones.length,
        x,
        z,
        y: layout.heightAt(x, z),
        standing: true,
        settled: false,
        tilt: 0,
        tiltVel: 0,
        slide: 0,
        slideVel: 0,
        dirX: 1,
        dirZ: 0,
        axis: new THREE.Vector3(1, 0, 0)
      });
    }
  }
  return cones;
}

/// Whether the two cone lines at a sample of the path stand clear of
/// every hazard: a pond, a bunker or a green, with a little of its own
/// ground kept between it and the cones.
function clearOfHazards(layout, p, n) {
  for (const side of [-1, 1]) {
    const x = p.x + n.x * side * RUN_HALF;
    const z = p.z + n.z * side * RUN_HALF;
    for (const hazard of layout.hazards) {
      if (Math.hypot(x - hazard.x, z - hazard.z) < hazard.r + HAZARD_CLEAR) return false;
    }
  }
  return true;
}

/// How far the line through `points` wanders off the straight line at its
/// sample `index`: the most it strays to either side over `span` samples.
function pathWander(points, tangents, index, span, count) {
  const p = points[index];
  const t = tangents[index];
  let worst = 0;
  for (let k = 1; k <= span; k++) {
    const q = points[(index + k) % count];
    const across = Math.abs((q.x - p.x) * t.z - (q.z - p.z) * t.x);
    if (across > worst) worst = across;
  }
  return worst;
}

/// A traffic cone's paint: safety orange with white reflective bands
/// round it, and its foot in its own shade where it meets the ground.
function coneTexture() {
  const width = 64;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f26a1b';
  ctx.fillRect(0, 0, width, height);

  // The bands: two white stripes round the cone with a strip of orange
  // between them, so a line of them reads as cones from afar.
  ctx.fillStyle = '#f7f4ea';
  ctx.fillRect(0, Math.round(height * 0.3), width, Math.round(height * 0.17));
  ctx.fillRect(0, Math.round(height * 0.54), width, Math.round(height * 0.1));

  // The foot in its own shade, so the cone stands in the grass rather
  // than floating over it.
  const shade = ctx.createLinearGradient(0, height * 0.78, 0, height);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(60,20,0,0.38)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, height * 0.78, width, height * 0.22);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

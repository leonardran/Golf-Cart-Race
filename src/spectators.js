// The club members who turn out to watch: small groups stand beside the
// gates, by the greens and along the finish straight, waving pennants and
// cheering as the cart goes by. They turn to follow the cart as it comes
// near, jump as it passes and hop back out of the way of one sliding at
// them. On the pitch a few stand round the touchlines, watching the ball and
// cheering a goal in.
//
// It is all dressing: every spectator stands on the ground the course gives
// them, is hard to nothing, and nothing in the race or the match reads them.
// One InstancedMesh per outfit draws the body and one the waving arm and its
// pennant, so a whole touchline of them costs a handful of draw calls.

import * as THREE from 'three';
import { mergeGeometry } from './models/parts.js';
import { TRACK_HALF_WIDTH } from './course/layout.js';
import { CHECKPOINT_COUNT, GATE_HALF_WIDTH } from './course/checkpoints.js';

const PI2 = Math.PI * 2;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const ease = (k) => k * k * (3 - 2 * k);
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// How the crowd behaves: a cart within FOLLOW_RADIUS turns them to watch it,
// up to CHEER_RADIUS they cheer harder the closer it gets, and one rolling
// past within PASS_RADIUS sets them hopping. A cart sliding at them faster
// than DODGE_SPEED, close and on a line to hit them, makes them hop back out
// of its way; once it is quiet again they walk back to their spot.
const FOLLOW_RADIUS = 34; // m a cart is followed from
const CHEER_RADIUS = 17; // m a cart has to be within to be cheered
const PASS_RADIUS = 6.5; // m a passing cart sets them jumping
const PASS_SPEED = 1.6; // m/s: a cart rolling by slower than this is no pass
const HOP_SPEED = 3.4; // m/s off the grass on a cheer hop
const HOP_GRAVITY = 15; // m/s²
const HOP_COOLDOWN = 0.8; // s between hops
const DODGE_SPEED = 2.4; // m/s: a cart sliding at them faster than this spooks them
const DODGE_RADIUS = 6.0; // m
const DODGE_LOOK = 1.4; // s ahead on the cart's course they must be in its way
const DODGE_SIDE = 2.0; // m either side of its course counts as in its way
const DODGE_CLEAR = 2.2; // m they hop back out of its way
const DODGE_TIME = 0.3; // s the hop back takes
const RETURN_SPEED = 1.4; // m/s they walk back to their spot
const TURN_RATE = 6; // 1/s they turn towards what they watch

// Waving: a slow wave while nothing much is happening, and the fast, wide
// wave of a cheer. The arm and its pennant swing between the two.
const WAVE_IDLE_AMP = 0.15;
const WAVE_CHEER_AMP = 0.5;
const WAVE_IDLE_RATE = 2.2;
const WAVE_CHEER_RATE = 9.5;

// Where the waving arm joins the body of every spectator, and the bones the
// person is built on (metres from the feet, matching the golfers).
const SHOULDER = [0.235, 1.43, 0];
const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);

// The club members' own colours, six of them so no group reads as one person
// stood twice: shirt, trousers (or shorts, with bare legs), hair and cap,
// skin, and the colour of the pennant in their hand.
const OUTFITS = [
  { shirt: '#f4f1e6', pants: '#3b4a6b', hair: '#2b1d12', cap: '#c9302c', skin: '#e8b48c', flag: '#f2b21c' },
  { shirt: '#2f9e8f', pants: '#e5e7eb', shorts: true, hair: '#5a3a22', cap: '#ffffff', ponytail: true, skin: '#e8b48c', flag: '#d64541' },
  { shirt: '#f5c542', pants: '#2b2f3a', hair: '#1f1a14', cap: '#2d6cdf', skin: '#a56c46', flag: '#fbf4dd' },
  { shirt: '#d94b4b', pants: '#d8c9a6', hair: '#7a5a3a', skin: '#e8b48c', flag: '#f5c542' },
  { shirt: '#6fb3e0', pants: '#2b2f3a', hair: '#3d2b1f', cap: '#2a9d8f', bucket: true, skin: '#c98a62', flag: '#ff9bb0' },
  { shirt: '#9c6ade', pants: '#f5f5f0', shorts: true, hair: '#e6c15a', cap: '#f97316', ponytail: true, skin: '#c98a62', flag: '#3aa6a0' }
];

// The paint every spectator is drawn in: the colours are in the vertices of
// the merged geometry, so one material and one draw call dress the whole
// crowd (see mergeGeometry in src/models/parts.js).
let crowdPaint = null;
function paint() {
  if (!crowdPaint) {
    crowdPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  }
  return crowdPaint;
}

/// A set of primitives gathered into one vertex-coloured buffer. Each helper
/// adds one piece in the person's own metres, and merge() bakes them into a
/// single geometry and frees the primitives it was built from.
function pieceSet() {
  const pieces = [];
  const built = [];

  const set = {
    ball(radius, color, position, scale = [1, 1, 1], sides = 10) {
      const geometry = new THREE.SphereGeometry(radius, sides, Math.max(6, Math.round(sides * 0.75)));
      built.push(geometry);
      pieces.push({ geometry, position, scale, color });
    },
    dome(radius, color, position) {
      const geometry = new THREE.SphereGeometry(radius, 12, 6, 0, PI2, 0, Math.PI * 0.46);
      built.push(geometry);
      pieces.push({ geometry, position, color });
    },
    box(w, h, d, color, position, rotation) {
      const geometry = new THREE.BoxGeometry(w, h, d);
      built.push(geometry);
      pieces.push({ geometry, position, rotation, color });
    },
    cyl(top, bottom, height, color, position, scale = [1, 1, 1], sides = 10) {
      const geometry = new THREE.CylinderGeometry(top, bottom, height, sides);
      built.push(geometry);
      pieces.push({ geometry, position, scale, color });
    },
    stick(from, to, radius, color, sides = 8) {
      const a = new THREE.Vector3(...from);
      const b = new THREE.Vector3(...to);
      const dir = new THREE.Vector3().subVectors(b, a);
      const length = dir.length();
      const geometry = new THREE.CylinderGeometry(radius, radius, length, sides);
      built.push(geometry);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const quat = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
      pieces.push({ geometry, matrix: new THREE.Matrix4().compose(mid, quat, ONE), color });
    },
    pennant(color, position) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(0.4, 0.1);
      shape.lineTo(0, 0.22);
      shape.closePath();
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
      geometry.translate(0, 0, -0.01);
      built.push(geometry);
      pieces.push({ geometry, position, rotation: [0, 0.35, 0], color });
    },
    merge() {
      const geometry = mergeGeometry(pieces, { vertexColors: true });
      for (const part of built) part.dispose();
      return geometry;
    }
  };
  return set;
}

/// One outfit's geometry: the whole person as one buffer, and the waving arm
/// with its pennant held high as a second, built about the shoulder so it
/// can swing.
function buildVariant(outfit) {
  const shirt = new THREE.Color(outfit.shirt);
  const pants = new THREE.Color(outfit.pants);
  const skin = new THREE.Color(outfit.skin);
  const hair = new THREE.Color(outfit.hair);
  const cap = new THREE.Color(outfit.cap ?? outfit.hair);
  const shoe = new THREE.Color('#f3f1ea');
  const dark = new THREE.Color('#20222a');
  const pole = new THREE.Color('#efe7d2');
  const flag = new THREE.Color(outfit.flag);

  const body = pieceSet();
  // Shoes and legs: trousers down to the heels, or bare calves under shorts.
  for (const side of [-1, 1]) {
    body.box(0.15, 0.09, 0.25, shoe, [0.105 * side, 0.045, 0.055]);
    if (outfit.shorts) {
      body.stick([0.105 * side, 0.87, 0], [0.105 * side, 0.5, 0], 0.08, pants);
      body.stick([0.105 * side, 0.5, 0], [0.105 * side, 0.1, 0], 0.06, skin);
    } else {
      body.stick([0.105 * side, 0.87, 0], [0.105 * side, 0.1, 0], 0.078, pants);
    }
  }
  // Hips, torso, shoulders and neck.
  body.ball(0.165, pants, [0, 0.94, 0], [1, 0.66, 0.86]);
  body.cyl(0.185, 0.152, 0.47, shirt, [0, 1.2, 0], [1, 1, 0.82], 12);
  body.ball(0.19, shirt, [0, 1.42, 0], [1.12, 0.56, 0.86]);
  body.cyl(0.052, 0.06, 0.12, skin, [0, 1.55, 0], [1, 1, 1], 8);
  // The arm hanging at their side, and the hand it ends in: the other is the
  // one holding the pennant.
  body.stick([-0.205, 1.41, 0], [-0.245, 1.12, 0.01], 0.055, shirt);
  body.stick([-0.245, 1.12, 0.01], [-0.265, 0.87, 0.03], 0.042, skin);
  body.ball(0.05, skin, [-0.265, 0.84, 0.035], [1, 1, 1], 8);
  // Head and face.
  body.ball(0.13, skin, [0, 1.69, 0], [0.94, 1.04, 0.98], 12);
  body.ball(0.026, skin, [0, 1.688, 0.122], [0.9, 1, 1.15], 6);
  for (const side of [-1, 1]) {
    body.ball(0.017, dark, [0.047 * side, 1.715, 0.106], [1, 1, 1], 6);
  }
  // Hair, or a cap with its brim — a bucket hat among them — and the ponytail
  // some of them tie back.
  if (outfit.cap) {
    body.dome(0.14, cap, [0, 1.715, 0]);
    body.box(0.19, 0.022, 0.15, cap, [0, 1.732, 0.132], [-0.1, 0, 0]);
    if (outfit.bucket) body.cyl(0.2, 0.235, 0.03, cap, [0, 1.7, 0], [1, 1, 1], 14);
    body.ball(0.1, hair, [0, 1.675, -0.06], [1, 0.85, 0.7], 8);
  } else {
    body.ball(0.137, hair, [0, 1.722, -0.012], [1.01, 0.86, 1.03], 10);
    body.ball(0.1, hair, [0, 1.675, -0.06], [1, 0.9, 0.72], 8);
  }
  if (outfit.ponytail) {
    body.ball(0.055, hair, [0, 1.68, -0.135], [1, 1, 1], 8);
    body.stick([0, 1.66, -0.13], [0, 1.45, -0.2], 0.034, hair);
  }

  // The waving arm, in the shoulder's own space: raised over the head with
  // the pennant stick in its hand and the cloth flying from the top.
  const arm = pieceSet();
  arm.stick([0, 0, 0], [0.07, 0.27, 0.02], 0.055, shirt);
  arm.stick([0.07, 0.27, 0.02], [0.095, 0.5, 0.05], 0.042, skin);
  arm.ball(0.05, skin, [0.095, 0.525, 0.05], [1, 1, 1], 8);
  arm.stick([0.095, 0.44, 0.05], [0.115, 1.24, 0.075], 0.016, pole, 6);
  arm.pennant(flag, [0.115, 1.0, 0.075]);

  return { body: body.merge(), arm: arm.merge() };
}

/// A soft blob on the grass under each spectator, so they stand on the
/// ground rather than float over it.
function blobTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.68)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/// The crowd itself: one record per club member, drawn by instancing. The
/// spots are { x, z, y, yaw, variant, scale }, where y is the ground they
/// stand on and yaw is the way they face when nothing is happening.
class Crowd {
  constructor(root, spots) {
    this.fans = spots.map((spot, index) => ({
      index,
      variant: spot.variant,
      slot: 0,
      scale: spot.scale ?? 1,
      x: spot.x,
      z: spot.z,
      y: spot.y ?? 0,
      homeX: spot.x,
      homeZ: spot.z,
      homeYaw: spot.yaw,
      yaw: spot.yaw,
      watchYaw: spot.yaw,
      phase: (index * 2.399) % PI2,
      want: 0,
      excite: 0,
      hopY: 0,
      hopV: 0,
      hopCool: (index % 5) * 0.12,
      dodgeT: 0,
      dodgeDur: 0,
      dodgeFromX: 0,
      dodgeFromZ: 0,
      dodgeToX: 0,
      dodgeToZ: 0,
      walk: 0,
      walkPhase: 0
    }));
    this.time = 0;

    // One body mesh and one arm mesh per outfit the crowd wears, sized for
    // the number of its fans; the unused outfits are left out.
    const counts = new Array(OUTFITS.length).fill(0);
    for (const fan of this.fans) counts[fan.variant]++;
    const material = paint();
    this.bodies = new Array(OUTFITS.length).fill(null);
    this.arms = new Array(OUTFITS.length).fill(null);
    for (let v = 0; v < OUTFITS.length; v++) {
      if (counts[v] === 0) continue;
      const built = buildVariant(OUTFITS[v]);
      for (const [list, geometry] of [[this.bodies, built.body], [this.arms, built.arm]]) {
        const mesh = new THREE.InstancedMesh(geometry, material, counts[v]);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        // The fans hop about and turn: the whole crowd is kept in the picture
        // rather than culled by where it stood when it was built.
        mesh.frustumCulled = false;
        root.add(mesh);
        list[v] = mesh;
      }
    }
    // Slot numbers count 0..n-1 within each outfit's meshes.
    const next = new Array(OUTFITS.length).fill(0);
    for (const fan of this.fans) fan.slot = next[fan.variant]++;

    // The shadows: one instanced disc on the grass under every spectator.
    const shadowGeometry = new THREE.CircleGeometry(0.42, 12);
    shadowGeometry.rotateX(-Math.PI / 2);
    this.shadow = new THREE.InstancedMesh(
      shadowGeometry,
      new THREE.MeshBasicMaterial({
        map: blobTexture(),
        color: '#0a1408',
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3
      }),
      this.fans.length
    );
    this.shadow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shadow.frustumCulled = false;
    root.add(this.shadow);

    // Scratch objects reused every frame: the pose of a body and the swing
    // of its arm.
    this.pose = new THREE.Object3D();
    this.armSwing = new THREE.Object3D();
    this.armMatrix = new THREE.Matrix4();
    this.write();
  }

  /// Sets a fan hopping off the ground at `speed` m/s, unless it is already
  /// in the air or has only just come down.
  hop(fan, speed) {
    if (fan.hopY > 0 || fan.hopCool > 0) return;
    fan.hopV = speed;
    fan.hopCool = HOP_COOLDOWN;
  }

  /// The shared frame of every fan: the hop coming back down, a hop back out
  /// of the way finishing, the walk back to their spot, the cheer easing and
  /// their head and shoulders turning to what they watch. Then every instance
  /// is written where it stands.
  settle(dt) {
    this.time += dt;
    const turn = 1 - Math.exp(-dt * TURN_RATE);
    for (const fan of this.fans) {
      if (fan.hopY > 0 || fan.hopV > 0) {
        fan.hopV -= HOP_GRAVITY * dt;
        fan.hopY += fan.hopV * dt;
        if (fan.hopY <= 0) {
          fan.hopY = 0;
          fan.hopV = 0;
        }
      }
      if (fan.hopCool > 0) fan.hopCool = Math.max(0, fan.hopCool - dt);

      if (fan.dodgeT < fan.dodgeDur) {
        // Hopping back out of a cart's way: a quick arc across to the side.
        fan.dodgeT = Math.min(fan.dodgeDur, fan.dodgeT + dt);
        const k = ease(fan.dodgeT / Math.max(fan.dodgeDur, 0.001));
        fan.x = fan.dodgeFromX + (fan.dodgeToX - fan.dodgeFromX) * k;
        fan.z = fan.dodgeFromZ + (fan.dodgeToZ - fan.dodgeFromZ) * k;
        fan.walk += (0 - fan.walk) * Math.min(1, dt * 10);
      } else {
        const hx = fan.homeX - fan.x;
        const hz = fan.homeZ - fan.z;
        const toHome = Math.hypot(hx, hz);
        if (fan.want < 0.08 && toHome > 0.04) {
          // Nothing near: a quiet walk back to the spot they stand at.
          const step = Math.min(toHome, RETURN_SPEED * dt);
          fan.x += (hx / toHome) * step;
          fan.z += (hz / toHome) * step;
          fan.watchYaw = Math.atan2(hx, hz);
          fan.walk = 1;
          fan.walkPhase += dt * 9;
        } else {
          fan.walk += (0 - fan.walk) * Math.min(1, dt * 8);
        }
      }

      fan.excite += (fan.want - fan.excite) * (1 - Math.exp(-dt * 5));
      fan.yaw += angleDelta(fan.watchYaw, fan.yaw) * turn;
    }
    this.write();
  }

  /// Draws every fan where its frame has left it, its arm and pennant waving
  /// as high as its cheer, and its shadow on the grass under its feet.
  write() {
    const pose = this.pose;
    const swing = this.armSwing;
    for (const fan of this.fans) {
      const sway = Math.sin(this.time * 0.8 + fan.phase) * 0.05 * (1 - fan.excite);
      pose.position.set(
        fan.x,
        fan.y + fan.hopY + Math.abs(Math.sin(fan.walkPhase)) * 0.045 * fan.walk,
        fan.z
      );
      pose.rotation.set(0, fan.yaw + sway, 0);
      pose.scale.setScalar(fan.scale);
      pose.updateMatrix();
      this.bodies[fan.variant].setMatrixAt(fan.slot, pose.matrix);

      const amp = WAVE_IDLE_AMP + (WAVE_CHEER_AMP - WAVE_IDLE_AMP) * fan.excite;
      const rate = WAVE_IDLE_RATE + (WAVE_CHEER_RATE - WAVE_IDLE_RATE) * fan.excite;
      const wave = Math.sin(this.time * rate + fan.phase * 2.7) * amp;
      swing.position.set(SHOULDER[0], SHOULDER[1], SHOULDER[2]);
      swing.rotation.set(wave * 0.3, 0, wave);
      swing.scale.setScalar(1);
      swing.updateMatrix();
      this.armMatrix.multiplyMatrices(pose.matrix, swing.matrix);
      this.arms[fan.variant].setMatrixAt(fan.slot, this.armMatrix);

      const shade = clamp(1 - fan.hopY * 0.45, 0.55, 1);
      pose.position.set(fan.x, fan.y + 0.035, fan.z);
      pose.rotation.set(0, 0, 0);
      pose.scale.setScalar(fan.scale * shade);
      pose.updateMatrix();
      this.shadow.setMatrixAt(fan.index, pose.matrix);
    }
    for (const mesh of this.bodies) if (mesh) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of this.arms) if (mesh) mesh.instanceMatrix.needsUpdate = true;
    this.shadow.instanceMatrix.needsUpdate = true;
  }
}

/// A small deterministic generator, so the same crowd turns out on a course
/// every time whatever has been played before.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/// The spectators round the race course: a small group beside every gate, a
/// few by each green and a line of them down the finish straight. Returns
/// { update(dt, player, playerVel, rivals) }: the player is the race's cart
/// state, playerVel its true velocity (which lags its nose in a slide) and
/// rivals the racers' carts, so every cart on the course gets its cheer and
/// every one sliding at a spectator makes them hop back.
export function createCourseSpectators(root, layout, { gates = [], shortcut = null, field = null } = {}) {
  const random = seededRandom(0x5ec7a7);
  const spots = [];

  // Can a club member stand at (x, z)? Clear of the ponds and their banks,
  // the bunkers and the greens, the dirt shortcut, the track's own shoulder
  // and the edge of the course.
  const clear = (x, z, offTrack = 1.4) => {
    if (Math.abs(x) > layout.bounds.x - 6 || Math.abs(z) > layout.bounds.z - 6) return false;
    for (const hazard of layout.hazards) {
      const reach = hazard.type === 'pond' ? hazard.r + 1.8 : hazard.r + 1.0;
      if (Math.hypot(x - hazard.x, z - hazard.z) < reach) return false;
    }
    if (shortcut && shortcut.distanceTo(x, z) < 2.4) return false;
    if (onField(x, z)) return false;
    if (layout.nearest(x, z).dist < TRACK_HALF_WIDTH + offTrack) return false;
    return true;
  };

  // Nobody stands on the football field's grass; the club members who watch a
  // match stand out on its touchlines instead (see createPitchSpectators).
  const onField = (x, z) => {
    if (!field) return false;
    const dx = x - field.spot.x;
    const dz = z - field.spot.z;
    const cos = Math.cos(field.spot.yaw);
    const sin = Math.sin(field.spot.yaw);
    const u = dx * sin + dz * cos;
    const v = dx * cos - dz * sin;
    return Math.abs(u) < field.halfX + 3 && Math.abs(v) < field.halfZ + 3;
  };

  const add = (x, z, lookX, lookZ) => {
    spots.push({
      x,
      z,
      y: layout.heightAt(x, z),
      yaw: Math.atan2(lookX - x, lookZ - z),
      variant: Math.floor(random() * OUTFITS.length),
      scale: 0.93 + random() * 0.11
    });
  };

  // Beside the gates: a small group out beyond the posts of each gate, facing
  // back across the track. The finish gate is lined on both sides.
  const finishGate = gates.length - 1;
  for (let k = 0; k < gates.length; k++) {
    const gate = gates[k];
    const finish = k === finishGate;
    const sides = finish ? [-1, 1] : [k % 2 === 0 ? 1 : -1];
    for (const side of sides) {
      const count = finish ? 3 : 2 + (k % 3 === 0 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const along = (i - (count - 1) / 2) * 1.2 + (random() - 0.5) * 0.4;
        let lateral = GATE_HALF_WIDTH + 1.35 + (i % 2) * 0.85 + random() * 0.6;
        let x = 0;
        let z = 0;
        let ok = false;
        for (let tries = 0; tries < 4 && !ok; tries++) {
          x = gate.x + gate.nx * side * lateral + gate.fx * along;
          z = gate.z + gate.nz * side * lateral + gate.fz * along;
          ok = clear(x, z);
          lateral += 1.1;
        }
        if (ok) add(x, z, gate.x, gate.z);
      }
    }
  }

  // Along the finish straight: small groups spread down both sides of the
  // last stretch before the finish gate, a pair at a time.
  const finishIndex = Math.floor(((CHECKPOINT_COUNT - 0.5) * layout.count) / CHECKPOINT_COUNT);
  let loopMetres = 0;
  for (let i = 0; i < layout.count; i++) {
    const a = layout.points[i];
    const b = layout.points[(i + 1) % layout.count];
    loopMetres += Math.hypot(b.x - a.x, b.z - a.z);
  }
  const sampleMetres = loopMetres / layout.count || 1;
  for (let step = 0, metres = 11; metres <= 56; step++, metres += 7.5) {
    const back = Math.round(metres / sampleMetres);
    const index = ((finishIndex - back) % layout.count + layout.count) % layout.count;
    const p = layout.points[index];
    const n = layout.normals[index];
    const t = layout.tangents[index];
    const side = step % 2 === 0 ? 1 : -1;
    for (let i = 0; i < 2; i++) {
      const along = i === 0 ? -0.4 : 0.4;
      let lateral = TRACK_HALF_WIDTH + 2.3 + i * 0.9 + random() * random() * 0.8;
      let x = 0;
      let z = 0;
      let ok = false;
      for (let tries = 0; tries < 4 && !ok; tries++) {
        x = p.x + n.x * side * lateral + t.x * along;
        z = p.z + n.z * side * lateral + t.z * along;
        ok = clear(x, z);
        lateral += 1.1;
      }
      if (ok) add(x, z, p.x, p.z);
    }
  }

  // By the greens: a couple of club members on the fringe on the side the
  // cart path runs past, watching the pin.
  for (const green of layout.hazards) {
    if (green.type !== 'green') continue;
    const near = layout.nearest(green.x, green.z);
    const p = layout.points[near.index];
    const base = Math.atan2(p.x - green.x, p.z - green.z);
    for (const turn of [-0.72, 0, 0.72]) {
      const angle = base + turn;
      let radius = green.r + 1.5;
      let x = 0;
      let z = 0;
      let ok = false;
      for (let tries = 0; tries < 3 && !ok; tries++) {
        x = green.x + Math.sin(angle) * radius;
        z = green.z + Math.cos(angle) * radius;
        // Clear of the green's own hazards and the golfer putting on it.
        ok = clear(x, z, 1.5)
          && Math.hypot(x - (green.x + green.r + 2.5), z - green.z) > 1.5;
        radius += 1.1;
      }
      if (ok) add(x, z, green.x, green.z);
    }
  }

  const crowd = new Crowd(root, spots);
  const carts = Array.from({ length: 8 }, () => ({ x: 0, z: 0, vx: 0, vz: 0, speed: 0 }));

  return {
    crowd,
    /// One frame of the crowd beside the course: each fan weighs every cart
    /// near it, turns to follow the closest, cheers a cart as it comes and
    /// jumps as one passes, and hops back out of the way of a cart sliding at
    /// it. `playerVel` may be left out when the cart is simply driving its
    /// nose; the rivals' carts are read from their heading and speed.
    update(dt, player, playerVel = null, rivals = null) {
      let count = 0;
      if (player) {
        const c = carts[count++];
        c.x = player.x;
        c.z = player.z;
        c.vx = playerVel ? playerVel.x : Math.sin(player.heading) * player.speed;
        c.vz = playerVel ? playerVel.z : Math.cos(player.heading) * player.speed;
        c.speed = Math.hypot(c.vx, c.vz);
      }
      if (rivals) {
        for (const racer of rivals) {
          if (count >= carts.length) break;
          const c = carts[count++];
          c.x = racer.x;
          c.z = racer.z;
          c.vx = Math.sin(racer.heading) * racer.speed;
          c.vz = Math.cos(racer.heading) * racer.speed;
          c.speed = Math.abs(racer.speed);
        }
      }

      for (const fan of crowd.fans) {
        let nearest = Infinity;
        let watchX = 0;
        let watchZ = 0;
        let want = 0;
        for (let i = 0; i < count; i++) {
          const c = carts[i];
          const dx = fan.x - c.x;
          const dz = fan.z - c.z;
          const d = Math.hypot(dx, dz);
          if (d < FOLLOW_RADIUS && d < nearest) {
            nearest = d;
            watchX = c.x;
            watchZ = c.z;
          }
          if (d < CHEER_RADIUS) want = Math.max(want, 1 - d / CHEER_RADIUS);

          // A cart rolling past close by: up they jump, again and again while
          // it is at their shoulder.
          if (d < PASS_RADIUS && c.speed > PASS_SPEED) {
            crowd.hop(fan, HOP_SPEED);
            want = 1;
          }

          // A cart sliding at them: hop back out of its way, to the side of
          // its course they already stand on — or, dead ahead, the side
          // away from the track.
          if (fan.dodgeT >= fan.dodgeDur && c.speed > DODGE_SPEED
              && d > 0.01 && d < DODGE_RADIUS) {
            const ux = c.vx / c.speed;
            const uz = c.vz / c.speed;
            const ahead = dx * ux + dz * uz;
            const lx = -uz;
            const lz = ux;
            const side = dx * lx + dz * lz;
            if (ahead > -0.4 && ahead < c.speed * DODGE_LOOK + 1 && Math.abs(side) < DODGE_SIDE) {
              let sgn = side >= 0 ? 1 : -1;
              if (Math.abs(side) < 0.25) {
                // Dead ahead: the way out is away from the track they stand
                // beside, which is the way their spot faces from.
                const outX = -Math.sin(fan.homeYaw);
                const outZ = -Math.cos(fan.homeYaw);
                sgn = lx * outX + lz * outZ >= 0 ? 1 : -1;
              }
              fan.dodgeFromX = fan.x;
              fan.dodgeFromZ = fan.z;
              fan.dodgeToX = fan.x + lx * sgn * DODGE_CLEAR;
              fan.dodgeToZ = fan.z + lz * sgn * DODGE_CLEAR;
              fan.dodgeT = 0;
              fan.dodgeDur = DODGE_TIME;
              fan.hopCool = 0;
              crowd.hop(fan, HOP_SPEED * 1.05);
              want = 1;
            }
          }
        }

        fan.watchYaw = nearest < FOLLOW_RADIUS
          ? Math.atan2(watchX - fan.x, watchZ - fan.z)
          : fan.homeYaw;
        fan.want = want;
      }
      crowd.settle(dt);
    }
  };
}

/// The spectators round the pitch's touchlines: small clusters down both
/// sides of the field, out on the mown apron past the white line. Returns
/// { update(dt, ball, cheering) }: they watch the ball across the pitch,
/// waving their pennants, and jump and cheer as a goal goes in while
/// `cheering` is true.
export function createPitchSpectators(root, { halfX = 16, halfZ = 10 } = {}) {
  const random = seededRandom(0x90a1);
  const spots = [];
  const clusters = [
    { x: -halfX * 0.46, count: 2 },
    { x: halfX * 0.39, count: 3 }
  ];
  for (const side of [1, -1]) {
    for (const cluster of clusters) {
      for (let i = 0; i < cluster.count; i++) {
        const x = cluster.x + (i - (cluster.count - 1) / 2) * 0.92;
        const z = side * (halfZ + 1.2 + (i % 2) * 0.42);
        spots.push({
          x,
          z,
          y: 0,
          yaw: Math.atan2(-x, -z),
          variant: Math.floor(random() * OUTFITS.length),
          scale: 0.93 + random() * 0.11
        });
      }
    }
  }

  const crowd = new Crowd(root, spots);
  return {
    crowd,
    update(dt, ball, cheering = false) {
      for (const fan of crowd.fans) {
        let want = cheering ? 1 : 0.12;
        if (ball) {
          const dx = ball.x - fan.x;
          const dz = ball.z - fan.z;
          fan.watchYaw = Math.atan2(dx, dz);
          if (!cheering && Math.hypot(dx, dz) < 6.5) want = Math.max(want, 0.45);
        }
        fan.want = want;
        if (cheering) crowd.hop(fan, HOP_SPEED);
      }
      crowd.settle(dt);
    }
  };
}

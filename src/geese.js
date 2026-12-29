// The geese: loose flocks grazing the fairways and the banks of the ponds,
// three flocks of ten on every course. A goose waddles out of the cart's way,
// honking, when the cart comes within a few metres, and the whole flock takes
// to the air with a flap when the horn sounds or the cart charges in. Running
// into one bursts a puff of feathers and gives the cart a light jolt: it is no
// crash, and only the race's style meter is emptied by it. The geese stay on
// the course, settle back down onto the grass and waddle home to their own
// grazing spots once the coast is clear.
//
// Every goose is seven instanced meshes — body, neck, head, bill, two wings
// and two legs — so three dozen of them cost a handful of draw calls, and
// every matrix is rewritten in place each frame without allocating.

import * as THREE from 'three';
import { TRACK_HALF_WIDTH } from './course/layout.js';
import { honk } from './sfx.js';

const FLOCKS = 3;
const PER_FLOCK = 10;
const COUNT = FLOCKS * PER_FLOCK; // 30 geese: a few dozen across three flocks

// Where a flock grazes: a loose cluster round its centre, and how near the
// path a flock's centre goes.
const CLUSTER_NEAR = 1.6; // m from the flock's centre, the nearest graze
const CLUSTER_FAR = 5.4; // m, the furthest
const FLOCK_OFFSETS = [7.5, 8.5, 8]; // m off the mown corridor, one per flock
const FLOCK_AT = [0.38, 0.72]; // path samples of the two fairway flocks
const POND_BANK = 5.5; // m out from a pond's edge, where its flock grazes

// The cart: near, it sets a goose waddling off, honking; fast and close to
// the flock, the whole flock takes off.
const WADDLE_RADIUS = 5.5; // m: the cart this close to a goose sets it off
const CLEAR_RADIUS = 12; // m: beyond this a waddling goose turns for home
const WADDLE_SPEED = 1.9; // m/s
const CHARGE_RADIUS = 8.5; // m: the cart this close to a goose in the flock
const CHARGE_SPEED = 5; // m/s: and this fast, sets the whole flock up
const HORN_REACH = 42; // m: a flock this near the horn hears it
const HIT_RADIUS = 1.5; // m: the cart strikes a goose
const HIT_MIN_SPEED = 0.6; // m/s: a cart standing against a goose is no hit

// The flight: up off the grass, away across the course, and back down on it.
const RISE_SPEED = 6.5; // m/s
const AIR_LOW = 5.5; // m above the fairway it climbs to
const AIR_HIGH = 11;
const FLIGHT_MIN = 3.2; // s it stays up before turning for the ground
const FLIGHT_MAX = 4.8;
const AIR_SPEED = 8.5; // m/s across the course
const FLAP_RATE = 13; // rad/s of the wing beat in the air
const LAND_SPEED = 4.2; // m/s down
const BOUNDS_MARGIN = 12; // m inside the course's edge it keeps off
const AIR_MARGIN = 6; // m inside the edge it stays while up in the air

// The goose itself, in metres, in its own space: +Z ahead of it, standing on
// the grass at its origin. The neck comes out of the breast and the head and
// bill ride on the neck's end, so one angle tips all three.
const NECK_BASE = [0, 0.36, 0.24];
const NECK_LEN = 0.36;
const HEAD_AT = 0.36; // the head at the top of the neck
const BEAK_AT = 0.46; // the bill just over it
const NECK_REST = 0.55; // rad: the neck carried up at a walk
const NECK_FLY = 0.95; // rad: held out ahead in the air
const NECK_PECK = 2.45; // rad: down to the grass for a peck
const PECK_TIME = 0.5; // s one peck takes to dip and rise
const SHOULDER = [0.13, 0.42, 0.02];
const WING_FOLD = -1.25; // rad a wing hangs at down the flank
const WING_FLAP = 0.85; // rad of the wing beat in the air
const LEG_TUCK = -1.2; // rad the legs swing back in the air

const FEATHER_COUNT = 64;
const FEATHER_BURST = 16; // feathers one goose bursts

const PI2 = Math.PI * 2;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/// Mulberry32: the same flocks on every run.
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/// Whether (x, z) is over open water, or in the water's own margin.
function inPond(layout, x, z) {
  for (const hazard of layout.hazards) {
    if (hazard.type !== 'pond') continue;
    const dx = x - hazard.x;
    const dz = z - hazard.z;
    if (dx * dx + dz * dz < (hazard.r + 1.2) * (hazard.r + 1.2)) return true;
  }
  return false;
}

/// (x, z) moved out of any pond it lies in, to just clear of the water.
function outOfPonds(layout, x, z) {
  let px = x;
  let pz = z;
  for (const hazard of layout.hazards) {
    if (hazard.type !== 'pond') continue;
    const dx = px - hazard.x;
    const dz = pz - hazard.z;
    const need = hazard.r + 1.4;
    const d = Math.hypot(dx, dz);
    if (d >= need) continue;
    const ux = d > 0.01 ? dx / d : 1;
    const uz = d > 0.01 ? dz / d : 0;
    px = hazard.x + ux * need;
    pz = hazard.z + uz * need;
  }
  return { x: px, z: pz };
}

/// A grazing spot pushed clear of every hazard, on the grass.
function clearSpot(layout, x, z) {
  let px = x;
  let pz = z;
  for (const hazard of layout.hazards) {
    const dx = px - hazard.x;
    const dz = pz - hazard.z;
    const need = hazard.r + 2.5;
    const d = Math.hypot(dx, dz);
    if (d >= need) continue;
    const ux = d > 0.01 ? dx / d : 1;
    const uz = d > 0.01 ? dz / d : 0;
    px = hazard.x + ux * need;
    pz = hazard.z + uz * need;
  }
  const edgeX = layout.bounds.x - 8;
  const edgeZ = layout.bounds.z - 8;
  return { x: clamp(px, -edgeX, edgeX), z: clamp(pz, -edgeZ, edgeZ) };
}

/// A point `offset` metres beside the path at `frac` of the loop, on `side`.
function besidePath(layout, frac, side, offset) {
  const index = Math.floor(layout.count * frac) % layout.count;
  const p = layout.points[index];
  const n = layout.normals[index];
  return { x: p.x + n.x * side * offset, z: p.z + n.z * side * offset };
}

/// A goose beside a pond, heading round the water: the way round the pond
/// that runs closest to the way it wanted to go.
function aroundPond(layout, x, z, goalX, goalZ) {
  for (const hazard of layout.hazards) {
    if (hazard.type !== 'pond') continue;
    const dx = x - hazard.x;
    const dz = z - hazard.z;
    const need = hazard.r + 1.8;
    const d = Math.hypot(dx, dz);
    if (d >= need || d < 0.01) continue;
    // Both ways round the pond; take the one that keeps heading the way it
    // was already going.
    let tx = -dz / d;
    let tz = dx / d;
    if (tx * goalX + tz * goalZ < 0) {
      tx = -tx;
      tz = -tz;
    }
    return { x: tx, z: tz };
  }
  return null;
}

export function createGeese(root, layout) {
  const random = seededRandom(714025);
  const bounds = layout.bounds;

  // The flocks' centres: one beside the first pond of the course, and two
  // out on the fairway either side of the cart path.
  const centres = [];
  const pond = layout.hazards.find((hazard) => hazard.type === 'pond');
  if (pond) {
    // Away from the path: the bank of the pond that faces the fairway.
    const near = layout.nearest(pond.x, pond.z);
    const p = layout.points[near.index];
    let dx = pond.x - p.x;
    let dz = pond.z - p.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.01) {
      dx = 1;
      dz = 0;
    } else {
      dx /= length;
      dz /= length;
    }
    centres.push({
      ...clearSpot(layout, pond.x + dx * (pond.r + POND_BANK), pond.z + dz * (pond.r + POND_BANK)),
      flock: 0
    });
  } else {
    const spot = besidePath(layout, FLOCK_AT[0], 1, TRACK_HALF_WIDTH + FLOCK_OFFSETS[0]);
    centres.push({ ...clearSpot(layout, spot.x, spot.z), flock: 0 });
  }
  for (let f = 0; f < FLOCK_AT.length; f++) {
    const spot = besidePath(layout, FLOCK_AT[f], f % 2 === 0 ? -1 : 1, TRACK_HALF_WIDTH + FLOCK_OFFSETS[f + 1]);
    centres.push({ ...clearSpot(layout, spot.x, spot.z), flock: f + 1 });
  }

  const geese = [];
  for (let f = 0; f < FLOCKS; f++) {
    const centre = centres[f];
    for (let k = 0; k < PER_FLOCK; k++) {
      const angle = random() * PI2;
      const radius = Math.sqrt(random()) * (CLUSTER_FAR - CLUSTER_NEAR) + CLUSTER_NEAR;
      const spot = clearSpot(layout, centre.x + Math.cos(angle) * radius, centre.z + Math.sin(angle) * radius);
      const yaw = random() * PI2;
      geese.push({
        flock: f,
        hx: spot.x,
        hz: spot.z,
        homeYaw: yaw,
        x: spot.x,
        z: spot.z,
        airY: 0,
        vx: 0,
        vz: 0,
        yaw,
        state: 'graze', // graze | waddle | takeoff | air | land
        homeward: false,
        timer: 0,
        phase: random() * PI2,
        pecking: false,
        peck: 0,
        peckTimer: 0,
        grazeTimer: 0.7 + random() * 2.8,
        honkTimer: 0,
        honkPitch: 0.85 + random() * 0.3,
        size: 0.88 + random() * 0.24,
        legPhase: random() * PI2,
        flapPhase: random() * PI2,
        fold: 0,
        flight: 0,
        altitude: AIR_LOW + random() * (AIR_HIGH - AIR_LOW),
        airSpeed: AIR_SPEED * (0.9 + random() * 0.25),
        flySpeed: 0,
        flyX: 0,
        flyZ: 0,
        near: false
      });
    }
  }

  // The goose, piece by piece: its body low and long, a dark neck with a head
  // and a bill on top of it, two tan wings and two orange legs.
  const bodyGeometry = new THREE.SphereGeometry(0.17, 12, 8);
  bodyGeometry.scale(0.95, 0.85, 1.7);
  bodyGeometry.translate(0, 0.34, 0);
  const neckGeometry = new THREE.CylinderGeometry(0.045, 0.062, NECK_LEN, 8);
  neckGeometry.translate(0, NECK_LEN / 2, 0);
  const headGeometry = new THREE.SphereGeometry(0.075, 12, 10);
  headGeometry.scale(0.92, 0.95, 1.15);
  const beakGeometry = new THREE.ConeGeometry(0.034, 0.13, 8);
  beakGeometry.translate(0, 0.065, 0);
  const wingGeometry = new THREE.BoxGeometry(0.44, 0.028, 0.30);
  const wingLeftGeometry = wingGeometry.clone().translate(-0.22, 0, 0);
  wingGeometry.translate(0.22, 0, 0);
  const legGeometry = new THREE.CylinderGeometry(0.022, 0.028, 0.20, 6);
  legGeometry.translate(0, 0.10, 0);

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#ece7d6', roughness: 0.85 });
  const neckMat = new THREE.MeshStandardMaterial({ color: '#3a3f45', roughness: 0.8 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#f08a24', roughness: 0.55 });
  const wingMat = new THREE.MeshStandardMaterial({ color: '#c9bfa8', roughness: 0.85 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#d98324', roughness: 0.6 });

  const body = new THREE.InstancedMesh(bodyGeometry, bodyMat, COUNT);
  const neck = new THREE.InstancedMesh(neckGeometry, neckMat, COUNT);
  const head = new THREE.InstancedMesh(headGeometry, neckMat, COUNT);
  const beak = new THREE.InstancedMesh(beakGeometry, beakMat, COUNT);
  const wingR = new THREE.InstancedMesh(wingGeometry, wingMat, COUNT);
  const wingL = new THREE.InstancedMesh(wingLeftGeometry, wingMat, COUNT);
  const legs = new THREE.InstancedMesh(legGeometry, legMat, COUNT * 2);
  const meshes = [body, neck, head, beak, wingR, wingL, legs];
  // Moved every frame, so a bounding sphere from the geometry at the origin
  // would cull the whole flock as soon as the camera turned from it.
  for (const mesh of meshes) mesh.frustumCulled = false;

  const group = new THREE.Group();
  group.add(...meshes);
  root.add(group);

  // The feathers a goose bursts: one pool of points, recycled as they settle.
  const featherPositions = new Float32Array(FEATHER_COUNT * 3);
  const featherVel = new Float32Array(FEATHER_COUNT * 3);
  const featherLife = new Float32Array(FEATHER_COUNT);
  for (let i = 0; i < FEATHER_COUNT; i++) featherPositions[i * 3 + 1] = -999;
  const featherGeometry = new THREE.BufferGeometry();
  const featherAttr = new THREE.BufferAttribute(featherPositions, 3);
  featherAttr.setUsage(THREE.DynamicDrawUsage);
  featherGeometry.setAttribute('position', featherAttr);
  const feathers = new THREE.Points(featherGeometry, new THREE.PointsMaterial({
    color: '#fbfaf4',
    size: 0.2,
    transparent: true,
    opacity: 0.95,
    depthWrite: false
  }));
  feathers.frustumCulled = false;
  root.add(feathers);
  let featherCursor = 0;
  let feathersDirty = false;

  function burst(x, y, z) {
    for (let k = 0; k < FEATHER_BURST; k++) {
      const i = featherCursor;
      featherCursor = (featherCursor + 1) % FEATHER_COUNT;
      const j = i * 3;
      featherPositions[j] = x + (Math.random() - 0.5) * 0.3;
      featherPositions[j + 1] = y + Math.random() * 0.25;
      featherPositions[j + 2] = z + (Math.random() - 0.5) * 0.3;
      const angle = Math.random() * PI2;
      const speed = 1.2 + Math.random() * 2.2;
      featherVel[j] = Math.cos(angle) * speed;
      featherVel[j + 1] = 1.3 + Math.random() * 2.0;
      featherVel[j + 2] = Math.sin(angle) * speed;
      featherLife[i] = 1.1 + Math.random() * 0.8;
    }
    feathersDirty = true;
  }

  function updateFeathers(dt) {
    for (let i = 0; i < FEATHER_COUNT; i++) {
      if (featherLife[i] <= 0) continue;
      feathersDirty = true;
      featherLife[i] -= dt;
      const j = i * 3;
      if (featherLife[i] <= 0) {
        featherPositions[j + 1] = -999;
        continue;
      }
      // Down is light on feathers: they drift sideways as they fall.
      const drag = Math.exp(-dt * 2.4);
      featherVel[j] *= drag;
      featherVel[j + 2] *= drag;
      featherVel[j + 1] = Math.max(-0.85, featherVel[j + 1] - 2.2 * dt);
      featherPositions[j] += (featherVel[j] + Math.sin(featherLife[i] * 6 + i) * 0.4) * dt;
      featherPositions[j + 1] += featherVel[j + 1] * dt;
      featherPositions[j + 2] += featherVel[j + 2] * dt;
    }
    if (feathersDirty) {
      featherAttr.needsUpdate = true;
      feathersDirty = false;
    }
  }

  // The scratch objects the matrices are built from, made once.
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const xAxis = new THREE.Vector3(1, 0, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);
  const neckBase = new THREE.Vector3(...NECK_BASE);
  const shoulderR = new THREE.Vector3(...SHOULDER);
  const shoulderL = new THREE.Vector3(-SHOULDER[0], SHOULDER[1], SHOULDER[2]);
  const legR = new THREE.Vector3(0.07, 0.012, 0.01);
  const legL = new THREE.Vector3(-0.07, 0.012, 0.01);
  const one = new THREE.Vector3(1, 1, 1);
  const legScale = new THREE.Vector3(1, 1, 1);
  const neckQuat = new THREE.Quaternion();
  const flapQuat = new THREE.Quaternion();
  const legQuat = new THREE.Quaternion();
  const nbMatrix = new THREE.Matrix4();
  const limbMatrix = new THREE.Matrix4();
  const partMatrix = new THREE.Matrix4();
  const headLocal = new THREE.Matrix4().makeTranslation(0, HEAD_AT, 0);
  const beakLocal = new THREE.Matrix4().makeTranslation(0, BEAK_AT, 0);

  /// Places one goose's seven pieces for the frame: the body with the waddle
  /// or its nose up in flight, the neck dipped to peck or held out flying,
  /// its wings folded or beating, and its legs stepping or tucked back.
  function poseGoose(g, i) {
    const ground = layout.heightAt(g.x, g.z);
    const stepping = g.state === 'waddle';
    const flying = g.state === 'takeoff' || g.state === 'air' || g.state === 'land';
    const legSwing = stepping ? Math.sin(g.legPhase) * 0.45 : 0;
    const sway = stepping ? Math.sin(g.legPhase) * 0.08 : 0;
    const bob = stepping ? Math.abs(Math.sin(g.legPhase)) * 0.02 : 0;
    let pitch = 0;
    if (g.state === 'takeoff') pitch = -0.32;
    else if (g.state === 'land') pitch = 0.2;

    dummy.position.set(g.x, ground + g.airY + bob, g.z);
    dummy.rotation.set(pitch, g.yaw, sway);
    dummy.scale.setScalar(g.size);
    dummy.updateMatrix();
    body.setMatrixAt(i, dummy.matrix);

    // The neck's own frame: its base rides on the breast, so one angle tips
    // the neck, the head and the bill together.
    const tilt = flying
      ? NECK_FLY
      : NECK_REST + g.peck * (NECK_PECK - NECK_REST)
        + (stepping ? Math.sin(g.legPhase * 2) * 0.06 : 0);
    neckQuat.setFromAxisAngle(xAxis, tilt);
    nbMatrix.compose(neckBase, neckQuat, one);
    limbMatrix.multiplyMatrices(dummy.matrix, nbMatrix);
    neck.setMatrixAt(i, limbMatrix);
    partMatrix.multiplyMatrices(limbMatrix, headLocal);
    head.setMatrixAt(i, partMatrix);
    partMatrix.multiplyMatrices(limbMatrix, beakLocal);
    beak.setMatrixAt(i, partMatrix);

    // The wings: folded down the flanks on the grass, spread and beating in
    // the air, easing out as it takes off.
    const beat = Math.sin(g.flapPhase) * WING_FLAP;
    const flap = WING_FOLD * (1 - g.fold) + beat * g.fold;
    flapQuat.setFromAxisAngle(zAxis, flap);
    limbMatrix.compose(shoulderR, flapQuat, one);
    partMatrix.multiplyMatrices(dummy.matrix, limbMatrix);
    wingR.setMatrixAt(i, partMatrix);
    flapQuat.setFromAxisAngle(zAxis, -flap);
    limbMatrix.compose(shoulderL, flapQuat, one);
    partMatrix.multiplyMatrices(dummy.matrix, limbMatrix);
    wingL.setMatrixAt(i, partMatrix);

    // The legs: stepping as it waddles, and tucked back in the air.
    const tuck = g.fold;
    const legY = 1 - 0.45 * tuck;
    for (let side = 0; side < 2; side++) {
      const stride = legSwing * (side === 0 ? 1 : -1) * (1 - tuck);
      legQuat.setFromAxisAngle(xAxis, stride + LEG_TUCK * tuck);
      legScale.set(1, legY, 1);
      limbMatrix.compose(side === 0 ? legR : legL, legQuat, legScale);
      partMatrix.multiplyMatrices(dummy.matrix, limbMatrix);
      legs.setMatrixAt(i * 2 + side, partMatrix);
    }
  }

  function flush() {
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  // The flock panic flags, and the clock the honks are spaced on.
  const panic = new Uint8Array(FLOCKS);
  let time = 0;

  /// A goose hurries off its grazing spot: away from the cart with a honk,
  /// or back to its own spot once it is clear.
  function startWaddle(g, homeward) {
    g.state = 'waddle';
    g.homeward = homeward;
    g.pecking = false;
    g.peck = 0;
    g.vx = 0;
    g.vz = 0;
    g.airY = 0;
    if (!homeward) g.honkTimer = 0.03 + Math.random() * 0.35;
  }

  /// Lifts a goose, and with it its flock, into the air: away from the cart
  /// that rushed the flock, or at the horn, scattered a little so the flock
  /// does not fly as one bird.
  function liftOff(g, cart) {
    if (g.state === 'takeoff' || g.state === 'air') return;
    g.state = 'takeoff';
    g.timer = 0;
    g.homeward = false;
    g.pecking = false;
    g.peck = 0;
    g.flight = FLIGHT_MIN + Math.random() * (FLIGHT_MAX - FLIGHT_MIN);
    g.altitude = AIR_LOW + Math.random() * (AIR_HIGH - AIR_LOW);
    g.airSpeed = AIR_SPEED * (0.9 + Math.random() * 0.25);
    g.flySpeed = Math.max(WADDLE_SPEED, Math.hypot(g.vx, g.vz));
    g.honkTimer = 0.02 + Math.random() * 0.45;

    let dx = g.x - (cart ? cart.x : 0);
    let dz = g.z - (cart ? cart.z : 0);
    const dist = Math.hypot(dx, dz);
    if (cart && dist > 0.1) {
      dx /= dist;
      dz /= dist;
    } else {
      const a = Math.random() * PI2;
      dx = Math.sin(a);
      dz = Math.cos(a);
    }
    const a = Math.random() * PI2;
    dx = dx * 0.75 + Math.cos(a) * 0.45;
    dz = dz * 0.75 + Math.sin(a) * 0.45;
    const length = Math.hypot(dx, dz) || 1;
    g.flyX = dx / length;
    g.flyZ = dz / length;
  }

  /// Turns a flying goose towards its way across the course, and back in over
  /// the fairway when it nears the edge of it.
  function steerFlight(dt, g) {
    let dx = g.flyX;
    let dz = g.flyZ;
    const edgeX = bounds.x - BOUNDS_MARGIN;
    const edgeZ = bounds.z - BOUNDS_MARGIN;
    if (Math.abs(g.x + dx * 5) > edgeX || Math.abs(g.z + dz * 5) > edgeZ) {
      const toX = -g.x;
      const toZ = -g.z;
      const d = Math.hypot(toX, toZ) || 1;
      dx = dx * 0.35 + (toX / d) * 0.65;
      dz = dz * 0.35 + (toZ / d) * 0.65;
      const n = Math.hypot(dx, dz) || 1;
      dx /= n;
      dz /= n;
    }
    const want = Math.atan2(dx, dz);
    g.yaw += angleDelta(want, g.yaw) * (1 - Math.exp(-dt * 2.2));
  }

  function moveFlight(dt, g) {
    const edgeX = bounds.x - AIR_MARGIN;
    const edgeZ = bounds.z - AIR_MARGIN;
    g.x = clamp(g.x + Math.sin(g.yaw) * g.flySpeed * dt, -edgeX, edgeX);
    g.z = clamp(g.z + Math.cos(g.yaw) * g.flySpeed * dt, -edgeZ, edgeZ);
  }

  /// One goose's frame: grazing and pecking, waddling off or home, up into
  /// the air, across the course and back down onto the grass again.
  function updateGoose(dt, g, cart) {
    const flying = g.state === 'takeoff' || g.state === 'air' || g.state === 'land';
    g.fold += ((flying ? 1 : 0) - g.fold) * (1 - Math.exp(-dt * 11));
    if (flying) g.flapPhase += dt * FLAP_RATE;

    if (g.honkTimer > 0) {
      g.honkTimer -= dt;
      if (g.honkTimer <= 0) honk(g.honkPitch);
    }

    if (g.state === 'graze') {
      g.x = g.hx;
      g.z = g.hz;
      g.yaw = g.homeYaw + Math.sin(time * 0.35 + g.phase) * 0.5;
      if (g.pecking) {
        g.peckTimer -= dt;
        if (g.peckTimer <= 0) {
          g.pecking = false;
          g.grazeTimer = 0.7 + Math.random() * 2.8;
        }
      } else {
        g.grazeTimer -= dt;
        if (g.grazeTimer <= 0) {
          g.pecking = true;
          g.peckTimer = PECK_TIME;
        }
      }
      g.peck += ((g.pecking ? 1 : 0) - g.peck) * (1 - Math.exp(-dt * 9));
      if (g.near) startWaddle(g, false);
      return;
    }

    if (g.state === 'waddle') {
      let goalX = 0;
      let goalZ = 0;
      const dx = cart ? g.x - cart.x : 1;
      const dz = cart ? g.z - cart.z : 0;
      const dist = Math.hypot(dx, dz);
      if (!g.homeward) {
        // Away from the cart, until it is far enough off to turn for home.
        // A cart right on top of it has no side to run from, so it darts
        // off on the side it was already facing.
        if (!cart || dist > CLEAR_RADIUS) {
          g.homeward = true;
        } else if (dist > 0.05) {
          goalX = dx / dist;
          goalZ = dz / dist;
        } else {
          goalX = Math.sin(g.phase);
          goalZ = Math.cos(g.phase);
        }
      }
      if (g.homeward) {
        const hx = g.hx - g.x;
        const hz = g.hz - g.z;
        const toHome = Math.hypot(hx, hz);
        if (toHome < 0.3) {
          g.state = 'graze';
          g.x = g.hx;
          g.z = g.hz;
          g.vx = 0;
          g.vz = 0;
          g.legPhase = 0;
          g.homeward = false;
          g.grazeTimer = 0.6 + Math.random() * 2.4;
          return;
        }
        goalX = hx / toHome;
        goalZ = hz / toHome;
      }
      // A pond in the way: it waddles round the water rather than into it.
      if (inPond(layout, g.x + g.vx * dt * 4, g.z + g.vz * dt * 4)) {
        const turn = aroundPond(layout, g.x, g.z, goalX, goalZ);
        if (turn) {
          goalX = turn.x;
          goalZ = turn.z;
        }
      }
      const k = 1 - Math.exp(-dt * 5);
      g.vx += (goalX * WADDLE_SPEED - g.vx) * k;
      g.vz += (goalZ * WADDLE_SPEED - g.vz) * k;
      const nx = g.x + g.vx * dt;
      const nz = g.z + g.vz * dt;
      if (inPond(layout, nx, nz)) {
        g.vx = 0;
        g.vz = 0;
      } else {
        g.x = clamp(nx, -(bounds.x - 4), bounds.x - 4);
        g.z = clamp(nz, -(bounds.z - 4), bounds.z - 4);
      }
      const speedNow = Math.hypot(g.vx, g.vz);
      if (speedNow > 0.2) {
        const want = Math.atan2(g.vx, g.vz);
        g.yaw += angleDelta(want, g.yaw) * (1 - Math.exp(-dt * 8));
      }
      g.legPhase += dt * speedNow * 5.2;
      return;
    }

    if (g.state === 'takeoff') {
      g.timer += dt;
      g.airY = Math.min(g.altitude, g.airY + RISE_SPEED * dt * (1 - g.airY / (g.altitude + 1)));
      g.flySpeed += (g.airSpeed - g.flySpeed) * (1 - Math.exp(-dt * 2.5));
      steerFlight(dt, g);
      moveFlight(dt, g);
      if (g.airY >= g.altitude - 0.25) {
        g.state = 'air';
        g.timer = 0;
      }
      return;
    }

    if (g.state === 'air') {
      g.timer += dt;
      g.airY = g.altitude + Math.sin(time * 1.7 + g.phase) * 0.3;
      g.flySpeed += (g.airSpeed - g.flySpeed) * (1 - Math.exp(-dt * 2));
      steerFlight(dt, g);
      moveFlight(dt, g);
      if (g.timer >= g.flight) {
        g.state = 'land';
        g.timer = 0;
      }
      return;
    }

    // Coming back down: slowing as it settles, and down on the grass it walks
    // home to its own grazing spot.
    g.airY -= LAND_SPEED * dt;
    g.flySpeed += (g.airSpeed * 0.4 - g.flySpeed) * (1 - Math.exp(-dt * 3));
    steerFlight(dt, g);
    moveFlight(dt, g);
    if (g.airY <= 0) {
      g.airY = 0;
      const spot = outOfPonds(layout, g.x, g.z);
      g.x = clamp(spot.x, -(bounds.x - 4), bounds.x - 4);
      g.z = clamp(spot.z, -(bounds.z - 4), bounds.z - 4);
      g.vx = 0;
      g.vz = 0;
      startWaddle(g, true);
    }
  }

  return {
    group,
    // Every goose and where it stands, for the wildlife guide to read when
    // the cart drives close by one.
    geese,

    /// The horn: every flock within earshot takes off into the air together,
    /// flapping up and away across the course. `cart` is { x, z, speed }.
    scare(cart) {
      if (!cart) return;
      for (const centre of centres) {
        const dx = centre.x - cart.x;
        const dz = centre.z - cart.z;
        if (dx * dx + dz * dz > HORN_REACH * HORN_REACH) continue;
        for (const g of geese) if (g.flock === centre.flock) liftOff(g, cart);
      }
    },

    /// One frame for every goose: the cart close by sets a goose waddling
    /// off, the cart charging into a flock sends the whole flock up, and one
    /// run into bursts its feathers. `cart` is { x, z, heading, speed }.
    /// Returns where the cart struck a goose this frame, or null: the race
    /// reads it to feel the light jolt.
    update(dt, cart) {
      time += dt;
      panic.fill(0);
      const cartSpeed = cart ? Math.abs(cart.speed ?? 0) : 0;

      for (const g of geese) {
        g.near = false;
        if (!cart) continue;
        const onGround = g.state === 'graze' || g.state === 'waddle';
        if (!onGround) continue;
        const dx = g.x - cart.x;
        const dz = g.z - cart.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= WADDLE_RADIUS * WADDLE_RADIUS) g.near = true;
        if (cartSpeed >= CHARGE_SPEED && d2 <= CHARGE_RADIUS * CHARGE_RADIUS) {
          panic[g.flock] = 1;
        }
      }
      // The whole flock takes off at once when the cart charges in.
      for (let f = 0; f < FLOCKS; f++) {
        if (!panic[f]) continue;
        for (const g of geese) if (g.flock === f) liftOff(g, cart);
      }

      let struck = null;
      for (let i = 0; i < geese.length; i++) {
        const g = geese[i];
        updateGoose(dt, g, cart);
        if (cart && !struck) {
          const onGround = g.state === 'graze' || g.state === 'waddle';
          if (onGround && cartSpeed >= HIT_MIN_SPEED) {
            const dx = g.x - cart.x;
            const dz = g.z - cart.z;
            if (dx * dx + dz * dz <= HIT_RADIUS * HIT_RADIUS) {
              struck = { x: g.x, y: layout.heightAt(g.x, g.z) + 0.35, z: g.z };
              burst(struck.x, struck.y, struck.z);
              // The goose's own flock takes off at the knock, all together.
              for (const other of geese) {
                if (other.flock === g.flock) liftOff(other, cart);
              }
            }
          }
        }
        poseGoose(g, i);
      }
      flush();
      updateFeathers(dt);
      return struck;
    },

    /// Back to their grazing spots, the whole flock on the grass and every
    /// feather gone: a fresh race starts from here.
    reset() {
      for (let i = 0; i < geese.length; i++) {
        const g = geese[i];
        g.x = g.hx;
        g.z = g.hz;
        g.airY = 0;
        g.vx = 0;
        g.vz = 0;
        g.yaw = g.homeYaw;
        g.state = 'graze';
        g.homeward = false;
        g.timer = 0;
        g.pecking = false;
        g.peck = 0;
        g.peckTimer = 0;
        g.grazeTimer = 0.6 + ((i * 37) % 100) / 100 * 2.5;
        g.honkTimer = 0;
        g.fold = 0;
        g.flight = 0;
        g.flySpeed = 0;
        g.legPhase = 0;
        g.flapPhase = (i * 53) % 100 / 100 * PI2;
        g.near = false;
        poseGoose(g, i);
      }
      featherLife.fill(0);
      for (let i = 0; i < FEATHER_COUNT; i++) featherPositions[i * 3 + 1] = -999;
      featherAttr.needsUpdate = true;
      flush();
    },

    dispose() {
      root.remove(group);
      root.remove(feathers);
      for (const geometry of [
        bodyGeometry, neckGeometry, headGeometry, beakGeometry,
        wingGeometry, wingLeftGeometry, legGeometry, featherGeometry
      ]) geometry.dispose();
      for (const material of [bodyMat, neckMat, beakMat, wingMat, legMat]) material.dispose();
      feathers.material.dispose();
    }
  };
}

// The sheep: two small flocks grazing the rough beside the cart path on
// every course. A sheep grazes with its head down in the field beside the
// path, and every so often one of them wanders up onto the cart path, walks
// along it for a while, then turns back to its grazing spot in the field.
//
// They are scared of the cart: the cart coming within a few metres of one
// sends it running away from it, legs pumping, until the cart is well past
// and it can turn for home. One the cart runs into is thrown off its feet —
// over onto its side in the air and down onto the grass — and lies there a
// moment before it gets up and trots home. The race reads where the cart
// struck a sheep and gives the cart a light jolt for it: it is no crash.
//
// Every sheep is six instanced meshes — its woolly body, the tuft on its
// brow, its dark head, its two ears, its four legs and its tail — so the
// flock costs very few draw calls, and every matrix is rewritten in place
// each frame without allocating.

import * as THREE from 'three';
import { TRACK_HALF_WIDTH } from './course/layout.js';

const FLOCKS = 2;
const PER_FLOCK = 4;
const COUNT = FLOCKS * PER_FLOCK; // 8 sheep in two small flocks

// Where the flocks graze: a loose cluster in the open rough beside the
// path, clear of the hazards and the woods.
const FLOCK_AT = [0.16, 0.62]; // path fractions of the two fields
const FLOCK_SIDE = [1, -1]; // the side of the path each field lies on
const FLOCK_OFFSET = 4.8; // m off the mown corridor the field's centre lies
const CLUSTER_NEAR = 0.8; // m from the flock's centre, the nearest graze
const CLUSTER_FAR = 2.6; // m, the furthest

// The grazing: a spell on the grass, the head dipped to the turf and lifted
// again, and then a wander out to the road — or another spell of grazing.
const GRAZE_MIN = 12; // s grazing before a sheep heads for the road
const GRAZE_MAX = 30;
const PECK_TIME = 1.0; // s one crop of the grass takes to dip and rise
const GRAZE_HEAD = 0.62; // rad the nose dips to the grass

// The wander: out to the cart path, along it, and back to the field.
const WALK_SPEED = 1.5; // m/s across the grass
const ROAD_SPEED = 0.85; // m/s along the cart path
const ROAD_TIME_MIN = 4; // s it walks along the road
const ROAD_TIME_MAX = 10;
const ROAD_SIDE = 1.6; // m either side of the path's centre line it keeps to
const ROAD_ALONG = 14; // samples along the path its way onto it may lie
const ARRIVE = 0.35; // m within which it has reached its spot

// The cart: near, it sends a sheep running away at a trot; past again, the
// sheep turns for home. Running into one throws it off its feet.
const FLEE_RADIUS = 14; // m: a sheep this near the cart runs from it
const CALM_RADIUS = 22; // m: beyond this a running sheep turns for home
const RUN_SPEED = 5.4; // m/s a sheep running from the cart goes
const HIT_RADIUS = 1.9; // m: the cart strikes a sheep
const HIT_MIN_SPEED = 0.8; // m/s: a cart standing by a sheep is no hit

// The knock: the sheep is tossed up and away, tumbling over onto its side,
// harder the faster the cart was going, and lies there a moment.
const THROW_GRAVITY = 22; // m/s² pulls a thrown sheep back down
const THROW_LIFT = 3.4; // m/s up it is thrown at the least
const THROW_LIFT_SPEED = 0.38; // m/s more up for every m/s the cart was going
const THROW_PUSH = 2.6; // m/s away it is thrown at the least
const THROW_PUSH_SPEED = 0.32; // m/s more away for every m/s the cart went
const THROW_SPIN = 4.2; // rad/s it tumbles over at the least
const THROW_SPIN_SPEED = 0.3; // rad/s more for every m/s the cart went
const DOWN_TIME = 0.9; // s it lies on its side before getting up
const LIE_ANGLE = 1.35; // rad it lies over on its side
const GET_UP = 7; // how quickly it comes back onto its feet

// The sheep itself, in metres, in its own space: +Z ahead of it, standing
// on the grass at its origin. The head turns on its own frame at the top of
// the neck, so one angle dips its nose to the turf or lifts it to walk on.
const HEAD_BASE = [0, 0.62, 0.34];
const HEAD_AT = [0, 0.04, 0.18];
const TUFT_AT = [0, 0.15, 0.08];
const EAR_AT = [0.15, 0.07, 0.13];
const TAIL_AT = [0, 0.6, -0.46];
// The four legs at the hips: front right, front left, rear right, rear left.
const LEGS = [
  [0.17, 0.34, 0.24],
  [-0.17, 0.34, 0.24],
  [0.17, 0.34, -0.24],
  [-0.17, 0.34, -0.24]
];
// The wool the flock comes in: cream, ivory, and a couple of darker fleeces.
const WOOL_TONES = ['#f4efe0', '#ebe3cf', '#f8f4e8', '#e2d8c0', '#d9cdb2'];

const PI2 = Math.PI * 2;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/// Mulberry32: the same sheep on every run.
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

/// A point beside a pond, heading round the water: the way round the pond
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

export function createSheep(root, layout) {
  const random = seededRandom(502813);
  const bounds = layout.bounds;
  const count = layout.count;

  // The length of one sample of the path, to turn places on the road into
  // metres.
  let length = 0;
  for (let i = 0; i < count; i++) {
    const a = layout.points[i];
    const b = layout.points[(i + 1) % count];
    length += Math.hypot(b.x - a.x, b.z - a.z);
  }
  const sampleMetres = length / count;

  // The fields' centres: one on either side of the cart path, out in the
  // rough where the grass is open.
  const centres = [];
  for (let f = 0; f < FLOCKS; f++) {
    const spot = besidePath(layout, FLOCK_AT[f], FLOCK_SIDE[f], TRACK_HALF_WIDTH + FLOCK_OFFSET);
    centres.push({ ...clearSpot(layout, spot.x, spot.z), flock: f });
  }

  const flock = [];
  for (let f = 0; f < FLOCKS; f++) {
    const centre = centres[f];
    for (let k = 0; k < PER_FLOCK; k++) {
      const angle = random() * PI2;
      const radius = Math.sqrt(random()) * (CLUSTER_FAR - CLUSTER_NEAR) + CLUSTER_NEAR;
      const spot = clearSpot(layout, centre.x + Math.cos(angle) * radius, centre.z + Math.sin(angle) * radius);
      const yaw = random() * PI2;
      flock.push({
        hx: spot.x,
        hz: spot.z,
        homeYaw: yaw,
        x: spot.x,
        z: spot.z,
        yaw,
        vx: 0,
        vz: 0,
        state: 'graze', // graze | walk | road | return | flee | thrown | down
        // Staggered, so one sheep at a time leaves the field for the road.
        timer: 4 + k * 5 + random() * 3,
        pecking: false,
        peck: 0,
        peckTimer: 0,
        grazeTimer: 0.5 + random() * 2.4,
        roadPos: 0, // its place on the path, in samples, while on the road
        roadDir: 1,
        roadSide: 0,
        roadTimer: 0,
        tx: 0,
        tz: 0,
        // The knock: how high off the ground it is, how fast it is rising,
        // the roll it tumbles through and which side it lies on.
        airY: 0,
        airVy: 0,
        roll: 0,
        rollVel: 0,
        spinYaw: 0,
        lieSide: 1,
        phase: random() * PI2,
        size: 0.9 + random() * 0.22,
        legPhase: random() * PI2,
        wool: WOOL_TONES[Math.floor(random() * WOOL_TONES.length)]
      });
    }
  }

  // The sheep, piece by piece: a woolly body, a tuft of wool over the brow,
  // a dark head with two ears, four dark legs and a stubby woolly tail.
  const bodyGeometry = new THREE.SphereGeometry(0.36, 14, 10);
  bodyGeometry.scale(0.95, 0.92, 1.3);
  bodyGeometry.translate(0, 0.56, 0);
  const tuftGeometry = new THREE.SphereGeometry(0.14, 10, 8);
  const headGeometry = new THREE.SphereGeometry(0.15, 12, 10);
  headGeometry.scale(0.88, 0.95, 1.18);
  const earGeometry = new THREE.SphereGeometry(0.075, 8, 6);
  earGeometry.scale(1.55, 0.55, 0.85);
  // The leg pivots at its hip, so one angle swings its foot fore and aft.
  const legGeometry = new THREE.CylinderGeometry(0.042, 0.052, 0.34, 6);
  legGeometry.translate(0, -0.17, 0);
  const tailGeometry = new THREE.SphereGeometry(0.11, 8, 8);

  const woolMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
  const faceMat = new THREE.MeshStandardMaterial({ color: '#3f3833', roughness: 0.8 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#2f2a26', roughness: 0.8 });

  const body = new THREE.InstancedMesh(bodyGeometry, woolMat, COUNT);
  const tuft = new THREE.InstancedMesh(tuftGeometry, woolMat, COUNT);
  const head = new THREE.InstancedMesh(headGeometry, faceMat, COUNT);
  const ears = new THREE.InstancedMesh(earGeometry, faceMat, COUNT * 2);
  const legs = new THREE.InstancedMesh(legGeometry, legMat, COUNT * 4);
  const tail = new THREE.InstancedMesh(tailGeometry, woolMat, COUNT);
  const meshes = [body, tuft, head, ears, legs, tail];
  // Moved every frame, so a bounding sphere from the geometry at the origin
  // would cull the whole flock as soon as the camera turned from it.
  for (const mesh of meshes) mesh.frustumCulled = false;

  // Each sheep's own fleece: the body, the tuft and the tail share it.
  const woolColor = new THREE.Color();
  for (let i = 0; i < flock.length; i++) {
    woolColor.set(flock[i].wool);
    body.setColorAt(i, woolColor);
    tuft.setColorAt(i, woolColor);
    tail.setColorAt(i, woolColor);
  }
  for (const mesh of [body, tuft, tail]) {
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  const group = new THREE.Group();
  group.add(...meshes);
  root.add(group);

  // The scratch objects the matrices are built from, made once.
  const dummy = new THREE.Object3D();
  // The roll tumbles the sheep about its own nose, so the yaw comes first.
  dummy.rotation.order = 'YXZ';
  const one = new THREE.Vector3(1, 1, 1);
  const xAxis = new THREE.Vector3(1, 0, 0);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);
  const headBase = new THREE.Vector3(...HEAD_BASE);
  const tailAt = new THREE.Vector3(...TAIL_AT);
  const headLocal = new THREE.Matrix4().makeTranslation(...HEAD_AT);
  const tuftLocal = new THREE.Matrix4().makeTranslation(...TUFT_AT);
  const headQuat = new THREE.Quaternion();
  const swingQuat = new THREE.Quaternion();
  const tailQuat = new THREE.Quaternion();
  const earQuat = new THREE.Quaternion();
  const legQuat = new THREE.Quaternion();
  const limbMatrix = new THREE.Matrix4();
  const nbMatrix = new THREE.Matrix4();
  const partMatrix = new THREE.Matrix4();
  const earPos = new THREE.Vector3();
  const earMatrix = new THREE.Matrix4();
  const legPos = new THREE.Vector3();
  const legMatrix = new THREE.Matrix4();
  const roadPoint = { x: 0, z: 0, tx: 0, tz: 0, nx: 0, nz: 0 };

  /// The cart path at a fraction of a sample `along`: its point, the way
  /// along it and the normal beside it. Written into `out`.
  function readPath(along, out) {
    const wrapped = ((along % count) + count) % count;
    const i = Math.floor(wrapped) % count;
    const j = (i + 1) % count;
    const f = wrapped - Math.floor(wrapped);
    const a = layout.points[i];
    const b = layout.points[j];
    const t = layout.tangents[i];
    const n = layout.normals[i];
    out.x = a.x + (b.x - a.x) * f;
    out.z = a.z + (b.z - a.z) * f;
    out.tx = t.x;
    out.tz = t.z;
    out.nx = n.x;
    out.nz = n.z;
    return out;
  }

  /// Places one sheep's pieces for the frame: the body rocking as it walks
  /// or tumbling over when tossed, the head dipped to crop the grass or
  /// carried up as it runs, the ears held out to either side and the legs
  /// stepping in diagonal pairs or kicking in the air.
  function poseSheep(g, i) {
    const ground = layout.heightAt(g.x, g.z);
    const moving = Math.hypot(g.vx, g.vz);
    const walking = g.state === 'walk' || g.state === 'road' || g.state === 'return' || g.state === 'flee';
    const pace = walking && moving > 0.15 ? 1 : 0;
    const kicked = g.state === 'thrown' ? 1 : 0;
    const bob = pace ? Math.abs(Math.sin(g.legPhase)) * 0.025 : 0;
    const dip = g.state === 'graze' ? g.peck * GRAZE_HEAD : 0;
    // Grazing, the head sways a little as it crops the turf.
    const sway = dip * Math.sin(time * 1.3 + g.phase) * 0.25;
    // Over on its side the body's middle is lifted, so no part of it sinks
    // into the grass as it lies there.
    const lieLift = Math.abs(Math.sin(g.roll)) * 0.3;

    dummy.position.set(g.x, ground + g.airY + lieLift + bob, g.z);
    dummy.rotation.set(0, g.yaw, g.roll);
    dummy.scale.setScalar(g.size);
    dummy.updateMatrix();
    body.setMatrixAt(i, dummy.matrix);

    // The tail flicks as it walks, and hangs still while it grazes or lies.
    tailQuat.setFromAxisAngle(xAxis, Math.sin(time * 2.2 + g.phase) * 0.2 * (pace ? 1 : 0.35) - 0.25);
    limbMatrix.compose(tailAt, tailQuat, one);
    partMatrix.multiplyMatrices(dummy.matrix, limbMatrix);
    tail.setMatrixAt(i, partMatrix);

    // The head on its own frame at the top of the neck: one angle dips the
    // nose to the grass and lifts it again to run on.
    headQuat.setFromAxisAngle(xAxis, dip + (pace ? 0.12 : 0));
    swingQuat.setFromAxisAngle(yAxis, sway);
    headQuat.multiply(swingQuat);
    nbMatrix.compose(headBase, headQuat, one);
    limbMatrix.multiplyMatrices(dummy.matrix, nbMatrix);
    partMatrix.multiplyMatrices(limbMatrix, headLocal);
    head.setMatrixAt(i, partMatrix);
    partMatrix.multiplyMatrices(limbMatrix, tuftLocal);
    tuft.setMatrixAt(i, partMatrix);

    // The ears, held out to either side of the head.
    for (let side = 0; side < 2; side++) {
      const s = side === 0 ? 1 : -1;
      earQuat.setFromAxisAngle(zAxis, -s * 0.5);
      earPos.set(EAR_AT[0] * s, EAR_AT[1], EAR_AT[2]);
      earMatrix.compose(earPos, earQuat, one);
      partMatrix.multiplyMatrices(limbMatrix, earMatrix);
      ears.setMatrixAt(i * 2 + side, partMatrix);
    }

    // The legs: diagonal pairs stepping together as it runs, and kicking
    // every which way while it is in the air.
    for (let k = 0; k < 4; k++) {
      const leg = LEGS[k];
      const pair = k === 0 || k === 3 ? 1 : -1;
      const stride = pace
        ? Math.sin(g.legPhase) * 0.42 * pair
        : kicked
          ? Math.sin(g.legPhase + (pair > 0 ? 0 : Math.PI)) * 0.85
          : 0;
      legQuat.setFromAxisAngle(xAxis, stride);
      legPos.set(leg[0], leg[1], leg[2]);
      legMatrix.compose(legPos, legQuat, one);
      partMatrix.multiplyMatrices(dummy.matrix, legMatrix);
      legs.setMatrixAt(i * 4 + k, partMatrix);
    }
  }

  function flush() {
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  let time = 0;

  /// Walks a sheep across the grass towards (goalX, goalZ) at `speed`,
  /// turning round any pond in the way and keeping inside the course's edge.
  function walkToward(g, goalX, goalZ, speed, dt) {
    if (inPond(layout, g.x + g.vx * dt * 4, g.z + g.vz * dt * 4)) {
      const turn = aroundPond(layout, g.x, g.z, goalX, goalZ);
      if (turn) {
        goalX = turn.x;
        goalZ = turn.z;
      }
    }
    const k = 1 - Math.exp(-dt * 5);
    g.vx += (goalX * speed - g.vx) * k;
    g.vz += (goalZ * speed - g.vz) * k;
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
    if (speedNow > 0.15) {
      const want = Math.atan2(g.vx, g.vz);
      g.yaw += angleDelta(want, g.yaw) * (1 - Math.exp(-dt * 7));
    }
    g.legPhase += dt * speedNow * 5.2;
  }

  /// Sends a sheep off to the road: a spot on the cart path a little way
  /// along it from the point nearest the sheep, and the way it will walk
  /// round the loop while it is on the road.
  function headForRoad(g) {
    const near = layout.nearest(g.x, g.z);
    const shift = random() < 0.5 ? -1 : 1;
    const along = shift * (1 + Math.floor(random() * ROAD_ALONG));
    g.roadPos = (((near.index + along) % count) + count) % count;
    g.roadDir = random() < 0.5 ? 1 : -1;
    g.roadTimer = ROAD_TIME_MIN + random() * (ROAD_TIME_MAX - ROAD_TIME_MIN);
    g.roadSide = (random() < 0.5 ? -1 : 1) * (0.3 + random() * (ROAD_SIDE - 0.3));
    readPath(g.roadPos, roadPoint);
    g.tx = roadPoint.x + roadPoint.nx * g.roadSide;
    g.tz = roadPoint.z + roadPoint.nz * g.roadSide;
    g.state = 'walk';
    g.pecking = false;
    g.peck = 0;
  }

  /// Throws a sheep the cart ran into: up and away, on ahead of the cart
  /// and off to the side it is on, tumbling over onto its side — harder
  /// the faster the cart was going. Returns where it was struck, so the
  /// scene can give the cart its light jolt there.
  function knock(g, cart) {
    let ax = g.x - cart.x;
    let az = g.z - cart.z;
    const d = Math.hypot(ax, az);
    if (d > 0.05) {
      ax /= d;
      az /= d;
    } else {
      ax = Math.sin(g.yaw);
      az = Math.cos(g.yaw);
    }
    const speed = Math.abs(cart.speed ?? 0);
    const fx = Math.sin(cart.heading ?? g.yaw);
    const fz = Math.cos(cart.heading ?? g.yaw);
    let dx = fx * 0.85 + ax * 0.55;
    let dz = fz * 0.85 + az * 0.55;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;

    const push = THROW_PUSH + speed * THROW_PUSH_SPEED;
    g.vx = dx * push;
    g.vz = dz * push;
    g.airY = 0.01;
    g.airVy = Math.min(9, THROW_LIFT + speed * THROW_LIFT_SPEED);
    g.lieSide = random() < 0.5 ? -1 : 1;
    g.rollVel = g.lieSide * (THROW_SPIN + speed * THROW_SPIN_SPEED);
    g.spinYaw = (random() - 0.5) * 2.4;
    g.state = 'thrown';
    g.pecking = false;
    g.peck = 0;
    return { x: g.x, y: layout.heightAt(g.x, g.z) + 0.4, z: g.z };
  }

  /// One sheep's frame: grazing in the field, walking up onto the road,
  /// along it, back to its grazing spot, running from the cart, or thrown
  /// through the air and lying on the grass before it gets up.
  function updateSheep(dt, g, cart) {
    if (g.state === 'thrown') {
      // Tossed through the air: gravity pulls it back down while it flies
      // on and tumbles over, its legs kicking.
      g.airVy -= THROW_GRAVITY * dt;
      g.airY += g.airVy * dt;
      const drag = Math.exp(-dt * 1.1);
      g.vx *= drag;
      g.vz *= drag;
      g.x = clamp(g.x + g.vx * dt, -(bounds.x - 4), bounds.x - 4);
      g.z = clamp(g.z + g.vz * dt, -(bounds.z - 4), bounds.z - 4);
      g.roll += g.rollVel * dt;
      g.yaw += g.spinYaw * dt;
      g.legPhase += dt * 18;
      if (g.airY <= 0 && g.airVy < 0) {
        g.airY = 0;
        g.airVy = 0;
        g.vx = 0;
        g.vz = 0;
        g.rollVel = 0;
        g.state = 'down';
        g.timer = DOWN_TIME;
      }
      return;
    }

    if (g.state === 'down') {
      // Lying on its side on the grass, catching its breath before it
      // gets back up and makes for home.
      g.timer -= dt;
      g.roll += (g.lieSide * LIE_ANGLE - g.roll) * (1 - Math.exp(-dt * 10));
      if (g.timer <= 0) {
        g.state = 'return';
        g.vx = 0;
        g.vz = 0;
      }
      return;
    }

    // Back on its feet: a sheep that was thrown settles upright again.
    g.roll += (0 - g.roll) * (1 - Math.exp(-dt * GET_UP));
    if (Math.abs(g.roll) < 0.01) g.roll = 0;

    if (g.state === 'graze') {
      g.x = g.hx;
      g.z = g.hz;
      g.vx = 0;
      g.vz = 0;
      g.yaw = g.homeYaw + Math.sin(time * 0.3 + g.phase) * 0.45;
      if (g.pecking) {
        g.peckTimer -= dt;
        if (g.peckTimer <= 0) {
          g.pecking = false;
          g.grazeTimer = 0.6 + Math.random() * 2.6;
        }
      } else {
        g.grazeTimer -= dt;
        if (g.grazeTimer <= 0) {
          g.pecking = true;
          g.peckTimer = PECK_TIME;
        }
      }
      g.peck += ((g.pecking ? 1 : 0) - g.peck) * (1 - Math.exp(-dt * 8));
      g.timer -= dt;
      if (g.timer <= 0) headForRoad(g);
      return;
    }

    if (g.state === 'flee') {
      // Running from the cart: away from it until it is well past, and then
      // it turns for home.
      let dx = g.x - (cart ? cart.x : 0);
      let dz = g.z - (cart ? cart.z : 0);
      const dist = Math.hypot(dx, dz);
      if (!cart || dist > CALM_RADIUS) {
        g.state = 'return';
        g.vx = 0;
        g.vz = 0;
        return;
      }
      if (dist > 0.05) {
        dx /= dist;
        dz /= dist;
      } else {
        dx = Math.sin(g.phase);
        dz = Math.cos(g.phase);
      }
      g.peck += (0 - g.peck) * (1 - Math.exp(-dt * 8));
      walkToward(g, dx, dz, RUN_SPEED, dt);
      return;
    }

    if (g.state === 'walk') {
      const dx = g.tx - g.x;
      const dz = g.tz - g.z;
      const dist = Math.hypot(dx, dz);
      if (dist < ARRIVE) {
        // On the road: it walks along the path from here.
        g.x = g.tx;
        g.z = g.tz;
        g.vx = 0;
        g.vz = 0;
        g.state = 'road';
        g.timer = g.roadTimer;
        return;
      }
      walkToward(g, dx / dist, dz / dist, WALK_SPEED, dt);
      return;
    }

    if (g.state === 'road') {
      g.timer -= dt;
      g.roadPos += (g.roadDir * ROAD_SPEED * dt) / sampleMetres;
      readPath(g.roadPos, roadPoint);
      g.x = roadPoint.x + roadPoint.nx * g.roadSide;
      g.z = roadPoint.z + roadPoint.nz * g.roadSide;
      const want = Math.atan2(g.roadDir * roadPoint.tx, g.roadDir * roadPoint.tz);
      g.yaw += angleDelta(want, g.yaw) * (1 - Math.exp(-dt * 5));
      g.legPhase += dt * ROAD_SPEED * 5.6;
      if (g.timer <= 0) {
        // Done with the road: back to its grazing spot in the field.
        g.state = 'return';
        g.vx = 0;
        g.vz = 0;
      }
      return;
    }

    // Heading home to its grazing spot in the field.
    const dx = g.hx - g.x;
    const dz = g.hz - g.z;
    const dist = Math.hypot(dx, dz);
    if (dist < ARRIVE) {
      g.x = g.hx;
      g.z = g.hz;
      g.vx = 0;
      g.vz = 0;
      g.yaw = g.homeYaw;
      g.state = 'graze';
      g.timer = GRAZE_MIN + Math.random() * (GRAZE_MAX - GRAZE_MIN);
      g.pecking = false;
      g.peck = 0;
      g.grazeTimer = 0.5 + Math.random() * 2.2;
      return;
    }
    walkToward(g, dx / dist, dz / dist, WALK_SPEED, dt);
  }

  return {
    group,
    // Every sheep and where it stands, for the wildlife guide to read when
    // the cart drives close by one.
    flock,

    /// One frame for every sheep: the cart near one sends it running away,
    /// the cart running into one throws it off its feet and the race feels
    /// that knock, and every sheep grazes in the field or wanders onto the
    /// road by its own clock. `cart` is { x, z, heading, speed }. Returns
    /// where the cart struck a sheep this frame, or null.
    update(dt, cart) {
      time += dt;
      const cartSpeed = cart ? Math.abs(cart.speed ?? 0) : 0;
      let struck = null;
      for (let i = 0; i < flock.length; i++) {
        const g = flock[i];
        if (cart) {
          const dx = g.x - cart.x;
          const dz = g.z - cart.z;
          const d2 = dx * dx + dz * dz;
          const grounded = g.state !== 'thrown' && g.state !== 'down';
          if (grounded && !struck && cartSpeed >= HIT_MIN_SPEED && d2 <= HIT_RADIUS * HIT_RADIUS) {
            struck = knock(g, cart);
          } else if (grounded && g.state !== 'flee' && d2 <= FLEE_RADIUS * FLEE_RADIUS) {
            // Scared of the cart: it turns and runs from it at once.
            g.state = 'flee';
            g.pecking = false;
            g.peck = 0;
            g.vx = 0;
            g.vz = 0;
          }
        }
        updateSheep(dt, g, cart);
        poseSheep(g, i);
      }
      flush();
      return struck;
    },

    /// Back to their grazing spots in the field, every sheep on its four
    /// feet on the grass: a fresh race starts from here.
    reset() {
      for (let i = 0; i < flock.length; i++) {
        const g = flock[i];
        g.x = g.hx;
        g.z = g.hz;
        g.vx = 0;
        g.vz = 0;
        g.yaw = g.homeYaw;
        g.state = 'graze';
        g.timer = 4 + (i % PER_FLOCK) * 5 + ((i * 37) % 100) / 100 * 3;
        g.pecking = false;
        g.peck = 0;
        g.peckTimer = 0;
        g.grazeTimer = 0.5 + ((i * 53) % 100) / 100 * 2.2;
        g.airY = 0;
        g.airVy = 0;
        g.roll = 0;
        g.rollVel = 0;
        g.spinYaw = 0;
        g.lieSide = 1;
        g.legPhase = 0;
        poseSheep(g, i);
      }
      flush();
    },

    dispose() {
      root.remove(group);
      for (const geometry of [
        bodyGeometry, tuftGeometry, headGeometry, earGeometry, legGeometry, tailGeometry
      ]) geometry.dispose();
      for (const material of [woolMat, faceMat, legMat]) material.dispose();
    }
  };
}

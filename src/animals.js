// The animals that live on the course beside the race: rabbits in the rough,
// herons fishing at the banks of the ponds and pheasants pecking in the long
// grass. Like the rest of the course's wildlife none of them is part of the
// race — no collider, no rival, no place in the results — they are only there
// to be seen, and they hold when the race does.
//
// A rabbit hops about the rough near its home, nibbling in the grass between
// hops, and bolts away in long leaps when the cart comes near or the horn
// sounds. A heron stands at the water's edge watching for fish and every so
// often jabbing its bill down at them, and lifts off with slow wingbeats to
// wheel round its pond when the cart disturbs it, gliding back down to its
// bank once the cart has gone. A pheasant pecks in the grass and bursts up out
// of it in a whirr of wings when the cart comes too close, flying low across
// the course to settle on the grass again.
//
// Every animal is a few instanced meshes — the parts that do not move against
// each other are merged into one geometry, so each kind costs a handful of
// draw calls — and every matrix is rewritten in place each frame without
// allocating. Every height is read from the layout's ground, so nothing floats
// over a hollow or sinks into a hill.

import * as THREE from 'three';
import { TRACK_HALF_WIDTH } from './course/layout.js';
import { whoosh } from './sfx.js';

const PI2 = Math.PI * 2;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// The rabbits: two in the rough at each of three places along the path. A
// rabbit hops a short way from where it sits, nibbles, and hops again, never
// straying far from its own patch of grass. The cart coming near, or the horn,
// sends it bolting away in a zigzag of long leaps.
const RABBIT_SPOTS = [0.3, 0.52, 0.86]; // path fractions of the rough they live in
const RABBIT_SIDES = [1, -1, 1]; // the side of the path each patch lies on
const RABBIT_PER_SPOT = 2;
const RABBIT_COUNT = RABBIT_SPOTS.length * RABBIT_PER_SPOT; // six rabbits
const RABBIT_OFFSET = 7.0; // m off the mown corridor a patch's centre lies
const RABBIT_CLUSTER = 2.2; // m from the centre one may stray when placed
const RABBIT_HOME = 3.4; // m from home it wanders no further when at rest
const RABBIT_COATS = ['#8a6a4a', '#7b5d41', '#9c7d59', '#6d5642', '#b09677', '#5f4c3a'];
const RABBIT_HOP_MIN = 0.5; // m one hop at a wander carries it
const RABBIT_HOP_MAX = 0.85;
const RABBIT_HOP_TIME = 0.26; // s one hop takes
const RABBIT_HOP_RISE = 0.24; // m at the top of a hop
const RABBIT_REST_MIN = 1.1; // s nibbling where it sits before the next hop
const RABBIT_REST_MAX = 3.4;
const RABBIT_FLEE_RADIUS = 9.5; // m: the cart this near sends a rabbit bolting
const RABBIT_BOLT_HOP = 1.25; // m one bolting hop carries it
const RABBIT_BOLT_HOP_TIME = 0.17; // s one bolting hop takes
const RABBIT_BOLT_RISE = 0.32; // m at the top of a bolting hop
const RABBIT_BOLT_TIME = 2.4; // s at most it keeps bolting
const RABBIT_HORN_REACH = 34; // m: a rabbit this near the horn bolts

// The herons: one standing at the bank of each pond, at most two ponds' worth.
// It fishes from the water's edge until the cart comes near or the horn
// sounds, then climbs off the bank and wheels round its pond before gliding
// back down to the same spot.
const MAX_HERONS = 2; // one at each of the first two ponds
const HERON_BANK = 2.7; // m out from the water's own rim it stands at
const HERON_ALERT = 11; // m: a cart moving this near puts it up
const HERON_HORN_REACH = 42; // m: a heron this near the horn hears it
const HERON_CIRCLE = 3.4; // m wider than its standing spot it wheels round the pond
const HERON_RISE = 4.4; // m/s up as it lifts off
const HERON_RISE_TIME = 1.3; // s it takes to climb to its height
const HERON_ALT = 5.6; // m over the ground it wheels at
const HERON_AIR_SPEED = 6.8; // m/s round the pond
const HERON_FLIGHT_MIN = 2.8; // s it wheels before gliding back down
const HERON_FLIGHT_MAX = 4.6;
const HERON_GLIDE_SPEED = 5.2; // m/s back to its bank
const HERON_FLAP_RATE = 11; // rad/s of the slow wing beat
const HERON_WING_BEAT = 0.78; // rad the wings beat through
const HERON_LEG_TUCK = 1.15; // rad its legs trail back in the air
const HERON_FOLD_RATE = 6; // how quickly the wings open and close
const HERON_JAB_TIME = 0.5; // s one jab of its bill takes
const HERON_JAB_EVERY_MIN = 3.5; // s standing between jabs at the least
const HERON_JAB_EVERY_MAX = 8;

// The pheasants: two in the rough at each of two places along the path. A
// pheasant pecks in the grass and turns where it stands, and bursts up out of
// it when the cart comes too close or the horn sounds, flying low and fast
// across the course to land on the grass again some way off.
const PHEASANT_SPOTS = [0.44, 0.78]; // path fractions of the rough they live in
const PHEASANT_SIDES = [-1, 1];
const PHEASANT_PER_SPOT = 2;
const PHEASANT_COUNT = PHEASANT_SPOTS.length * PHEASANT_PER_SPOT; // four pheasants
const PHEASANT_OFFSET = 7.4; // m off the mown corridor a patch's centre lies
const PHEASANT_CLUSTER = 2.4; // m from the centre one may stray when placed
const PHEASANT_COATS = ['#9c4f22', '#8d4520', '#a85c2a', '#7e3d1c'];
const PHEASANT_FLUSH = 8.5; // m: a cart moving this near flushes one
const PHEASANT_HORN_REACH = 36; // m: a pheasant this near the horn hears it
const PHEASANT_FLUSH_TIME = 0.55; // s the first steep burst off the grass takes
const PHEASANT_RISE = 4.4; // m/s up as it bursts out
const PHEASANT_AWAY = 5.6; // m/s off across the course as it bursts out
const PHEASANT_AIR_SPEED = 7.2; // m/s once it is flying level
const PHEASANT_ALT = 3.6; // m over the ground at the most it climbs
const PHEASANT_FLIGHT_MIN = 2.2; // s it flies before coming down
const PHEASANT_FLIGHT_MAX = 3.2;
const PHEASANT_LAND_SPEED = 4.6; // m/s down as it comes in to land
const PHEASANT_FLAP_RATE = 22; // rad/s: the wings whirr
const PHEASANT_WING_BEAT = 0.82; // rad the wings beat through
const PHEASANT_LEG_TUCK = 1.2; // rad its legs trail back in the air
const PHEASANT_TURN_MIN = 2.4; // s pecking before it turns to peck elsewhere
const PHEASANT_TURN_MAX = 5;
const PHEASANT_EDGE = 10; // m inside the course's edge it keeps off
const PHEASANT_TURN_RATE = 2.2; // rad/s it turns back in over the course
const WING_SOUND_GAP = 0.35; // s between two bursts of wings

/// Mulberry32: the same animals on every course and every run.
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

/// Whether (x, z) lies over a pond, or within `margin` metres of its rim.
function inPond(layout, x, z, margin) {
  for (const hazard of layout.hazards) {
    if (hazard.type !== 'pond') continue;
    const dx = x - hazard.x;
    const dz = z - hazard.z;
    const reach = hazard.r + margin;
    if (dx * dx + dz * dz < reach * reach) return true;
  }
  return false;
}

/// A spot on the grass pushed clear of every hazard and inside the bounds.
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

/// A geometry moved into place for merging: scaled, rotated, then translated.
function placed(geometry, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const moved = geometry.clone();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
  moved.applyMatrix4(m);
  return moved;
}

/// One geometry from several placed parts: only their positions and normals
/// go into the merged buffer, as the materials wear no map, and the parts are
/// freed once they are in it.
function mergedGeometry(parts) {
  const flat = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  let total = 0;
  for (const part of flat) total += part.attributes.position.count;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  let offset = 0;
  for (const part of flat) {
    positions.set(part.attributes.position.array, offset * 3);
    normals.set(part.attributes.normal.array, offset * 3);
    offset += part.attributes.position.count;
  }
  for (const part of flat) {
    if (!parts.includes(part)) part.dispose();
  }
  for (const part of parts) part.dispose();
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

export function createAnimals(root, layout) {
  const random = seededRandom(319477);
  const bounds = layout.bounds;
  const group = new THREE.Group();
  root.add(group);

  const color = new THREE.Color();
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  // The frame a moving part is placed in, and the matrices the parts are
  // composed into: the animal's own matrix, and one limb's or one neck's.
  const frame = new THREE.Object3D();
  frame.rotation.order = 'YXZ';
  const billMat = new THREE.Matrix4();
  const partMat = new THREE.Matrix4();
  let time = 0;
  let wingSoundCooldown = 0;

  const meshes = [];
  function addInstanced(geometry, material, capacity) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    // Moved every frame, so a bounding sphere from the geometry at the origin
    // would cull the whole kind as soon as the camera turned from it.
    mesh.frustumCulled = false;
    group.add(mesh);
    meshes.push(mesh);
    return mesh;
  }

  /// Writes one moving part of an animal in slot `i` at (x, y, z) in the
  /// frame `parent` — the animal itself, or a limb's own frame — and leaves
  /// its matrix in `partMat` for a part that rides on it.
  function setPart(mesh, i, parent, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    frame.position.set(x, y, z);
    frame.rotation.set(rx, ry, rz);
    frame.scale.set(sx, sy, sz);
    frame.updateMatrix();
    partMat.multiplyMatrices(parent, frame.matrix);
    mesh.setMatrixAt(i, partMat);
  }

  // ---- The rabbits --------------------------------------------------------
  const rabbitBaseBody = new THREE.SphereGeometry(0.16, 10, 8);
  const rabbitBaseHead = new THREE.SphereGeometry(0.095, 10, 8);
  const rabbitBaseEar = new THREE.ConeGeometry(0.034, 0.25, 6);
  const rabbitBaseTail = new THREE.SphereGeometry(0.06, 8, 6);
  const rabbitFurGeo = mergedGeometry([
    // Body, head and the two long ears, all in the one coat of fur.
    placed(rabbitBaseBody, 0, 0.17, -0.02, 0, 0, 0, 0.95, 0.92, 1.45),
    placed(rabbitBaseHead, 0, 0.3, 0.2, 0, 0, 0, 1, 0.95, 1.1),
    placed(rabbitBaseEar, 0.05, 0.45, 0.15, -0.22, 0, -0.16),
    placed(rabbitBaseEar, -0.05, 0.45, 0.15, -0.22, 0, 0.16)
  ]);
  const rabbitTailGeo = placed(rabbitBaseTail, 0, 0.21, -0.24, 0, 0, 0, 1, 1, 0.9);
  rabbitBaseTail.dispose();

  const rabbitFurMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
  const rabbitTailMat = new THREE.MeshStandardMaterial({ color: '#f3eee2', roughness: 0.9 });
  const rabbitFur = addInstanced(rabbitFurGeo, rabbitFurMat, RABBIT_COUNT);
  const rabbitTail = addInstanced(rabbitTailGeo, rabbitTailMat, RABBIT_COUNT);

  const rabbits = [];
  for (let s = 0; s < RABBIT_SPOTS.length; s++) {
    const beside = besidePath(layout, RABBIT_SPOTS[s], RABBIT_SIDES[s], TRACK_HALF_WIDTH + RABBIT_OFFSET);
    const centre = clearSpot(layout, beside.x, beside.z);
    for (let k = 0; k < RABBIT_PER_SPOT; k++) {
      const angle = random() * PI2;
      const radius = 0.6 + random() * RABBIT_CLUSTER;
      const spot = clearSpot(layout, centre.x + Math.cos(angle) * radius, centre.z + Math.sin(angle) * radius);
      rabbits.push({
        hx: spot.x,
        hz: spot.z,
        x: spot.x,
        z: spot.z,
        yaw: random() * PI2,
        state: 'rest', // rest | hop
        mode: 'wander', // wander | bolt
        timer: 0.4 + random() * 2.6,
        hops: 0,
        hopT: 0,
        hopDur: RABBIT_HOP_TIME,
        hopRise: RABBIT_HOP_RISE,
        fromX: spot.x,
        fromZ: spot.z,
        toX: spot.x,
        toZ: spot.z,
        flee: 0,
        boltPending: false,
        zigzag: random() < 0.5 ? 1 : -1,
        phase: random() * PI2,
        size: 0.7 + random() * 0.16
      });
    }
  }
  rabbits.forEach((rabbit, i) => {
    rabbitFur.setColorAt(i, color.set(RABBIT_COATS[i % RABBIT_COATS.length]));
  });
  rabbitFur.instanceColor.needsUpdate = true;

  /// One hop of a rabbit: the way it goes — off from the cart in a zigzag when
  /// it bolts, or toward home or at random when it wanders — and how long and
  /// how high the hop is. A hop that would end over a pond or off the course
  /// is turned aside.
  function hopRabbit(rabbit, cart, bolt) {
    let dir;
    if (bolt && cart) {
      dir = Math.atan2(rabbit.x - cart.x, rabbit.z - cart.z) + rabbit.zigzag * 0.42;
      rabbit.zigzag = -rabbit.zigzag;
    } else {
      const homeX = rabbit.hx - rabbit.x;
      const homeZ = rabbit.hz - rabbit.z;
      if (homeX * homeX + homeZ * homeZ > RABBIT_HOME * RABBIT_HOME) {
        dir = Math.atan2(homeX, homeZ) + (random() - 0.5) * 0.9;
      } else {
        dir = random() * PI2;
      }
    }
    const length = bolt
      ? RABBIT_BOLT_HOP * (0.9 + random() * 0.2)
      : RABBIT_HOP_MIN + random() * (RABBIT_HOP_MAX - RABBIT_HOP_MIN);
    const edgeX = bounds.x - 6;
    const edgeZ = bounds.z - 6;
    let toX = rabbit.x + Math.sin(dir) * length;
    let toZ = rabbit.z + Math.cos(dir) * length;
    for (let tries = 0; tries < 4; tries++) {
      if (!inPond(layout, toX, toZ, 0.8) && Math.abs(toX) <= edgeX && Math.abs(toZ) <= edgeZ) break;
      dir += 0.7;
      toX = rabbit.x + Math.sin(dir) * length;
      toZ = rabbit.z + Math.cos(dir) * length;
    }
    rabbit.mode = bolt ? 'bolt' : 'wander';
    rabbit.state = 'hop';
    rabbit.hopT = 0;
    rabbit.hopDur = bolt ? RABBIT_BOLT_HOP_TIME : RABBIT_HOP_TIME;
    rabbit.hopRise = bolt ? RABBIT_BOLT_RISE : RABBIT_HOP_RISE;
    rabbit.fromX = rabbit.x;
    rabbit.fromZ = rabbit.z;
    rabbit.toX = clamp(toX, -edgeX, edgeX);
    rabbit.toZ = clamp(toZ, -edgeZ, edgeZ);
  }

  /// Bolts: away from the cart in long leaps for as long as the cart is near
  /// or its fright runs out.
  function boltRabbit(rabbit, cart) {
    rabbit.flee = RABBIT_BOLT_TIME;
    rabbit.boltPending = false;
    hopRabbit(rabbit, cart, true);
  }

  /// One rabbit's frame: nibbling where it sits, hopping its short wander, or
  /// bolting from the cart. `i` is its slot in the instanced meshes.
  function updateRabbit(rabbit, i, dt, cart) {
    rabbit.flee = Math.max(0, rabbit.flee - dt);
    let hopY = 0;
    let pitch = 0;

    if (rabbit.state === 'rest') {
      // It sits in the grass and nibbles its head down, looking about between
      // bites, and every so often hops off to another spot.
      rabbit.timer -= dt;
      if (cart) {
        const dx = rabbit.x - cart.x;
        const dz = rabbit.z - cart.z;
        if (dx * dx + dz * dz <= RABBIT_FLEE_RADIUS * RABBIT_FLEE_RADIUS) boltRabbit(rabbit, cart);
      }
      if (rabbit.state === 'rest' && rabbit.timer <= 0) {
        rabbit.hops = 1 + Math.floor(random() * 2);
        hopRabbit(rabbit, null, false);
      }
    }

    if (rabbit.state === 'hop') {
      rabbit.hopT += dt;
      const t = Math.min(1, rabbit.hopT / rabbit.hopDur);
      rabbit.x = rabbit.fromX + (rabbit.toX - rabbit.fromX) * t;
      rabbit.z = rabbit.fromZ + (rabbit.toZ - rabbit.fromZ) * t;
      hopY = Math.sin(t * Math.PI) * rabbit.hopRise;
      const lean = rabbit.mode === 'bolt' ? 0.5 : 0.34;
      pitch = -Math.cos(t * Math.PI) * lean;
      const moveYaw = Math.atan2(rabbit.toX - rabbit.fromX, rabbit.toZ - rabbit.fromZ);
      rabbit.yaw += angleDelta(moveYaw, rabbit.yaw) * (1 - Math.exp(-dt * 16));
      if (t >= 1) {
        rabbit.hopT = 0;
        rabbit.x = rabbit.toX;
        rabbit.z = rabbit.toZ;
        if (rabbit.flee > 0 && cart) {
          hopRabbit(rabbit, cart, true);
        } else if (rabbit.boltPending && rabbit.flee > 0) {
          hopRabbit(rabbit, null, true);
        } else if (rabbit.mode === 'wander' && rabbit.hops > 1) {
          rabbit.hops -= 1;
          hopRabbit(rabbit, null, false);
        } else {
          rabbit.state = 'rest';
          rabbit.mode = 'wander';
          rabbit.boltPending = false;
          rabbit.hops = 0;
          rabbit.timer = RABBIT_REST_MIN + random() * (RABBIT_REST_MAX - RABBIT_REST_MIN);
        }
      }
    } else {
      // At rest: nibbling the grass, its head dipping down and up again.
      const dip = Math.max(0, Math.sin(time * 1.3 + rabbit.phase) - 0.5) / 0.5;
      pitch += dip * 0.3;
      rabbit.yaw += Math.sin(time * 0.6 + rabbit.phase) * 0.05 * dt;
    }

    const ground = layout.heightAt(rabbit.x, rabbit.z);
    dummy.position.set(rabbit.x, ground + hopY, rabbit.z);
    dummy.rotation.set(pitch, rabbit.yaw, 0);
    dummy.scale.setScalar(rabbit.size);
    dummy.updateMatrix();
    rabbitFur.setMatrixAt(i, dummy.matrix);
    rabbitTail.setMatrixAt(i, dummy.matrix);
  }

  // ---- The herons ---------------------------------------------------------
  const heronBaseBody = new THREE.SphereGeometry(0.2, 12, 8);
  const heronBaseTail = new THREE.BoxGeometry(0.17, 0.045, 0.24);
  const heronBaseFold = new THREE.BoxGeometry(0.055, 0.2, 0.42);
  const heronBodyGeo = mergedGeometry([
    // Its body, tail and the wings folded along its flanks while it stands.
    placed(heronBaseBody, 0, 0.72, 0, 0, 0, 0, 0.72, 0.62, 1.35),
    placed(heronBaseTail, 0, 0.67, -0.33, -0.18, 0, 0),
    placed(heronBaseFold, 0.125, 0.74, -0.03, 0, 0, 0.12),
    placed(heronBaseFold, -0.125, 0.74, -0.03, 0, 0, -0.12)
  ]);
  heronBaseFold.dispose();

  // Neck and head in one piece, pivoting at the breast, with a slim crest
  // trailing off the back of the head.
  const heronBaseNeck = new THREE.CylinderGeometry(0.036, 0.05, 0.44, 8);
  heronBaseNeck.translate(0, 0.22, 0);
  const heronBaseHead = new THREE.SphereGeometry(0.075, 10, 8);
  const heronBaseCrest = new THREE.BoxGeometry(0.022, 0.15, 0.03);
  const heronNeckGeo = mergedGeometry([
    heronBaseNeck,
    placed(heronBaseHead, 0, 0.46, 0.03, 0, 0, 0, 0.9, 0.92, 1.2),
    placed(heronBaseCrest, 0, 0.5, -0.06, -0.95, 0, 0)
  ]);

  // Its bill: a long dagger held out ahead of its head, its base at the
  // origin and its point along +Z.
  const heronBaseBill = new THREE.ConeGeometry(0.03, 0.26, 6);
  heronBaseBill.rotateX(Math.PI / 2);
  heronBaseBill.translate(0, 0, 0.13);
  const heronBillGeo = heronBaseBill;

  // Its legs: two thin stilts hanging from the hip they pivot at in the air.
  const heronBaseLeg = new THREE.CylinderGeometry(0.014, 0.019, 0.62, 6);
  heronBaseLeg.translate(0, -0.31, 0);
  const heronLegsGeo = mergedGeometry([
    placed(heronBaseLeg, 0.055, 0, 0),
    placed(heronBaseLeg, -0.055, 0, 0)
  ]);
  heronBaseLeg.dispose();

  // Its wings, out from the shoulders: folded out of sight on the bank and
  // spread and beating in the air.
  const heronBaseWing = new THREE.BoxGeometry(0.78, 0.03, 0.34);
  const heronWingRGeo = heronBaseWing.clone().translate(0.39, 0, 0.05);
  const heronWingLGeo = heronBaseWing.clone().translate(-0.39, 0, 0.05);
  heronBaseWing.dispose();

  const heronGreyMat = new THREE.MeshStandardMaterial({ color: '#8b98a5', roughness: 0.85 });
  const heronWingMat = new THREE.MeshStandardMaterial({ color: '#66727e', roughness: 0.85 });
  const heronBillMat = new THREE.MeshStandardMaterial({ color: '#e2a83f', roughness: 0.55 });
  const heronLegMat = new THREE.MeshStandardMaterial({ color: '#55544a', roughness: 0.75 });
  const heronBody = addInstanced(heronBodyGeo, heronGreyMat, MAX_HERONS);
  const heronNeck = addInstanced(heronNeckGeo, heronGreyMat, MAX_HERONS);
  const heronBill = addInstanced(heronBillGeo, heronBillMat, MAX_HERONS);
  const heronLegs = addInstanced(heronLegsGeo, heronLegMat, MAX_HERONS);
  const heronWingR = addInstanced(heronWingRGeo, heronWingMat, MAX_HERONS);
  const heronWingL = addInstanced(heronWingLGeo, heronWingMat, MAX_HERONS);

  const herons = [];
  for (const hazard of layout.hazards) {
    if (hazard.type !== 'pond' || herons.length >= MAX_HERONS) continue;
    const angle = random() * PI2;
    const radius = hazard.r + HERON_BANK;
    const hx = hazard.x + Math.cos(angle) * radius;
    const hz = hazard.z + Math.sin(angle) * radius;
    const homeYaw = Math.atan2(hazard.x - hx, hazard.z - hz);
    herons.push({
      pond: hazard,
      hx,
      hz,
      homeYaw,
      x: hx,
      z: hz,
      yaw: homeYaw,
      airY: 0,
      state: 'stand', // stand | rise | wheel | glide
      orbitAngle: angle,
      orbitDir: random() < 0.5 ? 1 : -1,
      orbitR0: radius,
      orbitR: radius + HERON_CIRCLE,
      riseTime: 0,
      glideFrom: 1,
      timer: 0.5 + random() * 2.5,
      flight: HERON_FLIGHT_MIN,
      jab: 0,
      phase: random() * PI2,
      flapPhase: random() * PI2,
      fold: 0,
      size: 0.78 + random() * 0.12
    });
  }
  for (let i = herons.length; i < MAX_HERONS; i++) {
    dummy.position.set(0, -999, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (const mesh of [heronBody, heronNeck, heronBill, heronLegs, heronWingR, heronWingL]) {
      mesh.setMatrixAt(i, dummy.matrix);
    }
  }

  /// Puts a heron up off its bank: the way round its pond that starts off
  /// away from the cart, and the circle it will wheel on.
  function takeOffHeron(heron, cart) {
    if (heron.state !== 'stand') return;
    const pond = heron.pond;
    heron.state = 'rise';
    heron.jab = 0;
    heron.flight = HERON_FLIGHT_MIN + random() * (HERON_FLIGHT_MAX - HERON_FLIGHT_MIN);
    heron.orbitAngle = Math.atan2(heron.z - pond.z, heron.x - pond.x);
    heron.orbitR0 = Math.hypot(heron.x - pond.x, heron.z - pond.z);
    heron.orbitR = heron.orbitR0 + HERON_CIRCLE;
    heron.riseTime = 0;
    // Both ways round the pond; take the one that starts off away from the
    // cart.
    const awayX = heron.x - (cart ? cart.x : pond.x);
    const awayZ = heron.z - (cart ? cart.z : pond.z);
    let pick = heron.orbitDir;
    let tx = -Math.sin(heron.orbitAngle) * pick;
    let tz = Math.cos(heron.orbitAngle) * pick;
    if (tx * awayX + tz * awayZ < 0) {
      pick = -pick;
      tx = -tx;
      tz = -tz;
    }
    heron.orbitDir = pick;
    heron.yaw = Math.atan2(tx, tz);
  }

  /// One heron's frame: standing at the bank and jabbing at the water, or up
  /// climbing off the bank and wheeling round its pond, or gliding back down
  /// to the spot it stood at. `i` is its slot in the instanced meshes.
  function updateHeron(heron, i, dt, cart) {
    const pond = heron.pond;
    if (heron.state === 'stand') {
      heron.fold = Math.max(0, heron.fold - dt * HERON_FOLD_RATE);
      // It watches the water, its bill jabbing down at a fish every so often.
      heron.timer -= dt;
      if (heron.jab > 0) heron.jab = Math.max(0, heron.jab - dt);
      if (heron.jab <= 0 && heron.timer <= 0) {
        heron.jab = HERON_JAB_TIME;
        heron.timer = HERON_JAB_EVERY_MIN + random() * (HERON_JAB_EVERY_MAX - HERON_JAB_EVERY_MIN);
      }
      if (cart) {
        const dx = heron.x - cart.x;
        const dz = heron.z - cart.z;
        const d2 = dx * dx + dz * dz;
        const close = d2 <= HERON_ALERT * HERON_ALERT
          && (Math.abs(cart.speed) > 1.2 || d2 <= 4.5 * 4.5);
        if (close) takeOffHeron(heron, cart);
      }
    } else {
      heron.fold = Math.min(1, heron.fold + dt * HERON_FOLD_RATE);
      heron.flapPhase += dt * HERON_FLAP_RATE;
      if (heron.state === 'rise') {
        // Off the bank and out to its circle, climbing all the while.
        heron.airY = Math.min(HERON_ALT, heron.airY + HERON_RISE * dt);
        heron.riseTime += dt;
        heron.orbitAngle += heron.orbitDir * (HERON_AIR_SPEED / heron.orbitR) * dt;
        const spread = Math.min(1, heron.riseTime / HERON_RISE_TIME);
        const radius = heron.orbitR0 + (heron.orbitR - heron.orbitR0) * spread;
        heron.x = clamp(pond.x + Math.cos(heron.orbitAngle) * radius, -bounds.x + 2, bounds.x - 2);
        heron.z = clamp(pond.z + Math.sin(heron.orbitAngle) * radius, -bounds.z + 2, bounds.z - 2);
        const yawWanted = Math.atan2(
          -Math.sin(heron.orbitAngle) * heron.orbitDir,
          Math.cos(heron.orbitAngle) * heron.orbitDir
        );
        heron.yaw += angleDelta(yawWanted, heron.yaw) * (1 - Math.exp(-dt * 6));
        if (spread >= 1 && heron.airY >= HERON_ALT) {
          heron.state = 'wheel';
          heron.timer = heron.flight;
        }
      } else if (heron.state === 'wheel') {
        // Round and round its pond, high over the water.
        heron.timer -= dt;
        heron.airY = HERON_ALT;
        heron.orbitAngle += heron.orbitDir * (HERON_AIR_SPEED / heron.orbitR) * dt;
        heron.x = clamp(pond.x + Math.cos(heron.orbitAngle) * heron.orbitR, -bounds.x + 2, bounds.x - 2);
        heron.z = clamp(pond.z + Math.sin(heron.orbitAngle) * heron.orbitR, -bounds.z + 2, bounds.z - 2);
        const yawWanted = Math.atan2(
          -Math.sin(heron.orbitAngle) * heron.orbitDir,
          Math.cos(heron.orbitAngle) * heron.orbitDir
        );
        heron.yaw += angleDelta(yawWanted, heron.yaw) * (1 - Math.exp(-dt * 7));
        if (heron.timer <= 0) {
          const gx = heron.hx - heron.x;
          const gz = heron.hz - heron.z;
          heron.glideFrom = Math.max(1, Math.hypot(gx, gz));
          heron.state = 'glide';
        }
      } else {
        // Gliding back down to its own spot on the bank, its wings closing
        // again as it settles.
        const dx = heron.hx - heron.x;
        const dz = heron.hz - heron.z;
        const d = Math.hypot(dx, dz);
        if (d <= 0.3) {
          heron.x = heron.hx;
          heron.z = heron.hz;
          heron.airY = 0;
          heron.state = 'stand';
          heron.yaw = heron.homeYaw;
          heron.timer = 1.2 + random() * 2.4;
        } else {
          const step = Math.min(d, HERON_GLIDE_SPEED * dt);
          heron.x += (dx / d) * step;
          heron.z += (dz / d) * step;
          heron.airY = HERON_ALT * Math.min(1, d / heron.glideFrom);
          const yawWanted = Math.atan2(dx, dz);
          heron.yaw += angleDelta(yawWanted, heron.yaw) * (1 - Math.exp(-dt * 6));
        }
      }
    }

    // The heron's frame: its place over the ground or its own bank, its nose
    // with the way it is going, leaning into the climb or the glide.
    const ground = layout.heightAt(heron.x, heron.z);
    let pitch = 0;
    if (heron.state === 'rise') pitch = -0.24;
    else if (heron.state === 'glide') pitch = 0.16;
    dummy.position.set(heron.x, ground + heron.airY, heron.z);
    dummy.rotation.set(pitch, heron.yaw, 0);
    dummy.scale.setScalar(heron.size);
    dummy.updateMatrix();
    heronBody.setMatrixAt(i, dummy.matrix);

    // Its neck: upright at the bank, dipping to jab at the water, and drawn
    // down over its shoulders on the wing.
    const foldN = heron.fold;
    let neckTilt = 0.24;
    if (heron.jab > 0) {
      const t = 1 - heron.jab / HERON_JAB_TIME;
      neckTilt += Math.sin(t * Math.PI) * 1.05;
    }
    neckTilt = neckTilt * (1 - foldN) - 0.35 * foldN;
    setPart(heronNeck, i, dummy.matrix, 0, 0.82, 0.2, neckTilt, 0, 0);
    // The bill rides on the neck's frame: its head tipped down toward the
    // water at the bank and held level on the wing.
    const headTilt = 0.12 * (1 - foldN) + 0.3 * foldN;
    frame.position.set(0, 0.46, 0.03);
    frame.rotation.set(headTilt, 0, 0);
    frame.scale.set(1, 1, 1);
    frame.updateMatrix();
    billMat.multiplyMatrices(partMat, frame.matrix);
    heronBill.setMatrixAt(i, billMat);

    // Its legs trail back in the air and stand under it on the bank.
    setPart(heronLegs, i, dummy.matrix, 0, 0.62, 0.02, HERON_LEG_TUCK * foldN, 0, 0);

    // Its wings: out of sight against its flanks on the bank, spread and
    // beating slow and wide in the air.
    const beat = Math.sin(heron.flapPhase) * HERON_WING_BEAT;
    const wingScale = Math.max(0.001, foldN);
    setPart(heronWingR, i, dummy.matrix, 0.1, 0.8, 0, 0, 0, beat, wingScale, 1, 1);
    setPart(heronWingL, i, dummy.matrix, -0.1, 0.8, 0, 0, 0, -beat, wingScale, 1, 1);
  }

  // ---- The pheasants ------------------------------------------------------
  const pheasantBaseBody = new THREE.SphereGeometry(0.15, 10, 8);
  const pheasantBaseTail = new THREE.ConeGeometry(0.055, 0.5, 6);
  const pheasantBaseFold = new THREE.BoxGeometry(0.05, 0.16, 0.34);
  const pheasantBodyGeo = mergedGeometry([
    // Its body and long tail, and the wings folded along its flanks.
    placed(pheasantBaseBody, 0, 0.3, 0.02, 0, 0, 0, 0.85, 0.92, 1.5),
    placed(pheasantBaseTail, 0, 0.4, -0.42, -Math.PI / 2 + 0.25, 0, 0),
    placed(pheasantBaseFold, 0.115, 0.33, -0.02, 0, 0, 0.12),
    placed(pheasantBaseFold, -0.115, 0.33, -0.02, 0, 0, -0.12)
  ]);
  pheasantBaseFold.dispose();

  // Its head on its short neck, in the cock pheasant's green.
  const pheasantBaseNeck = new THREE.CylinderGeometry(0.038, 0.05, 0.14, 6);
  pheasantBaseNeck.translate(0, 0.07, 0);
  const pheasantBaseHead = new THREE.SphereGeometry(0.055, 8, 6);
  const pheasantHeadGeo = mergedGeometry([
    placed(pheasantBaseNeck, 0, 0.4, 0.18, 0.45, 0, 0),
    placed(pheasantBaseHead, 0, 0.51, 0.235, 0, 0, 0, 1, 0.95, 1.15)
  ]);
  pheasantBaseNeck.dispose();

  const pheasantBaseLeg = new THREE.CylinderGeometry(0.013, 0.017, 0.2, 5);
  pheasantBaseLeg.translate(0, -0.1, 0);
  const pheasantLegsGeo = mergedGeometry([
    placed(pheasantBaseLeg, 0.06, 0, 0),
    placed(pheasantBaseLeg, -0.06, 0, 0)
  ]);
  pheasantBaseLeg.dispose();

  const pheasantBaseWing = new THREE.BoxGeometry(0.42, 0.026, 0.3);
  const pheasantWingRGeo = pheasantBaseWing.clone().translate(0.21, 0, 0.02);
  const pheasantWingLGeo = pheasantBaseWing.clone().translate(-0.21, 0, 0.02);
  pheasantBaseWing.dispose();

  const pheasantCoatMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
  const pheasantHeadMat = new THREE.MeshStandardMaterial({ color: '#1f5a3c', roughness: 0.6 });
  const pheasantWingMat = new THREE.MeshStandardMaterial({ color: '#7c3f1d', roughness: 0.85 });
  const pheasantLegMat = new THREE.MeshStandardMaterial({ color: '#6a5a48', roughness: 0.8 });
  const pheasantBody = addInstanced(pheasantBodyGeo, pheasantCoatMat, PHEASANT_COUNT);
  const pheasantHead = addInstanced(pheasantHeadGeo, pheasantHeadMat, PHEASANT_COUNT);
  const pheasantLegs = addInstanced(pheasantLegsGeo, pheasantLegMat, PHEASANT_COUNT);
  const pheasantWingR = addInstanced(pheasantWingRGeo, pheasantWingMat, PHEASANT_COUNT);
  const pheasantWingL = addInstanced(pheasantWingLGeo, pheasantWingMat, PHEASANT_COUNT);

  const pheasants = [];
  for (let s = 0; s < PHEASANT_SPOTS.length; s++) {
    const beside = besidePath(layout, PHEASANT_SPOTS[s], PHEASANT_SIDES[s], TRACK_HALF_WIDTH + PHEASANT_OFFSET);
    const centre = clearSpot(layout, beside.x, beside.z);
    for (let k = 0; k < PHEASANT_PER_SPOT; k++) {
      const angle = random() * PI2;
      const radius = 0.7 + random() * PHEASANT_CLUSTER;
      const spot = clearSpot(layout, centre.x + Math.cos(angle) * radius, centre.z + Math.sin(angle) * radius);
      const yaw = random() * PI2;
      pheasants.push({
        hx: spot.x,
        hz: spot.z,
        homeYaw: yaw,
        x: spot.x,
        z: spot.z,
        yaw,
        turnYaw: yaw,
        airY: 0,
        state: 'peck', // peck | flush | fly | land
        timer: 0.4 + random() * 2.4,
        flight: 0,
        drift: random() < 0.5 ? 1 : -1,
        phase: random() * PI2,
        flapPhase: random() * PI2,
        fold: 0,
        size: 0.86 + random() * 0.16
      });
    }
  }
  pheasants.forEach((p, i) => {
    pheasantBody.setColorAt(i, color.set(PHEASANT_COATS[i % PHEASANT_COATS.length]));
  });
  pheasantBody.instanceColor.needsUpdate = true;

  /// In the air, a pheasant flies the way its nose points at `speed` metres a
  /// second, turning back in over the course when it would leave it and
  /// keeping off the open water of the ponds.
  function movePheasant(p, speed, dt) {
    const edgeX = bounds.x - PHEASANT_EDGE;
    const edgeZ = bounds.z - PHEASANT_EDGE;
    let wanted = 0;
    let steering = false;
    const aheadX = p.x + Math.sin(p.yaw) * 5;
    const aheadZ = p.z + Math.cos(p.yaw) * 5;
    if (Math.abs(aheadX) > edgeX || Math.abs(aheadZ) > edgeZ) {
      // Back toward the middle of the course.
      wanted = Math.atan2(-p.x, -p.z);
      steering = true;
    } else {
      for (const hazard of layout.hazards) {
        if (hazard.type !== 'pond') continue;
        const dx = aheadX - hazard.x;
        const dz = aheadZ - hazard.z;
        const reach = hazard.r + 1.6;
        if (dx * dx + dz * dz >= reach * reach) continue;
        // Both ways round the pond; take the one its drift is already
        // turning toward.
        let tx = -dz;
        let tz = dx;
        if (tx * Math.sin(p.yaw) + tz * Math.cos(p.yaw) < 0) {
          tx = -tx;
          tz = -tz;
        }
        wanted = Math.atan2(tx, tz);
        steering = true;
        break;
      }
    }
    if (steering) {
      const delta = angleDelta(wanted, p.yaw);
      p.yaw += clamp(delta, -PHEASANT_TURN_RATE * dt, PHEASANT_TURN_RATE * dt);
    } else {
      p.yaw += p.drift * 0.14 * dt;
    }
    let nx = clamp(p.x + Math.sin(p.yaw) * speed * dt, -edgeX, edgeX);
    let nz = clamp(p.z + Math.cos(p.yaw) * speed * dt, -edgeZ, edgeZ);
    if (inPond(layout, nx, nz, 1.2)) {
      nx = p.x;
      nz = p.z;
    }
    p.x = nx;
    p.z = nz;
  }

  /// Bursts a pheasant up out of the grass, away from the cart, in a whirr of
  /// wings.
  function flushPheasant(p, cart) {
    if (p.state !== 'peck') return;
    p.state = 'flush';
    p.timer = PHEASANT_FLUSH_TIME;
    p.flapPhase = 0;
    const dx = p.x - (cart ? cart.x : p.x - 1);
    const dz = p.z - (cart ? cart.z : p.z);
    const d = Math.hypot(dx, dz);
    p.yaw = d > 0.01 ? Math.atan2(dx / d, dz / d) : p.homeYaw;
    p.drift = random() < 0.5 ? 1 : -1;
    if (wingSoundCooldown <= 0) {
      wingSoundCooldown = WING_SOUND_GAP;
      whoosh(0.085, 1.8);
    }
  }

  /// One pheasant's frame: pecking and turning in the grass, bursting up out
  /// of it, flying low across the course, and coming down to peck again.
  /// `i` is its slot in the instanced meshes.
  function updatePheasant(p, i, dt, cart) {
    if (p.state === 'peck') {
      p.timer -= dt;
      if (p.timer <= 0) {
        p.turnYaw = p.yaw + (random() - 0.5) * 1.8;
        p.timer = PHEASANT_TURN_MIN + random() * (PHEASANT_TURN_MAX - PHEASANT_TURN_MIN);
      }
      p.yaw += angleDelta(p.turnYaw, p.yaw) * (1 - Math.exp(-dt * 2.5));
      if (cart) {
        const dx = p.x - cart.x;
        const dz = p.z - cart.z;
        const d2 = dx * dx + dz * dz;
        const close = d2 <= PHEASANT_FLUSH * PHEASANT_FLUSH
          && (Math.abs(cart.speed) > 1.2 || d2 <= 4.2 * 4.2);
        if (close) flushPheasant(p, cart);
      }
    } else if (p.state === 'flush') {
      // The steep first burst off the grass, the wings whirring.
      p.timer -= dt;
      const burst = 1 - 0.5 * clamp(1 - p.timer / PHEASANT_FLUSH_TIME, 0, 1);
      p.airY = Math.min(PHEASANT_ALT, p.airY + PHEASANT_RISE * burst * dt);
      p.flapPhase += dt * PHEASANT_FLAP_RATE;
      p.fold = Math.min(1, p.fold + dt * 9);
      movePheasant(p, PHEASANT_AWAY, dt);
      if (p.timer <= 0) {
        p.state = 'fly';
        p.flight = PHEASANT_FLIGHT_MIN + random() * (PHEASANT_FLIGHT_MAX - PHEASANT_FLIGHT_MIN);
      }
    } else if (p.state === 'fly') {
      // Level and fast over the rough, easing down to its own height.
      p.flight -= dt;
      p.airY += (PHEASANT_ALT - p.airY) * (1 - Math.exp(-dt * 2.4));
      p.flapPhase += dt * PHEASANT_FLAP_RATE;
      p.fold = Math.min(1, p.fold + dt * 9);
      movePheasant(p, PHEASANT_AIR_SPEED, dt);
      if (p.flight <= 0) p.state = 'land';
    } else {
      // Down to the grass, its wings closing as it comes in.
      p.airY -= PHEASANT_LAND_SPEED * dt;
      p.flapPhase += dt * PHEASANT_FLAP_RATE;
      p.fold = Math.max(0, p.fold - dt * 4);
      movePheasant(p, PHEASANT_AIR_SPEED * 0.75, dt);
      if (p.airY <= 0) {
        p.airY = 0;
        p.fold = 0;
        p.state = 'peck';
        p.turnYaw = p.yaw;
        p.timer = PHEASANT_TURN_MIN + random() * (PHEASANT_TURN_MAX - PHEASANT_TURN_MIN);
        // A landing over a pond or at the edge of the course is pushed onto
        // the grass, the same as a grazing spot.
        const spot = clearSpot(layout, p.x, p.z);
        p.x = spot.x;
        p.z = spot.z;
      }
    }

    // The pheasant's frame: its nose down to the grass pecking, its head up
    // as it bursts out, its tail flaring as it comes in to land.
    const ground = layout.heightAt(p.x, p.z);
    let pitch = 0;
    if (p.state === 'peck') {
      pitch = (Math.max(0, Math.sin(time * 2.4 + p.phase) - 0.2) / 0.8) * 0.34;
    } else if (p.state === 'flush') {
      pitch = -0.42;
    } else if (p.state === 'land') {
      pitch = 0.2;
    }
    dummy.position.set(p.x, ground + p.airY, p.z);
    dummy.rotation.set(pitch, p.yaw, 0);
    dummy.scale.setScalar(p.size);
    dummy.updateMatrix();
    pheasantBody.setMatrixAt(i, dummy.matrix);
    pheasantHead.setMatrixAt(i, dummy.matrix);

    // Its legs trail back in the air and stand under it on the grass.
    const foldN = p.fold;
    setPart(pheasantLegs, i, dummy.matrix, 0, 0.19, 0, PHEASANT_LEG_TUCK * foldN, 0, 0);

    // Its wings, out of sight folded along its flanks on the ground and
    // whirring in the air.
    const beat = Math.sin(p.flapPhase) * PHEASANT_WING_BEAT;
    const wingScale = Math.max(0.001, foldN);
    setPart(pheasantWingR, i, dummy.matrix, 0.1, 0.38, 0.02, 0, 0, beat, wingScale, 1, 1);
    setPart(pheasantWingL, i, dummy.matrix, -0.1, 0.38, 0.02, 0, 0, -beat, wingScale, 1, 1);
  }

  return {
    group,
    rabbits,
    herons,
    pheasants,

    /// The cart's horn: rabbits within earshot bolt, herons take off and
    /// wheel round their ponds, and pheasants burst up out of the grass.
    scare(cart) {
      if (!cart) return;
      for (const rabbit of rabbits) {
        const dx = rabbit.x - cart.x;
        const dz = rabbit.z - cart.z;
        if (dx * dx + dz * dz > RABBIT_HORN_REACH * RABBIT_HORN_REACH) continue;
        rabbit.flee = RABBIT_BOLT_TIME;
        if (rabbit.state === 'rest') boltRabbit(rabbit, cart);
        else if (rabbit.mode === 'wander') rabbit.boltPending = true;
      }
      for (const heron of herons) {
        const dx = heron.x - cart.x;
        const dz = heron.z - cart.z;
        if (dx * dx + dz * dz > HERON_HORN_REACH * HERON_HORN_REACH) continue;
        takeOffHeron(heron, cart);
      }
      for (const p of pheasants) {
        const dx = p.x - cart.x;
        const dz = p.z - cart.z;
        if (dx * dx + dz * dz > PHEASANT_HORN_REACH * PHEASANT_HORN_REACH) continue;
        flushPheasant(p, cart);
      }
    },

    /// One frame of the course's animals: `cart` is the player's
    /// { x, z, speed }, or null when there is no cart to startle them.
    update(dt, cart) {
      time += dt;
      wingSoundCooldown = Math.max(0, wingSoundCooldown - dt);
      for (let i = 0; i < rabbits.length; i++) updateRabbit(rabbits[i], i, dt, cart);
      for (let i = 0; i < herons.length; i++) updateHeron(herons[i], i, dt, cart);
      for (let i = 0; i < pheasants.length; i++) updatePheasant(pheasants[i], i, dt, cart);
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },

    /// Back to the start of a fresh race: every rabbit on its own patch of
    /// grass, every heron at its bank, every pheasant pecking where it lives.
    reset() {
      for (const rabbit of rabbits) {
        rabbit.x = rabbit.hx;
        rabbit.z = rabbit.hz;
        rabbit.state = 'rest';
        rabbit.mode = 'wander';
        rabbit.flee = 0;
        rabbit.boltPending = false;
        rabbit.hops = 0;
        rabbit.hopT = 0;
        rabbit.timer = 0.5 + random() * 2.2;
      }
      for (const heron of herons) {
        heron.x = heron.hx;
        heron.z = heron.hz;
        heron.yaw = heron.homeYaw;
        heron.airY = 0;
        heron.state = 'stand';
        heron.fold = 0;
        heron.jab = 0;
        heron.timer = 1 + random() * 2.5;
      }
      for (const p of pheasants) {
        p.x = p.hx;
        p.z = p.hz;
        p.yaw = p.homeYaw;
        p.turnYaw = p.homeYaw;
        p.airY = 0;
        p.state = 'peck';
        p.fold = 0;
        p.timer = 0.4 + random() * 2.2;
      }
      wingSoundCooldown = 0;
      this.update(0, null);
    },

    dispose() {
      root.remove(group);
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
  };
}

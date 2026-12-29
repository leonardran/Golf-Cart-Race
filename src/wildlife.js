// The wildlife that goes about a course around the race: ducks paddling on
// every pond, butterflies fluttering over the fairways and the greens, and a
// buzzard wheeling high over the hills. None of it is part of the race — no
// collider, no rival, no place in the results — it is only there to be seen,
// and it holds when the race does (the pause, the cut scene, the photo finish
// and the results).
//
// Every living thing here is a handful of instanced meshes, their matrices
// rewritten in place every frame without allocating, and every height is read
// from the layout's ground, so nothing floats over a hollow or sinks into a
// hill.

import * as THREE from 'three';
import { TRACK_HALF_WIDTH } from './course/layout.js';
import { quack } from './sfx.js';

const PI2 = Math.PI * 2;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const turnTo = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// The ducks: three on every pond, floating on the water. Each paddles a slow
// circle round the open water, and turns and paddles away across it, quacking,
// when the cart comes near the bank — or when the cart's horn sounds: then it
// looks up, flutters on the spot for a breath and paddles off out of the way.
const POND_DUCKS = 3;
const MAX_DUCKS = 6; // two ponds' worth: the most any course holds
const DUCK_PACE = 0.55; // m/s, a slow paddle round the pond
const DUCK_FLEE_SPEED = 2.1; // m/s across the pond away from the cart
const DUCK_STARTLE = 11; // m: the cart this near sets it away
const DUCK_HORN_REACH = 46; // m: a duck this near the horn hears it
const DUCK_FLUTTER_TIME = 0.9; // s it looks up and flutters at the toot
const DUCK_FLEE_TIME = 1.7; // s it keeps paddling away
const DUCK_KEEP = 0.9; // m: it keeps this far inside the bank
const DUCK_TURN_RATE = 5; // how quickly it swings its nose round
const DUCK_BODIES = ['#b99f79', '#ece7da', '#7a684d'];
const DUCK_HEADS = ['#1f6e3f', '#ece7da', '#6e5a3e'];
const DUCK_BILL = '#e8a33d';

// The butterflies: a dozen fluttering each in its own loop of the air over
// the fairway, and darting off and up when the cart comes through them.
const MAX_BUTTERFLIES = 12;
const BUTTERFLY_TINTS = ['#ffd166', '#f78c6b', '#7fd6f2', '#c77dff', '#f2a1c0', '#ffb703'];
const BUTTERFLY_NEAR = 5.5; // m: the cart this near sends one darting off
const BUTTERFLY_DART = 3.2; // m/s away and up it darts
const BUTTERFLY_DART_TIME = 1.1; // s it keeps darting
const BUTTERFLY_BODY = '#3a2f24';

// The buzzards: three wheeling high over the course, wings held out on the
// air and beating slow and long, ever further apart on their ring.
const MAX_BUZZARDS = 3;
const BUZZARD_BODY = '#453729';
const BUZZARD_ALTITUDE = 24; // m over the ground, the lowest they wheel
const BUZZARD_STEP = 8; // m higher each one wheels than the one before
const BUZZARD_OMEGA = 0.16; // rad/s, the slow wheel round the course

/// Mulberry32: the same life on every course and every run.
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

export function createWildlife(root, layout) {
  const random = seededRandom(834057);
  const group = new THREE.Group();
  root.add(group);

  const color = new THREE.Color();
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  let time = 0;

  // The ducks: each its own body, head and bill, all of them floating on the
  // water and holding their size on the layout's ponds.
  const ponds = layout.hazards.filter((hazard) => hazard.type === 'pond');
  const ducks = [];
  for (const pond of ponds) {
    for (let k = 0; k < POND_DUCKS && ducks.length < MAX_DUCKS; k++) {
      const limit = Math.max(1, pond.r - DUCK_KEEP);
      const radius = limit * (0.3 + 0.2 * k);
      const angle = random() * PI2;
      ducks.push({
        pond,
        limit,
        angle,
        radius,
        dir: k % 2 === 0 ? 1 : -1,
        x: pond.x + Math.cos(angle) * radius,
        z: pond.z + Math.sin(angle) * radius,
        yaw: 0,
        fx: 1,
        fz: 0,
        flee: 0,
        flutter: 0,
        quackCooldown: 0,
        phase: random() * PI2,
        size: 0.85 + random() * 0.3
      });
    }
  }

  const duckBodyGeometry = new THREE.SphereGeometry(0.2, 12, 8);
  duckBodyGeometry.scale(0.85, 0.6, 1.5);
  duckBodyGeometry.translate(0, 0.07, 0);
  const duckHeadGeometry = new THREE.SphereGeometry(0.1, 10, 8);
  duckHeadGeometry.scale(0.95, 1.05, 0.95);
  duckHeadGeometry.translate(0, 0.3, 0.28);
  const duckBillGeometry = new THREE.BoxGeometry(0.085, 0.03, 0.15);
  duckBillGeometry.translate(0, 0.27, 0.43);

  const duckBodyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
  const duckHeadMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 });
  const duckBillMat = new THREE.MeshStandardMaterial({ color: DUCK_BILL, roughness: 0.5 });
  const duckBody = new THREE.InstancedMesh(duckBodyGeometry, duckBodyMat, MAX_DUCKS);
  const duckHead = new THREE.InstancedMesh(duckHeadGeometry, duckHeadMat, MAX_DUCKS);
  const duckBill = new THREE.InstancedMesh(duckBillGeometry, duckBillMat, MAX_DUCKS);
  const duckMeshes = [duckBody, duckHead, duckBill];
  for (const mesh of duckMeshes) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // The butterflies: each its two wings and a slim body, the wings in their
  // own bright colours, fluttering flat out across the air.
  const butterflies = [];
  for (let i = 0; i < MAX_BUTTERFLIES; i++) {
    const index = Math.floor(((i + 0.5) * layout.count) / MAX_BUTTERFLIES) % layout.count;
    const p = layout.points[index];
    const n = layout.normals[index];
    const side = i % 2 === 0 ? 1 : -1;
    const offset = TRACK_HALF_WIDTH + 2.5 + random() * 10;
    butterflies.push({
      hx: p.x + n.x * side * offset,
      hz: p.z + n.z * side * offset,
      phase: random() * PI2,
      speed: 0.5 + random() * 0.45, // rad/s the flutter's loop turns at
      rx: 1.4 + random() * 2.2,
      rz: 1.2 + random() * 1.9,
      height: 0.7 + random() * 1.1,
      size: 0.8 + random() * 0.35,
      ox: 0,
      oz: 0,
      oy: 0,
      flee: 0,
      fx: 0,
      fz: 0
    });
  }

  const wingGeometry = new THREE.BoxGeometry(0.24, 0.012, 0.17);
  const wingRightGeometry = wingGeometry.clone().translate(0.12, 0, 0);
  const wingLeftGeometry = wingGeometry.clone().translate(-0.12, 0, 0);
  wingGeometry.dispose();
  const butterflyBodyGeometry = new THREE.CylinderGeometry(0.02, 0.024, 0.16, 6);
  butterflyBodyGeometry.rotateX(Math.PI / 2);

  const wingMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
  const wingRight = new THREE.InstancedMesh(wingRightGeometry, wingMat, MAX_BUTTERFLIES);
  const wingLeft = new THREE.InstancedMesh(wingLeftGeometry, wingMat, MAX_BUTTERFLIES);
  const butterflyBody = new THREE.InstancedMesh(
    butterflyBodyGeometry,
    new THREE.MeshStandardMaterial({ color: BUTTERFLY_BODY, roughness: 0.7 }),
    MAX_BUTTERFLIES
  );
  const butterflyMeshes = [wingRight, wingLeft, butterflyBody];
  for (const mesh of butterflyMeshes) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  butterflies.forEach((butterfly, i) => {
    color.set(BUTTERFLY_TINTS[i % BUTTERFLY_TINTS.length]);
    wingRight.setColorAt(i, color);
    wingLeft.setColorAt(i, color);
  });

  // The buzzards: each its body, tail and two wings, wheeling a ring of the
  // sky over the course, out as far as the course is wide.
  const buzzards = [];
  const reach = Math.max(layout.bounds.x, layout.bounds.z);
  for (let i = 0; i < MAX_BUZZARDS; i++) {
    buzzards.push({
      cx: 0,
      cz: 0,
      radius: reach * (0.48 + 0.13 * i) + random() * 8,
      altitude: BUZZARD_ALTITUDE + i * BUZZARD_STEP + random() * 4,
      omega: (BUZZARD_OMEGA - 0.03 * i) * (i % 2 === 0 ? 1 : -1),
      phase: random() * PI2,
      size: 0.95 + i * 0.14 + random() * 0.1
    });
  }

  const buzzardBodyGeometry = new THREE.SphereGeometry(0.22, 10, 8);
  buzzardBodyGeometry.scale(0.8, 0.62, 1.75);
  const buzzardWingGeometry = new THREE.BoxGeometry(1.5, 0.035, 0.46);
  const buzzardWingLeftGeometry = buzzardWingGeometry.clone().translate(-0.75, 0, 0);
  const buzzardWingRightGeometry = buzzardWingGeometry.clone().translate(0.75, 0, 0);
  buzzardWingGeometry.dispose();
  const buzzardTailGeometry = new THREE.BoxGeometry(0.44, 0.03, 0.5);
  buzzardTailGeometry.translate(0, 0, -0.56);

  const buzzardMat = new THREE.MeshStandardMaterial({
    color: BUZZARD_BODY,
    roughness: 0.85,
    flatShading: true
  });
  const buzzardBody = new THREE.InstancedMesh(buzzardBodyGeometry, buzzardMat, MAX_BUZZARDS);
  const buzzardTail = new THREE.InstancedMesh(buzzardTailGeometry, buzzardMat, MAX_BUZZARDS);
  const buzzardWingRight = new THREE.InstancedMesh(buzzardWingRightGeometry, buzzardMat, MAX_BUZZARDS);
  const buzzardWingLeft = new THREE.InstancedMesh(buzzardWingLeftGeometry, buzzardMat, MAX_BUZZARDS);
  const buzzardMeshes = [buzzardBody, buzzardTail, buzzardWingRight, buzzardWingLeft];
  for (const mesh of buzzardMeshes) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  function hideDuck(i) {
    dummy.position.set(0, -999, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (const mesh of duckMeshes) mesh.setMatrixAt(i, dummy.matrix);
  }
  for (let i = ducks.length; i < MAX_DUCKS; i++) hideDuck(i);
  ducks.forEach((duck, i) => {
    duckBody.setColorAt(i, color.set(DUCK_BODIES[i % DUCK_BODIES.length]));
    duckHead.setColorAt(i, color.set(DUCK_HEADS[i % DUCK_HEADS.length]));
  });
  for (const mesh of duckMeshes) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /// One duck's frame: it paddles its circle, or away across the pond from
  /// the cart, quacking, and keeps inside the bank all the while.
  function updateDuck(duck, i, dt, cart) {
    const pond = duck.pond;
    duck.quackCooldown = Math.max(0, duck.quackCooldown - dt);
    duck.flutter = Math.max(0, duck.flutter - dt);
    let yaw = duck.yaw;

    if (duck.flee <= 0 && cart) {
      const dx = duck.x - cart.x;
      const dz = duck.z - cart.z;
      if (dx * dx + dz * dz <= DUCK_STARTLE * DUCK_STARTLE) {
        const distance = Math.hypot(dx, dz);
        duck.fx = distance > 0.001 ? dx / distance : 1;
        duck.fz = distance > 0.001 ? dz / distance : 0;
        duck.flee = DUCK_FLEE_TIME;
        if (duck.quackCooldown <= 0) {
          duck.quackCooldown = 1.4 + Math.random() * 1.2;
          quack(0.9 + Math.random() * 0.25);
        }
      }
    }

    if (duck.flee > 0) {
      duck.flee -= dt;
      duck.x += duck.fx * DUCK_FLEE_SPEED * dt;
      duck.z += duck.fz * DUCK_FLEE_SPEED * dt;
      const offX = duck.x - pond.x;
      const offZ = duck.z - pond.z;
      const off = Math.hypot(offX, offZ);
      if (off > duck.limit) {
        duck.x = pond.x + (offX / off) * duck.limit;
        duck.z = pond.z + (offZ / off) * duck.limit;
      }
      yaw = Math.atan2(duck.fx, duck.fz);
      if (duck.flee <= 0) {
        // It settles back into its slow circle where it stopped to paddle.
        const dx = duck.x - pond.x;
        const dz = duck.z - pond.z;
        duck.angle = Math.atan2(dz, dx);
        duck.radius = clamp(Math.hypot(dx, dz), 1, duck.limit);
      }
    } else {
      duck.angle += duck.dir * (DUCK_PACE / duck.radius) * dt;
      duck.x = pond.x + Math.cos(duck.angle) * duck.radius;
      duck.z = pond.z + Math.sin(duck.angle) * duck.radius;
      yaw = Math.atan2(-Math.sin(duck.angle) * duck.dir, Math.cos(duck.angle) * duck.dir);
    }

    // Its nose swings round to the way it is going rather than snapping by.
    duck.yaw += turnTo(yaw, duck.yaw) * (1 - Math.exp(-dt * DUCK_TURN_RATE));
    const bob = Math.sin(time * 2.3 + duck.phase) * 0.016;
    // At the horn it looks up and flutters off the water for a breath.
    const flutter = duck.flutter > 0
      ? Math.sin((1 - duck.flutter / DUCK_FLUTTER_TIME) * Math.PI)
      : 0;
    dummy.position.set(duck.x, pond.y + 0.005 + bob + flutter * 0.16, duck.z);
    dummy.rotation.set(-flutter * 0.42, duck.yaw, Math.sin(time * 1.7 + duck.phase) * 0.055);
    dummy.scale.setScalar(duck.size);
    dummy.updateMatrix();
    for (const mesh of duckMeshes) mesh.setMatrixAt(i, dummy.matrix);
  }

  /// One butterfly's frame: it flutters its loop of the air, and darts off
  /// and up from the cart, the wings beating fast over all of it.
  function updateButterfly(butterfly, i, dt, cart) {
    // The darting falls away behind it, so it drifts back to its loop.
    const settle = Math.exp(-dt * 2.2);
    butterfly.ox *= settle;
    butterfly.oz *= settle;
    butterfly.oy *= Math.exp(-dt * 4);
    if (butterfly.flee > 0) butterfly.flee -= dt;

    const k1 = time * butterfly.speed + butterfly.phase;
    const k2 = time * butterfly.speed * 3.1 + butterfly.phase * 2.1;
    const k3 = time * 2.1 + butterfly.phase * 1.7;

    const flutterX = butterfly.hx + butterfly.ox;
    const flutterZ = butterfly.hz + butterfly.oz;
    let x = flutterX + Math.sin(k1) * butterfly.rx + Math.sin(k2) * butterfly.rx * 0.28;
    let z = flutterZ + Math.cos(k1) * butterfly.rz + Math.cos(k2) * butterfly.rz * 0.28;

    if (cart && butterfly.flee <= 0) {
      const dx = x - cart.x;
      const dz = z - cart.z;
      if (dx * dx + dz * dz <= BUTTERFLY_NEAR * BUTTERFLY_NEAR) {
        const distance = Math.hypot(dx, dz) || 1;
        butterfly.fx = dx / distance;
        butterfly.fz = dz / distance;
        butterfly.flee = BUTTERFLY_DART_TIME;
      }
    }
    if (butterfly.flee > 0) {
      butterfly.ox += butterfly.fx * BUTTERFLY_DART * dt;
      butterfly.oz += butterfly.fz * BUTTERFLY_DART * dt;
      butterfly.oy += BUTTERFLY_DART * 0.6 * dt;
      x = butterfly.hx + butterfly.ox + Math.sin(k1) * butterfly.rx + Math.sin(k2) * butterfly.rx * 0.28;
      z = butterfly.hz + butterfly.oz + Math.cos(k1) * butterfly.rz + Math.cos(k2) * butterfly.rz * 0.28;
    }
    const ground = layout.heightAt(x, z);
    const y = ground + butterfly.height + butterfly.oy + Math.sin(k3) * 0.28;

    // The butterfly's nose follows the way it is drifting, its pitch with the
    // way it is rising, and its wings beat fast over the lot of it.
    let vx = Math.cos(k1) * butterfly.rx * butterfly.speed
      + Math.cos(k2) * butterfly.rx * 0.28 * butterfly.speed * 3.1;
    let vz = -Math.sin(k1) * butterfly.rz * butterfly.speed
      - Math.sin(k2) * butterfly.rz * 0.28 * butterfly.speed * 3.1;
    let vy = Math.cos(k3) * 0.28 * 2.1;
    if (butterfly.flee > 0) {
      vx += butterfly.fx * BUTTERFLY_DART;
      vz += butterfly.fz * BUTTERFLY_DART;
      vy += BUTTERFLY_DART * 0.6;
    }
    const yaw = Math.atan2(vx, vz);
    const pitch = clamp(-Math.atan2(vy, Math.hypot(vx, vz)), -0.5, 0.5);
    const beat = Math.sin(time * 26 + butterfly.phase * 3) * 0.95;

    // Where the butterfly is this frame, kept for the wildlife guide to read
    // when the cart passes close by.
    butterfly.x = x;
    butterfly.z = z;
    dummy.position.set(x, y, z);
    dummy.rotation.set(pitch, yaw, 0);
    dummy.scale.setScalar(butterfly.size);
    dummy.updateMatrix();
    butterflyBody.setMatrixAt(i, dummy.matrix);
    dummy.rotation.set(pitch, yaw, beat);
    dummy.updateMatrix();
    wingRight.setMatrixAt(i, dummy.matrix);
    dummy.rotation.set(pitch, yaw, -beat);
    dummy.updateMatrix();
    wingLeft.setMatrixAt(i, dummy.matrix);
  }

  /// One buzzard's frame: it wheels round over the course, banking into the
  /// turn with its wings held out on the air and beating slow and long.
  function updateBuzzard(buzzard, i) {
    const a = buzzard.phase + time * buzzard.omega;
    const x = buzzard.cx + Math.cos(a) * buzzard.radius;
    const z = buzzard.cz + Math.sin(a) * buzzard.radius;
    // Where the buzzard is over the course this frame, kept for the wildlife
    // guide to read when the cart passes beneath it.
    buzzard.x = x;
    buzzard.z = z;
    const y = layout.heightAt(x, z) + buzzard.altitude + Math.sin(time * 0.7 + buzzard.phase) * 1.2;
    const vx = -Math.sin(a) * buzzard.radius * buzzard.omega;
    const vz = Math.cos(a) * buzzard.radius * buzzard.omega;
    const yaw = Math.atan2(vx, vz);
    const bank = Math.sign(buzzard.omega) * 0.38;
    const flap = 0.12 + Math.max(0, Math.sin(time * 1.15 + buzzard.phase)) * 0.42;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, bank);
    dummy.scale.setScalar(buzzard.size);
    dummy.updateMatrix();
    buzzardBody.setMatrixAt(i, dummy.matrix);
    buzzardTail.setMatrixAt(i, dummy.matrix);
    dummy.rotation.set(0, yaw, bank + flap);
    dummy.updateMatrix();
    buzzardWingRight.setMatrixAt(i, dummy.matrix);
    dummy.rotation.set(0, yaw, bank - flap);
    dummy.updateMatrix();
    buzzardWingLeft.setMatrixAt(i, dummy.matrix);
  }

  return {
    group,
    // The creatures themselves, where they are, for the wildlife guide to
    // read when the cart drives close by them.
    ducks,
    butterflies,
    buzzards,

    /// The cart's horn: the ducks on every pond within earshot look up and
    /// flutter on the water with a quack, then paddle away from the cart's
    /// side of the bank.
    scare(cart) {
      if (!cart) return;
      for (const duck of ducks) {
        const dx = duck.x - cart.x;
        const dz = duck.z - cart.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > DUCK_HORN_REACH * DUCK_HORN_REACH) continue;
        const distance = Math.hypot(dx, dz);
        duck.fx = distance > 0.001 ? dx / distance : 1;
        duck.fz = distance > 0.001 ? dz / distance : 0;
        duck.flee = DUCK_FLEE_TIME;
        duck.flutter = DUCK_FLUTTER_TIME;
        if (duck.quackCooldown <= 0) {
          duck.quackCooldown = 1.2 + Math.random() * 1.2;
          quack(0.9 + Math.random() * 0.25);
        }
      }
    },

    /// One frame of the course's life, `cart` the player's { x, z, speed },
    /// or null against which a duck or a butterfly is startled.
    update(dt, cart) {
      time += dt;
      for (let i = 0; i < butterflies.length; i++) {
        updateButterfly(butterflies[i], i, dt, cart);
      }
      for (const mesh of butterflyMeshes) mesh.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < ducks.length; i++) updateDuck(ducks[i], i, dt, cart);
      for (const mesh of duckMeshes) mesh.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < buzzards.length; i++) updateBuzzard(buzzards[i], i);
      for (const mesh of buzzardMeshes) mesh.instanceMatrix.needsUpdate = true;
    },

    /// Back to the start of a fresh race: the ducks paddling their ponds
    /// and the butterflies at their loops, none of them still darting off.
    reset() {
      for (const duck of ducks) {
        const pond = duck.pond;
        const angle = random() * PI2;
        duck.angle = angle;
        duck.x = pond.x + Math.cos(angle) * duck.radius;
        duck.z = pond.z + Math.sin(angle) * duck.radius;
        duck.yaw = Math.atan2(-Math.sin(angle) * duck.dir, Math.cos(angle) * duck.dir);
        duck.flee = 0;
        duck.flutter = 0;
        duck.quackCooldown = 0;
      }
      for (const butterfly of butterflies) {
        butterfly.ox = 0;
        butterfly.oz = 0;
        butterfly.oy = 0;
        butterfly.flee = 0;
      }
    },

    dispose() {
      root.remove(group);
      for (const mesh of [...duckMeshes, ...butterflyMeshes, ...buzzardMeshes]) {
        mesh.geometry.dispose();
        if (mesh.material.dispose) mesh.material.dispose();
      }
      for (const geometry of [wingLeftGeometry, wingRightGeometry, butterflyBodyGeometry,
        buzzardBodyGeometry, buzzardTailGeometry, buzzardWingRightGeometry, buzzardWingLeftGeometry]) {
        geometry.dispose();
      }
    }
  };
}

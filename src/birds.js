// The birds in the trees: a small flock roosting out of sight among the
// canopies until the cart's horn lifts it. At the beep the birds of the
// nearest trees burst out of their crowns, flutter up and away from the cart
// and fade off across the course. The whole flock is three instanced meshes —
// a body and each wing — so it costs three draw calls, and every matrix is
// rewritten in place each frame without allocating.

import * as THREE from 'three';

const MAX_BIRDS = 12;
const TREES = 4; // the nearest trees the horn empties, nearest first
const PER_TREE = 3; // birds lifted out of each of them
const REACH = 70; // m: a tree further off than this does not hear the horn
const CANOPY = 4.6; // of the tree's own scale: where its crown holds them
const RISE = 4.4; // m/s up as they leave the crown
const AWAY = 6; // m/s off, away from the cart
const SPREAD = 0.55; // m/s sideways, so the flock fans out as it lifts
const CLIMB = 1.1; // m/s the climb eases to once clear of the crowns
const FLUTTER = 0.5; // m/s of bob in the beat of the wings
const FLIGHT_MIN = 4.2; // s: the shortest a bird stays in the air
const FLIGHT_MAX = 6.2;
const FLAP_RATE = 15; // wing beats per second at first

/// Builds the flock for a course: `trees` is what buildCourse returns, the
/// trees as { x, y, z, s }.
export function createBirds(root, trees = []) {
  const bodyGeometry = new THREE.SphereGeometry(0.14, 8, 6);
  bodyGeometry.scale(0.85, 0.8, 1.9);
  const wingGeometry = new THREE.BoxGeometry(0.62, 0.03, 0.26);
  const leftWing = wingGeometry.clone().translate(-0.31, 0, 0);
  const rightWing = wingGeometry.clone().translate(0.31, 0, 0);
  wingGeometry.dispose();

  const birdMat = new THREE.MeshStandardMaterial({
    color: '#2f353d',
    roughness: 0.9,
    side: THREE.DoubleSide
  });
  const body = new THREE.InstancedMesh(bodyGeometry, birdMat, MAX_BIRDS);
  const wingL = new THREE.InstancedMesh(leftWing, birdMat, MAX_BIRDS);
  const wingR = new THREE.InstancedMesh(rightWing, birdMat, MAX_BIRDS);
  // Moved every frame, so a bounding sphere from the geometry at the origin
  // would cull the whole flock as soon as the camera turned away from it.
  body.frustumCulled = false;
  wingL.frustumCulled = false;
  wingR.frustumCulled = false;

  const group = new THREE.Group();
  group.add(body, wingL, wingR);
  root.add(group);

  // Every bird's own state, allocated once. A life of zero is a bird still
  // roosting in its tree, with its instances scaled to nothing.
  const x = new Float32Array(MAX_BIRDS);
  const y = new Float32Array(MAX_BIRDS);
  const z = new Float32Array(MAX_BIRDS);
  const vx = new Float32Array(MAX_BIRDS);
  const vy = new Float32Array(MAX_BIRDS);
  const vz = new Float32Array(MAX_BIRDS);
  const age = new Float32Array(MAX_BIRDS);
  const life = new Float32Array(MAX_BIRDS);
  const size = new Float32Array(MAX_BIRDS);
  const phase = new Float32Array(MAX_BIRDS);

  const dummy = new THREE.Object3D();
  // Yaw first, then pitch, then the beat of the wings: the wings tip up about
  // the bird's own forward line, whatever way it is flying.
  dummy.rotation.order = 'YXZ';

  function hide(i) {
    dummy.position.set(0, -999, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    body.setMatrixAt(i, dummy.matrix);
    wingL.setMatrixAt(i, dummy.matrix);
    wingR.setMatrixAt(i, dummy.matrix);
  }

  function flush() {
    body.instanceMatrix.needsUpdate = true;
    wingL.instanceMatrix.needsUpdate = true;
    wingR.instanceMatrix.needsUpdate = true;
  }

  for (let i = 0; i < MAX_BIRDS; i++) hide(i);
  flush();
  let active = false;

  return {
    group,
    // The trees the birds roost in, for the wildlife guide to read when the
    // cart drives close by one.
    trees,

    /// The horn: the birds of the nearest trees lift out of their crowns.
    /// `cart` is the player's { x, z, heading, speed }. Only trees within
    /// REACH hear it, and a bird already on the wing keeps its flight.
    scare(cart) {
      const near = [];
      for (const tree of trees) {
        const dx = tree.x - cart.x;
        const dz = tree.z - cart.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= REACH * REACH) near.push({ tree, d2 });
      }
      if (near.length === 0) return;
      near.sort((a, b) => a.d2 - b.d2);

      let slot = 0;
      const take = Math.min(TREES, near.length);
      for (let t = 0; t < take; t++) {
        const tree = near[t].tree;
        const dx = tree.x - cart.x;
        const dz = tree.z - cart.z;
        const dist = Math.hypot(dx, dz) || 1;
        const ux = dx / dist;
        const uz = dz / dist;
        // Across the line away from the cart, so the flock fans out.
        const sx = -uz;
        const sz = ux;
        const scale = tree.s ?? 1;

        for (let j = 0; j < PER_TREE; j++) {
          // A free slot: a bird already in the air is left to its flight.
          while (slot < MAX_BIRDS && life[slot] > 0) slot++;
          if (slot >= MAX_BIRDS) break;
          const i = slot++;
          const spread = (Math.random() - 0.5) * 2.2 * scale;
          x[i] = tree.x + sx * spread + ux * (Math.random() - 0.5) * 0.8 * scale;
          z[i] = tree.z + sz * spread + uz * (Math.random() - 0.5) * 0.8 * scale;
          y[i] = (tree.y ?? 0) + CANOPY * scale + (Math.random() - 0.5) * 0.6;
          const side = (Math.random() - 0.5) * 2;
          vx[i] = ux * AWAY * (0.8 + Math.random() * 0.4) + sx * side * SPREAD;
          vz[i] = uz * AWAY * (0.8 + Math.random() * 0.4) + sz * side * SPREAD;
          vy[i] = RISE * (0.8 + Math.random() * 0.4);
          age[i] = 0;
          life[i] = FLIGHT_MIN + Math.random() * (FLIGHT_MAX - FLIGHT_MIN);
          size[i] = 0.85 + Math.random() * 0.35;
          phase[i] = Math.random() * Math.PI * 2;
        }
      }
      active = true;
      flush();
    },

    update(dt) {
      if (!active) return;
      let any = false;

      for (let i = 0; i < MAX_BIRDS; i++) {
        if (life[i] <= 0) continue;
        age[i] += dt;
        if (age[i] >= life[i]) {
          life[i] = 0;
          hide(i);
          continue;
        }
        any = true;

        // The climb eases off once they are clear of the crowns; the wings
        // beat fast off the branches and a little slower as they cross the
        // course, with a bob from each beat.
        const t = age[i];
        vy[i] += (CLIMB - vy[i]) * (1 - Math.exp(-dt * 2.2));
        x[i] += vx[i] * dt;
        z[i] += vz[i] * dt;
        const bob = Math.sin(t * 17 + phase[i]) * FLUTTER;
        y[i] += (vy[i] + bob) * dt;

        const flat = Math.hypot(vx[i], vz[i]) || 0.001;
        const yaw = Math.atan2(vx[i], vz[i]);
        // The nose lifts with the climb: a positive pitch about X would tip
        // the bird's +Z forward down, so the climb takes the opposite sign.
        const pitch = -Math.atan2(vy[i] + bob * 0.5, flat);
        const beat = Math.sin(t * FLAP_RATE * (1 - 0.35 * (t / life[i])) + phase[i]) * 0.85;
        // The last half second fades them out rather than blinking away.
        const fade = Math.min(1, (life[i] - t) / 0.6);
        const s = size[i] * fade;

        dummy.position.set(x[i], y[i], z[i]);
        dummy.scale.setScalar(s);
        dummy.rotation.set(pitch, yaw, 0);
        dummy.updateMatrix();
        body.setMatrixAt(i, dummy.matrix);

        dummy.rotation.set(pitch, yaw, beat);
        dummy.updateMatrix();
        wingR.setMatrixAt(i, dummy.matrix);

        dummy.rotation.set(pitch, yaw, -beat);
        dummy.updateMatrix();
        wingL.setMatrixAt(i, dummy.matrix);
      }

      flush();
      active = any;
    },

    dispose() {
      root.remove(group);
      bodyGeometry.dispose();
      leftWing.dispose();
      rightWing.dispose();
      birdMat.dispose();
    }
  };
}

// The leaves knocked out of a tree: when the cart crashes into a trunk, the
// trunk shudders and its crown shakes, and a flurry of leaves comes loose
// into the air. The harder the knock, the harder the trunk and the crown are
// shaken and the more leaves come loose; a slow touch only rustles them.
// Every leaf flutters down, drifts with the race's wind, lies on the grass
// where it falls and fades away like the dust, while the crown settles back
// as it was.
//
// Every loose leaf is one instance of a single quad, in the autumn greens and
// golds the wind blows across the fairway (src/wind.js), and the trees are the
// course's own instanced trunks and crowns, shaken in their places each frame
// and set back exactly as they were once they settle, without allocating. On
// a windy day the same trunks and crowns sway in the hard wind around the
// camera, bending downwind and swinging further in a stronger gust.

import * as THREE from 'three';
import { LEAF_COLORS } from './wind.js';

const LEAF_COUNT = 140; // leaves that can be loose at once
const SHAKE_TIME = 0.9; // s the trunk shudders and the crown shakes
const HIT_COOLDOWN = 0.55; // s before the same tree is shaken again
const SHAKE_FULL = 8; // m/s of knock that shakes the tree all it can
const RUSTLE = 0.3; // of a shake even a slow touch gives
const TRUNK_TILT = 0.055; // rad the trunk leans at the hardest knock
const CROWN_SWAY = 0.5; // m the crown is thrown aside at the hardest knock
const CROWN_WOBBLE = 0.17; // rad the crown turns at the hardest knock
const LEAF_MIN = 3; // leaves a slow touch rustles loose
const LEAF_MAX = 24; // leaves the hardest knock brings down
const LEAF_FALL = 1.15; // m/s a leaf settles down at
const LEAF_DRIFT = 2.6; // m/s the wind carries a falling leaf
const GROUND_SLOTS = 12; // frames between ground samples, staggered across the leaves
const REST_MIN = 4; // s a leaf lies on the grass
const REST_MAX = 8;
const FADE_TIME = 0.9; // s a leaf shrinks away at the end of its rest
const PI2 = Math.PI * 2;
const SWAY_RADIUS = 70; // m from the camera: trees further off than this stay still in the wind

// Where each tree's trunk and its two crowns ride over the tree's own ground,
// as src/course/course.js builds them, and how far its crown reaches for the
// leaves that come loose.
const ROUND_LIFTS = [1.6, 4.4, 6.0];
const PINE_LIFTS = [1.5, 4.5, 6.1];
const ROUND_REACH = 2.2; // m a round tree's crown reaches from its trunk
const PINE_REACH = 1.9; // m a pine's crown reaches

export class TreeLeaves {
  /// `built` is what buildCourse returned: its trees and the woods' own
  /// instanced trunks and crowns.
  constructor(root, layout, built) {
    this.root = root;
    this.layout = layout;
    this.trees = built.trees ?? [];
    this.woods = built.woods;
    this.roundCount = this.woods.roundCount;
    this.time = 0;
    this.frame = 0;
    this.shaking = new Set();
    // The trees the wind is swaying on a windy day, and the woods' meshes,
    // listed once so the sway marks them for upload without allocating.
    this.swaying = new Set();
    this.poseMeshes = [
      this.woods.roundTrunk, this.woods.roundCanopy, this.woods.roundTop,
      this.woods.pineTrunk, this.woods.pineCanopy, this.woods.pineTip
    ];

    // The loose leaves: one instanced quad each, in the autumn greens and
    // golds, waiting out of sight until a tree is struck.
    this.leafGeometry = new THREE.PlaneGeometry(0.3, 0.18);
    this.leafMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.9,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95
    });
    this.mesh = new THREE.InstancedMesh(this.leafGeometry, this.leafMaterial, LEAF_COUNT);
    this.mesh.frustumCulled = false;
    const tint = new THREE.Color();
    for (let i = 0; i < LEAF_COUNT; i++) {
      this.mesh.setColorAt(i, tint.set(LEAF_COLORS[i % LEAF_COLORS.length]));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    this.group = new THREE.Group();
    this.group.add(this.mesh);
    root.add(this.group);

    this.leaves = [];
    for (let i = 0; i < LEAF_COUNT; i++) {
      this.leaves.push({
        on: false,
        state: 'air', // air | rest
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        ground: 0,
        phase: 0,
        spin: 0,
        yaw: 0,
        scale: 1,
        rest: 0
      });
    }
    this.cursor = 0;

    // The scratch objects the matrices are built from, made once. The leaves
    // and the crowns turn about their own upright axes first, so a leaf lies
    // flat on the grass and a crown wobbles about the trunk it rides on.
    this.matrix = new THREE.Object3D();
    this.matrix.rotation.order = 'YXZ';
    this.pose = new THREE.Object3D();
    this.pose.rotation.order = 'YXZ';
    this.hidden = new THREE.Object3D();
    this.hidden.position.set(0, -999, 0);
    this.hidden.scale.setScalar(0.0001);
    this.hidden.updateMatrix();
    for (let i = 0; i < LEAF_COUNT; i++) this.mesh.setMatrixAt(i, this.hidden.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = false;
  }

  /// The trunk and the two crowns of one tree written in place: `tiltX`,
  /// `tiltZ` lean the trunk, `swayX`, `swayY`, `swayZ` throw the crowns
  /// aside and `wobbleX`, `wobbleY` rattle them.
  poseTree(index, tiltX, tiltZ, swayX, swayY, swayZ, wobbleX, wobbleY) {
    const tree = this.trees[index];
    const pine = index >= this.roundCount;
    const lifts = pine ? PINE_LIFTS : ROUND_LIFTS;
    const woods = this.woods;
    const meshes = pine
      ? [woods.pineTrunk, woods.pineCanopy, woods.pineTip]
      : [woods.roundTrunk, woods.roundCanopy, woods.roundTop];
    const at = pine ? index - this.roundCount : index;

    // The trunk stands on its base and leans as it shudders.
    this.pose.position.set(tree.x, tree.y + lifts[0], tree.z);
    this.pose.rotation.set(tiltX, tree.r, tiltZ);
    this.pose.scale.setScalar(tree.s);
    this.pose.updateMatrix();
    meshes[0].setMatrixAt(at, this.pose.matrix);

    // The crown, and the top above it: thrown further the higher it rides.
    for (let k = 1; k < 3; k++) {
      const reach = k === 1 ? 1 : 1.35;
      this.pose.position.set(
        tree.x + swayX * reach,
        tree.y + lifts[k] + swayY * reach,
        tree.z + swayZ * reach
      );
      this.pose.rotation.set(wobbleX * reach, tree.r + wobbleY * reach, wobbleX * reach * 0.8);
      this.pose.scale.setScalar(tree.s);
      this.pose.updateMatrix();
      meshes[k].setMatrixAt(at, this.pose.matrix);
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  /// Sets one tree back exactly as the course built it, with no shudder left
  /// in it: the crown has settled back as it was.
  restTree(index) {
    this.poseTree(index, 0, 0, 0, 0, 0, 0, 0);
    const tree = this.trees[index];
    if (tree) {
      tree.shake = 0;
      tree.hitTimer = 0;
    }
    this.shaking.delete(index);
  }

  /// One leaf let go from a tree's crown, thrown out of it in any direction.
  spawnLeaf(tree, crownLift, pine) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % LEAF_COUNT;
    const leaf = this.leaves[i];
    const angle = Math.random() * PI2;
    const reach = (pine ? PINE_REACH : ROUND_REACH) * tree.s;
    const radius = Math.sqrt(Math.random()) * reach * 0.9;
    leaf.x = tree.x + Math.cos(angle) * radius;
    leaf.z = tree.z + Math.sin(angle) * radius;
    leaf.y = tree.y + crownLift + (Math.random() - 0.4) * 1.6 * tree.s;
    leaf.vx = Math.cos(angle) * (1.2 + Math.random() * 2.0);
    leaf.vz = Math.sin(angle) * (1.2 + Math.random() * 2.0);
    leaf.vy = 0.6 + Math.random() * 1.8;
    leaf.ground = this.layout.heightAt(leaf.x, leaf.z);
    leaf.phase = Math.random() * PI2;
    leaf.spin = (Math.random() * 2 - 1) * 5.5;
    leaf.yaw = Math.random() * PI2;
    leaf.scale = (0.75 + Math.random() * 0.7) * (0.85 + 0.15 * tree.s);
    leaf.rest = 0;
    leaf.state = 'air';
    leaf.on = true;
  }

  /// A tree the cart ran into, at `index` into the course's trees and by how
  /// many m/s it was knocked: the trunk shudders, the crown shakes and
  /// leaves come loose — more the harder the knock, and only a rustle from a
  /// slow touch. One shake per touch, so a cart resting against a trunk does
  /// not keep it trembling.
  hitTree(index, knock) {
    const tree = this.trees[index];
    if (!tree || !(knock > 0)) return;
    if (this.time - tree.hitLast < HIT_COOLDOWN && tree.hitTimer > 0) return;
    const pine = index >= this.roundCount;
    const strength = Math.min(1, knock / SHAKE_FULL);
    tree.hitLast = this.time;
    tree.shake = Math.min(1, RUSTLE + (1 - RUSTLE) * strength);
    tree.hitTimer = SHAKE_TIME;
    this.shaking.add(index);

    const count = Math.round(LEAF_MIN + (LEAF_MAX - LEAF_MIN) * strength);
    const crownLift = pine ? PINE_LIFTS[1] : ROUND_LIFTS[1];
    for (let k = 0; k < count; k++) this.spawnLeaf(tree, crownLift, pine);
  }

  /// One tree's shudder this frame: the trunk trembling on its base and the
  /// crown rattling, easing out until it settles back as it was.
  shakeTree(index, dt) {
    const tree = this.trees[index];
    if (!tree) {
      this.shaking.delete(index);
      return;
    }
    tree.hitTimer = Math.max(0, tree.hitTimer - dt);
    if (tree.hitTimer <= 0) {
      this.restTree(index);
      return;
    }
    const k = tree.hitTimer / SHAKE_TIME;
    const amp = tree.shake * k * k;
    const age = SHAKE_TIME - tree.hitTimer;
    const phase = tree.phase;
    const tiltX = Math.sin(age * 19 + phase) * TRUNK_TILT * amp;
    const tiltZ = Math.cos(age * 17 + phase) * TRUNK_TILT * amp * 0.8;
    const swayX = Math.sin(age * 13 + phase) * CROWN_SWAY * amp;
    const swayZ = Math.cos(age * 15 + phase) * CROWN_SWAY * amp;
    const swayY = Math.sin(age * 11 + phase * 1.3) * CROWN_SWAY * 0.35 * amp;
    const wobbleX = Math.cos(age * 14 + phase) * CROWN_WOBBLE * amp * 0.6;
    const wobbleY = Math.sin(age * 16 + phase) * CROWN_WOBBLE * amp;
    this.poseTree(index, tiltX, tiltZ, swayX, swayY, swayZ, wobbleX, wobbleY);
  }

  /// One tree bending and swaying in the hard wind of a windy day: the trunk
  /// leans downwind a touch and the crown is carried along the wind and swings
  /// about it, each tree's own phase keeping the woods from swaying in step.
  /// The surge of a stronger gust bends it further.
  swayTree(index, wind) {
    const tree = this.trees[index];
    if (!tree) return;
    const pine = index >= this.roundCount;
    const lifts = pine ? PINE_LIFTS : ROUND_LIFTS;
    const woods = this.woods;
    const trunk = pine ? woods.pineTrunk : woods.roundTrunk;
    const canopy = pine ? woods.pineCanopy : woods.roundCanopy;
    const tip = pine ? woods.pineTip : woods.roundTop;
    const at = pine ? index - this.roundCount : index;
    const t = this.time;
    const strength = Math.min(1.6, Math.max(0, wind.strength));
    const surge = wind.surge ?? 0;
    const dirX = wind.dirX;
    const dirZ = wind.dirZ;
    const s = tree.s;
    const phase = tree.phase;
    const beat = Math.sin(t * (1.35 + (index % 7) * 0.09) + phase);
    const cross = Math.cos(t * (0.9 + (index % 5) * 0.07) + phase * 1.6);
    // The crown leans downwind and swings about the lean, with a little
    // waver across the wind; a stronger gust bends it further still.
    const lean = (0.14 + 0.12 * surge) * strength * s;
    const swing = (0.2 + 0.18 * surge) * strength * s;
    const along = lean + swing * beat;
    const across = swing * 0.35 * cross;
    const swayX = dirX * along - dirZ * across;
    const swayZ = dirZ * along + dirX * across;
    const tilt = (0.018 + 0.014 * surge) * strength * beat;
    const tiltX = dirZ * tilt;
    const tiltZ = -dirX * tilt;
    const wobbleX = Math.sin(t * 2.1 + phase) * (0.02 + 0.025 * surge) * strength;
    const wobbleY = cross * (0.025 + 0.02 * surge) * strength;

    const pose = this.pose;
    pose.position.set(tree.x, tree.y + lifts[0], tree.z);
    pose.rotation.set(tiltX, tree.r, tiltZ);
    pose.scale.setScalar(s);
    pose.updateMatrix();
    trunk.setMatrixAt(at, pose.matrix);

    // The crown, and the top above it, ride the bend further the higher they sit.
    for (let k = 1; k < 3; k++) {
      const reach = k === 1 ? 1 : 1.35;
      pose.position.set(
        tree.x + swayX * reach,
        tree.y + lifts[k] + Math.abs(beat) * 0.02 * strength * s * k,
        tree.z + swayZ * reach
      );
      pose.rotation.set(wobbleX * reach, tree.r + wobbleY * reach, wobbleX * reach * 0.8);
      pose.scale.setScalar(s);
      pose.updateMatrix();
      (k === 1 ? canopy : tip).setMatrixAt(at, pose.matrix);
    }
  }

  /// Every tree near the camera sways in the wind on a windy day: the ones
  /// that drop out of range, or that are shuddering from a knock, are set
  /// back as the course built them and left to the knock's own shake.
  swayTrees(wind, eye) {
    const trees = this.trees;
    const near2 = SWAY_RADIUS * SWAY_RADIUS;
    for (let i = 0; i < trees.length; i++) {
      const tree = trees[i];
      const near = !eye || (tree.x - eye.x) * (tree.x - eye.x)
        + (tree.z - eye.z) * (tree.z - eye.z) <= near2;
      if (near && !this.shaking.has(i)) {
        this.swayTree(i, wind);
        this.swaying.add(i);
      } else if (this.swaying.has(i)) {
        this.swaying.delete(i);
        if (!this.shaking.has(i)) this.poseTree(i, 0, 0, 0, 0, 0, 0, 0);
      }
    }
    if (this.swaying.size > 0) {
      for (const mesh of this.poseMeshes) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /// Sets every tree the wind was swaying back as the course built it.
  restSway() {
    for (const index of [...this.swaying]) {
      if (!this.shaking.has(index)) this.poseTree(index, 0, 0, 0, 0, 0, 0, 0);
    }
    this.swaying.clear();
  }

  /// One frame: the trees still shuddering keep shaking, the woods sway in a
  /// windy day's wind, and every loose leaf flutters down, drifts with the
  /// wind, lies where it falls and fades away like the dust. `wind` is the
  /// race's wind (see src/wind.js) and `eye` where the camera is, so only the
  /// trees in sight are swayed.
  update(dt, wind, eye = null) {
    this.time += dt;
    this.frame++;
    if (this.shaking.size > 0) {
      for (const index of [...this.shaking]) this.shakeTree(index, dt);
    }
    if (wind && wind.windy) this.swayTrees(wind, eye);
    else if (this.swaying.size > 0) this.restSway();

    const dirX = wind ? wind.dirX : 0;
    const dirZ = wind ? wind.dirZ : 0;
    const strength = wind ? wind.strength : 0.4;
    const carry = 0.5 + strength * LEAF_DRIFT;
    let loose = false;

    for (let i = 0; i < LEAF_COUNT; i++) {
      const leaf = this.leaves[i];
      if (!leaf.on) continue;
      loose = true;

      if (leaf.state === 'air') {
        // In the air: the leaf flutters down, swaying from side to side as
        // it goes, and the race's wind carries it across the grass.
        const sway = Math.sin(this.time * 4.2 + leaf.phase);
        const damp = Math.exp(-dt * 2.2);
        leaf.vx *= damp;
        leaf.vz *= damp;
        leaf.x += (dirX * carry + leaf.vx + Math.cos(leaf.phase) * sway * 1.3) * dt;
        leaf.z += (dirZ * carry + leaf.vz + Math.sin(leaf.phase) * sway * 1.3) * dt;
        leaf.vy += (-LEAF_FALL - leaf.vy) * (1 - Math.exp(-dt * 2.5));
        leaf.y += (leaf.vy + sway * 0.45) * dt;
        if ((this.frame + i) % GROUND_SLOTS === 0 || leaf.y < leaf.ground + 0.6) {
          leaf.ground = this.layout.heightAt(leaf.x, leaf.z);
        }
        if (leaf.y <= leaf.ground + 0.03) {
          // Down on the grass: it lies where it fell for its moment, then
          // shrinks away like the dust.
          leaf.y = leaf.ground + 0.03;
          leaf.state = 'rest';
          leaf.rest = REST_MIN + Math.random() * (REST_MAX - REST_MIN);
          leaf.yaw = Math.random() * PI2;
        } else {
          this.matrix.position.set(leaf.x, leaf.y, leaf.z);
          this.matrix.rotation.set(
            this.time * leaf.spin + leaf.phase,
            leaf.phase + this.time * 1.4,
            Math.sin(this.time * 5 + leaf.phase) * 0.9
          );
          this.matrix.scale.setScalar(leaf.scale);
          this.matrix.updateMatrix();
          this.mesh.setMatrixAt(i, this.matrix.matrix);
          continue;
        }
      }

      // Lying on the grass.
      leaf.rest -= dt;
      if (leaf.rest <= 0) {
        leaf.on = false;
        this.mesh.setMatrixAt(i, this.hidden.matrix);
        continue;
      }
      const fade = Math.min(1, leaf.rest / FADE_TIME);
      this.matrix.position.set(leaf.x, leaf.y, leaf.z);
      this.matrix.rotation.set(-Math.PI / 2, leaf.yaw, 0);
      this.matrix.scale.setScalar(leaf.scale * fade);
      this.matrix.updateMatrix();
      this.mesh.setMatrixAt(i, this.matrix.matrix);
    }
    this.mesh.visible = loose;
    if (loose) this.mesh.instanceMatrix.needsUpdate = true;
  }

  /// Every tree back as it was and every loose leaf gone: a fresh race
  /// starts from here.
  reset() {
    for (const index of [...this.shaking]) this.poseTree(index, 0, 0, 0, 0, 0, 0, 0);
    this.shaking.clear();
    this.restSway();
    for (const tree of this.trees) {
      tree.shake = 0;
      tree.hitTimer = 0;
      tree.hitLast = -1;
    }
    for (let i = 0; i < LEAF_COUNT; i++) {
      this.leaves[i].on = false;
      this.mesh.setMatrixAt(i, this.hidden.matrix);
    }
    this.mesh.visible = false;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.root.remove(this.group);
    this.leafGeometry.dispose();
    this.leafMaterial.dispose();
  }
}

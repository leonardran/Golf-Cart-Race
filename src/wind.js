// The weather's wind, blowing in gusts: leaves and dust sweep across the
// fairway, the checkpoint banners and the flags rock on their poles, the pond
// ripples speed up, and a gust leans on the cart sideways at speed with a
// whoosh. Gusts are strongest in the rain and under heavy cloud, and fade to
// a gentle breeze on a calm morning.
//
// The gust is a slow swell with sharp peaks, so the fairway is calm between
// gusts and a gust rises and passes over a few seconds. Its base strength
// comes from the environment (see src/environment.js) and is kept well apart
// from the race itself: the clock, the controls and the rules never see it.
//
// On a windy day the wind blows hard all race — the flags stream straight out
// downwind instead of swinging on their poles, the leaves and dust whip across
// the fairways and the woods sway — and now and then a stronger gust scuds
// through. Its surge is what the cart and the rivals feel as a sideways shove
// (see src/scenes/PlayScene.js and src/rivals.js): a nudge across the grass,
// never a crash and never a stop.

import * as THREE from 'three';
import { updateGateWind } from './course/checkpoints.js';

const LEAF_COUNT = 72;
const DUST_COUNT = 44;
const FIELD_RADIUS = 44; // m: the square of fairway the particles blow around the camera
const LEAF_SPEED = 8.5; // m/s a leaf rides the wind at full strength
const DUST_SPEED = 5.5; // m/s a dust mote rides the wind at full strength
const GUST_BASE = 0.32; // the breeze between gusts, as a share of the weather's wind
const GUST_PEAK = 1.3; // what a full gust adds on top of that share
const GUST_MAX = 1.6; // the strongest a gust blows
const GUST_TRIGGER = 0.5; // the swell a gust has to reach to whoosh past the cart
const GROUND_SLOTS = 26; // frames between ground samples, staggered across particles

// The stronger gusts of a windy day: they rise and pass on every few seconds,
// and their surge is what shoves the carts and whips the leaves hardest.
const WINDY_FIRST_GUST = 1.8; // s into the race before the first stronger gust
const WINDY_GUST_TIME = 1.5; // s one stronger gust blows for
const WINDY_GUST_GAP_MIN = 3.4; // s of lull between the stronger gusts
const WINDY_GUST_GAP_MAX = 6.6;
const WINDY_LEAF_BOOST = 1.4; // how much faster leaves and dust whip on a windy day
const WINDY_FLAG_FLUTTER = 0.12; // rad the streaming flags flap about the wind's angle
export const GUST_SHOVE_SPEED = 1.15; // m/s a stronger windy gust shoves a cart sideways at its peak

// The autumn greens and golds a leaf is painted in, for the leaves the wind
// blows across the fairway and the leaves knocked out of a tree (in
// src/leaves.js).
export const LEAF_COLORS = ['#7fae3f', '#c9a13b', '#8a6a3a', '#5e9a3c', '#d1b04a'];

/// A soft round puff, for a mote of dust: a blob that fades out to nothing.
function dustTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

/// The wind over one course, read every frame through `update`. `options`:
/// `flags` are the green flags and the clubhouse flag to rock, `gates` are
/// the checkpoint gates whose banners it rocks, and `camera` is where the
/// field of leaves and dust is kept centred.
export function createWind(root, layout, options = {}) {
  const flags = options.flags ?? [];
  const gates = options.gates ?? null;
  const camera = options.camera ?? null;

  // The leaves: one instanced quad each, in autumn greens and golds, swept
  // across the fairway in a field that follows the camera by wrapping round
  // it, so the air is never empty wherever the cart drives.
  const leafGeometry = new THREE.PlaneGeometry(0.3, 0.18);
  const leafMaterial = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1
  });
  const leafMesh = new THREE.InstancedMesh(leafGeometry, leafMaterial, LEAF_COUNT);
  leafMesh.frustumCulled = false;
  const leafTint = new THREE.Color();
  const leaves = [];
  for (let i = 0; i < LEAF_COUNT; i++) {
    leaves.push({
      x: 0,
      z: 0,
      ground: 0,
      lift: 0.15 + Math.random() * 1.2,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() * 2 - 1) * 3.5,
      scale: 0.7 + Math.random() * 0.8,
      slot: i % GROUND_SLOTS
    });
    leafMesh.setColorAt(i, leafTint.set(LEAF_COLORS[i % LEAF_COLORS.length]));
  }
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  const group = new THREE.Group();
  group.add(leafMesh);

  // The dust: soft motes that drift low over the fairway ahead of the leaves.
  const dustPositions = new Float32Array(DUST_COUNT * 3);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMaterial = new THREE.PointsMaterial({
    map: dustTexture(),
    color: '#e0cfa6',
    size: 2.4,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const dustPoints = new THREE.Points(dustGeometry, dustMaterial);
  dustPoints.frustumCulled = false;
  group.add(dustPoints);
  const dust = [];
  for (let i = 0; i < DUST_COUNT; i++) {
    dust.push({
      x: 0,
      z: 0,
      ground: 0,
      lift: 0.2 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      slot: (LEAF_COUNT + i) % GROUND_SLOTS
    });
  }

  root.add(group);

  const matrix = new THREE.Object3D();
  const placement = { placed: false };

  const wind = {
    group,
    time: 0,
    frame: 0,
    gust: 0,
    strength: 0,
    dirX: 1,
    dirZ: 0,
    gustStarted: false,
    // The weather Windy, and the surge of its stronger gusts: 0 on every
    // other weather, so nothing of the windy day touches them.
    windy: false,
    surge: 0,
    surgeStarted: false,
    surgeTimer: WINDY_FIRST_GUST,
    surgeAge: -1
  };

  /// Puts a particle down somewhere in the field around the camera and
  /// samples the ground under it, so it never appears in the air at a height
  /// the course is not at.
  function respawn(p, eye) {
    p.x = eye.x + (Math.random() * 2 - 1) * FIELD_RADIUS;
    p.z = eye.z + (Math.random() * 2 - 1) * FIELD_RADIUS;
    p.ground = layout.heightAt(p.x, p.z);
  }

  /// Wraps a particle back to the other side of the field once it has blown
  /// out of it, so the air around the camera is always full.
  function wrap(p, eye) {
    let wrapped = false;
    if (p.x - eye.x > FIELD_RADIUS) {
      p.x -= FIELD_RADIUS * 2;
      wrapped = true;
    } else if (p.x - eye.x < -FIELD_RADIUS) {
      p.x += FIELD_RADIUS * 2;
      wrapped = true;
    }
    if (p.z - eye.z > FIELD_RADIUS) {
      p.z -= FIELD_RADIUS * 2;
      wrapped = true;
    } else if (p.z - eye.z < -FIELD_RADIUS) {
      p.z += FIELD_RADIUS * 2;
      wrapped = true;
    }
    return wrapped;
  }

  wind.update = (dt, env, eyeCamera) => {
    const cam = eyeCamera ?? camera;
    if (!cam) return;
    const eye = cam.position;

    wind.time += dt;
    wind.frame++;
    const t = wind.time;

    // The gust: a slow swell with sharp peaks, so a calm stretch gives way
    // to a gust that rises, blows for a few seconds and passes on.
    const wave = Math.sin(t * 0.31 + 0.85 * Math.sin(t * 0.083 + 1.7));
    const gust = Math.pow(Math.max(0, wave), 2.4);
    const base = env ? env.windBase ?? 0.5 : 0.5;
    wind.gust = gust;
    wind.strength = Math.min(GUST_MAX, base * (GUST_BASE + GUST_PEAK * gust));
    wind.gustStarted = gust >= GUST_TRIGGER && wind.wasGust !== true;
    wind.wasGust = gust >= GUST_TRIGGER;

    // On a windy day a stronger gust scuds through now and then: it rises
    // over a moment, blows for a breath and passes, leaving a lull of a few
    // seconds before the next. The surge is read by the race to shove the
    // carts a pace sideways and by the woods to sway harder.
    const windy = Boolean(env && env.weatherName === 'windy');
    wind.windy = windy;
    wind.surgeStarted = false;
    if (windy) {
      if (wind.surgeAge >= 0) {
        wind.surgeAge += dt;
        const k = wind.surgeAge / WINDY_GUST_TIME;
        if (k >= 1) {
          wind.surgeAge = -1;
          wind.surge = 0;
          wind.surgeTimer = WINDY_GUST_GAP_MIN + Math.random() * (WINDY_GUST_GAP_MAX - WINDY_GUST_GAP_MIN);
        } else {
          wind.surge = Math.pow(Math.sin(Math.PI * k), 1.25);
        }
      } else {
        wind.surgeTimer -= dt;
        if (wind.surgeTimer <= 0) {
          wind.surgeAge = 0;
          wind.surge = 0;
          wind.surgeStarted = true;
        }
      }
    } else {
      wind.surge = 0;
      wind.surgeAge = -1;
      wind.surgeTimer = WINDY_FIRST_GUST;
    }

    // The wind's direction wanders slowly across the course, so it blows
    // across the fairway one way for a while and then swings round.
    const angle = 0.8 + 0.75 * Math.sin(t * 0.019 + 0.3);
    wind.dirX = Math.sin(angle);
    wind.dirZ = Math.cos(angle);
    const perpX = -wind.dirZ;
    const perpZ = wind.dirX;

    if (!placement.placed) {
      placement.placed = true;
      leaves.forEach((leaf) => respawn(leaf, eye));
      dust.forEach((mote) => respawn(mote, eye));
    }

    // The leaves sweep across the fairway, tumbling as they go and riding
    // the gusts: at a calm morning they only stir, and at full strength they
    // race across the course. On a windy day they whip across faster still,
    // hardest of all in the surge of a stronger gust.
    const whip = windy ? WINDY_LEAF_BOOST + wind.surge * 0.8 : 1;
    const leafSpeed = (1.2 + wind.strength * LEAF_SPEED) * whip;
    const leafVisible = wind.strength > 0.08;
    leafMesh.visible = leafVisible;
    leafMaterial.opacity = Math.min(1, wind.strength * 1.5);
    if (leafVisible) {
      for (let i = 0; i < LEAF_COUNT; i++) {
        const leaf = leaves[i];
        const swirl = Math.sin(t * 1.4 + leaf.phase) * (0.4 + wind.strength * 0.5);
        leaf.x += (wind.dirX * leafSpeed + perpX * swirl) * dt;
        leaf.z += (wind.dirZ * leafSpeed + perpZ * swirl) * dt;
        const wrapped = wrap(leaf, eye);
        if (wrapped || (wind.frame + leaf.slot) % GROUND_SLOTS === 0) {
          leaf.ground = layout.heightAt(leaf.x, leaf.z);
        }
        const bob = Math.sin(t * 2.3 + leaf.phase) * 0.22;
        matrix.position.set(leaf.x, leaf.ground + leaf.lift + bob, leaf.z);
        matrix.rotation.set(
          Math.sin(t * 2.6 + leaf.phase) * 0.9,
          t * leaf.spin + leaf.phase,
          Math.sin(t * 3.3 + leaf.phase * 1.4) * 0.8
        );
        matrix.scale.setScalar(leaf.scale);
        matrix.updateMatrix();
        leafMesh.setMatrixAt(i, matrix.matrix);
      }
      leafMesh.instanceMatrix.needsUpdate = true;
    }

    // The dust drifts low over the fairway in the same wind, slower and
    // thicker in a gust, and fades out of the calm air.
    const dustSpeed = (0.6 + wind.strength * DUST_SPEED) * whip;
    const dustVisible = wind.strength > 0.12;
    dustPoints.visible = dustVisible;
    dustMaterial.opacity = Math.min(windy ? 0.64 : 0.5, Math.max(0, wind.strength * (windy ? 0.5 : 0.42) - 0.03));
    if (dustVisible) {
      for (let i = 0; i < DUST_COUNT; i++) {
        const mote = dust[i];
        const swirl = Math.sin(t * 1.1 + mote.phase) * (0.3 + wind.strength * 0.4);
        mote.x += (wind.dirX * dustSpeed + perpX * swirl) * dt;
        mote.z += (wind.dirZ * dustSpeed + perpZ * swirl) * dt;
        const wrapped = wrap(mote, eye);
        if (wrapped || (wind.frame + mote.slot) % GROUND_SLOTS === 0) {
          mote.ground = layout.heightAt(mote.x, mote.z);
        }
        const bob = Math.sin(t * 1.9 + mote.phase) * 0.18;
        dustPositions[i * 3] = mote.x;
        dustPositions[i * 3 + 1] = mote.ground + mote.lift + bob;
        dustPositions[i * 3 + 2] = mote.z;
      }
      dustGeometry.attributes.position.needsUpdate = true;
    }

    // The flags on the greens and the club's flag on the clubhouse rock
    // round their poles, a gust swinging them further out and back. On a
    // windy day they stream straight out downwind and flap there instead.
    const streamYaw = Math.atan2(-wind.dirZ, wind.dirX);
    for (const flag of flags) {
      if (windy) {
        const flap = Math.sin(t * (8.5 + wind.surge * 4) + flag.phase * 3.1)
          * WINDY_FLAG_FLUTTER * (0.6 + wind.strength * 0.4);
        flag.node.rotation.y = streamYaw + flap * flag.bias;
        flag.node.rotation.z = Math.sin(t * 11 + flag.phase) * 0.04 * wind.strength * flag.bias;
        continue;
      }
      const sway = Math.sin(t * 2.2 + flag.phase) * 0.6
        + Math.sin(t * 3.9 + flag.phase * 1.7) * 0.4;
      flag.node.rotation.y = (0.1 + wind.strength * 0.28) * sway * flag.bias;
      flag.node.rotation.z = wind.strength * 0.08
        * Math.sin(t * 5.1 + flag.phase) * flag.bias;
    }

    // The checkpoint banners rock and twist on their poles, harder in the
    // surge of a windy day's stronger gust.
    if (gates) updateGateWind(gates, Math.min(GUST_MAX, wind.strength + wind.surge * 0.3), t);
  };

  return wind;
}

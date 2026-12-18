// A golfer: a person built from primitives — legs with knees and shoes, hips
// and a torso with shoulders, a belt and a collar, arms with hands, and a head
// with a nose, ears, eyes and a mouth under hair or a cap. Left alone, a golfer
// stands over a ball and practises a swing, looking round between shots. When
// the cart comes near, the golfer runs away from it, knees driving and arms
// pumping. When the cart runs into them, they are flung into the air kicking,
// land flat, and get back up. The group faces +Z and stands on the ground at
// its origin; its shadow lies on the grass beside it, flat however it tumbles.

import * as THREE from 'three';
import { material, part, limb } from './parts.js';

const FLEE_RADIUS = 14; // m: the golfer runs once the cart is this close
const CALM_RADIUS = 22; // m: beyond this a running golfer slows and heads home
const HIT_RADIUS = 2.1; // m: the cart strikes the golfer
const HIT_MIN_SPEED = 0.6; // m/s: a cart standing against a golfer is no hit
const RUN_SPEED = 5.5; // m/s
const WALK_SPEED = 1.3; // m/s, walking back to their spot
// The cart's horn: a golfer within earshot takes off at the sound, even
// though the cart is still a way off, and keeps running for a moment after.
const HORN_SCATTER = 30; // m: a golfer this near hears the horn
const SCARE_TIME = 3.2; // s: how long they keep running from its sound
const SCARE_SPEED = RUN_SPEED * 1.45; // m/s: a startled golfer's pace
const GRAVITY = 22; // m/s²
const LAUNCH_UP = 7.5; // m/s, at a middling pace
const LAUNCH_OUT = 9; // m/s, away from the cart
const PACE_TOP = 8; // m/s: the cart's speed that throws a golfer hardest
const PACE_LEAST = 0.55; // the weakest a knock of the cart's speed can be
const PACE_MOST = 1.75; // the hardest it can be, at speed
const FLIP_SPEED = 9; // rad/s while in the air
const LIE_LIFT = 0.16; // m, lifts the body off the grass while lying
const SETTLE_TIME = 0.2; // s, from landing to lying flat
const LIE_TIME = 1.3; // s, lying on the grass
const GET_UP_TIME = 0.5; // s, from lying to standing
const SHADOW_LIFT = 0.03; // m, the blob shadow's lift off the grass
const PI2 = Math.PI * 2;

// The golfer's build, in metres: a hip pivot, a thigh to the knee, a shin to
// the shoe, and the shoulders where the arms hang from.
const HIP_Y = 0.9;
const THIGH = 0.42;
const SHIN = 0.4;
const SHOULDER_Y = 1.42;
// The arms at rest, and the arms lifted into the golf stance.
const ARM_HANG = -0.12; // rad: hanging a touch ahead of the body
const ARM_STANCE = -0.98; // rad: reaching forward to the club
const ARM_PUMP = 0.9; // rad: how far a running arm swings
const KNEE_BEND = 0.95; // rad: how far a running knee folds

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const ease = (k) => k * k * (3 - 2 * k);

/// A pond is water the golfer must not walk into.
function inPond(x, z, layout) {
  for (const hazard of layout.hazards) {
    if (hazard.type === 'pond' && Math.hypot(x - hazard.x, z - hazard.z) < hazard.r + 1.5) {
      return true;
    }
  }
  return false;
}

/// A soft round shadow: dark in the middle and gone at the edge, so the blob
/// under a golfer has no outline of its own.
function shadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export function createGolfer({
  shirt,
  pants,
  hair,
  cap = null,
  capStyle = 'cap',
  ponytail = false,
  shorts = false,
  skin = '#e0a77e',
  scale = 1,
  phase = 0
}) {
  const group = new THREE.Group();
  // Yaw is applied last, so a tumble tips the body in its own frame.
  group.rotation.order = 'YXZ';
  const p = group.position;
  group.scale.setScalar(scale);

  // The body inside the group: it leans into a run, while the group itself
  // carries the yaw and the tumble.
  const body = new THREE.Group();
  group.add(body);

  // The shadow on the grass: it lies in the course's group beside the golfer,
  // flat on the ground whatever the body does, and follows each frame.
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.86),
    new THREE.MeshBasicMaterial({
      map: shadowTexture(),
      color: '#0a1408',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;

  const skinMat = material(skin, 0.7);
  const shirtMat = material(shirt, 0.75);
  const pantsMat = material(pants, 0.8);
  const legMat = shorts ? skinMat : pantsMat;
  const hairMat = material(hair, 0.8);
  const capMat = material(cap ?? '#ffffff', 0.5);
  const shoeMat = material('#f4f4f4', 0.5);
  const beltMat = material('#2b2f38', 0.6);
  const eyeMat = material('#1c1a18', 0.35);
  const mouthMat = material('#8a4438', 0.6);
  const shaftMat = material('#d6d9de', 0.3, { metalness: 0.5 });
  const clubMat = material('#3a3f46', 0.4, { metalness: 0.4 });
  const gripMat = material('#1d1d1d', 0.9);
  const ballMat = material('#fbfbf7', 0.3);

  // Legs: a hip pivot, a thigh, a knee pivot, a shin and a shoe, so a
  // running golfer bends at the knee.
  const hips = [];
  const knees = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0.105 * side, HIP_Y, 0);
    body.add(hip);
    limb(hip, [0, 0, 0], [0, -THIGH, 0.01], 0.078, legMat);
    const knee = new THREE.Group();
    knee.position.set(0, -THIGH, 0);
    hip.add(knee);
    limb(knee, [0, 0, 0], [0, -SHIN, 0.006], 0.06, legMat);
    part(knee, new THREE.BoxGeometry(0.15, 0.09, 0.26), shoeMat, [0, -SHIN - 0.005, 0.06]);
    knees.push(knee);
    hips.push(hip);
  }

  // Hips and torso: trousers under the polo, a belt at the waist, and a
  // collar where the neck comes out of the shirt.
  part(body, new THREE.SphereGeometry(0.165, 14, 10), pantsMat, [0, 0.94, 0], {
    scale: [1, 0.66, 0.86]
  });
  part(body, new THREE.CylinderGeometry(0.185, 0.15, 0.46, 14), shirtMat, [0, 1.2, 0]);
  part(body, new THREE.SphereGeometry(0.19, 16, 10), shirtMat, [0, 1.42, 0], {
    scale: [1.12, 0.56, 0.86]
  });
  part(body, new THREE.CylinderGeometry(0.165, 0.158, 0.045, 14), beltMat, [0, 0.99, 0]);
  part(body, new THREE.TorusGeometry(0.072, 0.02, 6, 16), shirtMat, [0, 1.505, 0.004], {
    rotation: [Math.PI / 2, 0, 0]
  });
  part(body, new THREE.CylinderGeometry(0.05, 0.058, 0.11, 10), skinMat, [0, 1.55, 0]);

  // The head: a skull with a nose, ears, eyes and a mouth, which turns a
  // little as the golfer stands looking round the course.
  const head = new THREE.Group();
  head.position.set(0, 1.69, 0);
  body.add(head);
  part(head, new THREE.SphereGeometry(0.13, 16, 12), skinMat, [0, 0.02, 0], {
    scale: [0.94, 1.04, 0.98]
  });
  part(head, new THREE.SphereGeometry(0.028, 8, 6), skinMat, [0, 0.004, 0.12], {
    scale: [0.9, 1, 1.15]
  });
  for (const side of [-1, 1]) {
    part(head, new THREE.SphereGeometry(0.032, 8, 6), skinMat, [0.122 * side, 0.015, -0.004], {
      scale: [0.45, 1, 0.8]
    });
    part(head, new THREE.SphereGeometry(0.017, 8, 6), eyeMat, [0.046 * side, 0.045, 0.108]);
  }
  part(head, new THREE.BoxGeometry(0.055, 0.012, 0.016), mouthMat, [0, -0.038, 0.113]);

  // Hair or a cap: a cap's dome and brim — a cap, a bucket hat or a visor —
  // with the hair showing under it at the back, or the hair alone over the
  // back and top of the head.
  if (cap) {
    part(head, new THREE.SphereGeometry(0.138, 16, 8, 0, PI2, 0, Math.PI * 0.46), capMat, [0, 0.03, 0]);
    part(head, new THREE.SphereGeometry(0.02, 8, 6), capMat, [0, 0.166, 0]);
    if (capStyle === 'bucket') {
      part(head, new THREE.CylinderGeometry(0.2, 0.225, 0.026, 16), capMat, [0, 0.035, 0]);
    } else if (capStyle === 'visor') {
      part(head, new THREE.CylinderGeometry(0.128, 0.132, 0.04, 16), capMat, [0, 0.045, 0]);
      part(head, new THREE.BoxGeometry(0.19, 0.02, 0.14), capMat, [0, 0.048, 0.13]);
    } else {
      part(head, new THREE.BoxGeometry(0.19, 0.02, 0.15), capMat, [0, 0.045, 0.13], {
        rotation: [-0.1, 0, 0]
      });
    }
    part(head, new THREE.SphereGeometry(0.1, 12, 8), hairMat, [0, -0.02, -0.06], {
      scale: [1, 0.85, 0.7]
    });
  } else {
    part(head, new THREE.SphereGeometry(0.136, 16, 10), hairMat, [0, 0.03, -0.012], {
      scale: [1.01, 0.86, 1.03]
    });
    part(head, new THREE.SphereGeometry(0.1, 12, 8), hairMat, [0, -0.015, -0.06], {
      scale: [1, 0.9, 0.72]
    });
  }
  if (ponytail) {
    part(head, new THREE.SphereGeometry(0.055, 10, 8), hairMat, [0, -0.01, -0.135]);
    limb(head, [0, -0.02, -0.13], [0, -0.23, -0.2], 0.034, hairMat);
  }

  // The swinging part: the shoulders, the arms and the club, turning about
  // the chest as a golfer swings. Each shoulder has its own pivot, so the
  // arms can hang and pump at the sides while the golfer runs.
  const swing = new THREE.Group();
  swing.position.set(0, SHOULDER_Y, 0);
  body.add(swing);
  const shoulders = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.205 * side, 0.02, 0);
    swing.add(shoulder);
    limb(shoulder, [0, 0, 0], [0.02 * side, -0.15, 0], 0.06, shirtMat);
    limb(shoulder, [0.02 * side, -0.13, 0], [0.02 * side, -0.35, 0.02], 0.044, skinMat);
    part(shoulder, new THREE.SphereGeometry(0.05, 10, 8), skinMat, [0.02 * side, -0.385, 0.025]);
    shoulders.push(shoulder);
  }

  // The club: held in the golfer's hands over the ball, and put away the
  // moment they run, so no club swings through the air after them.
  const club = new THREE.Group();
  swing.add(club);
  limb(club, [0, -0.27, 0.31], [0.09, -1.33, 0.66], 0.013, shaftMat);
  limb(club, [0, -0.27, 0.31], [0.014, -0.43, 0.36], 0.021, gripMat);
  part(club, new THREE.BoxGeometry(0.1, 0.05, 0.15), clubMat, [0.1, -1.34, 0.67], {
    rotation: [0, 0.18, 0]
  });

  // The ball, on the grass in front of the club head.
  const ball = part(body, new THREE.SphereGeometry(0.022, 10, 8), ballMat, [0.13, 0.022, 0.72]);

  let time = phase;
  let mode = 'idle'; // idle | flee | walk | air | settle | down | getup
  let vx = 0;
  let vy = 0;
  let vz = 0;
  let timer = 0;
  let stride = 0;
  let legAmount = 0;
  // How much the golfer is in the golf stance: 1 over a shot with the arms
  // forward, 0 with the arms hanging and pumping at the sides.
  let stance = 1;
  let tweenFrom = 0;
  let tweenTo = 0;
  let standBase = 0;
  // Seconds of running left from the cart's horn, on top of the cart's own
  // reach: a golfer it never comes near still scatters at the beep.
  let scared = 0;

  // The course's edge, set from the layout each frame.
  let bounds = { x: 0, z: 0 };

  function keepOnCourse() {
    p.x = clamp(p.x, -bounds.x, bounds.x);
    p.z = clamp(p.z, -bounds.z, bounds.z);
  }

  function placeOnGround(layout) {
    p.y = layout.heightAt(p.x, p.z) + LIE_LIFT * Math.abs(Math.sin(group.rotation.x));
  }

  /// Carries the golfer on across the grass after a landing, slowing to a stop.
  function slide(dt) {
    p.x += vx * dt;
    p.z += vz * dt;
    const friction = Math.exp(-dt * 6);
    vx *= friction;
    vz *= friction;
    keepOnCourse();
  }

  function startTween(next, to) {
    mode = next;
    timer = 0;
    tweenFrom = group.rotation.x;
    tweenTo = to;
  }

  function turnTowards(target, k) {
    const diff = Math.atan2(
      Math.sin(target - group.rotation.y),
      Math.cos(target - group.rotation.y)
    );
    group.rotation.y += diff * k;
  }

  /// Throws the golfer off its feet and away from the cart. The faster the
  /// cart was rolling when it struck, the further the golfer flies.
  function launch(dx, dz, dist, cart) {
    // Away from the cart; straight ahead of it if the two are exactly on top.
    const ux = dist > 0.01 ? dx / dist : Math.sin(cart.heading);
    const uz = dist > 0.01 ? dz / dist : Math.cos(cart.heading);
    const pace = clamp(Math.abs(cart.speed ?? 0) / PACE_TOP, PACE_LEAST, PACE_MOST);
    vx = ux * LAUNCH_OUT * pace;
    vz = uz * LAUNCH_OUT * pace;
    vy = LAUNCH_UP * pace;
    mode = 'air';
  }

  function flyStep(dt, layout) {
    vy -= GRAVITY * dt;
    p.x += vx * dt;
    p.y += vy * dt;
    p.z += vz * dt;
    keepOnCourse();
    group.rotation.x += FLIP_SPEED * dt;

    if (vy < 0 && p.y <= layout.heightAt(p.x, p.z)) {
      // Land on the nearest flat-on-the-back turn, so the body lies down
      // rather than spinning to its feet.
      vy = 0;
      standBase = Math.round((group.rotation.x - Math.PI / 2) / PI2) * PI2;
      startTween('settle', standBase + Math.PI / 2);
    }
  }

  function settleStep(dt, layout) {
    slide(dt);
    timer += dt;
    const k = Math.min(1, timer / SETTLE_TIME);
    group.rotation.x = tweenFrom + (tweenTo - tweenFrom) * ease(k);
    placeOnGround(layout);
    if (k >= 1) {
      mode = 'down';
      timer = LIE_TIME;
    }
  }

  function getUpStep(dt, layout) {
    slide(dt);
    timer += dt;
    const k = Math.min(1, timer / GET_UP_TIME);
    group.rotation.x = tweenFrom + (tweenTo - tweenFrom) * ease(k);
    placeOnGround(layout);
    if (k >= 1) {
      group.rotation.x = 0;
      mode = 'idle';
    }
  }

  /// Runs from the cart when it is close, walks home once it is clear — even
  /// after being thrown across the course — and otherwise stands at home.
  function roam(dt, dx, dz, dist, layout) {
    const home = golfer.home;
    const toHome = Math.hypot(home.x - p.x, home.z - p.z);
    if (dist < FLEE_RADIUS || scared > 0) mode = 'flee';
    else if (dist > CALM_RADIUS) mode = toHome > 0.3 ? 'walk' : 'idle';

    let goalX = 0;
    let goalZ = 0;
    let speed = 0;
    if (mode === 'flee') {
      // A golfer startled by the horn goes at a sprint until the sound has
      // worn off, and settles back to a jog while the cart is still close.
      goalX = dx / dist;
      goalZ = dz / dist;
      speed = scared > 0 ? SCARE_SPEED : RUN_SPEED;
    } else if (mode === 'walk') {
      goalX = (home.x - p.x) / toHome;
      goalZ = (home.z - p.z) / toHome;
      speed = WALK_SPEED;
    }

    const k = 1 - Math.exp(-dt * 6);
    vx += (goalX * speed - vx) * k;
    vz += (goalZ * speed - vz) * k;

    const nx = p.x + vx * dt;
    const nz = p.z + vz * dt;
    if (inPond(nx, nz, layout)) {
      vx = 0;
      vz = 0;
    } else {
      p.x = clamp(nx, -bounds.x, bounds.x);
      p.z = clamp(nz, -bounds.z, bounds.z);
    }
    p.y = layout.heightAt(p.x, p.z);

    const speedNow = Math.hypot(vx, vz);
    const yawGoal =
      speedNow > 0.3 ? Math.atan2(vx, vz) : mode === 'idle' ? home.yaw : group.rotation.y;
    turnTowards(yawGoal, 1 - Math.exp(-dt * 8));
  }

  /// The legs: a drive with the knees folding as the golfer runs, and a kick
  /// while the cart has thrown them through the air.
  function animateLegs(dt) {
    const speed = Math.hypot(vx, vz);
    const moving = mode === 'flee' || mode === 'walk';
    const target = moving ? Math.min(1, speed / RUN_SPEED) : 0;
    legAmount += (target - legAmount) * (1 - Math.exp(-dt * 8));
    stride += dt * speed * 2.4;
    if (mode === 'air') {
      const kick = Math.sin(time * 14);
      hips[0].rotation.x = -0.35 + kick * 0.6;
      hips[1].rotation.x = -0.15 - kick * 0.6;
      knees[0].rotation.x = 0.5 + kick * 0.3;
      knees[1].rotation.x = 0.4 - kick * 0.3;
      return;
    }
    const swingAngle = Math.sin(stride) * 0.85 * legAmount;
    hips[0].rotation.x = swingAngle;
    hips[1].rotation.x = -swingAngle;
    knees[0].rotation.x = (0.15 + Math.max(0, -Math.sin(stride)) * KNEE_BEND) * legAmount;
    knees[1].rotation.x = (0.15 + Math.max(0, Math.sin(stride)) * KNEE_BEND) * legAmount;
  }

  /// The arms: forward to the club in the golf stance, pumping at the sides
  /// in a run, and thrown up while the cart has the golfer in the air.
  function animateArms(dt) {
    const stanceTo = mode === 'idle' ? 1 : 0;
    stance += (stanceTo - stance) * (1 - Math.exp(-dt * 8));
    let left;
    let right;
    if (mode === 'air') {
      const flail = Math.sin(time * 16) * 0.35;
      left = -2.3 + flail;
      right = -2.1 - flail;
    } else {
      const pump = Math.sin(stride) * ARM_PUMP * legAmount;
      left = ARM_STANCE * stance + (ARM_HANG + pump) * (1 - stance);
      right = ARM_STANCE * stance + (ARM_HANG - pump) * (1 - stance);
    }
    const k = 1 - Math.exp(-dt * 12);
    shoulders[0].rotation.x += (left - shoulders[0].rotation.x) * k;
    shoulders[1].rotation.x += (right - shoulders[1].rotation.x) * k;
  }

  const golfer = {
    group,
    // The soft shadow on the grass under the golfer, in the course's group.
    shadow,
    // Where the golfer stands when left alone, and the way they face there.
    home: { x: 0, z: 0, yaw: 0 },
    /// The cart's horn: a golfer standing within earshot scatters away from
    /// the cart at once, even though it is still a way off. Returns whether
    /// this golfer heard it. `cart` is { x, z, heading }.
    startle(cart) {
      if (mode === 'air' || mode === 'settle' || mode === 'down' || mode === 'getup') {
        return false;
      }
      const dx = p.x - cart.x;
      const dz = p.z - cart.z;
      const dist = Math.hypot(dx, dz);
      if (dist > HORN_SCATTER) return false;
      scared = SCARE_TIME;
      mode = 'flee';
      // A jump at the sound, so they are moving the moment the horn blows
      // rather than leaning into the run over the next half second.
      const ux = dist > 0.01 ? dx / dist : Math.sin(cart.heading ?? 0);
      const uz = dist > 0.01 ? dz / dist : Math.cos(cart.heading ?? 0);
      vx = ux * SCARE_SPEED * 0.8;
      vz = uz * SCARE_SPEED * 0.8;
      return true;
    },
    /// `cart` is { x, z, heading, speed }; `layout` gives the ground and the
    /// hazards. Returns where the cart struck the golfer this frame, or null:
    /// the race reads it to feel the knock.
    update(dt, cart, layout) {
      bounds = layout.bounds;
      time += dt;
      if (scared > 0) scared = Math.max(0, scared - dt);
      // The club is swung only while a golfer stands over a shot: on the run
      // and on the ground it is held still, and out of their hands the
      // moment they bolt.
      const swingTo = mode === 'idle' ? Math.sin(time * 1.3) * 0.9 : 0;
      swing.rotation.y += (swingTo - swing.rotation.y) * (1 - Math.exp(-dt * 6));

      const dx = p.x - cart.x;
      const dz = p.z - cart.z;
      const dist = Math.hypot(dx, dz);
      let struck = null;

      if (mode === 'air') {
        flyStep(dt, layout);
      } else if (mode === 'settle') {
        settleStep(dt, layout);
      } else if (mode === 'down') {
        slide(dt);
        timer -= dt;
        if (timer <= 0) startTween('getup', standBase);
      } else if (mode === 'getup') {
        getUpStep(dt, layout);
      } else if (dist < HIT_RADIUS && Math.abs(cart.speed ?? 0) >= HIT_MIN_SPEED) {
        struck = { x: p.x, y: p.y, z: p.z };
        launch(dx, dz, dist, cart);
      } else {
        roam(dt, dx, dz, dist, layout);
      }

      animateLegs(dt);
      animateArms(dt);

      // The body leans into a run, and the head turns as the golfer stands
      // looking round between shots.
      body.rotation.x = 0.13 * legAmount;
      const lookTo = mode === 'idle' ? Math.sin(time * 0.6) * 0.32 : 0;
      head.rotation.y += (lookTo - head.rotation.y) * (1 - Math.exp(-dt * 5));
      club.visible = mode === 'idle';
      ball.visible = mode === 'idle';

      // The shadow stays flat on the grass under the golfer, and fades a
      // little as they fly over it.
      const groundY = layout.heightAt(p.x, p.z);
      shadow.position.set(p.x, groundY + SHADOW_LIFT, p.z);
      const lift = Math.max(0, p.y - groundY);
      shadow.material.opacity = 0.34 * Math.max(0.2, 1 - lift * 0.22);

      return struck;
    }
  };

  return golfer;
}

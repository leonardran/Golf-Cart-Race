// A golfer: a person built from primitives — legs with knees and shoes, hips
// and a torso with shoulders, a belt and a collar, arms with hands, and a head
// with a nose, ears, eyes and a mouth under hair or a cap. Left alone, a golfer
// plays golf: they stand over their ball, take the club back and swing it down
// through the ball, and hold the finish watching the shot fly down the course —
// or, on a green, roll a putt across it towards the hole. The ball flies,
// bounces and rolls over the course's ground and lies where it comes to rest,
// and the golfer then takes it up and tees a fresh one. When the cart comes
// near, the golfer runs away from it, knees driving and arms pumping. When the
// cart runs into them, they are flung into the air kicking, land flat, and get
// back up. The group faces +Z and stands on the ground at its origin; its
// shadow lies on the grass beside it, flat however it tumbles.

import * as THREE from 'three';
import { material, part, limb, mergeModel } from './parts.js';

const FLEE_RADIUS = 14; // m: the golfer runs once the cart is this close
const CALM_RADIUS = 22; // m: beyond this a running golfer slows and heads home
const HIT_RADIUS = 2.1; // m: the cart strikes the golfer
const HIT_MIN_SPEED = 0.6; // m/s: a cart standing against a golfer is no hit
const RUN_SPEED = 5.5; // m/s
const WALK_SPEED = 1.3; // m/s, walking back to their spot
// The cart's horn: a golfer within earshot stops what they are doing and turns
// to look at the cart that honked, following it with their eyes for a moment
// before going back to their game.
const HORN_SCATTER = 30; // m: a golfer this near hears the horn
const LOOK_TIME = 2.4; // s: how long they stand looking at the honking cart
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

// Playing golf: the ball is teed a little to the golfer's right and in front,
// where the club meets it, and the club swings back round the golfer and
// through the ball down the line they are aimed along. On a green it is a
// putt, rolled straight at the hole, and on the fairway the ball flies on the
// wind of its own loft, right or left of the aim by a little.
const BALL_X = 0.13; // m to the golfer's right
const BALL_Z = 0.72; // m in front
const BALL_R = 0.022; // m the ball's own radius
const BALL_TEE = 0.012; // m it sits up on its tee
const BALL_ANGLE = Math.atan2(BALL_X, BALL_Z); // rad the club meets it at
const BACK_ANGLE = 2.35; // rad the club swings back round the golfer
const FOLLOW_ANGLE = -1.35; // rad it swings through to, across the body
const ADDRESS_MIN = 1.6; // s a golfer stands over the ball before swinging
const ADDRESS_MAX = 3.6;
const BACK_MIN = 0.62; // s the club takes to the top of the backswing
const BACK_MAX = 0.82;
const DOWN_MIN = 0.24; // s from the top down to the ball and through
const DOWN_MAX = 0.32;
const FOLLOW_MIN = 0.8; // s the finish is held, watching the shot
const FOLLOW_MAX = 1.25;
const SHOT_SPEED = 33; // m/s the ball leaves the club face at
const SHOT_LOFT = 0.52; // rad above the ground it climbs at
const SHOT_AIM = 0.14; // rad the shot strays off the golfer's line
const BALL_GRAVITY = 9.8; // m/s²
const BALL_BOUNCE = 0.36; // of its fall the ball keeps at a bounce
const BALL_HOLD = 0.62; // of its speed the ground keeps at a bounce
const ROLL_FRICTION = 3.4; // m/s² the grass slows a rolling ball by
const ROLL_SLOPE = 2.6; // m/s² a slope rolls a ball down at
const BALL_REST_MIN = 2.4; // s a ball lies where it stopped
const BALL_REST_MAX = 5.2;
const BALL_GONE = 0.9; // s the ball is taken up and a fresh one teed
const PUTT_BACK = 0.5; // rad the putter swings back
const PUTT_FOLLOW = 0.28; // rad it swings through
const PUTT_DECEL = 1.25; // m/s² a putt slows by across the green
const CUP_RADIUS = 0.1; // m from the middle of the hole a putt drops in
const SINK_TIME = 0.3; // s a ball takes to drop into the cup or a pond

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

/// The pond a ball at (x, z) has dropped into, or null on the grass: the
/// water is drawn a little past the dip it lies in (see buildHazards).
function pondAt(x, z, layout) {
  for (const hazard of layout.hazards) {
    if (hazard.type === 'pond' && Math.hypot(x - hazard.x, z - hazard.z) < hazard.r + 1.8) {
      return hazard;
    }
  }
  return null;
}

/// A soft round shadow: dark in the middle and gone at the edge, so the blob
/// under a golfer has no outline of its own. Every golfer's shadow is the
/// same blob, so the plaster is drawn once and the plane shared between them.
let blobShadow = null;
let blobShadowPlane = null;
function shadowTexture() {
  if (blobShadow) return blobShadow;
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
  blobShadow = new THREE.CanvasTexture(canvas);
  return blobShadow;
}

function shadowPlane() {
  if (!blobShadowPlane) blobShadowPlane = new THREE.PlaneGeometry(0.86, 0.86);
  return blobShadowPlane;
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
  phase = 0,
  // Whether this golfer is the one on the green: their shot is a putt rolled
  // at the hole, which `hole` is in the course's own metres — { x, z }.
  putting = false,
  hole = null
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
    shadowPlane(),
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

  // The ball, on its tee in front of the club head: it lives in the course's
  // own group rather than on the golfer, so a shot can fly and roll across
  // the course while the golfer stands over the tee or bolts away from it.
  const ballGeometry = new THREE.SphereGeometry(BALL_R, 10, 8);
  const ball = new THREE.Mesh(ballGeometry, ballMat);
  ball.visible = false;
  ball.frustumCulled = false;

  let time = phase;
  let mode = 'idle'; // idle | flee | walk | look | air | settle | down | getup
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
  // Seconds of looking left at the cart that honked.
  let lookTimer = 0;

  // Playing golf: the swing's own state — 'watch' (waiting for a ball at the
  // tee), 'address' (standing over the ball), 'back' (the club taken back),
  // 'down' (the club swung down through the ball) and 'follow' (the finish
  // held, watching the shot) — and the ball's: 'tee' (on the tee), 'fly' (in
  // the air), 'roll' (rolling on the ground), 'rest' (lying where it stopped)
  // and 'sink' or 'gone' (dropped into a cup or a pond, or taken up).
  let playState = 'address';
  let playTimer = ADDRESS_MIN + Math.random() * (ADDRESS_MAX - ADDRESS_MIN);
  let playSpan = playTimer;
  let swingFrom = BALL_ANGLE;
  let swingTo = BALL_ANGLE;
  let hitDone = false;
  let ballState = 'tee';
  let ballTimer = 0;
  let bx = 0;
  let by = 0;
  let bz = 0;
  let bvx = 0;
  let bvy = 0;
  let bvz = 0;
  let sinkFrom = 0;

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

  /// Looks at the cart that honked: stands where it is, hands off the club,
  /// and turns to keep the cart in sight for a moment before going back to
  /// its game.
  function lookStep(dt, cart, layout) {
    lookTimer -= dt;
    vx = 0;
    vz = 0;
    const want = Math.atan2(cart.x - p.x, cart.z - p.z);
    turnTowards(want, 1 - Math.exp(-dt * 7));
    p.y = layout.heightAt(p.x, p.z);
    if (lookTimer <= 0) mode = 'idle';
  }

  /// Runs from the cart when it is close, walks home once it is clear — even
  /// after being thrown across the course — and otherwise stands at home.
  function roam(dt, dx, dz, dist, layout) {
    const home = golfer.home;
    const toHome = Math.hypot(home.x - p.x, home.z - p.z);
    if (dist < FLEE_RADIUS) mode = 'flee';
    else if (dist > CALM_RADIUS) mode = toHome > 0.3 ? 'walk' : 'idle';

    let goalX = 0;
    let goalZ = 0;
    let speed = 0;
    if (mode === 'flee') {
      // Runs from the cart while it is close, and settles back to a walk
      // home once it is clear again.
      goalX = dx / dist;
      goalZ = dz / dist;
      speed = RUN_SPEED;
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

  /// The club face meets the ball: off the tee it flies away on the line the
  /// golfer is aimed along, or on the green it is a putt rolled at the hole.
  function strikeBall(teeX, teeY, teeZ, yaw) {
    if (ballState !== 'tee') return;
    bx = teeX;
    by = teeY;
    bz = teeZ;
    if (putting && hole) {
      const dx = hole.x - bx;
      const dz = hole.z - bz;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.01) return;
      // Just enough pace to die at the hole, so it drops in rather than
      // rolling on past.
      const speed = Math.sqrt(2 * PUTT_DECEL * dist) + 0.12;
      bvx = (dx / dist) * speed;
      bvz = (dz / dist) * speed;
      bvy = 0;
      ballState = 'roll';
      return;
    }
    const aim = yaw + (Math.random() - 0.5) * 2 * SHOT_AIM;
    const speed = SHOT_SPEED * (0.92 + Math.random() * 0.16);
    const along = Math.cos(SHOT_LOFT) * speed;
    bvx = Math.sin(aim) * along;
    bvz = Math.cos(aim) * along;
    bvy = Math.sin(SHOT_LOFT) * speed;
    ballState = 'fly';
  }

  /// The golf the golfer is playing this frame: standing over their ball, the
  /// club taken back and swung down through it, and the finish held watching
  /// the shot — or on the green, the putt rolled to the hole. The ball flies,
  /// bounces and rolls over the course's ground and lies where it stops.
  function updateGolf(dt, layout) {
    // The ball is hung in the course's own group, beside the golfer's, so a
    // shot can fly across the course while the golfer stays at their tee.
    if (group.parent && ball.parent !== group.parent) group.parent.add(ball);

    const standing = mode === 'idle';
    const scale = group.scale.x;
    const yaw = group.rotation.y;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const teeX = p.x + (BALL_X * cos + BALL_Z * sin) * scale;
    const teeZ = p.z + (-BALL_X * sin + BALL_Z * cos) * scale;
    const teeY = layout.heightAt(teeX, teeZ) + (BALL_R + BALL_TEE) * scale;

    // ----- The ball -----
    if (ballState === 'tee') {
      // It sits on its tee in front of the golfer while they stand to it.
      bx = teeX;
      by = teeY;
      bz = teeZ;
      ball.visible = standing;
    } else if (ballState === 'fly') {
      ball.visible = true;
      bvy -= BALL_GRAVITY * dt;
      bx += bvx * dt;
      by += bvy * dt;
      bz += bvz * dt;

      const pond = pondAt(bx, bz, layout);
      if (pond && by < pond.y - 0.01) {
        // Dropped in a pond: under the water it goes and is gone.
        ballState = 'sink';
        ballTimer = SINK_TIME;
        sinkFrom = by;
        bvx = 0;
        bvy = 0;
        bvz = 0;
      } else if (Math.abs(bx) > layout.bounds.x || Math.abs(bz) > layout.bounds.z) {
        // Out at the edge of the course: it comes down there, not off the
        // world.
        bx = clamp(bx, -layout.bounds.x, layout.bounds.x);
        bz = clamp(bz, -layout.bounds.z, layout.bounds.z);
        if (bvy < 0) {
          bvx = 0;
          bvz = 0;
          bvy = 0;
          ballState = 'rest';
          ballTimer = BALL_REST_MIN + Math.random() * (BALL_REST_MAX - BALL_REST_MIN);
        }
      } else {
        const ground = layout.heightAt(bx, bz) + BALL_R;
        if (by <= ground) {
          by = ground;
          const fall = -bvy;
          bvx *= BALL_HOLD;
          bvz *= BALL_HOLD;
          if (fall < 2.4) {
            // Too slow to bounce: the grass takes it into a roll.
            bvy = 0;
            ballState = 'roll';
          } else {
            bvy = fall * BALL_BOUNCE;
          }
        }
      }
    } else if (ballState === 'roll') {
      ball.visible = true;
      let speed = Math.hypot(bvx, bvz);
      // The pace of a putt was set for the green itself: the grass takes no
      // more off it than that, while a full shot's ball the rough slows more.
      const friction = putting ? PUTT_DECEL : ROLL_FRICTION;
      if (speed > 0.001) {
        const slow = Math.min(speed, friction * dt);
        bvx -= (bvx / speed) * slow;
        bvz -= (bvz / speed) * slow;
      }
      if (!putting && speed > 0.02) {
        // Downhill the slope rolls it on, and uphill pulls it back.
        const ux = bvx / speed;
        const uz = bvz / speed;
        const behind = layout.heightAt(bx - ux, bz - uz);
        const ahead = layout.heightAt(bx + ux, bz + uz);
        const slope = clamp((ahead - behind) / 2, -1, 1);
        bvx -= ux * slope * ROLL_SLOPE * dt;
        bvz -= uz * slope * ROLL_SLOPE * dt;
      }
      bx = clamp(bx + bvx * dt, -layout.bounds.x, layout.bounds.x);
      bz = clamp(bz + bvz * dt, -layout.bounds.z, layout.bounds.z);
      by = layout.heightAt(bx, bz) + BALL_R;

      const pond = pondAt(bx, bz, layout);
      if (putting && hole && Math.hypot(bx - hole.x, bz - hole.z) < CUP_RADIUS) {
        // The putt reaches the hole: in it drops.
        ballState = 'sink';
        ballTimer = SINK_TIME;
        sinkFrom = by;
        bvx = 0;
        bvy = 0;
        bvz = 0;
      } else if (pond && by <= pond.y + 0.01) {
        ballState = 'sink';
        ballTimer = SINK_TIME;
        sinkFrom = by;
        bvx = 0;
        bvy = 0;
        bvz = 0;
      } else if (Math.hypot(bvx, bvz) < 0.22) {
        // Too slow to roll on: it lies where it stopped.
        bvx = 0;
        bvz = 0;
        ballState = 'rest';
        ballTimer = BALL_REST_MIN + Math.random() * (BALL_REST_MAX - BALL_REST_MIN);
      }
    } else if (ballState === 'rest') {
      ball.visible = true;
      ballTimer -= dt;
      if (ballTimer <= 0) {
        // The golfer takes it up and tees a fresh one.
        ballState = 'gone';
        ballTimer = BALL_GONE;
      }
    } else if (ballState === 'sink') {
      ball.visible = true;
      ballTimer -= dt;
      const k = Math.max(0, ballTimer / SINK_TIME);
      by = sinkFrom - 0.24 * (1 - k);
      if (ballTimer <= 0) {
        ballState = 'gone';
        ballTimer = BALL_GONE;
      }
    } else if (ballState === 'gone') {
      ball.visible = false;
      ballTimer -= dt;
      if (ballTimer <= 0) ballState = 'tee';
    }
    if (ballState !== 'gone') ball.position.set(bx, by, bz);

    // ----- The golfer's swing -----
    if (!standing) {
      // Bolt: the club is out of their hands and the swing stops.
      playState = 'watch';
      swing.rotation.y += (0 - swing.rotation.y) * (1 - Math.exp(-dt * 10));
      return;
    }

    if (playState === 'watch') {
      swing.rotation.y += (BALL_ANGLE - swing.rotation.y) * (1 - Math.exp(-dt * 6));
      if (ballState === 'tee') {
        playState = 'address';
        playSpan = ADDRESS_MIN + Math.random() * (ADDRESS_MAX - ADDRESS_MIN);
        playTimer = playSpan;
      }
    } else if (playState === 'address') {
      // Over the ball: the club waggles a little, waiting to be taken back.
      playTimer -= dt;
      const waggle = BALL_ANGLE + Math.sin(time * 2.6 + phase) * 0.05;
      swing.rotation.y += (waggle - swing.rotation.y) * (1 - Math.exp(-dt * 10));
      if (playTimer <= 0) {
        playState = 'back';
        swingFrom = swing.rotation.y;
        swingTo = putting ? PUTT_BACK : BACK_ANGLE;
        playSpan = BACK_MIN + Math.random() * (BACK_MAX - BACK_MIN);
        playTimer = playSpan;
      }
    } else if (playState === 'back') {
      // Taken back round the golfer, slowing to the top.
      playTimer -= dt;
      const k = 1 - Math.max(0, playTimer) / playSpan;
      swing.rotation.y = swingFrom + (swingTo - swingFrom) * ease(k);
      if (playTimer <= 0) {
        playState = 'down';
        swingFrom = swingTo;
        swingTo = putting ? -PUTT_FOLLOW : FOLLOW_ANGLE;
        playSpan = DOWN_MIN + Math.random() * (DOWN_MAX - DOWN_MIN);
        playTimer = playSpan;
        hitDone = false;
      }
    } else if (playState === 'down') {
      // Swung down, quickening through the ball to the finish.
      playTimer -= dt;
      const k = 1 - Math.max(0, playTimer) / playSpan;
      const angle = swingFrom + (swingTo - swingFrom) * (k * k);
      swing.rotation.y = angle;
      if (!hitDone && angle <= BALL_ANGLE) {
        hitDone = true;
        strikeBall(teeX, teeY, teeZ, yaw);
      }
      if (playTimer <= 0) {
        playState = 'follow';
        playSpan = FOLLOW_MIN + Math.random() * (FOLLOW_MAX - FOLLOW_MIN);
        playTimer = playSpan;
      }
    } else if (playState === 'follow') {
      // The finish held, watching the shot; and the ball is in play.
      playTimer -= dt;
      swing.rotation.y += (swingTo - swing.rotation.y) * (1 - Math.exp(-dt * 8));
      if (playTimer <= 0) playState = 'watch';
    }
  }

  // The golfer's pieces are merged wherever they move as one: the torso, the
  // head, the arms, the legs and the club each become a mesh or two rather
  // than one for every finger, so ten golfers around the course cost a
  // handful of draw calls each. The ball is left on its own, for the swing
  // to show and hide it.
  mergeModel(head);
  mergeModel(body, { skip: [ball] });
  mergeModel(club);
  for (const shoulder of shoulders) mergeModel(shoulder);
  for (const knee of knees) mergeModel(knee);

  const golfer = {
    group,
    // The soft shadow on the grass under the golfer, in the course's group.
    shadow,
    // Where the golfer stands when left alone, and the way they face there.
    home: { x: 0, z: 0, yaw: 0 },
    /// The cart's horn: a golfer within earshot stops what they are doing
    /// and turns to look at the cart that honked, following it for a moment
    /// before going back to their game. Returns whether this golfer heard
    /// it. `cart` is { x, z, heading }.
    startle(cart) {
      if (mode === 'air' || mode === 'settle' || mode === 'down' || mode === 'getup') {
        return false;
      }
      const dx = p.x - cart.x;
      const dz = p.z - cart.z;
      const dist = Math.hypot(dx, dz);
      if (dist > HORN_SCATTER) return false;
      lookTimer = LOOK_TIME;
      mode = 'look';
      vx = 0;
      vz = 0;
      return true;
    },
    /// `cart` is { x, z, heading, speed }; `layout` gives the ground and the
    /// hazards. Returns where the cart struck the golfer this frame, or null:
    /// the race reads it to feel the knock.
    update(dt, cart, layout) {
      bounds = layout.bounds;
      time += dt;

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
      } else if (mode === 'look') {
        lookStep(dt, cart, layout);
      } else {
        roam(dt, dx, dz, dist, layout);
      }

      animateLegs(dt);
      animateArms(dt);

      // Playing golf: the golfer stands over their ball and swings the club
      // down through it — or putts it to the hole on the green — while the
      // ball flies, bounces and rolls across the course.
      updateGolf(dt, layout);

      // The body leans into a run, and the head turns as the golfer stands
      // looking round between shots — or follows the ball they have struck.
      body.rotation.x = 0.13 * legAmount;
      let lookTo = mode === 'idle' ? Math.sin(time * 0.6) * 0.32 : 0;
      if (mode === 'idle' && ballState !== 'tee' && ballState !== 'gone') {
        const bearing = Math.atan2(bx - p.x, bz - p.z) - group.rotation.y;
        lookTo = clamp(Math.atan2(Math.sin(bearing), Math.cos(bearing)), -1.05, 1.05);
      }
      head.rotation.y += (lookTo - head.rotation.y) * (1 - Math.exp(-dt * 5));
      club.visible = mode === 'idle';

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

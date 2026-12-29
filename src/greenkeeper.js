// The greenkeeper: the groundskeeper's mower cart out on its round of the
// putting green, circling the fringe at a walking pace with its mower deck
// slung out in front. It is no part of the race — no rival, no collider and
// no place in the results — just a cart at work on the course while the
// race goes on around it.
//
// He is not only driving: round his round he pulls the cart in at the edge
// of the green, climbs out with his shears and trims a tuft of long grass
// in the rough beyond the fringe — leaning down to look at the grass, then
// snipping it back with the shears — before he gets back in and drives on,
// and the grass he has cut grows back as he drives on to the next.
//
// No two rounds are driven alike: he picks one of the course's greens to
// work and a way round it at random, takes two to four tufts in the rough
// round the fringe at spots clear of the path and the hazards, and when the
// circuit is done he turns and takes the next round the other way, with its
// own tufts to trim — so the same round never comes round twice.
//
// It rides on the ground the layout gives it, so it climbs and dips with the
// grass it mows, its wheels roll with the pace it goes and its front wheels
// lean into the circle. On a course with no green it stays parked out of
// sight at the start line.

import * as THREE from 'three';
import { createGolfCart, CART_WHEEL_RADIUS } from './models/golfCart.js';
import { createMonkey } from './models/monkey.js';
import { NPC_SKINS } from './models/skins.js';
import { material, part, limb } from './models/parts.js';
import { TRACK_HALF_WIDTH } from './course/layout.js';

const PACE = 4; // m/s: a walking pace round the green
const RAMP = 1.2; // m/s² until it is up to its pace
const FRINGE = 3.4; // metres off the edge of the green, out on the fringe
const STEER = 0.32; // rad its front wheels turn into the circle

// The jobs: the tufts of long grass in the rough round the green, how far
// out from the cart he steps to them and how one round of them is laid out.
const JOB_MIN = 2; // tufts he trims in a round at the least
const JOB_MAX = 4; // and at the most
const JOB_GAP = 0.75; // rad: the closest two stops of a round come round the green
const JOB_TRIES = 80; // tries to find each stop a spot clear of the path and hazards
const JOB_OFF_START = 0.35; // rad ahead of the cart the first stop of a round lies at the least
const PATH_CLEAR = 2.5; // m beyond the path's own width a stop keeps off it
const HAZARD_CLEAR = 1.8; // m beyond a hazard's edge a stop keeps off it
const SLOW_ZONE = 0.26; // rad before a job that he eases off to a crawl
const DOOR_OFFSET = 1.0; // m beside the cart's right door he steps out at
const WORK_OFFSET = 2.35; // m out from the cart he stands at the tuft
const TUFT_REACH = 0.95; // m in front of him where the tuft stands
const WORK_VARY = 0.25; // share the time spent on a tuft may run over or under

// How a job runs its course: the beat sat at the edge before he climbs out,
// the walk out to the tuft and back, the time spent trimming it, how long
// a snip takes from one cut to the next, and how far each cut takes the
// tuft down.
const PARK_TIME = 0.55; // s at the edge of the green before he climbs out
const WALK_TIME = 0.9; // s to step out to the tuft, and back to the cart
const WORK_TIME = 5.2; // s trimming the tuft with his shears
const SNIP_CYCLE = 1.2; // s: a look at the grass and two snips of the shears
const SNIP_FIRST = 0.3; // s into the work the first snip closes
const SNIP_EVERY = 0.6; // s between snips
const CUT_STEP = 0.085; // of the tuft's height each snip takes off
const TUFT_MIN = 0.34; // of its height: the shortest he trims a tuft to
const TUFT_REGROW = 6; // s the trimmed grass takes to grow back
const SHEAR_OPEN = 0.42; // rad each blade of the shears opens across the hinge

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth = (t) => {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};

// A look at the grass and two snips of the shears: he leans down to the
// tuft (lean), presses the shears in (swing), shifts his aim along it
// (turn) and opens them wide (open, 0 shut to 1 wide open) before the
// blades scissor shut on the grass.
const SNIP_KEYS = [
  { at: 0, lean: 0.46, swing: 0, turn: -0.06, open: 0.55 },
  { at: 0.1, lean: 0.54, swing: 0.02, turn: -0.02, open: 0.95 },
  { at: 0.25, lean: 0.6, swing: -0.07, turn: 0, open: 0.02 },
  { at: 0.43, lean: 0.54, swing: 0.02, turn: 0.05, open: 0.9 },
  { at: 0.75, lean: 0.6, swing: -0.07, turn: 0.08, open: 0.02 },
  { at: 0.89, lean: 0.48, swing: 0.01, turn: 0.02, open: 0.6 },
  { at: 1, lean: 0.46, swing: 0, turn: -0.06, open: 0.55 }
];

/// The groundskeeper on his feet, in the greenkeeper's own cap, shirt and
/// shorts, built from primitives like the driver in the cart. Its origin is
/// between the feet on the ground, and it faces +Z towards the tuft. The
/// shears ride in its arms, so the swing of the arms is the swing of the
/// shears and the hands stay on their handles.
function createWorker(skin) {
  const fur = material('#8b5a2b', 0.85);
  const tan = material('#eac596', 0.7);
  const shirt = material(skin.monkey.shirt, 0.7);
  const shorts = material(skin.monkey.shorts, 0.8);
  const cap = material(skin.monkey.cap, 0.5);
  const white = material('#ffffff', 0.3);
  const iris = material('#2f7fe0', 0.3);
  const dark = material('#2a1208', 0.6);
  const pink = material('#e8707f', 0.5);
  const steel = material('#b9c0c7', 0.45, { metalness: 0.4 });
  const grip = material('#d1432f', 0.6);

  const group = new THREE.Group();
  // Heading first, then the lean in the groundskeeper's own frame: leaning
  // in over the grass tips him towards it whichever way he faces.
  group.rotation.order = 'YXZ';
  const ball = (parent, radius, mat, position, scale) =>
    part(parent, new THREE.SphereGeometry(radius, 18, 12), mat, position, scale ? { scale } : {});

  // Legs standing on the ground, with a foot planted either side
  for (const side of [-1, 1]) {
    limb(group, [0.14 * side, 0.66, 0], [0.14 * side, 0.34, 0], 0.1, shorts);
    limb(group, [0.14 * side, 0.34, 0], [0.14 * side, 0.07, 0], 0.075, fur);
    part(group, new THREE.BoxGeometry(0.16, 0.08, 0.26), dark, [0.14 * side, 0.04, 0.06]);
  }

  // Body in the greenkeeper's polo, with a pale belly
  ball(group, 0.3, shirt, [0, 0.98, 0], [1, 1.15, 0.85]);
  ball(group, 0.2, tan, [0, 0.95, 0.17], [1, 1.1, 0.55]);

  // Head, face and ears, looking down at the grass
  ball(group, 0.28, fur, [0, 1.56, -0.02]);
  ball(group, 0.19, tan, [0, 1.52, 0.2], [1, 0.95, 0.6]);
  for (const side of [-1, 1]) {
    ball(group, 0.12, fur, [0.3 * side, 1.62, -0.05]);
    ball(group, 0.07, tan, [0.33 * side, 1.62, 0]);
    ball(group, 0.07, white, [0.09 * side, 1.59, 0.27]);
    ball(group, 0.04, iris, [0.09 * side, 1.59, 0.33]);
  }
  ball(group, 0.03, dark, [0, 1.52, 0.31]);
  ball(group, 0.1, dark, [0, 1.44, 0.27], [1.4, 0.55, 0.4]);
  ball(group, 0.05, pink, [0, 1.41, 0.3], [1.2, 0.5, 0.6]);

  // The trade's hard hat over its head
  part(group, new THREE.SphereGeometry(0.31, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap, [0, 1.76, -0.04], {
    scale: [1, 0.92, 1.05]
  });
  part(group, new THREE.BoxGeometry(0.1, 0.1, 0.56), cap, [0, 2.04, -0.04]);
  part(group, new THREE.BoxGeometry(0.34, 0.04, 0.2), cap, [0, 1.79, 0.24]);

  // The arms reach forward to hold the shears by their handles
  const arms = new THREE.Group();
  arms.position.set(0, 1.28, 0.03);
  group.add(arms);
  for (const side of [-1, 1]) {
    limb(arms, [0.3 * side, 0.02, 0], [0.3 * side, -0.2, 0.16], 0.07, fur);
    limb(arms, [0.3 * side, -0.2, 0.16], [0.1 * side, -0.42, 0.33], 0.065, fur);
    ball(arms, 0.075, tan, [0.1 * side, -0.44, 0.34]);
  }

  // The shears: two steel blades crossed on a hinge, a handle behind it for
  // each hand. Each blade rides in a half of its own that turns about the
  // hinge's upright, so the two scissor open and shut across the grass.
  const shears = new THREE.Group();
  shears.position.set(0, -0.46, 0.38);
  arms.add(shears);
  const halves = [];
  for (const side of [-1, 1]) {
    const half = new THREE.Group();
    shears.add(half);
    part(half, new THREE.BoxGeometry(0.075, 0.024, 0.46), steel, [0, 0, 0.19]);
    part(half, new THREE.BoxGeometry(0.05, 0.05, 0.24), grip, [0.03 * side, -0.02, -0.13], {
      rotation: [0, 0.16 * side, 0]
    });
    halves.push(half);
  }
  part(shears, new THREE.CylinderGeometry(0.032, 0.032, 0.06, 8), steel, [0, 0, 0]);

  return { group, arms, halves };
}

/// A tuft of long grass in the rough: a clump of blades, tall and coarse
/// enough that it needs trimming by hand. It is built from the ground up, so
/// the race can shorten it a snip at a time by its own scale.
function createTuft() {
  const group = new THREE.Group();
  const deep = material('#3f7a3f', 0.9);
  const light = material('#6cb857', 0.85);
  const tip = material('#96c968', 0.85);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.2;
    const h = 0.52 + ((i * 37) % 5) * 0.035;
    const r = 0.05 + ((i * 13) % 4) * 0.025;
    const blade = new THREE.Mesh(
      new THREE.ConeGeometry(0.028, h, 5),
      i % 3 === 0 ? tip : i % 2 ? light : deep
    );
    blade.position.set(Math.sin(a) * r, h * 0.48, Math.cos(a) * r);
    blade.rotation.set(Math.cos(a) * 0.22, a, -Math.sin(a) * 0.22);
    group.add(blade);
  }
  part(group, new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), deep, [0, 0.01, 0], {
    scale: [1, 0.45, 1]
  });
  return group;
}

export function createGreenkeeper(root, layout) {
  // He works one of the course's greens, whichever the round falls on.
  const greens = layout.hazards.filter((hazard) => hazard.type === 'green');
  const green = greens[Math.floor(Math.random() * greens.length)];
  const skin = NPC_SKINS.find((entry) => entry.id === 'greenkeeper');
  const kart = createGolfCart(skin);
  const driver = createMonkey(skin.monkey);
  kart.group.add(driver);
  root.add(kart.group);
  if (!green) {
    kart.group.visible = false;
    return { update() {}, kart };
  }

  const radius = Math.max(green.r + FRINGE, 6);
  // Where his round begins, the way round the green it goes and what round
  // he is on: no two starts or rounds are alike.
  let angle = Math.random() * Math.PI * 2;
  let dir = 1;
  let speed = 0;
  let round = 0;

  // The stops of the round he is on: a spot on the circle he pulls in at,
  // the door on its right side he steps out at, the spot he stands at in
  // the rough, and the tuft of long grass he trims there. Laid out afresh
  // for every round.
  let jobs = [];

  // Where his round and his job have got to: driving on, parked at a job,
  // stepping out to its tuft, trimming it, or stepping back into the cart.
  let state = 'drive';
  let timer = 0;
  let jobIndex = 0;

  // The tufts he trims back with the shears, each growing back again once
  // he has driven on from it. A fresh round moves them out to its own stops;
  // any it does not use wait out of sight.
  const tufts = [];
  for (let i = 0; i < JOB_MAX; i++) {
    const group = createTuft();
    group.visible = false;
    root.add(group);
    tufts.push({ group, trim: 1, base: 1 });
  }

  // The groundskeeper on his feet, hidden in the cart until he climbs out,
  // facing the tuft across the rough.
  const worker = createWorker(skin);
  worker.group.visible = false;
  root.add(worker.group);

  /// Whether (x, z) is open grass a stop can stand on: clear of the path,
  /// off the course's edge and clear of every hazard but the green he works.
  function spotClear(x, z) {
    if (Math.abs(x) > layout.bounds.x - 5 || Math.abs(z) > layout.bounds.z - 5) return false;
    if (layout.nearest(x, z).dist < TRACK_HALF_WIDTH + PATH_CLEAR) return false;
    for (const hazard of layout.hazards) {
      if (hazard === green) continue;
      const dx = x - hazard.x;
      const dz = z - hazard.z;
      const need = hazard.r + HAZARD_CLEAR;
      if (dx * dx + dz * dz < need * need) return false;
    }
    return true;
  }

  /// Lays out a fresh round: the other way round the green from the last
  /// one, and two to four new stops round the fringe, at spots clear of the
  /// path and the hazards and ordered the way the cart will come to them
  /// from where it stands. The tufts are moved out to its stops, a taller or
  /// shorter clump at each, and each stop takes a different time to trim.
  function planRound() {
    dir = round === 0 ? (Math.random() < 0.5 ? 1 : -1) : -dir;
    round += 1;
    const wanted = JOB_MIN + Math.floor(Math.random() * (JOB_MAX - JOB_MIN + 1));
    const aheadOf = (a) => ((((a - angle) * dir) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const stops = [];
    for (let tries = 0; tries < JOB_TRIES && stops.length < wanted; tries++) {
      const a = Math.random() * Math.PI * 2;
      // The first stop of a new round is not right where the cart stands,
      // and no two stops of a round come too close round the green.
      if (round > 1 && aheadOf(a) < JOB_OFF_START) continue;
      let spread = true;
      for (const other of stops) {
        if (Math.abs(angleDelta(a, other)) < JOB_GAP) {
          spread = false;
          break;
        }
      }
      if (!spread) continue;
      const cartX = green.x + Math.cos(a) * radius;
      const cartZ = green.z + Math.sin(a) * radius;
      const outX = Math.cos(a);
      const outZ = Math.sin(a);
      const workX = cartX + outX * WORK_OFFSET;
      const workZ = cartZ + outZ * WORK_OFFSET;
      const tuftX = cartX + outX * (WORK_OFFSET + TUFT_REACH);
      const tuftZ = cartZ + outZ * (WORK_OFFSET + TUFT_REACH);
      if (!spotClear(workX, workZ) || !spotClear(tuftX, tuftZ)) continue;
      stops.push(a);
    }
    // A stop that could find no clear spot at random falls back to steps on
    // round the circle from where the cart stands, so the round always has
    // work in it.
    for (let k = 0; stops.length < JOB_MIN && k < JOB_MAX; k++) {
      let a = angle;
      for (let n = 0; n < 8; n++) {
        const step = JOB_OFF_START + 0.6 + n * 0.45 + k * 0.7;
        a = ((((angle + dir * step) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
        if (stops.some((other) => Math.abs(angleDelta(a, other)) < JOB_GAP)) continue;
        const tuftX = green.x + Math.cos(a) * (radius + WORK_OFFSET + TUFT_REACH);
        const tuftZ = green.z + Math.sin(a) * (radius + WORK_OFFSET + TUFT_REACH);
        if (spotClear(tuftX, tuftZ)) break;
      }
      if (stops.some((other) => Math.abs(angleDelta(a, other)) < JOB_GAP)) continue;
      stops.push(a);
    }
    jobs = stops.map((a) => {
      const cartX = green.x + Math.cos(a) * radius;
      const cartZ = green.z + Math.sin(a) * radius;
      const outX = Math.cos(a);
      const outZ = Math.sin(a);
      return {
        angle: a,
        cartX,
        cartZ,
        doorX: cartX + outX * DOOR_OFFSET,
        doorZ: cartZ + outZ * DOOR_OFFSET,
        workX: cartX + outX * WORK_OFFSET,
        workZ: cartZ + outZ * WORK_OFFSET,
        tuftX: cartX + outX * (WORK_OFFSET + TUFT_REACH),
        tuftZ: cartZ + outZ * (WORK_OFFSET + TUFT_REACH),
        // Facing out from the green, over the tuft in the rough
        heading: Math.PI / 2 - a,
        // Some tufts take longer to trim than others
        workTime: WORK_TIME * (1 - WORK_VARY + Math.random() * WORK_VARY * 2)
      };
    });
    jobs.sort((p, q) => aheadOf(p.angle) - aheadOf(q.angle));
    jobIndex = 0;
    for (let i = 0; i < tufts.length; i++) {
      const tuft = tufts[i];
      if (i >= jobs.length) {
        tuft.group.visible = false;
        continue;
      }
      const job = jobs[i];
      tuft.group.visible = true;
      tuft.group.position.set(job.tuftX, layout.heightAt(job.tuftX, job.tuftZ), job.tuftZ);
      tuft.base = 0.78 + Math.random() * 0.5;
      tuft.trim = 1;
      tuft.group.scale.y = tuft.base;
    }
  }

  /// Moves him one frame on round the green: up to his pace — easing off
  /// as he comes round to a job — his spot on the circle and on the ground
  /// there, nose along the circle and wheels rolling. At the job he pulls
  /// in, stops and climbs out.
  function drive(dt) {
    const job = jobs[jobIndex];
    if (!job) return;
    const rem = (((((job.angle - angle) * dir) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    const target = rem < SLOW_ZONE
      ? Math.max(0.8, PACE * (rem / SLOW_ZONE))
      : PACE;
    speed = target > speed
      ? Math.min(target, speed + RAMP * dt)
      : Math.max(target, speed - 3.5 * dt);
    const step = (speed * dt) / radius;
    if (rem <= step + 1e-5 && speed > 0.05) {
      // At the job: his round stops here while he sees to the tuft.
      angle = job.angle;
      speed = 0;
      state = 'park';
      timer = 0;
      for (const pivot of kart.frontPivots) pivot.rotation.y = 0;
      placeCart(angle);
      return;
    }
    angle += step * dir;
    placeCart(angle);
    for (const pivot of kart.frontPivots) pivot.rotation.y = -STEER * dir;
    for (const spin of kart.spins) spin.rotation.x += (speed * dt) / CART_WHEEL_RADIUS;
  }

  /// The cart where its round has it: on the circle round the green, on the
  /// ground there, nose along the circle and tilted with the slope under it.
  function placeCart(at) {
    const x = green.x + Math.cos(at) * radius;
    const z = green.z + Math.sin(at) * radius;
    // The way along the circle, in the direction it is going round it.
    const heading = Math.atan2(-Math.sin(at) * dir, Math.cos(at) * dir);
    const y = layout.heightAt(x, z);
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const ahead = layout.heightAt(x + fx * 1.1, z + fz * 1.1);
    const behind = layout.heightAt(x - fx * 1.1, z - fz * 1.1);
    const pitch = Math.atan2(ahead - behind, 2.2);
    kart.group.position.set(x, y, z);
    kart.group.rotation.set(-pitch, heading, 0);
  }

  /// The groundskeeper on his feet at (x, z), on the ground there.
  function placeWorker(x, z) {
    worker.group.position.set(x, layout.heightAt(x, z), z);
  }

  /// One snip of the shears, from the look at the grass to the blades
  /// closing on it: he leans down to the tuft, presses in, shifts his aim
  /// along it, and opens the blades wide before they scissor shut.
  /// `time` is how long into the work he is.
  function snipWork(time) {
    const t = (time % SNIP_CYCLE) / SNIP_CYCLE;
    let i = 0;
    while (i < SNIP_KEYS.length - 2 && t > SNIP_KEYS[i + 1].at) i++;
    const a = SNIP_KEYS[i];
    const b = SNIP_KEYS[i + 1];
    const f = smooth((t - a.at) / (b.at - a.at));
    const lean = a.lean + (b.lean - a.lean) * f;
    const swing = a.swing + (b.swing - a.swing) * f;
    const turn = a.turn + (b.turn - a.turn) * f;
    const open = a.open + (b.open - a.open) * f;
    worker.group.rotation.x = lean;
    worker.group.rotation.y = jobs[jobIndex].heading + turn;
    worker.arms.rotation.x = swing;
    worker.halves[0].rotation.y = open * SHEAR_OPEN;
    worker.halves[1].rotation.y = -open * SHEAR_OPEN;
  }

  /// Puts the shears back in his hands at rest and him upright, for the walk
  /// out to the tuft and back to the cart.
  function restWorker() {
    worker.group.rotation.x = 0;
    worker.group.rotation.y = jobs[jobIndex].heading;
    worker.arms.rotation.x = 0;
    worker.halves[0].rotation.y = SHEAR_OPEN * 0.6;
    worker.halves[1].rotation.y = -SHEAR_OPEN * 0.6;
  }

  /// The tufts: the one he is working on is snipped shorter with each pass of
  /// the shears, down to the shortest he leaves it, and every other grows
  /// back again.
  function updateTufts(dt) {
    for (let i = 0; i < tufts.length; i++) {
      const tuft = tufts[i];
      let target = 1;
      if (state === 'work' && i === jobIndex) {
        const cuts = timer < SNIP_FIRST
          ? 0
          : Math.floor((timer - SNIP_FIRST) / SNIP_EVERY) + 1;
        target = Math.max(TUFT_MIN, 1 - cuts * CUT_STEP);
      }
      if (target < tuft.trim) tuft.trim = Math.max(target, tuft.trim - dt * 3);
      else tuft.trim = Math.min(target, tuft.trim + dt / TUFT_REGROW);
      tuft.group.scale.y = tuft.base * tuft.trim;
    }
  }

  function update(dt) {
    if (state === 'drive') {
      drive(dt);
    } else {
      timer += dt;
      const job = jobs[jobIndex];
      if (state === 'park') {
        // Sat at the edge a beat: he climbs out of the cart with his shears,
        // and the driver's seat is empty behind him.
        if (timer >= PARK_TIME) {
          state = 'out';
          timer = 0;
          driver.visible = false;
          restWorker();
          placeWorker(job.doorX, job.doorZ);
          worker.group.visible = true;
        }
      } else if (state === 'out') {
        // Out from beside the cart to the tuft, his shears in his hands.
        const k = smooth(timer / WALK_TIME);
        placeWorker(job.doorX + (job.workX - job.doorX) * k, job.doorZ + (job.workZ - job.doorZ) * k);
        if (timer >= WALK_TIME) {
          state = 'work';
          timer = 0;
        }
      } else if (state === 'work') {
        // Trimming the tuft: he leans down to look at the grass and snips it
        // back with the shears.
        placeWorker(job.workX, job.workZ);
        snipWork(timer);
        if (timer >= job.workTime) {
          state = 'back';
          timer = 0;
          restWorker();
        }
      } else if (state === 'back') {
        // Back to the cart and in behind the wheel, his round goes on to
        // the next tuft round the green.
        const k = smooth(timer / WALK_TIME);
        placeWorker(job.workX + (job.doorX - job.workX) * k, job.workZ + (job.doorZ - job.workZ) * k);
        if (timer >= WALK_TIME) {
          state = 'drive';
          timer = 0;
          worker.group.visible = false;
          driver.visible = true;
          speed = 0;
          // On to the next stop of the round, or — the round complete — to
          // a fresh one, the other way round the green.
          if (jobIndex + 1 < jobs.length) jobIndex += 1;
          else planRound();
        }
      }
    }
    updateTufts(dt);
  }

  // His first round: laid out from where he starts, the cart on the circle
  // and heading round it.
  planRound();
  placeCart(angle);

  return { update, kart };
}

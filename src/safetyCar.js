// The safety car: a marshal's cart in safety yellow, waiting on the shoulder
// just behind the start line. When the player is in trouble — held still
// against something, or over on its side — it comes out along the cart path,
// hooks the cart up and sets it back on its wheels, then drives home to its
// post with its amber lamps flashing all the way.
//
// It drives the route rather than cutting across the fairway, so it can reach
// a cart lying out in the rough: its place is a point on the path, the way a
// rival's is, and it takes whichever way round the loop is shorter. A cart
// that is off the path itself is reached to the end: the car pulls up on the
// path beside it, leaves the path there and drives straight out over the
// ground to it, then backs onto the path to go home. The scene decides when
// it is called and what a rescue does to the cart — this file is the cart,
// the lamps and the driving.

import * as THREE from 'three';
import { smoothstep, TRACK_HALF_WIDTH } from './course/layout.js';
import { createGolfCart, CART_WHEEL_RADIUS } from './models/golfCart.js';
import { createMonkey } from './models/monkey.js';
import { material, part } from './models/parts.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// The cart itself: the groundskeeper's utility body, painted safety yellow
// with white and black hazard chevrons down its flanks and a bar of amber
// lamps over the cab. The driver wears the same yellow.
const SAFETY_SKIN = {
  name: 'Safety',
  body: 'utility',
  paint: '#f2c230',
  roof: '#fffdf4',
  trim: '#20242b',
  accent: '#f6f3e9',
  seat: '#e8e2d2',
  livery: 'hazard'
};

// Its post beside the start line, and how it drives. It is out to a cart
// lying on its side in a breath: the cart is stopped on the course while it
// waits, so it does not keep a driver waiting on the clock.
const POST_BEHIND = 15; // metres behind the start line
const POST_SIDE = 1; // the shoulder it waits on
const POST_OFFSET = 4.6; // metres out from the path's centre line there
const MERGE = 9; // metres over which it pulls onto the path
const TOP_SPEED = 40; // m/s: well quicker than the player's cart, to reach it
const ACCEL = 26;
const BRAKE = 26;
const ARRIVE = 3.2; // metres short of the cart it is helping
const OFF_PATH = TRACK_HALF_WIDTH; // metres from the path beyond which a cart is off it
const WORK_TIME = 1.35; // seconds it takes to get a cart back on its wheels
const BEACON_RATE = 9; // rad/s the lamps flash at

/// Builds the safety car into `root`. `onRescue(reason)` is called once it has
/// hooked the cart up, with the reason it was called ('stuck' or 'tipped'), so
/// the scene can set the cart back on the road.
export function createSafetyCar(root, layout, { onRescue } = {}) {
  // The length of one sample of the path, to turn places on the route into
  // metres.
  let length = 0;
  for (let i = 0; i < layout.count; i++) {
    const a = layout.points[i];
    const b = layout.points[(i + 1) % layout.count];
    length += Math.hypot(b.x - a.x, b.z - a.z);
  }
  const sampleMetres = length / layout.count;
  const count = layout.count;

  const group = new THREE.Group();
  const kart = createGolfCart(SAFETY_SKIN);
  kart.group.add(createMonkey({
    shirt: SAFETY_SKIN.paint,
    cap: SAFETY_SKIN.trim,
    shorts: SAFETY_SKIN.accent
  }));

  // A bar of amber lamps over the cab, and the glow around them: the one
  // thing on the course that says something is coming to help.
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#ffd166',
    emissive: '#ff9500',
    emissiveIntensity: 1.6,
    roughness: 0.4
  });
  part(kart.group, new THREE.BoxGeometry(0.88, 0.08, 0.22), material('#20242b', 0.6), [0, 2.39, 0.16]);
  for (const side of [-1, 1]) {
    part(kart.group, new THREE.SphereGeometry(0.08, 10, 8), lampMat, [side * 0.3, 2.44, 0.16], {
      scale: [1, 0.7, 1]
    });
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: lampGlow(),
    color: '#ffb703',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  halo.position.set(0, 2.5, 0.16);
  halo.scale.setScalar(2.2);
  kart.group.add(halo);

  group.add(kart.group);
  root.add(group);

  // Where on the path it waits: just behind the start line, so the grid is
  // empty in front of the player when the race begins.
  const postTravel = wrapSample(-POST_BEHIND / sampleMetres);

  // Its own place on the route, its speed, and the mode it is in: waiting at
  // its post, coming out to a cart, working on it, or driving home. Off the
  // path it is driving straight over the ground either out to the cart
  // (`offTarget` 'cart') or back to the spot it left the path from ('path');
  // `playerX`/`playerZ` are the cart's actual place.
  let sample = postTravel;
  let speed = 0;
  let heading = 0;
  let x = 0;
  let z = 0;
  let mode = 'post';
  let timer = 0;
  let reason = 'stuck';
  let beacon = 0;
  let targetTravel = postTravel;
  let offPath = false;
  let offTarget = 'cart';
  let backX = 0;
  let backZ = 0;
  let backSample = postTravel;
  let playerX = 0;
  let playerZ = 0;

  const pathPoint = { x: 0, z: 0, tx: 0, tz: 0, nx: 0, nz: 0 };
  const goalPoint = { x: 0, z: 0, tx: 0, tz: 0, nx: 0, nz: 0 };

  /// A place on the route, wrapped onto the loop.
  function wrapSample(along) {
    return ((along % count) + count) % count;
  }

  /// The shortest way round the loop from one place to another, in samples:
  /// positive forwards along the race, negative the other way.
  function shortest(from, to) {
    let d = to - from;
    while (d > count / 2) d -= count;
    while (d < -count / 2) d += count;
    return d;
  }

  /// The path at a fraction of a sample `along`: its point, its direction of
  /// travel and the normal to the right of it. Written into `out`.
  function readPath(along, out) {
    const wrapped = wrapSample(along);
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

  /// Where (x, z) is along the route: the sample it lies after, plus how far
  /// along that sample it is.
  function travelOf(px, pz) {
    const near = layout.nearest(px, pz);
    let best = near.index;
    let bestDistance = Infinity;
    for (let k = -1; k <= 1; k++) {
      const i = ((near.index + k) % count + count) % count;
      const a = layout.points[i];
      const b = layout.points[(i + 1) % count];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length2 = dx * dx + dz * dz;
      const t = length2 > 0
        ? Math.min(1, Math.max(0, ((px - a.x) * dx + (pz - a.z) * dz) / length2))
        : 0;
      const d = ((a.x + dx * t - px) ** 2 + (a.z + dz * t - pz) ** 2);
      if (d < bestDistance) {
        bestDistance = d;
        best = i + t;
      }
    }
    return best;
  }

  /// Puts the cart on the ground where it is — the path when it is on it, or
  /// the spot it has driven to off it — pitched with the slope under it, and
  /// rolls its wheels with its speed.
  function pose(dt) {
    if (!offPath) {
      readPath(sample, pathPoint);
      // Parked on the shoulder at its post, on the path whenever it is out on
      // a call, easing from one to the other as it leaves and comes home.
      const away = Math.abs(shortest(sample, postTravel)) * sampleMetres;
      const merge = mode === 'post' ? 0 : smoothstep(0, MERGE, away);
      const offset = POST_SIDE * POST_OFFSET * (1 - merge);
      x = pathPoint.x + pathPoint.nx * offset;
      z = pathPoint.z + pathPoint.nz * offset;
    }
    const y = layout.heightAt(x, z);

    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const ahead = layout.heightAt(x + fx * 1.2, z + fz * 1.2);
    const behind = layout.heightAt(x - fx * 1.2, z - fz * 1.2);
    const pitch = Math.atan2(ahead - behind, 2.4);

    kart.group.position.set(x, y, z);
    kart.group.rotation.set(-pitch, heading, 0);
    for (const spin of kart.spins) spin.rotation.x += (speed * dt) / CART_WHEEL_RADIUS;
  }

  /// Turns towards the way it is travelling along the route.
  function steerAlong(dir, dt) {
    readPath(sample, pathPoint);
    const want = Math.atan2(pathPoint.tx * dir, pathPoint.tz * dir);
    heading += angleDelta(want, heading) * (1 - Math.exp(-dt * 9));
  }

  /// Drives along the route towards `destination` (a place in samples), and
  /// returns how many metres are left. It eases off as it arrives, so it stops
  /// beside the cart it is helping rather than driving into it.
  function driveTo(destination, dt, stopShort) {
    const diff = shortest(sample, destination);
    const dir = Math.sign(diff) || 1;
    const room = Math.max(0, Math.abs(diff) * sampleMetres - stopShort);
    const goal = Math.min(TOP_SPEED, Math.sqrt(2 * BRAKE * room));
    speed = clamp(speed + clamp(goal - speed, -BRAKE * dt, ACCEL * dt), 0, TOP_SPEED);
    sample = wrapSample(sample + (dir * speed * dt) / sampleMetres);
    steerAlong(dir, dt);
    return Math.abs(diff) * sampleMetres;
  }

  /// Drives straight over the ground towards (tx, tz), off the cart path and
  /// over the grass to a cart lying out there: it turns towards the spot,
  /// eases off as it arrives and stops `stopShort` metres short of it.
  /// Returns the metres left to go, less the stop.
  function driveAcross(tx, tz, dt, stopShort) {
    const dx = tx - x;
    const dz = tz - z;
    const dist = Math.hypot(dx, dz);
    const room = Math.max(0, dist - stopShort);
    const goal = Math.min(TOP_SPEED, Math.sqrt(2 * BRAKE * room));
    speed = clamp(speed + clamp(goal - speed, -BRAKE * dt, ACCEL * dt), 0, TOP_SPEED);
    if (dist > 0.001) {
      const want = Math.atan2(dx, dz);
      heading += angleDelta(want, heading) * (1 - Math.exp(-dt * 9));
      const step = Math.min(dist, speed * dt);
      x += (dx / dist) * step;
      z += (dz / dist) * step;
    }
    return room;
  }

  /// Sends it out to a cart in trouble. A call while it is already coming or
  /// working only updates the reason and the cart's place; a call while it is
  /// driving home turns it round, because the cart it just helped is in
  /// trouble again — off the path it gets back on the path first, then
  /// follows it out to the cart.
  function call(px, pz, why = 'stuck') {
    reason = why;
    playerX = px;
    playerZ = pz;
    targetTravel = travelOf(px, pz);
    if (mode === 'coming' || mode === 'working') return;
    if (offPath) offTarget = 'path';
    mode = 'coming';
    timer = 0;
  }

  /// The call is off: a cart that has driven on by itself no longer needs
  /// it, so unless it has already reached the cart it turns round and heads
  /// home. A cart it is working on, or one it is parked at, is left as is.
  function cancel() {
    if (mode === 'coming') {
      mode = 'leaving';
      timer = 0;
    }
  }

  function update(dt, player) {
    beacon += dt * (mode === 'post' ? 2 : BEACON_RATE);
    const flashing = mode !== 'post';
    const pulse = 0.5 + 0.5 * Math.sin(beacon);
    lampMat.emissiveIntensity = flashing ? 0.7 + pulse * 2.4 : 0.25;
    halo.material.opacity = flashing ? 0.12 + pulse * 0.4 : 0;

    if (mode === 'post') {
      speed = 0;
      pose(dt);
      return;
    }

    if (mode === 'coming') {
      // The cart it is helping may still be rolling, so it is followed along
      // the route as it moves, and off the path straight to its place.
      if (player) {
        playerX = player.x;
        playerZ = player.z;
      }
      targetTravel = travelOf(playerX, playerZ);
      readPath(targetTravel, goalPoint);
      const off = Math.hypot(playerX - goalPoint.x, playerZ - goalPoint.z);

      if (offPath) {
        if (offTarget === 'path') {
          // Called away while it was driving home and still off the path:
          // back onto the path first, then out to the cart along it.
          const room = driveAcross(backX, backZ, dt, 0.3);
          if (room <= 0.8 && speed < 1) {
            offPath = false;
            sample = backSample;
            speed = 0;
          }
        } else {
          // Off the path and heading straight for the cart itself, which
          // it reaches wherever it lies — in the rough, a bunker or a pond.
          const room = driveAcross(playerX, playerZ, dt, ARRIVE);
          if (room <= 0.8 && speed < 0.9) {
            // Stopped just short of the cart: it hooks up from there rather
            // than driving into it.
            mode = 'working';
            speed = 0;
            timer = 0;
          }
        }
        pose(dt);
        return;
      }

      if (off > OFF_PATH) {
        // The cart lies off the cart path: drive along the path to the spot
        // nearest it, then leave the path there and go straight out to it.
        const left = driveTo(targetTravel, dt, 0.4);
        pose(dt);
        if (left <= 1.2 && speed < 0.9) {
          offPath = true;
          offTarget = 'cart';
          backX = x;
          backZ = z;
          backSample = sample;
          speed = 0;
        }
        return;
      }

      const left = driveTo(targetTravel, dt, ARRIVE);
      if (left <= ARRIVE + 0.8 && speed < 0.9) {
        // Stopped just short of the cart: it hooks up from there rather
        // than driving into it.
        mode = 'working';
        speed = 0;
        timer = 0;
      }
      pose(dt);
      return;
    }

    if (mode === 'working') {
      speed = Math.max(0, speed - BRAKE * dt);
      timer += dt;
      if (timer >= WORK_TIME) {
        onRescue?.(reason);
        mode = 'leaving';
        timer = 0;
      }
      pose(dt);
      return;
    }

    // Leaving: off the path it backs onto the spot it left from first, then
    // home along the path to its post, where it parks on the shoulder.
    if (offPath) {
      const room = driveAcross(backX, backZ, dt, 0.3);
      if (room <= 0.8 && speed < 1) {
        offPath = false;
        sample = backSample;
        speed = 0;
      }
      pose(dt);
      return;
    }
    const left = driveTo(postTravel, dt, 0.4);
    if (left <= 1 && speed < 0.6) {
      mode = 'post';
      speed = 0;
      sample = postTravel;
      readPath(sample, pathPoint);
      heading = Math.atan2(pathPoint.tx, pathPoint.tz);
    }
    pose(dt);
  }

  /// Back to its post, waiting, with the race about to start again.
  function reset() {
    mode = 'post';
    sample = postTravel;
    speed = 0;
    timer = 0;
    reason = 'stuck';
    offPath = false;
    offTarget = 'cart';
    backSample = postTravel;
    readPath(sample, pathPoint);
    heading = Math.atan2(pathPoint.tx, pathPoint.tz);
    pose(1);
  }

  reset();

  return {
    group,
    get x() { return x; },
    get z() { return z; },
    /// Whether it is out of its post: on its way to a cart, working on one,
    /// or on its way home again.
    get busy() { return mode !== 'post'; },
    /// Whether it has reached the cart and is setting it back down.
    get working() { return mode === 'working'; },
    /// Whether it has left the cart path to reach the cart, or to get back
    /// onto the path from where it lies.
    get offPath() { return offPath; },
    call,
    cancel,
    update,
    reset
  };
}

/// A soft round blob of light, for the glow around the amber lamps.
function lampGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

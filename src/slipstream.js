// The slipstream: tucking in close behind a rival at speed for a breath curls
// the wake into a slipstream that nudges the player's cart along. Its top
// speed lifts a little for as long as the cart stays tucked in, and lets go
// the moment the cart pulls out or drops away. A swirl of streaming air lines
// pulls past the cart while it holds, brightening as the wake's charge of the
// boost meter climbs. A time attack or a free drive has no rival to sit
// behind, so none forms.
//
// The scene reads its cart and the rivals ({ x, z, heading, speed } each, and
// the cart's y for the swirl's height) every frame, along with how charged the
// boost meter is; it is the race's own and never touches the meter or a clean
// pass itself.

import * as THREE from 'three';

// Tucked in: behind a rival along its own heading, close enough to feel the
// air off its tail and near enough to one side of it.
const TUCK_BACK = 9; // m behind the rival: the wake still reaches this far
const TUCK_NEAR = 1.5; // m behind the rival: closer is a nudge, not a wake
const TUCK_SIDE = 2.4; // m to one side of the rival's tail
const TUCK_SPEED = 4.5; // m/s: a cart slower than this feels no wake
const WAKE_SPEED = 2.5; // m/s: nor does a rival slower than this leave one

// A breath: how long the cart holds its place in the wake before the
// slipstream curls into being.
const BREATH_TIME = 1.1; // s

// What the slipstream gives, and the swirl it shows.
const SLIP_LIFT = 2.2; // m/s added to the cart's top speed
const SLIP_NUDGE = 2.4; // m/s² the wake pushes the cart along with
const SLIP_RISE = 3.2; // how quickly the slipstream gathers as it curls in
const SLIP_FADE = 6.0; // how quickly the swirl fades as the cart pulls out
const STREAKS = 34; // the air lines in the swirl
const SWIRL_RADIUS = 1.05; // m around the cart: the innermost air line
const SWIRL_SPREAD = 1.55; // m the lines fan out to around it
const SWIRL_SPIN_MIN = 5.5; // rad/s the lines wheel around the cart
const SWIRL_SPIN_MAX = 8.5;
const SWIRL_FLAT = 0.62; // the swirl is a little wider than it is tall

// The swirl as the boost meter charges: its air lines brighten from the pale
// lines it has always shown to a bright white as the charge climbs to full.
const SWIRL_DIM = '#e9f6ff'; // the swirl with no charge behind it
const SWIRL_BRIGHT = '#ffffff'; // and at a full meter
const SWIRL_OPACITY_DIM = 0.34;
const SWIRL_OPACITY_BRIGHT = 0.9;
const SWIRL_LIT_RISE = 5; // how quickly the lines take on the meter's charge

export class Slipstream {
  constructor() {
    // How much of the lift the cart has this frame, 0 to SLIP_LIFT: it
    // gathers over a breath while the cart stays tucked in, and lets go the
    // moment the cart pulls out or drops away.
    this.lift = 0;
    this.nudge = 0;
    this.active = false;
    this.tucked = false;
    this.tuckTimer = 0;
    // How strongly the swirl shows, eased rather than snapped.
    this.strength = 0;
    // How lit the swirl is by the meter's charge, 0 to 1, eased the same way.
    this.glow = 0;

    this.dummy = new THREE.Object3D();
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.target = new THREE.Vector3();

    const mat = new THREE.MeshBasicMaterial({
      color: SWIRL_DIM,
      transparent: true,
      opacity: SWIRL_OPACITY_DIM,
      depthWrite: false
    });
    this.mat = mat;
    this.dimColor = new THREE.Color(SWIRL_DIM);
    this.brightColor = new THREE.Color(SWIRL_BRIGHT);
    // The matrices move every frame, so the mesh is never culled away.
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 1), mat, STREAKS);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;

    this.group = new THREE.Group();
    this.group.add(this.mesh);
    this.streaks = [];
    for (let i = 0; i < STREAKS; i++) this.streaks.push(this.spawn(true));
  }

  /// One air line in the swirl: where it sits around the cart's tail, how far
  /// back it has pulled, how widely it wheels and how long it is.
  spawn(anywhere = false) {
    return {
      angle: Math.random() * Math.PI * 2,
      radius: SWIRL_RADIUS + Math.random() * SWIRL_SPREAD,
      ahead: anywhere ? 8 - Math.random() * 16 : 5 + Math.random() * 3,
      spin: (Math.random() < 0.5 ? -1 : 1) * (SWIRL_SPIN_MIN + Math.random() * (SWIRL_SPIN_MAX - SWIRL_SPIN_MIN)),
      len: 1.2 + Math.random() * 2.2
    };
  }

  /// Whether the cart is tucked in behind a rival: behind it along the
  /// rival's own heading, within the wake's reach and to one side of its
  /// tail, with both carts rolling. Returns whether there is a rival to
  /// tuck in behind at all — a time attack or a free drive has none.
  findWake(cart, racers) {
    if (!Array.isArray(racers) || racers.length === 0) return false;
    if (Math.abs(cart.speed) < TUCK_SPEED) return false;

    for (const racer of racers) {
      if (Math.abs(racer.speed) < WAKE_SPEED) continue;
      const dx = cart.x - racer.x;
      const dz = cart.z - racer.z;
      const fx = Math.sin(racer.heading);
      const fz = Math.cos(racer.heading);
      // Behind the rival along its own heading reads negative.
      const along = dx * fx + dz * fz;
      if (along > -TUCK_NEAR || along < -TUCK_BACK) continue;
      const across = dx * fz - dz * fx;
      if (Math.abs(across) > TUCK_SIDE) continue;
      return true;
    }
    return false;
  }

  /// One frame of the slipstream: `cart` is the player's { x, z, y, heading,
  /// speed }, `racers` the rivals' the same shape, or null when the race has
  /// none to sit behind, and `meter` how charged the boost meter is, 0 to 1.
  /// Sets `tucked`, `active`, `lift` and `nudge`, and streams the swirl past
  /// the cart while it holds, brightening it as the charge climbs.
  update(dt, cart, racers, meter = 0) {
    this.tucked = this.findWake(cart, racers);
    if (this.tucked) {
      this.tuckTimer += dt;
      if (this.tuckTimer >= BREATH_TIME) this.active = true;
    } else {
      // Pulled out or dropped away: the breath is over and the slipstream
      // lets go at once.
      this.tuckTimer = 0;
      this.active = false;
    }

    if (this.active) {
      // It curls in over a moment rather than snapping on.
      this.lift += (SLIP_LIFT - this.lift) * (1 - Math.exp(-dt * SLIP_RISE));
    } else {
      this.lift = 0;
    }
    this.nudge = SLIP_NUDGE * (this.lift / SLIP_LIFT);

    const show = this.active || this.lift > 0.05;
    this.strength += ((show ? 1 : 0) - this.strength) * (1 - Math.exp(-dt * SLIP_FADE));
    // The meter's charge shows in the swirl: the air lines brighten as the
    // charge climbs while the slipstream holds, and dim again once it lets go.
    const lit = this.active ? Math.min(1, Math.max(0, meter)) : 0;
    this.glow += (lit - this.glow) * (1 - Math.exp(-dt * SWIRL_LIT_RISE));
    this.mat.color.copy(this.dimColor).lerp(this.brightColor, this.glow);
    this.mat.opacity = SWIRL_OPACITY_DIM + (SWIRL_OPACITY_BRIGHT - SWIRL_OPACITY_DIM) * this.glow;
    this.mesh.visible = this.strength > 0.02;
    if (!this.mesh.visible) return;

    this.forward.set(Math.sin(cart.heading), 0, Math.cos(cart.heading));
    this.right.set(this.forward.z, 0, -this.forward.x);
    const speed = Math.max(0, cart.speed);
    const y = cart.y + 1.15;

    for (let i = 0; i < this.streaks.length; i++) {
      const streak = this.streaks[i];
      // The swirl wheels round the cart while its air pulls past it: back
      // along the cart's own heading, faster the quicker the cart rolls.
      streak.angle += streak.spin * dt;
      streak.ahead -= (speed + 3) * dt;
      if (streak.ahead < -7) Object.assign(streak, this.spawn());

      const cos = Math.cos(streak.angle);
      const sin = Math.sin(streak.angle);
      const radius = streak.radius * this.strength;
      const x = cart.x + this.forward.x * streak.ahead + this.right.x * cos * radius;
      const z = cart.z + this.forward.z * streak.ahead + this.right.z * cos * radius;
      const height = y + sin * radius * SWIRL_FLAT;

      // Along the swirl: the way round the tail it is turning, swept back
      // past the cart.
      const tx = this.right.x * -sin - this.forward.x * 0.85;
      const tz = this.right.z * -sin - this.forward.z * 0.85;
      this.dummy.position.set(x, height, z);
      this.target.set(x + tx, height + cos * 0.45, z + tz);
      this.dummy.lookAt(this.target);
      this.dummy.scale.set(this.strength, this.strength, streak.len);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /// Clears the slipstream at a restart: the breath, the lift and the swirl
  /// all start again.
  reset() {
    this.lift = 0;
    this.nudge = 0;
    this.active = false;
    this.tucked = false;
    this.tuckTimer = 0;
    this.strength = 0;
    this.glow = 0;
    this.mat.color.copy(this.dimColor);
    this.mat.opacity = SWIRL_OPACITY_DIM;
    this.mesh.visible = false;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}

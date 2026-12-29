// The show over the clubhouse when a win is celebrated: fireworks after
// dark, and confetti and streamers from its roof in daylight. After dark
// coloured shells climb from the clubhouse's roof with a trail behind them,
// burst into a ball of sparkles with a crack, and fall away into fading
// embers; in daylight every burst throws confetti and streamers out of the
// roof instead, and they flutter down to the grass.
//
// The show is driven a frame at a time by the victory ceremony (see
// src/scenes/VictoryScene.js), so it plays while the ceremony is on the
// screen and stops when the player leaves the board — the last crackle of
// its fireworks goes with it. Every spark is one point in a fixed pool and
// every piece of confetti one instance of a plain geometry: the whole show
// is a handful of draw calls and nothing is loaded from disk.

import * as THREE from 'three';
import { fireworkBurst, stopFireworkBursts } from './sfx.js';

// The colours the shells, their sparkles, and the confetti and streamers
// are dressed in.
const SHOW_COLORS = ['#ff5a5a', '#ffd166', '#6fe3ff', '#b58cff', '#7bffb2', '#ff9f6b'];
const EMBER = new THREE.Color('#ff7a2e'); // what a sparkle cools into

// The fireworks: shells go up from the roof, burst over it and their
// sparkles fall away into embers. The distances and times are the toy's
// own scale: the ceremony is framed on the podium a few metres away (see
// VictoryScene.resize), so the whole show plays out in the band of sky the
// board leaves over the clubhouse's roof.
const GRAVITY = 2.6; // m/s² the shells and their embers fall at
const MAX_SHELLS = 8; // shells climbing at once
const TRAIL_COUNT = 520; // sparks the trails are drawn from
const SPARK_COUNT = 640; // sparkles every burst is drawn from
const SHELL_SIZE = 0.22; // m, a shell's own glow
const TRAIL_SIZE = 0.14; // m, a spark left in a shell's trail
const SPARK_SIZE = 0.18; // m, one sparkle of a burst
const TRAIL_EVERY = 0.03; // s between the sparks of a trail
const TRAIL_LIFE = 0.3; // s a trail's spark stays behind the shell
const SPARK_SPEED = 1.4; // m/s a sparkle leaves its burst at
const SPARK_DRAG = 2.4; // 1/s, which stops it within half a metre or so
const SPARK_LIFE = 1.5; // s a sparkle burns before it is out
const SPARKS_PER_SHELL = 60;
const LAUNCH_EVERY = 0.8; // s between the shells of a show
const LAUNCH_SPREAD = 0.5; // s more, so no two shells go up together
const RISE_MIN = 0.38; // m above the roof the lowest burst is
const RISE_SPREAD = 0.22; // m more the highest one is
const SPREAD_X = 3.0; // m either side of the roof's middle a burst goes
const SPREAD_Z = 2.4; // m in front of and behind it

// The daylight show: bursts of confetti and streamers thrown from the
// clubhouse's roof. Each burst goes up from the roof and flutters down to
// the grass, tumbling as it falls, and shrinks away as it goes.
const CONFETTI_COUNT = 160; // pieces of confetti in the air at once
const STREAMER_COUNT = 24; // streamers in the air with them
const CONFETTI_BURST = 36; // pieces of confetti thrown in one burst
const STREAMER_BURST = 5; // streamers thrown in one burst
const PAPER_EVERY = 1.15; // s between the bursts
const PAPER_SPREAD = 0.5; // s more, so no two bursts go together
const CONFETTI_LIFE = 3.0; // s a piece of confetti flutters for
const STREAMER_LIFE = 3.8; // s a streamer flutters for
const CONFETTI_PULL = 1.9; // m/s² a piece of confetti falls at
const STREAMER_PULL = 1.5; // m/s² a streamer falls at, slower paper
const CONFETTI_DRAG = 1.1; // 1/s, which holds the paper back as it falls
const STREAMER_DRAG = 1.35; // 1/s, which holds a streamer back more
const CONFETTI_FLUTTER = 2.4; // m/s² the paper sways side to side at
const STREAMER_FLUTTER = 1.6; // m/s² a streamer sways at
const CONFETTI_SPIN = 6; // rad/s a piece of confetti turns over at
const STREAMER_SPIN = 2.4; // rad/s a streamer turns over at
const PAPER_FADE = 0.7; // s a piece takes to shrink away at the end
const CONFETTI_SIZE = [0.12, 0.085]; // m across and down a piece
const STREAMER_SIZE = [0.055, 0.6]; // m across and long a streamer is

/// The show over the clubhouse for a win: fireworks after dark, and
/// confetti and streamers from its roof in daylight. `roof` is the box the
/// show starts from: the middle of the clubhouse's roof at (x, z), its top
/// at y, and its width and depth. The show has `group` to put in the scene
/// and `update(dt)` to run it a frame, and `stop()` puts it out for good.
export function createCelebration({ daylight, roof }) {
  return daylight ? new RoofShow(roof) : new Fireworks(roof);
}

/// How far a sparkle or a piece of paper has come along: 0 at `a` and 1 at
/// `b`, held at both ends.
function between(x, a, b) {
  return Math.min(1, Math.max(0, (x - a) / (b - a)));
}

/// A soft round blob of light, for every point of the show.
function glowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.32, 'rgba(255,255,255,0.8)');
  gradient.addColorStop(0.62, 'rgba(255,255,255,0.3)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/// A pool of glowing points: `count` of them, of one size, each with its
/// own colour and brightness — and each left far under the ground until it
/// is used, where nothing in the picture looks.
function pointPool(count, size) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) positions[i * 3 + 1] = -999;
  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(positions, 3);
  positionAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttr);
  const colorAttr = new THREE.BufferAttribute(colors, 4);
  colorAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('color', colorAttr);
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    map: glowTexture(),
    size,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false
  }));
  // A point is moved out of the box its first positions gave the geometry,
  // so no culling box may be left behind to hide it.
  points.frustumCulled = false;
  return { points, positions, colors, positionAttr, colorAttr };
}

/// The fireworks after dark: coloured shells climbing from the clubhouse's
/// roof with a trail behind them, bursting into a ball of sparkles with a
/// crack, and falling away into fading embers.
class Fireworks {
  constructor(roof) {
    this.roof = roof;
    this.playing = true;
    this.wait = 0.2; // s until the first shell goes up
    this.shells = [];
    this.heads = pointPool(MAX_SHELLS, SHELL_SIZE);
    this.trails = pointPool(TRAIL_COUNT, TRAIL_SIZE);
    this.sparks = pointPool(SPARK_COUNT, SPARK_SIZE);
    this.trailLife = new Float32Array(TRAIL_COUNT);
    this.trailBase = new Float32Array(TRAIL_COUNT * 3);
    this.sparkLife = new Float32Array(SPARK_COUNT);
    this.sparkMax = new Float32Array(SPARK_COUNT);
    this.sparkBase = new Float32Array(SPARK_COUNT * 3);
    this.sparkVel = new Float32Array(SPARK_COUNT * 3);
    this.trailCursor = 0;
    this.sparkCursor = 0;
    this.trailDirty = false;
    this.sparkDirty = false;
    this.group = new THREE.Group();
    this.group.add(this.heads.points, this.trails.points, this.sparks.points);
  }

  /// Puts one shell up from the clubhouse's roof: it climbs to a burst
  /// over the roof on a fuse that just hangs it there, as a firework does.
  launch() {
    if (this.shells.length >= MAX_SHELLS) return;
    const roof = this.roof;
    const colour = new THREE.Color(SHOW_COLORS[Math.floor(Math.random() * SHOW_COLORS.length)]);
    const from = {
      x: roof.x + (Math.random() * 2 - 1) * roof.width * 0.32,
      y: roof.y + 0.04,
      z: roof.z + (Math.random() * 2 - 1) * roof.depth * 0.3
    };
    // The burst hangs over the roof — out to either side a little, in front
    // of it or behind it, and as high above it as the ceremony's frame
    // leaves the sky.
    const to = {
      x: roof.x + (Math.random() * 2 - 1) * SPREAD_X,
      y: roof.y + RISE_MIN + Math.random() * RISE_SPREAD,
      z: roof.z + (Math.random() * 2 - 1) * SPREAD_Z
    };
    // The fuse is the climb up to the burst: the shell is thrown up at the
    // speed that stops it there, so it bursts at the top of its arc.
    const fuse = Math.sqrt((2 * Math.max(0.05, to.y - from.y)) / GRAVITY);
    this.shells.push({
      from,
      age: 0,
      fuse,
      vx: (to.x - from.x) / fuse,
      vy: GRAVITY * fuse,
      vz: (to.z - from.z) / fuse,
      x: from.x,
      y: from.y,
      z: from.z,
      trail: 0,
      colour,
      spin: Math.random() * Math.PI * 2
    });
  }

  update(dt) {
    if (!this.playing) return;
    // The shells go up one after the other while the ceremony is on the
    // screen, each on its own beat.
    this.wait -= dt;
    if (this.wait <= 0) {
      this.launch();
      this.wait = LAUNCH_EVERY + Math.random() * LAUNCH_SPREAD;
    }

    // The shells climbing: each moves up its arc, leaves a spark behind it
    // every step, and bursts when its fuse is out.
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const shell = this.shells[i];
      shell.age = Math.min(shell.fuse, shell.age + dt);
      shell.x = shell.from.x + shell.vx * shell.age;
      shell.y = shell.from.y + shell.vy * shell.age - 0.5 * GRAVITY * shell.age * shell.age;
      shell.z = shell.from.z + shell.vz * shell.age;
      shell.trail -= dt;
      if (shell.trail <= 0) {
        shell.trail = TRAIL_EVERY;
        this.leaveTrail(shell);
      }
      if (shell.age >= shell.fuse) {
        this.burst(shell);
        this.shells.splice(i, 1);
      }
    }

    this.updateHeads();
    this.updateTrails(dt);
    this.updateSparks(dt);
  }

  /// The bright head of every shell still climbing, and nothing where a
  /// shell has burst or none has gone up yet.
  updateHeads() {
    const pool = this.heads;
    for (let i = 0; i < MAX_SHELLS; i++) {
      const j = i * 3;
      const k = i * 4;
      const shell = this.shells[i];
      if (shell) {
        pool.positions[j] = shell.x;
        pool.positions[j + 1] = shell.y;
        pool.positions[j + 2] = shell.z;
        pool.colors[k] = shell.colour.r;
        pool.colors[k + 1] = shell.colour.g;
        pool.colors[k + 2] = shell.colour.b;
        pool.colors[k + 3] = 1;
      } else {
        pool.positions[j + 1] = -999;
        pool.colors[k + 3] = 0;
      }
    }
    pool.positionAttr.needsUpdate = true;
    pool.colorAttr.needsUpdate = true;
  }

  /// One spark left in the trail of a climbing shell: it stays where the
  /// shell was, cools towards an ember there, and is out in a moment.
  leaveTrail(shell) {
    const pool = this.trails;
    const i = this.trailCursor;
    this.trailCursor = (i + 1) % TRAIL_COUNT;
    const j = i * 3;
    const k = i * 4;
    pool.positions[j] = shell.x;
    pool.positions[j + 1] = shell.y;
    pool.positions[j + 2] = shell.z;
    pool.colors[k] = shell.colour.r;
    pool.colors[k + 1] = shell.colour.g;
    pool.colors[k + 2] = shell.colour.b;
    pool.colors[k + 3] = 1;
    this.trailBase[j] = shell.colour.r;
    this.trailBase[j + 1] = shell.colour.g;
    this.trailBase[j + 2] = shell.colour.b;
    this.trailLife[i] = TRAIL_LIFE;
    this.trailDirty = true;
  }

  updateTrails(dt) {
    const pool = this.trails;
    let changed = this.trailDirty;
    this.trailDirty = false;
    for (let i = 0; i < TRAIL_COUNT; i++) {
      if (this.trailLife[i] <= 0) continue;
      changed = true;
      this.trailLife[i] -= dt;
      const j = i * 3;
      const k = i * 4;
      if (this.trailLife[i] <= 0) {
        pool.positions[j + 1] = -999;
        pool.colors[k + 3] = 0;
        continue;
      }
      // The spark cools towards an ember as its own life runs out.
      const cool = 1 - this.trailLife[i] / TRAIL_LIFE;
      const base = this.trailBase;
      pool.colors[k] = base[j] + (EMBER.r - base[j]) * cool;
      pool.colors[k + 1] = base[j + 1] + (EMBER.g - base[j + 1]) * cool;
      pool.colors[k + 2] = base[j + 2] + (EMBER.b - base[j + 2]) * cool;
      pool.colors[k + 3] = 1 - cool;
    }
    if (changed) {
      pool.positionAttr.needsUpdate = true;
      pool.colorAttr.needsUpdate = true;
    }
  }

  /// A shell bursting at the top of its climb: a ball of sparkles thrown
  /// out evenly in every direction, each cooling into an ember and falling,
  /// with the crack of the burst struck as it blooms.
  burst(shell) {
    const pool = this.sparks;
    for (let n = 0; n < SPARKS_PER_SHELL; n++) {
      const i = this.sparkCursor;
      this.sparkCursor = (i + 1) % SPARK_COUNT;
      const j = i * 3;
      const k = i * 4;
      pool.positions[j] = shell.x;
      pool.positions[j + 1] = shell.y;
      pool.positions[j + 2] = shell.z;
      // A direction spread evenly over the ball, turned by the golden angle
      // and a little of this burst's own, so no part of it is bare.
      const up = 1 - ((n + 0.5) * 2) / SPARKS_PER_SHELL;
      const ring = Math.sqrt(Math.max(0, 1 - up * up));
      const angle = n * 2.399963 + shell.spin;
      const speed = SPARK_SPEED * (0.85 + Math.random() * 0.3);
      this.sparkVel[j] = Math.cos(angle) * ring * speed;
      this.sparkVel[j + 1] = up * speed;
      this.sparkVel[j + 2] = Math.sin(angle) * ring * speed;
      const life = SPARK_LIFE * (0.85 + Math.random() * 0.3);
      this.sparkLife[i] = life;
      this.sparkMax[i] = life;
      pool.colors[k] = shell.colour.r;
      pool.colors[k + 1] = shell.colour.g;
      pool.colors[k + 2] = shell.colour.b;
      pool.colors[k + 3] = 1;
      this.sparkBase[j] = shell.colour.r;
      this.sparkBase[j + 1] = shell.colour.g;
      this.sparkBase[j + 2] = shell.colour.b;
    }
    this.sparkDirty = true;
    fireworkBurst(0.85 + Math.random() * 0.35);
  }

  updateSparks(dt) {
    const pool = this.sparks;
    let changed = this.sparkDirty;
    this.sparkDirty = false;
    const drag = Math.exp(-dt * SPARK_DRAG);
    for (let i = 0; i < SPARK_COUNT; i++) {
      if (this.sparkLife[i] <= 0) continue;
      changed = true;
      this.sparkLife[i] -= dt;
      const j = i * 3;
      const k = i * 4;
      if (this.sparkLife[i] <= 0) {
        pool.positions[j + 1] = -999;
        pool.colors[k + 3] = 0;
        continue;
      }
      this.sparkVel[j] *= drag;
      this.sparkVel[j + 1] = this.sparkVel[j + 1] * drag - GRAVITY * dt;
      this.sparkVel[j + 2] *= drag;
      pool.positions[j] += this.sparkVel[j] * dt;
      pool.positions[j + 1] += this.sparkVel[j + 1] * dt;
      pool.positions[j + 2] += this.sparkVel[j + 2] * dt;
      // The sparkle cools from its burst's colour into an ember, falls
      // away, and is dimming out over the last half of its life.
      const t = 1 - this.sparkLife[i] / this.sparkMax[i];
      const cool = between(t, 0.15, 0.8);
      const base = this.sparkBase;
      pool.colors[k] = base[j] + (EMBER.r - base[j]) * cool;
      pool.colors[k + 1] = base[j + 1] + (EMBER.g - base[j + 1]) * cool;
      pool.colors[k + 2] = base[j + 2] + (EMBER.b - base[j + 2]) * cool;
      pool.colors[k + 3] = 1 - between(t, 0.45, 1);
    }
    if (changed) {
      pool.positionAttr.needsUpdate = true;
      pool.colorAttr.needsUpdate = true;
    }
  }

  /// Puts the show out: no more shells go up, and the last crackle of the
  /// bursts already fired is cut off with it.
  stop() {
    this.playing = false;
    stopFireworkBursts();
  }
}

/// The daylight show: bursts of confetti and streamers thrown from the
/// clubhouse's roof, fluttering down to the grass instead of fireworks.
class RoofShow {
  constructor(roof) {
    this.roof = roof;
    this.playing = true;
    this.time = 0;
    this.wait = 0.15; // s until the first burst
    this.confetti = paperPool(CONFETTI_COUNT, CONFETTI_SIZE, CONFETTI_SPIN);
    this.streamers = paperPool(STREAMER_COUNT, STREAMER_SIZE, STREAMER_SPIN);
    this.colour = new THREE.Color();
    this.matrix = new THREE.Object3D();
    this.group = new THREE.Group();
    this.group.add(this.confetti.mesh, this.streamers.mesh);
  }

  update(dt) {
    if (!this.playing) return;
    this.time += dt;
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = PAPER_EVERY + Math.random() * PAPER_SPREAD;
      this.throwBurst();
    }
    this.stepPaper(this.confetti, dt, CONFETTI_PULL, CONFETTI_DRAG, CONFETTI_FLUTTER);
    this.stepPaper(this.streamers, dt, STREAMER_PULL, STREAMER_DRAG, STREAMER_FLUTTER);
  }

  /// One burst out of the roof's middle: confetti and streamers together.
  throwBurst() {
    const roof = this.roof;
    const x = roof.x + (Math.random() * 2 - 1) * roof.width * 0.32;
    const z = roof.z + (Math.random() * 2 - 1) * roof.depth * 0.3;
    const y = roof.y + 0.03;
    this.throwPaper(this.confetti, CONFETTI_BURST, x, y, z, CONFETTI_LIFE);
    this.throwPaper(this.streamers, STREAMER_BURST, x, y, z, STREAMER_LIFE);
  }

  /// Throws `count` pieces of paper out of the roof from (x, y, z): each
  /// is given its own way out and up, its own spin and its own flutter,
  /// and the pool's oldest piece makes room for it.
  throwPaper(pool, count, x, y, z, life) {
    for (let n = 0; n < count; n++) {
      const slot = pool.cursor;
      pool.cursor = (slot + 1) % pool.pieces.length;
      const piece = pool.pieces[slot];
      piece.active = true;
      piece.x = x + (Math.random() * 2 - 1) * 0.3;
      piece.y = y;
      piece.z = z + (Math.random() * 2 - 1) * 0.25;
      // Out to the side and up: the paper is thrown out from the roof in
      // every direction, and up high enough to flutter back down.
      const angle = Math.random() * Math.PI * 2;
      const out = 0.4 + Math.random() * 1.3;
      piece.vx = Math.cos(angle) * out;
      piece.vz = Math.sin(angle) * out;
      piece.vy = 1.3 + Math.random() * 1.1;
      piece.rx = Math.random() * Math.PI * 2;
      piece.ry = Math.random() * Math.PI * 2;
      piece.rz = Math.random() * Math.PI * 2;
      piece.wx = (Math.random() * 2 - 1) * pool.spin;
      piece.wy = (Math.random() * 2 - 1) * pool.spin;
      piece.wz = (Math.random() * 2 - 1) * pool.spin;
      piece.life = life * (0.85 + Math.random() * 0.3);
      piece.size = 0.8 + Math.random() * 0.4;
      piece.phase = Math.random() * Math.PI * 2;
      piece.freq = 1.6 + Math.random() * 2.2;
      pool.mesh.setColorAt(slot, this.colour.set(SHOW_COLORS[Math.floor(Math.random() * SHOW_COLORS.length)]));
    }
    if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
  }

  /// One frame of a paper pool: each piece is pulled down, held back by the
  /// paper's drag, swayed by its own flutter, turns over as it goes, and
  /// shrinks away at the end of its life — and a piece that reaches the
  /// grass has only a moment left.
  stepPaper(pool, dt, pull, drag, flutter) {
    const matrix = this.matrix;
    const keep = Math.exp(-dt * drag);
    for (let i = 0; i < pool.pieces.length; i++) {
      const piece = pool.pieces[i];
      if (!piece.active) continue;
      piece.life -= dt;
      if (piece.life <= 0) {
        piece.active = false;
        matrix.scale.setScalar(0);
        matrix.updateMatrix();
        pool.mesh.setMatrixAt(i, matrix.matrix);
        continue;
      }
      piece.vy = piece.vy * keep - pull * dt;
      piece.vx = piece.vx * keep + Math.cos(this.time * piece.freq + piece.phase) * flutter * dt;
      piece.vz = piece.vz * keep + Math.sin(this.time * piece.freq * 0.9 + piece.phase) * flutter * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.z += piece.vz * dt;
      if (piece.y <= 0.03) {
        piece.y = 0.03;
        piece.vy = 0;
        piece.wx = 0;
        piece.wy = 0;
        piece.wz = 0;
        piece.life = Math.min(piece.life, PAPER_FADE);
      }
      piece.rx += piece.wx * dt;
      piece.ry += piece.wy * dt;
      piece.rz += piece.wz * dt;
      // Shrunk away over the last of its life, so the paper gives up its
      // place on the grass without a pop.
      const fade = Math.min(1, piece.life / PAPER_FADE);
      matrix.position.set(piece.x, piece.y, piece.z);
      matrix.rotation.set(piece.rx, piece.ry, piece.rz);
      matrix.scale.setScalar(piece.size * fade);
      matrix.updateMatrix();
      pool.mesh.setMatrixAt(i, matrix.matrix);
    }
    pool.mesh.instanceMatrix.needsUpdate = true;
  }

  /// Puts the show out: no more confetti is thrown, and the pieces still
  /// in the air go with the ceremony.
  stop() {
    this.playing = false;
  }
}

/// A pool of paper pieces, one instance each of a strip of paper the size
/// given, with a face on both sides so a piece is seen whichever way it
/// turns. Every piece is placed by its own matrix, and starts out scaled
/// away to nothing until a burst throws it.
function paperPool(count, [width, height], spin) {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    count
  );
  // Every piece is placed by its own matrix, so the geometry's own bounds
  // are never the bounds of the burst.
  mesh.frustumCulled = false;
  const box = new THREE.Object3D();
  box.scale.setScalar(0);
  box.updateMatrix();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, box.matrix);
  mesh.instanceMatrix.needsUpdate = true;

  const pieces = [];
  for (let i = 0; i < count; i++) {
    pieces.push({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0,
      wx: 0, wy: 0, wz: 0,
      life: 0, size: 1, phase: 0, freq: 0
    });
  }
  return { mesh, pieces, cursor: 0, spin };
}

// The three rival carts the player races against: each a golf cart and its
// monkey, painted in a colour of its own so it reads apart from the player's.
//
// A rival drives the same checkpoint route by following the cart path: it
// steers at a point a little ahead of it, aims inside a bend so it cuts the
// corner, and corners at the limit of its own turning, keeping a margin so it
// holds its line rather than running wide. Each of the three holds a line and
// a pace of its own, so they run across the path rather than filing into one
// train behind the leader and a pass has to be made one cart at a time, and a
// rival closing on a cart moves over to a free lane to get round it, the
// player's included. The carts are solid to one another, so a pass that comes
// too close nudges rather than overlaps. Gentle rubber-banding lifts a rival
// while the player is ahead of it and holds it back while it leads, so the
// pack stays in sight all race long. Each rival's cart feels the same tipping
// gravity as the player's: a hard corner leans it up onto two wheels, held
// there too long it goes over onto its side, and it lies there a moment
// before the greenkeepers right it. The start grid is shared with the
// player's cart, and a finished race hands every racer's place to the results
// screen.

import * as THREE from 'three';
import { createGolfCart, CART_WHEEL_RADIUS } from './models/golfCart.js';
import { createMonkey } from './models/monkey.js';
import { CHECKPOINT_COUNT } from './course/checkpoints.js';
import {
  CART_RADIUS,
  CRASH_MIN_SPEED,
  createColliders,
  pushOutOfCart,
  resolveCollisions
} from './course/collision.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// The start grid: two columns either side of the path's centre line, its front
// row just behind the start line. The player takes the first place, the front
// left, and the rivals take the three places around it.
const GRID_SIDE = 1.8; // metres from the path's centre line
const GRID_FIRST = 1.8; // metres behind the start line, the front row
const GRID_BACK = 3.4; // metres between the rows

// The rivals' carts: paint the player's garage does not offer, one of each
// body shape. A monkey's shirt is its cart's paint, so each driver wears the
// colour of the cart they are in.
const RIVAL_CARTS = [
  {
    name: 'Crimson',
    body: 'classic',
    paint: '#c92a2a',
    roof: '#fffaf8',
    trim: '#2b1620',
    accent: '#f7d9d9',
    seat: '#e8d7bb',
    livery: 'stripe'
  },
  {
    name: 'Violet',
    body: 'racer',
    paint: '#7048e8',
    roof: '#f5f2ff',
    trim: '#150f2b',
    accent: '#e5dbff',
    seat: '#3a2f5c',
    livery: 'checker'
  },
  {
    name: 'Teal',
    body: 'utility',
    paint: '#0f9b8e',
    roof: '#f0fdfa',
    trim: '#123a35',
    accent: '#ffd43b',
    seat: '#d9e8dd',
    livery: 'hazard'
  }
];

// Following the path: how far ahead a rival looks, how hard it turns, and how
// far inside a bend it aims.
const LOOKAHEAD_BASE = 4.5; // metres ahead at a standstill
const LOOKAHEAD_SPEED = 0.5; // more metres ahead for every m/s
const STEER_RATE = 3.2; // rad/s of yaw for every rad of heading error
const TURN_RATE = 2.2; // rad/s at the most
const CUT_MAX = 2.2; // metres inside a bend a rival aims for
const BEND_FULL = 0.55; // rad of bend that takes the whole cut
// Cornering: how much of the cart's turning a rival leans on at the most.
// Its wheels turn the cart at TURN_RATE rad/s, so at speed v through a bend
// of curvature k it needs v × k of yaw: where that would outrun its lock it
// eases off, and the margin keeps it on its line rather than sliding wide.
const CORNER_MARGIN = 0.78;
const WHEEL_LOCK = 0.45; // rad the front wheels turn on the cart

// Each rival races to a plan of its own: the line it holds off the centre of
// the path (metres to one side), how much of a bend it cuts, how far ahead it
// looks and the share of the pack's pace it reaches. Three different plans are
// what spread the pack across the course: on one shared line the three of them
// would queue nose to tail and a single pass would take the lot.
const RIVAL_PLANS = [
  { line: 2.2, cut: 0.75, look: 1.1, pace: 1.03, push: 1 },
  { line: -2.2, cut: 1.2, look: 0.85, pace: 0.98, push: 0.75 },
  { line: 0.3, cut: 0.95, look: 1, pace: 1.01, push: 0.9 }
];
const LINE_MAX = 3.2; // metres off the centre line at the most

// Getting round another cart: the stretch of route ahead a rival watches for
// one, the sideways gap that counts as being in the way, and how far over it
// moves to find a clear lane.
const OVERTAKE_RANGE = 10; // metres of route ahead
const OVERTAKE_WIDTH = 1.9; // metres across
const OVERTAKE_SHOVE = 2.1; // metres over

// Speed: the top a rival reaches at Standard and the pace it holds once the
// race is over. However hard the rubber band pushes one, it cannot out-drag
// the player's own top speed by more than RIVAL_TOP_CAP — so the pack hunts
// the player down and then sits on their bumper rather than sailing past.
const RIVAL_TOP = 11.4; // m/s; the level's pace factor scales it
const RIVAL_TOP_CAP = 1.06; // share of the player's top speed it may pass
const RIVAL_ACCEL = 8.5;
const RIVAL_BRAKE = 14;
const COOL_DOWN = 4; // m/s a finished rival rolls on at

// Rubber-banding: the pace a rival gives up when it is ahead of the player,
// and the most it lifts itself when it is behind. Each rival takes its share
// of the lift (its plan's push), so the pack closes on the player at three
// different rates instead of moving as one train.
const RUBBER_GIVE = 0.09;
const RUBBER_LIFT = 0.16;
const RUBBER_PER_METRE = 0.006;

// Reading the route: the samples either side of a racer's last one that its
// place is searched in, and how close two racers have to be to be level.
const PROJECT_WINDOW = 10;
const PLACE_TOLERANCE = 0.6; // samples

const BODY_LEAN = 0.02;
const BODY_LEAN_MAX = 0.1;

// Tipping over: the same gravity the player's cart feels (see PlayScene's
// updateTip). A corner hard enough lifts a rival's inner wheels, holding it up
// on the pair while it is still leaning on them; held there too long the
// balance goes and gravity lays the cart over on its side. On its side it has
// no drive left in it — the wheels are in the air — and it slides to a stop
// until the greenkeepers right it after a moment. Going over is the cost: the
// places it loses while it lies there.
//
// The threshold is the player's 17.5 m/s² placed against how a rival drives:
// it corners with a margin below its own lock (CORNER_MARGIN) and runs a
// little slower than the player, so the same pull would sit just under the
// load that lifts it. A touch lower puts its hard cornering up on two wheels
// and lets a long, hard bend take it over, while its easy bends and the
// slower levels leave it on all four wheels.
const TIP_LATERAL = 16; // m/s² of cornering that lifts the inner wheels
const TIP_MIN_SPEED = 5; // m/s below which it leans but cannot go over
const TIP_LIFT = 0.5; // rad: up on two wheels, the inner pair in the air
const TIP_RISE = 5.5; // how quickly the body leans up onto its two wheels
const TIP_TIGHT_LOAD = 1.15; // only above this is it really up on two wheels
const TIP_HOLD_TIME = 3; // s leaning hard on two wheels before it goes over
const TIP_FALL_KICK = 0.9; // rad/s it starts over the balance point with
const TIP_FALL_ACCEL = 3.6; // rad/s² gravity adds once past the balance point
const TIP_REST = 1.45; // rad: lying on its side, wheels in the air
const TIP_SETTLE = 5; // how quickly it drops back onto four wheels when it can
const TIP_HALF_WIDTH = 0.6; // m: half the cart's width, for the lift when it rolls
const TIP_LIE_TIME = 3.2; // s a rival lies there before it is righted

/// The four places on the grid, in race order: the player's place first, then
/// the three rivals' around it. Each is { x, z, heading }: the spot and the
/// way along the path the cart there faces.
export function startGrid(layout) {
  const p = layout.points[0];
  const t = layout.tangents[0];
  const n = layout.normals[0];
  const heading = Math.atan2(t.x, t.z);
  const places = [];
  for (let row = 0; row < 2; row++) {
    const back = GRID_FIRST + row * GRID_BACK;
    for (const side of [-1, 1]) {
      places.push({
        x: p.x + n.x * side * GRID_SIDE - t.x * back,
        z: p.z + n.z * side * GRID_SIDE - t.z * back,
        heading
      });
    }
  }
  return places;
}

/// A place as it is said out loud: 1st, 2nd, 3rd, 4th and so on.
export function ordinal(place) {
  const last = place % 100;
  if (last >= 11 && last <= 13) return `${place}th`;
  return `${place}${['th', 'st', 'nd', 'rd'][place % 10] ?? 'th'}`;
}

export class Rivals {
  /// `course` is everything solid the course was dressed with: its trees,
  /// shrubs, rocks, posts, fence rails and clubhouse walls are what a rival
  /// runs into, exactly as the player's cart does. `groundAt(x, z)` is the
  /// ground a rival rides over — the terrain, with the boards of a kicker
  /// ramp under it where it drives up one, as the player's cart does.
  constructor(root, layout, difficulty, course = {}, groundAt = (x, z) => layout.heightAt(x, z)) {
    this.layout = layout;
    this.groundAt = groundAt;
    this.difficulty = difficulty;
    // The same trunks, boulders and rails the player's cart collides with.
    this.colliders = createColliders(course);
    this.vel = { x: 0, z: 0 };
    // A rival is pushed out of another cart through this scratch velocity:
    // what a shove costs it is its speed, which its own frame has already
    // set, so the push leaves nothing to spend here.
    this.still = { x: 0, z: 0 };

    // The last gate is the finish, at the same place the player's is (see
    // course/checkpoints.js): a rival that rounds it has finished too.
    this.finishIndex = Math.floor(((CHECKPOINT_COUNT - 0.5) * layout.count) / CHECKPOINT_COUNT);

    // How many metres one sample of the path covers, to turn a racer's place
    // on the route into a distance along it.
    let length = 0;
    for (let i = 0; i < layout.count; i++) {
      const a = layout.points[i];
      const b = layout.points[(i + 1) % layout.count];
      length += Math.hypot(b.x - a.x, b.z - a.z);
    }
    this.sampleMetres = length / layout.count;
    this.total = RIVAL_CARTS.length + 1;

    this.group = new THREE.Group();
    this.racers = RIVAL_CARTS.map((skin, i) => this.build(skin, i));
    // The dots the minimap draws, one live array: it is handed out once and
    // its carts move inside it every frame.
    this.dots = this.racers.map((racer) => ({
      x: racer.x,
      z: racer.z,
      color: racer.skin.paint
    }));
    root.add(this.group);

    this.scratchA = {};
    this.scratchB = {};
    this.scratchC = {};
    this.playerIndex = 0;
    this.playerTravel = 0;
    // The player's cart, where they left it, so a rival knows what to go
    // round before the race's first frame has read it.
    this.playerX = 0;
    this.playerZ = 0;
    this.reset();
  }

  /// Builds one rival's cart and driver, and hands it the plan it races to.
  build(skin, index) {
    const kart = createGolfCart(skin);
    kart.group.add(createMonkey({
      shirt: skin.paint,
      cap: skin.trim,
      shorts: skin.accent
    }));
    this.group.add(kart.group);
    return {
      skin,
      plan: RIVAL_PLANS[index % RIVAL_PLANS.length],
      kart,
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      travel: 0,
      index: 0,
      steer: 0,
      lean: 0,
      // The tipping gravity: the angle it is rolled to, the way it is
      // rolling, which side it is up on, and where it is in that motion.
      tip: 0,
      tipVel: 0,
      tipSide: 1,
      tipState: 'drive',
      tipTimer: 0,
      lieTimer: 0,
      finishTime: null
    };
  }

  /// Backs every rival onto its place on the grid, with the race still to
  /// start and every lap to run.
  reset() {
    const grid = startGrid(this.layout);
    this.racers.forEach((racer, i) => {
      const place = grid[i + 1];
      racer.x = place.x;
      racer.z = place.z;
      racer.heading = place.heading;
      racer.speed = 0;
      racer.steer = 0;
      racer.lean = 0;
      racer.tip = 0;
      racer.tipVel = 0;
      racer.tipSide = 1;
      racer.tipState = 'drive';
      racer.tipTimer = 0;
      racer.lieTimer = 0;
      racer.index = 0;
      racer.travel = this.initialTravel(place.x, place.z);
      racer.finishTime = null;
      this.pose(1, racer, 0);
      this.dots[i].x = racer.x;
      this.dots[i].z = racer.z;
    });
    // The player's own place on the route, tracked the same way, so the pack
    // can be read from the first frame.
    this.playerIndex = 0;
    this.playerTravel = this.initialTravel(grid[0].x, grid[0].z);
    this.playerX = grid[0].x;
    this.playerZ = grid[0].z;
  }

  /// Drives every rival for one frame. `started` is whether the player has
  /// put their foot down yet, and `time` the race clock the rivals finish by.
  update(dt, player, started, time) {
    this.trackPlayer(player);
    for (const racer of this.racers) this.drive(dt, racer, started, time);
    // The carts are solid to one another: a rival is pushed out of the
    // player's cart and out of its neighbours, so the pack cannot drive
    // through itself. Each is then drawn at the spot it was left at.
    for (const racer of this.racers) {
      if (player) pushOutOfCart(racer, this.still, player.x, player.z);
      for (const other of this.racers) {
        if (other !== racer) pushOutOfCart(racer, this.still, other.x, other.z);
      }
    }
    for (const racer of this.racers) this.pose(dt, racer, racer.yawRate ?? 0);
    for (let i = 0; i < this.racers.length; i++) {
      this.dots[i].x = this.racers[i].x;
      this.dots[i].z = this.racers[i].z;
    }
  }

  /// Pushes the player's cart out of the rivals', taking the part of its
  /// velocity that was driving into them. The race calls this before it draws
  /// the player's cart, so the cart never ends a frame inside another.
  /// Returns how fast the cart was driving into them, 0 when it touched none.
  resolveCart(s, vel) {
    let knock = 0;
    for (const racer of this.racers) {
      knock = Math.max(knock, pushOutOfCart(s, vel, racer.x, racer.z));
    }
    return knock;
  }

  /// Where the player is along the route, read from their cart each frame.
  trackPlayer(player) {
    if (!player) return;
    const near = this.project(player.x, player.z, this.playerIndex);
    this.playerIndex = near.index;
    this.playerTravel = this.unwrap(near.index + near.frac, this.playerTravel);
    this.playerX = player.x;
    this.playerZ = player.z;
  }

  /// The player's place right now: one more than the rivals ahead of them,
  /// whether those have already finished or are further round the route.
  playerPlace() {
    let ahead = 0;
    for (const racer of this.racers) {
      if (racer.finishTime !== null) ahead++;
      else if (racer.travel > this.playerTravel + PLACE_TOLERANCE) ahead++;
    }
    return ahead + 1;
  }

  /// Every racer's place in the race the player has just finished: the ones
  /// already home by their times, then the ones still out on the course, the
  /// furthest round the route first. The player is in the list as isPlayer.
  ///
  /// `playerCart` is the cart the player raced in — or just its paint — and
  /// `playerDriver` the monkey at its wheel; both are what the podium shows.
  /// A rival still out on the course has no time of its own yet, so it is
  /// given the time it was on course for at the pace it holds.
  results(playerTime, playerCart = null, playerDriver = null) {
    const playerSkin = typeof playerCart === 'string'
      ? { ...RIVAL_CARTS[0], paint: playerCart }
      : playerCart;
    const pace = RIVAL_TOP * this.difficulty.rivalPace;
    const entries = this.racers.map((racer) => {
      // A rival already past the finish gate in the frame the player crossed
      // it has its own time from the same moment, even though its frame has
      // not come round to record it.
      const home = racer.finishTime !== null || racer.travel >= this.finishIndex;
      const time = racer.finishTime ?? (home ? playerTime : null);
      const left = Math.max(0, this.finishIndex - racer.travel) * this.sampleMetres;
      return {
        name: racer.skin.name,
        color: racer.skin.paint,
        time: time ?? playerTime + left / pace,
        estimated: !home,
        travel: racer.travel,
        // The cart and the driver it raced in, for the podium.
        skin: racer.skin,
        monkey: {
          shirt: racer.skin.paint,
          cap: racer.skin.trim,
          shorts: racer.skin.accent
        },
        isPlayer: false
      };
    });
    entries.push({
      name: 'You',
      color: playerSkin?.paint ?? '#ffffff',
      time: playerTime,
      estimated: false,
      travel: this.playerTravel,
      skin: playerSkin,
      monkey: playerDriver,
      isPlayer: true
    });
    entries.sort((a, b) => {
      const aHome = a.time !== null;
      const bHome = b.time !== null;
      if (aHome && bHome) return a.time - b.time;
      if (aHome) return -1;
      if (bHome) return 1;
      return b.travel - a.travel;
    });
    return entries.map((entry, i) => ({ ...entry, place: i + 1 }));
  }

  /// One rival's frame: where it is on the route, where it steers, how fast it
  /// goes, and what it ran into on the way.
  drive(dt, racer, started, time) {
    const layout = this.layout;
    const near = this.project(racer.x, racer.z, racer.index);
    racer.index = near.index;
    racer.travel = this.unwrap(near.index + near.frac, racer.travel);

    // A rival waits on the grid until the player drives off, so the race
    // starts for everyone at once. One that is going over, or lying on its
    // side with its wheels in the air, has no drive left in it: it cannot
    // steer or push, and slides to a stop where it went over.
    const canDrive = racer.tipState !== 'over' && racer.tipState !== 'falling';
    const yawRate = started && canDrive ? this.aim(racer, dt) : 0;
    if (!started) racer.speed = 0;
    if (!canDrive) {
      racer.speed = Math.max(0, racer.speed - RIVAL_BRAKE * dt);
      racer.steer += (0 - racer.steer) * (1 - Math.exp(-dt * 8));
    }

    const vx = Math.sin(racer.heading) * racer.speed;
    const vz = Math.cos(racer.heading) * racer.speed;
    racer.x = clamp(racer.x + vx * dt, -layout.bounds.x, layout.bounds.x);
    racer.z = clamp(racer.z + vz * dt, -layout.bounds.z, layout.bounds.z);

    // A trunk, a boulder or the rail of the fence puts a rival back out of it
    // and slides it along, as it does for the player's cart; a hard knock costs
    // the level's share of its speed.
    this.vel.x = vx;
    this.vel.z = vz;
    const knock = resolveCollisions(racer, this.vel, this.colliders, CART_RADIUS);
    if (knock > 0) {
      racer.speed = Math.min(racer.speed, Math.hypot(this.vel.x, this.vel.z));
      if (knock >= CRASH_MIN_SPEED) racer.speed *= this.difficulty.crashKeep;
    }

    if (racer.finishTime === null && racer.travel >= this.finishIndex) {
      racer.finishTime = time;
    }

    // The same gravity the player's cart feels: the turn it just cornered at
    // either leans it up onto two wheels or, held hard for long enough, takes
    // it over onto its side.
    this.updateTip(dt, racer, yawRate);

    // The cart is drawn once the whole pack has been pushed apart, so the
    // turn it just made is kept for that frame.
    racer.yawRate = yawRate;
  }

  /// A rival's share of the tipping gravity, the same the player's cart feels:
  /// the cornering load lifts it onto its inner two wheels, held there too
  /// long the balance goes and it falls over, and easing off settles it back
  /// onto four wheels. On its side it lies there for a moment and is then
  /// righted, so a cart that went over drives on and loses the time it lay
  /// there. `yawRate` is how fast it is turning, in rad/s.
  updateTip(dt, racer, yawRate) {
    if (racer.tipState === 'over') {
      racer.tip = TIP_REST;
      racer.tipVel = 0;
      racer.lieTimer -= dt;
      if (racer.lieTimer <= 0) this.right(racer);
      return;
    }

    const cornerSpeed = Math.min(Math.abs(racer.speed), this.difficulty.maxSpeed);
    const load = (cornerSpeed * Math.abs(yawRate)) / TIP_LATERAL;

    if (racer.tipState === 'falling') {
      // Past the balance point: gravity takes it the rest of the way, faster
      // and faster, until it lands on its side.
      racer.tipVel += TIP_FALL_ACCEL * dt;
      racer.tip += racer.tipVel * dt;
      if (racer.tip >= TIP_REST) {
        racer.tip = TIP_REST;
        racer.tipVel = 0;
        racer.tipState = 'over';
        racer.lieTimer = TIP_LIE_TIME;
      }
      return;
    }

    if (racer.tipState === 'two') {
      const reach = clamp((load - 1) * 6, 0.25, 1);
      const held = clamp(racer.tipTimer / TIP_HOLD_TIME, 0, 1);
      const wobble = Math.sin(racer.tipTimer * 6.5) * 0.08 * held;
      const hold = racer.tipSide * (TIP_LIFT * reach + wobble);
      racer.tip += (hold - racer.tip) * (1 - Math.exp(-dt * TIP_RISE));
      if (load > TIP_TIGHT_LOAD) racer.tipTimer += dt;
      if (load < 0.92) {
        racer.tipState = 'drive';
      } else if (racer.tipTimer > TIP_HOLD_TIME) {
        racer.tipVel = racer.tipSide * TIP_FALL_KICK;
        racer.tipState = 'falling';
      }
      return;
    }

    // On all four wheels: gravity levels the body again.
    racer.tip += (0 - racer.tip) * (1 - Math.exp(-dt * TIP_SETTLE));
    if (Math.abs(racer.tip) < 0.004) racer.tip = 0;

    // A corner hard enough to lift the inner wheels starts it, outward from
    // the turn, as it does for the player's cart.
    if (Math.abs(racer.speed) > TIP_MIN_SPEED && load > 1) {
      racer.tipSide = yawRate > 0 ? -1 : 1;
      racer.tipTimer = 0;
      racer.tipState = 'two';
    }
  }

  /// Sets a rival back on its four wheels where it lies, its speed spent, so
  /// it drives on after the moment it lay there: going over is the cost.
  right(racer) {
    racer.tip = 0;
    racer.tipVel = 0;
    racer.tipTimer = 0;
    racer.tipState = 'drive';
    racer.lieTimer = 0;
    racer.speed = 0;
    racer.steer = 0;
  }

  /// Turns a rival towards a point ahead of it on the path and picks its
  /// speed: inside a bend the aim goes with the corner and the cart corners
  /// as fast as its turning allows, easing off only for a bend that would
  /// outrun its lock, while the rubber band adds or takes away a little of
  /// the top speed. Returns the yaw rate the cart turned at.
  aim(racer, dt) {
    const plan = racer.plan;
    const look = (LOOKAHEAD_BASE + racer.speed * LOOKAHEAD_SPEED) * plan.look;
    const near = this.sampleAt(racer.travel + look / this.sampleMetres, this.scratchA);
    const far = this.sampleAt(racer.travel + (look * 2) / this.sampleMetres, this.scratchB);

    // The bend ahead: a rival aims inside it by as much as it is sharp, which
    // is the line a cart takes through a corner, tight in and wide out. Layered
    // on that is the line it holds across the path — its own, so the three of
    // them run side by side rather than nose to tail — plus the shove it takes
    // to get round a cart sitting ahead of it. The whole aim stays on the path.
    const bend = angleDelta(far.heading, near.heading);
    const cut = clamp(Math.abs(bend) / BEND_FULL, 0, 1) * CUT_MAX * plan.cut;
    const side = bend >= 0 ? -1 : 1;
    const offset = clamp(side * cut + plan.line + this.traffic(racer), -LINE_MAX, LINE_MAX);
    const targetX = near.x + near.nx * offset;
    const targetZ = near.z + near.nz * offset;

    const error = angleDelta(Math.atan2(targetX - racer.x, targetZ - racer.z), racer.heading);
    const yawRate = clamp(error * STEER_RATE, -TURN_RATE, TURN_RATE);
    racer.heading += yawRate * dt;
    racer.steer += (clamp(-error * 2, -1, 1) - racer.steer) * (1 - Math.exp(-dt * 8));

    const pace = RIVAL_TOP * this.difficulty.rivalPace * plan.pace * this.rubber(racer);
    // Whatever the rubber band adds, a rival tops out just past the player's
    // own speed: the pack hunts the player down without sailing past them.
    const top = Math.min(pace, this.difficulty.maxSpeed * RIVAL_TOP_CAP);
    // The fastest it can carry through the bend it can see: the bend turns
    // the path by `bend` over `look` metres, so its curvature is bend/look
    // and the yaw needed at speed v is v × that — which its wheels run out
    // of at TURN_RATE. A heading error to make up is the same sum over the
    // distance to the point it aims at, so it eases off to turn back onto
    // its line instead of ploughing on past it.
    const range = Math.max(Math.hypot(targetX - racer.x, targetZ - racer.z), 1);
    const corner = (TURN_RATE * CORNER_MARGIN * look) / Math.max(Math.abs(bend), 0.001);
    const recover = (TURN_RATE * CORNER_MARGIN * range) / Math.max(Math.abs(error), 0.001);
    let target = Math.min(top, corner, recover);
    if (racer.finishTime !== null) target = Math.min(target, COOL_DOWN);
    target = Math.max(target, COOL_DOWN * 0.6);
    racer.speed = clamp(
      racer.speed + clamp(target - racer.speed, -RIVAL_BRAKE * dt, RIVAL_ACCEL * dt),
      0,
      RIVAL_TOP * 1.5
    );
    return yawRate;
  }

  /// The sideways shove a rival takes to get round another cart: one closing on
  /// a cart just ahead of it, close enough across to be in its way, moves over
  /// to the free side, so two of them share the path side by side instead of
  /// one driving through the other. The player's cart is a cart in its way
  /// too, so a rival goes round it rather than through it. Metres of line, to
  /// the right positive.
  traffic(racer) {
    const near = this.sampleAt(racer.travel, this.scratchC);
    let shove = 0;
    for (const other of this.racers) {
      if (other === racer) continue;
      shove = this.makeRoom(racer, near, other.x, other.z, other.travel, shove);
    }
    return this.makeRoom(racer, near, this.playerX, this.playerZ, this.playerTravel, shove);
  }

  /// One more cart weighed against a rival's line: if it is just ahead on the
  /// route and close enough across to be in the way, the line gives way by a
  /// lane's width, away from it. `shove` is what the rival has already given
  /// up this frame, so two carts in the way move it twice as far.
  makeRoom(racer, near, x, z, travel, shove) {
    const gap = (travel - racer.travel) * this.sampleMetres;
    // Only a cart ahead is in the way; one behind has to get round this one.
    if (gap <= 0 || gap > OVERTAKE_RANGE) return shove;
    const lateral = (x - near.x) * near.nx + (z - near.z) * near.nz;
    const clearance = lateral - (racer.plan.line + shove);
    if (Math.abs(clearance) > OVERTAKE_WIDTH) return shove;
    return shove + (clearance >= 0 ? -OVERTAKE_SHOVE : OVERTAKE_SHOVE);
  }

  /// How hard a rival pushes: it lifts a little while the player is ahead of
  /// it and eases off while it is ahead, so the pack stays in sight. Each
  /// rival takes its share of that lift, so they close in at three rates
  /// rather than together, and a rival that is being caught lifts more than
  /// one that is walking away.
  rubber(racer) {
    const gap = (racer.travel - this.playerTravel) * this.sampleMetres;
    const band = clamp(gap * RUBBER_PER_METRE, -RUBBER_LIFT, RUBBER_GIVE);
    return 1 - band * racer.plan.push;
  }

  /// Sets a rival's cart on the ground, nose up or down with the slope under
  /// it, leaning into the turn, its front wheels turned and every wheel
  /// rolling with its speed.
  pose(dt, racer, yawRate) {
    const { x, z, heading } = racer;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const ahead = this.groundAt(x + fx * 1.2, z + fz * 1.2);
    const behind = this.groundAt(x - fx * 1.2, z - fz * 1.2);
    const pitch = Math.atan2(ahead - behind, 2.4);

    // The body leans out of the turn, the way a cart's does, and the tip
    // rolls it onto its two wheels or over onto its side: the half-width it
    // has rolled onto lifts it, so no part of it sinks into the ground.
    const lean = clamp(-yawRate * racer.speed * BODY_LEAN, -BODY_LEAN_MAX, BODY_LEAN_MAX);
    racer.lean += (lean - racer.lean) * (1 - Math.exp(-dt * 7));

    const tipLift = Math.abs(Math.sin(racer.tip)) * TIP_HALF_WIDTH;
    racer.kart.group.position.set(x, this.groundAt(x, z) + tipLift, z);
    racer.kart.group.rotation.set(-pitch, heading, racer.lean + racer.tip);

    const lock = racer.steer * WHEEL_LOCK;
    for (const pivot of racer.kart.frontPivots) pivot.rotation.y = -lock;
    for (const spin of racer.kart.spins) spin.rotation.x += (racer.speed * dt) / CART_WHEEL_RADIUS;
  }

  /// The nearest point on the path to (x, z), searched only near the sample
  /// `from`, so a racer cannot jump to the far side of the loop: `index` is
  /// the sample it lies after and `frac` how far along the way to the next.
  project(x, z, from) {
    const { points, count } = this.layout;
    let best = Infinity;
    let index = from;
    let frac = 0;
    for (let k = -PROJECT_WINDOW; k <= PROJECT_WINDOW; k++) {
      const i = ((from + k) % count + count) % count;
      const a = points[i];
      const b = points[(i + 1) % count];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length2 = dx * dx + dz * dz;
      const t = length2 > 0
        ? clamp(((x - a.x) * dx + (z - a.z) * dz) / length2, 0, 1)
        : 0;
      const px = a.x + dx * t;
      const pz = a.z + dz * t;
      const d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < best) {
        best = d;
        index = i;
        frac = t;
      }
    }
    return { index, frac };
  }

  /// The path a fraction of a sample `along` from the start line: its point,
  /// its direction of travel and the normal to the right of it. Written into
  /// `out`, so nothing is allocated every frame.
  sampleAt(along, out) {
    const { points, tangents, normals, count } = this.layout;
    const wrapped = ((along % count) + count) % count;
    const i = Math.floor(wrapped) % count;
    const j = (i + 1) % count;
    const f = wrapped - Math.floor(wrapped);
    const a = points[i];
    const b = points[j];
    const t = tangents[i];
    const n = normals[i];
    out.x = a.x + (b.x - a.x) * f;
    out.z = a.z + (b.z - a.z) * f;
    out.nx = n.x;
    out.nz = n.z;
    out.heading = Math.atan2(t.x, t.z);
    return out;
  }

  /// A racer's place along the route, counted round the loop: the grid sits
  /// just behind the start line, so a racer begins a little before zero.
  initialTravel(x, z) {
    const near = this.project(x, z, 0);
    const travel = near.index + near.frac;
    return travel > this.layout.count / 2 ? travel - this.layout.count : travel;
  }

  /// Brings a place on the route next to the one it had, so a racer that
  /// crosses the start line counts its way round rather than back to zero.
  unwrap(travel, previous) {
    const count = this.layout.count;
    let value = travel;
    while (value - previous > count / 2) value -= count;
    while (previous - value > count / 2) value += count;
    return value;
  }
}

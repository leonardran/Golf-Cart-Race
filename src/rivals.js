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
// too close nudges rather than overlaps. A rival races at the player's own speed
// at the level — the same top speed, the same throttle off the line, the same
// turn into a corner and the same brake — and the rubber band lifts it a little
// past that top speed while it is behind, so it hunts the player down and goes
// round them, while a rival ahead keeps its full pace to hold the lead. A rival
// the player's cart is driven into is slowed for a breath, a hard hit more
// than a light one. The start grid is shared with the player's cart, and a
// finished race hands every racer's place to the results screen.

import * as THREE from 'three';
import { createGolfCart, CART_WHEEL_RADIUS } from './models/golfCart.js';
import { createMonkey } from './models/monkey.js';
import { CHECKPOINT_COUNT } from './course/checkpoints.js';
import { GUST_SHOVE_SPEED } from './wind.js';
import {
  CART_RADIUS,
  CART_SPACE,
  CRASH_MIN_SPEED,
  createColliders,
  pushOutOfCart,
  resolveCollisions
} from './course/collision.js';
import {
  createFrostShell,
  createFrostSteam,
  FROST_CRAWL,
  FROST_PUSH,
  FROST_THAW,
  FROST_TIME
} from './frost.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// The start grid: two columns either side of the path's centre line, its front
// row just behind the start line. The player takes the first place, the front
// left, and the rivals take the three places around it.
const GRID_SIDE = 1.8; // metres from the path's centre line
const GRID_FIRST = 1.8; // metres behind the start line, the front row
const GRID_BACK = 3.4; // metres between the rows

// The rivals' carts: paint the player's garage does not offer, one of each
// body shape. The greenkeeper's mower cart and the tow truck are the NPCs'
// and not the rivals' any more (see NPC_SKINS in src/models/skins.js): the
// tow truck is the safety car and the greenkeeper is out on its round of the
// green. A monkey's shirt is its cart's paint, so each driver wears the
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
const TURN_RATE = 1.7; // rad/s at the most, the player's own turn rate
const CUT_MAX = 2.2; // metres inside a bend a rival aims for
const BEND_FULL = 0.55; // rad of bend that takes the whole cut
// Cornering: how much of the cart's turning a rival leans on at the most.
// Its wheels turn the cart at TURN_RATE rad/s, so at speed v through a bend
// of curvature k it needs v × k of yaw: where that would outrun its lock it
// eases off, and the margin keeps it on its line rather than sliding wide.
const CORNER_MARGIN = 0.86;
const WHEEL_LOCK = 0.45; // rad the front wheels turn on the cart

// Each rival races to a plan of its own: the line it holds off the centre of
// the path (metres to one side), how much of a bend it cuts, how far ahead it
// looks and the share of the pack's pace it reaches — the same pace as the
// player, so the three plans spread the pack across the course by their lines
// alone: on one shared line the three of them would queue nose to tail and a
// single pass would take the lot.
const RIVAL_PLANS = [
  { line: 2.2, cut: 0.75, look: 1.1, pace: 1, push: 1 },
  { line: -2.2, cut: 1.2, look: 0.85, pace: 1, push: 0.75 },
  { line: 0.3, cut: 0.95, look: 1, pace: 1, push: 0.9 }
];
const LINE_MAX = 3.2; // metres off the centre line at the most

// Getting round another cart: the stretch of route ahead a rival watches for
// one, the sideways gap that counts as being in the way, and how far over it
// moves to find a clear lane. The gap is wider than the carts themselves and
// the shove is wider still, so a rival goes round a slower cart well clear of
// it instead of tailgating it round the bend on its own line.
const OVERTAKE_RANGE = 10; // metres of route ahead
const OVERTAKE_WIDTH = 2.4; // metres across
const OVERTAKE_SHOVE = 2.6; // metres over

// The horn: a rival driving ahead of the honking cart, near enough to hear
// it, edges over to its own side of the path for a breath so the cart has
// the room to pass.
const HORN_REACH = 16; // metres of route ahead it hears the horn from
const HORN_BEHIND = 0.5; // metres ahead it has to be to be the one honked at
const HORN_YIELD_TIME = 2.2; // s it keeps over, out of the way
const HORN_YIELD_SHOVE = 2.0; // metres over it edges

// A clean pass: the player draws level with a rival from behind and pulls
// ahead of them without touching. The player draws level when their cart
// comes up to the rival's own place on the route, and pulls ahead once it
// is PASS_AHEAD metres past them. A pass that nudges the rival — the two
// carts bumping — pays nothing, and a player who drops back behind them
// can try again from clear behind. A restart clears every pass.
const PASS_AHEAD = 1.4; // metres past the rival a pass is complete at
const PASS_BACK = 0.9; // metres behind the rival a pass is given up at
const PASS_CLEAR = 2.6; // metres behind the rival a clean run-up starts from

// Speed: a rival races at the player's own speed at the level — the same top
// speed, the same throttle off the line and the same brake — with the level's
// rivalPace scaling it (1 is the player's own pace). The rubber band lifts a
// rival while it is behind, a touch past the player's own top speed so it can
// pull out and pass rather than sit on the player's bumper: RIVAL_TOP_CAP is
// that share. A rival ahead keeps its full pace, out to win.
const RIVAL_PACE = 1; // the same top speed as the player's own
const RIVAL_TOP_CAP = 1.06; // share of the player's top speed it may reach hunting them down
const RIVAL_ACCEL = 6; // m/s² the throttle pushes a rival off at a standstill
const RIVAL_DRAG = 0.25; // 1/s the air holds it back at as it climbs in speed
const RIVAL_BRAKE = 12; // m/s² the brake bites at
const COOL_DOWN = 4; // m/s a finished rival rolls on at

// Rubber-banding: the pace a rival gives up when it is ahead of the player,
// and the most it lifts itself when it is behind. Each rival takes its share
// of the lift (its plan's push), so the pack closes on the player at three
// different rates instead of moving as one train. A rival ahead gives up
// nothing — it is out to win and holds its lead — while one behind lifts at
// once to get past the player.
const RUBBER_GIVE = 0;
const RUBBER_LIFT = 0.18;
const RUBBER_GIVE_PER_METRE = 0.0007; // full give at about 70 m ahead
const RUBBER_LIFT_PER_METRE = 0.018; // full lift at about 10 m behind

// Driving into a rival: the speed the player's cart closes on it at decides
// what it costs. A gentle hit slows it for a breath, its speed cut to HIT_KEEP
// and gathered again after HIT_STUN; a hard hit cuts it to HIT_CRASH_KEEP as
// well. It keeps its wheels on the ground either way.
const HIT_MIN_SPEED = 1.2; // m/s closing that slows a rival at the least
const HIT_CRASH_SPEED = 4.5; // m/s closing that counts as a hard hit
const HIT_KEEP = 0.55; // share of its speed a slowed rival keeps
const HIT_STUN = 0.45; // s a slowed rival takes to gather speed again
const HIT_CRASH_KEEP = 0.4; // share of its speed a rival takes a hard hit keeps

// A Chill Cone: the frost it leaves cuts a rival's throttle and leaves it
// crawling at a walking pace for three seconds (see src/frost.js). The steam
// rises off the iced cart while the frost grips it, quickest as it wears off.
const FROST_STEAM_ICED = 8; // steam puffs a second off an iced cart
const FROST_STEAM_THAW = 18; // steam puffs a second as the frost wears off

// A Smoke Puff drifting over the road: a rival that drives into the cloud
// backs off the throttle for a breath and slows as if gently hit, never
// stopping. The smoke catches it once, then leaves it be for SMOKE_BREATH
// while the cloud passes over it.
const SMOKE_BREATH = 1.1; // s a rival is spared a second dose of the same cloud

// Reading the route: the samples either side of a racer's last one that its
// place is searched in, and how close two racers have to be to be level.
const PROJECT_WINDOW = 10;
const PLACE_TOLERANCE = 0.6; // samples

const BODY_LEAN = 0.02;
const BODY_LEAN_MAX = 0.1;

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
  constructor(root, layout, difficulty, course = {}, groundAt = (x, z) => layout.heightAt(x, z), laps = 1) {
    this.layout = layout;
    this.groundAt = groundAt;
    this.difficulty = difficulty;
    // How many laps the race runs: a rival's finish is the last gate of the
    // last lap, so its places round the route run on over every lap.
    this.laps = Math.max(1, Math.round(laps) || 1);
    // The same trunks, boulders and rails the player's cart collides with.
    this.colliders = createColliders(course);
    this.vel = { x: 0, z: 0 };
    // A rival is pushed out of another cart through this scratch velocity:
    // what a shove costs it is its speed, which its own frame has already
    // set, so the push leaves nothing to spend here.
    this.still = { x: 0, z: 0 };

    // The last gate is the finish, at the same place the player's is (see
    // course/checkpoints.js): a rival that rounds it has finished too. A
    // multi-lap race runs the route round again for every lap, so the finish
    // is that gate of the last lap.
    this.finishIndex = Math.floor(((CHECKPOINT_COUNT - 0.5) * layout.count) / CHECKPOINT_COUNT)
      * this.laps;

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
    // The steam that rises off a frosted rival as the frost wears away.
    this.steam = createFrostSteam();
    this.group.add(this.steam.group);
    this.clock = 0;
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
    const driver = createMonkey(skin.monkey ?? {
      shirt: skin.paint,
      cap: skin.trim,
      shorts: skin.accent
    });
    kart.group.add(driver);
    this.group.add(kart.group);
    // The ice glaze and frost crystals a Chill Cone leaves on the cart,
    // hidden until the rival is frozen.
    const frost = createFrostShell();
    kart.group.add(frost.group);
    return {
      skin,
      plan: RIVAL_PLANS[index % RIVAL_PLANS.length],
      kart,
      frost,
      // The driver at the wheel, kept so the cut scene can show them
      // getting into their cart before the start lights count the grid in.
      driver,
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      travel: 0,
      index: 0,
      steer: 0,
      lean: 0,
      // How long it takes to gather speed again after the player's cart has
      // driven into it.
      stunTimer: 0,
      // How long it keeps edged over after the player's horn, letting the
      // honking cart pass.
      yieldTimer: 0,
      // How long a Chill Cone's frost holds it, and how long the ice still
      // steams and fades after the frost has worn off.
      frostTimer: 0,
      thawTimer: 0,
      steamAcc: 0,
      // How long it keeps its breath after driving into a Smoke Puff's cloud.
      smokeTimer: 0,
      // The rivals keep all four wheels down, so the roll stays flat: it is
      // kept for the replay line and the pose that read it.
      tip: 0,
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
      racer.stunTimer = 0;
      racer.yieldTimer = 0;
      racer.frostTimer = 0;
      racer.thawTimer = 0;
      racer.steamAcc = 0;
      racer.smokeTimer = 0;
      if (racer.frost) racer.frost.setGlow(0);
      racer.tip = 0;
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
    // Each rival's pass with the player: the player lines up ahead of the
    // rivals behind them on the grid — or level with the one beside them —
    // so a pass only starts once a rival has got ahead of them on the
    // route. A fresh race clears every pass and every nudge.
    this.passes = this.racers.map((racer) => {
      const gap = (racer.travel - this.playerTravel) * this.sampleMetres;
      racer.contact = false;
      return { state: gap > 0 ? 'chasing' : 'ahead', touched: false };
    });
    this.steam.reset();
    this.clock = 0;
  }

  /// Drives every rival for one frame. `started` is whether the player has
  /// put their foot down yet, and `time` the race clock the rivals finish by.
  /// Returns how many clean passes the player made this frame, which the
  /// race banks as style bonuses.
  update(dt, player, started, time) {
    this.clock += dt;
    this.frostTick(dt);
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
    this.steam.update(dt);
    return this.passThrough(started);
  }

  /// A Chill Cone spent: every rival's cart frosts over for `seconds` and
  /// crawls at a walking pace while the frost grips it, its throttle cut
  /// (see src/frost.js). A rival already holding a longer frost keeps it.
  chill(seconds = FROST_TIME) {
    for (const racer of this.racers) {
      if (racer.frostTimer >= seconds) continue;
      racer.frostTimer = seconds;
      racer.thawTimer = 0;
    }
  }

  /// A stronger gust of wind on a windy day shoves every rival a pace
  /// sideways across the grass — the same nudge the player's own cart takes:
  /// it moves the cart across its line while leaving its speed alone, and the
  /// rival's own steering brings it back onto the route. Never a crash and
  /// never a stop.
  gust(dt, wind) {
    if (!wind || !(wind.surge > 0)) return;
    const step = GUST_SHOVE_SPEED * wind.surge * dt;
    const dx = wind.dirX * step;
    const dz = wind.dirZ * step;
    const bx = this.layout.bounds.x;
    const bz = this.layout.bounds.z;
    for (const racer of this.racers) {
      racer.x = clamp(racer.x + dx, -bx, bx);
      racer.z = clamp(racer.z + dz, -bz, bz);
    }
  }

  /// A Smoke Puff drifting over the road: any rival that drives into its
  /// cloud backs off the throttle for a breath and slows as if gently hit,
  /// never stopping. `cloud` answers whether a spot (x, z) lies in thick
  /// smoke. A rival already catching its breath from the cloud, or held by a
  /// Chill Cone's frost, is left to it.
  smoke(dt, cloud) {
    for (const racer of this.racers) {
      if (racer.smokeTimer > 0) racer.smokeTimer = Math.max(0, racer.smokeTimer - dt);
      if (racer.smokeTimer > 0 || racer.frostTimer > 0) continue;
      if (!cloud.inside(racer.x, racer.z)) continue;
      this.hit(racer, 0);
      racer.smokeTimer = SMOKE_BREATH;
    }
  }

  /// The frost on every rival for one frame: its timer runs down, the ice
  /// glaze fades as it thaws and the steam rises off the carts frozen and
  /// thawing alike — quickest as the frost wears away.
  frostTick(dt) {
    for (const racer of this.racers) {
      if (racer.frostTimer > 0) {
        racer.frostTimer = Math.max(0, racer.frostTimer - dt);
        if (racer.frostTimer === 0) racer.thawTimer = FROST_THAW;
      } else if (racer.thawTimer > 0) {
        racer.thawTimer = Math.max(0, racer.thawTimer - dt);
      }
      const glow = racer.frostTimer > 0 ? 1 : racer.thawTimer / FROST_THAW;
      if (racer.frost) racer.frost.setGlow(glow);
      const frozen = racer.frostTimer > 0;
      if (frozen || racer.thawTimer > 0) {
        racer.steamAcc += dt * (frozen ? FROST_STEAM_ICED : FROST_STEAM_THAW);
        while (racer.steamAcc >= 1) {
          racer.steamAcc -= 1;
          this.steam.spawn(
            racer.x,
            racer.kart.group.position.y + 1.2 + Math.random() * 0.8,
            racer.z,
            Math.sin(racer.heading) * racer.speed,
            Math.cos(racer.heading) * racer.speed
          );
        }
      } else {
        racer.steamAcc = 0;
      }
    }
  }

  /// Reads every rival against the player for a clean pass this frame: the
  /// player drawing level with them from behind and pulling ahead of them
  /// without touching. Returns how many clean passes were completed.
  passThrough(started) {
    if (!started) return 0;
    let passes = 0;
    for (let i = 0; i < this.racers.length; i++) {
      const racer = this.racers[i];
      const pass = this.passes[i];
      // How far ahead of the player the rival is on the route, in metres:
      // positive while the player is behind them, negative once past.
      const gap = (racer.travel - this.playerTravel) * this.sampleMetres;
      // The two carts bumping is a nudge: it spoils the pass the player
      // was chasing them for.
      if (racer.contact) pass.touched = true;
      if (pass.state === 'ahead') {
        // The rival has got ahead: the player is behind them again, and a
        // fresh pass can begin.
        if (gap > 0) {
          pass.state = 'chasing';
          pass.touched = Boolean(racer.contact);
        }
      } else if (pass.state === 'chasing') {
        // Clear behind and still untouched: a fresh run-up can be clean.
        if (gap > PASS_CLEAR && !racer.contact) pass.touched = false;
        // Drawn level with them: the player is passing them now.
        if (gap <= 0) pass.state = 'passing';
      } else if (gap > PASS_BACK) {
        // Dropped back behind them: the pass is given up, to try again.
        pass.state = 'chasing';
      } else if (gap <= -PASS_AHEAD) {
        // Pulled ahead of them: a pass that never touched banks a bonus.
        if (!pass.touched && !racer.contact) passes++;
        pass.state = 'ahead';
        pass.touched = false;
      }
    }
    return passes;
  }

  /// Pushes the player's cart out of the rivals', taking the part of its
  /// velocity that was driving into them. The race calls this before it draws
  /// the player's cart, so the cart never ends a frame inside another.
  /// Returns how fast the cart was driving into them, 0 when it touched none.
  resolveCart(s, vel) {
    let knock = 0;
    for (const racer of this.racers) {
      // Overlapping a rival's cart is a nudge: the two carts bumped, which
      // spoils the pass the player was making on them.
      const dx = s.x - racer.x;
      const dz = s.z - racer.z;
      const distance = Math.hypot(dx, dz);
      racer.contact = distance < CART_SPACE;
      // How fast the player's cart is closing on the rival: its own velocity
      // into the rival, with the rival's own speed along its heading off it.
      if (distance > 0.001) {
        const nx = -dx / distance;
        const nz = -dz / distance;
        const rvx = Math.sin(racer.heading) * racer.speed;
        const rvz = Math.cos(racer.heading) * racer.speed;
        const closing = (vel.x - rvx) * nx + (vel.z - rvz) * nz;
        // The rival has to be touching, and the player's cart has to be the
        // one driving into it: a rival that runs into the back of a slower
        // cart is not knocked back for it, it only gets shoved round it.
        const into = vel.x * nx + vel.z * nz;
        if (racer.contact && into > 0 && closing >= HIT_MIN_SPEED) {
          this.hit(racer, closing);
        }
      }
      knock = Math.max(knock, pushOutOfCart(s, vel, racer.x, racer.z));
    }
    return knock;
  }

  /// A rival the player's cart has driven into: a gentle hit only slows it
  /// for a breath, its speed cut to HIT_KEEP and gathered again over
  /// HIT_STUN; a hard hit cuts it to HIT_CRASH_KEEP as well. It keeps all
  /// four wheels on the ground either way.
  hit(racer, closing) {
    racer.speed *= closing >= HIT_CRASH_SPEED ? HIT_CRASH_KEEP : HIT_KEEP;
    racer.stunTimer = HIT_STUN;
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
    const pace = this.difficulty.maxSpeed * RIVAL_PACE * this.difficulty.rivalPace;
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
        monkey: racer.skin.monkey ?? {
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
    // starts for everyone at once.
    const yawRate = started ? this.aim(racer, dt) : 0;
    if (!started) racer.speed = 0;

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

    // The cart is drawn once the whole pack has been pushed apart, so the
    // turn it just made is kept for that frame.
    racer.yawRate = yawRate;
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
    if (racer.yieldTimer > 0) racer.yieldTimer = Math.max(0, racer.yieldTimer - dt);
    // The lane it means to take through the bend, before it makes room for
    // anyone: a cart in the way of this line, cut and all, is gone round.
    const lane = side * cut + plan.line;
    const offset = clamp(
      lane + this.traffic(racer, near, lane) + this.yieldLine(racer),
      -LINE_MAX,
      LINE_MAX
    );
    const targetX = near.x + near.nx * offset;
    const targetZ = near.z + near.nz * offset;

    const error = angleDelta(Math.atan2(targetX - racer.x, targetZ - racer.z), racer.heading);
    const yawRate = clamp(error * STEER_RATE, -TURN_RATE, TURN_RATE);
    racer.heading += yawRate * dt;
    racer.steer += (clamp(-error * 2, -1, 1) - racer.steer) * (1 - Math.exp(-dt * 8));

    const pace = this.difficulty.maxSpeed * RIVAL_PACE * this.difficulty.rivalPace
      * plan.pace * this.rubber(racer);
    // Whatever the rubber band adds, a rival tops out at the player's own top
    // speed: the pack hunts the player down without out-dragging them.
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
    // A rival frosted over by a Chill Cone has its throttle cut and crawls
    // at a walking pace until the frost wears off.
    const frosted = racer.frostTimer > 0;
    if (frosted) target = Math.min(target, FROST_CRAWL);
    // A rival slowed by the player's cart gathers its pace again over a
    // breath: until then it only holds its speed or slows for a bend.
    if (racer.stunTimer > 0) racer.stunTimer = Math.max(0, racer.stunTimer - dt);
    const stun = racer.stunTimer > 0;
    // The same throttle the player's cart has: the push falls away as the
    // speed climbs, so a rival does not out-accelerate a player on the same
    // throttle, and the brake bites at the same pace as the player's own.
    // The frost cuts the push to a trickle while it holds.
    const push = stun
      ? 0
      : Math.max(0, RIVAL_ACCEL - racer.speed * RIVAL_DRAG) * (frosted ? FROST_PUSH : 1) * dt;
    racer.speed = clamp(
      racer.speed + clamp(target - racer.speed, -RIVAL_BRAKE * dt, push),
      0,
      this.difficulty.maxSpeed * 1.5
    );
    return yawRate;
  }

  /// The player's horn: a rival driving ahead of the honking cart, close
  /// enough up the route to hear it, edges over to its own side of the path
  /// for a breath so the cart has the room to pass it. `cart` is the
  /// player's { x, z }.
  horn(cart) {
    if (!cart) return;
    for (const racer of this.racers) {
      const gap = (racer.travel - this.playerTravel) * this.sampleMetres;
      if (gap <= HORN_BEHIND || gap > HORN_REACH) continue;
      if (Math.hypot(racer.x - cart.x, racer.z - cart.z) > HORN_REACH + 6) continue;
      racer.yieldTimer = HORN_YIELD_TIME;
    }
  }

  /// The sideways shove a rival takes to get round another cart: one closing on
  /// a cart just ahead of it, close enough across to be in its way, moves over
  /// to the free side, so two of them share the path side by side instead of
  /// one driving through the other. The player's cart is a cart in its way
  /// too, so a rival goes round it rather than through it. `lane` is the line
  /// the rival means to take through the bend it can see, so a cart in the way
  /// of that line is gone round rather than run into. Metres of line, to the
  /// right positive.
  traffic(racer, near, lane) {
    let shove = 0;
    for (const other of this.racers) {
      if (other === racer) continue;
      shove = this.makeRoom(racer, near, other.x, other.z, other.travel, lane, shove);
    }
    return this.makeRoom(racer, near, this.playerX, this.playerZ, this.playerTravel, lane, shove);
  }

  /// One more cart weighed against a rival's line: if it is just ahead on the
  /// route and close enough across to be in the way, the line gives way by a
  /// lane's width, away from it. `shove` is what the rival has already given
  /// up this frame, so two carts in the way move it twice as far.
  makeRoom(racer, near, x, z, travel, lane, shove) {
    const gap = (travel - racer.travel) * this.sampleMetres;
    // Only a cart ahead is in the way; one behind has to get round this one.
    if (gap <= 0 || gap > OVERTAKE_RANGE) return shove;
    const lateral = (x - near.x) * near.nx + (z - near.z) * near.nz;
    const clearance = lateral - (lane + shove);
    if (Math.abs(clearance) > OVERTAKE_WIDTH) return shove;
    return shove + (clearance >= 0 ? -OVERTAKE_SHOVE : OVERTAKE_SHOVE);
  }

  /// The move a rival makes for the horn: over to the side of the path the
  /// honking cart is not on — its own line's side when the cart is straight
  /// behind it — so the cart has the room to pass. Zero once the yielding
  /// breath has passed.
  yieldLine(racer) {
    if (racer.yieldTimer <= 0) return 0;
    const here = this.sampleAt(racer.travel, this.scratchC);
    const lateral = (this.playerX - here.x) * here.nx + (this.playerZ - here.z) * here.nz;
    const line = racer.plan.line;
    let side;
    if (lateral > line + 0.2) side = -1;
    else if (lateral < line - 0.2) side = 1;
    else side = line >= 0 ? 1 : -1;
    return side * HORN_YIELD_SHOVE;
  }

  /// How hard a rival pushes: behind the player it lifts so it hunts them
  /// down and gets past, while ahead it keeps its full pace — it is out to
  /// win, not to wait for the player. Each rival takes its share of the band,
  /// so they close in at three rates rather than together.
  rubber(racer) {
    const gap = (racer.travel - this.playerTravel) * this.sampleMetres;
    // Ahead: nothing given up. Behind: it lifts at once, a little past the
    // player's own top speed so it can pull out and pass.
    const band = gap > 0
      ? Math.min(gap * RUBBER_GIVE_PER_METRE, RUBBER_GIVE)
      : Math.max(gap * RUBBER_LIFT_PER_METRE, -RUBBER_LIFT);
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

    // The body leans out of the turn, the way a cart's does.
    const lean = clamp(-yawRate * racer.speed * BODY_LEAN, -BODY_LEAN_MAX, BODY_LEAN_MAX);
    racer.lean += (lean - racer.lean) * (1 - Math.exp(-dt * 7));

    // A frosted cart shivers in the ice's grip, easing off as the frost
    // wears away.
    const frost = racer.frostTimer > 0 ? 1 : racer.thawTimer > 0 ? racer.thawTimer / FROST_THAW : 0;
    const shiver = frost > 0 ? Math.sin(this.clock * 44 + x * 2.1) * 0.035 * frost : 0;
    racer.kart.group.position.set(
      x + Math.sin(this.clock * 37 + z * 1.7) * 0.02 * frost,
      this.groundAt(x, z),
      z
    );
    racer.kart.group.rotation.set(-pitch + shiver, heading, racer.lean + shiver * 0.8);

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

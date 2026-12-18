// The course, with the driver's cart on the cart path and the monkey at the
// wheel. Drive around the loop with the keys or the stick: the cart raced in
// is the one picked on the start screen, so it stays the same all race.

import * as THREE from 'three';
import { Scene, disposeSceneGraph } from '../scene.js';
import { addButton, addText, addMeter, clearHUD } from '../hud.js';
import { registerIcons } from '../icons.js';
import { haptic } from '../haptics.js';
import { whoosh, pickupBlip, luckJingle, setSkid, stopSkid, resumeAudio, audioContext, horn, startTick } from '../sfx.js';
import { createAmbience } from '../ambience.js';
import { createMusic } from '../music.js';
import { createBirds } from '../birds.js';
import { createGeese } from '../geese.js';
import { DriftDust } from '../driftDust.js';
import { SkidMarks } from '../skidMarks.js';
import { createLayout, smoothstep, courseName, loadCourseIndex } from '../course/layout.js';
import { buildCourse } from '../course/course.js';
import { buildCheckpoints, updateCheckpointGlow, CHECKPOINT_COUNT, GATE_HALF_WIDTH } from '../course/checkpoints.js';
import { createRamps } from '../course/ramps.js';
import {
  CART_RADIUS,
  CRASH_MIN_SPEED,
  createColliders,
  bogAt,
  resolveCollisions
} from '../course/collision.js';
import { createEnvironment } from '../environment.js';
import { createGolfCart, CART_WHEEL_RADIUS } from '../models/golfCart.js';
import { createMonkey } from '../models/monkey.js';
import { skinById, loadSkinId } from '../models/skins.js';
import { monkeyById, loadMonkeyId } from '../models/monkeys.js';
import { PauseMenu } from '../pauseMenu.js';
import { DriveInput, hasTouchScreen } from '../controls.js';
import { formatTime, loadRecords, recordRace } from '../records.js';
import { loadCup, cupCourse, recordCupRace, CUP_RACES } from '../cup.js';
import { VictoryScene } from './VictoryScene.js';
import { StartScene } from './StartScene.js';
import { Minimap } from '../minimap.js';
import {
  createBoostPads,
  createBatteries,
  SpeedLines,
  PAD_RADIUS,
  PAD_FLASH,
  BATTERY_PICKUP,
  RESPAWN_TIME
} from '../boost.js';
import { createLuckBlocks, LUCK_HIT_RADIUS } from '../luck.js';
import { getDifficulty } from '../settings.js';
import { Rivals, startGrid, ordinal } from '../rivals.js';
import { createSafetyCar } from '../safetyCar.js';
import { addMuteButton, toggleMuted } from '../sound.js';
import {
  buildStartLights,
  setLamp,
  LAMP_COUNT,
  LAMP_DELAY,
  LAMP_BEAT,
  LAMP_GO
} from '../startLights.js';
import { GhostRecorder, ghostAt, loadGhost, loadGhostOn, saveGhost } from '../ghost.js';
import { CAMERA_VIEWS, loadCameraView, saveCameraView } from '../cameraView.js';
import {
  STYLE_BONUS,
  WIN_BONUS,
  STYLE_MIN_SLIP,
  styleFillRate,
  recordStyleScore
} from '../style.js';
import { bankStylePoints } from '../shop.js';
import { awardMedals } from '../medals.js';

// The horn: a toy to drive with. Its beep is short and quiet, and its shake
// is over before the next frame it could overlap, so mashing it cannot hold
// the cart still or stack shakes on top of each other.
const HORN_COOLDOWN = 0.45; // s between beeps
const HORN_SHAKE_TIME = 0.28; // s of shake after a beep

// Top speed comes from the chosen difficulty (see settings.js): Easy 10,
// Standard 12, Pro 14.5 m/s.
const REVERSE_SPEED = 4;
const ACCEL = 6;
const REVERSE_ACCEL = 3;
const BRAKE = 12;
const DRAG = 0.25;
const TURN_RATE = 1.7; // rad/s at full lock
// The camera's four views live in src/cameraView.js. While the start lights
// count the grid in, the chase camera holds back from the cart
// and a little higher, looking up at the gantry: from the chase position its
// lamps hang over the start line, just above the top of the screen, where the
// grid cannot read them. The camera settles behind the cart as they go green.
// The first-person view has no chase to hold back from: its eye stays in the
// driver's seat.
const START_BACK = 4.2; // extra metres behind the cart before the green
const START_UP = 2.4; // extra metres up before the green
const START_LOOK = 2.2; // extra metres up the look-at point before the green
const START_VIEW_RATE = 3; // how fast the start-line view lets go at GO!

// Boost: spent from the meter, adds speed and pulls the lens wider.
const BOOST_ACCEL = 9;
const BOOST_EXTRA = 6;
const BOOST_DRAIN = 0.4; // energy per second while boosting
const START_ENERGY = 0.5;
const BATTERY_ENERGY = 0.4;
// The pad's burst: its own short acceleration and speed above the ordinary
// top, a hard shove off the paint, and a life that eases out over its last
// half second rather than cutting dead as it ends.
const PAD_TIME = 1.6;
const PAD_ACCEL = 13;
const PAD_EXTRA = 7;
const PAD_MIN_SPEED = 11.5;
const PAD_ENERGY = 0.2; // pads recharge a little energy too
const PAD_COOLDOWN = 1.2;
const PAD_TAPER = 0.55; // s: the burst eases out over this long as it ends
const FOV_BOOST = 8;
const FOV_PAD = 6;

// Luck-block power-ups: a held item spent with E / the item button.
const TURBO_TIME = 2.4;
const TURBO_ACCEL = 11;
const TURBO_EXTRA = 6;
const TURBO_MIN_SPEED = 10;
const MAGNET_TIME = 6;
const MAGNET_RADIUS = 7;
const MAGNET_PULL = 14;
const HOP_TIME = 1.1;
const HOP_UP = 8.5;
const HOP_GRAVITY = 22;

// Arcade feel: body roll/pitch, suspension, drifting, jumps, speed steering.
const STEER_MAX_LOW = 0.55; // rad of front-wheel lock at low speed
const STEER_MAX_HIGH = 0.22; // rad at top speed — tighter, steadier
const STEER_RANGE = 8; // m/s over which the lock narrows
const DRIFT_MIN_SPEED = 4;
const DRIFT_YAW_BOOST = 1.35;
const DRIFT_GRIP = 0.55;
const DRIFT_SLIP_RATE = 3.2;
const DRIFT_ACCEL_CUT = 0.65;
// The skid marks: the rear wheels lay a dark stretch of track behind them
// while the cart slides in a drift or brakes hard, on the grass and the cart
// path alike. The marks are only drawn, so nothing in the physics sees them.
const SKID_DRIFT_SPEED = 3.5; // m/s the cart rolls at to leave them in a slide
const SKID_BRAKE_SPEED = 5; // m/s it must be going to leave them braking
const SKID_BRAKE_INPUT = 0.5; // how much of the brake it takes to count
const SKID_TRACK = 0.62; // m the rear wheels sit either side of the centre
const SKID_REAR = 0.95; // m behind the cart's centre they touch the ground
const BODY_ROLL_MAX = 0.11;
const BODY_PITCH_RATE = 0.010;
const SUSP_REST = 0;
const SUSP_SPRING = 60;
const SUSP_DAMP = 10;
const AIRBORNE_GRAVITY = 22;
const JUMP_MIN_RISE = 0.1; // m of ground dropping away under the cart
const JUMP_MIN_SPEED = 6;
const JUMP_COOLDOWN = 0.5;
const LAND_COMPRESS = -0.14;
const LAND_COMPRESS_TIME = 0.28;
const BUMP_SUSP = 0.05;

// The wooden kicker ramps (see src/course/ramps.js): driving up one at
// speed throws the cart into a long jump, well higher than cresting a hill
// gives. Holding drift and steering in the air spins the cart through a
// trick; landing with the wheels straight keeps its speed and banks a style
// bonus, and landing crooked kicks up dust, washes the speed off and empties
// the style meter.
const RAMP_POP = 0.62; // m/s of lift-off for every m/s it leaves the lip at
const RAMP_MIN_SPEED = 4; // m/s the cart has to be going to take off
const RAMP_MIN_LAUNCH = 2.6; // m/s of lift-off at the least
const RAMP_MAX_LAUNCH = 11; // m/s of lift-off at the most
const RAMP_LIP_REACH = 6; // m past the lip the cart may be and still take off
const RAMP_FORWARD = 0.5; // share of its speed that must head up the ramp
const TRICK_STEER_MIN = 0.25; // how much of the wheel a trick takes
const TRICK_SPIN_RATE = 9.6; // rad/s the cart spins at over a ramp
const TRICK_SETTLE = 16; // how quickly a trick comes round to the way ahead
const LAND_STRAIGHT = 0.5; // rad the nose may be off the travel and land straight
const LAND_STRAIGHT_WHEEL = 0.4; // of the wheel's lock, a straight landing takes
const LAND_CROOK_KEEP = 0.45; // share of its speed a crooked landing keeps

// Drift style: the meter a slide fills, the bonus a full meter pays into the
// score, and the flash a style bonus sets off in the corner.
const STYLE_FLASH_TIME = 1.3; // s the style bonus flashes for
// The drift boost a style bonus also kicks: a short burst of speed of its own,
// never drawn from the boost meter. Filling the meter again while the burst
// lasts stretches it — longer and faster — up to three stages in one drift.
const DRIFT_BOOST_STAGES = 3;
const DRIFT_BOOST_TIME = [0, 0.9, 1.4, 2.0]; // s the burst lasts by stage
const DRIFT_BOOST_EXTRA = [0, 5, 7, 9]; // m/s added to the top speed by stage
const DRIFT_BOOST_ACCEL = [0, 7, 8.5, 10]; // m/s² of push by stage

// Gravity and the cart's body: a corner taken harder than the wheels can hold
// lifts the inner pair off the ground, and the cart rolls out onto the outer
// pair about the line their wheels touch along. The roll is driven by the two
// moments about that line — the turn's pull on the body, at the height of its
// centre of mass, and the body's own weight, at the reach it has from the
// outer wheels — and slowed by its tyres scrubbing sideways. So the body
// speeds up, rocks and overshoots off the balance the way a cart does, rather
// than leaning to an angle set for it; past the balance point, where the
// centre of mass passes over the outer wheels, the weight takes it over onto
// its side. The pull is counted at the level's own top speed — a boost's
// extra speed is a straight-line gift — so a burst never tips the cart sooner
// than the same corner would at full speed without it.
const TIP_WIDTH = 0.62; // m from the centre line to the wheels either side
const TIP_HEIGHT = 0.31; // m the body's centre of mass stands above the ground
const TIP_GYRATION = 0.72; // m the body's own mass reaches from its centre
const TIP_DAMP = 6.5; // the tyres' scrub on the roll, in 1/s
const TIP_REST = 1.45; // rad: lying on its side, wheels in the air
const TIP_FALL_KICK = 10; // rad/s the cart is kicked over the balance point with
const TIP_MIN_SPEED = 6; // m/s below which it leans but cannot go over
const TIP_GRAVITY = 9.8; // m/s² pulling the body's weight down
// The cart comes down onto its side at a pace the eye can follow once it is
// over the balance point, rather than snapping over in a frame or two.
const TIP_FALL_MAX = 0.9; // rad/s: the fastest the cart rolls over onto its side
// The sideways pull at which the inner wheels lift: the pull's moment about
// the outer wheels matches the weight's at that cornering, so a gentler one
// only leans the body on its springs.
const TIP_LATERAL = (TIP_GRAVITY * TIP_WIDTH) / TIP_HEIGHT;
// The roll's own inertia: the body's mass about the outer contact line.
const TIP_INERTIA = TIP_WIDTH ** 2 + TIP_HEIGHT ** 2 + TIP_GYRATION ** 2;

// The wheelie: flooring the throttle from a standstill, or holding the wheelie
// button on Space at any speed, rears the cart's nose up. The throttle's own
// wheelie only rises at a crawl; the button's holds at any forward speed.
// Held up, the nose keeps rearing a little further — a moment past its
// balance point the cart goes over, as it does in a corner — and it settles
// back as the cart picks up speed, or the throttle and the button are eased,
// keeping its speed as it comes down. A long hold is banked as a style bonus
// into the score.
const WHEELIE_GAS = 0.95; // how far the throttle is floored to rear it
const WHEELIE_SPEED = 7; // m/s below which the throttle's wheelie stays up
const WHEELIE_ANGLE = 0.24; // rad of nose up a wheelie first rears to
const WHEELIE_CREEP = 0.16; // rad/s the nose rears further while held
const WHEELIE_BALANCE = 0.56; // rad of nose up past which it goes over
const WHEELIE_RISE = 14; // how quickly the nose comes up
const WHEELIE_SETTLE = 4; // how quickly it comes back down
const WHEELIE_UP = 0.12; // rad of nose up that counts as held up
const WHEELIE_HOLD = 0.8; // s held up that banks a style bonus
const WHEELIE_REAR = 0.95; // m the rear wheels sit behind the cart's centre
// The safety car: it is called when the cart is over, or held still with the
// throttle down for this long — wedged against a trunk or the fence.
const STUCK_TIME = 2.2;
const STUCK_SPEED = 0.6; // m/s under which a cart with the throttle down is stuck

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// A crash takes speed off by the level's crashKeep, and this is how long the
// next one waits, so scraping along the fence does not knock every frame.
const CRASH_COOLDOWN = 0.5;
// Driving into water or deep sand sags the cart down to a wade over a moment
// at this rate, rather than stopping it dead at the water's edge.
const BOG_SLOW = 9;
const BOG_RESPONSE = 6; // how quickly the ground under the cart takes hold
const GUIDE_ARROW_UP = 3.4; // metres above the cart's ground line
const GUIDE_ARROW_SIZE = 1.6;
const GUIDE_ARROW_FAR = 11; // metres ahead of the cart when the gate is far
const GUIDE_ARROW_NEAR = 6; // metres ahead when the gate is close

export class PlayScene extends Scene {
  /// `options.cup` runs the next race of a championship: on the course the
  /// cup is up to, and paying its points into the cup's table at the finish
  /// (see src/cup.js). `options.timeAttack` runs the player's cart alone on
  /// the course picked, against the best line on it: no rivals on the grid
  /// and the ghost always racing (see src/ghost.js). `options.freeDrive`
  /// runs the chosen course to learn it: no rivals, no clock, the gates
  /// standing but none counting, and no record or ghost read or written.
  /// Without any of them a single race runs on the course picked with the
  /// rivals, as it always has.
  constructor(game, options = {}) {
    super(game);
    this.cup = Boolean(options.cup);
    this.timeAttack = Boolean(options.timeAttack);
    this.freeDrive = Boolean(options.freeDrive);
  }

  create() {
    const root = this.root;

    // The level the player picked on the start screen. Read once, here, so a
    // race always plays at the level it started with.
    this.difficulty = getDifficulty();

    // The course: the one the cup is up to for a championship race, and the
    // one picked on the start screen for a single race.
    this.cupRace = this.cup ? cupCourse(loadCup()) : 0;
    this.courseIndex = this.cup ? this.cupRace : loadCourseIndex();
    this.layout = createLayout(this.courseIndex);
    const theme = this.layout.theme;
    // The gates go up first: the course runs a dirt shortcut between two of
    // them, so it has to know where they are before it is dressed.
    this.gates = buildCheckpoints(root, this.layout);
    // The start gantry over the start line: its three lamps count the grid
    // down, and the green lets the race go.
    this.startLights = buildStartLights(root, this.layout);
    this.lamps = this.startLights.lamps;
    const built = buildCourse(root, this.layout, { gates: this.gates });
    this.golfers = built.golfers;
    // The birds roosting in the trees: the horn lifts the ones in the
    // nearest trees out of their crowns and away across the course.
    this.birds = createBirds(root, built.trees);
    // The geese: three loose flocks grazing the fairways and the pond banks,
    // waddling out of the cart's way and lifting off at the horn.
    this.geese = createGeese(root, this.layout);
    // The ponds, which mirror the sky, ripple, and splash a cart that drives
    // into them, and the dirt shortcut that cuts a corner between two gates.
    this.water = built.water;
    this.shortcut = built.shortcut;
    // The time and weather: the sky, the sun, the fog, the course lamps along
    // the path and the gates' glow after dark. Below the minimap on the right
    // is where its picker sits, so the two never fight over the corner.
    this.env = createEnvironment(root, this.game.camera, {
      layout: this.layout,
      theme,
      gates: { postMat: this.gates.postMat, mats: this.gates.mats },
      buttonStyle: { top: 'calc(env(safe-area-inset-top) + 232px)' },
      panelStyle: { top: 'calc(env(safe-area-inset-top) + 304px)' }
    });
    // Everything solid on the course, read once: the trunks, the shrubs, the
    // boulders, the gate and sign posts and the lamps as circles, and the
    // fence rails and the clubhouse walls as segments. The player's cart and
    // every rival are pushed out of the same set, so neither drives through
    // any of it (src/course/collision.js).
    this.solid = {
      ...built,
      posts: [
        ...(built.posts ?? []),
        ...(this.gates.posts ?? []),
        ...(this.startLights.posts ?? []),
        ...(this.env.lampPosts ?? [])
      ]
    };
    this.colliders = createColliders(this.solid);
    this.pads = createBoostPads(this.layout);
    root.add(this.pads.group);
    this.batteries = createBatteries(this.layout);
    root.add(this.batteries.group);
    this.luck = createLuckBlocks(this.layout);
    root.add(this.luck.group);
    // The wooden kicker ramps: a wide one on a long straight of the cart
    // path and a narrower one on the shortcut, built clear of the pads, the
    // luck blocks, the gates and the start line. The cart rides over their
    // boards and takes off from their lips (see groundAt and updateJump).
    const ramps = createRamps(this.layout, this.shortcut, this.gates, {
      pads: this.pads.pads,
      luck: this.luck.blocks
    });
    this.ramps = ramps.ramps;
    root.add(ramps.group);
    this.lines = new SpeedLines();
    root.add(this.lines.group);
    this.dust = new DriftDust();
    root.add(this.dust.group);
    // The tyre marks the cart lays on the ground while it slides: drawn only,
    // so nothing in the race's physics sees them.
    this.skids = new SkidMarks();
    root.add(this.skids.group);
    // The course's own sound: wind, birdsong, the cart's motor and the splash
    // of a pond. It starts once the player's first gesture lets audio run, and
    // keeps trying to start until then.
    this.ambience = createAmbience();
    this.ambience.start();
    // The race's own music: a looping arcade tune that starts with the first
    // gesture the same way the ambience does, and lifts while the cart boosts.
    this.music = createMusic();
    this.music.start();
    this.shortcutTimer = 0;
    this.wasInWater = false;

    // The cart's shadow: a soft dark blob on the ground under it, which is
    // what plants the cart on the ground. Shadow maps are off, so this is the
    // cheap stand-in for them.
    this.shadow = new THREE.Group();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 3.2),
      new THREE.MeshBasicMaterial({
        map: shadowTexture(),
        color: '#0a1408',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.renderOrder = 1;
    this.shadow.add(shadowPlane);
    root.add(this.shadow);

    // The guide arrow: a floating chevron above the cart that turns towards
    // the next gate. Hidden on Pro, where its setting says no arrow shows.
    {
      const shape = new THREE.Shape();
      shape.moveTo(0, 1);
      shape.lineTo(0.62, 0.28);
      shape.lineTo(0.25, 0.28);
      shape.lineTo(0.25, -0.85);
      shape.lineTo(-0.25, -0.85);
      shape.lineTo(-0.25, 0.28);
      shape.lineTo(-0.62, 0.28);
      shape.closePath();
      this.guideArrow = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false }),
        new THREE.MeshStandardMaterial({
          color: '#ffd166',
          emissive: '#ff9d00',
          emissiveIntensity: 0.45,
          roughness: 0.5
        })
      );
      this.guideArrow.geometry.center();
      this.guideArrow.scale.setScalar(GUIDE_ARROW_SIZE);
      this.guideArrow.visible = this.difficulty.guideArrow;
      root.add(this.guideArrow);
    }
    this.crashCooldown = 0;

    this.state = { x: 0, z: 0, heading: 0, speed: 0 };
    this.steer = 0;
    this.shownKmh = -1;
    this.input = { steer: 0, gas: 0, brake: 0, drift: false, wheelie: false };
    this.drive = new DriveInput();
    this.desired = new THREE.Vector3();
    this.lookAt = new THREE.Vector3();
    // The first-person view's eye and upright, both in the cart's own space:
    // the eye is carried onto the cart's frame every frame, so the view rides
    // with it rather than trailing behind it.
    this.eye = new THREE.Vector3();
    this.eyeUp = new THREE.Vector3(0, 1, 0);

    this.boostEnergy = START_ENERGY;
    this.padTimer = 0;
    this.raceTime = 0;
    this.raceStarted = false;
    this.finished = false;
    // The race can be frozen where it stands: update stops at its first line
    // while paused, so nothing in the world, the clocks or the sound moves.
    this.paused = false;
    this.splits = [];
    this.boostKey = false;
    this.boostButton = false;
    this.gasButton = false;
    this.brakeButton = false;
    this.wasBoosting = false;
    // The horn: its cooldown, the shake it leaves in the cart, and whether
    // the key is down (the key only blows once per press).
    this.hornCooldown = 0;
    this.hornShake = 0;
    this.baseFov = this.game.camera.fov;
    this.fovKick = 0;
    this.viewFov = 0;

    // Held power-up from a luck block, and its timers.
    this.item = null;
    this.turboTimer = 0;
    this.magnetTimer = 0;
    this.hopTimer = 0;
    this.hopY = 0;
    this.hopVy = 0;
    this.itemBannerTimer = 0;

    // Arcade driving feel: velocity split, suspension, body lean, jumps.
    this.vel = { x: 0, z: 0 };
    this.drifting = false;
    this.driftButton = false;
    this.driftKey = false;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.suspY = 0;
    this.suspVy = 0;
    this.airY = 0;
    this.airVy = 0;
    this.airborne = false;
    this.jumpCooldown = 0;
    // The kicker ramps: the ramp whose boards the cart was over last frame,
    // whether it is in the long jump a ramp's lip threw it into, and the
    // angle its nose has spun from the way it is travelling, which is the
    // trick it is turning in the air.
    this.rampOn = null;
    this.rampJump = false;
    this.trickSpin = 0;
    // The wheelie: the nose's lift, how long it has been up, and how long
    // it has been held up since the last style bonus it banked.
    this.wheelie = 0;
    this.wheelieTime = 0;
    this.wheelieHeld = 0;
    this.groundY = 0;
    this.prevGroundY = 0;
    this.landTimer = 0;
    this.dustTimer = 0;
    this.wasDrifting = false;
    // The cart leans on its wheels, and gravity decides when that is too much:
    // the roll angle it is holding, the way it is rolling, and whether it is on
    // four wheels, up on two, going over or already on its side.
    this.tip = 0;
    this.tipVel = 0;
    this.tipSide = 1;
    this.tipTimer = 0;
    this.tipState = 'drive';
    // How fast the cart is really moving over the ground, which is what tells
    // a cart held still against a trunk from one driving on.
    this.actualSpeed = 0;
    // How long the cart has been held still with the throttle down, which is
    // how the scene knows to call the safety car.
    this.stuckTimer = 0;
    // How firm the ground under the cart is: 1 on the grass, less in a pond
    // or in the deep sand of a bunker (src/course/collision.js).
    this.bog = 1;

    this.skinId = loadSkinId();
    this.monkeyId = loadMonkeyId();
    this.kart = null;
    this.buildCart();
    this.env.setCart(this.kart);
    // The three rivals on the grid beside the player, driving the same
    // checkpoint route. `this.rivals` is the live array of dots the minimap
    // draws, moved with the carts every frame. A time attack has no rivals
    // on the grid, and neither does a free drive: there the player's cart
    // has the course to itself.
    this.opponents = this.timeAttack || this.freeDrive
      ? null
      : new Rivals(
        this.root,
        this.layout,
        this.difficulty,
        this.solid,
        (x, z) => this.groundAt(x, z)
      );
    this.rivals = this.opponents ? this.opponents.dots : [];
    // The marshal's cart on the shoulder behind the start line: it comes out
    // to a cart that is stuck or over on its side (src/safetyCar.js).
    this.safety = createSafetyCar(this.root, this.layout, {
      onRescue: (reason) => this.recoverCart(reason)
    });
    this.safetyTimer = 0;
    this.safetyCalled = false;
    // The ghost of this course's best run: the start screen's choice to show
    // it, and the line the fastest race on this course took, kept per course
    // so a ghost is only ever drawn over the ground it was driven on. The
    // ghost is only drawn, never raced, so nothing bumps into it and it is in
    // no results board. The recorder opens with the green light and stores the
    // line when this race is the fastest on its course. A time attack races
    // the ghost itself, so there it shows even with the choice turned off; a
    // free drive keeps no ghost, so none is read there and none is shown.
    this.ghostOn = !this.freeDrive && (this.timeAttack || loadGhostOn());
    this.ghost = this.freeDrive ? null : loadGhost(this.courseIndex);
    this.ghostKart = null;
    this.ghostPos = { x: 0, z: 0, heading: 0 };
    this.ghostRecorder = null;
    if (this.ghostOn && this.ghost) this.buildGhost();
    // The camera view the player last picked: V or the camera button steps
    // through the four of them (see src/cameraView.js). A first-person view
    // puts the eye where the driver sits, so the driver is hidden from it.
    this.cameraView = loadCameraView();
    this.applyCameraView();
    this.resetCart();
    this.followCamera(0);
    this.raceClock = 0;

    this.minimap = new Minimap(this.layout, this);

    registerIcons([
      'rotate-ccw', 'car', 'x', 'home', 'zap', 'battery-charging', 'magnet',
      'rocket', 'wind', 'chevrons-up', 'hand', 'map', 'pause', 'video',
      'volume-2', 'volume-x', 'eye', 'eye-off'
    ]);
    // The way into the map by touch. A tiny panel hides the corner map, so a
    // finger needs a button of its own there — the M key serves a keyboard —
    // sitting in the corner the map itself would take. It shows only while the
    // map is hidden, so a big panel keeps its clean corner.
    this.mapButton = addButton({
      icon: 'map',
      label: 'Course map',
      onPress: () => this.minimap.toggle(),
      style: {
        position: 'absolute',
        top: 'calc(env(safe-area-inset-top) + 88px)',
        right: 'calc(env(safe-area-inset-right) + 16px)',
        display: 'none'
      }
    });
    this.mapButtonShown = false;
    // A touch screen gets its stick and its pedals; a keyboard or a mouse plays
    // without them.
    const touch = hasTouchScreen();
    this.speedText = addText('0 km/h', {
      top: 'calc(env(safe-area-inset-top) + 16px)',
      left: '16px'
    });
    this.timeText = addText('0:00.00', {
      top: 'calc(env(safe-area-inset-top) + 44px)',
      left: '16px'
    });
    // The best time to chase on this course, read once when the race starts.
    // A free drive keeps no record, so none is read there and there is no
    // best line to chase.
    this.bestRecords = this.freeDrive
      ? { bestTime: null, bestSplits: null, history: [] }
      : loadRecords(this.courseIndex);
    this.bestText = addText('', {
      top: 'calc(env(safe-area-inset-top) + 72px)',
      left: '16px',
      fontSize: '13px',
      color: 'var(--muted)'
    });
    // The live gap: the current time against the best run's time at the same
    // checkpoint. Below the best line; empty until the first split is in.
    this.deltaText = addText('', {
      top: 'calc(env(safe-area-inset-top) + 94px)',
      left: '16px',
      fontSize: '14px',
      fontWeight: '700'
    });
    // What the race leaves on the screen: the speed, the clock, the gates and
    // the place in the pack — the gates and the place on one line, so the
    // corner stays short — then the best time to chase and the gap to it. A
    // race has no room for anything else, so the cart, the course, the level
    // and the keys are only up before the first press of the throttle.
    this.progressText = addText('', {
      top: 'calc(env(safe-area-inset-top) + 116px)',
      left: '16px',
      fontSize: '15px',
      fontWeight: '700'
    });
    this.cartText = addText(`${skinById(this.skinId).name} · ${monkeyById(this.monkeyId).name}`, {
      top: 'calc(env(safe-area-inset-top) + 146px)',
      left: '16px',
      fontSize: '13px',
      color: 'var(--muted)'
    });
    this.courseText = addText(this.cup
      ? `Cup ${this.cupRace + 1} of ${CUP_RACES} · ${courseName(this.courseIndex)}`
      : courseName(this.courseIndex), {
      top: 'calc(env(safe-area-inset-top) + 168px)',
      left: '16px',
      fontSize: '13px',
      color: 'var(--muted)'
    });
    this.difficultyText = addText(`Level · ${this.difficulty.name}`, {
      top: 'calc(env(safe-area-inset-top) + 190px)',
      left: '16px',
      fontSize: '13px',
      color: 'var(--muted)'
    });
    this.updateProgress();
    this.updateBestLine();
    // A free drive has no clock, no place and no gates to count: the corner
    // keeps the speed, the boost meter and the style meter, and the timer,
    // the best line, the gap to it and the checkpoint line stay off the
    // screen, so an unlimited run reads as driving rather than as a race.
    if (this.freeDrive) {
      this.timeText.style.display = 'none';
      this.bestText.style.display = 'none';
      this.deltaText.style.display = 'none';
      this.progressText.style.display = 'none';
    }
    this.hintText = addText(
      hasTouchScreen()
        ? 'Steer with the stick · hold gas to go and brake to stop'
        : 'Arrow keys or WASD to drive · S to brake · Shift to boost · Space for a wheelie · F to drift · H for the horn · E to use a power-up · M for the map · V for the camera · P to pause · R to restart · K to mute · B for the controls',
      {
        top: 'calc(env(safe-area-inset-top) + 214px)',
        left: '16px',
        maxWidth: '220px',
        fontSize: '13px',
        color: 'var(--muted)'
      }
    );
    // The lines that are only there before the race begins: they name what is
    // being driven and on what, and how to drive it, and go as soon as the
    // throttle is pressed so the screen is the race and nothing else.
    this.introLines = [this.cartText, this.courseText, this.difficultyText, this.hintText];
    this.introShown = true;
    // The row of buttons in the corner: restart, home, pause, camera view
    // and the sound switch. All five are the same size with the same gaps,
    // so the whole row still fits a phone's width.
    const cornerButton = (offset) => ({
      position: 'absolute',
      top: 'calc(env(safe-area-inset-top) + 14px)',
      right: `calc(env(safe-area-inset-right) + ${offset}px)`,
      width: '52px',
      height: '52px'
    });
    addButton({
      icon: 'rotate-ccw',
      label: 'Restart',
      onPress: () => this.restart(),
      style: cornerButton(16)
    });
    addButton({
      icon: 'home',
      label: 'Home',
      onPress: () => this.goHome(),
      style: cornerButton(74)
    });
    // Pause: P or Escape does the same from a keyboard.
    addButton({
      icon: 'pause',
      label: 'Pause the race',
      onPress: () => this.pauseRace(),
      style: cornerButton(132)
    });
    // The camera view: V does the same from a keyboard.
    this.cameraButton = addButton({
      icon: 'video',
      label: 'Camera view',
      onPress: () => this.cycleCamera(),
      style: cornerButton(190)
    });
    // The sound switch: K does the same from a keyboard. It shows the
    // speaker crossed out while the game is silent (see src/sound.js).
    this.soundButton = addMuteButton(cornerButton(248));
    // The controls switch: B does the same from a keyboard. It hides every
    // control, readout and panel the race puts over the course and brings
    // them all back, for a clean look at the fairway — and it stays itself,
    // so a finger always has the way back.
    this.controlsHidden = false;
    this.controlsButton = addButton({
      icon: 'eye-off',
      label: 'Hide the controls',
      onPress: () => this.toggleControls(),
      style: cornerButton(306)
    });
    this.controlsButton.classList.add('controls-toggle');
    addText('BOOST', {
      bottom: 'calc(env(safe-area-inset-bottom) + 40px)',
      left: '0',
      right: '0',
      textAlign: 'center',
      fontSize: '11px',
      letterSpacing: '0.12em'
    });
    this.meter = addMeter({
      bottom: 'calc(env(safe-area-inset-bottom) + 22px)',
      left: '0',
      right: '0',
      width: 'min(200px, 42vw)',
      margin: '0 auto'
    });
    this.meter.set(this.boostEnergy);

    // The style bonus's flash in the lower-left corner: a drift filled, a
    // wheelie held long or a ramp landed clean sets it off.
    this.buildStyleBonus();
    this.resetStyle();

    // The held power-up: a badge top-centre naming it, a use button while it
    // is held, and a short banner when a fresh one lands.
    this.itemText = addText('', {
      top: 'calc(env(safe-area-inset-top) + 16px)',
      left: '0',
      right: '0',
      textAlign: 'center',
      fontSize: '17px',
      fontWeight: '700'
    });
    this.itemText.style.display = 'none';
    this.itemBanner = addText('', {
      top: 'calc(env(safe-area-inset-top) + 48px)',
      left: '0',
      right: '0',
      textAlign: 'center',
      fontSize: '22px',
      fontWeight: '800',
      pointerEvents: 'none'
    });
    this.itemBanner.style.display = 'none';
    // The GO! that flashes over the course as the lights turn green.
    this.goFlash = addText('GO!', {
      top: '34%',
      left: '0',
      right: '0',
      textAlign: 'center',
      fontSize: '72px',
      fontWeight: '800',
      color: '#35ff62',
      textShadow: '0 4px 22px rgba(4, 10, 18, 0.45)',
      pointerEvents: 'none'
    });
    this.goFlash.style.display = 'none';
    // The safety car's popup: a card that comes up over the course when the
    // marshal's cart is called out, saying help is on its way, and again
    // when it has the cart back on its four wheels. It pops in, holds for a
    // moment and fades away by itself, and takes no taps.
    registerIcons(['siren'], document.documentElement, '#1b1405');
    this.safetyPopup = document.createElement('div');
    this.safetyPopup.className = 'safety-popup';
    this.safetyPopup.setAttribute('role', 'status');
    this.safetyPopup.setAttribute('aria-live', 'assertive');
    this.safetyPopup.style.pointerEvents = 'none';
    const siren = document.createElement('span');
    siren.className = 'safety-popup-icon';
    const words = document.createElement('span');
    words.className = 'safety-popup-words';
    this.safetyTitle = document.createElement('span');
    this.safetyTitle.className = 'safety-popup-title';
    this.safetyHint = document.createElement('span');
    this.safetyHint.className = 'safety-popup-hint';
    words.append(this.safetyTitle, this.safetyHint);
    this.safetyPopup.append(siren, words);
    this.safetyPopup.style.display = 'none';
    document.getElementById('hud').appendChild(this.safetyPopup);
    this.itemButton = addButton({
      icon: 'zap',
      label: 'Use power-up',
      onPress: () => this.useItem(),
      style: {
        position: 'absolute',
        // A touch screen's bottom corner is taken by the pedals, so a held
        // power-up sits in the line above the brake button instead.
        right: touch ? '176px' : '24px',
        bottom: touch
          ? 'calc(env(safe-area-inset-bottom) + 176px)'
          : 'calc(env(safe-area-inset-bottom) + 196px)',
        width: touch ? '58px' : '64px',
        height: touch ? '58px' : '64px'
      }
    });
    this.itemButton.style.display = 'none';
    // Drift is held on Shift, or on this button on a touch screen. It shows
    // only on coarse pointers, beside boost above the pedals.
    if (hasTouchScreen()) {
      addButton({
        icon: 'wind',
        label: 'Drift',
        onPress: () => { this.driftButton = true; },
        onRelease: () => { this.driftButton = false; },
        style: {
          position: 'absolute',
          right: '100px',
          bottom: 'calc(env(safe-area-inset-bottom) + 176px)',
          width: '58px',
          height: '58px',
          backgroundColor: 'color-mix(in srgb, #f59e0b 26%, transparent)'
        }
      });
    }
    // The pedals, for a thumb: gas in the corner, brake just above it. They
    // ask for the same as W and S, so either way of playing works on a
    // device that has both (see src/controls.js for the stick).
    if (touch) {
      addButton({
        icon: 'chevrons-up',
        label: 'Gas',
        onPress: () => { this.gasButton = true; },
        onRelease: () => { this.gasButton = false; },
        style: {
          position: 'absolute',
          right: '24px',
          bottom: 'calc(env(safe-area-inset-bottom) + 30px)',
          width: '68px',
          height: '68px',
          backgroundColor: 'color-mix(in srgb, #22c55e 30%, transparent)'
        }
      });
      addButton({
        icon: 'hand',
        label: 'Brake',
        onPress: () => { this.brakeButton = true; },
        onRelease: () => { this.brakeButton = false; },
        style: {
          position: 'absolute',
          right: '24px',
          bottom: 'calc(env(safe-area-inset-bottom) + 108px)',
          width: '58px',
          height: '58px',
          backgroundColor: 'color-mix(in srgb, #ef4444 26%, transparent)'
        }
      });
    }
    if (hasTouchScreen()) {
      addButton({
        icon: 'zap',
        label: 'Boost',
        onPress: () => { this.boostButton = true; },
        onRelease: () => { this.boostButton = false; },
        style: {
          position: 'absolute',
          right: '24px',
          bottom: 'calc(env(safe-area-inset-bottom) + 176px)',
          width: '58px',
          height: '58px',
          backgroundColor: 'color-mix(in srgb, #22d3ee 26%, transparent)'
        }
      });
    }
    // The horn: H on a keyboard, and a button beside the brake on a touch
    // screen, so the toy is there on whatever the game is played with.
    registerIcons(['megaphone']);
    addButton({
      icon: 'megaphone',
      label: 'Horn',
      onPress: () => this.blowHorn(),
      style: {
        position: 'absolute',
        right: touch ? '176px' : '24px',
        bottom: touch
          ? 'calc(env(safe-area-inset-bottom) + 108px)'
          : 'calc(env(safe-area-inset-bottom) + 112px)',
        width: touch ? '58px' : '64px',
        height: touch ? '58px' : '64px',
        backgroundColor: 'color-mix(in srgb, #f472b6 26%, transparent)'
      }
    });

    // The pause card, over everything else the race puts on the screen: on a
    // touch screen the pause button is behind it, so the card is the only thing
    // a thumb can reach.
    this.pauseMenu = new PauseMenu({
      onResume: () => this.resumeRace(),
      onRestart: () => this.restart(),
      onQuit: () => this.goHome()
    });

    this.onKey = (event) => {
      // F is the drift key, and Shift the boost's; both are held down, and a
      // key held over the pause card belongs to the card, not to the race.
      if (event.code === 'KeyF') {
        event.preventDefault();
        if (!this.paused) this.driftKey = true;
      }
      if (event.code === 'KeyH') {
        event.preventDefault();
        // One beep per press, however long the key is held down.
        if (!event.repeat && !this.paused) this.blowHorn();
      }
      if (event.code === 'KeyV') {
        event.preventDefault();
        // One step per press, however long the key is held down.
        if (!event.repeat && !this.paused) this.cycleCamera();
      }
      if (event.code === 'KeyK') {
        event.preventDefault();
        // One turn per press, over the pause card as well as the race: the
        // sound is not the race.
        if (!event.repeat) toggleMuted();
      }
      if (event.code === 'KeyB') {
        event.preventDefault();
        // One turn per press, however long the key is held down.
        if (!event.repeat) this.toggleControls();
      }
      if ((event.code === 'ShiftLeft' || event.code === 'ShiftRight') && !this.paused) {
        this.boostKey = true;
      }
      if (event.repeat) return;
      if (this.paused) {
        // On the pause card: P, Escape or Enter goes back into the race, R
        // starts a fresh one and Q goes back to the menu.
        if (event.code === 'KeyP' || event.code === 'Escape' || event.code === 'Enter') {
          event.preventDefault();
          this.resumeRace();
        } else if (event.code === 'KeyR') {
          event.preventDefault();
          this.restart();
        } else if (event.code === 'KeyQ') {
          event.preventDefault();
          this.goHome();
        }
        return;
      }
      if (event.code === 'KeyR') this.restart();
      else if (event.code === 'KeyE') this.useItem();
      else if (event.code === 'Escape' && this.env.panelOpen) this.env.closePanel();
      else if (event.code === 'Escape' || event.code === 'KeyP') {
        event.preventDefault();
        this.pauseRace();
      }
    };
    this.onKeyUp = (event) => {
      if (event.code === 'KeyF') this.driftKey = false;
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') this.boostKey = false;
    };
    this.onBlur = () => {
      this.boostKey = false;
      this.boostButton = false;
      this.gasButton = false;
      this.brakeButton = false;
      this.driftKey = false;
      this.driftButton = false;
    };
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    // A browser starts no audio before the first gesture; unlock it then. On
    // the pause card the sound waits with the rest of the race, so the
    // listeners stay for the gesture that goes back in.
    this.onFirstInput = () => {
      if (this.paused) return;
      resumeAudio();
      this.ambience.start();
      this.music.start();
      window.removeEventListener('keydown', this.onFirstInput);
      window.removeEventListener('pointerdown', this.onFirstInput);
    };
    window.addEventListener('keydown', this.onFirstInput);
    window.addEventListener('pointerdown', this.onFirstInput);
  }

  update(dt) {
    if (this.finished) return;
    // Paused: the frame stops on this line, so the cart, the rivals, the
    // clock, the weather, the water, the birds and the sound all hold where
    // they are, and the race clock does not count the time on the card.
    if (this.paused) return;
    this.env.update(dt);
    this.raceClock += dt;
    updateCheckpointGlow(this.gates, this.passed, this.raceClock, this.env.darkness);
    // The start lights count the grid down, and the green lets the race go.
    this.updateStartLights(dt);

    // The water: the ripples drift across every pond, and each one takes the
    // light of the sky it is mirroring, so it goes copper at sunset and black
    // after dark.
    this.water.update(dt, this.env);
    const input = this.drive.read(this.input);
    // The on-screen gas and brake pedals ask for exactly what W and S ask
    // for, so the touch controls and the keys share one set of intentions.
    if (this.gasButton) input.gas = 1;
    if (this.brakeButton) input.brake = 1;
    // Until the lights turn green the throttle is dead: a player who revs on
    // the grid does not move, and neither the brake, the drift nor the
    // wheelie button has any hold on the cart.
    if (!this.raceStarted) {
      input.gas = 0;
      input.brake = 0;
      input.drift = false;
      input.wheelie = false;
    }
    const s = this.state;

    // A cart that is going over, or is over on its side, has no drive left in
    // it: its wheels are off the ground, so the pedals and the wheel do
    // nothing and it slides to a stop.
    const tipped = this.tipState === 'falling' || this.tipState === 'over';
    if (tipped) {
      input.steer = 0;
      input.gas = 0;
      input.brake = 0;
      input.drift = false;
      input.wheelie = false;
    }

    // The level's hand on the wheel. Easy steers a little for the driver when
    // the wheel is left alone, and every level takes its lock at its own pace:
    // softer and slower on Easy, straight to the driver's hands on Pro.
    this.applyAssist(input, s);
    this.steer += (input.steer - this.steer) * (1 - Math.exp(-dt * this.difficulty.steerResponse));

    // The race clock runs from the green light of the start gantry (see
    // updateStartLights), where the race is let go and the line of this
    // race starts to be recorded, so a race that sets a record also
    // leaves the ghost to chase. A free drive has no clock at all.
    if (this.raceStarted && !this.freeDrive) this.raceTime += dt;
    this.syncIntro();

    // The ground under the cart: a pond and the deep sand of a bunker give it a
    // fraction of its speed and of its grip, taking hold over a moment, so a
    // shortcut through either is a wade rather than a wall.
    const firmness = bogAt(this.layout, s.x, s.z);
    this.bog += (firmness - this.bog) * (1 - Math.exp(-dt * BOG_RESPONSE));

    // Boost is held on F or the button, and only works once the lights are
    // green, while the meter lasts.
    const boosting = this.raceStarted && (this.boostKey || this.boostButton)
      && this.boostEnergy > 0;
    if (boosting && !this.wasBoosting) {
      haptic('boost');
      whoosh(0.16, 1.35);
    }
    if (boosting) this.boostEnergy = Math.max(0, this.boostEnergy - BOOST_DRAIN * dt);
    this.wasBoosting = boosting;

    // The pad's burst runs down on its own timer.
    if (this.padTimer > 0) this.padTimer = Math.max(0, this.padTimer - dt);
    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - dt);
    // The horn's cooldown and its shake run down, and the birds on the wing
    // fly on across the course.
    if (this.hornCooldown > 0) this.hornCooldown = Math.max(0, this.hornCooldown - dt);
    if (this.hornShake > 0) this.hornShake = Math.max(0, this.hornShake - dt);
    this.birds.update(dt);

    // Held power-up bursts run down too.
    if (this.turboTimer > 0) this.turboTimer = Math.max(0, this.turboTimer - dt);
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    // The drift boost runs down on its own, and a burst that has run out
    // takes its stage with it, so the next bonus starts again at the first.
    if (this.driftBoostTimer > 0) {
      this.driftBoostTimer = Math.max(0, this.driftBoostTimer - dt);
      if (this.driftBoostTimer === 0) this.driftBoostStage = 0;
    }
    if (this.itemBannerTimer > 0) {
      this.itemBannerTimer = Math.max(0, this.itemBannerTimer - dt);
      if (this.itemBannerTimer === 0) this.itemBanner.style.display = 'none';
    }
    this.updateHop(dt);
    if (this.hopTimer > 0) {
      this.airborne = true;
      this.airY = this.groundAt(s.x, s.z) + this.hopY;
      this.airVy = this.hopVy;
      this.prevGroundY = this.groundAt(s.x, s.z);
      // The Super Hop is no ramp's long jump: nothing it is in the air for
      // spins a trick or judges the wheels as the cart lands.
      this.rampOn = null;
      this.rampJump = false;
    }

    this.pads.update(dt);
    this.batteries.update(dt);
    this.luck.update(dt);
    // The pads, the batteries and the luck blocks all wait for the green:
    // the boost meter does not change until the race is let go.
    if (this.raceStarted) {
      this.checkBoostPads();
      this.checkBatteries();
      this.checkLuckBlocks();
      if (this.magnetTimer > 0) this.applyMagnet(dt);
    }

    // Gas pushes, brake slows and then reverses, and the ground drags. The
    // top speed is the chosen level's: Easy 10, Standard 12, Pro 14.5 m/s.
    let accel = input.gas * ACCEL * this.bog - s.speed * DRAG;
    // Over on its side the cart slides to a stop: its wheels are in the air
    // and no throttle reaches the ground.
    if (tipped) accel -= s.speed * 5;
    let cap = this.difficulty.maxSpeed;
    if (boosting) {
      accel += BOOST_ACCEL;
      cap += BOOST_EXTRA;
    }
    if (this.padTimer > 0) {
      // The burst eases off over its last half second, so the pad lets the
      // cart down gently rather than cutting its speed dead.
      const burst = Math.min(1, this.padTimer / PAD_TAPER);
      accel += PAD_ACCEL * burst;
      cap += PAD_EXTRA * burst;
    }
    if (this.turboTimer > 0) {
      accel += TURBO_ACCEL;
      cap += TURBO_EXTRA;
    }
    // The drift boost pushes above the cart's top speed, faster with each
    // stage; it is the bonus's own and leaves the boost meter alone.
    if (this.driftBoostTimer > 0) {
      accel += DRIFT_BOOST_ACCEL[this.driftBoostStage];
      cap += DRIFT_BOOST_EXTRA[this.driftBoostStage];
    }
    if (input.brake > 0) accel -= input.brake * (s.speed > 0.5 ? BRAKE : REVERSE_ACCEL);
    const wantsDrift = (input.drift || this.driftKey || this.driftButton)
      && Math.abs(s.speed) >= DRIFT_MIN_SPEED && !this.airborne;
    if (wantsDrift && this.drifting) accel *= DRIFT_ACCEL_CUT;
    // Water and deep sand bog the cart down to a wade.
    cap *= this.bog;
    const prevSpeed = s.speed;
    const nextSpeed = s.speed + accel * dt;
    if (this.bog < 0.999 && s.speed > cap && nextSpeed > cap) {
      // Driven in above the wade: the ground sags it down over a moment
      // rather than stopping it dead at the water's edge.
      s.speed = Math.max(cap, s.speed - BOG_SLOW * (1 - this.bog) * dt);
    } else {
      s.speed = clamp(nextSpeed, -REVERSE_SPEED, cap);
    }
    const speedDelta = (s.speed - prevSpeed) / Math.max(dt, 0.0001);
    this.drifting = wantsDrift && Math.abs(this.steer) > 0.05;

    // Steering needs the cart rolling, and reverses with it. Wet grass costs
    // some grip, so the cart corners a little wider in the rain. While
    // drifting the rear slides out: gentler grip, snappier yaw, and the
    // velocity lags behind the heading, which is the slide itself.
    // The dirt shortcut between two gates is narrow and loose under the
    // wheels, so it takes a share of the grip in exchange for its shorter way
    // round the corner.
    const onShortcut = Boolean(this.shortcut) && this.shortcut.contains(s.x, s.z);
    const grip = smoothstep(0, 4, Math.abs(s.speed)) * this.env.grip * this.bog
      * (this.drifting ? DRIFT_GRIP : 1) * (this.airborne ? 0.25 : 1)
      * (onShortcut ? this.shortcut.grip : 1);
    const yawBoost = this.drifting ? DRIFT_YAW_BOOST : 1;
    const yawRate = -this.steer * TURN_RATE * yawBoost * grip * Math.sign(s.speed);
    s.heading += yawRate * dt;
    // The body's lean on its wheels, and gravity's part in it: a corner taken
    // faster than the wheels can hold lifts it onto two wheels, and one still
    // pushed there goes over the balance point and falls onto its side.
    this.updateTip(dt, s, yawRate);
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const rx = fz;
    const rz = -fx;
    const vF = this.vel.x * fx + this.vel.z * fz;
    let vR = this.vel.x * rx + this.vel.z * rz;
    if (this.drifting) {
      // The rear steps out opposite the turn: the slip builds with steer
      // input and speed, so the cart travels sideways of its nose.
      const k = 1 - Math.exp(-DRIFT_SLIP_RATE * dt);
      vR += (this.steer * Math.abs(vF) * 0.3 - vR) * k;
    } else {
      const k = 1 - Math.exp(-10 * dt);
      vR += (0 - vR) * k;
    }
    // The forward component follows the new speed; the cart then travels
    // along its own velocity, which lags the nose while it slides.
    const newF = s.speed;
    this.vel.x = fx * newF + rx * vR;
    this.vel.z = fz * newF + rz * vR;
    // Where the cart was before this frame's travel: what it actually covers
    // is what tells a cart held still against a trunk from one driving on.
    const stepX = s.x;
    const stepZ = s.z;
    s.x = clamp(s.x + this.vel.x * dt, -this.layout.bounds.x, this.layout.bounds.x);
    s.z = clamp(s.z + this.vel.z * dt, -this.layout.bounds.z, this.layout.bounds.z);

    // Driving into a trunk, a boulder or the fence pushes the cart back out
    // (src/course/collision.js); the level decides what the knock costs, and
    // the cart is drawn at the spot it was left at.
    const knock = resolveCollisions(s, this.vel, this.colliders, CART_RADIUS);
    this.applyCrash(dt, s, knock);
    // The rivals are solid too: a cart that drives into one is pushed out of
    // it, and each rival is pushed out of the player and its neighbours, so
    // no cart in the race drives through another. A hard shove is a hit, and
    // the style meter goes with it.
    // A time attack has no rivals on the grid, so there is nothing to shove.
    if (this.opponents) {
      const rivalKnock = this.opponents.resolveCart(s, this.vel);
      if (rivalKnock >= CRASH_MIN_SPEED) this.breakStyle();
    }
    // What the cart actually covered this frame, in m/s: a cart with its nose
    // against a trunk still has speed on the throttle, but goes nowhere.
    this.actualSpeed = Math.hypot(s.x - stepX, s.z - stepZ) / Math.max(dt, 0.0001);
    this.updateJump(dt, s, prevSpeed);
    // The wheelie: the nose rears up under a floored throttle at low
    // speed, and a hold taken too far goes over as any tip does.
    this.updateWheelie(dt, input, s);
    this.placeCart();
    // The line is recorded, and the ghost of the best run is moved along its
    // own line at the race clock, so the player always has their own best run
    // to chase. The ghost is only drawn: it is hard to nothing.
    if (this.raceStarted && this.ghostRecorder) {
      this.ghostRecorder.sample(this.raceTime, s.x, s.z, s.heading);
    }
    this.updateGhost();
    // The cart has moved: count the next gate if it was driven under. The
    // tenth gate hands over to the victory screen, which replaces this race.
    // No gate counts before the green, so the splits wait for it too, and in
    // a free drive none of them counts at all: the gates still stand, but
    // the cart drives under them without a tally and the run never finishes.
    if (this.raceStarted && !this.freeDrive) this.checkGates();
    if (this.finished) return;
    // The dirt track rumbles under the wheels, and a pond splashes as the
    // cart drives into it.
    this.updateShortcut(dt, onShortcut);
    this.checkWater(s);

    // Front-wheel lock narrows as speed rises, so steering stays crisp at
    // walking pace and steady at full tilt.
    const lockT = smoothstep(0, STEER_RANGE, Math.abs(s.speed));
    const wheelAngle = this.steer * (STEER_MAX_LOW + (STEER_MAX_HIGH - STEER_MAX_LOW) * lockT);
    for (const pivot of this.kart.frontPivots) pivot.rotation.y = -wheelAngle;
    for (const spin of this.kart.spins) spin.rotation.x += (s.speed * dt) / CART_WHEEL_RADIUS;
    this.kart.steeringWheel.rotation.z = -this.steer * 1.2;

    this.updateArcadeFeel(dt, input, s, speedDelta, vR);
    this.dust.update(dt);
    this.emitDriftDust(dt, s);
    // The tyre marks: the rear wheels lay them down while the cart slides,
    // and the ones already on the ground fade away.
    this.emitSkids(input, s);
    this.skids.update(dt);
    // The style meter: a slide fills it, and a halt or a hit empties it. A
    // full meter pays its bonus into the score the race carries.
    this.updateStyle(dt, s, vR);

    this.lines.update(dt, {
      x: s.x,
      z: s.z,
      y: this.kart.group.position.y,
      heading: s.heading,
      speed: s.speed
    }, boosting || this.padTimer > 0 || this.turboTimer > 0 || this.driftBoostTimer > 0);

    // The start-line view holds while the lamps count the grid in, so the
    // gantry and its lamps are in full view, and lets go as they turn green,
    // so the camera settles in behind the cart for GO!.
    const view = this.raceStarted ? 0 : 1;
    this.startView += (view - this.startView) * (1 - Math.exp(-dt * START_VIEW_RATE));
    this.followCamera(dt);
    // The golfers: each one runs from the cart as it comes near, and one the
    // cart rolls into is thrown off its feet. The cart feels that knock.
    for (const golfer of this.golfers) {
      const struck = golfer.update(dt, s, this.layout);
      if (struck) this.hitGolfer(struck);
    }
    // The geese: a goose waddles out of the cart's way, the whole flock
    // lifts off as the cart charges in, and one run into bursts its feathers.
    const goose = this.geese.update(dt, s);
    if (goose) this.hitGoose();
    // The rivals drive after the player, so their rubber-banding reads where
    // the player is now. A time attack has no rivals to drive.
    if (this.opponents) this.opponents.update(dt, s, this.raceStarted, this.raceTime);
    // The safety car: it is called when the cart is over on its side, or held
    // still with the throttle down for too long, and it drives itself out.
    this.updateSafety(dt, s, input);
    this.updateProgress();
    this.updateSpeedReadout();
    this.updateClockReadout();
    this.minimap.update(dt);
    this.syncMapButton();

    // Speed widens the lens while the burst lasts.
    const kick = this.padTimer > 0 || this.turboTimer > 0
      ? FOV_BOOST + FOV_PAD
      : boosting ? FOV_BOOST : 0;
    this.fovKick += (kick - this.fovKick) * (1 - Math.exp(-dt * 7));
    // The high view's and the first-person view's wider lens follows the
    // camera to it, so stepping to another view reads as one move rather than
    // as a pop of the picture.
    const viewFov = CAMERA_VIEWS[this.cameraView].fov;
    this.viewFov += (viewFov - this.viewFov) * (1 - Math.exp(-dt * 5));
    const fov = this.baseFov + this.fovKick + this.viewFov;
    if (Math.abs(fov - this.game.camera.fov) > 0.05) {
      this.game.camera.fov = fov;
      this.game.camera.updateProjectionMatrix();
    }
    // The course's own sound: the motor hum follows the speed up, while the
    // wind and the birdsong carry on over the fairways.
    this.ambience.update(dt, clamp(Math.abs(s.speed) / this.difficulty.maxSpeed, 0, 1));
    // The music brightens with the boost, so a burst is heard as well as felt.
    const excited = boosting || this.padTimer > 0 || this.turboTimer > 0 ? 1 : 0;
    this.music.update(dt, excited);
    this.meter.set(this.boostEnergy);
  }

  resize(width, height) {
    // A narrow panel gets a wider lens, so the cart and the road ahead still fit.
    this.baseFov = width < height ? 72 : 60;
    this.game.camera.fov = this.baseFov + this.fovKick + this.viewFov;
    this.game.camera.updateProjectionMatrix();
    this.minimap.layout(width, height);
    this.syncMapButton();
  }

  /// Shows the map button only while the corner map is hidden: that is the one
  /// panel shape where a tap on the map cannot reach it, so a finger needs the
  /// button there. Setting the style only when it changes keeps a frame that
  /// draws the map from also touching the DOM.
  syncMapButton() {
    const show = this.minimap.hidden;
    if (show === this.mapButtonShown) return;
    this.mapButtonShown = show;
    this.mapButton.style.display = show ? 'block' : 'none';
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('keydown', this.onFirstInput);
    window.removeEventListener('pointerdown', this.onFirstInput);
    stopSkid();
    this.ambience.stop();
    this.music.stop();
    // The camera goes back upright for the screens after the race: the
    // first-person view leans it with the cart's body.
    this.game.camera.up.set(0, 1, 0);
    this.drive.dispose();
    this.env.dispose();
    this.pauseMenu.dispose();
    this.minimap.dispose();
    this.birds.dispose();
    this.geese.dispose();
    clearHUD();
  }

  /// Rebuilds the cart and its driver out of the chosen skin. The old cart's
  /// geometries and materials go with it — a few changes of cart otherwise
  /// leave every one of them on the GPU.
  buildCart() {
    if (this.kart) {
      this.root.remove(this.kart.group);
      disposeSceneGraph(this.kart.group);
    }
    const skin = skinById(this.skinId);
    this.kart = createGolfCart(skin);
    // The driver is kept, so the first-person view can hide the head it sits
    // at: the camera is where the driver is, and the head would fill it.
    this.driver = createMonkey(monkeyById(this.monkeyId));
    this.kart.group.add(this.driver);
    this.root.add(this.kart.group);
    if (this.env) this.env.setCart(this.kart);
    this.steer = 0;
    this.applyCameraView();
    this.placeCart();
  }

  /// The ghost of the best run: the cart and the driver it was set in, drawn
  /// in one pale see-through material so it reads as a ghost rather than a
  /// cart to race. It is never put among the colliders or the rivals, so
  /// nothing can bump into it and it is in no results board.
  buildGhost() {
    if (this.ghostKart) {
      this.root.remove(this.ghostKart);
      disposeSceneGraph(this.ghostKart);
      this.ghostKart = null;
    }
    const kart = createGolfCart(skinById(this.ghost.skinId ?? this.skinId));
    kart.group.add(createMonkey(monkeyById(this.ghost.monkeyId ?? this.monkeyId)));

    const pale = new THREE.MeshBasicMaterial({
      color: '#cfe6ff',
      transparent: true,
      opacity: 0.32,
      depthWrite: false
    });
    // Every part gives up the paint it was built with for the one pale
    // see-through material: a ghost is one colour, whatever it raced in.
    const replaced = new Set();
    kart.group.traverse((object) => {
      if (!object.isMesh) return;
      if (Array.isArray(object.material)) {
        for (const mat of object.material) replaced.add(mat);
      } else if (object.material) {
        replaced.add(object.material);
      }
      object.material = pale;
      object.renderOrder = 2;
    });
    for (const mat of replaced) {
      for (const value of Object.values(mat)) {
        if (value && value.isTexture) value.dispose();
      }
      mat.dispose();
    }

    this.ghostKart = kart.group;
    this.ghostKart.visible = false;
    this.root.add(this.ghostKart);
  }

  /// Moves the ghost along its own line, or hides it before the race opens,
  /// once it is over, or with the ghost turned off on the start screen.
  updateGhost() {
    if (!this.ghostKart) return;
    const show = this.ghostOn && this.raceStarted && !this.finished;
    this.ghostKart.visible = show;
    if (!show) return;
    ghostAt(this.ghost.line, this.raceTime, this.ghostPos);
    const { x, z, heading } = this.ghostPos;
    // Nose up or down with the slope under it, as the cart itself is set,
    // so the ghost rides the hills, and the kicker ramps, rather than cutting
    // through them.
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const ahead = this.groundAt(x + fx * 1.2, z + fz * 1.2);
    const behind = this.groundAt(x - fx * 1.2, z - fz * 1.2);
    const pitch = Math.atan2(ahead - behind, 2.4);
    this.ghostKart.position.set(x, this.groundAt(x, z), z);
    this.ghostKart.rotation.set(-pitch, heading, 0);
  }

  /// Freezes the race: the clock stops, the card comes up, and the sound and
  /// the skid fade with the rest. Everything held down is let go, so a thumb
  /// on the gas or the boost is not still driving when the race comes back.
  pauseRace() {
    if (this.paused || this.finished) return;
    this.paused = true;
    this.env.closePanel();
    this.boostKey = false;
    this.boostButton = false;
    this.gasButton = false;
    this.brakeButton = false;
    this.driftKey = false;
    this.driftButton = false;
    stopSkid();
    // The sound holds with the rest of the race: the audio context is
    // suspended, so the wind, the motor and the birdsong stop in their tracks
    // and pick up from the same note on the way back.
    const ctx = audioContext();
    if (ctx && ctx.state === 'running') ctx.suspend();
    this.pauseMenu.show();
    haptic('tick');
  }

  /// Puts the race back exactly where it was: nothing was touched while it
  /// was frozen, so the cart, the rivals, the clock and the sound carry on
  /// from the spot they stopped at.
  resumeRace() {
    if (!this.paused) return;
    this.paused = false;
    this.pauseMenu.hide();
    resumeAudio();
    haptic('tick');
  }

  /// Leaves the pause card for a fresh race or the menu: the card goes and
  /// the sound comes back before the race is reset or torn down.
  leavePause() {
    if (!this.paused) return;
    this.paused = false;
    this.pauseMenu.hide();
    resumeAudio();
  }

  /// Back to the home screen, closing the weather panel on the way out.
  goHome() {
    this.leavePause();
    this.env.closePanel();
    this.game.start(StartScene);
  }

  restart() {
    // A restart from the pause card starts a fresh race: the card goes and
    // the race runs again before the cart goes back to the grid.
    this.leavePause();
    this.resetCart();
    // The rivals go back to their places on the grid with the player. The
    // line recorded so far goes with the old race, and the ghost waits out
    // of sight until the race opens again.
    if (this.opponents) this.opponents.reset();
    this.ghostRecorder = null;
    if (this.ghostKart) this.ghostKart.visible = false;
    this.showIntro();
    this.followCamera(0);
    this.updateProgress();
    this.boostEnergy = START_ENERGY;
    this.padTimer = 0;
    this.crashCooldown = 0;
    this.hornCooldown = 0;
    this.hornShake = 0;
    this.bog = 1;
    this.raceTime = 0;
    this.raceStarted = false;
    this.finished = false;
    this.splits = [];
    this.timeText.textContent = '0:00.00';
    this.deltaText.textContent = '';
    // A free drive reads no record on its way back out to the grid either:
    // the best line to chase stays empty.
    this.bestRecords = this.freeDrive
      ? { bestTime: null, bestSplits: null, history: [] }
      : loadRecords(this.courseIndex);
    this.updateBestLine();
    this.wasBoosting = false;
    this.fovKick = 0;
    this.pads.reset();
    this.batteries.reset();
    this.luck.reset();
    this.item = null;
    this.turboTimer = 0;
    this.magnetTimer = 0;
    this.hopTimer = 0;
    this.hopY = 0;
    this.hopVy = 0;
    this.itemBannerTimer = 0;
    this.refreshItemHud();
    // Arcade feel resets with the cart.
    this.vel.x = 0;
    this.vel.z = 0;
    this.drifting = false;
    this.wasDrifting = false;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.suspY = 0;
    this.suspVy = 0;
    this.airY = 0;
    this.airVy = 0;
    this.airborne = false;
    this.jumpCooldown = 0;
    this.landTimer = 0;
    this.dustTimer = 0;
    this.rampOn = null;
    this.rampJump = false;
    this.trickSpin = 0;
    // The wheelie goes back on its four wheels with the cart: its nose
    // down, and its hold and its time gone.
    this.wheelie = 0;
    this.wheelieTime = 0;
    this.wheelieHeld = 0;
    this.groundY = this.layout.heightAt(this.state.x, this.state.z);
    this.airY = this.groundY;
    this.prevGroundY = this.groundY;
    this.dust.reset();
    // The tyre marks of the last race go with the cart, so a fresh race lays
    // its own tracks from nothing.
    this.skids.reset();
    // The geese are back on their grazing spots, settled on the grass.
    this.geese.reset();
    // The drift style meter, the score and the bonus flash go back to zero.
    this.resetStyle();
    this.shortcutTimer = 0;
    this.wasInWater = false;
    // The cart is put back on its four wheels, the safety car goes home to
    // its post with its lamps still, and the lines that only belong before
    // a race come back up.
    this.tip = 0;
    this.tipVel = 0;
    this.tipSide = 1;
    this.tipState = 'drive';
    this.stuckTimer = 0;
    this.safety.reset();
    this.safetyCalled = false;
    this.safetyTimer = 0;
    this.hideSafety();
    stopSkid();
  }

  resetCart() {
    // The front place on the grid: the player lines up beside and ahead of
    // the three rivals (see src/rivals.js).
    const place = startGrid(this.layout)[0];
    this.state = { x: place.x, z: place.z, heading: place.heading, speed: 0 };
    this.steer = 0;
    this.passed = 0;
    this.lastGate = -1;
    this.lastAlong = 0;
    this.vel.x = 0;
    this.vel.z = 0;
    this.drifting = false;
    this.wasDrifting = false;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.suspY = 0;
    this.suspVy = 0;
    this.airY = 0;
    this.airVy = 0;
    this.airborne = false;
    this.jumpCooldown = 0;
    this.landTimer = 0;
    this.rampOn = null;
    this.rampJump = false;
    this.trickSpin = 0;
    this.wheelie = 0;
    this.wheelieTime = 0;
    this.wheelieHeld = 0;
    this.bog = 1;
    this.tip = 0;
    this.tipVel = 0;
    this.tipSide = 1;
    this.tipState = 'drive';
    this.stuckTimer = 0;
    this.actualSpeed = 0;
    this.shortcutTimer = 0;
    this.wasInWater = false;
    this.groundY = this.layout.heightAt(this.state.x, this.state.z);
    this.airY = this.groundY;
    this.prevGroundY = this.groundY;
    // The start lights go back to the grid: the three lamps dark again
    // and the countdown waiting to run from the beginning once more.
    this.countdown = -LAMP_DELAY;
    this.litLamp = -1;
    this.goTimer = 0;
    this.startLightsDone = false;
    this.startView = 1;
    this.setLamps('off');
    if (this.goFlash) this.goFlash.style.display = 'none';
    this.placeCart();
  }

  /// Easy's steering assist: with the wheel left alone the cart steers itself
  /// towards the next gate, so a missed turn there is forgiving. A hand on the
  /// wheel always wins — assist only fills in the part of the turn the driver
  /// leaves, and never on Standard or Pro, where its setting is zero.
  applyAssist(input, s) {
    const assist = this.difficulty.steerAssist;
    if (assist <= 0 || this.passed >= CHECKPOINT_COUNT) return;
    // Assisting a cart rolling backwards would turn its nose away from the
    // gate, so the wheel only lends a hand while the cart rolls forwards.
    if (s.speed < 1) return;
    const gate = this.gates[this.passed];
    const dx = gate.x - s.x;
    const dz = gate.z - s.z;
    if (dx * dx + dz * dz < 1) return;
    const delta = angleDelta(Math.atan2(dx, dz), s.heading);
    const wanted = clamp(-delta * 1.8, -0.85, 0.85);
    const room = 1 - Math.abs(input.steer);
    input.steer = clamp(input.steer + wanted * assist * room, -1, 1);
  }

  /// The cart's horn: a cheerful two-tone beep, a small shake of the cart,
  /// the golfers within earshot scattering away and the birds lifting out of
  /// the nearest trees. It is a toy to drive with, never a weapon: the cart
  /// keeps every bit of its speed and line, the clock runs on, and nothing on
  /// the road is touched but the golfers and the birds themselves.
  blowHorn() {
    if (this.hornCooldown > 0) return;
    const s = this.state;
    this.hornCooldown = HORN_COOLDOWN;
    this.hornShake = HORN_SHAKE_TIME;
    horn();
    haptic('horn');
    for (const golfer of this.golfers) golfer.startle(s);
    this.birds.scare(s);
    this.geese.scare(s);
  }

  /// A goose run into: the cart feels a light jolt — a touch through the
  /// suspension and a hair off its speed — without it counting as a crash,
  /// while the style meter goes as it does for any hit. The goose bursts its
  /// feathers and its flock takes off by the geese's own update.
  hitGoose() {
    this.breakStyle();
    haptic('jolt');
    this.suspVy -= 0.3;
    this.state.speed *= 0.98;
  }

  /// A golfer run into: the cart feels the knock — a jolt through the
  /// suspension and a touch of its speed — and a puff of dust marks the spot.
  /// The golfer itself is thrown off its feet by its own update.
  hitGolfer(struck) {
    this.breakStyle();
    haptic('impact');
    this.suspVy -= 0.5;
    this.state.speed *= 0.97;
    for (let i = 0; i < 5; i++) {
      const x = struck.x + (Math.random() - 0.5) * 0.7;
      const z = struck.z + (Math.random() - 0.5) * 0.7;
      this.dust.spawn(x, struck.y + 0.3, z, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6);
    }
  }

  /// A knock against something solid off the cart path is a crash, and the
  /// level decides what it costs: the cart keeps half its speed on Easy, a
  /// third on Standard and only a sixth on Pro, so a mistake costs far more at
  /// the harder levels. One crash per cooldown, so a cart resting against a
  /// trunk is not scrubbed away frame after frame.
  applyCrash(dt, s, knock) {
    if (this.crashCooldown > 0) this.crashCooldown = Math.max(0, this.crashCooldown - dt);
    if (knock < CRASH_MIN_SPEED || this.crashCooldown > 0) return;
    this.crashCooldown = CRASH_COOLDOWN;
    s.speed *= this.difficulty.crashKeep;
    this.suspVy -= 1.1;
    this.bodyRoll *= 0.4;
    // A hit empties the style meter at once.
    this.breakStyle();
    haptic('impact');
    // Dust off the nose, so the knock reads on screen as well as in the speed.
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    for (let i = 0; i < 6; i++) {
      const x = s.x + fx * CART_RADIUS + (Math.random() - 0.5) * 0.9;
      const z = s.z + fz * CART_RADIUS + (Math.random() - 0.5) * 0.9;
      const y = this.layout.heightAt(x, z) + 0.3;
      this.dust.spawn(x, y, z, fx * 2, fz * 2);
    }
  }

  /// Cresting a hill at speed throws the cart into a short jump: the ground
  /// drops away faster than the cart can fall, so it goes ballistic, then
  /// lands with the suspension compressing. Driving up a kicker ramp at
  /// speed throws it into a long jump instead — the boards carry it up to
  /// their lip and it leaves the lip with the lift of the slope — while
  /// holding drift and steering in the air spins it through a trick, and
  /// the wheels are straight or crooked when it lands (see landFromRamp).
  updateJump(dt, s, prevSpeed) {
    this.groundY = this.groundAt(s.x, s.z);
    const drop = this.prevGroundY - this.groundY;
    if (this.airborne) {
      this.airVy -= AIRBORNE_GRAVITY * dt;
      const newY = this.airY + this.airVy * dt;
      if (newY <= this.groundY) {
        this.airY = this.groundY;
        this.airVy = 0;
        this.airborne = false;
        this.landTimer = LAND_COMPRESS_TIME;
        this.suspVy -= 1.8;
        haptic('impact');
        // The long jump off a ramp is judged as the cart lands: straight
        // wheels keep its speed and bank a style bonus, crooked ones kick
        // up dust and wash the speed away.
        if (this.rampJump) this.landFromRamp(s);
      } else {
        this.airY = newY;
        // Over a ramp, holding drift and steering spins the cart through
        // a trick as it flies.
        if (this.rampJump) this.spinTrick(dt);
      }
      this.prevGroundY = this.groundY;
      return;
    }
    this.airY = this.groundY;

    // The ramp the cart is over: leaving the boards past the lip at speed
    // is the long jump, and cresting a hill is the short one.
    const ramp = this.rampUnder(s.x, s.z);
    const left = this.rampOn;
    this.rampOn = ramp;
    if (this.jumpCooldown <= 0 && left && !ramp && prevSpeed >= RAMP_MIN_SPEED) {
      const u = left.along(s.x, s.z);
      const v = Math.abs(left.across(s.x, s.z));
      const upTheRamp = Math.sin(s.heading) * left.fx + Math.cos(s.heading) * left.fz;
      const lifted = u > left.length && u < left.length + RAMP_LIP_REACH
        && v <= left.halfWidth + 0.4
        && upTheRamp >= RAMP_FORWARD;
      if (lifted) {
        this.airborne = true;
        this.rampJump = true;
        this.trickSpin = 0;
        // The jump starts from the lip the boards carried the cart up to,
        // and leaves it with the lift of the slope at the speed it went up.
        this.airY = this.prevGroundY;
        this.airVy = clamp(prevSpeed * RAMP_POP, RAMP_MIN_LAUNCH, RAMP_MAX_LAUNCH);
        this.jumpCooldown = JUMP_COOLDOWN;
        haptic('boost');
        whoosh(0.22, 1.15);
      }
    }
    if (!this.airborne && this.jumpCooldown <= 0 && drop > JUMP_MIN_RISE
      && Math.abs(prevSpeed) >= JUMP_MIN_SPEED) {
      this.airborne = true;
      const fallSpeed = drop / Math.max(dt, 0.0001);
      this.airVy = clamp(fallSpeed * 0.18, 1.2, 4.5);
      this.jumpCooldown = JUMP_COOLDOWN;
    }
    this.prevGroundY = this.groundY;
  }

  /// The ground the cart rides over: the terrain's own height, with the
  /// boards of a kicker ramp under it where it is driving up one. The
  /// wheels, the nose's pitch, the shadow and the landing all read it
  /// here, so the boards carry the cart up and let it leave the lip.
  groundAt(x, z) {
    let height = this.layout.heightAt(x, z);
    for (const ramp of this.ramps) height += ramp.liftAt(x, z);
    return height;
  }

  /// The ramp whose boards are under (x, z), if the cart is over one.
  rampUnder(x, z) {
    for (const ramp of this.ramps) {
      const u = ramp.along(x, z);
      if (u < 0 || u > ramp.length) continue;
      if (Math.abs(ramp.across(x, z)) > ramp.halfWidth) continue;
      return ramp;
    }
    return null;
  }

  /// The trick: while the cart is in the air over a ramp, holding drift
  /// and steering spins it about its own upright axis. Let go of the
  /// drift and the trick settles onto the nearest whole turn, so the cart
  /// comes round to face the way it is travelling; held into the landing,
  /// it lands crooked and the wheels wash the speed away.
  spinTrick(dt) {
    const holding = this.input.drift || this.driftKey || this.driftButton;
    if (holding) {
      if (Math.abs(this.steer) > TRICK_STEER_MIN) {
        this.trickSpin += this.steer * TRICK_SPIN_RATE * dt;
      }
      return;
    }
    const turn = Math.PI * 2;
    const target = Math.round(this.trickSpin / turn) * turn;
    this.trickSpin += (target - this.trickSpin) * (1 - Math.exp(-dt * TRICK_SETTLE));
  }

  /// Lands the long jump a ramp's lip threw the cart into. With the wheels
  /// straight — the nose back on the way the cart is travelling, a whole
  /// turn of the trick behind it, and the wheel centred — the cart keeps
  /// its speed and banks a style bonus into the score. Crooked, it lands
  /// with its nose where the spin left it, kicks up dust, washes its speed
  /// off and empties the style meter.
  landFromRamp(s) {
    const spin = Math.atan2(Math.sin(this.trickSpin), Math.cos(this.trickSpin));
    const straight = Math.abs(spin) <= LAND_STRAIGHT
      && Math.abs(this.steer) <= LAND_STRAIGHT_WHEEL;
    this.rampJump = false;
    this.trickSpin = 0;
    if (straight) {
      this.bankStyle();
      haptic('luck');
      return;
    }

    // The nose lands where the spin left it, and the cart washes its speed
    // off the way it came.
    s.heading += spin;
    s.speed *= LAND_CROOK_KEEP;
    this.breakStyle();
    // Dust kicked up all round the wheels, so the crooked landing reads on
    // the screen as well as in the speed.
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const reach = 0.7 + Math.random() * 0.9;
      const x = s.x + Math.cos(angle) * reach;
      const z = s.z + Math.sin(angle) * reach;
      const y = this.layout.heightAt(x, z) + 0.25;
      this.dust.spawn(x, y, z, Math.cos(angle) * 2.4, Math.sin(angle) * 2.4);
    }
  }

  /// Body lean, pitch under accel/braking, and the suspension spring that
  /// rocks over bumps and compresses after a landing.
  updateArcadeFeel(dt, input, s, speedDelta, vR) {
    const speedNorm = clamp(Math.abs(s.speed) / this.difficulty.maxSpeed, 0, 1);
    const lat = clamp(-(vR + input.steer * Math.abs(s.speed) * 0.22) * 0.05, -BODY_ROLL_MAX, BODY_ROLL_MAX);
    this.bodyRoll += (lat - this.bodyRoll) * (1 - Math.exp(-dt * 7));
    const pitchTarget = clamp(-speedDelta * BODY_PITCH_RATE, -0.06, 0.06);
    this.bodyPitch += (pitchTarget - this.bodyPitch) * (1 - Math.exp(-dt * 8));

    // Suspension: a damped spring settling at rest height, kicked by bumps
    // (the ground rising under the cart) and by landings.
    const rise = this.airborne ? 0 : (this.aheadGroundY ?? this.groundY) - this.groundY;
    const bump = this.airborne ? 0 : clamp(rise, 0, 0.3) * speedNorm * BUMP_SUSP * 8;
    this.suspVy += bump;
    const spring = (SUSP_REST - this.suspY) * SUSP_SPRING - this.suspVy * SUSP_DAMP;
    this.suspVy += spring * dt;
    this.suspY += this.suspVy * dt;
    const compress = this.landTimer > 0 ? LAND_COMPRESS * (this.landTimer / LAND_COMPRESS_TIME) : 0;
    this.suspY += compress;

    // While airborne the body hangs nose-up a touch and settles on landing.
    const airPitch = this.airborne ? 0.05 : 0;
    // The body leans into the turn on its wheels, and the tip is gravity's
    // share of it: up on two wheels, or over on its side. The wheelie
    // rears its nose up, which is the other way the body pitches.
    this.kart.group.rotation.z = this.bodyRoll + this.tip;
    this.kart.group.rotation.x += this.bodyPitch + airPitch - this.wheelie;
    // The horn's small shake: a quick wag of the body, over in a quarter of
    // a second, so the beep is felt in the cart as well as heard. It moves
    // the body alone — the cart's line and speed are left exactly as they are.
    if (this.hornShake > 0) {
      const k = this.hornShake / HORN_SHAKE_TIME;
      const wag = Math.sin(this.hornShake * 74) * 0.045 * k;
      this.kart.group.rotation.z += wag;
      this.kart.group.rotation.x += wag * 0.7;
    }

    // Skid sound follows the slide.
    const skidLevel = this.drifting && !this.airborne ? clamp(Math.abs(vR) / 3, 0, 1) * 0.9 + 0.35 : 0;
    setSkid(skidLevel, speedNorm);
    if (this.drifting !== this.wasDrifting) {
      this.wasDrifting = this.drifting;
      if (this.drifting) haptic('tick');
    }
  }

  /// Kicks dust off the rear wheels while the cart is sliding.
  emitDriftDust(dt, s) {
    if (!this.drifting || this.airborne) return;
    this.dustTimer -= dt;
    if (this.dustTimer > 0) return;
    this.dustTimer = 0.045;
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const rx = fz;
    const rz = -fx;
    for (const side of [-1, 1]) {
      const x = s.x + rx * 0.62 * side - fx * 0.95;
      const z = s.z + rz * 0.62 * side - fz * 0.95;
      const y = this.layout.heightAt(x, z) + 0.18;
      this.dust.spawn(x, y, z, this.vel.x * 0.25, this.vel.z * 0.25);
    }
  }

  /// Lays the skid marks: both rear wheels leave a dark stretch behind them
  /// while the cart is sliding in a drift or braking hard on the ground. The
  /// spot each wheel touches is read from the cart's own place and heading,
  /// so the marks curve with the slide, and a cart in the air leaves none.
  emitSkids(input, s) {
    const onGround = !this.airborne;
    const sliding = this.drifting && onGround && Math.abs(s.speed) >= SKID_DRIFT_SPEED;
    const braking = onGround && input.brake >= SKID_BRAKE_INPUT && s.speed >= SKID_BRAKE_SPEED;
    const laying = sliding || braking;
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const rx = fz;
    const rz = -fx;
    for (const side of [-1, 1]) {
      const x = s.x + rx * SKID_TRACK * side - fx * SKID_REAR;
      const z = s.z + rz * SKID_TRACK * side - fz * SKID_REAR;
      this.skids.track(side < 0 ? 0 : 1, x, z, this.layout, laying);
    }
  }

  /// The style bonus's flash in the lower-left corner: a full drift meter,
  /// a wheelie held long or a ramp landed clean sets it off. It takes no
  /// taps — the race runs on under it.
  buildStyleBonus() {
    const corner = document.createElement('div');
    corner.className = 'style-bonus';
    Object.assign(corner.style, {
      position: 'absolute',
      left: 'calc(env(safe-area-inset-left) + 24px)',
      // On a touch screen the corner itself is the stick, so the flash sits
      // just above it; a keyboard's corner keeps it clear of the boost bar
      // along the bottom.
      bottom: hasTouchScreen()
        ? 'calc(env(safe-area-inset-bottom) + 164px)'
        : 'calc(env(safe-area-inset-bottom) + 62px)'
    });

    this.styleFlash = document.createElement('div');
    this.styleFlash.className = 'style-flash';
    this.styleFlash.textContent = `STYLE BONUS +${STYLE_BONUS}`;
    this.styleFlash.setAttribute('aria-hidden', 'true');
    this.styleFlash.style.display = 'none';
    corner.appendChild(this.styleFlash);
    document.getElementById('hud').appendChild(corner);
  }

  /// The style charge and the bonus flash back to nothing: the start of a
  /// race and a restart both come through here.
  resetStyle() {
    this.styleCharge = 0;
    this.styleSlide = 0;
    this.score = 0;
    this.styleFlashTimer = 0;
    this.driftBoostStage = 0;
    this.driftBoostTimer = 0;
    this.styleFlash.style.display = 'none';
    this.styleFlash.style.opacity = '0';
  }

  /// A hit or a splash empties the meter at once: the charge and the ramp of
  /// the slide that was filling it are gone, and the drift boost goes out
  /// with them. Leaving the drift comes through here too, so the burst only
  /// ever lasts while the cart is sliding.
  breakStyle() {
    this.styleCharge = 0;
    this.styleSlide = 0;
    this.driftBoostStage = 0;
    this.driftBoostTimer = 0;
  }

  /// Banks a style bonus into the score: the score climbs by STYLE_BONUS,
  /// and the bonus flashes in the corner. A full drift meter, a wheelie held
  /// long and a clean landing off a ramp all pay one.
  bankStyle() {
    this.score += STYLE_BONUS;
    this.styleFlashTimer = STYLE_FLASH_TIME;
    this.styleFlash.style.display = 'block';
  }

  /// The drift style meter: a slide fills it — quicker the faster the cart
  /// and the longer the slide is held — and it empties the moment the cart
  /// stops sliding or hits something (breakStyle). A full meter flashes a
  /// style bonus, banks it in the race's score and starts again.
  updateStyle(dt, s, vR) {
    const speedNorm = clamp(Math.abs(s.speed) / this.difficulty.maxSpeed, 0, 1);
    const sliding = this.drifting && !this.airborne
      && Math.abs(vR) >= STYLE_MIN_SLIP
      && Math.abs(s.speed) >= DRIFT_MIN_SPEED;
    if (sliding) {
      this.styleSlide += dt;
      this.styleCharge += styleFillRate(speedNorm, this.styleSlide) * dt;
      if (this.styleCharge >= 1) {
        this.styleCharge = 0;
        this.bankStyle();
        haptic('luck');
        // On top of the points the bonus kicks a drift boost.
        this.bankDriftBoost();
      }
    } else {
      this.breakStyle();
    }

    // The bonus flash: it blinks for a moment and fades away by itself.
    if (this.styleFlashTimer > 0) {
      this.styleFlashTimer = Math.max(0, this.styleFlashTimer - dt);
      if (this.styleFlashTimer === 0) {
        this.styleFlash.style.display = 'none';
      } else {
        const blink = 0.72 + 0.28 * Math.sin(this.styleFlashTimer * 26);
        this.styleFlash.style.opacity = String(Math.min(1, this.styleFlashTimer / 0.35) * blink);
      }
    }
  }

  /// A style bonus also kicks a drift boost: a short burst of speed above the
  /// cart's top speed with a whoosh, on top of the points. Filling the meter
  /// again while the burst lasts stretches it into the next stage, longer and
  /// faster, up to three in one drift. The burst is the bonus's own and never
  /// draws on the boost meter.
  bankDriftBoost() {
    this.driftBoostStage = Math.min(DRIFT_BOOST_STAGES, this.driftBoostStage + 1);
    const stage = this.driftBoostStage;
    this.driftBoostTimer = DRIFT_BOOST_TIME[stage];
    whoosh(0.18 + 0.04 * stage, 1.1 + 0.15 * stage);
  }

  /// The dirt shortcut rumbles under the wheels: the suspension is kicked and
  /// the rear tyres throw dust, so the loose surface is felt as well as seen —
  /// it is what the track takes in exchange for the grip it gives away.
  updateShortcut(dt, onShortcut) {
    this.shortcutTimer -= dt;
    if (!onShortcut || this.airborne || Math.abs(this.state.speed) < 2.5) return;
    if (this.shortcutTimer > 0) return;
    this.shortcutTimer = 0.08;
    const s = this.state;
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const rx = fz;
    const rz = -fx;
    this.suspVy += 0.05 + Math.random() * 0.05;
    for (const side of [-1, 1]) {
      const x = s.x + rx * 0.55 * side - fx * 0.9;
      const z = s.z + rz * 0.55 * side - fz * 0.9;
      const y = this.layout.heightAt(x, z) + 0.16;
      this.dust.spawn(x, y, z, this.vel.x * 0.2, this.vel.z * 0.2);
    }
  }

  /// A pond splashes once as the cart drives into it, loud enough to hear over
  /// the motor, and only on the way in rather than every frame in the water.
  checkWater(s) {
    const inside = this.water.contains(s.x, s.z);
    if (inside && !this.wasInWater) {
      this.ambience.splash(clamp(Math.abs(s.speed) / 8, 0.4, 1));
      // Driving into a pond is a hit like any other: the style meter empties.
      this.breakStyle();
      haptic('impact');
    }
    this.wasInWater = inside;
  }

  /// The wheelie: flooring the throttle from a standstill — or holding the
  /// wheelie button on Space, at any forward speed — rears the cart's nose
  /// up. Held up, the nose keeps rearing a little further, and a moment
  /// past the balance point the cart goes over — which is a tip like any
  /// other, so the tip takes it from here (see updateTip). It settles back
  /// as the cart picks up speed, or the throttle and the button are eased,
  /// keeping its speed as it comes down, and a long hold is banked as a
  /// style bonus into the score.
  updateWheelie(dt, input, s) {
    if (this.tipState !== 'drive') {
      // Over on its side, or going over: the wheelie is gone with it,
      // and the nose settles back while the tip takes the cart over.
      this.wheelie += (0 - this.wheelie) * (1 - Math.exp(-dt * WHEELIE_SETTLE));
      if (this.wheelie < 0.004) this.wheelie = 0;
      this.wheelieTime = 0;
      this.wheelieHeld = 0;
      return;
    }

    // Up on the wheelie button, or floored on the ground and still crawling:
    // the wheelie button rears the nose up at any forward speed, while the
    // throttle has to be held right down at a crawl for the nose to come up
    // on its own.
    const holding = this.raceStarted && !this.airborne && s.speed >= 0
      && (input.wheelie || (input.gas >= WHEELIE_GAS && s.speed < WHEELIE_SPEED));
    if (!holding) {
      // The button let go, the throttle eased or the cart reversing: the nose
      // comes back down, and the cart keeps its speed as it comes.
      this.wheelie += (0 - this.wheelie) * (1 - Math.exp(-dt * WHEELIE_SETTLE));
      if (this.wheelie < 0.004) this.wheelie = 0;
      this.wheelieTime = 0;
      this.wheelieHeld = 0;
      return;
    }

    // Held up: the nose rears further the longer it is held, and past
    // the balance point the cart goes over.
    this.wheelieTime += dt;
    const target = WHEELIE_ANGLE + WHEELIE_CREEP * this.wheelieTime;
    this.wheelie += (target - this.wheelie) * (1 - Math.exp(-dt * WHEELIE_RISE));
    if (this.wheelie >= WHEELIE_BALANCE) {
      // Past the balance point: over it goes, a tip like any other,
      // falling to the side the wheel is turned towards.
      this.wheelieTime = 0;
      this.wheelieHeld = 0;
      this.tipSide = this.steer > 0 ? -1 : 1;
      this.tipTimer = 0;
      this.tipVel = this.tipSide * TIP_FALL_KICK;
      this.tipState = 'falling';
      return;
    }

    // A long wheelie is banked as a style bonus, and the hold starts
    // over for the next one.
    if (this.wheelie > WHEELIE_UP) {
      this.wheelieHeld += dt;
      if (this.wheelieHeld >= WHEELIE_HOLD) {
        this.wheelieHeld = 0;
        this.bankStyle();
        haptic('luck');
      }
    }
  }

  /// The body's lean on its wheels and gravity's part in it. A corner taken
  /// harder than the wheels can hold lifts the inner pair off the ground, and
  /// the body rolls out onto the outer pair about the line their wheels touch
  /// along. The roll is driven by the two moments about that line — the
  /// turn's pull on the body, at the height of its centre of mass, and the
  /// body's weight, at the reach it has from the outer wheels — and slowed
  /// by its tyres scrubbing sideways, so it speeds up, rocks and settles the
  /// way a cart does. Past the balance point the weight takes it over onto
  /// its side, and rolling back down onto four wheels it lands on its
  /// springs. `yawRate` is how fast the cart is turning, in rad/s, so speed
  /// times that is the sideways pull of the turn.
  updateTip(dt, s, yawRate) {
    if (this.tipState === 'over') {
      // Lying on its side with its wheels in the air: nothing on the throttle
      // can right it — only the safety car, or a restart.
      this.tip = this.tipSide * TIP_REST;
      this.tipVel = 0;
      return;
    }

    // The sideways pull of the turn, outward from the corner (m/s²), and at
    // the level's own top speed: a boost is a straight-line gift, so leaning
    // on the wheel through a burst only tips the cart like any other
    // full-speed turn. A left turn pushes the body out to the right, and a
    // right turn to the left.
    const cornerSpeed = clamp(s.speed, -this.difficulty.maxSpeed, this.difficulty.maxSpeed);
    const pull = cornerSpeed * yawRate;

    // Off the ground nothing holds the wheels: the body keeps rolling as it
    // was, with no weight or pull on it to change its mind.
    if (this.airborne) {
      this.tip += this.tipVel * dt;
      if (Math.abs(this.tip) > TIP_REST) {
        this.tip = Math.sign(this.tip) * TIP_REST;
        this.tipVel = 0;
      }
      return;
    }

    if (this.tipState === 'two' || this.tipState === 'falling') {
      // The wheels on the outer side — the line the body rolls about — stay
      // on the ground while it is up on the inner pair.
      const outer = -this.tipSide;
      const angle = this.tip;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      // The roll: the body's weight rolls it back on level ground and the
      // turn's pull rolls it out over the outer wheels, each at the lever it
      // has about their contact line, and the tyres' scrub slows it.
      const alpha = (outer * TIP_WIDTH * (TIP_GRAVITY * cos + pull * sin)
        + TIP_HEIGHT * (TIP_GRAVITY * sin - pull * cos)) / TIP_INERTIA
        - TIP_DAMP * this.tipVel;
      this.tipVel += alpha * dt;

      // Past the balance point — the body's centre of mass over the outer
      // wheels — the weight takes it over for good; before it, the weight
      // rolls it back and the driver can still save it. Over, the cart comes
      // down onto its side at a pace the eye can follow, rather than
      // snapping over in a frame or two.
      const over = this.tip * (outer * TIP_WIDTH * cos + TIP_HEIGHT * sin) > 0;
      if (over) this.tipVel = clamp(this.tipVel, -TIP_FALL_MAX, TIP_FALL_MAX);
      this.tip += this.tipVel * dt;

      // Rolled all the way over: it lands on its side, wheels in the air.
      if (Math.abs(this.tip) >= TIP_REST) {
        this.tip = Math.sign(this.tip) * TIP_REST;
        this.tipVel = 0;
        this.tipState = 'over';
        this.landTimer = LAND_COMPRESS_TIME;
        haptic('topple');
        // A puff of dust off the ground it comes down on.
        const fx = Math.sin(s.heading);
        const fz = Math.cos(s.heading);
        for (let i = 0; i < 6; i++) {
          const x = s.x + (Math.random() - 0.5) * 1.8;
          const z = s.z + (Math.random() - 0.5) * 1.8;
          const y = this.layout.heightAt(x, z) + 0.2;
          this.dust.spawn(x, y, z, fx + (Math.random() - 0.5) * 3, fz + (Math.random() - 0.5) * 3);
        }
        return;
      }

      // Back down onto its four wheels: the body comes down on its springs,
      // which take the knock, so the landing is felt as well as seen.
      if (this.tip * this.tipSide <= 0 && this.tipVel * this.tipSide < 0) {
        this.tip = 0;
        this.tipVel = 0;
        this.tipState = 'drive';
        this.suspVy -= 0.7;
        haptic('impact');
        return;
      }

      this.tipState = over ? 'falling' : 'two';
      return;
    }

    // On all four wheels, level on their springs: only a corner hard enough
    // to lift the inner pair off the ground starts the roll.
    this.tip = 0;
    this.tipVel = 0;
    if (Math.abs(s.speed) > TIP_MIN_SPEED && Math.abs(pull) > TIP_LATERAL) {
      this.tipSide = pull > 0 ? -1 : 1;
      this.tipState = 'two';
      haptic('tick');
    }
  }

  /// The safety car: called when the cart is over on its side, or held still
  /// with the throttle down — wedged against a trunk, a boulder or the fence —
  /// and it drives the cart path out to the rescue, then home again.
  updateSafety(dt, s, input) {
    if (this.finished) return;
    let called = false;
    if (this.tipState === 'falling' || this.tipState === 'over') {
      // Past the balance point the cart is going over whatever happens, so
      // the safety car is called at once rather than when it has landed on
      // its side: it is on its way while the cart is still rolling over.
      this.callSafety(s, 'tipped');
      called = true;
    } else if (this.tipState === 'drive' && this.raceStarted) {
      // Held still while trying to go: the throttle is down, or the reverse
      // is, and the cart has not moved for a couple of seconds.
      const trying = input.gas > 0.35 || (input.brake > 0.35 && s.speed <= 0.5);
      if (trying && this.actualSpeed < STUCK_SPEED && !this.airborne) {
        this.stuckTimer += dt;
        if (this.stuckTimer > STUCK_TIME) {
          this.callSafety(s, 'stuck');
          called = true;
        }
      } else {
        this.stuckTimer = 0;
      }
    } else {
      this.stuckTimer = 0;
    }
    // A cart that was only briefly held up and has driven on no longer needs
    // the safety car: it turns round and goes home rather than chasing a cart
    // that is already racing again.
    if (!called && this.safetyCalled && !this.safety.working && this.actualSpeed > 1.8) {
      this.safety.cancel();
      this.safetyCalled = false;
      this.hideSafety();
    }
    this.safety.update(dt, s);
    // The popup holds for its moment and then comes down: the fade-out is
    // already done by the time it is taken off the screen.
    if (this.safetyTimer > 0) {
      this.safetyTimer = Math.max(0, this.safetyTimer - dt);
      if (this.safetyTimer === 0) this.safetyPopup.style.display = 'none';
    }
  }

  /// Calls the safety car out to the cart, and pops the card up saying so
  /// once for each call: a cart lying on its side stays there, so the call
  /// is not made every frame.
  callSafety(s, reason) {
    if (this.safetyCalled) return;
    this.safetyCalled = true;
    this.safety.call(s.x, s.z, reason);
    this.showSafety(
      'Safety car on its way',
      reason === 'tipped'
        ? 'Hang tight — it will get you back on four wheels'
        : 'Hold on — it is coming along the cart path',
      3.4
    );
  }

  /// Pops the safety car's card up with a title and a line under it, and
  /// holds it for `hold` seconds before it fades away. Showing it again
  /// re-runs the pop, so the next message comes up as a card of its own.
  showSafety(title, hint, hold) {
    this.safetyTitle.textContent = title;
    this.safetyHint.textContent = hint;
    this.safetyPopup.style.display = 'flex';
    this.safetyPopup.style.animation = 'none';
    // Read the layout back, so a browser restarts the animation for a card
    // that is already up rather than leaving it to sit still.
    void this.safetyPopup.offsetWidth;
    this.safetyPopup.style.animation = `safety-pop-in ${hold}s ease-out forwards`;
    this.safetyTimer = hold;
  }

  /// Takes the card down at once: a cart that has freed itself no longer
  /// needs the safety car or its popup.
  hideSafety() {
    this.safetyTimer = 0;
    this.safetyPopup.style.display = 'none';
  }

  /// The safety car has hooked the cart up: it sets it back down on its four
  /// wheels, so a cart that was wedged or over can drive on. On the cart path
  /// the cart is set on the nearest piece of it and faces the way the race
  /// runs; off the path the safety car has driven all the way out to the
  /// cart, so the cart stays where it is — it is not teleported back to the
  /// track — and is turned to face the road again. The time spent waiting
  /// for it is the whole cost.
  recoverCart(reason) {
    const s = this.state;
    this.safetyCalled = false;
    this.stuckTimer = 0;
    this.tip = 0;
    this.tipVel = 0;
    this.tipTimer = 0;
    this.tipState = 'drive';
    this.crashCooldown = 0;
    this.airborne = false;
    this.rampOn = null;
    this.rampJump = false;
    this.trickSpin = 0;
    this.wheelie = 0;
    this.wheelieTime = 0;
    this.wheelieHeld = 0;

    // The nearest point of the path, and the way along it, so the cart is set
    // down the right way round rather than facing the fence it was caught on.
    const near = this.layout.nearest(s.x, s.z);
    const p = this.layout.points[near.index];
    const t = this.layout.tangents[near.index];
    if (this.safety.offPath) {
      // The safety car came out beside the cart where it lies: it stays on
      // that spot and is pointed at the path, so driving on takes it back
      // to the road.
      s.heading = Math.atan2(p.x - s.x, p.z - s.z);
    } else {
      s.x = p.x;
      s.z = p.z;
      s.heading = Math.atan2(t.x, t.z);
    }
    s.speed = 0;
    this.steer = 0;
    this.vel.x = 0;
    this.vel.z = 0;
    this.drifting = false;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.groundY = this.layout.heightAt(s.x, s.z);
    this.airY = this.groundY;
    this.prevGroundY = this.groundY;
    this.landTimer = LAND_COMPRESS_TIME;
    this.suspVy -= 1.2;
    this.placeCart();
    this.followCamera(0);
    this.showSafety(
      reason === 'tipped' ? 'Back on all four wheels' : 'Pulled back onto the road',
      'The safety car has you going again',
      2.4
    );
    haptic('rescue');
    whoosh(0.2, 0.9);
  }

  /// Sets the cart on the ground, nose up or down with the slope under it —
  /// the boards of a kicker ramp are the ground it rides up.
  placeCart() {
    const { x, z, heading } = this.state;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const ahead = this.groundAt(x + fx * 1.2, z + fz * 1.2);
    const behind = this.groundAt(x - fx * 1.2, z - fz * 1.2);
    this.aheadGroundY = ahead;
    const pitch = Math.atan2(ahead - behind, 2.4);
    const baseY = this.airborne ? this.airY : this.groundAt(x, z);
    // Up on two wheels, or over on its side, the body swings about its
    // middle: the half-width it has rolled onto lifts it, so no part of it
    // sinks into the ground as it goes over.
    const tipLift = Math.abs(Math.sin(this.tip)) * TIP_WIDTH;
    // The wheelie swings the cart about its rear wheels, so they stay on
    // the ground while its nose, and its front wheels, leave it. The tyres'
    // own radius lifts them a touch as they roll back onto their tread.
    const wheelieLift = WHEELIE_REAR * Math.sin(this.wheelie)
      + CART_WHEEL_RADIUS * (1 - Math.cos(this.wheelie));
    this.kart.group.position.set(x, baseY + this.suspY + tipLift + wheelieLift, z);
    // The trick spins the cart about its own upright axis: the nose turns
    // off the way the cart is travelling while it is in the air over a ramp.
    this.kart.group.rotation.set(-pitch, heading + this.trickSpin, 0);

    // The blob shadow stays flat on the ground under the cart, fading out as
    // the cart leaves the ground over a crest, a jump or a ramp's lip.
    const groundY = this.groundAt(x, z);
    const lift = Math.max(0, baseY - groundY);
    this.shadow.position.set(x, groundY + 0.07, z);
    this.shadow.rotation.y = heading + this.trickSpin;
    this.shadow.children[0].material.opacity = 0.42 * Math.max(0.15, 1 - lift * 0.3);
  }

  /// Steps to the next camera view — the standard chase, the close view behind
  /// the cart, the high wide view, and the first-person view from the driver's
  /// seat — and remembers it. V does what the camera button does.
  cycleCamera() {
    this.cameraView = (this.cameraView + 1) % CAMERA_VIEWS.length;
    saveCameraView(this.cameraView);
    this.applyCameraView();
    haptic('tick');
  }

  /// Shows the driver in every chase view, and hides them in the first-person
  /// view: the eye sits where their head is, and the head would fill the
  /// picture. Called when the cart is built and when the view is stepped.
  applyCameraView() {
    const view = CAMERA_VIEWS[this.cameraView] ?? CAMERA_VIEWS[0];
    if (this.driver) this.driver.visible = !view.firstPerson;
  }

  /// Hides every control, readout and panel the race puts over the course, or
  /// brings them all back: the eye button at the end of the corner row and the
  /// B key do the same. The eye button stays on screen while they are hidden,
  /// so the way back is always there, and a card that comes up over the course
  /// (the pause, the shop, the cabinet) is not a control and stays up.
  toggleControls() {
    this.controlsHidden = !this.controlsHidden;
    document.getElementById('hud').classList.toggle('controls-hidden', this.controlsHidden);
    this.controlsButton.style.backgroundImage = `var(--icon-${this.controlsHidden ? 'eye' : 'eye-off'})`;
    this.controlsButton.setAttribute(
      'aria-label',
      this.controlsHidden ? 'Show the controls' : 'Hide the controls'
    );
    haptic('tick');
  }

  /// Follows the cart in the view the player picked: behind it in the chase
  /// views, or from the driver's seat in the first-person view. With dt 0 it
  /// snaps straight to the spot.
  followCamera(dt) {
    const s = this.state;
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const cartY = this.kart.group.position.y;
    const camera = this.game.camera;
    const view = CAMERA_VIEWS[this.cameraView];

    if (view.firstPerson) {
      // First person: the eye sits where the driver sits and looks down the
      // course, both read in the cart's own space and carried onto its frame
      // — so the lean of its body, the nose of a wheelie and the slope under
      // its wheels tilt the view with it. The eye is put on the seat every
      // frame rather than eased after the cart, so it never trails behind it.
      this.kart.group.updateMatrixWorld();
      this.eye.set(view.side, view.up, -view.back);
      camera.position.copy(this.eye);
      this.kart.group.localToWorld(camera.position);
      this.lookAt.set(view.side, view.look, view.ahead);
      this.kart.group.localToWorld(this.lookAt);
      camera.up.copy(this.eyeUp);
      camera.up.transformDirection(this.kart.group.matrixWorld);
      camera.lookAt(this.lookAt);
      return;
    }

    const k = dt > 0 ? 1 - Math.exp(-dt * 5) : 1;
    camera.up.copy(this.eyeUp);
    const hold = this.startView;
    const back = view.back + START_BACK * hold;
    const up = view.up + START_UP * hold;
    this.desired.set(s.x - fx * back, cartY + up, s.z - fz * back);
    camera.position.lerp(this.desired, k);
    // Every chase view stays out of the hills the cart drives over: on a slope
    // the ground behind the cart can be higher than the spot the view asks for.
    const floor = this.layout.heightAt(camera.position.x, camera.position.z) + 1.5;
    if (camera.position.y < floor) camera.position.y = floor;

    this.lookAt.set(
      s.x + fx * view.ahead,
      cartY + view.look + START_LOOK * hold,
      s.z + fz * view.ahead
    );
    camera.lookAt(this.lookAt);
  }

  /// Counts a gate when the cart drives forwards through it, between its posts.
  /// Only the next gate in order can count, so no gate can be skipped.
  checkGates() {
    if (this.passed >= CHECKPOINT_COUNT) return;
    const gate = this.gates[this.passed];
    const s = this.state;
    const dx = s.x - gate.x;
    const dz = s.z - gate.z;
    const along = dx * gate.fx + dz * gate.fz;
    const across = dx * gate.nx + dz * gate.nz;

    const crossed =
      this.lastGate === this.passed &&
      this.lastAlong < 0 &&
      along >= 0 &&
      Math.abs(across) < GATE_HALF_WIDTH;
    if (crossed) {
      this.passed++;
      this.splits.push(this.raceTime);
      this.updateProgress();
      this.updateDeltaLine();
      if (this.passed >= CHECKPOINT_COUNT) this.finishRace();
    }
    this.lastAlong = along;
    this.lastGate = this.passed;
  }

  /// Crosses a pad: a burst of speed, a little energy back, and a whoosh.
  checkBoostPads() {
    const s = this.state;
    for (const pad of this.pads.pads) {
      if (pad.cooldown > 0) continue;
      const dx = s.x - pad.x;
      const dz = s.z - pad.z;
      if (dx * dx + dz * dz > PAD_RADIUS * PAD_RADIUS) continue;
      this.padTimer = PAD_TIME;
      s.speed = Math.max(s.speed, PAD_MIN_SPEED);
      this.boostEnergy = Math.min(1, this.boostEnergy + PAD_ENERGY);
      pad.cooldown = PAD_COOLDOWN;
      pad.flash = PAD_FLASH;
      haptic('boost');
      whoosh(0.34, 1.1);
    }
  }

  /// Picks a battery up: the meter fills, and the battery hides until it
  /// respawns. The magnet pulls a pulled-in battery in from afar.
  checkBatteries() {
    const s = this.state;
    for (const battery of this.batteries.batteries) {
      if (battery.taken) continue;
      const dx = s.x - battery.x;
      const dz = s.z - battery.z;
      if (dx * dx + dz * dz > BATTERY_PICKUP * BATTERY_PICKUP) continue;
      battery.taken = true;
      battery.timer = RESPAWN_TIME;
      this.boostEnergy = Math.min(1, this.boostEnergy + BATTERY_ENERGY);
      haptic('tick');
      pickupBlip();
    }
  }

  /// Runs into a luck block: it pops, rolls a power-up and the player keeps it
  /// in hand until they spend it. A block already held replaces the old one.
  checkLuckBlocks() {
    const s = this.state;
    for (const block of this.luck.blocks) {
      if (block.hit) continue;
      const dx = s.x - block.x;
      const dz = s.z - block.z;
      if (dx * dx + dz * dz > LUCK_HIT_RADIUS * LUCK_HIT_RADIUS) continue;
      this.giveItem(this.luck.strike(block));
      return;
    }
  }

  /// Puts a fresh power-up in hand and shows the banner naming it.
  giveItem(powerup) {
    this.item = powerup;
    this.itemButton.style.backgroundImage = `var(--icon-${powerup.icon})`;
    this.itemButton.setAttribute('aria-label', `Use ${powerup.name}`);
    this.itemBanner.textContent = `${powerup.name}! · ${powerup.hint}`;
    this.itemBanner.style.color = powerup.color;
    this.itemBanner.style.display = 'block';
    this.itemBannerTimer = 2.2;
    this.refreshItemHud();
    haptic('luck');
    luckJingle();
  }

  /// Spends the held power-up.
  useItem() {
    if (this.finished || !this.item) return;
    const s = this.state;
    switch (this.item.id) {
      case 'turbo':
        this.turboTimer = TURBO_TIME;
        s.speed = Math.max(s.speed, TURBO_MIN_SPEED);
        whoosh(0.3, 1);
        haptic('boost');
        break;
      case 'cell':
        this.boostEnergy = 1;
        pickupBlip();
        haptic('tick');
        break;
      case 'magnet':
        this.magnetTimer = MAGNET_TIME;
        haptic('charge');
        break;
      case 'hop':
        this.hopTimer = HOP_TIME;
        this.hopY = 0;
        this.hopVy = HOP_UP;
        whoosh(0.18, 0.8);
        haptic('boost');
        break;
      default:
        break;
    }
    this.item = null;
    this.refreshItemHud();
  }

  /// The magnet, while it lasts, drags loose batteries towards the cart. One
  /// left mid-drag settles back over its cell's spot until it is collected.
  applyMagnet(dt) {
    const s = this.state;
    for (const battery of this.batteries.batteries) {
      if (battery.taken) continue;
      const dx = battery.x - s.x;
      const dz = battery.z - s.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 0.01 || dist > MAGNET_RADIUS) {
        if (battery.x !== battery.home.x || battery.z !== battery.home.z) {
          battery.x = battery.home.x;
          battery.z = battery.home.z;
          battery.item.position.x = battery.x;
          battery.item.position.z = battery.z;
        }
        continue;
      }
      const pull = Math.min(dist, MAGNET_PULL * dt);
      battery.x -= (dx / dist) * pull;
      battery.z -= (dz / dist) * pull;
      battery.item.position.x = battery.x;
      battery.item.position.z = battery.z;
    }
  }

  /// The Super Hop's arc: up, then down, landing back on the ground.
  updateHop(dt) {
    if (this.hopTimer <= 0) return;
    this.hopTimer = Math.max(0, this.hopTimer - dt);
    this.hopVy -= HOP_GRAVITY * dt;
    this.hopY += this.hopVy * dt;
    if (this.hopY <= 0 && this.hopVy < 0) {
      this.hopY = 0;
      this.hopVy = 0;
      this.hopTimer = 0;
      this.landTimer = LAND_COMPRESS_TIME;
      this.suspVy -= 2;
      haptic('impact');
    }
  }

  /// Shows the held item, or hides its badge while hands are empty.
  refreshItemHud() {
    if (!this.item) {
      this.itemText.style.display = 'none';
      this.itemButton.style.display = 'none';
      this.itemBanner.style.display = 'none';
      this.itemBannerTimer = 0;
      return;
    }
    const keyHint = hasTouchScreen() ? 'tap the button' : 'press E';
    this.itemText.textContent = `${this.item.name} · ${keyHint}`;
    this.itemText.style.color = this.item.color;
    this.itemText.style.display = 'block';
    this.itemButton.style.display = 'block';
  }

  updateProgress() {
    // The gates passed and the place in the pack on one line, so the corner
    // reads at a glance and takes half the room on the screen. A time attack
    // has no pack to be placed in, so it counts the gates alone.
    let text;
    let leading = false;
    if (this.opponents) {
      const place = this.opponents.playerPlace();
      text = `${this.passed}/${CHECKPOINT_COUNT} checkpoints · ${ordinal(place)} of ${this.opponents.total}`;
      leading = place === 1;
    } else {
      text = `${this.passed}/${CHECKPOINT_COUNT} checkpoints`;
    }
    if (text === this.shownProgress) return;
    this.shownProgress = text;
    this.progressText.textContent = text;
    this.progressText.style.color = leading ? '#ffd43b' : 'var(--fg)';
  }

  /// The lines that are only there before the race: they name the cart, the
  /// course and the level, and how to drive, and go the moment the throttle is
  /// pressed so the screen is the race and nothing else.
  syncIntro() {
    const show = !this.raceStarted;
    if (show === this.introShown) return;
    this.setIntro(show);
  }

  showIntro() {
    if (this.introShown) return;
    this.setIntro(true);
  }

  /// The start lights count the grid in: the lamps light red one after
  /// another — three, two and one — each with its tick and going dark as
  /// the next comes on. Then all three flash green for GO!, the race is let
  /// go and the clock starts from that moment.
  updateStartLights(dt) {
    if (this.startLightsDone) return;

    // Once the race has been let go, the green GO! runs down its flash.
    if (this.raceStarted) {
      this.goTimer = Math.max(0, this.goTimer - dt);
      if (this.goTimer > 0) {
        const t = 1 - this.goTimer / LAMP_GO;
        this.goFlash.style.opacity = String(Math.max(0, 1 - t * t));
        this.goFlash.style.transform = `scale(${1 + t * 0.5})`;
      } else {
        this.goFlash.style.display = 'none';
        this.setLamps('off');
        this.startLightsDone = true;
      }
      return;
    }

    this.countdown += dt;
    if (this.countdown < 0) return;

    // The lamp whose beat it is burns red, and the other two stay dark.
    const beat = Math.floor(this.countdown / LAMP_BEAT);
    if (beat < LAMP_COUNT) {
      if (beat !== this.litLamp) {
        this.litLamp = beat;
        this.setLamps('red', beat);
        haptic('tick');
        startTick();
      }
      return;
    }

    // Three, two and one have gone by: all three lamps flash green, the GO!
    // comes up and the race is let go, the clock starting from here.
    this.setLamps('go');
    this.raceStarted = true;
    // A free drive writes no ghost: the regular race opens its recorder here,
    // while free drive's line is never kept.
    this.ghostRecorder = this.freeDrive ? null : new GhostRecorder();
    this.goTimer = LAMP_GO;
    this.goFlash.style.display = 'block';
    this.goFlash.style.opacity = '1';
    this.goFlash.style.transform = 'scale(1)';
    haptic('go');
    startTick(true);
  }

  /// Sets the three start lamps: one state for all of them, or 'red' for the
  /// one lamp at `lit` alone with the other two dark.
  setLamps(state, lit = -1) {
    for (let i = 0; i < this.lamps.length; i++) {
      const lampState = state === 'red' && i !== lit ? 'off' : state;
      setLamp(this.lamps[i], lampState, this.env.darkness ?? 0);
    }
  }

  setIntro(show) {
    this.introShown = show;
    for (const line of this.introLines) line.style.display = show ? 'block' : 'none';
  }

  updateSpeedReadout() {
    const kmh = Math.round(Math.abs(this.state.speed) * 3.6);
    if (kmh === this.shownKmh) return;
    this.shownKmh = kmh;
    this.speedText.textContent = `${kmh} km/h`;
  }

  updateClockReadout() {
    this.timeText.textContent = formatTime(this.raceTime);
  }

  /// The best-time line under the clock: the stored best once a race has been
  /// finished on this device. With no best yet there is nothing to read, so
  /// the line stays off the screen rather than saying so.
  updateBestLine() {
    const best = this.bestRecords.bestTime;
    this.bestText.textContent = best === null ? '' : `Best ${formatTime(best)}`;
    this.bestText.style.display = best === null ? 'none' : 'block';
  }

  /// The gap to the ghost at the last gate passed: how far down on it, or
  /// the split that just beat it. Green while ahead of the ghost, red while
  /// behind, and empty before the first gate lands. With the ghost turned off
  /// the line reads against the stored best instead, and with neither stored
  /// yet it stays empty.
  updateDeltaLine() {
    const ghost = this.ghostOn && this.ghost ? this.ghost : null;
    const target = ghost ? ghost.splits : this.bestRecords.bestSplits;
    if (!target || target.length === 0 || this.splits.length === 0) {
      this.deltaText.textContent = '';
      return;
    }
    const i = Math.min(this.splits.length - 1, target.length - 1);
    const gap = this.splits[i] - target[i];
    const ahead = gap < 0;
    const label = this.splits.length >= target.length ? 'Finish' : `Gate ${this.splits.length}`;
    const tag = ghost ? `Ghost · ${label}` : label;
    this.deltaText.textContent = `${tag} ${ahead ? '-' : '+'}${formatTime(Math.abs(gap))} ${ahead ? 'ahead' : 'behind'}`;
    this.deltaText.style.color = ahead ? '#2f9e44' : '#e03131';
  }

  /// The tenth gate is the finish: record the race and hand over to the
  /// victory screen, which celebrates a new record. The line of the race is
  /// offered as the ghost of its course: when it is the fastest run on that
  /// course it is kept, in the cart and with the driver it was driven in, and
  /// the next race there has it to chase.
  finishRace() {
    this.finished = true;
    // A time attack lists the player's own time against this course's best,
    // so the best it had to beat is read before this run is recorded into it.
    const previous = this.timeAttack ? loadRecords(this.courseIndex).bestTime : null;
    const result = recordRace(this.courseIndex, this.raceTime, this.splits);
    if (this.ghostRecorder) {
      saveGhost(this.courseIndex, {
        time: this.raceTime,
        splits: this.splits.slice(),
        skinId: this.skinId,
        monkeyId: this.monkeyId,
        line: this.ghostRecorder.finish(
          this.raceTime,
          this.state.x,
          this.state.z,
          this.state.heading
        )
      });
    }
    // Winning the race pays a big bonus on top of the points the drifts
    // banked, into the race's score and the clubhouse's wallet alike.
    let winBonus = 0;
    if (this.timeAttack) {
      // No rivals to rank: the board lists the run against the course's
      // best, which the next time attack there has as its ghost to chase.
      result.timeAttack = {
        time: this.raceTime,
        best: result.bestTime,
        previous
      };
    } else {
      // Every racer's finishing place, with the cart and the driver the player
      // raced in, for the results board and its podium.
      result.placements = this.opponents.results(
        this.raceTime,
        skinById(this.skinId),
        monkeyById(this.monkeyId)
      );
      const mine = result.placements.find((entry) => entry.isPlayer);
      if (mine && mine.place === 1) winBonus = WIN_BONUS;
      result.winBonus = winBonus;
      // A championship race pays its points into the cup's table, which is
      // kept on the device between races, and hands the standings and the
      // champion (on the last course) to the results board.
      if (this.cup) {
        const settled = recordCupRace(loadCup(), result.placements);
        const race = this.cupRace + 1;
        result.cup = {
          race,
          total: CUP_RACES,
          final: race >= CUP_RACES,
          rows: settled.cup.rows,
          champion: settled.champion
        };
      }
      // The medals the race has earned, for the trophy cabinet to read: a
      // small trophy on this course for a podium finish — third or better,
      // with rivals out there — and the course's gold cup when the race is
      // the championship's last and crowns the player its champion.
      awardMedals(this.courseIndex, {
        podium: Boolean(mine && mine.place <= 3),
        champion: Boolean(
          result.cup && result.cup.final && result.cup.champion
          && result.cup.champion.id === 'you'
        )
      });
    }
    // The race's drift score goes with the results, and a score that beats
    // the best banked on its course becomes that course's new best. The
    // points are banked on the course, with the big bonus a won race paid
    // on top of them, and in the clubhouse's wallet too, where they buy the
    // paints, caps and horns the shop sells (see src/shop.js).
    const style = recordStyleScore(this.courseIndex, this.score, winBonus);
    bankStylePoints(this.score + winBonus);
    result.score = this.score;
    result.bestScore = style.best;
    result.isBestScore = style.isBest;
    haptic('boost');
    this.game.start(VictoryScene, result);
  }
}



/// A soft round shadow: dark in the middle and gone at the edge, so the blob
/// under the cart has no outline of its own.
function shadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.72)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

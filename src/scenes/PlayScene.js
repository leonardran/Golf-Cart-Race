// The course, with the driver's cart on the cart path and the monkey at the
// wheel. Drive around the loop with the keys or the stick: the cart raced in
// is the one picked on the start screen, so it stays the same all race.

import * as THREE from 'three';
import { Scene, disposeSceneGraph } from '../scene.js';
import { addButton, addText, addMeter, clearHUD } from '../hud.js';
import { registerIcons } from '../icons.js';
import { haptic } from '../haptics.js';
import { whoosh, pickupBlip, luckJingle, setSkid, stopSkid, resumeAudio, audioContext, horn, startTick, shutter, ballChime } from '../sfx.js';
import { createAmbience } from '../ambience.js';
import { createMusic } from '../music.js';
import { createBirds } from '../birds.js';
import { createGeese } from '../geese.js';
import { createSheep } from '../sheep.js';
import { createWildlife } from '../wildlife.js';
import { createAnimals } from '../animals.js';
import { createGoldenBalls } from '../goldenBalls.js';
import { loadDriftAlways, saveDriftAlways } from '../driftMode.js';
import { loadLaneAssist, saveLaneAssist } from '../laneAssist.js';
import { createWind, GUST_SHOVE_SPEED } from '../wind.js';
import { DriftDust } from '../driftDust.js';
import { createSmokeCloud, SMOKE_TIME, SMOKE_BURST, SMOKE_RATE } from '../smoke.js';
import { TreeLeaves } from '../leaves.js';
import { Slipstream } from '../slipstream.js';
import { WaterSplash } from '../splash.js';
import { createPuddles } from '../puddles.js';
import { SkidMarks } from '../skidMarks.js';
import { SnowTracks } from '../snowTracks.js';
import { createLayout, smoothstep, courseName, loadCourseIndex, cupCourseIndex, TRACK_HALF_WIDTH } from '../course/layout.js';
import { buildCourse } from '../course/course.js';
import { buildCheckpoints, updateCheckpointGlow, CHECKPOINT_COUNT, GATE_HALF_WIDTH } from '../course/checkpoints.js';
import { createRamps } from '../course/ramps.js';
import { createSlalom } from '../course/slalom.js';
import {
  CART_RADIUS,
  CRASH_MIN_SPEED,
  createColliders,
  bogAt,
  resolveCollisions
} from '../course/collision.js';
import { createEnvironment, takeRaceWeather } from '../environment.js';
import { createGolfCart, CART_WHEEL_RADIUS } from '../models/golfCart.js';
import { createMonkey } from '../models/monkey.js';
import { skinById, loadSkinId } from '../models/skins.js';
import { monkeyById, loadMonkeyId } from '../models/monkeys.js';
import { ownedLiveryIds } from '../models/liveries.js';
import { PauseMenu } from '../pauseMenu.js';
import { DriveInput, hasTouchScreen } from '../controls.js';
import { calibrateTilt } from '../tilt.js';
import { formatTime, loadRecords, recordRace, recordTrialScore } from '../records.js';
import { startChallengeRace, challengeEvent } from '../challenges.js';
import { loadCup, cupCourse, recordCupRace, CUP_RACES, loadLaps } from '../cup.js';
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
import { createLuckBlocks, LUCK_HIT_RADIUS, POWERUPS } from '../luck.js';
import { TutorialCard, saveTutorialDone, TUTORIAL_LESSON_COUNT } from '../tutorial.js';
import { getDifficulty } from '../settings.js';
import { Rivals, startGrid, ordinal } from '../rivals.js';
import { createSafetyCar } from '../safetyCar.js';
import { createGreenkeeper } from '../greenkeeper.js';
import { createCourseSpectators } from '../spectators.js';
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
  recordStyleScore,
  formatScore
} from '../style.js';
import { bankStylePoints, loadTuning } from '../shop.js';
import { loadGarageEffects } from '../garage.js';
import { awardMedals } from '../medals.js';
import { recordChampion } from '../champions.js';
import { recordPhoto } from '../photos.js';
import { createCutScene } from '../cutScene.js';
import { ReplayRecorder } from '../replay.js';
import { loadBigNumbers, recordBigNumber } from '../bignumbers.js';
import { WILDLIFE, WILDLIFE_COUNT, loadSightings, recordSighting } from '../wildlifeGuide.js';

// The horn: a toy to drive with. Its beep is short and quiet, and its shake
// is over before the next frame it could overlap, so mashing it cannot hold
// the cart still or stack shakes on top of each other.
const HORN_COOLDOWN = 0.45; // s between beeps
const HORN_SHAKE_TIME = 0.28; // s of shake after a beep

// The wildlife guide (see src/wildlifeGuide.js): how often the cart's place
// is read against the creatures round the course, so a sighting is noted the
// moment the cart drives close to one.
const SIGHT_EVERY = 0.12; // s between looks at the wildlife round the cart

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

// Looking around with the mouse in a race: holding the left button down over
// the course and dragging swings the camera round the cart — to either side
// and up or down — and letting go eases it back behind the cart. The drag
// only begins once the race has started, so the start-line shot is left as it
// is. Touch and pen are left to the stick and the pedals.
const LOOK_YAW_SPEED = 0.0042; // rad the camera swings per pixel dragged across
const LOOK_PITCH_SPEED = 0.0032; // rad it tips per pixel dragged up or down
const LOOK_YAW_MAX = 2.7; // rad to either side the camera may swing
const LOOK_PITCH_UP = 0.26; // rad it may tip back to look up
const LOOK_PITCH_DOWN = 0.72; // rad it may tip over to look down
const LOOK_FOLLOW = 18; // how fast the view follows the mouse while held
const LOOK_RETURN = 6; // how fast it eases back behind the cart once let go

// The first-race tutorial (see src/tutorial.js): what counts as having driven
// and steered, drifted and boosted, how many gates its last lesson asks for
// in order, and how long the card holds between lessons and at the end.
const TUT_DRIVE_SPEED = 4.5; // m/s reached under throttle
const TUT_STEER_SPEED = 1.5; // m/s the cart must be rolling to count a steer
const TUT_STEER_INPUT = 0.35; // share of full lock that counts as steering
const TUT_DRIFT_TIME = 0.35; // s of sliding
const TUT_BOOST_TIME = 0.25; // s of boosting
const TUT_GATES = 3; // gates the last lesson asks for, in order
const TUT_PRAISE_TIME = 0.9; // s the card celebrates before the next lesson
const TUT_DONE_TIME = 2.8; // s the completion card holds before the start screen

// Boost: spent from the meter, adds speed and pulls the lens wider.
const BOOST_ACCEL = 9;
const BOOST_EXTRA = 6;
const BOOST_DRAIN = 0.4; // energy per second while boosting
const START_ENERGY = 0.5;
const BATTERY_ENERGY = 0.4;
// The slipstream's own charge: tucked in behind a rival's wake the boost
// meter fills slowly, up to a full meter (see src/slipstream.js).
const SLIP_CHARGE = 0.08; // energy per second charged in a rival's slipstream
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

// The start off the grid: the throttle caught just as the last red lamp of
// the gantry lights launches the cart with a short burst as the lights go
// green, while holding it earlier jumps the start and bogs the cart down for
// a moment. A clean launch flashes 'Perfect start!' over the gantry.
const PERFECT_START_TIME = 1; // s the launch pushes the cart
const PERFECT_START_ACCEL = 9; // m/s² added to the throttle during it
const PERFECT_START_EXTRA = 2.5; // m/s added to the top speed during it
const PERFECT_START_SPEED = 3; // m/s the cart is off the line at at once
const START_BOG_TIME = 1.1; // s a jumped start holds the cart back
const START_BOG_ACCEL = 0.3; // share of the throttle a jumped start gets
const START_BOG_CAP = 0.55; // share of the top speed it may reach
const PERFECT_FLASH_TIME = 1.4; // s 'Perfect start!' shows over the gantry
const PERFECT_FLASH_HEIGHT = 7.5; // m over the gantry's foot the words sit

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
const DRIFT_STEER_MIN = 0.05; // share of the wheel's lock that slides the rear out
const DRIFT_YAW_BOOST = 1.35;
const DRIFT_GRIP = 0.55;
const DRIFT_SLIP_RATE = 3.2;
const DRIFT_ACCEL_CUT = 0.65;
// The drift's slip: the share of the cart's speed the rear steps out by
// while the wheel is held into a slide.
const DRIFT_SLIP = 0.3;
// The rain's wet grass: the tyres hold the cart's line less, so it slides
// wider through a corner and the rear steps out further in a drift. How wet
// the ground is — 0 on a dry track and 1 in the rain — is read from the
// weather's own grip (see src/environment.js), so the two always agree.
const WET_GRIP = 0.15; // the grip the rain costs, which a full wetness is read from
const SLIP_GRIP = 10; // 1/s the slip a turn leaves is held back at on a dry track
const WET_SLIP_GRIP = 0.45; // the share of that hold the rain's wet grass takes away
const WET_SLIP_GAIN = 0.2; // more of its speed a drift slips sideways in the rain
// Lane assist (see src/laneAssist.js): the hand on the wheel that keeps the
// cart in the lane along the path. How far off the middle of the lane the cart
// strays before the help starts, and how far out it is at full strength, as
// shares of the lane's half width; how far ahead along the path it aims and
// how far its nose may point off the path's way before the help starts, in
// metres and radians.
const LANE_EDGE_START = 0.45; // share of the lane's half width the help starts at
const LANE_EDGE_FULL = 0.9; // share of it where the help is at its full strength
const LANE_LOOKAHEAD_BASE = 5; // m ahead along the path at a standstill
const LANE_LOOKAHEAD_SPEED = 0.45; // more m ahead for every m/s it rolls
const LANE_ALIGN_START = 0.14; // rad the nose may point off the path for free
const LANE_ALIGN_FULL = 0.55; // rad where pointing off the path is full help
const LANE_ASSIST = 0.85; // the most of the wheel the assist lends in all
// The skid marks: the rear wheels lay a dark stretch of track behind them
// while the cart slides in a drift or brakes hard, on the grass and the cart
// path alike. The marks are only drawn, so nothing in the physics sees them.
const SKID_DRIFT_SPEED = 3.5; // m/s the cart rolls at to leave them in a slide
const SKID_BRAKE_SPEED = 5; // m/s it must be going to leave them braking
const SKID_BRAKE_INPUT = 0.5; // how much of the brake it takes to count
const SKID_TRACK = 0.62; // m the rear wheels sit either side of the centre
const SKID_REAR = 0.95; // m behind the cart's centre they touch the ground
// The snow tracks: under a snowy sky the wheels press twin ruts wherever the
// cart drives, and they fade away slowly behind it. Only drawn, like the skid
// marks, and only laid while it snows.
const SNOW_TRACK_SPEED = 0.6; // m/s the cart rolls at to press its ruts in
const BODY_ROLL_MAX = 0.11;
const BODY_PITCH_RATE = 0.010;
// The suspension: the body rides on its springs over the wheels, which stay
// planted on the ground. Heave (up and down), roll (the body leaning out of
// a corner) and pitch (its nose lifting under the throttle and diving
// under the brake) each swing on a damped spring of their own, so the body
// rocks and settles the way a cart on its springs does rather than turning
// to an angle set for it. The spring is pushed by the ground rising under
// the wheels, by a landing and by a knock; the body bottoms out on its
// stops, holds there a moment, then rebounds.
const SUSP_HEAVE_FREQ = 10.5; // rad/s the body bounces at on its springs
const SUSP_HEAVE_DAMP = 0.34; // share of critical damping: a bounce or two
const SUSP_ROLL_FREQ = 9.5; // rad/s the body rocks side to side at
const SUSP_ROLL_DAMP = 0.38;
const SUSP_PITCH_FREQ = 8.5; // rad/s its nose bobs at
const SUSP_PITCH_DAMP = 0.4;
const SUSP_TRAVEL_UP = 0.12; // m the body may rise on its springs
const SUSP_TRAVEL_DOWN = 0.17; // m it may sink before the stops take it
const SUSP_ROLL_MAX = 0.14; // rad the body may lean on its springs
const SUSP_PITCH_MAX = 0.09; // rad its nose may dive or lift
const BUMP_SUSP = 4.5; // m/s² of heave for every metre the ground rises at speed
const LAND_KICK = 0.3; // m/s the springs take for every m/s of a landing
const LAND_DIVE = 0.035; // rad/s of nose dive for every m/s of a landing
const AIRBORNE_GRAVITY = 22;
const JUMP_MIN_RISE = 0.1; // m of ground dropping away under the cart
const JUMP_MIN_SPEED = 6;
const JUMP_COOLDOWN = 0.5;
const LAND_COMPRESS_TIME = 0.28;

// The weather's wind (see src/wind.js): a gust leans on the cart sideways
// at speed, and whooshes past it as the gust rises.
const GUST_PUSH = 8; // m/s a gust shoves the cart sideways at full strength and speed
const GUST_WHOOSH_SPEED = 4; // m/s the cart must be going for a gust to whoosh past
// On a windy day the steady lean at speed is kept light: the wind's stronger
// gusts come as their own sideways shove (GUST_SHOVE_SPEED in src/wind.js),
// a pace across the grass that leaves the cart's speed and heading alone.
const GUST_LEAN_SLIP = 0.35; // share of the steady lean felt on a windy day

// The wooden kicker ramps (see src/course/ramps.js): driving up one at
// speed throws the cart into a long jump, well higher than cresting a hill
// gives. Steering in the air spins the cart through a trick; landing with the
// wheels straight keeps its speed and banks a style bonus, and landing crooked
// kicks up dust, washes the speed off and empties the style meter.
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

// The wheelie: holding the wheelie button on Space at any forward speed
// rears the cart's nose up. The throttle alone never rears it, so the cart
// only comes up onto its rear wheels when the player asks it to. Held up,
// the nose keeps rearing a little further — a moment past its balance point
// the cart goes over, as it does in a corner — and it settles back as the
// button is eased or the cart slows, keeping its speed as it comes down.
// A long hold is banked as a style bonus into the score.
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

// The photo finish: crossing the line within half a second of a rival holds
// the race on the line for a beat instead of handing straight over to the
// results board. The clock and the carts stay almost still — where they
// crossed — while the camera drops low beside the line, a flash pops with a
// shutter click and the two times show side by side. A race settled by a
// clear margin, and a time attack with no rivals, race on as before.
const PHOTO_GAP = 0.5; // s between the two times that makes a photo finish
const PHOTO_TIME = 2.6; // s the photo finish holds before the results board
const PHOTO_SIDE = 4.2; // m beside the cart the camera drops low
const PHOTO_BACK = 1.2; // m back along the course it sits beside the line
const PHOTO_LOW = 1.0; // m above the ground its lens looks across at the line
const PHOTO_FOCUS = 0.7; // m ahead of the cart the photograph is taken of
const PHOTO_FLASH_IN = 0.06; // s the flash takes to pop
const PHOTO_FLASH_OUT = 0.42; // s the flash takes to fade away
const PHOTO_CAPTION_IN = 0.3; // s the caption takes to come in

// The golden golf ball's flash: as long as the golden blink over the course
// lasts when one hidden ball is found.
const BALL_FLASH_TIME = 0.5; // s

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const squaredGap = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2;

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

// The puddles rain leaves in the low spots of the cart path (see
// src/puddles.js): a cart driven into one is dragged a little to one side
// for a breath, and its tyres hiss as they come out of it.
const PUDDLE_DRAG = 2.2; // m/s the water pulls the cart sideways at the most
const PUDDLE_DRAG_DECAY = 4.5; // 1/s the drag dies away at
const PUDDLE_HISS_TIME = 0.55; // s the tyres hiss for after leaving a puddle
const PUDDLE_HISS_LEVEL = 0.55; // the hiss's strength beside the tyres' own skid

export class PlayScene extends Scene {
  /// `options.cup` runs the next race of a championship: on the course the
  /// cup is up to, and paying its points into the cup's table at the finish
  /// (see src/cup.js). `options.timeAttack` runs the player's cart alone on
  /// the course picked, against the best line on it: no rivals on the grid
  /// and the ghost always racing (see src/ghost.js). `options.freeDrive`
  /// runs the chosen course to learn it: no rivals, no clock, the gates
  /// standing but none counting, and no record or ghost read or written.
  /// `options.driftTrial` runs the chosen course alone, scored by the style
  /// points its run banks: no rivals on the grid and no race clock, and the
  /// run ends when the cart crosses the last gate (see finishTrial).
  /// `options.tutorial` runs the guided first run on Rolling Hills: a free
  /// drive taught as six lessons that move on by themselves, skippable at
  /// any point (see src/tutorial.js). Without any of them a single race runs
  /// on the course picked with the rivals, as it always has.
  constructor(game, options = {}) {
    super(game);
    this.cup = Boolean(options.cup);
    this.timeAttack = Boolean(options.timeAttack);
    this.tutorialMode = Boolean(options.tutorial);
    this.freeDrive = Boolean(options.freeDrive) || this.tutorialMode;
    this.driftTrial = Boolean(options.driftTrial);
  }

  create() {
    const root = this.root;

    // The level the player picked on the start screen. Read once, here, so a
    // race always plays at the level it started with.
    this.difficulty = getDifficulty();
    // The tune-up parts bought in the clubhouse, read once, here: the gear
    // set's share of the cart's top speed, the suspension's share of its
    // body's roll in corners, and the frame's share of its acceleration.
    // They stay on the cart in every race, championship and free drive.
    this.tuning = loadTuning();
    // The upgrades bought in the clubhouse's tuning garage, read once here
    // too: modest gains to top speed, grip and drift, and softer landings
    // and bumps, that stay with the cart in every race.
    this.garage = loadGarageEffects();

    // The course: the one the cup is up to for a championship race, and the
    // one picked on the start screen for a single race.
    this.cupRace = this.cup ? cupCourse(loadCup()) : 0;
    // The tutorial always runs on Rolling Hills, the club's home course, and
    // a championship on the course the cup is up to; a single race runs the
    // one picked on the start screen.
    this.courseIndex = this.tutorialMode
      ? 0
      : this.cup ? cupCourseIndex(this.cupRace) : loadCourseIndex();
    this.layout = createLayout(this.courseIndex);
    // How far one sample of the path's loop covers, in metres, so the lane
    // assist can look a distance ahead along the path (see applyLaneAssist).
    let pathLength = 0;
    for (let i = 0; i < this.layout.count; i++) {
      const a = this.layout.points[i];
      const b = this.layout.points[(i + 1) % this.layout.count];
      pathLength += Math.hypot(b.x - a.x, b.z - a.z);
    }
    this.pathSampleMetres = pathLength / this.layout.count;
    // The club's big numbers for this course, read once here: how far each
    // of them has been pushed on it is written down on the device when a run
    // beats one (see trackBigNumbers).
    this.bigNumbers = loadBigNumbers(this.courseIndex);
    this.driftRun = 0;
    this.slipRun = 0;
    this.rampFromX = 0;
    this.rampFromZ = 0;
    // The creatures the wildlife guide has ticked off for this course already,
    // read once here and added to as the cart drives close to one (see
    // trackWildlife).
    this.spotted = loadSightings(this.courseIndex);
    this.sightTimer = 0;
    const theme = this.layout.theme;
    // The gates go up first: the course runs a dirt shortcut between two of
    // them, so it has to know where they are before it is dressed.
    this.gates = buildCheckpoints(root, this.layout);
    // The start gantry over the start line: its three lamps count the grid
    // down, and the green lets the race go.
    this.startLights = buildStartLights(root, this.layout);
    this.lamps = this.startLights.lamps;
    // The time and weather the race runs under: rolled at random for the
    // race — the roll the start screen showed, or a fresh one for a race
    // started straight from the last board — and never the player's to set.
    // The course reads it for snow, so its grass, its trees and its path are
    // dusted as the sky above them is; the environment and the wind read it
    // too.
    this.raceWeather = takeRaceWeather();
    const built = buildCourse(root, this.layout, {
      gates: this.gates,
      weather: this.raceWeather.weather
    });
    this.golfers = built.golfers;
    // The lighthouse on Cliffside Links' seaward point (null on every other
    // course): after dusk its lamp's beam sweeps across the cliff and out to
    // sea, and its foghorn calls over the sea haze now and then. Scenery and
    // sound only — nothing of the race reads it (see src/course/lighthouse.js).
    this.lighthouse = built.lighthouse;
    // The birds roosting in the trees: the horn lifts the ones in the
    // nearest trees out of their crowns and away across the course.
    this.birds = createBirds(root, built.trees);
    // The geese: three loose flocks grazing the fairways and the pond banks,
    // waddling out of the cart's way and lifting off at the horn.
    this.geese = createGeese(root, this.layout);
    // The sheep: two small flocks grazing the field beside the cart path,
    // wandering onto the road now and then and trotting off from the cart.
    this.sheep = createSheep(root, this.layout);
    // The course's own life, nobody's opponent: ducks paddling on every pond,
    // butterflies fluttering over the fairways and a buzzard wheeling high
    // over the hills, all of it there to be seen and none of it raced.
    this.wildlife = createWildlife(root, this.layout);
    // The rabbits in the rough, the herons at the banks of the ponds and the
    // pheasants in the long grass: more of the course's own life, startled by
    // the cart and its horn but part of nobody's race (see src/animals.js).
    this.animals = createAnimals(root, this.layout);
    // The ponds, which mirror the sky, ripple, and splash a cart that drives
    // into them, and the dirt shortcut that cuts a corner between two gates.
    this.water = built.water;
    this.shortcut = built.shortcut;
    // The club members who turn out to watch the racing: small groups beside
    // the gates, by each green and along the finish straight, waving their
    // pennants, turning to follow a cart as it comes near, jumping as it
    // passes and hopping back out of the way of one sliding at them (see
    // src/spectators.js). They are dressing only: hard to nothing and read by
    // nothing in the race.
    this.spectators = createCourseSpectators(root, this.layout, {
      gates: this.gates,
      shortcut: this.shortcut,
      field: built.field
    });
    // The sky, the sun, the fog, the course lamps along the path and the
    // gates' glow after dark, the rain and the snow all read from the roll
    // the race was given.
    this.env = createEnvironment(root, this.game.camera, {
      layout: this.layout,
      theme,
      gates: { postMat: this.gates.postMat, mats: this.gates.mats },
      // The storm's thunder rolls out of the race's own sound, so the pause
      // card and the finish take it with the rest of it (src/ambience.js).
      onThunder: (delay, strength) => this.ambience.thunder(delay, strength)
    });
    // The weather's wind in gusts (see src/wind.js): leaves and dust across
    // the fairway, the banners and flags rocking on their poles, the pond
    // ripples quickening, and a small sideways shove at speed.
    this.wind = createWind(root, this.layout, {
      flags: built.flags,
      gates: this.gates,
      camera: this.game.camera
    });
    // The snowflakes drift down the air and across the course on the race's
    // own wind, just as the leaves do.
    this.env.setWind(this.wind);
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
    // What the hardest knock of this frame was into: the crash reads it to tell
    // a tree hit from a boulder or a fence, for the challenge board, and to
    // know which tree's trunk to shake.
    this.crashHit = { kind: null, tree: -1 };
    this.pads = createBoostPads(this.layout);
    root.add(this.pads.group);
    this.batteries = createBatteries(this.layout);
    root.add(this.batteries.group);
    this.luck = createLuckBlocks(this.layout);
    root.add(this.luck.group);
    // The golden golf balls hidden around the course: five of them tucked
    // out of sight — behind a bunker, behind the clubhouse, under the trees
    // by a pond, out in the far rough. Driving through one chimes and flashes
    // gold, and it stays found on the device (see src/goldenBalls.js).
    this.goldenBalls = createGoldenBalls(this.layout, built, this.courseIndex);
    root.add(this.goldenBalls.group);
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
    // The slalom of traffic cones: two lines either side of a narrow run
    // between two checkpoints, kept clear of the ramps and the hazards.
    // Threading the run without touching a cone banks a style bonus and
    // lights the line up; clipping one knocks it tumbling and empties the
    // style meter (see update and reset).
    this.slalom = createSlalom(this.layout, this.gates, {
      luck: this.luck.blocks,
      ramps: this.ramps
    });
    root.add(this.slalom.group);
    this.lines = new SpeedLines();
    root.add(this.lines.group);
    // The slipstream: tucked in close behind a rival at speed, its wake lifts
    // the cart's top speed a little and pulls a swirl of air past it. A time
    // attack or a free drive has no rival to sit behind, so none forms.
    this.slip = new Slipstream();
    root.add(this.slip.group);
    this.dust = new DriftDust();
    root.add(this.dust.group);
    // The Smoke Puff: a thick cloud of white tyre smoke spills from the back
    // of the cart and rolls over the road behind it, thinning and fading on
    // its own. A rival driving into it backs off the throttle for a breath
    // and slows as if gently hit (see src/smoke.js, src/rivals.js).
    this.smoke = createSmokeCloud();
    root.add(this.smoke.group);
    // The leaves knocked out of a tree the cart crashes into: its trunk
    // shudders, its crown shakes, and the leaves come loose, flutter down on
    // the wind and lie on the grass (see src/leaves.js).
    this.leaves = new TreeLeaves(root, this.layout, built);
    // The splash a cart throws up as it drives into a pond: droplets flung
    // out round it and a foam ring growing over the water, drawn only, so
    // nothing in the race's physics sees them (see src/splash.js).
    this.splash = new WaterSplash();
    root.add(this.splash.group);
    // The puddles rain leaves in the low spots of the cart path: a cart
    // driven into one throws up a spray, is dragged a little to one side
    // for a breath and its tyres hiss as they come out (see src/puddles.js).
    this.puddles = createPuddles(this.layout, {
      weather: this.raceWeather.weather,
      ramps: this.ramps,
      pads: this.pads.pads,
      luck: this.luck.blocks
    });
    root.add(this.puddles.group);
    this.puddleDrag = 0;
    this.puddleHiss = 0;
    this.puddleIn = null;
    // The tyre marks the cart lays on the ground while it slides: drawn only,
    // so nothing in the race's physics sees them.
    this.skids = new SkidMarks();
    root.add(this.skids.group);
    // The tyre tracks in the snow: under a snowy sky the wheels press twin
    // ruts into the ground wherever the cart drives, and a fresh dusting goes
    // back over them at a restart. Every other weather lays none at all.
    this.snowTracks = this.raceWeather.weather === 'snow' ? new SnowTracks() : null;
    if (this.snowTracks) root.add(this.snowTracks.group);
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
    // The tree the cart is against right now, if any: a tree shakes once for
    // each touch, not frame after frame while the cart rests on its trunk.
    this.treeTouched = -1;

    this.state = { x: 0, z: 0, heading: 0, speed: 0 };
    this.steer = 0;
    this.shownKmh = -1;
    this.input = { steer: 0, gas: 0, brake: 0, wheelie: false };
    this.drive = new DriveInput();
    this.desired = new THREE.Vector3();
    this.lookAt = new THREE.Vector3();
    // Where the photo finish's camera drops to and looks at, carried on from
    // the chase view as the line is crossed.
    this.photoView = new THREE.Vector3();
    this.photoLook = new THREE.Vector3();
    // The first-person view's eye and upright, both in the cart's own space:
    // the eye is carried onto the cart's frame every frame, so the view rides
    // with it rather than trailing behind it.
    this.eye = new THREE.Vector3();
    this.eyeUp = new THREE.Vector3(0, 1, 0);

    this.boostEnergy = START_ENERGY;
    this.padTimer = 0;
    // The start off the grid: whether the throttle is down, whether it went
    // down early enough to jump the start, whether it caught the last red
    // lamp for a clean launch, and the timers the launch and the bog run on.
    this.startHold = false;
    this.startJumped = false;
    this.startArmed = false;
    this.startBoostTimer = 0;
    this.startBogTimer = 0;
    this.perfectFlashTimer = 0;
    this.flashPlaced = false;
    this.perfectAt = new THREE.Vector3();
    this.raceTime = 0;
    this.clockTimer = 0;
    this.raceStarted = false;
    this.finished = false;
    // How many laps the race runs, the lap it is on, the clock that lap
    // started at and the fastest lap so far: one lap runs the course once,
    // as it always has.
    this.laps = loadLaps();
    this.lap = 1;
    this.lapStart = 0;
    this.fastestLap = null;
    // The photo finish being held on the line: null until a finish within
    // half a second of a rival calls for one.
    this.photo = null;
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
    this.smokeTimer = 0;
    this.smokeAcc = 0;

    // Arcade driving feel: velocity split, suspension, body lean, jumps.
    this.vel = { x: 0, z: 0 };
    this.drifting = false;
    // Whether the cart drifts on every turn (always drift) or only while the
    // drift is held on F or the Drift button. G turns it on and off in the race,
    // and the start screen's switch sets it before one.
    this.driftAlways = loadDriftAlways();
    this.driftKey = false;
    this.driftButton = false;
    // Whether the lane assist is on: it steers the cart back into the lane
    // when it strays (see src/laneAssist.js). L turns it on and off in the
    // race, and the start screen's switch sets it before one.
    this.laneAssist = loadLaneAssist();
    this.bodyRoll = 0;
    this.bodyRollVel = 0;
    this.bodyPitch = 0;
    this.bodyPitchVel = 0;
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
    // on the grid, and neither does a free drive or a drift trial: there the
    // player's cart has the course to itself.
    this.opponents = this.timeAttack || this.freeDrive || this.driftTrial
      ? null
      : new Rivals(
        this.root,
        this.layout,
        this.difficulty,
        this.solid,
        (x, z) => this.groundAt(x, z),
        this.laps
      );
    this.rivals = this.opponents ? this.opponents.dots : [];
    // The marshal's cart on the shoulder behind the start line: it comes out
    // to a cart that is stuck or over on its side (src/safetyCar.js).
    this.safety = createSafetyCar(this.root, this.layout, {
      onRescue: (reason) => this.recoverCart(reason)
    });
    this.safetyTimer = 0;
    this.safetyCalled = false;
    // The greenkeeper out on its round of the green: a cart at work on the
    // course while the race goes on around it — no rival, no collider and no
    // place in the results.
    this.greenkeeper = createGreenkeeper(this.root, this.layout);
    // The ghost of this course's best run: the start screen's choice to show
    // it, and the line the fastest race on this course took, kept per course
    // so a ghost is only ever drawn over the ground it was driven on. The
    // ghost is only drawn, never raced, so nothing bumps into it and it is in
    // no results board. The recorder opens with the green light and stores the
    // line when this race is the fastest on its course. A time attack races
    // the ghost itself, so there it shows even with the choice turned off; a
    // free drive keeps no ghost, and a drift trial has no race clock for one
    // to chase, so neither reads nor shows one.
    this.ghostOn = !this.freeDrive && !this.driftTrial && (this.timeAttack || loadGhostOn());
    this.ghost = this.freeDrive || this.driftTrial ? null : loadGhost(this.courseIndex);
    this.ghostKart = null;
    this.ghostPos = { x: 0, z: 0, heading: 0 };
    this.ghostRecorder = null;
    // The replay keeps the race's last few seconds for the victory board to
    // play back: a free drive keeps no recorded line, so its recorder stays
    // null and its board has nothing to replay (see src/replay.js).
    this.replayRecorder = null;
    if (this.ghostOn && this.ghost) this.buildGhost();
    // The camera view the player last picked: V or the camera button steps
    // through the four of them (see src/cameraView.js). A first-person view
    // puts the eye where the driver sits, so the driver is hidden from it.
    this.cameraView = loadCameraView();
    this.applyCameraView();
    // Looking around with the mouse: the drag begins on the canvas and the
    // view swings round the cart by the look angles, kept as currents and
    // targets, so the view follows the mouse quickly while the button is
    // held and eases back behind the cart once it is let go.
    this.canvas = this.game.renderer.domElement;
    this.lookPointer = null;
    this.lookDragging = false;
    this.lookLastX = 0;
    this.lookLastY = 0;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.lookYawTarget = 0;
    this.lookPitchTarget = 0;
    this.resetCart();
    this.followCamera(0);
    this.raceClock = 0;

    this.minimap = new Minimap(this.layout, this);

    registerIcons([
      'rotate-ccw', 'car', 'x', 'home', 'zap', 'battery-charging', 'magnet',
      'rocket', 'snowflake', 'cloud', 'wind', 'chevrons-up', 'hand', 'map',
      'pause', 'video', 'volume-2', 'volume-x', 'eye', 'eye-off'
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
    // The drift trial's own readout: the style points the run has banked so
    // far, in the spot the race clock would stand in — the trial has none.
    this.trialText = addText('Trial score 0', {
      top: 'calc(env(safe-area-inset-top) + 44px)',
      left: '16px',
      fontSize: '20px',
      fontWeight: '800',
      color: '#ffd43b'
    });
    this.trialText.style.display = this.driftTrial ? 'block' : 'none';
    this.shownTrialScore = 0;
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
    // A drift trial has no race clock either: the timer, the best time and
    // the gap to it make way for the trial's own score readout, while the
    // gates stay on the screen to show how far round the course it is.
    if (this.driftTrial) {
      this.timeText.style.display = 'none';
      this.bestText.style.display = 'none';
      this.deltaText.style.display = 'none';
    }
    this.hintText = addText(
      hasTouchScreen()
        ? 'Steer with the stick · hold gas to go and brake to stop'
        : 'Arrow keys or WASD to drive · S to brake · Shift to boost · Space for a wheelie · G for drift mode · L for lane assist · H for the horn · E to use a power-up · M for the map · V for the camera · P to pause · R to restart · K to mute · B for the controls',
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
    // 'Perfect start!': the small word over the gantry when the throttle is
    // caught just as the last red lamp lights.
    this.perfectFlash = addText('Perfect start!', {
      top: '0',
      left: '0',
      transform: 'translate(-50%, -50%)',
      fontSize: '19px',
      fontWeight: '800',
      color: '#ffd43b',
      textShadow: '0 2px 12px rgba(4, 10, 18, 0.65)',
      whiteSpace: 'nowrap',
      pointerEvents: 'none'
    });
    this.perfectFlash.style.display = 'none';
    this.perfectFlashTimer = 0;
    // The photo finish: a white flash that pops off as the line is shot and
    // a caption showing the two times side by side. Both stay off the race
    // until a finish within half a second of a rival calls them up; the
    // caption takes no taps, as the results board behind it is coming.
    this.photoFlash = document.createElement('div');
    this.photoFlash.className = 'photo-flash';
    this.photoFlash.setAttribute('aria-hidden', 'true');
    this.photoFlash.style.display = 'none';
    document.getElementById('hud').appendChild(this.photoFlash);
    // The gold flash a golden golf ball throws off as it is found: a quick
    // golden blink over the course that fades away by itself.
    this.ballFlash = document.createElement('div');
    this.ballFlash.className = 'ball-flash';
    this.ballFlash.setAttribute('aria-hidden', 'true');
    this.ballFlash.style.display = 'none';
    document.getElementById('hud').appendChild(this.ballFlash);
    this.ballFlashTimer = 0;
    this.photoCard = document.createElement('div');
    this.photoCard.className = 'photo-finish';
    this.photoCard.setAttribute('role', 'status');
    this.photoCard.setAttribute('aria-live', 'assertive');
    this.photoCard.style.pointerEvents = 'none';
    const photoTitle = document.createElement('div');
    photoTitle.className = 'photo-finish-title';
    photoTitle.textContent = 'PHOTO FINISH';
    const photoTimes = document.createElement('div');
    photoTimes.className = 'photo-finish-times';
    const photoBlock = (name, extra = '') => {
      const block = document.createElement('div');
      block.className = `photo-finish-time${extra}`;
      const who = document.createElement('span');
      who.className = 'photo-finish-name';
      who.textContent = name;
      const clock = document.createElement('span');
      clock.className = 'photo-finish-clock';
      block.append(who, clock);
      photoTimes.appendChild(block);
      return { who, clock };
    };
    this.photoMineClock = photoBlock('You', ' is-mine').clock;
    const photoTheirs = photoBlock('Rival');
    this.photoTheirsName = photoTheirs.who;
    this.photoTheirsClock = photoTheirs.clock;
    this.photoCard.append(photoTitle, photoTimes);
    this.photoCard.style.display = 'none';
    document.getElementById('hud').appendChild(this.photoCard);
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
      // The Drift button: a thumb holds it while the drift is set to hold
      // (see src/driftMode.js); with always drift on the cart slides on every
      // turn anyway and the button stays out of the way.
      this.driftButtonEl = addButton({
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
      this.syncDriftButton();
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

    // The tutorial's card and the pointer over the cart: built only for the
    // guided first run, and made before the pause card so the pause card
    // covers them while the run is held.
    this.tutCard = null;
    if (this.tutorialMode) {
      this.tutCard = new TutorialCard({ onSkip: () => this.skipTutorial() });
    }

    // The pause card, over everything else the race puts on the screen: on a
    // touch screen the pause button is behind it, so the card is the only thing
    // a thumb can reach.
    this.pauseMenu = new PauseMenu({
      onResume: () => this.resumeRace(),
      onRestart: () => this.restart(),
      onQuit: () => this.goHome()
    });

    this.onKey = (event) => {
      // Shift is the boost's and F the drift's when the drift is set to
      // hold; both are held down, and a key held over the pause card belongs
      // to the card, not to the race.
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
      if (event.code === 'KeyG') {
        event.preventDefault();
        // Turns always drift on and off, in the race as it runs.
        if (!event.repeat && !this.paused) this.toggleDriftMode();
      }
      if (event.code === 'KeyL') {
        event.preventDefault();
        // Turns the lane assist on and off, in the race as it runs.
        if (!event.repeat && !this.paused) this.toggleLaneAssist();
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
      // In the tutorial Escape leaves it at any point, from the cut or the
      // lessons: the Skip button and this do the same.
      if (this.tutorialMode && event.code === 'Escape') {
        event.preventDefault();
        this.skipTutorial();
        return;
      }
      // Space or Enter skips the cut scene: the shots go at once, the
      // camera snaps to the start view and the lights count the grid in.
      if (this.cut.playing && (event.code === 'Space' || event.code === 'Enter')) {
        event.preventDefault();
        this.skipCut();
        return;
      }
      if (event.code === 'KeyR') this.restart();
      else if (event.code === 'KeyE') this.useItem();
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
      if (this.lookDragging) this.endLook();
    };
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    // Look around with the mouse: hold the left button down over the course
    // and drag to swing the camera round the cart; letting go eases it back
    // behind the cart. Only a mouse takes this — a finger has the stick and
    // the pedals — and only once the race has started, so the start-line
    // shot and the pause card are left as they are.
    this.onLookDown = (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      if (!this.raceStarted || this.paused || this.finished) return;
      this.lookDragging = true;
      this.lookPointer = event.pointerId;
      this.lookLastX = event.clientX;
      this.lookLastY = event.clientY;
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch {
        // No capture to take: the listeners on the window still hear it.
      }
      this.canvas.style.cursor = 'grabbing';
      event.preventDefault();
    };
    this.onLookMove = (event) => {
      if (!this.lookDragging || event.pointerId !== this.lookPointer) return;
      const dx = event.clientX - this.lookLastX;
      const dy = event.clientY - this.lookLastY;
      this.lookLastX = event.clientX;
      this.lookLastY = event.clientY;
      this.lookYawTarget = clamp(
        this.lookYawTarget + dx * LOOK_YAW_SPEED, -LOOK_YAW_MAX, LOOK_YAW_MAX
      );
      this.lookPitchTarget = clamp(
        this.lookPitchTarget + dy * LOOK_PITCH_SPEED, -LOOK_PITCH_UP, LOOK_PITCH_DOWN
      );
    };
    this.onLookUp = (event) => {
      if (!this.lookDragging) return;
      if (event.pointerId !== undefined && event.pointerId !== this.lookPointer) return;
      this.endLook();
    };
    this.canvas.addEventListener('pointerdown', this.onLookDown);
    window.addEventListener('pointermove', this.onLookMove);
    window.addEventListener('pointerup', this.onLookUp);
    window.addEventListener('pointercancel', this.onLookUp);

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

    // The cut scene before the race: a few shots over the course — the
    // sweep in from high over the hills, the line-up on the grid and the
    // settle behind the cart where the start lights are counted in — with
    // letterbox bars and a title card. Space, Enter or a tap on the picture
    // skips it. It is put over the rest of the HUD, so the race's own
    // readouts wait under its picture.
    this.cut = createCutScene({
      layout: this.layout,
      grid: startGrid(this.layout),
      onSkip: () => this.skipCut()
    });
    this.cutLens = 0;
    this.startCut();
  }

  update(dt) {
    // The photo finish holds the race on the line for a beat before the
    // results board comes up: the clock and the carts stay where they
    // crossed, and nothing of the race moves on until the board is shown.
    // A pause card pauses the beat too.
    if (this.photo) {
      if (!this.paused) this.updatePhotoFinish(dt);
      return;
    }
    if (this.finished) return;
    // Paused: the frame stops on this line, so the cart, the rivals, the
    // clock, the weather, the water, the birds and the sound all hold where
    // they are, and the race clock does not count the time on the card.
    if (this.paused) return;
    this.env.update(dt);
    // The lighthouse after dusk: its lamp's beam sweeps across the cliff and
    // out to sea, and now and then its foghorn sounds in the sea haze.
    if (this.lighthouse && this.lighthouse.update(dt, this.env.darkness, this.env.mist)) {
      this.ambience.foghorn();
    }
    this.wind.update(dt, this.env, this.game.camera);
    if (this.wind.gustStarted && Math.abs(this.state.speed) > GUST_WHOOSH_SPEED) {
      whoosh(0.1 + 0.06 * Math.min(1, this.wind.strength), 0.8);
    }
    // On a windy day a stronger gust whooshes past as it hits, rolling or not.
    if (this.wind.surgeStarted && this.raceStarted) whoosh(0.22, 0.9);
    this.raceClock += dt;
    updateCheckpointGlow(this.gates, this.passed, this.raceClock, this.env.darkness);
    // The cut scene before the race: its shots move the camera over the
    // course while the start lights and the chase camera wait for it. Once
    // the last shot has run its time, or Space, Enter or a tap on the
    // picture has skipped it, the lights count the grid in and the chase
    // takes over, exactly as they do without the cut.
    if (this.cut.playing) this.cut.update(dt, this.game.camera);
    if (!this.cut.playing) this.updateStartLights(dt);
    // The cut put every driver in their seat as it went: once it is over
    // or skipped, the chosen view decides again whether the player's own
    // driver shows.
    if (this.cutShown && !this.cut.playing) {
      this.cutShown = false;
      this.applyCameraView();
    }
    // The wider lens over a shot eases to and from it, so the lens opens as
    // the shot comes and settles back as it goes.
    this.cutLens += (this.cut.lens - this.cutLens) * (1 - Math.exp(-dt * 5));

    // The water: the ripples drift across every pond, and each one takes the
    // light of the sky it is mirroring, so it goes copper at sunset and black
    // after dark.
    this.water.update(dt, this.env, this.wind.strength);
    const input = this.drive.read(this.input);
    // What the driver themselves asked of the wheel, before Easy's steering
    // assist lends a hand, so the tutorial counts a real hand on the wheel.
    const rawSteer = input.steer;
    // The on-screen gas and brake pedals ask for exactly what W and S ask
    // for, so the touch controls and the keys share one set of intentions.
    if (this.gasButton) input.gas = 1;
    if (this.brakeButton) input.brake = 1;
    // The throttle the driver is holding while the grid waits: it is dead
    // until the lights go green, but when it went down decides the start.
    const holdingGas = input.gas > 0.2;
    // Until the lights turn green the throttle is dead: a player who revs on
    // the grid does not move, and neither the brake, the drift nor the
    // wheelie button has any hold on the cart.
    if (!this.raceStarted) {
      input.gas = 0;
      input.brake = 0;
      input.wheelie = false;
      if (!this.cut.playing && !this.startLightsDone) this.trackStartThrottle(holdingGas);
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
      input.wheelie = false;
    }
    // The brake lights come on while the brake is held — the key, the pedal
    // or the button — and go out as it is let go.
    this.env.setBrakeLit(input.brake > 0.2);

    // The hand on the wheel: the lane assist when it is turned on, and Easy's
    // steering assist when it is not, while every level takes its lock at its
    // own pace — softer and slower on Easy, straight to the driver's hands on
    // Pro.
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
    // The perfect start's burst and a jumped start's bog run down on their
    // own timers.
    if (this.startBoostTimer > 0) this.startBoostTimer = Math.max(0, this.startBoostTimer - dt);
    if (this.startBogTimer > 0) this.startBogTimer = Math.max(0, this.startBogTimer - dt);
    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - dt);
    // The horn's cooldown and its shake run down, and the birds on the wing
    // fly on across the course.
    if (this.hornCooldown > 0) this.hornCooldown = Math.max(0, this.hornCooldown - dt);
    if (this.hornShake > 0) this.hornShake = Math.max(0, this.hornShake - dt);
    // The tyres' hiss as they come out of a puddle runs down.
    if (this.puddleHiss > 0) this.puddleHiss = Math.max(0, this.puddleHiss - dt);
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
    // The golden golf balls hidden around the course: driving through one
    // picks it up — it chimes and flashes gold, and stays found.
    const ball = this.goldenBalls.update(dt, s);
    if (ball >= 0) this.foundBall();
    if (this.ballFlashTimer > 0) {
      this.ballFlashTimer = Math.max(0, this.ballFlashTimer - dt);
      if (this.ballFlashTimer === 0) {
        this.ballFlash.style.display = 'none';
      } else {
        const k = this.ballFlashTimer / BALL_FLASH_TIME;
        this.ballFlash.style.opacity = String(0.7 * k * k);
      }
    }

    // The slipstream: tucked in close behind a rival at speed for a breath,
    // the wake curls into a slipstream that lifts the cart's top speed a
    // little for as long as it stays tucked in. A time attack or a free
    // drive has no rival to sit behind, so none forms.
    this.slip.update(dt, {
      x: s.x,
      z: s.z,
      y: this.kart.group.position.y,
      heading: s.heading,
      speed: s.speed
    }, this.opponents ? this.opponents.racers : null, this.boostEnergy);
    // While the slipstream holds, the wake also charges the boost meter: it
    // fills slowly, up to a full meter, and stops at once as the cart pulls
    // out or drops away. A time attack or free drive has no rival to sit
    // behind, so the meter charges nothing there.
    if (this.raceStarted && this.slip.active) {
      this.boostEnergy = Math.min(1, this.boostEnergy + SLIP_CHARGE * dt);
    }

    // Gas pushes, brake slows and then reverses, and the ground drags. The
    // top speed is the chosen level's — Easy 10, Standard 12, Pro 14.5 m/s —
    // raised by the share the gear set bought in the clubhouse adds, and the
    // lightweight frame sharpens the push of the gas the same way.
    let accel = input.gas * ACCEL * this.tuning.accel * this.bog - s.speed * DRAG;
    // Over on its side the cart slides to a stop: its wheels are in the air
    // and no throttle reaches the ground.
    if (tipped) accel -= s.speed * 5;
    let cap = this.difficulty.maxSpeed * this.tuning.topSpeed * this.garage.topSpeed;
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
    // The slipstream nudges the cart along and lifts its top speed a little
    // for as long as it stays tucked in behind a rival.
    accel += this.slip.nudge;
    cap += this.slip.lift;
    // A clean launch off the grid pushes the cart off the line for a breath,
    // while a jumped start bogs it down for a moment instead.
    if (this.startBoostTimer > 0) {
      accel += PERFECT_START_ACCEL;
      cap += PERFECT_START_EXTRA;
    }
    if (this.startBogTimer > 0) {
      accel *= START_BOG_ACCEL;
      cap *= START_BOG_CAP;
    }
    // The brake bites as the weather's own grip lets it: on the snow's
    // slushy grass a cart takes a little longer to stop than on a dry track.
    if (input.brake > 0) {
      accel -= input.brake * (s.speed > 0.5 ? BRAKE * this.env.brake : REVERSE_ACCEL);
    }
    // With always drift on (the default) the cart drifts every time it is
    // steered at speed; with it off the drift is held on F or the Drift
    // button. Straightening up lets it settle either way.
    const canDrift = Math.abs(s.speed) >= DRIFT_MIN_SPEED && !this.airborne;
    const wantsDrift = this.driftAlways || input.drift || this.driftKey || this.driftButton;
    if (canDrift && wantsDrift && this.drifting) accel *= DRIFT_ACCEL_CUT;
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
    this.drifting = canDrift && wantsDrift && Math.abs(this.steer) > DRIFT_STEER_MIN;

    // Steering needs the cart rolling, and reverses with it. Wet grass costs
    // some grip, so the cart corners a little wider in the rain, and the wet
    // grass gives way under its tyres, so it slides wider through every
    // corner. While drifting the rear slides out: gentler grip, snappier yaw,
    // and the velocity lags behind the heading, which is the slide itself.
    // The dirt shortcut between two gates is narrow and loose under the
    // wheels, so it takes a share of the grip in exchange for its shorter way
    // round the corner.
    const onShortcut = Boolean(this.shortcut) && this.shortcut.contains(s.x, s.z);
    // How wet the ground is: 0 on a dry track and 1 in the rain, read from
    // the weather's own grip, so the rain's slip follows the rain's grip.
    const wet = clamp((1 - this.env.grip) / WET_GRIP, 0, 1);
    const grip = smoothstep(0, 4, Math.abs(s.speed)) * this.env.grip * this.bog
      * this.garage.grip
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
      // input and speed, so the cart travels sideways of its nose — and a
      // little further on the rain's wet grass.
      const k = 1 - Math.exp(-DRIFT_SLIP_RATE * dt);
      vR += (this.steer * Math.abs(vF) * (DRIFT_SLIP * this.garage.drift + WET_SLIP_GAIN * wet) - vR) * k;
    } else {
      // The tyres hold the cart's line on a dry track, so the slip a turn
      // leaves drains away in a moment; on the rain's wet grass they hold it
      // less, so it drains slower and the cart slides wider through a corner.
      const k = 1 - Math.exp(-SLIP_GRIP * (1 - WET_SLIP_GRIP * wet) * dt);
      vR += (0 - vR) * k;
    }
    // A gust leans on the cart a little sideways while it is rolling at
    // speed: a shove across its path that can be felt and never steers the
    // race off the course. On a windy day that steady lean is kept light —
    // the stronger gusts shove the cart directly below instead.
    const gustSide = this.wind.dirX * rx + this.wind.dirZ * rz;
    const gustSpeed = smoothstep(2, 6, Math.abs(s.speed));
    const lean = this.wind.windy ? this.wind.strength * GUST_LEAN_SLIP : this.wind.strength;
    vR += gustSide * lean * gustSpeed * GUST_PUSH * dt;
    // The forward component follows the new speed; the cart then travels
    // along its own velocity, which lags the nose while it slides.
    const newF = s.speed;
    this.vel.x = fx * newF + rx * vR;
    this.vel.z = fz * newF + rz * vR;
    // Where the cart was before this frame's travel: what it actually covers
    // is what tells a cart held still against a trunk from one driving on.
    const stepX = s.x;
    const stepZ = s.z;
    // A cart just driven into a puddle is pulled a little to one side for a
    // breath as well: the water's own drag is added across the way it is
    // travelling, and dies away on its own short clock.
    // On a windy day a stronger gust shoves the cart a pace sideways across
    // the grass: a nudge on where it travels that leaves its speed and
    // heading alone — never a crash and never a stop.
    const surge = this.raceStarted && this.wind.windy ? this.wind.surge : 0;
    const shoveX = this.wind.dirX * surge * GUST_SHOVE_SPEED * dt;
    const shoveZ = this.wind.dirZ * surge * GUST_SHOVE_SPEED * dt;
    s.x = clamp(
      s.x + (this.vel.x + rx * this.puddleDrag) * dt + shoveX,
      -this.layout.bounds.x,
      this.layout.bounds.x
    );
    s.z = clamp(
      s.z + (this.vel.z + rz * this.puddleDrag) * dt + shoveZ,
      -this.layout.bounds.z,
      this.layout.bounds.z
    );

    // Driving into a trunk, a boulder or the fence pushes the cart back out
    // (src/course/collision.js); the level decides what the knock costs, and
    // the cart is drawn at the spot it was left at.
    const knock = resolveCollisions(s, this.vel, this.colliders, CART_RADIUS, this.crashHit);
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
    const covered = Math.hypot(s.x - stepX, s.z - stepZ);
    this.actualSpeed = covered / Math.max(dt, 0.0001);
    // The club's big numbers for this course are read as the race goes: the
    // top speed reached, the drift being slid and the slipstream being held
    // are written down the moment one of them beats the course's own.
    this.trackBigNumbers(dt, s, covered);
    // The wildlife guide reads the same place: driving close to a duck on a
    // pond, a goose, a sheep, a butterfly, a buzzard overhead or a tree the
    // birds roost in ticks that creature off for this course on the device.
    this.trackWildlife(dt, s);
    this.updateJump(dt, s, prevSpeed);
    // The wheelie: holding Space rears the nose up, and a hold taken too
    // far goes over as any tip does.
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
    // last gate of the last lap hands over to the victory screen, which
    // replaces this race. No gate counts before the green, so the splits
    // wait for it too, and in a free drive none of them counts at all: the
    // gates still stand, but the cart drives under them without a tally and
    // the run never finishes.
    if (this.raceStarted && (!this.freeDrive || this.tutorialMode)) this.checkGates();
    if (this.tutorialMode) this.updateTutorial(dt, input, boosting, rawSteer);
    if (this.finished) return;
    // The dirt track rumbles under the wheels, and a pond splashes as the
    // cart drives into it.
    this.updateShortcut(dt, onShortcut);
    this.checkWater(s);
    // The puddles rain leaves in the low spots of the path: a cart driven
    // into one throws up a spray, is dragged a little to one side for a
    // breath and its tyres hiss as they come out (see src/puddles.js).
    this.checkPuddles(s, dt);
    // The slalom of cones: threading its run without touching a cone
    // banks a style bonus and lights the line up; clipping one knocks it
    // tumbling and empties the style meter as any hit does.
    const slalom = this.slalom.update(dt, s);
    if (slalom) {
      if (slalom.hit) {
        this.breakStyle();
        haptic('jolt');
        this.suspVy -= 0.22;
      }
      if (slalom.threaded) {
        this.bankStyle();
        haptic('luck');
      }
    }

    // Front-wheel lock narrows as speed rises, so steering stays crisp at
    // walking pace and steady at full tilt.
    const lockT = smoothstep(0, STEER_RANGE, Math.abs(s.speed));
    const wheelAngle = this.steer * (STEER_MAX_LOW + (STEER_MAX_HIGH - STEER_MAX_LOW) * lockT);
    for (const pivot of this.kart.frontPivots) pivot.rotation.y = -wheelAngle;
    for (const spin of this.kart.spins) spin.rotation.x += (s.speed * dt) / CART_WHEEL_RADIUS;
    this.kart.steeringWheel.rotation.z = -this.steer * 1.2;

    this.updateArcadeFeel(dt, input, s, speedDelta, vR);
    this.dust.update(dt);
    // The Smoke Puff: while it spills, tyre smoke pours off the back of the
    // cart, and the cloud already laid drifts and thins over the road.
    this.updateSmoke(dt, s);
    // The trees still shaking after a knock and the leaves they threw off,
    // drifting down on the wind onto the grass, and on a windy day the woods
    // about the camera swaying in the wind.
    this.leaves.update(dt, this.wind, this.game.camera.position);
    // The puddles pool or drain with the weather and mirror the sky above
    // them, and the splash's droplets fly out across the pond and fall back
    // as the foam rings grow out and fade.
    this.puddles.update(dt, this.env);
    this.splash.update(dt);
    this.emitDriftDust(dt, s);
    // The tyre marks: the rear wheels lay them down while the cart slides,
    // and the ones already on the ground fade away.
    this.emitSkids(input, s);
    this.skids.update(dt);
    // The snow ruts: under snow the wheels press their tracks into the ground
    // wherever the cart drives, and the ruts behind it fade slowly away.
    if (this.snowTracks) {
      this.emitSnowTracks(s);
      this.snowTracks.update(dt);
    }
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
    // The chase camera waits under the cut scene's shots, and takes over
    // once they are over — the cut settles the camera exactly where the
    // start view holds it, so the chase picks up from the same spot.
    if (!this.cut.playing) this.followCamera(dt);
    // The golfers: each one runs from the cart as it comes near, and one the
    // cart rolls into is thrown off its feet. The cart feels that knock.
    for (const golfer of this.golfers) {
      const struck = golfer.update(dt, s, this.layout);
      if (struck) this.hitGolfer(struck);
    }
    // The spectators beside the gates, the greens and the finish straight:
    // they turn to follow a cart as it comes near, wave their pennants and
    // jump as it passes, and hop back out of the way of one sliding at them.
    this.spectators.update(dt, s, this.vel, this.opponents ? this.opponents.racers : null);
    // The geese: a goose waddles out of the cart's way, the whole flock
    // lifts off as the cart charges in, and one run into bursts its feathers.
    const goose = this.geese.update(dt, s);
    if (goose) this.hitGoose();
    // The sheep: scared of the cart, running from it when it comes near and
    // thrown off their feet when it runs into them; otherwise grazing the
    // field beside the path or wandering onto the road by their own clock.
    const sheep = this.sheep.update(dt, s);
    if (sheep) this.hitSheep(sheep);
    // The ducks, the butterflies and the buzzards: the course going about
    // its day around the race, startled only by the cart coming near.
    this.wildlife.update(dt, s);
    // The rabbits bolting from the cart, the herons lifting off their ponds
    // and the pheasants bursting up out of the grass.
    this.animals.update(dt, s);
    // The greenkeeper: the mower cart on its round of the green, riding
    // round the fringe at a walking pace with the race going on about it.
    this.greenkeeper.update(dt);
    // The rivals drive after the player, so their rubber-banding reads where
    // the player is now. A time attack has no rivals to drive.
    if (this.opponents) {
      // A stronger gust on a windy day shoves every rival a pace sideways
      // across the grass, the same nudge the player's own cart takes.
      if (this.raceStarted) this.opponents.gust(dt, this.wind);
      // A rival driving into the Smoke Puff's cloud backs off the throttle
      // for a breath and slows as if gently hit, never stopping.
      this.opponents.smoke(dt, this.smoke);
      const passes = this.opponents.update(dt, s, this.raceStarted, this.raceTime);
      // A clean pass: the player drawing level with a rival from behind and
      // pulling ahead of them without touching banks a style bonus into the
      // score and flashes the style meter gold. A pass that nudged the
      // rival pays nothing, and a restart clears every pass.
      for (let i = 0; i < passes; i++) {
        this.bankStyle();
        haptic('luck');
      }
    }
    // The replay keeps this frame of the race — the player's cart, the rivals
    // and the ghost line at the race clock — for the victory board to play
    // the finish back (see src/replay.js). A free drive keeps no line.
    if (this.raceStarted && this.replayRecorder) {
      this.replayRecorder.sample(
        this.raceTime,
        s,
        this.opponents ? this.opponents.racers : null,
        this.ghostOn && this.ghost ? this.ghost.line : null
      );
    }
    // The safety car: it is called when the cart is over on its side, or held
    // still with the throttle down for too long, and it drives itself out.
    this.updateSafety(dt, s, input);
    this.updateProgress();
    this.updateSpeedReadout();
    if (this.driftTrial) this.updateTrialReadout();
    // The clock is written to the screen at thirty frames a second: its
    // hundredths change every frame, and touching the page's text sixty times
    // a second for a difference the eye cannot see is work the race does not
    // need.
    this.clockTimer -= dt;
    if (this.clockTimer <= 0) {
      this.clockTimer = 0.033;
      this.updateClockReadout();
    }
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
    const fov = this.baseFov + this.fovKick + this.viewFov + this.cutLens;
    if (Math.abs(fov - this.game.camera.fov) > 0.05) {
      this.game.camera.fov = fov;
      this.game.camera.updateProjectionMatrix();
    }
    // The course's own sound: the motor hum follows the speed up, while the
    // wind and the birdsong carry on over the fairways.
    this.ambience.update(
      dt,
      clamp(Math.abs(s.speed) / this.difficulty.maxSpeed, 0, 1),
      this.wind.strength,
      this.electric
    );
    // The music brightens with the boost, so a burst is heard as well as felt.
    const excited = boosting || this.padTimer > 0 || this.turboTimer > 0 ? 1 : 0;
    this.music.update(dt, excited);
    this.meter.set(this.boostEnergy);
    this.updatePerfectFlash(dt);
  }

  resize(width, height) {
    // A narrow panel gets a wider lens, so the cart and the road ahead still fit.
    this.baseFov = width < height ? 72 : 60;
    this.game.camera.fov = this.baseFov + this.fovKick + this.viewFov + this.cutLens;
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

  /// Lets go of the mouse's look-around: the drag ends and the camera eases
  /// back behind the cart from wherever it was swung to.
  endLook() {
    this.lookDragging = false;
    this.lookPointer = null;
    this.lookYawTarget = 0;
    this.lookPitchTarget = 0;
    if (this.canvas) this.canvas.style.cursor = '';
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('pointerdown', this.onLookDown);
    window.removeEventListener('pointermove', this.onLookMove);
    window.removeEventListener('pointerup', this.onLookUp);
    window.removeEventListener('pointercancel', this.onLookUp);
    this.canvas.style.cursor = '';
    window.removeEventListener('keydown', this.onFirstInput);
    window.removeEventListener('pointerdown', this.onFirstInput);
    stopSkid();
    this.ambience.stop();
    // The music is the whole game's one player and goes on with the next
    // screen rather than stopping with the race.
    // The camera goes back upright for the screens after the race: the
    // first-person view leans it with the cart's body.
    this.game.camera.up.set(0, 1, 0);
    this.drive.dispose();
    this.env.dispose();
    this.pauseMenu.dispose();
    this.cut.dispose();
    this.minimap.dispose();
    this.birds.dispose();
    this.geese.dispose();
    this.sheep.dispose();
    this.wildlife.dispose();
    this.animals.dispose();
    this.slip.dispose();
    this.leaves.dispose();
    this.goldenBalls.dispose();
    if (this.tutCard) this.tutCard.dispose();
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
    // Whether the cart is electric: the Tesla and the Lynk & Co are, so
    // their motor is a quiet, smooth whine rather than an engine's rumble.
    this.electric = Boolean(skin.electric);
    // The liveries the clubhouse has sold ride on the cart's paint in every
    // race, championship and free drive.
    this.kart = createGolfCart(skin, ownedLiveryIds());
    // The driver is kept, so the first-person view can hide the head it sits
    // at: the camera is where the driver is, and the head would fill it.
    // They sit on the cart's body, so they ride on its springs with it.
    this.driver = createMonkey(monkeyById(this.monkeyId));
    (this.kart.parts ?? this.kart.group).add(this.driver);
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
    const kart = createGolfCart(skinById(this.ghost.skinId ?? this.skinId), ownedLiveryIds());
    (kart.parts ?? kart.group).add(createMonkey(monkeyById(this.ghost.monkeyId ?? this.monkeyId)));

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
    this.boostKey = false;
    this.boostButton = false;
    this.gasButton = false;
    this.brakeButton = false;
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

  /// Back to the home screen.
  goHome() {
    this.leavePause();
    this.game.start(StartScene);
  }

  restart() {
    // A restart from the pause card starts a fresh race: the card goes and
    // the race runs again before the cart goes back to the grid.
    this.leavePause();
    this.driftKey = false;
    this.driftButton = false;
    this.resetCart();
    // The rivals go back to their places on the grid with the player. The
    // line recorded so far goes with the old race, and the ghost waits out
    // of sight until the race opens again.
    if (this.opponents) this.opponents.reset();
    this.ghostRecorder = null;
    // The line the replay was keeping goes with the old race too: a fresh
    // race opens a fresh recorder with its green light.
    this.replayRecorder = null;
    if (this.ghostKart) this.ghostKart.visible = false;
    this.showIntro();
    this.followCamera(0);
    this.updateProgress();
    this.boostEnergy = START_ENERGY;
    this.padTimer = 0;
    this.crashCooldown = 0;
    this.treeTouched = -1;
    this.hornCooldown = 0;
    this.hornShake = 0;
    this.bog = 1;
    this.raceTime = 0;
    this.clockTimer = 0;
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
    this.slalom.reset();
    this.item = null;
    this.turboTimer = 0;
    this.magnetTimer = 0;
    this.hopTimer = 0;
    this.hopY = 0;
    this.hopVy = 0;
    this.itemBannerTimer = 0;
    this.smokeTimer = 0;
    this.smokeAcc = 0;
    this.refreshItemHud();
    // Arcade feel resets with the cart.
    this.vel.x = 0;
    this.vel.z = 0;
    this.drifting = false;
    this.wasDrifting = false;
    this.bodyRoll = 0;
    this.bodyRollVel = 0;
    this.bodyPitch = 0;
    this.bodyPitchVel = 0;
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
    // The last race's smoke thins away with the dust.
    this.smoke.reset();
    // The trees settle back as they were and the leaves of the last race go
    // with the dust.
    this.leaves.reset();
    // The last race's splash goes with the cart, so the pond it is driven
    // back into throws its own splash up from nothing.
    this.splash.reset();
    // A restart leaves the puddles freshly pooled in the rain, full to
    // their shores again, or drained away on any other weather.
    this.puddles.reset(this.raceWeather.weather === 'rain');
    // The tyre marks of the last race go with the cart, so a fresh race lays
    // its own tracks from nothing.
    this.skids.reset();
    // A fresh dusting of snow goes back over the ruts of the last race too.
    if (this.snowTracks) this.snowTracks.reset();
    // The geese are back on their grazing spots, settled on the grass, and
    // the sheep are back in the field beside the path.
    this.geese.reset();
    this.sheep.reset();
    this.wildlife.reset();
    this.animals.reset();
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
    // A fresh race has its cut scene again: the camera is put at the start
    // view and the shots sweep over the course once more.
    this.startCut();
  }

  resetCart() {
    // The brake lights go out with the last race.
    if (this.env) this.env.setBrakeLit(false);
    // A tutorial restart goes back to its first lesson with the cart.
    if (this.tutorialMode) this.resetTutorial();
    // A fresh race starts looking straight down the course, any look-around
    // from the last one let go of.
    if (this.lookDragging) this.endLook();
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.lookYawTarget = 0;
    this.lookPitchTarget = 0;
    // The front place on the grid: the player lines up beside and ahead of
    // the three rivals (see src/rivals.js).
    const place = startGrid(this.layout)[0];
    this.state = { x: place.x, z: place.z, heading: place.heading, speed: 0 };
    this.steer = 0;
    this.passed = 0;
    this.lastGate = -1;
    this.lastAlong = 0;
    // A fresh race starts on its first lap, with no lap time in hand.
    this.lap = 1;
    this.lapStart = 0;
    this.fastestLap = null;
    this.vel.x = 0;
    this.vel.z = 0;
    this.drifting = false;
    this.wasDrifting = false;
    this.bodyRoll = 0;
    this.bodyRollVel = 0;
    this.bodyPitch = 0;
    this.bodyPitchVel = 0;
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
    // The puddle's pull and hiss go with the old race, and the cart starts
    // the fresh one out of the water.
    this.puddleDrag = 0;
    this.puddleHiss = 0;
    this.puddleIn = null;
    // The slipstream goes with the old race too: the next starts untucked
    // and its breath from the beginning.
    this.slip.reset();
    // The drift and the slipstream this race is in the middle of start again
    // from nothing; the course's big numbers stay as they stand on the device.
    this.driftRun = 0;
    this.slipRun = 0;
    this.rampFromX = 0;
    this.rampFromZ = 0;
    // The wildlife guide's sightings stay as they stand on the device; the
    // next look at the course's creatures starts afresh.
    this.sightTimer = 0;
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
    // The start off the grid goes back to nothing: a fresh go at the lamps
    // with no launch earned and no jumped start carried over.
    this.startHold = false;
    this.startJumped = false;
    this.startArmed = false;
    this.startBoostTimer = 0;
    this.startBogTimer = 0;
    this.perfectFlashTimer = 0;
    this.flashPlaced = false;
    if (this.perfectFlash) {
      this.perfectFlash.style.display = 'none';
      this.perfectFlash.style.opacity = '0';
    }
    // The photo finish goes with the last race: its card and its flash away.
    this.photo = null;
    if (this.photoFlash) this.photoFlash.style.display = 'none';
    if (this.photoCard) this.photoCard.style.display = 'none';
    // The golden ball's gold flash goes with it too. The balls themselves
    // stay as they are: one already found is not set out again.
    this.ballFlashTimer = 0;
    if (this.ballFlash) this.ballFlash.style.display = 'none';
    this.placeCart();
  }

  /// The hand on the wheel: with the lane assist turned on it is the lane
  /// assist that lends it, whatever the level (see applyLaneAssist). Off, it is
  /// Easy's steering assist — with the wheel left alone the cart steers itself
  /// towards the next gate, so a missed turn there is forgiving. A hand on the
  /// wheel always wins — assist only fills in the part of the turn the driver
  /// leaves, and never on Standard or Pro without the lane assist, where its
  /// setting is zero.
  applyAssist(input, s) {
    if (this.laneAssist) {
      this.applyLaneAssist(input, s);
      return;
    }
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

  /// The lane assist: steers back towards the middle of the path ahead when
  /// the cart strays towards the lane's edge or its nose points off the way
  /// the path runs, keeping it in the lane rather than out in the rough. The
  /// driver's own steering always wins — it only fills in the room the wheel
  /// leaves — and it stays off in the air, where steering is a trick, and
  /// across the dirt shortcut, which leaves the lane on purpose.
  applyLaneAssist(input, s) {
    const room = 1 - Math.abs(input.steer);
    if (room <= 0.01) return;
    if (this.airborne) return;
    if (s.speed < 1) return;
    if (this.passed >= CHECKPOINT_COUNT) return;
    if (this.shortcut && this.shortcut.contains(s.x, s.z)) return;
    const layout = this.layout;
    const near = layout.nearest(s.x, s.z);
    const p = layout.points[near.index];
    const n = layout.normals[near.index];
    // How far across the lane the cart is: 0 on the centre line, 1 at its edge.
    const across = ((s.x - p.x) * n.x + (s.z - p.z) * n.z) / TRACK_HALF_WIDTH;
    // The point on the path ahead to aim at, further along the faster it
    // rolls: the bend between here and there is already read into where it is.
    const count = layout.count;
    const ahead = ((near.index + (LANE_LOOKAHEAD_BASE + s.speed * LANE_LOOKAHEAD_SPEED) / this.pathSampleMetres) % count + count) % count;
    const i = Math.floor(ahead) % count;
    const j = (i + 1) % count;
    const f = ahead - Math.floor(ahead);
    const a = layout.points[i];
    const b = layout.points[j];
    const targetX = a.x + (b.x - a.x) * f;
    const targetZ = a.z + (b.z - a.z) * f;
    const delta = angleDelta(Math.atan2(targetX - s.x, targetZ - s.z), s.heading);
    const wanted = clamp(-delta * 1.8, -0.85, 0.85);
    // How much of a hand to lend: none in the middle of the lane with the nose
    // down its way, all of it at the lane's edge or pointing away from it.
    const lend = Math.max(
      smoothstep(LANE_EDGE_START, LANE_EDGE_FULL, Math.abs(across)),
      smoothstep(LANE_ALIGN_START, LANE_ALIGN_FULL, Math.abs(delta))
    );
    if (lend <= 0) return;
    input.steer = clamp(input.steer + wanted * LANE_ASSIST * lend * room, -1, 1);
  }

  /// The cart's horn: a cheery two-tone toot with a little flare of the
  /// headlamps and a small shake of the cart. The birds lift out of the
  /// nearest trees, the geese flutter up and the ducks on the ponds look up
  /// and paddle out of the way, the golfers by the path turn to look, and a
  /// rival driving ahead of the honking cart edges over to let it pass. It
  /// is a toy to drive with, never a weapon: the cart keeps every bit of its
  /// speed and line and the clock runs on, and a short cooldown keeps it a
  /// toot rather than a siren. It works in every series, the free drive and
  /// the time attack included.
  blowHorn() {
    if (this.hornCooldown > 0) return;
    const s = this.state;
    this.hornCooldown = HORN_COOLDOWN;
    this.hornShake = HORN_SHAKE_TIME;
    horn();
    haptic('horn');
    this.env.flashHeadlights();
    for (const golfer of this.golfers) golfer.startle(s);
    this.birds.scare(s);
    this.geese.scare(s);
    this.wildlife.scare(s);
    this.animals.scare(s);
    if (this.opponents) this.opponents.horn(s);
    if (this.tutorialMode && this.tutState === 'lesson' && this.tutLesson === 4) {
      this.completeTutorialLesson();
    }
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

  /// A golden golf ball driven through: it chimes and flashes gold, and stays
  /// found on the device — the trophy cabinet's shelf for the course counts
  /// it. Nothing in the race reads it: the speed, the clock and the ghost
  /// run on untouched.
  foundBall() {
    ballChime();
    haptic('luck');
    this.ballFlash.style.display = 'block';
    this.ballFlash.style.opacity = '1';
    this.ballFlashTimer = BALL_FLASH_TIME;
  }

  /// A sheep run into: the cart feels a light jolt — a touch through the
  /// suspension and a hair off its speed — without it counting as a crash,
  /// while the style meter goes as it does for any hit. A puff of dust off
  /// its wool marks the spot, and the sheep itself is thrown off its feet by
  /// its own update.
  hitSheep(struck) {
    this.breakStyle();
    haptic('jolt');
    this.suspVy -= 0.3;
    this.state.speed *= 0.98;
    for (let i = 0; i < 6; i++) {
      const x = struck.x + (Math.random() - 0.5) * 0.8;
      const z = struck.z + (Math.random() - 0.5) * 0.8;
      this.dust.spawn(x, struck.y + 0.2, z, (Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 1.8);
    }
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
    // A tree the cart touches — however gently — shudders and rustles its
    // crown once for the touch: the harder the knock, the more it shakes and
    // the more leaves it drops. A slow touch only rustles it, and resting
    // against the trunk does not keep it trembling; backing off and coming
    // back shakes it afresh.
    const treeHit = this.crashHit.kind === 'tree' && this.crashHit.tree >= 0 && knock > 0
      ? this.crashHit.tree
      : -1;
    if (treeHit >= 0 && treeHit !== this.treeTouched) this.leaves.hitTree(treeHit, knock);
    this.treeTouched = treeHit;
    if (knock < CRASH_MIN_SPEED || this.crashCooldown > 0) return;
    this.crashCooldown = CRASH_COOLDOWN;
    // A hard knock into a tree breaks the clean race for the challenge board.
    if (!this.freeDrive && this.crashHit.kind === 'tree') challengeEvent('treeHit');
    s.speed *= this.difficulty.crashKeep;
    // The knock throws the body down on its springs and dips its nose: it
    // bottoms out on its stops, rocks back up and settles again.
    this.suspVy -= 1.1;
    this.bodyRoll *= 0.4;
    this.bodyRollVel *= 0.4;
    this.bodyPitchVel += 0.5;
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
  /// steering in the air spins it through a trick, and the wheels are
  /// straight or crooked when it lands (see landFromRamp).
  updateJump(dt, s, prevSpeed) {
    this.groundY = this.groundAt(s.x, s.z);
    const drop = this.prevGroundY - this.groundY;
    if (this.airborne) {
      this.airVy -= AIRBORNE_GRAVITY * dt;
      const newY = this.airY + this.airVy * dt;
      if (newY <= this.groundY) {
        // The body comes down on its springs, harder the faster it lands: a
        // light drop only dips it, a long one has it onto its stops, and its
        // nose dives into the landing and rocks back up.
        const down = clamp(-this.airVy, 0, 14);
        this.airY = this.groundY;
        this.airVy = 0;
        this.airborne = false;
        this.landTimer = LAND_COMPRESS_TIME;
        this.suspVy -= down * LAND_KICK * this.garage.landing;
        this.bodyPitchVel += down * LAND_DIVE * this.garage.landing;
        haptic('impact');
        // The long jump off a ramp is judged as the cart lands: straight
        // wheels keep its speed and bank a style bonus, crooked ones kick
        // up dust and wash the speed away.
        if (this.rampJump) this.landFromRamp(s);
      } else {
        this.airY = newY;
        // Over a ramp, steering spins the cart through a trick as it flies.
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
        // Where the jump leaves the lip: the landing measures how far the
        // cart flew from here, for the course's longest ramp jump.
        this.rampFromX = s.x;
        this.rampFromZ = s.z;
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

  /// The trick: while the cart is in the air over a ramp, steering spins it
  /// about its own upright axis. Let the wheel go and the trick settles onto
  /// the nearest whole turn, so the cart comes round to face the way it is
  /// travelling; still steering into the landing, it lands crooked and the
  /// wheels wash the speed away.
  spinTrick(dt) {
    if (Math.abs(this.steer) > TRICK_STEER_MIN) {
      this.trickSpin += this.steer * TRICK_SPIN_RATE * dt;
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
    if (!this.freeDrive) challengeEvent('rampLanding');
    // The jump's length: how far the cart flew from the lip to its landing,
    // straight or crooked, is the course's longest ramp jump when it beats it.
    const jump = Math.hypot(s.x - this.rampFromX, s.z - this.rampFromZ);
    if (jump > this.bigNumbers.rampJump) this.setBigNumber('rampJump', jump);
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

  /// The club's big numbers for this course, read as the race goes: the top
  /// speed the cart has reached in km/h, the metres slid through the drift it
  /// is in the middle of and the seconds it has held its slipstream — set the
  /// moment each beats the course's own, in a race, a time attack and a free
  /// drive alike. The longest ramp jump is set where a ramp's jump lands (see
  /// landFromRamp).
  trackBigNumbers(dt, s, covered) {
    if (!this.raceStarted) return;
    const kmh = Math.max(0, s.speed) * 3.6;
    if (kmh > this.bigNumbers.topSpeed) this.setBigNumber('topSpeed', kmh);
    // A single drift's length runs while the cart is sliding; leaving the
    // drift, lifting into the air or slowing to a stop ends it.
    if (this.drifting && !this.airborne) {
      this.driftRun += covered;
      if (this.driftRun > this.bigNumbers.drift) this.setBigNumber('drift', this.driftRun);
    } else {
      this.driftRun = 0;
    }
    // A single slipstream's time runs while the wake holds; pulling out or
    // dropping away ends it.
    if (this.slip.active) {
      this.slipRun += dt;
      if (this.slipRun > this.bigNumbers.slipstream) {
        this.setBigNumber('slipstream', this.slipRun);
      }
    } else {
      this.slipRun = 0;
    }
  }

  /// Writes one of this course's big numbers when it beats what the device
  /// holds, and keeps the course's own copy in step with what was written.
  setBigNumber(key, value) {
    this.bigNumbers = recordBigNumber(this.courseIndex, key, value);
  }

  /// The wildlife guide's sightings, read as the race goes: driving close to
  /// a duck on its pond, a goose, a sheep, a butterfly, a buzzard overhead, a
  /// tree the birds roost in, a rabbit in the rough, a heron at a pond bank
  /// or a pheasant in the grass ticks that creature off for this course on
  /// the device. Only the cart's place is read, so the race drives as it did.
  trackWildlife(dt, s) {
    if (!this.raceStarted || this.spotted.length >= WILDLIFE_COUNT) return;
    this.sightTimer -= dt;
    if (this.sightTimer > 0) return;
    this.sightTimer = SIGHT_EVERY;
    for (const creature of WILDLIFE) {
      if (this.spotted.includes(creature.id)) continue;
      if (this.nearCreature(creature.id, s.x, s.z, creature.reach * creature.reach)) {
        this.noteSighting(creature.id);
      }
    }
  }

  /// Whether a creature of this kind is within `reach2` (metres squared) of
  /// (x, z): the creature itself, or for the birds the tree they roost in.
  nearCreature(id, x, z, reach2) {
    if (id === 'ducks') {
      return this.wildlife.ducks.some((duck) => squaredGap(duck.x, duck.z, x, z) < reach2);
    }
    if (id === 'geese') {
      return this.geese.geese.some((goose) => squaredGap(goose.x, goose.z, x, z) < reach2);
    }
    if (id === 'sheep') {
      return this.sheep.flock.some((sheep) => squaredGap(sheep.x, sheep.z, x, z) < reach2);
    }
    if (id === 'butterflies') {
      return this.wildlife.butterflies.some((b) => squaredGap(b.x, b.z, x, z) < reach2);
    }
    if (id === 'buzzard') {
      return this.wildlife.buzzards.some((b) => squaredGap(b.x, b.z, x, z) < reach2);
    }
    if (id === 'birds') {
      return this.birds.trees.some((tree) => squaredGap(tree.x, tree.z, x, z) < reach2);
    }
    if (id === 'rabbits') {
      return this.animals.rabbits.some((rabbit) => squaredGap(rabbit.x, rabbit.z, x, z) < reach2);
    }
    if (id === 'herons') {
      return this.animals.herons.some((heron) => squaredGap(heron.x, heron.z, x, z) < reach2);
    }
    if (id === 'pheasants') {
      return this.animals.pheasants.some((pheasant) => squaredGap(pheasant.x, pheasant.z, x, z) < reach2);
    }
    return false;
  }

  /// Notes a creature the cart has driven close to: the sighting is kept on
  /// the device and ticked off the guide's page for this course.
  noteSighting(id) {
    if (recordSighting(this.courseIndex, id)) this.spotted.push(id);
  }

  /// The body on its springs over the wheels: its lean in a corner, its nose
  /// under the throttle and the brake, and the heave that rocks it over the
  /// ground, hammered it on the dirt shortcut and drives it down onto its
  /// stops under a landing. Heave, roll and pitch each swing on a damped
  /// spring of their own, so the body rocks and settles the way a cart on
  /// its springs does; the wheels stay planted on the ground under it (see
  /// placeCart).
  updateArcadeFeel(dt, input, s, speedDelta, vR) {
    const speedNorm = clamp(Math.abs(s.speed) / this.difficulty.maxSpeed, 0, 1);
    // The sport suspension kit bought in the clubhouse firms the springs:
    // the body leans less into a corner and settles back sooner.
    const firm = this.tuning.roll;

    // The roll: the turn pushes the body out, the springs roll it back, so
    // it leans into the corner, rocks and settles over its wheels.
    const rollMax = BODY_ROLL_MAX * firm;
    const lat = clamp(-(vR + input.steer * Math.abs(s.speed) * 0.22) * 0.05, -rollMax, rollMax);
    const rollDamp = 2 * SUSP_ROLL_DAMP * SUSP_ROLL_FREQ * Math.sqrt(firm);
    this.bodyRollVel += ((lat - this.bodyRoll) * SUSP_ROLL_FREQ * SUSP_ROLL_FREQ
      - this.bodyRollVel * rollDamp) * dt;
    this.bodyRoll = clamp(this.bodyRoll + this.bodyRollVel * dt, -SUSP_ROLL_MAX, SUSP_ROLL_MAX);

    // The nose: lifting under the throttle and diving under the brake, on a
    // spring that gives a bob as the weight comes onto it and off again.
    const pitchTarget = clamp(-speedDelta * BODY_PITCH_RATE, -0.06, 0.06);
    this.bodyPitchVel += ((pitchTarget - this.bodyPitch) * SUSP_PITCH_FREQ * SUSP_PITCH_FREQ
      - this.bodyPitchVel * 2 * SUSP_PITCH_DAMP * SUSP_PITCH_FREQ) * dt;
    this.bodyPitch = clamp(this.bodyPitch + this.bodyPitchVel * dt, -SUSP_PITCH_MAX, SUSP_PITCH_MAX);

    // The heave: the ground rising under the wheels squats the body on its
    // springs at speed, and falling away lets them droop. The spring takes
    // it back to rest and the dampers ease the rebound; a bump that drives
    // it past its travel bottoms it out on the stops, which hold it there
    // for a moment before the springs push it back up.
    const rise = this.airborne ? 0 : (this.aheadGroundY ?? this.groundY) - this.groundY;
    const bump = this.airborne ? 0 : -clamp(rise, -0.3, 0.35) * Math.abs(s.speed) * BUMP_SUSP
      * this.garage.bump;
    this.suspVy += (bump - this.suspY * SUSP_HEAVE_FREQ * SUSP_HEAVE_FREQ
      - this.suspVy * 2 * SUSP_HEAVE_DAMP * SUSP_HEAVE_FREQ) * dt;
    this.suspY += this.suspVy * dt;
    if (this.suspY <= -SUSP_TRAVEL_DOWN) {
      this.suspY = -SUSP_TRAVEL_DOWN;
      if (this.suspVy < 0) this.suspVy = 0;
      // On its stops after a landing: held down until the moment has passed.
      if (this.landTimer > 0) this.suspVy = 0;
    } else if (this.suspY > SUSP_TRAVEL_UP) {
      this.suspY = SUSP_TRAVEL_UP;
      if (this.suspVy > 0) this.suspVy = 0;
    }

    // While airborne the body hangs nose-up a touch and settles on landing.
    const airPitch = this.airborne ? 0.05 : 0;
    // The horn's small shake: a quick wag of the body on its springs, over
    // in a quarter of a second, so the beep is felt in the cart as well as
    // heard. It moves the body alone — the cart's line and speed are left
    // exactly as they are.
    let wag = 0;
    if (this.hornShake > 0) {
      wag = Math.sin(this.hornShake * 74) * 0.045 * (this.hornShake / HORN_SHAKE_TIME);
    }

    // The whole cart tips about its wheels and rears up into a wheelie (see
    // updateTip and updateWheelie); its body alone heaves, rolls and pitches
    // on the springs over them, so the wheels stay planted on the ground.
    this.kart.group.rotation.z = this.tip;
    this.kart.group.rotation.x -= this.wheelie;
    this.kart.setSuspension(
      this.suspY,
      this.bodyRoll + wag,
      this.bodyPitch + airPitch + wag * 0.7
    );

    // Skid sound follows the slide, and the tyres' own hiss follows a
    // puddle they have just come out of for a breath.
    let skidLevel = this.drifting && !this.airborne ? clamp(Math.abs(vR) / 3, 0, 1) * 0.9 + 0.35 : 0;
    if (this.puddleHiss > 0) {
      const hiss = clamp(this.puddleHiss / PUDDLE_HISS_TIME, 0, 1) * PUDDLE_HISS_LEVEL;
      skidLevel = Math.max(skidLevel, hiss);
    }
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

  /// Presses the snow tracks: under a snowy sky both rear wheels leave a rut
  /// wherever the cart rolls over the ground, following the slope of the
  /// course and turning with every turn. A cart in the air leaves none, and
  /// one standing still leaves none either.
  emitSnowTracks(s) {
    const laying = !this.airborne && Math.abs(s.speed) >= SNOW_TRACK_SPEED;
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const rx = fz;
    const rz = -fx;
    for (const side of [-1, 1]) {
      const x = s.x + rx * SKID_TRACK * side - fx * SKID_REAR;
      const z = s.z + rz * SKID_TRACK * side - fz * SKID_REAR;
      this.snowTracks.track(side < 0 ? 0 : 1, x, z, this.layout, laying);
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
    this.shownTrialScore = -1;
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
        if (!this.freeDrive) challengeEvent('driftBonus');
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
    // The loose ruts shake the body on its springs: it chatters up and down
    // and rocks a little side to side and nose to tail, so the dirt is felt
    // in the cart as well as seen under its wheels.
    this.suspVy += 0.08 + Math.random() * 0.06;
    this.bodyRollVel += (Math.random() - 0.5) * 0.6;
    this.bodyPitchVel += (Math.random() - 0.5) * 0.35;
    for (const side of [-1, 1]) {
      const x = s.x + rx * 0.55 * side - fx * 0.9;
      const z = s.z + rz * 0.55 * side - fz * 0.9;
      const y = this.layout.heightAt(x, z) + 0.16;
      this.dust.spawn(x, y, z, this.vel.x * 0.2, this.vel.z * 0.2);
    }
  }

  /// A pond splashes once as the cart drives into it, loud enough to hear over
  /// the motor, and only on the way in rather than every frame in the water:
  /// the splash is heard, and a ring of droplets and a foam ring are thrown
  /// up round the cart across the pond's face.
  checkWater(s) {
    const inside = this.water.contains(s.x, s.z);
    if (inside && !this.wasInWater) {
      const strength = clamp(Math.abs(s.speed) / 8, 0.4, 1);
      this.ambience.splash(strength);
      // The picture of the splash: droplets flung out from the cart's rim
      // and a foam ring over the pond, thrown ahead of the cart a little by
      // its own speed — the splash it carries in with it.
      const pond = this.water.pondAt(s.x, s.z);
      if (pond) {
        this.splash.splash(s.x, pond.y, s.z, strength, this.vel.x, this.vel.z);
      }
      // Driving into a pond is a hit like any other: the style meter empties.
      this.breakStyle();
      if (!this.freeDrive) challengeEvent('pondEntered');
      haptic('impact');
    }
    this.wasInWater = inside;
  }

  /// A puddle rain leaves in the low spot of the path takes the cart as it
  /// drives in: a splash of spray is thrown up round its wheels, the water
  /// drags it a little to one side for a breath and, as its tyres come out
  /// of the puddle, they hiss for a breath as well (see src/puddles.js).
  /// The drag runs down every frame it is held, so it is gone in a breath.
  checkPuddles(s, dt) {
    if (this.puddleDrag !== 0) {
      this.puddleDrag *= Math.exp(-PUDDLE_DRAG_DECAY * dt);
      if (Math.abs(this.puddleDrag) < 0.03) this.puddleDrag = 0;
    }
    const inside = !this.airborne ? this.puddles.contains(s.x, s.z) : null;
    if (inside && this.puddleIn !== inside) {
      const strength = clamp(0.25 + Math.abs(s.speed) / 22, 0.25, 0.5);
      this.ambience.splash(strength);
      // The spray flies out round the cart, thrown by the water it has
      // just driven into rather than out of the puddle's own middle.
      this.splash.splash(s.x, inside.y, s.z, strength, this.vel.x, this.vel.z);
      this.puddleDrag = PUDDLE_DRAG * inside.dragSide;
    } else if (!inside && this.puddleIn) {
      // Out of the water: the tyres hiss as they dry for a breath.
      this.puddleHiss = PUDDLE_HISS_TIME;
    }
    this.puddleIn = inside;
  }

  /// The wheelie: holding the wheelie button on Space, at any forward
  /// speed, rears the cart's nose up — the throttle alone never does.
  /// Held up, the nose keeps rearing a little further, and a moment past
  /// the balance point the cart goes over — which is a tip like any other,
  /// so the tip takes it from here (see updateTip). It settles back as the
  /// button is eased or the cart slows, keeping its speed as it comes down,
  /// and a long hold is banked as a style bonus into the score.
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

    // Only the wheelie button on Space brings the nose up: the throttle
    // alone never does, so the cart only rears when the player asks it to.
    const holding = this.raceStarted && !this.airborne && s.speed >= 0 && input.wheelie;
    if (!holding) {
      // The button let go or the cart reversing: the nose comes back down,
      // and the cart keeps its speed as it comes.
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
        if (!this.freeDrive) challengeEvent('wheelieBonus');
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
    this.bodyRollVel = 0;
    this.bodyPitch = 0;
    this.bodyPitchVel = 0;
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
  /// the boards of a kicker ramp are the ground it rides up. The cart is
  /// set there on its wheels; its body's heave, roll and pitch on the
  /// springs over them are the suspension's (see updateArcadeFeel).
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
    this.kart.group.position.set(x, baseY + tipLift + wheelieLift, z);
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

  /// Turns always drift on or off in the race: on, the cart slides on every
  /// turn at speed; off, the drift is held on F or the Drift button. The
  /// choice is kept on the device, and a short line over the course says
  /// which way it went. G does the same from the keyboard.
  toggleDriftMode() {
    this.driftAlways = !this.driftAlways;
    saveDriftAlways(this.driftAlways);
    this.syncDriftButton();
    this.itemBanner.textContent = this.driftAlways
      ? 'Drift: always'
      : hasTouchScreen() ? 'Drift: hold the Drift button' : 'Drift: hold F';
    this.itemBanner.style.color = '#ffffff';
    this.itemBanner.style.display = 'block';
    this.itemBannerTimer = 1.6;
    haptic('tick');
  }

  /// Shows the Drift button on a touch screen while the drift is set to hold,
  /// and keeps it out of the way while the cart drifts on every turn anyway.
  syncDriftButton() {
    if (!this.driftButtonEl) return;
    this.driftButtonEl.style.display = this.driftAlways ? 'none' : 'block';
  }

  /// Turns the lane assist on or off in the race: on, the cart steers itself
  /// back into the lane when it strays; off, the wheel is the driver's own,
  /// with only Easy's assist at Easy. The choice is kept on the device, and a
  /// short line over the course says which way it went. L does the same from
  /// the keyboard.
  toggleLaneAssist() {
    this.laneAssist = !this.laneAssist;
    saveLaneAssist(this.laneAssist);
    this.itemBanner.textContent = this.laneAssist ? 'Lane assist: on' : 'Lane assist: off';
    this.itemBanner.style.color = '#ffffff';
    this.itemBanner.style.display = 'block';
    this.itemBannerTimer = 1.6;
    haptic('tick');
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

  /// The driver at the wheel of the cart in the chosen view: in the first
  /// person view the eye sits where their head is, so the head is hidden —
  /// while the cut scene plays it shows every driver getting into their
  /// cart, so the player's own driver stays on the picture there.
  applyCameraView() {
    const view = CAMERA_VIEWS[this.cameraView] ?? CAMERA_VIEWS[0];
    const cutting = Boolean(this.cut && this.cut.playing);
    if (this.driver) this.driver.visible = cutting || !view.firstPerson;
  }

  /// Every driver on the grid the cut scene shows getting into their cart:
  /// the three rivals first, then the player, so the player's own hop into
  /// the seat is the last the line-up shot sees before it settles.
  cutDrivers() {
    const drivers = [];
    if (this.opponents) {
      for (const racer of this.opponents.racers) drivers.push(racer.driver);
    }
    if (this.driver) drivers.push(this.driver);
    return drivers;
  }

  /// What the cut scene writes over its shots: the course and its tagline
  /// over the sweep in, and the series the race is run in over the grid —
  /// its name, and the line under it saying how it goes.
  cutTitles() {
    const course = courseName(this.courseIndex);
    // The course's own line says how many laps the race runs and the gates
    // each lap counts: the race picked on the series screen.
    const lapLine = this.laps > 1
      ? `${this.laps} laps · ${CHECKPOINT_COUNT} gates a lap`
      : 'One lap · Ten gates';
    if (this.freeDrive) {
      return [
        { title: course, line: 'One lap · Ten gates' },
        { title: 'Free drive', line: 'Learn the course · no clock' }
      ];
    }
    if (this.driftTrial) {
      return [
        { title: course, line: lapLine },
        { title: 'Drift trial', line: 'Style points only · no rivals, no clock' }
      ];
    }
    if (this.timeAttack) {
      return [
        { title: course, line: lapLine },
        { title: 'Time attack', line: 'Your best line to beat' }
      ];
    }
    if (this.cup) {
      return [
        { title: course, line: lapLine },
        {
          title: 'Championship',
          line: `Race ${this.cupRace + 1} of ${CUP_RACES} · points for every place`
        }
      ];
    }
    return [
      { title: course, line: lapLine },
      {
        title: 'Single race',
        line: this.laps > 1 ? `Four racers · ${this.laps} laps` : 'Four racers · one lap'
      }
    ];
  }

  /// Starts the cut scene before the race: the camera is put at the start
  /// view — where it holds while the lamps count the grid in — and the
  /// shots sweep over the course and settle back there, the drivers
  /// getting into their carts as the grid goes by. The HUD waits under
  /// the cut's picture until it is over or skipped.
  startCut() {
    this.followCamera(0);
    // The cut shows every driver, the player's own included, so the
    // chosen view must not keep them hidden while it plays.
    this.cutShown = true;
    this.applyCameraView();
    this.cut.start({
      rest: {
        eye: this.game.camera.position.clone(),
        lookAt: this.lookAt.clone()
      },
      titles: this.cutTitles(),
      drivers: this.cutDrivers()
    });
  }

  /// Skips the cut scene: the shots go at once, the camera snaps to the
  /// start view and the start lights begin to count the grid in. The race
  /// then goes on exactly as it would have after the cut.
  skipCut() {
    if (!this.cut.playing) return;
    this.cut.skip();
    this.followCamera(0);
    haptic('tick');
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

    // The look-around the mouse drags: the view follows the mouse quickly
    // while the button is held, and eases back behind the cart once let go.
    const lookK = dt > 0 ? 1 - Math.exp(-dt * (this.lookDragging ? LOOK_FOLLOW : LOOK_RETURN)) : 1;
    this.lookYaw += (this.lookYawTarget - this.lookYaw) * lookK;
    this.lookPitch += (this.lookPitchTarget - this.lookPitch) * lookK;
    const cy = Math.cos(this.lookYaw);
    const sy = Math.sin(this.lookYaw);
    const cp = Math.cos(this.lookPitch);
    const sp = Math.sin(this.lookPitch);

    if (view.firstPerson) {
      // First person: the eye sits where the driver sits and looks down the
      // course, both read in the cart's own space and carried onto its body's
      // parts — so the lean and heave of its body on its springs, the nose of
      // a wheelie and the slope under its wheels tilt the view with it. The
      // eye is put on the seat every frame rather than eased after the cart,
      // so it never trails behind it. The mouse's look-around turns the gaze
      // from the seat: yaw swings it to the side, pitch tips it down.
      this.kart.group.updateMatrixWorld();
      const seat = this.kart.parts ?? this.kart.group;
      this.eye.set(view.side, view.up, -view.back);
      camera.position.copy(this.eye);
      seat.localToWorld(camera.position);
      const dy0 = view.look - view.up;
      const dz0 = view.ahead + view.back;
      const lx = dz0 * sy;
      const lz = dz0 * cy;
      this.lookAt.set(
        view.side + lx,
        view.up + dy0 * cp - lz * sp,
        -view.back + dy0 * sp + lz * cp
      );
      seat.localToWorld(this.lookAt);
      camera.up.copy(this.eyeUp);
      camera.up.transformDirection(seat.matrixWorld);
      camera.lookAt(this.lookAt);
      return;
    }

    const k = dt > 0 ? 1 - Math.exp(-dt * 5) : 1;
    camera.up.copy(this.eyeUp);
    const hold = this.startView;
    const back = view.back + START_BACK * hold;
    const up = view.up + START_UP * hold;
    // The camera and the point it looks at ride on one rig about the cart:
    // pitch tips the rig about its side axis and yaw swings it round the
    // cart's upright, so the camera goes round the cart and the look point
    // turns with it. No look-around leaves the rig where the view puts it.
    const rigY = up * cp + back * sp;
    const rigZ = up * sp - back * cp;
    const rigX = rigZ * sy;
    const turnedZ = rigZ * cy;
    this.desired.set(
      s.x + fz * rigX + fx * turnedZ,
      cartY + rigY,
      s.z - fx * rigX + fz * turnedZ
    );
    camera.position.lerp(this.desired, k);
    // Every chase view stays out of the hills the cart drives over: on a slope
    // the ground behind the cart can be higher than the spot the view asks for.
    const floor = this.layout.heightAt(camera.position.x, camera.position.z) + 1.5;
    if (camera.position.y < floor) camera.position.y = floor;

    const lookY = view.look + START_LOOK * hold;
    const lookRigY = lookY * cp - view.ahead * sp;
    const lookRigZ = lookY * sp + view.ahead * cp;
    const lookX = lookRigZ * sy;
    const lookTurnedZ = lookRigZ * cy;
    this.lookAt.set(
      s.x + fz * lookX + fx * lookTurnedZ,
      cartY + lookRigY,
      s.z - fx * lookX + fz * lookTurnedZ
    );
    camera.lookAt(this.lookAt);
  }

  /// The first-race tutorial, on a run that is one (see src/tutorial.js):
  /// six short lessons, each moving on by itself once the driver has done
  /// what it asks, with the card in the corner naming the lesson and the
  /// pointer bouncing over the cart. Whatever the lesson, the run is a free
  /// drive: no rivals, no clock and no records.
  resetTutorial() {
    this.tutState = 'wait';
    this.tutLesson = 0;
    this.tutTimer = 0;
    this.tutDrove = false;
    this.tutSteered = false;
    this.tutDrift = 0;
    this.tutBoost = 0;
    this.tutGates = 0;
    this.tutItemGiven = false;
    this.tutLeaving = false;
    if (!this.tutPointer) this.tutPointer = new THREE.Vector3();
    this.tutCard?.reset();
  }

  /// Starts the lesson now due: the boost lesson tops the meter up so there
  /// is a burst to give, the power-up lesson hands out its own Turbo Can,
  /// and the horn lesson clears its cooldown, so every lesson can always be
  /// done on the spot. The card is painted with the lesson's line.
  enterTutorialLesson() {
    if (this.tutLesson === 2) {
      this.boostEnergy = Math.max(this.boostEnergy, 0.75);
    } else if (this.tutLesson === 3) {
      this.tutItemGiven = true;
      this.giveItem(POWERUPS[0]);
    } else if (this.tutLesson === 4) {
      this.hornCooldown = 0;
    }
    this.tutCard?.setLesson(
      this.tutLesson,
      this.tutLesson === TUTORIAL_LESSON_COUNT - 1
        ? `Gate ${this.tutGates + 1} of ${TUT_GATES}`
        : ''
    );
    haptic('tick');
  }

  /// The lesson under way is done: the card celebrates it for a breath, then
  /// moves on to the next lesson — or to the completion card after the last.
  completeTutorialLesson() {
    if (!this.tutorialMode || this.tutState !== 'lesson') return;
    this.tutState = 'praise';
    this.tutTimer = TUT_PRAISE_TIME;
    this.tutCard?.showPraise();
    haptic('luck');
  }

  /// Every lesson done: the tutorial is remembered on the device as done,
  /// the card says so, and the start screen comes back up in a moment.
  finishTutorial() {
    saveTutorialDone(true);
    this.tutState = 'complete';
    this.tutTimer = TUT_DONE_TIME;
    this.tutCard?.showComplete();
    haptic('go');
  }

  /// Back to the start screen out of the tutorial, once however it is left.
  leaveTutorial() {
    if (this.tutLeaving) return;
    this.tutLeaving = true;
    this.game.start(StartScene);
  }

  /// Leaves the tutorial at any point — Escape or the Skip button: it counts
  /// as seen so it is offered only once, and the start screen returns.
  skipTutorial() {
    if (!this.tutorialMode) return;
    saveTutorialDone(true);
    haptic('tick');
    this.leaveTutorial();
  }

  /// Moves the tutorial on a frame: the card comes up once the lights go
  /// green, the pointer follows the cart, and the lesson under way watches
  /// for what it asks — throttle and steering, a drift, a boost, the gifted
  /// power-up spent — while the horn and the gates report themselves.
  updateTutorial(dt, input, boosting, rawSteer) {
    const card = this.tutCard;
    if (!card) return;
    if (!this.raceStarted) {
      card.setVisible(false);
      return;
    }
    if (this.tutState === 'wait') {
      this.tutState = 'lesson';
      card.setVisible(true);
      this.enterTutorialLesson();
    } else {
      card.setVisible(true);
    }
    if (this.tutState === 'praise') {
      card.setPointer(0, 0, false);
      this.tutTimer -= dt;
      if (this.tutTimer <= 0) {
        this.tutLesson++;
        if (this.tutLesson >= TUTORIAL_LESSON_COUNT) {
          this.finishTutorial();
        } else {
          this.tutState = 'lesson';
          this.enterTutorialLesson();
        }
      }
      return;
    }
    if (this.tutState === 'complete') {
      card.setPointer(0, 0, false);
      this.tutTimer -= dt;
      if (this.tutTimer <= 0) this.leaveTutorial();
      return;
    }
    if (this.tutState !== 'lesson') return;
    this.updateTutorialPointer(card);
    const s = this.state;
    switch (this.tutLesson) {
      case 0:
        if (input.gas > 0.2 && s.speed >= TUT_DRIVE_SPEED) this.tutDrove = true;
        if (Math.abs(rawSteer) >= TUT_STEER_INPUT && Math.abs(s.speed) >= TUT_STEER_SPEED) {
          this.tutSteered = true;
        }
        if (this.tutDrove && this.tutSteered) this.completeTutorialLesson();
        break;
      case 1:
        if (this.drifting) this.tutDrift += dt;
        if (this.tutDrift >= TUT_DRIFT_TIME) this.completeTutorialLesson();
        break;
      case 2:
        if (boosting) this.tutBoost += dt;
        if (this.tutBoost >= TUT_BOOST_TIME) this.completeTutorialLesson();
        break;
      case 3:
        if (this.tutItemGiven && !this.item) this.completeTutorialLesson();
        break;
      default:
        // The horn (lesson 4) reports itself from blowHorn, and the gates
        // (lesson 5) from checkGates.
        break;
    }
  }

  /// Puts the pointer on the screen over the cart: the cart's own spot in
  /// the world, a little above its roof, projected through the camera. It is
  /// kept clear of the panel's edges, and comes down when the cart is behind
  /// the camera or the lens has swung off it.
  updateTutorialPointer(card) {
    const s = this.state;
    const p = this.tutPointer;
    p.set(s.x, this.kart.group.position.y + 2.6, s.z).project(this.game.camera);
    const width = this.game.stage.clientWidth;
    const height = this.game.stage.clientHeight;
    if (p.z > 1 || p.z < -1 || width <= 0 || height <= 0) {
      card.setPointer(0, 0, false);
      return;
    }
    const x = (p.x * 0.5 + 0.5) * width;
    const y = (0.5 - p.y * 0.5) * height;
    if (x < -80 || x > width + 80 || y < -80 || y > height + 80) {
      card.setPointer(0, 0, false);
      return;
    }
    card.setPointer(
      Math.min(width - 28, Math.max(28, x)),
      Math.min(height - 28, Math.max(64, y)),
      true
    );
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
      // In the tutorial the gates are a lesson of their own: they count in
      // order, the run goes round again from the first gate once all ten are
      // passed, and it never finishes the run.
      if (this.tutorialMode) {
        if (this.tutLesson === TUTORIAL_LESSON_COUNT - 1 && this.tutState === 'lesson') {
          this.tutGates++;
          if (this.tutGates >= TUT_GATES) {
            this.completeTutorialLesson();
          } else {
            this.tutCard?.setLesson(this.tutLesson, `Gate ${this.tutGates + 1} of ${TUT_GATES}`);
          }
        }
        if (this.passed >= CHECKPOINT_COUNT) {
          this.passed = 0;
          this.lastGate = -1;
          this.lastAlong = 0;
          return;
        }
        this.lastAlong = along;
        this.lastGate = this.passed;
        return;
      }
      this.splits.push(this.raceTime);
      challengeEvent('gatePassed');
      // A multi-lap race reads the lap's time at the line and keeps the
      // fastest; the last lap's line finishes the race.
      if (this.laps > 1) {
        const lapTime = this.raceTime - this.lapStart;
        if (this.fastestLap === null || lapTime < this.fastestLap) this.fastestLap = lapTime;
      }
      this.updateProgress();
      this.updateDeltaLine();
      if (this.passed >= CHECKPOINT_COUNT) {
        if (this.lap < this.laps) {
          // Round the line into the next lap: the gates count in order
          // again from the first, and the lap clock starts from here.
          this.lap++;
          this.passed = 0;
          this.lapStart = this.raceTime;
          this.lastGate = -1;
          this.lastAlong = 0;
          this.updateProgress();
          haptic('tick');
          return;
        }
        this.finishRace();
        return;
      }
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
      case 'chill':
        // Every rival's cart frosts over for a breath and crawls at a
        // walking pace while the player's runs on; with no rivals out on
        // the course the cone is simply spent for nothing.
        if (this.opponents) this.opponents.chill();
        whoosh(0.22, 0.7);
        haptic('jolt');
        break;
      case 'smoke':
        // A thick cloud of white tyre smoke spills from the back of the cart
        // and rolls over the road behind it; a rival driving into it backs
        // off the throttle for a breath and slows as if gently hit, never
        // stopping. With no rivals out on the course the puff is simply
        // spent for nothing, the cloud spilling as it does in any series.
        this.startSmoke();
        whoosh(0.2, 0.65);
        haptic('jolt');
        break;
      default:
        break;
    }
    this.item = null;
    this.refreshItemHud();
  }

  /// The Smoke Puff: a thick cloud of white tyre smoke spills from the back of
  /// the cart and rolls over the road behind it, thinning and fading on its
  /// own over a few seconds.
  startSmoke() {
    this.smokeTimer = SMOKE_TIME;
    this.smokeAcc = 0;
    // The first thick belch out of the back of the cart, there at once.
    for (let i = 0; i < SMOKE_BURST; i++) this.spillSmoke(this.state);
  }

  /// While the puff spills, tyre smoke pours off the back of the cart; the
  /// cloud already laid drifts, thins and fades over the road behind it.
  updateSmoke(dt, s) {
    if (this.smokeTimer > 0) {
      this.smokeTimer = Math.max(0, this.smokeTimer - dt);
      this.smokeAcc += dt * SMOKE_RATE;
      while (this.smokeAcc >= 1) {
        this.smokeAcc -= 1;
        this.spillSmoke(s);
      }
    }
    this.smoke.update(dt);
  }

  /// One puff of smoke off the back of the cart, low over the road, left
  /// rolling slowly behind it as the cart drives on.
  spillSmoke(s) {
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const rx = fz;
    const rz = -fx;
    const side = (Math.random() - 0.5) * 1.5;
    const x = s.x - fx * 1.2 + rx * side;
    const z = s.z - fz * 1.2 + rz * side;
    const y = this.layout.heightAt(x, z) + 0.3 + Math.random() * 0.5;
    this.smoke.puff(
      x,
      y,
      z,
      this.vel.x * 0.15 - fx * 0.7 + (Math.random() - 0.5) * 1.0,
      this.vel.z * 0.15 - fz * 0.7 + (Math.random() - 0.5) * 1.0
    );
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
      // The hop drops the cart back onto its springs: the body bottoms out on
      // its stops and rocks the nose down before they push it back up.
      const down = clamp(-this.hopVy, 0, 14);
      this.hopY = 0;
      this.hopVy = 0;
      this.hopTimer = 0;
      this.landTimer = LAND_COMPRESS_TIME;
      this.suspVy -= down * LAND_KICK * this.garage.landing;
      this.bodyPitchVel += down * LAND_DIVE * this.garage.landing;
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
    const lap = this.laps > 1 ? `Lap ${this.lap}/${this.laps} · ` : '';
    if (this.opponents) {
      const place = this.opponents.playerPlace();
      text = `${lap}${this.passed}/${CHECKPOINT_COUNT} checkpoints · ${ordinal(place)} of ${this.opponents.total}`;
      leading = place === 1;
    } else {
      text = `${lap}${this.passed}/${CHECKPOINT_COUNT} checkpoints`;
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
    // What the driver made of the countdown: a clean launch off the line,
    // a jumped start bogging the cart down, or the ordinary start.
    this.applyStartLaunch();
    // The angle the phone is held at as the race is let go is straight
    // ahead for a tilt steered cart, so a comfortable grip is the middle.
    calibrateTilt();
    // The challenge board reads this race from the green light on.
    if (!this.freeDrive) startChallengeRace();
    // A free drive writes no ghost: the regular race opens its recorder here,
    // while free drive's line is never kept. A drift trial has no race clock
    // for a ghost to chase, so it keeps none either.
    this.ghostRecorder = this.freeDrive || this.driftTrial ? null : new GhostRecorder();
    // The replay opens with the green as well: the last few seconds of the
    // race are kept — the player's cart, the rivals and the ghost line — so
    // the victory board can play the finish back. A free drive keeps no
    // recorded line, so it opens no recorder.
    this.replayRecorder = this.freeDrive
      ? null
      : new ReplayRecorder({
        rivals: this.opponents ? this.opponents.racers.length : 0,
        ghost: Boolean(this.ghostOn && this.ghost)
      });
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

  /// The throttle on the grid, read frame by frame while the countdown runs:
  /// holding it before the last red lamp jumps the start, and first holding
  /// it while the last red lamp burns arms a clean launch for the green.
  trackStartThrottle(holding) {
    const lastLamp = (LAMP_COUNT - 1) * LAMP_BEAT;
    if (holding && !this.startHold) {
      if (this.countdown >= lastLamp && this.countdown < LAMP_COUNT * LAMP_BEAT) {
        if (!this.startJumped) this.startArmed = true;
      } else if (this.countdown < LAMP_COUNT * LAMP_BEAT) {
        this.startJumped = true;
        this.startArmed = false;
      }
    } else if (!holding) {
      this.startArmed = false;
    }
    this.startHold = holding;
  }

  /// The lights go green and the start the driver earned is paid out: held
  /// on the last red lamp is a clean launch with a short burst off the line
  /// and 'Perfect start!' over the gantry; held before it, the cart is bogged
  /// down for a moment; anything else is the ordinary start.
  applyStartLaunch() {
    if (this.startJumped) {
      this.startBogTimer = START_BOG_TIME;
    } else if (this.startArmed) {
      this.startBoostTimer = PERFECT_START_TIME;
      const s = this.state;
      s.speed = Math.max(s.speed, PERFECT_START_SPEED);
      this.perfectFlashTimer = PERFECT_FLASH_TIME;
      this.flashPlaced = false;
      if (this.perfectFlash) {
        this.perfectFlash.style.display = 'block';
        this.perfectFlash.style.opacity = '1';
      }
      whoosh(0.18, 1.2);
    }
    this.startHold = false;
    this.startJumped = false;
    this.startArmed = false;
  }

  /// 'Perfect start!' over the gantry: it pops over the beam the launch was
  /// caught under, follows it on the screen while the lens still sees it,
  /// holds where it was once the cart has passed under the gantry, and fades
  /// away by itself.
  updatePerfectFlash(dt) {
    if (this.perfectFlashTimer <= 0) return;
    this.perfectFlashTimer = Math.max(0, this.perfectFlashTimer - dt);
    const el = this.perfectFlash;
    if (!el) return;
    if (this.perfectFlashTimer <= 0) {
      el.style.display = 'none';
      return;
    }
    const g = this.startLights.group.position;
    this.perfectAt.set(g.x, g.y + PERFECT_FLASH_HEIGHT, g.z).project(this.game.camera);
    const width = this.game.stage.clientWidth;
    const height = this.game.stage.clientHeight;
    const x = (this.perfectAt.x * 0.5 + 0.5) * width;
    const y = (0.5 - this.perfectAt.y * 0.5) * height;
    const visible = this.perfectAt.z > -1 && this.perfectAt.z < 1 && width > 0 && height > 0
      && x > 0 && x < width && y > 0 && y < height;
    if (visible || !this.flashPlaced) {
      el.style.left = `${clamp(x, 70, Math.max(70, width - 70))}px`;
      el.style.top = `${clamp(y, 70, Math.max(70, height - 40))}px`;
      this.flashPlaced = visible;
    }
    el.style.opacity = String(Math.min(1, this.perfectFlashTimer / 0.4));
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

  /// The drift trial's live score: the style points the run has banked so
  /// far, written to the screen only when the number changes.
  updateTrialReadout() {
    if (this.score === this.shownTrialScore) return;
    this.shownTrialScore = this.score;
    this.trialText.textContent = `Trial score ${formatScore(this.score)}`;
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
    let label;
    if (this.laps > 1) {
      label = this.lap === this.laps && this.passed >= CHECKPOINT_COUNT
        ? 'Finish'
        : `Lap ${this.lap} · Gate ${this.passed}`;
    } else {
      label = this.splits.length >= target.length ? 'Finish' : `Gate ${this.splits.length}`;
    }
    const tag = ghost ? `Ghost · ${label}` : label;
    this.deltaText.textContent = `${tag} ${ahead ? '-' : '+'}${formatTime(Math.abs(gap))} ${ahead ? 'ahead' : 'behind'}`;
    this.deltaText.style.color = ahead ? '#2f9e44' : '#e03131';
  }

  /// The last gate of the last lap is the finish: record the race and hand
  /// over to the victory screen, which celebrates a new record. The line of
  /// the race is offered as the ghost of its course: when it is the fastest
  /// run on that course it is kept, in the cart and with the driver it was
  /// driven in, and the next race there has it to chase.
  finishRace() {
    // Across the line: a clean race finishes its challenge if no tree was hit.
    if (!this.freeDrive) challengeEvent('raceFinished');
    this.finished = true;
    // A drift trial is scored by the style points its run banked, with no
    // clock and no places to record: it has its own way off the course.
    if (this.driftTrial) {
      this.finishTrial();
      return;
    }
    // A time attack lists the player's own time against this course's best,
    // so the best it had to beat is read before this run is recorded into it.
    const previous = this.timeAttack ? loadRecords(this.courseIndex).bestTime : null;
    // A multi-lap race hands its fastest lap to the results board; a
    // one-lap race has no fastest lap of its own to list.
    const fastestLap = this.laps > 1 ? this.fastestLap : null;
    // The race is recorded in the cart and with the driver it was raced in,
    // with its fastest lap, so the records ledger reads them beside the best.
    const result = recordRace(this.courseIndex, this.raceTime, this.splits, {
      skinId: this.skinId,
      monkeyId: this.monkeyId,
      fastestLap
    });
    // The light the race ended in, for the ceremony after it: 0 at noon and
    // 1 at night, which is what decides the fireworks over the clubhouse
    // (see src/scenes/VictoryScene.js).
    result.dark = this.env.darkness;
    result.fastestLap = fastestLap;
    // The race's last few seconds go with the results, for the victory
    // board's replay: the player's cart, the rivals and the ghost line, the
    // checkpoints the race passed and the carts they drove. A free drive
    // keeps no recorded line, so it hands nothing to play back.
    result.replay = this.replayRecorder
      ? this.replayRecorder.finish({
        course: this.courseIndex,
        splits: this.splits.slice(),
        rivals: this.opponents
          ? this.opponents.racers.map((racer) => racer.skin)
          : [],
        ghost: this.ghostOn && this.ghost
          ? {
            skinId: this.ghost.skinId ?? this.skinId,
            monkeyId: this.ghost.monkeyId ?? this.monkeyId
          }
          : null
      })
      : null;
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
        // A championship that is over crowns the top of its table as its
        // champion: a fresh plaque goes up in the hall on the device, with
        // the cart they raced in its own paint, the points they won the cup
        // with and the course this last race was run on.
        if (settled.champion) {
          recordChampion({
            name: settled.champion.name,
            color: settled.champion.color,
            points: settled.champion.points,
            course: this.courseIndex
          });
        }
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
    // A photo finish: a rival home within half a second of the player's time
    // holds the race for a beat before the results board comes up. A race
    // settled by a clear margin, and a time attack with no rival to be within
    // half a second of, race on to the board as before.
    const close = result.placements
      ? result.placements
        .filter((entry) => !entry.isPlayer
          && Math.abs(entry.time - this.raceTime) <= PHOTO_GAP)
        .sort((a, b) => Math.abs(a.time - this.raceTime)
          - Math.abs(b.time - this.raceTime))[0]
      : null;
    if (close) {
      // Every photo finish goes on the results board as a snapshot card of
      // the two racers, their times and the margin between them — the
      // player and the rival whose line was within half a second. The
      // closest finishes are kept on the trophy cabinet's photo shelf (see
      // src/photos.js).
      result.photoFinish = recordPhoto({
        course: this.courseIndex,
        margin: Math.abs(close.time - this.raceTime),
        date: Date.now(),
        racers: [
          {
            name: 'You',
            color: skinById(this.skinId).paint,
            time: this.raceTime,
            isPlayer: true
          },
          { name: close.name, color: close.color, time: close.time, isPlayer: false }
        ]
      });
      this.beginPhotoFinish(result, close);
      return;
    }
    haptic('boost');
    this.game.start(VictoryScene, result);
  }

  /// The last gate of a drift trial: the run is scored by the style points it
  /// banked — and those points go into the clubhouse's wallet as every run's
  /// do — while the score is kept as the course's own trial best, which only
  /// a better score beats. The victory board reads the trial score against
  /// the best it had to beat; there is no time or place to list.
  finishTrial() {
    const trial = recordTrialScore(this.courseIndex, this.score);
    bankStylePoints(this.score);
    const result = {
      dark: this.env.darkness,
      trial: {
        score: this.score,
        best: trial.best,
        previous: trial.previous,
        isBest: trial.isBest
      },
      // The last few seconds of the trial go with the results, for the
      // board's replay: there are no rivals or ghost on this course.
      replay: this.replayRecorder
        ? this.replayRecorder.finish({
          course: this.courseIndex,
          splits: this.splits.slice(),
          rivals: [],
          ghost: null
        })
        : null
    };
    haptic('boost');
    this.game.start(VictoryScene, result);
  }

  /// The line was crossed within half a second of a rival: the race holds
  /// almost still for a beat — the clock and the carts where they crossed —
  /// while the camera drops low beside the line, a flash pops with a shutter
  /// click and the two times show side by side, before the results board
  /// comes up. `result` is the race's record, handed on to the board after
  /// the beat, and `rival` the rival whose time is within half a second.
  beginPhotoFinish(result, rival) {
    this.photo = { result, rival, timer: 0 };
    // The clock holds on the time the line was crossed at, and the place in
    // the pack on the one the crossing left.
    this.updateClockReadout();
    this.updateProgress();
    // The camera eases from where the chase had it to the low spot beside
    // the line, and its eye from where it looked to the cart.
    this.photoView.copy(this.game.camera.position);
    this.photoLook.copy(this.lookAt);
    // The caption's two times side by side: the player's own and the rival's.
    this.photoMineClock.textContent = formatTime(this.raceTime);
    this.photoTheirsName.textContent = rival.name;
    this.photoTheirsClock.textContent = formatTime(rival.time);
    this.photoCard.style.display = 'flex';
    this.photoCard.style.opacity = '0';
    this.photoCard.style.transform = 'scale(0.86)';
    this.photoFlash.style.display = 'block';
    this.photoFlash.style.opacity = '0';
    shutter();
  }

  /// The photo finish's beat: the race holds on the line while the camera
  /// drops low beside it — over the ground, beside the cart, looking across
  /// at the crossing — and the flash pops and fades away; the caption comes
  /// in with the two times side by side. Once the beat runs out the results
  /// board comes up with the race's record, as it always did.
  updatePhotoFinish(dt) {
    const p = this.photo;
    p.timer += dt;
    const s = this.state;
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const camera = this.game.camera;

    // The course carries on around the carts held on the line: the sky and
    // the weather, the wind, the pond and the birds.
    this.env.update(dt);
    if (this.lighthouse) this.lighthouse.update(dt, this.env.darkness, this.env.mist);
    updateCheckpointGlow(this.gates, this.passed, this.raceClock + p.timer, this.env.darkness);
    this.wind.update(dt, this.env, camera);
    this.water.update(dt, this.env, this.wind.strength);
    this.birds.update(dt);
    // The cart's motor settles to a hum at rest and the tune quiets with it.
    this.ambience.update(dt, 0, this.wind.strength, this.electric);
    this.music.update(dt, 0);

    // The camera drops low beside the line: beside the cart on its right,
    // just back from the crossing, its lens just over the ground, looking
    // across at the cart where it crossed.
    const k = 1 - Math.exp(-dt * 6);
    const x = s.x + fz * PHOTO_SIDE - fx * PHOTO_BACK;
    const z = s.z - fx * PHOTO_SIDE - fz * PHOTO_BACK;
    const floor = this.layout.heightAt(x, z) + PHOTO_LOW;
    this.desired.set(x, Math.max(floor, this.groundY + PHOTO_LOW), z);
    this.photoView.lerp(this.desired, k);
    camera.up.copy(this.eyeUp);
    camera.position.copy(this.photoView);
    this.desired.set(
      s.x + fx * PHOTO_FOCUS,
      this.groundY + 0.8,
      s.z + fz * PHOTO_FOCUS
    );
    this.photoLook.lerp(this.desired, k);
    camera.lookAt(this.photoLook);

    // The flash pops off the shutter and fades away behind it.
    if (p.timer < PHOTO_FLASH_IN) {
      this.photoFlash.style.opacity = String(0.85 * (p.timer / PHOTO_FLASH_IN));
    } else if (p.timer < PHOTO_FLASH_IN + PHOTO_FLASH_OUT) {
      const out = (p.timer - PHOTO_FLASH_IN) / PHOTO_FLASH_OUT;
      this.photoFlash.style.opacity = String(0.85 * (1 - out) * (1 - out));
    } else if (this.photoFlash.style.display !== 'none') {
      this.photoFlash.style.opacity = '0';
      this.photoFlash.style.display = 'none';
    }

    // The caption comes in under the flash, its two times side by side.
    const enter = Math.min(1, p.timer / PHOTO_CAPTION_IN);
    const appear = 1 - (1 - enter) * (1 - enter);
    this.photoCard.style.opacity = String(appear);
    this.photoCard.style.transform = `scale(${0.86 + 0.14 * appear})`;

    if (p.timer >= PHOTO_TIME) {
      const result = p.result;
      this.photo = null;
      this.photoFlash.style.display = 'none';
      this.photoCard.style.display = 'none';
      haptic('boost');
      this.game.start(VictoryScene, result);
    }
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

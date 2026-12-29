// The pitch: a football mini game on the golf course. The player's golf cart
// against a rival cart, pushing a big football round a mown pitch between two
// goals of white posts and net — the first to three goals takes the match.
//
// It is chosen as the series on the start screen. Every course lays its own
// pitch: the field is cut into the course picked, its own hills rolling round
// it, its own ponds, bunkers, greens and trees standing out in the grounds
// beside the touchlines. The cart drives as it does on the course — gas,
// brake, reverse and a steering lock that tightens with speed — and the ball
// is kicked by whichever cart drives into it, bouncing off the boards, the
// posts and the goal net. The camera hangs behind the cart on the far side of
// the ball, so the ball stays in view whichever way the cart is pointing.
// Home or Escape goes back to the menu, and Restart or R starts a fresh
// match.

import * as THREE from 'three';
import { Scene, disposeSceneGraph } from '../scene.js';
import { addButton, addText, clearHUD } from '../hud.js';
import { registerIcons } from '../icons.js';
import { haptic } from '../haptics.js';
import { whoosh, pickupBlip, luckJingle, resumeAudio, startTick, horn } from '../sfx.js';
import { createEnvironment } from '../environment.js';
import { createGolfCart, CART_WHEEL_RADIUS } from '../models/golfCart.js';
import { createMonkey } from '../models/monkey.js';
import { skinById, loadSkinId } from '../models/skins.js';
import { monkeyById, loadMonkeyId } from '../models/monkeys.js';
import { ownedLiveryIds } from '../models/liveries.js';
import { DriveInput, hasTouchScreen } from '../controls.js';
import { createLayout, smoothstep, loadCourseIndex } from '../course/layout.js';
import { material } from '../models/parts.js';
import { createAmbience } from '../ambience.js';
import { createMusic } from '../music.js';
import { createPitchSpectators } from '../spectators.js';
import { GoalReplay } from '../goalReplay.js';
import { loadGarageEffects } from '../garage.js';
import { KNOCKOUT_ROUNDS, KNOCKOUT_ROUND_COUNT, loadKnockout, recordKnockoutMatch } from '../knockout.js';
import { recordPitchMatch } from '../scorebook.js';
import { startChallengeMatch, challengePitchGoal, challengePitchFinished } from '../challenges.js';
import { StartScene } from './StartScene.js';

const PI2 = Math.PI * 2;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// The pitch: a mown rectangle on the golf course, its boundary in white and a
// goal at each end. It is a pitch for golf carts — 32 m long and 20 m wide.
const HALF_X = 16; // m from the halfway line to either goal line
const HALF_Z = 10; // m from the middle to either touchline
const LINE = 0.14; // m the painted lines are wide
const GOAL_HALF = 4.0; // m either side of the middle the goal mouth takes
const GOAL_HEIGHT = 2.1; // m the crossbar stands over the grass
const POST = 0.09; // m the posts are thick
const GOAL_DEPTH = 1.7; // m the net runs back behind the goal line
const FLAG_HEIGHT = 1.5; // m the corner flags stand

// Which way round the goals are: the player attacks the red goal at +X and
// defends the blue one at -X.
const PLAYER_GOAL_X = -HALF_X;
const RIVAL_GOAL_X = HALF_X;

// The football: a big ball rolling on the grass, bounced off the carts, the
// boards, the posts and the net.
const BALL_R = 0.62; // m its radius
const BALL_SEAM = 0.05; // of a panel's width cut short so a dark seam shows between panels
const BALL_SKIN = 0.86; // of the radius: the dark skin the panels sit on, well inside them
const BALL_GRAVITY = 16; // m/s² the ball falls at
const BALL_BOUNCE = 0.46; // of its fall the grass gives back at a bounce
const BALL_ROLL = 0.9; // m/s² the grass slows a rolling ball by
const BALL_STOP = 0.2; // m/s under which a rolling ball lies still
const BALL_WALL = 0.72; // of its speed a board or a post gives back
const BALL_AIR = 0.06; // 1/s the air slows it in flight

// The carts: the same drive as on the course — gas, brake, reverse and a
// steering lock that tightens with speed — and solid: a cart that drives
// into the ball kicks it away, into the rival or a post it is pushed out.
const CART_R = 1.15; // m the cart's own radius
const CART_SPACE = 2.0; // m the two carts are kept apart
const ACCEL = 10;
const BRAKE = 15;
const REVERSE_SPEED = 4;
const REVERSE_ACCEL = 4;
const DRAG = 0.3;
const SPEED_CAP = 12.5;
const TURN_RATE = 1.9; // rad/s at full lock
const STEER_MAX_LOW = 0.55; // rad of front-wheel lock at low speed
const STEER_MAX_HIGH = 0.22; // rad at top speed — tighter, steadier
const STEER_RANGE = 8; // m/s the lock narrows over

// The kick: the ball takes more than the cart's own speed into it, so a cart
// rolling at the ball can send it the length of the pitch. A ball driven into
// a cart, though, rebounds softly off its body — only a share of its own
// speed and a share of the cart's push — rather than flying straight back
// down the pitch, so a shot at the rival's cart still leaves the ball in
// play near it.
const KICK_GAIN = 1.55;
const KICK_REBOUND = 0.35; // share of its own speed a ball driven into a cart rebounds with
const KICK_BLOCK = 0.5; // and the share of the cart's own push that rebound takes
const KICK_POP = 0.2; // of its kick the ball climbs off the grass
const KICK_LIFT_MAX = 4.2; // m/s the ball pops up at the most
const KICK_MIN = 1.2; // m/s a kick has to be to pop the ball up at all
const KICK_SLOW = 0.03; // of its speed the cart loses for every m/s it kicks at
const KICK_SLOW_MAX = 0.35; // the most of its speed a kick takes off the cart

// The match: first to three goals; a goal is held for a beat, then the
// kickoff is counted in again. At the kickoff both carts stand in their own
// halves nose to nose over the ball, the rival squarely in front of the
// player and between it and the goal it attacks.
const GOALS_TO_WIN = 3;
const GOAL_HOLD = 1.9; // s a goal is held up before the next kickoff
const COUNT_TIME = 2.4; // s the kickoff is counted in (0.8 s a number)
const GO_TIME = 0.75; // s GO! stays up
const KICKOFF_PLAYER = { x: -7, z: 0 };
const KICKOFF_RIVAL = { x: 7, z: 0 };

// The camera: behind the cart on the far side of it from the ball, swung a
// little off the line so the cart's roof never hides the ball, and always
// kept on the pitch side of the goals.
const CAM_BACK = 8.6; // m behind the cart
const CAM_UP = 4.6; // m over the grass
const CAM_LOOK = 1.1; // m over the grass the camera looks at
const CAM_SIDE = 0.44; // rad the camera swings off the cart-and-ball line

const INK = '#141b26';
const FADED = '#5d6a7a';
const GOLD = '#b7791f';

// The horn on the pitch: the same cheery two-tone toot as on the course, with
// a flare of the headlamps that rattles the rival cart on its springs for a
// breath — and a short cooldown so it stays a toot rather than a siren.
const HORN_COOLDOWN = 0.45; // s between toots
const RATTLE_TIME = 0.7; // s the rival cart is rattled for
const LAMP_FLASH_TIME = 0.4; // s the headlamps flare for

// The goal replay: a goal the player scores is shown again from beside the
// goal it went in at, the last few seconds of the play run back from the
// frames kept for it (see src/goalReplay.js), and cut short with Space or a
// tap on the pitch.
const REPLAY_SPEED = 0.8; // how fast the recording runs back
const REPLAY_TAIL = 0.85; // s the ball plays on into the net after the line
const REPLAY_CAM_X = 1.6; // m behind the goal line the replay camera sits
const REPLAY_CAM_Z = 2.4; // m outside the post it sits
const REPLAY_CAM_UP = 2.1; // m over the grass
const REPLAY_CAM_LOOK = 0.8; // m over the grass it aims at

// The header over the pitch: the score, the round and the controls, kept
// clear of the restart and menu buttons in the top corner. On a panel this
// narrow the buttons crowd the top of the screen: with the height to spare
// the header drops below them, and on a short one it keeps to their left.
const HEADER_NARROW = 800; // px wide below which the corner buttons crowd it
const HEADER_DROP = 80; // px the header drops below the buttons
const HEADER_SHORT = 560; // px tall below which there is no room to drop
const HEADER_INSET = 172; // px kept clear of the buttons on a short panel

export class PitchScene extends Scene {
  create() {
    const root = this.root;
    this.game.camera.up.set(0, 1, 0);

    // The course the pitch is cut into: the one picked on the start screen
    // gives its sky, its weather, its grass, its trees and the rolling
    // grounds its football field is laid in.
    this.courseIndex = loadCourseIndex();
    this.layout = createLayout(this.courseIndex);
    const theme = this.layout.theme;
    this.courseName = this.layout.name;
    this.env = createEnvironment(root, this.game.camera, { theme });

    this.buildPitch(this.layout);
    this.buildBall();
    // The club members round the touchlines: a few small groups out on the
    // mown apron past the white line, watching the ball and cheering a goal
    // in (see src/spectators.js). Dressing only — nothing of the match reads
    // them.
    this.spectators = createPitchSpectators(root, { halfX: HALF_X, halfZ: HALF_Z });

    // Where everything is: the pitch's own metres.
    this.playerScore = 0;
    this.rivalScore = 0;
    // The challenge board reads this match from its kickoff: every pitch
    // challenge still to do starts from nothing again.
    startChallengeMatch();
    // count → play → goal → count … and over once a side has three goals.
    this.phase = 'count';
    this.phaseTimer = COUNT_TIME;
    this.goTimer = 0;
    this.lastCount = '';
    this.bannerShown = '';
    this.kickSound = 0;
    // How long the ball has been pinned against the boards under a cart, and
    // where it last lay free, so a scrum in a corner can never kill the game.
    this.ballStuck = 0;
    this.ballAnchor = { x: 0, z: 0 };
    this.baseFov = this.game.camera.fov;
    this.camDir = new THREE.Vector3(-1, 0, 0);
    this.desired = new THREE.Vector3();
    this.lookAt = new THREE.Vector3();
    this.rollAxis = new THREE.Vector3();
    // The goal replay: the last few seconds of the play kept frame by frame
    // for the player's goals, and played back beside the net they went in at
    // (see src/goalReplay.js).
    this.replay = new GoalReplay();
    this.replayTail = 0;
    this.replayCut = false;
    this.replaySide = 1;

    this.input = { steer: 0, gas: 0, brake: 0, drift: false, wheelie: false };
    this.drive = new DriveInput();
    // The upgrades bought in the clubhouse's tuning garage, read once here:
    // modest gains to the player's top speed and grip, and a body that stays
    // settled on its springs, carried onto the pitch with the rest.
    this.garage = loadGarageEffects();

    // The player's cart in the one they race in, with their driver at the
    // wheel. The rival is the one the club knockout puts up next — a fresh
    // cart, faster and sharper with every round — and is built with the round.
    this.player = this.makeCart(skinById(loadSkinId()), monkeyById(loadMonkeyId()), true);
    this.rival = null;
    this.rivalSkin = null;
    this.setRound(loadKnockout());

    this.buildHud();
    this.hornCooldown = 0;
    this.rattle = 0;
    this.lampFlash = 0;
    this.resetKickoff();
    this.followCamera(0);

    // The course's own sound: wind and birdsong, and the cart's motor with
    // the speed it is going. The club tune plays over it as it does in a race.
    this.ambience = createAmbience();
    this.music = createMusic();
    this.ambience.start();
    this.music.start();

    this.onKey = (event) => {
      if (event.repeat) return;
      if (event.code === 'Space' && this.phase === 'replay') {
        event.preventDefault();
        this.skipReplay();
      } else if (event.code === 'Escape') {
        event.preventDefault();
        this.goHome();
      } else if (event.code === 'KeyH') {
        event.preventDefault();
        this.blowHorn();
      } else if (event.code === 'KeyR') {
        event.preventDefault();
        this.restart();
      } else if ((event.code === 'Enter' || event.code === 'Space') && this.phase === 'over') {
        event.preventDefault();
        this.restart();
      }
    };
    window.addEventListener('keydown', this.onKey);

    // A tap on the pitch, or a click on the canvas, skips a replay too; the
    // buttons in the corners keep their own presses.
    this.onSkipReplay = (event) => {
      if (this.phase !== 'replay') return;
      const target = event.target;
      if (target && target.closest && target.closest('button')) return;
      this.skipReplay();
    };
    window.addEventListener('pointerdown', this.onSkipReplay);

    // A browser starts no audio before the first gesture; unlock it then.
    this.onFirstInput = () => {
      resumeAudio();
      this.ambience.start();
      this.music.start();
      window.removeEventListener('keydown', this.onFirstInput);
      window.removeEventListener('pointerdown', this.onFirstInput);
    };
    window.addEventListener('keydown', this.onFirstInput);
    window.addEventListener('pointerdown', this.onFirstInput);
  }

  // ----- The pitch -----

  /// The pitch on the course: the course's own grounds rolling round it with
  /// its ponds, its bunkers and its greens beside the touchlines, the fairway
  /// mown in bands for the pitch, the white lines and the centre circle, the
  /// goals with their nets and the corner flags.
  buildPitch(layout) {
    const root = this.root;
    const theme = layout.theme;

    // The course's grounds round the pitch: its own hills, its own hazards
    // set out in them and its own skyline far off in the fog, so every course
    // plays its football in its own corner of the course.
    const grounds = buildGrounds(root, layout);

    // The pitch: a mown fairway in wide bands across its length, the
    // colours of the course it is cut from.
    const width = HALF_X * 2 + 4;
    const depth = HALF_Z * 2 + 4;
    const geometry = new THREE.PlaneGeometry(width, depth, 72, 44);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    const colors = new Float32Array(position.count * 3);
    const bright = new THREE.Color(theme.fairway);
    const dark = new THREE.Color(theme.stripe);
    const band = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const isBright = Math.floor((x + width / 2) / 4) % 2 === 0;
      band.copy(isBright ? bright : dark);
      colors[i * 3] = band.r;
      colors[i * 3 + 1] = band.g;
      colors[i * 3 + 2] = band.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const pitch = new THREE.Mesh(geometry, material('#ffffff', 0.95, { vertexColors: true }));
    root.add(pitch);

    // The lines in white paint: the touchlines and the goal lines, the
    // halfway line and the centre circle.
    const lineMat = material('#f7f4ea', 0.85);
    const line = (w, d, x, z) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), lineMat);
      strip.position.set(x, 0.02, z);
      root.add(strip);
    };
    line(HALF_X * 2 + LINE, LINE, 0, HALF_Z);
    line(HALF_X * 2 + LINE, LINE, 0, -HALF_Z);
    line(LINE, HALF_Z * 2 + LINE, HALF_X, 0);
    line(LINE, HALF_Z * 2 + LINE, -HALF_X, 0);
    line(LINE, HALF_Z * 2, 0, 0);
    const circle = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.1 + LINE, 40), lineMat);
    circle.rotation.x = -Math.PI / 2;
    circle.position.y = 0.03;
    root.add(circle);

    // The goal mouths, each in its own colour: the red one the player
    // attacks, the blue one the player defends.
    const mouth = (x, colour) => {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.025, GOAL_HALF * 2),
        material(colour, 0.6)
      );
      strip.position.set(x, 0.032, 0);
      root.add(strip);
    };
    mouth(RIVAL_GOAL_X, '#d94b4b');
    mouth(PLAYER_GOAL_X, '#2d6cdf');

    // The goals: a post at each side, a crossbar over them and a net behind.
    this.buildGoal(RIVAL_GOAL_X, 1);
    this.buildGoal(PLAYER_GOAL_X, -1);

    // The corner flags where the lines meet.
    const flagPole = material('#f6f4ec', 0.5);
    const flagCloth = material('#ffcf3d', 0.6, { side: THREE.DoubleSide });
    for (const x of [-HALF_X, HALF_X]) {
      for (const z of [-HALF_Z, HALF_Z]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, FLAG_HEIGHT, 6), flagPole);
        pole.position.set(x, FLAG_HEIGHT / 2, z);
        root.add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), flagCloth);
        flag.position.set(x + 0.26, FLAG_HEIGHT - 0.16, z);
        root.add(flag);
      }
    }

    // The course's own hazards out in its grounds beside the pitch — its
    // ponds, its bunkers and its greens with their pins — and its own trees
    // beyond them.
    buildHazards(root, layout, grounds);
    buildWoods(root, layout, grounds, this.courseIndex);
  }

  /// One goal: a post at each side of the mouth, a crossbar over them, and a
  /// net drawn behind, over the top and down both sides.
  buildGoal(x, side) {
    const root = this.root;
    const white = material('#f7f5ee', 0.4);
    for (const z of [-GOAL_HALF, GOAL_HALF]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(POST, POST, GOAL_HEIGHT, 10), white);
      post.position.set(x, GOAL_HEIGHT / 2, z);
      root.add(post);
    }
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(POST, POST, GOAL_HALF * 2, 10),
      white
    );
    bar.rotation.x = Math.PI / 2;
    bar.position.set(x, GOAL_HEIGHT, 0);
    root.add(bar);

    const netMat = new THREE.MeshBasicMaterial({
      map: netTexture(),
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF * 2, GOAL_HEIGHT), netMat);
    back.rotation.y = Math.PI / 2;
    back.position.set(x + side * GOAL_DEPTH, GOAL_HEIGHT / 2, 0);
    root.add(back);
    for (const z of [-GOAL_HALF, GOAL_HALF]) {
      const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT), netMat);
      sideNet.position.set(x + side * GOAL_DEPTH / 2, GOAL_HEIGHT / 2, z);
      root.add(sideNet);
    }
    const top = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HALF * 2), netMat);
    top.rotation.x = -Math.PI / 2;
    top.position.set(x + side * GOAL_DEPTH / 2, GOAL_HEIGHT, 0);
    root.add(top);
  }

  /// The football and the soft shadow it drops on the grass.
  buildBall() {
    const mesh = new THREE.Mesh(
      footballGeometry(BALL_R),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })
    );
    // The dark skin under the panels: seen through the seams between them it
    // is the stitching the ball is made of, and it keeps the ball solid
    // between the panels rather than see-through.
    const skin = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R * BALL_SKIN, 20, 14),
      new THREE.MeshStandardMaterial({ color: '#191b21', roughness: 0.85 })
    );
    mesh.add(skin);
    this.root.add(mesh);
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(BALL_R, 20),
      new THREE.MeshBasicMaterial({
        map: blobTexture(),
        color: '#0a1408',
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.035;
    this.root.add(shadow);
    this.ball = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, mesh, shadow };
    mesh.position.set(0, BALL_R, 0);
  }

  // ----- The carts -----

  makeCart(skin, monkey, isPlayer) {
    const kart = createGolfCart(skin, ownedLiveryIds());
    (kart.parts ?? kart.group).add(createMonkey(monkey ?? skin.monkey));
    this.root.add(kart.group);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 2.9),
      new THREE.MeshBasicMaterial({
        map: blobTexture(),
        color: '#0a1408',
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      })
    );
    shadow.rotation.order = 'YXZ';
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    this.root.add(shadow);
    return { kart, shadow, isPlayer, x: 0, z: 0, heading: 0, speed: 0, steer: 0, reversing: false };
  }

  // ----- The match -----

  resetKickoff() {
    // A fresh kickoff starts a fresh recording: no replay ever shows play
    // from before it.
    if (this.replay) this.replay.clear();
    this.replayTail = 0;
    this.showReplayHint(false);
    const b = this.ball;
    b.x = 0;
    b.y = BALL_R;
    b.z = 0;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    this.ballStuck = 0;
    this.ballAnchor.x = 0;
    this.ballAnchor.z = 0;
    // The carts back in their own halves, nose to nose over the ball: the
    // rival squarely in front of the player, between it and the goal.
    this.placeCartAt(this.player, KICKOFF_PLAYER.x, KICKOFF_PLAYER.z, Math.PI / 2);
    this.placeCartAt(this.rival, KICKOFF_RIVAL.x, KICKOFF_RIVAL.z, -Math.PI / 2);
  }

  placeCartAt(cart, x, z, heading) {
    cart.x = x;
    cart.z = z;
    cart.heading = heading;
    cart.speed = 0;
    cart.steer = 0;
    cart.reversing = false;
    this.placeCart(cart, 0);
  }

  /// One frame of the whole game: the sky and weather, the carts, the ball
  /// and the camera, with the kickoff counted in, the goals held and the
  /// match over holding where it finished.
  update(dt) {
    this.env.update(dt);
    this.kickSound = Math.max(0, this.kickSound - dt);
    // The horn's cooldown, the rival's rattle and the headlamps' flare run
    // down on their own timers.
    if (this.hornCooldown > 0) this.hornCooldown = Math.max(0, this.hornCooldown - dt);
    if (this.rattle > 0) this.rattle = Math.max(0, this.rattle - dt);
    if (this.lampFlash > 0) this.lampFlash = Math.max(0, this.lampFlash - dt / LAMP_FLASH_TIME);
    const input = this.drive.read(this.input);

    if (this.phase === 'count') {
      this.phaseTimer -= dt;
      this.countTick();
      if (this.phaseTimer <= 0) {
        this.phase = 'play';
        this.goTimer = GO_TIME;
        this.setBanner('GO!', '#ffd43b');
        startTick(true);
        haptic('go');
      }
      this.placeCart(this.player, 0);
      this.placeCart(this.rival, 0);
    } else if (this.phase === 'play') {
      this.goTimer = Math.max(0, this.goTimer - dt);
      this.driveCart(this.player, input, dt);
      this.driveRival(dt);
      this.separateCarts();
      this.stepBall(dt);
      this.containBall();
      this.kickBall(this.player);
      this.kickBall(this.rival);
      this.containBall();
      // The last few seconds of the play are kept for the goal replay.
      this.replay.record(dt, this.ball, this.player, this.rival);
      this.checkGoal();
      this.freePinnedBall(dt);
      this.placeCart(this.player, dt);
      this.placeCart(this.rival, dt);
    } else if (this.phase === 'goal') {
      this.phaseTimer -= dt;
      // The ball settles in the net while the goal is held up, and the
      // carts roll to a stop on the pitch.
      const idle = { steer: 0, gas: 0, brake: 0 };
      this.driveCart(this.player, idle, dt);
      this.driveCart(this.rival, idle, dt, this.round);
      this.separateCarts();
      this.stepBall(dt);
      this.containBall();
      this.placeCart(this.player, dt);
      this.placeCart(this.rival, dt);
      if (this.phaseTimer <= 0) this.afterGoal();
    } else if (this.phase === 'replay') {
      this.updateReplay(dt);
    } else {
      this.placeCart(this.player, 0);
      this.placeCart(this.rival, 0);
    }

    if (this.bannerShown === 'GO!' && this.goTimer <= 0 && this.phase === 'play') {
      this.setBanner('');
    }

    if (this.phase === 'replay') this.replayCamera(dt);
    else this.followCamera(dt);
    this.animateBall(dt);
    // The spectators round the touchlines: they follow the ball across the
    // pitch, waving their pennants, and jump and cheer as a goal goes in.
    this.spectators.update(dt, this.ball, this.phase === 'goal' || this.phase === 'replay');

    // The course's own sound: the motor hum follows the player's pace, and
    // the club tune plays over the wind and the birdsong.
    const pace = clamp(Math.abs(this.player.speed) / SPEED_CAP, 0, 1);
    this.ambience.update(dt, pace, 0.35);
    this.music.update(dt, 0);
  }

  /// Counts the kickoff in over the pitch: three, two, one, a beat each.
  countTick() {
    const t = this.phaseTimer;
    let text = '';
    if (t > (COUNT_TIME * 2) / 3) text = '3';
    else if (t > COUNT_TIME / 3) text = '2';
    else if (t > 0) text = '1';
    if (text === this.lastCount) return;
    this.lastCount = text;
    if (!text) return;
    this.setBanner(text, '#ffd43b');
    startTick(false);
    haptic('tick');
  }

  /// Drives one cart by its input: gas, brake, reverse and the steering lock
  /// that tightens with speed, kept on the pitch. `tune` is the knockout
  /// round's rival's own pace and sharpness — the player's cart rolls at its
  /// own when it is left out.
  driveCart(cart, input, dt, tune = null) {
    // The garage's upgrades carry onto the pitch with the player's cart: the
    // motor lifts its top speed and the tyres hold its turn tighter, while
    // the rival drives to the round's own tune.
    const upgrades = cart.isPlayer ? this.garage : null;
    const accelRate = tune ? tune.accel : ACCEL;
    const topSpeed = (tune ? tune.speed : SPEED_CAP) * (upgrades ? upgrades.topSpeed : 1);
    const turnRate = (tune ? tune.turn : TURN_RATE) * (upgrades ? upgrades.grip : 1);
    const steerRate = tune ? tune.steer : 12;
    let accel = input.gas * accelRate - cart.speed * DRAG;
    if (input.brake > 0) {
      accel -= input.brake * (cart.speed > 0.5 ? BRAKE : REVERSE_ACCEL);
    }
    cart.speed = clamp(cart.speed + accel * dt, -REVERSE_SPEED, topSpeed);
    cart.steer += (input.steer - cart.steer) * (1 - Math.exp(-dt * steerRate));
    const grip = smoothstep(0, 4, Math.abs(cart.speed));
    cart.heading -= cart.steer * turnRate * grip * Math.sign(cart.speed) * dt;

    const x = cart.x + Math.sin(cart.heading) * cart.speed * dt;
    const z = cart.z + Math.cos(cart.heading) * cart.speed * dt;
    const clampedX = clamp(x, -HALF_X + CART_R, HALF_X - CART_R);
    const clampedZ = clamp(z, -HALF_Z + CART_R, HALF_Z - CART_R);
    // Up against the boards the cart scrubs off its speed rather than
    // grinding along them at full tilt.
    if (clampedX !== x || clampedZ !== z) {
      cart.speed *= Math.exp(-dt * 5);
    }
    cart.x = clampedX;
    cart.z = clampedZ;
  }

  /// The rival's mind: it goes for the ball, getting behind it on the line
  /// from the player's goal through it, and drives it at that goal. It backs
  /// out when the spot is behind it — holding the reverse until its nose is
  /// round, so it never rocks on the spot — and eases off into a turn.
  driveRival(dt) {
    const r = this.rival;
    const b = this.ball;
    // The point behind the ball from the goal the rival attacks (-X): the
    // rival lines up there and drives through the ball towards that goal.
    const gx = b.x - PLAYER_GOAL_X;
    const gz = b.z;
    const gl = Math.hypot(gx, gz) || 1;
    const gap = BALL_R + CART_R + 0.2;
    const aimX = b.x + (gx / gl) * gap;
    const aimZ = b.z + (gz / gl) * gap;
    // Close to the mark, it simply drives at the far side of the ball.
    const behind = Math.hypot(aimX - r.x, aimZ - r.z);
    const tx = behind > 0.7 ? aimX : b.x;
    const tz = behind > 0.7 ? aimZ : b.z;
    const want = Math.atan2(tx - r.x, tz - r.z);
    const diff = angleDelta(want, r.heading);

    // Backing out has hysteresis: once reversing it backs the whole way
    // round, and only takes to reverse again when the mark is well behind.
    if (r.reversing) {
      if (Math.abs(diff) < 0.8) r.reversing = false;
    } else if (Math.abs(diff) > 2.0) {
      r.reversing = true;
    }

    const input = { steer: 0, gas: 0, brake: 0 };
    const tune = this.round;
    if (r.reversing) {
      // In reverse the steering works the other way round: turn the wheel
      // with the difference and the nose swings round towards the mark.
      input.brake = 1;
      input.steer = clamp(diff * tune.aim, -1, 1);
    } else {
      input.gas = Math.abs(diff) > 0.5 ? tune.ease : 1;
      input.steer = -clamp(diff * tune.aim, -1, 1);
    }
    this.driveCart(r, input, dt, tune);
  }

  /// Sets the pitch to the round of the club knockout the run stands at: the
  /// rival that round puts up — in its own paint and driver, quicker and
  /// sharper with every round — and the line over the pitch naming the round
  /// and who is up. A fresh round swaps the rival's cart for the new one.
  setRound(state) {
    this.knockout = state;
    this.roundIndex = Math.min(Math.max(state.round | 0, 0), KNOCKOUT_ROUND_COUNT - 1);
    this.round = KNOCKOUT_ROUNDS[this.roundIndex];
    if (this.rivalSkin !== this.round.skin) {
      if (this.rival) {
        this.root.remove(this.rival.kart.group);
        disposeSceneGraph(this.rival.kart.group);
        this.root.remove(this.rival.shadow);
        disposeSceneGraph(this.rival.shadow);
      }
      this.rival = this.makeCart(skinById(this.round.skin), null, false);
      this.rivalSkin = this.round.skin;
    }
    if (this.ruleText) {
      this.ruleText.textContent = `${this.round.name} · vs ${this.round.rival} · first to ${GOALS_TO_WIN}`;
    }
  }

  /// Pushes the two carts apart when they drive into one another, taking a
  /// little speed off each of them for the shove.
  separateCarts() {
    const p = this.player;
    const r = this.rival;
    const dx = r.x - p.x;
    const dz = r.z - p.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= CART_SPACE * CART_SPACE) return;
    const d = Math.sqrt(d2) || 0.001;
    const nx = dx / d;
    const nz = dz / d;
    const push = (CART_SPACE - d) / 2;
    p.x -= nx * push;
    p.z -= nz * push;
    r.x += nx * push;
    r.z += nz * push;
    p.x = clamp(p.x, -HALF_X + CART_R, HALF_X - CART_R);
    p.z = clamp(p.z, -HALF_Z + CART_R, HALF_Z - CART_R);
    r.x = clamp(r.x, -HALF_X + CART_R, HALF_X - CART_R);
    r.z = clamp(r.z, -HALF_Z + CART_R, HALF_Z - CART_R);

    const pvx = Math.sin(p.heading) * p.speed;
    const pvz = Math.cos(p.heading) * p.speed;
    const rvx = Math.sin(r.heading) * r.speed;
    const rvz = Math.cos(r.heading) * r.speed;
    const closing = (pvx - rvx) * nx + (pvz - rvz) * nz;
    if (closing > 0.5) {
      const keep = Math.max(0.7, 1 - closing * 0.02);
      p.speed *= keep;
      r.speed *= keep;
    }
  }

  /// One frame of the football: gravity, the bounce on the grass, then the
  /// roll and the grass slowing it to a stop.
  stepBall(dt) {
    const b = this.ball;
    b.vy -= BALL_GRAVITY * dt;
    const air = Math.exp(-dt * BALL_AIR);
    b.vx *= air;
    b.vz *= air;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;

    if (b.y <= BALL_R) {
      b.y = BALL_R;
      if (b.vy < -1.6) {
        b.vy = -b.vy * BALL_BOUNCE;
      } else {
        b.vy = 0;
        const speed = Math.hypot(b.vx, b.vz);
        if (speed > 0.0001) {
          const slow = Math.min(speed, BALL_ROLL * dt);
          b.vx -= (b.vx / speed) * slow;
          b.vz -= (b.vz / speed) * slow;
          if (Math.hypot(b.vx, b.vz) < BALL_STOP) {
            b.vx = 0;
            b.vz = 0;
          }
        }
      }
    }
  }

  /// The ball against the pitch: the boards along the touchlines, the goal
  /// lines outside the mouths, the posts, and the net behind each goal.
  containBall() {
    const b = this.ball;

    if (b.z > HALF_Z - BALL_R) {
      b.z = HALF_Z - BALL_R;
      if (b.vz > 0) b.vz = -b.vz * BALL_WALL;
    } else if (b.z < -HALF_Z + BALL_R) {
      b.z = -HALF_Z + BALL_R;
      if (b.vz < 0) b.vz = -b.vz * BALL_WALL;
    }

    // The posts: a ball struck against one bounces off it.
    for (const side of [-1, 1]) {
      for (const zSide of [-1, 1]) {
        const px = side * HALF_X;
        const pz = zSide * GOAL_HALF;
        const dx = b.x - px;
        const dz = b.z - pz;
        const reach = BALL_R + POST;
        const d2 = dx * dx + dz * dz;
        if (d2 >= reach * reach) continue;
        const d = Math.sqrt(d2) || 0.001;
        const nx = dx / d;
        const nz = dz / d;
        b.x = px + nx * reach;
        b.z = pz + nz * reach;
        const into = b.vx * nx + b.vz * nz;
        if (into < 0) {
          b.vx -= nx * into * (1 + BALL_WALL);
          b.vz -= nz * into * (1 + BALL_WALL);
        }
      }
    }

    // The goal lines: through the mouth the ball may pass into the net;
    // outside it the line is a board.
    for (const side of [-1, 1]) {
      const over = side * b.x;
      if (over <= 0) continue;
      if (Math.abs(b.z) < GOAL_HALF) {
        // In the mouth and behind the line: the net catches it.
        if (over > HALF_X + GOAL_DEPTH - BALL_R) {
          b.x = side * (HALF_X + GOAL_DEPTH - BALL_R);
          if (side * b.vx > 0) b.vx = -b.vx * 0.25;
        }
        if (over > HALF_X && Math.abs(b.z) > GOAL_HALF - BALL_R) {
          b.z = Math.sign(b.z) * (GOAL_HALF - BALL_R);
          b.vz = 0;
        }
      } else if (over > HALF_X - BALL_R) {
        b.x = side * (HALF_X - BALL_R);
        if (side * b.vx > 0) b.vx = -b.vx * BALL_WALL;
      }
    }
  }

  /// A cart driving into the ball kicks it away: the ball takes more than
  /// the cart's own speed into it, pops up a little off the grass, and the
  /// cart loses a touch of its pace for the hit. A quiet knock keeps the
  /// noise to one a frame at most while the cart is against the ball.
  kickBall(cart) {
    const b = this.ball;
    const dx = b.x - cart.x;
    const dz = b.z - cart.z;
    const reach = BALL_R + CART_R;
    const d2 = dx * dx + dz * dz;
    if (d2 >= reach * reach) return;
    const d = Math.sqrt(d2) || 0.001;
    const nx = dx / d;
    const nz = dz / d;
    // Push the ball out of the cart.
    b.x = cart.x + nx * reach;
    b.z = cart.z + nz * reach;
    const cvx = Math.sin(cart.heading) * cart.speed;
    const cvz = Math.cos(cart.heading) * cart.speed;
    // How fast the cart is driving into the ball and how fast the ball is
    // driving into the cart, both along the line from the cart to the ball.
    const cartIn = (cvx * nx + cvz * nz);
    const ballIn = b.vx * nx + b.vz * nz;
    const rel = cartIn - ballIn;
    if (rel <= 0.1) return;
    // The cart's push carries the ball away at a kick's gain; a ball driven
    // into the cart rebounds softly off it instead of flying straight back.
    const after = ballIn >= 0
      ? ballIn + rel * KICK_GAIN
      : -ballIn * KICK_REBOUND + Math.max(0, cartIn) * KICK_BLOCK;
    const change = after - ballIn;
    b.vx += nx * change;
    b.vz += nz * change;
    if (rel > KICK_MIN) {
      b.vy = Math.max(b.vy, Math.min(KICK_LIFT_MAX, rel * KICK_POP));
    }
    cart.speed *= 1 - Math.min(KICK_SLOW_MAX, rel * KICK_SLOW);

    if (this.kickSound <= 0 && rel > 0.8) {
      this.kickSound = 0.22;
      if (rel > 3) {
        whoosh(0.16, 1.1);
        haptic('impact');
      } else {
        startTick(false);
      }
    }
  }

  /// A ball pinned against the boards under a cart for a moment is squeezed
  /// out: it drops loose at the nearest spot clear of both carts with a
  /// nudge away from them, so a scrum in a corner never stalls the match.
  freePinnedBall(dt) {
    const b = this.ball;
    const reach = BALL_R + CART_R + 0.05;
    const pinned = Math.abs(b.x) > HALF_X - BALL_R - 0.08
      || Math.abs(b.z) > HALF_Z - BALL_R - 0.08;
    const touching = Math.hypot(b.x - this.player.x, b.z - this.player.z) < reach
      || Math.hypot(b.x - this.rival.x, b.z - this.rival.z) < reach;
    if (!pinned || !touching) {
      this.ballStuck = 0;
      this.ballAnchor.x = b.x;
      this.ballAnchor.z = b.z;
      return;
    }
    if (Math.hypot(b.x - this.ballAnchor.x, b.z - this.ballAnchor.z) > 0.25) {
      this.ballStuck = 0;
      this.ballAnchor.x = b.x;
      this.ballAnchor.z = b.z;
      return;
    }
    this.ballStuck += dt;
    if (this.ballStuck < 1) return;
    this.ballStuck = 0;
    for (let ring = 1; ring <= 40; ring++) {
      for (let a = 0; a < 16; a++) {
        const angle = (a / 16) * Math.PI * 2;
        const x = clamp(b.x + Math.cos(angle) * ring * 0.25, -HALF_X + BALL_R, HALF_X - BALL_R);
        const z = clamp(b.z + Math.sin(angle) * ring * 0.25, -HALF_Z + BALL_R, HALF_Z - BALL_R);
        if (Math.hypot(x - this.player.x, z - this.player.z) < BALL_R + CART_R + 0.1) continue;
        if (Math.hypot(x - this.rival.x, z - this.rival.z) < BALL_R + CART_R + 0.1) continue;
        b.x = x;
        b.z = z;
        b.vx = Math.cos(angle) * 2.5;
        b.vz = Math.sin(angle) * 2.5;
        b.vy = Math.max(b.vy, 0.6);
        return;
      }
    }
  }

  /// A goal: the ball's whole self over a goal line inside the mouth.
  checkGoal() {
    const b = this.ball;
    if (Math.abs(b.z) > GOAL_HALF || b.y > GOAL_HEIGHT) return;
    if (b.x > HALF_X + 0.06) this.scoreGoal(true);
    else if (b.x < -HALF_X - 0.06) this.scoreGoal(false);
  }

  scoreGoal(byPlayer) {
    if (this.phase !== 'play') return;
    if (byPlayer) this.playerScore++;
    else this.rivalScore++;
    // The challenge board hears of every goal the moment it goes in: the
    // player's fills the hat-trick count, the rival's breaks the clean sheet.
    challengePitchGoal(byPlayer);
    this.refreshScore();
    this.setBanner(byPlayer ? 'GOAL!' : 'RIVAL GOAL', byPlayer ? '#ffd43b' : '#ff9c8a');
    if (byPlayer) {
      // The player's goal is shown again from beside the net, and Space or a
      // tap cuts it short for the kickoff.
      this.startReplay();
      luckJingle();
      haptic('go');
    } else {
      this.phase = 'goal';
      this.phaseTimer = GOAL_HOLD;
      pickupBlip();
      haptic('jolt');
    }
    whoosh(0.28, 0.9);
  }

  /// After a goal is held: the next kickoff, or the results board when a
  /// side has its three.
  afterGoal() {
    if (this.playerScore >= GOALS_TO_WIN || this.rivalScore >= GOALS_TO_WIN) {
      this.showResults();
      return;
    }
    this.resetKickoff();
    this.phase = 'count';
    this.phaseTimer = COUNT_TIME;
    this.lastCount = '';
    this.setBanner('');
    this.followCamera(0);
  }

  // ----- The goal replay -----

  /// Starts showing the player's goal again: the last few seconds kept in the
  /// recording run back from beside the goal the ball went in at, and the
  /// ball carries on into the net for a breath after the line (see
  /// updateReplay). Space or a tap cuts it short (see skipReplay).
  startReplay() {
    this.replay.begin();
    this.replaySide = this.ball.z >= 0 ? 1 : -1;
    this.replayTail = 0;
    this.replayCut = true;
    this.phase = 'replay';
    this.showReplayHint(true);
    // Straight to the first frame of the recording, so the cut lands on the
    // replay's start rather than a frame of the goal on the line.
    this.applyReplayFrame(this.replay.seek(0), 0);
  }

  /// Cuts the replay short for the next kickoff — Space on a keyboard, or a
  /// tap on the pitch.
  skipReplay() {
    if (this.phase !== 'replay') return;
    this.endReplay();
  }

  /// Ends the replay: the banner goes, and the match carries on to the next
  /// kickoff or the results board.
  endReplay() {
    this.showReplayHint(false);
    this.replayTail = 0;
    this.setBanner('');
    this.afterGoal();
    this.followCamera(0);
  }

  /// One frame of the replay: the recording runs back at a shade under real
  /// time; once it reaches the goal the last frame is held and the ball plays
  /// on into the net by itself for a breath while the carts stand where the
  /// recording left them.
  updateReplay(dt) {
    const replay = this.replay;
    if (this.replayTail <= 0) {
      replay.time += dt * REPLAY_SPEED;
      if (replay.time < replay.duration) {
        this.applyReplayFrame(replay.seek(replay.time), dt);
        return;
      }
      this.applyReplayFrame(replay.seek(replay.duration), 0);
      this.player.speed = 0;
      this.rival.speed = 0;
      this.replayTail = REPLAY_TAIL;
      return;
    }
    this.replayTail -= dt;
    if (this.replayTail <= 0) {
      this.endReplay();
      return;
    }
    this.stepBall(dt);
    this.containBall();
    this.placeCart(this.player, dt);
    this.placeCart(this.rival, dt);
  }

  /// Draws the ball and both carts exactly where the recorded sample has
  /// them, wheels and springs and all.
  applyReplayFrame(frame, dt) {
    const b = this.ball;
    b.x = frame.bx;
    b.y = frame.by;
    b.z = frame.bz;
    b.vx = frame.bvx;
    b.vy = frame.bvy;
    b.vz = frame.bvz;
    const p = this.player;
    p.x = frame.px;
    p.z = frame.pz;
    p.heading = frame.ph;
    p.speed = frame.ps;
    p.steer = frame.pst;
    const r = this.rival;
    r.x = frame.rx;
    r.z = frame.rz;
    r.heading = frame.rh;
    r.speed = frame.rs;
    r.steer = frame.rst;
    this.placeCart(p, dt);
    this.placeCart(r, dt);
  }

  /// The replay camera: low beside the post of the goal the ball went in at,
  /// cutting straight to it and then turning with the ball all the way in.
  replayCamera(dt) {
    const camera = this.game.camera;
    const b = this.ball;
    const k = this.replayCut ? 1 : 1 - Math.exp(-dt * 5);
    this.replayCut = false;
    this.desired.set(
      RIVAL_GOAL_X + REPLAY_CAM_X,
      REPLAY_CAM_UP,
      this.replaySide * (GOAL_HALF + REPLAY_CAM_Z)
    );
    camera.position.lerp(this.desired, k);
    this.lookAt.set(b.x, Math.max(REPLAY_CAM_LOOK, b.y), b.z);
    camera.lookAt(this.lookAt);
  }

  /// Shows or hides the word under the banner naming how to cut a replay
  /// short.
  showReplayHint(on) {
    if (this.replayHint) this.replayHint.style.display = on ? 'block' : 'none';
  }

  // ----- Drawing the carts and the ball -----

  /// Draws one cart where its driving has left it: its wheels turning and
  /// steering with it, and its body leaning on its springs into a turn.
  placeCart(cart, dt) {
    const { kart } = cart;
    kart.group.position.set(cart.x, 0, cart.z);
    kart.group.rotation.set(0, cart.heading, 0);

    const lockT = smoothstep(0, STEER_RANGE, Math.abs(cart.speed));
    const wheelAngle = cart.steer * (STEER_MAX_LOW + (STEER_MAX_HIGH - STEER_MAX_LOW) * lockT);
    for (const pivot of kart.frontPivots) pivot.rotation.y = -wheelAngle;
    if (dt > 0) {
      for (const spin of kart.spins) spin.rotation.x += (cart.speed * dt) / CART_WHEEL_RADIUS;
    }
    if (kart.steeringWheel) kart.steeringWheel.rotation.z = -cart.steer * 1.2;
    if (kart.setSuspension) {
      // The springs bought in the garage keep the player's body settled in
      // a turn: the cart leans on them less as they are upgraded.
      const lean = cart.isPlayer ? this.garage.lean : 1;
      let heave = 0;
      let roll = clamp(-cart.steer * cart.speed * 0.006, -0.08, 0.08) * lean;
      let pitch = 0;
      if (!cart.isPlayer && this.rattle > 0) {
        // The horn rattled the rival: its body trembles on its springs for a
        // breath, rocking and bouncing where it stands.
        const k = this.rattle / RATTLE_TIME;
        const shake = Math.sin(this.rattle * 62) * k;
        heave = Math.abs(shake) * 0.05;
        roll += shake * 0.075;
        pitch = -shake * 0.05;
      }
      kart.setSuspension(heave, roll, pitch);
    }
    // The horn's flare: the player's headlamps brighten for a breath with
    // the toot, so the blast reads on the cart in daylight as well as dark.
    const lamps = kart.headlightMaterial;
    if (lamps) lamps.emissiveIntensity = 0.7 + (cart.isPlayer ? this.lampFlash * 2.4 : 0);
    cart.shadow.position.set(cart.x, 0.04, cart.z);
    cart.shadow.rotation.y = cart.heading;
  }

  /// The cart's horn on the pitch: the cheery two-tone toot, a flare of the
  /// headlamps and a breath of rattle through the rival cart's springs. A
  /// short cooldown keeps it a toot rather than a siren.
  blowHorn() {
    if (this.hornCooldown > 0) return;
    this.hornCooldown = HORN_COOLDOWN;
    this.rattle = RATTLE_TIME;
    this.lampFlash = 1;
    horn();
    haptic('horn');
  }

  /// Draws the ball where it is and rolls it over the grass with the way it
  /// is travelling; its shadow shrinks and fades as it lifts off.
  animateBall(dt) {
    const b = this.ball;
    b.mesh.position.set(b.x, b.y, b.z);
    const speed = Math.hypot(b.vx, b.vz);
    if (speed > 0.001 && dt > 0) {
      this.rollAxis.set(b.vz, 0, -b.vx).normalize();
      b.mesh.rotateOnWorldAxis(this.rollAxis, (speed * dt) / BALL_R);
    }
    b.shadow.position.set(b.x, 0.035, b.z);
    const lift = Math.max(0, b.y - BALL_R);
    const k = 1 / (1 + lift * 0.9);
    b.shadow.scale.setScalar(Math.max(0.45, k));
    b.shadow.material.opacity = 0.38 * Math.max(0.25, 1 - lift * 0.5);
  }

  /// The camera hangs behind the cart, on the far side of it from the ball,
  /// and looks at a point between the cart and the ball — so the ball stays
  /// in the picture whichever way the cart is pointing.
  followCamera(dt) {
    const s = this.player;
    const b = this.ball;
    const camera = this.game.camera;
    const dx = b.x - s.x;
    const dz = b.z - s.z;
    const d = Math.hypot(dx, dz);

    let wantX;
    let wantZ;
    if (d > 2.4) {
      wantX = -dx / d;
      wantZ = -dz / d;
    } else {
      wantX = -Math.sin(s.heading);
      wantZ = -Math.cos(s.heading);
    }
    const k = dt > 0 ? 1 - Math.exp(-dt * 4) : 1;
    this.camDir.x += (wantX - this.camDir.x) * k;
    this.camDir.z += (wantZ - this.camDir.z) * k;
    const len = Math.hypot(this.camDir.x, this.camDir.z) || 1;
    this.camDir.x /= len;
    this.camDir.z /= len;

    // Swung a little off the straight line behind the cart, so the ball is
    // never hidden behind the cart's roof.
    const sideX = this.camDir.x * Math.cos(CAM_SIDE) - this.camDir.z * Math.sin(CAM_SIDE);
    const sideZ = this.camDir.x * Math.sin(CAM_SIDE) + this.camDir.z * Math.cos(CAM_SIDE);
    this.desired.set(
      s.x + sideX * CAM_BACK,
      CAM_UP + Math.min(2.6, d * 0.06),
      s.z + sideZ * CAM_BACK
    );
    camera.position.lerp(this.desired, k);
    // Stay on the pitch side of the goal lines, so the camera never sits in
    // the net looking out through it.
    camera.position.x = clamp(camera.position.x, -HALF_X + 0.3, HALF_X - 0.3);
    if (camera.position.y < 1.8) camera.position.y = 1.8;
    this.lookAt.set(
      s.x + (b.x - s.x) * 0.62,
      CAM_LOOK,
      s.z + (b.z - s.z) * 0.62
    );
    camera.lookAt(this.lookAt);
  }

  // ----- The screen over the pitch -----

  buildHud() {
    registerIcons(['home', 'rotate-ccw', 'play', 'megaphone']);
    const top = 'env(safe-area-inset-top)';
    this.scoreText = addText('', {
      textAlign: 'center',
      fontSize: '26px',
      fontWeight: '800'
    });
    this.ruleText = addText(`${this.round.name} · vs ${this.round.rival} · first to ${GOALS_TO_WIN}`, {
      textAlign: 'center',
      fontSize: '13px',
      fontWeight: '600',
      color: 'var(--muted)',
      pointerEvents: 'none'
    });
    this.hintText = addText(
      hasTouchScreen()
        ? 'Drag the stick to drive · push the ball into the red goal'
        : 'WASD or arrows to drive · H for the horn · push the ball into the red goal · Esc to leave',
      {
        textAlign: 'center',
        fontSize: '12px',
        color: 'var(--muted)',
        pointerEvents: 'none'
      }
    );
    this.banner = addText('', {
      top: '30%',
      left: '0',
      right: '0',
      textAlign: 'center',
      fontSize: '60px',
      fontWeight: '800',
      color: '#ffd43b',
      pointerEvents: 'none',
      textShadow: '0 4px 18px rgba(6, 18, 31, 0.55)'
    });
    // The word under the banner while a goal is shown again, saying how to
    // cut the replay short — Space on a keyboard, a tap on a touch screen.
    this.replayHint = addText(
      hasTouchScreen() ? 'Replay · tap to skip' : 'Replay · Space to skip',
      {
        left: '0',
        right: '0',
        top: '30%',
        textAlign: 'center',
        fontSize: '15px',
        fontWeight: '700',
        color: '#ffd43b',
        textShadow: '0 2px 10px rgba(6, 18, 31, 0.6)',
        pointerEvents: 'none',
        display: 'none'
      }
    );
    this.layoutHeader(this.game.stage.clientWidth || window.innerWidth, this.game.stage.clientHeight || window.innerHeight);
    addButton({
      icon: 'rotate-ccw',
      label: 'Restart the match',
      onPress: () => this.restart(),
      style: { position: 'absolute', top: `calc(${top} + 12px)`, right: '16px' }
    });
    addButton({
      icon: 'home',
      label: 'Back to menu',
      onPress: () => this.goHome(),
      style: { position: 'absolute', top: `calc(${top} + 12px)`, right: '92px' }
    });
    // The horn: H on a keyboard, and a button beside the driving control on a
    // touch screen — the toot flares the headlamps and rattles the rival cart
    // for a breath (see blowHorn).
    addButton({
      icon: 'megaphone',
      label: 'Horn',
      onPress: () => this.blowHorn(),
      style: {
        position: 'absolute',
        right: '24px',
        bottom: 'calc(env(safe-area-inset-bottom) + 28px)',
        width: '64px',
        height: '64px',
        backgroundColor: 'color-mix(in srgb, #f472b6 26%, transparent)'
      }
    });
    this.refreshScore();
  }

  refreshScore() {
    this.scoreText.textContent = `You ${this.playerScore} – ${this.rivalScore} Rival`;
  }

  /// Writes the big line across the middle of the screen — a count, GO!, or
  /// a goal — or empties it, touching the DOM only when the words change.
  setBanner(text, colour = '#ffd43b') {
    if (this.bannerShown === text) {
      if (text) this.banner.style.color = colour;
      return;
    }
    this.bannerShown = text;
    this.banner.textContent = text;
    if (text) this.banner.style.color = colour;
  }

  /// The board once a side has its three goals: who won, the score, which
  /// round of the club knockout was just won and who is up next, the Club
  /// Shield when a third win in a row lifts it, and the two ways on — a
  /// fresh match or the way back to the menu. The match's result is written
  /// into the knockout run before the board is painted, so the next match
  /// starts at the round it left.
  showResults() {
    this.phase = 'over';
    this.setBanner('');
    const won = this.playerScore > this.rivalScore;
    const played = this.round;
    const outcome = recordKnockoutMatch(won);
    // The scorebook keeps the match: the round and its badge, the rival and
    // the paint of the cart they drove, the goals for and against, whether it
    // was won, and the Club Shield when this was the match that lifted one.
    recordPitchMatch({
      round: played.name,
      mark: played.mark,
      rival: played.rival,
      color: skinById(played.skin).paint,
      goalsFor: this.playerScore,
      goalsAgainst: this.rivalScore,
      won,
      shield: outcome.shield
    });
    // The final whistle goes to the challenge board with what the match
    // ended: a win, a clean sheet and a lifted Club Shield each finish their
    // challenge and pay out straight into the wallet.
    challengePitchFinished({
      won,
      goalsAgainst: this.rivalScore,
      shield: outcome.shield
    });
    const next = KNOCKOUT_ROUNDS[outcome.round];
    const board = document.createElement('div');
    board.className = 'results-board';
    board.style.pointerEvents = 'none';
    document.getElementById('hud').appendChild(board);
    this.board = board;

    const head = document.createElement('div');
    head.className = 'results-head';
    board.appendChild(head);

    const badge = document.createElement('div');
    badge.className = 'results-badge' + (won ? ' is-win' : '');
    badge.textContent = String(this.playerScore);
    badge.setAttribute('aria-hidden', 'true');
    head.appendChild(badge);

    const words = document.createElement('div');
    words.className = 'results-words';
    head.appendChild(words);
    addText(won ? `${played.name} won!` : 'The rival takes it', {
      position: 'static',
      fontSize: '20px',
      fontWeight: '800',
      color: won ? GOLD : INK
    }, words);
    addText(`You ${this.playerScore} – ${this.rivalScore} Rival`, {
      position: 'static',
      fontSize: '14px',
      fontWeight: '700',
      color: INK
    }, words);
    if (outcome.shield) {
      addText('Club Shield lifted · a gold shield plaque joins the trophy cabinet', {
        position: 'static',
        fontSize: '13px',
        fontWeight: '700',
        color: GOLD
      }, words);
    } else if (!won) {
      addText(`Knocked out in the ${played.name}`, {
        position: 'static',
        fontSize: '13px',
        fontWeight: '700',
        color: FADED
      }, words);
    }
    addText(`Next up: ${next.name} · vs ${next.rival}`, {
      position: 'static',
      fontSize: '13px',
      fontWeight: '700',
      color: INK
    }, words);
    addText(`Golf cart football · ${this.courseName}`, {
      position: 'static',
      fontSize: '12px',
      fontWeight: '600',
      color: FADED
    }, words);

    const actions = document.createElement('div');
    actions.className = 'results-actions';
    board.appendChild(actions);
    this.addAction(actions, 'rotate-ccw', 'Play again', () => this.restart());
    this.addAction(actions, 'home', 'Back to menu', () => this.goHome());
  }

  addAction(parent, icon, label, onPress) {
    const action = document.createElement('div');
    action.className = 'results-action';
    parent.appendChild(action);
    addButton({ icon, label, onPress, parent: action, style: { position: 'static' } });
    addText(label, { position: 'static' }, action);
  }

  /// Starts a fresh match: the knockout round the last result left — the next
  /// round after a win, or the first round again after a loss — with its
  /// rival in place, the score back to nil, the kickoff counted in again and
  /// the results board, if one is up, gone.
  restart() {
    if (this.board) {
      this.board.remove();
      this.board = null;
    }
    this.setRound(loadKnockout());
    this.playerScore = 0;
    this.rivalScore = 0;
    // A fresh match starts the pitch challenges from nothing again, as the
    // first kickoff of a visit does.
    startChallengeMatch();
    this.refreshScore();
    this.resetKickoff();
    this.phase = 'count';
    this.phaseTimer = COUNT_TIME;
    this.goTimer = 0;
    this.lastCount = '';
    this.rattle = 0;
    this.lampFlash = 0;
    this.hornCooldown = 0;
    this.setBanner('');
    this.followCamera(0);
    haptic('tick');
  }

  goHome() {
    this.game.start(StartScene);
  }

  resize(width, height) {
    // A narrow panel gets a wider lens, so the pitch and the ball fit it.
    this.baseFov = width < height ? 74 : 62;
    this.game.camera.fov = this.baseFov;
    this.game.camera.updateProjectionMatrix();
    this.layoutHeader(width, height);
  }

  /// Lays the score, the round and the controls along the top of the pitch,
  /// clear of the restart and menu buttons in the corner: on a narrow panel
  /// with the height to spare the whole header drops below the buttons, and
  /// on a short one it keeps to their left.
  layoutHeader(width, height) {
    const top = 'env(safe-area-inset-top)';
    const narrow = width < HEADER_NARROW;
    const drop = narrow && height >= HEADER_SHORT ? HEADER_DROP : 0;
    const inset = narrow && !drop ? HEADER_INSET : 16;
    const offsets = [14, 48, 70];
    const lines = [this.scoreText, this.ruleText, this.hintText];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      line.style.top = `calc(${top} + ${offsets[i] + drop}px)`;
      line.style.left = '16px';
      line.style.right = `${inset}px`;
    }
    if (this.banner) this.banner.style.top = drop ? '36%' : '30%';
    if (this.replayHint) {
      this.replayHint.style.top = drop ? 'calc(36% + 76px)' : 'calc(30% + 76px)';
    }
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.onSkipReplay);
    window.removeEventListener('keydown', this.onFirstInput);
    window.removeEventListener('pointerdown', this.onFirstInput);
    // Leaving the pitch ends any try the match had under way on the board:
    // a hat-trick not scored or a clean sheet already broken starts afresh
    // with the next match.
    startChallengeMatch();
    this.drive.dispose();
    this.env.dispose();
    this.ambience.stop();
    // The music is the whole game's one player and goes on with the next
    // screen rather than stopping with the pitch.
    this.game.camera.up.set(0, 1, 0);
    clearHUD();
  }
}

// ----- The course's own grounds round the pitch -----

// The grounds the course lays round its football field: the flat apron that
// laps a little past the lines, the reach over which the course's hills roll
// up beyond it, and the grid the grounds are drawn on — two metres a cell,
// fine enough to hold a pond and a bunker.
const APRON_FLAT = 2.5; // m past the pitch the ground stays level
const GROUND_EASE = 20; // m over which the course's hills rise beyond it
const GROUND_REACH = 300; // m of the course laid round the pitch
const GROUND_CELLS = 200; // cells across those grounds — three metres a cell
const GROUND_EDGE = 190; // m from the pitch the grounds ease down to their floor
const HAZARD_CLEAR = 15; // m from the edge of play to the nearest hazard

/// The middle of the course's loop: a hazard's bearing from there is the
/// bearing it takes round the pitch, so every course sets its ponds, its
/// bunkers and its greens out in its own way.
function loopCentre(layout) {
  let x = 0;
  let z = 0;
  for (const point of layout.points) {
    x += point.x;
    z += point.z;
  }
  return { x: x / layout.points.length, z: z / layout.points.length };
}

/// The course's grounds round the pitch: the course's own rolling ground,
/// read from its terrain and levelled off under the pitch, with its own
/// hazards set out beside the touchlines and its own skyline far out in the
/// fog. Returns the hazards in place and the height of the grounds anywhere
/// in them, so the trees and the pins stand on the ground that is drawn.
function buildGrounds(root, layout) {
  const theme = layout.theme;
  const centre = loopCentre(layout);
  const anchor = layout.reliefAt(centre.x, centre.z);
  // The course's hills as its race is run over them, dropping to level at
  // the pitch: the same shape of country, whatever course was picked.
  const relief = (x, z) => layout.reliefAt(centre.x + x, centre.z + z) - anchor;
  const outside = (x, z) => Math.hypot(
    Math.max(0, Math.abs(x) - HALF_X),
    Math.max(0, Math.abs(z) - HALF_Z)
  );
  const baseY = (x, z) =>
    relief(x, z) * smoothstep(APRON_FLAT, APRON_FLAT + GROUND_EASE, outside(x, z));

  // The course's hazards, walked out to its grounds at the bearings they
  // hold on the course and drawn in to the size of a pitch-side hazard. One
  // with no room left round the pitch stays on the course it belongs to.
  const hazards = [];
  for (const hazard of layout.hazards) {
    const r = hazard.type === 'pond' ? clamp(hazard.r * 0.55, 6, 10)
      : hazard.type === 'bunker' ? clamp(hazard.r * 0.6, 3.4, 5.5)
        : clamp(hazard.r * 0.6, 5, 7.5);
    const bearing = Math.atan2(hazard.z - centre.z, hazard.x - centre.x);
    let spot = null;
    for (let turn = 0; turn < 14 && !spot; turn++) {
      // Each try steps a little further round the pitch, either way.
      const a = bearing + (turn % 2 === 0 ? 1 : -1) * Math.ceil(turn / 2) * 0.5;
      const reach = HAZARD_CLEAR + (hazards.length % 3) * 4;
      const x = Math.cos(a) * (HALF_X + reach + r);
      const z = Math.sin(a) * (HALF_Z + reach * 0.8 + r);
      const clearOfPitch = outside(x, z) > r + 6;
      const clearOfOthers = hazards.every((other) =>
        Math.hypot(x - other.x, z - other.z) > r + other.r + 4);
      if (clearOfPitch && clearOfOthers) spot = { type: hazard.type, x, z, r };
    }
    if (!spot) continue;
    spot.y = baseY(spot.x, spot.z);
    hazards.push(spot);
  }

  // The height of the grounds at any point: the course's rolling ground,
  // levelled for a bunker or a green and hollowed into a basin for a pond.
  const groundY = (x, z) => {
    let h = baseY(x, z);
    for (const hazard of hazards) {
      const d = Math.hypot(x - hazard.x, z - hazard.z);
      if (d > hazard.r + 6) continue;
      if (hazard.type === 'pond') {
        const f = 1 - smoothstep(hazard.r * 0.45, hazard.r + 0.8, d);
        h += (hazard.y - 1.2 - h) * f;
      } else {
        // Flat from well inside the hazard out past its rim, so the sand and
        // the green lie on the ground rather than cutting into it.
        const f = 1 - smoothstep(hazard.r + 1.5, hazard.r + 5, d);
        h += (hazard.y - h) * f;
      }
    }
    return h;
  };

  // The grounds themselves, drawn on a grid: the mown bands of the apron
  // giving way to the course's rough, rolling over the course's own hills
  // out to their rim. The hazards stand on them as their own meshes.
  const size = GROUND_REACH * 2;
  const geometry = new THREE.PlaneGeometry(size, size, GROUND_CELLS, GROUND_CELLS);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const vertexCount = position.count;
  const colours = new Float32Array(vertexCount * 3);
  const rough = new THREE.Color(theme.rough);
  const fairway = new THREE.Color(theme.fairway);
  const colour = new THREE.Color();

  // The heights first, so the grounds can be eased down at their rim to the
  // floor the far ground lies at, and meet it without a cliff or a hollow
  // hidden under it.
  const heights = new Float32Array(vertexCount);
  let lowest = Infinity;
  for (let i = 0; i < vertexCount; i++) {
    const h = groundY(position.getX(i), position.getZ(i));
    heights[i] = h;
    lowest = Math.min(lowest, h);
  }
  const floor = lowest - 0.5;
  for (let i = 0; i < vertexCount; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const rim = 1 - smoothstep(GROUND_EDGE, GROUND_REACH, Math.hypot(x, z));
    position.setY(i, heights[i] + (floor - heights[i]) * rim - 0.06);
    // The fairway's own grass laps the pitch as its apron, and the course's
    // rough takes the grounds back just beyond it.
    colour.copy(fairway).lerp(rough, smoothstep(2, 9, outside(x, z)));
    colours[i * 3] = colour.r;
    colours[i * 3 + 1] = colour.g;
    colours[i * 3 + 2] = colour.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  root.add(new THREE.Mesh(geometry, material('#ffffff', 0.95, { vertexColors: true })));

  // The far ground out to the horizon under the ring of hills, and the
  // course's own skyline standing in the fog beyond the grounds.
  const far = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), material(theme.ground, 1));
  far.rotation.x = -Math.PI / 2;
  far.position.y = floor - 0.08;
  root.add(far);
  root.add(buildSkyline(layout));

  return { hazards, groundY, outside };
}

/// The course's own skyline: a ring of its hills far out in the fog, sized
/// from the course's bounds and coloured from its rough to its fog, the same
/// ridge the race sees round its fairways.
function buildSkyline(layout) {
  const theme = layout.theme;
  const base = Math.max(layout.bounds.x, layout.bounds.z);
  const count = 30;
  const hills = [];
  for (let i = 0; i < count; i++) {
    // A seedless spread: each hill its own angle, distance, width and height,
    // and the same ridge every time the course is built.
    const angle = (i / count) * PI2 + (i % 5) * 0.04;
    const radius = base * (1.25 + ((i * 37) % 100) / 100 * 0.7);
    const height = base * (0.06 + ((i * 53) % 100) / 100 * 0.12);
    hills.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      width: base * (0.18 + ((i * 71) % 100) / 100 * 0.17),
      height
    });
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    material('#ffffff', 1, { flatShading: true }),
    hills.length
  );
  const matrix = new THREE.Object3D();
  const near = new THREE.Color(theme.rough);
  const far = new THREE.Color(theme.fog);
  const colour = new THREE.Color();
  hills.forEach((hill, i) => {
    // The sphere sits buried most of the way, so only a dome of it shows.
    matrix.position.set(hill.x, -0.12 + hill.height * 0.12, hill.z);
    matrix.rotation.set(0, ((i * 47) % 100) / 100 * Math.PI, 0);
    matrix.scale.set(hill.width, hill.height, hill.width * 0.85);
    matrix.updateMatrix();
    mesh.setMatrixAt(i, matrix.matrix);
    // Farther hills take more of the fog's colour, so the ring steps back.
    const t = 0.35 + ((i * 29) % 100) / 100 * 0.35;
    mesh.setColorAt(i, colour.copy(near).lerp(far, t));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/// The course's hazards out in its grounds beside the pitch: its bunkers in
/// its own sand, its greens cut and pinned with a flag, its ponds brimming in
/// a basin of their own.
function buildHazards(root, layout, { hazards }) {
  const theme = layout.theme;
  const sand = material(theme.sand, 0.95);
  const green = material(theme.green, 0.95);
  // Smooth enough to catch the sun as a glint, and dark enough to read as
  // deep water rather than a blue disc.
  const water = material('#2b8fd1', 0.16, { metalness: 0.35, emissive: '#0d2233' });
  const pole = material('#f7f7f7', 0.4);
  const flagCloth = material('#d62828', 0.6, { side: THREE.DoubleSide });
  for (const hazard of hazards) {
    if (hazard.type === 'pond') {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(hazard.r, 32), water);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(hazard.x, hazard.y - 0.2, hazard.z);
      root.add(disc);
      continue;
    }
    // A bunker or a green lies on the levelled ground as a shallow dish, its
    // rim tucked under the grass so no edge of it floats.
    const dish = new THREE.CircleGeometry(hazard.r, 28);
    dish.rotateX(-Math.PI / 2);
    const position = dish.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const d = Math.hypot(position.getX(i), position.getZ(i)) / hazard.r;
      position.setY(i, -0.16 * d * d * d);
    }
    dish.computeVertexNormals();
    const mesh = new THREE.Mesh(dish, hazard.type === 'bunker' ? sand : green);
    mesh.position.set(hazard.x, hazard.y + 0.09, hazard.z);
    root.add(mesh);
    if (hazard.type !== 'green') continue;
    // The pin: a pole in the hole with the club's red flag on it.
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 8), pole);
    pin.position.set(hazard.x, hazard.y + 1.05, hazard.z);
    root.add(pin);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.5), flagCloth);
    flag.position.set(hazard.x + 0.45, hazard.y + 1.68, hazard.z);
    root.add(flag);
  }
}

/// The course's trees out in its grounds: its own greens and its own share
/// of pines, planted beyond the hazards and kept clear of the pitch.
function buildWoods(root, layout, { hazards, groundY, outside }, seed) {
  const theme = layout.theme;
  const random = seededRandom(4107 + (seed + 1) * 917);
  const tints = theme.trees && theme.trees.length
    ? theme.trees
    : ['#3f8a3a', '#4d9b43', '#2f7a36'];
  const pineShare = theme.pine ?? 0.3;
  const want = clamp(Math.round((theme.treeCount ?? 300) * 0.3), 48, 150);
  const trees = [];
  let attempts = 0;
  while (trees.length < want && attempts < want * 30) {
    attempts++;
    const a = random() * PI2;
    const r = 28 + Math.sqrt(random()) * 66;
    const x = Math.cos(a) * r * 1.25;
    const z = Math.sin(a) * r;
    if (outside(x, z) < 9) continue;
    if (hazards.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 4)) continue;
    trees.push({
      x,
      z,
      y: groundY(x, z) - 0.06,
      s: 0.85 + random() * 0.75,
      r: random() * PI2,
      pine: random() < pineShare,
      tint: Math.floor(random() * tints.length)
    });
  }
  const leafy = trees.filter((tree) => !tree.pine);
  const pines = trees.filter((tree) => tree.pine);
  const matrix = new THREE.Object3D();
  const tint = new THREE.Color();

  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.28, 0.4, 3.2, 8),
    material('#6b4a2b', 0.95),
    trees.length
  );
  trees.forEach((tree, i) => {
    matrix.position.set(tree.x, tree.y + 1.6 * tree.s - 0.25, tree.z);
    matrix.rotation.set(0, tree.r, 0);
    matrix.scale.setScalar(tree.s);
    matrix.updateMatrix();
    trunks.setMatrixAt(i, matrix.matrix);
  });
  trunks.instanceMatrix.needsUpdate = true;
  root.add(trunks);

  if (leafy.length > 0) {
    const crowns = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(2.2, 1),
      material('#ffffff', 0.9, { flatShading: true }),
      leafy.length
    );
    leafy.forEach((tree, i) => {
      matrix.position.set(tree.x, tree.y + 4.4 * tree.s, tree.z);
      matrix.rotation.set(0, tree.r, 0);
      matrix.scale.setScalar(tree.s);
      matrix.updateMatrix();
      crowns.setMatrixAt(i, matrix.matrix);
      crowns.setColorAt(i, tint.set(tints[tree.tint]));
    });
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    root.add(crowns);
  }

  if (pines.length > 0) {
    const crowns = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.9, 5.4, 8),
      material('#ffffff', 0.9, { flatShading: true }),
      pines.length
    );
    pines.forEach((tree, i) => {
      matrix.position.set(tree.x, tree.y + 4.6 * tree.s, tree.z);
      matrix.rotation.set(0, tree.r, 0);
      matrix.scale.setScalar(tree.s);
      matrix.updateMatrix();
      crowns.setMatrixAt(i, matrix.matrix);
      crowns.setColorAt(i, tint.set(tints[tree.tint]).multiplyScalar(0.82));
    });
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    root.add(crowns);
  }
}

/// Mulberry32: the same trees round the pitch every time.
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/// A soft round blob, for the shadow under a cart or a ball.
function blobTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.68)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/// The football itself, built from its seams out rather than painted on a
/// sphere: the twelve black pentagons and twenty white hexagons of a
/// truncated icosahedron, each panel a flat face cut just short of its
/// neighbours so the dark skin beneath shows between them as the stitching.
/// Every panel is cut at the ball's own radius, so none is stretched or
/// pinched the way a painted texture is over a curved ball.
function footballGeometry(radius) {
  const phi = (1 + Math.sqrt(5)) / 2;
  // The twelve corners of an icosahedron, on the unit sphere.
  const corners = [];
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      corners.push(new THREE.Vector3(0, a, b * phi).normalize());
      corners.push(new THREE.Vector3(a, b * phi, 0).normalize());
      corners.push(new THREE.Vector3(b * phi, 0, a).normalize());
    }
  }
  const count = corners.length;
  // Which corners an edge joins: each to the five nearest it.
  const edgeTo = corners.map(() => []);
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      if (corners[i].distanceTo(corners[j]) < 1.2) {
        edgeTo[i].push(j);
        edgeTo[j].push(i);
      }
    }
  }

  // A point a third of the way along the edge from corner `i` to corner `j`,
  // out on the ball: where the two panels meeting at that edge are cut.
  const third = new Map();
  const seamPoint = (i, j) => {
    const key = `${i}>${j}`;
    let point = third.get(key);
    if (!point) {
      point = corners[i].clone().lerp(corners[j], 1 / 3).normalize().multiplyScalar(radius);
      third.set(key, point);
    }
    return point;
  };

  const positions = [];
  const colours = [];
  const white = new THREE.Color('#f7f4ea');
  const black = new THREE.Color('#22242b');
  const shade = new THREE.Color();

  // One panel: its points pulled a little way in towards its own middle so
  // the seam round it opens, and fanned into triangles that face out of the
  // ball. `tone` breathes on each panel a touch so no two whites are a
  // printed flat one.
  const panel = (points, colour, tone) => {
    const centre = new THREE.Vector3();
    for (const point of points) centre.add(point);
    centre.divideScalar(points.length);
    const inset = points.map((point) =>
      point.clone().sub(centre).multiplyScalar(1 - BALL_SEAM).add(centre));
    shade.copy(colour).multiplyScalar(tone);
    const normal = new THREE.Vector3();
    const along = new THREE.Vector3();
    for (let i = 1; i < inset.length - 1; i++) {
      let b = inset[i];
      let c = inset[i + 1];
      along.subVectors(b, inset[0]);
      normal.crossVectors(along, c.clone().sub(inset[0]));
      if (normal.dot(inset[0]) < 0) {
        const swap = b;
        b = c;
        c = swap;
      }
      for (const point of [inset[0], b, c]) {
        positions.push(point.x, point.y, point.z);
        colours.push(shade.r, shade.g, shade.b);
      }
    }
  };

  // The pentagons: the five seams round each corner of the icosahedron, put
  // in their own order round it, as black as a football's are.
  corners.forEach((corner, i) => {
    const up = Math.abs(corner.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = up.cross(corner).normalize();
    const v = new THREE.Vector3().crossVectors(corner, u);
    const ring = edgeTo[i]
      .map((j) => {
        const point = seamPoint(i, j);
        const d = point.clone().sub(corner);
        return { point, angle: Math.atan2(d.dot(v), d.dot(u)) };
      })
      .sort((a, b) => a.angle - b.angle)
      .map((entry) => entry.point);
    panel(ring, black, 0.86 + ((i * 7) % 5) * 0.035);
  });

  // The hexagons: over each of the twenty triangular faces of the
  // icosahedron, its three edges' seams walked twice round the face.
  let hex = 0;
  for (let i = 0; i < count; i++) {
    for (const j of edgeTo[i]) {
      if (j <= i) continue;
      for (const k of edgeTo[j]) {
        if (k <= j || !edgeTo[i].includes(k)) continue;
        panel([
          seamPoint(i, j), seamPoint(j, i),
          seamPoint(j, k), seamPoint(k, j),
          seamPoint(k, i), seamPoint(i, k)
        ], white, 0.95 + ((hex * 11) % 6) * 0.012);
        hex++;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  // One normal per triangle, so every panel is a crisp flat facet of its own.
  geometry.computeVertexNormals();
  return geometry;
}

/// The goal net: a square mesh of white cord over nothing.
function netTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    const at = (i / 8) * size;
    ctx.beginPath();
    ctx.moveTo(at, 0);
    ctx.lineTo(at, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, at);
    ctx.lineTo(size, at);
    ctx.stroke();
  }
  return new THREE.CanvasTexture(canvas);
}

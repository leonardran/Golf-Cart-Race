// The wildlife safari: a minigame of its own — the ranger jeep, a pair of
// working binoculars and the creatures that live round the course. The player
// takes the jeep out along the course picked on the start screen, stops where
// something moves in the rough or on a pond, and holds the binoculars up: the
// view closes into two round lenses and zooms in on whatever they are pointed
// at, and keeping one of the six wild creatures steady in the middle of the
// lenses ticks it off the list. Spot all six and the safari is done, with the
// time it took.
//
// Nothing here is a race: no rival, no clock to beat, no effect on the records,
// the ghost or the wildlife guide. The animals go about their day just as they
// do in a race — startled by the jeep, calm again once it has passed — and the
// binoculars only look at them.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import { addButton, clearHUD } from '../hud.js';
import { registerIcons, iconDataURI } from '../icons.js';
import { haptic } from '../haptics.js';
import { DriveInput, hasTouchScreen } from '../controls.js';
import { createLayout, loadCourseIndex, TRACK_HALF_WIDTH } from '../course/layout.js';
import { buildCheckpoints } from '../course/checkpoints.js';
import { buildCourse } from '../course/course.js';
import { createEnvironment, setRaceWeather, weatherInfo } from '../environment.js';
import { createColliders, resolveCollisions, bogAt, CART_RADIUS } from '../course/collision.js';
import { createGolfCart, CART_WHEEL_RADIUS } from '../models/golfCart.js';
import { createMonkey } from '../models/monkey.js';
import { skinById, CART_SKINS } from '../models/skins.js';
import { createWind } from '../wind.js';
import { createBirds } from '../birds.js';
import { createGeese } from '../geese.js';
import { createSheep } from '../sheep.js';
import { createWildlife } from '../wildlife.js';
import { createAnimals } from '../animals.js';
import { createMusic } from '../music.js';
import { ballChime, luckJingle, whoosh, resumeAudio } from '../sfx.js';
import { formatTime } from '../records.js';
import { StartScene } from './StartScene.js';

// The jeep: the ranger's own skin, driven here at a pottering pace along the
// cart path and slower still across the grass, the sand and the water.
const JEEP_SKIN = 'ranger';
const MAX_SPEED = 13.5; // m/s along the path
const REVERSE_SPEED = 4.5; // m/s backing up
const ACCEL = 7; // m/s² off the mark
const BRAKE = 12; // m/s² the brake bites at
const ROLL_DRAG = 1.8; // m/s² easing off the throttle brings it to a stop
const TURN_RATE = 1.7; // rad/s at the most
const OFF_PATH = 0.62; // share of the pace it keeps off the mown corridor
const WHEEL_LOCK = 0.45; // rad the front wheels turn on the cart
const BOUNDS_MARGIN = 6; // m inside the course's edge the jeep keeps to

// The camera behind the jeep, and the eye of the binoculars above the seat.
const CHASE_FOV = 62; // the lens behind the jeep, wider on a tall panel
const BINOCULAR_FOV = 15; // the lens through the binoculars: the zoom
const CHASE_BACK = 6.4; // m the chase camera sits behind the jeep
const CHASE_UP = 2.9; // m over the ground it sits
const CHASE_AHEAD = 2.4; // m ahead of the jeep it looks at
const EYE_UP = 1.98; // m over the ground the binoculars look from
const EYE_FORWARD = 0.42; // m ahead of the jeep's middle the eye sits
const EYE_SIDE = -0.22; // m to the driver's side
const RAISE_RATE = 7; // how quickly the binoculars come up or go down
const PAN_YAW = 1.75; // rad/s the lenses swing side to side on the keys or stick
const PAN_PITCH = 0.95; // rad/s they tip up and down
const PITCH_MIN = -0.4; // rad: the lowest the lenses tip
const PITCH_MAX = 0.42; // rad: the highest
const DRAG_YAW = 0.0032; // rad of swing per pixel dragged
const DRAG_PITCH = 0.0026; // rad of tip per pixel dragged

// Spotting: a creature of one of the six kinds on the list, in the middle of
// the lenses, close enough and with clear ground between it and the jeep, is
// held there for a moment and ticked off.
const SPOT_ANGLE = 0.115; // rad from the middle of the lenses a creature is seen at
const SPOT_COS = Math.cos(SPOT_ANGLE);
const SPOT_NEAR = 3.5; // m: nearer than this it is under the jeep, not to be spotted
const SPOT_TIME = 0.9; // s a creature is held in the middle before it is spotted
const SPOT_EVERY = 0.06; // s between looks for a creature in the lenses
const SPOT_SAMPLES = 8; // slices of ground the line of sight is tested over
const TOAST_TIME = 1.8; // s the spotted creature's name shows over the lenses

// The six creatures on the list, in the order it shows them: how each one's
// place is read from the living thing itself, the height its body sits at and
// how far off the binoculars can make it out.
const TARGETS = [
  {
    id: 'ducks',
    name: 'Ducks',
    one: 'Duck',
    reach: 68,
    of: (safari) => safari.wildlife.ducks,
    height: (safari, duck) => duck.pond.y + 0.12
  },
  {
    id: 'geese',
    name: 'Geese',
    one: 'Goose',
    reach: 62,
    of: (safari) => safari.geese.geese,
    height: (safari, goose) => safari.layout.heightAt(goose.x, goose.z) + goose.airY + 0.3
  },
  {
    id: 'sheep',
    name: 'Sheep',
    one: 'Sheep',
    reach: 62,
    of: (safari) => safari.sheep.flock,
    height: (safari, sheep) => safari.layout.heightAt(sheep.x, sheep.z) + 0.62
  },
  {
    id: 'rabbits',
    name: 'Rabbits',
    one: 'Rabbit',
    reach: 52,
    of: (safari) => safari.animals.rabbits,
    height: (safari, rabbit) => safari.layout.heightAt(rabbit.x, rabbit.z) + 0.2
  },
  {
    id: 'herons',
    name: 'Herons',
    one: 'Heron',
    reach: 74,
    of: (safari) => safari.animals.herons,
    height: (safari, heron) => safari.layout.heightAt(heron.x, heron.z) + heron.airY + 0.72
  },
  {
    id: 'pheasants',
    name: 'Pheasants',
    one: 'Pheasant',
    reach: 52,
    of: (safari) => safari.animals.pheasants,
    height: (safari, pheasant) => safari.layout.heightAt(pheasant.x, pheasant.z) + pheasant.airY + 0.28
  }
];

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export class SafariScene extends Scene {
  constructor(game) {
    super(game);
    this.state = { x: 0, z: 0, heading: 0, speed: 0 };
  }

  create() {
    this.courseIndex = loadCourseIndex();
    this.layout = createLayout(this.courseIndex);
    this.courseTitle = this.layout.name;
    this.touch = hasTouchScreen();
    this.camera = this.game.camera;
    this.camera.up.set(0, 1, 0);
    this.baseFov = CHASE_FOV;
    this.raiseEase = 0;

    // The safari's own sky: a clear noon, best for seeing across the fairway,
    // whatever weather the start screen rolled for the next race. The start
    // screen rolls afresh when it comes back up.
    setRaceWeather('clear', 'noon');
    const sky = weatherInfo({ weather: 'clear', time: 'noon' });

    const root = this.root;
    const theme = this.layout.theme;
    this.gates = buildCheckpoints(root, this.layout);
    const built = buildCourse(root, this.layout, { gates: this.gates, weather: 'clear' });
    this.water = built.water;
    this.golfers = built.golfers ?? [];
    this.lighthouse = built.lighthouse ?? null;
    this.birds = createBirds(root, built.trees);
    this.geese = createGeese(root, this.layout);
    this.sheep = createSheep(root, this.layout);
    this.wildlife = createWildlife(root, this.layout);
    this.animals = createAnimals(root, this.layout);

    this.env = createEnvironment(root, this.camera, {
      layout: this.layout,
      theme,
      gates: { postMat: this.gates.postMat, mats: this.gates.mats }
    });
    this.wind = createWind(root, this.layout, {
      flags: built.flags,
      gates: this.gates,
      camera: this.camera
    });
    this.env.setWind(this.wind);

    // Everything solid on the course, the same set the race reads: the jeep is
    // pushed out of the trunks, boulders, posts, rails and walls.
    const solid = {
      ...built,
      posts: [
        ...(built.posts ?? []),
        ...(this.gates.posts ?? []),
        ...(this.env.lampPosts ?? [])
      ]
    };
    this.colliders = createColliders(solid);

    // The ranger jeep, its ranger at the wheel.
    const skin = skinById(JEEP_SKIN) ?? CART_SKINS[0];
    this.kart = createGolfCart(skin, []);
    this.kart.parts.add(createMonkey(skin.monkey ?? {}));
    root.add(this.kart.group);
    this.env.setCart(this.kart);

    // The working binoculars: raised while B or the button is held, and the
    // view then pans with the keys, the stick or a drag across the picture.
    this.drive = new DriveInput();
    this.input = { steer: 0, gas: 0, brake: 0, drift: false, wheelie: false };
    this.glassKey = false;
    this.glassHeld = false;
    this.raise = 0;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.spotted = new Set();
    this.focus = null;
    this.hold = 0;
    this.spotTimer = 0;
    this.toast = null;
    this.toastTimer = 0;
    this.elapsed = 0;
    this.finished = false;
    this.shownTime = -1;
    this.dragPointer = null;
    this.dragX = 0;
    this.dragY = 0;
    this.lensShown = false;
    this.steerVisual = 0;
    this.groundY = 0;

    // The scratch vectors the camera is worked out in, made once.
    this.chasePos = new THREE.Vector3();
    this.chaseLook = new THREE.Vector3();
    this.eye = new THREE.Vector3();
    this.gaze = new THREE.Vector3();
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();

    this.bindControls();
    this.buildHud(sky);
    this.resetCart();
    this.placeCamera();

    this.music = createMusic();
    this.music.start();
    resumeAudio();
  }

  /// The jeep back on the start line, everything about the safari cleared: the
  /// list unticked, the clock at zero, the binoculars down. The animals go
  /// back to their own places too.
  resetCart() {
    const p = this.layout.points[0];
    const t = this.layout.tangents[0];
    this.state.x = p.x;
    this.state.z = p.z;
    this.state.heading = Math.atan2(t.x, t.z);
    this.state.speed = 0;
    this.steerVisual = 0;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.raise = 0;
    this.hold = 0;
    this.focus = null;
    this.spotTimer = 0;
    this.elapsed = 0;
    this.finished = false;
    this.spotted = new Set();
    this.toast = null;
    this.toastTimer = 0;
    this.glassHeld = false;
    this.glassKey = false;
    this.geese.reset();
    this.sheep.reset();
    this.wildlife.reset();
    this.animals.reset();
    this.paintJeep(0);
    if (this.rows) this.paintList();
    if (this.timeEl) this.paintTime();
    if (this.doneEl) this.doneEl.hidden = true;
    if (this.toastEl) this.toastEl.style.display = 'none';
    this.clearFocus();
  }

  /// Starts the safari over: a fresh list, a fresh clock, the jeep back on the
  /// start line while the same course's animals settle onto their own places.
  restart() {
    this.resetCart();
    this.placeCamera();
    haptic('tick');
  }

  /// Back to the start screen.
  goHome() {
    this.game.start(StartScene);
  }

  /// The keys and the pointer: Escape leaves for the start screen, R starts
  /// over, and holding B raises the binoculars. A drag across the picture
  /// pans the lenses while they are up.
  bindControls() {
    this.canvas = this.game.renderer.domElement;

    this.onKeyDown = (event) => {
      if (event.code === 'Escape') {
        event.preventDefault();
        if (!event.repeat) this.goHome();
        return;
      }
      if (event.code === 'KeyR') {
        event.preventDefault();
        if (!event.repeat) this.restart();
        return;
      }
      if (this.finished && event.code === 'Enter') {
        event.preventDefault();
        if (!event.repeat) this.goHome();
        return;
      }
      if (event.code === 'KeyB') {
        event.preventDefault();
        this.glassKey = true;
      }
    };
    this.onKeyUp = (event) => {
      if (event.code === 'KeyB') this.glassKey = false;
    };
    this.onBlur = () => {
      this.glassKey = false;
      this.glassHeld = false;
      this.dragPointer = null;
    };

    this.onDragDown = (event) => {
      if (this.raise < 0.5 || this.finished) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      this.dragPointer = event.pointerId;
      this.dragX = event.clientX;
      this.dragY = event.clientY;
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch {
        // No capture to take: the window's listeners still hear the drag.
      }
      event.preventDefault();
    };
    this.onDragMove = (event) => {
      if (this.dragPointer === null || event.pointerId !== this.dragPointer) return;
      const dx = event.clientX - this.dragX;
      const dy = event.clientY - this.dragY;
      this.dragX = event.clientX;
      this.dragY = event.clientY;
      // The view moves the way the pointer does: right turns it right (which
      // is the heading turning the other way), up tips it up.
      this.lookYaw -= dx * DRAG_YAW;
      this.lookPitch = clamp(this.lookPitch - dy * DRAG_PITCH, PITCH_MIN, PITCH_MAX);
    };
    this.onDragUp = (event) => {
      if (this.dragPointer === null) return;
      if (event.pointerId !== undefined && event.pointerId !== this.dragPointer) return;
      this.dragPointer = null;
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.canvas.addEventListener('pointerdown', this.onDragDown);
    window.addEventListener('pointermove', this.onDragMove);
    window.addEventListener('pointerup', this.onDragUp);
    window.addEventListener('pointercancel', this.onDragUp);
  }

  /// The DOM over the course: the list of creatures to spot with the clock,
  /// the way out and back, the binoculars button, the dark lenses with their
  /// two round windows and the reticle, the toast for a creature spotted, and
  /// the card that comes up when all six are ticked off.
  buildHud(sky) {
    const hud = document.getElementById('hud');
    hud.classList.remove('controls-hidden');
    registerIcons(['binoculars', 'chevron-left', 'rotate-ccw']);

    // The lenses go in first so the controls sit over them: one dark sheet
    // whose mask cuts the two round eyepieces out of it.
    this.lens = document.createElement('div');
    this.lens.className = 'safari-lens';
    this.lens.setAttribute('aria-hidden', 'true');
    this.lens.style.pointerEvents = 'none';
    this.lens.style.display = 'none';
    hud.appendChild(this.lens);

    this.reticleEl = document.createElement('div');
    this.reticleEl.className = 'safari-reticle';
    this.reticleEl.style.pointerEvents = 'none';
    hud.appendChild(this.reticleEl);

    this.focusEl = document.createElement('div');
    this.focusEl.className = 'safari-focus';
    this.focusEl.style.pointerEvents = 'none';
    const focusName = document.createElement('span');
    focusName.className = 'safari-focus-name';
    const focusBar = document.createElement('span');
    focusBar.className = 'safari-focus-bar';
    this.focusFill = document.createElement('span');
    this.focusFill.className = 'safari-focus-fill';
    focusBar.appendChild(this.focusFill);
    this.focusEl.append(focusName, focusBar);
    this.focusName = focusName;
    hud.appendChild(this.focusEl);

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'safari-toast';
    this.toastEl.style.pointerEvents = 'none';
    hud.appendChild(this.toastEl);

    // The list: the course, the six creatures, the count and the clock.
    this.listEl = document.createElement('div');
    this.listEl.className = 'safari-list';
    this.listEl.style.pointerEvents = 'none';
    const head = document.createElement('div');
    head.className = 'safari-head';
    const title = document.createElement('span');
    title.className = 'safari-title';
    title.textContent = `Wildlife Safari · ${this.courseTitle}`;
    this.countEl = document.createElement('span');
    this.countEl.className = 'safari-count';
    this.timeEl = document.createElement('span');
    this.timeEl.className = 'safari-time';
    head.append(title, this.countEl, this.timeEl);
    const rows = document.createElement('div');
    rows.className = 'safari-rows';
    this.rows = [];
    for (const target of TARGETS) {
      const row = document.createElement('span');
      row.className = 'safari-row';
      const tick = document.createElement('span');
      tick.className = 'safari-tick';
      const name = document.createElement('span');
      name.textContent = target.name;
      row.append(tick, name);
      rows.appendChild(row);
      this.rows.push({ row, tick, target });
    }
    const note = document.createElement('span');
    note.className = 'safari-note';
    note.textContent = `Hold the binoculars on each one until it is spotted · ${sky.label.toLowerCase()}`;
    this.listEl.append(head, rows, note);
    hud.appendChild(this.listEl);

    this.hintEl = document.createElement('div');
    this.hintEl.className = 'safari-hint';
    this.hintEl.style.pointerEvents = 'none';
    this.hintEl.textContent = this.touch
      ? 'Stick to drive · hold the binoculars, then aim with the stick or a drag'
      : 'WASD or arrows to drive · hold B for the binoculars, drag to look around';
    hud.appendChild(this.hintEl);

    // The corner buttons: leave, start over, and the binoculars held down.
    addButton({
      icon: 'chevron-left',
      label: 'Back to the start screen',
      onPress: () => this.goHome(),
      style: {
        position: 'absolute',
        top: 'calc(env(safe-area-inset-top) + 14px)',
        left: 'calc(env(safe-area-inset-left) + 16px)',
        width: '52px',
        height: '52px'
      }
    });
    addButton({
      icon: 'rotate-ccw',
      label: 'Start the safari over',
      onPress: () => this.restart(),
      style: {
        position: 'absolute',
        top: 'calc(env(safe-area-inset-top) + 14px)',
        left: 'calc(env(safe-area-inset-left) + 74px)',
        width: '52px',
        height: '52px'
      }
    });
    this.lookButton = addButton({
      icon: 'binoculars',
      label: 'Hold for the binoculars',
      onPress: () => {
        this.glassHeld = true;
        this.lookButton.classList.add('is-held');
      },
      onRelease: () => {
        this.glassHeld = false;
        this.lookButton.classList.remove('is-held');
      },
      style: {
        position: 'absolute',
        right: 'calc(env(safe-area-inset-right) + 24px)',
        bottom: 'calc(env(safe-area-inset-bottom) + 30px)',
        width: '84px',
        height: '84px'
      }
    });
    this.lookButton.classList.add('safari-look');

    // The card when all six are spotted.
    this.doneEl = document.createElement('div');
    this.doneEl.className = 'safari-done';
    this.doneEl.hidden = true;
    const card = document.createElement('div');
    card.className = 'safari-card';
    const doneTitle = document.createElement('div');
    doneTitle.className = 'safari-done-title';
    doneTitle.textContent = 'Safari complete!';
    const doneLine = document.createElement('div');
    doneLine.className = 'safari-done-line';
    doneLine.textContent = `All ${TARGETS.length} creatures spotted`;
    this.doneTimeEl = document.createElement('div');
    this.doneTimeEl.className = 'safari-done-time';
    const cardActions = document.createElement('div');
    cardActions.className = 'safari-done-actions';
    const again = addButton({
      label: 'Safari again',
      onPress: () => this.restart(),
      parent: cardActions,
      style: { position: 'static' }
    });
    again.classList.add('safari-done-button');
    again.style.backgroundImage = `url("${iconDataURI('rotate-ccw', '#141b26')}")`;
    const back = addButton({
      label: 'Back to the start screen',
      onPress: () => this.goHome(),
      parent: cardActions,
      style: { position: 'static' }
    });
    back.classList.add('safari-done-button');
    back.style.backgroundImage = `url("${iconDataURI('chevron-left', '#141b26')}")`;
    card.append(doneTitle, doneLine, this.doneTimeEl, cardActions);
    this.doneEl.appendChild(card);
    hud.appendChild(this.doneEl);

    this.paintList();
  }

  /// Shapes the dark sheet over the picture into the binoculars' view: a mask
  /// of two radial gradients — one dark plate for each eyepiece with a round
  /// window cut out of it, soft at the rim — composited source-in so the
  /// sheet shows everywhere outside both lenses and nowhere inside them, the
  /// overlap between the two included.
  shapeLenses(width, height) {
    const r = Math.max(52, Math.min(height * 0.36, width * 0.27));
    const d = r * 0.58;
    const cx = width / 2;
    const cy = height / 2;
    const feather = Math.max(5, r * 0.05);
    const plate = (x) => `radial-gradient(circle at ${x}px ${cy}px, transparent 0 ${r - feather}px, #000 ${r}px)`;
    const mask = `${plate(cx - d)}, ${plate(cx + d)}`;
    this.lens.style.webkitMaskImage = mask;
    this.lens.style.maskImage = mask;
    this.lens.style.webkitMaskComposite = 'source-in';
    this.lens.style.maskComposite = 'intersect';
    this.lens.style.webkitMaskRepeat = 'no-repeat';
    this.lens.style.maskRepeat = 'no-repeat';
    this.lens.style.webkitMaskSize = '100% 100%';
    this.lens.style.maskSize = '100% 100%';
  }

  resize(width, height) {
    this.baseFov = width < height ? 70 : CHASE_FOV;
    this.shapeLenses(width, height);
    const cam = this.camera;
    cam.fov = this.baseFov + (BINOCULAR_FOV - this.baseFov) * (this.raiseEase ?? 0);
    cam.updateProjectionMatrix();
  }

  /// One frame of the safari: the jeep, the animals going about their day, the
  /// sky, the camera and the binoculars.
  update(dt) {
    dt = Math.min(dt, 0.1);
    const input = this.drive.read(this.input);

    // The binoculars come up while B or the button is held, and go back down
    // when let go or once the safari is done.
    const wantGlass = !this.finished && (this.glassKey || this.glassHeld);
    if (wantGlass && this.raise <= 0.001) {
      haptic('tick');
      whoosh(0.05, 1.9);
    }
    const step = dt * RAISE_RATE;
    this.raise = wantGlass
      ? Math.min(1, this.raise + step)
      : Math.max(0, this.raise - step);
    const looking = this.raise > 0.35;

    this.updateJeep(dt, input, looking || this.finished);

    // The world goes on around the jeep, just as it does in a race.
    this.env.update(dt);
    this.wind.update(dt, this.env, this.camera);
    this.water.update(dt, this.env, this.wind.strength);
    const pose = {
      x: this.state.x,
      z: this.state.z,
      speed: this.state.speed,
      heading: this.state.heading
    };
    this.birds.update(dt);
    this.geese.update(dt, pose);
    this.sheep.update(dt, pose);
    this.wildlife.update(dt, pose);
    this.animals.update(dt, pose);
    for (const golfer of this.golfers) golfer.update(dt, pose, this.layout);
    if (this.lighthouse) this.lighthouse.update(dt, this.env.darkness, this.env.mist);

    this.music.update(dt, 0);
    this.placeCamera();

    if (!this.finished) {
      this.elapsed += dt;
      this.paintTime();
      if (this.raise > 0.82) this.updateSpotting(dt);
      else this.dropFocus();
    }
    this.paintToast(dt);
    this.paintLens();
  }

  /// The jeep for one frame: the ranger's cart rolling along the path under
  /// its own throttle and steering, or — with the binoculars up — coasting to
  /// a stop while the lenses pan. The ground under it sets its height and its
  /// nose's pitch, and the obstacles of the course push it back out.
  updateJeep(dt, input, looking) {
    const s = this.state;
    const layout = this.layout;
    if (looking) {
      s.speed = Math.max(0, s.speed - BRAKE * dt);
      this.steerVisual += (0 - this.steerVisual) * (1 - Math.exp(-dt * 10));
      // The lenses swing with the keys, the stick or a drag.
      this.lookYaw -= input.steer * PAN_YAW * dt;
      this.lookPitch = clamp(
        this.lookPitch + (input.gas - input.brake) * PAN_PITCH * dt,
        PITCH_MIN,
        PITCH_MAX
      );
    } else {
      this.lookYaw += (0 - this.lookYaw) * (1 - Math.exp(-dt * 6));
      this.lookPitch += (0 - this.lookPitch) * (1 - Math.exp(-dt * 6));
      const near = layout.nearest(s.x, s.z);
      const lane = near.dist < TRACK_HALF_WIDTH + 2.5 ? 1 : OFF_PATH;
      const bog = bogAt(layout, s.x, s.z);
      const top = MAX_SPEED * lane * (0.5 + 0.5 * bog);
      if (input.gas > 0.01) {
        if (s.speed < 0) s.speed = Math.min(0, s.speed + BRAKE * dt);
        else s.speed = Math.min(top, s.speed + ACCEL * dt * input.gas);
      } else if (input.brake > 0.01) {
        if (s.speed > 0.2) s.speed = Math.max(0, s.speed - BRAKE * dt * input.brake);
        else s.speed = Math.max(-REVERSE_SPEED, s.speed - ACCEL * 0.55 * dt * input.brake);
      } else {
        const drag = ROLL_DRAG * dt;
        s.speed = Math.abs(s.speed) <= drag ? 0 : s.speed - Math.sign(s.speed) * drag;
      }
      if (s.speed > top) s.speed = Math.max(top, s.speed - 8 * dt);
      this.steerVisual += (input.steer - this.steerVisual) * (1 - Math.exp(-dt * 10));

      // The front wheels turn the jeep by how fast it is rolling, and the
      // other way in reverse, as a cart's do.
      const grip = clamp(Math.abs(s.speed) / 2.5, 0, 1);
      s.heading -= this.steerVisual * TURN_RATE * grip * Math.sign(s.speed) * dt;
    }

    // The way it is rolling, pushed out of anything solid on the course.
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const vx = fx * s.speed;
    const vz = fz * s.speed;
    const next = { x: s.x + vx * dt, z: s.z + vz * dt };
    const vel = { x: vx, z: vz };
    const knock = resolveCollisions(next, vel, this.colliders, CART_RADIUS * 0.85);
    if (knock > 0) s.speed *= 0.55;
    const bx = layout.bounds.x - BOUNDS_MARGIN;
    const bz = layout.bounds.z - BOUNDS_MARGIN;
    s.x = clamp(next.x, -bx, bx);
    s.z = clamp(next.z, -bz, bz);

    this.paintJeep(dt);
  }

  /// Puts the jeep on the ground where its state has it, nose with the slope
  /// under it, front wheels turned and every wheel rolling with its speed.
  paintJeep(dt) {
    const s = this.state;
    const layout = this.layout;
    const ground = layout.heightAt(s.x, s.z);
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const ahead = layout.heightAt(s.x + fx * 1.1, s.z + fz * 1.1);
    const behind = layout.heightAt(s.x - fx * 1.1, s.z - fz * 1.1);
    const pitch = Math.atan2(ahead - behind, 2.2);
    this.groundY = ground;
    this.kart.group.position.set(s.x, ground, s.z);
    this.kart.group.rotation.set(-pitch, s.heading, 0);
    const lock = this.steerVisual * WHEEL_LOCK;
    for (const pivot of this.kart.frontPivots) pivot.rotation.y = -lock;
    for (const spin of this.kart.spins) spin.rotation.x += (s.speed * dt) / CART_WHEEL_RADIUS;
  }

  /// Puts the camera where the view has it: behind the jeep for the drive,
  /// and above the driver's seat looking through the lenses while the
  /// binoculars are up, blending between the two as they rise and fall, the
  /// lens narrowing to the zoom with them.
  placeCamera() {
    const s = this.state;
    const g = this.raise * this.raise * (3 - 2 * this.raise);
    this.raiseEase = g;
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const ground = this.groundY;

    this.chasePos.set(s.x - fx * CHASE_BACK, ground + CHASE_UP, s.z - fz * CHASE_BACK);
    const floor = this.layout.heightAt(this.chasePos.x, this.chasePos.z) + 1.35;
    if (this.chasePos.y < floor) this.chasePos.y = floor;
    this.chaseLook.set(s.x + fx * CHASE_AHEAD, ground + 1.2, s.z + fz * CHASE_AHEAD);

    // The eye above the driver's seat: its own place in the jeep's frame.
    const cos = Math.cos(s.heading);
    const sin = Math.sin(s.heading);
    this.eye.set(
      s.x + EYE_SIDE * cos + EYE_FORWARD * fx,
      ground + EYE_UP,
      s.z - EYE_SIDE * sin + EYE_FORWARD * fz
    );
    const yaw = s.heading + this.lookYaw;
    const cp = Math.cos(this.lookPitch);
    const sp = Math.sin(this.lookPitch);
    this.gaze.set(
      this.eye.x + Math.sin(yaw) * cp * 16,
      this.eye.y + sp * 16,
      this.eye.z + Math.cos(yaw) * cp * 16
    );

    this.camPos.copy(this.chasePos).lerp(this.eye, g);
    if (g < 0.5) {
      const under = this.layout.heightAt(this.camPos.x, this.camPos.z) + 1.35;
      if (this.camPos.y < under) this.camPos.y = under;
    }
    this.camLook.copy(this.chaseLook).lerp(this.gaze, g);
    this.camera.position.copy(this.camPos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.camLook);
    const fov = this.baseFov + (BINOCULAR_FOV - this.baseFov) * g;
    if (Math.abs(this.camera.fov - fov) > 0.02) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /// Looks for a creature in the middle of the lenses: one of the kinds not
  /// yet spotted, within its reach, close enough to the middle of the view to
  /// be under the reticle, and with clear ground between it and the jeep.
  findInLenses() {
    const yaw = this.state.heading + this.lookYaw;
    const cp = Math.cos(this.lookPitch);
    const sp = Math.sin(this.lookPitch);
    const fx = Math.sin(yaw) * cp;
    const fy = sp;
    const fz = Math.cos(yaw) * cp;
    const ex = this.eye.x;
    const ey = this.eye.y;
    const ez = this.eye.z;
    let best = null;
    for (const target of TARGETS) {
      if (this.spotted.has(target.id)) continue;
      for (const animal of target.of(this)) {
        const dx = animal.x - ex;
        const dy = target.height(this, animal) - ey;
        const dz = animal.z - ez;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > target.reach * target.reach || d2 < SPOT_NEAR * SPOT_NEAR) continue;
        const d = Math.sqrt(d2);
        const dot = (dx * fx + dy * fy + dz * fz) / d;
        if (dot < SPOT_COS) continue;
        const angle = Math.acos(Math.min(1, dot));
        if (best && best.angle <= angle) continue;
        best = { target, animal, angle, d };
      }
    }
    if (!best) return null;
    const ty = best.target.height(this, best.animal);
    if (!this.clearView(ex, ey, ez, best.animal.x, ty, best.animal.z)) return null;
    return best;
  }

  /// Whether the ground stays below the line of sight from (x0, y0, z0) to
  /// (x1, y1, z1): a creature behind a hill cannot be seen through it.
  clearView(x0, y0, z0, x1, y1, z1) {
    for (let i = 1; i <= SPOT_SAMPLES; i++) {
      const t = i / (SPOT_SAMPLES + 1);
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const y = y0 + (y1 - y0) * t;
      if (this.layout.heightAt(x, z) > y + 0.15) return false;
    }
    return true;
  }

  /// One frame of the lenses looking for a creature: it is looked for every
  /// few ticks, and one held in the middle of the lenses fills the bar under
  /// it until it is spotted.
  updateSpotting(dt) {
    this.spotTimer -= dt;
    if (this.spotTimer <= 0) {
      this.spotTimer = SPOT_EVERY;
      this.focus = this.findInLenses();
    }
    if (!this.focus) {
      this.hold = Math.max(0, this.hold - dt * 2.5);
      this.paintFocus();
      return;
    }
    this.hold += dt;
    if (this.hold >= SPOT_TIME) {
      this.spot(this.focus.target);
      this.hold = 0;
      this.focus = null;
      this.spotTimer = 0;
    }
    this.paintFocus();
  }

  /// Ticks a creature off the list: its name over the lenses, a chime, the
  /// list updated — and the card once all six are spotted.
  spot(target) {
    this.spotted.add(target.id);
    this.toast = target.one;
    this.toastTimer = TOAST_TIME;
    this.toastEl.textContent = `${target.one} spotted!`;
    this.toastEl.style.display = 'block';
    this.paintList();
    ballChime();
    haptic('luck');
    if (this.spotted.size >= TARGETS.length) this.finish();
  }

  finish() {
    this.finished = true;
    this.dropFocus();
    this.doneTimeEl.textContent = `Time ${formatTime(this.elapsed)}`;
    this.doneEl.hidden = false;
    luckJingle();
    haptic('go');
  }

  /// Lets go of whatever the lenses were on.
  dropFocus() {
    this.focus = null;
    this.hold = 0;
    if (this.focusEl) this.focusEl.style.display = 'none';
  }

  clearFocus() {
    this.dropFocus();
  }

  /// The list under the clock: the count, the ticks and the clock's readout.
  paintList() {
    for (const { row, tick, target } of this.rows) {
      const found = this.spotted.has(target.id);
      row.classList.toggle('is-found', found);
      tick.style.backgroundImage = found ? `url("${iconDataURI('check', '#1f8a4c')}")` : 'none';
    }
    this.countEl.textContent = `${this.spotted.size} of ${TARGETS.length}`;
  }

  /// The clock, touched only when its hundredths move on.
  paintTime() {
    const shown = Math.floor(this.elapsed * 100);
    if (shown === this.shownTime) return;
    this.shownTime = shown;
    this.timeEl.textContent = formatTime(this.elapsed);
  }

  /// The bar and name under the reticle while a creature is under it, and
  /// hidden otherwise.
  paintFocus() {
    const show = Boolean(this.focus) && this.raiseEase > 0.7 && !this.finished;
    this.focusEl.style.display = show ? 'flex' : 'none';
    if (!show) return;
    this.focusName.textContent = `${this.focus.target.one} in the lenses — hold steady`;
    this.focusFill.style.transform = `scaleX(${clamp(this.hold / SPOT_TIME, 0, 1)})`;
  }

  /// The toast for a creature just spotted, fading away after its moment.
  paintToast(dt) {
    if (this.toastTimer <= 0) return;
    this.toastTimer -= dt;
    if (this.toastTimer <= 0) {
      this.toast = null;
      this.toastEl.style.display = 'none';
    }
  }

  /// Shows the lenses while the binoculars are up and the reticle with them.
  paintLens() {
    const g = this.raiseEase;
    if (g <= 0.01) {
      if (!this.lensShown) return;
      this.lensShown = false;
      this.lens.style.display = 'none';
      this.reticleEl.style.display = 'none';
      return;
    }
    if (!this.lensShown) {
      this.lensShown = true;
      this.lens.style.display = 'block';
    }
    this.lens.style.opacity = String(g);
    this.reticleEl.style.display = g > 0.7 && !this.finished ? 'block' : 'none';
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('pointerdown', this.onDragDown);
    window.removeEventListener('pointermove', this.onDragMove);
    window.removeEventListener('pointerup', this.onDragUp);
    window.removeEventListener('pointercancel', this.onDragUp);
    this.drive.dispose();
    this.birds.dispose();
    this.geese.dispose();
    this.sheep.dispose();
    this.wildlife.dispose();
    this.animals.dispose();
    this.env.dispose();
    // The music is the whole game's one player and goes on to the next screen.
    this.game.camera.fov = CHASE_FOV;
    this.game.camera.updateProjectionMatrix();
    clearHUD();
  }
}

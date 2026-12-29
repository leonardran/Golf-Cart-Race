// The replay screen: the victory board's Replay choice opens it and plays
// the race's last few seconds back from the low camera beside the track.
// The course, its sky and its dressing are the race's own, built again for
// the play-back; nothing in it is driven: every cart — the player's, the
// rivals' and the ghost line's — is set where the recording of the race
// has it, between the two frames the race clock falls between.
//
// The bar along the bottom holds the way back to the results, the
// play/pause switch, the timeline marked with the checkpoints the race
// passed and the speed readout. Space holds or runs the play-head, the
// arrows and a drag along the timeline scrub it, and Escape, Enter or the
// Back button leaves for the results board. A free drive keeps no recorded
// line, so its board never opens this screen.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import { addButton, clearHUD } from '../hud.js';
import { registerIcons } from '../icons.js';
import { haptic } from '../haptics.js';
import { formatTime } from '../records.js';
import { createLayout } from '../course/layout.js';
import { buildCourse } from '../course/course.js';
import { buildCheckpoints, updateCheckpointGlow } from '../course/checkpoints.js';
import { createRamps } from '../course/ramps.js';
import { createEnvironment, currentRaceWeather } from '../environment.js';
import { createGolfCart, CART_WHEEL_RADIUS } from '../models/golfCart.js';
import { createMonkey } from '../models/monkey.js';
import { skinById, loadSkinId } from '../models/skins.js';
import { monkeyById, loadMonkeyId } from '../models/monkeys.js';
import { ownedLiveryIds } from '../models/liveries.js';
import { createBoostPads, createBatteries } from '../boost.js';
import { createLuckBlocks } from '../luck.js';
import { createBirds } from '../birds.js';
import { createGeese } from '../geese.js';
import { createSheep } from '../sheep.js';
import { createWildlife } from '../wildlife.js';
import { createAnimals } from '../animals.js';
import { createWind } from '../wind.js';
import { WaterSplash } from '../splash.js';
import { replayAt, replayMarks, replayPassed } from '../replay.js';
import { createMusic } from '../music.js';
import { VictoryScene } from './VictoryScene.js';

// The low trackside camera: it sits beside the racing line on the cart's
// right, a little behind it and low over the ground there, and looks
// across at the cart and a little ahead of it — the lens the finish is
// played back through. Its floor keeps it out of a hill beside the path,
// and it never sinks below the ground the cart is over.
const CAMERA_SIDE = 4.8; // m beside the cart on its right
const CAMERA_BACK = 1.6; // m behind the cart
const CAMERA_LOW = 1.05; // m the lens sits over the ground under it
const CAMERA_AHEAD = 0.9; // m ahead of the cart the lens looks at
const CAMERA_LOOK = 0.95; // m above the ground that point is

// The rivals' half-width, for the lift when one rolls onto its side: the
// same lift the race's rivals are given (see src/rivals.js).
const TIP_HALF_WIDTH = 0.6;

// How far one press of the arrow keys scrubs the play-head.
const SEEK_STEP = 0.4; // s

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export class ReplayScene extends Scene {
  constructor(game, options = {}) {
    super(game);
    this.result = options.result ?? null;
    this.replay = null;
  }

  create() {
    const replay = this.result?.replay ?? null;
    // The game's one music player carries on over the replay too.
    this.music = createMusic();
    this.music.start();
    this.replay = replay;
    this.playing = true;
    this.time = replay ? replay.from : 0;
    this.dragging = false;
    this.dragResume = false;
    this.leaving = false;
    this.shownKmh = -1;
    this.shownFrame = -1;
    this.marks = [];
    this.pose = replay ? {
      time: replay.from,
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      rivals: replay.rivalXs.map(() => ({ x: 0, z: 0, heading: 0, speed: 0, lean: 0, tip: 0 })),
      ghost: replay.ghost ? { x: 0, z: 0, heading: 0 } : null
    } : null;
    this.kart = null;
    this.rivalKarts = [];
    this.ghostKart = null;
    this.env = null;
    this.birds = null;
    this.geese = null;
    this.sheep = null;
    this.wildlife = null;
    this.animals = null;
    this.wind = null;
    this.water = null;
    this.pads = null;
    this.batteries = null;
    this.luck = null;
    this.gates = null;
    this.golfers = [];
    this.layout = null;
    this.splash = null;
    this.wasInWater = false;

    registerIcons(['play', 'pause', 'chevron-left'], document.documentElement, '#ffffff');
    this.game.camera.up.set(0, 1, 0);

    if (replay) this.buildWorld(replay);
    this.buildBar();
    this.bindKeys();
    if (replay) this.step(0);
    this.refreshPlay();
  }

  /// Builds the course, its sky and its dressing just as the race had them,
  /// and the carts the recording moves: the player's, the rivals' and the
  /// ghost line's. `replay` is the line the race kept.
  buildWorld(replay) {
    const root = this.root;
    const camera = this.game.camera;
    this.layout = createLayout(replay.course);
    const theme = this.layout.theme;
    this.gates = buildCheckpoints(root, this.layout);
    // The course is dressed as the race had it: under the sky the race ran
    // in, so a race through snow is played back over the snow-dusted course.
    const built = buildCourse(root, this.layout, {
      gates: this.gates,
      weather: currentRaceWeather().weather
    });
    this.golfers = built.golfers;
    this.lighthouse = built.lighthouse;
    this.water = built.water;
    this.birds = createBirds(root, built.trees);
    this.geese = createGeese(root, this.layout);
    this.sheep = createSheep(root, this.layout);
    this.wildlife = createWildlife(root, this.layout);
    this.animals = createAnimals(root, this.layout);
    this.env = createEnvironment(root, camera, {
      layout: this.layout,
      theme,
      gates: { postMat: this.gates.postMat, mats: this.gates.mats }
    });
    this.wind = createWind(root, this.layout, {
      flags: built.flags,
      gates: this.gates,
      camera
    });
    // The snowflakes drift on the same wind the race's own snow drifted on.
    this.env.setWind(this.wind);
    this.pads = createBoostPads(this.layout);
    root.add(this.pads.group);
    this.luck = createLuckBlocks(this.layout);
    root.add(this.luck.group);
    this.batteries = createBatteries(this.layout);
    root.add(this.batteries.group);
    const ramps = createRamps(this.layout, built.shortcut, this.gates, {
      pads: this.pads.pads,
      luck: this.luck.blocks
    });
    root.add(ramps.group);

    // The splash the recorded cart throws up as it drives into a pond, as
    // the race throws its own: drawn only, nothing in the world sees it.
    this.splash = new WaterSplash();
    root.add(this.splash.group);

    // The player's cart in the one they raced, with the liveries the
    // clubhouse has sold on its paint and the driver at its wheel.
    this.kart = createGolfCart(skinById(loadSkinId()), ownedLiveryIds());
    this.kart.group.add(createMonkey(monkeyById(loadMonkeyId())));
    root.add(this.kart.group);

    // Every rival's cart in its own colours, its driver in the cart's paint.
    this.rivalKarts = replay.rivalSkins.map((skin) => {
      const kart = createGolfCart(skin);
      kart.group.add(createMonkey(skin.monkey ?? {
        shirt: skin.paint,
        cap: skin.trim,
        shorts: skin.accent
      }));
      root.add(kart.group);
      return kart;
    });

    // The ghost line in the pale see-through cart the race draws it in.
    if (replay.ghost) {
      this.ghostKart = buildGhostKart(replay.ghostSkin);
      root.add(this.ghostKart);
    }

    // The checkpoints the race passed inside the window, as marks on the
    // timeline: the finish gate on its far end.
    this.marks = replayMarks(replay);
  }

  /// The bar along the bottom: the way back to the results, the play/pause
  /// switch, the timeline with its checkpoints and the speed readout.
  buildBar() {
    const bar = document.createElement('div');
    bar.className = 'replay-bar';
    document.getElementById('hud').appendChild(bar);
    this.bar = bar;

    this.backButton = addButton({
      icon: 'chevron-left',
      label: 'Back to the results',
      onPress: () => this.toBoard(),
      parent: bar,
      style: { position: 'static' }
    });
    this.backButton.classList.add('replay-back');

    // The play/pause switch: Space does the same from a keyboard.
    this.playButton = addButton({
      icon: 'pause',
      label: 'Pause the replay',
      onPress: () => this.togglePlay(),
      parent: bar,
      style: { position: 'static' }
    });
    this.playButton.classList.add('replay-play');

    // The timeline: the checkpoints the race passed are marked along it,
    // and the play-head runs its length as the race plays back. It is a
    // slider to a screen reader, and a drag along it scrubs the play-head.
    this.timeline = document.createElement('div');
    this.timeline.className = 'replay-timeline';
    this.timeline.setAttribute('role', 'slider');
    this.timeline.setAttribute('tabindex', '0');
    this.timeline.setAttribute('aria-label', 'Replay timeline');
    this.timeline.setAttribute('aria-valuemin', '0');
    this.timeline.setAttribute('aria-valuemax', '1000');
    this.timeline.setAttribute('aria-valuenow', '0');
    this.track = document.createElement('div');
    this.track.className = 'replay-track';
    this.fill = document.createElement('div');
    this.fill.className = 'replay-fill';
    this.knob = document.createElement('div');
    this.knob.className = 'replay-knob';
    this.track.append(this.fill, this.knob);
    for (const mark of this.marks) {
      const tick = document.createElement('span');
      tick.className = 'replay-mark';
      tick.style.left = `${(mark.at * 100).toFixed(2)}%`;
      tick.setAttribute('aria-hidden', 'true');
      this.track.appendChild(tick);
    }
    this.timeline.appendChild(this.track);
    bar.appendChild(this.timeline);

    // The speed readout: how fast the player's cart was going at the
    // play-head, in km/h.
    this.speedText = document.createElement('div');
    this.speedText.className = 'replay-speed';
    this.speedText.textContent = '0 km/h';
    bar.appendChild(this.speedText);

    this.onPointerDown = (event) => {
      event.preventDefault();
      if (this.dragging || !this.replay) return;
      this.dragging = true;
      this.dragResume = this.playing;
      this.playing = false;
      this.refreshPlay();
      try {
        this.timeline.setPointerCapture(event.pointerId);
      } catch {
        // A synthetic pointer has no capture: the timeline still scrubs.
      }
      this.dragTo(event);
    };
    this.onPointerMove = (event) => {
      if (!this.dragging) return;
      event.preventDefault();
      this.dragTo(event);
    };
    this.onPointerUp = () => {
      if (!this.dragging) return;
      this.dragging = false;
      if (this.dragResume && this.replay && this.time < this.replay.to) {
        this.playing = true;
        this.refreshPlay();
      }
      haptic('tick');
    };
    this.timeline.addEventListener('pointerdown', this.onPointerDown);
    this.timeline.addEventListener('pointermove', this.onPointerMove);
    this.timeline.addEventListener('pointerup', this.onPointerUp);
    this.timeline.addEventListener('pointercancel', this.onPointerUp);
  }

  /// A pointer along the timeline: the play-head follows the finger along
  /// the track, so a scrub shows the moment it is dragged to.
  dragTo(event) {
    if (!this.replay) return;
    const rect = this.track.getBoundingClientRect();
    if (!(rect.width > 0)) return;
    this.seek((event.clientX - rect.left) / rect.width);
  }

  bindKeys() {
    this.onKey = (event) => {
      if (event.repeat) return;
      if (event.code === 'Space') {
        event.preventDefault();
        this.togglePlay();
      } else if (event.code === 'Escape' || event.code === 'Enter') {
        event.preventDefault();
        this.toBoard();
      } else if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        event.preventDefault();
        if (!this.replay) return;
        const span = Math.max(0.01, this.replay.to - this.replay.from);
        const step = (event.code === 'ArrowLeft' ? -SEEK_STEP : SEEK_STEP) / span;
        // Scrubbing holds the play-head where it is moved to, as a drag
        // along the timeline does.
        this.playing = false;
        this.refreshPlay();
        this.seek(this.at() + step);
        haptic('tick');
      }
    };
    window.addEventListener('keydown', this.onKey);
  }

  /// How far along the timeline the play-head is, 0 to 1.
  at() {
    const replay = this.replay;
    if (!replay) return 0;
    const span = replay.to - replay.from;
    if (!(span > 0)) return 0;
    return clamp((this.time - replay.from) / span, 0, 1);
  }

  /// Moves the play-head to `at`, 0 to 1 along the timeline: the picture
  /// follows at once, so a scrub shows the moment it is dragged to.
  seek(at) {
    const replay = this.replay;
    if (!replay || !this.pose) return;
    const span = replay.to - replay.from;
    this.time = replay.from + clamp(at, 0, 1) * span;
    this.step(0);
  }

  /// Starts or holds the play-back: a play-head that is already at the end
  /// starts again from the front, and the switch shows what a press does.
  setPlaying(on) {
    const replay = this.replay;
    if (!replay) return;
    if (on && this.time >= replay.to) this.time = replay.from;
    this.playing = on;
    this.refreshPlay();
  }

  togglePlay() {
    if (!this.replay) return;
    this.setPlaying(!this.playing);
    haptic('tick');
  }

  refreshPlay() {
    if (!this.playButton) return;
    this.playButton.style.backgroundImage = `var(--icon-${this.playing ? 'pause' : 'play'})`;
    this.playButton.setAttribute('aria-label', this.playing ? 'Pause the replay' : 'Play the replay');
    this.playButton.setAttribute('aria-pressed', String(!this.playing));
  }

  /// One frame of the play-back: the carts are set where the recording has
  /// them at the play-head, the camera takes its low place beside the
  /// player's cart, and the course goes on around them — the sky, the wind,
  /// the pond, the flags, the pads, the blocks and the wildlife. `dt` is
  /// the step the wheels and the world move on by, 0 when the play-head was
  /// only scrubbed.
  step(dt) {
    const replay = this.replay;
    if (!replay || !this.pose || !this.layout) return;
    const pose = replayAt(replay, this.time, this.pose);
    const layout = this.layout;

    // The player's cart on the ground at the recorded pose, its nose with
    // the slope under it and its wheels rolling with the speed it had.
    placeOnGround(this.kart.group, layout, pose.x, pose.z, pose.heading, 0, 0);
    for (const spin of this.kart.spins) spin.rotation.x += (pose.speed * dt) / CART_WHEEL_RADIUS;

    // Every rival's cart in its own pose: leaning into the turn and rolled
    // onto its side if it went over, its wheels rolling with its speed.
    for (let i = 0; i < this.rivalKarts.length; i++) {
      const rival = pose.rivals[i];
      const kart = this.rivalKarts[i];
      placeOnGround(kart.group, layout, rival.x, rival.z, rival.heading, rival.lean, rival.tip);
      for (const spin of kart.spins) spin.rotation.x += (rival.speed * dt) / CART_WHEEL_RADIUS;
    }

    // The ghost line: the pale cart at the pose the ghost held, which is
    // only ever drawn — nothing bumps into it.
    if (this.ghostKart && pose.ghost) {
      placeOnGround(this.ghostKart, layout, pose.ghost.x, pose.ghost.z, pose.ghost.heading, 0, 0);
    }

    // The course goes on around the play-head, the race's own world: the
    // sky and the weather, the wind, the ponds, the flags, the pads, the
    // blocks and the wildlife. Only the carts are held to the recording.
    const camera = this.game.camera;
    this.env.update(dt);
    // The lighthouse on Cliffside Links keeps turning its lamp and sweeping
    // its beam after dusk, as it did in the race.
    if (this.lighthouse) this.lighthouse.update(dt, this.env.darkness, this.env.mist);
    this.wind.update(dt, this.env, camera);
    this.water.update(dt, this.env, this.wind.strength);
    this.pads.update(dt);
    this.batteries.update(dt);
    this.luck.update(dt);
    this.birds.update(dt);
    updateCheckpointGlow(this.gates, replayPassed(replay, pose.time), pose.time, this.env.darkness);
    this.geese.update(dt, pose);
    this.sheep.update(dt, pose);
    this.wildlife.update(dt, pose);
    this.animals.update(dt, pose);
    for (const golfer of this.golfers) golfer.update(dt, pose, layout);

    // The splash: as the recorded cart drives into a pond — once on the
    // way in, never again while it sits in the water — a ring of droplets
    // and a foam ring are thrown up where the race threw its own.
    const inWater = this.water.contains(pose.x, pose.z);
    if (inWater && !this.wasInWater && this.splash) {
      const pond = this.water.pondAt(pose.x, pose.z);
      if (pond) {
        this.splash.splash(
          pose.x,
          pond.y,
          pose.z,
          clamp(Math.abs(pose.speed) / 8, 0.4, 1)
        );
      }
    }
    this.wasInWater = inWater;
    this.splash.update(dt);

    this.placeCamera(pose);
    this.updateHud(pose, replay);
  }

  /// The low trackside camera on the player's cart: beside it on its right,
  /// a little behind and low over the ground there — kept out of the hills
  /// under it — looking across at the cart and a little ahead.
  placeCamera(pose = null) {
    const at = pose ?? this.pose;
    if (!at || !this.layout) return;
    const camera = this.game.camera;
    const fx = Math.sin(at.heading);
    const fz = Math.cos(at.heading);
    const x = at.x + fz * CAMERA_SIDE - fx * CAMERA_BACK;
    const z = at.z - fx * CAMERA_SIDE - fz * CAMERA_BACK;
    const ground = this.layout.heightAt(at.x, at.z);
    const floor = this.layout.heightAt(x, z) + CAMERA_LOW;
    camera.position.set(x, Math.max(floor, ground + CAMERA_LOW), z);
    camera.lookAt(
      at.x + fx * CAMERA_AHEAD,
      ground + CAMERA_LOOK,
      at.z + fz * CAMERA_AHEAD
    );
  }

  /// Paints the bar from the play-head: the speed readout in km/h, and the
  /// timeline's fill and knob where the race clock is along it.
  updateHud(pose, replay) {
    const kmh = Math.round(Math.abs(pose.speed) * 3.6);
    if (kmh !== this.shownKmh) {
      this.shownKmh = kmh;
      this.speedText.textContent = `${kmh} km/h`;
    }
    const span = replay.to - replay.from;
    const at = span > 0 ? clamp((pose.time - replay.from) / span, 0, 1) : 0;
    // The drawn position is kept to the tenth of a percent, so a frame that
    // barely moves the play-head touches no DOM at all.
    const shown = Math.round(at * 1000);
    if (shown !== this.shownFrame) {
      this.shownFrame = shown;
      const pct = `${(shown / 10).toFixed(1)}%`;
      this.fill.style.width = pct;
      this.knob.style.left = pct;
      this.timeline.setAttribute('aria-valuenow', String(shown));
      this.timeline.setAttribute('aria-valuetext', formatTime(pose.time));
    }
  }

  update(dt) {
    this.music.update(dt, 0);
    const replay = this.replay;
    if (!replay || !this.pose || !this.playing) return;
    this.time += dt;
    if (this.time >= replay.to) {
      // The end of the line: the play-head rests on the last frame, and the
      // switch shows a play, which starts the play-back again from the top.
      this.time = replay.to;
      this.playing = false;
      this.refreshPlay();
    }
    this.step(dt);
  }

  resize(width, height) {
    const camera = this.game.camera;
    // The lens is the race's own: a little wider on a panel held tall.
    camera.fov = width < height ? 72 : 60;
    camera.updateProjectionMatrix();
    this.placeCamera();
  }

  /// Back to the results board, the same as the Back button, Escape and
  /// Enter: the play-back ends with the ceremony the board comes up over.
  toBoard() {
    if (this.leaving) return;
    this.leaving = true;
    this.game.start(VictoryScene, this.result);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    if (this.env) this.env.dispose();
    if (this.birds) this.birds.dispose();
    if (this.geese) this.geese.dispose();
    if (this.sheep) this.sheep.dispose();
    if (this.wildlife) this.wildlife.dispose();
    if (this.animals) this.animals.dispose();
    clearHUD();
  }
}

/// Sets a cart on the ground at the recorded pose: its nose up or down
/// with the slope under it, its body rolled by the lean it held and onto
/// its side if it tipped — lifted by the half-width it rolls onto, so no
/// part of it sinks into the ground.
function placeOnGround(group, layout, x, z, heading, lean, tip) {
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  const ahead = layout.heightAt(x + fx * 1.2, z + fz * 1.2);
  const behind = layout.heightAt(x - fx * 1.2, z - fz * 1.2);
  const pitch = Math.atan2(ahead - behind, 2.4);
  const lift = Math.abs(Math.sin(tip)) * TIP_HALF_WIDTH;
  group.position.set(x, layout.heightAt(x, z) + lift, z);
  group.rotation.set(-pitch, heading, lean + tip);
}

/// The ghost line's cart: the cart and the driver the ghost was set in,
/// drawn in one pale see-through material so it reads as a ghost rather
/// than as a cart to race — the same pale cart the race draws it in.
function buildGhostKart(ghostSkin) {
  const skin = skinById(ghostSkin?.skinId ?? loadSkinId());
  const kart = createGolfCart(skin, ownedLiveryIds());
  kart.group.add(createMonkey(monkeyById(ghostSkin?.monkeyId ?? loadMonkeyId())));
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
  return kart.group;
}

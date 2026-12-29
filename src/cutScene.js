// The cut scene before a race: a few shots over the course — the sweep in
// from high over the hills, the line-up on the grid and the settle into the
// start view, where the start lights count the grid in — with letterbox
// bars and a title card over the picture. While the line-up shot sweeps
// across the grid every driver stands beside their cart and hops into the
// driver's seat, one after another — the rivals first and the player last —
// so the picture shows everybody getting into their car before the lights
// count them in. Space, Enter or a tap on the picture skips the whole of
// it, and the Skip button does the same: the shots go at once, every
// driver is sat in their cart and the camera snaps to the start view.
// Nothing in the race is touched: the cart, the rivals and the clock all
// wait for the green as they do without a cut.
//
// Built from DOM like the rest of the HUD — Three has no text and no
// hit-testing on objects — and the camera is moved here in the world, not on
// a screen of its own.

import * as THREE from 'three';
import { addButton, addText } from './hud.js';
import { hasTouchScreen } from './controls.js';
import { registerIcons } from './icons.js';

// The cut's own ink: the light paper of the title card's words over the
// picture, and the gold of the series line under them.
const INK = '#fff6df';

const BAR_IN = 0.45; // seconds the letterbox bars take to close or open
const CARD_IN = 0.4; // seconds a title card takes to come or go
const RISE = 18; // pixels a title card rises as it comes in

// Getting in: every driver stands beside their cart on the grid and hops
// into the driver's seat while the line-up shot plays. A hop lasts
// BOARD_TIME, the next driver steps up BOARD_STAGGER after the one before,
// and the first starts BOARD_LEAD into the line-up shot — so the last, the
// player, is in the seat before the shot settles behind their cart. The
// racer stands BOARD_SIDE metres beside the seat and BOARD_BACK behind it,
// with the middle of the seat carried off the cart's floor far enough for
// their feet to stand on the ground, and the hop peaks BOARD_HOP over the
// seat's own height.
const BOARD_LEAD = 0.15; // seconds into the line-up shot
const BOARD_STAGGER = 0.38; // seconds between one driver's hop and the next
const BOARD_TIME = 0.62; // seconds one hop takes
const BOARD_SIDE = 1.05; // metres beside the seat
const BOARD_BACK = 0.45; // metres behind the seat
const BOARD_FEET = 0.21; // metres the middle of the seat stands over its feet
const BOARD_HOP = 0.35; // metres the hop peaks over the seat's height
const BOARD_TURN = Math.PI / 2; // rad the standing driver faces the cart at

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const ease = (t) => t * t * (3 - 2 * t);

/// The shots, in the order they play: how long each holds, the wider lens it
/// takes, where the camera comes from and settles to, and the point it looks
/// at from each. The first two carry a title card; the last settles into
/// `rest`, the view the start lights are counted in.
function buildShots({ layout, grid, rest }) {
  const p = layout.points[0];
  const t = layout.tangents[0];
  const ground = layout.heightAt(p.x, p.z);
  const fx = t.x;
  const fz = t.z;
  const rx = fz;
  const rz = -fx;
  const at = (x, y, z) => new THREE.Vector3(x, y, z);
  const spot = (ahead, side, up) => at(
    p.x + fx * ahead + rx * side,
    ground + up,
    p.z + fz * ahead + rz * side
  );

  // The middle of the grid the carts line up on, a little behind the start
  // line between its two rows.
  let gx = 0;
  let gz = 0;
  for (const place of grid) {
    gx += place.x;
    gz += place.z;
  }
  gx /= grid.length;
  gz /= grid.length;
  const gy = layout.heightAt(gx, gz);
  const rowAt = (back, side, up) => at(
    gx - fx * back + rx * side,
    gy + up,
    gz - fz * back + rz * side
  );

  return [
    {
      // High over the course, sweeping in towards the start line.
      time: 3,
      lens: 8,
      from: spot(-92, 0, 56),
      fromLook: at(p.x, ground + 4, p.z),
      to: spot(-44, 0, 24),
      toLook: at(p.x + fx * 8, ground + 3, p.z + fz * 8)
    },
    {
      // The line-up on the grid, sweeping across the four carts.
      time: 2.6,
      lens: 2,
      from: rowAt(9, -8, 2.8),
      fromLook: at(gx, gy + 1, gz),
      to: rowAt(9, 8, 2.8),
      toLook: at(gx, gy + 1, gz)
    },
    {
      // The settle: from the side of the cart into the view the start
      // lights are counted in.
      time: 2.2,
      lens: 0,
      from: rowAt(9, 4.5, 2.8),
      fromLook: at(gx, gy + 1, gz),
      to: rest.eye.clone(),
      toLook: rest.lookAt.clone()
    }
  ];
}

export class CutScene {
  constructor({ layout, grid, onSkip }) {
    this.layout = layout;
    this.grid = grid;
    this.onSkip = onSkip;
    this.shots = [];
    this.titles = [];
    this.active = false;
    this.index = 0;
    this.clock = 0;
    this.elapsed = 0;
    this.total = 0;
    this.drivers = [];
    this.boardAt = 0;
    this.eye = new THREE.Vector3();
    this.lookAt = new THREE.Vector3();

    registerIcons(['skip-forward'], document.documentElement, INK);

    // The picture's own layer: the bars, the title card and the Skip
    // button over the course, and a tap anywhere on it skips the cut.
    this.element = document.createElement('div');
    this.element.className = 'cut-screen';
    this.element.hidden = true;
    this.element.style.pointerEvents = 'auto';
    this.element.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (this.onSkip) this.onSkip();
      else this.skip();
    });

    // The letterbox bars, which close over the picture at the top and the
    // bottom while the shots play.
    this.topBar = document.createElement('div');
    this.topBar.className = 'cut-bar cut-bar-top';
    this.bottomBar = document.createElement('div');
    this.bottomBar.className = 'cut-bar cut-bar-bottom';
    this.element.append(this.topBar, this.bottomBar);

    // The title card: the course or the series, with its own line under it.
    this.card = document.createElement('div');
    this.card.className = 'cut-card';
    this.cardTitle = document.createElement('div');
    this.cardTitle.className = 'cut-title';
    this.cardLine = document.createElement('div');
    this.cardLine.className = 'cut-line';
    this.card.append(this.cardTitle, this.cardLine);
    this.element.appendChild(this.card);

    // The Skip button in the corner, with a line saying what a key does.
    this.skipButton = addButton({
      icon: 'skip-forward',
      label: 'Skip the cut scene',
      onPress: () => this.skip(),
      parent: this.element,
      style: { position: 'absolute' }
    });
    this.skipButton.classList.add('cut-skip');
    this.hint = addText(hasTouchScreen() ? 'Tap to skip' : 'Space to skip', {
      left: 'calc(env(safe-area-inset-left) + 22px)',
      bottom: 'calc(env(safe-area-inset-bottom) + 28px)',
      fontSize: '13px',
      fontWeight: '600',
      letterSpacing: '0.04em',
      color: '#dfe6ee'
    }, this.element);
    this.hint.classList.add('cut-hint');

    document.getElementById('hud').appendChild(this.element);
  }

  get playing() {
    return this.active;
  }

  /// The wider lens the shot playing takes, in degrees over the scene's own;
  /// nothing once the cut is over.
  get lens() {
    if (!this.active) return 0;
    return this.shots[this.index]?.lens ?? 0;
  }

  /// Starts the cut scene from its first shot: `rest` is where the camera
  /// settles for the start lights, `titles` the cards its shots write over
  /// the picture, one for each of the first shots, and `drivers` the
  /// drivers on the grid, rivals first and the player last, who stand
  /// beside their carts and hop into the seat while the line-up shot plays.
  start({ rest, titles = [], drivers = [] }) {
    this.shots = buildShots({ layout: this.layout, grid: this.grid, rest });
    this.titles = titles;
    this.drivers = drivers;
    // The line-up shot is the second, so it starts after the sweep in:
    // every driver's hop is clocked from its first moments.
    this.boardAt = (this.shots[1] ? this.shots[0].time : 0) + BOARD_LEAD;
    this.index = 0;
    this.clock = 0;
    this.elapsed = 0;
    this.total = this.shots.reduce((sum, shot) => sum + shot.time, 0);
    this.board(0);
    this.active = true;
    this.element.hidden = false;
    document.getElementById('hud').classList.add('is-cut');
    this.nextCard();
  }

  /// One frame of the cut: the shot playing moves the camera along its own
  /// path — eased from where it comes from to where it settles — and looks
  /// from the one point to the other. Once the last shot has run its time
  /// the cut ends, with the camera left at the start view it settles on.
  update(dt, camera) {
    if (!this.active) return;
    this.elapsed = Math.min(this.total, this.elapsed + dt);
    this.clock += dt;
    while (this.index < this.shots.length - 1 && this.clock >= this.shots[this.index].time) {
      this.clock -= this.shots[this.index].time;
      this.index++;
      this.nextCard();
    }
    const shot = this.shots[this.index];
    const t = ease(clamp01(shot.time > 0 ? this.clock / shot.time : 1));
    this.eye.copy(shot.from).lerp(shot.to, t);
    this.lookAt.copy(shot.fromLook).lerp(shot.toLook, t);
    camera.up.set(0, 1, 0);
    camera.position.copy(this.eye);
    camera.lookAt(this.lookAt);
    this.animate(shot);
    this.board(this.elapsed);
    if (this.elapsed >= this.total) this.finish();
  }

  /// Every driver on the grid in their place for the cut at race clock
  /// `time`: standing beside their cart until their turn comes, hopping
  /// into the seat as the line-up shot sweeps across them, and sat in it
  /// once the hop is done.
  board(time) {
    for (let i = 0; i < this.drivers.length; i++) {
      const driver = this.drivers[i];
      const place = this.placeOf(driver);
      const t = clamp01((time - (this.boardAt + i * BOARD_STAGGER)) / BOARD_TIME);
      this.boardPose(driver, place, t, time, i);
    }
  }

  /// Where the driver's seat is in the cart's own space, kept the first
  /// time they are moved: the middle of the seat and the turn they sit
  /// facing, so every cut puts them back there exactly.
  placeOf(driver) {
    if (!driver.userData.board) {
      driver.userData.board = {
        seat: driver.position.clone(),
        turn: driver.rotation.clone()
      };
    }
    return driver.userData.board;
  }

  /// One driver at their place in the hop: standing on the ground beside
  /// the cart and facing it before their turn, springing over the side
  /// with the seat rising under them as they turn to face the way the cart
  /// does, and settling into the driver's seat when the hop is done.
  boardPose(driver, place, t, time, index) {
    const seat = place.seat;
    if (t >= 1) {
      driver.position.copy(seat);
      driver.rotation.copy(place.turn);
      return;
    }
    const standX = seat.x - BOARD_SIDE;
    const standZ = seat.z - BOARD_BACK;
    if (t <= 0) {
      // A small bob on the spot, so a driver waiting their turn reads as
      // alive at the wheel's side rather than set down there like a statue.
      const bob = Math.sin(time * 4.5 + index * 1.3) * 0.015;
      driver.position.set(standX, BOARD_FEET + bob, standZ);
      driver.rotation.set(0, BOARD_TURN, 0);
      return;
    }
    const k = ease(t);
    const hop = Math.sin(Math.PI * t);
    driver.position.set(
      standX + (seat.x - standX) * k,
      BOARD_FEET + (seat.y - BOARD_FEET) * k + BOARD_HOP * hop,
      standZ + (seat.z - standZ) * k
    );
    // They have turned to face down the course by the time the seat takes
    // them, leaning into the hop until they land.
    driver.rotation.set(0.25 * hop, BOARD_TURN * (1 - ease(Math.min(1, t * 1.5))), 0);
  }

  /// The running of the card and the bars over the shot playing: the card
  /// comes in with its words and goes out before the shot ends, and the
  /// bars close in at the first shot and open again at the last.
  animate(shot) {
    const card = this.titles[this.index] ?? null;
    const fade = card
      ? clamp01(this.clock / CARD_IN) * clamp01((shot.time - this.clock) / CARD_IN)
      : 0;
    this.card.style.opacity = String(fade);
    this.card.style.transform = `translateY(${(1 - fade) * RISE}px)`;
    const open = clamp01(this.elapsed / BAR_IN) * clamp01((this.total - this.elapsed) / BAR_IN);
    const out = (1 - open) * 100;
    this.topBar.style.transform = `translateY(${-out}%)`;
    this.bottomBar.style.transform = `translateY(${out}%)`;
  }

  /// A title card comes up with the words of the shot: the course or the
  /// series, and the line under it.
  nextCard() {
    const card = this.titles[this.index] ?? null;
    if (card) {
      this.cardTitle.textContent = card.title;
      this.cardLine.textContent = card.line;
    }
    this.card.style.opacity = '0';
  }

  /// Skips the cut scene at once: the shots are over and the camera is left
  /// for the scene to put at the start view.
  skip() {
    if (!this.active) return;
    this.clock = this.shots[this.shots.length - 1].time;
    this.elapsed = this.total;
    this.finish();
  }

  finish() {
    // The cut is over, naturally or skipped: every driver is sat in the
    // seat, whatever their hop was doing when the picture went.
    this.board(this.total);
    this.active = false;
    this.element.hidden = true;
    document.getElementById('hud').classList.remove('is-cut');
  }

  dispose() {
    if (this.drivers.length > 0) this.board(this.total);
    document.getElementById('hud').classList.remove('is-cut');
    this.element.remove();
  }
}

export function createCutScene(options) {
  return new CutScene(options);
}

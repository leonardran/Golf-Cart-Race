// The results board: the player's final place, every racer's time, and the
// ceremony itself — the top three carts up on the podium, with confetti and
// the trophy when the player takes the win, and the winner and the gap to
// close when they are beaten. A championship race pays its points into the
// cup's table, which the board shows in place of the times, and its last
// race crowns the champion there and on the top step of the podium. A time
// attack has no place to take and no rivals to beat: its board lists the
// player's own time against the course's best, with no podium under it. R or
// Enter races again — the next course of a cup, a fresh cup after the last,
// or the time attack against the best it has set down — Escape goes back to
// the menu, and both are on the board as buttons too.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import { addButton, addText, clearHUD } from '../hud.js';
import { registerIcons } from '../icons.js';
import { haptic } from '../haptics.js';
import { material, part } from '../models/parts.js';
import { createGolfCart } from '../models/golfCart.js';
import { createMonkey } from '../models/monkey.js';
import { skinById, loadSkinId } from '../models/skins.js';
import { monkeyById, loadMonkeyId } from '../models/monkeys.js';
import { formatTime } from '../records.js';
import { formatScore } from '../style.js';
import { courseName } from '../course/layout.js';
import { racerId, resetCup, CUP_POINTS, pointsLabel } from '../cup.js';
import { ordinal } from '../rivals.js';
import { addMuteButton, toggleMuted } from '../sound.js';
import { PlayScene } from './PlayScene.js';
import { StartScene } from './StartScene.js';

// The ceremony: 2nd on the left of the picture, the winner in the middle on
// the tallest step, 3rd on the right. A step's medal is the colour of its
// place, so the podium reads without a word written on it.
const STEPS = [
  { place: 2, x: -1.78, height: 0.36, medal: '#cfd6de' },
  { place: 1, x: 0, height: 0.62, medal: '#f2c14e' },
  { place: 3, x: 1.78, height: 0.22, medal: '#cd8b52' }
];
const STEP_WIDTH = 1.7;
const STEP_DEPTH = 1.7;
const STAGE_TOP = 0.14;
const CART_SCALE = 0.8;
const TROPHY_SCALE = 0.85;
const TROPHY_Z = 2.05;

// The ceremony the camera has to fit: the three carts on their steps, from
// the grass up to the winner's roof.
const COMPOSE_H = 2.9;
const FOCUS_Y = 1.3;
const FOCUS_Z = -0.1;
const TILT = 0.38; // rad the camera looks down at the podium from
const FRAME_FOV = 46;
const FREE_FILL = 0.84; // how much of the room above the board it fills

// The corners of the ceremony: the steps and the carts on them, and the prize
// in front of them. The camera is fitted to these, so no part is ever
// cropped off the panel.
const CEREMONY_CORNERS = [];
for (const x of [-2.63, 2.63]) {
  for (const y of [0, 2.85]) {
    for (const z of [-0.95, 0.95]) CEREMONY_CORNERS.push(new THREE.Vector3(x, y, z));
  }
}
for (const x of [-0.45, 0.45]) {
  for (const y of [STAGE_TOP, 1.55]) {
    for (const z of [1.25, 2.85]) CEREMONY_CORNERS.push(new THREE.Vector3(x, y, z));
  }
}

const PROJECTED = new THREE.Vector3();

/// The ceremony's box on the panel, in pixels, for the camera as it stands.
function projectCeremony(camera, width, height) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const corner of CEREMONY_CORNERS) {
    PROJECTED.copy(corner).project(camera);
    const x = (PROJECTED.x * 0.5 + 0.5) * width;
    const y = (0.5 - PROJECTED.y * 0.5) * height;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return {
    width: maxX - minX,
    height: maxY - minY,
    centreY: (minY + maxY) / 2
  };
}

// The board's own ink, on paper of its own: the ceremony is a bright day in
// the game's palette, so the card is the same in either system appearance.
const INK = '#141b26';
const FADED = '#5d6a7a';
const GOLD = '#b7791f';

const CONFETTI_COLORS = ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#457b9d', '#f2c14e'];

export class VictoryScene extends Scene {
  constructor(game, result) {
    super(game);
    this.result = result;
  }

  create() {
    const result = this.result;
    this.placements = Array.isArray(result.placements) ? result.placements : [];
    this.mine = this.placements.find((entry) => entry.isPlayer) ?? null;
    this.winner = this.placements[0] ?? null;
    this.won = this.mine !== null && this.mine.place === 1;
    // A time attack has no place to take and no rivals to beat: the board
    // lists the player's own run against this course's best instead, and
    // there is no podium under it.
    this.timeAttack = result.timeAttack ?? null;
    // The cup: a championship race brings its number and the table the
    // points have added up to, and the last race brings the champion too —
    // crowned on the board, and on the top step of the podium.
    this.cup = result.cup ?? null;
    this.cupFinal = Boolean(this.cup && this.cup.final);
    this.champion = this.cup?.champion ?? null;
    this.championIsPlayer = Boolean(this.champion && this.champion.id === 'you');
    // What the ceremony celebrates: the race's win, or on the last race of a
    // cup the championship itself.
    this.celebrate = this.cupFinal ? this.championIsPlayer : this.won;
    this.clock = 0;
    this.karts = [];
    this.leaving = false;

    // The bright day the race was run in, so the ceremony belongs to it.
    this.root.background = new THREE.Color('#9fd8f5');
    this.root.fog = new THREE.Fog('#c9e9f7', 26, 130);
    this.root.add(new THREE.AmbientLight(0xffffff, 1.3));
    const sun = new THREE.DirectionalLight(0xfff3d6, 2.2);
    sun.position.set(5, 9, 6);
    this.root.add(sun);

    // The green the ceremony stands on, out to the fog.
    const field = new THREE.Mesh(new THREE.CircleGeometry(70, 56), material('#6db35a', 0.95));
    field.rotation.x = -Math.PI / 2;
    this.root.add(field);

    registerIcons(['rotate-ccw', 'home', 'chevron-right', 'trophy', 'volume-2', 'volume-x'], document.documentElement, INK);
    this.buildPodium();
    this.buildBoard();
    // The sound switch in the corner: the ceremony keeps the top of the
    // screen and the board the bottom, so the corner is its own (see
    // src/sound.js).
    this.soundButton = addMuteButton({
      position: 'absolute',
      top: 'calc(env(safe-area-inset-top) + 12px)',
      right: 'calc(env(safe-area-inset-right) + 12px)',
      width: '52px',
      height: '52px'
    });
    this.bindKeys();

    // A cheerful double tick as the board comes up: the win lands before the
    // player has read a word of it.
    if (this.celebrate) haptic('luck');
  }

  /// The stage, the three steps, and the cart and driver in each of the top
  /// three places — with the prize and the confetti for a win. A time attack
  /// has no places to stand on, so the board is its whole ceremony.
  buildPodium() {
    if (this.timeAttack) return;
    part(this.root, new THREE.CylinderGeometry(3.4, 3.6, STAGE_TOP, 48),
      material('#ded7c5', 0.9), [0, STAGE_TOP / 2, FOCUS_Z]);

    for (const step of STEPS) {
      // The step in stone, with the medal for its place along its top edge.
      const base = STAGE_TOP + step.height;
      part(this.root, new THREE.BoxGeometry(STEP_WIDTH, step.height, STEP_DEPTH),
        material('#3c4351', 0.9), [step.x, STAGE_TOP + step.height / 2, 0]);
      part(this.root, new THREE.BoxGeometry(STEP_WIDTH + 0.06, 0.07, STEP_DEPTH + 0.06),
        material(step.medal, 0.35, { metalness: 0.55 }), [step.x, base - 0.02, 0]);

      // The racer in that place, cart and driver up on its step facing the
      // camera, the outer two turned a little towards the winner.
      const entry = this.podiumEntry(step.place);
      if (!entry) continue;
      const skin = entry.skin ?? cartFor(entry);
      const kart = createGolfCart(skin);
      kart.group.add(createMonkey(entry.monkey ?? driverFor(entry, skin)));
      kart.group.scale.setScalar(CART_SCALE);
      kart.group.position.set(step.x, base, 0);
      kart.group.rotation.y = -Math.sign(step.x) * 0.16;
      this.root.add(kart.group);
      this.karts.push({ kart, base, phase: this.karts.length * 2.1 });
    }

    if (!this.celebrate) return;
    // The champion's prize, standing on the stage in front of the steps, and
    // a shower of confetti over the whole ceremony.
    this.trophy = buildTrophy();
    this.trophy.scale.setScalar(TROPHY_SCALE);
    this.trophy.position.set(0, STAGE_TOP, TROPHY_Z);
    this.root.add(this.trophy);

    this.confetti = buildConfetti();
    this.root.add(this.confetti.points);
  }

  /// The racer in a place on the podium: the race's own places as they
  /// finished, or on the last race of a cup the top three of the table,
  /// with the champion on the top step.
  podiumEntry(place) {
    if (!this.cupFinal) return this.placements.find((entry) => entry.place === place);
    const row = this.cup.rows[place - 1];
    if (!row) return null;
    const raced = this.placements.find((entry) => racerId(entry) === row.id);
    // Every racer who ran the last race is in its placements, with the cart
    // and driver they ran it in; a row without one still stands on its step
    // in its own colour.
    return raced ?? {
      place,
      name: row.name,
      color: row.color,
      isPlayer: row.id === 'you'
    };
  }

  /// The board: the place in a medal, how the race ended, every racer's place
  /// and time, and the two ways on.
  buildBoard() {
    const board = document.createElement('div');
    board.className = 'results-board';
    // The card takes no taps: its buttons opt in, and the world behind it
    // keeps the ones meant for it.
    board.style.pointerEvents = 'none';
    document.getElementById('hud').appendChild(board);
    this.board = board;

    const head = document.createElement('div');
    head.className = 'results-head';
    board.appendChild(head);

    const badge = document.createElement('div');
    badge.className = 'results-badge' + (this.celebrate ? ' is-win' : '');
    badge.textContent = this.mine ? String(this.mine.place) : '–';
    badge.setAttribute('aria-hidden', 'true');
    head.appendChild(badge);

    const words = document.createElement('div');
    words.className = 'results-words';
    head.appendChild(words);

    if (this.timeAttack) {
      // A time attack: the player's own run against this course's best,
      // with no place to take and no rivals to beat.
      const record = Boolean(this.result.isRecord);
      addText(record ? 'New course best!' : 'Time attack', {
        position: 'static',
        fontSize: '20px',
        fontWeight: '800',
        color: record ? GOLD : INK
      }, words);
      addText(this.attackLine(), {
        position: 'static',
        fontSize: '13px',
        fontWeight: '600',
        color: record ? GOLD : INK
      }, words);
    } else if (this.cup) {
      // A championship race: the race and what it paid, and on the last
      // course the champion crowned, or the gap the player has to close.
      addText(this.cupTitle(), {
        position: 'static',
        fontSize: '20px',
        fontWeight: '800',
        color: this.cupFinal && this.championIsPlayer ? GOLD : INK
      }, words);
      addText(this.cupLine(), {
        position: 'static',
        fontSize: '13px',
        fontWeight: '600',
        color: !this.cupFinal && this.won ? GOLD : INK
      }, words);
      addText(this.cupSubline(), {
        position: 'static',
        fontSize: '13px',
        fontWeight: '700',
        color: this.cupFinal && this.championIsPlayer ? GOLD : FADED
      }, words);
    } else {
      addText(this.won ? 'You win!' : 'Race over', {
        position: 'static',
        fontSize: '20px',
        fontWeight: '800',
        color: this.won ? GOLD : INK
      }, words);
      addText(this.placeLine(), {
        position: 'static',
        fontSize: '13px',
        fontWeight: '600',
        color: FADED
      }, words);
      // What the race came down to: the record, or the winner and the gap.
      addText(this.summaryLine(), {
        position: 'static',
        fontSize: '13px',
        fontWeight: '700',
        color: this.won ? GOLD : INK
      }, words);
      // A personal best is worth saying even when a rival crossed the line
      // first, so the record is not lost on a race the player lost.
      if (!this.won && this.result.isRecord) {
        addText('New best race time!', {
          position: 'static',
          fontSize: '12px',
          fontWeight: '700',
          color: GOLD
        }, words);
      }
    }
    // Winning the race paid a big bonus of its own, on top of the drift
    // score the drifts banked.
    const winBonus = this.result.winBonus;
    if (typeof winBonus === 'number' && winBonus > 0) {
      addText(`Win bonus +${formatScore(winBonus)}`, {
        position: 'static',
        fontSize: '13px',
        fontWeight: '700',
        color: GOLD
      }, words);
    }
    // The race's drift score against the best banked on this device.
    const styleLine = this.styleLine();
    if (styleLine) {
      addText(styleLine, {
        position: 'static',
        fontSize: '13px',
        fontWeight: '700',
        color: this.result.isBestScore ? GOLD : FADED
      }, words);
    }
    // The two keys that do what the buttons do, for a player with a keyboard.
    if (!window.matchMedia('(any-pointer: coarse)').matches) {
      addText('R or Enter · Esc', {
        position: 'static',
        fontSize: '11px',
        fontWeight: '500',
        color: FADED
      }, words);
    }

    const rows = document.createElement('div');
    rows.className = 'results-rows';
    board.appendChild(rows);
    if (this.timeAttack) {
      // The two times side by side: the player's own run, picked out, and
      // the best this course has seen.
      rows.appendChild(buildAttackRow('Your time', this.timeAttack.time, true));
      rows.appendChild(buildAttackRow('Course best', this.timeAttack.best, false));
    } else if (this.cup) {
      // The cup's table: every racer's colour, name, points and races run,
      // with the player's own row picked out.
      this.cup.rows.forEach((row, i) => rows.appendChild(buildStandingRow(row, i + 1)));
    } else {
      for (const entry of this.placements) rows.appendChild(buildRow(entry));
    }

    // The two ways on, each a symbol with its name under it — and the keys
    // that do exactly what they do. A cup goes on to its next course, or to
    // a fresh cup once the last one is home; a time attack and a single
    // race both race again.
    const actions = document.createElement('div');
    actions.className = 'results-actions';
    board.appendChild(actions);
    if (this.timeAttack) {
      this.addAction(actions, 'rotate-ccw', 'Race again', () => this.attackAgain());
      this.addAction(actions, 'home', 'Back to menu', () => this.toMenu());
    } else if (this.cup && !this.cupFinal) {
      this.addAction(actions, 'chevron-right', 'Next race', () => this.nextRace());
      this.addAction(actions, 'home', 'Back to menu', () => this.toMenu());
    } else if (this.cupFinal) {
      this.addAction(actions, 'trophy', 'New cup', () => this.newCup());
      this.addAction(actions, 'home', 'Back to menu', () => this.toMenu());
    } else {
      this.addAction(actions, 'rotate-ccw', 'Race again', () => this.raceAgain());
      this.addAction(actions, 'home', 'Back to menu', () => this.toMenu());
    }
  }

  /// The board's headline for a cup: the race in the cup, or on the last
  /// course the champion it crowns.
  cupTitle() {
    if (!this.cupFinal) return `Cup race ${this.cup.race} of ${this.cup.total}`;
    if (!this.champion) return 'Cup complete';
    return this.championIsPlayer
      ? 'You are the champion!'
      : `${this.champion.name} is the champion`;
  }

  /// What this race paid into the cup: the place it was finished in and the
  /// points for it, or on the last course the champion's own total.
  cupLine() {
    if (this.cupFinal && this.champion) {
      return this.championIsPlayer
        ? `You take the cup with ${pointsLabel(this.champion.points)}`
        : `${this.champion.name} takes the cup with ${pointsLabel(this.champion.points)}`;
    }
    const place = this.mine?.place ?? 0;
    const earned = CUP_POINTS[place - 1] ?? 0;
    return `${ordinal(place)} of ${this.placements.length} · +${pointsLabel(earned)}`;
  }

  /// What comes next: the course after this one, or on the last race the
  /// player's place in the race or in the table, and how far behind the
  /// champion they finished the cup.
  cupSubline() {
    if (!this.cupFinal) return `Next race · ${courseName(this.cup.race)}`;
    if (this.championIsPlayer) {
      return this.mine ? `Final race · ${ordinal(this.mine.place)} of ${this.placements.length}` : '';
    }
    const rows = this.cup.rows;
    const mine = rows.findIndex((row) => row.id === 'you');
    if (mine < 0 || !this.champion) return '';
    const gap = this.champion.points - rows[mine].points;
    const behind = gap > 0 ? `${pointsLabel(gap)} behind` : 'level on points';
    return `${ordinal(mine + 1)} in the cup · ${behind}`;
  }

  /// What the time attack came down to: the best it beat, or how far behind
  /// the course's best the player's run left them.
  attackLine() {
    const attack = this.timeAttack;
    if (!this.result.isRecord) {
      const gap = Math.max(0, attack.time - attack.best);
      return `${gapLabel(gap)} behind the course's best`;
    }
    if (typeof attack.previous !== 'number' || attack.previous <= 0) {
      return 'The first run on this course';
    }
    const gain = Math.max(0, attack.previous - attack.time);
    return `Beat ${formatTime(attack.previous)} by ${gapLabel(gain)}`;
  }

  addAction(parent, icon, label, onPress) {
    const action = document.createElement('div');
    action.className = 'results-action';
    parent.appendChild(action);
    addButton({ icon, label, onPress, parent: action, style: { position: 'static' } });
    addText(label, { position: 'static' }, action);
  }

  /// The place in the words a racer reads it in: "2nd of 4".
  placeLine() {
    if (!this.mine) return 'Every racer home';
    return `${ordinal(this.mine.place)} of ${this.placements.length}`;
  }

  /// The race's drift score and the best banked on this device: a score that
  /// beat the old best says so instead.
  styleLine() {
    const score = this.result.score;
    const best = this.result.bestScore;
    if (typeof score !== 'number' || typeof best !== 'number') return '';
    if (score <= 0 && best <= 0) return '';
    if (this.result.isBestScore && score > 0) return `New best drift score! ${formatScore(score)}`;
    return `Drift score ${formatScore(score)} · Best ${formatScore(best)}`;
  }

  /// What the race came down to, in one line: the record when there is one,
  /// or the winner and the gap the player has left to close.
  summaryLine() {
    const result = this.result;
    const best = typeof result.bestTime === 'number' && result.bestTime > 0
      ? `Best race ${formatTime(result.bestTime)}`
      : 'The race is over';

    if (this.won) return result.isRecord ? 'New best race time!' : best;
    if (!this.winner) return best;
    const gap = this.gapToWinner();
    if (gap === null) return `${this.winner.name} won`;
    return `${this.winner.name} won · ${gapLabel(gap)} ahead of you`;
  }

  /// How far behind the winner the player crossed the line, in seconds: the
  /// winner's own time taken off theirs. A rival still out on the course has
  /// no time of its own, so there is no gap to state.
  gapToWinner() {
    if (!this.winner || !this.mine) return null;
    const theirs = this.winner.time;
    const ours = this.mine.time;
    if (typeof theirs !== 'number' || typeof ours !== 'number') return null;
    return Math.max(0, ours - theirs);
  }

  bindKeys() {
    this.onKeyDown = (event) => {
      if (event.code === 'KeyK') {
        event.preventDefault();
        if (!event.repeat) toggleMuted();
        return;
      }
      if (event.repeat) return;
      if (event.code === 'KeyR' || event.code === 'Enter') {
        event.preventDefault();
        this.again();
      } else if (event.code === 'Escape' || event.code === 'KeyM') {
        event.preventDefault();
        this.toMenu();
      }
    };
    window.addEventListener('keydown', this.onKeyDown);
  }

  /// What R and Enter do: race again in a single race or a time attack,
  /// the next course of a cup, or a fresh cup once the last one is home.
  again() {
    if (this.timeAttack) this.attackAgain();
    else if (this.cupFinal) this.newCup();
    else if (this.cup) this.nextRace();
    else this.raceAgain();
  }

  /// A fresh time attack on the same course, against the best line it has
  /// set down — the same as the Race again button.
  attackAgain() {
    if (this.leaving) return;
    this.leaving = true;
    this.game.start(PlayScene, { timeAttack: true });
  }

  /// The next course of the cup: a fresh race that the cup's next course
  /// is up to, the same as the button.
  nextRace() {
    if (this.leaving) return;
    this.leaving = true;
    this.game.start(PlayScene, { cup: true });
  }

  /// A fresh cup once the last one is home: the table is emptied and the
  /// first course of the new cup is the next race.
  newCup() {
    if (this.leaving) return;
    this.leaving = true;
    resetCup();
    this.game.start(PlayScene, { cup: true });
  }

  /// A fresh race, in the cart and at the level the player chose — the same
  /// as the button, and either one leaves this board for good.
  raceAgain() {
    if (this.leaving) return;
    this.leaving = true;
    this.game.start(PlayScene);
  }

  toMenu() {
    if (this.leaving) return;
    this.leaving = true;
    this.game.start(StartScene);
  }

  update(dt) {
    this.clock += dt;
    // The three on the podium bob on their steps, the prize turns, and the
    // confetti keeps falling for as long as the player stays to watch it.
    if (this.celebrate) {
      for (const kart of this.karts) {
        kart.kart.group.position.y = kart.base + Math.sin(this.clock * 2.2 + kart.phase) * 0.03;
      }
    }
    if (this.trophy) this.trophy.rotation.y += dt * 0.8;
    if (this.confetti) updateConfetti(this.confetti, dt);
  }

  /// Frames the ceremony in the room the board leaves above it, whichever
  /// way the panel is turned.
  resize(width, height) {
    const camera = this.game.camera;
    const stage = this.game.stage.getBoundingClientRect();
    const board = this.board.getBoundingClientRect();

    // The room above the board, and the middle of it, which is where the
    // ceremony belongs.
    const cardTop = board.height > 0 && stage.height > 0
      ? board.top - stage.top
      : height * 0.7;
    const roomH = Math.max(140, cardTop - 24);
    const centreY = 12 + roomH / 2;

    camera.fov = FRAME_FOV;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const tan = Math.tan((FRAME_FOV * Math.PI) / 360);

    // The camera stands well back and looks straight down the course, so the
    // ceremony stays square on. Its distance and where it aims are solved
    // against the ceremony's own corners: the perspective swells the prize
    // in front of the steps, and only the corners know by how much.
    let distance = (COMPOSE_H * height) / (2 * tan * FREE_FILL * roomH);
    let aimY = FOCUS_Y;
    const place = () => {
      camera.position.set(
        0,
        aimY + distance * Math.sin(TILT),
        FOCUS_Z + distance * Math.cos(TILT)
      );
      camera.lookAt(0, aimY, FOCUS_Z);
      camera.updateMatrixWorld();
    };

    for (let pass = 0; pass < 10; pass++) {
      place();
      const box = projectCeremony(camera, width, height);
      const scale = Math.max(
        box.width / (FREE_FILL * width),
        box.height / (FREE_FILL * roomH)
      );
      const worldPerPixel = (2 * distance * tan) / height;
      aimY += ((centreY - box.centreY) * worldPerPixel) / Math.cos(TILT);
      distance *= Math.min(1.6, Math.max(0.6, scale));
      if (Math.abs(scale - 1) < 0.004) break;
    }
    place();
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    clearHUD();
  }
}

/// One racer's line on the board: the place, the cart's colour, the name and
/// the time, with the player's own line picked out of the pack.
function buildRow(entry) {
  const row = document.createElement('div');
  row.className = 'results-row'
    + (entry.isPlayer ? ' is-player' : '')
    + (entry.place === 1 ? ' is-first' : '');

  const rank = document.createElement('span');
  rank.className = 'results-rank';
  rank.textContent = ordinal(entry.place);
  row.appendChild(rank);

  const dot = document.createElement('span');
  dot.className = 'results-dot';
  dot.style.background = entry.color ?? FADED;
  row.appendChild(dot);

  const name = document.createElement('span');
  name.className = 'results-name';
  name.textContent = entry.name;
  row.appendChild(name);

  // A rival still out on the course when the player crossed the line has the
  // time it was on course for, marked as not yet its own.
  const time = document.createElement('span');
  time.className = 'results-time' + (entry.estimated ? ' is-estimate' : '');
  time.textContent = typeof entry.time === 'number'
    ? `${entry.estimated ? '≈' : ''}${formatTime(entry.time)}`
    : '—';
  row.appendChild(time);

  return row;
}

/// One racer's line in the cup's table: their place in it, the colour of
/// their cart, their name, the points they have paid in and the races they
/// ran, with the player's own line picked out of the pack.
function buildStandingRow(row, place) {
  const line = document.createElement('div');
  line.className = 'results-row is-standings'
    + (row.id === 'you' ? ' is-player' : '')
    + (place === 1 ? ' is-first' : '');

  const rank = document.createElement('span');
  rank.className = 'results-rank';
  rank.textContent = ordinal(place);
  line.appendChild(rank);

  const dot = document.createElement('span');
  dot.className = 'results-dot';
  dot.style.background = row.color ?? FADED;
  line.appendChild(dot);

  const name = document.createElement('span');
  name.className = 'results-name';
  name.textContent = row.name;
  line.appendChild(name);

  const points = document.createElement('span');
  points.className = 'results-points';
  points.textContent = pointsLabel(row.points);
  line.appendChild(points);

  const races = document.createElement('span');
  races.className = 'results-races';
  races.textContent = `${row.races} ${row.races === 1 ? 'race' : 'races'}`;
  line.appendChild(races);

  return line;
}

/// One line of a time attack's board: what the time is — the player's own
/// run, or the best the course has seen — and the time itself, with the
/// player's own line picked out of the two.
function buildAttackRow(label, time, mine) {
  const line = document.createElement('div');
  line.className = 'results-row is-attack' + (mine ? ' is-player' : '');

  const name = document.createElement('span');
  name.className = 'results-name';
  name.textContent = label;
  line.appendChild(name);

  const value = document.createElement('span');
  value.className = 'results-time';
  value.textContent = formatTime(time);
  line.appendChild(value);

  return line;
}

/// The cart a racer drove, for a results list that came without one: the
/// player's own cart from the garage, and a rival's in its own colour.
function cartFor(entry) {
  if (entry.isPlayer) return skinById(loadSkinId());
  const paint = entry.color ?? '#8a94a3';
  return {
    body: 'classic',
    paint,
    roof: '#fdfaf3',
    trim: '#20242c',
    accent: paint,
    seat: '#e9e3d3',
    livery: null
  };
}

/// The monkey at that cart's wheel: the player's own driver, or a rival in
/// the colours of its cart, the way the race built it.
function driverFor(entry, skin) {
  if (entry.isPlayer) return monkeyById(loadMonkeyId());
  return { shirt: skin.paint, cap: skin.trim, shorts: skin.accent };
}

/// A gap between two racers, short enough to read at a glance: seconds to a
/// hundredth, and a whole time once it runs on.
function gapLabel(seconds) {
  return seconds >= 10 ? formatTime(seconds) : `${seconds.toFixed(2)}s`;
}

/// A gold cup on a two-step base, built from primitives.
function buildTrophy() {
  const group = new THREE.Group();
  const gold = material('#f2c14e', 0.3, { metalness: 0.6 });
  const dark = material('#2b2f3a', 0.8);

  part(group, new THREE.CylinderGeometry(0.95, 1.05, 0.22, 32), dark, [0, 0.11, 0]);
  part(group, new THREE.CylinderGeometry(0.62, 0.72, 0.34, 32), gold, [0, 0.39, 0]);
  part(group, new THREE.CylinderGeometry(0.07, 0.11, 0.34, 16), gold, [0, 0.73, 0]);

  part(group, new THREE.CylinderGeometry(0.44, 0.22, 0.55, 32, 1, true),
    material('#f2c14e', 0.3, { metalness: 0.6, side: THREE.DoubleSide }), [0, 1.17, 0]);
  part(group, new THREE.TorusGeometry(0.44, 0.045, 10, 32), gold, [0, 1.44, 0], {
    rotation: [Math.PI / 2, 0, 0]
  });

  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 20), gold);
    handle.position.set(side * 0.48, 1.17, 0);
    handle.rotation.y = Math.PI / 2;
    group.add(handle);
  }
  return group;
}

/// A shower of confetti over the ceremony, as coloured points: it falls, and
/// a piece that settles on the stage starts again at the top.
function buildConfetti() {
  const count = 220;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    // Half the pieces are already on their way down; the rest start above.
    scatter(positions, velocities, i, i < count / 2
      ? Math.random() * 6
      : 5.5 + Math.random() * 3);
    color.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ size: 0.14, vertexColors: true })
  );
  // Every piece falls out of the box its first positions gave the geometry.
  points.frustumCulled = false;
  return { points, velocities };
}

/// Puts one piece of confetti in the air over the stage, `from` metres up,
/// with the slow drift it falls with.
function scatter(positions, velocities, index, from) {
  const i = index * 3;
  positions[i] = (Math.random() * 2 - 1) * 3.4;
  positions[i + 1] = from;
  positions[i + 2] = (Math.random() * 2 - 1) * 2.4 + FOCUS_Z;
  velocities[i] = (Math.random() * 2 - 1) * 0.9;
  velocities[i + 1] = -(1.4 + Math.random() * 1.6);
  velocities[i + 2] = (Math.random() * 2 - 1) * 0.9;
}

function updateConfetti(confetti, dt) {
  const attribute = confetti.points.geometry.attributes.position;
  const array = attribute.array;
  const velocities = confetti.velocities;

  for (let i = 0; i < array.length; i += 3) {
    velocities[i + 1] -= 2.5 * dt;
    array[i] += velocities[i] * dt;
    array[i + 1] += velocities[i + 1] * dt;
    array[i + 2] += velocities[i + 2] * dt;
    // Settled on the stage: the piece starts again at the top, so the shower
    // keeps falling for as long as the player stays to watch it.
    if (array[i + 1] < 0.12) {
      scatter(array, velocities, i / 3, 5.5 + Math.random() * 3);
    }
  }
  attribute.needsUpdate = true;
}

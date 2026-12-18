// The start screen: the title over the course's own sky, the records this
// device holds, the clubhouse and the trophy cabinet, and Continue under
// them. Continue walks the setup's choices one screen at a time — the cart,
// the driver, the course, the level, the ghost and the series — and starts
// the race once the last is picked. Escape goes back a step; Enter, Space or
// a tap on the world continues.

import * as THREE from 'three';
import { Scene, disposeSceneGraph } from '../scene.js';
import { addButton, addText, clearHUD } from '../hud.js';
import { registerIcons } from '../icons.js';
import { haptic } from '../haptics.js';
import { material } from '../models/parts.js';
import { createGolfCart } from '../models/golfCart.js';
import { createMonkey } from '../models/monkey.js';
import { skinById, loadSkinId, saveSkinId } from '../models/skins.js';
import { monkeyById, loadMonkeyId, saveMonkeyId } from '../models/monkeys.js';
import { CartPicker } from '../cartPicker.js';
import { MonkeyPicker } from '../monkeyPicker.js';
import { CoursePicker } from '../coursePicker.js';
import { LevelPicker } from '../levelPicker.js';
import { SeriesPicker } from '../seriesPicker.js';
import { GhostPicker } from '../ghostPicker.js';
import { hasTouchScreen } from '../controls.js';
import { courseList, loadCourseIndex, saveCourseIndex } from '../course/layout.js';
import { formatTime, loadRecords } from '../records.js';
import { loadGhostOn, saveGhostOn } from '../ghost.js';
import { loadCup, setCupMode, resetCup, cupCourse, CUP_RACES } from '../cup.js';
import { addMuteButton, toggleMuted } from '../sound.js';
import { ShopScreen } from '../shopScreen.js';
import { CabinetScreen } from '../cabinetScreen.js';
import { loadWallet } from '../shop.js';
import { formatScore } from '../style.js';
import { totalMedals, medalTally } from '../medals.js';
import { DIFFICULTY_LEVELS, DIFFICULTY_ORDER, getDifficulty, setDifficulty } from '../settings.js';
import { PlayScene } from './PlayScene.js';

// The menu's own ink: the start screen is a bright day in the game's palette,
// so the menu is the same paper and ink in either system appearance.
const INK = '#141b26';

// The camera's look down at the cart, how wide its lens is, and how much of
// the room the cart fills.
const TILT = 0.34;
const FRAME_FOV = 46;
const CART_FILL = 0.82;

// Every corner of the cart as it turns on its pad, so the camera can be
// fitted to the cart however far round it has spun.
const CART_CORNERS = [];
for (const x of [-1.5, 1.5]) {
  for (const y of [0, 2.45]) {
    for (const z of [-1.5, 1.5]) CART_CORNERS.push(new THREE.Vector3(x, y, z));
  }
}
const PROJECTED = new THREE.Vector3();

export class StartScene extends Scene {
  create() {
    this.courses = courseList();
    this.courseIndex = loadCourseIndex();
    this.skinId = loadSkinId();
    this.monkeyId = loadMonkeyId();
    this.level = getDifficulty().key;
    this.ghostOn = loadGhostOn();
    // The series last picked on the series screen: one race, or a cup over
    // every course in turn.
    this.series = loadCup().mode;
    this.started = false;
    // Where Continue has walked to in the setup's choices: 0 for the cart,
    // the first, and -1 while the start screen's own face is showing.
    this.setupStep = -1;
    this.spin = 0;

    registerIcons(
      ['play', 'chevron-right', 'x', 'volume-2', 'volume-x', 'shopping-bag', 'trophy'],
      document.documentElement,
      INK
    );
    this.buildWorld();
    this.buildCart();
    this.buildMenu();
    this.buildScreens();
    this.bindKeys();
  }

  /// The course whose day the screen shows: the course just picked while
  /// the setup walks through its choices, and on the start screen's own
  /// face the one picked for a single race — or, for a championship, the
  /// course the cup is up to.
  worldCourse() {
    if (this.setupStep < 0 && this.series === 'cup') return cupCourse(loadCup());
    return this.courseIndex;
  }

  /// Paints the start screen in the course's own colours: its sky, its fog,
  /// its rough and its fairway.
  paintWorld() {
    const course = this.courses[this.worldCourse()];
    this.root.background.set(course.sky);
    this.root.fog.color.set(course.fog);
    this.rough.material.color.set(course.ground);
    this.fairway.material.color.set(course.fairway);
  }

  /// The course's own day, so the screen a race starts from is the course
  /// itself: its rough out to the fog, its fairway round the pad the cart
  /// turns on.
  buildWorld() {
    const course = this.courses[this.worldCourse()];
    this.root.background = new THREE.Color(course.sky);
    this.root.fog = new THREE.Fog(course.fog, 24, 120);
    this.root.add(new THREE.AmbientLight(0xffffff, 1.2));
    const sun = new THREE.DirectionalLight(0xfff3d6, 2);
    sun.position.set(4, 8, 6);
    this.root.add(sun);

    this.rough = new THREE.Mesh(
      new THREE.CircleGeometry(90, 48),
      material(course.ground, 0.95)
    );
    this.rough.rotation.x = -Math.PI / 2;
    this.rough.position.y = -0.16;
    this.root.add(this.rough);

    this.fairway = new THREE.Mesh(
      new THREE.CircleGeometry(13, 44),
      material(course.fairway, 0.95)
    );
    this.fairway.rotation.x = -Math.PI / 2;
    this.fairway.position.y = -0.12;
    this.root.add(this.fairway);

    // The stone pad the cart turns on, with a painted ring on it.
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.6, 0.18, 40),
      material('#3a3f46', 0.85)
    );
    pad.position.y = -0.09;
    this.root.add(pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.95, 2.2, 48),
      material('#f3efe4', 0.7)
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.011;
    this.root.add(ring);
  }

  /// The title over the sky, the records, the clubhouse and the trophy
  /// cabinet, and the Continue button under them — the way into the setup,
  /// which asks every choice one screen at a time.
  buildMenu() {
    const menu = document.createElement('div');
    menu.className = 'start-menu';
    // The layer takes no taps of its own: the buttons opt in, or a tap round
    // them would not continue as it should.
    menu.style.pointerEvents = 'none';
    document.getElementById('hud').appendChild(menu);

    // The title over the sky, with the records this device holds.
    this.head = document.createElement('div');
    this.head.className = 'start-head';
    menu.appendChild(this.head);

    addText('Golf Cart Race', { position: 'static' }, this.head)
      .classList.add('start-title');
    addText('One lap · Ten gates', { position: 'static' }, this.head)
      .classList.add('start-tagline');

    // The record of the course the race will run on: its best time and its
    // recent races, filled in again whenever the course changes.
    this.records = loadRecords(this.worldCourse());
    this.bestLine = addText('', { position: 'static' }, this.head);
    this.bestLine.classList.add('start-best');
    this.recentRow = document.createElement('div');
    this.recentRow.className = 'start-recent';
    const mark = document.createElement('span');
    mark.className = 'start-recent-label';
    mark.textContent = 'Recent';
    // The recent races as small times in one row, so the history reads at a
    // glance without crowding the choices under it.
    this.recentRow.appendChild(mark);
    this.head.appendChild(this.recentRow);

    // The clubhouse: the button that opens the pro shop, with the style
    // points in the wallet beside it. It sits in the head, under the
    // records, so the cart's framing makes room for it.
    this.shopRow = document.createElement('div');
    this.shopRow.className = 'start-shop';
    this.shopRow.style.pointerEvents = 'none';
    this.head.appendChild(this.shopRow);
    this.shopButton = addButton({
      icon: 'shopping-bag',
      label: 'Clubhouse',
      onPress: () => this.openShop(),
      parent: this.shopRow,
      style: { position: 'static' }
    });
    this.shopButton.classList.add('start-shop-button');
    this.walletText = addText('', { position: 'static' }, this.shopRow);
    this.walletText.classList.add('start-wallet');
    this.refreshWallet();
    // The trophy cabinet: its button sits beside the clubhouse with the
    // tally of the cups and medals the races have won beside it.
    this.cabinetButton = addButton({
      icon: 'trophy',
      label: 'Trophy cabinet',
      onPress: () => this.openCabinet(),
      parent: this.shopRow,
      style: { position: 'static' }
    });
    this.cabinetButton.classList.add('start-shop-button');
    this.medalText = addText('', { position: 'static' }, this.shopRow);
    this.medalText.classList.add('start-medals');
    this.refreshMedals();
    this.refreshRecords();

    // The way into the race, in one block along the bottom on a tall panel
    // and down the right side on a wide one, so the cart keeps the middle of
    // the screen.
    this.dock = document.createElement('div');
    this.dock.className = 'start-dock';
    this.dock.style.pointerEvents = 'none';
    menu.appendChild(this.dock);

    this.playButton = addButton({
      icon: 'play',
      label: 'Continue',
      onPress: () => this.startSetup(),
      parent: this.dock,
      style: { position: 'static' }
    });
    this.playButton.classList.add('start-play');

    addText(
      hasTouchScreen()
        ? 'Tap to continue'
        : 'Enter to continue · C cart · M driver · N course · L level · G ghost · S series · H shop · T cabinet · K mute',
      { position: 'static' },
      this.dock
    ).classList.add('start-hint');

    // The sound switch: the corner the menu leaves free — the top right on a
    // tall panel and the bottom left beside the dock on a wide one (see
    // .start-sound in styles/main.css). It covers the dimmed course while a
    // screen of choices is open, and the K key works there too.
    this.soundButton = addMuteButton({ position: 'absolute' });
    this.soundButton.classList.add('start-sound');
  }

  /// The choices Continue walks through, in the order it walks them: the
  /// cart first, then the driver at the wheel, the course, the level, the
  /// ghost to chase and the series the race is run in.
  setupScreens() {
    return [
      { screen: this.cartScreen, show: () => this.cartScreen.show(this.skinId) },
      { screen: this.driverScreen, show: () => this.driverScreen.show(this.monkeyId) },
      { screen: this.courseScreen, show: () => this.courseScreen.show(this.courseIndex) },
      { screen: this.levelScreen, show: () => this.levelScreen.show(this.level) },
      { screen: this.ghostScreen, show: () => this.ghostScreen.show(this.ghostOn) },
      { screen: this.seriesScreen, show: () => this.seriesScreen.show(this.series) }
    ];
  }

  /// Continue: the start screen's own face gives way to the first choice of
  /// the setup, the cart.
  startSetup() {
    if (this.started || this.shop.isOpen || this.cabinet.isOpen) return;
    this.showStep(0);
  }

  /// Shows one step of the setup with every other screen hidden, so only
  /// the choice being made is on the screen.
  showStep(index) {
    this.hideScreens();
    this.setupStep = index;
    this.setupScreens()[index]?.show();
    haptic('tick');
  }

  /// Shuts every choice screen of the setup.
  hideScreens() {
    for (const step of this.setupScreens()) step.screen.hide();
  }

  /// A choice made: the step after it comes up, and once the last — the
  /// series — is picked, the race starts on everything that was chosen.
  nextStep() {
    if (this.setupStep < 0) return;
    const next = this.setupStep + 1;
    if (next < this.setupScreens().length) {
      this.showStep(next);
      return;
    }
    this.setupStep = -1;
    this.hideScreens();
    this.startRace();
  }

  /// Back: the step before the one showing comes up, and from the first the
  /// start screen's own face is back.
  backStep() {
    if (this.setupStep < 0) return;
    if (this.setupStep > 0) {
      this.showStep(this.setupStep - 1);
      return;
    }
    this.setupStep = -1;
    this.hideScreens();
    haptic('tick');
  }

  /// Fills the header with the record of the course the race will run on: its
  /// best time, or that it has none yet, and the short list of its recent
  /// races in one row. Another course's record is never read here, so the
  /// best shown is always the best on the course the player is about to race.
  refreshRecords() {
    const records = loadRecords(this.worldCourse());
    this.records = records;
    const best = records.bestTime;
    this.bestLine.textContent = best === null ? 'No best time yet' : `Best  ${formatTime(best)}`;
    this.bestLine.classList.toggle('is-empty', best === null);
    this.bestLine.classList.toggle('is-set', best !== null);
    this.recentRow.style.display = records.history.length > 0 ? 'flex' : 'none';
    while (this.recentRow.children.length > 1) this.recentRow.lastChild.remove();
    for (const entry of records.history) {
      const time = document.createElement('span');
      time.className = 'start-recent-time';
      time.textContent = formatTime(entry.time);
      this.recentRow.appendChild(time);
    }
  }

  /// A screen of its own for every choice the setup asks, in the order
  /// Continue walks through them. A card tapped picks its choice and goes on
  /// to the next screen; the way back returns to the screen before it.
  buildScreens() {
    const next = () => this.nextStep();
    const back = () => this.backStep();
    this.cartScreen = new CartPicker({
      onPick: (id) => this.chooseSkin(id), onNext: next, onBack: back
    });
    this.driverScreen = new MonkeyPicker({
      onPick: (id) => this.chooseMonkey(id), onNext: next, onBack: back
    });
    this.courseScreen = new CoursePicker({
      onPick: (index) => this.chooseCourse(index), onNext: next, onBack: back
    });
    this.levelScreen = new LevelPicker({
      onPick: (key) => this.chooseLevel(key), onNext: next, onBack: back
    });
    this.ghostScreen = new GhostPicker({
      onPick: (on) => this.chooseGhost(on), onNext: next, onBack: back
    });
    this.seriesScreen = new SeriesPicker({
      onPick: (mode) => this.chooseSeries(mode), onNext: next, onBack: back
    });
    // The clubhouse's shop: a bought item paints the wallet beside its
    // button at once, so the start screen never shows points already spent.
    this.shop = new ShopScreen({ onBuy: () => this.refreshWallet() });
    // The trophy cabinet: it earns nothing itself and only reads what the
    // races have won, so every time it opens its shelves are read afresh.
    this.cabinet = new CabinetScreen();
  }

  /// Opens the clubhouse: the pro shop screen comes up over the start
  /// screen with the wallet and the shelves painted from what is on the
  /// device, and the H key does what its button does.
  openShop() {
    if (this.shop.isOpen) return;
    this.refreshWallet();
    this.shop.show();
    haptic('tick');
  }

  /// Opens the trophy cabinet: the shelves are painted from the device's
  /// records as they stand, and the T key does what its button does.
  openCabinet() {
    if (this.cabinet.isOpen) return;
    this.cabinet.show();
    haptic('tick');
  }

  /// Paints the wallet beside the clubhouse button with the style points
  /// the finished races have banked on the device.
  refreshWallet() {
    const wallet = loadWallet();
    this.walletText.textContent = `${formatScore(wallet)} pts`;
  }

  /// Paints the tally beside the trophy cabinet button with the cups and
  /// the medals the races have won on the device.
  refreshMedals() {
    this.medalText.textContent = medalTally(totalMedals());
  }

  /// Turns the ghost on or off: remembered at once, so even quitting here
  /// keeps it, and the next race shows the ghost — or does not. A time
  /// attack races the ghost itself and a free drive keeps none, so the
  /// choice is the race's own either way.
  chooseGhost(on) {
    const next = Boolean(on);
    if (next === this.ghostOn) return;
    this.ghostOn = next;
    saveGhostOn(next);
    this.ghostScreen.select(next);
    haptic('tick');
  }

  /// Picks a single race, a championship, a time attack or a free drive:
  /// remembered at once, so the play button starts whichever was picked,
  /// and the screen a race starts from becomes the course that race would
  /// be run on.
  chooseSeries(mode) {
    const next = mode === 'cup' ? 'cup'
      : mode === 'time' ? 'time'
        : mode === 'free' ? 'free' : 'single';
    if (next !== this.series) {
      this.series = next;
      setCupMode(next);
      haptic('tick');
    }
    this.seriesScreen.select(this.series);
    this.paintWorld();
    this.refreshRecords();
  }

  /// The screen that is open, if one is: the start screen's own keys wait
  /// while it is, and the screen has them.
  openScreenNow() {
    for (const screen of [
      this.cartScreen,
      this.driverScreen,
      this.courseScreen,
      this.levelScreen,
      this.ghostScreen,
      this.seriesScreen
    ]) {
      if (screen.isOpen) return screen;
    }
    return null;
  }

  bindKeys() {
    this.onKeyDown = (event) => {
      if (event.code === 'KeyK') {
        event.preventDefault();
        if (!event.repeat) toggleMuted();
        return;
      }
      // While the clubhouse is open it has the keys: Escape goes back to
      // the start screen, the arrows step the highlight over the shelves and
      // Enter buys the highlighted item — nothing behind it acts.
      if (this.shop.isOpen) {
        if (event.code === 'Escape') {
          event.preventDefault();
          this.shop.hide();
          return;
        }
        if (event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          if (!event.repeat) this.shop.buyFocused();
          return;
        }
        const step = event.code === 'ArrowLeft' || event.code === 'ArrowUp' ? -1
          : event.code === 'ArrowRight' || event.code === 'ArrowDown' ? 1 : 0;
        if (step !== 0) {
          event.preventDefault();
          if (!event.repeat) this.shop.step(step);
        }
        return;
      }

      // While the trophy cabinet is open it has the keys: Escape goes back
      // to the start screen and Enter or Space does the same — the cabinet
      // has nothing to pick, so nothing behind it acts.
      if (this.cabinet.isOpen) {
        if (event.code === 'Escape' || event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          this.cabinet.hide();
        }
        return;
      }

      // While a choice screen is open it has the keys: Escape goes back to
      // the step before it, Enter or Space takes the choice showing and
      // goes on, and the arrows browse its choices.
      const screen = this.openScreenNow();
      if (screen) {
        if (event.code === 'Escape') {
          event.preventDefault();
          this.backStep();
          return;
        }
        if (event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          if (!event.repeat) this.nextStep();
          return;
        }
        const step = event.code === 'ArrowLeft' || event.code === 'ArrowUp' ? -1
          : event.code === 'ArrowRight' || event.code === 'ArrowDown' ? 1 : 0;
        if (step !== 0) {
          event.preventDefault();
          if (!event.repeat) screen.step(step);
        }
        return;
      }

      // On the start screen's own face a key jumps into the setup at its
      // choice and walks on from there.
      const jumps = { KeyC: 0, KeyM: 1, KeyN: 2, KeyL: 3, KeyG: 4, KeyS: 5 };
      if (event.code in jumps) {
        event.preventDefault();
        if (!event.repeat) this.showStep(jumps[event.code]);
        return;
      }
      if (event.code === 'KeyH') {
        event.preventDefault();
        if (!event.repeat) this.openShop();
        return;
      }
      if (event.code === 'KeyT') {
        event.preventDefault();
        if (!event.repeat) this.openCabinet();
        return;
      }
      if (event.code !== 'Enter' && event.code !== 'Space') return;
      if (event.repeat) return;
      event.preventDefault();
      this.startSetup();
    };
    // A tap anywhere on the world continues too, like the keys do.
    this.onTap = (event) => {
      if (event.target === this.game.stage) this.startSetup();
    };
    window.addEventListener('keydown', this.onKeyDown);
    this.game.stage.addEventListener('pointerdown', this.onTap);
  }

  /// Picks a difficulty level: remembered at once, so even quitting here
  /// keeps it.
  chooseLevel(key) {
    if (key === this.level) return;
    this.level = key;
    setDifficulty(key);
    this.levelScreen.select(key);
    haptic('tick');
  }

  /// Picks the course to race on: remembered at once, so the race starts on
  /// it, and the sky, the fairway and the rough become the course's own.
  /// The course is chosen before the series, so it is never held still by a
  /// cup; a cup races its own courses in turn anyway.
  chooseCourse(index) {
    if (index === this.courseIndex) return;
    this.courseIndex = index;
    saveCourseIndex(index);
    this.paintWorld();
    this.courseScreen.select(index);
    this.refreshRecords();
    haptic('tick');
  }

  /// Picks the cart to drive: remembered at once, so the race starts in it,
  /// and the cart on the pad becomes it.
  chooseSkin(id) {
    if (id === this.skinId) return;
    this.skinId = id;
    saveSkinId(id);
    this.buildCart();
    this.cartScreen.select(id);
    haptic('tick');
  }

  /// Picks the monkey at the wheel: remembered at once, so the race starts
  /// with it, and the driver on the pad becomes it.
  chooseMonkey(id) {
    if (id === this.monkeyId) return;
    this.monkeyId = id;
    saveMonkeyId(id);
    this.buildCart();
    this.driverScreen.select(id);
    haptic('tick');
  }

  /// Rebuilds the cart on the pad in the chosen skin and with the chosen
  /// monkey at the wheel, keeping the angle it is turned to. The old cart's
  /// geometries and materials go with it — a few changes otherwise leave
  /// every one of them on the GPU.
  buildCart() {
    if (this.cart) {
      this.root.remove(this.cart.group);
      disposeSceneGraph(this.cart.group);
    }
    const skin = skinById(this.skinId);
    this.cart = createGolfCart(skin);
    this.cart.group.add(createMonkey(monkeyById(this.monkeyId)));
    this.cart.group.rotation.y = this.spin;
    this.root.add(this.cart.group);
  }

  startRace() {
    if (this.started || this.openScreenNow() || this.shop.isOpen || this.cabinet.isOpen) return;
    this.started = true;
    // A championship runs the next race of the cup, on the course the cup
    // is up to; a cup whose courses are all raced is run again from the
    // first. A time attack runs the course the player picked against its
    // best line, alone, and a single race runs the same course with the
    // rivals on the grid, as before.
    if (this.series === 'cup') {
      if (loadCup().race >= CUP_RACES) resetCup();
      setCupMode('cup');
      this.game.start(PlayScene, { cup: true });
      return;
    }
    if (this.series === 'time') {
      setCupMode('time');
      this.game.start(PlayScene, { timeAttack: true });
      return;
    }
    if (this.series === 'free') {
      setCupMode('free');
      this.game.start(PlayScene, { freeDrive: true });
      return;
    }
    setCupMode('single');
    this.game.start(PlayScene);
  }

  update(dt) {
    this.spin += dt * 0.5;
    this.cart.group.rotation.y = this.spin;
    // The shop's live previews turn with the clock while the clubhouse is
    // open; nothing is drawn while it is shut.
    this.shop.update(dt);
  }

  /// Frames the cart in the room the title and the way in leave it — above
  /// the dock on a tall panel, beside it on a wide one.
  resize(width, height) {
    const camera = this.game.camera;
    const stage = this.game.stage.getBoundingClientRect();
    const head = this.head.getBoundingClientRect();
    const dock = this.dock.getBoundingClientRect();
    const wide = width >= height;
    const measured = head.height > 0 && dock.height > 0 && stage.width > 0;

    // The room the menu leaves the cart: between the title and the card on a
    // tall panel, and beside the two on a wide one.
    const freeLeft = 0;
    const freeRight = Math.min(
      width,
      wide
        ? (measured ? dock.left - stage.left - 10 : width * 58 / 100)
        : width
    );
    const freeTop = Math.max(0, measured ? head.bottom - stage.top + 8 : 12);
    const freeBottom = Math.min(
      height,
      wide
        ? height - 12
        : (measured ? dock.top - stage.top - 8 : height * 60 / 100)
    );
    const freeW = Math.max(140, freeRight - freeLeft);
    const freeH = Math.max(140, freeBottom - freeTop);
    const centreX = (freeLeft + freeRight) / 2;
    const centreY = (freeTop + freeBottom) / 2;

    camera.fov = FRAME_FOV;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const tan = Math.tan((FRAME_FOV * Math.PI) / 360);

    // The camera looks down at the cart and is fitted to the cart's own
    // corners as it turns, so the cart always sits in the room the menu
    // leaves it. Three passes are enough; the loop stops as soon as it fits.
    let distance = (2.45 * height) / (2 * tan * CART_FILL * freeH);
    let aimX = 0;
    let aimY = 1.2;
    const place = () => {
      camera.position.set(
        aimX,
        aimY + distance * Math.sin(TILT),
        distance * Math.cos(TILT)
      );
      camera.lookAt(aimX, aimY, 0);
      camera.updateMatrixWorld();
    };

    for (let pass = 0; pass < 10; pass++) {
      place();
      const box = projectCart(camera, width, height);
      const scale = Math.max(
        box.width / (CART_FILL * freeW),
        box.height / (CART_FILL * freeH)
      );
      const worldPerPixel = (2 * distance * tan) / height;
      aimX += (box.centreX - centreX) * worldPerPixel;
      aimY += ((centreY - box.centreY) * worldPerPixel) / Math.cos(TILT);
      distance *= Math.min(1.6, Math.max(0.6, scale));
      if (Math.abs(scale - 1) < 0.004) break;
    }
    place();
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    this.game.stage.removeEventListener('pointerdown', this.onTap);
    this.cartScreen.dispose();
    this.driverScreen.dispose();
    this.courseScreen.dispose();
    this.levelScreen.dispose();
    this.ghostScreen.dispose();
    this.seriesScreen.dispose();
    this.shop.dispose();
    this.cabinet.dispose();
    clearHUD();
  }
}

/// The cart's box on the panel, in pixels, for the camera as it stands.
function projectCart(camera, width, height) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const corner of CART_CORNERS) {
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
    centreX: (minX + maxX) / 2,
    centreY: (minY + maxY) / 2
  };
}

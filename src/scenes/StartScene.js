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
import { createGolfCart } from '../models/golfCart.js';
import { createMonkey } from '../models/monkey.js';
import { skinById, loadSkinId, saveSkinId } from '../models/skins.js';
import { monkeyById, loadMonkeyId, saveMonkeyId } from '../models/monkeys.js';
import { ownedLiveryIds } from '../models/liveries.js';
import { rollRaceWeather, weatherInfo, setRaceWeather, loadFreeSky, saveFreeSky, WEATHER_CHOICES, TIME_CHOICES } from '../environment.js';
import { CartPicker } from '../cartPicker.js';
import { MonkeyPicker } from '../monkeyPicker.js';
import { CoursePicker } from '../coursePicker.js';
import { LevelPicker } from '../levelPicker.js';
import { SeriesPicker, SERIES_NAMES } from '../seriesPicker.js';
import { GhostPicker } from '../ghostPicker.js';
import { hasTouchScreen } from '../controls.js';
import { courseList, loadCourseIndex, saveCourseIndex, cupCourseIndex } from '../course/layout.js';
import { formatTime, loadRecords } from '../records.js';
import { loadGhostOn, saveGhostOn } from '../ghost.js';
import { loadDriftAlways, saveDriftAlways } from '../driftMode.js';
import { loadLaneAssist, saveLaneAssist } from '../laneAssist.js';
import { loadTiltOn, setTiltOn, isTiltAvailable } from '../tilt.js';
import { loadCup, setCupMode, resetCup, cupCourse, CUP_RACES, loadLaps, setCupLaps } from '../cup.js';
import { addMuteButton, toggleMuted } from '../sound.js';
import { loadTuneIndex, saveTuneIndex, tuneName, TUNE_COUNT, createMusic } from '../music.js';
import { resumeAudio } from '../sfx.js';
import { ShopScreen } from '../shopScreen.js';
import { CabinetScreen } from '../cabinetScreen.js';
import { HallScreen } from '../hallScreen.js';
import { ScorebookScreen } from '../scorebookScreen.js';
import { BigNumbersScreen } from '../bigNumbersScreen.js';
import { WildlifeScreen } from '../wildlifeScreen.js';
import { ChallengeScreen } from '../challengeScreen.js';
import { LedgerScreen } from '../ledgerScreen.js';
import { GarageScreen } from '../garageScreen.js';
import { loadWallet } from '../shop.js';
import { loadUsername, saveUsername, isAllAccess } from '../username.js';
import { loadTutorialDone } from '../tutorial.js';
import { formatScore } from '../style.js';
import { totalMedals, medalTally } from '../medals.js';
import { DIFFICULTY_LEVELS, DIFFICULTY_ORDER, getDifficulty, setDifficulty } from '../settings.js';
import { createStartScenery } from '../startScenery.js';
import { PlayScene } from './PlayScene.js';
import { PitchScene } from './PitchScene.js';
import { SafariScene } from './SafariScene.js';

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
    // Always drift, turned on or off on the ghost, tilt & assists screen: on,
    // the cart slides on every turn at speed; off, the drift is held on F.
    this.driftAlways = loadDriftAlways();
    // Lane assist, turned on or off on the same screen: on, the cart steers
    // itself back into the lane when it strays; off it is the driver's own.
    this.laneAssist = loadLaneAssist();
    // Tilt steering, off unless it was turned on here on a phone that can
    // tilt: the cart is steered by leaning the phone.
    this.tiltOn = loadTiltOn();
    // The club tune the races play — the club's own soundtrack unless another
    // was picked at the tune switch — and the one player the whole game
    // shares, which plays Sunday on the Fairway here over the lobby and the
    // garage.
    this.tuneIndex = loadTuneIndex();
    this.music = createMusic();
    this.music.start('lobby');
    // The series last picked on the series screen: one race, or a cup over
    // every course in turn — and the laps every race runs.
    this.series = loadCup().mode;
    this.laps = loadLaps();
    // The sky a free drive runs under, picked beside the Free drive choice
    // and kept on the device, ready for the weather line to show and for the
    // free drive to take at the green light.
    const freeSky = loadFreeSky();
    this.skyWeather = freeSky.weather;
    this.skyTime = freeSky.time;
    this.started = false;
    // Where Continue has walked to in the setup's choices: 0 for the cart,
    // the first, and -1 while the start screen's own face is showing.
    this.setupStep = -1;
    this.previewId = null;
    this.previewMonkeyId = null;
    this.spin = 0;
    this.lookTime = 0;
    this.width = 0;
    this.height = 0;
    this.camBase = new THREE.Vector3();
    this.aimX = 0;
    this.aimY = 1.2;

    registerIcons(
      [
        'play', 'chevron-left', 'chevron-right', 'x', 'volume-2', 'volume-x', 'radio', 'shopping-bag', 'trophy', 'flag',
        'clipboard-list', 'book-marked',
        'sun', 'moon', 'cloud', 'cloud-rain', 'cloud-snow', 'cloud-fog', 'wind', 'user', 'graduation-cap',
        'binoculars'
      ],
      document.documentElement,
      INK
    );
    this.buildWorld();
    this.buildCart();
    this.buildMenu();
    this.buildScreens();
    this.bindKeys();
    // A screen of choices coming up or going frames the cart again, so the
    // cart keeps the room the card leaves it and can be seen changing.
    this.onScreenChange = () => this.reframe();
    window.addEventListener('choice-screen', this.onScreenChange);
  }

  /// The course whose day the screen shows: the course just picked while
  /// the setup walks through its choices, and on the start screen's own
  /// face the one picked for a single race — or, for a championship, the
  /// course the cup is up to.
  worldCourse() {
    if (this.setupStep < 0 && this.series === 'cup') return cupCourseIndex(cupCourse(loadCup()));
    return this.courseIndex;
  }

  /// Paints the start screen in the course's own colours: its sky, its fog,
  /// its rough and fairway, its hills, its trees and the rest of the scenery
  /// round the pad.
  paintWorld() {
    this.scenery.paint(this.courses[this.worldCourse()]);
    this.refreshPicks();
  }

  /// The course's own day, so the screen a race starts from is the course
  /// itself: its sky over the hills, its trees and wildflowers round the
  /// pad the cart turns on, its green, its bunker and its clubhouse.
  buildWorld() {
    const course = this.courses[this.worldCourse()];
    this.root.background = new THREE.Color(course.sky);
    this.root.fog = new THREE.Fog(course.fog, 24, 130);
    // The light of a bright morning on the course: a warm sun from the front
    // right, a cool fill from behind the hills so the cart, the trees and the
    // clubhouse keep their shape rather than flattening into one bright
    // green, and only as much sky as that needs.
    this.root.add(new THREE.AmbientLight(0xffffff, 0.95));
    const sun = new THREE.DirectionalLight(0xfff1d0, 2.25);
    sun.position.set(4, 8, 6);
    this.root.add(sun);
    const fill = new THREE.DirectionalLight(0xbfe0ff, 0.7);
    fill.position.set(-6, 5, -8);
    this.root.add(fill);
    this.scenery = createStartScenery(this.root, course);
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

    // The title over the sky, dropped on like a sticker with its shadow,
    // with "Race" picked out in the clubhouse's gold.
    const title = addText('', { position: 'static' }, this.head);
    title.classList.add('start-title');
    title.innerHTML = 'Golf Cart <span class="start-title-race">Race</span>';

    // The start gantry's lamps under the title: the three lamps burn red
    // one after another and all flash green, over and over, so the screen
    // opens like the grid counting down to a race.
    this.lampsRow = document.createElement('div');
    this.lampsRow.className = 'start-lights';
    this.lampsRow.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) this.lampsRow.appendChild(document.createElement('i'));
    this.head.appendChild(this.lampsRow);

    addText('One lap · Ten gates', { position: 'static' }, this.head)
      .classList.add('start-tagline');

    // The racer's name: a line to write a username on at the start, kept on
    // the device, so the racer is named before the race is run. The name
    // Léonard opens every car the clubhouse keeps, and the line says so.
    this.nameRow = document.createElement('label');
    this.nameRow.className = 'start-name';
    this.nameRow.htmlFor = 'start-name';
    const nameIcon = document.createElement('span');
    nameIcon.className = 'start-name-icon';
    this.nameInput = document.createElement('input');
    this.nameInput.id = 'start-name';
    this.nameInput.className = 'start-name-input';
    this.nameInput.type = 'text';
    this.nameInput.placeholder = 'Your name';
    this.nameInput.setAttribute('aria-label', 'Your name');
    this.nameInput.maxLength = 16;
    this.nameInput.autocomplete = 'off';
    this.nameInput.autocapitalize = 'words';
    this.nameInput.spellcheck = false;
    this.nameInput.value = loadUsername();
    this.nameInput.addEventListener('input', () => this.chooseName());
    this.nameInput.addEventListener('keydown', (event) => {
      // Enter puts the line down and leaves it; Escape leaves it too.
      if (event.code === 'Enter' || event.code === 'Escape') {
        event.preventDefault();
        this.nameInput.blur();
      }
    });
    // A name already on the device opens everything it should, even if the
    // shop's own store was cleared since it was written in.
    saveUsername(this.nameInput.value);
    this.nameNote = document.createElement('span');
    this.nameNote.className = 'start-name-note';
    this.nameNote.textContent = 'Everything unlocked';
    this.nameRow.append(nameIcon, this.nameInput, this.nameNote);
    this.head.appendChild(this.nameRow);
    this.refreshName();

    // The weather and the time of day the race will run under, shown here:
    // the sky picked beside the Free drive choice for a free drive, and rolled
    // at random for this race for every other series (see src/environment.js).
    // The race started from this screen runs under it.
    this.weatherRow = document.createElement('div');
    this.weatherRow.className = 'start-weather';
    this.weatherIcon = document.createElement('span');
    this.weatherIcon.className = 'start-weather-icon';
    this.weatherRow.appendChild(this.weatherIcon);
    this.weatherText = addText('', { position: 'static' }, this.weatherRow);
    this.head.appendChild(this.weatherRow);
    this.refreshWeather();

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
    // The challenge board: its button sits beside the cabinet, with no tally
    // of its own — the board reads its challenges when it opens.
    this.challengeButton = addButton({
      icon: 'clipboard-list',
      label: 'Challenges',
      onPress: () => this.openChallenges(),
      parent: this.shopRow,
      style: { position: 'static' }
    });
    this.challengeButton.classList.add('start-shop-button');
    // The records ledger: its button sits beside the challenge board, with
    // no tally of its own — the ledger reads every course's records as it opens.
    this.recordsButton = addButton({
      icon: 'book-marked',
      label: 'Records',
      onPress: () => this.openRecords(),
      parent: this.shopRow,
      style: { position: 'static' }
    });
    this.recordsButton.classList.add('start-shop-button');
    this.refreshRecords();

    // The way into the race, in one block along the bottom on a tall panel
    // and down the right side on a wide one, so the cart keeps the middle of
    // the screen.
    this.dock = document.createElement('div');
    this.dock.className = 'start-dock';
    this.dock.style.pointerEvents = 'none';
    menu.appendChild(this.dock);

    // What the race about to start will run — the cart, the course and the
    // series — in one line over the play button, so the screen says what
    // Enter or a tap is about to begin.
    this.pickLine = addText('', { position: 'static' }, this.dock);
    this.pickLine.classList.add('start-picks');

    // The play button with the tutorial beside it: the gold disc is the way
    // into the race, and the cap asks for the guided run again after it has
    // been taken once.
    this.actions = document.createElement('div');
    this.actions.className = 'start-actions';
    this.actions.style.pointerEvents = 'none';
    this.dock.appendChild(this.actions);
    this.playButton = addButton({
      icon: 'play',
      label: 'Continue',
      onPress: () => this.startSetup(),
      parent: this.actions,
      style: { position: 'static' }
    });
    this.playButton.classList.add('start-play');
    this.tutorialButton = addButton({
      icon: 'graduation-cap',
      label: 'Tutorial',
      onPress: () => this.startTutorial(),
      parent: this.actions,
      style: { position: 'static' }
    });
    this.tutorialButton.classList.add('start-tutorial');
    // The wildlife safari: the ranger jeep and a pair of binoculars out on
    // the picked course, spotting the creatures that live round it.
    this.safariButton = addButton({
      icon: 'binoculars',
      label: 'Wildlife safari',
      onPress: () => this.startSafari(),
      parent: this.actions,
      style: { position: 'static' }
    });
    this.safariButton.classList.add('start-safari');

    // A first-time driver is told plainly that Continue starts the short
    // tutorial before the race, so the guided run is never a surprise.
    const firstRun = !loadTutorialDone();
    const touch = hasTouchScreen();
    addText(
      touch
        ? (firstRun ? 'Tap to continue · your first run starts with a short tutorial' : 'Tap to continue')
        : (firstRun
          ? 'Enter to continue · First run? A short tutorial starts first · U tutorial'
          : 'Enter to continue · C cart · M driver · N course · L level · G ghost · S series · H shop · T cabinet · J challenges · R records · K mute · U tutorial · B safari'),
      { position: 'static' },
      this.dock
    ).classList.add('start-hint');

    // The sound switch: the corner the menu leaves free — the top right on a
    // tall panel and the bottom left beside the dock on a wide one (see
    // .start-sound in styles/main.css). It covers the dimmed course while a
    // screen of choices is open, and the K key works there too.
    this.soundButton = addMuteButton({ position: 'absolute' });
    this.soundButton.classList.add('start-sound');

    // The tune switch: beside the sound switch in the corner, stepping from
    // one club tune to the next. The choice is kept on the device between
    // sessions, every race plays the tune it is on, and the pill beside the
    // switch names it (see .start-tune in styles/main.css).
    this.tuneButton = addButton({
      icon: 'radio',
      label: `Club tune: ${tuneName(this.tuneIndex)}`,
      onPress: () => this.cycleTune(),
      style: { position: 'absolute' }
    });
    this.tuneButton.classList.add('start-tune');
    this.tuneText = addText(tuneName(this.tuneIndex), { position: 'absolute' });
    this.tuneText.classList.add('start-tune-name');
    this.refreshPicks();
  }

  /// Steps to the next racing tune: remembered at once, so every race plays
  /// the tune it is on and the pill beside the switch names it, while the
  /// lobby keeps its own Sunday on the Fairway.
  cycleTune() {
    this.tuneIndex = (this.tuneIndex + 1) % TUNE_COUNT;
    saveTuneIndex(this.tuneIndex);
    this.tuneButton.setAttribute('aria-label', `Club tune: ${tuneName(this.tuneIndex)}`);
    this.tuneText.textContent = tuneName(this.tuneIndex);
    haptic('tick');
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
      { screen: this.ghostScreen, show: () => this.ghostScreen.show(this.ghostOn, this.tiltOn, this.driftAlways, this.laneAssist) },
      { screen: this.seriesScreen, show: () => this.seriesScreen.show(this.series) }
    ];
  }

  /// Continue: the start screen's own face gives way to the first choice of
  /// the setup, the cart.
  startSetup() {
    if (this.started || this.shop.isOpen || this.cabinet.isOpen || this.challengeBoard.isOpen
        || this.ledger.isOpen || this.hall.isOpen || this.scorebook.isOpen
        || this.bigNumbers.isOpen || this.wildlife.isOpen || this.garage.isOpen) return;
    // A first-time driver is offered the short tutorial first: once it has
    // been taken or skipped — remembered on the device — Continue walks the
    // setup as it always does.
    if (!loadTutorialDone()) {
      this.startTutorial();
      return;
    }
    this.showStep(0);
  }

  /// Starts the first-race tutorial on Rolling Hills: the guided free drive
  /// that teaches driving, drifting, boosting, power-ups, the horn and the
  /// gates a lesson at a time (see src/tutorial.js). The cap button and the
  /// U key ask for it again once it has been taken.
  startTutorial() {
    if (this.started || this.openScreenNow() || this.shop.isOpen || this.cabinet.isOpen
        || this.challengeBoard.isOpen || this.ledger.isOpen || this.hall.isOpen
        || this.scorebook.isOpen || this.bigNumbers.isOpen || this.wildlife.isOpen
        || this.garage.isOpen) return;
    this.started = true;
    haptic('tick');
    this.game.start(PlayScene, { tutorial: true });
  }

  /// Starts the wildlife safari on the picked course: the ranger jeep, a pair
  /// of binoculars and the creatures that live round the course to spot.
  startSafari() {
    if (this.started || this.openScreenNow() || this.shop.isOpen || this.cabinet.isOpen
        || this.challengeBoard.isOpen || this.ledger.isOpen || this.hall.isOpen
        || this.scorebook.isOpen || this.bigNumbers.isOpen || this.wildlife.isOpen
        || this.garage.isOpen) return;
    this.started = true;
    haptic('tick');
    this.game.start(SafariScene);
  }

  /// Shows one step of the setup with every other screen hidden, so only
  /// the choice being made is on the screen.
  showStep(index) {
    this.hideScreens();
    this.setupStep = index;
    this.setupScreens()[index]?.show();
    haptic('tick');
  }

  /// Shuts every choice screen of the setup, ending any cart or driver
  /// previewed by the mouse, so the ones picked are what stays on the pad.
  hideScreens() {
    this.previewSkin(null);
    this.previewMonkey(null);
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
      onPick: (id) => this.chooseSkin(id),
      onNext: next,
      onBack: back,
      onPreview: (id) => this.previewSkin(id),
      onPreviewEnd: () => this.previewSkin(null)
    });
    this.driverScreen = new MonkeyPicker({
      onPick: (id) => this.chooseMonkey(id),
      onNext: next,
      onBack: back,
      onPreview: (id) => this.previewMonkey(id),
      onPreviewEnd: () => this.previewMonkey(null)
    });
    this.courseScreen = new CoursePicker({
      onPick: (index) => this.chooseCourse(index), onNext: next, onBack: back
    });
    this.levelScreen = new LevelPicker({
      onPick: (key) => this.chooseLevel(key), onNext: next, onBack: back
    });
    this.ghostScreen = new GhostPicker({
      onPick: (on) => this.chooseGhost(on),
      onTilt: (on) => this.chooseTilt(on),
      onDrift: (on) => this.chooseDrift(on),
      onLane: (on) => this.chooseLane(on),
      onNext: next,
      onBack: back
    });
    this.seriesScreen = new SeriesPicker({
      onPick: (mode) => this.chooseSeries(mode),
      onLaps: (laps) => this.chooseLaps(laps),
      onWeather: (weather) => this.chooseSky(weather, this.skyTime),
      onTime: (time) => this.chooseSky(this.skyWeather, time),
      onNext: next,
      onBack: back
    });
    this.seriesScreen.selectSky(this.skyWeather, this.skyTime);
    // The clubhouse's shop: a bought item paints the wallet beside its
    // button at once, so the start screen never shows points already spent,
    // and a bought livery is put on the cart on the pad as it is bought.
    this.shop = new ShopScreen({
      onBuy: (item) => {
        this.refreshWallet();
        if (item.kind === 'livery') this.buildCart();
      },
      onGarage: () => this.openGarage()
    });
    // The trophy cabinet: it earns nothing itself and only reads what the
    // races have won, so every time it opens its shelves are read afresh.
    this.cabinet = new CabinetScreen({
      onHall: () => this.openHall(),
      onScorebook: () => this.openScorebook(),
      onBigNumbers: () => this.openBigNumbers(),
      onWildlife: () => this.openWildlife()
    });
    // The challenge board: three challenges read from the device as it opens,
    // with a done one turned green, dimmed and put away fresh as it closes.
    this.challengeBoard = new ChallengeScreen();
    // The records ledger: every course's records read from the device as it
    // opens, and never changed by it.
    this.ledger = new LedgerScreen();
    // The hall of champions: opened from the trophy cabinet beside its
    // shelves, and read from the device every time it opens.
    this.hall = new HallScreen();
    // The pitch knockout's scorebook: opened from the trophy cabinet beside
    // the hall of champions, and read from the device every time it opens.
    this.scorebook = new ScorebookScreen();
    // The club's big numbers: opened from the trophy cabinet beside the hall
    // and the scorebook, and read from the device every time it opens.
    this.bigNumbers = new BigNumbersScreen();
    // The wildlife guide: opened from the trophy cabinet beside the big
    // numbers, and read from the device every time it opens.
    this.wildlife = new WildlifeScreen();
    // The tuning garage: opened from the clubhouse beside its shop, painted
    // from the device as it opens, with a bought upgrade dipping the wallet
    // beside the clubhouse button and the shop's shelves behind at once.
    this.garage = new GarageScreen({
      onBuy: () => {
        this.refreshWallet();
        this.shop.refresh();
      }
    });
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

  /// Opens the hall of champions: it comes up over the trophy cabinet it
  /// opens from, with the plaques painted from the device's champions as
  /// they stand, so the way back is the cabinet again.
  openHall() {
    if (this.hall.isOpen) return;
    this.hall.show();
    haptic('tick');
  }

  /// Opens the pitch knockout's scorebook: it comes up over the trophy
  /// cabinet it opens from, with the matches painted from the device as they
  /// stand, so the way back is the cabinet again.
  openScorebook() {
    if (this.scorebook.isOpen) return;
    this.scorebook.show();
    haptic('tick');
  }

  /// Opens the club's big numbers: the record board comes up over the trophy
  /// cabinet it opens from, with every course's four figures read from the
  /// device as they stand, so the way back is the cabinet again.
  openBigNumbers() {
    if (this.bigNumbers.isOpen) return;
    this.bigNumbers.show();
    haptic('tick');
  }

  /// Opens the wildlife guide: it comes up over the trophy cabinet it opens
  /// from, on the course picked on the start screen, with every course's
  /// sightings read from the device as they stand, so the way back is the
  /// cabinet again.
  openWildlife() {
    if (this.wildlife.isOpen) return;
    this.wildlife.show(this.worldCourse());
    haptic('tick');
  }

  /// Opens the tuning garage: it comes up over the clubhouse it opens from,
  /// with the upgrades painted from the device as they stand, so the way
  /// back is the clubhouse again.
  openGarage() {
    if (this.garage.isOpen) return;
    this.garage.show();
    haptic('tick');
  }

  /// Opens the challenge board: the three challenges are painted from the
  /// device as they stand, and the J key does what its button does.
  openChallenges() {
    if (this.challengeBoard.isOpen) return;
    this.challengeBoard.show();
    haptic('tick');
  }

  /// Opens the records ledger: every course's records are painted from the
  /// device as they stand, on the course the screen shows, and the R key
  /// does what its button does.
  openRecords() {
    if (this.ledger.isOpen) return;
    this.ledger.show(this.worldCourse());
    haptic('tick');
  }

  /// A name typed on the line is kept on the device; the name Léonard opens
  /// every car the clubhouse keeps, and the line says so.
  chooseName() {
    const unlocked = saveUsername(this.nameInput.value);
    this.refreshName();
    if (unlocked) haptic('luck');
  }

  /// Points the line at whether the name opens everything: the note beside
  /// it shows for Léonard, and the line is named for VoiceOver with it.
  refreshName() {
    const allAccess = isAllAccess(this.nameInput.value);
    this.nameRow.classList.toggle('is-all-access', allAccess);
    this.nameNote.style.display = allAccess ? 'inline' : 'none';
    this.nameInput.setAttribute(
      'aria-label',
      allAccess ? 'Your name, everything unlocked' : 'Your name'
    );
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

  /// Paints the line over the play button with what the race about to start
  /// will run: the cart picked, the course it runs on and the series, so a
  /// single glance says what a tap or Enter is about to begin.
  /// Shows the sky the race will run under and paints it on the screen: its
  /// icon and its name. A free drive runs under the sky picked beside its
  /// choice on the series screen; every other series rolls the weather and
  /// the time of day at random for the race about to run.
  refreshWeather() {
    const weather = this.series === 'free'
      ? setRaceWeather(this.skyWeather, this.skyTime)
      : rollRaceWeather();
    const info = weatherInfo(weather);
    this.weatherText.textContent = info.label;
    this.weatherIcon.style.backgroundImage = `var(--icon-${info.icon})`;
    this.weatherRow.setAttribute('aria-label', `Race weather: ${info.label}`);
  }

  /// Picks the sky a free drive runs under — its weather or its time of day,
  /// stepped through beside the Free drive choice — kept on the device and
  /// shown on the start screen at once. Every other series keeps its random
  /// roll.
  chooseSky(weather, time) {
    const nextWeather = WEATHER_CHOICES.includes(weather) ? weather : this.skyWeather;
    const nextTime = TIME_CHOICES.includes(time) ? time : this.skyTime;
    if (nextWeather === this.skyWeather && nextTime === this.skyTime) return;
    this.skyWeather = nextWeather;
    this.skyTime = nextTime;
    saveFreeSky(nextWeather, nextTime);
    this.seriesScreen.selectSky(nextWeather, nextTime);
    if (this.series === 'free') this.refreshWeather();
    haptic('tick');
  }

  refreshPicks() {
    if (!this.pickLine) return;
    const skin = skinById(this.skinId);
    const course = this.courses[this.worldCourse()];
    // The pitch is played on its own grass, so the course and the laps have
    // no part in the line the play button starts from.
    this.pickLine.textContent = this.series === 'pitch'
      ? `${skin.name} · ${SERIES_NAMES.pitch}`
      : `${skin.name} · ${course.name} · ${SERIES_NAMES[this.series]}${this.laps > 1 ? ` · ${this.laps} laps` : ''}`;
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
    this.ghostScreen.select(next, this.tiltOn, this.driftAlways, this.laneAssist);
    haptic('tick');
  }

  /// Turns always drift on or off: on, the cart slides on every turn at
  /// speed; off, the drift is held on F or the Drift button. Remembered at
  /// once, so the next race runs on it.
  chooseDrift(on) {
    const next = Boolean(on);
    if (next === this.driftAlways) return;
    this.driftAlways = next;
    saveDriftAlways(next);
    this.ghostScreen.select(this.ghostOn, this.tiltOn, next, this.laneAssist);
    haptic('tick');
  }

  /// Turns the lane assist on or off: on, the cart steers itself back into the
  /// lane when it strays; off, the wheel is the driver's own. Remembered at
  /// once, so the next race runs on it.
  chooseLane(on) {
    const next = Boolean(on);
    if (next === this.laneAssist) return;
    this.laneAssist = next;
    saveLaneAssist(next);
    this.ghostScreen.select(this.ghostOn, this.tiltOn, this.driftAlways, next);
    haptic('tick');
  }

  /// Turns tilt steering on or off, remembered at once. Turning it on asks
  /// the browser for the phone's motion on the first touch where it wants
  /// asking; a refused permission, or a device without a motion sensor,
  /// keeps the choice off. Returns whether the choice took effect, so the
  /// screen knows whether to go on to the next choice.
  async chooseTilt(on) {
    const next = Boolean(on);
    if (!next) {
      this.tiltOn = false;
      await setTiltOn(false);
      this.ghostScreen.select(this.ghostOn, false, this.driftAlways, this.laneAssist);
      haptic('tick');
      return true;
    }
    if (!isTiltAvailable()) {
      this.tiltOn = false;
      this.ghostScreen.select(this.ghostOn, false, this.driftAlways, this.laneAssist);
      return false;
    }
    const ok = await setTiltOn(true);
    this.tiltOn = ok;
    this.ghostScreen.select(this.ghostOn, ok, this.driftAlways, this.laneAssist);
    if (ok) haptic('tick');
    return ok;
  }

  /// Picks how many laps every race runs: remembered at once, so even
  /// quitting here keeps it, and every series runs that many laps.
  chooseLaps(laps) {
    if (laps === this.laps) return;
    this.laps = laps;
    setCupLaps(laps);
    this.seriesScreen.select(this.series);
    this.refreshPicks();
    haptic('tick');
  }

  /// Picks a single race, a championship, a time attack, a free drive, a
  /// drift trial or the pitch mini game: remembered at once, so the play
  /// button starts whichever was picked, and the screen a race starts from
  /// becomes the course that race would be run on.
  chooseSeries(mode) {
    const next = mode === 'cup' ? 'cup'
      : mode === 'time' ? 'time'
        : mode === 'free' ? 'free'
          : mode === 'drift' ? 'drift'
            : mode === 'pitch' ? 'pitch' : 'single';
    const wasFree = this.series === 'free';
    if (next !== this.series) {
      this.series = next;
      setCupMode(next);
      haptic('tick');
    }
    this.seriesScreen.select(this.series);
    // A free drive runs under the sky picked beside its card, and every
    // other series rolls its own: the sky shown changes over with the pick.
    if (this.series === 'free' || wasFree) this.refreshWeather();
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
      // The name line has the keys while it is being written on: the letters
      // make the name and no key jumps into the setup or opens a screen.
      if (event.target === this.nameInput) {
        if (event.code === 'Enter' || event.code === 'Escape') {
          event.preventDefault();
          this.nameInput.blur();
        }
        return;
      }
      if (event.code === 'KeyK') {
        event.preventDefault();
        if (!event.repeat) toggleMuted();
        return;
      }
      // While the tuning garage is open over the clubhouse it has the keys:
      // Escape goes back to the clubhouse, the arrows step the highlight
      // over the three upgrades and Enter or Space buys the highlighted one.
      if (this.garage.isOpen) {
        if (event.code === 'Escape') {
          event.preventDefault();
          this.garage.hide();
          return;
        }
        if (event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          if (!event.repeat) this.garage.buyFocused();
          return;
        }
        const step = event.code === 'ArrowLeft' || event.code === 'ArrowUp' ? -1
          : event.code === 'ArrowRight' || event.code === 'ArrowDown' ? 1 : 0;
        if (step !== 0) {
          event.preventDefault();
          if (!event.repeat) this.garage.step(step);
        }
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

      // While the scorebook is open over the cabinet it has the keys:
      // Escape, Enter or Space leaves the book for the cabinet again.
      if (this.scorebook.isOpen) {
        if (event.code === 'Escape' || event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          this.scorebook.hide();
        }
        return;
      }

      // While the big numbers are open over the cabinet they have the keys:
      // Escape, Enter or Space leaves the board for the cabinet again.
      if (this.bigNumbers.isOpen) {
        if (event.code === 'Escape' || event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          this.bigNumbers.hide();
        }
        return;
      }

      // While the wildlife guide is open over the cabinet it has the keys:
      // Escape, Enter or Space leaves the guide for the cabinet again, and
      // the arrows step across its course tabs.
      if (this.wildlife.isOpen) {
        if (event.code === 'Escape' || event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          this.wildlife.hide();
          return;
        }
        const step = event.code === 'ArrowLeft' || event.code === 'ArrowUp' ? -1
          : event.code === 'ArrowRight' || event.code === 'ArrowDown' ? 1 : 0;
        if (step !== 0) {
          event.preventDefault();
          if (!event.repeat) this.wildlife.step(step);
        }
        return;
      }

      // While the hall of champions is open over the cabinet it has the
      // keys: Escape, Enter or Space leaves the hall for the cabinet again.
      if (this.hall.isOpen) {
        if (event.code === 'Escape' || event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          this.hall.hide();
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

      // While the challenge board is open it has the keys: Escape goes back
      // to the start screen and Enter or Space does the same — the board has
      // nothing to pick, so nothing behind it acts.
      if (this.challengeBoard.isOpen) {
        if (event.code === 'Escape' || event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          this.challengeBoard.hide();
        }
        return;
      }

      // While the records ledger is open it has the keys: Escape goes back
      // to the start screen, the arrows step across the course tabs, and
      // Enter or Space does as Escape does — nothing behind it acts.
      if (this.ledger.isOpen) {
        if (event.code === 'Escape' || event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          this.ledger.hide();
          return;
        }
        const step = event.code === 'ArrowLeft' || event.code === 'ArrowUp' ? -1
          : event.code === 'ArrowRight' || event.code === 'ArrowDown' ? 1 : 0;
        if (step !== 0) {
          event.preventDefault();
          if (!event.repeat) this.ledger.step(step);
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
          // A sky stepper button the keyboard has tabbed to takes the press
          // itself: Enter or Space steps the weather or the time of day.
          const focused = document.activeElement;
          if (focused && focused.matches && focused.matches('.sky-btn:focus-visible')) return;
          event.preventDefault();
          if (!event.repeat) this.nextStep();
          return;
        }
        // On the series screen the number keys pick how many laps every
        // race runs, as the lap chips do.
        if (screen === this.seriesScreen) {
          const lap = event.code === 'Digit1' ? 1 : event.code === 'Digit2' ? 2
            : event.code === 'Digit3' ? 3 : 0;
          if (lap !== 0) {
            event.preventDefault();
            if (!event.repeat) this.chooseLaps(lap);
            return;
          }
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
      if (event.code === 'KeyU') {
        event.preventDefault();
        if (!event.repeat) this.startTutorial();
        return;
      }
      if (event.code === 'KeyB') {
        event.preventDefault();
        if (!event.repeat) this.startSafari();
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
      if (event.code === 'KeyJ') {
        event.preventDefault();
        if (!event.repeat) this.openChallenges();
        return;
      }
      if (event.code === 'KeyR') {
        event.preventDefault();
        if (!event.repeat) this.openRecords();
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
    // A browser starts no audio before the first gesture: unlock the club's
    // music and the rest of the sound with the first key or tap here.
    this.onFirstInput = () => {
      resumeAudio();
      this.music.start('lobby');
      window.removeEventListener('keydown', this.onFirstInput);
      window.removeEventListener('pointerdown', this.onFirstInput);
    };
    window.addEventListener('keydown', this.onFirstInput);
    window.addEventListener('pointerdown', this.onFirstInput);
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
    const previewed = this.previewId;
    this.previewId = null;
    if (id === this.skinId) {
      // A card that was being previewed gives way to the cart picked again.
      if (previewed !== null) this.buildCart();
      return;
    }
    this.skinId = id;
    saveSkinId(id);
    this.buildCart();
    this.cartScreen.select(id);
    this.refreshPicks();
    haptic('tick');
  }

  /// Shows the cart of the card the mouse is over on the pad without
  /// choosing it, or — with no card under the mouse — the cart picked: a
  /// hover is for a mouse alone, so nothing here remembers anything.
  previewSkin(id) {
    const next = id ?? this.skinId;
    if (next === (this.previewId ?? this.skinId)) {
      this.previewId = id;
      return;
    }
    this.previewId = id;
    this.buildCart();
  }

  /// Picks the monkey at the wheel: remembered at once, so the race starts
  /// with it, and the driver on the pad becomes it.
  chooseMonkey(id) {
    const previewed = this.previewMonkeyId;
    this.previewMonkeyId = null;
    if (id === this.monkeyId) {
      // A card that was being previewed gives way to the driver picked again.
      if (previewed !== null) this.buildCart();
      return;
    }
    this.monkeyId = id;
    saveMonkeyId(id);
    this.buildCart();
    this.driverScreen.select(id);
    haptic('tick');
  }

  /// Shows the driver of the card the mouse is over at the wheel of the cart
  /// on the pad without choosing them, or — with no card under the mouse —
  /// the driver picked: a hover is for a mouse alone, so nothing here
  /// remembers anything.
  previewMonkey(id) {
    const next = id ?? this.monkeyId;
    if (next === (this.previewMonkeyId ?? this.monkeyId)) {
      this.previewMonkeyId = id;
      return;
    }
    this.previewMonkeyId = id;
    this.buildCart();
  }

  /// Rebuilds the cart on the pad in the chosen skin — or the one its card
  /// under the mouse is previewing — and with the chosen monkey at the wheel,
  /// or the one its card is previewing, keeping the angle it is turned to.
  /// The old cart's geometries and materials go with it — a few changes
  /// otherwise leave every one of them on the GPU.
  buildCart() {
    if (this.cart) {
      this.root.remove(this.cart.group);
      disposeSceneGraph(this.cart.group);
    }
    const skin = skinById(this.previewId ?? this.skinId);
    this.cart = createGolfCart(skin, ownedLiveryIds());
    // The driver sits on the body, so they ride on its springs with it.
    (this.cart.parts ?? this.cart.group).add(
      createMonkey(monkeyById(this.previewMonkeyId ?? this.monkeyId))
    );
    this.cart.group.rotation.y = this.spin;
    this.root.add(this.cart.group);
  }

  startRace() {
    if (this.started || this.openScreenNow() || this.shop.isOpen || this.cabinet.isOpen
        || this.challengeBoard.isOpen || this.ledger.isOpen || this.hall.isOpen
        || this.scorebook.isOpen || this.bigNumbers.isOpen || this.wildlife.isOpen
        || this.garage.isOpen) return;
    // A driver who jumped straight through the setup on their first run still
    // meets the tutorial before their first race.
    if (!loadTutorialDone()) {
      this.startTutorial();
      return;
    }
    this.started = true;
    // The pitch is the football mini game played with the carts on the golf
    // course's own grass: the series starts it as it starts every other.
    if (this.series === 'pitch') {
      setCupMode('pitch');
      this.game.start(PitchScene);
      return;
    }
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
    // A drift trial runs the course alone with no clock, scored by the style
    // points the run banks: the series starts it as it starts every other.
    if (this.series === 'drift') {
      setCupMode('drift');
      this.game.start(PlayScene, { driftTrial: true });
      return;
    }
    setCupMode('single');
    this.game.start(PlayScene);
  }

  update(dt) {
    this.spin += dt * 0.5;
    this.cart.group.rotation.y = this.spin;
    // The cart sits on its pad with the motor ticking over: its body
    // shakes a little on its springs while its wheels stay planted.
    this.cart.setSuspension(Math.sin(this.spin * 7) * 0.012, 0, 0);
    // The cart manoeuvres on its pad rather than standing still on a
    // turntable: its front wheels steer into the turn and its tyres roll,
    // and its headlamps glow and pulse warm as they do on the course.
    for (const pivot of this.cart.frontPivots) {
      pivot.rotation.y = Math.sin(this.spin * 0.9) * 0.3;
    }
    for (const wheel of this.cart.spins) wheel.rotation.x += dt * 3.4;
    if (this.cart.headlightMaterial) {
      this.cart.headlightMaterial.emissiveIntensity = 0.5 + Math.sin(this.spin * 2.4) * 0.28;
    }
    // The sky, the clouds, the flags and the bunting keep moving behind it.
    this.scenery.update(dt);
    // The camera drifts a little on the breeze, a slow sway round the spot
    // it was put, so the corner of the course is never quite a still picture.
    this.lookTime += dt;
    if (this.width > 0 && this.height > 0) {
      const camera = this.game.camera;
      camera.position.set(
        this.camBase.x + Math.sin(this.lookTime * 0.27) * 0.16,
        this.camBase.y + Math.sin(this.lookTime * 0.53 + 0.8) * 0.07,
        this.camBase.z
      );
      camera.lookAt(this.aimX, this.aimY, 0);
    }
    // The shop's live previews turn with the clock while the clubhouse is
    // open; nothing is drawn while it is shut.
    this.shop.update(dt);
    // The garage's turntable turns with the clock while it is open too.
    this.garage.update(dt);
    // The clubhouse music — Sunday on the Fairway — plays over the lobby and
    // the garage, where the cart is picked and tuned.
    this.music.update(dt, 0, 'lobby');
  }

  /// Frames the cart again in the room the start screen and any screen of
  /// choices leave it.
  reframe() {
    if (this.width > 0 && this.height > 0) this.resize(this.width, this.height);
  }

  /// Frames the cart in the room the title, the way in and any screen of
  /// choices leave it — above the card on a tall panel, beside it on a wide one.
  resize(width, height) {
    this.width = width;
    this.height = height;
    const camera = this.game.camera;
    const stage = this.game.stage.getBoundingClientRect();
    const head = this.head.getBoundingClientRect();
    const dock = this.dock.getBoundingClientRect();
    const wide = width >= height;
    const measured = head.height > 0 && dock.height > 0 && stage.width > 0;

    // The screen of choices showing, if one is: its card is a small block at
    // the bottom on a tall panel and down the right side on a wide one, and
    // the cart is fitted into the room the card leaves it.
    const open = this.openScreenNow();
    const panel = open && measured ? open.screen.panel.getBoundingClientRect() : null;
    const card = panel && panel.width > 0 && panel.height > 0 ? panel : null;

    // The room the menu leaves the cart: between the title and the card on a
    // tall panel, and beside the two on a wide one.
    const freeLeft = 0;
    const freeRight = Math.min(
      width,
      wide
        ? (measured ? dock.left - stage.left - 10 : width * 58 / 100)
        : width,
      wide && card ? card.left - stage.left - 10 : width
    );
    const freeTop = Math.max(0, measured ? head.bottom - stage.top + 8 : 12);
    const freeBottom = Math.min(
      height,
      wide
        ? height - 12
        : (measured ? dock.top - stage.top - 8 : height * 60 / 100),
      !wide && card ? card.top - stage.top - 8 : height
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
    // Where the camera was put, kept so the idle sway in update() drifts
    // about that spot rather than wandering off frame to frame.
    this.aimX = aimX;
    this.aimY = aimY;
    this.camBase.set(camera.position.x, camera.position.y, camera.position.z);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keydown', this.onFirstInput);
    window.removeEventListener('pointerdown', this.onFirstInput);
    window.removeEventListener('choice-screen', this.onScreenChange);
    this.game.stage.removeEventListener('pointerdown', this.onTap);
    this.cartScreen.dispose();
    this.driverScreen.dispose();
    this.courseScreen.dispose();
    this.levelScreen.dispose();
    this.ghostScreen.dispose();
    this.seriesScreen.dispose();
    this.shop.dispose();
    this.cabinet.dispose();
    this.challengeBoard.dispose();
    this.ledger.dispose();
    this.hall.dispose();
    this.scorebook.dispose();
    this.bigNumbers.dispose();
    this.wildlife.dispose();
    this.garage.dispose();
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

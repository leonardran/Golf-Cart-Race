// The starting screen: the title, the level picker (Easy, Standard, Pro) and the
// button that starts the race. The level is remembered between sessions.

import * as THREE from 'three';
import { Scene } from '../scene.js';
import { addButton, addChoice, addText, clearHUD } from '../hud.js';
import { registerIcons } from '../icons.js';
import { material } from '../models/parts.js';
import { createGolfCart } from '../models/golfCart.js';
import { createMonkey } from '../models/monkey.js';
import { DIFFICULTY_LEVELS, DIFFICULTY_ORDER, getDifficulty, setDifficulty } from '../settings.js';
import { hasTouchScreen } from '../controls.js';
import { PlayScene } from './PlayScene.js';

// What each level changes, in the player's words, under the picker.
const LEVEL_BLURB = {
  easy: 'Slower top speed, steering assist and gentle crashes',
  standard: 'The race at full speed, straight up',
  pro: 'Higher top speed, firm handling, no guide arrow'
};

export class BootScene extends Scene {
  create() {
    const root = this.root;
    root.background = new THREE.Color('#9fd8f5');
    root.add(new THREE.AmbientLight(0xffffff, 1.1));
    const sun = new THREE.DirectionalLight(0xfff3d6, 2);
    sun.position.set(6, 10, 4);
    root.add(sun);

    // A green island for the cart to idle on, turning slowly under the menu.
    const island = new THREE.Mesh(new THREE.CircleGeometry(26, 48), material('#4f9e3e', 1));
    island.rotation.x = -Math.PI / 2;
    root.add(island);

    this.kart = createGolfCart();
    this.kart.group.add(createMonkey());
    this.turntable = new THREE.Group();
    this.turntable.add(this.kart.group);
    root.add(this.turntable);

    this.level = getDifficulty().key;
    this.started = false;

    this.title = addText('Golf Cart Race', {
      top: 'calc(env(safe-area-inset-top) + 28px)',
      left: '0',
      right: '0',
      fontSize: '34px',
      textAlign: 'center'
    });
    this.subtitle = addText('Choose your level', {
      top: 'calc(env(safe-area-inset-top) + 84px)',
      left: '0',
      right: '0',
      fontSize: '15px',
      color: 'var(--muted)',
      textAlign: 'center'
    });

    // The picker, its description and the start button, stacked in one column
    // anchored above the bottom edge so it fits a short landscape panel too.
    this.column = document.createElement('div');
    Object.assign(this.column.style, {
      position: 'absolute',
      left: '0',
      right: '0',
      bottom: 'calc(env(safe-area-inset-bottom) + 20px)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '12px'
    });
    document.getElementById('hud').appendChild(this.column);

    this.levelButtons = DIFFICULTY_ORDER.map((key) =>
      addChoice({
        text: DIFFICULTY_LEVELS[key].name,
        selected: key === this.level,
        onPress: () => this.chooseLevel(key),
        parent: this.column
      })
    );

    this.blurb = addText(LEVEL_BLURB[this.level], {
      position: 'static',
      maxWidth: '300px',
      fontSize: '14px',
      fontWeight: '400',
      color: 'var(--muted)',
      textAlign: 'center'
    }, this.column);

    registerIcons(['play']);
    this.startButton = addButton({
      icon: 'play',
      label: 'Start race',
      onPress: () => this.startRace(),
      parent: this.column
    });

    this.hint = addText(
      hasTouchScreen() ? 'Tap to start' : 'Press Enter to start',
      {
        bottom: 'calc(env(safe-area-inset-bottom) + 20px)',
        left: '0',
        right: '0',
        fontSize: '13px',
        fontWeight: '400',
        color: 'var(--muted)',
        textAlign: 'center',
        pointerEvents: 'none'
      }
    );

    // A tap anywhere on the world goes on to the race; the picker's own
    // buttons sit above the canvas and take their taps first.
    this.onStageDown = () => this.startRace();
    this.game.stage.addEventListener('pointerdown', this.onStageDown);

    this.onKey = (event) => {
      const index = DIFFICULTY_ORDER.indexOf(this.level);
      if (event.code === 'ArrowLeft' || event.code === 'ArrowUp') {
        event.preventDefault();
        this.chooseLevel(DIFFICULTY_ORDER[(index - 1 + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length]);
      } else if (event.code === 'ArrowRight' || event.code === 'ArrowDown') {
        event.preventDefault();
        this.chooseLevel(DIFFICULTY_ORDER[(index + 1) % DIFFICULTY_ORDER.length]);
      } else if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) this.startRace();
      }
    };
    window.addEventListener('keydown', this.onKey);
  }

  update(dt) {
    // A slow turn, so the cart shows every side while the player picks a level.
    this.turntable.rotation.y += dt * 0.35;
  }

  resize(width, height) {
    const camera = this.game.camera;
    camera.fov = width < height ? 72 : 60;
    camera.updateProjectionMatrix();
    camera.position.set(0, 3.2, 8.6);
    camera.lookAt(0, 0.9, 0);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    this.game.stage.removeEventListener('pointerdown', this.onStageDown);
    clearHUD();
  }

  /// Picks a level: remembered at once, so even quitting here keeps it.
  chooseLevel(key) {
    this.level = key;
    setDifficulty(key);
    DIFFICULTY_ORDER.forEach((level, i) => {
      const button = this.levelButtons[i];
      if (level === key) button.setAttribute('aria-pressed', 'true');
      else button.removeAttribute('aria-pressed');
    });
    this.blurb.textContent = LEVEL_BLURB[key];
  }

  startRace() {
    if (this.started) return;
    this.started = true;
    this.game.start(PlayScene);
  }
}
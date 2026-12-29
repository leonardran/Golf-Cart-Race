// The hall of champions: a full-screen card the trophy cabinet opens beside
// its shelves. An honours board over the warm green baize: a wooden header
// reading "Hall of Champions" with the points wallet in a gold pill on its
// right, and under it a plaque for every championship that has crowned a
// champion, newest first — a gold shield, the champion's name in clear
// figures, the cart they drove in its own paint beside it, the points they
// won the cup with and the course the last race was run on. A hall never
// filled shows a dimmed card reading "No champions yet". The Back button
// sits bottom-left, Escape or the Back button leaves the hall, and every
// plaque and button is thumb-sized for touch. Built from DOM like the rest
// of the HUD — Three has no hit-testing on objects, and a plaque is not a
// raycast.

import { courseList } from './course/layout.js';
import { loadChampions } from './champions.js';
import { loadWallet } from './shop.js';
import { formatScore } from './style.js';
import { registerIcons, iconDataURI } from './icons.js';

// The hall's own ink: the paper's for the way back and the clubhouse's gold
// for a champion's shield.
const INK = '#141b26';
const GOLD = '#b7791f';

export class HallScreen {
  constructor() {
    this.courses = courseList();

    registerIcons(['chevron-left'], document.documentElement, INK);

    this.element = document.createElement('div');
    this.element.className = 'hall-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Hall of Champions');

    // The wooden signboard over the board, with the wallet in its gold pill.
    const sign = document.createElement('div');
    sign.className = 'hall-sign';
    const title = document.createElement('span');
    title.className = 'hall-title';
    title.textContent = 'Hall of Champions';
    this.wallet = document.createElement('span');
    this.wallet.className = 'hall-wallet';
    sign.append(title, this.wallet);

    // The board: a column of plaques, or the dimmed card that says bare.
    this.scroll = document.createElement('div');
    this.scroll.className = 'hall-scroll';
    this.list = document.createElement('div');
    this.list.className = 'hall-list';
    this.scroll.appendChild(this.list);

    // The way out, in the bottom-left corner.
    const foot = document.createElement('div');
    foot.className = 'hall-foot';
    this.back = document.createElement('button');
    this.back.className = 'hall-back';
    this.back.type = 'button';
    this.back.style.backgroundImage = 'var(--icon-chevron-left)';
    this.back.setAttribute('aria-label', 'Back');
    this.back.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.hide();
    });
    foot.appendChild(this.back);

    this.element.append(sign, this.scroll, foot);
    document.getElementById('hud').appendChild(this.element);
  }

  /// One plaque on the board: the gold shield, the champion's name, the cart
  /// they won in painted in its own colour, the points they won the cup
  /// with and the course the last race was run on.
  plaque(entry) {
    const row = document.createElement('div');
    row.className = 'hall-plaque';

    const shield = document.createElement('span');
    shield.className = 'hall-shield';
    shield.style.backgroundImage = `url("${iconDataURI('shield', GOLD)}")`;

    const name = document.createElement('span');
    name.className = 'hall-name';
    name.textContent = entry.name;

    // The cart in its own paint: the paint on the body of the chip, so the
    // cart they drove reads at a glance.
    const cart = document.createElement('span');
    cart.className = 'hall-cart';
    cart.style.setProperty('--cart-paint', entry.color);

    const points = document.createElement('span');
    points.className = 'hall-points';
    points.textContent = `${formatScore(entry.points)} pts`;

    const course = document.createElement('span');
    course.className = 'hall-course';
    course.textContent = this.courses[entry.course]?.name ?? `Course ${entry.course + 1}`;

    row.append(shield, name, cart, points, course);
    row.setAttribute('aria-label', `${entry.name}, ${entry.points} points, ${course.textContent}`);
    return row;
  }

  /// Paints the board from the device: the wallet in the gold pill beside
  /// the title, and a plaque for every champion the championships have
  /// crowned, newest first. A board never filled reads as a dimmed card.
  refresh() {
    const champions = loadChampions();
    this.wallet.textContent = `${formatScore(loadWallet())} pts`;
    this.list.replaceChildren();
    const bare = champions.length === 0;
    this.scroll.classList.toggle('is-empty', bare);
    if (bare) {
      const empty = document.createElement('div');
      empty.className = 'hall-empty';
      empty.textContent = 'No champions yet';
      this.list.appendChild(empty);
      return;
    }
    for (const champion of champions) this.list.appendChild(this.plaque(champion));
  }

  show() {
    this.refresh();
    this.element.hidden = false;
    this.scroll.scrollTop = 0;
  }

  hide() {
    this.element.hidden = true;
  }

  get isOpen() {
    return !this.element.hidden;
  }

  dispose() {
    this.element.remove();
  }
}

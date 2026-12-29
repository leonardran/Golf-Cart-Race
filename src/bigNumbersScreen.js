// The club's big numbers: a full-screen card the trophy cabinet opens beside
// the hall of champions and the scorebook. A clubhouse record board in oak
// and brass over the warm green baize: a wooden header reading "Big Numbers"
// with the style points wallet in a gold pill on its right, and under it a
// scrolling column of course cards — each names the course, wears its own
// colours in a band, and holds four gold readouts with their symbols: top
// speed in km/h, longest ramp jump in metres, longest drift in metres and
// longest slipstream in seconds, with a dimmed dash where the course has no
// record yet. The Back button sits bottom-left, Escape or the Back button
// leaves the board, and every card and button is thumb-sized for touch.
// Built from DOM like the rest of the HUD — Three has no hit-testing on
// objects, and a readout is not a raycast.

import { courseList } from './course/layout.js';
import { BIG_NUMBERS, loadBigNumbers, formatBigNumber } from './bignumbers.js';
import { loadWallet } from './shop.js';
import { formatScore } from './style.js';
import { registerIcons, iconDataURI } from './icons.js';

// The board's own inks: the paper's for the way back and the clubhouse's
// brass gold for the readouts.
const INK = '#141b26';
const GOLD = '#b7791f';

export class BigNumbersScreen {
  constructor() {
    this.courses = courseList();
    this.cards = [];

    registerIcons(['chevron-left'], document.documentElement, INK);

    this.element = document.createElement('div');
    this.element.className = 'bignumbers-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Big Numbers');

    // The wooden signboard over the board, with the wallet in its gold pill.
    const sign = document.createElement('div');
    sign.className = 'bignumbers-sign';
    const title = document.createElement('span');
    title.className = 'bignumbers-title';
    title.textContent = 'Big Numbers';
    this.wallet = document.createElement('span');
    this.wallet.className = 'bignumbers-wallet';
    sign.append(title, this.wallet);

    // The board: a column of course cards, every course the club races on.
    this.scroll = document.createElement('div');
    this.scroll.className = 'bignumbers-scroll';
    this.list = document.createElement('div');
    this.list.className = 'bignumbers-list';
    for (let index = 0; index < this.courses.length; index++) {
      this.list.appendChild(this.card(index));
    }
    this.scroll.appendChild(this.list);

    // The way out, in the bottom-left corner.
    const foot = document.createElement('div');
    foot.className = 'bignumbers-foot';
    this.back = document.createElement('button');
    this.back.className = 'bignumbers-back';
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

  /// One course's card: its name over a band in its own colours and the four
  /// gold readouts, each with its symbol, or a dimmed dash where the course
  /// has no record yet.
  card(index) {
    const course = this.courses[index];
    const card = document.createElement('div');
    card.className = 'bignumbers-card';

    const band = document.createElement('span');
    band.className = 'bignumbers-band';
    band.style.background =
      `linear-gradient(90deg, ${course.fairway} 0 62%, ${course.ground} 62% 100%)`;

    const head = document.createElement('div');
    head.className = 'bignumbers-head';
    const name = document.createElement('span');
    name.className = 'bignumbers-name';
    name.textContent = course.name;
    head.appendChild(name);

    const readouts = document.createElement('div');
    readouts.className = 'bignumbers-readouts';
    const cells = [];
    for (const def of BIG_NUMBERS) {
      const cell = document.createElement('div');
      cell.className = 'bignumbers-readout is-empty';
      const icon = document.createElement('span');
      icon.className = 'bignumbers-icon';
      icon.style.backgroundImage = `url("${iconDataURI(def.icon, GOLD)}")`;
      const value = document.createElement('span');
      value.className = 'bignumbers-value';
      value.textContent = '—';
      const label = document.createElement('span');
      label.className = 'bignumbers-label';
      label.textContent = def.label;
      cell.append(icon, value, label);
      readouts.appendChild(cell);
      cells.push({ cell, value, def });
    }

    card.append(band, head, readouts);
    this.cards.push({ index, card, name, cells });
    return card;
  }

  /// Paints the board from the device: the wallet in the gold pill beside the
  /// title and, on every course's card, how far each of its four numbers has
  /// been pushed. A readout with no record yet reads as a dimmed dash.
  refresh() {
    this.wallet.textContent = `${formatScore(loadWallet())} pts`;
    for (const entry of this.cards) {
      const numbers = loadBigNumbers(entry.index);
      const said = [entry.name.textContent];
      for (const { cell, value, def } of entry.cells) {
        const has = numbers[def.key] > 0;
        cell.classList.toggle('is-empty', !has);
        value.textContent = formatBigNumber(def, numbers[def.key]);
        said.push(has ? `${def.label} ${value.textContent}` : `no ${def.label.toLowerCase()} yet`);
      }
      entry.card.setAttribute('aria-label', said.join(', '));
    }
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

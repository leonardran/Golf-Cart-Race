// The trophy cabinet: a full-screen card the start screen opens, beside the
// clubhouse. A wooden signboard heads it with the tally of the cups, races
// and style points in a gold pill on its right, and under it a shelf for every
// course on a card of its own: the course's best race time, its best drift
// score, the style points its races have banked, and the medals it has won
// there — a gold cup for each championship won and a small trophy for every
// podium finish. A course never raced or never won on keeps its shelf on show,
// empty. Nothing is earned in the cabinet: it only reads the device's records.
// The Back button sits in the bottom-left corner, and Escape leaves the
// cabinet as it does. Built from DOM like the rest of the HUD — Three has no
// hit-testing on objects, and a shelf is not a raycast.

import { courseList } from './course/layout.js';
import { loadRecords, formatTime } from './records.js';
import { loadStyleRecord, formatScore } from './style.js';
import { loadMedals, totalMedals } from './medals.js';
import { registerIcons, iconDataURI } from './icons.js';

// The cabinet's own ink: the paper's for the way back, the gold of a medal
// for a cup, and the bronze of a small trophy for a podium finish.
const INK = '#141b26';
const GOLD = '#b7791f';
const BRONZE = '#8a5a2a';

export class CabinetScreen {
  constructor() {
    this.courses = courseList();
    this.cards = [];

    registerIcons(['chevron-left'], document.documentElement, INK);

    this.element = document.createElement('div');
    this.element.className = 'cabinet-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Trophy cabinet');

    // The wooden signboard over the shelves, with the tally in its gold pill.
    const sign = document.createElement('div');
    sign.className = 'cabinet-sign';
    const title = document.createElement('span');
    title.className = 'cabinet-title';
    title.textContent = 'Trophy cabinet';
    this.tally = document.createElement('span');
    this.tally.className = 'cabinet-tally';
    sign.append(title, this.tally);

    // The shelves: every course on a card of its own, in a grid of two on a
    // phone and three on a wide panel, scrolling when the rows do not fit.
    this.scroll = document.createElement('div');
    this.scroll.className = 'cabinet-scroll';
    this.grid = document.createElement('div');
    this.grid.className = 'cabinet-grid';
    for (let index = 0; index < this.courses.length; index++) {
      this.grid.appendChild(this.card(index));
    }
    this.scroll.appendChild(this.grid);

    // The way out, in the bottom-left corner.
    const foot = document.createElement('div');
    foot.className = 'cabinet-foot';
    this.back = document.createElement('button');
    this.back.className = 'cabinet-back';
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

  /// One course's shelf: its name and colours over the three figures its
  /// records hold — best time, best drift score and style banked — and the
  /// medals it has won there, a gold cup shelf and a medal shelf.
  card(index) {
    const course = this.courses[index];
    const card = document.createElement('div');
    card.className = 'cabinet-card';

    const head = document.createElement('div');
    head.className = 'cabinet-course';
    const chip = document.createElement('span');
    chip.className = 'cabinet-chip';
    chip.style.background = course.fairway;
    const band = document.createElement('span');
    band.className = 'cabinet-chip-band';
    band.style.background = course.ground;
    chip.appendChild(band);
    const name = document.createElement('span');
    name.className = 'cabinet-name';
    name.textContent = course.name;
    head.append(chip, name);
    card.appendChild(head);

    const bestTime = this.shelf(card, 'Best time');
    const bestDrift = this.shelf(card, 'Best drift');
    const banked = this.shelf(card, 'Style banked');

    const medals = document.createElement('div');
    medals.className = 'cabinet-medals';
    const cups = this.medal('trophy', GOLD, 'gold cup', 'cups');
    const trophies = this.medal('medal', BRONZE, 'medal', 'medals');
    medals.append(cups.span, trophies.span);
    card.appendChild(medals);

    this.cards.push({ index, card, name, bestTime, bestDrift, banked, cups, trophies });
    return card;
  }

  /// One line of a shelf: its name on the left and its figure on the right.
  shelf(card, label) {
    const row = document.createElement('div');
    row.className = 'cabinet-shelf';
    const name = document.createElement('span');
    name.className = 'cabinet-label';
    name.textContent = label;
    const value = document.createElement('span');
    value.className = 'cabinet-value';
    row.append(name, value);
    card.appendChild(row);
    return value;
  }

  /// One shelf of medals: its symbol in the ink of what it is — a gold cup
  /// for a championship or the bronze of a small trophy for a slip of the
  /// podium — and how many of them have been won, or that the shelf is bare.
  medal(icon, ink, one, many) {
    const span = document.createElement('span');
    span.className = 'cabinet-medal';
    const glyph = document.createElement('span');
    glyph.className = 'cabinet-medal-icon';
    glyph.style.backgroundImage = `url("${iconDataURI(icon, ink)}")`;
    const count = document.createElement('span');
    count.className = 'cabinet-medal-count';
    span.append(glyph, count);
    return { span, count, one, many };
  }

  /// Reads the device's records into the shelves and the signboard's tally:
  /// each course's best time, best drift score and style banked, and the
  /// medals won there; and across every course the cups, races and style
  /// points. A course never raced or never won on reads as an empty shelf.
  refresh() {
    let races = 0;
    let points = 0;
    for (const card of this.cards) {
      const courseIndex = card.index;
      const records = loadRecords(courseIndex);
      const style = loadStyleRecord(courseIndex);
      const medals = loadMedals(courseIndex);
      races += records.races;
      points += style.banked;

      card.bestTime.textContent = records.bestTime === null ? '—' : formatTime(records.bestTime);
      card.bestDrift.textContent = style.best > 0 ? formatScore(style.best) : '—';
      card.banked.textContent = `${formatScore(style.banked)} pts`;

      this.fillMedal(card.cups, medals.cups);
      this.fillMedal(card.trophies, medals.trophies);

      // A shelf with nothing on it reads dimmed, so the full ones stand out.
      const bare = records.bestTime === null
        && style.best === 0 && style.banked === 0
        && medals.cups === 0 && medals.trophies === 0;
      card.card.classList.toggle('is-empty', bare);
      const said = [
        card.name.textContent,
        records.bestTime === null ? 'no best time yet' : `best time ${formatTime(records.bestTime)}`,
        style.best > 0 ? `best drift ${formatScore(style.best)}` : 'no best drift yet',
        `style banked ${formatScore(style.banked)} points`,
        medals.cups > 0 ? `${medals.cups} ${medals.cups === 1 ? card.cups.one : card.cups.many}` : 'no cups yet',
        medals.trophies > 0 ? `${medals.trophies} ${card.trophies.many}` : 'no medals yet'
      ];
      card.card.setAttribute('aria-label', said.join(', '));
    }
    const cups = totalMedals().cups;
    this.tally.textContent = `${cups} ${cups === 1 ? 'cup' : 'cups'} · `
      + `${races} ${races === 1 ? 'race' : 'races'} · ${formatScore(points)} pts`;
  }

  /// Fills one shelf of medals: the count of them, or that the shelf is bare.
  fillMedal(medal, count) {
    medal.span.classList.toggle('is-empty', count === 0);
    medal.count.textContent = count === 0 ? `No ${medal.many}` : `× ${count}`;
    medal.span.setAttribute('aria-label', count === 0
      ? `No ${medal.many} yet`
      : `${count} ${count === 1 ? medal.one : medal.many}`);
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

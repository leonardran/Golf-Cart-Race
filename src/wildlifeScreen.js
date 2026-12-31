// The wildlife guide: a full-screen card the trophy cabinet opens beside Big
// Numbers. A clubhouse nature journal over the warm green baize: a wooden
// header reading "Wildlife Guide" with the style points wallet in a gold pill
// on its right, a row of course tabs — the picked course in gold and the rest
// in paper — and, under them, the picked course's page: its name and colours,
// the count of its creatures spotted so far, and a grid of creature cards,
// each with a small line silhouette of the creature, its name, and a green
// tick once it has been spotted or a dim dash until then. A course with no
// sightings yet shows a dimmed card reading "No sightings yet". The Back
// button sits bottom-left, Escape or the Back button leaves the guide, and
// every tab, card and button is thumb-sized for touch. Built from DOM like
// the rest of the HUD — Three has no hit-testing on objects, and a page is
// not a raycast.

import { courseList } from './course/layout.js';
import { WILDLIFE, loadSightings } from './wildlifeGuide.js';
import { loadWallet } from './shop.js';
import { formatScore } from './style.js';
import { registerIcons, iconDataURI } from './icons.js';

// The guide's own inks: the paper's for the way back and the silhouettes, the
// clubhouse's gold for the wallet, and a green for a creature spotted.
const INK = '#141b26';
const WIN = '#1f8a4c';

// The line silhouettes of the creatures, drawn in the journal's own ink:
// simple outlines a creature reads as at a glance on its card.
const SILHOUETTES = {
  ducks: '<path d="M3 19.5c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0"/>'
    + '<path d="M5.6 15.2c.5-2.5 2.8-4 5.6-4 2 0 3.4.7 4.4 2l2.4.7-2.3 1.1c-.8 1.9-2.9 3-5.5 3-2.8 0-4.9-1.1-4.6-2.8Z"/>'
    + '<path d="M15.8 12.8V9.6c0-1.3 1-2.4 2.4-2.4s2.3 1.1 2.3 2.4c0 1.1-.8 2-1.9 2.3"/>'
    + '<path d="M17.9 9.3h2.5"/>',
  geese: '<path d="M3.4 17.6c1.6-1.9 4.5-2.8 7.6-2.8 2.3 0 4 .6 5.2 1.7"/>'
    + '<path d="M14.4 15.2c-.3-3.5.2-6.7 2.1-8.5 1.2-1.1 2.7-.6 2.7.8 0 1.4-1.6 1.9-2.3 3-.7 1-.8 2.8-.6 4.6"/>'
    + '<path d="M18.1 7.6l2.6-.4"/>'
    + '<path d="M7.4 17.9v3.1M11 17.7v3.1"/>'
    + '<path d="M8.2 14.7c1.1-.9 2.9-1.3 4.9-.9"/>',
  sheep: '<path d="M5 13.4a2.6 2.6 0 0 1 .6-5.1 3.4 3.4 0 0 1 5.9-1.8 3.4 3.4 0 0 1 5.6 2 2.8 2.8 0 0 1-.5 5.5"/>'
    + '<path d="M5 14c0 1.4 1.1 2.5 2.5 2.5h6.4c1.4 0 2.5-1.1 2.5-2.5"/>'
    + '<path d="M18.9 11.4c1 0 1.8.8 1.8 1.9s-.8 1.9-1.8 1.9-1.8-.8-1.8-1.9.8-1.9 1.8-1.9Z"/>'
    + '<path d="M7.4 16.6v3.4M11 16.6v3.4M14.4 16.6v3.4"/>',
  butterflies: '<path d="M12 7v11"/>'
    + '<path d="M12 8.8C10.5 5.9 7.2 5.3 5.5 7.3c-1.6 1.8-.2 4.8 3.6 5.3-2.9.5-4.4 2.9-3.2 4.8 1.2 1.8 4 1.5 6.1-.7"/>'
    + '<path d="M12 8.8c1.5-2.9 4.8-3.5 6.5-1.5 1.6 1.8.2 4.8-3.6 5.3 2.9.5 4.4 2.9 3.2 4.8-1.2 1.8-4 1.5-6.1-.7"/>'
    + '<path d="M10.2 4.7 12 6.4l1.8-1.7"/>',
  buzzard: '<path d="M2.8 9.6c2.8-.6 6 .5 8.2 3.1L12 14.3l1-1.6c2.2-2.6 5.4-3.7 8.2-3.1"/>'
    + '<path d="M12 14.3c-.6 1.7-.6 3.2.2 4.4.3-1 .2-1.7-.2-1.9-.4-.2-.5.5-.2 1.4.6-1 .7-2.4.2-3.9Z"/>',
  birds: '<path d="M3 19.4c3.2 0 5.6-1 7.6-2.6"/>'
    + '<path d="M8.6 12.9c.6-2 2.4-3.4 4.6-3.4 1.6 0 2.8.6 3.6 1.5l1.9.5-1.8 1c-.7 1.6-2.4 2.7-4.6 2.7-2.2 0-3.9-1-3.7-2.3Z"/>'
    + '<circle cx="15.9" cy="8.2" r="2"/>'
    + '<path d="M17.9 8.2h2.2"/>'
    + '<path d="M10.6 14.6 8.8 18.8M13.4 14.4l1.2 3.6"/>',
  // A rabbit sat on its haunches: the rounded body, the head with its two
  // long ears up and the puff of a tail behind it.
  rabbits: '<path d="M5.2 17.8c-1.2-.6-2.2-1.9-2.2-3.5 0-2.6 2-4.6 4.8-4.6 2.2 0 4 1 4.9 2.6"/>'
    + '<path d="M5 18.2h8.8c1.6 0 2.8-1.1 2.8-2.7 0-1.4-.6-2.8-1.6-3.8"/>'
    + '<circle cx="16.6" cy="9.9" r="2.6"/>'
    + '<path d="M15.2 7.9c-.7-1.6-1-3.4-.7-4.7.3-1 1.6-1 1.8 0 .3 1.4.2 3.1-.2 4.5"/>'
    + '<path d="M17.4 7.5c.2-1.6.8-3.3 1.6-4.2.7-.8 1.8-.2 1.5.8-.4 1.4-1.1 2.9-1.9 4"/>'
    + '<circle cx="17.8" cy="9.6" r=".6"/>'
    + '<circle cx="3.9" cy="14.6" r="1.5"/>',
  // A heron stood at the water's edge: the hunched body, the long neck
  // curled back on itself, the dagger of a bill and the thin stilts.
  herons: '<path d="M4.4 11.6c1.2-2 3.6-3 6-2.6 2.2.4 3.6 1.8 4 3.6.3 1.4-.3 2.7-1.7 3.4-2 1-4.9.7-6.9-.5-1.5-.9-2.3-2.3-1.4-3.9Z"/>'
    + '<path d="M13.8 10.2c1.8-.3 2.4-1.9 1.6-3.2-.8-1.3-.5-2.9 1-3.4 1.4-.4 2.8.5 3.2 1.8"/>'
    + '<circle cx="18.6" cy="5.5" r="1.6"/>'
    + '<path d="M20.1 5.5 23 6.3 20.1 6.7"/>'
    + '<path d="M17.2 4.2c-.5-.8-.7-1.6-.5-2.4"/>'
    + '<path d="M9.6 15.6v3.6M12.6 15.4v3.8"/>'
    + '<path d="M8.2 19.3h2.6M11.2 19.3h2.6"/>'
    + '<path d="M7.4 12.8c1.6.7 3.6.7 5.4-.2"/>',
  // A pheasant in the long grass: the plump body, the small head on its
  // neck, the legs under it and the long tail sweeping away behind.
  pheasants: '<path d="M8.6 11.4c1.5-1.4 3.8-1.9 6-1.3 1.8.5 3 1.8 3.2 3.4.2 1.5-.6 2.8-2.1 3.4-1.9.7-4.4.4-6.2-.7-2-1.2-2.6-3.2-.9-4.8Z"/>'
    + '<path d="M7.6 11.6C5.4 11.8 3.4 13.4 1.8 16.4c2.4-.4 4.6-1.5 6.3-3.2"/>'
    + '<path d="M15.4 10.3c.7-1.2 1.6-2 2.7-2.3"/>'
    + '<circle cx="18.6" cy="7.6" r="1.5"/>'
    + '<path d="M19.9 7.8 22 8.4 19.9 8.9"/>'
    + '<path d="M11 15.8v3.5M13.4 15.5v3.8"/>'
    + '<path d="M9.8 19.3h2.4M12.2 19.3h2.4"/>'
    + '<path d="M10.6 12.8c1.4-.7 3.1-.8 4.6-.4"/>'
};

/// One creature's line silhouette as a data URI in the journal's ink.
function silhouette(id) {
  const paths = SILHOUETTES[id] ?? SILHOUETTES.birds;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" '
    + `stroke="${INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">`
    + `${paths}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export class WildlifeScreen {
  constructor() {
    this.courses = courseList();
    this.tabs = [];
    this.cards = [];
    this.picked = 0;

    registerIcons(['chevron-left'], document.documentElement, INK);

    this.element = document.createElement('div');
    this.element.className = 'wildlife-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Wildlife Guide');

    // The wooden signboard over the journal, with the wallet in its gold pill.
    const sign = document.createElement('div');
    sign.className = 'wildlife-sign';
    const title = document.createElement('span');
    title.className = 'wildlife-title';
    title.textContent = 'Wildlife Guide';
    this.wallet = document.createElement('span');
    this.wallet.className = 'wildlife-wallet';
    sign.append(title, this.wallet);

    // The course tabs: one for every course, in a single row that scrolls
    // across the panel when they do not all fit.
    this.tabList = document.createElement('div');
    this.tabList.className = 'wildlife-tabs';
    this.tabList.setAttribute('role', 'tablist');
    this.tabList.setAttribute('aria-label', 'Courses');
    this.courses.forEach((course, index) => {
      const tab = document.createElement('button');
      tab.className = 'wildlife-tab';
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.textContent = course.name;
      tab.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.pick(index);
      });
      this.tabs.push(tab);
      this.tabList.appendChild(tab);
    });

    // The picked course's page: its name and colours, its count of creatures
    // spotted, the dimmed card of a course with no sightings yet, and the
    // grid of creature cards.
    this.scroll = document.createElement('div');
    this.scroll.className = 'wildlife-scroll';
    this.page = document.createElement('div');
    this.page.className = 'wildlife-page';

    const head = document.createElement('div');
    head.className = 'wildlife-course';
    this.chip = document.createElement('span');
    this.chip.className = 'wildlife-chip';
    this.chipBand = document.createElement('span');
    this.chipBand.className = 'wildlife-chip-band';
    this.chip.appendChild(this.chipBand);
    this.courseName = document.createElement('span');
    this.courseName.className = 'wildlife-course-name';
    this.count = document.createElement('span');
    this.count.className = 'wildlife-count';
    head.append(this.chip, this.courseName, this.count);
    this.page.appendChild(head);

    this.empty = document.createElement('div');
    this.empty.className = 'wildlife-empty';
    this.empty.textContent = 'No sightings yet';
    this.page.appendChild(this.empty);

    this.grid = document.createElement('div');
    this.grid.className = 'wildlife-grid';
    for (const creature of WILDLIFE) {
      this.grid.appendChild(this.card(creature));
    }
    this.page.appendChild(this.grid);
    this.scroll.appendChild(this.page);

    // The way out, in the bottom-left corner.
    const foot = document.createElement('div');
    foot.className = 'wildlife-foot';
    this.back = document.createElement('button');
    this.back.className = 'wildlife-back';
    this.back.type = 'button';
    this.back.style.backgroundImage = 'var(--icon-chevron-left)';
    this.back.setAttribute('aria-label', 'Back');
    this.back.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.hide();
    });
    foot.appendChild(this.back);

    this.element.append(sign, this.tabList, this.scroll, foot);
    document.getElementById('hud').appendChild(this.element);
  }

  /// One creature's card: its line silhouette, its name, and the mark that
  /// reads as a green tick once it has been spotted or a dim dash until then.
  card(creature) {
    const card = document.createElement('div');
    card.className = 'wildlife-creature is-empty';

    const art = document.createElement('span');
    art.className = 'wildlife-art';
    art.style.backgroundImage = `url("${silhouette(creature.id)}")`;
    art.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.className = 'wildlife-creature-name';
    name.textContent = creature.name;

    const mark = document.createElement('span');
    mark.className = 'wildlife-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '—';

    card.append(art, name, mark);
    this.cards.push({ card, mark, creature });
    return card;
  }

  /// Paints the journal from the device: the wallet in the gold pill, the
  /// tabs with the picked one in gold, and the picked course's page with its
  /// spotted creatures ticked and the rest dimmed.
  refresh() {
    this.wallet.textContent = `${formatScore(loadWallet())} pts`;
    this.paintTabs();
    this.paintCourse();
  }

  /// Marks the picked tab in gold and the rest in paper.
  paintTabs() {
    this.tabs.forEach((tab, index) => {
      const picked = index === this.picked;
      tab.classList.toggle('is-picked', picked);
      tab.setAttribute('aria-selected', picked ? 'true' : 'false');
      tab.tabIndex = picked ? 0 : -1;
    });
  }

  /// Paints the picked course's page from its sightings: the course name and
  /// colours, the count of its creatures spotted, the dimmed card of a course
  /// with none yet, and every creature card ticked or dimmed to match.
  paintCourse() {
    const course = this.courses[this.picked];
    const spotted = loadSightings(this.picked);
    const count = spotted.length;

    this.chip.style.background = course.fairway;
    this.chipBand.style.background = course.ground;
    this.courseName.textContent = course.name;
    this.count.textContent = `${count} of ${WILDLIFE.length} spotted`;
    this.empty.hidden = count > 0;
    this.page.classList.toggle('is-empty', count === 0);

    const said = [course.name, `${count} of ${WILDLIFE.length} creatures spotted`];
    for (const { card, mark, creature } of this.cards) {
      const has = spotted.includes(creature.id);
      card.classList.toggle('is-empty', !has);
      mark.classList.toggle('is-spotted', has);
      mark.textContent = has ? '' : '—';
      mark.style.backgroundImage = has ? `url("${iconDataURI('check', WIN)}")` : 'none';
      card.setAttribute('aria-label', `${creature.name}, ${has ? 'spotted' : 'not spotted yet'}`);
      if (has) said.push(`${creature.name} spotted`);
    }
    this.page.setAttribute('aria-label', said.join(', '));
  }

  /// Steps the picked course across the tabs, wrapping round at either end.
  step(by) {
    const count = this.courses.length;
    if (count === 0) return;
    const next = ((this.picked + by) % count + count) % count;
    if (next === this.picked) return;
    this.picked = next;
    this.paintTabs();
    this.paintCourse();
    this.tabs[this.picked]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    this.scroll.scrollTop = 0;
  }

  /// Picks a course tab by its index on the journal.
  pick(index) {
    if (index < 0 || index >= this.courses.length || index === this.picked) return;
    this.picked = index;
    this.paintTabs();
    this.paintCourse();
    this.tabs[this.picked]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    this.scroll.scrollTop = 0;
  }

  show(courseIndex) {
    if (Number.isInteger(courseIndex) && courseIndex >= 0 && courseIndex < this.courses.length) {
      this.picked = courseIndex;
    }
    this.refresh();
    this.element.hidden = false;
    this.scroll.scrollTop = 0;
    this.tabs[this.picked]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  hide() {
    if (this.element.hidden) return;
    this.element.hidden = true;
  }

  get isOpen() {
    return !this.element.hidden;
  }

  dispose() {
    this.element.remove();
  }
}

// The records ledger: a full-screen card the start screen opens, beside the
// challenge board and the trophy cabinet. A wooden header reading "Records"
// carries the wallet in a gold pill on its right; under it a row of tabs —
// one for every course, the picked one in gold and the rest in paper — sits
// above the picked course's card: its name, its best time in large gold
// figures with the cart and driver it was set in, the fastest lap beside
// it, and a bar chart of every gate split of the last race against the best
// run, each bar green where it beat the best split and red where it trailed.
// A course never finished shows a dimmed card reading "No record yet", and a
// new best flashes a thin gold line beside the time. The ledger never
// changes the records it reads: they stay as they are kept. The Back button
// sits in the bottom-left corner, and Escape leaves the ledger as it does.
// Built from DOM like the rest of the HUD — Three has no hit-testing on
// objects, and a ledger is not a raycast.

import { courseList } from './course/layout.js';
import { CHECKPOINT_COUNT } from './course/checkpoints.js';
import { loadRecords, formatTime } from './records.js';
import { skinById } from './models/skins.js';
import { monkeyById } from './models/monkeys.js';
import { loadWallet } from './shop.js';
import { formatScore } from './style.js';
import { registerIcons } from './icons.js';

// The ledger's own ink: the paper's for the way back.
const INK = '#141b26';

export class LedgerScreen {
  constructor() {
    this.courses = courseList();
    this.tabs = [];
    this.picked = 0;

    registerIcons(['chevron-left'], document.documentElement, INK);

    this.element = document.createElement('div');
    this.element.className = 'ledger-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Records');

    // The wooden header over the ledger, with the wallet in its gold pill.
    const sign = document.createElement('div');
    sign.className = 'ledger-sign';
    const title = document.createElement('span');
    title.className = 'ledger-title';
    title.textContent = 'Records';
    this.wallet = document.createElement('span');
    this.wallet.className = 'ledger-wallet';
    sign.append(title, this.wallet);

    // The course tabs: one for every course, in a single row that scrolls
    // across the panel when they do not all fit.
    this.tabList = document.createElement('div');
    this.tabList.className = 'ledger-tabs';
    this.tabList.setAttribute('role', 'tablist');
    this.tabList.setAttribute('aria-label', 'Courses');
    this.courses.forEach((course, index) => {
      const tab = document.createElement('button');
      tab.className = 'ledger-tab';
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

    // The picked course's card: its name over the best time, the cart and
    // driver it was set in, the fastest lap and the gate chart, or a dimmed
    // "No record yet".
    this.scroll = document.createElement('div');
    this.scroll.className = 'ledger-scroll';
    this.card = document.createElement('div');
    this.card.className = 'ledger-card';

    const head = document.createElement('div');
    head.className = 'ledger-course';
    this.chip = document.createElement('span');
    this.chip.className = 'ledger-chip';
    this.chipBand = document.createElement('span');
    this.chipBand.className = 'ledger-chip-band';
    this.chip.appendChild(this.chipBand);
    this.name = document.createElement('span');
    this.name.className = 'ledger-course-name';
    head.append(this.chip, this.name);
    this.card.appendChild(head);

    // A course with no record yet: a dimmed line where the times would be.
    this.empty = document.createElement('div');
    this.empty.className = 'ledger-empty';
    this.empty.textContent = 'No record yet';
    this.card.appendChild(this.empty);

    this.body = document.createElement('div');
    this.body.className = 'ledger-body';

    // The best time in large gold figures, with the thin gold line beside
    // it that flashes when a new best was set, and the fastest lap beside.
    const top = document.createElement('div');
    top.className = 'ledger-top';
    const bestBlock = document.createElement('div');
    bestBlock.className = 'ledger-best-block';
    const bestLabel = document.createElement('span');
    bestLabel.className = 'ledger-label';
    bestLabel.textContent = 'Best time';
    const bestLine = document.createElement('div');
    bestLine.className = 'ledger-best-line';
    this.newLine = document.createElement('span');
    this.newLine.className = 'ledger-new';
    this.newLine.setAttribute('aria-hidden', 'true');
    this.best = document.createElement('span');
    this.best.className = 'ledger-best';
    bestLine.append(this.newLine, this.best);
    bestBlock.append(bestLabel, bestLine);

    const lapBlock = document.createElement('div');
    lapBlock.className = 'ledger-lap-block';
    const lapLabel = document.createElement('span');
    lapLabel.className = 'ledger-label';
    lapLabel.textContent = 'Fastest lap';
    this.lap = document.createElement('span');
    this.lap.className = 'ledger-lap';
    lapBlock.append(lapLabel, this.lap);
    top.append(bestBlock, lapBlock);

    // The cart and driver the best time was set in.
    const set = document.createElement('div');
    set.className = 'ledger-set';
    const setLabel = document.createElement('span');
    setLabel.className = 'ledger-label';
    setLabel.textContent = 'Set in';
    this.setChip = document.createElement('span');
    this.setChip.className = 'ledger-set-chip';
    this.setNames = document.createElement('span');
    this.setNames.className = 'ledger-set-names';
    set.append(setLabel, this.setChip, this.setNames);

    // The gate chart: every gate split of the last race against the best
    // run, green where it beat the best split and red where it trailed.
    this.chart = document.createElement('div');
    this.chart.className = 'ledger-chart';
    const chartHead = document.createElement('div');
    chartHead.className = 'ledger-chart-head';
    const chartTitle = document.createElement('span');
    chartTitle.className = 'ledger-chart-title';
    chartTitle.textContent = 'Gate splits against the best run';
    const key = document.createElement('span');
    key.className = 'ledger-chart-key';
    const beatKey = document.createElement('span');
    beatKey.className = 'ledger-key is-beat';
    beatKey.textContent = 'Beat';
    const trailKey = document.createElement('span');
    trailKey.className = 'ledger-key is-trail';
    trailKey.textContent = 'Trailed';
    key.append(beatKey, trailKey);
    chartHead.append(chartTitle, key);
    this.gates = document.createElement('div');
    this.gates.className = 'ledger-gates';
    this.chart.append(chartHead, this.gates);

    this.body.append(top, set, this.chart);
    this.card.appendChild(this.body);
    this.scroll.appendChild(this.card);

    // The way out, in the bottom-left corner.
    const foot = document.createElement('div');
    foot.className = 'ledger-foot';
    this.back = document.createElement('button');
    this.back.className = 'ledger-back';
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

  /// Paints the ledger from the device: the wallet in its gold pill, the
  /// tabs with the picked one in gold, and the picked course's card with
  /// its records — or the dimmed card of a course never finished.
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

  /// Paints the picked course's card from its record: the course name and
  /// colours, the best time in gold with the cart and driver it was set in,
  /// the fastest lap beside it and the gate chart — or "No record yet" on a
  /// course never finished.
  paintCourse() {
    const course = this.courses[this.picked];
    const records = loadRecords(this.picked);
    const best = records.bestTime;
    const has = best !== null;

    this.chip.style.background = course.fairway;
    this.chipBand.style.background = course.ground;
    this.name.textContent = course.name;
    this.card.classList.toggle('is-empty', !has);
    this.card.classList.toggle('is-new', has && records.newBest);
    this.empty.hidden = has;
    this.body.hidden = !has;

    if (!has) {
      this.card.setAttribute('aria-label', `${course.name}, no record yet`);
      return;
    }

    this.best.textContent = formatTime(best);
    this.lap.textContent = records.bestFastestLap !== null
      ? formatTime(records.bestFastestLap)
      : '—';
    const skin = records.bestSkinId ? skinById(records.bestSkinId) : null;
    const cart = skin ? skin.name : '—';
    const driver = records.bestMonkeyId ? monkeyById(records.bestMonkeyId).name : '—';
    this.setChip.hidden = !skin;
    this.setChip.style.background = skin ? skin.paint : 'transparent';
    this.setNames.textContent = `${cart} · ${driver}`;

    const charted = this.paintChart(records.bestSplits, records.lastSplits);
    const said = [
      course.name,
      `best time ${formatTime(best)}${records.newBest ? ', new best' : ''}`,
      `set in ${cart} with ${driver}`,
      records.bestFastestLap !== null
        ? `fastest lap ${formatTime(records.bestFastestLap)}`
        : 'no fastest lap',
      charted ? `gate splits over ${charted} gates` : 'no gate splits kept'
    ];
    this.card.setAttribute('aria-label', said.join(', '));
  }

  /// The gate chart: every gate split of the last race on the course
  /// against the best run's split at that gate — a green bar to the right
  /// where it beat the best split, a red bar to the left where it trailed.
  /// A record kept before the ledger has no last splits, so the best run is
  /// charted against itself. Returns how many gates were charted.
  paintChart(bestSplits, lastSplits) {
    this.gates.replaceChildren();
    if (!Array.isArray(bestSplits) || bestSplits.length === 0) {
      this.chart.hidden = true;
      return 0;
    }
    this.chart.hidden = false;
    const run = Array.isArray(lastSplits) && lastSplits.length >= bestSplits.length
      ? lastSplits
      : bestSplits;
    const count = Math.min(bestSplits.length, run.length);
    const rows = [];
    let widest = 0;
    for (let i = 0; i < count; i++) {
      const bestSeg = bestSplits[i] - (i > 0 ? bestSplits[i - 1] : 0);
      const runSeg = run[i] - (i > 0 ? run[i - 1] : 0);
      const delta = runSeg - bestSeg;
      widest = Math.max(widest, Math.abs(delta));
      rows.push({ i, delta });
    }
    for (const row of rows) {
      const gate = (row.i % CHECKPOINT_COUNT) + 1;
      const lap = Math.floor(row.i / CHECKPOINT_COUNT) + 1;
      const beat = row.delta <= 0;
      const gap = Math.abs(row.delta);
      const line = document.createElement('div');
      line.className = 'ledger-gate';
      line.setAttribute('role', 'img');
      const no = document.createElement('span');
      no.className = 'ledger-gate-no';
      no.textContent = lap > 1 ? `${lap}·${gate}` : `${gate}`;
      const track = document.createElement('div');
      track.className = 'ledger-gate-track';
      const bar = document.createElement('span');
      bar.className = `ledger-gate-bar ${beat ? 'is-beat' : 'is-trail'}`;
      const share = widest > 0.0001 ? Math.round((gap / widest) * 50) : 0;
      bar.style.width = `${Math.max(6, share)}%`;
      track.appendChild(bar);
      const where = lap > 1 ? `Lap ${lap}, gate ${gate}` : `Gate ${gate}`;
      const told = gap < 0.005
        ? 'matched the best split'
        : `${gap.toFixed(2)} seconds ${beat ? 'quicker' : 'slower'} than the best split`;
      line.setAttribute('aria-label', `${where}: ${told}`);
      line.append(no, track);
      this.gates.appendChild(line);
    }
    return count;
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
    this.tabs[this.picked]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.scroll.scrollTop = 0;
  }

  /// Picks a course tab by its index on the board.
  pick(index) {
    if (index < 0 || index >= this.courses.length || index === this.picked) return;
    this.picked = index;
    this.paintTabs();
    this.paintCourse();
    this.tabs[this.picked]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.scroll.scrollTop = 0;
  }

  show(courseIndex) {
    if (Number.isInteger(courseIndex) && courseIndex >= 0 && courseIndex < this.courses.length) {
      this.picked = courseIndex;
    }
    this.refresh();
    this.element.hidden = false;
    this.scroll.scrollTop = 0;
    this.tabs[this.picked]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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

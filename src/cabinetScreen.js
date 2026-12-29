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
import { loadKnockout } from './knockout.js';
import { loadPhotos, formatMargin } from './photos.js';
import { foundBallCount, totalBallsFound, BALL_COUNT } from './goldenBalls.js';
import { registerIcons, iconDataURI } from './icons.js';

// The cabinet's own ink: the paper's for the way back, the gold of a medal
// for a cup, and the bronze of a small trophy for a podium finish.
const INK = '#141b26';
const GOLD = '#b7791f';
const BRONZE = '#8a5a2a';

export class CabinetScreen {
  constructor({ onHall, onScorebook, onBigNumbers, onWildlife } = {}) {
    this.onHall = onHall;
    this.onScorebook = onScorebook;
    this.onBigNumbers = onBigNumbers;
    this.onWildlife = onWildlife;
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

    // The Club Shield plaque, on the cabinet beside the courses' cups: the
    // gold shield the club knockout on the pitch lifts with three wins in a
    // row, and how many have been won, kept on the device (see src/knockout.js).
    // A plaque with no shield yet reads dimmed and bare.
    this.shield = document.createElement('div');
    this.shield.className = 'cabinet-shield';
    const shieldIcon = document.createElement('span');
    shieldIcon.className = 'cabinet-shield-icon';
    shieldIcon.style.backgroundImage = `url("${iconDataURI('shield', GOLD)}")`;
    const shieldWords = document.createElement('span');
    shieldWords.className = 'cabinet-shield-words';
    const shieldTitle = document.createElement('span');
    shieldTitle.className = 'cabinet-shield-title';
    shieldTitle.textContent = 'Club Shield';
    const shieldLine = document.createElement('span');
    shieldLine.className = 'cabinet-shield-line';
    shieldLine.textContent = 'Three wins in a row in the club knockout on the pitch';
    shieldWords.append(shieldTitle, shieldLine);
    this.shieldCount = document.createElement('span');
    this.shieldCount.className = 'cabinet-shield-count';
    this.shield.append(shieldIcon, shieldWords, this.shieldCount);

    this.scroll.appendChild(this.shield);
    this.scroll.appendChild(this.grid);

    // The photo shelf: the closest finishes the player has been in, under
    // the courses' shelves and newest first (see src/photos.js).
    this.photos = document.createElement('div');
    this.photos.className = 'cabinet-photos';
    const photosHead = document.createElement('div');
    photosHead.className = 'cabinet-photos-head';
    const photosTitle = document.createElement('span');
    photosTitle.className = 'cabinet-photos-title';
    photosTitle.textContent = 'Photo shelf';
    this.photosTally = document.createElement('span');
    this.photosTally.className = 'cabinet-photos-tally';
    photosHead.append(photosTitle, this.photosTally);
    this.photoList = document.createElement('div');
    this.photoList.className = 'cabinet-photos-list';
    this.photos.append(photosHead, this.photoList);
    this.scroll.appendChild(this.photos);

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
    // The hall of champions opens from the cabinet beside its shelves: a pill
    // with a champion's gold shield on it, so it reads as the way into the
    // hall rather than another shelf. The cabinet stays up behind it.
    this.hallButton = document.createElement('button');
    this.hallButton.className = 'cabinet-hall';
    this.hallButton.type = 'button';
    this.hallButton.setAttribute('aria-label', 'Hall of Champions');
    const hallIcon = document.createElement('span');
    hallIcon.className = 'cabinet-hall-icon';
    hallIcon.style.backgroundImage = `url("${iconDataURI('shield', GOLD)}")`;
    const hallText = document.createElement('span');
    hallText.className = 'cabinet-hall-text';
    hallText.textContent = 'Hall of Champions';
    this.hallButton.append(hallIcon, hallText);
    this.hallButton.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.onHall?.();
    });
    foot.appendChild(this.hallButton);
    // The pitch knockout's scorebook opens from the cabinet beside the hall:
    // a pill with a match book on it, and the cabinet stays up behind it.
    this.scorebookButton = document.createElement('button');
    this.scorebookButton.className = 'cabinet-hall';
    this.scorebookButton.type = 'button';
    this.scorebookButton.setAttribute('aria-label', 'Scorebook');
    const bookIcon = document.createElement('span');
    bookIcon.className = 'cabinet-hall-icon';
    bookIcon.style.backgroundImage = `url("${iconDataURI('book-open', GOLD)}")`;
    const bookText = document.createElement('span');
    bookText.className = 'cabinet-hall-text';
    bookText.textContent = 'Scorebook';
    this.scorebookButton.append(bookIcon, bookText);
    this.scorebookButton.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.onScorebook?.();
    });
    foot.appendChild(this.scorebookButton);
    // The club's big numbers open from the cabinet beside the scorebook: a
    // pill with a brass gauge on it, and the cabinet stays up behind it.
    this.bigButton = document.createElement('button');
    this.bigButton.className = 'cabinet-hall';
    this.bigButton.type = 'button';
    this.bigButton.setAttribute('aria-label', 'Big Numbers');
    const gaugeIcon = document.createElement('span');
    gaugeIcon.className = 'cabinet-hall-icon';
    gaugeIcon.style.backgroundImage = `url("${iconDataURI('gauge', GOLD)}")`;
    const gaugeText = document.createElement('span');
    gaugeText.className = 'cabinet-hall-text';
    gaugeText.textContent = 'Big Numbers';
    this.bigButton.append(gaugeIcon, gaugeText);
    this.bigButton.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.onBigNumbers?.();
    });
    foot.appendChild(this.bigButton);
    // The wildlife guide opens from the cabinet beside the big numbers: a
    // pill with a pair of binoculars on it, and the cabinet stays up behind
    // it.
    this.wildlifeButton = document.createElement('button');
    this.wildlifeButton.className = 'cabinet-hall';
    this.wildlifeButton.type = 'button';
    this.wildlifeButton.setAttribute('aria-label', 'Wildlife Guide');
    const wildlifeIcon = document.createElement('span');
    wildlifeIcon.className = 'cabinet-hall-icon';
    wildlifeIcon.style.backgroundImage = `url("${iconDataURI('binoculars', GOLD)}")`;
    const wildlifeText = document.createElement('span');
    wildlifeText.className = 'cabinet-hall-text';
    wildlifeText.textContent = 'Wildlife Guide';
    this.wildlifeButton.append(wildlifeIcon, wildlifeText);
    this.wildlifeButton.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.onWildlife?.();
    });
    foot.appendChild(this.wildlifeButton);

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
    // The golden golf balls hidden around this course that have been found:
    // how many of its five, or a dash while none has been.
    const balls = this.shelf(card, 'Golden balls');

    const medals = document.createElement('div');
    medals.className = 'cabinet-medals';
    const cups = this.medal('trophy', GOLD, 'gold cup', 'cups');
    const trophies = this.medal('medal', BRONZE, 'medal', 'medals');
    medals.append(cups.span, trophies.span);
    card.appendChild(medals);

    this.cards.push({ index, card, name, bestTime, bestDrift, banked, balls, cups, trophies });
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
      const balls = foundBallCount(courseIndex);
      races += records.races;
      points += style.banked;

      card.bestTime.textContent = records.bestTime === null ? '—' : formatTime(records.bestTime);
      card.bestDrift.textContent = style.best > 0 ? formatScore(style.best) : '—';
      card.banked.textContent = `${formatScore(style.banked)} pts`;
      card.balls.textContent = balls === 0 ? '—' : `${balls} / ${BALL_COUNT}`;
      card.balls.classList.toggle('is-found', balls > 0);

      this.fillMedal(card.cups, medals.cups);
      this.fillMedal(card.trophies, medals.trophies);

      // A shelf with nothing on it reads dimmed, so the full ones stand out.
      const bare = records.bestTime === null
        && style.best === 0 && style.banked === 0 && balls === 0
        && medals.cups === 0 && medals.trophies === 0;
      card.card.classList.toggle('is-empty', bare);
      const said = [
        card.name.textContent,
        records.bestTime === null ? 'no best time yet' : `best time ${formatTime(records.bestTime)}`,
        style.best > 0 ? `best drift ${formatScore(style.best)}` : 'no best drift yet',
        `style banked ${formatScore(style.banked)} points`,
        balls > 0 ? `${balls} of ${BALL_COUNT} golden balls found` : 'no golden balls found yet',
        medals.cups > 0 ? `${medals.cups} ${medals.cups === 1 ? card.cups.one : card.cups.many}` : 'no cups yet',
        medals.trophies > 0 ? `${medals.trophies} ${card.trophies.many}` : 'no medals yet'
      ];
      card.card.setAttribute('aria-label', said.join(', '));
    }
    const cups = totalMedals().cups;
    const ballsFound = totalBallsFound();
    this.tally.textContent = `${cups} ${cups === 1 ? 'cup' : 'cups'} · `
      + `${races} ${races === 1 ? 'race' : 'races'} · ${formatScore(points)} pts · `
      + `${ballsFound} ${ballsFound === 1 ? 'ball' : 'balls'}`;

    // The Club Shield plaque: how many shields the club knockout has lifted.
    const shields = loadKnockout().shields;
    this.shield.classList.toggle('is-empty', shields === 0);
    this.shieldCount.textContent = shields === 0 ? 'No shields yet' : `× ${shields}`;
    this.shield.setAttribute('aria-label', shields === 0
      ? 'Club Shield: no shields yet'
      : `Club Shield: ${shields} ${shields === 1 ? 'shield' : 'shields'} won`);
    this.refreshPhotos();
  }

  /// Paints the photo shelf from the device: the closest finishes the
  /// player has been in, newest first, each with the two racers' colours,
  /// its margin and the course it was run on. A shelf never filled reads
  /// bare, as a course never raced does.
  refreshPhotos() {
    const photos = loadPhotos();
    this.photoList.replaceChildren();
    const bare = photos.length === 0;
    this.photos.classList.toggle('is-empty', bare);
    this.photosTally.textContent = bare
      ? 'No finishes yet'
      : `${photos.length} ${photos.length === 1 ? 'finish' : 'finishes'}`;
    if (bare) {
      const line = document.createElement('div');
      line.className = 'cabinet-photo-empty';
      line.textContent = 'Finish within half a second of a rival and the photo is kept here';
      this.photoList.appendChild(line);
      return;
    }
    for (const photo of photos) {
      const row = document.createElement('div');
      row.className = 'cabinet-photo';
      const dots = document.createElement('span');
      dots.className = 'cabinet-photo-dots';
      for (const racer of photo.racers) {
        const dot = document.createElement('span');
        dot.className = 'cabinet-photo-dot';
        dot.style.background = racer.color;
        dots.appendChild(dot);
      }
      const course = document.createElement('span');
      course.className = 'cabinet-photo-course';
      course.textContent = this.courses[photo.course]?.name ?? `Course ${photo.course + 1}`;
      const margin = document.createElement('span');
      margin.className = 'cabinet-photo-margin';
      margin.textContent = formatMargin(photo.margin);
      row.append(dots, course, margin);
      const said = photo.racers
        .map((racer) => `${racer.name} ${formatTime(racer.time)}`)
        .join(' and ');
      row.setAttribute('aria-label',
        `${formatMargin(photo.margin)} apart on ${course.textContent}: ${said}`);
      this.photoList.appendChild(row);
    }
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

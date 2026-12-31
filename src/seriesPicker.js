// The series screen: one race on the course the player picks, a
// championship over every course in turn, a time attack against the
// course's best line, a free drive to learn the course with no clock, a
// drift trial scored by the style points its run banks, or the pitch — the
// football mini game played with the carts. The last choice of the setup, so
// picking it starts the race. A free drive also picks the sky it runs under
// right here: the weather and the time of day stepped through beside the Free
// drive card, instead of the random roll every other series takes. Built from
// DOM like the rest of the HUD — a series is a card, not a raycast.

import { ChoiceScreen } from './choiceScreen.js';
import { courseName, cupCourseIndex } from './course/layout.js';
import { loadCup, setCupLaps, LAP_OPTIONS, CUP_RACES } from './cup.js';
import { loadKnockout, KNOCKOUT_ROUNDS } from './knockout.js';
import {
  WEATHER_CHOICES,
  TIME_CHOICES,
  WEATHER_NAMES,
  TIME_NAMES,
  weatherInfo
} from './environment.js';

const SERIES = ['single', 'cup', 'time', 'free', 'drift', 'pitch'];

export const SERIES_NAMES = {
  single: 'Single race',
  cup: 'Championship',
  time: 'Time attack',
  free: 'Free drive',
  drift: 'Drift trial',
  pitch: 'Pitch mini game'
};

export class SeriesPicker {
  constructor({ onPick, onNext, onBack, onLaps = null, onWeather = null, onTime = null }) {
    this.onPick = onPick;
    this.onNext = onNext;
    this.onLaps = onLaps;
    this.onWeather = onWeather;
    this.onTime = onTime;
    this.current = 'single';
    this.weather = WEATHER_CHOICES[0];
    this.time = TIME_CHOICES[0];
    this.cards = new Map();
    this.lapsButtons = new Map();

    // The lap choice under the grid: every race runs the course once, twice
    // or three times, whichever is picked, in every series.
    const lapsRow = document.createElement('div');
    lapsRow.className = 'laps-row';
    const lapsLabel = document.createElement('span');
    lapsLabel.className = 'laps-label';
    lapsLabel.textContent = 'Laps';
    lapsRow.appendChild(lapsLabel);
    for (const n of LAP_OPTIONS) {
      const button = document.createElement('button');
      button.className = 'laps-chip';
      button.type = 'button';
      button.textContent = String(n);
      button.setAttribute('aria-label', n === 1 ? '1 lap' : `${n} laps`);
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.pickLaps(n);
      });
      lapsRow.appendChild(button);
      this.lapsButtons.set(n, button);
    }
    this.lapsRow = lapsRow;

    // The free drive's sky, under the laps: the weather and the time of day
    // it runs under, each stepped through by a pair of thumb-sized buttons,
    // rather than taking the roll every other series runs under. The row
    // shows only while the Free drive card is the series in force.
    const skyRow = document.createElement('div');
    skyRow.className = 'sky-row';
    this.skyRow = skyRow;
    this.weatherStep = this.skyStepper('weather', 'weather', (delta) => this.stepSky('weather', delta));
    this.timeStep = this.skyStepper('time', 'time of day', (delta) => this.stepSky('time', delta));
    skyRow.append(this.weatherStep.wrap, this.timeStep.wrap);

    const extras = document.createElement('div');
    extras.className = 'series-extras';
    extras.append(lapsRow, skyRow);

    this.screen = new ChoiceScreen({
      title: 'Choose your series',
      hint: 'Tap a series to race at it',
      onBack,
      extra: extras
    });

    this.card('single', 'Single race');
    this.card('cup', 'Championship');
    this.card('time', 'Time attack');
    this.card('free', 'Free drive');
    this.card('drift', 'Drift trial');
    this.card('pitch', 'Pitch mini game');
    this.selectSky(this.weather, this.time);
  }

  card(key, name) {
    const button = document.createElement('button');
    button.className = 'choice-card';
    button.type = 'button';

    // The chip says which series it is before the words do: a single race
    // under the chequered flag, a championship in the cup's gold with its
    // ribbon along the bottom, a time attack in the ghost's pale blue with
    // the line it chases along the bottom, a free drive in an open sunset
    // with the road's own dashed line along the bottom, a drift trial on dark
    // tarmac under a smoking tyre, and the pitch in the mown green of its
    // halfway line with the football on the centre spot.
    const chip = document.createElement('span');
    chip.className = `choice-card-chip series-chip-${key}`;
    if (key === 'cup') {
      const ribbon = document.createElement('span');
      ribbon.className = 'series-cup-ribbon';
      chip.appendChild(ribbon);
    } else if (key === 'time') {
      const trail = document.createElement('span');
      trail.className = 'series-time-trail';
      chip.appendChild(trail);
    } else if (key === 'free') {
      const road = document.createElement('span');
      road.className = 'series-free-road';
      chip.appendChild(road);
    } else if (key === 'drift') {
      const tyre = document.createElement('span');
      tyre.className = 'series-drift-tyre';
      chip.appendChild(tyre);
    } else if (key === 'pitch') {
      const ball = document.createElement('span');
      ball.className = 'series-pitch-ball';
      chip.appendChild(ball);
    }

    const title = document.createElement('span');
    title.className = 'choice-card-name';
    title.textContent = name;

    const detail = document.createElement('span');
    detail.className = 'choice-card-kind';

    button.append(chip, title, detail);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.pick(key);
    });

    this.screen.grid.appendChild(button);
    this.cards.set(key, { button, detail });
  }

  /// The championship's own line under its name: where the cup stands, or
  /// what a fresh one is raced over.
  cupDetail() {
    const cup = loadCup();
    if (cup.race > 0 && cup.race < CUP_RACES) {
      return `Race ${cup.race + 1} of ${CUP_RACES} · ${courseName(cupCourseIndex(cup.race))}`;
    }
    if (cup.race >= CUP_RACES) return `All ${CUP_RACES} courses · new cup`;
    return `All ${CUP_RACES} courses · 4 points for the win`;
  }

  /// The pitch's own line under its name: the round of the club knockout the
  /// run stands at, and the rival that round puts up on the pitch.
  pitchDetail() {
    const run = loadKnockout();
    const round = KNOCKOUT_ROUNDS[run.round] ?? KNOCKOUT_ROUNDS[0];
    return `Club knockout · ${round.name} vs ${round.rival}`;
  }

  /// A card tapped: the series becomes the one the race is started in, and
  /// the setup goes on — the series is its last choice, so the race starts.
  pick(key) {
    this.onPick?.(key);
    this.screen.hide();
    this.onNext?.();
  }

  /// The arrow keys step through the series, applying each as it is
  /// reached.
  step(delta) {
    const index = SERIES.indexOf(this.current);
    this.onPick?.(SERIES[(index + delta + SERIES.length) % SERIES.length]);
  }

  /// A lap chip tapped: the laps every race runs become the one picked,
  /// kept on the device, and the row marks it.
  pickLaps(laps) {
    this.onLaps?.(laps);
    if (!this.onLaps) setCupLaps(laps);
    this.select(this.current);
  }

  /// One stepper of the free drive's sky: a button either side of the value
  /// to step it back or on a place, the value showing the word for what is
  /// picked and, for the weather, its own icon beside it.
  skyStepper(kind, name, onStep) {
    const wrap = document.createElement('div');
    wrap.className = `sky-step is-${kind}`;
    const prev = document.createElement('button');
    prev.className = 'sky-btn sky-prev';
    prev.type = 'button';
    prev.style.backgroundImage = 'var(--icon-chevron-left)';
    prev.setAttribute('aria-label', `Previous ${name}`);
    prev.addEventListener('click', (event) => {
      event.preventDefault();
      onStep(-1);
    });
    const value = document.createElement('span');
    value.className = 'sky-value';
    const icon = document.createElement('span');
    icon.className = 'sky-icon';
    const label = document.createElement('span');
    label.className = 'sky-name';
    value.append(icon, label);
    const next = document.createElement('button');
    next.className = 'sky-btn sky-next';
    next.type = 'button';
    next.style.backgroundImage = 'var(--icon-chevron-right)';
    next.setAttribute('aria-label', `Next ${name}`);
    next.addEventListener('click', (event) => {
      event.preventDefault();
      onStep(1);
    });
    wrap.append(prev, value, next);
    return { wrap, prev, next, icon, label };
  }

  /// Steps the weather or the time of day a free drive runs under by one
  /// place in its list, round the end to the start again.
  stepSky(kind, delta) {
    const choices = kind === 'weather' ? WEATHER_CHOICES : TIME_CHOICES;
    const current = kind === 'weather' ? this.weather : this.time;
    const index = Math.max(0, choices.indexOf(current));
    const next = choices[(index + delta + choices.length) % choices.length];
    if (kind === 'weather') this.onWeather?.(next);
    else this.onTime?.(next);
  }

  /// Marks the sky picked for a free drive: the weather's icon and word and
  /// the time of day beside the Free drive choice.
  selectSky(weather, time) {
    this.weather = WEATHER_CHOICES.includes(weather) ? weather : WEATHER_CHOICES[0];
    this.time = TIME_CHOICES.includes(time) ? time : TIME_CHOICES[0];
    const info = weatherInfo({ weather: this.weather, time: this.time });
    this.weatherStep.icon.style.backgroundImage = `var(--icon-${info.icon})`;
    this.weatherStep.label.textContent = WEATHER_NAMES[this.weather];
    this.timeStep.label.textContent = TIME_NAMES[this.time];
    this.weatherStep.wrap.setAttribute('role', 'group');
    this.weatherStep.wrap.setAttribute('aria-label', `Weather: ${WEATHER_NAMES[this.weather]}`);
    this.timeStep.wrap.setAttribute('aria-label', `Time of day: ${TIME_NAMES[this.time]}`);
  }

  /// Marks the series in force, without opening the screen.
  select(key) {
    this.current = key;
    const details = {
      single: 'One race on the course you pick',
      cup: this.cupDetail(),
      time: 'Your own best line · no rivals',
      free: 'Learn the course · no clock',
      drift: 'Style points only · no rivals, no clock',
      pitch: this.pitchDetail()
    };
    for (const [k, card] of this.cards) {
      const selected = k === key;
      card.button.classList.toggle('is-selected', selected);
      card.button.setAttribute('aria-pressed', String(selected));
      card.detail.textContent = details[k];
      card.button.setAttribute('aria-label', `${SERIES_NAMES[k]}: ${details[k]}`);
    }
    // A pitch match has no laps to run, so the lap chips are set aside while
    // the mini game is the series showing — every race keeps its own laps.
    this.lapsRow.style.display = key === 'pitch' ? 'none' : '';
    // The sky stepper belongs to the free drive alone: every other series
    // takes the random roll of the weather and the time of day.
    this.skyRow.style.display = key === 'free' ? '' : 'none';
    const laps = loadCup().laps;
    for (const [n, button] of this.lapsButtons) {
      const selected = n === laps;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
  }

  show(key) {
    this.select(key);
    this.screen.show();
  }

  hide() {
    this.screen.hide();
  }

  get isOpen() {
    return this.screen.isOpen;
  }

  dispose() {
    this.screen.dispose();
  }
}

// The first-race tutorial: a short guided run on Rolling Hills, taught as six
// small lessons — driving, drifting, boosting, a power-up, the horn and the
// gates — each one moving on by itself the moment the driver has done it.
// Whether the tutorial has been taken (or skipped) is kept on the device, so
// the start screen offers it on the first run only and can ask for it again
// after that (see src/scenes/StartScene.js and src/scenes/PlayScene.js).

import { iconDataURI } from './icons.js';
import { hasTouchScreen } from './controls.js';
import { loadDriftAlways } from './driftMode.js';

const STORAGE_KEY = 'golf-cart-race/tutorial-v1';

export const TUTORIAL_LESSON_COUNT = 6;

/// Whether the tutorial has been taken or skipped on this device already.
export function loadTutorialDone() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'done';
  } catch {
    return false;
  }
}

/// Remembers that the tutorial was taken or skipped, so it is offered only
/// once — or forgets it again when `done` is false.
export function saveTutorialDone(done = true) {
  try {
    if (done) localStorage.setItem(STORAGE_KEY, 'done');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Without storage the tutorial is simply offered again next time.
  }
}

/// The six lessons in the order they are taught, each naming the control the
/// driver actually has: a touch screen's stick and buttons, or the keys.
export function tutorialLessons(touch) {
  return [
    {
      title: 'Hit the gas',
      text: touch
        ? 'Hold the gas button to drive, and steer with the stick.'
        : 'Hold W or ↑ to drive, and steer with A / D or ← / →.'
    },
    {
      title: 'Drift a corner',
      text: loadDriftAlways()
        ? (touch
          ? 'Steer the stick hard at speed and the cart drifts round the corner.'
          : 'Steer hard at speed and the cart drifts round the corner.')
        : (touch
          ? 'Hold the Drift button while you steer at speed to slide round a corner.'
          : 'Hold F while you steer at speed to slide round a corner.')
    },
    {
      title: 'Boost',
      text: touch
        ? 'Hold Boost to burn the meter for a burst of speed.'
        : 'Hold Shift to burn the meter for a burst of speed.'
    },
    {
      title: 'Use a power-up',
      text: touch
        ? 'Tap the lightning power-up button to use the Turbo Can.'
        : 'Press E to use the Turbo Can.'
    },
    {
      title: 'Sound the horn',
      text: touch
        ? 'Tap the megaphone button to honk the horn.'
        : 'Press H to honk the horn.'
    },
    {
      title: 'Through the gates',
      text: 'Drive through the glowing gates in order — follow the lit banner.'
    }
  ];
}

/// The tutorial's card and the pointer that hovers over the cart. The card is
/// a paper slip in the top-left corner under the speed readout, naming the
/// lesson under way and holding the Skip button; the pointer is a gold
/// chevron bouncing over the cart, placed on the screen by the scene every
/// frame. Both live in #hud and take no taps of their own except Skip.
export class TutorialCard {
  constructor({ onSkip }) {
    this.onSkip = onSkip;
    this.shown = false;
    this.pointerShown = false;
    this.pointerX = -1;
    this.pointerY = -1;
    this.lessons = tutorialLessons(hasTouchScreen());

    const card = document.createElement('div');
    card.className = 'tutorial-card';
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');

    const top = document.createElement('div');
    top.className = 'tutorial-top';
    const badge = document.createElement('span');
    badge.className = 'tutorial-badge';
    badge.setAttribute('aria-hidden', 'true');
    const cap = iconDataURI('graduation-cap', '#141b26');
    if (cap) badge.style.backgroundImage = `url("${cap}")`;
    this.step = document.createElement('span');
    this.step.className = 'tutorial-step';
    this.skip = document.createElement('button');
    this.skip.type = 'button';
    this.skip.className = 'tutorial-skip';
    this.skip.textContent = 'Skip';
    this.skip.setAttribute('aria-label', 'Skip the tutorial');
    this.skip.addEventListener('click', (event) => {
      event.preventDefault();
      this.onSkip?.();
    });
    top.append(badge, this.step, this.skip);

    this.title = document.createElement('div');
    this.title.className = 'tutorial-title';
    this.text = document.createElement('div');
    this.text.className = 'tutorial-text';
    this.dots = document.createElement('div');
    this.dots.className = 'tutorial-dots';
    this.dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < TUTORIAL_LESSON_COUNT; i++) this.dots.appendChild(document.createElement('i'));

    card.append(top, this.title, this.text, this.dots);
    card.style.display = 'none';
    document.getElementById('hud').appendChild(card);
    this.card = card;

    const pointer = document.createElement('div');
    pointer.className = 'tutorial-pointer';
    pointer.setAttribute('aria-hidden', 'true');
    const arrow = document.createElement('span');
    arrow.className = 'tutorial-pointer-arrow';
    const chevron = iconDataURI('chevron-down', '#3a2600');
    if (chevron) arrow.style.backgroundImage = `url("${chevron}")`;
    pointer.appendChild(arrow);
    pointer.style.display = 'none';
    document.getElementById('hud').appendChild(pointer);
    this.pointer = pointer;
  }

  /// Shows or hides the card; hiding it takes the pointer down as well.
  setVisible(show) {
    if (show === this.shown) return;
    this.shown = show;
    this.card.style.display = show ? 'block' : 'none';
    if (!show) this.setPointer(0, 0, false);
  }

  /// Puts lesson `index` on the card with its own line for the gates passed,
  /// if the scene has one to show, and marks the lessons already done.
  setLesson(index, extra = '') {
    const lesson = this.lessons[index];
    if (!lesson) return;
    this.card.classList.remove('is-praise', 'is-complete');
    this.skip.textContent = 'Skip';
    this.skip.setAttribute('aria-label', 'Skip the tutorial');
    this.step.textContent = `Lesson ${index + 1} of ${TUTORIAL_LESSON_COUNT}${extra ? ` · ${extra}` : ''}`;
    this.title.textContent = lesson.title;
    this.text.textContent = lesson.text;
    for (let i = 0; i < this.dots.children.length; i++) {
      const dot = this.dots.children[i];
      dot.classList.toggle('is-done', i < index);
      dot.classList.toggle('is-now', i === index);
    }
  }

  /// The little celebration between two lessons, before the next comes up.
  showPraise() {
    this.card.classList.add('is-praise');
    this.title.textContent = 'Nice!';
    this.text.textContent = 'Next lesson coming up…';
    for (const dot of this.dots.children) {
      dot.classList.add('is-done');
      dot.classList.remove('is-now');
    }
  }

  /// The card the run ends on: every lesson done and the way back to the
  /// start screen on its way.
  showComplete() {
    this.card.classList.remove('is-praise');
    this.card.classList.add('is-complete');
    this.step.textContent = 'Tutorial complete';
    this.title.textContent = "You're ready to race!";
    this.text.textContent = 'The club is waiting — your first race is next.';
    this.skip.textContent = 'Done';
    this.skip.setAttribute('aria-label', 'Finish the tutorial');
    for (const dot of this.dots.children) {
      dot.classList.add('is-done');
      dot.classList.remove('is-now');
    }
    this.setPointer(0, 0, false);
  }

  /// Back to how the card starts, for a restart of the tutorial.
  reset() {
    this.card.classList.remove('is-praise', 'is-complete');
    this.skip.textContent = 'Skip';
    this.skip.setAttribute('aria-label', 'Skip the tutorial');
    this.setPointer(0, 0, false);
  }

  /// Moves the pointer to the point (x, y) on the panel in pixels, or takes
  /// it down when it is not to show. The arrow's bottom-centre is the point,
  /// so its chevron points straight down at what it marks.
  setPointer(x, y, visible) {
    if (!visible) {
      if (!this.pointerShown) return;
      this.pointerShown = false;
      this.pointer.style.display = 'none';
      return;
    }
    if (!this.pointerShown) {
      this.pointerShown = true;
      this.pointer.style.display = 'block';
    }
    const px = Math.round(x);
    const py = Math.round(y);
    if (px === this.pointerX && py === this.pointerY) return;
    this.pointerX = px;
    this.pointerY = py;
    this.pointer.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%)`;
  }

  dispose() {
    this.card.remove();
    this.pointer.remove();
  }
}

// The challenge board: a full-screen noticeboard card the start screen
// opens, beside the clubhouse and the trophy cabinet. A wooden header
// reading "Challenges" carries the wallet in a gold pill on its right, and
// under it the board's three challenges stand in a column on the warm green
// baize: each a card of its own with its badge, its goal in words, a bar
// filling as the race goes and a reward tag in gold — green, with a tick,
// once the challenge is done. A done challenge reads dimmed until a fresh
// one takes its place as the board is put away (see src/challenges.js).
// The Back button sits in the bottom-left corner, and Escape leaves the
// board as it does. Built from DOM like the rest of the HUD — Three has no
// hit-testing on objects, and a challenge on the board is not a raycast.

import { loadBoard, retireChallenges, challengeByKind, CHALLENGE_BADGES, BOARD_SIZE } from './challenges.js';
import { loadWallet } from './shop.js';
import { formatScore } from './style.js';
import { registerIcons } from './icons.js';

// The board's own ink: the paper's for the way back, the cream of chalk for
// the badges on the baize, and the green a done challenge turns.
const INK = '#141b26';
const BADGE_INK = '#f6f1e2';
const DONE_INK = '#0f3a1c';

export class ChallengeScreen {
  constructor() {
    this.cards = [];

    registerIcons(['chevron-left'], document.documentElement, INK);
    registerIcons(['check'], document.documentElement, DONE_INK);
    registerIcons(CHALLENGE_BADGES, document.documentElement, BADGE_INK);

    this.element = document.createElement('div');
    this.element.className = 'challenge-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Challenges');

    // The wooden header over the board, with the wallet in its gold pill.
    const sign = document.createElement('div');
    sign.className = 'challenge-sign';
    const title = document.createElement('span');
    title.className = 'challenge-title';
    title.textContent = 'Challenges';
    this.wallet = document.createElement('span');
    this.wallet.className = 'challenge-wallet';
    sign.append(title, this.wallet);

    // The board itself: three challenges in a column, each a card of its
    // own, scrolling when the panel is too short for the three.
    this.scroll = document.createElement('div');
    this.scroll.className = 'challenge-scroll';
    this.list = document.createElement('div');
    this.list.className = 'challenge-list';
    for (let i = 0; i < BOARD_SIZE; i++) this.list.appendChild(this.card());
    this.scroll.appendChild(this.list);

    // The way out, in the bottom-left corner.
    const foot = document.createElement('div');
    foot.className = 'challenge-foot';
    this.back = document.createElement('button');
    this.back.className = 'challenge-back';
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

  /// One challenge's card: its badge, its goal over a bar that fills as
  /// the race goes, and its reward tag at the end.
  card() {
    const card = document.createElement('div');
    card.className = 'challenge-card';

    const badge = document.createElement('span');
    badge.className = 'challenge-badge';

    const words = document.createElement('div');
    words.className = 'challenge-words';
    const goal = document.createElement('span');
    goal.className = 'challenge-goal';
    const bar = document.createElement('div');
    bar.className = 'challenge-bar';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    const fill = document.createElement('div');
    fill.className = 'challenge-fill';
    bar.appendChild(fill);
    words.append(goal, bar);

    const reward = document.createElement('span');
    reward.className = 'challenge-reward';

    card.append(badge, words, reward);
    this.cards.push({ card, badge, goal, bar, fill, reward });
    return card;
  }

  /// Paints the board from the device: the wallet in its gold pill, and
  /// every challenge — its badge, its goal in the player's words, its bar
  /// filled as far as the player has got, and its reward tag in gold, or
  /// green with a tick once it is done, the card dimmed behind it.
  refresh() {
    const board = loadBoard();
    this.wallet.textContent = `${formatScore(loadWallet())} pts`;
    board.slots.forEach((slot, i) => {
      const card = this.cards[i];
      if (!card) return;
      const challenge = challengeByKind(slot.kind);
      if (!challenge) return;
      const done = slot.done;
      const share = Math.round((slot.progress / challenge.target) * 100);
      card.card.classList.toggle('is-done', done);
      // A pitch challenge wears the football badge of its own: its card is
      // marked so the badge takes the mown green of the pitch.
      card.card.classList.toggle('is-pitch', Boolean(challenge.pitch));
      card.badge.style.backgroundImage = `var(--icon-${challenge.badge})`;
      card.goal.textContent = challenge.goal;
      card.bar.setAttribute('aria-valuemax', String(challenge.target));
      card.bar.setAttribute('aria-valuenow', String(slot.progress));
      card.bar.setAttribute('aria-valuetext', `${slot.progress} of ${challenge.target}`);
      card.fill.style.width = `${share}%`;
      card.reward.replaceChildren();
      if (done) {
        const tick = document.createElement('span');
        tick.className = 'challenge-tick';
        card.reward.append(tick);
      }
      card.reward.append(`+${formatScore(challenge.reward)} pts`);
      card.card.setAttribute('aria-label', done
        ? `${challenge.goal}, done, ${formatScore(challenge.reward)} points paid`
        : `${challenge.goal}, ${slot.progress} of ${challenge.target}, ${formatScore(challenge.reward)} points`);
    });
  }

  show() {
    this.refresh();
    this.element.hidden = false;
    this.scroll.scrollTop = 0;
  }

  hide() {
    if (this.element.hidden) return;
    this.element.hidden = true;
    // The challenges just done were seen green with their ticks: a fresh
    // one takes each of their places now the board is put away.
    retireChallenges();
  }

  get isOpen() {
    return !this.element.hidden;
  }

  dispose() {
    this.element.remove();
  }
}

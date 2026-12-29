// The pitch scorebook: a full-screen card the trophy cabinet opens beside
// the hall of champions. A clubhouse match book over the warm green baize:
// a wooden header reading "Scorebook" with the style points wallet in a gold
// pill on its right, and under it the tally of wins, goals and shields over
// a column of the last dozen knockout matches, newest first — each entry a
// round badge, the rival's cart in its own colour, the round played and who
// it was against, the score in clear figures, a green tick for a win or a
// red cross for a loss, and the gold Club Shield beside the match that
// lifted one. A book never written in shows a dimmed card reading "No
// matches yet". The Back button sits bottom-left, Escape or the Back button
// leaves the book, and every entry and button is thumb-sized for touch.
// Built from DOM like the rest of the HUD — Three has no hit-testing on
// objects, and an entry is not a raycast.

import { loadScorebook, scorebookTally } from './scorebook.js';
import { loadWallet } from './shop.js';
import { formatScore } from './style.js';
import { registerIcons, iconDataURI } from './icons.js';

// The book's own inks: the paper's for the way back, the clubhouse's gold
// for a shield, a green for a win and a red for a loss.
const INK = '#141b26';
const GOLD = '#b7791f';
const WIN = '#1f8a4c';
const LOSS = '#c0392b';

export class ScorebookScreen {
  constructor() {
    registerIcons(['chevron-left'], document.documentElement, INK);

    this.element = document.createElement('div');
    this.element.className = 'scorebook-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Scorebook');

    // The wooden signboard over the book, with the wallet in its gold pill.
    const sign = document.createElement('div');
    sign.className = 'scorebook-sign';
    const title = document.createElement('span');
    title.className = 'scorebook-title';
    title.textContent = 'Scorebook';
    this.wallet = document.createElement('span');
    this.wallet.className = 'scorebook-wallet';
    sign.append(title, this.wallet);

    // The tally under the sign: the wins, the goals and the shields across
    // the matches in the book, each on a chip of its own.
    this.tally = document.createElement('div');
    this.tally.className = 'scorebook-tally';
    this.wins = this.chip('check', WIN);
    this.goals = this.chip('goal', INK);
    this.shields = this.chip('shield', GOLD);
    this.tally.append(this.wins.span, this.goals.span, this.shields.span);

    // The book itself: a column of match entries, or the dimmed card that
    // says the club has not played yet.
    this.scroll = document.createElement('div');
    this.scroll.className = 'scorebook-scroll';
    this.list = document.createElement('div');
    this.list.className = 'scorebook-list';
    this.scroll.appendChild(this.list);

    // The way out, in the bottom-left corner.
    const foot = document.createElement('div');
    foot.className = 'scorebook-foot';
    this.back = document.createElement('button');
    this.back.className = 'scorebook-back';
    this.back.type = 'button';
    this.back.style.backgroundImage = 'var(--icon-chevron-left)';
    this.back.setAttribute('aria-label', 'Back');
    this.back.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.hide();
    });
    foot.appendChild(this.back);

    this.element.append(sign, this.tally, this.scroll, foot);
    document.getElementById('hud').appendChild(this.element);
  }

  /// One chip of the tally: its symbol in its own ink and the words beside
  /// it, kept as the text node is filled in on every refresh.
  chip(icon, ink) {
    const span = document.createElement('span');
    span.className = 'scorebook-chip';
    const glyph = document.createElement('span');
    glyph.className = 'scorebook-chip-icon';
    glyph.style.backgroundImage = `url("${iconDataURI(icon, ink)}")`;
    const text = document.createElement('span');
    text.className = 'scorebook-chip-text';
    span.append(glyph, text);
    return { span, text };
  }

  /// One match in the book: the round's badge, the rival's cart in its own
  /// paint, the round played and who against, the score, the tick or the
  /// cross, and the Club Shield when this was the match that lifted one.
  entry(match) {
    const row = document.createElement('div');
    row.className = 'scorebook-entry' + (match.won ? ' is-win' : ' is-loss');

    const badge = document.createElement('span');
    badge.className = 'scorebook-badge';
    badge.textContent = match.mark;

    // The rival's cart in its own paint: the paint on the body of the chip
    // with its wheels under it, as the hall paints a champion's cart.
    const cart = document.createElement('span');
    cart.className = 'scorebook-cart';
    cart.style.setProperty('--cart-paint', match.color);

    const words = document.createElement('span');
    words.className = 'scorebook-words';
    const round = document.createElement('span');
    round.className = 'scorebook-round';
    round.textContent = match.round;
    const rival = document.createElement('span');
    rival.className = 'scorebook-rival';
    rival.textContent = `vs ${match.rival}`;
    words.append(round, rival);

    const score = document.createElement('span');
    score.className = 'scorebook-score';
    score.textContent = `${match.goalsFor} – ${match.goalsAgainst}`;

    const result = document.createElement('span');
    result.className = 'scorebook-result';
    result.style.backgroundImage = `url("${iconDataURI(match.won ? 'check' : 'x', match.won ? WIN : LOSS)}")`;
    result.setAttribute('aria-hidden', 'true');

    // The shield sits beside the match that lifted it; a match that lifted
    // none keeps the column so every score lines up down the book.
    const shield = document.createElement('span');
    shield.className = 'scorebook-shield' + (match.shield ? '' : ' is-empty');
    if (match.shield) shield.style.backgroundImage = `url("${iconDataURI('shield', GOLD)}")`;

    row.append(badge, cart, words, score, result, shield);
    const outcome = match.won ? 'won' : 'lost';
    row.setAttribute('aria-label',
      `${match.round} against ${match.rival}: ${outcome} ${match.goalsFor} to ${match.goalsAgainst}`
      + (match.shield ? ', Club Shield lifted' : ''));
    return row;
  }

  /// Paints the book from the device: the wallet in the gold pill beside the
  /// title, the tally of wins, goals and shields, and a match entry for every
  /// knockout match in the book, newest first. A book with no matches reads
  /// as a dimmed card.
  refresh() {
    const matches = loadScorebook();
    const tally = scorebookTally(matches);
    this.wallet.textContent = `${formatScore(loadWallet())} pts`;
    this.wins.text.textContent = `${tally.wins} ${tally.wins === 1 ? 'win' : 'wins'}`;
    this.goals.text.textContent = `${tally.goals} ${tally.goals === 1 ? 'goal' : 'goals'}`;
    this.shields.text.textContent = `${tally.shields} ${tally.shields === 1 ? 'shield' : 'shields'}`;
    this.list.replaceChildren();
    const bare = matches.length === 0;
    this.scroll.classList.toggle('is-empty', bare);
    if (bare) {
      const empty = document.createElement('div');
      empty.className = 'scorebook-empty';
      empty.textContent = 'No matches yet';
      this.list.appendChild(empty);
      return;
    }
    for (const match of matches) this.list.appendChild(this.entry(match));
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

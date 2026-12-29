// The tuning garage: a full-screen card the clubhouse opens beside its shop.
// A workshop of steel and painted concrete: a wooden header reading "Garage"
// with the style points wallet in a gold pill on its right, and under it the
// player's cart turning slowly on a turntable over the workshop floor on the
// left, while on the right a column of three upgrade cards — Motor for top
// speed, Tyres for grip and drift and Springs for landings and bumps — each
// with its symbol, three gold pips showing the level reached, the cost of
// the next level in points and a thumb-sized Buy button that dims when the
// wallet cannot cover it. What is bought is kept on the device and carried
// into every race and the pitch (see src/garage.js). The Back button sits in
// the bottom-left corner, and Escape leaves the garage for the clubhouse as
// it does. Built from DOM like the rest of the HUD — Three has no hit-testing
// on objects, and an upgrade is a button, not a raycast.

import * as THREE from 'three';
import { GARAGE_TRACKS, GARAGE_MAX_LEVEL, loadGarage, buyUpgrade, garageTrack } from './garage.js';
import { loadWallet } from './shop.js';
import { formatScore } from './style.js';
import { skinById, loadSkinId } from './models/skins.js';
import { monkeyById, loadMonkeyId } from './models/monkeys.js';
import { ownedLiveryIds } from './models/liveries.js';
import { createGolfCart } from './models/golfCart.js';
import { createMonkey } from './models/monkey.js';
import { ShopPreview, previewCamera } from './shopPreview.js';
import { registerIcons } from './icons.js';
import { haptic } from './haptics.js';

// The garage's own ink: the paper's for the way back and the cream of the
// workshop for the upgrade symbols on their badges.
const INK = '#141b26';
const SYMBOL_INK = '#f6f1e2';

export class GarageScreen {
  constructor({ onBuy } = {}) {
    this.onBuy = onBuy;
    this.cards = [];
    this.focus = null;
    this.preview = null; // the live turntable, built the first time the garage opens

    registerIcons(['chevron-left'], document.documentElement, INK);

    this.element = document.createElement('div');
    this.element.className = 'garage-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Garage');

    // The upgrade symbols, published on the garage screen itself so they
    // never take the clubhouse shop's own symbols' colours.
    registerIcons(GARAGE_TRACKS.map((track) => track.icon), this.element, SYMBOL_INK);

    // The wooden header over the workshop, with the wallet in its gold pill.
    const sign = document.createElement('div');
    sign.className = 'garage-sign';
    const title = document.createElement('span');
    title.className = 'garage-title';
    title.textContent = 'Garage';
    this.wallet = document.createElement('span');
    this.wallet.className = 'garage-wallet';
    sign.append(title, this.wallet);

    // The workshop: the cart on its turntable over the painted concrete
    // floor on the left, the upgrade cards on the right.
    this.body = document.createElement('div');
    this.body.className = 'garage-body';

    this.stage = document.createElement('div');
    this.stage.className = 'garage-stage';
    const floor = document.createElement('div');
    floor.className = 'garage-floor';
    const turntable = document.createElement('div');
    turntable.className = 'garage-turntable';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'garage-canvas';
    this.canvas.setAttribute('aria-label', 'Tuning turntable');
    this.stage.append(floor, turntable, this.canvas);

    this.list = document.createElement('div');
    this.list.className = 'garage-list';
    for (const track of GARAGE_TRACKS) this.list.appendChild(this.card(track));

    this.body.append(this.stage, this.list);

    // The way out, in the bottom-left corner.
    const foot = document.createElement('div');
    foot.className = 'garage-foot';
    this.back = document.createElement('button');
    this.back.className = 'garage-back';
    this.back.type = 'button';
    this.back.style.backgroundImage = 'var(--icon-chevron-left)';
    this.back.setAttribute('aria-label', 'Back');
    this.back.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.hide();
    });
    foot.appendChild(this.back);

    this.element.append(sign, this.body, foot);
    document.getElementById('hud').appendChild(this.element);
  }

  /// One upgrade's card: its symbol on a badge, its name and what it does,
  /// three pips for the levels reached, the cost of the next level and the
  /// Buy button that buys it.
  card(track) {
    const card = document.createElement('div');
    card.className = 'garage-card';
    card.dataset.track = track.id;

    const badge = document.createElement('span');
    badge.className = 'garage-badge';
    const symbol = document.createElement('span');
    symbol.className = 'garage-symbol';
    symbol.style.backgroundImage = `var(--icon-${track.icon})`;
    badge.appendChild(symbol);

    const info = document.createElement('div');
    info.className = 'garage-info';
    const name = document.createElement('span');
    name.className = 'garage-name';
    name.textContent = track.name;
    const effect = document.createElement('span');
    effect.className = 'garage-effect';
    effect.textContent = track.effect;
    const pips = document.createElement('span');
    pips.className = 'garage-pips';
    pips.setAttribute('role', 'img');
    const pipEls = [];
    for (let i = 0; i < GARAGE_MAX_LEVEL; i++) {
      const pip = document.createElement('span');
      pip.className = 'garage-pip';
      pips.appendChild(pip);
      pipEls.push(pip);
    }
    info.append(name, effect, pips);

    const side = document.createElement('div');
    side.className = 'garage-side';
    const cost = document.createElement('span');
    cost.className = 'garage-cost';
    const buy = document.createElement('button');
    buy.className = 'garage-buy';
    buy.type = 'button';
    buy.textContent = 'Buy';
    buy.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.buy(track.id);
    });
    side.append(cost, buy);

    card.append(badge, info, side);
    this.cards.push({ track, card, pips, pipEls, cost, buy });
    return card;
  }

  /// Paints the garage from the device: the wallet in the gold pill, and
  /// every upgrade — its pips filled to the level reached, the cost of the
  /// next level in points, and the Buy button dimmed and unpressable while
  /// the wallet cannot cover it or the track is already at its top level.
  refresh() {
    const wallet = loadWallet();
    const levels = loadGarage();
    this.wallet.textContent = `${formatScore(wallet)} pts`;
    for (const entry of this.cards) {
      const { track, card, pips, pipEls, cost, buy } = entry;
      const level = levels[track.id];
      const next = level >= GARAGE_MAX_LEVEL ? null : track.costs[level];
      const short = next !== null && wallet < next;
      const maxed = next === null;

      pipEls.forEach((pip, i) => pip.classList.toggle('is-filled', i < level));
      pips.setAttribute('aria-label', `Level ${level} of ${GARAGE_MAX_LEVEL}`);
      card.classList.toggle('is-maxed', maxed);
      card.classList.toggle('is-short', short);
      cost.textContent = maxed ? 'Maxed' : `${formatScore(next)} pts`;
      cost.classList.toggle('is-maxed', maxed);
      buy.textContent = maxed ? 'Maxed' : 'Buy';
      buy.disabled = maxed || short;
      buy.setAttribute('aria-label', maxed
        ? `${track.name}, maxed`
        : short
          ? `Buy ${track.name}, needs ${formatScore(next - wallet)} more points`
          : `Buy ${track.name}, ${formatScore(next)} points`);
      const said = [
        track.name,
        track.effect,
        `level ${level} of ${GARAGE_MAX_LEVEL}`,
        maxed ? 'maxed' : `${formatScore(next)} points${short ? `, ${formatScore(next - wallet)} points to go` : ''}`
      ];
      card.setAttribute('aria-label', said.join(', '));
    }
  }

  /// Builds the live turntable the first time the garage opens: the cart the
  /// player drives, with their driver at the wheel, turning slowly on the
  /// turntable (see src/shopPreview.js).
  buildPreview() {
    if (this.preview) return;
    this.preview = new ShopPreview();
    const skin = skinById(loadSkinId());
    const group = new THREE.Group();
    const cart = createGolfCart(skin, ownedLiveryIds());
    (cart.parts ?? cart.group).add(createMonkey(monkeyById(loadMonkeyId())));
    group.add(cart.group);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.5, 28),
      new THREE.MeshBasicMaterial({
        color: 0x141a20,
        transparent: true,
        opacity: 0.24,
        depthWrite: false
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    group.add(shadow);

    this.preview.add(this.canvas, {
      model: group,
      camera: previewCamera({ fov: 30, distance: 7.4, height: 3.1, aim: 0.95 }),
      spin: 0.5
    });
  }

  show() {
    this.refresh();
    this.buildPreview();
    this.element.hidden = false;
    this.list.scrollTop = 0;
    this.focusOn(GARAGE_TRACKS[0].id);
    this.preview?.update(0);
  }

  hide() {
    if (this.element.hidden) return;
    this.element.hidden = true;
    this.focusOn(null);
  }

  get isOpen() {
    return !this.element.hidden;
  }

  /// Turns the turntable while the garage is open. Called every frame by the
  /// start screen behind it; nothing is drawn while it is shut.
  update(dt) {
    if (this.element.hidden) return;
    this.preview?.update(dt);
  }

  /// One upgrade bought: the points are spent from the wallet, the pips fill
  /// gold and the wallet dips at once, and the start screen is told so the
  /// wallet beside its button and the clubhouse behind agree.
  buy(trackId) {
    const track = garageTrack(trackId);
    if (!track) return false;
    const result = buyUpgrade(trackId);
    if (!result.ok) return false;
    haptic('luck');
    this.refresh();
    this.onBuy?.(track);
    return true;
  }

  /// Steps the keyboard's highlight over the three upgrades, round the ends,
  /// so every one can be read and bought.
  step(delta) {
    const count = this.cards.length;
    if (count === 0) return;
    const index = this.cards.findIndex((entry) => entry.track.id === this.focus);
    const from = index >= 0 ? index : delta > 0 ? -1 : 0;
    const next = this.cards[(((from + delta) % count) + count) % count];
    this.focusOn(next.track.id);
    haptic('tick');
  }

  /// Puts the highlight on one upgrade card, or takes it off every card.
  focusOn(id) {
    this.focus = id;
    for (const entry of this.cards) {
      const focused = entry.track.id === id;
      entry.card.classList.toggle('is-focused', focused);
      if (focused) entry.card.scrollIntoView({ block: 'nearest' });
    }
  }

  /// The Return key on the highlighted card: the next level is bought when
  /// the wallet can cover it, and a dimmed card simply does nothing.
  buyFocused() {
    if (this.focus) this.buy(this.focus);
  }

  dispose() {
    if (this.preview) {
      this.preview.dispose();
      this.preview = null;
    }
    this.element.remove();
  }
}

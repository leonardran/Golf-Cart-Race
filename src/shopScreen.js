// The clubhouse: the pro shop screen the start screen opens. A full-screen
// card drawn like a golf club's pro shop over a soft green backdrop — a
// wooden signboard headed "Clubhouse" with the wallet of style points in a
// gold pill on its right, and under it the shelves: a card per item, each
// with a live preview of the cart in its paint, the driver's cap or the
// horn's symbol, the item's name and a price tag that turns green with a
// tick once it is owned and gold with its price before. A card the wallet
// cannot cover yet is dimmed, unpressable and told how many points it
// still needs; a card it covers buys the item with a tap. The Back button
// sits in the bottom-left corner, and Escape leaves the shop as it does.
// Built from DOM like the rest of the HUD — Three has no hit-testing on
// objects, and an item on a shelf is a button, not a raycast.

import * as THREE from 'three';
import { SHOP_ITEMS, loadWallet, buyItem, ownsItem, missingPoints } from './shop.js';
import { formatScore } from './style.js';
import { registerIcons } from './icons.js';
import { haptic } from './haptics.js';
import { skinById } from './models/skins.js';
import { monkeyById } from './models/monkeys.js';
import { createGolfCart } from './models/golfCart.js';
import { createMonkey } from './models/monkey.js';
import { material, part } from './models/parts.js';
import { ShopPreview, previewCamera } from './shopPreview.js';

// The ink the shop's own symbols are drawn in: the paper's ink for the way
// back, the cap's royal blue for the horn's badge and the green of an owned
// item's tick.
const INK = '#141b26';
const HORN_INK = '#8a5a12';
const OWNED_INK = '#0f3a1c';

export class ShopScreen {
  constructor({ onBuy } = {}) {
    this.onBuy = onBuy;
    this.cards = new Map();
    this.focus = null;
    this.preview = null; // the live renderer, built the first time the shop opens

    registerIcons(['chevron-left', 'shopping-bag'], document.documentElement, INK);
    registerIcons(['megaphone'], document.documentElement, HORN_INK);
    registerIcons(['check'], document.documentElement, OWNED_INK);

    this.element = document.createElement('div');
    this.element.className = 'shop-screen';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Clubhouse');

    // The wooden signboard over the shelves, with the wallet in its gold pill.
    const sign = document.createElement('div');
    sign.className = 'shop-sign';
    const title = document.createElement('span');
    title.className = 'shop-title';
    title.textContent = 'Clubhouse';
    this.wallet = document.createElement('span');
    this.wallet.className = 'shop-wallet';
    sign.append(title, this.wallet);

    // The shelves: every item on a card of its own, in a grid of two on a
    // phone and three on a wide panel, scrolling when the rows do not fit.
    this.scroll = document.createElement('div');
    this.scroll.className = 'shop-scroll';
    this.grid = document.createElement('div');
    this.grid.className = 'shop-grid';
    for (const item of SHOP_ITEMS) this.grid.appendChild(this.card(item));
    this.scroll.appendChild(this.grid);

    // The way out, in the bottom-left corner.
    const foot = document.createElement('div');
    foot.className = 'shop-foot';
    this.back = document.createElement('button');
    this.back.className = 'shop-back';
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

  card(item) {
    const button = document.createElement('button');
    button.className = 'shop-card';
    button.type = 'button';

    // The preview: a canvas the live renderer draws the cart or the cap
    // into, or the horn's own symbol on its badge.
    const preview = document.createElement('span');
    preview.className = 'shop-preview';
    if (item.kind === 'horn') {
      const badge = document.createElement('span');
      badge.className = 'shop-horn';
      const symbol = document.createElement('span');
      symbol.className = 'shop-horn-symbol';
      badge.appendChild(symbol);
      preview.appendChild(badge);
    } else {
      const canvas = document.createElement('canvas');
      canvas.className = 'shop-canvas';
      preview.appendChild(canvas);
    }

    const name = document.createElement('span');
    name.className = 'shop-name';
    name.textContent = item.name;

    const price = document.createElement('span');
    price.className = 'shop-price';

    const missing = document.createElement('span');
    missing.className = 'shop-missing';

    button.append(preview, name, price, missing);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.buy(item.id);
    });

    this.cards.set(item.id, { item, button, price, missing });
    return button;
  }

  /// Paints the shelves from the shop on the device: the wallet in the gold
  /// pill, and every card's price tag — green with a tick once owned, gold
  /// with the points before, and a card the wallet cannot cover yet dimmed,
  /// unpressable and told how many points it still needs.
  refresh() {
    const wallet = loadWallet();
    this.wallet.textContent = `${formatScore(wallet)} pts`;
    for (const [id, card] of this.cards) {
      const { item, button, price, missing } = card;
      const owned = ownsItem(id);
      const short = missingPoints(item);
      const locked = !owned && short > 0;

      button.classList.toggle('is-owned', owned);
      button.classList.toggle('is-locked', locked);
      button.disabled = owned || locked;
      button.setAttribute('aria-label', owned
        ? `${item.name}, owned`
        : locked
          ? `${item.name}, ${formatScore(item.cost)} points, ${formatScore(short)} points to go`
          : `${item.name}, ${formatScore(item.cost)} points, buy`);

      price.classList.toggle('is-owned', owned);
      price.classList.toggle('is-gold', !owned);
      price.replaceChildren();
      if (owned) {
        const tick = document.createElement('span');
        tick.className = 'shop-tick';
        price.append(tick, 'Owned');
      } else {
        price.append(`${formatScore(item.cost)} pts`);
      }
      missing.textContent = locked ? `${formatScore(short)} pts to go` : '';
    }
  }

  /// Builds the live previews the first time the shop opens: one renderer
  /// and one WebGL context draw every cart and the cap into the cards'
  /// canvases (see src/shopPreview.js). A cart the shop sells is shown
  /// just as it is built for the course, with the driver it paints.
  buildPreviews() {
    if (this.preview) return;
    this.preview = new ShopPreview();
    for (const { item, button } of this.cards.values()) {
      const canvas = button.querySelector('.shop-canvas');
      if (!canvas) continue;
      if (item.kind === 'cart') {
        const skin = skinById(item.skinId);
        this.preview.add(canvas, {
          model: cartPreview(skin),
          camera: previewCamera({ fov: 30, distance: 6.6, height: 2.9, aim: 0.95 }),
          spin: 0.55
        });
      } else if (item.kind === 'cap') {
        const monkey = monkeyById(item.monkeyId);
        this.preview.add(canvas, {
          model: capPreview(monkey.cap),
          camera: previewCamera({ fov: 30, distance: 1.35, height: 0.62, aim: 0.08 }),
          spin: 1.1
        });
      }
    }
  }

  show() {
    this.refresh();
    this.buildPreviews();
    this.element.hidden = false;
    this.scroll.scrollTop = 0;
    this.focusOn(SHOP_ITEMS[0].id);
    this.preview?.update(0);
  }

  hide() {
    this.element.hidden = true;
    this.focusOn(null);
  }

  get isOpen() {
    return !this.element.hidden;
  }

  /// Turns the live previews on while the shop is open. Called every frame
  /// by the start screen behind it; nothing is drawn while it is shut.
  update(dt) {
    if (this.element.hidden) return;
    this.preview?.update(dt);
  }

  /// A card tapped: the item is bought out of the wallet if it can be, and
  /// the shelves are painted again from what is left, so the card turns
  /// green with its tick and the wallet reads what was spent. The start
  /// screen is told, so the wallet beside its button agrees.
  buy(id) {
    const item = SHOP_ITEMS.find((entry) => entry.id === id);
    if (!item || ownsItem(id)) return false;
    const result = buyItem(id);
    if (!result.ok) return false;
    haptic('luck');
    this.refresh();
    this.onBuy?.(item);
    return true;
  }

  /// Steps the keyboard's highlight over the shelves, round the ends, so
  /// every item can be read and a card the wallet covers bought. The card
  /// is brought into view, so a short panel shows which one it is on.
  step(delta) {
    const count = SHOP_ITEMS.length;
    const index = SHOP_ITEMS.findIndex((item) => item.id === this.focus);
    const next = SHOP_ITEMS[(index + delta + count) % count];
    this.focusOn(next.id);
    haptic('tick');
  }

  /// Puts the highlight on one card, or takes it off every card.
  focusOn(id) {
    this.focus = id;
    for (const [key, card] of this.cards) {
      const focused = key === id;
      card.button.classList.toggle('is-focused', focused);
      if (focused) card.button.scrollIntoView({ block: 'nearest' });
    }
  }

  /// The Return key on the highlighted card: the item is bought when the
  /// wallet can cover it, and a locked card simply does nothing.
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

/// The cart as it is previewed: the cart in the item's paint with the
/// driver it paints, over a soft shadow on the floor, so the card shows
/// exactly what is driven once bought.
function cartPreview(skin) {
  const group = new THREE.Group();
  const cart = createGolfCart(skin);
  cart.group.add(createMonkey(skin.monkey));
  group.add(cart.group);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.45, 28),
    new THREE.MeshBasicMaterial({
      color: 0x14261a,
      transparent: true,
      opacity: 0.2,
      depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);
  return group;
}

/// The cap as it is previewed: the same dome and brim the driver wears,
/// built from the same primitives (src/models/monkey.js), in its colour.
function capPreview(color) {
  const group = new THREE.Group();
  const mat = material(color, 0.5);
  part(group, new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat, [0, 0, 0], {
    scale: [1, 0.85, 1.05]
  });
  part(group, new THREE.BoxGeometry(0.36, 0.03, 0.2), mat, [0, 0.015, 0.24]);
  return group;
}

// The liveries the clubhouse's pro shop sells, painted on top of the paint
// and the livery every cart is already dressed in: racing stripes over the
// bonnet, the roof and the tailgate, a racing number on the roof and
// contrasting bands along the doors. Each carries the shop item it takes to
// wear it and the panels it dresses, and src/models/golfCart.js paints
// every one the player has bought onto the cart in every race, championship
// and free drive (see src/shop.js).
//
// The artwork is drawn into a canvas and wrapped in a texture, transparent
// outside what it paints, the way src/models/livery.js draws the livery
// each cart ships in.

import { isUnlocked } from '../shop.js';
import { sheet, asTexture } from './livery.js';

// The number on the roof: a single digit in a roundel, so a cart wears a
// racing number rather than a licence plate.
const ROOF_NUMBER = '7';

/// Racing stripes: two go-faster stripes of the accent, each edged in the
/// trim, running the length of the bonnet and the roof and on down the
/// tailgate. Drawn down the canvas's height, so the same texture runs front
/// to back over the flat panels and down the tailgate on its own.
function racingStripes(skin) {
  const { canvas, ctx } = sheet(1024, 384);
  for (const side of [-1, 1]) {
    const centre = canvas.width * (0.5 + side * 0.13);
    const bar = canvas.width * 0.14;
    const edge = canvas.width * 0.024;
    ctx.fillStyle = skin.trim;
    ctx.fillRect(centre - bar / 2 - edge, 0, bar + edge * 2, canvas.height);
    ctx.fillStyle = skin.accent;
    ctx.fillRect(centre - bar / 2, 0, bar, canvas.height);
  }
  return asTexture(canvas);
}

/// The roof number: the number in the trim on a roundel of light roof
/// paint, ringed in the trim, so the number stands out on any paint the
/// cart wears.
function roofNumber(skin) {
  const { canvas, ctx } = sheet(256, 256);
  const mid = canvas.width / 2;
  ctx.fillStyle = skin.trim;
  ctx.beginPath();
  ctx.arc(mid, mid, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skin.roof;
  ctx.beginPath();
  ctx.arc(mid, mid, 104, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skin.trim;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 156px "Helvetica Neue", Helvetica, Arial, sans-serif';
  ctx.fillText(ROOF_NUMBER, mid, mid + 8);
  return asTexture(canvas);
}

/// Contrasting door bands: two bands of the accent running the length of
/// the doors, each edged in the trim, with the paint left showing between
/// them.
function doorBands(skin) {
  const { canvas, ctx } = sheet(1024, 256);
  const band = canvas.height * 0.22;
  for (const centre of [0.31, 0.69]) {
    const y = canvas.height * centre;
    ctx.fillStyle = skin.trim;
    ctx.fillRect(0, y - band / 2 - canvas.height * 0.035, canvas.width, band + canvas.height * 0.07);
    ctx.fillStyle = skin.accent;
    ctx.fillRect(0, y - band / 2, canvas.width, band);
  }
  return asTexture(canvas);
}

// The shelves' liveries, in the order the shop sells them. `panels` names
// what each one dresses in the cart's own space (see addLivery in
// src/models/golfCart.js): the roof is the bonnet's when the cart has none.
export const LIVERIES = [
  {
    id: 'stripes',
    name: 'Racing Stripes',
    unlock: 'livery-stripes',
    panels: ['hood', 'roof', 'rear'],
    draw: racingStripes
  },
  {
    id: 'number',
    name: 'Roof Number',
    unlock: 'livery-number',
    panels: ['roof'],
    draw: roofNumber
  },
  {
    id: 'doors',
    name: 'Door Bands',
    unlock: 'livery-doors',
    panels: ['side'],
    draw: doorBands
  }
];

/// The livery a shop item sells, or undefined for an unknown one.
export function liveryById(id) {
  return LIVERIES.find((livery) => livery.id === id);
}

/// The liveries the player has bought, in the shelves' order: what
/// src/models/golfCart.js paints onto the cart in every race.
export function ownedLiveryIds() {
  return LIVERIES.filter((livery) => isUnlocked(livery.unlock)).map((livery) => livery.id);
}

// The paintwork that cannot be a flat colour: logos, go-faster stripes, checks
// and hazard bands. Each is drawn into a canvas and wrapped in a texture,
// because the project ships no image files and a cart still has to wear its
// sponsor's badge. The canvas is transparent outside the paint, so the same
// texture can sit on a roof, a door panel or a tailgate.

import * as THREE from 'three';

const EUROCLIX_ORANGE = '#f7941e';
const EUROCLIX_NAVY = '#211a5b';

/// A blank sheet of paintwork to draw a livery on: its canvas and its 2D
/// context, the canvas transparent outside what is painted.
export function sheet(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

/// The texture a drawn sheet is wrapped in, in sRGB like the paint of the
/// panels it sits on.
export function asTexture(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  // Without this the canvas is read as linear and every colour renders washed
  // out beside the sRGB paint of the panels around it.
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/// The EuroClix lockup: "Euro" in navy, "Clix" in white on an orange plate,
/// both on the white card the brand is shown on.
function euroClix() {
  const { canvas, ctx } = sheet(1024, 384);
  const midY = canvas.height / 2;
  ctx.textBaseline = 'middle';
  ctx.font = '700 158px "Helvetica Neue", Helvetica, Arial, sans-serif';

  const euroWidth = ctx.measureText('Euro').width;
  const clixWidth = ctx.measureText('Clix').width;
  const gap = 10;
  const padX = 44;
  const plateWidth = clixWidth + padX * 2;
  const total = euroWidth + gap + plateWidth;
  const left = (canvas.width - total) / 2;

  ctx.fillStyle = '#fffdf7';
  roundRect(ctx, left - 40, midY - 128, total + 80, 256, 46);
  ctx.fill();

  ctx.fillStyle = EUROCLIX_NAVY;
  ctx.fillText('Euro', left, midY + 2);

  ctx.fillStyle = EUROCLIX_ORANGE;
  roundRect(ctx, left + euroWidth + gap, midY - 92, plateWidth, 184, 32);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.fillText('Clix', left + euroWidth + gap + padX, midY + 2);

  return asTexture(canvas);
}

/// A wide bar with a thin edge line under it, tilted a few degrees so it reads
/// as speed rather than as a painted stripe.
function stripes(main, edge) {
  const { canvas, ctx } = sheet(1024, 320);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(-0.05);
  ctx.fillStyle = main;
  ctx.fillRect(-520, -74, 1040, 82);
  ctx.fillStyle = edge;
  ctx.fillRect(-520, 30, 1040, 26);
  ctx.restore();
  return asTexture(canvas);
}

function checks(light, dark) {
  const { canvas, ctx } = sheet(1024, 256);
  const cell = 64;
  for (let row = 0; row < canvas.height / cell; row += 1) {
    for (let col = 0; col < canvas.width / cell; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? light : dark;
      ctx.fillRect(col * cell, row * cell, cell, cell);
    }
  }
  return asTexture(canvas);
}

function hazard(light, dark) {
  const { canvas, ctx } = sheet(1024, 192);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = dark;
  for (let x = -240; x < canvas.width + 240; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, canvas.height);
    ctx.lineTo(x + 48, canvas.height);
    ctx.lineTo(x + 240, 0);
    ctx.lineTo(x + 192, 0);
    ctx.closePath();
    ctx.fill();
  }
  return asTexture(canvas);
}

/// The name a trade's cart carries: the word in white block capitals,
/// outlined in the dark, so the side of a rescue cart reads at a glance from
/// across the fairway. A long name is shrunk to fit the plate.
function nameplate(text) {
  const { canvas, ctx } = sheet(1024, 256);
  const midY = canvas.height / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = 150;
  const widest = canvas.width - 90;
  ctx.font = `800 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  const width = ctx.measureText(text).width;
  if (width > widest) {
    size = Math.floor((size * widest) / width);
    ctx.font = `800 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  }
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(20, 24, 32, 0.8)';
  ctx.strokeText(text, canvas.width / 2, midY + 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, canvas.width / 2, midY + 4);
  return asTexture(canvas);
}

/// The shield outline both of the Club Champion's shields are drawn from:
/// square shoulders, the sides falling away in a curve to a point.
function shieldPath(ctx, cx, cy, width, height) {
  const left = cx - width / 2;
  const right = cx + width / 2;
  const top = cy - height / 2;
  const shoulder = cy + height * 0.06;
  ctx.beginPath();
  ctx.moveTo(left, top + height * 0.1);
  ctx.quadraticCurveTo(cx, top - height * 0.03, right, top + height * 0.1);
  ctx.lineTo(right, shoulder);
  ctx.bezierCurveTo(right, cy + height * 0.3, cx + width * 0.27, cy + height * 0.43, cx, cy + height / 2);
  ctx.bezierCurveTo(cx - width * 0.27, cy + height * 0.43, left, cy + height * 0.3, left, shoulder);
  ctx.closePath();
}

/// The Club Champion's crest: a gold shield with the club's flag flying on a
/// deep green field, carried between gold bands that run the length of the
/// panel either side of it — so the paint wears the club's gold shield on its
/// doors, tailgate, bonnet and roof, and a gold line along its flanks.
function clubShield() {
  const { canvas, ctx } = sheet(1024, 512);
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;

  // The gold bands along the panels either side of the shield.
  const gold = ctx.createLinearGradient(0, cy - 36, 0, cy + 34);
  gold.addColorStop(0, '#ffe9a0');
  gold.addColorStop(0.5, '#e6b53a');
  gold.addColorStop(1, '#a8751b');
  ctx.fillStyle = gold;
  const gap = 176; // the room the shield keeps clear of the bands
  ctx.fillRect(0, cy - 30, cx - gap, 18);
  ctx.fillRect(cx + gap, cy - 30, canvas.width - cx - gap, 18);
  ctx.fillRect(0, cy + 20, cx - gap, 9);
  ctx.fillRect(cx + gap, cy + 20, canvas.width - cx - gap, 9);

  // The shield: a gold crest with a darker edge, its field in the club's
  // deep green and the club's flag and ball on it in gold.
  const width = 264;
  const height = 336;
  shieldPath(ctx, cx, cy, width, height);
  const field = ctx.createLinearGradient(0, cy - height / 2, 0, cy + height / 2);
  field.addColorStop(0, '#ffe9a0');
  field.addColorStop(0.45, '#e9b93f');
  field.addColorStop(1, '#a8751b');
  ctx.fillStyle = field;
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#5e4210';
  ctx.stroke();

  shieldPath(ctx, cx, cy + 6, width - 76, height - 86);
  ctx.fillStyle = '#14532d';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#8a5f16';
  ctx.stroke();

  // The club's flag: a gold pole, its pennant flying, and a ball beside it.
  ctx.fillStyle = '#f2c14e';
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy + 74);
  ctx.lineTo(cx - 16, cy - 54);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy - 54);
  ctx.lineTo(cx + 58, cy - 30);
  ctx.lineTo(cx - 16, cy - 8);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 32, cy + 62, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'butt';

  return asTexture(canvas);
}

/// The texture a skin's livery is drawn from, or null for plain paint.
export function liveryTexture(name, skin) {
  switch (name) {
    case 'euroclix':
      return euroClix();
    case 'shield':
      return clubShield();
    case 'stripe':
      return stripes(skin.accent, skin.trim);
    case 'checker':
      return checks('#f4f6fa', skin.trim);
    case 'hazard':
      return hazard(skin.accent, skin.trim);
    case 'label':
      return nameplate(skin.label ?? '');
    default:
      return null;
  }
}

// The paintwork that cannot be a flat colour: logos, go-faster stripes, checks
// and hazard bands. Each is drawn into a canvas and wrapped in a texture,
// because the project ships no image files and a cart still has to wear its
// sponsor's badge. The canvas is transparent outside the paint, so the same
// texture can sit on a roof, a door panel or a tailgate.

import * as THREE from 'three';

const EUROCLIX_ORANGE = '#f7941e';
const EUROCLIX_NAVY = '#211a5b';

function sheet(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

function asTexture(canvas) {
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

/// The texture a skin's livery is drawn from, or null for plain paint.
export function liveryTexture(name, skin) {
  switch (name) {
    case 'euroclix':
      return euroClix();
    case 'stripe':
      return stripes(skin.accent, skin.trim);
    case 'checker':
      return checks('#f4f6fa', skin.trim);
    case 'hazard':
      return hazard(skin.accent, skin.trim);
    default:
      return null;
  }
}

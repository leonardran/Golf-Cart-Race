// Luck blocks: floating gold "?" cubes along the course. Drive into one and
// it pops, rolls a power-up and hands it to the driver to spend when they
// like (key E, or the power-up button). The block goes dull and comes back
// after a while, so a lap can be lucky more than once.

import * as THREE from 'three';
import { part } from './models/parts.js';

export const LUCK_HIT_RADIUS = 2.1;    // the cart is in the block within this many metres
export const LUCK_RESPAWN_TIME = 18;   // seconds before a popped block is lucky again

/// The power-ups a block can hand out. `weight` is its share of the roll.
export const POWERUPS = [
  { id: 'turbo', name: 'Turbo Can', icon: 'zap', color: '#ff9f1c', weight: 30, hint: 'burst of speed' },
  { id: 'cell', name: 'Power Cell', icon: 'battery-charging', color: '#22c55e', weight: 25, hint: 'boost meter filled' },
  { id: 'magnet', name: 'Magnet', icon: 'magnet', color: '#f472b6', weight: 25, hint: 'grabs batteries from afar' },
  { id: 'hop', name: 'Super Hop', icon: 'rocket', color: '#60a5fa', weight: 20, hint: 'hop high, land fast' },
  { id: 'chill', name: 'Chill Cone', icon: 'snowflake', color: '#7dd3fc', weight: 20, hint: 'freezes the rivals' },
  { id: 'smoke', name: 'Smoke Puff', icon: 'cloud', color: '#cbd5e1', weight: 18, hint: 'smokes the rivals' }
];

const TOTAL_WEIGHT = POWERUPS.reduce((sum, p) => sum + p.weight, 0);

/// Rolls one power-up, weighted, so turbos are a little commoner than hops.
export function rollPowerup() {
  let roll = Math.random() * TOTAL_WEIGHT;
  for (const powerup of POWERUPS) {
    roll -= powerup.weight;
    if (roll <= 0) return powerup;
  }
  return POWERUPS[0];
}

// Where the blocks hover: path sample index, and metres to one side of the
// path's centre line (kept inside the track, so driving the line clips them).
const BLOCK_SPOTS = [
  [45, -2.4], [115, 2.4], [175, -2.2], [255, 2.6],
  [335, -2.4], [410, 2.2], [475, -2.6], [540, 2.4]
];

/// A gold cube with a big "?" on every face, drawn on a canvas.
function blockTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, '#ffd23f');
  gradient.addColorStop(1, '#f39c12');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#8a5a00';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  // Corner rivets.
  ctx.fillStyle = '#a86e00';
  for (const [x, y] of [[34, 34], [size - 34, 34], [34, size - 34], [size - 34, size - 34]]) {
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.font = 'bold 150px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#8a5a00';
  ctx.strokeText('?', size / 2, size / 2 + 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('?', size / 2, size / 2 + 8);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/// All the luck blocks on a course. Each block: { x, z, y, item, cube, mat,
/// ringMat, phase, hit, timer, pop }. `strike(block)` pops one and returns
/// the power-up it rolled.
export function createLuckBlocks(layout) {
  const group = new THREE.Group();
  const blocks = [];
  const texture = blockTexture();

  const count = layout.count ?? layout.points.length;

  for (const [rawIndex, offset] of BLOCK_SPOTS) {
    const index = rawIndex % count;
    const p = layout.points[index];
    const n = layout.normals[index];
    let x = p.x + n.x * offset;
    let z = p.z + n.z * offset;
    // Keep clear of the hazards: the other side of the path is as good.
    if (layout.hazards.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 2.5)) {
      x = p.x - n.x * offset;
      z = p.z - n.z * offset;
    }
    const y = layout.heightAt(x, z);

    const mat = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.45 });
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#d8b23a',
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });

    const item = new THREE.Group();
    item.position.set(x, y + 1.35, z);
    const cube = part(item, new THREE.BoxGeometry(1.1, 1.1, 1.1), mat, [0, 0, 0]);

    // A painted ring on the grass under the block, so the spot reads from a
    // distance without anything glowing.
    part(item, new THREE.TorusGeometry(1.3, 0.05, 8, 36), ringMat, [0, -1.29, 0], {
      rotation: [-Math.PI / 2, 0, 0]
    });

    group.add(item);
    blocks.push({
      x,
      z,
      y,
      item,
      cube,
      mat,
      ringMat,
      phase: blocks.length * 1.9,
      hit: false,
      timer: 0,
      pop: 0
    });
  }

  function restore(block) {
    block.hit = false;
    block.timer = 0;
    block.pop = 0;
    block.mat.color.set('#ffffff');
    block.ringMat.opacity = 0.45;
    block.item.scale.setScalar(1);
  }

  let time = 0;
  return {
    group,
    blocks,

    /// Pops a block: it goes dull while it recovers, and the rolled
    /// power-up comes back.
    strike(block) {
      block.hit = true;
      block.timer = LUCK_RESPAWN_TIME;
      block.pop = 1;
      block.mat.color.set('#6b7280');
      return rollPowerup();
    },

    update(dt) {
      time += dt;
      for (const block of blocks) {
        if (block.hit) {
          block.timer -= dt;
          if (block.timer <= 0) restore(block);
        }
        // The pop: a quick swell as the block is struck, then stillness.
        if (block.pop > 0) {
          block.pop = Math.max(0, block.pop - dt * 3);
          block.item.scale.setScalar(1 + 0.3 * block.pop);
        }
        const bob = block.hit ? 0.04 : 0.16;
        block.item.position.y = block.y + 1.35 + bob * Math.sin(time * 2.2 + block.phase);
        block.cube.rotation.y += dt * (block.hit ? 0 : 0.8);
      }
    },

    reset() {
      for (const block of blocks) restore(block);
    }
  };
}

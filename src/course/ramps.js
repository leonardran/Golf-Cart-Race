// The wooden kicker ramps: a wide one on a long straight of the cart path
// and a narrower one on the shortcut, each a pair of wooden ramps with white
// painted edges. A ramp lifts the ground under the cart as it drives up the
// boards, and its lip is where the cart leaves them — the race reads the
// lift every frame, throws the cart into a long jump from the lip and judges
// the trick and the landing (src/scenes/PlayScene.js).
//
// The boards are built from the layout's own heights, so they follow the
// ground they are laid on: the foot meets the ground, and the deck rises to
// the lip. The wide ramp goes on the straightest stretch of the path that
// keeps clear of everything else on it; the narrow ramp goes on the
// straightest stretch of the shortcut's own centre line.

import * as THREE from 'three';
import { material } from '../models/parts.js';
import { TRACK_HALF_WIDTH } from './layout.js';
import { SHORTCUT_HALF_WIDTH } from './shortcut.js';

// The kicker's profile: how high the lip stands above the foot's ground,
// and the power the climb rises with — flat at the foot, so the boards meet
// the ground smoothly, and steep at the lip, so the cart leaves them with
// the whole lift of the slope. The climb a metre up the boards at the lip
// is CLIMB × LIP / length, which is what throws the cart up.
const LIP = 1.25; // metres the lip stands above the foot's ground
const CLIMB = 2.4; // power the profile rises with (2 is a parabola)
const PATH_LENGTH = 4.6; // metres the wide ramp runs up the cart path
const SHORTCUT_LENGTH = 3.4; // metres the narrow ramp runs along the dirt
const PATH_HALF = TRACK_HALF_WIDTH - 0.35; // the wide ramp's half width
const SHORTCUT_HALF = SHORTCUT_HALF_WIDTH - 0.15; // the narrow ramp's
const SIDE_BEVEL = 0.35; // metres of a side easing down to the ground
const BOARDS = 2; // the pair of boards each ramp is made of
const SEAM = 0.07; // metres of the gap between the pair's two boards
const EDGE = 0.1; // metres the white paint runs down a board's side
const EDGE_W = 0.085; // metres the white paint is wide on the deck
const LIFT = 0.06; // metres the boards lie above the ground they sit on
const STATIONS = 12; // stations along the boards a ramp is built from
const WOOD_TILE = 1.1; // metres of boards one tile of the wood grain covers

// Where the wide ramp goes: the stretch of path checked for a straight line
// runs from the run-up before the foot, up the boards, to the landing past
// the lip — the longest jump at the hardest level lands there — and keeps
// clear of the pads, the luck blocks, the gates, the start line and the
// water.
const RUN_UP = 4; // metres of straight before the foot, for the run-up
const LANDING = 15.5; // metres of straight past the foot, for the landing
const CLEAR = 5; // metres kept clear of a pad, a luck block or a gate
const START_CLEAR = 24; // metres kept clear of the start line and the grid
const HAZARD_CLEAR = 1.5; // metres the path keeps clear of a hazard

// Where the narrow ramp goes on the shortcut: its own straight stretch,
// clear of the dirt's two ends and the two gates they join.
const SHORTCUT_LANDING = 7; // metres past its foot checked on the dirt
const SHORTCUT_EDGE = 5; // metres kept clear of either end of the dirt

/// Everything the course's ramps are: `group` is what is added to the
/// scene, and `ramps` is what the race reads — each ramp's foot, the way up
/// it and the lift its boards give the ground at (x, z).
export function createRamps(layout, shortcut, gates, { pads = [], luck = [] } = {}) {
  const ramps = [];
  const wide = pathRamp(layout, gates, pads, luck);
  if (wide) ramps.push(wide);
  if (shortcut) {
    const narrow = shortcutRamp(layout, shortcut);
    if (narrow) ramps.push(narrow);
  }

  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTexture(),
    roughness: 0.85,
    metalness: 0
  });
  const paintMat = material('#f4f1e8', 0.55);
  for (const ramp of ramps) {
    const boards = buildBoards(layout, ramp);
    // The boards are built in the ramp's own frame, so they are set down at
    // its foot and turned the way the cart drives up it.
    const holder = new THREE.Group();
    holder.position.set(ramp.x, layout.heightAt(ramp.x, ramp.z), ramp.z);
    holder.rotation.y = Math.atan2(ramp.fx, ramp.fz);
    holder.add(
      new THREE.Mesh(boards.wood, woodMat),
      new THREE.Mesh(boards.paint, paintMat)
    );
    group.add(holder);
  }
  return { group, ramps };
}

/// One ramp: its foot at (x, z) on the ground, running `length` metres up
/// the way (fx, fz), with boards `halfWidth` metres either side of that
/// line and a lip `height` metres above the foot's ground.
function makeRamp({ x, z, fx, fz, length, halfWidth, height }) {
  return {
    x,
    z,
    fx,
    fz,
    nx: fz,
    nz: -fx,
    length,
    halfWidth,
    height,
    /// How far along the boards (x, z) is: metres from the foot, the way up.
    along(px, pz) {
      return (px - x) * fx + (pz - z) * fz;
    },
    /// How far across the boards (x, z) is: metres to the right of them.
    across(px, pz) {
      return (px - x) * fz - (pz - z) * fx;
    },
    /// The lift of the boards at (x, z): the kicker's profile up them, eased
    /// off at their sides so the boards are a ramp rather than a wall on the
    /// way in from beside them. Nothing at all off the boards.
    liftAt(px, pz) {
      const u = this.along(px, pz);
      if (u <= 0 || u >= length) return 0;
      const v = Math.abs(this.across(px, pz));
      if (v >= halfWidth) return 0;
      const side = v > halfWidth - SIDE_BEVEL ? (halfWidth - v) / SIDE_BEVEL : 1;
      return height * (u / length) ** CLIMB * side;
    }
  };
}

/// The wide ramp on the cart path: the straightest stretch — the run-up,
/// the boards and the landing all on one line — that the pads, the luck
/// blocks, the gates and the start line all leave free. Null on a course
/// with no such stretch.
function pathRamp(layout, gates, pads, luck) {
  const count = layout.count;
  let length = 0;
  for (let i = 0; i < count; i++) {
    const a = layout.points[i];
    const b = layout.points[(i + 1) % count];
    length += Math.hypot(b.x - a.x, b.z - a.z);
  }
  const sample = length / count;
  const span = Math.ceil((PATH_LENGTH + LANDING) / sample);
  const runUp = Math.ceil(RUN_UP / sample);
  const keep = Math.ceil(CLEAR / sample);
  const start = Math.ceil(START_CLEAR / sample);

  // The samples the ramp has to keep clear of: the pads and the luck blocks
  // on the path, the gates over it, and the start line with the grid behind.
  const blocked = new Array(count).fill(false);
  const block = (index, reach) => {
    for (let k = -reach; k <= reach; k++) {
      blocked[((index + k) % count + count) % count] = true;
    }
  };
  for (const pad of pads) block(layout.nearest(pad.x, pad.z).index, keep);
  for (const item of luck) block(layout.nearest(item.x, item.z).index, keep);
  for (const gate of gates) block(layout.nearest(gate.x, gate.z).index, keep);
  block(0, start);

  let best = null;
  for (let i = 0; i < count; i++) {
    let free = true;
    for (let k = -runUp; k <= span + 1; k++) {
      if (blocked[((i + k) % count + count) % count]) {
        free = false;
        break;
      }
    }
    if (!free) continue;
    // A landing in a pond or a bunker is not the jump the ramp is for.
    if (nearHazard(layout, layout.points, i, span, count)) continue;
    // How far the path wanders off the straight line from the foot: the
    // straightest stretch takes the ramp.
    const off = pathWander(layout.points, layout.tangents, i, span, count);
    if (!best || off < best.off) best = { index: i, off };
  }
  if (!best) return null;

  const p = layout.points[best.index];
  const t = layout.tangents[best.index];
  return makeRamp({
    x: p.x,
    z: p.z,
    fx: t.x,
    fz: t.z,
    length: PATH_LENGTH,
    halfWidth: PATH_HALF,
    height: LIP
  });
}

/// The narrow ramp on the shortcut: the straightest stretch of the dirt's
/// own centre line, clear of the two gates it runs between. Null when the
/// dirt is too short to hold one.
function shortcutRamp(layout, shortcut) {
  const centre = shortcut.centre;
  const slots = centre.length;
  let length = 0;
  for (let i = 0; i < slots - 1; i++) {
    length += Math.hypot(centre[i + 1].x - centre[i].x, centre[i + 1].z - centre[i].z);
  }
  const step = length / (slots - 1);
  const span = Math.ceil((SHORTCUT_LENGTH + SHORTCUT_LANDING) / step);
  const edge = Math.ceil(SHORTCUT_EDGE / step);

  // The centre line's own tangents, so the boards face the way the dirt
  // runs where they stand.
  const tangents = centre.map((_, i) => {
    const a = centre[Math.max(0, i - 1)];
    const b = centre[Math.min(slots - 1, i + 1)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const size = Math.hypot(dx, dz) || 1;
    return { x: dx / size, z: dz / size };
  });

  let best = null;
  for (let i = edge; i + span + 1 < slots; i++) {
    const off = pathWander(centre, tangents, i, span, slots);
    if (!best || off < best.off) best = { index: i, off };
  }
  if (!best) return null;

  const p = centre[best.index];
  const t = tangents[best.index];
  return makeRamp({
    x: p.x,
    z: p.z,
    fx: t.x,
    fz: t.z,
    length: SHORTCUT_LENGTH,
    halfWidth: SHORTCUT_HALF,
    height: LIP
  });
}

/// How far the line through `points` wanders off the straight line at its
/// sample `index`: the most it strays to either side over `span` samples.
function pathWander(points, tangents, index, span, count) {
  const p = points[index];
  const t = tangents[index];
  let worst = 0;
  for (let k = 1; k <= span; k++) {
    const q = points[(index + k) % count];
    const across = Math.abs((q.x - p.x) * t.z - (q.z - p.z) * t.x);
    if (across > worst) worst = across;
  }
  return worst;
}

/// Whether the stretch of the path to be driven up and landed on passes
/// through a pond, a bunker or a green.
function nearHazard(layout, points, index, span, count) {
  for (let k = 0; k <= span; k += 2) {
    const q = points[(index + k) % count];
    for (const hazard of layout.hazards) {
      if (Math.hypot(q.x - hazard.x, q.z - hazard.z) < hazard.r + HAZARD_CLEAR) {
        return true;
      }
    }
  }
  return false;
}

/// Builds one ramp's boards into two geometries in the ramp's own frame —
/// X across the boards, Z up them from the foot and Y their height above
/// the foot's ground: the wooden decks and sides, and the white painted
/// edges that run along the top of every board and round its lip.
function buildBoards(layout, ramp) {
  const wood = { positions: [], uvs: [], indices: [] };
  const paint = { positions: [], indices: [] };
  const footY = layout.heightAt(ramp.x, ramp.z);
  const width = (ramp.halfWidth * 2 - SEAM * (BOARDS - 1)) / BOARDS;

  // The ground under a station (u up the ramp, v across it), in the ramp's
  // own height, so the boards follow the ground they are laid on.
  const groundAt = (v, u) => {
    const x = ramp.x + ramp.fx * u + ramp.nx * v;
    const z = ramp.z + ramp.fz * u + ramp.nz * v;
    return layout.heightAt(x, z) - footY;
  };
  // The deck's height at a station: the kicker's profile over the ground.
  const deckAt = (v, u) => groundAt(v, u) + ramp.height * (u / ramp.length) ** CLIMB + LIFT;

  for (let b = 0; b < BOARDS; b++) {
    const left = -ramp.halfWidth + b * (width + SEAM);
    const right = left + width;

    // The deck: the board's top from the foot to the lip.
    const deck = wood.positions.length / 3;
    for (let i = 0; i <= STATIONS; i++) {
      const u = (i / STATIONS) * ramp.length;
      for (const v of [left, right]) {
        wood.positions.push(v, deckAt(v, u), u);
        wood.uvs.push(u / WOOD_TILE, v / WOOD_TILE);
      }
    }
    for (let i = 0; i < STATIONS; i++) {
      const a = deck + i * 2;
      wood.indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }

    // The board's two sides, from the ground to the deck.
    for (const out of [-1, 1]) {
      const v = out < 0 ? left : right;
      const side = wood.positions.length / 3;
      for (let i = 0; i <= STATIONS; i++) {
        const u = (i / STATIONS) * ramp.length;
        const top = deckAt(v, u);
        const foot = groundAt(v, u) - 0.04;
        wood.positions.push(v, top, u, v, foot, u);
        wood.uvs.push(u / WOOD_TILE, top / WOOD_TILE, u / WOOD_TILE, foot / WOOD_TILE);
      }
      for (let i = 0; i < STATIONS; i++) {
        const a = side + i * 2;
        const c = a + 2;
        if (out < 0) wood.indices.push(a, a + 1, c, a + 1, c + 1, c);
        else wood.indices.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }

    // The white paint along the deck's two edges.
    for (const edge of [left, right - EDGE_W]) {
      const strip = paint.positions.length / 3;
      for (let i = 0; i <= STATIONS; i++) {
        const u = (i / STATIONS) * ramp.length;
        for (const v of [edge, edge + EDGE_W]) {
          paint.positions.push(v, deckAt(v, u) + 0.014, u);
        }
      }
      for (let i = 0; i < STATIONS; i++) {
        const a = strip + i * 2;
        paint.indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }

    // The white paint down the top of each side, just outside the wood.
    for (const out of [-1, 1]) {
      const v = out < 0 ? left : right;
      const side = paint.positions.length / 3;
      for (let i = 0; i <= STATIONS; i++) {
        const u = (i / STATIONS) * ramp.length;
        const top = deckAt(v, u) + 0.004;
        paint.positions.push(v + out * 0.014, top, u, v + out * 0.014, top - EDGE, u);
      }
      for (let i = 0; i < STATIONS; i++) {
        const a = side + i * 2;
        const c = a + 2;
        if (out < 0) paint.indices.push(a, a + 1, c, a + 1, c + 1, c);
        else paint.indices.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }

    // The lip's face: the end of the boards, painted white like their edges.
    {
      const u = ramp.length;
      const lip = paint.positions.length / 3;
      paint.positions.push(
        left, deckAt(left, u), u,
        right, deckAt(right, u), u,
        left, groundAt(left, u) - 0.04, u,
        right, groundAt(right, u) - 0.04, u
      );
      paint.indices.push(lip, lip + 2, lip + 1, lip + 1, lip + 2, lip + 3);
    }
  }

  const woodGeometry = new THREE.BufferGeometry();
  woodGeometry.setAttribute('position', new THREE.Float32BufferAttribute(wood.positions, 3));
  woodGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(wood.uvs, 2));
  woodGeometry.setIndex(wood.indices);
  woodGeometry.computeVertexNormals();

  const paintGeometry = new THREE.BufferGeometry();
  paintGeometry.setAttribute('position', new THREE.Float32BufferAttribute(paint.positions, 3));
  paintGeometry.setIndex(paint.indices);
  paintGeometry.computeVertexNormals();

  return { wood: woodGeometry, paint: paintGeometry };
}

/// The boards' wood: warm planks with their grain running along the ramp,
/// so the ramp reads as timber rather than as a brown wedge.
function woodTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#b07e45';
  ctx.fillRect(0, 0, size, size);

  // The planks: seams across the boards, spaced so the grain runs up the
  // ramp and the boards read as a few planks wide.
  const planks = 7;
  for (let p = 0; p <= planks; p++) {
    const y = (p / planks) * size;
    ctx.fillStyle = `rgba(70, 40, 14, ${0.32 + Math.random() * 0.16})`;
    ctx.fillRect(0, y - 1.5, size, 3);
    ctx.fillStyle = `rgba(240, 205, 150, 0.22)`;
    ctx.fillRect(0, y + 1.5, size, 1.5);
  }

  // The grain: long streaks of lighter and darker timber along the boards.
  for (let i = 0; i < 70; i++) {
    const y = Math.random() * size;
    ctx.strokeStyle = Math.random() < 0.55
      ? `rgba(84, 50, 18, ${0.1 + Math.random() * 0.2})`
      : `rgba(242, 206, 150, ${0.08 + Math.random() * 0.16})`;
    ctx.lineWidth = 0.6 + Math.random() * 1.7;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      size * 0.33, y + (Math.random() - 0.5) * 9,
      size * 0.66, y + (Math.random() - 0.5) * 9,
      size, y + (Math.random() - 0.5) * 6
    );
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

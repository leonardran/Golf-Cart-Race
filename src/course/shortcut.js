// A narrow shortcut between two checkpoints: a dirt track that cuts a corner
// of the cart path. It is shorter than the road, but it trades grip for it —
// the track is narrow and loose under the wheels, and there is no fence to
// catch a cart that takes it too fast and slides wide into the rough.
//
// The pair of checkpoints it runs between is picked from the course itself:
// of every two neighbours round the loop, the ones whose way round the road is
// longest against the line between them, as long as that line keeps clear of
// the water. So each course gets its own shortcut, on its own bend.

import * as THREE from 'three';
import { material } from '../models/parts.js';

export const SHORTCUT_HALF_WIDTH = 1.8; // metres either side of its centre line
export const SHORTCUT_GRIP = 0.72; // of the grass's grip, on the loose dirt

const STEPS = 36; // segments along the track
const MARKER_SPACING = 13; // metres between the stakes along both edges
const LIFT = 0.1; // metres above the grass, so the dirt sits on the ground
const BOW = 0.16; // how far the track bulges off the straight line
const LEAD = 1.4; // metres of road at each end, past the gate
const REACH = 1.05; // the cart's own half width, for the dirt's reach

// The dirt across the track: the grass-stained edges, the two packed ruts the
// wheels run in, and the loose middle between them.
const COLUMNS = [-1, -0.5, 0, 0.5, 1];
const COLORS = ['#8a7b57', '#a2936c', '#978863', '#a2936c', '#8a7b57'];

/// The shortcut of a course, or null when no pair of checkpoints leaves a
/// line worth cutting. `gates` is what buildCheckpoints returns.
export function createShortcut(layout, gates) {
  if (!Array.isArray(gates) || gates.length < 2) return null;
  const pair = findPair(layout, gates);
  if (!pair) return null;

  const gateA = gates[pair.from];
  const gateB = gates[pair.to];
  const start = { x: gateA.x + gateA.fx * LEAD, z: gateA.z + gateA.fz * LEAD };
  const end = { x: gateB.x - gateB.fx * LEAD, z: gateB.z - gateB.fz * LEAD };

  // The bow of the track: it bulges away from the road, on whichever side
  // leaves more room between the dirt and the path it is cutting across.
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz) || 1;
  const px = -dz / length;
  const pz = dx / length;
  const bow = length * BOW;
  const midX = (start.x + end.x) / 2;
  const midZ = (start.z + end.z) / 2;
  const sideA = layout.nearest(midX + px * bow, midZ + pz * bow).dist;
  const sideB = layout.nearest(midX - px * bow, midZ - pz * bow).dist;
  const side = sideA >= sideB ? 1 : -1;
  const control = {
    x: midX + px * bow * side,
    z: midZ + pz * bow * side
  };

  // The centre line, sampled along a quadratic curve, with its length so far
  // and the normal to the right of it at every point.
  const centre = [];
  const lengths = [];
  let travelled = 0;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const u = 1 - t;
    const x = u * u * start.x + 2 * u * t * control.x + t * t * end.x;
    const z = u * u * start.z + 2 * u * t * control.z + t * t * end.z;
    if (centre.length > 0) {
      const previous = centre[centre.length - 1];
      travelled += Math.hypot(x - previous.x, z - previous.z);
    }
    lengths.push(travelled);
    centre.push({ x, y: layout.heightAt(x, z), z });
  }

  const normals = [];
  for (let i = 0; i <= STEPS; i++) {
    const a = centre[Math.max(0, i - 1)];
    const b = centre[Math.min(STEPS, i + 1)];
    const nx = b.z - a.z;
    const nz = -(b.x - a.x);
    const span = Math.hypot(nx, nz) || 1;
    normals.push({ x: nx / span, z: nz / span });
  }

  // The dirt itself: a ribbon five vertices wide, coloured across the track.
  const positions = [];
  const uvs = [];
  const colors = [];
  const color = new THREE.Color();
  for (let i = 0; i <= STEPS; i++) {
    const point = centre[i];
    const normal = normals[i];
    for (let c = 0; c < COLUMNS.length; c++) {
      const offset = COLUMNS[c] * SHORTCUT_HALF_WIDTH;
      const x = point.x + normal.x * offset;
      const z = point.z + normal.z * offset;
      positions.push(x, layout.heightAt(x, z) + LIFT, z);
      uvs.push(c / (COLUMNS.length - 1), lengths[i] / 6);
      color.set(COLORS[c]);
      colors.push(color.r, color.g, color.b);
    }
  }

  const indices = [];
  const stride = COLUMNS.length;
  for (let i = 0; i < STEPS; i++) {
    for (let c = 0; c < stride - 1; c++) {
      const a = i * stride + c;
      const b = a + 1;
      const d = a + stride;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const dirt = new THREE.MeshStandardMaterial({
    map: dirtFace(),
    vertexColors: true,
    roughness: 0.96,
    metalness: 0,
    // The track lies a hand's width above the grass, and the offset keeps the
    // two from fighting for the same pixel where they meet.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  const group = new THREE.Group();
  group.add(new THREE.Mesh(geometry, dirt));

  // Stakes along both edges, so the track's width reads from the driver's seat.
  const stakes = [];
  const bands = [];
  let next = MARKER_SPACING;
  for (let i = 0; i <= STEPS; i++) {
    if (lengths[i] < next) continue;
    next += MARKER_SPACING;
    const point = centre[i];
    const normal = normals[i];
    for (const edge of [-1, 1]) {
      const x = point.x + normal.x * edge * (SHORTCUT_HALF_WIDTH + 0.45);
      const z = point.z + normal.z * edge * (SHORTCUT_HALF_WIDTH + 0.45);
      const y = layout.heightAt(x, z);
      stakes.push({ x, y, z, s: 1, r: 0 });
      bands.push({ x, y, z, s: 1, r: 0 });
    }
  }
  const stakeMat = material('#f2e7cd', 0.7);
  const bandMat = material('#d62828', 0.6, { emissive: '#3a0808', emissiveIntensity: 0.2 });
  group.add(
    copies(stakes, new THREE.CylinderGeometry(0.05, 0.07, 0.85, 6), stakeMat, 0.42),
    copies(bands, new THREE.CylinderGeometry(0.075, 0.075, 0.16, 6), bandMat, 0.72)
  );

  const reach2 = (SHORTCUT_HALF_WIDTH + REACH) ** 2;

  return {
    group,
    centre,
    halfWidth: SHORTCUT_HALF_WIDTH,
    grip: SHORTCUT_GRIP,
    entry: { x: start.x, z: start.z, fx: gateA.fx, fz: gateA.fz },
    exit: { x: end.x, z: end.z, fx: gateB.fx, fz: gateB.fz },
    from: { gate: pair.from, x: gateA.x, z: gateA.z },
    to: { gate: pair.to, x: gateB.x, z: gateB.z },
    length: lengths[lengths.length - 1],
    /// How far (x, z) is from the track's centre line, in metres: what the
    /// clubhouse, the woods and the boulders keep clear of.
    distanceTo(x, z) {
      let best = Infinity;
      for (let i = 0; i < centre.length - 1; i++) {
        const a = centre[i];
        const b = centre[i + 1];
        const ex = b.x - a.x;
        const ez = b.z - a.z;
        const span = ex * ex + ez * ez;
        const t = span > 0
          ? Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / span))
          : 0;
        const px = a.x + ex * t - x;
        const pz = a.z + ez * t - z;
        const d = px * px + pz * pz;
        if (d < best) best = d;
      }
      return Math.sqrt(best);
    },
    /// Whether (x, z) is on the dirt, within the track and the cart's width.
    contains(x, z) {
      for (let i = 0; i < centre.length - 1; i++) {
        const a = centre[i];
        const b = centre[i + 1];
        const ex = b.x - a.x;
        const ez = b.z - a.z;
        const span = ex * ex + ez * ez;
        const t = span > 0
          ? Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / span))
          : 0;
        const px = a.x + ex * t - x;
        const pz = a.z + ez * t - z;
        if (px * px + pz * pz < reach2) return true;
      }
      return false;
    }
  };
}

/// The pair of neighbouring checkpoints the track is worth cutting between:
/// the road between them longest against the line, and that line clear of the
/// water and long enough to be a track rather than a gap.
function findPair(layout, gates) {
  const indices = gates.map((gate) => layout.nearest(gate.x, gate.z).index);
  let best = null;
  let fallback = null;

  for (let k = 0; k < gates.length - 1; k++) {
    const a = gates[k];
    const b = gates[k + 1];
    const line = Math.hypot(b.x - a.x, b.z - a.z);
    if (line < 16) continue;
    const road = arc(layout, indices[k], indices[k + 1]);
    // The road taken at each end still has to be driven, so only what is left
    // after those two stretches counts as saved.
    const saving = road - line - LEAD * 2;
    if (!clearOfWater(layout, a, b)) continue;
    if (!fallback || saving > fallback.saving) fallback = { from: k, to: k + 1, saving };
    if (saving < 6) continue;
    if (!best || saving > best.saving) best = { from: k, to: k + 1, saving };
  }

  if (best) return best;
  // No corner on this course is worth much: the best of the lot is still a
  // shortcut, as long as it saves a metre at all.
  return fallback && fallback.saving > 0 ? fallback : null;
}

/// How far the path runs between two of its samples, counting forwards.
function arc(layout, from, to) {
  let total = 0;
  let i = from;
  for (let step = 0; step < layout.count; step++) {
    if (i === to) break;
    const a = layout.points[i];
    const b = layout.points[(i + 1) % layout.count];
    total += Math.hypot(b.x - a.x, b.z - a.z);
    i = (i + 1) % layout.count;
  }
  return total;
}

/// Whether the line between two gates keeps out of the ponds on the way.
function clearOfWater(layout, a, b) {
  const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 10));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    for (const hazard of layout.hazards) {
      if (hazard.type !== 'pond') continue;
      if (Math.hypot(x - hazard.x, z - hazard.z) < hazard.r + 5) return false;
    }
  }
  return true;
}

/// The dirt's speckled face: pale grit with darker grains, so the track reads
/// as loose earth rather than as a brown ribbon.
function dirtFace() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ded6c3';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = 0.4 + Math.random() * 1.9;
    const dark = Math.random() < 0.62;
    ctx.fillStyle = dark
      ? `rgba(72, 60, 40, ${0.12 + Math.random() * 0.3})`
      : `rgba(255, 250, 235, ${0.1 + Math.random() * 0.28})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/// One InstancedMesh for a list of placed copies: each { x, y, z, s, r }.
function copies(list, geometry, mat, lift) {
  const mesh = new THREE.InstancedMesh(geometry, mat, list.length);
  const matrix = new THREE.Object3D();
  list.forEach((item, i) => {
    matrix.position.set(item.x, item.y + lift, item.z);
    matrix.rotation.set(0, item.r, 0);
    matrix.scale.setScalar(item.s);
    matrix.updateMatrix();
    mesh.setMatrixAt(i, matrix.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

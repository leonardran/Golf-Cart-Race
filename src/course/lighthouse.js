// The lighthouse on Cliffside Links: a white-and-red striped tower standing on
// the seaward point — the high headland out past the eastern rim of the loop —
// with its walled yard round the foot and a signpost on the path pointing the
// way to it. After dusk its lamp burns and its long beam sweeps round across
// the cliff and out to sea, and now and then its foghorn sounds a low note
// across the sea haze (sounded through the race's own sound, see
// src/ambience.js).
//
// It is scenery and sound only: no collider is added to the course, and
// neither the race, the records nor the course's hazards read or change
// because of it.

import * as THREE from 'three';
import { material, part, mergeModel } from '../models/parts.js';
import { TRACK_HALF_WIDTH, smoothstep } from './layout.js';

const PI2 = Math.PI * 2;

// The tower, in metres above the ground at its foot: a stone plinth sunk into
// the hill, the striped shaft, the gallery and its rail, the lantern room and
// its roof. It stands far out on the headland, so it is built tall enough to
// read from every corner of the loop below.
const PLINTH_RADIUS = 5.2; // m across the foot of the plinth
const PLINTH_RISE = 1.4; // m the plinth stands proud of the ground
const PLINTH_SINK = 1.8; // m it reaches down into the hill under it
const SHAFT_BOTTOM_RADIUS = 3.4; // m across the foot of the shaft
const SHAFT_TOP_RADIUS = 2.05; // m across it under the gallery
const BAND_COUNT = 8; // red and white bands up the shaft
const BAND_HEIGHT = 2.7; // m each band is tall
const GALLERY_RADIUS = 2.8; // m across the gallery deck
const GALLERY_THICK = 0.38; // m the deck is thick
const RAIL_RADIUS = 2.66; // m the gallery's rail stands out from the middle
const RAIL_HEIGHT = 0.95; // m the rail stands over the deck
const LANTERN_RADIUS = 1.35; // m across the lantern room's glass
const LANTERN_HEIGHT = 2.2; // m the glass is tall
const ROOF_HEIGHT = 2.1; // m the roof climbs over the lantern room
const LAMP_RADIUS = 0.52; // m the lamp itself

// The walled yard round the foot: a low stone wall in a ring, one block left
// out for the gateway that faces the path, with a post either side of it.
const YARD_RADIUS = 11.5; // m from the tower's middle to the wall's line
const WALL_HEIGHT = 1.5; // m the wall stands over the ground
const WALL_DEPTH = 0.55; // m the wall is thick
const WALL_BLOCKS = 26; // blocks round the ring
const WALL_SINK = 0.9; // m the foot of the wall is buried, so a slope climbs it
const GATE_GAP = 0.6; // of a block's width either side the gate is left open
const GATE_POST = 0.8; // m square of the posts either side of the gateway

// The signpost on the path pointing the way to it.
const SIGN_BOARD_WIDTH = 2.6; // m across the board
const SIGN_BOARD_HEIGHT = 0.82; // m tall
const SIGN_POST_HEIGHT = 2.7; // m the post stands

// The lamp's long beam and how it sweeps: a pair of opposite beams turning
// slowly round the tower, one sweep every eleven seconds or so.
const BEAM_LENGTH = 125; // m the beam reaches out from the lamp
const BEAM_SPREAD = 9; // m across the far end of the beam
const BEAM_SWEEP = 0.57; // rad/s the lamp turns at

// The foghorn: the first low note a little after the course is built, and the
// next every so often after that, in the sea haze — and often, close together,
// while the weather is Fog and the fog is thick round the tower.
const FOGHORN_FIRST = 6; // s until the first note
const FOGHORN_EVERY_MIN = 15; // s between notes, at the least
const FOGHORN_EVERY_MAX = 27; // s between notes, at the most
const FOGHORN_FOG_MIN = 6; // s between notes in the sea fog, at the least
const FOGHORN_FOG_MAX = 12; // and at the most

/// The lighthouse and its yard, built on the course's seaward point, and the
/// signpost on the path pointing to it. Returns null on a course with no
/// lighthouse. `root` is the scene; `layout` is the course layout, whose
/// `lighthouse` is the seaward point the tower stands on.
///
/// Returns { group, spot, update(dt, darkness, mist) }: the tower's group, the
/// spot the trees and boulders keep off ({ x, z, r }), and the frame that
/// turns the lamp and lights the beam after dusk — and through the sea fog by
/// day too, while `mist` is 1 — and it returns true on the frame the foghorn
/// is due.
export function createLighthouse(root, layout) {
  const point = layout.lighthouse;
  if (!point) return null;

  const x = point.x;
  const z = point.z;
  const groundY = layout.heightAt(x, z);

  // The gateway, the door and the sign all look down toward the path: the
  // nearest point of the cart path to the tower.
  const near = layout.nearest(x, z);
  const pathPoint = layout.points[near.index];
  const toPath = Math.atan2(pathPoint.x - x, pathPoint.z - z);

  const group = new THREE.Group();
  group.position.set(x, groundY, z);
  root.add(group);

  const white = material('#f3f0e4', 0.8);
  const red = material('#c8342c', 0.75);
  const stone = material('#c8c0af', 0.92);
  const dark = material('#2b313a', 0.55);
  const doorMat = material('#5c3c22', 0.85);
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#dceef4',
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.34,
    emissive: '#ffe9a8',
    emissiveIntensity: 0.05,
    depthWrite: false
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#fff4c8',
    roughness: 0.3,
    emissive: '#ffe7a0',
    emissiveIntensity: 0.4
  });

  // The plinth: a wide stone drum, sunk into the hill so it stands firm on
  // the slope and the tower rises from its flat top.
  part(
    group,
    new THREE.CylinderGeometry(PLINTH_RADIUS * 0.94, PLINTH_RADIUS, PLINTH_RISE + PLINTH_SINK, 24),
    stone,
    [0, (PLINTH_RISE - PLINTH_SINK) / 2, 0]
  );

  // The shaft, band by band: red and white rings each a little narrower than
  // the one below, so the tower tapers as it climbs to the gallery.
  const shaftTop = PLINTH_RISE + BAND_COUNT * BAND_HEIGHT;
  const radiusAt = (t) => SHAFT_BOTTOM_RADIUS + (SHAFT_TOP_RADIUS - SHAFT_BOTTOM_RADIUS) * t;
  for (let i = 0; i < BAND_COUNT; i++) {
    const t0 = i / BAND_COUNT;
    const t1 = (i + 1) / BAND_COUNT;
    part(
      group,
      new THREE.CylinderGeometry(radiusAt(t1), radiusAt(t0), BAND_HEIGHT, 20),
      i % 2 === 0 ? red : white,
      [0, PLINTH_RISE + (i + 0.5) * BAND_HEIGHT, 0]
    );
  }
  // The heights of the shaft: the radius at any height up it, for the door
  // and the little windows that sit in its wall.
  const shaftRadius = (y) => radiusAt((y - PLINTH_RISE) / (BAND_COUNT * BAND_HEIGHT));

  // The door at the foot of the shaft, facing the path, with a stone step.
  part(
    group,
    new THREE.BoxGeometry(1.0, 2.1, 0.26),
    doorMat,
    [Math.sin(toPath) * 3.32, PLINTH_RISE + 1.05, Math.cos(toPath) * 3.32],
    { rotation: [0, toPath, 0] }
  );
  part(
    group,
    new THREE.BoxGeometry(1.6, 0.26, 0.9),
    stone,
    [Math.sin(toPath) * 4.15, PLINTH_RISE - 0.06, Math.cos(toPath) * 4.15],
    { rotation: [0, toPath, 0] }
  );
  // A window or two up the shaft, dark against the paint.
  for (const [turn, y] of [[0, 8.4], [0.55, 13.4], [-0.5, 18.4]]) {
    const bearing = toPath + turn;
    const r = shaftRadius(y) - 0.02;
    part(
      group,
      new THREE.BoxGeometry(0.52, 0.92, 0.2),
      dark,
      [Math.sin(bearing) * r, y, Math.cos(bearing) * r],
      { rotation: [0, bearing, 0] }
    );
  }

  // The gallery: the deck round the top of the shaft and its rail, so the
  // tower wears its collar under the lantern room.
  part(
    group,
    new THREE.CylinderGeometry(GALLERY_RADIUS, GALLERY_RADIUS * 0.88, GALLERY_THICK, 20),
    dark,
    [0, shaftTop + GALLERY_THICK / 2, 0]
  );
  const deckTop = shaftTop + GALLERY_THICK;
  part(
    group,
    new THREE.TorusGeometry(RAIL_RADIUS, 0.05, 6, 28),
    dark,
    [0, deckTop + RAIL_HEIGHT, 0],
    { rotation: [Math.PI / 2, 0, 0] }
  );
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * PI2;
    part(
      group,
      new THREE.CylinderGeometry(0.035, 0.035, RAIL_HEIGHT, 6),
      dark,
      [Math.sin(a) * RAIL_RADIUS, deckTop + RAIL_HEIGHT / 2, Math.cos(a) * RAIL_RADIUS]
    );
  }

  // The lantern room: a ring at its foot, the glass and its mullions, and the
  // lamp inside.
  part(
    group,
    new THREE.CylinderGeometry(LANTERN_RADIUS + 0.3, LANTERN_RADIUS + 0.36, 0.24, 16),
    dark,
    [0, deckTop + 0.12, 0]
  );
  const lanternBase = deckTop + 0.24;
  const lampY = lanternBase + LANTERN_HEIGHT / 2;
  part(
    group,
    new THREE.CylinderGeometry(LANTERN_RADIUS, LANTERN_RADIUS, LANTERN_HEIGHT, 16),
    glassMat,
    [0, lampY, 0]
  );
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * PI2;
    part(
      group,
      new THREE.BoxGeometry(0.08, LANTERN_HEIGHT, 0.08),
      dark,
      [Math.sin(a) * (LANTERN_RADIUS + 0.01), lampY, Math.cos(a) * (LANTERN_RADIUS + 0.01)],
      { rotation: [0, a, 0] }
    );
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(LAMP_RADIUS, 14, 10), lampMat);
  lamp.position.set(0, lampY, 0);
  group.add(lamp);

  // The roof over the lantern room, a ball finial and its lightning rod.
  const lanternTop = lanternBase + LANTERN_HEIGHT;
  part(
    group,
    new THREE.ConeGeometry(LANTERN_RADIUS + 0.62, ROOF_HEIGHT, 16),
    red,
    [0, lanternTop + ROOF_HEIGHT / 2, 0]
  );
  part(group, new THREE.SphereGeometry(0.26, 10, 8), dark, [0, lanternTop + ROOF_HEIGHT + 0.24, 0]);
  part(
    group,
    new THREE.CylinderGeometry(0.035, 0.035, 1.2, 6),
    dark,
    [0, lanternTop + ROOF_HEIGHT + 0.86, 0]
  );

  // The walled yard: stone blocks laid round the tower's foot, each standing
  // on the ground where it falls, with the gateway left open toward the path.
  const blockArc = PI2 / WALL_BLOCKS;
  const blockLength = blockArc * YARD_RADIUS * 1.04;
  const blockGeometry = new THREE.BoxGeometry(blockLength, WALL_HEIGHT + WALL_SINK, WALL_DEPTH);
  const postGeometry = new THREE.BoxGeometry(GATE_POST, WALL_HEIGHT + 2.1, GATE_POST);
  for (let k = 0; k < WALL_BLOCKS; k++) {
    const a = toPath + k * blockArc;
    const diff = Math.atan2(Math.sin(a - toPath), Math.cos(a - toPath));
    if (Math.abs(diff) < blockArc * GATE_GAP) continue;
    const bx = Math.sin(a) * YARD_RADIUS;
    const bz = Math.cos(a) * YARD_RADIUS;
    const gy = layout.heightAt(x + bx, z + bz) - groundY;
    part(group, blockGeometry, stone, [bx, gy + (WALL_HEIGHT - WALL_SINK) / 2, bz], {
      rotation: [0, a, 0]
    });
  }
  // The gateway's two posts, a little taller than the wall and capped.
  for (const side of [-1, 1]) {
    const a = toPath + side * blockArc * (GATE_GAP + 0.12);
    const px = Math.sin(a) * YARD_RADIUS;
    const pz = Math.cos(a) * YARD_RADIUS;
    const gy = layout.heightAt(x + px, z + pz) - groundY;
    part(group, postGeometry, stone, [px, gy + (WALL_HEIGHT + 0.2) / 2, pz], {
      rotation: [0, a, 0]
    });
    part(group, new THREE.SphereGeometry(0.42, 10, 8), stone, [px, gy + WALL_HEIGHT + 1.2, pz]);
  }

  // The tower's paint, stone and fittings are merged into one mesh, so the
  // whole lighthouse costs a handful of draw calls rather than one for every
  // band and block it is built from (see mergeModel in src/models/parts.js).
  mergeModel(group);

  // The lamp's long beam: a narrow cone lying level out of the lantern, laid
  // against the lamp and swung slowly round the tower by its pivot. Its map
  // fades it out along its length, so it thins into the night the further it
  // reaches out to sea.
  const pivot = new THREE.Group();
  pivot.position.set(0, lampY, 0);
  pivot.rotation.y = toPath;
  group.add(pivot);
  const beamGeometry = new THREE.ConeGeometry(BEAM_SPREAD, BEAM_LENGTH, 18, 1, true);
  // The cone's point at the lamp, its wide mouth reaching out ahead of it.
  beamGeometry.translate(0, -BEAM_LENGTH / 2, 0);
  beamGeometry.rotateZ(Math.PI / 2);
  const beamMaterial = new THREE.MeshBasicMaterial({
    map: beamTexture(),
    color: '#fff2c2',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false
  });
  const beam = new THREE.Mesh(beamGeometry, beamMaterial);
  beam.visible = false;
  beam.frustumCulled = false;
  pivot.add(beam);

  // The halo round the lamp after dusk: a soft glow that reads from the
  // course below as the light of the lantern.
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color: '#fff0b4',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false
    })
  );
  halo.position.set(0, lampY, 0);
  halo.scale.set(9, 9, 1);
  group.add(halo);

  // The signpost on the path, pointing the way up to the tower: a timber post
  // with a board that faces the oncoming cart and its arrow turned toward
  // whichever side of it the lighthouse stands on.
  const p = pathPoint;
  const t = layout.tangents[near.index];
  const n = layout.normals[near.index];
  const side = Math.sign(n.x * (x - p.x) + n.z * (z - p.z)) || 1;
  const sx = p.x + n.x * side * (TRACK_HALF_WIDTH + 2.7);
  const sz = p.z + n.z * side * (TRACK_HALF_WIDTH + 2.7);
  const sign = new THREE.Group();
  sign.position.set(sx, layout.heightAt(sx, sz), sz);
  sign.rotation.y = Math.atan2(-t.x, -t.z);
  root.add(sign);
  part(sign, new THREE.CylinderGeometry(0.07, 0.09, SIGN_POST_HEIGHT, 8), doorMat, [0, SIGN_POST_HEIGHT / 2, 0]);
  // The board's own right, once it is turned to face the cart: the way it is
  // read from the path. The arrow points to the side the tower stands on.
  const arrowRight = n.x * (x - sx) + n.z * (z - sz) > 0;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(SIGN_BOARD_WIDTH, SIGN_BOARD_HEIGHT),
    new THREE.MeshStandardMaterial({
      map: signTexture(arrowRight),
      roughness: 0.6,
      side: THREE.DoubleSide
    })
  );
  board.position.set(0, SIGN_POST_HEIGHT - 0.44, 0.06);
  sign.add(board);
  mergeModel(sign);

  let time = 0;
  let foghorn = FOGHORN_FIRST;

  return {
    group,
    spot: { x, z, r: YARD_RADIUS },
    /// One frame of the lighthouse: the lamp turns, after dusk the beam
    /// sweeps across the cliff and out to sea and the lamp burns bright — and
    /// through the sea fog it shows by day as well, the haze taking the
    /// beam — and every so often the foghorn is due, often in the fog.
    /// Returns true on the frame the foghorn should sound.
    update(dt, darkness = 0, mist = 0) {
      time += dt;
      pivot.rotation.y = toPath + time * BEAM_SWEEP;
      // Dusk on: the beam fades in with the dark, so it is gone by day and
      // sweeps in full as the night comes down — except in the sea fog, where
      // the lamp shows through the haze whatever the hour.
      const night = Math.max(smoothstep(0.35, 0.85, darkness), Math.min(1, mist) * 0.9);
      beam.visible = night > 0.02;
      beamMaterial.opacity = night * 0.55;
      halo.material.opacity = night * 0.8;
      lampMat.emissiveIntensity = 0.35 + night * 2.8;
      glassMat.emissiveIntensity = 0.05 + night * 0.55;
      foghorn -= dt;
      if (foghorn <= 0) {
        const low = mist > 0.5 ? FOGHORN_FOG_MIN : FOGHORN_EVERY_MIN;
        const high = mist > 0.5 ? FOGHORN_FOG_MAX : FOGHORN_EVERY_MAX;
        foghorn = low + Math.random() * (high - low);
        return true;
      }
      return false;
    }
  };
}

/// The beam's fade along its length: bright where it leaves the lamp and
/// thinning to nothing at its far end.
function beamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 128);
  gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
  gradient.addColorStop(0.22, 'rgba(255,255,255,0.56)');
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.2)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 8, 128);
  return new THREE.CanvasTexture(canvas);
}

/// A soft round glow, for the halo round the lamp at night.
function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.32, 'rgba(255,255,255,0.52)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/// The signpost's board: a pale board in a green border, the word and an
/// arrow pointing the way to the tower — right or left, as the arrow is read
/// from the path.
function signTexture(right) {
  const width = 512;
  const height = 160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f6f3e8';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#2f6b3c';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, width - 10, height - 10);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1f2a20';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('LIGHTHOUSE', width / 2, 52);

  // The arrow along the bottom of the board: a shaft and a broad head, in
  // the red of the tower's bands, pointing the way the tower stands.
  ctx.fillStyle = '#c8342c';
  const midY = 112;
  const dir = right ? 1 : -1;
  const x0 = width / 2 - dir * 105;
  const x1 = width / 2 + dir * 70;
  ctx.beginPath();
  ctx.moveTo(x0, midY - 11);
  ctx.lineTo(x1, midY - 11);
  ctx.lineTo(x1, midY - 28);
  ctx.lineTo(x1 + dir * 48, midY);
  ctx.lineTo(x1, midY + 28);
  ctx.lineTo(x1, midY + 11);
  ctx.lineTo(x0, midY + 11);
  ctx.closePath();
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

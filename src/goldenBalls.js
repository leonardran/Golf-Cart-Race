// The golden golf balls hidden around each course: five of them tucked out
// of sight where the grounds have a corner to spare — behind a bunker, in
// the rough behind the clubhouse, under the trees by a pond, and out in the
// far rough the path never comes near. Driving through one picks it up: it
// chimes, flashes gold and is kept on the device, so the trophy cabinet's
// shelf for that course can count how many of its five have been found.
//
// The balls are the race's own and read by nothing in it: no gate, no
// record, no ghost and no clock knows they are there. A ball already found
// is not set out again.
//
// The store is guarded the way src/records.js guards its own: no store
// simply means the balls last for this session only.

import * as THREE from 'three';
import { TRACK_HALF_WIDTH } from './course/layout.js';

/// How many golden balls are hidden on every course.
export const BALL_COUNT = 5;
/// How close the cart has to drive to a ball to pick it up, in metres.
export const BALL_REACH = 1.9;

const STORAGE_KEY = 'golf-cart-race/golden-balls-v1';

// Where a ball may be hidden: inside the world's edge by this much, off the
// path and its verge, clear of the hazards and of everything solid, and well
// apart from the course's other balls.
const EDGE = 9; // m inside the world's bounds a ball is set down
const PATH_CLEAR = TRACK_HALF_WIDTH + 5; // m from the path's centre line
const HAZARD_CLEAR = 2.2; // m from a pond's, bunker's or green's own edge
const SOLID_CLEAR = 2.2; // m from a trunk, boulder or post, so the cart can reach it
const HOUSE_CLEAR = 12; // m from the clubhouse's middle, but its own hidden one
const FIELD_CLEAR = 23; // m from the football field's middle
const SHORTCUT_CLEAR = 2.5; // m from the dirt shortcut's edge
const SPACING = 24; // m between the course's balls
const GRID_STEP = 10; // m the far rough is searched in

// The ball itself: a dimpled golden golf ball floating a little over its
// ground and turning slowly, and the flash that goes up as one is taken.
const BALL_RADIUS = 0.34;
const BALL_LIFT = 0.62; // m over its ground, plus the bob
const BALL_BOB = 0.12; // m
const FLASH_TIME = 0.55; // s the gold flash lasts

/// Every course's found balls, keyed by the course it was run on: one list
/// of BALL_COUNT yes-or-no flags for each course.
function readAll() {
  const all = {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return all;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return all;
    const courses = data.courses && typeof data.courses === 'object' ? data.courses : {};
    for (const key of Object.keys(courses)) {
      const list = courses[key];
      if (!Array.isArray(list)) continue;
      all[key] = Array.from({ length: BALL_COUNT }, (_, i) => Boolean(list[i]));
    }
  } catch {
    // No store, or a damaged one: nothing found yet.
  }
  return all;
}

function writeAll(all) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ courses: all }));
  } catch {
    // No store: what is found lasts for this session only.
  }
}

/// One course's found balls: one flag for each of its BALL_COUNT balls.
export function loadFoundBalls(courseIndex = 0) {
  const list = readAll()[String(courseIndex)];
  if (Array.isArray(list)) return list.slice();
  return new Array(BALL_COUNT).fill(false);
}

/// How many of a course's golden balls have been found.
export function foundBallCount(courseIndex = 0) {
  return loadFoundBalls(courseIndex).filter(Boolean).length;
}

/// Every golden ball found on the device, over every course, for the trophy
/// cabinet's tally.
export function totalBallsFound() {
  const all = readAll();
  let total = 0;
  for (const key of Object.keys(all)) {
    for (const found of all[key]) if (found) total++;
  }
  return total;
}

/// Remembers one ball as found on its course.
export function markBallFound(courseIndex, index) {
  if (index < 0 || index >= BALL_COUNT) return;
  const all = readAll();
  const key = String(courseIndex);
  const list = all[key] ?? new Array(BALL_COUNT).fill(false);
  list[index] = true;
  all[key] = list;
  writeAll(all);
}

/// Where the five balls of a course sit, hidden: behind a bunker, behind the
/// clubhouse, under the trees by a pond, behind a green and out in the far
/// rough the path never comes near — each tried in turn, then topped up from
/// the furthest corners of the rough, so every course has its five wherever
/// its grounds put them.
function placeBalls(layout, course) {
  const bounds = layout.bounds;
  const hazards = layout.hazards ?? [];
  const trees = course.trees ?? [];
  const bushes = course.bushes ?? [];
  const rocks = course.rocks ?? [];
  const posts = course.posts ?? [];
  const house = course.clubhouse ?? null;
  const fieldSpot = course.field?.spot ?? null;
  const shortcut = course.shortcut ?? null;
  const spots = [];

  const clearGround = (x, z) => {
    if (Math.abs(x) > bounds.x - EDGE || Math.abs(z) > bounds.z - EDGE) return false;
    // Hidden off the road: never on the path or the verge beside it.
    if (layout.nearest(x, z).dist < PATH_CLEAR) return false;
    for (const h of hazards) {
      if (Math.hypot(x - h.x, z - h.z) < h.r + HAZARD_CLEAR) return false;
    }
    for (const t of trees) {
      if (Math.hypot(x - t.x, z - t.z) < 0.6 * t.s + SOLID_CLEAR) return false;
    }
    for (const b of bushes) {
      if (Math.hypot(x - b.x, z - b.z) < 0.8 * b.s + SOLID_CLEAR) return false;
    }
    for (const r of rocks) {
      if (Math.hypot(x - r.x, z - r.z) < (r.radius ?? 1) + SOLID_CLEAR) return false;
    }
    for (const b of course.buttes ?? []) {
      if (Math.hypot(x - b.x, z - b.z) < b.radius + SOLID_CLEAR) return false;
    }
    for (const p of posts) {
      if (Math.hypot(x - p.x, z - p.z) < (p.r ?? 1) + SOLID_CLEAR) return false;
    }
    if (house && Math.hypot(x - house.x, z - house.z) < HOUSE_CLEAR) return false;
    if (fieldSpot && Math.hypot(x - fieldSpot.x, z - fieldSpot.z) < FIELD_CLEAR) return false;
    if (shortcut && shortcut.distanceTo(x, z) < shortcut.halfWidth + SHORTCUT_CLEAR) return false;
    return true;
  };

  const add = (x, z) => {
    if (!clearGround(x, z)) return false;
    for (const spot of spots) {
      if (Math.hypot(spot.x - x, spot.z - z) < SPACING) return false;
    }
    spots.push({ x, z });
    return true;
  };

  // Behind a bunker: on the far side of the sand from the path, where a cart
  // chasing a ball has to come round the sand to reach it.
  for (const h of hazards) {
    if (h.type !== 'bunker') continue;
    const near = layout.nearest(h.x, h.z);
    const p = layout.points[near.index];
    const dx = h.x - p.x;
    const dz = h.z - p.z;
    const length = Math.hypot(dx, dz) || 1;
    if (add(h.x + (dx / length) * (h.r + 3), h.z + (dz / length) * (h.r + 3))) break;
  }

  // Behind the clubhouse: the house faces the fairway, so the ball is set
  // down on its far side, off the veranda's side of the building.
  if (house) {
    const backX = -Math.sin(house.yaw);
    const backZ = -Math.cos(house.yaw);
    const sideX = Math.cos(house.yaw);
    const sideZ = -Math.sin(house.yaw);
    for (const side of [0, 6, -6, 3, -3]) {
      const x = house.x + backX * 13 + sideX * side;
      const z = house.z + backZ * 13 + sideZ * side;
      if (add(x, z)) break;
    }
  }

  // Under the trees by a pond: tucked under the tree nearest the water, on
  // its far side from the bank.
  for (const h of hazards) {
    if (h.type !== 'pond') continue;
    let best = null;
    for (const t of trees) {
      const d = Math.hypot(t.x - h.x, t.z - h.z);
      if (d > h.r + 18) continue;
      if (!best || d < best.d) best = { t, d };
    }
    if (!best) continue;
    const t = best.t;
    const dx = t.x - h.x;
    const dz = t.z - h.z;
    const length = Math.hypot(dx, dz) || 1;
    const reach = 0.6 * t.s + SOLID_CLEAR + 0.9;
    if (add(t.x + (dx / length) * reach, t.z + (dz / length) * reach)) break;
  }

  // Behind a green: on the far side of the putting surface from the path.
  for (const h of hazards) {
    if (h.type !== 'green') continue;
    const near = layout.nearest(h.x, h.z);
    const p = layout.points[near.index];
    const dx = h.x - p.x;
    const dz = h.z - p.z;
    const length = Math.hypot(dx, dz) || 1;
    if (add(h.x + (dx / length) * (h.r + 3), h.z + (dz / length) * (h.r + 3))) break;
  }

  // The rest from the far rough: the corners of the grounds furthest from
  // the path, one after another, until the course has its five.
  const roughSpots = [];
  for (let x = -bounds.x + EDGE; x <= bounds.x - EDGE; x += GRID_STEP) {
    for (let z = -bounds.z + EDGE; z <= bounds.z - EDGE; z += GRID_STEP) {
      if (!clearGround(x, z)) continue;
      roughSpots.push({ x, z, off: layout.nearest(x, z).dist });
    }
  }
  roughSpots.sort((a, b) => b.off - a.off);
  for (const spot of roughSpots) {
    if (spots.length >= BALL_COUNT) break;
    add(spot.x, spot.z);
  }
  // A course too tight to give up five apart: relax the spacing for the last
  // of them rather than set out fewer than BALL_COUNT.
  if (spots.length < BALL_COUNT) {
    for (const spot of roughSpots) {
      if (spots.length >= BALL_COUNT) break;
      if (spots.some((s) => Math.hypot(s.x - spot.x, s.z - spot.z) < 8)) continue;
      spots.push({ x: spot.x, z: spot.z });
    }
  }
  return spots;
}

/// A golden golf ball's dimpled paint: a warm gold ball with darker dimples
/// set out in staggered rows.
function ballTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#ffe88f');
  grad.addColorStop(0.55, '#f7c33d');
  grad.addColorStop(1, '#e2a21f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(150, 94, 10, 0.5)';
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const x = (col + (row % 2 ? 0.5 : 0)) * 16 + 8;
      const y = row * 16 + 8;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/// Sets the course's golden balls out into the scene: `course` is what
/// buildCourse returns (its trees, rocks, clubhouse, field and shortcut are
/// what the hidden spots are read from) and `courseIndex` is the course the
/// balls belong to, which is where they are kept found. Returns `group` to
/// add to the scene, the balls themselves, `update(dt, cart)` — which moves
/// them and returns the index of a ball the cart has just driven through, or
/// -1 — and `dispose()`.
export function createGoldenBalls(layout, course, courseIndex = 0) {
  const spots = placeBalls(layout, course);
  const found = loadFoundBalls(courseIndex);

  const group = new THREE.Group();
  const geometry = new THREE.SphereGeometry(BALL_RADIUS, 18, 12);
  const texture = ballTexture();
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.32,
    metalness: 0.5,
    emissive: '#b4760a',
    emissiveIntensity: 0.7
  });

  // The gold flash a taken ball throws off: a bright sphere that swells and
  // fades away where the ball was.
  const flashMaterial = new THREE.MeshBasicMaterial({
    color: '#ffd24a',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), flashMaterial);
  flash.visible = false;
  group.add(flash);

  const balls = spots.map((spot, index) => {
    const y = layout.heightAt(spot.x, spot.z);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(spot.x, y + BALL_LIFT, spot.z);
    mesh.visible = !found[index];
    group.add(mesh);
    return {
      index,
      x: spot.x,
      y,
      z: spot.z,
      mesh,
      phase: index * 1.9,
      found: found[index]
    };
  });

  let time = 0;
  let flashTimer = 0;

  return {
    group,
    balls,
    update(dt, cart) {
      time += dt;
      for (const ball of balls) {
        if (ball.found) continue;
        ball.mesh.position.y = ball.y + BALL_LIFT + Math.sin(time * 2.3 + ball.phase) * BALL_BOB;
        ball.mesh.rotation.y += dt * 1.6;
      }

      if (flashTimer > 0) {
        flashTimer = Math.max(0, flashTimer - dt);
        if (flashTimer === 0) {
          flash.visible = false;
        } else {
          // Swells out fast and fades away behind it.
          const k = 1 - flashTimer / FLASH_TIME;
          flash.scale.setScalar(0.5 + k * 3.4);
          flashMaterial.opacity = 0.8 * (1 - k) * (1 - k);
        }
      }

      if (!cart) return -1;
      for (const ball of balls) {
        if (ball.found) continue;
        const dx = cart.x - ball.x;
        const dz = cart.z - ball.z;
        if (dx * dx + dz * dz > BALL_REACH * BALL_REACH) continue;
        ball.found = true;
        ball.mesh.visible = false;
        markBallFound(courseIndex, ball.index);
        flash.position.set(ball.x, ball.y + BALL_LIFT + 0.4, ball.z);
        flash.scale.setScalar(0.5);
        flashMaterial.opacity = 0.8;
        flash.visible = true;
        flashTimer = FLASH_TIME;
        return ball.index;
      }
      return -1;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
      flash.geometry.dispose();
      flashMaterial.dispose();
      if (group.parent) group.parent.remove(group);
    }
  };
}

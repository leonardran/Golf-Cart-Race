// What the cart drives into and what it bogs down in: the trunks, the shrubs,
// the boulders, the posts, the fence rails and the clubhouse walls push it
// back out, and the ponds and the deep sand of the bunkers hold it to a wade.
// Everything here reads the built course and the layout's hazards, so the
// scene only has to say where the cart is — and the rivals read the very same
// colliders, so they cannot drive through any of it either.

import { smoothstep } from './layout.js';

/// The cart's own radius, in metres. It is tested as this circle against every
/// trunk, boulder and fence rail: cheaper than a box that turns with it, and
/// steady, because a circle cannot catch on a corner.
export const CART_RADIUS = 1.15;

/// How hard a knock counts as a crash. A slower touch still pushes the cart
/// out, but costs it nothing.
export const CRASH_MIN_SPEED = 2.5;

const TREE_TRUNK = 0.6; // of the tree's own scale
const SHRUB = 0.8; // of the shrub's own scale
const FENCE_RAIL = 0.5;
const WALL = 0.25; // the clubhouse's own walls

/// How close two carts can come before they push each other apart, in metres:
/// a cart is a little under two wide, so this leaves them side by side on the
/// path without either driving through the other.
export const CART_SPACE = 2.0;

// How firm the soft ground is: a share of the grass's top speed, and of its
// grip. Water is the softer of the two.
const WATER_BOG = 0.35;
const SAND_BOG = 0.55;

/// The obstacles the cart collides with, read once when the course is built:
/// the trees, the shrubs, the rocks, the gate posts, the hole signs and the
/// course lamps as circles in the ground plane, and the fence's lower rail and
/// the clubhouse's walls as segments between their corners.
export function createColliders(built) {
  const circles = [];
  const trees = built.trees ?? [];
  for (let i = 0; i < trees.length; i++) {
    const tree = trees[i];
    circles.push({ x: tree.x, z: tree.z, r: TREE_TRUNK * tree.s, kind: 'tree', tree: i });
  }
  for (const shrub of built.bushes ?? []) {
    circles.push({ x: shrub.x, z: shrub.z, r: SHRUB * shrub.s, kind: 'shrub' });
  }
  for (const rock of built.rocks ?? []) {
    circles.push({ x: rock.x, z: rock.z, r: rock.radius, kind: 'rock' });
  }
  for (const butte of built.buttes ?? []) {
    circles.push({ x: butte.x, z: butte.z, r: butte.radius, kind: 'rock' });
  }
  for (const post of built.posts ?? []) {
    circles.push({ x: post.x, z: post.z, r: post.r, kind: 'post' });
  }

  const walls = [
    ...(built.fenceSegments ?? []).map((rail) => ({ ...rail, reach: FENCE_RAIL, kind: 'fence' })),
    ...(built.houseWalls ?? []).map((wall) => ({ ...wall, reach: WALL, kind: 'house' }))
  ];
  return { circles, walls };
}

/// How firm the ground at (x, z) is: 1 on the grass, WATER_BOG in a pond and
/// SAND_BOG in the middle of a bunker, easing back to 1 at their edges, so a
/// shortcut through either is felt as a wade rather than a wall.
export function bogAt(layout, x, z) {
  let bog = 1;
  for (const hazard of layout.hazards) {
    const d = Math.hypot(x - hazard.x, z - hazard.z);
    if (hazard.type === 'pond') {
      // The water is drawn a little past the dip it lies in, so it counts to
      // two metres beyond the pond's own radius.
      const wet = 1 - smoothstep(hazard.r - 0.5, hazard.r + 2, d);
      bog = Math.min(bog, 1 - (1 - WATER_BOG) * wet);
    } else if (hazard.type === 'bunker') {
      // Deep sand is the bunker's middle; its rim is only thin sand.
      const deep = 1 - smoothstep(hazard.r * 0.45, hazard.r, d);
      bog = Math.min(bog, 1 - (1 - SAND_BOG) * deep);
    }
  }
  return bog;
}

/// Pushes the cart out of anything it has driven into, sliding its velocity
/// along the surface rather than through it, and moves s and vel. Returns the
/// hardest speed it lost driving into an obstacle, in m/s — the scene reads a
/// knock above CRASH_MIN_SPEED as a crash. Given `hit`, it also names the
/// obstacle of that hardest knock there (`hit.kind`: 'tree', 'shrub', 'rock',
/// 'post', 'fence' or 'house'), or null when nothing was touched. Given
/// `hit`, it also names the tree of that knock there (`hit.tree`), or -1.
export function resolveCollisions(s, vel, colliders, radius = CART_RADIUS, hit = null) {
  let knock = 0;
  if (hit) {
    hit.kind = null;
    hit.tree = -1;
  }
  for (const circle of colliders.circles) {
    const lost = pushCircle(s, vel, circle.x, circle.z, circle.r + radius);
    if (lost > knock) {
      knock = lost;
      if (hit) {
        hit.kind = circle.kind ?? null;
        hit.tree = circle.tree ?? -1;
      }
    }
  }
  for (const wall of colliders.walls) {
    const lost = pushSegment(s, vel, wall, radius + wall.reach);
    if (lost > knock) {
      knock = lost;
      if (hit) {
        hit.kind = wall.kind ?? null;
        hit.tree = -1;
      }
    }
  }
  return knock;
}

/// Pushes the cart at `s` out of another cart at (x, z), and takes the part
/// of its velocity that was driving into it, so two carts shove each other
/// aside rather than passing through one another. Returns that speed. The
/// player's cart and every rival use the same call, so all four are solid.
export function pushOutOfCart(s, vel, x, z) {
  return pushCircle(s, vel, x, z, CART_SPACE);
}

/// Moves the cart out of the circle of `reach` metres around (x, z), and takes
/// the part of its velocity that was driving into it, so it slides around the
/// obstacle instead of sticking to it. Returns that speed.
function pushCircle(s, vel, x, z, reach) {
  const dx = s.x - x;
  const dz = s.z - z;
  const distance2 = dx * dx + dz * dz;
  if (distance2 >= reach * reach) return 0;

  const distance = Math.sqrt(distance2);
  // Dead centre: shove it out along +X rather than divide by nothing.
  const nx = distance > 0.0001 ? dx / distance : 1;
  const nz = distance > 0.0001 ? dz / distance : 0;
  s.x = x + nx * reach;
  s.z = z + nz * reach;

  const into = vel.x * nx + vel.z * nz;
  if (into >= 0) return 0;
  vel.x -= nx * into;
  vel.z -= nz * into;
  return -into;
}

/// The same against a fence rail, at the point of it nearest the cart.
function pushSegment(s, vel, rail, reach) {
  const ex = rail.bx - rail.ax;
  const ez = rail.bz - rail.az;
  const length2 = ex * ex + ez * ez;
  if (length2 < 1e-6) return 0;
  const along = Math.min(
    1,
    Math.max(0, ((s.x - rail.ax) * ex + (s.z - rail.az) * ez) / length2)
  );
  return pushCircle(s, vel, rail.ax + ex * along, rail.az + ez * along, reach);
}

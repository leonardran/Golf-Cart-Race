// What a rival cart crashes into: the same trees, boulders and fence rails the
// player's cart collides with, kept in the shape a rival needs. A rival has no
// sliding velocity of its own — it holds a line and a speed — so the knock is
// read from the way it is travelling, and the cart is put back outside what it
// hit. The push itself lives in src/course/collision.js, next to the player's.

import { CART_RADIUS, createColliders, resolveCollisions } from './course/collision.js';

/// The crash shapes for a course: `course` is what buildCourse returns, with
/// its trees, its rocks and its fence segments.
export function createCrashes(course, cartRadius = CART_RADIUS) {
  const colliders = createColliders(course);
  // One velocity for every rival: rewritten before each push, never allocated.
  const vel = { x: 0, z: 0 };

  return {
    /// Pushes a rival out of anything it has driven into, and says whether it
    /// hit something. `racer` is { x, z, heading, speed }, moved out of the
    /// hit; a touch too slow to count still moves it, but returns false.
    resolve(racer) {
      const speed = racer.speed ?? 0;
      vel.x = Math.sin(racer.heading ?? 0) * speed;
      vel.z = Math.cos(racer.heading ?? 0) * speed;
      return resolveCollisions(racer, vel, colliders, cartRadius) > 0;
    }
  };
}

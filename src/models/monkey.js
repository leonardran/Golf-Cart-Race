// The monkey driver, built from primitives. Its origin is the middle of its
// seat, legs forward, and the group is already placed in the driver's seat of
// the cart it is added to. It faces +Z, like the cart. Its fur and its clothes
// come from the monkey the player chose in src/models/monkeys.js.

import * as THREE from 'three';
import { material, part, limb } from './parts.js';

export function createMonkey({
  fur: furColor = '#8b5a2b',
  skin: skinColor = '#eac596',
  shirt: shirtColor = '#3d8fd6',
  cap: capColor = '#d62828',
  shorts: shortsColor = '#d8b77a'
} = {}) {
  const group = new THREE.Group();
  group.position.set(-0.25, 0.8, -0.2);

  const fur = material(furColor, 0.85);
  const tan = material(skinColor, 0.7);
  const shirt = material(shirtColor, 0.7);
  const shorts = material(shortsColor, 0.8);
  const cap = material(capColor, 0.5);
  const white = material('#ffffff', 0.3);
  const iris = material('#2f7fe0', 0.3);
  const dark = material('#2a1208', 0.6);
  const pink = material('#e8707f', 0.5);

  const ball = (radius, mat, position, scale) =>
    part(group, new THREE.SphereGeometry(radius, 18, 12), mat, position, scale ? { scale } : {});

  // Body in the chosen polo, with a pale belly
  ball(0.3, shirt, [0, 0.36, 0], [1, 1.15, 0.85]);
  ball(0.2, tan, [0, 0.33, 0.17], [1, 1.1, 0.55]);

  // Head, face and ears
  ball(0.28, fur, [0, 0.84, -0.02]);
  ball(0.19, tan, [0, 0.8, 0.2], [1, 0.95, 0.6]);
  for (const side of [-1, 1]) {
    ball(0.12, fur, [0.3 * side, 0.9, -0.05]);
    ball(0.07, tan, [0.33 * side, 0.9, 0.0]);
    ball(0.07, white, [0.09 * side, 0.87, 0.27]);
    ball(0.04, iris, [0.09 * side, 0.87, 0.33]);
  }
  ball(0.03, dark, [0, 0.8, 0.31]);
  ball(0.1, dark, [0, 0.72, 0.27], [1.4, 0.55, 0.4]);
  ball(0.05, pink, [0, 0.69, 0.3], [1.2, 0.5, 0.6]);

  // Cap in the monkey's own colour, with a brim
  part(group, new THREE.SphereGeometry(0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap, [0, 1.05, -0.04], {
    scale: [1, 0.85, 1.05]
  });
  part(group, new THREE.BoxGeometry(0.36, 0.03, 0.2), cap, [0, 1.06, 0.2]);

  // Arms reach to the steering wheel, hands on its rim
  for (const side of [-1, 1]) {
    limb(group, [0.27 * side, 0.45, 0.02], [0.32 * side, 0.3, 0.3], 0.07, fur);
    limb(group, [0.32 * side, 0.3, 0.3], [0.19 * side, 0.42, 0.62], 0.065, fur);
    ball(0.07, tan, [0.19 * side, 0.42, 0.62]);
  }

  // Legs forward, feet on the floor
  for (const side of [-1, 1]) {
    limb(group, [0.14 * side, 0.02, -0.05], [0.16 * side, 0.03, 0.3], 0.09, shorts);
    limb(group, [0.16 * side, 0.03, 0.3], [0.14 * side, -0.14, 0.42], 0.07, fur);
    part(group, new THREE.BoxGeometry(0.14, 0.08, 0.22), dark, [0.14 * side, -0.17, 0.5]);
  }

  // Curled tail, trailing behind the seat
  const tailCurve = new THREE.CatmullRomCurve3(
    [
      [0, 0.05, -0.28],
      [0.12, 0.0, -0.5],
      [0.2, 0.12, -0.68],
      [0.26, 0.34, -0.78],
      [0.2, 0.56, -0.8],
      [0.12, 0.62, -0.74]
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  part(group, new THREE.TubeGeometry(tailCurve, 24, 0.04, 8, false), fur);

  return group;
}

// The monkey driver, built from primitives. Its origin is the middle of its
// seat, legs forward, and the group is already placed in the driver's seat of
// the cart it is added to. It faces +Z, like the cart. Its fur and its clothes
// come from the monkey the player chose in src/models/monkeys.js.
//
// A driver in a costume wears the hat and the clothes of their trade: a
// firefighter's helmet, a hard hat, a chef's toque or a ranger's campaign
// hat, a hi-vis vest or an apron over the polo, and a reflective stripe
// across it. `hat` names the headgear ('cap', the peaked cap, by default),
// and `vest`, `apron` and `stripe` are the colours of those pieces.

import * as THREE from 'three';
import { material, part, limb, mergeModel } from './parts.js';

export function createMonkey({
  fur: furColor = '#8b5a2b',
  skin: skinColor = '#eac596',
  shirt: shirtColor = '#3d8fd6',
  cap: capColor = '#d62828',
  shorts: shortsColor = '#d8b77a',
  hat = 'cap',
  vest = null,
  apron = null,
  stripe = null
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

  // A costume's vest or apron goes over the polo, and its stripe over them:
  // the driver reads as the trade of the cart they drive.
  if (vest) ball(0.305, material(vest, 0.6), [0, 0.38, 0], [1.03, 1.02, 0.95]);
  if (stripe) {
    const band = material(stripe, 0.45);
    for (const y of [0.45, 0.28]) {
      ball(0.306, band, [0, y, 0], [1.04, 0.13, 0.96]);
    }
  }
  if (apron) {
    part(group, new THREE.BoxGeometry(0.42, 0.42, 0.04), material(apron, 0.6), [0, 0.3, 0.29], {
      rotation: [-0.08, 0, 0]
    });
  }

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

  // The hat: the peaked cap for a plain driver, or the costume's own
  // headgear — a firefighter's helmet, a hard hat, a chef's toque, a ranger's
  // campaign hat, the peaked cap of a uniform with its badge, a pair of
  // headphones, a cowl with its ears and eye slits, or none at all, bare as
  // the driver came.
  if (hat === 'none') {
    // Bare-headed: no hat over the fur.
  } else if (hat === 'headphones') {
    part(group, new THREE.TorusGeometry(0.32, 0.03, 8, 20, Math.PI), cap, [0, 1.02, -0.04]);
    for (const side of [-1, 1]) {
      part(group, new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), cap, [0.33 * side, 0.92, -0.04], {
        rotation: [0, 0, Math.PI / 2]
      });
    }
  } else if (hat === 'cowl') {
    part(group, new THREE.SphereGeometry(0.305, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap, [0, 1.03, -0.04], {
      scale: [1, 0.92, 1.06]
    });
    for (const side of [-1, 1]) {
      part(group, new THREE.ConeGeometry(0.07, 0.2, 4), cap, [0.16 * side, 1.33, -0.04], {
        rotation: [0, Math.PI / 4, -0.2 * side]
      });
    }
    // The mask across the eyes, with the eye slits cut out in white.
    part(group, new THREE.BoxGeometry(0.46, 0.15, 0.1), cap, [0, 0.88, 0.285]);
    for (const side of [-1, 1]) {
      part(group, new THREE.BoxGeometry(0.09, 0.035, 0.02), white, [0.09 * side, 0.885, 0.34], {
        rotation: [0, 0, 0.22 * side]
      });
    }
  } else if (hat === 'helmet') {
    part(group, new THREE.SphereGeometry(0.33, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap, [0, 1.02, -0.04], {
      scale: [1, 0.95, 1.12]
    });
    part(group, new THREE.BoxGeometry(0.46, 0.05, 0.2), cap, [0, 1.06, 0.24]);
    part(group, new THREE.BoxGeometry(0.56, 0.26, 0.07), cap, [0, 0.92, -0.3], {
      rotation: [0.34, 0, 0]
    });
    part(group, new THREE.BoxGeometry(0.16, 0.16, 0.05), white, [0, 1.2, 0.24], {
      rotation: [-0.12, 0, 0]
    });
  } else if (hat === 'hardhat') {
    part(group, new THREE.SphereGeometry(0.31, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap, [0, 1.04, -0.04], {
      scale: [1, 0.92, 1.05]
    });
    part(group, new THREE.BoxGeometry(0.1, 0.1, 0.56), cap, [0, 1.32, -0.04]);
    part(group, new THREE.BoxGeometry(0.34, 0.04, 0.2), cap, [0, 1.07, 0.24]);
  } else if (hat === 'toque') {
    part(group, new THREE.CylinderGeometry(0.21, 0.22, 0.16, 16), cap, [0, 1.12, -0.04]);
    part(group, new THREE.SphereGeometry(0.26, 16, 12), cap, [0, 1.3, -0.04], { scale: [1, 0.7, 1] });
  } else if (hat === 'ranger') {
    part(group, new THREE.SphereGeometry(0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap, [0, 1.05, -0.04], {
      scale: [1, 0.85, 1.05]
    });
    part(group, new THREE.CylinderGeometry(0.43, 0.43, 0.03, 22), cap, [0, 1.05, -0.04]);
    part(group, new THREE.CylinderGeometry(0.14, 0.14, 0.06, 16), dark, [0, 1.08, -0.04]);
  } else if (hat === 'peaked') {
    part(group, new THREE.SphereGeometry(0.31, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap, [0, 1.04, -0.04], {
      scale: [1, 0.9, 1.05]
    });
    part(group, new THREE.BoxGeometry(0.36, 0.04, 0.18), cap, [0, 1.03, 0.22]);
    part(group, new THREE.SphereGeometry(0.05, 10, 8),
      material('#f2c14e', 0.35, { metalness: 0.5 }), [0, 1.15, 0.24], { scale: [1, 1, 0.5] });
  } else if (hat === 'astro') {
    // The space helmet: a round shell over the whole head with its ring at
    // the neck and a dark visor across the front, so the face shows dark
    // through the glass.
    part(group, new THREE.SphereGeometry(0.37, 22, 14), cap, [0, 0.96, -0.03], {
      scale: [1, 0.95, 1.06]
    });
    const visor = material('#22314a', 0.15, { metalness: 0.55 });
    part(group, new THREE.SphereGeometry(0.3, 18, 12), visor, [0, 0.94, 0.19], {
      scale: [0.8, 0.62, 0.7]
    });
    part(group, new THREE.TorusGeometry(0.3, 0.05, 8, 20), cap, [0, 0.72, -0.03], {
      rotation: [Math.PI / 2, 0, 0]
    });
  } else {
    part(group, new THREE.SphereGeometry(0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap, [0, 1.05, -0.04], {
      scale: [1, 0.85, 1.05]
    });
    part(group, new THREE.BoxGeometry(0.36, 0.03, 0.2), cap, [0, 1.06, 0.2]);
  }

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

  // The driver stands still: every piece of fur, skin and clothing is merged
  // into a mesh or two between them, so the driver at the wheel costs a
  // handful of draw calls rather than one for every piece of them.
  mergeModel(group);

  return group;
}

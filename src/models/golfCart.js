// A golf cart, built from primitives. It faces +Z. The group's rotation is its
// pitch and heading, applied in that order. The front wheels turn on their own
// pivots and all four spin, so the game can steer and roll them.
//
// createGolfCart(skin) builds one cart from src/models/skins.js: the body style
// gives it its silhouette — an open two seater, a cargo bed, a racing frame —
// and the skin its paintwork and the livery on its panels.

import * as THREE from 'three';
import { material, part, limb } from './parts.js';
import { CART_SKINS } from './skins.js';
import { liveryTexture } from './livery.js';

export const CART_WHEEL_RADIUS = 0.32;

/// Where the two headlamps sit in the cart's own space, in metres. The same
/// spot the lamps are built at below; the environment hangs its headlight
/// halo there.
export const HEADLIGHT_POSITIONS = [[-0.36, 0.62, 1.5], [0.36, 0.62, 1.5]];

export function createGolfCart(skin = CART_SKINS[0]) {
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';

  const paint = material(skin.paint, 0.35);
  const trim = material(skin.trim, 0.5);
  const seat = material(skin.seat, 0.8);
  const roof = material(skin.roof, 0.7);
  const frame = material(skin.trim, 0.4, { metalness: 0.4 });
  const accent = material(skin.accent, 0.45);
  const tyre = material('#161616', 0.9);
  const hub = material('#cfd3d8', 0.25, { metalness: 0.6 });
  const bag = material(skin.accent, 0.6);
  const clubs = material('#c9ccd1', 0.3, { metalness: 0.6 });
  const lamp = material('#fff8d6', 0.2, { emissive: '#ffe9a0', emissiveIntensity: 0.4 });
  const glass = material('#bfe8f5', 0.15, { transparent: true, opacity: 0.45 });
  const beacon = material('#ffb703', 0.4, { emissive: '#ff9f1c', emissiveIntensity: 0.8 });

  // Chassis, nose and bumper, shared by every body style.
  part(group, new THREE.BoxGeometry(1.15, 0.32, 2.3), paint, [0, 0.5, 0]);
  part(group, new THREE.BoxGeometry(1.1, 0.45, 0.6), paint, [0, 0.62, 1.2]);
  part(group, new THREE.BoxGeometry(1.1, 0.15, 0.3), trim, [0, 0.85, 0.55]);
  part(group, new THREE.BoxGeometry(1.2, 0.12, 0.12), trim, [0, 0.3, 1.5]);
  for (const side of [-1, 1]) {
    part(group, new THREE.SphereGeometry(0.09, 12, 8), lamp, [0.36 * side, 0.62, 1.5], {
      scale: [1, 0.8, 0.5]
    });
  }

  // Behind the seat: a body panel on the two seaters, an open cargo bed on the
  // groundskeeper's cart.
  if (skin.body === 'utility') {
    part(group, new THREE.BoxGeometry(1.15, 0.12, 1.1), paint, [0, 0.66, -0.95]);
    for (const side of [-1, 1]) {
      part(group, new THREE.BoxGeometry(0.07, 0.38, 1.1), paint, [0.54 * side, 0.84, -0.95]);
    }
    part(group, new THREE.BoxGeometry(1.15, 0.38, 0.07), paint, [0, 0.84, -1.47]);
    part(group, new THREE.BoxGeometry(1.15, 0.38, 0.07), paint, [0, 0.84, -0.4]);
    part(group, new THREE.BoxGeometry(0.5, 0.28, 0.4), trim, [-0.27, 0.86, -0.9]);
    part(group, new THREE.CylinderGeometry(0.028, 0.028, 1.15, 8), clubs, [0.42, 1.05, -1.16], {
      rotation: [0.18, 0, 0]
    });
  } else {
    part(group, new THREE.BoxGeometry(1.15, 0.6, 0.9), paint, [0, 0.7, -0.85]);
  }

  // One bench seat, with the driver on the left.
  part(group, new THREE.BoxGeometry(1.0, 0.14, 0.62), seat, [0, 0.73, -0.2]);
  part(group, new THREE.BoxGeometry(1.0, 0.6, 0.12), seat, [0, 1.02, -0.5]);

  // The racing cart is open to the sky: a roll bar and a screen instead of a
  // canopy. The others carry the canopy, whose roof is a panel to paint on.
  let roofAnchor = null;
  if (skin.body === 'racer') {
    for (const side of [-1, 1]) {
      limb(group, [0.5 * side, 0.7, -0.62], [0.5 * side, 1.98, -0.58], 0.045, frame);
      part(group, new THREE.BoxGeometry(0.06, 0.34, 0.1), trim, [0.44 * side, 1.28, -1.33]);
      // A skirt low along the doors.
      part(group, new THREE.BoxGeometry(0.06, 0.1, 1.6), accent, [0.585 * side, 0.37, 0.05]);
    }
    limb(group, [-0.5, 1.98, -0.58], [0.5, 1.98, -0.58], 0.045, frame);
    part(group, new THREE.BoxGeometry(0.96, 0.44, 0.04), glass, [0, 1.08, 0.68], {
      rotation: [-0.2, 0, 0]
    });
    part(group, new THREE.BoxGeometry(1.28, 0.06, 0.36), accent, [0, 1.45, -1.33]);
    part(group, new THREE.BoxGeometry(1.3, 0.07, 0.32), accent, [0, 0.36, 1.55]);
  } else {
    for (const side of [-1, 1]) {
      for (const z of [0.8, -1.0]) {
        limb(group, [0.6 * side, 0.65, z], [0.6 * side, 2.3, z], 0.04, frame);
      }
    }
    part(group, new THREE.BoxGeometry(1.5, 0.06, 2.3), roof, [0, 2.33, -0.1]);
    roofAnchor = { y: 2.367, z: -0.1, width: 1.3, height: 0.5 };

    if (skin.body === 'utility') {
      part(group, new THREE.CylinderGeometry(0.07, 0.085, 0.12, 10), beacon, [0, 2.42, 0.42]);
    }
  }

  // Golf bag with clubs, strapped behind the seat. The racer travels light.
  if (skin.body !== 'racer') {
    part(group, new THREE.CylinderGeometry(0.15, 0.15, 0.9, 12), bag, [0.35, 1.2, -1.0]);
    for (const [dx, dz] of [[-0.05, 0], [0.05, 0.04], [0.02, -0.05]]) {
      limb(group, [0.35, 1.65, -1.0], [0.35 + dx * 4, 2.1, -1.0 + dz * 4], 0.015, clubs);
    }
  }

  // Steering column and wheel, in front of the driver.
  limb(group, [-0.25, 0.85, 0.02], [-0.25, 1.22, 0.42], 0.03, frame);
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.25, 1.22, 0.42);
  steeringWheel.rotation.x = -0.5;
  group.add(steeringWheel);
  part(steeringWheel, new THREE.TorusGeometry(0.2, 0.025, 8, 24), trim);
  part(steeringWheel, new THREE.BoxGeometry(0.36, 0.03, 0.03), trim);
  part(steeringWheel, new THREE.CylinderGeometry(0.04, 0.04, 0.06, 10), trim, [0, 0, 0], {
    rotation: [Math.PI / 2, 0, 0]
  });

  // Wheels: a steering pivot, then a spinning part holding the tyre and hub.
  const addWheel = (x, z, width) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, CART_WHEEL_RADIUS, z);
    group.add(pivot);
    const spin = new THREE.Group();
    pivot.add(spin);
    part(spin, new THREE.CylinderGeometry(CART_WHEEL_RADIUS, CART_WHEEL_RADIUS, width, 20), tyre, [0, 0, 0], {
      rotation: [0, 0, Math.PI / 2]
    });
    part(spin, new THREE.CylinderGeometry(0.17, 0.17, width + 0.02, 16), hub, [0, 0, 0], {
      rotation: [0, 0, Math.PI / 2]
    });
    return { pivot, spin };
  };
  const rearWidth = skin.body === 'racer' ? 0.36 : 0.26;
  const front = [addWheel(-0.62, 0.95, 0.26), addWheel(0.62, 0.95, 0.26)];
  const rear = [addWheel(-0.62, -0.95, rearWidth), addWheel(0.62, -0.95, rearWidth)];

  // The panels a livery may go on, in the cart's own space: a box each the
  // artwork has to fit inside, so it never reaches past an edge of the paint.
  addLivery(group, skin, {
    side: {
      x: 0.581,
      y: skin.body === 'racer' ? 0.54 : 0.5,
      z: 0.05,
      width: 0.92,
      height: skin.body === 'racer' ? 0.22 : 0.3
    },
    rear: skin.body === 'utility'
      ? { z: -1.512, y: 0.84, width: 0.95, height: 0.32 }
      : { z: -1.306, y: 0.72, width: 0.95, height: 0.42 },
    hood: { y: 0.852, z: 1.2, width: 0.7, height: 0.26 },
    roof: roofAnchor
  });

  return {
    group,
    steeringWheel,
    // The headlamp material, shared by both lamps, so the time of day can
    // brighten them together (in src/environment.js).
    headlightMaterial: lamp,
    frontPivots: front.map((wheel) => wheel.pivot),
    spins: [...front, ...rear].map((wheel) => wheel.spin)
  };
}

/// Paints the livery onto the cart: one texture on both doors, the tailgate,
/// the bonnet and the roof, each shrunk to fit its panel.
function addLivery(group, skin, anchors) {
  const map = liveryTexture(skin.livery, skin);
  if (!map) return;

  const aspect = map.image.width / map.image.height;
  const decal = new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 0.5,
    metalness: 0
  });

  const fit = (panel) => {
    let width = panel.width;
    let height = width / aspect;
    if (height > panel.height) {
      height = panel.height;
      width = height * aspect;
    }
    return { width, height };
  };

  // A door panel or the tailgate: it faces sideways or backwards, so it is
  // turned to the panel and reads level.
  const upright = (panel, x, y, z, turn) => {
    const { width, height } = fit(panel);
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.y = turn;
    holder.add(new THREE.Mesh(new THREE.PlaneGeometry(width, height), decal));
    group.add(holder);
  };

  // The bonnet or the roof: laid flat and spun on its own normal, half a turn,
  // so the artwork reads from behind the cart rather than upside down to the
  // chase camera.
  const flat = (panel, y, z) => {
    const { width, height } = fit(panel);
    const holder = new THREE.Group();
    holder.position.set(0, y, z);
    holder.rotation.x = -Math.PI / 2;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), decal);
    mesh.rotation.z = Math.PI;
    holder.add(mesh);
    group.add(holder);
  };

  for (const side of [-1, 1]) {
    upright(anchors.side, anchors.side.x * side, anchors.side.y, anchors.side.z, (Math.PI / 2) * side);
  }
  upright(anchors.rear, 0, anchors.rear.y, anchors.rear.z, Math.PI);
  flat(anchors.hood, anchors.hood.y, anchors.hood.z);
  if (anchors.roof) flat(anchors.roof, anchors.roof.y, anchors.roof.z);
}

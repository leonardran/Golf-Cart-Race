// The fittings a cart is dressed with, shared by every cart in the game: the
// wheels, the seat, the dash and its dials, the steering wheel, the lamps
// front and back, the step boards and the wheel arches, and the canopy's
// windscreen and mirrors. src/models/golfCart.js and src/models/themedCart.js
// both build from here, so a plain cart, a patrol cart and the brand pack's
// cars all wear the same detailed parts rather than a few plain boxes.
//
// Every set of small fittings of one material is merged into a single mesh
// (see mergeGeometry in ./parts.js), and every geometry asked for more than
// once is cached, so the detail costs few draw calls and little memory on a
// phone.

import * as THREE from 'three';
import { material, part, limb, roundedBox, mergeGeometry, mergePieces, mergeModel } from './parts.js';

export const WHEEL_RADIUS = 0.32;

const geometries = new Map();
const cached = (key, build) => {
  const found = geometries.get(key);
  if (found) return found;
  const made = build();
  geometries.set(key, made);
  return made;
};

const WHEEL_X = 0.62;
const FRONT_Z = 0.95;
const REAR_Z = -0.95;

// --- wheels ---------------------------------------------------------------

/// The tyre: a tread band with its rounded shoulders and the blocks of its
/// tread standing off it, merged into one buffer. The axis runs along X, so
/// the wheel spins about the cart's axle the way a real wheel does.
function tyreGeometry(width) {
  return cached(`tyre/${width}`, () => {
    const h = width / 2;
    const radius = 0.315;
    const pieces = [];
    pieces.push({
      geometry: new THREE.CylinderGeometry(radius - 0.008, radius - 0.008, width * 0.68, 24),
      rotation: [0, 0, Math.PI / 2]
    });
    for (const side of [-1, 1]) {
      pieces.push({
        geometry: new THREE.TorusGeometry(0.295, 0.024, 6, 24),
        position: [side * (h - 0.026), 0, 0],
        rotation: [0, Math.PI / 2, 0]
      });
    }
    const block = new THREE.BoxGeometry(width * 0.62, 0.028, 0.075);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pieces.push({
        geometry: block,
        position: [0, Math.cos(a) * (radius - 0.003), Math.sin(a) * (radius - 0.003)],
        rotation: [a, 0, 0]
      });
    }
    return mergeGeometry(pieces);
  });
}

/// The alloy face of the wheel: a disc with five swept spokes between its
/// cut-out windows, extruded and bevelled so the spokes catch the light.
function rimGeometry() {
  return cached('rim', () => {
    const face = new THREE.Shape();
    const outline = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      outline.push([Math.cos(a) * 0.213, Math.sin(a) * 0.213]);
    }
    face.moveTo(outline[0][0], outline[0][1]);
    for (let i = 1; i < outline.length; i++) face.lineTo(outline[i][0], outline[i][1]);
    face.closePath();

    const r0 = 0.08;
    const r1 = 0.165;
    for (let i = 0; i < 5; i++) {
      const a0 = (i / 5) * Math.PI * 2 + 0.19;
      const a1 = ((i + 1) / 5) * Math.PI * 2 - 0.19;
      const hole = new THREE.Path();
      const steps = 6;
      let first = true;
      for (let k = 0; k <= steps; k++) {
        const a = a0 + (a1 - a0) * (k / steps);
        const x = Math.cos(a) * r0;
        const y = Math.sin(a) * r0;
        if (first) {
          hole.moveTo(x, y);
          first = false;
        } else {
          hole.lineTo(x, y);
        }
      }
      for (let k = steps; k >= 0; k--) {
        const a = a0 + (a1 - a0) * (k / steps);
        hole.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      }
      hole.closePath();
      face.holes.push(hole);
    }

    return new THREE.ExtrudeGeometry(face, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.007,
      bevelSegments: 2,
      steps: 1
    });
  });
}

function drumGeometry(width) {
  return cached(`drum/${width}`, () =>
    new THREE.CylinderGeometry(0.198, 0.198, width * 0.62, 20));
}

function hubGeometry() {
  return cached('hubcap', () => new THREE.CylinderGeometry(0.072, 0.078, 0.06, 16));
}

/// One wheel of a cart: the steering pivot in `wheels` and the spinning part
/// inside it, dressed with the treaded tyre, the alloy face, the dark drum
/// behind it and the hub cap in the middle.
export function wheel(wheels, x, z, width, mats) {
  const pivot = new THREE.Group();
  pivot.position.set(x, WHEEL_RADIUS, z);
  wheels.add(pivot);
  const spin = new THREE.Group();
  pivot.add(spin);
  const side = x < 0 ? -1 : 1;

  part(spin, tyreGeometry(width), mats.tyre);
  part(spin, rimGeometry(), mats.hub, [side * (width / 2 - 0.045), 0, 0], {
    rotation: [0, -side * Math.PI / 2, 0]
  });
  part(spin, drumGeometry(width), mats.dark, [0, 0, 0], {
    rotation: [0, 0, Math.PI / 2]
  });
  part(spin, hubGeometry(), mats.hub, [side * (width / 2 - 0.03), 0, 0], {
    rotation: [0, 0, Math.PI / 2]
  });
  // A wheel's pieces are merged where they share a finish: the tyre and the
  // drum in one dark mesh and the alloy face and its hub cap in one metal
  // one, so a wheel costs two draw calls between them rather than four.
  mergeModel(spin);
  return { pivot, spin };
}

/// Every wheel of a cart at once: two steering wheels up front and two
/// driving wheels at the back, the rear pair as wide as the cart's body
/// asks for.
export function wheelsOf(wheels, rearWidth, mats) {
  const front = [
    wheel(wheels, -WHEEL_X, FRONT_Z, 0.26, mats),
    wheel(wheels, WHEEL_X, FRONT_Z, 0.26, mats)
  ];
  const rear = [
    wheel(wheels, -WHEEL_X, REAR_Z, rearWidth, mats),
    wheel(wheels, WHEEL_X, REAR_Z, rearWidth, mats)
  ];
  return { front, rear };
}

// --- body fittings --------------------------------------------------------

/// The wheel arches: a flared dark arch over each wheel, wrapping from one
/// side of the axle over the top to the other, so the wheels sit in the body
/// rather than sticking out of a plain box. All four arches are merged into
/// one mesh, cached for each rear width a cart asks for.
export function fenders(parts, mats, rearWidth = 0.28) {
  const geometry = cached(`fenders/${rearWidth}`, () => {
    const arch = (width) => {
      const shape = new THREE.Shape();
      const outer = 0.44;
      const inner = 0.355;
      const a0 = -0.16;
      const a1 = Math.PI + 0.16;
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const a = a0 + (a1 - a0) * (i / steps);
        const x = Math.cos(a) * outer;
        const y = Math.sin(a) * outer;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      for (let i = steps; i >= 0; i--) {
        const a = a0 + (a1 - a0) * (i / steps);
        shape.lineTo(Math.cos(a) * inner, Math.sin(a) * inner);
      }
      shape.closePath();
      const bevel = 0.014;
      const depth = Math.max(0.02, width - bevel * 2);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
        steps: 1
      });
      geo.translate(0, 0, -depth / 2);
      return geo;
    };
    const frontArch = arch(0.34);
    const rearArch = arch(rearWidth + 0.1);
    const pieces = [];
    for (const side of [-1, 1]) {
      pieces.push({
        geometry: frontArch,
        position: [WHEEL_X * side, WHEEL_RADIUS, FRONT_Z],
        rotation: [0, Math.PI / 2, 0]
      });
      pieces.push({
        geometry: rearArch,
        position: [WHEEL_X * side, WHEEL_RADIUS, REAR_Z],
        rotation: [0, Math.PI / 2, 0]
      });
    }
    return mergeGeometry(pieces);
  });
  part(parts, geometry, mats.dark ?? mats.trim);
}

/// The step boards along the sills: a running board either side of the cart
/// between the wheels, with its brackets under it, merged into one mesh.
export function runningBoards(parts, mats) {
  const pieces = [];
  for (const side of [-1, 1]) {
    pieces.push({
      geometry: roundedBox(0.15, 0.05, 1.0, 0.025),
      position: [0.635 * side, 0.29, 0.04]
    });
    for (const z of [-0.34, 0.34]) {
      pieces.push({
        geometry: roundedBox(0.1, 0.04, 0.09, 0.015),
        position: [0.56 * side, 0.3, z]
      });
    }
  }
  mergePieces(parts, mats.dark ?? mats.trim, pieces);
}

/// The bench seat: a rounded cushion and backrest, the bolsters down the
/// sides of the cushion, a headrest at each place and a dark seat rail
/// under it, so the driver sits in a seat rather than on a plain box.
export function seat(parts, mats) {
  part(parts, roundedBox(1.0, 0.62, 0.14, 0.09), mats.seat, [0, 0.73, -0.2], {
    rotation: [-Math.PI / 2, 0, 0]
  });
  part(parts, roundedBox(1.0, 0.58, 0.15, 0.1), mats.seat, [0, 1.03, -0.5]);

  const cushioned = [];
  for (const side of [-1, 1]) {
    cushioned.push({
      geometry: roundedBox(0.08, 0.12, 0.54, 0.04),
      position: [0.465 * side, 0.84, -0.2]
    });
    cushioned.push({
      geometry: roundedBox(0.26, 0.2, 0.12, 0.06),
      position: [0.25 * side, 1.4, -0.5]
    });
  }
  mergePieces(parts, mats.seat, cushioned);

  mergePieces(parts, mats.dark ?? mats.trim, [
    { geometry: roundedBox(0.94, 0.07, 0.52, 0.02), position: [0, 0.625, -0.2] }
  ]);
}

/// The steering wheel: the column up from the floor and the wheel itself on
/// its rim, three spokes and its centre cap, merged into one mesh on its own
/// hub so the scene can turn it as the cart steers.
export function steering(parts, mats) {
  limb(parts, [-0.25, 0.88, 0.04], [-0.25, 1.22, 0.42], 0.032, mats.frame ?? mats.trim);
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.25, 1.22, 0.42);
  steeringWheel.rotation.x = -0.5;
  parts.add(steeringWheel);

  const wheelGeometry = cached('steerwheel', () => mergeGeometry([
    { geometry: new THREE.TorusGeometry(0.2, 0.032, 10, 28) },
    { geometry: new THREE.BoxGeometry(0.37, 0.04, 0.032) },
    { geometry: new THREE.BoxGeometry(0.04, 0.2, 0.032), position: [0, -0.1, 0] },
    { geometry: new THREE.CylinderGeometry(0.06, 0.06, 0.06, 14), rotation: [Math.PI / 2, 0, 0] }
  ]));
  part(steeringWheel, wheelGeometry, mats.trim);
  return steeringWheel;
}

/// The dash: a rounded dashboard across the cart under the windscreen, with
/// its gauge pod and two dials, the pedals down on the floor, the console
/// between the seats and the gear lever on it (or the drive selector on an
/// electric cart). Its small dark parts are merged into one mesh.
export function dashboard(parts, mats, { electric = false } = {}) {
  const dark = mats.dark ?? mats.trim;
  const pieces = [
    { geometry: roundedBox(1.0, 0.2, 0.2, 0.06), position: [0, 1.0, 0.3] },
    { geometry: roundedBox(0.94, 0.05, 0.16, 0.02), position: [0, 1.115, 0.29] },
    { geometry: roundedBox(0.4, 0.16, 0.1, 0.04), position: [-0.25, 1.15, 0.24] },
    { geometry: roundedBox(0.2, 0.12, 0.4, 0.04), position: [0.18, 0.8, 0.08] },
    {
      geometry: roundedBox(0.1, 0.15, 0.025, 0.012),
      position: [-0.39, 0.74, 0.42],
      rotation: [-0.3, 0, 0]
    },
    {
      geometry: roundedBox(0.1, 0.15, 0.025, 0.012),
      position: [-0.11, 0.74, 0.42],
      rotation: [-0.3, 0, 0]
    }
  ];
  if (!electric) {
    pieces.push({
      geometry: new THREE.CylinderGeometry(0.016, 0.02, 0.26, 8),
      position: [0.18, 0.94, 0.06],
      rotation: [0.34, 0, 0]
    });
  }
  mergePieces(parts, dark, pieces);

  // The two dials behind the wheel, their faces glowing faintly and their
  // needles resting dark over them.
  const gauge = material('#e6f2e2', 0.3, { emissive: '#7fdc98', emissiveIntensity: 0.3 });
  const dial = new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16);
  mergePieces(parts, gauge, [
    { geometry: dial, position: [-0.33, 1.15, 0.185], rotation: [Math.PI / 2, 0, 0] },
    { geometry: dial, position: [-0.17, 1.15, 0.185], rotation: [Math.PI / 2, 0, 0] }
  ]);
  mergePieces(parts, mats.accent ?? mats.trim, [
    {
      geometry: new THREE.BoxGeometry(0.012, 0.06, 0.012),
      position: [-0.32, 1.16, 0.172],
      rotation: [0, 0, 0.5]
    },
    {
      geometry: new THREE.BoxGeometry(0.012, 0.06, 0.012),
      position: [-0.18, 1.16, 0.172],
      rotation: [0, 0, -0.6]
    }
  ]);

  // The gear knob on the lever, or the round drive selector on an electric
  // cart, where a gear lever would not be.
  if (electric) {
    part(parts, new THREE.CylinderGeometry(0.05, 0.055, 0.04, 14), mats.accent ?? mats.trim, [
      0.18, 0.88, 0.1
    ]);
  } else {
    part(parts, new THREE.SphereGeometry(0.042, 12, 10), mats.accent ?? mats.trim, [
      0.18, 1.07, 0.02
    ]);
  }
}

/// The headlamps: the two glowing lenses, ringed in bright bezels with a
/// small amber indicator at the corner of each, so the nose has proper
/// lights rather than two bare bulbs.
export function headlamps(parts, mats) {
  const bezel = mats.hub ?? mats.trim;
  const indicator = mats.amber ?? mats.accent ?? mats.trim;
  for (const side of [-1, 1]) {
    part(parts, cached('headlens', () => new THREE.SphereGeometry(0.09, 14, 10)), mats.lamp, [
      0.36 * side, 0.62, 1.5
    ], { scale: [1, 0.8, 0.5] });
  }
  mergePieces(parts, bezel, [
    {
      geometry: cached('headring', () => new THREE.TorusGeometry(0.108, 0.022, 8, 22)),
      position: [-0.36, 0.62, 1.5]
    },
    {
      geometry: cached('headring', () => new THREE.TorusGeometry(0.108, 0.022, 8, 22)),
      position: [0.36, 0.62, 1.5]
    }
  ]);
  mergePieces(parts, indicator, [
    {
      geometry: cached('marker', () => new THREE.SphereGeometry(0.038, 10, 8)),
      position: [-0.49, 0.5, 1.495],
      scale: [1, 0.6, 0.45]
    },
    {
      geometry: cached('marker', () => new THREE.SphereGeometry(0.038, 10, 8)),
      position: [0.49, 0.5, 1.495],
      scale: [1, 0.6, 0.45]
    }
  ]);
}

/// The tail of a cart: the red tail lamps either side of the number plate,
/// the rear bumper under them and the exhaust pipe of a combustion cart
/// (an electric one runs silent), with the bumper and pipe merged into one
/// dark mesh. `z` is the rear face of the body the lamps go on.
export function rearLamps(parts, mats, { z = -1.3, y = 0.62, bumperZ = z, electric = false } = {}) {
  const dark = mats.dark ?? mats.trim;
  // A cart's own tail-lamp material when it has one, so the brake lights can
  // burn brighter without touching any other red on the body.
  const red = mats.tail ?? mats.red ?? mats.amber ?? mats.accent;
  const white = mats.white ?? mats.accent;

  mergePieces(parts, red, [-1, 1].map((side) => ({
    geometry: roundedBox(0.2, 0.11, 0.05, 0.03),
    position: [0.4 * side, y, z - 0.015]
  })));
  part(parts, roundedBox(0.36, 0.14, 0.03, 0.03), white, [0, y, z - 0.008]);

  const pieces = [
    { geometry: roundedBox(1.16, 0.1, 0.26, 0.03), position: [0, 0.32, bumperZ + 0.06] },
    { geometry: roundedBox(0.42, 0.19, 0.03, 0.02), position: [0, y, z + 0.004] }
  ];
  if (!electric) {
    pieces.push({
      geometry: new THREE.CylinderGeometry(0.04, 0.045, 0.34, 12),
      position: [0.36, 0.26, bumperZ + 0.04],
      rotation: [Math.PI / 2, 0, 0]
    });
  }
  mergePieces(parts, dark, pieces);
}

/// The windscreen between the canopy's front posts: a glass pane with its
/// top and bottom rails and its hinges on the posts, so the driver sits
/// behind glass rather than in the open air.
export function windscreen(parts, mats, z = 0.8) {
  part(parts, roundedBox(1.1, 1.34, 0.03, 0.03), mats.glass, [0, 1.6, z]);
  const trim = mats.frame ?? mats.dark ?? mats.trim;
  const hinges = [
    { geometry: roundedBox(1.14, 0.055, 0.06, 0.02), position: [0, 2.265, z] },
    { geometry: roundedBox(1.14, 0.05, 0.06, 0.02), position: [0, 0.935, z] }
  ];
  for (const side of [-1, 1]) {
    for (const y of [1.34, 1.86]) {
      hinges.push({
        geometry: roundedBox(0.08, 0.1, 0.09, 0.02),
        position: [0.56 * side, y, z]
      });
    }
  }
  mergePieces(parts, trim, hinges);
}

/// The door mirrors on either side of the canopy: a stalk out from the
/// front post and a rounded housing with its glass facing back at the
/// driver.
export function mirrors(parts, mats, z = 0.8) {
  const dark = mats.frame ?? mats.dark ?? mats.trim;
  const glass = mats.hub ?? mats.trim;
  const stalks = [];
  const panes = [];
  for (const side of [-1, 1]) {
    stalks.push({
      geometry: new THREE.CylinderGeometry(0.016, 0.02, 0.16, 8),
      position: [0.66 * side, 1.3, z - 0.02],
      rotation: [0, 0, 1.05 * side]
    });
    stalks.push({
      geometry: roundedBox(0.16, 0.12, 0.06, 0.03),
      position: [0.73 * side, 1.34, z - 0.06]
    });
    panes.push({
      geometry: roundedBox(0.12, 0.08, 0.02, 0.02),
      position: [0.73 * side, 1.34, z - 0.095]
    });
  }
  mergePieces(parts, dark, stalks);
  mergePieces(parts, glass, panes);
}

/// The canopy roof: a rounded roof panel over the cab with a dark visor
/// along its front edge and two raised ribs along its sides, so the roof
/// is shaped rather than a flat slab. The roof's own top stays flat over
/// the middle for a livery to sit on.
export function roofPanel(parts, mats, mat) {
  part(parts, roundedBox(1.5, 2.3, 0.07, 0.22), mat, [0, 2.33, -0.1], {
    rotation: [-Math.PI / 2, 0, 0]
  });
  const trim = mats.frame ?? mats.dark ?? mats.trim;
  mergePieces(parts, trim, [
    { geometry: roundedBox(1.34, 0.06, 0.12, 0.02), position: [0, 2.3, 1.03] }
  ]);
  const ribs = [];
  for (const side of [-1, 1]) {
    ribs.push({
      geometry: roundedBox(0.06, 0.025, 1.86, 0.012),
      position: [0.68 * side, 2.365, -0.1]
    });
  }
  mergePieces(parts, mat, ribs);
}

/// The canopy's four posts up from the body to the roof, rounded and
/// merged into one mesh.
export function canopyPosts(parts, mats) {
  const frame = mats.frame ?? mats.dark ?? mats.trim;
  const pieces = [];
  for (const side of [-1, 1]) {
    for (const z of [0.8, -1.0]) {
      pieces.push({
        geometry: roundedBox(0.085, 1.66, 0.085, 0.03),
        position: [0.6 * side, 1.48, z]
      });
    }
  }
  mergePieces(parts, frame, pieces);
}

/// The golf bag strapped behind the seat: the bag with its rim and side
/// pocket, and the club heads poking out of its mouth, each merged into
/// one mesh.
export function golfBag(parts, mats) {
  const bag = mats.accent ?? mats.paint;
  mergePieces(parts, bag, [
    {
      geometry: cached('bag', () => new THREE.CylinderGeometry(0.135, 0.155, 0.86, 16)),
      position: [0.35, 1.2, -1.0]
    },
    {
      geometry: cached('bagrim', () => new THREE.TorusGeometry(0.14, 0.022, 6, 18)),
      position: [0.35, 1.63, -1.0],
      rotation: [Math.PI / 2, 0, 0]
    },
    {
      geometry: roundedBox(0.12, 0.3, 0.2, 0.04),
      position: [0.49, 1.05, -1.0]
    }
  ]);

  const clubs = [
    { geometry: new THREE.CylinderGeometry(0.012, 0.014, 0.46, 8), position: [0.31, 1.84, -1.0], rotation: [0.1, 0, 0.08] },
    { geometry: new THREE.CylinderGeometry(0.012, 0.014, 0.5, 8), position: [0.38, 1.86, -1.03], rotation: [-0.08, 0, -0.05] },
    { geometry: new THREE.CylinderGeometry(0.012, 0.014, 0.44, 8), position: [0.35, 1.84, -0.94], rotation: [0.16, 0, 0] },
    { geometry: new THREE.SphereGeometry(0.05, 10, 8), position: [0.28, 2.07, -0.98], scale: [1.3, 0.75, 1] },
    { geometry: new THREE.SphereGeometry(0.05, 10, 8), position: [0.41, 2.11, -1.05], scale: [1.3, 0.75, 1] },
    { geometry: new THREE.SphereGeometry(0.05, 10, 8), position: [0.35, 2.06, -0.9], scale: [1.3, 0.75, 1] }
  ];
  mergePieces(parts, mats.hub ?? mats.trim, clubs);
}

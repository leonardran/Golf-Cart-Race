// A golf cart, built from primitives. It faces +Z. The group's rotation is its
// pitch and heading, applied in that order. The front wheels turn on their own
// pivots and all four spin, so the game can steer and roll them.
//
// The body rides on its springs over the wheels (see ./suspension.js): its
// parts are built in `parts`, the sprung body's own group, which the game
// heaves, pitches and rolls over the wheels with `setSuspension`, while the
// wheel pivots in `wheels` stay planted on the ground.
//
// createGolfCart(skin, liveries) builds one cart from src/models/skins.js:
// the body style gives it its silhouette — an open two seater, a cargo bed,
// a racing frame — and the skin its paintwork and the livery on its panels.
// A themed body style — the fire tender, the police patrol and the rest —
// is handed to src/models/themedCart.js, which builds it with the shape and
// fittings of its trade. `liveries` names the ones the clubhouse has sold,
// painted over the paint (see src/models/liveries.js).
//
// The detailed fittings every cart shares — the treaded wheels on spoked
// rims, the rounded seat, the dash and its dials, the steering wheel, the
// lamp bezels, the step boards and the wheel arches — are built in
// src/models/cartKit.js, so every cart in the game wears them.

import * as THREE from 'three';
import { material, part, limb, roundedBox, mergePieces, mergeModel } from './parts.js';
import { createSprings } from './suspension.js';
import { CART_SKINS } from './skins.js';
import { liveryTexture } from './livery.js';
import { liveryById } from './liveries.js';
import { createThemedCart, isThemedBody } from './themedCart.js';
import {
  WHEEL_RADIUS,
  wheelsOf,
  fenders,
  runningBoards,
  seat as buildSeat,
  steering as buildSteering,
  dashboard as buildDashboard,
  headlamps as buildHeadlamps,
  rearLamps,
  windscreen as buildWindscreen,
  mirrors as buildMirrors,
  roofPanel as buildRoof,
  canopyPosts,
  golfBag as buildGolfBag,
  undercarriage,
  chassisDetails
} from './cartKit.js';

export const CART_WHEEL_RADIUS = WHEEL_RADIUS;

/// Where the two headlamps sit in the cart's own space, in metres. The same
/// spot the lamps are built at below; the environment hangs its headlight
/// halo there.
export const HEADLIGHT_POSITIONS = [[-0.36, 0.62, 1.5], [0.36, 0.62, 1.5]];

/// Where the two tail lamps sit in the cart's own space, in metres: the
/// environment hangs the brake lights' red glow there while the brake is on.
export const TAIL_LIGHT_POSITIONS = [[-0.4, 0.72, -1.34], [0.4, 0.72, -1.34]];

export function createGolfCart(skin = CART_SKINS[0], liveries = []) {
  // A themed cart brings its own body and fittings: the name of its trade
  // is painted on the doors, and the liveries bought in the clubhouse go
  // over its paint as they do over any other.
  if (isThemedBody(skin.body)) {
    const built = createThemedCart(skin);
    const map = liveryTexture(skin.livery, skin);
    if (map) decorate(built.parts, map, built.anchors, ['side'], 0);
    addClubhouseLiveries(built.parts, skin, built.anchors, liveries);
    // The trade's own fittings are merged where they share a finish: a fire
    // tender or a police patrol costs a handful of draw calls between them
    // rather than one for every lamp, box and stripe it is built from.
    mergeModel(built.parts);
    return {
      group: built.group,
      wheels: built.wheels,
      body: built.body,
      parts: built.parts,
      setSuspension: built.setSuspension,
      steeringWheel: built.steeringWheel,
      headlightMaterial: built.headlightMaterial,
      tailLightMaterial: built.tailLightMaterial,
      frontPivots: built.frontPivots,
      spins: built.spins
    };
  }

  // The cart's sprung frame: the body's parts are built in `parts` and the
  // wheel pivots in `wheels`, which stays on the ground while the body
  // heaves and leans on its springs.
  const springs = createSprings();
  const { group, wheels, parts } = springs;

  const paint = material(skin.paint, 0.35);
  const trim = material(skin.trim, 0.5);
  const seat = material(skin.seat, 0.8);
  const roof = material(skin.roof, 0.7);
  const frame = material(skin.trim, 0.4, { metalness: 0.4 });
  const accent = material(skin.accent, 0.45);
  const tyre = material('#161616', 0.9);
  const hub = material('#cfd3d8', 0.25, { metalness: 0.6 });
  const lamp = material('#fff8d6', 0.2, { emissive: '#ffe9a0', emissiveIntensity: 0.4 });
  const glass = material('#bfe8f5', 0.15, { transparent: true, opacity: 0.45 });
  const beacon = material('#ffb703', 0.4, { emissive: '#ff9f1c', emissiveIntensity: 0.8 });
  const white = material('#f4f5f2', 0.5);
  const red = material('#d62828', 0.4, { emissive: '#ff2a2a', emissiveIntensity: 0.5 });
  // The tail lamps' own red, kept apart from any other red on the body so
  // the brake lights can burn brighter when the brake is held.
  const tail = material('#d62828', 0.4, { emissive: '#ff2a2a', emissiveIntensity: 0.45 });
  const electric = Boolean(skin.electric);
  const mats = {
    paint, trim, seat, roof, frame, accent, tyre, hub,
    dark: trim, white, red, tail, amber: beacon, glass, lamp, electric
  };

  // Chassis, nose and cowl, shared by every body style. The chassis stays a
  // clean slab so the liveries on its flanks sit flat; the nose is rounded,
  // and the grille, lamps and bumper dress it.
  part(parts, roundedBox(1.15, 0.32, 2.3, 0.05), paint, [0, 0.5, 0]);
  part(parts, roundedBox(1.1, 0.45, 0.6, 0.06), paint, [0, 0.62, 1.2]);
  part(parts, roundedBox(1.1, 0.15, 0.34, 0.05), trim, [0, 0.86, 0.55]);

  buildHeadlamps(parts, mats);
  buildSeat(parts, mats);
  const steeringWheel = buildSteering(parts, mats);
  buildDashboard(parts, mats, { electric });
  runningBoards(parts, mats);
  undercarriage(parts, mats);
  // The coachwork's own details — door shut lines, bonnet creases and latch,
  // door handles and filler cap — on the two road bodies; the racer wears
  // its own aero fittings instead.
  if (skin.body !== 'racer') chassisDetails(parts, mats);

  // The front bumper: a rounded dark bar with a bright insert, and the
  // overriders a two seater and a utility cart carry.
  if (skin.body === 'racer') {
    mergePieces(parts, trim, [
      { geometry: roundedBox(1.24, 0.06, 0.32, 0.03), position: [0, 0.3, 1.52] }
    ]);
  } else {
    const bumper = [
      { geometry: roundedBox(1.18, 0.12, 0.15, 0.04), position: [0, 0.31, 1.49] }
    ];
    for (const side of [-1, 1]) {
      bumper.push({
        geometry: roundedBox(0.075, 0.24, 0.14, 0.025),
        position: [0.38 * side, 0.34, 1.54]
      });
    }
    mergePieces(parts, trim, bumper);
    mergePieces(parts, hub, [
      { geometry: roundedBox(0.96, 0.045, 0.04, 0.02), position: [0, 0.31, 1.565] }
    ]);

    // The grille between the lamps: the dark mouth with its bright slats
    // and the round badge in the middle.
    mergePieces(parts, trim, [
      { geometry: roundedBox(0.56, 0.2, 0.05, 0.04), position: [0, 0.62, 1.5] }
    ]);
    const slats = [];
    for (const y of [0.56, 0.62, 0.68]) {
      slats.push({ geometry: roundedBox(0.46, 0.028, 0.03, 0.012), position: [0, y, 1.525] });
    }
    mergePieces(parts, hub, slats);
    part(parts, new THREE.SphereGeometry(0.05, 10, 8), accent, [0, 0.62, 1.54], {
      scale: [1, 1, 0.5]
    });
  }

  // Behind the seat: a rounded body panel on the two seaters, an open cargo
  // bed on the groundskeeper's cart.
  let rearZ = -1.3;
  let rearY = 0.72;
  let bumperZ = -1.3;
  if (skin.body === 'utility') {
    // The cargo bed: a rounded floor and its low rails, the tool box and a
    // crate strapped down in the back.
    part(parts, roundedBox(1.15, 1.1, 0.12, 0.06), paint, [0, 0.66, -0.95], {
      rotation: [-Math.PI / 2, 0, 0]
    });
    for (const side of [-1, 1]) {
      part(parts, roundedBox(0.08, 1.08, 0.36, 0.05), paint, [0.545 * side, 0.84, -0.95], {
        rotation: [-Math.PI / 2, 0, 0]
      });
    }
    for (const z of [-0.4, -1.47]) {
      part(parts, roundedBox(1.15, 0.36, 0.08, 0.05), paint, [0, 0.84, z]);
    }
    part(parts, roundedBox(0.5, 0.28, 0.4, 0.05), trim, [-0.27, 0.86, -0.9]);
    mergePieces(parts, hub, [
      { geometry: roundedBox(0.3, 0.035, 0.06, 0.012), position: [-0.27, 1.01, -0.9] }
    ]);
    part(parts, roundedBox(0.36, 0.26, 0.34, 0.04), accent, [0.3, 0.85, -0.985]);
    mergePieces(parts, trim, [
      { geometry: roundedBox(0.06, 0.3, 0.06, 0.012), position: [-0.47, 0.82, -0.9] },
      { geometry: roundedBox(0.06, 0.3, 0.06, 0.012), position: [-0.07, 0.82, -0.9] }
    ]);
    // The bed floor's ribs, the tailgate's hinges and latch, the tow hitch
    // under the tail and a rake left leaning in the bed.
    const ribs = [];
    for (const x of [-0.36, -0.12, 0.12, 0.36]) {
      ribs.push({ geometry: roundedBox(0.07, 0.02, 0.86, 0.01), position: [x, 0.73, -0.95] });
    }
    mergePieces(parts, mats.dark ?? trim, ribs);
    mergePieces(parts, hub, [
      { geometry: roundedBox(0.1, 0.06, 0.03, 0.012), position: [-0.42, 0.68, -1.515] },
      { geometry: roundedBox(0.1, 0.06, 0.03, 0.012), position: [0.42, 0.68, -1.515] },
      { geometry: roundedBox(0.16, 0.05, 0.03, 0.012), position: [0, 0.99, -1.516] },
      { geometry: roundedBox(0.3, 0.03, 0.04, 0.012), position: [0, 0.945, -1.532] },
      { geometry: new THREE.SphereGeometry(0.05, 10, 8), position: [0, 0.345, -1.43] }
    ]);
    limb(parts, [0, 0.3, -1.18], [0, 0.3, -1.41], 0.03, hub);
    // The rake stood up in the bed's rear corner, leaning on the canopy post.
    limb(parts, [-0.42, 0.78, -1.38], [-0.38, 1.66, -0.97], 0.022, frame);
    part(parts, roundedBox(0.36, 0.05, 0.055, 0.015), trim, [-0.38, 1.67, -0.96]);
    rearZ = -1.51;
    rearY = 0.84;
    bumperZ = -1.16;
  } else {
    // The rounded trunk behind the seat, with the bright strip along its
    // top and the luggage rack over it on a two seater.
    part(parts, roundedBox(1.15, 0.9, 0.6, 0.14), paint, [0, 0.7, -0.85], {
      rotation: [-Math.PI / 2, 0, 0]
    });
    mergePieces(parts, hub, [
      { geometry: roundedBox(0.92, 0.035, 0.04, 0.015), position: [0, 0.96, -1.3] }
    ]);
    if (skin.body !== 'racer') {
      const rack = [];
      for (const side of [-1, 1]) {
        rack.push({ geometry: roundedBox(0.035, 0.035, 0.74, 0.012), position: [0.37 * side, 1.07, -0.86] });
      }
      for (const z of [-0.53, -1.19]) {
        rack.push({ geometry: roundedBox(0.78, 0.035, 0.035, 0.012), position: [0, 1.07, z] });
        for (const side of [-1, 1]) {
          rack.push({ geometry: roundedBox(0.03, 0.1, 0.03, 0.012), position: [0.37 * side, 1.015, z] });
        }
      }
      mergePieces(parts, hub, rack);
      // The bright line along each flank above the doors.
      mergePieces(parts, accent, [
        { geometry: roundedBox(0.02, 0.025, 2.1, 0.01), position: [-0.578, 0.675, 0] },
        { geometry: roundedBox(0.02, 0.025, 2.1, 0.01), position: [0.578, 0.675, 0] }
      ]);
    }
  }

  // The racing cart's own bodywork: the low skirts and side vents, the roll
  // hoop behind the driver, the aero screen in front of the wheel and the
  // wing over its tail.
  if (skin.body === 'racer') {
    for (const side of [-1, 1]) {
      part(parts, roundedBox(0.06, 0.1, 1.6, 0.025), accent, [0.585 * side, 0.37, 0.05]);
      part(parts, roundedBox(0.04, 0.18, 0.42, 0.02), trim, [0.588 * side, 0.56, -0.7]);
      limb(parts, [0.5 * side, 0.7, -0.62], [0.5 * side, 1.98, -0.58], 0.045, frame);
      limb(parts, [0.5 * side, 0.98, -1.12], [0.5 * side, 1.98, -0.58], 0.035, frame);
      limb(parts, [0.44 * side, 1.0, -1.15], [0.44 * side, 1.42, -1.3], 0.032, trim);
    }
    limb(parts, [-0.5, 1.98, -0.58], [0.5, 1.98, -0.58], 0.045, frame);
    part(parts, roundedBox(0.96, 0.44, 0.04, 0.04), glass, [0, 1.08, 0.68], {
      rotation: [-0.2, 0, 0]
    });
    mergePieces(parts, hub, [
      { geometry: roundedBox(0.98, 0.04, 0.05, 0.02), position: [0, 1.3, 0.635], rotation: [-0.2, 0, 0] }
    ]);
    part(parts, roundedBox(1.3, 0.06, 0.38, 0.045), accent, [0, 1.45, -1.33]);
    for (const side of [-1, 1]) {
      part(parts, roundedBox(0.05, 0.2, 0.44, 0.025), trim, [0.66 * side, 1.45, -1.33]);
    }
    mergePieces(parts, trim, [
      { geometry: roundedBox(1.06, 0.1, 0.3, 0.035), position: [0, 0.36, -1.2] }
    ]);

    // The roll hoop's foam padding, the diffuser fins and exhausts under the
    // tail, the canards on the nose, the air intake ahead of the bonnet's
    // artwork and the polished filler cap on the rear quarter.
    mergePieces(parts, trim, [
      { geometry: roundedBox(0.66, 0.09, 0.09, 0.035), position: [0, 1.98, -0.58] },
      { geometry: roundedBox(0.3, 0.05, 0.18, 0.022), position: [0, 0.852, 1.42] },
      { geometry: new THREE.CylinderGeometry(0.023, 0.023, 0.02, 10), position: [0.19, 0.3, -1.315], rotation: [Math.PI / 2, 0, 0] },
      { geometry: new THREE.CylinderGeometry(0.023, 0.023, 0.02, 10), position: [-0.19, 0.3, -1.315], rotation: [Math.PI / 2, 0, 0] }
    ]);
    for (const x of [-0.4, -0.14, 0.14, 0.4]) {
      part(parts, roundedBox(0.025, 0.1, 0.24, 0.01), trim, [x, 0.29, -1.22]);
    }
    for (const side of [-1, 1]) {
      limb(parts, [0.19 * side, 0.28, -0.95], [0.19 * side, 0.3, -1.31], 0.028, hub);
      part(parts, roundedBox(0.16, 0.025, 0.2, 0.01), accent, [0.54 * side, 0.46, 1.34], {
        rotation: [0, 0, 0.16 * side]
      });
    }
    mergePieces(parts, accent, [
      { geometry: roundedBox(0.08, 0.014, 0.16, 0.008), position: [0, 0.881, 1.42] }
    ]);
    part(parts, new THREE.CylinderGeometry(0.048, 0.048, 0.02, 14), hub, [0.58, 0.62, -1.05], {
      rotation: [0, 0, Math.PI / 2]
    });
  }

  // The motor: the racing cart travels light, the rest carry their bag and
  // clubs strapped behind the seat.
  if (skin.body !== 'racer') buildGolfBag(parts, mats);

  // The tail: the red lamps, the plate, the rear bumper and, on a combustion
  // cart, the exhaust.
  rearLamps(parts, mats, { z: rearZ, y: rearY, bumperZ, electric });

  // The canopy, roof and windscreen over the cab, or the racing cart's roll
  // hoop alone. The roof is a panel a livery may be painted on.
  let roofAnchor = null;
  if (skin.body !== 'racer') {
    canopyPosts(parts, mats);
    buildRoof(parts, mats, roof);
    roofAnchor = { y: 2.367, z: -0.1, width: 1.3, height: 0.5 };
    buildWindscreen(parts, mats);
    buildMirrors(parts, mats);
    if (skin.body === 'utility') {
      part(parts, new THREE.CylinderGeometry(0.07, 0.085, 0.12, 12), beacon, [0, 2.42, 0.42]);
    }
  }

  // Wheels, wheel arches and the panels a livery may go on.
  const rearWidth = skin.body === 'racer' ? 0.36 : 0.26;
  fenders(parts, mats, rearWidth);
  const { front, rear } = wheelsOf(wheels, rearWidth, mats);

  // The panels a livery may go on, in the cart's own space: a box each the
  // artwork has to fit inside, so it never reaches past an edge of the paint.
  const anchors = {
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
  };
  addLivery(parts, skin, anchors);
  addClubhouseLiveries(parts, skin, anchors, liveries);
  // The body's fittings are merged where they share a finish — the paint,
  // trim, seat, roof and fittings in one vertex-coloured mesh, the metal in
  // another — so a cart costs a handful of draw calls for its body rather
  // than one for every panel and bolt it is built from. The lamps, the glass
  // and the liveries keep their own materials: the first glow after dark and
  // the others show the artwork painted on them.
  mergeModel(parts);

  return {
    group,
    wheels,
    body: springs.body,
    parts,
    setSuspension: springs.setSuspension,
    steeringWheel,
    // The headlamp and tail-lamp materials, shared by both lamps of each
    // pair, so the time of day can brighten the headlights together and the
    // brake light both tail lamps at once (in src/environment.js).
    headlightMaterial: lamp,
    tailLightMaterial: tail,
    frontPivots: front.map((wheel) => wheel.pivot),
    spins: [...front, ...rear].map((wheel) => wheel.spin)
  };
}

/// Paints the liveries the clubhouse has sold over the cart's paint: each on
/// the panels it dresses, a hair further out than the livery the cart ships
/// in, so two of them never sit in the same plane.
function addClubhouseLiveries(group, skin, anchors, liveries) {
  let layer = 1;
  for (const id of liveries) {
    const livery = liveryById(id);
    if (!livery) continue;
    decorate(group, livery.draw(skin), anchors, livery.panels, LAYER_LIFT * layer++);
  }
}

// How far a livery the clubhouse sells is held off the paint the cart ships
// in: a few millimetres, enough that two decals never fight for the same
// pixel and small enough that neither reads as floating off the cart.
const LAYER_LIFT = 0.003;

/// Paints the livery the cart ships in: one texture on both doors, the
/// tailgate, the bonnet and the roof, each shrunk to fit its panel.
function addLivery(group, skin, anchors) {
  const map = liveryTexture(skin.livery, skin);
  if (!map) return;
  decorate(group, map, anchors, ['side', 'rear', 'hood', 'roof'], 0);
}

/// Paints one livery's artwork onto the cart's paint, on the panels it
/// dresses: both doors ('side'), the tailgate ('rear'), the bonnet ('hood')
/// and the roof ('roof') — the bonnet's when the cart has no roof, which is
/// where the racer's stripes and number go. Each panel takes the whole
/// artwork shrunk to fit inside it, held `lift` metres off the paint.
function decorate(group, map, anchors, panels, lift) {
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

  // A livery's panels all show the one artwork and merge into a single
  // mesh between them, so the doors, tailgate, bonnet and roof cost one draw
  // call rather than one each.
  const pieces = [];
  const upright = (panel, x, y, z, turn) => {
    const { width, height } = fit(panel);
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.y = turn;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), decal);
    holder.add(mesh);
    holder.updateMatrixWorld(true);
    pieces.push({ geometry: mesh.geometry, matrix: mesh.matrixWorld.clone() });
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
    holder.updateMatrixWorld(true);
    pieces.push({ geometry: mesh.geometry, matrix: mesh.matrixWorld.clone() });
  };

  if (panels.includes('side')) {
    for (const side of [-1, 1]) {
      upright(anchors.side, (anchors.side.x + lift) * side, anchors.side.y, anchors.side.z, (Math.PI / 2) * side);
    }
  }
  if (panels.includes('rear')) {
    upright(anchors.rear, 0, anchors.rear.y, anchors.rear.z - lift, Math.PI);
  }
  if (panels.includes('hood')) {
    flat(anchors.hood, anchors.hood.y + lift, anchors.hood.z);
  }
  if (panels.includes('roof') && anchors.roof) {
    flat(anchors.roof, anchors.roof.y + lift, anchors.roof.z);
  } else if (panels.includes('roof') && !panels.includes('hood')) {
    flat(anchors.hood, anchors.hood.y + lift, anchors.hood.z);
  }
  if (pieces.length > 0) mergePieces(group, decal, pieces);
}

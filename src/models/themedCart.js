// The themed carts: a fire tender, a police patrol, an ambulance, the
// maintenance cart, the ice cream van, the ranger jeep, the recycling cart,
// the mail van, the airport tug, the hotdog van, the greenkeeper's mower cart,
// the tow truck, the movie pack's carts and the brand car pack's carts (the
// Tesla and the Lynk & Co electric among them). Each is built from the same
// primitives and on the same chassis and wheels src/models/golfCart.js
// builds, with the body, the fittings and the load of its own trade, so the
// carts read apart by their shape rather than by paint alone.
//
// src/models/golfCart.js hands a themed skin here and takes back the group
// and the panels a livery is painted on. The greenkeeper and the tow truck
// are the NPCs': their skins are kept off the player's list in
// src/models/skins.js, and the rivals drive them.

import * as THREE from 'three';
import { material, part, limb, roundedBox, mergePieces } from './parts.js';
import { createSprings } from './suspension.js';
import {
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
  undercarriage,
  chassisDetails
} from './cartKit.js';

/// Builds one themed cart: the group, its steering wheel, the headlamp
/// material, the front pivots and every wheel's spin, and the panels a
/// livery may be painted on — the same things src/models/golfCart.js hands
/// back for a plain cart.
export function createThemedCart(skin) {
  // The cart's sprung frame (see ./suspension.js): the trade's body goes in
  // `parts`, which heaves and leans on its springs, and the wheel pivots in
  // `wheels`, which stays planted on the ground.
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
  const steel = material('#c9ccd1', 0.3, { metalness: 0.6 });
  const dark = material('#2b2f36', 0.7);
  const white = material('#f4f5f2', 0.5);
  const red = material('#d62828', 0.4, { emissive: '#ff2a2a', emissiveIntensity: 0.5 });
  // The tail lamps' own red: the brake light burns it brighter when the
  // brake is held, without touching the red painted elsewhere on the body.
  const tail = material('#d62828', 0.4, { emissive: '#ff2a2a', emissiveIntensity: 0.45 });
  const blue = material('#2f6fe0', 0.4, { emissive: '#2f6fe0', emissiveIntensity: 0.5 });
  const amber = material('#ffb703', 0.4, { emissive: '#ff9f1c', emissiveIntensity: 0.8 });
  const wood = material('#b98552', 0.75);
  const tan = material('#e6c48a', 0.7);
  const green = material('#3f7a3f', 0.6);
  const orange = material('#f08a24', 0.5);
  // The carts of the brand pack bring their own fittings: a dark tinted
  // glass for their canopies, a bright chrome for their trim, and a soft
  // green glow for the charge port the electric Tesla and Lynk & Co wear.
  const smoke = material('#1c252e', 0.2, { transparent: true, opacity: 0.72 });
  const chrome = material('#dfe3e8', 0.18, { metalness: 0.75 });
  const volt = material('#3ddc97', 0.4, { emissive: '#2ecf8c', emissiveIntensity: 0.7 });

  const box = (w, h, d, mat, x, y, z, rotation) =>
    part(parts, new THREE.BoxGeometry(w, h, d), mat, [x, y, z], { rotation });
  const ball = (r, mat, x, y, z, scale, rotation) =>
    part(parts, new THREE.SphereGeometry(r, 14, 10), mat, [x, y, z], { scale, rotation });
  const drum = (rTop, rBot, h, mat, x, y, z, rotation, seg = 14) =>
    part(parts, new THREE.CylinderGeometry(rTop, rBot, h, seg), mat, [x, y, z], { rotation });
  const cone = (r, h, mat, x, y, z, rotation) =>
    part(parts, new THREE.ConeGeometry(r, h, 14), mat, [x, y, z], { rotation });
  const ring = (r, tube, mat, x, y, z, rotation) =>
    part(parts, new THREE.TorusGeometry(r, tube, 8, 20), mat, [x, y, z], { rotation });
  const bar = (from, to, radius, mat) => limb(parts, from, to, radius, mat);

  const electric = Boolean(skin.electric);
  const mats = {
    paint, trim, seat, roof, frame, accent, tyre, hub, lamp, glass, steel, dark,
    white, red, tail, blue, amber, wood, tan, green, orange, smoke, chrome, volt, electric
  };

  // The chassis, nose and bumper every themed cart is built on: the chassis
  // stays a clean slab so the name painted on its flanks sits flat, the nose
  // is rounded, and the lamps, bezels, seat, steering wheel, dash, dials and
  // step boards are the ones every cart in the game wears (see cartKit.js).
  part(parts, roundedBox(1.15, 0.32, 2.3, 0.05), paint, [0, 0.5, 0]);
  part(parts, roundedBox(1.1, 0.45, 0.6, 0.06), paint, [0, 0.62, 1.2]);
  part(parts, roundedBox(1.1, 0.15, 0.34, 0.05), trim, [0, 0.86, 0.55]);
  part(parts, roundedBox(1.2, 0.12, 0.15, 0.04), trim, [0, 0.31, 1.49]);
  mergePieces(parts, steel, [
    { geometry: roundedBox(0.98, 0.045, 0.04, 0.02), position: [0, 0.31, 1.565] }
  ]);

  buildHeadlamps(parts, mats);
  buildSeat(parts, mats);
  const steeringWheel = buildSteering(parts, mats);
  buildDashboard(parts, mats, { electric });
  // The chassis under every themed body: its axles, springs and battery,
  // and the shut lines, bonnet creases and handles the trade's own panels
  // leave showing.
  undercarriage(parts, mats);
  chassisDetails(parts, mats, { crease: false, latch: false, cap: false });

  // Wheels, wheel arches and the trade's body: every cart gets the treaded
  // wheels and the step boards, and the wheel arches unless its own body
  // covers the wheels (the space carts).
  const rearWidth = ['ranger', 'volvo', 'jeep'].includes(skin.body) ? 0.38 : 0.28;
  const bareWheels = ['lunar', 'mars', 'shuttle', 'crawler'].includes(skin.body);
  if (!bareWheels) fenders(parts, mats, rearWidth);
  if (skin.body !== 'crawler') runningBoards(parts, mats);
  const { front, rear } = wheelsOf(wheels, rearWidth, mats);

  // The panels a livery is painted on, in the cart's own space: the doors,
  // the tailgate, the bonnet and the roof the cart's canopy carries.
  let roofAnchor = null;
  const anchors = {
    side: { x: 0.581, y: 0.5, z: 0.05, width: 0.92, height: 0.3 },
    rear: { z: -1.306, y: 0.72, width: 0.95, height: 0.42 },
    hood: { y: 0.852, z: 1.2, width: 0.7, height: 0.26 },
    get roof() {
      return roofAnchor;
    }
  };

  // The canopy: the four posts up from the chassis, the rounded roof with
  // its visor and ribs, the windscreen between the posts and the mirrors
  // on them, the roof a panel to paint on.
  const canopy = (mat = roof) => {
    canopyPosts(parts, mats);
    buildRoof(parts, mats, mat);
    roofAnchor = { y: 2.367, z: -0.1, width: 1.3, height: 0.5 };
    buildWindscreen(parts, mats);
    buildMirrors(parts, mats);
  };

  // A striped awning in place of the canopy roof: the strips of the ice
  // cream van and the hotdog stand side by side, merged into two meshes,
  // over the same posts, windscreen and mirrors.
  const awning = (first, second) => {
    canopyPosts(parts, mats);
    const strips = 8;
    const width = 1.5 / strips;
    const even = [];
    const odd = [];
    for (let i = 0; i < strips; i++) {
      const x = -0.75 + width * (i + 0.5);
      const piece = {
        geometry: roundedBox(width, 2.3, 0.07, 0.02),
        position: [x, 2.33, -0.1],
        rotation: [-Math.PI / 2, 0, 0]
      };
      (i % 2 === 0 ? even : odd).push(piece);
    }
    mergePieces(parts, first, even);
    mergePieces(parts, second, odd);
    roofAnchor = { y: 2.37, z: -0.1, width: 1.3, height: 0.5 };
    buildWindscreen(parts, mats);
    buildMirrors(parts, mats);
  };

  // The box body behind the seat the vans share: a rounded body with its
  // tail lamps, plate and rear bumper.
  const vanBody = (mat = paint) => {
    part(parts, roundedBox(1.15, 0.9, 0.6, 0.12), mat, [0, 0.7, -0.85], {
      rotation: [-Math.PI / 2, 0, 0]
    });
    rearLamps(parts, mats, { z: -1.3, y: 0.62, electric });
  };

  // The cargo bed the working carts share: a rounded bed and its low
  // rails, with the tail lamps on the tail.
  const cargoBed = (mat = paint) => {
    part(parts, roundedBox(1.15, 1.1, 0.12, 0.06), mat, [0, 0.66, -0.95], {
      rotation: [-Math.PI / 2, 0, 0]
    });
    for (const side of [-1, 1]) {
      part(parts, roundedBox(0.08, 1.08, 0.38, 0.05), mat, [0.54 * side, 0.84, -0.95], {
        rotation: [-Math.PI / 2, 0, 0]
      });
    }
    for (const z of [-0.4, -1.47]) {
      part(parts, roundedBox(1.15, 0.38, 0.08, 0.05), mat, [0, 0.84, z]);
    }
    rearLamps(parts, mats, { z: -1.51, y: 0.84, bumperZ: -1.16, electric });
  };

  // The light bar a rescue cart carries on its roof: a rail and two lamps.
  const lightBar = (z, left, right) => {
    box(0.72, 0.07, 0.16, trim, 0, 2.42, z);
    ball(0.07, left, -0.2, 2.49, z, [1, 0.8, 1]);
    ball(0.07, right, 0.2, 2.49, z, [1, 0.8, 1]);
  };

  const build = THEMES[skin.body];
  if (build) {
    build({
      box, ball, drum, cone, ring, bar, canopy, awning, vanBody, cargoBed, lightBar,
      paint, trim, seat, roof, frame, accent, steel, dark, white, red, blue, amber,
      wood, tan, green, orange, glass, smoke, chrome, volt, tyre, hub
    });
  }

  return {
    group,
    wheels,
    body: springs.body,
    parts,
    setSuspension: springs.setSuspension,
    steeringWheel,
    headlightMaterial: lamp,
    tailLightMaterial: tail,
    frontPivots: front.map((wheel) => wheel.pivot),
    spins: [...front, ...rear].map((wheel) => wheel.spin),
    anchors
  };
}

// Each trade's cart: the body, the roof and the load that give it its own
// silhouette. The shared chassis, seat, wheel and lamps are already built.
const THEMES = {
  /// The fire tender: bull bar, light bar, ladder racked on the roof, and
  /// the water tank with its hose reel behind the seat.
  fire(c) {
    c.canopy();
    c.vanBody();
    for (const side of [-1, 1]) c.bar([0.3 * side, 0.28, 1.62], [0.3 * side, 0.98, 1.62], 0.035, c.steel);
    c.bar([-0.34, 0.56, 1.62], [0.34, 0.56, 1.62], 0.035, c.steel);
    c.bar([-0.34, 0.88, 1.62], [0.34, 0.88, 1.62], 0.035, c.steel);
    c.lightBar(0.78, c.red, c.blue);
    for (const z of [0.45, -0.85]) c.box(1.1, 0.05, 0.08, c.steel, 0, 2.39, z);
    for (const side of [-1, 1]) {
      c.bar([0.16 * side, 2.44, -1.08], [0.16 * side, 2.44, 0.7], 0.024, c.steel);
    }
    for (let i = 0; i < 6; i++) {
      const z = -0.98 + i * 0.32;
      c.bar([-0.16, 2.44, z], [0.16, 2.44, z], 0.016, c.steel);
    }
    c.drum(0.22, 0.22, 0.84, c.paint, 0, 1.02, -0.98, [0, 0, Math.PI / 2]);
    c.drum(0.15, 0.15, 0.14, c.dark, -0.32, 0.94, -0.66, [0, 0, Math.PI / 2]);
    c.ring(0.14, 0.05, c.dark, 0.32, 0.94, -0.66, [0, Math.PI / 2, 0]);
  },

  /// The patrol cart: light bar, the mesh cage over the back and the whip
  /// antenna, with its push bar.
  police(c) {
    c.canopy();
    c.vanBody();
    c.lightBar(0.78, c.blue, c.red);
    for (const z of [0.45, -0.85]) c.box(1.1, 0.05, 0.08, c.steel, 0, 2.39, z);
    // The cage over the back: four corner posts and the bars between them.
    for (const side of [-1, 1]) {
      for (const z of [-0.42, -1.28]) {
        c.bar([0.48 * side, 0.72, z], [0.48 * side, 1.96, z], 0.025, c.dark);
      }
    }
    for (const y of [1.2, 1.6, 1.96]) {
      for (const side of [-1, 1]) c.bar([0.48 * side, y, -0.42], [0.48 * side, y, -1.28], 0.02, c.dark);
      c.bar([-0.48, y, -1.28], [0.48, y, -1.28], 0.02, c.dark);
    }
    for (const x of [-0.24, 0, 0.24]) c.bar([x, 0.72, -1.28], [x, 1.96, -1.28], 0.015, c.dark);
    // The whip antenna up from the back corner.
    c.bar([0.52, 1.9, -1.2], [0.52, 3.05, -1.28], 0.012, c.dark);
    for (const side of [-1, 1]) c.bar([0.32 * side, 0.3, 1.6], [0.32 * side, 0.86, 1.6], 0.03, c.dark);
  },

  /// The ambulance: light bar, the stretcher riding behind the seat with
  /// its patient, and the green stripe down the doors.
  ambulance(c) {
    c.canopy();
    c.vanBody();
    c.lightBar(0.78, c.blue, c.white);
    for (const side of [-1, 1]) c.box(0.04, 0.1, 2.1, c.accent, 0.59 * side, 0.74, 0);
    // The stretcher over the back: a platform on its legs, the mattress on
    // it and the patient under an orange blanket.
    for (const z of [-0.55, -1.3]) {
      for (const side of [-1, 1]) c.bar([0.34 * side, 0.72, z], [0.34 * side, 0.98, z], 0.022, c.steel);
    }
    c.box(0.8, 0.05, 0.95, c.steel, 0, 0.98, -0.92);
    c.box(0.72, 0.08, 0.86, c.white, 0, 1.05, -0.92);
    c.box(0.5, 0.12, 0.58, c.orange, 0, 1.15, -0.98);
    c.ball(0.11, c.tan, 0, 1.16, -0.66);
    for (const side of [-1, 1]) c.bar([0.38 * side, 1.02, -1.38], [0.38 * side, 1.22, -1.38], 0.02, c.steel);
  },

  /// The maintenance cart: cargo bed, the wooden rack across the roof with
  /// its cone, and the crates and hazard plate it carries.
  maintenance(c) {
    c.canopy();
    c.cargoBed();
    for (const z of [0.55, -0.7]) c.box(1.16, 0.06, 0.1, c.wood, 0, 2.39, z);
    for (const x of [-0.42, -0.14, 0.14, 0.42]) c.box(0.12, 0.05, 1.7, c.wood, x, 2.43, -0.1);
    c.cone(0.12, 0.34, c.orange, 0.34, 2.6, 0.45);
    c.box(0.3, 0.03, 0.3, c.white, 0.34, 2.46, 0.45);
    c.box(0.4, 0.34, 0.55, c.dark, -0.25, 0.88, -1.02);
    c.box(0.42, 0.05, 0.57, c.steel, -0.25, 1.07, -1.02);
    c.box(0.34, 0.26, 0.3, c.accent, 0.3, 0.84, -0.98);
    c.box(1.12, 0.1, 0.04, c.amber, 0, 0.56, 1.51);
  },

  /// The ice cream van: the striped awning, the cone up on the roof, the
  /// freezer chest behind the seat and the serving counter.
  icecream(c) {
    c.awning(c.accent, c.white);
    c.vanBody(c.white);
    c.box(1.16, 0.06, 0.9, c.accent, 0, 0.74, -0.85);
    c.box(0.98, 0.46, 0.62, c.paint, 0, 1.02, -0.94);
    c.box(1.02, 0.06, 0.66, c.white, 0, 1.27, -0.94);
    c.box(0.56, 0.05, 0.34, c.white, 0.28, 1.33, -0.94);
    for (const side of [-1, 1]) c.ring(0.06, 0.015, c.steel, 0.98 * 0.52 * side, 1.1, -0.95, [0, Math.PI / 2, 0]);
    // The cone over the roof: the cone tipped on its side, the scoop above.
    c.cone(0.17, 0.44, c.tan, 0, 2.68, 0.45, [Math.PI + 0.5, 0, 0]);
    c.ball(0.16, c.accent, 0, 2.92, 0.66);
    c.ring(0.13, 0.03, c.white, 0, 2.86, 0.62, [0.5, 0, 0]);
  },

  /// The ranger jeep: open to the sky with its roll bar, the spare on its
  /// tail, a jerry can beside it and the bull bar up front.
  ranger(c) {
    c.vanBody(c.paint);
    for (const side of [-1, 1]) {
      c.bar([0.5 * side, 0.7, -0.5], [0.5 * side, 1.98, -0.55], 0.04, c.dark);
      c.bar([0.5 * side, 1.98, -0.55], [0.5 * side, 1.98, -1.24], 0.04, c.dark);
      c.bar([0.5 * side, 0.7, -1.24], [0.5 * side, 1.98, -1.24], 0.04, c.dark);
    }
    c.bar([-0.5, 1.98, -0.55], [0.5, 1.98, -0.55], 0.04, c.dark);
    c.bar([-0.5, 1.98, -1.24], [0.5, 1.98, -1.24], 0.04, c.dark);
    for (const side of [-1, 1]) c.bar([0.3 * side, 0.3, 1.6], [0.3 * side, 0.92, 1.6], 0.032, c.dark);
    c.bar([-0.34, 0.62, 1.6], [0.34, 0.62, 1.6], 0.032, c.dark);
    // The spare on the tailgate and the can beside it.
    c.drum(0.3, 0.3, 0.2, c.tyre, -0.2, 1.06, -1.36, [Math.PI / 2, 0, 0], 18);
    c.drum(0.15, 0.15, 0.22, c.hub, -0.2, 1.06, -1.46, [Math.PI / 2, 0, 0], 12);
    c.box(0.24, 0.32, 0.34, c.green, 0.32, 1.1, -1.2);
    c.box(0.08, 0.08, 0.08, c.dark, 0.32, 1.3, -1.2);
    c.bar([0.52, 1.9, -1.2], [0.52, 2.9, -1.28], 0.012, c.dark);
  },

  /// The recycling cart: the tall bin on its back with its lid and badge,
  /// the broom beside it and the small bin on the tail.
  recycling(c) {
    c.canopy();
    c.vanBody(c.accent);
    c.box(1.1, 0.92, 0.86, c.green, 0, 1.25, -0.94);
    c.box(1.16, 0.08, 0.92, c.dark, 0, 1.75, -0.94);
    c.box(0.36, 0.36, 0.03, c.white, 0, 1.3, -1.38);
    c.ring(0.11, 0.035, c.green, 0, 1.3, -1.4);
    c.ball(0.05, c.green, 0, 1.3, -1.41);
    c.bar([0.48, 0.78, -0.8], [0.58, 1.95, -1.16], 0.022, c.wood);
    c.box(0.34, 0.06, 0.12, c.wood, 0.6, 1.96, -1.17);
    c.box(0.36, 0.3, 0.3, c.dark, -0.35, 0.88, -0.55);
    c.box(0.4, 0.05, 0.34, c.green, -0.35, 1.05, -0.55);
  },

  /// The mail van: its shelves of cubbies and the parcels and letters
  /// riding in them, with the mail bag hung on the side.
  mail(c) {
    c.canopy();
    c.vanBody();
    c.box(1.1, 0.06, 0.86, c.accent, 0, 0.74, -0.92);
    c.box(1.1, 0.06, 0.86, c.accent, 0, 1.3, -0.92);
    for (const x of [-0.36, 0, 0.36]) c.box(0.05, 0.62, 0.86, c.accent, x, 1.02, -0.92);
    for (const z of [-0.5, -1.34]) c.box(1.1, 0.62, 0.05, c.accent, 0, 1.02, z);
    c.box(0.26, 0.22, 0.6, c.white, -0.18, 1.0, -0.92);
    c.box(0.26, 0.2, 0.5, c.blue, 0.18, 1.0, -0.92);
    c.box(0.26, 0.2, 0.55, c.tan, 0.18, 1.42, -0.92);
    c.box(0.26, 0.24, 0.6, c.white, -0.18, 1.42, -0.92);
    c.box(0.34, 0.36, 0.16, c.blue, -0.6, 0.92, -0.5);
    c.bar([-0.58, 1.1, -0.5], [-0.4, 1.34, -0.46], 0.025, c.dark);
  },

  /// The airport tug: the luggage rack over the back carrying its cases.
  airport(c) {
    c.canopy();
    c.vanBody(c.accent);
    c.box(1.16, 0.07, 0.9, c.dark, 0, 0.76, -0.94);
    for (const side of [-1, 1]) {
      c.bar([0.5 * side, 0.78, -1.3], [0.5 * side, 1.56, -1.3], 0.03, c.steel);
      c.bar([0.5 * side, 0.78, -0.5], [0.5 * side, 1.56, -0.5], 0.03, c.steel);
      c.bar([0.5 * side, 1.56, -1.3], [0.5 * side, 1.56, -0.5], 0.03, c.steel);
    }
    c.bar([-0.5, 1.56, -1.3], [0.5, 1.56, -1.3], 0.03, c.steel);
    c.bar([-0.5, 1.56, -0.5], [0.5, 1.56, -0.5], 0.03, c.steel);
    c.box(0.5, 0.34, 0.3, c.blue, -0.22, 1.06, -0.92);
    c.box(0.44, 0.28, 0.28, c.orange, 0.24, 1.03, -0.92);
    c.box(0.46, 0.26, 0.26, c.green, -0.18, 1.39, -0.92);
    c.box(0.4, 0.22, 0.24, c.tan, 0.24, 1.36, -0.92);
    c.box(0.42, 0.3, 0.26, c.accent, 0.02, 1.03, -0.5);
  },

  /// The hotdog van: the striped awning under the hot dog, the grill and
  /// its counter behind the seat, and the menu board on the side.
  hotdog(c) {
    c.awning(c.accent, c.white);
    c.vanBody(c.white);
    c.box(1.1, 0.5, 0.66, c.paint, 0, 0.98, -0.96);
    c.box(1.14, 0.06, 0.7, c.steel, 0, 1.25, -0.96);
    c.box(0.5, 0.05, 0.3, c.dark, 0, 1.29, -0.96);
    c.box(0.16, 0.16, 0.16, c.red, -0.2, 1.28, -0.3);
    c.box(0.16, 0.16, 0.16, c.accent, 0.2, 1.28, -0.3);
    c.box(0.34, 0.44, 0.04, c.dark, 0.62, 1.2, -0.6);
    c.box(0.28, 0.34, 0.02, c.white, 0.63, 1.2, -0.58);
    // The hot dog over the roof: the bun split around the sausage.
    c.box(0.26, 0.16, 0.7, c.tan, -0.12, 2.56, 0.2);
    c.box(0.26, 0.16, 0.7, c.tan, 0.12, 2.56, 0.2);
    c.drum(0.09, 0.09, 0.78, c.accent, 0, 2.6, 0.2, [Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) c.box(0.02, 0.02, 0.4, c.white, 0.02 * side, 2.6, 0.2);
  },

  /// The greenkeeper's cart (NPC): the mower deck slung out front of the
  /// nose with its blades and little wheels, and the rake and tools on its
  /// bed.
  greenkeeper(c) {
    c.canopy();
    c.cargoBed();
    c.box(1.34, 0.24, 0.58, c.green, 0, 0.36, 1.62);
    c.box(1.24, 0.08, 0.5, c.dark, 0, 0.5, 1.62);
    for (const side of [-1, 1]) {
      c.drum(0.11, 0.11, 0.08, c.tyre, 0.52 * side, 0.13, 1.72, [0, 0, Math.PI / 2]);
      c.drum(0.05, 0.05, 0.1, c.hub, 0.52 * side, 0.13, 1.72, [0, 0, Math.PI / 2]);
    }
    c.box(1.1, 0.14, 0.24, c.green, 0, 0.38, 1.3);
    c.bar([0.46, 0.82, -0.78], [0.58, 1.98, -1.2], 0.022, c.wood);
    c.box(0.36, 0.06, 0.14, c.wood, 0.6, 1.99, -1.21);
    for (const x of [0.48, 0.58, 0.68]) c.bar([x, 1.99, -1.22], [x, 1.99, -1.38], 0.012, c.steel);
    c.box(0.32, 0.24, 0.4, c.dark, -0.28, 0.86, -1.0);
    c.box(1.12, 0.1, 0.04, c.amber, 0, 0.56, 1.51);
  },

  /// The tow truck (NPC): the crane arm and its hook over the back, the
  /// amber beacon on the roof and the orange stripe along the doors.
  tow(c) {
    c.canopy();
    c.cargoBed();
    c.box(1.04, 0.1, 0.26, c.dark, 0, 0.98, -1.3);
    c.bar([0, 1.02, -1.32], [0, 2.5, -1.32], 0.05, c.trim);
    c.bar([0, 2.44, -1.26], [0, 2.94, -1.86], 0.045, c.orange);
    c.bar([0, 2.94, -1.86], [0, 1.82, -1.96], 0.014, c.dark);
    c.ring(0.1, 0.03, c.steel, 0, 1.68, -1.96, [0, 0, 0]);
    c.box(0.7, 0.08, 0.2, c.dark, 0, 2.4, 0.72);
    c.ball(0.08, c.amber, 0, 2.47, 0.72, [1, 0.85, 1]);
    for (const side of [-1, 1]) c.box(0.04, 0.1, 2.1, c.orange, 0.59 * side, 0.74, 0);
    for (const side of [-1, 1]) c.bar([0.3 * side, 0.3, 1.6], [0.3 * side, 0.9, 1.6], 0.03, c.steel);
  },

  /// The time machine: the brushed steel body, the louvered back window, the
  /// flux capacitor glowing behind the seats and Mr. Fusion on the tail with
  /// its antenna up.
  bttf(c) {
    c.canopy();
    c.vanBody();
    c.box(0.98, 0.14, 0.06, c.dark, 0, 0.38, 1.52);
    for (const side of [-1, 1]) {
      // The vent along the rear flank and the stripe down the door.
      c.box(0.03, 0.22, 0.5, c.dark, 0.587 * side, 0.74, -0.86);
      c.box(0.02, 0.07, 2.05, c.accent, 0.584 * side, 0.63, 0);
    }
    // The louvered back window: a stack of slats stepping down the tail.
    for (let i = 0; i < 6; i++) {
      c.box(0.86, 0.045, 0.06, c.dark, 0, 1.14 + i * 0.085, -0.68 - i * 0.055);
    }
    // The flux capacitor between the seats, its light in the dark box.
    c.box(0.24, 0.18, 0.1, c.dark, 0, 1.04, -0.62);
    c.ball(0.06, c.amber, 0, 1.04, -0.56);
    // Mr. Fusion on the tail, its funnel on top and the antenna beside it.
    c.box(0.34, 0.1, 0.26, c.dark, 0.26, 1.03, -1.18);
    c.drum(0.11, 0.13, 0.24, c.white, 0.26, 1.16, -1.18);
    c.ball(0.11, c.white, 0.26, 1.3, -1.18, [1, 0.6, 1]);
    c.bar([0.26, 1.32, -1.18], [0.34, 1.92, -1.24], 0.012, c.dark);
  },

  /// The ghost busters' car: white with the red stripe down the door, the
  /// roof rack of tanks and hoses, the ladder beside it and the light bar
  /// over the cab.
  ghostbusters(c) {
    c.canopy();
    c.vanBody();
    for (const side of [-1, 1]) c.box(0.02, 0.14, 2.05, c.accent, 0.584 * side, 0.62, 0);
    // The rack over the roof and its load: the tanks, the canister and the
    // light bar at its front.
    c.box(1.3, 0.05, 1.7, c.dark, 0, 2.39, -0.1);
    c.drum(0.12, 0.12, 0.9, c.blue, 0.34, 2.53, -0.3, [Math.PI / 2, 0, 0]);
    c.drum(0.1, 0.1, 0.7, c.steel, 0.05, 2.52, -0.45, [Math.PI / 2, 0, 0]);
    c.drum(0.12, 0.12, 0.3, c.white, -0.34, 2.55, -0.86);
    c.ball(0.12, c.white, -0.34, 2.7, -0.86, [1, 0.6, 1]);
    c.lightBar(0.55, c.red, c.blue);
    // The ladder along the left of the rack and the hose down the side.
    for (const x of [-0.5, -0.36]) c.bar([x, 2.34, 0.55], [x, 2.34, -1.0], 0.022, c.steel);
    for (let i = 0; i < 6; i++) {
      const z = 0.4 - i * 0.24;
      c.bar([-0.5, 2.34, z], [-0.36, 2.34, z], 0.016, c.steel);
    }
    c.bar([0.44, 2.42, 0.25], [0.6, 1.5, 0.55], 0.035, c.blue);
    c.bar([0.6, 1.5, 0.55], [0.6, 0.9, 0.5], 0.035, c.blue);
  },

  /// The batmobile: black, with its tail fins swept up off the rear quarter,
  /// the jet flaming out of the back and the red tail lamps.
  batmobile(c) {
    c.canopy();
    c.vanBody();
    for (const side of [-1, 1]) {
      // The tail fin swept up and back off the rear, and its tip.
      c.box(0.08, 0.62, 0.8, c.paint, 0.5 * side, 1.14, -1.16, [-0.5, 0, 0]);
      c.box(0.1, 0.34, 0.5, c.paint, 0.5 * side, 1.46, -1.32, [-0.5, 0, 0]);
      // The skirt over the rear wheel and the red lamp on the tail.
      c.box(0.06, 0.26, 0.86, c.paint, 0.585 * side, 0.5, -0.95);
      c.ball(0.05, c.red, 0.34 * side, 0.66, -1.31);
      c.box(0.04, 0.08, 0.5, c.accent, 0.588 * side, 0.52, 0.5);
    }
    // The jet out of the back: the dark engine and the flame behind it.
    c.drum(0.15, 0.19, 0.36, c.dark, 0, 0.94, -1.48, [Math.PI / 2, 0, 0]);
    c.cone(0.12, 0.62, c.amber, 0, 0.94, -1.86, [-Math.PI / 2, 0, 0]);
    // The red trim across the nose.
    c.box(0.9, 0.06, 0.04, c.accent, 0, 0.56, 1.51);
  },

  /// The mystery van: the mint body with its orange flowers, the blue band
  /// over the bonnet, the boxy roof rack and the crates riding in the back.
  mystery(c) {
    c.canopy();
    c.vanBody();
    for (const side of [-1, 1]) {
      for (const z of [-0.72, -1.05]) {
        c.ring(0.1, 0.035, c.orange, 0.59 * side, 0.66, z, [0, Math.PI / 2, 0]);
        c.ball(0.055, c.orange, 0.59 * side, 0.66, z);
      }
    }
    c.box(0.7, 0.03, 0.5, c.blue, 0, 0.86, 1.2);
    // The rack over the roof, and the crates riding in the back.
    for (const z of [0.5, -0.7]) c.box(1.16, 0.05, 0.08, c.steel, 0, 2.39, z);
    for (const x of [-0.44, 0.44]) c.bar([x, 2.34, 0.5], [x, 2.34, -0.7], 0.025, c.steel);
    c.box(0.52, 0.46, 0.52, c.tan, -0.22, 1.02, -0.98);
    c.box(0.44, 0.4, 0.46, c.tan, 0.28, 0.98, -0.95);
    c.box(0.54, 0.04, 0.06, c.wood, -0.22, 1.26, -0.98);
  },

  /// The jurassic tour: the green car under its red canopy with the amber
  /// lamps over the cab, the crates lashed in the back and the brush guard
  /// up front.
  jurassic(c) {
    c.canopy();
    c.cargoBed();
    for (const side of [-1, 1]) {
      c.box(0.02, 0.12, 2.05, c.accent, 0.584 * side, 0.62, 0);
      c.bar([0.3 * side, 0.3, 1.6], [0.3 * side, 0.9, 1.6], 0.03, c.steel);
      c.box(0.06, 0.26, 0.9, c.dark, 0.585 * side, 0.5, -0.95);
    }
    c.bar([-0.34, 0.56, 1.6], [0.34, 0.56, 1.6], 0.03, c.steel);
    c.box(0.72, 0.07, 0.16, c.trim, 0, 2.42, 0.62);
    for (const x of [-0.2, 0.2]) c.ball(0.07, c.amber, x, 2.49, 0.62, [1, 0.8, 1]);
    c.box(0.5, 0.4, 0.56, c.tan, -0.24, 0.95, -0.98);
    c.box(0.44, 0.34, 0.5, c.wood, 0.26, 0.92, -0.96);
    c.box(0.36, 0.26, 0.4, c.tan, 0, 1.3, -0.98);
  },

  /// Herbie: the cream body with its red and blue racing stripes over the
  /// bonnet and the roof, a band along the sill and the number 53 on its
  /// doors.
  herbie(c) {
    c.canopy();
    c.vanBody();
    for (const side of [-1, 1]) {
      c.box(0.02, 0.03, 2.05, c.blue, 0.584 * side, 0.37, 0);
      c.box(0.02, 0.025, 2.05, c.red, 0.584 * side, 0.41, 0);
    }
    for (const x of [-0.16, 0.16]) {
      c.box(0.12, 0.02, 0.7, c.blue, x - 0.05, 0.852, 1.2);
      c.box(0.06, 0.02, 0.7, c.red, x + 0.08, 0.852, 1.2);
      c.box(0.12, 0.02, 1.9, c.blue, x - 0.05, 2.365, -0.1);
      c.box(0.06, 0.02, 1.9, c.red, x + 0.08, 2.365, -0.1);
    }
    c.box(0.34, 0.08, 0.06, c.steel, 0, 0.34, 1.56);
  },

  /// The Tesla (electric): the white crossover body under its dark glass
  /// canopy, the roof swept back into the fastback over the tail, the slim
  /// light bar across the nose and the charge port glowing green on the
  /// rear flank.
  tesla(c) {
    // The white body: the raised beltline under the glass, the white pillars
    // up to the roof and the closed tailgate behind the seat.
    for (const side of [-1, 1]) {
      c.box(0.05, 0.3, 2.0, c.paint, 0.565 * side, 0.8, 0);
      c.bar([0.53 * side, 0.95, 0.9], [0.53 * side, 2.25, 0.42], 0.025, c.paint);
    }
    c.box(1.12, 0.86, 0.86, c.paint, 0, 0.98, -0.87);
    // The dark glass: the raked windscreen, the roof over the driver and
    // the fastback swept down to the tail, with the back window under it.
    c.box(1.04, 1.5, 0.04, c.smoke, 0, 1.62, 0.64, [-0.4, 0, 0]);
    c.box(1.06, 0.05, 1.06, c.smoke, 0, 2.31, -0.02);
    c.box(1.02, 0.05, 1.0, c.smoke, 0, 2.03, -0.93, [-0.5, 0, 0]);
    c.box(0.98, 0.4, 0.03, c.smoke, 0, 1.6, -1.305);
    // The tail lamps under the fastback, either side of the tailgate.
    for (const side of [-1, 1]) {
      c.box(0.24, 0.1, 0.05, c.red, 0.4 * side, 0.84, -1.32);
      c.box(0.34, 0.04, 0.04, c.dark, 0.4 * side, 0.68, -1.315);
    }
    // The nose: the slim light bar across it and the dark intake below.
    c.box(0.98, 0.04, 0.03, c.white, 0, 0.68, 1.515);
    c.box(0.9, 0.14, 0.04, c.dark, 0, 0.42, 1.515);
    // The charge port: a ring glowing green on the rear flank, so the
    // Tesla reads as electric as it drives.
    c.ring(0.075, 0.016, c.dark, -0.592, 0.82, -0.66, [0, Math.PI / 2, 0]);
    c.drum(0.062, 0.062, 0.02, c.volt, -0.595, 0.82, -0.66, [0, 0, Math.PI / 2], 16);
  },

  /// The Volvo: the tall blue estate with its dark glass, the roof rack
  /// over the canopy, the black cladding along the sills and the silver
  /// skid plate, grille and push bar up front.
  volvo(c) {
    c.canopy();
    c.vanBody();
    // The tall cabin behind the seat, with its dark side and rear glass.
    c.box(1.13, 1.28, 0.9, c.paint, 0, 1.64, -0.85);
    for (const side of [-1, 1]) {
      c.box(0.03, 0.42, 0.62, c.smoke, 0.565 * side, 1.76, -0.85);
    }
    c.box(0.7, 0.4, 0.03, c.smoke, 0, 1.8, -1.305);
    // The tall tail lamps up its rear corners, either side of the tailgate.
    for (const side of [-1, 1]) {
      c.box(0.14, 0.34, 0.05, c.red, 0.46 * side, 0.82, -1.31);
    }
    // The roof rack: two rails and three crossbars over the canopy.
    for (const side of [-1, 1]) c.box(0.05, 0.06, 1.8, c.dark, 0.55 * side, 2.39, -0.3);
    for (const z of [0.55, -0.2, -0.95]) c.box(1.16, 0.05, 0.06, c.dark, 0, 2.43, z);
    // The black cladding along the sills, the dark bumper and the silver
    // skid plate under it, the grille and the push bar between the lamps.
    for (const side of [-1, 1]) {
      c.box(0.04, 0.13, 1.9, c.dark, 0.585 * side, 0.27, 0);
      c.bar([0.3 * side, 0.3, 1.6], [0.3 * side, 0.92, 1.6], 0.032, c.chrome);
    }
    c.box(1.16, 0.12, 0.18, c.dark, 0, 0.32, 1.52);
    c.box(1.0, 0.07, 0.12, c.chrome, 0, 0.4, 1.54);
    c.box(0.5, 0.2, 0.04, c.dark, 0, 0.64, 1.52);
    c.box(0.4, 0.025, 0.02, c.chrome, 0, 0.64, 1.545);
    c.bar([-0.18, 0.55, 1.54], [0.18, 0.73, 1.54], 0.02, c.chrome);
  },

  /// The Lynk & Co (electric): the teal body under its dark roof edged in
  /// orange, the dark rocker panels and orange beltline, the twin seats
  /// behind the driver and the charge port glowing green on the flank.
  lynk(c) {
    c.canopy();
    // The orange edge along the roof and down its front lip.
    for (const side of [-1, 1]) c.box(0.05, 0.045, 2.26, c.accent, 0.72 * side, 2.34, -0.1);
    c.box(1.44, 0.045, 0.05, c.accent, 0, 2.34, 1.02);
    // The dark rocker panel low along each flank and the orange line at
    // the beltline.
    for (const side of [-1, 1]) {
      c.box(0.05, 0.14, 2.1, c.dark, 0.58 * side, 0.27, 0);
      c.box(0.02, 0.045, 1.96, c.accent, 0.586 * side, 0.635, 0);
    }
    // The dark cabin behind the seat with its two headrests.
    c.box(1.08, 0.4, 0.62, c.dark, 0, 0.9, -0.86);
    for (const x of [-0.25, 0.25]) c.box(0.34, 0.26, 0.12, c.seat, x, 1.2, -0.95);
    // The slim dark nose with its light strip above the lamps, and the
    // orange lamp strip across the tail.
    c.box(0.94, 0.12, 0.03, c.dark, 0, 0.46, 1.515);
    c.box(0.86, 0.035, 0.02, c.white, 0, 0.78, 1.51);
    c.box(0.86, 0.04, 0.02, c.accent, 0, 0.62, -1.16);
    // The charge port: a ring glowing green on the rear flank, so the
    // Lynk & Co reads as electric as it drives.
    c.ring(0.075, 0.016, c.dark, -0.587, 0.5, -0.52, [0, Math.PI / 2, 0]);
    c.drum(0.062, 0.062, 0.02, c.volt, -0.59, 0.5, -0.52, [0, 0, Math.PI / 2], 16);
  },

  /// The Jeep: the olive off-roader with its flat seven-slot grille, the
  /// glassless windscreen frame, the black roll cage over the cargo bed
  /// and the bags and crates lashed in the back.
  jeep(c) {
    c.cargoBed();
    // The flat nose: the dark grille with its paint bars between the slots,
    // and the heavy black bumper with its tow hooks.
    c.box(0.46, 0.3, 0.04, c.dark, 0, 0.66, 1.52);
    for (let i = -3; i <= 3; i++) {
      c.box(0.03, 0.3, 0.03, c.paint, i * 0.065, 0.66, 1.535);
    }
    c.box(0.44, 0.04, 0.03, c.paint, 0, 0.51, 1.535);
    c.box(1.22, 0.14, 0.14, c.dark, 0, 0.31, 1.55);
    for (const side of [-1, 1]) c.box(0.07, 0.07, 0.07, c.steel, 0.34 * side, 0.32, 1.62);
    // The windscreen frame up from the nose, glassless.
    for (const side of [-1, 1]) {
      c.bar([0.54 * side, 0.84, 0.82], [0.54 * side, 1.72, 0.66], 0.032, c.dark);
    }
    c.bar([-0.54, 1.72, 0.66], [0.54, 1.72, 0.66], 0.032, c.dark);
    // The roll cage and basket over the bed: its posts, its rails and the
    // bars between them.
    for (const side of [-1, 1]) {
      for (const z of [-0.46, -1.3]) {
        c.bar([0.52 * side, 0.7, z], [0.52 * side, 1.99, z], 0.03, c.dark);
      }
      c.bar([0.52 * side, 1.99, -0.46], [0.52 * side, 1.99, -1.3], 0.03, c.dark);
      c.bar([0.52 * side, 0.7, -0.46], [0.52 * side, 1.99, -1.3], 0.026, c.dark);
    }
    for (const z of [-0.46, -0.88, -1.3]) {
      c.bar([-0.52, 1.99, z], [0.52, 1.99, z], 0.028, c.dark);
    }
    // The bags and the crate in the back: a golf bag, a duffel and a box.
    c.box(0.26, 0.54, 0.3, c.tan, -0.24, 0.99, -0.95);
    c.box(0.08, 0.06, 0.08, c.dark, -0.24, 1.28, -0.95);
    c.box(0.3, 0.4, 0.34, c.green, 0.12, 0.92, -0.98);
    c.box(0.26, 0.24, 0.3, c.red, 0.36, 0.84, -0.9);
  },

  /// The Ferrari: the low red racer under its red roof, the yellow stripe
  /// over the nose and the roof, the black skirts and side intakes, the
  /// yellow shield on the flank and the black rear wing on its posts.
  ferrari(c) {
    // The low roof over the driver on its slim dark posts, with the yellow
    // stripe down its middle.
    for (const side of [-1, 1]) {
      c.bar([0.58 * side, 0.66, 0.72], [0.58 * side, 2.29, 0.5], 0.035, c.dark);
      c.bar([0.58 * side, 0.66, -1.0], [0.58 * side, 2.29, -0.98], 0.035, c.dark);
    }
    c.box(1.3, 0.06, 1.8, c.roof, 0, 2.32, -0.15);
    c.box(0.26, 0.02, 1.7, c.accent, 0, 2.36, -0.15);
    // The yellow stripe over the nose and the bonnet, the dark engine deck
    // and the aero screen in front of the wheel.
    c.box(0.2, 0.02, 0.5, c.accent, 0, 0.855, 1.22);
    c.box(0.2, 0.02, 0.26, c.accent, 0, 0.935, 0.55);
    c.box(1.1, 0.16, 0.6, c.dark, 0, 0.74, -0.86);
    c.box(0.96, 0.4, 0.03, c.smoke, 0, 1.2, 0.6, [-0.35, 0, 0]);
    // The black skirts, the side intakes behind the doors and the yellow
    // shield with its prancing bar on each flank.
    for (const side of [-1, 1]) {
      c.box(0.06, 0.1, 2.1, c.dark, 0.6 * side, 0.29, 0);
      c.box(0.03, 0.2, 0.18, c.dark, 0.588 * side, 0.52, -0.52);
      c.box(0.02, 0.18, 0.12, c.accent, 0.588 * side, 0.55, 0.57);
      c.box(0.022, 0.08, 0.035, c.dark, 0.596 * side, 0.55, 0.57);
    }
    // The rear wing: its two posts, the black plane and the red endplates
    // over the yellow underside.
    for (const side of [-1, 1]) {
      c.bar([0.42 * side, 0.82, -1.05], [0.42 * side, 1.76, -1.36], 0.03, c.dark);
      c.box(0.04, 0.24, 0.44, c.paint, 0.68 * side, 1.78, -1.38);
    }
    c.box(1.36, 0.05, 0.36, c.dark, 0, 1.78, -1.38);
    c.box(1.28, 0.02, 0.2, c.accent, 0, 1.75, -1.36);
    // The nose splitter and the dark intake under it.
    c.box(1.06, 0.1, 0.06, c.dark, 0, 0.36, 1.54);
    c.box(0.9, 0.12, 0.04, c.dark, 0, 0.45, 1.515);
    // The twin round tail lamps under the wing.
    for (const side of [-1, 1]) {
      c.ball(0.075, c.red, 0.38 * side, 0.6, -1.16, [1, 1, 0.5]);
    }
  },

  /// The Volkswagen: the two-tone van with the light blue body under its
  /// white window band and rounded white roof, the split windscreen, the
  /// white V and round badge on the nose, and the surfboard over the roof
  /// rack.
  vw(c) {
    // The cabin walls: light blue up from the body, a white sill band over
    // them and the windows all round under the roof, so the driver is seen
    // at the wheel through the glass.
    for (const side of [-1, 1]) {
      c.box(0.04, 0.5, 2.2, c.paint, 0.575 * side, 0.89, -0.05);
      c.box(0.04, 0.16, 2.2, c.roof, 0.575 * side, 1.22, -0.05);
      c.box(0.03, 0.98, 1.9, c.glass, 0.575 * side, 1.79, -0.05);
      c.box(0.08, 0.98, 0.12, c.roof, 0.575 * side, 1.79, -0.05);
      c.box(0.09, 0.98, 0.09, c.roof, 0.575 * side, 1.79, 1.0);
      c.box(0.09, 0.98, 0.09, c.roof, 0.575 * side, 1.79, -1.09);
      c.box(0.5, 0.98, 0.03, c.glass, 0.26 * side, 1.79, 1.01, [-0.08, 0, 0]);
    }
    c.box(1.18, 0.5, 0.05, c.paint, 0, 0.89, 1.025);
    c.box(1.18, 0.5, 0.05, c.paint, 0, 0.89, -1.125);
    c.box(1.18, 0.16, 0.05, c.roof, 0, 1.22, 1.025);
    c.box(1.18, 0.16, 0.05, c.roof, 0, 1.22, -1.125);
    c.box(1.0, 0.98, 0.03, c.glass, 0, 1.79, -1.13);
    c.box(0.07, 1.0, 0.05, c.roof, 0, 1.79, 1.01, [-0.08, 0, 0]);
    // The small round tail lamps low on the back corners.
    for (const side of [-1, 1]) {
      c.ball(0.07, c.red, 0.44 * side, 0.72, -1.15, [1, 1, 0.4]);
    }
    // The white roof and its rounded crown over the whole cabin.
    c.box(1.46, 0.08, 2.26, c.roof, 0, 2.32, -0.1);
    c.ball(0.73, c.roof, 0, 2.37, -0.1, [1, 0.1, 1.5]);
    // The classic V on the nose, with the round badge and the chrome bumper.
    for (const side of [-1, 1]) {
      c.box(0.56, 0.09, 0.03, c.roof, 0.238 * side, 0.68, 1.515, [0, 0, 0.55 * side]);
    }
    c.ring(0.11, 0.028, c.chrome, 0, 0.66, 1.535);
    c.box(0.03, 0.16, 0.02, c.chrome, 0, 0.66, 1.535);
    c.box(1.16, 0.09, 0.18, c.chrome, 0, 0.32, 1.54);
    // The roof rack with the pale surfboard strapped over it: its rails and
    // crossbars under the board, the stripe down it and its fin.
    for (const side of [-1, 1]) {
      c.bar([0.44 * side, 2.42, 0.7], [0.44 * side, 2.42, -0.95], 0.025, c.chrome);
    }
    for (const z of [0.5, -0.1, -0.7]) {
      c.bar([-0.44, 2.42, z], [0.44, 2.42, z], 0.02, c.chrome);
    }
    c.ball(0.5, c.white, 0, 2.5, -0.15, [0.36, 0.09, 1.7]);
    c.box(0.06, 0.015, 1.4, c.paint, 0, 2.552, -0.15);
    c.box(0.03, 0.16, 0.2, c.paint, 0, 2.44, -0.85);
  },

  /// The NASA lunar rover: the white canopy over the seat, gold-foil packs
  /// behind it and either side of the nose, a foil fender over every wheel
  /// and gold tape on its posts, with the dish up on its mast off the left
  /// rear corner and the camera up front.
  lunar(c) {
    c.canopy();
    // The gold foil: the battery pack behind the seat with its white lid,
    // and the packs either side of the nose.
    c.box(0.98, 0.5, 0.6, c.accent, 0, 0.72, -1.0);
    c.box(1.02, 0.06, 0.66, c.white, 0, 0.99, -1.0);
    for (const side of [-1, 1]) {
      c.box(0.42, 0.3, 0.26, c.accent, 0.4 * side, 0.42, 1.6);
      // The foil fenders over the wheels, front and rear.
      for (const z of [0.95, -0.95]) {
        c.box(0.36, 0.07, 0.86, c.accent, 0.62 * side, 0.74, z, [0, 0, -0.12 * side]);
      }
      // The gold tape on the canopy posts.
      for (const z of [0.8, -1.0]) {
        c.box(0.11, 0.08, 0.11, c.accent, 0.6 * side, 1.2, z);
      }
    }
    // The high-gain dish on its mast off the left rear corner: the bowl
    // tipped up at the sky with its rim ring, and its feed on a strut.
    c.bar([-0.66, 0.7, -1.32], [-0.86, 2.44, -1.45], 0.045, c.white);
    c.drum(0.42, 0.12, 0.22, c.white, -0.86, 2.52, -1.45, [0.3, 0, -0.35]);
    c.ring(0.42, 0.022, c.steel, -0.86, 2.52, -1.45, [Math.PI / 2 + 0.3, 0, -0.35]);
    c.ball(0.08, c.accent, -0.72, 2.92, -1.33);
    c.bar([-0.86, 2.52, -1.45], [-0.72, 2.92, -1.33], 0.016, c.steel);
    // The camera mast at the front-left corner with its lens, braced back
    // to the nose, and the low-gain antenna up off the right.
    c.bar([-0.52, 0.7, 1.1], [-0.52, 1.66, 1.14], 0.04, c.white);
    c.box(0.24, 0.2, 0.32, c.white, -0.52, 1.78, 1.2);
    c.ball(0.075, c.dark, -0.52, 1.78, 1.38);
    c.bar([-0.4, 0.9, 1.14], [-0.52, 1.3, 1.14], 0.025, c.steel);
    c.bar([0.5, 0.7, 1.05], [0.5, 1.5, 1.08], 0.022, c.white);
    c.ball(0.07, c.white, 0.5, 1.56, 1.08);
    // The roundel over the roof: a blue disc with the red swoosh across it,
    // so the rover's badge shows from above as well as the name on its side.
    c.ball(0.26, c.blue, 0, 2.375, 0.1, [1, 0.05, 1]);
    c.box(0.36, 0.015, 0.05, c.red, 0, 2.39, 0.1, [0, 0.55, 0]);
  },

  /// The Mars rover: an open white roll frame over the seat, the camera
  /// mast up front, the solar panel tilted out on its left, the gold-foil
  /// pack and the tool box on its back, and a foil fender over every wheel.
  mars(c) {
    // The open roll frame: a post at each corner up from the chassis, the
    // rails along the top and the crossbars over the seat.
    for (const side of [-1, 1]) {
      for (const z of [0.55, -1.15]) {
        c.bar([0.56 * side, 0.68, z], [0.56 * side, 2.22, z], 0.04, c.white);
        c.box(0.11, 0.08, 0.11, c.steel, 0.56 * side, 1.62, z);
      }
      c.bar([0.56 * side, 2.22, 0.55], [0.56 * side, 2.22, -1.15], 0.04, c.white);
      c.box(0.42, 0.3, 0.26, c.accent, 0.4 * side, 0.42, 1.6);
      for (const z of [0.95, -0.95]) {
        c.box(0.36, 0.07, 0.86, c.accent, 0.62 * side, 0.74, z, [0, 0, -0.12 * side]);
      }
    }
    c.bar([-0.56, 2.22, 0.55], [0.56, 2.22, 0.55], 0.04, c.white);
    c.bar([-0.56, 2.22, -1.15], [0.56, 2.22, -1.15], 0.04, c.white);
    c.bar([-0.56, 2.22, -0.3], [0.56, 2.22, -0.3], 0.035, c.white);
    // The equipment on the back: the gold-foil pack under its white lid,
    // the tool box on it and the antenna up from the corner.
    c.vanBody(c.white);
    c.box(0.92, 0.5, 0.5, c.accent, 0, 0.94, -0.95);
    c.box(0.96, 0.06, 0.54, c.white, 0, 1.22, -0.95);
    c.box(0.36, 0.28, 0.36, c.steel, -0.26, 1.39, -0.95);
    c.bar([0.26, 1.25, -1.1], [0.32, 1.9, -1.16], 0.018, c.steel);
    c.ball(0.06, c.dark, 0.32, 1.94, -1.16);
    // The camera mast at the front-left with its camera and its lens.
    c.bar([-0.5, 0.7, 1.05], [-0.5, 2.0, 1.12], 0.045, c.white);
    c.box(0.3, 0.22, 0.3, c.white, -0.5, 2.12, 1.2);
    c.ball(0.08, c.dark, -0.5, 2.12, 1.38);
    c.box(0.3, 0.05, 0.14, c.steel, -0.5, 2.25, 1.33);
    // The solar panel out to the left, tilted up at the sky on its strut.
    c.box(0.62, 0.04, 0.84, c.steel, -0.98, 0.78, 0.3, [0, 0, -0.5]);
    c.box(0.52, 0.025, 0.74, c.dark, -1.0, 0.8, 0.3, [0, 0, -0.5]);
    c.bar([-0.56, 0.6, 0.3], [-0.86, 0.7, 0.3], 0.025, c.steel);
  },

  /// The space shuttle: the long white nose with its black cap, the black
  /// tiles under its belly, the delta wings swept back off its flanks, the
  /// three engine bells on its tail and the tall fin over the rudder.
  shuttle(c) {
    c.canopy();
    c.vanBody(c.paint);
    // The black tiles under the belly, and the black cap over the nose.
    c.box(0.94, 0.16, 2.44, c.trim, 0, 0.3, -0.02);
    c.box(1.0, 0.34, 1.1, c.paint, 0, 0.52, 1.72);
    c.cone(0.44, 0.92, c.trim, 0, 0.56, 2.5, [Math.PI / 2, 0, 0]);
    c.box(0.62, 0.05, 0.5, c.trim, 0, 0.86, 1.42);
    // The wings swept back and out from the flanks, each with its black
    // leading edge and the small fin at its tip, and the flag on the door.
    for (const side of [-1, 1]) {
      c.box(0.88, 0.08, 1.2, c.paint, 0.78 * side, 0.7, -1.02, [0, 0.5 * side, 0]);
      c.box(0.88, 0.06, 0.12, c.trim, 1.02 * side, 0.7, -0.56, [0, 0.5 * side, 0]);
      c.box(0.06, 0.34, 0.46, c.paint, 1.16 * side, 0.88, -1.32, [0.3, 0, 0]);
      // The landing lamp on the nose and the flag on the door.
      c.ball(0.075, c.amber, 0.32 * side, 0.52, 2.24);
      c.box(0.02, 0.1, 0.16, c.red, 0.6 * side, 0.88, -0.3);
      c.box(0.02, 0.1, 0.07, c.blue, 0.6 * side, 0.88, -0.36);
    }
    // The three engine bells on the tail: dark shrouds with the amber
    // glow of the engines in them.
    for (const x of [-0.28, 0, 0.28]) {
      c.cone(0.15, 0.4, c.dark, x, 0.84, -1.42, [-Math.PI / 2, 0, 0]);
      c.ball(0.09, c.amber, x, 0.84, -1.63);
    }
    // The tall fin over the tail, its tip in black, swept back of it.
    c.box(0.1, 1.4, 1.1, c.paint, 0, 3.0, -1.2, [-0.34, 0, 0]);
    c.box(0.1, 0.5, 0.55, c.trim, 0, 3.86, -1.54, [-0.34, 0, 0]);
  },

  /// The crawler transporter: the four track pods under its corners, the
  /// deck between them with its rails, the cab over the driver with its
  /// roof lamps, and the red tower and crane standing over the back with
  /// the NASA board on its tail.
  crawler(c) {
    // The track pods over the wheels, front and rear: a dark tread with
    // its cleats, its steel top plate and the hazard band down its side.
    for (const side of [-1, 1]) {
      for (const z of [0.95, -0.95]) {
        c.box(0.42, 0.6, 1.24, c.trim, 0.66 * side, 0.3, z);
        c.box(0.44, 0.06, 1.24, c.steel, 0.66 * side, 0.63, z);
        for (const dz of [-0.34, 0.34]) {
          c.box(0.46, 0.07, 0.18, c.dark, 0.66 * side, 0.035, z + dz);
        }
        c.box(0.02, 0.16, 1.2, c.amber, 0.876 * side, 0.44, z);
        for (const dz of [-0.36, 0, 0.36]) {
          c.box(0.022, 0.16, 0.16, c.dark, 0.878 * side, 0.44, z + dz);
        }
      }
    }
    // The deck over the chassis, narrow enough that its flanks carry the
    // name, and the hazard plate across the nose under the lamps.
    c.box(1.12, 0.12, 2.56, c.paint, 0, 0.5, 0);
    c.box(1.04, 0.1, 0.05, c.amber, 0, 0.4, 1.525);
    for (const x of [-0.3, 0.3]) c.box(0.14, 0.1, 0.02, c.dark, x, 0.4, 1.554);
    for (const x of [-0.4, 0.4]) c.box(0.16, 0.07, 0.04, c.red, x, 0.56, -1.3);
    // The rails across the front and back of the deck.
    for (const side of [-1, 1]) {
      for (const z of [1.1, -1.1]) {
        c.bar([0.52 * side, 0.56, z], [0.52 * side, 1.34, z], 0.028, c.steel);
      }
    }
    c.bar([-0.52, 1.34, 1.1], [0.52, 1.34, 1.1], 0.028, c.steel);
    c.bar([-0.52, 1.34, -1.1], [0.52, 1.34, -1.1], 0.028, c.steel);
    // The cab over the driver: its posts, its roof and the lamps over it.
    for (const side of [-1, 1]) {
      for (const z of [0.5, -0.62]) {
        c.bar([0.46 * side, 0.72, z], [0.46 * side, 1.62, z], 0.03, c.trim);
      }
      c.bar([0.46 * side, 1.62, 0.5], [0.46 * side, 1.62, -0.62], 0.03, c.trim);
    }
    c.box(1.04, 0.07, 1.22, c.paint, 0, 1.66, -0.06);
    c.box(1.0, 0.06, 0.08, c.trim, 0, 1.56, 0.52);
    c.box(0.62, 0.07, 0.14, c.trim, 0, 1.74, 0.36);
    for (const x of [-0.2, 0.2]) c.ball(0.06, c.amber, x, 1.81, 0.36);
    // The red tower off to the right of the driver: its four legs, the
    // braces up it and the platform at the top with its mast, beacon and
    // small dish.
    for (const side of [-1, 1]) {
      for (const z of [-1.22, -0.82]) {
        c.bar([0.3 + 0.18 * side, 0.54, z], [0.3 + 0.18 * side, 3.5, z], 0.028, c.accent);
      }
    }
    for (const y of [1.6, 2.7]) {
      for (const z of [-1.22, -0.82]) c.bar([0.12, y, z], [0.48, y, z], 0.02, c.accent);
      c.bar([0.48, y, -1.22], [0.48, y, -0.82], 0.02, c.accent);
      c.bar([0.12, y, -1.22], [0.12, y, -0.82], 0.02, c.accent);
    }
    c.drum(0.24, 0.24, 0.06, c.steel, 0.3, 3.52, -1.02);
    c.bar([0.3, 3.55, -1.02], [0.3, 4.25, -1.02], 0.03, c.steel);
    c.ball(0.08, c.amber, 0.3, 4.32, -1.02);
    c.drum(0.12, 0.04, 0.1, c.white, 0.3, 3.8, -0.82, [0.6, 0, 0]);
    // The crane off the tower: its boom out over the right side, with the
    // cable and the hook hanging off its tip.
    c.bar([0.48, 3.42, -0.9], [1.0, 3.42, -0.9], 0.045, c.paint);
    c.bar([1.0, 3.42, -0.9], [1.0, 2.5, -0.9], 0.016, c.dark);
    c.ring(0.07, 0.02, c.steel, 1.0, 2.44, -0.9);
    // The board on the tail, where the crawler's name goes.
    c.box(1.0, 0.46, 0.04, c.paint, 0, 0.72, -1.272);
  }
};

/// Whether a body style is one of the themed carts': its body and fittings
/// are built here rather than in src/models/golfCart.js.
export function isThemedBody(body) {
  return Boolean(THEMES[body]);
}

// The start screen's own corner of the course: the course's sky over a ring
// of far hills, a low deck of clouds and the sun along the horizon, a
// putting green with its pin, a bunker, a pond with reeds, lily pads and
// ducks paddling across it, trees and wildflowers round the stone pad the
// cart turns on, the clubhouse with its chimney trailing smoke, a pair of
// chequered marker flags with bunting over the pad, hot-air balloons adrift
// over the hills, butterflies in the flowers, and people out on the fairway
// and the green playing the course. Every colour follows the course picked,
// so the screen a race starts from is the course itself.

import * as THREE from 'three';
import { smoothstep } from './course/layout.js';
import { material, part } from './models/parts.js';
import { createGolfer } from './models/golfer.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Where the sun hangs: low over the viewer's right shoulder, so its glow
// lies along the horizon beside the cart rather than up out of the frame.
const SUN_AZIMUTH = 0.11;
const SUN_ELEVATION = 0.04;
const SUN_DIR = new THREE.Vector3(
  Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
  Math.sin(SUN_ELEVATION),
  -Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION)
);

// The dome of sky around the stage: its rim lies out in the fog behind the
// ring of hills, and below the horizon it is the fog's own colour, so the
// far edge of the ground melts into it.
const SKY_RADIUS = 130;

// The stone pad the cart turns on: the ring painted on it, and the
// chequered kerb round its foot like the line a race starts from.
const PAD_RADIUS = 2.4;
const RING_INNER = 1.95;
const RING_OUTER = 2.2;
const KERB_RADIUS = 2.86;
const KERB_COUNT = 28;
const GROUND_Y = -0.16;
const FAIRWAY_Y = -0.12;

// The putting green with its pin, the bunker beside it, the clubhouse out
// across the fairway and the pair of markers over the pad.
const GREEN = { x: 3.2, z: -9.2, rx: 2.6, rz: 1.9 };
const PIN = { x: 4.4, z: -9.4, height: 1.6 };
const BUNKER = { x: -3.3, z: -6.2, rx: 1.9, rz: 1.25 };
const HOUSE = { x: 9.8, z: -21, scale: 0.58, turn: -0.42 };
const MARKERS = [
  { x: -1.9, z: -4.9, side: -1 },
  { x: 1.9, z: -4.9, side: 1 }
];
const MARKER_HEIGHT = 2.6;
const BUNTING_HEIGHT = 1.9;
const BUNTING_SAG = 0.42;
const BUNTING_COUNT = 9;
const BUNTING_COLORS = ['#f2b21c', '#d64541', '#fbf4dd', '#3aa6a0'];
const FLOWER_COLORS = ['#fff6e0', '#ffd54a', '#ff9bb0'];

// The fairway's lighter grass laps the pad out to this far; beyond it the
// rough carries on to the horizon.
const FAIRWAY_RADIUS = 13;

// The pond out on the fairway behind the pad, with its reeds and lily pads
// and the ducks that paddle slow circles across it.
const POND = { x: -8.0, z: -13.0, rx: 3.0, rz: 2.0 };
const DUCK_COUNT = 2;

// The hot-air balloons adrift over the course, each drifting on the breeze a
// little either way of where it hangs: far out over the hills, low enough to
// sit in the band of sky the camera sees above the clubhouse roof.
const BALLOONS = [
  { x: -12, y: 5.2, z: -42, r: 1.7, drift: 3.2, speed: 0.05, phase: 0.4 },
  { x: 1, y: 5.3, z: -44, r: 1.8, drift: 3.4, speed: 0.043, phase: 2.3 },
  { x: 28, y: 5.4, z: -40, r: 1.9, drift: 3.8, speed: 0.036, phase: 4.1 }
];
const BALLOON_PALETTES = [
  ['#f2b21c', '#d64541', '#fbf4dd'],
  ['#3aa6a0', '#fbf4dd', '#2d6cdf'],
  ['#e07a5f', '#ffd166', '#f5f0e1']
];

// The butterflies over the flowers: how many, and how far they wander from
// the bloom each one keeps to.
const BUTTERFLY_COUNT = 6;
const BUTTERFLY_COLORS = ['#ffd166', '#f3a0c0', '#9fd8f5', '#fbf4dd'];

// The people out on the course behind the cart, playing it the way the
// race's golfers do (see src/models/golfer.js): three over their balls out on
// the course and one rolling a putt at the pin on the green. `facing` is
// where each stands looking, as an offset from themselves.
const START_GOLFERS = [
  {
    x: 0.2, z: -12.2, facing: [PIN.x - 0.2, PIN.z + 12.2],
    shirt: '#f5c542', pants: '#3b4a6b', hair: '#2b1d12', cap: '#c9302c', skin: '#a56c46', phase: 0
  },
  {
    x: -1.2, z: -11.2, facing: [-1.6, -6.4],
    shirt: '#6fb3e0', pants: '#2b2f3a', hair: '#1f1a14', cap: '#2a9d8f', capStyle: 'bucket',
    skin: '#a56c46', phase: 2.4
  },
  {
    x: 5.6, z: -13.6, facing: [PIN.x - 5.6, PIN.z + 13.6],
    shirt: '#e07a5f', pants: '#e5e7eb', shorts: true, hair: '#3d2b1f', cap: '#f4f4f4',
    capStyle: 'visor', skin: '#e8b48c', phase: 3.1
  },
  {
    x: 2.4, z: -9.0, facing: [PIN.x - 2.4, PIN.z + 9.0],
    shirt: '#9c6ade', pants: '#f5f5f0', shorts: true, hair: '#e6c15a',
    cap: '#ffffff', ponytail: true, skin: '#c98a62', phase: 1.1,
    putting: true, hole: { x: PIN.x, z: PIN.z }
  }
];

// The cart the golfers on the start screen are told of: it is parked far
// out of their sight, so they stand to their balls and play on rather than
// scattering from the cart turning on its pad.
const FAR_CART = { x: 0, z: 400, heading: 0, speed: 0 };

// The start screen's own life: confetti drifting down round the pad, petals
// the breeze carries across the fairway and a flock of birds crossing the sky
// over the hills, so the corner of the course is never a still picture.
const CONFETTI_COUNT = 30;
const CONFETTI_COLORS = ['#ffcf3d', '#fbf4dd', '#d64541', '#3aa6a0', '#ff9bb0'];
const PETAL_COUNT = 14;
const PETAL_COLORS = ['#fff1d6', '#ffd166', '#ffb3c1', '#fbf4dd'];
const FLOCK = 9;

// The trees round the pad: their places and how tall they stand. Lower
// ones stand close in, where they frame the cart; taller ones fill the
// skyline further out on a wide panel.
const TREES = [
  [-4.4, -4.6, 2.6], [3.5, -4.4, 2.3], [-5.6, -3.6, 2.8], [5.2, -3.7, 2.4],
  [-5.8, -5.8, 3.2], [5.9, -5.4, 2.7], [-4.5, -8.8, 2.2], [7.0, -8.0, 3.2],
  [-7.5, -8.4, 3.4], [6.9, -11.9, 2.9], [-5.9, -10.6, 2.9], [8.6, -10.0, 3.5],
  [-9.4, -11.2, 3.7], [-7.2, -13.2, 3.1], [11.4, -11.2, 3.8], [12.9, -9.6, 3.7],
  [-11.6, -14.8, 3.9], [2.8, -14.4, 3.4],
  [-13.6, -19.4, 4.4], [17.4, -20.8, 4.6], [-16.4, -14.0, 4.5], [17.8, -15.2, 4.3],
  [-5.2, -19.0, 4.3], [2.6, -21.6, 4.2], [-18.6, -20.4, 4.7], [19.4, -22.6, 4.8],
  [-9.6, -21.6, 4.5], [17.4, -26.4, 4.7], [-2.2, -25.2, 4.4], [4.4, -25.6, 4.3],
  [-12.6, -25.6, 4.6], [-20.4, -14.2, 4.2], [20.6, -16.8, 4.0], [-15.6, -24.2, 4.5]
];

/// Builds the start screen's world into `root`, painted in `course`'s own
/// colours, and returns { paint, update } to repaint it for another course
/// and to move the clouds and flags as the screen is held.
export function createStartScenery(root, course) {
  const group = new THREE.Group();
  root.add(group);

  // Colours mixed while painting, kept and reused rather than made anew.
  const colorA = new THREE.Color();
  const colorB = new THREE.Color();
  const colorC = new THREE.Color();
  const glow = new THREE.Color('#fff1c4');
  const matrix = new THREE.Object3D();
  const flags = [];
  const canopySets = [];
  let time = 0;

  // The ground: the course's rough out to the horizon, the fairway's
  // lighter lap round the pad, and the stone pad the cart turns on with its
  // painted ring and the chequered kerb round its foot.
  const rough = new THREE.Mesh(
    new THREE.CircleGeometry(90, 48),
    material(course.ground, 0.95)
  );
  rough.rotation.x = -Math.PI / 2;
  rough.position.y = GROUND_Y;
  group.add(rough);

  // The fairway round the pad is mown in stripes, light and dark across its
  // width like the fairway of a course that has been cut for a race, so the
  // ground has the mower's own pattern on it rather than one flat green.
  const fairway = new THREE.Mesh(
    new THREE.CircleGeometry(FAIRWAY_RADIUS, 44),
    new THREE.MeshStandardMaterial({ color: course.fairway, roughness: 0.95, map: mowTexture() })
  );
  fairway.rotation.x = -Math.PI / 2;
  fairway.position.y = FAIRWAY_Y;
  group.add(fairway);

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(PAD_RADIUS, PAD_RADIUS + 0.2, 0.18, 40),
    material('#3a3f46', 0.85)
  );
  pad.position.y = -0.09;
  group.add(pad);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(RING_INNER, RING_OUTER, 48),
    material('#f3efe4', 0.7)
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.011;
  group.add(ring);

  // The kerb: 28 little blocks laid round the pad's foot, cream and ink in
  // turn, one draw call.
  const kerb = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    material('#ffffff', 0.7),
    KERB_COUNT
  );
  const kerbLight = new THREE.Color('#fbf4dd');
  const kerbDark = new THREE.Color('#20242b');
  for (let i = 0; i < KERB_COUNT; i++) {
    const angle = ((i + 0.5) / KERB_COUNT) * Math.PI * 2;
    matrix.position.set(Math.sin(angle) * KERB_RADIUS, -0.07, Math.cos(angle) * KERB_RADIUS);
    matrix.rotation.set(0, angle, 0);
    matrix.scale.set((2 * Math.PI * KERB_RADIUS) / KERB_COUNT * 1.03, 0.1, 0.5);
    matrix.updateMatrix();
    kerb.setMatrixAt(i, matrix.matrix);
    kerb.setColorAt(i, i % 2 ? kerbLight : kerbDark);
  }
  kerb.instanceMatrix.needsUpdate = true;
  if (kerb.instanceColor) kerb.instanceColor.needsUpdate = true;
  group.add(kerb);

  // The sky: a dome round the stage painted by vertex colours, pale where
  // it meets the fog and deeper overhead, with the sun's own warm glow
  // along the horizon on its side. It opts out of fog and tone mapping, so
  // its colours land exactly where the course's palette puts them.
  const skyGeometry = new THREE.SphereGeometry(SKY_RADIUS, 24, 16);
  const skyCount = skyGeometry.attributes.position.count;
  skyGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(skyCount * 3), 3));
  const skyColors = skyGeometry.getAttribute('color');
  const skyMix = new Float32Array(skyCount);
  const skyDirs = new Float32Array(skyCount * 3);
  for (let i = 0; i < skyCount; i++) {
    const x = skyGeometry.attributes.position.getX(i);
    const y = skyGeometry.attributes.position.getY(i);
    const z = skyGeometry.attributes.position.getZ(i);
    const height = y / SKY_RADIUS;
    // 0 at the horizon and 1 overhead, reached by the first ring above the
    // horizon so the band of sky in the frame takes the full gradient.
    skyMix[i] = clamp(height * 6, 0, 1);
    skyDirs[i * 3] = x / SKY_RADIUS;
    skyDirs[i * 3 + 1] = height;
    skyDirs[i * 3 + 2] = z / SKY_RADIUS;
  }
  const sky = new THREE.Mesh(skyGeometry, new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    toneMapped: false
  }));
  sky.renderOrder = -1000;
  group.add(sky);

  // The sun: a bright core inside a wide halo, low in the sky where its
  // glow is painted along the horizon.
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(),
    color: '#fff9e4',
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false
  }));
  sunDisc.position.set(SUN_DIR.x * 108, SUN_DIR.y * 108, SUN_DIR.z * 108);
  sunDisc.scale.setScalar(7.5);
  sunDisc.renderOrder = -999;
  group.add(sunDisc);
  const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(),
    color: '#ffe09a',
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false
  }));
  sunHalo.position.copy(sunDisc.position);
  sunHalo.scale.setScalar(34);
  sunHalo.renderOrder = -999;
  group.add(sunHalo);

  // The clouds: a low deck of flattened puffs in a few loose clusters
  // along the horizon, drifting slowly across the sky. One InstancedMesh,
  // one draw call.
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    fog: false,
    toneMapped: false
  });
  const puffs = [];
  const CLOUD_CLUSTERS = 9;
  for (let c = 0; c < CLOUD_CLUSTERS; c++) {
    const angle = -1.25 + (c / (CLOUD_CLUSTERS - 1)) * 2.5 + ((c * 13) % 5) * 0.03;
    const radius = 56 + ((c * 37) % 100) / 100 * 18;
    const cx = Math.sin(angle) * radius;
    const cz = -Math.cos(angle) * radius;
    const spread = 5 + ((c * 53) % 100) / 100 * 5;
    const lift = 6.4 + ((c * 29) % 100) / 100 * 1.5;
    const count = 4 + (c % 3);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      puffs.push({
        x: cx + Math.sin(a) * spread * 0.55,
        y: lift + ((i * 23) % 5) / 5 * spread * 0.16,
        z: cz + Math.cos(a) * spread * 0.4,
        sx: spread * (0.62 + ((i * 17) % 9) / 9 * 0.5),
        sy: spread * (0.2 + ((i * 13) % 5) / 5 * 0.12),
        sz: spread * (0.5 + ((i * 23) % 9) / 9 * 0.4)
      });
    }
  }
  const cloudMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    cloudMat,
    puffs.length
  );
  puffs.forEach((puff, i) => {
    matrix.position.set(puff.x, puff.y, puff.z);
    matrix.rotation.set(0, i * 0.7, 0);
    matrix.scale.set(puff.sx, puff.sy, puff.sz);
    matrix.updateMatrix();
    cloudMesh.setMatrixAt(i, matrix.matrix);
  });
  cloudMesh.instanceMatrix.needsUpdate = true;
  clouds.add(cloudMesh);
  group.add(clouds);

  // The hot-air balloons over the course: bright against the sky and the
  // hills, drifting slowly either side of where each hangs.
  const balloons = BALLOONS.map((spec, i) => {
    const balloon = makeBalloon(spec.r, BALLOON_PALETTES[i % BALLOON_PALETTES.length]);
    balloon.position.set(spec.x, spec.y, spec.z);
    group.add(balloon);
    return { ...spec, node: balloon };
  });

  // The far hills: a ring of rounded domes out in the fog, so the horizon
  // has a skyline and the world does not end at the brim of the ground.
  const HILL_COUNT = 30;
  const hillMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    material('#ffffff', 1, { flatShading: true }),
    HILL_COUNT
  );
  const hillData = [];
  for (let i = 0; i < HILL_COUNT; i++) {
    const angle = (i / HILL_COUNT) * Math.PI * 2 + (i % 5) * 0.06;
    const radius = 56 + ((i * 37) % 100) / 100 * 26;
    const height = 9 + ((i * 53) % 100) / 100 * 5;
    const width = 15 + ((i * 71) % 100) / 100 * 14;
    hillData.push({ shade: 0.42 + ((i * 29) % 100) / 100 * 0.3 });
    matrix.position.set(Math.cos(angle) * radius, GROUND_Y - height * 0.48, Math.sin(angle) * radius);
    matrix.rotation.set(0, ((i * 47) % 100) / 100 * Math.PI, 0);
    matrix.scale.set(width, height, width * 0.85);
    matrix.updateMatrix();
    hillMesh.setMatrixAt(i, matrix.matrix);
  }
  hillMesh.instanceMatrix.needsUpdate = true;
  group.add(hillMesh);

  // The putting green with its collar, cup and pin, and the bunker beside
  // it — the hazards of the course the race would run on, in miniature.
  const green = new THREE.Mesh(
    new THREE.CircleGeometry(1, 28),
    material(course.green, 0.95)
  );
  green.rotation.x = -Math.PI / 2;
  green.scale.set(GREEN.rx, GREEN.rz, 1);
  green.position.set(GREEN.x, -0.1, GREEN.z);
  group.add(green);

  const collar = new THREE.Mesh(
    new THREE.RingGeometry(1, 1.09, 28),
    material(course.green, 0.95)
  );
  collar.rotation.x = -Math.PI / 2;
  collar.scale.set(GREEN.rx, GREEN.rz, 1);
  collar.position.set(GREEN.x, -0.102, GREEN.z);
  group.add(collar);

  const cup = new THREE.Mesh(
    new THREE.CircleGeometry(0.14, 16),
    material('#1b2a1e', 0.9)
  );
  cup.rotation.x = -Math.PI / 2;
  cup.position.set(PIN.x, -0.092, PIN.z);
  group.add(cup);

  const cupRing = new THREE.Mesh(
    new THREE.RingGeometry(0.14, 0.2, 16),
    material('#f8f5ea', 0.8)
  );
  cupRing.rotation.x = -Math.PI / 2;
  cupRing.position.set(PIN.x, -0.094, PIN.z);
  group.add(cupRing);

  const pinBase = -0.1;
  part(
    group,
    new THREE.CylinderGeometry(0.028, 0.032, PIN.height, 8),
    material('#f4f1e6', 0.5),
    [PIN.x, pinBase + PIN.height / 2, PIN.z]
  );
  const pinFlag = new THREE.Group();
  pinFlag.position.set(PIN.x, pinBase + PIN.height - 0.08, PIN.z);
  group.add(pinFlag);
  part(
    pinFlag,
    new THREE.PlaneGeometry(0.46, 0.28),
    material('#d64541', 0.7, { side: THREE.DoubleSide }),
    [-0.23, 0, 0]
  );
  flags.push({ node: pinFlag, phase: 0.6, rate: 2.6, swing: 0.34 });

  const bunker = new THREE.Mesh(
    new THREE.CircleGeometry(1, 22),
    material(course.sand, 1)
  );
  bunker.rotation.x = -Math.PI / 2;
  bunker.scale.set(BUNKER.rx, BUNKER.rz, 1);
  bunker.position.set(BUNKER.x, -0.096, BUNKER.z);
  group.add(bunker);

  // The pond out on the fairway: a bank of sand round deep blue water, a
  // ring of ripples spreading across it, lily pads at the edges, reeds in the
  // shallows and two ducks paddling slow circles over it.
  const pondRim = new THREE.Mesh(
    new THREE.RingGeometry(0.88, 1.14, 34),
    material(course.sand, 0.95)
  );
  pondRim.rotation.x = -Math.PI / 2;
  pondRim.scale.set(POND.rx, POND.rz, 1);
  pondRim.position.set(POND.x, -0.152, POND.z);
  group.add(pondRim);

  const pondWater = new THREE.Mesh(
    new THREE.CircleGeometry(1, 34),
    material('#2f8fd6', 0.14, { metalness: 0.35, emissive: '#0d2233' })
  );
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.scale.set(POND.rx, POND.rz, 1);
  pondWater.position.set(POND.x, -0.146, POND.z);
  group.add(pondWater);

  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 0.96, 30),
    new THREE.MeshBasicMaterial({
      color: '#bfe6ff',
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      toneMapped: false
    })
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.set(POND.x, -0.14, POND.z);
  group.add(ripple);

  const lilyMat = material('#4f9a4a', 0.85);
  for (const [dx, dz, s] of [[-1.5, 0.5, 0.42], [1.1, -0.5, 0.34], [-0.2, -0.95, 0.3]]) {
    const pad2 = new THREE.Mesh(new THREE.CircleGeometry(1, 12), lilyMat);
    pad2.rotation.x = -Math.PI / 2;
    pad2.scale.setScalar(s);
    pad2.position.set(POND.x + dx, -0.138, POND.z + dz);
    group.add(pad2);
  }

  // The reeds along one bank, leaning out over the water.
  const REED_COUNT = 18;
  const reeds = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.035, 1, 5),
    material('#6f9a45', 0.9),
    REED_COUNT
  );
  for (let i = 0; i < REED_COUNT; i++) {
    const a = 1.9 + (i / REED_COUNT) * 1.6 + ((i * 7) % 5) * 0.02;
    const reach = 0.84 + (((i * 13) % 7) / 7) * 0.18;
    const x = POND.x + Math.cos(a) * POND.rx * reach;
    const z = POND.z + Math.sin(a) * POND.rz * reach;
    const h = 0.5 + (((i * 23) % 9) / 9) * 0.55;
    matrix.position.set(x, -0.16 + h / 2, z);
    matrix.rotation.set(Math.cos(a) * 0.12, i * 0.7, Math.sin(a) * 0.12);
    matrix.scale.set(1, h, 1);
    matrix.updateMatrix();
    reeds.setMatrixAt(i, matrix.matrix);
  }
  reeds.instanceMatrix.needsUpdate = true;
  group.add(reeds);

  const duckBody = material('#f6f2e6', 0.8);
  const duckBeak = material('#f29b38', 0.7);
  const ducks = [];
  for (let i = 0; i < DUCK_COUNT; i++) {
    const duck = new THREE.Group();
    part(duck, new THREE.SphereGeometry(0.22, 10, 8), duckBody, [0, 0, 0], {
      scale: [1.3, 0.85, 0.95]
    });
    part(duck, new THREE.SphereGeometry(0.12, 10, 8), duckBody, [0.24, 0.2, 0]);
    part(duck, new THREE.ConeGeometry(0.05, 0.15, 6), duckBeak, [0.38, 0.18, 0], {
      rotation: [0, 0, -Math.PI / 2]
    });
    part(duck, new THREE.ConeGeometry(0.08, 0.22, 6), duckBody, [-0.28, 0.12, 0], {
      rotation: [0, 0, Math.PI / 2 + 0.5]
    });
    group.add(duck);
    ducks.push(duck);
  }

  // The people out playing the course: a pair over their balls on the
  // fairway and one lining up a putt on the green, each with the same swing,
  // flight and roll the race's golfers have. The ground they play on is the
  // green, the bunker, the fairway and the rough drawn here, so the ball lies
  // on exactly what is seen, and the cup the putt rolls at is the pin's own.
  const play = {
    bounds: { x: 80, z: 80 },
    hazards: [],
    heightAt(x, z) {
      if (((x - GREEN.x) / GREEN.rx) ** 2 + ((z - GREEN.z) / GREEN.rz) ** 2 < 1) return -0.1;
      if (((x - BUNKER.x) / BUNKER.rx) ** 2 + ((z - BUNKER.z) / BUNKER.rz) ** 2 < 1) return -0.096;
      if (x * x + z * z < PAD_RADIUS * PAD_RADIUS) return 0;
      if (x * x + z * z < FAIRWAY_RADIUS * FAIRWAY_RADIUS) return FAIRWAY_Y;
      return GROUND_Y;
    }
  };
  const golfers = START_GOLFERS.map((spot) => {
    const { x, z, facing, ...look } = spot;
    const golfer = createGolfer(look);
    const yaw = Math.atan2(facing[0], facing[1]);
    golfer.group.position.set(x, play.heightAt(x, z), z);
    golfer.group.rotation.y = yaw;
    golfer.home.x = x;
    golfer.home.z = z;
    golfer.home.yaw = yaw;
    group.add(golfer.group);
    group.add(golfer.shadow);
    return golfer;
  });

  // The trees: round-topped ones and pines, a few close in round the pad
  // and a taller crowd out at the back, coloured from the course's own
  // trees. Each set is one InstancedMesh.
  const random = seededRandom(20240611);
  const round = [];
  const pines = [];
  // A tree that would stand in the pond steps back from it, so the water is
  // ringed by grass rather than growing trees out of it.
  const inPond = (x, z, grow = 0) =>
    ((x - POND.x) / (POND.rx + grow)) ** 2 + ((z - POND.z) / (POND.rz + grow)) ** 2 < 1;
  TREES.forEach(([x, z, height], i) => {
    if (inPond(x, z, 0.7)) return;
    const pine = i % 3 === 1;
    const tree = {
      x,
      z,
      y: GROUND_Y,
      s: height / (pine ? 7.8 : 7.5),
      r: random() * Math.PI * 2,
      tint: i % 4
    };
    (pine ? pines : round).push(tree);
  });
  const trunkMat = material('#6b4a2b', 0.95);
  const canopyMat = material('#ffffff', 0.9, { flatShading: true });
  for (const [list, geometry, lift] of [
    [round, new THREE.IcosahedronGeometry(2.2, 1), 4.4],
    [round, new THREE.IcosahedronGeometry(1.5, 1), 6.0],
    [pines, new THREE.ConeGeometry(1.9, 5, 8), 4.5],
    [pines, new THREE.ConeGeometry(1.25, 3.4, 8), 6.1]
  ]) {
    const mesh = copies(group, list, geometry, canopyMat, lift);
    if (mesh) canopySets.push({ mesh, list });
  }
  copies(group, round, new THREE.CylinderGeometry(0.28, 0.4, 3.2, 8), trunkMat, 1.6);
  copies(group, pines, new THREE.CylinderGeometry(0.25, 0.35, 3.0, 8), trunkMat, 1.5);

  // Bushes and wildflowers scatter the fairway round the pad: low facets
  // in the course's own greens and little dots of cream, gold and pink,
  // so the ground has something to look at up close.
  const bushes = [];
  const bushSpots = [];
  const inside = (x, z, spot, grow) =>
    ((x - spot.x) / (spot.rx + grow)) ** 2 + ((z - spot.z) / (spot.rz + grow)) ** 2 < 1;
  for (let i = 0; i < 400 && bushes.length < 20; i++) {
    const angle = (random() * 2 - 1) * 1.9;
    const radius = 3.7 + random() * 5.6;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    if (inside(x, z, GREEN, 0.5) || inside(x, z, BUNKER, 0.5)) continue;
    if (MARKERS.some((m) => Math.hypot(x - m.x, z - m.z) < 0.7)) continue;
    if (TREES.some((t) => Math.hypot(x - t[0], z - t[1]) < 1.1)) continue;
    if (bushSpots.some((b) => Math.hypot(x - b.x, z - b.z) < 1.0)) continue;
    bushSpots.push({ x, z });
    bushes.push({
      x,
      z,
      y: GROUND_Y,
      s: 0.5 + random() * 0.42,
      r: random() * Math.PI * 2,
      tint: bushes.length % 4
    });
  }
  const shrub = new THREE.IcosahedronGeometry(1, 0);
  shrub.scale(1, 0.68, 1);
  const bushMesh = copies(group, bushes, shrub, canopyMat, 0.42);
  if (bushMesh) canopySets.push({ mesh: bushMesh, list: bushes });

  const flowers = [];
  const flowerSpots = [];
  for (let i = 0; i < 900 && flowers.length < 96; i++) {
    const angle = (random() * 2 - 1) * 2.3;
    const radius = 3.9 + random() * 7.6;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    if (inside(x, z, GREEN, 0.3) || inside(x, z, BUNKER, 0.3)) continue;
    if (flowerSpots.some((f) => Math.hypot(x - f.x, z - f.z) < 0.5)) continue;
    flowerSpots.push({ x, z });
    flowers.push({
      x,
      z,
      y: FAIRWAY_Y,
      s: 0.05 + random() * 0.035,
      r: random() * Math.PI * 2,
      tint: flowers.length % FLOWER_COLORS.length
    });
  }
  const flowerMesh = copies(
    group,
    flowers,
    new THREE.SphereGeometry(1, 6, 5),
    material('#ffffff', 0.8),
    0.5
  );

  // The butterflies: bright wings fluttering over the flowers, each keeping
  // to one bloom while it wanders about it, the wings clapping open and
  // shut. Two InstancedMeshes, a right wing and a left.
  const wingGeometry = new THREE.PlaneGeometry(0.14, 0.1);
  wingGeometry.translate(0.07, 0, 0);
  const wingMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    side: THREE.DoubleSide,
    toneMapped: false
  });
  const wingsRight = new THREE.InstancedMesh(wingGeometry, wingMat, BUTTERFLY_COUNT);
  const wingsLeft = new THREE.InstancedMesh(wingGeometry, wingMat, BUTTERFLY_COUNT);
  wingsRight.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wingsLeft.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wingsRight.frustumCulled = false;
  wingsLeft.frustumCulled = false;
  const butterflies = [];
  for (let i = 0; i < BUTTERFLY_COUNT; i++) {
    const bloom = flowerSpots[(i * 7 + 2) % flowerSpots.length];
    butterflies.push({
      x: bloom.x,
      z: bloom.z,
      phase: i * 1.7,
      speed: 0.36 + (i % 3) * 0.08,
      wander: 0.5 + (i % 4) * 0.16,
      turn: 0.5 + (i % 3) * 0.22
    });
    const tint = BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length];
    wingsRight.setColorAt(i, colorA.set(tint));
    wingsLeft.setColorAt(i, colorA.set(tint));
  }
  if (wingsRight.instanceColor) wingsRight.instanceColor.needsUpdate = true;
  if (wingsLeft.instanceColor) wingsLeft.instanceColor.needsUpdate = true;
  group.add(wingsRight, wingsLeft);

  // The clubhouse across the fairway: a stone plinth, pale walls, a hipped
  // roof and a veranda with the club's flag on its post, with its board
  // over the door.
  const house = new THREE.Group();
  const wallMat = material('#f1e7d2', 0.85);
  const roofMat = material('#6d3b34', 0.8);
  const stoneMat = material('#cfc6b4', 0.92);
  const glassMat = material('#ffe2a6', 0.35, { emissive: '#ffcf6a', emissiveIntensity: 0.45 });
  const woodMat = material('#7a5a3a', 0.85);
  const poleMat = material('#f4f4f4', 0.5);
  const clubFlagMat = material('#c9302c', 0.7, { side: THREE.DoubleSide });

  const wallTop = 5.6;
  part(house, new THREE.BoxGeometry(20, 1.2, 15), stoneMat, [0, 0.6, 0]);
  part(house, new THREE.BoxGeometry(16, 4.4, 11), wallMat, [0, 3.4, 0]);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(12.2, 3.4, 8.4);
  roof.position.set(0, wallTop + 1.7, 0);
  house.add(roof);
  part(house, new THREE.BoxGeometry(1.4, 3.0, 1.4), stoneMat, [-5, wallTop + 2.1, 2.4]);
  part(house, new THREE.BoxGeometry(1.9, 2.9, 0.24), woodMat, [0, 2.65, 5.56]);

  const windows = [
    [-5.3, 3.7, 5.56, 0], [5.3, 3.7, 5.56, 0],
    [-8.06, 3.7, -1.8, Math.PI / 2], [8.06, 3.7, -1.8, Math.PI / 2]
  ];
  const windowMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.6, 1.9, 0.18),
    glassMat,
    windows.length
  );
  windows.forEach(([x, y, z, turn], i) => {
    matrix.position.set(x, y, z);
    matrix.rotation.set(0, turn, 0);
    matrix.scale.set(1, 1, 1);
    matrix.updateMatrix();
    windowMesh.setMatrixAt(i, matrix.matrix);
  });
  windowMesh.instanceMatrix.needsUpdate = true;
  house.add(windowMesh);

  part(house, new THREE.BoxGeometry(19, 0.3, 4.4), woodMat, [0, 1.35, 7.6]);
  part(house, new THREE.BoxGeometry(19.4, 0.3, 4.8), roofMat, [0, 5.3, 7.6]);
  for (const side of [-1, 1]) {
    part(house, new THREE.BoxGeometry(0.3, 4.0, 0.3), woodMat, [side * 8.6, 3.3, 9.4]);
  }
  for (const [y, z] of [[0.9, 10.0], [0.45, 10.7]]) {
    part(house, new THREE.BoxGeometry(5, 0.32, 0.8), stoneMat, [0, y, z]);
  }
  part(house, new THREE.CylinderGeometry(0.09, 0.09, 7, 8), poleMat, [8.6, 4.85, 9.4]);
  const clubFlag = new THREE.Group();
  clubFlag.position.set(8.6, 7.4, 9.4);
  house.add(clubFlag);
  part(clubFlag, new THREE.PlaneGeometry(1.6, 1.0), clubFlagMat, [0.85, 0, 0]);
  flags.push({ node: clubFlag, phase: 1.7, rate: 2.4, swing: 0.4 });

  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.0),
    new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.6 })
  );
  board.position.set(0, 4.6, 5.6);
  house.add(board);

  house.position.set(HOUSE.x, GROUND_Y, HOUSE.z);
  house.rotation.y = HOUSE.turn;
  house.scale.setScalar(HOUSE.scale);
  group.add(house);

  // The clubhouse chimney's smoke: pale puffs that rise off the chimney pot,
  // spread and thin out over the roof, over and over.
  const SMOKE_COUNT = 5;
  const smokeMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: '#dfe5ea',
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      toneMapped: false
    }),
    SMOKE_COUNT
  );
  smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  smokeMesh.frustumCulled = false;
  house.add(smokeMesh);

  // The marker flags over the pad: two posts in white with gold caps,
  // chequered cloth flapping in towards the cart.
  const checkerMat = new THREE.MeshStandardMaterial({
    map: checkerTexture(),
    roughness: 0.85,
    side: THREE.DoubleSide
  });
  const capMat = material('#f2b21c', 0.4);
  const markerPole = new THREE.CylinderGeometry(0.045, 0.055, MARKER_HEIGHT, 8);
  const markerCap = new THREE.SphereGeometry(0.085, 10, 8);
  const markerCloth = new THREE.PlaneGeometry(0.64, 0.42);
  for (const spot of MARKERS) {
    part(group, markerPole, poleMat, [spot.x, FAIRWAY_Y + MARKER_HEIGHT / 2, spot.z]);
    part(group, markerCap, capMat, [spot.x, FAIRWAY_Y + MARKER_HEIGHT + 0.04, spot.z]);
    const pivot = new THREE.Group();
    pivot.position.set(spot.x, FAIRWAY_Y + MARKER_HEIGHT - 0.3, spot.z);
    group.add(pivot);
    // The cloth flies in towards the cart: right off the left post and
    // left off the right one.
    part(pivot, markerCloth, checkerMat, [-spot.side * 0.34, 0, 0]);
    flags.push({ node: pivot, phase: spot.side > 0 ? 0.4 : 2.1, rate: 3.0, swing: 0.58 });
  }

  // Bunting strung from post to post behind the cart: triangles of gold,
  // red, cream and teal sagging over the pad, swinging a little in the air.
  const bunting = new THREE.Group();
  bunting.position.set(0, BUNTING_HEIGHT, MARKERS[0].z);
  group.add(bunting);
  const pennant = new THREE.CircleGeometry(0.15, 3);
  const buntingMesh = new THREE.InstancedMesh(
    pennant,
    material('#ffffff', 0.85, { side: THREE.DoubleSide }),
    BUNTING_COUNT
  );
  const buntingSpan = Math.abs(MARKERS[1].x - MARKERS[0].x) - 0.2;
  for (let i = 0; i < BUNTING_COUNT; i++) {
    const t = (i + 0.5) / BUNTING_COUNT;
    const x = (t - 0.5) * buntingSpan;
    const sag = BUNTING_SAG * (1 - Math.abs(x / (buntingSpan / 2)) ** 2);
    matrix.position.set(x, -sag - 0.15, 0);
    matrix.rotation.set(0, 0, -Math.PI / 2);
    matrix.scale.set(1, 1, 1);
    matrix.updateMatrix();
    buntingMesh.setMatrixAt(i, matrix.matrix);
    buntingMesh.setColorAt(i, colorA.set(BUNTING_COLORS[i % BUNTING_COLORS.length]));
  }
  buntingMesh.instanceMatrix.needsUpdate = true;
  if (buntingMesh.instanceColor) buntingMesh.instanceColor.needsUpdate = true;
  bunting.add(buntingMesh);

  // The confetti: little slips of the clubhouse's gold, cream, red and teal
  // falling round the pad, swaying and tumbling on the air, so the corner
  // of the course is always celebrating something. One InstancedMesh.
  const confetti = [];
  for (let i = 0; i < CONFETTI_COUNT; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 2.2 + random() * 3.4;
    confetti.push({
      x: Math.sin(angle) * radius,
      z: -Math.cos(angle) * radius * 0.9 - 0.8,
      speed: 0.14 + random() * 0.12,
      phase: random(),
      swayAmp: 0.24 + random() * 0.42,
      swayRate: 0.8 + random() * 0.9,
      spin: 1.4 + random() * 2.2,
      s: 0.8 + random() * 0.6,
      tint: i % CONFETTI_COLORS.length
    });
  }
  const confettiMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.075, 0.12),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      toneMapped: false
    }),
    CONFETTI_COUNT
  );
  confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  confettiMesh.frustumCulled = false;
  for (let i = 0; i < CONFETTI_COUNT; i++) {
    confettiMesh.setColorAt(i, colorA.set(CONFETTI_COLORS[confetti[i].tint]));
  }
  if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
  group.add(confettiMesh);

  // The petals the breeze carries across the fairway: little slips of cream,
  // gold and pink drifting past and tumbling as they go, so the air over the
  // course moves as the clouds above it do.
  const petals = [];
  for (let i = 0; i < PETAL_COUNT; i++) {
    petals.push({
      z: -1.2 - random() * 8.4,
      y: 0.45 + random() * 2.5,
      speed: 0.032 + random() * 0.03,
      phase: random(),
      sway: 0.25 + random() * 0.5,
      rate: 0.9 + random() * 0.8,
      s: 0.8 + random() * 0.5,
      tint: i % PETAL_COLORS.length
    });
  }
  const petalMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.11, 0.07),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      toneMapped: false
    }),
    PETAL_COUNT
  );
  petalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  petalMesh.frustumCulled = false;
  for (let i = 0; i < PETAL_COUNT; i++) {
    petalMesh.setColorAt(i, colorA.set(PETAL_COLORS[petals[i].tint]));
  }
  if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;
  group.add(petalMesh);

  // The flock of birds in a V, flying across the sky over the hills:
  // silhouettes flapping against the sky, so it is never still.
  const flock = new THREE.InstancedMesh(
    birdGeometry(),
    new THREE.MeshBasicMaterial({
      color: '#273745',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      fog: false,
      toneMapped: false
    }),
    FLOCK
  );
  flock.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flock.frustumCulled = false;
  group.add(flock);

  /// Paints the whole corner in a course's own colours: its sky, its fog,
  /// its rough, its fairway, its hills, its trees, its green and sand and
  /// the roof of its clubhouse.
  function paint(palette) {
    root.background.set(palette.sky);
    root.fog.color.set(palette.fog);
    rough.material.color.set(palette.ground);
    fairway.material.color.set(palette.fairway);

    // The sky: pale with the fog where it meets the ground, deepening to
    // the course's own sky overhead, with the sun's warm glow along the
    // horizon on its side.
    const horizon = colorA.set(palette.sky);
    const top = colorB.set(palette.sky).offsetHSL(0, 0.1, -0.16);
    const fogColor = colorC.set(palette.fog);
    const colors = skyColors.array;
    for (let i = 0; i < skyMix.length; i++) {
      const mix = skyMix[i];
      const j = i * 3;
      colorA.copy(horizon).lerp(top, mix);
      colorA.lerp(fogColor, (1 - smoothstep(0.03, 0.28, mix)) * 0.85);
      const d = skyDirs[j] * SUN_DIR.x + skyDirs[j + 1] * SUN_DIR.y + skyDirs[j + 2] * SUN_DIR.z;
      if (d > 0.6) {
        const shine = Math.pow(d, 70) * (1 - smoothstep(0.04, 0.34, mix)) * 0.8;
        if (shine > 0.002) colorA.lerp(glow, Math.min(1, shine));
      }
      colors[j] = colorA.r;
      colors[j + 1] = colorA.g;
      colors[j + 2] = colorA.b;
    }
    skyColors.needsUpdate = true;

    // The hills: the course's rough giving way to its fog as they recede.
    const nearColor = colorA.set(palette.ground);
    const farColor = colorB.set(palette.fog);
    for (let i = 0; i < hillData.length; i++) {
      hillMesh.setColorAt(i, colorC.copy(nearColor).lerp(farColor, hillData[i].shade));
    }
    hillMesh.instanceColor.needsUpdate = true;

    // The trees and bushes take the course's own greens, and the flowers
    // keep their cream, gold and pink, which stand out on any course.
    const tints = palette.trees;
    for (const { mesh, list } of canopySets) {
      for (let i = 0; i < list.length; i++) {
        mesh.setColorAt(i, colorA.set(tints[list[i].tint % tints.length]));
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    for (let i = 0; i < flowers.length; i++) {
      flowerMesh.setColorAt(i, colorA.set(FLOWER_COLORS[flowers[i].tint]));
    }
    if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;

    green.material.color.set(palette.green);
    collar.material.color.copy(colorA.set(palette.green)).lerp(colorB.set(palette.ground), 0.55);
    bunker.material.color.set(palette.sand);
    pondRim.material.color.set(palette.sand);
    roofMat.color.copy(colorA.set('#6d3b34')).lerp(colorB.set(palette.ground), 0.22);
  }

  /// Moves the world: the clouds drift across the sky, the flags and the
  /// bunting flutter in the breeze, and the sun's halo breathes.
  function update(dt) {
    time += dt;
    clouds.rotation.y += dt * 0.006;
    for (const flag of flags) {
      flag.node.rotation.y = Math.sin(time * flag.rate + flag.phase) * flag.swing;
    }
    bunting.rotation.z = Math.sin(time * 1.1) * 0.02;
    sunHalo.material.opacity = 0.55 + Math.sin(time * 0.8) * 0.06;

    // The confetti drifts down round the pad, swaying and tumbling as it
    // falls, and each slip is thrown up afresh as it reaches the grass.
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const slip = confetti[i];
      const fall = (time * slip.speed + slip.phase) % 1;
      const fade = Math.min(1, fall * 14) * Math.min(1, (1 - fall) * 14);
      const sway = Math.sin(time * slip.swayRate + slip.phase * 6.3) * slip.swayAmp;
      const drift = Math.cos(time * slip.swayRate * 0.7 + slip.phase * 4.1) * slip.swayAmp * 0.6;
      matrix.position.set(slip.x + sway, 4.4 - fall * 4.8, slip.z + drift);
      matrix.rotation.set(
        time * slip.spin + slip.phase * 2.1,
        time * slip.spin * 0.8 + slip.phase * 3.7,
        time * slip.spin * 0.6 + slip.phase * 5.3
      );
      matrix.scale.setScalar(slip.s * fade);
      matrix.updateMatrix();
      confettiMesh.setMatrixAt(i, matrix.matrix);
    }
    confettiMesh.instanceMatrix.needsUpdate = true;

    // The petals are carried across the fairway on the breeze, tumbling as
    // they go, so the air over the course moves as the clouds do above it.
    for (let i = 0; i < PETAL_COUNT; i++) {
      const petal = petals[i];
      const travel = (time * petal.speed + petal.phase) % 1;
      const fade = Math.min(1, travel * 12) * Math.min(1, (1 - travel) * 12);
      const x = -16 + travel * 32;
      const y = petal.y + Math.sin(time * petal.rate + petal.phase * 5.1) * 0.42;
      const z = petal.z + Math.cos(time * petal.rate * 0.7 + petal.phase * 3.3) * petal.sway;
      matrix.position.set(x, y, z);
      matrix.rotation.set(
        time * 1.8 + petal.phase * 4.1,
        time * 2.4 + petal.phase * 2.3,
        time * 1.3 + petal.phase * 6.7
      );
      matrix.scale.setScalar(petal.s * fade);
      matrix.updateMatrix();
      petalMesh.setMatrixAt(i, matrix.matrix);
    }
    petalMesh.instanceMatrix.needsUpdate = true;

    // The flock of birds crosses the sky over the hills, the V flapping as
    // it goes and coming round again beyond the edge of the frame. It flies
    // high enough to show against the sky itself, above the hills' skyline
    // and the clubhouse roof, so the flock is seen all the way across.
    const lead = -56 + ((time * 9) % 112);
    const leadY = 6 + Math.sin(time * 0.7) * 0.15;
    const leadZ = -30 + Math.sin(time * 0.24) * 2.2;
    for (let i = 0; i < FLOCK; i++) {
      const rank = Math.ceil(i / 2);
      const side = i === 0 ? 0 : i % 2 ? 1 : -1;
      const flap = 0.45 + 0.6 * (0.5 + 0.5 * Math.sin(time * 7.4 + i * 1.05));
      matrix.position.set(lead - rank * 2.0, leadY + side * rank * 0.05, leadZ + side * rank * 0.55);
      matrix.rotation.set(0, 0, side * -0.1);
      matrix.scale.set(1, flap, 1);
      matrix.updateMatrix();
      flock.setMatrixAt(i, matrix.matrix);
    }
    flock.instanceMatrix.needsUpdate = true;

    // The pond: rings of ripples spreading out across the water, and the
    // ducks paddling their slow circles, bobbing as they go.
    const spread = (time * 0.14) % 1;
    ripple.scale.set(POND.rx * (0.2 + spread * 0.78), POND.rz * (0.2 + spread * 0.78), 1);
    ripple.material.opacity = 0.5 * Math.sin(spread * Math.PI);
    for (let i = 0; i < DUCK_COUNT; i++) {
      const duck = ducks[i];
      const a = time * (0.2 + i * 0.06) + i * 2.4 + 0.8;
      const rx = POND.rx * 0.5;
      const rz = POND.rz * 0.42;
      const vx = -Math.sin(a) * rx;
      const vz = Math.cos(a) * rz;
      duck.position.set(
        POND.x + Math.cos(a) * rx,
        -0.12 + Math.sin(time * 2.1 + i * 1.7) * 0.022,
        POND.z + Math.sin(a) * rz
      );
      duck.rotation.set(0, Math.atan2(-vz, vx), Math.sin(time * 2.7 + i) * 0.05);
    }

    // The balloons drift on the breeze and turn slowly, riding a little up
    // and down on the air.
    for (const balloon of balloons) {
      const a = time * balloon.speed + balloon.phase;
      balloon.node.position.set(
        balloon.x + Math.sin(a) * balloon.drift,
        balloon.y + Math.sin(time * 0.42 + balloon.phase) * 0.32,
        balloon.z + Math.cos(a * 0.7) * 2.0
      );
      balloon.node.rotation.y = time * 0.05 + balloon.phase;
    }

    // The smoke off the clubhouse chimney rises, spreads and thins away.
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const rise = (time * 0.15 + i / SMOKE_COUNT) % 1;
      const thin = Math.sin(rise * Math.PI);
      matrix.position.set(
        -5 + Math.sin(time * 0.6 + i * 1.9) * 0.35 + rise * 1.6,
        9.2 + rise * 3.4,
        2.4 + Math.cos(time * 0.5 + i * 2.3) * 0.3
      );
      matrix.rotation.set(i, i * 0.7 + time * 0.2, 0);
      matrix.scale.setScalar((0.45 + rise * 1.15) * thin);
      matrix.updateMatrix();
      smokeMesh.setMatrixAt(i, matrix.matrix);
    }
    smokeMesh.instanceMatrix.needsUpdate = true;

    // The butterflies flutter about their blooms, the wings clapping open and
    // shut as they wander.
    for (let i = 0; i < BUTTERFLY_COUNT; i++) {
      const b = butterflies[i];
      const a = time * b.speed + b.phase;
      const x = b.x + Math.sin(a * 0.9) * b.wander;
      const z = b.z + Math.cos(a * 0.7) * b.wander * 0.8;
      const y = 0.34 + Math.sin(time * 1.7 + b.phase) * 0.14
        + Math.sin(time * 5.1 + b.phase) * 0.03;
      const yaw = time * b.turn + b.phase;
      const flap = Math.sin(time * 15 + b.phase * 3) * 0.85;
      matrix.position.set(x, y, z);
      matrix.rotation.set(0, yaw, flap);
      matrix.scale.set(1, 1, 1);
      matrix.updateMatrix();
      wingsRight.setMatrixAt(i, matrix.matrix);
      matrix.rotation.set(0, yaw, -flap);
      matrix.scale.set(-1, 1, 1);
      matrix.updateMatrix();
      wingsLeft.setMatrixAt(i, matrix.matrix);
    }
    wingsRight.instanceMatrix.needsUpdate = true;
    wingsLeft.instanceMatrix.needsUpdate = true;

    // The people out on the course play their round: they stand to their
    // balls, swing, and watch each shot fly out over the fairway, while the
    // putt rolls across the green at the pin.
    for (const golfer of golfers) golfer.update(dt, FAR_CART, play);

    // The clubhouse windows glow warm and breathe a little, as if the house
    // were lit for the evening's race.
    glassMat.emissiveIntensity = 0.4 + Math.sin(time * 1.7) * 0.14;
  }

  update(0);
  paint(course);
  return { paint, update };
}

/// One InstancedMesh for a list of placed copies: each { x, y, z, s, r }.
function copies(parent, list, geometry, mat, lift) {
  if (list.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geometry, mat, list.length);
  const matrix = new THREE.Object3D();
  const color = new THREE.Color();
  list.forEach((item, i) => {
    matrix.position.set(item.x, item.y + lift * item.s, item.z);
    matrix.rotation.set(0, item.r, 0);
    matrix.scale.setScalar(item.s);
    matrix.updateMatrix();
    mesh.setMatrixAt(i, matrix.matrix);
    // A tree, a bush or a flower is coloured by its course when the world
    // is painted; a trunk keeps its own brown.
    if (item.tint !== undefined) mesh.setColorAt(i, color.set('#ffffff'));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  parent.add(mesh);
  return mesh;
}

/// A small deterministic generator, so the bushes and flowers scatter the
/// same way every time the screen is built rather than moving about.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/// The silhouette of a bird seen against the sky: two swept wings meeting at
/// its body with a small tail beneath them, in its own plane, so scaling it
/// up and down is the wings lifting and falling.
function birdGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0.05, 0, -1, 0.32, 0, -0.34, 0.08, 0,
    0, 0.05, 0, 0.34, 0.08, 0, 1, 0.32, 0,
    0, 0.08, 0, -0.09, 0.02, 0, 0.09, 0.02, 0
  ], 3));
  return geometry;
}

/// The chequered flag's cloth: eight by five squares of ink and cream.
function checkerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 60;
  const ctx = canvas.getContext('2d');
  const cols = 8;
  const rows = 5;
  const cellW = canvas.width / cols;
  const cellH = canvas.height / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#fbf4dd' : '#1d232c';
      ctx.fillRect(x * cellW, y * cellH, cellW, cellH);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/// The clubhouse's board over its door: the title in cream on a dark green
/// board, and the line under it in gold.
function boardTexture() {
  const width = 512;
  const height = 150;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1f4732';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#f3ebd8';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, width - 16, height - 16);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f3ebd8';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('GOLF CLUB', width / 2, 54);
  ctx.fillStyle = '#ffcf3d';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('CLUBHOUSE', width / 2, 108);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/// A soft round blob of light, for the sun's disc and its halo.
function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/// The mower's stripes: bands of light and shaded grass across the fairway,
/// white where the fairway's own colour shows and a little darker in the
/// band beside it.
function mowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const bands = 10;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#cfcfcf';
    ctx.fillRect((i / bands) * canvas.width, 0, canvas.width / bands + 1, canvas.height);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/// A hot-air balloon's envelope: gores of its own colours running down the
/// balloon, painted on a canvas and wrapped round it.
function stripeTexture(palette) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gores = 8;
  for (let i = 0; i < gores; i++) {
    ctx.fillStyle = palette[i % palette.length];
    ctx.fillRect((i / gores) * canvas.width, 0, canvas.width / gores + 1, canvas.height);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/// A hot-air balloon: its striped envelope over a little wicker basket.
function makeBalloon(radius, palette) {
  const balloon = new THREE.Group();
  const envelope = new THREE.Mesh(
    new THREE.SphereGeometry(1, 18, 12),
    new THREE.MeshStandardMaterial({ map: stripeTexture(palette), roughness: 0.7 })
  );
  envelope.scale.set(radius, radius * 1.16, radius);
  balloon.add(envelope);
  const basket = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 0.4, radius * 0.32, radius * 0.4),
    material('#7a5a3a', 0.9)
  );
  basket.position.y = -radius * 1.46;
  balloon.add(basket);
  return balloon;
}

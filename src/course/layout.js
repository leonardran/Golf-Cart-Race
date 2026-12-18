// The courses: each one is a closed cart-path loop over shaped ground, with
// the hazards beside it. The cart, the scenery and the golfers all read their
// heights from the layout, so everything sits on the same ground.

import * as THREE from 'three';

export const TRACK_HALF_WIDTH = 4.5;

// How far past a pond's rim the bank is held at the water's line. The ground
// is drawn as a coarse grid whose faces span nearly 5 m across (see
// src/course/course.js), so the bank has to reach wider than two of their
// diagonals for the ground the picture draws to hold every pond in.
const POND_RIM = 16;

const SAMPLE_COUNT = 600;

/// A course: its closed cart-path loop as [x, z] control points, the hazards
/// beside and inside it, the terrain's hills, how big the world is, the
/// palette the course is dressed in and a line on what makes it different.
/// Course 0 is the original Rolling Hills.
const COURSES = [
  {
    name: 'Rolling Hills',
    blurb: 'The classic gentle loop.',
    points: [
      [0, -60], [70, -70], [130, -40], [150, 10], [120, 60], [60, 70],
      [20, 50], [-10, 80], [-60, 90], [-120, 60], [-130, 0], [-100, -50], [-50, -70]
    ],
    hazards: [
      { type: 'pond', x: 40, z: 0, r: 14 },
      { type: 'bunker', x: 118, z: -8, r: 9 },
      { type: 'green', x: -72, z: 14, r: 12 }
    ],
    terrain: { hills: 2.2, swell: 1.3, ripple: 0.6, twist: 0 },
    bounds: { x: 210, z: 140 },
    theme: {
      sky: '#9fd8f5', fog: '#c9e9f7', fogNear: 120, fogFar: 380,
      ground: '#3f7f36', fairway: '#5fb04c', stripe: '#4f9e3e',
      rough: '#3b7d33', green: '#7fd05c', sand: '#e8cc8a',
      trees: ['#3f8a3a', '#4d9b43', '#2f7a36', '#5aa84b'],
      treeCount: 320, pine: 0.35
    }
  },
  {
    name: 'Pine Ridge',
    blurb: 'Long, sweeping and hilly.',
    points: [
      [0, -85], [80, -100], [160, -65], [195, 0], [170, 75], [100, 105],
      [30, 95], [-40, 125], [-110, 105], [-175, 60], [-190, -10], [-150, -75], [-70, -105]
    ],
    hazards: [
      { type: 'pond', x: 85, z: -70, r: 16 },
      { type: 'bunker', x: 155, z: 20, r: 10 },
      { type: 'green', x: 60, z: 60, r: 13 },
      { type: 'green', x: -70, z: 70, r: 10 }
    ],
    terrain: { hills: 3.2, swell: 1.9, ripple: 0.9, twist: 1.4 },
    bounds: { x: 250, z: 170 },
    theme: {
      sky: '#a5d4f0', fog: '#d2e8f2', fogNear: 130, fogFar: 420,
      ground: '#3a7a35', fairway: '#58a845', stripe: '#4a9440',
      rough: '#33712f', green: '#74c656', sand: '#e3c483',
      trees: ['#2f7a36', '#26682e', '#3f8a3a', '#1f5c28'],
      treeCount: 430, pine: 0.55
    }
  },
  {
    name: 'Lakeside Links',
    blurb: 'Flat and fast around the water.',
    points: [
      [0, -90], [90, -80], [150, -30], [140, 40], [80, 80],
      [0, 90], [-80, 85], [-150, 40], [-140, -30], [-90, -80]
    ],
    hazards: [
      { type: 'pond', x: 120, z: 10, r: 18 },
      { type: 'pond', x: -20, z: 65, r: 14 },
      { type: 'bunker', x: 25, z: -65, r: 8 },
      { type: 'green', x: 90, z: 40, r: 12 },
      { type: 'green', x: -70, z: 55, r: 10 }
    ],
    terrain: { hills: 1.1, swell: 0.7, ripple: 0.35, twist: 2.2 },
    bounds: { x: 190, z: 120 },
    theme: {
      sky: '#b3e0f2', fog: '#dff0e8', fogNear: 90, fogFar: 340,
      ground: '#57a84e', fairway: '#71c25c', stripe: '#63b34e',
      rough: '#489644', green: '#8adb66', sand: '#efd59a',
      trees: ['#5aa84b', '#6db85a', '#4d9b43'],
      treeCount: 180, pine: 0.2
    }
  },
  {
    name: 'Sunset Dunes',
    blurb: 'Wide, open and golden.',
    points: [
      [0, -95], [85, -92], [152, -58], [176, 4], [156, 68], [98, 108],
      [28, 118], [-46, 108], [-112, 84], [-160, 30], [-166, -36], [-128, -82], [-58, -100]
    ],
    hazards: [
      { type: 'pond', x: 58, z: 12, r: 15 },
      { type: 'bunker', x: 112, z: -46, r: 8 },
      { type: 'green', x: -58, z: 34, r: 12 },
      { type: 'bunker', x: -122, z: 8, r: 7 }
    ],
    terrain: { hills: 1.6, swell: 2.4, ripple: 0.8, twist: 0.6 },
    bounds: { x: 230, z: 155 },
    theme: {
      sky: '#f6d7a8', fog: '#f3d9b4', fogNear: 105, fogFar: 350,
      ground: '#6f7f3a', fairway: '#a3b45a', stripe: '#93a450',
      rough: '#87923f', green: '#a8d86a', sand: '#f2dcae',
      trees: ['#4f7a37', '#5d8a3f', '#3f6b30', '#6f9a4a'],
      treeCount: 150, pine: 0.12
    }
  },
  {
    name: 'Alpine Rise',
    blurb: 'High, steep and wooded.',
    points: [
      [0, -105], [72, -116], [128, -84], [138, -26], [96, 16], [118, 74],
      [62, 122], [-6, 108], [-72, 126], [-132, 92], [-142, 22], [-104, -34],
      [-124, -92], [-62, -118]
    ],
    hazards: [
      { type: 'pond', x: 70, z: -20, r: 13 },
      { type: 'bunker', x: 96, z: -70, r: 8 },
      { type: 'green', x: 6, z: 64, r: 12 },
      { type: 'green', x: -86, z: -8, r: 10 },
      { type: 'bunker', x: -96, z: 70, r: 7 }
    ],
    terrain: { hills: 4.2, swell: 2.6, ripple: 1.1, twist: 3.1 },
    bounds: { x: 250, z: 175 },
    theme: {
      sky: '#a8cfe8', fog: '#cfe3ea', fogNear: 140, fogFar: 460,
      ground: '#2f5a34', fairway: '#4a8f45', stripe: '#418540',
      rough: '#33683a', green: '#6fbf5c', sand: '#dcc79c',
      trees: ['#245a2c', '#2f6b33', '#1d4f26', '#3a7a3d'],
      treeCount: 520, pine: 0.78
    }
  },
  {
    name: 'Harbour Loop',
    blurb: 'Flat and fast beside the sea.',
    points: [
      [0, -80], [72, -84], [128, -52], [150, 0], [122, 42], [66, 34],
      [18, 68], [-34, 74], [-92, 56], [-142, 22], [-146, -38], [-96, -76]
    ],
    hazards: [
      { type: 'pond', x: 112, z: -30, r: 16 },
      { type: 'pond', x: -44, z: 22, r: 12 },
      { type: 'green', x: 36, z: -56, r: 10 },
      { type: 'bunker', x: -78, z: -12, r: 7 }
    ],
    terrain: { hills: 0.9, swell: 0.8, ripple: 0.4, twist: 4.4 },
    bounds: { x: 200, z: 135 },
    theme: {
      sky: '#a7e2f2', fog: '#cfeff0', fogNear: 110, fogFar: 400,
      ground: '#3f8a4a', fairway: '#54a84e', stripe: '#4b9c46',
      rough: '#3f8443', green: '#7ccf5e', sand: '#f7e6b8',
      trees: ['#4a9440', '#5aa84b', '#3f8a3a'],
      treeCount: 170, pine: 0.1
    }
  }
];

// The world bounds of the first course, kept for code that reads one fixed
// size; every course's own bounds ride on its layout as `layout.bounds`.
export const COURSE_BOUNDS = COURSES[0].bounds;

export const COURSE_COUNT = COURSES.length;

export function courseName(index) {
  return COURSES[clampIndex(index)].name;
}

/// The course list for the picker: names, one-line blurbs, the colours that
/// stand in for each course at a glance, and the sky and fog it is played
/// under, so the start screen can wear the course it would race on.
export function courseList() {
  return COURSES.map((course) => ({
    name: course.name,
    blurb: course.blurb,
    fairway: course.theme.fairway,
    ground: course.theme.ground,
    sky: course.theme.sky,
    fog: course.theme.fog
  }));
}

const STORAGE_KEY = 'golf-cart-race.course';

/// The course the player last picked, or the first one on a first visit.
export function loadCourseIndex() {
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    if (Number.isInteger(saved) && saved >= 0 && saved < COURSES.length) return saved;
  } catch {
    // No store: race the first course, which is better than no race at all.
  }
  return 0;
}

export function saveCourseIndex(index) {
  try {
    localStorage.setItem(STORAGE_KEY, String(clampIndex(index)));
  } catch {
    // The choice simply is not remembered next time.
  }
}

function clampIndex(index) {
  return Math.min(Math.max(index | 0, 0), COURSES.length - 1);
}

/// The ground before any path or hazard is shaped into it.
function baseHeightOf(course) {
  const { hills, swell, ripple, twist } = course.terrain;
  return (x, z) =>
    hills * Math.sin(x * 0.018 + 0.8) * Math.cos(z * 0.022 + twist)
    + swell * Math.sin(x * 0.041 - z * 0.033 + 2.0 + twist)
    + ripple * Math.cos(z * 0.07 + x * 0.012);
}

export function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createLayout(index = 0) {
  const course = COURSES[clampIndex(index)];
  const baseHeight = baseHeightOf(course);
  const bounds = course.bounds;
  const curve = new THREE.CatmullRomCurve3(
    course.points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    'centripetal'
  );
  const points = curve.getSpacedPoints(SAMPLE_COUNT);
  points.pop(); // closed: the last point repeats the first
  const count = points.length;

  const tangents = points.map((_, i) =>
    new THREE.Vector3()
      .subVectors(points[(i + 1) % count], points[(i - 1 + count) % count])
      .normalize()
  );
  const normals = tangents.map((t) => new THREE.Vector3(-t.z, 0, t.x));
  const sampleHeights = points.map((p) => baseHeight(p.x, p.z));
  const hazards = course.hazards.map((hazard) => ({
    ...hazard,
    y: baseHeight(hazard.x, hazard.z)
  }));

  // A bunker at the edge of each green, on the side facing away from the
  // path: a golf hole guards its green with sand. One that would land on the
  // path or in another hazard is left out, since a hole can do without it.
  for (const green of [...hazards]) {
    if (green.type !== 'green') continue;
    const near = nearest(green.x, green.z);
    const p = points[near.index];
    const dx = green.x - p.x;
    const dz = green.z - p.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.001) continue;
    const x = green.x + (dx / length) * (green.r + 3);
    const z = green.z + (dz / length) * (green.r + 3);
    if (nearest(x, z).dist < TRACK_HALF_WIDTH + 7) continue;
    if (hazards.some((h) => h.type !== 'green' && Math.hypot(x - h.x, z - h.z) < h.r + 3)) continue;
    hazards.push({ type: 'bunker', x, z, r: 4.4, y: baseHeight(x, z) });
  }

  /// The nearest point on the path, by index, and how far from it (x, z) is.
  function nearest(x, z) {
    let index = 0;
    let best = Infinity;
    for (let i = 0; i < count; i++) {
      const dx = points[i].x - x;
      const dz = points[i].z - z;
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        index = i;
      }
    }
    return { index, dist: Math.sqrt(best) };
  }

  /// The path's height near (x, z), smoothly interpolated between the two
  /// samples the point falls between. Reading the nearest sample's height
  /// instead steps up to a couple of centimetres every time the nearest one
  /// flips — about every 1.25 m of driving — which shook the cart along the
  /// whole path.
  function pathHeight(near, x, z) {
    const i = near.index;
    const p = points[i];
    const prev = points[(i - 1 + count) % count];
    const next = points[(i + 1) % count];
    const j =
      (x - prev.x) ** 2 + (z - prev.z) ** 2 < (x - next.x) ** 2 + (z - next.z) ** 2
        ? (i - 1 + count) % count
        : (i + 1) % count;
    const q = points[j];
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const length2 = dx * dx + dz * dz;
    const t = length2 > 0
      ? Math.min(1, Math.max(0, ((x - p.x) * dx + (z - p.z) * dz) / length2))
      : 0;
    const f = t * t * (3 - 2 * t);
    return sampleHeights[i] * (1 - f) + sampleHeights[j] * f;
  }

  /// The ground height at (x, z).
  function heightAt(x, z) {
    const near = nearest(x, z);
    // The ground levels off to the path's height close to it, so the cart
    // never drives through a hill and the path lies flat across its width.
    const w = smoothstep(TRACK_HALF_WIDTH + 1.5, TRACK_HALF_WIDTH + 11, near.dist);
    let h = baseHeight(x, z) * w + pathHeight(near, x, z) * (1 - w);

    for (const hazard of hazards) {
      const d = Math.hypot(x - hazard.x, z - hazard.z);
      if (hazard.type === 'pond') {
        // The pond is cut into the ground on a straight bank from its bottom
        // up to the water's own line at the rim of the disc that holds it —
        // the same reach the cart bogs in (see src/course/collision.js). A
        // bank round the rim stands at least at the water's line, holding
        // the pond in where the hills fall away: it is held level well past
        // the rim, further than the ground's own coarse faces, and eases out
        // to the hills over a slope where they are lower, so the ground the
        // picture draws follows it and the water meets the bank all the way
        // round.
        const bank = Math.min(1, Math.max(0, (d - (hazard.r - 0.5)) / 2.5));
        const bowl = hazard.y - 1.5 + 1.54 * bank;
        const rim = Math.max(h, hazard.y + 0.04);
        const up = Math.min(1, Math.max(0, (d - (hazard.r + 2)) / POND_RIM));
        const hold = hazard.y + 0.04 + (rim - hazard.y - 0.04) * up;
        const out = Math.min(1, Math.max(0, (d - (hazard.r + 2 + POND_RIM)) / 8));
        h = d <= hazard.r + 2 ? bowl : hold + (h - hold) * out;
      } else if (hazard.type === 'bunker') {
        const f = 1 - smoothstep(hazard.r * 0.4, hazard.r + 3, d);
        h = h * (1 - f) + (hazard.y - 0.9) * f;
      } else if (hazard.type === 'green') {
        const f = 1 - smoothstep(hazard.r - 1, hazard.r + 6, d);
        h = h * (1 - f) + hazard.y * f;
      }
    }
    return h;
  }

  return {
    name: course.name,
    blurb: course.blurb,
    bounds,
    theme: course.theme,
    curve,
    points,
    tangents,
    normals,
    count,
    sampleHeights,
    hazards,
    nearest,
    heightAt
  };
}
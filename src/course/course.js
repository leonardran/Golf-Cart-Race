// Builds a course into a scene: the paved cart path the race is driven on,
// its mowing stripes and the rough along its shoulders, the ponds with their
// sandy banks, the bunkers, the greens with their flags, a fence along one
// stretch, the rocks and the woods, the clubhouse across the fairway, the tee
// boxes and the hole signs, and the golfers playing beside the path. Heights
// come from the layout, so everything sits on the same ground; the palette
// comes from the layout's theme, so each course is dressed in its own colours.
//
// The fairway carries a tiled grass texture over its vertex colours, the ponds
// mirror the sky and scroll a skin of ripples, the course is ringed with hills,
// and a dirt shortcut cuts a corner between two checkpoints, so the world reads
// as ground to the horizon rather than as flat paint.

import * as THREE from 'three';
import { TRACK_HALF_WIDTH, smoothstep } from './layout.js';

import { material, part, mergeModel } from '../models/parts.js';
import { createGolfer } from '../models/golfer.js';
import { createShortcut } from './shortcut.js';
import { createFootballField, FIELD_HALF_X, FIELD_HALF_Z } from './field.js';
import { createLighthouse } from './lighthouse.js';

// The paved path is narrower than the racing line, so the cart races down a
// concrete track with mown shoulders either side of it, the way a cart path
// runs along a fairway.
const PATH_HALF_WIDTH = 2.7;
// Path samples per mowing stripe: the fairway is cut in broad bands across
// the corridor rather than as one flat lawn.
const MOW_STRIDE = 11;
// Where the dressing stands: a path sample and the side of the path, and for
// a sign the hole it names and its par.
const TEE_SPOTS = [[16, 1], [318, -1]];
const SIGN_SPOTS = [[46, 1, 3, 4], [246, -1, 8, 3], [446, 1, 13, 5]];

// A dusting of snow on the course: the grass, the tees, the tufts and the
// trees pale under it, and the cart path goes slushy. The dusting is only
// painted — nothing about the ground the cart drives on is changed.
const SNOW_DUST = new THREE.Color('#e8edf3');
const SNOW_DUST_GRASS = 0.5; // of the grass's own colour, under the snow
const SNOW_DUST_TREE = 0.55; // of a tree's or a shrub's colour
const SNOW_DUST_SAND = 0.25;
const SNOW_SLUSH = new THREE.Color('#ced7df'); // the cart path under the snow
const SNOW_SLUSH_EDGE = new THREE.Color('#a7b2bd'); // its slushy kerb
const SNOW_TRACK = new THREE.Color('#bcc7d1'); // the wet wheel tracks in it
const SNOW_TUFT_TINTS = ['#aab7ad', '#b6c1b7', '#9dada3'];

/// Everything the course is dressed with. `options.gates` is what
/// buildCheckpoints returned: the shortcut runs between two of them, so the
/// gates have to be built first. `options.weather` is the sky the race was
/// rolled: when it snows, the grass and the trees are dusted and the path
/// goes slushy.
export function buildCourse(root, layout, options = {}) {
  const theme = layout.theme;
  const snow = options.weather === 'snow';
  // The height of the flat far ground the horizon sits on: under the
  // course's lowest hollow whatever its terrain, so the plane never rises
  // across a valley the cart is driving through (see layout.groundY).
  const groundY = layout.groundY ?? -6;
  const palette = {
    fairway: new THREE.Color(theme.fairway),
    stripe: new THREE.Color(theme.stripe),
    rough: new THREE.Color(theme.rough),
    green: new THREE.Color(theme.green),
    sand: new THREE.Color(theme.sand)
  };
  if (snow) {
    // A dusting of snow: the fairway, the rough, the greens and the sand
    // all pale beneath it.
    for (const key of ['fairway', 'stripe', 'rough', 'green']) {
      palette[key].lerp(SNOW_DUST, SNOW_DUST_GRASS);
    }
    palette.sand.lerp(SNOW_DUST, SNOW_DUST_SAND);
  }
  // The shortcut runs between two of the gates, so it is laid out first: the
  // clubhouse, the woods and the boulders all keep off its dirt.
  const shortcut = createShortcut(layout, options.gates);
  const clubhouse = buildClubhouse(layout, palette, shortcut);
  // The football field every course keeps out in its grounds: its own pitch on
  // the open rough furthest from the path, clear of the clubhouse. The boulders,
  // the woods and the grass tufts all keep off its grass.
  const field = createFootballField(root, layout, { house: clubhouse.spot, snow });
  // The lighthouse on Cliffside Links' seaward point — null on every other
  // course — with its walled yard and the signpost pointing to it. It is
  // raised before the rocks and the woods, so the two keep off its yard.
  const lighthouse = createLighthouse(root, layout);
  // The red sandstone buttes a canyon course's loop threads — none on the
  // other courses. Raised before the rocks and the woods, so the two keep
  // off them, and solid to the cart and the rivals like a boulder.
  const buttes = buildButtes(layout, snow);
  const fence = buildFence(layout);
  const signs = buildSigns(layout);
  const rocks = buildRocks(layout, clubhouse.spot, shortcut, field, lighthouse, buttes.buttes);
  const woods = buildWoods(layout, clubhouse.spot, shortcut, snow, field, lighthouse, buttes.buttes);
  const golfers = buildGolfers(layout);
  const hazards = buildHazards(layout, palette);
  root.add(
    buildGround(theme, groundY),
    buildBackdrop(layout, snow, groundY),
    buildTerrain(layout, palette),
    buildPath(layout, snow),
    buildTeeBoxes(layout, snow),
    signs.group,
    fence.group,
    hazards.group,
    shortcut ? shortcut.group : new THREE.Group(),
    clubhouse.group,
    buildTufts(layout, snow, field),
    rocks.group,
    buttes.group,
    woods.group,
    golfers.group
  );
  return {
    golfers: golfers.golfers,
    fenceSegments: fence.segments,
    trees: woods.trees,
    bushes: woods.bushes,
    woods: woods.woods,
    rocks: rocks.rocks,
    clubhouse: clubhouse.spot,
    // The football field cut into the course (see src/course/field.js): its
    // posts and corner flags are solid, its flags rock on the wind, and the
    // club members stand on its touchlines.
    field,
    // The lighthouse on Cliffside Links (see src/course/lighthouse.js), or
    // null on every other course: scenery and sound only, with no collider.
    lighthouse,
    // The red sandstone buttes of a canyon course, as the circles the cart
    // and the rivals are pushed out of; none on the other courses.
    buttes: buttes.buttes,
    // The clubhouse's walls and the hole signs' posts: hard enough that the
    // cart, and the rivals, run into them rather than through them (in
    // src/course/collision.js).
    houseWalls: clubhouse.walls,
    posts: [...signs.posts, ...(field ? field.posts : [])],
    shortcut,
    // The flags on the greens, the club's flag on the clubhouse and the flags
    // at the field's corners: each rocks on its pole with the weather's wind
    // (in src/wind.js).
    flags: [...hazards.flags, ...clubhouse.flags, ...(field ? field.flags : [])],
    // The ponds: their ripples are scrolled, their faces tinted with the sky
    // above them and a cart driving in splashes, every frame by the race (in
    // src/scenes/PlayScene.js).
    water: hazards.water
  };
}

function buildGround(theme, groundY = -6) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), material(theme.ground, 1));
  ground.rotation.x = -Math.PI / 2;
  // Under the course's lowest hollow (see layout.groundY), so the far ground
  // never rises across a valley the cart is driving through.
  ground.position.y = groundY;
  return ground;
}

// The ground's own faces: the dressable ground runs a little past the world's
// bounds, laid as a grid of triangles this many cells across it. A strip laid
// on the course — the sand's shore — reads the ground through the same grid
// (see groundFace), so it lies on the faces the picture shows rather than on
// the smooth hills they only sample.
const TERRAIN_SEG_X = 120;
const TERRAIN_SEG_Z = 90;
const TERRAIN_APRON_X = 30;
const TERRAIN_APRON_Z = 40;

/// The ground's own face height at (x, z): the triangle of the terrain's grid
/// that holds the point, read the way its vertices were laid. A strip that
/// follows it lies on the ground, not over a dip the grid only approximates.
function groundFace(layout, x, z) {
  const halfX = layout.bounds.x + TERRAIN_APRON_X;
  const halfZ = layout.bounds.z + TERRAIN_APRON_Z;
  const cellX = (halfX * 2) / TERRAIN_SEG_X;
  const cellZ = (halfZ * 2) / TERRAIN_SEG_Z;
  const gx = (x + halfX) / cellX;
  const gz = (z + halfZ) / cellZ;
  const ix = Math.min(TERRAIN_SEG_X - 1, Math.max(0, Math.floor(gx)));
  const iz = Math.min(TERRAIN_SEG_Z - 1, Math.max(0, Math.floor(gz)));
  const fx = Math.min(1, Math.max(0, gx - ix));
  const fz = Math.min(1, Math.max(0, gz - iz));
  const x0 = -halfX + ix * cellX;
  const z0 = -halfZ + iz * cellZ;
  const a = layout.heightAt(x0, z0);
  const b = layout.heightAt(x0, z0 + cellZ);
  const c = layout.heightAt(x0 + cellX, z0 + cellZ);
  const d = layout.heightAt(x0 + cellX, z0);
  // Each cell is split along the diagonal from b to d: a point on the a side
  // of it lies on the a-b-d face, and one on the c side on the b-c-d face.
  if (fx + fz <= 1) return a + (d - a) * fx + (b - a) * fz;
  return c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
}

function buildTerrain(layout, palette) {
  // The dressable ground runs a little past the world's bounds, so the edge of
  // the course fades into more of the same grass rather than a cliff.
  const halfX = layout.bounds.x + TERRAIN_APRON_X;
  const halfZ = layout.bounds.z + TERRAIN_APRON_Z;
  const geometry = new THREE.PlaneGeometry(
    halfX * 2,
    halfZ * 2,
    TERRAIN_SEG_X,
    TERRAIN_SEG_Z
  );
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, layout.heightAt(x, z));
    groundColor(layout, x, z, color, palette);
    colors.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  position.needsUpdate = true;

  // The vertex colours are the fairway's paint; the tiled texture on top is
  // the grass in it, which is what keeps the ground from reading as flat
  // paint under the cart's nose.
  return new THREE.Mesh(geometry, material('#ffffff', 0.95, {
    vertexColors: true,
    map: grassTexture()
  }));
}

/// A ring of rounded hills around the course, so the horizon has a skyline
/// and the world does not end at the flat brim of the ground plane. They sit
/// in the fog and take a little of its colour, which is what makes them read
/// as ground far away rather than as green blobs.
function buildBackdrop(layout, snow, groundY = -6) {
  const theme = layout.theme;
  const base = Math.max(layout.bounds.x, layout.bounds.z);
  const hills = [];
  const count = 30;

  for (let i = 0; i < count; i++) {
    // A seedless spread: each hill its own angle, distance, width and height,
    // but the same ridge every time the course is built.
    const angle = (i / count) * Math.PI * 2 + (i % 5) * 0.04;
    const radius = base * (1.2 + ((i * 37) % 100) / 100 * 0.7);
    // A low ridge rather than mountains: it has to sit under the band of sky
    // the chase camera sees, so the hills read as the far side of the course.
    const height = base * (0.07 + ((i * 53) % 100) / 100 * 0.15);
    hills.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      width: base * (0.18 + ((i * 71) % 100) / 100 * 0.17),
      height
    });
  }

  const group = new THREE.Group();
  const hillMat = material('#ffffff', 1, { flatShading: true });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), hillMat, hills.length);
  const matrix = new THREE.Object3D();
  const near = new THREE.Color(theme.rough);
  const far = new THREE.Color(theme.fog);
  if (snow) {
    // The far hills are dusted too, so the skyline reads as the same snowy
    // course the race is run on rather than as a summer field beyond it.
    near.lerp(SNOW_DUST, SNOW_DUST_GRASS);
    far.lerp(SNOW_DUST, 0.2);
  }
  const color = new THREE.Color();
  hills.forEach((hill, i) => {
    // The sphere is buried most of the way, so only a dome of it shows.
    matrix.position.set(hill.x, groundY + hill.height * 0.12, hill.z);
    matrix.rotation.set(0, ((i * 47) % 100) / 100 * Math.PI, 0);
    matrix.scale.set(hill.width, hill.height, hill.width * 0.85);
    matrix.updateMatrix();
    mesh.setMatrixAt(i, matrix.matrix);
    // Farther hills take more of the fog's colour, so the ring steps back.
    const t = 0.35 + ((i * 29) % 100) / 100 * 0.35;
    mesh.setColorAt(i, color.copy(near).lerp(far, t));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  group.add(mesh);
  return group;
}

/// A tile of grass: soft blotches and short blades over white, wrapped many
/// times across the fairway, so the mown stripes keep their colour and the
/// ground has something to look at up close.
function grassTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const random = seededRandom(31459);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 70; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = 8 + random() * 30;
    const dark = random() < 0.55;
    const blot = ctx.createRadialGradient(x, y, 0, x, y, r);
    blot.addColorStop(0, dark ? 'rgba(64,92,48,0.10)' : 'rgba(255,255,236,0.11)');
    blot.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = blot;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineWidth = 0.9;
  for (let i = 0; i < 2200; i++) {
    const x = random() * size;
    const y = random() * size;
    const length = 1 + random() * 3.2;
    ctx.strokeStyle = random() < 0.55
      ? 'rgba(58,84,46,0.16)'
      : 'rgba(255,255,240,0.15)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 2, y - length);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  // The ground plane is 480 by 360 m, so this tiles it about every 7 m.
  texture.repeat.set(72, 54);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/// The colour of the ground at (x, z): sand in the bunker, bright grass on the
/// green, mowing stripes across the fairway, and rough further from the path.
function groundColor(layout, x, z, out, palette) {
  for (const hazard of layout.hazards) {
    const d = Math.hypot(x - hazard.x, z - hazard.z);
    if (hazard.type === 'bunker' && d < hazard.r + 1.2) return out.copy(palette.sand);
    if (hazard.type === 'green' && d < hazard.r + 2) return out.copy(palette.green);
  }
  const near = layout.nearest(x, z);
  // Broad bands crossing the mown corridor: the fairway reads as cut grass
  // rather than one flat lawn, and it gives way to rough at its edges.
  const band = Math.floor(near.index / MOW_STRIDE) % 2 === 0 ? palette.fairway : palette.stripe;
  return out.copy(band).lerp(palette.rough, smoothstep(20, 38, near.dist));
}

/// The paved cart path itself: concrete with a darker kerb along its edge,
/// laid on the ground so it rolls over the hills with the grass. Under snow
/// it goes slushy: a paler, wetter surface with the wheel tracks in it.
function buildPath(layout, snow) {
  const group = new THREE.Group();
  const edge = snow ? SNOW_SLUSH_EDGE : new THREE.Color('#b6ae9c');
  const surface = snow ? SNOW_SLUSH : new THREE.Color('#d9d4c4');
  group.add(
    ribbon(layout, PATH_HALF_WIDTH + 0.45, 0.02, material(edge, 0.95, { side: THREE.DoubleSide })),
    ribbon(layout, PATH_HALF_WIDTH, 0.045, material(surface, snow ? 0.55 : 0.9, {
      side: THREE.DoubleSide
    }))
  );
  if (snow) {
    // The wheel tracks the cart leaves in the slush: two wet ribbons down
    // the path where its tyres run, so the path reads as slush rather than
    // as pale concrete.
    const track = material(SNOW_TRACK, 0.4, { side: THREE.DoubleSide });
    for (const side of [-0.62, 0.62]) {
      group.add(ribbon(layout, 0.2, 0.055, track, side));
    }
  }
  return group;
}

/// A flat band of ground following the path, `halfWidth` metres either side
/// of its centre line and `lift` metres above it. `centre` moves the band
/// sideways, for a strip laid off the path's middle.
function ribbon(layout, halfWidth, lift, mat, centre = 0) {
  const count = layout.count;
  const positions = new Float32Array(count * 2 * 3);
  const normals = new Float32Array(count * 2 * 3);
  const indices = new Uint32Array(count * 6);

  for (let i = 0; i < count; i++) {
    const p = layout.points[i];
    const n = layout.normals[i];
    const lx = p.x + n.x * (centre + halfWidth);
    const lz = p.z + n.z * (centre + halfWidth);
    const rx = p.x + n.x * (centre - halfWidth);
    const rz = p.z + n.z * (centre - halfWidth);
    const j = i * 6;
    positions[j] = lx;
    positions[j + 1] = layout.heightAt(lx, lz) + lift;
    positions[j + 2] = lz;
    positions[j + 3] = rx;
    positions[j + 4] = layout.heightAt(rx, rz) + lift;
    positions[j + 5] = rz;
    // The band lies on the ground, so every vertex points straight up and the
    // surface is lit as the grass around it, whichever way it is wound.
    normals[j + 1] = 1;
    normals[j + 4] = 1;

    const next = (i + 1) % count;
    const a = i * 2;
    const b = next * 2;
    const k = i * 6;
    indices[k] = a;
    indices[k + 1] = a + 1;
    indices[k + 2] = b + 1;
    indices[k + 3] = a;
    indices[k + 4] = b + 1;
    indices[k + 5] = b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return new THREE.Mesh(geometry, mat);
}

/// A flat rectangle of ground at (x, z) facing along (fx, fz), its corners on
/// the ground around it.
function patch(layout, x, z, fx, fz, halfAlong, halfAcross, lift, mat) {
  const nx = fz;
  const nz = -fx;
  const columns = 6;
  const rows = 4;
  const positions = [];
  const indices = [];

  for (let r = 0; r <= rows; r++) {
    const v = (r / rows) * 2 - 1;
    for (let c = 0; c <= columns; c++) {
      const u = (c / columns) * 2 - 1;
      const px = x + fx * u * halfAlong + nx * v * halfAcross;
      const pz = z + fz * u * halfAlong + nz * v * halfAcross;
      positions.push(px, layout.heightAt(px, pz) + lift, pz);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const i = r * (columns + 1) + c;
      indices.push(i, i + 1, i + columns + 2, i, i + columns + 2, i + columns + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, mat);
}

/// The tee boxes beside the path: a patch of shorter grass with two tee
/// markers at its front, where a golfer would set the ball down. Under snow
/// the grass of the tee is dusted like the rest of the course.
function buildTeeBoxes(layout, snow) {
  const group = new THREE.Group();
  const teeColor = new THREE.Color(layout.theme.green).lerp(new THREE.Color('#ffffff'), 0.2);
  if (snow) teeColor.lerp(SNOW_DUST, SNOW_DUST_GRASS);
  const grassMat = material(teeColor, 0.95, { side: THREE.DoubleSide });
  const postMat = material('#f2f2ea', 0.6);
  const markers = [material('#2d6cdf', 0.5), material('#d94b4b', 0.5)];
  const ballMat = material('#ffffff', 0.35);

  for (const [index, side] of TEE_SPOTS) {
    const i = index % layout.count;
    const p = layout.points[i];
    const t = layout.tangents[i];
    const n = layout.normals[i];
    const x = p.x + n.x * side * (TRACK_HALF_WIDTH + 7);
    const z = p.z + n.z * side * (TRACK_HALF_WIDTH + 7);
    group.add(patch(layout, x, z, t.x, t.z, 3.4, 2.6, 0.06, grassMat));

    // Two markers at the front of the tee, the pair a golfer tees up between,
    // with a ball waiting on the grass between them.
    for (const across of [-1.1, 1.1]) {
      const mx = x + t.x * 2.2 + n.x * across;
      const mz = z + t.z * 2.2 + n.z * across;
      const y = layout.heightAt(mx, mz);
      part(group, new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), postMat, [mx, y + 0.21, mz]);
      const marker = across < 0 ? markers[0] : markers[1];
      part(group, new THREE.SphereGeometry(0.1, 10, 8), marker, [mx, y + 0.48, mz]);
    }
    const bx = x + t.x * 2.2;
    const bz = z + t.z * 2.2;
    part(group, new THREE.SphereGeometry(0.055, 10, 8), ballMat, [
      bx,
      layout.heightAt(bx, bz) + 0.07,
      bz
    ]);
  }

  return group;
}

/// Hole signs beside the path: a board on two posts naming the hole and its
/// par, turned to face the cart coming up the path.
function buildSigns(layout) {
  const group = new THREE.Group();
  const postMat = material('#8f8a7c', 0.7);
  const postGeometry = new THREE.CylinderGeometry(0.06, 0.06, 1.5, 8);
  // One circle per sign, the board's own footprint, so a cart is stopped by
  // the sign instead of driving through its posts (in src/course/collision.js).
  const posts = [];

  for (const [index, side, hole, par] of SIGN_SPOTS) {
    const i = index % layout.count;
    const p = layout.points[i];
    const t = layout.tangents[i];
    const n = layout.normals[i];
    const x = p.x + n.x * side * (TRACK_HALF_WIDTH + 2.4);
    const z = p.z + n.z * side * (TRACK_HALF_WIDTH + 2.4);
    const y = layout.heightAt(x, z);

    const sign = new THREE.Group();
    sign.position.set(x, y, z);
    sign.rotation.y = Math.atan2(-t.x, -t.z);
    group.add(sign);
    posts.push({ x, z, r: 1.0 });

    for (const offset of [-0.78, 0.78]) {
      part(sign, postGeometry, postMat, [offset, 0.75, 0]);
    }
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.15),
      new THREE.MeshStandardMaterial({
        map: signTexture(hole, par),
        roughness: 0.6,
        side: THREE.DoubleSide
      })
    );
    board.position.set(0, 1.55, 0.02);
    sign.add(board);
  }

  return { group, posts };
}

/// The board's face: the hole number on a green band, the par under it.
function signTexture(hole, par) {
  const width = 256;
  const height = 160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f6f3e8';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#2f6b3c';
  ctx.fillRect(0, 0, width, 54);
  ctx.strokeStyle = '#2f6b3c';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, width - 10, height - 10);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`HOLE ${hole}`, width / 2, 29);
  ctx.fillStyle = '#1f2a20';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`PAR ${par}`, width / 2, 106);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/// Tufts of rough grass along the shoulders of the path: short dark blades in
/// one InstancedMesh, so the edges of the fairway read as unmown grass. Under
/// snow they pale beneath the dusting like the grass around them.
function buildTufts(layout, snow, field) {
  const random = seededRandom(4815161);
  const tints = snow ? SNOW_TUFT_TINTS : ['#3a7532', '#458238', '#31682c'];
  const tufts = [];
  let attempts = 0;

  while (tufts.length < 900 && attempts < 14000) {
    attempts++;
    const i = Math.floor(random() * layout.count);
    const p = layout.points[i];
    const n = layout.normals[i];
    const side = random() < 0.5 ? -1 : 1;
    const offset = TRACK_HALF_WIDTH + 1.4 + random() * 9;
    const x = p.x + n.x * side * offset;
    const z = p.z + n.z * side * offset;
    if (layout.hazards.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 1.6)) continue;
    if (nearField(field, x, z, 2)) continue;
    tufts.push({
      x,
      z,
      y: layout.heightAt(x, z),
      s: 0.7 + random() * 1.1,
      r: random() * Math.PI * 2,
      tint: Math.floor(random() * tints.length)
    });
  }

  // The cone is moved up by half its height, so a tuft of any size grows out
  // of the ground instead of sinking into it.
  const blade = new THREE.ConeGeometry(0.28, 0.62, 4);
  blade.translate(0, 0.31, 0);
  const group = new THREE.Group();
  group.add(instance(tufts, blade, material('#ffffff', 0.95, { flatShading: true }), 0, tints));
  return group;
}

function buildFence(layout) {
  const group = new THREE.Group();
  const fenceMat = material('#ece7d6', 0.6);
  const offset = TRACK_HALF_WIDTH + 2.5;
  const from = Math.floor(layout.count * 0.56);
  const to = Math.floor(layout.count * 0.7);
  const rails = [[], []];
  const posts = [];

  for (let i = from; i < to; i++) {
    const p = layout.points[i];
    const n = layout.normals[i];
    // The outer side of the loop, the side facing away from its middle.
    const side = Math.sign(n.x * p.x + n.z * p.z) || 1;
    const x = p.x + n.x * side * offset;
    const z = p.z + n.z * side * offset;
    const y = layout.heightAt(x, z);
    rails[0].push(new THREE.Vector3(x, y + 0.95, z));
    rails[1].push(new THREE.Vector3(x, y + 0.5, z));
    if ((i - from) % 3 === 0) posts.push({ x, y, z, s: 1, r: 0 });
  }

  for (const pts of rails) {
    const curve = new THREE.CatmullRomCurve3(pts);
    part(group, new THREE.TubeGeometry(curve, pts.length * 2, 0.05, 6, false), fenceMat);
  }
  group.add(instance(posts, new THREE.BoxGeometry(0.12, 1.3, 0.12), fenceMat, 0.65, null));

  // The lower rail as collision segments, so a cart that drives into the
  // fence is pushed back out rather than through it.
  const segments = [];
  for (let i = 0; i < rails[1].length - 1; i++) {
    segments.push({
      ax: rails[1][i].x, az: rails[1][i].z,
      bx: rails[1][i + 1].x, bz: rails[1][i + 1].z
    });
  }
  return { group, segments };
}

// The ponds' water is cut to the shore the drawn ground really makes round
// them: for each angle round the pond, the water's rim is where the ground's
// own faces first climb through the water's line, carried a little further
// under the bank. The bank itself is smoother than the ground's faces, so
// this is what lets the two meet at the edge the picture shows.
const POND_SEGMENTS = 64;
const POND_SHORE_STEP = 0.5;
const POND_SHORE_FINE = 0.125;
const POND_SHORE_UNDER = 1.0;

/// The radius the water reaches at each step round the pond: out from the
/// middle, where the ground lies under the water, to where its own faces
/// climb through the water's line, then a little further under the bank.
function pondShore(layout, hazard) {
  const radii = [];
  const limit = hazard.r + 9;
  for (let i = 0; i < POND_SEGMENTS; i++) {
    const angle = (i / POND_SEGMENTS) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const ground = (d) => groundFace(layout, hazard.x + cos * d, hazard.z + sin * d);
    let under = 0;
    while (under < limit && ground(under) <= hazard.y) under += POND_SHORE_STEP;
    let over = Math.min(limit, under);
    under = Math.max(0, under - POND_SHORE_STEP);
    while (over - under > POND_SHORE_FINE) {
      const mid = (under + over) / 2;
      if (ground(mid) > hazard.y) over = mid;
      else under = mid;
    }
    // A little further under the bank, as far as the ground still stands
    // over the water, so the water's rim is hidden by the bank and not laid
    // over it.
    let edge = over;
    const reach = Math.min(limit, over + POND_SHORE_UNDER);
    while (edge + POND_SHORE_FINE <= reach && ground(edge + POND_SHORE_FINE) > hazard.y + 0.005) {
      edge += POND_SHORE_FINE;
    }
    radii.push(Math.max(edge, 1));
  }
  return radii;
}

/// The pond's water: a fan of triangles from its middle out to the ring of
/// radii the shore gives, laid at the water's own level plus `lift`.
function pondGeometry(hazard, shore, lift) {
  const positions = [hazard.x, hazard.y + lift, hazard.z];
  const uvs = [0.5, 0.5];
  const indices = [];
  let span = 0;
  for (const radius of shore) span = Math.max(span, radius);
  span = Math.max(0.001, span * 2);
  for (let i = 0; i < shore.length; i++) {
    const angle = (i / shore.length) * Math.PI * 2;
    const x = hazard.x + Math.cos(angle) * shore[i];
    const z = hazard.z + Math.sin(angle) * shore[i];
    positions.push(x, hazard.y + lift, z);
    uvs.push(0.5 + (x - hazard.x) / span, 0.5 + (z - hazard.z) / span);
    indices.push(0, 1 + ((i + 1) % shore.length), 1 + i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/// The ponds and the greens. The water is a mirror of the sky: its face is
/// tinted with the colours the environment has just painted above it (see the
/// update below), so a pond goes copper at sunset and black after dark, while a
/// skin of ripples scrolls over it. `water` is what the race reads to move the
/// ponds, tint them and splash a cart that drives in.
function buildHazards(layout, palette) {
  const group = new THREE.Group();
  const tiles = [];
  const ponds = [];
  const flags = [];
  // Smooth enough to catch the sun as a glint, and dark enough to read as deep
  // water rather than a blue disc.
  const waterMat = material('#2b8fd1', 0.16, { metalness: 0.35, emissive: '#0d2233' });
  const holeMat = material('#101010', 0.9);
  const poleMat = material('#f7f7f7', 0.4);
  const flagMat = material('#d62828', 0.6, { side: THREE.DoubleSide });
  const sandMat = material(palette.sand, 0.95, { side: THREE.DoubleSide });
  const ballMat = material('#ffffff', 0.3);
  const ballGeometry = new THREE.SphereGeometry(0.06, 8, 6);

  for (const hazard of layout.hazards) {
    if (hazard.type === 'pond') {
      // The water is cut to the shore the drawn ground really makes round
      // the pond, running a little under the bank past it, so the water meets
      // the ground at its edge rather than stopping short of it or hanging
      // over it.
      const shore = pondShore(layout, hazard);
      part(group, pondGeometry(hazard, shore, 0), waterMat);
      group.add(bank(layout, hazard, sandMat));
      // The pond's own middle, its reach and the height its water stands
      // at: the last is what a cart driving in throws its splash up from.
      ponds.push({ x: hazard.x, z: hazard.z, r: hazard.r, y: hazard.y });

      // A skin of ripples over the water, scrolled by the race so the pond
      // shimmers and catches the light as the cart goes past.
      const ripples = rippleTexture();
      const rippleMat = new THREE.MeshBasicMaterial({
        map: ripples,
        color: '#d6f1ff',
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      part(group, pondGeometry(hazard, shore, 0.03), rippleMat);
      // The ripples ride over the water, and the ground beyond the shore hides
      // whatever of them lies under it.
      tiles.push(ripples);
    }
    if (hazard.type === 'green') {
      part(group, new THREE.CircleGeometry(0.11, 20), holeMat, [hazard.x, hazard.y + 0.08, hazard.z], {
        rotation: [-Math.PI / 2, 0, 0]
      });
      part(group, new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), poleMat, [hazard.x, hazard.y + 1.1, hazard.z]);
      // The flag rides on a pivot at the top of its pole, so the wind can
      // swing it round the pole rather than about its own middle.
      const flagPivot = new THREE.Group();
      flagPivot.position.set(hazard.x, hazard.y + 1.95, hazard.z);
      group.add(flagPivot);
      part(flagPivot, new THREE.PlaneGeometry(0.7, 0.45), flagMat, [0.36, 0, 0]);
      flags.push({ node: flagPivot, phase: hazard.x * 0.13 + hazard.z * 0.17, bias: 0.7 });
      // Balls on the putting surface, waiting to be holed. Each sits on the
      // green's own surface, so on a sloping green it rests on the slope.
      for (const [dx, dz] of [[1.6, 1.1], [-2.3, -1.5]]) {
        const bx = hazard.x + dx;
        const bz = hazard.z + dz;
        part(group, ballGeometry, ballMat, [bx, layout.heightAt(bx, bz) + 0.06, bz]);
      }
    }
    if (hazard.type === 'bunker' && hazard.rim) {
      // A stone rim: a ring of sandstone blocks set round the sand's edge,
      // holding the sand in (see Redrock Canyon's stone-rimmed bunker). Low
      // enough for a cart to drop into the sand over them.
      const random = seededRandom(48271);
      const ringR = hazard.r + 0.9;
      const steps = Math.max(10, Math.round((Math.PI * 2 * ringR) / 2.1));
      const stoneMat = material(layout.theme.rock ?? '#b0603a', 0.95, { flatShading: true });
      const stones = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(0.6, 0),
        stoneMat,
        steps
      );
      const dummy = new THREE.Object3D();
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2 + (random() - 0.5) * 0.09;
        const r = ringR * (0.96 + random() * 0.08);
        const x = hazard.x + Math.cos(angle) * r;
        const z = hazard.z + Math.sin(angle) * r;
        const y = layout.heightAt(x, z);
        dummy.position.set(x, y + 0.1 + random() * 0.08, z);
        dummy.rotation.set(random() * 0.7, random() * Math.PI * 2, random() * 0.5);
        const s = 0.8 + random() * 0.7;
        dummy.scale.set(s * 1.15, s * 0.6, s * 0.95);
        dummy.updateMatrix();
        stones.setMatrixAt(i, dummy.matrix);
      }
      stones.instanceMatrix.needsUpdate = true;
      group.add(stones);
    }
  }

  const top = new THREE.Color();
  const horizon = new THREE.Color();
  const mix = new THREE.Color();
  const water = {
    ponds,
    /// The pond whose open water (x, z) is over, or null when it is over
    /// none of them: the splash a cart driving in throws up is read from
    /// the pond — where its middle is and what height its water stands at.
    pondAt(x, z) {
      for (const pond of ponds) {
        const dx = x - pond.x;
        const dz = z - pond.z;
        if (dx * dx + dz * dz < (pond.r - 0.5) * (pond.r - 0.5)) return pond;
      }
      return null;
    },
    /// Whether (x, z) is over open water rather than on its bank.
    contains(x, z) {
      return this.pondAt(x, z) !== null;
    },
    /// The ripples drift across every pond, quicker in a gust of wind, and
    /// the water takes the light of the sky above it: a pond reflects the
    /// sky the race is running under.
    update(dt, env, wind = 0) {
      const chop = 1 + Math.min(1.5, Math.max(0, wind)) * 2.6;
      for (const tile of tiles) {
        tile.offset.x = (tile.offset.x + dt * 0.012 * chop) % 1;
        tile.offset.y = (tile.offset.y + dt * 0.026 * chop) % 1;
      }
      if (!env || !env.skyInto) return;

      env.skyInto(top, horizon);
      mix.copy(horizon).lerp(top, 0.5);
      // Rather brighter than the dome itself: what a pond mirrors is the sky
      // with the light of the water's own face already in it.
      waterMat.color.setRGB(
        Math.min(1, mix.r * 1.35 + 0.06),
        Math.min(1, mix.g * 1.35 + 0.06),
        Math.min(1, mix.b * 1.35 + 0.08)
      );
      waterMat.emissive.copy(mix).multiplyScalar(0.4);
    }
  };

  return { group, water, flags };
}

/// A tile of water ripples: thin arcs and dashes of light over nothing, which
/// is what the additive skin over the pond draws with.
function rippleTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const random = seededRandom(2718);

  for (let i = 0; i < 110; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = 6 + random() * 34;
    const start = random() * Math.PI * 2;
    ctx.strokeStyle = `rgba(255,255,255,${0.07 + random() * 0.2})`;
    ctx.lineWidth = 0.8 + random() * 1.2;
    ctx.beginPath();
    ctx.arc(x, y, r, start, start + 0.5 + random() * 1.1);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.5, 2.5);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/// The sandy shore of a pond: a strip following the ground from just under
/// the water out to the grass, so the pond reads as a hazard cut into a golf
/// course rather than a blue circle laid on a lawn.
function bank(layout, pond, mat) {
  const segments = 44;
  const inner = pond.r + 1.2;
  const outer = pond.r + 4.6;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const radius of [inner, outer]) {
      const x = pond.x + cos * radius;
      const z = pond.z + sin * radius;
      // The shore follows the ground's own faces, so it lies on the bank the
      // picture shows rather than over a dip the grid only approximates.
      positions.push(x, groundFace(layout, x, z) + 0.03, z);
    }
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 3, a, a + 3, a + 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, mat);
}

/// Mulberry32: the same trees on every run.
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/// The red sandstone buttes a canyon course's loop threads: flat-topped
/// pillars standing in the rough and the infield, painted in the course's own
/// rock colour and built on the ground the cart drives on. Each is solid to
/// the cart and the rivals, like a boulder, and the boulders and the woods
/// keep off them. Returns `group` for the scene and `buttes`, the circles the
/// cart is pushed out of (in src/course/collision.js).
function buildButtes(layout, snow) {
  const group = new THREE.Group();
  const buttes = [];
  const spots = layout.buttes ?? [];
  if (spots.length === 0) return { group, buttes };
  const rock = new THREE.Color(layout.theme.rock ?? '#b0603a');
  if (snow) rock.lerp(SNOW_DUST, 0.3);
  const rockMat = material(rock, 0.95, { flatShading: true });
  const capMat = material(rock.clone().lerp(new THREE.Color('#ffffff'), 0.18), 0.95, { flatShading: true });

  for (const spot of spots) {
    const base = layout.heightAt(spot.x, spot.z);
    const turn = spot.x * 0.13 + spot.z * 0.07;
    // The pillar itself: a seven-sided column tapering up to a flat top, sunk
    // a little into the ground so its foot meets the rising rock.
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(spot.r * 0.68, spot.r, spot.h, 7, 2),
      rockMat
    );
    pillar.position.set(spot.x, base + spot.h / 2 - 1.2, spot.z);
    pillar.rotation.y = turn;
    group.add(pillar);
    // The talus at its foot: a wider, low skirt of broken rock.
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(spot.r * 1.04, spot.r * 1.3, spot.h * 0.2, 7, 1),
      rockMat
    );
    skirt.position.set(spot.x, base + spot.h * 0.1 - 0.8, spot.z);
    skirt.rotation.y = turn + 0.45;
    group.add(skirt);
    // A paler cap of stone lying on the flat top.
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(spot.r * 0.6, spot.r * 0.68, spot.h * 0.12, 7, 1),
      capMat
    );
    cap.position.set(spot.x, base + spot.h - 1.2 + spot.h * 0.03, spot.z);
    cap.rotation.y = turn;
    group.add(cap);

    buttes.push({ x: spot.x, z: spot.z, radius: spot.r * 0.9 });
  }
  return { group, buttes };
}

/// Boulders scattered off the path, each a squashed, faceted icosahedron. They
/// carry a collision radius, so a cart that runs into one is pushed back out
/// rather than through it (in src/course/collision.js). None lands in the
/// clubhouse's own clearing.
function buildRocks(layout, clubhouse, shortcut, field, lighthouse, buttes = []) {
  const random = seededRandom(719925);
  const rocks = [];
  let attempts = 0;

  while (rocks.length < 12 && attempts < 800) {
    attempts++;
    const x = (random() * 2 - 1) * layout.bounds.x;
    const z = (random() * 2 - 1) * layout.bounds.z;
    if (layout.nearest(x, z).dist < TRACK_HALF_WIDTH + 5) continue;
    if (layout.hazards.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 4)) continue;
    if (nearHouse(clubhouse, x, z, 18)) continue;
    if (nearField(field, x, z, 4)) continue;
    if (nearLighthouse(lighthouse, x, z, 5)) continue;
    if (nearButtes(buttes, x, z, 4)) continue;
    if (shortcut && shortcut.distanceTo(x, z) < 4) continue;

    const scale = 0.7 + random() * 0.9;
    rocks.push({
      x,
      y: layout.heightAt(x, z),
      z,
      s: scale,
      r: random() * Math.PI * 2,
      flat: 0.55 + random() * 0.35,
      // A squashed boulder meets the cart a little inside its widest point.
      radius: scale * 1.05
    });
  }

  const group = new THREE.Group();
  // The boulders take the course's own rock colour when its palette names
  // one — the red sandstone of a canyon — and the grey stone of the rest.
  const rockMat = material(layout.theme.rock ?? '#8d939e', 0.95, { flatShading: true });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), rockMat, rocks.length);
  const matrix = new THREE.Object3D();
  rocks.forEach((rock, i) => {
    matrix.position.set(rock.x, rock.y + rock.s * rock.flat * 0.5, rock.z);
    matrix.rotation.set(0, rock.r, 0);
    matrix.scale.set(rock.s, rock.s * rock.flat, rock.s * (0.8 + (i % 3) * 0.15));
    matrix.updateMatrix();
    mesh.setMatrixAt(i, matrix.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
  return { group, rocks };
}

/// The woods: groves of trees in the rough, with shrubs growing round their
/// edges, so the course is wooded in patches rather than speckled evenly with
/// a tree every few metres. Every trunk, crown and shrub is instanced, so a few
/// hundred of them cost a handful of draw calls. The trunks carry the collision
/// radius a cart is pushed out of (in src/course/collision.js).
function buildWoods(layout, clubhouse, shortcut, snow, field, lighthouse, buttes = []) {
  const random = seededRandom(20240607);
  const theme = layout.theme;
  const baseTints = theme.trees;
  // A dusting of snow pales the crowns and the shrubs, so the woods read as
  // snow-laden rather than as summer green.
  const tints = snow
    ? baseTints.map((tint) => new THREE.Color(tint).lerp(SNOW_DUST, SNOW_DUST_TREE).getStyle())
    : baseTints;
  const total = theme.treeCount;
  const round = [];
  const pine = [];
  const bushes = [];

  // Grove centres, in open rough away from the path, the hazards, the
  // clubhouse and each other.
  const groves = [];
  const wanted = Math.max(6, Math.round(total / 40));
  let attempts = 0;
  while (groves.length < wanted && attempts < 4000) {
    attempts++;
    const x = (random() * 2 - 1) * layout.bounds.x;
    const z = (random() * 2 - 1) * layout.bounds.z;
    if (layout.nearest(x, z).dist < TRACK_HALF_WIDTH + 11) continue;
    if (layout.hazards.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 9)) continue;
    if (nearHouse(clubhouse, x, z, 30)) continue;
    if (nearField(field, x, z, 24)) continue;
    if (nearLighthouse(lighthouse, x, z, 16)) continue;
    if (nearButtes(buttes, x, z, 14)) continue;
    if (shortcut && shortcut.distanceTo(x, z) < 12) continue;
    if (groves.some((g) => Math.hypot(x - g.x, z - g.z) < g.r + 14)) continue;
    groves.push({ x, z, r: 12 + random() * 16 });
  }

  // Trees fill the groves; the rest stand on their own out in the rough.
  attempts = 0;
  while (round.length + pine.length < total && attempts < total * 40) {
    attempts++;
    let x;
    let z;
    if (groves.length > 0 && random() < 0.82) {
      const grove = groves[Math.floor(random() * groves.length)];
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * grove.r;
      x = grove.x + Math.cos(angle) * radius;
      z = grove.z + Math.sin(angle) * radius;
    } else {
      x = (random() * 2 - 1) * layout.bounds.x;
      z = (random() * 2 - 1) * layout.bounds.z;
    }
    if (Math.abs(x) > layout.bounds.x || Math.abs(z) > layout.bounds.z) continue;
    if (layout.nearest(x, z).dist < TRACK_HALF_WIDTH + 7) continue;
    if (layout.hazards.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 5)) continue;
    if (nearHouse(clubhouse, x, z, 24)) continue;
    if (nearField(field, x, z, 8)) continue;
    if (nearLighthouse(lighthouse, x, z, 8)) continue;
    if (nearButtes(buttes, x, z, 6)) continue;
    if (shortcut && shortcut.distanceTo(x, z) < 8) continue;

    const tree = {
      x,
      z,
      y: layout.heightAt(x, z),
      s: 0.8 + random() * 0.6,
      r: random() * Math.PI * 2,
      tint: Math.floor(random() * tints.length),
      // The shudder a knock leaves in the trunk and the crown: how hard it is
      // still shaking, how long it has left, when it was last struck and the
      // beat of its own shake (in src/leaves.js).
      shake: 0,
      hitTimer: 0,
      hitLast: -1,
      phase: random() * Math.PI * 2
    };
    (random() < theme.pine ? pine : round).push(tree);
  }

  // Shrubs along the groves' edges, and a few loose in the rough beside the
  // path, so the woods thin out into the fairway rather than stopping dead.
  const shrubTotal = Math.round(total * 0.45);
  attempts = 0;
  while (bushes.length < shrubTotal && attempts < shrubTotal * 40) {
    attempts++;
    let x;
    let z;
    if (groves.length > 0 && random() < 0.8) {
      const grove = groves[Math.floor(random() * groves.length)];
      const angle = random() * Math.PI * 2;
      const radius = grove.r * (0.7 + random() * 0.85);
      x = grove.x + Math.cos(angle) * radius;
      z = grove.z + Math.sin(angle) * radius;
    } else {
      x = (random() * 2 - 1) * layout.bounds.x;
      z = (random() * 2 - 1) * layout.bounds.z;
    }
    if (Math.abs(x) > layout.bounds.x || Math.abs(z) > layout.bounds.z) continue;
    if (layout.nearest(x, z).dist < TRACK_HALF_WIDTH + 3.5) continue;
    if (layout.hazards.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 3)) continue;
    if (nearHouse(clubhouse, x, z, 20)) continue;
    if (nearField(field, x, z, 7)) continue;
    if (nearLighthouse(lighthouse, x, z, 5)) continue;
    if (nearButtes(buttes, x, z, 4)) continue;
    if (shortcut && shortcut.distanceTo(x, z) < 5) continue;
    bushes.push({
      x,
      z,
      y: layout.heightAt(x, z),
      s: 0.6 + random() * 0.7,
      r: random() * Math.PI * 2,
      tint: Math.floor(random() * tints.length)
    });
  }

  const group = new THREE.Group();
  const trunkColor = snow
    ? new THREE.Color('#6b4a2b').lerp(SNOW_DUST, 0.22)
    : new THREE.Color('#6b4a2b');
  const trunkMat = material(trunkColor, 0.95);
  const canopyMat = material('#ffffff', 0.9, { flatShading: true });
  // A shrub is a low, faceted bush: the sphere it is cut from is squashed, so
  // it grows out of the ground rather than sitting on it as a ball.
  const shrub = new THREE.IcosahedronGeometry(1, 0);
  shrub.scale(1, 0.68, 1);
  const roundTrunk = instance(round, new THREE.CylinderGeometry(0.28, 0.4, 3.2, 8), trunkMat, 1.6, null);
  const roundCanopy = instance(round, new THREE.IcosahedronGeometry(2.2, 1), canopyMat, 4.4, tints);
  // A second, smaller crown on top: one blob reads as a lollypop, two as a
  // tree.
  const roundTop = instance(round, new THREE.IcosahedronGeometry(1.5, 1), canopyMat, 6.0, tints);
  const pineTrunk = instance(pine, new THREE.CylinderGeometry(0.25, 0.35, 3.0, 8), trunkMat, 1.5, null);
  const pineCanopy = instance(pine, new THREE.ConeGeometry(1.9, 5, 8), canopyMat, 4.5, tints);
  // The layered tip of the conifer.
  const pineTip = instance(pine, new THREE.ConeGeometry(1.25, 3.4, 8), canopyMat, 6.1, tints);
  group.add(
    roundTrunk, roundCanopy, roundTop,
    pineTrunk, pineCanopy, pineTip,
    instance(bushes, shrub, canopyMat, 0.42, tints)
  );
  return {
    group,
    trees: [...round, ...pine],
    bushes,
    // The trunks and crowns themselves, so a tree the cart crashes into can
    // shudder and shake its leaves loose (in src/leaves.js).
    woods: {
      roundCount: round.length,
      roundTrunk, roundCanopy, roundTop,
      pineTrunk, pineCanopy, pineTip
    }
  };
}

/// One InstancedMesh for a list of placed copies: each { x, y, z, s, r, tint }.
function instance(list, geometry, mat, lift, tints) {
  const mesh = new THREE.InstancedMesh(geometry, mat, list.length);
  const matrix = new THREE.Object3D();
  const color = new THREE.Color();
  list.forEach((item, i) => {
    matrix.position.set(item.x, item.y + lift, item.z);
    matrix.rotation.set(0, item.r, 0);
    matrix.scale.setScalar(item.s);
    matrix.updateMatrix();
    mesh.setMatrixAt(i, matrix.matrix);
    if (tints) mesh.setColorAt(i, color.set(tints[item.tint]));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/// The people out on the course, each playing golf: pairs standing over
/// their balls beside the path, one over a ball on a tee box, and one
/// rolling a putt at the hole on the green. Each carries their own soft
/// shadow on the grass beside them.
function buildGolfers(layout) {
  const group = new THREE.Group();
  const golfers = [];
  const add = (golfer) => {
    group.add(golfer.group);
    group.add(golfer.shadow);
    golfers.push(golfer);
  };

  // Two golfers playing beside the path near the start, one of them in
  // shorts under a white cap.
  add(beside(layout, 40, 7, {
    shirt: '#f2f2f2', pants: '#4b5563', hair: '#8e8a86', skin: '#e8b48c', phase: 0
  }));
  add(beside(layout, 47, 8.5, {
    shirt: '#8fd6b0', pants: '#f5f5f0', shorts: true, hair: '#e6c15a',
    cap: '#ffffff', ponytail: true, skin: '#c98a62', phase: 1.7
  }));

  // One over a ball on the first tee box, facing down the hole.
  add(onTee(layout, 16, 1, {
    shirt: '#f5c542', pants: '#3b4a6b', hair: '#2b1d12', cap: '#c9302c', phase: 0.6
  }));

  // A pair out on the fairway, further round the loop: one in a bucket hat
  // and one shading their eyes under a visor.
  add(beside(layout, 120, -7.5, {
    shirt: '#6fb3e0', pants: '#2b2f3a', hair: '#1f1a14', cap: '#2a9d8f',
    capStyle: 'bucket', skin: '#a56c46', phase: 2.4
  }));
  add(beside(layout, 129, -9, {
    shirt: '#e07a5f', pants: '#e5e7eb', shorts: true, hair: '#3d2b1f',
    cap: '#f4f4f4', capStyle: 'visor', skin: '#e8b48c', scale: 0.96, phase: 3.1
  }));

  // A pair on the far side of the loop.
  add(beside(layout, 230, -7.5, {
    shirt: '#d94b4b', pants: '#2b2f3a', hair: '#2b1d12', cap: '#2d6cdf', phase: 3
  }));
  add(beside(layout, 238, -8.5, {
    shirt: '#f5c542', pants: '#6b7280', hair: '#7a5a3a', skin: '#c98a62', phase: 4.4
  }));

  // A pair by the path on the last stretch home.
  add(beside(layout, 352, 8, {
    shirt: '#9c6ade', pants: '#f0f0ea', shorts: true, hair: '#5a3a22',
    cap: '#f2f2f2', capStyle: 'bucket', ponytail: true, skin: '#e8b48c', phase: 1.1
  }));
  add(beside(layout, 361, 9.5, {
    shirt: '#2f9e8f', pants: '#3b3f4a', hair: '#2b1d12', cap: null, skin: '#a56c46',
    scale: 1.04, phase: 5.2
  }));

  // One lining up a putt on the green, facing the flag: their shot is a
  // putt rolled across the green at the hole under the flag.
  const green = layout.hazards.find((h) => h.type === 'green');
  add(placeGolfer(layout, {
    shirt: '#2d6cdf', pants: '#e5e7eb', hair: '#111111', cap: '#f97316', phase: 2,
    putting: true, hole: { x: green.x, z: green.z }
  }, green.x + green.r + 2.5, green.z, -1, 0));

  return { group, golfers };
}

/// A golfer standing `offset` metres to one side of the path at `index`,
/// facing back towards it. A spot that lands in a pond, a bunker or another
/// hazard steps further off the path until it is clear grass.
function beside(layout, index, offset, options) {
  const p = layout.points[index];
  const n = layout.normals[index];
  const side = Math.sign(offset);
  let dist = Math.abs(offset);
  let x = p.x + n.x * side * dist;
  let z = p.z + n.z * side * dist;
  while (dist < 26) {
    const clear = !layout.hazards.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 1.5);
    if (clear) break;
    dist += 1.5;
    x = p.x + n.x * side * dist;
    z = p.z + n.z * side * dist;
  }
  return placeGolfer(layout, options, x, z, -n.x * side, -n.z * side);
}

/// A golfer standing on the tee box at `index`, on the side of the path,
/// facing down the hole along the way the path runs.
function onTee(layout, index, side, options) {
  const i = index % layout.count;
  const p = layout.points[i];
  const t = layout.tangents[i];
  const n = layout.normals[i];
  const x = p.x + n.x * side * (TRACK_HALF_WIDTH + 7);
  const z = p.z + n.z * side * (TRACK_HALF_WIDTH + 7);
  return placeGolfer(layout, options, x, z, t.x, t.z);
}

function placeGolfer(layout, options, x, z, facingX, facingZ) {
  const golfer = createGolfer(options);
  golfer.group.position.set(x, layout.heightAt(x, z), z);
  golfer.group.rotation.y = Math.atan2(facingX, facingZ);
  golfer.home.x = x;
  golfer.home.z = z;
  golfer.home.yaw = golfer.group.rotation.y;
  return golfer;
}

/// The clubhouse: a pale building with a dark hipped roof, a veranda, a
/// chimney and a flagpole, standing on the open patch furthest across the
/// fairway from the path — so it reads as the distance the race runs towards
/// rather than as a shed beside the road. Its board over the door names the
/// club, which is the course's own name.
function buildClubhouse(layout, palette, shortcut) {
  const spot = clubhouseSpot(layout, shortcut);
  const group = new THREE.Group();
  const wallMat = material('#f1e7d2', 0.85);
  // The roof takes a little of the course's own rough, so the building belongs
  // to the course it stands on whichever one that is.
  const roofMat = material(new THREE.Color('#6d3b34').lerp(palette.rough, 0.22), 0.8);
  const stoneMat = material('#cfc6b4', 0.92);
  const glassMat = material('#ffe2a6', 0.35, { emissive: '#ffcf6a', emissiveIntensity: 0.4 });
  const woodMat = material('#7a5a3a', 0.85);
  const poleMat = material('#f4f4f4', 0.5);
  const flagMat = material('#c9302c', 0.7, { side: THREE.DoubleSide });

  const house = new THREE.Group();
  house.position.set(spot.x, layout.heightAt(spot.x, spot.z), spot.z);
  // The veranda looks down the fairway: the building faces the path.
  house.rotation.y = spot.yaw;
  group.add(house);

  // A stone plinth, pale walls, and a hipped roof over them. The roof is a
  // four-sided cone turned square to the walls, which is a hipped roof with
  // no gable ends to show the attic through.
  const wallTop = 5.6;
  part(house, new THREE.BoxGeometry(20, 1.2, 15), stoneMat, [0, 0.6, 0]);
  part(house, new THREE.BoxGeometry(16, 4.4, 11), wallMat, [0, 3.4, 0]);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(12.2, 3.4, 8.4);
  roof.position.set(0, wallTop + 1.7, 0);
  house.add(roof);
  part(house, new THREE.BoxGeometry(1.4, 3.0, 1.4), stoneMat, [-5, wallTop + 2.1, 2.4]);

  // The door, the windows down both long sides and the ends, and the veranda
  // that looks out over the fairway.
  part(house, new THREE.BoxGeometry(1.9, 2.9, 0.24), woodMat, [0, 2.65, 5.56]);
  const windows = [
    [-5.3, 3.7, 5.56, 0], [5.3, 3.7, 5.56, 0],
    [-8.06, 3.7, -2.6, Math.PI / 2], [-8.06, 3.7, 1.6, Math.PI / 2],
    [8.06, 3.7, -2.6, Math.PI / 2], [8.06, 3.7, 1.6, Math.PI / 2]
  ];
  const windowMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.6, 1.9, 0.18),
    glassMat,
    windows.length
  );
  const windowMatrix = new THREE.Object3D();
  windows.forEach(([x, y, z, turn], i) => {
    windowMatrix.position.set(x, y, z);
    windowMatrix.rotation.set(0, turn, 0);
    windowMatrix.updateMatrix();
    windowMesh.setMatrixAt(i, windowMatrix.matrix);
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

  // The club's flag at the end of the veranda, where it can be seen from the
  // far side of the course. It hangs off a pivot at the top of its pole so
  // the wind can swing it round the pole (in src/wind.js).
  part(house, new THREE.CylinderGeometry(0.09, 0.09, 7, 8), poleMat, [8.6, 4.85, 9.4]);
  const clubFlag = new THREE.Group();
  clubFlag.position.set(8.6, 7.4, 9.4);
  house.add(clubFlag);
  part(clubFlag, new THREE.PlaneGeometry(1.6, 1.0), flagMat, [0.85, 0, 0]);
  const flags = [{ node: clubFlag, phase: 1.7, bias: 1 }];

  // The board over the door, with the club's name on it.
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.0),
    new THREE.MeshStandardMaterial({
      map: boardTexture(layout.name.toUpperCase(), 'CLUBHOUSE'),
      roughness: 0.6
    })
  );
  board.position.set(0, 4.6, 5.6);
  house.add(board);

  // The building's footprint as four walls the cart runs into: the plinth and
  // the veranda in front of it, turned with the house, so the clubhouse is
  // something a race runs around rather than through (in
  // src/course/collision.js).
  const halfX = 10;
  const halfZ = 8.7;
  const forward = 1.2;
  const cos = Math.cos(spot.yaw);
  const sin = Math.sin(spot.yaw);
  const corner = (x, z) => ({
    x: spot.x + x * cos + (z + forward) * sin,
    z: spot.z - x * sin + (z + forward) * cos
  });
  const corners = [
    corner(-halfX, -halfZ),
    corner(halfX, -halfZ),
    corner(halfX, halfZ),
    corner(-halfX, halfZ)
  ];
  const walls = corners.map((from, i) => {
    const to = corners[(i + 1) % corners.length];
    return { ax: from.x, az: from.z, bx: to.x, bz: to.z, reach: 0.25 };
  });

  // The building's stone, walls, timber and roof are merged where they share
  // a finish — one vertex-coloured mesh between them — so the clubhouse costs
  // a handful of draw calls rather than one for every plank and pane of glass
  // it is built from. The windows, the board over the door and the flag keep
  // their own materials.
  mergeModel(house);

  return { group, spot, walls, flags };
}

/// The open patch the clubhouse stands on: the spot inside the course that is
/// furthest from the path and from every hazard, so the building reads across
/// the fairway rather than beside the road.
function clubhouseSpot(layout, shortcut) {
  let best = null;
  let fallback = null;
  const step = 14;
  const maxX = layout.bounds.x * 0.88;
  const maxZ = layout.bounds.z * 0.88;

  for (let x = -maxX; x <= maxX; x += step) {
    for (let z = -maxZ; z <= maxZ; z += step) {
      const clear = clearance(layout, x, z);
      if (clear < 24) continue;
      if (!fallback || clear > fallback.clear) fallback = { x, z, clear };
      // The building keeps its distance from the dirt track too, so a cart on
      // the shortcut is not driving through the clubhouse.
      if (shortcut && shortcut.distanceTo(x, z) < shortcut.halfWidth + 13) continue;
      if (!best || clear > best.clear) best = { x, z, clear };
    }
  }
  if (!best) best = fallback ?? { x: 0, z: -maxZ, clear: 0 };

  const near = layout.nearest(best.x, best.z);
  const target = layout.points[near.index];
  best.yaw = Math.atan2(target.x - best.x, target.z - best.z);
  return best;
}

/// How much open ground there is at (x, z): the distance to the path, or to
/// the nearest hazard's own edge, whichever is nearer.
function clearance(layout, x, z) {
  let clear = layout.nearest(x, z).dist;
  for (const hazard of layout.hazards) {
    clear = Math.min(clear, Math.hypot(x - hazard.x, z - hazard.z) - hazard.r);
  }
  return clear;
}

/// Whether (x, z) is inside the clubhouse's own clearing, which trees, shrubs
/// and boulders keep out of.
function nearHouse(spot, x, z, reach) {
  return Boolean(spot) && Math.hypot(x - spot.x, z - spot.z) < reach;
}

/// Whether (x, z) is inside the lighthouse's walled yard or within `reach`
/// metres of its wall, which the trees, the shrubs and the boulders keep off
/// so the tower stands clear on its headland. `lighthouse` is what
/// createLighthouse returned, or null on a course without one.
function nearLighthouse(lighthouse, x, z, reach) {
  if (!lighthouse) return false;
  return Math.hypot(x - lighthouse.spot.x, z - lighthouse.spot.z) < lighthouse.spot.r + reach;
}

/// Whether (x, z) is on a sandstone butte or within `reach` metres of one,
/// which the boulders, the trees and the shrubs keep off so the pillars stand
/// clear in the rough. `buttes` is the list buildButtes returned, empty on a
/// course with none.
function nearButtes(buttes, x, z, reach) {
  for (const butte of buttes) {
    if (Math.hypot(x - butte.x, z - butte.z) < butte.radius + reach) return true;
  }
  return false;
}

/// Whether (x, z) is on a course's football field or within `reach` metres of
/// its paint, which the trees, the shrubs, the boulders and the tufts keep off
/// so the field reads as mown grass rather than as rough with a pitch painted
/// on it. `field` is what createFootballField returned, or null.
function nearField(field, x, z, reach) {
  if (!field) return false;
  const dx = x - field.spot.x;
  const dz = z - field.spot.z;
  const cos = Math.cos(field.spot.yaw);
  const sin = Math.sin(field.spot.yaw);
  // The field's own axes: `u` up its length, `v` across it.
  const u = dx * sin + dz * cos;
  const v = dx * cos - dz * sin;
  return Math.abs(u) < FIELD_HALF_X + reach && Math.abs(v) < FIELD_HALF_Z + reach;
}

/// A board's face: the title in cream on a dark green board, and the line
/// under it in gold.
function boardTexture(title, subtitle) {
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
  let size = 46;
  ctx.font = `bold ${size}px sans-serif`;
  while (size > 20 && ctx.measureText(title).width > width - 60) {
    size -= 3;
    ctx.font = `bold ${size}px sans-serif`;
  }
  ctx.fillText(title, width / 2, 56);
  ctx.fillStyle = '#ffcf3d';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(subtitle, width / 2, 108);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

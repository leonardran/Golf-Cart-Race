// The football field each course keeps out in its grounds: a mown pitch with
// its white lines, its centre circle, a goal at each end and a corner flag at
// each corner, standing on the open patch of rough furthest from the cart
// path — the other field the club plays its football on, beside the golf.
//
// It is dressing and scenery for the race — the cart can drive out to it and
// round it, the club members stand on its touchlines to cheer — and it is the
// same field the pitch mini game is played on, cut into every course. Nothing
// of the race reads it: no gate, no record, no physics of the race itself is
// changed by it. Its white lines lie flat on the grass, so the cart rolls over
// them, and only the goal posts and the corner flags are solid.
//
// The spot is picked the way the clubhouse's is (see clubhouseSpot in
// course.js): the open patch inside the course furthest from the path and
// from every hazard, kept well clear of the clubhouse so the two are not built
// into each other, and turned to face the path so the goals line up with it.

import * as THREE from 'three';
import { material } from '../models/parts.js';

// The field, in metres: a pitch for golf carts, the same size as the one the
// football mini game is played on (see scenes/PitchScene.js).
export const FIELD_HALF_X = 16; // from the halfway line to either goal line
export const FIELD_HALF_Z = 10; // from the middle to either touchline
const LINE = 0.16; // m the painted lines are wide
const GOAL_HALF = 4.0; // m either side of the middle the goal mouth takes
const GOAL_HEIGHT = 2.1; // m the crossbar stands over the grass
const POST = 0.09; // m the posts are thick
const GOAL_DEPTH = 1.7; // m the net runs back behind the goal line
const FLAG_HEIGHT = 1.5; // m the corner flags stand

// How the spot is chosen: the open ground the field's middle needs round it,
// and the distance from the clubhouse it keeps.
const FIELD_CLEAR = 26; // m of open ground the middle of the field stands on
const HOUSE_CLEAR = 52; // m from the clubhouse the field's middle keeps
const SPOT_STEP = 8; // m the ground is searched in
const EDGE_INSET = 0.86; // of the course's bounds the search may reach

/// How much clear ground there is at (x, z): the distance to the cart path and
/// to the edge of every hazard, whichever is nearest.
function clearance(layout, x, z) {
  let clear = layout.nearest(x, z).dist;
  for (const hazard of layout.hazards) {
    clear = Math.min(clear, Math.hypot(x - hazard.x, z - hazard.z) - hazard.r);
  }
  return clear;
}

/// The open patch a course's football field stands on, or null when the course
/// has no patch with room for one. `house` is the clubhouse's spot, which the
/// field keeps away from.
function fieldSpot(layout, house) {
  const maxX = layout.bounds.x * EDGE_INSET;
  const maxZ = layout.bounds.z * EDGE_INSET;
  let best = null;
  for (let x = -maxX; x <= maxX; x += SPOT_STEP) {
    for (let z = -maxZ; z <= maxZ; z += SPOT_STEP) {
      if (house && Math.hypot(x - house.x, z - house.z) < HOUSE_CLEAR) continue;
      const clear = clearance(layout, x, z);
      if (clear < FIELD_CLEAR) continue;
      if (!best || clear > best.clear) best = { x, z, clear };
    }
  }
  if (!best) return null;
  // Turned to face the path, as the clubhouse is: the goals line up across the
  // way the cart drives past, so the field reads as part of the course.
  const near = layout.nearest(best.x, best.z);
  const target = layout.points[near.index];
  best.yaw = Math.atan2(target.x - best.x, target.z - best.z);
  return best;
}

/// Builds a course's football field into `root`. Returns { spot, group, posts,
/// flags, halfX, halfZ, onGround }: the middle of the field and how it is
/// turned, the posts and flag poles the cart is pushed out of (see
/// course/collision.js), the touchlines in the field's own metres, and where a
/// point of the field lies on the course — or null when the course has no room
/// for a field. `options.house` is the clubhouse's spot and `options.snow`
/// dusts the grass and the paint like the rest of the course.
export function createFootballField(root, layout, options = {}) {
  const spot = fieldSpot(layout, options.house);
  if (!spot) return null;

  const theme = layout.theme;
  const snow = Boolean(options.snow);
  const group = new THREE.Group();
  const baseY = layout.heightAt(spot.x, spot.z);
  group.position.set(spot.x, baseY, spot.z);
  group.rotation.y = spot.yaw;
  root.add(group);

  // The field's own axes, in the group's metres: `u` runs up its length from
  // the -u goal line to the +u one, and `v` across it from touchline to
  // touchline. The group turns (v, y, u) into the course.
  const cos = Math.cos(spot.yaw);
  const sin = Math.sin(spot.yaw);
  const onGround = (u, v) => ({
    x: spot.x + v * cos + u * sin,
    z: spot.z - v * sin + u * cos
  });
  // A point of the field's height above its own middle: the grass it is laid
  // on, less the field's middle, so every piece sits on the ground as the
  // course falls away from it.
  const heightAt = (u, v) => {
    const p = onGround(u, v);
    return layout.heightAt(p.x, p.z) - baseY;
  };

  // The mown grass of the pitch, in bands across its width, following the
  // ground under it so it lies on the grass rather than over it or sunk in.
  const bright = new THREE.Color(theme.fairway);
  const dark = new THREE.Color(theme.stripe);
  if (snow) {
    bright.lerp(new THREE.Color('#e8edf3'), 0.5);
    dark.lerp(new THREE.Color('#e8edf3'), 0.5);
  }
  const acrossTotal = FIELD_HALF_Z * 2 + 4;
  const alongTotal = FIELD_HALF_X * 2 + 4;
  // PlaneGeometry(x, y) lies across x and up y; tipped onto the ground its x
  // is the field's v and its z is the field's u.
  const geometry = new THREE.PlaneGeometry(acrossTotal, alongTotal, 28, 44);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const colour = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const v = position.getX(i);
    const u = position.getZ(i);
    position.setY(i, heightAt(u, v) + 0.05);
    colour.copy(Math.floor((u + FIELD_HALF_X) / 4) % 2 === 0 ? bright : dark);
    colors[i * 3] = colour.r;
    colors[i * 3 + 1] = colour.g;
    colors[i * 3 + 2] = colour.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  group.add(new THREE.Mesh(geometry, material('#ffffff', 0.95, {
    vertexColors: true,
    side: THREE.DoubleSide
  })));

  // The paint: the touchlines and goal lines, the halfway line, the centre
  // circle and the goal mouths. The ground falls away across the field, so
  // every line is laid on a grid that reads it, the way the pitch itself is
  // cut — a flat strip would half-bury itself in the slope.
  const paintMat = material('#ffffff', 0.85, {
    vertexColors: true,
    side: THREE.DoubleSide
  });
  const paintColour = new THREE.Color(snow ? '#c8d2da' : '#f7f4ea');

  /// A strip of paint on the ground: from (u0, v0) to (u1, v1), `wide` metres
  /// across, following the ground under it.
  const paintStrip = (u0, v0, u1, v1, wide) => {
    const along = Math.hypot(u1 - u0, v1 - v0) || 1;
    const steps = Math.max(2, Math.round(along / 2));
    // The way across the line: half the width either side of its middle.
    const nu = -(v1 - v0) / along;
    const nv = (u1 - u0) / along;
    const positions = [];
    const colours = [];
    for (let i = 0; i <= steps; i++) {
      const u = u0 + ((u1 - u0) * i) / steps;
      const v = v0 + ((v1 - v0) * i) / steps;
      for (const side of [1, -1]) {
        const pu = u + nu * side * wide / 2;
        const pv = v + nv * side * wide / 2;
        positions.push(pv, heightAt(pu, pv) + 0.07, pu);
        colours.push(paintColour.r, paintColour.g, paintColour.b);
      }
    }
    const indices = [];
    for (let i = 0; i < steps; i++) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, paintMat));
  };

  // The two goal lines and the two touchlines, then the halfway line.
  paintStrip(FIELD_HALF_X, -FIELD_HALF_Z, FIELD_HALF_X, FIELD_HALF_Z, LINE);
  paintStrip(-FIELD_HALF_X, -FIELD_HALF_Z, -FIELD_HALF_X, FIELD_HALF_Z, LINE);
  paintStrip(-FIELD_HALF_X, FIELD_HALF_Z, FIELD_HALF_X, FIELD_HALF_Z, LINE);
  paintStrip(-FIELD_HALF_X, -FIELD_HALF_Z, FIELD_HALF_X, -FIELD_HALF_Z, LINE);
  paintStrip(-FIELD_HALF_X, 0, FIELD_HALF_X, 0, LINE);

  /// A ring of paint on the ground, centred at (u, v).
  const paintRing = (u, v, inner, outer) => {
    const segments = 40;
    const positions = [];
    const colours = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const du = Math.sin(a);
      const dv = Math.cos(a);
      for (const radius of [inner, outer]) {
        const pu = u + du * radius;
        const pv = v + dv * radius;
        positions.push(pv, heightAt(pu, pv) + 0.08, pu);
        colours.push(paintColour.r, paintColour.g, paintColour.b);
      }
    }
    const indices = [];
    for (let i = 0; i < segments; i++) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, paintMat));
  };
  paintRing(0, 0, 2.1, 2.1 + LINE);

  // The goal mouths, painted in the colours the mini game uses: a strip
  // across the mouth at each goal line.
  const mouthPaint = (u, colourHex) => {
    const tone = new THREE.Color(colourHex);
    const positions = [];
    const colours = [];
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const v = -GOAL_HALF + (GOAL_HALF * 2 / steps) * i;
      positions.push(v, heightAt(u, v) + 0.08, u - 0.1);
      positions.push(v, heightAt(u, v) + 0.08, u + 0.1);
      colours.push(tone.r, tone.g, tone.b, tone.r, tone.g, tone.b);
    }
    const indices = [];
    for (let i = 0; i < steps; i++) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, material('#ffffff', 0.85, {
      vertexColors: true,
      side: THREE.DoubleSide
    })));
  };
  mouthPaint(FIELD_HALF_X, '#d94b4b');
  mouthPaint(-FIELD_HALF_X, '#2d6cdf');

  // The posts and the flags are the field's only solid pieces: the cart is
  // pushed out of them by circles at their feet.
  const posts = [];
  const postMat = material('#f7f5ee', 0.4);
  const netMat = new THREE.MeshBasicMaterial({
    map: netTexture(),
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  for (const side of [-1, 1]) {
    const u = side * FIELD_HALF_X;
    for (const v of [-GOAL_HALF, GOAL_HALF]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(POST, POST, GOAL_HEIGHT, 10), postMat);
      post.position.set(v, heightAt(u, v) + GOAL_HEIGHT / 2, u);
      group.add(post);
      const foot = onGround(u, v);
      posts.push({ x: foot.x, z: foot.z, r: 0.35 });
    }
    // The crossbar runs across the mouth, which is the group's v axis.
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(POST, POST, GOAL_HALF * 2, 10), postMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, heightAt(u, 0) + GOAL_HEIGHT, u);
    group.add(bar);

    // The net: behind the goal line, over the top and down both sides.
    const backU = u + side * GOAL_DEPTH;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF * 2, GOAL_HEIGHT), netMat);
    back.position.set(0, heightAt(backU, 0) + GOAL_HEIGHT / 2, backU);
    group.add(back);
    for (const v of [-GOAL_HALF, GOAL_HALF]) {
      const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT), netMat);
      sideNet.rotation.y = Math.PI / 2;
      sideNet.position.set(v, heightAt(backU, v) + GOAL_HEIGHT / 2, backU - side * GOAL_DEPTH / 2);
      group.add(sideNet);
    }
    const top = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF * 2, GOAL_DEPTH), netMat);
    top.rotation.x = -Math.PI / 2;
    top.position.set(0, heightAt(backU, 0) + GOAL_HEIGHT, backU - side * GOAL_DEPTH / 2);
    group.add(top);
  }

  // The corner flags where the lines meet.
  const poleMat = material('#f6f4ec', 0.5);
  const clothMat = material('#ffcf3d', 0.6, { side: THREE.DoubleSide });
  const flags = [];
  for (const u of [-FIELD_HALF_X, FIELD_HALF_X]) {
    for (const v of [-FIELD_HALF_Z, FIELD_HALF_Z]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, FLAG_HEIGHT, 6), poleMat);
      pole.position.set(v, heightAt(u, v) + FLAG_HEIGHT / 2, u);
      group.add(pole);
      // The flag on a pivot at the top of its pole, so the weather's wind can
      // swing it round the pole rather than about its own middle.
      const pivot = new THREE.Group();
      pivot.position.set(v, heightAt(u, v) + FLAG_HEIGHT - 0.16, u);
      group.add(pivot);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), clothMat);
      flag.position.set(0.26, 0, 0);
      pivot.add(flag);
      flags.push({ node: pivot, phase: (u + v) * 0.13, bias: 0.7 });
      const foot = onGround(u, v);
      posts.push({ x: foot.x, z: foot.z, r: 0.2 });
    }
  }

  // A soft rim of paler grass round the mown rectangle, so the field reads
  // against the rough without a hard edge. It follows the ground under it, the
  // way the pitch itself does, rather than lying flat across the slope.
  const rimAcross = acrossTotal + 3;
  const rimAlong = alongTotal + 3;
  const rimGeometry = new THREE.PlaneGeometry(rimAcross, rimAlong, 30, 46);
  rimGeometry.rotateX(-Math.PI / 2);
  const rimPosition = rimGeometry.attributes.position;
  const rimColours = new Float32Array(rimPosition.count * 3);
  const rimCentre = new THREE.Color(snow ? '#dfe6ec' : '#cfe0a8');
  for (let i = 0; i < rimPosition.count; i++) {
    const v = rimPosition.getX(i);
    const u = rimPosition.getZ(i);
    rimPosition.setY(i, heightAt(u, v) - 0.01);
    // The rim fades out towards its own edge, so it meets the rough softly.
    const edge = Math.max(
      Math.abs(u) / (rimAlong / 2),
      Math.abs(v) / (rimAcross / 2)
    );
    const fade = 1 - Math.max(0, Math.min(1, (edge - 0.62) / 0.38));
    rimColours[i * 3] = rimCentre.r * fade;
    rimColours[i * 3 + 1] = rimCentre.g * fade;
    rimColours[i * 3 + 2] = rimCentre.b * fade;
  }
  rimGeometry.setAttribute('color', new THREE.BufferAttribute(rimColours, 3));
  rimGeometry.computeVertexNormals();
  group.add(new THREE.Mesh(rimGeometry, material('#ffffff', 0.95, {
    vertexColors: true,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false
  })));

  return {
    spot,
    group,
    posts,
    flags,
    halfX: FIELD_HALF_X,
    halfZ: FIELD_HALF_Z,
    onGround
  };
}

/// The goal net: a square mesh of white cord over nothing.
function netTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    const at = (i / 8) * size;
    ctx.beginPath();
    ctx.moveTo(at, 0);
    ctx.lineTo(at, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, at);
    ctx.lineTo(size, at);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(GOAL_HALF * 2, GOAL_HEIGHT);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

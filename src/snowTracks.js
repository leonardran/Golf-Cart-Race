// Tyre tracks pressed into the snow: under a snowy sky the cart's wheels
// leave twin ruts in the white ground wherever it drives, each one a stretch
// of a wheel's own path lying on the slope of the course and turning with
// every turn. They darken the snow they cross and fade away slowly behind the
// cart; a restart lays a fresh dusting back over them, and any other weather
// leaves no tracks at all. They are only ever drawn — no collider is told
// about them, so nothing in the race's physics sees them — and they lie a
// hair above the surface under them, over the slushy cart path as well as
// the snowed grass, where the polygon offset keeps the ground from
// z-fighting through them.

import * as THREE from 'three';

const MAX_QUADS = 1800; // stretches of wheel rut kept at once
const STEP = 0.4; // metres of travel between the ends of two quads
const WIDTH = 0.26; // metres across, a tyre's width
const LIFT = 0.04; // metres above the surface a quad lies at
const FADE = 18; // seconds a rut takes to fade away
const DARKNESS = 0.55; // how dark the rut is when it is first pressed
const DARK = '#4a5866'; // the pressed snow's own shade, blue-grey under the white

// The slushy cart path stands 0.045 m above the grass and its kerb band
// 0.02 m (src/course/course.js), so a rut on the path is lifted over the
// slush rather than laid under it.
const PATH_HALF = 2.7;
const KERB_HALF = PATH_HALF + 0.45;
const PATH_LIFT = 0.045;
const KERB_LIFT = 0.02;

/// How far above the layout's ground a rut at (x, z) lies: a hair above the
/// snowed grass, and that much above the slushy path or its kerb on it.
function surfaceLift(layout, x, z) {
  const dist = layout.nearest(x, z).dist;
  if (dist <= PATH_HALF) return PATH_LIFT + LIFT;
  if (dist <= KERB_HALF) return KERB_LIFT + LIFT;
  return LIFT;
}

export class SnowTracks {
  constructor() {
    this.positions = new Float32Array(MAX_QUADS * 4 * 3);
    // Four vertices a quad, each with red, green, blue and its own fading
    // alpha, so a rut dims along its whole length as it ages.
    this.colors = new Float32Array(MAX_QUADS * 4 * 4);
    this.life = new Float32Array(MAX_QUADS);
    this.cursor = 0;
    this.dirty = false;
    // One trail per rut: the last point a stretch was laid from, or the
    // point the wheel has just come back down to, and whether the wheel was
    // rolling the frame before, so a jump starts a fresh stretch of its own.
    this.trails = [
      { x: 0, y: 0, z: 0, laying: false },
      { x: 0, y: 0, z: 0, laying: false }
    ];

    const dark = new THREE.Color(DARK);
    for (let i = 0; i < MAX_QUADS * 4; i++) {
      this.colors[i * 4] = dark.r;
      this.colors[i * 4 + 1] = dark.g;
      this.colors[i * 4 + 2] = dark.b;
      this.colors[i * 4 + 3] = 0;
    }

    const geometry = new THREE.BufferGeometry();
    this.positionAttr = new THREE.BufferAttribute(this.positions, 3);
    this.positionAttr.setUsage(THREE.DynamicDrawUsage);
    this.colorAttr = new THREE.BufferAttribute(this.colors, 4);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.positionAttr);
    geometry.setAttribute('color', this.colorAttr);

    const indices = new Uint16Array(MAX_QUADS * 6);
    for (let q = 0; q < MAX_QUADS; q++) {
      const v = q * 4;
      const i = q * 6;
      indices[i] = v;
      indices[i + 1] = v + 1;
      indices[i + 2] = v + 2;
      indices[i + 3] = v;
      indices[i + 4] = v + 2;
      indices[i + 5] = v + 3;
    }
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));

    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.mesh = new THREE.Mesh(geometry, material);
    // The quads are written after the bounds are made, so no culling box can
    // ever be out of date with them.
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.group = new THREE.Group();
    this.group.add(this.mesh);
  }

  /// One wheel's place on the snow this frame, at (x, z): while the wheel is
  /// rolling over the ground (`laying`) it presses its rut — the stretch
  /// back to the last point is laid once the wheel has moved a step on, and
  /// this point becomes the next stretch's own start. Letting `laying` go
  /// drops the trail, so the wheel coming back down after a jump begins its
  /// rut where it landed rather than joining the one it left.
  track(index, x, z, layout, laying) {
    const trail = this.trails[index];
    if (!laying) {
      trail.laying = false;
      return;
    }
    // The wheel's point a hair above whatever it is on: the snowed grass, or
    // the slushy path standing above the grass.
    const y = layout.heightAt(x, z) + surfaceLift(layout, x, z);
    if (!trail.laying) {
      trail.laying = true;
      trail.x = x;
      trail.y = y;
      trail.z = z;
      return;
    }
    const dx = x - trail.x;
    const dz = z - trail.z;
    const distance = Math.hypot(dx, dz);
    if (distance < STEP) return;
    // Square to the way the wheel travelled between the two points, so the
    // rut turns with the cart through every corner.
    const nx = dz / distance;
    const nz = -dx / distance;
    this.push(trail.x, trail.y, trail.z, x, y, z, nx, nz);
    trail.x = x;
    trail.y = y;
    trail.z = z;
  }

  /// Lays one quad on the ground from (px, pz) to (cz, cz), `nx, nz` across
  /// it: a tyre's width either side of the wheel's path, wound so its face
  /// looks up at the sky, as dark as newly pressed snow. It takes the next
  /// place in the ring, which is the oldest rut once the ring has gone round.
  push(px, py, pz, cx, cy, cz, nx, nz) {
    const q = this.cursor;
    this.cursor = (q + 1) % MAX_QUADS;
    const p = q * 12;
    const half = WIDTH * 0.5;
    this.positions[p] = px - nx * half;
    this.positions[p + 1] = py;
    this.positions[p + 2] = pz - nz * half;
    this.positions[p + 3] = cx - nx * half;
    this.positions[p + 4] = cy;
    this.positions[p + 5] = cz - nz * half;
    this.positions[p + 6] = cx + nx * half;
    this.positions[p + 7] = cy;
    this.positions[p + 8] = cz + nz * half;
    this.positions[p + 9] = px + nx * half;
    this.positions[p + 10] = py;
    this.positions[p + 11] = pz + nz * half;
    this.life[q] = FADE;
    this.dirty = true;
  }

  /// Ages every rut a frame: its alpha dims with the life it has left, and
  /// once the last of the life is gone the rut is gone with it.
  update(dt) {
    let fading = false;
    for (let q = 0; q < MAX_QUADS; q++) {
      const left = this.life[q];
      if (left <= 0) continue;
      const rest = Math.max(0, left - dt);
      this.life[q] = rest;
      const alpha = DARKNESS * (rest / FADE);
      const c = q * 16 + 3;
      this.colors[c] = alpha;
      this.colors[c + 4] = alpha;
      this.colors[c + 8] = alpha;
      this.colors[c + 12] = alpha;
      fading = true;
    }
    if (fading) this.colorAttr.needsUpdate = true;
    if (this.dirty) {
      this.positionAttr.needsUpdate = true;
      this.dirty = false;
    }
  }

  /// A fresh dusting of snow goes back over every rut at once, so a restart
  /// presses its tracks from nothing: the trails are dropped too, so the
  /// first turn of the new race begins its rut where it starts.
  reset() {
    this.life.fill(0);
    for (let q = 0; q < MAX_QUADS; q++) {
      const c = q * 16 + 3;
      this.colors[c] = 0;
      this.colors[c + 4] = 0;
      this.colors[c + 8] = 0;
      this.colors[c + 12] = 0;
    }
    this.colorAttr.needsUpdate = true;
    this.cursor = 0;
    this.dirty = false;
    for (const trail of this.trails) trail.laying = false;
  }
}

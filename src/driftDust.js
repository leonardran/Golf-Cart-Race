// Dust kicked up by the rear wheels while the cart drifts: a fixed pool of
// points, recycled as they settle. One draw call, no per-particle sprites.

import * as THREE from 'three';

const MAX_PARTICLES = 260;

export class DriftDust {
  constructor() {
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.velocities = new Float32Array(MAX_PARTICLES * 3);
    this.life = new Float32Array(MAX_PARTICLES);
    for (let i = 0; i < MAX_PARTICLES; i++) this.positions[i * 3 + 1] = -999;

    const geometry = new THREE.BufferGeometry();
    const attribute = new THREE.BufferAttribute(this.positions, 3);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', attribute);

    const mat = new THREE.PointsMaterial({
      color: '#d8c49c',
      size: 0.42,
      transparent: true,
      opacity: 0.5,
      depthWrite: false
    });
    this.points = new THREE.Points(geometry, mat);
    this.points.frustumCulled = false;

    this.group = new THREE.Group();
    this.group.add(this.points);
    this.cursor = 0;
  }

  /// Throws one puff from (x, y, z), already moving with the cart's drift
  /// velocity (vx, vz) plus a little random spread.
  spawn(x, y, z, vx, vz) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    const j = i * 3;
    this.positions[j] = x;
    this.positions[j + 1] = y;
    this.positions[j + 2] = z;
    this.velocities[j] = vx + (Math.random() - 0.5) * 1.8;
    this.velocities[j + 1] = 0.7 + Math.random() * 1.5;
    this.velocities[j + 2] = vz + (Math.random() - 0.5) * 1.8;
    this.life[i] = 0.55 + Math.random() * 0.6;
  }

  update(dt) {
    const drag = Math.exp(-dt * 2);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) {
        this.positions[j + 1] = -999;
        continue;
      }
      this.velocities[j] *= drag;
      this.velocities[j + 1] -= 1.1 * dt;
      this.velocities[j + 2] *= drag;
      this.positions[j] += this.velocities[j] * dt;
      this.positions[j + 1] += this.velocities[j + 1] * dt;
      this.positions[j + 2] += this.velocities[j + 2] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }

  reset() {
    this.life.fill(0);
    for (let i = 0; i < MAX_PARTICLES; i++) this.positions[i * 3 + 1] = -999;
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

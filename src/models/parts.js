// Helpers for building models from primitives. A part is one mesh placed in
// its parent; a limb is a cylinder stretched between two points, for arms,
// legs, shafts and the like.

import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

export function material(color, roughness = 0.7, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...extra });
}

/// One mesh, placed in its parent's space.
export function part(parent, geometry, mat, position = [0, 0, 0], { scale, rotation } = {}) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  if (scale) mesh.scale.set(...scale);
  if (rotation) mesh.rotation.set(...rotation);
  parent.add(mesh);
  return mesh;
}

/// A cylinder between two points. Both points must be apart.
export function limb(parent, from, to, radius, mat) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const direction = new THREE.Vector3().subVectors(b, a);
  const length = direction.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
  parent.add(mesh);
  return mesh;
}

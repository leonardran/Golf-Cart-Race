// Helpers for building models from primitives. A part is one mesh placed in
// its parent; a limb is a cylinder stretched between two points, for arms,
// legs, shafts and the like. A rounded box is a box whose edges and corners
// are soft, and merged pieces are several small parts of one material drawn
// as a single mesh, so the fittings on a cart cost one draw call between
// them rather than one each.

import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const boxGeometries = new Map();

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

/// A box with rounded edges and corners, the width, height and depth of a
/// plain box and centred on its middle: a rounded rectangle the width and
/// height of the box is extruded to its depth, with a bevel that rounds the
/// front and back edges too. Every cart asking for the same box shares the
/// one geometry.
export function roundedBox(w, h, d, r = 0.06) {
  const key = `${w}/${h}/${d}/${r}`;
  const cached = boxGeometries.get(key);
  if (cached) return cached;

  // The bevel widens the outline by its own size and deepens the box by its
  // own thickness, so the rectangle and the extrusion are made smaller by
  // that much and the finished box comes out the size asked for.
  const bevel = Math.max(0.002, Math.min(r * 0.4, d * 0.3, w * 0.15, h * 0.15));
  const bw = Math.max(0.004, w - bevel * 2);
  const bh = Math.max(0.004, h - bevel * 2);
  const depth = Math.max(0.002, d - bevel * 2);
  const corner = Math.max(0.002, Math.min(r - bevel, bw * 0.48, bh * 0.48));

  const x = bw / 2;
  const y = bh / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-x + corner, -y);
  shape.lineTo(x - corner, -y);
  shape.absarc(x - corner, -y + corner, corner, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - corner);
  shape.absarc(x - corner, y - corner, corner, 0, Math.PI / 2, false);
  shape.lineTo(-x + corner, y);
  shape.absarc(-x + corner, y - corner, corner, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -y + corner);
  shape.absarc(-x + corner, -y + corner, corner, Math.PI, Math.PI * 1.5, false);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
    steps: 1
  });
  geometry.translate(0, 0, -depth / 2);
  boxGeometries.set(key, geometry);
  return geometry;
}

/// Whether a material is a plain paint with nothing of its own to keep: no
/// texture, no glow, no glass, and only the front face to draw.
function isPlainPaint(mat) {
  return mat.isMeshStandardMaterial && !mat.map && !mat.transparent
    && mat.opacity === 1 && !mat.vertexColors && mat.side === THREE.FrontSide
    && (!mat.emissive || mat.emissive.getHex() === 0);
}

/// Several pieces merged into a single buffer: each piece is a geometry
/// placed at a position, turned by a rotation and stretched by a scale — or
/// already carrying the matrix that places it (a mesh of a model being
/// merged) — so the small fittings of a cart draw in one call between them.
/// With `vertexColors` each piece carries a colour into the vertices, so
/// pieces of different paints share one buffer. The geometries asked for are
/// left as they are, so a shared rounded box or a cached wheel can be merged
/// again elsewhere.
export function mergeGeometry(pieces, { vertexColors = false } = {}) {
  const positions = [];
  const normals = [];
  const colors = vertexColors ? [] : null;
  const uvs = pieces.every((piece) => piece.geometry.attributes?.uv) ? [] : null;
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  for (const piece of pieces) {
    const source = piece.geometry.index
      ? piece.geometry.toNonIndexed()
      : piece.geometry.clone();
    if (piece.matrix) {
      source.applyMatrix4(piece.matrix);
    } else {
      const [px, py, pz] = piece.position ?? [0, 0, 0];
      const [rx, ry, rz] = piece.rotation ?? [0, 0, 0];
      const [sx, sy, sz] = piece.scale ?? [1, 1, 1];
      position.set(px, py, pz);
      euler.set(rx, ry, rz);
      quaternion.setFromEuler(euler);
      scale.set(sx, sy, sz);
      matrix.compose(position, quaternion, scale);
      source.applyMatrix4(matrix);
    }

    const pos = source.attributes.position;
    const nor = source.attributes.normal;
    const color = piece.color;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (nor) normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      if (colors) {
        if (color) colors.push(color.r, color.g, color.b);
        else colors.push(1, 1, 1);
      }
    }
    if (uvs) {
      const uv = source.attributes.uv;
      for (let i = 0; i < uv.count; i++) uvs.push(uv.getX(i), uv.getY(i));
    }
    source.dispose();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (normals.length === positions.length) {
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  } else {
    geometry.computeVertexNormals();
  }
  if (colors) {
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  if (uvs && uvs.length === (positions.length / 3) * 2) {
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  }
  return geometry;
}

/// One mesh made of several pieces of the same material, merged into a single
/// buffer (see mergeGeometry).
export function mergePieces(parent, mat, pieces) {
  const mesh = new THREE.Mesh(mergeGeometry(pieces), mat);
  parent.add(mesh);
  return mesh;
}

/// The two vertex-coloured paints the merged pieces of every model are drawn
/// with: one matte and one metal. They are shared by every golfer, driver and
/// cart, so the merged pieces of all of them cost two materials between them
/// rather than a new pair for each model built.
const mergedPaints = new Map();
function mergedPaint(metal) {
  const key = metal ? 'metal' : 'matte';
  let mat = mergedPaints.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: metal ? 0.35 : 0.72,
      metalness: metal ? 0.55 : 0
    });
    mergedPaints.set(key, mat);
  }
  return mat;
}

/// Merges the pieces a model is dressed in: the direct meshes of `group`
/// that share a plain paint become one mesh per finish with their colours
/// baked into its vertices, and the pieces of any other material are merged
/// per material, so a cart or a driver drawn from dozens of primitives costs
/// a handful of draw calls rather than one for every piece. Pieces that are
/// in a group of their own — a wheel, a limb, a panel that turns — are left
/// for their own groups to be merged in, and those listed in `skip` are left
/// as they are, for the model to move or hide them.
export function mergeModel(group, { skip = [] } = {}) {
  const kept = new Set(skip);
  const buckets = new Map();
  for (const child of [...group.children]) {
    if (!child.isMesh || child.isInstancedMesh || kept.has(child)) continue;
    const mat = child.material;
    const geometry = child.geometry;
    if (!mat || Array.isArray(mat) || !geometry?.attributes?.position) continue;
    // A metal finish is kept apart from a matte paint, so the hubs and the
    // club's shaft keep their shine when the rest of the model is merged.
    const plain = isPlainPaint(mat);
    const key = plain
      ? `plain:${mat.metalness > 0.15 ? 'metal' : 'matte'}`
      : mat.uuid;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { plain, mat, pieces: [] };
      buckets.set(key, bucket);
    }
    bucket.pieces.push(child);
  }

  for (const bucket of buckets.values()) {
    if (bucket.pieces.length < 2) continue;
    const pieces = bucket.pieces.map((mesh) => {
      mesh.updateMatrix();
      return {
        geometry: mesh.geometry,
        matrix: mesh.matrix,
        color: bucket.plain ? mesh.material.color : undefined
      };
    });
    const geometry = mergeGeometry(pieces, { vertexColors: bucket.plain });
    const metal = bucket.mat.metalness > 0.15;
    const mat = bucket.plain ? mergedPaint(metal) : bucket.mat;
    for (const mesh of bucket.pieces) group.remove(mesh);
    group.add(new THREE.Mesh(geometry, mat));
  }
}

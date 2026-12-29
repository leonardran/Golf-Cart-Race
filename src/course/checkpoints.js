// The checkpoint gates: glowing banners spanning the route, spaced evenly
// around the course. Each gate is a pair of white posts with a lit banner
// across the top and a beam of light the next gate alone shines. The scene
// passes them in order, so a gate further on never counts until the one
// before it has been driven under.

import * as THREE from 'three';
import { material, part, mergePieces } from '../models/parts.js';

export const CHECKPOINT_COUNT = 10;
export const GATE_HALF_WIDTH = 6.5;
const POST_HEIGHT = 5.6;
const BANNER_CENTRE_Y = 4.9;
const BANNER_HEIGHT = 1.3;

/// Places the gates into `root` and returns them in race order. Each gate is
/// { x, z, fx, fz, nx, nz }: its ground point, the direction of travel through
/// it (f) and the direction across it (n). The per-gate materials — the banner
/// and its beam of light — ride along as `mats` (updateCheckpointGlow uses
/// them every frame), and the shared post material as `postMat`, so the time
/// of day can make the gates glow after dark beyond the next-one highlight (in
/// src/environment.js).
export function buildCheckpoints(root, layout) {
  const group = new THREE.Group();
  const postGeometry = new THREE.CylinderGeometry(0.2, 0.2, POST_HEIGHT, 10);
  const bannerGeometry = new THREE.PlaneGeometry(GATE_HALF_WIDTH * 2, BANNER_HEIGHT);
  const postMat = material('#f4f4f4', 0.4);

  const gates = [];
  // The two posts of each gate as circles the cart is pushed out of, so a cart
  // that clips a gate is stopped by it rather than passing through the post
  // (in src/course/collision.js).
  const posts = [];
  // One materials set per gate, so the next gate can be lit while the rest
  // stay quiet green. The banners are kept so the weather's wind can rock
  // them on their poles (updateGateWind below).
  const mats = [];
  const banners = [];
  for (let k = 0; k < CHECKPOINT_COUNT; k++) {
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTexture(),
      roughness: 0.5,
      side: THREE.DoubleSide,
      emissive: '#2e8b40',
      emissiveIntensity: 0.12
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#9dffb0',
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    mats.push({ bannerMat, beamMat });
    // Halfway through each tenth of the loop (of CHECKPOINT_COUNT), so the
    // first gate is not right on the start line.
    const index = Math.floor(((k + 0.5) * layout.count) / CHECKPOINT_COUNT);
    const p = layout.points[index];
    const t = layout.tangents[index];
    const y = layout.heightAt(p.x, p.z);

    gates.push({ x: p.x, z: p.z, fx: t.x, fz: t.z, nx: t.z, nz: -t.x });
    for (const side of [-1, 1]) {
      posts.push({
        x: p.x + t.z * GATE_HALF_WIDTH * side,
        z: p.z - t.x * GATE_HALF_WIDTH * side,
        r: 0.4
      });
    }

    // Local +Z is the direction of travel, turned to face the approach, so
    // the banner's lettering reads correctly as the cart comes in.
    const gate = new THREE.Group();
    gate.position.set(p.x, y, p.z);
    gate.rotation.y = Math.atan2(t.x, t.z) + Math.PI;
    group.add(gate);

    // The gate's pair of posts is one white and merges into a single mesh,
    // so a gate costs a draw call less between them.
    mergePieces(gate, postMat, [
      { geometry: postGeometry, position: [-GATE_HALF_WIDTH, POST_HEIGHT / 2, 0] },
      { geometry: postGeometry, position: [GATE_HALF_WIDTH, POST_HEIGHT / 2, 0] }
    ]);
    banners.push(part(gate, bannerGeometry, bannerMat, [0, BANNER_CENTRE_Y, 0]));

    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 26, 14, 1, true), beamMat);
    beam.position.y = 13;
    beam.visible = false;
    gate.userData.beam = beam;
    gate.add(beam);
  }

  root.add(group);
  gates.Groups = group.children;
  gates.mats = mats;
  gates.banners = banners;
  gates.postMat = postMat;
  gates.posts = posts;
  return gates;
}

/// Rocks every banner on its poles with the weather's wind: a gust rolls and
/// twists the cloth a little, the way a banner strung between two posts
/// catches it, while a calm morning lets them hang straight.
export function updateGateWind(gates, strength, time) {
  if (!gates.banners) return;
  const wind = Math.min(1.5, Math.max(0, strength));
  gates.banners.forEach((banner, i) => {
    const roll = Math.sin(time * 2.5 + i * 1.7) * 0.6 + Math.sin(time * 4.3 + i * 0.9) * 0.4;
    const twist = Math.sin(time * 1.9 + i * 2.3) * 0.7 + Math.sin(time * 3.1 + i * 0.5) * 0.3;
    banner.rotation.z = wind * 0.05 * roll;
    banner.rotation.y = wind * 0.045 * twist;
  });
}

/// Lights and dims the gates from the race state: the next gate pulses gold,
/// ones still to come glow green, and ones behind stay quiet. Called every
/// frame with the elapsed time, so the gold one breathes. `glow` is how dark
/// the race is, 0 at noon and 1 at night: the banners burn brighter in it,
/// so a gate reads from further away after dark.
export function updateCheckpointGlow(gates, passed, time, glow = 0) {
  if (!gates.Groups || !gates.mats) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * 4);
  gates.mats.forEach((entry, i) => {
    const group = gates.Groups[i];
    const beam = group.userData.beam;
    if (i < passed) {
      entry.bannerMat.emissive.set('#17401e');
      entry.bannerMat.emissiveIntensity = 0.05 + glow * 0.08;
      if (beam) beam.visible = false;
    } else if (i === passed) {
      entry.bannerMat.emissive.set('#ff9d00');
      entry.bannerMat.emissiveIntensity = 0.85 + pulse * 0.9 + glow * 1.2;
      if (beam) {
        beam.visible = true;
        beam.material.opacity = 0.14 + pulse * 0.18 + glow * 0.28;
      }
    } else {
      entry.bannerMat.emissive.set('#2e8b40');
      entry.bannerMat.emissiveIntensity = 0.12 + glow * 0.45;
      if (beam) beam.visible = false;
    }
  });
}

/// A red banner with a chequered edge at top and bottom and the word on it.
function bannerTexture() {
  const width = 1024;
  const height = 128;
  const check = 16;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#d62828';
  ctx.fillRect(0, 0, width, height);
  for (let x = 0; x < width; x += check) {
    for (const y of [0, height - check]) {
      ctx.fillStyle = (x / check) % 2 === 0 ? '#ffffff' : '#111111';
      ctx.fillRect(x, y, check, check);
    }
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHECKPOINT', width / 2, height / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

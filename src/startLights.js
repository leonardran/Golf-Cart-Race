// The start gantry: two tall posts over the start line holding a beam, and
// under the beam a row of three lamps. A race is let go by them: the lamps
// light red one after another — three, two and one — each going dark as the
// next comes on, then all three flash green for GO! as the race clock starts.

import * as THREE from 'three';
import { material, part, mergePieces } from './models/parts.js';
import { TRACK_HALF_WIDTH } from './course/layout.js';

export const LAMP_COUNT = 3;

// How the countdown runs, in seconds: the grid is held for `delay` before
// the first lamp, each lamp burns red for its `beat`, and the green GO!
// holds for `go`.
export const LAMP_DELAY = 0.9;
export const LAMP_BEAT = 0.85;
export const LAMP_GO = 1.1;

// The gantry: its posts either side of the cart path, the beam across the
// top, and the lamps hanging under it over the middle of the track.
const POST_X = TRACK_HALF_WIDTH + 2.2; // metres from the path's centre line
const POST_RADIUS = 0.3;
const POST_HEIGHT = 6.8;
const BEAM_Y = 6.4;
// Low enough that the chase camera behind the grid sees the whole gantry and
// all three lamps over the carts, rather than just the tops of the lamps at
// the top edge of the screen.
const LAMP_Y = 5.6;
const LAMP_RADIUS = 0.55;
const LAMP_SPACING = 1.7; // metres between the lamps, across the track

// A lamp's own colours: the dark shell of a lamp waiting its turn, the red of
// its beat, and the green of GO!. A lit lamp keeps a dark coat of its own
// colour and lets the glow carry the light. The renderer's neutral tone mapping
// washes any colour brighter than about 0.76 to white, so the glow of a lit lamp
// is kept under that: a lamp bright enough to clip reads as pale pink and mint
// rather than as the red and the green it is.
const SHELL = '#2b0d0f';
const RED = '#ff0000';
const GREEN = '#00ff1e';
const RED_COAT = '#3a0202';
const GREEN_COAT = '#0a3d16';
const LIT_GLOW = 0.55; // the light of a lamp on its beat, under the wash
const LIT_GLOW_NIGHT = 0.3; // more after dark, so it burns brighter

/// Puts the start gantry into `root` over the start line, which is the first
/// point of the course's path. Returns { group, lamps, posts }: the lamps are
/// the three materials setLamp lights and dims, and the posts are the two
/// circles the cart is pushed out of, as it is out of the gates' posts.
export function buildStartLights(root, layout) {
  const group = new THREE.Group();
  const postMat = material('#f4f4f4', 0.4);
  const beamMat = material('#23272f', 0.6);

  // The start line: the first point of the path, and the way the cart leaves
  // it. Local +Z is that way, so the beam crosses the track and the lamps
  // face the grid lined up behind the line.
  const p = layout.points[0];
  const t = layout.tangents[0];
  const n = layout.normals[0];
  group.position.set(p.x, layout.heightAt(p.x, p.z), p.z);
  group.rotation.y = Math.atan2(t.x, t.z);

  // The gantry's pair of posts is one white and its beam and lamp hangers
  // are one dark: each set is merged into a single mesh, so the gantry
  // costs two draw calls between them rather than six.
  const postGeometry = new THREE.CylinderGeometry(POST_RADIUS * 0.85, POST_RADIUS, POST_HEIGHT, 14);
  mergePieces(group, postMat, [
    { geometry: postGeometry, position: [-POST_X, POST_HEIGHT / 2, 0] },
    { geometry: postGeometry, position: [POST_X, POST_HEIGHT / 2, 0] }
  ]);

  const lampGeometry = new THREE.SphereGeometry(LAMP_RADIUS, 18, 12);
  const hangerLength = BEAM_Y - 0.18 - (LAMP_Y + LAMP_RADIUS);
  const hangerGeometry = new THREE.CylinderGeometry(0.05, 0.05, hangerLength, 8);
  const frame = [{
    geometry: new THREE.BoxGeometry(POST_X * 2 + 0.5, 0.36, 0.5),
    position: [0, BEAM_Y, 0]
  }];
  const lamps = [];
  for (let i = 0; i < LAMP_COUNT; i++) {
    const lampMat = material(SHELL, 0.4, { emissive: '#000000', emissiveIntensity: 0 });
    const x = (i - (LAMP_COUNT - 1) / 2) * LAMP_SPACING;
    part(group, lampGeometry, lampMat, [x, LAMP_Y, 0]);
    frame.push({
      geometry: hangerGeometry,
      position: [x, LAMP_Y + LAMP_RADIUS + hangerLength / 2, 0]
    });
    lamps.push(lampMat);
  }
  mergePieces(group, beamMat, frame);

  const posts = [-1, 1].map((side) => ({
    x: p.x + n.x * side * POST_X,
    z: p.z + n.z * side * POST_X,
    r: POST_RADIUS
  }));

  root.add(group);
  return { group, lamps, posts };
}

/// Lights one start lamp: `state` is 'off' while it waits its turn, 'red'
/// for its beat of the countdown, and 'go' for the green of GO!. `glow` is
/// how dark the race is, 0 at noon and 1 at night: either lit lamp burns a
/// little brighter after dark.
export function setLamp(lampMat, state, glow = 0) {
  if (state === 'red') {
    lampMat.color.set(RED_COAT);
    lampMat.emissive.set(RED);
    lampMat.emissiveIntensity = LIT_GLOW + glow * LIT_GLOW_NIGHT;
  } else if (state === 'go') {
    lampMat.color.set(GREEN_COAT);
    lampMat.emissive.set(GREEN);
    lampMat.emissiveIntensity = LIT_GLOW + glow * LIT_GLOW_NIGHT;
  } else {
    lampMat.color.set(SHELL);
    lampMat.emissive.set('#000000');
    lampMat.emissiveIntensity = 0;
  }
}

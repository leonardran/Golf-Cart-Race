// Boost pads and batteries for the course, plus the speed lines that streak
// past the cart while it is boosted.
//
// Pads are painted flat on the path and throw the cart into a short burst of
// speed; batteries stand off the line beside it and refill the boost meter.
// Heights come from the layout, so both sit on the ground the cart drives on.

import * as THREE from 'three';
import { material, part, mergePieces } from './models/parts.js';

// Which points of the path the pads and the batteries sit near. Batteries take
// a second number: metres to one side of the path, negative along the left as
// the path runs.
const PAD_INDICES = [70, 190, 300, 400, 500];
const BATTERY_SPOTS = [
  [25, 6.2], [130, -6.8], [215, 5.6], [300, -7.2],
  [380, 6.4], [455, -6.2], [540, 5.9]
];
export const PAD_RADIUS = 2.6;   // the cart is on the pad within this many metres
export const BATTERY_PICKUP = 1.5;
export const RESPAWN_TIME = 12;  // seconds before a taken battery comes back

export const PAD_FLASH = 0.5;   // s: the flash a fired pad throws off

/// Pads painted on the path: a blue disc with a white chevron pointing down
/// the racing line. A pad breathes with a glow so it reads from afar, dims
/// while it recharges, and flings a ring of light out across the path as it
/// throws the cart into its burst.
export function createBoostPads(layout) {
  const group = new THREE.Group();
  const pads = [];

  for (const index of PAD_INDICES) {
    const p = layout.points[index];
    const t = layout.tangents[index];

    // One set of materials per pad, so each one breathes on its own, dims
    // while it recharges and flashes as it fires.
    const paint = material('#2f7fc2', 0.85, { emissive: '#2a8cf0', emissiveIntensity: 0 });
    const edge = material('#eef6ff', 0.8, { emissive: '#bfe6ff', emissiveIntensity: 0 });
    const chevron = material('#ffffff', 0.7, { emissive: '#ffffff', emissiveIntensity: 0 });

    const pad = new THREE.Group();
    // The paved path lies a few centimetres above the ground, so the paint
    // goes on top of it.
    pad.position.set(p.x, layout.heightAt(p.x, p.z) + 0.08, p.z);
    pad.rotation.y = Math.atan2(t.x, t.z);

    // The disc's axis is already vertical, so it lies flat as built; the ring
    // starts upright and is tipped onto its back.
    part(pad, new THREE.CylinderGeometry(2.3, 2.3, 0.1, 32), paint, [0, 0.05, 0]);
    part(pad, new THREE.TorusGeometry(2.3, 0.09, 12, 48), edge, [0, 0.06, 0], {
      rotation: [-Math.PI / 2, 0, 0]
    });
    // Two bars in a chevron pointing down the path — the way the cart
    // travels — with the stem's tip poking out through them, so the pad's
    // arrow points the way the racing line runs rather than back against
    // it. The pad is turned to the path's tangent, so the arrow is laid
    // pointing forward along the cart's own +z.
    // The three bars are one white and merge into a single mesh, so the pad's
    // arrow costs one draw call rather than one for each of them.
    mergePieces(pad, chevron, [
      {
        geometry: new THREE.BoxGeometry(0.36, 0.05, 1.3),
        position: [-0.78, 0.14, -0.1],
        rotation: [0, Math.PI + 0.5, 0]
      },
      {
        geometry: new THREE.BoxGeometry(0.36, 0.05, 1.3),
        position: [0.78, 0.14, -0.1],
        rotation: [0, Math.PI - 0.5, 0]
      },
      { geometry: new THREE.BoxGeometry(0.36, 0.05, 0.7), position: [0, 0.14, 0.4] }
    ]);

    // The light a fired pad flings out: a ring that grows across the path
    // and fades as it goes, so the burst is seen as well as felt.
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#a8e2ff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.2, 10, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.16;
    ring.visible = false;
    pad.add(ring);

    group.add(pad);
    pads.push({
      x: p.x,
      z: p.z,
      cooldown: 0,
      flash: 0,
      ready: 1,
      phase: pads.length * 1.3,
      pad,
      paint,
      edge,
      chevron,
      ring,
      ringMat
    });
  }

  let time = 0;
  return {
    group,
    pads,
    update(dt) {
      time += dt;
      for (const pad of pads) {
        // A pad rests a moment after firing, so a lap does not chain bursts.
        pad.cooldown = Math.max(0, pad.cooldown - dt);
        pad.flash = Math.max(0, pad.flash - dt);
        // The light fades out as the pad fires and eases back in as it
        // recharges, so a spent pad reads as spent.
        const lit = pad.cooldown <= 0 ? 1 : 0;
        pad.ready += (lit - pad.ready) * (1 - Math.exp(-dt * 9));

        // The pad breathes, and its breath runs faster while it flashes.
        const beat = 0.5 + 0.5 * Math.sin(time * (3.2 + pad.flash * 6) + pad.phase);
        const glow = pad.ready * (0.55 + 0.45 * beat) + pad.flash * 1.4;
        pad.paint.emissiveIntensity = 0.18 * glow;
        pad.edge.emissiveIntensity = 0.34 * glow;
        pad.chevron.emissiveIntensity = 0.4 * glow;
        pad.pad.scale.setScalar(1 + 0.012 * beat * pad.ready + 0.06 * pad.flash);

        // The flash: a ring growing out across the path and fading as it goes.
        if (pad.flash > 0) {
          const k = 1 - pad.flash / PAD_FLASH;
          pad.ring.visible = true;
          pad.ring.scale.setScalar(1 + k * 1.5);
          pad.ringMat.opacity = (1 - k) * 0.8;
        } else {
          pad.ring.visible = false;
        }
      }
    },
    reset() {
      for (const pad of pads) {
        pad.cooldown = 0;
        pad.flash = 0;
        pad.ready = 1;
        pad.ring.visible = false;
      }
    }
  };
}

/// Batteries standing beside the path, bobbing a little so they read as a
/// pickup. A taken one hides and comes back after RESPAWN_TIME, so the meter
/// can be refilled all race long.
export function createBatteries(layout) {
  const group = new THREE.Group();
  const batteries = [];
  const bodyMat = material('#7cc63c', 0.6);
  const capMat = material('#2a2f1a', 0.8);

  for (const [index, offset] of BATTERY_SPOTS) {
    const p = layout.points[index];
    const n = layout.normals[index];
    let x = p.x + n.x * offset;
    let z = p.z + n.z * offset;
    // Keep clear of the hazards: the other side of the path is as good.
    if (layout.hazards.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 3)) {
      x = p.x - n.x * offset;
      z = p.z - n.z * offset;
    }
    const y = layout.heightAt(x, z);

    const item = new THREE.Group();
    item.position.set(x, y, z);
    part(item, new THREE.CylinderGeometry(0.17, 0.17, 0.46, 14), bodyMat, [0, 0.95, 0]);
    part(item, new THREE.CylinderGeometry(0.07, 0.07, 0.1, 10), capMat, [0, 1.23, 0]);
    group.add(item);

    batteries.push({
      x,
      z,
      home: { x, z },
      y,
      taken: false,
      timer: 0,
      phase: batteries.length * 1.7,
      item
    });
  }

  let time = 0;
  return {
    group,
    batteries,
    update(dt) {
      time += dt;
      for (const battery of batteries) {
        if (battery.taken) {
          battery.timer -= dt;
          if (battery.timer <= 0) {
            battery.taken = false;
            battery.item.visible = true;
          } else {
            battery.item.visible = false;
          }
          continue;
        }
        battery.item.position.y = battery.y + 0.12 * Math.sin(time * 2.5 + battery.phase);
      }
    },
    reset() {
      for (const battery of batteries) {
        battery.taken = false;
        battery.item.visible = true;
      }
    }
  };
}

/// Thin streaks that stream backwards past the cart while it is boosted, drawn
/// as one InstancedMesh of boxes aligned with the direction of travel.
export class SpeedLines {
  constructor(count = 44) {
    this.streaks = [];
    this.dummy = new THREE.Object3D();
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.target = new THREE.Vector3();

    // Plain translucent streaks rather than a glowing overlay: at speed the
    // lines read as motion, and nothing about them lights the scene.
    const mat = new THREE.MeshBasicMaterial({
      color: '#f2f8ff',
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    // The matrices move every frame, so the mesh is never culled away.
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.045, 1), mat, count);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;

    this.group = new THREE.Group();
    this.group.add(this.mesh);
    for (let i = 0; i < count; i++) this.streaks.push(this.spawn(true));
  }

  /// One streak: how far ahead of the cart, how far to one side, how high, and
  /// how long it is.
  spawn(anywhere = false) {
    return {
      ahead: anywhere ? 8 + Math.random() * 40 : 26 + Math.random() * 22,
      side: (Math.random() < 0.5 ? -1 : 1) * (1.3 + Math.random() * 4.2),
      up: 0.5 + Math.random() * 4.2,
      len: 1.4 + Math.random() * 2.6
    };
  }

  /// Streams the lines past the cart while `active`, and hides them when not.
  update(dt, cart, active) {
    this.mesh.visible = active;
    if (!active) return;

    this.forward.set(Math.sin(cart.heading), 0, Math.cos(cart.heading));
    this.right.set(this.forward.z, 0, -this.forward.x);
    const speed = Math.max(0, cart.speed);

    for (let i = 0; i < this.streaks.length; i++) {
      const streak = this.streaks[i];
      streak.ahead -= speed * 1.1 * dt;
      if (streak.ahead < -8) Object.assign(streak, this.spawn());

      this.dummy.position.set(
        cart.x + this.right.x * streak.side + this.forward.x * streak.ahead,
        cart.y + streak.up,
        cart.z + this.right.z * streak.side + this.forward.z * streak.ahead
      );
      this.target.copy(this.dummy.position).add(this.forward);
      this.dummy.lookAt(this.target);
      this.dummy.scale.set(1, 1, streak.len);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
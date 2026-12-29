// The cart's springs: the body rides on a sprung group of its own over the
// wheels, so the wheels stay planted on the ground while the body heaves,
// pitches and rolls on its springs about a roll centre just above the axles.
//
// The cart's parts are built in the cart's own space, from the ground up.
// `parts` is the group they go in — the body's own, held so that it turns
// about the roll centre while a part at y = 0 still sits on the ground.

import * as THREE from 'three';

// The roll centre: the line the body rolls and pitches about, at the height
// a cart's springs carry it over the axles.
export const ROLL_CENTRE = 0.34;

/// Builds the cart's sprung frame: `group` is the whole cart, `wheels` the
/// group its wheel pivots go in — held on the ground — and `parts` the
/// group its body goes in, which `setSuspension` moves on its springs.
export function createSprings() {
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';

  // The wheels: planted on the ground, steering and rolling there.
  const wheels = new THREE.Group();
  group.add(wheels);

  // The sprung body: it swings about the roll centre, and its parts are
  // held back down at the cart's own floor, so they are built in the
  // cart's space whatever the roll centre is.
  const body = new THREE.Group();
  body.position.y = ROLL_CENTRE;
  group.add(body);
  const parts = new THREE.Group();
  parts.position.y = -ROLL_CENTRE;
  body.add(parts);

  return {
    group,
    wheels,
    body,
    parts,
    /// Sets the body on its springs over the wheels: `heave` in metres up
    /// from rest, and `roll` and `pitch` in radians about the roll centre.
    /// The wheels are left exactly where they are on the ground.
    setSuspension(heave, roll, pitch) {
      body.position.y = ROLL_CENTRE + heave;
      body.rotation.z = roll;
      body.rotation.x = pitch;
    }
  };
}

// The camera views the player can cycle through: V, or the camera button over
// the course, steps to the next one. A chase view is how far behind the cart
// the camera sits, how high above it, how far ahead it looks, how high that
// point is, and a wider lens for the high view; all three follow behind the
// cart, and the ground check in src/scenes/PlayScene.js lifts the camera out
// of the hills under it, so none of them takes the cart out of frame or clips
// into the ground. The first-person view has no chase: its eye rides in the
// driver's seat, on the cart's own frame, looking ahead down the course, and
// the driver is hidden from it. The view picked is remembered between
// sessions.

const STORAGE_KEY = 'golf-cart-race/camera-view';

export const CAMERA_VIEWS = [
  {
    key: 'chase',
    name: 'Chase',
    back: 7.5, // metres behind the cart
    up: 3.4, // metres above its wheels
    ahead: 4, // metres ahead of it the camera looks at
    look: 1.4, // metres the point it looks at is above its wheels
    fov: 0 // extra degrees of lens over the scene's own field of view
  },
  {
    key: 'close',
    name: 'Close',
    back: 4.6, // just behind the cart, still clear of its tailgate
    up: 2.4,
    ahead: 3,
    look: 1.25,
    fov: 0
  },
  {
    key: 'high',
    name: 'High',
    back: 12, // high over the cart and looking further up the course
    up: 6.5,
    ahead: 9,
    look: 1.0,
    fov: 8
  },
  {
    key: 'first',
    name: 'First person',
    firstPerson: true, // the eye rides on the cart's frame, not behind it
    side: -0.25, // metres left of the cart's centre line: the driver's seat
    back: -0.05, // the eye sits just ahead of the cart's centre, behind its wheel
    up: 1.5, // metres its eyes are above its wheels
    ahead: 9, // metres ahead down the course the eye looks
    look: 1.15, // metres that point is above the wheels: a touch down the course
    fov: 6 // a wider lens, so the course ahead fills the picture
  }
];

/// The view the player last picked, or the standard chase on a first race.
export function loadCameraView() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const index = CAMERA_VIEWS.findIndex((view) => view.key === saved);
    if (index >= 0) return index;
  } catch {
    // No store: the standard chase, which is better than no camera at all.
  }
  return 0;
}

/// Remembers a view between sessions.
export function saveCameraView(index) {
  try {
    window.localStorage.setItem(STORAGE_KEY, CAMERA_VIEWS[index].key);
  } catch {
    // The choice simply is not remembered next time.
  }
}

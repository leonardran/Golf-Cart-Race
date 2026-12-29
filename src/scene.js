// The unit of structure, and the scene manager that runs one at a time.
//
// Three.js has no scene lifecycle of its own — it gives you a scene graph and
// a render call, and nothing that says when to build, update or tear down. This
// is that missing piece, kept deliberately small.

import * as THREE from 'three';

/// One screen of the game: a menu, a level, a game-over card.
///
/// Subclass it in src/scenes/ and override what you need. `this.root` is a
/// THREE.Scene — add your objects to it and the manager renders it for you.
export class Scene {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Scene();
  }

  /// Build the world. Called once, before the first frame.
  create() {}

  /// Advance the game. `dt` is seconds since the last frame, already capped.
  update(dt) {}

  /// The panel changed size. The camera has already been updated.
  resize(width, height) {}

  /// Release anything create() allocated outside the scene graph — timers,
  /// listeners, HUD elements. Geometries, materials and textures inside
  /// `this.root` are disposed for you.
  dispose() {}
}

/// Owns the renderer, the camera and the frame loop, and runs one Scene.
// The resolution the picture is drawn at follows the frame rate: it starts at
// the device's own pixel ratio, up to 2×, and steps down a quarter when the
// frames keep running long, so a slow device trades sharpness for a steady
// picture rather than stuttering. A screen with headroom for it — a fast phone
// or a 120 Hz display — steps back up to the device's own. The window a rate
// is measured over is long enough to tell a slow device from a single long
// frame (the page waking, a scene building), so no one hitch drops it.
const RATIO_CAP = 2;
const RATIO_STEP = 0.25;
const RATIO_WINDOW = 1.2; // s the frames are averaged over
const RATIO_SLOW = 0.0195; // s a frame may take on average before it drops
const RATIO_FAST = 0.014; // s a frame may take on average before it climbs
const RATIO_HITCH = 0.09; // s a frame longer than this is a hitch, not a rate

export class SceneManager {
  constructor(renderer, camera, stage) {
    this.renderer = renderer;
    this.camera = camera;
    this.stage = stage;
    this.clock = new THREE.Clock();
    this.scene = null;
    this.pixelRatioCap = Math.min(window.devicePixelRatio || 1, RATIO_CAP);
    this.pixelRatio = this.pixelRatioCap;
    this.ratioTime = 0;
    this.ratioFrames = 0;

    // The panel can be any shape, a phone's or a wide window's, and can change
    // while the game runs, so the canvas follows the element rather than the
    // window.
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(stage);
  }

  /// Replaces the running scene. Pass the class, not an instance.
  start(SceneClass, ...args) {
    if (this.scene) {
      this.scene.dispose();
      disposeSceneGraph(this.scene.root);
    }
    // A fresh scene starts at the screen's full resolution and is measured
    // afresh, so the hitches of building it are not held against the race.
    this.pixelRatio = this.pixelRatioCap;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.ratioTime = 0;
    this.ratioFrames = 0;
    this.scene = new SceneClass(this, ...args);
    this.scene.create();
    this.resize();
    return this.scene;
  }

  resize() {
    const width = this.stage.clientWidth;
    const height = this.stage.clientHeight;
    if (width === 0 || height === 0) return;

    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Without this the new aspect never reaches the projection matrix and the
    // picture stays stretched.
    this.camera.updateProjectionMatrix();
    if (this.scene) this.scene.resize(width, height);
  }

  run() {
    // setAnimationLoop rather than requestAnimationFrame: it pauses when the
    // page is hidden, which rAF does not reliably do in a web view.
    this.renderer.setAnimationLoop(() => {
      // Capped because a backgrounded tab returns one enormous delta, and
      // anything integrating against it teleports through the world.
      const dt = Math.min(this.clock.getDelta(), 0.1);
      if (this.scene) {
        this.scene.update(dt);
        this.renderer.render(this.scene.root, this.camera);
        this.settleResolution(dt);
      }
    });
  }

  /// Settles the resolution the picture is drawn at on the panel: frames that
  /// take too long, averaged over a window, step the pixel ratio down a
  /// quarter, and a screen with headroom steps it back up to the device's own.
  settleResolution(dt) {
    // The page waking or the first frame of a scene gives one long frame: it
    // is not a rate, so the window starts again from the frame after it.
    if (dt >= RATIO_HITCH) {
      this.ratioTime = 0;
      this.ratioFrames = 0;
      return;
    }
    this.ratioTime += dt;
    this.ratioFrames += 1;
    if (this.ratioTime < RATIO_WINDOW) return;
    const average = this.ratioTime / this.ratioFrames;
    this.ratioTime = 0;
    this.ratioFrames = 0;
    let next = this.pixelRatio;
    if (average > RATIO_SLOW && next > 1) {
      next = Math.max(1, next - RATIO_STEP);
    } else if (average < RATIO_FAST && next < this.pixelRatioCap) {
      next = Math.min(this.pixelRatioCap, next + RATIO_STEP);
    }
    if (next === this.pixelRatio) return;
    this.pixelRatio = next;
    this.renderer.setPixelRatio(next);
  }
}

/// Frees the GPU memory behind a scene graph.
///
/// Removing a mesh from a scene does not release its geometry or its material —
/// those live on until disposed, and a game that restarts a few times without
/// this will run the device out of memory.
export function disposeSceneGraph(root) {
  root.traverse((object) => {
    if (object.geometry) object.geometry.dispose();

    const materials = Array.isArray(object.material)
      ? object.material
      : object.material ? [object.material] : [];

    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value && value.isTexture) value.dispose();
      }
      material.dispose();
    }
  });
  root.clear();
}

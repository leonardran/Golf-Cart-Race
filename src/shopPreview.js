// The live previews on the clubhouse's cards: one small renderer draws each
// one in turn — the cart in its paint on its shadow, the driver's cap
// turning on its brim — and every frame the drawing is copied into the
// card's own canvas. One renderer and one WebGL context serve them all, and
// the shop lets them go when it closes.
//
// The project ships no image files, so a preview is the model itself: the
// same cart src/models/golfCart.js builds for the course, turned slowly, so
// a card shows exactly what the cart, or the cap, looks like once bought.

import * as THREE from 'three';

const WIDTH = 300; // the drawing's own pixels, in a 16:9 frame
const HEIGHT = 169;

export class ShopPreview {
  constructor() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.tiles = [];
    // The canvas every tile is drawn into, never put on the page itself:
    // each drawing is copied out of it as soon as it is made.
    this.canvas = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(WIDTH, HEIGHT, false);
    this.renderer.setClearColor(0x000000, 0);
  }

  /// Adds one preview: `model` is turned about its own upright axis at
  /// `spin` radians a second, seen through `camera`, and drawn into the
  /// card's `target` canvas.
  add(target, { model, camera, spin = 0.8 }) {
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 1.25));
    const sun = new THREE.DirectionalLight(0xfff3d6, 2.1);
    sun.position.set(3, 6, 5);
    scene.add(sun);
    scene.add(model);

    target.width = Math.round(WIDTH * this.dpr);
    target.height = Math.round(HEIGHT * this.dpr);
    this.tiles.push({ scene, camera, model, spin, angle: 0, target, ctx: target.getContext('2d') });
    this.update(0);
  }

  /// Turns every preview on screen a step on, renders it and copies it into
  /// its card. The copy is made straight after the render, while the drawing
  /// still holds the picture, and before the next tile is drawn over it. A
  /// tile scrolled out of sight waits for its turn, so a shelf of detailed
  /// carts only draws the few cards in view on a phone.
  update(dt) {
    const pageWidth = window.innerWidth;
    const pageHeight = window.innerHeight;
    for (const tile of this.tiles) {
      if (!tile.target.isConnected) continue;
      const rect = tile.target.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > pageHeight || rect.right < 0 || rect.left > pageWidth) {
        continue;
      }
      tile.angle += dt * tile.spin;
      tile.model.rotation.y = tile.angle;
      this.renderer.setViewport(0, 0, WIDTH, HEIGHT);
      this.renderer.render(tile.scene, tile.camera);
      const ctx = tile.ctx;
      ctx.clearRect(0, 0, tile.target.width, tile.target.height);
      ctx.drawImage(this.canvas, 0, 0, tile.target.width, tile.target.height);
    }
  }

  /// Lets the renderer and its WebGL context go: the shop is closed, and
  /// the context goes back to the device rather than lying about.
  dispose() {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.tiles = [];
  }
}

/// The camera a preview looks through: a 16:9 lens set back from the model
/// toward its front corner and raised, so it sees the front, a side and the
/// top of the model at once.
export function previewCamera({ fov, distance, height, aim }) {
  const camera = new THREE.PerspectiveCamera(fov, WIDTH / HEIGHT, 0.1, 60);
  camera.position.set(distance * 0.56, height, distance * 0.8);
  camera.lookAt(0, aim, 0);
  return camera;
}

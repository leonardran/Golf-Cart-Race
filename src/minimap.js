// The corner minimap: the whole course at a glance, the player's cart as an
// arrow, the next checkpoint gate lit up and the rivals as coloured dots. A
// tap or the M key blows it up for a few seconds, and on a very small panel the
// little map stays out of the way until then — but a minimap enlarged from a
// tiny panel is still tappable there, because M has no touch equivalent and a
// map it cannot open is one no player can use.
//
// The scene is read every frame, not captured: `state` ({ x, z, heading }) is
// the player's cart, `gates` an array of { x, z, nx, nz } as built by
// course/checkpoints.js with `passed` the number already crossed, and
// `rivals` an array of { x, z, color } — read with item.x/item.z too, so a
// rival carrying its own position keeps working. A scene that has no rivals
// yet simply draws none.

import { TRACK_HALF_WIDTH } from './course/layout.js';
import { GATE_HALF_WIDTH } from './course/checkpoints.js';
import { haptic } from './haptics.js';

const NORMAL_SIZE = 132; // css pixels of the corner map
const ENLARGED_SIZE = 300; // css pixels when enlarged
const ENLARGE_SECONDS = 2.6; // how long the big map stays up
const TINY_PANEL = 380; // min(width, height) below which the map hides
const DRAW_INTERVAL = 1 / 30; // s between redraws: thirty frames a second is smooth at this size
const MAP_EDGE = 8; // css pixels of margin inside the map
const WORLD_PAD = 12; // metres of margin between the course and the map edge
// What the hazards are painted in: a pond's blue, a bunker's sand and a
// green's light turf. The course picker's map paints them the same way.
export const HAZARD_COLORS = { pond: '#2b8fd1', bunker: '#e8cc8a', green: '#7fd05c' };

// What the shortcut and the slalom's cones are painted in: the map's own
// paper ink, so they read as part of the course rather than as hazards —
// an earthier ink for the shortcut's trail, the paper's own for the cones,
// which take the map's gold while the run is being threaded.
const PAPER_INK = 'rgba(240, 234, 210, 0.9)';
const EARTH_INK = 'rgba(196, 170, 118, 0.95)';
const GOLD_INK = '#ffcf3d';
const CONE_MARK = 3.2; // css pixels a cone mark reaches from its middle

export class Minimap {
  constructor(layout, scene) {
    // Kept as `course`, never as `layout`: a property named `layout` would
    // hide the layout(width, height) method below, and the first call to it
    // would throw and stop the frame loop.
    this.course = layout;
    // The scene is read every frame, not captured, so a restart that replaces
    // its state object is picked up straight away.
    this.scene = scene;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.size = NORMAL_SIZE;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.enlarged = false;
    this.enlargeTimer = 0;
    this.elapsed = 0;
    this.drawTimer = 0;
    this.hidden = false;

    // The course never changes, so it is drawn once into this and blitted.
    this.static = document.createElement('canvas');
    this.staticSize = -1;
    this._point = { x: 0, y: 0 };
    this._pointB = { x: 0, y: 0 };

    this.root = document.createElement('div');
    this.root.title = 'Course map — tap or press M to enlarge';
    this.root.setAttribute('aria-label', 'Course map. Tap or press M to enlarge.');
    this.root.setAttribute('role', 'button');
    this.root.setAttribute('tabindex', '-1');
    Object.assign(this.root.style, {
      position: 'absolute',
      top: 'calc(env(safe-area-inset-top) + 88px)',
      right: 'calc(env(safe-area-inset-right) + 16px)',
      width: `${NORMAL_SIZE}px`,
      height: `${NORMAL_SIZE}px`,
      borderRadius: '14px',
      border: '2px solid rgba(255, 255, 255, 0.28)',
      background: 'rgba(13, 22, 14, 0.55)',
      boxShadow: '0 4px 14px rgba(0, 0, 0, 0.28)',
      overflow: 'hidden',
      touchAction: 'none',
      cursor: 'pointer',
      display: 'none'
    });

    this.canvas = document.createElement('canvas');
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.ctx = this.canvas.getContext('2d');
    this.root.appendChild(this.canvas);
    document.getElementById('hud').appendChild(this.root);

    // Captured, so a finger that slides off the map still counts as a tap.
    // A small map that is hidden on a tiny panel gets no pointer events at
    // all, so this is only the way in on a panel big enough to show it; the
    // key below is the way in everywhere, and PlayScene's button is the way
    // in by touch.
    this.onPointerDown = (event) => {
      if (this.hidden) return;
      event.preventDefault();
      this.root.setPointerCapture(event.pointerId);
      this.toggle();
    };
    this.onKeyDown = (event) => {
      if (event.code !== 'KeyM' || event.repeat) return;
      event.preventDefault();
      this.toggle();
    };

    this.root.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('keydown', this.onKeyDown);

    this.fitCourse();
    this.layout(this.width, this.height);
  }

  /// The world rectangle the map covers, from the path and its hazards.
  fitCourse() {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of this.course.points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    for (const hazard of this.course.hazards) {
      minX = Math.min(minX, hazard.x - hazard.r);
      maxX = Math.max(maxX, hazard.x + hazard.r);
      minZ = Math.min(minZ, hazard.z - hazard.r);
      maxZ = Math.max(maxZ, hazard.z + hazard.r);
    }
    // The shortcut's trail, so its dirt is never left off the edge of the map.
    const shortcut = this.scene.shortcut;
    if (shortcut) {
      for (const p of [shortcut.from, shortcut.to, ...shortcut.centre]) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z);
        maxZ = Math.max(maxZ, p.z);
      }
    }
    this.bounds = {
      x: minX - WORLD_PAD,
      z: minZ - WORLD_PAD,
      w: maxX - minX + WORLD_PAD * 2,
      h: maxZ - minZ + WORLD_PAD * 2
    };
  }

  /// World metres to map pixels, written into `out` to avoid per-call garbage.
  toMapInto(x, z, out) {
    out.x = MAP_EDGE + this.offsetX + (x - this.bounds.x) * this.scale;
    out.y = MAP_EDGE + this.offsetY + (z - this.bounds.z) * this.scale;
  }

  /// The panel changed size, or the map was enlarged or shrunk. Growth is
  /// anchored at the top-right corner inside the safe area, so the map stays
  /// where the thumb expects it; on a narrow panel the enlarged map is pulled
  /// back from the left edge to keep it fully on screen and tappable.
  layout(width, height) {
    this.width = width;
    this.height = height;
    const want = this.enlarged
      ? Math.max(NORMAL_SIZE, Math.min(ENLARGED_SIZE, Math.min(width, height) * 0.5))
      : NORMAL_SIZE;
    // Never wider than the panel less its safe margins, so an enlarged map
    // cannot run under the left edge on a small screen. The corner anchor
    // (top/right in the style above) keeps the rest of the placement exact.
    this.size = Math.min(want, Math.max(NORMAL_SIZE, width - 32));
    // On a tiny panel the little map stays off screen; M or PlayScene's map
    // button still brings the big one up, and it stays tappable while up.
    const shown = Math.min(width, height) >= TINY_PANEL || this.enlarged;
    this.hidden = !shown;

    this.root.style.display = shown ? 'block' : 'none';
    this.root.style.width = `${this.size}px`;
    this.root.style.height = `${this.size}px`;
    this.root.style.borderColor = this.enlarged
      ? 'rgba(255, 207, 61, 0.85)'
      : 'rgba(255, 255, 255, 0.28)';

    const available = this.size - MAP_EDGE * 2;
    this.scale = Math.min(available / this.bounds.w, available / this.bounds.h);
    this.offsetX = (available - this.bounds.w * this.scale) / 2;
    this.offsetY = (available - this.bounds.h * this.scale) / 2;

    const backing = Math.round(this.size * this.dpr);
    if (this.canvas.width !== backing) {
      this.canvas.width = backing;
      this.canvas.height = backing;
    }
    if (this.staticSize !== this.size) this.renderCourse();
  }

  update(dt) {
    this.elapsed += dt;
    if (this.enlargeTimer > 0) {
      this.enlargeTimer -= dt;
      if (this.enlargeTimer <= 0) this.setEnlarged(false);
    }
    if (this.hidden) return;
    // The map is redrawn at thirty frames a second rather than every frame:
    // the cart's arrow and the gates' pulse read the same at that pace, and
    // the canvas is spared the work of a second clear between them.
    this.drawTimer += dt;
    if (this.drawTimer < DRAW_INTERVAL) return;
    this.drawTimer = 0;
    this.draw();
  }

  toggle() {
    this.setEnlarged(!this.enlarged);
    haptic('tick');
  }

  setEnlarged(on) {
    this.enlarged = on;
    this.enlargeTimer = on ? ENLARGE_SECONDS : 0;
    // It stays under the thumb until the timer runs out — resizing the panel
    // mid-enlarge keeps it big and tappable, which is the whole point of
    // enlarging briefly on the small screens that hide it.
    this.root.setAttribute('aria-expanded', String(on));
    this.root.setAttribute(
      'aria-label',
      on ? 'Course map, enlarged. Tap or press M to shrink it.'
        : 'Course map. Tap or press M to enlarge.'
    );
    this.layout(this.width, this.height);
  }

  /// The course layer: hazards and the cart path, drawn once per size.
  renderCourse() {
    const size = this.size;
    const canvas = this.static;
    canvas.width = Math.round(size * this.dpr);
    canvas.height = Math.round(size * this.dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // Hazards, in the colours the course gives them.
    for (const hazard of this.course.hazards) {
      this.toMapInto(hazard.x, hazard.z, this._point);
      ctx.beginPath();
      ctx.arc(this._point.x, this._point.y, hazard.r * this.scale, 0, Math.PI * 2);
      ctx.fillStyle = HAZARD_COLORS[hazard.type] ?? 'transparent';
      ctx.fill();
    }

    // The cart path as a ribbon with a dashed centre line, like a road.
    const points = this.course.points;
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      this.toMapInto(points[i].x, points[i].z, this._point);
      if (i === 0) ctx.moveTo(this._point.x, this._point.y);
      else ctx.lineTo(this._point.x, this._point.y);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(240, 234, 210, 0.9)';
    ctx.lineWidth = Math.max(2.5, TRACK_HALF_WIDTH * 2 * this.scale);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70, 62, 40, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // The shortcut: a narrow dashed trail of earth between the two gates it
    // runs between, in the map's own ink so the dirt reads apart from the
    // road and is there to be seen before the cart comes to it.
    const shortcut = this.scene.shortcut;
    if (shortcut) {
      ctx.beginPath();
      this.toMapInto(shortcut.from.x, shortcut.from.z, this._point);
      ctx.moveTo(this._point.x, this._point.y);
      for (const p of shortcut.centre) {
        this.toMapInto(p.x, p.z, this._point);
        ctx.lineTo(this._point.x, this._point.y);
      }
      this.toMapInto(shortcut.to.x, shortcut.to.z, this._point);
      ctx.lineTo(this._point.x, this._point.y);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = EARTH_INK;
      ctx.lineWidth = Math.max(1.6, shortcut.halfWidth * 2 * this.scale);
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    this.staticSize = size;
  }

  draw() {
    const ctx = this.ctx;
    const size = this.size;
    const scene = this.scene;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(this.static, 0, 0, size, size);

    // The slalom's cone marks: a small mark either side of the path where
    // each cone still stands, in the map's paper ink, turning gold while the
    // run is being threaded as the next gate does.
    const slalom = scene.slalom;
    if (slalom && Array.isArray(slalom.cones) && slalom.cones.length > 0) {
      ctx.fillStyle = slalom.threading ? GOLD_INK : PAPER_INK;
      ctx.strokeStyle = 'rgba(24, 28, 20, 0.8)';
      ctx.lineWidth = 1;
      for (const cone of slalom.cones) {
        if (!cone.standing) continue;
        this.toMapInto(cone.x, cone.z, this._point);
        ctx.beginPath();
        ctx.moveTo(this._point.x, this._point.y - CONE_MARK);
        ctx.lineTo(this._point.x + CONE_MARK * 0.85, this._point.y + CONE_MARK * 0.8);
        ctx.lineTo(this._point.x - CONE_MARK * 0.85, this._point.y + CONE_MARK * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Checkpoint gates as spans across the path, the next one in gold.
    const gates = scene.gates;
    if (Array.isArray(gates) && gates.length > 0) {
      const passed = scene.passed ?? 0;
      for (let i = 0; i < gates.length; i++) {
        const gate = gates[i];
        this.toMapInto(gate.x - gate.nx * GATE_HALF_WIDTH, gate.z - gate.nz * GATE_HALF_WIDTH, this._point);
        this.toMapInto(gate.x + gate.nx * GATE_HALF_WIDTH, gate.z + gate.nz * GATE_HALF_WIDTH, this._pointB);
        const next = i === passed;
        ctx.beginPath();
        ctx.moveTo(this._point.x, this._point.y);
        ctx.lineTo(this._pointB.x, this._pointB.y);
        ctx.lineCap = 'round';
        if (i < passed) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.lineWidth = 2;
        } else if (next) {
          ctx.strokeStyle = '#ffcf3d';
          ctx.lineWidth = 3.5;
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.lineWidth = 2;
        }
        ctx.stroke();
        if (next) {
          const pulse = (Math.sin(this.elapsed * 5) + 1) / 2;
          this.toMapInto(gate.x, gate.z, this._point);
          ctx.beginPath();
          ctx.arc(this._point.x, this._point.y, 4 + pulse * 4, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 207, 61, ${0.25 + pulse * 0.45})`;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }

    // Rivals as coloured dots. A rival may carry its systems flat (x, z) or
    // nested (item.x/item.z as its render group sits); both are read, so the
    // rivals feature plugs in here without touching the map.
    const rivals = scene.rivals;
    if (Array.isArray(rivals)) {
      for (const rival of rivals) {
        const x = rival.x ?? rival.item?.position?.x;
        const z = rival.z ?? rival.item?.position?.z;
        if (typeof x !== 'number' || typeof z !== 'number') continue;
        this.toMapInto(x, z, this._point);
        ctx.beginPath();
        ctx.arc(this._point.x, this._point.y, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = rival.color ?? rival.skin?.paint ?? '#ffffff';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(12, 14, 10, 0.75)';
        ctx.stroke();
      }
    }

    // The player's cart as an arrow, turned to its heading. A cart that strays
    // off the course keeps its arrow on the map, pinned to the edge it left by,
    // rather than slipping out of the corner out of sight.
    const player = scene.state;
    if (!player) return;
    this.toMapInto(player.x, player.z, this._point);
    const low = MAP_EDGE + 3;
    const high = size - MAP_EDGE - 3;
    this._point.x = Math.min(high, Math.max(low, this._point.x));
    this._point.y = Math.min(high, Math.max(low, this._point.y));
    // The map runs x right and z down, so an arrow drawn pointing north turns
    // by atan2(forward.x, -forward.z) in world metres.
    const angle = Math.atan2(Math.sin(player.heading), -Math.cos(player.heading));
    ctx.save();
    ctx.translate(this._point.x, this._point.y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(5, 5.5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5, 5.5);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(24, 28, 20, 0.9)';
    ctx.stroke();
    ctx.restore();
  }

  dispose() {
    this.root.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('keydown', this.onKeyDown);
    this.root.remove();
  }
}
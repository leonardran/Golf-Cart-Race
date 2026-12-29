// The course screen: every course in src/course/layout.js on a card of its
// own, opened from the start screen, so the course a race runs on is chosen
// on a screen made for it. Each card shows the whole track as a small map —
// its path, hazards and gates — so a course is picked for the shape of its
// track rather than by its name alone.

import { courseList, createLayout, TRACK_HALF_WIDTH } from './course/layout.js';
import { CHECKPOINT_COUNT, GATE_HALF_WIDTH } from './course/checkpoints.js';
import { HAZARD_COLORS } from './minimap.js';
import { ChoiceScreen } from './choiceScreen.js';
import { formatTime, loadRecords } from './records.js';

// The map on a course card: its backing pixels, in the 8 by 5 shape the card
// shows it at, and the margin kept clear round the whole course.
const MAP_W = 360;
const MAP_H = 225;
const MAP_PAD = 12;

export class CoursePicker {
  constructor({ onPick, onNext, onBack }) {
    this.onPick = onPick;
    this.onNext = onNext;
    this.cards = new Map();
    this.courses = courseList();
    this.current = 0;

    this.screen = new ChoiceScreen({
      title: 'Choose a course',
      hint: 'Tap a course to race on it and go on',
      onBack
    });

    for (let i = 0; i < this.courses.length; i++) {
      this.screen.grid.appendChild(this.card(i));
    }
  }

  card(index) {
    const course = this.courses[index];
    // The course's own record: its best time on this device, or that it has
    // none yet, so each course's best reads on its card before it is picked.
    const best = loadRecords(index).bestTime;
    const record = best === null ? 'no best yet' : `best ${formatTime(best)}`;
    const button = document.createElement('button');
    button.className = 'choice-card' + (course.practice ? ' is-practice' : '');
    button.type = 'button';
    button.setAttribute('aria-label', `${course.name}, ${course.blurb}, ${record}`);

    // The map is the whole track at a glance — its path, its hazards, its
    // gates and the start line — in the course's own greens, so the shape
    // of the track reads before the course is picked.
    const map = this.courseMap(index, course);

    const name = document.createElement('span');
    name.className = 'choice-card-name';
    name.textContent = course.name;
    // The practice ground's card says so beside its name: it is the course
    // that holds every feature, to practise on rather than to race.
    if (course.practice) {
      const tag = document.createElement('span');
      tag.className = 'choice-card-practice';
      tag.textContent = 'Practice';
      tag.setAttribute('aria-hidden', 'true');
      name.appendChild(tag);
    }

    const kind = document.createElement('span');
    kind.className = 'choice-card-kind';
    kind.textContent = course.blurb;

    const bestLine = document.createElement('span');
    bestLine.className = 'choice-card-best' + (best === null ? ' is-empty' : '');
    bestLine.textContent = best === null ? 'No best yet' : `Best  ${formatTime(best)}`;

    button.append(map, name, kind, bestLine);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.pick(index);
    });

    this.cards.set(index, button);
    return button;
  }

  /// A small map of the whole course on its card, drawn as the corner map
  /// draws it: the hazards in their own colours and the cart path as a cream
  /// ribbon with a dashed centre line, the gates across it and the start line
  /// with a gold arrow showing the way the race runs. The whole course is
  /// fitted into the card, so every corner of the track is seen.
  courseMap(index, course) {
    const layout = createLayout(index);
    const canvas = document.createElement('canvas');
    canvas.className = 'choice-card-map';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = MAP_W;
    canvas.height = MAP_H;
    const ctx = canvas.getContext('2d');

    // The bounds of the whole course: its path and every hazard beside it.
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of layout.points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    for (const hazard of layout.hazards) {
      minX = Math.min(minX, hazard.x - hazard.r);
      maxX = Math.max(maxX, hazard.x + hazard.r);
      minZ = Math.min(minZ, hazard.z - hazard.r);
      maxZ = Math.max(maxZ, hazard.z + hazard.r);
    }
    const scale = Math.min(
      (MAP_W - MAP_PAD * 2) / (maxX - minX),
      (MAP_H - MAP_PAD * 2) / (maxZ - minZ)
    );
    const offsetX = (MAP_W - (maxX - minX) * scale) / 2;
    const offsetY = (MAP_H - (maxZ - minZ) * scale) / 2;
    const mapX = (x) => offsetX + (x - minX) * scale;
    const mapY = (z) => offsetY + (z - minZ) * scale;

    // The turf in the course's own greens, lighter at the middle, so the
    // map reads as the course seen whole from above.
    const turf = ctx.createRadialGradient(
      MAP_W / 2, MAP_H / 2, 0,
      MAP_W / 2, MAP_H / 2, Math.max(MAP_W, MAP_H) / 2
    );
    turf.addColorStop(0, course.fairway);
    turf.addColorStop(1, course.ground);
    ctx.fillStyle = turf;
    ctx.fillRect(0, 0, MAP_W, MAP_H);

    // The hazards, in the colours the corner map paints them.
    for (const hazard of layout.hazards) {
      ctx.beginPath();
      ctx.arc(mapX(hazard.x), mapY(hazard.z), hazard.r * scale, 0, Math.PI * 2);
      ctx.fillStyle = HAZARD_COLORS[hazard.type] ?? 'transparent';
      ctx.fill();
    }

    // The cart path as a ribbon with a dashed centre line, like a road.
    const points = layout.points;
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const x = mapX(points[i].x);
      const y = mapY(points[i].z);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(240, 234, 210, 0.95)';
    ctx.lineWidth = Math.max(5, TRACK_HALF_WIDTH * 2 * scale);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70, 62, 40, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // The gates across the path, where the race's gates span it.
    for (let k = 0; k < CHECKPOINT_COUNT; k++) {
      const i = Math.floor(((k + 0.5) * layout.count) / CHECKPOINT_COUNT);
      const p = points[i];
      const n = layout.normals[i];
      ctx.beginPath();
      ctx.moveTo(mapX(p.x - n.x * GATE_HALF_WIDTH), mapY(p.z - n.z * GATE_HALF_WIDTH));
      ctx.lineTo(mapX(p.x + n.x * GATE_HALF_WIDTH), mapY(p.z + n.z * GATE_HALF_WIDTH));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // The start line across the path, and a gold arrow just ahead of it
    // pointing the way the race runs.
    const p0 = points[0];
    const n0 = layout.normals[0];
    ctx.beginPath();
    ctx.moveTo(mapX(p0.x - n0.x * TRACK_HALF_WIDTH), mapY(p0.z - n0.z * TRACK_HALF_WIDTH));
    ctx.lineTo(mapX(p0.x + n0.x * TRACK_HALF_WIDTH), mapY(p0.z + n0.z * TRACK_HALF_WIDTH));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(3, 1.6 * scale);
    ctx.stroke();

    const ahead = Math.round(layout.count * 0.02);
    const pa = points[ahead];
    const ta = layout.tangents[ahead];
    ctx.save();
    ctx.translate(mapX(pa.x), mapY(pa.z));
    ctx.rotate(Math.atan2(ta.z, ta.x));
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-6, 7);
    ctx.lineTo(-6, -7);
    ctx.closePath();
    ctx.fillStyle = '#ffcf3d';
    ctx.strokeStyle = 'rgba(60, 40, 0, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    return canvas;
  }

  /// A card tapped: the course becomes the one races run on, and the screen
  /// goes on to the choice after it.
  pick(index) {
    this.onPick?.(index);
    this.screen.hide();
    this.onNext?.();
  }

  /// The arrow keys step through the courses, applying each as it is reached,
  /// so every course's sky can be seen behind the menu in turn.
  step(delta) {
    const count = this.courses.length;
    this.onPick?.((this.current + delta + count) % count);
  }

  /// Marks the course being raced on, without opening the screen.
  select(index) {
    this.current = index;
    for (const [key, card] of this.cards) {
      const selected = key === index;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
  }

  /// Opens the screen with the course in use already ringed.
  show(index) {
    this.select(index);
    this.screen.show();
  }

  hide() {
    this.screen.hide();
  }

  get isOpen() {
    return this.screen.isOpen;
  }

  dispose() {
    this.screen.dispose();
  }
}

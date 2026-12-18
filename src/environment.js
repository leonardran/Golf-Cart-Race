// Weather and time of day: a race runs at morning, noon, sunset or night, and
// under a clear, overcast or light-rain sky. The sun's colour and angle, the
// sky gradient with the sun's own glow in it, the sun's disc and its halo, the
// clouds, the fog, the course lamps that glow after dark, the checkpoint gates,
// the cart's headlights and the rain streaks themselves all read from these two
// settings, which the player fixes or leaves on a slow cycle.
//
// The choice is kept in module state (and on the device), so picking sunset on
// the start screen carries into the race when PlayScene builds its own
// environment. The rain streaks, the lamp glow, the sun's disc and halo, and the
// cloud puffs are small canvases and geometry drawn at startup; nothing is
// loaded from disk.

import * as THREE from 'three';
import { TRACK_HALF_WIDTH, smoothstep } from './course/layout.js';
import { material } from './models/parts.js';
import { HEADLIGHT_POSITIONS } from './models/golfCart.js';
import { addButton } from './hud.js';
import { hasTouchScreen } from './controls.js';
import { haptic } from './haptics.js';
import { registerIcons } from './icons.js';

const TIME_ORDER = ['morning', 'noon', 'sunset', 'night'];
const WEATHER_ORDER = ['clear', 'overcast', 'rain'];

const TIME_LABELS = {
  morning: 'Morning',
  noon: 'Noon',
  sunset: 'Sunset',
  night: 'Night',
  cycle: 'Cycle'
};
const WEATHER_LABELS = { clear: 'Clear', overcast: 'Overcast', rain: 'Rain' };

// The colours the overlay weathers pull the sky, fog and sun towards.
const GREY = new THREE.Color('#a8adb3');
const CLOUD = new THREE.Color('#8f959d');
const RAIN_GREY = new THREE.Color('#7b838d');
const RAIN_MIST = new THREE.Color('#8b949e');
const WHITE = new THREE.Color('#ffffff');

const SUN_DISTANCE = 140;
const SKY_RADIUS = 470; // inside the camera's 500 m far plane
const SUN_DISC_SCALE = 26; // sprite metres at 0.9 of the dome's radius
const SUN_HALO_SCALE = 150;
const CYCLE_SECONDS = 300; // one full day in five minutes
const LAMP_SPACING = 30; // path samples between course lamps

const CLOUD_CLUSTERS = 16;
const CLOUD_PUFFS = 5; // per cluster, more or less
const CLOUD_RADIUS = 210; // ring the clouds are built on, in metres
const CLOUD_SPREAD = 150; // how far out from that ring they scatter
// The deck sits in the band of sky a chase camera can see: ten degrees or so
// above the horizon, which is above the ridge of hills and below the top of
// the frame.
const CLOUD_ELEVATION = 11;
const CLOUD_ELEVATION_SPREAD = 8;
const CLOUD_DRIFT = 0.008; // rad/s the ring turns

const RAIN_COUNT = 260;
const RAIN_SPEED = 32; // m/s downwards
const RAIN_DRIFT = 1.5; // m/s sideways

// One time of day: where the light comes from, how bright it is, what the sky
// and the fog look like, how far the sun's own glow spreads through the sky
// (skyGlow) and how much of the sun or moon shows through the weather
// (sunVisibility), and how dark it is (0 noon, 1 night), which is what drives
// the lamps, the gates and the headlights. Fog distances are tuned for a course
// whose theme fog is 120..380 m and scaled to each course's theme.
const TIME_PRESETS = {
  morning: {
    sunColor: '#ffd7a1', sunIntensity: 1.8, sunElevation: 16, sunAzimuth: 110,
    ambientColor: '#ffe9d2', ambientIntensity: 1.0,
    skyTop: '#5aa4e2', skyHorizon: '#ffd8ac',
    fogColor: '#f2e0c6', fogNear: 85, fogFar: 340,
    skyGlow: 0.5, sunVisibility: 0.9,
    darkness: 0.06
  },
  noon: {
    sunColor: '#fff4dc', sunIntensity: 2.3, sunElevation: 60, sunAzimuth: 140,
    ambientColor: '#ffffff', ambientIntensity: 1.15,
    skyTop: '#3f92db', skyHorizon: '#b9dcf4',
    fogColor: '#cbe8f7', fogNear: 120, fogFar: 380,
    skyGlow: 0.34, sunVisibility: 1,
    darkness: 0
  },
  sunset: {
    sunColor: '#ff9440', sunIntensity: 1.6, sunElevation: 7, sunAzimuth: 268,
    ambientColor: '#ffd0a0', ambientIntensity: 0.85,
    skyTop: '#333f77', skyHorizon: '#ff8a4a',
    fogColor: '#e08c62', fogNear: 80, fogFar: 320,
    skyGlow: 0.95, sunVisibility: 0.9,
    darkness: 0.5
  },
  night: {
    sunColor: '#a9c2f5', sunIntensity: 0.6, sunElevation: 40, sunAzimuth: 285,
    ambientColor: '#5b6f9e', ambientIntensity: 0.75,
    skyTop: '#040914', skyHorizon: '#0d1830',
    fogColor: '#0c1424', fogNear: 40, fogFar: 210,
    skyGlow: 0.4, sunVisibility: 0.85,
    darkness: 1
  }
};

function resolvePreset(preset) {
  const elevation = THREE.MathUtils.degToRad(preset.sunElevation);
  const azimuth = THREE.MathUtils.degToRad(preset.sunAzimuth);
  const sunDir = new THREE.Vector3(
    Math.cos(elevation) * Math.sin(azimuth),
    Math.sin(elevation),
    Math.cos(elevation) * Math.cos(azimuth)
  ).normalize();

  return {
    sunColor: new THREE.Color(preset.sunColor),
    sunIntensity: preset.sunIntensity,
    sunDir,
    ambientColor: new THREE.Color(preset.ambientColor),
    ambientIntensity: preset.ambientIntensity,
    skyTop: new THREE.Color(preset.skyTop),
    skyHorizon: new THREE.Color(preset.skyHorizon),
    fogColor: new THREE.Color(preset.fogColor),
    fogNear: preset.fogNear,
    fogFar: preset.fogFar,
    skyGlow: preset.skyGlow,
    sunVisibility: preset.sunVisibility,
    darkness: preset.darkness,
    grip: 1
  };
}

function copySettings(from, to) {
  to.sunColor.copy(from.sunColor);
  to.sunIntensity = from.sunIntensity;
  to.sunDir.copy(from.sunDir);
  to.ambientColor.copy(from.ambientColor);
  to.ambientIntensity = from.ambientIntensity;
  to.skyTop.copy(from.skyTop);
  to.skyHorizon.copy(from.skyHorizon);
  to.fogColor.copy(from.fogColor);
  to.fogNear = from.fogNear;
  to.fogFar = from.fogFar;
  to.skyGlow = from.skyGlow;
  to.sunVisibility = from.sunVisibility;
  to.darkness = from.darkness;
  to.grip = from.grip;
}

function blendSettings(from, to, target, t) {
  target.sunColor.copy(from.sunColor).lerp(to.sunColor, t);
  target.sunIntensity = from.sunIntensity + (to.sunIntensity - from.sunIntensity) * t;
  target.sunDir.copy(from.sunDir).lerp(to.sunDir, t).normalize();
  target.ambientColor.copy(from.ambientColor).lerp(to.ambientColor, t);
  target.ambientIntensity = from.ambientIntensity + (to.ambientIntensity - from.ambientIntensity) * t;
  target.skyTop.copy(from.skyTop).lerp(to.skyTop, t);
  target.skyHorizon.copy(from.skyHorizon).lerp(to.skyHorizon, t);
  target.fogColor.copy(from.fogColor).lerp(to.fogColor, t);
  target.fogNear = from.fogNear + (to.fogNear - from.fogNear) * t;
  target.fogFar = from.fogFar + (to.fogFar - from.fogFar) * t;
  target.skyGlow = from.skyGlow + (to.skyGlow - from.skyGlow) * t;
  target.sunVisibility = from.sunVisibility + (to.sunVisibility - from.sunVisibility) * t;
  target.darkness = from.darkness + (to.darkness - from.darkness) * t;
  target.grip = from.grip + (to.grip - from.grip) * t;
}

/// The weather overlay on top of a time of day: a greyed sun, duller sky, the
/// sun's glow and disc smothered by cloud, mistier fog, and rain that also
/// costs the cart a little grip.
function applyOverlay(settings, weather) {
  if (weather === 'overcast') {
    settings.skyTop.lerp(GREY, 0.62);
    settings.skyHorizon.lerp(GREY, 0.55);
    settings.fogColor.lerp(GREY, 0.6);
    settings.sunIntensity *= 0.42;
    settings.sunColor.lerp(CLOUD, 0.75);
    settings.ambientIntensity *= 0.85;
    settings.fogNear = Math.min(settings.fogNear, 60);
    settings.fogFar = Math.min(settings.fogFar, 280);
    settings.darkness = Math.min(1, settings.darkness + 0.14);
    settings.skyGlow *= 0.35;
    settings.sunVisibility *= 0.22;
  } else if (weather === 'rain') {
    settings.skyTop.lerp(RAIN_GREY, 0.78);
    settings.skyHorizon.lerp(RAIN_MIST, 0.6);
    settings.fogColor.lerp(RAIN_MIST, 0.7);
    settings.sunIntensity *= 0.22;
    settings.sunColor.lerp(CLOUD, 0.9);
    settings.ambientIntensity *= 0.72;
    settings.fogNear = 26;
    settings.fogFar = 150;
    settings.darkness = Math.min(1, settings.darkness + 0.3);
    settings.grip = 0.85;
    settings.skyGlow *= 0.18;
    settings.sunVisibility *= 0.1;
  }
}

/// A soft round blob, for the glow around a lamp head or a headlight.
function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/// A short vertical streak, for a raindrop. A point sprite is square whatever
/// its texture, so the streak is drawn on a square canvas — a tall one would be
/// squashed into a blob.
function streakTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,0)');
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0.95)');
  ctx.fillStyle = gradient;
  ctx.fillRect(14, 2, 4, 30);
  return new THREE.CanvasTexture(canvas);
}

// The player's saved choice, shared by every scene's environment so a setting
// picked on the start screen is the one the race runs under.
const SETTINGS_KEY = 'golf-cart-race:weather';

function defaultSettings() {
  return { mode: 'fixed', time: 'noon', weather: 'clear', cycleT: 0 };
}

function loadSettings() {
  const settings = defaultSettings();
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (saved.mode === 'fixed' || saved.mode === 'cycle') settings.mode = saved.mode;
      if (TIME_ORDER.includes(saved.time)) settings.time = saved.time;
      if (WEATHER_ORDER.includes(saved.weather)) settings.weather = saved.weather;
      if (typeof saved.cycleT === 'number' && Number.isFinite(saved.cycleT)) {
        settings.cycleT = ((saved.cycleT % 1) + 1) % 1;
      }
    }
  } catch {
    // No store: the defaults, which is better than no race at all.
  }
  return settings;
}

const settings = loadSettings();

function saveSettings() {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // The choice simply is not remembered next time.
  }
}

/// The light of one race, read from the tree. `options.layout` adds the course
/// lamps along its path; `options.theme` (the layout's theme) scales the fog
/// to the course; `options.gates` are the checkpoint materials to light up;
/// `options.buttonStyle`/`panelStyle` place the picker.
export class Environment {
  constructor(root, camera, options = {}) {
    this.root = root;
    this.camera = camera;
    this.mode = settings.mode;
    this.timeName = settings.time;
    this.weatherName = settings.weather;
    this.cycleT = settings.cycleT;
    this.panelOpen = false;
    this.grip = 1;
    this.darkness = 0;
    this.tmpColor = new THREE.Color();
    this.tmpColor2 = new THREE.Color();
    this.gateMats = null;
    this.headlightMaterial = null;
    this.headlightHalo = null;
    this.headlightHaloMaterial = null;
    this.lampMaterial = null;
    this.lampHaloMaterial = null;

    const theme = options.theme || null;
    this.fogScaleNear = theme ? theme.fogNear / TIME_PRESETS.noon.fogNear : 1;
    this.fogScaleFar = theme ? theme.fogFar / TIME_PRESETS.noon.fogFar : 1;

    this.presets = {};
    for (const name of TIME_ORDER) this.presets[name] = resolvePreset(TIME_PRESETS[name]);
    this.work = resolvePreset(TIME_PRESETS.noon);

    // The lights. One ambient plus one directional is the whole budget, and the
    // environment drives both.
    this.ambient = new THREE.AmbientLight(0xffffff, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    root.add(this.ambient, this.sun);

    // The sky: a dome around the camera with a two-stop gradient, painted by
    // vertex colours so no shader is needed, with a haze band where it meets
    // the fog and a glow around the sun. It rides along with the camera and
    // opts out of fog and tone mapping, so its colours land exactly where the
    // presets put them.
    const skyGeometry = new THREE.SphereGeometry(SKY_RADIUS, 24, 16);
    const skyCount = skyGeometry.attributes.position.count;
    skyGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(skyCount * 3), 3));
    this.skyMix = new Float32Array(skyCount);
    // Each vertex's own direction from the dome's centre, kept so the sun's
    // glow can be painted around wherever the sun happens to be.
    this.skyDirs = new Float32Array(skyCount * 3);
    for (let i = 0; i < skyCount; i++) {
      const height = skyGeometry.attributes.position.getY(i) / SKY_RADIUS;
      // 0 at the horizon, 1 at the zenith; below the horizon stays horizon
      // colour, hidden by the ground anyway.
      this.skyMix[i] = Math.min(1, Math.max(0, height * 2));
      this.skyDirs[i * 3] = skyGeometry.attributes.position.getX(i) / SKY_RADIUS;
      this.skyDirs[i * 3 + 1] = height;
      this.skyDirs[i * 3 + 2] = skyGeometry.attributes.position.getZ(i) / SKY_RADIUS;
    }
    this.skyColorAttr = skyGeometry.getAttribute('color');
    this.sky = new THREE.Mesh(skyGeometry, new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      toneMapped: false
    }));
    this.sky.renderOrder = -1000;
    root.add(this.sky);

    // The sun itself, or the moon after dark: a bright core inside a wide
    // halo, set in the sky along the light's own direction, so the light and
    // the thing making it always agree.
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false
    }));
    this.sunHalo = new THREE.Sprite(this.sunDisc.material.clone());
    this.sunHalo.material.map = glowTexture();
    this.sunDisc.renderOrder = -999;
    this.sunHalo.renderOrder = -999;
    root.add(this.sunHalo, this.sunDisc);

    // Clouds: flattened puffs, five or so to a cluster, on a ring that rides
    // along with the camera and turns slowly. One InstancedMesh, one draw call.
    this.clouds = new THREE.Group();
    this.cloudMaterial = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      fog: false,
      toneMapped: false
    });
    const puffGeometry = new THREE.IcosahedronGeometry(1, 1);
    const puffs = [];
    for (let c = 0; c < CLOUD_CLUSTERS; c++) {
      const angle = (c / CLOUD_CLUSTERS) * Math.PI * 2 + (c % 3) * 0.21;
      const radius = CLOUD_RADIUS + ((c * 37) % 100) / 100 * CLOUD_SPREAD;
      const cx = Math.cos(angle) * radius;
      const cz = Math.sin(angle) * radius;
      const spread = 22 + ((c * 53) % 100) / 100 * 26;
      const lift = radius * Math.tan(THREE.MathUtils.degToRad(
        CLOUD_ELEVATION + ((c * 71) % 100) / 100 * CLOUD_ELEVATION_SPREAD
      ));
      const count = CLOUD_PUFFS + (c % 3) - 1;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        puffs.push({
          x: cx + Math.cos(a) * spread * 0.6,
          y: lift + ((i * 29) % 7) / 7 * spread * 0.22,
          z: cz + Math.sin(a) * spread * 0.6,
          sx: spread * (0.7 + ((i * 17) % 9) / 9 * 0.6),
          sy: spread * (0.26 + ((i * 13) % 5) / 5 * 0.16),
          sz: spread * (0.7 + ((i * 23) % 9) / 9 * 0.5),
          shade: 0.8 + ((i * 11) % 7) / 7 * 0.2
        });
      }
    }
    const cloudMesh = new THREE.InstancedMesh(puffGeometry, this.cloudMaterial, puffs.length);
    const cloudMatrix = new THREE.Object3D();
    const cloudShade = new THREE.Color();
    puffs.forEach((puff, i) => {
      cloudMatrix.position.set(puff.x, puff.y, puff.z);
      cloudMatrix.scale.set(puff.sx, puff.sy, puff.sz);
      cloudMatrix.updateMatrix();
      cloudMesh.setMatrixAt(i, cloudMatrix.matrix);
      cloudMesh.setColorAt(i, cloudShade.setScalar(puff.shade));
    });
    cloudMesh.instanceMatrix.needsUpdate = true;
    if (cloudMesh.instanceColor) cloudMesh.instanceColor.needsUpdate = true;
    this.clouds.add(cloudMesh);
    root.add(this.clouds);

    // Stars: a field of points up the inside of the dome, spread on the golden
    // angle so no part of the sky is bare, out at night and washed away by
    // daylight. They ride with the camera, as the sky does.
    const starCount = 700;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const y = 0.04 + (i / starCount) * 0.96;
      const ring = Math.sqrt(1 - y * y);
      const angle = i * 2.399963;
      const radius = SKY_RADIUS * 0.88;
      starPositions[i * 3] = Math.cos(angle) * ring * radius;
      starPositions[i * 3 + 1] = y * radius;
      starPositions[i * 3 + 2] = Math.sin(angle) * ring * radius;
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starMaterial = new THREE.PointsMaterial({
      map: glowTexture(),
      color: '#ffffff',
      size: 3.4,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false
    });
    this.stars = new THREE.Points(starGeometry, this.starMaterial);
    this.stars.frustumCulled = false;
    root.add(this.stars);

    root.fog = new THREE.Fog(0xffffff, 60, 300);
    root.background = new THREE.Color(0xffffff);

    if (options.layout) this.buildLamps(options.layout);
    this.buildRain();
    if (options.gates) this.setGateMaterials(options.gates);

    this.buildPanel(options.buttonStyle, options.panelStyle);

    this.onKeyDown = (event) => {
      if (event.repeat) return;
      if (event.code === 'KeyT') {
        this.setTime(TIME_ORDER[(TIME_ORDER.indexOf(this.timeName) + 1) % TIME_ORDER.length]);
      } else if (event.code === 'KeyG') {
        this.setWeather(WEATHER_ORDER[(WEATHER_ORDER.indexOf(this.weatherName) + 1) % WEATHER_ORDER.length]);
      } else if (event.code === 'Escape' && this.panelOpen) {
        this.togglePanel(false);
      }
    };
    window.addEventListener('keydown', this.onKeyDown);

    this.recompute();
    this.applySettings();
  }

  /// Lamp posts along the cart path: one instanced pole, one instanced lamp
  /// head, one Points object for all the glow.
  buildLamps(layout) {
    const poles = [];
    const heads = [];
    let n = 0;
    for (let i = 0; i < layout.count; i += LAMP_SPACING, n++) {
      const point = layout.points[i];
      const normal = layout.normals[i];
      const side = n % 2 === 0 ? 1 : -1;
      const x = point.x + normal.x * side * (TRACK_HALF_WIDTH + 2.2);
      const z = point.z + normal.z * side * (TRACK_HALF_WIDTH + 2.2);
      const y = layout.heightAt(x, z);
      poles.push({ x, y: y + 1.5, z });
      heads.push({ x, y: y + 3.0, z });
    }
    // The poles as circles a cart is pushed out of, so a lamp post is hard
    // rather than a light a cart drives through (in src/course/collision.js).
    this.lampPosts = poles.map((pole) => ({ x: pole.x, z: pole.z, r: 0.3 }));

    const group = new THREE.Group();
    const poleMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.08, 0.08, 3.0, 6),
      material('#2c2f36', 0.5, { metalness: 0.3 }),
      poles.length
    );
    this.lampMaterial = material('#33363c', 0.4, { emissive: '#ffd98a', emissiveIntensity: 0.05 });
    const headMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      this.lampMaterial,
      heads.length
    );

    const matrix = new THREE.Object3D();
    poles.forEach((pole, i) => {
      matrix.position.set(pole.x, pole.y, pole.z);
      matrix.updateMatrix();
      poleMesh.setMatrixAt(i, matrix.matrix);
    });
    heads.forEach((head, i) => {
      matrix.position.set(head.x, head.y, head.z);
      matrix.updateMatrix();
      headMesh.setMatrixAt(i, matrix.matrix);
    });
    poleMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    group.add(poleMesh, headMesh);

    const haloPositions = new Float32Array(heads.length * 3);
    heads.forEach((head, i) => haloPositions.set([head.x, head.y, head.z], i * 3));
    const haloGeometry = new THREE.BufferGeometry();
    haloGeometry.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
    this.lampHaloMaterial = new THREE.PointsMaterial({
      map: glowTexture(),
      size: 3.5,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: '#ffd98a'
    });
    group.add(new THREE.Points(haloGeometry, this.lampHaloMaterial));
    this.root.add(group);
  }

  /// The checkpoint gates' materials, lit from within as it darkens: the posts
  /// warm white, and the banners' own glow raised by updateCheckpointGlow in
  /// src/course/checkpoints.js, which the scene hands the darkness to.
  setGateMaterials({ postMat } = {}) {
    if (postMat) postMat.emissive.set('#ffe9b8');
    this.gateMats = { postMat };
    this.applySettings();
  }

  /// Streaks of light rain falling around the camera, wrapping as they go.
  buildRain() {
    const positions = new Float32Array(RAIN_COUNT * 3);
    const offsets = new Float32Array(RAIN_COUNT * 3);
    for (let i = 0; i < RAIN_COUNT; i++) {
      offsets[i * 3] = (Math.random() * 2 - 1) * 30;
      offsets[i * 3 + 1] = Math.random() * 46;
      offsets[i * 3 + 2] = (Math.random() * 2 - 1) * 30;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: '#cfe2f5',
      size: 1.0,
      map: streakTexture(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    }));
    points.visible = false;
    points.frustumCulled = false;
    this.root.add(points);
    this.rain = { points, offsets, positions };
  }

  /// The cart's headlights glow with the darkness, with a halo on each lamp.
  /// Called again whenever the cart is rebuilt (a new skin), since the old
  /// cart group, its materials and its halo are disposed with it.
  setCart(cart) {
    // One halo at a time: a cart swapped for another would otherwise leave
    // the old one glowing in its lamp sockets.
    if (this.headlightHalo) {
      this.headlightHalo.removeFromParent();
      this.headlightHalo.geometry.dispose();
      this.headlightHalo.material.dispose();
      this.headlightHalo = null;
    }
    this.headlightMaterial = cart.headlightMaterial || null;
    const positions = new Float32Array(HEADLIGHT_POSITIONS.flat());
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.headlightHaloMaterial = new THREE.PointsMaterial({
      map: glowTexture(),
      size: 1.6,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: '#fff0c0'
    });
    this.headlightHalo = new THREE.Points(geometry, this.headlightHaloMaterial);
    cart.group.add(this.headlightHalo);
    this.applySettings();
  }

  /// A HUD button opens a panel of time and weather chips.
  buildPanel(buttonStyle, panelStyle) {
    registerIcons(['cloud-sun']);
    this.panelButton = addButton({
      icon: 'cloud-sun',
      label: 'Time and weather',
      onPress: () => this.togglePanel(),
      style: {
        position: 'absolute',
        top: 'calc(env(safe-area-inset-top) + 12px)',
        right: '16px',
        ...(buttonStyle || {})
      }
    });

    this.panel = document.createElement('div');
    this.panel.className = 'weather-panel';
    Object.assign(this.panel.style, {
      position: 'absolute',
      top: 'calc(env(safe-area-inset-top) + 88px)',
      right: '16px',
      display: 'none',
      ...(panelStyle || {})
    });
    this.timeChips = this.addChipRow('Time', [
      ...TIME_ORDER.map((name) => ({ key: name, label: TIME_LABELS[name] })),
      { key: 'cycle', label: TIME_LABELS.cycle }
    ], (key) => {
      if (key === 'cycle') this.setCycle(true);
      else this.setTime(key);
    });
    this.weatherChips = this.addChipRow('Weather', WEATHER_ORDER.map((name) => ({
      key: name,
      label: WEATHER_LABELS[name]
    })), (key) => this.setWeather(key));
    const hint = document.createElement('div');
    hint.className = 'weather-hint';
    hint.textContent = hasTouchScreen() ? 'Tap a choice' : 'T time of day · G weather';
    this.panel.appendChild(hint);
    document.getElementById('hud').appendChild(this.panel);
    this.refresh();
  }

  addChipRow(label, entries, onPick) {
    const row = document.createElement('div');
    row.className = 'weather-row';
    const title = document.createElement('div');
    title.className = 'weather-label';
    title.textContent = label;
    row.appendChild(title);
    const chips = entries.map((entry) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'weather-chip';
      chip.textContent = entry.label;
      chip.dataset.key = entry.key;
      chip.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        onPick(entry.key);
      });
      row.appendChild(chip);
      return chip;
    });
    this.panel.appendChild(row);
    return chips;
  }

  refresh() {
    for (const chip of this.timeChips) {
      const selected = this.mode === 'cycle'
        ? chip.dataset.key === 'cycle'
        : chip.dataset.key === this.timeName;
      chip.classList.toggle('selected', selected);
      if (selected) chip.setAttribute('aria-pressed', 'true');
      else chip.removeAttribute('aria-pressed');
    }
    for (const chip of this.weatherChips) {
      const selected = chip.dataset.key === this.weatherName;
      chip.classList.toggle('selected', selected);
      if (selected) chip.setAttribute('aria-pressed', 'true');
      else chip.removeAttribute('aria-pressed');
    }
  }

  togglePanel(force) {
    this.panelOpen = force === undefined ? !this.panelOpen : force;
    this.panel.style.display = this.panelOpen ? 'flex' : 'none';
  }

  persist() {
    settings.mode = this.mode;
    settings.time = this.timeName;
    settings.weather = this.weatherName;
    settings.cycleT = this.cycleT;
    saveSettings();
  }

  setTime(name) {
    if (!TIME_ORDER.includes(name)) return;
    this.timeName = name;
    this.mode = 'fixed';
    this.persist();
    this.refresh();
    haptic('tick');
  }

  setWeather(name) {
    if (!WEATHER_ORDER.includes(name)) return;
    this.weatherName = name;
    this.persist();
    this.refresh();
    haptic('tick');
  }

  setCycle(on) {
    this.mode = on ? 'cycle' : 'fixed';
    this.persist();
    this.refresh();
    haptic('tick');
  }

  closePanel() {
    this.togglePanel(false);
  }

  /// Fills the working settings from the mode: a fixed preset, or the blend
  /// between the two times of day the slow cycle is currently crossing.
  recompute() {
    if (this.mode === 'cycle') {
      const phase = this.cycleT * TIME_ORDER.length;
      const segment = Math.min(TIME_ORDER.length - 1, Math.floor(phase));
      const local = phase - segment;
      const t = local * local * (3 - 2 * local);
      blendSettings(
        this.presets[TIME_ORDER[segment]],
        this.presets[TIME_ORDER[(segment + 1) % TIME_ORDER.length]],
        this.work,
        t
      );
    } else {
      copySettings(this.presets[this.timeName], this.work);
    }
    applyOverlay(this.work, this.weatherName);
  }

  applySettings() {
    const s = this.work;
    this.sun.color.copy(s.sunColor);
    this.sun.intensity = s.sunIntensity;
    this.sun.position.copy(s.sunDir).multiplyScalar(SUN_DISTANCE);
    this.ambient.color.copy(s.ambientColor);
    this.ambient.intensity = s.ambientIntensity;

    this.root.background.copy(s.fogColor);
    const fog = this.root.fog;
    fog.color.copy(s.fogColor);
    fog.near = s.fogNear * this.fogScaleNear;
    fog.far = s.fogFar * this.fogScaleFar;

    // The sky, vertex by vertex: the two-stop gradient, a haze band along the
    // bottom that meets the fog so the horizon has no seam, and the sun's own
    // glow painted around wherever it is.
    const colors = this.skyColorAttr.array;
    const dirs = this.skyDirs;
    const sunDir = s.sunDir;
    const glowColor = this.tmpColor2.copy(s.sunColor).lerp(WHITE, 0.3);
    for (let i = 0; i < this.skyMix.length; i++) {
      const j = i * 3;
      const mix = this.skyMix[i];
      this.tmpColor.copy(s.skyHorizon).lerp(s.skyTop, mix);
      this.tmpColor.lerp(s.fogColor, (1 - smoothstep(0.02, 0.3, mix)) * 0.85);
      const d = dirs[j] * sunDir.x + dirs[j + 1] * sunDir.y + dirs[j + 2] * sunDir.z;
      const glow = d > 0 ? Math.pow(d, 6) * s.skyGlow : 0;
      if (glow > 0.002) this.tmpColor.lerp(glowColor, Math.min(1, glow));
      colors[j] = this.tmpColor.r;
      colors[j + 1] = this.tmpColor.g;
      colors[j + 2] = this.tmpColor.b;
    }
    this.skyColorAttr.needsUpdate = true;

    // The sun's disc: a small hard sun by day, a bigger soft moon after dark,
    // and smothered by cloud in bad weather.
    this.sunDisc.material.color.copy(s.sunColor).lerp(WHITE, 0.35);
    this.sunDisc.material.opacity = 0.9 * s.sunVisibility;
    this.sunDisc.scale.setScalar(SUN_DISC_SCALE + s.darkness * 12);
    this.sunHalo.material.color.copy(s.sunColor).lerp(WHITE, 0.2);
    this.sunHalo.material.opacity = 0.34 * s.sunVisibility;
    this.sunHalo.scale.setScalar(SUN_HALO_SCALE - s.darkness * 40);

    // The clouds take their colour from the sky, so they are white at noon,
    // warm at sunset and dim after dark, and thicken as the weather closes in.
    this.cloudMaterial.color.copy(s.skyHorizon).lerp(WHITE, 0.2 + 0.5 * (1 - s.darkness));
    this.cloudMaterial.opacity = this.weatherName === 'clear' ? 0.58 : 0.94;

    // The stars come out with the dark, and a cloudy night hides them.
    const starry = this.weatherName === 'clear' ? 1 : 0.12;
    this.starMaterial.opacity = Math.max(0, Math.min(1, s.darkness * 1.15 - 0.1)) * starry;

    const glow = s.darkness;
    this.darkness = glow;
    this.grip = s.grip;
    if (this.lampMaterial) {
      this.lampMaterial.emissiveIntensity = 0.05 + glow * 2.25;
      this.lampHaloMaterial.opacity = glow * 0.9;
    }
    if (this.gateMats && this.gateMats.postMat) {
      this.gateMats.postMat.emissiveIntensity = glow * 1.3;
    }
    if (this.headlightMaterial && this.headlightHalo) {
      this.headlightMaterial.emissiveIntensity = 0.25 + glow * 1.75;
      this.headlightHalo.material.opacity = glow * 0.65;
    }
    this.rain.points.visible = this.weatherName === 'rain';
  }

  /// The colours the sky is painted with this frame, copied into the two
  /// colours given: the ponds mirror them, since what a pond reflects is the
  /// sky above it.
  skyInto(top, horizon) {
    top.copy(this.work.skyTop);
    horizon.copy(this.work.skyHorizon);
  }

  update(dt) {
    if (this.mode === 'cycle') this.cycleT = (this.cycleT + dt / CYCLE_SECONDS) % 1;
    this.recompute();
    this.applySettings();
    this.updateRain(dt);

    // The sky, the sun and the cloud deck all ride with the camera: a dome and
    // a deck of clouds 300 m across are painted on the view rather than placed
    // in the world, or the cart would drive out from under them.
    const eye = this.camera.position;
    this.sky.position.copy(eye);
    this.sunDisc.position.copy(eye).addScaledVector(this.work.sunDir, SKY_RADIUS * 0.9);
    this.sunHalo.position.copy(this.sunDisc.position);
    this.clouds.position.copy(eye);
    this.clouds.rotation.y += dt * CLOUD_DRIFT;
    this.stars.position.copy(eye);
  }

  updateRain(dt) {
    const { points, offsets, positions } = this.rain;
    if (!points.visible) return;
    const camera = this.camera.position;
    const fall = RAIN_SPEED * dt;
    const drift = RAIN_DRIFT * dt;

    for (let i = 0; i < RAIN_COUNT; i++) {
      const j = i * 3;
      offsets[j] += drift;
      offsets[j + 1] -= fall;
      if (offsets[j] > 30) offsets[j] -= 60;
      else if (offsets[j] < -30) offsets[j] += 60;
      if (offsets[j + 1] < -22) offsets[j + 1] += 52;
      positions[j] = camera.x + offsets[j];
      positions[j + 1] = camera.y + offsets[j + 1];
      positions[j + 2] = camera.z + offsets[j + 2];
    }
    points.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    this.panel.remove();
    this.panelButton.remove();
  }
}

export function createEnvironment(root, camera, options) {
  return new Environment(root, camera, options);
}
// Weather and time of day: a race runs at morning, noon, sunset or night, and
// under a clear, overcast, light-rain, snowing, foggy or windy sky. The sun's colour
// and angle, the sky gradient with the sun's own glow in it, the sun's disc
// and its halo, the clouds, the fog, the course lamps that glow after dark,
// the checkpoint gates, the cart's headlights and the rain streaks, the snow
// flakes and the drifting sea mist themselves all read from these two
// settings.
//
// The weather and the time of day are rolled at random for every race. The
// start screen rolls them as it comes up and shows the sky the race will be
// run under, and the race built from that screen runs under the roll it
// showed; a race started straight from the last board — Race again, the next
// cup race — rolls its own. The one exception is the free drive: its sky is
// the player's to pick beside the Free drive choice on the start screen,
// stepped through a weather and a time of day at a time, and the free drive
// runs under the one picked (see setRaceWeather).
//
// The rain streaks, the snow flakes, the lamp glow, the sun's disc and halo,
// and the cloud puffs are small canvases and geometry drawn at startup;
// nothing is loaded from disk.
//
// While it rains, the storm flashes a bolt of lightning across the sky now
// and then and hands its thunder to the race's sound, later and softer the
// further off the strike — the flash whitens the sky and lights the course
// up for a breath, and the race runs on untouched beneath it.

import * as THREE from 'three';
import { TRACK_HALF_WIDTH, smoothstep } from './course/layout.js';
import { material } from './models/parts.js';
import { HEADLIGHT_POSITIONS, TAIL_LIGHT_POSITIONS } from './models/golfCart.js';

const TIME_ORDER = ['morning', 'noon', 'sunset', 'night'];
const WEATHER_ORDER = ['clear', 'overcast', 'rain', 'snow', 'fog', 'windy'];

const TIME_LABELS = {
  morning: 'Morning',
  noon: 'Noon',
  sunset: 'Sunset',
  night: 'Night'
};
const WEATHER_LABELS = { clear: 'Clear', overcast: 'Overcast', rain: 'Rain', snow: 'Snow', fog: 'Fog', windy: 'Windy' };

// The icon each weather is shown with on the start screen: the clear day
// under the sun and the clear night under the moon, the rest under their
// clouds, and the windy day under its wind.
const WEATHER_ICONS = {
  clear: 'sun',
  overcast: 'cloud',
  rain: 'cloud-rain',
  snow: 'cloud-snow',
  fog: 'cloud-fog',
  windy: 'wind'
};

// The skies a free drive can be given from the start screen: the six
// weathers and the four times of day, stepped through beside the Free drive
// choice and named with their own words.
export const WEATHER_CHOICES = WEATHER_ORDER;
export const TIME_CHOICES = TIME_ORDER;
export const WEATHER_NAMES = WEATHER_LABELS;
export const TIME_NAMES = TIME_LABELS;

// The colours the overlay weathers pull the sky, fog and sun towards.
const GREY = new THREE.Color('#a8adb3');
const CLOUD = new THREE.Color('#8f959d');
const RAIN_GREY = new THREE.Color('#7b838d');
const RAIN_MIST = new THREE.Color('#8b949e');
const SNOW_GREY = new THREE.Color('#c3ccd6');
const SNOW_MIST = new THREE.Color('#d4dbe3');
// The sea mist of a foggy day: pale, a shade toward the sea's own green-grey,
// over the sky as over the land, so the horizon melts into it.
const FOG_MIST = new THREE.Color('#ccd8d9');
const FOG_SKY = new THREE.Color('#b4c4c8');
// Scratch colours the fog overlay dims the mist into after dark, so the
// night keeps its dark while the haze still closes the view in.
const fogMist = new THREE.Color();
const fogSky = new THREE.Color();
const WHITE = new THREE.Color('#ffffff');

const SUN_DISTANCE = 140;
const SKY_RADIUS = 470; // inside the camera's 500 m far plane
const SUN_DISC_SCALE = 26; // sprite metres at 0.9 of the dome's radius
const SUN_HALO_SCALE = 150;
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

// The flakes of snow: slower and bigger than a raindrop, drifting down the air
// and across the fairways on the wind, and swaying as they go.
const SNOW_COUNT = 420;
const SNOW_FALL = 2.4; // m/s downwards
const SNOW_DRIFT = 3.2; // m/s sideways at full wind
const SNOW_SWAY = 0.9; // m/s the flake swings across the wind

// The wisps of sea mist that drift past the camera under the weather Fog: a
// few dozen soft patches hanging low over the course, carried slowly on the
// wind and wrapped round the camera the way the snowflakes are, so the mist
// reads as moving air rather than as one flat wash of grey.
const MIST_COUNT = 40;
const MIST_SIZE = 13; // m across one soft patch of fog
const MIST_DRIFT = 1.3; // m/s a patch drifts on the wind at full strength
const MIST_SPAN = 34; // m either side of the camera a patch wraps round

// The storm over the rain: a bolt flashes across the sky now and then, and
// its thunder rolls out over the hills a moment later — sound travels slower
// than light, so the further off the strike, the later and the softer the
// thunder reaches the race's sound (see src/ambience.js). The flash whitens
// the sky and lights the course up for a breath, and the race runs on
// untouched beneath it. The storm only blows in the rain.
const THUNDER_SPEED = 343; // m/s: a strike a kilometre off is heard 3 s later
const STRIKE_NEAR = 60; // metres: the closest a bolt strikes
const STRIKE_FAR = 1000; // and the furthest its thunder rolls in from
const STORM_FIRST_MIN = 2.5; // seconds of rain until the first bolt
const STORM_FIRST_MAX = 7;
const STORM_GAP_MIN = 6; // and between the bolts after it, at the least
const STORM_GAP_MAX = 16;
const FLASH_TIME = 0.55; // seconds the flash flickers for
const FLASH_AMBIENT = 2.8; // the ambient light the flash adds
const FLASH_SUN = 1.8; // and the sun's own strength, so the course lights up
const BOLT_DISTANCE = 360; // metres from the camera, inside the sky dome
const BOLT_HEIGHT_MIN = 70; // metres of sky a bolt reaches down
const BOLT_HEIGHT_MAX = 130;
// The cart's horn: how long the headlamps flare up after the toot, so the
// blast reads on the cart in broad daylight as well as after dark.
const LAMP_FLASH_TIME = 0.4; // seconds the lamps stay bright
const STORM_FLASHES = [
  // The pulses of one flash: when each starts (seconds after the strike),
  // how bright it is and how fast it dies away.
  [0, 1, 0.055],
  [0.11, 0.78, 0.06],
  [0.24, 0.45, 0.07]
];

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
    darkness: 0.06,
    wind: 0.3
  },
  noon: {
    sunColor: '#fff4dc', sunIntensity: 2.3, sunElevation: 60, sunAzimuth: 140,
    ambientColor: '#ffffff', ambientIntensity: 1.15,
    skyTop: '#3f92db', skyHorizon: '#b9dcf4',
    fogColor: '#cbe8f7', fogNear: 120, fogFar: 380,
    skyGlow: 0.34, sunVisibility: 1,
    darkness: 0,
    wind: 0.65
  },
  sunset: {
    sunColor: '#ff9440', sunIntensity: 1.6, sunElevation: 7, sunAzimuth: 268,
    ambientColor: '#ffd0a0', ambientIntensity: 0.85,
    skyTop: '#333f77', skyHorizon: '#ff8a4a',
    fogColor: '#e08c62', fogNear: 80, fogFar: 320,
    skyGlow: 0.95, sunVisibility: 0.9,
    darkness: 0.5,
    wind: 0.85
  },
  night: {
    sunColor: '#a9c2f5', sunIntensity: 0.6, sunElevation: 40, sunAzimuth: 285,
    ambientColor: '#5b6f9e', ambientIntensity: 0.75,
    skyTop: '#040914', skyHorizon: '#0d1830',
    fogColor: '#0c1424', fogNear: 40, fogFar: 210,
    skyGlow: 0.4, sunVisibility: 0.85,
    darkness: 1,
    wind: 0.55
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
    wind: preset.wind,
    grip: 1,
    brake: 1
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
  to.wind = from.wind;
  to.grip = from.grip;
  to.brake = from.brake;
}

/// The weather overlay on top of a time of day: a greyed sun, duller sky, the
/// sun's glow and disc smothered by cloud, mistier fog, and rain or snow that
/// also costs the cart a little grip — the snow a little more than the rain,
/// so it takes longer to stop and corners a little wider.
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
    settings.wind *= 1.45;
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
    settings.wind *= 1.9;
  } else if (weather === 'snow') {
    settings.skyTop.lerp(SNOW_GREY, 0.8);
    settings.skyHorizon.lerp(SNOW_MIST, 0.7);
    settings.fogColor.lerp(SNOW_MIST, 0.78);
    settings.sunIntensity *= 0.2;
    settings.sunColor.lerp(SNOW_GREY, 0.9);
    settings.ambientIntensity *= 0.82;
    settings.fogNear = 30;
    settings.fogFar = 150;
    settings.darkness = Math.min(1, settings.darkness + 0.26);
    settings.grip = 0.8;
    settings.brake = 0.8;
    settings.skyGlow *= 0.15;
    settings.sunVisibility *= 0.1;
    settings.wind *= 1.55;
  } else if (weather === 'fog') {
    // Sea fog: a thick pale mist closes the view down to the track just
    // ahead, the sky and the horizon washed to the colour of the fog, and the
    // lamps, the gates and the cart's own lights read as lit through it.
    // After dark the mist settles to a dim grey, so the night keeps its dark
    // while the haze still closes the view in. Nothing about the driving
    // changes: the tyres hold as on a dry day.
    const dim = 1 - settings.darkness * 0.6;
    fogMist.copy(FOG_MIST).multiplyScalar(dim);
    fogSky.copy(FOG_SKY).multiplyScalar(dim);
    settings.skyTop.lerp(fogSky, 0.85);
    settings.skyHorizon.lerp(fogMist, 0.92);
    settings.fogColor.lerp(fogMist, 0.88);
    settings.sunIntensity *= 0.3;
    settings.sunColor.lerp(fogMist, 0.7);
    settings.ambientIntensity *= 0.95;
    settings.fogNear = 5;
    settings.fogFar = 95;
    settings.darkness = Math.max(settings.darkness, 0.62);
    settings.skyGlow *= 0.1;
    settings.sunVisibility *= 0.08;
  } else if (weather === 'windy') {
    // A windy day: the sky stays as bright as the time of day makes it, with
    // the sun out as on a clear day; only the wind gets up, blowing in long
    // strong gusts that the race's own wind (src/wind.js) turns into a shove
    // on the carts. Nothing about the grip or the driving changes.
    settings.wind *= 5;
  }
}

/// How bright the flash is `t` seconds after its strike: a bright first
/// pulse, a quick dip, a second pulse and a fainter flicker, then gone — so
/// it reads as lightning rather than a lamp.
function flashAt(t) {
  let flash = 0;
  for (const [at, amp, decay] of STORM_FLASHES) {
    if (t >= at) flash += amp * Math.exp(-(t - at) / decay);
  }
  return Math.min(1, flash);
}

/// A jagged ribbon of `width` metres along the points, as triangles in the
/// plane of the bolt, narrowing toward its end.
function addRibbon(out, points, width) {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const taper = 1 - (i / (points.length - 1)) * 0.55;
    const nx = (-dy / length) * width * taper * 0.5;
    const ny = (dx / length) * width * taper * 0.5;
    out.push(
      a.x + nx, a.y + ny, 0,
      a.x - nx, a.y - ny, 0,
      b.x - nx, b.y - ny, 0,
      a.x + nx, a.y + ny, 0,
      b.x - nx, b.y - ny, 0,
      b.x + nx, b.y + ny, 0
    );
  }
}

// The headlights' beams: a soft cone of light thrown forward from each lamp,
// and the tail lamps' red glow when the brake is held. The beams are drawn as
// translucent cones rather than real spotlights, so they cost no more than a
// pair of meshes on the course and shine brightest after dark.
const BEAM_LENGTH = 6.5; // m the cone of light reaches ahead of the lamp
const BEAM_RADIUS = 1.25; // m across the far end of the cone
const BEAM_TILT = 0.06; // rad the beam dips towards the road

/// The beam's own fade: bright at the lamp where the cone comes to a point
/// and fading out to nothing at the far end, painted up a tall thin canvas
/// so the cone's length maps onto it.
function beamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
  gradient.addColorStop(0.3, 'rgba(255,255,255,0.5)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(canvas);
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

/// A soft round flake, for a snowflake: white in the middle and gone at its
/// edge, so it drifts as a flake rather than as a square of light.
function flakeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(16, 16, 16, 0, Math.PI * 2);
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

// The weather and the time of day of the race: rolled at random for every
// race — or picked beside the Free drive choice for a free drive — and shared
// by every scene's environment: the start screen shows the roll it made or
// the sky picked, the race runs under it, and the replay plays back under the
// sky the race ran in.
let raceWeather = null;
// Whether the weather held is the one the coming race runs under: the start
// screen has just rolled it or set the picked sky and shown it.
let pending = false;

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/// Rolls a new weather and time of day for the race about to run — every
/// race has a sky of its own — and returns them. The start screen calls
/// this as it comes up, so the race it starts runs under the sky the screen
/// showed.
export function rollRaceWeather() {
  raceWeather = { time: pick(TIME_ORDER), weather: pick(WEATHER_ORDER) };
  pending = true;
  return raceWeather;
}

/// Names the sky the coming free drive runs under, as the roll the race
/// takes as it starts: the weather and the time of day picked beside the Free
/// drive choice on the start screen. Every other series keeps its own roll.
export function setRaceWeather(weather, time) {
  if (!WEATHER_ORDER.includes(weather) || !TIME_ORDER.includes(time)) return raceWeather;
  raceWeather = { time, weather };
  pending = true;
  return raceWeather;
}

// The sky last picked for a free drive, kept on the device like the rest of
// the start screen's choices. A store that refuses simply starts at a clear
// noon again.
const FREE_SKY_KEY = 'golf-cart-race:free-sky';

/// The sky picked for the last free drive, or a clear noon on a first go, as
/// it is kept on the device.
export function loadFreeSky() {
  try {
    const raw = window.localStorage.getItem(FREE_SKY_KEY);
    if (raw) {
      const [weather, time] = String(raw).split('|');
      if (WEATHER_ORDER.includes(weather) && TIME_ORDER.includes(time)) return { weather, time };
    }
  } catch {
    // No store: a clear noon is the sky a free drive starts on.
  }
  return { weather: 'clear', time: 'noon' };
}

export function saveFreeSky(weather, time) {
  try {
    window.localStorage.setItem(FREE_SKY_KEY, `${weather}|${time}`);
  } catch {
    // The pick simply is not remembered next time.
  }
}

/// The weather and the time of day the race starting now runs under: the
/// roll the start screen made and showed, or a fresh roll when a race is
/// started straight from the last board — Race again, the next cup race —
/// so every race is run under a sky of its own.
export function takeRaceWeather() {
  if (!raceWeather || !pending) rollRaceWeather();
  pending = false;
  return raceWeather;
}

/// The weather and the time of day the race is being run under: what the
/// race's own environment and the replay both read.
export function currentRaceWeather() {
  if (!raceWeather) rollRaceWeather();
  return raceWeather;
}

/// The weather and the time of day of a race as the start screen shows
/// them: one line naming both and the icon it is shown with — the clear
/// day under the sun, the clear night under the moon, the rest under their
/// clouds.
export function weatherInfo(weather) {
  const night = weather.time === 'night';
  let icon = WEATHER_ICONS[weather.weather];
  if (weather.weather === 'clear' && night) icon = 'moon';
  return {
    label: `${TIME_LABELS[weather.time]} · ${WEATHER_LABELS[weather.weather]}`,
    icon
  };
}

/// The light of one race, read from the tree. `options.layout` adds the course
/// lamps along its path; `options.theme` (the layout's theme) scales the fog
/// to the course; `options.gates` are the checkpoint materials to light up.
export class Environment {
  constructor(root, camera, options = {}) {
    this.root = root;
    this.camera = camera;
    // The weather and the time of day the race runs under: rolled at random
    // for it (see takeRaceWeather), and never set by the player.
    const weather = currentRaceWeather();
    this.timeName = weather.time;
    this.weatherName = weather.weather;
    this.grip = 1;
    this.brake = 1;
    this.darkness = 0;
    // The wind the snow drifts on: the race's own (see src/wind.js), handed
    // to the environment as it is built, and null until then.
    this.windRef = null;
    // The weather's own wind, before its gusts: the race reads it every frame
    // to blow the gust across the fairway (in src/wind.js).
    this.windBase = 0.65;
    this.tmpColor = new THREE.Color();
    this.tmpColor2 = new THREE.Color();
    this.gateMats = null;
    this.headlightMaterial = null;
    this.headlightHalo = null;
    this.headlightHaloMaterial = null;
    // The flare the horn gives the headlamps, 1 at the toot and gone in a breath.
    this.lampFlash = 0;
    this.tailLightMaterial = null;
    this.brakeHalo = null;
    this.brakeHaloMaterial = null;
    this.brakeLit = false;
    this.beamGroup = null;
    this.beamMaterial = null;
    this.lampMaterial = null;
    this.lampHaloMaterial = null;
    // The mist of the weather Fog, as a share of the screen the mist reads
    // through: 0 in every other weather. The lighthouse and the lamps take
    // it with the darkness, so they glow through the haze by day too.
    this.mist = 0;
    // The storm: the flash now (0..1), how long ago it struck and when the
    // next bolt is due. The thunder is handed to the race's sound through
    // onThunder, or null when nothing listens (the replay, say), so no
    // flash ever comes without its thunder.
    this.onThunder = typeof options.onThunder === 'function' ? options.onThunder : null;
    this.flash = 0;
    this.flashTimer = -1;
    this.stormTimer = STORM_FIRST_MIN + Math.random() * (STORM_FIRST_MAX - STORM_FIRST_MIN);
    this.tmpDir = new THREE.Vector3();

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
    this.buildSnow();
    this.buildMist();
    this.buildBolt();
    if (options.gates) this.setGateMaterials(options.gates);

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

  /// Flakes of snow drifting down around the camera and across the course on
  /// the wind, each swaying as it falls and wrapping back round the box.
  buildSnow() {
    const positions = new Float32Array(SNOW_COUNT * 3);
    const offsets = new Float32Array(SNOW_COUNT * 3);
    const phases = new Float32Array(SNOW_COUNT);
    for (let i = 0; i < SNOW_COUNT; i++) {
      offsets[i * 3] = (Math.random() * 2 - 1) * 30;
      offsets[i * 3 + 1] = Math.random() * 54 - 22;
      offsets[i * 3 + 2] = (Math.random() * 2 - 1) * 30;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: '#ffffff',
      size: 0.36,
      map: flakeTexture(),
      transparent: true,
      opacity: 0.86,
      depthWrite: false
    }));
    points.visible = false;
    points.frustumCulled = false;
    this.root.add(points);
    this.snow = { points, offsets, positions, phases, time: 0 };
  }

  /// The wisps of sea mist drifting round the camera under the weather Fog:
  /// soft pale patches hung low over the course, wrapped round the camera
  /// like the snowflakes and carried on the same wind.
  buildMist() {
    const positions = new Float32Array(MIST_COUNT * 3);
    const offsets = new Float32Array(MIST_COUNT * 3);
    for (let i = 0; i < MIST_COUNT; i++) {
      offsets[i * 3] = (Math.random() * 2 - 1) * MIST_SPAN;
      offsets[i * 3 + 1] = -5 + Math.random() * 13;
      offsets[i * 3 + 2] = (Math.random() * 2 - 1) * MIST_SPAN;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      map: glowTexture(),
      color: '#eef4f4',
      size: MIST_SIZE,
      transparent: true,
      opacity: 0.075,
      depthWrite: false
    }));
    points.visible = false;
    points.frustumCulled = false;
    this.root.add(points);
    this.wisps = { points, offsets, positions };
  }

  /// The bolt of lightning the storm flashes across the sky: one ribbon of
  /// white light, built anew for every strike and turned to face the camera
  /// from where it stands, out in the sky inside the dome.
  buildBolt() {
    this.boltMaterial = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
      toneMapped: false
    });
    this.boltMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.boltMaterial);
    this.boltMesh.frustumCulled = false;
    // Over the cloud deck in the transparent pass, so the bolt shows across
    // the sky rather than hiding behind a cloud.
    this.boltMesh.renderOrder = 5;
    this.bolt = new THREE.Group();
    this.bolt.add(this.boltMesh);
    this.bolt.visible = false;
    this.root.add(this.bolt);
  }

  /// The race's wind, which the snowflakes drift on: called once the wind
  /// has been built, so the flakes blow across the course with the leaves.
  setWind(wind) {
    this.windRef = wind;
  }

  /// The cart's horn: the headlamps flare up for a breath, so the toot reads
  /// on the cart in broad daylight as well as after dark.
  flashHeadlights() {
    this.lampFlash = 1;
  }

  /// The cart's lights: the headlamps that burn on their own and throw a
  /// soft beam of light up the road, and the tail lamps that blaze red as
  /// brake lights while the brake is held. Called again whenever the cart is
  /// rebuilt (a new skin), since the old cart group, its materials and its
  /// lights are disposed with it.
  setCart(cart) {
    // One set of lights at a time: a cart swapped for another would otherwise
    // leave the old one glowing in its lamp sockets.
    if (this.headlightHalo) {
      this.headlightHalo.removeFromParent();
      this.headlightHalo.geometry.dispose();
      this.headlightHalo.material.dispose();
      this.headlightHalo = null;
    }
    if (this.brakeHalo) {
      this.brakeHalo.removeFromParent();
      this.brakeHalo.geometry.dispose();
      this.brakeHalo.material.dispose();
      this.brakeHalo = null;
    }
    if (this.beamGroup) {
      this.beamGroup.removeFromParent();
      for (const beam of this.beamGroup.children) beam.geometry.dispose();
      if (this.beamMaterial) {
        this.beamMaterial.map?.dispose();
        this.beamMaterial.dispose();
      }
      this.beamGroup = null;
      this.beamMaterial = null;
    }

    this.headlightMaterial = cart.headlightMaterial || null;
    this.tailLightMaterial = cart.tailLightMaterial || null;
    // A cart on its springs carries its lamps on its body, so the lights ride
    // with the body's parts rather than the wheels left on the ground.
    const body = cart.parts ?? cart.group;

    // The glow around each headlamp.
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(HEADLIGHT_POSITIONS.flat()), 3));
    this.headlightHaloMaterial = new THREE.PointsMaterial({
      map: glowTexture(),
      size: 1.6,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: '#fff0c0'
    });
    this.headlightHalo = new THREE.Points(glowGeo, this.headlightHaloMaterial);
    body.add(this.headlightHalo);

    // A cone of light from each headlamp, its point at the lamp and its wide
    // end out ahead of the cart, dipped a touch towards the road.
    this.beamMaterial = new THREE.MeshBasicMaterial({
      map: beamTexture(),
      color: '#fff3c8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false
    });
    const beamGeometry = new THREE.ConeGeometry(BEAM_RADIUS, BEAM_LENGTH, 14, 1, true);
    this.beamGroup = new THREE.Group();
    for (const [x, y, z] of HEADLIGHT_POSITIONS) {
      const beam = new THREE.Mesh(beamGeometry, this.beamMaterial);
      beam.rotation.x = -Math.PI / 2 + BEAM_TILT;
      beam.position.set(x, y - 0.04, z + BEAM_LENGTH / 2);
      this.beamGroup.add(beam);
    }
    body.add(this.beamGroup);

    // The brake lights' glow behind each tail lamp, lit while the brake is
    // held (see setBrakeLit).
    const brakeGeo = new THREE.BufferGeometry();
    brakeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TAIL_LIGHT_POSITIONS.flat()), 3));
    this.brakeHaloMaterial = new THREE.PointsMaterial({
      map: glowTexture(),
      size: 1.5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: '#ff2412'
    });
    this.brakeHalo = new THREE.Points(brakeGeo, this.brakeHaloMaterial);
    body.add(this.brakeHalo);

    this.applySettings();
  }

  /// The cart's lights at their places: the headlamps burn day and night and
  /// throw their beams up the road, brightest after dark; the tail lamps sit
  /// quiet red until the brake is held, when they blaze and glow behind the
  /// cart as brake lights.
  applyLights() {
    const glow = this.darkness;
    if (this.headlightMaterial && this.headlightHalo) {
      // The horn's flare: the lamps and their halos brighten for a breath, so
      // the toot reads on the cart in daylight as well as after dark.
      const flare = this.lampFlash;
      this.headlightMaterial.emissiveIntensity = 0.7 + glow * 1.9 + flare * 2.4;
      this.headlightHalo.material.opacity = Math.min(1, 0.16 + glow * 0.74 + flare * 0.8);
      this.headlightHalo.material.size = 1.6 + flare * 1.1;
    }
    if (this.beamMaterial) {
      this.beamMaterial.opacity = 0.05 + glow * 0.42 + this.lampFlash * 0.28;
    }
    const lit = this.brakeLit ? 1 : 0;
    if (this.tailLightMaterial) {
      this.tailLightMaterial.emissiveIntensity = 0.45 + lit * 2.6;
    }
    if (this.brakeHaloMaterial) {
      this.brakeHaloMaterial.opacity = lit * 0.9;
    }
  }

  /// Whether the brake lights are on: the tail lamps burn bright red and a
  /// glow hangs behind each of them while the brake is held, and settle back
  /// to their quiet red as it is let go.
  setBrakeLit(on) {
    const lit = Boolean(on);
    if (lit === this.brakeLit) return;
    this.brakeLit = lit;
    this.applyLights();
  }

  /// Fills the working settings from the time of day and the weather the
  /// race was rolled: the presets of the clock, then the weather's overlay.
  recompute() {
    copySettings(this.presets[this.timeName], this.work);
    applyOverlay(this.work, this.weatherName);
  }

  applySettings() {
    const s = this.work;
    // The flash of a bolt whitens the sky and lights the course up for a
    // breath, without touching the dark the lamps and gates read.
    const flash = this.flash;
    this.sun.color.copy(s.sunColor);
    this.sun.intensity = s.sunIntensity + flash * FLASH_SUN;
    this.sun.position.copy(s.sunDir).multiplyScalar(SUN_DISTANCE);
    this.ambient.color.copy(s.ambientColor);
    this.ambient.intensity = s.ambientIntensity + flash * FLASH_AMBIENT;

    this.root.background.copy(s.fogColor).lerp(WHITE, flash * 0.55);
    const fog = this.root.fog;
    fog.color.copy(s.fogColor).lerp(WHITE, flash * 0.3);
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
      if (flash > 0.002) this.tmpColor.lerp(WHITE, flash * 0.8);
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
    if (flash > 0.002) this.cloudMaterial.color.lerp(WHITE, flash * 0.6);
    this.cloudMaterial.opacity = this.weatherName === 'clear' || this.weatherName === 'windy' ? 0.58 : 0.94;

    // The stars come out with the dark, and a cloudy night hides them.
    const starry = this.weatherName === 'clear' || this.weatherName === 'windy' ? 1 : 0.12;
    this.starMaterial.opacity = Math.max(0, Math.min(1, s.darkness * 1.15 - 0.1)) * starry;

    const glow = s.darkness;
    this.darkness = glow;
    this.mist = this.weatherName === 'fog' ? 1 : 0;
    this.grip = s.grip;
    this.brake = s.brake;
    this.windBase = s.wind;
    if (this.lampMaterial) {
      this.lampMaterial.emissiveIntensity = 0.05 + glow * 2.25;
      this.lampHaloMaterial.opacity = glow * 0.9;
    }
    if (this.gateMats && this.gateMats.postMat) {
      this.gateMats.postMat.emissiveIntensity = glow * 1.3;
    }
    this.applyLights();
    this.rain.points.visible = this.weatherName === 'rain';
    this.snow.points.visible = this.weatherName === 'snow';
    this.wisps.points.visible = this.mist > 0;
  }

  /// The colours the sky is painted with this frame, copied into the two
  /// colours given: the ponds mirror them, since what a pond reflects is the
  /// sky above it.
  skyInto(top, horizon) {
    top.copy(this.work.skyTop);
    horizon.copy(this.work.skyHorizon);
  }

  update(dt) {
    if (this.lampFlash > 0) this.lampFlash = Math.max(0, this.lampFlash - dt / LAMP_FLASH_TIME);
    this.recompute();
    this.updateStorm(dt);
    this.applySettings();
    this.updateRain(dt);
    this.updateSnow(dt);
    this.updateMist(dt);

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

  /// The storm over the rain: the flash flickers out over a breath, and
  /// while it rains a bolt strikes now and then — its thunder rolled out to
  /// the race's sound later and softer the further off it struck, and the
  /// flash of it whitening the sky with the bolt across it. Every other
  /// weather stays as it was.
  updateStorm(dt) {
    if (this.flashTimer >= 0) {
      this.flashTimer += dt;
      if (this.flashTimer >= FLASH_TIME) {
        this.flashTimer = -1;
        this.flash = 0;
        this.bolt.visible = false;
        this.boltMaterial.opacity = 0;
      } else {
        this.flash = flashAt(this.flashTimer);
        this.boltMaterial.opacity = Math.min(1, 0.35 + this.flash * 0.9);
      }
    }
    if (this.weatherName !== 'rain' || !this.onThunder) return;
    this.stormTimer -= dt;
    if (this.stormTimer > 0) return;
    this.strike();
    this.stormTimer = STORM_GAP_MIN + Math.random() * (STORM_GAP_MAX - STORM_GAP_MIN);
  }

  /// One strike of the storm: a random way off — a far one more likely, and
  /// the further off the softer — whose thunder is handed to the sound the
  /// distance off delays, while the bolt of it flashes across the sky now.
  strike() {
    const distance = STRIKE_NEAR + Math.pow(Math.random(), 1.7) * (STRIKE_FAR - STRIKE_NEAR);
    const strength = Math.max(0.15, Math.min(1, 1.15 - distance / STRIKE_FAR));
    this.onThunder(distance / THUNDER_SPEED, strength);
    this.flashTimer = 0;
    this.flash = 1;
    this.placeBolt();
  }

  /// Sets a new bolt in the sky ahead of the camera, a few hundred metres
  /// off and turned to face it, so the flash reads as lightning across it.
  placeBolt() {
    const forward = this.camera.getWorldDirection(this.tmpDir);
    const yaw = Math.atan2(forward.x, forward.z) + (Math.random() * 2 - 1) * 0.75;
    const elevation = 0.14 + Math.random() * 0.2;
    const horizontal = Math.cos(elevation);
    this.tmpDir.set(
      Math.sin(yaw) * horizontal,
      Math.sin(elevation),
      Math.cos(yaw) * horizontal
    );
    const eye = this.camera.position;
    this.bolt.position.copy(eye).addScaledVector(this.tmpDir, BOLT_DISTANCE);
    this.bolt.lookAt(eye);
    this.boltMesh.geometry.dispose();
    this.boltMesh.geometry = this.boltGeometry();
    this.bolt.visible = true;
    this.boltMaterial.opacity = 1;
  }

  /// A jagged bolt of lightning in the plane of the sky: a main stroke
  /// zigzagging down with a branch or two forking from it, a thin ribbon
  /// that reads at a few hundred metres and narrows toward the ground.
  boltGeometry() {
    const height = BOLT_HEIGHT_MIN + Math.random() * (BOLT_HEIGHT_MAX - BOLT_HEIGHT_MIN);
    const main = [];
    const steps = 7 + Math.floor(Math.random() * 3);
    let x = (Math.random() * 2 - 1) * height * 0.12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (i > 0) x += (Math.random() * 2 - 1) * height * 0.13;
      x = Math.max(-height * 0.4, Math.min(height * 0.4, x));
      main.push(new THREE.Vector2(x, height * (0.5 - t)));
    }
    const triangles = [];
    addRibbon(triangles, main, height * 0.03);
    const forks = 1 + Math.floor(Math.random() * 2);
    for (let f = 0; f < forks; f++) {
      const from = 1 + Math.floor(Math.random() * (main.length - 3));
      const start = main[from];
      const side = Math.random() < 0.5 ? -1 : 1;
      const branch = [start];
      const forkSteps = 2 + Math.floor(Math.random() * 2);
      let bx = start.x;
      let by = start.y;
      for (let i = 0; i < forkSteps; i++) {
        bx += side * height * (0.06 + Math.random() * 0.12);
        by -= height * (0.07 + Math.random() * 0.06);
        branch.push(new THREE.Vector2(bx, by));
      }
      addRibbon(triangles, branch, height * 0.016);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(triangles, 3));
    return geometry;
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

  updateSnow(dt) {
    const snow = this.snow;
    const { points, offsets, positions, phases } = snow;
    if (!points.visible) return;
    snow.time += dt;
    const camera = this.camera.position;
    const wind = this.windRef;
    const dirX = wind ? wind.dirX : 1;
    const dirZ = wind ? wind.dirZ : 0;
    const strength = wind ? wind.strength : this.work.wind * 0.5;
    const blowX = dirX * strength * SNOW_DRIFT * dt;
    const blowZ = dirZ * strength * SNOW_DRIFT * dt;
    const fall = SNOW_FALL * dt;

    for (let i = 0; i < SNOW_COUNT; i++) {
      const j = i * 3;
      // The flake drifts on the wind and swings a little across it as it
      // comes down, so the fall reads as a flurry rather than as a slide.
      const sway = Math.sin(snow.time * 1.9 + phases[i]) * SNOW_SWAY * dt;
      offsets[j] += blowX - dirZ * sway;
      offsets[j + 1] -= fall;
      offsets[j + 2] += blowZ + dirX * sway;
      if (offsets[j] > 30) offsets[j] -= 60;
      else if (offsets[j] < -30) offsets[j] += 60;
      if (offsets[j + 2] > 30) offsets[j + 2] -= 60;
      else if (offsets[j + 2] < -30) offsets[j + 2] += 60;
      if (offsets[j + 1] < -22) offsets[j + 1] += 54;
      positions[j] = camera.x + offsets[j];
      positions[j + 1] = camera.y + offsets[j + 1];
      positions[j + 2] = camera.z + offsets[j + 2];
    }
    points.geometry.attributes.position.needsUpdate = true;
  }

  /// The mist wisps drift slowly across the course on the wind, wrapping
  /// round the camera the way the snowflakes do, so the fog banks past the
  /// lens rather than hanging as one still curtain.
  updateMist(dt) {
    const { points, offsets, positions } = this.wisps;
    if (!points.visible) return;
    const camera = this.camera.position;
    const wind = this.windRef;
    const dirX = wind ? wind.dirX : 1;
    const dirZ = wind ? wind.dirZ : 0;
    const strength = wind ? wind.strength : this.work.wind * 0.5;
    const drift = Math.max(0.3, strength) * MIST_DRIFT * dt;
    for (let i = 0; i < MIST_COUNT; i++) {
      const j = i * 3;
      offsets[j] += dirX * drift;
      offsets[j + 2] += dirZ * drift;
      if (offsets[j] > MIST_SPAN) offsets[j] -= MIST_SPAN * 2;
      else if (offsets[j] < -MIST_SPAN) offsets[j] += MIST_SPAN * 2;
      if (offsets[j + 2] > MIST_SPAN) offsets[j + 2] -= MIST_SPAN * 2;
      else if (offsets[j + 2] < -MIST_SPAN) offsets[j + 2] += MIST_SPAN * 2;
      positions[j] = camera.x + offsets[j];
      positions[j + 1] = camera.y + offsets[j + 1];
      positions[j + 2] = camera.z + offsets[j + 2];
    }
    points.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    // Nothing outside the scene graph is held: the sky, the clouds, the rain,
    // the snow, the mist and the lamps are all disposed with it.
  }
}

export function createEnvironment(root, camera, options) {
  return new Environment(root, camera, options);
}
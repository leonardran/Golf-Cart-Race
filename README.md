# Golf Cart Race

![Golf Cart Race icon](assets/icon.png)

A cheerful low-poly 3D golf-cart racing game that runs entirely in your browser.
Drive a golf cart around rolling golf courses, drift through corners, launch off
kicker ramps, race rival carts, and chase your own ghost — on a keyboard or by
touch, on a phone or on a desktop.

There is no build step and no install: it is plain HTML, CSS and ES modules with
[Three.js](https://threejs.org/) vendored right inside the project.

**Play now: <https://leonardran.github.io/Golf-Cart-Race/>**

## Features

- **Golf courses, not race tracks** — eight courses and a practice ground with rolling hills, sand
  bunkers, ponds that throw up a splash when a cart drives in, fences, trees,
  mowing stripes, greens with flags, a distant clubhouse, geese, golfers, and
  a shortcut that trades grip for distance.
- **A drivable cart** — acceleration, braking, reverse and speed-sensitive
  steering, with a cartoon monkey driver in a cap and polo shirt.
- **Arcade driving feel** — body roll, suspension dip and squat, drift with
  tyre smoke and skid marks, hill jumps, ramp jumps, wheelies and a drift-charged
  style meter that turns into a three-stage drift boost.
- **Boosting** — boost meter, glowing boost pads, collectible batteries scattered
  off the racing line, and lucky "?" blocks that hand out power-ups (Turbo Can,
  Power Cell, Magnet, Super Hop).
- **Races** — ten checkpoints in order, a race clock, start gantry with a
  three-two-one-GO countdown, rival AI carts with gentle rubber-banding, live
  position, results board and podium celebration — with the clubhouse behind it
  and fireworks over its roof after a win, or confetti and streamers from the
  roof in daylight; and a Replay of the finish on the results board that plays
  the race's last few seconds back from the low camera beside the track, with
  a play/pause switch, a timeline marked with the checkpoints and the speed
  readout.
- **Race modes** — Single race, a multi-course Championship with points
  standings and a champion, Time attack against the ghost of your best run, and
  Free drive with no clock and no rivals.
- **A living world** — morning, noon, sunset and night, clear, overcast and
  rainy weather, or a slow dynamic cycle; birdsong, wind, geese, rain that
  costs the cart grip and sets it sliding wide in the corners with lightning
  flashing across the sky and thunder rolling in later and softer the further
  off it struck, a motor hum that rises with speed, and a horn that blows a
  cheerful two-tone beep.
- **Records and progress** — per-course best times and splits, a library of
  recent races, a ghost of your best line, a trophy cabinet of cups and medals,
  and a Clubhouse pro shop that spends the style points you earn on new cart
  paints, driver caps, horn tones and cart liveries.
- **Tuning garage** — an upgrade workshop opened from the Clubhouse beside its
  shop: style points buy three levels each of Motor (top speed), Tyres (grip
  and drift) and Springs (landings and bumps), kept between sessions and
  carried into every race and the pitch.
- **Challenge board** — a noticeboard of three challenges at a time, opened from
  the start screen with `J` beside the clubhouse and trophy cabinet: bank drift
  bonuses, land ramp jumps, finish a race without hitting a tree and more, each
  with a bar that fills as the race goes and style points paid into the wallet
  when it is done, kept between sessions.
- **Records ledger** — every course's records on one ledger, opened from the
  start screen with `R` beside the challenges: a tab for each course, its best
  time in gold with the cart and driver it was set in, its fastest lap beside
  it, and a bar chart of every gate split against the best run, with a new
  best marked beside the time.
- **Plays everywhere** — full keyboard controls and on-screen touch controls
  (joystick, gas, brake, drift, boost, horn), minimap, three camera views and
  a pause menu.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Accelerate / reverse | `W` `S` or `↑` `↓` | Joystick up / down |
| Steer | `A` `D` or `←` `→` | Joystick left / right |
| Brake | `S` or `↓` | Brake button |
| Drift | Steer at speed; `F` (hold) when drift is on hold | Steer at speed; Drift button when on hold |
| Drift mode (always / on hold) | `G` | Ghost, tilt & assists screen |
| Lane assist | `L` | Ghost, tilt & assists screen |
| Boost | `Shift` (hold) | Boost button |
| Wheelie | `Space` | Floor the throttle from a standstill |
| Air trick | Steer in the air over a ramp | Joystick over a ramp |
| Horn | `H` | Horn button |
| Use power-up | `E` | Power-up button |
| Minimap | `M` or tap the map | Tap the map |
| Camera view | `V` | Camera button |
| Pause | `P` or `Esc` | Pause button |
| Restart | `R` | Restart button |
| Mute | `K` | Speaker button |
| Hide the on-screen controls | `B` | Eye button |

Menus work with a tap, a click, `Enter` / `Space`, and `Esc` goes back.

## Courses

| Course | Character |
| --- | --- |
| Rolling Hills | The classic gentle loop. |
| Pine Ridge | Long, sweeping and hilly. |
| Lakeside Links | Flat and fast around the water. |
| Sunset Dunes | Wide, open and golden. |
| Alpine Rise | High, steep and wooded. |
| Harbour Loop | Flat and fast beside the sea. |
| Cliffside Links | Tight and steep along the sea cliff. |
| Redrock Canyon | Tight and steep through the red rock. |
| Practice Ground | Every course feature to practise on. |

## Game modes

From the Series screen at the end of the race setup:

- **Single race** — one course, three rivals, full race.
- **Championship** — the same racers take on every course in turn; finishing
  places pay points, the standings are kept between races, and the final race
  crowns a champion.
- **Time attack** — your cart, your ghost and the clock, with no rivals.
- **Free drive** — no clock, no rivals, no records: just you, the course, the
  ramps and the drifts.
- **Drift trial** — no rivals and no clock: a run scored by the style points it
  banks, with the best trial score kept per course.
- **Pitch mini game** — the club knockout played with carts on the football
  field each course keeps in its grounds.

## Running locally

The game is served as plain static files. Any static file server works:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` straight from disk may be blocked by your browser's
module security rules — a local server avoids that.

## Project layout

```
index.html          import map, stylesheet and canvas/HUD containers
game.json           game metadata
styles/main.css     page styling, palette and HUD layout
assets/             game icon
src/
  main.js           renderer, camera and frame loop
  scene.js          Scene base class and SceneManager
  scenes/           Boot, Start, Play, Victory and Replay scenes
  course/           course layout, terrain, checkpoints, collisions, ramps, shortcut
  models/           cart, monkey and golfer builders plus paints, caps and liveries
  hud.js            on-screen buttons, readouts and cards
  controls.js       keyboard, joystick and touch input
  cameraView.js     the three chase camera views
  environment.js    sky, time of day, weather and lighting
  ambience.js       wind, birdsong, rain and engine sound
  birds.js/geese.js course wildlife
  boost.js/style.js drift, boosts, wheelies and the style score
  rivals.js/cup.js  rival AI, grid and championship standings
  ghost.js          best-run ghost recording and playback
  records.js/medals.js/cabinetScreen.js  per-course records, medals and the trophy cabinet
  shop.js/shopScreen.js/shopPreview.js   the Clubhouse pro shop
  garage.js/garageScreen.js  the tuning garage's three upgrade tracks and workshop
  challenges.js/challengeScreen.js  the challenge board of three challenges
  ledgerScreen.js   the records ledger of every course's best time and splits
  celebration.js    fireworks over the clubhouse, or confetti and streamers by day
  replay.js         the replay's last few seconds kept for the results board
  minimap.js, pauseMenu.js, startLights.js, skidMarks.js, ...  supporting systems
vendor/
  three/            Three.js r185 (MIT)
  symbols.js        Lucide icon set (ISC)
```

## Technology

- **Three.js r185** — vendored locally, loaded through an import map; no CDN,
  no bundler and no npm required.
- **Lucide icons** — the full symbol set is bundled for crisp HUD icons.
- Everything else — models, terrain, particles, sound, AI — is written in plain
  JavaScript right here in `src/`.

## Credits

Built with [Three.js](https://threejs.org/) (MIT License) and
[Lucide](https://lucide.dev/) icons (ISC License). Their license files live in
`vendor/`.

## License

[MIT](LICENSE) © 2026 leonardran

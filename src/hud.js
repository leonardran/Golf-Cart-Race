// The on-screen layer: buttons, readouts, anything the player reads or presses.
//
// Three renders geometry and nothing else — it has no text and no hit-testing,
// so a score drawn "in the game" would be a texture you cannot read at a glance
// and a button would be a raycast against a quad. Both are DOM elements here
// instead, sitting over the canvas in #hud. Raycasting stays for what it is
// actually good at: tapping objects in the world.

const hud = () => document.getElementById('hud');

/// A round touch button, positioned with CSS.
///
/// `icon` is a symbol name from src/icons.js — call registerIcons(['play'])
/// once at startup to publish each one as a CSS variable, and the button just
/// points at it and stays sharp at any size.
///
/// `parent` is the element the button is added to; the HUD layer by default.
///
/// `onPress` fires on pointerdown rather than click: a game control has to
/// respond the moment the thumb lands, and click waits for the release.
export function addButton({ icon, label, onPress, onRelease, style = {}, parent }) {
  const button = document.createElement('button');
  button.className = 'hud-button';
  button.type = 'button';
  if (icon) button.style.backgroundImage = `var(--icon-${icon})`;
  // Every control needs a name for VoiceOver even though it shows a symbol.
  button.setAttribute('aria-label', label ?? icon ?? 'button');
  Object.assign(button.style, style);

  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    // Without capture, a thumb that slides off the button never delivers its
    // pointerup and the control sticks down forever.
    button.setPointerCapture(event.pointerId);
    onPress?.(event);
  });

  if (onRelease) {
    for (const type of ['pointerup', 'pointercancel']) {
      button.addEventListener(type, (event) => onRelease(event));
    }
  }

  (parent ?? hud()).appendChild(button);
  return button;
}

/// A text pill button, for choices whose names matter — Easy, Standard, Pro.
/// `selected` fills it, so the current choice reads at a glance.
export function addChoice({ text, onPress, selected = false, style = {}, parent }) {
  const button = document.createElement('button');
  button.className = 'hud-choice';
  button.type = 'button';
  button.textContent = text;
  button.setAttribute('aria-label', text);
  if (selected) button.setAttribute('aria-pressed', 'true');
  Object.assign(button.style, style);

  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    onPress?.(event);
  });

  (parent ?? hud()).appendChild(button);
  return button;
}

/// A text readout — score, timer, lives.
export function addText(text, style = {}, parent) {
  const element = document.createElement('div');
  element.className = 'hud-text';
  element.textContent = text;
  Object.assign(element.style, { position: 'absolute', ...style });
  (parent ?? hud()).appendChild(element);
  return element;
}

/// A horizontal bar — boost meter, health. `set(value)` fills it, 0 to 1, and
/// only touches the DOM when the value has actually changed.
export function addMeter(style = {}) {
  const element = document.createElement('div');
  element.className = 'hud-meter';
  const fill = document.createElement('div');
  fill.className = 'hud-meter-fill';
  element.appendChild(fill);
  Object.assign(element.style, { position: 'absolute', ...style });
  hud().appendChild(element);

  let shown = -1;
  return {
    element,
    fill,
    set(value) {
      const v = Math.min(1, Math.max(0, value));
      if (Math.abs(v - shown) < 0.004) return;
      shown = v;
      fill.style.transform = `scaleX(${v})`;
    }
  };
}

/// Empties the layer. Call when a scene tears down, or its buttons outlive it.
export function clearHUD() {
  hud().replaceChildren();
}

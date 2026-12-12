import { pulse } from './haptic';
// One input layer for the whole site: keyboard, a real controller (Gamepad API, standard
// mapping) and presses on the 3D controller itself (mouse or touch) feed the same state, so the 3D pad, the test sheet and the bench
// all read one source.

export const BUTTONS = [
  'A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'SELECT', 'START', 'LS', 'RS', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'HOME',
] as const;
export type ButtonId = (typeof BUTTONS)[number];

/** Keys shown in the legend. Letters match the face buttons they press. */
const KEYMAP: Record<string, ButtonId> = {
  Space: 'A',
  KeyB: 'B',
  KeyX: 'X',
  KeyY: 'Y',
  KeyZ: 'LB',
  KeyC: 'RB',
  KeyQ: 'LT',
  KeyE: 'RT',
  ShiftLeft: 'SELECT',
  ShiftRight: 'SELECT',
  Enter: 'START',
  KeyF: 'LS',
  KeyH: 'RS',
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
  KeyM: 'HOME',
};
const STICK_KEYS: Record<string, [stick: 'l' | 'r', axis: 'x' | 'y', dir: 1 | -1]> = {
  KeyW: ['l', 'y', -1],
  KeyS: ['l', 'y', 1],
  KeyA: ['l', 'x', -1],
  KeyD: ['l', 'x', 1],
  KeyI: ['r', 'y', -1],
  KeyK: ['r', 'y', 1],
  KeyJ: ['r', 'x', -1],
  KeyL: ['r', 'x', 1],
};

export type Source = 'none' | 'keyboard' | 'gamepad' | 'pointer';

export interface InputState {
  /** 0..1 per button (triggers are analogue). */
  buttons: Record<ButtonId, number>;
  /** Sticks, -1..1, y down. */
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  source: Source;
  padName: string;
  canRumble: boolean;
  /** Controller report rate, Hz (0 when unknown). */
  reportHz: number;
  /** For pointer input: mouse or touch. */
  pointerKind: 'mouse' | 'touch';
}

const zero = () => Object.fromEntries(BUTTONS.map((b) => [b, 0])) as Record<ButtonId, number>;

export const input: InputState = {
  buttons: zero(),
  lx: 0,
  ly: 0,
  rx: 0,
  ry: 0,
  source: 'none',
  padName: '',
  canRumble: false,
  reportHz: 0,
  pointerKind: 'mouse',
};

// ---------------------------------------------------------------- on-screen presses
/** Presses and stick drags made on the 3D controller with a mouse or a finger. */
export const virt = {
  buttons: zero(),
  hold: { LT: false, RT: false },
  lt: 0,
  rt: 0,
  /** Stick targets while dragging; they spring back to centre on release. */
  tl: [0, 0] as [number, number],
  tr: [0, 0] as [number, number],
  l: [0, 0] as [number, number],
  r: [0, 0] as [number, number],
  dragging: { l: false, r: false },
  /** Last on-screen input, so other layers can tell a pointer press from a key or a pad. */
  lastAt: -1e9,
};

function claimPointer(kind: 'mouse' | 'touch') {
  virt.lastAt = performance.now();
  input.pointerKind = kind;
  if (input.source !== 'gamepad' && input.source !== 'pointer') setSource('pointer');
  else if (input.source === 'pointer') emit({ type: 'source' });
}

const pressedAt: Partial<Record<ButtonId, number>> = {};
const MIN_PRESS = 70;
export function virtualPress(id: ButtonId, on: boolean, kind: 'mouse' | 'touch' = 'mouse') {
  if (on) {
    claimPointer(kind);
    pressedAt[id] = performance.now();
  } else {
    // A fast click can press and release inside one frame; hold it long enough to be read.
    const held = performance.now() - (pressedAt[id] ?? 0);
    if (held < MIN_PRESS) {
      setTimeout(() => virtualPress(id, false), MIN_PRESS - held);
      return;
    }
  }
  if (id === 'LT' || id === 'RT') virt.hold[id] = on;
  else virt.buttons[id] = on ? 1 : 0;
}

export function virtualStick(side: 'l' | 'r', x: number, y: number, dragging: boolean, kind: 'mouse' | 'touch' = 'mouse') {
  if (dragging) claimPointer(kind);
  const m = Math.hypot(x, y);
  const k = m > 1 ? 1 / m : 1;
  const t = side === 'l' ? virt.tl : virt.tr;
  t[0] = x * k;
  t[1] = y * k;
  virt.dragging[side] = dragging;
}

const vb = (b: ButtonId) => (b === 'LT' ? virt.lt : b === 'RT' ? virt.rt : virt.buttons[b]);
const vOn = (s: [number, number]) => Math.abs(s[0]) > 0.002 || Math.abs(s[1]) > 0.002;

function stepVirtual() {
  virt.lt = virt.hold.LT ? Math.min(1, virt.lt + 0.09) : Math.max(0, virt.lt - 0.14);
  virt.rt = virt.hold.RT ? Math.min(1, virt.rt + 0.09) : Math.max(0, virt.rt - 0.14);
  for (const side of ['l', 'r'] as const) {
    const cur = side === 'l' ? virt.l : virt.r;
    const t = side === 'l' ? virt.tl : virt.tr;
    // Follow the finger exactly; spring home when it lets go.
    const k = virt.dragging[side] ? 1 : 0.28;
    cur[0] += (t[0] - cur[0]) * k;
    cur[1] += (t[1] - cur[1]) * k;
    if (!virt.dragging[side] && Math.hypot(cur[0], cur[1]) < 0.003) cur[0] = cur[1] = 0;
  }
}

type Listener = (e: { type: 'press' | 'release'; id: ButtonId; at: number } | { type: 'source' }) => void;
const listeners = new Set<Listener>();
export const onInput = (fn: Listener) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const emit: Listener = (e) => listeners.forEach((fn) => fn(e));

// ---------------------------------------------------------------- keyboard
const held = new Set<string>();
const keyButtons = zero();
/** Keyboard triggers ramp in, like a finger squeezing. */
let qRamp = 0;
let eRamp = 0;

/** Set by the page: whether Space and the arrows should be captured instead of scrolling. */
export const capture = { keys: false };

function setSource(s: Source) {
  if (input.source === s) return;
  input.source = s;
  emit({ type: 'source' });
}

function onKey(e: KeyboardEvent, down: boolean) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  const btn = KEYMAP[e.code];
  const stick = STICK_KEYS[e.code];
  if (!btn && !stick) return;
  // Space on a focused button should still click it.
  if (e.code === 'Space' && t?.closest('button, a')) return;
  if (capture.keys && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
  if (down) held.add(e.code);
  else held.delete(e.code);
  if (input.source !== 'gamepad') setSource('keyboard');
}

// ---------------------------------------------------------------- gamepad
let padIndex: number | null = null;
let lastStamp = 0;
let stampCount = 0;
let stampWindow = performance.now();
const prev = zero();

function readPad(): Gamepad | null {
  const pads = navigator.getGamepads?.() ?? [];
  if (padIndex !== null && pads[padIndex]) return pads[padIndex];
  for (const p of pads) if (p && p.connected) return (padIndex = p.index), p;
  return null;
}

const dz = (v: number) => (Math.abs(v) < 0.02 ? 0 : v);

function tick() {
  const now = performance.now();
  const pad = readPad();
  stepVirtual();
  for (const b of BUTTONS) keyButtons[b] = 0;
  for (const code of held) if (KEYMAP[code]) keyButtons[KEYMAP[code]] = 1;
  if (pad) {
    if (input.source !== 'gamepad') {
      input.padName = tidyName(pad.id);
      input.canRumble = !!(pad as Gamepad & { vibrationActuator?: unknown }).vibrationActuator;
      setSource('gamepad');
    }
    BUTTONS.forEach((b, i) => {
      const k = pad.buttons[i];
      input.buttons[b] = Math.max(k ? k.value || (k.pressed ? 1 : 0) : 0, keyButtons[b], vb(b));
    });
    input.lx = vOn(virt.l) ? virt.l[0] : dz(pad.axes[0] ?? 0);
    input.ly = vOn(virt.l) ? virt.l[1] : dz(pad.axes[1] ?? 0);
    input.rx = vOn(virt.r) ? virt.r[0] : dz(pad.axes[2] ?? 0);
    input.ry = vOn(virt.r) ? virt.r[1] : dz(pad.axes[3] ?? 0);
    if (pad.timestamp !== lastStamp) {
      lastStamp = pad.timestamp;
      stampCount++;
    }
    if (now - stampWindow >= 1000) {
      input.reportHz = Math.round((stampCount * 1000) / (now - stampWindow));
      stampCount = 0;
      stampWindow = now;
    }
  } else {
    if (input.source === 'gamepad') {
      padIndex = null;
      input.padName = '';
      input.canRumble = false;
      input.reportHz = 0;
      setSource(held.size ? 'keyboard' : 'none');
    }
    qRamp = held.has('KeyQ') ? Math.min(1, qRamp + 0.09) : Math.max(0, qRamp - 0.14);
    eRamp = held.has('KeyE') ? Math.min(1, eRamp + 0.09) : Math.max(0, eRamp - 0.14);
    for (const b of BUTTONS) input.buttons[b] = 0;
    for (const code of held) if (KEYMAP[code]) input.buttons[KEYMAP[code]] = 1;
    input.buttons.LT = qRamp;
    input.buttons.RT = eRamp;
    for (const b of BUTTONS) input.buttons[b] = Math.max(input.buttons[b], vb(b));
    let lx = 0, ly = 0, rx = 0, ry = 0;
    for (const code of held) {
      const s = STICK_KEYS[code];
      if (!s) continue;
      if (s[0] === 'l') s[1] === 'x' ? (lx += s[2]) : (ly += s[2]);
      else s[1] === 'x' ? (rx += s[2]) : (ry += s[2]);
    }
    const norm = (x: number, y: number) => {
      const m = Math.hypot(x, y);
      return m > 1 ? [x / m, y / m] : [x, y];
    };
    // Ease toward the target so keyboard sticks travel rather than teleport.
    const [tlx, tly] = norm(lx, ly);
    const [trx, try_] = norm(rx, ry);
    input.lx += (tlx - input.lx) * 0.25;
    input.ly += (tly - input.ly) * 0.25;
    input.rx += (trx - input.rx) * 0.25;
    input.ry += (try_ - input.ry) * 0.25;
    for (const k of ['lx', 'ly', 'rx', 'ry'] as const) if (Math.abs(input[k]) < 0.002) input[k] = 0;
    if (vOn(virt.l)) [input.lx, input.ly] = virt.l;
    if (vOn(virt.r)) [input.rx, input.ry] = virt.r;
  }
  for (const b of BUTTONS) {
    const on = input.buttons[b] > 0.5;
    const was = prev[b] > 0.5;
    if (on !== was) emit({ type: on ? 'press' : 'release', id: b, at: now });
    prev[b] = input.buttons[b];
  }
  requestAnimationFrame(tick);
}

function tidyName(id: string) {
  // "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)" -> "Xbox Wireless Controller"
  return id.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Controller';
}

export async function rumble(strong: number, weak: number, ms = 320) {
  pulse(strong, weak, ms);
  const pad = readPad() as (Gamepad & { vibrationActuator?: { playEffect: (t: string, p: object) => Promise<unknown> } }) | null;
  try {
    await pad?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak, startDelay: 0 });
  } catch {
    /* not every pad or browser supports it */
  }
}

let started = false;
export function startInput() {
  if (started) return;
  started = true;
  addEventListener('keydown', (e) => onKey(e, true));
  addEventListener('keyup', (e) => onKey(e, false));
  addEventListener('blur', () => held.clear());
  addEventListener('gamepadconnected', () => readPad());
  addEventListener('gamepaddisconnected', () => (padIndex = null));
  requestAnimationFrame(tick);
}

import { input, onInput, virt, type ButtonId } from './input';
import { live } from './store';

// Press-to-inspect. On the input station, whatever the tester touches, HG-1 lifts out
// of the jig and turns that part toward them, and a tag names it with a live reading.

export type FocusId = 'A' | 'B' | 'X' | 'Y' | 'DPAD' | 'LB' | 'RB' | 'LT' | 'RT' | 'STICK_L' | 'STICK_R' | 'MENU' | 'HOME';

interface Focus {
  code: string;
  name: string;
  /** Turn applied on top of the hero pose (radians), and how far it lifts toward the camera. */
  rx: number;
  ry: number;
  lift: number;
  /** Shift so the part, not the body, sits under the eye (scene units). */
  dx: number;
  dy: number;
}

export const FOCUS: Record<FocusId, Focus> = {
  LT: { code: 'LT', name: 'Left trigger', rx: 1.05, ry: 0.5, lift: 1.3, dx: 0.9, dy: -0.9 },
  RT: { code: 'RT', name: 'Right trigger', rx: 1.05, ry: -0.5, lift: 1.3, dx: -0.9, dy: -0.9 },
  LB: { code: 'LB', name: 'Left bumper', rx: 0.8, ry: 0.4, lift: 1.1, dx: 0.8, dy: -0.8 },
  RB: { code: 'RB', name: 'Right bumper', rx: 0.8, ry: -0.4, lift: 1.1, dx: -0.8, dy: -0.8 },
  A: { code: 'A', name: 'Face button A', rx: 0.12, ry: -0.42, lift: 1.4, dx: -1.1, dy: -0.15 },
  B: { code: 'B', name: 'Face button B', rx: 0.12, ry: -0.5, lift: 1.4, dx: -1.2, dy: -0.4 },
  X: { code: 'X', name: 'Face button X', rx: 0.12, ry: -0.36, lift: 1.4, dx: -0.9, dy: -0.4 },
  Y: { code: 'Y', name: 'Face button Y', rx: 0.2, ry: -0.42, lift: 1.4, dx: -1.1, dy: -0.7 },
  DPAD: { code: 'D-PAD', name: 'Directional pad', rx: -0.3, ry: 0.42, lift: 1.4, dx: 0.4, dy: 0.25 },
  STICK_L: { code: 'LS', name: 'Left stick', rx: -0.12, ry: 0.45, lift: 1.4, dx: 0.55, dy: -0.35 },
  STICK_R: { code: 'RS', name: 'Right stick', rx: -0.3, ry: -0.36, lift: 1.4, dx: -0.6, dy: 0.15 },
  MENU: { code: 'MENU', name: 'Start and select', rx: 0.3, ry: 0, lift: 1.2, dx: 0, dy: -0.6 },
  HOME: { code: 'HOME', name: 'Home and core window', rx: 0.25, ry: 0, lift: 1.5, dx: 0, dy: -0.25 },
};

const FROM_BUTTON: Partial<Record<ButtonId, FocusId>> = {
  A: 'A', B: 'B', X: 'X', Y: 'Y',
  UP: 'DPAD', DOWN: 'DPAD', LEFT: 'DPAD', RIGHT: 'DPAD',
  LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT',
  LS: 'STICK_L', RS: 'STICK_R',
  START: 'MENU', SELECT: 'MENU', HOME: 'HOME',
};

/** How long a part stays turned toward you after you let go. */
const HOLD_MS = 1600;

export const inspect = {
  id: null as FocusId | null,
  /** Last time the focused part was touched. */
  touched: 0,
  /** 0..1, eased in the scene: how far into the inspect pose we are. */
  w: 0,
  /** Screen position of the focused part (CSS px), written by the scene. */
  x: 0,
  y: 0,
  on: false,
  /** Pressed on screen: turn gently, so the part doesn't swing out from under the cursor. */
  soft: false,
};

const listeners = new Set<() => void>();
export const onFocus = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

function focus(id: FocusId) {
  inspect.touched = performance.now();
  inspect.soft = inspect.touched - virt.lastAt < 250;
  if (inspect.id === id) return;
  inspect.id = id;
  listeners.forEach((fn) => fn());
}

/** Whether the focused part is still being touched right now. */
function holding(id: FocusId) {
  const b = input.buttons;
  switch (id) {
    case 'DPAD':
      return b.UP + b.DOWN + b.LEFT + b.RIGHT > 0;
    case 'STICK_L':
      return b.LS > 0 || Math.hypot(input.lx, input.ly) > 0.2;
    case 'STICK_R':
      return b.RS > 0 || Math.hypot(input.rx, input.ry) > 0.2;
    case 'MENU':
      return b.START + b.SELECT > 0;
    default:
      return b[id] > 0.04;
  }
}

let started = false;
export function startInspect() {
  if (started) return;
  started = true;
  onInput((e) => {
    if (e.type !== 'press') return;
    const id = FROM_BUTTON[e.id];
    if (id) focus(id);
  });
  const loop = () => {
    // Analogue inputs inspect as soon as they move, before they cross a press threshold.
    if (Math.hypot(input.lx, input.ly) > 0.35) focus('STICK_L');
    else if (Math.hypot(input.rx, input.ry) > 0.35) focus('STICK_R');
    else if (input.buttons.LT > 0.15 && inspect.id !== 'LT' && input.buttons.LT >= input.buttons.RT) focus('LT');
    else if (input.buttons.RT > 0.15 && inspect.id !== 'RT' && input.buttons.RT > input.buttons.LT) focus('RT');

    if (inspect.id && holding(inspect.id)) inspect.touched = performance.now();
    if (inspect.id && performance.now() - inspect.touched > HOLD_MS && inspect.w < 0.02) {
      inspect.id = null;
      listeners.forEach((fn) => fn());
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/** Target weight for the inspect pose this frame: on while touched, off after the hold. */
export function inspectTarget() {
  if (!inspect.id) return 0;
  if (live.S > 0.85) return 0;
  return performance.now() - inspect.touched < HOLD_MS ? 1 : 0;
}

/** Live reading for the tag. */
export function reading(id: FocusId): string {
  const b = input.buttons;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const xy = (x: number, y: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}  ${y <= 0 ? '+' : '−'}${Math.abs(y).toFixed(2)}`;
  switch (id) {
    case 'LT':
    case 'RT':
      return `Travel ${pct(b[id])}`;
    case 'LB':
    case 'RB':
    case 'A':
    case 'B':
    case 'X':
    case 'Y':
    case 'HOME':
      return b[id] > 0.5 ? 'Contact closed' : 'Released';
    case 'DPAD': {
      const d = [b.UP && 'Up', b.DOWN && 'Down', b.LEFT && 'Left', b.RIGHT && 'Right'].filter(Boolean);
      return d.length ? d.join(' + ') : 'Centred';
    }
    case 'STICK_L':
      return b.LS > 0.5 ? 'Clicked' : `X/Y ${xy(input.lx, input.ly)}`;
    case 'STICK_R':
      return b.RS > 0.5 ? 'Clicked' : `X/Y ${xy(input.rx, input.ry)}`;
    case 'MENU':
      return b.START > 0.5 ? 'Start' : b.SELECT > 0.5 ? 'Select' : 'Released';
  }
}

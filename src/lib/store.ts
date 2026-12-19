import { useSyncExternalStore } from 'react';

export const STATIONS = [
  { id: 'input', label: 'Input' },
  { id: 'teardown', label: 'Teardown' },
  { id: 'fill', label: 'Fill' },
  { id: 'finish', label: 'Finish' },
  { id: 'bench', label: 'Bench' },
  { id: 'pass', label: 'Pass' },
] as const;
export type StationId = (typeof STATIONS)[number]['id'];

/**
 * Shell finishes. Plain anodises are one colour; the special runs carry a second colour and
 * a pattern drawn by the shell's shader (1 split mask, 2 living veins, 3 glowing cracks), and a tinted back.
 */
export const FINISHES = [
  { id: 'raw', name: 'Raw mercury', note: 'Polished bare metal', color: '#e3e7ea', accent: '#e3e7ea', back: '#16191c', pattern: 0, metalness: 1, roughness: 0.1, special: false },
  { id: 'champagne', name: 'Champagne', note: 'Brushed anodised brass', color: '#d9ba7c', accent: '#d9ba7c', back: '#16191c', pattern: 0, metalness: 1, roughness: 0.24, special: false },
  { id: 'graphite', name: 'Graphite', note: 'Hard-anodised, satin', color: '#30363c', accent: '#30363c', back: '#16191c', pattern: 0, metalness: 0.75, roughness: 0.36, special: false },
  { id: 'cobalt', name: 'Cobalt', note: 'Deep blue anodise', color: '#2c4f93', accent: '#2c4f93', back: '#16191c', pattern: 0, metalness: 0.8, roughness: 0.28, special: false },
  { id: 'merc', name: 'Merc', note: 'Crimson, blacked-out eyes', color: '#a0101c', accent: '#0b0c0e', back: '#0b0c0e', pattern: 1, metalness: 0.35, roughness: 0.34, special: true },
  { id: 'ichor', name: 'Ichor', note: 'Wet black, veins that pulse', color: '#060708', accent: '#d0142c', back: '#0a0b0d', pattern: 2, metalness: 0.45, roughness: 0.1, special: true },
  { id: 'magma', name: 'Magma', note: 'Obsidian, cracks that glow', color: '#0d0c0b', accent: '#ff5416', back: '#0c0b0a', pattern: 3, metalness: 0.2, roughness: 0.42, special: true },
] as const;
export type FinishId = (typeof FINISHES)[number]['id'];
/** What the controller wears when the page opens. */
const FIRST_FINISH: FinishId = 'ichor';

/** The checks on the test sheet, in print order. */
export const CHECKS = [
  { id: 'A', label: 'BTN_A' },
  { id: 'B', label: 'BTN_B' },
  { id: 'X', label: 'BTN_X' },
  { id: 'Y', label: 'BTN_Y' },
  { id: 'DPAD', label: 'D-PAD' },
  { id: 'BUMPERS', label: 'BUMPER L/R' },
  { id: 'LT', label: 'TRIG_L TRAVEL' },
  { id: 'RT', label: 'TRIG_R TRAVEL' },
  { id: 'STICK_L', label: 'STICK_L SWEEP' },
  { id: 'STICK_R', label: 'STICK_R SWEEP' },
  { id: 'START', label: 'START/SELECT' },
  { id: 'CLICK', label: 'STICK CLICK' },
] as const;
export type CheckId = (typeof CHECKS)[number]['id'];

export type Quality = 'full' | 'eco';

/** Continuous values, written by the scroll loop and read every frame. Never triggers renders. */
export const live = {
  progress: { input: 0, teardown: 0, fill: 0, finish: 0, bench: 0, pass: 0 } as Record<StationId, number>,
  /** The whole page as one number: station index + progress through it. */
  S: 0,
  /** Liquid overlay: 0 = no liquid, 1 = screen full, 2 = drained downward. */
  flood: 0,
  /** Seconds of the last finish change, for the pour. */
  pourAt: -10,
  pourFrom: FIRST_FINISH as FinishId,
  /** Pointer, -1..1. */
  px: 0,
  py: 0,
  /** Projected callout anchors (CSS px), written by the scene. */
  anchors: [] as { x: number; y: number; on: boolean }[],
  /** Whether the 3D stage should draw at all. */
  stageVisible: true,
  /** 0..1, how much the pad is being used right now (status LED, home ring). */
  activity: 0,
};

interface Discrete {
  station: StationId;
  finish: FinishId;
  quality: Quality;
  reduced: boolean;
  tested: Record<CheckId, number>;
  booted: boolean;
  /** Controller rumble for page events and combos. */
  haptics: boolean;
  /** Wireframe view of the controller's generated meshes. */
  xray: boolean;
  /** The controller is built and its shaders compiled. */
  sceneReady: boolean;
}

const subs = new Set<() => void>();
let state: Discrete = {
  station: 'input',
  finish: FIRST_FINISH,
  quality: 'full',
  reduced: false,
  tested: Object.fromEntries(CHECKS.map((c) => [c.id, 0])) as Record<CheckId, number>,
  booted: false,
  haptics: true,
  xray: false,
  sceneReady: false,
};

export const getState = () => state;
export function setState(patch: Partial<Discrete>) {
  state = { ...state, ...patch };
  subs.forEach((fn) => fn());
}
export function markTested(id: CheckId) {
  if (state.tested[id]) return;
  setState({ tested: { ...state.tested, [id]: performance.now() } });
}
export function setFinish(id: FinishId) {
  if (id === state.finish) return;
  live.pourFrom = state.finish;
  live.pourAt = performance.now() / 1000;
  setState({ finish: id });
}

const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => subs.delete(fn);
};
export function useStore<T>(pick: (s: Discrete) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state));
}

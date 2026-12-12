// Rumble made visible. Every rumble, real or not, is recorded here so the scene can show it:
// the resonance field behind HG-1, the shake, the spinning motor weights. Visitors without a
// controller see what a pad would make them feel.

export const buzz = {
  /** Current motor levels, 0..1, eased by the scene. */
  s: 0,
  w: 0,
  /** Requested levels and until when they hold (performance.now ms). */
  ts: 0,
  tw: 0,
  sUntil: 0,
  wUntil: 0,
  /** Last shockwave: when, and how strong. */
  shockAt: -1e9,
  shockAmp: 0,
};

export function pulse(strong: number, weak: number, ms: number) {
  const now = performance.now();
  if (strong > 0) {
    buzz.ts = now < buzz.sUntil ? Math.max(buzz.ts, strong) : strong;
    buzz.sUntil = Math.max(buzz.sUntil, now + ms);
  }
  if (weak > 0) {
    buzz.tw = now < buzz.wUntil ? Math.max(buzz.tw, weak) : weak;
    buzz.wUntil = Math.max(buzz.wUntil, now + ms);
  }
}

/** A single pressure ring out from the controller, for the big moments. */
export function shock(amp = 1) {
  buzz.shockAt = performance.now();
  buzz.shockAmp = Math.min(1, amp);
}

/** Eases the levels toward what is requested; call once per frame. */
export function stepBuzz(dt: number) {
  const now = performance.now();
  const s = now < buzz.sUntil ? buzz.ts : 0;
  const w = now < buzz.wUntil ? buzz.tw : 0;
  // Fast attack, slower release, like a motor spinning down.
  buzz.s += (s - buzz.s) * Math.min(1, dt * (s > buzz.s ? 40 : 7));
  buzz.w += (w - buzz.w) * Math.min(1, dt * (w > buzz.w ? 50 : 11));
}

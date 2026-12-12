import type Lenis from 'lenis';
import { pulse, shock } from './haptic';
import { input, onInput, rumble, type ButtonId } from './input';
import { CHECKS, FINISHES, STATIONS, getState, live, setState, type StationId } from './store';

// Drive the whole page from a controller, without the controller fighting the test.
//
// Two modes, decided by where you are:
//  - INSTRUMENT (the input station until every check has passed, and the bench): every control
//    is being measured, so nothing scrolls or clicks. Hold START for the next station, hold
//    SELECT for the previous one; a tap still counts as a test press.
//  - FREE (everywhere else): either stick scrolls, but only when pushed mostly up or down, past
//    a dead zone, and after it has come back to centre once since the mode changed. Scrolling
//    stops for a beat at the top of every station. The d-pad walks a focus ring, A clicks,
//    B backs out. Hold START or SELECT still steps a whole station.
// Only a real gamepad drives this; keyboard keeps the browser's own scrolling and focus.

export type NavMode = 'instrument' | 'free';

const HOLD_MS = 600;
const DEAD = 0.28;
const MAX_SPEED = 1700; // px/s at full stick
const DETENT_MS = 480;

export const nav = {
  mode: 'instrument' as NavMode,
  /** Hold-to-step progress, 0..1, and which way. */
  hold: 0,
  holdDir: 0 as -1 | 0 | 1,
  /** Last combo or event to name on screen. */
  toast: '',
  toastAt: 0,
};

const listeners = new Set<() => void>();
export const onNav = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const notify = () => listeners.forEach((fn) => fn());

let lenis: Lenis | null = null;
export const setScroller = (l: Lenis | null) => (lenis = l);

const scrollY = () => (lenis ? lenis.scroll : window.scrollY);
function scrollTo(y: number, glide = true) {
  const max = document.documentElement.scrollHeight - innerHeight;
  const t = Math.min(max, Math.max(0, y));
  if (lenis) lenis.scrollTo(t, glide ? { duration: 1.3 } : { immediate: true, force: true });
  else window.scrollTo({ top: t, behavior: glide && !getState().reduced ? 'smooth' : 'auto' });
}
const sectionTop = (id: StationId) => {
  const el = document.getElementById(id)!;
  return el.getBoundingClientRect().top + window.scrollY;
};

/**
 * Where a jump to a station should land. Pass opens under liquid, so a jump lands after the
 * drain, with the certificate stamped, rather than in a screen full of mercury.
 */
/** A smooth jump through the page's scroller, for the HMI and anything else that steers. */
export const glideTo = (y: number) => scrollTo(y);

export function restTop(id: StationId) {
  const top = sectionTop(id);
  if (id !== 'pass') return top;
  const flood = document.querySelector<HTMLElement>('[data-flood]');
  return flood ? top + (flood.offsetHeight - innerHeight) * 0.42 : top;
}

// ---------------------------------------------------------------- haptics
const pad = () => input.source === 'gamepad';
/** Every rumble is shown on screen; it reaches the hands only with a pad and haptics on. */
function feel(strong: number, weak: number, ms: number) {
  const s = Math.min(1, strong);
  const w = Math.min(1, weak);
  if (pad() && getState().haptics) void rumble(s, w, ms);
  else pulse(s, w, ms);
}
function pattern(steps: [number, number, number][]) {
  let t = 0;
  for (const [s, w, ms] of steps) {
    setTimeout(() => feel(s, w, ms), t);
    t += ms + 40;
  }
}
function say(text: string) {
  nav.toast = text;
  nav.toastAt = performance.now();
  notify();
}

// ---------------------------------------------------------------- focus ring
const FOCUSABLE = 'a[href], button:not([disabled]), summary, input:not([disabled]), [tabindex]:not([tabindex="-1"])';
let focused: HTMLElement | null = null;

function visible(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  // The top bar sits over the page, so its own controls are always in reach.
  const bar = !!el.closest('.hmi');
  if (!bar && (r.bottom < 60 || r.top > innerHeight - 8 || r.right < 0 || r.left > innerWidth)) return false;
  if (el.closest('[aria-hidden="true"], [inert]')) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.1;
}
function setFocus(el: HTMLElement | null) {
  if (focused) delete focused.dataset.padfocus;
  focused = el;
  if (!el) return;
  el.dataset.padfocus = '1';
  el.focus({ preventScroll: true });
  feel(0, 0.18, 24);
}
function clearFocus() {
  if (focused) delete focused.dataset.padfocus;
  focused = null;
}

/** Spatial move: the nearest focusable in that direction, weighted against sideways drift. */
function moveFocus(dx: number, dy: number) {
  const all = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
  if (!all.length) return false;
  const from = focused && visible(focused) ? focused.getBoundingClientRect() : null;
  if (!from) {
    // First press: start at whatever is nearest the middle of the screen.
    const cx = innerWidth / 2;
    const cy = innerHeight / 2;
    const best = all.reduce((a, b) => (dist(b, cx, cy) < dist(a, cx, cy) ? b : a));
    setFocus(best);
    return true;
  }
  const fx = from.left + from.width / 2;
  const fy = from.top + from.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of all) {
    if (el === focused) continue;
    const r = el.getBoundingClientRect();
    const ex = r.left + r.width / 2;
    const ey = r.top + r.height / 2;
    const along = (ex - fx) * dx + (ey - fy) * dy;
    if (along <= 4) continue;
    const across = Math.abs((ex - fx) * dy - (ey - fy) * dx);
    const score = along + across * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) setFocus(best);
  return !!best;
}
const dist = (el: HTMLElement, x: number, y: number) => {
  const r = el.getBoundingClientRect();
  return Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
};

// ---------------------------------------------------------------- state
const allPassed = () => CHECKS.every((c) => getState().tested[c.id]);
function modeFor(station: StationId): NavMode {
  if (station === 'bench') return 'instrument';
  if (station === 'input' && !allPassed()) return 'instrument';
  return 'free';
}

/** The station whose top has reached the top of the screen. */
function atStation(): StationId {
  let id: StationId = STATIONS[0].id;
  for (const st of STATIONS) if (document.getElementById(st.id)!.getBoundingClientRect().top <= 2) id = st.id;
  return id;
}

/**
 * Hold START / SELECT: a page at a time inside a long station, always showing its end before
 * leaving it, and landing on station tops.
 */
function step(dir: -1 | 1) {
  const y = scrollY();
  const vh = innerHeight;
  const tops = STATIONS.map((st) => ({ st, top: sectionTop(st.id) }));
  const ci = tops.reduce((acc, t, i) => (t.top <= y + 4 ? i : acc), 0);
  let target: number;
  let label: string;
  if (dir > 0) {
    const next = tops[ci + 1];
    const end = next ? next.top - vh : document.documentElement.scrollHeight - vh;
    if (y < end - 4) {
      target = Math.min(end, y + vh * 0.8);
      label = 'Page down';
    } else if (next) {
      target = restTop(next.st.id);
      label = `Next · ${next.st.label}`;
    } else return;
  } else {
    const cur = tops[ci];
    if (y > cur.top + 4) {
      target = Math.max(cur.top, y - vh * 0.8);
      label = target === cur.top ? `Top · ${cur.st.label}` : 'Page up';
    } else if (ci > 0) {
      target = tops[ci - 1].top;
      label = `Back · ${tops[ci - 1].st.label}`;
    } else return;
  }
  clearFocus();
  scrollTo(target);
  feel(0.35, 0.15, 90);
  say(label);
}

/**
 * The bench owns every control, so nothing can scroll it. Where it doesn't fit the screen
 * (a short laptop), the page follows the hands instead: press a button and the button strip
 * comes into view; move a stick or squeeze a trigger and the dials do.
 */
const HUD_RESERVE = 84;
let followAt = 0;
function benchFollow(part: 'dials' | 'buttons') {
  const now = performance.now();
  if (now - followAt < 650) return;
  const sec = document.getElementById('bench');
  const card = sec?.querySelector<HTMLElement>(part === 'dials' ? '.bench__stick' : '.bench__buttons');
  if (!sec || !card) return;
  const hmi = document.querySelector('.hmi')?.getBoundingClientRect().bottom ?? 60;
  const r = card.getBoundingClientRect();
  const room = innerHeight - HUD_RESERVE;
  if (r.top >= hmi && r.bottom <= room) return;
  const y = scrollY();
  const top = sectionTop('bench');
  const target = part === 'dials' ? Math.max(top, y + r.top - hmi - 16) : Math.max(top, y + r.bottom - room);
  if (Math.abs(target - y) < 24) return;
  followAt = now;
  scrollTo(target);
}

let started = false;
export function startPadNav() {
  if (started) return;
  started = true;

  let armed = false;
  let vel = 0;
  let detentUntil = 0;
  let holdStart = 0;
  let holdBtn: 'START' | 'SELECT' | null = null;
  let holdDone = false;
  let holdRepeat = 0;
  let lastY = window.scrollY;
  let tickAcc = 0;
  let lastTick = 0;
  let lastStation = getState().station;
  let lastTeardownStep = -1;
  let lastFlood = 0;
  let lastPassed = 0;
  let lastFinish = getState().finish;
  let squeezeAt = 0;
  let squeezed = false;
  let lastTriggerFeel = 0;
  const pressedAt: Partial<Record<ButtonId, number>> = {};

  onInput((e) => {
    if (e.type === 'source') {
      notify();
      return;
    }
    if (e.type === 'release') {
      if ((e.id === 'START' || e.id === 'SELECT') && holdBtn === e.id) {
        // A quick tap of View (not a hold) switches X-ray, wherever the sticks are free.
        if (e.id === 'SELECT' && !holdDone && e.at - holdStart < 350 && nav.mode === 'free') toggleXray();
        holdBtn = null;
        nav.hold = 0;
        nav.holdDir = 0;
      }
      return;
    }
    const id = e.id;
    pressedAt[id] = e.at;
    const near = (o: ButtonId) => (pressedAt[o] ?? -1e9) > e.at - 160;

    // Combos, everywhere.
    if (id === 'Y' && input.buttons.LB > 0.5 && input.buttons.RB > 0.5) {
      toggleXray();
      return;
    }
    if ((id === 'LB' && near('RB')) || (id === 'RB' && near('LB'))) {
      feel(0.7, 0.35, 140);
      shock(0.5);
      say('Combo · Clamp');
    } else if ((id === 'LS' && near('RS')) || (id === 'RS' && near('LS'))) {
      pattern([[1, 0, 110], [0, 1, 110], [0.8, 0, 100], [0, 0.8, 100], [0.4, 0.4, 160]]);
      shock(0.8);
      say('Combo · Core slosh');
    } else if ((id === 'X' && near('Y')) || (id === 'Y' && near('X'))) {
      pattern([[0.8, 0.2, 70], [0, 0, 120], [0.55, 0.15, 60]]);
      shock(0.45);
      setTimeout(() => shock(0.3), 190);
      say('Combo · Heartbeat');
    } else if ((id === 'START' && near('SELECT')) || (id === 'SELECT' && near('START'))) {
      holdBtn = null;
      nav.hold = 0;
      if (getState().station === 'bench') {
        document.querySelector<HTMLButtonElement>('.bench [data-reset]')?.click();
        feel(0.3, 0.3, 120);
        say('Bench reset');
      }
      return;
    }

    // Everything below drives the page, and only a real pad does that.
    if (!pad()) return;

    if (id === 'START' || id === 'SELECT') {
      holdBtn = id;
      holdStart = e.at;
      holdDone = false;
      nav.holdDir = id === 'START' ? 1 : -1;
      return;
    }

    if (nav.mode !== 'free') {
      if (getState().station === 'bench' && id !== 'LT' && id !== 'RT' && id !== 'LS' && id !== 'RS') benchFollow('buttons');
      return;
    }

    // Focus ring and clicks.
    if (id === 'UP' || id === 'DOWN' || id === 'LEFT' || id === 'RIGHT') {
      const [dx, dy] = id === 'UP' ? [0, -1] : id === 'DOWN' ? [0, 1] : id === 'LEFT' ? [-1, 0] : [1, 0];
      if (!moveFocus(dx, dy) && dy) {
        clearFocus();
        scrollTo(scrollY() + dy * innerHeight * 0.7);
      }
    } else if (id === 'A' && focused && visible(focused)) {
      feel(0.25, 0.25, 50);
      focused.click();
    } else if (id === 'B') {
      const open = focused?.closest('details[open]') ?? document.querySelector('details[open]');
      if (open) {
        (open as HTMLDetailsElement).open = false;
        setFocus(open.querySelector('summary'));
      } else clearFocus();
    } else if (id === 'Y' && getState().station === 'finish') {
      const i = FINISHES.findIndex((f) => f.id === getState().finish);
      document.querySelectorAll<HTMLButtonElement>('.tank')[(i + 1) % FINISHES.length]?.click();
    }
  });

  let last = performance.now();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const s = getState();

    // Mode follows the station whose top you have reached.
    const here = atStation();
    const mode = modeFor(here);
    if (mode !== nav.mode) {
      // Drifted into an instrument station mid-scroll: settle on its top rather than stop halfway.
      if (mode === 'instrument' && Math.abs(vel) > 1) scrollTo(sectionTop(here));
      nav.mode = mode;
      armed = false;
      vel = 0;
      if (mode === 'instrument') clearFocus();
      notify();
    }

    // Hold to step.
    if (holdBtn && pad()) {
      nav.hold = Math.min(1, (now - holdStart) / HOLD_MS);
      // Fires once at the hold, then repeats every 0.9 s while still held.
      if (nav.hold >= 1 && (!holdDone || now - holdRepeat > 900)) {
        holdDone = true;
        holdRepeat = now;
        step(holdBtn === 'START' ? 1 : -1);
      }
    }

    if (pad() && mode === 'instrument' && here === 'bench' && !holdBtn) {
      const moving = Math.hypot(input.lx, input.ly) > 0.5 || Math.hypot(input.rx, input.ry) > 0.5;
      if (moving || input.buttons.LT > 0.25 || input.buttons.RT > 0.25) benchFollow('dials');
    }

    // Stick scroll.
    const ly = input.ly;
    const ry = input.ry;
    const y = Math.abs(ly) > Math.abs(ry) ? ly : ry;
    const x = Math.abs(ly) > Math.abs(ry) ? input.lx : input.rx;
    const centred = Math.hypot(input.lx, input.ly) < 0.2 && Math.hypot(input.rx, input.ry) < 0.2;
    if (mode === 'free' && centred) armed = true;
    let want = 0;
    if (pad() && mode === 'free' && armed && Math.abs(y) > DEAD && Math.abs(y) > Math.abs(x) * 1.4) {
      const m = (Math.abs(y) - DEAD) / (1 - DEAD);
      want = Math.sign(y) * Math.pow(m, 1.7) * MAX_SPEED;
    }
    if (now < detentUntil) want = 0;
    vel += (want - vel) * Math.min(1, dt * (want ? 9 : 14));
    if (Math.abs(vel) > 1) {
      if (focused) clearFocus();
      const from = scrollY();
      let to = from + vel * dt;
      // Detent: stop at the top of the next station, then carry on if the stick stays pushed.
      for (const st of STATIONS) {
        const top = sectionTop(st.id);
        if ((from < top - 1 && to >= top) || (from > top + 1 && to <= top)) {
          to = top;
          vel = 0;
          detentUntil = now + DETENT_MS;
          // Driving into an instrument station: stop there; the sticks are measured from here.
          if (modeFor(st.id) === 'instrument') armed = false;
          break;
        }
      }
      scrollTo(to, false);
    }

    // ---- haptics that follow the page, whatever scrolled it
    const sy = window.scrollY;
    const d = Math.abs(sy - lastY);
    lastY = sy;
    if (d < innerHeight) tickAcc += d;
    if (tickAcc > 150 && now - lastTick > 70) {
      tickAcc = 0;
      lastTick = now;
      feel(0, 0.12, 22);
    }
    if (s.station !== lastStation) {
      lastStation = s.station;
      feel(0.5, 0.25, 110);
      shock(0.3);
    }
    const tp = live.progress.teardown;
    const tstep = tp > 0 && tp < 1 ? Math.floor(tp * 8) : -1;
    if (tstep !== lastTeardownStep) {
      if (tstep > 0) feel(0.22, 0.45, 55);
      lastTeardownStep = tstep;
    }
    const fl = live.flood;
    const df = Math.abs(fl - lastFlood);
    lastFlood = fl;
    if (fl > 0.02 && fl < 1.98 && df > 0.002 && now - lastTick > 60) {
      lastTick = now;
      feel(0.08, Math.min(0.6, df * 40), 80);
    }
    if (s.finish !== lastFinish) {
      lastFinish = s.finish;
      pattern([[0.1, 0.55, 420], [0.05, 0.25, 380]]);
      say(`Pour · ${FINISHES.find((f) => f.id === s.finish)!.name}`);
    }
    const passed = CHECKS.filter((c) => s.tested[c.id]).length;
    if (passed !== lastPassed) {
      if (passed > lastPassed) {
        if (passed === CHECKS.length) {
          pattern([[0.6, 0.6, 120], [0, 0, 60], [0.6, 0.6, 120], [0, 0, 60], [1, 1, 260]]);
          setTimeout(() => shock(1), 360);
          say('All checks passed · sticks now scroll');
        } else feel(0.2, 0.2, 50);
      }
      lastPassed = passed;
    }

    // Triggers you can feel, and a full squeeze combo.
    const lt = input.buttons.LT;
    const rt = input.buttons.RT;
    if ((lt > 0.08 || rt > 0.08) && now - lastTriggerFeel > 80) {
      lastTriggerFeel = now;
      feel(lt * 0.45, rt * 0.45, 100);
    }
    if (lt > 0.95 && rt > 0.95) {
      if (!squeezeAt) squeezeAt = now;
      if (!squeezed && now - squeezeAt > 300) {
        squeezed = true;
        feel(1, 1, 420);
        shock(1);
        say('Combo · Full squeeze');
      }
    } else {
      squeezeAt = 0;
      squeezed = false;
    }
  };
  requestAnimationFrame(loop);
}

export const toggleHaptics = () => setState({ haptics: !getState().haptics });

export function toggleXray() {
  const on = !getState().xray;
  setState({ xray: on });
  shock(on ? 0.6 : 0.3);
  say(on ? 'X-ray · built from code' : 'X-ray off');
}

/** The combos, for the key map. */
export const COMBOS: [string, string][] = [
  ['LB + RB', 'Clamp'],
  ['LS + RS click', 'Core slosh'],
  ['X + Y', 'Heartbeat'],
  ['LT + RT, all the way', 'Full squeeze'],
  ['Tap View', 'X-ray'],
  ['Hold LB + RB, press Y', 'X-ray, even on the bench'],
  ['Start + Select', 'Reset the bench'],
];

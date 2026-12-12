import { useEffect, useRef, useState } from 'react';
import { BUTTONS, type ButtonId, input, onInput, rumble } from '../lib/input';

// A real gamepad tester. Everything shown is measured from the operator's own device
// (or keyboard), nothing is simulated.

const BUCKETS = 48;
type StickStats = { reach: Float32Array; rest: number[]; trail: [number, number][] };
const newStats = (): StickStats => ({ reach: new Float32Array(BUCKETS), rest: [], trail: [] });

function drawStick(c: CanvasRenderingContext2D, size: number, x: number, y: number, s: StickStats) {
  const r = size / 2 - 14;
  const cx = size / 2;
  c.clearRect(0, 0, size, size);
  c.lineWidth = 1;
  c.strokeStyle = 'rgba(37,35,30,.18)';
  for (let k = 1; k <= 4; k++) {
    c.beginPath();
    c.arc(cx, cx, (r * k) / 4, 0, Math.PI * 2);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(cx - r, cx);
  c.lineTo(cx + r, cx);
  c.moveTo(cx, cx - r);
  c.lineTo(cx, cx + r);
  c.stroke();
  // Reach outline: how far the stick got at each angle.
  let seen = 0;
  c.beginPath();
  for (let i = 0; i <= BUCKETS; i++) {
    const v = s.reach[i % BUCKETS];
    if (v > 0) seen++;
    const a = ((i % BUCKETS) / BUCKETS) * Math.PI * 2;
    const px = cx + Math.cos(a) * r * Math.min(v, 1.15);
    const py = cx + Math.sin(a) * r * Math.min(v, 1.15);
    i === 0 ? c.moveTo(px, py) : c.lineTo(px, py);
  }
  if (seen > 3) {
    c.fillStyle = 'rgba(242,194,0,.28)';
    c.fill();
    c.strokeStyle = '#b38f00';
    c.lineWidth = 1.5;
    c.stroke();
  }
  // Trail.
  c.strokeStyle = 'rgba(37,35,30,.5)';
  c.lineWidth = 1.5;
  c.beginPath();
  s.trail.forEach(([tx, ty], i) => {
    const px = cx + tx * r;
    const py = cx + ty * r;
    i === 0 ? c.moveTo(px, py) : c.lineTo(px, py);
  });
  c.stroke();
  c.fillStyle = '#11161a';
  c.beginPath();
  c.arc(cx + x * r, cx + y * r, 7, 0, Math.PI * 2);
  c.fill();
}

function track(s: StickStats, x: number, y: number) {
  const m = Math.hypot(x, y);
  if (m > 0.3) {
    const a = (Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2);
    const b = Math.round((a / (Math.PI * 2)) * BUCKETS) % BUCKETS;
    s.reach[b] = Math.max(s.reach[b], m);
  } else {
    s.rest.push(m);
    if (s.rest.length > 90) s.rest.shift();
  }
  s.trail.push([x, y]);
  if (s.trail.length > 70) s.trail.shift();
}

function summary(s: StickStats) {
  const visited = Array.from(s.reach).filter((v) => v > 0);
  const circ = visited.length >= BUCKETS * 0.75 ? (visited.reduce((a, v) => a + Math.abs(1 - Math.min(v, 1.2)), 0) / visited.length) * 100 : null;
  const drift = s.rest.length > 20 ? (s.rest.reduce((a, v) => a + v, 0) / s.rest.length) * 100 : null;
  return { circ, drift, coverage: Math.round((visited.length / BUCKETS) * 100) };
}

const LABEL: Record<ButtonId, string> = {
  A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', SELECT: 'Select', START: 'Start',
  LS: 'L3', RS: 'R3', UP: 'Up', DOWN: 'Down', LEFT: 'Left', RIGHT: 'Right', HOME: 'Home',
};

export function Bench() {
  const [, force] = useState(0);
  const sticks = useRef({ l: newStats(), r: newStats() });
  const canvases = { l: useRef<HTMLCanvasElement>(null), r: useRef<HTMLCanvasElement>(null) };
  const read = useRef<HTMLDivElement>(null);
  const btnEls = useRef<Partial<Record<ButtonId, HTMLLIElement | null>>>({});
  const counts = useRef<Record<string, { n: number; down: number; last: number }>>({});
  const trig = { LT: useRef<HTMLDivElement>(null), RT: useRef<HTMLDivElement>(null) };
  const trigMax = useRef({ LT: 0, RT: 0 });
  const gaps = useRef<number[]>([]);
  const lastPress = useRef(0);

  useEffect(() => onInput((e) => e.type === 'source' && force((n) => n + 1)), []);

  useEffect(
    () =>
      onInput((e) => {
        if (e.type === 'source') return;
        const c = (counts.current[e.id] ??= { n: 0, down: 0, last: 0 });
        if (e.type === 'press') {
          c.n++;
          c.down = e.at;
          if (lastPress.current) {
            gaps.current.push(e.at - lastPress.current);
            if (gaps.current.length > 12) gaps.current.shift();
          }
          lastPress.current = e.at;
        } else c.last = Math.round(e.at - c.down);
      }),
    [],
  );

  useEffect(() => {
    let raf = 0;
    const dpr = Math.min(devicePixelRatio, 2);
    // Sized from the layout, and again whenever it changes (a pad arriving switches the bench
    // to its one-screen layout, which shrinks the dials).
    const ctx = (['l', 'r'] as const).map((k) => {
      const cv = canvases[k].current!;
      return { k, cv, c: cv.getContext('2d')!, size: 0 };
    });
    const fit = () => {
      for (const o of ctx) {
        const size = o.cv.clientWidth || 240;
        if (size === o.size) continue;
        o.size = size;
        o.cv.width = size * dpr;
        o.cv.height = size * dpr;
        o.c.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ctx.forEach((o) => ro.observe(o.cv));
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const rect = read.current?.closest('section')?.getBoundingClientRect();
      if (rect && (rect.bottom < 0 || rect.top > innerHeight)) return;
      track(sticks.current.l, input.lx, input.ly);
      track(sticks.current.r, input.rx, input.ry);
      for (const { k, c, size } of ctx) drawStick(c, size, k === 'l' ? input.lx : input.rx, k === 'l' ? input.ly : input.ry, sticks.current[k]);
      for (const t of ['LT', 'RT'] as const) {
        const v = input.buttons[t];
        trigMax.current[t] = Math.max(trigMax.current[t], v);
        const el = trig[t].current;
        if (el) {
          el.style.setProperty('--v', String(v));
          el.style.setProperty('--max', String(trigMax.current[t]));
          el.querySelector('output')!.textContent = `${Math.round(v * 100)}%`;
        }
      }
      for (const b of BUTTONS) {
        const el = btnEls.current[b];
        if (!el) continue;
        el.dataset.on = input.buttons[b] > 0.5 ? '1' : '0';
        const c = counts.current[b];
        const n = el.querySelector('small');
        if (n) n.textContent = c ? `${c.n}×\n${c.last ? `${c.last} ms` : '—'}` : '—';
      }
      const L = summary(sticks.current.l);
      const R = summary(sticks.current.r);
      const g = gaps.current.filter((x) => x < 400);
      const fastest = g.length ? Math.round(Math.min(...g)) : null;
      const set = (id: string, v: string) => {
        const el = read.current?.querySelector(`[data-k="${id}"]`);
        if (el) el.textContent = v;
      };
      set('lx', input.lx.toFixed(3));
      set('ly', input.ly.toFixed(3));
      set('rx', input.rx.toFixed(3));
      set('ry', input.ry.toFixed(3));
      set('ldrift', L.drift === null ? 'let go of it' : `${L.drift.toFixed(1)} %`);
      set('rdrift', R.drift === null ? 'let go of it' : `${R.drift.toFixed(1)} %`);
      set('lcirc', L.circ === null ? `sweep a circle (${L.coverage}%)` : `${L.circ.toFixed(1)} % error`);
      set('rcirc', R.circ === null ? `sweep a circle (${R.coverage}%)` : `${R.circ.toFixed(1)} % error`);
      set('hz', input.source === 'gamepad' && input.reportHz ? `${input.reportHz} Hz` : '—');
      set('gap', fastest ? `${fastest} ms` : 'tap a button fast, twice');
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    sticks.current = { l: newStats(), r: newStats() };
    counts.current = {};
    trigMax.current = { LT: 0, RT: 0 };
    gaps.current = [];
    lastPress.current = 0;
  };

  const pad = input.source === 'gamepad';

  return (
    <section id="bench" data-station="bench" className="station station--bench" aria-labelledby="bench-title">
      <div className="bench__head">
        <h2 id="bench-title" className="t-headline">
          The bench.
        </h2>
        <p>
          A working controller tester. It reads whatever is in your hands right now:{' '}
          {pad ? (
            <b>{input.padName}</b>
          ) : (
            <>
              your keyboard. <b>Plug in a controller and press any button</b> (browsers only reveal one after a press) to test real hardware.
            </>
          )}
        </p>
      </div>

      <div className="bench" ref={read}>
        <div className="bench__card bench__stick">
          <h3>Left stick</h3>
          <canvas ref={canvases.l} aria-label="Left stick position and reach" role="img" />
          <dl>
            <div><dt>X / Y</dt><dd><span data-k="lx" /> / <span data-k="ly" /></dd></div>
            <div><dt>Resting drift</dt><dd data-k="ldrift" /></div>
            <div><dt>Circularity</dt><dd data-k="lcirc" /></div>
          </dl>
        </div>
        <div className="bench__card bench__stick">
          <h3>Right stick</h3>
          <canvas ref={canvases.r} aria-label="Right stick position and reach" role="img" />
          <dl>
            <div><dt>X / Y</dt><dd><span data-k="rx" /> / <span data-k="ry" /></dd></div>
            <div><dt>Resting drift</dt><dd data-k="rdrift" /></div>
            <div><dt>Circularity</dt><dd data-k="rcirc" /></div>
          </dl>
        </div>
        <div className="bench__card bench__triggers">
          <h3>Triggers</h3>
          <div className="triggers">
            {(['LT', 'RT'] as const).map((t) => (
              <div key={t} className="trigger" ref={trig[t]}>
                <div className="trigger__track" aria-hidden>
                  <i className="trigger__fill" />
                  <i className="trigger__max" />
                </div>
                <span>{t}</span>
                <output>0%</output>
              </div>
            ))}
          </div>
          <p className="bench__hint">The tick marks the deepest press. A healthy trigger reaches 100%.</p>
        </div>
        <div className="bench__card bench__buttons">
          <h3>Buttons</h3>
          <ul>
            {BUTTONS.map((b) => (
              <li key={b} data-on="0" ref={(el) => void (btnEls.current[b] = el)}>
                <b>{LABEL[b]}</b>
                <small>—</small>
              </li>
            ))}
          </ul>
          <p className="bench__hint">Presses · how long the last one was held.</p>
        </div>
        <div className="bench__card bench__timing">
          <h3>Timing</h3>
          <dl>
            <div><dt>Report rate</dt><dd data-k="hz" /></div>
            <div><dt>Fastest double-tap</dt><dd data-k="gap" /></div>
          </dl>
          <div className="bench__actions">
            {pad && input.canRumble && (
              <>
                <button type="button" className="key-btn" onClick={() => rumble(1, 0)}>Rumble left</button>
                <button type="button" className="key-btn" onClick={() => rumble(0, 1)}>Rumble right</button>
              </>
            )}
            <button type="button" className="key-btn key-btn--plain" data-reset onClick={reset}>Reset bench</button>
          </div>
          <p className="bench__hint">
            {pad ? 'Report rate is how often your controller sends a new reading to this browser.' : 'Report rate appears when a controller is connected.'}
          </p>
        </div>
      </div>
    </section>
  );
}

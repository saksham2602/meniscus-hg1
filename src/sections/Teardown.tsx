import { useEffect, useRef } from 'react';
import { live } from '../lib/store';

/** One label per callout part, in the order of CALLOUT_PARTS in the scene. */
const LABELS = [
  { name: 'Hall-effect sticks', body: 'Magnets, not wipers. Nothing rubs, so nothing wears into drift.' },
  { name: 'Top shell', body: 'Machined from one aluminium billet. 1.2 mm wall.' },
  { name: 'Triggers', body: 'Hall-effect too. 9 mm of travel, read a thousand times a second.' },
  { name: 'Liquid-metal core', body: '41.2 g of gallium alloy in glass. It runs toward the hand gripping harder.' },
  { name: 'Haptics', body: 'Two offset-weight motors. Left heavy, right light.' },
  { name: 'Cell', body: '2,000 mAh lithium-ion.' },
  { name: 'Bottom shell', body: 'Graphite polymer with a stippled grip.' },
];

export function Teardown() {
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const lines = useRef<(SVGPolylineElement | null)[]>([]);
  const dots = useRef<(SVGCircleElement | null)[]>([]);
  const note = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let raf = 0;
    // Labels form a parts list down the right edge, like a drawing's bill of materials,
    // sorted by where their part sits so the leader lines don't cross. On phones only
    // the newest part is captioned, at the bottom, clear of the concept note.
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const tp = live.progress.teardown;
      const narrow = innerWidth < 820;
      // Each label enters in turn, then they leave last-in first-out before the section
      // unpins, so nothing is left hanging while the parts move on. Labels that have
      // entered keep their slot while the others leave, so the list never jumps.
      const entered: number[] = [];
      const shown: number[] = [];
      LABELS.forEach((_, i) => {
        const a = live.anchors[i];
        if (!a || !a.on || tp <= 0.3 + i * 0.055 || live.S >= 2.15) return;
        entered.push(i);
        if (tp < 0.95 - i * 0.018) shown.push(i);
      });
      const visible = narrow ? shown.slice(-1) : shown;
      const laid = narrow ? visible : entered;
      LABELS.forEach((_, i) => {
        const on = visible.includes(i) ? '1' : '0';
        const el = labels.current[i];
        if (el) el.dataset.on = on;
        if (lines.current[i]) lines.current[i]!.dataset.on = on;
        if (dots.current[i]) dots.current[i]!.dataset.on = on;
      });
      if (!laid.length) return;
      const frameX = Math.max(20, Math.min(56, innerWidth * 0.04));
      const order = [...laid].sort((a, b) => live.anchors[a].y - live.anchors[b].y);
      const heights = order.map((i) => labels.current[i]?.offsetHeight ?? 80);
      const gap = 10;
      const total = heights.reduce((s, h) => s + h + gap, -gap);
      const top = narrow ? (note.current?.offsetTop ?? innerHeight - frameX) - 16 - total : Math.max(96, Math.min(innerHeight - frameX - total, (innerHeight - total) / 2));
      let y = top;
      order.forEach((i, k) => {
        const el = labels.current[i]!;
        const line = lines.current[i]!;
        const dot = dots.current[i]!;
        const a = live.anchors[i];
        const w = el.offsetWidth;
        const x = narrow ? (innerWidth - w) / 2 : innerWidth - frameX - w;
        el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        const ly = y + 22;
        const ex = narrow ? innerWidth / 2 : x;
        const ey = narrow ? y : ly;
        const mid = narrow ? a.x : Math.max(a.x + 30, x - 48);
        line.setAttribute('points', narrow ? `${a.x},${a.y} ${ex},${ey}` : `${a.x},${a.y} ${mid - 24},${a.y} ${mid},${ey} ${ex},${ey}`);
        dot.setAttribute('cx', String(a.x));
        dot.setAttribute('cy', String(a.y));
        y += heights[k] + gap;
      });
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <section id="teardown" data-station="teardown" className="station station--teardown" aria-labelledby="teardown-title">
      <div className="sticky">
        <div className="teardown__head">
          <h2 id="teardown-title" className="t-headline">
            Seven layers.
            <br />
            One core.
          </h2>
          <p>Keep scrolling and the shell comes off. Your inputs still reach every part.</p>
        </div>
        <svg className="callouts" aria-hidden>
          {LABELS.map((_, i) => (
            <g key={i}>
              <polyline ref={(el) => void (lines.current[i] = el)} fill="none" pathLength={1} data-on="0" />
              <circle ref={(el) => void (dots.current[i] = el)} r="4.5" data-on="0" />
            </g>
          ))}
        </svg>
        <ol className="callout-list">
          {LABELS.map((l, i) => (
            <li key={l.name}>
              <div className="callout" data-on="0" ref={(el) => void (labels.current[i] = el)}>
                <strong>{l.name}</strong>
                <span>{l.body}</span>
              </div>
            </li>
          ))}
        </ol>
        <p ref={note} className="teardown__note">HG-1 is a concept. Every figure here is a design target, not a measurement.</p>
      </div>
    </section>
  );
}

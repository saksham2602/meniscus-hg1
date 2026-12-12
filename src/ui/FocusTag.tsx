import { useEffect, useRef, useState } from 'react';
import { FOCUS, inspect, onFocus, reading, type FocusId } from '../lib/inspect';

/** The pin label that names whatever part the tester just touched. */
export function FocusTag() {
  const [id, setId] = useState<FocusId | null>(null);
  const el = useRef<HTMLDivElement>(null);
  const read = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => onFocus(() => setId(inspect.id)), []);

  useEffect(() => {
    if (!id) return;
    let raf = 0;
    const tick = () => {
      const n = el.current;
      if (n) {
        const show = inspect.on && inspect.w > 0.55;
        n.dataset.on = show ? '1' : '0';
        // Keep the card fully on screen at any width, and clear of the HMI bar.
        const y = Math.max(150, inspect.y);
        n.style.transform = `translate3d(${inspect.x}px, ${y}px, 0)`;
        const b = box.current;
        if (b) {
          const w = b.offsetWidth;
          const left = Math.min(Math.max(-16, 12 - inspect.x), innerWidth - 12 - inspect.x - w);
          b.style.left = `${left}px`;
        }
        if (read.current) read.current.textContent = reading(id);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [id]);

  if (!id) return null;
  const f = FOCUS[id];
  return (
    <div ref={el} className="ftag" data-on="0" aria-live="polite">
      <i className="ftag__dot" aria-hidden />
      <i className="ftag__stem" aria-hidden />
      <div ref={box} className="ftag__box">
        <strong>{f.code}</strong>
        <em>{f.name}</em>
        <span ref={read} className="ftag__read" />
      </div>
    </div>
  );
}

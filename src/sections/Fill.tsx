import { useEffect, useRef } from 'react';
import { live } from '../lib/store';

/** The cell floods. While the screen is full of metal, the copy sits on the liquid. */
export function Fill() {
  const copy = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const fp = live.progress.fill;
      const inn = Math.min(1, Math.max(0, (fp - 0.24) / 0.1));
      const out = Math.min(1, Math.max(0, (fp - 0.58) / 0.08));
      const v = inn * (1 - out);
      const el = copy.current;
      if (!el) return;
      el.style.opacity = String(v);
      el.style.transform = `translate3d(0, ${(1 - inn) * 40 - out * 60}px, 0)`;
      el.style.visibility = v > 0.01 ? 'visible' : 'hidden';
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <section id="fill" data-station="fill" className="station station--fill" aria-labelledby="fill-title">
      <div className="sticky">
        <div className="fill__copy" ref={copy}>
          <h2 id="fill-title" className="fill__mass">
            41.2<span>g</span>
          </h2>
          <div className="fill__tag">
            <div className="fill__tagHead">
              <span>Core fill</span>
              <span>03 / 06</span>
            </div>
            <dl className="fill__rows">
              <div>
                <dt>Charge</dt>
                <dd>41.2 g per unit</dd>
              </div>
              <div>
                <dt>Medium</dt>
                <dd>Gallium alloy</dd>
              </div>
              <div>
                <dt>Mercury</dt>
                <dd>None. Hg is the nod</dd>
              </div>
            </dl>
            <p className="fill__why">
              It moves your centre of gravity toward the hand that’s working hardest.
            </p>
          </div>
          <p className="fill__hint">Run your cursor through it</p>
        </div>
      </div>
    </section>
  );
}

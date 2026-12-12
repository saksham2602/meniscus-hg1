import { useEffect, useRef, useState } from 'react';
import { input, rumble } from '../lib/input';
import { CHECKS, getState, useStore } from '../lib/store';
import { TestSheet } from '../ui/TestSheet';

export const PORTFOLIO_URL = 'https://iamsaksham.vercel.app';

export function Pass() {
  const tested = useStore((s) => s.tested);
  const done = CHECKS.filter((c) => tested[c.id]).length;
  const all = done === CHECKS.length;
  const [asked, setAsked] = useState(false);
  const [stamped, setStamped] = useState(false);
  const flood = useRef<HTMLDivElement>(null);

  // The stamp comes down once the liquid has drained off the sheet, and lifts again if you
  // scroll back up into the flood, so it always lands in front of you.
  useEffect(() => {
    let raf = 0;
    let down = false;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = flood.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      // Until the rising metal has filled the screen the sheet stays out of sight, so it
      // never shows above the surface on the way in.
      const cert = el.firstElementChild as HTMLElement | null;
      const veiled = r.top > innerHeight * 0.1 ? '1' : '0';
      if (cert && cert.dataset.veiled !== veiled) cert.dataset.veiled = veiled;
      const pp = -r.top / Math.max(1, r.height - innerHeight);
      const next = down ? pp > 0.18 : pp > 0.3;
      if (next === down) return;
      down = next;
      setStamped(next);
      if (next && input.source === 'gamepad' && getState().haptics) void rumble(0.9, 0.45, 150);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <section id="pass" data-station="pass" className="station station--pass" aria-labelledby="pass-title">
      <div className="pass__flood" data-flood ref={flood}>
        <div className="sticky pass__cert" data-stamped={stamped ? '1' : '0'} data-veiled="1">
          <div className="cert">
            <TestSheet
              serial="0271"
              compact
              stamp={
                <div className={`stamp ${all ? 'stamp--pass' : ''}`} aria-hidden>
                  <span>{all ? 'PASS' : 'TESTED'}</span>
                  <small>Station 04</small>
                </div>
              }
            />
          </div>
          <div className="pass__copy">
            <h2 id="pass-title" className="t-headline">
              {all ? 'Unit 0271 passed.' : `${done} of ${CHECKS.length} checks, by you.`}
            </h2>
            <p>
              {all
                ? 'Every check on the sheet was run by your own hands. It leaves Station 04 today.'
                : done
                  ? 'Run the rest from the bench or the top of the page and the stamp turns to PASS.'
                  : 'You scrolled past the test. Press a few buttons, or head back to the bench.'}
            </p>
            <div className="pass__actions">
              <button type="button" className="key-btn key-btn--armed" aria-expanded={asked} onClick={() => setAsked(true)}>
                Reserve an HG-1
              </button>
              {!all && (
                <a className="key-btn key-btn--plain" href="#bench">
                  Back to the bench
                </a>
              )}
            </div>
            <div className="reserve" hidden={!asked} role="status">
              <p>
                <b>There’s nothing to reserve.</b> HG-1 is a concept: no factory, no stock, no price. The site is real, though,
                and so is the person who built it.
              </p>
              <a href={PORTFOLIO_URL} target="_blank" rel="noreferrer">
                See Saksham Bhatia’s work ↗
              </a>
            </div>
          </div>
        </div>
      </div>

      <footer className="notes" aria-labelledby="notes-title">
        <h2 id="notes-title" className="t-headline">
          How it’s made.
        </h2>
        <ol className="notes__list">
          <li>
            <b>Modelled in code.</b> No model files. Every part of HG-1 is Three.js geometry, extruded or turned from one 2D
            outline.
          </li>
          <li>
            <b>Reads your controller.</b> The Gamepad API is polled every frame, so the pad on screen copies the one in your
            hands, and the bench measures it.
          </li>
          <li>
            <b>The liquid is a shader.</b> The mercury floods are a fragment shader: noise for the surface, a curled lip for
            the meniscus, a studio lamp for the reflection.
          </li>
          <li>
            <b>Built with</b> React, React Three Fiber, Lenis and Vite.
          </li>
        </ol>
        <p className="notes__credit">
          HG-1 and Meniscus are fictional. Concept, design and code by{' '}
          <a href={PORTFOLIO_URL} target="_blank" rel="noreferrer">
            Saksham Bhatia
          </a>
          .
        </p>
      </footer>
    </section>
  );
}

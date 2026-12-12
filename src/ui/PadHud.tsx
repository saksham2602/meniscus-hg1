import { useEffect, useRef, useState } from 'react';
import { input } from '../lib/input';
import { nav, onNav } from '../lib/padnav';
import { useStore } from '../lib/store';

const Menu = () => (
  <svg viewBox="0 0 16 16" aria-hidden>
    <path d="M3 4.5h10M3 8h10M3 11.5h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);
const View = () => (
  <svg viewBox="0 0 16 16" aria-hidden>
    <rect x="2.5" y="3" width="8" height="6.5" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <rect x="5.5" y="6.5" width="8" height="6.5" rx="1.2" fill="currentColor" />
  </svg>
);

function Glyph({ children, round = true }: { children: React.ReactNode; round?: boolean }) {
  return <span className={`pg ${round ? '' : 'pg--wide'}`}>{children}</span>;
}

/** Console-style hint strip, only when a controller is driving the page. */
export function PadHud() {
  const [, force] = useState(0);
  const station = useStore((s) => s.station);
  const bar = useRef<HTMLSpanElement>(null);
  const toast = useRef<HTMLParagraphElement>(null);

  useEffect(() => onNav(() => force((n) => n + 1)), []);

  const on = input.source === 'gamepad';
  useEffect(() => {
    document.documentElement.dataset.pad = on ? '1' : '0';
  }, [on]);

  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (bar.current) {
        bar.current.style.transform = `scaleX(${nav.hold})`;
        bar.current.style.transformOrigin = nav.holdDir < 0 ? 'right' : 'left';
      }
      const t = toast.current;
      if (t) {
        const age = performance.now() - nav.toastAt;
        t.dataset.on = nav.toast && age < 1700 ? '1' : '0';
        if (t.textContent !== nav.toast) t.textContent = nav.toast;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on]);

  if (!on) return null;
  const free = nav.mode === 'free';

  return (
    <div className="padhud" role="status">
      <p ref={toast} className="padhud__toast" data-on="0" />
      <div className="padhud__bar">
        {free ? (
          <>
            <span className="padhud__hint">
              <Glyph round={false}>L/R</Glyph> Scroll
            </span>
            <span className="padhud__hint">
              <Glyph>✚</Glyph> Move
            </span>
            <span className="padhud__hint">
              <Glyph>A</Glyph> Select
            </span>
            <span className="padhud__hint">
              <Glyph>B</Glyph> Back
            </span>
            <span className="padhud__hint">
              Tap{' '}
              <Glyph>
                <View />
              </Glyph>{' '}
              X-ray
            </span>
          </>
        ) : (
          <>
            <span className="padhud__hint padhud__hint--note">{station === 'bench' ? 'Bench is measuring every control' : 'Controls under test'}</span>
            <span className="padhud__hint">
              <Glyph round={false}>LB+RB</Glyph> + <Glyph>Y</Glyph> X-ray
            </span>
          </>
        )}
        <span className="padhud__hint">
          Hold{' '}
          <Glyph>
            <Menu />
          </Glyph>{' '}
          Next
        </span>
        <span className="padhud__hint">
          Hold{' '}
          <Glyph>
            <View />
          </Glyph>{' '}
          Back
        </span>
        <span ref={bar} className="padhud__fill" aria-hidden />
      </div>
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { COMBOS } from '../lib/padnav';
import { CHECKS, useStore } from '../lib/store';
import { FocusTag } from '../ui/FocusTag';
import { TestSheet } from '../ui/TestSheet';

const KEYS: [string, string][] = [
  ['Space', 'A'],
  ['B X Y', 'B X Y'],
  ['W A S D', 'Left stick'],
  ['I J K L', 'Right stick'],
  ['Q  E', 'Triggers (hold)'],
  ['Z  C', 'Bumpers'],
  ['← ↑ → ↓', 'D-pad'],
  ['Enter  Shift', 'Start, select'],
  ['F  H', 'Stick click'],
];

const touchOnly = typeof matchMedia !== 'undefined' && matchMedia('(hover: none) and (pointer: coarse)').matches;

export function Input() {
  const tested = useStore((s) => s.tested);
  const keymap = useRef<HTMLDetailsElement>(null);

  // The key map opens over the page; a click elsewhere or Escape puts it away.
  useEffect(() => {
    const away = (e: PointerEvent) => {
      const d = keymap.current;
      if (d?.open && !d.contains(e.target as Node)) d.open = false;
    };
    const esc = (e: KeyboardEvent) => {
      const d = keymap.current;
      if (e.key === 'Escape' && d?.open) {
        d.open = false;
        d.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, []);
  const done = CHECKS.filter((c) => tested[c.id]).length;
  const started = done > 0;

  return (
    <section id="input" data-station="input" className="station station--input" aria-labelledby="hg1-title">
      <div className="input__copy">
        <h1 id="hg1-title" className="t-display">
          HG‑1
        </h1>
        <p className="input__lede">
          A game controller with a <b>liquid-metal core</b>. Every unit is clamped into this jig and tested by hand before it leaves Station 04.{' '}
          <b>Today, you’re the tester.</b>
        </p>
      </div>

      <div className="input__sheet">
        <TestSheet />
      </div>

      <div className="input__start">
        <p className="input__prompt" aria-live="polite">
          <span className={`lamp ${started ? 'is-on' : ''}`} aria-hidden />
          {started ? (
            <>
              Test running · <b>{done}</b> of {CHECKS.length} checks
            </>
          ) : (
            <>{touchOnly ? 'Tap the controller to begin test' : 'Press any button, or the controller itself, to begin test'}</>
          )}
        </p>
        <details className="keymap" ref={keymap}>
          <summary>
            <span className="key key--armed">Space</span>
            <span className="key">W</span>
            <span className="key">Q</span>
            <span className="keymap__or">Key map, or plug in a controller</span>
          </summary>
          <div className="keymap__panel">
            <p className="keymap__h">Keyboard</p>
            <dl>
              {KEYS.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <p className="keymap__h">With a controller</p>
            <dl>
              <div>
                <dt>Hold Start / Select</dt>
                <dd>Next / previous station</dd>
              </div>
              <div>
                <dt>Either stick</dt>
                <dd>Scroll, once the test has passed</dd>
              </div>
              <div>
                <dt>D-pad, A, B</dt>
                <dd>Move, select, back</dd>
              </div>
              {COMBOS.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </details>
      </div>

      <FocusTag />

      <p className="input__scroll" aria-hidden>
        Scroll to open it up
      </p>
    </section>
  );
}

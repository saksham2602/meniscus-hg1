import { useEffect } from 'react';
import { onInput } from '../lib/input';
import { FINISHES, getState, setFinish, useStore } from '../lib/store';

export function Finish() {
  const finish = useStore((s) => s.finish);

  // Bumpers cycle the tanks while this station is in front of you.
  useEffect(
    () =>
      onInput((e) => {
        if (e.type !== 'press' || getState().station !== 'finish') return;
        if (e.id !== 'LB' && e.id !== 'RB') return;
        const i = FINISHES.findIndex((f) => f.id === getState().finish);
        const n = (i + (e.id === 'RB' ? 1 : -1) + FINISHES.length) % FINISHES.length;
        setFinish(FINISHES[n].id);
      }),
    [],
  );

  const tank = (f: (typeof FINISHES)[number]) => (
    <button
      key={f.id}
      type="button"
      role="radio"
      aria-checked={finish === f.id}
      className={f.special ? 'tank tank--special' : 'tank'}
      data-pattern={f.pattern}
      style={{ ['--dye' as string]: f.color, ['--dye2' as string]: f.accent }}
      onClick={() => setFinish(f.id)}
    >
      <span className="tank__vat" aria-hidden>
        <span className="tank__liquid" />
      </span>
      <span className="tank__name">{f.name}</span>
      <span className="tank__note">{f.note}</span>
    </button>
  );

  return (
    <section id="finish" data-station="finish" className="station station--finish" aria-labelledby="finish-title">
      <div className="sticky">
        <div className="finish__panel">
          <h2 id="finish-title" className="t-headline">
            Seven tanks.
          </h2>
          <p>Pick a finish and the shell is poured. Bumpers work here too.</p>
          <div className="tanks" role="radiogroup" aria-label="Finish">
            {FINISHES.filter((f) => !f.special).map(tank)}
            <p className="tanks__label" aria-hidden>
              Special runs
            </p>
            {FINISHES.filter((f) => f.special).map(tank)}
          </div>
        </div>
      </div>
    </section>
  );
}

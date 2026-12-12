import { useEffect, useState } from 'react';
import { input, onInput } from '../lib/input';
import { glideTo, restTop, toggleHaptics, toggleXray } from '../lib/padnav';
import { STATIONS, type StationId, setState, useStore } from '../lib/store';

function useSource() {
  const [, force] = useState(0);
  useEffect(() => onInput((e) => e.type === 'source' && force((n) => n + 1)), []);
  if (input.source === 'gamepad') return input.padName;
  if (input.source === 'keyboard') return 'Keyboard';
  if (input.source === 'pointer') return input.pointerKind === 'touch' ? 'Touch' : 'Mouse';
  return '';
}

export function Hmi() {
  const station = useStore((s) => s.station);
  const quality = useStore((s) => s.quality);
  const haptics = useStore((s) => s.haptics);
  const xray = useStore((s) => s.xray);
  const source = useSource();
  const go = (id: StationId) => glideTo(restTop(id));

  return (
    <header className="hmi">
      <a className="hmi__logo" href="#input" onClick={(e) => (e.preventDefault(), go('input'))} aria-label="Meniscus, back to the start">
        MENISCUS
      </a>
      <span className="hmi__station">Station 04 · End-of-line test</span>
      <nav className="hmi__steps" aria-label="Test steps">
        {STATIONS.map((s, i) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            aria-current={station === s.id ? 'step' : undefined}
            onClick={(e) => {
              e.preventDefault();
              go(s.id);
            }}
          >
            <span className="hmi__n">{String(i + 1).padStart(2, '0')}</span>
            {s.label}
          </a>
        ))}
      </nav>
      <span className="hmi__sp" />
      <span className="hmi__unit">
        <span className={`hmi__led ${source ? 'is-live' : ''}`} aria-hidden />
        {source ? <>Input: {source}</> : <>Awaiting input</>}
      </span>
      {input.source === 'gamepad' && input.canRumble && (
        <button className="hmi__lamp" type="button" aria-pressed={haptics} onClick={toggleHaptics} title="Rumble on scroll, station changes and combos">
          Haptics <b>{haptics ? 'On' : 'Off'}</b>
        </button>
      )}
      <button className="hmi__lamp" type="button" aria-pressed={xray} onClick={toggleXray} title="See the controller's generated meshes. Or hold LB + RB and press Y.">
        X-ray <b>{xray ? 'On' : 'Off'}</b>
      </button>
      <button
        className="hmi__lamp"
        type="button"
        aria-pressed={quality === 'eco'}
        onClick={() => setState({ quality: quality === 'eco' ? 'full' : 'eco' })}
        title="Eco lamp lowers the render quality to save battery"
      >
        Lamp <b>{quality === 'eco' ? 'Eco' : 'Full'}</b>
      </button>
    </header>
  );
}

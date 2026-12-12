import { useEffect, useState } from 'react';
import { setState, useStore } from '../lib/store';

const LINES = ['STATION 04', 'LAMP ........ ON', 'JIG ......... CLAMPED', 'UNIT ........ HG-1 · 0271', 'READY'];

/** The station powering up. Short, and skipped for reduced motion. */
export function Boot() {
  const reduced = useStore((s) => s.reduced);
  const booted = useStore((s) => s.booted);
  const sceneReady = useStore((s) => s.sceneReady);
  const [n, setN] = useState(0);
  const [printed, setPrinted] = useState(false);
  const [waitedOut, setWaitedOut] = useState(false);

  useEffect(() => {
    if (reduced) {
      setPrinted(true);
      return;
    }
    const timers = LINES.map((_, i) => setTimeout(() => setN(i + 1), 160 + i * 170));
    timers.push(setTimeout(() => setPrinted(true), 160 + LINES.length * 170 + 260));
    return () => timers.forEach(clearTimeout);
  }, [reduced]);

  // The screen lifts once its lines are printed and the unit is built and compiled, so the
  // first thing anyone sees is already running smoothly. A slow device never waits forever.
  useEffect(() => {
    const t = setTimeout(() => setWaitedOut(true), 12000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!booted && printed && (sceneReady || waitedOut)) setState({ booted: true });
  }, [booted, printed, sceneReady, waitedOut]);

  return (
    <div className={`boot ${booted ? 'is-done' : ''}`} aria-hidden>
      <pre>
        {LINES.slice(0, n).map((l) => (
          <span key={l}>{l}</span>
        ))}
      </pre>
    </div>
  );
}

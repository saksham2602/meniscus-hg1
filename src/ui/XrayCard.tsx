import { useEffect, useState } from 'react';
import { setState, useStore } from '../lib/store';
import { xrayStats } from '../scene/xray';

/** What X-ray is showing, in numbers counted from the scene itself. */
export function XrayCard() {
  const on = useStore((s) => s.xray);
  const [stats, setStats] = useState(xrayStats.ready ? { ...xrayStats } : null);
  // The sentence says its piece, then folds away so the pill stops covering the page.
  const [brief, setBrief] = useState(false);
  useEffect(() => {
    setBrief(false);
    if (!on) return;
    const t = setTimeout(() => setBrief(true), 5000);
    return () => clearTimeout(t);
  }, [on]);

  useEffect(() => {
    if (!on || stats) return;
    let raf = 0;
    const wait = () => (xrayStats.ready ? setStats({ ...xrayStats }) : (raf = requestAnimationFrame(wait)));
    raf = requestAnimationFrame(wait);
    return () => cancelAnimationFrame(raf);
  }, [on, stats]);

  return (
    <div className="xray" data-on={on ? '1' : '0'} data-brief={brief ? '1' : '0'} role="status" aria-live="polite">
      {on && (
        <>
          <span className="xray__tag">X-ray</span>
          <span>
            <b>{stats ? stats.triangles.toLocaleString('en-GB') : '…'}</b> triangles
          </span>
          <span>
            <b>{stats ? stats.meshes : '…'}</b> meshes
          </span>
          <span className="xray__note">No model file, no image files. Every surface is generated in code.</span>
          <button type="button" className="xray__close" onClick={() => setState({ xray: false })} aria-label="Turn X-ray off">
            ×
          </button>
        </>
      )}
    </div>
  );
}

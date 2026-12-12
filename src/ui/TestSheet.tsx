import type { ReactNode } from 'react';
import { input } from '../lib/input';
import { CHECKS, useStore } from '../lib/store';

function duration(times: number[]) {
  if (times.length < 2) return null;
  const s = Math.max(1, Math.round((Math.max(...times) - Math.min(...times)) / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}
const sourceName = () =>
  input.source === 'gamepad' ? input.padName : input.source === 'keyboard' ? 'Keyboard' : input.source === 'pointer' ? (input.pointerKind === 'touch' ? 'Touch' : 'Mouse') : null;

/** The thermal printout clipped beside the jig. Lines print as the operator exercises each part. */
export function TestSheet({ serial = '0271', compact = false, stamp }: { serial?: string; compact?: boolean; stamp?: ReactNode }) {
  const tested = useStore((s) => s.tested);
  const done = CHECKS.filter((c) => tested[c.id]).length;
  const took = duration(CHECKS.map((c) => tested[c.id]).filter(Boolean));
  const via = sourceName();
  return (
    <div className={`sheet ${compact ? 'sheet--compact' : ''}`} role="group" aria-label={`Test sheet: ${done} of ${CHECKS.length} checks passed`}>
      <div className="sheet__head">
        <strong className="sheet__title">TEST {serial}</strong>
        <span>STATION 04 · OP: YOU</span>
      </div>
      <hr />
      <div className="sheet__row is-pre">
        <span>SHELL SEAL</span>
        <b>PASS</b>
      </div>
      <div className="sheet__row is-pre">
        <span>CORE FILL 41.2 g</span>
        <b>PASS</b>
      </div>
      {CHECKS.map((c) => (
        <div key={c.id} className={`sheet__row ${tested[c.id] ? 'is-pass' : ''}`}>
          <span>{c.label}</span>
          <b>{tested[c.id] ? 'PASS' : '····'}</b>
        </div>
      ))}
      <hr />
      <div className="sheet__row">
        <span>RESULT</span>
        <b>{done === CHECKS.length ? 'ALL PASS' : `${done}/${CHECKS.length} RUN`}</b>
      </div>
      {compact && (
        <>
          {via && (
            <div className="sheet__row is-pre">
              <span>INPUT</span>
              <b className="sheet__val">{via.toUpperCase()}</b>
            </div>
          )}
          {took && (
            <div className="sheet__row is-pre">
              <span>TIME ON TEST</span>
              <b>{took.toUpperCase()}</b>
            </div>
          )}
          <div className="sheet__qc">
            <span>QC</span>
            <div className="sheet__qcbox">{stamp}</div>
          </div>
        </>
      )}
      <p className="sheet__foot">Concept unit. Checks are real; the controller is not.</p>
    </div>
  );
}

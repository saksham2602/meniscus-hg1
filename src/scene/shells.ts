import * as THREE from 'three';
import { backShellGeometry, frontShellGeometry } from './geometry';
import { unpackGeometry, type Packed } from './pack';

export type Shells = { front: THREE.BufferGeometry; back: THREE.BufferGeometry };

const local = (): Shells => ({ front: frontShellGeometry(), back: backShellGeometry() });

/**
 * The sculpted shells, built once per page in a worker that starts as soon as this module
 * loads, so the work overlaps the boot screen. Without workers it falls back to the main thread.
 */
export const shellsReady: Promise<Shells> = new Promise((resolve) => {
  if (typeof Worker === 'undefined') return resolve(local());
  try {
    const w = new Worker(new URL('./shells.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ front: Packed; back: Packed }>) => {
      resolve({ front: unpackGeometry(e.data.front), back: unpackGeometry(e.data.back) });
      w.terminate();
    };
    w.onerror = () => {
      w.terminate();
      resolve(local());
    };
  } catch {
    resolve(local());
  }
});

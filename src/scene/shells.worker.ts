// Sculpts the two shells off the main thread. Same code as before, run where it can't freeze
// the page: the result comes back as raw arrays, handed over without copying.
import { backShellGeometry, frontShellGeometry } from './geometry';
import { packGeometry, type Packed } from './pack';

const front = packGeometry(frontShellGeometry());
const back = packGeometry(backShellGeometry());
const transfer = [front, back].flatMap((g: Packed) => [...g.attributes.map((a) => a.array.buffer), ...(g.index ? [g.index.buffer] : [])]);
(self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage({ front, back }, transfer);

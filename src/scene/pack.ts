import * as THREE from 'three';

/** A BufferGeometry as plain arrays, so it can cross from a worker without copying. */
export interface Packed {
  attributes: { name: string; array: Float32Array; itemSize: number }[];
  index: Uint32Array | Uint16Array | null;
}

export function packGeometry(g: THREE.BufferGeometry): Packed {
  return {
    attributes: Object.entries(g.attributes).map(([name, a]) => ({
      name,
      array: (a as THREE.BufferAttribute).array as Float32Array,
      itemSize: a.itemSize,
    })),
    index: g.index ? (g.index.array as Uint32Array | Uint16Array) : null,
  };
}

export function unpackGeometry(p: Packed) {
  const g = new THREE.BufferGeometry();
  for (const a of p.attributes) g.setAttribute(a.name, new THREE.BufferAttribute(a.array, a.itemSize));
  if (p.index) g.setIndex(new THREE.BufferAttribute(p.index, 1));
  g.computeBoundingSphere();
  return g;
}

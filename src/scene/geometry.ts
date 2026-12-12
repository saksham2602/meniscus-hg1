import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// HG-1 is drawn once, as a 2D outline on a 600 x 380 design grid, and every 3D part is
// extruded, sculpted or placed from it. 1 world unit = 100 grid px. The seam between the
// two shells is z = 0; the face is +z.
export const p = (x: number, y: number) => new THREE.Vector2((x - 300) / 100, (200 - y) / 100);

export const LAYOUT = {
  stickL: p(190, 132),
  // Right stick sits a touch lower and the face diamond up and out, so A clears the stick's
  // ring by a thumb's edge instead of touching it.
  stickR: p(370, 214),
  dpad: p(227, 227),
  Y: p(432, 86),
  B: p(464, 118),
  A: p(432, 150),
  X: p(400, 118),
  select: p(270, 112),
  start: p(330, 112),
  home: p(300, 156),
  led: p(300, 58),
  mark: p(300, 252),
};

function outline<T extends THREE.Path>(target: T, inset = 0): T {
  const s = 1 - inset;
  const q = (x: number, y: number) => {
    const v = p(x, y);
    return [v.x * s, v.y * s] as const;
  };
  target.moveTo(...q(150, 52));
  target.bezierCurveTo(...q(210, 36), ...q(390, 36), ...q(450, 52));
  target.bezierCurveTo(...q(525, 72), ...q(562, 150), ...q(582, 262));
  target.bezierCurveTo(...q(596, 342), ...q(560, 372), ...q(520, 362));
  // The inner edge between the grips is one tangent-continuous sweep. A straight line met
  // the grip curves at 45 degrees here, and mirror finishes showed that corner as a dent.
  target.bezierCurveTo(...q(478, 352), ...q(462, 282), ...q(414, 274));
  target.bezierCurveTo(...q(360, 265), ...q(240, 265), ...q(186, 274));
  target.bezierCurveTo(...q(138, 282), ...q(122, 352), ...q(80, 362));
  target.bezierCurveTo(...q(40, 372), ...q(4, 342), ...q(18, 262));
  target.bezierCurveTo(...q(38, 150), ...q(75, 72), ...q(150, 52));
  return target;
}

const hole = (c: THREE.Vector2, r: number) => {
  const h = new THREE.Path();
  h.absarc(c.x, c.y, r, 0, Math.PI * 2, true);
  return h;
};

// ------------------------------------------------------------------ sculpting
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** The face swells toward the middle. */
export const dome = (x: number, y: number) => 0.24 * Math.max(0, 1 - (x / 3.3) ** 2 - ((y - 0.15) / 2.5) ** 2);
/** The whole body wraps slightly around the hands. */
export const bend = (x: number) => -0.04 * x * x;
/** The grips fill the palm: the back swells low and wide. */
const grip = (x: number, y: number) => 0.62 * sstep(-0.1, -1.55, y) * sstep(0.7, 2.1, Math.abs(x));
const backDome = (x: number, y: number) => 0.16 * Math.max(0, 1 - (x / 3.2) ** 2 - (y / 2.3) ** 2);

const FRONT_T = 0.38;
/** Height of the face at (x, y): where controls sit. */
export const surfZ = (x: number, y: number) => FRONT_T + dome(x, y) + bend(x);

function sculpt(
  g: THREE.BufferGeometry,
  fn: (v: THREE.Vector3) => void,
  uv = false,
  /** Optional exact normal from the undeformed position; return false to keep the computed one. */
  exact?: (orig: THREE.Vector3, n: THREE.Vector3) => boolean,
) {
  let geo = new TessellateModifier(0.12, 40).modify(g);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo = mergeVertices(geo, 1e-4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const orig = exact ? (pos.array as Float32Array).slice() : null;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    fn(v);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  if (uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  geo.computeVertexNormals();
  if (exact && orig) {
    // Mirror finishes show every wobble in interpolated normals; use the true surface instead.
    const nrm = geo.attributes.normal as THREE.BufferAttribute;
    const o = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i < nrm.count; i++) {
      o.set(orig[i * 3], orig[i * 3 + 1], orig[i * 3 + 2]);
      n.fromBufferAttribute(nrm, i);
      if (exact(o, n)) nrm.setXYZ(i, n.x, n.y, n.z);
    }
  }
  return geo;
}

export function frontShellGeometry() {
  const shape = outline(new THREE.Shape());
  const L = LAYOUT;
  shape.holes.push(
    hole(L.stickL, 0.47),
    hole(L.stickR, 0.47),
    hole(L.A, 0.2),
    hole(L.B, 0.2),
    hole(L.X, 0.2),
    hole(L.Y, 0.2),
    hole(L.home, 0.17),
    hole(L.dpad, 0.45),
  );
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.15, bevelSegments: 8, curveSegments: 72 });
  g.translate(0, 0, 0.16);
  const e = 0.002;
  return sculpt(
    g,
    (v) => {
      const t = Math.min(1, Math.max(0, v.z / FRONT_T));
      v.z += t * dome(v.x, v.y) + bend(v.x);
    },
    false,
    (o, n) => {
      // Only the face itself (the flat cap before sculpting); bevels keep their computed normals.
      if (o.z < FRONT_T - 1e-3 || n.z < 0.5) return false;
      const dx = (surfZ(o.x + e, o.y) - surfZ(o.x - e, o.y)) / (2 * e);
      const dy = (surfZ(o.x, o.y + e) - surfZ(o.x, o.y - e)) / (2 * e);
      n.set(-dx, -dy, 1).normalize();
      return true;
    },
  );
}

export function backShellGeometry() {
  const shape = outline(new THREE.Shape(), 0.003);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.15, bevelSegments: 8, curveSegments: 72 });
  g.translate(0, 0, -0.5);
  return sculpt(
    g,
    (v) => {
      const t = Math.min(1, Math.max(0, -v.z / 0.7));
      v.z -= t * (backDome(v.x, v.y) + grip(v.x, v.y));
      v.z += bend(v.x);
    },
    true,
  );
}

/** Bumpers follow the top edge of the shell as a curved band. */
export function bumperGeometry(side: 'l' | 'r') {
  const s = side === 'l' ? 1 : -1;
  const pts = outline(new THREE.Shape())
    .getSpacedPoints(400)
    .filter((v) => v.y > 1.02 && v.x * s < -0.55)
    .sort((a, b) => a.x * s - b.x * s);
  const curve = new THREE.CatmullRomCurve3(
    pts.filter((_, i) => i % 4 === 0).map((v) => new THREE.Vector3(v.x, v.y + 0.07, 0)),
  );
  const prof = new THREE.Shape();
  const w = 0.07;
  const h = 0.19;
  const r = 0.05;
  prof.moveTo(-w + r, -h);
  prof.lineTo(w - r, -h);
  prof.quadraticCurveTo(w, -h, w, -h + r);
  prof.lineTo(w, h - r);
  prof.quadraticCurveTo(w, h, w - r, h);
  prof.lineTo(-w + r, h);
  prof.quadraticCurveTo(-w, h, -w, h - r);
  prof.lineTo(-w, -h + r);
  prof.quadraticCurveTo(-w, -h, -w + r, -h);
  const g = new THREE.ExtrudeGeometry(prof, { steps: 60, bevelEnabled: false, extrudePath: curve });
  g.computeVertexNormals();
  return g;
}

/** A hooked trigger, turned from its side profile. */
export function triggerGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(-0.06, 0.32, 0.14, 0.48);
  s.quadraticCurveTo(0.4, 0.62, 0.62, 0.44);
  s.quadraticCurveTo(0.74, 0.2, 0.6, 0.0);
  s.quadraticCurveTo(0.3, 0.1, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.66, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 5, curveSegments: 24 });
  g.rotateY(Math.PI / 2);
  g.translate(-0.33, 0, 0);
  g.computeVertexNormals();
  return g;
}

export function crossGeometry() {
  const s = new THREE.Shape();
  const a = 0.33;
  const h = 0.11;
  s.moveTo(-h, a);
  s.lineTo(h, a);
  s.lineTo(h, h);
  s.lineTo(a, h);
  s.lineTo(a, -h);
  s.lineTo(h, -h);
  s.lineTo(h, -a);
  s.lineTo(-h, -a);
  s.lineTo(-h, -h);
  s.lineTo(-a, -h);
  s.lineTo(-a, h);
  s.lineTo(-h, h);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 4 });
}

/** A domed face button, turned on a lathe. */
export function buttonGeometry(r = 0.17) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0), new THREE.Vector2(r, 0), new THREE.Vector2(r, 0.1)];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    pts.push(new THREE.Vector2(r * Math.cos((t * Math.PI) / 2), 0.1 + 0.06 * Math.sin((t * Math.PI) / 2)));
  }
  return new THREE.LatheGeometry(pts, 48).rotateX(Math.PI / 2);
}

/** Concave thumbstick cap with a grip lip. */
export function stickCapGeometry() {
  const pts = [
    new THREE.Vector2(0, 0.15),
    new THREE.Vector2(0.12, 0.145),
    new THREE.Vector2(0.24, 0.165),
    new THREE.Vector2(0.31, 0.2),
    new THREE.Vector2(0.345, 0.19),
    new THREE.Vector2(0.355, 0.12),
    new THREE.Vector2(0.31, 0.05),
    new THREE.Vector2(0.14, 0.0),
    new THREE.Vector2(0.0, 0.0),
  ].reverse();
  return new THREE.LatheGeometry(pts, 72).rotateX(Math.PI / 2);
}

// ------------------------------------------------------------------ painted detail
function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A glyph for a face button: white on transparent, tinted by the material. */
export function glyphTexture(letter: string) {
  return canvasTexture(128, 128, (c) => {
    c.fillStyle = '#fff';
    c.font = '700 84px Supreme, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(letter, 64, 70);
  });
}

export function iconTexture(kind: 'menu' | 'view') {
  return canvasTexture(128, 64, (c) => {
    c.strokeStyle = '#fff';
    c.fillStyle = '#fff';
    c.lineWidth = 6;
    if (kind === 'menu') {
      for (const y of [20, 32, 44]) {
        c.beginPath();
        c.moveTo(44, y);
        c.lineTo(84, y);
        c.stroke();
      }
    } else {
      c.strokeRect(46, 16, 26, 20);
      c.strokeRect(56, 28, 26, 20);
    }
  });
}

export function wordmarkTexture() {
  return canvasTexture(512, 96, (c) => {
    c.fillStyle = '#fff';
    c.font = '400 64px Tanker, Impact, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('M E N I S C U S', 256, 52);
  });
}

/** Stipple for the grips, as a bump map. */
export function stippleTexture() {
  const t = canvasTexture(
    256,
    256,
    (c) => {
      c.fillStyle = '#808080';
      c.fillRect(0, 0, 256, 256);
      let seed = 3;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 2600; i++) {
        const x = rnd() * 256;
        const y = rnd() * 256;
        const r = 1.2 + rnd() * 1.8;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, '#fff');
        g.addColorStop(1, 'rgba(128,128,128,0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      }
    },
    false,
  );
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  return t;
}

export function pcbTexture() {
  return canvasTexture(1024, 448, (c) => {
    c.fillStyle = '#0f1412';
    c.fillRect(0, 0, 1024, 448);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    c.strokeStyle = '#b8913a';
    c.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      c.lineWidth = 2 + rnd() * 3;
      let x = rnd() * 1024;
      let y = rnd() * 448;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        const horiz = rnd() > 0.5;
        const len = 40 + rnd() * 160;
        if (horiz) x += rnd() > 0.5 ? len : -len;
        else y += rnd() > 0.5 ? len * 0.5 : -len * 0.5;
        c.lineTo(x, y);
      }
      c.stroke();
      c.fillStyle = '#d6b25a';
      c.beginPath();
      c.arc(x, y, 5, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#1d2422';
    for (const [x, y, w, h] of [[430, 150, 170, 150], [140, 120, 90, 90], [790, 260, 110, 80]]) {
      c.fillRect(x, y, w, h);
      c.strokeStyle = '#3a4542';
      c.lineWidth = 3;
      c.strokeRect(x, y, w, h);
    }
    c.fillStyle = '#c9ced2';
    c.font = '700 26px Supreme, system-ui, sans-serif';
    c.fillText('MENISCUS HG-1  REV C', 440, 340);
  });
}

export function batteryTexture() {
  return canvasTexture(768, 256, (c) => {
    c.fillStyle = '#1c2024';
    c.fillRect(0, 0, 768, 256);
    c.fillStyle = '#d9ba7c';
    c.fillRect(0, 0, 768, 18);
    c.fillRect(0, 238, 768, 18);
    c.font = '400 88px Tanker, Impact, sans-serif';
    c.fillText('HG-1 CELL', 40, 132);
    c.fillStyle = '#c9ced2';
    c.font = '700 26px Supreme, system-ui, sans-serif';
    c.fillText('LI-ION · 3.7 V · DESIGN TARGET 2000 mAh', 44, 186);
  });
}

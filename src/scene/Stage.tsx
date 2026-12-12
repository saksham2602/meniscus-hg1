import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Suspense, useRef } from 'react';
import * as THREE from 'three';
import { FOCUS, inspect, inspectTarget } from '../lib/inspect';
import { live, useStore } from '../lib/store';
import { Controller } from './Controller';
import { Jig } from './Jig';

interface Pose {
  x: number;
  y: number;
  rx: number;
  ry: number;
  s: number;
  /** 0 assembled .. 1 fully apart */
  e: number;
  /** 0 jig in place .. 1 jig gone */
  jig: number;
}

/** Keyframes over S (station index + progress). Between keys the pose eases. */
const KEYS: [number, Pose][] = [
  [0.0, { x: 0.45, y: -0.1, rx: -0.16, ry: -0.2, s: 0.92, e: 0, jig: 0 }],
  [0.8, { x: 0.45, y: -0.1, rx: -0.16, ry: -0.2, s: 0.92, e: 0, jig: 0 }],
  [1.0, { x: -0.9, y: 0, rx: -0.25, ry: 0.2, s: 0.84, e: 0, jig: 0.55 }],
  [1.18, { x: -0.9, y: -0.1, rx: -0.62, ry: 0.62, s: 0.82, e: 0, jig: 1 }],
  [1.78, { x: -0.9, y: -0.1, rx: -0.56, ry: 0.74, s: 0.82, e: 1, jig: 1 }],
  [2.0, { x: -0.9, y: -0.1, rx: -0.5, ry: 0.8, s: 0.82, e: 1, jig: 1 }],
  [2.3, { x: 0, y: -0.1, rx: -0.4, ry: 0.6, s: 0.9, e: 1, jig: 1 }],
  [2.6, { x: -2.6, y: -0.15, rx: 0.16, ry: -0.5, s: 1.05, e: 0, jig: 1 }],
  [3.05, { x: -2.6, y: -0.15, rx: 0.16, ry: -0.5, s: 1.05, e: 0, jig: 1 }],
  [3.92, { x: -2.6, y: -0.15, rx: 0.16, ry: 0.45, s: 1.05, e: 0, jig: 1 }],
  [4.0, { x: -2.6, y: -0.15, rx: 0.16, ry: 0.5, s: 1.05, e: 0, jig: 1 }],
  [4.3, { x: -2.6, y: -9, rx: 0.9, ry: 0.9, s: 1.05, e: 0, jig: 1 }],
];

const ease = (t: number) => t * t * (3 - 2 * t);

function poseAt(S: number): Pose {
  if (S <= KEYS[0][0]) return KEYS[0][1];
  for (let i = 1; i < KEYS.length; i++) {
    const [s1, p1] = KEYS[i];
    if (S <= s1) {
      const [s0, p0] = KEYS[i - 1];
      const t = ease((S - s0) / (s1 - s0));
      const out = {} as Pose;
      for (const k of Object.keys(p0) as (keyof Pose)[]) out[k] = p0[k] + (p1[k] - p0[k]) * t;
      return out;
    }
  }
  return KEYS[KEYS.length - 1][1];
}

function Rig({ quality, reduced }: { quality: 'full' | 'eco'; reduced: boolean }) {
  const outer = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  const jig = useRef<THREE.Group>(null);
  const explode = useRef(0);
  const smoothS = useRef(0);
  const look = useRef({ x: 0, y: 0 });
  const focusPose = useRef({ rx: 0, ry: 0, lift: 0, dx: 0, dy: 0 });
  const { size } = useThree();

  useFrame((state, dt) => {
    // A little lag on scroll so the object has weight.
    smoothS.current += (live.S - smoothS.current) * Math.min(1, dt * (reduced ? 30 : 7));
    const p = poseAt(smoothS.current);
    const narrow = size.width < 820;
    // On phones the hero controller is the test itself, so it fills the width (the jig may
    // run off the sides); it shrinks back once the teardown needs room for its parts.
    const heroBoost = 1.45 - 0.53 * Math.min(1, Math.max(0, smoothS.current));
    const fit = narrow ? Math.min(1, (size.width / size.height) * heroBoost) : 1;

    const o = outer.current!;
    o.position.set(narrow ? 0 : p.x, p.y + (narrow && smoothS.current < 1 ? -0.9 : 0) + (narrow && smoothS.current > 2.5 ? 1.4 : 0), 0);
    o.rotation.set(p.rx, p.ry, 0);
    o.scale.setScalar(p.s * fit);
    explode.current = p.e;

    // Pointer tilt and a slow breath, on the inner group.
    const t = tilt.current!;
    const k = Math.min(1, dt * 4);
    look.current.x += ((reduced ? 0 : live.px) - look.current.x) * k;
    look.current.y += ((reduced ? 0 : live.py) - look.current.y) * k;
    const breath = reduced ? 0 : Math.sin(state.clock.elapsedTime * 0.8) * 0.025;
    // Press-to-inspect: lift out of the jig and turn the touched part toward the tester.
    const tw = reduced ? 0 : inspectTarget();
    inspect.w += (inspectTarget() - inspect.w) * Math.min(1, dt * (reduced ? 30 : 4));
    const f = inspect.id && tw ? FOCUS[inspect.id] : null;
    const fp = focusPose.current;
    const kf = Math.min(1, dt * 3.6);
    const g = inspect.soft ? 0.3 : 1;
    fp.rx += ((f ? f.rx * g : 0) - fp.rx) * kf;
    fp.ry += ((f ? f.ry * g : 0) - fp.ry) * kf;
    fp.lift += ((f ? f.lift * (inspect.soft ? 0.35 : 1) : 0) - fp.lift) * kf;
    fp.dx += ((f && !narrow ? f.dx * g : 0) - fp.dx) * kf;
    fp.dy += ((f ? f.dy * g : 0) - fp.dy) * kf;
    const calm = 1 - Math.min(1, fp.lift);
    t.rotation.set((look.current.y * 0.16 + breath) * calm + fp.rx, look.current.x * 0.24 * calm + fp.ry, -look.current.x * 0.03 * calm);
    t.position.set(fp.dx, fp.dy, fp.lift);

    const j = jig.current!;
    j.position.y = -0.05 - p.jig * 7;
    j.visible = p.jig < 0.99;
  });

  return (
    <group ref={outer}>
      <Jig ref={jig} />
      <group ref={tilt}>
        <Suspense fallback={null}>
          <Controller explode={explode} tilt={tilt} quality={quality} />
        </Suspense>
      </group>
    </group>
  );
}

export function Stage() {
  const quality = useStore((s) => s.quality);
  const reduced = useStore((s) => s.reduced);
  const station = useStore((s) => s.station);
  const drawing = station === 'input' || station === 'teardown' || station === 'fill' || station === 'finish';

  return (
    <div className="stage" aria-hidden>
      <Canvas
        // The stage sits under the page, so pointer events come from the whole document;
        // only the controller's pressable parts are ever hit-tested.
        eventSource={document.getElementById('root')!}
        eventPrefix="client"
        frameloop={drawing ? 'always' : 'never'}
        dpr={quality === 'eco' ? 1 : [1, 1.75]}
        shadows={quality === 'full'}
        camera={{ position: [0, 0, 16], fov: 30, near: 0.1, far: 80 }}
        gl={{ antialias: quality === 'full', alpha: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        // Reading every shader's error log is a synchronous round trip to the GPU; only do it in dev.
        onCreated={({ gl }) => void (gl.debug.checkShaderErrors = import.meta.env.DEV)}
      >
        <ambientLight intensity={0.15} />
        <spotLight
          position={[1.5, 7, 9]}
          angle={0.45}
          penumbra={0.8}
          intensity={60}
          decay={1.6}
          castShadow={quality === 'full'}
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
        />
        <Environment resolution={quality === 'full' ? 256 : 64} frames={1}>
          {/* The inspection lamp: one big softbox overhead. */}
          <Lightformer form="rect" intensity={5} position={[0, 6, 3]} rotation-x={Math.PI / 2} scale={[10, 3, 1]} />
          <Lightformer form="rect" intensity={2.6} position={[-7, 1, 2]} rotation-y={Math.PI / 2} scale={[2, 8, 1]} />
          <Lightformer form="rect" intensity={1.6} color="#f2dcae" position={[7, -1, 2]} rotation-y={-Math.PI / 2} scale={[2, 6, 1]} />
          <Lightformer form="ring" intensity={2} position={[0, 0, -8]} scale={7} />
          {/* Fill from every side, so chrome turned away from the lamp still reads as metal, not a hole. */}
          <Lightformer form="rect" intensity={0.5} color="#aab4ba" position={[0, 0, -14]} scale={[34, 18, 1]} />
          <Lightformer form="rect" intensity={0.45} color="#aab4ba" position={[-14, 0, 0]} rotation-y={Math.PI / 2} scale={[30, 18, 1]} />
          <Lightformer form="rect" intensity={0.45} color="#aab4ba" position={[14, 0, 0]} rotation-y={-Math.PI / 2} scale={[30, 18, 1]} />
          <Lightformer form="rect" intensity={3} position={[-5, 6, -4]} rotation-x={Math.PI / 2} scale={[1.2, 9, 1]} />
          <Lightformer form="rect" intensity={0.6} color="#7f93a0" position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[12, 12, 1]} />
          {/* In front of the unit, behind the operator: what the flat of the shell actually reflects. */}
          <Lightformer form="rect" intensity={0.55} color="#c4ccd1" position={[0, 0, 14]} rotation-y={Math.PI} scale={[30, 16, 1]} />
          <Lightformer form="rect" intensity={6} position={[0, 4.5, 10]} rotation-x={Math.PI * 0.82} scale={[16, 1.4, 1]} />
          <Lightformer form="rect" intensity={2.2} position={[-9, -1, 9]} rotation-y={Math.PI * 0.8} scale={[1.2, 10, 1]} />
          <Lightformer form="rect" intensity={1.4} color="#f2dcae" position={[9, -2, 9]} rotation-y={-Math.PI * 0.8} scale={[1.2, 8, 1]} />
          <Lightformer form="rect" intensity={0.25} color="#11161a" position={[0, -3.5, 11]} rotation-x={-Math.PI * 0.85} scale={[20, 4, 1]} />
        </Environment>
        <Rig quality={quality} reduced={reduced} />
      </Canvas>
    </div>
  );
}

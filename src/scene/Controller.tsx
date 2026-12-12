import { useFrame, useThree } from '@react-three/fiber';
import { MeshDistortMaterial, RoundedBox } from '@react-three/drei';
import { use, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { input, type ButtonId } from '../lib/input';
import { buzz, stepBuzz } from '../lib/haptic';
import { FINISHES, getState, live, setState, useStore } from '../lib/store';
import {
  LAYOUT,
  batteryTexture,
  bumperGeometry,
  buttonGeometry,
  crossGeometry,
  glyphTexture,
  iconTexture,
  pcbTexture,
  stickCapGeometry,
  stippleTexture,
  surfZ,
  triggerGeometry,
  wordmarkTexture,
} from './geometry';
import { makePourMaterial } from './pourMaterial';
import { Resonance } from './Resonance';
import { dpadPressable, draggableStick, pressable } from './touch';
import { useXray } from './xray';
import { shellsReady } from './shells';
import { inspect, type FocusId } from '../lib/inspect';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const damp = (dt: number, rate = 30) => Math.min(1, dt * rate);

/** Where each layer travels when HG-1 comes apart, and when it starts moving (0..1 of the explode). */
const EXPLODE = {
  controls: { to: [0, 0, 3.4], at: 0.0 },
  top: { to: [0, 0, 2.3], at: 0.08 },
  bumpers: { to: [0, 0.8, 1.2], at: 0.14 },
  triggers: { to: [0, 1.1, -0.6], at: 0.18 },
  core: { to: [0, 0.05, 1.15], at: 0.24 },
  pcb: { to: [0, 0, 0.35], at: 0.3 },
  hapticL: { to: [-0.95, -0.25, -0.1], at: 0.34 },
  hapticR: { to: [0.95, -0.25, -0.1], at: 0.34 },
  battery: { to: [0, -1.05, -0.55], at: 0.4 },
  bottom: { to: [0, 0, -1.8], at: 0.44 },
} as const;
type PartId = keyof typeof EXPLODE;

/** Callouts, in the order the Teardown section lists them. */
export const CALLOUT_PARTS: PartId[] = ['controls', 'top', 'triggers', 'core', 'hapticR', 'battery', 'bottom'];

const M = {
  smoked: new THREE.MeshPhysicalMaterial({
    color: '#0f1215',
    metalness: 0.25,
    roughness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
  }),
  rubber: new THREE.MeshStandardMaterial({
    color: '#0d0f11',
    roughness: 0.9,
    metalness: 0,
  }),
  graphite: new THREE.MeshPhysicalMaterial({
    color: '#1b1f23',
    metalness: 0.4,
    roughness: 0.42,
    clearcoat: 0.5,
  }),
  chrome: new THREE.MeshPhysicalMaterial({
    color: '#e7eaec',
    metalness: 1,
    roughness: 0.08,
  }),
  brass: new THREE.MeshPhysicalMaterial({
    color: '#d9ba7c',
    metalness: 1,
    roughness: 0.22,
  }),
  mercury: new THREE.MeshPhysicalMaterial({
    color: '#eef2f4',
    metalness: 1,
    roughness: 0.04,
    envMapIntensity: 1.4,
  }),
  steel: new THREE.MeshStandardMaterial({
    color: '#9aa3a9',
    metalness: 1,
    roughness: 0.35,
  }),
  cup: new THREE.MeshStandardMaterial({
    color: '#0a0c0d',
    roughness: 0.7,
    metalness: 0.2,
  }),
};

/** A flat decal that sits on the face (glyphs, icons, wordmark). */
function Decal({ map, w, h, color = '#c9ced2', opacity = 0.9 }: { map: THREE.Texture; w: number; h: number; color?: string; opacity?: number }) {
  return (
    <mesh position={[0, 0, 0.004]}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={map} color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function FaceButton({ id, at, accent = false }: { id: ButtonId; at: THREE.Vector2; accent?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const geo = useMemo(() => buttonGeometry(0.16), []);
  const map = useMemo(() => glyphTexture(id), [id]);
  const glyph = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map,
        color: accent ? '#d9ba7c' : '#8d959b',
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [map, accent],
  );
  const base = surfZ(at.x, at.y) - 0.07;
  const lit = useMemo(() => new THREE.Color(accent ? '#fff0c8' : '#ffffff'), [accent]);
  const rest = useMemo(() => new THREE.Color(accent ? '#d9ba7c' : '#8d959b'), [accent]);
  useFrame((_, dt) => {
    const v = input.buttons[id];
    const g = ref.current!;
    g.position.z += (base - v * 0.06 - g.position.z) * damp(dt);
    glyph.color.lerpColors(rest, lit, v);
  });
  return (
    <group ref={ref} position={[at.x, at.y, base]} {...pressable(id)}>
      <mesh geometry={geo} material={M.smoked} />
      <mesh position={[0, 0, 0.162]} material={glyph}>
        <planeGeometry args={[0.15, 0.15]} />
      </mesh>
    </group>
  );
}

function Stick({ side }: { side: 'l' | 'r' }) {
  const pivot = useRef<THREE.Group>(null);
  const cap = useRef<THREE.Group>(null);
  const at = side === 'l' ? LAYOUT.stickL : LAYOUT.stickR;
  const z = surfZ(at.x, at.y);
  const geo = useMemo(() => stickCapGeometry(), []);
  const knurl = useMemo(() => {
    const n = 44;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.022, 0.05, 0.07), M.rubber, n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      o.position.set(Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.12);
      o.rotation.set(0, 0, a);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    return mesh;
  }, []);
  useFrame((_, dt) => {
    const x = side === 'l' ? input.lx : input.rx;
    const y = side === 'l' ? input.ly : input.ry;
    const click = input.buttons[side === 'l' ? 'LS' : 'RS'];
    const g = pivot.current!;
    g.rotation.x += (y * 0.42 - g.rotation.x) * damp(dt, 28);
    g.rotation.y += (x * 0.42 - g.rotation.y) * damp(dt, 28);
    cap.current!.position.z += (0.1 - click * 0.06 - cap.current!.position.z) * damp(dt);
  });
  return (
    <group position={[at.x, at.y, z]} {...draggableStick(side)}>
      {/* machined ring around the well */}
      <mesh material={M.chrome} position={[0, 0, -0.03]}>
        <torusGeometry args={[0.47, 0.03, 16, 96]} />
      </mesh>
      <mesh material={M.cup} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.16]}>
        <cylinderGeometry args={[0.46, 0.4, 0.2, 64, 1, true]} />
      </mesh>
      <mesh material={M.rubber} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.22]}>
        <cylinderGeometry args={[0.41, 0.41, 0.04, 48]} />
      </mesh>
      <group ref={pivot} position={[0, 0, -0.2]}>
        <mesh material={M.steel} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.12]}>
          <cylinderGeometry args={[0.09, 0.11, 0.24, 24]} />
        </mesh>
        <group ref={cap} position={[0, 0, 0.1]}>
          <mesh geometry={geo} material={M.smoked} position={[0, 0, 0.1]} />
          <primitive object={knurl} position={[0, 0, 0.1]} />
          <mesh material={M.brass} position={[0, 0, 0.115]}>
            <torusGeometry args={[0.36, 0.012, 8, 72]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

function Dpad() {
  const ref = useRef<THREE.Mesh>(null);
  const base = useRef<THREE.Group>(null);
  const geo = useMemo(() => crossGeometry(), []);
  const at = LAYOUT.dpad;
  const z = surfZ(at.x, at.y);
  useFrame((_, dt) => {
    const b = input.buttons;
    const m = ref.current!;
    m.rotation.x += ((b.DOWN - b.UP) * 0.22 - m.rotation.x) * damp(dt);
    m.rotation.y += ((b.RIGHT - b.LEFT) * 0.22 - m.rotation.y) * damp(dt);
  });
  return (
    <group ref={base} position={[at.x, at.y, z]} {...dpadPressable(() => base.current)}>
      <mesh material={M.chrome} position={[0, 0, -0.03]}>
        <torusGeometry args={[0.45, 0.025, 16, 96]} />
      </mesh>
      <mesh material={M.graphite} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.1]}>
        <cylinderGeometry args={[0.44, 0.44, 0.08, 64]} />
      </mesh>
      <mesh ref={ref} geometry={geo} material={M.smoked} position={[0, 0, -0.06]} />
    </group>
  );
}

function Pill({ id, at, kind }: { id: ButtonId; at: THREE.Vector2; kind: 'menu' | 'view' }) {
  const ref = useRef<THREE.Group>(null);
  const map = useMemo(() => iconTexture(kind), [kind]);
  const z = surfZ(at.x, at.y);
  useFrame((_, dt) => {
    ref.current!.position.z += (z - input.buttons[id] * 0.04 - ref.current!.position.z) * damp(dt);
  });
  return (
    <group ref={ref} position={[at.x, at.y, z]} {...pressable(id)}>
      <RoundedBox args={[0.22, 0.13, 0.08]} radius={0.05} smoothness={4} material={M.smoked} />
      <group position={[0, 0, 0.04]}>
        <Decal map={map} w={0.14} h={0.07} opacity={0.75} />
      </group>
    </group>
  );
}

/** Home: a glass dome holding a bead of liquid metal that rolls as the pad tilts, inside a light ring. */
function Home({ tilt }: { tilt: React.RefObject<THREE.Group | null> }) {
  const bead = useRef<THREE.Mesh>(null);
  const ring = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f2e0b6', toneMapped: false }), []);
  const glass = useMemo(
    () =>
      // Clear-coated transparent glass, not refraction: transmission makes three render the
      // whole scene a second time every frame, and compile every shader twice, for one dome.
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        metalness: 0,
        roughness: 0.02,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        envMapIntensity: 1.6,
      }),
    [],
  );
  const at = LAYOUT.home;
  const z = surfZ(at.x, at.y);
  const dim = useMemo(() => new THREE.Color('#6b5a36'), []);
  const lit = useMemo(() => new THREE.Color('#fff1cc'), []);
  useFrame((_, dt) => {
    const g = tilt.current;
    const b = bead.current!;
    const k = damp(dt, 6);
    if (g) {
      b.position.x += (-g.rotation.y * 0.12 + input.lx * 0.05 - b.position.x) * k;
      b.position.y += (g.rotation.x * 0.12 - input.ly * 0.05 - b.position.y) * k;
    }
    ring.color.lerpColors(dim, lit, Math.max(input.buttons.HOME, live.activity));
  });
  return (
    <group position={[at.x, at.y, z - 0.02]} {...pressable('HOME')}>
      <mesh material={ring}>
        <torusGeometry args={[0.165, 0.012, 8, 64]} />
      </mesh>
      <mesh material={M.cup} position={[0, 0, -0.03]}>
        <circleGeometry args={[0.16, 48]} />
      </mesh>
      <mesh material={glass} rotation={[Math.PI / 2, 0, 0]}>
        <sphereGeometry args={[0.15, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh ref={bead} material={M.mercury} position={[0, 0, 0.03]} scale={[1, 1, 0.55]}>
        <sphereGeometry args={[0.072, 24, 16]} />
      </mesh>
    </group>
  );
}

function Trigger({ side }: { side: 'l' | 'r' }) {
  const hinge = useRef<THREE.Group>(null);
  const geo = useMemo(() => triggerGeometry(), []);
  const s = side === 'l' ? -1 : 1;
  useFrame((_, dt) => {
    const v = input.buttons[side === 'l' ? 'LT' : 'RT'];
    hinge.current!.rotation.x += (v * 0.42 - hinge.current!.rotation.x) * damp(dt);
  });
  return (
    <group position={[s * 1.4, 1.28, -0.12]} {...pressable(side === 'l' ? 'LT' : 'RT')}>
      <group ref={hinge}>
        <mesh geometry={geo} material={M.graphite} />
      </group>
    </group>
  );
}

function Bumper({ side }: { side: 'l' | 'r' }) {
  const ref = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => bumperGeometry(side), [side]);
  useFrame((_, dt) => {
    const v = input.buttons[side === 'l' ? 'LB' : 'RB'];
    ref.current!.position.y += (-v * 0.05 - ref.current!.position.y) * damp(dt);
  });
  return <mesh ref={ref} geometry={geo} material={M.smoked} position={[0, 0, 0.08]} {...pressable(side === 'l' ? 'LB' : 'RB')} />;
}

function Haptic({ side, spin }: { side: 'l' | 'r'; spin: React.RefObject<number> }) {
  const weight = useRef<THREE.Group>(null);
  const s = side === 'l' ? -1 : 1;
  useFrame((_, dt) => {
    // Each motor's weight spins with its own channel of the rumble.
    const own = side === 'l' ? buzz.s * 70 : buzz.w * 110;
    weight.current!.rotation.x += dt * ((spin.current ?? 0) * (side === 'l' ? 1 : 1.6) + own);
  });
  return (
    <group position={[s * 1.98, -0.95, -0.55]} rotation={[0, 0, s * 0.35]}>
      <mesh material={M.steel} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.2, 0.2, 0.46, 32]} />
      </mesh>
      <mesh material={M.brass} rotation={[0, 0, Math.PI / 2]} position={[s * -0.3, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 0.18, 16]} />
      </mesh>
      <group ref={weight} position={[s * -0.4, 0, 0]}>
        <mesh material={M.brass} rotation={[0, 0, Math.PI / 2]} position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.13, 0.13, 0.12, 24, 1, false, 0, Math.PI]} />
        </mesh>
      </group>
    </group>
  );
}

/** The liquid-metal core: a glass capsule holding 41.2 g of moving metal. */
function Core({ quality }: { quality: 'full' | 'eco' }) {
  const metal = useRef<React.ComponentRef<typeof MeshDistortMaterial>>(null);
  useFrame(() => {
    const m = metal.current;
    if (!m) return;
    // The metal sloshes harder when the motors run.
    m.distort = 0.42 + buzz.s * 0.3 + buzz.w * 0.12;
  });
  const glass = useMemo(
    () =>
      // Same reason as the Home dome: no transmission pass. Full quality gets a brighter coat.
      new THREE.MeshPhysicalMaterial({
        color: quality === 'full' ? '#e8f1f5' : '#cfe0e8',
        roughness: 0.03,
        transparent: true,
        opacity: quality === 'full' ? 0.2 : 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        depthWrite: false,
        envMapIntensity: quality === 'full' ? 1.6 : 1,
      }),
    [quality],
  );
  return (
    <group position={[0, 0.12, -0.3]}>
      <mesh material={glass} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.27, 0.95, 12, 32]} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} scale={[0.85, 1.15, 0.85]}>
        <sphereGeometry args={[0.22, 64, 32]} />
        <MeshDistortMaterial ref={metal} color="#eef2f4" metalness={1} roughness={0.05} distort={0.42} speed={2.2} envMapIntensity={1.4} />
      </mesh>
      {[-0.62, 0.62].map((x) => (
        <mesh key={x} material={M.brass} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.2, 0.2, 0.08, 32]} />
        </mesh>
      ))}
    </group>
  );
}

export function Controller({
  explode,
  tilt,
  quality,
}: {
  explode: React.RefObject<number>;
  tilt: React.RefObject<THREE.Group | null>;
  quality: 'full' | 'eco';
}) {
  // Sculpted in a worker during the boot screen; the stage suspends until they arrive.
  const { front, back } = use(shellsReady);
  const pour = useMemo(() => makePourMaterial(), []);
  const shell = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#16191c',
        metalness: 0.15,
        roughness: 0.62,
        clearcoat: 0.15,
        clearcoatRoughness: 0.5,
        bumpMap: stippleTexture(),
        bumpScale: 1.2,
      }),
    [],
  );
  const tex = useMemo(
    () => ({
      pcb: pcbTexture(),
      battery: batteryTexture(),
      mark: wordmarkTexture(),
    }),
    [],
  );
  const led = useMemo(() => new THREE.MeshBasicMaterial({ color: '#d9ba7c', toneMapped: false }), []);
  const spin = useRef(0);
  const root = useRef<THREE.Group>(null);
  const reduced = useStore((s) => s.reduced);
  useXray(root, [front, back]);
  const parts = useRef<Partial<Record<PartId, THREE.Group | null>>>({});
  const anchor = useMemo(() => new THREE.Vector3(), []);
  const { camera, size, gl, scene } = useThree();
  // Every shader is compiled before the unit is shown, without blocking the page: until then
  // it waits far behind the camera, where nothing draws it.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    gl.compileAsync(scene, camera)
      .catch(() => undefined)
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [gl, scene, camera]);
  const shownFrames = useRef(0);
  useFrame(() => {
    // The first real draw of each shader still costs something on some drivers (ANGLE finishes
    // the program at first use), so the boot screen lifts only after that frame has been drawn.
    if (ready && shownFrames.current < 2 && ++shownFrames.current === 2) setState({ sceneReady: true });
  });
  const ledDim = useMemo(() => new THREE.Color('#5b4c2e'), []);
  const backTo = useMemo(() => new THREE.Color(), []);
  const ledLit = useMemo(() => new THREE.Color('#ffe9b8'), []);

  useLayoutEffect(() => {
    root.current?.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }, []);

  useFrame((state, dt) => {
    const e = explode.current ?? 0;

    // Rumble, made visible: a slow wide wobble from the heavy motor, a fine buzz from the light one.
    stepBuzz(dt);
    const r = root.current;
    if (r) {
      const t = state.clock.elapsedTime;
      const k = reduced ? 0 : 1;
      const s = buzz.s * k;
      const w = buzz.w * k;
      r.position.set(
        Math.sin(t * 41) * 0.022 * s + Math.sin(t * 113) * 0.008 * w,
        Math.sin(t * 37 + 1.3) * 0.016 * s + Math.sin(t * 127 + 0.4) * 0.007 * w,
        0,
      );
      r.rotation.set(
        Math.sin(t * 29) * 0.012 * s,
        Math.sin(t * 33 + 2) * 0.014 * s,
        Math.sin(t * 31 + 0.7) * 0.018 * s + Math.sin(t * 97) * 0.006 * w,
      );
    }
    for (const id of Object.keys(EXPLODE) as PartId[]) {
      const g = parts.current[id];
      if (!g) continue;
      const { to, at } = EXPLODE[id];
      const t = smooth(at, at + 0.56, e);
      g.position.set(to[0] * t, to[1] * t, to[2] * t);
    }
    spin.current = 4 + e * 26 + (input.buttons.LT + input.buttons.RT) * 30;

    // Any input makes the status LED and home ring breathe up.
    let act = 0;
    for (const k in input.buttons) act = Math.max(act, input.buttons[k as ButtonId]);
    act = Math.max(act, Math.hypot(input.lx, input.ly), Math.hypot(input.rx, input.ry));
    live.activity += (Math.min(1, act) - live.activity) * damp(dt, act > live.activity ? 20 : 3);
    led.color.lerpColors(ledDim, ledLit, live.activity);

    // Finish pour.
    const s = getState();
    const wall = performance.now() / 1000;
    const to = FINISHES.find((f) => f.id === s.finish)!;
    const from = FINISHES.find((f) => f.id === live.pourFrom)!;
    const u = pour.uniforms;
    const pt = (wall - live.pourAt) / 1.6;
    const pouring = pt >= 0 && pt < 1 && !s.reduced;
    const src = pouring ? from : to;
    u.uFrom.value.set(src.color);
    u.uFromAcc.value.set(src.accent);
    u.uFromMR.value.set(src.metalness, src.roughness);
    u.uFromPat.value = src.pattern;
    u.uLevel.value = pouring ? 2.4 - 5 * (1 - Math.pow(1 - pt, 2.2)) : -10;
    u.uTo.value.set(to.color);
    u.uToAcc.value.set(to.accent);
    u.uToMR.value.set(to.metalness, to.roughness);
    u.uToPat.value = to.pattern;
    u.uTime.value = s.reduced ? 0 : state.clock.elapsedTime;
    // The back follows the pour a beat behind the face.
    const bt = pouring ? Math.min(1, Math.max(0, pt * 1.4 - 0.3)) : 1;
    shell.color.set(from.back).lerp(backTo.set(to.back), bt);

    // Where the inspected part sits on screen, for the hero tag.
    if (inspect.id && root.current) {
      const a = FOCUS_ANCHOR[inspect.id];
      root.current.localToWorld(anchor.set(a[0], a[1], a[2]));
      anchor.project(camera);
      inspect.x = ((anchor.x + 1) / 2) * size.width;
      inspect.y = ((1 - anchor.y) / 2) * size.height;
      inspect.on = anchor.z < 1;
    }

    CALLOUT_PARTS.forEach((id, i) => {
      const g = parts.current[id];
      if (!g) return;
      const o = ANCHOR_OFFSET[id];
      g.localToWorld(anchor.set(o[0], o[1], o[2]));
      anchor.project(camera);
      live.anchors[i] = {
        x: ((anchor.x + 1) / 2) * size.width,
        y: ((1 - anchor.y) / 2) * size.height,
        on: anchor.z < 1,
      };
    });
  });

  const L = LAYOUT;
  return (
    <group position-z={ready ? 0 : 5000}>
      <group ref={root}>
        <group ref={(g) => void (parts.current.bottom = g)}>
          <mesh geometry={back} material={shell} />
          <Resonance reduced={reduced} />
          {/* USB-C on the top edge */}
          <RoundedBox args={[0.34, 0.09, 0.14]} radius={0.04} smoothness={3} material={M.cup} position={[0, 1.6, -0.3]} />
        </group>

        <group ref={(g) => void (parts.current.top = g)}>
          <mesh geometry={front} material={pour.material} />
          {/* status LED slit */}
          <RoundedBox
            args={[0.46, 0.035, 0.03]}
            radius={0.015}
            smoothness={2}
            material={led}
            position={[L.led.x, L.led.y, surfZ(L.led.x, L.led.y) - 0.01]}
          />
          <group position={[L.mark.x, L.mark.y, surfZ(L.mark.x, L.mark.y)]} rotation={[-0.05, 0, 0]}>
            <Decal map={tex.mark} w={0.95} h={0.18} color="#9aa2a8" opacity={0.65} />
          </group>
        </group>

        <group ref={(g) => void (parts.current.controls = g)}>
          <Stick side="l" />
          <Stick side="r" />
          <Dpad />
          <FaceButton id="A" at={L.A} accent />
          <FaceButton id="B" at={L.B} />
          <FaceButton id="X" at={L.X} />
          <FaceButton id="Y" at={L.Y} />
          <Pill id="SELECT" at={L.select} kind="view" />
          <Pill id="START" at={L.start} kind="menu" />
          <Home tilt={tilt} />
        </group>

        <group ref={(g) => void (parts.current.bumpers = g)}>
          <Bumper side="l" />
          <Bumper side="r" />
        </group>
        <group ref={(g) => void (parts.current.triggers = g)}>
          <Trigger side="l" />
          <Trigger side="r" />
        </group>

        <group ref={(g) => void (parts.current.core = g)}>
          <Core quality={quality} />
        </group>

        <group ref={(g) => void (parts.current.pcb = g)}>
          <RoundedBox args={[3.5, 1.5, 0.05]} radius={0.02} smoothness={2} position={[0, 0.42, -0.08]}>
            <meshStandardMaterial map={tex.pcb} roughness={0.6} metalness={0.2} />
          </RoundedBox>
        </group>

        <group ref={(g) => void (parts.current.hapticL = g)}>
          <Haptic side="l" spin={spin} />
        </group>
        <group ref={(g) => void (parts.current.hapticR = g)}>
          <Haptic side="r" spin={spin} />
        </group>

        <group ref={(g) => void (parts.current.battery = g)}>
          <RoundedBox args={[1.35, 0.46, 0.26]} radius={0.06} smoothness={3} position={[0, -0.38, -0.45]}>
            <meshStandardMaterial map={tex.battery} roughness={0.5} />
          </RoundedBox>
        </group>
      </group>
    </group>
  );
}

/** Where on each part its callout line attaches (part-local, before the part moves). */
const ANCHOR_OFFSET: Record<PartId, [number, number, number]> = {
  controls: [LAYOUT.stickL.x, LAYOUT.stickL.y + 0.3, 0.75],
  top: [2.0, 0.35, 0.45],
  bumpers: [1.3, 1.6, 0.1],
  triggers: [-1.4, 1.75, -0.3],
  core: [0.65, 0.12, -0.3],
  pcb: [1.6, 0.9, -0.08],
  hapticL: [-1.98, -0.95, -0.55],
  hapticR: [2.08, -1.1, -0.55],
  battery: [0.6, -0.5, -0.45],
  bottom: [-2.4, -0.9, -0.9],
};

const at3 = (v: THREE.Vector2, dz = 0.1): [number, number, number] => [v.x, v.y, surfZ(v.x, v.y) + dz];
/** Where the hero tag pins to for each inspected part (controller-local). */
const FOCUS_ANCHOR: Record<FocusId, [number, number, number]> = {
  LT: [-1.4, 1.55, -0.2],
  RT: [1.4, 1.55, -0.2],
  LB: [-1.45, 1.4, 0.2],
  RB: [1.45, 1.4, 0.2],
  A: at3(LAYOUT.A),
  B: at3(LAYOUT.B),
  X: at3(LAYOUT.X),
  Y: at3(LAYOUT.Y),
  DPAD: at3(LAYOUT.dpad, 0.05),
  STICK_L: at3(LAYOUT.stickL, 0.3),
  STICK_R: at3(LAYOUT.stickR, 0.3),
  MENU: at3(LAYOUT.select.clone().add(LAYOUT.start).multiplyScalar(0.5), 0.05),
  HOME: at3(LAYOUT.home, 0.1),
};

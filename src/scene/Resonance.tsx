import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { buzz } from '../lib/haptic';

// The resonance field: what the two haptic motors are doing, drawn on the air behind HG-1.
// The heavy left motor sends wide, slow brass rings from where it sits in the grip; the light
// right motor sends fine, fast silver ones. Big moments push a single pressure ring out from
// the core. Everything is additive light, so at rest there is nothing here at all.

const vert = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const frag = /* glsl */ `
  uniform float uTime, uS, uW, uShock, uShockAmp, uCalm;
  uniform vec3 uBrass, uSilver;
  varying vec2 vP;

  // Distance to a rounded box roughly the size of the shell, so rings hug the silhouette.
  float body(vec2 p) {
    vec2 q = abs(p - vec2(0.0, 0.05)) - vec2(2.35, 1.05);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.45;
  }

  void main() {
    vec2 p = vP;
    float t = uTime * (1.0 - uCalm);

    // Heavy motor, left grip: wide slow rings.
    float dL = length((p - vec2(-1.98, -0.95)) * vec2(1.0, 1.1));
    float rl = 0.5 + 0.5 * sin(dL * 6.0 - t * 11.0);
    float ringsL = pow(rl, 7.0) * exp(-dL * 0.62) * uS;

    // Light motor, right grip: fine fast rings.
    float dR = length((p - vec2(1.98, -0.95)) * vec2(1.0, 1.1));
    float rr = 0.5 + 0.5 * sin(dR * 15.0 - t * 30.0);
    float ringsR = pow(rr, 9.0) * exp(-dR * 0.8) * uW;

    // A halo that follows the outline of the shell, brighter the harder it is driven.
    float b = body(p);
    float halo = exp(-max(b, 0.0) * 2.6) * smoothstep(-0.6, 0.15, b);
    float drive = uS * 0.75 + uW * 0.45;

    // Pressure ring from the core.
    float rad = uShock * 4.8;
    float sw = exp(-pow((max(b, -0.4) + 0.4 - rad) * 2.6, 2.0)) * uShockAmp * exp(-uShock * 1.9);
    float swInner = exp(-pow((max(b, -0.4) + 0.4 - rad * 0.72) * 4.0, 2.0)) * uShockAmp * 0.45 * exp(-uShock * 2.4);

    // Fade out well before the plane's edges.
    float edge = smoothstep(4.6, 3.2, abs(p.x)) * smoothstep(3.4, 2.4, abs(p.y));

    vec3 col = uBrass * (ringsL * 1.25 + halo * drive * 0.55 + sw * 1.1)
             + uSilver * (ringsR * 1.05 + swInner);
    col *= edge;
    // The canvas is transparent over the page, so the light must carry its own coverage
    // (premultiplied); solid alpha would paint the plane black over the background.
    gl_FragColor = vec4(col, clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0));
  }
`;

export function Resonance({ reduced }: { reduced: boolean }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uS: { value: 0 },
          uW: { value: 0 },
          uShock: { value: 10 },
          uShockAmp: { value: 0 },
          uCalm: { value: 0 },
          uBrass: { value: new THREE.Color('#d9ba7c').multiplyScalar(1.15) },
          uSilver: { value: new THREE.Color('#dfe8ee') },
        },
      }),
    [],
  );

  useFrame((state) => {
    const u = mat.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uS.value = buzz.s;
    u.uW.value = buzz.w;
    u.uShock.value = (performance.now() - buzz.shockAt) / 1000;
    u.uShockAmp.value = reduced ? 0 : buzz.shockAmp;
    u.uCalm.value = reduced ? 1 : 0;
  });

  return (
    <mesh material={mat} position={[0, 0, -0.85]} renderOrder={-1}>
      <planeGeometry args={[9.6, 7.2]} />
    </mesh>
  );
}

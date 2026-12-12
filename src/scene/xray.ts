import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useStore } from '../lib/store';

// X-ray: a scan line sweeps down HG-1 and everything above it turns to its bare mesh, so you
// can see it is built from code: the sculpted shells' triangles, the parts inside, no model.
// Each mesh gets a wireframe twin sharing its geometry; one clipping plane hides the solid
// above the line and its twin hides the wire below.

export const xrayStats = { triangles: 0, meshes: 0, ready: false };

const TOP = 5.5;
const BOTTOM = -5.5;
const SPEED = 12; // world units per second, about 0.9 s for the sweep

// The canvas is transparent over the page, so light is added premultiplied (One/One):
// plain additive blending would also stack alpha and darken the page behind it.
const ADD = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneFactor,
} as const;

/**
 * Every part is far too dense to read as raw wireframe, so each gets a CAD surface view:
 * contour lines of its height, a grid, and a glowing silhouette. Shells in brass, parts in steel.
 */
function surface(color: string, clip: THREE.Plane, grid = 6, contour = 22, strength = 1) {
  return new THREE.ShaderMaterial({
    ...ADD,
    clipping: true,
    clippingPlanes: [clip],
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uGrid: { value: grid },
      uContour: { value: contour },
      uStrength: { value: strength },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <clipping_planes_pars_vertex>
      varying vec3 vL;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vL = position;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform vec3 uColor;
      uniform float uGrid, uContour, uStrength;
      varying vec3 vL;
      varying vec3 vN;
      varying vec3 vV;
      float iso(float v, float w) {
        float d = abs(fract(v - 0.5) - 0.5) / max(fwidth(v), 1e-4);
        return 1.0 - min(d / w, 1.0);
      }
      void main() {
        #include <clipping_planes_fragment>
        float grid = max(iso(vL.x * uGrid, 0.8), iso(vL.y * uGrid, 0.8));
        float contour = iso(vL.z * uContour, 1.1);
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0);
        float a = clamp((grid * 0.22 + contour * 0.6 + rim * 0.8 + 0.025) * uStrength, 0.0, 1.0);
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
  });
}

export function useXray(root: React.RefObject<THREE.Group | null>, shells: THREE.BufferGeometry[]) {
  const on = useStore((s) => s.xray);
  const reduced = useStore((s) => s.reduced);
  const { gl, scene } = useThree();

  const planes = useMemo(
    () => ({
      // Solid parts show below the line (y < c), wire above it (y > c).
      solid: new THREE.Plane(new THREE.Vector3(0, -1, 0), TOP),
      wire: new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP),
    }),
    [],
  );
  const mats = useMemo(
    () => ({ shell: surface('#e2c48a', planes.wire), part: surface('#cfdae0', planes.wire, 14, 40, 0.8) }),
    [planes],
  );
  const line = useMemo(() => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 0.03),
      new THREE.MeshBasicMaterial({ ...ADD, color: '#fff3d6', premultipliedAlpha: true, toneMapped: false }),
    );
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 0.5),
      new THREE.ShaderMaterial({
        ...ADD,
        uniforms: {},
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader:
          'varying vec2 vUv; void main(){ float d = abs(vUv.y - .5) * 2.; float e = smoothstep(1., .0, abs(vUv.x - .5) * 2.); float a = exp(-d * 5.) * e * .55; gl_FragColor = vec4(vec3(.85,.73,.49) * a, a); }',
      }),
    );
    g.add(glow, core);
    g.visible = false;
    g.renderOrder = 10;
    return g;
  }, []);

  const st = useRef({ built: false, c: TOP, originals: new Set<THREE.Material>(), twins: [] as THREE.Object3D[], solidHidden: false });

  useEffect(() => {
    scene.add(line);
    return () => void scene.remove(line);
  }, [scene, line]);

  function build() {
    const r = root.current;
    if (!r || st.current.built) return;
    gl.localClippingEnabled = true;
    const meshes: THREE.Mesh[] = [];
    r.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.noXray) return;
      const mat = m.material as THREE.Material;
      if ((mat as THREE.ShaderMaterial).isShaderMaterial) return; // the resonance field
      if ((mat as THREE.MeshBasicMaterial).map && mat.transparent) return; // printed decals
      meshes.push(m);
    });
    let tris = 0;
    for (const m of meshes) {
      const g = m.geometry;
      const count = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
      tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * count;
      const wmat = shells.includes(g) ? mats.shell : mats.part;
      let twin: THREE.Mesh;
      if ((m as THREE.InstancedMesh).isInstancedMesh) {
        const im = m as THREE.InstancedMesh;
        const t = new THREE.InstancedMesh(g, wmat, im.count);
        t.instanceMatrix = im.instanceMatrix;
        twin = t;
      } else twin = new THREE.Mesh(g, wmat);
      twin.userData.noXray = true;
      twin.raycast = () => {};
      twin.visible = false;
      m.add(twin);
      st.current.twins.push(twin);
      const list = Array.isArray(m.material) ? m.material : [m.material];
      for (const mm of list) {
        if (st.current.originals.has(mm)) continue;
        st.current.originals.add(mm);
        mm.clippingPlanes = [planes.solid];
        mm.needsUpdate = true;
      }
    }
    xrayStats.triangles = Math.round(tris);
    xrayStats.meshes = meshes.length;
    xrayStats.ready = true;
    st.current.built = true;
  }

  useFrame((_, delta) => {
    const s = st.current;
    // Built on the first frame, under the boot screen, so the solids compile with their
    // clipping plane once and turning X-ray on never stalls.
    if (!s.built) build();
    if (!s.built) return;
    // A frame that stalls (a shader compiling) must not skip the sweep.
    const dt = Math.min(delta, 1 / 30);
    const target = on ? BOTTOM : TOP;
    if (reduced) s.c = target;
    else s.c += Math.sign(target - s.c) * Math.min(Math.abs(target - s.c), SPEED * dt);
    planes.solid.constant = s.c;
    planes.wire.constant = -s.c;

    const sweeping = s.c > BOTTOM + 0.01 && s.c < TOP - 0.01;
    const anyWire = s.c < TOP - 0.01;
    for (const t of s.twins) t.visible = anyWire;
    // Once fully in X-ray, stop drawing the clipped-away solids at all.
    const hideSolid = s.c <= BOTTOM + 0.01;
    if (hideSolid !== s.solidHidden) {
      s.solidHidden = hideSolid;
      for (const m of s.originals) m.visible = !hideSolid;
    }

    line.visible = sweeping;
    if (sweeping && root.current) {
      const p = new THREE.Vector3();
      root.current.getWorldPosition(p);
      line.position.set(p.x, s.c, p.z + 2.2);
    }
  });
}

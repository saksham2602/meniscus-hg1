import * as THREE from 'three';

/**
 * The top shell's material. A new finish is poured on from above: everything above a
 * falling world-space level takes the new finish, with drips running ahead of the line
 * and a wet darker band right at the edge.
 *
 * Special runs are drawn here too, in the shell's own coordinates so they ride with it:
 *   1  split mask: blacked-out teardrops round the sticks and buttons, dipped grip tips
 *   2  veins: domain-warped ridges in the accent colour that pulse slowly
 *   3  magma: obsidian plates split by glowing cracks
 */
export function makePourMaterial() {
  const uniforms = {
    uFrom: { value: new THREE.Color('#dfe4e7') },
    uTo: { value: new THREE.Color('#dfe4e7') },
    uFromAcc: { value: new THREE.Color('#dfe4e7') },
    uToAcc: { value: new THREE.Color('#dfe4e7') },
    uFromMR: { value: new THREE.Vector2(1, 0.12) },
    uToMR: { value: new THREE.Vector2(1, 0.12) },
    uFromPat: { value: 0 },
    uToPat: { value: 0 },
    uLevel: { value: -10 },
    uTime: { value: 0 },
  };
  const m = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    metalness: 1,
    roughness: 0.12,
    clearcoat: 0.6,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.15,
  });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;\nvarying vec3 vOp;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvOp = transformed;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWp;
varying vec3 vOp;
uniform vec3 uFrom; uniform vec3 uTo; uniform vec3 uFromAcc; uniform vec3 uToAcc;
uniform vec2 uFromMR; uniform vec2 uToMR; uniform float uFromPat; uniform float uToPat;
uniform float uLevel; uniform float uTime;

float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vno(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), u.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), u.x), u.y);
}
// A line of half-width w around d = 0, antialiased to the pixel.
float aaLine(float d, float w) { float f = fwidth(d) + 1e-4; return 1.0 - smoothstep(w - f, w + f, d); }
float aaStep(float d) { float f = fwidth(d) + 1e-4; return smoothstep(-f, f, d); }

vec2 hsh2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
// Distance to the nearest Voronoi cell wall: cracks between cooled plates.
float crackDist(vec2 x) {
  vec2 n = floor(x); vec2 f = fract(x); vec2 mg = vec2(0.0); vec2 mr = vec2(0.0); float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)); vec2 r = g + hsh2(n + g) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j)); vec2 r = g + hsh2(n + g) - f;
    if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return md;
}

// x: toward the accent colour, y: glow
vec2 hgPattern(float pat, vec2 q) {
  if (pat < 0.5) return vec2(0.0);
  if (pat < 1.5) {
    float side = q.x < 0.0 ? -1.0 : 1.0;
    vec2 d = q - (side < 0.0 ? vec2(-1.12, 0.69) : vec2(1.27, 0.8));
    float a = side * 0.5;
    d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
    float e = length(d / vec2(0.86 + 0.14 * d.x * side, 0.6));
    float eye = 1.0 - aaStep(e - 1.0);
    float tip = 1.0 - aaStep(q.y + 1.2 - 0.07 * sin(q.x * 2.3));
    return vec2(max(eye, tip), 0.0);
  }
  if (pat < 2.5) {
    vec2 p = q * 1.25;
    vec2 w = vec2(vno(p * 0.8 + 3.1), vno(p * 0.8 - 7.7)) - 0.5;
    float n1 = vno(p * 1.6 + w * 2.2);
    float n2 = vno(p * 4.2 + w * 3.0 + 11.0);
    float v1 = aaLine(abs(n1 - 0.5), 0.02);
    float near = 1.0 - smoothstep(0.04, 0.2, abs(n1 - 0.5));
    float v2 = aaLine(abs(n2 - 0.5), 0.012) * near;
    float v = max(v1, v2 * 0.8);
    float pulse = 0.5 + 0.5 * sin(uTime * 2.1 - length(q) * 2.6);
    return vec2(v, v * (0.35 + 0.65 * pulse));
  }
  // Magma: obsidian plates, molten seams, heat bleeding a little way into the rock.
  vec2 p = q * 1.15 + (vec2(vno(q * 1.3), vno(q * 1.3 + 5.0)) - 0.5) * 0.8;
  float e = crackDist(p);
  float crack = aaLine(e, 0.016 + 0.022 * vno(q * 3.0));
  float halo = exp(-e * 16.0);
  float flick = 0.72 + 0.28 * sin(uTime * 1.6 + vno(q * 1.7) * 6.2831853);
  return vec2(max(crack, halo * 0.22), (crack + halo * 0.3) * flick);
}

struct HgSurf { vec3 c; vec2 mr; float g; };
HgSurf hgShade(float pat, vec3 base, vec3 acc, vec2 mr, vec2 q) {
  vec2 k = hgPattern(pat, q);
  HgSurf o;
  vec2 accMR = pat < 1.5 ? vec2(0.15, 0.55) : pat < 2.5 ? vec2(0.1, 0.32) : vec2(0.0, 0.6);
  o.c = mix(base, acc, k.x);
  o.mr = mix(mr, accMR, k.x);
  o.g = k.y;
  return o;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float drip = pow(abs(sin(vWp.x * 4.7 + 1.3)), 10.0) * 0.55
           + pow(abs(sin(vWp.x * 9.3 + 0.4)), 16.0) * 0.32
           + sin(vWp.x * 23.0) * 0.015;
float edge = uLevel - drip;
float tPour = smoothstep(edge - 0.012, edge + 0.012, vWp.y);
float band = smoothstep(0.09, 0.0, abs(vWp.y - edge));
HgSurf sFrom = hgShade(uFromPat, uFrom, uFromAcc, uFromMR, vOp.xy);
HgSurf sTo = hgShade(uToPat, uTo, uToAcc, uToMR, vOp.xy);
diffuseColor.rgb = mix(sFrom.c, sTo.c, tPour) * (1.0 - 0.28 * band);
vec2 hgMR = mix(sFrom.mr, sTo.mr, tPour);
vec3 hgGlow = mix(uFromAcc * sFrom.g, uToAcc * sTo.g, tPour);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = hgMR.y * (1.0 - 0.6 * band);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
metalnessFactor = hgMR.x;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += hgGlow * 0.9;`,
      );
  };
  return { material: m, uniforms };
}

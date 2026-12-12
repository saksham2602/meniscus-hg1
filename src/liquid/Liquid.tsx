import { useEffect, useRef } from 'react';
import { live, getState } from '../lib/store';

// Liquid metal as a fragment shader on one full-screen triangle. The surface height
// comes from live.flood: 0..1 fills the screen bottom-up, 1..2 drains it top-down, so a
// station change reads as the cell flooding and emptying. The pointer drops ripples.

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `precision highp float;
uniform vec2 uRes; uniform float uTime; uniform float uLevel; uniform vec3 uMouse; uniform float uFall;

vec3 hash3(vec2 p){ vec3 q = vec3(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3)), dot(p,vec2(419.2,371.9))); return fract(sin(q)*43758.5453); }
float noise(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  float a=hash3(i).x, b=hash3(i+vec2(1,0)).x, c=hash3(i+vec2(0,1)).x, d=hash3(i+vec2(1,1)).x;
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<3;i++){ v+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return v; }

float surfaceAt(float x, float t){
  float amp = 0.07;
  float s = uLevel * (1.0 + 2.0*amp) - amp;
  s += sin(x*5.0 + t*1.4) * 0.018 + sin(x*11.0 - t*2.2) * 0.009 + (noise(vec2(x*2.6 + t*0.35, t*0.2)) - 0.5) * 0.05;
  // Draining pulls the surface into long sags, filling pushes a rounded front.
  s += uFall * (noise(vec2(x*1.4, t*0.3)) - 0.5) * 0.06;
  float dx = x - uMouse.x; s += exp(-dx*dx*40.0) * 0.035 * uMouse.z;
  return s;
}

float height(vec2 q, float t){
  float h = fbm(q * vec2(1.1, 2.3) + vec2(t*0.05, -t*0.09)) * 1.0;
  vec2 m = vec2(uMouse.x * uRes.x / uRes.y, uMouse.y);
  float d = length(q - m);
  h += sin(d * 46.0 - t * 9.0) * exp(-d * 5.5) * 0.08 * uMouse.z;
  return h;
}

vec3 env(vec3 r){
  // A polished pool reflecting Station 04: bright lamp-lit ceiling, a slate horizon, hazard light off the right.
  float y = r.y;
  vec3 c = mix(vec3(0.30, 0.33, 0.35), vec3(0.84, 0.86, 0.87), smoothstep(-0.45, 0.5, y));
  c += vec3(0.85) * smoothstep(0.52, 0.7, y) * (1.0 - smoothstep(0.88, 1.0, y));
  c *= 1.0 - 0.45 * smoothstep(0.1, 0.0, abs(y + 0.08));
  c *= 1.0 - 0.25 * smoothstep(0.06, 0.0, abs(y - 0.3));
  c += vec3(1.0, 0.85, 0.4) * smoothstep(0.55, 0.95, r.x) * smoothstep(-0.2, 0.3, y) * 0.35;
  return c;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  float t = uTime;
  float surf = surfaceAt(uv.x, t);
  float d = surf - uv.y;                       // > 0 inside the liquid
  if (d < -0.004) { gl_FragColor = vec4(0.0); return; }

  vec2 q = vec2(uv.x * aspect, uv.y);
  float e = 0.0025;
  float h = height(q, t);
  float hx = height(q + vec2(e, 0.0), t) - h;
  float hy = height(q + vec2(0.0, e), t) - h;
  vec3 n = normalize(vec3(-hx / e * 0.11, -hy / e * 0.11, 1.0));

  // The meniscus: the metal curls up to meet the air, so the last sliver bends the normal upward.
  float curl = smoothstep(0.05, 0.0, d);
  n = normalize(n + vec3(0.0, curl * 1.6, 0.0));

  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  r.y = r.y * 1.5 + (uv.y - 0.5) * 0.95;
  vec3 col = env(r);
  float fres = pow(1.0 - max(n.z, 0.0), 3.0);
  col = mix(col * vec3(0.9, 0.93, 0.95), vec3(1.0), fres * 0.5);
  col *= mix(0.8, 1.0, smoothstep(-0.9, 0.0, -d * 1.5));        // deeper is darker
  col += vec3(1.0) * smoothstep(0.012, 0.0, abs(d - 0.004)) * 0.45; // bright lip
  col *= 1.0 - smoothstep(0.012, 0.05, d) * smoothstep(0.09, 0.05, d) * 0.25; // shadow under the lip

  float a = smoothstep(-0.004, 0.002, d);
  gl_FragColor = vec4(col * a, a);
}`;

export function Liquid() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return;
    // Compiled in the background: nothing asks for the result until the program is linked
    // (KHR_parallel_shader_compile), so the page never waits on the GPU driver here.
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT);
    const fs = sh(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    const par = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    let uRes: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uLevel: WebGLUniformLocation | null = null;
    let uMouse: WebGLUniformLocation | null = null;
    let uFall: WebGLUniformLocation | null = null;
    let linked = false;
    const setup = () => {
      linked = true;
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error(gl.getShaderInfoLog(vs) || gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(prog));
        return;
      }
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const U = (n: string) => gl.getUniformLocation(prog, n);
      [uRes, uTime, uLevel, uMouse, uFall] = [U('uRes'), U('uTime'), U('uLevel'), U('uMouse'), U('uFall')];
    };

    let w = 0, h = 0;
    const resize = () => {
      const scale = getState().quality === 'eco' ? 0.5 : Math.min(devicePixelRatio, 1.5) * 0.8;
      w = Math.round(innerWidth * scale);
      h = Math.round(innerHeight * scale);
      cv.width = w;
      cv.height = h;
      gl.viewport(0, 0, w, h);
    };
    resize();
    addEventListener('resize', resize);

    const mouse = { x: 0.5, y: 0.5, z: 0 };
    let lastX = 0, lastY = 0;
    const move = (e: PointerEvent) => {
      const x = e.clientX / innerWidth;
      const y = 1 - e.clientY / innerHeight;
      const v = Math.hypot(x - lastX, y - lastY);
      lastX = x;
      lastY = y;
      mouse.x = x;
      mouse.y = y;
      mouse.z = Math.min(1, mouse.z + v * 12);
    };
    addEventListener('pointermove', move, { passive: true });

    let raf = 0;
    let shown = false;
    const t0 = performance.now();
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!linked) {
        // Without the extension, link on the first idle frame instead of during page load.
        if (!par || gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) setup();
        else return;
      }
      if (!uRes) return;
      const f = live.flood;
      const level = f <= 1 ? f : 2 - f;
      const on = level > 0.001 && !getState().reduced;
      if (on !== shown) {
        shown = on;
        cv.style.visibility = on ? 'visible' : 'hidden';
      }
      if (!on) return;
      mouse.z *= 0.965;
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, (performance.now() - t0) / 1000);
      gl.uniform1f(uLevel, level);
      gl.uniform1f(uFall, f > 1 ? 1 : 0);
      gl.uniform3f(uMouse, mouse.x, mouse.y, mouse.z);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      removeEventListener('pointermove', move);
    };
  }, []);

  return <canvas ref={ref} className="liquid" aria-hidden />;
}

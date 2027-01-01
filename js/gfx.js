// Shared uniforms, GLSL chunks, material patching and GPU-made noise textures.
import * as THREE from 'three';

const V = (v) => ({ value: v });
export const U = {
  uTime: V(0), uFrame: V(0), uPx: V(0.002), // uPx: height of one pixel in clip space
  uSunDir: V(new THREE.Vector3(0.86, 0.14, -0.46).normalize()), uSunCol: V(new THREE.Color(6, 3, 1.4)),
  uZen: V(new THREE.Color(0.10, 0.17, 0.21)), uHor: V(new THREE.Color(0.33, 0.45, 0.49)), uHorSun: V(new THREE.Color(2.2, 0.9, 0.3)),
  uCloudDark: V(new THREE.Color(0.055, 0.082, 0.098)), uCloudLit: V(new THREE.Color(1.6, 0.7, 0.3)), uCover: V(0.4), uIce: V(1),
  uFogDen: V(0.0011), uHaze: V(0.00016), uFogGain: V(1), uSea: V(0),
  uFlash: V(0), uFlashDir: V(new THREE.Vector3(0, 0.3, -1)),
  uWet: V(1), uRain: V(1), uPower: V(1),
  uLed: V(new THREE.Color(0.1, 0.9, 0.8)), uLedRun: V(0.4), uAlarm: V(0),
  uNoise: V(null), uNorm: V(null),
  tHist: V(null), tHistB: V(null), uPrevVP: V(new THREE.Matrix4()), uSSR: V(0),
  uBeamDir: V(new THREE.Vector3(1, 0, 0)), uBeamPos: V(new THREE.Vector3()), uBeam: V(1),
  uFront: V(new THREE.Vector4(0, 0, 0, 0)), // tsunami front: point xz, normal xz
  uCut0: V(new THREE.Matrix4()), uCut1: V(new THREE.Matrix4()), uCutSize: V(new THREE.Vector3(1, 1, 1)),
  uTun: V(new THREE.Vector2(-1, -1)), uZoom: V(1), uMist: V(new THREE.Vector3(-1e4, 0, 0)), uCloudTop: V(new THREE.Color(0, 0, 0)), uMoon: V(0), // uZoom: below 1 through a long lens; uMist: height of the sea of cloud, how much of it there is; uMoon: 1 for a clear night with stars
  uCP: V(Array.from({ length: 6 }, () => new THREE.Vector4(0, -1e5, 1, 0))), uCL: V(Array.from({ length: 6 }, () => new THREE.Vector4())), uCT: V(Array.from({ length: 6 }, () => new THREE.Vector3())), uGlo: V([0, 1].map(() => new THREE.Vector4(0, -1e5, 0, 1))), uGloC: V([0, 1].map(() => new THREE.Vector3())), /* two cars that glow: place, 1 / range, colour */ // every car: place and heading, then head light, tail light, -, height, and the colour its flames and slides throw on the road
};

export const COMMON = /* glsl */ `
uniform float uTime, uFrame, uFogDen, uHaze, uFogGain, uSea, uFlash, uWet, uRain, uPower, uLedRun, uAlarm, uBeam, uCover, uSSR, uMoon;
uniform vec3 uSunDir, uSunCol, uZen, uHor, uHorSun, uCloudDark, uCloudLit, uFlashDir, uLed, uBeamDir, uBeamPos, uMist, uCloudTop;
uniform sampler2D uNoise, uNorm;
float sq(float x){ return x * x; }
float inv(float x){ return clamp(1. - x, 0., 1.); }
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 skyGrad(vec3 d){
  float y = max(d.y, 0.);
  float s = max(dot(d, uSunDir), 0.);
  float sh = max(dot(normalize(vec3(d.x, 1e-4, d.z)), normalize(vec3(uSunDir.x, 0., uSunDir.z))), 0.);
  vec3 c = mix(uHor, uZen, 1. - exp(-y * 4.2));
  float band = exp(-y * 6.5);
  c += uHorSun * (pow(sh, 5.) * .62 * band + pow(sh, 1.6) * .1 * exp(-y * 11.) + pow(s, 60.) * .7 + pow(s, 9.) * .16);
  return c;
}
vec3 fogColor(vec3 d){ return skyGrad(vec3(d.x, .035 + max(d.y, 0.) * .6, d.z)) * uFogGain + uFlash * vec3(.10, .13, .17); }
vec3 air(vec3 col, vec3 wp){
  vec3 v = wp - cameraPosition; float d = length(v); vec3 dir = v / max(d, 1e-3);
  const float H = .0135;
  float b = dir.y * H, a = uFogDen * exp(-max(cameraPosition.y - uSea, 0.) * H);
  float od = a * (abs(b * d) > 1e-3 ? (1. - exp(-b * d)) / b : d) + uHaze * d;
  float f = 1. - exp(-od);
  col = mix(col, fogColor(dir), f);
  return col;
}
vec3 atmos(vec3 col, vec3 wp){ // near a sea of cloud everything far enough away turns to mist
  if (uMist.y > 0.) { float h = wp.y - uMist.x; if (h < 46.) { h += 26. * (texture2D(uNoise, wp.xz * .0021 + vec2(uTime * .0016, 0.)).r - .5) + 12. * (texture2D(uNoise, wp.xz * .0083 - vec2(uTime * .0031, 0.)).g - .5); col = mix(col, uCloudTop * (.62 + .2 * clamp(h * .04, 0., 1.)), sq(smoothstep(25., -2., h)) * smoothstep(50., 240., distance(wp, cameraPosition)) * uMist.y); } }
  return air(col, wp);
}
`;

const SSR = /* glsl */ `
uniform sampler2D tHist, tHistB; uniform mat4 uPrevVP;
vec4 traceSSR(vec3 P, vec3 R, float rough){
  if (uSSR < .5) return vec4(0.);
  float j = ign(gl_FragCoord.xy + mod(uFrame, 32.) * 5.588);
  int N = int(uSSR); float gr = N > 30 ? 1.165 : N > 22 ? 1.25 : 1.40, dt = N > 30 ? .34 : N > 22 ? .42 : .55, t = .2 + j * dt, t0 = 0.; bool hit = false; vec4 c, A = uPrevVP * vec4(P, 1.), B = uPrevVP * vec4(R, 0.); // a straight line stays straight on the screen: one step is one addition
  for (int i = 0; i < N; i++){
    c = A + B * t;
    if (c.w < .2) break;
    vec2 uv = c.xy / c.w * .5 + .5;
    if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) break;
    float dz = c.w - texture2D(tHist, uv).a;
    if (dz > 0. && dz < max(dt * 2.3 + .4, 1.5)) { hit = true; break; }
    t0 = t; dt *= gr; t += dt;
  }
  if (!hit) {
    c = B; if (c.w < .02) return vec4(0.); vec2 uv = c.xy / c.w * .5 + .5; if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1. || texture2D(tHist, uv).a < 2500.) return vec4(0.);
    vec2 e = smoothstep(vec2(0.), vec2(.09, .06), uv) * (1. - smoothstep(vec2(.86, .80), vec2(1., .99), uv)); return vec4(min(texture2D(tHistB, uv).rgb, vec3(8.)), e.x * e.y * .9);
  }
  float a = t0, b = t;
  for (int i = 0; i < 4; i++){
    float m = (a + b) * .5; c = A + B * m;
    vec2 uv = c.xy / c.w * .5 + .5;
    if (c.w - texture2D(tHist, uv).a > 0.) b = m; else a = m;
  }
  c = A + B * b;
  vec2 uv = c.xy / c.w * .5 + .5;
  float off = abs(c.w - texture2D(tHist, uv).a) / (1.4 + b * .08);
  vec3 col = mix(texture2D(tHist, uv).rgb, texture2D(tHistB, uv).rgb, smoothstep(.03, .24, rough));
  vec2 e = smoothstep(vec2(0.), vec2(.09, .06), uv) * (1. - smoothstep(vec2(.91, .94), vec2(1.), uv));
  return vec4(min(col, vec3(8.)), e.x * e.y * (1. - smoothstep(.35, 1.1, off)));
}
`;

let keyN = 0;
// Adds world position, custom fog and optional snippets to a built-in material.
const GLOW = `uniform vec3 uGloC[2]; varying vec3 vGlA, vGlB;
float glowOf(vec3 d, vec3 n){ float q = dot(d, d); return q > 1. ? 0. : max(dot(n, d) * inversesqrt(q + 1e-4) * .85 + .15, 0.) * sq(1. - q) / (.06 + q); }
vec3 carGlow(vec3 alb, vec3 n){ float a = glowOf(vGlA, n), b = glowOf(vGlB, n); return a + b > 0. ? (uGloC[0] * a + uGloC[1] * b) * (min(alb, vec3(.5)) + .025) : vec3(0.); }`; // the light a glowing car throws on road, rails, walls and trees around it: one comparison for everything out of its reach
export function patch(mat, o = {}) {
  const key = o.key || 'p' + keyN++;
  mat.fog = false;
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${o.key === 'car' ? '' : 'uniform vec4 uGlo[2]; varying vec3 vGlA, vGlB;'}\nvarying vec3 vW; uniform float uTime, uSea;\n${o.vPars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vMain || ''}`)
      .replace('#include <project_vertex>', `
        vec4 wp0 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wp0 = instanceMatrix * wp0;
        #endif
        wp0 = modelMatrix * wp0;
        ${o.vWorld || ''}
        vW = wp0.xyz;
        vec4 mvPosition = viewMatrix * wp0;
        gl_Position = projectionMatrix * mvPosition; ${o.key === 'car' ? '' : 'vGlA = mat3(viewMatrix) * (uGlo[0].xyz - vW) * uGlo[0].w; vGlB = mat3(viewMatrix) * (uGlo[1].xyz - vW) * uGlo[1].w;'}`)
      .replace('#include <worldpos_vertex>', `
        #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
          vec4 worldPosition = wp0;
        #endif`);
    const own = o.key === 'car'; let f = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${COMMON}\n${own ? '' : GLOW}\n${o.ssr ? SSR : ''}\n${o.fPars || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.color || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.surf || ''}`)
      .replace('#include <normal_fragment_maps>', `if (!(dot(normal, normal) > .2)) normal = vec3(0., 0., 1.);\n#include <normal_fragment_maps>\n${o.normal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emis || ''}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${o.light || ''}`)
      .replace('#include <opaque_fragment>', `${o.out || ''}\n${own ? '' : 'outgoingLight += carGlow(diffuseColor.rgb, normal);'}\n#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `gl_FragColor.rgb = min(atmos(gl_FragColor.rgb, vW), vec3(260.));\n${o.post || ''}`)
      .replace('#include <dithering_fragment>', o.mask !== undefined ? `gl_FragColor.a = ${typeof o.mask === 'number' ? o.mask.toFixed(1) : o.mask};` : '');
    s.fragmentShader = f;
    if (o.after) o.after(s);
  };
  return mat;
}

export const toWorldN = `vec3 nW = normalize((vec4(normal, 0.) * viewMatrix).xyz);`;
export const toViewN = `normal = normalize((viewMatrix * vec4(nW, 0.)).xyz);`;

// ---- fullscreen passes ----
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fsMesh = new THREE.Mesh(tri); fsMesh.frustumCulled = false;
const fsScene = new THREE.Scene(); fsScene.add(fsMesh); fsScene.matrixWorldAutoUpdate = false;
export function pass(frag, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'varying vec2 vUv;\n' + frag, ...extra,
  });
}
export function blit(r, mat, target) { fsMesh.material = mat; r.setRenderTarget(target); r.render(fsScene, fsCam); }

const NOISE = /* glsl */ `
uniform float uSeed;
vec2 g2(vec2 p, float per){ p = mod(p, per); vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973) + uSeed); q += dot(q, q.yzx + 33.33); float a = 6.2831853 * fract((q.x + q.y) * q.z); return vec2(cos(a), sin(a)); }
float pn(vec2 p, float per){ vec2 i = floor(p), f = p - i; vec2 u = f*f*f*(f*(f*6.-15.)+10.);
  return 1.45 * mix(mix(dot(g2(i,per),f), dot(g2(i+vec2(1,0),per),f-vec2(1,0)), u.x), mix(dot(g2(i+vec2(0,1),per),f-vec2(0,1)), dot(g2(i+vec2(1,1),per),f-vec2(1,1)), u.x), u.y); }
float fb(vec2 uv, float per, int oct, float gain){ float s=0., a=1., n=0.; for(int i=0;i<8;i++){ if(i>=oct) break; s+=a*pn(uv*per+float(i)*3.7*0., per); n+=a; a*=gain; per*=2.; } return s/n; }
float cell(vec2 uv, float per){ vec2 p=uv*per, i=floor(p), f=p-i; float m=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y); vec2 h=g2(i+o,per)*.42+.5; m=min(m,length(o+h-f)); } return m; }
`;
export function makeNoise(r) {
  const mk = (size, frag, seed) => {
    const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 8 });
    const m = pass(NOISE + frag, { uSeed: { value: seed } });
    blit(r, m, rt); m.dispose(); return rt.texture;
  };
  U.uNoise.value = mk(1024, /* glsl */ `void main(){
    float a = fb(vUv, 4., 8, .52) * 1.5 * .5 + .5;
    float b = 1. - abs(fb(vUv + .37, 6., 7, .55)) * 2.4;
    float c = cell(vUv, 24.);
    float d = fb(vUv + .71, 32., 5, .6) * .9 + .5;
    gl_FragColor = clamp(vec4(a, b, c, d), 0., 1.); }`, 0.13);
  // rg: water ripple slope, b: foam lace, a: grain height
  U.uNorm.value = mk(1024, /* glsl */ `
    float wh(vec2 u){ vec2 w = u + vec2(pn(u*4.,4.), pn(u*4.+2.,4.)) * .035; float r = 0., a = 1., per = 8.; for (int i=0;i<5;i++){ r += a * (1. - abs(pn(w*per, per))); a *= .52; per *= 2.; } return r; }
    void main(){ float e = 1./1024.;
      float h = wh(vUv), hx = wh(vUv + vec2(e,0)), hy = wh(vUv + vec2(0,e));
      float l = min(cell(vUv + vec2(pn(vUv*12.,12.), pn(vUv*12.+3.,12.))*.03, 14.), cell(vUv + .5 + vec2(pn(vUv*20.,20.), pn(vUv*20.+5.,20.))*.02, 31.) * 1.25);
      float lace = smoothstep(.18, .62, l);
      gl_FragColor = clamp(vec4((h-hx)*14.+.5, (h-hy)*14.+.5, lace, fb(vUv, 48., 5, .62)*.9+.5), 0., 1.); }`, 0.41);
}

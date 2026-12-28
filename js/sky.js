// Storm sky dome, lightning and image-based lighting.
import * as THREE from 'three';
import { U, COMMON, pass, blit } from './gfx.js';
import { rng, clamp } from './util.js';

// The clouds have real thickness: a ray walks through the layer, and from each point another walks towards the sun.
// That is far too much to do for every pixel, so a panorama is worked out a strip at a time in the background,
// and the sky fades from one finished panorama to the next while the wind carries both along.
const WIND = [0.030, 0.012];
const BAKE = /* glsl */ `
uniform vec4 uTile; uniform vec2 uWO; uniform float uEv, uSteps, uIce; float L0;
float N(vec2 p, float f){ return textureLod(uNoise, p * f, max(0., L0 + log2(f))).r; }
float puff(vec2 p, float f){ return 1. - textureLod(uNoise, p * f, max(0., L0 + log2(f))).b; }
float low(vec2 p, float t){ return N(p + uEv * 9., .017) * .43 + N(p + vec2(.40, -.25) * t + uEv * 5., .052) * .36; }
float belly(float pf, float t){ float h = .46 * clamp(.86 - pf, 0., .75); return smoothstep(h, h + .13, t); } // the underside hangs down in lobes
float dens(vec2 p, float t, float cov){
  float k = low(p, t) + N(p + vec2(-.38, .30) * t + 2.3, .13) * .14 + N(p + vec2(.33, .27) * t, .33) * .07; k -= cov + .17 * t * t; if (k < -.10) return 0.;
  float pf = puff(p + vec2(.10, .16) * t, .105), p2 = puff(p - vec2(.14, .06) * t + 1.7, .29); k += (pf - .60) * .18 + (p2 - .60) * .09;
  float d = clamp(k / .13, 0., 1.); if (d > 0. && d < 1.) d = clamp(d - (1. - d) * textureLod(uNoise, p * .8 + t * .31, max(0., L0 - .32)).a * .50, 0., 1.);
  return d * belly(pf * .7 + p2 * .3, t); }
float densL(vec2 p, float t, float cov){ float pf = puff(p + vec2(.10, .16) * t, .105), k = low(p, t) + .105 + (pf - .60) * .16 - cov - .17 * t * t; return clamp(k / .13, 0., 1.) * belly(pf, t) * smoothstep(1.15, .9, t); }
void main(){
  vec2 uv = uTile.xy + vUv * uTile.zw; float az = uv.x * 6.2831853, y = uv.y * uv.y, c = sqrt(max(1. - y * y, 0.)); vec3 d = vec3(cos(az) * c, y, sin(az) * c);
  vec2 P0 = d.xz / (y + .13), sd = normalize(uSunDir.xz); float lx = length(dFdx(P0)), ly = length(dFdy(P0)); L0 = log2(max(min(max(lx, ly), 2.5 * min(lx, ly)), 1e-6) * 1024.);
  vec2 wv = (vec2(N(P0 + uWO + 3., .03), N(P0 + uWO - 5., .031)) - .5) * .7;
  float s = max(dot(d, uSunDir), 0.), sh = max(dot(normalize(d.xz), sd), 0.), cov = uCover + .015 - .15 * smoothstep(.08, .6, y), ph = pow(s, 6.) * .85 + pow(s, 1.8) * .30 + .085;
  float ns = floor(uSteps * mix(1.25, 2.3, smoothstep(.60, .08, y))), jit = .5 + (hash21(floor(vec2(uv.x * 8191., uv.y * 2047.)) + fract(uEv * 791.) * 37.) - .5) * .7, path = min(1. / (y + .13), 5.5) / ns * 11., T = 1.; vec3 acc = vec3(0.);
  for (int i = 0; i < 64; i++) { if (float(i) >= ns || T < .02) break;
    float t = (float(i) + jit) / ns; vec2 p = P0 * (1. + .6 * t) + uWO + wv; float dn = dens(p, t, cov); if (dn <= .003) continue;
    float tl = dens(p + sd * .10, t + .025, cov) * .17 + densL(p + sd * .30, t + .06, cov) * .30 + densL(p + sd * .72, t + .13, cov) * .50 + densL(p + sd * 1.5, t + .24, cov) * .80;
    float sun = exp(-tl * 4.6) * .92 + exp(-tl * 1.1) * .13, ao = clamp(.04 + .98 * t + .34 * (1. - dn), 0., 1.);
    vec3 cl = uCloudLit * ph * sun * 1.85 + uCloudDark * (.34 + 1.25 * ao) + uHor * .42 * ao * ao + uHorSun * pow(sh, 4.) * .045 * (1. - t) * exp(-y * 5.);
    float a = 1. - exp(-dn * path); acc += T * a * cl; T *= 1. - a; }
  // thin ice cloud, far above, seen through the breaks
  vec2 H = P0 * 1.9 + uWO * .6; float ci = smoothstep(.47, .80, textureLod(uNoise, vec2(H.x * .012 + H.y * .006, H.y * .036 - H.x * .018), max(0., L0 - 4.6)).r * .62 + N(H, .10) * .38), ca = ci * .46 * uIce * smoothstep(.04, .22, y);
  acc += T * ca * (uCloudLit * (ph * .75 + .02) + uHor * .62); T *= 1. - ca;
  float f = smoothstep(-.005, .06, y) * .97; gl_FragColor = vec4(min(acc, vec3(30.)) * f, (1. - T) * f); }`;

const CLOUDS = /* glsl */ `
uniform sampler2D tCA, tCB; uniform vec4 uCO; uniform float uCK;
vec2 cuv(vec2 P){ float r = dot(P, P), y = (sqrt(1. + .9831 * r) - .13 * r) / (1. + r); return vec2(atan(P.y, P.x) * .15915494, sqrt(max(y, 0.))); }
vec3 skyFull(vec3 d){
  vec3 base = skyGrad(d);
  float s = max(dot(d, uSunDir), 0.);
  float disc = smoothstep(.99955, .9998, s) * (1. - uMoon);
  if (d.y < -.004) return mix(fogColor(d), vec3(.01, .022, .028) + uHor * .12, smoothstep(.10, .45, -d.y));
  vec2 p = d.xz / (d.y + .13), n = textureLod(uNoise, p * .62 + uCO.xy * .62, 1.).ra - .5; p += n * vec2(.030, .022) * (.6 + .35 * length(p)); // fine wisps along the edges
  vec2 ua = cuv(p + uCO.xy), ub = cuv(p + uCO.zw), hx = .75 / vec2(textureSize(tCB, 0)), hy = vec2(-hx.x, hx.y); // two taps each smooth out the sampling grain
  vec4 cl = mix(textureLod(tCA, ua + hx, 0.) + textureLod(tCA, ua - hx, 0.), textureLod(tCB, ub + hy, 0.) + textureLod(tCB, ub - hy, 0.), uCK) * .5;
  float fl = uFlash * (exp(-(1. - dot(d, uFlashDir)) * 5.) * 2.6 + .16);
  vec3 col = (base + vec3(.4, .5, .65) * fl * .25 + vec3(1., .82, .6) * uSunCol * disc * 9.) * (1. - cl.a) + cl.rgb;
  if (uMoon > 0.) { // stars, and a full moon with its seas
    vec2 g = vec2(atan(d.z, d.x) * 64., d.y * 78.), id = floor(g); float h = hash21(id), tw = .75 + .25 * sin(uTime * 2.3 + h * 50.); col += vec3(.75, .86, 1.) * (1. - cl.a) * uMoon * step(.86, h) * (h - .84) * 5.5 * tw * smoothstep(.085, .02, length(fract(g) - .5 - (vec2(hash21(id + 3.), hash21(id + 7.)) - .5) * .7)) * smoothstep(.02, .22, d.y);
    if (s > .996) { vec3 r = normalize(cross(vec3(0., 1., 0.), uSunDir)), u = cross(uSunDir, r); vec2 q = vec2(dot(d, r), dot(d, u)) / .044; float l = length(q), m = texture2D(uNoise, q * .16 + .21).r * .6 + texture2D(uNoise, q * .43 + .7).g * .4; col += uMoon * (1. - cl.a * .92) * vec3(1., .97, .88) * (smoothstep(1., .955, l) * (1.05 + 1.5 * smoothstep(.38, .60, m)) * (.62 + .38 * sqrt(max(1. - l * l, 0.))) + .10 * exp(-max(l - 1., 0.) * 2.6)); }
  }
  col += vec3(.62, .78, 1.) * fl * cl.a * (.22 + 1.1 * smoothstep(.30, .74, textureLod(uNoise, p * .13 + uCO.xy * .13, 0.).r) + dot(cl.rgb, vec3(.8))); // lightning inside the cloud
  // rain curtains hanging under the far cloud deck
  float cur = texture2D(uNoise, vec2(atan(d.z, d.x) * 1.4, d.y * .22 + uTime * .004)).r;
  col = mix(col, uHor * .38 + uCloudDark, uRain * smoothstep(.46, .8, cur) * exp(-d.y * 9.) * .5);
  return mix(fogColor(d), col, smoothstep(-.01, .085, d.y) * .9 + .1);
}`;

export class Sky {
  constructor(renderer, scene) {
    this.r = renderer;
    const geo = new THREE.SphereGeometry(1, 48, 32);
    this.cu = { tCA: { value: null }, tCB: { value: null }, uCO: { value: new THREE.Vector4() }, uCK: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...U, ...this.cu }, side: THREE.BackSide, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD;\n${COMMON}\n${CLOUDS}\nvoid main(){ gl_FragColor = vec4(skyFull(normalize(vD)), 1.); }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; /* drawn last, only where nothing covers it */
    scene.add(this.mesh);
    this.scene = scene; this.bakeU = { ...U, uTile: { value: new THREE.Vector4() }, uWO: { value: new THREE.Vector2() }, uEv: { value: 0 }, uSteps: { value: 20 } }; this.bakeM = pass(COMMON + BAKE, this.bakeU);
    this.quick = this.panorama(1024, 256); this.big = []; this.a = this.b = this.quick; this.sig = [0, 0, 0, 0, 0]; this.setQuality([2048, 512, 48, 16]);
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(geo, this.mat)); this.envScene.children[0].frustumCulled = false;
    this.pm = new THREE.PMREMGenerator(renderer);
    // Lightning: a pool of jagged ribbons.
    this.bolts = []; this.rand = rng(77);
    const mk = () => new THREE.ShaderMaterial({
      uniforms: { ...U, uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: `attribute vec3 aDir; attribute float aSide, aW; varying float vS; void main(){ vec4 a = viewMatrix * vec4(position, 1.), b = viewMatrix * vec4(position + aDir, 1.);
        vec2 t = normalize(b.xy / -b.z - a.xy / -a.z + 1e-6); a.xy += vec2(-t.y, t.x) * aSide * aW * max(2.2, -a.z * .0035); vS = aSide; gl_Position = projectionMatrix * a; }`,
      fragmentShader: 'uniform float uA; varying float vS; void main(){ float c = clamp(1. - abs(vS), 0., 1.); gl_FragColor = vec4(vec3(.62, .8, 1.) * (pow(c, 6.) * 60. + c * c * 5.) * uA * uA * c, 0.); }',
    });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.BufferGeometry(), N = 700;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aDir', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(N), 1)); g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(N), 1));
      const m = new THREE.Mesh(g, mk()); m.frustumCulled = false; m.visible = false; scene.add(m);
      this.bolts.push({ m, t: 9 });
    }
    this.flash = 0; this.strikes = [];
  }
  panorama(w, h) { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }); return { t, w, h, o: [0, 0], e: 0 }; }
  setQuality(q, soft) { if (this.q && this.q.join() === q.join()) return; this.q = q; if (soft && this.big.length) return; /* each panorama takes the new size when it is painted next */ for (const p of this.big) p.t.dispose(); this.big = [0, 1, 2].map(() => this.panorama(q[0], q[1])); this.refresh(); }
  strip(p, i, n, steps) { const r = this.r, u = this.bakeU, x0 = Math.round((p.w * i) / n), x1 = Math.round((p.w * (i + 1)) / n); u.uTile.value.set(x0 / p.w, 0, (x1 - x0) / p.w, 1); u.uWO.value.set(p.o[0], p.o[1]); u.uEv.value = p.e; u.uSteps.value = steps; p.t.viewport.set(x0, 0, x1 - x0, p.h); p.t.scissor.set(x0, 0, x1 - x0, p.h); p.t.scissorTest = true; const ac = r.autoClear; r.autoClear = false; blit(r, this.bakeM, p.t); r.autoClear = ac; r.setRenderTarget(null); }
  stamp(p, ahead = 0) { const t = U.uTime.value + ahead; p.o = [WIND[0] * t, WIND[1] * t]; p.e = t * 0.0006; }
  next() { const [w, h, n, steps] = this.q, k = this.big.findIndex((p) => p !== this.a && p !== this.b); let c = this.big[k]; if (c.w !== w || c.h !== h) { c.t.dispose(); c = this.big[k] = this.panorama(w, h); } this.c = c; c.n = n; c.steps = steps; this.i = 0; this.stamp(c); }
  refresh() { this.stamp(this.quick); this.strip(this.quick, 0, 1, 14); this.a = this.b = this.quick; this.next(); this.show(); } // the weather jumped: a small panorama at once, the fine one follows
  full() { while (this.b === this.quick) this.bake(); this.a = this.b; this.next(); this.show(); }
  bake() { const c = this.c; this.strip(c, this.i++, c.n, c.steps); if (this.i >= c.n) { this.a = this.b; this.b = this.c; this.next(); } }
  show() { const u = this.cu, t = U.uTime.value, x = WIND[0] * t, z = WIND[1] * t; u.tCA.value = this.a.t.texture; u.tCB.value = this.b.t.texture; u.uCO.value.set(x - this.a.o[0], z - this.a.o[1], x - this.b.o[0], z - this.b.o[1]); u.uCK.value = this.a === this.b ? 0 : this.i / this.c.n; }
  clouds() { const v = [U.uCover.value * 3, U.uCloudLit.value.r, U.uCloudDark.value.g * 9, U.uHor.value.g * 2, U.uHorSun.value.r], j = v.reduce((m, q, i) => Math.max(m, Math.abs(q - this.sig[i])), 0); this.sig = v; if (j > 0.12) this.refresh(); else { for (let k = this.b === this.quick ? 4 : j > 0.0012 ? 3 : 1; k--; ) this.bake(); /* hurry while the weather is turning */ this.show(); } }
  prime() { // the first fine panorama, during loading, unless this graphics chip is slow
    const px = new Uint8Array(4), one = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), t0 = performance.now(); let n = 0; while (this.b === this.quick) { this.bake(); if (++n % 10 === 0) { this.r.readRenderTargetPixels(one, 0, 0, 1, 1, px); if (performance.now() - t0 > 60 + n * 3) break; } } one.dispose(); if (this.b === this.quick) return; this.a = this.b; this.next(); this.show(); }
  updateEnv() {
    this.clouds();
    const f = U.uFlash.value; U.uFlash.value = 0;
    const old = this.env; this.env = this.pm.fromScene(this.envScene, 0, 0.1, 10); U.uFlash.value = f;
    this.scene.environment = this.env.texture; if (old) old.dispose();
  }
  // Strike from the cloud base down to a world point.
  strike(x, y, z, power = 1) {
    const b = this.bolts.reduce((p, q) => (q.t > p.t ? q : p)), R = this.rand;
    const pos = b.m.geometry.attributes.position.array, dir = b.m.geometry.attributes.aDir.array, side = b.m.geometry.attributes.aSide.array, wid = b.m.geometry.attributes.aW.array;
    let n = 0; const N = side.length;
    const seg = (a, c, w) => { if (n + 6 > N) return; const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      for (const [p, s] of [[a, -1], [a, 1], [c, 1], [a, -1], [c, 1], [c, -1]]) { pos.set(p, n * 3); dir.set(d, n * 3); side[n] = s; wid[n] = w; n++; } };
    const walk = (from, to, w, depth) => {
      const L = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), k = Math.max(4, Math.round(L / 26)); let a = from;
      for (let i = 1; i <= k; i++) { const t = i / k, j = (1 - t) * 0.9 + 0.1, q = 34 * j;
        const c = i === k ? to : [from[0] + (to[0] - from[0]) * t + (R() - 0.5) * q, from[1] + (to[1] - from[1]) * t + (R() - 0.5) * q * 0.5, from[2] + (to[2] - from[2]) * t + (R() - 0.5) * q];
        seg(a, c, w * (1 - t * 0.35));
        if (depth < 2 && R() < 0.2) walk(c, [c[0] + (R() - 0.5) * 240, c[1] - 60 - R() * 130, c[2] + (R() - 0.5) * 240], w * 0.4, depth + 1);
        a = c; } };
    walk([x + (R() - 0.5) * 220, 620, z + (R() - 0.5) * 220], [x, y, z], 1, 0);
    for (let i = n; i < N; i++) { side[i] = 0; wid[i] = 0; pos.set([x, y, z], i * 3); }
    for (const k in b.m.geometry.attributes) b.m.geometry.attributes[k].needsUpdate = true;
    b.t = 0; b.p = power; b.m.visible = true;
    this.flash = Math.max(this.flash, power); this.at = [x, y, z];
  }
  update(dt, cam) {
    this.flash *= Math.exp(-dt * 5.5);
    const fl = this.flash * (0.65 + 0.35 * Math.sin(U.uTime.value * 71) * Math.sin(U.uTime.value * 43));
    U.uFlash.value = Math.max(0, fl);
    if (this.at) U.uFlashDir.value.set(this.at[0] - cam.position.x, 180, this.at[2] - cam.position.z).normalize();
    for (const b of this.bolts) { b.t += dt; const a = b.t < 0.34 ? (b.t < 0.07 ? 1 : b.t < 0.11 ? 0.25 : clamp(1 - (b.t - 0.11) / 0.23)) : 0; b.m.material.uniforms.uA.value = a * (b.p || 1); b.m.visible = a > 0; }
  }
}

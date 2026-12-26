// The city's night show: a whale of light over the boulevard, a drone swarm that counts down, and fireworks for the finish.
import * as THREE from 'three';
import { RUNS } from './track.js';
import { U, COMMON } from './gfx.js';
import { ADD } from './fx.js';
import { rng, clamp, lerp, smooth, damp, curve } from './util.js';

// ---- the whale: it circles above the first straight, bending along its path like a real animal ----
function whaleGeometry() {
  const P = [], N = [], Q = [], ix = [], S = [[16.4, 0.25, 0.2, -0.35], [15.6, 1.0, 0.72, -0.25], [13.6, 1.9, 1.4, -0.1], [10.5, 2.65, 2.1, 0], [6.5, 3.1, 2.6, 0], [2, 2.95, 2.55, 0.05], [-2.5, 2.4, 2.15, 0.15], [-7, 1.65, 1.6, 0.25], [-11, 0.95, 1.05, 0.3], [-14, 0.52, 0.62, 0.3], [-16.2, 0.3, 0.3, 0.3]].reverse();
  const w = curve(S.map((s) => [s[0], s[1]])), h = curve(S.map((s) => [s[0], s[2]])), c = curve(S.map((s) => [s[0], s[3]])), L = 72, A = 32;
  for (let i = 0; i <= L; i++) for (let k = 0; k <= A; k++) { const u = i / L, x = lerp(16.4, -16.2, u), a = (k / A) * 6.28319, ca = Math.cos(a), sa = Math.sin(a), e = 0.05, dw = (w(x + e) - w(x - e)) / (2 * e); P.push(x, c(x) + sa * h(x), ca * w(x)); const n = [-dw, sa / h(x), ca / w(x)], l = Math.hypot(...n); N.push(n[0] / l, n[1] / l, n[2] / l); Q.push(u, k / A, 0); if (i < L && k < A) { const q = i * (A + 1) + k; ix.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1); } }
  const blade = (lead, trail, kind, n = 14, m = 5) => { const b = P.length / 3; for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { const t = i / n, p = lead(t), q = trail(t); P.push(...[0, 1, 2].map((j) => lerp(p[j], q[j], k / m))); const e = 1e-2, d = lead(Math.min(1, t + e)), f = lead(Math.max(0, t - e)), T = [d[0] - f[0], d[1] - f[1], d[2] - f[2]], C = [-1, 0, 0], nn = [T[1] * C[2] - T[2] * C[1], T[2] * C[0] - T[0] * C[2], T[0] * C[1] - T[1] * C[0]], l = Math.hypot(...nn) || 1; N.push(nn[0] / l, nn[1] / l, nn[2] / l); Q.push(t, k / m, kind); if (i < n && k < m) { const a = b + i * (m + 1) + k; ix.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); } } };
  for (const s of [-1, 1]) { blade((t) => [-15.0 - 4.0 * Math.pow(t, 1.35), 0.3 + 0.5 * t * t, s * 6.4 * t], (t) => [-17.3 - 1.7 * Math.pow(t, 0.6) + 0.9 * Math.sin(t * 3.14), 0.3 + 0.5 * t * t, s * 6.4 * t], 1); blade((t) => [9.2 - 8.2 * Math.pow(t, 1.25), -1.1 - 3.2 * t - 0.8 * t * t, s * (2.3 + 8.4 * t)], (t) => [9.2 - 8.2 * Math.pow(t, 1.25) - 2.7 * Math.pow(1 - t, 0.55), -1.1 - 3.2 * t - 0.8 * t * t, s * (2.3 + 8.4 * t)], 2); }
  blade((t) => [-4.6 - 2.2 * t, 1.9 + 1.5 * t, 0], (t) => [-8.0 + 0.9 * t, 1.6 + 1.8 * t, 0], 3, 6, 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(ix); return g;
}
class Whale {
  constructor(scene) {
    this.u = { uGo: { value: 0 }, uOn: { value: 1 }, uSc: { value: 2.1 }, uC: { value: new THREE.Vector4(310, 80, -35, 110) } }; this.v = 11;
    this.m = new THREE.Mesh(whaleGeometry(), new THREE.ShaderMaterial({ uniforms: { ...U, ...this.u }, ...ADD, side: THREE.DoubleSide,
      vertexShader: `uniform float uTime, uGo, uAlarm, uSc; uniform vec4 uC; attribute vec3 aQ; varying vec3 vP, vN, vQ; varying float vG;
        float h1(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
        vec3 rail(float s){ float a = s / uC.w; return vec3(uC.x - cos(a) * uC.w, 0., uC.z - sin(a) * uC.w); }
        void main(){ vec3 p = position; float x = p.x, k = clamp((7. - x) / 24., 0., 1.); p.y += sin(x * .16 + uTime * 1.15) * (.16 + 2.3 * pow(k, 1.7)); if (aQ.z > 1.5 && aQ.z < 2.5) p.y += sin(uTime * 1.15 + .9) * max(abs(p.z) - 2.4, 0.) * .16;
          float s = uGo + x * uSc; vec3 c = rail(s), t = normalize(rail(s + .6) - rail(s - .6)), r = vec3(-t.z, 0., t.x); vec3 w = c + r * p.z * uSc + vec3(0., uC.y + p.y * uSc + sin(uTime * .33) * 2.5, 0.);
          vG = step(.80, h1(floor(uTime * 13.) * 3.1 + floor(w.y * .55))) * uAlarm; w += r * vG * (h1(floor(uTime * 17.) + floor(w.y * .55) * 5.) - .5) * 14.;
          vP = w; vN = t * normal.x + vec3(0., normal.y, 0.) + r * normal.z; vQ = aQ; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `${COMMON} uniform float uOn; varying vec3 vP, vN, vQ; varying float vG; void main(){ vec3 e = cameraPosition - vP; float dist = length(e), nv = abs(dot(normalize(vN), e / dist)), rim = pow(1. - nv, 2.4); bool body = vQ.z < .5; float u = vQ.x, v = vQ.y;
          vec2 g = body ? vec2(u * 190., v * 78.) : vec2(u * 48., v * 16.); float px = max(fwidth(g.x), fwidth(g.y)), d = length(fract(g) - .5), dots = mix(smoothstep(.38, .10, d), .22, smoothstep(.3, .8, px));
          float flow = pow(sin(u * 11. - uTime * 2. + sin(v * 12.566) * .9) * .5 + .5, 5.), low = body ? smoothstep(.56, .62, v) * smoothstep(.94, .88, v) : 0.; // throat grooves
          float gro = low * smoothstep(.02, .10, u) * smoothstep(.52, .36, u) * pow(abs(sin(v * 6.28319 * 17.)), 3.), eye = body ? smoothstep(.013, .006, length(vec2(u - .150, min(abs(v - .985), abs(v - .515)) * .42))) : 0.;
          vec3 c = mix(vec3(.06, .62, .95), vec3(.22, 1., .72), body ? u : .8); c = mix(c, vec3(1., .70, .28), flow * .75); c = mix(c, vec3(1., .10, .04), uAlarm * .92);
          float I = rim * 1.25 + dots * (.10 + 1.1 * flow + .25 * rim) + gro * .55 + eye * 9. + .018 + vG * .6; I *= 1.25 * (.80 + .20 * sin(vP.y * 3.4 - uTime * 6.)) * smoothstep(5., 26., dist) * exp(-dist * .0016) * mix(.10, 1., uPower) * (1. - uAlarm * .5 * step(.62, hash11(floor(uTime * 19.)))) * uOn; gl_FragColor = vec4(max(c * I * 1.9, 0.), 0.); }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 22; scene.add(this.m);
  }
  // It swims around (x, z) at radius r; deg is where on the circle it starts (0 = the side nearest the start line).
  put(x, y, z, r, deg, v, k = 2.1) { this.u.uC.value.set(x, y, z, r); this.u.uGo.value = (deg / 57.3) * r; this.u.uSc.value = k; this.v = v; }
  update(dt, x) { this.u.uGo.value += dt * this.v; const on = x > -300 && x < 640; if (on && !this.m.visible) this.put(310, 80, -35, 110, -44, 11); this.m.visible = on; }
}

// ---- drones ----
const ND = 420, C = { coral: [1, 0.28, 0.12], amber: [1, 0.66, 0.2], teal: [0.2, 1, 0.82], gold: [1, 0.76, 0.3], ice: [0.62, 0.9, 1] };
function glyph(t, ring, seed) { // sample the filled part of a character into evenly spread points, in metres
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 900 118px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'; g.fillText(t, n / 2 - 4, n / 2 + 8); const d = g.getImageData(0, 0, n, n).data, F = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[(y * n + x) * 4 + 3] > 120) F.push([x, y]);
  const R = rng(seed), N = ring ? ND - 130 : ND, on = (x, y) => x >= 0 && y >= 0 && x < n && y < n && d[((y | 0) * n + (x | 0)) * 4 + 3] > 120, grid = (h) => { const G = []; for (let j = 0, y = 2; y < n; y += h * 0.866, j++) for (let x = (j % 2) * h * 0.5; x < n; x += h) if (on(x, y)) G.push([x, y]); return G; };
  let h = Math.sqrt(F.length / N); while (grid(h).length > N) h *= 1.02; const O = grid(h); for (let i = 0; O.length < N && i < 9999; i++) O.push(O[(i * 7) % O.length]); // spare drones fly in pairs
  const out = O.map(([x, y]) => [(x / n - 0.5) * 15, (0.5 - y / n) * 15, (R() - 0.5) * 0.3]); for (let i = out.length; i < ND; i++) { const a = ((i - N) / (ND - N)) * 6.2832; out.push([Math.cos(a) * 9, Math.sin(a) * 9, 0]); } return out;
}
class Drones {
  constructor(scene) {
    const g = new THREE.BufferGeometry(); this.P = new THREE.BufferAttribute(new Float32Array(ND * 3), 3).setUsage(THREE.DynamicDrawUsage); this.K = new THREE.BufferAttribute(new Float32Array(ND * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.P); g.setAttribute('aC', this.K); this.u = { uPx: { value: 700 } };
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...this.u }, ...ADD, vertexShader: 'uniform float uPx, uTime; attribute vec4 aC; varying vec4 vC; void main(){ vC = aC; vC.a *= .82 + .18 * sin(uTime * 9. + position.z * 7. + position.y * 5.); vec4 m = viewMatrix * vec4(position, 1.); float s = uPx * .86 / max(-m.z, 1.); vC.a *= min(1., s * s * .06); gl_PointSize = clamp(s, 4., 64.); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec4 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(.34, .10, d) * 1.6 + pow(max(1. - d, 0.), 3.) * .42; gl_FragColor = vec4(mix(vC.rgb, vec3(1.), smoothstep(.20, .04, d) * .30) * a * vC.a * 4.2, 0.); }' })); this.m.frustumCulled = false; this.m.renderOrder = 23; this.m.visible = false; scene.add(this.m);
    this.R = rng(818); this.p = Array.from({ length: ND }, () => [0, 0, 0, 0, 0, 0, this.R(), this.R()]); this.S = {}; this.name = ''; this.a = 0; this.o = [-20, 48, 0]; this.d = [0, 1]; this.k = 1; this.col = C.teal; this.t = 0;
  }
  shape(n) { return (this.S[n] ||= n === 'ring' ? Array.from({ length: ND }, (_, i) => { const a = (i / ND) * 6.2832 * 3, r = 8 + (i % 3) * 2.2; return [Math.cos(a) * r, Math.sin(a) * r * 0.32 + (i % 3) * 1.6 - 1.6, Math.sin(a) * r * 0.9]; }) : glyph(n.slice(-1), n[0] === 'P', 7 + n.charCodeAt(n.length - 1))); }
  // o: centre, d: the way "right" points on the ground, k: size
  show(name, o, d, k, col, snap) { if (this.name !== name) { this.name = name; this.t = 0; } this.o = o; this.d = d; this.k = k; this.col = col; this.fly = 0; this.m.visible = true; if (snap) { const S = this.shape(name); this.p.forEach((p, i) => { this.at(S[i], p); }); this.a = 0; } }
  at(s, out) { const { o, d, k } = this; out[0] = o[0] + d[0] * s[0] * k - d[1] * s[2] * k; out[1] = o[1] + s[1] * k; out[2] = o[2] + d[1] * s[0] * k + d[0] * s[2] * k; return out; }
  away() { if (this.name && !this.fly) this.fly = 1e-3; } // the race is on: they race ahead and scatter
  off() { this.name = ''; this.fly = 0; this.a = 0; this.m.visible = false; }
  update(dt, real, h) {
    if (!this.m.visible) return; this.t += real; this.u.uPx.value = h; const S = this.shape(this.name || 'ring'), P = this.P.array, K = this.K.array, q = [0, 0, 0], tm = U.uTime.value; this.a = this.fly ? Math.max(0, this.a - real * 0.34) : Math.min(1, this.a + real * 1.6); if (this.fly && this.a <= 0) { this.off(); return; } if (this.fly) this.fly += real;
    for (let i = 0; i < ND; i++) { const p = this.p[i]; if (this.fly) { const e = this.fly; p[3] = damp(p[3], 52 + p[6] * 44, 1.6, real); p[4] = damp(p[4], 6 + p[7] * 9, 1.4, real); p[5] = damp(p[5], (p[6] - 0.5) * 34 * Math.min(1, e), 1.2, real); p[0] += p[3] * real; p[1] += p[4] * real; p[2] += p[5] * real; } else { this.at(S[(i * 151) % ND], q); if (this.name === 'ring') { const a = tm * 0.5, x = q[0] - this.o[0], z = q[2] - this.o[2]; q[0] = this.o[0] + x * Math.cos(a) - z * Math.sin(a); q[2] = this.o[2] + x * Math.sin(a) + z * Math.cos(a); } const r = 6.5 + p[6] * 5; for (let j = 0; j < 3; j++) { const n = damp(p[j], q[j] + Math.sin(tm * (1.3 + p[7]) + i + j * 2) * 0.07, r, real); p[j + 3] = 0; p[j] = n; } }
      P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2]; const c = this.col, f = 0.06; K[i * 4] = lerp(K[i * 4], c[0], f + 0.2); K[i * 4 + 1] = lerp(K[i * 4 + 1], c[1], f + 0.2); K[i * 4 + 2] = lerp(K[i * 4 + 2], c[2], f + 0.2); K[i * 4 + 3] = this.a; } this.P.needsUpdate = this.K.needsUpdate = true;
  }
}

// ---- fireworks: every spark is worked out in the vertex shader ----
class Fireworks {
  constructor(scene) {
    const SH = 9, N = 150, n = SH * N, S = new Float32Array(n * 4), D = new Float32Array(n * 3), R = rng(505), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < n; i++) { const z = R() * 2 - 1, a = R() * 6.2832, r = Math.sqrt(1 - z * z), k = (i / N) | 0, inner = i % 5 === 0 ? 0.55 : 1; D.set([Math.cos(a) * r * inner, z * inner, Math.sin(a) * r * inner], i * 3); S.set([k, 0.88 + R() * 0.16, R(), i % 5 === 0 ? 1 : 0], i * 4); }
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 4)); g.setAttribute('aD', new THREE.InstancedBufferAttribute(D, 3)); g.instanceCount = n; this.u = { uC: { value: new THREE.Vector3() }, uA: { value: 0 }, uT: { value: 0 }, uA0: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...this.u }, ...ADD, side: THREE.DoubleSide, vertexShader: `uniform vec3 uC; uniform float uT, uA, uA0; attribute vec4 aS; attribute vec3 aD; varying vec3 vC; varying vec2 vQ;
        float h1(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
        vec3 at(float a, float v){ float d = 2.1; return aD * v * (1. - exp(-d * a)) / d - vec3(0., 4.6 * a * a, 0.); }
        void main(){ float T = 3.1 + h1(aS.x + 4.) * 1.1, t = uT - aS.x * .47, n = floor(t / T), a = t - n * T, id = n * 17. + aS.x * 5.3; vQ = position.xy;
          float va = uA0 + .09 * (n * T + aS.x * .47) + (h1(id) - .24) * .78, ds = 210. + 120. * h1(id + 1.); vec3 c = uC + vec3(cos(va) * ds, 30. + 42. * h1(id + 2.), sin(va) * ds); // the camera orbits at the same rate
          float v = (50. + 40. * h1(id + 3.)) * aS.y, e = a - .30; float on = step(0., t) * step(0., e) * uA; vec3 p = c + at(max(e, 0.), v), q = c + at(max(e - .13 - .16 * e, 0.), v);
          float k = floor(h1(id + 6.) * 5.); vec3 c1 = k < 1. ? vec3(1., .62, .20) : k < 2. ? vec3(.16, 1., .80) : k < 3. ? vec3(1., .22, .14) : k < 4. ? vec3(.55, .78, 1.) : vec3(1., .86, .55); vec3 c2 = k < 1. ? vec3(1., .20, .08) : k < 2. ? vec3(.9, 1., .6) : k < 3. ? vec3(1., .75, .35) : k < 4. ? vec3(1., .45, .75) : vec3(.4, .95, 1.);
          float f = pow(max(1. - e / (T - .3), 0.), 1.7); vC = mix(c1, c2, aS.w) * f * on * (1. + 5. * exp(-e * 9.)) * mix(1., .25 + 1.5 * step(.5, h1(floor(e * 16.) + aS.z * 91.)), smoothstep(.9, 1.7, e));
          vec4 A = viewMatrix * vec4(p, 1.), B = viewMatrix * vec4(q, 1.); A.z = min(A.z, -.5); B.z = min(B.z, -.5); vec2 d = normalize(B.xy / -B.z - A.xy / -A.z + 1e-6); vec4 m = mix(A, B, position.y); m.xy += vec2(-d.y, d.x) * position.x * (.10 + -m.z * .0011); gl_Position = on > 0. ? projectionMatrix * m : vec4(2., 2., 2., 1.); }`,
      fragmentShader: 'varying vec3 vC; varying vec2 vQ; void main(){ float a = max(1. - vQ.x * vQ.x, 0.) * (1. - vQ.y) ; gl_FragColor = vec4(max(vC * a * 7., 0.), 0.); }' })); this.m.frustumCulled = false; this.m.renderOrder = 21; this.m.visible = false; scene.add(this.m);
  }
  start(x, y, z, a) { this.u.uC.value.set(x, y, z); this.u.uA0.value = a; this.u.uT.value = 0; this.u.uA.value = 0; this.m.visible = true; }
  stop() { this.m.visible = false; }
  update(dt) { if (!this.m.visible) return; this.u.uT.value += dt; this.u.uA.value = Math.min(1, this.u.uA.value + dt); }
}

export class Show {
  constructor(scene) { this.whale = new Whale(scene); this.dr = new Drones(scene); this.fw = new Fireworks(scene); }
  reset() { this.dr.off(); this.fw.stop(); this.done = false; }
  update(g, dt, real) {
    const P = g.player, st = g.state, D = this.dr, W = this.whale; if (st !== this.was) { if (st === 'menu') W.put(150, 70, -74, 34, -30, 3.2, 1.55); if (st === 'count') W.put(310, 80, -35, 110, -36, 11); if (st === 'results') W.put(P.x + 60, 76, -40, 90, -60, 9); this.was = st; } W.update(dt, P.x);
    P.body.u.uStu.value = damp(P.body.u.uStu.value, st === 'menu' ? 1 : st === 'results' ? 0.7 : 0, st === 'menu' || st === 'results' ? 3 : 30, real);
    if (st === 'intro' && g.shotN === 2) D.show('ring', [-20, 50, 0], [0, 1], 1, C.teal, D.name !== 'ring');
    if (st === 'count' && !RUNS[g.diff]) { const n = clamp(Math.ceil(g.cd / 0.9), 1, 4), s = n > 3 || g.net ? 'ring' : 'n' + n; D.show(s, [-17, 51.5, 0], [0, 1], 0.98, [C.teal, C.teal, C.amber, C.coral][clamp(n, 0, 3)], !D.name); }
    if (st === 'race') D.away();
    if (st === 'results') { if (!this.done) { this.done = true; this.fw.start(P.x, P.y, P.z, P.yaw + 2.5 + Math.PI); } const c = g.cam.position, a = Math.atan2(P.z - c.z, P.x - c.x), r = Math.min(18, 11 / Math.max(0.08, Math.abs(Math.sin(a)))), pos = g.order.indexOf(P) + 1; this.aa = this.aa === undefined || !D.name ? a : this.aa + Math.atan2(Math.sin(a - this.aa), Math.cos(a - this.aa)) * (1 - Math.exp(-real * 1.4)); this.rr = !D.name ? r : damp(this.rr, r, 1.2, real); const k = this.rr / 70; D.show('P' + pos, [P.x + Math.cos(this.aa) * this.rr, P.y + 1.9 + this.rr * 0.155, P.z + Math.sin(this.aa) * this.rr], [-Math.sin(this.aa), Math.cos(this.aa)], k, pos === 1 ? C.gold : pos < 4 ? C.teal : C.ice, !D.name); }
    D.update(dt, real, innerHeight * 0.0 + g.post.H); this.fw.update(dt);
  }
}

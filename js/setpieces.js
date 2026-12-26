// Bay-floor landmarks, the cargo ship, the tsunami and lap barricades.
import * as THREE from 'three';
import { pathA, pathB, Z } from './track.js';
import { U, COMMON, patch } from './gfx.js';
import { Builder, uber } from './geo.js';
import { groundAt } from './terrain.js';
import { seaHeight } from './ocean.js';
import { glowMat, place } from './world.js';
import { rng, lerp, clamp, smooth, curve } from './util.js';

const frame = (p, s) => { const c = p.at(s, 0, {}), h = Math.hypot(c.tx, c.tz), fx = c.tx / h, fz = c.tz / h; return { c, pt: (a, y, r) => [c.x + fx * a - fz * r, c.y + y, c.z + fz * a + fx * r], ry: Math.atan2(-fz, fx) }; };

function wreck(scene, um) { // the road runs through the hull, stern to bow
  const s0 = Z.bWreck0 - 6, s1 = Z.bWreck1 + 8, n = 46, g = new THREE.Group(), R = rng(12);
  const wide = curve([[0, 14.5], [0.35, 16.2], [0.7, 15.8], [1, 13.2]]), tall = curve([[0, 17], [0.3, 19], [0.75, 20.5], [1, 24]]);
  const prof = (t, k) => { const w = wide(t), h = tall(t), q = [[-w * 0.9, h], [-w, h * 0.8], [-w * 1.04, h * 0.5], [-w * 0.99, h * 0.26], [-w * 0.86, h * 0.08], [-w * 0.72, -1.6]]; const f = [...q, ...q.map(([x, y]) => [-x, y]).reverse()]; return f.map(([x, y]) => [x * k, y * k]); };
  const ring = (i, k) => { const t = i / n, c = pathB.at(lerp(s0, s1, t), 0, {}); return prof(t, k).map(([x, y]) => [c.x + c.rx * x, c.y + y, c.z + c.rz * x]); };
  const half = (r, a, b) => r.slice(a, b);
  const mat = uber({ key: 'hull', '+color': `{ float e = min(vS, 1. - vS); float tn = texture2D(uNoise, vO.xy * .023 + vO.z * .017).r * .7 + texture2D(uNoise, vO.zy * .09).r * .3; if (tn > .60 + .22 * smoothstep(.0, .2, e)) discard; if (e < .16 && tn > .30 + e * 2.1) discard;
    vec2 rv = abs(fract(vec2(vS * 23., vO.y * .42)) - .5); diffuseColor.rgb *= 1. - .45 * smoothstep(.46, .49, max(rv.x, rv.y)); }` }, { side: THREE.DoubleSide });
  const b = new Builder(); b.mat('#4a3529', 0.7, 0.35, 0, 4); const rs = []; for (let i = 0; i <= n; i++) rs.push(ring(i, 1));
  b.loft(rs.map((r) => half(r, 0, 6)), { closed: false, Sfn: (i) => i / n }); b.loft(rs.map((r) => half(r, 6, 12)), { closed: false, Sfn: (i) => i / n }); g.add(b.mesh(mat, { cast: true }));
  const r = new Builder(); r.mat('#5d3f2b', 0.7, 0.4, 0, 4);
  for (let i = 3; i < n - 2; i += 3) { const q = ring(i, 0.975); if (R() < 0.86) for (let k = 0; k < 5; k++) r.beam(q[k], q[k + 1], 0.55, 0.8); if (R() < 0.86) for (let k = 6; k < 11; k++) r.beam(q[k], q[k + 1], 0.55, 0.8); if (R() < 0.6) r.beam(q[0], q[11], 0.7, 1); else if (R() < 0.6) r.beam(q[0], [lerp(q[0][0], q[11][0], 0.42), q[0][1] - 3 - R() * 4, lerp(q[0][2], q[11][2], 0.42)], 0.6, 0.9); }
  for (let i = 6; i < n - 4; i += 8) { const q = ring(i, 0.9); for (const k of [2, 9]) { r.S = i; r.mat('#ffb765', 0.4, 0, 16, 1).box(q[k][0], q[k][1], q[k][2], 0.7, 0.5, 0.7); } r.mat('#5d3f2b', 0.7, 0.4, 0, 4); }
  for (let i = 0; i < 16; i++) { const f = frame(pathB, lerp(s0 - 60, s1 + 90, R())), sd = R() < 0.5 ? -1 : 1, q = f.pt(0, 0, sd * (15 + R() * 16)); r.mat(['#8a3a24', '#1f6a66', '#a08a4a', '#44545c'][i % 4], 0.7, 0.3, 0, 4).at(q[0], groundAt(q[0], q[2]) + 0.8, q[2], R() * 6, (R() - 0.5) * 0.5, (R() - 0.5) * 0.7).box(0, 0, 0, 12, 2.6, 2.5).xf(null); }
  g.add(r.mesh(um, { cast: true })); scene.add(g);
}
function bones(scene, um) {
  const b = new Builder(), C = ['#c9c2ad', 0.62, 0, 0, 0]; const s0 = Z.bBones - 58, spine = [];
  for (let i = 0; i <= 22; i++) { const s = s0 + i * 5.4, t = i / 22, h = 11.5 + Math.sin(t * Math.PI) * 4.2, w = 12.8 + Math.sin(t * Math.PI) * 2.4, f = frame(pathB, s); spine.push(f.pt(0, h + 0.8, 0)); b.mat(...C);
    const v = spine[i]; b.at(v[0], v[1], v[2], f.ry).lathe([[0, -1.7], [1.25, -1.5], [0.8, 0], [1.25, 1.5], [0, 1.7]], 10, 'x').box(0, 1.6, 0, 1.1, 2.4, 0.4, 0.4).xf(null);
    if (i > 1 && i < 21) for (const sd of [-1, 1]) { const p = []; for (let k = 0; k <= 9; k++) { const a = (k / 9) * 1.72; p.push(f.pt(Math.sin(a * 1.1) * -2.2, h * Math.cos(a) + 0.8 * (1 - k / 9) - (a > 1.57 ? 1.4 : 0), sd * w * Math.sin(a))); } b.tube(p, (t) => 0.62 - t * 0.34, 8); } }
  const f = frame(pathB, s0 - 14), q = f.pt(0, 0, 19), y = groundAt(q[0], q[2]); b.at(q[0], y + 1.6, q[2], f.ry + 2.6, 0, 0.16, 1.25);
  b.lathe([[0.2, -9], [1.2, -8], [1.7, -4], [2.6, 0], [3.4, 3], [2.9, 5.5], [1, 6.6], [0, 6.7]], 14, 'x').xf(null); scene.add(b.mesh(um, { cast: true }));
}
function ruins(scene, um) {
  const b = new Builder(), ST = ['#5c665f', 0.8, 0, 0, 5], GL = ['#58ffe6', 0.4, 0, 7, 6], R = rng(3), f = frame(pathB, Z.bRing);
  for (let i = 0; i < 26; i++) { const a = -0.42 + (i / 25) * (Math.PI + 0.84), r = 19; if (i === 6 || i === 19) continue; const p = f.pt((R() - 0.5) * 0.8, 3 + Math.sin(a) * r, Math.cos(a) * r); b.mat(...ST).at(p[0], p[1], p[2], f.ry, -a + Math.PI / 2, 0).box(0, 0, 0, 5.2, 4.4, 2.42).box(0, 1.9, 0, 6, 1.1, 2.3); b.S = i * 13; b.mat(...GL).box(-2.66, -0.3, 0, 0.12, 0.34, 1.9).box(-2.66, 0.7, 0, 0.12, 0.7, 0.3).xf(null); }
  for (let i = 0; i < 16; i++) for (const sd of [-1, 1]) { const q = frame(pathB, Z.bRing - 118 + i * 15), o = 15.5 + (i % 2) * 1.5, p = q.pt(0, 0, sd * o), y = groundAt(p[0], p[2]); const h = R() < 0.3 ? 3 + R() * 4 : 11.5; if (Math.abs(i * 15 - 118) < 9) continue; b.mat(...ST).box(p[0], y + 0.4, p[2], 4, 2, 4); b.cyl(p[0], y + 1, p[2], 1.35, 1.15, h, 12); if (h > 10) { b.box(p[0], y + h + 1.6, p[2], 3.8, 1.4, 3.8); b.S = i * 21; b.mat(...GL).box(p[0], y + h + 0.6, p[2], 2.9, 0.28, 2.9); } }
  scene.add(b.mesh(um, { cast: true }));
}

export class Ship {
  constructor(scene, um) {
    const b = new Builder(), Ln = 172, R = rng(8), bw = curve([[-86, 9], [-78, 12.6], [-60, 13.6], [52, 13.6], [72, 9], [83, 3], [88, 0.4]]), kl = curve([[-86, 7], [-72, 0], [70, 0], [80, 3], [88, 14]]), st = curve([[-86, 19], [50, 19], [88, 25]]);
    const rs = []; for (let i = 0; i <= 44; i++) { const x = lerp(-86, 88, i / 44), w = bw(x), k = kl(x), t = st(x); rs.push([[x, t, -w], [x, lerp(k, t, 0.62), -w], [x, lerp(k, t, 0.3), -w * 0.98], [x, k + 1.8, -w * 0.86], [x, k, -w * 0.5], [x, k, w * 0.5], [x, k + 1.8, w * 0.86], [x, lerp(k, t, 0.3), w * 0.98], [x, lerp(k, t, 0.62), w], [x, t, w]]); }
    b.mat('#12343c', 0.5, 0.25, 0, 0).loft(rs.map((r) => r.slice(0, 3)), { closed: false, flip: true }).loft(rs.map((r) => r.slice(7, 10)), { closed: false, flip: true }); b.mat('#8b2a19', 0.55, 0.2, 0, 0).loft(rs.map((r) => r.slice(2, 8)), { closed: false, flip: true });
    b.mat('#3a474b', 0.7).loft([rs.map((r) => r[0]), rs.map((r) => r[9])].map((q) => q.map((p) => [p[0], p[1] - 0.6, p[2]])), { closed: false, flip: true }); b.mat('#12343c', 0.5, 0.25); const a = rs[0]; for (let k = 1; k <= 10; k++) b.tri([-86, 12, 0], a[k - 1], a[k % 10]);
    const col = ['#c8462a', '#17857d', '#d9d5c8', '#cf9a2b', '#29495a', '#8a2f25', '#5f7f86'];
    for (let i = 0; i < 9; i++) for (let k = 0; k < 9; k++) { const h = 3 + ((R() * 3.4) | 0); for (let t = 0; t < h; t++) { if (k > 0 && k < 8 && t < h - 1) continue; b.mat(col[(R() * 7) | 0], 0.6, 0.25).box(-38 + i * 12.8, 20.6 + t * 2.7, (k - 4) * 2.72, 12.1, 2.6, 2.55); } }
    b.mat('#dfe3df', 0.6).box(-62, 31, 0, 13, 26, 25).box(-60, 46, 0, 10, 5, 30); b.S = 4; b.mat('#ffd9a0', 0.4, 0, 3, 9).box(-55.4, 32, 0, 0.3, 22, 23).box(-54.9, 46.4, 0, 0.3, 2.4, 28); b.mat('#c8462a', 0.6).box(-74, 31, 0, 8, 27, 10, 0.85); b.mat('#cfd6d4', 0.5, 0.4).beam([-60, 48, 0], [-60, 60, 0], 0.6); b.S = 1; b.mat('#ff2a14', 0.4, 0, 26, 2).box(-60, 60.6, 0, 1, 1, 1); b.mat('#fff0cf', 0.4, 0, 26, 1); for (const z of [-11, 11]) b.box(-54.4, 44, z, 0.6, 0.8, 1.6).box(80, 25.6, z * 0.3, 0.8, 0.8, 0.8);
    this.g = new THREE.Group(); this.m = b.mesh(um, { cast: true }); this.m.position.y = -8; this.g.add(this.m); scene.add(this.g); this.home = [-545, -205]; this.reset();
  }
  reset() { this.run = -1; this.y = 0; this.roll = 0; }
  launch() { if (this.run < 0) this.run = 0; } // last lap: thrown at the deck by the surge
  update(dt, t) {
    const [hx, hz] = this.home, g = this.g;
    if (this.run >= 0) {
      this.run += dt; const T = 4.2, u = clamp(this.run / T), e = u * u * (3 - 2 * u), a = Math.max(0, this.run - T), sink = Math.min(1, a / 2.4); const x = lerp(-330, -196, e), z = lerp(-430, -26, Math.pow(u, 1.25)) + a * 13;
      g.position.set(x, lerp(-24, 7, smooth(0, 0.75, u)) - Math.min(34, a * 1.5 + a * a * 4.2) + Math.sin(this.run * 3) * 1.4 * (1 - sink), z); g.rotation.set(Math.sin(this.run * 1.7) * 0.1 + 0.18 * u + 0.16 * sink, -1.05 - 0.2 * u, 0.1 * Math.sin(this.run * 2.3) * (1 - sink) + 0.12 * u - 0.26 * sink, 'YXZ'); this.hit = this.run > T * 0.93; return;
    }
    const bed = groundAt(hx, hz) + 8, sea = seaHeight(hx, hz, t), aground = smooth(1.5, -4, sea - bed), a = 1 - smooth(-4, 1.5, sea - bed);
    this.y = Math.max(sea, bed - 1.2); const fr = seaHeight(hx + 60, hz - 14, t), bk = seaHeight(hx - 60, hz + 14, t);
    g.position.set(hx, this.y, hz); g.rotation.set(lerp(Math.sin(t * 0.55) * 0.05, 0.2, a), 0.24, lerp(clamp((fr - bk) / 120, -0.09, 0.09) * 1.4, 0.035, a), 'YXZ');
  }
}

export class Tsunami {
  constructor(scene) {
    this.dir = [0.3746, 0.9272]; const [wx, wz] = this.dir, H = 112;
    const key = [[-560, 0.42], [-330, 0.6], [-160, 0.84], [-70, 0.965], [-28, 1], [-4, 0.985], [13, 0.93], [20, 0.86], [16, 0.79], [6, 0.7], [-1, 0.58], [-3, 0.45], [1, 0.31], [10, 0.18], [26, 0.08], [48, 0.025], [80, -0.02]];
    const K = 64, U0 = 300, pts = []; for (let k = 0; k <= K; k++) { const f = (k / K) * (key.length - 1), i = Math.min(key.length - 2, f | 0), t = f - i, g = (j) => key[clamp(j, 0, key.length - 1)], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); pts.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
    const P = [], V = [], Nn = [], ix = []; for (let i = 0; i <= U0; i++) { const w = (i / U0) * 2 - 1, u = 100 + Math.sign(w) * Math.pow(Math.abs(w), 1.7) * 1600; /* finest where the bridge crosses it */ for (let k = 0; k <= K; k++) { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(K, k + 1)], dx = b[0] - a[0], dy = (b[1] - a[1]) * H, l = Math.hypot(dx, dy); P.push(pts[k][0], pts[k][1] * H, u); V.push(k / K); Nn.push(-dy / l, dx / l, 0); if (i < U0 && k < K) { const q = i * (K + 1) + k; ix.push(q, q + 1, q + K + 1, q + 1, q + K + 2, q + K + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aV', new THREE.Float32BufferAttribute(V, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1));
    this.u = { uOrg: { value: new THREE.Vector3(-3000, -34, 0) }, uGrow: { value: 1 } };
    const BASIS = `const vec2 WD = vec2(${wx}, ${wz}); const vec2 WL = vec2(${wz}, ${-wx});`; // travel, and along the crest
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...U, ...this.u }, toneMapped: false, side: THREE.DoubleSide,
      vertexShader: `${BASIS} uniform float uTime, uGrow; uniform vec3 uOrg; uniform sampler2D uNoise; attribute float aV; varying float vV, vU, vL; varying vec3 vP, vN;
        vec3 shape(float u, vec2 q){ vec2 b0 = uOrg.xz + WL * u; float s = dot(b0, WL), h = q.y;
          float n = textureLod(uNoise, vec2(s * .0011, uTime * .008), 3.5).r - .5, n2 = textureLod(uNoise, vec2(s * .0045 + uTime * .01, aV * .4 + uTime * .035), 4.5).r - .5, n3 = textureLod(uNoise, vec2(s * .013 - uTime * .02, aV * 1.1 + uTime * .06), 5.).r - .5;
          float top = smoothstep(20., 95., h), d = q.x + n * 74. * (.45 + .55 * top) + n2 * 34. * (.3 + top) + n3 * 10.; h = h * uGrow * (1. + n * .34 + n2 * .16 * top) + n3 * 7. * top; d += 6. * top * sin(s * .012 + uTime * .5);
          vec2 xz = b0 + WD * d; return vec3(xz.x, uOrg.y + h, xz.y); }
        void main(){ float u = position.z; vP = shape(u, position.xy); vec3 T = shape(u + 5., position.xy) - shape(u - 5., position.xy), K = vec3(WD.x * normal.y, -normal.x, WD.y * normal.y); vec3 N = cross(K, T); vec3 F = vec3(WD.x * normal.x, normal.y, WD.y * normal.x); vN = normalize(N) * (dot(N, F) < 0. ? -1. : 1.);
          vV = aV; vU = dot(vP.xz, WL); vL = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: `${COMMON} varying float vV, vU, vL; varying vec3 vP, vN; ${BASIS}
        void main(){ if (vP.x > 1. && vP.z > -150.) discard;
          vec3 V = normalize(cameraPosition - vP), N0 = normalize(vN); if (dot(N0, V) < 0.) N0 = -N0; float dist = length(cameraPosition - vP), fine = 1. / (1. + dist * .0045), finer = 1. / (1. + dist * .014);
          float face = smoothstep(.43, .52, vV) * (1. - smoothstep(.92, 1., vV)), up = smoothstep(8., 104., vL), wp = texture2D(uNoise, vec2(vU * .0036, vL * .0019 - uTime * .012)).r - .5, u1 = vU + wp * 52.;
          // water is drawn up the face, so every ripple on it is pulled out lengthways
          vec4 a = texture2D(uNorm, vec2(u1 * .0072, vL * .0022 - uTime * .018)), b = texture2D(uNorm, vec2(u1 * .027 + .2, vL * .0048 - uTime * .046)), c = texture2D(uNorm, vec2(u1 * .088 + .5, vL * .017 - uTime * .14)), e = texture2D(uNorm, vec2(vU * .31, vL * .085 - uTime * .55));
          vec2 s = (a.rg - .5) * .9 + (b.rg - .5) * 1.1 + ((c.rg - .5) * .95 + (e.rg - .5) * .7 * finer) * fine; vec3 T = vec3(WL.x, 0., WL.y), N = normalize(N0 + T * s.x * .66 + vec3(0., 1., 0.) * s.y * .22);
          float flow = texture2D(uNoise, vec2(u1 * .017, vL * .0021 - uTime * .022)).a, rib = texture2D(uNoise, vec2(u1 * .072, vL * .0042 - uTime * .05)).r, hair = texture2D(uNoise, vec2(u1 * .34, vL * .018 - uTime * .19)).a, amb = .7 + 2.0 * (uHor.g + uHor.b);
          vec3 col = mix(vec3(.0013, .0050, .0072), vec3(.0036, .0205, .0250), up * up) * mix(.45, 1.5, smoothstep(.30, .72, flow)) * mix(.7, 1.3, rib) * amb;
          float nv = mix(max(dot(N0, V), 0.), max(dot(N, V), 0.), .75), fr = .02 + .80 * pow(inv(nv), 4.2); vec3 R = reflect(-V, N); R.y = abs(R.y) * .9 + .05; R = normalize(R);
          col = mix(col, min(skyGrad(R), vec3(1.2)) * .80, fr) + uSunCol * (pow(max(dot(R, uSunDir), 0.), 220.) * 1.1 + pow(max(dot(R, uSunDir), 0.), 24.) * .05);
          float back = pow(max(dot(-V, normalize(uSunDir + N * .3)), 0.), 2.), thin = smoothstep(58., 104., vL) * face; // daylight through the thin lip
          col += vec3(.018, .215, .185) * (uSunCol.r * .075 * (.16 + 1.8 * back) + uHor * .26) * thin * mix(.35, 1.25, flow) * mix(.75, 1.2, rib);
          // foam: the curling lip, fingers that slide down from it, old lace on the face, white water at the foot
          float g1 = texture2D(uNoise, vec2(vU * .031, uTime * .028)).r, g2 = texture2D(uNoise, vec2(vU * .127, uTime * .05 + .4)).r, len = .02 + .24 * smoothstep(.42, .82, g1) * (.25 + 1.1 * g2);
          float w1 = texture2D(uNorm, vec2(u1 * .021 + .1, vL * .0105 - uTime * .045)).b, w2 = texture2D(uNorm, vec2(vU * .083, vL * .042 - uTime * .17)).b, w3 = mix(.62, texture2D(uNorm, vec2(vU * .29 + .4, vL * .15 - uTime * .6)).b, fine), grain = mix(.5, c.a * .4 + e.a * .6, fine);
          float web = w1 * mix(.62, w2, .85) * (.45 + .75 * w3), lip = smoothstep(.18, .31, vV) * (1. - smoothstep(.40 + len * .25, .45 + len, vV)), toe = smoothstep(30., 1., vL) * smoothstep(.6, .82, vV), old = smoothstep(.50, .76, texture2D(uNoise, vec2(vU * .0085, vL * .0042 - uTime * .018)).r + .10 * up);
          float foam = lip * (.34 + .95 * web + .35 * grain) + toe * (.40 + .9 * web + .3 * grain) + face * (old * web * .95 + smoothstep(.60, .84, hair) * smoothstep(.45, .8, rib) * .30 * (.4 + up)) + (1. - smoothstep(.14, .28, vV)) * web * .6; foam = smoothstep(.36, 1.02, foam + (grain - .5) * .34);
          vec3 fl = vec3(.66, .74, .76) * (uHor * 1.15 + uZen * .9 + uSunCol * .105 * max(dot(N, uSunDir) * .8 + .28, 0.) + uFlash * .5) * (.42 + 1.05 * grain) * mix(.62, 1., web);
          col = mix(col + uFlash * vec3(.04, .07, .08), fl, foam * .92) * mix(.40, 1., smoothstep(-6., 52., vL)); gl_FragColor = vec4(atmos(min(col, vec3(1.7)), vP), 1.); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; scene.add(this.mesh);
    // mist torn off the crest and boiling at the foot: animated entirely on the GPU
    const M = 900, qg = new THREE.InstancedBufferGeometry(); qg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); qg.setIndex([0, 1, 2, 0, 2, 3]); const S = new Float32Array(M * 4), R = rng(17); for (let i = 0; i < M; i++) S.set([lerp(-900, 1100, R()), R(), R(), i % 5 < 3 ? 1 : 0], i * 4); qg.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 4)); qg.instanceCount = M;
    this.mist = new THREE.Mesh(qg, new THREE.ShaderMaterial({ uniforms: { ...U, ...this.u }, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: `${BASIS} uniform float uTime, uGrow; uniform vec3 uOrg; attribute vec4 aS; varying vec2 vQ; varying float vA, vSd; varying vec3 vP;
        void main(){ float life = 2.6 + aS.z * 2.2, t = fract(uTime / life + aS.y); vQ = position.xy; vSd = aS.z; float crest = aS.w; vec2 b = uOrg.xz + WL * aS.x;
          vec3 c; float r; if (crest > .5) { c = vec3(b.x, uOrg.y + (104. + aS.z * 10.) * uGrow, b.y); c.xz += WD * (8. + t * 74.); c.y += 10. * t - 46. * t * t; r = 9. + 30. * t; } else { c = vec3(b.x, uOrg.y + 6. + t * 26. * aS.z, b.y); c.xz += WD * (26. + t * 60.); r = 13. + 32. * t; }
          vA = smoothstep(0., .16, t) * (1. - smoothstep(.45, 1., t)) * mix(.42, .5, crest); if (c.x > -4. && c.z > -150.) vA = 0.; float a = aS.y * 6.28 + t * .8; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy * r;
          vec4 mv = viewMatrix * vec4(c, 1.); vP = c; vA *= smoothstep(30., 130., -mv.z); mv.xy += q; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${COMMON} varying vec2 vQ; varying float vA, vSd; varying vec3 vP; void main(){ float d = length(vQ); float n = texture2D(uNoise, vQ * .21 + vSd * 7.).r; float a = smoothstep(1., .1, d + (n - .5) * 1.1) * vA; if (a < .004) discard; vec3 v = normalize(vP - cameraPosition); vec3 c = uHor * 1.05 + uZen * .8 + uSunCol * .05 * (.35 + 1.1 * pow(max(dot(v, uSunDir), 0.), 4.)) * (.6 + .8 * n) + uFlash * .4; gl_FragColor = vec4(atmos(c, vP), a); }` }));
    this.mist.frustumCulled = false; this.mist.renderOrder = 20; this.mist.visible = false; scene.add(this.mist);
  }
  // x where the front crosses the bridge axis (z = 0). Far away, the mesh slides along its crest to stay in view.
  set(x, base, on, grow = 1, eye = null) { this.x = x; this.on = on; this.mesh.visible = this.mist.visible = on; const [a, b] = this.dir; let k = 0; if (eye) { const far = smooth(-640, -1000, x * a); k = far * ((eye.x - x) * b - eye.z * a); } this.u.uOrg.value.set(x + b * k, base, -a * k); this.u.uGrow.value = grow; if (on) U.uFront.value.set(x, 0, a, b); else U.uFront.value.set(0, 0, 0, 0); }
  // signed distance ahead of the front
  ahead(x, z) { return (x - this.x) * this.dir[0] + z * this.dir[1]; }
}

// Sheets of water that pour down the city side of the wall once the wave has hit it.
export class Overtop {
  constructor(scene) {
    const P = [], T = [], ix = [], sheet = (pts, y1, y0) => { let u = 0; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 9), nx = (bz - az) / L, nz = -(bx - ax) / L, s = nx < 0 ? -1 : 1; for (let k = 0; k < n; k++) for (let r = 0; r < 14; r++) { const o = P.length / 3; for (const [e, f] of [[k, r], [k + 1, r], [k, r + 1], [k + 1, r + 1]]) { const t = e / n, v = f / 14, out = 0.8 + 9.5 * Math.pow(v, 0.55) - 2.2 * v; P.push(lerp(ax, bx, t) + nx * s * out, lerp(y1, y0, v * v * 0.55 + v * 0.45) + (v < 0.05 ? 1.1 : 0), lerp(az, bz, t) + nz * s * out); T.push(u + L * t, v); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } u += L; } };
    sheet([[12, 300], [12, 31]], 59.4, 32); sheet([[12, -31], [12, -116], [54, -145]], 59.4, 32); sheet([[3.4, 15.4], [3.4, -15.4]], 81, 33.6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(ix); this.u = { uFall: { value: 0 }, uT: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...this.u }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, vertexShader: 'varying vec2 vQ; varying vec3 vP; void main(){ vQ = uv; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `${COMMON} uniform float uFall, uT; varying vec2 vQ; varying vec3 vP; void main(){ float x = vQ.x, y = vQ.y; float a = texture2D(uNoise, vec2(x * .021, y * .22 - uT * .62)).a, b = texture2D(uNoise, vec2(x * .083, y * .55 - uT * 1.3)).r, part = texture2D(uNoise, vec2(x * .0061 + .3, .4)).r;
        float amt = clamp(uFall * 1.5 - (1. - part) * .5, 0., 1.), k = a * .62 + b * .5; float al = smoothstep(1.02 - amt, 1.24 - amt * .8, k + .28 * (1. - y)) * smoothstep(0., .06, uFall) * smoothstep(1.02, .80, y - (uT * .9 < 1. ? 1. - uT * .9 : 0.));
        vec3 c = mix(vec3(.010, .070, .075) * (.8 + 2.4 * uHor.g), vec3(.70, .79, .80) * (uHor * 1.3 + uZen + uSunCol * .07), smoothstep(.35, .85, k)); gl_FragColor = vec4(atmos(c, vP), al * .94); }` })); this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; scene.add(this.m);
  }
  set(k, t) { this.m.visible = k > 0.003; this.u.uFall.value = k; this.u.uT.value = t; }
}

export class Barricades { // light walls that close the bridge or the bay road
  constructor(scene) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = '#150302'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#ff4a26'; g.lineWidth = 26; for (let x = -10; x < 540; x += 86) { g.beginPath(); g.moveTo(x, 12); g.lineTo(x + 38, 64); g.lineTo(x, 116); g.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; this.tex = tex;
    const wall = (p, s, l0, l1, dir) => { const a = p.at(s, l0, {}), b = p.at(s + 26, l1, {}), geo = new THREE.PlaneGeometry(1, 1), m = new THREE.Mesh(geo, glowMat(tex, 4.5)); const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * (L / 9) * dir); m.scale.set(L, 1.5, 1); m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 1.25, (a.z + b.z) / 2); m.rotation.y = Math.atan2(-dz, dx); scene.add(m); return m; };
    this.bridge = new THREE.Group(); scene.add(this.bridge); // boards along the ramp's parapet, standing at main deck height
    for (let s = Z.bFork + 20; s < Z.bFork + 98; s += 26) { const m = wall(pathB, s, -11.4, -11.6, 1), q = pathA.project(m.position.x, m.position.z, s, {}); m.position.y = pathA.at(q.s, q.d, {}).y + 1.75; this.bridge.add(m); }
    this.bay = wall(pathB, Z.bFork + 52, 3, 13, 1);
  }
  set(bayOpen) { this.bridge.visible = bayOpen; this.bay.visible = !bayOpen; }
  update(t) { this.tex.offset.x = -t * 1.1; }
}
export function buildSetpieces(scene, um) { wreck(scene, um); bones(scene, um); ruins(scene, um); return { ship: new Ship(scene, um), wave: new Tsunami(scene), over: new Overtop(scene), bars: new Barricades(scene) }; }

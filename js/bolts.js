// Lightning that lives on the cars: it crawls over the bodywork, jumps to the wet road and runs through the flames.
// Every bolt of every car goes out in one draw call. The script only moves two end points; the graphics card breaks the line up.
import * as THREE from 'three';
import { U } from './gfx.js';
import { MARK } from './blaze.js';

const SEG = 15, STEP = 0.034; // pieces per bolt, seconds before it takes another path
export class Bolts {
  constructor(scene, n = 128) {
    this.n = n; this.k = 0; this.id = 0; this.q = 1; this.skins = {}; this.o = Array.from({ length: n }, () => ({ c: null, a: [0, 0, 0], b: [0, 0, 0], h: [0, 0, 0], w: 0, j: 0, p: 0, taper: 0, t: 0, T: 1, id: 0, col: null }));
    const g = new THREE.InstancedBufferGeometry(), V = [], ix = []; for (let i = 0; i <= SEG; i++) { V.push(i / SEG, -1, i, i / SEG, 1, i); if (i < SEG) { const a = i * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(ix);
    const D = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.A = D('iA'); this.B = D('iB'); this.C = D('iC'); this.D = D('iD'); g.instanceCount = 0; this.g = g; // iA: start, half width. iB: end, how far it strays. iC: colour, path. iD: bow, taper
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, ...MARK, side: THREE.DoubleSide,
      vertexShader: `uniform float uPx; attribute vec4 iA, iB, iC, iD; varying vec3 vC; varying float vU, vK; float h1(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p) - .5; }
        vec3 way(float i, vec3 n, vec3 b){ float t = clamp(i / ${SEG}., 0., 1.), e = sqrt(max(4. * t * (1. - t), 0.)); if (iD.w > .5) e = min(t * 3., 1.); float s = iC.w * 17.31; return mix(iA.xyz, iB.xyz, t) + iD.xyz * 4. * t * (1. - t) + (n * (h1(i + s) + .55 * h1(floor(i * .34) + s + 71.)) + b * (h1(i + s + 37.) + .55 * h1(floor(i * .34) + s + 113.))) * iB.w * e; }
        void main(){ vec3 d = iB.xyz - iA.xyz; d /= max(length(d), 1e-4); vec3 n = normalize(cross(d, abs(d.y) > .8 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))), b = cross(d, n); float i = position.z; vec4 m = viewMatrix * vec4(way(i, n, b), 1.), q = viewMatrix * vec4(way(i + 1., n, b), 1.), r = viewMatrix * vec4(way(i - 1., n, b), 1.);
          vec3 s = cross(m.xyz, q.xyz - r.xyz); float l = length(s); s = l > 1e-5 ? s / l : vec3(0., 1., 0.); float px = uPx * max(-m.z, 0.) / projectionMatrix[1][1], w = max(min(iA.w, .012 - .0135 * m.z) * (1. - .8 * iD.w * position.x), 4.5 * px); /* never a beam right at the lens */ vU = position.y; vK = smoothstep(.45, 1.7, -m.z) * min(1., iA.w * 1.6 / w); vC = iC.rgb; m.xyz += s * position.y * w; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec3 vC; varying float vU, vK; void main(){ float u = vU * vU, halo = exp(-u * 7.) * (1. - u), core = exp(-u * 62.); vec3 c = (vC * halo * .34 + (vC * .7 + max(vC.r, max(vC.g, vC.b)) * .62) * core) * vK; gl_FragColor = vec4(c, smoothstep(.02, .30, halo * vK)); }` })); this.m.frustumCulled = false; this.m.renderOrder = 28; this.m.visible = false; scene.add(this.m);
  }
  // Places on the outside of a body that lightning may touch, each with a few neighbours to jump to.
  skin(c) {
    const id = c.id; if (this.skins[id]) return this.skins[id]; const g = c.body.mesh.geometry, P = g.attributes.position.array, M = g.attributes.aMat.array, I = g.index?.array, nt = (I ? I.length : P.length / 3) / 3, sum = new Float32Array(nt), pts = []; let S = 0, r = 7; const R = () => (r = (r * 16807) % 2147483647) / 2147483647, ab = [0, 0, 0], ac = [0, 0, 0], v = (t, k) => (I ? I[t * 3 + k] : t * 3 + k) * 3;
    const area = (t) => { const a = v(t, 0), b = v(t, 1), d = v(t, 2); for (let k = 0; k < 3; k++) { ab[k] = P[b + k] - P[a + k]; ac[k] = P[d + k] - P[a + k]; } return [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]; };
    for (let t = 0; t < nt; t++) { const kd = M[(v(t, 0) / 3) * 4 + 3], n = area(t); if (kd < 3.5) S += Math.hypot(...n); sum[t] = S; }
    for (let tries = 0; pts.length < 380 && tries < 4000; tries++) { const x = R() * S; let lo = 0, hi = nt - 1; while (lo < hi) { const m = (lo + hi) >> 1; sum[m] < x ? (lo = m + 1) : (hi = m); } const a = v(lo, 0), b = v(lo, 1), d = v(lo, 2), n = area(lo), l = Math.hypot(...n) || 1; let e = R(), f = R(); if (e + f > 1) { e = 1 - e; f = 1 - f; } const p = [0, 1, 2].map((k) => P[a + k] + (P[b + k] - P[a + k]) * e + (P[d + k] - P[a + k]) * f), q = n.map((k) => k / l); if (p[1] < 0.2 || q[0] * p[0] * 0.3 + q[1] * (p[1] - 0.45) * 1.6 + q[2] * p[2] < 0.12) continue; pts.push({ p, n: q, to: [] }); }
    for (const a of pts) for (const b of pts) { const d = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]); if (d > 0.34 && d < 1.05 && a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2] > -0.1 && a.to.length < 14) a.to.push(b); }
    return (this.skins[id] = pts.filter((a) => a.to.length > 2));
  }
  // from a to b in the car's own space. late: seconds before it shows
  add(c, ax, ay, az, bx, by, bz, hx, hy, hz, w, j, p, T, col, taper = 0, late = 0) { if (this.k >= this.n) return; const o = this.o[this.k++]; o.c = c; o.a[0] = ax; o.a[1] = ay; o.a[2] = az; o.b[0] = bx; o.b[1] = by; o.b[2] = bz; o.h[0] = hx; o.h[1] = hy; o.h[2] = hz; o.w = w; o.j = j; o.p = p; o.T = T; o.t = -late; o.col = col; o.taper = taper; o.id = this.id = (this.id + 1) % 997; }
  // a chain of jumps over the bodywork, now and then with a whip of light into the air
  crawl(c, R, p, col, hops = 3, w = 0.075) {
    const S = this.skin(c); if (!S.length) return; let a = S[(R() * S.length) | 0]; const back = R() < 0.72 ? -1 : 1, T = 0.075 + R() * 0.075;
    for (let i = 0; i < hops; i++) { let b = a.to[(R() * a.to.length) | 0]; for (let k = 0; k < 2; k++) { const d = a.to[(R() * a.to.length) | 0]; if ((d.p[0] - b.p[0]) * back > 0) b = d; } const u = 0.05 + R() * 0.13, e = 0.028; this.add(c, a.p[0] + a.n[0] * e, a.p[1] + a.n[1] * e, a.p[2] + a.n[2] * e, b.p[0] + b.n[0] * e, b.p[1] + b.n[1] * e, b.p[2] + b.n[2] * e, (a.n[0] + b.n[0]) * u, (a.n[1] + b.n[1]) * u, (a.n[2] + b.n[2]) * u, w * (1 - i * 0.12), 0.17, p, T, col, 0, i * 0.011); a = b; }
    if (R() < 0.4) { const l = 0.3 + R() * 0.55; this.add(c, a.p[0], a.p[1], a.p[2], a.p[0] + a.n[0] * l - R() * 0.7, a.p[1] + a.n[1] * l + (R() - 0.3) * 0.3, a.p[2] + a.n[2] * l + (R() - 0.5) * 0.4, 0, 0, 0, w * 0.8, 0.22, p * 0.8, T * 0.8, col, 1, 0.03); }
  }
  // from the sills and wheels down to the road
  ground(c, R, p, col) { const s = R() < 0.5 ? -1 : 1, x = -1.9 + R() * 3.4, z = s * (0.86 + R() * 0.1), l = 0.35 + R() * R() * 1.5; this.add(c, x, 0.3 + R() * 0.25, z, x - 0.2 - R() * 1.3, 0.03, z + s * l, 0, 0.10 + R() * 0.16, s * 0.1, 0.085, 0.26, p, 0.06 + R() * 0.07, col); }
  // through a flame of this length, wandering out of it and back
  jet(c, R, e, len, p, col) { const u = 0.45 + R() * 0.6, x = e[0] - len * u, y = e[1] + (R() - 0.5) * 0.35, z = e[2] + (R() - 0.5) * 0.5, T = 0.06 + R() * 0.05; this.add(c, e[0] - 0.05, e[1], e[2], x, y, z, 0, (R() - 0.5) * 0.12, (R() - 0.5) * 0.2, 0.095, 0.26 + 0.07 * len * u, p, T, col); if (R() < 0.5) { const f = R() * 0.8, a = R() * 6.283, l = 0.35 + R() * 0.7; this.add(c, e[0] - len * u * f, e[1] + (y - e[1]) * f, e[2] + (z - e[2]) * f, e[0] - len * u * f - 0.3 - R() * 0.8, Math.max(0.05, e[1] + Math.sin(a) * l), e[2] + Math.cos(a) * l, 0, 0, 0, 0.075, 0.26, p * 0.85, T, col, 1, 0.012); } }
  clear() { this.k = 0; this.g.instanceCount = 0; this.m.visible = false; }
  flush(dt) {
    const A = this.A.array, B = this.B.array, C = this.C.array, D = this.D.array, now = Math.floor(U.uTime.value / STEP); let n = 0;
    for (let i = 0; i < this.k; ) { const o = this.o[i]; o.t += dt; if (o.t >= o.T || o.c.out) { this.o[i] = this.o[--this.k]; this.o[this.k] = o; continue; } i++; if (o.t < 0) continue;
      const m = o.c.m.elements, q = n++ * 4, u = o.t / o.T, s = Math.sin((now + o.id * 7.13) * 91.7) * 43758.5453, f = s - Math.floor(s), p = o.p * (f > 0.22 ? 1 : 0.35) * (1 - u * u * 0.7) * (1 - (o.c.ghost || 0)); const { a, b, h } = o;
      for (let k = 0; k < 3; k++) { A[q + k] = m[k] * a[0] + m[4 + k] * a[1] + m[8 + k] * a[2] + m[12 + k]; B[q + k] = m[k] * b[0] + m[4 + k] * b[1] + m[8 + k] * b[2] + m[12 + k]; D[q + k] = m[k] * h[0] + m[4 + k] * h[1] + m[8 + k] * h[2]; C[q + k] = o.col[k] * p; } A[q + 3] = o.w; B[q + 3] = o.j; D[q + 3] = o.taper; C[q + 3] = ((now % 211) * 3.7 + o.id * 1.31) % 211; }
    this.g.instanceCount = n; this.m.visible = n > 0; if (n) for (const x of [this.A, this.B, this.C, this.D]) { x.clearUpdateRanges(); x.addUpdateRange(0, n * 4); x.needsUpdate = true; }
  }
}

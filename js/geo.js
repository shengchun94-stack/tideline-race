// A tiny mesh builder: many shapes, one draw call. Each vertex carries colour plus
// aMat = (roughness, metalness, emission, kind) and aS = a running distance or random value.
import * as THREE from 'three';
import { patch, toWorldN, toViewN } from './gfx.js';

const tmp = new THREE.Vector3(), tc = new THREE.Color();
export class Builder {
  constructor() { this.p = []; this.nn = []; this.c = []; this.m = []; this.s = []; this.ix = []; this.col = [1, 1, 1]; this.mt = [0.8, 0, 0, 0]; this.S = 0; this.mx = null; }
  mat(hex, rough = 0.8, metal = 0, emis = 0, kind = 0) { tc.set(hex); this.col = [tc.r, tc.g, tc.b]; this.mt = [rough, metal, emis, kind]; return this; }
  xf(m) { this.mx = m; if (m) this.nm = new THREE.Matrix3().getNormalMatrix(m); return this; }
  at(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) { return this.xf(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s))); }
  v(x, y, z, nx, ny, nz) {
    if (this.mx) { tmp.set(x, y, z).applyMatrix4(this.mx); x = tmp.x; y = tmp.y; z = tmp.z; tmp.set(nx, ny, nz).applyMatrix3(this.nm).normalize(); nx = tmp.x; ny = tmp.y; nz = tmp.z; }
    this.p.push(x, y, z); this.nn.push(nx, ny, nz); this.c.push(...this.col); this.m.push(...this.mt); this.s.push(this.S); return this.p.length / 3 - 1;
  }
  quad(a, b, c, d, S2) { // counter-clockwise seen from outside
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.v(...a, nx, ny, nz); const S = this.S; if (S2 !== undefined) this.S = S2; this.v(...b, nx, ny, nz); this.v(...c, nx, ny, nz); this.S = S; this.v(...d, nx, ny, nz);
    this.ix.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  box(cx, cy, cz, sx, sy, sz, top = 1, topZ = top) { // top < 1 tapers
    const x = sx / 2, y = sy / 2, z = sz / 2, X = x * top, Zt = z * topZ;
    const P = [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [-X, y, -Zt], [X, y, -Zt], [X, y, Zt], [-X, y, Zt]].map((q) => [q[0] + cx, q[1] + cy, q[2] + cz]);
    this.quad(P[4], P[7], P[6], P[5]); this.quad(P[0], P[1], P[2], P[3]);
    this.quad(P[3], P[2], P[6], P[7]); this.quad(P[1], P[0], P[4], P[5]);
    this.quad(P[2], P[1], P[5], P[6]); this.quad(P[0], P[3], P[7], P[4]); return this;
  }
  bar(y0, y1, d, x = 2.03) { const z = d / 2; return this.quad([-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z]).quad([x, y0, -z], [-x, y0, -z], [-x, y1, -z], [x, y1, -z]).quad([-x, y1, z], [x, y1, z], [x, y1, -z], [-x, y1, -z]); } // a piece of a long wall: only the faces anyone can see, for its ends stand against the next one
  beam(a, b, w, h = w) { // box between two points
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize();
    const up = Math.abs(d.y) > 0.96 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), r = new THREE.Vector3().crossVectors(d, up).normalize(); up.crossVectors(r, d);
    const keep = this.mx, m = new THREE.Matrix4().makeBasis(d, up, r).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    this.xf(keep ? keep.clone().multiply(m) : m).box(0, 0, 0, L, h, w); return this.xf(keep);
  }
  // rings: arrays of [x,y,z]; smooth shaded surface through them. closed = ring wraps round.
  loft(rings, { closed = true, flip = false, capA = false, capB = false, Sfn = null } = {}) {
    const R = rings.length, K = rings[0].length, base = this.p.length / 3, g = (i, k) => rings[i][closed ? (k + K) % K : Math.max(0, Math.min(K - 1, k))];
    for (let i = 0; i < R; i++) for (let k = 0; k < K; k++) {
      const a = g(i, k - 1), b = g(i, k + 1), c = rings[Math.max(0, i - 1)][k], d = rings[Math.min(R - 1, i + 1)][k];
      let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]; const vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      if (ux * ux + uy * uy + uz * uz < 1e-12) { const q = i ? i - 1 : 1, e = g(q, k - 1), f = g(q, k + 1); ux = f[0] - e[0]; uy = f[1] - e[1]; uz = f[2] - e[2]; } // a cone tip borrows its neighbour's direction
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (Math.hypot(nx, ny, nz) || 1) * (flip ? -1 : 1);
      if (Sfn) this.S = Sfn(i, k); this.v(...rings[i][k], nx / l, ny / l, nz / l);
    }
    const kk = closed ? K : K - 1;
    for (let i = 0; i < R - 1; i++) for (let k = 0; k < kk; k++) {
      const a = base + i * K + k, b = base + i * K + ((k + 1) % K), c = a + K, d = b + K;
      flip ? this.ix.push(a, c, b, b, c, d) : this.ix.push(a, b, c, b, d, c);
    }
    const cap = (ring, f) => { const c = [0, 0, 0]; ring.forEach((q) => { c[0] += q[0] / K; c[1] += q[1] / K; c[2] += q[2] / K; }); for (let k = 0; k < K; k++) { const a = ring[k], b = ring[(k + 1) % K]; f ? this.tri(c, a, b) : this.tri(c, b, a); } };
    if (capA) cap(rings[0], flip); if (capB) cap(rings[R - 1], !flip); return this;
  }
  tri(a, b, c) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; const i = this.v(...a, nx / l, ny / l, nz / l); this.v(...b, nx / l, ny / l, nz / l); this.v(...c, nx / l, ny / l, nz / l); this.ix.push(i, i + 1, i + 2); return this; }
  tube(pts, rad, seg = 8, caps = true) {
    const rings = [], n = pts.length, f = typeof rad === 'function' ? rad : () => rad; let nrm = null;
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (!nrm) { nrm = Math.abs(T.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); }
      N.copy(nrm).addScaledVector(T, -nrm.dot(T)).normalize(); nrm.copy(N); B.crossVectors(T, N); const r = f(i / (n - 1)), ring = [];
      for (let k = 0; k < seg; k++) { const t = (k / seg) * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r; ring.push([pts[i][0] + N.x * c + B.x * s, pts[i][1] + N.y * c + B.y * s, pts[i][2] + N.z * c + B.z * s]); }
      rings.push(ring);
    }
    return this.loft(rings, { closed: true, capA: caps, capB: caps });
  }
  cyl(x, y, z, r0, r1, h, seg = 16) { return this.tube([[x, y, z], [x, y + h, z]], (t) => (t < 0.5 ? r0 : r1), seg); }
  lathe(prof, seg = 24, axis = 'y') { // profile of [radius, along]
    const rings = []; for (const [r, a] of prof) { const ring = []; for (let k = 0; k < seg; k++) { const t = (k / seg) * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r; ring.push(axis === 'y' ? [c, a, -s] : axis === 'z' ? [c, s, a] : [a, c, s]); } rings.push(ring); }
    return this.loft(rings, { closed: true });
  }
  build() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.nn, 3)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('aMat', F(this.m, 4)); g.setAttribute('aS', F(this.s, 1));
    g.setIndex(new THREE.BufferAttribute(this.p.length / 3 > 65535 ? new Uint32Array(this.ix) : new Uint16Array(this.ix), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  mesh(mat, { cast = false, receive = true } = {}) { const m = new THREE.Mesh(this.build(), mat); m.castShadow = cast; m.receiveShadow = receive; return m; }
}

// kinds: 0 plain, 1 pale lamp (mains power), 2 red beacon, 3 LED guide strip, 4 old iron, 5 stone, 6 glyph glow, 7 lit panel, 8 hazard stripes, 9 cabin windows, 10 floodlit from below
export const UBER = {
  vPars: 'attribute vec4 aMat; attribute float aS; varying vec4 vMt; varying float vS; varying vec3 vO;',
  vMain: 'vMt = aMat; vS = aS; vO = position;',
  fPars: `varying vec4 vMt; varying float vS; varying vec3 vO; float gGr;
    vec3 bumpN(vec3 N, vec3 p, float h, float s){ vec3 dx = dFdx(p), dy = dFdy(p); float hx = dFdx(h) * s, hy = dFdy(h) * s; vec3 r1 = cross(dy, N), r2 = cross(N, dx); float dt = dot(dx, r1); return normalize(abs(dt) * N - sign(dt) * (hx * r1 + hy * r2)); }`,
  color: `int kd = int(vMt.w + .5);
    vec3 gN = normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz); vec3 aN = abs(gN);
    vec2 tuv = aN.y > .7 ? vO.xz : (aN.x > aN.z ? vO.zy : vO.xy);
    gGr = texture2D(uNoise, tuv * .061).r; float g2 = texture2D(uNoise, tuv * vec2(.31, .07)).a;
    diffuseColor.rgb *= .62 + .55 * gGr + .22 * (g2 - .5);
    if (kd == 4){ float r = smoothstep(.36, .62, gGr + (g2 - .5) * .4); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .062, .022) * (.6 + g2), r * .85); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .05, .032), smoothstep(.2, 1., gN.y) * .5 * gGr); }
    if (kd == 5){ float j = smoothstep(.0, .06, abs(fract(tuv.y * .22 + .5) - .5)) * smoothstep(.0, .035, abs(fract(tuv.x * .13 + floor(tuv.y * .22 + .5) * .5) - .5)); diffuseColor.rgb *= .45 + .55 * j; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.035, .05, .028), smoothstep(.5, .75, gGr) * .7); }
    if (kd == 11){ float jx = abs(fract(vS / 3.) - .5) * 3., st = texture2D(uNoise, vec2(vS * .19, .37)).a, sc = texture2D(uNoise, vec2(vS * .011, vO.y * .9)).r; diffuseColor.rgb *= (1. - .85 * smoothstep(1.482 - fwidth(vS), 1.49, jx)) * (.62 + .6 * st); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02), smoothstep(.56, .66, sc) * .75); }
    if (kd == 8){ float h = step(.5, fract((vO.x + vO.y + vO.z) * .28)); diffuseColor.rgb = mix(vec3(.012), vec3(.85, .42, .02), h) * (.6 + .5 * gGr); }`,
  surf: `roughnessFactor = clamp(vMt.x * (.75 + .5 * gGr) * (1. - .45 * uWet), .06, 1.); metalnessFactor = vMt.y;`,
  normal: `if (kd == 4 || kd == 5 || kd == 0 || kd == 11) normal = bumpN(normal, -vViewPosition, gGr * .25 + g2 * .02, (kd == 0 || kd == 11 ? .14 : .32) / (1. + length(vViewPosition) * .01));`,
  emis: `{ float e = vMt.z; vec3 ec = vColor;
    if (kd == 1) { float fk = hash11(floor(vS * 7.) + 3.); float f = mix(step(.55, texture2D(uNoise, vec2(uTime * .9 + fk * 7., fk)).r + uPower * .8), 1., step(.99, uPower)); e *= f * mix(.25, 1., uPower); }
    else if (kd == 2) e *= smoothstep(.55, .95, sin(uTime * 2.4 + vS) * .5 + .5) + uAlarm * step(.5, fract(uTime * 1.6 + vS * .1));
    else if (kd == 3) { ec = uLed; float r = fract(vS * .02 - uTime * uLedRun * 1.6); e *= .3 + 1.7 * smoothstep(.72, 1., r) + .25 * step(.5, fract(vS * .25)); }
    else if (kd == 6) e *= .35 + .9 * smoothstep(.35, .7, texture2D(uNoise, vec2(vS * .02 - uTime * .05, .3)).r);
    else if (kd == 9) { vec2 c = vec2(vO.x + vO.z, vO.y) * vec2(.55, .42); vec2 f = fract(c); float w = step(.16, f.x) * step(f.x, .84) * step(.3, f.y) * step(f.y, .8); e *= w * step(.45, hash21(floor(c) + floor(vS))); }
    else if (kd == 10) { ec = vec3(1., .66, .36) * vColor; e = exp(-max(vS, 0.) * .030) * 1.5 * uPower * (.5 + gGr); }
    totalEmissiveRadiance += ec * e; }`,
};
export function uber(extra = {}, params = {}) {
  const o = { ...UBER, ...extra };
  for (const k of ['fPars', 'color', 'surf', 'normal', 'emis', 'light', 'vMain', 'vPars', 'vWorld']) if (extra['+' + k]) o[k] = (UBER[k] || '') + '\n' + extra['+' + k];
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...params }), o);
}
export { toWorldN, toViewN };

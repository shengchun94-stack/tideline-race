// The wide view behind the one-way maps. Everything here is far away or plain: a few large sets, drawn in few calls, with nothing to run into.
import * as THREE from 'three';
import { U, patch, COMMON } from './gfx.js';
import { lid } from './cull.js';
import { Builder, uber } from './geo.js';
import { place, inst } from './world.js';
import { fbm, noise2, ridged, smooth, lerp, clamp, rng, wrapAngle } from './util.js';

const geo = (p, n, c, ix) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (n) q.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); if (c) q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); q.setIndex(ix); if (!n) q.computeVertexNormals(); q.computeBoundingSphere(); q.computeBoundingBox(); return q; };

// ---- mountains on the horizon ----------------------------------------------
// Rings around a map, each a real height field seen from inside, cut into sectors so only what is in the picture is drawn.
// L: { r: where it starts, deep, base, top, n: points round, seed, fine: size of the relief, paint(height 0-1, steepness, noise) -> colour }
// dip: [direction, half width] keeps the horizon open there, for a sun that goes down behind the sea.
// Returns the skyline for each direction, for water that mirrors it: how high the crest stands and where the snow begins, seen from the middle at height eye.
export function ridges(g, cx, cz, L, cut = 6, eye = 0) {
  const N = L[L.length - 1].n, crest = new Float32Array(N), white = new Float32Array(N).fill(9);
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), { key: 'far', surf: 'roughnessFactor = .95; metalnessFactor = 0.;',
    color: 'float n1 = texture2D(uNoise, vW.xz * .0009 + vW.y * .0011).r, n2 = texture2D(uNoise, vec2(vW.x + vW.z, vW.y * 1.6) * .0033).g; diffuseColor.rgb *= .5 + .62 * n1 + .42 * n2;' }), K = 8;
  for (let q = 0; q < cut; q++) { const p = [], c = [], ix = [];
    for (const l of L) { const M = Math.round(l.n / cut), b0 = p.length / 3, H = (x, z, t) => { const w = ridged(x * l.fine + l.seed, z * l.fine, 5), big = 0.62 + 0.5 * noise2(x * l.fine * 0.33 + l.seed, z * l.fine * 0.33 + 3); const o = l.dip ? 1 - smooth(l.dip[1], l.dip[1] * 0.45, Math.abs(wrapAngle(Math.atan2(z - cz, x - cx) - l.dip[0]))) : 1; return Math.pow(t, 0.9) * clamp(w * 1.25, 0, 1.2) * big * o; };
      for (let i = 0; i <= M; i++) for (let k = 0; k <= K; k++) { const a = ((q + i / M) / cut) * Math.PI * 2, t = k / K, r = l.r + l.deep * t, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * (l.oval || 1), h = H(x, z, t), y = l.base + (l.top - l.base) * h; p.push(x, y, z); { const w = (q * M + i) % N, el = (y - eye) / r; if (l.n === N) crest[w] = Math.max(crest[w], el); if (l.snow && h > l.snow && l.n === N) white[w] = Math.min(white[w], el); } const e = l.deep / K, st = Math.abs(H(x + e, z, t) - h) + Math.abs(H(x, z + e, t) - h); c.push(...l.paint(h, (st * (l.top - l.base)) / e, noise2(x * 0.006, z * 0.006))); }
      for (let i = 0; i < M; i++) for (let k = 0; k < K; k++) { const a = b0 + i * (K + 1) + k, b = a + K + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } }
    const m = new THREE.Mesh(geo(p, null, c, ix), mat); m.matrixAutoUpdate = false; m.receiveShadow = false; g.add(m); }
  return { crest, white, n: N };
}

// ---- a sea of cloud below the mountain road --------------------------------
export class Clouds {
  constructor(g, cx, cz) {
    const NX = 60, NZ = 52, p = [], ix = [], warp = (u) => Math.sign(u) * (Math.abs(u) * 1500 + Math.pow(Math.abs(u), 3.4) * 5600), top = (x, z) => 30 * Math.abs(noise2(x / 270, z / 270 + 9)) + 13 * Math.abs(noise2(x / 118 + 5, z / 118)) - 11;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = cx + warp((i / NX) * 2 - 1), z = cz + warp((j / NZ) * 2 - 1); p.push(x, top(x, z), z); } for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    this.m = new THREE.Mesh(geo(p, null, null, ix), new THREE.ShaderMaterial({ uniforms: U, toneMapped: false, vertexShader: 'varying vec3 vP, vN; void main(){ vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `${COMMON} varying vec3 vP, vN; float puffs(vec2 q, float k){ return (1. - texture2D(uNoise, q * .00125 + vec2(uTime * .0006, 0.)).b) * .62 + texture2D(uNoise, q * .0031 + vec2(uTime * .0009, .4)).r * .38 + (texture2D(uNoise, mat2(.8, .6, -.6, .8) * q * .0067 - vec2(uTime * .0012, 0.)).b - .5) * -.20 * k; }
        void main(){ vec2 q = vP.xz; float D = distance(vP, cameraPosition), e = 16. + D * .016, k = 1. / (1. + D * .0035), h = puffs(q, k); vec3 v = (vP - cameraPosition) / D, n = normalize(vN * vec3(1.6, 1., 1.6) + vec3(puffs(q + vec2(e, 0.), k) - h, 0., puffs(q + vec2(0., e), k) - h) * -2.3 * (.35 + .65 * k));
        float l = clamp(dot(n, normalize(uSunDir + vec3(0., .22, 0.))) * .60 + .40, 0., 1.), dp = smoothstep(.28, .82, h) * .6 + .4 * smoothstep(-8., 18., vP.y - uMist.x), g = pow(max(dot(normalize(vec3(v.x, 0., v.z)), normalize(vec3(uSunDir.x, 0., uSunDir.z))), 0.), 14.);
        vec3 c = uCloudTop * (.36 + .34 * dp + .66 * l * l) * mix(vec3(.86, .95, 1.10), vec3(1.04, 1., .95), l) + uCloudTop * g * (.15 + .75 * l * dp); gl_FragColor = vec4(mix(c, fogColor(v), 1. - exp(-D * D / (D + 900.) * .00034)), 1.); }` }));
    this.m.frustumCulled = false; this.m.matrixAutoUpdate = false; this.m.renderOrder = 5; g.add(this.m); this.y = -1e4; U.uCloudTop.value.setRGB(0.235, 0.295, 0.390);
  }
  set(y, on) { this.y = y; this.m.visible = on; U.uMist.value.set(on ? y : -1e4, on ? 1 : 0, 0); lid.y = on ? y - 12 : -1e9; if (on) { this.m.position.y = y; this.m.updateMatrix(); this.m.updateMatrixWorld(true); } }
}

// ---- far woods: whole trees painted on crossed cards -------------------------
function sheet() { // left: one spruce; middle: a stand of them; right: ferns for the roadside
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), R = rng(77); g.lineCap = 'round';
  const spruce = (cx, y0, h, dim) => { const u = h / 10.6; g.strokeStyle = `rgb(${46 * dim | 0},${36 * dim | 0},${26 * dim | 0})`; g.lineWidth = u * 0.36; g.beginPath(); g.moveTo(cx, y0); g.lineTo(cx, y0 - h * 0.93); g.stroke();
    for (let k = 0; k < 15; k++) { const t = k / 14, y = y0 - (1.3 + t * 8.5) * u, len = lerp(3.0, 0.42, Math.pow(t, 0.85)) * u; for (let b = 0; b < 11; b++) { const a = -1 + (2 * b) / 10 + (R() - 0.5) * 0.12, ex = a * len, dr = (0.16 + 0.24 * (1 - t)) * len * (0.5 + 0.5 * Math.abs(a)), n = 13; for (let i = 0; i < n; i++) { const e = (i + 0.6) / n, x = cx + ex * e, yy = y + dr * e * e + (R() - 0.5) * u * 0.1, s = (0.72 + 0.42 * t) * dim * (0.6 + R() * 0.72) * (0.55 + 0.5 * e); g.strokeStyle = `rgb(${36 * s | 0},${64 * s | 0},${36 * s | 0})`; g.lineWidth = u * 0.13; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + (Math.sign(a) || 1) * u * (0.10 + 0.16 * R()), yy + u * (0.16 + 0.26 * R())); g.stroke(); } } }
    g.strokeStyle = `rgb(${40 * dim | 0},${70 * dim | 0},${40 * dim | 0})`; g.lineWidth = u * 0.16; g.beginPath(); g.moveTo(cx, y0 - h * 0.9); g.lineTo(cx, y0 - h * 0.995); g.stroke(); };
  spruce(150, 508, 500, 1); g.save(); g.beginPath(); g.rect(304, 0, 452, 512); g.clip(); for (const [x, y, h, d] of [[395, 470, 380, 0.62], [560, 474, 440, 0.66], [668, 470, 350, 0.62], [470, 492, 455, 0.85], [622, 494, 400, 0.85], [364, 508, 300, 1], [540, 510, 330, 1], [702, 508, 290, 1]]) spruce(x, y, h, d); g.restore();
  for (let i = 0; i < 46; i++) { const a = -1.25 + 2.5 * R(), l = 120 + R() * 118, x0 = 890 + a * 26, s = 0.55 + R() * 0.75, tx = x0 + Math.sin(a) * l * 0.62, ty = 508 - Math.cos(a) * l; g.strokeStyle = `rgb(${48 * s | 0},${70 * s | 0},${30 * s | 0})`; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, 510); g.quadraticCurveTo(x0 + Math.sin(a) * l * 0.2, 510 - l * 0.8, tx, ty + l * 0.12); g.stroke(); }
  { // one bough, root on the left: ragged tufts with gaps between them
    const X = 766, Y = 124, L = 240, tuft = (x, y, a, l, s) => { for (let i = 0; i < 7; i++) { const q = a + (R() - 0.5) * 1.5, m = l * (0.55 + R() * 0.5), e = s * (0.75 + R() * 0.55); g.strokeStyle = `rgb(${36 * e | 0},${66 * e | 0},${36 * e | 0})`; g.lineWidth = 5.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * m, y + Math.sin(q) * m); g.stroke(); } };
    g.strokeStyle = '#2e2418'; g.lineWidth = 7; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + L * 0.94, Y); g.stroke();
    for (let i = 0; i < 9; i++) { const t = (i + 0.6) / 9; for (const sd of [-1, 1]) { const a = sd * (1.0 - 0.35 * t), l = (1 - t * 0.72) * 112 * (0.8 + R() * 0.35), x = X + t * L * 0.93, n = Math.max(2, Math.round(l / 22)); g.strokeStyle = '#2b2a18'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(x, Y); g.lineTo(x + Math.cos(a) * l * 0.8, Y + Math.sin(a) * l * 0.8); g.stroke(); for (let k = 1; k <= n; k++) { const q = k / n; tuft(x + Math.cos(a) * l * q * 0.86, Y + Math.sin(a) * l * q * 0.86, a * 0.8, 21, 0.62 + 0.5 * q * (0.6 + 0.4 * t)); } } } tuft(X + L * 0.93, Y, 0, 20, 1.1); }
  const d = g.getImageData(0, 0, 1024, 512), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { const f = (i / 4) % 1024 > 758; p[i] = f ? 36 : 25; p[i + 1] = f ? 52 : 44; p[i + 2] = f ? 22 : 25; }
  const t = new THREE.DataTexture(new Uint8Array(p.buffer.slice(0)), 1024, 512, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const cards = (w, y0, y1, u0, u1, v0 = 0, lean = 0, N = 2) => { const p = [], n = [], c = [], ix = []; for (let q = 0; q < N; q++) { const ax = Math.cos((q * Math.PI) / N), az = Math.sin((q * Math.PI) / N); const b = p.length / 3; for (const [s, y] of [[-1, y0], [1, y0], [1, y1], [-1, y1]]) { p.push(ax * s * w, y, az * s * w); n.push(ax * s * 0.62, 0.72 + lean, az * s * 0.62); c.push(s < 0 ? u0 : u1, y === y0 ? 1 : v0, y === y0 ? 0.5 : 0.74); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } return geo(p, n, c, ix); };
// The spruce beside the road: a trunk and whorls of ragged boughs, two bent cards each.
function spruce(seed) {
  const Q = rng(seed), p = [], n = [], c = [], ix = [], add = (P, uv, tint, N) => { const b = p.length / 3; P.forEach((r, i) => r.forEach((q, k) => { p.push(...q); const m = N(q), l = Math.hypot(...m) || 1; n.push(m[0] / l, m[1] / l, m[2] / l); c.push(...uv(i / (P.length - 1), k / (r.length - 1)), tint(i / (P.length - 1))); })); const w = P[0].length; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < w - 1; k++) { const a = b + i * w + k; ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } };
  const ring = (y, r) => [0, 1, 2, 3, 4, 0].map((k) => [Math.cos(k * 1.2566) * r, y, Math.sin(k * 1.2566) * r]); add([ring(-1, 0.27), ring(4, 0.18), ring(10.2, 0.03)], () => [0.7486, 0.2422], () => 0.62, (q) => [q[0], 0.1, q[2]]);
  let a = Q() * 6; for (let k = 0; k < 12; k++) { const t = k / 11, y = 1.25 + t * 8.5, L = lerp(3.15, 0.55, Math.pow(t, 0.82)), m = k < 5 ? 5 : 4; for (let i = 0; i < m; i++) { a += 6.283 / m + (Q() - 0.5) * 0.55; const ca = Math.cos(a), sa = Math.sin(a), l = L * (0.8 + Q() * 0.4), w = l * 0.47, dr = (0.30 + 0.14 * (1 - t)) * l, up = t > 0.75 ? 0.45 * l : 0.05 * l, tw = (Q() - 0.5) * 0.7, row = (u) => [-1, 1].map((v) => { const r = 0.04 + u * l, h = y + up * u - dr * u * u + v * tw * u * w * 0.5; return [ca * r - sa * w * v, h, sa * r + ca * w * v]; }); add([row(0), row(0.52), row(1)], (u, v) => [0.7476 + u * 0.2514, v * 0.484], (u) => (0.52 + 0.62 * u) * (0.80 + 0.34 * t), (q) => [q[0] * 0.8, 1.05 + (q[1] - y) * 0.5, q[2] * 0.8]); } a += 0.45; }
  for (const r of [0, 1.57]) add([0, 1].map((e) => [-1, 1].map((v) => [Math.cos(r) * v * 0.5 * (1 - 0.3 * e), 9.0 + e * 1.75, Math.sin(r) * v * 0.5 * (1 - 0.3 * e)])), (u, v) => [0.7476 + u * 0.2514, v * 0.484], () => 1.12, (q) => [q[0], 0.9, q[2]]); return geo(p, n, c, ix);
}
export function woods() {
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'woods', uniforms: { tWood: { value: sheet() } }, mask: 1, vPars: 'varying float vTn;', vMain: 'vTn = fract(dot(instanceMatrix[3].xz, vec2(.137, .271)));', fPars: 'uniform sampler2D tWood; varying float vTn;',
    color: 'vec2 lv = vColor.rg; vec4 t = texture2D(tWood, lv); vec2 px = fwidth(lv) * vec2(1024., 512.); if (t.a * (1. + max(0., log2(max(px.x, px.y))) * .34) < .42) discard; diffuseColor.rgb = t.rgb * vColor.b * mix(vec3(.72, .80, .72), vec3(1.10, 1.06, .80), vTn);',
    surf: 'roughnessFactor = .78; metalnessFactor = 0.;', normal: 'normal = normalize(vNormal);', emis: 'vec3 vv = normalize(vW - cameraPosition); totalEmissiveRadiance += diffuseColor.rgb * uSunCol * pow(max(dot(vv, uSunDir), 0.), 4.) * .16;' });
  return { mat, near: [spruce(5), spruce(31)], mid: cards(3.12, -0.05, 10.65, 0, 0.293, 0, 0, 3), one: cards(3.12, -0.05, 10.65, 0, 0.293), stand: cards(8.4, -0.8, 12.6, 0.297, 0.738), fern: cards(0.85, -0.12, 1.15, 0.742, 0.998, 0.5, 0.4) };
}

// ---- pillars of rock standing in the cloud, pines on their heads -------------
// L: [x, z, foot, top, radius, turn]
export function spires(g, L, F, seed = 8) {
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }), { key: 'crag', surf: 'roughnessFactor = .94; metalnessFactor = 0.;',
    color: 'vec3 fn = normalize(cross(dFdx(vW), dFdy(vW))); float a1 = texture2D(uNoise, vec2((vW.x + vW.z) * .017, vW.y * .0021)).r, a2 = texture2D(uNoise, vec2((vW.x - vW.z) * .061, vW.y * .013)).g, a3 = texture2D(uNoise, vec2(vW.y * .021, .3)).r; diffuseColor.rgb *= .45 + .62 * a1 + .42 * a2 + .28 * (a3 - .5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.016, .030, .015) * (.6 + a2), smoothstep(.42, .72, abs(fn.y) + (a1 - .5) * .5));' }), R = rng(seed), top = [];
  const shape = (n) => { // split into upright columns that end at different heights, with a few ledges
    const p = [], c = [], ix = [], K = 11, q = rng(n), lean = [(q() - 0.5) * 0.4, (q() - 0.5) * 0.4], B = Array.from({ length: K }, () => 0.72 + 0.5 * q()), E = Array.from({ length: K }, () => 0.80 + 0.2 * q()), T = [[0, 1.42], [0.18, 1.26], [0.36, 1.16], [0.39, 1.02], [0.58, 0.96], [0.70, 0.90], [0.725, 0.76], [0.88, 0.70], [0.985, 0.62], [1, 0.40]], M = T.length - 1;
    for (let j = 0; j <= M; j++) for (let k = 0; k < K; k++) { const [t, w] = T[j], a = ((k + 0.32 * (B[k] - 1)) / K) * 6.283, r = w * B[k] * (0.965 + 0.07 * q()), e = lerp(1, E[k], smooth(0.3, 1, t)); p.push(Math.cos(a) * r + lean[0] * t, t * e, Math.sin(a) * r + lean[1] * t); const l = 0.8 + 0.4 * q(); c.push(0.118 * l, 0.122 * l, 0.132 * l); }
    for (let j = 0; j < M; j++) for (let k = 0; k < K; k++) { const a = j * K + k, b = j * K + ((k + 1) % K); ix.push(a, a + K, b, b, a + K, b + K); } const e = p.length / 3; p.push(lean[0], 0.95, lean[1]); c.push(0.1, 0.11, 0.1); for (let k = 0; k < K; k++) ix.push(M * K + k, e, M * K + ((k + 1) % K)); const o = geo(p, null, c, ix); o.userData = { lean }; return o; };
  [shape(3), shape(14)].forEach((s, h) => { const l = L.filter((q, i) => i % 2 === h), m = inst(s, mat, l.length, g, { most: 2400, reflect: -1e9 }); l.forEach(([x, z, y0, y1, r, a], i) => { place(m, i, x, y0, z, a, [r, y1 - y0, r]); const [lx, lz] = s.userData.lean, tx = x + (lx * Math.cos(a) + lz * Math.sin(a)) * r, tz = z + (lz * Math.cos(a) - lx * Math.sin(a)) * r; for (let k = 0; k < 2 + (r > 22 ? 2 : 0); k++) top.push([tx + (R() - 0.5) * r * 0.5, y1 - (y1 - y0) * 0.055 - 0.5 - R() * 1.5, tz + (R() - 0.5) * r * 0.5, R() * 3, 0.8 + R() * 0.5]); }); });
  const t = inst(F.stand, F.mat, top.length, g, { most: 480, reflect: -1e9, under: 13 }); top.forEach((q, i) => place(t, i, ...q));
}

// ---- what people built in the mist ----------------------------------------------
// Fog bells: a stone tower with a slow amber light. L: [x, y, z, turn, size]
export function towers(g, um, L) {
  const b = new Builder().mat('#8b8d8c', 0.9, 0, 0, 5).box(0, -7, 0, 7.4, 26, 7.4, 0.74).mat('#6d7070', 0.85).box(0, 6.4, 0, 6.6, 0.8, 6.6).mat('#3c3128', 0.8); for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(x * 2.35, 8.7, z * 2.35, 0.5, 4.2, 0.5); b.mat('#ffb45a', 0.4, 0, 26, 2).lathe([[0, 7.6], [1.15, 7.9], [1.5, 9], [1.1, 10.1], [0, 10.4]], 8).mat('#2b3436', 0.7, 0.3).box(0, 11.1, 0, 7, 0.7, 7).box(0, 12.6, 0, 6.6, 2.5, 6.6, 0.12); b.mat('#8b8d8c', 0.9, 0, 0, 5); const m = inst(b.build(), um, L.length, g, { most: 1e9, reflect: -1e9 }); L.forEach((q, i) => place(m, i, ...q));
}
// A railway high above the finish. at(l, h): point l metres along it, h metres above the rails; ground(l): how deep a pier has to go; stretches from a to b.
export class Viaduct {
  constructor(g, um, at, ground, a, b, dir) {
    const B = new Builder(), W = 3.3, SP = 34, n0 = Math.ceil((a - 17) / SP), n1 = Math.floor((b - 17) / SP), side = (l, h, s) => at(l, h, s * W); // dir: heading of the track, for the train
    const stone = (S) => { B.mat('#b9a98f', 0.9, 0, 1, 10); B.S = S; };
    for (let k = n0; k <= n1; k++) { const l = 17 + k * SP, y = ground(l), top = -12.5; for (const s of [-1, 1]) { stone(0); const q = [side(l - 3.6, y, s * 1.35), side(l + 3.6, y, s * 1.35), side(l + 2.5, top, s), side(l - 2.5, top, s)]; const c = s > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2]; B.quad(q[c[0]], q[c[1]], q[c[2]], q[c[3]]); } for (const e of [-1, 1]) { const q = [side(l + e * 3.6, y, 1.35), side(l + e * 3.6, y, -1.35), side(l + e * 2.5, top, -1), side(l + e * 2.5, top, 1)]; const c = e > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2]; stone(8); B.quad(q[c[0]], q[c[1]], q[c[2]], q[c[3]]); } }
    for (let k = n0; k < n1; k++) { const l0 = 17 + k * SP + 2.5, l1 = 17 + (k + 1) * SP - 2.5, m = (l0 + l1) / 2, r = (l1 - l0) / 2, N = 8, P = Array.from({ length: N + 1 }, (_, i) => { const t = Math.PI * (1 - i / N); return [m + Math.cos(t) * r, -12.5 + Math.sin(t) * 10.4]; });
      for (let i = 0; i < N; i++) { const [x0, y0] = P[i], [x1, y1] = P[i + 1]; stone(16 - (y0 + 12.5) * 0.4); for (const s of [-1, 1]) { const q = [side(x0, y0, s), side(x1, y1, s), side(x1, -0.9, s), side(x0, -0.9, s)]; s > 0 ? B.quad(...q) : B.quad(q[1], q[0], q[3], q[2]); } stone(10); B.quad(side(x0, y0, -1), side(x1, y1, -1), side(x1, y1, 1), side(x0, y0, 1)); } }
    for (let l = a; l < b - 1; l += SP) { const e = Math.min(l + SP, b); for (const s of [-1, 1]) { B.mat('#7f7a70', 0.85); const o = s * 1.12, q = [side(l, -0.9, o), side(e, -0.9, o), side(e, 1.1, o), side(l, 1.1, o)]; s > 0 ? B.quad(...q) : B.quad(q[1], q[0], q[3], q[2]); const t = [side(l, 1.1, o), side(e, 1.1, o), side(e, 1.1, s * 0.94), side(l, 1.1, s * 0.94)]; s > 0 ? B.quad(...t) : B.quad(t[1], t[0], t[3], t[2]); for (let k = 8.5; k < SP; k += 17) if (l + k < b) { const p = side(l + k, 1.7, o); B.S = l + k; B.mat('#ffd08a', 0.4, 0, 30, 1).box(p[0], p[1], p[2], 0.7, 0.8, 0.7); } } }
    g.add(B.mesh(um)); const T = new Builder(); for (let k = 0; k < 6; k++) { const x = -k * 18.2; T.S = k * 5; T.mat(k ? '#7d2f28' : '#33363a', 0.45, 0.3).box(x, 0.75, 0, 17.4, 0.9, 2.9).mat('#e9d9b4', 0.4, 0.1, 0).box(x, 3.35, 0, 17.4, 0.5, 2.9).mat('#26292c', 0.6, 0.3).box(x, 3.75, 0, 16.6, 0.4, 2.3); T.mat('#ffcf86', 0.35, 0, 9, 9).box(x, 2.15, 0, 17.2, 1.95, 2.8); } T.mat('#fff0cf', 0.3, 0, 60, 0).box(8.9, 1.7, 0, 0.3, 0.7, 1.7);
    this.t = T.mesh(um); this.t.matrixAutoUpdate = false; g.add(this.t); Object.assign(this, { at, a, b, dir, l: 0 }); this.move(6);
  }
  move(t) { const L = this.b - this.a + 230, u = (t * 27) % (L + 190), p = this.at(this.a - 20 + Math.min(u, L), 0.2, 0); this.t.matrix.makeRotationY(this.dir).setPosition(p[0], p[1], p[2]); this.t.updateMatrixWorld(true); }
}
// A village: small houses with lit windows. L: [x, y, z, turn, size]
export function village(g, um, L) {
  const b = new Builder().mat('#6e6458', 0.9, 0, 0, 5).box(0, -1.6, 0, 9.4, 4, 7).mat('#b9ab92', 0.9).box(0, 2.4, 0, 9, 4, 6.6).mat('#3d3a3f', 0.75, 0.1); const e = [5.3, 4.2], y0 = 4.1, y1 = 7.6; b.quad([-e[0], y0, e[1]], [e[0], y0, e[1]], [e[0], y1, 0], [-e[0], y1, 0]); b.quad([e[0], y0, -e[1]], [-e[0], y0, -e[1]], [-e[0], y1, 0], [e[0], y1, 0]); b.mat('#a5977f', 0.9).tri([4.5, y0, -3.3], [4.5, y1 - 0.2, 0], [4.5, y0, 3.3]).tri([-4.5, y0, 3.3], [-4.5, y1 - 0.2, 0], [-4.5, y0, -3.3]).mat('#544a42', 0.9, 0, 0, 5).box(2.6, 7.6, -1.2, 1, 2.6, 1);
  b.mat('#ffbf62', 0.4, 0, 7, 7); for (const s of [-1, 1]) for (const x of [-2.7, 0, 2.7]) { if (s > 0 && !x) continue; b.quad([x - 0.62 * s, 1.8, s * 3.34], [x + 0.62 * s, 1.8, s * 3.34], [x + 0.62 * s, 3.3, s * 3.34], [x - 0.62 * s, 3.3, s * 3.34]); } for (const s of [-1, 1]) b.quad([s * 4.54, 1.8, s * 0.7], [s * 4.54, 1.8, -s * 0.7], [s * 4.54, 3.3, -s * 0.7], [s * 4.54, 3.3, s * 0.7]);
  const m = inst(b.build(), um, L.length, g, { most: 1e9, reflect: -1e9, under: 9 }); L.forEach((q, i) => place(m, i, ...q));
}

// ---- things that move by themselves ----------------------------------------------
// One material for all of them; aS says how: -1 turns like a rotor about a hub 85 m up, -2 floats, -3 flutters like a flag, -4 beats wings, -5 rides on the water, -6 burns
let stirred = null; export const stir = () => (stirred ||= uber({ key: 'stir', '+vMain': `if (vS < -.5) { float ph = fract(-vS * 7.3) * 6.283;
    #ifdef USE_INSTANCING
      ph += instanceMatrix[3].x * .013 + instanceMatrix[3].z * .021;
    #endif
    if (vS > -1.5) { float a = uTime * 1.25 + ph; vec2 q = transformed.xy - vec2(0., 85.); transformed.xy = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) + vec2(0., 85.); }
    else if (vS > -2.5) transformed += vec3(sin(uTime * .11 + ph) * 9., sin(uTime * .23 + ph * 2.) * 3.5, cos(uTime * .09 + ph) * 9.);
    else if (vS > -3.5) { float r = max(position.x, 0.); transformed.z += sin(uTime * 6.5 - r * 2.1 + ph) * .16 * r; transformed.y -= r * r * .035; }
    else if (vS < -5.5) { transformed.y *= 1. + .22 * sin(uTime * 13.) + .13 * sin(uTime * 29. + ph); transformed.x += sin(uTime * 9. - position.y * .5) * position.y * .10 + position.y * .28; }
    else if (vS < -4.5) { float a = sin(uTime * .9 + ph) * .045; transformed.xy = vec2(transformed.x - transformed.y * a, transformed.y + transformed.x * a + sin(uTime * 1.1 + ph * 2.) * .25); }
    else { float w = uTime * .35 + ph, f = sin(uTime * 8.5 + ph * 3.); transformed.y += abs(position.x) * f * .55; float yw = w; transformed = vec3(transformed.x * cos(yw) - transformed.z * sin(yw), transformed.y, transformed.x * sin(yw) + transformed.z * cos(yw)); transformed += vec3(cos(w) * 46., sin(w * 2.3) * 5., sin(w) * 46.); } }` }));
export function turbines(g, L) { // L: [x, y, z, turn, size]
  const b = new Builder().mat('#e4e8ea', 0.5, 0.1).tube([[0, -3, 0], [0, 40, 0], [0, 83, 0]], (t) => 2.4 - 1.25 * t, 7, false).box(0, 85, -2, 3.2, 3.4, 9.5, 0.86); b.S = -1; b.box(0, 85, 3.2, 2.6, 2.6, 2.2, 0.7); for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.283, c = Math.cos(a), s = Math.sin(a), p = (r, w, z) => [c * r - s * w, 85 + s * r + c * w, z]; for (const [r0, r1, w0, w1, col] of [[1, 33, 2.3, 1.1, '#e4e8ea'], [33, 42, 1.1, 0.5, '#c8402c']]) { b.mat(col, 0.5, 0.1).quad(p(r0, -w0 * 0.3, 3.6), p(r1, -w1 * 0.3, 3.9), p(r1, w1 * 0.7, 3.5), p(r0, w0 * 0.7, 3.1)).quad(p(r1, -w1 * 0.3, 3.9), p(r0, -w0 * 0.3, 3.6), p(r0, w0 * 0.7, 3.1), p(r1, w1 * 0.7, 3.5)); } }
  const m = inst(b.build(), stir(), L.length, g, { most: 1e9, reflect: -1e9 }); L.forEach((q, i) => place(m, i, ...q));
}
export function balloons(g, L) { // L: [x, y, z, size, colours]
  const b = new Builder(), prof = [[1.5, 0], [4.4, 3.6], [7.6, 8], [9.3, 12.4], [8.9, 16.4], [6.2, 19.7], [0.2, 21.6]], K = 12; L.forEach(([x, y, z, s, cols], n) => { b.S = -2 - (n / L.length - 0.5) * 0.8; for (let k = 0; k < K; k++) { b.mat(cols[k % cols.length], 0.62, 0, 0.10, 0); b.loft(prof.map(([r, h], j) => [0, 1].map((e) => { const a = ((k + e) / K) * 6.283; return [x + Math.cos(a) * r * s, y + h * s, z + Math.sin(a) * r * s]; })), { closed: false, flip: true }); } b.mat('#6b4a2c', 0.9).box(x, y - 5.2 * s, z, 2 * s, 1.7 * s, 2 * s, 1.1).mat('#33302c', 0.9); for (const q of [-0.8, 0.8]) b.beam([x + q * s, y - 4.4 * s, z], [x + q * 1.6 * s, y + 0.2 * s, z], 0.14 * s); });
  const m = b.mesh(stir()); m.frustumCulled = false; g.add(m);
}
export function flags(g, L, tall = 9) { // L: [x, y, z, turn, size, colour index]
  const cols = ['#e2432f', '#f3f1ea', '#1a9c93', '#f0a01e']; cols.forEach((col, h) => { const l = L.filter((q, i) => (q[5] ?? i) % 4 === h); if (!l.length) return; const b = new Builder().mat('#d7dbdc', 0.4, 0.6).box(-0.06, tall / 2, 0, 0.12, tall, 0.12); b.S = -3; b.mat(col, 0.8); for (const e of [1, -1]) for (let i = 0; i < 5; i++) { const x0 = i * 0.52, x1 = x0 + 0.52, q = [[x0, tall - 1.75, 0], [x1, tall - 1.75, 0], [x1, tall - 0.15, 0], [x0, tall - 0.15, 0]]; e > 0 ? b.quad(...q) : b.quad(q[1], q[0], q[3], q[2]); } const m = inst(b.build(), stir(), l.length, g, { most: 1e9, reflect: -1e9, cut: 700 }); l.forEach((q, i) => place(m, i, ...q.slice(0, 5))); });
}
export function birds(g, L, col = '#eef0ee') { // L: [x, y, z, turn, size]
  const b = new Builder().mat(col, 0.8); for (const [e, S] of [[-1, -4], [1, -4]]) { b.S = S; const q = [[0, 0, -0.16], [e * 0.55, 0, -0.20], [e * 1.05, 0, 0.02], [e * 0.5, 0, 0.12], [0, 0, 0.18]]; for (let k = 1; k < 4; k++) { b.tri(q[0], q[k], q[k + 1]); b.tri(q[0], q[k + 1], q[k]); } } b.S = -4; b.box(0, -0.02, 0, 0.16, 0.14, 0.72, 0.6);
  const m = inst(b.build(), stir(), L.length, g, { most: 1e9, reflect: -1e9 }); L.forEach((q, i) => place(m, i, ...q));
}

// 霧鳴嶺: the mountain road. A forest slope shaped around the route, guard rails, bend signs, lamps where it is tight, and four gantries.
import * as THREE from 'three';
import { pathP, STEP } from './track.js';
import { fbm, noise2, ridged, smooth, lerp, clamp, rng } from './util.js';
import { Builder } from './geo.js';
import { U } from './gfx.js';
import { roadMaterial, ribbon, extrude } from './road.js';
import { place, inst, glowMat, FONT } from './world.js';
import { levels } from './cull.js';
import { ridges, Clouds, woods, spires, towers, Viaduct, village } from './far.js';

const P = pathP, X0 = 5320, Z0 = -540, CELL = 5, N = 32, NX = 15 * N, NZ = 11 * N, W = NX + 1, H = new Float32Array(W * (NZ + 1));
export const LAMP = 22; // metres between lamps, which stand only where the road is wide enough for a tight bend
const lit = (s) => P.sample(P.hw, s) > (s > P.cuts[1] + 90 && s < P.cuts[1] + 1140 ? 8.2 : 7.3); // the ladder of hairpins is wider between the bends too

export function groundP(x, z) { const f = clamp((x - X0) / CELL, 0, NX - 0.001), g = clamp((z - Z0) / CELL, 0, NZ - 0.001), i = f | 0, j = g | 0, u = f - i, v = g - j; return lerp(lerp(H[j * W + i], H[j * W + i + 1], u), lerp(H[(j + 1) * W + i], H[(j + 1) * W + i + 1], u), v); }

const VIL = [0, 0]; // a shelf of level ground for the village by the finish
function outer() { // 1 outside the loop the road makes round the mountain, 0 inside, soft in between
  const M = new Float32Array(W * (NZ + 1)), K = 12, Q = []; for (let i = 0; i < P.n; i += 6) Q.push([P.x[i], P.z[i]]); for (let j = 0; j <= NZ; j++) { const z = Z0 + j * CELL, X = []; Q.forEach((a, k) => { const b = Q[(k + 1) % Q.length]; if (a[1] > z !== b[1] > z) X.push(a[0] + ((z - a[1]) * (b[0] - a[0])) / (b[1] - a[1])); }); X.sort((a, b) => a - b); let n = 0; for (let i = 0; i <= NX; i++) { while (n < X.length && X[n] < X0 + i * CELL) n++; M[j * W + i] = n & 1 ? 0 : 1; } }
  const blur = (n, m, dn, dm) => { const L = new Float32Array(n); for (let q = 0; q < m; q++) { let s = 0; for (let i = -K; i <= K; i++) s += M[q * dm + clamp(i, 0, n - 1) * dn]; for (let i = 0; i < n; i++) { L[i] = s / (2 * K + 1); s += M[q * dm + Math.min(n - 1, i + K + 1) * dn] - M[q * dm + Math.max(0, i - K) * dn]; } for (let i = 0; i < n; i++) M[q * dm + i * dn] = L[i]; } }; blur(W, NZ + 1, 1, W); blur(NZ + 1, W, W, 1); return M;
}

function shape() { // the slope follows the road's own heights, so no two legs of a hairpin ever fight over the ground
  const far = []; for (let i = 0; i < P.n; i += 24) far.push([P.x[i], P.z[i], P.y[i]]); const near = new Map(), key = (x, z) => ((x / 24) | 0) * 4096 + (((z + 4096) / 24) | 0); for (let i = 0; i < P.n; i++) { const k = key(P.x[i], P.z[i]); (near.get(k) || near.set(k, []).get(k)).push(i); }
  const w2 = NX / 2 + 1, A = new Float32Array(w2 * (NZ / 2 + 1)), D = new Float32Array(A.length); // the broad lie of the land, worked out at every other point and filled in between
  for (let j = 0, q = 0; j <= NZ; j += 2) for (let i = 0; i <= NX; i += 2, q++) { const x = X0 + i * CELL, z = Z0 + j * CELL; let a = 0, w = 0, m = 1e12; for (const [px, pz, py] of far) { const d = (x - px) ** 2 + (z - pz) ** 2 + 90, k = 1 / (d * d); a += py * k; w += k; if (d < m) m = d; } A[q] = a / w; D[q] = Math.sqrt(m); }
  const fill = (F, i, j) => { const a = (j >> 1) * w2 + (i >> 1), u = i & 1, v = (j & 1) * w2; return (F[a] + F[a + u] + F[a + v] + F[a + u + v]) / 4; };
  const O = outer(), V = P.at(5790, 0, {}); VIL[0] = V.x - V.rx * 84; VIL[1] = V.z - V.rz * 84;
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = X0 + i * CELL, z = Z0 + j * CELL; let h = fill(A, i, j), b = 1e9, bi = -1; for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const l = near.get(key(x + u * 24, z + v * 24)); if (l) for (const k of l) { const d = (x - P.x[k]) ** 2 + (z - P.z[k]) ** 2; if (d < b) { b = d; bi = k; } } }
    const d = bi < 0 ? Math.max(48, fill(D, i, j)) : Math.sqrt(b), flat = smooth(215, 90, Math.hypot(x - VIL[0], z - VIL[1])), wild = smooth(14, 150, d) * (1 - 0.9 * flat), o = O[j * W + i] * (1 - flat), rim = Math.min(x - X0, X0 + NX * CELL - x, z - Z0, Z0 + NZ * CELL - z);
    h += smooth(12, 40, d) * (fbm(x * 0.02, z * 0.02, 3) * 7 - 2) + smooth(20, 60, d) * (ridged(x * 0.0052 + 7, z * 0.0052, 5) - 0.34) * (62 + 34 * o) * wild + noise2(x * 0.004, z * 0.004) * 10 * wild;
    h += (1 - o) * (1 - flat) * smooth(24, 170, d) * (26 + 30 * noise2(x * 0.0031 + 2, z * 0.0031)) - o * 235 * (1 - Math.exp(-Math.max(0, d - 19) / 135)) * (0.82 + 0.4 * noise2(x * 0.0044, z * 0.0044 + 11)); h = lerp(h, 10, smooth(210, 20, rim)); // a wall of mountain on the inner side; outside the ground drops away into the cloud, everywhere before it ends
    if (bi >= 0) { const side = Math.sign((x - P.x[bi]) * P.rx[bi] + (z - P.z[bi]) * P.rz[bi]), lim = P.hw[bi] + 3.2, ry = P.y[bi] + P.ry[bi] * side * Math.min(d, lim) - 0.55; h = lerp(h, ry, 1 - smooth(lim, lim + (h > ry ? 13 : 9), d)); }
    H[j * W + i] = h;
  }
}

function sparse(q) { // the same tile with only every q-th point inside, while its rim keeps them all: neighbours fit together whatever detail each of them shows
  const ix = [], v = (i, j) => j * (N + 1) + i;
  for (let j = 0; j < N; j += q) for (let i = 0; i < N; i += q) { const L = !i, R = i + q === N, T = !j, B = j + q === N; if (!(L || R || T || B)) { ((i + j) / q) & 1 ? ix.push(v(i, j), v(i, j + q), v(i + q, j), v(i + q, j), v(i, j + q), v(i + q, j + q)) : ix.push(v(i, j), v(i, j + q), v(i + q, j + q), v(i, j), v(i + q, j + q), v(i + q, j)); continue; }
    const r = [], c = v(i + q / 2, j + q / 2); for (let k = 0; k < q; k += L ? 1 : q) r.push(v(i, j + k)); for (let k = 0; k < q; k += B ? 1 : q) r.push(v(i + k, j + q)); for (let k = 0; k < q; k += R ? 1 : q) r.push(v(i + q, j + q - k)); for (let k = 0; k < q; k += T ? 1 : q) r.push(v(i + q - k, j)); r.forEach((a, k) => ix.push(c, a, r[(k + 1) % r.length])); }
  return new THREE.BufferAttribute(new Uint16Array(ix), 1);
}
function proud(q) { // tiles whose thinned ground would stand above the road
  const bad = new Set(), at = (i, j) => H[clamp(j, 0, NZ) * W + clamp(i, 0, NX)], C = CELL * q; for (let i = 0; i < P.n; i++) for (const e of [-1, -0.5, 0, 0.5, 1]) { const o = e * (P.hw[i] + 0.4), x = P.x[i] + P.rx[i] * o, z = P.z[i] + P.rz[i] * o, a = Math.floor((x - X0) / C), b = Math.floor((z - Z0) / C), u = (x - X0) / C - a, v = (z - Z0) / C - b; if (lerp(lerp(at(a * q, b * q), at((a + 1) * q, b * q), u), lerp(at(a * q, (b + 1) * q), at((a + 1) * q, (b + 1) * q), u), v) > P.y[i] + P.ry[i] * o - 0.12) bad.add(Math.floor((b * q) / N) * 1000 + Math.floor((a * q) / N)); }
  return bad;
}
function ground(g, mat) {
  const thin = [[190, 2], [430, 4]].map(([d, q]) => [d, sparse(q), proud(q)]), ix = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); } const index = new THREE.BufferAttribute(new Uint16Array(ix), 1);
  const at = (a, b) => H[clamp(b, 0, NZ) * W + clamp(a, 0, NX)];
  for (let cj = 0; cj < NZ / N; cj++) for (let ci = 0; ci < NX / N; ci++) {
    const p = new Float32Array((N + 1) ** 2 * 3), n = new Float32Array(p.length); let k = 0; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++, k += 3) { const a = ci * N + i, b = cj * N + j, x = at(a - 1, b) - at(a + 1, b), z = at(a, b - 1) - at(a, b + 1), l = Math.hypot(x, 2 * CELL, z); p[k] = X0 + a * CELL; p[k + 1] = at(a, b); p[k + 2] = Z0 + b * CELL; n[k] = x / l; n[k + 1] = (2 * CELL) / l; n[k + 2] = z / l; }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(n, 3)); q.setIndex(index); q.computeBoundingSphere(); const m = new THREE.Mesh(q, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 4; g.add(m); q.computeBoundingBox();
    levels(m, thin.filter((t) => !t[2].has(cj * 1000 + ci)).map(([d, index]) => { const f = new THREE.BufferGeometry(); f.setAttribute('position', q.attributes.position); f.setAttribute('normal', q.attributes.normal); f.setIndex(index); return [d, f]; }), 1);
  }
}

const RAIL = ['#9aa5a9', 0.38, 0.75, 0, 0], POST = ['#59646a', 0.5, 0.6], CURB = ['#5b6265', 0.8, 0, 0, 0];
const BEAM = [[0.36, 0.40], [0.29, 0.48, RAIL], [0.37, 0.58, RAIL], [0.29, 0.68, RAIL], [0.36, 0.77, RAIL], [0.44, 0.77, RAIL], [0.44, 0.40, RAIL]], FOOT = [[0.3, -0.1], [0.3, 0.16, CURB], [0.72, 0.16, CURB], [0.78, -0.7, CURB]];

function roadside(g, um) {
  for (let s0 = 0; s0 < P.len - 1; s0 += 170) { // the rail, its posts and their reflectors: white on the left, amber on the right
    const s1 = Math.min(s0 + 170, P.len - 0.5), b = new Builder(); for (const side of [-1, 1]) { extrude(b, P, s0, s1, side, FOOT, 0, 3.4); extrude(b, P, s0, s1, side, BEAM, 0, 3.4);
      for (let s = Math.ceil(s0 / 4) * 4; s < s1; s += 4) { const c = P.at(s, side * (P.sample(P.hw, s) + 0.52), {}); b.mat(...POST).box(c.x, c.y + 0.36, c.z, 0.13, 0.86, 0.13); if (s % 12 === 0) { b.S = s; b.mat(side < 0 ? '#dfeeff' : '#ff8a2a', 0.4, 0, lit(s) ? 9 : 5, 0).box(c.x - c.rx * side * 0.2, c.y + 0.87, c.z - c.rz * side * 0.2, 0.13, 0.11, 0.13); } } } const f = new Builder(); for (const side of [-1, 1]) { extrude(f, P, s0, s1, side, [[0.3, 0.05], [0.72, 0.12, CURB]], 0, 10); extrude(f, P, s0, s1, side, [[0.29, 0.40], [0.29, 0.77, RAIL], [0.44, 0.77, RAIL]], 0, 10); } g.add(levels(b.mesh(um), [[170, f.build()]], 1));
  }
  // lamps on the outside of the tight bends
  const L = []; for (let s = LAMP; s < P.len; s += LAMP) if (lit(s)) L.push(s); for (const s of [P.start, P.end]) for (let q = -2; q <= 2; q++) L.push(Math.round((s + q * LAMP) / LAMP) * LAMP);
  const lg = new Builder().mat('#2e373b', 0.45, 0.7).tube([[0, -1, 0], [0, 4, 0], [0, 6.4, 0], [0, 7.2, -0.5], [0, 7.4, -1.5], [0, 7.4, -2.4]], (t) => 0.12 - t * 0.05, 6); lg.box(0, 7.38, -2.7, 0.38, 0.15, 1.2).mat('#ffc88a', 0.4, 0, 34, 1).box(0, 7.28, -2.7, 0.3, 0.08, 1);
  const lm = inst(lg.build(), um, L.length, g, { most: 2400, under: 8 }); L.forEach((s, i) => { const c = P.at(s, 0, {}), sd = c.k > 0 ? -1 : 1, o = c.hw + 1.25; place(lm, i, c.x + c.rx * o * sd, c.y + c.ry * o * sd, c.z + c.rz * o * sd, Math.atan2(-c.tz, c.tx) + (sd > 0 ? 0 : Math.PI)); });
}

// arrows on the outside of every real bend
export function arrows(g, P, hide, gain = 4, least = () => 1 / 72) { // least: how sharp a bend must be to get them
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const q = cv.getContext('2d'); q.fillStyle = '#080a0a'; q.fillRect(0, 0, 256, 128); q.strokeStyle = '#ffb02e'; q.lineWidth = 25; for (const x of [34, 112, 190]) { q.beginPath(); q.moveTo(x - 16, 14); q.lineTo(x + 28, 64); q.lineTo(x - 16, 114); q.stroke(); } const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
  const C = []; for (let s = P.start + 60; s < P.end; s += 10) { const c = P.at(s, 0, {}); if (Math.abs(c.k) > least(s) && !hide(s, c)) { const sd = -Math.sign(c.k), o = P.at(s, sd * (c.hw + 1.5), {}); C.push([o.x, o.y + 1.75, o.z, Math.atan2(-c.tx - c.rx * sd * 0.75, -c.tz - c.rz * sd * 0.75), sd]); } }
  const pg = new THREE.PlaneGeometry(2.2, 1.1), uv = new Float32Array(C.length * 4), cm = new THREE.InstancedMesh(pg, glowMat(ct, gain), C.length); C.forEach((c, i) => { place(cm, i, c[0], c[1], c[2], c[3]); uv.set(c[4] < 0 ? [0, 0, 1, 1] : [1, 0, -1, 1], i * 4); }); pg.setAttribute('aUv', new THREE.InstancedBufferAttribute(uv, 4)); cm.frustumCulled = false; g.add(cm);
}

export function gantries(g, um, P, T) { // where the run and its parts begin and end
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 768; const q = cv.getContext('2d'); q.fillStyle = '#020506'; q.fillRect(0, 0, 1024, 768); q.textAlign = 'center'; q.textBaseline = 'middle'; T.forEach(([a, b, c], i) => { q.fillStyle = c; q.font = `900 100px ${FONT}`; q.fillText(a, 512, i * 192 + 74, 980); q.font = `700 44px ${FONT}`; q.globalAlpha = 0.85; q.fillText(b, 512, i * 192 + 156, 960); q.globalAlpha = 1; }); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const b = new Builder(), bg = new THREE.PlaneGeometry(1, 1), bm = new THREE.InstancedMesh(bg, glowMat(tex, 2.8), 4), bu = new Float32Array(16);
  [P.start, ...P.cuts, P.end].forEach((s, i) => { const c = P.at(s, 0, {}), pt = (l, h, o = 0) => [c.x + c.rx * l + c.tx * o, c.y + h, c.z + c.rz * l + c.tz * o], w = c.hw + 1.7; b.mat('#333d42', 0.45, 0.6); for (const k of [-1, 1]) for (const o of [-0.5, 0.5]) b.beam(pt(k * w, -2, o), pt(k * w, 8.4, o), 0.3); for (const h of [6.3, 8.4]) for (const o of [-0.5, 0.5]) b.beam(pt(-w, h, o), pt(w, h, o), 0.22); for (let k = -w; k < w - 1; k += 2) b.beam(pt(k, 6.3, 0.5), pt(k + 1, 8.4, 0.5), 0.12); b.beam(pt(-6.1, 7.4, -0.62), pt(6.1, 7.4, -0.62), 0.18, 2.5); place(bm, i, ...pt(0, 7.4, -0.78), Math.atan2(-c.tx, -c.tz), [11.8, 2.3, 1]); bu.set([0, 1 - (i + 1) / 4, 1, 0.25], i * 4); });
  bg.setAttribute('aUv', new THREE.InstancedBufferAttribute(bu, 4)); bm.frustumCulled = false; g.add(bm, b.mesh(um));
}

export function buildPass(scene, um, mat) {
  const g = new THREE.Group(); scene.add(g); shape(); ground(g, mat); const road = roadMaterial(2); for (let i = 0; i < P.n - 1; i += 110) { const m = new THREE.Mesh(ribbon(P, i, Math.min(i + 110, P.n - 1), (s, hw) => -hw - 0.35, (s, hw) => hw + 0.35), road); m.receiveShadow = true; g.add(levels(m, [], 1)); }
  roadside(g, um); arrows(g, P, (s, c) => P.tricks.some((t) => s > t - 10 && s < t + 62) && Math.abs(c.k) < 1 / 36); // a bend that tightens shows them only from where it does
  gantries(g, um, P, [['霧鳴嶺', '第一段　杉林', '#7ff3e4'], ['第二段　千迴', '連續彎　看遠一點', '#ffc26a'], ['第三段　落谷', '髮夾連環　煞車再甩尾', '#ff8a5a'], ['終點', '山腳　霧鳴橋', '#f1f5ef']]);
  const R = rng(97), T = []; for (let s = 4; s < P.len - 4; s += 2.1) for (const sd of [-1, 1]) { if (R() < 0.45) continue; const c = P.at(s, 0, {}), o = c.hw + 6 + Math.pow(R(), 1.8) * 85, open = c.y - groundP(c.x + c.rx * 46 * sd, c.z + c.rz * 46 * sd) > 14; if (open && R() < 0.72) continue; const x = c.x + c.rx * o * sd, z = c.z + c.rz * o * sd; if (Math.sqrt(P.project(x, z).dist2) < c.hw + 5.2) continue; const sl = Math.abs(groundP(x + 4, z) - groundP(x - 4, z)) + Math.abs(groundP(x, z + 4) - groundP(x, z - 4)); if (sl > 17) continue; T.push([x, groundP(x, z) - 0.4, z, 0.75 + R() * 0.95]); }
  const F = woods(); F.near.forEach((near, h) => { const L = T.filter((q, i) => i % 2 === h), m = inst(near, F.mat, L.length, g, { most: 13000, reflect: 150, under: 11, steps: [[38, F.mid], [130, F.one]] }); L.forEach((q, i) => place(m, i, q[0], q[1], q[2], R() * 6, q[3])); }); return { g, trees: T.length, ...view(g, um, F) };
}

function view(g, um, F) { // what lies beyond the road: woods on every slope, a sea of cloud, mountains on the horizon
  const R = rng(411), CX = X0 + (NX * CELL) / 2, CZ = Z0 + (NZ * CELL) / 2, route = []; for (let i = 0; i < P.n; i += 12) route.push([P.x[i], P.z[i]]); const off = (x, z) => { let d = 1e9; for (const q of route) d = Math.min(d, (q[0] - x) ** 2 + (q[1] - z) ** 2); return Math.sqrt(d); }, steep = (x, z, e = 5) => Math.hypot(groundP(x + e, z) - groundP(x - e, z), groundP(x, z + e) - groundP(x, z - e)) / (2 * e);
  const S = []; for (let n = 0; n < 15000 && S.length < 4600; n++) { const x = X0 + 14 + R() * (NX * CELL - 28), z = Z0 + 14 + R() * (NZ * CELL - 28), y = groundP(x, z), a = R(); if (fbm(x * 0.0055, z * 0.0055 + 7, 3) < -0.12 + (a - 0.5) * 0.3 || y > 455 + a * 110 || steep(x, z, 8) > 0.95 || off(x, z) < 92) continue; S.push([x, y, z, R() * 3.14, 0.62 + R() * 0.62]); }
  const sm = inst(F.stand, F.mat, S.length, g, { most: 1100, reflect: -1e9, under: 13 }); S.forEach((q, i) => place(sm, i, q[0], q[1] - 0.8, q[2], q[3], [q[4] * 1.15, q[4], q[4] * 1.15]));
  const G = []; for (let s = 6; s < P.len - 6; s += 2.6) for (const sd of [-1, 1]) { if (R() < 0.3) continue; const c = P.at(s, 0, {}), o = c.hw + 1.7 + Math.pow(R(), 1.6) * 9, x = c.x + c.rx * o * sd, z = c.z + c.rz * o * sd; if (Math.sqrt(P.project(x, z).dist2) < c.hw + 1.5) continue; G.push([x, groundP(x, z), z, R() * 3.14, 0.6 + R() * 0.75]); }
  const fm = inst(F.fern, F.mat, G.length, g, { most: 420, reflect: -1e9, cut: 120 }); G.forEach((q, i) => place(fm, i, ...q));
  const A = []; for (let n = 0; n < 5200 && A.length < 96; n++) { const x = X0 - 260 + R() * (NX * CELL + 520), z = Z0 - 260 + R() * (NZ * CELL + 520), a = R(), b = R(); let d = 1e9, y = 0; for (let i = 0; i < P.n; i += 12) { const q = (P.x[i] - x) ** 2 + (P.z[i] - z) ** 2; if (q < d) { d = q; y = P.y[i]; } } d = Math.sqrt(d); if (d < 125 || d > 620 || noise2(x * 0.0062 + 3, z * 0.0062) < 0.02) continue; if (x > X0 && x < X0 + NX * CELL && z > Z0 && z < Z0 + NZ * CELL && groundP(x, z) > y - 60) continue; const r = 15 + b * b * 30, t = y - 50 + a * a * 125; if (A.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[4] + r + 12)) continue; A.push([x, z, Math.min(20, t - 150), t, r, R() * 6]); }
  const cr = P.at(P.end + 191, 0, {}), deck = cr.y + 45, at = (l, h, w) => [cr.x + cr.rx * l + cr.tx * w, deck + h, cr.z + cr.rz * l + cr.tz * w]; let end = 40; while (end < 420 && groundP(cr.x + cr.rx * end, cr.z + cr.rz * end) < deck + 3) end += 4; const rail = new Viaduct(g, um, at, (l) => Math.min(-14, groundP(cr.x + cr.rx * l, cr.z + cr.rz * l) - deck - 3) - (l < -240 ? 60 : 0), -610, end + 6, Math.atan2(-cr.rz, cr.rx));
  for (let i = A.length - 1; i >= 0; i--) { const q = A[i], l = (q[0] - cr.x) * cr.rx + (q[1] - cr.z) * cr.rz, w = (q[0] - cr.x) * cr.tx + (q[1] - cr.z) * cr.tz; if (l < 60 && l > -800 && Math.abs(w) < q[4] * 1.5 + 14) A.splice(i, 1); } A.push([cr.x - cr.rx * 688, cr.z - cr.rz * 688, 10, deck + 74, 74, 1.1]); spires(g, A, F);
  { const L = [], K = [...A].slice(0, -1).filter((q) => q[4] < 34 && q[3] - q[2] > 90).map((q) => { let d = 1e9, y = 0; for (let i = 0; i < P.n; i += 12) { const e = Math.hypot(P.x[i] - q[0], P.z[i] - q[1]); if (e < d) { d = e; y = P.y[i]; } } return [d - (q[3] - y) * 1.4, q]; }).sort((a, b) => a[0] - b[0]); for (const [, q] of K) { if (L.length > 8) break; if (L.every((o) => Math.hypot(o[0] - q[0], o[2] - q[1]) > 300)) L.push([q[0], q[3] - (q[3] - q[2]) * 0.05 + 3.5, q[1], q[5], 1.25]); } L.push([VIL[0] - 20, groundP(VIL[0] - 20, VIL[1] + 34), VIL[1] + 34, 0.4, 1]); towers(g, um, L); }
  { const L = [], c = P.at(5790, 0, {}), a = Math.atan2(-c.tz, c.tx); for (let n = 0; n < 900 && L.length < 46; n++) { const q = R() * 6.283, r = 14 + Math.sqrt(R()) * 118, x = VIL[0] + Math.cos(q) * r, z = VIL[1] + Math.sin(q) * r; if (steep(x, z) > 0.42 || Math.sqrt(P.project(x, z).dist2) < 26 || Math.hypot(x - VIL[0] + 20, z - VIL[1] - 34) < 12 || L.some((o) => Math.hypot(o[0] - x, o[2] - z) < 14.5)) continue; L.push([x, groundP(x, z) + 0.2, z, a + (R() < 0.5 ? 0 : 1.571) + (R() - 0.5) * 0.35, 0.85 + R() * 0.4]); } village(g, um, L); }
  const wood = [0.020, 0.034, 0.026], rock = [0.105, 0.115, 0.130], snow = [0.62, 0.68, 0.80], mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), paint = (lo, hi) => (h, st, n) => mix(mix(wood, rock, smooth(lo - 0.3, lo, h + n * 0.1 + clamp(st - 0.7) * 0.3)), snow, smooth(hi - 0.06, hi + 0.1, h + n * 0.08 - clamp(st - 1.3) * 0.12));
  ridges(g, CX, CZ, [{ r: 1720, deep: 620, base: 40, top: 640, n: 120, seed: 3, fine: 0.0016, oval: 0.82, paint: paint(0.7, 1.5) }, { r: 2700, deep: 900, base: 60, top: 1010, n: 120, seed: 11, fine: 0.0011, oval: 0.86, paint: paint(0.5, 0.72) }, { r: 4300, deep: 1300, base: 80, top: 1750, n: 126, seed: 23, fine: 0.00075, paint: paint(0.35, 0.5) }]);
  const sea = new Clouds(g, CX, CZ), low = (s) => P.sample(P.y, Math.min(s + 700, P.len - 1)) - 22; // the cloud lies below the next 700 m of road, so it sinks as the car comes down and at last lets the valley show
  return { sea, rail, mist: (s, dt) => { rail.move(U.uTime.value); const y = low(s); sea.set(dt === undefined || Math.abs(sea.y - y) > 40 ? y : sea.y + (y - sea.y) * (1 - Math.exp(-0.8 * dt)), true); } };
}

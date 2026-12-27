// 霧鳴嶺: the mountain road. A forest slope shaped around the route, guard rails, bend signs, lamps where it is tight, and four gantries.
import * as THREE from 'three';
import { pathP, STEP } from './track.js';
import { fbm, noise2, ridged, smooth, lerp, clamp, rng } from './util.js';
import { Builder } from './geo.js';
import { roadMaterial, ribbon, extrude } from './road.js';
import { place, inst, glowMat, FONT } from './world.js';

const P = pathP, X0 = 5320, Z0 = -540, CELL = 5, N = 32, NX = 15 * N, NZ = 11 * N, W = NX + 1, H = new Float32Array(W * (NZ + 1));
export const LAMP = 22; // metres between lamps, which stand only where the road is wide enough for a tight bend
const lit = (s) => P.sample(P.hw, s) > 7.3;

export function groundP(x, z) { const f = clamp((x - X0) / CELL, 0, NX - 0.001), g = clamp((z - Z0) / CELL, 0, NZ - 0.001), i = f | 0, j = g | 0, u = f - i, v = g - j; return lerp(lerp(H[j * W + i], H[j * W + i + 1], u), lerp(H[(j + 1) * W + i], H[(j + 1) * W + i + 1], u), v); }

function shape() { // the slope follows the road's own heights, so no two legs of a hairpin ever fight over the ground
  const far = []; for (let i = 0; i < P.n; i += 24) far.push([P.x[i], P.z[i], P.y[i]]); const near = new Map(), key = (x, z) => ((x / 24) | 0) * 4096 + (((z + 4096) / 24) | 0); for (let i = 0; i < P.n; i++) { const k = key(P.x[i], P.z[i]); (near.get(k) || near.set(k, []).get(k)).push(i); }
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = X0 + i * CELL, z = Z0 + j * CELL; let a = 0, w = 0; for (const [px, pz, py] of far) { const d = (x - px) ** 2 + (z - pz) ** 2 + 90, q = 1 / (d * d); a += py * q; w += q; }
    let h = a / w, b = 1e9, bi = -1; for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const l = near.get(key(x + u * 24, z + v * 24)); if (l) for (const k of l) { const d = (x - P.x[k]) ** 2 + (z - P.z[k]) ** 2; if (d < b) { b = d; bi = k; } } }
    const d = bi < 0 ? 60 : Math.sqrt(b), wild = smooth(14, 150, bi < 0 ? 150 : d), rim = Math.min(x - X0, X0 + NX * CELL - x, z - Z0, Z0 + NZ * CELL - z);
    h += smooth(12, 40, d) * (fbm(x * 0.02, z * 0.02, 3) * 7 - 2) + (bi < 0 ? 1 : smooth(20, 60, d)) * (ridged(x * 0.0052 + 7, z * 0.0052, 5) - 0.34) * 62 * wild + smooth(330, 0, rim) * (40 + 120 * ridged(x * 0.003, z * 0.003 + 4, 4)) + noise2(x * 0.004, z * 0.004) * 10 * wild;
    if (bi >= 0) { const side = Math.sign((x - P.x[bi]) * P.rx[bi] + (z - P.z[bi]) * P.rz[bi]), lim = P.hw[bi] + 3.2, ry = P.y[bi] + P.ry[bi] * side * Math.min(d, lim) - 0.55; h = lerp(h, ry, 1 - smooth(lim, lim + (h > ry ? 13 : 9), d)); }
    H[j * W + i] = h;
  }
}

function ground(g, mat) {
  const ix = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); } const index = new THREE.BufferAttribute(new Uint16Array(ix), 1);
  const at = (a, b) => H[clamp(b, 0, NZ) * W + clamp(a, 0, NX)];
  for (let cj = 0; cj < NZ / N; cj++) for (let ci = 0; ci < NX / N; ci++) {
    const p = new Float32Array((N + 1) ** 2 * 3), n = new Float32Array(p.length); let k = 0; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++, k += 3) { const a = ci * N + i, b = cj * N + j, x = at(a - 1, b) - at(a + 1, b), z = at(a, b - 1) - at(a, b + 1), l = Math.hypot(x, 2 * CELL, z); p[k] = X0 + a * CELL; p[k + 1] = at(a, b); p[k + 2] = Z0 + b * CELL; n[k] = x / l; n[k + 1] = (2 * CELL) / l; n[k + 2] = z / l; }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(n, 3)); q.setIndex(index); q.computeBoundingSphere(); const m = new THREE.Mesh(q, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 4; g.add(m);
  }
}

const RAIL = ['#9aa5a9', 0.38, 0.75, 0, 0], POST = ['#59646a', 0.5, 0.6], CURB = ['#5b6265', 0.8, 0, 0, 0];
const BEAM = [[0.36, 0.40], [0.29, 0.48, RAIL], [0.37, 0.58, RAIL], [0.29, 0.68, RAIL], [0.36, 0.77, RAIL], [0.44, 0.77, RAIL], [0.44, 0.40, RAIL]], FOOT = [[0.3, -0.1], [0.3, 0.16, CURB], [0.72, 0.16, CURB], [0.78, -0.7, CURB]];

function roadside(g, um) {
  for (let s0 = 0; s0 < P.len - 1; s0 += 170) { // the rail, its posts and their reflectors: white on the left, amber on the right
    const s1 = Math.min(s0 + 170, P.len - 0.5), b = new Builder(); for (const side of [-1, 1]) { extrude(b, P, s0, s1, side, FOOT, 0, 3.4); extrude(b, P, s0, s1, side, BEAM, 0, 3.4);
      for (let s = Math.ceil(s0 / 4) * 4; s < s1; s += 4) { const c = P.at(s, side * (P.sample(P.hw, s) + 0.52), {}); b.mat(...POST).box(c.x, c.y + 0.36, c.z, 0.13, 0.86, 0.13); if (s % 12 === 0) { b.S = s; b.mat(side < 0 ? '#dfeeff' : '#ff8a2a', 0.4, 0, lit(s) ? 9 : 5, 0).box(c.x - c.rx * side * 0.2, c.y + 0.87, c.z - c.rz * side * 0.2, 0.13, 0.11, 0.13); } } } g.add(b.mesh(um));
  }
  // lamps on the outside of the tight bends
  const L = []; for (let s = LAMP; s < P.len; s += LAMP) if (lit(s)) L.push(s); for (const s of [P.start, P.end]) for (let q = -2; q <= 2; q++) L.push(Math.round((s + q * LAMP) / LAMP) * LAMP);
  const lg = new Builder().mat('#2e373b', 0.45, 0.7).tube([[0, -1, 0], [0, 4, 0], [0, 6.4, 0], [0, 7.2, -0.5], [0, 7.4, -1.5], [0, 7.4, -2.4]], (t) => 0.12 - t * 0.05, 6); lg.box(0, 7.38, -2.7, 0.38, 0.15, 1.2).mat('#ffc88a', 0.4, 0, 34, 1).box(0, 7.28, -2.7, 0.3, 0.08, 1);
  const lm = inst(lg.build(), um, L.length, g, { most: 2400 }); L.forEach((s, i) => { const c = P.at(s, 0, {}), sd = c.k > 0 ? -1 : 1, o = c.hw + 1.25; place(lm, i, c.x + c.rx * o * sd, c.y + c.ry * o * sd, c.z + c.rz * o * sd, Math.atan2(-c.tz, c.tx) + (sd > 0 ? 0 : Math.PI)); });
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

export function buildPass(scene, um, mat, plant) {
  const g = new THREE.Group(); scene.add(g); shape(); ground(g, mat); const road = roadMaterial(2); for (let i = 0; i < P.n - 1; i += 60) { const m = new THREE.Mesh(ribbon(P, i, Math.min(i + 60, P.n - 1), (s, hw) => -hw - 0.35, (s, hw) => hw + 0.35), road); m.receiveShadow = true; g.add(m); }
  roadside(g, um); arrows(g, P, (s, c) => P.tricks.some((t) => s > t - 10 && s < t + 62) && Math.abs(c.k) < 1 / 36); // a bend that tightens shows them only from where it does
  gantries(g, um, P, [['霧鳴嶺', '第一段　杉林', '#7ff3e4'], ['第二段　千迴', '連續彎　看遠一點', '#ffc26a'], ['第三段　落谷', '髮夾連環　煞車再甩尾', '#ff8a5a'], ['終點', '山腳　霧鳴橋', '#f1f5ef']]);
  const R = rng(97), T = []; for (let s = 4; s < P.len - 4; s += 2.1) for (const sd of [-1, 1]) { if (R() < 0.45) continue; const c = P.at(s, 0, {}), o = c.hw + 6 + Math.pow(R(), 1.8) * 85, x = c.x + c.rx * o * sd, z = c.z + c.rz * o * sd; if (Math.sqrt(P.project(x, z).dist2) < c.hw + 5.2) continue; const sl = Math.abs(groundP(x + 4, z) - groundP(x - 4, z)) + Math.abs(groundP(x, z + 4) - groundP(x, z - 4)); if (sl > 17) continue; T.push([x, groundP(x, z) - 0.4, z, 0.75 + R() * 0.95]); }
  plant(g, T, R); return { g, trees: T.length };
}

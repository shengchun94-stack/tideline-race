// Original car designs, lofted from curves. Local axes: +x forward, +y up, +z right, origin on the road.
import * as THREE from 'three';
import { Builder } from './geo.js';
import { U, patch, toViewN } from './gfx.js';
import { curve, lerp, clamp, smooth } from './util.js';
import { coarse, GLASS } from './cull.js';
import { CELL } from './aura.js';

// kinds: 0 paint, 1 accent paint, 2 trim, 3 glass, 4 tail light, 5 head light, 6 exhaust glow, 7 number decal, 8 void, 9 rear mesh, 10 number plate, 11 rain light
const ARCH = 0.445;
const SPEC = {
  fin: { // balanced coupe
    name: '蒼鰭', en: 'AZUREFIN', nose: 2.3, tail: -2.24, ax: [1.4, -1.36], wr: [0.355, 0.372], tw: [0.27, 0.34],
    wS: [[-2.24, 0.90], [-1.95, 0.975], [-1.36, 1.02], [-0.75, 0.95], [0, 0.915], [0.7, 0.935], [1.4, 0.985], [1.85, 0.945], [2.12, 0.82], [2.3, 0.60]],
    yF: [[-2.24, 0.68], [-1.36, 0.68], [0, 0.57], [1.4, 0.61], [2.3, 0.40]], yC: [[-2.24, 0.875], [-1.8, 0.925], [-1.36, 0.935], [-0.8, 0.86], [0, 0.745], [0.8, 0.765], [1.4, 0.81], [1.8, 0.725], [2.3, 0.47]],
    wI: [[-2.24, 0.62], [-1.36, 0.6], [0, 0.7], [1.4, 0.56], [2.3, 0.34]], yI: [[-2.24, 0.855], [-1.36, 0.875], [-0.6, 0.85], [0, 0.78], [0.9, 0.735], [1.4, 0.665], [1.9, 0.57], [2.3, 0.45]],
    yT: [[-2.24, 0.885], [-1.36, 0.92], [-0.6, 0.92], [0, 0.84], [0.9, 0.765], [1.4, 0.7], [1.9, 0.6], [2.3, 0.46]], fl: [[-2.24, 0.42], [-1.85, 0.2], [-1.4, 0.14], [1.9, 0.13], [2.3, 0.2]], tuck: 0.075,
    cab: { x0: 1.08, x1: -1.9, zb: [[-1.9, 0.2], [-1.3, 0.44], [-0.5, 0.65], [0.3, 0.7], [0.8, 0.62], [1.08, 0.46]], yr: [[-1.9, 0.9], [-1.25, 1.015], [-0.5, 1.135], [-0.02, 1.165], [0.36, 1.11], [0.8, 0.9], [1.08, 0.755]] },
    wing: 'duck', tailSig: 'wave', number: '07', paint: '#0b6f86', accent: '#eef3f0',
  },
  tide: { // long-tail top speed
    name: '赤潮', en: 'RED TIDE', nose: 2.42, tail: -2.62, ax: [1.46, -1.42], wr: [0.35, 0.37], tw: [0.26, 0.35],
    wS: [[-2.62, 0.80], [-2.1, 0.93], [-1.42, 1.0], [-0.7, 0.93], [0, 0.90], [0.7, 0.93], [1.46, 0.985], [1.95, 0.95], [2.22, 0.84], [2.42, 0.66]],
    yF: [[-2.62, 0.64], [-1.42, 0.66], [0, 0.53], [1.46, 0.59], [2.42, 0.36]], yC: [[-2.62, 0.80], [-2, 0.885], [-1.42, 0.90], [-0.8, 0.80], [0, 0.69], [0.8, 0.73], [1.46, 0.805], [1.9, 0.70], [2.42, 0.42]],
    wI: [[-2.62, 0.52], [-1.42, 0.55], [0, 0.68], [1.46, 0.5], [2.42, 0.3]], yI: [[-2.62, 0.76], [-1.42, 0.80], [-0.6, 0.80], [0, 0.74], [0.9, 0.67], [1.46, 0.58], [2.0, 0.49], [2.42, 0.39]],
    yT: [[-2.62, 0.82], [-1.42, 0.90], [-0.6, 0.91], [0, 0.82], [0.9, 0.71], [1.46, 0.61], [2.0, 0.51], [2.42, 0.40]], fl: [[-2.62, 0.44], [-2.05, 0.2], [-1.4, 0.13], [2, 0.11], [2.42, 0.17]], tuck: 0.095,
    cab: { x0: 1.2, x1: -2.35, zb: [[-2.35, 0.07], [-1.6, 0.26], [-0.7, 0.54], [0.1, 0.62], [0.75, 0.56], [1.2, 0.36]], yr: [[-2.35, 0.86], [-1.5, 1.0], [-0.6, 1.10], [0, 1.125], [0.4, 1.06], [0.85, 0.86], [1.2, 0.69]] },
    wing: 'bridge', tailSig: 'twin', number: '31', paint: '#b3150f', accent: '#0d0f11', fin: true,
  },
  crest: { // short wheelbase, big hips, big wing
    name: '白浪', en: 'WHITECAP', nose: 2.12, tail: -2.02, ax: [1.32, -1.26], wr: [0.355, 0.375], tw: [0.28, 0.36],
    wS: [[-2.02, 0.93], [-1.7, 1.015], [-1.26, 1.055], [-0.7, 0.955], [0, 0.915], [0.7, 0.945], [1.32, 1.02], [1.75, 0.98], [1.98, 0.88], [2.12, 0.72]],
    yF: [[-2.02, 0.70], [-1.26, 0.70], [0, 0.60], [1.32, 0.63], [2.12, 0.44]], yC: [[-2.02, 0.90], [-1.6, 0.955], [-1.26, 0.965], [-0.7, 0.88], [0, 0.79], [0.8, 0.80], [1.32, 0.845], [1.7, 0.78], [2.12, 0.56]],
    wI: [[-2.02, 0.66], [-1.26, 0.62], [0, 0.72], [1.32, 0.58], [2.12, 0.42]], yI: [[-2.02, 0.90], [-1.26, 0.92], [-0.6, 0.89], [0, 0.83], [0.85, 0.79], [1.32, 0.735], [1.8, 0.65], [2.12, 0.54]],
    yT: [[-2.02, 0.93], [-1.26, 0.97], [-0.6, 0.96], [0, 0.88], [0.85, 0.82], [1.32, 0.765], [1.8, 0.67], [2.12, 0.55]], fl: [[-2.02, 0.40], [-1.65, 0.2], [-1.2, 0.14], [1.75, 0.12], [2.12, 0.18]], tuck: 0.07,
    cab: { x0: 1.0, x1: -1.72, zb: [[-1.72, 0.34], [-1.2, 0.52], [-0.5, 0.68], [0.2, 0.72], [0.72, 0.65], [1.0, 0.5]], yr: [[-1.72, 0.95], [-1.15, 1.10], [-0.5, 1.205], [-0.05, 1.225], [0.3, 1.17], [0.72, 0.96], [1.0, 0.815]] },
    wing: 'high', tailSig: 'loop', number: '88', paint: '#e9ece8', accent: '#ff5a2a',
  },
  squall: { // an arrowhead: needle nose, cabin pushed forward, wide open tail with four jets
    name: '驟雨', en: 'SQUALL', nose: 2.4, tail: -2.1, ax: [1.42, -1.3], wr: [0.352, 0.376], tw: [0.27, 0.37],
    wS: [[-2.1, 0.95], [-1.72, 1.03], [-1.3, 1.055], [-0.72, 0.93], [0, 0.875], [0.7, 0.915], [1.42, 0.985], [1.9, 0.90], [2.2, 0.70], [2.4, 0.42]],
    yF: [[-2.1, 0.70], [-1.3, 0.69], [0, 0.54], [1.42, 0.58], [2.4, 0.35]], yC: [[-2.1, 0.87], [-1.7, 0.93], [-1.3, 0.935], [-0.72, 0.82], [0, 0.70], [0.8, 0.72], [1.42, 0.79], [1.85, 0.665], [2.4, 0.40]],
    wI: [[-2.1, 0.68], [-1.3, 0.6], [0, 0.66], [1.42, 0.5], [2.4, 0.22]], yI: [[-2.1, 0.79], [-1.3, 0.83], [-0.6, 0.80], [0, 0.73], [0.9, 0.66], [1.42, 0.565], [1.9, 0.475], [2.4, 0.37]],
    yT: [[-2.1, 0.78], [-1.3, 0.85], [-0.6, 0.86], [0, 0.79], [0.9, 0.70], [1.42, 0.60], [1.9, 0.50], [2.4, 0.38]], fl: [[-2.1, 0.44], [-1.72, 0.22], [-1.25, 0.14], [1.95, 0.11], [2.4, 0.17]], tuck: 0.11,
    cab: { x0: 1.3, x1: -1.5, zb: [[-1.5, 0.15], [-1.0, 0.40], [-0.35, 0.61], [0.35, 0.655], [0.92, 0.55], [1.3, 0.32]], yr: [[-1.5, 0.865], [-1.0, 0.985], [-0.35, 1.09], [0.1, 1.12], [0.5, 1.055], [0.95, 0.86], [1.3, 0.685]] },
    wing: 'fork', tailSig: 'rain', number: '60', paint: '#4a24a8', accent: '#d8ff3c',
  },
  rally: { // long bonnet, cabin far back, a tail that closes like the stern of a boat
    name: '回瀾', en: 'UNDERTOW', nose: 2.44, tail: -2.32, ax: [1.5, -1.4], wr: [0.36, 0.38], tw: [0.28, 0.35],
    wS: [[-2.32, 0.76], [-1.95, 0.915], [-1.4, 1.035], [-0.72, 0.96], [0, 0.92], [0.8, 0.95], [1.5, 1.005], [2.0, 0.97], [2.28, 0.885], [2.44, 0.75]],
    yF: [[-2.32, 0.66], [-1.4, 0.70], [0, 0.60], [1.5, 0.64], [2.44, 0.47]], yC: [[-2.32, 0.80], [-1.9, 0.90], [-1.4, 0.96], [-0.8, 0.89], [0, 0.80], [0.8, 0.82], [1.5, 0.865], [2.0, 0.79], [2.44, 0.61]],
    wI: [[-2.32, 0.48], [-1.4, 0.58], [0, 0.72], [1.5, 0.6], [2.44, 0.46]], yI: [[-2.32, 0.78], [-1.4, 0.905], [-0.6, 0.90], [0, 0.85], [0.9, 0.83], [1.5, 0.785], [2.0, 0.71], [2.44, 0.585]],
    yT: [[-2.32, 0.82], [-1.4, 0.96], [-0.6, 0.97], [0, 0.90], [0.9, 0.87], [1.5, 0.825], [2.0, 0.74], [2.44, 0.60]], fl: [[-2.32, 0.42], [-1.88, 0.2], [-1.35, 0.14], [2.05, 0.13], [2.44, 0.2]], tuck: 0.06,
    cab: { x0: 0.64, x1: -2.1, zb: [[-2.1, 0.11], [-1.5, 0.35], [-0.9, 0.58], [-0.2, 0.69], [0.3, 0.63], [0.64, 0.48]], yr: [[-2.1, 0.87], [-1.5, 1.06], [-0.9, 1.185], [-0.4, 1.22], [-0.05, 1.165], [0.32, 1.0], [0.64, 0.885]] },
    wing: 'hoop', tailSig: 'eddy', number: '03', paint: '#24514a', accent: '#f4ad32',
  },
};
export const CARS = Object.keys(SPEC);
export const spec = (id) => SPEC[id];

export function surface(S) {
  const f = {}; for (const k of ['wS', 'yF', 'yC', 'wI', 'yI', 'yT', 'fl']) f[k] = curve(S[k]);
  const low = (x) => { let y = f.fl(x); S.ax.forEach((a, i) => { const d = Math.abs(x - a), r = ARCH + (i ? 0.012 : 0); if (d < r) y = Math.max(y, S.wr[i] + Math.sqrt(r * r - d * d)); }); return y; };
  const cr = (P, t) => { const n = P.length - 1, q = clamp(t) * n, i = Math.min(n - 1, q | 0), u = q - i, g = (j) => P[clamp(j, 0, n)], a = i ? g(i - 1) : [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]], b = g(i), c = g(i + 1), d = i < n - 1 ? g(i + 2) : [-P[n - 1][0], P[n - 1][1]]; return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)); };
  // u: -1 left sill .. 0 centre line .. 1 right sill
  const at = (x, u, lift = 0) => {
    const sd = u < 0 ? -1 : 1, q = 1 - Math.abs(u), w = f.wS(x), yF = f.yF(x), fl = f.fl(x); let z, y;
    if (q < 0.42) { y = lerp(low(x), yF, q / 0.42); const t = clamp((y - fl) / Math.max(0.05, yF - fl)); z = w - S.tuck * 4 * t * (1 - t) * smooth(1.25, 0.35, Math.abs(x)) - 0.045 * (1 - t) * (1 - t); }
    else { const yC = f.yC(x), wI = f.wI(x), yI = f.yI(x), yT = f.yT(x); [z, y] = cr([[w, yF], [w - 0.028, lerp(yF, yC, 0.55)], [w - 0.13, yC], [wI, yI], [wI * 0.52, lerp(yI, yT, 0.72)], [0, yT]], (q - 0.42) / 0.58); }
    if (lift) { const e = 0.01, n = norm(x, u, e); return [x + n[0] * lift, y + n[1] * lift, z * sd + n[2] * lift]; }
    return [x, y, z * sd];
  };
  const norm = (x, u, e) => { const a = at(x + e, u), b = at(x - e, u), c = at(x, clamp(u + e, -1, 1)), d = at(x, clamp(u - e, -1, 1)), A = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], B = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; const n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], l = Math.hypot(...n) || 1; const s = (Math.abs(u) < 0.6 ? n[1] : n[2] * Math.sign(u)) < 0 ? -1 : 1; return n.map((v) => (v / l) * s); }; // outwards: up on the top half, away from the middle on the flanks
  return { at, f, low, cr };
}

export function carGeometry(id) {
  const S = SPEC[id], b = new Builder(), sf = surface(S), { at, f } = sf;
  const PAINT = ['#ffffff', 0.34, 0.55, 0, 0], ACC = ['#ffffff', 0.36, 0.4, 0, 1], TRIM = ['#0b0d0f', 0.42, 0.3, 0, 2], CARB = ['#15181b', 0.5, 0.35, 0, 2], GLASS = ['#04070a', 0.06, 0.2, 0, 3], MET = ['#8f979b', 0.25, 0.95, 0, 2], TAIL = ['#ff1c0c', 0.3, 0, 1, 4], HEAD = ['#eaf6ff', 0.2, 0, 1, 5];
  // stations, dense around the wheel arches
  const X = []; for (let i = 0; i <= 46; i++) X.push(lerp(S.nose, S.tail, i / 46));
  S.ax.forEach((a, i) => { const r = ARCH + (i ? 0.012 : 0); for (let k = 0; k <= 16; k++) X.push(a + Math.cos((k / 16) * Math.PI) * r * 0.9999); X.push(a + r * 1.002, a - r * 1.002); });
  X.sort((p, q) => q - p);
  const M = 30, ring = (x) => { const r = []; for (let k = 0; k <= 2 * M; k++) r.push(at(x, 1 - k / M)); return r; };
  b.mat(...PAINT).loft(X.map(ring), { closed: false });
  // front and rear faces
  const face = (x, off, m, sc) => { const r = ring(x), cy = r.reduce((s, p) => s + p[1], 0) / r.length, inn = r.map((p) => [x + off, cy + (p[1] - cy) * sc[1], p[2] * sc[0]]); b.mat(...m); b.loft(x > 0 ? [inn, r] : [r, inn], { closed: false }); const c = [x + off, cy, 0]; for (let k = 0; k < r.length - 1; k++) x > 0 ? b.tri(c, inn[k + 1], inn[k]) : b.tri(c, inn[k], inn[k + 1]); const a = inn[0], d = inn[inn.length - 1]; x > 0 ? b.tri(c, a, d) : b.tri(c, d, a); return cy; };
  face(S.nose, -0.05, ['#020303', 0.95, 0, 0, 8], [0.86, 0.66]); face(S.tail, 0.07, ['#0d0f11', 0.62, 0.1, 0, 9], [0.93, 0.84]);
  // wheel wells and floor
  const skin = (x, z) => { let p = null; for (let u = 0; u <= 1.001; u += 0.01) { const q = at(x, u); if (p && (p[2] - z) * (q[2] - z) <= 0) return p[1] + (q[1] - p[1]) * ((z - p[2]) / (q[2] - p[2] || 1)); p = q; } return 9; }; // height of the bodywork over a point
  b.mat('#050607', 0.95, 0, 0, 8); S.ax.forEach((a, i) => { const w = f.wS(a); for (const s of [-1, 1]) { const A = []; for (const z of [w - 0.05, w - 0.13, w - 0.21, w - 0.29, w - 0.37, w - 0.46]) { const r = []; for (let k = 0; k <= 14; k++) { const t = (k / 14) * Math.PI, x = a + Math.cos(t) * 0.455; r.push([x, Math.min(S.wr[i] + Math.sin(t) * 0.455 - (k === 0 || k === 14 ? 0.22 : 0), skin(x, z) - 0.016), s * z]); } A.push(r); } b.loft(s > 0 ? A : A.reverse(), { closed: false, flip: true }); } });
  S.room = S.ax.map((a, i) => { const w = f.wS(a); let m = 0.06; for (let q = -4; q <= 4; q++) for (let k = 0; k <= 5; k++) { const dx = q * 0.05; m = Math.min(m, skin(a + dx, w - lerp(0.08, S.tw[i] + 0.005, k / 5)) - S.wr[i] - Math.sqrt(S.wr[i] ** 2 - dx * dx) - 0.006); } return m; }); // how far a wheel may rise before the tyre would cut through the wing
  const fx = [S.nose - 0.1, 1.9, S.ax[0] + 0.46, S.ax[0] - 0.46, 0, S.ax[1] + 0.46, S.ax[1] - 0.46, S.tail + 0.05]; b.loft(fx.map((x) => { const w = Math.abs(x - S.ax[0]) < 0.47 || Math.abs(x - S.ax[1]) < 0.47 ? 0.56 : f.wS(x) - 0.06, y = f.fl(x) + 0.012; return [[x, y, -w], [x, y, w]]; }), { closed: false });
  // ribbons and patches that hug the body
  const strip = (m, u, x0, x1, w, lift = 0.006, n = 26) => { b.mat(...m); const uu = typeof u === 'function' ? u : () => u, ww = typeof w === 'function' ? w : () => w, A = []; for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(x0, x1, t), c = uu(t); const h = ww(t), N = 8, r = []; for (let j = 0; j <= N; j++) { const e = 1 - (2 * j) / N; r.push(at(x, c + h * e, lift + 0.001 * (1 - Math.abs(e)))); } A.push(r); } b.loft(A, { closed: false }); };
  const both = (fn) => { fn(1); fn(-1); };
  const line = (x0, u0, x1, u1, w = 0.0045) => both((s) => { b.mat('#030405', 0.8, 0, 0, 2); const A = [], n = 12, dx = x1 - x0, du = u1 - u0; for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + dx * t, u = u0 + du * t, vert = Math.abs(dx) < Math.abs(du); A.push(vert ? [at(x + w, s * u, 0.003), at(x - w, s * u, 0.003)] : [at(x, s * (u + w * 0.8), 0.003), at(x, s * (u - w * 0.8), 0.003)]); } b.loft(A, { closed: false, flip: vert2(dx, du, s) }); });
  const vert2 = (dx, du, s) => (Math.abs(dx) < Math.abs(du) ? (du < 0 ? s < 0 : s > 0) : (dx < 0 ? s < 0 : s > 0));
  line(0.62, 0.95, 0.5, 0.5); line(-0.62, 0.95, -0.7, 0.5); line(0.5, 0.5, -0.7, 0.5); line(0.9, 0.2, S.nose - 0.35, 0.18); line(-1.75, 0.3, S.tail + 0.06, 0.32);
  // louvres over the front wheels: painted blades with a dark mouth behind each
  both((s) => { for (let k = 0; k < 5; k++) { const x = S.ax[0] + 0.20 - k * 0.078, U = []; for (let i = 0; i <= 7; i++) U.push(s * lerp(0.232 + k * 0.002, 0.318 - k * 0.004, i / 7)); const row = (d, l) => U.map((u, i) => at(x - d, u, l * Math.sin((clamp(Math.min(i, 7 - i), 0, 2) / 2) * 1.5708) + 0.003)), fl = { closed: false, flip: s < 0 };
    b.mat(...PAINT).loft([row(0, -0.014), row(0.022, 0.010), row(0.044, 0.018)], fl); b.mat('#020303', 0.95, 0, 0, 2).loft([row(0.044, 0.018), row(0.048, 0), row(0.074, 0)], fl); } });
  // livery
  if (id === 'fin') { both((s) => { strip(ACC, (t) => s * (0.80 + 0.06 * Math.sin(t * 7)), S.ax[0] - 0.5, S.ax[1] + 0.5, (t) => 0.018 + 0.05 * t, 0.004, 40); }); strip(ACC, 0.05, S.nose - 0.02, 1.02, 0.02, 0.004); strip(ACC, -0.05, S.nose - 0.02, 1.02, 0.008, 0.004); }
  if (id === 'tide') { strip(ACC, 0, S.nose - 0.02, 1.1, (t) => 0.07 + 0.09 * t, 0.004); both((s) => strip(ACC, (t) => s * lerp(0.76, 0.70, t), 0.55, S.tail + 0.05, (t) => 0.02 + 0.035 * t, 0.004, 40)); }
  if (id === 'crest') { both((s) => { strip(ACC, s * 0.9, S.ax[0] - 0.47, S.ax[1] + 0.48, 0.055, 0.004); strip(ACC, s * 0.36, S.nose - 0.02, 0.95, 0.03, 0.004); }); strip(ACC, 0, -1.7, S.tail + 0.02, 0.2, 0.004); }
  if (id === 'squall') { both((s) => { for (let k = 0; k < 5; k++) { const x = 1.02 - k * 0.52; strip(ACC, (t) => s * lerp(0.60 + 0.02 * (k & 1), 0.93, t), x, x - 0.62, (t) => 0.006 + 0.017 * Math.sin(Math.min(1, t * 1.25) * 2.6), 0.0045, 16); } }); strip(ACC, (t) => (Math.abs(((t * 3.5 + 0.25) % 1) - 0.5) - 0.25) * 0.26, S.nose - 0.05, 1.32, (t) => 0.014 + 0.03 * t, 0.0045, 42); } // slanting rain, and a bolt down the nose
  if (id === 'rally') { both((s) => { for (let k = 0; k < 4; k++) strip(ACC, (t) => s * (0.60 + 0.085 * k + (0.022 - 0.03 * k) * Math.sin(t * 5.2 + k * 0.5) - 0.05 * k * t * t), 1.0 - k * 0.12, S.tail + 0.05, (t) => (0.017 - 0.0026 * k) * smooth(0, 0.12, t), 0.0045, 40); }); strip(ACC, 0.055, S.nose - 0.02, 0.68, 0.012, 0.0045); strip(ACC, -0.055, S.nose - 0.02, 0.68, 0.012, 0.0045); } // the lines a wave leaves as it draws back
  // number patches on doors and nose: colour carries uv
  const decal = (fnP, cols = 8, rows = 6) => { b.mt = [0.4, 0, 0, 7]; const base = b.p.length / 3; for (let i = 0; i <= cols; i++) for (let k = 0; k <= rows; k++) { const p = fnP(i / cols, k / rows); b.col = [i / cols, k / rows, 1]; b.v(p[0], p[1], p[2], 0, 0.3, Math.sign(p[2])); } for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) { const q = base + i * (rows + 1) + k; b.ix.push(q, q + rows + 1, q + 1, q + 1, q + rows + 1, q + rows + 2); } };
  both((s) => decal((u, v) => at(lerp(0.44, -0.2, s > 0 ? 1 - u : u), s * lerp(0.965, 0.665, v), 0.008)));
  // canopy
  const zb = curve(S.cab.zb), yr = curve(S.cab.yr), deck = (x, z) => { let lo = 0, hi = 0.58; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; at(x, m)[2] < z ? (lo = m) : (hi = m); } return at(x, lo)[1]; };
  const cabRing = (x) => { const z = zb(x), y0 = deck(x, z) - 0.035, y1 = Math.max(yr(x), y0 + 0.02), P = [[z, y0], [z * 0.985, lerp(y0, y1, 0.34)], [z * 0.90, lerp(y0, y1, 0.70)], [z * 0.70, lerp(y0, y1, 0.925)], [z * 0.36, lerp(y0, y1, 0.99)], [0, y1]], r = []; for (let k = 0; k <= 20; k++) r.push(sf.cr(P, k / 20)); return [...r.map((p) => [x, p[1], p[0]]), ...r.slice(0, -1).reverse().map((p) => [x, p[1], -p[0]])]; };
  const CX = []; for (let i = 0; i <= 40; i++) CX.push(lerp(S.cab.x0, S.cab.x1, i / 40)); const cr = CX.map(cabRing);
  b.mat(...GLASS).loft(cr, { closed: false });
  const roof = (m, i0, i1, k0, k1, l) => { b.mat(...m); b.loft(cr.slice(i0, i1 + 1).map((r) => r.slice(k0, k1 + 1).map((p) => [p[0], p[1] + l, p[2] * (1 + l * 0.6)])), { closed: false }); };
  roof(PAINT, 13, 40, 14, 26, 0.007); if (id === 'squall') roof(ACC, 13, 30, 19, 21, 0.011); else if (id !== 'crest' && id !== 'rally') roof(ACC, 13, 40, 19, 21, 0.011); else { roof(ACC, 13, 40, 14, 15, 0.011); roof(ACC, 13, 40, 25, 26, 0.011); }
  for (const [i0, i1] of [[20, 21], [27, 29]]) { roof(TRIM, i0, i1, 0, 14, 0.006); roof(TRIM, i0, i1, 26, 40, 0.006); }
  // aero trim
  const plate = (m, xs, y, t) => { b.mat(...m); const top = xs.map(([x, w]) => [[x, y + t, -w], [x, y + t, w]]), bot = xs.map(([x, w]) => [[x, y, -w], [x, y, w]]); b.loft(top, { closed: false, flip: true }); b.loft(bot, { closed: false }); for (let i = 0; i < xs.length - 1; i++) both((s) => { const [xa, wa] = xs[i], [xb, wb] = xs[i + 1], q = [[xa, y, s * wa], [xb, y, s * wb], [xb, y + t, s * wb], [xa, y + t, s * wa]]; s > 0 ? b.quad(q[1], q[0], q[3], q[2]) : b.quad(q[0], q[1], q[2], q[3]); }); };
  plate(CARB, [[S.nose + 0.13, 0.36], [S.nose + 0.09, 0.62], [S.nose - 0.08, 0.86], [S.nose - 0.3, 0.965], [S.nose - 0.55, 0.96]], 0.085, 0.028);
  both((s) => { b.mat(...CARB).box((S.ax[0] + S.ax[1]) / 2, 0.135, s * (f.wS(0) + 0.005), S.ax[0] - S.ax[1] - 0.98, 0.05, 0.13); b.box(S.ax[1] + 0.56, 0.2, s * (f.wS(-0.7) + 0.02), 0.16, 0.17, 0.05); });
  both((s) => { // side intake
    b.mat('#020303', 0.9, 0, 0, 2); const q = [at(-0.42, s * 0.78, 0.006), at(-0.86, s * 0.60, 0.006), at(-0.90, s * 0.86, 0.006), at(-0.62, s * 0.93, 0.006)]; s > 0 ? b.quad(q[0], q[3], q[2], q[1]) : b.quad(q[0], q[1], q[2], q[3]); b.mat(...ACC).beam(at(-0.42, s * 0.78, 0.012), at(-0.86, s * 0.60, 0.012), 0.022); 
    const m = [0.52, 0, s * 0.94]; m[1] = f.yC(0.52) + 0.1; b.mat(...CARB).beam([0.56, f.yC(0.5) - 0.02, s * 0.74], [m[0], m[1], m[2]], 0.05, 0.025); b.mat(...PAINT); b.at(m[0], m[1], m[2] + s * 0.05).lathe([[0, 0.13], [0.05, 0.1], [0.072, 0.02], [0.074, -0.05], [0.06, -0.055]], 12, 'x').xf(null); b.mat(...GLASS).at(m[0] - 0.052, m[1], m[2] + s * 0.05).lathe([[0.06, 0], [0, -0.004]], 12, 'x').xf(null);
  });
  // head lights: slim blades along the fender, plus running light
  both((s) => { strip(HEAD, (t) => s * lerp(0.60, 0.50, t), S.nose - 0.06, S.ax[0] + 0.40, (t) => 0.018 + 0.012 * Math.sin(t * 3.1), 0.012, 14); strip(TRIM, (t) => s * lerp(0.62, 0.52, t), S.nose - 0.03, S.ax[0] + 0.36, 0.062, 0.007, 14); b.mat(...HEAD).box(S.nose + 0.012, 0.3, s * 0.42, 0.05, 0.026, 0.3); });
  // tail lights
  const ty = f.yF(S.tail), rr = ring(S.tail), pick = (k) => rr[clamp(Math.round(k), 0, rr.length - 1)];
  const bar = (k0, k1, sc, y0, th, m = TAIL) => { b.mat(...m); let p = null; const cy = 0.62; for (let i = 0; i <= 28; i++) { const q = pick(lerp(k0, k1, i / 28)), c = [S.tail - 0.012, cy + (q[1] - cy) * sc + y0, q[2] * sc]; if (p) b.beam(p, c, 0.05, th); p = c; } };
  if (S.tailSig === 'wave') bar(9, 51, 0.955, -0.012, 0.034); if (S.tailSig === 'twin') { bar(13, 47, 0.95, -0.01, 0.022); bar(12, 48, 0.86, -0.02, 0.022); }
  if (S.tailSig === 'loop') { both((s) => { const P = [[0.86, 0.80], [0.52, 0.80], [0.44, 0.68], [0.52, 0.56], [0.86, 0.56], [0.92, 0.68]]; b.mat(...TAIL); P.forEach((p, i) => { const q = P[(i + 1) % 6]; b.beam([S.tail - 0.012, p[1], s * p[0]], [S.tail - 0.012, q[1], s * q[0]], 0.05, 0.03); }); }); b.mat(...TAIL).box(S.tail - 0.012, 0.685, 0, 0.05, 0.022, 0.88); }
  if (S.tailSig === 'rain') both((s) => { b.mat(...TAIL); for (let k = 0; k < 6; k++) { const z = 0.31 + k * 0.098; b.beam([S.tail - 0.012, 0.795 - k * 0.004, s * (z + 0.045)], [S.tail - 0.012, 0.605 - k * 0.012, s * z], 0.05, 0.026); } }); // six slashes of rain on each side
  if (S.tailSig === 'eddy') { both((s) => { b.mat(...TAIL); for (const [r, w] of [[0.125, 0.024], [0.066, 0.018]]) for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.2832, c = ((i + 1.1) / 22) * 6.2832; b.beam([S.tail - 0.016, 0.70 + Math.sin(a) * r, s * 0.50 + Math.cos(a) * r], [S.tail - 0.016, 0.70 + Math.sin(c) * r, s * 0.50 + Math.cos(c) * r], 0.05, w); } }); b.mat(...TAIL).box(S.tail - 0.012, 0.70, 0, 0.05, 0.014, 0.74); } // two whirlpools joined by a waterline
  { const x = S.tail - 0.002, y = ty - 0.075, w = 0.225, h = 0.068; b.mat('#0a0c0d', 0.5, 0.4, 0, 2).box(x + 0.022, y, 0, 0.05, h * 2 + 0.055, w * 2 + 0.07); b.mt = [0.42, 0, 0, 10]; const q = b.p.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { b.col = [u, v, 1]; b.v(x - 0.006, y + (v * 2 - 1) * h, (u * 2 - 1) * w, -1, 0, 0); } b.ix.push(q, q + 1, q + 2, q, q + 2, q + 3);
    b.mat('#15181b', 0.4, 0.5, 0, 2); for (const e of [-1, 1]) { for (let k = 0; k < 4; k++) b.box(S.tail + 0.004, ty - 0.13 + k * 0.045, e * (f.wS(S.tail) * 0.66), 0.035, 0.012, 0.26); b.box(S.tail + 0.004, ty - 0.06, e * (f.wS(S.tail) * 0.66 - 0.14), 0.04, 0.17, 0.012); }
    b.mat('#15181b', 0.5, 0.35, 0, 2).box(S.tail - 0.055, 0.30, 0, 0.05, 0.20, 0.085); b.mat('#ff1c0c', 0.3, 0, 1, 11).box(S.tail - 0.083, 0.30, 0, 0.012, 0.165, 0.052); }
  // diffuser, fins, exhausts
  const dx = S.tail; b.mat(...CARB); for (const flip of [false, true]) b.loft([[dx + 0.62, 0.13], [dx + 0.3, 0.2], [dx - 0.06, 0.37]].map(([x, y]) => [[x, y, -0.84], [x, y, 0.84]]), { closed: false, flip }); for (let k = -3; k <= 3; k++) b.box(dx + 0.13, 0.285, k * 0.24, 0.40, 0.17, 0.018, 0.86, 1); b.box(dx + 0.05, 0.385, 0, 0.12, 0.06, 1.66);
  const ex = id === 'squall' ? [[-0.46, 0.475, 0.052], [0.46, 0.475, 0.052], [-0.2, 0.445, 0.052], [0.2, 0.445, 0.052]] : id === 'rally' ? [[-0.41, 0.46, 0.078], [0.41, 0.46, 0.078]] : id === 'crest' ? [[0, 0.47, 0.085]] : id === 'tide' ? [[-0.15, 0.50, 0.062], [0.15, 0.50, 0.062]] : [[-0.36, 0.44, 0.062], [0.36, 0.44, 0.062]];
  ex.forEach(([z, y, r]) => { b.mat(...MET).at(dx - 0.05, y, z).lathe([[r, 0.1], [r + 0.012, -0.05], [r + 0.004, -0.062], [r - 0.012, -0.05], [r - 0.012, 0.03]], 18, 'x'); b.mat('#ff8a3c', 0.6, 0, 1, 6).lathe([[r - 0.012, 0.03], [0, 0.034]], 18, 'x').xf(null); });
  // wings
  const foil = (x, y, span, ch, a, m) => { const P = [[0.5, 0], [0.42, 0.05], [0.2, 0.085], [-0.1, 0.07], [-0.5, 0], [-0.1, 0.012], [0.25, -0.012]].map(([u, v]) => [x + (u * Math.cos(a) - v * Math.sin(a)) * ch, y + (u * Math.sin(a) + v * Math.cos(a)) * ch]); b.mat(...m).loft([-1, -0.6, 0, 0.6, 1].map((s) => P.map((p) => [p[0] - Math.abs(s) * 0.03, p[1], s * span])), { closed: true, capA: true, capB: true }); };
  if (S.wing === 'duck') { const A = []; for (let i = 0; i <= 24; i++) { const u = lerp(0.60, -0.60, i / 24), p = at(dx + 0.2, u), q = at(dx + 0.015, u), h = 0.085 * (1 - Math.pow(Math.abs(u) / 0.62, 4)); A.push([p, [q[0] - 0.05, q[1] + h, q[2]], [q[0] - 0.055, q[1] + h - 0.022, q[2]], [q[0], q[1] - 0.01, q[2]]]); } b.mat(...PAINT).loft(A.map((r) => r.slice(0, 2)), { closed: false, flip: true }); b.mat(...CARB).loft(A.map((r) => r.slice(1)), { closed: false, flip: true }); }
  if (S.wing === 'bridge') { foil(dx + 0.12, 1.045, 0.86, 0.3, -0.12, CARB); both((s) => { b.mat(...PAINT).beam([dx + 0.3, 0.78, s * 0.80], [dx + 0.1, 1.05, s * 0.85], 0.03, 0.34); }); b.mat(...PAINT); const fn = [[-0.3, 1.09], [-0.9, 1.14], [dx + 0.24, 1.10], [dx + 0.16, 1.06]]; for (const s of [-1, 1]) for (let i = 0; i < fn.length - 1; i++) { const [xa, ya] = fn[i], [xb, yb] = fn[i + 1], q = [[xa, ya, s * 0.012], [xb, yb, s * 0.012], [xb, 0.84, s * 0.02], [xa, i ? 0.86 : 1.05, s * 0.02]]; s > 0 ? b.quad(q[0], q[1], q[2], q[3]) : b.quad(q[3], q[2], q[1], q[0]); } }
  if (S.wing === 'high') { foil(dx - 0.02, 1.27, 0.93, 0.36, -0.14, CARB); foil(dx - 0.2, 1.345, 0.93, 0.15, -0.42, ACC); both((s) => { b.mat(...CARB).beam([dx + 0.26, 0.9, s * 0.46], [dx + 0.05, 1.27, s * 0.46], 0.022, 0.13); b.mat(...PAINT).box(dx - 0.08, 1.275, s * 0.94, 0.46, 0.24, 0.018); }); }
  if (S.wing === 'fork') both((s) => { const P = (x, y, z) => [x, y, s * z], q = [P(dx + 0.62, 0.86, 0.70), P(dx + 0.02, 0.84, 0.74), P(dx - 0.17, 1.22, 0.93), P(dx + 0.16, 1.21, 0.915)], n = 0.014, off = (p, k) => [p[0], p[1], p[2] + k * n]; const A = q.map((p) => off(p, 1)), B = q.map((p) => off(p, -1)); b.mat(...PAINT); b.quad(A[0], A[1], A[2], A[3]); b.quad(A[3], A[2], A[1], A[0]); b.quad(B[0], B[1], B[2], B[3]); b.quad(B[3], B[2], B[1], B[0]); b.mat(...ACC).beam(A[3], A[2], 0.034, 0.03); b.mat(...CARB).beam(A[1], A[2], 0.03, 0.03); b.beam(A[0], A[3], 0.03, 0.026); b.mat(...CARB).box(dx - 0.0, 1.205, s * 0.80, 0.24, 0.014, 0.24); }); // two leaning blades
  if (S.wing === 'hoop') { const N = 30, ch = 0.30, A = []; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI, ny = Math.sin(a), nz = Math.cos(a), z = nz * 0.80, y = 0.80 + Math.pow(Math.max(0, ny), 0.72) * 0.45, x = dx + 0.20 - 0.20 * ny, R = (u, v) => [x + (0.5 - u) * ch, y + v * ny - 0.03 * (u - 0.5) * ny, z + v * nz]; A.push([R(0, 0), R(0.3, 0.020), R(0.7, 0.014), R(1, 0.002), R(0.7, -0.010), R(0.3, -0.014)]); } b.mat(...PAINT).loft(A, { closed: true }); b.loft(A, { closed: true, flip: true }); b.mat(...ACC); for (let i = 3; i < N - 3; i++) b.beam(A[i][3], A[i + 1][3], 0.018, 0.018); } // one hoop from hip to hip
  // hood vents
  both((s) => { b.mat('#020303', 0.9, 0, 0, 2); const q = [at(S.ax[0] - 0.12, s * 0.17, 0.005), at(S.ax[0] - 0.28, s * 0.15, 0.005), at(S.ax[0] - 0.24, s * 0.30, 0.005), at(S.ax[0] - 0.08, s * 0.29, 0.005)]; s > 0 ? b.quad(q[0], q[3], q[2], q[1]) : b.quad(q[0], q[1], q[2], q[3]); });
  // pieces that light up with the car's own skin
  const LAMP = ['#000000', 0.35, 0, 1, 12], slit = (x, u0, u1, back, w) => { b.mat(...LAMP); const q = [at(x, u0, 0.008), at(x - w, u0, 0.008), at(x - back - w, u1, 0.008), at(x - back, u1, 0.008)]; u1 > u0 ? b.quad(q[0], q[3], q[2], q[1]) : b.quad(q[0], q[1], q[2], q[3]); };
  if (id === 'fin') { const N = 16, P = [], Q = []; for (let i = 0; i <= N; i++) { const t = i / N, x = lerp(-0.50, -1.72, t), y = yr(x) - 0.012, h = 0.235 * Math.pow(t, 1.5) * smooth(1.0, 0.80, t); P.push([x, y]); Q.push([x - 0.20 * t, y + h]); } // the fin on the roof, its back edge a line of light
    b.mat(...PAINT); for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const q = [[...P[i], s * 0.017], [...P[i + 1], s * 0.017], [...Q[i + 1], s * 0.004], [...Q[i], s * 0.004]]; s > 0 ? b.quad(q[3], q[2], q[1], q[0]) : b.quad(q[0], q[1], q[2], q[3]); } b.mat(...LAMP); for (let i = 5; i < N; i++) b.beam([...Q[i], 0], [...Q[i + 1], 0], 0.014, 0.014); }
  if (id === 'tide') both((s) => { for (let k = 0; k < 5; k++) slit(1.98 - k * 0.115, s * 0.13, s * (0.33 + 0.012 * k), 0.10, 0.036); for (let k = 0; k < 5; k++) slit(-1.58 - k * 0.13, s * 0.37, s * (0.56 - 0.01 * k), 0.07, 0.034); for (let k = 0; k < 3; k++) slit(0.84 - k * 0.095, s * 0.70, s * 0.86, 0.10, 0.032); }); // vents on bonnet, tail and flanks: the fire inside shows through
  if (id === 'crest') { b.mat(...LAMP).beam([dx - 0.277, 1.378, -0.92], [dx - 0.277, 1.378, 0.92], 0.016, 0.020); both((s) => b.beam([dx - 0.315, 1.17, s * 0.94], [dx - 0.315, 1.385, s * 0.94], 0.014, 0.022)); } // the edge of the big wing
  const g = b.build(); g.userData = { ex: ex.map(([z, y]) => [dx - 0.12, y, z]), tail: [dx, 0.7, 0.72] }; return g;
}

function numberTex(n, ink, plate) { // the round door number above, the registration plate below
  const c = document.createElement('canvas'); c.width = 256; c.height = 384; const g = c.getContext('2d'); g.clearRect(0, 0, 256, 384); g.fillStyle = plate; g.beginPath(); g.ellipse(128, 128, 122, 122, 0, 0, 7); g.fill(); g.fillStyle = ink; g.font = 'italic 900 168px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 122, 138);
  g.fillStyle = '#e8ebe4'; g.fillRect(0, 262, 256, 122); g.fillStyle = '#0d5a63'; g.fillRect(0, 262, 256, 24); g.fillStyle = '#e8ebe4'; g.font = '700 18px "Noto Sans TC", sans-serif'; g.fillText('潮港環線', 128, 275); g.fillStyle = '#12191b'; g.font = '900 76px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'; g.fillText(`TL·${n}`, 128, 338); g.strokeStyle = '#12191b'; g.lineWidth = 4; g.strokeRect(5, 267, 246, 112);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const shift = (c) => { const h = {}; c.getHSL(h); return new THREE.Color().setHSL((h.h + (h.s > 0.12 ? 0.075 : 0) + 1) % 1, Math.min(1, h.s * 1.15 + (h.s > 0.12 ? 0.1 : 0)), Math.min(0.8, h.l * 1.5 + 0.05)); }; // pearl: the paint turns towards this colour at the edges

const geoCache = {}, farCache = {}, backCache = {}, shadeCache = {}, shadeMat = new THREE.MeshBasicMaterial();
export const SHADE = 2; // layer of the plain shapes that only cast shadows
export class CarBody {
  wear(paint, accent, number) { const u = this.u; u.uPaint.value.set(paint); u.uPaint2.value.copy(shift(u.uPaint.value)); u.uAcc.value.set(accent); if (this.no !== number) { this.no = number; u.uNum.value.dispose(); u.uNum.value = numberTex(number, '#0c0f11', '#f3f4ef'); } } // another driver's colours
  lod(d) { const f = d > (this.far.visible ? 54 : 60); this.far.visible = f; this.mesh.visible = !f; }
  constructor(id, { paint, accent, number } = {}) {
    const S = SPEC[id]; this.id = id; this.S = S; const g = geoCache[id] || (geoCache[id] = carGeometry(id));
    this.u = { uPaint: { value: new THREE.Color(paint || S.paint) }, uPaint2: { value: shift(new THREE.Color(paint || S.paint)) }, uAcc: { value: new THREE.Color(accent || S.accent) }, uNum: { value: numberTex(number || S.number, '#0c0f11', '#f3f4ef') }, uBrake: { value: 0 }, uBoost: { value: 0 }, uHead: { value: 1 }, uRoad: { value: new THREE.Vector4(0, 0, 0, 1) }, uRT: { value: new THREE.Vector3(1, 0, 0) }, uRR: { value: new THREE.Vector3(0, 0, 1) }, uGY: { value: 0 }, uDim: { value: 1 }, uGhost: { value: 0 }, uStu: { value: 0 }, uJet: { value: new THREE.Vector3(0.07, 0.42, 1) }, uGlow: { value: 0 }, uAwk: { value: new THREE.Vector4(0, 0, 0, 0) }, uSkin: { value: new THREE.Vector4(0, 1, 0, 0) }, uAx: { value: new THREE.Vector3(S.ax[0], S.ax[1], S.nose) }, uCell: CELL }; // uAwk: how far the new skin has come, how hot its seams are, lightning on the body, how near the awakening is
    const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1 });
    patch(m, { key: 'car', uniforms: this.u, mask: '(uGhost > .01 ? .25 : 0.)',
      vPars: 'attribute vec4 aMat; varying vec4 vMt; varying vec3 vO; varying float vFr; varying vec3 vNO;', vMain: 'vMt = aMat; vO = position; vNO = normal; vFr = dot(normalize((modelMatrix * vec4(1., 0., 0., 0.)).xyz), normalize(cameraPosition - (modelMatrix * vec4(position, 1.)).xyz));',
      fPars: `varying vec4 vMt; varying vec3 vO; varying float vFr; varying vec3 vNO; uniform vec3 uPaint, uPaint2, uAcc, uRT, uRR; uniform samplerCube uProbe; uniform float uPK, uPD; uniform vec3 uPO[6]; float bdK; uniform sampler2D uNum; uniform float uBrake, uBoost, uHead, uGY, uDim, uGhost, uStu, uGlow; uniform vec3 uJet; uniform vec4 uAwk, uSkin; uniform vec3 uAx; uniform sampler2D uCell; vec3 skE; vec2 skN; float awF, awS, awO, awW; uniform vec4 uRoad; float isP;
        vec3 mirror(vec3 R, float lod){ vec3 a = abs(R); int f = a.x > a.y && a.x > a.z ? (R.x > 0. ? 0 : 1) : a.y > a.z ? (R.y > 0. ? 2 : 3) : (R.z > 0. ? 4 : 5); vec3 o = f == 0 ? uPO[0] : f == 1 ? uPO[1] : f == 2 ? uPO[2] : f == 3 ? uPO[3] : f == 4 ? uPO[4] : uPO[5];
          return min(textureLod(uProbe, R + o * max(abs(dot(R, uRR)), .06) / uPD, lod).rgb, vec3(30.)); }
        vec3 studio(vec3 R){ vec2 d = vec2(dot(R, uRT), dot(R, uRR)); vec3 c = vec3(0.); // two long softboxes: one overhead, one along the side
          if (R.y > .03) { vec2 p = vO.xz + d * (3.1 - vO.y) / R.y; c += vec3(1., .94, .86) * smoothstep(3.6, 2.4, abs(p.x - .2)) * (smoothstep(.62, .40, abs(p.y - 1.1)) + .55 * smoothstep(.42, .2, abs(p.y + 1.3))) * 3.4; }
          if (d.y > .03) { float k = (5.5 - vO.z) / d.y, y = vO.y + R.y * k, x = vO.x + d.x * k; c += vec3(.62, .90, 1.) * smoothstep(5.5, 3., abs(x)) * smoothstep(1.5, 1.9, y) * smoothstep(3.6, 2.4, y) * 1.7; }
          return c * uStu; }
        vec2 bead(vec2 p, float n){ vec2 g = p * n; g.y += floor(g.x) * .37; vec2 id = floor(g), f = fract(g) - .5; float h = hash21(id); vec2 d = f - (vec2(hash21(id + 3.1), hash21(id + 7.3)) - .5) * .45; float r = (.10 + .30 * h * h) * step(.38, h), l = length(d); return l < r ? d / max(r, .01) : vec2(0.); }
        vec3 roadLights(vec3 R){ if (R.y < .04) return vec3(0.); float h = max(7.7 - (vW.y - uGY), .5) / R.y; if (h > 60.) return vec3(0.); vec3 p = R * h; float s = dot(p, uRT) + uRoad.x + vO.x, l = dot(p, uRR) + uRoad.y; vec3 c = vec3(0.);
          float f = exp(-h * .045); float q = smoothstep(.55, .25, abs(abs(l) - 4.4)) * smoothstep(.34, .28, abs(fract((s - 6.) / 12.) - .5)); c += vec3(1., .82, .58) * q * 13. * uRoad.z * f;
          float lp = uRoad.w; if (lp > 1.) { float d = (fract(s / lp + .5) - .5) * lp; c += vec3(1., .70, .42) * exp(-(d * d * .8 + sq(abs(l) - 7.4) * .55)) * 10. * uPower * f; } return c; }`,
      color: `if (uGhost > .01 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < uGhost) discard; int kd = int(vMt.w + .5); isP = kd <= 1 ? 1. : 0.;
        if (kd == 7) { vec4 t = texture2D(uNum, vec2(vColor.r, vColor.g * .6667 + .3333)); if (t.a < .5) discard; diffuseColor.rgb = t.rgb; isP = 1.; }
        if (kd == 10) diffuseColor.rgb = texture2D(uNum, vec2(vColor.r, vColor.g * .3177)).rgb;
        float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        if (kd == 9) { vec2 q = vO.zy * 30.; q.x *= 1.1547; q.y += mod(floor(q.x), 2.) * .5; vec2 f = abs(fract(q) - .5); float hx = abs(max(f.x * 1.5 + f.y, f.y * 2.) - 1.), w = fwidth(q.y), wire = 1. - smoothstep(.10, .16 + w * 1.5, hx); wire = mix(wire, .2, smoothstep(.10, .34, w)); diffuseColor.rgb = mix(vec3(.0012), vec3(.034, .037, .040), wire); }
        awF = awS = awO = awW = 0.; float awD = 0.; if ((uAwk.x > .001 || uAwk.w > .004) && kd <= 1) { // the bodywork parts along straight seams, the same on both sides: slanted ones across, short ones along, like plates of armour
          float px = .5 * (length(dFdx(vO)) + length(dFdy(vO))), bk = smoothstep(-.9, -1.9, vO.x), w = vO.y - abs(vO.z) * .55, q = (vO.x + w * .75) / .66, r = w / .27, a = abs(fract(q) - .5) * px / max(length(vec2(dFdx(q), dFdy(q))), 1e-5), b = mod(floor(q + .5) + floor(r + .5), 2.) < .5 ? abs(fract(r + .5) - .5) * px / max(length(vec2(dFdx(r), dFdy(r))), 1e-5) : 1., d = min(a, b), /* true distance on the metal, so every line is equally wide on any slope */ g = clamp((vO.x + 2.3) / 4.6, 0., 1.) * .75;
          awO = smoothstep(.005 + px, .002, d) * (1. + .5 * bk) * smoothstep(g, g + .25, uAwk.w);
          if (uAwk.x > .001) { float x = vO.x + w * .75 - mix(3.6, -3.6, uAwk.x); awS = smoothstep(-.02, .02, x); awF = uAwk.x < .999 ? exp(-sq(x / .20)) + .5 * exp(-sq(x / .8)) : 0.;
            float k = smoothstep(.010 + px, .005, d); awW = k * awS; awD = smoothstep(.028 + px, .018, d) * (1. - k) * awS; awF += (k + .12 * exp(-d * 28.)) * (.80 + .20 * sin(vO.x * 1.9 - uTime * 2.6)) * awS * uAwk.y * (1. + .4 * bk); } } // before: thin amber lines along those seams, creeping up from the tail. After: they stand open and the light inside spills over their edges
        if (kd == 0 || kd == 1) { float e = pow(1. - ndv, 2.6); diffuseColor.rgb = kd == 0 ? mix(mix(uPaint, uPaint2, e * .8), mix(vec3(.66, .31, .038), vec3(1., .62, .20), e), awS) : uAcc; diffuseColor.rgb *= 1. - .62 * awD; }
        skE = vec3(0.); skN = vec2(0.);
        if (uSkin.x > .5 && (kd <= 1 || kd == 12)) { // the living skins. uSkin: which one, how much of it at rest, how much in use, how far it has flowed back
          float sk = uSkin.x, rest = uSkin.y, hot = uSkin.z, ph = uSkin.w, w = vO.y - abs(vO.z) * .55, fine = smoothstep(.060, .014, length(fwidth(vec2(vO.x, w)))), rim = pow(1. - ndv, 3.);
          if (kd == 12) { diffuseColor.rgb = vec3(.01); skE = sk < 1.5 ? vec3(.05, .60, 1.) * (1.6 + 12. * hot) : sk < 2.5 ? mix(vec3(1., .07, .004), vec3(1., .40, .07), hot) * (1.3 + 17. * hot) : vec3(.60, .92, 1.) * (3.2 + 15. * hot); }
          else if (sk < 1.5) { // a thin sheet of sea water running back over the paint, and the light that comes up through it
            vec2 p = vec2(vO.x * .30 + ph, w * .62), n = texture2D(uNorm, vec2(vO.x * .42 + ph, w * .55)).rg - .5; vec4 m = texture2D(uNoise, vec2(vO.x * .13 + ph * .5, w * .22)); skN = n; p += (m.ra - .5) * .16 + n * .02; float c = pow(1. - min(texture2D(uCell, p).r, texture2D(uCell, p * vec2(1., 1.37) + vec2(vO.x * .11 + ph * .5, .37)).r), 9.) * fine, s = smoothstep(.25, .75, m.r);
            if (kd == 0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.004, .060, .105), (.45 + .30 * s) * rest);
            skE = (vec3(.001, .030, .060) * s + vec3(.03, .48, .86) * c * (.30 + 1.3 * s) * 2.2 + vec3(.04, .50, .80) * rim * .7) * rest * (1. + 2.2 * hot); }
          else if (sk < 2.5) { // iron in the fire: plates of scale with the melt glowing between them, from the nose and the wheel arches inwards
            vec2 a2 = vec2(min(abs(vO.x - uAx.x), abs(vO.x - uAx.y)), vO.y - .34); float arch = smoothstep(.34, .06, abs(length(a2) - .40)) * smoothstep(.50, .80, abs(vO.z)), Z = max(smoothstep(uAx.z - 1.15, uAx.z, vO.x), arch), n = texture2D(uNoise, vec2(vO.x * .33, w * .5)).r, T = clamp(rest * .36 * Z + hot * (.34 + .58 * Z) + hot * (n - .5) * .5, 0., 1.25);
            vec4 q = texture2D(uCell, vec2(vO.x * .30, w * .60) + (n - .5) * .10); float e = 1. - smoothstep(.015, .07 + .20 * T, q.r), pulse = .72 + .28 * sin(uTime * (1.6 + 2.4 * q.g) + q.g * 40.); e = mix(.22, e, fine);
            diffuseColor.rgb *= 1. - .80 * smoothstep(.22, .85, T) * (1. - .6 * e); skE = mix(vec3(.85, .025, .002), vec3(1., .34, .045), smoothstep(.25, 1.1, T + .25 * e)) * (e * T * T * 23. + T * T * (.55 + 1.1 * Z)) * pulse; }
          else if (sk < 3.5) { // mother of pearl; in a slide the wash climbs up the flanks
            if (kd == 0) { vec3 ir = .5 + .5 * cos(6.2832 * (ndv * 1.15 + vO.x * .10 + w * .28 + vec3(0., .33, .67))); diffuseColor.rgb *= mix(vec3(1.), .50 + .76 * ir, (.30 + .5 * rim) * rest); }
            float c = pow(1. - texture2D(uCell, vec2(vO.x * .45 + ph, w * 1.0 + .2)).r, 4.) * fine, up = smoothstep(.95 * hot + .10, .25 * hot, w + .35); skE = vec3(.50, .90, 1.) * (rim * (.18 + 3.4 * hot) + (c * 3.2 + .25) * up * hot); }
          else skE = vec3(1., .47, .06) * (.13 + .12 * vNO.y + 2.9 * pow(1. - ndv, 2.2)) * hot * awS; // light from inside, strongest along every edge
        }
        if (kd == 2 && vColor.r < .012) diffuseColor.rgb *= .8 + .4 * step(.5, fract((vO.x + vO.z) * 36.)) * step(.5, fract((vO.x - vO.z + vO.y) * 36.));`,
      surf: 'roughnessFactor = vMt.x; metalnessFactor = vMt.y;',
      
      emis: `if (kd == 4) { float sg = fract(vO.z * 21.), w = fwidth(vO.z * 21.); totalEmissiveRadiance += vec3(1., .038, .012) * (2.6 + 15. * uBrake) * mix(.35 + .95 * smoothstep(.06, .22, sg) * smoothstep(.94, .78, sg), 1., clamp(w * 2., 0., 1.)); } if (kd == 11) totalEmissiveRadiance += vec3(1., .03, .01) * (step(.5, fract(uTime * 3.6)) * step(.05, uWet) * 15. + .4) * (.6 + .4 * step(.3, fract(vO.y * 48.))); if (kd == 5) totalEmissiveRadiance += vec3(.80, .93, 1.) * 9. * uHead * smoothstep(-.02, .30, vFr); if (kd == 6) totalEmissiveRadiance += mix(vec3(1., .22, .03) * .5, (uJet * .72 + .28) * 34., uBoost); if (awF > .004) totalEmissiveRadiance += mix(vec3(1., .48, .07), vec3(1., .74, .34), awW) * awF * 26.; if (awO > .004) totalEmissiveRadiance += vec3(1., .40, .018) * awO * (.5 + 3.2 * uAwk.w * uAwk.w) * (.62 + .38 * pow(.5 + .5 * sin(uTime * 5.2), 3.)); if (uAwk.z > .01 && kd <= 3) { float jt = floor(uTime * 24.), nv = texture2D(uNoise, vec2(vO.x + vO.z * .5, vO.y + vO.z * .6) * .26 + vec2(hash11(jt), hash11(jt + 9.))).r; totalEmissiveRadiance += vec3(.42, .07, 1.) * uAwk.z * (pow(1. - ndv, 3.) * 2.6 + smoothstep(.028, .0, abs(nv - .52)) * 17.); } // lightning under the skin
        totalEmissiveRadiance += skE;
        if (kd == 1 && uGlow > .004) totalEmissiveRadiance += uAcc * uGlow * (.55 + .45 * smoothstep(.2, .9, sin(vO.x * 2.6 + uTime * 9.) * .5 + .5));`,
      out: `if (kd == 8) outgoingLight = vec3(.0015, .002, .0025);
        if (kd == 0) { float px = length(fwidth(vO)); if (px < .006) { vec3 c = floor(vO * 330.); float h = hash21(c.xy + c.z * 7.7), tw = fract(h * 23.7 + dot(normalize(vViewPosition), vec3(9.1, 7.3, 5.9))); outgoingLight += (uPaint2 * .8 + .2) * smoothstep(.965, 1., tw) * smoothstep(.006, .002, px) * (reflectedLight.indirectSpecular + reflectedLight.directSpecular + reflectedLight.directDiffuse) * 1.6; } }`,
      light: `{ vec3 Rw = normalize((vec4(reflect(-geometryViewDir, geometryNormal), 0.) * viewMatrix).xyz); vec3 rl = roadLights(Rw); float pk = uPK * step(.5, isP + float(kd == 3 || kd == 2)); radiance *= uDim; iblIrradiance *= uDim;
        if (pk > .5) radiance = mix(radiance, mirror(Rw, 1.6 + material.roughness * 5.), .8); radiance += rl * .5;
        #ifdef USE_CLEARCOAT
          vec3 Rc = normalize((vec4(reflect(-geometryViewDir, geometryClearcoatNormal), 0.) * viewMatrix).xyz); clearcoatRadiance *= uDim; if (pk > .5) clearcoatRadiance = mirror(Rc, .35) * 1.15; clearcoatRadiance += rl * (1. - .35 * bdK); if (uStu > .01) { clearcoatRadiance += studio(Rc); radiance += studio(Rw) * .35; iblIrradiance += uStu * vec3(1.5, 1.45, 1.4) * (.45 + .55 * dot(Rw, vec3(0., 1., 0.))); }
        #endif
        }`,
      after: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n material.clearcoat *= (kd == 3 || isP > .5) ? 1. : .12;`).replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
        { vec2 w = (texture2D(uNorm, vO.xz * .9 + vO.y * .4).rg - .5) * mix(.012, .035, step(.5, abs(vNO.y))) * uWet; vec3 wb = vec3(w.x, 0., w.y); wb += (uRT * skN.x + (abs(vNO.y) > .5 ? uRR : vec3(0., 1., 0.)) * skN.y) * .34 * uSkin.y; bdK = 0.; float px = length(fwidth(vO)); // beads of rain, and rivulets blown towards the tail
          if (uWet > .05 && px < .012 && (isP > .5 || kd == 3)) { float up = step(.5, abs(vNO.y)); vec2 p = up > .5 ? vO.xz : vO.xy, b = bead(p, 34.) + bead(p + 3.7, 58.) * .7; vec2 q = vec2(p.x * 3. + uTime * (1.2 + 2. * hash11(floor(p.y * 26.))), p.y * 26.); float rv = smoothstep(.62, .9, texture2D(uNoise, vec2(q.x * .06, floor(q.y) * .137)).r * 1.25) * (1. - abs(fract(q.y) - .5) * 2.); b += vec2(0., (fract(q.y) - .5) * 1.6) * rv * .45 * smoothstep(.007, .003, px); float k = uWet * smoothstep(.012, .004, px); bdK = min(length(b), 1.) * k; wb += (uRT * b.x + (up > .5 ? uRR : vec3(0., 1., 0.)) * b.y) * .42 * k; }
          clearcoatNormal = normalize(clearcoatNormal + (viewMatrix * vec4(wb, 0.)).xyz); }`); },
    });
    this.group = new THREE.Group(); this.mesh = new THREE.Mesh(g, m); this.group.add(this.mesh);
    this.far = new THREE.Mesh(farCache[id] ||= coarse(g, 0.055), m); this.far.visible = false; const small = new THREE.Mesh(backCache[id] ||= coarse(g, 0.09), m); small.layers.set(GLASS); /* for the mirror */ this.group.add(small); const sh = new THREE.Mesh(shadeCache[id] ||= coarse(g, 0.08, false), shadeMat); sh.castShadow = true; sh.layers.set(SHADE); this.group.add(this.far, sh); this.ex = g.userData.ex; this.tail = g.userData.tail;
  }
}

// All wheels of all cars share two instanced draws; those of cars far ahead or behind two simpler ones.
export class Wheels {
  constructor(scene, cars) {
    const t = new Builder(), r = new Builder(), T = new Builder(), F = new Builder(); const W2 = 0.42;
    T.mat('#0a0b0c', 0.85, 0, 0, 2).lathe([[0.70, -W2], [0.93, -W2], [1, -W2 * 0.7], [1, W2 * 0.7], [0.93, W2], [0.70, W2]], 16, 'z'); F.mat('#9aa2a6', 0.28, 0.9, 0, 2).lathe([[0.735, W2 * 1.02], [0.66, W2 * 0.8]], 16, 'z').mat('#a3abaf', 0.28, 0.9, 0, 3); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.2832, d = k % 2 ? 0.12 : -0.12, c = Math.cos(a), s = Math.sin(a), C = Math.cos(a + d), S = Math.sin(a + d), w = 0.05; F.quad([c * 0.1 + s * w, s * 0.1 - c * w, W2 * 0.7], [C * 0.69 + S * w, S * 0.69 - C * w, W2 * 0.9], [C * 0.69 - S * w, S * 0.69 + C * w, W2 * 0.9], [c * 0.1 - s * w, s * 0.1 + c * w, W2 * 0.7]); } F.mat('#4b5154', 0.4, 0.8, 0, 5).lathe([[0.70, W2 * 0.3], [0, W2 * 0.31]], 14, 'z').mat('#808890', 0.4, 0.7, 0, 4).lathe([[0.695, W2 * 0.82], [0.11, W2 * 0.66]], 14, 'z');
    t.mat('#0a0b0c', 0.85, 0, 0, 2).lathe([[0.70, -W2], [0.86, -W2 * 1.04], [0.965, -W2 * 0.94], [1, -W2 * 0.72], [1, 0], [1, W2 * 0.72], [0.965, W2 * 0.94], [0.86, W2 * 1.04], [0.70, W2]], 40, 'z');
    r.mat('#9aa2a6', 0.28, 0.9, 0, 2).lathe([[0.71, W2 * 1.0], [0.735, W2 * 1.03], [0.70, W2 * 1.0], [0.66, W2 * 0.8], [0.64, -W2 * 0.7]], 40, 'z'); r.lathe([[0, W2 * 0.72], [0.1, W2 * 0.72], [0.13, W2 * 0.6]], 16, 'z'); r.mat('#ff5a2a', 0.4, 0.3, 0, 2).lathe([[0, W2 * 0.75], [0.055, W2 * 0.75], [0.06, W2 * 0.7]], 12, 'z');
    r.mat('#a3abaf', 0.28, 0.9, 0, 3); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.2832, d = k % 2 ? 0.12 : -0.12; r.beam([Math.cos(a) * 0.1, Math.sin(a) * 0.1, W2 * 0.66], [Math.cos(a + d) * 0.69, Math.sin(a + d) * 0.69, W2 * 0.9], 0.09, 0.055); }
    r.mat('#4b5154', 0.4, 0.8, 0, 5).lathe([[0.56, W2 * 0.3], [0, W2 * 0.31]], 28, 'z'); r.mat('#ff4a1c', 0.5, 0.1, 0.0, 3).at(0.30, 0.36, W2 * 0.36, 0, 0, 0.88).box(0, 0, 0, 0.34, 0.3, 0.16).xf(null); r.mat('#050606', 0.9, 0, 0, 2).lathe([[0.64, -W2 * 0.1], [0, -W2 * 0.12]], 24, 'z');
    r.mat('#808890', 0.4, 0.7, 0, 4).lathe([[0.695, W2 * 0.82], [0.4, W2 * 0.74], [0.11, W2 * 0.66]], 40, 'z');
    const DI = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))';
    this.solid = { value: 0 }; /* 1: nothing is see-through, for the mirror */ const mk = () => patch(new THREE.MeshStandardMaterial({ vertexColors: true }), { key: 'wheel', uniforms: { uSolid: this.solid }, mask: '(vGh.x > .01 ? .25 : 0.)', vPars: 'attribute vec4 aMat, aGh; uniform float uSolid; varying vec4 vMt, vGh; varying vec3 vO;', vMain: 'vMt = aMat; vGh = aGh; vGh.x *= 1. - uSolid; vO = position;', fPars: 'varying vec4 vMt, vGh; varying vec3 vO; float cv;',
      color: `float di = ${DI}; int kd = int(vMt.w + .5); if (vGh.x > .01 && di < vGh.x) discard; cv = 1.;
        if (kd == 3 && di < vGh.y) discard; if (kd == 4) { if (di >= vGh.y) discard; float r = length(vO.xy), a = atan(vO.y, vO.x) + vGh.w, da = abs(fract((a - .876) / 6.2832 + .5) - .5) * 6.2832; cv = clamp(.15 / r, .16, .8); float sheen = .55 + .45 * pow(abs(cos(a - .7)), 6.); // spokes smeared into a veil over the brake
          vec3 back = mix(vec3(.012), vec3(.10, .105, .11), smoothstep(.57, .55, r)); back = mix(back, vec3(.75, .07, .015), smoothstep(.36, .30, da) * smoothstep(.31, .34, r) * smoothstep(.62, .59, r)); diffuseColor.rgb = mix(back, vec3(.17, .185, .195) * sheen, cv * .85) * (.8 + .2 * smoothstep(.02, .0, abs(abs(r - .60) - .03))); }`,
      surf: 'roughnessFactor = vMt.x; metalnessFactor = kd == 4 ? .35 : vMt.y;', emis: 'if (kd == 5 || kd == 4) { float r = length(vO.xy); totalEmissiveRadiance += vec3(1., .20, .025) * vGh.z * vGh.z * 7. * smoothstep(.57, .50, r) * smoothstep(.16, .34, r) * (kd == 4 ? 1. - cv * .7 : 1.); }' });
    const n = cars * 4, mt = mk(), make = (b, mat) => { const m = new THREE.InstancedMesh(b.build(), mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; }; this.t = make(t, mt); this.r = make(r, mt); this.ft = make(T, mt); this.fr = make(F, mt); this.sh = new THREE.InstancedMesh(T.build(), shadeMat, n); this.sh.frustumCulled = false; this.sh.castShadow = true; this.sh.layers.set(SHADE); scene.add(this.sh); this.all = new Float32Array(n * 16); this.way = new Float32Array(cars);
    this.G = new Float32Array(n * 4); const gh = () => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.gh = gh(); this.gf = gh(); for (const [m, a] of [[this.t, this.gh], [this.r, this.gh], [this.ft, this.gf], [this.fr, this.gf]]) m.geometry.setAttribute('aGh', a); this.r.instanceMatrix = this.t.instanceMatrix; this.fr.instanceMatrix = this.ft.instanceMatrix; this.sh.instanceMatrix = new THREE.InstancedBufferAttribute(this.all, 16).setUsage(THREE.DynamicDrawUsage); this.o = new THREE.Object3D(); this.m = new THREE.Matrix4();
    this.ga = new THREE.InstancedBufferAttribute(this.G, 4).setUsage(THREE.DynamicDrawUsage); for (const b of [T, F]) { const m = make(b, mt); m.geometry.setAttribute('aGh', this.ga); m.instanceMatrix = this.sh.instanceMatrix; m.layers.set(GLASS); } // the mirror shows the plain wheels of every car
  }
  // i: car index, mat: car matrix, spin angle, steer angle, comp[4] suspension travel, v: speed, hot: brake temperature 0..1
  set(i, S, mat, spin, steer, comp, v = 0, hot = 0) {
    const o = this.o, G = this.G, bl = clamp((Math.abs(v) - 7) / 15); for (let k = 0; k < 4; k++) { const fr = k < 2, sd = k & 1 ? 1 : -1, ax = fr ? 0 : 1, w = S.wS.reduce((p, q) => (Math.abs(q[0] - S.ax[ax]) < Math.abs(p[0] - S.ax[ax]) ? q : p))[1], r = S.wr[ax], tw = S.tw[ax], a = sd > 0 ? -spin : spin;
      o.position.set(S.ax[ax], r + Math.min(comp[k], S.room ? S.room[ax] : 1), sd * (w - tw * 0.5 - 0.005)); o.rotation.set(0, (fr ? -steer : 0) + (sd > 0 ? 0 : Math.PI), a, 'YXZ'); o.scale.set(r, r, tw / 0.88); o.updateMatrix(); this.m.multiplyMatrices(mat, o.matrix).toArray(this.all, (i * 4 + k) * 16); const g = (i * 4 + k) * 4; G[g + 1] = bl; G[g + 2] = hot * (fr ? 1 : 0.55); G[g + 3] = a % 6.283185; }
  }
  ghost(i, v) { for (let k = 0; k < 4; k++) this.G[(i * 4 + k) * 4] = v; }
  // way: how far each car is from the eye. The near ones go into the full set, the others into the plain one.
  flush(eye, L) {
    const A = [0, 0], M = [this.t.instanceMatrix.array, this.ft.instanceMatrix.array], H = [this.gh.array, this.gf.array]; L.forEach((c, i) => { if (c.out) return; const d = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z), f = (this.way[i] = d > (this.way[i] ? 24 : 27) ? 1 : 0), a = i * 64, g = i * 16; M[f].set(this.all.subarray(a, a + 64), A[f] * 64); H[f].set(this.G.subarray(g, g + 16), A[f] * 16); A[f]++; });
    this.t.count = this.r.count = A[0] * 4; this.ft.count = this.fr.count = A[1] * 4; this.ft.visible = this.fr.visible = A[1] > 0; this.t.visible = this.r.visible = A[0] > 0; for (const a of [this.t.instanceMatrix, this.ft.instanceMatrix, this.sh.instanceMatrix, this.gh, this.gf, this.ga]) a.needsUpdate = true;
  }
}

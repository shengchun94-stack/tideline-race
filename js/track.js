// The circuit. World axes: +x east, +y up, +z south. A path is a list of samples 2 m apart.
// Path A crosses the bridge (laps 1 and 3); path B dives across the drained bay floor (lap 2).
import { clamp, lerp, smooth, mod } from './util.js';

export const STEP = 2;

// x, z, y, half width
const MAIN = [
  [0, 0, 34, 11], [110, 0, 34, 10.5], [220, 0, 33.5, 10.5], [330, 0, 33, 10.5], [440, 0, 32, 10.5],
  [540, 14, 31, 10.5], [566, 105, 30, 10.5], [540, 205, 30, 10], [556, 310, 31, 10], [582, 410, 34, 10],
  [520, 505, 38, 9.5], [405, 520, 43, 9.5], [310, 455, 48, 9.5], [215, 385, 52, 9.5], [105, 395, 55, 9.5],
  [30, 480, 59, 9.5], [-50, 575, 61, 9.5], [-170, 615, 62, 9.5], [-300, 608, 62, 9.5], [-430, 588, 61, 9.5],
  [-550, 598, 57, 9.5], [-655, 668, 51, 9.5], [-775, 676, 43, 9.5], [-872, 600, 32, 9.5], [-960, 505, 20, 9.5],
  [-1060, 425, 10, 9.5], [-1175, 370, 7.5, 9.5], [-1295, 325, 9, 9.5], [-1400, 245, 13, 10], [-1452, 140, 18, 10.5],
  [-1438, 35, 23, 10.5], [-1360, -22, 28, 10.5], [-1270, 0, 32.5, 10.5], [-1190, 0, 34, 10.5], [-1100, 0, 35, 10.5],
  [-1000, 0, 37, 10.5], [-900, 0, 39, 10.5], [-800, 0, 41, 10.5], [-700, 0, 42.5, 10.5], [-600, 0, 42.5, 10.5],
  [-500, 0, 41, 10.5], [-400, 0, 39, 10.5], [-300, 0, 37, 10.5], [-200, 0, 35, 10.5], [-100, 0, 34, 11],
];

// Bay floor branch, spliced onto the main loop at both ends.
const BRANCH = [
  [-1215, 2, 33.4, 10.5], [-1160, 20, 29, 11], [-1105, 62, 19, 11], [-1050, 118, 6, 11], [-985, 165, -7, 11],
  [-900, 186, -16, 12], [-800, 170, -20.5, 12], [-700, 128, -22, 12], [-600, 112, -22, 12], [-500, 140, -21.5, 12],
  [-410, 186, -20, 12], [-320, 190, -15, 11.5], [-248, 146, -4, 11], [-190, 86, 12, 11], [-134, 34, 26, 11],
  [-86, 6, 33, 11],
];

function bspline(pts, closed) {
  const out = [], n = pts.length, seg = closed ? n : n - 3, sub = 48;
  for (let i = 0; i < seg; i++) {
    const a = pts[mod(i - (closed ? 1 : 0), n)], b = pts[mod(i + (closed ? 0 : 1), n)];
    const c = pts[mod(i + (closed ? 1 : 2), n)], d = pts[mod(i + (closed ? 2 : 3), n)];
    for (let j = 0; j < sub; j++) {
      const t = j / sub, t2 = t * t, t3 = t2 * t;
      const w0 = (1 - 3 * t + 3 * t2 - t3) / 6, w1 = (4 - 6 * t2 + 3 * t3) / 6;
      const w2 = (1 + 3 * t + 3 * t2 - 3 * t3) / 6, w3 = t3 / 6;
      out.push([0, 1, 2, 3].map((k) => a[k] * w0 + b[k] * w1 + c[k] * w2 + d[k] * w3));
    }
  }
  return out;
}

function resample(raw, closed) {
  const pts = closed ? [...raw, raw[0]] : raw;
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const len = L[L.length - 1], n = Math.round(len / STEP), out = [];
  let k = 0;
  for (let i = 0; i < (closed ? n : n + 1); i++) {
    const s = (i / n) * len;
    while (k < L.length - 2 && L[k + 1] < s) k++;
    const t = (s - L[k]) / (L[k + 1] - L[k] || 1);
    out.push([0, 1, 2, 3].map((q) => lerp(pts[k][q], pts[k + 1][q], t)));
  }
  return out;
}

const FAST = 0.7, LATE = 45; // the rivals on the one-way roads: how much of the speed that the plain line allows they carry through a tight bend, where they slide with the brake as the player does, and how hard they brake for it (m/s²)
export class Path {
  constructor(pts, name, o = {}) { // open: a road from here to there instead of a circuit. soft: how far the curvature is smoothed, room: what the racing line keeps from the edge
    this.name = name; this.open = !!o.open; const soft = o.soft || 12;
    const n = (this.n = pts.length), at = (i) => (this.open ? clamp(i, 0, n - 1) : mod(i, n));
    this.len = (this.open ? n - 1 : n) * STEP;
    const F = () => new Float32Array(n);
    Object.assign(this, { x: F(), y: F(), z: F(), hw: F(), tx: F(), ty: F(), tz: F(), rx: F(), ry: F(), rz: F(), k: F(), line: F(), vmax: F() });
    for (let i = 0; i < n; i++) { this.x[i] = pts[i][0]; this.z[i] = pts[i][1]; this.y[i] = pts[i][2]; this.hw[i] = pts[i][3]; }
    const h = F();
    for (let i = 0; i < n; i++) {
      const a = at(i - 1), b = at(i + 1);
      let dx = this.x[b] - this.x[a], dy = this.y[b] - this.y[a], dz = this.z[b] - this.z[a];
      const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      this.tx[i] = dx; this.ty[i] = dy; this.tz[i] = dz; h[i] = Math.atan2(dz, dx);
    }
    const kr = F();
    for (let i = 0; i < n; i++) {
      let d = h[at(i + 2)] - h[at(i - 2)];
      if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      kr[i] = d / (4 * STEP);
    }
    for (let i = 0; i < n; i++) { // smoothed curvature drives banking
      let s = 0, w = 0;
      for (let j = -soft; j <= soft; j++) { const q = soft + 1 - Math.abs(j); s += kr[at(i + j)] * q; w += q; }
      this.k[i] = s / w;
    }
    for (let i = 0; i < n; i++) {
      const bank = o.level ? 0 : clamp(this.k[i] * 13, -0.14, 0.14); // right turn (k>0) lowers the right edge
      const hx = Math.cos(h[i]), hz = Math.sin(h[i]);
      const c = Math.cos(bank), s = Math.sin(bank);
      this.rx[i] = -hz * c; this.rz[i] = hx * c; this.ry[i] = -s;
    }
    this.raceLine(o.room || 3.2, o.open ? [[10, 200], [6, 260], [4, 260]] : [[10, 420]]);
  }

  // Relaxation racing line, then a forward/backward pass for target speed.
  raceLine(room, passes) {
    const n = this.n, d = new Float32Array(n), at = (i) => (this.open ? clamp(i, 0, n - 1) : mod(i, n));
    for (const [m, times] of passes) for (let it = 0; it < times; it++) {
      for (let q = 0; q < n; q++) {
        const i = it & 1 ? n - 1 - q : q, a = at(i - m), b = at(i + m);
        const ax = this.x[a] + this.rx[a] * d[a], az = this.z[a] + this.rz[a] * d[a];
        const bx = this.x[b] + this.rx[b] * d[b], bz = this.z[b] + this.rz[b] * d[b];
        const t = ((ax + bx) / 2 - this.x[i]) * this.rx[i] + ((az + bz) / 2 - this.z[i]) * this.rz[i];
        const lim = this.hw[i] - room;
        d[i] = clamp(lerp(d[i], t, 0.6), -lim, lim);
      }
    }
    this.line.set(d);
    const X = (i) => this.x[at(i)] + this.rx[at(i)] * d[at(i)], Z = (i) => this.z[at(i)] + this.rz[at(i)] * d[at(i)];
    const v = this.vmax;
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(Z(i) - Z(i - 5), X(i) - X(i - 5)), b = Math.atan2(Z(i + 5) - Z(i), X(i + 5) - X(i));
      let t = b - a; if (t > Math.PI) t -= Math.PI * 2; if (t < -Math.PI) t += Math.PI * 2;
      const k = Math.abs(t) / (5 * STEP);
      v[i] = Math.min(95, Math.sqrt(33 / Math.max(k, 1e-4)));
    }
    if (this.open) { const f = (this.vfast = new Float32Array(n)); for (let i = 0; i < n; i++) { let k = 0; for (let j = -6; j <= 6; j += 2) k = Math.max(k, Math.abs(this.k[at(i + j)])); f[i] = Math.min(95, v[i] * (1 + (FAST - 1) * smooth(1 / 60, 1 / 34, k))); } for (let p = 0; p < 2; p++) for (let i = n - 2; i >= 0; i--) f[i] = Math.min(f[i], Math.sqrt(f[i + 1] * f[i + 1] + 2 * LATE * STEP)); } // the same road for a driver who takes its tight bends in a braked slide
    for (let p = 0; p < 2; p++) for (let i = n - 1; i >= 0; i--) { const j = at(i + 1); v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * 20 * STEP)); }
  }

  wrap(s) { return this.open ? clamp(s, 0, this.len - 1e-3) : mod(s, this.len); }

  // Centre line, basis and width at distance s, offset d to the right.
  at(s, d = 0, o = {}) {
    const f = this.wrap(s) / STEP, i = Math.floor(f) % this.n, j = (i + 1) % this.n, t = f - Math.floor(f);
    o.rx = lerp(this.rx[i], this.rx[j], t); o.ry = lerp(this.ry[i], this.ry[j], t); o.rz = lerp(this.rz[i], this.rz[j], t);
    o.x = lerp(this.x[i], this.x[j], t) + o.rx * d;
    o.y = lerp(this.y[i], this.y[j], t) + o.ry * d;
    o.z = lerp(this.z[i], this.z[j], t) + o.rz * d;
    o.tx = lerp(this.tx[i], this.tx[j], t); o.ty = lerp(this.ty[i], this.ty[j], t); o.tz = lerp(this.tz[i], this.tz[j], t);
    o.hw = lerp(this.hw[i], this.hw[j], t); o.k = lerp(this.k[i], this.k[j], t); o.i = i;
    return o;
  }
  sample(arr, s) { const f = this.wrap(s) / STEP, i = Math.floor(f) % this.n, t = f - Math.floor(f); return lerp(arr[i], arr[(i + 1) % this.n], t); }

  // Nearest point on the path. Pass the previous s to search locally.
  project(x, z, hint = -1, o = {}) {
    const n = this.n; let best = 1e18, bi = 0;
    const test = (i) => { const dx = x - this.x[i], dz = z - this.z[i], q = dx * dx + dz * dz; if (q < best) { best = q; bi = i; } };
    if (hint < 0) for (let i = 0; i < n; i++) test(i);
    else { const c = Math.round(hint / STEP); for (let q = -26; q <= 26; q++) test(this.open ? clamp(c + q, 0, n - 1) : mod(c + q, n)); }
    const hx = this.tx[bi], hz = this.tz[bi], hl = Math.hypot(hx, hz);
    const along = ((x - this.x[bi]) * hx + (z - this.z[bi]) * hz) / (hl * hl);
    o.s = this.wrap(bi * STEP + clamp(along, -STEP, STEP));
    const c = this.at(o.s, 0, this._c || (this._c = {}));
    const rl = Math.hypot(c.rx, c.rz);
    o.d = ((x - c.x) * c.rx + (z - c.z) * c.rz) / rl;
    o.hw = c.hw; o.dist2 = best;
    return o;
  }
}

function build() {
  const main = resample(bspline(MAIN, true), true);
  // Rotate so sample 0 sits exactly on the finish line (x = 0, first straight).
  let b0 = 0, bd = 1e9;
  main.forEach((p, i) => { const q = Math.hypot(p[0], p[1]); if (q < bd) { bd = q; b0 = i; } });
  const A = [...main.slice(b0), ...main.slice(0, b0)];
  const find = (x, zmax) => { let r = 0, m = 1e9; A.forEach((p, i) => { if (Math.abs(p[1]) < zmax && p[0] < 0) { const q = Math.abs(p[0] - x); if (q < m) { m = q; r = i; } } }); return r; };
  const f = find(-1262, 6), g = find(-46, 4), h = 24;
  const ctrl = [A[f - h], A[f - h / 2], A[f], A[f + h / 2].map((v, k) => lerp(v, BRANCH[0][k], 0.5)), ...BRANCH, A[g], A[g + h / 2 | 0], A[Math.min(A.length - 1, g + h - 2)]];
  const br = bspline(ctrl, false);
  // Drop the part of the branch that still runs on the main road.
  const i0 = br.findIndex((p) => p[0] > A[f][0]);
  let i1 = br.length - 1; while (br[i1][0] > A[g][0]) i1--;
  const B = [...A.slice(0, f), ...br.slice(i0, i1 + 1), ...A.slice(g)];
  const pB = resample(B, true);
  return { A: new Path(A, 'A'), B: new Path(pB, 'B') };
}

export const { A: pathA, B: pathB } = build();

// Named stretches, as distances along path A (and B where noted).
const sAt = (path, x, z) => path.project(x, z).s;
export const Z = {
  tunnel0: sAt(pathA, -195, 610), tunnel1: sAt(pathA, -540, 597),
  causeway0: sAt(pathA, -1020, 465), causeway1: sAt(pathA, -1330, 300),
  hair0: sAt(pathA, -1400, 245), hair1: sAt(pathA, -1290, -8),
  bridge0: sAt(pathA, -1150, 0), bridge1: sAt(pathA, -150, 0),
  tower0: sAt(pathA, -870, 0), tower1: sAt(pathA, -430, 0),
  fork: sAt(pathA, -1262, 0), merge: sAt(pathA, -46, 0),
  bFork: sAt(pathB, -1262, 0), bMerge: sAt(pathB, -46, 0),
  bWreck0: sAt(pathB, -742, 146), bWreck1: sAt(pathB, -610, 112),
  bBones: sAt(pathB, -905, 186), bRing: sAt(pathB, -455, 165),
  cliff0: sAt(pathA, 440, 520), cliff1: sAt(pathA, -900, 570), corniche: sAt(pathA, -600, 632),
  city1: sAt(pathA, 560, 440), swell: sAt(pathA, 160, 385),
};
// While the bay ramp still shares the deck its camber follows the main road, so the surfaces meet flush.
{
  const A = pathA, B = pathB, q = {}, c = {}, h = (x, z, s) => { A.project(x, z, s, q); return A.at(q.s, q.d, c).y; };
  for (const [s0, s1, w0, w1] of [[Z.bFork, Z.bFork + 112, Z.bFork + 50, Z.bFork + 110], [Z.bMerge - 74, Z.bMerge + 60, Z.bMerge - 26, Z.bMerge - 72]]) for (let i = Math.ceil(s0 / STEP); i * STEP < s1; i++) {
    const L = Math.hypot(B.rx[i], B.rz[i]), ux = B.rx[i] / L, uz = B.rz[i] / L, hint = A.project(B.x[i], B.z[i], -1, q).s, m = (h(B.x[i] + ux * 4, B.z[i] + uz * 4, hint) - h(B.x[i] - ux * 4, B.z[i] - uz * 4, hint)) / 8;
    const k = lerp(m, B.ry[i] / L, smooth(w0, w1, i * STEP)), n = Math.hypot(1, k); B.rx[i] = ux / n; B.rz[i] = uz / n; B.ry[i] = k / n;
  }
}
export const BRIDGE = { x0: -1150, x1: -150, seg: 10, count: 100, towers: [-870, -430], z: 13.2, gap0: -232, gap1: -160 };
export { smooth };

// ---- the mountain road: one run downhill in three parts, drawn as straights and arcs ----
// S: length, grade. R, L: angle in degrees, radius, grade.
const S_ = (l, g) => [0, l, g], R_ = (a, r, g) => [1 / r, (a * Math.PI * r) / 180, g], L_ = (a, r, g) => [-1 / r, (a * Math.PI * r) / 180, g];
const PLAN = [
  // upper part: fast bends in the forest, the first hairpins, and a bend that tightens half way round
  S_(330, 0.03), R_(38, 130, 0.06), S_(60, 0.07), L_(62, 95, 0.07), S_(70, 0.07), R_(44, 110, 0.07), S_(150, 0.08), L_(172, 19, 0.04), S_(120, 0.07), R_(64, 60, 0.07), S_(30, 0.06), L_(58, 62, 0.07), S_(130, 0.08), R_(168, 18, 0.04), S_(95, 0.07), L_(52, 75, 0.07), S_(45, 0.07),
  'trick', R_(34, 90, 0.07), R_(92, 21, 0.05), S_(110, 0.08), L_(96, 27, 0.05), S_(80, 0.07), R_(44, 52, 0.06), S_(16, 0.06), L_(70, 44, 0.06), S_(16, 0.06), R_(58, 48, 0.06), S_(120, 0.07), 'cut',
  // middle part: one bend after another, then a road that leans left before it doubles back to the right
  R_(48, 46, 0.06), S_(14, 0.06), L_(78, 40, 0.06), S_(12, 0.06), R_(82, 38, 0.06), S_(12, 0.06), L_(74, 36, 0.06), S_(14, 0.06), R_(62, 40, 0.06), S_(130, 0.08), 'trick', L_(20, 60, 0.07), S_(16, 0.07), R_(150, 17, 0.03), S_(85, 0.07), L_(88, 27, 0.05), S_(28, 0.06), R_(84, 26, 0.05), S_(28, 0.06), L_(122, 22, 0.05), S_(135, 0.08), R_(176, 17, 0.03), S_(90, 0.07), 'trick', L_(66, 44, 0.06), S_(26, 0.06), L_(84, 21, 0.04), S_(70, 0.07),
  R_(74, 30, 0.05), S_(14, 0.05), L_(98, 26, 0.05), S_(14, 0.05), R_(104, 25, 0.05), S_(14, 0.05), L_(92, 28, 0.05), S_(90, 0.07), 'cut',
  // lower part: a ladder of hairpins, then the run down to the valley
  R_(82, 60, 0.07), S_(76, 0.08), { hw: 7.7 }, S_(14, 0.08), R_(172, 21, 0.03), S_(108, 0.08), L_(178, 21, 0.03), S_(110, 0.08), R_(178, 21, 0.03), S_(110, 0.08), L_(178, 21, 0.03), S_(100, 0.08), R_(178, 21, 0.03), S_(100, 0.08), L_(176, 21, 0.03), { hw: 6.6 }, S_(130, 0.08), R_(46, 110, 0.07), S_(40, 0.06), L_(58, 85, 0.06), S_(150, 0.08), R_(108, 23, 0.04), S_(60, 0.05), L_(76, 38, 0.05), S_(80, 0.06), 'trick', R_(26, 80, 0.06), R_(84, 22, 0.04), S_(30, 0.05), L_(96, 26, 0.05), S_(330, 0.03), 'end', S_(340, 0.005),
];
function course(plan, name, o) { // far from the harbour and from each other, so no world ever shows in another. o: x, z, y where it begins, hw half the width, more: extra width in tight bends
  const raw = [], mark = { cuts: [], tricks: [], bends: [], works: [], end: 0 }, R = [], up = []; let { x, z, y } = o, h = 0, s = 0, hw = o.hw, g = o.g, tag = '', base = o.hw, rough = 0;
  for (const q of plan) {
    if (q === 'cut') mark.cuts.push(s); else if (q === 'trick') mark.tricks.push(s); else if (q === 'end') mark.end = s; else if (typeof q === 'string') tag = q; // 'gas' or 'brake': how the next bend wants to be taken
    else if (!Array.isArray(q)) { if (q.hw) base = q.hw; if (q.rough !== undefined) rough = q.rough; if (q.step) up.push([s, q.step]); if (q.kind) mark.works.push({ ...q, s: s + (q.at || 0) }); } // from here on: another width, another surface; or a machine that stands here (js/works.js)
    else { const [k, len, grade, on] = q, n = Math.round(len * 2), d = len / n; if (tag && k) { mark.bends.push({ s0: s, s1: s + len, how: tag, k }); tag = ''; } else if (on) { const b = mark.bends[mark.bends.length - 1]; if (b && Math.abs(b.s1 - s) < 0.01) { b.s1 = s + len; b.apex ??= s; } } /* on: still the same bend, and the first such piece is its tight middle */ for (let i = 0; i < n; i++) { raw.push([x, z, y + rough * (Math.sin(s * 0.47) + 0.8 * Math.sin(s * 0.71 + 1)) * 0.7, hw]); h += k * d; x += Math.cos(h) * d; z += Math.sin(h) * d; g += (grade - g) * 0.03 * d; y -= g * d; hw += (base + o.more * smooth(1 / 60, 1 / 24, Math.abs(k)) - hw) * 0.07 * d; s += d; R.push(rough); } }
  }
  raw.push([x, z, y, hw]); const p = new Path(resample(raw, false), name, { open: true, soft: 5, room: o.room, level: o.level }); if (R.some(Boolean)) { p.rough = new Float32Array(p.n); let r = 0; for (let i = 0; i < p.n; i++) { r += ((R[Math.min(R.length - 1, Math.round((i / (p.n - 1)) * R.length))] || 0) - r) * 0.12; p.rough[i] = r; } } for (const [a, dy] of up) for (let i = 0; i < p.n; i++) if (i * STEP > a) p.y[i] += dy; /* the road goes on higher or lower from here: only a lift, or a fall, leads there */ return Object.assign(p, mark, { start: 90 }); // a few places on the way: where the parts begin, where the road deceives, and the lines
}
export const pathP = course(PLAN, 'P', { x: 6000, z: 0, y: 470, hw: 6.6, more: 1.3, g: 0.03, room: 2.3 });

// ---- the training ground: flat and wide. Two parts of evenly spaced bends that repeat one technique each, then a third that is simply a good road ----
const arc = (a, r) => (a > 0 ? R_(a, r, 0) : L_(-a, r, 0)), G = (a, r) => ['gas', arc(a, r)], go = (l) => S_(l, 0);
const point = (a, r, w = 30, e = 64, o = 22) => { const q = Math.sign(a); return [arc(q * w, e), [...arc(a - q * (w + o), r), 1], [...arc(q * o, e), 1]]; }, K = (...a) => ['brake', ...point(...a)]; // a hairpin with a point: it bends gently (w degrees of radius e), turns hard in the middle (r) and opens again. One even circle looked fat and had no apex
const DRILL = [ // the radii are not for looks: on full throttle a slide needs about 130 m at top speed and 120 m after a slow bend, so every 'gas' bend is at least that wide
  go(320), ...G(70, 170), go(190), ...G(-70, 170), go(190), ...G(75, 155), go(190), ...G(-75, 155), go(190), ...G(80, 140), go(190), ...G(-80, 140), go(170), 'cut', // on the throttle: six sweeping bends
  go(150), ...K(180, 17), go(286), ...K(-180, 17), go(286), ...K(180, 15), go(286), ...K(-180, 15), go(286), ...K(180, 13), go(286), ...K(-180, 13), go(160), 'cut', // on the brake: six hairpins, two of each size
  // a real road: no two bends alike, nothing says how to take them, and both techniques are needed
  go(200), R_(76, 150, 0), go(60), L_(134, 88, 0), go(212), ...point(174, 15), go(104), L_(44, 130, 0), go(24), R_(70, 80, 0), go(20), L_(92, 60, 0), go(210), R_(96, 26, 0), go(150), R_(58, 170, 0), go(38), ...point(-170, 17), go(160), R_(118, 100, 0), go(40), L_(52, 75, 0), go(350), 'end', go(340),
];
export const pathT = course(DRILL, 'T', { x: 6000, z: 6000, y: 60, hw: 10, more: 0.4, g: 0, room: 2.6, level: true });

// ---- the rusty anchorage: an old dockyard full of machines that never stopped. Wide quays, narrow lanes between containers, a dry dock ----
const DOCK = [
  // the old quay: belts in the road, anchors that swing across it
  go(170), { kind: 'belt', len: 76, lanes: [-1, 1] }, go(112), { kind: 'shift', dir: 1 }, go(78), R_(60, 120, 0), go(75), { kind: 'magnet', side: 1, ph: 0.3 }, go(65), L_(100, 75, 0), go(76), { kind: 'anchor', ph: 0 }, go(84), { kind: 'anchor', ph: 0.36 }, go(84), { kind: 'anchor', ph: 0.7 }, go(96), R_(170, 20, 0), { rough: 0.035 }, go(52), { kind: 'rails' }, { kind: 'wagon', dir: 1, ph: 0 }, go(48), { kind: 'rails' }, { kind: 'wagon', dir: -1, ph: 0.2 }, go(76), L_(130, 40, 0),
  go(80), { kind: 'belt', len: 60, lanes: [1, -1] }, go(108), { kind: 'press', ph: 0.1 }, go(42), R_(90, 55, 0), go(52), { kind: 'post', ph: 0 }, go(48), L_(62, 90, 0), go(70), { kind: 'anchor', ph: 0.5 }, go(80), R_(62, 48, 0), go(38), { kind: 'press', ph: 0.5 }, go(32), { kind: 'press', ph: 0.36 }, go(30), 'cut',
  // the lanes between the containers: narrow and worn, with blocks that slide out and gates that change sides
  { hw: 5.4, rough: 0.055 }, go(110), R_(90, 28, 0), go(48), { kind: 'block', side: 1, ph: 0 }, go(46), { kind: 'block', side: -1, ph: 0.5 }, go(46), L_(90, 26, 0), { hw: 6.2 }, go(76), { kind: 'gate', ph: 0 }, go(84), { hw: 5.6 }, R_(172, 18, 0), go(66), { kind: 'block', side: -1, ph: 0.2 }, go(74), L_(82, 36, 0), go(20), R_(70, 34, 0), go(20), L_(70, 34, 0), { hw: 6.2 }, go(70), { kind: 'gate', ph: 0.5 }, go(66), { hw: 5.4 }, { kind: 'block', side: 1, ph: 0.7 }, go(60), L_(90, 30, 0),
  go(60), { kind: 'rails' }, go(23), { kind: 'press', ph: 0.3, T: 3.6 }, go(23), { kind: 'rails' }, go(50), R_(90, 24, 0), { hw: 6.2 }, go(70), { kind: 'gate', ph: 0.25 }, go(80), { hw: 5.4 }, { kind: 'block', side: -1, ph: 0.4 }, go(56), { kind: 'block', side: 1, ph: 0.9 }, go(60), L_(90, 38, 0), go(48), { kind: 'post', ph: 0.4, T: 5.2 }, go(42), 'cut',
  // down into the dry dock, round the ship, out again and over the open bridge
  { hw: 8, rough: 0.03 }, S_(140, 0.075), go(46), { kind: 'vent', d: -3.6, ph: 0 }, go(38), { kind: 'vent', d: 3.4, ph: 0.4 }, go(38), { kind: 'vent', d: 0, ph: 0.75 }, go(38), { kind: 'vent', d: -3.8, ph: 0.2 }, go(38), { kind: 'vent', d: 3.6, ph: 0.6 }, go(60), L_(75, 80, 0), go(30), { kind: 'shot', ph: 0.2, len: 74 }, S_(140, -0.075), { rough: 0.02 }, go(50), { kind: 'belt', len: 60, lanes: [1, -1] }, go(120), { kind: 'anchor', ph: 0.2 }, go(80), { kind: 'anchor', ph: 0.65 }, go(110), R_(165, 20, 0),
  go(60), { kind: 'shift', dir: -1, len: 50 }, go(150), { kind: 'bridge' }, go(168), { kind: 'press', ph: 0 }, go(36), { kind: 'press', ph: 0.86 }, go(56), L_(66, 100, 0), go(60), R_(66, 70, 0), go(56), { kind: 'post', ph: 0.7 }, go(54), L_(168, 19, 0), go(80), { kind: 'anchor', ph: 0.1 }, go(54), { kind: 'magnet', side: -1, ph: 0.6 }, go(56), R_(98, 62, 0), go(80), { kind: 'belt', len: 90, lanes: [1, 1] }, go(132), { kind: 'shot', ph: 0, len: 70 }, go(168), 'end', go(340),
];
export const pathD = course(DOCK, 'D', { x: 6000, z: 12000, y: 12, hw: 8.4, more: 1.2, g: 0, room: 2.4, level: true }); // a quay is flat: a tilted bend would dip under it

// ---- a dream: one run through things that make no sense, high above the clouds. What they do is in js/dream.js ----
const sharp = (a, r, was, lead, back = 0, mid = 20) => { // a tight bend of radius r that turns too far by `back` degrees and then swings back. Straights fill up the road that a bend of radius `was` would take: nothing behind it moves along the road
  const g = Math.sign(a), arc = (q, m) => (q * Math.PI * m) / 180, turn = (q, m) => (q > 0 ? R_(q, m, 0) : L_(-q, m, 0)), A1 = Math.abs(a) + back, rest = arc(Math.abs(a), was) - lead - arc(A1, r) - (back ? mid + arc(back, 60) : 0); if (rest < 0) throw new Error('no room for this bend');
  return [go(lead), turn(g * A1, r), ...(back ? [go(mid), turn(-g * back, 60)] : []), go(rest)];
};
const NAP = [
  // 數羊: a bed as long as a street, a test nobody studied for, and a piano
  S_(150, 0.02), S_(50, 0), { kind: 'sheep', dir: 1, ph: 0 }, go(56), { kind: 'sheep', dir: -1, ph: 0.2 }, go(56), { kind: 'sheep', dir: 1, ph: 0.45 }, go(62), ...sharp(70, 34, 150, 36, 40, 24), go(56), { kind: 'pillow', d: -4.6 }, go(44), { kind: 'pillow', d: 4.6 }, go(44), { kind: 'pillow', d: 0 }, go(96), ...sharp(-96, 30, 95, 26, 32, 20), go(56), { kind: 'sheep', dir: -1, ph: 0.6 }, go(48), { kind: 'sheep', dir: 1, ph: 0.1 }, go(64),
  { kind: 'exam', q: 0 }, go(150), { kind: 'exam', q: 1 }, go(150), { kind: 'exam', q: 2 }, go(84), R_(64, 130, 0), go(46), { kind: 'piano', len: 495 }, go(495), go(44), 'cut',
  // 垃圾車來了: through the lorry, up the lift, backwards past the camera, and an advertisement
  go(84), { kind: 'truck', len: 48 }, go(48), go(96), ...sharp(-78, 32, 120, 20, 42, 20), go(40), { kind: 'pearl', dir: 1, ph: 0 }, go(44), { kind: 'pearl', dir: -1, ph: 0.3 }, go(44), { kind: 'pearl', dir: 1, ph: 0.6 }, go(90), { kind: 'lift' }, go(15), { step: 40 }, go(66), ...sharp(112, 26, 64, 20), go(52), { kind: 'back', len: 430 }, go(150), L_(50, 180, 0), go(123), { kind: 'cam' }, go(20), go(74), { kind: 'sheep', dir: 1, ph: 0.3 }, go(56), { kind: 'ad' }, go(150), 'cut',
  // 媽媽來了: down the drain, a bath, a wash, a blow-dry, the cat, and what mother has in her hand
  R_(52, 150, 0), go(100), { kind: 'loo' }, go(40), { step: -36 }, go(56), { kind: 'duck', row: [-5, 0.5, 5.6] }, go(42), { kind: 'duck', row: [-6.4, -2, 3.2] }, go(42), { kind: 'duck', row: [-3.4, 2.6, 6.6] }, go(72), { kind: 'drum', len: 280 }, go(70), { kind: 'sock', ph: 0 }, go(50), { kind: 'sock', ph: 0.3 }, go(50), { kind: 'sock', ph: 0.7 }, go(110), go(180), L_(165, 30, 0), { kind: 'dryer', len: 84 }, go(84), go(12), { kind: 'cat', len: 72 }, go(72), go(110), ...sharp(80, 30, 110, 14, 44, 18),
  go(56), { kind: 'slipper', ph: 0 }, go(78), { kind: 'slipper', ph: 0.4 }, go(78), { kind: 'slipper', ph: 0.75 }, go(84), ...sharp(-56, 52, 130, 24), go(70), { kind: 'sheep', dir: 1, ph: 0.5 }, go(250), 'end', go(340),
];
export const pathN = course(NAP, 'N', { x: 6000, z: 18000, y: 330, hw: 9, more: 1.2, g: 0, room: 2.4, level: true });
export const RUNS = { pass: pathP, drill: pathT, dock: pathD, nap: pathN }; // the maps driven once from top to bottom, by the name of their choice in the menu

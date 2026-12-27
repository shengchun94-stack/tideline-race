// The machines of 鏽錨灣. Plain arithmetic on the race clock and no drawing (that is dock.js and rigs.js): every car, on every computer of a duel, meets the same machine in the same place at the same time.
// Steel is solid: nobody drives through a shut gate, a hammer, a post or a wagon. But each of them clears the way by itself within three seconds, one side of the road is always open, and the open bridge always throws far enough: nobody is ever held for good.
import { pathD } from './track.js';
import { clamp, lerp, smooth, mod, damp, wrapAngle } from './util.js';

const TAU = Math.PI * 2, A = Math.abs;
const KIND = { // T: seconds for one round. The rest in metres
  anchor: { T: 3.7, swing: 6.3, r: 1.35, thick: 0.3, len: 5 }, // swing: how far to each side, r: half its width
  belt: { fwd: 14, top: 14, low: 38, drag: 1.7 }, // with you: m/s² and how far above the usual top speed it can carry. Against you: the pace it brings every car down to, and how quickly
  gate: { T: 5.6, h: 1.7, arm: 5.6 }, // two leaves on hinges at the edges of the road, one of them always shut
  block: { T: 5.8, len: 12.2, nose: 13, tail: 6, out: 4.3 }, // nose: the long slope a car slides off along
  vent: { T: 3.6, r: 2.3, lift: 7.6 },
  rails: { len: 1.5 },
  bridge: { l: 26, h: 3, gap: 22, least: 39 }, // least: the leaf throws a slow car across as well
  press: { T: 4.2, lift: 6.2, hs: 1.9, hd: 2.35 }, // hammers over the road that come down one after the other
  post: { T: 5.8, r: 0.42, h: 1.25 }, // a row of posts in the road; the hole in it wanders from side to side
  shift: { u: 6.4, len: 44 }, // rollers that carry everything sideways, m/s
  magnet: { T: 4.6, reach: 18, pull: 9, drag: 17 }, // while it is on it draws cars under itself
  shot: { T: 2.6, len: 62, half: 1.9, push: 36, top: 30 }, // a steam catapult in the middle of the road
  wagon: { T: 9, hs: 1.45, hd: 4.1 }, // crosses the road on rails, there and back
};
export const WORKS = pathD.works.map((q) => {
  const w = { ...KIND[q.kind], ...q, hw: pathD.sample(pathD.hw, q.s) }, W = w.hw;
  if (w.kind === 'gate') w.hinge = W + 0.12;
  if (w.kind === 'press') w.cols = W > 7 ? [2.9 - W, 0, W - 2.9] : [-W / 2, W / 2];
  if (w.kind === 'post') { const n = W > 7 ? 7 : 5, e = W - 0.85; w.row = Array.from({ length: n }, (_, i) => e * ((2 * i) / (n - 1) - 1)); w.hole = (2 * e) / (n - 1); w.sway = e - w.hole * 0.5; }
  if (w.kind === 'wagon') w.far = W + 15.5;
  if (w.kind === 'magnet') w.d = w.side * (W - 3);
  return w;
}).sort((a, b) => a.s - b.s);
const of = (k) => WORKS.filter((w) => w.kind === k), BLOCKS = of('block'), BRIDGE = of('bridge')[0], turn = (w, t) => mod(t / w.T + (w.ph || 0), 1);
pathD.gap = [BRIDGE.s + BRIDGE.l, BRIDGE.s + BRIDGE.l + BRIDGE.gap]; // nothing to stand on here
export const LEAF = { p: pathD, s: BRIDGE.s, l: BRIDGE.l, h: BRIDGE.h, d0: -20, d1: 20, own: true }; // the raised leaf is a ramp like the kickers in the city

// ---- where everything is at a moment ----------------------------------------
export const anchorAt = (w, t) => w.swing * Math.sin(TAU * turn(w, t)); // sideways, metres from the middle
export const ARM = 24.2, BACK = 1.9; // an anchor hit head-on flies up along the road on its long arm and is back after this many seconds
export function anchorPose(w, t, o) { const u = t - (w.hitT ?? -99), k = u >= 0 && u < BACK ? w.hitA * Math.sin(Math.PI * Math.pow(u / BACK, 0.6)) : 0; o.up = k; o.s = w.s + ARM * Math.sin(k); o.h = ARM * (1 - Math.cos(k)); o.d = anchorAt(w, t); return o; }
export function fling(w, t, v) { w.hitT = t; w.hitA = Math.sign(v || 1) * (0.42 + 0.0085 * Math.min(A(v), 90)); }
export function calm() { for (const w of WORKS) w.hitT = -99; } // a new race
const leaf = (g) => (g < 0.38 ? 1 : g < 0.48 ? 1 - smooth(0.38, 0.48, g) : g > 0.9 ? smooth(0.9, 1, g) : 0);
export const gateAt = (w, t, side) => leaf(mod(turn(w, t) + (side > 0 ? 0.5 : 0), 1)); // 1 shut, 0 open
export const gateSoon = (w, t) => { const g = mod(turn(w, t), 0.5); return g > 0.24 && g < 0.5; }; // it is about to change
export const blockAt = (w, t) => { const g = turn(w, t); return w.out * (g < 0.34 ? 0 : g < 0.48 ? smooth(0.34, 0.48, g) : g < 0.84 ? 1 : 1 - smooth(0.84, 0.98, g)); }; // metres into the road
export const steamAt = (w, t) => { const g = turn(w, t); return g < 0.3 ? 1 : g > 0.76 ? 0.12 + 0.18 * smooth(0.76, 1, g) : 0; }; // 1: it blows, a little: it is about to
export const laneOf = (w, d) => w.lanes[d < 0 ? 0 : 1];
const beat = (w, t, i) => mod(turn(w, t) + i / w.cols.length, 1);
export const pressAt = (w, t, i) => { const g = beat(w, t, i); return w.lift * (g < 0.045 ? 1 - (g / 0.045) ** 2 : g < 0.4 ? 0 : g < 0.56 ? smooth(0.4, 0.56, g) : 1); }; // how high this hammer hangs
export const pressSoon = (w, t, i) => beat(w, t, i) > 0.8; // it comes down within a second
export const postAt = (w, t, i) => smooth(w.hole * 0.98, w.hole * 1.45, A(w.row[i] - w.sway * Math.sin(TAU * turn(w, t)))); // 1 up, 0 in the ground
export const magnetAt = (w, t) => { const g = turn(w, t); return g < 0.46 ? 1 : g > 0.78 ? 0.1 + 0.25 * smooth(0.78, 1, g) : 0; };
export const shotAt = (w, t) => (turn(w, t) < 0.5 ? 1 : 0);
export const wagonAt = (w, t) => { const g = turn(w, t); return w.dir * w.far * (g < 0.4 ? 2 * smooth(0, 0.4, g) - 1 : g < 0.5 ? 1 : g < 0.9 ? 1 - 2 * smooth(0.5, 0.9, g) : -1); };
export const wagonSoon = (w, t) => { const g = mod(turn(w, t), 0.5); return g > 0.42 || g < 0.3; }; // the lamps blink: it comes, or is still on the road

// How much of the road the sliding blocks take on this side (metres), and how steeply (metres per metre). Measured over the whole length of a car, so that no corner of it dips into the steel.
const cut = { d: 0, slope: 0 };
export function taken(s, side, t) {
  cut.d = cut.slope = 0; for (const w of BLOCKS) { if (w.side !== side || s < w.s - w.nose - 3 || s > w.s + w.len + w.tail + 3) continue; const e = blockAt(w, t); if (e < 0.05) continue; for (const o of [2.2, 0, -2.2]) { const x = s + o - w.s; if (x < -w.nose || x > w.len + w.tail) continue; const d = x < 0 ? e * (1 + x / w.nose) : x < w.len ? e : e * (1 - (x - w.len) / w.tail); if (d > cut.d) { cut.d = d; cut.slope = x < 0 ? e / w.nose : 0; } } } return cut;
}

// ---- steel ------------------------------------------------------------------
// The car is three discs in a row along its body; a machine is a box, a post or a leaf on a hinge, in metres along and across the road (it is straight wherever they stand). N: how deep they meet and which way is out.
const DISCS = [-1.32, 0, 1.32], RAD = 1.02, N = { s: 0, d: 0, deep: 0, at: 0 }, lie = (c) => c.psi + c.beta - Math.atan2(c.q.tz, c.q.tx);
function meetsBox(c, S, D, hs, hd) {
  N.deep = 0; const a = lie(c), cs = Math.cos(a), sn = Math.sin(a); for (const k of DISCS) { const ps = c.s + cs * k - S, pd = c.d + sn * k - D, es = ps - clamp(ps, -hs, hs), ed = pd - clamp(pd, -hd, hd), r = Math.hypot(es, ed); if (r >= RAD) continue;
    if (r > 1e-6) { if (RAD - r > N.deep) { N.deep = RAD - r; N.s = es / r; N.d = ed / r; } } else { const x = hs - A(ps), y = hd - A(pd), along = x < y; if (Math.min(x, y) + RAD > N.deep) { N.deep = Math.min(x, y) + RAD; N.s = along ? Math.sign(ps) || -1 : 0; N.d = along ? 0 : Math.sign(pd) || 1; } } }
  if (N.d && A(c.d + N.d * N.deep) > c.hw - 1.05 && N.d * c.d > 0) { N.s = Math.sign(c.s - S) || -1; N.d = 0; N.deep = Math.min(0.5, hs + RAD + 1.32 - A(c.s - S)); } return N.deep > 0; // no room between the machine and the wall: out along the road
}
function meetsLeaf(c, w, sd, open, opening) { // open: 0 across the road, 1 folded away along the edge
  N.deep = 0; const a = lie(c), cs = Math.cos(a), sn = Math.sin(a), g = (open * Math.PI) / 2, us = Math.sin(g), ud = -sd * Math.cos(g), ns = ud * sd, nd = -sd * us; for (const k of DISCS) { const ps = c.s + cs * k - w.s, pd = c.d + sn * k - sd * w.hinge, q = clamp(ps * us + pd * ud, 0, w.arm), es = ps - us * q, ed = pd - ud * q, r = Math.hypot(es, ed), deep = RAD + 0.14 - r; if (deep <= N.deep || opening && es * ns + ed * nd < 0) continue; N.deep = deep; N.s = r > 1e-3 ? es / r : ns; N.d = r > 1e-3 ? ed / r : nd; N.at = q; } return N.deep > 0;
}
function bounce(c, us, ud, e, dt) { // puts the car outside and takes away what it drove against the steel with. us, ud: how fast the steel itself moves. Returns how hard they met, m/s
  const q = c.q, l = Math.hypot(q.tx, q.tz), tx = q.tx / l, tz = q.tz / l, deep = Math.min(N.deep, 0.3 + (A(c.v) + A(us) + A(ud)) * dt), h = c.psi - Math.atan2(tz, tx), ch = Math.cos(h), sh = Math.sin(h); c.x += (tx * N.s - tz * N.d) * deep; c.z += (tz * N.s + tx * N.d) * deep; c.s += N.s * deep; c.d += N.d * deep;
  if (A(N.d) > 0.12 && A(c.v) < 5) slide(c, N.d * 3.4 * dt); // leaning against a corner, a slow car slips off it
  let vs = ch * c.v, vd = sh * c.v; const vn = (vs - us) * N.s + (vd - ud) * N.d; if (vn >= 0) return 0; const j = -vn + Math.min(-vn * e, 7) * smooth(0.8, 0.98, Math.max(A(N.s), A(N.d))); /* a flat face throws it back, a corner lets it slide off */ vs += N.s * j; vd += N.d * j;
  const nose = vs * ch + vd * sh, sp = Math.hypot(vs, vd); if (nose > sp * 0.85 && sp > 6) { const body = c.psi + c.beta; c.psi += wrapAngle(Math.atan2(vd, vs) - h); c.beta = clamp(wrapAngle(body - c.psi), -0.8, 0.8); c.v = sp; } else c.v = nose; return -vn; // a glancing blow turns the way it goes, a blow on the nose only stops it
}
function drop(c) { if (c.hook) { c.lock = c.dr; c.used = 1; } c.dr = c.hook = 0; c.kick = 0; } // no slide survives this
function blow(c, w, ev, f) { // what a collision does to driver and engine
  if (f < 2.5) return; const k = smooth(4, 32, f); if (f > 7) { drop(c); c.daze = Math.max(c.daze, 0.1 + 0.4 * k); c.om *= 0.3; } if (c.bang > 0) return; c.bang = 0.35; c.hit = Math.max(c.hit, 0.25 + 0.75 * k); c.hitN = c.d < 0 ? -1 : 1; c.evs.push(ev); c.by = w;
}
function slide(c, dd) { const q = c.q, l = Math.hypot(q.rx, q.rz), room = Math.max(0, c.hw - 1.06 - A(c.beta) * 0.7 - Math.sign(dd) * c.d), m = Math.sign(dd) * Math.min(A(dd), room); c.x += (q.rx / l) * m; c.z += (q.rz / l) * m; c.d += m; } // carried sideways, but not into the wall

// ---- what each kind does to a car that has just moved -------------------------
// It tells about it through the car's own list of events.
const AP = {}, over = (c, h) => c.air > 0 && c.rise > h;
const DO = {
  anchor(c, w, t, dt) {
    const a = anchorPose(w, t, AP); if (c.wk > 0 || a.h > 1.2 || over(c, 3) || !meetsBox(c, a.s, a.d, w.thick, w.r)) return; const u = (TAU / w.T) * w.swing * Math.cos(TAU * turn(w, t)), vs = Math.cos(c.psi - Math.atan2(c.q.tz, c.q.tx)) * c.v;
    if (A(N.s) < 0.5 || A(vs) < 9) { blow(c, w, 'clang', bounce(c, 0, clamp(u, -9, 9), 0.25, dt)); return; } // it swings into the side of the car, or the car creeps up to it
    fling(w, t, vs); const e = c.d - a.d, n = e + u * 0.1 > 0 ? 1 : -1, room = c.hw - 1.6 - n * c.d; /* head-on: the iron flies up and away, the car is thrown to the side it is on, or the way the anchor swings */ c.wk = 0.8; c.v *= 0.66; drop(c); c.psi += n * Math.min(0.15, Math.max(0, room) * 0.035); c.beta = clamp(c.beta - n * 0.36, -0.8, 0.8); c.om *= 0.3; c.hit = Math.max(c.hit, 0.8); c.hitN = -n; c.evs.push('clang'); c.by = w;
  },
  belt(c, w, t, dt, was) {
    if (c.s < w.s || c.s > w.s + w.len || c.air || A(c.d) < 0.35) return; const q = laneOf(w, c.d); c.belt = q;
    if (q > 0) { if (c.v < c.P.top + w.top) c.v += w.fwd * dt; } else { c.slat = damp(Math.max(c.slat || c.v, w.low), w.low, w.drag, dt); if (c.v > c.slat) c.v = c.slat; } /* against you the slats decide the pace: no engine and no jet gets around it */
    if (was < w.s || q !== c.beltWas) c.evs.push(q > 0 ? 'beltF' : 'beltB'); c.beltWas = q;
  },
  gate(c, w, t, dt) {
    if (A(c.s - w.s) > w.arm + 3 || over(c, w.h)) return; for (const sd of [-1, 1]) { const k = gateAt(w, t, sd), k1 = gateAt(w, t + 0.02, sd), g = (k - k1) * 50 * (Math.PI / 2); /* how fast it swings open, rad/s */ for (let i = 0; i < 2 && meetsLeaf(c, w, sd, 1 - k, g > 0.01); i++) { const a = ((1 - k) * Math.PI) / 2, r = clamp(N.at * g, -8, 8); blow(c, w, 'gate', bounce(c, r * Math.cos(a), r * sd * Math.sin(a), 0.2, dt)); } }
  },
  press(c, w, t, dt) {
    if (A(c.s - w.s) > w.hs + 2.6) { if (c.roof === w) { c.roof = null; c.roofs = 0; } return; } if (c.roof !== w) { c.roof = w; c.roofs = 0; } let pin = false;
    w.cols.forEach((D, i) => { const bit = 1 << i, h = pressAt(w, t, i), in_ = meetsBox(c, w.s, D, w.hs, w.hd); if (h >= 1.5 || !in_) { c.roofs = in_ ? c.roofs | bit : c.roofs & ~bit; return; } // roofs: the hammers this car stands under
      if (!(c.roofs & bit)) { blow(c, w, 'press', bounce(c, 0, 0, 0.2, dt)); if (meetsBox(c, w.s, D, w.hs, w.hd)) bounce(c, 0, 0, 0, dt); return; } // steel in the way
      if (N.deep < RAD) { N.deep = Math.min(N.deep, 0.07); blow(c, w, 'press', bounce(c, 0, 0, 0.1, dt)); return; } pin = true; }); // it came down on the edge of the car and shoves it aside, or on its roof
    if (pin) { if (c.pin !== w) { c.pin = w; c.v *= 0.55; drop(c); c.hit = 1; c.hitN = c.d < 0 ? -1 : 1; c.evs.push('pin'); c.by = w; } if (c.v > 12) c.v = damp(c.v, 12, 5, dt); } else c.pin = null; // the car creeps out from under it
  },
  post(c, w, t, dt) {
    if (A(c.s - w.s) > 3) return; w.row.forEach((D, i) => { const k = postAt(w, t, i); if (k < 0.12 || c.hop > 0 && c.hopI === i || over(c, k * w.h - 0.25) || !meetsBox(c, w.s, D, 0.36, 0.36)) return;
      if (k < 0.6 && N.deep > 0.62) { c.hop = 1; c.hopI = i; c.vy = 7.6; c.y += 0.1 + 0.6 * k * w.h; c.air = 1; c.airT = 0; c.loose = 1.4; c.evs.push('hop'); c.by = w; } else if (k > 0.2) blow(c, w, 'post', bounce(c, 0, 0, 0.2, dt)); }); // one that rises right under the car throws it up
  },
  wagon(c, w, t, dt) {
    if (A(c.s - w.s) > w.hs + 3 || over(c, 3.5)) return; const x = wagonAt(w, t), u = (wagonAt(w, t + 0.02) - x) * 50; for (let i = 0; i < 2 && meetsBox(c, w.s, x, w.hs, w.hd); i++) blow(c, w, 'wagon', bounce(c, 0, clamp(u, -9, 9), 0.2, dt));
  },
  vent(c, w, t) { if (c.air || A(c.s - w.s) > w.r + 0.6 || A(c.d - w.d) > w.r + 0.5 || steamAt(w, t) < 1 || c.steam > 0) return; c.vy = w.lift; c.y += 0.12; c.air = 1; c.airT = 0; c.loose = 1.6; c.steam = 0.5; c.evs.push('steam'); c.by = w; },
  rails(c, w, t, dt, was) { if (was <= w.s && c.s > w.s && !c.air) { c.hv -= Math.min(2.4, A(c.v) * 0.045); c.evs.push('rails'); } },
  shift(c, w, t, dt, was) { if (c.s < w.s || c.s > w.s + w.len || c.air) return; slide(c, w.dir * w.u * dt); c.pushed = w.dir; if (was < w.s) c.evs.push('roll'); },
  magnet(c, w, t, dt) { const o = (c.s - w.s) / w.reach; if (A(o) > 1 || c.air || magnetAt(w, t) < 1) return; const k = 1 - o * o; slide(c, clamp((w.d - c.d) * 2.6, -w.pull, w.pull) * k * dt); if (c.v > 24) c.v -= w.drag * k * dt; c.mag = k; if (!(c.magT > 0)) { c.evs.push('magnet'); c.by = w; } c.magT = 1; },
  shot(c, w, t, dt) { if (c.s < w.s || c.s > w.s + w.len || c.air || A(c.d) > w.half || !shotAt(w, t)) return; if (c.v < c.P.top + w.top) c.v += w.push * dt; if (!(c.shotT > 0)) c.evs.push('shot'); c.shotT = 0.6; },
  bridge(c, w, t, dt, was) { const e = w.s + w.l, s = c.s; if (s <= w.s || s >= e + 2) return; c.loose = 2.4; if (s > e - 14 && c.v < w.least && c.v > 0.5) c.v = Math.min(w.least, c.v + Math.max(70, (w.least * w.least - c.v * c.v) / (2 * Math.max(0.6, e - s))) * dt); /* enough to be fast at the edge, wherever it started */ if (was < w.s + 4 && s >= w.s + 4) c.evs.push('leaf'); },
};
const FADE = ['wk', 'loose', 'steam', 'bang', 'hop', 'magT', 'shotT'];
export function meet(c, dt) {
  const s = c.s, was = c.sWas ?? s, [g0, g1] = pathD.gap; if (s > g0 - 3 && s < g1 + 3 && c.y < 4.5) { c.reset(pathD, g1 + 10, clamp(c.d, -4, 4), 24, c.lap, true); c.evs.push('fished'); return; } // only a car that backs into the channel gets here: it is lifted out on the far side
  c.sWas = s; for (const k of FADE) if (c[k] > 0) c[k] = Math.max(0, c[k] - dt); c.belt = c.pushed = c.mag = 0; if (A(s - was) > 20) return;
  for (const w of WORKS) { if (s < w.s - 26) break; if (s < w.s + 110) DO[w.kind]?.(c, w, c.clock, dt, was); } if (c.belt >= 0) c.slat = 0; if (!c.belt) c.beltWas = 0;
}

// In the narrow lanes the containers stand close: keeps the lens between them while the view swings round in a hairpin. p: where the lens would be.
const nq = {};
export function indoors(c, p) {
  const P = pathD, [a, b] = P.cuts; if (c.s < a || c.s > b) return; let m = 1e9, at = c.s; for (let s = c.s - 12; s <= c.s + 6; s += 2) { P.at(s, 0, nq); const d = (p.x - nq.x) ** 2 + (p.z - nq.z) ** 2; if (d < m) { m = d; at = s; } }
  for (let i = 0; i < 2; i++) { P.at(at, 0, nq); at += clamp((p.x - nq.x) * nq.tx + (p.z - nq.z) * nq.tz, -2, 2); } P.at(at, 0, nq); const d = (p.x - nq.x) * nq.rx + (p.z - nq.z) * nq.rz, o = A(d) - P.sample(P.hw, at) - 0.7; if (o > 0) { p.x -= Math.sign(d) * o * nq.rx; p.z -= Math.sign(d) * o * nq.rz; }
}

// ---- how a driver reads them --------------------------------------------------
const M = 1.3; // half a car and a little air
export function free(w, t, d) { // could a car pass here at this moment?
  if (w.kind === 'gate') { for (const sd of [-1, 1]) { const k = gateAt(w, t, sd); if (k > 0.02 && sd * d > w.hinge - Math.sin((k * Math.PI) / 2) * w.arm - M) return false; } return true; }
  if (w.kind === 'press') return !w.cols.some((D, i) => A(d - D) < w.hd + M && pressAt(w, t, i) < 2);
  if (w.kind === 'post') return !w.row.some((D, i) => A(d - D) < w.r + M && postAt(w, t, i) > 0.05);
  if (w.kind === 'wagon') return A(d - wagonAt(w, t)) > w.hd + M;
  return true;
}
const SOLID = { gate: 1, press: 1, post: 1, wagon: 1 }, clear = (w, t, d) => free(w, t - 0.1, d) && free(w, t + 0.06, d) && free(w, t + 0.22, d);
const far = (w, t, d, hw) => { for (let o = 0; o < 2 * hw; o += 0.7) if (A(d + o) <= hw && clear(w, t, d + o) || A(d - o) <= hw && clear(w, t, d - o)) return o; return 2 * hw; }; // how far it is from here to an open place
function way(w, t, want, hw, w2, dt) { // the open place that costs the least: near to where the driver wants to be, and with a way through the next machine as well
  let q = null, m = 1e9; for (let d = -hw; d <= hw + 0.01; d += hw / 12) { const e = A(d - want); if (e >= m || !clear(w, t, d)) continue; const c = e + (w2 ? 2 * Math.max(0, far(w2, t + dt, d, hw) - 5 * dt) : 0); if (c < m) { m = c; q = d; } } return q;
}
// Where a driver should put the car with the machines ahead in mind: looks at each one at the moment the car will be there. eye: 0..1, how well this driver judges the time. c.slow: how fast the way ahead allows
export function advise(c, lat, eye) {
  const v = Math.max(c.v, 12), hw = c.hw - 2; let best = lat, w8 = 0; c.slow = 300; c.over = 0; const off = (w) => (1 - eye) * 0.9 * Math.sin((c.mood || 0.3) * 57 + w.s * 0.37 + (c.lane || 0) * 9); // each one errs in a way of its own, the same every time
  for (let i = 0; i < WORKS.length; i++) {
    const w = WORKS[i], g = w.s - c.s; if (g > 190) break; const over = w.kind === 'belt' || w.kind === 'shift' || w.kind === 'shot' ? w.len : w.kind === 'block' ? w.len + 3 : w.kind === 'press' ? 4 : 2; if (g < -over) continue; const eta = Math.max(0, g - (SOLID[w.kind] ? 2.5 : 0)) / v; if (eta > 2.6) continue; const t = c.clock + eta + off(w) * (SOLID[w.kind] ? smooth(0.3, 1.3, eta) : 1), near = smooth(2.6, 1.5, eta); let q = null, pull = near;
    if (SOLID[w.kind]) { if (w8 >= 1) continue; const P = (c.plan ||= {}); if (P.w !== w || !(A(c.clock - P.t) < 0.05)) { let n = i + 1; while (n < WORKS.length && !SOLID[WORKS[n].kind]) n++; const w2 = WORKS[n], dt = w2 ? (w2.s - w.s) / v : 9; P.w = w; P.t = c.clock; P.q = way(w, t, clamp(lerp(best, c.d, smooth(1.6, 0.6, eta)), -hw, hw), hw, dt < 1.3 ? w2 : null, dt); } /* thought through again twenty times a second */ q = P.q; if (q === null) { c.slow = Math.min(c.slow, Math.max(5, g - 5)); w8 = Math.max(w8, near); continue; } const need = A(q - c.d); if (need > 0.4 + 6 * eta && !free(w, t, c.d)) c.slow = Math.min(c.slow, Math.max(5, (g - 3) / (need / 6 + 0.15))); if (g < 14 && !free(w, t, c.d)) c.over = q - c.d; }
    else if (w.kind === 'anchor') { const a = anchorAt(w, t), need = w.r + 2.4, L = a - need, R = a + need, canL = L > -hw, canR = R < hw; if (A(best - a) < need) q = canL && canR ? (A(L - c.d) < A(R - c.d) ? L : R) : canL ? L : R; else continue; }
    else if (w.kind === 'block') { if (Math.max(blockAt(w, t), blockAt(w, t + 0.25)) < 0.4) continue; q = -w.side * Math.max(hw * 0.55, Math.min(hw, -w.side * best)); }
    else if (w.kind === 'belt') { const s1 = w.lanes[0], s2 = w.lanes[1]; if (s1 === s2) continue; const sd = s1 > 0 ? -1 : 1; q = sd * Math.max(hw * 0.42, Math.min(hw * 0.8, sd * best)); pull *= 0.5 + 0.5 * eye; }
    else if (w.kind === 'vent') { if (A(best - w.d) > w.r + 1.6 || steamAt(w, t) < 1 && steamAt(w, t + 0.15) < 1 || (c.energy < 0.6 && eye > 0.6)) continue; q = w.d + (best > w.d ? 1 : -1) * (w.r + 2); if (A(q) > hw) q = w.d - Math.sign(q - w.d) * (w.r + 2); }
    else if (w.kind === 'shift') { q = clamp(best - w.dir * 2.4, -hw, hw); pull *= 0.4 + 0.6 * eye; }
    else if (w.kind === 'shot') { if (eye < 0.5 || !shotAt(w, t) || !shotAt(w, t + 0.35)) continue; q = clamp(best, -0.7, 0.7); }
    if (q !== null && pull > w8) { best = lerp(best, q, pull); w8 = pull; }
  }
  return clamp(best, -hw, hw);
}

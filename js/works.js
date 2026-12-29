// The machines of 鏽錨灣. Plain arithmetic on the race clock and no drawing (that is dock.js and rigs.js): every car, on every computer of a duel, meets the same machine in the same place at the same time.
// Nothing here stops a car: whatever is hit gives way. Gates burst open, anchors, hammers and wagons fly, posts throw the car up. But steel that is hit takes a fifth to a third of the speed and ends the streak,
// while steel that is passed pays, and the closer the more. The rest is there to be ridden: belts, steam, magnets, catapults, sliding blocks, and the hammer that waits for a car and makes it flat and fast.
import { pathD } from './track.js';
import { clamp, lerp, smooth, mod, damp } from './util.js';

const TAU = Math.PI * 2, A = Math.abs;
const KIND = { // T: seconds for one round. gain: what it puts into the tank, all at once or per second. The rest in metres
  anchor: { T: 3.7, swing: 6.3, r: 1.35, thick: 0.3, len: 5, keep: 0.78, gain: 0.11, deep: 0.3 }, // swing: how far to each side, r: half its width. keep: the share of its speed that a car has left after a blow. gain: what passing it is worth, up to twice that right beside the steel. deep: half its length along the road
  belt: { fwd: 16, top: 16, low: 62, drag: 0.8, gain: 0.32 }, // with you: m/s² and how far above the usual top speed it can carry. Against you it drives a dynamo: the pace it slowly brings a car down to, and the charge it gives
  gate: { T: 5.6, h: 1.7, arm: 5.6, keep: 0.8, gain: 0.11, deep: 0.3 }, // two leaves on hinges at the edges of the road, one of them always shut
  block: { T: 5.8, len: 12.2, nose: 13, tail: 6, out: 4.3, gain: 0.34 }, // nose: the long slope a car slides off along. Rubbing along it charges
  vent: { T: 3.6, r: 2.3, lift: 9.2 },
  rails: { len: 1.5 },
  bridge: { l: 26, h: 3, gap: 22, least: 39 }, // least: the leaf throws a slow car across as well
  press: { T: 4.2, lift: 6.2, hs: 1.9, hd: 2.35, keep: 0.74, gain: 0.11, deep: 1.9, flat: 2.8 }, // hammers over the road that come down one after the other. flat: how long a car stays flat that was under one
  post: { T: 5.8, r: 0.42, h: 1.25, up: 6.8, keep: 0.82, gain: 0.11, deep: 0.4 }, // a row of posts in the road; the hole in it wanders from side to side
  shift: { u: 5, len: 44, gain: 0.14 }, // rollers that carry everything sideways, m/s
  magnet: { T: 4.6, reach: 28, pull: 6, sling: 36, top: 20 }, // while it is on it pulls cars towards itself and lets go of them as they pass
  shot: { T: 2.6, len: 62, half: 1.9, push: 36, top: 30 }, // a steam catapult in the middle of the road
  wagon: { T: 9, hs: 1.45, hd: 4.1, keep: 0.7, gain: 0.13, deep: 1.45 }, // crosses the road on rails, there and back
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
// What a car has just knocked away is remembered on the machine itself: hitT, burst (gate), ups and downs (hammers), sink (posts), gone (wagon).
export const calm = () => { for (const w of WORKS) Object.assign(w, { hitT: -99, burst: null, ups: null, downs: null, sink: null, gone: null }); }; // a new race
const ago = (L, i, t) => (L ? t - L[i] : -1), mark = (w, k, n, i, t) => ((w[k] ||= Array(n).fill(-99))[i] = t);
export const anchorAt = (w, t) => w.swing * Math.sin(TAU * turn(w, t)); // sideways, metres from the middle
export const ARM = 24.2, BACK = 1.9; // an anchor that is hit flies up along the road on its long arm and is back after this many seconds
export function anchorPose(w, t, o) { const u = t - (w.hitT ?? -99), k = u >= 0 && u < BACK ? w.hitA * Math.sin(Math.PI * Math.pow(u / BACK, 0.6)) : 0; o.up = k; o.s = w.s + ARM * Math.sin(k); o.h = ARM * (1 - Math.cos(k)); o.d = anchorAt(w, t); return o; }
function fling(w, t, v) { w.hitT = t; w.hitA = Math.sign(v || 1) * (0.42 + 0.0085 * Math.min(Math.max(A(v), 24), 90)); }
const leaf = (g) => (g < 0.38 ? 1 : g < 0.48 ? 1 - smooth(0.38, 0.48, g) : g > 0.9 ? smooth(0.9, 1, g) : 0), OPEN = 2.4; // a leaf that was burst open stays so for a while
export const gateAt = (w, t, side) => { // 1 shut, 0 open
  const k = leaf(mod(turn(w, t) + (side > 0 ? 0.5 : 0), 1)), b = w.burst?.[side > 0 ? 1 : 0], u = b ? t - b.t : -1; return u < 0 || u > OPEN ? k : lerp(Math.min(k, 1 - Math.asin(Math.min(1, b.r * u)) / (Math.PI / 2)), k, smooth(OPEN - 0.5, OPEN, u));
};
function burst(w, sd, t, v, at) { const r = Math.max(A(v), 12) / Math.max(1.2, at), a = ((1 - gateAt(w, t, sd)) * Math.PI) / 2; (w.burst ||= [null, null])[sd > 0 ? 1 : 0] = { t: t - Math.sin(a) / r, r }; } // it is always just ahead of the nose that pushes it
export const gateSoon = (w, t) => { const g = mod(turn(w, t), 0.5); return g > 0.24 && g < 0.5; }; // it is about to change
export const blockAt = (w, t) => { const g = turn(w, t); return w.out * (g < 0.34 ? 0 : g < 0.48 ? smooth(0.34, 0.48, g) : g < 0.84 ? 1 : 1 - smooth(0.84, 0.98, g)); }; // metres into the road
export const steamAt = (w, t) => { const g = turn(w, t); return g < 0.46 ? 1 : g > 0.8 ? 0.12 + 0.18 * smooth(0.8, 1, g) : 0; }; // 1: it blows, a little: it is about to
export const laneOf = (w, d) => w.lanes[d < 0 ? 0 : 1];
const beat = (w, t, i) => mod(turn(w, t) + i / w.cols.length, 1), DOWN = 0.07, high = (u) => (u < 0 || u > 1.3 ? 0 : u < 0.2 ? 7.6 * Math.sin((u / 0.2) * (Math.PI / 2)) : 7.6 * (1 - ((u - 0.2) / 1.1) ** 2)); // knocked up, a hammer hits the top of its frame and falls back
export const pressAt = (w, t, i) => { // how high this hammer hangs
  const g = beat(w, t, i), u = ago(w.downs, i, t); let h = w.lift * (g < 0.045 ? 1 - (g / 0.045) ** 2 : g < 0.4 ? 0 : g < 0.56 ? smooth(0.4, 0.56, g) : 1); if (u >= 0 && u < 0.9) h = Math.min(h, w.lift * (u < DOWN ? 1 - (u / DOWN) ** 2 : smooth(0.17, 0.9, u))); return Math.max(h, high(ago(w.ups, i, t)));
};
export const pressSoon = (w, t, i) => beat(w, t, i) > 0.72; // it is ready to come down: on its own, or on the next car that passes under it
export const postAt = (w, t, i) => { const k = smooth(w.hole * 0.98, w.hole * 1.45, A(w.row[i] - w.sway * Math.sin(TAU * turn(w, t)))), u = ago(w.sink, i, t); return u >= 0 && u < 1.1 ? k * smooth(0.5, 1.1, u) : k; }; // 1 up, 0 in the ground
export const magnetAt = (w, t) => { const g = turn(w, t); return g < 0.56 ? 1 : g > 0.82 ? 0.1 + 0.25 * smooth(0.82, 1, g) : 0; };
export const shotAt = (w, t) => (turn(w, t) < 0.5 ? 1 : 0);
const trip = (w, t) => Math.floor((t / w.T + (w.ph || 0)) * 2), cross = (w, t) => { const g = turn(w, t); return w.dir * w.far * (g < 0.4 ? 2 * smooth(0, 0.4, g) - 1 : g < 0.5 ? 1 : g < 0.9 ? 1 - 2 * smooth(0.5, 0.9, g) : -1); };
export const wagonAt = (w, t) => (w.gone === trip(w, t) ? 999 : cross(w, t)); // one that was knocked off its rails is missing until the next trip
export function wagonPose(w, t, o) { // s, d, h: along, across and above the road from where it crosses. a: how far it has tumbled. on: 0 once it has come down
  if (w.gone !== trip(w, t)) return Object.assign(o, { s: 0, d: cross(w, t), h: 0, a: 0, on: 1 }); const u = Math.max(0, t - w.hitT); return Object.assign(o, { s: w.hitS + w.hitV * (1.08 * Math.min(u, 0.3) + 0.8 * Math.max(0, u - 0.3)), d: w.hitD + w.hitN * 13 * u, h: 16 * u - 11.5 * u * u, a: 5 * u, on: u < 1.4 ? 1 : 0 });
}
export const wagonSoon = (w, t) => { const g = mod(turn(w, t), 0.5); return g > 0.42 || g < 0.3; }; // the lamps blink: it comes, or is still on the road

// How much of the road the sliding blocks take on this side (metres), and how steeply (metres per metre). Measured over the whole length of a car, so that no corner of it dips into the steel.
const cut = { d: 0, slope: 0 };
export function taken(s, side, t) {
  cut.d = cut.slope = 0; for (const w of BLOCKS) { if (w.side !== side || s < w.s - w.nose - 3 || s > w.s + w.len + w.tail + 3) continue; const e = blockAt(w, t); if (e < 0.05) continue; for (const o of [2.2, 0, -2.2]) { const x = s + o - w.s; if (x < -w.nose || x > w.len + w.tail) continue; const d = x < 0 ? e * (1 + x / w.nose) : x < w.len ? e : e * (1 - (x - w.len) / w.tail); if (d > cut.d) { cut.d = d; cut.slope = x < 0 ? e / w.nose : 0; } } } return cut;
}

// ---- touching ---------------------------------------------------------------
// The car is three discs in a row along its body; a machine is a box, a post or a leaf on a hinge, in metres along and across the road (it is straight wherever they stand).
const DISCS = [-1.32, 0, 1.32], RAD = 1.02, lie = (c) => c.psi + c.beta - Math.atan2(c.q.tz, c.q.tx); let at = 0; // at: how far from the hinge a leaf was met
export function meetsBox(c, S, D, hs, hd) { const a = lie(c), cs = Math.cos(a), sn = Math.sin(a); return DISCS.some((k) => { const ps = c.s + cs * k - S, pd = c.d + sn * k - D; return Math.hypot(ps - clamp(ps, -hs, hs), pd - clamp(pd, -hd, hd)) < RAD; }); }
function meetsLeaf(c, w, sd, open) { // open: 0 across the road, 1 folded away along the edge
  const a = lie(c), cs = Math.cos(a), sn = Math.sin(a), g = (open * Math.PI) / 2, us = Math.sin(g), ud = -sd * Math.cos(g); let best = RAD + 0.14, hit = false; for (const k of DISCS) { const ps = c.s + cs * k - w.s, pd = c.d + sn * k - sd * w.hinge, q = clamp(ps * us + pd * ud, 0, w.arm), r = Math.hypot(ps - us * q, pd - ud * q); if (r < best) { best = r; at = q; hit = true; } } return hit;
}
function slide(c, dd) { const q = c.q, l = Math.hypot(q.rx, q.rz), room = Math.max(0, c.hw - 1.06 - A(c.beta) * 0.7 - Math.sign(dd) * c.d), m = Math.sign(dd) * Math.min(A(dd), room); c.x += (q.rx / l) * m; c.z += (q.rz / l) * m; c.d += m; } // carried sideways, but not into the wall
export const fill = (c, e) => { c.energy = Math.min(1, c.energy + e); }, ahead = (c) => Math.cos(c.psi - Math.atan2(c.q.tz, c.q.tx)) * c.v;
// What goes well one after another makes a streak: each within SPREE seconds of the last pays more, and every fifth sends the car off. A blow ends it.
const SPREE = 6.5;
export function prize(c, e) { c.chain = c.chainT > 0 ? c.chain + 1 : 1; c.chainT = SPREE; c.got = e * (1 + 0.25 * Math.min(6, c.chain - 1)); fill(c, c.got); if (c.chain % 5 === 0) { c.kick = 2; c.evs.push('spree'); } }
export function blow(c, w, ev, keep) { c.broke = c.chain; c.lost = c.v * (1 - keep) * 3.6; c.v *= keep; c.chain = 0; c.chainT = 0; c.kick *= 0.3; c.tossed = 1.3; c.hit = Math.max(c.hit, 0.4); c.hitN = c.d < 0 ? -1 : 1; c.evs.push(ev); c.by = c.sore = w; } // steel was hit. A slide goes on through it. tossed: for this long the rails are soft
export function skim(c, w, m, ev = 'skim') { const k = 2 * Math.exp(-Math.max(0, m) / 1.6), e = w.gain * k; if (e < 0.03) return false; c.close = m; prize(c, e); c.kick = Math.max(c.kick, m < 0.5 ? 1.2 : m < 1.2 ? 0.7 : 0); c.by = w; c.evs.push(ev); return true; } // it was passed with m metres to spare
function flatten(c, w, i, t) { mark(w, 'downs', w.cols.length, i, t); c.flat = w.flat; prize(c, 0.1); c.evs.push('pin'); c.by = c.sore = w; }
function derail(w, t, v, s, n) { w.gone = trip(w, t); w.hitT = t; w.hitV = Math.max(18, A(v)); w.hitS = s; w.hitD = cross(w, t); w.hitN = n; }
const course = (w, t) => Math.sign(cross(w, t + 0.02) - cross(w, t - 0.02)) || w.dir;

// ---- what each kind does to a car that has just moved -------------------------
// It tells about it through the car's own list of events. A flat car slips under everything that hangs.
const AP = {}, over = (c, h) => c.air > 0 && c.rise > h;
const DO = {
  anchor(c, w, t) { const a = anchorPose(w, t, AP); if (c.wk > 0 || c.flat > 0 || a.h > 1.2 || over(c, 3) || !meetsBox(c, a.s, a.d, w.thick, w.r)) return; c.wk = 0.8; fling(w, t, ahead(c)); blow(c, w, 'clang', w.keep); },
  belt(c, w, t, dt, was) {
    if (c.s < w.s || c.s > w.s + w.len || c.air || A(c.d) < 0.35) return; const q = laneOf(w, c.d); c.belt = q;
    if (q > 0) { if (c.v < c.P.top + w.top) c.v += w.fwd * dt; } else { c.slat = damp(Math.max(c.slat || c.v, w.low), w.low, w.drag, dt); if (c.v > c.slat) c.v = c.slat; fill(c, w.gain * dt); }
    if (was < w.s || q !== c.beltWas) c.evs.push(q > 0 ? 'beltF' : 'beltB'); c.beltWas = q;
  },
  gate(c, w, t) { if (A(c.s - w.s) > w.arm + 3 || c.flat > 0 || over(c, w.h)) return; for (const sd of [-1, 1]) { const b = w.burst?.[sd > 0 ? 1 : 0]; if (b && t - b.t < OPEN - 0.5 || !meetsLeaf(c, w, sd, 1 - gateAt(w, t, sd))) continue; burst(w, sd, t, ahead(c), at); blow(c, w, 'gate', w.keep); } },
  press(c, w, t) {
    const g = w.s - c.s; if (A(g) > 16 || c.flat > 0 || over(c, 4)) return; for (let i = 0; i < w.cols.length; i++) {
      if (A(c.d - w.cols[i]) > w.hd + 0.95 || ago(w.ups, i, t) >= 0 && ago(w.ups, i, t) < 1.2) continue; const h = pressAt(w, t, i), n = beat(w, t, i);
      if (h > 1.5) { if (pressSoon(w, t, i) && g > 0 && g < Math.max(1, c.v * DOWN)) { flatten(c, w, i, t); return; } continue; } /* it was waiting for the next car */ if (n < 0.045) { if (A(g) < w.hs + 1.8) { flatten(c, w, i, t); return; } continue; } // it comes down by itself, right on the roof
      const e = g - w.hs - 2.3; if (e < Math.max(0.2, A(c.v) * 0.06) && e > -w.hs * 2 - 4.6) { mark(w, 'ups', w.cols.length, i, t); blow(c, w, 'press', w.keep); } } // steel in the way: up it goes, just before the nose is there
  },
  post(c, w, t) {
    if (A(c.s - w.s) > 3 || c.flat > 0 || c.hop > 0) return; w.row.forEach((D, i) => { const k = postAt(w, t, i); if (k < 0.15 || over(c, k * w.h - 0.25) || !meetsBox(c, w.s, D, 0.36, 0.36)) return; mark(w, 'sink', w.row.length, i, t); if (c.hop > 0) return; c.hop = 0.7; c.vy = w.up; c.y += 0.12; c.air = 1; c.airT = 0; c.loose = 1.5; blow(c, w, 'hop', w.keep); });
  },
  wagon(c, w, t) { if (A(c.s - w.s) > w.hs + 3 || over(c, 3.5) || !meetsBox(c, w.s, wagonAt(w, t), w.hs, w.hd)) return; derail(w, t, ahead(c), 0, course(w, t)); blow(c, w, 'wagon', w.keep); },
  vent(c, w, t) { if (c.air || A(c.s - w.s) > w.r + 0.6 || A(c.d - w.d) > w.r + 0.5 || steamAt(w, t) < 1 || c.steam > 0) return; c.vy = w.lift; c.y += 0.12; c.air = 1; c.airT = 0; c.loose = 1.8; c.tossed = 1.8; c.steam = 0.5; prize(c, 0.08); c.evs.push('steam'); c.by = w; },
  rails(c, w, t, dt, was) { if (was <= w.s && c.s > w.s && !c.air) { c.hv -= Math.min(2.4, A(c.v) * 0.045); c.evs.push('rails'); } },
  shift(c, w, t, dt, was) { if (c.s < w.s || c.s > w.s + w.len || c.air) return; slide(c, w.dir * w.u * dt); fill(c, w.gain * dt); c.pushed = w.dir; if (was < w.s) c.evs.push('roll'); },
  magnet(c, w, t, dt) { const o = (w.s - c.s) / w.reach; if (o < -0.1 || o > 1 || c.air || magnetAt(w, t) < 1) return; const k = smooth(1, 0.6, o); slide(c, clamp((w.d - c.d) * 2.2, -w.pull, w.pull) * k * dt); if (c.v < c.P.top + w.top) c.v += w.sling * k * dt; c.mag = k; if (!(c.magT > 0)) { prize(c, 0.08); c.evs.push('magnet'); c.by = w; } c.magT = 1; },
  shot(c, w, t, dt) { if (c.s < w.s || c.s > w.s + w.len || c.air || A(c.d) > w.half || !shotAt(w, t)) return; if (c.v < c.P.top + w.top) c.v += w.push * dt; if (!(c.shotT > 0)) { prize(c, 0.08); c.evs.push('shot'); } c.shotT = 0.6; },
  bridge(c, w, t, dt, was) { const e = w.s + w.l, s = c.s; if (s <= w.s || s >= e + 2) return; c.loose = c.tossed = 2.4; if (s > e - 14 && c.v < w.least && c.v > 0.5) c.v = Math.min(w.least, c.v + Math.max(70, (w.least * w.least - c.v * c.v) / (2 * Math.max(0.6, e - s))) * dt); /* enough to be fast at the edge, wherever it started */ if (was < w.s + 4 && s >= w.s + 4) c.evs.push('leaf'); },
};
// How much air there is between the side of a car and the nearest steel of this machine, in metres
export function spare(c, w, t) {
  const f = RAD + 1.32 * A(Math.sin(lie(c))); if (w.kind === 'anchor') return t >= (w.hitT ?? -99) && t - (w.hitT ?? -99) < BACK ? 99 : A(c.d - anchorAt(w, t)) - w.r - f; if (w.kind === 'wagon') return A(c.d - wagonAt(w, t)) - w.hd - f; let m = 99;
  if (w.kind === 'gate') for (const sd of [-1, 1]) { const k = gateAt(w, t, sd); if (k > 0.1) m = Math.min(m, w.hinge - Math.sin((k * Math.PI) / 2) * w.arm - sd * c.d - f); }
  if (w.kind === 'press') w.cols.forEach((D, i) => { if (pressAt(w, t, i) < 1.5) m = Math.min(m, A(c.d - D) - w.hd - f); }); if (w.kind === 'post') w.row.forEach((D, i) => { if (postAt(w, t, i) > 0.4) m = Math.min(m, A(c.d - D) - w.r - f); }); return m;
}
function watch(c, w, t) { // steel beside a car: the least air there was while it went by counts, once the tail is clear
  const far = w.deep + 2.3; if (A(c.s - w.s) < far) { if (c.eyeW !== w) { c.eyeW = w; c.eyeM = 99; } if (!(c.flat > 0) && !(c.air > 0 && c.rise > 1.2)) c.eyeM = Math.min(c.eyeM, spare(c, w, t)); }
  if (c.eyeW === w && c.s >= w.s + far) { c.eyeW = null; if (c.sore !== w && c.eyeM < 9) skim(c, w, c.eyeM); }
  if (c.sore === w && (c.s < w.s - 12 || c.s > w.s + 14)) c.sore = null;
}
const FADE = ['wk', 'loose', 'steam', 'hop', 'magT', 'shotT', 'chainT'];
export function meet(c, dt) {
  const s = c.s, was = c.sWas ?? s, [g0, g1] = pathD.gap; if (s > g0 - 3 && s < g1 + 3 && c.y < 4.5) { c.reset(pathD, g1 + 10, clamp(c.d, -4, 4), 24, c.lap, true); c.evs.push('fished'); return; } // only a car that backs into the channel gets here: it is lifted out on the far side
  c.sWas = s; for (const k of FADE) if (c[k] > 0) c[k] = Math.max(0, c[k] - dt); c.belt = c.pushed = c.mag = 0; if (A(s - was) > 20) return;
  for (const w of WORKS) { if (s < w.s - 30) break; if (s < w.s + 110) { DO[w.kind]?.(c, w, c.clock, dt, was); if (w.keep) watch(c, w, c.clock); } } if (c.belt >= 0) c.slat = 0; if (!c.belt) c.beltWas = 0;
}
// Another player's car in a duel went from a to b: what stood in its way gives way on this computer as well. Returns the last thing it hit, for the ears.
export function witness(c, a, b, t) {
  let hit = null; if (b <= a || b - a > 24) return hit; for (const w of WORKS) { if (w.s < a || w.s >= b) continue; const d = c.d, v = c.v;
    if (w.kind === 'anchor' && A(d - anchorAt(w, t)) < 2.4 && !(t - w.hitT < 1.5)) { fling(w, t, v); hit = w; }
    if (w.kind === 'gate') for (const sd of [-1, 1]) { const q = w.hinge - sd * d; if (q < w.arm + 1 && gateAt(w, t, sd) > 0.3) { burst(w, sd, t, v, q); hit = w; } }
    if (w.kind === 'press') w.cols.forEach((D, i) => { if (A(d - D) < w.hd + 0.9 && pressAt(w, t, i) < 1.5) { mark(w, 'ups', w.cols.length, i, t); hit = w; } });
    if (w.kind === 'post') w.row.forEach((D, i) => { if (A(d - D) < 1.4 && postAt(w, t, i) > 0.15) { mark(w, 'sink', w.row.length, i, t); hit = w; } });
    if (w.kind === 'wagon' && A(d - wagonAt(w, t)) < w.hd + 1) { derail(w, t, v, 0, course(w, t)); hit = w; } } return hit;
}

// Keeps the lens on the road while the view swings round in a hairpin: behind the rail stand the arrow signs, and in the narrow lanes the containers. p: where the lens would be.
const nq = {};
export function indoors(c, p) {
  const P = c.path; if (!P.open) return; const lane = P === pathD && c.s > P.cuts[0] && c.s < P.cuts[1]; let m = 1e9, at = c.s; for (let s = c.s - 12; s <= c.s + 6; s += 2) { P.at(s, 0, nq); const d = (p.x - nq.x) ** 2 + (p.z - nq.z) ** 2; if (d < m) { m = d; at = s; } }
  for (let i = 0; i < 2; i++) { P.at(at, 0, nq); at += clamp((p.x - nq.x) * nq.tx + (p.z - nq.z) * nq.tz, -2, 2); } P.at(at, 0, nq); const d = (p.x - nq.x) * nq.rx + (p.z - nq.z) * nq.rz, o = A(d) - P.sample(P.hw, at) - (lane ? 0.7 : 0.2); if (o > 0) { p.x -= Math.sign(d) * o * nq.rx; p.z -= Math.sign(d) * o * nq.rz; }
}

// ---- how a driver reads them --------------------------------------------------
const M = 1.3, SOLID = { gate: 1, press: 1, post: 1, wagon: 1 }; // M: half a car and a little air
export function free(w, t, d) { // could a car pass here at this moment without touching anything?
  if (w.kind === 'gate') { for (const sd of [-1, 1]) { const k = gateAt(w, t, sd); if (k > 0.02 && sd * d > w.hinge - Math.sin((k * Math.PI) / 2) * w.arm - M) return false; } return true; }
  if (w.kind === 'press') return !w.cols.some((D, i) => A(d - D) < w.hd + M && pressAt(w, t, i) < 2);
  if (w.kind === 'post') return !w.row.some((D, i) => A(d - D) < w.r + M && postAt(w, t, i) > 0.05);
  if (w.kind === 'wagon') return A(d - wagonAt(w, t)) > w.hd + M;
  return true;
}
function way(w, t, want, hw) { for (let o = 0; o < 2 * hw; o += hw / 12) for (const d of [want + o, want - o]) if (A(d) <= hw && free(w, t - 0.08, d) && free(w, t + 0.1, d)) return d; return null; } // the open place nearest to where the driver wants to be
// Where a driver should put the car with the machines ahead in mind: looks at each one at the moment the car will be there. eye: 0..1, how well this driver judges the time.
export function advise(c, lat, eye) {
  const v = Math.max(c.v, 12), hw = c.hw - 2; let best = lat, w8 = 0; const off = (w) => (1 - eye) * 0.9 * Math.sin((c.mood || 0.3) * 57 + w.s * 0.37 + (c.lane || 0) * 9); // each one errs in a way of its own, the same every time
  for (const w of WORKS) {
    const g = w.s - c.s; if (g > 190) break; const over = w.kind === 'belt' || w.kind === 'shift' || w.kind === 'shot' ? w.len : w.kind === 'block' ? w.len + 3 : 2; if (g < -over) continue; const eta = Math.max(0, g) / v; if (eta > 2.2) continue; const t = c.clock + eta + off(w), near = smooth(2.2, 1.3, eta); let q = null, pull = near;
    if (SOLID[w.kind]) { if (w8 >= 1) continue; const P = (c.plan ||= {}); if (P.w !== w || !(A(c.clock - P.t) < 0.05)) { P.w = w; P.t = c.clock; P.q = way(w, t, clamp(best, -hw, hw), hw); } /* thought through again twenty times a second */ q = P.q; pull *= 0.6 + 0.4 * eye; }
    else if (w.kind === 'anchor') { const a = anchorAt(w, t), need = w.r + 2, L = a - need, R = a + need, canL = L > -hw, canR = R < hw; if (A(best - a) < need) q = canL && canR ? (A(L - c.d) < A(R - c.d) ? L : R) : canL ? L : R; else continue; pull *= 0.6 + 0.4 * eye; }
    else if (w.kind === 'block') { if (Math.max(blockAt(w, t), blockAt(w, t + 0.25)) < 0.4) continue; q = -w.side * Math.max(hw * 0.55, Math.min(hw, -w.side * best)); }
    else if (w.kind === 'belt') { const s1 = w.lanes[0], s2 = w.lanes[1]; if (s1 === s2) continue; const sd = (s1 > 0 ? -1 : 1) * (c.energy < 0.25 && eye > 0.6 ? -1 : 1); q = sd * Math.max(hw * 0.42, Math.min(hw * 0.8, sd * best)); pull *= 0.5 + 0.5 * eye; } // with an empty tank a clever one takes the lane that charges
    else if (w.kind === 'vent') { if (A(best - w.d) > w.r + 1.6 || steamAt(w, t) < 1 && steamAt(w, t + 0.15) < 1 || (c.energy < 0.6 && eye > 0.6)) continue; q = w.d + (best > w.d ? 1 : -1) * (w.r + 2); if (A(q) > hw) q = w.d - Math.sign(q - w.d) * (w.r + 2); }
    else if (w.kind === 'shift') { q = clamp(best - w.dir * 2, -hw, hw); pull *= 0.4 + 0.6 * eye; }
    else if (w.kind === 'magnet') { if (eye < 0.5 || magnetAt(w, t) < 1) continue; q = clamp(w.d, -hw, hw); pull *= 0.6; }
    else if (w.kind === 'shot') { if (eye < 0.5 || !shotAt(w, t) || !shotAt(w, t + 0.35)) continue; q = clamp(best, -0.7, 0.7); }
    if (q !== null && pull > w8) { best = lerp(best, q, pull); w8 = pull; }
  }
  return clamp(best, -hw, hw);
}

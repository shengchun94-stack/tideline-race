// The machines of 鏽錨灣. Plain arithmetic on the race clock and no drawing (that is dock.js): every car, on every computer of a duel, meets the same anchor in the same place at the same time.
// None of them can hold a car for good: an anchor knocks it aside, a shut gate gives way, a sliding block pushes it over, steam throws it up, and the open bridge always throws far enough.
import { pathD } from './track.js';
import { clamp, lerp, smooth, mod } from './util.js';

const TAU = Math.PI * 2, A = Math.abs;
const KIND = { // T: seconds for one round. The rest in metres
  anchor: { T: 3.7, swing: 6.3, r: 1.45, len: 5 }, // swing: how far to each side, r: half its width
  belt: { fwd: 14, back: 15, top: 14, low: 26 }, // m/s² with and against you; how far above the usual top speed it can carry; the pace below which it does not brake
  gate: { T: 5.6, h: 1.7 }, // two leaves, one of them always shut
  block: { T: 5.8, len: 12.2, nose: 13, tail: 6, out: 4.3 }, // nose: the long slope a car slides off along
  vent: { T: 3.6, r: 2.3, lift: 7.6 },
  rails: { len: 1.5 },
  bridge: { l: 26, h: 3, gap: 22, least: 39 }, // least: the leaf throws a slow car across as well
};
export const WORKS = pathD.works.map((w) => ({ ...KIND[w.kind], ...w })).sort((a, b) => a.s - b.s);
const of = (k) => WORKS.filter((w) => w.kind === k), BLOCKS = of('block'), BRIDGE = of('bridge')[0], turn = (w, t) => mod(t / w.T + (w.ph || 0), 1);
pathD.gap = [BRIDGE.s + BRIDGE.l, BRIDGE.s + BRIDGE.l + BRIDGE.gap]; // nothing to stand on here
export const LEAF = { p: pathD, s: BRIDGE.s, l: BRIDGE.l, h: BRIDGE.h, d0: -20, d1: 20, own: true }; // the raised leaf is a ramp like the kickers in the city

export const anchorAt = (w, t) => w.swing * Math.sin(TAU * turn(w, t)); // sideways, metres from the middle
const leaf = (g) => (g < 0.4 ? 1 : g < 0.47 ? 1 - smooth(0.4, 0.47, g) : g > 0.93 ? smooth(0.93, 1, g) : 0);
export const gateAt = (w, t, side) => leaf(mod(turn(w, t) + (side > 0 ? 0.5 : 0), 1)); // 1 shut, 0 open
export const gateSoon = (w, t) => { const g = mod(turn(w, t), 0.5); return g > 0.26 && g < 0.5; }; // it is about to change
export const blockAt = (w, t) => { const g = turn(w, t); return w.out * (g < 0.34 ? 0 : g < 0.48 ? smooth(0.34, 0.48, g) : g < 0.84 ? 1 : 1 - smooth(0.84, 0.98, g)); }; // metres into the road
export const steamAt = (w, t) => { const g = turn(w, t); return g < 0.3 ? 1 : g > 0.76 ? 0.12 + 0.18 * smooth(0.76, 1, g) : 0; }; // 1: it blows, a little: it is about to
export const laneOf = (w, d) => w.lanes[d < 0 ? 0 : 1];

// How much of the road the sliding blocks take on this side (metres), and how steeply (metres per metre).
const cut = { d: 0, slope: 0 };
export function taken(s, side, t) {
  cut.d = cut.slope = 0; for (const w of BLOCKS) { if (w.side !== side || s < w.s - w.nose || s > w.s + w.len + w.tail) continue; const e = blockAt(w, t); if (e < 0.05) continue; if (s < w.s) { cut.d = (e * (s - w.s + w.nose)) / w.nose; cut.slope = e / w.nose; } else cut.d = s < w.s + w.len ? e : e * (1 - (s - w.s - w.len) / w.tail); } return cut;
}

// What the machines do to a car that has just moved. It tells about it through the car's own list of events.
export function meet(c, dt) {
  const t = c.clock, s = c.s, was = c.sWas ?? s, [g0, g1] = pathD.gap; if (s > g0 - 3 && s < g1 + 3 && c.y < 4.5) { c.reset(pathD, g1 + 10, clamp(c.d, -4, 4), 24, c.lap, true); c.evs.push('fished'); return; } /* only a car that backs into the channel gets here: it is lifted out on the far side */ c.sWas = s; c.wk = Math.max(0, (c.wk || 0) - dt); c.loose = Math.max(0, (c.loose || 0) - dt); c.belt = 0; c.steam = Math.max(0, (c.steam || 0) - dt); if (A(s - was) > 20) return;
  for (const w of WORKS) {
    if (s < w.s - 14) break; if (s > w.s + 110) continue;
    if (w.kind === 'anchor') { const a = anchorAt(w, t), e = c.d - a; if (c.wk > 0 || A(s - w.s) > 2.7 || A(e) > w.r + 0.95 || c.air > 0 && c.rise > 3.4) continue; const go = Math.cos(TAU * turn(w, t)), n = e + go * 1.1 > 0 ? 1 : -1; /* towards the side it is on, or the way the anchor swings */ c.wk = 0.9; c.v *= 0.74; const room = c.hw - 1.6 - n * c.d; c.psi += n * Math.min(0.12, Math.max(0, room) * 0.03); c.beta = clamp(c.beta - n * 0.34, -0.8, 0.8); c.om *= 0.3; if (c.hook) { c.lock = c.dr; c.used = 1; } c.dr = c.hook = 0; c.hit = Math.max(c.hit, 0.75); c.hitN = -n; c.kick = 0; c.evs.push('clang'); c.by = w; }
    else if (w.kind === 'belt') { if (s < w.s || s > w.s + w.len || c.air || A(c.d) < 0.35) continue; const q = laneOf(w, c.d); c.belt = q; if (q > 0) { if (c.v < c.P.top + w.top) c.v += w.fwd * dt; } else if (c.v > w.low) c.v -= w.back * dt; if (was < w.s) c.evs.push(q > 0 ? 'beltF' : 'beltB'); }
    else if (w.kind === 'gate') { if (!(was <= w.s && s > w.s) || c.air && c.rise > w.h) continue; const sd = c.d < 0 ? -1 : 1, k = gateAt(w, t, sd); if (k < 0.45) continue; c.v *= lerp(1, 0.58, k); c.hit = Math.max(c.hit, 0.8 * k); c.hitN = c.d < 0 ? -1 : 1; c.kick = 0; c.evs.push('gate'); c.by = w; c.bySide = sd; }
    else if (w.kind === 'vent') { if (c.air || A(s - w.s) > w.r + 0.6 || A(c.d - w.d) > w.r + 0.5 || steamAt(w, t) < 1 || c.steam > 0) continue; c.vy = w.lift; c.y += 0.12; c.air = 1; c.airT = 0; c.loose = 1.6; c.steam = 1.2; c.evs.push('steam'); c.by = w; }
    else if (w.kind === 'rails') { if (was <= w.s && s > w.s && !c.air) { c.hv -= Math.min(2.4, A(c.v) * 0.045); c.evs.push('rails'); } }
    else if (w.kind === 'bridge') { const e = w.s + w.l; if (s > w.s && s < e + 2) { c.loose = 2.4; if (s > e - 14 && c.v < w.least && c.v > 0.5) c.v = Math.min(w.least, c.v + Math.max(70, (w.least * w.least - c.v * c.v) / (2 * Math.max(0.6, e - s))) * dt); /* enough to be fast at the edge, wherever it started */ if (was < w.s + 4 && s >= w.s + 4) c.evs.push('leaf'); } }
  }
}

// In the narrow lanes the containers stand close: keeps the lens between them while the view swings round in a hairpin. p: where the lens would be.
const nq = {};
export function indoors(c, p) {
  const P = pathD, [a, b] = P.cuts; if (c.s < a || c.s > b) return; let m = 1e9, at = c.s; for (let s = c.s - 12; s <= c.s + 6; s += 2) { P.at(s, 0, nq); const d = (p.x - nq.x) ** 2 + (p.z - nq.z) ** 2; if (d < m) { m = d; at = s; } }
  for (let i = 0; i < 2; i++) { P.at(at, 0, nq); at += clamp((p.x - nq.x) * nq.tx + (p.z - nq.z) * nq.tz, -2, 2); } P.at(at, 0, nq); const d = (p.x - nq.x) * nq.rx + (p.z - nq.z) * nq.rz, o = A(d) - P.sample(P.hw, at) - 0.7; if (o > 0) { p.x -= Math.sign(d) * o * nq.rx; p.z -= Math.sign(d) * o * nq.rz; }
}

// Where a driver should put the car with the machines ahead in mind: looks at each one at the moment the car will be there. eye: 0..1, how well this driver judges the time.
export function advise(c, lat, eye) {
  const v = Math.max(c.v, 12), hw = c.hw - 2; let best = lat, w8 = 0; const off = (w) => (1 - eye) * 0.9 * Math.sin((c.mood || 0.3) * 57 + w.s * 0.37 + (c.lane || 0) * 9); // each one errs in a way of its own, the same every time
  for (const w of WORKS) {
    const g = w.s - c.s; if (g > 190) break; const over = w.kind === 'belt' ? w.len : w.kind === 'block' ? w.len + 3 : 2; if (g < -over) continue; const eta = Math.max(0, g) / v; if (eta > 2.6) continue; const t = c.clock + eta + off(w), near = smooth(2.6, 1.5, eta); let q = null, pull = near;
    if (w.kind === 'anchor') { const a = anchorAt(w, t), need = w.r + 2.3, L = a - need, R = a + need, canL = L > -hw, canR = R < hw; if (A(best - a) < need) q = canL && canR ? (A(L - c.d) < A(R - c.d) ? L : R) : canL ? L : R; else continue; }
    else if (w.kind === 'gate') { const sd = gateAt(w, t, -1) > gateAt(w, t, 1) ? 1 : -1; q = sd * Math.max(hw * 0.5, Math.min(hw, sd * best)); }
    else if (w.kind === 'block') { if (Math.max(blockAt(w, t), blockAt(w, t + 0.25)) < 0.4) continue; q = -w.side * Math.max(hw * 0.55, Math.min(hw, -w.side * best)); }
    else if (w.kind === 'belt') { const s1 = w.lanes[0], s2 = w.lanes[1]; if (s1 === s2) continue; const sd = s1 > 0 ? -1 : 1; q = sd * Math.max(hw * 0.42, Math.min(hw * 0.8, sd * best)); pull *= 0.4 + 0.6 * eye; }
    else if (w.kind === 'vent') { if (A(best - w.d) > w.r + 1.6 || steamAt(w, t) < 1 && steamAt(w, t + 0.15) < 1 || (c.energy < 0.6 && eye > 0.6)) continue; q = w.d + (best > w.d ? 1 : -1) * (w.r + 2); if (A(q) > hw) q = w.d - Math.sign(q - w.d) * (w.r + 2); }
    if (q !== null && pull > w8) { best = lerp(best, q, pull); w8 = pull; }
  }
  return clamp(best, -hw, hw);
}

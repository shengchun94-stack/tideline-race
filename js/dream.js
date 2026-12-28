// The rules of 再睡五分鐘, a race through a dream. Plain arithmetic on the race clock and no drawing (that is nap.js), so every computer of a duel dreams the same dream.
// Nothing in here stops a car. Some of it wants to be hit (ducks, socks), some to be missed by a hair (sheep, pearls), some to be ridden, and some asks a question: a wrong answer costs speed and the streak.
import { pathN } from './track.js';
import { clamp, lerp, smooth, mod, damp, wrapAngle } from './util.js';
import { prize, fill, meetsBox, blow, skim } from './works.js';

const P = pathN, TAU = Math.PI * 2, A = Math.abs;
const KIND = { // T: seconds for one round. gain: what it puts into the tank. hs, hd, tall: half its length along and across the road, and its height. The rest in metres
  sheep: { T: 5.4, n: 3, hops: 4, high: 2.5, far: 8, hs: 1.0, hd: 1.25, tall: 1.5, keep: 0.84, gain: 0.1 }, // keep: the share of its speed that a car has left after hitting one. n of them on their way across, one after the other
  pearl: { T: 4.8, n: 3, hops: 0, high: 0, far: 9, hs: 1.35, hd: 1.35, tall: 2.6, keep: 0.8, gain: 0.1 },
  duck: { hs: 1.15, hd: 1.15, tall: 2.2, gain: 0.09, back: 5 }, // back: seconds until it bobs up again
  sock: { n: 4, hs: 1.3, hd: 1.1, tall: 2.4, gain: 0.09, back: 3 },
  pillow: { r: 3.5, up: 10.4, gain: 0.08 },
  exam: { keep: 0.86, right: 0.2 }, // three sheets side by side, one for every answer
  piano: { keys: 45, gain: 0.5 },
  truck: { gain: 0.35, long: 330 }, // long: how far a car stays a cube
  lift: { T: 4.2, out: 18 }, // out: where it lets a car go again
  back: { ease: 48 }, // the first and last metres, in which the body comes round
  cam: { gain: 0.15 },
  ad: { T: 5, gain: 0.15, keep: 0.82 }, // the advertisement can be skipped during the last two seconds of a round
  loo: { T: 3.7, out: 54, C: 19, R: 13 }, // C: how far on the middle of the bowl is, R: its rim
  drum: { R: 11.5, turns: 2, ease: 34 }, // ease: how long the road takes to curl up into the drum and to lie flat again
  dryer: { push: 34, top: 28, gain: 0.3 },
  cat: { T: 4.4, low: 2.4, high: 1.9, leap: 0.3 }, // how high its side is, how much a breath adds, and how far up a car leaves it
  slipper: { T: 3.4, lift: 17, hs: 6.4, hd: 3.6, keep: 0.74, gain: 0.26, flat: 2.6, near: 24 },
};
export const THINGS = P.works.map((q) => { const w = { ...KIND[q.kind], ...q, hw: P.sample(P.hw, q.s) }; w.F = w.hw + (w.far || 0); if (w.row) w.n = w.row.length; return w; }).sort((a, b) => a.s - b.s);
const one = (k) => THINGS.find((w) => w.kind === k);
export const TRUCK = one('truck'), LIFT = one('lift'), BACKW = one('back'), LOO = one('loo'), DRUM = one('drum'), CAT = one('cat'), PIANO = one('piano'), CAM = one('cam'), AD = one('ad'), DRYER = one('dryer'), RIDES = [LIFT, LOO];
const turn = (w, t) => mod(t / w.T + (w.ph || 0), 1);

// ---- things that cross the road, bob in the bath or tumble in the wash -------
// What a car has just sent flying is remembered on the thing itself: hit[i] = when, where and how fast. A fresh race forgets it all.
export const calm = () => { for (const w of THINGS) { w.hit = w.n ? Array(w.n).fill(null) : null; w.at = -99; w.rip = [-99, -99, -99]; w.tear = [0, 0, 0]; w.glow = w.keys ? new Float32Array(w.keys).fill(-99) : null; w.ouch = -99; } };
calm();
const fly = (h, t, o) => { const q = t - h.t, u = (1 - Math.exp(-0.55 * q)) / 0.55; o.s = h.s + h.v * 1.12 * u; o.d = h.d + h.n * 5.5 * q; o.h = h.h + 14 * q - 11.5 * q * q; o.a = 7 * q; o.k = 1; o.on = q < 2.6 ? 1 : 0; o.fly = 1; return o; };
export const rollAt = (s) => TAU * DRUM.turns * smooth(DRUM.s + DRUM.ease * 0.6, DRUM.s + DRUM.len - DRUM.ease * 0.6, s); // how far round the drum the way ahead lies
export const curl = (s) => smooth(DRUM.s - DRUM.ease, DRUM.s, s) * (1 - smooth(DRUM.s + DRUM.len, DRUM.s + DRUM.len + DRUM.ease, s)); // 0: the road is flat, 1: it is the inside of the drum
const SPIN = 0.75; // rad/s, the drum itself
// Where one of them is. s, d: metres along the road from its place, and across it. h: height of its feet. a: how far it has tumbled. k: size. on: 0 while there is nothing to see. dir: the way it goes
export function thingAt(w, t, i, o) {
  const hit = w.hit[i]; o.fly = 0; o.a = 0; o.k = 1; o.on = 1; o.s = 0; o.dir = w.dir || 1; o.u = 0;
  if (w.kind === 'duck') { if (hit) { if (t - hit.t < w.back) return fly(hit, t, o); o.k = smooth(0, 0.35, t - hit.t - w.back); } o.d = w.row[i] + 0.9 * Math.sin(t * 0.8 + i * 2.1 + w.s); o.h = 0.12 * Math.sin(t * 1.9 + i * 1.3) - 0.25; o.dir = Math.cos(t * 0.8 + i * 2.1 + w.s) > 0 ? 1 : -1; return o; }
  if (w.kind === 'sock') { if (hit) { if (t - hit.t < w.back) return fly(hit, t, o); o.k = smooth(0, 0.35, t - hit.t - w.back); } o.d = DRUM.R * wrapAngle((i / w.n + (w.ph || 0)) * TAU + t * SPIN - rollAt(w.s)); o.h = 0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.7); o.u = t * 0.9 + i; return o; }
  const k = t / w.T + (w.ph || 0) + i / w.n, lap = Math.floor(k), u = k - lap; if (hit && hit.lap === lap) return fly(hit, t, o); o.u = u; o.lap = lap; o.d = o.dir * w.F * (2 * u - 1); o.h = w.hops ? w.high * A(Math.sin(Math.PI * u * w.hops)) : 0; return o;
}
const T1 = {};
function knock(c, w, i, t, o) { w.hit[i] = { t, lap: o.lap, s: o.s, d: o.d, h: Math.max(0.3, o.h), v: Math.max(24, Math.cos(c.psi - Math.atan2(c.q.tz, c.q.tx)) * c.v), n: Math.sign(o.d - c.d) || 1 }; c.pick = i; if (w.keep) { if (w.kind === 'sheep') c.sheep = 0; /* counting starts again */ blow(c, w, w.kind, w.keep); return; } const two = w.kind === 'sock' && ++c.socks % 2 === 0; prize(c, w.gain * (two ? 2.5 : 1)); c.evs.push(two ? 'pair' : w.kind); c.by = w; }
function touch(c, w, t) { if (A(c.s - w.s) > 5) return; for (let i = 0; i < w.n; i++) { thingAt(w, t, i, T1); if (!T1.on || T1.fly || T1.k < 0.7 || T1.h - c.rise > 1.25 || c.rise - T1.h > w.tall || !meetsBox(c, w.s, T1.d, w.hs, w.hd)) continue; knock(c, w, i, t, T1); } }

// Sheep and pearls that are missed pay, and the closer the more. Right under a sheep in mid-air is as close as it gets.
const T2 = {}, side = (c) => 1.02 + 1.32 * A(Math.sin(c.psi + c.beta - Math.atan2(c.q.tz, c.q.tx)));
function spare(c, w, t) { const f = side(c); let m = 99; for (let i = 0; i < w.n; i++) { thingAt(w, t, i, T2); if (!T2.on || T2.fly) continue; const e = A(c.d - T2.d) - w.hd - f; if (T2.h - c.rise > 1.25) { if (e < 0) m = Math.min(m, -1); } else m = Math.min(m, Math.max(0, e)); } return m; }
function herd(c, w, t) {
  const far = w.hs + 2.3; touch(c, w, t); if (A(c.s - w.s) < far) { if (c.eyeW !== w) { c.eyeW = w; c.eyeM = 99; } c.eyeM = Math.min(c.eyeM, spare(c, w, t)); }
  if (c.eyeW !== w || c.s < w.s + far) return; c.eyeW = null; if (c.sore === w) { c.sore = null; return; } if (w.kind === 'pearl') { skim(c, w, c.eyeM); return; } c.sheep++; if (!skim(c, w, c.eyeM, 'count')) { c.got = 0; c.evs.push('count'); }
}

// ---- the other pieces --------------------------------------------------------
export const lane = (w, d) => (d < -w.hw / 3 ? 0 : d > w.hw / 3 ? 2 : 1);
export const MARKS = [[1, 1, 0], [1, 0, 1], [0, 1, 0]]; // which answers count as right: 1+1 is a field or a king, never two; it is still early, or five minutes more; nobody asked how many apples
export const breath = (t) => 0.5 + 0.5 * Math.sin((TAU * t) / CAT.T); // 1: the cat has breathed in
export const heave = (s, t) => { const x = ((s - CAT.s) / CAT.len) * 2 - 1; if (x <= -1 || x >= 1) return 0; const b = 1 - x * x; return b * b * (CAT.low + CAT.high * breath(t)); }; // its side, over which the road leads
export const skipAt = (t) => { const g = turn(AD, t); return g < 0.2 ? 3 : g < 0.4 ? 2 : g < 0.6 ? 1 : 0; }; // seconds until the advertisement can be skipped
const HOP = 9, ouch = (u) => (u < 0 || u > 1.3 ? 0 : u < 0.22 ? HOP * Math.sin((u / 0.22) * (Math.PI / 2)) : HOP * (1 - smooth(0.22, 1.3, u))); // a foot that a car has run into jumps up and is put down again
export const slapAt = (w, t) => { const k = t / w.T + (w.ph || 0), n = Math.floor(k), u = k - n, o = ouch(t - (w.ouch ?? -99)); return { n, side: n & 1 ? 1 : -1, d: (n & 1 ? 1 : -1) * (w.hw / 2 - 0.4), u, h: Math.max(o, w.lift * (u < 0.5 ? 1 : u < 0.56 ? 1 - ((u - 0.5) / 0.06) ** 2 : u < 0.72 ? 0 : 1 - (1 - clamp((u - 0.72) / 0.24)) ** 2)), down: u >= 0.56 && u < 0.72 && !o }; }; // which side of the road the slipper is over, and how high its sole
const up = (c, v, loose) => { c.vy = v; c.y += 0.12; c.air = 1; c.airT = 0; c.loose = c.tossed = loose; };

const DO = {
  sheep: herd, pearl: herd, duck: touch, sock: touch,
  pillow(c, w, t) { if (c.air || c.steam > 0 || A(c.s - w.s) > w.r + 0.6 || A(c.d - w.d) > w.r + 0.5) return; up(c, w.up, 2.2); c.steam = 0.5; w.at = t; prize(c, w.gain); c.evs.push('pillow'); c.by = w; },
  exam(c, w, t, dt, was) { if (was >= w.s || c.s < w.s) return; const i = lane(w, c.d), ok = MARKS[w.q][i]; w.rip[i] = t; w.tear[i] = c.d; c.pick = i; if (!ok) return blow(c, w, 'exam', w.keep); prize(c, w.right); c.kick = Math.max(c.kick, 1.7); c.by = w; c.evs.push('exam'); },
  piano(c, w, t) { if (c.s < w.s || c.s >= w.s + w.len) return; const i = Math.floor(((c.s - w.s) / w.len) * w.keys); if (i === c.key || c.rise > 1.5) return; c.key = i; w.glow[i] = t; fill(c, w.gain / w.keys); c.evs.push('key'); },
  truck(c, w, t, dt, was) { const e = w.s + w.len; if (was < w.s && c.s >= w.s) c.evs.push('truck'); if (was < w.s + 16 && c.s >= w.s + 16) { c.hv = -3.2; c.evs.push('crush'); } if (was < e && c.s >= e) { prize(c, w.gain); c.kick = 1.6; c.evs.push('cube'); c.by = w; } if (c.s > e && c.s < e + w.long) { if (!c.air && c.input.gas && c.v < c.P.top + 10) c.v += 9 * dt; c.hopT = (c.hopT || 0) + dt; if (c.hopT > 0.42 && !c.air) { c.hopT = 0; c.hv += 2.2; } } if (was < e + w.long && c.s >= e + w.long) c.evs.push('pop'); },
  lift(c, w, t, dt, was) { if (was < w.s && c.s >= w.s) board(c, w); },
  loo(c, w, t, dt, was) { if (was < w.s && c.s >= w.s) board(c, w); },
  back(c, w, t, dt, was) { const e = w.s + w.len; if (was < w.s && c.s >= w.s) c.evs.push('back'); if (was < e - w.ease && c.s >= e - w.ease) c.evs.push('front'); if (c.s > w.s && c.s < e) fill(c, 0.05 * dt); },
  cam(c, w, t, dt, was) { if (was >= w.s || c.s < w.s) return; w.at = t; prize(c, w.gain); c.evs.push('photo'); c.by = w; },
  ad(c, w, t, dt, was) { if (was >= w.s || c.s < w.s) return; const go = lane(w, c.d) === 2 && skipAt(t) === 0; w.at = t; w.skipped = go; w.hole = c.d; if (!go) return blow(c, w, 'advert', w.keep); prize(c, w.gain); c.kick = Math.max(c.kick, 2); c.evs.push('skip'); c.by = w; },
  drum(c, w, t, dt, was) { if (was < w.s && c.s >= w.s) c.evs.push('drum'); if (was < w.s + w.len && c.s >= w.s + w.len) c.evs.push('washed'); },
  dryer(c, w, t, dt, was) { if (c.s < w.s || c.s > w.s + w.len) return; if (was < w.s) { c.evs.push('dryer'); prize(c, 0.08); } if (c.v < c.P.top + w.top) c.v += w.push * dt; fill(c, w.gain * dt); c.blow = 1; },
  cat(c, w, t, dt, was) { if (c.s < w.s || c.s > w.s + w.len) return; c.loose = 2.4; if (was < w.s) { c.evs.push('cat'); prize(c, 0.08); } const m = w.s + w.len * w.leap; if (was < m && c.s >= m && !c.air) { up(c, clamp(c.v * (heave(m + 1, t) - heave(m - 1, t)) * 0.5 + 2.2 * breath(t), 3, 12.5), 2.4); c.evs.push('belly'); } }, // over its side and off it, and further while it breathes in
  slipper(c, w, t) {
    const q = slapAt(w, t), g = c.s - w.s; if (A(g) > w.near || c.flat > 0) return; const id = w.s * 1e4 + q.n, once = c.beat !== id, under = A(g) < w.hs + 1.6 && A(c.d - q.d) < w.hd + 0.8;
    if (once && under && q.u > 0.545 && q.u < 0.575) { c.beat = c.trod = id; blow(c, w, 'slap', w.keep); c.flat = w.flat; c.vy = 0; } // right under it
    else if (once && q.u >= 0.56 && q.u < 0.60 && !c.air && !under) { c.beat = id; const k = 1 - A(g) / w.near; up(c, 5 + 4 * k, 1.8); c.close = 9; prize(c, 0.04 + w.gain * k * k); if (k > 0.55) c.kick = Math.max(c.kick, 1.2); c.evs.push('shock'); c.by = w; } // the whole road jumps: the nearer the sole, the higher
    else if (c.trod !== id && q.down && A(c.d - q.d) < w.hd + 0.8 && g < w.hs + 1.6 && g > -w.hs - 2.3 - Math.max(0.3, c.v * 0.07)) { c.beat = c.trod = id; w.ouch = t; up(c, 5, 1.6); blow(c, w, 'sole', 0.86); } // into her heel: the foot jumps up, just before the nose is there, and the car hops through under it
  },
};

// ---- two rides: the car does not drive, it is taken along --------------------
export const FLOOR = 0.56; // how far up the lift stops by mistake
const Y0 = P.sample(P.y, LIFT.s - 2), Y1 = P.sample(P.y, LIFT.s + LIFT.out + 4), B0 = P.sample(P.y, LOO.s - 2), B1 = P.sample(P.y, LOO.s + LOO.out + 4); export const LEVEL = { Y0, Y1, B0, B1 };
export const bowl = (r) => B0 - 1.6 - 9.2 * (1 - Math.pow(clamp(r / LOO.R), 1.9)); // height of the porcelain at this distance from the middle
const c0 = {};
// u: 0..1, how far the ride has got. d: where across the road the car came from. o: x, y, z, yaw, s, k (size), bank
export function rideAt(w, u, d, o) {
  const p = P.at(w.s, 0, c0), n = Math.hypot(p.tx, p.tz), tx = p.tx / n, tz = p.tz / n, put = (s, e, y) => { o.x = p.x + tx * s - tz * e; o.z = p.z + tz * s + tx * e; o.y = y; }; o.yaw = Math.atan2(tz, tx); o.k = 1; o.bank = 0; o.s = w.s + 1; o.d = d; o.gone = 0;
  if (w === LIFT) { const h = u < 0.30 ? FLOOR * smooth(0.02, 0.30, u) : u < 0.62 ? FLOOR : FLOOR + (1 - FLOOR) * smooth(0.62, 0.90, u), s = 8 * smooth(0, 0.10, u) + (w.out - 8) * clamp((u - 0.90) / 0.10) ** 2; put(s, d, lerp(Y0, Y1, h)); o.s = w.s + Math.min(s, w.out); return o; }
  const a0 = 0.15, a1 = 0.72, a2 = 0.80, a3 = 0.86; // over the rim, round and round, down, and out of the tap
  if (u < a0) { const q = u / a0; put(lerp(0, w.C - w.R * 0.8, q), d * (1 - 0.6 * q), B0 + 4.4 * q * (1 - q) * 1.6 + (bowl(w.R * 0.8) + 0.5 - B0) * q * q); o.yaw += 0.5 * q; o.bank = 0.4 * q; return o; }
  if (u < a2) { const q = clamp((u - a0) / (a1 - a0)), z = clamp((u - a1) / (a2 - a1)), e = q * q * 0.55 + q * 0.45, g = TAU * 3.1 * e, r = lerp(w.R * 0.8, 1.1, Math.pow(q, 0.8)), cs = Math.cos(g), sn = Math.sin(g), dd = d * 0.4 * (1 - q); put(w.C - r * cs, r * sn + dd, bowl(r) + 0.5 - 13 * z * z); o.yaw += Math.PI / 2 - g + 0.0 + (Math.PI / 2) * -1 + smooth(0, 0.15, q) * (Math.PI / 2) + 3 * q * q; o.bank = 0.5 * (1 - 0.5 * q); o.k = lerp(1, 0.34, q) * (1 - 0.6 * z); o.s = w.s + 2; return o; }
  if (u < a3) { put(w.out - 9, 0, B1 + 9.2); o.k = 0.2; o.gone = 1; o.s = w.s + 3; return o; }
  const q = (u - a3) / (1 - a3); put(w.out - 9 + 9 * q, d * 0.8 * q, B1 + 9.2 * (1 - q * q)); o.k = lerp(0.3, 1, smooth(0, 0.8, q)); o.s = q < 0.5 ? w.s + 4 : w.s + w.out - 9 + 9 * q; return o;
}
function board(c, w) { c.ride = { w, t: 0, v: Math.max(c.v, 62), d: clamp(c.d, -5.6, 5.6) }; c.dr = 0; c.hook = 0; c.air = 0; c.airT = 0; c.vy = 0; c.boosting = 0; c.lit = false; c.om = 0; c.st = 0; c.hv = 0; c.evs.push(w.kind); }
const o1 = {};
export function pose(c, w, u, d) { rideAt(w, u, d, o1); c.x = o1.x; c.y = o1.y; c.z = o1.z; c.psi = o1.yaw; c.beta = c.cross = 0; c.s = o1.s; c.d = o1.d; c.size = o1.k; c.gone = o1.gone; c.sF = 0; c.sR = o1.bank; }
P.dial = (c) => { // what the speedometer says while a car is taken along: floors in the lift, turns in the toilet
  const w = c.ride.w, u = clamp(c.ride.t / w.T); if (w === LIFT) return [String(Math.round(u < 0.62 ? lerp(3, 7, smooth(0.02, 0.30, u)) : lerp(7, 87, smooth(0.62, 0.90, u)))), '樓', '電梯'];
  if (u > 0.79) return ['?', '樓', '水管']; const q = clamp((u - 0.15) / 0.57); return [(3.1 * (q * q * 0.55 + q * 0.45)).toFixed(1), '圈', '沖水']; };
const CUES = { lift: [0.30, 0.62, 0.90], loo: [0.13, 0.72, 0.86] }; // when something is to be heard or said
export function ride(c, dt) {
  const r = c.ride, w = r.w, a = r.t / w.T; r.t += dt; c.lapT += dt; const u = clamp(r.t / w.T); pose(c, w, u, r.d); c.v = 0; c.ax = 0; c.hit = Math.max(0, c.hit - dt * 3); c.stuck = 0; c.steam = 0; c.kick = 0; c.jet = damp(c.jet, 0, 6, dt); c.rpm = damp(c.rpm, 0.16, 4, dt); fill(c, dt * 0.3); if (c.chainT > 0) c.chainT = Math.max(0.5, c.chainT - dt); P.at(c.s, 0, c.q);
  CUES[w.kind].forEach((q, i) => { if (a < q && u >= q) c.evs.push(w.kind + (i + 1)); });
  if (u < 1) return; const q = P.at(w.s + w.out, r.d * 0.8, {}); Object.assign(c, { ride: null, size: 1, gone: 0, s: w.s + w.out, x: q.x, y: q.y, z: q.z, d: r.d * 0.8, psi: Math.atan2(q.tz, q.tx), v: r.v, kick: 1.6, energy: 1, sR: 0, sWas: w.s + w.out, hw: q.hw }); if (w === LOO) c.landed = 1; c.evs.push(w.kind + 'Out');
}

// ---- what the road does to the bodies on it ----------------------------------
P.heave = heave; // vehicle.js asks for these three where it draws or grounds a car; no other road has them
P.turn = (s) => { const w = BACKW, e = w.s + w.len; return s <= w.s || s >= e ? 0 : Math.PI * (smooth(w.s, w.s + w.ease, s) + smooth(e - w.ease, e, s)); }; // half a turn of the body, and half a turn on to the front again
const CUBE = [0.46, 1.62, 1.06]; P.mold = (s) => (s > TRUCK.s + 16 && s < TRUCK.s + TRUCK.len + TRUCK.long ? CUBE : null);
// The drum bends space: a place d metres off the middle lies that far up the wall, and the wall itself goes round.
export function warp(s, d, h, o = {}, roll = 0) { // a place on the curled road, in the world
  const k = curl(s), p = P.at(s, 0, c0), n = Math.hypot(p.tx, p.tz), rx = -p.tz / n, rz = p.tx / n, f = roll + (k * d) / DRUM.R, e = d * (1 - k), R = DRUM.R - h, cs = Math.cos(f), sn = Math.sin(f); o.x = p.x + rx * (sn * R + cs * e); o.z = p.z + rz * (sn * R + cs * e); o.y = p.y + DRUM.R - cs * R + sn * e; o.f = f; return o;
}
export function twist(s, d, o) { // the same for something solid: the axis and the angle to turn it by, and what to take off its place across the road first. Nothing outside the drum
  const k = curl(s); if (k <= 0) return null; const p = P.at(s, 0, c0), n = Math.hypot(p.tx, p.tz); o.f = rollAt(s) + (k * d) / DRUM.R; o.tx = p.tx / n; o.tz = p.tz / n; o.x = p.x; o.y = p.y + DRUM.R; o.z = p.z; o.e = k * d; return o;
}
P.twist = twist;

// ---- every step of every car -------------------------------------------------
const FADE = ['loose', 'steam', 'chainT'];
export function meet(c, dt) {
  const s = c.s, was = c.sWas ?? s; c.sWas = s; for (const k of FADE) if (c[k] > 0) c[k] = Math.max(0, c[k] - dt); c.blow = 0; if (A(s - was) > 20) return;
  for (const w of THINGS) { if (s < w.s - 30) break; if (s < w.s + (w.len || 0) + 400) DO[w.kind](c, w, c.clock, dt, was); if (c.ride) return; }
}
// Another player's car in a duel went from a to b: what stood in its way flies on this computer as well. Returns the last thing it touched, for the ears.
export function witness(c, a, b, t) {
  let hit = null; if (b <= a || b - a > 24) return hit; for (const w of THINGS) { const pass = w.s >= a && w.s < b; if (!pass && w.kind !== 'piano') continue;
    if (w.n) for (let i = 0; i < w.n; i++) { thingAt(w, t, i, T1); if (T1.on && !T1.fly && T1.h < 1.4 && A(T1.d - c.d) < w.hd + 1.1) { w.hit[i] = { t, lap: T1.lap, s: 0, d: T1.d, h: Math.max(0.3, T1.h), v: Math.max(24, c.v), n: Math.sign(T1.d - c.d) || 1 }; hit = w; } }
    if (w.kind === 'exam') { w.rip[lane(w, c.d)] = t; w.tear[lane(w, c.d)] = c.d; } if (w.kind === 'cam') w.at = t; if (w.kind === 'ad') { w.at = t; w.hole = c.d; w.skipped = lane(w, c.d) === 2 && skipAt(t) === 0; } if (w.kind === 'pillow' && A(c.d - w.d) < w.r + 0.5) { w.at = t; hit = w; } if (w.kind === 'slipper') { const q = slapAt(w, t); if (q.down && A(c.d - q.d) < w.hd + 1) { w.ouch = t; hit = w; } }
    if (w.kind === 'piano' && b > w.s && b < w.s + w.len) w.glow[Math.floor(((b - w.s) / w.len) * w.keys)] = t; } return hit;
}
// How a driver reads the dream: the better ones find the gap between the sheep, take the right answer, the button that skips the advertisement, and the side the slipper leaves free. eye: 0..1
const open = (w, t, d) => { for (let i = 0; i < w.n; i++) { thingAt(w, t, i, T2); if (T2.on && !T2.fly && T2.h < 1.5 && A(T2.d - d) < w.hd + 1.5) return false; } return true; };
export function advise(c, lat, eye) {
  const v = Math.max(c.v, 12), hw = c.hw - 2.2; for (const w of THINGS) { const g = w.s - c.s; if (g > 170) break; if (g < -2) continue; const eta = g / v, near = smooth(2.1, 1.1, eta); if (near <= 0) continue; const t = c.clock + eta + (1 - eye) * 0.8 * Math.sin((c.mood || 0.3) * 57 + w.s * 0.37 + (c.lane || 0) * 9); let q = null;
    if (w.kind === 'sheep' || w.kind === 'pearl') { if (eta > 1.6) continue; for (let e = 0; e < 2 * hw && q === null; e += 0.7) for (const d of [lat + e, lat - e]) if (A(d) <= hw && open(w, t - 0.05, d) && open(w, t + 0.08, d)) { q = d; break; } if (q === null || A(q - lat) < 0.1) { q = null; continue; } }
    else if (w.kind === 'exam') { if (Math.sin(w.s * 1.7 + (c.lane || 0) * 5 + (c.mood || 0) * 40) > eye * 1.6 - 0.9) continue; let b = 1e9; MARKS[w.q].forEach((ok, i) => { const d = (i - 1) * w.hw * 0.62; if (ok && A(d - c.d) < b) { b = A(d - c.d); q = d; } }); }
    else if (w.kind === 'ad' && eye > 0.6 && skipAt(t) === 0) q = w.hw * 0.62;
    else if (w.kind === 'slipper' && eye > 0.4) { const e = slapAt(w, t); if (e.u > 0.42 && e.u < 0.74) q = -e.side * hw * 0.6; }
    if (q !== null) return clamp(lerp(lat, q, near * (0.5 + 0.5 * eye)), -hw, hw); }
  return clamp(lat, -hw, hw);
}

// Car dynamics (course angle + slip angle model), collisions, and the rival driver.
import * as THREE from 'three';
import { pathA, pathB, pathP, Z, BRIDGE } from './track.js';
import { clamp, lerp, damp, smooth, wrapAngle, mod } from './util.js';

// Every car has a temperament of its own. top: m/s. acc, push: engine and jets. over: what the jets add to the top speed. burn: tank spent per second.
// gain, air: how fast slides and flights fill the tank. shed: share of the usual speed a slide costs. hold: speed below which a slide costs none, unless one brakes. mass: who shoves whom.
// lau: the launch (a: thrust, v: extra top speed, T: seconds; up: how fast the charge builds, lo..hi: the mark to hit).
// form: strength early and late in the race (e: engine, h: handling, g: charging, j: jets, f: slow refill).
const RAW = globalThis.RAWK || { a: 0.4, b: 2.1, off: 1.5, end: 7, nose: 0.9, more: 0.5, knee: 32, ease: 0.5, brake: 14, late: 22, slow: 45, fast: 70, coast: 0.2, jets: 0.6, own: 0.5, push: 1.5, scrub: 4, calm: 36, swing: 0.9, follow: 7, pull: 4, slack: 9, c: 0.7, turn: 4, back: 2.4, cap: 1.8, lean: 0.9, tilt: 0.5, rest: 0.04, rub: 0.85, spin: 0.2, stun: 0.45, once: 1, tame: 0.8, wait: 2.6 }; // the player's own braked slide. a, b: the turn with no arrow key and what a full key adds, in shares of the slide grip. off, end: how soon steering out and letting go end it. nose, more: how far the tail hangs out (radians, without and with the key). knee, ease: above this speed (m/s) only this share of any more speed opens the arc. brake, late, slow, fast: what the brake takes (m/s²), little at the usual speed of a hairpin and as much as on the straight at great speed. coast: what lifting off costs, against an ordinary slide. jets: how much of the boost pushes into the bend. own: how much of a car's difference in grip counts here, or the light one spins past every line. push: how quickly engine and jets lose their hold on the road as the car turns across it (power of the cosine). scrub: what the tyres take while they slide sideways (m/s², fully across). calm: below this pace the car turns no quicker, or a slow one would spin round. swing, follow: how long the body takes to come round (s), and how quickly it answers the key after that (1/s). pull, slack: how quickly the way it travels follows the key into the bend, and how quickly that dies away (1/s): the lower pull, the further it slides on sideways first. c, turn: the opposite key, much weaker than the key into the bend, and how quickly it takes hold. back, cap: the body coming home, never faster than cap (rad/s). lean, tilt: the angle speed goes by, whatever the eye sees. rest, rub, spin: what a rail leaves of the speed against it, of the body's angle and of the turn: it leads the car along instead of throwing it back. stun: no new slide for so long after a blow (s). once: one press of the key, one braked slide. tame, wait: the sharpest turn right after a blow (rad/s), and how long until the steering is itself again (s). Nothing in it knows the road
const pace = (v) => Math.max(RAW.calm, v < RAW.knee ? v : RAW.knee + (v - RAW.knee) * RAW.ease);
const HOLD = 3.2, TIGHT = 1 / 92, EASE = 3, MID = 0.66, SPAN = 0.34, BACK = 1.4, FOLLOW = 0.2; // a braked slide keeps its line up to this many times that load and only then runs wide; the bends it works in
const HOOK = 3; // how hard a braked slide may corner, against an ordinary one
export const PERF = {
  fin: { top: 86.8, acc: 21.7, grip: 30.6, drift: 34, push: 15.2, over: 17.5, burn: 0.27, gain: 1, air: 1, mass: 1, lau: { a: 21, v: 19, T: 2, up: 0.62, lo: 0.6, hi: 0.94 } },
  tide: { top: 95.5, acc: 18.8, grip: 26.9, drift: 30, push: 19, over: 21, burn: 0.29, gain: 0.44, air: 0.9, flow: 0.07, shed: 1.3, mass: 1.4, lau: { a: 20, v: 22, T: 2.3, up: 0.5, lo: 0.64, hi: 0.96 } },
  crest: { top: 82, acc: 29, grip: 36, drift: 40, push: 15.5, over: 16, burn: 0.24, gain: 1.4, air: 1.1, shed: 0.2, hold: 55.6, mass: 0.75, lau: { a: 27, v: 17, T: 1.5, up: 0.8, lo: 0.55, hi: 0.89 } },
  squall: { top: 86.5, acc: 23, grip: 29.5, drift: 33, push: 16, over: 17, burn: 0.27, gain: 1, air: 1, mass: 0.9, lau: { a: 210, v: 55.6, T: 4, up: 0.72, lo: 0.59, hi: 0.92 }, form: [{ e: 1.1, h: 1.07, g: 1.5, j: 1.2, f: 0.03 }, { e: 0.945, h: 0.96, g: 0.8, j: 0.88, f: 0.005 }] },
  rally: { top: 86, acc: 20, grip: 30, drift: 33.5, push: 15, over: 17, burn: 0.27, gain: 0.95, air: 0.95, mass: 1.2, lau: { a: 14, v: 14, T: 1.5, up: 0.55, lo: 0.57, hi: 0.95 }, form: [{ e: 0.975, h: 0.985, g: 0.9, j: 0.95, f: 0.008 }, { e: 1.12, a: 1.519, h: 1.206, g: 1.895, j: 1.4, f: 0.05 }] },
};
export const STATS = ['極速', '加速度', '抓地力', '甩尾集氣', '噴射', '起步'];
export function stats(id) { // what the menu shows follows from the numbers above: [early, late], the same twice for the cars that do not change
  const p = PERF[id], n = (v, a, b, lo, hi) => Math.round(clamp(lerp(lo, hi, (v - a) / (b - a)), 6, 100)), of = (f) => [n(p.top * f.e, 82, 96, 52, 98), n(p.acc * (f.a ?? f.e), 18.5, 29, 48, 98), n(p.grip * f.h, 27, 36, 46, 98), n(Math.log(p.gain * f.g), Math.log(0.85), Math.log(2.28), 42, 100), n(((p.push + p.over) * f.j) / Math.sqrt(p.burn / 0.27), 28, 44.8, 46, 100), n(Math.sqrt(p.lau.a * p.lau.T ** 0.6), 4.22, 8.77, 34, 100)];
  const F = p.form || [{ e: 1, h: 1, g: 1, j: 1 }, { e: 1, h: 1, g: 1, j: 1 }], a = of(F[0]), b = of(F[1]); return a.map((v, i) => [v, b[i]]);
}
// The plain figures behind the bars, on a level road and from the same numbers the physics use: [early, late] for each line of the table in the menu.
export function detail(id) {
  const p = PERF[id], L = p.lau, F = p.form || [{ e: 1, h: 1, g: 1, j: 1 }], of = (f) => {
    const top = p.top * f.e, pull = p.acc * (f.a ?? f.e), flow = f.f ?? p.flow ?? 0.008; let v = 0, t = 0; while (v < 200 / 3.6 && t < 60) { v += (pull * (1 - (v / top) ** 2.4)) / 240; t += 1 / 240; }
    return [top * 3.6, (top + p.over * f.j) * 3.6, t, Math.sqrt(p.grip * f.h * 100) * 3.6, p.drift * f.h, (p.shed ?? 1) * 100, p.gain * f.g, p.air * f.g, flow * 100, 1 / (p.burn - flow), (L.a / PERF.fin.lau.a) * 100, L.v * 3.6, L.T, p.mass];
  }; const a = of(F[0]), b = F[1] ? of(F[1]) : a; return a.map((v, i) => [v, b[i]]);
}
export const SPENT = [60, 112], WAKES = 150, WAKES1 = 100; // the sprinter tires between these seconds; the late one wakes on the third lap, or now at the latest. On the roads driven once: in the third section, or at WAKES1 (only slow runs get that far, so it is no part of the fingerprint in records.js: earlier runs keep their place)
const G = 23;
// Steel kickers: one on the breakwater, one that throws you through the sunken ring gate.
export const RAMPS = [{ p: pathB, s: Z.bRing - 58, l: 17, h: 2.0, d0: -6, d1: 6 }, { p: pathA, s: Z.causeway0 + 66, l: 16, h: 1.8, d0: -8.4, d1: -1.4, shared: true }]; // shared: both routes run over it
const rampOn = (p, s, d) => { for (const r of RAMPS) if ((r.shared ? !p.open : r.p === p) && s > r.s && s < r.s + r.l && d > r.d0 - 0.85 && d < r.d1 + 0.85) return r; return null; }; // one pair of wheels on the steel is enough
export const LAPS = 3;
// Time in the air fills the tank: it starts as soon as the wheels are off the ground and speeds up the longer the flight lasts.
const airRate = (t) => (t < 0.05 ? 0 : 0.50 + 0.42 * smooth(0.25, 1.1, t));

const both = (a, b) => Math.max(a, b) + 0.25 * Math.min(a, b); // the boost and the launch share the same nozzles

export class Car {
  constructor(id, body, world, o = {}) {
    this.id = id; this.P = { ...PERF[id] }; this.body = body; this.world = world; this.name = o.name || ''; this.color = o.color || '#fff'; this.isPlayer = !!o.isPlayer; this.skill = o.skill || 1; this.lane = o.lane || 0; this.mood = o.mood || 0; this.pure = o.pure || null; /* an honest rival: the player's own rules, and an engine that never looks at the distance */
    this.m = new THREE.Matrix4(); this.pr = {}; this.q = {}; this.input = { steer: 0, gas: 0, brake: 0, drift: false, boost: false };
    this.comp = [0, 0, 0, 0]; this.fw = new THREE.Vector3(1, 0, 0); this.up = new THREE.Vector3(0, 1, 0); this.rt = new THREE.Vector3(0, 0, 1); this.pos = new THREE.Vector3(); this.reset(pathA, 0, 0);
  }
  reset(path, s, d, v = 0, lap = -1, keep = false) { // keep: put the car back on the road without touching its race
    const c = path.at(s, d, {}), was = keep ? { laps: this.laps, lapT: this.lapT, energy: this.energy, pw: this.pw, near: this.near } : null; Object.assign(this, { path, s: path.wrap(s), d, x: c.x, y: c.y, z: c.z, v, psi: Math.atan2(c.tz, c.tx), beta: 0, om: 0, st: 0, dr: 0, drT: 0, drOff: 0, tier: 0, hook: 0, hookIn: false, hookOff: 0, lock: 0, brk: 0, bendK: 0, near60: false, bendD: 1, vy: 0, air: 0, airT: 0, energy: 0.35, boosting: 0, lit: false, dry: false, rh: 0, slip: 0, lap, spin: 0, spin2: 0, heave: 0, hv: 0, pit: 0, rol: 0, ax: 0, hit: 0, hitN: 0, wallT: 0, bump: 0, landed: 0, kick: 0, out: false, done: 0, jump: null, prevDrift: false, flew: 0, rush: 0, rushQ: 0, jet: 0, shove: 0, wide: 0, used: 0, stun: 0, numb: 0, cross: 0, beta0: 0, hookT: 0, burnout: 0, pw: 1, cut: 0, daze: 0, near: {}, tun: 0, rpm: 0.2, gear: 1, laps: [], lapT: 0, sF: c.ty, sR: c.ry, stuck: 0, evs: [], aim: undefined, _b: false }); if (was) Object.assign(this, was); else Object.assign(this, { clock: 0, woke: 0, turn: 0, chg: 0, surge: 0 }); this.temper();
    path.at(this.s, 0, this.q); this.pose(0);
  }
  // Two cars change during the race: one starts in a fury and tires, the other wakes up late. turn: 0 early form, 1 late form.
  temper() {
    const F = this.P.form, t = this.clock; if (!F) { this.vig = this.ak = this.rich = this.jk = this.hk = 1; this.flow = this.P.flow ?? 0.008; return; } const was = this.turn;
    if (this.id === 'squall') { this.turn = smooth(SPENT[0], SPENT[1], t); if (was <= 0.06 && this.turn > 0.06) this.evs.push('tired'); } else { if (!this.woke && this.lap < 3 && (this.lap === 2 || t >= (this.path.open ? WAKES1 : WAKES))) { this.woke = Math.max(t, 0.01); this.evs.push('wake'); } this.turn = this.woke ? smooth(0, 1.6, t - this.woke) : 0; }
    const [a, b] = F, k = this.turn, u = this.isPlayer ? 1 : 0.45, m = (n) => 1 + (lerp(a[n], b[n], k) - 1) * u; /* milder for the rivals, so that no one runs away with the race */ this.vig = m('e'); this.ak = 1 + (lerp(a.a ?? a.e, b.a ?? b.e, k) - 1) * u; /* pull off the corners, where it differs from the engine as a whole */ this.rich = m('g'); this.jk = m('j'); this.hk = m('h'); this.flow = lerp(a.f, b.f, k) * u + 0.008 * (1 - u);
  }
  // The lead (metres) this car should have by now if driven well: the rivals neither eat up an early lead nor sit and wait for the late charge, which has to win the distance back by itself.
  get dawn() { const p = this.path; return this.lap < 0 ? 0 : p.open ? clamp(Math.max(this.clock / WAKES1, (this.s - p.start) / (p.cuts[1] - p.start))) : clamp(Math.max(this.clock / WAKES, (this.lap + this.s / this.path.len) / 2)); } // how near the late one is to waking
  get due() { const t = this.clock; return this.id === 'squall' ? 300 * smooth(2, 58, t) * (1 - smooth(80, 175, t)) : this.id === 'rally' ? -240 * smooth(15, 110, t) * (this.woke ? 1 - smooth(0, 46, t - this.woke) : 1) : 0; }
  // On the grid the throttle builds a charge and letting go drains it. A trigger held half way settles half way.
  rev(dt, gas) { const L = this.P.lau, to = gas * 1.2; this.chg = this.chg < to ? Math.min(to, this.chg + L.up * (0.45 + 0.55 * gas) * dt) : Math.max(to, this.chg - 0.7 * dt); }
  get zone() { const L = this.P.lau, w = this.isPlayer ? Math.max(0, (this.assist ?? 1) - 0.42) * 0.06 : 0; return [L.lo - w, L.hi + w]; } // a little wider on the easier levels
  get mark() { const [lo, hi] = this.zone, c = this.chg; return c > hi ? -1 : c >= lo ? 1 : c > lo - 0.24 ? 0.3 + (0.45 * (c - lo + 0.24)) / 0.24 : 0; } // -1: too much, 0: nothing, 1: right on the mark
  launch(q) { this.rushQ = Math.max(0, q); this.rush = q > 0 ? this.P.lau.T * (0.5 + 0.5 * q) : 0; if (q > 0) { this.v = Math.max(this.v, 2 + 5 * q); this.evs.push('launch'); } else if (q < 0) { this.burnout = 1.2; this.evs.push('spin'); } this.chg = 0; }
  get yaw() { return this.psi + this.beta; }
  get prog() { // both routes measured on one scale, so positions stay fair across the fork
    if (this.path.open) return (this.s - this.path.start) / this.path.len; const f = Z.fork, L = pathA.len, s = this.path === pathB && this.s > Z.bFork ? f + ((this.s - Z.bFork) * (L - f)) / (pathB.len - Z.bFork) : this.s; return this.lap + s / L; }
  get past() { const p = this.path; return p.open ? this.s - [p.start, ...p.cuts, p.end][clamp(this.lap, 0, 3)] : this.s < p.len / 2 ? this.s : this.s - p.len; } // metres beyond the line crossed last: the start, the end of a part or of a lap, the finish
  kmh() { return Math.abs(this.v) * 3.6; }
  groundY(s, d, x) { if (this.path === pathA) { const t = mod(s, pathA.len); if (t > Z.bridge0 + 0.5 && t < Z.bridge1 - 0.5) { const q = this.world.bridge.deck_(x, d); return q ? q.y : null; } } return this.path.at(s, d, this.q).y; }
  step(dt) {
    if (this.out) return;
    const I = this.input, P = this.P, A = Math.abs; let v = this.v;
    this.temper(); if (this.rush > 0 && this.clock < 1 && !I.brake) I.gas = 1; /* a charge goes off by itself: a foot off the throttle at the lights costs nothing */ this.hit = Math.max(0, this.hit - dt * 3); this.landed = Math.max(0, this.landed - dt * 2.4); this.lapT += dt;
    // steering
    const tgt = clamp(I.steer, -1, 1), rate = this.hook ? 13 : A(tgt) > A(this.st) || tgt * this.st < 0 ? 6.2 : 8.5; /* in a braked slide the keys are the only thing that turns the car, so they answer at once */ this.st += clamp(tgt - this.st, -rate * dt, rate * dt);
    // drift
    const wantD = I.drift && !this.prevDrift, by = !this.raw && this.near60 && (this.brk > 0 || I.brake > 0.2); this.prevDrift = I.drift; // by: braking for a tight bend. Without the brake a slide gets no help here and stays an ordinary one
    if (!this.dr && !this.air && !(this.stun > 0) && (wantD || (I.drift && !this.used && A(this.st) > (by ? 0.18 : 0.5) && !(this.lock && this.st * this.lock > 0))) && A(this.st) > 0.18 && v > (by ? 12 : 21)) { this.dr = by ? (A(tgt) > 0.2 ? Math.sign(tgt) : this.bendD) : this.raw && A(tgt) > 0.2 ? Math.sign(tgt) /* the side the key points to, even while the wheels are still on their way */ : Math.sign(this.st); /* braking for a tight bend the key counts, or else the bend itself: fingers do not always change sides in order */ this.drT = 0; this.drOff = 0; this.tier = 0; this.evs.push('drift'); }
    if (this.dr) {
      this.drT += dt * (this.hook ? 1.4 : 1); /* a braked slide is over sooner, so it counts for more */ const T = this.drT > 2.1 ? 3 : this.drT > 1.2 ? 2 : this.drT > 0.55 ? 1 : 0; if (T > this.tier) { this.tier = T; this.evs.push('tier'); } /* the longer the slide, the stronger the kick at the end */ const inn = this.st * this.dr; const off = this.raw ? (!I.drift ? RAW.end : inn < -0.25 ? (this.hook ? RAW.off : 3.2) : -4) /* the key alone decides: let go of it and the slide is over */ : this.hook ? this.hookOff : inn < -0.25 ? 3.2 : inn < 0.15 && !I.drift ? 2.6 : I.drift ? -4 : 0; this.drOff = Math.max(0, this.drOff + off * dt);
      if (this.drOff > 1 || v < (this.hook ? 9 : 17) || this.air > 0.4) { if (this.drT > 0.55 && v > 20) { this.kick = clamp((this.drT - 0.3) * 0.5, 0, 1); this.evs.push('exit'); } if (this.hook) { this.lock = this.dr; this.used = this.raw && RAW.once ? 1 : 0; /* this press of the key has had its slide */ this.brk = 0; /* the next bend wants the brake again */ this.hook = 0; } this.dr = 0; }
    }
    // On the mountain a tight bend is lost without the technique: the tyres alone turn wider there, a slide turns tighter, and braking in the slide tighter still.
    const pass = this.path.open, tight = pass ? smooth(1 / 48, 1 / 24, A(this.path.sample(this.path.k, this.s))) : 0;
    let om, be, cr = null; const av = Math.max(A(v), 0.5);
    // The braked slide is a system of its own there. It begins when the driver brakes before or in a slide with a tight bend at hand. Steering then picks the side of the road, not the rate of turn:
    // hands off follows the bend, into it goes to the inside, against it lets the car out. The throttle gives only what the arc can hold, the brake never takes too much, and the slide ends by itself with the bend.
    let fit = 1e9, low = 0; if (pass) {
      if (!I.drift) this.lock = this.used = 0; this.brk = I.brake > 0.2 ? 1.5 : Math.max(0, this.brk - dt); /* braking early and then coasting up to the bend still counts */ const w0 = this.path; let kb = 0; for (const t of [0, 0.2, 0.4, 0.8]) { const k = w0.sample(w0.k, this.s + Math.max(v, 14) * t); if (A(k) > A(kb) * 1.15) kb = k; } this.near60 = A(kb) > TIGHT; this.bendD = Math.sign(kb) || 1; if (!this.dr) this.hook = this.bendK = 0;
      else { const w = this.path, q = this.dr, u = Math.max(v, 14), c = (t) => q * w.sample(w.k, this.s + u * t), c0 = c(0), c1 = c(0.12), c2 = c(0.35), far = Math.max(c0, c1, c2, c(0.6), c(0.85), c(1.1));
        if (!this.hook && far > TIGHT && this.brk > 0) { /* only the brake starts it: arriving slowly is not enough */ this.hook = 1; this.hookIn = false; this.hookT = 0; this.cross = this.beta0 = this.beta; this.evs.push('hook'); }
        if (this.hook && this.raw) { const inn = this.st * q; om = (q * ((34 + (P.drift - 34) * RAW.own) * this.hk * (RAW.a + (inn < 0 ? RAW.c : RAW.b) * inn) + this.shove * RAW.jets * Math.sin(A(this.cross)))) / pace(v); /* the jets of a car that stands across the road push it into the bend, not down the road */ be = q * (RAW.nose + RAW.more * inn + (I.gas ? 0 : 0.05)); cr = q * (RAW.lean + RAW.tilt * inn + (I.gas ? 0 : 0.05)) * smooth(0, 0.35, this.drT + 0.1); this.hookT += dt; be = lerp(this.beta0, be, Math.min(1, this.hookT / RAW.swing)); /* the tyres let go at once (cross: what speed and line go by), the body comes round in its own time (beta: what is seen) */ } // hands only: too fast and it runs wide, too much key and it cuts in
        else if (this.hook) { const am = P.drift * this.hk * HOOK, inn = this.st * q, d = this.d * q, h = w.sample(w.hw, this.s), arc = (k, e = d) => Math.max(k, 0) / Math.max(0.35, 1 - Math.max(k, 0) * e), dl = q * wrapAngle(this.psi - Math.atan2(this.q.tz ?? 0, this.q.tx ?? 1));
          if (c1 > TIGHT) this.hookIn = true; this.hookOff = inn < -0.25 ? (Math.max(c(0.1), c(0.3)) > 1 / 70 ? 0.7 : 6) : inn < 0.15 && !I.drift ? 2.6 : I.drift ? -4 : 0;
          // The key turns the car itself: so many degrees for every metre, whatever the speed. Nothing lines the nose up with the road any more; letting go opens the arc, steering against it straightens the car.
          const kb = Math.max(c(0.1), c(0.2), 1 / 110); this.bendK = this.bendK ? (kb > this.bendK ? kb : lerp(this.bendK, kb, 1 - Math.exp(-22 * dt))) : kb; const go = d + 15 * dl, room = inn > 0 ? smooth(1.2, 4.2, h - go) : 1, turn = this.bendK * (MID + (inn > 0 ? SPAN * (1 - smooth(0.1, 0.42, dl)) * inn : 0)) + (inn < 0 ? Math.max(this.bendK, 1 / 36) * BACK * inn : 0) + FOLLOW * c0; /* the further the nose already points in, the less it can still be turned */ om = q * Math.min(v * lerp(Math.min(turn, Math.max(0, c0) * 0.96), turn, room), (am * HOLD) / Math.max(v, 12)); /* only right beside the inside rail does the key lose its bite */
          be = q * (0.33 + 0.25 * inn + (I.gas ? 0 : 0.05)) * smooth(0, 0.35, this.drT + 0.1); const e = Math.max(d, -1), kn = Math.max(arc(c0, e), arc(c1, e), arc(c2, e)); if (kn > 1 / 200) fit = Math.sqrt(am / kn) * (1 - 0.05 * Math.max(0, inn)); /* never measured from further out than the middle: there is always something left to come back in with */ low = Math.sqrt(am / Math.max(far, 1 / 200)); } }
    }
    this.fit = fit;
    if (this.hook) { /* set above */ } else if (this.dr) { const inn = this.st * this.dr; om = ((this.dr * P.drift * this.hk * (0.52 + 0.62 * inn)) / Math.max(av, 24)) * (1 + (this.raw ? 0 : 0.2 * tight) + (pass ? 0.45 * I.brake : 0)); be = this.dr * (0.27 + 0.25 * inn + (I.gas ? 0 : 0.06)) * smooth(0, 0.35, this.drT + 0.1); }
    else { om = this.st * Math.min(2.1, (P.grip * this.hk) / av) * clamp(av / 8) * (v < 0 ? -1 : 1) * (1 - 0.24 * tight); be = this.st * 0.05 * clamp(v / 30); }
    if (this.numb) { const most = lerp(2.4, RAW.tame, Math.min(1, this.numb * 1.6)); om = clamp(om, -most, most); } /* right after a blow against the rail the car is slow, and slow it would turn on the spot: one short press and it stood across and ran into the other side */
    if (this.air) { om *= 0.12; be = this.beta; cr = null; }
    this.om = damp(this.om, om, this.hook ? (this.raw ? (om * this.dr < 0 ? RAW.turn : A(om) > A(this.om) ? RAW.pull : RAW.slack) : 12) : this.dr ? 6.5 : 9, dt); if (cr !== null) this.cross = damp(this.cross, cr, 9, dt); if (this.hook && this.raw) this.wide = 1; else if (A(this.beta - be) < 0.03) this.wide = 0; if (this.wide) { const home = be * Math.sign(this.beta) < A(this.beta), n = damp(this.beta, be, home ? RAW.back : RAW.follow, dt) - this.beta; this.beta += home ? clamp(n, -RAW.cap * dt, RAW.cap * dt) : n; if (!(this.hook && this.raw)) this.cross = damp(this.cross, be, this.dr ? 5 : 4.6, dt); } else { this.beta = damp(this.beta, be, this.dr ? 5 : 4.6, dt); this.cross = this.beta; } this.psi += this.om * dt;
    if (this.assist && !this.air && v > 8) { const k = this.path.sample(this.path.k, this.s), ty = Math.atan2(this.q.tz ?? 0, this.q.tx ?? 1); const as = this.assist, dl = wrapAngle(this.psi - ty), into = clamp(this.st * Math.sign(k) * 1.6), str = smooth(1 / 230, 1 / 620, A(k)); // help follows intent: it only works while you steer into the bend
      if (!this.hook) this.psi += k * v * dt * (this.dr ? (this.raw ? 0 : 0.18 + 0.1 * as) : (0.34 + 0.22 * as) * into * (1 - 0.6 * tight) + 0.05); if (A(this.st) < 0.12 && !this.dr) this.psi -= dl * dt * (1.2 + as) * str; if (this.hook && !this.raw && A(tgt) < 0.1) this.psi -= dl * dt * EASE; /* let go of the keys and the car slowly settles along the road, as it does without a slide */
      // catch the car just before the wall does, fully only when the driver is already turning away
      const side = Math.sin(dl) * v, room = this.path.sample(this.path.hw, this.s) - 1.9, over = A(this.d + side * 0.42) - room, will = this.st * this.d < -0.05 ? 1 : A(this.st) < 0.12 ? (pass ? 0.55 : 0.22) : 0.1; if (over > 0 && side * this.d > 0 && !(this.raw && this.dr)) this.psi -= Math.sign(this.d) * Math.min(0.85, over * 0.30) * as * will * dt * (this.dr ? 1.5 : 1.15); }
    // engine, boost, drag
    // a dry tank ends the boost: let go of the key, or refill a quarter, before it lights again
    if (!I.boost || this.energy > 0.25) this.dry = false; if (!I.boost || this.cut || this.dry) this.lit = false; else if (this.energy > 0.06) this.lit = true; const wantB = this.lit, was = this.boosting; this.boosting = damp(this.boosting, wantB ? 1 : 0, wantB ? 14 : 5, dt); if (wantB && was < 0.1 && this.boosting >= 0.1) this.evs.push('boost');
    if (wantB && !(this.raw && pass && I.brake > 0.2 && !this.dr)) { this.energy -= dt * P.burn * (this.rush > 0 && this.clock < 2.6 ? 1 - 0.8 * this.rushQ : 1); /* the launch spares the tank */ if (this.energy <= 0) { this.energy = 0; this.lit = false; this.dry = true; this.evs.push('dry'); } }
    const W = this.rush > 0 ? this.rushQ * smooth(0, 0.35 * P.lau.T, this.rush) * (I.gas ? 1 : 0) : 0; this.rush = Math.max(0, this.rush - dt); this.burnout = Math.max(0, this.burnout - dt); /* the launch: jets that need no tank */ this.surge = Math.max(0, (this.surge || 0) - dt * 0.75); /* fire only for show, when the late car wakes: it pushes nothing */ this.jet = Math.max(this.boosting, damp(this.jet, W, 16, dt), Math.min(1, this.surge * 1.6));
    const B = this.boosting, E = this.pw * this.vig, shed = this.dr ? P.shed ?? 1 : 1, held = this.dr && P.hold ? shed * smooth(P.hold, P.hold + 8, v) : shed, top = P.top * E * (this.dr ? 1 - 0.045 * shed : 1) + both(P.over * this.jk * B, P.lau.v * W) + 5 * this.slip + 7 * this.kick; this.kick = Math.max(0, this.kick - dt * 0.9);
    let a = 0; const g = this.air ? 0.15 : 1; if (this.isPlayer && this.assist > 0.85 && !this.air) { const lim = Math.min(this.path.sample(this.path.vmax, this.s + v * 0.5), this.path.sample(this.path.vmax, this.s + v * 0.25)) * 1.05 * Math.sqrt((P.grip * this.hk) / 30); if (v > lim) a -= Math.min(24, (v - lim) * 2.4); }
    this.shove = both(P.push * this.jk * B, P.lau.a * W) + 3.5 * this.slip + 9 * this.kick; const u = !this.raw || !pass ? 1 : I.brake > 0.2 && (this.hook || !this.dr) ? 0 : this.hook ? Math.pow(Math.max(0, Math.cos(this.cross)), RAW.push) : 1; // everything that pushes besides the engine, and how much of it still drives the player's car down the road: nothing under braking, little when it stands across. An ordinary slide keeps all of it
    if (v < top) a += I.gas * (this.hook ? 1 - smooth(fit * 0.97, fit * 1.05, v) : 1) * (this.daze > 0 ? 0.3 : 1) * (P.acc * this.pw * this.ak * (1 - Math.pow(Math.max(v, 0) / top, 2.4)) * (this.hook ? u : 1) + both(P.push * this.jk * B, P.lau.a * W) * u + 3.5 * this.slip * u + 9 * this.kick * u) * g; else a -= (v - top) * 0.85 * shed;
    if (!I.gas) a -= Math.sign(v) * Math.min(A(v) * 3, 2.6 + A(v) * 0.045) * g * held * (this.hook && this.raw ? RAW.coast : 1); if (I.brake) a -= v > 0.4 ? (this.hook && this.raw ? RAW.brake + RAW.late * smooth(RAW.slow, RAW.fast, v) : this.hook ? 24 * smooth(low * 0.86, low * 1.02, v) : pass && this.dr ? 26 : 36) * I.brake * g : v > -12 ? 11 * I.brake : 0;
    const ang = A(this.wide ? this.cross : this.beta), swing = !(this.hook && this.raw) ? ang : ang < RAW.nose ? (0.32 * ang) / RAW.nose : 0.32 + (0.256 * (ang - RAW.nose)) / RAW.more; // the player's hairpin technique throws the car almost across the road. That is for the eye: it costs and earns what a small angle does
    if (this.hook && v > fit) a -= Math.min(30, (v - fit) * 1.8); if (this.hook && this.raw) a -= RAW.scrub * Math.sin(Math.min(ang, 1.57)) * g;
    if (!this.dr) a -= Math.pow(A(this.st), 2) * smooth(28, 80, v) * 5.5 * g; else a -= swing * (this.hook ? 1.2 : 5.2) * g * held;
    if (!this.air) a -= G * 0.42 * this.sF * Math.cos(this.psi - Math.atan2(this.q.tz ?? 0, this.q.tx ?? 1));
    v += a * dt; this.ax = damp(this.ax, a, 9, dt); this.v = v;
    if (this.dr && !this.air) this.energy = Math.min(1, this.energy + dt * swing * (this.hook ? 1.15 * smooth(12, 24, v) : smooth(18, 60, v) * (this.lit ? 0.2 : 0.52)) * P.gain * this.rich); if (this.slip > 0.5) this.energy = Math.min(1, this.energy + dt * 0.055 * this.rich); this.energy = Math.min(1, this.energy + dt * this.flow);
    // move
    const px = this.x; this.x += Math.cos(this.psi) * v * dt; this.z += Math.sin(this.psi) * v * dt;
    const p = this.path.project(this.x, this.z, this.s, this.pr), ps = this.s; this.s = p.s; this.d = p.d; this.hw = p.hw;
    const L = this.path.len; if (pass) { const w = this.path, n = this.s >= w.end ? 3 : this.s >= w.cuts[1] ? 2 : this.s >= w.cuts[0] ? 1 : this.s >= w.start ? 0 : -1; if (n > this.lap) { this.lap++; this.evs.push('lap'); } } else if (ps > L * 0.75 && this.s < L * 0.25) { this.lap++; this.evs.push('lap'); } else if (ps < L * 0.25 && this.s > L * 0.75) this.lap--;
    if (pass) { /* one road, no fork */ } else if (this.path === pathA && this.lap === 1 && this.s > 2400 && this.s < Z.fork - 60) { this.path = pathB; this.s = pathB.project(this.x, this.z, this.s, this.pr).s; } else if (this.path === pathB && this.lap !== 1 && this.s < 2000) { this.path = pathA; this.s = pathA.project(this.x, this.z, this.s, this.pr).s; }
    // walls
    const lim = p.hw - 1.05 - A(this.beta) * 0.7, c = this.path.at(this.s, 0, this.q); this.wallT = Math.max(0, this.wallT - dt);
    if (A(this.d) > lim && !(this.jump && this.y < c.y - 6)) {
      const sd = Math.sign(this.d), over = A(this.d) - lim, rl = Math.hypot(c.rx, c.rz), nx = (c.rx / rl) * sd, nz = (c.rz / rl) * sd; this.x -= nx * over; this.z -= nz * over; this.d = lim * sd;
      let vx = Math.cos(this.psi) * v, vz = Math.sin(this.psi) * v; const vn = vx * nx + vz * nz;
      if (vn > 0) { const yaw0 = this.yaw, soft = this.raw, k = vn * (soft ? 1 + RAW.rest : 1.22); vx -= nx * k; vz -= nz * k; const loss = pass ? 1 - Math.min(0.75, 0.01 + vn * 0.027 + 0.4 * smooth(14, 27, vn)) - 0.4 * dt : 1 - Math.min(0.46, 0.01 + vn * 0.034) - 0.36 * dt; /* nobody gets down the mountain by leaning on the rail */ const nv = Math.hypot(vx, vz) * loss; if (nv > 0.5 && v > 0) { this.psi = Math.atan2(vz, vx); this.v = nv; this.beta = wrapAngle(yaw0 - this.psi) * (soft ? (vn > 5 ? RAW.rub : 0.95) : vn > 5 ? 0.55 : 0.9); this.om *= soft ? RAW.spin : 0.4; if (soft) { this.wide = 1; this.numb = Math.max(this.numb, smooth(1.5, 7, vn)); if (vn > 5) this.stun = RAW.stun; } } else this.v *= 0.9; if (vn > 1.1) { this.hit = Math.max(this.hit, clamp(vn / 15)); this.hitN = sd; if (this.wallT <= 0) this.evs.push('wall'); this.wallT = 0.16; if (vn > 9) this.dr = 0; if (pass && vn > 7) { const u = smooth(14, 27, vn); if (!this.daze) this.energy = Math.max(0, this.energy - 0.02 - 0.15 * u); this.daze = Math.max(this.daze, 0.15 + 1.45 * u); this.kick *= 1 - u; } /* a real blow against the rail: the engine chokes and the tank spills */ } else { this.scr = sd; } this.scrape = 0.12; this.hitN = sd; }
    }
    this.scrape = Math.max(0, (this.scrape || 0) - dt); this.stun = Math.max(0, this.stun - dt); this.numb = Math.max(0, this.numb - dt / RAW.wait); this.daze = Math.max(0, this.daze - dt);
    // vertical
    const R = this.jump ? null : rampOn(this.path, this.s, this.d), grade = R ? R.h / R.l : 0; this.rh = R ? Math.min((this.s - R.s) * grade, this.rh + (A(v) * grade + 16) * dt) : 0; // met from the side, the car climbs on quickly instead of being thrown
    const road = this.groundY(this.s, this.d, this.x), gy = road === null ? null : road + this.rh;
    if (this.jump) { const j = this.jump; j.t += dt; this.vy = j.vy - j.g * j.t; this.y += this.vy * dt; this.fly(dt); if (this.vy < 0 && gy !== null && this.y <= gy) { this.y = gy; this.jump = null; this.air = 0; this.airT = 0; this.landed = 1; this.hv = -3.4; this.vy = 0; this.evs.push('land'); } else this.air = 1; }
    else if (gy === null) { this.vy -= G * 1.25 * dt; this.y += this.vy * dt; this.air = 1; this.airT += dt; }
    else { const ny = this.y + this.vy * dt - 0.5 * G * dt * dt; if (ny > gy + (pass ? 0.6 : this.air ? 0 : 0.035)) { /* no ramps on the roads driven once: there the wheels stay down over every dip, or brakes and slide would let go unseen */ this.vy -= G * dt; this.y = ny; this.air = 1; this.fly(dt); } else { let gv = clamp((gy - this.y) / dt, -40, 40); if (R) gv = Math.min(gv, (c.ty + grade) * v + 0.4); if (this.air && this.airT > 0.22) { this.landed = clamp((gv - this.vy) / 14); this.hv -= clamp((gv - this.vy) * 0.22, 0, 3.4); this.evs.push('land'); } this.vy = lerp(this.vy, gv, this.air ? 1 : 0.5); if (this.y > gy + 0.04) this.vy = gv; this.y = gy; this.air = 0; this.airT = 0; } }
    if (!this.air) { const e = 1.45, a1 = this.groundY(this.s + e, this.d, this.x + e), a0 = this.groundY(this.s - e, this.d, this.x - e); if (a1 !== null && a0 !== null) this.sF = damp(this.sF, (a1 - a0) / (2 * e) + grade, 24, dt); this.sR = damp(this.sR, c.ry, 12, dt); } else { this.sF = damp(this.sF, clamp(this.vy / Math.max(20, v), -0.4, 0.35), 3, dt); this.sR = damp(this.sR, 0, 2, dt); }
    // gearbox feel
    const f = clamp(A(this.v) / (P.top + 8)), GR = [0, 0.13, 0.25, 0.39, 0.55, 0.74, 1.15]; let gr = 1; while (gr < 6 && f > GR[gr] * 1.0) gr++; if (gr !== this.gear) { if (gr > this.gear) { this.evs.push('shift'); this.shift = 0.12; } this.gear = gr; } this.shift = Math.max(0, (this.shift || 0) - dt); const lo = GR[gr - 1], hi = GR[gr]; const r = 0.34 + 0.66 * ((f - lo * 0.62) / (hi - lo * 0.62)); this.rpm = damp(this.rpm, clamp(I.gas || v > 4 ? r + (this.jet > 0.3 ? 0.05 : 0) - (this.shift ? 0.16 : 0) : 0.16 + 0.5 * I.gas, 0.13, 1.06), 16, dt);
    this.stuck = this.isPlayer || v > 7 ? 0 : this.stuck + dt;
  }
  fly(dt) { if (!this.airT) this.flew = 0; this.airT += dt; const e = Math.min(1 - this.energy, airRate(this.airT) * this.P.air * this.rich * dt); this.energy += e; this.flew += e; }
  // Visual pose: springs, roll and wheel spin.
  pose(dt) {
    const v = this.v; this.hv += (-this.heave * 230 - this.hv * 17) * dt; this.heave = clamp(this.heave + this.hv * dt, -0.13, 0.16);
    const rough = this.air ? 0 : Math.min(1, Math.abs(v) / 60) * (this.path === pathB && this.s > Z.bFork + 60 && this.s < Z.bMerge - 30 ? 0.014 : 0.0045), n = Math.sin(this.s * 1.9) * Math.sin(this.s * 0.73) * rough;
    this.pit = damp(this.pit, clamp(-this.ax * 0.0011, -0.02, 0.034) + (this.air ? 0.02 : 0), 8, dt); this.rol = damp(this.rol, clamp(this.om * v * 0.0017, -0.075, 0.075) + this.beta * 0.05, 7, dt);
    const yaw = this.yaw, ty = Math.atan2(this.q.tz ?? 0, this.q.tx ?? 1), dl = yaw - ty, cs = Math.cos(dl), sn = Math.sin(dl), fs = this.sF * cs + this.sR * sn, rs = -this.sF * sn + this.sR * cs; this.fs = fs; this.rs = rs;
    this.fw.set(Math.cos(yaw), fs - this.pit * 1 + n, Math.sin(yaw)).normalize(); this.rt.set(-Math.sin(yaw), rs + this.rol, Math.cos(yaw)).normalize(); this.up.crossVectors(this.rt, this.fw).normalize(); this.rt.crossVectors(this.fw, this.up).normalize();
    this.pos.set(this.x, this.y, this.z); this.m.makeBasis(this.fw, this.up, this.rt).setPosition(this.x, this.y + 0.012 + this.heave * 0.6 + n * 2, this.z);
    this.spin += (v / 0.36) * dt * (this.dr ? 1.35 : 1) + (this.input.gas && v < 9 ? 26 * dt : 0) + this.burnout * 60 * dt; for (let k = 0; k < 4; k++) this.comp[k] = clamp(-this.heave * 0.5 + (this.air ? -0.05 : 0) + this.rol * (k & 1 ? 0.7 : -0.7) * -1 + Math.sin(this.s * 2.7 + k * 1.7) * rough * 0.5, -0.09, 0.06);
  }
  startJump() { // scripted arc over the broken span, always clears it when fast enough
    const x0 = this.x, y0 = this.y, tx = BRIDGE.gap1 + 20 + clamp((this.v - 70) * 0.55, -8, 26), y1 = pathA.sample(pathA.y, Z.bridge0 + (Math.min(tx, BRIDGE.x1 + 0.1) - BRIDGE.x0)), T = Math.max(0.6, (tx - x0) / Math.max(30, this.v * Math.cos(this.psi))), h = 7.2; const g = (8 * h) / (T * T) * 0.92; this.jump = { t: 0, g, vy: (y1 - y0) / T + 0.5 * g * T, T }; this.air = 1; this.airT = 0; this.dr = 0; this.beta *= 0.3; this.evs.push('jump');
  }
}

// Two circles per car are enough for clean side-by-side rubbing.
export function collide(a, b) {
  if (a.out || b.out || Math.abs(a.y - b.y) > 1.6) return 0; const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 30) return 0;
  let best = 0, nx = 0, nz = 0; const ca = Math.cos(a.yaw), sa = Math.sin(a.yaw), cb = Math.cos(b.yaw), sb = Math.sin(b.yaw);
  for (const i of [-1.32, 0, 1.32]) for (const j of [-1.32, 0, 1.32]) { const X = b.x + cb * j - a.x - ca * i, Zz = b.z + sb * j - a.z - sa * i, D = Math.hypot(X, Zz) || 0.01, pen = 2.04 - D; if (pen > best) { best = pen; nx = X / D; nz = Zz / D; } }
  if (!best) return 0;
  const ma = (a.isPlayer ? 1.5 : 1) * a.P.mass, mb = (b.isPlayer || b.net ? 1.5 : 1) * b.P.mass, wa = mb / (ma + mb), wb = ma / (ma + mb); if (a.jump || b.jump) { const k = (nz < 0 ? -1 : 1) * Math.min(best, 0.05); a.z -= k * wa; b.z += k * wb; return 0; } /* over the gap cars only ease apart, a touch never costs the leap */ a.x -= nx * best * wa; a.z -= nz * best * wa; b.x += nx * best * wb; b.z += nz * best * wb;
  let ax = Math.cos(a.psi) * a.v, az = Math.sin(a.psi) * a.v, bx = Math.cos(b.psi) * b.v, bz = Math.sin(b.psi) * b.v; const rel = (bx - ax) * nx + (bz - az) * nz; if (rel > 0) return 0;
  const j = -1.32 * rel; ax -= nx * j * wa; az -= nz * j * wa; bx += nx * j * wb; bz += nz * j * wb;
  for (const [c, X, Zz] of [[a, ax, az], [b, bx, bz]]) { const y = c.yaw, nv = Math.hypot(X, Zz); if (nv > 2 && c.v > 2) { const np = Math.atan2(Zz, X), turn = clamp(wrapAngle(np - c.psi), -0.22, 0.22); c.psi += turn; c.v = nv * Math.cos(wrapAngle(np - c.psi)); c.beta = clamp(wrapAngle(y - c.psi), -0.7, 0.7); } }
  return -rel;
}

// The driver that steers rivals, the attract mode and the cinematic autopilot.
// o.brave: speed it dares to carry into a bend, o.need: tank level at which it lights the boost, o.foe: the player it fights, o.wit: how cleverly (0..1), o.orbs: pearls it may collect.
export const NOTES = [{ p: pathB, a: 4270, b: 4452, lat: -7, v: 104 }]; // over the crest out of the bay the car flies for a hundred metres: leave it on the inside of the bend that follows
export function drive(car, cars, dt, o = {}) {
  const I = car.input, p = car.path, L = p.len, A = Math.abs, v = Math.max(car.v, 4), look = p.open ? 5 + v * 0.3 : 9 + v * 0.36, K = (t) => p.sample(p.k, car.s + v * t), wit = o.wit || 0;
  const k = K(0.55), k2 = K(1.1), own = 1 - 0.85 * smooth(1 / 650, 1 / 260, Math.max(A(p.sample(p.k, car.s)), A(k), A(k2))); // everyone keeps a lane of their own on the straights and shares the good line in the bends
  let lat = o.lat ?? p.sample(p.line, car.s + look) * 0.86 + car.lane * (o.wide || 1.5) * own, prize = false;
  // prizes: a kicker (time in the air fills the tank) and the pearls on the bay floor
  if (wit > 0.3 && car.energy < 0.92) {
    for (const r of RAMPS) if (r.shared ? !p.open : r.p === p) { const g = r.s - car.s, w = (r.d1 - r.d0) / 2; if (g > -r.l && g < 125 && (wit > 0.7 || car.lane < 0)) { lat = lerp(lat, (r.d0 + r.d1) / 2 + clamp(car.lane, -1, 1) * (w - 1.3), smooth(125, 70, g)); prize = true; } }
    if (!prize && o.orbs && p === pathB && car.s > 3700) for (let i = car.orb || 0; i < o.orbs.length; i++) { const q = o.orbs[i], g = q.s - car.s; if (g > 62) break; if (g > 5 && A(q.d - car.d) < 1 + g * 0.13) { lat = q.d; prize = true; break; } }
  }
  let hold = 300, near = 1e9; if (cars) for (const c of cars) { if (c === car || c.out) continue; let gap = c.s - car.s; if (!p.open) { if (gap > L / 2) gap -= L; if (gap < -L / 2) gap += L; } const cl = car.v - c.v, side = car.d - c.d; if (c.isPlayer) near = gap;
    if (c.isPlayer && gap > 0 && gap < 7 + Math.max(0, cl) && A(side) < 2.1) hold = c.v + (gap - 6) * 1.5; // no ramming: lift, then go round
    if (gap > 0 && gap < 9 + Math.max(0, cl) * 1.5 && A(c.d - lat) < 2.8) { const s = A(side) > 1.4 ? Math.sign(side) : wit > 0.6 && A(k2) > 1 / 500 && A(c.d + Math.sign(k2) * 3.4) < car.hw - 1.6 ? Math.sign(k2) : c.d > 0 ? -1 : 1; lat = c.d + s * 3.1; } // the clever ones pass on the inside of the next bend
    else if (A(gap) < 5.4 && A(side) < 3) lat += Math.sign(side || 1) * (c.isPlayer ? 2 - wit : 1.3);
    else if (o.block && c.isPlayer && gap < -4.5 && gap > -34 && c.v > car.v - 2.5) lat = lerp(lat, c.d, Math.min(1, o.block * (0.3 + 0.7 * car.mood) * smooth(-34, -22, gap))); } // covers the line the player wants
  let cap = 300; if (o.notes) for (const n of o.notes) if (n.p === p && car.s > n.a && car.s < n.b) { lat = lerp(lat, n.lat, smooth(n.a, n.a + 60, car.s)); cap = n.v; } // pace notes: where the best driver sets the car up for a corner nobody can steer into
  const hw = p.sample(p.hw, car.s + look) - 2.1; lat = clamp(lat, -hw, hw); car.aim = car.aim === undefined ? lat : damp(car.aim, lat, 3.2 + wit, dt);
  const t = p.at(car.s + look, car.aim, (car._t ||= {})), err = wrapAngle(Math.atan2(t.z - car.z, t.x - car.x) - car.psi); I.steer = clamp(err * 4.4, -1, 1);
  const hold0 = Math.sqrt((car.P.grip * car.hk) / 30); let vt = 200; for (const a of [0.05, 0.35, 0.7, 1.05]) vt = Math.min(vt, p.sample(o.plain ? p.vmax : p.vfast || p.vmax, car.s + v * a) * (0.925 + 0.075 * car.skill) * (o.brave || 1) * hold0 + a * 5); vt *= 1 + clamp(car.pw * car.vig - 0.96, -0.3, 0.2) * 0.8; if (o.vmax) vt = Math.min(vt, o.vmax); vt = Math.min(vt, hold, cap);
  car.hold0 = Math.min(hold, cap, o.vmax || 300); I.gas = v < vt ? 1 : 0; I.brake = v > vt + 2.5 ? clamp((v - vt) / 9) : 0;
  if (p.open) { // the mountain: aim the car along an arc to the point ahead, and slide where the tyres alone would not do
    const L = Math.hypot(t.x - car.x, t.z - car.z), want = ((2 * Math.sin(err)) / Math.max(L, 3)) * v, tight = smooth(1 / 48, 1 / 24, A(p.sample(p.k, car.s))), as = car.assist || 0, kn = p.sample(p.k, car.s), kd = Math.max(A(K(0.12)), A(K(0.3))), ks = K(0.3), own1 = kn * v;
    const go = kd > 1 / 36 && ks * want > 0 && v > 22 && v < vt * 1.25 + 4, end = car.dr && (A(K(0.34)) < 1 / 60 || K(0.34) * car.dr < 0 || v < 18.5);
    if (car.hook) { const w = car.dr, la = 7 + v * 0.16, at = p.at(car.s + la, clamp(car.aim, -5.5, 5.5), {}), er = wrapAngle(Math.atan2(at.z - car.z, at.x - car.x) - car.psi) * w, kw = (2 * Math.sin(er)) / la; I.steer = clamp(((kw - FOLLOW * Math.max(0, K(0) * w)) / (car.bendK || 1 / 40) - MID) / SPAN, -0.2, 1) * w; I.drift = !end; I.gas = car.hold0 > v ? 1 : 0; I.brake = v > car.fit * 1.1 + 1 || v > car.hold0 + 2.5 ? 1 : 0; }
    else if (car.dr) { const m = ((car.P.drift * car.hk) / Math.max(v, 24)) * (1 + 0.2 * tight + 0.45 * I.brake), inn = ((want - own1 * (0.18 + 0.1 * as)) * car.dr / m - 0.52) / 0.62; I.steer = clamp(end ? Math.min(inn, -0.3) : inn, -1, 1) * car.dr; I.drift = !end; if (!end && kd > TIGHT) I.brake = Math.max(I.brake, 0.3); }
    else { const m = ((car.P.grip * car.hk) / v) * (1 - 0.24 * tight), h = (0.34 + 0.22 * as) * 1.6 * (1 - 0.6 * tight) * A(own1); I.steer = clamp((want - own1 * 0.05) / (m + (want * kn > 0 ? h * 0.6 : 0)), -1, 1); I.drift = go && !I.drift; if (I.drift && A(I.steer) < 0.3) I.steer = 0.3 * Math.sign(ks); if (I.drift) I.brake = Math.max(I.brake, 0.3); }
    const clear = A(k) < 1 / 260 && A(k2) < 1 / 150; if (clear && car.energy > (o.need ?? 0.3) && v > 30 && !o.noBoost) car._b = true; if (!clear || car.energy < 0.03 || v > vt + 1) car._b = false; I.boost = !!car._b && !o.vmax && v < hold; return;
  }
  const bend = A(k) > 1 / (172 + 40 * wit) && v > (p.open ? 22 : 40); if (bend && !car.dr && err * k > 0 && A(err) > 0.045 - 0.02 * wit) { I.drift = !I.drift; } else if (!bend && car.dr) I.drift = false; if (car.dr) I.steer = clamp(err * 5.5, -1, 1);
  // boost: a plain driver waits for a long straight and a good reserve, a clever one uses every open stretch and answers the player
  const open = A(k) < 1 / (420 - 110 * wit) && A(k2) < 1 / (330 - 90 * wit), duel = A(near) < 48, need = o.need === undefined ? 0.42 + 0.3 * (1 - car.skill) : duel ? Math.min(o.need, 0.46 - 0.36 * wit) : o.need;
  if (open && car.energy > need && v > 40 && !o.noBoost) car._b = true; if (!open || car.energy < 0.03) car._b = false; I.boost = !!car._b && !o.vmax && v < hold;
}

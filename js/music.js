// Original adaptive score, 150 BPM. One melody, re-dressed for every phase of the race.
import { calm } from './audio.js';
import { rng, clamp } from './util.js';

const SR = 44100, R = rng(31), ST = 60 / 150 / 4;
const mk = (sec, f) => { const n = Math.ceil(sec * SR), b = new AudioBuffer({ numberOfChannels: 1, length: n, sampleRate: SR }), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = f(i / SR, i / n); return b; };
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
function drums() {
  let p = 0, q = 0, lp = 0, lp2 = 0; const W = () => R() * 2 - 1;
  return {
    kick: mk(0.34, (t) => { p += (6.2832 * (44 + 170 * Math.exp(-t * 38))) / SR; return Math.tanh(Math.sin(p) * 1.9) * Math.exp(-t * 9) + W() * 0.25 * Math.exp(-t * 260); }),
    snare: mk(0.3, (t) => { q += (6.2832 * (178 + 90 * Math.exp(-t * 40))) / SR; lp += (W() - lp) * 0.62; return Math.sin(q) * 0.6 * Math.exp(-t * 20) + lp * 0.95 * Math.exp(-t * 15); }),
    hat: mk(0.07, (t) => { const w = W(); const h = w - lp2; lp2 += (w - lp2) * 0.35; return h * 0.6 * Math.exp(-t * 70); }),
    open: mk(0.3, (t) => { const w = W(); const h = w - lp2; lp2 += (w - lp2) * 0.35; return h * 0.5 * Math.exp(-t * 13); }),
    taiko: (() => { let a = 0, l = 0; return mk(1.1, (t) => { a += (6.2832 * (54 + 62 * Math.exp(-t * 17))) / SR; l += (W() - l) * 0.12; return Math.tanh(Math.sin(a) * 1.6) * Math.exp(-t * 4.6) + l * 1.4 * Math.exp(-t * 26); }); })(),
    crash: (() => { let l = 0; return mk(2.4, (t) => { const w = W(); l += (w - l) * 0.3; return (w - l) * 0.42 * Math.exp(-t * 1.9) * Math.min(1, t * 400); }); })(),
    shake: mk(0.09, (t) => { const w = W(); const h = w - lp2; lp2 += (w - lp2) * 0.2; return h * 0.4 * Math.sin(Math.min(1, t / 0.09) * 3.1416); }),
  };
}
// chords: [root, quality intervals]; melody: [step, length, midi] over 8 bars
const m = [0, 3, 7], M = [0, 4, 7], D = 50;
const PRG = {
  storm: [[D, m], [D - 4, M], [D - 7, m], [D - 5, M], [D, m], [D + 3, M], [D - 7, m], [D - 5, M]],
  ebb: [[D - 4, M], [D - 2, M], [D, m], [D - 9 + 12 - 12, m], [D - 4, M], [D + 5, m], [D - 2, M], [D - 2, M]],
  wrath: [[D, m], [D - 2, M], [D + 3, M], [D - 7, m], [D - 4, M], [D - 2, M], [D - 5, M], [D - 5, M]],
};
const MEL = [[0, 6, 62], [6, 6, 69], [12, 4, 70], [16, 6, 69], [22, 10, 65], [32, 6, 67], [38, 6, 74], [44, 4, 72], [48, 4, 70], [52, 4, 69], [56, 8, 64], [64, 6, 65], [70, 6, 74], [76, 4, 76], [80, 6, 77], [86, 10, 72], [96, 4, 70], [100, 4, 69], [104, 4, 67], [108, 4, 65], [112, 8, 64], [120, 8, 73]];
const OST = [0, 7, 12, 7, 15, 12, 7, 12, 0, 7, 12, 15, 14, 12, 7, 5], ACC = [1, 0.5, 0.55, 0.9, 0.5, 0.55, 0.9, 0.5, 1, 0.5, 0.9, 0.55, 0.5, 0.9, 0.55, 0.6];
const SEC = { // layer levels
  menu: { p: 'ebb', pad: 0.8, bell: 0.7, str: 0, bass: 0.25, drum: 0, brass: 0, choir: 0.35 },
  intro: { p: 'storm', pad: 0.5, bell: 0, str: 0.55, bass: 0.6, drum: 1, brass: 0, choir: 0.5 },
  lap1: { p: 'storm', pad: 0.25, bell: 0, str: 0.8, bass: 0.9, drum: 3, brass: 0.55, choir: 0 },
  lap2: { p: 'ebb', pad: 0.8, bell: 0.75, str: 0.3, bass: 0.75, drum: 2, brass: 0, choir: 0.5, whale: 1 },
  lap3: { p: 'wrath', pad: 0.3, bell: 0, str: 1, bass: 1, drum: 4, brass: 0.8, choir: 0.7 },
  bridge: { p: 'wrath', pad: 0.3, bell: 0, str: 1, bass: 1, drum: 5, brass: 1, choir: 1, key: 2, lift: 1 },
  leap: { p: 'wrath', pad: 0.9, bell: 0, str: 0, bass: 0, drum: -1, brass: 0, choir: 1, key: 2 },
  finish: { p: 'storm', pad: 0.8, bell: 0.6, str: 0.5, bass: 0.7, drum: 3, brass: 0.9, choir: 1, key: 2, major: 1 },
  calm: { p: 'ebb', pad: 0.9, bell: 0.8, str: 0, bass: 0.3, drum: 0, brass: 0, choir: 0.4, key: 2 },
};

export class Music {
  constructor(audio) { this.a = audio; this.sec = 'menu'; this.next = null; this.step = 0; this.on = false; this.k = 0; }
  prepare() { try { this.D ||= drums(); } catch (e) { /* no audio on this device */ } }
  start() {
    const c = this.a.ctx; if (!c || this.on) return; this.prepare(); if (!this.D) return; this.on = true; const G = this.a.G, F = this.a.F;
    this.lp = F('lowpass', 19000, 0.5, this.a.mus); this.out = G(0.8, this.lp); this.wet = G(0.55, null); this.rev = c.createConvolver(); this.rev.buffer = this.a.B.hall; this.wet.connect(this.rev); this.rev.connect(this.out); this.drm = G(0.62, this.out); this.t = c.currentTime + 0.08;
    this.dl = c.createDelay(1); this.dl.delayTime.value = ST * 3; const fb = G(0.42, this.dl); this.dl.connect(fb); this.dl.connect(this.wet); this.dl.connect(this.out); setInterval(() => this.update(), 50); // keeps time even while the picture is late
  }
  set(s) { if (s === this.sec) return; if (['leap', 'finish', 'bridge', 'intro', 'menu', 'lap1'].includes(s)) { this.sec = s; this.next = null; this.step = 0; if (this.on && ['finish', 'bridge', 'lap1'].includes(s)) this.hit(); } else this.next = s; }
  slow(k) { if (!this.on || Math.abs(k - this.k) < 0.02) return; this.k = k; this.lp.frequency.setTargetAtTime(19000 * Math.pow(0.05, clamp(k * 0.9)), this.a.ctx.currentTime, 0.06); }
  hit() { if (!this.on) return; const t = this.a.ctx.currentTime + 0.02, S = SEC[this.sec], k = S.key || 0; this.drum('taiko', t, 1.1, 0.8); this.drum('crash', t, 0.55, 0.4); for (const n of [38, 45, 50]) this.brass(n + k, t, 1.5, 0.15, 900); }
  update() { if (!this.on) return; const c = this.a.ctx; if (c.state !== 'running') return; const now = c.currentTime; if (this.t < now - 2) this.t = now + 0.05; while (this.t < now + 0.34) { if (this.t > now + 0.003) this.play(this.step, this.t); /* a step missed is left out, never crammed in late */ this.t += ST; this.step++; if (this.step % 32 === 0 && this.next) { this.sec = this.next; this.next = null; this.step = 0; this.drum('crash', this.t, 0.5, 0.4); this.drum('taiko', this.t, 1, 0.7); } } }
  drum(n, t, g, wet = 0, rate = 1) { const c = this.a.ctx, s = c.createBufferSource(), v = c.createGain(); s.buffer = this.D[n]; s.playbackRate.value = rate; v.gain.value = g; s.connect(v); v.connect(this.drm); if (wet) { const w = c.createGain(); w.gain.value = wet; v.connect(w); w.connect(this.wet); } s.start(t); }
  osc(f, t, dur, type, det) { const o = this.a.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.start(t); o.stop(t + dur); return o; }
  env(t, dur, g, att, rel) { const v = this.a.ctx.createGain(); v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + att); v.gain.setValueAtTime(g, Math.max(t + att, t + dur - rel)); v.gain.linearRampToValueAtTime(0.0001, t + dur); return v; }
  filt(type, f, q) { const n = calm(this.a.ctx.createBiquadFilter()); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
  pluck(n, t, g, bright) { const f = midi(n), v = this.env(t, 0.15, g, 0.004, 0.11), l = this.filt('lowpass', bright, 1.4); l.frequency.setValueAtTime(bright, t); l.frequency.exponentialRampToValueAtTime(420, t + 0.14); for (const d of [-8, 7]) this.osc(f, t, 0.16, 'sawtooth', d).connect(l); l.connect(v); v.connect(this.out); v.connect(this.wet); }
  bassN(n, t, dur, g) { const f = midi(n), v = this.env(t, dur, g, 0.005, 0.03), l = this.filt('lowpass', 900, 3); l.frequency.setValueAtTime(1100, t); l.frequency.exponentialRampToValueAtTime(190, t + dur); this.osc(f, t, dur, 'sawtooth', 0).connect(l); this.osc(f, t, dur, 'square', 6).connect(l); this.osc(f / 2, t, dur, 'sine', 0).connect(v); l.connect(v); v.connect(this.out); }
  brass(n, t, dur, g, cut = 1500) { const f = midi(n), v = this.env(t, dur, g, 0.05, Math.min(0.2, dur * 0.4)), l = this.filt('lowpass', 300, 0.9); l.frequency.setValueAtTime(320, t); l.frequency.linearRampToValueAtTime(cut + n * 14, t + 0.09); l.frequency.linearRampToValueAtTime(cut * 0.6, t + dur); for (const d of [-9, 0, 10]) { const o = this.osc(f, t, dur, 'sawtooth', d); o.frequency.setValueAtTime(f * 0.975, t); o.frequency.linearRampToValueAtTime(f, t + 0.06); o.connect(l); } l.connect(v); v.connect(this.out); v.connect(this.wet); }
  pad(ns, t, dur, g, choir) { const v = this.env(t, dur + 0.6, g, 0.5, 0.8); for (const n of ns) { const f = midi(n), mix = this.a.ctx.createGain(); mix.gain.value = 1; for (const d of [-11, 9]) this.osc(f, t, dur + 0.6, 'sawtooth', d).connect(mix); if (choir) for (const [q, w] of [[620, 1], [1080, 0.6], [2500, 0.22]]) { const b = this.filt('bandpass', q, 6), a = this.a.ctx.createGain(); a.gain.value = w * 2.2; mix.connect(b); b.connect(a); a.connect(v); } else { const l = this.filt('lowpass', 760, 0.5); mix.connect(l); l.connect(v); } } v.connect(this.out); v.connect(this.wet); }
  bell(n, t, g) { const f = midi(n), v = this.a.ctx.createGain(); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + 1.5); const o = this.osc(f, t, 1.5, 'sine', 0), mo = this.osc(f * 2.76, t, 1.5, 'sine', 0), mg = this.a.ctx.createGain(); mg.gain.setValueAtTime(f * 1.3, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.5); mo.connect(mg); mg.connect(o.frequency); o.connect(v); v.connect(this.out); v.connect(this.dl); }
  whale(t) { const a = midi(57 + [0, 3, 5, 7][(R() * 4) | 0]), v = this.env(t, 3.6, 0.075, 1.1, 1.6), o = this.osc(a, t, 3.6, 'sine', 0), o2 = this.osc(a * 2, t, 3.6, 'triangle', 5), g = this.a.ctx.createGain(); g.gain.value = 0.2; for (const [x, k] of [[o, 1], [o2, 2]]) { x.frequency.setValueAtTime(a * k, t); x.frequency.linearRampToValueAtTime(a * k * 1.42, t + 1.5); x.frequency.linearRampToValueAtTime(a * k * 0.84, t + 3.5); } o.connect(v); o2.connect(g); g.connect(v); v.connect(this.wet); }

  play(i, t) {
    const S = SEC[this.sec], P = PRG[S.p], bar = Math.floor(i / 16), st = i % 16, key = S.key || 0; let [root, q] = P[bar % 8]; root += key; if (S.major) { const J = [[D, M], [D + 5, M], [D - 5, M], [D, M]][bar % 4]; root = J[0] + key; q = J[1]; }
    const lvl = S.drum, D8 = this.D, third = q[1];
    // drums
    if (lvl === 0 && st === 0 && bar % 4 === 0) this.drum('taiko', t, 0.4, 0.9, 0.8);
    if (lvl === 1) { if (st === 0) this.drum('taiko', t, 1, 0.7); if (st === 6 || st === 12) this.drum('taiko', t, 0.45, 0.6, 1.2); if (bar % 4 === 3 && st > 7) this.drum('taiko', t, 0.3 + (st - 8) * 0.06, 0.4, 1 + st * 0.02); }
    if (lvl === 2) { if (st === 0 || st === 10) this.drum('kick', t, 0.95); if (st === 8) this.drum('snare', t, 0.62, 0.35); if (st % 2 === 0) this.drum('shake', t, st % 4 ? 0.28 : 0.42); if (st === 0 && bar % 2 === 0) this.drum('taiko', t, 0.7, 0.6, 0.85); }
    if (lvl >= 3) { const kk = lvl === 3 ? [0, 3, 6, 10] : lvl === 4 ? [0, 4, 8, 12, 14] : [0, 2, 4, 6, 8, 10, 12, 14]; if (kk.includes(st)) this.drum('kick', t, st % 4 ? 0.7 : 1); if (st === 4 || st === 12) this.drum('snare', t, 0.8, 0.16); if (lvl >= 4 && (st === 7 || st === 15)) this.drum('snare', t, 0.26); this.drum(st % 4 === 2 ? 'open' : 'hat', t, st % 4 === 2 ? 0.26 : 0.16 + 0.12 * (st % 2 ? 0 : 1)); if (lvl >= 4 && (st === 0 || st === 3 || st === 6)) this.drum('taiko', t, 0.62, 0.3, st ? 1.15 : 0.9); if (bar % 8 === 7 && st >= 8) this.drum(st % 2 ? 'snare' : 'taiko', t, 0.35 + (st - 8) * 0.05, 0.25); if (i % 128 === 0) this.drum('crash', t, 0.5, 0.4); }
    if (lvl === -1) { if (st === 0 || st === 3) this.drum('kick', t, st ? 0.5 : 0.8, 0.5, 0.7); }
    // bass
    if (S.bass) { if (lvl >= 4) { if (st % 4 !== 1) this.bassN(root - 12, t, ST * 0.9, 0.15 * S.bass * (st % 4 ? 0.8 : 1)); } else if (lvl === 3) { if (st % 2 === 0) this.bassN(root - 12 + (st === 14 ? 12 : 0), t, ST * 1.7, 0.15 * S.bass); } else if (st === 0) this.bassN(root - 12, t, ST * 14, 0.11 * S.bass); }
    // string ostinato
    if (S.str) { const o = OST[st], n = root + 12 + (o === 15 ? 12 + third : o === 5 ? third : o); if (lvl !== 2 || st % 2 === 0) this.pluck(n, t, 0.062 * S.str * ACC[st], 1500 + 1900 * S.str * ACC[st]); if (S.lift && st % 2 === 0) this.pluck(n + 12, t, 0.03 * ACC[st], 4200); }
    // harmony
    if (st === 0) { const ns = q.map((x) => root + 12 + x); if (S.pad) this.pad(ns, t, ST * 16, 0.020 * S.pad, false); if (S.choir) this.pad([ns[0] + 12, ns[2]], t, ST * 16, 0.017 * S.choir, true); if (S.whale && bar % 4 === 2) this.whale(t); }
    // brass melody enters after a statement of the groove
    if (S.brass && !S.major && (this.sec !== 'lap1' || bar % 16 >= 8)) { const x = i % 128; for (const [a, l, n] of MEL) if (a === x) { this.brass(n + key, t, l * ST * 0.96, 0.052 * S.brass, 1500); if (S.brass > 0.7) this.brass(n - 12 + key, t, l * ST * 0.96, 0.05 * S.brass, 1000); } }
    if (S.major) { const x = i % 64; for (const [a, l, n] of [[0, 6, 62], [6, 6, 69], [12, 4, 71], [16, 8, 74], [24, 8, 73], [32, 6, 71], [38, 6, 69], [44, 4, 66], [48, 16, 69]]) if (a === x) { this.brass(n + key, t, l * ST * 0.98, 0.06, 1700); this.brass(n - 12 + key, t, l * ST * 0.98, 0.05, 1100); } }
    if (this.sec === 'lap1' && bar % 16 < 8 && st === 0 && bar % 2 === 0) for (const n of [root - 12, root - 5]) this.brass(n, t, ST * 7, 0.05, 700);
    // bells
    if (S.bell && [0, 3, 6, 10, 13].includes(st)) { const c = [...q, 12, 14]; this.bell(root + 24 + c[(i * 7 + bar) % 5], t, 0.045 * S.bell * (st ? 0.7 : 1)); }
  }
}

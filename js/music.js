// The score. Every map has a piece of its own, written for this game; each follows the three laps or parts, the last stretch and the results. The instruments are in tones.js.
import { tone, drums, keep, weight } from './tones.js';
import { clamp } from './util.js';

const m = [0, 3, 7], M = [0, 4, 7], hits = (s) => [...s].map((c) => (c === '.' ? 0 : +c / 9));
// ---- the players: each returns what one of them does at one step. q: m the band, c where we are (see play)
const beat = (name, pat, g, rate = 1) => { const v = hits(pat), big = name === 'kick'; return (m, c) => { const x = v[c.i % v.length]; if (x) { m.d(name, c.t, g * x, rate); if (big && x > 0.7) m.pump(c.t); } }; };
const bass = (inst, line, g, oct = -12) => (m, c) => { for (const [a, l, n] of line) if (a === c.st) m.n(inst, c.root + oct + n, c.t, l, g); };
const run = (inst, order, g, oct = 12, len = 1.5) => (m, c) => { const x = order[c.i % order.length]; if (x === null) return; const q = c.q, n = x < 0 ? -x : q[x % q.length] + 12 * Math.floor(x / q.length); m.n(inst, c.root + oct + n, c.t, len, g * (c.st % 4 ? (c.st % 2 ? 0.62 : 0.8) : 1)); };
const lay = (c, lo) => c.v || c.q.map((k) => lo + (((c.root + k - lo) % 12) + 12) % 12); // each note of the chord in one register, so the hands hardly move from chord to chord
const chord = (inst, pat, len, g, lo = 60) => { const v = hits(pat); return (m, c) => { const x = v[c.st]; if (x) for (const n of lay(c, lo)) m.n(inst, n, c.t, len, g * x); }; };
const held = (inst, g, lo = 57) => (m, c) => { if (c.st === 0) for (const n of lay(c, lo)) m.n(inst, n, c.t, 15.2, g, 0.5); };
const tune = (inst, mel, g, oct = 0, part = 0) => { const L = Math.ceil((mel.at(-1)[0] + 1) / 64) * 64; return (m, c) => { const x = c.i % L; for (const [a, l, n] of mel) if (a === x) m.n(inst, (part ? m.near(n, part, l > 3.5 ? c : 0) : n) + oct + c.key, c.t, l * 0.94, g, 0.09); }; };
const once = (name, g, rate = 1) => (m, c) => { if (c.i === 0) m.d(name, c.t, g, rate); };
const roll = (name, g, rate = 1) => (m, c) => { if (c.last && c.st >= 8) m.d(c.st % 2 || c.st < 12 ? name : 'taiko', c.t, g * (0.45 + (c.st - 8) * 0.07), rate + (c.st - 8) * 0.02); };
const swell = (g) => (m, c) => { if (c.last && c.st === 0) m.d('rise', c.t, g, 1.6 / (m.ST * 16)); };

// ---- the storm circuit: D minor, orchestra and engines. The melody the game has had from the start
const D = 50, MEL = [[0, 6, 62], [6, 6, 69], [12, 4, 70], [16, 6, 69], [22, 10, 65], [32, 6, 67], [38, 6, 74], [44, 4, 72], [48, 4, 70], [52, 4, 69], [56, 8, 64], [64, 6, 65], [70, 6, 74], [76, 4, 76], [80, 6, 77], [86, 10, 72], [96, 4, 70], [100, 4, 69], [104, 4, 67], [108, 4, 65], [112, 8, 64], [120, 8, 73]];
const ANSWER = [[0, 8, 74], [8, 8, 77], [16, 12, 77], [28, 4, 74], [32, 8, 79], [40, 8, 82], [48, 12, 81], [60, 4, 76], [64, 6, 74], [70, 6, 77], [76, 4, 81], [80, 10, 84], [90, 6, 81], [96, 4, 82], [100, 4, 81], [104, 4, 79], [108, 4, 77], [112, 8, 76], [120, 8, 73]];
const WRATH = [[0, 6, 62], [6, 6, 69], [12, 4, 70], [16, 6, 67], [22, 10, 64], [32, 6, 65], [38, 6, 72], [44, 4, 69], [48, 4, 70], [52, 4, 69], [56, 8, 67], [64, 6, 65], [70, 6, 74], [76, 4, 77], [80, 6, 76], [86, 10, 72], [96, 6, 73], [102, 6, 76], [108, 4, 79], [112, 8, 81], [120, 8, 73]];
const DEEP = [[0, 12, 74], [12, 4, 77], [16, 12, 76], [28, 4, 72], [32, 8, 74], [40, 8, 69], [48, 14, 72], [64, 8, 70], [72, 8, 74], [80, 8, 79], [88, 8, 77], [96, 8, 76], [104, 8, 72], [112, 14, 79]];
const HOME = [[0, 6, 62], [6, 6, 69], [12, 4, 69], [16, 8, 71], [24, 8, 74], [32, 6, 73], [38, 6, 71], [44, 4, 69], [48, 15, 74]];
const OST = [0, 2, 3, 2, -15, 3, 2, 3, 0, 2, 3, -15, -14, 3, 2, 1];
const storm = {
  bpm: 150, duck: 0.35, scale: [0, 2, 4, 5, 7, 9, 10], drums: ['kick', 'snare', 'hat', 'open', 'taiko', 'crash', 'shake', 'clap', 'tom', 'rise'],
  band: { brass: { g: 0.44, wet: 0.35 }, lead: { g: 0.28, wet: 0.3, echo: 0.3 }, strings: { g: 0.55, wet: 0.3, hot: 1 }, bass: { g: 0.3, duck: 1 }, long: { g: 0.3, duck: 1 }, pad: { g: 0.18, wet: 0.3, duck: 1 }, choir: { g: 0.2, wet: 0.5 }, bell: { g: 0.15, wet: 0.3, echo: 0.5 }, pipe: { g: 0.16, wet: 0.6, echo: 0.4 }, chug: { g: 0.2, wet: 0.05 }, guitar: { g: 0.15, wet: 0.1, duck: 1 } },
  prog: { storm: [[D, m], [D - 4, M], [D - 7, m], [D - 5, M], [D, m], [D + 3, M], [D - 7, m], [D - 5, M]], ebb: [[D - 4, M], [D - 2, M], [D, m], [D - 5, m], [D - 4, M], [D + 5, m], [D - 2, M], [D - 2, M]], wrath: [[D, m], [D - 2, M], [D + 3, M], [D - 7, m], [D - 4, M], [D - 2, M], [D - 5, M], [D - 5, M]], home: [[D, M], [D + 5, M], [D - 5, M], [D, M]] },
  part: {
    k1: beat('kick', '9..7..7...7.....9..7..7...7...6.', 0.9), k2: beat('kick', '9...9...9...9.7.', 0.95), k3: beat('kick', '9.6.9.6.9.6.9.66', 0.9), kb: beat('kick', '9.........8.....', 0.9), sn: beat('snare', '....9.......9...', 0.8), sb: beat('snare', '........9.......', 0.7), gh: beat('snare', '.......3..2....3', 0.5), cl: beat('clap', '....9.......9...', 0.5), h: beat('hat', '7454.545.4547.45', 0.85), o: beat('open', '..9...9...9...9.', 0.5), sh: beat('shake', '9.5.9.5.9.5.9.57', 0.6),
    t0: (m, c) => { if (c.st === 0 && c.bar % 4 === 0) m.d('taiko', c.t, 0.34, 0.8); }, t1: (m, c) => { const v = c.st === 0 ? 1 : c.st === 6 || c.st === 12 ? 0.5 : c.bar % 4 === 3 && c.st > 7 ? 0.3 + (c.st - 8) * 0.06 : 0; if (v) m.d('taiko', c.t, v * 0.8, c.st ? 1.1 + (c.st % 3) * 0.06 : 0.9); }, t2: beat('taiko', '9..6..7.........', 0.6), f: roll('snare', 0.6), r: swell(0.5),
    b8: bass('bass', [[0, 1.7, 0], [2, 1.7, 0], [4, 1.7, 0], [6, 1.7, 0], [8, 1.7, 0], [10, 1.7, 0], [12, 1.7, 0], [14, 1.7, 12]], 0.9), b16: bass('bass', [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15].map((a) => [a, 0.9, 0]), 0.9), b1: bass('long', [[0, 14, 0]], 0.9), ost: run('strings', OST, 0.9), up: run('strings', OST, 0.5, 24), low: (m, c) => { if (c.st === 0 && c.bar % 2 === 0) for (const n of [c.root - 12, c.root - 5]) m.n('brass', n, c.t, 7, 0.5, 0.2); },
    pad: held('pad', 0.9), ch: (m, c) => { if (c.st === 0) for (const n of [c.q[0] + 12, c.q[2]]) m.n('choir', c.root + 12 + n, c.t, 15.2, 0.8, 0.5); }, be: (m, c) => { if ([0, 3, 6, 10, 13].includes(c.st)) { const k = [...c.q, 12, 14]; m.n('bell', c.root + 24 + k[(c.i * 7 + c.bar) % 5], c.t, 16, c.st ? 0.6 : 0.9); } }, mel: tune('brass', MEL, 1), mo: tune('brass', MEL, 0.8, -12), ml: tune('lead', MEL, 0.6, 12), ans: tune('lead', ANSWER, 1), an2: tune('brass', ANSWER, 0.7, -12), wr: tune('brass', WRATH, 1), wo: tune('brass', WRATH, 0.85, -12), wl: tune('lead', WRATH, 0.7, 12), dp: tune('pipe', DEEP, 1), hm: tune('brass', HOME, 1, 0), ho: tune('brass', HOME, 0.85, -12), hl: tune('lead', HOME, 0.7, 12), cg: (m, c) => { const x = [1, 0, 0.7, 0.7, 1, 0, 0.7, 0.7, 1, 0, 0.7, 0.7, 1, 0.7, 0.7, 0.7][c.st]; if (x) m.n('chug', c.root - 12, c.t, 1.4, x); }, gt: bass('guitar', [[0, 15, 0]], 0.9), wh: (m, c) => { if (c.st === 0 && c.bar % 4 === 2) m.whale(c.t); },
  },
  sec: {
    menu: { prog: 'ebb', soft: 1, form: [[8, 't0 pad ch be b1'], [8, 't0 pad ch be b1 dp']] }, calm: { prog: 'ebb', soft: 1, key: 2, form: [[8, 't0 pad ch be b1']] }, intro: { prog: 'storm', form: [[8, 't1 pad ch ost b1']] },
    lap1: { prog: 'storm', form: [[8, 'k1 sn h o b8 ost low pad f'], [8, 'k1 sn gh h o b8 ost mel pad f'], [8, 'k1 sn cl gh h o b8 ost ans an2 pad f'], [4, 'kb sb sh b1 ost pad ch be'], [4, 'kb sb sh b1 ost up pad ch be f r'], [8, 'k2 sn cl gh h o b8 ost up mel ml mo pad f']] },
    lap2: { prog: 'ebb', form: [[8, 'kb sb sh b1 pad ch be wh'], [8, 'kb sb gh sh b1 pad be dp wh'], [8, 'k1 sb gh sh h b1 ost pad ch dp f r']] },
    lap3: { prog: 'wrath', form: [[8, 'k2 sn gh h o t2 b16 ost cg wr wo pad ch f'], [8, 'k2 sn cl gh h o t2 b16 ost up cg gt wr wl wo ch f']] },
    bridge: { prog: 'wrath', key: 2, form: [[8, 'k3 sn cl gh h o t2 b16 ost up cg gt wr wl wo ch pad f']] }, leap: { prog: 'wrath', key: 2, soft: 1, form: [[8, 'pad ch b1']] },
    finish: { prog: 'home', key: 2, form: [[4, 'k1 sn cl h o b8 ost hm ho hl pad ch be f']] },
  },
};

// ---- 霧鳴嶺: A minor, 160 to the minute. A night run down the mountain: rolling bass, a singing lead, two guitars from the second part on
const A = 45, RUNAWAY = [[0, 3, 76], [3, 3, 77], [6, 2, 76], [8, 4, 72], [12, 4, 74], [16, 3, 74], [19, 3, 76], [22, 2, 74], [24, 6, 71], [30, 2, 72], [32, 3, 74], [35, 3, 76], [38, 2, 79], [40, 4, 76], [44, 4, 71], [48, 10, 72], [58, 2, 69], [60, 2, 71], [62, 2, 72], [64, 3, 76], [67, 3, 77], [70, 2, 81], [72, 4, 79], [76, 4, 77], [80, 3, 79], [83, 3, 77], [86, 2, 76], [88, 4, 74], [92, 4, 71], [96, 4, 71], [100, 4, 76], [104, 4, 80], [108, 4, 83], [112, 12, 81], [124, 2, 79], [126, 2, 76]];
const MIST = [[0, 6, 69], [6, 6, 76], [12, 4, 74], [16, 6, 72], [22, 6, 71], [28, 4, 69], [32, 6, 65], [38, 6, 72], [44, 4, 71], [48, 15, 67], [64, 6, 69], [70, 6, 76], [76, 4, 77], [80, 6, 79], [86, 6, 76], [92, 4, 72], [96, 6, 77], [102, 6, 76], [108, 4, 74], [112, 8, 76], [120, 8, 80]];
const VALLEY = [[0, 6, 69], [6, 6, 76], [12, 4, 78], [16, 8, 81], [24, 8, 78], [32, 6, 76], [38, 6, 80], [44, 4, 83], [48, 15, 81]];
const roll16 = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15].map((a) => [a, 0.95, a === 15 || a === 7 ? 12 : 0]);
const pass = {
  bpm: 160, duck: 0.55, scale: [0, 2, 4, 5, 7, 9, 11], drums: ['kick', 'snare', 'clap', 'hat', 'open', 'ride', 'crash', 'tom', 'taiko', 'rise'],
  band: { lead: { g: 0.34, wet: 0.25, echo: 0.35 }, arp: { g: 0.28, wet: 0.2, echo: 0.3, hot: 1 }, stab: { g: 0.3, wet: 0.25, duck: 1, hot: 1 }, bass: { g: 0.32, duck: 1 }, long: { g: 0.3, duck: 1 }, pad: { g: 0.13, wet: 0.3, duck: 1 }, choir: { g: 0.2, wet: 0.5 }, chug: { g: 0.22, wet: 0.05 }, guitar: { g: 0.17, wet: 0.1, duck: 1 } },
  prog: { run: [[A - 4, M], [A - 2, M], [A - 5, m], [A, m], [A - 4, M], [A - 2, M], [A - 5, M], [A, m]], mist: [[A, m], [A, m], [A - 4, M], [A - 2, M], [A, m], [A, m], [A - 4, M], [A - 5, M]], home: [[A, M], [A + 5, M], [A - 5, M], [A, M]] },
  part: {
    k: beat('kick', '9...9...9...9...', 1), kb: beat('kick', '9.....8...9.....9.....8..89.....', 0.95), s: beat('snare', '....9.......9...', 0.8), c: beat('clap', '....9.......9...', 0.55), g: beat('snare', '.......3.3.....3', 0.6), h: beat('hat', '6363.363.363.363', 0.95), o: beat('open', '..9...9...9...9.', 0.55), rd: beat('ride', '9...6.6.9...6.6.', 0.6), f: roll('snare', 0.6), tf: roll('tom', 0.7, 0.9), r: swell(0.55), t0: storm.part.t1,
    b: bass('bass', roll16, 0.9, 0), b1: bass('long', [[0, 14, 0]], 0.9, 0), b2: bass('bass', [[0, 2.6, 0], [3, 2.6, 0], [6, 1.8, 0], [8, 2.6, 0], [11, 2.6, 0], [14, 1.8, 7]], 0.9, 0), ar: run('arp', [0, 2, 4, 3, 1, 3, 5, 4, 2, 4, 3, 2, 5, 4, 3, 1], 0.9, 24), st: chord('stab', '9..9..9...9.9...', 1.7, 0.8), pd: held('pad', 0.9), ch: held('choir', 0.5, 62),
    ld: tune('lead', RUNAWAY, 1), lh: tune('lead', RUNAWAY, 0.6, 0, -2), ms: tune('lead', MIST, 1), mh: tune('lead', MIST, 0.55, 0, -2), vl: tune('lead', VALLEY, 1), vh: tune('lead', VALLEY, 0.6, -12), cg: (m, c) => { const x = [1, 0, 0.8, 0.8, 0, 0.8, 0.8, 0, 1, 0, 0.8, 0.8, 0, 0.8, 0, 0.8][c.st]; if (x) m.n('chug', c.root, c.t, 1.4, x); }, gt: bass('guitar', [[0, 15, 0]], 0.9, 0), gs: bass('guitar', [[0, 2.6, 0], [3, 2.6, 0], [6, 9, 0]], 0.9, 0),
  },
  sec: {
    intro: { prog: 'run', form: [[8, 't0 pd ar b1']] }, calm: { prog: 'run', soft: 1, form: [[8, 'pd ar b1']] },
    lap1: { prog: 'run', form: [[4, 'k s h o b ar st pd f'], [8, 'k s c h o b ar st pd ld f'], [4, 'kb s g h rd b2 pd ar ch'], [4, 'k c h b ar pd ch f r'], [8, 'k s c h o b ar st pd ld lh f']] },
    lap2: { prog: 'mist', form: [[8, 'kb s g h rd b2 cg pd ms tf'], [8, 'k s c h o b ar cg pd ch ms mh f']] },
    lap3: { prog: 'run', key: 2, form: [[8, 'k s c g h o b ar st gs pd ld lh f'], [8, 'k s c g h o rd b ar st gt ch ld lh tf']] },
    finish: { prog: 'home', key: 2, form: [[4, 'k s c h o b ar st gs pd vl vh f']] },
  },
};

// ---- 白鹽灘: F major, 124 to the minute. Morning sun on white ground: electric piano, a round bass, a whistled tune with air between its notes
const SALT = [[0, 3, 77], [3, 3, 74], [6, 5, 72], [12, 2, 69], [14, 2, 72], [16, 6, 74], [22, 5, 72], [28, 4, 67], [32, 3, 72], [35, 3, 69], [38, 5, 67], [44, 2, 64], [46, 2, 67], [48, 12, 69], [64, 3, 77], [67, 3, 79], [70, 5, 81], [76, 4, 77], [80, 6, 79], [86, 5, 74], [92, 4, 76], [96, 10, 77], [108, 2, 72], [110, 2, 74], [112, 10, 69]];
const GLARE = [[0, 3, 77], [3, 3, 81], [6, 6, 84], [12, 4, 81], [16, 8, 82], [24, 8, 79], [32, 6, 79], [38, 6, 76], [44, 4, 79], [48, 15, 81]];
const drill = {
  bpm: 124, duck: 0.6, scale: [0, 2, 4, 5, 7, 9, 10], swing: 0.12, drums: ['kick', 'clap', 'hat', 'open', 'shake', 'rim', 'snap', 'crash', 'tom', 'taiko', 'rise', 'snare'],
  band: { keys: { g: 0.26, wet: 0.25, duck: 1 }, round: { g: 0.36, duck: 1 }, pipe: { g: 0.26, wet: 0.3, echo: 0.35 }, arp: { g: 0.28, wet: 0.25, echo: 0.4, hot: 1 }, stab: { g: 0.28, wet: 0.2, duck: 1, hot: 1 }, pad: { g: 0.13, wet: 0.3, duck: 1 }, bell: { g: 0.12, wet: 0.3, echo: 0.5 } },
  prog: { salt: [[46, M, [62, 65, 69, 72]], [48, M, [62, 64, 67, 70]], [45, m, [60, 64, 67, 72]], [50, m, [60, 64, 65, 69]], [46, M, [62, 65, 69, 72]], [48, M, [62, 64, 67, 70]], [41, M, [60, 64, 67, 69]], [41, M, [60, 64, 67, 69]]], home: [[41, M, [60, 65, 69, 72]], [46, M, [62, 65, 70, 74]], [48, M, [64, 67, 70, 72]], [41, M, [60, 65, 69, 72]]] },
  part: {
    k: beat('kick', '9...9...9...9...', 0.9), c: beat('clap', '....9.......9...', 0.62), sp: beat('snap', '....9.......9..4', 1.1), sh: beat('shake', '5385538553855387', 0.6), o: beat('open', '..9...9...9...9.', 0.42), rm: beat('rim', '...7..7....7..7.', 0.9), f: roll('tom', 0.5, 1.1), r: swell(0.4), t0: storm.part.t0,
    b: bass('round', [[0, 2.6, 0], [3, 1.8, 0], [6, 2.6, 12], [10, 1.8, 7], [12, 1.8, 0], [14, 1.8, 7]], 0.9), b1: bass('round', [[0, 7, 0], [8, 7, 7]], 0.8), ky: chord('keys', '9..8..8...8..7..', 2.4, 0.8), kl: chord('keys', '9.........6.....', 7, 0.8), st: chord('stab', '..9...9...9...9.', 1.3, 0.8), pd: held('pad', 0.7), ar: (m, c) => { const o = [0, 2, 1, 3, 2, 1, 3, 2, 0, 3, 1, 2, 3, 2, 1, 2][c.st]; if (c.st % 2 === 0 || c.bar % 2) m.n('arp', c.v[o] + 12 + c.key, c.t, 1.4, c.st % 4 ? 0.6 : 0.9); },
    sg: tune('pipe', SALT, 1), sb: tune('bell', SALT, 0.7, 12), sh3: tune('pipe', SALT, 0.55, 0, -2), gl: tune('pipe', GLARE, 1), gb: tune('bell', GLARE, 0.8, 12),
  },
  sec: {
    intro: { prog: 'salt', form: [[8, 't0 pd kl ar b1']] }, calm: { prog: 'salt', soft: 1, form: [[8, 'pd kl ar b1']] },
    lap1: { prog: 'salt', form: [[4, 'k sp sh rm b ky f'], [8, 'k sp sh rm o b ky pd sg f'], [4, 'k c sh o b ky ar f r'], [8, 'k c sh rm o b ky ar pd sg sb f']] },
    lap2: { prog: 'salt', form: [[8, 'k c sh rm o b ky ar st pd f'], [8, 'k c sh rm o b ky ar pd sg f']] },
    lap3: { prog: 'salt', key: 2, form: [[8, 'k c sp sh rm o b ky ar st pd sg sh3 sb f'], [8, 'k c sp sh rm o b ky ar st pd sg sh3 f r']] },
    finish: { prog: 'home', key: 2, form: [[4, 'k c sp sh o b ky ar st pd gl gb f']] },
  },
};

// ---- 鏽錨灣: C minor, 140 to the minute but felt at half that. Iron on iron: a growling bass, hammers, a horn over the water
const C = 48, RUST = [[0, 4, 67], [4, 4, 72], [8, 6, 70], [14, 2, 72], [16, 10, 67], [28, 4, 63], [32, 4, 68], [36, 4, 72], [40, 6, 75], [46, 2, 74], [48, 12, 74], [60, 4, 70], [64, 4, 67], [68, 4, 72], [72, 6, 75], [78, 2, 77], [80, 10, 79], [92, 4, 75], [96, 4, 77], [100, 4, 75], [104, 4, 72], [108, 4, 68], [112, 8, 71], [120, 8, 74]];
const HARBOUR = [[0, 8, 67], [8, 8, 72], [16, 12, 77], [28, 4, 76], [32, 6, 74], [38, 6, 71], [44, 4, 74], [48, 15, 76]];
const dock = {
  bpm: 140, duck: 0.45, scale: [0, 2, 3, 5, 7, 8, 10], drums: ['kick', 'snare', 'clap', 'hat', 'open', 'clank', 'chain', 'taiko', 'tom', 'crash', 'ride', 'rise'],
  band: { growl: { g: 0.3, duck: 1 }, long: { g: 0.3, duck: 1 }, brass: { g: 0.44, wet: 0.45 }, lead: { g: 0.25, wet: 0.3, echo: 0.35 }, chug: { g: 0.24, wet: 0.05 }, guitar: { g: 0.17, wet: 0.1, duck: 1 }, strings: { g: 0.5, wet: 0.35, hot: 1 }, pad: { g: 0.17, wet: 0.35, duck: 1 }, choir: { g: 0.22, wet: 0.55 } },
  prog: { rust: [[C, m], [C, m], [C - 4, M], [C - 2, M], [C, m], [C + 3, M], [C - 7, m], [C - 5, M]], home: [[C, M], [C - 7, M], [C - 5, M], [C, M]] },
  part: {
    k: beat('kick', '9..7......9.....9..7......9..7..', 1), k2: beat('kick', '9..7..7...9..7..', 1), s: beat('snare', '........9.......', 0.95), c: beat('clap', '........9.......', 0.6), g: beat('snare', '.....3.......3.4', 0.6), h: beat('hat', '6.44.4646.44.464', 0.95), o: beat('open', '......8.......8.', 0.55), rd: beat('ride', '9...7...9...7...', 0.6), i: beat('clank', '..7......5....6...7.....5..4..6.', 0.6), i2: beat('clank', '....6.......7...', 0.45, 1.5), cn: beat('chain', '..............7.................', 1), t: beat('taiko', '9.....6.....5...', 0.5), t1: storm.part.t1, f: roll('tom', 0.8, 0.85), r: swell(0.5),
    b: (m, c) => { const L = [[0, 2.8, 0], [3, 1.8, 0], [6, 1.8, c.q[1]], [8, 1.8, 0], [10, 1.8, -2], [12, 1.8, 0], [14, 1.8, c.q[1]]]; for (const [a, l, n] of L) if (a === c.st) m.n('growl', c.root - 12 + (c.bar % 2 && a === 10 ? 7 : n), c.t, l, 0.9); }, b1: bass('long', [[0, 14, 0]], 0.9), cg: (m, c) => { const x = [1, 0, 0, 0.9, 0, 0.7, 0.9, 0, 1, 0, 0.9, 0, 0.9, 0, 0.8, 0.7][c.st]; if (x) m.n('chug', c.root - 12, c.t, 1.5, x); }, gt: bass('guitar', [[0, 15, 0]], 0.9), os: run('strings', [0, null, 3, 2, null, 3, 2, null, 0, null, 3, 4, null, 3, 2, 1], 0.9), pd: held('pad', 0.9), ch: held('choir', 0.5, 60), hn: tune('brass', RUST, 1, -12), hh: tune('brass', RUST, 0.8), ld: tune('lead', RUST, 0.9), hb: tune('brass', HARBOUR, 1, -12), hc: tune('brass', HARBOUR, 0.8), hl: tune('lead', HARBOUR, 0.8, 12),
  },
  sec: {
    intro: { prog: 'rust', form: [[8, 't1 i pd b1 os']] }, calm: { prog: 'rust', soft: 1, form: [[8, 'pd b1 ch cn']] },
    lap1: { prog: 'rust', form: [[4, 'k s h o i cn b os f'], [8, 'k s g h o i cn b os pd hn f'], [4, 'k s rd i i2 cn b1 pd ch r'], [8, 'k2 s c g h o i b os pd hn hh f']] },
    lap2: { prog: 'rust', form: [[8, 'k2 s c g h o i i2 cn b cg os pd f'], [8, 'k2 s c g h o i b cg os pd hn ld f']] },
    lap3: { prog: 'rust', key: 2, form: [[8, 'k2 s c g h o rd i i2 t b cg gt os pd hn hh ld f'], [8, 'k2 s c g h o rd i i2 t b cg gt os ch hn ld f']] },
    finish: { prog: 'home', key: 2, form: [[4, 'k2 s c h o rd i b cg os pd hb hc hl f']] },
  },
};

// ---- 再睡五分鐘: C major, 138 to the minute and limping. A music box that has lost its mind; in the last part the alarm clock joins in
const LULL = [[0, 4, 76], [4, 2, 79], [6, 2, 76], [8, 4, 72], [12, 4, 74], [16, 4, 71], [20, 2, 74], [22, 2, 71], [24, 7, 67], [32, 4, 69], [36, 2, 72], [38, 2, 69], [40, 4, 77], [44, 4, 76], [48, 4, 72], [52, 4, 68], [56, 7, 65], [64, 4, 67], [68, 2, 72], [70, 2, 76], [72, 4, 79], [76, 4, 76], [80, 4, 73], [84, 2, 76], [86, 2, 73], [88, 7, 69], [96, 4, 74], [100, 2, 78], [102, 2, 74], [104, 4, 72], [108, 4, 69], [112, 4, 71], [116, 4, 74], [120, 4, 77], [124, 4, 71]];
const WAKE = [[0, 4, 72], [4, 4, 76], [8, 4, 79], [12, 4, 84], [16, 4, 81], [20, 4, 77], [24, 8, 81], [32, 4, 79], [36, 4, 83], [40, 4, 86], [44, 4, 83], [48, 15, 84]];
const nap = {
  bpm: 138, duck: 0.3, scale: [0, 2, 4, 5, 7, 9, 11], swing: 0.2, drums: ['kick', 'snare', 'clap', 'hat', 'open', 'shake', 'rim', 'wood', 'snap', 'taiko', 'tom', 'crash', 'rise'],
  band: { pizz: { g: 0.45, wet: 0.12 }, box: { g: 0.44, wet: 0.3, echo: 0.25 }, pipe: { g: 0.24, wet: 0.25, echo: 0.2 }, keys: { g: 0.24, wet: 0.2 }, round: { g: 0.36, duck: 1 }, brass: { g: 0.3, wet: 0.2 }, strings: { g: 0.5, wet: 0.3, hot: 1 }, choir: { g: 0.17, wet: 0.5 }, pad: { g: 0.12, wet: 0.35, duck: 1 } },
  prog: { lull: [[48, M], [52, m], [53, M], [53, m], [48, M], [45, [0, 4, 7, 10]], [50, [0, 4, 7, 10]], [43, [0, 4, 7, 10]]], home: [[48, M], [41, M], [43, M], [48, M]] },
  part: {
    k: beat('kick', '9.......9.......', 0.8), k3: beat('kick', '9.....8.....8...', 0.85), kd: beat('kick', '9.........9.....9.....9...9.....', 0.95), w: beat('wood', '..7...7...7.5.7.', 0.9), w2: beat('wood', '9..7..8..7..9.5.', 0.8, 1.25), sp: beat('snap', '....9.......9...', 1), s: beat('snare', '....9.......9...', 0.75), g: beat('snare', '.......4.4.....4', 0.6), h: beat('hat', '7.4.7.4.7.4.7.47', 0.85), h2: beat('hat', '6464646464646464', 0.85), o: beat('open', '..7...7...7...7.', 0.45), sh: beat('shake', '7.5.7.5.7.5.7.55', 0.7), t0: storm.part.t0, f: roll('tom', 0.55, 1.3), r: swell(0.4),
    b: bass('pizz', [[0, 4, 0], [8, 4, 7], [14, 2, 7]], 0.95), b3: bass('pizz', [[0, 3, 0], [6, 3, 7], [12, 3, 12]], 0.95), b8: bass('round', [[0, 2.6, 0], [3, 1.8, 0], [6, 1.8, 7], [8, 1.8, 0], [10, 2.6, 0], [13, 1.8, 7]], 0.9), pa: chord('keys', '....9.......9...', 2, 0.8), pc: chord('strings', '....8.......8...', 2, 0.9), pf: chord('strings', '..8..8..8..8..8.', 1.5, 0.7), pd: held('pad', 0.8), ch: held('choir', 0.5, 60),
    bx: tune('box', LULL, 1), bu: tune('box', LULL, 0.7, 12), pi: tune('pipe', LULL, 0.9, 0), ph: tune('pipe', LULL, 0.6, 0, -2), br: tune('brass', LULL, 0.7, -12), wk: tune('box', WAKE, 1), wp: tune('pipe', WAKE, 0.8), al: (m, c) => { if (c.bar % 4 === 3 && [0, 2, 4, 6].includes(c.st)) { m.n('box', 88 + c.key, c.t, 1.2, 0.55); m.n('pipe', 88 + c.key, c.t, 0.9, 0.25); } },
  },
  sec: {
    intro: { prog: 'lull', form: [[8, 't0 pd bx b w']] }, calm: { prog: 'lull', soft: 1, form: [[8, 'pd bx b']] },
    lap1: { prog: 'lull', form: [[4, 'k w sp sh b pa f'], [8, 'k w sp sh h b pa pd bx f'], [8, 'k w sp sh h o b pa pc pi f']] },
    lap2: { prog: 'lull', form: [[8, 'k3 w2 sp sh b3 pf pd bx ch f'], [8, 'k3 w2 sp sh h b3 pf pa pi ph f r']] },
    lap3: { prog: 'lull', key: 3, form: [[8, 'kd s g h2 o w b8 pc bx bu br al f'], [8, 'kd s g h2 o w b8 pc pf pi ph bu br al ch f']] },
    finish: { prog: 'home', key: 3, form: [[4, 'kd s sp h2 o b8 pc pd wk wp f']] },
  },
};
const MENU = ['pad', 'choir', 'bell', 'long', 'pipe'];
const PIECE = { storm, pass, drill, dock, nap }, of = (map) => (PIECE[map] ? map : 'storm');

export class Music {
  constructor(audio) { this.a = audio; this.sec = 'menu'; this.next = null; this.step = 0; this.on = false; this.k = 0; this.map = 'storm'; this.bank = {}; this.D = {}; this.hotTo = 0.8; this.dull = 0; this.cut = 19000; this.lev = 1; this.tempo(); }
  tempo() { const T = (this.T = PIECE[this.map]); this.ST = 60 / T.bpm / 4; if (this.dl) this.dl.delayTime.value = this.ST * 3; }
  prepare(map) { this.want = of(map); this.load(MENU, ['taiko']).then(() => this.warm(this.want)).catch(() => {}); } // while the game loads
  async load(names, beats) { for (const n of beats) if (!this.D[n]) { Object.assign(this.D, drums([n])); await new Promise((ok) => setTimeout(ok, 0)); } for (const n of names) if (!this.bank[n]) this.bank[n] = await tone(n); }
  async warm(map) { // has the band of this map recorded: beside the game, one instrument after the other
    map = of(map); this.want = map; const T = PIECE[map]; try { await this.load(Object.keys(T.band), T.drums); if (this.want === map) this.tidy(); } catch (e) { /* no sound on this device: the race goes on without */ }
  }
  tidy() { const u = new Set([...MENU, ...Object.keys(PIECE[this.want].band), ...(this.sec === 'menu' ? [] : Object.keys(this.T.band))]); for (const n in this.bank) if (!u.has(n)) delete this.bank[n]; keep(u); } // the band of this map and the few who play in the menu: no more stays in memory
  bytes() { return weight(); }
  start() {
    const c = this.a.ctx; if (!c || this.on) return; this.on = true; const G = this.a.G, F = this.a.F;
    this.lp = F('lowpass', 19000, 0.5, this.a.mus); this.out = G(0.8, this.lp); this.rev = c.createConvolver(); this.rev.buffer = this.a.B.hall; this.wet = G(0.5, this.rev); this.rev.connect(this.out); this.drm = G(0.5, this.out); this.dw = G(0.15, this.wet); this.drm.connect(this.dw);
    this.duck = G(1, this.out); this.hot = G(0.8, this.out); this.hotD = G(0.8, this.duck); this.dl = c.createDelay(1); this.dl.delayTime.value = this.ST * 3; const fb = G(0.36, this.dl); this.dl.connect(fb); this.dl.connect(this.out); this.desk(); this.t = c.currentTime + 0.08;
    setInterval(() => this.update(), 50); // keeps time even while the picture is late
  }
  desk() { // one fader for each instrument; the notes themselves are only a recording and a volume
    for (const n in this.ch || {}) for (const g of this.ch[n]) g.disconnect(); this.ch = {}; const G = this.a.G; for (const [n, q] of Object.entries(this.T.band)) { const to = q.hot ? (q.duck ? this.hotD : this.hot) : q.duck ? this.duck : this.out, f = G(q.g, to), l = [f]; for (const [k, v] of [[this.wet, q.wet], [this.dl, q.echo]]) if (v) { const s = G(v, k); f.connect(s); l.push(s); } this.ch[n] = l; }
  }
  pick(map) { this.warm(map); this.turn(of(map)); } // the piece of this map from now on
  turn(map) { if (map === this.map) return; this.map = map; this.tempo(); this.sec = ''; this.next = null; this.step = 0; if (this.on) this.desk(); }
  set(s) { if (s === 'menu') this.turn('storm'); if (s === this.sec) return; if (['leap', 'finish', 'bridge', 'intro', 'menu', 'lap1'].includes(s)) { this.sec = this.T.sec[s] ? s : 'intro'; this.next = null; this.step = 0; if (this.on && ['finish', 'bridge', 'lap1'].includes(s)) this.hit(); } else this.next = s; }
  slow(k) { if (!this.on || Math.abs(k - this.k) < 0.02) return; this.k = k; this.veil(); }
  // ---- the music listens to the driving: the jets bring the bright instruments forward, a blow against the rail takes the light out of the sound for a moment
  feel(jet, dt) { if (!this.on) return; const h = jet > 0.3 ? 1.25 : 0.8; if (h !== this.hotTo) { this.hotTo = h; for (const g of [this.hot, this.hotD]) g.gain.setTargetAtTime(h, this.a.ctx.currentTime, h > 1 ? 0.08 : 0.4); } if (this.dull > 0) { this.dull = Math.max(0, this.dull - dt * 1.5); this.veil(); } }
  blow(k) { this.dull = Math.max(this.dull, clamp(k)); this.veil(); }
  veil() { if (!this.on) return; const x = clamp(Math.max(this.k * 0.9, this.dull * 0.8)), f = 19000 * Math.pow(0.05, x); if (Math.abs(f / this.cut - 1) < 0.06) return; this.cut = f; this.lp.frequency.setTargetAtTime(f, this.a.ctx.currentTime, 0.05); }
  hit() { if (!this.on) return; const t = this.a.ctx.currentTime + 0.02, k = this.T.sec[this.sec].key || 0, r = this.T.prog[this.T.sec[this.sec].prog][0][0] + k; this.d('taiko', t, 0.9); this.d('crash', t, 0.45); const n = this.ch.brass ? 'brass' : this.ch.stab ? 'stab' : 'keys', lo = n === 'brass' ? r - 12 : r + 12; for (const q of [0, 7, 12]) this.n(n, lo + q, t, 12, 0.9, 0.4); }
  update() { if (!this.on) return; const c = this.a.ctx; if (c.state !== 'running') return; const now = c.currentTime; if (this.t < now - 2) this.t = now + 0.05; this.to(now + 0.34, now + 0.003); }
  to(end, from = -1) { while (this.t < end) { if (this.t > from) this.play(this.step, this.t); /* a step missed is left out, never crammed in late */ this.t += this.ST; this.step++; if (this.step % 32 === 0 && this.next) { this.sec = this.T.sec[this.next] ? this.next : this.sec; this.next = null; this.step = 0; this.d('taiko', this.t, 0.9); } } }

  d(name, t, g, rate = 1) { const b = this.D[name]; if (!b) return; const c = this.a.ctx, s = c.createBufferSource(), v = c.createGain(); s.buffer = b; if (rate !== 1) s.playbackRate.value = rate; v.gain.value = g; s.connect(v); v.connect(this.drm); s.start(t); }
  n(name, note, t, steps, g, rel = 0.05) { // one note: the recording nearest to it, a little faster or slower
    const B = this.bank[name], to = this.ch[name]; if (!B || !to) return; const A = B.at; let i = Math.round((note - A[0]) / (A[1] - A[0])); i = i < 0 ? 0 : i >= A.length ? A.length - 1 : i; const c = this.a.ctx, s = c.createBufferSource(), v = c.createGain(), b = B.b[i], k = note - A[i], r = k ? Math.pow(2, k / 12) : 1, d = steps * this.ST; s.buffer = b; if (k) s.playbackRate.value = r; g *= this.lev; v.gain.value = g; s.connect(v); v.connect(to[0]); s.start(t); if (d + rel < b.duration / r) { v.gain.setValueAtTime(g, t + d); v.gain.linearRampToValueAtTime(0, t + d + rel); s.stop(t + d + rel + 0.01); }
  }
  pump(t) { const k = this.T.duck, g = this.duck.gain; g.setTargetAtTime(1 - k, t, 0.006); g.setTargetAtTime(1, t + 0.05, 0.075); } // everything that hums makes room for the big drum
  near(n, k, at) { // a second voice under the first: so many steps of the scale away; a long note takes the next note of the chord
    const S = at ? at.q.map((q) => (at.root - at.key + q) % 12) : this.T.scale, o = (x) => S.includes(((x % 12) + 12) % 12); if (at) { let x = n - 3; while (!o(x)) x--; return x; } let x = n, c = -k; while (c > 0) if (o(--x)) c--; return x;
  }
  whale(t) { const c = this.a.ctx, a = 220 * [1, 1.189, 1.335, 1.498][(Math.random() * 4) | 0], v = c.createGain(), o = c.createOscillator(); v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(0.09, t + 1.1); v.gain.setValueAtTime(0.09, t + 2); v.gain.linearRampToValueAtTime(0.0001, t + 3.6); o.frequency.setValueAtTime(a, t); o.frequency.linearRampToValueAtTime(a * 1.42, t + 1.5); o.frequency.linearRampToValueAtTime(a * 0.84, t + 3.5); o.connect(v); v.connect(this.wet); o.start(t); o.stop(t + 3.6); }

  play(i, t) {
    const T = this.T, S = T.sec[this.sec] || T.sec.intro, F = (S._f ||= S.form.map(([bars, names]) => [bars, names.split(' ').map((n) => [n, T.part[n]])])), all = (S._n ||= S.form.reduce((a, f) => a + f[0], 0)), c = (this.c ||= {}); let bar = Math.floor(i / 16) % all, b = 0; while (bar >= F[b][0]) bar -= F[b++][0];
    this.lev = S.soft ? 0.5 : 1; const P = T.prog[S.prog], q = P[bar % P.length], key = S.key || 0; c.st = i % 16; c.i = bar * 16 + c.st; c.bar = bar; c.key = key; c.root = q[0] + key; c.q = q[1]; c.v = q[2] ? q[2].map((n) => n + key) : null; c.last = bar === F[b][0] - 1 && F[b][0] > 2; c.t = T.swing && i % 2 ? t + T.swing * this.ST : t;
    if (!c.i && !S.soft && i && !this.only) this.d('crash', t, 0.5); for (const [n, f] of F[b][1]) if (!this.only || this.only.includes(n)) f(this, c);
  }
}

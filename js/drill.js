// 白鹽灘: the training ground. A flat salt pan by day: wide road, coloured walls and boards that say how every bend wants to be taken.
import * as THREE from 'three';
import { pathT } from './track.js';
import { clamp, noise2, smooth, rng } from './util.js';
import { Builder } from './geo.js';
import { patch } from './gfx.js';
import { roadMaterial, ribbon, extrude } from './road.js';
import { place, inst, glowMat, FONT } from './world.js';
import { arrows, gantries } from './pass.js';
import { ridges, turbines, balloons, flags, birds } from './far.js';

const P = pathT, Y = P.y[0], CX = (Math.min(...P.x) + Math.max(...P.x)) / 2, CZ = (Math.min(...P.z) + Math.max(...P.z)) / 2;
export const COL = { gas: '#1fb8ad', brake: '#ff7a1f' };
const bendAt = (s, before = 46, after = 8) => P.bends.find((b) => s > b.s0 - before && s < b.s1 + after);

const RD = { cell: 14, x: 0, z: 0, w: 0, h: 0, far: 126 }; // how far every place is from the road, as a small picture: water and ponds keep away from it
function wayOff() {
  const { cell, far } = RD, x0 = Math.min(...P.x) - 200, z0 = Math.min(...P.z) - 200, w = Math.ceil((Math.max(...P.x) + 200 - x0) / cell), h = Math.ceil((Math.max(...P.z) + 200 - z0) / cell), D = new Float32Array(w * h).fill(far), K = Math.ceil(far / cell); Object.assign(RD, { x: x0, z: z0, w, h });
  for (let i = 0; i < P.n; i += 5) { const a = Math.floor((P.x[i] - x0) / cell), b = Math.floor((P.z[i] - z0) / cell); for (let v = -K; v <= K; v++) for (let u = -K; u <= K; u++) { const c = a + u, d = b + v; if (c < 0 || d < 0 || c >= w || d >= h) continue; const q = Math.hypot(x0 + (c + 0.5) * cell - P.x[i], z0 + (d + 0.5) * cell - P.z[i]); if (q < D[d * w + c]) D[d * w + c] = q; } }
  const t = new THREE.DataTexture(Uint8Array.from(D, (d) => (d / far) * 255), w, h, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
function skyline(o) { // the crest of the mountains all the way round, for the water that mirrors them
  const d = new Uint8Array(o.n * 4); for (let i = 0; i < o.n; i++) { d[i * 4] = Math.min(255, (o.crest[i] / 0.4) * 255); d[i * 4 + 1] = Math.min(255, (Math.min(o.white[i], o.crest[i]) / 0.4) * 255); d[i * 4 + 3] = 255; } const t = new THREE.DataTexture(d, o.n, 1, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

function salt(crest) { // white crust with the many-sided cracks salt makes when it dries; farther off a film of water that mirrors sky and mountains, and coloured ponds between white dikes
  const off = wayOff(); return patch(new THREE.MeshStandardMaterial({ color: 0xffffff }), { key: 'salt', uniforms: { tOff: { value: off }, tCrest: { value: crest } }, fPars: `
      uniform sampler2D tOff, tCrest; float film, pond;
      vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      float crack(vec2 p){ vec2 c = floor(p), f = fract(p); float a = 9., b = 9.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 r = g + .5 + (h2(c + g) - .5) * .8 - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else b = min(b, d); } return sqrt(b) - sqrt(a); }`,
    color: `float dz = length(vViewPosition), n0 = texture2D(uNoise, vW.xz * .0041).r, n1 = texture2D(uNoise, vW.xz * .037).g, n2 = texture2D(uNoise, vW.xz * .43).r;
      vec3 c = mix(vec3(.43, .40, .36), vec3(.66, .64, .60), smoothstep(.3, .7, n0 * .6 + n1 * .4)) * (.86 + .28 * n2);
      if (dz < 260.) { float k = crack(vW.xz * .22); c = mix(c, vec3(.80, .79, .76), (1. - smoothstep(.02, .02 + .10 + dz * .0016, k)) * smoothstep(260., 90., dz) * .75); }
      float rd = texture2D(tOff, (vW.xz - vec2(${RD.x.toFixed(1)}, ${RD.z.toFixed(1)})) / vec2(${(RD.w * RD.cell).toFixed(1)}, ${(RD.h * RD.cell).toFixed(1)})).r * ${RD.far.toFixed(1)}, away = smoothstep(26., 40., rd + (n1 - .5) * 14.);
      vec2 pq = mat2(.966, .259, -.259, .966) * vW.xz / vec2(176., 104.), pid = floor(pq), pe = (.5 - abs(fract(pq) - .5)) * vec2(176., 104.); float ed = min(pe.x, pe.y), aa = max(1.5, fwidth(ed) * 1.2), field = step(.485, texture2D(uNoise, (pid + .5) * .0371).r), hh = hash21(pid + 7.);
      pond = step(.24, hash21(pid)) * field * smoothstep(4., 4. + aa, ed) * away * smoothstep(5200., 1500., dz); film = smoothstep(.50, .555, texture2D(uNoise, vW.xz * .00061 + .37).r + (n0 - .5) * .10) * away * (1. - field);
      vec3 pc = hh < .30 ? vec3(.030, .330, .340) : hh < .52 ? vec3(.560, .165, .215) : hh < .70 ? vec3(.640, .270, .050) : hh < .86 ? vec3(.090, .430, .480) : vec3(.420, .080, .090);
      c = mix(c, vec3(.86, .85, .82), field * away * smoothstep(7., 3.5, ed) * .8); c = mix(c, pc * (.72 + .5 * n0) * mix(1.6, 1., smoothstep(4., 16., ed)), pond); c = mix(c, c * vec3(.42, .46, .50), film); diffuseColor.rgb = c;`,
    surf: 'roughnessFactor = mix(mix(.92, .30, pond), .055, film); metalnessFactor = 0.;', normal: 'if (film > .01 || pond > .01) { vec3 rp = texture2D(uNorm, vW.xz * .021 + uTime * .006).xyz * 2. - 1.; normal = normalize((viewMatrix * vec4(normalize(vec3(rp.x * .010, 1., rp.y * .010)), 0.)).xyz); }',
    out: `if (film + pond > .01) { vec3 v = normalize(vW - cameraPosition), rn = texture2D(uNorm, vW.xz * .021 + uTime * .006).xyz * 2. - 1.; vec3 r = reflect(v, normalize(vec3(rn.x * .010, 1., rn.y * .010))); vec2 cr = texture2D(tCrest, vec2(atan(r.z, r.x) * .15915494, .5)).rg * .4; float e = r.y / length(r.xz), fr = pow(1. - max(r.y, 0.), 5.); vec3 mt = mix(vec3(.30, .30, .34), vec3(.78, .82, .90), smoothstep(cr.y - .004, cr.y + .008, e)); mt = mix(mt, fogColor(r), .42); outgoingLight = mix(outgoingLight, mt, smoothstep(cr.x + .003, cr.x - .003, e) * (film * (.25 + .75 * fr) + pond * .55 * fr)); }` });
}

function ground(g) { // a wide pan, foothills round it, and behind them the high range with snow on it
  const S = [0.36, 0.285, 0.215], D = [0.20, 0.165, 0.145], rock = [0.215, 0.205, 0.225], snow = [0.86, 0.885, 0.93], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp(t));
  const o = ridges(g, CX, CZ, [{ r: 2850, deep: 900, base: Y - 30, top: Y + 420, n: 144, seed: 5, fine: 0.0017, oval: 0.94, paint: (h, st, n) => mix(mix(S, D, h * 0.9 + n * 0.3), rock, clamp(st - 0.35) * 1.4) }, { r: 4150, deep: 1750, base: Y - 40, top: Y + 1900, n: 144, seed: 31, fine: 0.00085, snow: 0.40, paint: (h, st, n) => mix(mix(D, rock, h * 3), snow, smooth(0.34, 0.44, h + n * 0.05 - clamp(st - 1.1) * 0.10)) }], 6, Y);
  const A = 48, B = [0, 400, 800, 1200, 1700, 2300, 3200], p = [], n = [], ix = []; B.forEach((r, j) => { for (let i = 0; i <= A; i++) { const a = (i / A) * Math.PI * 2; p.push(CX + Math.cos(a) * r, Y - 0.5, CZ + Math.sin(a) * r); n.push(0, 1, 0); if (j && i < A) { const v = j * (A + 1) + i, u = v - A - 1; ix.push(u, u + 1, v, u + 1, v + 1, v); } } });
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); q.setIndex(ix); const m = new THREE.Mesh(q, salt(skyline(o))); m.receiveShadow = true; m.renderOrder = 6; g.add(m); // drawn late: most of it lies behind the road
}

function walls(g, um) { // low blocks along both sides: white, and in every bend the colour of its technique
  const box = (c, c2) => new Builder().mat('#c9cbc8', 0.7).bar(-0.13, 0.37, 0.42).mat(c, 0.6).bar(0.36, 0.80, 0.34).mat(c2, 0.6).bar(0.79, 0.925, 0.3).build(), plain = (c) => new Builder().mat(c, 0.6).bar(-0.13, 0.925, 0.36).build();
  const L = { plain: [], gas: [], brake: [], light: [] }; for (const sd of [-1, 1]) { let s = 2; while (s < P.len - 3) { const c = P.at(s, 0, {}), o = c.hw + 0.72, e = P.at(s, sd * o, {}), b = bendAt(s), step = 4 / Math.max(0.4, Math.abs(1 - sd * o * c.k)), n = L[b ? ((s / 8) | 0) % 2 ? b.how : 'light' : 'plain']; n.push([e.x, e.y, e.z, Math.atan2(-c.tz, c.tx)]); s += Math.min(step, 9); } }
  const G = { plain: ['#e9e8e2', '#d4d6d3'], light: ['#f4f3ee', '#f4f3ee'], gas: [COL.gas, COL.gas], brake: [COL.brake, COL.brake] }; for (const k in L) { const m = inst(box(...G[k]), um, L[k].length, g, { most: 2400, far: plain(G[k][0]), lod: 120 }); L[k].forEach((v, i) => place(m, i, v[0], v[1], v[2], v[3])); }
}

function boards(g, um) { // before every bend: which way it goes and how to take it
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const q = cv.getContext('2d'); q.textBaseline = 'middle';
  [['gas', -1, '油門甩尾', '踏上青色就甩'], ['gas', 1, '油門甩尾', '踏上青色就甩'], ['brake', -1, '煞車甩尾', '踏上橘色就甩'], ['brake', 1, '煞車甩尾', '踏上橘色就甩']].forEach(([how, d, a, b], i) => { const y = i * 256; q.fillStyle = how === 'gas' ? '#0b8f86' : '#d9560a'; q.fillRect(0, y, 1024, 256); q.strokeStyle = '#ffffff'; q.lineWidth = 10; q.strokeRect(14, y + 14, 996, 228); q.save(); q.translate(d < 0 ? 150 : 874, y + 128); q.scale(d, 1); q.lineWidth = 34; q.lineCap = 'butt'; q.lineJoin = 'miter'; q.beginPath(); q.moveTo(-62, 84); q.lineTo(-62, 6); q.quadraticCurveTo(-62, -44, -8, -44); q.lineTo(24, -44); q.stroke(); q.fillStyle = '#ffffff'; q.beginPath(); q.moveTo(14, -96); q.lineTo(88, -44); q.lineTo(14, 8); q.fill(); q.restore(); q.fillStyle = '#ffffff'; q.textAlign = 'center'; const x = d < 0 ? 632 : 392; q.font = `900 136px ${FONT}`; q.fillText(a, x, y + 98, 660); q.font = `700 62px ${FONT}`; q.fillText(b, x, y + 200, 640); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const T = []; P.bends.forEach((b, i) => { const last = i ? P.bends[i - 1].s1 : 0, s = Math.max(b.s0 - 62, last + 8), sd = Math.sign(b.k), c = P.at(s, 0, {}); T.push({ c, sd: -sd, row: (b.how === 'gas' ? 0 : 2) + (sd > 0 ? 1 : 0), n: i }); if (b.s0 - last > 60) T.push({ c, sd, row: (b.how === 'gas' ? 0 : 2) + (sd > 0 ? 1 : 0), n: i }); });
  const pg = new THREE.PlaneGeometry(6.4, 1.6), uv = new Float32Array(T.length * 4), m = new THREE.InstancedMesh(pg, glowMat(tex, 1.9), T.length), post = inst(new Builder().mat('#4a5256', 0.5, 0.6).box(-2.4, 0.6, 0, 0.16, 5.4, 0.16).box(2.4, 0.6, 0, 0.16, 5.4, 0.16).mat('#30383b', 0.6, 0.4).box(0, 2.6, 0.06, 6.6, 1.8, 0.08).build(), um, T.length, g, { most: 1600 });
  T.forEach((t, i) => { const c = t.c, d = c.hw + 4.6, x = c.x + c.rx * d * t.sd, z = c.z + c.rz * d * t.sd, a = Math.atan2(-c.tx - c.rx * t.sd * 0.28, -c.tz - c.rz * t.sd * 0.28); place(m, i, x + Math.sin(a) * 0.12, c.y + 2.6, z + Math.cos(a) * 0.12, a); place(post, i, x, c.y, z, a + Math.PI); uv.set([0, 1 - (t.row + 1) / 4, 1, 0.25], i * 4); });
  pg.setAttribute('aUv', new THREE.InstancedBufferAttribute(uv, 4)); m.frustumCulled = false; g.add(m);
}

function heaps(g, um) { // raked salt, waiting to be taken away
  const R = rng(41), b = new Builder().mat('#e4e2dc', 0.95), rings = []; for (let j = 0; j <= 5; j++) { const t = j / 5, r = 1 - t; rings.push(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2, q = r * (1 + 0.12 * (noise2(Math.cos(a) * 2 + j, Math.sin(a) * 2) - 0.2)); return [Math.cos(a) * q, t * 0.62 * (1 - 0.12 * t), Math.sin(a) * q]; })); } b.loft(rings, { flip: true });
  const L = []; for (let row = 0; row < 26; row++) { const s = 60 + R() * (P.len - 200), sd = R() < 0.5 ? -1 : 1, c = P.at(s, 0, {}), o = c.hw + 26 + R() * 60, n = 3 + ((R() * 5) | 0), a = R() * 6; for (let i = 0; i < n; i++) { const x = c.x + c.rx * o * sd + Math.cos(a) * i * 13, z = c.z + c.rz * o * sd + Math.sin(a) * i * 13; if (Math.sqrt(P.project(x, z).dist2) < 24) continue; L.push([x, z, 4 + R() * 2.4]); } }
  const m = inst(b.build(), um, L.length, g, { cast: true, most: 2200 }); L.forEach((v, i) => place(m, i, v[0], Y - 0.7, v[1], i, v[2]));
}

export function buildDrill(scene, um) {
  const g = new THREE.Group(); scene.add(g); ground(g); const road = roadMaterial(3); // the paint before a bend: turquoise arrows for the throttle, orange bars for the brake
  // The paint is the slide: on it the keys are down, where it ends they come up. It starts a moment before the best place to press (measured for brake, arrow and space held all the way), for the time a hand takes.
  const zones = P.bends.map((b) => { if (b.how === 'gas') return [b.s0 - 10, b.s1 - 25, 1]; let z = b.apex; while (Math.abs(P.sample(P.k, z + 6)) > 1 / 40) z++; return [b.apex - 37, z + 6, -1]; });
  for (let i = 0; i < P.n - 1; i += 110) { const q = ribbon(P, i, Math.min(i + 110, P.n - 1), (s, hw) => -hw - 0.35, (s, hw) => hw + 0.35), r = q.attributes.aR.array, z = new Float32Array(r.length / 3); for (let v = 0; v < z.length; v++) { const s = r[v * 3 + 1], b = zones.find((w) => s > w[0] && s < w[1]); if (b) z[v] = b[2]; } q.setAttribute('aZ', new THREE.BufferAttribute(z, 1)); const m = new THREE.Mesh(q, road); m.receiveShadow = true; g.add(m); }
  walls(g, um); boards(g, um); heaps(g, um); arrows(g, P, () => false, 1.6, (s) => (s > P.cuts[1] ? 1 / 190 : 1 / 72)); // the third part has no boards: arrows in every bend, as on any road
  gantries(g, um, P, [['白鹽灘', '第一段　油門甩尾', '#7ff3e4'], ['第二段　煞車甩尾', '六個髮夾，由寬到窄', '#ffb067'], ['第三段　實戰', '正常賽道，自己判斷', '#f1f5ef'], ['終點', '訓練完成', '#f1f5ef']]);
  view(g, um); return { g };
}

function view(g, um) { // wind turbines, balloons, flags and birds
  const R = rng(63), clear = (x, z, d) => Math.sqrt(P.project(x, z).dist2) > d, T = []; for (const [s, sd, o, n, a] of [[250, -1, 420, 5, 0.5], [1500, 1, 520, 5, 0.2], [3000, -1, 480, 5, -0.1], [5900, -1, 380, 4, 0.3], [7000, 1, 560, 5, 0.1]]) { const c = P.at(s, 0, {}); for (let i = 0; i < n; i++) { const l = (i - (n - 1) / 2) * 215, x = c.x + c.rx * sd * (o + 40 * Math.sin(i * 2.2)) + (c.tx * Math.cos(a) - c.rx * Math.sin(a)) * l, z = c.z + c.rz * sd * (o + 40 * Math.sin(i * 2.2)) + (c.tz * Math.cos(a) - c.rz * Math.sin(a)) * l; if (clear(x, z, 120)) T.push([x, Y, z, 2.2 + R() * 0.2, 0.92 + R() * 0.16]); } } turbines(g, T);
  const C = [['#d8372b', '#f4efe2'], ['#1a8f8a', '#f2c230'], ['#f08a1c', '#f4efe2', '#2a4f93'], ['#2f5fa8', '#e9e6dc'], ['#8a2f6b', '#f0b02a'], ['#e65a2a', '#f3d04a', '#f4efe2']], L = []; [[330, 0.6, 330, 120], [620, -1, 300, 95], [980, 1, 420, 190], [1350, -0.7, 300, 80], [2350, 0.4, 420, 150], [3300, 1, 520, 130], [4700, -1, 420, 100], [5350, 0.8, 330, 170], [6150, -0.6, 380, 110], [6900, 1, 330, 90], [7700, -0.5, 420, 140], [7900, 1, 300, 210]].forEach(([s, sd, o, h], i) => { const c = P.at(s + 300, 0, {}), x = c.x + c.rx * sd * o + c.tx * 200, z = c.z + c.rz * sd * o + c.tz * 200; L.push([x, Y + h, z, 1.1 + R() * 0.7, C[i % C.length]]); }); balloons(g, L);
  const F = []; for (const [a, b] of [[20, 330], [P.end - 60, P.end + 150]]) for (let s = a; s < b; s += 17) for (const sd of [-1, 1]) { const c = P.at(s, 0, {}), o = c.hw + 4.2; F.push([c.x + c.rx * o * sd, c.y - 0.4, c.z + c.rz * o * sd, 0.8 + R() * 0.25, 1, (s / 17) | 0]); } flags(g, F);
  const V = []; for (const s of [500, 1700, 2900, 5000, 6600, 7500]) { const c = P.at(s, 0, {}), sd = R() < 0.5 ? -1 : 1; for (let k = 0; k < 7; k++) V.push([c.x + c.rx * sd * (70 + R() * 50) + (R() - 0.5) * 60, Y + 16 + R() * 16, c.z + c.rz * sd * (70 + R() * 50) + (R() - 0.5) * 60, 0, 1.2 + R() * 0.5]); } birds(g, V);
}

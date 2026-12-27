// 白鹽灘: the training ground. A flat salt pan by day: wide road, coloured walls and boards that say how every bend wants to be taken.
import * as THREE from 'three';
import { pathT } from './track.js';
import { fbm, noise2, ridged, smooth, rng } from './util.js';
import { Builder } from './geo.js';
import { patch } from './gfx.js';
import { roadMaterial, ribbon, extrude } from './road.js';
import { place, inst, glowMat, FONT } from './world.js';
import { arrows, gantries } from './pass.js';

const P = pathT, Y = P.y[0], CX = (Math.min(...P.x) + Math.max(...P.x)) / 2, CZ = (Math.min(...P.z) + Math.max(...P.z)) / 2;
export const COL = { gas: '#1fb8ad', brake: '#ff7a1f' };
const bendAt = (s, before = 46, after = 8) => P.bends.find((b) => s > b.s0 - before && s < b.s1 + after);

function salt() { // white crust with the many-sided cracks salt makes when it dries
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff }), { key: 'salt', fPars: `
      vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      float crack(vec2 p){ vec2 c = floor(p), f = fract(p); float a = 9., b = 9.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 r = g + .5 + (h2(c + g) - .5) * .8 - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else b = min(b, d); } return sqrt(b) - sqrt(a); }`,
    color: `float dz = length(vViewPosition), n0 = texture2D(uNoise, vW.xz * .0041).r, n1 = texture2D(uNoise, vW.xz * .037).g, n2 = texture2D(uNoise, vW.xz * .43).r;
      vec3 c = mix(vec3(.43, .40, .36), vec3(.66, .64, .60), smoothstep(.3, .7, n0 * .6 + n1 * .4)) * (.86 + .28 * n2);
      if (vW.y < ${(Y + 3).toFixed(1)} && dz < 260.) { float k = crack(vW.xz * .22); c = mix(c, vec3(.80, .79, .76), (1. - smoothstep(.02, .02 + .10 + dz * .0016, k)) * smoothstep(260., 90., dz) * .75); }
      c = mix(c, vec3(.20, .16, .14) * (.7 + .6 * n1), smoothstep(${(Y + 6).toFixed(1)}, ${(Y + 60).toFixed(1)}, vW.y)); diffuseColor.rgb = c;`,
    surf: 'roughnessFactor = .92; metalnessFactor = 0.;' });
}

function ground(g) { // a wide disc that rises into bare hills at its rim
  const A = 72, B = [0, 500, 1000, 1500, 2000, 2500, 2900, 3150, 3350, 3550, 3750, 4000, 4300, 4750], p = [], ix = []; B.forEach((r, j) => { for (let i = 0; i <= A; i++) { const a = (i / A) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.86, h = smooth(3050, 4100, r) * (30 + 330 * ridged(x * 0.0011 + 3, z * 0.0011, 4)) + smooth(2900, 3450, r) * 14 * fbm(x * 0.004, z * 0.004, 2); p.push(CX + x, Y - 0.5 + h, CZ + z); if (j && i < A) { const v = j * (A + 1) + i, u = v - A - 1; ix.push(u, u + 1, v, u + 1, v + 1, v); } } });
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(ix); q.computeVertexNormals(); const m = new THREE.Mesh(q, salt()); m.receiveShadow = true; m.renderOrder = 4; g.add(m);
}

function walls(g, um) { // low blocks along both sides: white, and in every bend the colour of its technique
  const box = (c, c2) => new Builder().mat('#c9cbc8', 0.7).box(0, 0.12, 0, 4.06, 0.5, 0.42).mat(c, 0.6).box(0, 0.58, 0, 4.06, 0.44, 0.34).mat(c2, 0.6).box(0, 0.86, 0, 4.06, 0.13, 0.3).build();
  const L = { plain: [], gas: [], brake: [], light: [] }; for (const sd of [-1, 1]) { let s = 2; while (s < P.len - 3) { const c = P.at(s, 0, {}), o = c.hw + 0.72, e = P.at(s, sd * o, {}), b = bendAt(s), step = 4 / Math.max(0.4, Math.abs(1 - sd * o * c.k)), n = L[b ? ((s / 8) | 0) % 2 ? b.how : 'light' : 'plain']; n.push([e.x, e.y, e.z, Math.atan2(-c.tz, c.tx)]); s += Math.min(step, 9); } }
  const G = { plain: box('#e9e8e2', '#d4d6d3'), light: box('#f4f3ee', '#f4f3ee'), gas: box(COL.gas, COL.gas), brake: box(COL.brake, COL.brake) }; for (const k in L) { const m = inst(G[k], um, L[k].length, g, { most: 1800 }); L[k].forEach((v, i) => place(m, i, v[0], v[1], v[2], v[3])); }
}

function boards(g, um) { // before every bend: which way it goes and how to take it
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const q = cv.getContext('2d'); q.textBaseline = 'middle';
  [['gas', -1, '油門甩尾', '不用煞車'], ['gas', 1, '油門甩尾', '不用煞車'], ['brake', -1, '煞車甩尾', '先煞車再甩'], ['brake', 1, '煞車甩尾', '先煞車再甩']].forEach(([how, d, a, b], i) => { const y = i * 256; q.fillStyle = how === 'gas' ? '#0b8f86' : '#d9560a'; q.fillRect(0, y, 1024, 256); q.strokeStyle = '#ffffff'; q.lineWidth = 10; q.strokeRect(14, y + 14, 996, 228); q.save(); q.translate(d < 0 ? 150 : 874, y + 128); q.scale(d, 1); q.lineWidth = 34; q.lineCap = 'butt'; q.lineJoin = 'miter'; q.beginPath(); q.moveTo(-62, 84); q.lineTo(-62, 6); q.quadraticCurveTo(-62, -44, -8, -44); q.lineTo(24, -44); q.stroke(); q.fillStyle = '#ffffff'; q.beginPath(); q.moveTo(14, -96); q.lineTo(88, -44); q.lineTo(14, 8); q.fill(); q.restore(); q.fillStyle = '#ffffff'; q.textAlign = 'center'; const x = d < 0 ? 632 : 392; q.font = `900 136px ${FONT}`; q.fillText(a, x, y + 98, 660); q.font = `700 62px ${FONT}`; q.fillText(b, x, y + 200, 640); });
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
  for (let i = 0; i < P.n - 1; i += 60) { const q = ribbon(P, i, Math.min(i + 60, P.n - 1), (s, hw) => -hw - 0.35, (s, hw) => hw + 0.35), r = q.attributes.aR.array, z = new Float32Array(r.length / 3); for (let v = 0; v < z.length; v++) { const s = r[v * 3 + 1], b = P.bends.find((w) => s > w.s0 - 64 && s < w.s0 + 2); if (b) z[v] = (b.how === 'gas' ? 1 : -1) * smooth(b.s0 - 62, b.s0 - 56, s) * smooth(b.s0, b.s0 - 5, s) * (P.bends.some((w) => w !== b && s > w.s0 && s < w.s1 + 3) ? 0 : 1); } q.setAttribute('aZ', new THREE.BufferAttribute(z, 1)); const m = new THREE.Mesh(q, road); m.receiveShadow = true; g.add(m); }
  walls(g, um); boards(g, um); heaps(g, um); arrows(g, P, () => false, 1.6, (s) => (s > P.cuts[1] ? 1 / 190 : 1 / 72)); // the third part has no boards: arrows in every bend, as on any road
  gantries(g, um, P, [['白鹽灘', '第一段　油門甩尾', '#7ff3e4'], ['第二段　煞車甩尾', '六個髮夾，由寬到窄', '#ffb067'], ['第三段　實戰', '正常賽道，自己判斷', '#f1f5ef'], ['終點', '訓練完成', '#f1f5ef']]);
  return { g };
}

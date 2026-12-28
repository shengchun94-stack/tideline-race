// 再睡五分鐘, first part: a bed as long as a street, a test nobody studied for, and a piano that has to be driven.
import * as THREE from 'three';
import { pathN } from './track.js';
import { rng, clamp, smooth } from './util.js';
import { THINGS, PIANO } from './dream.js';
import { Kit, HUE, frame, mtx } from './napkit.js';
import { sheet, span, dreamRoad } from './naproad.js';
import { inst, place } from './world.js';

const P = pathN, R = rng(31), TAU = Math.PI * 2;
export function headboard(k, wide = 37) { // planks with a gold rail, two posts; it stands across the road at x = 0 and the sleeper would look along +x
  for (let i = 0; i < 12; i++) { const z = -wide + ((i + 0.5) * wide * 2) / 12, h = 17 + 9 * Math.cos((z / wide) * 1.45); k.mat(i & 1 ? '#8a5a38' : '#7b4e30', 0.45).puff(0, h / 2 - 12, z, 1.5, h / 2 + 12, wide / 12 - 0.05, 0.22, 16, 8); }
  const L = []; for (let i = 0; i <= 28; i++) { const z = -wide - 0.5 + (i / 28) * (wide * 2 + 1); L.push([0, 17.6 + 9 * Math.cos((z / wide) * 1.45), z]); } k.mat('#e0b05c', 0.28, 0.7).tube(L, 0.95, 10);
  for (const s of [-1, 1]) k.mat('#7b4e30', 0.45).cyl(0, -40, s * (wide + 1.6), 1.9, 1.7, 62, 14).mat('#e0b05c', 0.25, 0.8).orb(0, 24.4, s * (wide + 1.6), 2.9, 18);
}
export function blanket(g, s0, s1, front) { // the quilt hangs over both sides of the bed, and over its end
  const at = (s, l, o) => { const w = Math.sign(l), a = Math.abs(l), over = Math.max(0, a - 32), end = front ? clamp((s - front) / 10) : 0; P.at(s, w * (Math.min(a, 32) + 5 * Math.sin(Math.min(1, over / 9) * 1.57)), o); let y = over > 0 ? 6 * (1 - Math.cos(Math.min(1, over / 9) * 1.57)) + Math.max(0, over - 9) : 0; const fold = Math.max(0, over - 4) * 0.12; o.x += o.tx * Math.sin(s * 0.5) * fold; o.z += o.tz * Math.sin(s * 0.5) * fold; const f = P.at(s, 0, {}); o.x += f.rx * w * Math.sin(s * 0.41 + 1) * fold * 1.3; o.z += f.rz * w * Math.sin(s * 0.41 + 1) * fold * 1.3; if (end > 0 && a > 10.6) y = Math.max(y, 16 * end * end * smooth(10.4, 12.5, a)); o.y += 0.08 + 0.35 * Math.sin(s * 0.13 + l * 0.2) * smooth(11, 16, a) - y; o.lat = l; return o; };
  for (const w of [-1, 1]) { const L = [9.3, 11, 14, 18, 23, 28, 32, 34.5, 37, 39, 41, 44, 47, 50].map((q) => q * w); if (w < 0) L.reverse(); const m = new THREE.Mesh(sheet(span(s0, s1, 4), L, at, 'quilt'), dreamRoad()); m.receiveShadow = true; g.add(m); }
}
function bed(g, um, S) {
  const k = new Kit(frame(100)); k.F.multiply(mtx(0, 0, 0, 0, 0, -0.0145)); blanket(g, 2, 206, 196);
  k.to().mat('#efe6da', 0.9).puff(4, -10.4, 0, 101, 8.6, 33.5, 0.18, 36, 10); k.to(-97, 0.5, 0); headboard(k); for (const x of [-90, 96]) for (const z of [-28, 28]) k.to(x, -22, z).mat('#7b4e30', 0.45).cyl(0, -50, 0, 2.4, 3.4, 50, 12);
  k.to(-88, 9.6, -19, 0, 0, 1.12).mat('#f6efe6', 0.9).cushion(9.5, 14.5, 3.6, 12); k.to(-87, 9.2, 20, 0.1, 0, 1.05).mat('#e8b6c1', 0.9).cushion(9.5, 14.5, 3.6, 12);
  // a bear with a sleep mask, too big to be anybody's
  k.to(-38, 0, 24, 0.55); k.mat('#b98552', 0.95).orb(0, 5.2, 0, [4.8, 5.4, 4.9], 18).orb(0.6, 12.4, 0, [3.9, 3.7, 4.1], 18); for (const z of [-1, 1]) k.mat('#b98552', 0.95).orb(0.2, 15.6, z * 3.1, 1.5, 12).orb(4.6, 1.7, z * 3.7, [4.0, 1.7, 1.75], 12, z * 0.3).orb(2.0, 6.8, z * 5.0, [3.5, 1.35, 1.4], 12, -z * 0.2, 0, -0.75).mat('#e9cda2', 0.95).orb(7.9 + z * 0, 1.8, z * 4.75, [0.7, 1.3, 1.3], 10).orb(0.9, 15.6, z * 3.1, [1.1, 1.0, 1.0], 10); k.mat('#e9cda2', 0.95).orb(3.6, 11.5, 0, [1.7, 1.35, 1.6], 12).orb(3.0, 5.0, 0, [2.9, 3.6, 3.3], 14).mat(HUE.face, 0.4).orb(5.2, 12.0, 0, [0.45, 0.42, 0.62], 10); k.mat('#7a5fc0', 0.7).orb(2.0, 13.5, 0, [2.7, 1.05, 3.6], 16).ring(0, 0);
  k.mat('#f4e4b0', 0.6); for (const z of [-1, 1]) { const L = []; for (let i = 0; i <= 8; i++) { const a = Math.PI + (i / 8) * Math.PI; L.push([4.62 - Math.abs(Math.cos(a)) * 0.25, 13.6 + Math.sin(a) * 0.5, z * 1.6 + Math.cos(a) * 0.9]); } k.tube(L, 0.13, 6); }
  // the bedside table: a lamp, and somebody's teeth in a glass
  k.to(-52, -3, -64); k.mat('#8a5a38', 0.45).puff(0, -1.5, 0, 17, 1.6, 17, 0.2, 24, 8).puff(0, -26, 0, 14.5, 23, 14.5, 0.12, 20, 8).mat('#6f452a', 0.5).puff(14.6, -12, 0, 0.6, 7.5, 12, 0.2, 16, 8).mat('#e0b05c', 0.3, 0.8).orb(15.6, -11, 0, 1.3, 12);
  k.mat('#6ea9c9', 0.18).to(-5, -3, -66).lathe([[0.01, 0], [6.4, 0], [6.4, 1.2], [2.0, 2.4], [1.6, 6], [3.6, 10], [4.2, 13], [2.6, 17], [1.0, 19], [0.9, 24]], 20); k.to(-5, -3, -66).mat('#ffcf8f', 0.8, 0, 5.2, 1).lathe([[13.5, 20], [12.6, 23], [10.6, 30], [8.8, 37]], 28).mat('#fff1cf', 0.8, 0, 9, 1).lathe([[8.8, 37.02], [0.01, 37.02]], 28).lathe([[0.01, 20.02], [13.4, 20.02]], 28);
  k.to(8, -3, -58); k.mat('#a9cfe0', 0.08).lathe([[0.01, 0], [4.6, 0], [5.2, 12.5], [4.8, 12.5], [4.7, 9.6], [0.01, 9.6]], 22); k.to(8, 7.4, -58, 0.7); teeth(k, 3.3);
  g.add(k.mesh(um)); S.at('dream', frame(236, 15, 0).multiply(mtx(0, 6.6, 0, -Math.PI / 2 - 0.25)), 9, 4.5);
}
export function teeth(k, r) { // two rows of them on pink gums, half open
  for (const h of [-1, 1]) { const L = []; for (let i = 0; i <= 16; i++) { const a = -1.75 + (i / 16) * 3.5; L.push([Math.cos(a) * r, h * r * 0.36, Math.sin(a) * r * 0.8]); } k.mat('#e07f8d', 0.3).tube(L, r * 0.17, 8); k.mat('#fbf6ea', 0.2); for (let i = 0; i < 13; i++) { const a = -1.62 + (i / 12) * 3.24; k.orb(Math.cos(a) * r * 1.02, h * r * 0.17, Math.sin(a) * r * 0.82, [r * 0.1, r * 0.19, r * 0.105], 8, -a); } }
}

function exam(g, um, S) {
  const k = new Kit(), pencil = (len, hue) => { k.mat('#d3596b', 0.7).cyl(0, 0, 0, 0.95, 0.95, 1.1, 12).mat('#c9ced6', 0.25, 0.8).cyl(0, 1.1, 0, 1.0, 1.0, 1.2, 12).mat(hue, 0.4).tube([[0, 2.3, 0], [0, len - 3, 0]], 0.95, 6).mat('#ecd0a6', 0.8).tube([[0, len - 3, 0], [0, len - 0.7, 0]], (t) => 0.95 * (1 - t) + 0.24 * t, 6).mat('#24262c', 0.4).tube([[0, len - 0.7, 0], [0, len, 0]], (t) => 0.24 * (1 - t) + 0.01, 6); };
  for (const w of THINGS) if (w.kind === 'exam') { const F = frame(w.s); for (const z of [-1, 1]) { k.F = F; k.to(0.6, -3, z * (w.hw + 2.7), 0, z * 0.02); pencil(22, ['#f0b429', '#3f7fc4', '#54a86a'][w.q]); } k.to(0.6, 12.6, 0).mat('#8a5a38', 0.5).puff(0, 0, 0, 0.32, 2.75, w.hw + 2.2, 0.12, 16, 8); S.at('q' + w.q, F.clone().multiply(mtx(0.2, 12.6, 0, -Math.PI / 2)), w.hw * 2 + 3.4, 5.0); }
  // rubbers, rulers and dropped pencils on the cloud, and a wall of desks where the class should sit
  const s0 = 1090, s1 = 1480; for (let s = s0; s < s1; s += 26) for (const z of [-1, 1]) { const q = R(), F = frame(s + R() * 14, z * (24 + q * 34), -4 - R() * 8, R() * 6); k.F = F; k.to(0, 0, 0, 0, (R() - 0.5) * 0.4, (R() - 0.5) * 0.4); if (q < 0.4) k.mat('#f2efe8', 0.8).puff(0, 0, 0, 5, 1.6, 2.6, 0.2, 18, 8).mat(['#3f7fc4', '#d9707c'][R() * 2 | 0], 0.6).puff(-1.3, 0, 0, 3.8, 1.7, 2.7, 0.12, 18, 8); else if (q < 0.7) { k.sub(mtx(0, 0, 0, 0, 0, 1.5), () => pencil(17, ['#f0b429', '#3f7fc4', '#54a86a', '#d3596b'][R() * 4 | 0])); } else k.mat('#e9c56a', 0.35).puff(0, 0, 0, 10, 0.25, 1.5, 0.1, 12, 6); }
  g.add(k.mesh(um)); S.at('exam', frame(1507, 0).multiply(mtx(118, 9, -8, -Math.PI / 2 + 0.05)), 26, 13);
}

function piano(g, um, S) { // the keys are the road itself; here are the black ones, the case and an audience of traffic cones
  const s0 = PIANO.s, n = PIANO.keys, L = PIANO.len / n, k = new Kit(), F = frame(s0 + 2); F.multiply(mtx(-2, 0, 0)); k.F = F; const X = PIANO.len, w = P.hw[Math.round(s0 / 2) + 9];
  k.to().mat('#121017', 0.10).box(X / 2, 7, w + 21, X + 24, 26, 5).mat('#1a1720', 0.12).box(X / 2, 20.4, w + 19, X + 24, 1.2, 10).box(X / 2, -3.4, 4, X + 24, 3, w * 2 + 34).mat('#a3182c', 0.95).box(X / 2, -0.35, w + 18.1, X, 0.9, 0.8); for (const x of [-7, X + 7]) k.mat('#121017', 0.10).puff(x, 2.0, w + 9, 5.4, 6.0, 10.5, 0.2, 20, 8);
  const keys = new Kit(); keys.mat('#e9e4d6', 0.12); for (let i = 0; i < 1; i++) keys.box(X / 2, -0.55, w + 9.4, X, 1, 17.0); keys.mat('#17151c', 0.4); for (let i = 1; i < n; i++) keys.box(i * L, 0.05, w + 9.4, 0.22, 0.16, 17); g.add(new THREE.Mesh(keys.build().applyMatrix4(F), um));
  const bk = new Kit().mat('#15131a', 0.09).puff(0, 0.9, 0, 2.5, 1.5, 5.4, 0.16, 16, 8), at = []; for (let i = 1; i < n; i++) if (![0, 3].includes(i % 7)) at.push(i); const m = inst(bk.build(), um, at.length, g, { most: 9000 }), yaw = Math.atan2(-F.elements[2], F.elements[0]); at.forEach((i, j) => { const v = new THREE.Vector3(i * L, 0.4, w + 12.4).applyMatrix4(F); place(m, j, v.x, v.y, v.z, yaw); });
  S.at('piano', F.clone().multiply(mtx(X * 0.36, 12, w + 18.3, Math.PI)), 26, 13); S.at('piano', F.clone().multiply(mtx(X * 0.8, 12, w + 18.3, Math.PI)), 26, 13);
  k.to(); for (const x of [X * 0.18, X * 0.55, X * 0.92]) { // candles for the mood
    k.to(x, 21, w + 19).mat('#e0b05c', 0.25, 0.9).lathe([[0.01, 0], [2.6, 0], [2.4, 0.7], [0.6, 1.2], [0.5, 6], [1.4, 7]], 14); for (const z of [-3.4, 0, 3.4]) k.tube([[0, 4.5, 0], [0, 4.2, z * 0.6], [0, 6.6, z]], 0.3, 6).mat('#f7efe0', 0.6).cyl(0, 6.6, z, 0.7, 0.7, 4, 10).mat('#ffb45a', 0.6, 0, 14, 1).orb(0, 11.6, z, [0.45, 1.1, 0.45], 8).mat('#e0b05c', 0.25, 0.9); }
  g.add(k.mesh(um)); return { cones: Array.from({ length: 34 }, (_, i) => F.clone().multiply(mtx(X * 0.1 + (i >> 1) * 25 + (i & 1) * 9, -1.4 + (i & 1) * 2.2, -w - 6.5 - (i & 1) * 6))), stand: (() => { const b = new Kit(F); b.to().mat('#6a2c3c', 0.9).box(X / 2, -2.4, -w - 6.4, X, 2, 5).box(X / 2, -0.2, -w - 12.6, X, 2, 6); const q = b.mesh(um); g.add(q); return q; })() };
}
export function buildBedroom(g, um, S) { bed(g, um, S); exam(g, um, S); return piano(g, um, S); }

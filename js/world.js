// Static set dressing: tide gate, sea wall, city, tunnel, lighthouse, coast and signs.
import * as THREE from 'three';
import { pathA, pathB, Z, STEP } from './track.js';
import { U, COMMON } from './gfx.js';
import { Builder, uber } from './geo.js';
import { groundAt } from './terrain.js';
import { rng, clamp, lerp, smooth, fbm } from './util.js';
import { buildCity } from './city.js';
import { still } from './cull.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), VP = new THREE.Vector3(), VS = new THREE.Vector3();
export function place(m, i, x, y, z, ry = 0, s = 1, rx = 0, rz = 0) { E.set(rx, ry, rz, 'YXZ'); Q.setFromEuler(E); VP.set(x, y, z); typeof s === 'number' ? VS.set(s, s, s) : VS.set(...s); m.setMatrixAt(i, M4.compose(VP, Q, VS)); }
export function inst(geo, mat, n, scene, { cast = false, ...cut } = {}) { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return still(m, cut); }
export const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';

// ---- message boards: one live canvas shared by every gantry ----
export class Board {
  constructor() { this.cv = document.createElement('canvas'); this.cv.width = 1024; this.cv.height = 192; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.set('潮港環線', '第一圈 暴風警報', '#7ff3e4'); }
  set(big, small, color = '#7ff3e4', arrow = '') {
    const g = this.cv.getContext('2d'); g.fillStyle = '#020506'; g.fillRect(0, 0, 1024, 192); g.fillStyle = color; g.textBaseline = 'middle';
    g.font = `900 104px ${FONT}`; const t = arrow ? `${big} ${arrow}` : big; g.textAlign = 'center'; g.fillText(t, 512, 74, 980); g.font = `700 44px ${FONT}`; g.globalAlpha = 0.85; g.fillText(small, 512, 158, 960); g.globalAlpha = 1;
    g.fillStyle = 'rgba(0,0,0,.42)'; for (let i = 0; i < 1024; i += 5) g.fillRect(i, 0, 1.6, 192); for (let i = 0; i < 192; i += 5) g.fillRect(0, i, 1024, 1.6); this.tex.needsUpdate = true;
  }
}
export function glowMat(tex, gain = 3, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: tex }, gain: { value: gain } }, toneMapped: false, side: THREE.DoubleSide, ...extra,
    vertexShader: '#include <common>\nvarying vec2 vUv; varying vec3 vP; attribute vec4 aUv; varying float vI; void main(){ vUv = uv; vI = 0.;\n#ifdef USE_INSTANCING\n vUv = aUv.xy + uv * aUv.zw; vI = float(gl_InstanceID); vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.);\n#else\n vec4 p = modelMatrix * vec4(position, 1.);\n#endif\n vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float uTime, uPower; uniform sampler2D map; uniform float gain; varying vec2 vUv; varying vec3 vP; varying float vI; void main(){ vec4 c = texture2D(map, vUv); float fl = step(.04, fract(sin(floor(uTime * 9.) + vI * 7.7) * 43.7)); fl = mix(step(.6, fract(vI * .37 + floor(uTime * 5.) * .31)) * .8, fl, step(.8, uPower)); gl_FragColor = vec4(c.rgb * c.rgb * gain * (gl_FrontFacing ? fl : .02), 1.); }` });
}

function gateAndWall(scene, um) {
  const b = new Builder(), y = 33.4, C = '#6a7378', D = '#30393e';
  for (const s of [-1, 1]) {
    const z = s * 23;
    b.mat(C, 0.7).box(3, y + 20, z, 22, 110, 15); b.mat(D, 0.6, 0.2).box(3, y + 78, z, 25, 7, 18); b.mat(C, 0.7).box(3, y + 88, z, 15, 14, 11, 0.8);
    b.mat(D, 0.6, 0.2).box(-9.2, y + 24, z, 2.6, 96, 5); b.mat('#fff', 0.4, 0, 6, 3); b.S = 0; b.box(-10.7, y + 30, z - s * 4.6, 0.5, 78, 0.6); b.box(-10.7, y + 30, z + s * 4.6, 0.5, 78, 0.6);
    b.mat('#fff', 0.7, 0, 0, 8).box(-8.3, y + 3.5, z - s * 5.6, 1.4, 7, 4.2); b.S = s * 2; b.mat('#ff2a14', 0.4, 0, 22, 2).box(-9.4, y + 74, z, 2, 2, 4).box(3, y + 96.5, z, 2, 2.4, 2);
    for (let q = 0; q < 6; q++) b.mat('#ffd9a0', 0.4, 0, 9, 1).box(-8.6, y + 10 + q * 11, z, 0.8, 0.5, 9);
  }
  b.mat(D, 0.55, 0.3).box(3, y + 80, 0, 13, 9, 34); b.mat(C, 0.7).box(3, y + 87, 0, 9, 5, 34); // machine bridge
  for (let q = -14; q <= 14; q += 4) b.mat('#ffe2b0', 0.4, 0, 16, 1).box(-4.2, y + 75.2, q, 1.4, 0.5, 2.2);
  // sea wall
  const wall = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 22), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    b.mat(C, 0.78).beam([x0, y - 16, z0], [x1, y - 16, z1], 9, 78); b.mat(D, 0.6).beam([x0, y + 24, z0], [x1, y + 24, z1], 12, 3); b.mat('#fff', 0.4, 0, 5, 3); b.beam([x0 - dz * -6.2, y + 23, z0 + dx * -6.2], [x1 - dz * -6.2, y + 23, z1 + dx * -6.2], 0.3, 0.5);
    for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(x0, x1, t), z = lerp(z0, z1, t); b.mat(C, 0.78).at(x + dz * 5, y - 18, z - dx * 5, Math.atan2(-dz, dx)).box(0, 0, 0, 5, 80, 10, 1, 0.55).xf(null); b.S = i; b.mat('#ffb765', 0.4, 0, 12, 1).box(x + dz * 5.5, y + 19, z - dx * 5.5, 1.2, 0.8, 1.2); } };
  wall(6, -30, 6, -118); wall(6, -118, 52, -150); wall(52, -150, 330, -168); wall(330, -168, 640, -150); wall(6, 338, 6, 30);
  scene.add(b.mesh(um, { cast: true }));
  // moving slab
  const g = new Builder(); g.mat('#4a565c', 0.5, 0.45).box(0, 24, 0, 4.4, 48, 31);
  for (let k = 0; k < 7; k++) g.mat('#39444a', 0.5, 0.5).box(-2.7, 4 + k * 7, 0, 1.3, 1.5, 31); for (let k = -3; k <= 3; k++) g.box(-2.7, 24, k * 4.8, 1, 47, 0.9);
  g.mat('#fff', 0.7, 0, 0, 8).box(-2.9, 1.4, 0, 1.7, 2.8, 31.2); g.mat('#ff2a14', 0.4, 0, 18, 2); for (let k = -3; k <= 3; k++) { g.S = k; g.box(-3.9, 3.8, k * 4.6, 0.7, 0.7, 1.6); }
  const slab = g.mesh(um, { cast: true }); slab.position.set(3, y + 34, 0); scene.add(slab);
  return { slab, open: y + 34, shut: 34 };
}

function tunnel(scene, um) {
  const b = new Builder(), s0 = Z.tunnel0 - 8, s1 = Z.tunnel1 + 8, w = 11.2;
  const arch = []; arch.push([-w, 0], [-w, 1.6], [-w, 3.4]); for (let k = 0; k <= 12; k++) { const a = Math.PI * (1 - k / 12); arch.push([Math.cos(a) * w, 4.1 + Math.sin(a) * 4.7]); } arch.push([w, 3.4], [w, 1.6], [w, 0]);
  const ring = (s, k = 1, dy = 0) => { const c = pathA.at(s, 0, {}); return arch.map(([x, y]) => [c.x + c.rx * x * k, c.y + y * k + dy - 0.1, c.z + c.rz * x * k]); };
  const n = Math.round((s1 - s0) / 6), rs = []; for (let i = 0; i <= n; i++) rs.push(ring(s0 + ((s1 - s0) * i) / n));
  b.mat('#555d60', 0.55); b.loft(rs, { closed: false, flip: true, Sfn: (i) => s0 + i * 6 });
  for (let s = s0 + 6; s < s1; s += 12) { b.mat('#3b4346', 0.7); b.loft([ring(s, 0.985), ring(s + 0.02, 0.955), ring(s + 0.9, 0.955), ring(s + 0.92, 0.985)], { closed: false, flip: true });
    for (const l of [-4.4, 4.4]) { const a = pathA.at(s + 2.4, l, {}), c = pathA.at(s + 9.6, l, {}); b.S = s; b.mat('#ffd9a2', 0.4, 0, 20, 1).beam([a.x, a.y + 7.72, a.z], [c.x, c.y + 7.72, c.z], 0.55, 0.18); b.mat('#22282b', 0.5, 0.5).beam([a.x, a.y + 7.95, a.z], [c.x, c.y + 7.95, c.z], 0.9, 0.24); }
  }
  for (const l of [-1, 1]) for (let s = s0; s < s1; s += 24) { const e = Math.min(s + 24, s1), a = pathA.at(s, l * (w - 0.12), {}), c = pathA.at(e, l * (w - 0.12), {}); b.S = s; b.mat('#fff', 0.4, 0, 5, 3); b.beam([a.x, a.y + 1.15, a.z], [c.x, c.y + 1.15, c.z], 0.1, 0.16); b.mat('#8d989b', 0.35).beam([a.x, a.y + 0.45, a.z], [c.x, c.y + 0.45, c.z], 0.3, 0.9); }
  // portals
  for (const [s, dir] of [[s0, -1], [s1, 1]]) { const c = pathA.at(s, 0, {}), put = (x, y, o) => [c.x + c.rx * x + c.tx * o * dir, c.y + y, c.z + c.rz * x + c.tz * o * dir];
    const inner = arch.map(([x, y]) => put(x * 0.985, y - 0.1, 0.6)), outer = arch.map(([x, y]) => put(Math.abs(x) >= w - 0.1 ? Math.sign(x) * 19 : clamp(x * 1.7, -19, 19), Math.abs(x) >= w - 0.1 ? y : lerp(y, 17, 1), 0.6)); outer[3] = put(-19, 17, 0.6); outer[15] = put(19, 17, 0.6);
    b.mat('#596367', 0.75).loft([inner, outer], { closed: false, flip: dir > 0 });
    b.beam(put(-19, 17.8, -1.5), put(19, 17.8, -1.5), 6, 2.2); for (const q of [-1, 1]) b.beam(put(q * 20, -5, -1.5), put(q * 20, 18.6, -1.5), 6, 3);
    b.mat('#ffb060', 0.4, 0, 14, 1); for (const q of [-14, -7, 0, 7, 14]) b.beam(put(q - 1, 12.2, 1), put(q + 1, 12.2, 1), 0.6, 0.4);
  }
  scene.add(b.mesh(um));
  const box = (s, d) => { const c = pathA.at(s, 0, {}), t = new THREE.Vector3(c.tx, c.ty, c.tz).normalize(), r = new THREE.Vector3(c.rx, 0, c.rz).normalize(), u = new THREE.Vector3().crossVectors(r, t); return new THREE.Matrix4().makeBasis(t, u, r).setPosition(c.x, c.y + 3.6, c.z).invert(); };
  U.uCut0.value.copy(box(Z.tunnel0 + 24)); U.uCut1.value.copy(box(Z.tunnel1 - 24)); U.uCutSize.value.set(32, 6, w + 0.1);
}

function lighthouse(scene, um) {
  const x = -1338, z = 98, y = groundAt(x, z) - 1, g = new THREE.Group(); g.position.set(x, y, z);
  const b = new Builder(); b.mat('#d9ddd8', 0.6); const pr = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pr.push([6.6 - 3.3 * Math.pow(t, 0.7), t * 50]); }
  b.lathe(pr, 28); b.mat('#c8371d', 0.55); for (const t of [0.2, 0.52, 0.84]) { const r = (q) => 6.68 - 3.3 * Math.pow(q, 0.7); b.lathe([[r(t), t * 50], [r(t + 0.06), (t + 0.06) * 50], [r(t + 0.12), (t + 0.12) * 50]], 28); }
  b.mat('#2b3337', 0.5, 0.5).lathe([[3.3, 49.6], [5.2, 50.6], [5.2, 51.4], [0, 51.4]], 28); b.lathe([[5.1, 52.6], [5.2, 52.7], [5.1, 52.8]], 28); for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283; b.beam([Math.cos(a) * 5.1, 51.4, Math.sin(a) * 5.1], [Math.cos(a) * 5.1, 52.7, Math.sin(a) * 5.1], 0.1); }
  b.mat('#fff2cf', 0.3, 0, 26, 1).lathe([[2.5, 51.4], [2.5, 55.4]], 20); b.mat('#c8371d', 0.45, 0.2).lathe([[3.4, 55.3], [3.1, 56.4], [1.2, 58.2], [0.3, 58.8], [0.2, 61.5], [0, 61.5]], 24);
  b.mat('#5b6266', 0.85, 0, 0, 5).cyl(0, -7, 0, 12, 9.5, 8, 18); b.mat('#cfd4cf', 0.7).box(12, 2, 6, 10, 6, 8); b.mat('#c8371d', 0.6).box(12, 5.8, 6, 11, 1.8, 9, 0.5, 0.4); b.mat('#ffcf8a', 0.4, 0, 5, 1).box(12, 2.6, 1.9, 5, 1.6, 0.2);
  g.add(b.mesh(um, { cast: true }));
  const cg = new THREE.CylinderGeometry(1.6, 34, 620, 24, 1, true); cg.rotateZ(Math.PI / 2); cg.translate(-310, 0, 0); cg.rotateY(Math.PI);
  const beam = new THREE.Mesh(cg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: 'varying float vX; varying vec3 vN, vV; void main(){ vX = position.x / 620.; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float uBeam; varying float vX; varying vec3 vN, vV; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); float a = pow(clamp(1. - vX, 0., 1.), 2.2) * e * uBeam; gl_FragColor = vec4(vec3(1., .92, .72) * a * .34, a * .2); }' }));
  beam.position.y = 53.4; beam.frustumCulled = false; g.add(beam); scene.add(g);
  U.uBeamPos.value.set(x, y + 53.4, z);
  return { group: g, beam };
}

function ferris(scene, um) {
  const b = new Builder(), r = 33, rot = new THREE.Group();
  for (const o of [-1.8, 1.8]) { const p = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.28319; p.push([Math.cos(a) * r, Math.sin(a) * r, o]); } b.mat('#c9d2d2', 0.4, 0.5).tube(p, 0.28, 6, false); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.28319; b.beam([0, 0, o], [Math.cos(a) * r, Math.sin(a) * r, o], 0.14); } }
  for (let i = 0; i < 72; i++) { const a = (i / 72) * 6.28319; b.S = i * 9; b.mat(i % 3 ? '#ff7a45' : '#8ffbea', 0.4, 0, 9, 1).box(Math.cos(a) * (r + 0.6), Math.sin(a) * (r + 0.6), 0, 0.7, 0.7, 4.2); }
  rot.add(b.mesh(um)); const n = 24, cab = new Builder().mat('#c94a2c', 0.4, 0.2).box(0, -1.5, 0, 2.2, 2.4, 2.2).mat('#ffdca0', 0.4, 0, 2.6, 1).box(0, -1.3, 0, 2.26, 1, 2.26).build(), cabs = new THREE.InstancedMesh(cab, um, n); cabs.frustumCulled = false;
  const y = groundAt(262, -86) + 38, st = new Builder(); st.mat('#aeb8ba', 0.5, 0.4); for (const o of [-4.5, 4.5]) for (const q of [-15, 15]) st.beam([262 + q, y - 40, -86 + o], [262, y, -86 + o * 0.6], 1.1); scene.add(st.mesh(um));
  rot.position.set(262, y, -86); scene.add(rot, cabs);
  return (t) => { rot.rotation.z = t * 0.05; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28319 + t * 0.05; place(cabs, i, 262 + Math.cos(a) * r, y + Math.sin(a) * r, -86); } cabs.instanceMatrix.needsUpdate = true; };
}

function furniture(scene, um, board) {
  const R = rng(99);
  // lamps
  const L = []; for (let k = 0; k * 34 < 1010; k++) L.push(k * 34); for (let s = Math.ceil(1010 / 46) * 46; s < pathA.len; s += 46) { if (s > Z.tunnel0 - 14 && s < Z.tunnel1 + 14) continue; if (s > Z.bridge0 - 2 && s < Z.bridge1 + 2) continue; if (s > Z.fork && s < Z.bridge0) continue; L.push(s); }
  const lg = new Builder(); lg.mat('#2e373b', 0.45, 0.7).tube([[0, -1, 0], [0, 4, 0], [0, 7.6, 0], [0, 8.7, -0.5], [0, 9, -1.4], [0, 9.05, -2.9]], (t) => 0.13 - t * 0.06, 6); lg.box(0, 9.05, -3.2, 0.42, 0.16, 1.5); lg.mat('#ffc88a', 0.4, 0, 34, 1).box(0, 8.94, -3.2, 0.34, 0.08, 1.3);
  const lm = inst(lg.build(), um, L.length * 2, scene, { most: 2400 }); L.forEach((s, i) => { for (const q of [0, 1]) { const sd = q ? 1 : -1, c = pathA.at(s, 0, {}), o = c.hw + 1.15; const mm = q && ((s > Z.fork && s < Z.fork + 90) || (s > Z.merge - 90 && s < Z.merge + 12)); place(lm, i * 2 + q, c.x + c.rx * o * sd, c.y + c.ry * o * sd, c.z + c.rz * o * sd, Math.atan2(-c.tz, c.tx) + (sd > 0 ? 0 : Math.PI), mm ? 0.0001 : 1); } });
  // chevrons outside the bends
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = '#080a0a'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#ff6a3a'; g.lineWidth = 25; g.lineJoin = 'miter'; for (const x of [34, 112, 190]) { g.beginPath(); g.moveTo(x - 16, 14); g.lineTo(x + 28, 64); g.lineTo(x - 16, 114); g.stroke(); }
  const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace; const C = [];
  for (const [p, a, e] of [[pathA, 0, Z.fork], [pathB, Z.bFork + 90, Z.bMerge - 70]]) for (let s = a; s < e; s += 15) { if (p === pathA && s > Z.tunnel0 - 10 && s < Z.tunnel1 + 10) continue; const c = p.at(s + 12, 0, {}); if (Math.abs(c.k) > 1 / 235) { const sd = -Math.sign(c.k), q = p.at(s + 12, sd * (c.hw + 1.7), {}); C.push([q.x, q.y + 2.1, q.z, Math.atan2(-c.tx - c.rx * sd * 0.45, -c.tz - c.rz * sd * 0.45), sd]); } }
  const pg = new THREE.PlaneGeometry(3, 1.5), uv = new Float32Array(C.length * 4), cm = new THREE.InstancedMesh(pg, glowMat(ct, 5), C.length); C.forEach((c, i) => { place(cm, i, c[0], c[1], c[2], c[3]); uv.set(c[4] < 0 ? [0, 0, 1, 1] : [1, 0, -1, 1], i * 4); }); pg.setAttribute('aUv', new THREE.InstancedBufferAttribute(uv, 4)); cm.frustumCulled = false; scene.add(cm);
  // gantries with the shared message board
  const b = new Builder(), GA = [[pathA, 250], [pathA, 1180], [pathA, Z.cliff1 - 20], [pathA, Z.hair1 - 30], [pathB, Z.bWreck1 + 40]], bg = new THREE.PlaneGeometry(1, 1), bm = new THREE.InstancedMesh(bg, glowMat(board.tex, 3.2), GA.length + 1), bu = new Float32Array((GA.length + 1) * 4);
  GA.forEach(([p, s], i) => { const c = p.at(s, 0, {}), pt = (l, h, o = 0) => [c.x + c.rx * l + c.tx * o, c.y + h, c.z + c.rz * l + c.tz * o], w = c.hw + 2.2; b.mat('#333d42', 0.45, 0.6); for (const q of [-1, 1]) for (const o of [-0.6, 0.6]) b.beam(pt(q * w, -2, o), pt(q * w, 9.6, o), 0.34); for (const h of [7.2, 9.6]) for (const o of [-0.6, 0.6]) b.beam(pt(-w, h, o), pt(w, h, o), 0.26); for (let q = -w; q < w; q += 2.2) b.beam(pt(q, 7.2, 0.6), pt(q + 1.1, 9.6, 0.6), 0.14); b.beam(pt(-7.9, 8.5, -0.75), pt(7.9, 8.5, -0.75), 0.2, 3.1); place(bm, i, ...pt(0, 8.5, -0.92), Math.atan2(-c.tx, -c.tz), [15.4, 2.9, 1]); bu.set([0, 0, 1, 1], i * 4); });
  place(bm, GA.length, -7.4, 33.4 + 80, 0, -Math.PI / 2, [30, 5.6, 1]); bu.set([0, 0, 1, 1], GA.length * 4); bg.setAttribute('aUv', new THREE.InstancedBufferAttribute(bu, 4)); bm.frustumCulled = false; scene.add(bm);
  // grandstand on the quay
  for (let k = 0; k < 7; k++) b.mat(k % 2 ? '#57636a' : '#4b565c', 0.8).box(-78, 33.2 + k * 0.8, -16.5 - k * 1.7, 92, 1.6 + k * 0.1, 1.8);
  b.mat('#2d3539', 0.5, 0.5).box(-78, 45, -23.5, 96, 0.5, 15); for (let x = -122; x <= -34; x += 11) { b.beam([x, 33, -29], [x, 45, -29], 0.5); b.S = x; b.mat('#ffe6bf', 0.4, 0, 18, 1).box(x + 5, 44.6, -17, 3.4, 0.2, 0.6).mat('#2d3539', 0.5, 0.5); }
  scene.add(b.mesh(um, { cast: true }));
  const people = new Builder().mat('#fff', 0.9).box(0, 0.45, 0, 0.42, 0.9, 0.4, 0.8).mat('#d8b196', 0.9).box(0, 1.1, 0, 0.23, 0.27, 0.24).mat('#241d1a', 0.9).box(-0.03, 1.25, 0, 0.27, 0.12, 0.27).build(), brolly = new Builder().mat('#fff', 0.5).lathe([[0, 1.9], [0.3, 1.84], [0.62, 1.66], [0.66, 1.68], [0.34, 1.9], [0, 1.98]], 8, 'y').mat('#20262a', 0.5).box(0, 1.4, 0, 0.03, 1, 0.03).build(), N = 420, pm = inst(people, um, N, scene, { cut: 700 }), bm2 = inst(brolly, um, 210, scene, { cut: 800 }), col = ['#d9492b', '#1fa99b', '#e8e4d8', '#f0b429', '#2f5d74', '#8c9aa0'];
  for (let i = 0; i < N; i++) { const k = (R() * 7) | 0; const px = -122 + R() * 88, py = 34.0 + k * 0.85, pz = -16.5 - k * 1.7, ry = R() * 0.6 - 0.3, sc = 0.9 + R() * 0.2; place(pm, i, px, py, pz, ry, sc); pm.setColorAt(i, new THREE.Color(col[(R() * 6) | 0])); if (i < 210) { place(bm2, i, px + 0.12, py, pz + 0.1, ry, sc); bm2.setColorAt(i, new THREE.Color(col[(R() * 6) | 0])); } }
  return { crowd: pm };
}

function coast(scene, um) {
  const R = rng(7), leg = (b, d, lo) => b.tube(lo ? [[0, 0, 0], d] : [[0, 0, 0], [d[0] * 0.5, d[1] * 0.5, d[2] * 0.5], d], (t) => 0.62 - t * 0.26, lo ? 4 : 7);
  const tetra = (lo) => { const b = new Builder().mat('#6f777a', 0.8); [[0, 1.7, 0], [1.6, -0.57, 0], [-0.8, -0.57, 1.386], [-0.8, -0.57, -1.386]].forEach((d) => leg(b, d, lo)); return b.build(); };
  const T = []; const line = (p, s0, s1, sd, o0, o1, dens) => { for (let s = s0; s < s1; s += dens) for (let k = 0; k < 2; k++) { const o = lerp(o0, o1, R()), c = p.at(s + R() * dens, 0, {}), x = c.x + c.rx * sd * (c.hw + o), z = c.z + c.rz * sd * (c.hw + o), y = groundAt(x, z); if (y < c.y + 0.5 && y > -9) T.push([x, y + 0.7, z]); } };
  for (const sd of [-1, 1]) line(pathA, Z.causeway0 - 20, Z.causeway1 + 60, sd, 4, 17, 3.2);
  for (let i = 0; i < 260; i++) { const a = R() * 6.283, r = 140 + R() * 34, x = -1338 + Math.cos(a) * r, z = 98 + Math.sin(a) * r, y = groundAt(x, z); if (y > -7 && y < 9) T.push([x, y + 0.6, z]); }
  const tm = inst(tetra(), um, T.length, scene, { far: tetra(true), lod: 190 }); T.forEach((t, i) => place(tm, i, ...t, R() * 6, 0.95 + R() * 0.7, R() * 6, R() * 6));
  // boulders on the bay floor and shore
  const rock = (detail) => { const pa = new THREE.IcosahedronGeometry(1, detail).attributes.position, rb = new Builder().mat('#4b5250', 0.75, 0, 0, 0);
  for (let i = 0; i < pa.count; i += 3) { const v = [0, 1, 2].map((k) => { const x = pa.getX(i + k), y = pa.getY(i + k), z = pa.getZ(i + k), n = 1 + 0.34 * fbm(x * 1.4 + 5, y * 1.4 + z * 1.1, 3); return [x * n, y * n * 0.75, z * n]; }); rb.tri(...v); } return rb.build(); };
  const S = []; for (let i = 0; i < 900; i++) { const x = -1260 + R() * 1240, z = -340 + R() * 860, y = groundAt(x, z); if (y > -8 || y < -40) continue; const p = pathB.project(x, z); if (Math.sqrt(p.dist2) < 17) continue; S.push([x, y, z, 0.6 + Math.pow(R(), 3) * 6]); }
  const sm = inst(rock(2), um, S.length, scene, { deep: true, far: rock(1), lod: 170 }); S.forEach((q, i) => place(sm, i, q[0], q[1] + q[3] * 0.1, q[2], R() * 6, q[3], R(), R()));
}

// One sheet of cut-out leaves: a spruce bough on the left, a palm frond on the right.
function leafSheet() {
  const R = rng(5), c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.lineCap = 'round';
  const stroke = (x0, y0, x1, y1, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const twig = (x, y, a, len, d) => { const n = Math.max(6, len / (d ? 7 : 11) | 0), ca = Math.cos(a), sa = Math.sin(a); stroke(x, y, x + ca * len, y + sa * len, d ? 3.5 : 8, '#33261a'); for (let i = 1; i <= n; i++) { const t = i / n, px = x + ca * len * t, py = y + sa * len * t; if (!d && i < n) for (const s of [-1, 1]) twig(px, py, a + s * (0.95 - t * 0.25), (1 - t) * 168 + 34, 1); else for (const s of [-1, 1]) { const q = a + s * (0.6 + R() * 0.3), l = 15 + R() * 13, k = 0.62 + R() * 0.75; stroke(px, py, px + Math.cos(q) * l, py + Math.sin(q) * l, 3.4, `rgb(${34 * k | 0},${62 * k | 0},${34 * k | 0})`); } } };
  twig(6, 256, 0, 488, 0);
  g.save(); g.beginPath(); g.rect(520, 0, 504, 512); g.clip(); for (let i = 0; i < 64; i++) { const t = i / 63, x = 522 + t * 486, w = 236 * Math.pow(Math.sin(Math.min(1, t * 0.9 + 0.09) * 3.05), 0.6); for (const s of [-1, 1]) { const k = 0.6 + R() * 0.6, dx = 58 + R() * 20, y = 256 + s * w; g.fillStyle = `rgb(${52 * k | 0},${84 * k | 0},${36 * k | 0})`; g.beginPath(); g.moveTo(x - 4, 256); g.quadraticCurveTo(x + dx * 0.35, 256 + s * w * 0.5, x + dx, y); g.quadraticCurveTo(x + dx * 0.6 + 6, 256 + s * w * 0.45, x + 7, 256); g.fill(); } } stroke(520, 256, 1010, 256, 7, '#6a6a38'); g.restore();
  // spread colour under the transparent parts so edges stay green in the distance
  const d = g.getImageData(0, 0, 1024, 512), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { const pine = (i / 4) % 1024 < 512; p[i] = pine ? 26 : 40; p[i + 1] = pine ? 46 : 66; p[i + 2] = pine ? 27 : 28; }
  const t = new THREE.DataTexture(new Uint8Array(p.buffer.slice(0)), 1024, 512, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function trees(scene) {
  const leaf = { value: leafSheet() }, R = rng(31), mat = uber({ key: 'tree', uniforms: { tLeaf: leaf }, mask: 1, '+fPars': 'uniform sampler2D tLeaf; varying float vTn;', '+vPars': 'varying float vTn;', '+vMain': 'vTn = fract(dot(instanceMatrix[3].xz, vec2(.137, .271)));',
    '+vWorld': `{ vec3 o = instanceMatrix[3].xyz; float h = max(position.y, 0.); float g = sin(uTime * 2.1 + o.x * .05 + o.z * .04) * .5 + sin(uTime * 5.3 + o.x) * .22; wp0.xz += vec2(.75, .5) * h * h * .004 * (1.1 + g); if (aMat.w > 11.5) wp0.y += sin(uTime * 7. + o.x + position.x * 2. + position.z * 1.3) * .07 * color.r; }`,
    '+color': `if (kd == 12) { vec2 lv = vColor.rg; vec4 t = texture2D(tLeaf, lv); vec2 px = fwidth(lv) * vec2(1024., 512.); float mip = max(0., log2(max(px.x, px.y))); if (t.a * (1. + mip * .34) < .42) discard; diffuseColor.rgb = t.rgb * vColor.b * mix(vec3(.72, .80, .72), vec3(1.10, 1.06, .80), vTn) * mix(1., smoothstep(-.05, .62, lv.x * 2.), step(lv.x, .5) * .75); }`,
    '+normal': 'if (kd == 12) { normal = normalize(vNormal); }', '+emis': 'if (kd == 12) { vec3 vv = normalize(vW - cameraPosition); totalEmissiveRadiance += diffuseColor.rgb * uSunCol * pow(max(dot(vv, uSunDir), 0.), 4.) * .16; }' }, { side: THREE.DoubleSide });
  const card = (b, P, uv, tint, N) => { b.mt = [0.72, 0, 0, 12]; const q = b.p.length / 3, n = P.length; P.forEach((r, i) => r.forEach((p, k) => { b.col = [uv(i / (n - 1), k / (r.length - 1))[0], uv(i / (n - 1), k / (r.length - 1))[1], tint]; const m = N(p); b.v(p[0], p[1], p[2], ...m); })); const w = P[0].length; for (let i = 0; i < n - 1; i++) for (let k = 0; k < w - 1; k++) { const a = q + i * w + k; b.ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } };
  const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  // spruces: a trunk and whorls of drooping boughs
  const spruce = (seed, lo) => { const Q = rng(seed), b = new Builder().mat('#3a2d22', 0.9).cyl(0, -1, 0, 0.24, 0.05, 10.6, lo ? 3 : 5); let a = Q() * 6; for (let k = 0; k < 11; k++) { const t = k / 10, y = 1.5 + t * 8.1, len = lerp(3.1, 0.55, Math.pow(t, 0.85)), n = k < 6 ? 5 : 4; for (let i = 0; i < n; i++) { a += 6.283 / n + (Q() - 0.5) * 0.5; const ca = Math.cos(a), sa = Math.sin(a), l = len * (0.82 + Q() * 0.36), w = l * 0.47, dr = 0.24 + 0.16 * (1 - t), up = t > 0.75 ? 0.3 : 0; const row = (u) => (lo ? [-1, 1] : [-1, 0, 1]).map((v) => { const r = 0.05 + u * l, h = y + up * u * l - dr * u * u * l - Math.abs(v) * 0.16 * u * l; return [ca * r - sa * w * v, h, sa * r + ca * w * v]; }); card(b, lo ? [row(0), row(1)] : [row(0), row(0.55), row(1)], (u, v) => [u * 0.497, v], 0.75 + 0.5 * t, (p) => unit(p[0], 0.9 + (p[1] - y) * 0.6, p[2])); } a += 0.4; } const tip = (r) => [[-0.34 * Math.cos(r), 9.0, -0.34 * Math.sin(r)], [0.34 * Math.cos(r), 9.0, 0.34 * Math.sin(r)]]; for (const r of [0, 1.6]) card(b, [tip(r), tip(r).map((p) => [p[0] * 0.2, 10.4, p[2] * 0.2])], (u, v) => [u * 0.45 + 0.04, 0.3 + v * 0.4], 1.2, (p) => unit(p[0], 0.8, p[2])); return b.build(); };
  const P = []; for (let s = Z.city1; s < Z.causeway0; s += 1.7) { if (s > Z.tunnel0 - 30 && s < Z.tunnel1 + 30) continue; const c = pathA.at(s, 0, {}), o = c.hw + 7 + Math.pow(R(), 1.7) * 95, x = c.x - c.rx * o, z = c.z - c.rz * o, y = groundAt(x, z); if (Math.sqrt(pathA.project(x, z).dist2) < c.hw + 5.5) continue; const sl = Math.abs(groundAt(x + 4, z) - groundAt(x - 4, z)) + Math.abs(groundAt(x, z + 4) - groundAt(x, z - 4)); if (sl > 15 || y < 12) continue; P.push([x, y - 0.4, z, 0.7 + R() * 0.9]); }
  for (let i = 0; i < 260; i++) { const a = R() * 6.283, r = 16 + R() * 50, x = -1338 + Math.cos(a) * r, z = 98 + Math.sin(a) * r; if (r > 24) P.push([x, groundAt(x, z) - 0.3, z, 0.4 + R() * 0.55]); }
  const kinds = [0, 1].map((h) => [spruce(11 + h * 7), spruce(11 + h * 7, true)]), plant = (to, P, R) => kinds.forEach(([near, far], h) => { const L = P.filter((p, i) => i % 2 === h), pm = inst(near, mat, L.length, to, { cast: true, most: 12000, reflect: 150, far, lod: 260 }); L.forEach((p, i) => place(pm, i, p[0], p[1], p[2], R() * 6, p[3])); }); plant(scene, P, R);
  // palms on the promenade: ringed trunks, feathered fronds
  const palm = (lo) => { const lb = new Builder().mat('#6b5a45', 0.9), K = lo ? 4 : 13, wide = lo ? [-1, 0, 1] : [-1, -0.5, 0, 0.5, 1]; for (let k = 0; k < K; k++) { const t = k / K, t2 = (k + 1) / K, X = (q) => 0.95 * Math.pow(q, 1.9), r = 0.25 - t * 0.11; lb.mat(k % 2 ? '#5f4f3c' : '#77654d', 0.9).tube([[X(t), -0.5 + t * 9.1, 0.2 * t], [X(t2), -0.5 + t2 * 9.1, 0.2 * t2]], (q) => r + 0.025 - q * 0.045, lo ? 4 : 8); }
  for (let k = 0; k < 15; k++) { const a = (k / 15) * 6.283 * 2 + (k % 2) * 0.2, ca = Math.cos(a), sa = Math.sin(a), up = [1.9, 1.1, 0.35][k % 3], L0 = [3.5, 4.1, 3.9][k % 3], fall = [3.0, 3.6, 4.2][k % 3], row = (t) => wide.map((v) => { const r = t * L0 * (1 - 0.12 * t), y = 8.6 + up * t * 1.6 - t * t * fall - Math.abs(v) * (0.28 + 0.38 * t), w = 0.86; return [0.95 + ca * r - sa * w * v, y, 0.2 + sa * r + ca * w * v]; }); card(lb, (lo ? [0, 0.42, 1] : [0, 0.16, 0.34, 0.54, 0.77, 1]).map(row), (u, v) => [0.505 + u * 0.49, v], [1.15, 0.95, 0.75][k % 3], (p) => unit((p[0] - 0.95) * 0.35, 0.9, (p[2] - 0.2) * 0.35)); } return lb.build(); };
  const L = []; for (let s = 20; s < 470; s += 17) for (const sd of [-1, 1]) { const c = pathA.at(s, 0, {}), o = c.hw + 5.2; L.push([c.x + c.rx * o * sd, c.z + c.rz * o * sd]); } for (let s = 560; s < 960; s += 21) for (const sd of [-1, 1]) { const c = pathA.at(s, 0, {}), o = c.hw + 5.4; L.push([c.x + c.rx * o * sd, c.z + c.rz * o * sd]); }
  const lm = inst(palm(), mat, L.length, scene, { cast: true, far: palm(true), lod: 230 }); L.forEach((p, i) => place(lm, i, p[0], groundAt(...p), p[1], R() * 6, 0.85 + R() * 0.35)); return plant;
}
// The storm runs off the cliffs beside the coast road in long white falls.
function falls(scene) {
  const R = rng(63), P = [], K = [], ix = []; for (let s = Z.city1 + 70; s < Z.causeway0 - 40; s += 74 + R() * 60) { if (s > Z.tunnel0 - 60 && s < Z.tunnel1 + 60) continue; const c = pathA.at(s, 0, {}); let o = c.hw + 95 + R() * 60, x = c.x - c.rx * o, z = c.z - c.rz * o; const L = [], w = 0.9 + R() * 1.7; for (let k = 0; k < 90; k++) { const y = groundAt(x, z), gx = groundAt(x + 3, z) - groundAt(x - 3, z), gz = groundAt(x, z + 3) - groundAt(x, z - 3), l = Math.hypot(gx, gz) || 1; L.push([x, y, z, gx / l, gz / l, l / 6]); if (Math.sqrt(pathA.project(x, z).dist2) < c.hw + 6.5) break; x -= (gx / l) * 1.9 * 0.8 + (c.x - x) * -0.004; z -= (gz / l) * 1.9 * 0.8 + (c.z - z) * -0.004; }
    if (L.length < 12) continue; const b0 = P.length / 3; let run = 0; L.forEach((q, i) => { if (i) run += Math.hypot(q[0] - L[i - 1][0], q[1] - L[i - 1][1], q[2] - L[i - 1][2]); const ww = w * (0.65 + 0.7 * Math.min(1, i / 20)) * (0.9 + 0.3 * Math.sin(i * 1.3)); for (const e of [-1, 1]) { P.push(q[0] - q[4] * ww * e, q[1] + 0.45 + q[5] * 0.35, q[2] + q[3] * ww * e); K.push(e, run, Math.min(1, q[5] * 0.8), Math.min(1, i / 5) * Math.min(1, (L.length - i) / 4)); } if (i) { const a = b0 + i * 2; ix.push(a - 2, a - 1, a, a - 1, a + 1, a); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'attribute vec4 aK; varying vec4 vK; varying vec3 vP; void main(){ vK = aK; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `${COMMON} varying vec4 vK; varying vec3 vP; void main(){ float y = vK.y; float a = texture2D(uNoise, vec2(vK.x * .09 + vP.x * .01, y * .012 - uTime * .30)).a, b = texture2D(uNoise, vec2(vK.x * .21 + .3, y * .035 - uTime * .62)).r; float f = smoothstep(.34, .78, a * .62 + b * .5 - abs(vK.x) * .20) * smoothstep(1., .55, abs(vK.x)) * vK.w * (.35 + .65 * uRain); vec3 c = (uHor * 1.25 + uZen * .8 + uSunCol * .06) * (.55 + .6 * b); gl_FragColor = vec4(atmos(c, vP), f * .85); }` })); m.frustumCulled = false; m.renderOrder = 7; scene.add(m);
}

export function buildWorld(scene) {
  const um = uber({ key: 'uber' }), board = new Board();
  buildCity(scene, um, board); const gate = gateAndWall(scene, um); tunnel(scene, um); const light = lighthouse(scene, um), wheel = ferris(scene, um), f = furniture(scene, um, board); coast(scene, um); const plant = trees(scene); falls(scene);
  return { um, board, gate, light, wheel, plant, ...f };
}

// The great bridge: 100 deck segments that sway, tilt and fall, two towers, cables, and the last-lap gap.
import * as THREE from 'three';
import { pathA, Z, BRIDGE as B } from './track.js';
import { U } from './gfx.js';
import { Builder, uber } from './geo.js';
import { roadMat } from './road.js';
import { groundAt } from './terrain.js';
import { place } from './world.js';
import { clamp, lerp, smooth, rng } from './util.js';

const N = B.count, L = B.seg, TOP = 134;
const sOf = (x) => Z.bridge0 + (x - B.x0);
export class Bridge {
  constructor(scene, um) {
    this.scene = scene;
    this.base = new Float32Array(N + 1); this.hw = pathA.sample(pathA.hw, Z.tower0);
    for (let i = 0; i <= N; i++) this.base[i] = pathA.sample(pathA.y, sOf(B.x0 + i * L));
    this.off = new Float32Array(N + 1);
    this.seg = Array.from({ length: N }, () => ({ st: 0, y: 0, v: 0, rx: 0, rz: 0, wx: 0, wz: 0, z: 0, vz: 0, t: 0 }));
    const hw = this.hw, us = uber({ key: 'uberSeg', '+vPars': 'attribute float aSeg;', '+vMain': 'vS += aSeg;' });
    const d = new Builder(), C = '#6b757a', D = '#343e43', w = hw + 1.7;
    d.mat(C, 0.7); const prof = [[-w, -0.06], [-w - 0.9, -0.9], [-w * 0.62, -2.5], [w * 0.62, -2.5], [w + 0.9, -0.9], [w, -0.06]];
    d.loft([-4.96, 4.96].map((x) => prof.map(([z, y]) => [x, y, z])), { closed: true, capA: true, capB: true, flip: true });
    d.mat(D, 0.5, 0.4).box(0, -2.7, 0, 1.2, 0.8, w * 1.5);
    for (const s of [-1, 1]) {
      const q = (l, y0, y1, th, m) => d.mat(...m).box(0, (y0 + y1) / 2, s * (hw + l), 9.96, y1 - y0, th);
      q(0.36, -0.05, 0.8, 0.42, [C, 0.72]); q(0.2, 0.62, 0.72, 0.06, ['#ffffff', 0.4, 0, 5, 3]); q(0.5, 1.16, 1.28, 0.16, ['#8b969b', 0.35, 0.8]);
      for (const x of [-3.4, 0, 3.4]) d.mat('#8b969b', 0.35, 0.8).box(x, 0.98, s * (hw + 0.5), 0.12, 0.4, 0.12);
      d.mat('#ffb765', 0.4, 0, 8, 1).box(0, -1.15, s * (w + 0.92), 1.6, 0.22, 0.12);
    }
    const inst = (g, m, n = N) => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = sOf(B.x0 + (i + 0.5) * L); if (n === N) g.setAttribute('aSeg', new THREE.InstancedBufferAttribute(a, 1)); const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.receiveShadow = true; scene.add(o); return o; };
    this.deck = inst(d.build(), us); this.deck.castShadow = true;
    const K = 7, P = [], R = [], Nn = [], ix = []; for (let a = 0; a < 2; a++) for (let k = 0; k < K; k++) { const lat = -(hw + 0.35) + ((2 * hw + 0.7) * k) / (K - 1), x = (a - 0.5) * L; P.push(x, 0, lat); R.push(lat, x, hw); Nn.push(0, 1, 0); if (!a && k < K - 1) ix.push(k, k + 1, k + K, k + 1, k + K + 1, k + K); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); rg.setAttribute('aR', new THREE.Float32BufferAttribute(R, 3)); rg.setIndex(ix);
    this.road = inst(rg, roadMat); this.road.instanceMatrix = this.deck.instanceMatrix;

    // cables
    const mid = (B.towers[0] + B.towers[1]) / 2, low = this.y0(mid) + 5;
    this.cableY = (x) => { const [a, b] = B.towers; if (x < a) { const t = (x - B.x0) / (a - B.x0); return lerp(this.y0(B.x0) + 1, TOP, t) - Math.sin(t * Math.PI) * 13; } if (x > b) { const t = (B.x1 - x) / (B.x1 - b); return lerp(this.y0(B.x1) + 1, TOP, t) - Math.sin(t * Math.PI) * 13; } const t = (x - mid) / ((b - a) / 2); return low + (TOP - low) * t * t; };
    this.cables = [[B.x0, B.towers[0]], [B.towers[0], B.towers[1]], [B.towers[1], B.x1]].map(([a, b]) => { const c = new Builder(); for (const s of [-1, 1]) { const p = []; for (let i = 0; i <= 40; i++) { const x = lerp(a, b, i / 40); p.push([x, this.cableY(x), s * B.z]); } c.mat('#aeb9bc', 0.42, 0.6).tube(p, 0.42, 8, false); for (let i = 2; i < 40; i += 2) { c.S = i * 11 + a; c.mat('#dffcf6', 0.4, 0, 7, 1).box(p[i][0], p[i][1] + 0.62, p[i][2], 0.42, 0.42, 0.42); } } const m = c.mesh(um); scene.add(m); return { m, a, b, t: -1 }; });
    const hg = new Builder().mat('#9aa6aa', 0.45, 0.6).box(0, 0.5, 0, 0.11, 1, 0.11).build(); this.hang = new THREE.InstancedMesh(hg, um, N * 2); this.hang.frustumCulled = false; scene.add(this.hang);

    // towers: twin blades that lean together, floodlit from the deck
    this.towers = B.towers.map((x) => {
      const t = new Builder(), y = this.y0(x), bed = groundAt(x, 0) - 6, g = new THREE.Group();
      for (const s of [-1, 1]) {
        const rings = []; for (let i = 0; i <= 22; i++) { const h = lerp(bed, TOP + 5, i / 22), k = clamp((h - bed) / (TOP - bed)), z = s * (lerp(19.5, 14.4, smooth(0.12, 0.6, k)) - 2.2 * smooth(0.62, 1, k)), wx = lerp(6.6, 2.5, Math.pow(k, 0.8)), wz = lerp(3.4, 1.35, k), sw = Math.sin(k * 2.7) * 2.4 - 1.2;
          rings.push([[sw - wx, h, z - wz * 0.5], [sw - wx * 0.5, h, z - wz], [sw + wx * 0.8, h, z - wz], [sw + wx, h, z], [sw + wx * 0.8, h, z + wz], [sw - wx * 0.5, h, z + wz], [sw - wx, h, z + wz * 0.5]]); }
        t.mat('#a9b1b2', 0.62, 0, 1, 10); t.loft(rings, { closed: true, capB: true, flip: true, Sfn: (i) => rings[i][0][1] - y });
        for (let i = 0; i < 22; i++) { const a = rings[i], b = rings[i + 1]; if (a[0][1] < y + 2) continue; t.S = a[0][1] * 3; t.mat('#fff', 0.4, 0, 6, 3).beam([a[0][0] - 0.15, a[0][1], (a[0][2] + a[6][2]) / 2], [b[0][0] - 0.15, b[0][1], (b[0][2] + b[6][2]) / 2], 0.35, 0.25); }
        t.S = x; t.mat('#ff2a14', 0.4, 0, 26, 2).box(0, TOP + 6.4, s * 12.2, 1.5, 1.5, 1.5);
      }
      t.S = 6; t.mat('#a9b1b2', 0.62, 0, 1, 10).box(0, y - 4.6, 0, 7, 3.4, 34); t.S = 24; t.box(1.2, y + 27, 0, 4.6, 4.2, 28.4, 0.86, 1); t.S = 70; t.box(0.4, TOP - 7, 0, 3.6, 5, 25.4, 0.8, 1); t.mat('#59656a', 0.8).box(0, bed + 8, 0, 26, 14, 52, 0.86, 0.92);
      const m = t.mesh(um, { cast: true }); g.add(m); g.position.x = x; scene.add(g); return { g, x, bed, t: -1, dir: 1 };
    });
    const p = new Builder(); for (const x of [-1085, -1015, -945, -355, -285, -215]) { const y = this.y0(x) - 2.6, g = groundAt(x, 0) - 4; for (const s of [-1, 1]) p.mat('#7a8488', 0.7).beam([x, g, s * 5], [x, y, s * 9], 3.2, 2.4); p.box(x, y - 0.6, 0, 3.6, 1.8, 21); p.mat('#59656a', 0.8).box(x, g + 5, 0, 9, 9, 20, 0.85); }
    for (const [x, s] of [[B.x0 - 5, -1], [B.x1 + 5, 1]]) for (const z of [-1, 1]) p.mat('#76817f', 0.72).box(x + s * 4, this.y0(x) - 1, z * (hw + 4), 14, 9, 5, 0.8);
    scene.add(p.mesh(um, { cast: true }));
    // bridge lamps
    const lg = new Builder().mat('#2e373b', 0.45, 0.7).tube([[0, 0, 0], [0, 4, 0], [0, 7.6, 0], [0, 8.7, -0.5], [0, 9, -1.4], [0, 9.05, -2.9]], (t) => 0.13 - t * 0.06, 6).box(0, 9.05, -3.2, 0.42, 0.16, 1.5).mat('#ffc88a', 0.4, 0, 34, 1).box(0, 8.94, -3.2, 0.34, 0.08, 1.3).build();
    this.lampX = []; for (let s = Math.ceil(Z.bridge0 / 46) * 46; s < Z.bridge1; s += 46) this.lampX.push(B.x0 + s - Z.bridge0);
    this.lamps = new THREE.InstancedMesh(lg, um, this.lampX.length * 2); this.lamps.frustumCulled = false; scene.add(this.lamps);
    for (const m of [this.deck, this.road, this.hang, this.lamps]) { m.boundingSphere = new THREE.Sphere(new THREE.Vector3((B.x0 + B.x1) / 2, 0, 0), (B.x1 - B.x0) / 2 + 70); m.frustumCulled = true; }
    this.rand = rng(5); this.reset();
  }
  y0(x) { const f = clamp((x - B.x0) / L, 0, N - 1e-4), i = f | 0; return lerp(this.base[i], this.base[i + 1], f - i); }
  reset() {
    this.off.fill(0); this.sway = 0; this.gap = 0; this.ramp = 0; this.dirty = true; this.events = []; this.t = 0;
    for (const s of this.seg) Object.assign(s, { st: 0, y: 0, v: 0, rx: 0, rz: 0, wx: 0, wz: 0, z: 0, vz: 0, t: 0 });
    for (const t of this.towers) { t.t = -1; t.g.rotation.set(0, 0, 0); t.g.position.y = 0; t.g.visible = true; }
    for (const c of this.cables) { c.t = -1; c.m.position.y = 0; c.m.visible = true; c.m.rotation.set(0, 0, 0); }
    this.write();
  }
  // Deck height under a car; null once that segment has gone.
  deck_(x, lat) {
    const f = (x - B.x0) / L, i = Math.floor(f); if (i < 0 || i >= N) return null; if (this.seg[i].st) return null;
    const t = f - i, a = this.base[i] + this.off[i], b = this.base[i + 1] + this.off[i + 1]; return { y: lerp(a, b, t) + Math.sin(this.rollAt(x)) * lat * -1, slope: (b - a) / L };
  }
  rollAt(x) { return this.sway * 0.018 * Math.sin(this.t * 1.7 + x * 0.011); }
  openGap() { if (this.gap) return; this.gap = 1; const i0 = Math.round((B.gap0 - B.x0) / L), i1 = Math.round((B.gap1 - B.x0) / L); for (let i = i0; i < i1; i++) this.drop(i, 0.05 + Math.abs(i - (i0 + i1) / 2) * 0.13, 1); }
  drop(i, delay = 0, power = 0) { const s = this.seg[i]; if (s.st || s.arm) return; s.arm = delay + 1e-3; s.pw = power; }
  update(dt, t, frontX) {
    this.t = t; const R = this.rand; let live = this.sway > 0.001 || this.gap || this.dirty;
    if (frontX > -5000) { live = true; const lim = Math.floor((frontX + 14 - B.x0) / L); for (let i = 0; i < Math.min(lim, N); i++) this.drop(i, R() * 0.25, 2); }
    if (this.gap) this.ramp = Math.min(1, this.ramp + dt * 1.1);
    if (!live) return;
    const k = this.sway; const g0 = (B.gap0 - B.x0) / L;
    for (let i = 0; i <= N; i++) { const x = i * L, e = smooth(0, 6, i) * smooth(0, 6, N - i); let o = k * e * (Math.sin(x * 0.021 - t * 2.5) * 0.85 + Math.sin(x * 0.047 + t * 3.3) * 0.28); if (this.gap) { const q = clamp((i - (g0 - 4)) / 4); if (i <= g0) o = lerp(o, 0, smooth(g0 - 9, g0 - 4, i) * this.ramp) + q * q * 3.7 * this.ramp; if (i >= (B.gap1 - B.x0) / L) o *= 1 - this.ramp; } this.off[i] = o; }
    this.seg.forEach((s, i) => {
      if (s.arm) { s.arm -= dt; if (s.arm <= 0) { s.arm = 0; s.st = 1; s.t = 0; s.v = s.pw === 2 ? 3 + R() * 7 : -1; s.wx = (R() - 0.3) * (s.pw === 2 ? 1.6 : 0.8); s.wz = (R() - 0.5) * 0.9; s.vz = s.pw === 2 ? 14 + R() * 14 : (R() - 0.3) * 6; this.events.push([s.pw, B.x0 + (i + 0.5) * L, this.base[i] + this.off[i]]); } }
      if (s.st) { s.t += dt; s.v -= 17 * dt; s.y += s.v * dt; s.z += s.vz * dt; s.rx += s.wx * dt; s.rz += s.wz * dt; if (s.y < -130) { s.y = -130; s.v = 0; } }
    });
    for (const tw of this.towers) { if (tw.t < 0 && frontX > tw.x - 26) { tw.t = 0; this.events.push([3, tw.x, TOP]); } if (tw.t >= 0) { tw.t += dt; const a = Math.min(1.45, 0.05 * tw.t + 0.11 * tw.t * tw.t); tw.g.rotation.x = a; tw.g.rotation.z = -a * 0.34; tw.g.position.y = -Math.max(0, a - 0.5) * 46; if (a > 1.4) tw.g.visible = false; } }
    for (const c of this.cables) { if (c.t < 0 && frontX > lerp(c.a, c.b, 0.55)) c.t = 0; if (c.t >= 0) { c.t += dt; c.m.position.y = -9 * c.t * c.t; c.m.rotation.x = c.t * 0.08; if (c.t > 5) c.m.visible = false; } }
    this.write(); this.dirty = this.sway > 0.001 || this.gap;
  }
  write() {
    const im = this.deck, q = new THREE.Object3D();
    for (let i = 0; i < N; i++) { const s = this.seg[i], a = this.base[i] + this.off[i], b = this.base[i + 1] + this.off[i + 1], x = B.x0 + (i + 0.5) * L; q.position.set(x, (a + b) / 2 + s.y, s.z); q.rotation.set(s.rx + this.rollAt(x), 0, Math.atan2(b - a, L) + s.rz, 'XZY'); q.scale.set(Math.hypot(b - a, L) / L * 1.001, 1, 1); q.updateMatrix(); im.setMatrixAt(i, q.matrix);
      const top = this.cableY(x), y = (a + b) / 2, len = Math.max(0.1, top - y); for (const k of [0, 1]) place(this.hang, i * 2 + k, x, y + s.y, (k ? 1 : -1) * B.z + s.z, 0, s.st ? 0.0001 : [1, len, 1], s.rx, 0); }
    im.instanceMatrix.needsUpdate = true; this.hang.instanceMatrix.needsUpdate = true;
    this.lampX.forEach((x, k) => { const f = clamp((x - B.x0) / L, 0, N - 1e-3), i = f | 0, s = this.seg[i], y = lerp(this.base[i] + this.off[i], this.base[i + 1] + this.off[i + 1], f - i) + s.y; for (const e of [0, 1]) { const sd = e ? 1 : -1; place(this.lamps, k * 2 + e, x, y, sd * (this.hw + 1.1) + s.z, sd > 0 ? 0 : Math.PI, 1, sd > 0 ? s.rx : -s.rx, 0); } }); this.lamps.instanceMatrix.needsUpdate = true;
  }
}

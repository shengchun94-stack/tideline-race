// What a car carries around itself: the light fins of 蒼鰭, the heat of 赤潮, the spray of 白浪, the light of 回瀾 after it wakes.
// One draw call for every car. The script only says how strong each thing is; the shapes are made on the graphics card.
import * as THREE from 'three';
import { U, COMMON } from './gfx.js';
import { clamp, damp, lerp, smooth } from './util.js';

// A tile of cells: red is 0 along the seams between them, green is a number of their own. Seams of cooled lava, and the net of light under water.
export const CELL = { value: null };
export function cells(S = 256, N = 8) {
  const h = (i, j, k) => { const s = Math.sin(((i + N) % N) * 127.1 + ((j + N) % N) * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x / S) * N, v = (y / S) * N, a = Math.floor(u), b = Math.floor(v); let f = 9, g = 9, id = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const q = Math.hypot(a + i + 0.12 + 0.76 * h(a + i, b + j, 1) - u, b + j + 0.12 + 0.76 * h(a + i, b + j, 2) - v); if (q < f) { g = f; f = q; id = h(a + i, b + j, 3); } else if (q < g) g = q; } const o = (y * S + x) * 4; d[o] = Math.min(255, (g - f) * 255); d[o + 1] = id * 255; d[o + 2] = Math.min(255, f * 255); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export const SKIN = { fin: 1, tide: 2, crest: 3, rally: 4 }; // which of the living skins in the paint shader a car wears (cars.js)
export const SEA = [0.03, 0.50, 1.0], IRON = [1.0, 0.17, 0.012], FOAM = [0.50, 0.90, 1.0], GOLD = [1.0, 0.50, 0.07];
const reach = (k) => 7 + 8 * Math.min(1, k); // how far a car's own glow reaches

export class Aura {
  constructor(scene, cars) {
    CELL.value ||= cells(); const n = (this.n = cars * 3), g = new THREE.PlaneGeometry(1, 1, 18, 7); g.translate(0.5, 0.5, 0); g.deleteAttribute('normal'); g.deleteAttribute('uv');
    const D = () => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.A = D(); this.B = D(); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); // iA: -, strength, time, side. iB: colour, size
    this.m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uCell: CELL }, side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor,
      vertexShader: `attribute vec4 iA, iB; varying vec2 vQ; varying vec4 vA, vB; varying vec3 vP, vG; varying float vF;
        vec3 shape(vec2 q){ float u = q.x, v = q.y, T = iA.z, s = iA.w, e = iB.a;
          // light fins: one along the roof, one at each hip, raked back like those of a fish
          if (s == 0.) { float h = .66 * e * pow(sin(3.1416 * u), 1.25), r = max(u - .15, 0.); return vec3(mix(.15, -1.95, u) - 1.35 * v * e, 1.15 - .36 * r * r + h * v, .05 * v * sin(u * 7. + T * 13.)); }
          float w = .86 * e * sin(3.1416 * pow(u, .78)); return vec3(mix(.30, -1.75, u) - 1.15 * v * e, mix(.60, .80, u) + w * v * .36 + .05 * v * sin(u * 6. + T * 11. + s), s * (.93 + w * v)); }
        void main(){ vQ = position.xy; vA = iA; vB = iB; if (iA.y < .004) { gl_Position = vec4(2., 2., 2., 1.); return; } mat4 M = modelMatrix * instanceMatrix;
          vec3 p = shape(vQ), a = shape(vQ + vec2(.02, 0.)) - p, b = shape(vQ + vec2(0., .02)) - p; vG = mat3(M) * cross(a, b); vec4 w = M * vec4(p, 1.); vP = w.xyz; vec4 m = viewMatrix * w; vF = smoothstep(1.3, 4.2, -m.z); gl_Position = projectionMatrix * m; }`,
      fragmentShader: `${COMMON} uniform sampler2D uCell; varying vec2 vQ; varying vec4 vA, vB; varying vec3 vP, vG; varying float vF;
        void main(){ float u = vQ.x, v = vQ.y, T = vA.z, K = vA.y * vF, a = 0.; vec3 c, H = vB.rgb; if (K < .003) discard;
          float f = abs(dot(normalize(cameraPosition - vP), normalize(vG + 1e-6)));
          float ry = abs(fract(u * 10. - v * 1.3) - .5) * 2., w = fwidth(u * 10.) * 2.; ry = mix(smoothstep(.72, 1., ry), .28, smoothstep(.4, 1.4, w)); float n = pow(1. - texture2D(uCell, vec2(u * .55, v * .32 - T * .9)).r, 4.), ed = smoothstep(.84, .97, v); // the rays of a fin, light running out along them, and a bright hem
          c = (H * (.02 + .42 * ry + .20 * n) * (1. - .62 * v) + (H * .8 + .2) * ed * 1.5) * smoothstep(0., .05, u) * smoothstep(1., .93, u) * (.65 + .8 * (1. - f)); a = .04 * K;
          c *= K; if (c.b < .22) discard; /* what is drawn here stays out of the motion blur, which would print its thin edge several times over */ gl_FragColor = vec4(min(c, vec3(30.)), a); }` }), n); this.m.frustumCulled = false; this.m.renderOrder = 28; this.m.visible = false; scene.add(this.m); this.on = 0; this.seat = [-1, -1]; this.k = [0, 0]; this.best = [-1, 0, null, null]; this.own = null;
  }
  put(k, M, e, t, side, c, g, size) { this.m.setMatrixAt(k, M); const i = k * 4, A = this.A.array, B = this.B.array; A[i + 1] = e; A[i + 2] = t; A[i + 3] = side; B[i] = c[0] * g; B[i + 1] = c[1] * g; B[i + 2] = c[2] * g; B[i + 3] = size; if (e > 0.004) this.on = 2; }
  off(i) { for (let k = 0; k < 3; k++) this.A.array[(i * 3 + k) * 4 + 1] = 0; }
  // Two lamps travel with the field and light whatever stands beside the road: the player's, and that of the rival who glows strongest nearby.
  lamp(i, c, k, col, dist) { if (c.isPlayer) this.own = [c, k, col]; else if (k > 0.02 && dist < 170) { const w = k / (1 + (dist / 30) ** 2) * (i === this.seat[1] ? 1.35 : 1); if (w > this.best[1]) this.best = [i, w, c, col, k]; } }
  flush(dt) {
    const set = (n, c, k, col) => { const P = U.uGlo.value[n], C = U.uGloC.value[n]; if (!c || k < 0.05) { P.set(0, -1e5, 0, 1); return; } /* too faint to see is not drawn */ P.set(c.x, c.y + 0.75, c.z, 1 / reach(k)); C.set(col[0] * k, col[1] * k, col[2] * k); };
    if (this.own) set(0, this.own[0], this.own[1], this.own[2]); else set(0); this.own = null;
    const b = this.best; if (b[0] !== this.seat[1]) { this.k[1] = Math.max(0, this.k[1] - dt * 5); if (this.k[1] === 0) this.seat[1] = b[0]; } else this.k[1] = damp(this.k[1], b[0] < 0 ? 0 : b[4], 6, dt); if (b[0] === this.seat[1] && b[2]) this.last = b; set(1, this.seat[1] >= 0 ? this.last?.[2] : null, this.k[1], this.last?.[3] || FOAM); this.best = [-1, 0, null, null, 0];
    this.m.visible = this.on > 0; if (this.on > 0) { this.on--; this.m.instanceMatrix.needsUpdate = this.A.needsUpdate = this.B.needsUpdate = true; }
  }
  // One car, one frame. s: the car's state of effects (blaze.js)
  car(i, c, s, dt, dist, pool, rings, R, vx, vz, at, calm) {
    const v = Math.abs(c.v), B = c.jet || 0, now = U.uTime.value, seen = 1 - (c.ghost || 0), L = s.lit, a = (s.au ||= { hot: 0, flow: 0, side: 1, em: 0, size: 0, t: Math.random() * 9 }), near = dist < (c.isPlayer ? 60 : 45), mine = c.isPlayer ? 1 : 0.4, K = i * 3; s.rib = 0; s.mist = 0; s.under = 0; this.off(i); if (dist > 400) return; a.t = (a.t + dt) % 600; a.flow = (a.flow + dt * (0.10 + v * 0.011)) % 2;
    if (c.id === 'fin') {
      // The fins belong to the boost alone: they grow out of the body while it burns (about a second to full size) and draw back in when it ends. Speed does not matter.
      a.grow = clamp((a.grow || 0) + (B > 0.75 ? dt / 1.0 : -dt / 0.5)); const e = a.size = smooth(0, 1, a.grow); a.hot = damp(a.hot, B, B > a.hot ? 4 : 2.5, dt); const h = a.hot * seen, f = Math.min(1, e * 5) * (0.45 + 0.55 * a.hot) * seen;
      if (e > 0.01 && dist < 170) for (const k of [0, 1, -1]) this.put(K + (k < 0 ? 2 : k), c.m, f, a.t, k, SEA, 3.6, e);
      s.rib = smooth(0.35, 0.95, e) * B; s.ribC = SEA; s.ribG = 7; s.ribW = 0.085; s.ribX = -1.9; s.ribY = 0.74 + 0.26 * e; s.ribZ = 0.93 + 0.72 * e; L[0] += SEA[0] * h * 0.12; L[1] += SEA[1] * h * 0.12; L[2] += SEA[2] * h * 0.12; this.lamp(i, c, 0.16 * h, SEA, dist);
      if (near && h > 0.15) { a.em += dt * 34 * h * mine; while (a.em > 1) { a.em--; const q = at(-0.6 - R() * 1.5, 0.7 + R() * 0.45, (R() * 2 - 1) * 0.95), k = 0.62 + R() * 0.2; pool.emit(q[0], q[1], q[2], vx * k, 0.6 + R() * 1.6, vz * k, 0.22 + R() * 0.3, 0.014 + R() * 0.014, 0.005, 1.2, 9, 15, 0.8, 4, 6, 0.4); } } // drops of lit water torn off
    } else if (c.id === 'tide') {
      const T = 0.72 * smooth(30, 90, v) + 0.45 * B; a.hot = damp(a.hot, Math.min(1, T), T > a.hot ? 1.3 : 0.5, dt); const h = a.hot * seen; // iron heats slowly and cools more slowly still. Nothing stands before the nose: the driver has to see the road
      s.under = -0.9 * h * h; L[0] += h * h * 0.06; L[1] += h * h * 0.01; this.lamp(i, c, 0.28 * h * h, IRON, dist);
      if (near && h > 0.35) { a.em += dt * (2 + 20 * h * h) * mine; while (a.em > 1) { a.em--; const q = at(c.body.S.ax[R() < 0.4 ? 0 : 1] - 0.2 + R() * 0.4, 0.25 + R() * 0.35, (R() < 0.5 ? -1 : 1) * (0.92 + R() * 0.1)), k = 0.68 + R() * 0.24, g = 9 + R() * 12; pool.emit(q[0], q[1], q[2], vx * k + (R() - 0.5) * 2, 0.2 + R() * 1.4, vz * k + (R() - 0.5) * 2, 0.25 + R() * 0.45, 0.013 + R() * 0.017, 0.004, g, g * (0.16 + R() * 0.25), g * 0.02, 0.9, 4, -2, 0.5); } } // a few sparks out of the wheel arches, kept low
    } else if (c.id === 'crest') { // spray off the outer rear tyre. It follows how far the body stands across the road, not how long the slide lasts
      const on = c.dr && !c.air; if (on) a.side = -Math.sign(c.dr); const hk = c.hook ? 1 : 0, b = Math.abs(c.beta), T = !on ? 0 : hk ? (smooth(0.03, 0.28, b) + 0.35 * smooth(0.28, 0.80, b)) * smooth(3, 12, v) : smooth(0.07, 0.54, b) * smooth(8, 26, v); // the braked slide is slow and comes across gently, so it has a scale of its own
      a.wave = damp(a.wave || 0, T, T > a.wave ? (hk ? 10 : 6) : 4, dt); const h = a.wave * seen; a.hot = Math.min(0.6, 0.5 * a.wave); s.mist = h; s.side = a.side;
      s.rib = h * 0.55; s.ribC = FOAM; s.ribG = 2.0; s.ribW = 0.04; s.ribX = c.body.S.tail - 0.3; s.ribY = 1.36; s.ribZ = 0.94;
      if (near && h > 0.05) { a.em += dt * (hk ? 430 : 46) * h * mine; while (a.em > 1) { a.em--; const q = at(c.body.S.ax[hk && R() < 0.4 ? 0 : 1] - R() * 0.5, 0.06 + R() * 0.12, a.side * (0.85 + R() * 0.25)), u = (1.5 + R() * 5) * (0.5 + h) * (1 + 0.35 * hk), k = 0.55 + R() * 0.3, g = 1.2 + R() * 1.8; pool.emit(q[0], q[1], q[2], vx * k + c.m.elements[8] * a.side * u, (hk ? 0.5 + R() * R() * 5.5 : 1.0 + R() * 3.2) * (0.4 + h), vz * k + c.m.elements[10] * a.side * u, 0.22 + R() * 0.35 + 0.12 * hk, hk ? 0.016 + R() * R() * R() * 0.055 : 0.012 + R() * 0.014, 0.005, g, g * 1.15, g * 1.2, 0.6, 4, 15, 0.5); } } // single drops, no brighter than the sky in them
    } else if (c.id === 'rally') {
      const T = c.skin || 0; a.hot = damp(a.hot, T * (0.60 + 0.12 * Math.sin(now * 1.55 + i) + 0.34 * B), T ? 5 : 20, dt); const h = a.hot * seen, z = (s.gleam || 0) * (calm ? 0.4 : 1); if (h < 0.01) return; // it breathes: brighter, dimmer, brighter with the jets
      s.under = h; s.rib = T * (0.35 + 0.65 * B) * seen; s.ribC = GOLD; s.ribG = 7.5; s.ribW = 0.10; s.ribX = c.body.tail[0] - 0.05; s.ribY = c.body.tail[1]; s.ribZ = c.body.tail[2]; L[0] += h * 0.10; L[1] += h * 0.05; L[2] += h * 0.008; this.lamp(i, c, 0.55 * h + 1.6 * z, GOLD, dist); // the light on the road itself comes from under the car (road.js)
    }
  }
}

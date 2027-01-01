// What a car carries around itself: the light fins of 蒼鰭, the glowing bow shock of 赤潮, the curling wave of 白浪, the halo of 回瀾 after it wakes.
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
    const D = () => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.A = D(); this.B = D(); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); // iA: kind, strength, time, side. iB: colour, size
    this.m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uCell: CELL }, side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iA, iB; varying vec2 vQ; varying vec4 vA, vB; varying vec3 vP, vG; varying float vF;
        vec3 shape(vec2 q){ float u = q.x, v = q.y, T = iA.z, s = iA.w, e = iB.a;
          if (iA.x < 1.5) { // light fins: one along the roof, one at each hip, raked back like those of a fish
            if (s == 0.) { float h = .66 * e * pow(sin(3.1416 * u), 1.25), r = max(u - .15, 0.); return vec3(mix(.15, -1.95, u) - 1.35 * v * e, 1.15 - .36 * r * r + h * v, .05 * v * sin(u * 7. + T * 13.)); }
            float w = .86 * e * sin(3.1416 * pow(u, .78)); return vec3(mix(.30, -1.75, u) - 1.15 * v * e, mix(.60, .80, u) + w * v * .36 + .05 * v * sin(u * 6. + T * 11. + s), s * (.93 + w * v)); }
          if (iA.x < 2.5) { float a = mix(-.30, 3.44, u), r = 1.62 * sqrt(v); return vec3(3.05 - .86 * r * r, max(.50 + sin(a) * r * .80, .03), cos(a) * r); } // the air piled up before the nose
          float h = e * smoothstep(0., .62, u) * (1. - .22 * smoothstep(.82, 1., u)) + .02, a = mix(-1.5, 3.5, v), r = h * .5 * (1. - .42 * smoothstep(.42, 1., v)); // a breaker: up the outside, over and down again towards the car
          return vec3(mix(1.3, -4.3, u) - .5 * v * h, .03 + h * .5 + sin(a) * r + .05 * h * sin(u * 9. + T * 9. + v * 4.), s * (1.08 + .30 * u + h * .5 + cos(a) * r)); }
        void main(){ vQ = position.xy; vA = iA; vB = iB; if (iA.y < .004) { gl_Position = vec4(2., 2., 2., 1.); return; } mat4 M = modelMatrix * instanceMatrix;
          if (iA.x > 3.5) { vQ = vQ * 2. - 1.; vec4 m = viewMatrix * (M * vec4(-.1, .55, 0., 1.)); m.xy += vQ * vec2(3.5, 2.3) * iB.a; vF = smoothstep(2., 5., -m.z) * smoothstep(-.35, .55, (transpose(mat3(viewMatrix)) * (m.xyz - viewMatrix[3].xyz)).y - M[3].y); vP = m.xyz; vG = vec3(0., 0., 1.); gl_Position = projectionMatrix * m; return; }
          vec3 p = shape(vQ), a = shape(vQ + vec2(.02, 0.)) - p, b = shape(vQ + vec2(0., .02)) - p; vG = mat3(M) * cross(a, b); vec4 w = M * vec4(p, 1.); vP = w.xyz; vec4 m = viewMatrix * w; vF = smoothstep(1.3, 4.2, -m.z); gl_Position = projectionMatrix * m; }`,
      fragmentShader: `${COMMON} uniform sampler2D uCell; varying vec2 vQ; varying vec4 vA, vB; varying vec3 vP, vG; varying float vF;
        void main(){ float u = vQ.x, v = vQ.y, T = vA.z, K = vA.y * vF, a = 0.; vec3 c, H = vB.rgb; if (K < .003) discard;
          if (vA.x > 3.5) { float r = length(vQ); c = H * (exp(-r * r * 5.5) * 1.5 + exp(-r * r * 1.9) * .34) * smoothstep(1., .55, r); a = .16 * exp(-r * r * 3.) * K; }
          else { float f = abs(dot(normalize(cameraPosition - vP), normalize(vG + 1e-6)));
            if (vA.x < 1.5) { float ry = abs(fract(u * 10. - v * 1.3) - .5) * 2., w = fwidth(u * 10.) * 2.; ry = mix(smoothstep(.72, 1., ry), .28, smoothstep(.4, 1.4, w)); float n = pow(1. - texture2D(uCell, vec2(u * .55, v * .32 - T * .9)).r, 4.), ed = smoothstep(.84, .97, v); // the rays of a fin, light running out along them, and a bright hem
              c = (H * (.16 + .75 * ry + .85 * n) * (1. - .62 * v) + (H * .8 + .2) * ed * 1.9) * smoothstep(0., .05, u) * smoothstep(1., .93, u) * (.65 + .8 * (1. - f)); a = .20 * K; }
            else if (vA.x < 2.5) { float n = texture2D(uNoise, vec2(u * 1.7, v * .35 - T * 1.9)).r, rim = pow(1. - f, 2.2); c = (H * (.10 + 2.0 * rim) + vec3(.5, .3, .16) * pow(rim, 3.) * 1.6) * (.15 + 1.5 * n * n) * smoothstep(1., .35, v) * smoothstep(.0, .12, v); }
            else { vec2 q = vec2(u * 1.5 - T * .35, v * .75 - T * .8); float n = texture2D(uCell, q).r, m = texture2D(uNoise, q * 1.7 + .3).r, lip = smoothstep(.50, .95, v + (m - .5) * .5), net = pow(1. - n, 3.), torn = smoothstep(1.02, .70, v + (m - .5) * .55), en = smoothstep(0., .18, u) * smoothstep(1., .78, u + (m - .5) * .3); // green-blue water with light in it, white where it breaks
              c = (H * (.20 + .55 * net + .9 * pow(1. - f, 2.)) + (vec3(.80, .95, 1.) * (.5 + .9 * m)) * (lip * 1.25 + .35 * net * v)) * torn * en; a = clamp((.42 + .45 * lip) * torn * en, 0., .85) * K; } }
          gl_FragColor = vec4(min(c * K, vec3(30.)), a); }` }), n); this.m.frustumCulled = false; this.m.renderOrder = 28; this.m.visible = false; scene.add(this.m); this.on = 0; this.seat = [-1, -1]; this.k = [0, 0]; this.best = [-1, 0, null, null]; this.own = null;
  }
  put(k, M, kind, e, t, side, c, g, size) { this.m.setMatrixAt(k, M); const i = k * 4, A = this.A.array, B = this.B.array; A[i] = kind; A[i + 1] = e; A[i + 2] = t; A[i + 3] = side; B[i] = c[0] * g; B[i + 1] = c[1] * g; B[i + 2] = c[2] * g; B[i + 3] = size; if (e > 0.004) this.on = 2; }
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
    const v = Math.abs(c.v), B = c.jet || 0, now = U.uTime.value, seen = 1 - (c.ghost || 0), L = s.lit, a = (s.au ||= { hot: 0, flow: 0, side: 1, em: 0, size: 0, t: Math.random() * 9 }), near = dist < (c.isPlayer ? 60 : 45), mine = c.isPlayer ? 1 : 0.4, K = i * 3; s.rib = 0; s.mark = 0; this.off(i); if (dist > 400) return; a.t = (a.t + dt) % 600; a.flow = (a.flow + dt * (0.10 + v * 0.011)) % 2;
    if (c.id === 'fin') {
      const T = 0.45 * smooth(62, 82, v) + 0.55 * B; a.hot = damp(a.hot, T, T > a.hot ? 4 : 2, dt); const h = a.hot * seen, e = a.size = damp(a.size, smooth(0.04, 0.5, a.hot) * (0.72 + 0.28 * B), 5, dt); // the faster, the wider they spread
      if (h > 0.02 && dist < 170) for (const k of [0, 1, -1]) this.put(K + (k < 0 ? 2 : k), c.m, 1, h, a.t, k, SEA, 5.2, e);
      s.rib = smooth(0.4, 0.95, a.hot) * B; s.ribC = SEA; s.ribG = 7; s.ribW = 0.085; s.ribX = -1.9; s.ribY = 0.74 + 0.26 * e; s.ribZ = 0.93 + 0.72 * e; L[0] += SEA[0] * h * 0.3; L[1] += SEA[1] * h * 0.3; L[2] += SEA[2] * h * 0.3; this.lamp(i, c, 0.32 * h, SEA, dist);
      if (near && h > 0.15) { a.em += dt * 34 * h * mine; while (a.em > 1) { a.em--; const q = at(-0.6 - R() * 1.5, 0.7 + R() * 0.45, (R() * 2 - 1) * 0.95), k = 0.62 + R() * 0.2; pool.emit(q[0], q[1], q[2], vx * k, 0.6 + R() * 1.6, vz * k, 0.22 + R() * 0.3, 0.014 + R() * 0.014, 0.005, 1.2, 9, 15, 0.8, 4, 6, 0.4); } } // drops of lit water torn off
    } else if (c.id === 'tide') {
      const T = 0.72 * smooth(30, 90, v) + 0.45 * B; a.hot = damp(a.hot, Math.min(1, T), T > a.hot ? 1.3 : 0.5, dt); const h = a.hot * seen, x = smooth(74, 93, v) * h; // iron heats slowly and cools more slowly still
      if (x > 0.02 && dist < 170) this.put(K, c.m, 2, x, a.t, 0, [1.0, 0.36, 0.10], 3.2, 1); s.mark = B * smooth(0.45, 0.9, a.hot) * seen; L[0] += h * h * 0.34; L[1] += h * h * 0.055; L[2] += h * h * 0.004; this.lamp(i, c, 0.50 * h * h, IRON, dist);
      if (near && h > 0.35) { a.em += dt * (6 + 62 * h * h) * mine; while (a.em > 1) { a.em--; const f = R() < 0.5, q = f ? at(1.2 + R() * 1.1, 0.35 + R() * 0.35, (R() < 0.5 ? -1 : 1) * (0.75 + R() * 0.25)) : at(-0.8 - R() * 1.7, 0.75 + R() * 0.2, (R() * 2 - 1) * 0.9), k = 0.68 + R() * 0.24, g = 9 + R() * 12; pool.emit(q[0], q[1], q[2], vx * k + (R() - 0.5) * 2, 0.8 + R() * 2.6, vz * k + (R() - 0.5) * 2, 0.25 + R() * 0.45, 0.013 + R() * 0.017, 0.004, g, g * (0.16 + R() * 0.25), g * 0.02, 0.9, 4, -2, 0.5); } } // sparks that rise, as from a forge
    } else if (c.id === 'crest') {
      const on = c.dr && !c.air; if (on) a.side = -c.dr; const T = on ? 0.34 + 0.22 * c.tier : 0; a.wave = damp(a.wave || 0, T, on ? 4.5 : 3.2, dt); a.hot = Math.max(a.wave, 0.12 * smooth(45, 88, v) + 0.16 * B); const h = a.wave * seen; a.size = damp(a.size, on ? 1.05 + 0.42 * c.tier : 0.4, on ? 3.5 : 4, dt);
      if (h > 0.02 && dist < 170) this.put(K, c.m, 3, Math.min(1, h * 2.4), a.t, a.side, [0.16, 0.72, 0.86], 2.3, a.size);
      const bend = smooth(6, 22, Math.abs(c.om || 0) * v) * 0.6; s.rib = Math.max(h, bend * seen); s.ribC = FOAM; s.ribG = 5.5; s.ribW = 0.05; s.ribX = c.body.S.tail - 0.3; s.ribY = 1.36; s.ribZ = 0.94; L[0] += FOAM[0] * h * 0.25; L[1] += FOAM[1] * h * 0.25; L[2] += FOAM[2] * h * 0.25; this.lamp(i, c, 0.36 * h, FOAM, dist);
      if (near && h > 0.1) { a.em += dt * 90 * h * mine; while (a.em > 1) { a.em--; const q = at(-0.4 - R() * 2.8, a.size * (0.6 + R() * 0.5), a.side * (1.3 + R() * 0.9)), k = 0.74 + R() * 0.2; pool.emit(q[0], q[1], q[2], vx * k + (R() - 0.5) * 3, 1.5 + R() * 3.5, vz * k + (R() - 0.5) * 3, 0.25 + R() * 0.35, 0.016 + R() * 0.022, 0.006, 6, 9, 11, 0.8, 4, 15, 0.3); } } // spray off the lip
      if (dist < 120 && c.evs.includes('exit')) { const t = c.tier || 1, m = c.m.elements; for (let k = 0; k < 20 + 14 * t; k++) { const q = at(-0.8 - R() * 2.2, 0.25 + R() * a.size, a.side * (1.0 + R() * 1.0)), u = 4 + R() * (6 + 3 * t), y = 0.35 + R() * 0.35; pool.emit(q[0], q[1], q[2], vx * y - m[0] * u + m[8] * a.side * R() * 6, 1.5 + R() * (3 + 1.5 * t), vz * y - m[2] * u + m[10] * a.side * R() * 6, 0.35 + R() * 0.5, 0.022 + R() * 0.030, 0.008, 7, 11, 13, 0.9, 4, 14, 0.5); } const q = at(-2.2, 0.55, 0); rings.add(q[0], q[1], q[2], vx * 0.86, 0, vz * 0.86, m[0], m[1], m[2], 0.5, 2.4 + 0.8 * t, 0.42, FOAM, 0.9 + 0.35 * t, 0.16); } // let go, and the whole wave is thrown out behind
    } else if (c.id === 'rally') {
      const T = c.skin || 0; a.hot = damp(a.hot, T * (0.60 + 0.12 * Math.sin(now * 1.55 + i) + 0.34 * B), T ? 5 : 20, dt); const h = a.hot * seen, z = (s.gleam || 0) * (calm ? 0.4 : 1); if (h < 0.01) return; // it breathes: brighter, dimmer, brighter with the jets
      if (dist < 260) this.put(K, c.m, 4, h, a.t, 0, GOLD, 2.1, 1 + 0.16 * B); s.rib = T * (0.35 + 0.65 * B) * seen; s.ribC = GOLD; s.ribG = 7.5; s.ribW = 0.10; s.ribX = c.body.tail[0] - 0.05; s.ribY = c.body.tail[1]; s.ribZ = c.body.tail[2]; L[0] += h * 0.42; L[1] += h * 0.22; L[2] += h * 0.035; this.lamp(i, c, 0.82 * h + 1.6 * z, GOLD, dist);
    }
  }
}

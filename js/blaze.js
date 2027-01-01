// The showpieces of speed: boost jets, the wall of lit water a sliding car throws up, light left on the road, and shock rings.
// Everything for all six cars takes three draw calls, and a fourth for what belongs to one car alone (aura.js). The shapes move on the graphics card; the script only leaves a trail of points.
import * as THREE from 'three';
import { U, COMMON } from './gfx.js';
import { clamp, damp, lerp, smooth } from './util.js';
import { Bolts } from './bolts.js';
import { Aura, FOAM } from './aura.js';

export const KEEP = { blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation }; // leave the blur mask alone
export const ADD = { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, ...KEEP };
export const PRE = { ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor };
export const MARK = { ...ADD, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }; // light that flies along with the cars: its alpha tells the lens not to smear it like the road behind it

// What a slide has gathered, from the first bite of the tyres to a full charge: pale water, sea light, evening gold, hot coral.
export const TIDE = [[0.34, 0.62, 0.66], [0.05, 0.98, 0.78], [1.0, 0.56, 0.07], [1.0, 0.13, 0.15]];
const PLASMA = [0.07, 0.42, 1.0], AIR = [0.16, 1.0, 0.82];

// Every car burns in its own way. c: the flame, t: its tips, l, r: length and width, core, dia: white heart and shock diamonds, rip: how torn, zap: writhes like lightning, twist: two strands wound around each other.
export const FLAME = {
  fin: { c: PLASMA, t: [1.0, 0.20, 0.10], l: 1, r: 1, core: 1, dia: 1, rip: 1, zap: 0, twist: 0 }, // blue plasma with coral tips
  tide: { c: [1.0, 0.055, 0.008], t: [1.0, 0.34, 0.03], l: 1.75, r: 0.78, core: 1.05, dia: 1.7, rip: 0.45, zap: 0, twist: 0 }, // two long red lances strung with gold
  crest: { c: [0.34, 0.80, 1.0], t: [0.92, 0.98, 1.0], l: 0.86, r: 1.22, core: 0.5, dia: 0.2, rip: 1.6, zap: 0, twist: 0 }, // one broad burst of white foam
  squall: { c: [0.40, 0.05, 1.0], t: [1.0, 0.08, 0.80], l: 1.2, r: 0.74, core: 1, dia: 0.45, rip: 1.1, zap: 1, twist: 0 }, // four violet arcs
  rally: { c: [0.02, 0.60, 0.46], t: [0.30, 1.0, 0.70], l: 0.84, r: 0.98, core: 0.6, dia: 0.4, rip: 0.8, zap: 0, twist: 0.75 }, // sea green, idling
};
const LATE = { // the same two cars at the other end of the race
  squall: { c: [1.0, 0.24, 0.04], t: [0.55, 0.05, 0.02], l: 0.72, r: 0.70, core: 0.5, dia: 0.1, rip: 1.6, zap: 0.35, twist: 0 }, // burnt out, coughing orange
  rally: { c: [1.0, 0.36, 0.03], t: [1.0, 0.72, 0.26], l: 1.6, r: 1.4, core: 1.7, dia: 0.5, rip: 0.7, zap: 0, twist: 1 }, // awake: a golden whirl
};
const LEAK = 19; // chains of arcs a second while the sprinter is fresh: about five bolts at any moment
const VIOLET = [6.2, 1.5, 17]; // lightning
const CHOKE = [1.0, 0.13, 0.02]; // too much throttle on the grid
function flame(c, o) { const a = FLAME[c.id] || FLAME.fin, b = LATE[c.id], k = !b ? 0 : c.id === 'rally' ? smooth(0, 0.35, c.skin || 0) : c.turn || 0; if (k <= 0) return a; for (const n in a) { if (n === 'c' || n === 't') { const q = (o[n] ||= [0, 0, 0]); for (let i = 0; i < 3; i++) q[i] = lerp(a[n][i], b[n][i], k); } else o[n] = lerp(a[n], b[n], k); } return o; }

// Each jet is a real volume: the shader walks through the flame, so it holds up from every side, and from right behind it glows deepest.
class Jets {
  constructor(scene, cars) {
    const n = cars * 4, c = new THREE.CylinderGeometry(1, 1, 1, 10, 1); c.rotateZ(-Math.PI / 2); c.translate(-0.5, 0, 0); const D = (k) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage);
    this.A = D(4); this.B = D(4); this.C = D(4); this.D = D(4); c.setAttribute('iA', this.A); c.setAttribute('iB', this.B); c.setAttribute('iC', this.C); c.setAttribute('iD', this.D); this.on = 0; // iA: power, length, radius, seed. iB: colour, ignition. iC: colour of the tips, how torn. iD: heart, diamonds, lightning, twist
    this.m = new THREE.InstancedMesh(c, new THREE.ShaderMaterial({ uniforms: U, ...MARK,
      vertexShader: `attribute vec4 iA, iB, iC, iD; varying vec3 vP, vE; varying vec4 vA, vB, vC, vD; void main(){ vA = iA; vB = iB; vC = iC; vD = iD; mat4 M = modelMatrix * instanceMatrix; vP = vec3(position.x * iA.y, position.yz * iA.z); vE = transpose(mat3(M)) * (cameraPosition - M[3].xyz); vA.x *= smoothstep(.35, 1.25, distance(vE, vec3(clamp(vE.x, -iA.y, 0.), 0., 0.))); /* a jet right at the lens would only be fog, and dear to draw */ gl_Position = vA.x > .01 ? projectionMatrix * viewMatrix * M * vec4(vP, 1.) : vec4(2., 2., 2., 1.); }`,
      fragmentShader: `${COMMON} varying vec3 vP, vE; varying vec4 vA, vB, vC, vD;
      vec2 stray(float x, float px){ if (vD.z < .01) return vec2(0.); float a = px * 4.6 + uTime * 41. + vA.w * 9.; return vA.z * x * vD.z * .21 * vec2(sin(a) + .7 * sin(px * 12.7 - uTime * 67. + vA.w), cos(a * 1.27) + .7 * cos(px * 10.3 + uTime * 59.)); } // how far lightning has wandered off the axis
      vec2 strand(float x, float px){ if (vD.w < .01) return vec2(0.); float a = px * 3.1 + uTime * 25. + vA.w; return vA.z * .46 * vD.w * smoothstep(0., .2, x) * (1. - .4 * x) * vec2(cos(a), sin(a)); }
      void main(){
        float L = vA.y, R = vA.z * .95; vec3 d = normalize(vP - vE), o = vP; float a = max(dot(d.yz, d.yz), 1e-5), b = dot(o.yz, d.yz), c = dot(o.yz, o.yz) - R * R; if (abs(d.x) < 1e-4) d.x = 1e-4;
        float t = clamp(min((sqrt(max(b * b - a * c, 0.)) - b) / a, ((d.x > 0. ? 0. : -L) - o.x) / d.x), 0., L);
        int N = uSSR > 30. ? 8 : uSSR > 22. ? 6 : 5; float s = t / float(N), j = .5 + (ign(gl_FragCoord.xy + mod(uFrame, 16.) * 3.71) - .5) * .12, body = 0., tip = 0.;
        for (int i = 0; i < N; i++){ vec3 p = o + d * (float(i) + j) * s; float x = clamp(-p.x / L, 0., 1.), n = texture2D(uNoise, vec2(p.x * .29 + uTime * 3.4 + vA.w, (p.y + p.z * .7) * .85 + vA.w * 3.1)).r; // the gas streams back through the volume
          float w = R * mix(.30, .74, smoothstep(0., .20, x)) * pow(1. - x, .62) * max(.12, 1. + (n * 1.05 - .55) * vC.w) * (1. - .56 * vD.w) + .012; vec2 q = p.yz - stray(x, p.x), h = strand(x, p.x), q1 = q - h, q2 = q + h; float g = (vD.w < .01 ? exp(-dot(q, q) / (w * w)) : (exp(-dot(q1, q1) / (w * w)) + exp(-dot(q2, q2) / (w * w))) * .8) * smoothstep(.0, .5, (1. - x) * 1.45 - (1. - n) * .95 * min(vC.w, 1.2)) * s; body += g; tip += g * x; }
        float t0 = clamp(-b / a, 0., t); vec3 p0 = o + d * t0; float x0 = clamp(-p0.x / L, 0., 1.), wc = R * (.20 * pow(1. - x0, .8) + .012); vec2 sd = vec2(-d.z, d.y) / sqrt(a), sh = strand(x0, p0.x); float u0 = dot(p0.yz - stray(x0, p0.x), sd), uh = dot(sh, sd), core = (vD.w < .01 ? exp(-u0 * u0 / (wc * wc)) : .65 * (exp(-sq((u0 - uh) / wc)) + exp(-sq((u0 + uh) / wc)))) * exp(-x0 * 1.3) * smoothstep(1., .5, x0) * min(wc / sqrt(a), .42) * vD.x; // white hot along the axis, or along both strands
        float dia = 0.; for (int k = 0; k < 6; k++){ float f = float(k), xk = -(.24 + f * (.40 + .05 * f)) * (1. + .012 * sin(uTime * 83. + f * 2.1 + vA.w)), tk = (xk - o.x) / d.x; if (tk < 0. || tk > t) continue; vec3 pk = o + d * tk; float wk = R * (.21 - .018 * f), q = dot(pk.yz, pk.yz) / (wk * wk); dia += exp(-q * 1.3) * (1. - f * .11) * smoothstep(.86, .40, -xk / L) * vD.y; } // shock diamonds
        float cool = clamp(vB.b - vB.r + .5, 0., 1.); vec3 col = mix(vB.rgb, vC.rgb, smoothstep(.40, .92, tip / max(body, 1e-4))), e = col * body * 9. + (vB.rgb * 1.1 + mix(vec3(.34, .24, .12), vec3(.16, .26, .30), cool)) * core * 20. + (vB.rgb * .5 + mix(vec3(.86, .60, .30), vec3(.60, .72, .74), cool)) * dia * 6.5;
        e = min(e * vA.x * (1. + 1.8 * vB.w), vec3(40.)); float qm = dot(p0.yz, p0.yz) / (R * R); gl_FragColor = vec4(e, smoothstep(.12, .5, exp(-qm * 4.2) * smoothstep(1., .45, x0) * vA.x * 1.3)); }` }), n); this.m.frustumCulled = false; this.m.renderOrder = 26; scene.add(this.m); this.z = new THREE.Matrix4().makeScale(0, 0, 0);
  }
  set(k, m, p, len, rad, seed, c, ign, f) { this.m.setMatrixAt(k, m); const i = k * 4, A = this.A.array, B = this.B.array, C = this.C.array, D = this.D.array; C[i] = f.t[0]; C[i + 1] = f.t[1]; C[i + 2] = f.t[2]; C[i + 3] = f.rip; D[i] = f.core; D[i + 1] = f.dia; D[i + 2] = f.zap; D[i + 3] = f.twist; A[i] = p; A[i + 1] = len; A[i + 2] = rad; A[i + 3] = seed; B[i] = c[0]; B[i + 1] = c[1]; B[i + 2] = c[2]; B[i + 3] = ign; if (p > 0.004) this.on = 2; }
  off(k) { this.A.array[k * 4] = 0; }
  flush() { this.m.visible = this.on > 0; if (this.on > 0) { this.on--; this.m.instanceMatrix.needsUpdate = this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = this.D.needsUpdate = true; } }
}

// Flares at the nozzles and rings that race outwards. Slots 0..cars-1 are the flares.
class Rings {
  constructor(scene, cars, n = 14) {
    this.n = cars + n; this.f = cars; this.i = 0; this.r = Array.from({ length: n }, () => ({ t: 1, T: 1 })); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const D = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.P = D('iP'); this.N = D('iN'); this.C = D('iC'); g.instanceCount = this.n; // iP: place, size. iN: axis of a ring, progress (below 0: a flare). iC: colour, thickness
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, ...MARK, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 iP, iN, iC; varying vec2 vQ; varying vec4 vC; varying float vK, vD; void main(){ vQ = position.xy; vC = iC; vK = iN.w; vec4 m; if (iN.w < 0.) { m = viewMatrix * vec4(iP.xyz, 1.); m.xy += position.xy * vec2(2.4, 1.) * iP.w; m.z += .25; } else { vec3 a = normalize(abs(iN.y) > .9 ? vec3(1., 0., 0.) : cross(iN.xyz, vec3(0., 1., 0.))), b = cross(iN.xyz, a); m = viewMatrix * vec4(iP.xyz + (a * position.x + b * position.y) * iP.w, 1.); } vD = -m.z; gl_Position = iP.w > .001 ? projectionMatrix * m : vec4(2., 2., 2., 1.); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec2 vQ; varying vec4 vC; varying float vK, vD; float iKs(float k, float w){ return w < .08 ? smoothstep(0., .35, k) * smoothstep(1., .7, k) : (1. - k) * (1. - k); } /* thin rings close in, thick ones race away */ void main(){ float r = length(vQ); vec3 c;
        if (vK < 0.) { vec2 q = vQ * vec2(2.4, 1.); float l = length(q); c = vC.rgb * (exp(-l * l * 5.5) * .55 + exp(-l * 9.) * 1.5 + exp(-abs(q.y) * 34.) * exp(-q.x * q.x * 1.6) * .7) * smoothstep(1., .5, abs(vQ.x)) * smoothstep(1., .5, abs(vQ.y)); }
        else { if (r > 1.) discard; float a = atan(vQ.y, vQ.x) * .159155, n = texture2D(uNoise, vec2(a * 2., vK * .22 + vC.a)).r, w = vC.a * (.35 + 1.1 * n), e = (r - (1. - vC.a * 1.5)) / w; c = vC.rgb * (exp(-e * e * 2.) + .16 * smoothstep(.1, .95, r) * n * step(r, 1. - vC.a)) * (iKs(vK, vC.a)) * smoothstep(1., .96, r); }
        c *= smoothstep(.7, 3.2, vD); gl_FragColor = vec4(c, vK < 0. ? 0. : smoothstep(.10, .6, max(c.r, max(c.g, c.b)))); }` })); this.m.frustumCulled = false; this.m.renderOrder = 29; scene.add(this.m); this.live = 0;
  }
  flare(i, x, y, z, s, c, k) { const q = i * 4, P = this.P.array, C = this.C.array; P[q] = x; P[q + 1] = y; P[q + 2] = z; P[q + 3] = k > 0.01 ? s : 0; this.N.array[q + 3] = -1; C[q] = c[0] * k; C[q + 1] = c[1] * k; C[q + 2] = c[2] * k; if (k > 0.01) this.live = 2; }
  // x y z, velocity, axis, from and to radius, seconds, colour, brightness, thickness of the line
  add(x, y, z, vx, vy, vz, nx, ny, nz, r0, r1, T, c, k, w = 0.12) { const o = this.r[(this.i = (this.i + 1) % this.r.length)]; Object.assign(o, { x, y, z, vx, vy, vz, nx, ny, nz, r0, r1, T, t: 0, c, k, w }); }
  clear() { for (const o of this.r) o.t = o.T; for (let i = 0; i < this.f; i++) this.P.array[i * 4 + 3] = 0; this.live = 2; }
  flush(dt) {
    const P = this.P.array, N = this.N.array, C = this.C.array; this.r.forEach((o, k) => { const q = (this.f + k) * 4; if (o.t >= o.T) { P[q + 3] = 0; return; } o.t += dt; const u = clamp(o.t / o.T), e = 1 - (1 - u) * (1 - u); o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; P[q] = o.x; P[q + 1] = o.y; P[q + 2] = o.z; P[q + 3] = u < 1 ? lerp(o.r0, o.r1, e) : 0; N[q] = o.nx; N[q + 1] = o.ny; N[q + 2] = o.nz; N[q + 3] = u; C[q] = o.c[0] * o.k; C[q + 1] = o.c[1] * o.k; C[q + 2] = o.c[2] * o.k; C[q + 3] = o.w; this.live = 2; });
    this.m.visible = this.live > 0; if (this.live > 0) { this.live--; this.P.needsUpdate = this.N.needsUpdate = this.C.needsUpdate = true; }
  }
}

// Ribbons of points left behind by the rear tyres. Two become sheets of water that rise, fan out and tear; two stay on the road as light.
const NODES = 26, F = 16; // floats per point: place, time | outward x z, strength, ribbon | colour, height | drift of the water x z, spare
class Wake {
  constructor(scene, cars) {
    this.R = cars * 4; const n = this.R * NODES, a = (this.a = new Float32Array((n + 1) * F)); this.at = new Float32Array(this.R).fill(-9); for (let i = 0; i <= n; i++) { a[i * F + 3] = -99; a[i * F + 7] = i < n ? Math.floor(i / NODES) : -9; }
    const g = new THREE.InstancedBufferGeometry(), V = [], ix = [], rows = 4; for (let r = 0; r < rows; r++) for (const x of [0, 1]) V.push(x, r / (rows - 1), 0); for (let r = 0; r < rows - 1; r++) { const q = r * 2; ix.push(q, q + 1, q + 3, q, q + 3, q + 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(ix);
    this.b = new THREE.InstancedInterleavedBuffer(a, F, 1).setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 4; i++) { g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.b, 4, i * 4)); g.setAttribute('b' + i, new THREE.InterleavedBufferAttribute(this.b, 4, F + i * 4)); } g.instanceCount = n; // every piece joins a point and the next one
    this.u = { uCar: { value: new THREE.Vector3() } }; this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...this.u }, ...PRE, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `uniform float uTime; uniform vec3 uCar; attribute vec4 a0, a1, a2, a3, b0, b1, b2, b3; varying vec4 vC, vS; varying vec3 vP; varying float vM; void main(){
        float x = position.x, row = position.y, mk = step(1.5, mod(a1.w, 4.)), life = mk > .5 ? 1.35 : .56; vec4 q = mix(a0, b0, x), o = mix(a1, b1, x), c = mix(a2, b2, x), w = mix(a3, b3, x); float age = max(uTime - q.w, 0.), k = age / life, e = o.z;
        if (abs(a1.w - b1.w) > .5 || uTime - a0.w > life || max(a1.z, b1.z) < .004) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 p = q.xyz; if (mk > .5) { p.xz += o.xy * (row * 2. - 1.) * c.w * (1. + k * .35); p.y += .03; }
        else { float up = 1. - exp(-age * 24.), fan = 1. - exp(-age * 8.); p.xz += w.xy * (1. - exp(-age * 3.2)) / 3.2 + o.xy * (.04 + (.16 + .95 * row * row) * fan * c.w); p.y += .01 + max(c.w * row * up * 1.2 - age * age * 4.2 * row, 0.); } // thrown up at once, then carried along, leaning out and falling
        vec4 m = viewMatrix * vec4(p, 1.); if (mk < .5) { e *= smoothstep(1.4, 4.6, -m.z); vec3 ab = uCar - cameraPosition, ap = p - cameraPosition; float h = clamp(dot(ap, ab) / max(dot(ab, ab), .01), 0., 1.); e *= mix(.18, 1., smoothstep(.45, 1.5, length(ap - ab * h))); } // never hides the player's car
        vC = c; vS = vec4(q.w, row, k, e); vP = p; vM = mk; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `${COMMON} varying vec4 vC, vS; varying vec3 vP; varying float vM; void main(){ float k = vS.z, row = vS.y, e = vS.w; if (k >= 1. || e < .003) discard;
        if (vM > .5) { float q = abs(row * 2. - 1.), n = texture2D(uNoise, vec2(vS.x * .37, row * .34 + vC.w * 2.)).a, l = smoothstep(.44, .78, n), f = (1. - k) * (1. - k), w = fwidth(q) + .001; // a bundle of fine lines between two bright edges
          vec3 c = vC.rgb * (exp(-sq((q - .80) / max(.07, w))) * min(1., .07 / w) * 2.5 + smoothstep(1., .5, q) * (.10 + 1.5 * l)) * (.55 + 1.5 * exp(-k * 9.)) + (vC.rgb + .3) * exp(-k * 90.) * smoothstep(.9, .2, q) * 2.; gl_FragColor = vec4((atmos(c * f * e * 2.2, vP) - atmos(vec3(0.), vP)), 0.); return; }
        float n = texture2D(uNoise, vec2(vS.x * 3.1, row * .55 - k * .9)).r, m = texture2D(uNoise, vec2(vS.x * 2.3 + .3, row * 2.1 - k * 1.9)).a, er = .40 + .74 * sqrt(k), h = (1. - row) * .52 + n * .86 + (m - .5) * 1.1;
        float a = smoothstep(er, er + .46, h) * smoothstep(0., .20, row) * smoothstep(1., .66, row) * (1. - k), bead = smoothstep(.56, .80, m) * smoothstep(.2, .55, row) * smoothstep(1., .85, row) * (1. - k) * smoothstep(er - .42, er, h); // torn into strands, with drops flying off them
        vec3 v = normalize(vP - cameraPosition), c = uHor * (1.35 + 1.0 * n) + uSunCol * pow(max(dot(v, uSunDir), 0.), 4.) * .11 + uFlash * .5; c = atmos(c, vP) + vC.rgb * (exp(-row * 2.4) * 2.0 + .22 + bead * 1.6) * (1. - k) * (1. - k); // sky light outside, the glow of the tyres within
        a = clamp((a * .50 + bead * .42) * e, 0., .85); gl_FragColor = vec4(c * a, a * .72); }` })); this.m.frustumCulled = false; this.m.renderOrder = 27; scene.add(this.m); this.live = 0;
  }
  put(r, t, x, y, z, sx, sz, e, c, g, h, vx, vz) {
    const a = this.a, o = r * NODES * F; if (Math.abs(a[o] - x) + Math.abs(a[o + 2] - z) > 16) this.kill(r); if (t - this.at[r] >= ((r & 3) > 1 ? 0.052 : 0.022)) { a.copyWithin(o + F, o, o + (NODES - 1) * F); this.at[r] = t; } // now and then the head becomes a fixed point
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = t; a[o + 4] = sx; a[o + 5] = sz; a[o + 6] = e; a[o + 7] = r; a[o + 8] = c[0] * g; a[o + 9] = c[1] * g; a[o + 10] = c[2] * g; a[o + 11] = h; a[o + 12] = vx; a[o + 13] = vz; if (e > 0.004) this.live = 90;
  }
  kill(r) { const o = r * NODES * F; for (let i = 0; i < NODES; i++) { this.a[o + i * F + 3] = -99; this.a[o + i * F + 6] = 0; } }
  clear() { for (let r = 0; r < this.R; r++) this.kill(r); this.live = 2; }
  flush() { this.m.visible = this.live > 0; if (this.live > 0) { this.live--; this.b.needsUpdate = true; } }
}

const texel = (x) => { const s = Math.sin(Math.floor(x) * 127.1) * 43758.5453; return s - Math.floor(s); }; // a cheap flicker: another random level every step

export class Blaze {
  foam(t, k) { const w = 0.75 * Math.min(1, k), f = (this.fo ||= [0, 0, 0]); for (let i = 0; i < 3; i++) f[i] = t[i] * (1 - w) + FOAM[i] * w; return f; }
  constructor(scene, cars) { this.jets = new Jets(scene, cars); this.rings = new Rings(scene, cars + 1); this.sun = cars; /* one light more: the late car as it wakes */ this.wake = new Wake(scene, cars); this.bolts = new Bolts(scene); this.aura = new Aura(scene, cars); this.t = Array.from({ length: cars }, () => new THREE.Matrix4()); this.c = [0, 0, 0]; }
  clear() { this.rings.clear(); this.wake.clear(); this.bolts.clear(); }
  hide(i) { this.aura.off(i); this.aura.on = 2; for (let k = 0; k < 4; k++) this.jets.off(i * 4 + k); this.jets.on = 2; this.rings.flare(i, 0, 0, 0, 0, PLASMA, 0); for (let k = 0; k < 4; k++) this.wake.kill(i * 4 + k); }
  flush(dt) { this.jets.flush(); this.rings.flush(dt); this.wake.flush(); this.bolts.flush(dt); this.aura.flush(dt); }

  // One car, one frame. wet: 0..1, far: distance to the lens
  car(i, c, dt, dist, wet, pool, R) {
    const m = c.m.elements, B = c.jet || 0, v = Math.abs(c.v), s = (c.fxs ||= { ign: 0, pop: 0, tint: [0, 0, 0], glow: 0, slide: 0, sp: 0, em: 0, air: 0, ring: 0, burst: PLASMA, big: 1, choke: 0, f: {}, volt: 0, shed: 0, lit: [0, 0, 0], v1: 0, v2: 0, v3: 0 }), fl = flame(c, s.f), FC = fl.c, now = U.uTime.value, seen = 1 - (c.ghost || 0), vx = Math.cos(c.psi) * c.v, vz = Math.sin(c.psi) * c.v;
    const at = (x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]], ex = c.body.ex, X = c.body.S, near = dist < 95;
    for (const e of c.evs) {
      if (e === 'boost' || e === 'launch') { s.ign = 1; const go = e === 'launch' ? clamp((c.P.lau.a * c.P.lau.T) / 60, 0.7, 2) : 1; s.big = Math.max(s.big, go); if (near) { const q = at(ex[0][0] - 0.3, ex[0][1], 0), W = [FC[0] * 0.7 + 0.3, FC[1] * 0.7 + 0.3, FC[2] * 0.7 + 0.3]; this.rings.add(q[0], q[1], q[2], vx * 0.93, 0, vz * 0.93, m[0], m[1], m[2], 0.25, 2.3 * go, 0.32 * go, W, 1.7, 0.10); if (go > 1.5) { this.rings.add(q[0], q[1], q[2], vx, 0, vz, m[0], m[1], m[2], 0.2, 6.5, 0.6, FC, 1.8, 0.18); this.rings.add(c.x, c.y + 0.1, c.z, vx, 0, vz, 0, 1, 0, 0.8, 8, 0.7, W, 1.3, 0.13); } for (let k = 0; k < 16 * go; k++) this.ember(pool, R, at(ex[k % ex.length][0] - 0.4, ex[0][1], ex[k % ex.length][2]), vx, vz, FC, 9 * go); } }
      if (e === 'wake' && c.isPlayer) for (const r of [7, 4.4]) this.rings.add(c.x, c.y + 0.5, c.z, vx, 0, vz, m[0], m[1], m[2], r, 0.7, 0.085, [1, 0.8, 0.45], 1.5, 0.07); // the breath drawn in
      if ((e === 'burst' || (e === 'wake' && !c.isPlayer)) && dist < 230) { s.shed = 1; s.gleam = 1; const G = [1.0, 0.62, 0.16]; this.rings.add(c.x, c.y + 0.15, c.z, vx * 0.8, 0, vz * 0.8, 0, 1, 0, 1.5, 24, 1.15, G, 3.2, 0.2); for (let k = 0; k < 70; k++) { const X_ = 2.4 - R() * 4.6, e_ = R() < 0.5 ? -1 : 1, u = 3 + R() * 9, q_ = at(X_, 0.4 + R() * 0.8, e_ * 0.9), old = R() < 0.45; pool.emit(q_[0], q_[1], q_[2], vx * (0.55 + R() * 0.35) + m[8] * e_ * u, 2 + R() * 7, vz * (0.55 + R() * 0.35) + m[10] * e_ * u, 0.4 + R() * 0.6, 0.03 + R() * 0.03, 0.01, old ? 1.5 : 26, old ? 11 : 13, old ? 8 : 2.5, 1, 4, 13, 0.7); } /* the old skin flies off in flakes */ this.rings.add(c.x, c.y + 0.12, c.z, vx * 0.98, 0, vz * 0.98, 0, 1, 0, 0.8, 11, 0.95, G, 2.6, 0.16); this.rings.add(c.x, c.y + 0.6, c.z, vx, 0, vz, m[0], m[1], m[2], 0.6, 5.2, 0.7, G, 2.0, 0.10); this.rings.add(c.x, c.y + 0.6, c.z, vx * 0.9, 0, vz * 0.9, m[0], m[1], m[2], 0.4, 3.2, 0.5, [1, 0.92, 0.7], 1.6, 0.07); for (let k = 0; k < 46; k++) { const a = (k / 46) * 6.283, u = 7 + R() * 11; pool.emit(c.x, c.y + 0.4 + R() * 0.7, c.z, vx + Math.cos(a) * u, 2 + R() * 7, vz + Math.sin(a) * u, 0.4 + R() * 0.5, 0.026 + R() * 0.02, 0.008, 24, 13 + R() * 5, 3, 1, 4, 12, 0.5); } }
      if ((e === 'leap' || (e === 'wake' && !c.isPlayer)) && dist < 230) { s.ign = 1; s.big = 2.3; this.rings.add(c.x + m[0] * 3, c.y + 0.7, c.z + m[2] * 3, vx * 1.12, 0, vz * 1.12, m[0], m[1], m[2], 0.5, 8.5, 0.55, [1, 0.86, 0.6], 2.6, 0.12); this.rings.add(c.x - m[0] * 2.4, c.y + 0.6, c.z - m[2] * 2.4, vx * 0.9, 0, vz * 0.9, m[0], m[1], m[2], 0.3, 5, 0.45, [1.0, 0.62, 0.16], 2.4, 0.14); } // only now the jets fire: until then the new skin is in full view
      if (e === 'shift') s.pop = 0.5;
      if (e === 'hook' && near) { const G = [1.0, 0.42, 0.06], q = at(X.ax[0], 0, -c.dr * 0.8); this.rings.add(c.x, c.y + 0.09, c.z, vx, 0, vz, 0, 1, 0, 1.0, 3.6, 0.42, G, 2.2, 0.10); for (let k = 0; k < 12; k++) this.spark(pool, R, c, q, vx, vz, m, G); } // the braked slide takes hold: orange, like the paint before its bends
      if (e === 'tier' && near) { const T = TIDE[c.tier], q = at(X.ax[1], 0, -c.dr * 0.8); this.rings.add(q[0], c.y + 0.08, q[2], vx * 0.97, 0, vz * 0.97, 0, 1, 0, 0.3, 1.5 + c.tier * 0.55, 0.34, T, 2.4, 0.16); for (let k = 0; k < 10 + c.tier * 5; k++) this.spark(pool, R, c, q, vx, vz, m, T); }
      if (e === 'exit') { s.burst = TIDE[c.tier || 1]; if (near) { const q = at(ex[0][0] - 0.2, ex[0][1], 0); this.rings.add(q[0], q[1], q[2], vx * 0.94, 0, vz * 0.94, m[0], m[1], m[2], 0.2, 1.2 + c.tier * 0.45, 0.32, s.burst, 1.1 + c.tier * 0.5, 0.12); } }
      if (e === 'land' && near && c.landed > 0.12) { const T = [0.45, 0.85, 0.85]; this.rings.add(c.x, c.y + 0.12, c.z, vx * 0.9, 0, vz * 0.9, 0, 1, 0, 1.2, 4.5 + 4 * c.landed, 0.5, T, 0.55 + 0.5 * wet, 0.14); }
    }
    s.ign = Math.max(0, s.ign - dt * 3.4); s.pop = Math.max(0, s.pop - dt * 6); s.big = damp(s.big, c.rush > 0 ? clamp((c.P.lau.a * c.P.lau.T) / 60, 0.8, 1.6) : 1, c.rush > 0 ? 9 : 2.5, dt);
    // jets: each car's own fire for the boost, the colour of the slide for the kick out of a bend
    const kick = c.dr ? 0 : c.kick * 0.85, hot = c.chg > c.P.lau.hi, tired = c.id === 'squall' ? 4 * (c.turn || 0) * (1 - (c.turn || 0)) * smooth(0.02, 0.3, B) * (texel(now * 9 + i * 3.7) > 0.62 ? 0.55 : 0) : 0, idle = c.chg > 0.06 ? (hot ? (texel(now * 17 + i) > 0.45 ? 0.62 : 0.06) : 0.10 + 0.34 * smooth(0.1, c.P.lau.lo, c.chg)) : c.burnout > 0 ? (texel(now * 15 + i) > 0.5 ? 0.7 * clamp(c.burnout * 2) : 0) : 0; s.choke = damp(s.choke, hot || c.burnout > 0 ? 1 : 0, 14, dt);
    const p = Math.max(B * (1 - tired), kick, s.pop * 0.8, idle) * seen, q = B > 0.02 || s.pop > kick ? clamp(B * 1.6 + s.pop) : 0, col = this.c, n = ex.length; for (let k = 0; k < 3; k++) col[k] = lerp(lerp(s.burst[k], FC[k], kick > 0.05 ? q * (1 - 0.55 * kick) : 1), CHOKE[k], s.choke);
    const one = n === 1, wide = one ? 1.4 : 1, wild = B > 0.05 ? 1 : 0.5, len = (1.1 * wild + 2.3 * p + 1.6 * s.ign * s.ign) * (one ? 1.15 : 1) * lerp(1, fl.l, wild) * (0.35 + 0.65 * s.big) * (0.95 + 0.05 * Math.sin(now * 61 + i)), rad = (0.24 + 0.15 * p + 0.12 * s.ign) * wide * fl.r * (0.6 + 0.4 * s.big);
    for (let k = 0; k < 4; k++) { if (k >= n || p < 0.005) { this.jets.off(i * 4 + k); continue; } const e = ex[k]; this.jets.set(i * 4 + k, this.t[i].copy(c.m).multiply(this._m.makeTranslation(e[0] + 0.03, e[1], e[2])), p, k > 1 ? len * 0.8 : len, rad, i * 1.7 + k * 0.63, col, s.ign * 0.8, fl); }
    { const e = at(ex[0][0] - 0.25, ex[0][1], 0); this.rings.flare(i, e[0], e[1], e[2], 0.95 + 0.5 * s.ign + 0.25 * p, col, p * (0.75 + 2.2 * s.ign * s.ign + 0.12 * Math.sin(now * 47 + i * 2))); }
    if (p > 0.35 && near) { s.em += dt * 46 * p; while (s.em > 1) { s.em--; const e = ex[(R() * ex.length) | 0]; this.ember(pool, R, at(e[0] - 0.5 - R() * len * 0.5, e[1], e[2]), vx, vz, col, 3); } }
    this.volts(i, c, s, dt, dist, p, len, pool, R, vx, vz, at); this.aura.car(i, c, s, dt, dist, pool, this.rings, R, vx, vz, at, this.calm);
    // the slide: colour and strength follow the charge
    const on = c.dr && !c.air ? 1 : 0, T = TIDE[on ? c.tier : 0], hard = clamp(Math.abs(c.beta) * 2.4); s.slide = damp(s.slide, on ? 0.35 + 0.65 * hard : 0, on ? 9 : 5, dt); s.glow = damp(s.glow, on ? 0.35 + 0.35 * c.tier : 0, on ? 10 : 4, dt); if (on || s.glow > 0.02) for (let k = 0; k < 3; k++) s.tint[k] = on ? damp(s.tint[k], T[k], 12, dt) : s.tint[k];
    if (dist < 230) { const rx = m[8], rz = m[10], h = Math.hypot(rx, rz) || 1, lift = c.air ? 0 : 1, way = c.dr || Math.sign(c.beta) || 1, run = wet * smooth(16, 72, v);
      for (let k = 0; k < 2; k++) { const e = k ? 1 : -1, outer = e === -way ? 1 : 0.42, wash = s.mist && e === s.side ? s.mist : 0, fan = c.hook ? wash : 0, /* the braked slide of 白浪 throws a real sheet of water off the outer tyre */ x = X.ax[1], z = e * 0.80, wx = c.x + m[0] * x + rx * z, wz = c.z + m[2] * x + rz * z, wy = c.y + (c.fs || 0) * x + (c.rs || 0) * z;
        const str = lift * seen * clamp(run * (0.24 + 0.34 * B) + s.slide * outer * (0.45 + 0.75 * wet) + 0.32 * wash) * (1 + 0.9 * fan), hi = 0.30 + 0.34 * run + 0.30 * B * wet + 1.05 * s.slide * outer + 0.45 * wash + 0.38 * fan;
        this.wake.put(i * 4 + k, now, wx, wy, wz, (rx / h) * e, (rz / h) * e, str, fan > 0.02 ? this.foam(s.tint, fan) : s.glow > 0.03 ? s.tint : col, s.glow > 0.03 ? s.glow * 1.5 * (0.5 + 0.5 * outer) : B * 0.55, hi, vx * 0.62, vz * 0.62);
        this.wake.put(i * 4 + 2 + k, now, wx, wy, wz, rx / h, rz / h, lift * seen * s.glow * (c.isPlayer ? 1 : 0.6), s.tint, 1, 0.13 + 0.025 * c.tier, 0, 0); } }
    if (on && c.tier && near) { s.sp += dt * (40 + 55 * c.tier) * (c.isPlayer ? 1 : 0.45); const q = at(X.ax[1] - 0.2, 0.06, -c.dr * 0.86); while (s.sp > 1) { s.sp--; this.spark(pool, R, c, q, vx, vz, m, T); } }
    // in the air: light streams in, rings close around the car, and the tank fills
    if (c.air && c.airT > 0.06 && c.energy < 0.995 && dist < 70) { const C = AIR; s.air += dt * 110; while (s.air > 1) { s.air--; const a = R() * 6.283, b = R() * 2 - 1, r = 2.6 + R() * 1.8, l = 0.22 + R() * 0.14, w = Math.sqrt(1 - b * b), dx = Math.cos(a) * w * r, dy = b * r * 0.8, dz = Math.sin(a) * w * r, k = 0.84 / l; pool.emit(c.x + dx, c.y + 0.6 + dy, c.z + dz, vx - dx * k, c.vy - dy * k, vz - dz * k, l, 0.020, 0.052, C[0] * 15 + 1, C[1] * 15 + 1, C[2] * 15 + 1, 1, 4, 0, 0); }
      s.ring -= dt; if (s.ring <= 0) { s.ring = 0.17; this.rings.add(c.x, c.y + 0.55, c.z, vx, c.vy, vz, m[0], m[1], m[2], 3.5, 0.75, 0.34, C, 1.0, 0.07); } } else s.ring = 0;
    return s;
  }
  // Lightning. The sprinter bursts into it the moment it leaves the line, then leaks a thin arc now and then for as long as it is fresh; the late car is wrapped in gold while it wakes.
  volts(i, c, s, dt, dist, p, len, pool, R, vx, vz, at) {
    const L = s.lit, B = this.bolts, now = U.uTime.value, ex = c.body.ex, near = dist < (c.isPlayer ? 60 : 48), own = c.isPlayer ? 1 : dist < 24 ? 0.5 : 0.28, q = B.q * own; L[0] = L[1] = L[2] = s.volt = 0; s.shed = Math.max(0, s.shed - dt * 0.8); s.gleam = (s.gleam || 0) > 0.01 ? s.gleam * Math.exp(-dt * 5.5) : 0;
    if (c.isPlayer) { const z = s.gleam; this.rings.flare(this.sun, c.x, c.y + 0.75, c.z, 3.6 + 5.0 * (1 - z), [1.0, 0.47, 0.045], 5.6 * z * (this.calm ? 0.3 : 1)); } /* gold bursts out of the bodywork and is gone in half a second */
    if (c.id === 'squall' && dist < 120) {
      const k = 1 - (c.turn || 0); if (k < 0.03 || !(c.clock > 0)) return; /* nothing before the lights go out */ const go = c.rush > 0 ? clamp(c.rush * 1.6) * (0.5 + 0.5 * (c.rushQ || 0)) : 0, a = Math.max(go, 0.10 * (c.boosting || 0) * k), g = texel(now * 7.3 + i * 5.1), leak = k * (0.45 + 0.95 * g * g), fl = 0.45 + 0.55 * texel(now * 27 + i * 3.3), jolt = (c.boosting || 0) * k * (1 - go) * own; /* Shift: more of it, most in the flames */
      s.volt = (leak * 0.02 + a * (go > 0.05 ? 1 : 0.3)) * fl; const l = (leak * 0.10 + a * 1.25) * fl; L[0] = 0.42 * l; L[1] = 0.07 * l; L[2] = l; if (!near) return;
      s.v1 = Math.min(6, s.v1 + dt * (leak * LEAK * own + a * 46 * q + jolt * 9)); while (s.v1 > 1) { s.v1--; B.crawl(c, R, 0.5 + 0.85 * a + 0.15 * jolt, VIOLET, a > 0.4 ? 4 : 2, 0.045 + 0.055 * a); }
      if (!c.air) { s.v2 = Math.min(4, s.v2 + dt * (leak * LEAK * 0.14 * own + a * 21 * q + jolt * 3)); while (s.v2 > 1) { s.v2--; B.ground(c, R, 0.5 + 0.9 * a, VIOLET); } }
      if (p > 0.12) { s.v3 = Math.min(5, s.v3 + dt * p * (k * (15 + 81 * go) * q + jolt * 36)); while (s.v3 > 1) { s.v3--; B.jet(c, R, ex[(R() * ex.length) | 0], len * 1.05, 0.8 + 1.15 * go + 0.4 * jolt, VIOLET); } }
    } else if (c.id === 'rally' && c.woke && dist < 120) {
      const h = s.shed, fl = 0.6 + 0.4 * texel(now * 23 + i), l = (h * 0.85 + 0.10) * fl + 3.0 * s.gleam * (this.calm ? 0.4 : 1); L[0] = l; L[1] = 0.55 * l; L[2] = 0.12 * l; if (!near) return;
      s.v2 = Math.min(4, s.v2 + dt * (13 + 80 * h) * q); while (s.v2 > 1) { s.v2--; const e = at(1.6 - R() * 3.6, 0.45 + R() * 0.75, (R() < 0.5 ? -1 : 1) * (0.62 + R() * 0.36)), w = 0.74 + R() * 0.16; pool.emit(e[0], e[1], e[2], vx * w, 0.4 + R() * 1.8, vz * w, 0.25 + R() * 0.4, 0.016 + R() * 0.016, 0.004, 19, 10, 2.2, 0.9, 4, -1, 0.4); } // gold dust blown off the new skin
    }
  }
  spark(pool, R, c, q, vx, vz, m, T) { const e = -c.dr, u = 2 + R() * R() * 15, k = 0.62 + R() * 0.3, g = 13 + 14 * R(), hot = R() < 0.35 ? 9 : 1.2; pool.emit(q[0] + (R() - 0.5) * 0.3, q[1] + R() * 0.12, q[2] + (R() - 0.5) * 0.3, vx * k + m[8] * e * u + (R() - 0.5) * 3, 1.4 + R() * 6.6, vz * k + m[10] * e * u + (R() - 0.5) * 3, 0.26 + R() * 0.42, 0.018 + R() * 0.020, 0.007, T[0] * g + hot, T[1] * g + hot, T[2] * g + hot, 1, 4, 19, 0.4); }
  ember(pool, R, q, vx, vz, c, u) { const k = 0.55 + R() * 0.25, g = 5 + R() * 5, w = R() < 0.4; pool.emit(q[0], q[1], q[2], vx * k + (R() - 0.5) * u, (R() - 0.3) * u * 0.6, vz * k + (R() - 0.5) * u, 0.14 + R() * 0.26, 0.018 + R() * 0.018, 0.005, w ? 9 : c[0] * g + 0.6, w ? 2.6 : c[1] * g + 0.6, w ? 0.7 : c[2] * g + 0.6, 1, 4, 3, 0.8); }
  _m = new THREE.Matrix4();
}

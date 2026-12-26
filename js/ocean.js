// Storm sea, and the tsunami wall.
import * as THREE from 'three';
import { U, COMMON } from './gfx.js';
import { X0, Z0, CELL, NX, NZ } from './terrain.js';

export const W = { uAmp: { value: 1 }, uHgt: { value: null }, uFoam: { value: 1 } };
// direction x, z, wavelength, steepness
const WAVES = [[0.45, 0.89, 118, 0.075], [0.82, 0.57, 71, 0.075], [-0.2, 0.98, 43, 0.07], [0.6, -0.4, 27, 0.06], [0.2, 0.5, 16, 0.05]].map(([x, z, l, q]) => { const n = Math.hypot(x, z); return [x / n, z / n, (Math.PI * 2) / l, q]; });
const WGL = WAVES.map(([x, z, k, q]) => `gw(p, vec2(${x.toFixed(4)}, ${z.toFixed(4)}), ${k.toFixed(5)}, ${q.toFixed(4)}, a, o, dx, dz);`).join('\n');
const GERST = `void gw(vec2 p, vec2 d, float k, float q, float a, inout vec3 o, inout vec3 dx, inout vec3 dz){
  float w = sqrt(9.8 * k), f = k * dot(d, p) - w * uTime, c = cos(f), s = sin(f), A = q * a / k;
  o += vec3(d.x * A * c, A * s, d.y * A * c);
  dx += vec3(-d.x * d.x * q * a * s, d.x * q * a * c, -d.x * d.y * q * a * s); dz += vec3(-d.x * d.y * q * a * s, d.y * q * a * c, -d.y * d.y * q * a * s); }`;
export function seaHeight(x, z, t) { let y = 0; for (const [dx, dz, k, q] of WAVES) y += ((q * W.uAmp.value) / k) * Math.sin(k * (dx * x + dz * z) - Math.sqrt(9.8 * k) * t); return U.uSea.value + y; }

const HGT = `uniform sampler2D uHgt; uniform float uAmp, uFoam; float bed(vec2 p){ return texture2D(uHgt, (p - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / vec2(${(CELL * (NX + 1)).toFixed(1)}, ${(CELL * (NZ + 1)).toFixed(1)}) + vec2(${(0.5 / (NX + 1)).toFixed(6)}, ${(0.5 / (NZ + 1)).toFixed(6)})).r; }
float depthAt(vec2 p){ vec2 c = clamp(p, vec2(${(X0 + 4).toFixed(1)}, ${(Z0 + 4).toFixed(1)}), vec2(${(X0 + CELL * NX - 4).toFixed(1)}, ${(Z0 + CELL * NZ - 4).toFixed(1)})); return mix(uSea - bed(c), 60., smoothstep(0., 300., length(p - c))); }`;
export const WATER = `
  vec3 waterLight(vec3 N, vec3 V, vec3 body, float foam, vec3 foamCol, float thin){
    float nv = max(dot(N, V), 0.); float fr = .02 + .98 * pow(inv(nv), 5.); fr = min(fr, .9);
    vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 sk = skyGrad(R);
    float cl = texture2D(uNoise, R.xz / (R.y + .3) * .05 + uTime * .002).r; sk = mix(sk, uCloudDark * 1.4 + uHor * .16 + sk * .25, smoothstep(.36, .62, cl) * .75);
    float sp = max(dot(R, uSunDir), 0.); vec3 spec = uSunCol * (pow(sp, 420.) * 9. + pow(sp, 50.) * .45);
    float back = pow(max(dot(-V, normalize(uSunDir + N * .35)), 0.), 3.);
    vec3 sss = vec3(.05, .42, .36) * uSunCol * .20 * thin * (.25 + back * 2.4);
    vec3 c = mix(body + sss, sk, fr) + spec * (1. - foam) + uFlash * vec3(.05, .075, .09);
    vec3 fl = foamCol * (uHor * 1.5 + uZen * 1.1 + uSunCol * .13 * max(dot(N, uSunDir) * .7 + .4, 0.) + uFlash * .5);
    return mix(c, fl, foam); }`;

export class Ocean {
  constructor(scene, hgt) {
    W.uHgt.value = hgt;
    const N = 250, p = new Float32Array((N + 1) ** 2 * 3); let k = 0;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++, k += 3) { const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1, f = (t) => Math.sign(t) * (Math.abs(t) * 260 + Math.pow(Math.abs(t), 5.5) * 6800); p[k] = f(u); p[k + 2] = f(v); }
    const T = 6, pos = new THREE.BufferAttribute(p, 3), tiles = []; // the grid in tiles, so that the sea behind the camera costs nothing
    for (let b = 0; b < T; b++) for (let a = 0; a < T; a++) {
      const r = (q) => Math.round((q * N) / T), ix = []; for (let j = r(b); j < r(b + 1); j++) for (let i = r(a); i < r(a + 1); i++) { const q = j * (N + 1) + i; ix.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); }
      const g = new THREE.BufferGeometry(), at = (i, j) => [p[(j * (N + 1) + i) * 3], p[(j * (N + 1) + i) * 3 + 2]], [x0, z0] = at(r(a), r(b)), [x1, z1] = at(r(a + 1), r(b + 1)); g.setAttribute('position', pos); g.setIndex(ix);
      g.boundingBox = new THREE.Box3(new THREE.Vector3(x0 - 12, -9, z0 - 12), new THREE.Vector3(x1 + 12, 9, z1 + 12)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9999); tiles.push(g);
    }
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...U, ...W }, toneMapped: false,
      vertexShader: `uniform float uTime, uSea; ${HGT} ${GERST} varying vec3 vP, vN; varying float vJ, vD, vC;
        void main(){ vec2 p = position.xz + floor(cameraPosition.xz / 4.) * 4.; float d = depthAt(p); float cd = length(p - cameraPosition.xz);
          float a = uAmp * mix(.12, 1., smoothstep(1., 26., d)) * (1. - smoothstep(1400., 4200., cd) * .8);
          vec3 o = vec3(0.), dx = vec3(1., 0., 0.), dz = vec3(0., 0., 1.); ${WGL}
          vP = vec3(p.x + o.x, uSea + o.y, p.y + o.z); vN = normalize(cross(dz, dx)); vJ = dx.x * dz.z - dx.z * dz.x; vD = d; vC = o.y / max(uAmp, .3);
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: `${COMMON} ${HGT} ${WATER} uniform vec4 uFront; varying vec3 vP, vN; varying float vJ, vD, vC;
        void main(){ if (uFront.z * uFront.z + uFront.w * uFront.w > .1 && dot(vP.xz - uFront.xy, uFront.zw) < -24.) discard;
          vec3 V = normalize(cameraPosition - vP); float dist = length(cameraPosition - vP), fd = 1. / (1. + dist * .0032);
          vec2 q = vP.xz; vec4 a = texture2D(uNorm, q * .021 + uTime * vec2(.016, .021)), b = texture2D(uNorm, q * .057 - uTime * vec2(.03, -.012)), c = texture2D(uNorm, q * .19 + uTime * vec2(.05, .07));
          vec2 s = ((a.rg - .5) * .95 + (b.rg - .5) * .8 + (c.rg - .5) * .5) * fd;
          vec3 N = normalize(vN + vec3(s.x, 0., s.y));
          float depth = max(depthAt(vP.xz) + vC, -3.);
          vec3 body = mix(vec3(.018, .075, .072), vec3(.004, .021, .027), smoothstep(0., 22., depth)); body *= .4 + 2.6 * (uHor.g + uHor.b);
          float lace = 1. - mix(a.b, b.b, .5); float lace2 = texture2D(uNorm, q * .035 + s * .02).b;
          float crest = smoothstep(.62, .28, vJ) + smoothstep(1.1, 2.6, vC) * .5;
          float shore = exp(-max(depth, 0.) * .42) + smoothstep(.5, 1., sin(depth * .9 - uTime * 1.3 + a.b * 3.)) * exp(-max(depth, 0.) * .19) * .75;
          float foam = clamp(crest * (lace * 1.5 + .12) + shore * (1.35 - lace2 * .95) + (1. - lace2) * .16 * smoothstep(-.2, 1.6, vC), 0., 1.) * uFoam;
          foam = smoothstep(.12, .85, foam) * .92;
          vec3 col = waterLight(N, V, body, foam, vec3(.72, .78, .78), smoothstep(.1, 2.4, vC) * .9 + exp(-depth * .3) * .25);
          gl_FragColor = vec4(atmos(col, vP), 1.); }`,
    });
    this.mesh = new THREE.Group(); for (const g of tiles) { const m = new THREE.Mesh(g, this.mat); m.renderOrder = 5; m.frustumCulled = false; this.mesh.add(m); } scene.add(this.mesh);
  }
  follow(cam) { // the shader carries the grid along with the camera; here each tile is tested against the picture
    cam.updateMatrixWorld(); const c = cam.position, F = (this._f ||= new THREE.Frustum()).setFromProjectionMatrix((this._m ||= new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), o = (this._o ||= new THREE.Vector3()).set(Math.floor(c.x / 4) * 4, U.uSea.value, Math.floor(c.z / 4) * 4), b = (this._b ||= new THREE.Box3());
    for (const t of this.mesh.children) t.visible = F.intersectsBox(b.copy(t.geometry.boundingBox).translate(o));
  }
}

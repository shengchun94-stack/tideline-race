// Heightfield for coast, city shelf, lighthouse island and bay floor, shaped around the road.
import * as THREE from 'three';
import { pathA, pathB, Z, STEP } from './track.js';
import { fbm, noise2, ridged, smooth, lerp, clamp } from './util.js';
import { U, patch, toViewN } from './gfx.js';

export const X0 = -2040, Z0 = -780, CELL = 6, NX = 544, NZ = 352;
export const height = new Float32Array((NX + 1) * (NZ + 1));

// Road height and position along the southern coast, looked up by x.
const coastZ = new Float32Array(200), coastY = new Float32Array(200);
{
  for (let i = 0; i < 200; i++) { const x = -1000 + i * 8; let b = 1e9; for (let s = Z.city1 - 40; s < Z.causeway0 + 60; s += 4) { const j = Math.round(s / STEP), q = Math.abs(pathA.x[j] - x); if (q < b) { b = q; coastZ[i] = pathA.z[j]; coastY[i] = pathA.y[j]; } } }
}
const cl = (arr, x) => { const f = clamp((x + 1000) / 8, 0, 198.99), i = f | 0; return lerp(arr[i], arr[i + 1], f - i); };

function base(x, z) {
  const n = fbm(x * 0.0042, z * 0.0042, 4), n2 = fbm(x * 0.021 + 5, z * 0.021, 3);
  let h = -26 + n * 6 + n2 * 2.2 + Math.abs(noise2(x * 0.011, z * 0.026)) * 3;
  h = lerp(h, -66, Math.max(smooth(360, 640, -z), smooth(1540, 1800, -x)));
  // mainland shelf
  const dm = Math.min(x - 8, z + 132 + n2 * 14);
  h = lerp(h, 30.2, smooth(-7, 9, dm));
  // quay in front of the tide gate
  const q = Math.min(x + 168 + n2 * 5, 40 - x, z + 36 + n2 * 3, 50 - z + n2 * 4);
  h = lerp(h, 33.2, smooth(-9, 5, q));
  // southern cliffs and ridge
  const zc = cl(coastZ, x), yc = cl(coastY, x), w = smooth(-985, -900, x);
  const edge = z - (zc - 25 + n2 * 9);
  if (edge > -30 && x < 760) {
    const land = smooth(-9, 6, edge) * w;
    const up = smooth(8, 230, z - zc);
    const r = ridged(x * 0.0046 + 3, z * 0.0046, 5);
    h = lerp(h, Math.max(h, yc - 1 + n2 * 2 + up * (40 + r * 210)), land);
  }
  if (x > 560) { const t = smooth(600, 980, x + n * 60); h += t * (30 + 190 * ridged(x * 0.004, z * 0.004 + 9, 5)) * smooth(-140, 60, z); }
  // headland over the tunnel
  const hb = smooth(-590, -520, x) * (1 - smooth(-232, -168, x)) * smooth(430, 560, z + n * 40);
  h = lerp(h, Math.max(h, 104 + 60 * ridged(x * 0.008, z * 0.008, 4)), hb);
  // lighthouse island
  const dx = x + 1338, dz = z - 98, r = Math.hypot(dx, dz * 1.02) + n2 * 16 + n * 14;
  if (r < 260) { h = lerp(h, 19 + n2 * 3, 1 - smooth(142, 190, r)); h = lerp(h, 47, 1 - smooth(14, 62, Math.hypot(dx, dz) + n2 * 6)); }
  return h;
}

export function buildTerrain(scene) {
  // Road samples that the ground must meet, in a coarse hash.
  const H = new Map(), key = (x, z) => ((x + 4000) / 40 | 0) * 1000 + ((z + 4000) / 40 | 0);
  const add = (p, i) => { const k = key(p.x[i], p.z[i]); (H.get(k) || H.set(k, []).get(k)).push([p, i]); };
  for (let i = 0; i < pathA.n; i += 2) { const s = i * STEP; if (s > Z.bridge0 + 4 && s < Z.bridge1 - 4) continue; if (s > Z.tunnel0 + 10 && s < Z.tunnel1 - 10) continue; add(pathA, i); }
  for (let i = Math.round(Z.bFork / STEP); i < Z.bMerge / STEP; i += 2) add(pathB, i);
  const W = NX + 1;
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = X0 + i * CELL, z = Z0 + j * CELL; let h = base(x, z), b = 1e9, bp = null, bi = 0, b2 = 1e9, b2i = 0;
    const cx = (x + 4000) / 40 | 0, cz = (z + 4000) / 40 | 0;
    for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) { const l = H.get((cx + a) * 1000 + cz + c); if (l) for (const [p, k] of l) { const q = (x - p.x[k]) ** 2 + (z - p.z[k]) ** 2; if (q < b) { b = q; bp = p; bi = k; } if (p === pathB && q < b2) { b2 = q; b2i = k; } } }
    let wR = 0;
    if (bp) {
      const d = Math.sqrt(b), side = Math.sign((x - bp.x[bi]) * bp.rx[bi] + (z - bp.z[bi]) * bp.rz[bi]);
      const lim = bp.hw[bi] + 3.4, ry = bp.y[bi] + bp.ry[bi] * side * Math.min(d, lim) - 0.55;
      const bw = h > ry ? 46 : bp === pathB ? 30 : 17;
      wR = 1 - smooth(lim, lim + bw, d); h = lerp(h, ry, wR);
    }
    if (wR < 0.98) { const c = (1 - wR) * smooth(4, 30, h + 34); h += c * (ridged(x * 0.03, z * 0.03, 3) - 0.45) * 7; }
    if (b2 < 900) { // under the main deck the ground must also clear the bay ramp
      const B = pathB, d = Math.sqrt(b2), w = B.hw[b2i], side = Math.sign((x - B.x[b2i]) * B.rx[b2i] + (z - B.z[b2i]) * B.rz[b2i]), ry = B.y[b2i] + B.ry[b2i] * side * Math.min(d, w + 2) - 0.55; h = Math.min(h, lerp(ry, h, smooth(w + 6, w + 12, d)));
    }
    height[j * W + i] = h;
  }
  const N = 32, group = new THREE.Group(), mat = material();
  const nrm = (i, j, o, k) => { const g = (a, b) => height[clamp(b, 0, NZ) * W + clamp(a, 0, NX)]; const x = g(i - 1, j) - g(i + 1, j), z = g(i, j - 1) - g(i, j + 1), y = 2 * CELL, l = Math.hypot(x, y, z); o[k] = x / l; o[k + 1] = y / l; o[k + 2] = z / l; };
  const ix = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
  const index = new THREE.BufferAttribute(new Uint16Array(ix), 1);
  for (let cj = 0; cj < NZ / N; cj++) for (let ci = 0; ci < NX / N; ci++) {
    const p = new Float32Array((N + 1) ** 2 * 3), n = new Float32Array(p.length); let top = -1e9, k = 0;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++, k += 3) { const a = ci * N + i, b = cj * N + j, h = height[b * W + a]; top = Math.max(top, h); p[k] = X0 + a * CELL; p[k + 1] = h; p[k + 2] = Z0 + b * CELL; nrm(a, b, n, k); }
    if (top < -47) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(index); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 4; group.add(m); // after the city and the road, which hide most of it
  }
  scene.add(group);
  const half = new Uint16Array(height.length); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(height[i]);
  const tex = new THREE.DataTexture(half, NX + 1, NZ + 1, THREE.RedFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { group, tex, mat };
}

export function groundAt(x, z) {
  const f = clamp((x - X0) / CELL, 0, NX - 0.001), g = clamp((z - Z0) / CELL, 0, NZ - 0.001), i = f | 0, j = g | 0, u = f - i, v = g - j, W = NX + 1;
  return lerp(lerp(height[j * W + i], height[j * W + i + 1], u), lerp(height[(j + 1) * W + i], height[(j + 1) * W + i + 1], u), v);
}

function material() {
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff }), {
    key: 'terrain',
    fPars: `uniform mat4 uCut0, uCut1; uniform vec3 uCutSize; float tH, tWet, tPud;
      bool cut(mat4 m){ vec3 q = abs((m * vec4(vW, 1.)).xyz); return q.x < uCutSize.x && q.y < uCutSize.y && q.z < uCutSize.z; }
      vec3 bumpN(vec3 N, vec3 p, float h, float s){ s *= mix(.35, 1., step(20., uSSR)); /* the coarse pixels of the low setting would show as blocks */ vec3 dx = dFdx(p), dy = dFdy(p); float hx = dFdx(h) * s, hy = dFdy(h) * s; vec3 r1 = cross(dy, N), r2 = cross(N, dx); float dt = dot(dx, r1); return normalize(abs(dt) * N - sign(dt) * (hx * r1 + hy * r2)); }`,
    color: `if (cut(uCut0) || cut(uCut1)) discard;
      vec3 gN = normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz), aN = pow(abs(gN), vec3(5.)); aN /= aN.x + aN.y + aN.z;
      const mat2 RT = mat2(.799, .602, -.602, .799); // a second, turned copy of each layer hides the repeat
      vec4 big = texture2D(uNoise, vW.xz * .0037 + vW.y * .0021);
      vec4 t1 = texture2D(uNoise, vW.zy * .021) * aN.x + texture2D(uNoise, vW.xz * .021) * aN.y + texture2D(uNoise, vW.xy * .021) * aN.z;
      vec4 t2 = .5 * ((texture2D(uNoise, vW.zy * .117) + texture2D(uNoise, RT * vW.zy * .053 + .31)) * aN.x + (texture2D(uNoise, vW.xz * .117) + texture2D(uNoise, RT * vW.xz * .053 + .31)) * aN.y + (texture2D(uNoise, vW.xy * .117) + texture2D(uNoise, RT * vW.xy * .053 + .31)) * aN.z); t2 = clamp((t2 - .5) * 1.35 + .5, 0., 1.);
      vec2 hz = vec2(vW.z, vW.x) * .043 + big.r * .9; float frac_ = texture2D(uNoise, vec2(hz.x, vW.y * .010 + big.g * .2)).g * aN.x + texture2D(uNoise, vec2(hz.y, vW.y * .010 + big.g * .2)).g * aN.z + .55 * aN.y; // tall cracks
      float strata = texture2D(uNoise, vec2(vW.y * .033 + t1.r * .26 + big.b * .15, .37 + big.r * .3)).r, fineS = texture2D(uNoise, vec2(vW.y * .19 + t1.g * .5, .61 + big.g * .2)).r;
      float rk = strata * .55 + fineS * .30 + (frac_ - .5) * .55 + (t2.r - .5) * .75;
      vec3 rock = mix(vec3(.026, .030, .034), mix(vec3(.112, .106, .098), vec3(.098, .078, .062), smoothstep(.45, .7, big.r)), clamp(rk * 1.25 - .12, 0., 1.)) * (.42 + .8 * smoothstep(.12, .55, frac_)) * (.62 + .7 * t2.g);
      float seep = smoothstep(.56, .74, texture2D(uNoise, vec2(hz.x + hz.y, vW.y * .0035) * vec2(2.1, 1.)).r) * (1. - aN.y) * uWet; rock *= 1. - .45 * seep;
      rock = mix(rock, vec3(.022, .036, .014) * (.6 + .9 * t2.r), smoothstep(.32, .72, gN.y + (t1.g - .5) * .55 + (fineS - .5) * .25) * .85);
      vec3 grass = mix(vec3(.014, .026, .010), vec3(.062, .070, .024), clamp(t2.r + (big.r - .5) * .9, 0., 1.)) * (.6 + .8 * t1.g);
      float flatness = smoothstep(.66, .86, gN.y + (t1.r - .5) * .28);
      float bed = 1. - smoothstep(-3., 5., vW.y + (t1.r - .5) * 6.);
      vec3 c = mix(rock, grass, flatness * (1. - bed) * smoothstep(3., 11., vW.y));
      vec3 sand = mix(vec3(.105, .080, .052), vec3(.215, .168, .108), t2.r) * (.75 + .5 * t1.g);
      vec3 weed = mix(vec3(.020, .042, .024), vec3(.085, .030, .040), smoothstep(.45, .6, t1.a));
      vec3 bedc = mix(rock * 1.15, sand, smoothstep(.5, .85, gN.y + (t1.r - .5) * .3));
      bedc = mix(bedc, weed, smoothstep(.54, .66, t1.g * .6 + t2.r * .4) * .75);
      bedc = mix(bedc, vec3(.38, .13, .075), smoothstep(.71, .80, t2.g * .6 + t1.b * .4) * .5);
      c = mix(c, bedc, bed);
      float town = smoothstep(9., 16., vW.x) * (1. - smoothstep(640., 720., vW.x)) * smoothstep(-128., -122., vW.z) * (1. - smoothstep(480., 520., vW.z)) * smoothstep(.93, .985, gN.y) * (1. - smoothstep(40., 46., vW.y));
      town = max(town, smoothstep(-166., -160., vW.x) * step(vW.x, 16.) * step(-34., vW.z) * step(vW.z, 48.) * smoothstep(.93, .985, gN.y) * smoothstep(30., 32., vW.y));
      vec2 pv = abs(fract(vW.xz * .25) - .5); c = mix(c, vec3(.062, .066, .068) * (.55 + .7 * t2.r) * (1. - .5 * smoothstep(.47, .495, max(pv.x, pv.y))), town);
      tPud = smoothstep(.985, .998, gN.y) * smoothstep(.47, .37, t1.r) * max(bed, town * uWet);
      tWet = max(uWet * mix(.8, 1., town), bed * .92);
      c = mix(c, c * .55, tWet * .7); c = mix(c, vec3(.018, .024, .024), tPud);
      diffuseColor.rgb = c; tH = t2.r * .9 + t2.a * .16 + (strata * .5 + fineS * .55 + frac_ * 1.3) * (1. - flatness);`,
    surf: `roughnessFactor = mix(mix(.95, .52 - .26 * seep, tWet), .2 + .35 * t2.r, bed * .85); roughnessFactor = mix(roughnessFactor, .035, tPud); metalnessFactor = 0.;`,
    normal: `{ float fd = 1. / (1. + length(vViewPosition) * .006); normal = bumpN(normal, -vViewPosition, tH, mix(.55, .2, bed) * (1. - tPud) * fd);
      if (tPud > .01) { vec3 nW = normalize((vec4(normal, 0.) * viewMatrix).xyz); vec2 r = texture2D(uNorm, vW.xz * .09 + uTime * .012).rg - .5; nW = normalize(mix(nW, vec3(r.x * .1, 1., r.y * .1), tPud)); ${toViewN} } }`,
    out: `{ vec3 bv = vW - uBeamPos; float bl = length(bv); float bm = pow(max(dot(bv / bl, uBeamDir), 0.), 900.) * uBeam * 9. / (1. + bl * .006); outgoingLight += diffuseColor.rgb * bm * vec3(1., .93, .75); }`,
  });
}

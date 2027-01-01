// Road ribbons, wet asphalt with screen-space reflections, barriers and guide lights.
import * as THREE from 'three';
import { pathA, pathB, pathP, pathT, pathD, Z, STEP } from './track.js';
import { U, patch, toViewN } from './gfx.js';
import { Builder } from './geo.js';

// Words painted on the asphalt, stretched along the road: [distance, lateral, length, cell]
function paint() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const put = (i, t) => { const n = t.length, h = 256 / n; [...t].forEach((ch, k) => { g.save(); g.translate(i * 128 + 64, h * (k + 0.5)); g.scale(1, n === 1 ? 2 : 1.02); g.font = '900 116px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif'; g.fillText(ch, 0, 5); g.restore(); }); }; put(0, '慢'); put(1, '大橋'); put(2, '隧道'); put(3, '極速');
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
const WORDS = () => [[92, 0, 17, 3], [Z.hair0 - 95, -2.9, 10, 0], [Z.hair0 - 95, 2.9, 10, 0], [Z.tunnel0 - 80, 0, 17, 2], [Z.fork - 60, -2.9, 17, 1], [560, 2.9, 10, 0], [560, -2.9, 10, 0], [Z.hair1 + 60, 0, 17, 1]].map((v) => new THREE.Vector4(...v));
// On the mountain the word 慢 stands before the bends that punish the most.
const SLOW = () => { const p = pathP, B = []; for (let s = p.start + 100; s < p.end; s += 2) { const k = Math.abs(p.sample(p.k, s)); if (k > 1 / 23 && s - (B[B.length - 1] ?? -999) > 330) B.push(s); } return Array.from({ length: 8 }, (_, i) => new THREE.Vector4((B[i] ?? -900) - 62, 0, 9, 0)); };
export const CARLIGHT = `      uniform vec4 uCP[6], uCL[6]; uniform vec3 uCT[6];
      vec3 carLight(vec3 alb, float n){ // head lights, tail lights and boost flames of every car, on whatever shape the road has
        vec3 o = vec3(0.), a2 = .045 + min(alb, vec3(.24)) * 2.4;
        for (int i = 0; i < 6; i++) { vec4 q = uCP[i], l = uCL[i]; vec2 d = vW.xz - q.xy; float x = dot(d, q.zw), y = d.y * q.z - d.x * q.w; if (x < -11. || x > 33. || abs(y) > 8. || abs(vW.y - l.w) > 5.) continue;
          if (abs(l.z) > .01) { vec2 g = max(abs(vec2(x, y)) - vec2(2.05, .80), 0.); float r = length(g); o += (l.z > 0. ? vec3(1., .47, .055) : vec3(1., .13, .010)) * (a2 + .04) * abs(l.z) * (exp(-r * 2.3) * 7.5 + exp(-r * .75) * .42) * (.75 + .5 * n); } // light from under a car: gold once 回瀾 has woken, red where 赤潮 is hot. Brightest along the sills and soon gone
          if (x > 2.) { float X = (x - 2.) / 31., Y = abs(y) / 6.5, w = .16 + X * .62, e = .16 * (1. - X); o += vec3(.72, .86, 1.) * a2 * l.x * (exp(-sq((Y - e) / w) * 2.2) + exp(-sq((Y + e) / w) * 2.2)) * smoothstep(0., .07, X) * pow(1. - X, 1.7); }
          float b = -x - 2.45; if (b > -5.) { float yy = y * y, k = smoothstep(-5., -1.5, b); o += k * n * (vec3(1., .060, .022) * l.y * (exp(-b * b * .13 - yy * .42) + 1.6 * exp(-b * b * .60 - yy * .70)) + uCT[i] * exp(-sq(b - 1.1) * .16 - yy * .42)); } }
        return o; }`;
export function roadMaterial(kind = 0) { // 0 asphalt, 1 sea bed, 2 the mountain road, 3 the training ground, 4 the dockyard
  const tar = kind !== 1, hill = kind === 2, drill = kind === 3, dock = kind === 4, run = hill ? pathP : drill ? pathT : dock ? pathD : null;
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, polygonOffset: kind === 1, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }), {
    key: 'road' + kind, ssr: true, uniforms: tar ? { tTx: { value: paint() }, uTx: { value: hill ? SLOW() : drill || dock ? Array.from({ length: 8 }, () => new THREE.Vector4(-900, 0, 9, 0)) : WORDS() } } : {},
    vPars: (drill ? 'attribute float aZ; varying float vZ;\n' : '') + 'attribute vec3 aR; varying vec3 vR; \n#ifdef USE_INSTANCING\n attribute float aSeg;\n#endif\n',
    vMain: (drill ? 'vZ = aZ;\n' : '') + 'vR = aR;\n#ifdef USE_INSTANCING\n vR.y += aSeg;\n#endif\n',
    fPars: `${drill ? 'varying float vZ; ' : ''}varying vec3 vR; uniform vec2 uTun; float pud, inTun, gn, iron, ag, nr; vec3 stud; vec4 nA, nB; ${tar ? 'uniform sampler2D tTx; uniform vec4 uTx[8];' : ''}
      float dotc(float x, float r, float w){ return clamp((r + w * .5 - abs(x)) / w, 0., 1.) * min(1., 2. * r / w); } // a small mark, averaged over the pixel so it never flickers
      float ln(float x, float w){ float f = fwidth(x) + 1e-4; return 1. - smoothstep(w - f, w + f, abs(x)); }
${CARLIGHT}`,
    color: `
      float lat = vR.x, s = vR.y, hw = vR.z;
      inTun = smoothstep(uTun.x - 6., uTun.x + 14., s) * (1. - smoothstep(uTun.y - 14., uTun.y + 6., s));
      nA = texture2D(uNoise, vW.xz * .012); nB = texture2D(uNoise, vW.xz * .073); gn = texture2D(uNoise, vW.xz * .61).a;
      float edge = smoothstep(hw - 2.4, hw + .6, abs(lat));
      ${tar ? `
      vec2 wd = vec2(fwidth(lat), fwidth(s)) + 1e-4; nr = 1. / (1. + sq(length(vViewPosition) * .045)); ag = mix(.5, texture2D(uNorm, vW.xz * 1.7).a, nr); iron = 0.; stud = vec3(0.); float city = ${run ? '0.' : 's < 1010. || s > 4700. ? 1. : 0.'};
      vec3 c = vec3(.038, .040, .043) * (.62 + .75 * gn) * (.60 + .80 * ag); c += vec3(.034, .033, .030) * smoothstep(.60, .74, texture2D(uNoise, vW.xz * 1.9).a) * nr;
      float wear = exp(-sq((abs(abs(lat) - hw * .36) - .85) * 1.5)); c *= 1. - .28 * wear;
      float patchy = smoothstep(.60, .64, nA.g); c = mix(c, vec3(.019, .02, .022), patchy * .6);
      vec2 pc = vec2(floor(s / 23.), floor((lat + hw) / 5.)), pf = vec2(fract(s / 23.) * 23., mod(lat + hw, 5.)); float ph = hash21(pc + 3.7), px = 3. + 6. * ph, py = px + 4. + 9. * fract(ph * 7.3); // squares of newer asphalt with sealed edges
      vec2 bd = vec2(min(pf.x - px, py - pf.x), min(pf.y - .6, 4.4 - pf.y)); float bq = min(bd.x, bd.y), on = step(.78, ph); c = mix(c, vec3(.024, .025, .027) * (.7 + .6 * ag), on * smoothstep(0., .03 + wd.x, bq)); float seal = on * smoothstep(.07 + wd.x, .03, abs(bq)); 
      seal = max(seal, ln(nB.r - .5, .0045) * smoothstep(.5, .7, nA.a)); seal = max(seal, ln(lat - .3, .014) * .8); seal = max(seal, ln((fract(s / 41.) - .5) * 41., .03) * .8); c *= 1. - .72 * seal;
      float wob = (texture2D(uNoise, vec2(s * .0019, .31)).r - .5) * 11., sk = smoothstep(.19, .06, abs(abs(lat - wob) - .80)) * smoothstep(.50, .62, texture2D(uNoise, vec2(s * .0037, .77)).r) * (.55 + .45 * gn); c *= 1. - .66 * sk; // rubber laid down by hard braking
      float worn = smoothstep(.25, .55, gn * .6 + nB.r * .5) * (1. - .55 * sk) * (1. - .8 * seal);
      float mk = ln(abs(lat) - (hw - .75), .085);
      ${hill ? 'float mid = ln(abs(lat) - .17, .055);' : 'mk = max(mk, ln(abs(lat) - hw * .34, .07) * step(fract(s / 14.), .42));'}
      if (${run ? `abs(s - ${run.start.toFixed(1)}) < 1.7 || abs(s - ${run.end.toFixed(1)}) < 1.7` : 'abs(s) < 1.7 || s > 4852.6'}) { float q = step(.5, fract(lat * .42)); float r = step(.5, fract((s + 9.) * .42)); mk = max(mk, abs(q - r)); }
      for (int i = 0; i < 8; i++) { vec2 q = vec2((lat - uTx[i].y) / 2.7 + .5, (s - uTx[i].x) / uTx[i].z + .5); if (q.x > .01 && q.x < .99 && q.y > 0. && q.y < 1.) mk = max(mk, textureLod(tTx, vec2((uTx[i].w + q.x) * .25, q.y), log2(max(wd.x * 47., wd.y * 256. / uTx[i].z) + 1e-3)).r); }
      ${hill ? 'c = mix(c, vec3(.60, .29, .05), mid * (.35 + .65 * worn) * .9);' : ''} ${drill ? 'c *= 1.5; { float a = step(abs(lat), hw - 1.3); vec2 f = vec2(fract((s + abs(lat) * .62) / 11.), fract(s / 5.)), w = vec2(fwidth(s + abs(lat) * .62) / 11., fwidth(s) / 5.) + 1e-4; c = mix(c, vec3(.03, .46, .42), a * max(vZ, 0.) * (.26 + .54 * smoothstep(0., w.x, f.x) * smoothstep(.34 + w.x, .34, f.x)) * (.5 + .5 * worn)); c = mix(c, vec3(.78, .20, .015), a * max(-vZ, 0.) * (.48 + .42 * smoothstep(0., w.y, f.y) * smoothstep(.3 + w.y, .3, f.y)) * (.5 + .5 * worn)); }' : ''} ${dock ? 'c *= 1.35; c = mix(c, vec3(.105, .066, .044) * (.6 + .8 * ag), smoothstep(.54, .74, nA.g * .6 + nB.g * .4) * .5); c = mix(c, vec3(.60, .36, .05), mk * (.25 + .75 * worn) * .8);' : 'c = mix(c, vec3(.62, .64, .62), mk * (.35 + .65 * worn) * .9);'}
      if (city > .5 && nr > .12) { float ms = (fract(s / 58. + .5) - .5) * 58., ml = lat - (mod(floor(s / 58. + .5), 2.) * 2. - 1.) * hw * .17, mr = length(vec2(ms, ml)), mh = 1. - smoothstep(.45, .46 + wd.x, mr); float gs = (fract(s / 29. + .25) - .5) * 29.; float dr = (1. - smoothstep(.42, .43 + wd.y, abs(gs))) * (1. - smoothstep(.17, .18 + wd.x, abs(abs(lat) - hw + .30)));
        float pt = mix(step(.5, fract(ms * 4.5)) * step(.5, fract(ml * 4.5)), .5, smoothstep(.02, .1, wd.x)); c = mix(c, vec3(.060, .054, .048) * (.5 + .6 * pt + .5 * smoothstep(.03, .01, abs(mr - .40))), mh); c = mix(c, vec3(.045) * step(.45, fract(gs * 9.)), dr); iron = max(mh, dr); }
      { vec2 sf = vec2(abs(lat) - hw * .34, (fract(s / 14. + .29) - .5) * 14.), se = vec2(abs(lat) - hw + .47, sf.y); float d = length(vViewPosition), g1 = ${hill ? '0.' : 'dotc(sf.x, .07, wd.x) * dotc(sf.y, .07, wd.y)'}, g2 = dotc(se.x, .07, wd.x) * dotc(se.y, .07, wd.y); stud = (vec3(1., .93, .80) * g1 + vec3(1., .42, .08) * g2) * 26. * exp(-d * .006); c = mix(c, vec3(.05), min(g1 + g2, 1.) * .8); } // road studs
      vec3 kerb = mix(vec3(.55, .56, .54), vec3(.55, .055, .02), step(.5, fract(s / 5.)));
      c = mix(c, kerb * (.45 + .45 * nB.r) * (.75 + .5 * ag), smoothstep(hw - .02, hw + .02, abs(lat)));
      pud = smoothstep(.50, .60, nA.r * .55 + nB.r * .33 + edge * .16 + wear * .035 + uWet * .06) * uWet * (1. - inTun);
      c *= mix(1., .55, uWet * .8); c = mix(c, c * .6, pud);` : `
      nr = 1. / (1. + sq(length(vViewPosition) * .045)); ag = mix(.5, texture2D(uNorm, vW.xz * 1.7).a, nr); iron = 0.; stud = vec3(0.);
      vec3 c = mix(vec3(.085, .064, .042), vec3(.17, .13, .085), nB.r) * (.6 + .6 * gn) * (.65 + .7 * ag);
      float tr = exp(-sq((abs(abs(lat) - 2.2) - .9) * 1.3)) + exp(-sq((abs(abs(lat) - 6.4) - .9) * 1.6)) * .6; c *= 1. - .42 * tr;
      c = mix(c, vec3(.03, .05, .035), smoothstep(.55, .66, nB.g * .55 + nA.g * .5) * .7);
      float mk = 0.;
      pud = smoothstep(.50, .59, nA.r * .6 + nB.r * .36 + tr * .05 + .05); c = mix(c, vec3(.022, .026, .025), pud);`}
      diffuseColor.rgb = c;`,
    surf: `float rg = ${tar ? 'mix(.86, .20 + .26 * gn + .10 * nB.r, uWet)' : '.30 + .4 * gn'}; rg = mix(rg, .22 + .22 * gn, inTun); roughnessFactor = mix(rg + (ag - .5) * .16, .035, pud) + mk * .12; roughnessFactor = mix(roughnessFactor, .34, iron); metalnessFactor = iron * .7;`,
    normal: `{ vec3 nW = normalize((vec4(normal, 0.) * viewMatrix).xyz); float fd = 1. / (1. + length(vViewPosition) * .03);
      vec2 g = (texture2D(uNorm, vW.xz * 3.3).rg - .5) * .24 * (1. - pud) * nr + (texture2D(uNorm, vW.xz * .9).rg - .5) * .14 * (1. - pud) + (texture2D(uNorm, vW.xz * .23).rg - .5) * .05;
      vec2 cw = vW.xz * 2.3; vec2 id = floor(cw), f = fract(cw) - .5; float h = hash21(id), t = fract(uTime * 1.9 + h * 7.); vec2 o = (vec2(hash21(id + 3.), hash21(id + 5.)) - .5) * .5; float r = length(f - o);
      float ring = sin((r - t * .46) * 46.) * exp(-abs(r - t * .46) * 22.) * (1. - t) * step(h, uRain);
      g += (f - o) / max(r, .02) * ring * .32 * (.2 + pud) * (1. - inTun);
      nW = normalize(nW + vec3(g.x, 0., g.y) * fd * ${tar ? '1.' : '1.6'}); ${toViewN} }`,
    light: `{ radiance *= 1. - .96 * inTun; iblIrradiance *= 1. - .9 * inTun;
      vec3 Rw = normalize((vec4(reflect(-geometryViewDir, geometryNormal), 0.) * viewMatrix).xyz);
      if (material.roughness < .62) { vec3 Rs = normalize((vec4(reflect(-geometryViewDir, normalize(mix(normalize(vNormal), geometryNormal, .5))), 0.) * viewMatrix).xyz); vec4 ss = traceSSR(vW + vec3(0., .06, 0.), Rs, material.roughness); radiance = mix(radiance, ss.rgb, ss.a); } }`,
    out: `outgoingLight += stud * (1. - .5 * pud) + carLight(diffuseColor.rgb, .45 + 2.2 * nB.r * gn); { vec3 bv = vW - uBeamPos; float bl = length(bv); float bm = pow(max(dot(bv / bl, uBeamDir), 0.), 900.) * uBeam * 9. / (1. + bl * .006); outgoingLight += diffuseColor.rgb * bm * vec3(1., .93, .75);
      ${tar ? `float lp = ${dock ? '44.' : run ? '22.' : 's < 1010. || s > 4700. ? 34. : 46.'}; float ds = (fract(s / lp + .5) - .5) * lp; float q = exp(-(ds * ds * .012 + sq(abs(lat) - hw * .55) * .05)); outgoingLight += diffuseColor.rgb * vec3(1., .62, .32) * q * ${drill ? '0.' : dock ? '3.4' : hill ? 'max(smoothstep(7.15, 7.5, hw), max(smoothstep(60., 40., abs(s - ' + pathP.start.toFixed(1) + ')), smoothstep(60., 40., abs(s - ' + pathP.end.toFixed(1) + ')))) * 5.' : '5.5'} * uPower * (1. - inTun);
      outgoingLight += diffuseColor.rgb * vec3(1., .78, .52) * inTun * (6. + 9. * smoothstep(.35, .5, abs(fract(s / 12.) - .5))) * mix(.3, 1., uPower);` : ''} }`,
  });
}
export let roadMat, bedMat;

// lo and hi give the lateral limits of each row, as functions of (distance, half width).
export function ribbon(p, i0, i1, lo, hi, lift = 0) {
  const n = i1 - i0 + 1, K = 5, P = new Float32Array(n * K * 3), Nn = new Float32Array(n * K * 3), R = new Float32Array(n * K * 3), ix = [];
  for (let a = 0; a < n; a++) {
    const i = (i0 + a) % p.n, hw = p.hw[i], sa = (i0 + a) * STEP, l0 = lo(sa, hw), l1 = Math.max(l0, hi(sa, hw));
    const nx = p.ry[i] * p.tz[i] - p.rz[i] * p.ty[i], ny = p.rz[i] * p.tx[i] - p.rx[i] * p.tz[i], nz = p.rx[i] * p.ty[i] - p.ry[i] * p.tx[i];
    for (let k = 0; k < K; k++) {
      const lat = l0 + ((l1 - l0) * k) / (K - 1), q = (a * K + k) * 3;
      P[q] = p.x[i] + p.rx[i] * lat; P[q + 1] = p.y[i] + p.ry[i] * lat + lift; P[q + 2] = p.z[i] + p.rz[i] * lat;
      Nn[q] = nx; Nn[q + 1] = ny; Nn[q + 2] = nz; R[q] = lat; R[q + 1] = sa; R[q + 2] = hw;
      if (a < n - 1 && k < K - 1) { const v = a * K + k; ix.push(v, v + 1, v + K, v + 1, v + K + 1, v + K); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('aR', new THREE.BufferAttribute(R, 3)); g.setIndex(ix); g.computeBoundingSphere(); return g;
}

// Extrude a cross-section along a path. prof: [lateral from edge, height, material index] outward side = +1/-1
export function extrude(b, p, s0, s1, side, prof, inset = 0, step = 4, hwAdd = 0) {
  const rows = []; const n = Math.max(1, Math.round((s1 - s0) / step));
  for (let a = 0; a <= n; a++) {
    const s = s0 + ((s1 - s0) * a) / n, c = p.at(s, 0, {}); const row = prof.map(([l, h]) => { const d = side * (c.hw + hwAdd + l - inset); return [c.x + c.rx * d, c.y + c.ry * d + h, c.z + c.rz * d]; });
    rows.push([s, row]);
  }
  for (let k = 0; k < prof.length - 1; k++) {
    const m = prof[k + 1][2]; if (!m) continue; b.mat(...m);
    for (let a = 0; a < n; a++) { const [sa, A] = rows[a], [sb, B] = rows[a + 1]; b.S = sa; side < 0 ? b.quad(A[k], B[k], B[k + 1], A[k + 1]) : b.quad(A[k], A[k + 1], B[k + 1], B[k]);
      if (side < 0) { const q = b.s.length - 4; b.s[q + 1] = b.s[q + 2] = sb; b.s[q] = b.s[q + 3] = sa; } else { const q = b.s.length - 4; b.s[q] = b.s[q + 1] = sa; b.s[q + 2] = b.s[q + 3] = sb; } }
  }
}

const CONC = ['#5d6468', 0.75, 0, 0, 0], BARR = ['#687075', 0.7, 0, 0, 11], RAIL = ['#8b969b', 0.35, 0.8, 0, 0], LED = ['#ffffff', 0.4, 0, 5, 3];
const JERSEY = [[0.05, 0], [0.12, 0.28, BARR], [0.3, 0.5, BARR], [0.34, 0.86, BARR], [0.34, 0.95, LED], [0.62, 0.95, BARR], [0.7, 0, BARR]];
const TOPRAIL = [[0.4, 1.18], [0.38, 1.3, RAIL], [0.56, 1.3, RAIL], [0.56, 1.18, RAIL], [0.4, 1.18, RAIL]];

// Where the bay ramp shares the main deck: its left edge on the main road, and the main road's right edge on the ramp.
function seam(s0, s1) {
  const T = [], q = {}, c = {}; let h = -1;
  for (let s = s0; s <= s1; s++) {
    const hb = pathB.sample(pathB.hw, s), e = -hb - 0.1, L = pathB.at(s, e, {}); pathA.project(L.x, L.z, h, q); h = q.s; const r = { s, a: q.s, e: q.d, hw: q.hw, L, ya: pathA.at(q.s, q.d, c).y };
    let lo = e, hi = hb + 1.6; const over = (d) => { const p = pathB.at(s, d, c); return pathA.project(p.x, p.z, h, q).d - q.hw - 0.3; }; if (over(lo) > 0) hi = lo; else if (over(hi) < 0) lo = hi; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; over(m) > 0 ? (hi = m) : (lo = m); } r.d = hi; T.push(r);
  }
  const at = (key, v, out) => { let i = T.findIndex((r) => r[key] >= v); if (i < 0) i = T.length - 1; const a = T[Math.max(0, i - 1)], b = T[i], t = b[key] > a[key] ? (v - a[key]) / (b[key] - a[key]) : 1; return a[out] + (b[out] - a[out]) * t; };
  return { T, onMain: (s) => at('a', s, 'e'), onRamp: (s) => at('s', s, 'd') };
}

export function buildRoads(scene, uberMat) {
  roadMat = roadMaterial(0); bedMat = roadMaterial(1);
  const g = new THREE.Group(), shut = new THREE.Group(), open = new THREE.Group(), CH = 62; g.add(shut, open); // laps 1 and 3 use the whole deck, lap 2 the one cut open for the ramp
  const add = (geo, mat, to = g) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; to.add(m); };
  const S = [seam(Z.bFork + 6, Z.bFork + 112), seam(Z.bMerge - 100, Z.bMerge + 4)], L0 = (s, hw) => -hw - 0.35, R0 = (s, hw) => hw + 0.35;
  const b0 = Math.round(Z.bridge0 / STEP), b1 = Math.round(Z.bridge1 / STEP);
  for (let i = 0; i < pathA.n; i += CH) {
    let a = i, e = Math.min(i + CH, pathA.n); if (a >= b0 && e <= b1) continue;
    if (a < b0 && e > b0) e = b0; if (a < b1 && e > b1) a = b1;
    const cuts = [a, e]; for (const w of S) for (const r of [w.T[0], w.T[w.T.length - 1]]) { const k = Math.round(r.a / STEP); if (k > a && k < e) cuts.push(k); } cuts.sort((x, y) => x - y);
    for (let k = 0; k < cuts.length - 1; k++) { const [p, q] = [cuts[k], cuts[k + 1]], mid = ((p + q) / 2) * STEP, w = S.find((v) => mid > v.T[0].a && mid < v.T[v.T.length - 1].a); if (!w) { add(ribbon(pathA, p, q, L0, R0), roadMat); continue; } add(ribbon(pathA, p, q, L0, R0), roadMat, shut); add(ribbon(pathA, p, q, L0, (s, hw) => Math.min(hw + 0.35, w.onMain(s))), roadMat, open); }
  }
  const f0 = Math.round((Z.bFork + 6) / STEP), f1 = Math.round((Z.bMerge + 4) / STEP);
  const e0 = Math.round((Z.bFork + 112) / STEP), e1 = Math.round((Z.bMerge - 100) / STEP), LB = (s, hw) => -hw - 1.6, RB = (s, hw) => hw + 1.6;
  for (let i = e0; i < e1; i += CH) add(ribbon(pathB, i, Math.min(i + CH, e1), LB, RB, -0.03), bedMat);
  [[f0, e0], [e1, f1]].forEach(([p, q], k) => { add(ribbon(pathB, p, q, (s, hw) => -hw - 0.1, RB, -0.03), bedMat, open); add(ribbon(pathB, p, q, (s) => S[k].onRamp(s), RB, -0.03), bedMat, shut); });
  // Retaining walls: under the main deck's edge, and along the ramp with a lit parapet while the deck is cut.
  const strip = (b, rows, mats) => { for (let k = 0; k < mats.length; k++) { b.mat(...mats[k]); for (let i = 0; i < rows.length - 1; i++) { const A = rows[i], B = rows[i + 1]; b.S = i * 2; b.quad(A[k], B[k], B[k + 1], A[k + 1]); } } };
  S.forEach((w, k) => {
    const T = w.T.filter((r, i) => i % 2 === 0), b = new Builder(), b2 = new Builder(), b3 = new Builder();
    const inside = T.filter((r) => r.e < r.hw + 0.3); strip(b, inside.map((r) => { const c = pathB.at(r.s, 0, {}), l = Math.hypot(c.rx, c.rz), P = (o, y) => [r.L.x - (c.rx / l) * o, y, r.L.z - (c.rz / l) * o]; return [P(0, Math.min(r.L.y, r.ya) - 0.6), P(0, r.ya + 0.62), P(0.03, r.ya + 0.74), P(0.05, r.ya + 0.92), P(0.4, r.ya + 0.92), P(0.46, r.ya - 0.2)]; }), [CONC, LED, CONC, CONC, CONC]); open.add(b.mesh(uberMat, { cast: true }));
    const edge = (list, B) => strip(B, list.map((r) => { const c = pathA.at(r.a, r.hw + 0.34, {}), y = pathB.at(r.s, Math.min(r.d, pathB.sample(pathB.hw, r.s) + 1.6), {}).y; return [[c.x, Math.min(c.y, y) - 2.4, c.z], [c.x, c.y - 0.01, c.z]]; }), [CONC]);
    edge(T.filter((r) => r.e < r.hw + 0.6), b2); shut.add(b2.mesh(uberMat)); edge(T.filter((r) => r.e > r.hw - 0.6), b3); g.add(b3.mesh(uberMat));
  });

  // Barriers, skipped where the branch joins and on the bridge deck (built there).
  const seg = 190, runs = [];
  for (let s = 0; s < pathA.len; s += seg) runs.push([s, Math.min(s + seg, pathA.len)]);
  const forkEnd = Z.fork + 78, mergeStart = Z.merge - 86, clear = S[0].T.find((r) => r.e > r.hw)?.a ?? forkEnd;
  for (const [s0, s1] of runs) {
    const b = new Builder();
    for (const side of [-1, 1]) {
      const spans = [];
      const cut = side > 0 ? [[Z.fork + 6, clear], [mergeStart, Z.merge + 10]] : [];
      let a = s0; const holes = [...cut, [Z.bridge0, Z.bridge1], [Z.tunnel0 - 4, Z.tunnel1 + 4]].sort((x, y) => x[0] - y[0]);
      for (const [h0, h1] of holes) { if (h1 <= a || h0 >= s1) continue; if (h0 > a) spans.push([a, h0]); a = h1; }
      if (a < s1) spans.push([a, s1]);
      for (const [p, q] of spans) if (q - p > 1) { extrude(b, pathA, p, q, side, JERSEY); extrude(b, pathA, p, q, side, TOPRAIL);
        for (let s = Math.ceil(p / 6) * 6; s < q; s += 6) { const c = pathA.at(s, side * (pathA.sample(pathA.hw, s) + 0.48), {}); b.mat(...RAIL).box(c.x, c.y + 1.07, c.z, 0.12, 0.26, 0.12); } }
    }
    if (b.p.length) g.add(b.mesh(uberMat, { cast: true }));
  }
  { const b = new Builder(); extrude(b, pathA, forkEnd, clear, 1, JERSEY); extrude(b, pathA, forkEnd, clear, 1, TOPRAIL); shut.add(b.mesh(uberMat, { cast: true })); }
  { // sponsors along the city barriers
    const c = document.createElement('canvas'); c.width = 2048; c.height = 64; const q = c.getContext('2d'); q.textAlign = 'center'; q.textBaseline = 'middle'; const F = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif'; [['潮港廣播 98.7', '#e8e6dc', '#c5361a'], ['極速 就是信仰', '#0c6f73', '#eafffb'], ['巨浪輪胎', '#101416', '#ffb03a'], ['深海能源', '#d9ddd6', '#0b4a5c'], ['潮線狂飆', '#d4431f', '#fff2e4'], ['潮港環線', '#0d1719', '#7ff3e4']].forEach(([t, bg, ink], i) => { const w = 2048 / 6, x = i * w; q.fillStyle = bg; q.fillRect(x, 0, w, 64); q.fillStyle = ink; q.globalAlpha = 0.9; for (let k = 0; k < 3; k++) { q.beginPath(); q.moveTo(x + 14 + k * 11, 52); q.lineTo(x + 24 + k * 11, 12); q.lineTo(x + 29 + k * 11, 12); q.lineTo(x + 19 + k * 11, 52); q.fill(); } q.globalAlpha = 1; q.font = `900 42px ${F}`; q.fillText(t, x + w / 2 + 20, 35, w - 90); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 16; const m = patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.42, side: THREE.DoubleSide }), { key: 'boards', vPars: 'varying float vS;', vMain: 'vS = uv.x;', fPars: 'varying float vS;', color: 'diffuseColor.rgb *= (.62 + .5 * texture2D(uNoise, vec2(vS * 1.7, vS * .37)).r) * (1. - .8 * smoothstep(.485, .5, abs(fract(vS * 6.) - .5)));', emis: 'totalEmissiveRadiance += diffuseColor.rgb * .42 * uPower;' });
    for (const side of [-1, 1]) for (let s0 = 40; s0 < 1000; s0 += 160) { const P = [], N = [], uv = [], ix = [], n = 40; for (let i = 0; i <= n; i++) { const s = s0 + i * 4, a = pathA.at(s, 0, {}); for (const [l, h, v] of [[0.292, 0.50, 0], [0.327, 0.855, 1]]) { const d = side * (a.hw + l); P.push(a.x + a.rx * d, a.y + a.ry * d + h, a.z + a.rz * d); N.push(-a.rx * side, 0.1, -a.rz * side); uv.push(-side * (s / 40), v); } if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gg.setIndex(ix); add(gg, m); }
  }
  // Guide ropes of light along the bay floor
  const rope = [[S[0].T.find((r) => r.e > r.hw).s, S[1].T.find((r) => r.e < r.hw).s], [Z.bFork + 8, Z.bMerge - 2]];
  for (let s0 = Z.bFork + 8; s0 < Z.bMerge - 2; s0 += 200) {
    const e0 = Math.min(s0 + 200, Z.bMerge - 2), b = new Builder();
    for (const side of [-1, 1]) {
      const r = rope[side > 0 ? 1 : 0], s = Math.max(s0, r[0]), e = Math.min(e0, r[1]); if (e - s < 2) continue;
      extrude(b, pathB, s, e, side, [[0.3, 0.14], [0.3, 0.34, LED], [0.52, 0.34, LED], [0.52, 0.14, LED]]);
      for (let q = Math.ceil(s / 12) * 12; q < e; q += 12) { const c = pathB.at(q, side * (pathB.sample(pathB.hw, q) + 0.8), {}); b.S = q; b.mat('#39424a', 0.5, 0.6).box(c.x, c.y + 0.7, c.z, 0.16, 1.9, 0.16); b.mat('#ffffff', 0.4, 0, 9, 3).box(c.x, c.y + 1.78, c.z, 0.24, 0.3, 0.24); }
    }
    g.add(b.mesh(uberMat));
  }
  const cutOpen = (v) => { open.visible = v; shut.visible = !v; }; cutOpen(false);
  scene.add(g); return { g, cutOpen };
}

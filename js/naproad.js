// The road of 再睡五分鐘: a quilt, a test paper, piano keys, cardboard, bath water, sheet metal, fur and floorboards, one after the other, floating above the clouds.
import * as THREE from 'three';
import { pathN } from './track.js';
import { clamp, smooth, noise2 } from './util.js';
import { U, patch, toViewN } from './gfx.js';
import { Builder } from './geo.js';
import { CARLIGHT, ribbon } from './road.js';
import { TRUCK, LIFT, BACKW, LOO, DRUM, CAT, PIANO, warp, curl, rollAt } from './dream.js';
import { FONT } from './world.js';

const P = pathN, F1 = (v) => v.toFixed(2);
export const KIND = { quilt: 0, paper: 1, piano: 2, tar: 3, card: 4, wrong: 5, bath: 6, tin: 7, wood: 8, fur: 9 };
// from, to, surface, bolster along the edges
export const PARTS = [
  [0, 800, 'quilt', 'pillow'], [800, 1086, 'tar', 'candy'], [1086, 1510, 'paper', 'pencil'], [1510, PIANO.s, 'tar', 'candy'], [PIANO.s, PIANO.s + PIANO.len, 'piano', 'red'], [PIANO.s + PIANO.len, TRUCK.s + 4, 'tar', 'candy'], [TRUCK.s + 4, TRUCK.s + TRUCK.len, 'tin', ''], [TRUCK.s + TRUCK.len, LIFT.s, 'card', 'tape'], [LIFT.s, LIFT.s + 2, 'card', ''],
  [LIFT.s + 16, BACKW.s, 'tar', 'candy'], [BACKW.s, BACKW.s + BACKW.len, 'wrong', 'blue'], [BACKW.s + BACKW.len, LOO.s, 'tar', 'candy'], [LOO.s + 41, DRUM.s - DRUM.ease, 'bath', 'tub'], [DRUM.s - DRUM.ease, DRUM.s, 'tin', ''], [DRUM.s + DRUM.len, DRUM.s + DRUM.len + DRUM.ease, 'tin', ''], [DRUM.s + DRUM.len + DRUM.ease, CAT.s - 14, 'tar', 'candy'], [CAT.s - 14, CAT.s + CAT.len + 14, 'fur', ''], [CAT.s + CAT.len + 14, 5760, 'wood', 'yarn'], [5760, P.len - 2, 'tar', 'candy'],
];
const WORDS = [[64, 0, 15, 0], [250, 0, 13, 1], [470, 0, 13, 2], [1104, 0, 14, 3], [1340, 3, 14, 4], [1660, 0, 14, 5], [2480, -3.2, 15, 6], [2560, 3, 20, 7], [2812, 0, 14, 8], [3080, 0, 14, 9], [4048, 0, 13, 11], [4130, 0, 13, 12], [4930, 0, 12, 13], [5300, 0, 14, 14], [5700, 0, 19, 10], [5960, 0, 15, 15]];
function paint() { // sixteen words for the asphalt, four by four
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ['數羊', 'Zzz', '翻身', '小考', '0分', '彈琴', '易碎', '此面朝上', '電梯', '倒車', '媽媽來了', '跳', '洗澡', '貓', '拖鞋', '快到了'].forEach((t, i) => { const L = /^\w+$/.test(t) ? [t] : [...t], h = 256 / L.length; L.forEach((ch, k) => { g.save(); g.translate((i % 4) * 256 + 128, ((i / 4) | 0) * 256 + h * (k + 0.5)); g.scale(ch.length > 1 ? 1 : 236 / 116, (h / 118) * (ch.length > 1 ? 1.3 : 1)); g.font = `900 ${ch.length > 1 ? 120 : 112}px ${FONT}`; g.fillText(ch, 0, 6, 240); g.restore(); }); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
export const keys = { value: new Float32Array(PIANO.keys).fill(-99) }, clock = { value: 0 }, air = { value: 0 }; // when each piano key was last struck, the race clock, and how high the cat's side stands now
let mat = null;
export function dreamRoad() {
  if (mat) return mat; const c = P.at(CAT.s + 20, 0, {}), n = Math.hypot(c.tx, c.tz);
  return (mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide }), {
    key: 'dream', ssr: true, uniforms: { tTx: { value: paint() }, uTx: { value: WORDS.map((v) => new THREE.Vector4(...v)) }, uKey: keys, uClock: clock, uAir: air, uDir: { value: new THREE.Vector2(c.tx / n, c.tz / n) } },
    vPars: 'attribute vec3 aR; attribute float aK; varying vec3 vR; varying float vK; uniform float uAir;', vMain: 'vR = aR; vK = aK;',
    vWorld: `if (aK > 8.5) { float x = (aR.y - ${F1(CAT.s)}) / ${F1(CAT.len)} * 2. - 1.; if (abs(x) < 1.) wp0.y += (1. - x * x) * (1. - x * x) * uAir; }`,
    fPars: `varying vec3 vR; varying float vK; uniform sampler2D tTx; uniform vec4 uTx[16]; uniform float uKey[${PIANO.keys}], uClock, uAir; uniform vec2 uDir; float rg, mt, hgt, nr, wet; vec3 glow;
      ${CARLIGHT}
      float ln(float x, float w){ float f = fwidth(x) + 1e-4; return 1. - smoothstep(w - f, w + f, abs(x)); }
      float band(float x, float duty){ float f = fwidth(x) + 1e-4, y = fract(x); return mix(smoothstep(0., f, y) * (1. - smoothstep(duty, duty + f, y)), duty, smoothstep(.25, .8, f)); }
      vec3 soft(float h){ return h < .17 ? vec3(.56, .115, .125) : h < .34 ? vec3(.74, .36, .085) : h < .5 ? vec3(.085, .185, .42) : h < .67 ? vec3(.215, .105, .40) : h < .84 ? vec3(.085, .34, .27) : vec3(.66, .24, .33); }
      vec3 hue(float h){ return clamp(abs(fract(h + vec3(0., .667, .333)) * 6. - 3.) - 1., 0., 1.); }
      float star(vec2 p, float r){ float a = atan(p.x, p.y) + 3.14159, k = 1.256637; a = abs(mod(a + k * .5, k) - k * .5); float d = length(p); return r * .48 / max(.05, cos(a) * .40 + sin(a) * .66) - d; }
      vec3 bumpH(vec3 N, vec3 p, float h, float k){ vec3 dx = dFdx(p), dy = dFdy(p); float hx = dFdx(h) * k, hy = dFdy(h) * k; vec3 r1 = cross(dy, N), r2 = cross(N, dx); float dt = dot(dx, r1); return normalize(abs(dt) * N - sign(dt) * (hx * r1 + hy * r2)); }`,
    color: `
      float lat = vR.x, s = vR.y, hw = vR.z, al = abs(lat); int K = int(vK + .5); vec2 wd = vec2(fwidth(lat), fwidth(s)) + 1e-4; float far = length(vViewPosition); nr = 1. / (1. + sq(far * .03));
      float gn = texture2D(uNoise, vec2(lat, s) * .37).a, gm = texture2D(uNoise, vec2(lat, s) * .021).r, gf = texture2D(uNorm, vec2(lat, s) * 1.3).a; vec3 c = vec3(.5), ink = vec3(.86, .84, .80); rg = .85; mt = 0.; hgt = 0.; wet = 0.; glow = vec3(0.); float inkA = .85;
      if (K == 0) { // a quilt of puffed squares, stitched by hand
        vec2 g = vec2(lat + 2.5, s) / 5., id = floor(g), f = fract(g), e2 = min(f, 1. - f) * 5.; float h = hash21(id + 3.3), h2 = hash21(id * 1.7 + 17.1), e = min(e2.x, e2.y), q = 0.; vec3 a = soft(h), b = mix(a, vec3(.80, .69, .57), .72);
        if (h2 < .30) q = band((f.x + f.y) * 3., .5); else if (h2 < .58) { vec2 u = fract(f * 4.) - .5; float w = max(wd.x, wd.y) * .8; q = mix(smoothstep(.27 + w, .27 - w, length(u)), .23, smoothstep(.2, .6, w)); } else if (h2 < .74) q = mix(band(f.x * 2.5, .5), band(f.y * 2.5, .5), .5); else if (h2 < .84) q = smoothstep(-wd.x, wd.x, star((f - .5) * 5., 1.6));
        c = mix(a, b, q); hgt = 1. - exp(-e * 1.5); float run = e2.x < e2.y ? s : lat; c = mix(c, vec3(.90, .86, .78), ln(e - .42, .045) * step(.45, fract(run * 1.4)) * nr); c *= (.62 + .38 * hgt) * (.88 + .24 * gf); }
      else if (K == 1) { // squared paper with a red margin
        c = vec3(.80, .79, .74) * (.92 + .12 * gn); c = mix(c, vec3(.20, .42, .66), (ln((fract(s / 2.2) - .5) * 2.2, .035) + ln((fract(lat / 2.2 + .5) - .5) * 2.2, .028)) * .55 * nr); c = mix(c, vec3(.74, .05, .05), ln(al - hw * .74, .07)); c = mix(c, c * vec3(.86, .80, .66), smoothstep(.56, .70, gm)); rg = .75; ink = vec3(.70, .02, .03); inkA = .95; }
      else if (K == 2) { // white keys, each one ${F1(PIANO.len / PIANO.keys)} m of road
        float g = (s - ${F1(PIANO.s)}) / ${F1(PIANO.len / PIANO.keys)}; int i = int(clamp(floor(g), 0., ${F1(PIANO.keys - 1)})); float f = fract(g) * ${F1(PIANO.len / PIANO.keys)}, e = min(f, ${F1(PIANO.len / PIANO.keys)} - f), lit = exp(-max(uClock - uKey[i], 0.) * 1.9) * step(uKey[i], uClock + .1);
        c = vec3(.83, .80, .73) * (.95 + .06 * gn); c *= 1. - .93 * smoothstep(.16 + wd.y, .05, e); c *= .86 + .14 * smoothstep(.05, 1.1, e); rg = .10; vec3 h = hue(float(i) * .137); c = mix(c, c * (.35 + h), lit * .7); glow = h * lit * 1.5 * smoothstep(.1, .5, e); ink = vec3(.03); }
      else if (K == 3) { // asphalt the colour of dusk, with stars down the middle and moons beside them
        c = vec3(.115, .082, .175) * (.70 + .60 * gn) * (.75 + .5 * gf); float w = max(wd.x, wd.y); vec2 a = vec2(lat, (fract(s / 14.) - .5) * 14.); float m = smoothstep(-w, w, star(a, 1.25)); for (int j = -1; j < 2; j += 2) { vec2 b = vec2(lat - float(j) * hw * .5, (fract(s / 28. + .25) - .5) * 28.); m = max(m, smoothstep(-w, w, min(.95 - length(b), length(b - vec2(.42, .20)) - .80))); }
        m = max(m, ln(al - hw + .7, .10)); c = mix(c, vec3(.88, .74, .42), m * (.55 + .4 * gn)); rg = .52; }
      else if (K == 4) { // cardboard, held together with tape
        float cr = .5 + .5 * sin(lat * 9.); c = vec3(.40, .245, .115) * (.80 + .30 * gn) * mix(1., .90 + .14 * cr, nr); c = mix(c, vec3(.52, .37, .20), smoothstep(1.55 + wd.x, 1.55, abs(lat)) * .85); rg = mix(.92, .32, smoothstep(1.55 + wd.x, 1.55, abs(lat))); float j = (fract(s / 26.) - .5) * 26.; c *= 1. - .75 * ln(j, .06); c = mix(c, vec3(.52, .37, .20), smoothstep(1.3, 1.25, abs(j)) * .8); hgt = cr * .05 * nr; ink = vec3(.30, .02, .015); inkA = .8; }
      else if (K == 5) { // every arrow points at you
        c = vec3(.030, .055, .16) * (.75 + .5 * gn) * (.75 + .5 * gf); float a = band((s - al * .95) / 10., .42) * smoothstep(hw - 1.1, hw - 1.3, al); c = mix(c, mix(vec3(.90, .88, .84), vec3(.86, .20, .035), step(.5, fract((s - al * .95) / 20.))), a * (.6 + .35 * gn)); rg = .55; ink = vec3(.98, .80, .10); }
      else if (K == 6 && lat > 60.) { // the tiles on the bathroom wall
        vec2 q = vec2(lat, s) / 2.6, id = floor(q), f = min(fract(q), 1. - fract(q)) * 2.6; float h = hash21(id + 7.), w = max(wd.x, wd.y); c = mix(vec3(.34, .52, .54), vec3(.55, .60, .60), step(.5, fract((id.x + id.y) * .5))) * (.86 + .2 * h); c = mix(c, vec3(.60, .24, .33), step(.93, h)); c *= 1. - .55 * smoothstep(.09 + w, .05, min(f.x, f.y)) * smoothstep(1.2, .2, w); rg = .16; }
      else if (K == 6) { // enamel under a hand of warm water
        vec2 q = vec2(lat, s) * .16; float n1 = texture2D(uNoise, q + vec2(uTime * .021, uTime * .013)).r, n2 = texture2D(uNoise, q * 1.6 - vec2(uTime * .018, uTime * .026)).r, ca = pow(1. - abs(n1 + n2 - 1.), 9.); c = mix(vec3(.60, .80, .80), vec3(.30, .66, .70), gm) + ca * vec3(.20, .26, .24); float fo = smoothstep(.50, .62, texture2D(uNoise, vec2(lat, s) * .045 + uTime * .004).r + smoothstep(hw - 5., hw + .5, al) * .34); c = mix(c, vec3(.62, .64, .68) * (.8 + .3 * texture2D(uNoise, vec2(lat, s) * .9).a), fo); rg = mix(.04, .8, fo); wet = 1. - fo; ink = vec3(.95); }
      else if (K == 7) { // sheet metal with round holes, like the inside of the drum
        c = vec3(.46, .48, .52) * (.85 + .25 * gn); vec2 q = vec2(lat, s) / 1.15; q.x += .5 * mod(floor(q.y), 2.); float w = max(wd.x, wd.y) / 1.15, r = length(fract(q) - .5); c *= 1. - .85 * mix(smoothstep(.27 + w, .27 - w, r), .22, smoothstep(.15, .5, w)); rg = .30; mt = .75; float rb = ln((fract(s / 23.) - .5) * 23., .7); c = mix(c, vec3(.62, .63, .66), rb); }
      else if (K == 8) { // floorboards
        float b = lat / 1.7, id = floor(b), y = s / 9. + hash11(id + 40.) * 7., f = fract(b); vec2 cell = vec2(id, floor(y)); float t = hash21(cell + 5.), gr = texture2D(uNoise, vec2(lat * .9 + t * 9., s * .035 + t * 5.)).r, g2 = texture2D(uNoise, vec2(lat * 3.1, s * .09 + t)).a; c = mix(vec3(.30, .135, .050), vec3(.50, .255, .10), t * .7 + gr * .5) * (.72 + .5 * g2); float e = min(min(f, 1. - f) * 1.7, min(fract(y), 1. - fract(y)) * 9.); c *= 1. - .8 * smoothstep(.05 + wd.x, .02, e); rg = .24 + .25 * g2; }
      else { // fur: a ginger cat
        float n1 = texture2D(uNoise, vec2(lat * .010, s * .023)).r, st = sin(s * .62 + (n1 - .5) * 9. + al * .07), hair = texture2D(uNoise, vec2(s * .55 + n1, lat * .10)).a, h3 = texture2D(uNoise, vec2(s * 1.9, lat * .33)).a; c = mix(vec3(.70, .275, .062), vec3(.34, .095, .018), smoothstep(.15, .62, st + (hair - .5) * .5)); c = mix(c, vec3(.80, .56, .34), smoothstep(.70, .95, -st) * .35); c *= .55 + .55 * hair + .35 * (h3 - .5) * nr; hgt = hair * .5; rg = .95; ink = vec3(.95, .92, .85); }
      if (abs(s - ${F1(P.start)}) < 1.8 || abs(s - ${F1(P.end)}) < 1.8) { float a = step(.5, fract(lat * .42)), b = step(.5, fract((s + 9.) * .42)); c = mix(vec3(.03), vec3(.85), abs(a - b)); }
      for (int i = 0; i < 16; i++) { vec2 q = vec2((lat - uTx[i].y) / 5.4 + .5, (s - uTx[i].x) / uTx[i].z + .5); if (q.x > .01 && q.x < .99 && q.y > .01 && q.y < .99) { float w = uTx[i].w, a = textureLod(tTx, (vec2(mod(w, 4.), 3. - floor(w / 4.)) + q) * .25, log2(max(wd.x * 47., wd.y * 256. / uTx[i].z) + 1e-3)).r; c = mix(c, ink, a * inkA * (.75 + .25 * gn)); } }
      diffuseColor.rgb = c;`,
    surf: 'roughnessFactor = clamp(rg, .035, 1.); metalnessFactor = mt;',
    normal: `{ if (hgt > 0.) normal = bumpH(normal, -vViewPosition, hgt, (int(vK + .5) == 0 ? .34 : .18) / (1. + length(vViewPosition) * .015)); vec3 nW = normalize((vec4(normal, 0.) * viewMatrix).xyz);
      if (vK > 8.5) { float x = (vR.y - ${F1(CAT.s)}) / ${F1(CAT.len)} * 2. - 1.; if (abs(x) < 1.) nW.xz -= uDir * uAir * (1. - x * x) * -4. * x * ${F1(2 / CAT.len)} * nW.y; }
      if (wet > 0.) { vec2 g = (texture2D(uNorm, vec2(vR.x, vR.y) * .11 + uTime * .03).rg - .5) * .16 + (texture2D(uNorm, vec2(vR.y, vR.x) * .37 - uTime * .05).rg - .5) * .08; nW.xz += g * wet; } nW = normalize(nW); ${toViewN} }`,
    light: `if (material.roughness < .5) { vec3 Rs = normalize((vec4(reflect(-geometryViewDir, geometryNormal), 0.) * viewMatrix).xyz); vec4 ss = traceSSR(vW + vec3(0., .06, 0.), Rs, material.roughness); radiance = mix(radiance, ss.rgb, ss.a); }`,
    out: 'outgoingLight += carLight(diffuseColor.rgb, .5 + gn) + glow;',
  }));
}
export function kindOf(q, k) { q.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(KIND[k]), 1)); return q; }

// A surface of its own shape: at(s, lat) gives a point, rows along the road, columns across.
export function sheet(S, L, at, k) {
  const n = S.length, K = L.length, p = [], R = [], ix = [], q = {}; for (let a = 0; a < n; a++) for (let j = 0; j < K; j++) { const l = typeof L[j] === 'function' ? L[j](S[a]) : L[j]; at(S[a], l, q); p.push(q.x, q.y, q.z); R.push(q.lat ?? l, S[a], P.sample(P.hw, S[a])); if (a < n - 1 && j < K - 1) { const v = a * K + j; ix.push(v, v + 1, v + K, v + 1, v + K + 1, v + K); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 3)); g.setIndex(ix); g.computeVertexNormals(); g.computeBoundingSphere(); return kindOf(g, k);
}
export const span = (a, b, step) => { const n = Math.max(1, Math.round((b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };

// ---- the bolsters along both edges, and what hangs below the road --------------
const SAUSAGE = { pillow: [['#f2e3cf', '#d9707c'], 7.2, 0.66], candy: [['#f0c9d8', '#8f7fd0'], 5.6, 0.5], pencil: [['#f0b429', '#f0b429'], 26, 0.5], red: [['#a3182c', '#a3182c'], 9, 0.34], tape: [['#b98a4e', '#d9b277'], 6.4, 0.5], blue: [['#e9ecf2', '#2f5fc4'], 5.2, 0.5], tub: [['#eef2f3', '#e6edee'], 12, 0.95], yarn: [['#c4545f', '#e0a24a'], 4.4, 0.6] };
export function edges(b, s0, s1, style, under, on) {
  const o = {}, pt = on || ((s, d, h) => { P.at(s, d, o); return [o.x, o.y + h, o.z]; });
  for (const sd of [-1, 1]) { const st = SAUSAGE[style]; if (!st) continue; const [cols, L, r] = st, pen = style === 'pencil', seg = pen ? 6 : 8; for (let s = s0; s < s1 - 0.5; ) { const k = Math.floor((s + 0.01) / L), e = Math.min(s1, (k + 1) * L), rows = pen ? [[0, 0.55, '#d3596b'], [0.055, 0.5, '#d3596b'], [0.056, 0.52, '#c9ccd0'], [0.10, 0.52, '#c9ccd0'], [0.101, 0.5, ''], [0.84, 0.5, ''], [0.841, 0.5, '#e8c9a0'], [0.97, 0.12, '#e8c9a0'], [0.971, 0.12, '#22242a'], [0.999, 0.02, '#22242a']] : [[0, 0.74], [0.16, 1], [0.84, 1], [1, 0.74]].map((q) => [q[0], q[1] * r]);
      const ring = ([u, q]) => { const x = s + (e - s) * u, w = P.sample(P.hw, x); return Array.from({ length: seg }, (_, j) => { const a = (j / seg) * Math.PI * 2 + 0.2; return pt(x, sd * (w + 0.75) + Math.cos(a) * q, (pen ? 0.42 : 0.36) + Math.sin(a) * q); }); };
      if (pen) { for (let j = 0; j < rows.length - 1; j += 1) { if (rows[j + 1][0] - rows[j][0] < 0.002) continue; b.mat(rows[j][2] || ['#f0b429', '#3f7fc4', '#54a86a'][k % 3], 0.45).loft([ring(rows[j]), ring(rows[j + 1])], { flip: true }); } } else b.mat(cols[k & 1], style === 'tub' ? 0.18 : 0.8).loft(rows.map(ring), { flip: true }); s = e; } }
  if (!under) return; const rows = span(s0, s1, on ? 3 : 9).map((s) => { const w = P.sample(P.hw, s); return [pt(s, -w - 1.2, 0.1), pt(s, -w - 1.0, -1.5), pt(s, -w * 0.5, -2.3), pt(s, w * 0.5, -2.3), pt(s, w + 1.0, -1.5), pt(s, w + 1.2, 0.1)]; }); b.mat(under, 0.85); for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 5; j++) b.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
}
const UNDER = { quilt: '#8c6fae', tar: '#6f5a9c', paper: '#c9c4b6', piano: '#1b1a20', card: '#8a5d31', wrong: '#263a72', bath: '#dfe7e8', wood: '#6b3a1c' };

export function buildRoad(g, um) {
  const M = dreamRoad(), add = (q, m = M) => { const o = new THREE.Mesh(q, m); o.receiveShadow = true; g.add(o); return o; };
  for (const [a, b, k, rail] of PARTS) {
    if (k === 'tin' && curl((a + b) / 2) > 0) continue;
    const cuts = span(a, b, 200); for (let i = 0; i < cuts.length - 1; i++) { const s0 = cuts[i], s1 = cuts[i + 1], wide = k === 'fur' ? 46 : 0; if (wide) { add(sheet(span(s0, s1, 3), [-46, -42, -36, -30, -24, -18, -13, -9, -6, -3, 0, 3, 6, 9, 13, 18, 24, 30, 36, 42, 46], (s, l, o) => { P.at(s, l, o); const e = Math.max(0, Math.abs(l) - 12) / 34, x = Math.abs(((s - CAT.s) / CAT.len) * 2 - 1), z = Math.max(0, x - 0.98) * 26; o.y -= 24 * (1 - Math.sqrt(Math.max(0, 1 - e * e))) + z * z * 0.12 + (e > 0 ? (z + 3.2 * x * x) * e * 3 : 0); return o; }, 'fur')); continue; }
      const i0 = Math.round(s0 / 2), i1 = Math.round(s1 / 2); add(kindOf(ribbon(P, i0, i1, (s, hw) => -hw - 0.4, (s, hw) => hw + 0.4), k)); const e = new Builder(); edges(e, i0 * 2, i1 * 2, rail, UNDER[k]); if (e.p.length) add(e.build(), um); }
  }
  const a = DRUM.s - DRUM.ease, b = DRUM.s + DRUM.len + DRUM.ease, W = P.sample(P.hw, DRUM.s) + 0.4, q = {}, e = new Builder(), on = (s, d, h) => { warp(s, d, h, q, rollAt(s)); return [q.x, q.y, q.z]; }; // the quilt is in the wash: a ribbon that winds twice round the drum
  for (const S of [span(a, (a + b) / 2, 2.5), span((a + b) / 2, b, 2.5)]) { add(sheet(S, span(-W, W, 1.15), (s, l, o) => { warp(s, l, 0, o, rollAt(s)); o.lat = l; return o; }, 'quilt')); } edges(e, a, b, 'pillow', '#8c6fae', on); add(e.build(), um);
}
export { U, clamp, smooth, noise2 };

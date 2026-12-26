// The harbour city: towers with real rooms behind the glass, shopfronts, signs, rooftops, lantern strings and light frames.
import * as THREE from 'three';
import { pathA } from './track.js';
import { U, patch, toViewN } from './gfx.js';
import { Builder } from './geo.js';
import { groundAt } from './terrain.js';
import { rng, clamp, lerp } from './util.js';
import { place, inst, glowMat, FONT } from './world.js';
import { still, coarse } from './cull.js';

const NAMES = [['潮汐拉麵', '#ff6a3c'], ['海霧茶屋', '#6ff5e2'], ['鯨歌電台', '#ffd27a'], ['夜航酒場', '#ff4d5e'], ['燈塔旅店', '#fff1c9'], ['珊瑚劇院', '#ff8a5c'], ['浪花洗衣', '#8fe6ff'], ['深藍書店', '#59c7ff'], ['碼頭熱炒', '#ffb03a'], ['風暴健身', '#f4f7f6'], ['星砂甜品', '#ffc2d1'], ['老船長', '#7dffb8'], ['月汐藥局', '#7ff3b0'], ['海嘯音響', '#ff5a36'], ['鹽田冰室', '#c8f7ff'], ['航海五金', '#ffd400']];
const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

function signAtlas() { // 16 upright signs on top, four adverts below
  return canvasTex(2048, 1024, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1024); g.textAlign = 'center'; g.textBaseline = 'middle';
    NAMES.forEach(([t, col], i) => { const x = i * 128, full = i % 3 === 0; g.strokeStyle = col; g.lineWidth = 6; if (i % 4 === 1) { g.beginPath(); g.roundRect(x + 10, 10, 108, 620, 40); g.stroke(); } else g.strokeRect(x + 10, 10, 108, 620); g.fillStyle = full ? col : '#050809'; i % 4 === 1 ? (g.beginPath(), g.roundRect(x + 19, 19, 90, 602, 34), g.fill()) : g.fillRect(x + 18, 18, 92, 604); g.fillStyle = full ? '#0a0504' : col; g.font = `900 86px ${FONT}`; const n = t.length; [...t].forEach((ch, k) => g.fillText(ch, x + 64, 320 + (k - (n - 1) / 2) * (n > 3 ? 142 : 168))); if (i % 5 === 2) { g.lineWidth = 3; g.globalAlpha = 0.7; for (const y of [92, 548]) { g.beginPath(); g.moveTo(x + 32, y); g.lineTo(x + 96, y); g.stroke(); } g.globalAlpha = 1; } });
    const wave = (x, y, w, a, col, lw) => { g.beginPath(); for (let q = 0; q <= w; q += 6) g.lineTo(x + q, y + Math.sin(q * 0.045) * a); g.lineWidth = lw; g.strokeStyle = col; g.stroke(); };
    const ad = (i, bg, fn) => { const x = i * 512; g.save(); g.beginPath(); g.rect(x + 4, 658, 504, 356); g.clip(); const l = g.createLinearGradient(x, 658, x + 300, 1014); bg.forEach((c, k) => l.addColorStop(k / (bg.length - 1), c)); g.fillStyle = l; g.fillRect(x, 654, 512, 364); fn(x); g.restore(); };
    ad(0, ['#3a0f08', '#c93a1a', '#ffb067'], (x) => { for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(x + 396, 836, 34 + k * 30, 0, 7); g.lineWidth = 7; g.strokeStyle = `rgba(255,240,220,${0.55 - k * 0.07})`; g.stroke(); } g.fillStyle = '#fff4e6'; g.textAlign = 'left'; g.font = `900 82px ${FONT}`; g.fillText('潮港廣播', x + 34, 800); g.font = 'italic 900 128px "Barlow Condensed", Impact, sans-serif'; g.fillText('98.7', x + 34, 914); });
    ad(1, ['#02201f', '#0a7d78', '#6ff5e2'], (x) => { g.save(); g.translate(x + 256, 836); g.rotate(-0.12); g.fillStyle = 'rgba(2,18,18,.82)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(-300 + k * 40, 60 + k * 14); g.lineTo(320, 20 + k * 14); g.lineTo(320, 26 + k * 14); g.fill(); } g.restore(); g.fillStyle = '#f2fffb'; g.textAlign = 'center'; g.font = `900 124px ${FONT}`; g.fillText('極速', x + 256, 776); g.font = `900 62px ${FONT}`; g.fillText('就是信仰', x + 256, 946); });
    ad(2, ['#f6f4ea', '#d9dbd0'], (x) => { g.fillStyle = '#0b1113'; g.beginPath(); g.arc(x + 386, 836, 132, 0, 7); g.fill(); g.fillStyle = '#e4e5dc'; g.beginPath(); g.arc(x + 386, 836, 78, 0, 7); g.fill(); g.strokeStyle = '#ff5a2a'; g.lineWidth = 12; for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.beginPath(); g.moveTo(x + 386, 836); g.lineTo(x + 386 + Math.cos(a) * 74, 836 + Math.sin(a) * 74); g.stroke(); } g.fillStyle = '#0b1113'; g.textAlign = 'left'; g.font = `900 84px ${FONT}`; g.fillText('巨浪', x + 34, 786); g.fillText('輪胎', x + 34, 886); });
    ad(3, ['#02131c', '#063b52', '#02131c'], (x) => { for (let k = 0; k < 6; k++) wave(x, 760 + k * 44, 512, 16, `rgba(116,255,240,${0.16 + k * 0.05})`, 5); g.fillStyle = '#74fff0'; g.textAlign = 'center'; g.font = `900 104px ${FONT}`; g.fillText('深海能源', x + 256, 826, 470); g.font = `700 36px ${FONT}`; g.fillStyle = '#d8fffa'; g.fillText('點亮整座港', x + 256, 932); });
  });
}
function shopAtlas() { // the same businesses as boards over their doors, two columns of eight
  return canvasTex(1024, 640, (g) => { g.textAlign = 'center'; g.textBaseline = 'middle'; NAMES.forEach(([t, col], i) => { const x = (i % 2) * 512, y = (i >> 1) * 80, full = i % 5 === 0; g.fillStyle = full ? col : ['#0b1113', '#170c0a', '#0a1416', '#14110c'][i % 4]; g.fillRect(x, y, 512, 80); if (!full) { g.fillStyle = col; g.globalAlpha = 0.55; g.fillRect(x, y + 73, 512, 4); g.globalAlpha = 1; } g.fillStyle = full ? '#0d0a08' : col; g.font = `900 58px ${FONT}`; g.fillText([...t].join(i % 3 ? ' ' : ''), x + 256, y + 43, 440); if (i % 3 === 0) { g.fillRect(x + 24, y + 12, 8, 56); g.fillRect(x + 480, y + 12, 8, 56); } }); });
}

// ---- building fronts ----
const FRONT = /* glsl */ `
varying vec3 vB, vF, vNo, vSc; uniform sampler2D tShop; vec3 fE, fN; float fR, fM;
float bx(vec2 p, vec2 a, vec2 b, vec2 w){ vec2 q = smoothstep(a - w, a + w, p) * (1. - smoothstep(b - w, b + w, p)); return q.x * q.y; }
float lamp(vec3 h, vec3 l, float k){ vec3 v = h - l; return 1. / (1. + dot(v, v) * k); }
// A lit room seen through its window. p: where the eye enters (m), d: ray to the right, up, inward. White light; the caller tints it.
vec3 room(vec2 p, vec3 d, vec2 sz, float dep, vec2 id, float office){
  vec3 e = max(abs(d), vec3(1e-3)); float tx = (d.x > 0. ? sz.x - p.x : p.x) / e.x, ty = (d.y > 0. ? sz.y - p.y : p.y) / e.y, tz = dep / e.z, t = min(tx, min(ty, tz));
  vec3 h = vec3(p, 0.) + d * t, c; float r1 = hash21(id + 3.1), r2 = hash21(id + 8.7), q = 1.4 * lamp(h, vec3(sz.x * .5, sz.y - .3, dep * .45), .15); vec3 wall = mix(vec3(.80, .70, .56), vec3(.50, .58, .62), max(r1 * .8, office * .9));
  if (t >= tz - 1e-4) { vec2 b = h.xy / sz; float o = .08 + .5 * r2; c = wall * (1. - .55 * step(o, b.x) * step(b.x, o + .26) * step(b.y, .74) * step(.35, r1)); c = mix(c, vec3(.9, .5, .3) * r2, .7 * step(abs(b.x - o - .52), .1) * step(abs(b.y - .58), .13)); }
  else if (t >= ty - 1e-4) { if (d.y > 0.) { c = vec3(.8); vec2 f = fract(h.xz / vec2(1.5, 1.3)); q += step(.25, f.x) * step(f.x, .75) * step(.3, f.y) * step(f.y, .8) * mix(.8, 3., office); } else c = vec3(.22, .17, .13); }
  else c = wall * .72;
  float t2 = dep * (.28 + .3 * r2) / e.z; if (t2 < t) { vec2 f = p + d.xy * t2; float k = floor(f.x * 1.5), hh = hash21(id * 1.3 + k); if (f.y < .72 + step(.62, hh) * (.35 + .9 * hash21(id + k * 3.7))) { c = vec3(.10, .085, .075) * (.6 + hh); q *= .55; } }
  return c * q; }
vec3 shop(vec2 p, vec3 d, vec2 sz, vec2 id){ // deeper and brighter: shelves of goods, tube lights, people
  float dep = 6.5; vec3 e = max(abs(d), vec3(1e-3)); float tx = (d.x > 0. ? sz.x - p.x : p.x) / e.x, ty = (d.y > 0. ? sz.y - p.y : p.y) / e.y, tz = dep / e.z, t = min(tx, min(ty, tz));
  vec3 h = vec3(p, 0.) + d * t, c; float q = 1.7 * lamp(h, vec3(sz.x * .5, sz.y - .3, 2.4), .045);
  if (t >= ty - 1e-4) { if (d.y > 0.) { c = vec3(.7); q += 5. * step(.42, fract(h.x / 1.7)) * step(fract(h.x / 1.7), .56) * step(.12, fract(h.z / 2.4)); } else c = mix(vec3(.30, .27, .23), vec3(.12, .11, .10), step(.5, fract((floor(h.x * 1.6) + floor(h.z * 1.6)) * .5))); }
  else { vec2 g = (t >= tz - 1e-4 ? h.xy : h.zy) * vec2(3.4, 2.2), k = floor(g), f = fract(g); float gh = hash21(k + id); vec3 goods = mix(mix(vec3(.62, .46, .30), vec3(.70, .66, .56), hash21(k + id + 2.)), .5 + .5 * cos(6.283 * (gh + vec3(0., .33, .67))), .30 * step(.55, hash21(k * 1.3 + id))) * (.35 + .75 * gh); c = mix(vec3(.10, .08, .06), goods, step(.10, f.x) * step(f.x, .92) * step(.12, f.y) * step(f.y, .35 + .5 * hash21(k + id + 4.))) + .05; }
  for (int i = 0; i < 2; i++) { float r = hash21(id + float(i) * 5.3), z = 1.1 + 2.6 * hash21(id + float(i) * 9.1 + 2.), t2 = z / e.z; if (r > .3 && t2 < t) { vec2 f = p + d.xy * t2 - vec2(sz.x * (.15 + .7 * hash21(id + float(i) * 3.3)), 0.); float body = step(abs(f.x), .23 - .10 * smoothstep(1.2, 1.48, f.y)) * step(f.y, 1.48), head = step(length((f - vec2(0., 1.64)) * vec2(1.1, .9)), .13); if (body + head > .5) { c = mix(vec3(.05, .05, .06), vec3(.25, .10, .06), step(.7, r)); q *= .6; } } }
  return c * q; }
vec3 front(){
  float sd = vB.x, side = step(abs(vNo.z), abs(vNo.x)), roof = step(.6, abs(vNo.y)), y = vF.y, nz = side > .5 ? sign(vNo.x) : sign(vNo.z), u = side > .5 ? vF.z : vF.x, W = side > .5 ? vSc.z : vSc.x, H = vSc.y, bid = floor(sd * 977.) + side * 31. + nz * 7.;
  vec3 V = normalize(vW - cameraPosition), d = vec3(side > .5 ? V.z : V.x, V.y, max(-(side > .5 ? V.x : V.z) * nz, .035)); vec2 fw = vec2(fwidth(u), fwidth(y)) * .6 + 1e-4;
  float n1 = texture2D(uNoise, vec2(u * .11 + sd * 9., y * .012)).a, n2 = texture2D(uNoise, vec2(u, y) * .031 + sd).r, pk = fract(sd * 11.3);
  vec3 wall = pk < .25 ? vec3(.150, .142, .130) : pk < .5 ? vec3(.070, .088, .098) : pk < .68 ? vec3(.150, .080, .054) : pk < .85 ? vec3(.205, .203, .188) : vec3(.048, .043, .040);
  vec3 ac = mix(vec3(.05, .85, .78), vec3(1., .28, .12), step(.55, fract(sd * 23.)));
  fE = vec3(0.); fN = vec3(0.); fM = 0.; fR = .62;
  if (roof > .5) { fR = .75; return wall * (.45 + .5 * n2); }
  // five kinds of front: glass curtain, punched concrete, balconies, ribbon glazing, deep fins
  float st = floor(fract(sd * 71.7) * 5.), cw = 1.6, ch = 3.7, a = .035, b0 = .03, b1 = .78, rec = .05, dep = 6., office = 1.;
  if (st > 3.5) { cw = 1.9; ch = 3.8; a = .32; b0 = .2; b1 = .3; rec = .62; }
  else if (st > 2.5) { cw = 2.5; ch = 3.5; a = 0.; b0 = 1.; b1 = .5; rec = .24; }
  else if (st > 1.5) { cw = 4.4; ch = 3.15; a = .16; b0 = .02; b1 = .28; rec = 1.2; office = 0.; }
  else if (st > .5) { cw = 3.; ch = 3.3; a = .52; b0 = .95; b1 = .45; rec = .30; office = step(.6, fract(sd * 5.3)); }
  else wall *= .55;
  cw = W / max(1., floor(W / cw + .5)); wall *= (.55 + .75 * n1) * (.8 + .4 * n2);
  vec3 alb = wall; float gl = 0.;
  if (y > 5.2) {
    vec2 g = vec2((u + W * .5) / cw, (y - 5.2) / ch), c0 = floor(g), id = c0 + vec2(bid, floor(sd * 131.)), p = (g - c0) * vec2(cw, ch), lo = vec2(a, b0), hi = vec2(cw - a, ch - b1);
    float far = smoothstep(.16, .5, max(fw.x / cw, fw.y / ch)), wn = mix(bx(p, lo, hi, fw), (hi.x - lo.x) * (hi.y - lo.y) / (cw * ch), far) * step(y, H - 1.5);
    float h = hash21(id), hf = hash21(vec2(c0.y, floor(sd * 977.))), lf = mix(.16, .58, vB.y), lit = step(1. - lf, h * .55 + hf * .45) * smoothstep(-.02, .02, uPower * 1.05 - hash21(id + 9.)); lit = mix(lit, lf * .8 * uPower, smoothstep(.5, 1.2, max(fw.x / cw, fw.y / ch)));
    vec3 wc = mix(vec3(1., .58, .26), vec3(.62, .86, 1.), step(mix(.80, .42, office), hash21(id + 4.))) * lit * (.4 + 1.9 * hash21(id + 2.) * hash21(id + 6.));
    alb *= 1. - .45 * (1. - far) * max(1. - smoothstep(.010, .012 + fw.x * 2., min(p.x, cw - p.x)), 1. - smoothstep(.012, .014 + fw.y * 2., p.y)); // panel joints
    vec3 c = vec3(.010, .015, .018), eI = vec3(.40); float gg = .9;
    if (far < .98 && wn > .003) { vec2 q = p + d.xy / d.z * rec; vec3 c1 = c, e1 = vec3(0.); float g1 = 0.;
      if (q.x > lo.x && q.x < hi.x && q.y > lo.y && q.y < hi.y) { vec2 m = hi - lo, k = q - lo; float pn = max(1., floor(m.x / 1.25 + .5)), mu = abs(fract(k.x / m.x * pn + .5) - .5) * m.x / pn, fr = 1. - smoothstep(.026, .030 + fw.x * 2., mu); fr = max(fr, 1. - smoothstep(.04, .044 + fw.y * 2., min(k.y, m.y - k.y)));
        e1 = room(q, d, vec2(cw, ch - .25), dep, id, office); float cu = hash21(id + 17.); // curtains at home, blinds at work
        float cov = office > .5 ? step((m.y - k.y) / m.y, (cu - .5) * 1.5) : step(1. - cu * .8, abs(k.x / m.x - .5) * 2.); e1 = mix(e1, office > .5 ? vec3(.42) * (.6 + .4 * step(.4, fract(k.y * 9.))) : vec3(.62, .54, .42) * (.62 + .3 * sin(k.x * 34.)), cov * .9);
        c1 = mix(c1, vec3(.035), fr); g1 = 1. - fr; e1 *= g1; }
      else { float top = step(hi.y, q.y), bot = step(q.y, lo.y); c1 = wall * mix(mix(.55, .22, top), 1.2, bot * (1. - top)); e1 = vec3(.10) * (1. - bot); }
      if (st > 1.5 && st < 2.5) { float rk = fract(sd * 3.9), al = (rk < .4 ? .97 : rk < .72 ? 1. - smoothstep(.020, .024 + fw.x * 2., abs(fract(p.x * 6.5) - .5) / 6.5) : .5) * step(p.y, 1.); al = max(al, bx(p, vec2(0., .98), vec2(cw, 1.06), fw)); c1 = mix(c1, rk < .4 ? wall * 1.05 : rk < .72 ? vec3(.03) : vec3(.03, .05, .05), al); g1 *= 1. - al; e1 *= 1. - al * .92; }
      c = mix(c1, c, far); eI = mix(e1, eI, far); gg = mix(g1, gg, far); }
    alb = mix(alb, c, wn); gl = gg * wn; fE = wc * eI * wn;
    if (st > .5 && st < 1.5 && far < .9) { vec2 o = p - vec2(cw * .5 - .47 + (hash21(id + 23.) - .5) * .8, .16); float on = step(.52, hash21(id + 21.)); alb *= 1. - .55 * on * bx(o + vec2(-.06, .16), vec2(0.), vec2(.94, .6), fw + .05); float fan = 1. - smoothstep(.21, .23 + fw.x, length(o - vec2(.33, .3))); alb = mix(alb, vec3(.20, .21, .20) * (.8 + .2 * step(.5, fract(o.y * 13.))) * (1. - .8 * fan), on * bx(o, vec2(0.), vec2(.94, .6), fw)); } // air conditioners
    if (st > 3.5) fE += wall * vec3(1., .62, .34) * exp(-(y - 5.2) * .05) * 1.5 * uPower * (1. - wn);
    if (gl > .4) { float r = hash21(id + 31.) - .5, r2 = hash21(id + 37.) - .5; fN = vec3(side < .5 ? r : 0., r2, side > .5 ? r : 0.) * .035; } // no two panes hang quite true
    float ed = W * .5 - abs(u), ln = (1. - smoothstep(.07, .09 + fw.x * 2., abs(ed - .2))) * min(1., .14 / fw.x); fE += ac * step(.62, fract(sd * 29.)) * ln * (2.6 + 5. * smoothstep(.72, 1., fract(y * .011 - uTime * .15 + sd * 5.))) * uPower;
    fE += ac * step(.35, fract(sd * 13.)) * bx(vec2(0., y), vec2(-1., H - 1.6), vec2(1., H - 1.42), fw) * 3.6 * uPower;
  } else {
    float sw = W / max(1., floor(W / 6.6 + .5)), gx = (u + W * .5) / sw, k = floor(gx), mir = side > .5 ? step(0., nz) : step(nz, 0.); vec2 id = vec2(k + bid * 3., floor(sd * 577.)), p = vec2((gx - k) * sw, y); float h1 = hash21(id), h2 = hash21(id + 5.), on = step(h1, .8) * smoothstep(.15, .5, uPower * 1.1 - h2 * .5);
    vec3 tint = h2 < .3 ? vec3(1., .74, .46) : h2 < .6 ? vec3(1., .86, .70) : h2 < .82 ? vec3(.70, .92, 1.) : vec3(1., .55, .50); float win = bx(p, vec2(.35, .35), vec2(sw - .35, 3.25), fw); alb = mix(vec3(.05), wall, .35);
    if (h1 < .8) { vec2 q = p + d.xy / d.z * .35; if (q.x > .35 && q.x < sw - .35 && q.y > .35 && q.y < 3.25) { float mu = abs(fract((q.x - .35) / 1.45) - .5) * 1.45, fr = smoothstep(.69, .70, mu); fE = shop(q, d, vec2(sw, 3.6), id) * tint * win * on * 1.25 * (1. - fr); gl = win * (1. - fr); alb = mix(alb, vec3(.012), win); } else fE = tint * .16 * win * on; }
    else alb = mix(alb, mix(vec3(.15, .16, .16), tint * .14, .4) * (.55 + .45 * abs(sin(y * 22.))) * (.7 + .5 * n2), win); // rolled down for the storm
    float sg = bx(p, vec2(.12, 3.5), vec2(sw - .12, 4.72), fw), slot = floor(h2 * 16.); vec2 su = clamp(vec2(mir > .5 ? 1. - p.x / sw : p.x / sw, (y - 3.5) / 1.22), .01, .99); vec3 tx = texture2D(tShop, (vec2(mod(slot, 2.), 7. - floor(slot * .5)) + su) / vec2(2., 8.)).rgb;
    fE += tx * mix(.05, 1.7, smoothstep(.1, .5, uPower * 1.1 - h1 * .45)) * sg + tint * bx(p, vec2(0., 4.92), vec2(sw, 5.02), fw) * 2. * uPower; alb = mix(alb, tx * .3, sg); }
  fR = mix(mix(.62, .38, uWet) + .2 * n2, .05, gl); fM = .35 * gl; return alb; }`;
function frontMat(tex) {
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff }), {
    key: 'front', uniforms: { tShop: { value: tex } }, vPars: 'attribute vec3 aB; varying vec3 vB, vF, vNo, vSc;', vMain: 'vB = aB; vNo = normal; vSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vF = position * vSc;',
    fPars: FRONT, color: 'diffuseColor.rgb = front();', surf: 'roughnessFactor = fR; metalnessFactor = fM;', normal: `{ vec3 nW = normalize((vec4(normal, 0.) * viewMatrix).xyz); nW = normalize(nW + fN); ${toViewN} }`, emis: 'totalEmissiveRadiance += fE;',
  });
}

// Big screens: adverts that wipe from one to the next, and the evacuation order when the siren sounds.
function screenMat(tex, board) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: tex }, tB: { value: board } }, toneMapped: false, side: THREE.DoubleSide, vertexShader: 'attribute vec4 aUv; varying vec2 vQ; varying vec3 vP; varying float vI; void main(){ vQ = uv; vI = aUv.x; vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float uTime, uPower, uAlarm; uniform sampler2D map, tB; varying vec2 vQ; varying vec3 vP; varying float vI;
      vec3 ad(float k){ return texture2D(map, vec2((mod(k, 4.) + clamp(vQ.x, .012, .988)) * .25, vQ.y * .3516)).rgb; }
      void main(){ float t = uTime / 5.5 + vI * 3.7, k = floor(t), f = fract(t); vec3 c = mix(ad(k + vI * 4.), ad(k + 1. + vI * 4.), smoothstep(-.02, .02, smoothstep(.90, 1., f) * 1.1 - vQ.x - .04)); c += .7 * exp(-pow((smoothstep(.90, 1., f) * 1.1 - vQ.x - .04) * 30., 2.)) * step(.9, f);
        vec2 b = vec2(vQ.x, (vQ.y - .5) * 3.73 + .5); vec3 al = b.y > 0. && b.y < 1. ? texture2D(tB, b).rgb * 1.6 : vec3(1., .10, .03) * step(.5, fract((vQ.x * 1.43 + vQ.y * sign(vQ.y - .5)) * 5. - uTime * .7)) * step(.03, abs(vQ.y - .5) - .15) * .8;
        c = mix(c * (.35 + .65 * uPower), al * (.75 + .35 * sin(uTime * 7.)), step(.5, uAlarm)); vec2 px = vQ * vec2(150., 105.), g = abs(fract(px) - .5); float lod = clamp(max(fwidth(px.x), fwidth(px.y)) * 1.4, 0., 1.); c *= mix(1.45 * smoothstep(.5, .28, max(g.x, g.y)), 1., lod);
        c *= .93 + .07 * sin(vQ.y * 40. - uTime * 9.); gl_FragColor = vec4(c * c * 3.1 * (gl_FrontFacing ? 1. : .01), 1.); }` });
}

export function buildCity(scene, um, board) {
  const R = rng(4242), lots = [], Q = rng(907);
  for (let gx = 30; gx < 900; gx += 31) for (let gz = -118; gz < 500; gz += 31) {
    const x = gx + (R() - 0.5) * 6, z = gz + (R() - 0.5) * 6, p = pathA.project(x, z), d = Math.sqrt(p.dist2);
    if (d < 27) continue; if (groundAt(x, z) > 46) continue; if (x < 440 && z < 8 && Math.hypot(x - 262, z + 86) < 58) continue; if (Math.abs(x - 8) < 24) continue; if (R() < 0.08) continue;
    const c = Math.exp(-((x - 430) ** 2 + (z - 190) ** 2) / 230 ** 2); let h = 14 + R() * 20 + c * (40 + R() * 165);
    if (z < -14) h = x < 440 ? 7 + R() * 9 : h * 0.45; if (x > 600) h *= 0.55;
    lots.push({ x, z, w: 16 + R() * 10, d: 16 + R() * 10, h, s: R(), l: R(), near: d < 48 });
  }
  const box = () => new Builder().mat('#fff').box(0, 0.5, 0, 1, 1, 1);
  const step = () => new Builder().mat('#fff').box(0, 0.31, 0, 1, 0.62, 1).box(0.04, 0.74, 0.03, 0.74, 0.24, 0.74).box(0.05, 0.93, 0.03, 0.42, 0.14, 0.44);
  const slant = () => { const b = new Builder().mat('#fff').box(0, 0.43, 0, 1, 0.86, 1); b.quad([-0.5, 0.86, 0.5], [0.5, 0.86, 0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5]); b.quad([0.5, 0.86, -0.5], [-0.5, 0.86, -0.5], [-0.5, 1, -0.5], [0.5, 1, -0.5]); b.tri([-0.5, 0.86, -0.5], [-0.5, 0.86, 0.5], [-0.5, 1, -0.5]); b.tri([0.5, 0.86, 0.5], [0.5, 0.86, -0.5], [0.5, 1, -0.5]); return b; };
  const geos = [box(), step(), slant()].map((b) => b.build()), mat = frontMat(shopAtlas()), by = [[], [], []];
  lots.forEach((l) => { l.k = l.h > 60 ? 1 + (R() * 2 | 0) : l.h > 34 ? (R() * 3) | 0 : 0; by[l.k].push(l); });
  by.forEach((L, k) => { if (!L.length) return; const g = geos[k].clone(), a = new Float32Array(L.length * 3), m = new THREE.InstancedMesh(g, mat, L.length); L.forEach((l, i) => { place(m, i, l.x, groundAt(l.x, l.z) - 0.4, l.z, 0, [l.w, l.h, l.d]); a.set([l.s, l.l, (l.w + l.d) / 2], i * 3); }); g.setAttribute('aB', new THREE.InstancedBufferAttribute(a, 3)); m.receiveShadow = true; m.frustumCulled = false; scene.add(m); still(m, { most: 150, reflect: 0 }); });

  const b = new Builder(), top = (l) => groundAt(l.x, l.z) + l.h - 0.4;
  lots.filter((l) => l.h > 90).forEach((l, i) => { const y = top(l) - 1; b.S = i * 1.7; b.mat('#2c3438', 0.5, 0.6).beam([l.x, y, l.z], [l.x, y + 14 + l.s * 16, l.z], 0.5); b.mat('#ff2a14', 0.4, 0, 14, 2).box(l.x, y + 15 + l.s * 16, l.z, 1.1, 1.1, 1.1); });
  // rooftop plant: tanks, cooling units, parapets
  const tank = new Builder().mat('#8b9497', 0.55, 0.45).cyl(0, 0.9, 0, 1, 1, 1.9, 12).lathe([[1, 2.8], [0.55, 3.15], [0, 3.2]], 12).mat('#2c3438', 0.6, 0.5).box(0.6, 0.45, 0.6, 0.12, 0.9, 0.12).box(-0.6, 0.45, 0.6, 0.12, 0.9, 0.12).box(0.6, 0.45, -0.6, 0.12, 0.9, 0.12).box(-0.6, 0.45, -0.6, 0.12, 0.9, 0.12).build();
  const plant = new Builder().mat('#646e72', 0.6, 0.35).box(0, 0.8, 0, 3, 1.6, 2).mat('#22282b', 0.8).lathe([[0.72, 1.62], [0.72, 1.86], [0.6, 1.86], [0.56, 1.66], [0, 1.66]], 14).mat('#4d575c', 0.6, 0.4).box(2.4, 0.5, 0.3, 1.8, 1, 1.2).build(), T = [], P = [];
  lots.filter((l) => l.k < 2 && l.h < 130).forEach((l) => { const f = l.k ? 0.18 : 0.36, y = top(l) - 0.05; for (let i = 0; i < 3; i++) (Q() < 0.45 ? T : P).push([l.x + (Q() - 0.5) * 2 * f * l.w, y, l.z + (Q() - 0.5) * 2 * f * l.d, Q() * 6, 0.8 + Q() * 0.7]); });
  const tm = inst(tank, um, T.length, scene, { far: coarse(tank, 0.55), lod: 260, cut: 1500 }), pm = inst(plant, um, P.length, scene, { far: coarse(plant, 0.6), lod: 260, cut: 1500 }); T.forEach((t, i) => place(tm, i, ...t)); P.forEach((t, i) => place(pm, i, t[0], t[1], t[2], t[3] > 3 ? 0 : 1.5708, t[4]));

  // signs hung toward the road, several to a house, and the big screens
  const tex = signAtlas(), near = lots.filter((l) => l.near), SN = [], BL = [];
  near.forEach((l) => { const p = pathA.project(l.x, l.z), c = pathA.at(p.s, 0, {}), sd = Math.sign(p.d), y = groundAt(l.x, l.z), face = Math.atan2(-c.tx, -c.tz), ex = Math.abs(c.rx) * l.w / 2 + Math.abs(c.rz) * l.d / 2, al = Math.abs(c.tx) * l.w / 2 + Math.abs(c.tz) * l.d / 2;
    const n = l.h > 15 ? 1 + (Q() * 3 | 0) : 0; for (let i = 0; i < n; i++) { const big = i === 0 && Q() < 0.62, h = big ? 11 + Q() * 3.5 : 4.4 + Q() * 3.4, w = h * 0.2, o = (i / Math.max(1, n - 1) - 0.5) * 1.5 * al * (n > 1 ? 1 : 0), e = ex + w / 2 + 0.25, px = l.x - c.rx * sd * e + c.tx * o, pz = l.z - c.rz * sd * e + c.tz * o, py = y + h / 2 + 5.6 + Q() * (big ? 3 : Math.max(0, Math.min(13, l.h - h - 9))); if (py + h / 2 > y + l.h) continue; SN.push([px, py, pz, face, [w, h, 1], (Q() * 16) | 0]); b.mat('#20282c', 0.5, 0.6).box(px, py, pz, 0.16, h + 0.4, 0.16); for (const k of [-0.4, 0.4]) b.beam([px, py + k * h, pz], [px + c.rx * sd * (w / 2 + 0.5), py + k * h, pz + c.rz * sd * (w / 2 + 0.5)], 0.1); }
    if (l.h > 38 && Q() < 0.5) { const w = Math.min(17, al * 1.5), h = w * 0.7, py = y + 15 + h / 2 + Q() * Math.min(26, l.h * 0.62 - h - 15 > 0 ? l.h * 0.62 - h - 15 : 0), ry = Math.atan2(-c.rx * sd, -c.rz * sd), q = [l.x - c.rx * sd * (ex + 0.75), py, l.z - c.rz * sd * (ex + 0.75)]; if (Math.abs(Math.abs(Math.sin(ry * 2))) < 0.25) { BL.push([...q, ry, [w, h, 1], Q()]); b.mat('#161c1f', 0.6, 0.4).at(q[0] + c.rx * sd * 0.35, q[1], q[2] + c.rz * sd * 0.35, ry).box(0, 0, -0.1, w + 0.7, h + 0.7, 0.4).xf(null); } } });
  const sg = new THREE.PlaneGeometry(1, 1), sm = new THREE.InstancedMesh(sg, glowMat(tex, 3.4), SN.length), uv = new Float32Array(SN.length * 4); SN.forEach((s, i) => { place(sm, i, s[0], s[1], s[2], s[3], s[4]); uv.set([s[5] / 16, 1 - 640 / 1024, 1 / 16, 640 / 1024], i * 4); }); sg.setAttribute('aUv', new THREE.InstancedBufferAttribute(uv, 4)); sm.frustumCulled = false; scene.add(sm);
  const bg = new THREE.PlaneGeometry(1, 1), bm = new THREE.InstancedMesh(bg, screenMat(tex, board.tex), BL.length), bu = new Float32Array(BL.length * 4); BL.forEach((s, i) => { place(bm, i, s[0], s[1], s[2], s[3], s[4]); bu.set([s[5], 0, 0, 0], i * 4); }); bg.setAttribute('aUv', new THREE.InstancedBufferAttribute(bu, 4)); bm.frustumCulled = false; scene.add(bm);

  // lantern strings over the first straight, thin frames of light over the second
  const LN = [], w = new Builder().mat('#14181a', 0.7, 0.3);
  for (let s = 96; s < 430; s += 17) { if (Math.abs(s - 250) < 9) continue; const n = 15, c = pathA.at(s, 0, {}), e = c.hw + 1.25; let a = null; for (let i = 0; i <= n + 1; i++) { const t = (i / (n + 1)) * 2 - 1, y = c.y + 9.1 - 1.5 * (1 - t * t), q = [c.x + c.rx * e * t, y, c.z + c.rz * e * t]; if (a) w.beam(a, q, 0.035); a = q; if (i && i <= n) LN.push([q[0], y - 0.38, q[2], s + i]); } }
  const globe = (lo) => { const b = new Builder().mat('#ffb060', 0.5, 0, 5.2, 1).lathe(lo ? [[0.10, -0.26], [0.27, 0], [0.10, 0.26]] : [[0.10, -0.26], [0.24, -0.16], [0.28, 0], [0.24, 0.16], [0.10, 0.26]], lo ? 5 : 10); return lo ? b.build() : b.mat('#2a1410', 0.7).lathe([[0, 0.31], [0.11, 0.30], [0.11, 0.25]], 8).lathe([[0.11, -0.25], [0.11, -0.30], [0, -0.31]], 8).mat('#c8371d', 0.7).box(0, -0.45, 0, 0.03, 0.3, 0.03).build(); }, lm = inst(globe(), um, LN.length, scene, { far: globe(true), lod: 90, cut: 1100 }), col = ['#ffffff', '#ffffff', '#ff8a5a', '#bff6ea']; LN.forEach((q, i) => { place(lm, i, q[0], q[1], q[2], i, 0.92 + 0.16 * Q()); lm.setColorAt(i, new THREE.Color(col[(q[3] * 7) % 4 | 0])); });
  for (let s = 612; s < 950; s += 48) { const c = pathA.at(s, 0, {}), e = c.hw + 1.7, pt = (l, h) => [c.x + c.rx * l, c.y + h, c.z + c.rz * l], F = [pt(-e, -1.5), pt(-e, 9.4), pt(-e + 2.6, 11.8), pt(e - 2.6, 11.8), pt(e, 9.4), pt(e, -1.5)]; for (let i = 0; i < 5; i++) { w.mat('#1a2124', 0.45, 0.6).beam(F[i], F[i + 1], 0.55, 0.42); const [p, q] = [F[i], F[i + 1]], k = 0.31; w.S = s * 3 + i * 40; w.mat('#fff', 0.4, 0, 4.6, 3).beam([p[0] - c.tx * k, p[1], p[2] - c.tz * k], [q[0] - c.tx * k, q[1], q[2] - c.tz * k], 0.1, 0.16); } }
  scene.add(b.mesh(um), w.mesh(um));
  return { lots };
}

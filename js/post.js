// HDR frame: scene -> half-res history (reflections, occlusion, bloom, sun shafts, lens) -> motion blur and grade -> anti-aliased, sharpened output.
import * as THREE from 'three';
import { U, COMMON, pass, blit } from './gfx.js';

const HF = THREE.HalfFloatType;
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
const free = (l) => { for (const t of l) { t.depthTexture?.dispose(); t.dispose(); } };
const D = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
export const FILM = `vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); } vec3 film(vec3 x){ x *= .72; vec3 a = aces(x); float p = max(x.r, max(x.g, x.b)), q = aces(vec3(p)).r; vec3 b = mix(x / max(p, 1e-4), vec3(1.), pow(q, 12.) * .34) * q; return mix(a, b, .5); }`; // brightness to screen colour; keeps neon saturated instead of clipping to white
const IGN = 'float ig(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }\n';

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.prevVP = new THREE.Matrix4(); this.first = true; this.feat = { ao: 1, lens: 1 };
    this.keep = 0.88; // share of the previous picture kept by the averaging pass
    this.g = { // grade, driven by the director
      exposure: 1, sat: 1.06, contrast: 1.06, lift: new THREE.Color(0, 0.006, 0.012), gain: new THREE.Color(1.03, 1, 0.97),
      vignette: 0.34, grain: 0.022, blur: 1, aberration: 0.0008, drops: 0, water: 0, flash: 0, fade: 0, bars: 0, streak: 0, bloom: 0.07, shafts: 0.5, flare: 1,
      dof: 0, focus: 8, ghost: 0, // lens blur for staged shots
      hue: new THREE.Color(0.8, 0.9, 1), aura: new THREE.Color(0, 0, 0), // light around the edge of the picture
    };
    this.mHist = pass(`uniform sampler2D tCol, tDep; uniform vec2 uNF; void main(){
      vec3 c = texture2D(tCol, vUv).rgb; float z = texture2D(tDep, vUv).x;
      float d = uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x));
      if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.);
      gl_FragColor = vec4(clamp(c, 0., 60.), d); }`, D({ tCol: null, tDep: null, uNF: new THREE.Vector2() }));
    // Occlusion from depth: creases, contact under cars and barriers, the foot of buildings.
    this.mAO = pass(`${IGN}uniform highp sampler2D t; uniform vec2 pj, px, nf; uniform float fr;
      float ld(vec2 u){ return nf.x * nf.y / (nf.y - texture2D(t, u).x * (nf.y - nf.x)); }
      vec3 vp(vec2 u){ return vec3((u * 2. - 1.) * pj, -1.) * ld(u); }
      void main(){ vec2 c = (floor(vUv / px) + .5) * px; float d = ld(c); if (d > 420.) { gl_FragColor = vec4(1.); return; }
        vec3 P = vec3((c * 2. - 1.) * pj, -1.) * d, r = vp(c + vec2(px.x, 0.)) - P, l = P - vp(c - vec2(px.x, 0.)), u = vp(c + vec2(0., px.y)) - P, b = P - vp(c - vec2(0., px.y));
        vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
        float R = mix(.75, 7., smoothstep(4., 150., d)), rp = min(R / (pj.y * d) * .5, .11), j = ig(gl_FragCoord.xy + fr) * 6.2832, o = 0.;
        for (int i = 0; i < 11; i++){ float a = j + float(i) * 2.39996, k = sqrt((float(i) + .6) / 11.); vec2 q2 = (floor((c + vec2(cos(a) * pj.y / pj.x, sin(a)) * k * rp) / px) + .5) * px; vec3 v = vp(q2) - P; float q = dot(v, v); o += max(dot(v, N) - .006 * d - .012, 0.) / (q + .05 * R) * smoothstep(R * R * 2.2, R * R * .2, q); }
        gl_FragColor = vec4(clamp(1. - o * R * .26, 0., 1.)); }`, D({ t: null, pj: new THREE.Vector2(), px: new THREE.Vector2(), nf: new THREE.Vector2(), fr: 0 }));
    this.mAOB = pass(`uniform sampler2D t; uniform highp sampler2D z; uniform vec2 px, nf; float ld(vec2 u){ return nf.x * nf.y / (nf.y - texture2D(z, u).x * (nf.y - nf.x)); }
      void main(){ float d = ld(vUv), s = 0., w = 0.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 u = vUv + vec2(x, y) * px * 1.5; float e = ld(u), k = max(1. - abs(e - d) / (.03 * d + .12), .02); s += texture2D(t, u).r * k; w += k; } gl_FragColor = vec4(s / w); }`, D({ t: null, z: null, px: new THREE.Vector2(), nf: new THREE.Vector2() }));
    // Every still part of the world is averaged with where it was a moment ago: wet reflections, shading noise and thin bright lines settle down.
    this.mAcc = pass(`uniform sampler2D tCol, tOld, tAO; uniform highp sampler2D tDep; uniform mat4 uInv, uPrev; uniform vec2 px, nf; uniform float keep, aoK;
      vec3 tm(vec3 c){ return c / (1. + max(c.r, max(c.g, c.b))); } vec3 un(vec3 c){ return c / max(1. - max(c.r, max(c.g, c.b)), 1e-3); }
      vec3 at(vec2 u){ vec3 c = texture2D(tCol, u).rgb; if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.); return tm(clamp(c, 0., 400.)); }
      void main(){ vec4 c = texture2D(tCol, vUv); float a = clamp(c.a, 0., 1.), z = texture2D(tDep, vUv).x; vec3 n = at(vUv);
        float ao = 1.; if (aoK > .01) { float d = nf.x * nf.y / (nf.y - z * (nf.y - nf.x)); vec3 l = un(n); float lm = dot(l, vec3(.3, .5, .2)); ao = mix(1., texture2D(tAO, vUv).r, aoK * exp(-d * .0032) / (1. + lm * lm * 1.5)); }
        if (keep > .01 && a > .5) { vec4 wp = uInv * vec4(vec3(vUv, z) * 2. - 1., 1.); wp /= wp.w; vec4 pp = uPrev * vec4(wp.xyz, 1.); vec2 q = pp.xy / pp.w * .5 + .5;
          if (pp.w > 0. && q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec3 m = n, v = n * n; for (int i = 0; i < 8; i++) { int k = i < 4 ? i : i + 1; vec3 s = at(vUv + vec2(float(k % 3) - 1., float(k / 3) - 1.) * px); m += s; v += s * s; } m /= 9.; v = sqrt(max(v / 9. - m * m, 0.)) * 1.3 + .004;
            vec4 o = texture2D(tOld, q); vec3 h = tm(max(o.rgb, 0.)) / 1.; h = clamp(h, (m - v) * ao, (m + v) * ao); float mv = length((q - vUv) / px); n = mix(n * ao, h, keep * step(.5, o.a) * mix(1., .82, smoothstep(2., 40., mv))); ao = 1.; } }
        gl_FragColor = vec4(un(n * ao), a); }`, D({ tCol: null, tOld: null, tAO: null, tDep: null, uInv: new THREE.Matrix4(), uPrev: this.prevVP, px: new THREE.Vector2(), nf: new THREE.Vector2(), keep: 0, aoK: 0 }));
    this.mDown = pass(`uniform sampler2D t; uniform vec2 px; uniform float k;
      vec3 s(vec2 o){ vec3 c = texture2D(t, vUv + o * px).rgb; return k > .5 ? c / (1. + max(c.r, max(c.g, c.b)) * .35) : c; }
      void main(){ vec3 c = s(vec2(0.)) * .25;
        c += (s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * .125;
        c += (s(vec2(-2,0)) + s(vec2(2,0)) + s(vec2(0,-2)) + s(vec2(0,2))) * .0625;
        if (k > .5) c = c / max(1. - max(c.r, max(c.g, c.b)) * .35, .02);
        gl_FragColor = vec4(c, 1.); }`, D({ t: null, px: new THREE.Vector2(), k: 0 }));
    this.mUp = pass(`uniform sampler2D t, tB; uniform vec2 px; uniform float w; void main(){
        vec3 c = texture2D(t, vUv).rgb * 4.;
        c += (texture2D(t, vUv + vec2(-1,0)*px).rgb + texture2D(t, vUv + vec2(1,0)*px).rgb + texture2D(t, vUv + vec2(0,-1)*px).rgb + texture2D(t, vUv + vec2(0,1)*px).rgb) * 2.;
        c += texture2D(t, vUv + vec2(-1,-1)*px).rgb + texture2D(t, vUv + vec2(1,-1)*px).rgb + texture2D(t, vUv + vec2(-1,1)*px).rgb + texture2D(t, vUv + vec2(1,1)*px).rgb;
        gl_FragColor = vec4(mix(texture2D(tB, vUv).rgb, c / 16., w), 1.); }`, D({ t: null, tB: null, px: new THREE.Vector2(), w: 0.6 }));
    // Only the hottest lights reach the glass: long horizontal streaks and faint ghosts, as from an anamorphic lens.
    this.mHot = pass(`uniform sampler2D t; uniform float lim; void main(){ vec3 c = texture2D(t, vUv).rgb; float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(min(c * smoothstep(lim, lim * 3., m), vec3(24.)), 1.); }`, D({ t: null, lim: 2 }));
    this.mWide = pass(`uniform sampler2D t; uniform float st; void main(){ vec3 c = texture2D(t, vUv).rgb * .22; float w = .22;
        for (int i = 1; i < 5; i++){ float k = exp(-float(i) * .42) * .2; c += (texture2D(t, vUv + vec2(float(i) * st, 0.)).rgb + texture2D(t, vUv - vec2(float(i) * st, 0.)).rgb) * k; w += 2. * k; } gl_FragColor = vec4(c / w, 1.); }`, D({ t: null, st: 0 }));
    this.mRays = pass(`${IGN}uniform sampler2D t; uniform vec3 sun; uniform float asp;
      void main(){ vec2 d = (sun.xy - vUv) * .82 / 26.; vec2 p = vUv + d * ig(gl_FragCoord.xy); vec3 a = vec3(0.); float w = 1., ws = 0.;
        for (int i = 0; i < 26; i++){ vec4 s = texture2D(t, clamp(p, .001, .999)); vec2 q = (p - sun.xy) * vec2(asp, 1.);
          float m = step(3000., s.a) * exp(-dot(q, q) * 7.); a += min(s.rgb, vec3(2.4)) * m * w; ws += w; w *= .955; p += d; }
        vec2 fd = (vUv - sun.xy) * vec2(asp, 1.); gl_FragColor = vec4(a / ws * sun.z * (.12 + .88 * exp(-dot(fd, fd) * 2.6)), 1.); }`, D({ t: null, sun: new THREE.Vector3(), asp: 1.7 }));
    // Lens blur with round highlights.
    const COC = 'float coc(float d){ float e = d - focus; e = sign(e) * max(abs(e) - min(2.5, focus * .36), 0.); return clamp(e / max(d, .1), -1.2, 1.) * dof * (d > 3000. ? .16 : 1.); }\n';
    this.mDof = pass(`${IGN}uniform sampler2D t; uniform float dof, focus, asp; ${COC}
      void main(){ vec4 c0 = texture2D(t, vUv); float k0 = coc(c0.a), sky = step(3000., c0.a), j = ig(gl_FragCoord.xy) * 6.2832; vec3 a = vec3(0.); float w = 0., near = 0.;
        for (int i = 0; i < 40; i++){ float q = float(i) * 2.39996 + j * .16, r = sqrt((float(i) + .5) / 40.); vec4 s = texture2D(t, vUv + vec2(cos(q) / asp, sin(q)) * r * dof * 1.1); float k = coc(s.a), over = max(step(k, -.0015), sky * step(s.a, 3000.)), e = over > .5 ? abs(k) * 1.1 : min(abs(k), max(abs(k0), .0008)) * 1.1; float in_ = smoothstep(0., .0025, e - r * dof * 1.1 + .0025); float b = in_ * (1. + min(max(s.r, max(s.g, s.b)), 12.) * .55); a += s.rgb * b; w += b; near += in_ * over; }
        gl_FragColor = vec4(w > .01 ? a / w : c0.rgb, clamp(near / 14., 0., 1.)); }`, D({ t: null, dof: 0, focus: 8, asp: 1.7 }));
    this.mOut = pass(`${COMMON}
      uniform sampler2D tCol, tDep, tBloom, tRays, tAO, tSoft, tHot, tWide, tDof; uniform mat4 uInv, uPrev; uniform vec2 uRes, uNF; uniform vec3 lift, gain;
      uniform float mb, exposure, sat, contrast, vignette, aberration, drops, water, flash, streak, bloom, shafts, flare, aoK, dof, focus, ghost; uniform vec3 aura, hue; uniform vec4 heat; ${COC}
      vec2 dropField(vec2 uv, float n, float seed, out float m){ // beads of rain on the glass, a little out of focus
        vec2 g = uv * vec2(n * uRes.x / uRes.y, n * .8), id = floor(g + vec2(0., hash11(floor(g.x) + seed) * 7.));
        vec2 f = fract(g + vec2(0., hash11(floor(g.x) + seed) * 7.)) - .5;
        float h = hash21(id + seed), t = fract(uTime * (.12 + h * .2) + h * 9.);
        vec2 c = (vec2(hash21(id + 7.1 + seed), hash21(id + 3.7 + seed)) - .5) * .55 - vec2(0., t * t * .28);
        float r = (.05 + .15 * h * h) * step(1. - drops * .6, hash21(id + 11.3 + seed)) * smoothstep(0., .08, t) * (1. - smoothstep(.72, 1., t));
        vec2 v = (f - c) * vec2(1.05 + .25 * sin(h * 40.), .8 + .3 * h); v.x += v.y * v.y * (h - .5) * 4.; float l = length(v);
        m = r > .001 ? 1. - smoothstep(r * .15, r, l) : 0.; return v / max(r, 1e-3) * m; }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), f.x), mix(hash21(i + vec2(0., 1.)), hash21(i + 1.), f.x), f.y); }
      float film2(vec2 p){ p.x += .10 * vn(vec2(p.x * 3., p.y * 2.2 + uTime * 1.3)); return vn(vec2(p.x * 4.6, p.y * 1.5 + uTime * 2.3)) + .42 * vn(vec2(p.x * 11. + 3., p.y * 2.6 + uTime * 3.7)); } // a sheet of sea water sliding down the lens
      ${FILM}
      void main(){
        vec2 uv = vUv, off = vec2(0.), ctr = vUv - .5; float dm = 0., edge = dot(ctr, ctr);
        float sheet = 0.; vec2 sg = vec2(0.); if (water > .01){ vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y), e = vec2(.02, 0.); float h0 = film2(p); sg = vec2(film2(p + e.xy) - h0, film2(p + e.yx) - h0) / e.x; float k = min(water, 1.2); off += sg * k * .0052; sheet = clamp(k * smoothstep(.40, 1.0, h0) * 1.25, 0., 1.); }
        if (heat.w > .01) { vec2 h = (vUv - heat.xy) * vec2(uRes.x / uRes.y, 1.) / heat.z; float f = exp(-dot(h, h) * 1.3) * heat.w; if (f > .02) off += (texture2D(uNoise, vUv * vec2(uRes.x / uRes.y, 1.) * 1.7 - vec2(0., uTime * 1.3)).rg - .5) * f * .011; } // air shivering behind the jets
        uv = clamp(uv - off, .001, .999);
        vec4 c0 = texture2D(tCol, uv); c0.a = clamp(c0.a, 0., 1.); if (!(c0.r + c0.g + c0.b < 1e5)) c0.rgb = vec3(0.); c0.rgb = max(c0.rgb, 0.); float z = texture2D(tDep, uv).x;
        if (ghost > .5) { vec2 tx = 1. / uRes; vec3 a = vec3(0.); float f = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 s = texture2D(tCol, uv + vec2(x, y) * tx); a += clamp(s.rgb, 0., 60.); f = max(f, step(abs(s.a - .25), .1)); } if (f > .5) { c0.rgb = a / 9.; c0.a = 0.; } } // see-through cars are drawn as a fine pattern: smooth it out
        vec3 col = c0.rgb; vec2 ca = ctr * edge * aberration * 14.;
        { vec4 wp = uInv * vec4(vec3(uv, z) * 2. - 1., 1.); wp /= wp.w;
          vec4 pp = uPrev * vec4(wp.xyz, 1.); vec2 vel = (uv - (pp.xy / pp.w * .5 + .5)) * mb;
          float l = length(vel); if (pp.w < 0.) vel = vec2(0.); if (l > .055) vel *= .055 / l;
          vel *= c0.a; l = min(l, .055) * c0.a; float cl = length(ca);
          if (max(l, cl) * uRes.x > .9){ float j = ign(gl_FragCoord.xy) - .5; vec3 a = col, w = vec3(1.); float hue = min(cl * uRes.x * .5, 1.) * 1.7; bool snap = c0.a > .5 && l * uRes.x > 2.5; // whole pixels only, or the edge of something sharp leaks into the blur beside it
            // blur and colour fringing share the same taps
            for (int i = 0; i < MBN; i++){ float t = (float(i) + j + .5) / float(MBN) - .5; vec2 q = clamp(uv + (vel + ca * 2.) * t, .001, .999); if (snap) q = (floor(q * uRes) + .5) / uRes; vec4 s = texture2D(tCol, q); vec3 k = vec3(1. + hue * t, 1., 1. - hue * t) * (c0.a > .5 ? smoothstep(.82, .99, s.a) : 1.); a += clamp(s.rgb, 0., 400.) * k; w += k; }
            col = a / w; } }
        float d = uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x));
        if (dof > .0005) { vec4 b = texture2D(tDof, uv); col = mix(col, b.rgb, max(smoothstep(.0008, .0035, abs(coc(d))), b.a)); }
        if (sheet > .003 || water > .01) { vec3 so = texture2D(tSoft, uv).rgb; float gl = pow(max(dot(normalize(vec3(-sg * .16, 1.)), normalize(vec3(-.34, .55, .76))), 0.), 46.), burst = smoothstep(.62, 1.15, water) * smoothstep(.35, 1.1, vn(vUv * vec2(9., 5.) + uTime * 2.) + vn(vUv * vec2(23., 13.) - uTime) * .5); col = mix(col, so * 1.04, sheet * .72) + (uHor * .55 + uSunCol * .02) * gl * min(water, 1.); col = mix(col, uHor * 1.15 + so * .25, burst * .62); }
        if (drops > .01){ float m1, m2; vec2 a = dropField(vUv, 8., 1., m1), b = dropField(vUv + .13, 15., 5., m2); dm = max(m1, m2); if (dm > .003) { vec2 q = clamp(vUv - a * .075 - b * .045, .004, .996); vec3 in_ = texture2D(tSoft, q).rgb; float rim = smoothstep(.3, 1., length(a + b)); col = mix(col, in_ * (1.08 - .20 * rim), dm * .62); } }
        if (!(col.r + col.g + col.b < 1e5)) col = vec3(0.);
        vec3 bl = texture2D(tBloom, uv).rgb;
        col = mix(col, bl, bloom + dm * .12) + (texture2D(tRays, uv + vec2(3.1, 3.1) / uRes).rgb + texture2D(tRays, uv + vec2(-3.1, 3.1) / uRes).rgb + texture2D(tRays, uv + vec2(3.1, -3.1) / uRes).rgb + texture2D(tRays, uv - vec2(3.1, 3.1) / uRes).rgb) * .25 * shafts;
        if (flare > .01) { vec3 s = texture2D(tWide, uv).rgb; col += s * vec3(.42, .72, 1.) * .055 * flare;
          vec2 g1 = .5 - ctr * .62, g2 = .5 - ctr * 1.45, g3 = .5 + ctr * .34; vec3 hi = smoothstep(.50, .62, vec3(g1.y, g2.y, g3.y)); // only what stands high in the picture (sun, lamps, signs): the fire of the car ahead of the camera would stand in the sky as a pale column, right where the driver looks
          vec3 gh = texture2D(tHot, g1).rgb * vec3(.35, .8, 1.) * .5 * hi.x + texture2D(tHot, g2).rgb * vec3(1., .5, .25) * .35 * hi.y + texture2D(tHot, g3).rgb * vec3(.5, 1., .7) * .3 * hi.z; col += gh * .02 * flare * smoothstep(.5, .05, edge); }
        if (streak > .01){ float a = atan(ctr.y, ctr.x * uRes.x / uRes.y); float r = length(ctr); float n = texture2D(uNoise, vec2(a * 1.9, uTime * 1.7 - r * .35)).a * texture2D(uNoise, vec2(a * 5.3, uTime * 2.6 - r * .6)).r;
          col += (bl * .8 + vec3(.10, .14, .16)) * smoothstep(.34, .8, n) * smoothstep(.36, .8, r) * streak * .26; }
        col = col * exposure + flash * hue + aura * (.03 + edge * edge * 7.);
        col = film(col);
        float lum = dot(col, vec3(.2126, .7152, .0722));
        col = mix(vec3(lum), col, sat);
        col = mix(vec3(.42), col, contrast);
        col = max(col, 0.) * gain + lift * (1. - lum) * (1. - lum);
        col *= 1. - vignette * smoothstep(.12, .62, edge * 1.35);
        gl_FragColor = vec4(pow(clamp(col, 0., 1.), vec3(1. / 2.2)), 1.); }`,
      { ...U, ...D({ tCol: null, tDep: null, tBloom: null, tRays: null, tAO: null, tSoft: null, tHot: null, tWide: null, tDof: null, uInv: new THREE.Matrix4(), uPrev: this.prevVP, uRes: new THREE.Vector2(), uNF: new THREE.Vector2(), lift: this.g.lift, gain: this.g.gain, mb: 0, exposure: 1, sat: 1, contrast: 1, vignette: 0, aberration: 0, drops: 0, water: 0, flash: 0, streak: 0, bloom: 0, shafts: 0, flare: 0, aoK: 0, dof: 0, focus: 8, ghost: 0, aura: this.g.aura, hue: this.g.hue, heat: new THREE.Vector4(.5, .5, .1, 0) }) },
      { defines: { MBN: 9 } });
    // Last step, at full window resolution: smooth stair-stepped edges, then restore crispness.
    this.mFin = pass(`uniform sampler2D t; uniform vec2 px; uniform float sharp, grain, fade, bars, seed;
      vec3 s(vec2 o){ return texture2D(t, vUv + o * px).rgb; } float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
      float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){ vec3 m = s(vec2(0.)), a = s(vec2(-1., -1.)), b = s(vec2(1., -1.)), c = s(vec2(-1., 1.)), d = s(vec2(1., 1.)); float lm = L(m), la = L(a), lb = L(b), lc = L(c), ld = L(d), lo = min(lm, min(min(la, lb), min(lc, ld))), hi = max(lm, max(max(la, lb), max(lc, ld)));
        vec3 col = m; float ct = hi - lo;
        if (ct > max(.045, hi * .11)) { vec2 g = vec2(-((la + lb) - (lc + ld)), (la + lc) - (lb + ld)); float k = 1. / (min(abs(g.x), abs(g.y)) + max((la + lb + lc + ld) * .03, .008)); g = clamp(g * k, -7., 7.);
          vec3 A = .5 * (s(g * -.16667) + s(g * .16667)), B = A * .5 + .25 * (s(g * -.5) + s(g * .5)); float lB = L(B); col = lB < lo || lB > hi ? A : B; }
        vec3 av = (a + b + c + d) * .25; col = clamp(col + (col - av) * sharp * (1. - smoothstep(.10, .45, ct)), min(min(a, b), min(min(c, d), col)) - .02, max(max(a, b), max(max(c, d), col)) + .02);
        col += (h21(gl_FragCoord.xy + seed) + h21(gl_FragCoord.yx + seed * 1.7) - 1.) * grain * (1.05 - L(col));
        float bar = bars * .115; col *= smoothstep(bar - .001, bar + .001, vUv.y) * (1. - smoothstep(1. - bar - .001, 1. - bar + .001, vUv.y));
        gl_FragColor = vec4(max(col, 0.) * (1. - fade), 1.); }`, D({ t: null, px: new THREE.Vector2(), sharp: 0.45, grain: 0, fade: 0, bars: 0, seed: 0 }));
  }

  // soft: make the new set a little at a time while the old one stays in use, then carry the running picture over
  resize(w, h, scale, samples, soft) {
    const W = Math.max(320, Math.round(w * scale)), H = Math.max(180, Math.round(h * scale)), is = (n) => n.W === W && n.H === H && n.samples === samples;
    if (this.nx) { if (soft && is(this.nx)) return; free(this.nx.made); this.nx = null; } if (is(this)) return;
    const B8 = { type: THREE.UnsignedByteType }, n = { W, H, samples, made: [], set: { dn: [], up: [] }, todo: [['hdr', 1, { depthBuffer: true, samples }], ['acc', 1], ['old', 1], ['ldr', 1, B8], ['hist', 2], ['dofT', 2], ['ao', 2, B8], ['aoB', 2, B8], ['rays', 4], ['hot', 8], ['wide', 8], ['wideB', 8]] };
    for (let i = 0; i < 6; i++) n.todo.push(['dn', 4 << i, {}, i], ['up', 4 << i, {}, i]);
    if (soft && this.hdr) { this.nx = n; return; } this.make(n, 1e9); this.adopt(n); this.first = true;
  }
  make(n, most) { // most: how much to make now, in full-size pictures
    while (n.todo.length && most > 0) { const [k, q, o, i] = n.todo.shift(), t = rt(n.W / q, n.H / q, o); if (k === 'hdr') t.depthTexture = new THREE.DepthTexture(n.W, n.H, THREE.UnsignedIntType); this.r.initRenderTarget(t); n.made.push(t); if (i === undefined) n.set[k] = t; else n.set[k][i] = t; most -= 1 / (q * q); }
  }
  adopt(n, keep) {
    const was = this.made, acc = this.acc; Object.assign(this, n.set, { W: n.W, H: n.H, samples: n.samples, made: n.made }); U.uPx.value = 2 / n.H;
    if (keep) this.from = { acc, was }; else { this.from = null; if (was) free(was); this.see(); }
  }
  see() { U.tHist.value = this.hist.texture; U.tHistB.value = this.dn[0].texture; } // what wet roads and paint mirror: the picture before this one

  render(scene, cam, dt, target = null) {
    const r = this.r, g = this.g, F = this.feat, vp = (this._vp ||= new THREE.Matrix4()); if (this.nx) { this.make(this.nx, 0.9); if (!this.nx.todo.length) { const n = this.nx; this.nx = null; this.adopt(n, true); } }
    cam.updateMatrixWorld();
    vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (this.first) { this.prevVP.copy(vp); this.hdr && r.setRenderTarget(this.hist), r.clear(); }
    U.uPrevVP.value.copy(this.prevVP); U.uFrame.value++;
    r.setRenderTarget(this.hdr); r.clear(); r.render(scene, cam); const from = this.from; if (from) this.see();
    const pj = cam.projectionMatrix.elements, asp = this.W / this.H;
    if (F.ao) { const u = this.mAO.uniforms; u.t.value = this.hdr.depthTexture; u.nf.value.set(cam.near, cam.far); u.pj.value.set(1 / pj[0], 1 / pj[5]); u.px.value.set(1 / this.W, 1 / this.H); u.fr.value = (U.uFrame.value % 8) * 5.588; blit(r, this.mAO, this.ao); const b = this.mAOB.uniforms; b.t.value = this.ao.texture; b.z.value = this.hdr.depthTexture; b.nf.value.set(cam.near, cam.far); b.px.value.set(1 / this.ao.width, 1 / this.ao.height); blit(r, this.mAOB, this.aoB); }
    { const u = this.mAcc.uniforms, t = this.old; if (!from) { this.old = this.acc; this.acc = t; } u.tCol.value = this.hdr.texture; u.tDep.value = this.hdr.depthTexture; u.tOld.value = (from ? from.acc : this.old).texture; u.tAO.value = this.aoB.texture; u.uInv.value.copy(vp).invert(); u.px.value.set(1 / this.W, 1 / this.H); u.nf.value.set(cam.near, cam.far); u.keep.value = this.first ? 0 : this.keep; u.aoK.value = F.ao ? 0.92 : 0; blit(r, this.mAcc, this.acc); if (from) { free(from.was); this.from = null; } }
    const h = this.mHist.uniforms; h.tCol.value = this.acc.texture; h.tDep.value = this.hdr.depthTexture; h.uNF.value.set(cam.near, cam.far);
    blit(r, this.mHist, this.hist);
    let src = this.hist;
    this.dn.forEach((d, i) => { const u = this.mDown.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.k.value = i === 0 ? 1 : 0; blit(r, this.mDown, d); src = d; });
    for (let i = this.dn.length - 2; i >= 0; i--) { const u = this.mUp.uniforms, s = i === this.dn.length - 2 ? this.dn[i + 1] : this.up[i + 1]; u.t.value = s.texture; u.tB.value = this.dn[i].texture; u.px.value.set(1 / s.width, 1 / s.height); u.w.value = 0.62; blit(r, this.mUp, this.up[i]); }
    if (F.lens) { this.mHot.uniforms.t.value = this.dn[0].texture; this.mHot.uniforms.lim.value = 1.7 / Math.max(g.exposure, 0.2); blit(r, this.mHot, this.hot); const u = this.mWide.uniforms; let a = this.hot; for (const [st, to] of [[0.006, this.wide], [0.026, this.wideB], [0.05, this.wide]]) { u.t.value = a.texture; u.st.value = st / Math.max(asp, 1) * 1.6; blit(r, this.mWide, to); a = to; } }
    const s = (this._s ||= new THREE.Vector3()).copy(U.uSunDir.value).multiplyScalar(5000).add(cam.position).applyMatrix4(cam.matrixWorldInverse);
    const ahead = s.z < 0; s.applyMatrix4(cam.projectionMatrix);
    const sx = s.x * 0.5 + 0.5, sy = s.y * 0.5 + 0.5, off = Math.max(Math.abs(s.x), Math.abs(s.y));
    const vis = ahead ? 1 - THREE.MathUtils.smoothstep(off, 1, 1.7) : 0;
    const ry = this.mRays.uniforms; ry.t.value = this.hist.texture; ry.sun.value.set(sx, sy, vis); ry.asp.value = asp;
    if (vis > 0) blit(r, this.mRays, this.rays); else { r.setRenderTarget(this.rays); r.clear(); }
    const blurK = g.dof * 0.026;
    if (blurK > 0.0005) { const u = this.mDof.uniforms; u.t.value = this.hist.texture; u.dof.value = blurK; u.focus.value = g.focus; u.asp.value = asp; blit(r, this.mDof, this.dofT); }
    const o = this.mOut.uniforms;
    for (const k in g) if (o[k] && typeof g[k] === 'number') o[k].value = g[k];
    o.tCol.value = this.acc.texture; o.tDep.value = this.hdr.depthTexture; o.tBloom.value = this.up[0].texture; o.tRays.value = this.rays.texture; o.tSoft.value = this.dn[0].texture; o.tAO.value = this.aoB.texture; o.tHot.value = this.hot.texture; o.tWide.value = this.wide.texture; o.tDof.value = this.dofT.texture;
    o.uInv.value.copy(vp).invert(); o.uRes.value.set(this.W, this.H); o.uNF.value.set(cam.near, cam.far); o.aoK.value = F.ao ? 0.92 : 0; o.flare.value = F.lens ? g.flare : 0; o.dof.value = blurK > 0.0005 ? blurK : 0;
    o.mb.value = g.blur * Math.min(1.2, 0.011 / Math.max(dt, 0.004));
    blit(r, this.mOut, this.ldr);
    const f = this.mFin.uniforms; f.t.value = this.ldr.texture; f.px.value.set(1 / this.W, 1 / this.H); f.grain.value = g.grain; f.fade.value = g.fade; f.bars.value = g.bars; f.seed.value = (U.uFrame.value % 64) * 7.31;
    blit(r, this.mFin, target);
    this.prevVP.copy(vp); this.first = false;
  }
}

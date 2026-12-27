// The rear-view mirror: a small second picture, looking back from the roof, at the top of the screen for as long as you race.
// It is refreshed every other picture, in turns with the reflections on the car paint, so a picture never carries more than one extra view of the world.
import * as THREE from 'three';
import { clamp, damp } from './util.js';
import { pass, blit, U } from './gfx.js';
import { FILM } from './post.js';
import { mirrorNear, sift, GLASS } from './cull.js';

const v = (value) => ({ value }), $ = (id) => document.getElementById(id), DIR = new THREE.Vector3();
export class Mirror {
  constructor(r) {
    this.r = r; this.on = 0; this.box = null; this.fresh = false; this.n = 0; this.el = $('mirror'); this.tag = $('behind'); this.t = 0; this.cam = new THREE.PerspectiveCamera(23, 3.6, 0.3, 9000); this.cam.layers.mask = 2 | (1 << GLASS);
    this.mat = pass(`uniform sampler2D t; uniform vec2 sz; uniform float exposure, sat, contrast, fade, flash, on; uniform vec3 lift, gain, hue; ${FILM}
      void main(){ vec2 p = (vUv - .5) * sz, b = sz * .5 - 1.; p.x *= 1. + (.5 - vUv.y) * .045; float r = sz.y * .17; vec2 q = abs(p) - b + r; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r, w = max(2., sz.y * .028); // the housing, a little narrower below
        vec3 c = texture2D(t, vec2(1. - vUv.x, vUv.y)).rgb; if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.); c = film(max(c, 0.) * exposure + flash * hue); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, sat); c = mix(vec3(.42), c, contrast); c = max(c, 0.) * gain + lift * (1. - l) * (1. - l);
        c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)) * (1. - .3 * smoothstep(-sz.y * .22, 0., d)); c = mix(c, mix(vec3(.018, .05, .06), vec3(.95, .96, .94), .82 * smoothstep(-1.6, -.9, d)), smoothstep(-w - .7, -w + .3, d));
        gl_FragColor = vec4(c * (1. - fade), on * (1. - smoothstep(-.6, .4, d))); }`, { t: v(null), sz: v(new THREE.Vector2()), exposure: v(1), sat: v(1), contrast: v(1), fade: v(0), flash: v(0), on: v(0), lift: v(new THREE.Vector3()), gain: v(new THREE.Vector3()), hue: v(new THREE.Vector3()) }, { transparent: true });
  }
  // cap: the widest the picture may be; samples: how smooth its edges are
  size(k, cap, samples) { const b = this.box, w = Math.round(Math.min(cap, b.width * k)), h = Math.round((w * b.height) / b.width); if (this.rt && this.rt.width === w && this.rt.height === h && this.rt.samples === samples) return; this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples }); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.fresh = false; }
  // Is there a mirror to look into at this moment? Not in staged shots, and not while you look back yourself.
  want(G, dt) {
    const s = G.state, P = G.player, see = (s === 'race' || s === 'count') && !(G.back && s === 'race') && !G.rig.shot && !G.ui.bars && !(G.post.g.bars > 0.02) && !G.director.fail;
    this.on = see ? Math.min(1, this.on + dt * 5) : Math.max(0, this.on - dt * 7); if (!see && s !== 'race' && s !== 'count') this.on = 0; if (this.on <= 0) { this.fresh = false; if (!this.el.classList.contains('off')) this.el.classList.add('off'); return false; } this.el.classList.toggle('off', !see);
    if (!this.box) { const b = this.el.getBoundingClientRect(); if (!b.width) return false; this.box = b; } this.size(G._W / innerWidth, G.tier.probe ? (G.tier.scale > 0.9 ? 600 : 460) : 320, G.tier.msaa);
    if ((this.t -= dt) <= 0) { this.t = 0.12; let best = null, gap = 160; const L = P.path.open ? P.path.len : 1e9; for (const c of G.cars) if (c !== P && !c.out && !c.done) { const g = P.path.open ? (P.prog - c.prog) * L : c.path === P.path ? P.s - c.s : 1e9; if (g > 0 && g < gap) { gap = g; best = c; } } const say = best ? `${best.name}　${Math.max(1, Math.round(gap - 4))} 公尺` : ''; if (say !== this.said) { this.said = say; this.tag.textContent = say; this.tag.style.setProperty('--c', best ? best.color : ''); } }
    return true;
  }
  due(every) { return !this.fresh || ++this.n % every === 0; }
  // Draw the view: the plain shapes of the other cars, the road, and whatever stands near it. It comes after the big picture, so every place in the world is already worked out;
  // the small glass takes the simpler shapes much earlier, and the next big picture sorts them again.
  look(G, zoom) {
    const r = this.r, P = G.player, cam = this.cam, sm = r.shadowMap, ssr = U.uSSR.value, au = sm.autoUpdate, yaw = G.rig.yaw, slope = clamp(P.sF * Math.cos(P.beta), -0.3, 0.3), was = []; cam.up.set(0, 1, 0);
    cam.position.set(P.x, P.y + 1.5, P.z); DIR.set(P.x - Math.cos(yaw) * 10, P.y + 1.5 - slope * 10 - 0.75, P.z - Math.sin(yaw) * 10); cam.lookAt(DIR); cam.updateMatrixWorld(); const far = G.tier.probe ? 2600 : 750, z = U.uZoom.value; if (cam.far !== far) { cam.far = far; cam.updateProjectionMatrix(); } sift(cam.position, zoom * 2.4, G.sp.wave.on); if (!G.tier.probe) mirrorNear(P.x, P.z);
    for (const c of G.cars) { const u = c.body.u.uGhost; was.push(u.value); u.value = 0; } const own = P.body.group; own.visible = false; G.wheels.solid.value = 1;
    U.uSSR.value = 0; sm.autoUpdate = G.scene.matrixWorldAutoUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(G.scene, cam); sm.autoUpdate = au; G.scene.matrixWorldAutoUpdate = true; U.uSSR.value = ssr; U.uZoom.value = z; G.wheels.solid.value = 0; G.cars.forEach((c, i) => { c.body.u.uGhost.value = was[i]; }); own.visible = true; this.fresh = true;
  }
  show(g, W, H) { // put it on the finished picture
    if (!this.fresh) return; const r = this.r, u = this.mat.uniforms, b = this.box, k = W / innerWidth, x = Math.round(b.left * k), w = Math.round(b.width * k), h = Math.round(b.height * k), y = H - Math.round(b.top * k) - h; u.t.value = this.rt.texture; u.sz.value.set(w, h); u.on.value = this.on; for (const q of ['exposure', 'sat', 'contrast', 'fade', 'flash']) u[q].value = g[q]; for (const q of ['lift', 'gain', 'hue']) u[q].value.set(g[q].r, g[q].g, g[q].b);
    r.setRenderTarget(null); r.setViewport(x, y, w, h); blit(r, this.mat, null); r.setViewport(0, 0, W, H);
  }
}

// 再睡五分鐘: a race through a dream that wants to go on for five more minutes, with an alarm clock running after everybody. What the pieces do to a car is in dream.js; here they are drawn.
import * as THREE from 'three';
import { pathN } from './track.js';
import { U, COMMON } from './gfx.js';
import { Kit, Signs, HUE } from './napkit.js';
import { buildRoad } from './naproad.js';
import { Clouds } from './far.js';
import { buildBedroom } from './napbed.js';
import { buildLorry } from './naplorry.js';
import { buildBath } from './napbath.js';
import { Live } from './naplive.js';
import { coarse, levels } from './cull.js';

const P = pathN, DIR = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), M = new THREE.Matrix4();
export const MOON = [0.8138, 0.342, -0.4698]; // where it hangs, and where the light comes from
function moon(g) { // asleep, with a cap, a bubble at its nose and three letters
  const k = new Kit(); k.mat('#fff2cf').orb(0, 0, 0, 1, 56); for (const q of k.m.keys()) if (q % 4 === 3) k.m[q] = 1;
  k.mat('#f7f1ea').ring(0, 0); const rim = []; for (let i = 0; i <= 30; i++) { const a = (i / 30) * 6.2832; rim.push([Math.cos(a) * 0.8, 0.66 + 0.02 * Math.sin(a * 9), Math.sin(a) * 0.8]); } k.tube(rim, 0.115, 8, false);
  const n = 15, L = [], c = (t) => [0.10 * t + 1.05 * t * t, 0.62 + 1.02 * t - 1.12 * t * t * t, 0.10 * t]; for (let i = 0; i <= n; i++) L.push(c(i / n)); for (let i = 0; i < n; i++) k.mat(i & 1 ? '#f4ede2' : '#5a63c8').tube([L[i], L[i + 1]], (t) => 0.80 * (1 - (i + t) / n * 0.93), 22, false); k.mat('#ffd35e').orb(...c(1.03), 0.15, 14);
  k.mat('#8d6a86').ring(0, 0); for (let j = 0; j < 3; j++) { k.mat('#ffe9b0'); k.S = j + 1; const w = 0.12; k.beam([-w, w, 0], [w, w, 0], 0.05, 0.05).beam([w, w, 0], [-w, -w, 0], 0.05, 0.05).beam([-w, -w, 0], [w, -w, 0], 0.05, 0.05); } k.S = 4; k.mat('#bfe4ff').orb(0, 0, 0, 1, 18); k.S = 0;
  const m = new THREE.Mesh(k.build(), new THREE.ShaderMaterial({ uniforms: U, toneMapped: false,
    vertexShader: `attribute vec4 aMat; attribute float aS; attribute vec3 color; uniform float uTime; varying vec3 vC, vN, vO, vV; varying float vK, vS; void main(){ vC = color; vK = aMat.w; vS = aS; vec3 p = position; float br = .5 + .5 * sin(uTime * 1.43);
      if (aS > .5 && aS < 3.5) { float t = fract(uTime * .11 + aS * .333); p = p * (.55 + 1.5 * t) * smoothstep(0., .12, t) * smoothstep(1., .82, t); p.xy = mat2(.96, .28, -.28, .96) * p.xy; p += vec3(.95 + .75 * t + .06 * sin(t * 9.), -.02 + 1.05 * t, .55); } else if (aS > 3.5) p = p * (.05 + .17 * br) + vec3(.16 + .10 * br, -.13 - .02 * br, 1.0 + .08 * br);
      vO = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(p, 1.); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMON} varying vec3 vC, vN, vO, vV; varying float vK, vS; float arc(vec2 p, vec2 c, float r, float w, float a0){ vec2 q = p - c; float a = atan(q.y, q.x), d = abs(length(q) - r); float in1 = smoothstep(a0, a0 + .12, -a) * smoothstep(3.1416 - a0, 3.02 - a0, -a); return smoothstep(w, w * .45, d) * in1; }
      void main(){ vec3 N = normalize(vN); float up = .5 + .5 * N.y, f = clamp(dot(N, vV), 0., 1.); vec3 c = vC * (.55 + .75 * up) * 1.15;
        if (vK > .5) { vec3 o = normalize(vO); vec2 p = o.xy; float cr = texture2D(uNoise, o.xy * .23 + .4).r, c2 = texture2D(uNoise, o.xy * .71 + .1).a; c = vec3(1.42, 1.24, .92) * (.80 + .34 * cr) * (.93 + .14 * c2) * mix(.62, 1.10, smoothstep(0., .85, f)); c = mix(c, c * vec3(.86, .80, .78), smoothstep(.52, .66, cr) * .6);
          if (o.z > 0.) { float e = 0.; for (int i = -1; i < 2; i += 2) { vec2 q = vec2(p.x * float(i), p.y); e = max(e, arc(q, vec2(.36, .13), .155, .030, .30)); for (int j = 0; j < 3; j++) { float a = -(.75 + float(j) * .82); vec2 r = vec2(cos(a), sin(a)), s = q - vec2(.36, .13) - r * .155; float l = dot(s, r); e = max(e, smoothstep(.016, .007, abs(dot(s, vec2(-r.y, r.x)))) * step(0., l) * step(l, .062)); } c = mix(c, vec3(1.45, .55, .52), .55 * smoothstep(.17, .02, length((q - vec2(.56, -.13)) * vec2(1., 1.5)))); }
            float br = .5 + .5 * sin(uTime * 1.43), mo = length((p - vec2(0., -.38)) * vec2(1., 1.15)) - .045 - .035 * br; e = max(e, smoothstep(.012, -.006, mo)); c = mix(c, vec3(.17, .085, .13), e); } }
        if (vS > .5 && vS < 3.5) c = vC * 1.9; else if (vS > 3.5) c = mix(vec3(.62, .80, 1.05), vec3(1.7, 1.75, 1.8), pow(1. - f, 2.5)) + pow(max(dot(N, normalize(vec3(-.3, .8, .2) + vV)), 0.), 40.) * 2.5;
        gl_FragColor = vec4(mix(c, fogColor(-vV), .10), 1.); }` }));
  m.frustumCulled = false; m.matrixAutoUpdate = false; g.add(m); return m;
}

export function buildNap(scene, um) {
  const g = new THREE.Group(); scene.add(g); const S = new Signs(), sky = new Clouds(g, 8050, 18900), face = moon(g); buildRoad(g, um); const hall = buildBedroom(g, um, S), shaft = buildLorry(g, um, S), home = buildBath(g, um, S); S.build(g); void shaft; for (const m of [...g.children]) if (m.isMesh && !m.isInstancedMesh && m.material === um && m.frustumCulled && m.matrixAutoUpdate && m.geometry.index?.count > 4500) levels(m, [[240, coarse(m.geometry, 0.6)], [650, coarse(m.geometry, 2.4)], [1500, coarse(m.geometry, 6)]]); // the big pieces are seen from far away: there they get simpler shapes
  hall.at = P.at(1950, 0, {}); home.cat = P.at(5003, 0, {}); const live = new Live(g, um, hall, home);
  return { g, live, news: live.news, calm: () => live.calm(),
    show(on) { sky.set(273, on); if (on) U.uCloudTop.value.setRGB(0.50, 0.37, 0.585); }, // the other sea of cloud, over 霧鳴嶺, sets its own colour
    set(t, dt, eye, cars, G) { live.set(t, dt, eye, cars, G); DIR.set(...MOON).normalize(); const a = 0.05 * Math.sin(t * 0.7); X.set(-DIR.z, 0, DIR.x).normalize(); Y.crossVectors(X, DIR); const c = Math.cos(a), s = Math.sin(a), k = 640; M.makeBasis(X.clone().multiplyScalar(c).addScaledVector(Y, s), Y.clone().multiplyScalar(c).addScaledVector(X, -s), DIR.clone().negate()); M.scale(new THREE.Vector3(k, k, k)).setPosition(eye.x + DIR.x * 6500, eye.y + DIR.y * 6500, eye.z + DIR.z * 6500); face.matrix.copy(M); face.matrixWorldNeedsUpdate = true; },
  };
}

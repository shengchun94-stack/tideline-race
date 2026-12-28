// The toy box 再睡五分鐘 is built from: soft shapes, places along the road, cloth that moves, and everything that is written on something.
import * as THREE from 'three';
import { pathN } from './track.js';
import { Builder, uber } from './geo.js';
import { patch } from './gfx.js';
import { FONT } from './world.js';

const P = pathN, TAU = Math.PI * 2, E = new THREE.Euler(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3();
export const HUE = { cream: '#f3e6d2', pink: '#eaa0b2', rose: '#d9707c', lilac: '#9d89d2', night: '#343a74', mint: '#8fd3bf', sun: '#f4c04a', orange: '#ea8a3a', sky: '#7db4e2', white: '#f3f1ec', wood: '#8f5c37', dark: '#2a2530', red: '#c6393b', chrome: '#c9ced6', wool: '#f0ebe0', face: '#2b2630' };
export const mtx = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(A.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? B.set(s, s, s) : B.set(...s));
export function frame(s, d = 0, h = 0, turn = 0) { const c = P.at(s, d, {}); return new THREE.Matrix4().makeRotationY(Math.atan2(-c.tz, c.tx) + turn).setPosition(c.x, c.y + h, c.z); } // x: on along the road, y: up, z: to the right

export function apart(s, d) { // how far a place beside the road is from the middle of the road, wherever that comes nearest: inside a hairpin, one side of the road is soon the other side of the next piece
  const c = P.at(s, d, {}); let m = 1e9; for (let i = 0; i < P.n; i += 2) m = Math.min(m, (P.x[i] - c.x) ** 2 + (P.z[i] - c.z) ** 2); return Math.sqrt(m);
}

export class Kit extends Builder {
  constructor(F) { super(); this.F = F || null; if (F) this.xf(F); }
  to(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { const m = mtx(x, y, z, ry, rx, rz, s); return this.xf(this.F ? this.F.clone().multiply(m) : m); }
  sub(m, f) { const k = this.mx; this.xf(k ? k.clone().multiply(m) : m); f(this); return this.xf(k); }
  orb(x, y, z, r, seg = 14, ry = 0, rx = 0, rz = 0) { // a ball, or an egg with r = [x, y, z]
    const n = Math.max(4, seg >> 1), p = []; for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + (Math.PI * i) / n; p.push([i && i < n ? Math.cos(t) : 0, Math.sin(t)]); } return this.sub(mtx(x, y, z, ry, rx, rz, r), (b) => b.lathe(p, seg));
  }
  puff(x, y, z, a, b, c, e = 0.4, nu = 24, nv = 10) { // a box with soft corners: half its length, height and width; e: 1 is an egg, 0 a box
    const f = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p), R = []; for (let i = 0; i <= nv; i++) { const t = -Math.PI / 2 + (Math.PI * i) / nv, cv = i && i < nv ? f(Math.cos(t), e) : 0, sv = f(Math.sin(t), e), q = []; for (let k = 0; k < nu; k++) { const u = (k / nu) * TAU; q.push([x + a * cv * f(Math.cos(u), e), y + b * sv, z - c * cv * f(Math.sin(u), e)]); } R.push(q); } return this.loft(R);
  }
  cushion(a, c, t, n = 10, pinch = 0.1) { // a pillow lying flat: half its length, width and thickness
    const g = Array.from({ length: n + 1 }, (_, i) => Math.sin((Math.PI / 2) * ((2 * i) / n - 1))), row = (b, sg) => g.map((u) => [a * u * (1 - pinch * (1 - b ** 4)), sg * t * Math.pow(Math.max(0, (1 - u * u) * (1 - b * b)), 0.42), c * b * (1 - pinch * (1 - u ** 4))]), back = [...g].reverse(); this.loft(back.map((b) => row(b, 1)), { closed: false }); return this.loft(back.map((b) => row(b, -1)), { closed: false, flip: true });
  }
  slab(L, y0, y1) { // an outline [x, z], anticlockwise from above, made thick
    const n = L.length, c = L.reduce((a, q) => [a[0] + q[0] / n, a[1] + q[1] / n], [0, 0]); for (let i = 0; i < n; i++) { const [a, b] = L[i], [d, e] = L[(i + 1) % n]; this.tri([c[0], y1, c[1]], [a, y1, b], [d, y1, e]).tri([c[0], y0, c[1]], [d, y0, e], [a, y0, b]).quad([a, y0, b], [d, y0, e], [d, y1, e], [a, y1, b]); } return this;
  }
  plate(L, z0, z1) { return this.sub(mtx(0, 0, 0, 0, Math.PI / 2), (b) => b.slab(L.map(([x, y]) => [x, -y]), z0, z1)); } // the same standing up: an outline [x, y], anticlockwise seen from +z
  wheel(x, y, z, r, w, hub = HUE.chrome) { return this.sub(mtx(x, y, z, 0, Math.PI / 2), (b) => { b.mat('#17161b', 0.8).lathe([[0.01, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.36], [r, w * 0.36], [r * 0.93, w / 2], [0.01, w / 2]], 22).mat(hub, 0.3, 0.7).lathe([[0.01, -w * 0.53], [r * 0.55, -w * 0.53], [r * 0.6, 0], [r * 0.55, w * 0.53], [0.01, w * 0.53]], 16); }); }
  ring(R, r, seg = 28, k = 8) { const L = []; for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU; L.push([0, Math.cos(a) * R, Math.sin(a) * R]); } return this.tube(L, r, k, false); } // a hoop round the x axis
  sheep(o = {}) { // about 2.4 m long and looking along +x
    const w = o.wool || HUE.wool; this.mat(w, 0.95); for (const [x, y, z, r] of [[0, 0.98, 0, 0.62], [-0.55, 1.0, 0.2, 0.44], [-0.55, 0.92, -0.24, 0.44], [0.45, 1.05, 0.22, 0.42], [0.45, 1.0, -0.22, 0.42], [0, 1.3, 0, 0.46], [-0.86, 1.08, 0, 0.3], [0, 0.86, 0.4, 0.4], [0, 0.86, -0.4, 0.4]]) this.orb(x, y, z, r, 10);
    this.mat(HUE.face, 0.6).orb(1.02, 1.28, 0, [0.36, 0.27, 0.23], 10, 0, 0, -0.35); for (const z of [-1, 1]) { this.orb(0.84, 1.42, z * 0.3, [0.1, 0.07, 0.22], 8, 0, z * 0.5); for (const x of [-0.45, 0.45]) this.cyl(x, 0, z * 0.26, 0.085, 0.075, 0.6, 6); } this.mat(w, 0.95).orb(0.8, 1.54, 0, [0.26, 0.17, 0.24], 8);
    this.mat('#f4f1ea', 0.35); for (const z of [-1, 1]) this.orb(1.17, 1.36, z * 0.135, [0.05, 0.075, 0.075], 8); this.mat('#17141c', 0.3); for (const z of [-1, 1]) this.orb(1.215, 1.34, z * 0.135, [0.02, 0.035, 0.04], 6).mat('#5b5262', 0.7).orb(1.185, 1.40, z * 0.135, [0.055, 0.04, 0.09], 6).mat('#17141c', 0.3); // half asleep
    return this;
  }
}

// ---- cloth, wings, tails and lamps: one material that bends its shapes --------
// aS tells what a point does. 1..99: a wing, metres from the shoulder. below 0: a tail, metres from its root. 200 and more: washing, metres below the line. 300 and more: a lamp that bows, metres above its foot.
let soft = null;
export const softMat = () => (soft ||= uber({ key: 'soft', vWorld: `{ float a = aS;
  #ifdef USE_INSTANCING
    vec3 o4 = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, ax = instanceMatrix[0].xyz, ay = instanceMatrix[1].xyz, az = instanceMatrix[2].xyz; float ph = o4.x * .37 + o4.z * .23;
  #else
    vec3 o4 = vec3(0.), ax = vec3(1., 0., 0.), ay = vec3(0., 1., 0.), az = vec3(0., 0., 1.); float ph = position.x * .16 + position.z * .11;
  #endif
  if (a >= 300.) { float h = a - 300., b = smoothstep(60., 16., distance(cameraPosition.xz, o4.xz)); wp0.xyz += ax * h * h * .030 * b; wp0.y -= h * h * h * .0011 * b * b; }
  else if (a >= 200.) { float h = a - 200., q = sin(uTime * 1.9 - h * .28 + ph) + .5 * sin(uTime * 3.1 + ph * 1.7 - h * .5); wp0.xz += vec2(.75, .5) * q * h * .11; wp0.y += h * .02 * q; }
  else if (a >= 1.) wp0.xyz += ay * (a - 1.) * sin(uTime * 8.5 + ph) * .75;
  else if (a < -.001) wp0.xyz += az * -a * sin(uTime * 3.4 + ph + a * .8) * .42; }` }));

// ---- everything written --------------------------------------------------------
const W = 512, H = 256, STYLE = { road: ['#1c6b4a', '#f4f4ee', '#f4f4ee'], blue: ['#24509c', '#f4f4ee', '#f4f4ee'], warn: ['#f2b91d', '#1d1a16', '#1d1a16'], cream: ['#f4ead6', '#3a3f7a', '#d9707c'], pink: ['#e98fa6', '#fff7ee', '#fff7ee'], night: ['#1f2350', '#ffe3a1', '#ffe3a1'], red: ['#b92f2f', '#fff3e2', '#fff3e2'], white: ['#f4f2ec', '#26232c', '#26232c'], gold: ['#141218', '#d9ab53', '#d9ab53'], lift: ['#2b2d3a', '#ffb347', '#6a6f86'] };
export const SIGN = {}; // name → where on the sheet
const LIST = [ // name, style, lines; a third entry 2: twice as wide
  ['q0', 'cream', ['第 1 題　1 ＋ 1 ＝ ？'], 2], ['q1', 'cream', ['第 2 題　現在幾點？'], 2], ['q2', 'cream', ['第 3 題　小明有 3 顆蘋果。', '請問他媽媽叫什麼？'], 2], ['lorry', 'white', ['聽到音樂　就該倒垃圾了'], 2], ['g0', 'night', ['再睡五分鐘', '第一段　數羊'], 2], ['g1', 'night', ['第二段', '垃圾車來了'], 2], ['g2', 'night', ['第三段', '媽媽來了'], 2], ['g3', 'night', ['終點', '不准起床'], 2],
  ['wash', 'gold', ['脫水中　剩 5 分鐘'], 2], ['flush', 'blue', ['前方道路　請沖水'], 2], ['none', 'road', ['前方 87 公里', '沒有東西']], ['lamp', 'cream', ['請勿餵食', '路燈']], ['mind', 'warn', ['注意', '：注意']], ['work', 'warn', ['前方施工', '工人在睡覺']], ['dream', 'red', ['夢中', '禁止作夢']], ['sheep', 'road', ['請禮讓', '羊']], ['front', 'blue', ['前方', '是後面']], ['five', 'white', ['限速', '5']], ['bath', 'blue', ['浴室', '限重 3 台車']], ['cat', 'warn', ['有貓在睡', '請繞道（沒有別條路）']],
  ['mum', 'red', ['媽媽', '在看你']], ['f1', 'lift', ['3F', '夢']], ['f2', 'lift', ['7F', '其他']], ['f3', 'lift', ['87F', '現實（整修中）']], ['fish', 'cream', ['不好意思', '走錯了']], ['soap', 'pink', ['洗髮精', '']], ['nosoap', 'sky', ['不是', '洗髮精']], ['exam', 'red', ['監考中', '不要看我']], ['piano', 'gold', ['不要再彈了']], ['door', 'cream', ['此門', '通往門口']], ['bag', 'cream', ['專用', '夢境袋']], ['clock', 'white', ['7:04']],
];
STYLE.sky = ['#6aa7d8', '#fffaf0', '#fffaf0'];
export const NAPWORDS = [...new Set(LIST.flatMap((q) => q[2]).join('') + '甲乙丙起床！與你無關吸過的人都說有到×Z田王一兩個就對了媽早還沒亮七點零五分別說出來再睡蘋果這是水小明的媽媽看題目想太多全新空氣現在買送秒後可略過廣告感謝您收看')].join('');
let print = null;
function sheet() {
  let cells = 0; for (const q of LIST) { if (q[3] && cells % 2) cells++; cells += q[3] || 1; } const c = document.createElement('canvas'); c.width = W * 4; c.height = H * Math.ceil(cells / 4); const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; let i = 0;
  for (const [name, st, L, wide] of LIST) { if (wide && i % 2) i++; const n = wide || 1, x = (i % 4) * W, y = ((i / 4) | 0) * H, w = W * n, [bg, fg, rim] = STYLE[st]; i += n; g.fillStyle = bg; g.fillRect(x, y, w, H); g.strokeStyle = rim; g.lineWidth = 9; g.strokeRect(x + 15, y + 15, w - 30, H - 30); g.fillStyle = fg; const T = L.filter(Boolean), one = T.length === 1, same = st === 'lift';
    T.forEach((t, k) => { const big = one ? (wide ? 108 : 150) : same ? (k ? 56 : 128) : name === 'cat' && k ? 42 : wide ? (k ? 84 : 92) : 92; g.font = `900 ${big}px ${FONT}`; g.fillText(t, x + w / 2, y + (one ? H / 2 + 6 : same ? (k ? 206 : 98) : k ? 180 : 82), w - 56); }); SIGN[name] = [x / c.width, 1 - (y + H) / c.height, w / c.width, H / c.height]; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function printMat() { return (print ||= patch(new THREE.MeshStandardMaterial({ roughness: 0.6 }), { key: 'print', uniforms: { tSign: { value: sheet() } }, vPars: 'attribute vec4 aUv; varying vec2 vQ;', vMain: 'vQ = aUv.xy + uv * aUv.zw;', fPars: 'uniform sampler2D tSign; varying vec2 vQ;', color: 'vec3 tx = texture2D(tSign, vQ).rgb; diffuseColor.rgb = tx;', emis: 'totalEmissiveRadiance += tx * tx * .22;' })); }
export class Signs { // every printed board of the map in one go. at(name, matrix of its middle: it faces along its own +z, width, height)
  constructor() { printMat(); this.L = []; }
  at(name, m, w, h) { this.L.push([name, m.clone().multiply(mtx(0, 0, 0, 0, 0, 0, [w, h, 1]))]); return this; }
  build(g) { const q = new THREE.PlaneGeometry(1, 1), u = new Float32Array(this.L.length * 4), m = new THREE.InstancedMesh(q, printMat(), this.L.length); this.L.forEach(([n, x], i) => { if (!SIGN[n]) throw new Error('no sign ' + n); u.set(SIGN[n], i * 4); m.setMatrixAt(i, x); }); q.setAttribute('aUv', new THREE.InstancedBufferAttribute(u, 4)); m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; }
}

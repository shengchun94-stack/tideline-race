// What a race through 再睡五分鐘 sounds and reads like: the answers to whatever happens to the player's car, the voices, the view during the two rides, and the ticket.
import * as THREE from 'three';
import { pathN } from './track.js';
import { U } from './gfx.js';
import { GLASS } from './cull.js';
import { clamp, lerp, smooth, damp } from './util.js';
import { THINGS, MARKS, PIANO, TRUCK, LIFT, BACKW, CAM, LOO, DRUM, CAT, AD, LEVEL } from './dream.js';
import { frame } from './napkit.js';
import * as snd from './napsound.js';

const P0 = pathN, $ = (id) => document.getElementById(id), rand = Math.random, V = () => new THREE.Vector3();
const COUNT = ['第 1 隻羊', '第 2 隻羊', '第 3 隻羊', '第 4 隻羊', '第 4 隻羊（重複）', '第 87 隻羊', '剛剛數到哪？'], MARK = [['答對', '也對', '想太多'], ['答對', '別說出來', '答對，再睡一下'], ['這是水果', '滿分', '看題目']];
const TELL = { sheep: '數羊：貼著閃過去才算數，撞到要從頭數', pillow: '枕頭是彈簧床，壓上去', exam: '隨堂小考：選一張考卷撞過去，答對加速，答錯掉速', piano: '這段路是鋼琴，開過去就會響', truck: '開進垃圾車', pearl: '珍珠奶茶打翻了，從珍珠中間鑽過去', lift: '開進電梯', back: '前方是後面', cam: '前方測速照相，限速 5', ad: '廣告：走右邊，倒數完可以略過，不然要看完', loo: '開進馬桶', duck: '鴨子：撞下去', sock: '襪子：湊成一雙，集氣加倍', drum: '洗衣機：油門踩住，沿著棉被開', dryer: '吹風機：順風加速', cat: '貓在睡覺，從牠肚子上飛過去', slipper: '媽媽的拖鞋：影子在哪邊就打哪邊，離它越近彈越高' };
export const SECTIONS = [['第二段　垃圾車來了', '聽到音樂，就該倒垃圾了', 'ebb'], ['第三段　媽媽來了', '她數到三', 'wrath']];
const VOICE = [ // place on the road, who, what, how long, and a sound
  [104, '鬧鐘', '七點了。你跑啊，你跑得掉嗎。', 3.0], [430, '羊', '你數到幾了？沒關係，我也不會算。', 3.0, (A) => snd.baa(A, 0.7)], [1530, '監考老師', '這次不算分，明天重考同一張。', 3.0], [PIANO.s + PIANO.len + 24, '廣播', '各位住戶，垃圾車來了。', 2.8], [TRUCK.s + TRUCK.len + 50, '清潔隊員', '方形的比較好收納。', 2.6],
  [BACKW.s + 70, '倒車語音', '倒車請注意。倒車請注意。', 2.6], [CAM.s + 52, '羊攝影師', '很好，下一位。', 2.2, (A) => snd.baa(A, 0.7)], [AD.s + 40, '廣告', '感謝您的收看，空氣已經放進購物車。', 3.0], [LOO.s + 92, '鴨子', '呱。', 1.8, (A) => snd.quack(A, 0.7)], [DRUM.s + DRUM.len + 60, '洗衣機', '清洗完成，請盡快晾起來。', 2.8], [CAT.s + 22, '貓', '呼嚕……', 2.4],
  [5122, '媽媽', '幾點了，還在睡？', 2.4, (A) => snd.wah(A, 7)], [5292, '媽媽', '我數到三喔。', 1.7, (A) => snd.wah(A, 6)], [5374, '媽媽', '一——', 1.0, (A) => snd.wah(A, 1)], [5450, '媽媽', '二——', 1.0, (A) => snd.wah(A, 1, 1.1)], [5496, '媽媽', '二點五——', 1.2, (A) => snd.wah(A, 3, 1.18)], [5545, '媽媽', '三！', 1.6, (A) => snd.wah(A, 1, 1.4)], [5838, '鬧鐘', '七點零四分。放棄吧。', 2.8],
];
export class Dreamer {
  constructor(G) { this.g = G; this.card = $('ticket'); this.rt = null; this.cam = new THREE.PerspectiveCamera(34, 1.5, 0.3, 700); this.cam.layers.mask = 2 | (1 << GLASS); this.L0 = frame(LOO.s); this.reset(); }
  reset() { this.said = new Set(); this.k = 1; this.left = 0; this.shoot = false; this.t = { beep: 0, lorry: 0, bell: 0, lift: 0, tune: 0, wait: 0, purr: 0 }; this.card.classList.add('off'); this.mute(1); }
  mute(k) { const m = this.g.music; this.k = k; if (m?.out?.gain && Math.abs((this.was ?? 1) - k) > 0.01) { this.was = k; m.out.gain.setTargetAtTime(0.8 * k, m.a.ctx.currentTime, 0.08); } }
  once(k) { if (this.said.has(k)) return false; this.said.add(k); return true; }
  puff(x, y, z, n, out, size, a, tint = 1.5) { const H = U.uHor.value, f = this.g.fx.pool; for (let i = 0; i < n; i++) { const w = rand() * 6.283, c = Math.cos(w), d = Math.sin(w); f.emit(x + c * 1.5, y + 0.2, z + d * 1.5, c * out * (0.5 + rand()), 2.5 * rand(), d * out * (0.5 + rand()), 0.7 + rand() * 0.5, 0.7, size, H.r * tint, H.g * tint, H.b * tint, a, 0, -0.4, 1.6); } }

  // ---- what just happened to the player's car ----
  react(e, c) {
    const G = this.g, { audio: A, ui, rig, fx, post } = G, got = `集氣 +${Math.round(c.got * 100)}%${c.chain > 1 ? `　連續 ×${c.chain}` : ''}`, cost = `掉速 ${Math.round(c.lost)} km/h`, m = c.m.elements, cs = Math.cos(c.psi), sn = Math.sin(c.psi), jolt = (k, p = 0) => { rig.kick(k); rig.punch = Math.max(rig.punch, p); }, say = (t, y = got) => ui.pop(`${t}　${y}`);
    const bits = (n, col, up = 5) => { for (let i = 0; i < n; i++) { const w = rand() * 6.283, q = col[i % col.length]; fx.pool.emit(m[12] + cs * 2 + (rand() - 0.5) * 2, m[13] + 0.8 + rand(), m[14] + sn * 2 + (rand() - 0.5) * 2, cs * c.v * 0.8 + Math.cos(w) * 9, up * rand() + 2, sn * c.v * 0.8 + Math.sin(w) * 9, 0.7 + rand() * 0.5, 0.35, 0.8, ...q, 0.5, 0, 9, 0.8); } };
    switch (e) {
      case 'sheep': snd.baa(A); A.boing(0.4); A.impact(0.3, true); jolt(0.3); say('撞到羊，從頭數', cost); bits(16, [[1.1, 1.05, 1.05]]); break;
      case 'count': { const n = COUNT[Math.min(c.sheep, COUNT.length) - 1]; if (!c.got) { ui.pop(n); break; } A.whoosh(c.close < 1 ? 0.9 : 0.6); A.fill(clamp(c.chain / 8)); if (c.close < 1) jolt(0.06, 0.6); say(c.close < 0 ? `鑽過羊肚子，${n}` : n); break; }
      case 'pearl': A.boing(0.8); A.plop(0.6); A.impact(0.3, true); jolt(0.3); say('撞到珍珠', cost); break;
      case 'duck': snd.quack(A); jolt(0.1, 0.2); say('呱'); if (c.path === P0) A.splash(0.35); break;
      case 'sock': A.boing(0.5); jolt(0.08, 0.2); say('襪子（只有一隻）'); break;
      case 'pair': A.boing(0.6); A.fill(1); jolt(0.12, 0.7); say('湊成一雙了'); break;
      case 'pillow': A.boing(1.3); A.whoosh(0.6); jolt(0.2, 0.6); say('彈起來'); bits(12, [[1.1, 0.7, 0.8], [1, 0.95, 0.9]], 8); break;
      case 'exam': { const q = c.by.q, ok = MARKS[q][c.pick]; snd.rip(A); ok ? snd.right(A) : snd.wrong(A); jolt(ok ? 0.18 : 0.3, ok ? 0.8 : 0); ok ? say(MARK[q][c.pick]) : say(`答錯：${MARK[q][c.pick]}`, cost); bits(22, [[0.95, 0.94, 0.88], [0.9, 0.9, 0.9]], 7); break; }
      case 'key': snd.note(A, c.key); break;
      case 'truck': A.whoosh(0.9); break;
      case 'crush': A.slam(1); A.squash(); jolt(0.45, 0.4); if (post.g) post.g.flash = Math.max(post.g.flash, 0.05); break;
      case 'cube': A.plop(1.3); jolt(0.2, 1.1); say('壓成方塊了'); break;
      case 'pop': A.plop(1.4); A.boing(0.5); ui.pop('啵！恢復原狀'); break;
      case 'lift': snd.ding(A); this.t.wait = 0.5; this.t.tune = 0; ui.pop('電梯上樓，請站穩'); break;
      case 'lift1': snd.ding(A); this.speak('金魚', '不好意思，走錯樓層了。', 2.0); break;
      case 'lift3': snd.ding(A); ui.pop('87F　現實（整修中）'); break;
      case 'liftOut': A.whoosh(1); jolt(0.2, 1); break;
      case 'loo': snd.flush(A); this.ride(); break;
      case 'loo1': A.splash(0.8); this.spray(c, 26); break;
      case 'loo2': snd.gulp(A); break;
      case 'loo3': A.splash(0.9); A.whoosh(0.7); { const q = this.L0.elements, x = LOO.out - 9; for (let i = 0; i < 50; i++) { const w = rand() * 6.283, r = rand() * 2; fx.pool.emit(q[12] + q[0] * x + Math.cos(w) * r, LEVEL.B1 + 9.6, q[14] + q[2] * x + Math.sin(w) * r, q[0] * 14 + Math.cos(w) * 4, -rand() * 6, q[2] * 14 + Math.sin(w) * 4, 0.8, 0.5, 1.6, 0.62, 0.82, 0.95, 0.4, 0, 14, 0.5); } } break;
      case 'looOut': G.rig.shot = null; rig.snap(c); post.first = true; A.splash(1); jolt(0.35, 0.8); this.spray(c, 46); ui.pop('沖到樓下的浴室了'); break;
      case 'back': A.whoosh(0.7); jolt(0.12, 0.3); ui.pop('方向不重要'); break;
      case 'front': A.whoosh(0.7); ui.pop('轉回來了'); break;
      case 'photo': snd.shutter(A); jolt(0.1); post.g.flash = Math.max(post.g.flash, G.opt.flash ? 0.55 : 0.08); this.shoot = true; { const v = Math.round(c.kmh()); $('ticketWhat').textContent = `倒車超速：時速 ${v} 公里（限速 5）`; $('ticketWho').textContent = `違規人：${c.name}`; } A.fill(clamp(c.energy)); break;
      case 'skip': snd.popup(A, true); jolt(0.14, 1); say('略過廣告'); break;
      case 'advert': snd.rip(A); snd.popup(A, false); jolt(0.3); say('看完了整段廣告', cost); bits(24, [[1.2, 0.9, 0.3], [0.9, 0.3, 0.3], [0.5, 0.4, 0.9]], 8); break;
      case 'drum': A.hum(1); A.whoosh(0.5); ui.pop('開始脫水'); break;
      case 'washed': A.whoosh(0.6); ui.pop('洗好了，車沒有縮水'); this.spray(c, 24); break;
      case 'dryer': snd.wind(A); jolt(0.12, 1.2); ui.pop('熱風加速'); break;
      case 'cat': this.t.purr = 0; ui.pop('不要吵醒牠'); break;
      case 'belly': A.boing(0.8); A.whoosh(0.8); jolt(0.24, 1); say('被貓的肚子彈起來'); break;
      case 'slap': snd.slap(A, 1); A.squash(); jolt(0.55, 0.3); say('被拖鞋打扁', cost); break;
      case 'shock': jolt(0.3, 0.4); if (c.kick > 1) A.whoosh(0.9); say(c.kick > 1 ? '拖鞋就在旁邊' : '地板跳起來了'); break;
      case 'sole': A.boing(1); jolt(0.4, 0.3); say('撞到媽媽的腳跟', cost); this.speak('媽媽', '哎喲！', 1.0, (q) => snd.wah(q, 2, 1.55)); break;
    }
  }
  spray(c, n) { const m = c.m.elements, f = this.g.fx.pool; for (let i = 0; i < n; i++) { const w = rand() * 6.283, u = 5 + rand() * 9; f.emit(m[12] + Math.cos(w), m[13] + 0.3, m[14] + Math.sin(w), Math.cos(c.psi) * c.v * 0.5 + Math.cos(w) * u, 3 + rand() * 7, Math.sin(c.psi) * c.v * 0.5 + Math.sin(w) * u, 0.8 + rand() * 0.4, 0.4, 1.7, 0.66, 0.84, 0.95, 0.34, 0, 13, 0.8); } }
  speak(who, text, dur, snd1) { this.g.ui.say(who, text, dur, 0); if (snd1) snd1(this.g.audio); }
  ride() { // over the rim, round and round, and out of the tap: the view stays above the water, then waits below
    const G = this.g, { rig } = G, F = this.L0, at = (v, x, y, z) => v.set(x, y, z).applyMatrix4(F), p0 = rig.pos.clone(), l0 = rig.look.clone(), p = V(), l = V(), a = V(), b = V(), low = LEVEL.B1 - LEVEL.B0; let cut = false;
    rig.play((u) => { const r = G.player.ride, k = r && r.w === LOO ? clamp(r.t / LOO.T) : 1; if (k < 0.80) { const e = smooth(0, 0.42, k), f = smooth(0.55, 0.8, k); at(a, lerp(-5, 9, f), lerp(21, 12.5, f), lerp(5, 2, f)); at(b, LOO.C - 0.5, lerp(-3, -10, f), 0); p.lerpVectors(p0, a, e); l.lerpVectors(l0, b, smooth(0, 0.3, k)); return { p, l, fov: lerp(66, 62, e), roll: 0.10 * Math.sin(k * 9) * e }; } if (!cut) { cut = true; G.post.first = true; } at(p, 74 - (k - 0.8) * 18, low + 3.4, 5.4); at(l, 46, low + 7.6 - (k - 0.8) * 22, 0); return { p, l, fov: 58, roll: -0.05 }; }, LOO.T + 0.4, { glass: true });
  }

  // ---- while the map is on the screen ----
  tick(dt) {
    const G = this.g, { audio: A, player: c, state: st, ui, cam } = G, e = cam.position, T = this.t, live = G.nap.live, near = (q, r) => Math.max(0, 1 - Math.hypot(q.x - e.x, q.z - e.z) / r), s = c.s, play = st === 'race';
    for (const q of live.news) { if (st === 'menu') break; if (q.kind === 'slap') { const f = near(q, 150); if (f > 0) { snd.slap(A, f * f * 1.1); G.rig.kick(0.42 * f * f * f); this.puff(q.x, q.y, q.z, 16, 16, 4.2, 0.2); } } else if (q.kind === 'hop') snd.hop(A, near(q, 70)); }
    for (const q of G.cars) if (q !== c && !q.out) for (const k of q.evs) { const f = near(q, 80); if (f <= 0) continue; if (k === 'sheep') snd.baa(A, 0.5 * f); else if (k === 'duck') snd.quack(A, 0.5 * f); else if (k === 'exam' || k === 'advert') snd.rip(A, 0.5 * f); else if (k === 'pearl' || k === 'sock' || k === 'pair' || k === 'pillow') A.boing(0.35 * f); else if (k === 'cube') A.plop(0.5 * f); }
    if (st === 'menu') { this.mute(1); return; } T.bell -= dt; if (live.loud > 0.03 && T.bell <= 0) { T.bell = 0.075; snd.alarm(A, live.loud * (play && c.s < 190 ? 0.8 : 0.55)); }
    if (st === 'results' && !this.said.has('zz')) { this.said.add('zz'); snd.snore(A); } if (!play) { this.mute(1); return; }
    const on = (a, b, w = 40) => smooth(a - w, a, s) * (1 - smooth(b, b + w, s)), key = on(PIANO.s, PIANO.s + PIANO.len - 20, 30), cart = on(PIANO.s + PIANO.len + 26, TRUCK.s + TRUCK.len, 60), up = c.ride && c.ride.w === LIFT ? 1 : 0; this.mute(1 - Math.max(0.88 * key, 0.72 * cart, 0.92 * up));
    if (cart > 0.05) { T.lorry -= dt; if (T.lorry <= 0) { T.lorry = 0.165; snd.tinny(A, this.n = ((this.n ?? -1) + 1) % snd.SONG.length, cart); } } if (up) { T.wait -= dt; if (T.wait <= 0) { T.wait = 0.155; snd.waiting(A, T.tune++); } }
    if (s > BACKW.s + 20 && s < BACKW.s + BACKW.len - 20) { T.beep -= dt; if (T.beep <= 0) { T.beep = 0.72; snd.reverse(A); } } if (Math.abs(s - CAT.s - CAT.len / 2) < 130) { T.purr -= dt; if (T.purr <= 0) { T.purr = 2.2; snd.purr(A, 1 - Math.abs(s - CAT.s - CAT.len / 2) / 130); } }
    if (c.hopT !== undefined && (this.wasHop ?? 0) > c.hopT) A.plop(0.3); this.wasHop = c.hopT;
    if (this.left > 0 && (this.left -= dt) <= 0) this.card.classList.add('off');
    for (const [p, who, text, dur, f] of VOICE) if (s > p && s < p + 160 && this.once('v' + p)) this.speak(who, text, dur, f);
    if (s > 285 && s < 400 && this.once('h-bend')) ui.hint('髮夾彎：先煞車再甩尾，撞護欄會掉很多速度', 2.6);
    for (const w of THINGS) { const g = w.s - s; if (g > 210) break; if (g < 45 || !TELL[w.kind] || ui.hintT > 0.4) continue; if (this.once('h-' + w.kind)) { ui.hint(TELL[w.kind], 2.5); break; } }
    if (s > P0.end - 300 && this.once('last')) { ui.hint('最後直線，全力噴射', 2.4); G.music.set('finish'); }
  }
  // ---- the picture the giant camera has taken; it is drawn once and then stays on the ticket ----
  photo(W, H) {
    const G = this.g, M = G.mirror; if (this.shoot) { this.shoot = false; const c = G.player, q = P0.at(c.s, 0, {}), n = Math.hypot(q.tx, q.tz), tx = q.tx / n, tz = q.tz / n; this.rt ||= new THREE.WebGLRenderTarget(420, 280, { type: THREE.HalfFloatType, samples: G.tier.msaa }); this.cam.position.set(c.x + tx * 8.6 - tz * 2.2, c.y + 2.5, c.z + tz * 8.6 + tx * 2.2); this.cam.up.set(-tz * 0.1, 1, tx * 0.1); this.cam.lookAt(c.x - tx * 0.6, c.y + 0.7, c.z - tz * 0.6); this.cam.updateMatrixWorld(); M.shoot(G, this.cam, this.rt, 2, true); this.left = 3.6; this.card.classList.remove('off'); this.box = null; }
    if (this.left > 0 && this.rt) { if (!this.box) { const b = $('ticketPic').getBoundingClientRect(); if (!b.width) return; this.box = b; } M.paint(this.rt, this.box, G.post.g, W, H, Math.min(1, this.left * 4), 0); }
  }
}

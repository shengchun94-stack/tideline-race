// DOM interface: menu, race display, minimap, gauge, captions, results.
import { pathA, pathB, RUNS, Z } from './track.js';
import { clamp, lerp, fmtTime, smooth } from './util.js';
import { PERF, STATS, SPENT, WAKES, stats, detail } from './vehicle.js';
import { spec } from './cars.js';
import { MAPS, KEEP } from './records.js';
const DATA = [ // lines of the table behind the i, in the order of detail(): name, unit, decimals, which way is better, first of its group
  ['極速（平跑）', 'km/h', 0, 1, 1], ['極速（噴射）', 'km/h', 0, 1], ['0 到 200', '秒', 1, -1], ['過彎時速', 'km/h', 0, 1, 1], ['甩尾半徑', '公尺', 0, -1], ['煞甩半徑', '公尺', 1, -1], ['甩尾掉速', '%', 0, -1], ['甩尾集氣', '倍', 2, 1, 1], ['空中集氣', '倍', 2, 1], ['每秒自動集氣', '%', 1, 1], ['滿能量可噴', '秒', 1, 1], ['起步推力', '', 0, 1, 1], ['起步極速加成', 'km/h', 0, 1], ['起步持續', '秒', 1, 1], ['車重', '倍', 2, 0, 1],
];

const $ = (id) => document.getElementById(id);
const FONT = '"WDXL Lubrifont TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';

// The title sits half under water: everything below the tideline is refracted.
export class Title {
  constructor(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.src = document.createElement('canvas'); this.src.width = cv.width; this.src.height = cv.height; this.paint(); }
  paint() { const g = this.src.getContext('2d'), { width: w, height: h } = this.src; g.clearRect(0, 0, w, h); g.font = `${h * 0.8}px ${FONT}`; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('潮線狂飆', 8, h * 0.52, w - 16); }
  draw(t) {
    const { g, cv, src } = this, w = cv.width, h = cv.height, y = (x) => h * 0.6 + Math.sin(x * 0.011 + t * 1.5) * 9 + Math.sin(x * 0.027 - t * 2.1) * 4; g.clearRect(0, 0, w, h);
    const area = (up) => { g.beginPath(); g.moveTo(0, up ? 0 : h); for (let x = 0; x <= w; x += 12) g.lineTo(x, y(x)); g.lineTo(w, up ? 0 : h); g.closePath(); };
    g.save(); area(true); g.clip(); g.drawImage(src, 0, 0); g.restore(); g.save(); area(false); g.clip(); g.globalAlpha = 0.62; for (let r = Math.floor(h * 0.5); r < h; r += 5) { const k = (r - h * 0.55) / h; g.drawImage(src, 0, r, w, 5, Math.sin(r * 0.075 + t * 2.6) * 13 * clamp(k * 2.5) + 3, r + 2, w, 5); } g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 1; g.fillStyle = 'rgba(52, 196, 182, .62)'; g.fillRect(0, 0, w, h); g.restore();
    g.beginPath(); for (let x = 0; x <= w; x += 12) x ? g.lineTo(x, y(x)) : g.moveTo(x, y(x)); g.strokeStyle = '#ff5b36'; g.lineWidth = 5; g.stroke();
  }
}

const own = (fresh) => (!fresh?.rank ? '' : fresh.rank > 1 ? `這是你的第 ${fresh.rank} 快。` : fresh.had ? '刷新你的最快紀錄！' : '留下第一筆紀錄。'); // what a race means for the player's own list
export class UI {
  constructor() {
    this.el = Object.fromEntries(['load', 'loadText', 'loadBar', 'menu', 'hud', 'place', 'pos', 'board', 'clock', 'lap', 'lapOf', 'time', 'bestHud', 'wave', 'waveD', 'waveBar', 'map', 'dash', 'gauge', 'kmh', 'unit', 'gear', 'form', 'launch', 'pops', 'hint', 'banner', 'count', 'sub', 'skip', 'results', 'resHead', 'resNote', 'resBody', 'resLaps', 'pause', 'settings', 'carPick', 'carInfo', 'best', 'title', 'loadTitle'].map((k) => [k, $(k)]));
    this.last = {}; this.q = []; this.subT = 0; this.banT = 0; this.hintT = 0; this.G = this.el.gauge.getContext('2d'); this.M = this.el.map.getContext('2d'); this.disp = 0.35; this.titles = [new Title(this.el.loadTitle)]; this.mapBase = this.makeMap();
  }
  progress(p, text) { this.el.loadBar.style.transform = `scaleX(${p})`; this.el.loadText.textContent = text; this.titles[0].paint(); this.titles[0].draw(p * 5); }
  loaded() { this.el.load.classList.add('out'); setTimeout(() => (this.el.load.hidden = true), 950); this.titles = [new Title(this.el.title)]; }
  text(k, v) { if (this.last[k] !== v) { this.last[k] = v; this.el[k].textContent = v; } }
  data(mine) { // the table of all cars, with the best of each line lit and the chosen car's column marked
    const ids = Object.keys(PERF), all = ids.map(detail), t = $('infoData'), row = (tag, first, cells, cls) => { const r = document.createElement('tr'); if (cls) r.className = cls; const h = document.createElement('th'); h.scope = 'row'; h.append(...first); r.append(h, ...cells.map((parts, i) => { const c = document.createElement(tag); if (ids[i] === mine) c.className = 'mine'; parts.forEach(([text, best], j) => { const s = document.createElement('span'); s.textContent = text; if (best) s.className = 'top'; c.append(...(j ? ['→', s] : [s])); }); return c; })); return r; };
    t.replaceChildren(row('th', [''], ids.map((id) => [[spec(id).name]])), ...DATA.map(([name, unit, n, way, first], k) => { const v = all.map((d) => d[k].map((x) => x.toFixed(n))), best = way && Math.max(...v.flat().map((x) => x * way)), u = document.createElement('small'); u.textContent = unit; return row('td', [name, u], v.map(([a, b]) => (a === b ? [a] : [a, b]).map((x) => [x, way && x * way === best])), first ? 'first' : ''); }));
  }
  show(name) { document.body.dataset.state = name; const { menu, hud, results, skip } = this.el; menu.hidden = name !== 'menu'; hud.hidden = !(name === 'race' || name === 'count' || name === 'finish'); results.hidden = name !== 'results'; skip.hidden = name !== 'intro'; if (name === 'menu' || name === 'intro') { this.clear(); } }
  clear() { this.q.length = 0; this.el.sub.hidden = this.el.banner.hidden = this.el.hint.hidden = this.el.wave.hidden = this.el.launch.hidden = true; this.el.count.textContent = ''; this.el.pops.textContent = ''; this.subT = this.banT = this.hintT = 0; this.kept = null; this.waits = false; this.film(false); }
  film(on) { document.body.classList.toggle('film', on); this.bars = on ? 1 : 0; }

  // captions queue up so radio calls never overlap
  say(who, text, dur, delay) { this.q.push({ who, text, dur, delay }); if (this.q.length > 3) this.q.splice(1, 1); }
  quiet(on) { if (on === !!this.waits) return; const b = this.el.banner; this.waits = on; if (on && this.banT > 0.6) { this.kept = [b.children[0].textContent, b.children[1].textContent, b.dataset.tone]; b.hidden = true; this.banT = 0; } else if (!on && this.kept) { this.banner(...this.kept); this.kept = null; } } // titles wait while the picture belongs to the car
  banner(big, small, tone = '') { if (this.waits) { this.kept = [big, small, tone]; return; } const b = this.el.banner; b.hidden = true; b.classList.remove('out'); b.children[0].textContent = big; b.children[1].textContent = small; b.dataset.tone = tone; void b.offsetWidth; b.hidden = false; this.banT = 3.2; }
  hush() { this.el.banner.hidden = true; this.banT = 0; }
  hint(t, dur) { this.el.hint.textContent = t; this.el.hint.hidden = false; this.hintT = dur; }
  pop(t) { const s = document.createElement('span'); s.textContent = t; const p = this.el.pops; if (p.children.length > 2) p.firstChild.remove(); p.append(s); setTimeout(() => s.remove(), 1250); }
  countdown(n) { const c = this.el.count; c.textContent = ''; if (n === null) return; const b = document.createElement('b'); b.textContent = n || '出發'; b.className = !n ? 'go' : this.digits || this.loud ? 'num' : 'sr'; /* 3-2-1 is flown by the drones above the gate */ c.append(b); }

  carCard(id, about) { // the chosen car: a sentence, six bars, and how its strength runs through a race
    const e = this.el.carInfo; if (!e.children.length) { const p = document.createElement('p'), box = document.createElement('div'), cv = document.createElement('canvas'); box.className = 'stats'; for (const n of STATS) { const d = document.createElement('div'); d.className = 'stat'; const s = document.createElement('span'); s.textContent = n; d.append(s, document.createElement('i'), document.createElement('b')); box.append(d); } cv.width = 860; cv.height = 128; cv.id = 'curve'; e.append(p, box, cv); }
    const [p, box, cv] = e.children; if (!this.card) addEventListener('resize', () => this.carCard(...this.card)); this.card = [id, about]; p.textContent = about; stats(id).forEach(([a, b], i) => { const d = box.children[i], s = d.children[1].style; s.setProperty('--v', Math.min(a, b) / 100); s.setProperty('--w', Math.max(a, b) / 100); d.children[2].textContent = a === b ? a : `${a}→${b}`; d.classList.toggle('var', a !== b); d.classList.toggle('up', b > a); });
    const F0 = Math.round((12.5 * 860) / Math.max(240, cv.clientWidth || 430)), g = cv.getContext('2d'), W = 860, H = 128, foot = F0 + 8, X = (t) => 8 + (t / 190) * (W - 16), of = (k, t) => { const F = PERF[k].form; if (!F) return 1; const u = k === 'squall' ? smooth(SPENT[0], SPENT[1], t) : this.digits ? smooth(this.wakeAt, this.wakeAt + 2.5, t) : smooth(122, 124.5, t); return lerp(F[0].e, F[1].e, u); }, Y = (v) => H - foot - 4 - ((v - 0.93) / 0.2) * (H - foot - 18); g.clearRect(0, 0, W, H);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', { squall: '力道曲線：前三十秒最高，之後回到一般水準', rally: this.digits ? '力道曲線：前兩段偏低，第三段起大幅升高' : '力道曲線：前兩圈偏低，第三圈起大幅升高' }[id] || '力道曲線：全程平穩'); g.font = `600 ${F0}px "Barlow Condensed", "Noto Sans TC", sans-serif`; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(241,245,239,.72)'; g.strokeStyle = 'rgba(241,245,239,.26)'; g.lineWidth = 2;
    for (const t of [0, 60, 120, 180]) { g.beginPath(); g.moveTo(X(t), 8); g.lineTo(X(t), H - foot); g.stroke(); g.textAlign = t ? 'center' : 'left'; g.fillText(`${t / 60}:00`, X(t), H - 5); }
    const draw = (k, col, w) => { g.beginPath(); for (let t = 0; t <= 190; t += 1) t ? g.lineTo(X(t), Y(of(k, t))) : g.moveTo(X(t), Y(of(k, t))); g.strokeStyle = col; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(); }; for (const k of Object.keys(PERF)) if (k !== id && PERF[k].form) draw(k, 'rgba(241,245,239,.24)', 3); g.beginPath(); for (let t = 0; t <= 190; t += 1) g.lineTo(X(t), Y(of(id, t))); g.lineTo(X(190), H - foot); g.lineTo(X(0), H - foot); g.closePath(); g.fillStyle = 'rgba(111,227,210,.17)'; g.fill(); draw(id, '#6fe3d2', 6);
    g.font = `700 ${F0}px "Noto Sans TC", sans-serif`; g.fillStyle = '#f1f5ef'; g.textAlign = 'left'; if (id === 'squall') g.fillText('後段持平', X(122), Y(0.945) - 12); if (id === 'rally') { g.textAlign = 'right'; g.fillText(this.digits ? '第三段覺醒' : '第三圈覺醒', X(this.digits ? this.wakeAt - 3 : 119), Y(1.085)); }
  }

  rev(P, q) { // the charge on the grid: a trough filling with water, a stretch to hit, and beyond it too much. q: the verdict, once the race is on
    const e = this.el.launch, g = (this.Lg ||= e.getContext('2d')), W = 920, x0 = 12, w = 896, y0 = 60, h = 58, X = (v) => x0 + (v / 1.2) * w, [lo, hi] = P.zone, c = P.chg, m = q ?? P.mark, t = performance.now() / 1000; if (q !== undefined) this.revT = q || c > 0.1 ? 0.9 : 0; e.hidden = false; g.clearRect(0, 0, W, 190);
    const tone = m < 0 ? '#ff5b36' : m === 1 ? '#6ff5da' : '#f1f5ef', T = (s, x, y, col, al = 'center') => { g.font = '900 30px "Noto Sans TC", sans-serif'; g.textAlign = al; g.lineWidth = 7; g.strokeStyle = 'rgba(2,18,22,.72)'; g.lineJoin = 'round'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); };
    g.fillStyle = 'rgba(2,18,22,.72)'; g.fillRect(x0, y0, w, h); g.fillStyle = m === 1 ? 'rgba(111,245,218,.42)' : 'rgba(111,245,218,.24)'; g.fillRect(X(lo), y0, X(hi) - X(lo), h); g.save(); g.beginPath(); g.rect(X(hi), y0, x0 + w - X(hi), h); g.clip(); g.strokeStyle = 'rgba(255,91,54,.55)'; g.lineWidth = 7; for (let x = X(hi) - h; x < x0 + w + h; x += 22) { g.beginPath(); g.moveTo(x, y0 + h); g.lineTo(x + h, y0); g.stroke(); } g.restore();
    const e1 = X(Math.min(1.2, c)), amp = m < 0 ? 9 : 4.5; g.beginPath(); g.moveTo(x0, y0 + h); for (let x = x0; x < e1; x += 6) g.lineTo(x, y0 + 13 + Math.sin(x * 0.045 - t * (m < 0 ? 26 : 9)) * amp); g.lineTo(e1, y0 + 13); g.lineTo(e1, y0 + h); g.closePath(); g.fillStyle = m < 0 ? '#ff5b36' : m === 1 ? '#35e0c0' : '#ffc9a6'; g.fill();
    g.fillStyle = '#6ff5da'; g.fillRect(X(lo) - 2, y0 - 8, 5, h + 16); g.fillRect(X(hi) - 2, y0 - 8, 5, h + 16); if (c > 0.02) { g.fillStyle = '#fff'; g.fillRect(e1 - 3, y0 - 5, 6, h + 10); }
    T('蓄力', x0 + 2, 42, '#f1f5ef', 'left'); T('剛好', (X(lo) + X(hi)) / 2, 42, '#6ff5da'); T('太重', (X(hi) + x0 + w) / 2, 42, '#ff8a6c'); T(q !== undefined ? '' : m < 0 ? '太重了，放開一下' : m === 1 ? '就是這個力道，停在這裡' : c > 0.06 ? '繼續按住' : '按住油門蓄力，放開會下降', W / 2, 160, tone);
  }
  form(P, G) { // the two changing cars: what they have left, or how long until they wake
    const e = this.el.form, T = G.raceT; let t = '', k = '', v = 0; if (P.id === 'squall') { const l = SPENT[0] - T; if (l > 0) [t, k, v] = [`爆發 ${Math.floor(l / 60)}:${String(Math.floor(l % 60)).padStart(2, '0')}`, 'hot', l / SPENT[0]]; else if (P.turn < 0.985) [t, k, v] = ['力道消退中', 'fade', 1 - P.turn]; else [t, k, v] = ['力道平穩', 'low', 0]; }
    if (P.id === 'rally') { if (P.woke) [t, k, v] = ['覺醒中', 'gold', 1]; else { v = P.dawn; [t, k] = [`覺醒 ${Math.floor(v * 100)}%`, 'sleep']; } }
    if (this.last.form !== t) { this.last.form = t; e.hidden = !t; e.children[0].textContent = t; if (e.dataset.k !== k) e.dataset.k = k; } if (t) e.style.setProperty('--v', v.toFixed(3));
  }

  makeMap() { // both routes, drawn once
    const c = document.createElement('canvas'); c.width = 460; c.height = 300; const g = c.getContext('2d'); const x0 = -1470, x1 = 640, z0 = -70, z1 = 700, k = Math.min(440 / (x1 - x0), 280 / (z1 - z0)); this.mp = (x, z) => [10 + (x - x0) * k, 292 - 280 + (z - z0) * k + 12]; const path = (p, a, b, st, w) => { g.beginPath(); for (let s = a; s <= b; s += 14) { const o = p.at(s), q = this.mp(o.x, o.z); s === a ? g.moveTo(...q) : g.lineTo(...q); } g.strokeStyle = st; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(); };
    path(pathA, 0, pathA.len + 14, 'rgba(2,18,22,.6)', 13); path(pathB, Z.bFork, Z.bMerge, 'rgba(2,18,22,.6)', 11); this.route = { A: [], B: [] }; for (let s = 0; s <= pathA.len + 14; s += 14) { const o = pathA.at(s); this.route.A.push(this.mp(o.x, o.z)); } for (let s = Z.bFork; s <= Z.bMerge; s += 14) { const o = pathB.at(s); this.route.B.push(this.mp(o.x, o.z)); } this.iF = Math.floor(Z.fork / 14); this.iM = Math.ceil(Z.merge / 14); this.runs = new Map(); for (const P of Object.values(RUNS)) { const X = [Math.min(...P.x), Math.max(...P.x)], Y = [Math.min(...P.z), Math.max(...P.z)], q = Math.min(436 / (X[1] - X[0]), 276 / (Y[1] - Y[0])), ox = 230 - ((X[0] + X[1]) / 2) * q, oy = 150 - ((Y[0] + Y[1]) / 2) * q; const at = (x, z) => [ox + x * q, oy + z * q]; const cut = [0, ...P.cuts, P.len]; const legs = [0, 1, 2].map((i) => { const a = []; for (let s = cut[i]; s < cut[i + 1]; s += 8) { const o = P.at(s); a.push(at(o.x, o.z)); } const o = P.at(cut[i + 1]); a.push(at(o.x, o.z)); return a; }); this.runs.set(P, { at, legs }); } return c;
  }
  // Only cars are round, and there are two kinds of them: red is somebody else, the big light arrow is you. Lines across the road are the sections, a chequered one is the finish.
  gate(p, a, end) { const g = this.M; g.save(); g.translate(...p); g.rotate(a); if (end) { g.fillStyle = 'rgba(2,18,22,.95)'; g.fillRect(-6, -14, 12, 28); g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) g.fillRect(i % 2 ? 0 : -4, -12 + i * 4, 4, 4); } else { g.fillStyle = 'rgba(2,18,22,.9)'; g.fillRect(-3.5, -10, 7, 20); g.fillStyle = '#f1f5ef'; g.fillRect(-1.5, -8, 3, 16); } g.restore(); }
  cars(cars, me, at) {
    const g = this.M, m = at(me.x, me.z), hx = Math.cos(me.yaw), hy = Math.sin(me.yaw);
    for (const c of cars) { if (c.out || c === me) continue; let [x, y] = at(c.x, c.z); if (Math.hypot(x - m[0], y - m[1]) < 24) { const k = c.prog >= me.prog ? 24 : -24; x = m[0] + hx * k; y = m[1] + hy * k; } /* right beside you: shown just ahead or just behind, not under the arrow */ g.beginPath(); g.arc(x, y, 10, 0, 7); g.fillStyle = '#ff2f2f'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
    g.save(); g.translate(...m); g.rotate(me.yaw); g.beginPath(); g.moveTo(20, 0); g.lineTo(-14, -14); g.lineTo(-7, 0); g.lineTo(-14, 14); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = 'rgba(2,18,22,.95)'; g.stroke(); g.fillStyle = '#3dffd2'; g.fill(); g.restore();
  }
  mapHill(cars, me) {
    const W = me.path, { at, legs } = this.runs.get(W), g = this.M, line = (a, st, w) => { g.beginPath(); a.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.strokeStyle = st; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(); }; g.clearRect(0, 0, 460, 300); legs.forEach((a) => line(a, 'rgba(2,18,22,.6)', 11)); const n = clamp(me.lap, 0, 2); legs.forEach((a, i) => line(a, i === n ? '#f1f5ef' : 'rgba(241,245,239,.4)', i === n ? 4.5 : 3.5));
    for (const s of [...W.cuts, W.end]) { const o = W.at(s), p = at(o.x, o.z), a = at(o.x + o.tx, o.z + o.tz); this.gate(p, Math.atan2(a[1] - p[1], a[0] - p[0]), s === W.end); } this.cars(cars, me, at);
  }
  map(cars, me, waveX, bay) {
    const g = this.M; g.clearRect(0, 0, 460, 300); g.drawImage(this.mapBase, 0, 0); const line = (a, st, w) => { g.beginPath(); a.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.strokeStyle = st; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(); };
    const A = this.route.A, on = '#f1f5ef', off = 'rgba(241,245,239,.32)'; line(A.slice(0, this.iF + 1), on, 5); line(A.slice(this.iM), on, 5); line(A.slice(this.iF, this.iM + 1), bay ? off : on, 5); line(this.route.B, bay ? on : off, bay ? 5 : 3);
    this.gate(this.mp(0, 0), 0, true);
    if (waveX !== null) { const a = this.mp(waveX - 900 * 0.9272, 900 * 0.3746), b = this.mp(waveX + 1500 * 0.9272, -1500 * 0.3746); g.save(); g.beginPath(); g.rect(0, 0, 460, 300); g.clip(); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.strokeStyle = 'rgba(255,91,54,.95)'; g.lineWidth = 7; g.stroke(); g.restore(); }
    this.cars(cars, me, this.mp);
  }
  gauge(P, t, dt) { // boost tank with a moving surface, rev ticks above
    const g = this.G; g.clearRect(0, 0, 620, 250); this.disp = lerp(this.disp, P.energy, 1 - Math.exp(-dt * 10)); const w = 616, x0 = 2, y0 = 206, h = 34; g.fillStyle = 'rgba(2,18,22,.62)'; g.fillRect(x0, y0, w, h); const e = this.disp * w, B = P.boosting, amp = 3 + 6 * B + 5 * Math.min(1, Math.abs(P.beta) * 2);
    g.beginPath(); g.moveTo(x0, y0 + h); for (let x = 0; x <= e; x += 6) g.lineTo(x0 + x, y0 + 6 + Math.sin(x * 0.05 - t * (6 + 12 * B)) * amp * 0.7); g.lineTo(x0 + e, y0 + h); g.closePath(); const up = P.air && P.airT > 0.06 && P.energy < 0.999, sl = P.dr && P.tier; g.fillStyle = up ? '#6ff5da' : sl ? ['', '#35f0c4', '#ffb52e', '#ff6a72'][sl] : B > 0.2 ? '#ffc9a6' : P.energy > 0.06 ? '#ff5b36' : '#a44a36'; g.fill();
    if (up || sl) { g.save(); g.clip(); for (let k = 0; k < 3; k++) { const x = x0 + e * ((t * 1.5 + k / 3) % 1); g.fillStyle = 'rgba(255,255,255,.42)'; g.beginPath(); g.moveTo(x - 26, y0 + h); g.lineTo(x - 8, y0); g.lineTo(x + 8, y0); g.lineTo(x - 10, y0 + h); g.fill(); } g.restore(); g.lineWidth = 4; g.strokeStyle = up ? '#6ff5da' : g.fillStyle = ['', '#35f0c4', '#ffb52e', '#ff6a72'][sl]; g.strokeRect(x0, y0, w, h); } // filling: bands of light run up the tank
    const n = 34, r = clamp(P.rpm); for (let i = 0; i < n; i++) { const k = i / (n - 1), on = k <= r; g.fillStyle = on ? (k > 0.86 ? '#ff5b36' : '#f1f5ef') : 'rgba(241,245,239,.26)'; const hh = 8 + 20 * k * k; g.fillRect(x0 + k * (w - 9), 26 - hh + 6, 9, hh); }
  }
  hudFrame(G, dt) {
    const P = G.player, e = this.el; this.gauge(P, G.now, dt); this.form(P, G); if (G.state === 'count') { e.launch.style.opacity = 1; this.rev(P); } else if (!e.launch.hidden) { this.revT = (this.revT || 0) - dt; e.launch.style.opacity = clamp(this.revT * 2.5); if (this.revT <= 0) e.launch.hidden = true; } const about = P.path.turn ? P.path.turn(P.s) : 0, rev = about > 1 && about < 5.3; const dial = P.ride ? P.path.dial(P) : [`${rev ? '−' : ''}${Math.round(P.kmh())}`, 'km/h', rev ? 'R 檔' : P.v < -0.5 ? '倒車' : `${P.gear} 檔`]; this.text('kmh', dial[0]); this.text('unit', dial[1]); this.text('gear', dial[2]); this.text('time', fmtTime(G.raceT)); this.text('lap', String(clamp(P.lap + 1, 1, 3))); this.text('lapOf', P.path.open ? '／3 段' : '／3 圈'); if (this.last.of !== G.cars.length) { this.last.of = G.cars.length; e.place.children[1].textContent = `／${G.cars.length} 名`; } const ps = G.order.indexOf(P) + 1; if (this.last.pos !== String(ps)) { const up = +this.last.pos > ps; this.bt = 0; this.text('pos', String(ps)); if (up && G.state === 'race') { e.pos.classList.remove('up'); void e.pos.offsetWidth; e.pos.classList.add('up'); } }
    this.mt = (this.mt || 0) - dt; if (this.mt <= 0) { this.mt = 0.05; const D = G.director; if (P.path.open) this.mapHill(G.cars, P); else this.map(G.cars, P, D.waveOn && D.c > -1200 ? D.c / 0.3746 : null, P.lap === 1 || P.path === pathB); }
    this.bt = (this.bt || 0) - dt; if (this.bt <= 0) { this.bt = 0.25; this.board(G); }
    const D = G.director, w = D.waveOn && P.lap >= 2 && G.state === 'race'; if (e.wave.hidden === w) e.wave.hidden = !w; if (w) { const d = Math.max(0, D.dist); this.text('waveD', d > 1000 ? `${(d / 1000).toFixed(1)} 公里` : `${Math.round(d)} 公尺`); e.waveBar.style.transform = `scaleX(${clamp(1 - Math.log10(Math.max(12, d) / 12) / 2.95).toFixed(3)})`; e.wave.classList.toggle('near', d < 90); }
  }
  board(G) {
    const P = G.player, L = P.path.open ? P.path.len : pathA.len, rows = G.order.map((c, i) => { const gap = (c.prog - P.prog) * L, m = Math.abs(gap), t = m / lerp(Math.max(25, P.v), clamp((P.prog * L) / Math.max(1, G.raceT), 45, 95), smooth(60, 400, m)); /* far away the average pace counts, or the figure would jump in every bend */ return { i: i + 1, n: c === P ? '你' : c.name, c: c.color, me: c === P, dnf: c.out, tag: c.pure?.tag || '', g: c.out ? '出局' : c.done && c !== P ? '完賽' : c === P || G.state === 'count' ? '' : t > 99 ? '' : `${gap > 0 ? '−' : '+'}${t.toFixed(1)}` }; });
    const key = JSON.stringify(rows); if (key === this.last.rows) return; this.last.rows = key; const o = this.el.board; while (o.children.length < rows.length) { const li = document.createElement('li'); li.append(document.createElement('span'), document.createElement('i'), document.createElement('b'), document.createElement('em')); o.append(li); }
    while (o.children.length > rows.length) o.lastChild.remove(); rows.forEach((r, k) => { const li = o.children[k]; li.className = (r.me ? 'me ' : '') + (r.dnf ? 'dnf' : ''); li.children[2].dataset.tag = r.tag; li.children[0].textContent = r.i; li.children[1].style.setProperty('--c', r.c); li.children[2].textContent = r.n; li.children[3].textContent = r.g; });
  }
  tick(dt, G) {
    if (this.banT > 0) { this.banT -= dt; if (this.banT <= 0.4) this.el.banner.classList.add('out'); if (this.banT <= 0) this.el.banner.hidden = true; }
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.el.hint.hidden = true; }
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) this.el.sub.hidden = true; } else if (this.q.length) { const s = this.q[0]; s.delay -= dt; if (s.delay <= 0) { this.q.shift(); this.el.sub.children[0].textContent = s.who; this.el.sub.children[1].textContent = s.text; this.el.sub.hidden = false; this.subT = s.dur; G.audio.radio(); } }
  }
  top5(G) { // the player's five fastest: on the menu for the chosen map, on the results page for the one just driven
    const R = G.runs, el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; }, day = (at) => { const d = new Date(at); if (!at || isNaN(d)) return '舊紀錄'; const s = `${d.getMonth() + 1}/${d.getDate()}`; return d.getFullYear() === new Date().getFullYear() ? s : `${d.getFullYear()}/${s}`; };
    const rows = (map, make) => { const top = R.top(map); return Array.from({ length: KEEP }, (_, i) => { const r = top[i], li = el('li', undefined, !r ? 'none' : r.id === R.last ? 'new' : ''); make(li, r, i + 1); if (r) li.style.setProperty('--c', spec(r.car).paint); return li; }); };
    const box = $('top5'), [h, ol, p] = box.children, map = G.opt.diff; h.firstChild.textContent = MAPS[map]; ol.replaceChildren(...rows(map, (li, r, n) => li.append(el('b', n), ...(r ? [el('time', fmtTime(r.ms / 1000)), el('i'), el('span', spec(r.car).name), el('small', `${r.place ? `第 ${r.place} 名　` : ''}${day(r.at)}`)] : [el('time', '－')])))); if (p.textContent !== R.note) p.textContent = R.note;
    if (G.state !== 'results') return; const [q, list] = $('resTop').children; q.firstChild.textContent = `我的${MAPS[G.diff]}前五快`; q.lastChild.textContent = R.note; list.replaceChildren(...rows(G.diff, (li, r, n) => li.append(el('time', r ? fmtTime(r.ms / 1000) : '－'), el('span', r ? `${n}　${spec(r.car).name}` : n))));
  }
  duel(G, rows) { // the result between the machines; it may still change while somebody is on the road
    const e = this.el, v = G.duel.verdict(); this.table(rows); e.resHead.textContent = v.head; e.resNote.textContent = v.note + own(G.fresh) + (G.penalty ? `紀錄含重來加時 ${G.penalty} 秒。` : ''); $('resWish').textContent = v.wish; $('resWish').hidden = !v.wish; $('resTop').hidden = true; e.resLaps.textContent = `${RUNS[G.diff] ? '你的分段' : '你的單圈'}：${G.player.laps.map((t) => fmtTime(t)).join('、')}`; $('again').textContent = v.ok ? '取消再戰' : '再戰一場'; $('again').disabled = !v.can; $('toMenu').textContent = '回到房間';
  }
  table(rows) { const e = this.el; e.resBody.textContent = ''; rows.forEach((r, i) => { const tr = document.createElement('tr'); if (r.me) tr.className = 'me'; for (const [k, v] of [[0, r.dnf ? '－' : String(i + 1)], [1, r.name], [2, r.car], [3, r.time]]) { const td = document.createElement('td'); td.textContent = v; if (k === 1) td.dataset.tag = r.tag; if (k === 3 && r.dnf) td.className = 'text'; tr.append(td); } e.resBody.append(tr); }); }
  results(G, rows, fresh) {
    $('resWish').hidden = true; $('resTop').hidden = false; $('again').textContent = '再跑一場'; $('again').disabled = false; $('toMenu').textContent = '回主選單'; const e = this.el, ps = rows.findIndex((r) => r.me) + 1; e.resHead.textContent = ps === 1 ? '冠軍' : `第 ${ps} 名`; const out = rows.filter((r) => r.dnf).length; const hill = !!RUNS[G.diff], marks = G.director.marks || []; e.resNote.textContent = [G.diff === 'drill' ? `前兩段 ${RUNS.drill.bends.length} 個練習彎，標準動作 ${marks.filter(Boolean).length} 個。` : G.diff === 'dock' ? (ps === 1 ? '你第一個衝出船塢，機器還在後面轉。' : '你穿過鏽錨灣了。') : G.diff === 'nap' ? (ps === 1 ? '你跑贏了鬧鐘，又多睡了五分鐘。' : '你醒了。現在是七點零五分，你已經遲到了。') : hill ? (ps === 1 ? '你第一個衝到山腳，後面只剩車燈。' : '你平安下山了。') : ps === 1 ? '你第一個衝回閘門，牆外就是海。' : '你趕在閘門落下前回來了。', out && !hill ? `${out} 名車手沒能回來。` : '', own(fresh)].filter(Boolean).join('');
    this.table(rows);
    e.resLaps.textContent = `${hill ? '分段' : '單圈'}：${G.player.laps.map((t) => fmtTime(t)).join('、')}${G.penalty ? `。含重來加時 ${G.penalty} 秒` : ''}`;
  }
}

// Up to six computers, one race. A four-digit room carries each driver's state twenty to thirty times a second; nothing is stored.
// Every page drives only its own car. The others are drawn where they should be by now: their last known place on the road, carried forward by the age of the message.
// The host's clock is everybody's clock. The host gives out the seats, calls the start and counts the wins.
import { pathA, pathB, pathN } from './track.js';
import { RIDES, pose } from './dream.js';
import { Car, PERF } from './vehicle.js';
import { spec, CarBody } from './cars.js';
import { tidy } from './board.js';
import { NOW, short } from './versions.js';
import { clamp, damp, lerp, wrapAngle, WEB } from './util.js';

const $ = (id) => document.getElementById(id), AB = short(NOW).split('.').reduce((a, n) => a * 100 + +n, 0), VER = 7e6 + AB /* the way the machines talk to each other, and the version of the game as far as it changes a race (2.1 is 201): both have to be the same */, SEATS = 6, LEAD = 5600, FIELDS = 16, A = Math.abs;
export const COURSES = { normal: '潮港環線－外海', hard: '潮港環線－暴風圈', pass: '霧鳴嶺', drill: '白鹽灘', dock: '鏽錨灣', nap: '再睡五分鐘' };
const now = () => performance.now(), num = (v) => typeof v === 'number' && Number.isFinite(v), r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const swap = (list, i, v) => list.map((q, k) => (k === i ? v : q)), wait = (ms) => new Promise((f) => setTimeout(f, ms));
const FATAL = { not_granted: '這個 Claude 帳號連不上房間。最穩的方法是兩台筆電登入同一個帳號。不同帳號要由遊戲擁有者在「分享」用電子郵件邀請，並把「知道連結的任何人」改成只限受邀的人，再重新整理頁面。', not_permitted: '這個 Claude 帳號不能使用房間。請改用同一個帳號登入兩台筆電。', limit_reached: '目前房間太多，請稍後再試。',
  no_room: '找不到這個房號。請確認號碼，並請對方停在房間畫面。', blocked: '找到房間了，但兩台電腦的網路連不起來。請換一個網路再試，例如手機熱點。', service: '連不到配對服務。請檢查網路，過一會兒再試。', broken: '連線元件沒有載入，請重新整理頁面。換一個瀏覽器也可以試試，例如 Chrome 或 Edge。' };

const QUIET = '找到房間了，但房主沒有回應。請房主把遊戲畫面切到最前面，再試一次。';

export class Duel {
  constructor(game) {
    this.g = game; this.clear(); this.bind();
  }
  clear() { Object.assign(this, { room: null, code: '', host: false, hostId: '', me: '', seat: 0, foes: new Map(), roster: Array(SEATS - 1).fill(null), seen: new Map(), ok: false, lock: '', map: 'normal', n: 0, ph: 'lobby', off: 0, best: [], rtt: 0, sent: 0, wins: Array(SEATS).fill(0), race: null, fin: null, quit: 0, go: null, to: undefined, synced: false, shut: false, alone: 0 }); }
  get on() { return !!this.room; }
  live(F) { return !!F && !F.goneAt && now() - F.last < 4000; }
  get list() { return [...this.foes.values()].sort((a, b) => a.seat - b.seat); } // the other drivers, in the order of their seats
  name(F) { const n = F.who || `${F.seat + 1} 號車`; return F.who && this.list.some((q) => q !== F && q.who === F.who) ? `${n}（${F.seat + 1}）` : n; }

  // -- the room ----------------------------------------------------------------
  async link() { // the connection to whoever else has the game open
    if (this.api) return this.api; if (WEB) return (this.api = (await import('./direct.js')).api); for (let i = 0; i < 10 && !window.claude?.use; i++) await wait(300);
    const slow = setTimeout(() => { if (this.wip) this.busy('平台第一次連線比較慢，請再等一下…'); }, 6000), api = window.claude?.use ? await Promise.race([window.claude.use('room'), wait(65000).then(() => null)]) : null; clearTimeout(slow); if (!api) throw Object.assign(new Error('no room'), { code: 'not_granted' });
    for (let i = 0; i < 100 && !api.connected(); i++) await wait(150); this.api = api; return api;
  }
  async create() {
    const job = (this.job = {}), off = () => this.job !== job; this.busy('正在開房間…'); try {
      const api = await this.link(); for (let i = 0; i < 5; i++) { const code = String(1000 + Math.floor(Math.random() * 9000)); if (api.host) { const room = await api.host(code).catch((e) => { if (e.code !== 'taken') throw e; }); if (!room) continue; if (off()) { room.leave(); return; } this.enter(room, code, true); return; } const room = await api.join(`tl-${code}`); await wait(700); if (room.peers().some((p) => !p.sameTab && p.kind === 'viewer')) { await room.leave(); continue; } if (off()) { await room.leave(); return; } this.enter(room, code, true); return; }
      this.busy('', '開不了房間，請再試一次。');
    } catch (e) { if (!off()) this.fault(e); }
  }
  async join(code) { // up to three rounds before the player has to do anything: a first try can fail for reasons that are gone a moment later
    if (!/^\d{4}$/.test(code)) { this.busy('', '房號是 4 個數字。'); return; } const job = (this.job = {}), off = () => this.job !== job; this.busy('正在加入…');
    for (let k = 0; ; k++) {
      let r; try { r = await this.knock(code, off); } catch (e) { if (off()) return; if (FATAL[e?.code] || k > 1) { this.fault(e); return; } if (this.room) this.leave(); r = {}; }
      if (r.done || off()) return; if (r.end || k > 1) { this.busy('', r.bad || '連線沒有成功，請再試一次。'); return; } this.busy(`還沒連上，自動再試一次（第 ${k + 2} 次）…`); await wait(700);
    }
  }
  async knock(code, off) { // one round. done: nothing more to do. end: another round would not help
    const api = await this.link(); if (off()) return { done: 1 }; const room = await api.join(api.host ? code : `tl-${code}`, { say: (n) => off() || this.busy(`還沒連上，自動再試一次（第 ${n} 次）…`), quit: off }); let host = null, sure = false;
    for (let i = 0; i < 50 && !host && !off(); i++) { await wait(200); if (i >= 25) { const open = this.codes(); if (open.length && !open.includes(code) && room.peers().length < 2) { sure = true; break; } } host = room.peers().find((p) => !p.sameTab && p.presence?.h === 1); }
    if (off()) { await room.leave(); return { done: 1 }; } if (!host) { const bad = this.why(code, room); await room.leave(); return { bad, end: sure }; } if (host.presence.ver !== VER) { await room.leave(); return { bad: this.differs(host.presence.ver), end: 1 }; }
    this.enter(room, code, false, host.peer); let full = 0; for (let i = 0; i < 60 && this.room === room && !this.seat && full < 20; i++) { await wait(200); const vs = room.peers().find((p) => p.peer === host.peer)?.presence?.vs; full = Array.isArray(vs) && this.me && !vs.includes(null) && !vs.includes(this.me) ? full + 1 : 0; }
    if (this.room !== room || this.seat) return { done: 1 }; this.leave(); return { bad: full ? `這個房間已經滿了（最多 ${SEATS} 人）。` : QUIET, end: !!full };
  }
  differs(ver) { const its = num(ver) && ver > 1e6 ? ver % 1e6 : 0, name = (n) => `${Math.floor(n / 100)}.${n % 100} 版`; return its === AB ? '你和房主的遊戲版本不同。請兩邊都重新整理頁面。' : its > AB ? `房主的遊戲是 ${name(its)}，你的是 ${name(AB)}。請你重新整理頁面，再加入一次。` : `房主的遊戲${its ? `是 ${name(its)}` : '版本比較舊'}，你的是 ${name(AB)}。請房主重新整理頁面，再開一次房間。`; }
  // Everybody who has the panel open can see each other before any room is chosen: that tells a wrong number from a missing connection.
  others() { return (this.api?.peers?.() || []).filter((p) => !p.sameTab && p.kind === 'viewer'); }
  codes() { return [...new Set(this.others().map((p) => p.presence?.rm).filter((c) => typeof c === 'string' && /^\d{4}$/.test(c)))].slice(0, 4); }
  reach() { if (WEB) return this.room.online() ? '' : '和配對服務的連線中斷，正在重連。'; const n = this.others().length; return !this.api?.connected() ? '這台電腦和平台的連線中斷了，請重新整理頁面。' : n ? `已連上平台，看得到另外 ${n} 台開著遊戲的電腦。` : '已連上平台，但還看不到其他電腦。'; }
  why(code, room) {
    if (!this.api?.connected()) return '這台電腦和平台的連線中斷了。請重新整理頁面再試。'; if (room.peers().some((p) => !p.sameTab && p.kind === 'viewer')) return QUIET; const open = this.codes(); if (open.length && !open.includes(code)) return `找不到房號 ${code}。目前開著的房間是 ${open.join('、')}。`;
    return this.others().length ? `看得到對方開著遊戲，但沒有人在房間 ${code}。請對方重新按「開房間」，房間畫面不要關。` : `找不到房號 ${code}，也看不到對方的電腦。請看房主的「準備」按鈕上方，有沒有寫「看得到另外 1 台」。`;
  }
  async near() {
    if (WEB) return; if (!this.hood) $('duelNear').textContent = '正在連接平台…'; try { const api = await this.link(); if (!this.hood) { const end = () => { this.hood = null; this.api = null; $('duelNear').textContent = '目前連不上平台。單人模式不受影響。'; $('duelOpen').replaceChildren(); }; this.hood = api.onPeers(() => this.around(), end); api.onConnection?.(() => this.around(), () => {}); api.presence?.({ on: 1 })?.catch?.(() => {}); } this.around(); } catch { $('duelNear').textContent = '目前連不上平台。單人模式不受影響。'; }
  }
  around() {
    if (!this.api || this.on) return; const o = this.others(), k = o.filter((p) => p.isMe).length, open = this.codes(); $('duelNear').textContent = !this.api.connected() ? '正在連接平台…' : o.length ? `已連上平台，看得到另外 ${o.length} 台開著遊戲的電腦${k ? `（${k} 台是你自己的帳號）` : ''}。` : '已連上平台，還看不到對方。請對方也按「連線對決」。';
    if (this.shownOpen === open.join()) return; this.shownOpen = open.join(); $('duelOpen').replaceChildren(...open.map((c) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `加入房間 ${c}`; b.onclick = () => { if (this.wip) return; this.g.audio.pick(); $('duelCode').value = c; this.join(c); }; return b; }));
  }
  post() { const rm = this.host && this.roster.includes(null) ? this.code : null; if (this.api && rm !== (this.told || null)) { this.told = rm; this.api.presence?.({ rm })?.catch?.(() => {}); } } // an open seat is shown to the others
  fault(e) { const c = e?.code; if (this.room) this.leave(); if (c && c !== 'upstream_error') this.api = null; this.busy('', FATAL[c] || (c === 'revoked' || c === 'capability_disabled' || c === 'capability_removed' ? '房間功能目前不能用。請重新整理頁面再試。' : '連線沒有成功，請再試一次。')); }
  enter(room, code, host, hostId = '') {
    this.clear(); Object.assign(this, { room, code, host, hostId, synced: host }); if (host) this.map = COURSES[this.g.opt.diff] ? this.g.opt.diff : 'normal'; this.busy(''); this.note('');
    const lost = (e) => { if (this.room !== room) return; const racing = this.ph !== 'lobby'; this.room = null; if (racing) this.g.menu(); this.clear(); this.open(); this.fault(e || {}); };
    this.stop = [room.onPeers((c) => this.hear(c), lost)]; clearInterval(this.beat); this.beat = setInterval(() => { const n = this.foes.size; if (now() - this.sent > (this.ph === 'lobby' ? 140 : n < 2 ? 28 : n < 4 ? 38 : 48)) this.say(); this.watch(); }, 16); this.say(); this.draw();
  }
  leave() { // out of the room for good
    const room = this.room; clearInterval(this.beat); (this.stop || []).forEach((f) => f()); this.stop = []; this.clear(); if (room) room.leave().catch(() => {}); this.post(); this.draw();
  }

  // What this page tells the others: always the whole truth of the moment, never a change to it. u is the time on the host's clock.
  say() {
    if (!this.room) return; const c = now(), t = Math.round(c), g = this.g, m = { ver: VER, h: this.host ? 1 : 0, t, u: this.synced ? Math.round(c + this.off) : null, who: tidy(g.saved.who || ''), car: this.lock || g.opt.car, ok: this.ok ? 1 : 0, syn: this.host || this.best.length > 4 ? 1 : 0, ph: this.ph, fin: this.fin, quit: this.quit, ping: Math.round(this.rtt / 2), x: this.ph === 'lobby' ? null : this.pack(g.player, document.hidden) };
    if (this.host) Object.assign(m, { map: this.map, vs: this.roster, win: this.wins, go: this.go, echo: this.roster.map((id) => { const F = this.foes.get(id); return F?.t ? [F.t, Math.round(c - F.last)] : null; }) }); this.sent = c; this.room.presence(m).catch(() => {});
  }
  pack(c, idle) {
    if (c.ride && !idle) return [this.n, 0, c.lap, c.ride.w.s, r2(c.ride.d), 0, 0, 0, 0, 0, 0, r3(clamp(c.ride.t / c.ride.w.T)), 512, 0, 0, 0]; // in the lift or in the toilet: which one, and how far it has got
    const p = c.path, q = c.q, o = (this._o ||= {}), y = p.at(c.s, c.d, o).y, dl = wrapAngle(c.psi - Math.atan2(q.tz ?? 0, q.tx ?? 1)), f = (c.dr > 0 ? 1 : 0) | (c.dr < 0 ? 2 : 0) | (c.hook ? 4 : 0) | (c.air ? 8 : 0) | (c.input.brake > 0.1 ? 16 : 0) | (c.input.gas > 0.1 ? 32 : 0) | (c.rush > 0 ? 64 : 0) | (c.burnout > 0 ? 128 : 0) | (c.flat > 0 ? 256 : 0);
    return [this.n, p === pathB ? 1 : 0, c.lap, r2(c.s), r2(c.d), r2(clamp(c.y - y, -60, 60)), idle ? 0 : r2(c.v), c.air ? r2(c.vy - (o.ty || 0) * c.v) : 0, r3(dl), r3(c.beta), r3(c.om), r2(c.st), f, c.tier, r2(c.boosting), r2(c.jet)];
  }

  hear(change) {
    if (!this.room) return; const at = now(), here = new Map(); for (const p of change.peers) { if (p.sameTab) { this.me = p.peer; continue; } if (p.kind !== 'viewer') continue; here.set(p.peer, p); const t = p.presence?.t, r = this.seen.get(p.peer); if (!r) this.seen.set(p.peer, { t, at: 0 }); else if (r.t !== t) { r.t = t; r.at = at; } } // somebody who left can linger in the list: only a peer who keeps talking gets a seat
    this.host ? this.usher(here) : this.follow(here); for (const F of this.list) { const p = here.get(F.id), back = F.goneAt; if (!p) { if (!back) { F.goneAt = at; this.draw(); } continue; } F.goneAt = 0; this.take(F, p.presence); if (!this.room) return; if (back) this.draw(); }
  }
  foe(id, seat) { const F = { id, seat, who: '', car: 'fin', ok: false, syn: false, ph: 'lobby', quit: 0, ping: 0, t: 0, last: now(), goneAt: 0, got: null, weak: false, body: null }; this.foes.set(id, F); this.g.audio.tick(); this.note(''); return F; }
  usher(here) { // the host: a seat for everybody who comes in, as long as there is one
    for (const [id, p] of here) { if (this.foes.has(id) || p.presence?.ver !== VER || p.presence.h !== 0 || now() - (this.seen.get(id)?.at || -1e9) > 3000) continue; const i = this.roster.indexOf(null); if (i < 0) return; this.roster = swap(this.roster, i, id); this.wins = swap(this.wins, i + 1, 0); this.foe(id, i + 1); this.say(); this.draw(); }
  }
  follow(here) { // a guest: the seats are as the host says
    const m = here.get(this.hostId)?.presence, vs = m?.vs; if (m?.ver !== VER || !Array.isArray(vs) || vs.length !== SEATS - 1) return; const seat = this.me ? vs.indexOf(this.me) + 1 : 0; if (!seat) return; let news = seat !== this.seat; this.seat = seat;
    if (!this.foes.has(this.hostId)) { this.foe(this.hostId, 0); news = true; } vs.forEach((id, i) => { if (typeof id === 'string' && id !== this.me && id !== this.hostId) { const F = this.foes.get(id); if (!F) { this.foe(id, i + 1); news = true; } else F.seat = i + 1; } });
    for (const F of this.list) if (F.seat && !vs.includes(F.id)) { this.drop(F); news = true; } if (news) this.draw();
  }
  take(F, m) { // everything from outside is checked before it is used
    if (!m || !num(m.t) || m.t <= F.t) return; const at = now(), was = `${F.car}${F.ok}${F.ph}${F.who}`, boss = !this.host && F.id === this.hostId, R = this.race;
    Object.assign(F, { t: m.t, last: at, who: typeof m.who === 'string' ? tidy(m.who.slice(0, 60)) : '', car: Object.hasOwn(PERF, m.car) ? m.car : 'fin', ok: m.ok === 1, syn: m.syn === 1, ph: ['lobby', 'race', 'done'].includes(m.ph) ? m.ph : 'lobby', quit: num(m.quit) ? m.quit : 0, ping: num(m.ping) ? clamp(m.ping, 0, 2000) : 0 });
    if (boss) { const e = Array.isArray(m.echo) && m.echo[this.seat - 1]; if (Array.isArray(e) && num(e[0]) && num(e[1])) { const rtt = at - e[0] - e[1]; if (rtt >= 0 && rtt < 4000) { this.best.push({ rtt, off: m.t + rtt / 2 - at, at }); if (this.best.length > 90) this.best.shift(); const b = this.best.filter((q) => at - q.at < 12000).sort((a, c) => a.rtt - c.rtt)[0]; this.rtt = b.rtt; this.to = b.off; if (this.ph === 'lobby' || !this.synced) { this.off = b.off; this.synced = true; } } } } // the quickest round trip gives the truest clock
    const x = m.x; F.got = { u: m.u, at, x: num(m.u) && Array.isArray(x) && x.length === FIELDS && x.every(num) ? x : null };
    if (R?.ids.includes(F.id) && !R.fin.has(F.id)) { if (Array.isArray(m.fin) && m.fin[0] === R.n && num(m.fin[1]) && m.fin[1] > 0) { R.fin.set(F.id, m.fin[1]); R.out.delete(F.id); this.tally(); this.g.duelNews(); } else if (F.quit === R.n) this.away(F.id, '退出'); }
    if (boss) { if (Object.hasOwn(COURSES, m.map)) this.map = m.map; if (Array.isArray(m.win) && m.win.length === SEATS && m.win.every(num) && String(m.win) !== String(this.wins)) { this.wins = [...m.win]; this.g.duelNews(); } const go = m.go; if (Array.isArray(go) && num(go[0]) && num(go[1]) && Array.isArray(go[3]) && go[3].includes(this.seat) && go[0] > this.n && this.synced && this.ph !== 'race' && go[1] - this.off - at > -3000) { if (Object.hasOwn(COURSES, go[2])) this.map = go[2]; this.start(go[0], go[1] - this.off, go[3], go[4]); return; } }
    if (this.host) this.match(); if (was !== `${F.car}${F.ok}${F.ph}${F.who}` || this.shownMap !== this.map) this.draw();
  }
  match(force = false) { // the host calls the start once everybody is ready, or at once with those who are
    if (!this.host || !this.ok || this.ph === 'race') return; const on = this.list.filter((F) => this.ready(F)); if (!on.length || (!force && on.length < this.foes.size)) return;
    const n = this.n + 1, at = Math.round(now()) + LEAD, grid = [0, ...on.map((F) => F.seat)].map((q) => [Math.random(), q]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); const cars = grid.map((q) => (q ? this.list.find((F) => F.seat === q).car : this.lock || this.g.opt.car)); this.go = [n, at, this.map, grid, cars]; this.start(n, at, grid, cars);
  }
  ready(F) { return F.ok && F.syn && F.ph !== 'race' && this.live(F); }
  start(n, at, grid, cars) {
    grid.forEach((q, i) => { const F = q !== this.seat && this.list.find((o) => o.seat === q); if (F) F.suit = Array.isArray(cars) && Object.hasOwn(PERF, cars[i]) ? cars[i] : F.car; }); const crew = grid.map((q) => (q === this.seat ? null : this.list.find((F) => F.seat === q))).filter((F) => F !== undefined), ids = crew.map((F) => (F ? F.id : this.me)); Object.assign(this, { n, ph: 'race', ok: false, fin: null, quit: 0, race: { n, ids, seats: new Map(crew.map((F, i) => [ids[i], F ? F.seat : this.seat])), fin: new Map(), out: new Map(), over: false } });
    if (this.lock && this.lock !== this.g.opt.car) this.g.pickCar(this.lock); $('duel').close(); this.g.board.shelve(); this.g.duelBegin(this.map, crew, at); this.say();
  }
  watch() { // many times a second: has anybody gone quiet?
    if (!this.room) return; if (document.hidden) this.hear({ peers: this.room.peers() }); if (!this.room) return; this.post(); const t = now(), calm = this.ph === 'lobby';
    for (const F of this.list) { const q = t - F.last, hush = F.goneAt ? t - F.goneAt : 0; if (hush > (calm ? 3500 : 7000) || q > (calm ? 15000 : 10000)) { if (this.host || F.id === this.hostId) { this.lost(F); if (!this.room) return; continue; } this.away(F.id, '斷線'); } if (this.ph === 'race' && q > 1300 && !F.weak && this.race.ids.includes(F.id) && !this.race.out.has(F.id)) { F.weak = true; this.g.ui.pop(`${this.name(F)} 連線不穩`); } if (F.weak && q < 300) F.weak = false; }
    if (this.host) this.match(); if (calm && $('duel').open && t - (this.pinged || 0) > 900) { this.pinged = t; this.lines(); }
  }
  drop(F) { this.away(F.id, '斷線'); this.foes.delete(F.id); this.seen.delete(F.id); }
  lost(F) { // a driver is gone. The host keeps the room open for the next one; without the host there is no room
    if (this.host) { const who = this.name(F); this.drop(F); this.roster = swap(this.roster, F.seat - 1, null); this.wins = swap(this.wins, F.seat, 0); this.say(); if (this.ph === 'lobby') this.note(`${who} 離開了，房間還開著。`); this.draw(); this.g.duelNews(); return; }
    if (this.ph === 'lobby') { this.leave(); this.busy('', '房主離開了，房間已關閉。'); return; } this.shut = true; for (const q of this.list) this.drop(q); this.g.duelNews();
  }

  // -- the race ----------------------------------------------------------------
  finish(sec) { this.fin = [this.n, Math.max(1, Math.floor(sec * 1000 + 1e-4))]; this.ph = 'done'; this.race.fin.set(this.me, this.fin[1]); this.say(); this.tally(); }
  away(id, why) { const R = this.race; if (!R || !R.ids.includes(id) || R.fin.has(id) || R.out.has(id)) return; R.out.set(id, why); this.tally(); this.g.duelNews(); }
  tally() { // the race is decided when nobody is on the road any more, or only one driver is left at all
    const R = this.race; if (!R || R.over) return; const open = R.ids.filter((id) => !R.fin.has(id) && !R.out.has(id)); if (open.length > 1 || (open.length && R.fin.size)) return; R.over = true; const best = Math.min(...R.fin.values()); R.won = open.length ? open : R.ids.filter((id) => R.fin.get(id) === best); if (this.host) { this.wins = this.wins.map((w, i) => w + (R.won.some((id) => R.seats.get(id) === i && (!i || this.foes.has(id))) ? 1 : 0)); this.say(); }
  }
  retreat() { if (this.ph === 'race') { this.quit = this.n; this.away(this.me, '退出'); } this.ph = 'lobby'; this.ok = false; this.lock = ''; this.say(); this.g.menu(); this.open(); if (this.shut) { this.leave(); this.busy('', '房主離開了，房間已關閉。'); } }
  again() { this.ok = !this.ok; this.lock = this.ok ? this.g.opt.car : ''; this.say(); if (this.host) this.match(); this.g.duelNews(); }

  // Another driver's car, moved to where it must be `back` seconds before this very moment.
  move(c, dt, back = 0) {
    const m = c.foe.got, x = m?.x; if (this.to !== undefined && c === this.g.net.find((q) => !q.out)) this.off += clamp(this.to - this.off, -20 * dt, 20 * dt); c.stale = !x || x[0] !== this.n || now() - m.at > 700; if (!x || x[0] !== this.n) { c.v = 0; return; }
    if (x[12] & 512 && c.path === pathN) { const w = RIDES.find((q) => A(q.s - x[3]) < 1); if (!w) return; const u = clamp(x[11] + clamp((now() - back * 1000 + this.off - m.u) / 1000, 0, 0.6) / w.T); if (!c.ride) c.evs.push(w.kind); c.ride = { w, t: u * w.T, d: clamp(x[4], -6, 6) }; pose(c, w, u, c.ride.d); c.path.at(c.s, 0, c.q); c.lap = clamp(Math.round(x[2]), -1, 3); c.v = c.om = c.st = c.dr = c.hook = c.air = c.airT = c.boosting = c.jet = c.input.gas = c.input.brake = 0; c.sF = 0; c.temper(); return; }
    const rode = !!c.ride; if (rode) { c.ride = null; c.size = 1; c.gone = 0; c.sR = 0; }
    const open = c.path.open, path = open ? c.path : x[1] === 1 ? pathB : pathA, age = clamp((now() - back * 1000 + this.off - m.u) / 1000, 0, 0.45), v = clamp(x[6], -15, 160), dl = x[8], k = path.sample(path.k, x[3]);
    let s = clamp(x[3], 0, path.len) + (v * Math.cos(dl) * age) / Math.max(0.5, 1 - k * x[4]), lap = clamp(Math.round(x[2]), -1, 3); const hw = path.sample(path.hw, s) - 0.9, d = clamp(x[4] + v * Math.sin(dl) * age * 0.7, -hw, hw); if (!open && s >= path.len) { s -= path.len; lap++; }
    // glide towards it; only a real jump, such as a car put back on the road, is shown as one
    let e = s - (path === c.path ? path.wrap(c.s + c.v * dt) : s); if (!open) e = ((e + path.len * 1.5) % path.len) - path.len / 2; const far = A(e) > 30 || path !== c.path || rode, u = far ? 1 : 1 - Math.exp(-dt * 11); c.s = path.wrap(s - e * (1 - u)); c.d = lerp(c.d, d, far ? 1 : u); c.path = path; c.lap = lap; c.v = v;
    const o = path.at(c.s, c.d, this._p ||= {}), h = Math.max(-60, x[5] + x[7] * age - (x[12] & 8 ? 11 * age * age : 0)); c.up0 = far ? h : damp(c.up0 || 0, h, 18, dt); path.at(c.s, 0, c.q); c.x = o.x; c.z = o.z; c.y = o.y + c.up0; const ty = Math.atan2(c.q.tz, c.q.tx);
    c.rel = far || c.rel === undefined ? dl : c.rel + wrapAngle(dl - c.rel) * (1 - Math.exp(-dt * 14)); c.psi = ty + c.rel; c.beta = damp(c.beta, clamp(x[9], -1.5, 1.5), 14, dt); c.om = damp(c.om, x[10], 10, dt); c.st = damp(c.st, clamp(x[11], -1, 1), 14, dt); c.hw = hw + 0.9;
    const f = x[12] | 0, dr = f & 1 ? 1 : f & 2 ? -1 : 0, tier = clamp(Math.round(x[13]), 0, 3), b = clamp(x[14]); if (c.dr && !dr && c.tier > 0) c.evs.push('exit'); if (tier > c.tier) c.evs.push('tier'); if (!c.hook && f & 4) c.evs.push('hook'); if (c.boosting < 0.1 && b >= 0.1) c.evs.push('boost'); if (!c.rush && f & 64) { c.rushQ = 1; c.evs.push('launch'); }
    c.dr = dr; if (dr || !tier) c.tier = tier; c.drT = dr ? c.drT + dt : 0; c.hook = f & 4 ? 1 : 0; c.rush = f & 64 ? 0.5 : 0; c.burnout = f & 128 ? 0.5 : 0; c.flat = f & 256 ? 0.3 : 0; c.boosting = b; c.surge = Math.max(0, (c.surge || 0) - dt * 0.75); c.jet = Math.max(clamp(x[15]), Math.min(1, c.surge * 1.6)); c.input.brake = f & 16 ? 1 : 0; c.input.gas = f & 32 ? 1 : 0;
    const air = f & 8 ? 1 : 0; if (c.air && !air && c.airT > 0.3) { c.landed = 0.6; c.hv -= 1.6; c.evs.push('land'); } c.air = air; c.airT = air ? c.airT + dt : 0; c.landed = Math.max(0, c.landed - dt * 2.4); c.vy = o.ty * v + (air ? x[7] : 0); c.sF = damp(c.sF, air ? clamp(c.vy / Math.max(20, v), -0.4, 0.35) : c.q.ty, 16, dt); c.sR = damp(c.sR, c.q.ry, 12, dt);
    c.temper(); { const q = clamp(A(v) / (c.P.top + 8)), G = [0, 0.13, 0.25, 0.39, 0.55, 0.74, 1.15]; let n = 1; while (n < 6 && q > G[n]) n++; c.gear = n; c.rpm = damp(c.rpm, clamp(0.34 + 0.66 * ((q - G[n - 1] * 0.62) / (G[n] - G[n - 1] * 0.62)), 0.13, 1.06), 16, dt); }
  }
  crew(foes) { // a car for each of the others, in the colours everybody knows from the menu; the number on it is that of the seat
    const g = this.g, used = {}, park = (this.park ||= {}); return foes.map((F) => { const id = F.suit, k = (used[id] = (used[id] ?? -1) + 1), row = (park[id] ||= []); if (!row[k]) { const b = new CarBody(id); b.group.matrixAutoUpdate = false; b.group.visible = false; g.scene.add(b.group); row[k] = new Car(id, b, { bridge: g.bridge }, {}); } const c = (F.body = row[k]), { paint, accent } = spec(id); c.body.wear(paint, accent, String(F.seat + 1)); return Object.assign(c, { net: true, foe: F, name: this.name(F), color: paint, up0: 0, rel: undefined, stale: true }); });
  }

  // -- the panel ---------------------------------------------------------------
  bind() {
    const d = $('duel'), g = this.g; if (WEB) $('duelHow').textContent = `不用登入，最多 ${SEATS} 人。一個人按「開房間」，其他人輸入房號。`; $('duelRank').textContent = WEB ? '成績會列入紀錄和全服排行榜。外海沒有全服榜，只列入自己的紀錄。' : '成績會列入你的紀錄。'; $('openDuel').onclick = () => { g.sound(); g.audio.tick(); this.open(); }; $('duelNew').onclick = () => { g.audio.pick(); this.create(); }; $('duelForm').onsubmit = (e) => { e.preventDefault(); g.audio.pick(); this.join($('duelCode').value.trim()); }; $('duelClose').onclick = () => d.close();
    $('duelOut').onclick = () => { this.leave(); d.close(); }; $('duelOk').onclick = () => { g.audio.pick(); this.ok = !this.ok; this.lock = this.ok ? g.opt.car : ''; this.note(''); this.say(); this.match(); if (this.ph === 'lobby') this.draw(); }; $('duelForce').onclick = () => { g.audio.pick(); this.match(true); };
    d.addEventListener('cancel', (e) => { if (this.on) e.preventDefault(); }); d.addEventListener('close', () => { if (this.wip && !this.on) { this.job = null; this.busy(''); } /* closed while still trying: called off */ if (g.state !== 'menu') return; $('go').focus({ preventScroll: true }); g.board.arrive(); }); $('duelCode').oninput = (e) => { e.target.value = e.target.value.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/\D/g, '').slice(0, 4); };
    const box = $('duelCars'); for (const id of Object.keys(PERF)) { const l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span'), c = document.createElement('i'); i.type = 'radio'; i.name = 'duelCar'; i.value = id; c.style.setProperty('--c', spec(id).paint); s.append(spec(id).name, c); l.append(i, s); box.append(l); i.onchange = () => { g.audio.pick(); g.pickCar(id); document.querySelectorAll('input[name=car]').forEach((q) => (q.checked = q.value === id)); this.ok = false; this.lock = ''; this.say(); this.draw(); }; }
    document.querySelectorAll('input[name=duelMap]').forEach((i) => (i.onchange = () => { g.audio.tick(); this.map = i.value; this.ok = false; this.lock = ''; this.say(); this.draw(); }));
    addEventListener('pagehide', () => { if (this.room) this.room.leave().catch(() => {}); });
  }
  open() { const d = $('duel'); this.draw(); if (!d.open) d.showModal(); if (!this.on) { this.busy(''); this.near(); $('duelCode').focus({ preventScroll: true }); } else $('duelOk').focus({ preventScroll: true }); }
  busy(t, bad = '') { this.wip = !!t; const e = $('duelMsg'); e.textContent = t || bad; e.classList.toggle('bad', !!bad); $('duelNew').disabled = $('duelJoin').disabled = !!t; this.draw(); }
  note(t) { $('duelNote').textContent = t; }
  draw() {
    const on = this.on, g = this.g; if (g.net && g.state === 'results') g.duelNews(); this.shownMap = this.map; $('duelGate').hidden = on; $('duelRoom').hidden = !on; $('duelClose').hidden = on; if (!on) return; $('duelNo').textContent = this.code; document.querySelectorAll('input[name=duelCar]').forEach((i) => { i.checked = i.value === g.opt.car; }); document.querySelectorAll('input[name=duelMap]').forEach((i) => { i.checked = i.value === this.map; i.disabled = !this.host; });
    $('duelMapHead').textContent = this.host ? '地圖' : '地圖（由房主選）'; const b = $('duelOk'); b.textContent = this.ok ? '取消準備' : '準備'; b.classList.toggle('main', !this.ok); b.disabled = !this.foes.size; this.lines();
  }
  lines() {
    if (!this.on) return; const g = this.g, L = this.list, put = (e, t) => { if (e.textContent !== t) e.textContent = t; }, all = [{ seat: this.seat, me: true }, ...L].sort((a, b) => a.seat - b.seat), state = (F) => (!this.live(F) ? ['連線中斷'] : F.ph === 'race' ? ['比賽中'] : F.ok ? ['已準備', 1] : F.ph === 'done' ? ['在成績畫面'] : ['選車中']);
    [...$('duelList').children].forEach((li, i) => { const q = all[i]; li.hidden = !q; if (!q) return; const [t, good] = q.me ? (this.ok ? ['已準備', 1] : ['選車中']) : state(q), won = this.wins[q.seat]; li.style.setProperty('--c', spec(q.me ? g.opt.car : q.car).paint); li.classList.toggle('good', !!good); put(li.children[1], q.me ? '你' : this.name(q)); put(li.children[2], spec(q.me ? g.opt.car : q.car).name); put(li.children[3], won ? `${won} 勝` : ''); put(li.children[4], t); });
    const n = L.length, ok = L.filter((F) => this.ready(F)).length, ms = Math.max(1, this.host ? Math.max(0, ...L.map((F) => F.ping)) : Math.round(this.rtt / 2)), busy = L.some((F) => F.ph === 'race'); $('duelForce').hidden = !(this.host && this.ok && ok && ok < n);
    put($('duelTip'), !n ? (this.host ? `請朋友打開同一個遊戲，按「連線對決」輸入這個房號，最多 ${SEATS} 人。${this.reach()}` : '正在和房主連線…') : `${n + 1} 人在房間裡${n + 1 < SEATS ? `，還能再加 ${SEATS - 1 - n} 人` : '，滿了'}。${busy ? '等這場比完，' : ''}所有人都按「準備」就會開始倒數。延遲約 ${ms} 毫秒。`);
  }
  // The words on the results page.
  verdict() {
    const R = this.race, mine = R.fin.get(this.me), T = [...R.fin.values()].sort((a, b) => a - b), open = R.ids.filter((id) => !R.fin.has(id) && !R.out.has(id)), two = R.ids.length === 2, place = 1 + T.filter((t) => t < mine).length, won = R.won?.includes(this.me), tie = won && R.won.length > 1, gap = !mine || T.length < 2 ? 0 : (place === 1 ? T[1] - mine : mine - T[0]) / 1000, L = this.list, away = [...R.out.values()][0];
    const cups = [[0, '你', this.wins[this.seat]], ...L.map((F) => [1, this.name(F), this.wins[F.seat]])].filter((q) => (two && L.length) || q[2]), score = !cups.length ? '' : `${two ? '比數' : '勝場'}：${cups.map((q) => `${q[1]} ${q[2]}`).join('，')}。`;
    const head = !R.over ? (two ? '你先衝線' : `目前第 ${place} 名`) : tie ? '平手' : two ? (won ? '你贏了' : '你輸了') : place === 1 ? '冠軍' : `第 ${place} 名`, note = !R.over ? `還有 ${open.length} 人在路上，成績出來才算數。` : `${two && away ? `對手${away}了。` : tie ? '時間一模一樣。' : gap ? (place === 1 ? `比${two ? '對手' : '第二名'}快 ${gap.toFixed(3)} 秒。` : `比${two ? '對手' : '第一名'}慢 ${gap.toFixed(3)} 秒。`) : ''}${score}`;
    const ok = L.filter((F) => F.ok), no = L.filter((F) => !F.ok), names = (q) => q.map((F) => this.name(F)).join('、'), wish = this.shut ? '房主離開了，房間已關閉。' : !L.length ? '其他人都離開房間了。' : this.ok ? (no.length ? `等待 ${names(no)} 按「再戰一場」…` : '馬上開始。') : ok.length ? `${names(ok)} 想再戰一場！` : ''; return { head, note, wish, can: !this.shut && L.length > 0, ok: this.ok };
  }
}

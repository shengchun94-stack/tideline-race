// Two laptops, one race. A four-digit room carries each driver's state about thirty times a second; nothing is stored.
// Every page drives only its own car. The other car is drawn where it should be by now: its last known place on the road, carried forward by the age of the message.
import { pathA, pathB } from './track.js';
import { Car, PERF } from './vehicle.js';
import { spec } from './cars.js';
import { clamp, damp, lerp, wrapAngle, fmtTime, WEB } from './util.js';

const $ = (id) => document.getElementById(id), VER = 1, LEAD = 5600, FIELDS = 16, A = Math.abs;
export const COURSES = { normal: '潮港環線', pass: '霧鳴嶺', drill: '白鹽灘' };
const now = () => performance.now(), num = (v) => typeof v === 'number' && Number.isFinite(v), r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
const FATAL = { not_granted: '這個 Claude 帳號連不上房間。最穩的方法是兩台筆電登入同一個帳號。不同帳號要由遊戲擁有者在「分享」用電子郵件邀請，並把「知道連結的任何人」改成只限受邀的人，再重新整理頁面。', not_permitted: '這個 Claude 帳號不能使用房間。請改用同一個帳號登入兩台筆電。', limit_reached: '目前房間太多，請稍後再試。',
  no_room: '找不到這個房號。請確認號碼，並請對方停在房間畫面。', blocked: '找到房間了，但兩台電腦的網路連不起來。請換一個網路再試，例如手機熱點。', service: '連不到配對服務。請檢查網路，過一會兒再試。', broken: '連線元件沒有載入，請重新整理頁面。換一個瀏覽器也可以試試，例如 Chrome 或 Edge。' };

const QUIET = '找到房間了，但房主沒有回應。請房主把遊戲畫面切到最前面，再試一次。';

export class Duel {
  constructor(game) {
    this.g = game; this.clear(); this.bind();
  }
  clear() { Object.assign(this, { room: null, code: '', host: false, foe: null, foeId: '', me: '', ok: false, lock: '', map: 'normal', n: 0, ph: 'lobby', got: null, off: 0, best: [], rtt: 0, last: 0, sent: 0, goneAt: 0, wins: [0, 0], settled: 0, fin: null, foeFin: null, quit: 0, ending: null, weak: false, born: 0, go: null, to: undefined, synced: false, seen: new Map() }); }
  get on() { return !!this.room; }
  get live() { return !!this.foe && !this.goneAt && now() - this.last < 4000; }

  // -- the room ----------------------------------------------------------------
  async link() { // the connection to whoever else has the game open
    if (this.api) return this.api; if (WEB) return (this.api = (await import('./direct.js')).api); for (let i = 0; i < 10 && !window.claude?.use; i++) await wait(300);
    const api = window.claude?.use ? await Promise.race([window.claude.use('room'), wait(15000).then(() => null)]) : null; if (!api) throw Object.assign(new Error('no room'), { code: 'not_granted' });
    for (let i = 0; i < 40 && !api.connected(); i++) await wait(150); this.api = api; return api;
  }
  async create() {
    this.busy('正在開房間…'); try {
      const api = await this.link(); for (let i = 0; i < 5; i++) { const code = String(1000 + Math.floor(Math.random() * 9000)); if (api.host) { const room = await api.host(code).catch((e) => { if (e.code !== 'taken') throw e; }); if (!room) continue; this.enter(room, code, true); return; } const room = await api.join(`tl-${code}`); await wait(700); if (room.peers().some((p) => !p.sameTab && p.kind === 'viewer')) { await room.leave(); continue; } this.enter(room, code, true); return; }
      this.busy('', '開不了房間，請再試一次。');
    } catch (e) { this.fault(e); }
  }
  async join(code) {
    if (!/^\d{4}$/.test(code)) { this.busy('', '房號是 4 個數字。'); return; } this.busy('正在加入…'); try {
      const api = await this.link(), room = await api.join(api.host ? code : `tl-${code}`); let host = null; for (let i = 0; i < 75 && !host; i++) { await wait(200); if (i === 25) this.busy('還在找房主…'); if (i >= 25) { const open = this.codes(); if (open.length && !open.includes(code) && room.peers().length < 2) break; } host = room.peers().find((p) => !p.sameTab && p.presence?.h === 1); }
      if (!host) { const bad = this.why(code, room); await room.leave(); this.busy('', bad); return; } if (host.presence.ver !== VER) { await room.leave(); this.busy('', '兩台的遊戲版本不同。請兩邊都重新整理頁面。'); return; }
      this.enter(room, code, false); let full = 0; for (let i = 0; i < 75 && this.room === room && !this.foe && full < 20; i++) { await wait(200); const vs = room.peers().find((p) => p.peer === host.peer)?.presence?.vs; full = vs && this.me && vs !== this.me ? full + 1 : 0; } if (this.room === room && !this.foe) { this.leave(); this.busy('', full ? '這個房間已經滿了。' : QUIET); }
    } catch (e) { this.fault(e); }
  }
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
  post() { const rm = this.host && !this.foeId ? this.code : null; if (this.api && rm !== (this.told || null)) { this.told = rm; this.api.presence?.({ rm })?.catch?.(() => {}); } } // an open seat is shown to the others
  fault(e) { const c = e?.code; if (this.room) this.leave(); if (c && c !== 'upstream_error') this.api = null; this.busy('', FATAL[c] || (c === 'revoked' || c === 'capability_disabled' || c === 'capability_removed' ? '房間功能目前不能用。請重新整理頁面再試。' : '連線沒有成功，請再試一次。')); }
  enter(room, code, host) {
    this.clear(); Object.assign(this, { room, code, host, born: now() }); if (host) this.map = COURSES[this.g.opt.diff] ? this.g.opt.diff : 'normal'; this.busy(''); this.note('');
    const lost = (e) => { if (this.room !== room) return; const racing = this.ph !== 'lobby'; this.room = null; if (racing) this.g.menu(); this.clear(); this.open(); this.fault(e || {}); };
    this.stop = [room.onPeers((c) => this.hear(c), lost)]; clearInterval(this.beat); this.beat = setInterval(() => { if (now() - this.sent > (this.ph === 'lobby' ? 140 : 28)) this.say(); this.watch(); }, 32); this.say(); this.draw();
  }
  leave() { // out of the room for good
    const room = this.room; clearInterval(this.beat); (this.stop || []).forEach((f) => f()); this.stop = []; this.clear(); if (room) room.leave().catch(() => {}); this.post(); this.draw();
  }

  // What this page tells the other one: always the whole truth of the moment, never a change to it.
  say(extra) {
    if (!this.room) return; const t = Math.round(now()), g = this.g, F = this.got, idle = document.hidden, m = { ver: VER, h: this.host ? 1 : 0, t, car: this.lock || g.opt.car, ok: this.ok ? 1 : 0, ph: this.ph, fin: this.fin, quit: this.quit, echo: F ? [F.t, Math.round(t - F.at)] : null, x: this.ph === 'lobby' ? null : this.pack(g.player, idle), ...extra };
    if (this.host) Object.assign(m, { map: this.map, vs: this.foeId || null, go: this.go || null }); this.sent = now(); this.room.presence(m).catch(() => {});
  }
  pack(c, idle) {
    const p = c.path, q = c.q, o = (this._o ||= {}), y = p.at(c.s, c.d, o).y, dl = wrapAngle(c.psi - Math.atan2(q.tz ?? 0, q.tx ?? 1)), f = (c.dr > 0 ? 1 : 0) | (c.dr < 0 ? 2 : 0) | (c.hook ? 4 : 0) | (c.air ? 8 : 0) | (c.input.brake > 0.1 ? 16 : 0) | (c.input.gas > 0.1 ? 32 : 0) | (c.rush > 0 ? 64 : 0) | (c.burnout > 0 ? 128 : 0);
    return [this.n, p === pathB ? 1 : 0, c.lap, r2(c.s), r2(c.d), r2(clamp(c.y - y, -60, 60)), idle ? 0 : r2(c.v), c.air ? r2(c.vy - (o.ty || 0) * c.v) : 0, r3(dl), r3(c.beta), r3(c.om), r2(c.st), f, c.tier, r2(c.boosting), r2(c.jet)];
  }

  hear(change) {
    if (!this.room) return; const all = change.peers, mine = all.find((p) => p.sameTab); if (mine) this.me = mine.peer;
    if (!this.foeId) for (const p of all) { const t = p.presence?.t, r = this.seen.get(p.peer); if (!r) this.seen.set(p.peer, { t, at: 0 }); else if (r.t !== t) { r.t = t; r.at = now(); } } // somebody who left can linger in the list: only a peer who keeps talking is taken as the other driver
    const fresh = (p) => now() - (this.seen.get(p.peer)?.at || -1e9) < 3000;
    let q = this.foeId && all.find((p) => p.peer === this.foeId);
    if (!this.foeId) { q = all.find((p) => !p.sameTab && p.kind === 'viewer' && p.presence?.ver === VER && fresh(p) && (this.host ? p.presence.h === 0 : p.presence.h === 1 && this.me && p.presence.vs === this.me)); if (q) { this.foeId = q.peer; this.best = []; this.wins = [0, 0]; this.g.audio.tick(); this.note(''); if (this.host) this.say(); } }
    if (this.foeId && !q) { if (!this.goneAt) { this.goneAt = now(); this.draw(); } return; } if (!q) return; const back = this.goneAt; this.goneAt = 0; this.take(q.presence); if (back) this.draw();
  }
  take(m) { // everything from outside is checked before it is used
    if (!m || !num(m.t) || (this.foe && m.t <= this.foe.t)) return; const at = now(), was = this.foe;
    this.foe = { t: m.t, car: Object.hasOwn(PERF, m.car) ? m.car : 'fin', ok: m.ok === 1, ph: ['lobby', 'race', 'done'].includes(m.ph) ? m.ph : 'lobby', quit: num(m.quit) ? m.quit : 0 }; this.last = at;
    if (Array.isArray(m.echo) && num(m.echo[0]) && num(m.echo[1])) { const rtt = at - m.echo[0] - m.echo[1]; if (rtt >= 0 && rtt < 4000) { this.best.push({ rtt, off: m.t + rtt / 2 - at, at }); if (this.best.length > 90) this.best.shift(); const b = this.best.filter((q) => at - q.at < 12000).sort((a, c) => a.rtt - c.rtt)[0]; if (b) { this.rtt = b.rtt; this.to = b.off; if (this.ph === 'lobby' || !this.synced) { this.off = b.off; this.synced = true; } } } } // the quickest round trip gives the truest clock
    const x = m.x; if (Array.isArray(x) && x.length === FIELDS && x.every(num)) this.got = { t: m.t, at, x }; else this.got = { t: m.t, at, x: null };
    if (Array.isArray(m.fin) && m.fin[0] === this.n && num(m.fin[1]) && m.fin[1] > 0 && this.n && !this.foeFin) { this.foeFin = m.fin[1]; this.g.duelNews(); }
    if (this.n && this.foe.quit === this.n && this.ph !== 'lobby') this.settle(0);
    if (!this.host) { if (Object.hasOwn(COURSES, m.map)) this.map = m.map; const go = m.go; if (Array.isArray(go) && num(go[0]) && num(go[1]) && go[0] > this.n && this.synced && this.ph !== 'race' && go[1] - this.off - at > -3000) { if (Object.hasOwn(COURSES, go[2])) this.map = go[2]; this.start(go[0], go[1] - this.off); return; } }
    if (this.host) this.match(); if (!was || was.car !== this.foe.car || was.ok !== this.foe.ok || was.ph !== this.foe.ph || this.shownMap !== this.map) this.draw();
  }
  match() { // the host calls the start once both are ready
    if (!this.host || !this.live || !this.ok || !this.foe.ok || this.ph === 'race' || this.foe.ph === 'race' || !this.synced || this.best.length < 5) return; const n = Math.max(this.n, 0) + 1, at = Math.round(now()) + LEAD; this.go = [n, at, this.map]; this.start(n, at);
  }
  start(n, at) { Object.assign(this, { n, ph: 'race', ok: false, fin: null, foeFin: null, quit: 0, ending: null, weak: false }); this.slow = 0; if (this.lock && this.lock !== this.g.opt.car) this.g.pickCar(this.lock); $('duel').close(); this.g.duelBegin(this.map, this.foe?.car || 'fin', this.host ? 0 : 1, at); this.say(); }
  watch() { // twenty times a second: has the other side gone quiet?
    if (!this.room) return; if (document.hidden) this.hear({ peers: this.room.peers() }); if (!this.room) return; this.post(); const t = now(), q = this.last ? t - this.last : 0, hush = this.goneAt ? t - this.goneAt : 0; if (this.foeId && (hush > (this.ph === 'lobby' ? 3500 : 7000) || q > (this.ph === 'lobby' ? 15000 : 10000))) { this.lost(); return; }
    if (this.host) this.match(); if (this.ph === 'race' && this.foe && q > 1300 && !this.weak) { this.weak = true; this.g.ui.pop('對手連線不穩'); } if (this.weak && q < 300) this.weak = false; if (this.ph === 'lobby' && $('duel').open && t - (this.pinged || 0) > 900) { this.pinged = t; this.lines(); }
  }
  lost() { // the other driver is gone; the host keeps the room open for the next one
    const racing = this.ph !== 'lobby' && this.n; if (racing) this.settle(0, '斷線'); Object.assign(this, { foe: null, foeId: '', goneAt: 0, last: 0, got: null, best: [], synced: false, rtt: 0, seen: new Map() }); if (this.host) { this.say(); if (!racing) this.note('對手離開了，房間還開著。'); this.draw(); if (racing) this.g.duelNews(); return; }
    if (racing) { this.g.duelNews(); return; } this.leave(); this.busy('', '房主離開了，房間已關閉。');
  }

  // -- the race ----------------------------------------------------------------
  finish(sec) { this.fin = [this.n, Math.max(1, Math.floor(sec * 1000 + 1e-4))]; this.ph = 'done'; this.say(); this.judge(); }
  judge() { if (!this.fin || !this.foeFin || this.ending) return; const a = this.fin[1], b = this.foeFin; this.end(a < b ? 0 : a > b ? 1 : -1); }
  settle(who, why = '退出') { if (this.ending || !this.n) return; if (this.fin && this.foeFin) { this.judge(); return; } this.end(who, why); this.g.duelNews(); }
  end(who, why = '') { if (this.settled >= this.n) return; this.settled = this.n; if (who >= 0) this.wins[who]++; this.ending = { who, why }; } // who: 0 me, 1 the other, -1 neither
  retreat() { if (this.ph === 'race') { this.quit = this.n; this.end(1); } this.ph = 'lobby'; this.ok = false; this.lock = ''; this.fin = null; this.say(); this.g.menu(); this.open(); if (!this.host && !this.foe) { this.leave(); this.busy('', '房主離開了，房間已關閉。'); } }
  again() { this.ok = !this.ok; this.lock = this.ok ? this.g.opt.car : ''; this.say(); if (this.host) this.match(); this.g.duelNews(); }

  // The other car, moved to where it must be `back` seconds before this very moment.
  move(c, dt, back = 0) {
    const m = this.got, x = m?.x; if (this.to !== undefined && this.synced) this.off += clamp(this.to - this.off, -20 * dt, 20 * dt); c.stale = !x || x[0] !== this.n || now() - m.at > 700; if (!x || x[0] !== this.n) { c.v = 0; return; }
    const open = c.path.open, path = open ? c.path : x[1] === 1 ? pathB : pathA, age = clamp((now() - back * 1000 + this.off - m.t) / 1000, 0, 0.45), v = clamp(x[6], -15, 160), dl = x[8], k = path.sample(path.k, x[3]);
    let s = clamp(x[3], 0, path.len) + (v * Math.cos(dl) * age) / Math.max(0.5, 1 - k * x[4]), lap = clamp(Math.round(x[2]), -1, 3); const hw = path.sample(path.hw, s) - 0.9, d = clamp(x[4] + v * Math.sin(dl) * age * 0.7, -hw, hw); if (!open && s >= path.len) { s -= path.len; lap++; }
    // glide towards it; only a real jump, such as a car put back on the road, is shown as one
    let e = s - (path === c.path ? path.wrap(c.s + c.v * dt) : s); if (!open) e = ((e + path.len * 1.5) % path.len) - path.len / 2; const far = A(e) > 30 || path !== c.path, u = far ? 1 : 1 - Math.exp(-dt * 11); c.s = path.wrap(s - e * (1 - u)); c.d = lerp(c.d, d, far ? 1 : u); c.path = path; c.lap = lap; c.v = v;
    const o = path.at(c.s, c.d, this._p ||= {}), h = Math.max(-60, x[5] + x[7] * age - (x[12] & 8 ? 11 * age * age : 0)); c.up0 = far ? h : damp(c.up0 || 0, h, 18, dt); path.at(c.s, 0, c.q); c.x = o.x; c.z = o.z; c.y = o.y + c.up0; const ty = Math.atan2(c.q.tz, c.q.tx);
    c.rel = far || c.rel === undefined ? dl : c.rel + wrapAngle(dl - c.rel) * (1 - Math.exp(-dt * 14)); c.psi = ty + c.rel; c.beta = damp(c.beta, clamp(x[9], -1.2, 1.2), 14, dt); c.om = damp(c.om, x[10], 10, dt); c.st = damp(c.st, clamp(x[11], -1, 1), 14, dt); c.hw = hw + 0.9;
    const f = x[12] | 0, dr = f & 1 ? 1 : f & 2 ? -1 : 0, tier = clamp(Math.round(x[13]), 0, 3), b = clamp(x[14]); if (c.dr && !dr && c.tier > 0) c.evs.push('exit'); if (tier > c.tier) c.evs.push('tier'); if (!c.hook && f & 4) c.evs.push('hook'); if (c.boosting < 0.1 && b >= 0.1) c.evs.push('boost'); if (!c.rush && f & 64) { c.rushQ = 1; c.evs.push('launch'); }
    c.dr = dr; if (dr || !tier) c.tier = tier; c.drT = dr ? c.drT + dt : 0; c.hook = f & 4 ? 1 : 0; c.rush = f & 64 ? 0.5 : 0; c.burnout = f & 128 ? 0.5 : 0; c.boosting = b; c.surge = Math.max(0, (c.surge || 0) - dt * 0.75); c.jet = Math.max(clamp(x[15]), Math.min(1, c.surge * 1.6)); c.input.brake = f & 16 ? 1 : 0; c.input.gas = f & 32 ? 1 : 0;
    const air = f & 8 ? 1 : 0; if (c.air && !air && c.airT > 0.3) { c.landed = 0.6; c.hv -= 1.6; c.evs.push('land'); } c.air = air; c.airT = air ? c.airT + dt : 0; c.landed = Math.max(0, c.landed - dt * 2.4); c.vy = o.ty * v + (air ? x[7] : 0); c.sF = damp(c.sF, air ? clamp(c.vy / Math.max(20, v), -0.4, 0.35) : c.q.ty, 16, dt); c.sR = damp(c.sR, c.q.ry, 12, dt);
    c.temper(); { const q = clamp(A(v) / (c.P.top + 8)), G = [0, 0.13, 0.25, 0.39, 0.55, 0.74, 1.15]; let n = 1; while (n < 6 && q > G[n]) n++; c.gear = n; c.rpm = damp(c.rpm, clamp(0.34 + 0.66 * ((q - G[n - 1] * 0.62) / (G[n] - G[n - 1] * 0.62)), 0.13, 1.06), 16, dt); }
  }
  body(id) { // the other car always wears another paint than yours, even when both chose the same one
    const g = this.g, from = g.pack.find((c) => c.id === id), c = (this.cars ||= {})[id] || (this.cars[id] = new Car(id, from.body, { bridge: g.bridge }, { name: '對手', color: '#ffd36b' })); c.net = true; c.up0 = 0; c.rel = undefined; return c;
  }

  // -- the panel ---------------------------------------------------------------
  bind() {
    const d = $('duel'), g = this.g; if (WEB) $('duelHow').textContent = '不用登入。一台按「開房間」，另一台輸入房號。'; $('openDuel').onclick = () => { g.sound(); g.audio.tick(); this.open(); }; $('duelNew').onclick = () => { g.audio.pick(); this.create(); }; $('duelForm').onsubmit = (e) => { e.preventDefault(); g.audio.pick(); this.join($('duelCode').value.trim()); }; $('duelClose').onclick = () => d.close();
    $('duelOut').onclick = () => { this.leave(); d.close(); }; $('duelOk').onclick = () => { g.audio.pick(); this.ok = !this.ok; this.lock = this.ok ? g.opt.car : ''; this.note(''); this.say(); this.match(); if (this.ph === 'lobby') this.draw(); };
    d.addEventListener('cancel', (e) => { if (this.on || this.wip) e.preventDefault(); }); d.addEventListener('close', () => { if (g.state === 'menu') $('go').focus({ preventScroll: true }); }); $('duelCode').oninput = (e) => { e.target.value = e.target.value.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/\D/g, '').slice(0, 4); };
    const box = $('duelCars'); for (const id of Object.keys(PERF)) { const l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span'), c = document.createElement('i'); i.type = 'radio'; i.name = 'duelCar'; i.value = id; c.style.setProperty('--c', spec(id).paint); s.append(spec(id).name, c); l.append(i, s); box.append(l); i.onchange = () => { g.audio.pick(); g.pickCar(id); document.querySelectorAll('input[name=car]').forEach((q) => (q.checked = q.value === id)); this.ok = false; this.lock = ''; this.say(); this.draw(); }; }
    document.querySelectorAll('input[name=duelMap]').forEach((i) => (i.onchange = () => { g.audio.tick(); this.map = i.value; this.ok = false; this.lock = ''; this.say(); this.draw(); }));
    addEventListener('pagehide', () => { if (this.room) this.room.leave().catch(() => {}); });
  }
  open() { const d = $('duel'); this.draw(); if (!d.open) d.showModal(); if (!this.on) { this.busy(''); this.near(); $('duelCode').focus({ preventScroll: true }); } else $('duelOk').focus({ preventScroll: true }); }
  busy(t, bad = '') { this.wip = !!t; const e = $('duelMsg'); e.textContent = t || bad; e.classList.toggle('bad', !!bad); $('duelNew').disabled = $('duelJoin').disabled = !!t; this.draw(); }
  note(t) { $('duelNote').textContent = t; }
  draw() {
    const on = this.on, g = this.g; if (g.net && g.state === 'results') g.duelNews(); this.shownMap = this.map; $('duelGate').hidden = on; $('duelRoom').hidden = !on; $('duelClose').hidden = on; if (!on) return; $('duelNo').textContent = this.code; document.querySelectorAll('input[name=duelCar]').forEach((i) => { i.checked = i.value === g.opt.car; }); document.querySelectorAll('input[name=duelMap]').forEach((i) => { i.checked = i.value === this.map; i.disabled = !this.host; });
    $('duelMapHead').textContent = this.host ? '地圖' : '地圖（由房主選）'; const b = $('duelOk'); b.textContent = this.ok ? '取消準備' : '準備'; b.classList.toggle('main', !this.ok); b.disabled = !this.foe; this.lines();
  }
  lines() {
    if (!this.on) return; const f = this.foe, row = (id, name, car, state, good) => { const e = $(id); e.children[0].textContent = name; e.children[1].textContent = car; e.children[2].textContent = state; e.classList.toggle('good', !!good); }, g = this.g;
    row('duelMe', '你', spec(g.opt.car).name, this.ok ? '已準備' : '選車中', this.ok); row('duelFoe', '對手', f ? spec(f.car).name : '', !f ? '等待加入' : !this.live ? '連線中斷' : f.ph !== 'lobby' && !f.ok ? '還在比賽畫面' : f.ok ? '已準備' : '選車中', f?.ok);
    $('duelTip').textContent = !f ? (this.host ? `請對方打開同一個遊戲，按「連線對決」輸入這個房號。${this.reach()}` : '正在和房主連線…') : `連線延遲約 ${Math.max(1, Math.round(this.rtt / 2))} 毫秒。${this.wins[0] + this.wins[1] ? `目前比數：你 ${this.wins[0]}，對手 ${this.wins[1]}。` : '兩邊都準備好就會開始倒數。'}`;
  }
  // The words on the results page.
  verdict() {
    const E = this.ending, mine = this.fin?.[1], f = this.foe, gap = mine && this.foeFin ? A(mine - this.foeFin) / 1000 : 0, score = `比數：你 ${this.wins[0]}，對手 ${this.wins[1]}。`;
    const head = !E ? '你先衝線' : E.who === 0 ? '你贏了' : E.who === 1 ? '你輸了' : '平手', note = !E ? '對手還在路上，成績出來才算數。' : E.why ? `對手${E.why}了。${score}` : E.who < 0 ? `兩邊的時間一模一樣。${score}` : `${E.who === 0 ? '快了' : '慢了'} ${gap.toFixed(3)} 秒。${score}`;
    const wish = !f ? '對手已經離開房間。' : !this.live ? '對手連線中斷，正在等對方回來…' : !E ? '' : this.ok && f.ok ? '馬上開始。' : this.ok ? '等待對手按「再戰一場」…' : f.ok ? '對手想再戰一場！' : f.ph === 'lobby' ? '對手回到房間了。' : ''; return { head, note, wish, can: this.live && !!E, ok: this.ok, time: (ms) => fmtTime(ms / 1000) };
  }
}

// Rooms without an account, for the public site: the two browsers talk straight to each other. A free public matchmaking service only introduces them; nothing of the race passes through it.
// The calls are the same as those of the platform's rooms, so duel.js does not care which kind it holds.
// Every guest is connected to the host only. The host passes on what the guests say, so that everybody sees everybody.
// Two kinds of news: what changes all the time (QUICK) goes by a channel that drops late messages, everything else by one that never loses any.
const PRE = 'tideline-duel-1-', FAST = 77, MOST = 8, QUICK = ['t', 'u', 'x', 'echo', 'ping'], plain = (m) => !!m && typeof m === 'object' && !Array.isArray(m), wait = (ms) => new Promise((f) => setTimeout(f, ms)), bad = (code) => Object.assign(new Error(code), { code });
let lib = null; const load = () => (lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = () => ok(window.Peer); s.onerror = () => { lib = null; no(bad('broken')); }; document.head.append(s); }));
const live = new Set(); addEventListener('pagehide', () => live.forEach((r) => r.leave()));

// Ways to find a path between two computers: the address each has on the outside (stun), and a relay where no direct path exists (turn: the one that comes with PeerJS). A later try also goes by TCP, for networks that stop everything else.
const RELAY = { username: 'peerjs', credential: 'peerjsp' }, TURN = ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], PATHS = [[{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, { urls: TURN, ...RELAY }], [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: [TURN[1], ...TURN.map((u) => `${u}?transport=tcp`)], ...RELAY }]];
async function register(id, way = 0) { // take a name at the matchmaking service
  const Peer = await load(), p = new Peer(id, { debug: 0, config: { iceServers: PATHS[way % 2], sdpSemantics: 'unified-plan' }, ...(window.TIDE_PEER || {}) });
  try { await new Promise((ok, no) => { const t = setTimeout(() => no(bad('service')), 12000); p.on('open', () => { clearTimeout(t); ok(); }); p.on('error', (e) => { clearTimeout(t); no(bad(e.type === 'unavailable-id' ? 'taken' : e.type === 'browser-incompatible' ? 'broken' : 'service')); }); }); return p; } catch (e) { p.destroy(); throw e; }
}

class Room {
  constructor(name, peer) {
    Object.assign(this, { name, peer, me: peer.id, mine: {}, ways: new Map(), ears: [], dead: false }); live.add(this); this.build();
    // the service may drop us while we wait for a guest; the race itself does not need it
    peer.on('disconnected', () => { if (!this.dead) this.again(); }); this.wake = () => { if (!document.hidden && !this.dead && peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch { /* again() goes on trying */ } }; document.addEventListener('visibilitychange', this.wake); addEventListener('online', this.wake); /* back on this page: at once */ peer.on('error', (e) => { if (e.type === 'unavailable-id' && !this.ways.size) this.end('upstream_error'); });
  }
  async again() { for (let i = 0; !this.dead && this.peer.disconnected && !this.peer.destroyed; i++) { await wait(Math.min(15000, 1500 * (i + 1))); if (!this.dead && this.peer.disconnected && !this.peer.destroyed) try { this.peer.reconnect(); } catch { /* next round */ } } }
  online() { return !this.peer.disconnected; }
  add(c) { // a connection that is open
    const w = { c, k: (this.count = (this.count || 0) + 1), at: Date.now(), slow: {}, fast: {}, state: {}, others: new Map(), gone: new Map(), told: '', sent: 0, quick: null }; this.ways.set(c.peer, w);
    try { const q = c.peerConnection.createDataChannel('fast', { negotiated: true, id: FAST, ordered: false, maxRetransmits: 0 }); q.onmessage = (e) => { if (typeof e.data === 'string' && e.data.length < 16000) try { this.take(w, JSON.parse(e.data), true); } catch { /* not ours */ } }; w.quick = q; } catch { /* the first channel does it all */ }
    c.on('data', (m) => this.take(w, m, false)); const gone = () => { if (this.ways.get(c.peer) === w) { this.ways.delete(c.peer); this.post(); this.tell(); } }; c.on('close', gone); c.on('error', gone); this.post(); this.flush(w); this.tell();
  }
  take(w, m, quick) {
    if (this.dead || !plain(m)) return; const { rs, rf, q, ...own } = m; w.at = Date.now();
    if (quick || q === 1) {
      if (!(own.t <= w.fast.t)) { w.fast = own; w.state = { ...w.slow, ...own }; }
      if (!this.hosting && Array.isArray(rf)) for (const e of rf.slice(0, MOST)) { const o = Array.isArray(e) && w.others.get(e[0]); if (o && !(e[1] <= o.fast.t)) { o.fast = { t: e[1], u: e[2], x: e[3], ping: e[4] }; o.state = { ...o.slow, ...o.fast }; o.at = Date.now(); } }
      if (this.hosting) { const t = performance.now(); for (const v of this.ways.values()) if (v !== w && t - v.sent > 90) this.flush(v); } /* normally the host's own news takes these along; when its page is in the background they go by themselves */
    } else {
      w.slow = own; w.state = { ...own, ...w.fast }; if (this.hosting) this.post();
      else if (Array.isArray(rs)) { const was = w.others; w.others = new Map(); for (const e of rs.slice(0, MOST)) if (Array.isArray(e) && typeof e[1] === 'string' && plain(e[2])) { const o = was.get(e[0]) || { fast: {}, at: Date.now() }; o.id = e[1]; o.slow = e[2]; o.state = { ...o.slow, ...o.fast }; w.others.set(e[0], o); } }
    }
    this.tell();
  }
  post() { // the lasting news: always whole, sent only when something in it is new
    if (this.dead) return; const mine = {}; for (const k in this.mine) if (!QUICK.includes(k)) mine[k] = this.mine[k];
    for (const w of this.ways.values()) { const m = this.hosting ? { ...mine, rs: [...this.ways].filter(([, v]) => v !== w).map(([id, v]) => [v.k, id, v.slow]) } : mine, key = JSON.stringify(m); if (key !== w.told && w.c.open) try { w.c.send(m); w.told = key; } catch { /* closing */ } }
  }
  flush(w) { // the fleeting news, with the latest of the others on board
    const m = {}, q = w.quick; for (const k of QUICK) if (this.mine[k] !== undefined) m[k] = this.mine[k];
    if (this.hosting) { m.rf = []; for (const v of this.ways.values()) if (v !== w && v.fast.t !== undefined && w.gone.get(v.k) !== v.fast.t) { w.gone.set(v.k, v.fast.t); m.rf.push([v.k, v.fast.t, v.fast.u ?? null, v.fast.x ?? null, v.fast.ping ?? null]); } }
    w.sent = performance.now(); if (q?.readyState === 'open') { if (q.bufferedAmount < 12000) try { const text = JSON.stringify(m); this.bytes = (this.bytes || 0) + text.length; q.send(text); } catch { /* closing */ } } else if (w.c.open && (w.c.dataChannel?.bufferedAmount || 0) < 20000) try { w.c.send({ ...m, q: 1 }); } catch { /* closing */ }
  }
  build() { const one = (peer, presence, own, updatedAt) => ({ peer, by: null, isMe: own, sameTab: own, kind: 'viewer', guest: false, presence, updatedAt }), all = [one(this.me, this.mine, true, Date.now())]; for (const [id, w] of this.ways) { all.push(one(id, w.state, false, w.at)); for (const o of w.others.values()) if (o.id !== this.me) all.push(one(o.id, o.state, false, o.at)); } this.snap = all; }
  tell() { this.build(); for (const [f] of [...this.ears]) f({ peers: this.snap }); }
  end(code) { if (this.dead) return; const ears = this.ears; this.leave(); for (const [, f] of ears) f?.(bad(code)); }

  peers() { return this.snap; }
  onPeers(f, lost) { const e = [f, lost]; this.ears.push(e); setTimeout(() => { if (this.ears.includes(e)) f({ peers: this.snap }); }); return () => { this.ears = this.ears.filter((q) => q !== e); }; }
  async presence(patch) { if (this.dead) throw bad('invalid_argument'); const m = { ...this.mine, ...patch }; for (const k in m) if (m[k] === null || m[k] === undefined) delete m[k]; this.mine = m; this.post(); for (const w of this.ways.values()) this.flush(w); }
  async leave() { if (this.dead) return; this.dead = true; this.ears = []; live.delete(this); document.removeEventListener('visibilitychange', this.wake); removeEventListener('online', this.wake); this.peer.destroy(); }
}

async function knock(name, n, ways) { // one try: a name of its own, so that nothing of an earlier one is in the way
  const p = await register(`${PRE}g-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`, n), r = new Room(name, p), c = p.connect(PRE + name, { reliable: true, serialization: 'json' }); ways.add(r);
  try { await new Promise((ok, no) => { const t = setTimeout(() => no(bad('blocked')), 24000), stop = (e) => { clearTimeout(t); no(bad(e)); }; p.on('error', (e) => { if (e.type === 'peer-unavailable') stop('no_room'); else if (e.type === 'webrtc') stop('blocked'); }); c.on('error', () => stop('blocked')); c.on('close', () => stop('blocked')); c.on('open', () => { clearTimeout(t); r.add(c); ok(); }); }); return r; } catch (e) { ways.delete(r); r.leave(); throw e; }
}

export const api = {
  web: true, connected: () => true, peers: () => [], onPeers: () => () => {}, presence: async () => {},
  async host(name) { const p = await register(PRE + name).catch((e) => { if (e.code !== 'service') throw e; return register(PRE + name, 1); }), r = new Room(name, p); r.hosting = true; p.on('connection', (c) => { if (r.ways.size >= MOST) { c.close(); return; } /* a few more than there are seats: they are told that the room is full */ c.on('open', () => r.add(c)); }); return r; },
  // One try often fails for a reason that is gone a moment later: no path found at once, or the host's page just coming back to the service. So a new try starts every few seconds while the earlier ones go on, and the first that opens is taken.
  join(name, { say, quit } = {}) {
    return new Promise((ok, no) => {
      const T = performance.now(), ways = new Set(), fails = []; let k = 0, last = 0, over = false; const end = (f, v) => { if (over) return; over = true; clearInterval(timer); for (const r of ways) if (r !== v) r.leave(); f(v); };
      const go = () => { last = performance.now(); const n = k++; if (n) say?.(n + 1); knock(name, n, ways).then((r) => (over ? r.leave() : end(ok, r)), (e) => { fails.push(e.code || 'service'); }); };
      const timer = setInterval(() => { const t = performance.now(), busy = k - fails.length, sure = fails.length > 1 && fails.every((c) => c === 'no_room'); if (quit?.()) end(no, bad('quit')); else if (fails.includes('broken')) end(no, bad('broken')); else if (sure && !busy) end(no, bad('no_room')); else if (t - T > 38000 || (k > 4 && !busy)) end(no, bad(fails.includes('blocked') || (busy && !fails.length) ? 'blocked' : fails.includes('service') ? 'service' : 'no_room')); else if (k < 5 && t - last > (busy ? 6000 : 1200)) go(); }, 100); go();
    });
  },
};

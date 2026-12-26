// Rooms without an account, for the public site: the two browsers talk straight to each other. A free public matchmaking service only introduces them; nothing of the race passes through it.
// The calls are the same as those of the platform's rooms, so duel.js does not care which kind it holds.
const PRE = 'tideline-duel-1-', FAST = 77, wait = (ms) => new Promise((f) => setTimeout(f, ms)), bad = (code) => Object.assign(new Error(code), { code });
let lib = null; const load = () => (lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = () => ok(window.Peer); s.onerror = () => { lib = null; no(bad('broken')); }; document.head.append(s); }));
const live = new Set(); addEventListener('pagehide', () => live.forEach((r) => r.leave()));

async function register(id) { // take a name at the matchmaking service
  const Peer = await load(), p = new Peer(id, { debug: 0, ...(window.TIDE_PEER || {}) });
  try { await new Promise((ok, no) => { const t = setTimeout(() => no(bad('service')), 12000); p.on('open', () => { clearTimeout(t); ok(); }); p.on('error', (e) => { clearTimeout(t); no(bad(e.type === 'unavailable-id' ? 'taken' : e.type === 'browser-incompatible' ? 'broken' : 'service')); }); }); return p; } catch (e) { p.destroy(); throw e; }
}

class Room {
  constructor(name, peer) {
    Object.assign(this, { name, peer, me: peer.id, mine: {}, ways: new Map(), ears: [], dead: false }); live.add(this); this.build();
    // the service may drop us while we wait for a guest; the race itself does not need it
    peer.on('disconnected', () => { if (!this.dead) this.again(); }); peer.on('error', (e) => { if (e.type === 'unavailable-id' && !this.ways.size) this.end('upstream_error'); });
  }
  async again() { for (let i = 0; !this.dead && this.peer.disconnected && !this.peer.destroyed; i++) { await wait(Math.min(15000, 1500 * (i + 1))); if (!this.dead && this.peer.disconnected && !this.peer.destroyed) try { this.peer.reconnect(); } catch { /* next round */ } } }
  online() { return !this.peer.disconnected; }
  add(c) { // a connection that is open: a second, faster channel drops late messages instead of waiting for them
    const w = { c, at: Date.now(), state: {}, quick: null }; this.ways.set(c.peer, w); const take = (m) => { if (this.dead || !m || typeof m !== 'object' || Array.isArray(m)) return; w.state = m; w.at = Date.now(); this.tell(); };
    try { const q = c.peerConnection.createDataChannel('fast', { negotiated: true, id: FAST, ordered: false, maxRetransmits: 0 }); q.onmessage = (e) => { if (typeof e.data === 'string' && e.data.length < 8000) try { take(JSON.parse(e.data)); } catch { /* not ours */ } }; w.quick = q; } catch { /* the first channel does it all */ }
    c.on('data', take); const gone = () => { if (this.ways.get(c.peer) === w) { this.ways.delete(c.peer); this.tell(); } }; c.on('close', gone); c.on('error', gone); this.send(w, true); this.tell();
  }
  send(w, sure) { const q = w.quick; if (!sure && q?.readyState === 'open') { if (q.bufferedAmount < 6000) try { q.send(JSON.stringify(this.mine)); } catch { /* closing */ } } else if (w.c.open && (w.c.dataChannel?.bufferedAmount || 0) < 20000) try { w.c.send(this.mine); } catch { /* closing */ } }
  build() { const one = (peer, presence, own, updatedAt) => ({ peer, by: null, isMe: own, sameTab: own, kind: 'viewer', guest: false, presence, updatedAt }); this.snap = [one(this.me, this.mine, true, Date.now()), ...[...this.ways].map(([id, w]) => one(id, w.state, false, w.at))]; }
  tell() { this.build(); for (const [f] of [...this.ears]) f({ peers: this.snap }); }
  end(code) { if (this.dead) return; const ears = this.ears; this.leave(); for (const [, f] of ears) f?.(bad(code)); }

  peers() { return this.snap; }
  onPeers(f, lost) { const e = [f, lost]; this.ears.push(e); setTimeout(() => { if (this.ears.includes(e)) f({ peers: this.snap }); }); return () => { this.ears = this.ears.filter((q) => q !== e); }; }
  async presence(patch) { if (this.dead) throw bad('invalid_argument'); const m = { ...this.mine, ...patch }; for (const k in m) if (m[k] === null || m[k] === undefined) delete m[k]; this.mine = m; for (const w of this.ways.values()) this.send(w); }
  async leave() { if (this.dead) return; this.dead = true; this.ears = []; live.delete(this); this.peer.destroy(); }
}

export const api = {
  web: true, connected: () => true, peers: () => [], onPeers: () => () => {}, presence: async () => {},
  async host(name) { const p = await register(PRE + name), r = new Room(name, p); p.on('connection', (c) => { if (r.ways.size > 4) { c.close(); return; } c.on('open', () => r.add(c)); }); return r; },
  async join(name) {
    const p = await register(`${PRE}g-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`), r = new Room(name, p), c = p.connect(PRE + name, { reliable: false, serialization: 'json' });
    try { await new Promise((ok, no) => { const t = setTimeout(() => no(bad('blocked')), 20000), stop = (e) => { clearTimeout(t); no(bad(e)); }; p.on('error', (e) => { if (e.type === 'peer-unavailable') stop('no_room'); else if (e.type === 'webrtc') stop('blocked'); }); c.on('error', () => stop('blocked')); c.on('close', () => stop('blocked')); c.on('open', () => { clearTimeout(t); r.add(c); ok(); }); }); return r; } catch (e) { r.leave(); throw e; }
  },
};

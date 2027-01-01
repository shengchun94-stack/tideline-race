// The player's five fastest races on each map, and the car that drove them.
// They live in the player's own private place in this artifact's database, so they outlast the tab, the browser and every new version of the game.
// This browser keeps a copy for the time until the database answers, or for when it cannot.
import { WEB } from './util.js';
import { PERF, SPENT, WAKES, LAW } from './vehicle.js';

export const MAPS = { easy: '近海', normal: '外海', hard: '暴風圈', pass: '霧鳴嶺', drill: '白鹽灘', dock: '鏽錨灣', nap: '再睡五分鐘' };
export const KEEP = 5, LEAST = 60000; // LEAST: no map can be driven in less than a minute. A shorter time is not a run but a fault (one version ended a race by mistake with 0:01.000), so it is never shown, stored or sent
const NEVER = ['invalid_argument', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed']; // answers that will not change by asking again, such as for a visitor who may only look
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
// Every run carries a fingerprint of the car's numbers. Change a car and its older runs leave the list by themselves, but they are kept: nothing here ever deletes a run from the account.
const LAID = { pass: 'i', drill: 'j', dock: 'k', nap: 'h' }; // a map whose road was laid anew, or where only its own rules changed, as with the braked slide, which the circuit does not have (the letter counts the times): runs on the old one are kept too, but no longer compared
const print = (id, map) => stamp(id, map);
export const stamp = (id, map) => { let h = 5381; for (const c of JSON.stringify([PERF[id], id === 'squall' ? SPENT : id === 'rally' ? WAKES : 0, LAW])) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36) + (LAID[map] || ''); };
const FIRST = { fin: '130o15n', tide: 'pwo5hv', crest: '1a9cpid', squall: 'midois', rally: '19cye4' }; // the numbers in force when runs did not carry a fingerprint yet
const SINCE = { squall: '2026-12-25T13:52:52', rally: '2026-12-25T15:39:22', tide: '2026-12-25T16:12:35' }; // and since when: an unmarked run from before that was driven on still older numbers
const mark = (v) => (typeof v.v === 'string' && v.v) || ((v.at || '') < (SINCE[v.car] || '') ? 'old' : FIRST[v.car]), now = (r) => r.v === print(r.car, r.map);
const read = (id, v) => (v && Object.hasOwn(MAPS, v.map) && Object.hasOwn(PERF, v.car) && Number.isFinite(v.ms) && v.ms >= LEAST ? { id, map: v.map, ms: v.ms, car: v.car, v: mark(v), place: Number.isInteger(v.place) ? v.place : 0, at: typeof v.at === 'string' ? v.at : '' } : null);

export class Records {
  constructor(saved, keep, changed) { // saved: what this browser still has, keep: hands it back for storing, changed: something to redraw
    Object.assign(this, { all: new Map(), keep, changed, state: 'wait', col: null, mine: new Set(), writing: false, trouble: false, last: '' });
    for (const r of Array.isArray(saved.runs) ? saved.runs : []) { const q = read(r?.id, r); if (q && q.id) this.all.set(q.id, Object.assign(q, { up: !!r.up })); }
    for (const [map, b] of Object.entries(saved.best || {})) { const q = read(`run-${map}-first`, b && { map, ms: Math.floor(b.t * 1000), car: b.car, place: b.pos }); if (q && !this.all.has(q.id)) this.all.set(q.id, q); } // earlier versions kept a single best time
  }

  top(map) { return [...this.all.values()].filter((r) => r.map === map && now(r)).sort((a, b) => a.ms - b.ms || (a.at < b.at ? -1 : 1)).slice(0, KEEP); }
  old(map) { return [...this.all.values()].filter((r) => r.map === map && !now(r)).sort((a, b) => a.ms - b.ms || (a.at < b.at ? -1 : 1)); } // runs on earlier numbers or on an earlier road
  past(map) { return this.old(map).length; }
  best() { return Object.keys(MAPS).flatMap((m) => this.top(m)); }
  kept() { return [...this.best(), ...[...this.all.values()].filter((r) => !now(r))]; } // the lists, and the runs on earlier numbers that no longer show in them

  add(map, t, car, place) { // called on the finish line; tells which of the five it is (0: none) and whether there was anything to beat
    const had = this.top(map).length; if (!(t * 1000 >= LEAST)) return { rank: 0, had, run: null }; const r = { id: `run-${map}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, map, ms: Math.floor(t * 1000), car, v: print(car, map), place, at: new Date().toISOString() };
    this.all.set(r.id, r); const rank = this.top(map).indexOf(r) + 1; if (!rank) this.all.delete(r.id); else { this.last = r.id; this.store(); this.push(); } return { rank, had, run: r };
  }

  bring(list) { // runs carried over from another version of the game; tells how many were new here: on the numbers in force, and on earlier ones
    const got = { now: 0, old: 0 }; for (const v of Array.isArray(list) ? list.slice(0, 300) : []) { const r = typeof v?.id === 'string' && /^[\w-]{4,60}$/.test(v.id) && read(v.id, v); if (r && !this.all.has(r.id)) { this.all.set(r.id, r); got[now(r) ? 'now' : 'old']++; } } if (got.now || got.old) { this.store(); this.push(); this.changed(); } return got;
  }

  store() { this.keep(this.kept().map((r) => ({ ...r, up: !!r.up }))); }
  set(state) { this.state = state; if (state !== 'wait' && state !== 'late') clearTimeout(this.timer); this.changed(); }

  async connect() {
    this.timer = setTimeout(() => { if (this.state === 'wait') this.set('late'); }, 10000);
    try {
      if (WEB) throw new Error('no account on the public site'); for (let i = 0; i < 16 && !window.claude?.use; i++) await wait(500);
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]), id = await user?.id(); if (!db || !id) throw new Error('no private place in this view');
      this.col = db.collection(`data/users/${id}`); this.listen(3); this.push();
    } catch (e) { this.col = null; this.set('local'); }
  }
  listen(left) { // one subscription for the whole visit
    this.col.onSnapshot((s) => this.take(s), (e) => { if (e?.code === 'unavailable' && left) setTimeout(() => this.col && this.listen(left - 1), 8000); else { this.col = null; this.set('local'); } });
  }
  take(snap) {
    if (!this.col) return; const seen = new Set(); for (const d of snap.docs) { const r = d.exists && read(d.id, d.data()); if (r) { r.up = true; seen.add(r.id); this.all.set(r.id, r); } }
    if (!snap.metadata.fromCache) { for (const [id, r] of this.all) if (r.up && !seen.has(id) && !this.mine.has(id)) this.all.delete(id); this.state = 'account'; clearTimeout(this.timer); } // only a confirmed answer may take something off the list
    this.store(); this.changed();
  }
  async push() { // every run is a document of its own, so no write can replace an older record
    if (this.writing || !this.col) return; this.writing = true; let tries = 0;
    for (;;) {
      const r = this.kept().find((q) => !q.up); if (!r) { this.trouble = false; break; }
      try { this.mine.add(r.id); await this.col.doc(r.id).set({ map: r.map, ms: r.ms, car: r.car, v: r.v, place: r.place, at: r.at }); (this.all.get(r.id) || r).up = true; tries = 0; this.trouble = false; this.store(); }
      catch (e) { if (NEVER.includes(e?.code)) { this.col = null; this.trouble = false; this.writing = false; this.set('local'); return; } this.trouble = true; if (++tries > 3 || !this.col || e?.code === 'quota_exceeded') break; this.changed(); await wait(1500 * tries + Math.random() * 800); }
    }
    this.writing = false; if (this.trouble && this.col) setTimeout(() => this.push(), 30000); this.changed();
  }

  get note() { return this.state === 'local' ? WEB ? '紀錄存在這台電腦的瀏覽器，關掉也會留著。' : '目前只存在這個瀏覽器，還沒存到 Claude 帳號。' : this.state === 'late' ? '還連不上保存空間，連上後會自動補存。' : this.state === 'wait' ? '正在讀取紀錄…' : this.trouble ? '有紀錄還沒存好，會再試一次。' : this.writing ? '正在保存…' : '已存到你的 Claude 帳號，關掉也會留著。'; }
}

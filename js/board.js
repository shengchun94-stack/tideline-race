// The ranking everyone shares: the ten fastest runs on each map, kept in a Cloud Firestore database that is read and written with plain web requests.
// The database's own rules (firestore.rules) decide what is let in; nobody can change or delete a run from here.
// A run is filed under its map and under the car with its numbers, so runs on earlier numbers stay in the database but never show.
// The version on Claude may not talk to other sites. It hands the player's runs to the public site in a link instead.
import { WEB, fmtTime } from './util.js';
import { MAPS, stamp } from './records.js';
import { PERF } from './vehicle.js';
import { spec } from './cars.js';

export const TOP = 10, NAME = 12, SITE = 'https://shengchun94-stack.github.io/tideline-race/';
const BOARDS = { hard: `潮港環線－${MAPS.hard}`, pass: MAPS.pass, drill: MAPS.drill, dock: MAPS.dock }; // the maps with a shared ranking; 近海 and 外海 only have the player's own five
const OLD_OK = true; // for now runs from before can be sent in from the list too. false: only straight from the finish line
// Only the public site itself uses the real ranking. A copy opened at any other address, such as a test page, has none unless it names a database of its own.
const HOME = { project: globalThis.TIDE_BOARD || globalThis.location?.origin === new URL(SITE).origin ? 'tideline-race' : '', url: 'https://firestore.googleapis.com/v1/', ...(globalThis.TIDE_BOARD || {}) };
const VOID = new Set(['run-pass-my4ovp7yn7s4v', 'run-pass-my4p5y641ud5q']); // two runs that a test of the game sent in by mistake: nobody can delete a run from here, so they are left out
const ROOT = `projects/${HOME.project}/databases/(default)/documents`, $ = (id) => document.getElementById(id), bad = (code) => Object.assign(new Error(code), { code });
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const WHY = { refused: '資料庫沒有收下這筆成績。', busy: '今天的使用量滿了，明天再試。', offline: '連不上排行榜，請檢查網路後再試一次。' };
const day = (at) => { const d = new Date(at), two = (n) => String(n).padStart(2, '0'); return !at || isNaN(d) ? '' : `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())}`; }; // the day it was entered, on the reader's calendar
export const tidy = (s) => [...String(s).normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME).join('').trim();
const pack = (list) => { const b = new TextEncoder().encode(JSON.stringify(list)); let s = ''; for (const c of b) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unpack = (t) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));

async function ask(path, body) {
  let r; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000);
  try { r = await fetch(HOME.url + ROOT + path, { method: 'POST', body: JSON.stringify(body), signal: stop.signal, cache: 'no-store' }); } catch (e) { throw bad('offline'); } finally { clearTimeout(t); }
  if (r.ok) return r.json(); throw bad(r.status === 409 ? 'there' : r.status === 429 ? 'busy' : r.status >= 500 ? 'offline' : 'refused');
}

export class Board {
  constructor(G) {
    Object.assign(this, { G, map: 'hard', lists: new Map(), pick: null, turn: 0 }); this.on = WEB && !!HOME.project; const d = $('ranks'); G.saved.sent ||= {};
    $('ranksMap').replaceChildren(...Object.entries(BOARDS).map(([id, name]) => { const l = el('label'), i = el('input'); Object.assign(i, { type: 'radio', name: 'ranksMap', value: id }); i.onchange = () => this.show(id); l.append(i, el('span', name)); return l; }));
    $('openRanks').onclick = () => { G.sound(); this.open(G.opt.diff); }; $('ranksClose').onclick = () => d.close(); d.addEventListener('cancel', (e) => { if (this.must) e.preventDefault(); }); d.addEventListener('close', () => { if (this.must) { d.showModal(); $('ranksWho').focus(); } }); this.owed = []; $('resSend').onclick = () => { G.sound(); this.act?.(); }; $('ranksRename').onclick = () => this.choose(null, true);
    $('ranksForm').onsubmit = (e) => { e.preventDefault(); this.send(); }; $('ranksNo').onclick = () => this.choose(null); $('ranksWho').value = G.saved.who || ''; $('ranksGo').hidden = WEB; $('ranksList').parentElement.hidden = !WEB;
    // the same name in the settings: kept when the field is left or the settings are closed, never emptied
    const who = $('setWho'), keep = () => { const n = tidy(who.value), old = G.saved.who || ''; if (n && n !== old) { G.saved.who = n; G.save(); this.named(`好，之後會用「${n}」。`); } else if (!n && old) this.named(`名字不能空白，維持「${old}」。`); else who.value = old; };
    who.onchange = keep; who.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); who.blur(); } }; $('settings').addEventListener('close', keep);
  }
  named(text) { $('setWho').value = this.G.saved.who || ''; $('setWhoNote').textContent = text || (WEB ? '排行榜和連線對決都用這個名字。已經在榜上的成績不會改。' : '連線對決用這個名字。'); }

  async top(map, fresh) { // the ten fastest over all cars, each on its present numbers
    const had = this.lists.get(map); if (had && !fresh && performance.now() - had.t < 20000) return had.list;
    const parts = await Promise.all(Object.keys(PERF).map(async (car) => (await ask(`/scores/${map}:runQuery`, { structuredQuery: { from: [{ collectionId: `${car}-${stamp(car, map)}` }], orderBy: [{ field: { fieldPath: 'ms' }, direction: 'ASCENDING' }], limit: TOP } })).flatMap(({ document: q }) => (q ? [{ id: q.name.split('/').pop(), car, name: tidy(q.fields.name?.stringValue || '') || '無名', ms: Number(q.fields.ms?.integerValue), at: q.fields.at?.timestampValue || '' }] : []))));
    const list = parts.flat().filter((r) => r.ms > 0 && !VOID.has(r.id)).sort((a, b) => a.ms - b.ms || (a.at < b.at ? -1 : 1)).slice(0, TOP); this.lists.set(map, { t: performance.now(), list }); return list;
  }
  rank(list, run) { const at = list.findIndex((r) => r.id === run.id); return at >= 0 ? at + 1 : list.filter((r) => r.ms <= run.ms).length + 1; } // past TOP: not on the board

  // The finish line. A run among the ten fastest goes on the board by itself, under the name this browser remembers. The first time there is no name yet, so it is asked for.
  async finish(run) {
    const G = this.G, turn = ++this.turn, box = $('resWorld'), here = () => turn === this.turn && ['results', 'menu'].includes(G.state), line = (text, button, act) => { if (turn !== this.turn) return; $('resPlace').textContent = text; $('resSend').textContent = button; $('resSend').hidden = !button; this.act = act; box.hidden = false; };
    box.hidden = true; if (!this.on || !run || !BOARDS[run.map]) return; const again = () => { line('正在連排行榜…', ''); this.finish(run); };
    let n; try { n = this.rank(await this.top(run.map, true), run); } catch (e) { line(`${WHY[e.code] || WHY.offline}`, '再試一次', again); return; } if (n > TOP) { this.paid(run); return; }
    if (tidy(G.saved.who || '')) { line(`全服第 ${n} 名！正在登榜…`, ''); try { n = (await this.submit(run, tidy(G.saved.who))).n; line(`已自動登榜！${G.saved.who} 是全服第 ${n} 名。`, '改登榜名字', () => { this.open(run.map); this.choose(null, true); }); } catch (e) { line(`${WHY[e.code] || WHY.offline}這筆還沒登榜。`, '再試一次', again); } return; }
    line(`這個成績排得進全服第 ${n} 名！`, '輸入名字登榜', () => this.demand()); this.owe(run); let quiet = 0; while (quiet < 4 && here()) { await new Promise((f) => setTimeout(f, 150)); quiet = Object.keys(G.keys).some((k) => !k.startsWith('t_') && G.keys[k]) ? 0 : quiet + 1; } // not while a driving key is still held: it would type into the name
    if (here() && !document.querySelector('dialog[open]')) this.demand();
  }
  owe(run) { if (!this.owed.some((r) => r.id === run.id)) this.owed.push(run); } // a run that belongs on the board but is not there yet
  paid(run) { this.owed = this.owed.filter((r) => r.id !== run.id); }
  async demand() { // no name yet: the form stays until there is one
    const G = this.G, free = () => ['results', 'menu'].includes(G.state) && !document.querySelector('dialog[open]'); let run;
    try { while ((run = this.owed.at(-1)) && this.rank(await this.top(run.map), run) > TOP) this.paid(run); } catch (e) { this.owed = []; return; } if (!run || !free()) return;
    await this.open(run.map); const d = $('ranks'); if (!d.open) d.showModal(); this.choose(run); this.must = true; d.classList.add('must');
  }
  async settle() { // sends in what else was driven before the name was given
    const name = tidy(this.G.saved.who || ''); if (!name) return; try { for (const r of [...this.owed]) { if (this.rank(await this.top(r.map, true), r) <= TOP) await this.submit(r, name); this.paid(r); } } catch (e) { this.owed = []; }
  }

  open(map, run) { this.choose(null); $('ranks').showModal(); return this.show(map, run); }
  async show(map, run) {
    if (!BOARDS[map]) map = 'hard'; this.map = map; document.querySelectorAll('input[name=ranksMap]').forEach((i) => (i.checked = i.value === map)); this.say(''); this.choose(null);
    if (!WEB) $('ranksGo').href = this.link(); if (!this.on) { this.draw([]); this.say(WEB ? '全服排行榜還沒開通。' : 'Claude 版不能連到外部網站，所以全服排行榜放在公開版。按下面的連結會打開公開版，並帶上你在這裡的紀錄，在那邊就能登榜。'); return; }
    const old = this.lists.get(map); this.draw(old?.list || [], true); if (!old) this.say('正在讀取排行榜…');
    try { const list = await this.top(map); if (this.map !== map) return; this.say(''); this.draw(list); if (run && this.rank(list, run) <= TOP && !this.sent(run)) this.choose(run); } catch (e) { if (this.map === map) this.say(WHY[e.code] || WHY.offline); }
  }
  sent(run) { return !!this.G.saved.sent[run.id]; }
  say(t) { $('ranksNote').textContent = t; $('ranksNote').hidden = !t; }

  draw(list, wait) {
    const row = (cls, car) => { const li = el('li', undefined, cls); if (car) li.style.setProperty('--c', spec(car).paint); return li; };
    $('ranksList').replaceChildren(...Array.from({ length: TOP }, (_, i) => { const r = list[i], li = row(!r ? 'none' : this.sent(r) || this.G.runs.all.has(r.id) ? 'new' : '', r?.car); li.append(el('b', i + 1), ...(r ? [el('span', r.name, 'who'), el('i'), el('small', spec(r.car).name), el('time', fmtTime(r.ms / 1000)), el('small', day(r.at), 'day')] : [el('span', '－', 'who')])); return li; }));
    const past = this.G.runs.past(this.map); $('ranksPast').hidden = !past; $('ranksPast').textContent = past ? `另有 ${past} 筆是賽車數據改版前跑的，已保留，不列入排行。` : '';
    const mine = this.G.runs.top(this.map); $('ranksMine').replaceChildren(...(mine.length ? mine : [null]).map((r, i) => {
      const li = row(r ? '' : 'none', r?.car); if (!r) { li.append(el('span', '這張圖還沒有紀錄。', 'who')); return li; } const n = this.rank(list, r); li.append(el('b', i + 1), el('time', fmtTime(r.ms / 1000)), el('i'), el('small', spec(r.car).name));
      if (!this.on || wait) li.append(el('em')); else if (this.sent(r) || list.some((q) => q.id === r.id)) li.append(el('em', n <= TOP ? `已登榜，第 ${n} 名` : '已登榜')); else if (n > TOP) li.append(el('em', `差第 ${TOP} 名 ${((r.ms - list[TOP - 1].ms) / 1000).toFixed(2)} 秒`)); else if (OLD_OK || r === this.G.fresh?.run) { const b = el('button', `上傳　第 ${n} 名`); b.type = 'button'; b.onclick = () => this.choose(r); li.append(b); } else li.append(el('em')); return li;
    }));
  }
  choose(run, rename) { // the name form: to send in one run, or only to change the name for the runs to come
    this.must = false; $('ranks').classList.remove('must'); this.pick = run; const who = tidy(this.G.saved.who || ''); $('ranksForm').hidden = !run && !rename; $('ranksMe').hidden = !this.on || !who || !!run || !!rename; $('ranksMeName').textContent = who; if (!run && !rename) return;
    $('ranksAsk').textContent = run ? `${fmtTime(run.ms / 1000)}　${spec(run.car).name}　登榜要用什麼名字？之後排進前十會用這個名字自動登榜。` : '之後登榜要用什麼名字？已經在榜上的不會改。'; $('ranksOk').textContent = run ? '登榜' : '儲存'; $('ranksWho').value = who; $('ranksWho').focus(); $('ranksWho').select();
  }

  async submit(run, name) { // puts one run on the board and tells its place
    try { await ask(':commit', { writes: [{ update: { name: `${ROOT}/scores/${run.map}/${run.car}-${run.v}/${run.id}`, fields: { name: { stringValue: name }, ms: { integerValue: String(run.ms) } } }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }] }); } catch (e) { if (e.code !== 'there') throw e; } // already there: an earlier try got through
    const G = this.G, old = this.lists.get(run.map)?.list || []; G.saved.sent[run.id] = 1; G.saved.who = name; G.save(); this.paid(run); this.lists.delete(run.map); const list = await this.top(run.map, true).catch(() => old); return { list, n: this.rank(list, run) };
  }
  async send() {
    const run = this.pick, name = tidy($('ranksWho').value), ok = $('ranksOk'); if (ok.disabled) return; if (!name) { this.say('請先輸入名字。'); $('ranksWho').focus(); return; } const G = this.G; if (!run) { G.saved.who = name; G.save(); this.choose(null); this.say(`好，之後會用「${name}」登榜。`); return; } ok.disabled = true; this.say('正在上傳…');
    try {
      const list = await this.top(run.map, true); if (this.rank(list, run) > TOP) { this.paid(run); this.draw(list); this.choose(null); this.say('剛才有人更快，這筆已經排不進前十名。'); return; }
      const got = await this.submit(run, name); if (this.map === run.map) this.draw(got.list); this.choose(null); this.say(`登榜成功！${name} 是全服第 ${got.n} 名。`); if (run === G.fresh?.run) { $('resPlace').textContent = `已登上全服第 ${got.n} 名。`; $('resSend').hidden = true; } G.audio.pick?.();
      this.settle();
    } catch (e) { this.must = false; this.owed = []; $('ranks').classList.remove('must'); this.say(WHY[e.code] || WHY.offline); } finally { ok.disabled = false; } // without a connection the run is let go: the only way past the board
  }

  // Runs travel from the version on Claude to the public site in the part of the address that is never sent to a server.
  link() { const list = this.G.runs.best().map((r) => [r.id, r.map, r.ms, r.car, r.v, r.place, r.at]); return SITE + (list.length ? '#runs=' + pack(list) : ''); }
  async arrive() { // called when the menu shows; only the first time can bring anything
    const h = globalThis.location?.hash || ''; if (this.owed.length) { this.G.saved.who ? this.settle() : this.demand(); return; } if (!WEB || !h.startsWith('#runs=')) return; history.replaceState(null, '', location.pathname + location.search); let n = -1;
    try { n = this.G.runs.bring(unpack(h.slice(6)).map(([id, map, ms, car, v, place, at]) => ({ id, map, ms, car, v, place, at }))); } catch (e) { /* a damaged link */ }
    const best = this.G.runs.best().filter((r) => BOARDS[r.map]), here = this.G.opt.diff; await this.open(best.some((r) => r.map === here) ? here : best[0]?.map || here); if (this.on) this.say(n < 0 ? '連結裡的紀錄讀不出來，請回 Claude 版再按一次連結。' : n ? `已帶來 ${n} 筆紀錄，選一筆按「上傳」就能登榜。` : '這些紀錄先前已經帶過來了。');
  }
}

// The ranking everyone shares: the ten fastest runs on each map, kept in a Cloud Firestore database that is read and written with plain web requests.
// The database's own rules (firestore.rules) decide what is let in; nobody can change or delete a run from here.
// A run is filed under its map and under the car with its numbers, so runs on earlier numbers stay in the database but never show in the ranking. They have a page of their own: the boards as they stood when each version ended.
// The version on Claude may not talk to other sites. It hands the player's runs to the public site in a link instead.
import { WEB, fmtTime } from './util.js';
import { MAPS, stamp } from './records.js';
import { PERF } from './vehicle.js';
import { VERSIONS, NOW, outside, full, short, since, counted, retired, shared, after } from './versions.js';
import { spec } from './cars.js';

export const TOP = 10, NAME = 12, SITE = 'https://shengchun94-stack.github.io/tideline-race/';
const BOARDS = { hard: `潮港環線－${MAPS.hard}`, pass: MAPS.pass, drill: MAPS.drill, dock: MAPS.dock, nap: MAPS.nap }; // the maps with a shared ranking; 近海 and 外海 only have the player's own five
const EXTRA = { easy: `潮港環線－${MAPS.easy}`, normal: `潮港環線－${MAPS.normal}` }, OPENED = '2026-12-26T15:50:00Z'; // on the page of old runs these two show when the player has some there. OPENED: since when there is a shared ranking
const OLD_OK = true; // for now runs from before can be sent in from the list too. false: only straight from the finish line
// Only the public site itself uses the real ranking. A copy opened at any other address, such as a test page, has none unless it names a database of its own.
const HOME = { project: globalThis.TIDE_BOARD || globalThis.location?.origin === new URL(SITE).origin ? 'tideline-race' : '', url: 'https://firestore.googleapis.com/v1/', ...(globalThis.TIDE_BOARD || {}) };
const VOID = new Set(['run-pass-my4ovp7yn7s4v', 'run-pass-my4p5y641ud5q']); // two runs that a test of the game sent in by mistake: nobody can delete a run from here, so they are left out
const ROOT = `projects/${HOME.project}/databases/(default)/documents`, $ = (id) => document.getElementById(id), bad = (code) => Object.assign(new Error(code), { code });
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const row = (cls, car) => { const li = el('li', undefined, cls); if (car) li.style.setProperty('--c', spec(car).paint); return li; }, quick = (a, b) => a.ms - b.ms || (a.at < b.at ? -1 : 1);
const WHY = { refused: '資料庫沒有收下這筆成績。', busy: '今天的使用量滿了，明天再試。', offline: '連不上排行榜，請檢查網路後再試一次。' };
const day = (at) => { const d = new Date(at), two = (n) => String(n).padStart(2, '0'); return !at || isNaN(d) ? '' : `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())}`; }; // the day it was entered, on the reader's calendar
const period = (n) => { const a = day(since(n)), b = day(since(n + 1)); return (n === NOW ? `${a} 起，目前` : a === b ? a : `${a}－${b}`) + (shared(n) ? '' : '（只有 Claude 版）'); }; // when version n was in force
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
    Object.assign(this, { G, map: 'hard', page: 'now', lists: new Map(), olds: new Map(), pick: null, turn: 0, look: 0 }); this.on = WEB && !!HOME.project; const d = $('ranks'); G.saved.sent ||= {};
    $('ranksMap').replaceChildren(...Object.entries({ ...EXTRA, ...BOARDS }).map(([id, name]) => { const l = el('label'), i = el('input'); Object.assign(i, { type: 'radio', name: 'ranksMap', value: id }); i.onchange = () => this.show(id); l.append(i, el('span', name)); return l; }));
    document.querySelectorAll('input[name=ranksPage]').forEach((i) => (i.onchange = () => { this.flip(i.value); this.show(this.map); }));
    $('openRanks').onclick = () => { G.sound(); this.open(G.opt.diff); }; $('ranksClose').onclick = () => d.close(); d.addEventListener('cancel', (e) => { if (this.must) e.preventDefault(); }); d.addEventListener('close', () => { if (this.must) { d.showModal(); $('ranksWho').focus(); } }); this.owed = []; $('resSend').onclick = () => { G.sound(); this.act?.(); }; $('ranksRename').onclick = () => this.choose(null, true);
    $('ranksForm').onsubmit = (e) => { e.preventDefault(); this.send(); }; $('ranksNo').onclick = () => this.choose(null); $('ranksWho').value = G.saved.who || ''; $('ranksGo').hidden = WEB; $('ranksList').parentElement.hidden = !WEB; $('version').textContent = full(NOW);
    $('ranksVers').querySelector('dl').replaceChildren(...VERSIONS.map(([v, , what], i) => { const line = el('div'); line.append(el('dt', v), el('dd', period(i + 1)), el('dd', what)); return line; }).reverse());
    // the same name in the settings: kept when the field is left or the settings are closed, never emptied
    const who = $('setWho'), keep = () => { const n = tidy(who.value), old = G.saved.who || ''; if (n && n !== old) { G.saved.who = n; G.save(); this.named(`好，之後會用「${n}」。`); } else if (!n && old) this.named(`名字不能空白，維持「${old}」。`); else who.value = old; };
    who.onchange = keep; who.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); who.blur(); } }; $('settings').addEventListener('close', keep);
  }
  named(text) { $('setWho').value = this.G.saved.who || ''; $('setWhoNote').textContent = text || (WEB ? '排行榜和連線對決都用這個名字。已經在榜上的成績不會改。' : '連線對決用這個名字。'); }

  async top(map, fresh) { // the ten fastest over all cars, each on its present numbers
    const had = this.lists.get(map); if (had && !fresh && performance.now() - had.t < 20000) return had.list;
    const list = (await Promise.all(Object.keys(PERF).map((car) => this.read(map, car, stamp(car, map))))).flat().sort(quick).slice(0, TOP); this.lists.set(map, { t: performance.now(), list }); return list;
  }
  async every(map) { // every run there is on this map, also on the versions before: only all of them together tell which place one of them had at the time
    const had = this.olds.get(map); if (had && performance.now() - had.t < 60000) return had.list;
    const list = (await Promise.all(Object.keys(PERF).flatMap((car) => [stamp(car, map), ...retired(map, car, OPENED)].map((v) => this.read(map, car, v, true))))).flat(); this.olds.set(map, { t: performance.now(), list }); return list;
  }
  async read(map, car, v, all) { // the ten fastest with this mark, or all of them: the database hands out ten at a time
    const out = []; for (let from, i = 0; i < 50; i++) {
      const got = (await ask(`/scores/${map}:runQuery`, { structuredQuery: { from: [{ collectionId: `${car}-${v}` }], orderBy: ['ms', '__name__'].map((fieldPath) => ({ field: { fieldPath }, direction: 'ASCENDING' })), ...(from && { startAt: { values: from, before: false } }), limit: TOP } })).flatMap((q) => q.document || []);
      out.push(...got.map((q) => ({ id: q.name.split('/').pop(), car, v, name: tidy(q.fields.name?.stringValue || '') || '無名', ms: Number(q.fields.ms?.integerValue), at: q.fields.at?.timestampValue || '' }))); if (!all || got.length < TOP) break; const z = got.at(-1); from = [z.fields.ms, { referenceValue: z.name }];
    } return out.filter((r) => r.ms > 0 && !VOID.has(r.id));
  }
  boards(map, runs, pub) { // pub: these are runs on the shared ranking, where some versions never were. Old runs as [version, runs], newest first: each run under the last version that counted it, n being its place when that version ended. For this `runs` has to hold everything that counted then, also what still counts today. n is 0 for a run that came in too late, or on numbers older than the list of versions
    const R = runs.map((r) => { let [a, b] = counted(map, r.car, r.v); while (pub && b && !shared(b)) b--; return { ...r, a, b, n: 0 }; }), out = new Map(); for (const r of R) { if (r.b === NOW) continue; const end = since(after(r.b, pub)); if (r.b && r.at < end) r.n = 1 + R.filter((q) => q !== r && q.a <= r.b && q.b >= r.b && q.at < end && quick(q, r) < 0).length; if (!out.has(r.b)) out.set(r.b, []); out.get(r.b).push(r); }
    return [...out].sort((x, y) => y[0] - x[0]).map(([v, L]) => [v, L.sort((x, y) => (x.n || 1e9) - (y.n || 1e9) || quick(x, y))]);
  }
  rank(list, run) { const at = list.findIndex((r) => r.id === run.id); return at >= 0 ? at + 1 : list.filter((r) => r.ms <= run.ms).length + 1; } // past TOP: not on the board

  // The finish line. A run among the ten fastest goes on the board by itself, under the name this browser remembers. The first time there is no name yet, so it is asked for.
  async finish(run) {
    const G = this.G, turn = ++this.turn, box = $('resWorld'), here = () => turn === this.turn && ['results', 'menu'].includes(G.state), line = (text, button, act) => { if (turn !== this.turn) return; $('resPlace').textContent = text; $('resSend').textContent = button; $('resSend').hidden = !button; this.act = act; box.hidden = false; };
    box.hidden = true; if (!this.on || !run || !BOARDS[run.map]) return; const again = () => { line('正在連排行榜…', ''); this.finish(run); };
    let n; try { n = this.rank(await this.top(run.map, true), run); } catch (e) { line(`${WHY[e.code] || WHY.offline}`, '再試一次', again); return; }
    const who = tidy(G.saved.who || ''); if (n > TOP) { this.paid(run); if (!this.owed.length) return; } else if (!who) { line(`這個成績排得進全服第 ${n} 名！`, '輸入名字登榜', () => this.demand()); this.owe(run); }
    else { line(`全服第 ${n} 名！正在登榜…`, ''); try { n = (await this.submit(run, who)).n; line(`已自動登榜！${who} 是全服第 ${n} 名。`, '改登榜名字', () => { this.open(run.map); this.choose(null, true); }); } catch (e) { this.owe(run); line(`${WHY[e.code] || WHY.offline}這筆還沒登榜。`, '再試一次', again); return; } }
    if (who) { this.settle(); return; } let quiet = 0; while (quiet < 4 && here()) { await new Promise((f) => setTimeout(f, 150)); quiet = Object.keys(G.keys).some((k) => !k.startsWith('t_') && G.keys[k]) ? 0 : quiet + 1; } // not while a driving key is still held: it would type into the name
    if (here() && !document.querySelector('dialog[open]')) this.demand();
  }
  owe(run) { if (!this.owed.some((r) => r.id === run.id)) this.owed.push(run); } // a run that belongs on the board but is not there yet
  shelve() { const d = $('ranks'); this.must = false; d.classList.remove('must'); if (d.open) d.close(); } // the next race starts: a name that is still missing is asked for after it
  paid(run) { this.owed = this.owed.filter((r) => r.id !== run.id); }
  async demand() { // no name yet: the form stays until there is one
    const G = this.G, free = () => ['results', 'menu'].includes(G.state) && !document.querySelector('dialog[open]'); let run;
    try { while ((run = this.owed.at(-1)) && this.rank(await this.top(run.map), run) > TOP) this.paid(run); } catch (e) { this.owed = []; return; } if (!run || !free()) return;
    await this.open(run.map); const d = $('ranks'); if (!['results', 'menu'].includes(G.state)) { this.shelve(); return; } if (!d.open) d.showModal(); if (this.page === 'old') { this.flip('now'); await this.show(run.map); } this.choose(run); this.must = true; d.classList.add('must');
  }
  async settle() { // sends in what else was driven before the name was given
    const name = tidy(this.G.saved.who || ''); if (!name) return; try { for (const r of [...this.owed]) { if (this.rank(await this.top(r.map, true), r) <= TOP) await this.submit(r, name); this.paid(r); } } catch (e) { this.owed = []; }
  }

  open(map, run) { this.flip('now'); this.choose(null); $('ranks').showModal(); return this.show(map, run); }
  flip(page) { // the ranking of today, or the page of runs on earlier versions
    this.page = page; const old = page === 'old'; $('ranks').classList.toggle('old', old); document.querySelectorAll('input[name=ranksPage]').forEach((i) => (i.checked = i.value === page)); $('ranksListHead').textContent = old ? '全服舊紀錄，數字是當時的名次' : `${short(NOW)} 版前十名`; $('ranksMineHead').textContent = old ? '我的舊紀錄，數字是當時自己的第幾快' : '我的前五快'; $('ranksVers').hidden = !old;
    document.querySelectorAll('input[name=ranksMap]').forEach((i) => (i.parentElement.hidden = !BOARDS[i.value] && !(old && this.G.runs.past(i.value))));
  }
  async show(map, run) {
    const look = ++this.look, there = () => look === this.look; if (!BOARDS[map] && !(this.page === 'old' && this.G.runs.past(map))) map = 'hard'; this.map = map; document.querySelectorAll('input[name=ranksMap]').forEach((i) => (i.checked = i.value === map)); this.say(''); this.choose(null);
    if (!WEB) $('ranksGo').href = this.link(); if (this.page === 'old') { await this.showOld(map, there); return; } if (!this.on) { this.draw([]); this.say(WEB ? '全服排行榜還沒開通。' : this.behind ? `Claude 版不能連到外部網站，全服排行榜在公開版，那邊還沒有 ${short(NOW)} 版。按下面的連結可以帶 ${short(outside)} 版以前的紀錄過去，${short(NOW)} 版的要等公開版更新才能登榜。` : 'Claude 版不能連到外部網站，所以全服排行榜放在公開版。按下面的連結會打開公開版，並帶上你在這裡的紀錄，在那邊就能登榜。'); return; }
    const old = this.lists.get(map); this.draw(old?.list || [], true); if (!old) this.say('正在讀取排行榜…');
    try { const list = await this.top(map); if (!there()) return; this.say(''); this.draw(list); if (run && this.rank(list, run) <= TOP && !this.sent(run)) this.choose(run); } catch (e) { if (there()) this.say(WHY[e.code] || WHY.offline); }
  }
  async showOld(map, there) { // runs on earlier versions are only for looking at: nothing here can be sent in, and nothing is ever deleted
    const mine = [...this.G.runs.all.values()].filter((r) => r.map === map), had = this.olds.get(map)?.list; if (!this.on || !BOARDS[map]) { this.drawOld(map, [], mine, BOARDS[map] ? '全服排行榜還沒開通。' : '這張圖沒有全服排行榜。'); if (!WEB) this.say('這裡是你自己的舊紀錄，全服的舊紀錄在公開版。'); return; }
    this.drawOld(map, had || [], mine, '正在讀取舊紀錄…'); try { const list = await this.every(map); if (there()) this.drawOld(map, list, mine); } catch (e) { if (there()) this.drawOld(map, had || [], mine, WHY[e.code] || WHY.offline); }
  }
  sent(run) { return !!this.G.saved.sent[run.id]; }
  say(t) { $('ranksNote').textContent = t; $('ranksNote').hidden = !t; }

  drawOld(map, all, mine, none = '這張圖還沒有舊紀錄。') {
    const world = this.boards(map, all, true), place = new Map(world.flatMap(([, L]) => L.map((r) => [r.id, r.n]))), car = (r) => [el('i'), el('small', spec(r.car).name)], time = (r) => el('time', fmtTime(r.ms / 1000)), at = (r) => el('small', day(r.at), 'day');
    const fill = (box, groups, none, cells, pub) => box.replaceChildren(...(groups.length ? groups.flatMap(([v, L]) => [el('li', v ? `${short(v)} 版結束時　${day(since(after(v, pub)))}` : '更早的版本', 'head'), ...L.map((r) => { const li = row(box.id === 'ranksList' && (this.sent(r) || this.G.runs.all.has(r.id)) ? 'new' : '', r.car); li.append(el('b', r.n || '－'), ...cells(r)); return li; })]) : [el('li', none, 'none')]));
    fill($('ranksList'), world, none, (r) => [el('span', r.name, 'who'), ...car(r), time(r), at(r)], true); fill($('ranksMine'), this.boards(map, mine), '這張圖還沒有舊紀錄。', (r) => [time(r), ...car(r), el('em', place.get(r.id) ? `全服第 ${place.get(r.id)} 名` : ''), at(r)]);
  }

  draw(list, wait) {
    $('ranksList').replaceChildren(...Array.from({ length: TOP }, (_, i) => { const r = list[i], li = row(!r ? 'none' : this.sent(r) || this.G.runs.all.has(r.id) ? 'new' : '', r?.car); li.append(el('b', i + 1), ...(r ? [el('span', r.name, 'who'), el('i'), el('small', spec(r.car).name), el('time', fmtTime(r.ms / 1000)), el('small', day(r.at), 'day')] : [el('span', '－', 'who')])); return li; }));
    const past = this.G.runs.past(this.map); $('ranksPast').hidden = !past; $('ranksPast').textContent = past ? `另有 ${past} 筆是改版前跑的，在上面的「舊紀錄」。` : '';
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
      const list = await this.top(run.map, true); if (this.rank(list, run) > TOP) { this.paid(run); if (this.page === 'now') this.draw(list); this.choose(null); this.say('剛才有人更快，這筆已經排不進前十名。'); return; }
      const got = await this.submit(run, name); if (this.map === run.map && this.page === 'now') this.draw(got.list); this.choose(null); this.say(`登榜成功！${name} 是全服第 ${got.n} 名。`); if (run === G.fresh?.run) { $('resPlace').textContent = `已登上全服第 ${got.n} 名。`; $('resSend').hidden = true; } G.audio.pick?.();
      this.settle();
    } catch (e) { this.must = false; this.owed = []; $('ranks').classList.remove('must'); this.say(WHY[e.code] || WHY.offline); } finally { ok.disabled = false; } // without a connection the run is let go: the only way past the board
  }

  // Runs travel from the version on Claude to the public site in the part of the address that is never sent to a server.
  get behind() { return !WEB && short(outside) !== short(NOW); } // the public site does not know the runs of this version yet, so they stay here until it does
  link() { const list = this.G.runs.kept().filter((r) => !this.behind || counted(r.map, r.car, r.v)[0] <= outside).map((r) => [r.id, r.map, r.ms, r.car, r.v, r.place, r.at]); return SITE + (list.length ? '#runs=' + pack(list) : ''); }
  async arrive() { // called when the menu shows; only the first time can bring anything
    const h = globalThis.location?.hash || ''; if (this.owed.length) { this.G.saved.who ? this.settle() : this.demand(); return; } if (!WEB || !h.startsWith('#runs=')) return; history.replaceState(null, '', location.pathname + location.search); let got = null;
    try { got = this.G.runs.bring(unpack(h.slice(6)).map(([id, map, ms, car, v, place, at]) => ({ id, map, ms, car, v, place, at }))); } catch (e) { /* a damaged link */ }
    const best = this.G.runs.best().filter((r) => BOARDS[r.map]), here = this.G.opt.diff; await this.open(best.some((r) => r.map === here) ? here : best[0]?.map || here); if (this.on) this.say(!got ? '連結裡的紀錄讀不出來，請回 Claude 版再按一次連結。' : !got.now && !got.old ? '這些紀錄先前已經帶過來了。' : (got.now ? `已帶來 ${got.now} 筆紀錄，選一筆按「上傳」就能登榜。` : '') + (got.old ? `${got.now ? '另外' : '已'}帶來 ${got.old} 筆改版前的，在「舊紀錄」。` : ''));
  }
}

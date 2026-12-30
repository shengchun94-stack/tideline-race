// The versions of the game, oldest first; the last line is the one in force. One number counts for everything, A.B.C:
//   A  a major version: driving itself is different. 2: a slide keeps its circle at any speed
//   B  runs from before can no longer be compared: a car's numbers, the rules of the slide, a road or its machines changed, or a map came in
//   C  a small change. Every run still counts
// One line: the number, since when it was live, what changed, and the marks that came with it: of a car (the hash part of stamp in records.js) or of a map (its letter in LAID there). A run carries the mark of its car and of its road, which tells the versions it counted in.
// Change PERF, SPENT, WAKES or LAW in vehicle.js, or LAID in records.js, and a line with a new A or B has to be added here: tools/check.mjs stops the public site from being built without it.
export const VERSIONS = [
  ['1.0.0', '2026-12-25T12:05:31Z', '開始保存紀錄', { fin: '130o15n', tide: 'old', crest: '1a9cpid', squall: 'old', rally: 'old', easy: '', normal: '', hard: '' }],
  ['1.1.0', '2026-12-25T13:52:49Z', '驟雨：起步推力 133 改 1000，極速加成 112 改 200，持續 5.4 秒改 4 秒', { squall: 'midois' }],
  ['1.2.0', '2026-12-25T15:39:19Z', '回瀾：覺醒後 0 到 200 從 2.7 秒變 2.3 秒，過彎時速 207 變 217', { rally: '19cye4' }],
  ['1.3.0', '2026-12-25T16:12:31Z', '赤潮：每秒自動集氣提高到 15%，甩尾集氣 0.88 倍改 0.44 倍', { tide: 'pwo5hv' }],
  ['1.4.0', '2026-12-25T16:21:34Z', '赤潮：每秒自動集氣 15% 改 10%', { tide: '172hf6u' }],
  ['1.5.0', '2026-12-25T16:38:36Z', '赤潮：每秒自動集氣 10% 改 5%', { tide: 'r93waa' }],
  ['1.6.0', '2026-12-26T01:29:19Z', '白浪：甩尾掉速 100% 改 40%，時速降到 200 就不再掉', { crest: '130wwo2' }],
  ['1.7.0', '2026-12-26T01:45:14Z', '白浪：甩尾掉速 40% 改 20%。赤潮：甩尾掉速 100% 改 130%', { tide: '1egl0cy', crest: '1lpt9d0' }],
  ['1.8.0', '2026-12-26T02:21:39Z', '赤潮：每秒自動集氣 5% 改 7%', { tide: '1s367dc' }],
  ['1.9.0', '2026-12-26T08:10:30Z', '新地圖：霧鳴嶺', { pass: '' }],
  ['1.10.0', '2026-12-26T10:43:16Z', '新地圖：白鹽灘', { drill: '' }],
  ['1.11.0', '2026-12-26T10:55:54Z', '白鹽灘：彎道之間的直線拉長', { drill: 'b' }],
  ['1.12.0', '2026-12-26T15:30:17Z', '回瀾：覺醒後集氣 1.62 倍改 1.80 倍，0 到 200 從 2.3 秒變 2.0 秒', { rally: 'd4zueb' }],
  ['1.13.0', '2026-12-27T01:44:21Z', '白鹽灘：第三段重做', { drill: 'c' }],
  ['1.14.0', '2026-12-27T02:25:53Z', '新地圖：鏽錨灣', { dock: '' }],
  ['1.15.0', '2026-12-27T04:59:54Z', '赤潮：每秒自動集氣 7% 改 5%，甩尾集氣 0.44 倍改 0.75 倍。鏽錨灣：機關增加到 47 個，撞上不會讓開', { tide: '3pt0hc', dock: 'b' }],
  ['1.16.0', '2026-12-27T11:00:00Z', '鏽錨灣：撞到的機關會飛走，幾乎不掉速，連撞給更多能量', { dock: 'c' }],
  ['1.17.0', '2026-12-28T03:43:00Z', '新地圖：再睡五分鐘。鏽錨灣：護欄恢復會掉速，貼著機關閃過有獎勵，撞上掉速', { nap: '', dock: 'd' }],
  ['2.0.0', '2026-12-29T15:12:00Z', '所有車：甩尾和煞甩的半徑固定，不受車速影響；甩尾時撞護欄只掉速', { fin: 'epl0n9', tide: '1xwcvou', crest: '1qiks56', squall: '8bxyyi', rally: 'uwolml' }],
  ['2.0.1', '2026-12-29T16:09:00Z', '連線對決的成績列入紀錄與排行榜；舊紀錄標上當時的名次', {}],
  ['2.1.0', '2026-12-30T07:24:00Z', '所有車：甩尾要稍微提早入彎，輪胎滑一段才咬住；煞甩的彎中時速從約 140 降到約 105，車速低也能啟動', { fin: 'epl0o4', tide: '1xwcvnz', crest: '1qiks4b', squall: '8bxyxn', rally: 'uwoljw' }],
];
// The version the public site has. When an update must not go there yet, leave the older number here: tools/public.py builds that site only when this is the last number above.
// Once it may, that line's date has to become the moment it goes public, because on the shared ranking the version before it ends only there. The version on Claude has to be updated together with it, or its ranking window goes on saying that the public site is behind.
export const PUBLIC = '2.1.0';

export const NOW = VERSIONS.length; // the place in the list of the version in force
export const full = (n) => VERSIONS[n - 1]?.[0] || '', short = (n) => full(n).split('.').slice(0, 2).join('.'); // A.B.C, and A.B, which is all that matters to a run
export const outside = VERSIONS.findIndex(([v]) => v === PUBLIC) + 1; // the same for the public site

const last = (key, n) => { while (n--) { const m = VERSIONS[n][3][key]; if (m !== undefined) return m; } }; // the mark of a car or a map in version n
export const since = (n) => VERSIONS[n - 1]?.[1] || '~'; // when version n went live. '~' comes after every date: the version after the last one has not come yet
export const markAt = (map, car, n) => { const c = last(car, n), r = last(map, n); return c === undefined || r === undefined ? '' : c + r; }; // what a run on this map with this car carried in version n. Empty: there was no such car or map yet
export function counted(map, car, v) { // the first and the last version that a run with this mark counted in. [0, 0]: older than this list
  let a = 0, b = 0; for (let n = 1; n <= NOW; n++) if (markAt(map, car, n) === v) { a ||= n; b = n; } return [a, b];
}
export function retired(map, car, from) { // the marks of this car on this map that were in force after that date and are no longer
  const now = markAt(map, car, NOW), out = new Set(); for (let n = 1; n < NOW; n++) { const v = markAt(map, car, n); if (v && v !== now && since(n + 1) > from) out.add(v); } return [...out];
}

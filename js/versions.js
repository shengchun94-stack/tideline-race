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
  ['2.2.0', '2026-12-30T10:28:00Z', '平衡調整。驟雨：強勢期 60 秒改 30 秒，45 秒後回到一般水準，後期極速 294 改 310。蒼鰭：極速 312 改 328、噴射極速 375 改 400、甩尾集氣 1 倍改 1.4 倍、甩尾半徑 85 改 78 公尺。回瀾：前期極速 302 改 316、每秒自動集氣 0.8% 改 2%。赤潮：極速 344 改 340。白浪：極速 295 改 299、噴射極速 353 改 360', { fin: '18u7enj', tide: '1vagrou', crest: '1lvye3', squall: '11ex7ru', rally: '1sajhlr' }],
  ['2.3.0', '2026-12-31T23:47:00Z', '所有車：重撞護欄掉速加重，直接撞上去不再比煞甩划算；輕擦不變。霧鳴嶺：第三段的六個髮夾彎放寬，半徑 16、17 公尺改 21 公尺，彎中路寬 16 公尺改 18 公尺', { fin: '18u7eq0', tide: '1vagrt5', crest: '1lvy64', squall: '11ex7lp', rally: '1sajhko', pass: 'b' }],
  ['2.3.1', '2027-01-01T00:55:00Z', '配樂重做：五張圖各有自己的曲子，樂器改成預先錄好再播放，負擔約為原本的四分之一', {}],
  ['2.3.2', '2027-01-01T01:03:00Z', '比賽中車子會自動前進，不用一直按住 W；設定裡可以關掉。倒數蓄力仍要自己按', {}],
  ['2.4.0', '2027-01-01T01:30:00Z', '煞甩：入彎時慢慢咬住，約 14 公尺後才轉到最緊，原本一按就轉到最緊。潮港環線沒有煞甩，紀錄照算', { pass: 'c', drill: 'd', dock: 'e', nap: 'b' }],
  ['2.5.0', '2027-01-01T01:48:00Z', '甩尾比較不敏感：輕點方向鍵，車頭擺動的幅度少一半，按住時轉得一樣緊。對手的車改回選單上的顏色；小地圖只分自己和對手；連線房間會自動重試', { fin: '18u7ell', tide: '1vagru0', crest: '1lvy59', squall: '11ex7q4', rally: '1sajhjt' }],
  ['2.6.0', '2027-01-01T02:00:00Z', '煞甩：煞車點一下只觸發，不減速；快速點兩下才減速。潮港環線沒有煞甩，紀錄照算', { pass: 'd', drill: 'e', dock: 'f', nap: 'c' }],
  ['2.7.0', '2027-01-01T02:07:00Z', '煞甩要更早按：滑大約 28 公尺才咬滿（以前 14 公尺），咬滿後轉得再緊一點。潮港環線沒有煞甩，紀錄照算', { pass: 'e', drill: 'f', dock: 'g', nap: 'd' }],
  ['2.8.0', '2027-01-01T04:33:00Z', '煞甩的軌跡變尖：進彎較直，按住方向鍵時彎心收得很緊，出彎再拉直。白鹽灘的髮夾彎改成尖的，不再是一整圈圓弧。潮港環線紀錄照算', { pass: 'f', drill: 'g', dock: 'h', nap: 'e' }],
  ['2.9.0', '2027-01-01T04:43:00Z', '煞甩一飄起來就掉速，前面直滑的那段縮短；白鹽灘的橘色提示移近彎道。兩台頂尖對手照比例放慢。潮港環線紀錄照算', { pass: 'g', drill: 'h', dock: 'i', nap: 'f' }],
  ['2.9.1', '2027-01-01T05:54:00Z', '白鹽灘：路面顏色改成甩尾的範圍，踏上橘色就煞甩、踏上青色就甩尾，顏色結束就放開', {}],
  ['2.10.0', '2027-01-01T06:01:00Z', '煞甩在任何彎都能啟動，不再只限急彎：同樣的按法，在哪裡都是同一條弧線。潮港環線照舊，紀錄照算', { pass: 'h', drill: 'i', dock: 'j', nap: 'g' }],
  ['2.11.0', '2027-01-01T06:13:00Z', '煞甩可以從進彎到出彎一直按住煞車、方向鍵和空白鍵：甩尾中煞車不再把車煞停，弧線放寬到過得了髮夾彎；白鹽灘的橘色範圍加長。潮港環線紀錄照算', { pass: 'i', drill: 'j', dock: 'k', nap: 'h' }],
  ['2.11.1', '2027-01-01T09:05:00Z', '煞甩時車頭慢慢橫出去，不再一下子甩過去；路線和車速不變', {}],
  ['2.11.2', '2027-01-01T11:02:00Z', '公開網站更新到和 Claude 版同一個版本；全服舊紀錄的名次照公開網站實際換版的時間算', {}],
  ['2.11.3', '2027-01-01T14:02:00Z', '每台車都有自己的外觀特效：蒼鰭車身有海水流動、快了展開光鰭；赤潮越快燒得越紅；白浪甩尾捲起發光的浪；回瀾覺醒後全身發光、照亮四周。只改外觀，紀錄照算', {}],
  ['2.11.4', '2027-01-01T14:40:00Z', '特效改自然：白浪的水霧跟著甩尾幅度、回瀾和赤潮不再像霧、蒼鰭的光鰭只在噴射時長出來', {}],
  ['2.11.5', '2027-01-01T15:18:00Z', '赤潮噴射不再在路上留紅痕；白浪煞甩有自己的水花；蒼鰭車身改成較深的海藍', {}],
];
// The version the public site has. When an update must not go there yet, leave the older number here: tools/public.py builds that site only when this is the last number above.
// Once it may, that line's date has to become the moment it goes public, because on the shared ranking the version before it ends only there. The version on Claude has to be updated together with it, or its ranking window goes on saying that the public site is behind.
export const PUBLIC = '2.11.5';
// The versions only the one on Claude ever had, as [first, last]. On the shared ranking the version before them stayed in force until the one after them. Add a pair whenever the public site skips some.
const SKIPPED = [['2.2.0', '2.11.1']];

export const NOW = VERSIONS.length; // the place in the list of the version in force
export const full = (n) => VERSIONS[n - 1]?.[0] || '', short = (n) => full(n).split('.').slice(0, 2).join('.'); // A.B.C, and A.B, which is all that matters to a run
export const outside = VERSIONS.findIndex(([v]) => v === PUBLIC) + 1; // the same for the public site

const nth = (v) => VERSIONS.findIndex((q) => q[0] === v) + 1, gaps = SKIPPED.map((p) => p.map(nth));
export const shared = (n) => !gaps.some(([a, b]) => n >= a && n <= b); // was version n ever on the public site
export const after = (n, pub) => { do n++; while (pub && !shared(n)); return n; }; // the version that took the place of n; pub: on the public site

const last = (key, n) => { while (n--) { const m = VERSIONS[n][3][key]; if (m !== undefined) return m; } }; // the mark of a car or a map in version n
export const since = (n) => VERSIONS[n - 1]?.[1] || '~'; // when version n went live. '~' comes after every date: the version after the last one has not come yet
export const markAt = (map, car, n) => { const c = last(car, n), r = last(map, n); return c === undefined || r === undefined ? '' : c + r; }; // what a run on this map with this car carried in version n. Empty: there was no such car or map yet
export function counted(map, car, v) { // the first and the last version that a run with this mark counted in. [0, 0]: older than this list
  let a = 0, b = 0; for (let n = 1; n <= NOW; n++) if (markAt(map, car, n) === v) { a ||= n; b = n; } return [a, b];
}
export function retired(map, car, from) { // the marks of this car on this map that were in force on the public site after that date and are no longer
  const now = markAt(map, car, NOW), out = new Set(); for (let n = 1; n < NOW; n++) { const v = markAt(map, car, n); if (shared(n) && v && v !== now && since(after(n, true)) > from) out.add(v); } return [...out];
}

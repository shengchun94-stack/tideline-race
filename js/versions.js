// Every set of numbers a car has had since runs are kept, and every time the road of a map was laid anew, oldest first. The last line is the one in force.
// One line: the mark it leaves in a run's fingerprint (stamp in records.js), since when it was live, and what it was like. The ranking's page of old runs tells from this which version a run was driven on.
// Change PERF, SPENT, WAKES or LAW in vehicle.js, or LAID in records.js, and a line has to be added here: tools/check.mjs stops the public site from being built without it.
const FROM = '2026-12-25T12:05:31Z'; // runs are kept since then
const SLIDE = '2026-12-29T15:12:00Z', FIXED = '甩尾和煞甩的半徑固定，不受車速影響；甩尾時撞護欄只掉速'; // LAW 2 in vehicle.js: a change for all cars at once
export const CARS = {
  fin: [
    ['130o15n', FROM, '最初的數據'],
    ['epl0n9', SLIDE, FIXED],
  ],
  tide: [
    ['old', FROM, '每秒自動集氣 0.8% 到 3%，甩尾集氣 0.88 倍，甩尾掉速 100%'],
    ['pwo5hv', '2026-12-25T16:12:31Z', '每秒自動集氣 15%，甩尾集氣 0.44 倍，甩尾掉速 100%'],
    ['172hf6u', '2026-12-25T16:21:34Z', '每秒自動集氣 10%，甩尾集氣 0.44 倍，甩尾掉速 100%'],
    ['r93waa', '2026-12-25T16:38:36Z', '每秒自動集氣 5%，甩尾集氣 0.44 倍，甩尾掉速 100%'],
    ['1egl0cy', '2026-12-26T01:45:14Z', '每秒自動集氣 5%，甩尾集氣 0.44 倍，甩尾掉速 130%'],
    ['1s367dc', '2026-12-26T02:21:39Z', '每秒自動集氣 7%，甩尾集氣 0.44 倍，甩尾掉速 130%'],
    ['3pt0hc', '2026-12-27T04:59:54Z', '每秒自動集氣 5%，甩尾集氣 0.75 倍，甩尾掉速 130%'],
    ['1xwcvou', SLIDE, FIXED],
  ],
  crest: [
    ['1a9cpid', FROM, '甩尾掉速 100%'],
    ['130wwo2', '2026-12-26T01:29:19Z', '甩尾掉速 40%，時速降到 200 就不再掉'],
    ['1lpt9d0', '2026-12-26T01:45:14Z', '甩尾掉速 20%，時速降到 200 就不再掉'],
    ['1qiks56', SLIDE, FIXED],
  ],
  squall: [
    ['old', FROM, '起步推力 133，極速加成 112，持續 5.4 秒'],
    ['midois', '2026-12-25T13:52:49Z', '起步推力 1000，極速加成 200，持續 4 秒'],
    ['8bxyyi', SLIDE, FIXED],
  ],
  rally: [
    ['old', FROM, '覺醒後集氣 1.62 倍，0 到 200 要 2.7 秒，過彎時速 207'],
    ['19cye4', '2026-12-25T15:39:19Z', '覺醒後集氣 1.62 倍，0 到 200 要 2.3 秒，過彎時速 217'],
    ['d4zueb', '2026-12-26T15:30:17Z', '覺醒後集氣 1.80 倍，0 到 200 要 2.0 秒，過彎時速 217'],
    ['uwolml', SLIDE, FIXED],
  ],
};
export const ROADS = { // maps that are not listed still have their first road
  drill: [['', '2026-12-26T10:43:16Z', '最初的路線'], ['b', '2026-12-26T10:55:54Z', '彎道之間的直線拉長'], ['c', '2026-12-27T01:44:21Z', '第三段重做']],
  dock: [['', '2026-12-27T02:25:53Z', '機關 30 個，閘門和擺錨會讓開'], ['b', '2026-12-27T04:59:54Z', '機關 47 個，撞上不會讓開'], ['c', '2026-12-27T11:00:00Z', '撞到的機關會飛走，幾乎不掉速，連撞給更多能量'], ['d', '2026-12-28T03:43:00Z', '護欄恢復會掉速，貼著機關閃過有獎勵，撞上掉速']],
  nap: [['', '2026-12-28T03:43:00Z', '最初的路線']],
};
const ONE = [['', FROM, '']], roads = (map) => ROADS[map] || ONE, from = (a, b) => (a[1] > b[1] ? a[1] : b[1]), to = (list, i) => list[i + 1]?.[1] || '~'; // '~' comes after every date

export function edition(map, car, v) { // which version of the car and of the road a run was driven on, counted from 1. 0: older than this list
  const C = CARS[car] || [], R = roads(map); for (let r = R.length; r--; ) for (let c = C.length; c--; ) if (C[c][0] + R[r][0] === v) return { car: c + 1, road: r + 1 }; return { car: 0, road: 0 };
}
export function retired(map, since) { // [car, mark] of every pair of car and road that was in force on this map after that date and is no longer
  const R = roads(map); return Object.entries(CARS).flatMap(([car, C]) => C.flatMap((c, i) => R.flatMap((r, j) => { const end = to(C, i) < to(R, j) ? to(C, i) : to(R, j); return end !== '~' && end > since && from(c, r) < end ? [[car, c[0] + r[0]]] : []; })));
}

// The storm's script: weather, sea level, set pieces, radio calls, the wave chase, the leap and the finish.
import * as THREE from 'three';
import { U, COMMON } from './gfx.js';
import { W } from './ocean.js';
import { pathA, pathB, pathP, pathT, pathD, pathN, RUNS, Z, BRIDGE } from './track.js';
import { MOON } from './nap.js';
import { SECTIONS } from './napplay.js';
import { WORKS } from './works.js';
import { cur, blendLook, applyLook } from './looks.js';
import { clamp, lerp, damp, smooth, curve, rng, noise2, fmtTime } from './util.js';
import { ADD } from './fx.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const KX = 0.3746; // wave travel, x part: bridge metres to true distance
const waveC = curve([[0, -4300], [900, -3300], [1850, -2050], [2260, -1720], [2600, -1380], [3100, -960], [3300, -775], [3450, -645], [3600, -552], [3706, -487]]);
const WAVE_MIN = { easy: 30, normal: 46, hard: 60 };
const GAP = { easy: [175, 105], normal: [150, 78], hard: [128, 58] };

// Breakers that burst over the wall as the player arrives: distance, side, power.
const BREAK = [[1405, 1, 0.8], [1520, 1, 0.7], [2790, 1, 1], [2838, -1, 0.9], [2905, 1, 1.15], [2968, -1, 1], [3032, 1, 1.2], [3085, -1, 1], [3150, 1, 1.1]];

export class Director {
  constructor(g) { this.g = g; this.R = rng(4242); this.p = V3(0, 0, 0); this.l = V3(0, 0, 0); this.orbs(); this.pads(); this.reset(); }

  orbs() { // glowing pearls left on the bay floor
    const P = [], run = (s0, n, ds, f) => { for (let i = 0; i < n; i++) P.push([s0 + i * ds, f(i / Math.max(1, n - 1))]); };
    run(3800, 7, 13, (t) => lerp(-5, 5, t)); run(3935, 7, 13, (t) => 5 * Math.sin(t * 6.3)); run(4065, 6, 13, () => 4.5); run(4190, 8, 14, (t) => lerp(-6, 6, t)); run(4345, 5, 13, (t) => lerp(5, 0, t)); run(4585, 7, 13, (t) => lerp(6, -5, t)); run(4730, 7, 13, (t) => -5 * Math.cos(t * 5));
    this.orb = P.map(([s, d]) => { const c = pathB.at(s, d, {}); return { s, d, x: c.x, y: c.y + 1.1, z: c.z, on: true, t: 0 }; });
const geo = new THREE.IcosahedronGeometry(0.7, 4), mat = new THREE.ShaderMaterial({ uniforms: U, toneMapped: false,
      vertexShader: 'varying vec3 vN, vP; varying float vI; void main(){ vec4 w = instanceMatrix * vec4(position, 1.); vP = w.xyz; vI = float(gl_InstanceID); vN = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${COMMON} varying vec3 vN, vP; varying float vI; void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float nv = clamp(dot(N, V), 0., 1.), rim = pow(1. - nv, 2.6), t = uTime * .55 + vI * 2.4;
        vec3 q = refract(-V, N, .72); float an = atan(q.z, q.x) * .159, sw = texture2D(uNoise, vec2(an * 2. + t * .05, q.y * .55 - t * .11)).a, sw2 = texture2D(uNoise, q.xy * .32 + vec2(t * .07, -t * .05)).b; // two layers of light turning inside the glass
        float vein = smoothstep(.52, .86, sw) * .8 + smoothstep(.62, .95, sw2) * .7, core = pow(nv, 5.) * (.75 + .25 * sin(uTime * 3. + vI));
        vec3 R = reflect(-V, N), c = mix(vec3(.004, .055, .062), vec3(.010, .17, .17), nv) + vec3(.10, 1.05, .92) * vein * (.35 + .65 * nv) + vec3(.55, 2.7, 2.35) * core + vec3(.30, 1.55, 1.40) * rim;
        c += skyGrad(normalize(vec3(R.x, abs(R.y), R.z))) * (.05 + .7 * pow(1. - nv, 4.)) + uSunCol * pow(max(dot(R, uSunDir), 0.), 240.) * 1.6; gl_FragColor = vec4(atmos(min(c, vec3(6.)), vP), 1.); }` });
    this.orbM = new THREE.InstancedMesh(geo, mat, P.length); this.orbM.frustumCulled = false; this.g.scene.add(this.orbM);
    const hg = new THREE.PlaneGeometry(2, 2); this.orbH = new THREE.InstancedMesh(hg, new THREE.ShaderMaterial({ uniforms: U, ...ADD,
      vertexShader: 'varying vec2 vQ; varying float vK; void main(){ vec4 o = instanceMatrix * vec4(0., 0., 0., 1.); vK = instanceMatrix[1][1]; vQ = vec2(position.x * 1.9, position.y * 3.1 + 1.5); vec4 m = viewMatrix * o; m.xy += vec2(vQ.x, vQ.y) * vK; m.z += .2; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vQ; varying float vK; uniform float uTime; void main(){ float r = length(vQ) / 1.6, g = exp(-r * r * 3.2) * .30, b = exp(-vQ.x * vQ.x * 22.) * smoothstep(4.6, .4, vQ.y) * smoothstep(-.4, .5, vQ.y) * .20; float e = smoothstep(1.6, 1.1, length(vQ * vec2(1., .36))); gl_FragColor = vec4(vec3(.16, 1., .88) * (g * e + b) * vK, 0.); }` }), P.length); this.orbH.instanceMatrix = this.orbM.instanceMatrix; this.orbH.frustumCulled = false; this.orbH.renderOrder = 28; this.g.scene.add(this.orbH);
  }
  pads() { // emergency boost strips painted on the deck before the broken span
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const c = cv.getContext('2d'); c.strokeStyle = '#fff'; c.lineWidth = 34; c.lineJoin = 'miter'; for (let i = -1; i < 3; i++) { c.beginPath(); c.moveTo(i * 96 + 6, 10); c.lineTo(i * 96 + 74, 128); c.lineTo(i * 96 + 6, 246); c.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = THREE.RepeatWrapping; const geo = new THREE.PlaneGeometry(26, 15, 12, 1); geo.rotateX(-Math.PI / 2);
    this.pad = [-478, -405, -332].map((x) => { const m = new THREE.Mesh(geo.clone(), new THREE.ShaderMaterial({ ...ADD, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uTime: U.uTime, map: { value: tex } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uTime; uniform sampler2D map; varying vec2 vU; void main(){ float a = texture2D(map, vec2(vU.x * 2. - uTime * 2.4, vU.y)).a; float e = smoothstep(0., .12, vU.x) * smoothstep(1., .88, vU.x); gl_FragColor = vec4(vec3(1., .27, .05) * a * e * (1.7 + .8 * sin(uTime * 9. - vU.x * 5.)), 0.); }' })); m.frustumCulled = false; m.visible = false; m.position.set(x, 0, 0); this.g.scene.add(m); return { x, m, used: false }; });
  }

  reset() {
    const { world, bridge, sp } = this.g;
    Object.assign(this, { todo: [], t: 0, lookA: 'storm', lookB: 'storm', lookT: 1, lookDur: 1, envT: 0, sea: 0, seaTo: 0, seaRate: 1.4, c: -4300, gapX: 0, vx: 0, waveOn: false, grow: 1, stage: 0, quake: 0, power: 1, alarm: 0, bolt: 5, light: 0, lightT: -1, gateY: world.gate.open, gateV: 0, launched: false, opened: false, jumped: false, padsOn: false, fails: this.fails || 0, brk: new Set(), said: new Set(), check: null, fail: null, orbN: 0, finT: -1, shut: false, slam: 0, slow: 1, beam: 0, lapSeen: -1, tr: [], tun: 0, siren: 0, flick: 0 });
    bridge.reset(); sp.ship.reset(); sp.wave.set(-9000, -34, false); sp.over.set(0, 0); sp.bars.set(false); this.g.road.cutOpen(false); world.gate.slab.position.y = world.gate.open; world.light.group.rotation.set(0, 0, 0); if (this.lightY === undefined) this.lightY = world.light.group.position.y; world.light.group.position.y = this.lightY; world.light.group.visible = true;
    this.orb.forEach((o) => { o.on = true; o.t = 0; }); this.orbM.visible = this.orbH.visible = false; this.pad.forEach((p) => { p.used = false; p.m.visible = false; });
    U.uSea.value = 0; U.uBeam.value = 1; U.uAlarm.value = 0; U.uPower.value = 1; U.uIce.value = RUNS[this.g.diff] === pathN ? 0.15 : 1; world.board.set('潮港環線', '第一圈　暴風警報', '#7ff3e4'); this.slow = 1; const W = RUNS[this.g.diff]; if (W === pathD) U.uSea.value = -0.6; /* sheltered water: no crest may reach the floor of the dry dock */ this.marks = []; this.bend = null; U.uSunDir.value.set(...(W === pathT ? [0.55, 0.62, 0.42] : W === pathD ? [-0.86, 0.2, 0.34] : W === pathN ? MOON : W ? [0.891, 0.276, -0.36] : [0.86, 0.14, -0.46])).normalize(); if (W) { U.uBeam.value = 0; U.uSea.value = W === pathD ? 0 : W === pathN ? 285 : W.y[45] - 40; } this.g.hill.sea.set(0, false); U.uMoon.value = 0; this.g.nap.show(W === pathN); if (W === pathP) { U.uCloudTop.value.setRGB(0.235, 0.295, 0.390); this.g.hill.mist(60); } if (W === pathP || W === pathN) U.uMoon.value = 1; this.look(W === pathT ? 'noon' : W === pathD ? 'dusk' : W === pathN ? 'dream' : W ? 'moon' : 'storm', 0.01); this.applyLook(1); this.env();
  }
  env() { this.g.sky.updateEnv(); this.envT = 0; }
  look(to, dur) { this.lookA = this.lookB; this.lookB = to; this.lookT = 0; this.lookDur = dur; }
  applyLook(dt) { if (this.lookT < 1) { this.lookT = Math.min(1, this.lookT + dt / this.lookDur); this.envDirty = true; } blendLook(this.lookA, this.lookB, smooth(0, 1, this.lookT)); applyLook(this.g.sun, this.g.scene, this.g.post.g); this.envT += dt; if (this.envDirty && (this.envT > 1.6 || (this.lookT >= 1 && this.envT > 0.4))) { this.env(); if (this.lookT >= 1) this.envDirty = false; } }
  once(k) { if (this.said.has(k)) return false; this.said.add(k); return true; }
  say(k, who, text, dur = 3.6, delay = 0) { if (this.once(k)) this.g.ui.say(who, text, dur, delay); }
  strike(x, y, z, p = 1) { const g = this.g, soft = g.opt.flash ? 1 : 0.25; g.sky.strike(x, y, z, p * soft); const d = Math.hypot(x - g.cam.position.x, z - g.cam.position.z); g.audio.thunder(d, p); if (d < 160) g.rig.kick(0.5); }
  later(sec, fn) { this.todo.push([this.t + sec, fn]); }
  shake(p, dur) { this.quake = Math.max(this.quake, p); this.quakeT = dur; }

  // -- lap hooks -------------------------------------------------------------
  onLap(n) { // n: 0,1,2 laps now running
    const { ui, world, sp, audio, music } = this.g; this.lapSeen = n;
    if (n === 1) {
      ui.banner('海水急退', '第二圈　大橋封閉，改走海床', 'ebb'); this.shake(0.75, 3.2); audio.quake(3.4, 0.9); this.seaTo = -34; this.look('ebb', 24); sp.bars.set(true); this.later(6, () => this.g.road.cutOpen(true)); this.orbM.visible = true; world.board.set('大橋封閉', '改走海床　前方右側下切', '#ffb35c'); music.set('lap2');
      this.say('ebb1', '控制台', '整片海都在往外退。大橋封閉，所有車輛改走海床。', 4.4, 2.6);
    }
    if (n === 2) {
      ui.banner('海嘯來襲', '最後一圈　衝回潮汐閘門內', 'wrath'); this.shake(1, 4); audio.quake(4.4, 1.1); this.look('wrath', 13); sp.bars.set(false); this.later(6, () => this.g.road.cutOpen(false)); this.siren = 1; this.waveOn = true; this.c = waveC(0); world.board.set('海嘯警報', '大橋重新開放　立即撤離', '#ff5a36'); music.set('lap3'); this.flick = 3.4;
      this.say('w1', '控制台', '偵測到海嘯！閘門只能再撐一圈，衝回來！', 4.2, 2.4);
    }
  }

  // -- the training ground: a word on every bend ------------------------------
  coach(P, ui, dt) {
    const p = pathT, i = this.marks.length, b = p.bends[i]; if (!b || P.s < b.s0 - 75) return; const q = (this.bend ||= { slide: 0, brake: 0, wall: 0, in: 0, hook: 0 });
    if (P.input.brake > 0.3) q.brake += dt; if (P.evs.includes('wall') && P.hit > 0.25 && !q.wall++) q.in = P.d * b.k > 0; /* the first blow tells what went wrong: against the inner rail it was turned too much, not too late */ if (P.s > b.s0 - 12) { if (P.dr) q.slide += dt; if (P.hook) q.hook += dt; }
    if (P.s < b.s1 + 9) return; const gas = b.how === 'gas', ok = !q.wall && q.slide > 0.3 && (gas ? q.brake < 0.12 : q.hook > 0.3);
    const t = q.wall ? (q.in ? '碰到內側護欄，方向鍵放輕一點' : gas ? '碰到外側護欄，一踏上青色就要甩' : '碰到外側護欄，一踏上橘色就要甩') : q.slide <= 0.3 ? (gas ? '沒有甩尾，踏上青色就按空白鍵' : '沒有甩尾，踏上橘色就按住煞車、方向鍵和空白鍵') : ok ? (gas ? '漂亮的油門甩尾' : '漂亮的煞車甩尾') : gas ? '甩得好，這種彎不必煞車' : '這種彎要先踩煞車再甩尾';
    this.marks.push(ok); this.bend = null; ui.pop(`第 ${i + 1} 彎　${t}　出彎 ${Math.round(P.v * 3.6)}`);
  }
  // -- the mountain and the training ground ----------------------------------
  hill(dt, real) {
    const g = this.g, { player: P, rig, audio, music, ui } = g, p = RUNS[g.diff], flat = p === pathT, dock = p === pathD, nap = p === pathN, s = P.s; this.t += dt; if (this.todo.length) { const due = this.todo.filter((q) => q[0] <= this.t); if (due.length) { this.todo = this.todo.filter((q) => q[0] > this.t); due.forEach((q) => q[1]()); } }
    this.applyLook(dt); this.tun = this.hull = this.quake = 0; g.ts = 1; g.sun.intensity = cur.sunI; U.uPower.value = 1; U.uAlarm.value = 0; if (!dock && !nap) U.uSea.value = damp(U.uSea.value, P.y - 40, 0.7, dt); if (!dock && !flat && !nap) g.hill.mist(g.state === 'intro' ? [4350, 1300, 60][Math.max(0, g.shotN)] : s, g.state === 'intro' ? undefined : dt); // the mist lies a little below the car, all the way down; the dockyard stands in the real sea
    if (g.state === 'race') {
      if (P.lap > this.lapSeen && P.lap < 3) { const n = (this.lapSeen = P.lap); if (n) { ui.pop(`第${'一二'[n - 1]}段 ${fmtTime(P.laps[n - 1] ?? 0)}`); ui.banner(...(nap ? SECTIONS : flat ? [['第二段　煞車甩尾', '踏上橘色就煞甩，橘色結束就放開', 'wrath'], ['第三段　實戰', '正常賽道，兩種甩尾都用得到', 'ebb']] : dock ? [['第二段　貨櫃巷', '路窄，車會擠在一起', 'ebb'], ['第三段　船塢口', '開進船塢，再飛越斷橋', 'wrath']] : [['第二段　千迴', '連續彎一個接一個，看遠一點', 'ebb'], ['第三段　落谷', '髮夾連環，先煞車再甩尾', 'wrath']])[n - 1]); music.set(n === 1 ? 'lap2' : 'lap3'); } }
      if (flat) { this.coach(P, ui, dt); if (s > p.start + 30 && s < p.start + 200) this.say('d1', '控制台', '青色路面就是甩尾的範圍：一踏上就按住空白鍵，青色結束就放開。油門一直踩住。', 5.4, 0.4); if (s > p.cuts[0] - 90 && s < p.cuts[0]) this.say('d2', '控制台', '橘色路面就是煞甩的範圍：一踏上就按住煞車、方向鍵和空白鍵，橘色結束再一起放開。', 5.2); if (s > p.cuts[1] - 60 && s < p.cuts[1] + 60) this.say('d3', '控制台', '這一段沒有提示牌。彎大用油門甩，彎急先煞車再甩，自己判斷。', 4.6); if (s > p.end - 300 && this.once('h4')) { ui.hint('最後直線，全力噴射', 2.4); music.set('finish'); } return void this.hum(s, p); }
      if (nap) return void this.hum(s, p); // the dream speaks for itself: napplay.js
      if (dock) { this.yard(s, ui); if (s > p.end - 420 && this.once('h4')) { ui.hint('最後直線，全力噴射', 2.4); music.set('finish'); } return void this.hum(s, p); }
      if (s > p.start + 40 && s < p.start + 300) this.say('h1', '控制台', '髮夾彎：彎道變急前約三個車身，煞車、方向鍵、空白鍵一起按住，車頭轉到出彎方向再一起放開。直角彎晚一點按。', 5.4, 0.8);
      if (s > 800 && this.once('h2')) ui.hint('髮夾彎：先煞車，再甩尾', 2.6);
      p.tricks.forEach((t, i) => { if (s > t - 130 && s < t && this.once('trick' + i)) ui.hint(['假彎：後半段會突然收緊', '假彎：先往左，馬上接右髮夾', '假彎：第二段更緊', '假彎：後半段會突然收緊'][i], 2.6); });
      if (s > p.cuts[1] - 260 && s < p.cuts[1]) this.say('h3', '控制台', '下面是六個連續髮夾，撞護欄會掉很多速度。', 3.8);
      if (s > p.end - 420 && this.once('h4')) { ui.hint('最後直線，全力噴射', 2.4); music.set('finish'); }
    }
    this.hum(s, p);
  }
  yard(s, ui) { // one line for each kind of machine, before the first of it
    const TELL = { belt: '輸送帶：綠色那一側加速，紅色那一側大量集氣', anchor: '擺錨：貼著閃過去，越近集氣越多，撞到會掉速', block: '滑動貨櫃：貼著它磨過去就會集氣', gate: '閘門：走開著的那邊，越貼近門片集氣越多', vent: '蒸氣井：壓到噴發會彈到空中，可以集氣', bridge: '斷橋：直直衝過去，不用煞車', press: '沖壓機：別撞放下來的；亮黃燈的會把你壓扁，扁了跑更快', post: '升降柱：缺口會左右移動，看準穿過去', shift: '橫向滾輪：會把車往旁邊帶，邊滑邊集氣', magnet: '磁力彈弓：亮藍光時靠近它，會把你甩出去', shot: '彈射軌：亮金光時走正中間，直接加速', wagon: '軌道車：搶在它前面或後面過，越近集氣越多' };
    if (s > 940 && s < 1090 && this.once('h2')) ui.hint('髮夾彎：先煞車再甩尾，撞護欄會掉很多速度', 2.8);
    for (const w of WORKS) { const g = w.s - s; if (g > 150) break; if (g < 40 || !TELL[w.kind] || ui.hintT > 0.4) continue; if (this.once('m-' + w.kind)) { ui.hint(TELL[w.kind], 2.6); break; } }
  }
  hum(s, p) { this.g.audio.bed({ rain: 0, sea: p === pathD ? 0.5 : 0, wave: 0, siren: 0, tun: 0, crowd: smooth(170, 20, Math.min(Math.abs(s - p.start), Math.abs(s - p.end))) * (this.g.state === 'menu' ? 0 : 0.8) }); }

  update(dt, real) {
    if (RUNS[this.g.diff]) { this.hill(dt, real); return; }
    const g = this.g, { player: P, cars, sp, bridge, world, fx, rig, audio, music, ui, cam } = g, racing = g.state === 'race' || g.state === 'finish', s = P.s, onA = P.path === pathA; this.t += dt; if (this.todo.length) { const due = this.todo.filter((q) => q[0] <= this.t); if (due.length) { this.todo = this.todo.filter((q) => q[0] > this.t); due.forEach((q) => q[1]()); } }
    this.applyLook(dt);
    // tunnel factor drives light, rain and reverb
    const tunA = onA || s < 2400 ? smooth(Z.tunnel0 - 4, Z.tunnel0 + 16, s) * smooth(Z.tunnel1 + 4, Z.tunnel1 - 16, s) : 0; this.tun = g.state === 'menu' ? 0 : tunA; this.hull = !onA ? smooth(Z.bWreck0 - 6, Z.bWreck0 + 6, s) * smooth(Z.bWreck1 + 8, Z.bWreck1 - 6, s) : 0; g.sun.intensity = cur.sunI * (1 - this.tun) * (1 - 0.6 * this.hull);
    // sea
    const ds = clamp(this.seaTo - this.sea, -this.seaRate * dt, this.seaRate * dt); this.sea += ds; U.uSea.value = this.sea;
    // power
    this.flick = Math.max(0, this.flick - dt); const pw = this.siren && P.lap >= 2 ? 0.36 : 1; this.power = damp(this.power, pw, 1.4, dt); let fl = 1; if (this.flick > 0) fl = noise2(this.t * 11, 3) > -0.05 ? 1 : 0.12; U.uPower.value = this.power * fl; U.uAlarm.value = damp(U.uAlarm.value, this.siren, 1, dt);
    world.wheel(this.t * (this.siren ? 0.4 : 1)); world.light.beam.rotation.y = this.t * 0.55; U.uBeamDir.value.set(Math.cos(this.t * 0.55), 0, -Math.sin(this.t * 0.55));
    sp.bars.update(this.t);
    // idle lightning
    this.bolt -= dt; if (this.bolt <= 0 && cur.uRain > 0.5 && this.tun < 0.5) { const R = this.R, a = Math.atan2(cam.getWorldDirection(this.l).z, this.l.x) + (R() - 0.5) * 1.5, d = 500 + R() * 1500; let x = cam.position.x + Math.cos(a) * d, z = cam.position.z + Math.sin(a) * d; this.strike(x, U.uSea.value, z, 0.55 + R() * 0.5); this.bolt = (P.lap >= 2 ? 3 : 5) + R() * 6; }
    if (this.quakeT > 0) { this.quakeT -= dt; } else this.quake = damp(this.quake, 0, 2, dt);

    if (racing) this.story(dt, real, s, onA);
    // ship and bridge
    sp.ship.update(dt, U.uTime.value); const near = P.lap === 0 ? 0.26 : 0; const sway = P.lap >= 2 && onA && s > Z.hair0 ? smooth(Z.hair0, Z.bridge0 + 120, s) : near * smooth(Z.fork, Z.bridge0 + 100, s) * (onA ? 1 : 0); bridge.sway = damp(bridge.sway, g.state === 'finish' ? 0.6 : sway, 1.5, dt);
    bridge.update(dt, U.uTime.value, this.waveOn && P.lap >= 2 && this.c > -520 ? this.c / KX : -9000);
    for (const [pw2, x, y] of bridge.events) { const d = Math.abs(x - P.x); if (pw2 === 1) { fx.debris(x, y, 0, 5, 13, 1); fx.burst(x, y, 0, 3, 8, 8, [0.3, 0.3, 0.3], 0.4); if (d < 400) rig.kick(0.25); } else if (pw2 === 2) { if (d < 260 && this.R() < 0.5) { fx.debris(x, y, -4, 2, 22, 1.2); rig.kick(0.08); } if (this.once('seg' + Math.floor(x / 40))) audio.crack(d); } else { audio.creak(d); rig.kick(0.6); audio.quake(2, 0.6); if (this.R() < 1) this.strike(x + 30, y, 0, 1); } } bridge.events.length = 0;
    this.wave(dt, s, onA);
    // lighthouse falls as the wave reaches it
    if (this.waveOn && this.lightT < 0 && this.c > -424) { this.lightT = 0; audio.crack(120); this.say('lh', '控制台', '燈塔沒了！不要回頭！', 2.6); } if (this.lightT >= 0 && this.lightT < 6) { this.lightT += dt; const a = Math.min(1.5, 0.16 * this.lightT * this.lightT); const G = world.light.group; G.rotation.set(a * 0.9, 0, -a * 0.35); G.position.y = this.lightY - Math.max(0, a - 0.4) * 34; if (a > 1.45) G.visible = false; U.uBeam.value = Math.max(0, 1 - this.lightT * 2.4); }
    // gate
    const G = world.gate; if (this.finT >= 0 && !this.shut) { const late = this.late(); G.slab.position.y = damp(G.slab.position.y, 39.6, 3, dt); if (!late.length || this.finT > 2.6) { this.shut = true; for (const c of cars) if (c !== P && !c.net && !c.out && !c.done) { c.lag = this.behind(c); c.out = true; c.dnf = '沒趕上閘門'; } } } // the gate waits for everyone close behind
    if (this.shut) { if (G.slab.position.y > G.shut) { this.gateV += 62 * dt; G.slab.position.y = Math.max(G.shut, G.slab.position.y - this.gateV * dt); if (G.slab.position.y === G.shut) { rig.kick(0.9); audio.impact(1.3, true); fx.sparks(1, 34.4, -6, 6, 0, 26, 6); fx.sparks(1, 34.4, 6, 6, 0, 26, 6); } } } else if (this.waveOn && onA && P.x > BRIDGE.gap1 && P.x < 4 && s > Z.bridge1 - 40) G.slab.position.y = damp(G.slab.position.y, lerp(G.open, 41.5, clamp((P.x + 140) / 135)), 8, dt);
    // orbs
    this.orbH.visible = this.orbM.visible; if (this.orbM.visible) { const o3 = (this._o ||= new THREE.Object3D()); this.orb.forEach((o, i) => { if (o.on && !onA && g.state === 'race' && Math.abs(o.s - s) < 3.8 && Math.abs(o.d - P.d) < 2.5 && P.y < o.y + 2) { o.on = false; o.t = 0.26; o.ox = o.x - P.x; o.oy = o.y - P.y; o.oz = o.z - P.z; P.energy = Math.min(1, P.energy + 0.11); this.orbN++; audio.orb(this.orbN); fx.pick(o.x, o.y, o.z, Math.cos(P.psi) * P.v, Math.sin(P.psi) * P.v); } if (!o.on) o.t = Math.max(0, o.t - dt); const k = o.on ? 1 : o.t / 0.26; if (o.on || !o.t) o3.position.set(o.x, o.y + Math.sin(this.t * 2.4 + i) * 0.14, o.z); else o3.position.set(P.x + o.ox * k, P.y + 0.6 + (o.oy - 0.6) * k, P.z + o.oz * k); /* drawn into the car */ o3.scale.setScalar(Math.max(0.0001, k * smooth(1.5, 9, Math.hypot(o.x - cam.position.x, o.z - cam.position.z)))); o3.updateMatrix(); this.orbM.setMatrixAt(i, o3.matrix); }); this.orbM.instanceMatrix.needsUpdate = true; if (P.lap >= 2) this.orbM.visible = false; }
    // sound bed
    const wd = this.waveOn ? Math.max(0, this.dist) : 99999; audio.bed({ rain: cur.uRain * (1 - this.tun * 0.94) * (1 - this.hull * 0.5), sea: clamp(1 - Math.abs(P.y - this.sea) / 60) * (this.sea > -20 ? 1 : 0.15), wave: this.waveOn ? 1 / (1 + Math.pow(wd * KX / 190, 1.35)) : 0, siren: this.siren * (P.lap >= 2 ? clamp(1.25 - Math.max(0, s - 300) / 2600, 0.12, 1) : 0) * (1 - this.tun * 0.8) * (g.state === 'results' ? 0 : 1), tun: Math.max(this.tun, this.hull * 0.6), crowd: s < 420 || s > 4600 ? smooth(180, 20, Math.min(Math.abs(P.x + 78), 400)) : 0 });
  }

  wave(dt, s, onA) {
    const g = this.g, P = g.player, { sp, fx, rig, cam } = g; if (!this.waveOn) { this.dist = 1e5; sp.wave.set(-9000, -34, false); return; }
    const diff = g.diff, bx = P.x, bridge = P.lap >= 2 && onA && s > Z.bridge0 && s < pathA.len - 1;
    if (this.finT >= 0) { const X = this.c / KX, to = -9; const v = Math.max(26, (to - X) * 1.5), late = this.shut ? [] : this.late(), lim = late.length ? Math.min(...late.map((c) => c.x)) - 34 : to; this.c = Math.max(X, Math.min(to, lim, X + v * dt)) * KX; }
    else if (!bridge) { const goal = waveC(clamp(P.lap >= 2 ? s : 0, 0, 3706)); this.c = this.held(Math.max(this.c + (this.c > -1700 ? 9 : 0) * dt, Math.min(goal, this.c + 260 * dt))); }
    else { let X = this.c / KX; const [g0, g1] = GAP[diff], ease = Math.min(this.fails, 3) * 18, want = lerp(g0, g1, smooth(BRIDGE.x0, BRIDGE.gap0, bx)) + ease, gap = bx - X, vx = Math.cos(P.psi) * P.v; const v = this.jumped ? 34 : clamp(vx + (gap - want) * 0.8, WAVE_MIN[diff] - ease * 0.4, 118); this.vx = damp(this.vx, v, 3, dt); X += this.vx * dt; this.c = this.held(X * KX); }
    this.dist = (P.x - this.c / KX) + (P.z * 0.9272) / KX;
    const rise = (P.lap >= 2 ? 1 : 0.6) * (1 + 1.35 * smooth(-650, -1700, this.c)); /* taller while far away, so it reads on the horizon */ sp.wave.set(this.c / KX, -34, true, this.grow * rise, cam.position);
    // spray thrown ahead of the front, and a rising rumble
    const near = clamp(1 - (this.dist - 40) / 260); if (near > 0 && g.state === 'race') { rig.trauma = Math.max(rig.trauma, near * 0.34); if (this.R() < near * 26 * dt) { const a = this.R() * 6.28, r = 8 + this.R() * 26; fx.pool.emit(P.x + Math.cos(a) * r - 10, P.y + 6 + this.R() * 14, P.z + Math.sin(a) * r - 8, P.v * 0.5 + 10, -2, 12, 0.9, 1.4, 5, U.uHor.value.r * 1.6, U.uHor.value.g * 1.6, U.uHor.value.b * 1.6, 0.16 * near, 0, 5, 0.3); } g.post.g.drops = Math.max(g.post.g.drops, near * 0.36); }
  }

  held(to) { // an honest rival within some two and a half seconds behind the player gets no help, but the wave does not take him either
    let lim = 1e9; for (const c of this.g.rivals) { if (!c.pure || c.out || c.done || c.lap !== 2 || c.path !== pathA) continue; const b = (this.g.player.prog - c.prog) * pathA.len; if (b > 0 && b < 215) lim = Math.min(lim, c.x * KX + c.z * 0.9272 - 11); } return Math.max(this.c, Math.min(to, lim));
  }
  behind(c) { const i = Math.floor(c.s / 10), a = this.tr[i], b = this.tr[i + 1] ?? a, g = this.g; return c.lap === 2 && c.path === pathA && a !== undefined ? g.raceT + (g.state === 'race' ? 0 : g.postT || 0) - lerp(a, b, c.s / 10 - i) : 0; } // seconds since the player passed this very spot

  story(dt, real, s, onA) {
    const g = this.g, { player: P, cars, sp, bridge, fx, rig, audio, music, ui } = g, lap = P.lap;
    if (lap > this.lapSeen && lap < 3) this.onLap(lap);
    // breakers over the wall
    if (this.sea > -6 && lap === 0) for (const [bs, sd, pw] of BREAK) if (!this.brk.has(bs) && s > bs - 42 - P.v * 0.35 && s < bs) { this.brk.add(bs); const c = pathA.at(bs, sd * (P.hw + 2.2), {}); fx.splash(c.x, c.y - 2, c.z, -c.rx * sd, -c.rz * sd, pw); audio.splash(pw); this.later(0.42, () => { g.post.g.water = Math.max(g.post.g.water, 0.7 * pw); rig.kick(0.22); }); }
    if (lap === 0) {
      if (s > 60 && s < 400) this.say('a1', '控制台', '路面全濕。快到彎前按住空白鍵甩尾，可以累積噴射能量。', 4.6, 1.2);
      if (s > 700 && this.once('b1')) this.strike(430, 60, -330, 1.1);
      if (!g.net && s > 760 && s < 1080) this.say('p1', '控制台', '沈放是全場最快的車手。他和葉汐都不會等你。', 3.4);
      if (s > 1180 && s < 1700) this.say('a2', '控制台', '右邊是跨海大橋，等一下就會開上去。', 3.6);
      if (s > Z.causeway0 - 260 && s < Z.causeway1) this.say('a3', '控制台', '防波堤浪很大，跟著浪的節奏走！', 3.4);
      if (s > Z.causeway0 - 170 && s < Z.causeway0 + 40 && this.once('kicker')) ui.hint('左側有跳台，飛在空中會快速集氣', 3);
      if (s > Z.hair0 - 40 && s < Z.hair1) this.say('a4', '控制台', '燈塔髮夾彎，提早煞車。', 2.8);
      if (onA && s > Z.tower0 - 250 && this.once('b2')) this.strike(-866, 139, 12, 1.5);
      if (onA && s > Z.tower1 - 60 && s < Z.bridge1) this.say('a5', '控制台', '等等……潮位計在往下掉。', 3.4);
    }
    if (lap === 1) {
      if (s > 1500 && s < 1840) this.say('e2', '控制台', '看右邊，海底都露出來了。', 3.2);
      if (s > Z.hair1 - 240 && s < Z.fork) { this.say('e3', '控制台', '走右側匝道，下海床！', 3); if (this.once('e3b')) ui.hint('靠右下切海床', 3); }
      if (!onA && s > 3860) this.say('e4', '控制台', '沿路的光球會補滿噴射能量。', 3.2);
      if (!onA && s > Z.bBones - 170 && s < Z.bBones) this.say('e5', '控制台', '那是……鯨魚的骨骸？', 2.8);
      if (!onA && s > Z.bWreck0 - 90 && this.once('hull')) { ui.hint('穿越沉船', 2.2); audio.creak(60); }
      if (!onA && s > Z.bRing - 190 && this.once('ring')) ui.hint('踩上跳台，飛越環門', 2.6);
      if (!onA && s > Z.bMerge - 260) this.say('e6', '控制台', '地震儀爆表了。快上岸！', 3);
    }
    if (lap === 2) {
      if (onA) this.tr[Math.floor(s / 10)] ??= g.raceT;
      if (s > Z.tunnel1 - 10 && s < Z.tunnel1 + 300) { if (this.once('reveal')) { audio.quake(2.6, 0.8); rig.kick(0.5); music.hit(); } this.say('w2', '控制台', '看右邊的海平線……那不是雲，是浪。', 3.8, 0.4); }
      if (s > Z.causeway0 && s < Z.causeway1 && this.once('w3')) { this.shake(0.6, 2.4); audio.quake(2.4, 0.7); ui.hint('餘震', 1.6); }
      if (onA && s > Z.hair1 - 120 && !this.check) this.save();
      if (onA && s > Z.bridge0 - 40) { if (this.once('w4')) { music.set('bridge'); ui.banner('別停下來', '海嘯就在後面', 'wrath'); } this.say('w5', '控制台', '全速過橋！能量全部用掉！', 3, 1.6); }
      const x = P.x; if (onA && s > Z.bridge0 && s < Z.bridge1 + 160) {
        const eta = (BRIDGE.gap0 - x) / Math.max(40, Math.cos(P.psi) * P.v); if (!this.launched && x > -860 && eta < 5.75) { this.launched = true; sp.ship.launch(); audio.horn(); this.say('s1', '控制台', '左邊！貨輪被捲過來了！', 2.6); }
        if (this.launched && !this.opened && sp.ship.hit) { this.opened = true; bridge.openGap(); rig.kick(1.1); audio.impact(1.6, true); audio.crack(20); fx.debris(-198, 42, 0, 34, 30, 2); fx.burst(-198, 36, 0, 26, 26, 24, [0.32, 0.36, 0.38], 0.42); g.post.g.flash = Math.max(g.post.g.flash, g.opt.flash ? 0.35 : 0.1); this.pad.forEach((p) => (p.m.visible = true)); ui.banner('橋斷了', '踩滿油門，飛過去', 'wrath'); }
        if (this.opened) for (const p of this.pad) { const q = p.m.geometry.attributes.position; for (let i = 0; i < q.count; i++) { const wx = p.x + q.getX(i), d = bridge.deck_(wx, 0); q.setY(i, (d ? d.y : -400) + 0.05); } q.needsUpdate = true; if (!p.used && Math.abs(x - p.x) < 13) { p.used = true; P.v = Math.max(P.v + 7, 74); P.kick = 1; P.energy = Math.min(1, P.energy + 0.3); audio.boost(); rig.kick(0.3); ui.pop('加速帶'); } for (const c of g.rivals) if (c.pure && !c.out && c.pad !== p && c.lap === 2 && c.path === pathA && Math.abs(c.x - p.x) < 13) { c.pad = p; c.v = Math.max(c.v + 7, 74); c.kick = 1; c.energy = Math.min(1, c.energy + 0.3); } }
        if (this.opened && !this.jumped && x > BRIDGE.gap0 - 5 && x < BRIDGE.gap1 && P.y > 36) { if (P.v > 47) { this.jumped = true; P.startJump(); this.leap(); } }
      }
      // rivals cope with the broken span too
      for (const c of cars) if (c !== P && !c.net && !c.out && this.opened && !c.jump && c.path === pathA && c.lap === 2 && c.x > BRIDGE.gap0 - 2 && c.x < BRIDGE.gap1 + 2) { if (c.pure) { if (c.v > 47 && c.y > 36) c.startJump(); else if (c.y < 26) { c.out = true; c.dnf = '沒能飛過斷橋'; ui.pop(`${c.name} 沒能飛過斷橋`); } continue; } c.v = Math.max(c.v, 66); c.startJump(); }
      if (this.waveOn) { const X = this.c / KX; for (const c of cars) if (c !== P && !c.net && !c.out && c.done === 0 && c.path === pathA && c.lap === 2 && c.s > Z.hair1 && sp.wave.ahead(c.x, c.z) < 1.5) { c.lag = this.behind(c); c.out = true; c.dnf = '被海嘯吞沒'; ui.pop(`${c.name} 被海嘯吞沒`); audio.splash(0.8); }
        if (P.done === 0 && !this.fail && g.state === 'race' && sp.wave.ahead(P.x, P.z) < 3) this.lose('被海嘯追上了'); }
      const gy = onA && s > Z.bridge0 && s < Z.bridge1 ? pathA.sample(pathA.y, s) : null; if (gy !== null && P.y < gy - 9 && !P.jump && !this.fail) this.lose('速度不夠，沒能飛過斷橋');
    }
    // failure: a beat under water, then back to the bridge entrance
    if (this.fail) { this.fail.t += real; g.post.g.water = 1.2; g.post.g.fade = smooth(0.7, 1.35, this.fail.t); if (this.fail.t > 1.75) this.restore(); }
    // slow motion eases in and out around the leap
    const j = P.jump; let want = 1; if (j && P.isPlayer && !g.net) { /* two clocks cannot both slow down */ const u = j.t / j.T; want = u < 0.62 ? 0.25 : lerp(0.25, 0.9, smooth(0.62, 1, u)); } this.slow = damp(this.slow, want, want < this.slow ? 9 : 5, real); g.ts = this.slow; audio.slow(1 - this.slow); music.slow(1 - this.slow);
  }

  leap() {
    const g = this.g, P = g.player, { rig, audio, music, ui } = g; music.set('leap'); audio.whoosh(1.2); if (g.net) return; ui.hush(); ui.film(true); this.leapT = 0;
    const l = V3(0, 0, 0), p = V3(0, 0, 0), x0 = P.x; // beside the car, wave filling the frame behind it
    rig.play((u, t) => { const e = Math.max(0, P.x - x0); p.set(x0 + 17 + 33 * (1 - Math.exp(-e / 33)), 38.7 + u * 0.5, Math.max(15.8, P.z + 13)); l.set(P.x + 1.2, P.y + 2.4 - u * 1.4, P.z); return { p, l, fov: lerp(62, 43, u * u * (3 - 2 * u)), roll: 0.045 * (1 - u) }; }, 2.9, { in: 0.001, out: 0.5, end: () => ui.film(false) }); // the main cable stays above the frame
  }

  save() { const g = this.g; this.check = { t: g.raceT, cars: g.cars.map((c) => ({ s: c.s, d: c.d, v: c.v, lap: c.lap, e: c.energy, path: c.path, out: c.out, done: c.done })), ps: g.player.s }; g.ui.pop('抵達檢查點'); }
  lose(why) { const g = this.g; this.fail = { t: 0 }; this.fails++; g.ui.banner(why, g.net ? '從橋頭重來' : '從橋頭重來，總時間加 5 秒', 'wrath'); g.audio.splash(1.6); g.rig.kick(1); g.rig.shot = null; g.ui.film(false); g.player.v *= 0.2; g.ts = 1; this.slow = 1; }
  restore() {
    const g = this.g, { player: P, cars, bridge, sp, ui, fx, rig, music, world } = g, k = this.check; this.fail = null; bridge.reset(); sp.ship.reset(); this.launched = this.opened = this.jumped = false; this.pad.forEach((p) => { p.used = false; p.m.visible = false; }); world.gate.slab.position.y = world.gate.open; for (const q of [...this.said]) if (q.startsWith('seg') || ['s1', 'w4', 'w5'].includes(q)) this.said.delete(q); fx.clearDebris(); g.post.g.fade = 1; g.post.g.water = 0.6;
    const base = Z.fork + 10, back = (k ? k.ps : base) - base, away = []; cars.forEach((c, i) => { const q = k.cars[i]; if (c.net) return; if (c === P) { c.reset(pathA, base, 0, 62, 2, true); c.energy = Math.max(0.6, q.e); } else if (c.pure && !c.out) away.push(c); else if (!q.out && !q.done) { c.dnf = ''; if (q.path === pathA) c.reset(pathA, clamp(q.s - back, Z.hair1 - 100, pathA.len - 30), q.d, Math.max(40, q.v), q.lap, true); } }); this.tr.length = Math.min(this.tr.length, Math.floor(Z.fork / 10)); g.runOn(away, 5); this.c = -640; this.vx = 60; g.penalty += 5; if (!g.net) g.raceT += 5; /* in a duel everybody goes by the same clock: there the five seconds only count for the record */ rig.snap(P); g.post.first = true; this.fadeIn = 0.8; music.set('bridge');
  }

  // Called once when the player crosses the line.
  finish() {
    const W = RUNS[this.g.diff]; if (W) { const g = this.g, { rig, ui, player: P } = g, c = W.at(W.end + 26, 5.2, {}), p = V3(c.x, c.y + 1.5, c.z), l = V3(0, 0, 0), q = V3(0, 0, 0); ui.film(true); g.audio.whoosh(1.2);
      rig.play((u) => { l.set(P.x, P.y + 0.8, P.z); return { p, l, fov: lerp(58, 34, smooth(0.3, 1, u)) }; }, 2.6, { end: () => { g.post.first = true; ui.film(false); rig.play((u, t) => { const a = P.yaw + 2.5 + t * 0.09, r = 6.6 + Math.sin(t * 0.21) * 0.8, w = 1.75 * clamp((innerWidth / innerHeight) * 0.6, 0.2, 1.1); q.set(P.x + Math.cos(a) * r, P.y + 1.3 + Math.sin(t * 0.17) * 0.3, P.z + Math.sin(a) * r); l.set(P.x - Math.sin(a) * w, P.y + 1.1, P.z + Math.cos(a) * w); return { p: q, l, fov: 44 }; }, 1e6, {}); g.showResults(); } }); return; }
    const g = this.g, { rig, ui, audio, music, player: P } = g; this.finT = 0; this.siren = 0; const late = this.late(), hold = late.length ? Math.min(2.4, Math.max(...late.map((c) => (pathA.len - c.s) / Math.max(40, c.v)))) : 0; ui.film(true); music.set('finish');
    const p = V3(0, 0, 0), l = V3(0, 0, 0), a0 = V3(46, 35.2, 6.2);
    const orbit = () => rig.play((u, t) => { const a = P.yaw + 2.5 + t * 0.09, r = 6.6 + Math.sin(t * 0.21) * 0.8; p.set(P.x + Math.cos(a) * r, P.y + 1.2 + Math.sin(t * 0.17) * 0.3, P.z + Math.sin(a) * r); const w = 1.75 * clamp((innerWidth / innerHeight) * 0.6, 0.2, 1.1); l.set(P.x - Math.sin(a) * w, P.y + 1.22, P.z + Math.cos(a) * w); return { p, l, fov: 44 }; }, 1e6, {});
    rig.play((u, t) => { p.copy(a0); l.set(lerp(P.x, 0, smooth(0.35, 0.8, t)), lerp(P.y + 1, 44, smooth(hold + 0.4, hold + 1.4, t)), 0); return { p, l, fov: 62 }; }, 1.75 + hold, { end: () => { g.post.first = true; rig.play((u, t) => { const e = smooth(0, 5.6, t); p.set(112 + e * 34, 36.2 + e * 3.5, 1.5); l.set(0, 73 - e * 15, -9 + e * 5); return { p, l, fov: 64 - e * 8, roll: 0.02 * Math.sin(t * 0.8) }; }, 5.6, { end: () => { g.post.first = true; ui.film(false); orbit(); g.showResults(); } }); } });
  }
  late() { return (this.g.net || this.g.rivals).filter((c) => !c.out && !c.done && c.lap === 2 && c.path === pathA && pathA.len - c.s < 230); } // rivals who can still make it through the gate
  finale(dt) { // after the line: the wave breaks against the wall
    if (this.finT < 0) return; const g = this.g, { fx, rig, audio } = g, t0 = this.finT; this.finT += dt; const t = this.finT, X = this.c / KX;
    if (X > -60 && !this.slam) { this.slam = 1e-3; audio.impact(1.8, false); audio.splash(2); audio.quake(4, 1.3); rig.kick(1.1); g.post.g.flash = Math.max(g.post.g.flash, 0.12); }
    if (this.slam) { this.slam += dt; const q = this.slam; if (q < 3.2 && Math.floor(q / 0.075) !== Math.floor((q - dt) / 0.075)) { const run = Math.min(1, q / 1.1), z = lerp(-116, lerp(-60, 190, run), this.R()); fx.plume(8, Math.abs(z) < 22 ? 80 : 58, z, lerp(1.35, 0.8, q / 3.2)); }
      if (q > 0.75 && this.once('lens')) g.post.g.water = Math.max(g.post.g.water, 0.75); rig.trauma = Math.max(rig.trauma, 0.42 * (1 - q / 3.4));
      this.grow = q < 1.15 ? lerp(1, 1.42, smooth(0, 1.15, q)) : lerp(1.42, 0.40, smooth(1.15, 4.9, q)); g.sp.over.set(smooth(0.35, 1.3, q) * (1 - smooth(3.6, 9.5, q)), Math.max(0, q - 0.35));
      this.seaTo = this.sea = q > 4.9 ? 9 : this.sea; if (q > 3 && this.once('calm')) { this.look('calm', 9); g.world.board.set('警報解除', '潮港平安　歡迎回家', '#ffd79a'); const lost = g.cars.filter((c) => c.out).length; this.say('fin', '控制台', lost ? '閘門撐住了。救援艇已經出發。' : '閘門撐住了。大家都還在。', 4); } if (q > 5.4 && this.waveOn) { this.waveOn = false; g.sp.wave.set(-9000, -34, false); } }
  }
}

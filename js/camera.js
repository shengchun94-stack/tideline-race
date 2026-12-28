// Chase, bonnet and look-back cameras with shake, plus cinematic shots.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, wrapAngle, noise2 } from './util.js';

// The view in the player's hairpin technique: how much of the body's angle it takes on, the most it turns away from the way the car goes (rad), and how far it looks ahead of its own lag (s).
// The further the view turns away from the way the car goes, the more the car seems to be thrown sideways out of the bend: 60 degrees did, 23 do not.
const VIEW = globalThis.VIEWK || { follow: 0.45, most: 0.42, lead: 0.1 };
const TW = {}, AX = new THREE.Vector3(), WQ = new THREE.Quaternion();
export function whirl(cam, B) { // where the road is the wall of a drum, the view goes round with the car
  WQ.setFromAxisAngle(AX.set(B.tx, 0, B.tz), -B.f); const p = cam.position; p.x += B.tz * B.e - B.x; p.y -= B.y; p.z -= B.z + B.tx * B.e; p.applyQuaternion(WQ); p.x += B.x; p.y += B.y; p.z += B.z; cam.quaternion.premultiply(WQ);
}
export class Rig {
  constructor(cam) { this.cam = cam; this.mode = 0; this.yaw = 0; this.dist = 6.6; this.shake = 0; this.trauma = 0; this.fov = 64; this.roll = 0; this.t = 0; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.last = new THREE.Vector3(); this.shot = null; this.blend = 0; this.hy = 0; this.amount = 1; this.y = 0; this.punch = 0; this.far = 0; this.wide = 0; /* set by the awakening: metres and degrees on top */ }
  kick(v) { this.trauma = Math.min(1.2, this.trauma + v); }
  snap(car) { this.yaw = car.yaw; this.y = car.y; this.hy = 0; this.shot = null; this.chase(car, 1, false, true); this.last.copy(this.cam.position); }
  play(fn, dur, o = {}) { this.shot = { fn, dur, t: 0, ...o }; }
  chase(car, dt, back, hard) {
    const v = Math.abs(car.v), k = smooth(5, 88, v), B = car.jet || 0; // In the player's hairpin technique the view swings into the bend with the nose, half way, so the car still stands across the picture; it comes back as the car straightens.
    const hair = car.hook && car.raw ? 1 : 0; this.hair = hard ? hair : damp(this.hair || 0, hair, hair ? 12 : 3.5, dt); if (this.hair < 0.002) this.hair = 0; const W = this.hair, side = clamp(car.beta * 0.32, -0.2, 0.2); this.turn = hard ? 0 : damp(this.turn || 0, clamp(car.om, -3, 3), 6, dt);
    const ty = car.psi + side + W * (clamp(car.beta * VIEW.follow, -VIEW.most, VIEW.most) + this.turn * VIEW.lead - side) + car.st * 0.05; let d = wrapAngle(ty - this.yaw), rate = car.dr ? 5.2 : 8.5; if (W) rate += W * (10 - rate); this.yaw += d * (hard ? 1 : 1 - Math.exp(-rate * dt));
    this.y = hard ? car.y : damp(this.y, car.y, car.air ? 7 : 22, dt); const near = this.mode === 1; const pull = clamp(car.ax * 0.018, -0.5, 0.6);
    this.dist = hard ? 6.4 : damp(this.dist, (near ? 5.0 : 6.35) + k * 0.5 + B * 0.95 + pull, 5, dt); const H = near ? 1.55 : 2.02; const yaw = this.yaw + (back ? Math.PI : 0), c = Math.cos(yaw), s = Math.sin(yaw), P = this.pos, L = this.look;
    if (this.mode === 2 && !back) { const m = car.m.elements, back = car.path.turn ? car.path.turn(car.s) : 0, cb = Math.cos(back), sb = Math.sin(back); /* where a dream turns the car round, the driver still looks where it goes: over the tail */ P.set(m[12] + (m[0] * cb + m[2] * sb) * 0.34 + m[4] * 1.44, m[13] + m[1] * cb * 0.34 + m[5] * 1.44, m[14] + (m[2] * cb - m[0] * sb) * 0.34 + m[6] * 1.44); const over = Math.sign(car.beta) * Math.max(0, Math.abs(car.beta) - VIEW.most) + back, c2 = Math.cos(over), s2 = Math.sin(over); L.set(P.x + (m[0] * c2 + m[2] * s2) * 20, P.y + m[1] * cb * 20 - 2.6, P.z + (m[2] * c2 - m[0] * s2) * 20); /* far across the road the driver looks where the car is going */ /* on the front edge of the roof: closer than 0.3 m the body would be cut open */ }
    else { const slope = clamp(car.sF * Math.cos(car.beta), -0.3, 0.3); const D = this.dist + this.far * this.amount; P.set(car.x - c * D, this.y + H - (back ? -slope : slope) * D * 0.72, car.z - s * D); L.set(car.x + c * 9, this.y + 1.0 + (back ? -slope : slope) * 8.5, car.z + s * 9); if (this.room) this.room(car, P); /* walls that stand close to the road */ }
    this.fov = hard ? 64 : damp(this.fov, (this.mode === 2 ? 72 : 61) + k * 14 + B * 12, B > 0.3 ? 5 : 3.2, dt); this.roll = damp(this.roll, clamp(-car.om * 0.035 - car.beta * 0.045, -0.06, 0.06), 5, dt);
    return k;
  }
  update(car, dt, o = {}) {
    const B = car.path.twist && !car.ride && !this.shot ? car.path.twist(car.s, car.d, TW) : null, roof = B && this.mode === 2 && !o.back;
    this.t += dt; const cam = this.cam; const k = this.chase(car, dt, o.back, false); let fov = this.fov, roll = this.roll;
    if (this.shot) { const q = this.shot; q.t += o.real ?? dt; const r = q.fn(clamp(q.t / q.dur), q.t); const w = q.out ? smooth(0, q.out, q.dur - q.t) : 1, wi = q.in ? smooth(0, q.in, q.t) : 1, m = Math.min(w, wi); this.pos.lerp(r.p, m); this.look.lerp(r.l, m); fov = lerp(fov, r.fov ?? 50, m); roll = lerp(roll, r.roll ?? 0, m); if (q.t >= q.dur) { this.shot = null; if (q.end) q.end(); } }
    this.punch = Math.max(0, this.punch - dt * 2.6); if (!this.shot) fov += (6 * this.punch * this.punch + this.wide) * this.amount; // a jolt of width when the jets light
    this.trauma = Math.max(0, this.trauma - dt * 1.5); const T = this.trauma, base = (this.shot ? 0 : k * k * 0.05 + (car.jet || 0) * 0.10 + (car.path.name === 'B' && !car.air ? k * 0.05 : 0)) + (o.rumble || 0), a = (T * T + base) * this.amount, f = this.t * 13; const nx = noise2(f, 1.3) * a, ny = noise2(f, 7.7) * a, nr = noise2(f * 0.8, 13.1) * a;
    cam.position.copy(this.pos); cam.position.y += ny * 0.22; cam.up.set(0, 1, 0); if (roof) { cam.up.copy(car.up); this.look.copy(this.pos).addScaledVector(car.fw, 20).addScaledVector(car.up, -2.6); } cam.lookAt(this.look); cam.rotateX(ny * 0.035); cam.rotateY(nx * 0.035); cam.rotateZ(roll + nr * 0.05); if (B && !roof) whirl(cam, B); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (dt > 0) this.vel.copy(cam.position).sub(this.last).divideScalar(Math.max(o.real ?? dt, 1e-3)); if (this.vel.length() > 160) this.vel.set(0, 0, 0); this.last.copy(cam.position);
  }
}

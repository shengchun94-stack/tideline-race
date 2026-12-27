// A small live reflection cube that travels with the player: one face a frame, so paint and glass mirror the real street.
import * as THREE from 'three';
import { U } from './gfx.js';
import { mirrorNear } from './cull.js';

export class Probe {
  constructor(r) {
    this.r = r; this.i = 0; this.n = 0; this.size = 0; this.at = Array.from({ length: 6 }, () => new THREE.Vector3()); this.p = new THREE.Vector3();
    U.uProbe = { value: null }; U.uPK = { value: 0 }; U.uPD = { value: 28 }; U.uPO = { value: Array.from({ length: 6 }, () => new THREE.Vector3()) };
    this.setSize(64);
  }
  make(n) {
    const rt = new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), cube = new THREE.CubeCamera(0.4, 1600, rt);
    cube.coordinateSystem = this.r.coordinateSystem; cube.updateCoordinateSystem(); cube.children.forEach((c) => c.layers.set(1)); return { rt, cube };
  }
  // soft: fill a cube of the new size face by face while the old one stays on the paint
  setSize(n, soft) {
    if (this.nx) { this.nx.rt.dispose(); this.nx = null; } if (soft && n && this.size) { if (n !== this.size) this.nx = { ...this.make(n), n, k: 0, at: this.at.map(() => new THREE.Vector3()) }; return; }
    U.uPK.value = 0; this.n = 0; const was = this.size; this.size = n; if (!n) n = 16; if (was === n && this.rt) return; if (this.rt) this.rt.dispose(); Object.assign(this, this.make(n)); U.uProbe.value = this.rt.texture;
  }
  // near: how far away the walls beside the road are, for sliding old faces along with the car
  // rest: let the faces be for this picture and only slide them along
  update(scene, x, y, z, near, rest = false) {
    if (!this.size) return; if (rest && this.n >= 6) { this.p.set(x, y, z); if (this.p.distanceTo(this.at[(this.i + 5) % 6]) <= 40) { U.uPD.value += (near - U.uPD.value) * 0.05; for (let g = 0; g < 6; g++) U.uPO.value[g].copy(this.p).sub(this.at[g]); return; } } const r = this.r, f = this.i, sm = r.shadowMap, ssr = U.uSSR.value, au = sm.autoUpdate; this.p.set(x, y, z); if (this.n && this.p.distanceTo(this.at[(f + 5) % 6]) > 40) { this.n = 0; U.uPK.value = 0; if (this.nx) this.nx.k = 0; } // jumped elsewhere: start over
    const k = this.n < 6 ? 6 : 1, X = this.n ? this.nx : null; mirrorNear(x, z); U.uSSR.value = 0; sm.autoUpdate = scene.matrixWorldAutoUpdate = false; /* whatever moves is one picture late in the paint: nobody sees it, and the whole world need not be gone through twice */ this.cube.position.copy(this.p); this.cube.updateMatrixWorld(true);
    if (X) { const g = X.k++; X.cube.position.copy(this.p); X.cube.updateMatrixWorld(true); X.rt.texture.generateMipmaps = g === 5; r.setRenderTarget(X.rt, g); r.clear(); r.render(scene, X.cube.children[g]); X.at[g].copy(this.p); if (g === 5) { this.rt.dispose(); this.rt = X.rt; this.cube = X.cube; this.at = X.at; this.size = X.n; this.i = 0; this.nx = null; U.uProbe.value = this.rt.texture; } }
    else for (let q = 0; q < k; q++) { const g = (f + q) % 6; this.rt.texture.generateMipmaps = q === k - 1; r.setRenderTarget(this.rt, g); r.clear(); r.render(scene, this.cube.children[g]); this.at[g].copy(this.p); this.n++; }
    if (!X) this.i = (f + k) % 6; sm.autoUpdate = au; scene.matrixWorldAutoUpdate = true; U.uSSR.value = ssr; U.uPK.value = 1; U.uPD.value += (near - U.uPD.value) * 0.05; for (let g = 0; g < 6; g++) U.uPO.value[g].copy(this.p).sub(this.at[g]);
  }
}

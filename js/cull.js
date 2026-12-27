// Keeps work nobody can see away from the graphics card. Big repeated sets (trees, boulders, lamps) are cut into
// neighbourhoods, so whole groups outside the picture are skipped; the sea floor is left out while the sea covers it.
import * as THREE from 'three';
import { U } from './gfx.js';

const near = [], deep = [], sets = [], bare = [], DEPTH = 6; // DEPTH: how far below the mean level something must lie to be hidden by any wave

// Mark a repeated set as never moving. most: triangles per neighbourhood; reflect: beyond this distance car paint need not mirror it (-1e9: never);
// far, lod: a simpler shape and where it takes over; steps: several of them, [from how far on, shape, material]; under: how tall the things are, if cloud may hide them; cut: where the things are smaller than a pixel; deep: may lie under the sea.
export const still = (m, o = {}) => { m.userData.still = { most: 9000, reflect: 110, far: null, lod: 1e9, cut: 1e9, ...o }; return m; };

function group(mesh, most) {
  const M = mesh.instanceMatrix.array, g = mesh.geometry, tris = (g.index ? g.index.count : g.attributes.position.count) / 3, out = [], X = (i) => M[i * 16 + 12], Z = (i) => M[i * 16 + 14];
  const cut = (ids) => {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const i of ids) { a = Math.min(a, X(i)); b = Math.max(b, X(i)); c = Math.min(c, Z(i)); d = Math.max(d, Z(i)); }
    if (ids.length < 2 || ids.length * tris <= most || Math.max(b - a, d - c) < 36) { if (ids.length) out.push(ids); return; }
    const f = b - a > d - c ? X : Z, h = ids.length >> 1; ids.sort((p, q) => f(p) - f(q)); cut(ids.slice(0, h)); cut(ids.slice(h));
  };
  const all = []; for (let i = 0; i < mesh.count; i++) if (Math.hypot(M[i * 16], M[i * 16 + 1], M[i * 16 + 2]) > 1e-3) all.push(i); // some are shrunk to nothing on purpose
  if (mesh.userData.still.deep) { const r = g.boundingSphere.radius, wet = (i) => M[i * 16 + 13] + r * Math.hypot(M[i * 16 + 4], M[i * 16 + 5], M[i * 16 + 6]) < -DEPTH; cut(all.filter(wet)); cut(all.filter((i) => !wet(i))); } else cut(all);
  return out;
}

function neighbourhoods(mesh) {
  const S = mesh.userData.still, src = mesh.geometry, M = mesh.instanceMatrix.array; if (!src.boundingSphere) src.computeBoundingSphere();
  const take = (a, n, ids) => { const o = new a.constructor(ids.length * n); ids.forEach((i, j) => o.set(a.subarray(i * n, i * n + n), j * n)); return o; };
  for (const ids of group(mesh, S.most)) {
    const g = new THREE.BufferGeometry(); g.setIndex(src.index); g.boundingSphere = src.boundingSphere;
    for (const k in src.attributes) { const a = src.attributes[k]; g.setAttribute(k, a.isInstancedBufferAttribute ? new THREE.InstancedBufferAttribute(take(a.array, a.itemSize, ids), a.itemSize) : a); }
    const m = new THREE.InstancedMesh(g, mesh.material, ids.length); m.instanceMatrix.array.set(take(M, 16, ids)); if (mesh.instanceColor) m.instanceColor = new THREE.InstancedBufferAttribute(take(mesh.instanceColor.array, 3, ids), 3);
    m.receiveShadow = mesh.receiveShadow; m.castShadow = mesh.castShadow; m.renderOrder = mesh.renderOrder; m.layers.mask = mesh.layers.mask; m.matrixAutoUpdate = false;
    m.computeBoundingSphere(); m.boundingSphere.radius += 1.5; /* room to sway */ mesh.parent.add(m);
    if (S.reflect) near.push([m, S.reflect]);
    const top = S.deep ? Math.max(...ids.map((i) => M[i * 16 + 13] + src.boundingSphere.radius * Math.hypot(M[i * 16 + 4], M[i * 16 + 5], M[i * 16 + 6]))) : 1e9; const crest = S.under ? Math.max(...ids.map((i) => M[i * 16 + 13] + S.under * Math.hypot(M[i * 16 + 4], M[i * 16 + 5], M[i * 16 + 6]))) : 1e9; if (S.far || S.steps || S.cut < 1e9 || S.deep || S.under) sets.push({ m, top, crest, g, far: S.far, lod: S.lod, cut: S.cut, steps: S.steps && [[0, g, mesh.material], ...S.steps.map(([d, q, mat]) => [d, q, mat || mesh.material])] });
  }
  mesh.removeFromParent(); mesh.dispose();
}

// A fixed mesh and its simpler shapes for the distance. list: [from how far on, shape, material]; under: hidden from above while a sea of cloud lies at this height.
export function levels(m, list, under = 0) { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox(); sets.push({ m, s: g.boundingSphere, top: 1e9, cut: 1e9, steps: [[0, g, m.material], ...list.map(([d, q, mat]) => { q.boundingSphere = g.boundingSphere; return [d, q, mat || m.material]; })], crest: under ? g.boundingBox.max.y : 1e9 }); return m; }
export const lid = { y: -1e9 }; // whatever ends below this height lies under the cloud, and the eye is above it

// After the world is built: split what was marked, and note every fixed mesh that lies under the sea.
export function settle(scene) {
  const L = []; scene.traverse((o) => { if (o.isInstancedMesh && o.userData.still) L.push(o); }); L.forEach(neighbourhoods);
  scene.updateMatrixWorld(true); const b = new THREE.Box3();
  scene.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.frustumCulled || !o.visible || !o.geometry.attributes.position || o.geometry.isInstancedBufferGeometry || o.material.transparent) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); if (b.max.y < -DEPTH) deep.push([o, b.max.y]); });
}
// Each frame: what the water hides, what is too small to see, and what is far enough for its simpler shape. zoom: 1 for the usual lens, less for a long one.
// Behind the front of the great wave the sea surface is cut away, so nothing is hidden by water then.
// rough: how much coarser a pixel is than on the best quality; the simpler shapes may take over that much earlier.
export function sift(eye, zoom, front, rough = 1) {
  const y = front ? -1e9 : U.uSea.value - DEPTH; for (const q of deep) q[0].visible = q[1] > y;
  U.uZoom.value = zoom; zoom *= rough; for (const q of sets) { const s = q.s || q.m.boundingSphere, d = (Math.hypot(s.center.x - eye.x, s.center.y - eye.y, s.center.z - eye.z) - s.radius) * zoom; q.m.visible = q.top > y && d < q.cut && (q.crest === undefined || q.crest > lid.y); if (q.far) q.m.geometry = d > q.lod ? q.far : q.g; else if (q.steps) { let k = q.steps.length - 1; while (k && d < q.steps[k][0]) k--; q.m.geometry = q.steps[k][1]; q.m.material = q.steps[k][2]; } }
}
// While loading: the first three pictures show everything, in view or not, once in each shape. Nothing has to be sent to the graphics card in mid-race.
export function reveal(scene, i) {
  if (!i) scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; bare.push(o); } }); if (i === 3) { for (const o of bare) o.frustumCulled = true; bare.length = 0; }
  if (i < 3) for (const q of sets) { q.m.visible = true; if (q.far) q.m.geometry = i ? q.g : q.far; else if (q.steps) { const k = q.steps[Math.min(i, q.steps.length - 1)]; q.m.geometry = k[1]; q.m.material = k[2]; } }
}
export const GLASS = 3, BACK = 230; // the layer only the rear-view mirror shows, and how far back it shows repeated things
export function mirrorNear(x, z) { for (const [m, d] of near) { const s = m.boundingSphere, q = Math.hypot(s.center.x - x, s.center.z - z) - s.radius; m.layers.mask = 1 | (q < d ? 2 : 0) | (q < BACK ? 1 << GLASS : 0); } }

// A lighter copy of a model for the distance: vertices that fall into one small cell become one. It shares the original's vertices.
export function coarse(g, cell, kinds = true) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, m = g.attributes.aMat?.array, ix = g.index.array, id = new Uint32Array(p.length / 3), by = new Map(), out = [];
  for (let i = 0; i < id.length; i++) { const k = [0, 1, 2].map((q) => Math.round(p[i * 3 + q] / cell)).join() + (kinds ? `|${[0, 1, 2].map((q) => Math.round(n[i * 3 + q] * 1.1)).join()}|${m ? m[i * 4 + 3] : 0}` : ''); if (!by.has(k)) by.set(k, i); id[i] = by.get(k); }
  for (let i = 0; i < ix.length; i += 3) { const a = id[ix[i]], b = id[ix[i + 1]], c = id[ix[i + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(out); if (!g.boundingSphere) g.computeBoundingSphere(); o.boundingSphere = g.boundingSphere; return o;
}

// Vegetação de caatinga distribuída pelo índice de verde da imagem de satélite:
// árvores (juazeiro, catingueira, algaroba), arbustos secos e mandacarus.
import * as THREE from 'three';
import { foliage, cactusTex, barkTex, grassTuft, groundDetail } from './textures.js';
import { mulberry32, SpatialGrid } from './util.js';
import { CHUNK } from './roads.js';

export class Vegetation {
  constructor(terrain, roads, buildings, satImageData, satMeta) {
    this.T = terrain; this.roads = roads; this.B = buildings;
    this.img = satImageData; this.sm = satMeta;
    this.built = new Map();
    this.colliders = new SpatialGrid(16);
    this.density = 1;
    this.colDone = new Set();
    this._geos();
  }
  _geos() {
    const bark = barkTex();
    this.trunkMat = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, roughness: 0.95, color: 0xb8a898 });
    const mkLeaf = (k) => new THREE.MeshStandardMaterial({ map: foliage(k), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, transparent: false });
    this.leafMats = [mkLeaf('green'), mkLeaf('caatinga'), mkLeaf('dry')];
    const ct = cactusTex();
    this.cactusMat = new THREE.MeshStandardMaterial({ map: ct.map, normalMap: ct.normalMap, roughness: 0.7 });
    // tronco com galhos
    const parts = [];
    const tr = new THREE.CylinderGeometry(0.12, 0.2, 2.2, 6); tr.translate(0, 1.1, 0); parts.push(tr);
    for (let i = 0; i < 3; i++) {
      const b = new THREE.CylinderGeometry(0.05, 0.1, 1.8, 5); b.translate(0, 0.9, 0);
      b.rotateZ(0.7 + i * 0.15); b.rotateY(i * 2.1); b.translate(0, 1.8, 0); parts.push(b);
    }
    this.trunkGeo = mergeSimple(parts);
    // copa: vários planos cruzados em alturas diferentes
    const cp = [];
    for (let i = 0; i < 5; i++) {
      const pl = new THREE.PlaneGeometry(3.4, 2.4);
      pl.rotateX(-Math.PI / 2 + (i % 2 ? 0.9 : -0.9) * 0.6); pl.rotateY(i * 1.26);
      pl.translate(Math.cos(i * 2.4) * 0.7, 3.0 + (i % 3) * 0.45, Math.sin(i * 2.4) * 0.7); cp.push(pl);
    }
    const top = new THREE.PlaneGeometry(4, 4); top.rotateX(-Math.PI / 2); top.translate(0, 3.6, 0); cp.push(top);
    this.crownGeo = mergeSimple(cp);
    // arbusto
    const sp = [];
    for (let i = 0; i < 3; i++) { const pl = new THREE.PlaneGeometry(1.8, 1.3); pl.translate(0, 0.62, 0); pl.rotateY(i * Math.PI / 3); sp.push(pl); }
    this.shrubGeo = mergeSimple(sp);
    // mandacaru
    const cc = [];
    const m = new THREE.CylinderGeometry(0.2, 0.24, 4, 8); m.translate(0, 2, 0); cc.push(m);
    for (const [h, a, l] of [[1.6, 0, 1.6], [2.2, 2.4, 1.3], [1.3, 4.2, 1.1]]) {
      const el = new THREE.CylinderGeometry(0.15, 0.15, 0.6, 8); el.rotateZ(Math.PI / 2); el.translate(0.3, h, 0); el.rotateY(a); cc.push(el);
      const up = new THREE.CylinderGeometry(0.14, 0.16, l, 8); up.translate(0.6, h + l / 2, 0); up.rotateY(a); cc.push(up);
    }
    this.cactusGeo = mergeSimple(cc);
    // capim
    const gp = [];
    for (let i = 0; i < 3; i++) { const pl = new THREE.PlaneGeometry(0.9, 0.6); pl.translate(0, 0.28, 0); pl.rotateY(i * Math.PI / 3); gp.push(pl); }
    this.grassGeo = mergeSimple(gp);
    this.grassMat = new THREE.MeshStandardMaterial({ map: grassTuft(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 });
    // pedras (lajedo)
    const rg = new THREE.IcosahedronGeometry(0.6, 1); const pa = rg.attributes.position;
    for (let i = 0; i < pa.count; i++) { const f = 0.75 + Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.5; pa.setXYZ(i, pa.getX(i) * f, pa.getY(i) * f * 0.6, pa.getZ(i) * f); }
    rg.computeVertexNormals(); this.rockGeo = rg;
    const gd = groundDetail();
    this.rockMat = new THREE.MeshStandardMaterial({ color: 0x8d857a, roughness: 0.95, normalMap: gd.normalMap, flatShading: true });
  }
  greenAt(x, z) {
    const sm = this.sm, img = this.img;
    const u = (x - sm.x0) / (sm.x1 - sm.x0), v = (z - sm.z0) / (sm.z1 - sm.z0);
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return { g: 0, b: 0 };
    const px = Math.floor(u * img.width), py = Math.floor(v * img.height), i = (py * img.width + px) * 4;
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    return { g: (g - (r + b) / 2) / 255, b: (r + g + b) / 765 };
  }
  buildChunk(cx, cz) {
    const rnd = mulberry32((cx * 92821) ^ (cz * 68917));
    const ck = cx + ',' + cz, addCol = !this.colDone.has(ck); this.colDone.add(ck);
    const trees = [[], [], []], shrubs = [[], [], []], cacti = [];
    const N = Math.round(260 * this.density);
    for (let i = 0; i < N; i++) {
      const x = (cx + rnd()) * CHUNK, z = (cz + rnd()) * CHUNK;
      if (!this.T.inBounds(x, z)) continue;
      const { g, b } = this.greenAt(x, z);
      const pTree = (0.18 + Math.max(0, Math.min(1, (g + 0.03) * 10)) * 0.8) * (1 - Math.max(0, b - 0.5) * 2.5);
      const r = rnd();
      if (r > pTree + 0.12) continue;
      const surf = this.roads.surfaceAt(x, z);
      if (surf.road) continue;
      const rp = this.roads.nearestRoadPoint(x, z, 24);
      if (rp && rp.d < rp.seg.road.w / 2 + 1.5) continue;
      if (this.B.buildingAt(x, z) || this.B.collide(x, z, 2.5)) continue;
      const y = this.T.height(x, z);
      const s = 0.65 + rnd() * 0.75, rot = rnd() * 6.28;
      const kind = g > 0.035 ? 0 : g > 0.0 ? 1 : 2;
      const t2 = rnd();
      if (r < pTree * 0.55) { trees[kind].push([x, y, z, s, rot]); if (addCol) this.colliders.insertAABB(x, z, x, z, { x, z, r: 0.25 * s }); }
      else if (t2 < 0.18 && kind > 0) { cacti.push([x, y, z, 0.7 + rnd() * 0.6, rot]); if (addCol) this.colliders.insertAABB(x, z, x, z, { x, z, r: 0.3 }); }
      else shrubs[kind].push([x, y, z, 0.6 + rnd() * 0.8, rot]);
    }
    // capim e pedras (mais densos, só detalhe de chão)
    const grass = [], rocks = [];
    const NG = Math.round(700 * this.density);
    for (let i = 0; i < NG; i++) {
      const x = (cx + rnd()) * CHUNK, z = (cz + rnd()) * CHUNK;
      if (!this.T.inBounds(x, z)) continue;
      const { b } = this.greenAt(x, z);
      const rp = this.roads.nearestRoadPoint(x, z, 12);
      if (rp && rp.d < rp.seg.road.w / 2 + 0.4) continue;
      if (this.B.buildingAt(x, z)) continue;
      const y = this.T.height(x, z);
      if (rnd() < 0.06 + Math.max(0, b - 0.45) * 0.6) { const s = 0.3 + rnd() * rnd() * 2.2; rocks.push([x, y - s * 0.15, z, s, rnd() * 6.28]); if (s > 1 && addCol) this.colliders.insertAABB(x, z, x, z, { x, z, r: s * 0.6 }); }
      else grass.push([x, y, z, 0.6 + rnd() * 0.9, rnd() * 6.28]);
    }
    const group = new THREE.Group();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const inst = (geo, mat, arr, shadow) => {
      if (!arr.length) return;
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
      arr.forEach(([x, y, z, s, r], i) => { q.setFromAxisAngle(up, r); sv.set(s, s * (0.85 + (r % 0.3)), s); pv.set(x, y - 0.05, z); m4.compose(pv, q, sv); im.setMatrixAt(i, m4); });
      im.castShadow = shadow; im.receiveShadow = true; group.add(im);
    };
    for (let k = 0; k < 3; k++) {
      inst(this.trunkGeo, this.trunkMat, trees[k], true);
      inst(this.crownGeo, this.leafMats[k], trees[k], true);
      inst(this.shrubGeo, this.leafMats[Math.min(2, k + 1)], shrubs[k], false);
    }
    inst(this.cactusGeo, this.cactusMat, cacti, true);
    inst(this.grassGeo, this.grassMat, grass, false);
    inst(this.rockGeo, this.rockMat, rocks, true);
    return group;
  }
  collide(x, z, r) {
    for (const c of this.colliders.query(x, z, r + 0.5)) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      if (d < r + c.r) return { pen: r + c.r - d, nx: dx / (d || 1), nz: dz / (d || 1) };
    }
    return null;
  }
  update(scene, px, pz, radius, budget = 1) {
    const r = Math.ceil(radius / CHUNK);
    const cx = Math.floor(px / CHUNK), cz = Math.floor(pz / CHUNK);
    const want = new Set();
    for (let z = cz - r; z <= cz + r; z++) for (let x = cx - r; x <= cx + r; x++) {
      if (((x + 0.5) * CHUNK - px) ** 2 + ((z + 0.5) * CHUNK - pz) ** 2 > (radius + CHUNK * 0.7) ** 2) continue;
      want.add(x + ',' + z);
    }
    for (const [k, g] of this.built) if (!want.has(k)) { scene.remove(g); g.children.forEach((c) => c.dispose && c.dispose()); this.built.delete(k); }
    const todo = [...want].filter((k) => !this.built.has(k))
      .map((k) => { const [x, z] = k.split(',').map(Number); return [k, x, z, ((x + 0.5) * CHUNK - px) ** 2 + ((z + 0.5) * CHUNK - pz) ** 2]; })
      .sort((a, b) => a[3] - b[3]);
    for (let i = 0; i < Math.min(budget, todo.length); i++) { const g = this.buildChunk(todo[i][1], todo[i][2]); scene.add(g); this.built.set(todo[i][0], g); }
    return todo.length;
  }
}

export function mergeSimple(geos) {
  let total = 0, itotal = 0;
  for (const g of geos) { const gg = g.index ? g : g; total += gg.attributes.position.count; itotal += gg.index ? gg.index.count : gg.attributes.position.count; }
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2); const idx = [];
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    if (g.index) for (const i of g.index.array) idx.push(i + o); else for (let i = 0; i < g.attributes.position.count; i++) idx.push(i + o);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(idx); out.computeBoundingSphere(); return out;
}

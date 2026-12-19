// Terreno real (Copernicus DEM 30 m) texturizado com a imagem de satélite Sentinel-2.
// A malha usa exatamente os pontos do DEM e a mesma triangulação do amostrador de altura,
// então física, ruas e terreno ficam perfeitamente alinhados.
import * as THREE from 'three';
import { groundDetail } from './textures.js';

export class Terrain {
  constructor(meta, buffer, satTex) {
    this.m = meta;
    this.W = meta.w; this.H = meta.h; this.cell = meta.cell;
    this.x0 = meta.x0; this.z0 = meta.z0;
    const raw = new Uint16Array(buffer);
    this.h = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) this.h[i] = meta.hmin + raw[i] * meta.scale;
    this.satTex = satTex;
    this.tiles = new Map();
    this.TILE = 32; // células por tile (960 m)
    this.group = new THREE.Group();
    this._buildMaterial();
  }

  hAt(ix, iz) {
    ix = ix < 0 ? 0 : ix >= this.W ? this.W - 1 : ix;
    iz = iz < 0 ? 0 : iz >= this.H ? this.H - 1 : iz;
    return this.h[iz * this.W + ix];
  }
  // altura exata do terreno (mesma triangulação da malha)
  height(x, z) {
    const gx = (x - this.x0) / this.cell, gz = (z - this.z0) / this.cell;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const h00 = this.hAt(ix, iz), h10 = this.hAt(ix + 1, iz), h01 = this.hAt(ix, iz + 1), h11 = this.hAt(ix + 1, iz + 1);
    if (fx + fz < 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }
  normal(x, z, out = new THREE.Vector3()) {
    const e = 1.5;
    const hx = this.height(x + e, z) - this.height(x - e, z);
    const hz = this.height(x, z + e) - this.height(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }
  inBounds(x, z) { return x > this.x0 + 60 && z > this.z0 + 60 && x < this.m.x1 - 60 && z < this.m.z1 - 60; }

  _buildMaterial() {
    const det = groundDetail();
    const mat = new THREE.MeshStandardMaterial({ map: this.satTex, roughness: 0.97, metalness: 0 });
    mat.normalMap = det.normalMap; mat.normalMap.channel = 1; mat.normalScale.set(0.7, 0.7);
    this.detailTex = det.map;
    this.uniforms = { uDetail: { value: det.map }, uWet: { value: 0 } };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDetail = this.uniforms.uDetail; sh.uniforms.uWet = this.uniforms.uWet;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail; uniform float uWet; varying vec3 vWPos;')
        .replace('#include <map_fragment>', `
          vec4 sat = texture2D(map, vMapUv);
          float d1 = texture2D(uDetail, vWPos.xz * 0.33).r;
          float d2 = texture2D(uDetail, vWPos.xz * 0.041).r;
          float d3 = texture2D(uDetail, vWPos.xz * 0.0063).r;
          vec3 col = sat.rgb * (0.55 + d1 * 0.55) * (0.75 + d2 * 0.5) * (0.85 + d3 * 0.3);
          // solo mais escuro quando molhado
          col *= mix(1.0, 0.62, uWet);
          diffuseColor.rgb *= col * 1.08;
        `)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.55, uWet);');
    };
    this.material = mat;
  }

  _buildTile(tx, tz, step) {
    const T = this.TILE;
    const n = T / step;
    const ix0 = tx * T, iz0 = tz * T;
    const verts = (n + 1) * (n + 1);
    const skirt = 4 * (n + 1);
    const pos = new Float32Array((verts + skirt) * 3);
    const uv = new Float32Array((verts + skirt) * 2);
    const uv1 = new Float32Array((verts + skirt) * 2);
    const sx = 1 / (this.m.x1 - this.m.x0), sz = 1 / (this.m.z1 - this.m.z0);
    let k = 0;
    const put = (ix, iz, dy) => {
      const x = this.x0 + ix * this.cell, z = this.z0 + iz * this.cell;
      pos[k * 3] = x; pos[k * 3 + 1] = this.hAt(ix, iz) + dy; pos[k * 3 + 2] = z;
      uv[k * 2] = (x - this.m.x0) * sx; uv[k * 2 + 1] = 1 - (z - this.m.z0) * sz;
      uv1[k * 2] = x * 0.25; uv1[k * 2 + 1] = z * 0.25; k++;
    };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) put(ix0 + i * step, iz0 + j * step, 0);
    const idx = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, c = a + (n + 1), d = c + 1;
      // triângulos (00,01,10) e (10,01,11) — mesma divisão do amostrador
      idx.push(a, c, b, b, c, d);
    }
    // saias para esconder frestas entre LODs
    const edge = [];
    for (let i = 0; i <= n; i++) edge.push([i, 0]);
    for (let j = 0; j <= n; j++) edge.push([n, j]);
    for (let i = n; i >= 0; i--) edge.push([i, n]);
    for (let j = n; j >= 0; j--) edge.push([0, j]);
    const sk0 = k;
    for (const [i, j] of edge) { if (k >= verts + skirt) break; put(ix0 + i * step, iz0 + j * step, -6); }
    for (let e = 0; e < edge.length - 1 && sk0 + e + 1 < k; e++) {
      const [i0, j0] = edge[e], [i1, j1] = edge[e + 1];
      const a = j0 * (n + 1) + i0, b = j1 * (n + 1) + i1, sa = sk0 + e, sb = sk0 + e + 1;
      idx.push(a, sa, b, b, sa, sb, a, b, sa, b, sb, sa);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, k * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv.subarray(0, k * 2), 2));
    g.setAttribute('uv1', new THREE.BufferAttribute(uv1.subarray(0, k * 2), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.material);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  // atualiza LODs ao redor do jogador. budget = tiles construídos por chamada
  update(px, pz, viewDist, budget = 2) {
    const tileM = this.TILE * this.cell;
    const r = Math.ceil(viewDist / tileM) + 1;
    const ctx = Math.floor((px - this.x0) / tileM), ctz = Math.floor((pz - this.z0) / tileM);
    const maxTX = Math.ceil(this.W / this.TILE), maxTZ = Math.ceil(this.H / this.TILE);
    const want = new Map();
    for (let tz = ctz - r; tz <= ctz + r; tz++) for (let tx = ctx - r; tx <= ctx + r; tx++) {
      if (tx < 0 || tz < 0 || tx >= maxTX || tz >= maxTZ) continue;
      const cx = this.x0 + (tx + 0.5) * tileM, cz = this.z0 + (tz + 0.5) * tileM;
      const d = Math.hypot(cx - px, cz - pz) - tileM * 0.7;
      if (d > viewDist) continue;
      const step = d < 900 ? 1 : d < 2600 ? 2 : d < 5000 ? 4 : 8;
      want.set(tx + ',' + tz, { tx, tz, step, d });
    }
    // remove o que saiu
    for (const [key, t] of this.tiles) {
      const w = want.get(key);
      if (!w || w.step !== t.step) {
        if (!w || t.pending !== true) { /* mantém até o substituto ficar pronto */ }
        if (!w) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); this.tiles.delete(key); }
      }
    }
    const todo = [...want.entries()].filter(([key, w]) => { const t = this.tiles.get(key); return !t || t.step !== w.step; })
      .sort((a, b) => a[1].d - b[1].d);
    for (let i = 0; i < Math.min(budget, todo.length); i++) {
      const [key, w] = todo[i];
      const old = this.tiles.get(key);
      const mesh = this._buildTile(w.tx, w.tz, w.step);
      this.group.add(mesh);
      if (old) { this.group.remove(old.mesh); old.mesh.geometry.dispose(); }
      this.tiles.set(key, { mesh, step: w.step });
    }
    return todo.length;
  }
}

// Construções reais (Google Open Buildings + OSM) extrudadas com fachadas nordestinas:
// reboco colorido, barrado, janelas com grade, portões, portas de aço no comércio,
// telhado de telha colonial ou platibanda, caixas d'água azuis.
import * as THREE from 'three';
import { facadeAtlas, roofTiles, FACADE } from './textures.js';
import { SpatialGrid, hash2, pointInPoly } from './util.js';
import { CHUNK } from './roads.js';

const PALETTE = [
  [0.95, 0.94, 0.9], [0.98, 0.93, 0.78], [0.99, 0.88, 0.55], [0.72, 0.85, 0.95], [0.98, 0.78, 0.78],
  [0.7, 0.9, 0.72], [0.86, 0.78, 0.95], [0.85, 0.55, 0.4], [0.55, 0.75, 0.9], [0.98, 0.98, 0.98],
  [0.95, 0.7, 0.45], [0.6, 0.85, 0.8], [0.93, 0.6, 0.6], [0.9, 0.9, 0.6],
];
const BRICK = [0.72, 0.42, 0.3];
const BARRADO = [[0.35, 0.33, 0.32], [0.55, 0.22, 0.2], [0.2, 0.32, 0.55], [0.25, 0.45, 0.3], [0.62, 0.5, 0.35], [0.8, 0.8, 0.78], [0.45, 0.25, 0.45]];
// verdadeiro se o triângulo a,b,c (sentido anti-horário) aponta na direção de n
function facing(a, b, c, n) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  return cx * n[0] + cy * n[1] + cz * n[2] >= 0;
}

export class Buildings {
  constructor(list, terrain, roads) {
    this.list = list; this.T = terrain; this.roads = roads;
    this.grid = new SpatialGrid(32);
    this.chunks = new Map();
    this.built = new Map();
    for (let i = 0; i < list.length; i++) {
      const b = list[i]; const p = b.p;
      let minx = 1e9, minz = 1e9, maxx = -1e9, maxz = -1e9, cx = 0, cz = 0;
      for (let k = 0; k < p.length; k += 2) { minx = Math.min(minx, p[k]); maxx = Math.max(maxx, p[k]); minz = Math.min(minz, p[k + 1]); maxz = Math.max(maxz, p[k + 1]); cx += p[k]; cz += p[k + 1]; }
      const n = p.length / 2; b.cx = cx / n; b.cz = cz / n; b.id = i;
      b.minx = minx; b.maxx = maxx; b.minz = minz; b.maxz = maxz;
      // orienta polígono no sentido anti-horário (visto de cima, com z para baixo)
      let area = 0; for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) area += (p[j] * p[k + 1] - p[k] * p[j + 1]);
      b.area = Math.abs(area / 2);
      if (area < 0) { const q = []; for (let k = p.length - 2; k >= 0; k -= 2) q.push(p[k], p[k + 1]); b.p = q; }
      this.grid.insertAABB(minx, minz, maxx, maxz, b);
      const key = Math.floor(b.cx / CHUNK) + ',' + Math.floor(b.cz / CHUNK);
      let c = this.chunks.get(key); if (!c) { c = []; this.chunks.set(key, c); } c.push(b);
    }
    const fa = facadeAtlas(), rt = roofTiles();
    this.wallMat = new THREE.MeshStandardMaterial({ map: fa.map, normalMap: fa.normalMap, emissiveMap: fa.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: 0.92 });
    this.nightU = { value: 0 };
    this.wallMat.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = this.nightU; sh.uniforms.uMask = { value: fa.maskMap };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight; uniform sampler2D uMask; varying vec3 vWP;')
        .replace('#include <map_fragment>', 'vec4 texelColor = texture2D( map, vMapUv ); diffuseColor.rgb *= texelColor.rgb * mix(vec3(1.0), vColor, texture2D( uMask, vMapUv ).r);')
        .replace('#include <color_fragment>', '')
        .replace('#include <emissivemap_fragment>', `vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
          float cellR = fract(sin(dot(floor(vWP.xz / 3.1) + floor(vWP.y / 3.0) * 7.0, vec2(12.9898, 78.233))) * 43758.5453);
          totalEmissiveRadiance = emissiveColor.rgb * uNight * 1.6 * step(0.45, cellR) * (1.0 - vNormal.y);`);
    };
    this.roofMat = new THREE.MeshStandardMaterial({ map: rt.map, normalMap: rt.normalMap, roughnessMap: rt.roughnessMap, vertexColors: true, roughness: 1 });
    this.flatMat = new THREE.MeshStandardMaterial({ color: 0x9a968e, roughness: 0.95, vertexColors: true });
    this.tankMat = new THREE.MeshStandardMaterial({ color: 0x2a62b8, roughness: 0.5 });
    this.tankGeo = new THREE.CylinderGeometry(0.6, 0.55, 0.9, 12); this.tankGeo.translate(0, 0.45, 0);
    this.wallMats = [this.wallMat];
  }

  // pontos de contato para colisão da moto
  collide(x, z, r) {
    const near = this.grid.query(x, z, r + 1);
    let hit = null;
    for (const b of near) {
      if (x < b.minx - r || x > b.maxx + r || z < b.minz - r || z > b.maxz + r) continue;
      const p = b.p; const inside = pointInPoly(x, z, p);
      let best = 1e9, nx = 0, nz = 0;
      for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) {
        const ax = p[j], az = p[j + 1], bx = p[k], bz = p[k + 1];
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
        let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = ax + dx * t, cz = az + dz * t; const d = Math.hypot(x - cx, z - cz);
        if (d < best) { best = d; nx = (x - cx) / (d || 1); nz = (z - cz) / (d || 1); }
      }
      if (inside) { nx = -nx; nz = -nz; }
      const pen = inside ? best + r : r - best;
      if (pen > 0 && (!hit || pen > hit.pen)) hit = { pen, nx, nz, b };
    }
    return hit;
  }

  _addCollider(p) {
    let minx = 1e9, minz = 1e9, maxx = -1e9, maxz = -1e9;
    for (let k = 0; k < p.length; k += 2) { minx = Math.min(minx, p[k]); maxx = Math.max(maxx, p[k]); minz = Math.min(minz, p[k + 1]); maxz = Math.max(maxz, p[k + 1]); }
    this.grid.insertAABB(minx, minz, maxx, maxz, { p, minx, minz, maxx, maxz, muro: true, cx: (minx + maxx) / 2, cz: (minz + maxz) / 2 });
  }
  buildingAt(x, z) { for (const b of this.grid.query(x, z, 0)) if (!b.muro && pointInPoly(x, z, b.p)) return b; return null; }

  _front(b) {
    if (b.front !== undefined) return b.front;
    const rp = this.roads.nearestRoadPoint(b.cx, b.cz, 80);
    const p = b.p; let best = -1, bd = 1e9;
    if (rp) for (let k = 0, j = p.length - 2; k < p.length; j = k, k += 2) {
      const mx = (p[j] + p[k]) / 2, mz = (p[j + 1] + p[k + 1]) / 2; const d = Math.hypot(mx - rp.x, mz - rp.z);
      if (d < bd) { bd = d; best = k; }
    }
    b.front = best; b.roadDist = rp ? rp.d : 999;
    if (rp) { b.doorX = rp.x; b.doorZ = rp.z; b.roadW = rp.seg.road.w; }
    return best;
  }

  buildChunk(key) {
    const list = this.chunks.get(key); const group = new THREE.Group();
    if (!list) return group;
    const W = { pos: [], nor: [], uv: [], col: [], idx: [] }, R = { pos: [], nor: [], uv: [], col: [], idx: [] }, F = { pos: [], nor: [], uv: [], col: [], idx: [] };
    const tanks = [];
    const quad = (B, a, b, c, d, n, uvs, col) => {
      const o = B.pos.length / 3; B.pos.push(...a, ...b, ...c, ...d);
      for (let i = 0; i < 4; i++) { B.nor.push(...n); B.col.push(...col); }
      B.uv.push(...uvs);
      if (facing(a, b, c, n)) B.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); else B.idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
    };
    const tri = (B, a, b, c, n, uvs, col) => {
      const o = B.pos.length / 3; B.pos.push(...a, ...b, ...c);
      for (let i = 0; i < 3; i++) { B.nor.push(...n); B.col.push(...col); }
      B.uv.push(...uvs);
      if (facing(a, b, c, n)) B.idx.push(o, o + 1, o + 2); else B.idx.push(o, o + 2, o + 1);
    };
    const cellUV = (id, u0, u1, v0, v1) => {
      const N = 4, cx = id % N, cy = Math.floor(id / N), e = 0.004;
      const U0 = (cx + u0) / N + e, U1 = (cx + u1) / N - e;
      const V0 = 1 - (cy + 1 - v0) / N + e, V1 = 1 - (cy + 1 - v1) / N - e;
      return [U0, V0, U1, V0, U1, V1, U0, V1];
    };
    for (const b of list) {
      const p = b.p; const n = p.length / 2;
      const rnd = (k) => hash2(b.id * 7 + k, 31);
      const front = this._front(b);
      const dCenter = Math.hypot(b.cx, b.cz);
      const commercial = (b.k !== 'house' && b.k !== 'yes' && b.k !== 'residential') || (dCenter < 420 && rnd(1) < 0.45 && b.roadDist < 12);
      const brick = dCenter > 1800 && rnd(2) < 0.3;
      const col = brick ? BRICK : PALETTE[Math.floor(rnd(3) * PALETTE.length)];
      const col2 = BARRADO[Math.floor(rnd(33) * BARRADO.length)];
      const floorH = 3.0;
      const H = b.lv * floorH + 0.25;
      // base = menor altura do terreno nos vértices (casa assenta no chão)
      let base = 1e9; for (let k = 0; k < p.length; k += 2) base = Math.min(base, this.T.height(p[k], p[k + 1]));
      base -= 0.3; const top = base + 0.3 + H;
      for (let k = 0, j = (n - 1) * 2; k < p.length; j = k, k += 2) {
        const ax = p[j], az = p[j + 1], bx = p[k], bz = p[k + 1];
        const len = Math.hypot(bx - ax, bz - az); if (len < 0.2) continue;
        const nx = (bz - az) / len, nz = -(bx - ax) / len; // normal externa
        const isFront = k === front;
        const mods = Math.max(1, Math.round(len / 3));
        for (let m = 0; m < mods; m++) {
          const t0 = m / mods, t1 = (m + 1) / mods;
          const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
          for (let f = 0; f < b.lv; f++) {
            const y0 = f === 0 ? base : base + 0.3 + f * floorH, y1 = f === b.lv - 1 ? top : base + 0.3 + (f + 1) * floorH;
            let id = FACADE.PLAIN;
            const r = rnd(10 + m * 3 + f * 17 + k * 101);
            if (isFront) {
              if (f === 0) {
                if (commercial) id = r < 0.45 ? FACADE.SHOP_ROLL : r < 0.7 ? FACADE.SHOP_GLASS : r < 0.8 ? 12 : FACADE.DOOR_WIN;
                else if (m === Math.floor(mods / 2)) id = r < 0.5 ? FACADE.DOOR_WOOD : r < 0.8 ? FACADE.DOOR_WIN : FACADE.GATE;
                else id = r < 0.35 ? FACADE.WIN_GRILLE : r < 0.6 ? FACADE.WIN_SHUTTER : r < 0.72 ? FACADE.GATE : r < 0.8 ? FACADE.GARAGE : r < 0.9 ? 15 : FACADE.PLAIN;
              } else id = r < 0.5 ? FACADE.WIN_GLASS : r < 0.8 ? 13 : FACADE.WIN_GRILLE;
            } else id = r < 0.6 ? FACADE.PLAIN : r < 0.75 ? FACADE.PLAIN2 : r < 0.9 ? FACADE.WIN_SMALL : FACADE.WIN_GRILLE;
            const vTop = f === b.lv - 1 ? Math.min(1, (y1 - y0) / floorH) : 1;
            quad(W, [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], [nx, 0, nz], cellUV(id, 0, 1, 0, vTop), col);
          }
          // barrado (rodapé pintado de outra cor, comum no Nordeste)
          if (!brick && (isFront || rnd(40 + k) < 0.5)) {
            const o = 0.02, yb = base + 0.3 + 0.75;
            quad(W, [x0 + nx * o, base, z0 + nz * o], [x1 + nx * o, base, z1 + nz * o], [x1 + nx * o, yb, z1 + nz * o], [x0 + nx * o, yb, z0 + nz * o], [nx, 0, nz], cellUV(0, 0, 1, 0, 0.3), col2);
          }
        }
      }
      // muro baixo + portão na frente das casas afastadas da rua
      if (front >= 0 && b.doorX !== undefined && b.roadDist < 16 && rnd(50) < 0.55 && !commercial && Math.hypot(((p[(front - 2 + p.length) % p.length] + p[front]) / 2) - b.doorX, ((p[(front - 1 + p.length) % p.length] + p[front + 1]) / 2) - b.doorZ) - (b.roadW || 5) / 2 > 3.5) {
        const j = (front - 2 + p.length) % p.length;
        const ax = p[j], az = p[j + 1], bx = p[front], bz = p[front + 1];
        const len = Math.hypot(bx - ax, bz - az), nx = (bz - az) / len, nz = -(bx - ax) / len;
        const fdist = Math.hypot((ax + bx) / 2 - b.doorX, (az + bz) / 2 - b.doorZ) - (b.roadW || 5) / 2 - 2.3;
        const off = Math.min(fdist, 6), mh = 1.3, tt = 0.15;
        const P0 = [ax + nx * off, az + nz * off], P1 = [bx + nx * off, bz + nz * off];
        const mcol = rnd(51) < 0.5 ? col : PALETTE[Math.floor(rnd(52) * PALETTE.length)];
        const g0 = 0.38, g1 = 0.62; // portão no meio
        for (const [t0, t1, gate] of [[0, g0, 0], [g0, g1, 1], [g1, 1, 0]]) {
          const xa = P0[0] + (P1[0] - P0[0]) * t0, za = P0[1] + (P1[1] - P0[1]) * t0, xb = P0[0] + (P1[0] - P0[0]) * t1, zb = P0[1] + (P1[1] - P0[1]) * t1;
          const yb = this.T.height((xa + xb) / 2, (za + zb) / 2) - 0.2, h2 = gate ? 1.5 : mh;
          const id2 = gate ? FACADE.GATE : FACADE.PLAIN2;
          quad(W, [xa, yb, za], [xb, yb, zb], [xb, yb + h2, zb], [xa, yb + h2, za], [nx, 0, nz], gate ? cellUV(id2, 0.08, 0.92, 0.22, 1) : cellUV(id2, 0, (t1 - t0) * len / 3, 0, 0.45), gate ? [1, 1, 1] : mcol);
          quad(W, [xb - nx * tt, yb, zb - nz * tt], [xa - nx * tt, yb, za - nz * tt], [xa - nx * tt, yb + h2, za - nz * tt], [xb - nx * tt, yb + h2, zb - nz * tt], [-nx, 0, -nz], cellUV(0, 0, 1, 0, 0.45), mcol);
          if (!gate) quad(W, [xa, yb + h2, za], [xb, yb + h2, zb], [xb - nx * tt, yb + h2, zb - nz * tt], [xa - nx * tt, yb + h2, za - nz * tt], [0, 1, 0], cellUV(0, 0, 0.1, 0.9, 1), mcol);
          if (!gate && !b.muroDone) this._addCollider([xa, za, xb, zb, xb - nx * tt, zb - nz * tt, xa - nx * tt, za - nz * tt]);
        }
        // laterais do muro até a casa
        for (const [X, Z] of [[ax, az], [bx, bz]]) {
          const xo = X + nx * off, zo = Z + nz * off, yb = this.T.height(xo, zo) - 0.2;
          const sx = -nz, sz = nx;
          quad(W, [X, yb, Z], [xo, yb, zo], [xo, yb + mh, zo], [X, yb + mh, Z], [sx, 0, sz], cellUV(0, 0, off / 3, 0, 0.45), mcol);
          quad(W, [xo, yb, zo], [X, yb, Z], [X, yb + mh, Z], [xo, yb + mh, zo], [-sx, 0, -sz], cellUV(0, 0, off / 3, 0, 0.45), mcol);
          if (!b.muroDone) this._addCollider([X, Z, xo, zo, xo + sx * 0.15, zo + sz * 0.15, X + sx * 0.15, Z + sz * 0.15]);
        }
        b.muroDone = true;
      }
      // telhado
      const gable = n === 4 && !commercial && rnd(4) < 0.72 && b.area < 700;
      if (gable) {
        // eixo da cumeeira ao longo do lado maior
        const e0 = Math.hypot(p[2] - p[0], p[3] - p[1]), e1 = Math.hypot(p[4] - p[2], p[5] - p[3]);
        const o = e0 >= e1 ? 0 : 1; // aresta inicial do lado longo
        const P = (i) => [p[((i + o) % 4) * 2], p[((i + o) % 4) * 2 + 1]];
        const [A, B, C, D] = [P(0), P(1), P(2), P(3)]; // A-B lado longo, B-C lado curto
        const short = Math.hypot(C[0] - B[0], C[1] - B[1]);
        const rise = short * 0.5 * 0.32; const ov = 0.45;
        const ex = (q, dx, dz) => [q[0] + dx, q[1] + dz];
        // vetores
        const ux = (B[0] - A[0]) / Math.hypot(B[0] - A[0], B[1] - A[1]), uz = (B[1] - A[1]) / Math.hypot(B[0] - A[0], B[1] - A[1]);
        const vx = (D[0] - A[0]) / short, vz = (D[1] - A[1]) / short;
        const A2 = ex(A, -ux * ov - vx * ov, -uz * ov - vz * ov), B2 = ex(B, ux * ov - vx * ov, uz * ov - vz * ov);
        const C2 = ex(C, ux * ov + vx * ov, uz * ov + vz * ov), D2 = ex(D, -ux * ov + vx * ov, -uz * ov + vz * ov);
        const M1 = [(A2[0] + D2[0]) / 2, (A2[1] + D2[1]) / 2], M2 = [(B2[0] + C2[0]) / 2, (B2[1] + C2[1]) / 2];
        const yE = top - 0.12, yR = top + rise;
        const L = Math.hypot(B2[0] - A2[0], B2[1] - A2[1]) / 1.3, S2 = (short / 2 + ov) / 1.3;
        const rc = [0.85 + rnd(5) * 0.2, 0.85 + rnd(6) * 0.15, 0.85 + rnd(6) * 0.15];
        const n1 = new THREE.Vector3(-vx * rise, short / 2, -vz * rise).normalize();
        const n2 = new THREE.Vector3(vx * rise, short / 2, vz * rise).normalize();
        quad(R, [A2[0], yE, A2[1]], [M1[0], yR, M1[1]], [M2[0], yR, M2[1]], [B2[0], yE, B2[1]], [n1.x, n1.y, n1.z], [0, 0, 0, S2, L, S2, L, 0], rc);
        quad(R, [C2[0], yE, C2[1]], [M2[0], yR, M2[1]], [M1[0], yR, M1[1]], [D2[0], yE, D2[1]], [n2.x, n2.y, n2.z], [0, 0, 0, S2, L, S2, L, 0], rc);
        // cumeeira (telhas de capa) e testeira dos beirais
        const rc2 = rc.map((v) => v * 0.8), hw = 0.14;
        quad(R, [M1[0] - vx * hw, yR - 0.03, M1[1] - vz * hw], [M2[0] - vx * hw, yR - 0.03, M2[1] - vz * hw], [M2[0], yR + 0.07, M2[1]], [M1[0], yR + 0.07, M1[1]], [n1.x, n1.y, n1.z], [0, 0, L, 0, L, 0.15, 0, 0.15], rc2);
        quad(R, [M2[0] + vx * hw, yR - 0.03, M2[1] + vz * hw], [M1[0] + vx * hw, yR - 0.03, M1[1] + vz * hw], [M1[0], yR + 0.07, M1[1]], [M2[0], yR + 0.07, M2[1]], [n2.x, n2.y, n2.z], [0, 0, L, 0, L, 0.15, 0, 0.15], rc2);
        const fasc = [0.92, 0.9, 0.86];
        quad(F, [A2[0], yE - 0.18, A2[1]], [B2[0], yE - 0.18, B2[1]], [B2[0], yE, B2[1]], [A2[0], yE, A2[1]], [-vx, 0, -vz], [0, 0, 1, 0, 1, 1, 0, 1], fasc);
        quad(F, [C2[0], yE - 0.18, C2[1]], [D2[0], yE - 0.18, D2[1]], [D2[0], yE, D2[1]], [C2[0], yE, C2[1]], [vx, 0, vz], [0, 0, 1, 0, 1, 1, 0, 1], fasc);
        // forro sob o beiral (sombra)
        quad(F, [A2[0], yE - 0.05, A2[1]], [B2[0], yE - 0.05, B2[1]], [B[0], top - 0.05, B[1]], [A[0], top - 0.05, A[1]], [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [0.5, 0.45, 0.4]);
        quad(F, [C2[0], yE - 0.05, C2[1]], [D2[0], yE - 0.05, D2[1]], [D[0], top - 0.05, D[1]], [C[0], top - 0.05, C[1]], [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [0.5, 0.45, 0.4]);
        // oitões (triângulos das paredes laterais)
        const gx1 = [(A[0] + D[0]) / 2, (A[1] + D[1]) / 2], gx2 = [(B[0] + C[0]) / 2, (B[1] + C[1]) / 2];
        tri(W, [D[0], top, D[1]], [A[0], top, A[1]], [gx1[0], top + rise - 0.1, gx1[1]], [-ux, 0, -uz], cellUV(0, 0, 1, 0, 0.3).slice(0, 6), col);
        tri(W, [B[0], top, B[1]], [C[0], top, C[1]], [gx2[0], top + rise - 0.1, gx2[1]], [ux, 0, uz], cellUV(0, 0, 1, 0, 0.3).slice(0, 6), col);
      } else {
        // laje com platibanda
        const pb = 0.7, inset = 0.18;
        const g = this._fan(p, top + pb * 0.25);
        const c2 = [0.75 + rnd(7) * 0.2, 0.75 + rnd(7) * 0.2, 0.75 + rnd(7) * 0.2];
        for (const t of g) tri(F, t[0], t[1], t[2], [0, 1, 0], [0, 0, 1, 0, 0, 1], c2);
        for (let k = 0, j = (n - 1) * 2; k < p.length; j = k, k += 2) {
          const ax = p[j], az = p[j + 1], bx = p[k], bz = p[k + 1];
          const len = Math.hypot(bx - ax, bz - az); if (len < 0.2) continue;
          const nx = (bz - az) / len, nz = -(bx - ax) / len;
          quad(W, [ax, top, az], [bx, top, bz], [bx, top + pb, bz], [ax, top + pb, az], [nx, 0, nz], cellUV(0, 0, len / 3, 0.76, 1), col);
          quad(W, [bx - nx * inset, top + pb, bz - nz * inset], [ax - nx * inset, top + pb, az - nz * inset], [ax, top + pb, az], [bx, top + pb, bz], [0, 1, 0], cellUV(0, 0, 0.1, 0.9, 1), col);
          quad(W, [bx - nx * inset, top + 0.15, bz - nz * inset], [ax - nx * inset, top + 0.15, az - nz * inset], [ax - nx * inset, top + pb, az - nz * inset], [bx - nx * inset, top + pb, bz - nz * inset], [-nx, 0, -nz], cellUV(0, 0, len / 3, 0.76, 1), col.map((v) => v * 0.8));
        }
        if (rnd(8) < 0.55) tanks.push([b.cx + (rnd(9) - 0.5) * 2, top + 0.2, b.cz + (rnd(11) - 0.5) * 2]);
      }
    }
    const mk = (B, mat, shadow = true) => {
      if (!B.pos.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
      g.setIndex(B.idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
    };
    mk(W, this.wallMat); mk(R, this.roofMat); mk(F, this.flatMat);
    if (tanks.length) {
      const im = new THREE.InstancedMesh(this.tankGeo, this.tankMat, tanks.length);
      const m4 = new THREE.Matrix4();
      tanks.forEach((t, i) => { m4.makeTranslation(t[0], t[1], t[2]); im.setMatrixAt(i, m4); });
      im.castShadow = true; group.add(im);
    }
    return group;
  }
  _fan(p, y) {
    // triangulação por "ear clipping" simples
    const n = p.length / 2; const idx = [...Array(n).keys()]; const out = [];
    const X = (i) => p[i * 2], Z = (i) => p[i * 2 + 1];
    let guard = 0;
    while (idx.length > 3 && guard++ < 500) {
      let cut = false;
      for (let i = 0; i < idx.length; i++) {
        const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
        const cr = (X(b) - X(a)) * (Z(c) - Z(a)) - (Z(b) - Z(a)) * (X(c) - X(a));
        if (cr <= 0) continue;
        let ok = true;
        for (const q of idx) { if (q === a || q === b || q === c) continue; if (pointInPoly(X(q), Z(q), [X(a), Z(a), X(b), Z(b), X(c), Z(c)])) { ok = false; break; } }
        if (!ok) continue;
        out.push([[X(a), y, Z(a)], [X(c), y, Z(c)], [X(b), y, Z(b)]]); idx.splice(i, 1); cut = true; break;
      }
      if (!cut) break;
    }
    if (idx.length === 3) { const [a, b, c] = idx; out.push([[X(a), y, Z(a)], [X(c), y, Z(c)], [X(b), y, Z(b)]]); }
    return out;
  }

  update(scene, px, pz, radius, budget = 1) {
    const r = Math.ceil(radius / CHUNK);
    const cx = Math.floor(px / CHUNK), cz = Math.floor(pz / CHUNK);
    const want = new Set();
    for (let z = cz - r; z <= cz + r; z++) for (let x = cx - r; x <= cx + r; x++) {
      if (((x + 0.5) * CHUNK - px) ** 2 + ((z + 0.5) * CHUNK - pz) ** 2 > (radius + CHUNK * 0.7) ** 2) continue;
      want.add(x + ',' + z);
    }
    for (const [k, g] of this.built) if (!want.has(k)) { scene.remove(g); g.traverse((o) => o.geometry && o.geometry !== this.tankGeo && o.geometry.dispose()); this.built.delete(k); }
    const todo = [...want].filter((k) => !this.built.has(k) && this.chunks.has(k))
      .map((k) => { const [x, z] = k.split(',').map(Number); return [k, ((x + 0.5) * CHUNK - px) ** 2 + ((z + 0.5) * CHUNK - pz) ** 2]; })
      .sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < Math.min(budget, todo.length); i++) { const g = this.buildChunk(todo[i][0]); scene.add(g); this.built.set(todo[i][0], g); }
    return todo.length;
  }
}

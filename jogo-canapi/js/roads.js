// Malha viária real (OpenStreetMap): geometria 3D por chunks, consulta de superfície para a física,
// grafo para o GPS (A*), calçadas, meio-fio e postes de iluminação nas áreas urbanas.
import * as THREE from 'three';
import { asphalt, pavingStones, dirt, sidewalk } from './textures.js';
import { SpatialGrid, distToSegment, mulberry32 } from './util.js';

export const SURFACES = {
  asphalt: { mu: 1.0, muWet: 0.68, roll: 0.015, bump: 0.004, name: 'Asfalto' },
  paving_stones: { mu: 0.82, muWet: 0.52, roll: 0.022, bump: 0.018, name: 'Paralelepípedo' },
  gravel: { mu: 0.68, muWet: 0.55, roll: 0.035, bump: 0.03, name: 'Cascalho' },
  dirt: { mu: 0.7, muWet: 0.42, roll: 0.03, bump: 0.025, name: 'Terra' },
  sand: { mu: 0.55, muWet: 0.5, roll: 0.08, bump: 0.02, name: 'Areia' },
  offroad: { mu: 0.6, muWet: 0.38, roll: 0.06, bump: 0.05, name: 'Caatinga' },
};

const CHUNK = 256;

export class RoadNetwork {
  constructor(data, terrain, places) {
    this.terrain = terrain;
    const N = data.nodes; this.nx = new Float32Array(N.length / 2); this.nz = new Float32Array(N.length / 2);
    for (let i = 0; i < this.nx.length; i++) { this.nx[i] = N[i * 2]; this.nz[i] = N[i * 2 + 1]; }
    this.roads = data.roads;
    this.places = places;
    this.adj = Array.from({ length: this.nx.length }, () => []);
    this.segGrid = new SpatialGrid(24);
    this.nodeGrid = new SpatialGrid(64);
    this.chunks = new Map(); // key -> {pieces: [...], lamps: [], fences: []}
    this.degree = new Uint8Array(this.nx.length);
    this.built = new Map();
    this.mats = this._materials();
    this._prepare();
  }

  _materials() {
    const mk = (set, extra = {}) => new THREE.MeshStandardMaterial({
      map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, roughness: 1, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, ...extra,
    });
    const m = {
      asphalt: mk(asphalt(true)), asphaltPlain: mk(asphalt(false)),
      paving_stones: mk(pavingStones()), dirt: mk(dirt()), gravel: mk(dirt(), { color: 0xd8d0c0 }), sand: mk(dirt(), { color: 0xffe8c0 }),
      sidewalk: mk(sidewalk(), { polygonOffsetFactor: -1 }), curb: new THREE.MeshStandardMaterial({ color: 0xd9d6cc, roughness: 0.9, side: THREE.DoubleSide }),
      pole: new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.6, metalness: 0.6 }),
      lamp: new THREE.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffcf7a, emissiveIntensity: 0 }),
    };
    // acostamento: terra com borda que some no terreno
    const ac = document.createElement('canvas'); ac.width = 64; ac.height = 4; const ax = ac.getContext('2d');
    const gr = ax.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, '#bbb'); gr.addColorStop(1, '#000'); ax.fillStyle = gr; ax.fillRect(0, 0, 64, 4);
    const alpha = new THREE.CanvasTexture(ac);
    m.shoulder = new THREE.MeshStandardMaterial({ map: dirt().map, normalMap: dirt().normalMap, alphaMap: alpha, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, color: 0xd8c8b0 });
    // poça de luz dos postes
    const lc = document.createElement('canvas'); lc.width = lc.height = 128; const lx = lc.getContext('2d');
    const rg = lx.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,200,120,0.9)'); rg.addColorStop(0.4, 'rgba(255,180,100,0.35)'); rg.addColorStop(1, 'rgba(255,170,90,0)');
    lx.fillStyle = rg; lx.fillRect(0, 0, 128, 128);
    m.pool = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, fog: true });
    m.post = new THREE.MeshStandardMaterial({ color: 0x6b5843, roughness: 1 });
    m.wire = new THREE.LineBasicMaterial({ color: 0x55575a, transparent: true, opacity: 0.8 });
    this.wetMats = [m.asphalt, m.asphaltPlain, m.paving_stones, m.dirt, m.gravel, m.sidewalk];
    this.wetU = { value: 0 };
    const noiseTex = dirt().map;
    for (const mm of this.wetMats) {
      mm.onBeforeCompile = (sh) => {
        sh.uniforms.uWet = this.wetU; sh.uniforms.uNoise = { value: noiseTex };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed,1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet; uniform sampler2D uNoise; varying vec3 vWP; float puddle;')
          .replace('#include <map_fragment>', `#include <map_fragment>
            float pn = texture2D(uNoise, vWP.xz * 0.045).r * 0.6 + texture2D(uNoise, vWP.xz * 0.011).r * 0.4;
            puddle = smoothstep(0.62 - uWet * 0.12, 0.66 - uWet * 0.12, pn) * step(0.05, uWet);
            diffuseColor.rgb *= mix(1.0, 0.45, puddle);`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.03, puddle);')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, vNormal, puddle));');
      };
    }
    for (const mm of this.wetMats) mm.userData.baseColor = mm.color.clone();
    return m;
  }

  setWet(w) {
    this.wetU.value = w;
    for (const m of this.wetMats) {
      m.roughness = 1 - w * 0.55;
      m.color.copy(m.userData.baseColor).multiplyScalar(1 - w * 0.35);
      m.envMapIntensity = 1 + w * 1.5;
    }
  }
  setNight(n) { this.mats.lamp.emissiveIntensity = n * 3.5; this.mats.pool.opacity = n; }

  isUrban(x, z) {
    for (const p of this.places) {
      const r = p.t === 'town' ? 1600 : p.t === 'village' ? 600 : p.houses > 100 ? 450 : 260;
      if ((x - p.x) ** 2 + (z - p.z) ** 2 < r * r) return true;
    }
    return false;
  }

  _prepare() {
    const rnd = mulberry32(99);
    for (let ri = 0; ri < this.roads.length; ri++) {
      const r = this.roads[ri];
      const ids = r.i;
      for (let k = 0; k < ids.length; k++) this.degree[ids[k]]++;
      r.urban = this.isUrban(this.nx[ids[ids.length >> 1]], this.nz[ids[ids.length >> 1]]);
      r.len = 0;
      for (let k = 0; k < ids.length - 1; k++) {
        const a = ids[k], b = ids[k + 1];
        const ax = this.nx[a], az = this.nz[a], bx = this.nx[b], bz = this.nz[b];
        const len = Math.hypot(bx - ax, bz - az);
        r.len += len;
        this.adj[a].push({ to: b, len, road: ri });
        if (!r.ow) this.adj[b].push({ to: a, len, road: ri });
        else this.adj[b].push({ to: a, len: len * 1.0, road: ri, contra: true });
        const seg = { ax, az, bx, bz, road: r, ri };
        const pad = r.w;
        this.segGrid.insertAABB(Math.min(ax, bx) - pad, Math.min(az, bz) - pad, Math.max(ax, bx) + pad, Math.max(az, bz) + pad, seg);
      }
    }
    for (let i = 0; i < this.nx.length; i++) if (this.adj[i].length) this.nodeGrid.insertAABB(this.nx[i], this.nz[i], this.nx[i], this.nz[i], i);
    // corta cada via em pedaços por chunk, reamostrando a cada ~3 m
    for (let ri = 0; ri < this.roads.length; ri++) {
      const r = this.roads[ri]; const ids = r.i;
      const pts = [];
      for (let k = 0; k < ids.length - 1; k++) {
        const a = ids[k], b = ids[k + 1];
        const ax = this.nx[a], az = this.nz[a], bx = this.nx[b], bz = this.nz[b];
        const len = Math.hypot(bx - ax, bz - az); const n = Math.max(1, Math.ceil(len / 3));
        for (let s = 0; s < n; s++) { const t = s / n; pts.push([ax + (bx - ax) * t, az + (bz - az) * t, s === 0 ? a : -1]); }
      }
      const last = ids[ids.length - 1]; pts.push([this.nx[last], this.nz[last], last]);
      let cur = null, curKey = null;
      for (let p = 0; p < pts.length; p++) {
        const q = pts[p];
        const nq = pts[Math.min(p + 1, pts.length - 1)];
        const key = Math.floor((q[0] + nq[0]) / 2 / CHUNK) + ',' + Math.floor((q[1] + nq[1]) / 2 / CHUNK);
        if (key !== curKey) {
          if (cur) cur.pts.push(q);
          cur = { ri, pts: [], prev: p > 0 ? pts[p - 1] : null };
          curKey = key; this._chunk(key).pieces.push(cur);
        }
        cur.pts.push(q);
      }
      // cercas de estaca e arame nas estradas rurais
      if (!r.urban && (r.t === 'unclassified' || r.t === 'track' || r.t === 'tertiary' || r.t === 'trunk' || r.t === 'primary')) {
        for (const side of [-1, 1]) {
          let on = rnd() < 0.6, run = 0;
          for (let p = 1; p < pts.length; p++) {
            run += 3; if (run > 40 + rnd() * 120) { run = 0; on = rnd() < 0.6; }
            if (!on) continue;
            const a = pts[p - 1], b = pts[p]; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
            const off = r.w / 2 + 2.6 + (r.t === 'trunk' ? 6 : 0);
            const ox = -dz / l * off * side, oz = dx / l * off * side;
            this._chunk(Math.floor(a[0] / CHUNK) + ',' + Math.floor(a[1] / CHUNK)).fences.push([a[0] + ox, a[1] + oz, b[0] + ox, b[1] + oz]);
          }
        }
      }
      // postes de luz nas vias urbanas
      if (r.urban && r.s !== 'dirt' || (r.urban && r.t === 'residential')) {
        let acc = rnd() * 30;
        for (let p = 1; p < pts.length; p++) {
          const d = Math.hypot(pts[p][0] - pts[p - 1][0], pts[p][1] - pts[p - 1][1]); acc += d;
          if (acc > 38) {
            acc = 0;
            const dx = pts[p][0] - pts[p - 1][0], dz = pts[p][1] - pts[p - 1][1], l = Math.hypot(dx, dz) || 1;
            const side = (p % 2 ? 1 : -1);
            const off = r.w / 2 + 1.2;
            const x = pts[p][0] - dz / l * off * side, z = pts[p][1] + dx / l * off * side;
            this._chunk(Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK)).lamps.push([x, z, Math.atan2(dz, dx), side]);
          }
        }
      }
    }
  }
  _chunk(key) { let c = this.chunks.get(key); if (!c) { c = { pieces: [], lamps: [], fences: [] }; this.chunks.set(key, c); } return c; }

  // ----------------------------------------------------------- consulta para a física
  surfaceAt(x, z) {
    const segs = this.segGrid.query(x, z, 1);
    let best = null, bd = 1e9;
    for (const s of segs) {
      const r = distToSegment(x, z, s.ax, s.az, s.bx, s.bz);
      const lim = s.road.w / 2 + 0.3;
      if (r.d < lim && r.d - lim < bd) { bd = r.d - lim; best = s; }
    }
    return best ? { surf: best.road.s, road: best.road, seg: best } : { surf: 'offroad', road: null };
  }
  nearestNode(x, z, maxR = 400) {
    for (let r = 64; r <= maxR * 2; r *= 2) {
      const ns = this.nodeGrid.query(x, z, r);
      let best = -1, bd = 1e18;
      for (const i of ns) { const d = (this.nx[i] - x) ** 2 + (this.nz[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
      if (best >= 0) return best;
    }
    return -1;
  }
  nearestRoadPoint(x, z, maxR = 300) {
    for (let r = 24; r <= maxR; r *= 2) {
      const segs = this.segGrid.query(x, z, r);
      let best = null, bd = 1e9;
      for (const s of segs) { const q = distToSegment(x, z, s.ax, s.az, s.bx, s.bz); if (q.d < bd) { bd = q.d; best = { x: q.cx, z: q.cz, d: q.d, seg: s, heading: Math.atan2(s.bx - s.ax, s.bz - s.az) }; } }
      if (best) return best;
    }
    return null;
  }
  streetName(x, z) {
    const segs = this.segGrid.query(x, z, 60);
    let best = null, bd = 1e9;
    for (const s of segs) { if (!s.road.n) continue; const q = distToSegment(x, z, s.ax, s.az, s.bx, s.bz); if (q.d < bd) { bd = q.d; best = s.road.n; } }
    return best;
  }

  // ----------------------------------------------------------- GPS: A*
  route(fromX, fromZ, toX, toZ) {
    const s = this.nearestNode(fromX, fromZ), t = this.nearestNode(toX, toZ);
    if (s < 0 || t < 0) return null;
    const n = this.nx.length;
    const g = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1);
    const tx = this.nx[t], tz = this.nz[t];
    const heap = new MinHeap();
    g[s] = 0; heap.push(s, Math.hypot(this.nx[s] - tx, this.nz[s] - tz));
    const closed = new Uint8Array(n);
    let iter = 0;
    while (heap.size && iter++ < 200000) {
      const u = heap.pop();
      if (u === t) break;
      if (closed[u]) continue; closed[u] = 1;
      for (const e of this.adj[u]) {
        const road = this.roads[e.road];
        // custo por tempo: asfalto é mais rápido que terra
        const sp = road.s === 'asphalt' ? 1 : road.s === 'paving_stones' ? 1.35 : 1.6;
        const c = g[u] + e.len * sp * (e.contra ? 4 : 1);
        if (c < g[e.to]) { g[e.to] = c; came[e.to] = u; heap.push(e.to, c + Math.hypot(this.nx[e.to] - tx, this.nz[e.to] - tz)); }
      }
    }
    if (came[t] < 0 && s !== t) return null;
    const path = []; let c = t;
    while (c >= 0) { path.push(this.nx[c], this.nz[c]); if (c === s) break; c = came[c]; }
    const out = [];
    for (let i = path.length - 2; i >= 0; i -= 2) out.push(path[i], path[i + 1]);
    let len = 0; for (let i = 2; i < out.length; i += 2) len += Math.hypot(out[i] - out[i - 2], out[i + 1] - out[i - 1]);
    return { pts: out, len };
  }

  // ----------------------------------------------------------- geometria
  _ribbon(pts, prev, halfW, yOff, uScale = 1, vScale = 0.25) {
    const T = this.terrain; const n = pts.length;
    const pos = [], uv = [], idx = [];
    let v = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const a = i > 0 ? pts[i - 1] : (prev || p), b = i < n - 1 ? pts[i + 1] : p;
      let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      if (i > 0) v += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) * vScale;
      // 3 colunas (borda, centro, borda) para acompanhar o relevo também na largura
      const lx = p[0] - dz * halfW, lz = p[1] + dx * halfW, rx = p[0] + dz * halfW, rz = p[1] - dx * halfW;
      const hc = T.height(p[0], p[1]);
      pos.push(lx, Math.max(T.height(lx, lz), hc - 0.25) + yOff, lz, p[0], hc + yOff, p[1], rx, Math.max(T.height(rx, rz), hc - 0.25) + yOff, rz);
      uv.push(0, v, uScale / 2, v, uScale, v);
      if (i > 0) { const k = i * 3, q = k - 3; idx.push(q, k, q + 1, q + 1, k, k + 1, q + 1, k + 1, q + 2, q + 2, k + 1, k + 2); }
    }
    return { pos, uv, idx };
  }

  // subdivide a polilinha (nós do OSM podem estar a 50+ m) para a fita seguir o terreno sem flutuar/afundar
  _dense(pc, maxLen) {
    if (pc._d) return pc._d;
    const out = [];
    for (let i = 0; i < pc.pts.length; i++) {
      const p = pc.pts[i];
      if (i > 0) {
        const a = pc.pts[i - 1], L = Math.hypot(p[0] - a[0], p[1] - a[1]), n = Math.ceil(L / maxLen);
        for (let k = 1; k < n; k++) out.push([a[0] + (p[0] - a[0]) * (k / n), a[1] + (p[1] - a[1]) * (k / n), -1]);
      }
      out.push(p);
    }
    pc._d = { ...pc, pts: out };
    return pc._d;
  }

  _edge(pts, prev, inner, outer, side, yOff) {
    const T = this.terrain; const pos = [], uv = [], idx = []; let v = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], a = i > 0 ? pts[i - 1] : (prev || p), b = i < pts.length - 1 ? pts[i + 1] : p;
      let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const nx = -dz * side, nz = dx * side;
      if (i > 0) v += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) * 0.25;
      const ix = p[0] + nx * inner, iz = p[1] + nz * inner, ox = p[0] + nx * outer, oz = p[1] + nz * outer;
      pos.push(ix, T.height(ix, iz) + yOff, iz, ox, T.height(ox, oz) + yOff * 0.5, oz); uv.push(0, v, 1, v);
      if (i > 0) { const k = i * 2; if (side < 0) idx.push(k - 2, k, k - 1, k - 1, k, k + 1); else idx.push(k - 1, k + 1, k - 2, k - 2, k + 1, k); }
    }
    return { pos, uv, idx };
  }
  buildChunk(key) {
    const c = this.chunks.get(key); const group = new THREE.Group();
    if (!c) return group;
    const buckets = {};
    const add = (mat, geo) => { const b = buckets[mat] || (buckets[mat] = { pos: [], uv: [], idx: [] }); const o = b.pos.length / 3; b.pos.push(...geo.pos); b.uv.push(...geo.uv); for (const i of geo.idx) b.idx.push(i + o); };
    const junctions = new Set();
    for (const pc0 of c.pieces) {
      const pc = this._dense(pc0, 2.5);
      const r = this.roads[pc.ri];
      const y = 0.06 + r.k * 0.012;
      let mat = r.s === 'asphalt' ? (r.l >= 2 && r.w >= 6.5 ? 'asphalt' : 'asphaltPlain') : r.s;
      if (!this.mats[mat]) mat = 'dirt';
      add(mat, this._ribbon(pc.pts, pc.prev, r.w / 2, y, r.s === 'paving_stones' ? r.w / 1.4 : 1, mat.startsWith('asphalt') ? 0.25 : r.s === 'paving_stones' ? 1 / 1.4 : 0.2));
      for (const p of pc.pts) if (p[2] >= 0 && this.degree[p[2]] >= 3) junctions.add(p[2]);
      if (!(r.urban && r.s !== 'dirt') && r.t !== 'path') for (const side of [-1, 1]) add('shoulder', this._edge(pc.pts, pc.prev, r.w / 2 - 0.3, r.w / 2 + (r.s === 'asphalt' ? 1.6 : 1.1), side, y - 0.01));
      // calçada + meio-fio em ruas urbanas pavimentadas
      if (r.urban && r.s !== 'dirt' && r.t !== 'trunk' && r.t !== 'track') {
        for (const side of [-1, 1]) {
          const seg = [];
          for (let i = 0; i < pc.pts.length; i++) {
            const p = pc.pts[i];
            const near = this._nearJunction(p[0], p[1], r.w / 2 + 3.5);
            if (near) { if (seg.length > 1) this._sidewalk(seg, r, side, add); seg.length = 0; } else seg.push(p);
          }
          if (seg.length > 1) this._sidewalk(seg, r, side, add);
        }
      }
    }
    // discos de cruzamento
    for (const j of junctions) {
      let best = null;
      for (const e of this.adj[j]) { const r = this.roads[e.road]; if (!best || r.k > best.k) best = r; }
      if (!best) continue;
      // disco do cruzamento em 2 anéis, com UV planar na mesma escala da rua (sem textura esticada)
      const x = this.nx[j], z = this.nz[j], R = best.w / 2, seg = 20;
      const mat = best.s === 'asphalt' ? 'asphaltPlain' : this.mats[best.s] ? best.s : 'dirt';
      const su = mat === 'paving_stones' ? 1 / 1.4 : 1 / best.w, sv = mat === 'paving_stones' ? 1 / 1.4 : mat === 'dirt' ? 0.2 : 0.25;
      const yo = 0.065 + best.k * 0.012 + 0.004, T = this.terrain;
      const pos = [x, T.height(x, z) + yo, z], uv = [0, 0], idx = [];
      for (let ring = 1; ring <= 2; ring++) for (let s = 0; s < seg; s++) {
        const a = (s / seg) * Math.PI * 2, rr = R * ring / 2, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
        pos.push(px, T.height(px, pz) + yo, pz); uv.push((px - x) * su, (pz - z) * sv);
      }
      for (let s = 0; s < seg; s++) {
        const a1 = 1 + s, b1 = 1 + ((s + 1) % seg), a2 = a1 + seg, b2 = b1 + seg;
        idx.push(0, b1, a1, a1, b1, b2, a1, b2, a2);
      }
      add(mat, { pos, uv, idx });
    }
    for (const [mat, b] of Object.entries(buckets)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setIndex(b.idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.mats[mat]); m.receiveShadow = true; m.castShadow = mat === 'curb'; m.matrixAutoUpdate = false; group.add(m);
    }
    // postes
    if (c.lamps.length) {
      const poleG = new THREE.CylinderGeometry(0.07, 0.11, 7.5, 6); poleG.translate(0, 3.75, 0);
      const armG = new THREE.BoxGeometry(1.6, 0.08, 0.08); armG.translate(0.8, 7.3, 0);
      const headG = new THREE.BoxGeometry(0.55, 0.14, 0.28); headG.translate(1.5, 7.2, 0);
      const poles = new THREE.InstancedMesh(poleG, this.mats.pole, c.lamps.length);
      const arms = new THREE.InstancedMesh(armG, this.mats.pole, c.lamps.length);
      const heads = new THREE.InstancedMesh(headG, this.mats.lamp, c.lamps.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
      c.lamps.forEach(([x, z, ang, side], i) => {
        q.setFromAxisAngle(up, -ang + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
        m4.compose(new THREE.Vector3(x, this.terrain.height(x, z), z), q, s);
        poles.setMatrixAt(i, m4); arms.setMatrixAt(i, m4); heads.setMatrixAt(i, m4);
      });
      poles.castShadow = true; arms.castShadow = true;
      group.add(poles, arms, heads);
      group.userData.lamps = c.lamps;
      // poças de luz no chão
      const pos = [], uv = [], idx = [];
      for (const [x, z, ang, side] of c.lamps) {
        const cx = x + Math.cos(-ang + (side > 0 ? -Math.PI / 2 : Math.PI / 2)) * 1.5, cz = z - Math.sin(-ang + (side > 0 ? -Math.PI / 2 : Math.PI / 2)) * 1.5;
        const R = 9, o = pos.length / 3, N = 4;
        for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const px = cx - R + (2 * R * i) / N, pz = cz - R + (2 * R * j) / N; pos.push(px, this.terrain.height(px, pz) + 0.28, pz); uv.push(i / N, j / N); }
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = o + j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
      }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(idx);
      const pm = new THREE.Mesh(pg, this.mats.pool); pm.renderOrder = 2; group.add(pm);
    }
    if (c.fences.length) {
      const posts = []; const wires = [];
      for (const [ax, az, bx, bz] of c.fences) {
        const ha = this.terrain.height(ax, az), hb = this.terrain.height(bx, bz);
        posts.push([ax, ha, az]);
        for (const hh of [0.45, 0.85, 1.25]) wires.push(ax, ha + hh, az, bx, hb + hh, bz);
      }
      const pgeo = new THREE.CylinderGeometry(0.05, 0.07, 1.45, 5); pgeo.translate(0, 0.66, 0);
      const im = new THREE.InstancedMesh(pgeo, this.mats.post, posts.length); const m4 = new THREE.Matrix4();
      posts.forEach((q, i) => { m4.makeRotationZ((Math.sin(q[0] * 3.1) * 0.06)); m4.setPosition(q[0], q[1], q[2]); im.setMatrixAt(i, m4); });
      im.castShadow = true; group.add(im);
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
      group.add(new THREE.LineSegments(wg, this.mats.wire));
    }
    return group;
  }
  _nearJunction(x, z, r) {
    const ns = this.nodeGrid.query(x, z, r);
    for (const i of ns) if (this.degree[i] >= 2 && this.adj[i].length >= 3 && (this.nx[i] - x) ** 2 + (this.nz[i] - z) ** 2 < r * r) return true;
    return false;
  }
  _sidewalk(seg, r, side, add) {
    const T = this.terrain; const w = 1.9, hw = r.w / 2;
    const pos = [], uv = [], idx = [], cpos = [], cidx = [];
    for (let i = 0; i < seg.length; i++) {
      const p = seg[i], a = seg[Math.max(0, i - 1)], b = seg[Math.min(seg.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const nxv = -dz * side, nzv = dx * side;
      const ix = p[0] + nxv * hw, iz = p[1] + nzv * hw, ox = p[0] + nxv * (hw + w), oz = p[1] + nzv * (hw + w);
      const hi = T.height(ix, iz) + 0.2, ho = T.height(ox, oz) + 0.2;
      pos.push(ix, hi, iz, ox, ho, oz); uv.push(0, i * 0.75, w * 0.5, i * 0.75);
      cpos.push(ix, hi, iz, ix, hi - 0.22, iz);
      if (i > 0) { const k = i * 2; if (side > 0) { idx.push(k - 2, k - 1, k, k - 1, k + 1, k); cidx.push(k - 2, k, k - 1, k - 1, k, k + 1); } else { idx.push(k - 2, k, k - 1, k - 1, k, k + 1); cidx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    }
    add('sidewalk', { pos, uv, idx });
    const cuv = cpos.map(() => 0).slice(0, (cpos.length / 3) * 2);
    add('curb', { pos: cpos, uv: cuv, idx: cidx });
  }

  // gerencia chunks visíveis
  update(scene, px, pz, radius, budget = 1) {
    const r = Math.ceil(radius / CHUNK);
    const cx = Math.floor(px / CHUNK), cz = Math.floor(pz / CHUNK);
    const want = new Set();
    for (let z = cz - r; z <= cz + r; z++) for (let x = cx - r; x <= cx + r; x++) {
      if (((x + 0.5) * CHUNK - px) ** 2 + ((z + 0.5) * CHUNK - pz) ** 2 > (radius + CHUNK) ** 2) continue;
      want.add(x + ',' + z);
    }
    for (const [k, g] of this.built) if (!want.has(k)) { scene.remove(g); g.traverse((o) => o.geometry && o.geometry.dispose()); this.built.delete(k); }
    const todo = [...want].filter((k) => !this.built.has(k) && this.chunks.has(k))
      .map((k) => { const [x, z] = k.split(',').map(Number); return [k, ((x + 0.5) * CHUNK - px) ** 2 + ((z + 0.5) * CHUNK - pz) ** 2]; })
      .sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < Math.min(budget, todo.length); i++) { const g = this.buildChunk(todo[i][0]); scene.add(g); this.built.set(todo[i][0], g); }
    return todo.length;
  }
  visibleLamps(out = []) { out.length = 0; for (const g of this.built.values()) if (g.userData.lamps) for (const l of g.userData.lamps) out.push(l); return out; }
}

class MinHeap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(key, pr) {
    const k = this.k, p = this.p; k.push(key); p.push(pr); let i = k.length - 1;
    while (i > 0) { const j = (i - 1) >> 1; if (p[j] <= p[i]) break; [k[i], k[j]] = [k[j], k[i]]; [p[i], p[j]] = [p[j], p[i]]; i = j; }
  }
  pop() {
    const k = this.k, p = this.p; const top = k[0]; const lk = k.pop(), lp = p.pop();
    if (k.length) {
      k[0] = lk; p[0] = lp; let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < k.length && p[l] < p[m]) m = l; if (r < k.length && p[r] < p[m]) m = r; if (m === i) break; [k[i], k[m]] = [k[m], k[i]]; [p[i], p[m]] = [p[m], p[i]]; i = m; }
    }
    return top;
  }
}
export { CHUNK };

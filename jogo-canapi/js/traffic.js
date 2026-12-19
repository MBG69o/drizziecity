// Trânsito: carros, caminhonetes, motos e animais soltos (jumentos, cabras, vacas) nas estradas.
// Os veículos seguem o grafo de ruas do OSM pela mão direita e freiam ao ver obstáculos.
import * as THREE from 'three';
import { mulberry32, clamp, lerp } from './util.js';

const COLORS = [0xf2f2f2, 0x1a1a1a, 0x9aa0a6, 0xb01818, 0x1d3f8a, 0x6b6e70, 0xe8e2d0, 0x2f5a2f, 0x7a1f1f, 0xd4a020];

function carMesh(kind, color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.5, roughness: 0.35, clearcoat: 1 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b242c, metalness: 0.6, roughness: 0.08 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.9 });
  const light = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 0 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x660000, emissive: 0xff0000, emissiveIntensity: 0.3 });
  const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; g.add(me); return me; };
  if (kind === 'moto') {
    add(new THREE.BoxGeometry(0.25, 0.5, 1.7), paint, 0, 0.6, 0);
    add(new THREE.CapsuleGeometry(0.18, 0.4, 4, 8), new THREE.MeshStandardMaterial({ color: 0x334 }), 0, 1.25, -0.1);
    add(new THREE.SphereGeometry(0.16, 12, 10), paint, 0, 1.68, 0);
    for (const z of [-0.65, 0.65]) { const w = add(new THREE.TorusGeometry(0.26, 0.06, 8, 16), tyre, 0, 0.3, z); w.rotation.y = Math.PI / 2; }
    g.userData = { len: 2, wid: 0.8, light, tail }; return g;
  }
  const pick = kind === 'pickup';
  const L = pick ? 5.2 : 4.1, W = pick ? 1.85 : 1.7;
  add(new THREE.BoxGeometry(W, 0.6, L), paint, 0, 0.72, 0);
  const cab = add(new THREE.BoxGeometry(W * 0.94, 0.55, pick ? 1.9 : 2.2), glass, 0, 1.28, pick ? 0.6 : -0.1);
  add(new THREE.BoxGeometry(W * 0.96, 0.08, pick ? 1.8 : 2.1), paint, 0, 1.58, cab.position.z);
  if (pick) { add(new THREE.BoxGeometry(W, 0.45, 0.06), paint, 0, 1.2, -2.55); add(new THREE.BoxGeometry(0.06, 0.45, 2.1), paint, -W / 2, 1.2, -1.5); add(new THREE.BoxGeometry(0.06, 0.45, 2.1), paint, W / 2, 1.2, -1.5); }
  for (const sx of [-1, 1]) for (const z of [-L * 0.32, L * 0.32]) { const w = add(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 16), tyre, sx * W * 0.47, 0.34, z); w.rotation.z = Math.PI / 2; }
  for (const sx of [-0.6, 0.6]) { add(new THREE.BoxGeometry(0.3, 0.12, 0.05), light, sx * W / 2 + 0, 0.82, L / 2); add(new THREE.BoxGeometry(0.28, 0.14, 0.05), tail, sx * W / 2, 0.86, -L / 2); }
  g.userData = { len: L, wid: W, light, tail };
  return g;
}
function animalMesh(kind) {
  const g = new THREE.Group();
  const col = kind === 'jumento' ? 0x7d7468 : kind === 'vaca' ? 0xeae4da : 0x8b6b4a;
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.95 });
  const s = kind === 'vaca' ? 1.3 : kind === 'cabra' ? 0.55 : 1;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28 * s, 0.8 * s, 4, 10), m); body.rotation.x = Math.PI / 2; body.position.y = 0.95 * s; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22 * s, 0.25 * s, 0.5 * s), m); head.position.set(0, 1.25 * s, 0.7 * s); head.rotation.x = 0.5; head.castShadow = true; g.add(head);
  if (kind === 'jumento') for (const sx of [-0.06, 0.06]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.3, 6), m); e.position.set(sx, 1.5, 0.55); g.add(e); }
  for (const [x, z] of [[-0.15, -0.4], [0.15, -0.4], [-0.15, 0.4], [0.15, 0.4]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.04 * s, 0.75 * s), m); l.position.set(x * s, 0.38 * s, z * s); l.castShadow = true; g.add(l); }
  g.userData = { len: 1.6 * s, wid: 0.6 * s };
  return g;
}

export class Traffic {
  constructor(scene, roads, terrain) {
    this.scene = scene; this.R = roads; this.T = terrain;
    this.agents = []; this.rnd = mulberry32(1234);
    this.max = 14;
    this.night = 0;
  }
  setDensity(q) { this.max = q; }
  _spawn(px, pz) {
    const R = this.R, rnd = this.rnd;
    // nó aleatório a 120–550 m do jogador
    for (let tries = 0; tries < 12; tries++) {
      const a = rnd() * Math.PI * 2, d = 120 + rnd() * 430;
      const n = R.nearestNode(px + Math.cos(a) * d, pz + Math.sin(a) * d, 200);
      if (n < 0 || !R.adj[n].length) continue;
      const e = R.adj[n][Math.floor(rnd() * R.adj[n].length)];
      const road = R.roads[e.road];
      if (road.t === 'path' || road.t === 'track' && rnd() < 0.7) continue;
      const rural = !road.urban;
      let kind;
      const r = rnd();
      if (rural && r < 0.22) kind = ['jumento', 'cabra', 'vaca'][Math.floor(rnd() * 3)];
      else kind = r < 0.45 ? 'car' : r < 0.7 ? 'pickup' : 'moto';
      const mesh = kind === 'car' || kind === 'pickup' || kind === 'moto' ? carMesh(kind, COLORS[Math.floor(rnd() * COLORS.length)]) : animalMesh(kind);
      const animal = !['car', 'pickup', 'moto'].includes(kind);
      const ag = { kind, mesh, from: n, to: e.to, t: 0, len: e.len, road, v: animal ? 0 : 8, animal, x: R.nx[n], z: R.nz[n], h: 0, wait: 0, honk: 0 };
      if (animal) { ag.t = rnd() * e.len; ag.side = rnd() < 0.5 ? -1 : 1; ag.v = 0; }
      this.scene.add(mesh); this.agents.push(ag); return;
    }
  }
  _next(ag) {
    const R = this.R; const opts = R.adj[ag.to].filter((e) => e.to !== ag.from && !e.contra);
    const e = opts.length ? opts[Math.floor(this.rnd() * opts.length)] : R.adj[ag.to][0];
    if (!e) return false;
    ag.from = ag.to; ag.to = e.to; ag.t = 0; ag.len = e.len; ag.road = R.roads[e.road];
    return true;
  }
  update(dt, bike) {
    const px = bike.pos.x, pz = bike.pos.z;
    if (this.agents.length < this.max && this.rnd() < dt * 2) this._spawn(px, pz);
    const R = this.R;
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const ag = this.agents[i];
      const ax = R.nx[ag.from], az = R.nz[ag.from], bx = R.nx[ag.to], bz = R.nz[ag.to];
      const dx = (bx - ax) / (ag.len || 1), dz = (bz - az) / (ag.len || 1);
      if (!ag.animal) {
        const road = ag.road;
        let target = road.s === 'asphalt' ? (road.urban ? 11 : 22) : road.s === 'paving_stones' ? 8.5 : 9;
        if (road.t === 'residential') target = Math.min(target, 9);
        // obstáculos à frente (jogador ou outros)
        const ahead = (ox, oz, rad) => { const rx = ox - ag.x, rz = oz - ag.z; const fwd = rx * dx + rz * dz; const lat = Math.abs(rx * dz - rz * dx); return fwd > 0 && fwd < 22 && lat < rad ? fwd : 1e9; };
        let dmin = ahead(px, pz, 2.4);
        if (dmin < 1e9 && dmin < 14) { ag.honk -= dt; if (ag.honk < 0 && this.onHonk) { this.onHonk(ag); ag.honk = 4; } }
        for (const o of this.agents) if (o !== ag) dmin = Math.min(dmin, ahead(o.x, o.z, 2));
        if (dmin < 22) target = Math.min(target, Math.max(0, (dmin - 6) * 0.8));
        ag.v = lerp(ag.v, target, 1 - Math.exp(-dt * (target < ag.v ? 2.5 : 0.8)));
        ag.t += ag.v * dt;
        while (ag.t > ag.len) { const over = ag.t - ag.len; if (!this._next(ag)) break; ag.t = over; }
      } else {
        ag.wait -= dt; if (ag.wait < 0) { ag.wait = 3 + this.rnd() * 8; ag.v = this.rnd() < 0.5 ? 0 : 0.6; }
        ag.t = clamp(ag.t + ag.v * dt, 0, ag.len);
      }
      const ax2 = R.nx[ag.from], az2 = R.nz[ag.from], bx2 = R.nx[ag.to], bz2 = R.nz[ag.to];
      const ddx = (bx2 - ax2) / (ag.len || 1), ddz = (bz2 - az2) / (ag.len || 1);
      // faixa da direita (Brasil): direita de quem olha para frente = (-dz, dx)?? para heading h, direita = (-cos h, sin h)
      const laneOff = ag.animal ? ag.side * (ag.road.w / 2 + 0.8) : ag.road.w > 4.5 ? ag.road.w * 0.25 : 0.6;
      const rxv = -ddz, rzv = ddx; // vetor "direita" para frente em +z: direita é -x
      ag.x = ax2 + ddx * ag.t + rxv * laneOff; ag.z = az2 + ddz * ag.t + rzv * laneOff;
      const h = Math.atan2(ddx, ddz);
      ag.h = ag.h + Math.atan2(Math.sin(h - ag.h), Math.cos(h - ag.h)) * Math.min(1, dt * 6);
      ag.mesh.position.set(ag.x, this.T.height(ag.x, ag.z) + 0.05, ag.z);
      ag.mesh.rotation.y = ag.h;
      if (ag.mesh.userData.light) { ag.mesh.userData.light.emissiveIntensity = this.night * 3; }
      if ((ag.x - px) ** 2 + (ag.z - pz) ** 2 > 750 * 750) { this.scene.remove(ag.mesh); ag.mesh.traverse((o) => o.geometry && o.geometry.dispose()); this.agents.splice(i, 1); }
    }
  }
  collide(x, z, r) {
    for (const ag of this.agents) {
      const u = ag.mesh.userData; const c = Math.cos(ag.h), s = Math.sin(ag.h);
      const rx = x - ag.x, rz = z - ag.z;
      const lf = rx * s + rz * c, ll = rx * c - rz * s; // coordenadas locais
      const hl = u.len / 2 + r, hw = u.wid / 2 + r;
      if (Math.abs(lf) < hl && Math.abs(ll) < hw) {
        const pf = hl - Math.abs(lf), pl = hw - Math.abs(ll);
        if (pl < pf) { const sgn = Math.sign(ll) || 1; return { pen: pl, nx: c * sgn, nz: -s * sgn, car: ag }; }
        const sgn = Math.sign(lf) || 1; return { pen: pf, nx: s * sgn, nz: c * sgn, car: ag };
      }
    }
    return null;
  }
  clear() { for (const ag of this.agents) this.scene.remove(ag.mesh); this.agents.length = 0; }
}

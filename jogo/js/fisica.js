// Física dos veículos: pneus com limite de aderência, peso, marchas e choque entre caixas orientadas com giro.
'use strict';
/* Eixos: frente = (sen ry, cos ry); lado = (cos ry, -sen ry). Giro positivo leva a frente para o lado positivo. */
const _cho = { p: 0, nx: 0, nz: 0, x: 0, z: 0, m: 0 };
const AD = [1, .95, .92, .76, .66]; // aderência: asfalto, calçamento, bloquete, barro, mato
const curvaPneu = a => Math.sin(1.45 * Math.atan(a)); // sobe, chega ao pico e cai um pouco: é o que faz derrapar
const MARCHAS = { carro: [.2, .37, .57, .79, 1.04], moto: [.2, .37, .56, .78, 1.04], pesado: [.12, .24, .39, .57, .78, 1.04] }, FORCAM = [1.2, 1.1, 1, .95, .9, .88];

// caixa contra caixa: devolve a menor saída (normal aponta de B para A) e o ponto de contato
function cantos(o, f) { for (const i of [1, -1]) for (const j of [1, -1]) f(o.x + o.s * o.hd * i + o.c * o.hw * j, o.z + o.c * o.hd * i - o.s * o.hw * j); }
const dentroCx = (o, x, z, m) => { const dx = x - o.x, dz = z - o.z; return Math.abs(dx * o.s + dz * o.c) < o.hd + m && Math.abs(dx * o.c - dz * o.s) < o.hw + m; };
function sat(A, B, vx, vz, dt) {
  const dx = A.x - B.x, dz = A.z - B.z, cc = Math.abs(A.s * B.s + A.c * B.c), ss = Math.abs(A.s * B.c - A.c * B.s); let me = 1e9, mx = 0;
  for (let k = 0; k < 4; k++) {
    const o = k < 2 ? A : B, q = k < 2 ? B : A, lado = k & 1, ax = lado ? o.c : o.s, az = lado ? -o.s : o.c, d = dx * ax + dz * az, r = lado ? o.hw + q.hw * cc + q.hd * ss : o.hd + q.hd * cc + q.hw * ss, p = r - Math.abs(d); if (p <= 0) return null;
    const s = d < 0 ? -1 : 1, ap = Math.max(0, -(vx * ax + vz * az) * s), n = p - ap * dt * 1.2; if (n < me - 1e-4) { me = n; _cho.p = p; _cho.nx = ax * s; _cho.nz = az * s; } mx = Math.max(mx, p);
  }
  let n = 0, x = 0, z = 0; const soma = (a, b) => { x += a; z += b; n++; }; cantos(A, (a, b) => { if (dentroCx(B, a, b, .02)) soma(a, b); }); cantos(B, (a, b) => { if (dentroCx(A, a, b, .02)) soma(a, b); });
  if (n) { _cho.x = x / n; _cho.z = z / n; } else { _cho.x = (A.x + B.x) / 2; _cho.z = (A.z + B.z) / 2; } _cho.m = mx; return _cho;
}
// troca de impulso no ponto de contato; w nulo = parede. Devolve a variação de velocidade de cada um
function impulso(u, w, px, pz, nx, nz, qu, at) {
  const mu = u.d.m, ax = px - u.x, az = pz - u.z, tu = az * nx - ax * nz; let bx = 0, bz = 0, vx = u.vx + u.w * az, vz = u.vz - u.w * ax, k = 1 / mu + tu * tu / u.In, tw = 0;
  if (w) { bx = px - w.x; bz = pz - w.z; vx -= w.vx + w.w * bz; vz -= w.vz - w.w * bx; tw = bz * nx - bx * nz; k += 1 / w.d.m + tw * tw / w.In; }
  const vn = vx * nx + vz * nz; if (vn >= 0) return 0; const j = -(1 + (vn < -2 ? qu : 0)) * vn / k; let tx = vx - vn * nx, tz = vz - vn * nz; const vt = hyp(tx, tz); let jt = 0;
  if (vt > .01) { tx /= -vt; tz /= -vt; const ru = az * tx - ax * tz, rw = w ? bz * tx - bx * tz : 0; jt = Math.min(at * j, vt / (1 / mu + ru * ru / u.In + (w ? 1 / w.d.m + rw * rw / w.In : 0))); u.w += ru * jt / u.In; if (w) w.w -= rw * jt / w.In; }
  const fx = nx * j + tx * jt, fz = nz * j + tz * jt; u.vx += fx / mu; u.vz += fz / mu; u.w = clamp(u.w + tu * j / u.In, -5, 5); if (w) { w.vx -= fx / w.d.m; w.vz -= fz / w.d.m; w.w = clamp(w.w - tw * j / w.In, -5, 5); } return j;
}
const danoBatida = dv => Math.max(0, dv * 1.6 - 4.5);

Object.assign(Veiculo.prototype, {
  caixa() { const b = this.cx || (this.cx = { hw: this.d.W / 2, hd: this.d.L / 2 - .04 }); b.x = this.x; b.z = this.z; b.s = Math.sin(this.ry); b.c = Math.cos(this.ry); return b; },
  // comandos: a = acelerador(-1..1), d = direção(-1..1), f = freio de mão
  fisica(dt, a, d, f) {
    if (this.d.aviao) return this.voar(dt, a, d, f); if (dt <= 0) return;
    if ((this.tv = (this.tv || 0) - dt) < 0 || !this.via) { this.tv = .15; const q = viaPerto(this.x, this.z, 12), v = this.via || (this.via = {}); v.on = q && q.d < q.e.w / 2 + 1.2; v.m = v.on ? matDe(q.e, this.x, this.z) : 4; this.agua = naAgua(this.x, this.z); }
    const v0 = this.vel; // no freio, para de vez antes de engatar a ré
    if (a < 0 && this === J.v && !this.d.bicho) { if (v0 > .6) this.tre = .22; else if (this.tre > 0) { this.tre -= dt; a = -.001; } } else this.tre = 0;
    const n = Math.ceil(dt * 90), h = dt / n; this.perto(Math.abs(this.vx) + Math.abs(this.vz)); this.pior = 0; let ds = 0;
    for (let i = 0; i < n; i++) { this.d.bicho ? this.trote(h, a, d, f) : this.pneus(h, a, d, f); this.x = clamp(this.x + this.vx * h, BX + 60, BX1 - 60); this.z = clamp(this.z + this.vz * h, BZ + 60, BZ1 - 60); if (!this.ar || !this.d.bicho) this.ry += this.w * h; this.bater(h); ds += this.vel * h; }
    if (this.pior > 0) this.dano(this.pior, null, 1); this.chao(dt); this.rot += this.trv ? 0 : ds; this.carga = Math.abs(a); this.rpm(dt, a);
    if (!a && Math.abs(this.vel) < .35 && !this.ar && Math.abs(this.w) < .3) { const k = Math.exp(-dt * 12); this.vx *= k; this.vz *= k; this.w *= k; }
  },
  trote(dt, a, d, f) { // cavalo e jegue: sem pneu, viram no próprio passo
    const D = this.d, s = Math.sin(this.ry), c = Math.cos(this.ry); let v = this.vx * s + this.vz * c, l = this.vx * c - this.vz * s; const sp = Math.abs(v), vm = D.v * (this.agua ? .3 : 1);
    if (a > 0) v += (v < 0 ? 18 : D.a * Math.max(0, 1 - (sp / vm) ** 2)) * a * dt; else if (a < 0) v += (v > .5 ? -14 : -D.a * .7 * Math.max(0, 1 - sp / (D.v * .28))) * -a * dt; else v -= Math.sign(v) * Math.min(sp, (1.8 + sp * .12) * dt); if (f) v -= Math.sign(v) * Math.min(sp, 12 * dt);
    this.dir += (d * .5 - this.dir) * Math.min(1, dt * 7); const w = clamp(d * lerp(2.1, 1.25, smooth(2, 13, sp)) * (v < -.3 ? -1 : 1) * smooth(-.4, 1.2, sp), -2.4, 2.4); this.w += (w - this.w) * Math.min(1, dt * 8); l *= Math.exp(-dt * 9); this.vx = s * v + c * l; this.vz = c * v - s * l; this.der = 0; this.av = v * this.w;
  },
  pneus(dt, a, d, f) {
    const D = this.d, R = this.R, s = Math.sin(this.ry), c = Math.cos(this.ry), lf = R[1][0], lr = -R[0][0], E = lf + lr; let v = this.vx * s + this.vz * c, l = this.vx * c - this.vz * s; const sp = Math.abs(v), duas = D.duas;
    if (this.ar) { this.w *= Math.exp(-dt * .3); this.der = 0; this.dir += (d * .3 - this.dir) * Math.min(1, dt * 5); return; }
    const via = this.via, mol = 1 - .2 * clamp(Mat.u.molh.value, 0, 1), piso = (D.off ? Math.max(AD[via.m], .84) : AD[via.m]) * mol, G = 13.6 * D.g * piso, on = via.on;
    // volante: abre menos com a velocidade, até o ponto em que o pneu da frente ainda segura; sai sozinho da derrapagem
    const pico = duas ? .11 : .13, lim = Math.min(duas ? .55 : .62, Math.atan(E * G / Math.max(9, v * v)) + pico * .55), der = v > 5 ? Math.atan2(l, sp) : 0, alvo = clamp(d * lim + der * (f ? .35 : .75), -.7, .7), taxa = (D.som === 'pesado' ? 2.1 : 3.4) * (d * this.dir < 0 || !d ? 1.7 : 1) * lerp(1, .62, smooth(8, 35, sp)); this.dir += clamp((alvo - this.dir) * Math.min(1, dt * 14), -taxa * dt, taxa * dt);
    // motor, freios, arrasto e ladeira
    const vm = D.v * (on || D.off ? 1 : .62) * (this.agua ? .3 : 1) * (this.vida < D.vida * .22 ? .6 : 1); let ax = 0, tr = 0, fr = 0;
    if (a > 0 && v > -.3) { tr = D.a * (FORCAM[this.mc || 0] || 1) * Math.max(0, 1 - (sp / vm) ** 2) * a * (this.troca > 0 ? .35 : 1); } else if (a < 0 && v < .5) tr = a > -.01 ? 0 : D.a * .7 * Math.max(0, 1 - sp / (D.v * .28)) * a; else if (a) fr = Math.abs(a) * G * .98;
    if (a === -.001) fr = G; const maxT = G * (D.som === 'pesado' || D.off ? .85 : .72); this.pat = Math.abs(tr) > maxT && sp < 14 ? Math.abs(tr) / maxT : 0; tr = clamp(tr, -maxT, maxT); if (f) { fr = Math.max(fr, G * .46); if (a <= 0) tr = 0; }
    ax = tr + 6 * Math.sin(clamp(this.pitch, -.6, .6)); if (sp > vm) ax -= Math.sign(v) * (sp - vm) * 1.4; const at = fr + (a ? 0 : 1.2 + sp * .07) + (sp > .1 && !on && !D.off ? .8 : 0), nv = v + ax * dt; v = Math.abs(nv) <= at * dt && !tr ? 0 : nv - Math.sign(nv) * at * dt;
    // pneus de cada eixo: peso passa para trás ao acelerar e para a frente ao frear; tração e freio gastam aderência
    const tf = clamp((tr - fr * Math.sign(v || 1)) * (duas ? .32 : .5) / (9.8 * E), -.3, .3), sf0 = this.sus ? clamp(this.sus.cf, .35, 1.25) : 1, st0 = this.sus ? clamp(this.sus.ct, .35, 1.25) : 1, gf = G * clamp(lr / E - tf * .5, .15, .85) * sf0, gt = G * clamp(lf / E + tf * .5, .15, .85) * st0, uf = clamp(fr * (f ? .5 : 1) / G, 0, .8), ut = clamp((Math.abs(tr) * .8 + fr * .85) / G, 0, .85), kf = Math.sqrt(1 - uf * uf), kt = Math.sqrt(1 - ut * ut) * (f && sp > 3 ? (duas ? .72 : .5) : 1);
    const cd = Math.cos(this.dir), sd = Math.sin(this.dir), vf = l + this.w * lf, vt = l - this.w * lr, sf = vf * cd - v * sd, rf = Math.abs(v * cd + vf * sd) + .8, af = Math.atan2(sf, rf), ar = Math.atan2(vt, sp + .8), Ff = -gf * kf * curvaPneu(af / pico * 1.55), Ft = -gt * kt * curvaPneu(ar / (pico * .84) * 1.55), k2 = lf * lr * (duas ? 1.25 : 1.12) + .1;
    let l2 = l + (Ff * cd + Ft) * dt, w2 = this.w + (lf * Ff * cd - lr * Ft) / k2 * dt; v += -Ff * sd * dt * .55; if (!f) w2 -= w2 * dt * (Math.abs(der) > .35 ? 3.2 : .7); else w2 -= w2 * dt * .5;
    // devagar, manobra sem escorregar
    const q = 1 - smooth(2.5, 6.5, hyp(v, l)), wk = v * Math.tan(this.dir) / E, m = Math.min(1, dt * 22) * q; w2 += (wk - w2) * m; l2 += (wk * lr - l2) * m; this.w = clamp(w2, -4.5, 4.5); this.vx = s * v + c * l2; this.vz = c * v - s * l2; this.der = Math.abs(vt) * (1 - q); this.sub = Math.abs(sf) * (1 - q); this.trv = f && sp > 2; this.av = (Ff + Ft) * (1 - q) + v * wk * q; this.fre = fr > G * .8 && sp > 6;
  },
  rpm(dt, a) { // marchas: dão o ronco do motor e um respiro na troca
    const D = this.d; if (D.bicho) { this.motor = clamp(Math.abs(this.vel) / D.v, 0, 1); return; } const M = MARCHAS[D.som] || MARCHAS.carro, k = Math.abs(this.vel) / D.v; let g = this.mc || 0; this.troca = Math.max(0, (this.troca || 0) - dt); if (!this.troca && this.vel > -.5) { if (g < M.length - 1 && k > M[g] * .95) { g++; this.troca = D.som === 'pesado' ? .28 : .13; } else if (g && k < M[g - 1] * .72) { g--; this.troca = .06; } } if (this.vel < -.5) g = 0; this.mc = g;
    const alvo = clamp(Math.max(k / M[g], this.pat ? .8 : a ? .2 : .06), .05, 1) * (this.troca > 0 ? .8 : 1); this.motor = (this.motor || 0) + (alvo - (this.motor || 0)) * Math.min(1, dt * 12);
  },
  // colisores ao alcance neste quadro
  perto(v) {
    const L = this.lc || (this.lc = []), C = this.lt || (this.lt = []), r = hyp(this.d.L, this.d.W) / 2 + v * .06 + .5; L.length = C.length = 0; const x0 = this.x - r, x1 = this.x + r, z0 = this.z - r, z1 = this.z + r;
    for (let i = celX(x0); i <= celX(x1); i++) for (let j = celZ(z0); j <= celZ(z1); j++) for (const c of gradeCol.get(chave(i, j)) || []) { if (c.off || this.y + .4 > c.y + c.h || L.includes(c)) continue; const R = hyp(c.hw, c.hd) + r; if (Math.abs(c.x - this.x) < R && Math.abs(c.z - this.z) < R) L.push(c); }
    if (this.fant > 0) return; // entalado há tempo demais: a IA ignora postes e árvores por instantes
    for (let i = Math.floor((x0 - BX) / CH); i <= Math.floor((x1 - BX) / CH); i++) for (let j = Math.floor((z0 - BZ) / CH); j <= Math.floor((z1 - BZ) / CH); j++) { const q = blocos.get(chave(i, j)); if (q && q.arv) for (const a of q.arv) if (a[0] > x0 - 1 && a[0] < x1 + 1 && a[1] > z0 - 1 && a[1] < z1 + 1 && this.y < H(a[0], a[1]) + 6) C.push(a); }
  },
  bater(dt) {
    const L = this.lc, C = this.lt; if (!L.length && !C.length) return; const D = this.d;
    for (let v = 0; v < 4; v++) { // resolve primeiro a parede mais encostada: não enrosca na emenda das casas
      const A = this.caixa(); let m = 0, p, nx, nz, x, z; for (const c of L) { const o = this.parede(c), r = sat(A, o, 0, 0, 0); if (r && r.m > m) { m = r.m; p = r.p; nx = r.nx; nz = r.nz; x = r.x; z = r.z; } } if (!m) break; this.x += nx * (p + .002); this.z += nz * (p + .002); { const dv = impulso(this, null, x, z, nx, nz, .18, .32) / D.m; this.pior = Math.max(this.pior, danoBatida(dv)); this.amassa(x, z, nx, nz, dv); }
    }
    for (const t of C) { const A = this.caixa(), dx = t[0] - A.x, dz = t[1] - A.z, f = dx * A.s + dz * A.c, l = dx * A.c - dz * A.s, qf = clamp(f, -A.hd, A.hd), ql = clamp(l, -A.hw, A.hw); let ex = qf - f, ey = ql - l, d = hyp(ex, ey), p; if (d >= t[2]) continue; if (d > .001) { ex /= d; ey /= d; p = t[2] - d; } else { const a = A.hd - Math.abs(f), b = A.hw - Math.abs(l); if (a < b) { ex = f < 0 ? 1 : -1; ey = 0; p = a + t[2]; } else { ex = 0; ey = l < 0 ? 1 : -1; p = b + t[2]; } } const nx = A.s * ex + A.c * ey, nz = A.c * ex - A.s * ey; this.x += nx * p; this.z += nz * p; { const dv = impulso(this, null, t[0], t[1], nx, nz, .15, .25) / D.m; this.pior = Math.max(this.pior, danoBatida(dv)); this.amassa(t[0], t[1], nx, nz, dv); } }
  },
  parede(c) { return c.cx || (c.cx = { x: c.x, z: c.z, hw: c.hw, hd: c.hd, s: c.s, c: c.c }); }
});
Object.defineProperty(Veiculo.prototype, 'In', { get() { return this._in || (this._in = this.d.m * (this.d.L ** 2 + this.d.W ** 2) / 12 * 1.15); } });

function choquesCarros(dt) {
  const C = J.carros; for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) {
    const u = C[a], w = C[b], R = (u.d.L + w.d.L + u.d.W + w.d.W) / 2 + hyp(u.vx - w.vx, u.vz - w.vz) * dt; if (Math.abs(u.x - w.x) > R || Math.abs(u.z - w.z) > R || Math.abs(u.y - w.y) > 1.8 || u.sumiu || w.sumiu || u !== J.v && w !== J.v && u.ia && w.ia && (u.ia.ign > 0 || w.ia.ign > 0)) continue; const r = varre(u, w, dt) || sat(u.caixa(), w.caixa(), u.vx - w.vx, u.vz - w.vz, dt); if (!r) continue;
    const { nx, nz, p, x, z } = r, mu = u.d.m, mw = w.d.m, T = mu + mw; u.x += nx * p * mw / T; u.z += nz * p * mw / T; w.x -= nx * p * mu / T; w.z -= nz * p * mu / T; const rv = -((u.vx - w.vx) * nx + (u.vz - w.vz) * nz), j = impulso(u, w, x, z, nx, nz, .16, .3); if (!j) continue;
    u.amassa(x, z, nx, nz, j / mu); w.amassa(x, z, -nx, -nz, j / mw); if (rv > 7) alarde(x, z); if (u === J.v || w === J.v) Pilotar.tremer(j / (u === J.v ? mu : mw) / 7); const du = danoBatida(j / mu), dw = danoBatida(j / mw); if (du) u.dano(du, w === J.v ? J.p : null, 1); if (dw) w.dano(dw, u === J.v ? J.p : null, 1);
    for (const [y, dv] of [[u, j / mu], [w, j / mw]]) if (y !== J.v && y.ia && y.ia.modo === 'anda') { if (dv > 1.2) { y.solto = Math.max(y.solto || 0, 1.1); if (rv > 3 && y.occ[0] && (u === J.v || w === J.v)) { falaNpc(y.occ[0], pick(FALAS.transito)); if (rv > 9) { y.ia.pressa = 7; crime(.25); } } } else y.sp = Math.max(0, Math.min(y.sp || 0, y.vel)); }
  }
}

/* ---------- marcas de pneu ---------- */
const Marcas = {
  N: 420, i: 0, u: [null, null], iniciar() { const g = this.g = new THREE.BufferGeometry(), I = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.N * 12), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.N * 16), 4).setUsage(THREE.DynamicDrawUsage)); for (let k = 0; k < this.N; k++) I.push(k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 1, k * 4 + 2, k * 4 + 3); g.setIndex(I); const m = this.m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 })); m.frustumCulled = false; m.renderOrder = 1; m.visible = false; cena.add(m); },
  att(v) {
    if (!this.m) this.iniciar(); const f = v && !v.d.bicho && !v.d.aviao && !v.ar && v.via && v.via.on && v.via.m < 3 ? clamp((v.der - 1.6) / 3, 0, 1) || (v.trv && Math.abs(v.vel) > 3 || v.fre ? .7 : v.pat > 1.15 ? .5 : 0) : 0; if (!f) { this.u[0] = this.u[1] = null; return; }
    const R = v.R, s = Math.sin(v.ry), c = Math.cos(v.ry), W = R[2] * .5; for (const k of R[3] ? [0, 1] : [0]) { const o = (R[3] || 0) * (k ? -1 : 1), x = v.x + s * R[0][0] + c * o, z = v.z + c * R[0][0] - s * o, y = H(x, z) + (v.k2 || 0) + .012, a = this.u[k]; if (!a) { this.u[k] = [x, y, z, 0, 0, 0]; continue; } const dx = x - a[0], dz = z - a[2], d = hyp(dx, dz); if (d < .28) continue; if (d > 4) { this.u[k] = null; continue; } const lx = dz / d * W, lz = -dx / d * W, P = this.g.attributes.position, K = this.g.attributes.color, q = this.i * 4, A = f * .55; P.setXYZ(q, a[5] ? a[3] : a[0] + lx, a[1], a[5] ? a[4] : a[2] + lz); P.setXYZ(q + 1, a[5] ? a[6] : a[0] - lx, a[1], a[5] ? a[7] : a[2] - lz); P.setXYZ(q + 2, x + lx, y, z + lz); P.setXYZ(q + 3, x - lx, y, z - lz); for (let i = 0; i < 4; i++) K.setXYZW(q + i, .02, .02, .02, i < 2 ? a[5] || 0 : A); this.i = (this.i + 1) % this.N; P.needsUpdate = K.needsUpdate = true; this.m.visible = true; this.u[k] = [x, y, z, x + lx, z + lz, A, x - lx, z - lz]; }
  }
};

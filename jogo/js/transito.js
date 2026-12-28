// Trânsito: cada carro traça à frente o caminho da sua faixa, com a curva de cada cruzamento já pronta, e anda em cima dele.
'use strict';
/* Mão direita. "dir" = 1 anda do nó a para o b; -1, o contrário. e.mao: 0 mão dupla, 1 ou -1 só nesse sentido. */
for (const e of arestas) e.mao = 0;
for (const m of MAPA.mao || []) arestas[Math.abs(m) - 1].mao = Math.sign(m);
const podeIr = (e, d) => e.c < 4 && (!e.mao || e.mao === d);
const _t1 = {}, _t2 = {};
// rumo da rua ao sair (ou chegar) por uma ponta, medido nos primeiros metros
const rumoEm = (e, d, fim) => { const m = Math.min(9, e.L * .6), a = fim ? e.L - m : 0, b = a + m, k = s => d > 0 ? s : e.L - s; pontoVia(e, k(a), _t1); pontoVia(e, k(b), _t2); return Math.atan2(_t2.x - _t1.x, _t2.z - _t1.z); };
const grauCarro = n => { const N = nos[n]; if (N.g === undefined) N.g = N.e.reduce((s, k) => s + (arestas[k].c < 4 ? arestas[k].a === arestas[k].b ? 2 : 1 : 0), 0); return N.g; };
for (const e of arestas) if (e.mao) { // rotatórias e trevos: anéis curtos de mão única. Quem está dentro tem preferência
  const ini = e.mao > 0 ? e.a : e.b, F = [[e.mao > 0 ? e.b : e.a, e.L]], V = new Set(); while (F.length) { const [n, L] = F.pop(); if (n === ini) { e.anel = 1; break; } if (V.has(n) || L > 400) continue; V.add(n); for (const k of nos[n].e) { const q = arestas[k]; if (q.mao && (q.mao > 0 ? q.a : q.b) === n) F.push([q.mao > 0 ? q.b : q.a, L + q.L]); } }
}
// ruas que acabam logo adiante: só entra quem mora lá
const semFim = (() => {
  const D = new Map(), id = (e, d) => e.id * 2 + (d > 0 ? 1 : 0), segue = (e, d) => { const n = d > 0 ? e.b : e.a; return nos[n].e.map(k => arestas[k]).filter(q => q !== e && podeIr(q, q.a === n ? 1 : -1)).map(q => [q, q.a === n ? 1 : -1]); };
  let mudou = 1, v = 0; while (mudou && v++ < 40) { mudou = 0; for (const e of arestas) if (e.c < 4) for (const d of [1, -1]) if (podeIr(e, d) && !D.has(id(e, d))) { const S = segue(e, d); if (S.every(([q, k]) => D.has(id(q, k)))) { D.set(id(e, d), e.L + S.reduce((m, [q, k]) => Math.max(m, D.get(id(q, k))), 0)); mudou = 1; } } }
  return (e, d) => { const L = D.get(id(e, d)); return L !== undefined && L < 700 && e.c > 0; };
})();
function escolheVia(i, e, d, v) { // próxima rua ao fim desta: respeita mão única, evita retorno fechado e beco
  const n = d > 0 ? e.b : e.a, ch = n + '|' + e.id, H_ = i.hist || (i.hist = new Map()); if (i.lider && i.lider.hist && i.lider.hist.has(ch)) return i.lider.hist.get(ch); const r0 = rumoEm(e, d, 1), C = [];
  for (const k of nos[n].e) { const q = arestas[k]; if (q === e) continue; for (const f of q.a === q.b ? [1, -1] : [q.a === n ? 1 : -1]) { if (!podeIr(q, f)) continue; const a = angDif(rumoEm(q, f), r0), t = Math.abs(a); let w = [6, 4, 2.4, .9][q.c] * (.12 + (1 + Math.cos(a)) ** 1.6); if (t > 2.2) w = 1e-6 * (4 - t); else if (t > 1.9) w *= .3; if (e.c === 0 && q.c === 0) w *= 5; if (semFim(q, f)) w *= .015; if (v.d.W > 2.1 && q.w < 5.8) w *= .06; if (e.anel && q.c === 3) w *= .02; C.push([w, q, f, a]); } }
  let r = null; if (C.length) { let s = 0; for (const c of C) s += c[0]; let x = Math.random() * s; for (const c of C) if ((x -= c[0]) <= 0) { r = c; break; } r = r || C[0]; r = { e: r[1], d: r[2], a: r[3] }; } else if (!e.mao) r = { e, d: -d, a: PI, volta: 1 };
  H_.set(ch, r); if (H_.size > 24) H_.delete(H_.keys().next().value); return r;
}
const faixaDe = e => e.mao ? 0 : e.c === 4 ? 0 : Math.max(.55, Math.min(e.w * .25, e.w / 2 - .9));
function naFaixa(e, d, s) { pontoVia(e, d > 0 ? s : e.L - s, _pt); const o = faixaDe(e) * d; return [_pt.x - _pt.dz * o, _pt.z + _pt.dx * o]; } // s medido no sentido de quem anda
// quanto da rua a curva do cruzamento ocupa
function recuo(n, e, q, a) { let w = 0; for (const k of nos[n].e) { const o = arestas[k]; if (o.c < 4 && (grauCarro(n) > 2 ? o !== e : 0)) w = Math.max(w, o.w / 2); } const t = Math.abs(a); return Math.min(e.L * .45, grauCarro(n) > 2 ? Math.max(w + 1.1, t > .35 ? 6.2 * Math.tan(Math.min(t, 1.9) / 2) : 0) : 2 + 8 * Math.min(1, t)); }
const Rumo = {
  novo(v, e, d, s) { const i = v.ia; i.P = []; i.X = []; i.q = 0; i.k = 0; i.S = 0; i.f = i.f || rnd(.78, 1.08); i.est = { e, d, s, prox: escolheVia(i, e, d, v), ini: 0 }; i.e = e; i.dir = d; if (s < 0) { const [x, z] = naFaixa(e, d, 0), g = Math.atan2(_pt.dx * d, _pt.dz * d); for (let k = s; k < -1; k += 3) this.pt(i, x + Math.sin(g) * k, z + Math.cos(g) * k, e); i.est.s = 0; } this.cresce(v); },
  pt(i, x, z, e, vm = 99) { const P = i.P, u = P[P.length - 1]; if (u) { const l = hyp(x - u.x, z - u.z); if (l < .25) return; i.S += l; } P.push({ x, z, S: i.S, vm, e }); if (P.length > 2) { const a = P[P.length - 3], b = u, c = P[P.length - 1], g = Math.abs(angDif(Math.atan2(c.x - b.x, c.z - b.z), Math.atan2(b.x - a.x, b.z - a.z))); if (g > .02) b.vm = Math.min(b.vm, Math.max(1.9, Math.sqrt(2.7 * Math.min(c.S - b.S, b.S - a.S, 6) / g))); } },
  cresce(v) { // mantém uns 90 m de caminho pronto
    const i = v.ia, E = i.est; let g = 0; while (E.e && i.S - i.q < 90 && g++ < 40) {
      const p = E.prox, n = E.d > 0 ? E.e.b : E.e.a, r = p ? p.volta ? Math.min(5, E.e.L * .3) : recuo(n, E.e, p.e, p.a) : 0, fim = E.e.L - r; if (E.s < fim) { const s1 = Math.min(fim, E.s + 45), N = Math.max(1, Math.ceil((s1 - E.s) / 2.5)), B = []; for (let k = i.P.length ? 0 : 0; k <= N; k++) B.push(naFaixa(E.e, E.d, lerp(E.s, s1, k / N))); for (let t = 0; t < 2; t++) for (let k = 1; k < B.length - 1; k++) { B[k][0] = (B[k - 1][0] + 2 * B[k][0] + B[k + 1][0]) / 4; B[k][1] = (B[k - 1][1] + 2 * B[k][1] + B[k + 1][1]) / 4; } for (const [x, z] of B) this.pt(i, x, z, E.e); E.s = s1; if (s1 < fim) continue; }
      if (!p) { E.e = null; i.fim = i.S; break; }
      // curva do cruzamento: de faixa a faixa, tangente às duas ruas
      const q = p.e, r2 = p.volta ? r : recuo(n, q, E.e, p.a), A = naFaixa(E.e, E.d, fim), a0 = Math.atan2(_pt.dx * E.d, _pt.dz * E.d), B = naFaixa(q, p.d, r2), a1 = Math.atan2(_pt.dx * p.d, _pt.dz * p.d), D = hyp(B[0] - A[0], B[1] - A[1]), t = Math.abs(p.a), h = p.volta ? 8 : D * lerp(.34, .52, clamp(t / 2.4, 0, 1)), C1 = [A[0] + Math.sin(a0) * h, A[1] + Math.cos(a0) * h], C2 = [B[0] - Math.sin(a1) * h, B[1] - Math.cos(a1) * h], N = Math.max(3, Math.ceil((D + h * .6) / 1.6)), S0 = i.S, pts = [], real = grauCarro(n) > 2; this.pt(i, A[0], A[1], E.e);
      for (let k = 1; k <= N; k++) { const u = k / N, w = 1 - u, b0 = w * w * w, b1 = 3 * w * w * u, b2 = 3 * w * u * u, b3 = u * u * u, x = A[0] * b0 + C1[0] * b1 + C2[0] * b2 + B[0] * b3, z = A[1] * b0 + C1[1] * b1 + C2[1] * b2 + B[1] * b3; pts.push([x, z]); this.pt(i, x, z, u < .5 ? E.e : q, p.volta ? 2.4 : 99); }
      const anel = !!E.e.anel, sobe = Math.min(...nos[n].e.map(k => arestas[k].c)); let pr = anel ? 9 : 5 - E.e.c + (E.e.mao && !q.mao ? -.4 : 0); if (!anel && q.anel) pr = 0; if (t > .6 && p.a > 0) pr -= .6;
      if (real) { const cede = !anel && (q.anel || E.e.c > sobe); if (cede) for (const o of i.P) if (o.S > S0 - 3 && o.S <= S0 + 1) o.vm = Math.min(o.vm, 4.2); i.X.push({ n, S0, S1: i.S, pts, pr, a: p.a, r: a0, anel, cede, sinal: anel ? q.anel ? 0 : -1 : q.anel ? 0 : t > .5 ? Math.sign(p.a) : 0 }); } else if (p.volta) i.X.push({ n, S0, S1: i.S, pts, pr: 0, a: PI, r: a0, volta: 1, sinal: 1 });
      E.e = q; E.d = p.d; E.s = r2; E.prox = escolheVia(i, q, p.d, v);
    }
  },
  em(i, S, o) { const P = i.P; let k = i.k; while (k < P.length - 2 && P[k + 1].S < S) k++; while (k > 0 && P[k].S > S) k--; const a = P[k], b = P[k + 1] || a, l = b.S - a.S || 1, t = clamp((S - a.S) / l, 0, 1.5); o.k = k; o.x = lerp(a.x, b.x, t); o.z = lerp(a.z, b.z, t); o.dx = (b.x - a.x) / l; o.dz = (b.z - a.z) / l; o.e = a.e; return o; }
};
function lugarCarro(v) { // assenta o carro na faixa, já virado para o lado certo
  const i = v.ia; if (i.e.mao) { if (i.e.mao !== i.dir) i.dir = i.e.mao; } Rumo.novo(v, i.e, i.dir, i.dir > 0 ? i.s : i.e.L - i.s); encaixaCarro(v); v.sp = Math.min(VELO[i.e.c], v.d.v * .75) * .6; v.vx = Math.sin(v.ry) * v.sp; v.vz = Math.cos(v.ry) * v.sp;
}
const eixos = v => [v.R[1][0], -v.R[0][0]]; // distância do centro às rodas da frente e de trás
function encaixaCarro(v) { const i = v.ia, [lf, lr] = eixos(v); i.q = Math.max(i.q, 0); Rumo.em(i, i.q, _p2); const a = Math.atan2(_p2.dx, _p2.dz); v.ry = a; i.bx = _p2.x - Math.sin(a) * (lf + lr); i.bz = _p2.z - Math.cos(a) * (lf + lr); v.x = _p2.x - Math.sin(a) * lf; v.z = _p2.z - Math.cos(a) * lf; i.lx = v.x; i.lz = v.z; i.ex = i.ez = 0; i.lat = i.latA = 0; i.S0 = 0; v.y = H(v.x, v.z) + .14; }
function voltaPista(v) { // depois de uma batida: retoma da posição em que ficou, sem pular, no sentido permitido
  const i = v.ia, q = viaPerto(v.x, v.z, 40, e => e.c < 4); if (!q) { v.ia = null; return; } let d = q.dx * Math.sin(v.ry) + q.dz * Math.cos(v.ry) > 0 ? 1 : -1; if (q.e.mao) d = q.e.mao; const x = v.x, z = v.z, ry = v.ry, [lf, lr] = eixos(v); i.lider = null; Rumo.novo(v, q.e, d, d > 0 ? q.s : q.e.L - q.s); i.q = Math.min(lf, i.S); Rumo.em(i, i.q, _p2); const fx = x + Math.sin(ry) * lf, fz = z + Math.cos(ry) * lf; i.ex = fx - _p2.x; i.ez = fz - _p2.z; i.bx = x - Math.sin(ry) * lr; i.bz = z - Math.cos(ry) * lr; i.lx = x; i.lz = z; i.lat = i.latA = 0; v.sp = 0;
}
const conflito = (A, B) => { const M = A.cf || (A.cf = new Map()); let r = M.get(B); if (r === undefined) { r = 0; for (const p of A.pts) { for (const q of B.pts) if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < 5) { r = 1; break; } if (r) break; } M.set(B, r); } return r; };
function dirigir(v, dt) {
  const i = v.ia, d = v.d, [lf, lr] = eixos(v), E = lf + lr, frente = d.L / 2 - lf; if (!i.P) lugarCarro(v);
  i.ex += v.x - i.lx; i.ez += v.z - i.lz; i.bx += v.x - i.lx; i.bz += v.z - i.lz; // empurrão de outro carro vira desvio, que some andando
  i.q += (v.sp || 0) * dt; if (i.S - i.q < 70) Rumo.cresce(v); while (i.k < i.P.length - 2 && i.P[i.k + 1].S < i.q) i.k++; if (i.k > 30) { i.P.splice(0, i.k - 4); i.k = 4; } while (i.X.length && i.X[0].S1 < i.q - lr) i.X.shift();
  if (i.fim !== undefined && i.q > i.fim - 1) { v.sp = 0; i.q = Math.min(i.q, i.fim); }
  Rumo.em(i, i.q, _p2); const nx = -_p2.dz, nz = _p2.dx, dx = _p2.dx, dz = _p2.dz; i.e = _p2.e; const some = Math.exp(-(v.sp || 0) * dt / 6); i.ex *= some; i.ez *= some; i.lat += clamp(i.latA - i.lat, -1, 1) * Math.min(1, dt * 2.2) * clamp((v.sp || 0) / 2.5, 0, 1);
  // o eixo da frente segue a linha e o de trás vem arrastado, como num carro de verdade
  const fx = _p2.x + nx * i.lat + i.ex, fz = _p2.z + nz * i.lat + i.ez; let bx = fx - i.bx, bz = fz - i.bz; const l = hyp(bx, bz) || 1; bx /= l; bz /= l; i.bx = fx - bx * E; i.bz = fz - bz * E; const ry = Math.atan2(bx, bz); v.dir += (clamp(angDif(Math.atan2(dx, dz), ry) * 1.15, -.6, .6) - v.dir) * Math.min(1, dt * 10); v.ry = ry; v.x = i.bx + bx * lr; v.z = i.bz + bz * lr; i.lx = v.x; i.lz = v.z; v.sp = v.sp || 0; v.vx = bx * v.sp; v.vz = bz * v.sp; v.w = 0;
  /* velocidade: rua, curva à frente, quem está na frente e preferência */
  let vm = Math.min(VELO[i.e.c], d.v * .75) * i.f; const urb = (i.tu = (i.tu || 0) - dt) < 0 ? (i.tu = .7, i.rit = Fluxo.ritmo(v.x, v.z, i.e.c), i.urb = urbano(v.x, v.z)) : i.urb; if (i.e.c > 0 && urb) vm = Math.min(vm, 10); else if (urb) vm = Math.min(vm, 15); if (Mundo.chuva > .3) vm *= .85; vm *= i.rit || 1; if (i.pressa > 0) { i.pressa -= dt; vm *= 1.5; }
  const fr = 3.4, alc = v.sp * v.sp / (2 * fr) + v.sp * .7 + 7; let alvo = vm; for (let k = i.k; k < i.P.length && i.P[k].S < i.q + alc; k++) { const p = i.P[k]; if (p.vm < 90) alvo = Math.min(alvo, Math.sqrt(p.vm ** 2 * (i.pressa > 0 ? 1.7 : 1) + 2 * fr * Math.max(0, p.S - i.q))); } if (i.fim !== undefined) alvo = Math.min(alvo, Math.sqrt(2 * fr * Math.max(0, i.fim - 1 - i.q)));
  const pare = (g, vq = 0) => { const u = Math.sqrt(vq * vq + 2 * fr * Math.max(0, g)); if (u < alvo) alvo = g < .15 ? Math.min(vq, .0 + Math.max(0, g)) : u; };
  let bl = null, bd = 1e9, vemL = 0; const base = i.q + frente, testa = (x, z, r, vq, o) => { // está no meu caminho? a que distância?
    const X = x - fx, Z = z - fz; if (X * X + Z * Z > (alc + 12) ** 2 || X * dx + Z * dz < -1.5) return; const m = d.W / 2 + r; for (let S = i.q + .5; S < base + alc; S += 1.6) { Rumo.em(i, S, _t1); const k = clamp((S - i.q) / 9, 0, 1), la = lerp(i.lat, i.latA, k); if ((_t1.x - _t1.dz * la - x) ** 2 + (_t1.z + _t1.dx * la - z) ** 2 < m * m) { const g = S - base - .4; if (g < bd) { bd = g; bl = o; } pare(g - 1.3, Math.max(0, vq)); return; } } };
  if (!(i.pressa > 0)) { for (const q of J.carros) { if (q === v || Math.abs(q.x - v.x) > 45 || Math.abs(q.z - v.z) > 45 || Math.abs(q.y - v.y) > 3) continue; const s = Math.sin(q.ry), c = Math.cos(q.ry), co = s * bx + c * bz, on = q.ia && q.ia.modo === 'anda' && !(q.solto > 0); if (on && co < -.55) { const f = (q.x - v.x) * bx + (q.z - v.z) * bz, la = -(q.x - v.x) * bz + (q.z - v.z) * bx; if (f > 0 && f < 45) vemL = 1; if (Math.abs(la) > (d.W + q.d.W) / 2 * .72 || i.ign > 0) continue; } const n = q.d.L > 6 ? 5 : 3, m = q.d.L / 2 - q.d.W / 2, vq = (q.vx * bx + q.vz * bz) * (co > .3 ? 1 : 0); for (let k = 0; k < n; k++) { const u = (k / (n - 1) * 2 - 1) * m; testa(q.x + s * u, q.z + c * u, q.d.W / 2 + .12, vq, q); } }
    if (!J.v) testa(J.p.x, J.p.z, .5, 0, J.p); for (const q of J.gente) if (!q.veic && !q.morto && Math.abs(q.x - v.x) < 25 && Math.abs(q.z - v.z) < 25) testa(q.x, q.z, .42, 0, q); for (const q of J.bichos) if (!q.morto && !q.montado && Math.abs(q.x - v.x) < 25 && Math.abs(q.z - v.z) < 25) testa(q.x, q.z, q.r, 0, q); }
  // carro parado na faixa: contorna pela esquerda se ninguém vem
  const X = i.X[0]; if (bl && bl.d && hyp(bl.vx, bl.vz) < .6 && !(bl.ia && bl.ia.modo === 'anda' && !(bl.solto > 0)) && bd < 24 && !vemL && !(X && X.S0 - i.q < 16 && X.S1 > i.q)) { Rumo.em(i, i.q, _t1); const ol = -(bl.x - fx) * dz + (bl.z - fz) * dx + i.lat, o = faixaDe(i.e), alvoL = ol - (d.W + bl.d.W) / 2 - .55, lim = -(o + i.e.w / 2 - d.W / 2 + .35); if (alvoL > lim) { i.latA = Math.min(0, alvoL); i.ate = i.q + bd + bl.d.L + d.L + 5; } }
  if (i.latA && i.q > i.ate) i.latA = 0;
  /* cruzamento: quem está dentro passa; depois rotatória, via principal e quem vem da direita */
  i.cede = 0; if (X && !X.volta && i.q + frente < X.S0 + .3) {
    const D = X.S0 - i.q - frente; if (D < v.sp * v.sp / (2 * fr) + v.sp * .8 + 9 && !(i.pressa > 0)) { let para = 0; for (const o of J.carros) { if (o === v || Math.abs(o.x - v.x) > 55 || Math.abs(o.z - v.z) > 55) continue; if (o === J.v || !o.ia || o.ia.modo !== 'anda' || o.solto > 0) { const so = hyp(o.vx, o.vz); if (so > 2) for (const t of [.2, .7, 1.2, 1.7, 2.2]) { const x = o.x + o.vx * t, z = o.z + o.vz * t; if (X.pts.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 6)) { if (Math.cos(o.ry - v.ry) < .8 || D < 2) para = 1; break; } } continue; }
        const j = o.ia, Y = j.X && j.X[0]; if (!Y || Y.volta || (Y.n !== X.n && hyp(nos[Y.n].x - nos[X.n].x, nos[Y.n].z - nos[X.n].z) > 16) || !conflito(X, Y)) continue; const [of, or] = eixos(o); if (j.q + o.d.L / 2 - of > Y.S0 + .6) { if (j.q - of - or < Y.S1) para = 1; continue; } const tO = (Y.S0 - j.q) / Math.max(o.sp || 0, 2), pO = Y.pr + (j.esp > 5 ? 3 : 0), pE = X.pr + (i.esp > 5 ? 3 : 0); if (tO > 3.6 || j.cede && (o.sp || 0) < .5 && (i.esp || 0) > .8 && pO <= pE + 3 && v.id2 > o.id2) continue; if (pO > pE + .05 || Math.abs(pO - pE) <= .05 && (() => { const a = angDif(Y.r, X.r); return Math.abs(Math.abs(a) - PI) > .6 && Math.abs(a) > .5 ? a > 0 : v.id2 < o.id2 && Math.abs(a) > .5; })()) para = 1; }
      if (para) { i.cede = 1; pare(D - .5); } }
  }
  if (v.sp < .4 && (i.cede || bl)) i.esp = (i.esp || 0) + dt; else if (v.sp > 2.5) i.esp = 0; if (i.esp > 9 + v.id2 % 4 && i.cede) alvo = Math.max(alvo, bl && bd < 3 ? 0 : 3);
  if (bl && v.sp < .5 && bd < 3) { i.par = (i.par || 0) + dt; if (i.par > 5) { if (Math.random() < .5) { Som.fx('buzina', hyp(v.x - J.p.x, v.z - J.p.z)); if (v.occ[0]) falaNpc(v.occ[0], pick(FALAS.transito)); } i.par = 0; i.n5 = (i.n5 || 0) + 1; if (i.n5 > 1 && bl !== J.p && bl !== J.v) { i.ign = 2.5; i.n5 = 0; } } } else if (v.sp > 2) i.n5 = 0; if (i.ign > 0) { i.ign -= dt; alvo = Math.max(alvo, 1.6); }
  const ac = clamp(alvo - v.sp, -dt * (bd < 2 ? 14 : 7.5), dt * Math.min(d.a * .4, 3.6)); v.sp = Math.max(0, v.sp + ac); i.frb = ac < -dt * 1.2 || v.sp < .3 ? .25 : Math.max(0, (i.frb || 0) - dt); v.freando = i.frb > 0;
  // setas: antes de virar e ao sair da faixa para desviar
  let s = 0; if (X && X.sinal && X.S0 - i.q < Math.max(30, v.sp * 3.5)) s = X.sinal; else if (i.latA < -.4 && i.lat > i.latA + .25) s = 1; else if (!i.latA && i.lat < -.35) s = -1; Seta.liga(v, s);
  v.chao(dt); v.rot += v.sp * dt; if (v.sp > 7 && i.e.c >= 3 && Math.random() < dt * 9) poeira(v.x - bx * d.L / 2, v.y, v.z - bz * d.L / 2, 1.1);
}

/* ---------- setas e luz de freio ---------- */
let matSeta, matFreio, nCarro = 0; const Seta = {
  geo: {}, // [x da frente, y, x de trás, y] por tipo; a profundidade é achada na própria lataria
  P: { besouro: [.62, .80, .665, .56], gaivota: [.70, .61, .72, .84], seda: [.70, .61, .72, .84], esportivo: [.72, .60, .74, .70], picape: [.80, .84, .80, .86], viatura: [.80, .84, .80, .86], paredao: [.80, .84, .80, .86], topique: [.77, .72, .80, .98], ambulancia: [.77, .72, .80, .98], onibus: [1.0, .93, .95, 1.32], moto: [.185, .867, .15, .766, .48, -.912], trilha: [.185, .937, .15, .836, .492, -.912], trator: [.17, 1.30, .80, 1.36], compacto: [.68, .61, .70, .84], furgao: [.70, .61, .72, .84], kombi: [.59, .995, .72, 1.07], scooter: [.185, .867, .15, .766, .48, -.912] },
  liga(v, s) { if (v.seta !== s) { v.seta = s; v.ts = 0; } },
  montar(v) { const t = v.t; if (this.geo[t]) return this.geo[t]; const ES = (MODELO[t] || {}).e || [1, 1, 1], b = this.P[t] || this.P[(MODELO[t] || {}).b], p = b ? [b[0] * ES[0], b[1] * ES[1], b[2] * ES[0], b[3] * ES[1]] : (VEIC[t].som === 'pesado' ? [.98, 1.08, 1.0, .82] : [.72, .66, .72, .84]), R = new THREE.Raycaster(), m = new THREE.Mesh(v.gc, matCarro), L = VEIC[t].L, r = [], acha = (x, y, s) => { R.set(new V3(x, y, s * (L / 2 + 1)), new V3(0, 0, -s)); const h = R.intersectObject(m)[0]; return h && Math.abs(h.point.z) > L * .28 ? h.point.z : s * L * (VEIC[t].duas ? s > 0 ? .30 : .42 : .47); }; m.material = new THREE.MeshBasicMaterial({ side: 2 }); m.updateMatrixWorld(); const du = VEIC[t].duas, k = VEIC[t].som === 'pesado' ? 1.5 : 1; for (const s of [1, -1]) { const g = new GCar(); g.a = ACA.lente; const zf = p[4] || acha(s * p[0], p[1], 1), zt = p[5] || acha(s * p[2], p[3], -1); g.bola(s * p[0], p[1], zf + .008, du ? .036 : .072 * k, du ? .032 : .054 * k, .03, '#ffffff', 10).bola(s * p[2], p[3], zt - .008, du ? .038 : .088 * k, du ? .034 : .070 * k, .03, '#ffffff', 10); r.push(g.build()); } return this.geo[t] = r; }, // [esquerda, direita]
  att(v, dt) { // pisca 1,5 vez por segundo e acende o freio
    if (v.d.bicho || v.d.aviao || !v.corpo || v.explodiu) return; if (!matSeta) { matSeta = matFarol.clone(); matSeta.onBeforeCompile = matFarol.onBeforeCompile; matSeta.color.setRGB(3.6, 2.1, .06); matFreio = matLant.clone(); matFreio.emissive.set(0xff0804); matFreio.emissiveIntensity = 1.5; }
    const s = v.pisca ? 2 : v.seta || 0; v.ts = s ? (v.ts || 0) + dt : 0; const on = s && v.g.visible && v.ts % .68 < .36 ? 1 : 0; if (on && !v.sm) { v.sm = this.montar(v).map(g => { const m = new THREE.Mesh(g, matSeta); m.visible = false; v.corpo.add(m); return m; }); } if (v.sm) { v.sm[0].visible = !!on && s > 0; v.sm[1].visible = !!on && (s < 0 || s === 2); } if (v === J.v && on !== (v.son || 0)) { v.son = on; Som.fx(on ? 'seta1' : 'seta0'); }
    if (v.lant) { const f = v.freando && (v.occ.length || v === J.v) ? matFreio : matLant; if (v.lant.material !== f) v.lant.material = f; }
  },
  jogador(v, dt) { // desliga sozinha depois da curva
    if (!v.seta) { v.sv = 0; return; } const g = v.dir * v.seta; if (g > .1 && Math.abs(v.vel) > 1.5) v.sv = Math.min(1, (v.sv || 0) + dt * 1.6); else if ((v.sv || 0) > .55 && g < .04) { v.seta = 0; v.sv = 0; } if (v.auto && (v.tsa = (v.tsa || 0) - dt) < 0) { v.seta = 0; v.auto = 0; }
  },
  tecla(s) { const v = J.v; if (!v || v.d.bicho || v.d.aviao) return; if (s === 2) { v.pisca = !v.pisca; v.ts = 0; } else { v.pisca = 0; this.liga(v, v.seta === s ? 0 : s); } v.auto = 0; v.sv = 0; Som.fx('clique'); },
  rota(v, dt) { // opção: liga sozinha pela rota marcada no mapa
    if (!Pilotar.o.setaRota || !J.rota || v.pisca || (v.tr = (v.tr || 0) - dt) > 0) return; v.tr = .25; const R = J.rota; let D = 0, x = v.x, z = v.z; const lim = Math.max(28, Math.abs(v.vel) * 3); for (let k = 1; k < R.length - 1 && k < 30; k++) { D += hyp(R[k][0] - x, R[k][1] - z); x = R[k][0]; z = R[k][1]; if (D > lim) break; if (hyp(R[k][0] - v.x, R[k][1] - v.z) < 4) continue; const a = angDif(Math.atan2(R[k + 1][0] - x, R[k + 1][1] - z), Math.atan2(x - R[k - 1][0], z - R[k - 1][1])); if (Math.abs(a) > .6) { this.liga(v, Math.sign(a)); v.auto = 1; v.tsa = 2.5; break; } }
  }
};

/* ---------- que veículos passam em cada rua ---------- */
const FROTA = {
  terra: { moto: 7, trilha: 3, picape: 5, picapinha: 3, gaivota: 2, compacto: 3, trator: 2, topique: 1.5, kombi: 1.5, pipa: 1, cacamba: 1, scooter: 1.5, suv: 1.5 },
  br: { gaivota: 3, compacto: 3, seda: 4, perua: 2, suv: 4, picape: 4, picapinha: 3, moto: 3, topique: 2, furgao: 2, kombi: 1, besouro: 1, bau: 4, boiadeiro: 2, arara: 2, pipa: 1.5, cacamba: 2, rodoviario: 2.2, micro: 1.5, onibus: 1, esportivo: .4, taxi: .8, viatura: .5 },
  cidade: { moto: 10, scooter: 4, trilha: 1, gaivota: 5, compacto: 5, seda: 4, perua: 2, suv: 3.5, picape: 3.5, picapinha: 3, besouro: 1.5, kombi: 1.5, furgao: 1.8, topique: 1.6, taxi: 2, micro: .8, onibus: .5, bau: .7, lixo: .6, cacamba: .5, pipa: .4, ambulancia: .5, viatura: .5, esportivo: .4 }
};
const sorteia = T => { let s = 0, u; for (const k in T) s += T[k]; s *= Math.random(); for (const k in T) { u = k; if ((s -= T[k]) <= 0) break; } return u; };
function porCarros(ja, px, pz, dens, dz, F) {
  const br = viaPerto(px, pz, 200, e => e.c === 0), nC = Math.round((10 + dens * 14 + (br ? 8 : 0)) * (dz * .8 + .2) * F * (J.calor > 2 ? .7 : 1)); let c = J.carros.filter(v => (v.ia || v.est) && !v.ia?.policia && !v.missao).length;
  for (let k = 0; k < (ja ? 90 : 5) && c < nC; k++) { const a = rnd(TAU), r = ja ? rnd(30, 230) : rnd(130, 270), x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r, soBr = br && Math.random() < .4, v = viaPerto(x, z, soBr ? 120 : 60, e => soBr ? e.c === 0 : e.c < 4); if (!v) continue; const D = hyp(v.x - px, v.z - pz); if (!ja && (D < 110 || D < 225 && visivel(v.x, v.z)) || D > 300 || J.carros.some(q => hyp(q.x - v.x, q.z - v.z) < (v.e.c ? 16 : 24))) continue;
    const urb = urbano(v.x, v.z), t = sorteia(FROTA[v.e.c === 0 ? 'br' : v.e.c === 3 || !urb ? 'terra' : 'cidade']), larga = VEIC[t].W > 2.1; if (larga && v.e.w < 5.8) continue; c++;
    if (Math.random() < .17 && v.e.c > 0 && urb && v.e.w >= 5.4 && !larga && t !== 'trator' && t !== 'viatura') { const d = v.e.mao || (Math.random() < .5 ? 1 : -1), s = v.e.mao && Math.random() < .5 ? -1 : 1, o = (v.e.w / 2 - VEIC[t].W / 2 - .12) * d * s; if (v.s < 9 || v.e.L - v.s < 9) { c--; continue; } const q = novoCarro(t, v.x - v.dz * o, v.z + v.dx * o, Math.atan2(v.dx * d, v.dz * d)); q.est = 1; q.y = H(q.x, q.z) + .14; continue; }
    const q = novoCarro(t, v.x, v.z, 0); q.ia = { modo: 'anda', e: v.e, s: v.s, dir: Math.random() < .5 ? 1 : -1 }; lugarCarro(q); if (!ja) { const s = q.d.L > 6 ? 1 : 0; if (J.carros.some(o => o !== q && hyp(o.x - q.x, o.z - q.z) < 9 + s * 5)) { q.remover(); c--; J.limpar(); continue; } }
    const n = q.t === 'viatura' ? 2 : q.d.duas && Math.random() < .35 ? 2 : 1; for (let j = 0; j < n; j++) { const w = new Pessoa(q.t === 'viatura' ? 'policia' : Math.random() * 36 | 0, q.x, q.z); w.ia = { modo: 'dirige' }; J.gente.push(w); q.subir(w); }
  }
}

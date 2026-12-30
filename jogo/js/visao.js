'use strict';
/* O que não aparece não é desenhado, e o que está longe é desenhado mais simples.
   1) frustum: cada pedaço de 80 m de casas é testado contra o campo de visão;
   2) oclusão: as paredes das casas perto da câmera formam um horizonte; o que fica todo abaixo dele está tapado;
   3) LOD: casa completa > casa sem miudezas > caixa colorida; carro completo > carro simplificado; gente e plantas têm os seus. */
const NBIN = 1024, ANEIS = [14, 26, 42, 64, 95, 135, 190], ALC = 190;
const Visao = {
  on: true, lod: true, H: ANEIS.map(() => new Float32Array(NBIN)), perto: [], px: 1e9, pz: 0, fr: new THREE.Frustum(), mt: new THREE.Matrix4(), cx: new THREE.Box3(), escondidos: [], n: { fora: 0, tapados: 0, simples: 0, cheios: 0 }, pode: false,
  juntar(x, z) { // paredes que podem tapar: casas em volta, relidas a cada 12 m
    if (hyp(x - this.px, z - this.pz) < 12) return; this.px = x; this.pz = z; const L = this.perto; L.length = 0;
    for (let i = celX(x - ALC); i <= celX(x + ALC); i++) for (let j = celZ(z - ALC); j <= celZ(z + ALC); j++) for (const c of gradeCasa.get(chave(i, j)) || []) {
      const b = blocos.get(chave(Math.floor((c.x - BX) / CH), Math.floor((c.z - BZ) / CH))); if (!b || b.est < 2) { this.px = 1e9; continue; } // ainda não desenhada: não tapa
      if (!c.oc) { const s = Math.sin(c.ry), k = Math.cos(c.ry), w = c.w / 2 - .08, d = c.d / 2 - .08, P = [[-w, d], [w, d], [w, -d], [-w, -d]].map(([a, e]) => [c.x + a * k + e * s, c.z - a * s + e * k]); c.oc = [P[0][0], P[0][1], P[1][0], P[1][1], P[2][0], P[2][1], P[3][0], P[3][1], pisoCasa(c) + alturaCasa(c) - .25]; }
      L.push(c.oc);
    }
  },
  horizonte(cam) {
    const e = cam.matrixWorld.elements, ex = e[12], ey = e[13], ez = e[14], HZ = this.H, NA = ANEIS.length; for (const h of HZ) h.fill(-9);
    // azimute medido a partir do centro da vista: a tela inteira cai longe da emenda do círculo
    const fx = -e[8], fz = -e[10], K = NBIN / TAU, cam0 = this.az = Math.atan2(fx, fz), ang = (x, z) => { let a = Math.atan2(x, z) - cam0; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; };
    this.ang = ang; const ty = Math.tan(cam.fov * PI / 360) / (cam.zoom || 1), tx = ty * cam.aspect; let lim = 0; for (let i = 0; i < 4; i++) { const u = i & 1 ? tx : -tx, w = i & 2 ? ty : -ty; lim = Math.max(lim, Math.abs(ang(e[0] * u + e[4] * w - e[8], e[2] * u + e[6] * w - e[10]))); } lim = this.meia = Math.min(PI * .97, lim + .05); const ca = Math.sin(cam0), cc = Math.cos(cam0);
    for (const o of this.perto) {
      const top = o[8] - ey; for (let q = 0; q < 4; q++) {
        const r = (q + 1) & 3, ax = o[r * 2] - ex, az = o[r * 2 + 1] - ez, bx = o[q * 2] - ex, bz = o[q * 2 + 1] - ez, cr = az * bx - ax * bz; if (cr < .05) continue; // só as faces viradas para a câmera
        if (ax * fx + az * fz < 0 && bx * fx + bz * fz < 0) continue; const a0 = ang(ax, az); let a1 = ang(bx, bz); if (a1 < a0) { if (a0 - a1 > PI) a1 += TAU; else continue; } if (a1 < -lim || a0 > lim) continue;
        const i0 = Math.max(0, Math.ceil((Math.max(a0, -lim) + PI) * K - .5)), i1 = Math.min(NBIN - 1, Math.floor((Math.min(a1, lim) + PI) * K - .5)), dx = bx - ax, dz = bz - az;
        for (let i = i0; i <= i1; i++) { const a = (i + .5) / K - PI, s = Math.sin(a), c = Math.cos(a), ux = ca * c + cc * s, uz = cc * c - ca * s, den = uz * dx - ux * dz; if (Math.abs(den) < 1e-5) continue; const t = cr / den; if (t < .3 || t > ALC) continue; const v = top / t; let k = 0; while (k < NA && t > ANEIS[k]) k++; if (k < NA && v > HZ[k][i]) HZ[k][i] = v; }
      }
    }
    for (let k = 1; k < NA; k++) { const a = HZ[k - 1], b = HZ[k]; for (let i = 0; i < NBIN; i++) if (a[i] > b[i]) b[i] = a[i]; }
    this.ex = ex; this.ey = ey; this.ez = ez;
  },
  tapada(x0, y1, z0, x1, z1) { // a caixa inteira está atrás do horizonte?
    const { ex, ey, ez, ang, meia } = this, dx = Math.max(x0 - ex, 0, ex - x1), dz = Math.max(z0 - ez, 0, ez - z1), dn = hyp(dx, dz); if (dn < ANEIS[0]) return false; let k = ANEIS.length - 1; while (k >= 0 && ANEIS[k] > dn) k--; if (k < 0) return false;
    const A = ang((x0 + x1) / 2 - ex, (z0 + z1) / 2 - ez); let a0 = 9, a1 = -9; for (let i = 0; i < 4; i++) { let a = ang((i & 1 ? x1 : x0) - ex, (i & 2 ? z1 : z0) - ez); if (a - A > PI) a -= TAU; else if (a - A < -PI) a += TAU; if (a < a0) a0 = a; if (a > a1) a1 = a; }
    a0 = Math.max(a0, -meia); a1 = Math.min(a1, meia); if (a0 >= a1) return false; // fora da tela: quem decide é o frustum
    const h = y1 - ey, v = h / (h > 0 ? dn : dn + hyp(x1 - x0, z1 - z0)) + .004, H0 = this.H[k], K = NBIN / TAU, i1 = Math.min(NBIN - 1, Math.ceil((a1 + PI) * K)); for (let i = Math.max(0, Math.floor((a0 + PI) * K) - 1); i <= i1; i++) if (H0[i] < v) return false; return true;
  },
  antes(cam) { // logo antes de desenhar
    const n = this.n = { fora: 0, tapados: 0, simples: 0, cheios: 0 }, E = this.escondidos; E.length = 0; const x = cam.position.x, z = cam.position.z, q = Mundo.q, som = q ? 100 - Carga.n * 14 : 0, lg = Carga.longe, alc = [60, 105, 160][q] * lg;
    this.fr.setFromProjectionMatrix(this.mt.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const oc = this.pode = this.on && Math.abs(cam.matrixWorld.elements[9]) < .7 && cam.position.y - H(x, z) < 45; if (oc) { this.juntar(x, z); this.horizonte(cam); }
    const some = o => { if (o.visible) { o.visible = false; E.push(o); } };
    for (const b of blocos.values()) { if (!b.g.visible || !b.cel) continue;
      const db = hyp(Math.max(b.x - x, 0, x - b.x - CH), Math.max(b.z - z, 0, z - b.z - CH)); if (oc && db > som && db > 14 && this.tapada(b.x - 6, b.topo, b.z - 6, b.x + CH + 6, b.z + CH + 6)) { some(b.g); n.tapados += b.cel.length; continue; }
      for (const c of b.cel) { const k = c.cx, d = hyp(Math.max(k.min.x - x, 0, x - k.max.x), Math.max(k.min.z - z, 0, z - k.max.z));
        if (this.on && d > som && !this.fr.intersectsBox(k)) { some(c); n.fora++; continue; } if (oc && d > som && this.tapada(k.min.x, k.max.y, k.min.z, k.max.x, k.max.z)) { some(c); n.tapados++; continue; }
        const cheio = !this.lod || d < alc; c.geometry.setDrawRange(0, cheio ? Infinity : c.nBase); n[cheio ? 'cheios' : 'simples']++; }
      if (oc && b.pl) for (const p of b.pl) if (this.tapada(p.lx[0], p.lx[1], p.lx[2], p.lx[3], p.lx[4])) some(p);
    }
    vegLonge();
    for (const v of J.carros) { const d = hyp(v.x - x, v.z - z); if (v.cm && v.gl) { const l = this.lod && !v.explodiu && d > (v.longe ? .9 : 1) * [38, cel0 ? 45 : 60, cel0 ? 55 : 85][q] * lg ? 1 : 0; if (l !== (v.longe || 0)) { v.longe = l; v.cm.geometry = l ? inteiro(v) : v.gc; if (!v.fr) for (const r of v.rodas) r.visible = !l; } const rl = this.lod && d > (v.rlonge ? .9 : 1) * [16, 22, 28][q] * lg ? 1 : 0; if (rl !== (v.rlonge || 0)) { v.rlonge = rl; for (const r of v.rodas) { r.gc = r.gc || r.geometry; r.geometry = rl ? rodaLeve(r.gc) : r.gc; } } } if (oc && v !== J.v && d > som && d > 18 && v.g.visible && !v.d.voa && v.y - H(v.x, v.z) < 2) { const r = v.d.L * .5 + .8; if (this.tapada(v.x - r, v.y + 4, v.z - r, v.x + r, v.z + r)) { some(v.g); n.tapados++; } } }
    if (oc) for (const p of J.gente) if (p !== J.p && p.m.visible && !p.veic && p.y - H(p.x, p.z) < 2) { const d = hyp(p.x - x, p.z - z); if (d > som && d > 16 && this.tapada(p.x - .9, p.y + 2.3, p.z - .9, p.x + .9, p.z + .9)) { some(p.m); n.tapados++; } }
    caixasLonge();
  },
  depois() { for (const o of this.escondidos) o.visible = true; }
};
const _rl = new Map(), rodaLeve = g => { let l = _rl.get(g); if (!l) { g.computeBoundingBox(); _rl.set(g, l = simplificar(g, g.boundingBox.max.y * .2)); } return l; };
/* Carro leve com as rodas já grudadas: uma peça só no lugar de cinco. */
function inteiro(v) {
  const l = v.gl(); if (v.fr) return l; if (l.inteiro) return l.inteiro; const P = [[l, 0, 0, 0], ...v.rodas.map(r => [rodaLeve(r.gc || (r.gc = r.geometry)), r.position.x, r.raio || r.position.y, r.position.z])], g = new THREE.BufferGeometry(), nv = P.reduce((a, p) => a + p[0].attributes.position.count, 0), ix = []; let b = 0;
  for (const k in l.attributes) { const A = l.attributes[k], q = A.itemSize, d = new A.array.constructor(nv * q); let o = 0; for (const [e, x, y, z] of P) { const a = e.attributes[k], n = e.attributes.position.count; if (a) { d.set(a.array.subarray(0, n * q), o * q); if (k === 'position') for (let i = 0; i < n; i++) { d[(o + i) * 3] += x; d[(o + i) * 3 + 1] += y; d[(o + i) * 3 + 2] += z; } } o += n; } g.setAttribute(k, new THREE.BufferAttribute(d, q, A.normalized)); }
  for (const [e] of P) { for (const i of e.index.array) ix.push(i + b); b += e.attributes.position.count; } g.setIndex(ix); g.computeBoundingSphere(); return l.inteiro = g;
}
/* A sombra de gente e de carro é feita com o modelo leve: no chão a silhueta é a mesma e a conta cai para um quinto. */
function sombraLeve() {
  const S = rend.shadowMap, R0 = S.render; S.render = (luzes, cena, c) => {
    if (!S.needsUpdate && !S.autoUpdate || !luzes.length || !J.p) return R0.call(S, luzes, cena, c); const V = [], tr = (o, g) => { if (o && g && o.geometry !== g) { V.push(o, o.geometry); o.geometry = g; } }, x = cam.position.x, z = cam.position.z, H = [];
    for (const p of J.gente) if (p.m.visible && !p.glb) { tr(p.m, p.G.b); if (p.ch && p !== J.p && p.ch.castShadow && hyp(p.x - x, p.z - z) > 14) { p.ch.castShadow = false; H.push(p.ch); } }
    for (const v of J.carros) if (v.g.visible && v.cm && v.gl && !v.explodiu) { tr(v.cm, inteiro(v)); for (const r of v.rodas) if (!v.fr) { if (r.castShadow) { r.castShadow = false; H.push(r); } } else tr(r, rodaLeve(r.gc || (r.gc = r.geometry))); }
    R0.call(S, luzes, cena, c); for (let i = 0; i < V.length; i += 2) V[i].geometry = V[i + 1]; for (const h of H) h.castShadow = true;
  };
}
/* Caixas coloridas do horizonte: a que já tem casa de verdade no lugar sai da lista. */
let cxT = 0; function caixasLonge() {
  const t = performance.now(); if (t < cxT) return; let m = null; for (const d of distantes) if (d.sujo) { m = d; break; } if (!m) return; m.sujo = 0; cxT = t + 60;
  const M = m.instanceMatrix.array, C = m.instanceColor.array, T = m.tudo || (m.tudo = { M: M.slice(), C: C.slice() }); let n = 0;
  for (let i = 0; i < m.blk.length; i++) { const b = blocos.get(m.blk[i]); if (b && b.est >= 2) continue; M.set(T.M.subarray(i * 16, i * 16 + 16), n * 16); C.set(T.C.subarray(i * 3, i * 3 + 3), n * 3); n++; }
  m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
}
/* Malha simplificada para longe: vértices no mesmo cubinho e com a mesma face viram um só. */
function simplificar(g, cel) {
  const p = g.attributes.position, nm = g.attributes.normal, ix = g.index ? g.index.array : null, n = ix ? ix.length : p.count, mapa = new Map(), de = new Int32Array(p.count).fill(-1), guarda = [], soma = [], out = [];
  const no = i => { if (de[i] >= 0) return de[i]; const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = nm.getX(i), b = nm.getY(i), c = nm.getZ(i), f = Math.abs(a) > Math.abs(b) && Math.abs(a) > Math.abs(c) ? (a > 0 ? 0 : 1) : Math.abs(b) > Math.abs(c) ? (b > 0 ? 2 : 3) : c > 0 ? 4 : 5, k = Math.round(x / cel) + ',' + Math.round(y / cel) + ',' + Math.round(z / cel) + ',' + f; let q = mapa.get(k); if (q === undefined) { q = guarda.length; mapa.set(k, q); guarda.push(i); soma.push([0, 0, 0, 0]); } const s = soma[q]; s[0] += x; s[1] += y; s[2] += z; s[3]++; return de[i] = q; };
  for (let t = 0; t < n; t += 3) { const a = no(ix ? ix[t] : t), b = no(ix ? ix[t + 1] : t + 1), c = no(ix ? ix[t + 2] : t + 2); if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const r = new THREE.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k], s = a.itemSize, v = new a.array.constructor(guarda.length * s); guarda.forEach((i, j) => { for (let q = 0; q < s; q++) v[j * s + q] = a.array[i * s + q]; }); if (k === 'position') soma.forEach((q, j) => { for (let e = 0; e < 3; e++) v[j * 3 + e] = q[e] / q[3]; }); r.setAttribute(k, new THREE.BufferAttribute(v, s, a.normalized)); }
  r.setIndex(out); return r;
}

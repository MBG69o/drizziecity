// Economia: quatro níveis que deixam o mesmo visual mais barato para o aparelho. O efeito continua ligado; o que muda é quanto ele custa.
// 0 completo · 1 leve corte no que está longe · 2 aparelho modesto · 3 aparelho fraco
'use strict';
const Carga = {
  n: 0, js: 0, prox: 90000, espera: 60000, c: 0, q: 0,
  get longe() { return [1, .82, .64, .5][this.n]; },   // distância em que casa, carro e planta passam para o modelo simples
  get gente() { return [1, .88, .68, .5][this.n]; },   // quantas pessoas, carros e bichos circulam
  sombra(f) { return this.n > 1 && f > 45 ? 3 : f > (cel0 ? 50 : 85) || cel0 && this.n ? 2 : 1; }, // a cada quantos quadros o mapa de sombra é refeito
  get filtro() { return cel0 ? [4, 2, 1, 1][this.n] : [8, 8, 4, 2][this.n]; }, // leituras por textura em ângulo rasante
  ler() { try { const n = +localStorage.getItem('canapi_carga'); if (n >= 0 && n <= 3) this.n = n | 0; } catch (e) { } },
  por(n) { // muda o nível na hora, sem recompilar material
    n = clamp(n, 0, 3); const mudou = n !== this.n; this.n = n; try { localStorage.setItem('canapi_carga', n); } catch (e) { } if (!mudou) return; Mundo.qualidade(Mundo.q); Fx.aplicar(); this.placa(); },
  placa() { // ajustes da placa de vídeo
    const q = Mundo.q; Pos.am = cel0 || q < 2 ? 2 : 4; Pos.fx = this.n > 1; Pos.na = this.n > 1 ? 4 : cel0 ? 6 : q > 1 ? 12 : 8; Pos.c = ''; Mat.u.fino.value = this.n > 1 ? 0 : 1;
    if (Mundo.sol) { const m = Mundo.sol.shadow, n = this.n > 1 ? 1024 : q > 1 && !cel0 ? 3072 : 2048, l = Mundo.meia = this.n > 1 ? 42 : q > 1 && !cel0 ? 80 : 65; if (m.mapSize.x !== n || m.camera.top !== l) { Object.assign(m.camera, { left: -l, right: l, top: l, bottom: -l }); m.camera.updateProjectionMatrix(); m.mapSize.set(n, n); if (m.map) { m.map.dispose(); m.map = null; } } }
    const G = rend.getContext(), E = rend.extensions.get('EXT_texture_filter_anisotropic'), f = Math.min(this.filtro, rend.capabilities.getMaxAnisotropy()); if (E) for (const t of [Mat.cor, Mat.rel]) if (t) { t.anisotropy = f; const w = rend.properties.get(t).__webglTexture; if (w) { rend.state.bindTexture(G.TEXTURE_2D_ARRAY, w); G.texParameterf(G.TEXTURE_2D_ARRAY, E.TEXTURE_MAX_ANISOTROPY_EXT, f); } }
  },
  // quem está longe pensa e se mexe em quadros alternados, com o tempo acumulado: a velocidade é a mesma. Devolve o tempo deste passo, ou 0 para pular
  vez(o, dt, sempre) {
    if (sempre || (!cel0 && !this.n)) return dt; const d = hyp(o.x - J.p.x, o.z - J.p.z), n = this.n, k = d < [48, 38, 26, 18][n] ? 1 : d < [100, 80, 55, 40][n] ? 2 : n > 1 ? 4 : 3; if (k === 1 && !o.edt) return dt; if (o.ek === undefined) o.ek = this.c++; o.edt = (o.edt || 0) + dt; o.ek++; if (k > 1 && o.ek % k && o.edt + dt < .072) return 0; const h = o.edt; o.edt = 0; return h;
  },
  carro(v, dt) { // devolve o passo do carro; nos quadros pulados ele só desliza pela velocidade que já tinha
    const h = this.vez(v, dt, v === J.v || v.missao || v.explodiu || v.ar || v.solto > 0 || v.ia && v.ia.modo !== 'anda'); if (!h) { v.g.position.x += v.vx * dt; v.g.position.z += v.vz * dt; } return h;
  },
  pessoa(p, dt) {
    const i = p.ia, h = this.vez(p, dt, p === J.p || p.veic || p.missao || p.morto || p.rg || p.lev > 0 || i && i.modo && i.modo !== 'anda' && i.modo !== 'parado'), s = p.m.skeleton; if (h) p.fq = this.q; const f = p.fq === this.q, a = p.veic ? true : f && !p.oc; if (s) s.parado = !f; if (p.m.matrixWorldAutoUpdate !== a) p.m.matrixWorldAutoUpdate = a; return h;
  },
  // chamado pelo medidor de quadros. processador preso: baixar a resolução não ajuda, então corta logo o que ele calcula
  aperta(t, k, alvo) { if (this.n > 2) return false; const preso = this.js > 1000 / alvo * .62; if (k > .82 && !preso && this.n < 1) { } else if (k > .72 && !preso) return false; this.por(this.n + 1); this.prox = t + (this.espera = Math.min(600000, this.espera * 2)); return true; },
  afrouxa(t, alvo) { if (!this.n || t < this.prox || this.js > 1000 / alvo * .3) return false; this.por(this.n - 1); this.prox = t + this.espera; return true; }
};
{ const u = THREE.Skeleton.prototype.update; THREE.Skeleton.prototype.update = function () { if (this.parado && this.boneTexture) return; u.call(this); }; }
if (matchMedia('(pointer:coarse)').matches) { // superfície fosca reflete o céu todo borrado: vale a luz ambiente já lida, sem mais duas leituras do céu por ponto
  const C = THREE.ShaderChunk, k = 'lights_fragment_maps', a = 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );'; if (C[k].split(a).length === 2) C[k] = C[k].replace(a, 'if ( material.roughness > .75 ) radiance += iblIrradiance * RECIPROCAL_PI; else ' + a); else console.warn('economia: trecho do céu não encontrado');
}

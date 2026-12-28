// Máquina de estados: cada comportamento é um estado com entrada, ação e saída, e as passagens entre eles ficam declaradas numa tabela.
'use strict';
class Maquina {
  constructor(E, T) { this.E = E; this.T = T; }
  // p: a pessoa; i: a memória do estado. Quem manda mudar (missão, susto, polícia) só troca i.modo: a saída do antigo e a entrada do novo rodam aqui
  passa(p, i, dt, ...x) {
    if (p.est !== i.modo) { const a = this.E[p.est], b = this.E[i.modo]; if (a && a.sai) a.sai(p, i); p.est = i.modo; p.estT = J.t; if (b && b.entra) b.entra(p, i); }
    const e = this.E[i.modo]; if (e) e.att(p, i, dt, ...x); if (p.missao || i.fixo || p.ia !== i || i.modo !== p.est) return;
    if ((p.tT = (p.tT || Math.random() * .6) - dt) < 0) { p.tT = .6; for (const [de, para, se] of this.T) if (de === i.modo && se(p, i, ...x)) { i.modo = para; break; } } // a pessoa pensa cerca de duas vezes por segundo
  }
  // vê o jogador? o raio é refeito a cada .35 s; bem de perto ouve os passos mesmo sem ver
  enxerga(q, perto) { if (J.t - (q.tv || -9) < .35) return q.ve; q.tv = J.t; const D = hyp(q.x - J.p.x, q.z - J.p.z); if (D < perto) return q.ve = true; const o = _cv.set(q.x, q.y + 1.5, q.z), d = _cv2.set(J.p.x - q.x, J.p.y + 1.2 - o.y, J.p.z - q.z), L = d.length(); d.divideScalar(L); return q.ve = Raio.mundo(o, d, L) > L - .7; }
}
const volta = (p, i) => { p.pose = 'normal'; if (!porNaVia(p, p.x, p.z)) { i.modo = 'parado'; i.t = 9; } };
const ESTADOS = {
  anda: { att(p, i, dt, D) { i.s += p.vel * i.dir * dt; if (i.s < 0 || i.s > i.e.L) proximaVia(i); pontoVia(i.e, i.s + i.dir * 2.5, _pt); const o = (i.e.w / 2 + .85) * i.lado; const v = (i.v || (i.v = rnd(1.05, 1.7))) * (Mundo.chuva > .3 ? 1.75 : 1); moverP(p, dt, _pt.x - _pt.dz * o, _pt.z + _pt.dx * o, v); if (p.trava > 1.5) { i.dir *= -1; p.trava = 0; if (Math.random() < .3) i.lado *= -1; } if (D < 3 && Math.random() < dt * .25) falaNpc(p, pick(FALAS.oi)); return; } },
  parado: { att(p, i, dt, D) { freia(p, dt); if (D < 3.2 && !i.disse && Math.random() < dt * .7) { i.disse = 1; falaNpc(p, i.fala || pick(FALAS.oi)); } if (!i.fixo && i.t && (i.t -= dt) < 0) { p.pose = 'normal'; if (porNaVia(p, p.x, p.z)) p.ia.modo = 'anda'; } return; } },
  foge: { att(p, i, dt) { i.ft -= dt; const v = 5.4; moverP(p, dt, p.x + (p.x - i.fx) + Math.sin(J.t * 2.3 + p.fase) + (p.trava > .3 ? Math.cos(J.t) * 9 : 0), p.z + (p.z - i.fz) + Math.cos(J.t * 1.9 + p.fase) + (p.trava > .3 ? Math.sin(J.t) * 9 : 0), v); if (i.ft < 0) { if (i.antes === 'parado' || !porNaVia(p, p.x, p.z)) { i.modo = 'parado'; i.t = 9; } } return; } },
  segue: { att(p, i, dt) { const q = i.quem || J.p, a = q.x - p.x, b = q.z - p.z, d = hyp(a, b); if (d > (i.dist || 2.2)) moverP(p, dt, q.x, q.z, d > 7 ? 6.2 : d > 3.6 ? 4.2 : 1.8); else freia(p, dt); if (d > 70) { p.x = q.x - Math.sin(J.cy) * 6; p.z = q.z - Math.cos(J.cy) * 6; } return; } },
  vai: { att(p, i, dt) { const d = hyp(i.x - p.x, i.z - p.z); if (d > (i.r || .8)) moverP(p, dt, i.x, i.z, i.v || 1.5); else { freia(p, dt, 21); i.chegou = 1; } return; } },
  inimigo: { att(p, i, dt, D, dx, dz) {
      let alvo = J.p; const pol = i.modo === 'policia'; if (J.estado !== 'jogo' || J.cena || (pol && !J.calor)) { freia(p, dt); p.mira = 0; if (pol && !J.calor) { i.modo = 'parado'; i.t = 3; } return; } if (i.dormindo) { if (D < i.dormindo || p.ult) { i.dormindo = 0; for (const o of J.gente) if (o.ia && o.ia.dormindo && hyp(o.x - p.x, o.z - p.z) < 40) o.ia.dormindo = 0; falaNpc(p, pick(FALAS.capanga)); } else { freia(p, dt); return; } }
      const ar = p.armaT && ARMAS[p.armaT].al > 5, lt = ar ? 17 : 1.25, naV = J.v && Math.abs(J.v.vel) > 4; if (D > lt) { if (p.trava > .8) { i.dsv = 1.5; i.dl = Math.random() < .5 ? 1 : -1; p.trava = 0; } if (i.dsv > 0) { i.dsv -= dt; moverP(p, dt, p.x + dz * i.dl, p.z - dx * i.dl, 4.4); } else moverP(p, dt, J.p.x, J.p.z, D > 6 ? 5 : 3); } else { freia(p, dt); p.ry += angDif(Math.atan2(dx, dz), p.ry) * dt * 9; } i.ct = (i.ct || rnd(.6, 1.6)) - dt;
      if (pol && estrelas() < 3 && !J.v && D < 1.7) { i.ag = (i.ag || 0) + dt; if (i.ag > 1.3) J.prender(); } else i.ag = 0; if (pol && estrelas() < 2) { if (Math.random() < dt * .2) falaNpc(p, pick(FALAS.policia)); return; }
      if (ar && D < 42) { p.mira = .5; if (i.ct < 0) { i.ct = p.armaT === 'rifle' ? rnd(.25, .7) : rnd(.7, 1.7); _o.set(p.x + Math.sin(p.ry) * .5, p.y + 1.42, p.z + Math.cos(p.ry) * .5); const e = .035 + D * .0016 + J.p.vel * .006 + (J.v ? .03 : 0); _d.set(J.p.x - _o.x, J.p.y + (J.v ? .9 : 1.15) - _o.y, J.p.z - _o.z).normalize(); _d.x += rnd(-e, e); _d.y += rnd(-e, e) * .6; _d.z += rnd(-e, e); _d.normalize(); const q = J.v; if (q) { const b = tiro(_o, _d, p, 9, 90, 'tiro'); if (b === q && Math.random() < .3) J.ferir(5); } else tiro(_o, _d, p, p.armaT === 'escopeta' ? 13 : 7, 80, ARMAS[p.armaT].som); } } else if (!ar && D < 1.6 && i.ct < 0 && !J.v) { i.ct = rnd(.7, 1.3); p.soco = .32; p.lado = Math.random() < .5; setTimeout(() => { if (!p.morto && hyp(J.p.x - p.x, J.p.z - p.z) < 1.9) { Som.fx('soco'); J.p.golpe(Math.sin(p.ry), Math.cos(p.ry), 4.5); J.ferir(p.armaT === 'peixeira' ? 13 : 7); } }, 160); } return;
  } },
  // duas pessoas que se cruzam param, conversam e seguem cada uma o seu caminho
  conversa: {
    entra(p, i) { i.tc = rnd(6, 15); }, sai(p) { p.pose = 'normal'; p.par = null; },
    att(p, i, dt) { const q = p.par; freia(p, dt); if (!q || q.sumiu || q.morto || q.rg || q.par !== p || (i.tc -= dt) < 0) { p.tcv = J.t + rnd(40, 90); if (q && q.par === p && q.ia && q.ia.modo === 'conversa') q.ia.tc = Math.min(q.ia.tc, .3); volta(p, i); return; } p.ry += angDif(Math.atan2(q.x - p.x, q.z - p.z), p.ry) * Math.min(1, dt * 5); if (hyp(q.x - p.x, q.z - p.z) > 1.35) moverP(p, dt, q.x, q.z, .8); p.pose = Math.sin(J.t * .45 + (p.x < q.x ? 0 : PI)) > 0 ? 'fala' : 'normal'; }
  },
  // chuva: procura a parede mais perto, encosta embaixo do beiral e espera
  abrigo: {
    entra(p, i) { i.ta = rnd(25, 70); }, sai(p) { p.pose = 'normal'; },
    att(p, i, dt) { const d = hyp(i.ax - p.x, i.az - p.z); if (d > .5 && !i.ok) { moverP(p, dt, i.ax, i.az, 3.4); if (p.trava > 1.2) i.ok = 1; return; } i.ok = 1; freia(p, dt); p.ry += angDif(i.ar, p.ry) * Math.min(1, dt * 5); if ((i.ta -= dt) < 0 || Mundo.chuva < .12) volta(p, i); }
  },
  // cadeira na calçada: vai até ela, senta e fica um tempo. Se alguém derruba a cadeira, levanta
  senta: {
    entra(p, i) { i.ts = rnd(25, 70); p.cad = i.cad; p.cad[8] = p; }, sai(p) { if (p.cad) { if (p.cad[8] === p) p.cad[8] = null; p.cad = null; } p.pose = 'normal'; },
    att(p, i, dt) { const o = p.cad, s = Math.sin(o[4]), c = Math.cos(o[4]); if (o[7] || o[8] !== p) { volta(p, i); return; } if (!i.no) { moverP(p, dt, o[1] + s * .55, o[3] + c * .55, 1.3); if (hyp(o[1] + s * .55 - p.x, o[3] + c * .55 - p.z) < .35) { i.no = 1; } else if (p.trava > 1.4) volta(p, i); return; } p.vel = 0; p.pose = 'sentado'; const k = Math.min(1, dt * 6); p.x += (o[1] - s * .02 - p.x) * k; p.z += (o[3] - c * .02 - p.z) * k; p.ry += angDif(o[4], p.ry) * k; if ((i.ts -= dt) < 0 || Mundo.chuva > .3) { p.x = o[1] + s * .6; p.z = o[3] + c * .6; volta(p, i); } }
  },
  // batida ou estouro: quem viu chega mais perto, olha e comenta
  curioso: {
    entra(p, i) { i.tq = rnd(9, 18); i.rq = rnd(6.5, 11); p.pose = 'normal'; }, sai(p) { p.pose = 'normal'; },
    att(p, i, dt) { const d = hyp(i.qx - p.x, i.qz - p.z); if (d > i.rq && !(p.trava > 1)) moverP(p, dt, i.qx, i.qz, d > 20 ? 3 : 1.9); else { freia(p, dt); p.ry += angDif(Math.atan2(i.qx - p.x, i.qz - p.z), p.ry) * Math.min(1, dt * 5); if (!i.disse && Math.random() < dt * .35) { i.disse = 1; falaNpc(p, pick(['Que pancada foi essa?', 'Alguém se machucou?', 'Já chamaram a ambulância?', 'Eu vi tudo daqui!', 'Nossa, olha o estrago!'])); } } if ((i.tq -= dt) < 0) volta(p, i); }
  }
}; ESTADOS.policia = ESTADOS.inimigo;
const PASSAGENS = [ // de, para, quando
  ['anda', 'abrigo', (p, i) => { if (Mundo.chuva < .3 || p.semA > J.t) return false; p.semA = J.t + 6; if (Math.random() > .5) return false; let m = 15, q = null; for (const c of gradeCasa.get(chave(celX(p.x), celZ(p.z))) || []) { const a = Math.sin(c.ry), b = Math.cos(c.ry), e = c.d / 2 + .45, l = clamp((p.x - c.x) * b - (p.z - c.z) * a, -c.w / 2 + .5, c.w / 2 - .5), x = c.x + a * e + b * l, z = c.z + b * e - a * l, d = hyp(x - p.x, z - p.z); if (d < m) { m = d; q = [x, z, c.ry]; } } if (!q) return false; [i.ax, i.az, i.ar] = q; i.ok = 0; return true; }],
  ['anda', 'conversa', p => { if (p.tcv > J.t || Mundo.chuva > .2) return false; for (const q of J.gente) if (q !== p && !q.missao && !q.fixo && q.ia && q.ia.modo === 'anda' && !(q.tcv > J.t) && Math.abs(q.x - p.x) < 1.9 && Math.abs(q.z - p.z) < 1.9) { p.tcv = q.tcv = J.t + 30; if (Math.random() > .45) return false; p.par = q; q.par = p; q.ia.modo = 'conversa'; return true; } return false; }],
  ['anda', 'senta', (p, i) => { if (Mundo.chuva > .15 || p.semC > J.t) return false; for (const o of Objetos.perto) if ((o[0] === 'cadeira' || o[0] === 'plastica') && !o[7] && !(o[8] && !o[8].sumiu && !o[8].morto && o[8].cad === o) && Math.abs(o[1] - p.x) < 4 && Math.abs(o[3] - p.z) < 4) { p.semC = J.t + 25; if (Math.random() > .4) return false; i.cad = o; i.no = 0; return true; } return false; }]
];
const Vida = new Maquina(ESTADOS, PASSAGENS);
let tAlarde = -9; function alarde(x, z) { // barulho de batida ou explosão: só reage quem está perto e enxerga o lugar
  if (J.t - tAlarde < 1.5) return; tAlarde = J.t; let n = 0; const a = { x, z, y: H(x, z) }; for (const p of J.gente) { const i = p.ia; if (!i || i.fixo || p.missao || p.fixo || p.veic || p.morto || p.rg || !['anda', 'parado', 'conversa'].includes(i.modo)) continue; const d = hyp(p.x - x, p.z - z); if (d < 9 || d > 48 || n > 7) continue; const r = p.ry; p.ry = Math.atan2(x - p.x, z - p.z); const v = Raio.ve(p, a); p.ry = r; if (!v || Math.random() < .35) continue; n++; i.qx = x; i.qz = z; i.disse = 0; i.modo = 'curioso'; }
}

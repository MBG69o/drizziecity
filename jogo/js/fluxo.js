// Movimento das ruas ao vivo: velocidade medida em cada trecho (TomTom, com a chave do jogador) ou, sem ela, o movimento típico da hora e do dia.
'use strict';
const Fluxo = {
  o: { on: 1, chave: '' }, P: [], pausa: 0, est: '', prox: 0, vivos: 0,
  ler() { try { const s = JSON.parse(localStorage.getItem('canapi_fluxo') || '{}'); this.o.on = s.on === 0 ? 0 : 1; this.o.chave = /^[\w-]{8,80}$/.test(s.chave) ? s.chave : ''; } catch (e) { } }, gravar() { try { localStorage.setItem('canapi_fluxo', JSON.stringify(this.o)); } catch (e) { } },
  vale() { return !!this.o.on && (!J.teste || !!J.treal); },
  criar() { // pontos de medição: a BR-316, o centro e a via principal de cada povoado
    const P = this.P = [], poe_ = (n, x, z, f, m = 420) => { const v = viaPerto(x, z, m, f); if (v && !P.some(p => hyp(p.x - v.x, p.z - v.z) < 700)) P.push({ n, x: v.x, z: v.z, c: v.e.c, dx: v.dx, dz: v.dz }); };
    poe_('Centro de Canapi', 0, 0, e => e.c < 3); const pr = { town: 0, village: 1, bairro: 2 }, L = povoados.filter(o => o.t !== 'serra' && o.t !== 'sitio').sort((a, b) => (pr[a.t] ?? 3) - (pr[b.t] ?? 3) || hyp(a.x, a.z) - hyp(b.x, b.z));
    for (const e of arestas) if (e.c === 0 && P.filter(p => p.c === 0).length < 9 && !P.some(p => p.c === 0 && hyp(p.x - e.p[0], p.z - e.p[1]) < 2600)) poe_('BR-316', e.p[0], e.p[1], q => q.c === 0, 30); for (const o of L) if (P.length < 24) poe_(o.n, o.x, o.z, e => e.c < 3);
  },
  lonlat(x, z) { return [-9.1175 - z / 110600, -37.6045 + x / (111320 * Math.cos(-9.1175 * PI / 180))]; },
  async medir(p) {
    const [la, lo] = this.lonlat(p.x, p.z), c = new AbortController(), t = setTimeout(() => c.abort(), 9000); this.indo = 1; p.prox = Date.now() + 900000;
    try {
      const r = await fetch(`https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/12/json?key=${encodeURIComponent(this.o.chave)}&point=${la.toFixed(5)},${lo.toFixed(5)}&unit=KMPH`, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (r.status === 401 || r.status === 403) { this.pausa = Date.now() + 3600000; this.est = 'chave recusada'; } else if (r.status === 429) { this.pausa = Date.now() + 1800000; this.est = 'limite de consultas atingido'; }
      else if (r.status === 400 || r.status === 404) { p.d = null; p.prox = Date.now() + 86400000; this.est = 'ok'; } // o serviço não mede essa via
      else if (!r.ok) throw 0;
      else {
        const f = (await r.json()).flowSegmentData, a = +f.currentSpeed, b = +f.freeFlowSpeed, G = (f.coordinates && f.coordinates.coordinate || []).slice(0, 400).map(q => [(+q.longitude + 37.6045) * 111320 * Math.cos(-9.1175 * PI / 180), -(+q.latitude + 9.1175) * 110600]).filter(q => isFinite(q[0] + q[1])); if (!(a >= 0 && b > 0)) throw 0; let D = 1e9;
        for (let i = 0; i < G.length; i++) { const [x, z] = G[i], [X, Z] = G[i + 1] || G[i], u = clamp(((p.x - x) * (X - x) + (p.z - z) * (Z - z)) / (((X - x) ** 2 + (Z - z) ** 2) || 1), 0, 1); D = Math.min(D, hyp(x + (X - x) * u - p.x, z + (Z - z) * u - p.z)); }
        p.d = D < 90 && !(+f.confidence < .5) ? { q: Date.now(), v: a, l: b, r: clamp(a / b, 0, 1.1), f: !!f.roadClosure, G } : null; this.est = 'ok'; // trecho de outra rua ou medida fraca não vale
      }
    } catch (e) { p.prox = Date.now() + 240000; this.est = 'sem conexão'; }
    clearTimeout(t); this.indo = 0;
  },
  att() { // um ponto por vez, primeiro os mais perto do jogador
    const a = Date.now(); if (a < this.prox) return; this.prox = a + 1500; if (!this.P.length) this.criar(); this.vivos = 0; for (const p of this.P) { if (p.d && a - p.d.q > 2400000) p.d = null; if (p.d) this.vivos++; }
    if (!this.vale() || !this.o.chave || this.indo || a < this.pausa || document.hidden || J.estado === 'menu') return; let b = null, m = 1e9; for (const p of this.P) if (!(a < p.prox)) { const d = hyp(p.x - J.p.x, p.z - J.p.z); if (d < m) { m = d; b = p; } } if (b) this.medir(b);
  },
  em(x, z, c) { let r = null, m = 3000; for (const p of this.P) if (p.d && (c === undefined || (p.c === 0) === (c === 0))) { const d = hyp(p.x - x, p.z - z); if (d < m) { m = d; r = p.d; } } return r; },
  ritmo(x, z, c) { if (!this.vale()) return 1; const d = this.em(x, z, c); return d ? d.f ? .3 : clamp(d.r, .12, 1.05) : 1; },
  /* Quantos carros: a hora e o dia dão o normal; onde a medida mostra lentidão, há mais carros; via interditada fica quase vazia. */
  H: [.1, .07, .06, .07, .14, .32, .62, .95, 1, .95, .95, 1, .95, .8, .8, .85, .95, 1.1, 1, .8, .62, .45, .28, .17],
  quanto(x, z, dz) { if (!this.vale()) return dz; const h = Mundo.hora, i = Math.floor(h) % 24, d = new Date(Date.now() - 3 * 3600000).getUTCDay(), k = lerp(this.H[i], this.H[(i + 1) % 24], h - Math.floor(h)) * [.62, 1, 1, 1, 1, 1.05, .92][d], m = this.em(x, z); return m ? m.f ? .1 : k * (1 + clamp(1 - m.r, 0, 1) * 1.8) : k; },
  texto() { return !this.o.on ? 'Do jogo' : !this.o.chave ? 'Típico da hora e do dia' : Date.now() < this.pausa || this.est === 'sem conexão' ? 'Típico: ' + this.est : this.vivos ? `Ao vivo em ${this.vivos} de ${this.P.length} pontos` : this.est === 'ok' && this.P.every(p => p.prox) ? 'Típico: sem medição na região agora' : 'Consultando…'; },
  desenhar(c, esp) { if (!this.vale()) return; c.lineCap = c.lineJoin = 'round'; for (const p of this.P) if (p.d && p.d.G.length > 1) { const r = p.d.r; c.strokeStyle = p.d.f ? '#3a3a3a' : r > .8 ? '#2f9e44' : r > .5 ? '#f0a020' : '#d0302a'; c.lineWidth = esp; c.beginPath(); for (const [x, z] of p.d.G) c.lineTo(x, z); c.stroke(); } },
  menu() {
    const F = this; UI.menu('Trânsito', [['[[i:carro]] Movimento das ruas', F.o.on ? 'Real' : 'Do jogo', () => { F.o.on = F.o.on ? 0 : 1; F.gravar(); F.menu(); }], ['[[i:mapa]] Situação', F.texto(), () => F.menu()], ...(F.o.chave ? [['[[i:lista]] Ver as medições', '', () => F.lista()], ['[[i:voltar]] Tirar a chave deste aparelho', '', () => { F.o.chave = ''; for (const p of F.P) { p.d = null; p.prox = 0; } F.gravar(); F.menu(); }]] : []), ['[[i:voltar]] Voltar', '', opcoes]], F.o.chave ? 'Velocidades medidas pela TomTom, renovadas a cada 15 minutos.' : 'Para usar as medições ao vivo, crie uma chave em developer.tomtom.com e cole aqui. Ela fica só neste aparelho.');
    if (!F.o.chave) { const e = document.createElement('input'), b = document.createElement('button'); e.type = 'text'; e.placeholder = 'Chave da TomTom'; e.autocomplete = 'off'; e.spellcheck = false; e.maxLength = 80; e.className = 'campo'; for (const t of ['keydown', 'keyup', 'touchstart', 'touchmove']) e.addEventListener(t, q => { q.stopPropagation(); if (q.key === 'Enter' && t === 'keydown') b.click(); }); b.innerHTML = '<span>Usar esta chave</span>'; b.onclick = () => { const s = e.value.trim(); if (!/^[\w-]{8,80}$/.test(s)) { e.value = ''; e.placeholder = 'Essa chave não parece certa'; return; } F.o.chave = s; F.o.on = 1; F.pausa = F.prox = 0; F.est = ''; for (const p of F.P) p.prox = 0; F.gravar(); F.menu(); }; $('menuL').prepend(e, b); }
  },
  lista() { UI.menu('Medições', [...this.P.map(p => [p.n, p.d ? p.d.f ? 'Interditada' : `${Math.round(p.d.v)} km/h (livre: ${Math.round(p.d.l)})` : 'Sem medição', () => this.lista()]), ['[[i:voltar]] Voltar', '', () => this.menu()]]); }
};
Fluxo.ler();

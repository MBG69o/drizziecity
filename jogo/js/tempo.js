// Relógio e clima de verdade: a hora de Canapi e o tempo que está fazendo lá agora.
'use strict';
Object.assign(ICONES, { sol: 'M12 7a5 5 0 1 1 0 10a5 5 0 0 1 0-10ZM11 1h2v4h-2ZM11 19h2v4h-2ZM1 11h4v2H1ZM19 11h4v2h-4ZM4.900 3.500 7.700 6.300 6.300 7.700 3.500 4.900ZM17.700 16.300 20.500 19.100 19.100 20.500 16.300 17.700ZM19.100 3.500 20.500 4.900 17.700 7.700 16.300 6.300ZM6.300 16.300 7.700 17.700 4.900 20.500 3.500 19.100Z', lua: 'M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500Z', nuvem: 'M7 19a5 5 0 0 1-.6-9.960A6.500 6.500 0 0 1 19 9.600 4.800 4.800 0 0 1 18.200 19Z', chuvisco: 'M7 14a4.500 4.500 0 0 1-.5-8.960A6 6 0 0 1 18 5.600 4.300 4.300 0 0 1 17.500 14ZM7 16h2l-1.500 5h-2ZM11.500 16h2L12 21h-2ZM16 16h2l-1.500 5h-2Z', raio: 'M13 2 5 14h6l-1 8 8-12h-6Z', neblina: 'M3 6h14v2H3ZM7 11h14v2H7ZM3 16h14v2H3Z' });
const Tempo = {
  o: { hora: 1, clima: 1 }, des: 0, fim: 0, ult: -1, tsv: 60,
  ler() { try { Object.assign(this.o, JSON.parse(localStorage.getItem('canapi_tempo') || '{}')); } catch (e) { } }, gravar() { try { localStorage.setItem('canapi_tempo', JSON.stringify(this.o)); } catch (e) { } },
  agora() { return ((Date.now() / 3600000 - 3) % 24 + 24) % 24; }, // Alagoas: UTC-3, sem horário de verão
  mes() { return new Date(Date.now() - 3 * 3600000).getUTCMonth(); },
  vale() { return !!this.o.hora && (!J.teste || !!J.treal); },
  zerar() { this.des = 0; this.ult = Mundo.hora = this.agora(); },
  /* Missão, hotel e código podem mudar a hora: isso vira um adiantamento passageiro, que depois some aos poucos. */
  passo(W, dt) {
    if (!this.vale() || J.estado === 'menu') { W.hora += dt / 60; if (W.hora >= 24) { W.hora -= 24; W.dia++; } this.ult = -1; return; }
    const r = this.agora(), dif = (a, b) => ((a - b) % 24 + 36) % 24 - 12; if (this.ult >= 0 && Math.abs(dif(W.hora, this.ult)) > .002) { this.des = dif(W.hora, r); this.fim = J.t + 1200; }
    if (this.des && !M.ativa && J.t > this.fim) this.des = Math.abs(this.des) < dt * .3 ? 0 : this.des - Math.sign(this.des) * dt * .3; if (M.ativa && this.des) this.fim = Math.min(this.fim, J.t + 40);
    if (this.rr > 23 && r < 1) W.dia++; this.rr = r; this.ult = W.hora = ((r + this.des) % 24 + 24) % 24;
    if ((this.tsv -= dt) < 0) { this.tsv = 60; if (J.estado === 'jogo' && !M.ativa && !J.cena) salvar(); }
  }
};
const Clima = {
  URL: 'https://api.open-meteo.com/v1/forecast?latitude=-9.12&longitude=-37.60&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m&timezone=America%2FMaceio',
  d: null, prox: 0, real: 0, nuv: .3, nev: 0,
  vale() { return !!Tempo.o.clima && (!J.teste || !!J.treal); },
  ler() { try { const g = JSON.parse(localStorage.getItem('canapi_clima') || 'null'); if (g && Date.now() - g.q < 5400000 && g.q <= Date.now()) { this.d = g; this.real = 1; this.prox = g.q + 720000; } } catch (e) { } },
  async buscar() {
    if (this.indo) return; this.indo = 1; this.prox = Date.now() + 180000; const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
    try { const r = await fetch(this.URL, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }), j = await r.json(), a = j.current, n = (v, x, y, z) => Number.isFinite(+v) && v !== null ? clamp(+v, x, y) : z; if (!r.ok || !a) throw 0; this.d = { q: Date.now(), t: n(a.temperature_2m, -5, 50, 27), u: n(a.relative_humidity_2m, 0, 100, 50), mm: n(a.precipitation, 0, 80, 0), c: n(a.weather_code, 0, 99, 1) | 0, n: n(a.cloud_cover, 0, 100, 30) / 100, v: n(a.wind_speed_10m, 0, 150, 12) }; this.real = 1; this.prox = Date.now() + 720000; try { localStorage.setItem('canapi_clima', JSON.stringify(this.d)); } catch (e) { } }
    catch (e) { if (this.d && Date.now() - this.d.q > 5400000) this.d = null; if (!this.d) this.real = 0; } clearTimeout(t); this.indo = 0;
  },
  estimar() { // sem internet: tempo típico do mês no sertão de Alagoas, igual para todos naquela hora
    const m = Tempo.mes(), h = Mundo.hora, blo = Math.floor(Date.now() / 5400000), a = hash2(blo, 71), b = hash2(blo, 137), mx = [34, 34, 33, 31, 29, 27, 26, 28, 31, 33, 34, 34][m], mn = [22, 22, 22, 21, 20, 19, 18, 18, 19, 20, 21, 22][m], p = [.05, .06, .10, .13, .17, .18, .17, .09, .04, .02, .02, .03][m], ch = a < p, n = ch ? .8 + b * .2 : clamp(b * .75 + p, 0, 1); const k = (Math.cos((h - 14) / 12 * PI) + 1) / 2;
    return { t: lerp(mn, mx, k) - (ch ? 3 : 0), u: ch ? 88 : 45, mm: ch ? .4 + b * 3 : 0, c: ch ? b > .85 ? 95 : b > .4 ? 63 : 61 : n > .7 ? 3 : n > .3 ? 2 : 0, n, v: 10 + a * 14 };
  },
  chuva(d) { const c = d.c, k = c >= 95 ? 1 : c >= 80 ? [.5, .75, 1][Math.min(2, c - 80)] || .7 : c >= 61 && c <= 67 ? c >= 65 ? 1 : c >= 63 ? .7 : .42 : c >= 51 && c <= 57 ? .24 : 0; return Math.max(k, d.mm > .1 ? clamp(.25 + d.mm * .16, 0, 1) : 0); },
  att(dt) { // chamado pelo relógio do clima; devolve o alvo de chuva e de poeira
    if (!this.vale()) { this.nuv += (.3 - this.nuv) * dt * .2; this.nev += (0 - this.nev) * dt * .2; this.a = null; return null; }
    if (Date.now() > this.prox) this.buscar(); if (!this.a || (this.te = (this.te || 0) - dt) < 0) { this.te = 5; this.a = this.d && this.real ? this.d : this.estimar(); } const d = this.a, k = Math.min(1, dt * (this.ini ? .08 : 9)); this.ini = 1; this.nuv += (Math.max(d.n, this.chuva(d) > 0 ? .75 : 0) - this.nuv) * k; this.nev += ((d.c === 45 || d.c === 48 ? 1 : 0) - this.nev) * k;
    return { chuva: this.chuva(d), poeira: d.v > 38 && d.u < 40 && !d.mm ? .22 : 0, raio: d.c >= 95, vento: d.v };
  },
  icone() { const c = Mundo.chuva, n = Mundo.noite > .5; return c > .1 ? this.a && this.a.c >= 95 ? 'raio' : 'chuvisco' : this.nev > .5 ? 'neblina' : this.nuv > .62 ? 'nuvem' : n ? 'lua' : 'sol'; },
  texto() { const a = this.a; if (!Tempo.o.clima) return 'Do jogo'; if (!a) return 'Ao vivo'; return `${this.real && this.d ? 'Ao vivo' : 'Estimado, sem conexão'}: ${Math.round(a.t)}°`; }
};
Tempo.ler(); Clima.ler();

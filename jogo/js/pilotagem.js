// Jeitos de dirigir: teclado, mouse, controle, volante e joystick no computador; analógico, setas, flick, volante e inclinação no celular.
'use strict';
Object.assign(ICONES, { setaE: 'M14 5v4h7v6h-7v4L3 12Z', setaD: 'M10 5v4H3v6h7v4l11-7Z', alerta: 'M12 3 22 20H2ZM12 8 6 18H18Z', inclinar: 'M8 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 6v11h8V6ZM4 8 1 12l3 4ZM20 8l3 4-3 4Z' });
const MODOS_CEL = { analogico: 'Analógico', setas: 'Setas', flick: 'Flick (deslizar)', volante: 'Volante na tela', sensor: 'Inclinar o aparelho' }, MODOS_PC = { teclado: 'Teclado', mouse: 'Mouse (volante)' };
const PASSOS = [['dir-', 'Vire tudo para a ESQUERDA e segure'], ['dir+', 'Vire tudo para a DIREITA e segure'], ['gas', 'Pise fundo no ACELERADOR'], ['freio', 'Pise fundo no FREIO'], ['Space', 'Aperte o botão do FREIO DE MÃO'], ['KeyF', 'Aperte o botão de ENTRAR E SAIR do carro'], ['KeyZ', 'Aperte o botão da SETA ESQUERDA'], ['KeyX', 'Aperte o botão da SETA DIREITA'], ['KeyH', 'Aperte o botão da BUZINA'], ['Escape', 'Aperte o botão do MENU']];
const Pilotar = {
  o: { cel: 'analogico', pc: 'teclado', sens: 1, setaRota: 0, cal: 0, mapa: {} }, vol: 0, flick: 0, ang: 0, pj: [0, 0], gas: 0, freio: 0, bt: {}, gp: null,
  ler() { try { const s = JSON.parse(localStorage.getItem('canapi_ctl') || '{}'); delete s.autoSeta; Object.assign(this.o, s); if (!MODOS_CEL[this.o.cel]) this.o.cel = 'analogico'; if (!MODOS_PC[this.o.pc]) this.o.pc = 'teclado'; this.o.sens = clamp(+this.o.sens || 1, .5, 2); this.o.mapa = this.o.mapa || {}; } catch (e) { } if (this.o.cel === 'sensor') this.sensor(); },
  gravar() { try { localStorage.setItem('canapi_ctl', JSON.stringify(this.o)); } catch (e) { } },
  terra() { const v = J.v; return !!v && !v.d.aviao && !v.d.bicho; },
  mouse() { return this.o.pc === 'mouse' && !In.toque && this.terra() && !In.pad; },

  /* ---------- inclinação do aparelho ---------- */
  sensor() {
    const ouvir = () => { if (!this.ouve) { this.ouve = 1; addEventListener('deviceorientation', e => { if (e.beta === null || e.gamma === null) return; const b = e.beta * PI / 180, g = e.gamma * PI / 180, u = [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)]; this.up = u; this.tup = performance.now(); }); } this.up = null; const t0 = performance.now(); clearTimeout(this.tsen); this.tsen = setTimeout(() => { if (this.o.cel === 'sensor' && !(this.tup > t0)) { this.o.cel = 'analogico'; UI.aviso('Este aparelho ou navegador não liberou o sensor de inclinação. Voltei para o analógico.'); if (!$('menuBox').hidden && $('menuT').textContent === 'Direção') menuDirecao(); } }, 1800); };
    try { const D = window.DeviceOrientationEvent; if (D && D.requestPermission) D.requestPermission().then(r => { ouvir(); }, () => ouvir()); else ouvir(); } catch (e) { ouvir(); }
  },
  inclina() { // quanto o lado direito da tela está mais baixo que o esquerdo, em radianos
    const u = this.up; if (!u) return 0; const a = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) + 360; let s = a % 360 === 90 ? -u[1] : a % 360 === 270 ? u[1] : a % 360 === 180 ? -u[0] : u[0]; if (Tela.deitado) s = a % 360 === 180 ? u[1] : -u[1]; return -Math.asin(clamp(s, -1, 1));
  },
  calibrar() { this.o.cal = this.inclina(); this.gravar(); UI.aviso('Posição atual guardada como reta'); },

  /* ---------- toque: a área da esquerda muda conforme o modo ---------- */
  zona(t, e) { // devolve 1 quando o modo cuida do dedo no lugar da alavanca
    const m = this.o.cel; if (t === 'down' && (!this.terra() || m === 'analogico')) return 0; if (t !== 'down' && this.dedo !== e.pointerId) return 0; const p = Tela.xy(e);
    if (t === 'down') { if (this.dedo !== undefined && this.dedo !== null) return 1; this.dedo = e.pointerId; try { $('zJoy').setPointerCapture(e.pointerId); } catch (x) { } this.ux = p[0]; if (m === 'volante') { const r = $('volT').getBoundingClientRect(), c = Tela.xy({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }); this.cx = c[0]; this.cy = c[1]; this.ua = Math.atan2(p[1] - c[1], p[0] - c[0]); } return 1; }
    if (t === 'move') { if (m === 'flick') { this.flick = clamp(this.flick + (p[0] - this.ux) / 62 * this.o.sens, -1, 1); this.ux = p[0]; } else if (m === 'volante' && hyp(p[0] - this.cx, p[1] - this.cy) > 12) { const a = Math.atan2(p[1] - this.cy, p[0] - this.cx); this.ang = clamp(this.ang + angDif(a, this.ua), -2.4, 2.4); this.ua = a; } return 1; }
    this.dedo = null; return 1;
  },
  toque(dt) { // direção do celular: -1 esquerda, 1 direita
    const m = this.o.cel, S = this.o.sens, apr = (v, a, k) => v + (a - v) * Math.min(1, dt * k); if (m === 'setas') { const a = (In.bot.dir ? 1 : 0) - (In.bot.esq ? 1 : 0); this.vol = apr(this.vol, a, a ? 5 * S : 9); }
    else if (m === 'flick') { this.flick *= Math.exp(-dt * (this.dedo != null ? .9 : 3.6)); this.vol = apr(this.vol, this.flick, 16); } else if (m === 'volante') { if (this.dedo == null) this.ang *= Math.exp(-dt * 7); this.vol = clamp(this.ang / 1.9 * S, -1, 1); $('volT').style.transform = `rotate(${this.ang}rad)`; } else if (m === 'sensor') { const a = this.inclina() - (this.o.cal || 0), k = Math.abs(a) < .035 ? 0 : a - Math.sign(a) * .035; this.vol = apr(this.vol, clamp(k / .5 * S, -1, 1), 14); }
    if (Math.abs(this.vol) < .01) this.vol = 0; return this.vol;
  },

  /* ---------- controle, volante e joystick ---------- */
  tec(c, on) { const k = this.bt; if (!!k[c] === !!on) return; k[c] = on; In.k[c] = on ? 1 : 0; if (on) { In.pad = 1; if (/^mouse/.test(c)) return; In.hit[c] = 1; aoTeclar(c); } },
  soltar() { for (const c in this.bt) if (this.bt[c]) { this.bt[c] = 0; In.k[c] = 0; } this.gas = this.freio = 0; this.pj = [0, 0]; },
  quadro(dt) {
    let L = []; try { L = navigator.getGamepads ? [...navigator.getGamepads()].filter(g => g && g.connected) : []; } catch (e) { } if (!L.length) { if (this.gp) { this.gp = null; In.pad = 0; this.soltar(); UI.aviso('Controle desconectado'); } return; }
    let g = L.find(q => this.gp && q.index === this.gp) || L[0]; for (const q of L) if (q !== g && (q.buttons.some(b => b.pressed) || q.axes.some(a => Math.abs(a) > .7 && Math.abs(a) < 1))) { g = q; break; } if (this.gp !== g.index + 1) { if (!this.gp) UI.aviso('Controle conectado'); this.gp = g.index + 1; } this.pad = g;
    if (this.assis) { this.assistente(g); return; } const zm = (x, z = .15) => Math.abs(x) < z ? 0 : (x - Math.sign(x) * z) / (1 - z), bt = i => !!(g.buttons[i] && g.buttons[i].pressed), an = i => g.buttons[i] ? g.buttons[i].value : 0, ax = i => g.axes[i] || 0, C = this.o.mapa[g.id], v = J.v, m = J.estado === 'menu';
    if (C) { // volante ou joystick ensinado no assistente
      const val = q => !q ? 0 : q[0] === 'b' ? an(q[1]) : clamp((ax(q[1]) - q[2]) / (q[3] - q[2] || 1), 0, 1); const e = val(C['dir-']), d = val(C['dir+']); this.pj = [zm(clamp(d - e, -1, 1), .03), 0]; this.gas = zm(val(C.gas), .06); this.freio = zm(val(C.freio), .06); for (const [k] of PASSOS.slice(4)) if (C[k]) this.tec(k, val(C[k]) > .5); if (!v) { this.pj[1] = this.freio - this.gas; } if (this.pj[0] || this.gas || this.freio) In.pad = 1; this.menus(ax, bt, dt, 1); return;
    }
    const x = zm(ax(0)), y = zm(ax(1)), cx = zm(ax(2)), cy = zm(ax(3)); if (x || y || cx || cy || an(6) > .1 || an(7) > .1) In.pad = 1; if (this.menus(ax, bt, dt)) { this.pj = [0, 0]; this.gas = this.freio = 0; return; } if (m) return;
    this.pj = v ? [Math.sign(x) * Math.abs(x) ** 1.35, y] : [x, y]; In.mx += cx * Math.abs(cx) * dt * 950; In.my += cy * Math.abs(cy) * dt * 850; const dan = !$('danca').hidden; if (dan) { ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].forEach((c, i) => this.tec(c, bt(12 + i))); return; }
    this.gas = v ? an(7) : 0; this.freio = v ? an(6) : 0; this.tec('Space', bt(0)); this.tec('KeyE', bt(2)); this.tec('KeyF', bt(3)); this.tec('Escape', bt(9)); this.tec('KeyM', bt(8)); this.tec('KeyV', bt(12)); const mt = !v; this.tec('ShiftLeft', mt && (bt(1) || bt(10))); this.tec('KeyH', !mt && bt(1)); this.tec('KeyQ', mt && (bt(4) || bt(5))); this.tec('KeyR', !mt && bt(4)); this.tec('mouse0', mt && an(7) > .4); this.tec('mouse2', mt ? an(6) > .4 : bt(11)); this.tec('KeyG', !mt && bt(5)); this.tec('KeyZ', !mt && bt(14)); this.tec('KeyX', !mt && bt(15)); this.tec('KeyC', !mt && bt(13));
  },
  menus(ax, bt, dt, vol) { // menus, mapa e título também pelo controle
    const tit = !$('titulo').hidden && $('menuBox').hidden, men = !$('menuBox').hidden, map = !$('mapa').hidden, cr = !$('cred').hidden; if (!tit && !men && !map && !cr) { if (this.nav) { this.nav = 0; this.pres = 1; } if (this.pres) { if (bt(0) || bt(1) || bt(9)) return 1; this.pres = 0; } return 0; } if (!this.nav) { this.soltar(); this.nav = 1; this.u = { a: 1, b: 1, d: 0 }; }
    const a = bt(0), b = bt(1) || !vol && bt(9), dy = bt(12) || ax(1) < -.6 ? -1 : bt(13) || ax(1) > .6 ? 1 : 0, U = this.u; if (map) { Mp.x += (Math.abs(ax(0)) > .2 ? ax(0) : 0) * dt * 700 / Mp.s; Mp.z += (Math.abs(ax(1)) > .2 ? ax(1) : 0) * dt * 700 / Mp.s; if (bt(5)) Mp.s = Math.min(3, Mp.s * (1 + dt * 1.8)); if (bt(4)) Mp.s = Math.max(.012, Mp.s / (1 + dt * 1.8)); if (Math.abs(ax(0)) > .2 || Math.abs(ax(1)) > .2 || bt(4) || bt(5)) desenharMapa(); }
    else if (tit || men) { const L = [...document.querySelectorAll((men ? '#menuL' : '#titulo') + ' button:not(:disabled)')].filter(q => !q.hidden); let i = L.indexOf(document.activeElement); this.tn = (this.tn || 0) - dt; if (dy && (dy !== U.d || this.tn < 0)) { this.tn = dy !== U.d ? .38 : .11; i = i < 0 ? 0 : (i + dy + L.length) % L.length; if (L[i]) { L[i].focus(); L[i].scrollIntoView({ block: 'nearest' }); } In.pad = 1; } if (a && !U.a) { In.pad = 1; (L[i < 0 ? 0 : i] || { click() { } }).click(); } }
    if (b && !U.b && !tit) UI.fechar(); else if (cr && a && !U.a) UI.fechar(); U.a = a; U.b = b; U.d = dy; return 1;
  },
  tremer(f, ms = 160) { try { const a = In.pad && this.pad && this.pad.vibrationActuator; if (a) a.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(f, 0, 1), weakMagnitude: clamp(f * .7, 0, 1) }).catch(() => { }); } catch (e) { } },

  /* ---------- assistente para volante, joystick ou controle fora do padrão ---------- */
  ensinar() { const g = this.pad; if (!g || !this.gp) { UI.aviso('Conecte o controle e aperte qualquer botão nele'); return; } this.assis = { i: 0, m: {}, r: [...g.axes], usa: {}, t: 0, solta: 1 }; this.telaAssis(); },
  telaAssis() { const A = this.assis; UI.menu('Configurar controle', [['Pular este passo', '', () => { A.i++; A.solta = 1; this.fimAssis(); }], ['[[i:voltar]] Cancelar', '', () => { this.assis = null; menuDirecao(); }]], `Passo ${A.i + 1} de ${PASSOS.length}: ${PASSOS[A.i][1]}`); },
  fimAssis() { const A = this.assis; if (A.i < PASSOS.length) return this.telaAssis(); if (A.m['dir-'] && A.m['dir+']) { this.o.mapa[this.pad.id] = A.m; this.gravar(); UI.aviso('Controle configurado'); } else UI.aviso('Faltou ensinar a direção. Nada foi mudado.'); this.assis = null; menuDirecao(); },
  assistente(g) { // guarda o eixo ou botão que mais mexeu desde o repouso
    const A = this.assis, t = performance.now(); if (A.solta) { const quieto = !g.buttons.some(b => b.pressed) && g.axes.every((a, i) => Math.abs(a - A.r[i]) < .3 || A.usa[i] === undefined && Math.abs(a - A.r[i]) < .45); if (!quieto) { A.t = t; return; } if (t - A.t < 250) return; A.solta = 0; A.r0 = g.axes.map(a => a); return; }
    let q = null; g.buttons.forEach((b, i) => { if (b.pressed || b.value > .6) q = ['b', i]; }); if (!q) { let m = .55, k = -1; g.axes.forEach((a, i) => { const d = Math.abs(a - A.r0[i]); if (d > m) { m = d; k = i; } }); if (k >= 0) { A.pico = Math.abs(g.axes[k] - A.r0[k]) > Math.abs((A.pico || [0, A.r0[k]])[1] - A.r0[k]) + .02 ? [k, g.axes[k], t] : A.pico; if (A.pico && t - A.pico[2] > 450) q = ['a', k, A.r0[k], A.pico[1]]; } else A.pico = null; } if (!q) return; if (q[0] === 'a') A.usa[q[1]] = 1; A.m[PASSOS[A.i][0]] = q; A.i++; A.pico = null; A.solta = 1; A.t = t; Som.fx('clique'); this.fimAssis();
  }
};
const PADN = { E: 'X', F: 'Y', T: 'Start', Q: 'LB', R: 'LB', W: 'RT', S: 'LT', AD: 'Alavanca', SOBE: 'Alavanca ↓', DESCE: 'Alavanca ↑', AT: 'RT', MI: 'LT' };
function menuDirecao() {
  const P = Pilotar, prox = (O, a) => { const k = Object.keys(O); return k[(k.indexOf(a) + 1) % k.length]; }, muda = f => () => { f(); P.gravar(); P.vol = P.flick = P.ang = 0; menuDirecao(); }, cel = In.toque || matchMedia('(pointer:coarse)').matches, id = P.gp && P.pad ? P.pad.id.replace(/\(.*/, '').trim().slice(0, 34) || 'conectado' : 'aperte um botão nele para detectar';
  UI.menu('Direção', [...(cel ? Object.entries(MODOS_CEL).map(([k, n]) => [`[[i:${{ analogico: 'controle', setas: 'setaD', flick: 'mao', volante: 'volante', sensor: 'inclinar' }[k]}]] ${n}`, P.o.cel === k ? '✔ em uso' : '', muda(() => { P.o.cel = k; if (k === 'sensor') P.sensor(); })]) : Object.entries(MODOS_PC).map(([k, n]) => [`[[i:${k === 'mouse' ? 'volante' : 'teclado'}]] ${n}`, P.o.pc === k ? '✔ em uso' : '', muda(() => { P.o.pc = k; })])), ...(P.o.cel === 'sensor' && cel ? [['[[i:inclinar]] Usar a posição de agora como reta', '', () => P.calibrar()]] : []), ['[[i:sens]] Sensibilidade da direção', P.o.sens.toFixed(2).replace('.', ','), muda(() => { P.o.sens = P.o.sens >= 2 ? .5 : P.o.sens + .25; })], ['[[i:setaD]] Setas automáticas pela rota', P.o.setaRota ? 'Ligadas' : 'Desligadas', muda(() => { P.o.setaRota = P.o.setaRota ? 0 : 1; })], ['[[i:controle]] Controle, volante ou joystick', id, () => P.ensinar()], ...(P.gp && P.pad && P.o.mapa[P.pad.id] ? [['[[i:desistir]] Esquecer a configuração deste controle', '', muda(() => { delete P.o.mapa[P.pad.id]; })]] : []), ['[[i:voltar]] Voltar', '', opcoes]], cel ? 'Escolha como dirigir carros e motos na tela' : 'O controle funciona junto com o teclado. Toque na linha dele para configurar volante ou joystick.');
}
Pilotar.ler(); addEventListener('gamepadconnected', () => { }); for (const t of ['keydown', 'mousedown']) addEventListener(t, () => { In.pad = 0; }, true);

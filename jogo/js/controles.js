// Controles de toque: botões só com ícones, que mudam conforme o que o herói está fazendo.
'use strict';
const ICARMA = { punho: 'soco', peixeira: 'faca', baladeira: 'baladeira', pistola: 'pistola', escopeta: 'escopeta', rifle: 'rifle' };
const ICVEIC = { esportivo: 'esportivo', picape: 'picape', topique: 'van', ambulancia: 'ambulancia', onibus: 'onibus', bau: 'caminhao', pipa: 'caminhao', boiadeiro: 'caminhao', arara: 'caminhao', paredao: 'picape', moto: 'moto', trilha: 'moto', scooter: 'moto', suv: 'picape', picapinha: 'picape', furgao: 'van', kombi: 'van', micro: 'onibus', rodoviario: 'onibus', cacamba: 'caminhao', lixo: 'caminhao', trator: 'trator', aviao: 'aviao', cavalo: 'cavalo', jegue: 'jegue' };
const icVeic = t => ICVEIC[t] || 'carro';
const ICLOJA = { armas: 'pistola', comida: 'comida', farmacia: 'farmacia', saude: 'saude', hospital: 'saude', roupa: 'roupa', barbearia: 'tesoura', oficina: 'oficina', posto: 'posto', igreja: 'igreja', capela: 'igreja', hotel: 'cama', casa: 'casa', sitio: 'casa', delegacia: 'delegacia', prf: 'delegacia', trabalho: 'trabalho' };
/* Nos textos, [[E]] vira a tecla no computador e o ícone do botão no celular; [[i:nome]] é sempre ícone. */
const DICAS = { E: ['E', 'mao'], F: ['F', 'porta'], T: ['T', 'celular'], Q: ['Q', 'troca'], R: ['R', 'radio'], W: ['W', 'gas'], S: ['S', 're'], AD: ['A / D', 'volante'], SOBE: ['S ou ↓', 'baixo'], DESCE: ['↑', 'cima'], AT: ['Clique', 'soco'], MI: ['Botão direito', 'mira'] };
const fmt = t => esc(t === undefined || t === null ? '' : t).replace(/\[\[(i:)?(\w+)\]\]/g, (_, i, k) => i ? ic(k) : !DICAS[k] ? k : In.pad ? `<kbd>${PADN[k] || DICAS[k][0]}</kbd>` : In.toque ? ic(DICAS[k][1]) : `<kbd>${DICAS[k][0]}</kbd>`);
const htmlSe = (id, h) => { const e = $(id); if (e._v !== h) { e._v = h; e.innerHTML = h; } };

const Toque = {
  modo: '', mirando: 0, correndo: 0, empurra: 0,
  ic(id, n) { const e = $(id); if (e._ic !== n) { const troca = e._ic; e._ic = n; e.querySelector('.ic').outerHTML = ic(n); if (troca) { e.classList.remove('muda'); void e.offsetWidth; e.classList.add('muda'); } } },
  soltar() { In.bot = {}; this.mirando = this.correndo = this.empurra = 0; for (const b of document.querySelectorAll('#toque .on:not(#joy)')) b.classList.remove('on'); },
  vibra(n) { try { if (navigator.vibrate) navigator.vibrate(n); } catch (e) { } },
  quadro(a, carro, bicho) {
    const v = J.v, fogo = ARMAS[J.arma].al > 5, tipo = !v ? 'pe' : v.d.aviao ? 'aviao' : v.d.bicho ? 'bicho' : 'carro';
    const m = J.cena || J.estado !== 'jogo' ? 'cena' : tipo; if (m !== this.modo) { this.modo = m; this.soltar(); document.body.dataset.modo = m; Pilotar.vol = Pilotar.flick = Pilotar.ang = 0; Pilotar.dedo = null; this.ic('joyB', v && !v.d.bicho && !v.d.aviao ? 'volante' : v && v.d.aviao ? 'aviao' : v ? 'cavalo' : 'pessoinha'); }
    if (document.body.dataset.dir !== Pilotar.o.cel) document.body.dataset.dir = Pilotar.o.cel; if (this.mirando && !fogo) this.mirando = 0; In.bot.mirar = this.mirando; In.bot.correr = this.correndo || this.empurra;
    $('tMirar').classList.toggle('on', !!this.mirando); $('tMirar').hidden = !fogo; $('tCorrer').classList.toggle('on', !!In.bot.correr); $('tFogo').classList.toggle('fogo', fogo); $('tFogo').hidden = !!v && !fogo;
    this.ic('tFogo', ICARMA[J.arma]); this.ic('tArma', ICARMA[J.arma]); txtSe('tMun', fogo ? J.armas[J.arma] | 0 : ''); $('tArma').hidden = Object.keys(J.armas).filter(k => k !== 'punho' && J.armas[k] > 0).length < 1;
    $('tCorrer').style.setProperty('--f', clamp(J.folego, 0, 100) * 3.6 + 'deg');
    if (v) { this.ic('tGas', v.d.aviao ? 'decolar' : v.d.bicho ? 'galope' : 'gas'); this.ic('tFreio', v.vel > 1.5 && !v.d.bicho && !v.d.aviao ? 'freio' : 're'); }
    const no = v ? (v.d.aviao && v.ar ? 'paraquedas' : 'sairCarro') : carro ? icVeic(carro.t) : bicho ? icVeic(bicho.t) : ''; $('tCarro').hidden = !no; if (no) { this.ic('tCarro', no); $('tCarro').setAttribute('aria-label', v ? 'Sair' : 'Entrar ou montar'); $('tCarro').classList.toggle('fraco', !!v && !(v.d.aviao && v.ar) && Math.abs(v.vel) > 7); }
    const boi = M.ativa && M.ativa.id === 'p8' && v; $('tAcao').hidden = !a && !boi; if (a) { this.ic('tAcao', a.i); txtSe('tNome', a.n); } else if (boi) { this.ic('tAcao', 'mao'); txtSe('tNome', ''); }
    $('tPula').hidden = $('fala').hidden;
  },
  botao(el) {
    const k = el.dataset.b, camera = k === 'atirar' || el.id === 'tMirar'; let id = null, u;
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch (x) { } u = Tela.xy(e); this.vibra(k === 'atirar' ? 14 : 8);
      if (el.id === 'tMirar') { this.mirando = this.mirando ? 0 : 1; return; } if (el.id === 'tCorrer') { this.correndo = this.correndo ? 0 : 1; return; }
      el.classList.add('on'); if (k) { In.bot[k] = 1; In.bhit[k] = 1; }
    });
    if (camera) el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const n = Tela.xy(e); In.mx += (n[0] - u[0]) * 2.6; In.my += (n[1] - u[1]) * 2.2; u = n; }); // arrastar o dedo no botão também mira
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId !== id) return; id = null; if (k) In.bot[k] = 0; if (el.id !== 'tMirar' && el.id !== 'tCorrer') el.classList.remove('on'); });
  }
};
ICONES.pessoinha = 'M12 7a5 5 0 1 1 0 10a5 5 0 0 1 0-10Z';

function ligarToque() {
  if (In.toque) return; In.toque = true; document.body.classList.add('toque'); Tela.medir(); dispatchEvent(new Event('resize')); if (J.p) UI.arma();
  const j = $('joy'), b = $('joyB'), zona = $('zJoy'); let id = null, ox, oy;
  zona.addEventListener('pointerdown', e => { if (Pilotar.zona('down', e)) return; if (id !== null) return; id = e.pointerId; [ox, oy] = Tela.xy(e); zona.setPointerCapture(id); j.style.left = ox + 'px'; j.style.top = oy + 'px'; j.classList.add('on'); });
  zona.addEventListener('pointermove', e => { if (Pilotar.zona('move', e)) return; if (e.pointerId !== id) return; const n = Tela.xy(e); let dx = (n[0] - ox) / 52, dy = (n[1] - oy) / 52; const l = hyp(dx, dy); if (l > 1) { dx /= l; dy /= l; } Toque.empurra = !J.v && l > 1.5 ? 1 : 0; j.classList.toggle('max', !!Toque.empurra); if (J.v && !J.v.d.aviao) dy = 0; In.jx = Math.abs(dx) < .12 ? 0 : dx; In.jy = Math.abs(dy) < .12 ? 0 : dy; b.style.transform = J.v && !J.v.d.bicho ? `translate(${dx * 40}px,${dy * 40}px) rotate(${dx * 80}deg)` : `translate(${dx * 40}px,${dy * 40}px)`; });
  const solta = e => { if (Pilotar.zona('up', e)) return; if (e.pointerId !== id) return; id = null; In.jx = In.jy = 0; Toque.empurra = Toque.correndo = 0; j.classList.remove('on', 'max'); j.style.left = j.style.top = ''; b.style.transform = ''; }; for (const t of ['pointerup', 'pointercancel']) zona.addEventListener(t, solta);
  const c = $('zCam'), P = new Map(); c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, Tela.xy(e)); In.bhit.toque = 1; }); c.addEventListener('pointermove', e => { const a = P.get(e.pointerId); if (!a) return; const n = Tela.xy(e); In.mx += (n[0] - a[0]) * 2.6; In.my += (n[1] - a[1]) * 2.2; P.set(e.pointerId, n); }); for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, e => P.delete(e.pointerId));
  for (const e of document.querySelectorAll('#toque button')) Toque.botao(e);
  const cl = (n, f) => $(n).addEventListener('click', () => { if (!J.pausa) f(); });
  cl('tCarro', entrarSair); cl('tAcao', () => { if (UI.acao && !J.cena) UI.acao.f(); }); cl('tCel', celular); cl('tArma', () => trocarArma(1)); cl('tRad', trocaRadio); cl('tMapa', () => { if (J.estado === 'jogo' && !J.cena) abrirMapa(); }); cl('tCam', trocaCamera); cl('tSetaE', () => Seta.tecla(1)); cl('tSetaD', () => Seta.tecla(-1)); cl('tPisca', () => Seta.tecla(2));
}
function trocaCamera() { J.zoom = (J.zoom || 1) > 1.4 ? .75 : (J.zoom || 1) + .35; Som.fx('clique'); }

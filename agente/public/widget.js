(() => {
  const base = new URL(document.currentScript.src).origin;
  const guardar = (k, v) => { try { v === undefined ? 0 : localStorage.setItem(k, v); return localStorage.getItem(k); } catch { return null; } };
  let sessao = guardar('drizzie-atendimento');
  let ultima = 0;
  let relogio = null;
  let esperando = false;
  let restaurar = Boolean(sessao);

  const casa = document.createElement('div');
  const raiz = casa.attachShadow({ mode: 'open' });
  raiz.innerHTML = `
<style>
  :host{all:initial}
  *{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  [hidden]{display:none!important}
  .abrir{position:fixed;right:20px;bottom:20px;z-index:2147483000;display:flex;align-items:center;gap:10px;min-height:52px;padding:0 20px;border:0;border-radius:26px;background:#6B21A8;color:#fff;font-size:16px;font-weight:600;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45)}
  .abrir:hover{background:#7c2cc0}
  .painel{position:fixed;right:20px;bottom:20px;z-index:2147483000;display:flex;flex-direction:column;width:380px;height:min(600px,calc(100dvh - 40px));background:#121017;color:#ece8f2;border:1px solid #352d42;border-radius:16px;overflow:hidden;box-shadow:0 16px 48px rgba(0,0,0,.55)}
  header{display:flex;align-items:center;gap:12px;padding:14px 8px 14px 18px;background:#1b1624;border-bottom:1px solid #352d42}
  h2{margin:0;font-size:16px;line-height:1.3;color:#fff}
  header p{margin:2px 0 0;font-size:13px;color:#b3a8c2}
  .fechar{margin-left:auto;width:44px;height:44px;border:0;border-radius:8px;background:none;color:#ece8f2;font-size:24px;line-height:1;cursor:pointer}
  .fechar:hover{background:#2a2336}
  .lista{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px;display:flex;flex-direction:column;gap:10px}
  .m{max-width:86%;padding:10px 14px;border-radius:14px;font-size:15px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;background:#241e2f;align-self:flex-start}
  .m.cliente{align-self:flex-end;background:#6B21A8;color:#fff}
  .m.equipe{background:#173a31}
  .m.erro{background:#4a1d24}
  .m a{color:#d3b5ff}
  .sugestoes{display:flex;flex-wrap:wrap;gap:8px}
  .sugestoes button{min-height:44px;padding:8px 14px;border:1px solid #54446b;border-radius:22px;background:none;color:#ece8f2;font-size:14px;cursor:pointer}
  .sugestoes button:hover{background:#241e2f}
  .digitando{align-self:flex-start;font-size:14px;color:#b3a8c2}
  form{display:flex;gap:8px;padding:12px;border-top:1px solid #352d42;background:#1b1624}
  textarea{flex:1;min-width:0;height:48px;resize:none;padding:12px;border:1px solid #54446b;border-radius:10px;background:#121017;color:#fff;font-size:16px;line-height:1.4}
  textarea::placeholder{color:#a196b0}
  form button{min-height:48px;padding:0 16px;border:0;border-radius:10px;background:#6B21A8;color:#fff;font-size:15px;font-weight:600;cursor:pointer}
  form button:hover{background:#7c2cc0}
  .rodape{padding:0 12px 10px;background:#1b1624;font-size:12px;color:#b3a8c2}
  .rodape a{color:#d3b5ff}
  :focus-visible{outline:3px solid #d3b5ff;outline-offset:2px}
  @media (max-width:480px){.painel{inset:0;width:100%;height:100dvh;border:0;border-radius:0}}
</style>
<button class="abrir" type="button" aria-expanded="false">Precisa de ajuda?</button>
<section class="painel" role="dialog" aria-label="Atendimento Drizzie City" hidden>
  <header><div><h2>Atendimento Drizzie City</h2><p>Assistente automático, 24 horas</p></div><button class="fechar" type="button" aria-label="Fechar atendimento">×</button></header>
  <div class="lista" role="log" aria-live="polite">
    <div class="sugestoes"><button type="button">Como entro na cidade?</button><button type="button">O servidor está no ar?</button><button type="button">Minha compra não chegou</button><button type="button">Atendente</button></div>
  </div>
  <form><textarea maxlength="2000" rows="1" aria-label="Sua mensagem" placeholder="Escreva sua dúvida"></textarea><button type="submit">Enviar</button></form>
  <div class="rodape">Nunca envie sua senha. <a target="_blank" rel="noopener">Privacidade</a></div>
</section>`;
  const $ = (s) => raiz.querySelector(s);
  const [abrir, painel, lista, form, campo, sugestoes] = ['.abrir', '.painel', '.lista', 'form', 'textarea', '.sugestoes'].map($);
  $('.rodape a').href = `${base}/privacidade`;

  const digitando = document.createElement('div');
  digitando.className = 'digitando';
  digitando.textContent = 'Escrevendo…';

  function mostrar(autor, texto) {
    const el = document.createElement('div');
    el.className = `m ${autor}`;
    // Texto sempre como texto; apenas endereços https viram link.
    texto.split(/(https:\/\/[^\s<>"]+[^\s<>".,;:!?)])/).forEach((parte, i) => {
      if (i % 2) {
        const a = document.createElement('a');
        a.href = parte; a.textContent = parte; a.target = '_blank'; a.rel = 'noopener noreferrer';
        el.append(a);
      } else el.append(parte);
    });
    digitando.remove();
    lista.append(el);
    if (esperando) lista.append(digitando);
    lista.scrollTop = lista.scrollHeight;
  }

  let busca = null;
  const buscar = () => (busca ||= lerNovas().finally(() => { busca = null; }));
  async function lerNovas() {
    if (!sessao) return;
    try {
      const r = await fetch(`${base}/api/chat?depois=${ultima}${restaurar ? '&tudo=1' : ''}`, { headers: { 'x-sessao': sessao } });
      if (!r.ok) return;
      const { mensagens } = await r.json();
      restaurar = false;
      for (const m of mensagens) {
        if (m.id <= ultima) continue;
        ultima = m.id;
        esperando = false;
        sugestoes.hidden = true;
        mostrar(m.autor, m.texto);
      }
    } catch { /* sem conexão: tenta na próxima volta */ }
  }
  function ligarBusca(ligado) {
    clearInterval(relogio);
    if (ligado) { buscar(); relogio = setInterval(buscar, 2500); }
  }

  let enviando = false;
  async function enviar(texto) {
    if (!texto || enviando) return;
    enviando = true;
    if (restaurar) await buscar();
    campo.value = '';
    sugestoes.hidden = true;
    esperando = true;
    mostrar('cliente', texto);
    try {
      const r = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-sessao': sessao || '' }, body: JSON.stringify({ texto }) });
      const dados = await r.json();
      if (!r.ok) throw new Error(dados.erro || dados.message);
      sessao = dados.sessao;
      guardar('drizzie-atendimento', sessao);
    } catch (e) {
      esperando = false;
      mostrar('erro', e instanceof TypeError || !e.message ? 'Mensagem não enviada. Verifique sua conexão e tente de novo.' : e.message);
      campo.value = texto;
    }
    enviando = false;
  }

  function alternar(aberto) {
    painel.hidden = !aberto;
    abrir.hidden = aberto;
    abrir.setAttribute('aria-expanded', String(aberto));
    ligarBusca(aberto);
    (aberto ? campo : abrir).focus();
  }
  abrir.onclick = () => alternar(true);
  $('.fechar').onclick = () => alternar(false);
  painel.onkeydown = (e) => { if (e.key === 'Escape') alternar(false); };
  sugestoes.onclick = (e) => { if (e.target.tagName === 'BUTTON') enviar(e.target.textContent); };
  form.onsubmit = (e) => { e.preventDefault(); enviar(campo.value.trim()); };
  campo.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
  document.addEventListener('visibilitychange', () => { if (!painel.hidden) ligarBusca(!document.hidden); });
  document.body.append(casa);
})();

/* Nexo Solutions — assistente virtual (respostas automáticas, roda no navegador) */
(() => {
  "use strict";
  const CFG = window.NEXO_CONFIG, M = CFG.methods;
  const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const pct = v => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const feeTxt = m => [m.percent ? pct(m.percent) : "", m.fixed ? brl(m.fixed) : ""].filter(Boolean).join(" + ");

  document.body.insertAdjacentHTML("beforeend", `
    <button class="ai-fab" id="aiFab" aria-label="Abrir assistente"><span class="ai-fab-ico">✦</span><span class="ai-fab-txt">Dúvidas? Pergunte</span></button>
    <section class="ai" id="ai" aria-label="Assistente Nexo" hidden>
      <header class="ai-head">
        <div class="ai-av">N</div>
        <div><b>Assistente Nexo</b><small><i class="ai-on"></i> Online · respostas automáticas</small></div>
        <button class="ai-x" id="aiClose" aria-label="Fechar">✕</button>
      </header>
      <div class="ai-body" id="aiBody"></div>
      <div class="ai-quick" id="aiQuick"></div>
      <form class="ai-form" id="aiForm"><input id="aiInput" placeholder="Ex.: quanto pago de taxa em R$ 500 no crédito 3x?" autocomplete="off"><button aria-label="Enviar">↑</button></form>
    </section>`);

  const $ = s => document.querySelector(s);
  const body = $("#aiBody"), box = $("#ai");
  let greeted = false;

  const QUICK = ["Quais são as taxas?", "Quando recebo?", "Taxa de R$ 1.000 no Pix", "Como funciona o cripto?", "Criar conta"];

  function add(who, html) {
    const el = document.createElement("div");
    el.className = "ai-msg " + who; el.innerHTML = html;
    body.appendChild(el); body.scrollTop = body.scrollHeight;
    return el;
  }
  function bot(html, chips) {
    const typing = add("bot typing", "<i></i><i></i><i></i>");
    setTimeout(() => {
      typing.remove(); add("bot", html);
      setQuick(chips || QUICK);
    }, 550 + Math.min(900, html.length * 4));
  }
  function setQuick(list) { $("#aiQuick").innerHTML = list.map(q => `<button type="button">${esc(q)}</button>`).join(""); }

  function parseValue(t) {
    const m = t.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*(mil|k)?/i);
    if (!m) return 0;
    let v = parseFloat(m[1].replace(/\./g, "").replace(",", "."));
    if (m[2]) v *= 1000;
    return v;
  }
  function methodOf(t) {
    if (/pix/.test(t)) return "pix";
    if (/debit/.test(t)) return "debito";
    if (/credit|cartao|parcel|\d+\s*x\b/.test(t)) return "credito";
    if (/boleto/.test(t)) return "boleto";
    if (/cripto|crypto|bitcoin|btc|eth|usdt|sol\b/.test(t)) return "cripto";
    return null;
  }

  function answer(raw) {
    const t = norm(raw);
    const v = parseValue(t), k = methodOf(t), instM = t.match(/(\d{1,2})\s*x\b/), inst = instM ? Math.min(12, Math.max(1, +instM[1])) : 1;

    // cálculo de taxa com valor
    if (v > 0 && (k || /taxa|pago|custa|recebo|cobr|simul|liquid/.test(t))) {
      const calc = window.NexoCalc;
      if (k && calc) {
        const r = calc(k, v, k === "credito" ? inst : 1);
        return [`Em uma venda de <b>${brl(v)}</b> no <b>${M[k].name}${k === "credito" && inst > 1 ? " em " + inst + "x" : ""}</b>:<br>
          • Taxa Nexo: <b>${brl(r.fee)}</b> (${pct(r.eff)})<br>• Você recebe: <b>${brl(r.net)}</b><br>• Liberação: <b>${M[k].settle}</b> (${M[k].settleText.toLowerCase()})`,
          ["Comparar todos os métodos de " + brl(v), "Abrir o simulador", "Criar conta"]];
      }
      if (calc) {
        const rows = Object.keys(M).map(x => ({ x, r: calc(x, v) })).sort((a, b) => b.r.net - a.r.net);
        return [`Para <b>${brl(v)}</b>, você recebe:<br>` + rows.map(o => `• ${M[o.x].short}: <b>${brl(o.r.net)}</b> <small>(taxa ${brl(o.r.fee)})</small>`).join("<br>") +
          `<br><br>Melhor opção: <b>${M[rows[0].x].short}</b>.`, ["Abrir o simulador", "Quando recebo?"]];
      }
    }
    if (/compar/.test(t)) return answer("taxa " + (v || 1000));
    if (/simulador|simular/.test(t)) {
      setTimeout(() => { if (window.NexoSim && k) window.NexoSim.set(k, v || null); document.querySelector("#simulador").scrollIntoView({ behavior: "smooth" }); }, 400);
      return ["Abrindo o simulador para você 👇", null];
    }
    if (/^(oi|ola|bom dia|boa tarde|boa noite|e ai|hey|opa)\b/.test(t)) return ["Olá! 👋 Posso explicar taxas, prazos, parcelamento, cripto, saques e cadastro. Também calculo a taxa de qualquer valor — é só perguntar.", null];
    if (/obrigad|valeu|show|top/.test(t)) return ["Por nada! Se precisar, é só chamar. 😉", null];
    if (/prazo|quando recebo|cai na conta|recebimento|liberac|d\+/.test(t))
      return ["Prazos de recebimento:<br>" + Object.values(M).map(m => `• ${m.short}: <b>${m.settle}</b> — ${m.settleText.toLowerCase()}`).join("<br>") + `<br><br>No crédito você pode <b>antecipar</b> por ${pct(CFG.anticipationPerMonth)} ao mês.`, ["Como funciona a antecipação?", "Quais são as taxas?"]];
    if (/antecip/.test(t))
      return [`A antecipação libera o dinheiro do crédito em <b>D+1</b> em vez de D+30. Custa <b>${pct(CFG.anticipationPerMonth)} ao mês</b> sobre o valor líquido, proporcional ao prazo de cada parcela. Você pode antecipar tudo ou só uma parte pelo painel.`, ["Taxa de R$ 1.000 no crédito 6x", "Quando recebo?"]];
    if (/parcel|juros|sem juros/.test(t))
      return [`Parcele em até <b>${CFG.maxInstallments}x</b>. Cada parcela adicional custa <b>+${pct(CFG.installmentPerMonth)}</b>. Você escolhe no painel se absorve esse custo (parcelado sem juros) ou repassa ao comprador.`, ["Taxa de R$ 1.200 no crédito 12x", "Quais são as taxas?"]];
    if (/taxa|preco|quanto custa|tarifa|plano|mensalidade/.test(t))
      return ["Sem mensalidade nem adesão. Você paga só por venda aprovada:<br>" + Object.values(M).map(m => `• ${m.short}: <b>${feeTxt(m)}</b>`).join("<br>") + `<br>• Parcela adicional: <b>+${pct(CFG.installmentPerMonth)}</b>`, ["Taxa de R$ 1.000 no Pix", "Quando recebo?"]];
    if (/cripto|crypto|bitcoin|btc|eth|usdt|solana/.test(t))
      return [`Aceitamos <b>${CFG.crypto.map(c => c.id).join(", ")}</b>. A cotação fica travada por 10 minutos no checkout e você pode receber em cripto ou converter automaticamente para reais. Taxa: <b>${feeTxt(M.cripto)}</b>, liberação ${M.cripto.settle}.`, ["Taxa de R$ 2.000 em cripto", "Quais são as taxas?"]];
    if (/boleto/.test(t)) return [`Boleto: <b>${feeTxt(M.boleto)}</b> por boleto <b>pago</b> (não pago não é cobrado). Vence em 3 dias úteis e o valor é liberado ${M.boleto.settleText.toLowerCase()}.`, null];
    if (/pix/.test(t)) return [`Pix: <b>${feeTxt(M.pix)}</b>, aprovação instantânea 24/7 e dinheiro na hora (${M.pix.settle}). QR Code dinâmico e copia e cola incluídos.`, ["Taxa de R$ 1.000 no Pix", "Criar conta"]];
    if (/saque|sacar|transfer/.test(t)) return ["Saques via Pix para conta de mesma titularidade são <b>grátis</b> e caem em segundos. Você saca pelo painel a qualquer hora, inclusive fins de semana.", null];
    if (/chargeback|contest|estorno|fraude/.test(t)) return ["Nosso antifraude analisa cada venda em milissegundos. Em caso de contestação (chargeback) você é avisado e envia a defesa pelo painel. Estornos para o comprador também são feitos pelo painel.", null];
    if (/seguran|pci|confi|segur/.test(t)) return ["Os dados de cartão são tokenizados e trafegam com criptografia TLS 1.3, seguindo o padrão PCI DSS. Você nunca precisa armazenar o cartão do cliente.", null];
    if (/api|integra|webhook|plugin|desenvolv|sdk/.test(t)) return ["Temos API REST, webhooks e chaves de teste no painel (menu <b>API & Webhooks</b>). Também dá para usar links de pagamento ou o botão de pagamento — sem programar.", ["Criar botão de pagamento", "Criar conta"]];
    if (/botao|widget|embed|site/.test(t)) { setTimeout(() => document.querySelector("#botao").scrollIntoView({ behavior: "smooth" }), 400); return ["Use o construtor de botão logo aqui na página 👇 Personalize e copie o código.", null]; }
    if (/conta|cadastr|abrir|comecar|criar/.test(t)) return [`O cadastro é grátis e leva poucos minutos. <a href="login.html#cadastro">Criar minha conta →</a>`, null];
    if (/login|entrar|painel|acessar/.test(t)) return [`Acesse o painel em <a href="login.html">Entrar →</a>. Quer só conhecer? Use a conta de demonstração.`, null];
    if (/humano|atendente|suporte|contato|falar com/.test(t)) return ["Sou um assistente automático. Para falar com o time, use o menu <b>Contato</b> no rodapé do site.", null];
    return ["Não entendi bem 🤔. Tente perguntar sobre <b>taxas</b>, <b>prazos</b>, <b>parcelamento</b>, <b>cripto</b>, <b>saques</b> — ou um valor, como “taxa de R$ 300 no débito”.", null];
  }

  function ask(q) {
    if (!q.trim()) return;
    add("me", esc(q)); $("#aiQuick").innerHTML = "";
    const [html, chips] = answer(q);
    bot(html, chips);
  }

  function open() {
    box.hidden = false; requestAnimationFrame(() => box.classList.add("open")); $("#aiFab").classList.add("hide");
    if (!greeted) { greeted = true; bot("Oi! Sou o assistente da <b>Nexo Solutions</b>. Posso tirar dúvidas e calcular a taxa de qualquer venda. Como posso ajudar?"); }
    setTimeout(() => $("#aiInput").focus(), 300);
  }
  function close() { box.classList.remove("open"); $("#aiFab").classList.remove("hide"); setTimeout(() => box.hidden = true, 250); }
  window.NexoAssistant = { open, ask: q => { open(); setTimeout(() => ask(q), greeted ? 0 : 1500); } };

  $("#aiFab").addEventListener("click", open);
  $("#aiClose").addEventListener("click", close);
  $("#aiForm").addEventListener("submit", e => { e.preventDefault(); const i = $("#aiInput"); ask(i.value); i.value = ""; });
  $("#aiQuick").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const q = b.textContent;
    if (q === "Criar conta") { location.href = "login.html#cadastro"; return; }
    if (q === "Criar botão de pagamento") { add("me", esc(q)); close(); document.querySelector("#botao").scrollIntoView({ behavior: "smooth" }); return; }
    ask(q);
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !box.hidden) close(); });
})();

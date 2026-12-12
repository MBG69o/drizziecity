/* Nexo Solutions — paleta de comandos (Ctrl/⌘ + K) */
(() => {
  "use strict";
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const $ = s => document.querySelector(s);
  const scrollTo = sel => () => document.querySelector(sel)?.scrollIntoView({ behavior: "smooth" });
  const page = document.body.classList.contains("app-body") ? "painel" : "site";

  /* comandos de cada página */
  const cmds = [];
  if (page === "site") {
    cmds.push(
      ["Ir", "Início", "↑", () => window.scrollTo({ top: 0, behavior: "smooth" })],
      ["Ir", "Métodos de pagamento", "◇", scrollTo("#metodos")],
      ["Ir", "Tabela de taxas", "%", scrollTo("#taxas")],
      ["Ir", "Simulador de taxas", "≈", scrollTo("#simulador")],
      ["Ir", "Checkout de demonstração", "▭", scrollTo("#checkout")],
      ["Ir", "Construtor de botão de pagamento", "⬚", scrollTo("#botao")],
      ["Ir", "Perguntas frequentes", "?", scrollTo("#faq")],
      ...Object.entries(window.NEXO_CONFIG.methods).map(([k, m]) => ["Simular", "Simular venda no " + m.name, m.icon, () => { window.NexoSim?.set(k); scrollTo("#simulador")(); }]),
      ...Object.entries(window.NEXO_CONFIG.methods).map(([k, m]) => ["Checkout", "Pagar com " + m.name, m.icon, () => { document.querySelector(`#coTabs button[data-k="${k}"]`)?.click(); scrollTo("#checkout")(); }]),
      ["Ações", "Falar com o assistente", "✦", () => window.NexoAssistant?.open()],
      ["Ações", "Entrar no painel", "→", () => location.href = "login.html"],
      ["Ações", "Criar conta grátis", "+", () => location.href = "login.html#cadastro"],
      ["Ações", "Abrir painel de demonstração", "▦", () => location.href = "login.html"]
    );
  } else {
    const P = () => window.NexoPanel;
    cmds.push(
      ["Ir", "Visão geral", "▦", () => location.hash = "visao"],
      ["Ir", "Transações", "⇄", () => location.hash = "transacoes"],
      ["Ir", "Clientes", "☺", () => location.hash = "clientes"],
      ["Ir", "Antecipação de recebíveis", "⏩", () => location.hash = "antecipar"],
      ["Ir", "Saques", "↓", () => location.hash = "saques"],
      ["Ir", "Links de pagamento", "⌁", () => location.hash = "links"],
      ["Ir", "API & Webhooks", "</>", () => location.hash = "api"],
      ["Ir", "Configurações", "⚙", () => location.hash = "config"],
      ["Ações", "Sacar via Pix", "↓", () => { location.hash = "saques"; setTimeout(() => $("#wForm [name=valor]")?.focus(), 200); }],
      ["Ações", "Criar link de pagamento", "+", () => { location.hash = "links"; setTimeout(() => $("#lForm [name=desc]")?.focus(), 200); }],
      ["Ações", "Antecipar recebíveis", "⏩", () => location.hash = "antecipar"],
      ["Ações", "Exportar transações (CSV)", "⤓", () => { location.hash = "transacoes"; setTimeout(() => $("#exportCsv")?.click(), 200); }],
      ["Ações", "Mostrar / ocultar valores", "◉", () => $("#hideBal")?.click()],
      ["Ações", "Editar meta do mês", "◎", () => { location.hash = "visao"; setTimeout(() => $("#goalEdit")?.click(), 200); }],
      ["Período", "Últimos 7 dias", "7", () => $('#period button[data-d="7"]')?.click()],
      ["Período", "Últimos 30 dias", "30", () => $('#period button[data-d="30"]')?.click()],
      ["Período", "Últimos 90 dias", "90", () => $('#period button[data-d="90"]')?.click()],
      ["Conta", "Voltar ao site", "←", () => location.href = "index.html"],
      ["Conta", "Sair", "⎋", () => P()?.logout()]
    );
  }

  document.body.insertAdjacentHTML("beforeend", `
    <div class="pal" id="pal" hidden>
      <div class="pal-box" role="dialog" aria-label="Paleta de comandos">
        <div class="pal-in"><span>⌕</span><input id="palInput" placeholder="${page === "painel" ? "Buscar ações, telas, transações ou clientes…" : "O que você procura?"}" autocomplete="off"><kbd>esc</kbd></div>
        <div class="pal-list" id="palList"></div>
        <div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>↵</kbd> abrir</span><span><kbd>${isMac ? "⌘" : "Ctrl"}</kbd><kbd>K</kbd> alternar</span></div>
      </div>
    </div>`);
  const pal = $("#pal"), input = $("#palInput"), list = $("#palList");
  let items = [], sel = 0;

  const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  function score(q, text) {
    if (!q) return 1;
    const t = norm(text); if (t.includes(q)) return 100 - t.indexOf(q);
    let i = 0, s = 0; for (const c of t) { if (c === q[i]) { i++; s++; } }
    return i === q.length ? s : 0;
  }
  function render() {
    const q = norm(input.value.trim());
    items = cmds.map(([group, title, icon, run]) => ({ group, title, icon, run, s: score(q, group + " " + title) })).filter(x => x.s > 0);
    if (q && page === "painel" && window.NexoPanel) items = items.concat(window.NexoPanel.search(input.value.trim()));
    items.sort((a, b) => (q ? b.s - a.s : 0));
    sel = Math.min(sel, Math.max(0, items.length - 1));
    let last = "";
    list.innerHTML = items.slice(0, 40).map((it, i) => {
      const head = it.group !== last ? `<div class="pal-g">${it.group}</div>` : ""; last = it.group;
      return head + `<button class="pal-i ${i === sel ? "on" : ""}" data-i="${i}"><span class="pal-ic">${it.icon}</span><span class="pal-t">${it.title}</span>${it.hint ? `<small>${it.hint}</small>` : ""}</button>`;
    }).join("") || `<div class="pal-empty">Nada encontrado para “${input.value.replace(/</g, "&lt;")}”</div>`;
    list.querySelector(".pal-i.on")?.scrollIntoView({ block: "nearest" });
  }
  function open() { pal.hidden = false; input.value = ""; sel = 0; render(); requestAnimationFrame(() => { pal.classList.add("open"); input.focus(); }); }
  function close() { pal.classList.remove("open"); setTimeout(() => pal.hidden = true, 180); }
  function run(i) { const it = items[i]; if (!it) return; close(); setTimeout(it.run, 120); }

  input.addEventListener("input", () => { sel = 0; render(); });
  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % Math.max(1, items.length); render(); }
    if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel - 1 + items.length) % Math.max(1, items.length); render(); }
    if (e.key === "Enter") { e.preventDefault(); run(sel); }
  });
  list.addEventListener("click", e => { const b = e.target.closest(".pal-i"); if (b) run(+b.dataset.i); });
  list.addEventListener("pointermove", e => { const b = e.target.closest(".pal-i"); if (b && +b.dataset.i !== sel) { sel = +b.dataset.i; list.querySelectorAll(".pal-i").forEach(x => x.classList.toggle("on", x === b)); } });
  pal.addEventListener("click", e => { if (e.target === pal) close(); });
  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); pal.hidden ? open() : close(); }
    else if (e.key === "Escape" && !pal.hidden) close();
  });
  document.querySelectorAll("[data-palette]").forEach(b => b.addEventListener("click", open));
  window.NexoPalette = { open };
})();

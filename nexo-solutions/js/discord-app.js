/* Nexo Solutions — painel do bot do Discord (conectado à API real do servidor) */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = c => (Number(c || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dt = ts => ts ? new Date(ts).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
const toCents = v => { let s = String(v || "").replace(/[R$\s]/g, ""); if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(/,/g, ""); const n = Number(s); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };
let toastT;
const toast = msg => { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2800); };

let analisar = () => ({ ok: true, matches: [] });
import("./filtro.js").then(m => { analisar = m.analisar; $$("form").forEach(f => liveFilter(f)); }).catch(() => {});

/* ---------- API ---------- */
const TK = "nexo_api_token";
let token = localStorage.getItem(TK) || "";
async function api(method, path, body) {
  let r;
  try {
    r = await fetch(path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw Object.assign(new Error("Servidor indisponível."), { offline: true }); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== "/api/auth/login") { logoutLocal(); throw new Error("Sessão expirada. Entre novamente."); }
  if (!r.ok) throw Object.assign(new Error(data.message || "Erro " + r.status), data);
  return data;
}

let me = null, cfg = {}, period = 7, products = [];

/* ---------- login ---------- */
let mode = "login";
$$("#authTabs button").forEach(b => b.addEventListener("click", () => {
  mode = b.dataset.t;
  $$("#authTabs button").forEach(x => x.classList.toggle("active", x === b));
  $("#authTabs").classList.toggle("right", mode === "register");
  $$(".reg-only").forEach(x => x.hidden = mode !== "register");
  $("#authForm button[type=submit]").textContent = mode === "login" ? "Entrar" : "Criar conta";
  $("#authForm [name=password]").autocomplete = mode === "login" ? "current-password" : "new-password";
}));
$("#authForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $("[data-err]", f), btn = $("button[type=submit]", f);
  const data = Object.fromEntries(new FormData(f));
  err.textContent = ""; btn.disabled = true;
  try {
    const r = await api("POST", mode === "login" ? "/api/auth/login" : "/api/auth/register", data);
    token = r.token; localStorage.setItem(TK, token);
    f.reset(); await boot();
  } catch (x) {
    err.textContent = x.message;
    if (x.offline) $("#offline").hidden = false;
  } finally { btn.disabled = false; }
});
function logoutLocal() { token = ""; localStorage.removeItem(TK); $("#app").hidden = true; $("#authScreen").hidden = false; }
$("#logout").addEventListener("click", async () => { try { await api("POST", "/api/auth/logout"); } catch {} logoutLocal(); });

/* ---------- navegação ---------- */
const TITLES = { visao: "Faturamento", produtos: "Produtos", mensagem: "Mensagem de vendas", carteira: "Carteira e saques", servidores: "Bot e servidores", admin: "Administração" };
function show(view) {
  if (!TITLES[view] || (view === "admin" && !me?.isAdmin)) view = "visao";
  $$(".view").forEach(v => v.hidden = v.dataset.view !== view);
  $$("#sideNav a").forEach(a => a.classList.toggle("active", a.dataset.view === view));
  $("#viewTitle").textContent = TITLES[view];
  $("#period").style.visibility = view === "visao" ? "" : "hidden";
  document.body.classList.remove("side-open");
  LOAD[view]?.().catch(e => toast(e.message));
}
addEventListener("hashchange", () => show(location.hash.slice(1)));
$("#burger").addEventListener("click", () => document.body.classList.toggle("side-open"));
$("#scrim").addEventListener("click", () => document.body.classList.remove("side-open"));
$$("#period button").forEach(b => b.addEventListener("click", () => {
  period = Number(b.dataset.d);
  $$("#period button").forEach(x => x.classList.toggle("active", x === b));
  LOAD.visao();
}));

/* ---------- filtro de conteúdo ao vivo ---------- */
function liveFilter(form) {
  const out = $("[data-filter-out]", form);
  if (!out || form.dataset.lf) return;
  form.dataset.lf = 1;
  const run = () => {
    const found = [];
    $$("[data-filter]", form).forEach(inp => {
      const r = analisar(inp.value);
      inp.closest(".field").classList.toggle("bad", !r.ok);
      if (!r.ok) found.push(...r.matches.map(m => ({ ...m, campo: inp.closest(".field").querySelector("span").firstChild.textContent.trim() })));
    });
    out.classList.remove("ok");
    out.innerHTML = found.length
      ? `<b>Conteúdo bloqueado.</b> O Discord não vai aceitar estes trechos: ` + [...new Map(found.map(m => [m.trecho + m.campo, m])).values()].slice(0, 6)
          .map(m => `<mark>${esc(m.trecho)}</mark> <small class="muted">(${esc(m.motivo)} · ${esc(m.campo)})</small>`).join(", ")
      : "";
    form.querySelector("button[type=submit]").disabled = found.length > 0;
    return found.length === 0;
  };
  form.addEventListener("input", run);
  form._filter = run;
}
function showServerProblems(form, x) {
  const out = $("[data-filter-out]", form);
  if (x.problemas && out) out.innerHTML = `<b>Bloqueado pelo servidor:</b> ` + x.problemas.slice(0, 6).map(p => `<mark>${esc(p.trecho)}</mark> <small class="muted">(${esc(p.motivo)} · ${esc(p.campo)})</small>`).join(", ");
}

/* ---------- FATURAMENTO ---------- */
const LOAD = {};
LOAD.visao = async () => {
  const [s, w, o] = await Promise.all([api("GET", "/api/sales?days=" + period), api("GET", "/api/wallet"), api("GET", "/api/orders?limit=15")]);
  sideWallet(w);
  const t = s.total;
  $("#kGross").textContent = brl(t.brutoCents);
  $("#kGrossSub").textContent = `Últimos ${period} dias`;
  $("#kNet").textContent = brl(t.liquidoCents);
  $("#kFee").textContent = `Taxa ${String(cfg.taxaPixPercent ?? "").replace(".", ",")}%: ${brl(t.taxaCents)}`;
  $("#kCount").textContent = t.vendas;
  $("#kTicket").textContent = "Ticket médio " + brl(t.vendas ? Math.round(t.brutoCents / t.vendas) : 0);
  $("#kPend").textContent = brl(w.pending);
  $("#kPendSub").textContent = `Liberado ${cfg.liberacaoHoras}h após cada venda`;
  const max = Math.max(1, ...s.dias.map(d => d.brutoCents));
  const fmtD = d => d.slice(8, 10) + "/" + d.slice(5, 7);
  $("#bars").innerHTML = s.dias.map(d => `<div class="dc-bar"><i style="height:${Math.max(.6, d.brutoCents / max * 100)}%"></i><span class="tip"><b>${brl(d.brutoCents)}</b>${fmtD(d.dia)} · ${d.vendas} venda${d.vendas === 1 ? "" : "s"}</span></div>`).join("");
  const step = Math.ceil(s.dias.length / 10);
  $("#barsAxis").innerHTML = s.dias.map((d, i) => `<span>${i % step === 0 || i === s.dias.length - 1 ? fmtD(d.dia) : ""}</span>`).join("");
  const best = s.dias.reduce((a, d) => d.brutoCents > a.brutoCents ? d : a, s.dias[0]);
  $("#chartSub").textContent = best.brutoCents ? `Melhor dia: ${fmtD(best.dia)} (${brl(best.brutoCents)})` : "Nenhuma venda no período";
  const tmax = Math.max(1, ...s.top.map(x => x.brutoCents));
  $("#top").innerHTML = s.top.length ? s.top.map(x => `<div class="dc-top"><div><b>${esc(x.nome)}</b><span>${brl(x.brutoCents)}</span></div><small class="muted">${x.vendas} venda${x.vendas === 1 ? "" : "s"}</small><div class="mini-bar"><span style="width:${x.brutoCents / tmax * 100}%"></span></div></div>`).join("")
    : `<p class="empty">Sem vendas ainda.</p>`;
  const ST = { pago: ["✓", "Pago", "ok"], pendente: ["…", "Aguardando Pix", "warn"], expirado: ["–", "Expirado", "neutral"], reembolsado: ["↩", "Reembolsado", "bad"] };
  $("#orders").innerHTML = o.length ? o.map(x => { const st = ST[x.status] || ["?", x.status, "neutral"]; return `<div class="tx static"><span class="m-dot">#</span>
    <span class="tx-main"><b>${esc(x.product_name)}</b><small>${esc(x.buyer_tag || "—")} · ${dt(x.paid_at || x.created_at)} · <span class="mono">${esc(x.id)}</span>${x.delivery_failed ? " · ⚠ entrega manual" : ""}</small></span>
    <span class="st st-${st[2]}"><i>${st[0]}</i>${st[1]}</span><span class="tx-amt ${x.status === "pago" ? "" : "dim"}">${brl(x.amount_cents)}</span></div>`; }).join("")
    : `<p class="empty">Nenhum pedido ainda. Publique a vitrine no Discord com <code>/vitrine</code>.</p>`;
};
$("#reload").addEventListener("click", () => LOAD.visao().then(() => toast("Atualizado")));

/* ---------- PRODUTOS ---------- */
LOAD.produtos = async () => {
  products = await api("GET", "/api/products");
  $("#pCount").textContent = `${products.length} de 25 · ${products.filter(p => p.active).length} ativos`;
  $("#pList").innerHTML = products.length ? products.map(p => `
    <div class="dc-prod ${p.active ? "" : "off"}" data-id="${p.id}">
      <span class="thumb" ${p.image_url ? `style="background-image:url('${esc(p.image_url)}')"` : ""}>${p.image_url ? "" : esc(p.name[0]?.toUpperCase())}</span>
      <span><b>${esc(p.name)}</b><small>${brl(p.price_cents)} · ${p.delivery_mode === "estoque" ? `estoque: ${p.stock}` : "entrega por texto"}${p.active ? "" : " · inativo"}</small></span>
      <span class="acts">
        ${p.delivery_mode === "estoque" ? `<button class="btn btn-outline btn-sm" data-a="stock">Estoque</button>` : ""}
        <button class="btn btn-outline btn-sm" data-a="edit">Editar</button>
        <button class="icon-btn sm danger" data-a="del" title="Remover" aria-label="Remover">✕</button>
      </span>
    </div>`).join("") : `<p class="empty">Nenhum produto ainda. Cadastre o primeiro ao lado.</p>`;
};
$("#pList").addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const row = b.closest(".dc-prod"), p = products.find(x => x.id == row.dataset.id);
  if (b.dataset.a === "edit") return fillProduct(p);
  if (b.dataset.a === "del") {
    if (!confirm(`Remover "${p.name}"? Se já teve vendas, ele só fica inativo.`)) return;
    try { await api("DELETE", "/api/products/" + p.id); toast("Produto removido"); LOAD.produtos(); } catch (x) { toast(x.message); }
  }
  if (b.dataset.a === "stock") {
    if (row.nextElementSibling?.classList.contains("dc-stock")) return row.nextElementSibling.remove();
    const box = document.createElement("div");
    box.className = "dc-stock";
    box.innerHTML = `<small class="muted">${p.stock} itens disponíveis. Cole um item por linha (keys, logins, códigos). Cada venda entrega 1 item.</small>
      <label class="field"><textarea rows="4" placeholder="KEY-AAAA-1111&#10;KEY-BBBB-2222"></textarea></label>
      <div class="row"><button class="btn btn-outline btn-sm" data-s="clear">Esvaziar estoque</button><button class="btn btn-primary btn-sm" data-s="add">Adicionar</button></div>`;
    row.after(box);
    box.addEventListener("click", async ev => {
      const s = ev.target.closest("[data-s]"); if (!s) return;
      try {
        if (s.dataset.s === "add") { const r = await api("POST", `/api/products/${p.id}/stock`, { linhas: $("textarea", box).value }); toast(`${r.added} itens adicionados`); }
        else if (confirm("Apagar todos os itens ainda não vendidos?")) { const r = await api("DELETE", `/api/products/${p.id}/stock`); toast(`${r.removed} itens removidos`); }
        LOAD.produtos();
      } catch (x) { toast(x.message); }
    });
  }
});
function fillProduct(p) {
  const f = $("#pForm");
  f.id.value = p.id; f.name.value = p.name; f.price.value = (p.price_cents / 100).toFixed(2).replace(".", ",");
  f.description.value = p.description; f.delivery_text.value = p.delivery_text; f.image_url.value = p.image_url || "";
  f.delivery_mode.value = p.delivery_mode; f.active.checked = !!p.active;
  $("#pfTitle").textContent = "Editar produto"; $("#pfCancel").hidden = false;
  f._filter?.(); f.name.focus();
  f.scrollIntoView({ behavior: "smooth", block: "start" });
}
function resetProduct() { const f = $("#pForm"); f.reset(); f.id.value = ""; $("#pfTitle").textContent = "Novo produto"; $("#pfCancel").hidden = true; f._filter?.(); }
$("#pfCancel").addEventListener("click", resetProduct);
$("#pForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $("[data-err]", f);
  if (f._filter && !f._filter()) return;
  const body = { name: f.name.value, price: f.price.value, description: f.description.value, delivery_text: f.delivery_text.value, image_url: f.image_url.value || null, delivery_mode: f.delivery_mode.value, active: f.active.checked };
  err.textContent = "";
  try {
    await api(f.id.value ? "PUT" : "POST", "/api/products" + (f.id.value ? "/" + f.id.value : ""), body);
    toast(f.id.value ? "Produto atualizado — vitrines atualizadas" : "Produto criado");
    resetProduct(); LOAD.produtos();
  } catch (x) { err.textContent = x.message; showServerProblems(f, x); }
});

/* ---------- MENSAGEM ---------- */
const SW = ["#EDEDED", "#8C8C8C", "#3A3A3A", "#5865F2", "#57F287", "#FEE75C", "#ED4245", "#EB459E"];
$("#swatches").innerHTML = SW.map(c => `<button type="button" style="background:${c}" data-c="${c}" aria-label="${c}"></button>`).join("");
$("#swatches").addEventListener("click", e => { const c = e.target.dataset.c; if (c) { $("#mForm").color.value = c; preview(); } });
function md(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<i>$1</i>").replace(/__(.+?)__/g, "<u>$1</u>").replace(/`(.+?)`/g, "<code>$1</code>");
}
function preview() {
  const f = $("#mForm");
  const fill = s => String(s || "").replaceAll("{loja}", me?.store || "").replaceAll("{servidor}", me?.guilds?.[0]?.guild_name || "Seu servidor").replaceAll("{produtos}", String(products.filter(p => p.active).length));
  const act = products.filter(p => p.active);
  const bad = $$("[data-filter]", f).some(i => !analisar(i.value).ok);
  $("#preview").innerHTML = `<div class="dc-msg"><span class="dc-av"></span><div>
    <div class="dc-name">Nexo Solutions<span class="bot">APP</span><small>Hoje às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</small></div>
    <div class="dc-embed" style="--c:${esc(f.color.value)}">
      <h5>${md(fill(f.title.value))}</h5>
      <div class="d">${md(fill(f.description.value))}</div>
      ${act.length ? act.slice(0, 25).map(p => { const out = p.delivery_mode === "estoque" && p.stock < 1; return `<div class="f"><b>${esc(p.name)} — ${brl(p.price_cents)}${out ? " · ESGOTADO" : ""}</b><span>${esc(p.description || "")}</span>${p.delivery_mode === "estoque" && !out ? `<small>${p.stock} em estoque</small>` : ""}</div>`; }).join("") : `<div class="f"><i>Nenhum produto disponível no momento.</i></div>`}
      ${/^https:\/\//.test(f.image_url.value) ? `<img src="${esc(f.image_url.value)}" alt="" onerror="this.remove()">` : ""}
      ${f.footer.value ? `<div class="ft">${esc(fill(f.footer.value))}</div>` : ""}
    </div>
    ${act.some(p => !(p.delivery_mode === "estoque" && p.stock < 1)) ? `<div class="dc-select"><span>${esc(fill(f.button_label.value) || "Escolha um produto")}</span><span>⌄</span></div>` : ""}
    ${bad ? `<p class="warn small" style="margin-top:.6rem">⚠ Há trechos bloqueados — a mensagem não será salva.</p>` : ""}
  </div></div>`;
}
LOAD.mensagem = async () => {
  const [m, p] = await Promise.all([api("GET", "/api/message"), api("GET", "/api/products")]);
  products = p;
  const f = $("#mForm");
  for (const k of ["title", "description", "footer", "button_label", "image_url"]) f[k].value = m[k] || "";
  f.color.value = m.color || "#EDEDED";
  f._filter?.(); preview();
};
$("#mForm").addEventListener("input", preview);
$("#mForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $("[data-err]", f);
  if (f._filter && !f._filter()) return;
  err.textContent = "";
  try {
    await api("PUT", "/api/message", { title: f.title.value, description: f.description.value, footer: f.footer.value, button_label: f.button_label.value, color: f.color.value.toUpperCase(), image_url: f.image_url.value || null });
    toast("Mensagem salva — vitrines atualizadas");
  } catch (x) { err.textContent = x.message; showServerProblems(f, x); }
});

/* ---------- CARTEIRA ---------- */
let wallet = null;
function sideWallet(w) { wallet = w; $("#sideBal").textContent = brl(w.available); $("#sidePend").textContent = `${brl(w.pending)} a liberar`; }
const TYPE = { venda: "Venda", saque: "Saque", estorno_saque: "Saque recusado (devolvido)", reembolso: "Reembolso ao comprador", ajuste: "Ajuste" };
LOAD.carteira = async () => {
  const [w, u] = await Promise.all([api("GET", "/api/wallet"), api("GET", "/api/me")]);
  me = u; sideWallet(w);
  $("#wAvail").textContent = brl(w.available);
  $("#wPend").textContent = brl(w.pending);
  $("#wPendSub").textContent = `Cada venda libera ${cfg.liberacaoHoras}h depois`;
  $("#wInW").textContent = brl(w.inWithdrawal);
  $("#wRules").textContent = `Mínimo ${brl(cfg.saqueMinimoCents)} · até ${brl(cfg.saqueMaximoDiaCents)}/dia · 1 saque em análise por vez`;
  const lock = u.pix_key_changed_at ? u.pix_key_changed_at + cfg.trocaChaveBloqueioHoras * 3600e3 : 0;
  $("#keyBox").innerHTML = u.pix_key
    ? `Saque vai para: <b>${esc(u.pix_key_type)} · ${esc(u.pix_key)}</b>${lock > Date.now() ? `<br>🔒 Chave alterada recentemente: saques liberados em ${dt(lock)}.` : ""}`
    : `⚠ <b>Cadastre sua chave Pix abaixo</b> para poder sacar.`;
  $("#kNote").textContent = u.pix_key ? `Por segurança, trocar a chave bloqueia saques por ${cfg.trocaChaveBloqueioHoras}h.` : "A chave deve estar no seu nome (mesmo CPF/CNPJ da conta).";
  const ST = { pendente: ["…", "Em análise", "warn"], pago: ["✓", "Pago", "ok"], recusado: ["✕", "Recusado", "bad"] };
  $("#wList").innerHTML = w.saques.length ? w.saques.map(s => { const st = ST[s.status]; return `<div class="tx static"><span class="m-dot">↓</span>
    <span class="tx-main"><b>Saque #${s.id}</b><small>${dt(s.requested_at)} · via ${esc(s.requested_via)} · ${esc(s.pix_key)}${s.note ? " · " + esc(s.note) : ""}</small></span>
    <span class="st st-${st[2]}"><i>${st[0]}</i>${st[1]}</span><span class="tx-amt">${brl(s.amount_cents)}</span></div>`; }).join("") : `<p class="empty">Nenhum saque ainda.</p>`;
  $("#ledger").innerHTML = w.extrato.length ? w.extrato.map(l => `<div class="tx static"><span class="m-dot">${l.amount_cents > 0 ? "+" : "−"}</span>
    <span class="tx-main"><b>${TYPE[l.type] || l.type}</b><small>${dt(l.created_at)}${l.available_at > Date.now() ? " · libera " + dt(l.available_at) : ""}${l.ref ? ` · <span class="mono">${esc(l.ref)}</span>` : ""}</small></span>
    <span></span><span class="tx-amt ${l.amount_cents > 0 ? "pos" : "neg"}">${l.amount_cents > 0 ? "+" : ""}${brl(l.amount_cents)}</span></div>`).join("") : `<p class="empty">Sem movimentações.</p>`;
};
$("#wChips").addEventListener("click", e => {
  const p = Number(e.target.dataset.p); if (!p || !wallet) return;
  $("#wForm").valor.value = (Math.floor(wallet.available * p) / 100).toFixed(2).replace(".", ",");
});
$("#wForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $("[data-err]", f), cents = toCents(f.valor.value);
  err.textContent = "";
  if (!(cents > 0)) return err.textContent = "Informe um valor.";
  if (cents > wallet.available) return err.textContent = `Valor maior que o disponível (${brl(wallet.available)}).`;
  if (!confirm(`Confirmar saque de ${brl(cents)} para a chave ${me.pix_key}?`)) return;
  try { const w = await api("POST", "/api/withdrawals", { amountCents: cents }); f.reset(); toast(`Saque #${w.id} solicitado`); LOAD.carteira(); }
  catch (x) { err.textContent = x.message; }
});
$("#kForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $("[data-err]", f);
  err.textContent = "";
  try { me = await api("PUT", "/api/pix-key", { type: f.type.value, key: f.key.value, password: f.password.value }); f.reset(); toast("Chave Pix salva"); LOAD.carteira(); }
  catch (x) { err.textContent = x.message; }
});

/* ---------- SERVIDORES ---------- */
LOAD.servidores = async () => {
  me = await api("GET", "/api/me");
  const inv = $("#invite");
  if (cfg.botInvite) { inv.href = cfg.botInvite; inv.removeAttribute("aria-disabled"); }
  else { inv.removeAttribute("href"); inv.setAttribute("aria-disabled", "true"); inv.textContent = "Bot não configurado no servidor"; }
  $("#guilds").innerHTML = me.guilds.length ? me.guilds.map(g => `<div class="tx static"><span class="m-dot">#</span>
    <span class="tx-main"><b>${esc(g.guild_name || g.guild_id)}</b><small>Vinculado em ${dt(g.linked_at)} · dono: <span class="mono">${esc(g.owner_discord_id)}</span></small></span>
    <span></span><button class="btn btn-outline btn-sm" data-unlink="${esc(g.guild_id)}">Desvincular</button></div>`).join("") : `<p class="empty">Nenhum servidor vinculado ainda.</p>`;
};
$("#guilds").addEventListener("click", async e => {
  const id = e.target.dataset.unlink; if (!id || !confirm("Desvincular este servidor? A vitrine dele para de vender.")) return;
  try { await api("DELETE", "/api/discord/guilds/" + encodeURIComponent(id)); toast("Servidor desvinculado"); LOAD.servidores(); } catch (x) { toast(x.message); }
});
let codeT;
$("#genCode").addEventListener("click", async () => {
  try {
    const r = await api("POST", "/api/discord/link-code");
    $("#code").textContent = r.code; $("#copyCode").hidden = false;
    clearInterval(codeT);
    codeT = setInterval(() => {
      const s = Math.max(0, Math.round((r.expiresAt - Date.now()) / 1000));
      $("#genCode").textContent = s ? `Novo código (${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")})` : "Gerar código";
      if (!s) { clearInterval(codeT); $("#code").textContent = "expirado"; $("#copyCode").hidden = true; }
    }, 1000);
  } catch (x) { toast(x.message); }
});
$("#copyCode").addEventListener("click", () => navigator.clipboard.writeText(`/vincular codigo:${$("#code").textContent}`).then(() => toast("Comando copiado — cole no Discord")));

/* ---------- ADMIN ---------- */
LOAD.admin = async () => {
  const r = await api("GET", "/api/admin/withdrawals");
  const c = r.custodia;
  $("#aCust").textContent = brl(c.lojistasCents);
  $("#aFees").textContent = brl(c.taxasCents);
  $("#aPendN").textContent = c.saquesPendentes;
  $("#aPendV").textContent = brl(c.saquesPendentesCents);
  $("#aTotal").textContent = brl(c.lojistasCents + c.taxasCents + c.saquesPendentesCents);
  const ST = { pendente: ["…", "Pendente", "warn"], pago: ["✓", "Pago", "ok"], recusado: ["✕", "Recusado", "bad"] };
  $("#aBody").innerHTML = r.saques.length ? r.saques.map(s => { const st = ST[s.status]; return `<tr>
    <td>${s.id}</td><td><b>${esc(s.store)}</b><br><small class="muted">${esc(s.email)}</small></td><td><b>${brl(s.amount_cents)}</b></td>
    <td><span class="mono">${esc(s.pix_key_type)}: ${esc(s.pix_key)}</span> <button class="icon-btn sm" data-copy="${esc(s.pix_key)}" title="Copiar">⧉</button></td>
    <td>${dt(s.requested_at)}</td><td><span class="st st-${st[2]}"><i>${st[0]}</i>${st[1]}</span>${s.processed_by ? `<br><small class="muted">${esc(s.processed_by)}</small>` : ""}</td>
    <td>${s.status === "pendente" ? `<button class="btn btn-primary" data-pay="${s.id}">Marcar pago</button> <button class="btn btn-outline" data-rej="${s.id}">Recusar</button>` : ""}</td></tr>`; }).join("")
    : `<tr><td colspan="7" class="empty">Nenhum saque.</td></tr>`;
};
$("#aBody").addEventListener("click", async e => {
  const t = e.target;
  if (t.dataset.copy) return navigator.clipboard.writeText(t.dataset.copy).then(() => toast("Chave copiada"));
  try {
    if (t.dataset.pay && confirm(`Confirma que JÁ FEZ o Pix do saque #${t.dataset.pay}?`)) { await api("POST", `/api/admin/withdrawals/${t.dataset.pay}/pay`, {}); toast("Saque marcado como pago"); }
    if (t.dataset.rej) { const note = prompt("Motivo da recusa (o lojista verá):"); if (note === null) return; await api("POST", `/api/admin/withdrawals/${t.dataset.rej}/reject`, { note }); toast("Saque recusado — valor devolvido"); }
    LOAD.admin();
  } catch (x) { toast(x.message); }
});
$("#aReload").addEventListener("click", () => LOAD.admin());

/* ---------- início ---------- */
async function boot() {
  try { cfg = await api("GET", "/api/config"); }
  catch { $("#authScreen").hidden = false; $("#offline").hidden = false; return; }
  if (!token) { $("#authScreen").hidden = false; return; }
  try { me = await api("GET", "/api/me"); } catch { $("#authScreen").hidden = false; return; }
  $("#authScreen").hidden = true; $("#app").hidden = false;
  $("#userName").textContent = me.name; $("#userStore").textContent = me.store;
  $("#avatar").textContent = me.name.split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
  $("#adminLink").hidden = !me.isAdmin;
  $("#botStatus").textContent = (cfg.botOnline ? "🟢 Bot online" : "⚪ Bot offline") + ` · ${me.guilds.length} servidor${me.guilds.length === 1 ? "" : "es"} vinculado${me.guilds.length === 1 ? "" : "s"}`;
  $$("form").forEach(f => liveFilter(f));
  api("GET", "/api/products").then(p => products = p).catch(() => {});
  show(location.hash.slice(1) || "visao");
}
boot();

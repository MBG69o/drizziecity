/* Nexo Solutions — painel do lojista (demonstração, dados fictícios no navegador) */
(() => {
  "use strict";
  const CFG = window.NEXO_CONFIG, M = CFG.methods, KEYS = Object.keys(M);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const DAY = 864e5;

  /* ===== Sessão ===== */
  const raw = localStorage.getItem("nexo_session") || sessionStorage.getItem("nexo_session");
  if (!raw) return location.replace("login.html");
  const session = JSON.parse(raw);
  const saveSession = () => (localStorage.getItem("nexo_session") ? localStorage : sessionStorage).setItem("nexo_session", JSON.stringify(session));
  const logout = () => { localStorage.removeItem("nexo_session"); sessionStorage.removeItem("nexo_session"); location.href = "login.html"; };

  /* ===== Armazenamento local ===== */
  const ns = "nexo_" + session.email + "_";
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(ns + k)) ?? d; } catch { return d; } };
  const save = (k, v) => localStorage.setItem(ns + k, JSON.stringify(v));

  const settings = Object.assign({ repass: false, free: 3, pixOff: 5, notify: true, hidden: false, banner: true }, load("settings", {}));

  /* ===== Formatação ===== */
  const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const money = v => settings.hidden ? "R$ ••••••" : brl(v);
  const compact = v => v >= 1e6 ? "R$ " + (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi"
    : v >= 1e3 ? "R$ " + (v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil" : "R$ " + Math.round(v);
  const pct = v => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
  const dShort = d => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
  const dFull = d => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const parseBRL = s => { const n = parseFloat(String(s).replace(/[^\d,]/g, "").replace(",", ".")); return isFinite(n) ? n : 0; };
  const maskMoney = input => input.addEventListener("input", () => {
    const d = input.value.replace(/\D/g, "").slice(0, 11);
    input.value = d ? (parseInt(d, 10) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
  });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ===== Motor de taxas (mesmo do site) ===== */
  function fee(key, amount, inst = 1) {
    const m = M[key];
    const extra = key === "credito" && inst > settings.free && !settings.repass ? (inst - 1) * CFG.installmentPerMonth / 100 : 0;
    return Math.min(amount, amount * (m.percent / 100 + extra) + m.fixed);
  }
  const settleDays = { pix: 0, debito: 1, credito: 30, boleto: 2, cripto: 0 };

  /* ===== Dados fictícios (determinísticos por e-mail) ===== */
  function rng(seed) {
    let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const FIRST = ["Ana", "Bruno", "Carla", "Diego", "Eduarda", "Felipe", "Gabriela", "Henrique", "Isabela", "João", "Karina", "Lucas", "Mariana", "Nicolas", "Olívia", "Pedro", "Rafaela", "Samuel", "Tatiane", "Vinícius", "Yasmin", "Rodrigo", "Letícia", "Matheus", "Beatriz", "Thiago", "Camila", "Gustavo", "Larissa", "André"];
  const LAST = ["Silva", "Santos", "Oliveira", "Souza", "Lima", "Pereira", "Costa", "Rodrigues", "Almeida", "Nascimento", "Ferreira", "Araújo", "Ribeiro", "Carvalho", "Gomes", "Martins", "Rocha", "Barbosa"];
  const W = { pix: .42, credito: .32, debito: .1, boleto: .08, cripto: .08 };

  function makeTx(r, ts, ageDays) {
    let x = r(), method = "pix";
    for (const k of KEYS) { if ((x -= W[k]) <= 0) { method = k; break; } }
    const g = Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
    const amount = Math.round(Math.min(8000, Math.max(15, Math.exp(4.7 + g * .75))) * 100) / 100;
    let inst = 1;
    if (method === "credito") { const p = r(); inst = p < .45 ? 1 : p < .7 ? 2 + Math.floor(r() * 2) : 4 + Math.floor(r() * 9); }
    let status = "aprovado"; const s = r();
    if (method === "boleto" && ageDays < 3 && s < .55) status = "pendente";
    else if (method === "pix" && ageDays < .2 && s < .25) status = "pendente";
    else if (method === "credito" && s < .09) status = "recusado";
    else if (method === "debito" && s < .05) status = "recusado";
    else if (s > .975) status = "estornado";
    const name = FIRST[Math.floor(r() * FIRST.length)] + " " + LAST[Math.floor(r() * LAST.length)];
    return { id: "NX-" + Math.floor(r() * 36 ** 6).toString(36).toUpperCase().padStart(6, "0") + ts.toString(36).slice(-3).toUpperCase(), date: ts, customer: name, method, amount, inst, status };
  }

  const NOW = Date.now();
  let txs = [];
  function generate() {
    const r = rng(session.email);
    const out = [];
    const today0 = new Date(); today0.setHours(0, 0, 0, 0);
    for (let d = 179; d >= 0; d--) {
      const day0 = today0.getTime() - d * DAY, wd = new Date(day0).getDay();
      const base = 4 + (179 - d) / 60 + (wd === 5 || wd === 6 ? 2 : 0) + (wd === 0 ? -1.5 : 0);
      const n = Math.max(1, Math.round(base + (r() - .5) * 4));
      for (let i = 0; i < n; i++) {
        const ts = day0 + Math.floor((8 + r() * 15) * 3600e3);
        if (ts > NOW) continue;
        out.push(makeTx(r, ts, (NOW - ts) / DAY));
      }
    }
    const refunds = load("refunds", {});
    out.forEach(t => { if (refunds[t.id]) t.status = "estornado"; });
    return out.concat(load("live", [])).sort((a, b) => b.date - a.date);
  }
  let ants = {};
  const fill = t => {
    t.fee = t.status === "aprovado" ? fee(t.method, t.amount, t.inst) : 0;
    t.net = t.status === "aprovado" ? t.amount - t.fee : 0;
    t.settle = t.date + settleDays[t.method] * DAY;
    const a = ants[t.id];
    t.antFee = 0;
    if (a && t.status === "aprovado") { t.antFee = a.fee; t.net -= a.fee; t.settle = a.date; }
    return t;
  };

  /* saques históricos fictícios: toda semana o lojista sacou ~90% do que foi liquidado */
  function genWithdrawals() {
    const r = rng(session.email + "w"), list = [];
    for (let w = 25; w >= 1; w--) {
      const end = NOW - w * 7 * DAY, start = end - 7 * DAY;
      const settled = txs.filter(t => t.status === "aprovado" && t.settle >= start && t.settle < end).reduce((s, t) => s + t.net, 0);
      if (settled > 0) list.push({ id: "SQ-" + Math.floor(r() * 1e8).toString(36).toUpperCase(), amount: Math.floor(settled * .9 * 100) / 100, key: "CNPJ ••• •••/0001-••", date: end - Math.floor(r() * 6) * 3600e3, status: "concluído", auto: true });
    }
    return list;
  }
  let withdrawals = [];
  const userW = () => load("withdrawals", []);

  function rebuild() {
    ants = load("ants", {});
    txs = generate().map(fill);
    withdrawals = genWithdrawals().concat(userW()).sort((a, b) => b.date - a.date);
  }

  /* ===== Saldos ===== */
  function balances() {
    const now = Date.now();
    let settled = 0, future = 0, nextDate = Infinity;
    for (const t of txs) {
      if (t.status !== "aprovado") continue;
      if (t.settle <= now) settled += t.net; else { future += t.net; nextDate = Math.min(nextDate, t.settle); }
    }
    const out = withdrawals.reduce((s, w) => s + w.amount, 0);
    return { available: Math.max(0, settled - out), future, nextDate };
  }

  /* ===== Estado de UI ===== */
  let period = 30, metric = "gross", view = "visao";
  const inPeriod = (t, p = period, offset = 0) => t.date > NOW - (p + offset) * DAY && t.date <= NOW - offset * DAY;

  /* ===== Navegação ===== */
  const TITLES = { visao: "Visão geral", transacoes: "Transações", clientes: "Clientes", antecipar: "Antecipação", saques: "Saques", links: "Links de pagamento", api: "API & Webhooks", config: "Configurações" };
  function go(v) {
    if (!TITLES[v]) v = "visao";
    view = v;
    $$(".view").forEach(s => s.hidden = s.dataset.view !== v);
    $$("#sideNav a").forEach(a => a.classList.toggle("active", a.dataset.view === v));
    $("#viewTitle").textContent = TITLES[v];
    document.body.classList.remove("side-open");
    render();
    $(".main").scrollTo?.({ top: 0 });
  }
  addEventListener("hashchange", () => go(location.hash.slice(1)));
  $("#burger").addEventListener("click", () => document.body.classList.toggle("side-open"));
  $("#scrim").addEventListener("click", () => document.body.classList.remove("side-open"));
  $("#logout").addEventListener("click", logout);
  $("#logout2").addEventListener("click", logout);

  $$("#period button").forEach(b => b.addEventListener("click", () => {
    period = +b.dataset.d; $$("#period button").forEach(x => x.classList.toggle("active", x === b)); page = 1; render();
  }));
  $$("#chartMetric button").forEach(b => b.addEventListener("click", () => {
    metric = b.dataset.m; $$("#chartMetric button").forEach(x => x.classList.toggle("active", x === b)); renderChart();
  }));

  /* ===== Componentes ===== */
  const STATUS = { aprovado: ["✓", "Aprovado", "ok"], pendente: ["◷", "Pendente", "warn"], recusado: ["✕", "Recusado", "bad"], estornado: ["↺", "Estornado", "neutral"] };
  const statusChip = s => `<span class="st st-${STATUS[s][2]}"><i>${STATUS[s][0]}</i>${STATUS[s][1]}</span>`;
  const mIcon = k => `<span class="m-dot" title="${M[k].name}">${M[k].icon}</span>`;
  const txRow = t => `<button class="tx" data-id="${t.id}">
      ${mIcon(t.method)}
      <span class="tx-main"><b>${esc(t.customer)}</b><small>${M[t.method].short}${t.inst > 1 ? ` · ${t.inst}x` : ""} · ${dFull(t.date)}</small></span>
      ${statusChip(t.status)}
      <span class="tx-amt ${t.status === "aprovado" ? "" : "dim"}">${money(t.amount)}</span>
    </button>`;

  /* ===== Visão geral ===== */
  function renderOverview() {
    const b = balances();
    const cur = txs.filter(t => inPeriod(t)), prev = txs.filter(t => inPeriod(t, period, period));
    const ok = cur.filter(t => t.status === "aprovado"), okPrev = prev.filter(t => t.status === "aprovado");
    const gross = ok.reduce((s, t) => s + t.amount, 0), grossPrev = okPrev.reduce((s, t) => s + t.amount, 0);
    const fees = ok.reduce((s, t) => s + t.fee, 0);
    const delta = grossPrev ? (gross - grossPrev) / grossPrev * 100 : 0;
    const decided = cur.filter(t => t.status !== "pendente");

    countUp($("#kBal"), b.available);
    countUp($("#kFut"), b.future);
    countUp($("#kGross"), gross);
    countUp($("#kTicket"), ok.length ? gross / ok.length : 0);
    $("#kFutSub").textContent = isFinite(b.nextDate) ? "Próxima liberação em " + dShort(b.nextDate) : "Nada a liberar";
    $("#kGrossD").innerHTML = `<span class="delta ${delta >= 0 ? "up" : "down"}">${delta >= 0 ? "▲" : "▼"} ${pct(Math.abs(delta))}</span> vs. ${period} dias anteriores`;
    $("#kCount").textContent = ok.length + " vendas aprovadas";

    const rate = gross ? fees / gross * 100 : 0;
    $("#sideRate").textContent = pct(rate);
    $("#sideRateBar").style.width = Math.min(100, rate / 5 * 100) + "%";

    // por método
    const by = KEYS.map(k => {
      const list = ok.filter(t => t.method === k);
      return { k, vol: list.reduce((s, t) => s + t.amount, 0), n: list.length };
    }).sort((a, b) => b.vol - a.vol);
    const max = Math.max(...by.map(x => x.vol), 1);
    $("#byMethod").innerHTML = by.map(x => `<div class="bm" data-tip="${M[x.k].name}: ${x.n} vendas · ${brl(x.vol)}">
        <div class="bm-top"><span>${mIcon(x.k)} ${M[x.k].short}</span><b>${money(x.vol)}</b></div>
        <div class="bm-bar"><span style="width:${x.vol / max * 100}%"></span></div>
        <small class="muted">${gross ? pct(x.vol / gross * 100) : "0%"} do volume · ${x.n} vendas</small>
      </div>`).join("");

    const appr = decided.length ? decided.filter(t => t.status === "aprovado" || t.status === "estornado").length / decided.length * 100 : 0;
    $("#kApproval").textContent = pct(appr);
    $("#ringFg").style.strokeDasharray = `${appr} 100`;

    $("#recent").innerHTML = txs.slice(0, 7).map(txRow).join("");
    renderChart(); renderGoal(); renderHeat(cur);
  }

  function countUp(el, to) {
    if (settings.hidden) { el.textContent = money(to); return; }
    const from = el._v ?? to * .6, t0 = performance.now();
    el._v = to; cancelAnimationFrame(el._raf);
    const step = t => {
      const p = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - p, 3);
      el.textContent = brl(from + (to - from) * e);
      if (p < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }

  /* ===== Gráfico (SVG, uma série, crosshair + tooltip) ===== */
  function renderChart() {
    const box = $("#chart"), tip = $("#chartTip");
    const W = box.clientWidth || 600, H = 300, P = { l: 58, r: 12, t: 14, b: 28 };
    const today0 = new Date(); today0.setHours(0, 0, 0, 0);
    const days = Array.from({ length: period }, (_, i) => {
      const d0 = today0.getTime() - (period - 1 - i) * DAY;
      const list = txs.filter(t => t.status === "aprovado" && t.date >= d0 && t.date < d0 + DAY);
      return { d: d0, gross: list.reduce((s, t) => s + t.amount, 0), net: list.reduce((s, t) => s + t.net, 0), count: list.length };
    });
    const vals = days.map(d => d[metric]);
    const niceMax = (() => { const m = Math.max(...vals, 1), p = 10 ** Math.floor(Math.log10(m)), n = m / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; })();
    const x = i => P.l + (period === 1 ? 0 : i / (period - 1)) * (W - P.l - P.r);
    const y = v => P.t + (1 - v / niceMax) * (H - P.t - P.b);
    const fmtY = v => metric === "count" ? Math.round(v) : compact(v);
    const pts = vals.map((v, i) => [x(i), y(v)]);
    const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    const area = line + ` L${x(period - 1)} ${y(0)} L${x(0)} ${y(0)} Z`;
    const grid = [0, .25, .5, .75, 1].map(f => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(niceMax * f)}" y2="${y(niceMax * f)}" class="g"/><text x="${P.l - 10}" y="${y(niceMax * f) + 4}" class="yl">${fmtY(niceMax * f)}</text>`).join("");
    const step = Math.ceil(period / (W < 500 ? 4 : 7));
    const xl = days.map((d, i) => (i % step === 0 || i === period - 1) && !(i !== period - 1 && period - 1 - i < step * .6) ? `<text x="${x(i)}" y="${H - 8}" class="xl">${dShort(d.d)}</text>` : "").join("");
    box.querySelector("svg")?.remove();
    box.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Volume de vendas diário">
      <defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EDEDED" stop-opacity=".18"/><stop offset="1" stop-color="#EDEDED" stop-opacity="0"/></linearGradient></defs>
      ${grid}${xl}
      <path d="${area}" fill="url(#ag)" class="area"/>
      <path d="${line}" class="ln" pathLength="1"/>
      <line class="cross" id="cross" y1="${P.t}" y2="${H - P.b}" x1="-10" x2="-10"/>
      <circle class="cdot" id="cdot" r="5" cx="-10" cy="-10"/>
      <rect x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H}" fill="transparent" id="hit"/>
    </svg>`);
    const hit = $("#hit", box), cross = $("#cross", box), dot = $("#cdot", box);
    const show = cx => {
      const i = Math.max(0, Math.min(period - 1, Math.round((cx - P.l) / (W - P.l - P.r) * (period - 1))));
      const d = days[i];
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i));
      dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(vals[i]));
      tip.hidden = false; box.classList.add("hover");
      tip.innerHTML = `<small>${new Date(d.d).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })}</small>
        <b>${metric === "count" ? d.count + " vendas" : money(d[metric])}</b>
        <span>${metric === "count" ? money(d.gross) + " bruto" : d.count + " vendas"}</span>`;
      const left = x(i) / W * box.clientWidth;
      tip.style.left = Math.min(box.clientWidth - tip.offsetWidth - 4, Math.max(4, left - tip.offsetWidth / 2)) + "px";
      tip.style.top = Math.max(0, y(vals[i]) - tip.offsetHeight - 14) + "px";
    };
    const svg = box.querySelector("svg");
    hit.addEventListener("pointermove", e => { const r = svg.getBoundingClientRect(); show((e.clientX - r.left) / r.width * W); });
    hit.addEventListener("pointerleave", () => { tip.hidden = true; box.classList.remove("hover"); cross.setAttribute("x1", -10); cross.setAttribute("x2", -10); dot.setAttribute("cx", -10); });
    $("#chartSub").textContent = { gross: "Valor bruto aprovado por dia", net: "Valor líquido (após taxas) por dia", count: "Quantidade de vendas aprovadas por dia" }[metric];
  }
  let rT; addEventListener("resize", () => { clearTimeout(rT); rT = setTimeout(() => view === "visao" && renderChart(), 120); });

  // tooltip dos métodos
  const ftip = document.createElement("div"); ftip.className = "ftip"; document.body.appendChild(ftip);
  document.addEventListener("pointermove", e => {
    const el = e.target.closest("[data-tip]");
    if (!el || settings.hidden) { ftip.classList.remove("on"); return; }
    ftip.textContent = el.dataset.tip; ftip.classList.add("on");
    ftip.style.left = e.clientX + 14 + "px"; ftip.style.top = e.clientY + 14 + "px";
  });

  /* ===== Transações ===== */
  let page = 1, sortKey = "date", sortDir = -1;
  const PER = 12;
  $("#fMethod").insertAdjacentHTML("beforeend", KEYS.map(k => `<option value="${k}">${M[k].name}</option>`).join(""));
  ["fSearch", "fMethod", "fStatus"].forEach(id => $("#" + id).addEventListener("input", () => { page = 1; renderTx(); }));
  $$(".tx-table th[data-sort]").forEach(th => th.addEventListener("click", () => {
    const k = th.dataset.sort; sortDir = sortKey === k ? -sortDir : -1; sortKey = k; renderTx();
  }));
  function filtered() {
    const q = $("#fSearch").value.trim().toLowerCase(), m = $("#fMethod").value, s = $("#fStatus").value;
    return txs.filter(t => inPeriod(t) && (!m || t.method === m) && (!s || t.status === s) &&
      (!q || t.customer.toLowerCase().includes(q) || t.id.toLowerCase().includes(q)))
      .sort((a, b) => (a[sortKey] > b[sortKey] ? 1 : a[sortKey] < b[sortKey] ? -1 : 0) * sortDir);
  }
  function renderTx() {
    const list = filtered(), pages = Math.max(1, Math.ceil(list.length / PER));
    page = Math.min(page, pages);
    const ok = list.filter(t => t.status === "aprovado");
    $("#txSummary").innerHTML = `<span><b>${list.length}</b> transações</span><span>Bruto aprovado <b>${money(ok.reduce((s, t) => s + t.amount, 0))}</b></span><span>Taxas <b>${money(ok.reduce((s, t) => s + t.fee, 0))}</b></span><span>Líquido <b>${money(ok.reduce((s, t) => s + t.net, 0))}</b></span>`;
    $$(".tx-table th").forEach(th => { th.classList.toggle("sorted", th.dataset.sort === sortKey); th.classList.toggle("asc", th.dataset.sort === sortKey && sortDir === 1); });
    $("#txBody").innerHTML = list.slice((page - 1) * PER, page * PER).map(t => `<tr data-id="${t.id}">
        <td class="mono">${t.id}</td><td>${dFull(t.date)}</td><td>${esc(t.customer)}</td>
        <td>${mIcon(t.method)} ${M[t.method].short}${t.inst > 1 ? ` <small class="muted">${t.inst}x</small>` : ""}</td>
        <td class="num">${money(t.amount)}</td><td class="num muted">${t.fee ? "- " + money(t.fee) : "—"}</td><td class="num"><b>${t.net ? money(t.net) : "—"}</b></td>
        <td>${statusChip(t.status)}</td></tr>`).join("") || `<tr><td colspan="8" class="empty">Nenhuma transação encontrada para esses filtros.</td></tr>`;
    const btn = (p, label, dis, act) => `<button data-p="${p}" ${dis ? "disabled" : ""} class="${act ? "active" : ""}">${label}</button>`;
    let html = btn(page - 1, "‹", page === 1);
    const from = Math.max(1, Math.min(page - 2, pages - 4));
    for (let p = from; p <= Math.min(pages, from + 4); p++) html += btn(p, p, false, p === page);
    $("#pager").innerHTML = html + btn(page + 1, "›", page === pages) + `<small class="muted">Página ${page} de ${pages}</small>`;
  }
  $("#pager").addEventListener("click", e => { const b = e.target.closest("button[data-p]"); if (b && !b.disabled) { page = +b.dataset.p; renderTx(); } });
  $("#exportCsv").addEventListener("click", () => {
    const rows = [["ID", "Data", "Cliente", "Método", "Parcelas", "Valor", "Taxa", "Líquido", "Status"]]
      .concat(filtered().map(t => [t.id, dFull(t.date), t.customer, M[t.method].name, t.inst, t.amount.toFixed(2).replace(".", ","), t.fee.toFixed(2).replace(".", ","), t.net.toFixed(2).replace(".", ","), STATUS[t.status][1]]));
    const csv = "﻿" + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: `transacoes-nexo-${period}d.csv` });
    a.click(); URL.revokeObjectURL(a.href); toast("CSV exportado");
  });

  // busca global
  const gs = $("#globalSearch");
  gs.addEventListener("input", () => { $("#fSearch").value = gs.value; if (view !== "transacoes") location.hash = "transacoes"; else { page = 1; renderTx(); } });
  document.addEventListener("keydown", e => {
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); gs.focus(); }
    if (e.key === "Escape") { closeDrawer(); $("#bellMenu").hidden = true; }
  });

  /* ===== Drawer de detalhes ===== */
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-id]"); if (!el || el.closest(".drawer")) return;
    const t = txs.find(x => x.id === el.dataset.id); if (t) openDrawer(t);
  });
  function openDrawer(t) {
    const m = M[t.method];
    const steps = [["Pagamento criado", t.date, true]];
    if (t.status === "aprovado" || t.status === "estornado") steps.push(["Autorizado", t.date + 4000, true], ["Liquidação " + m.settle, t.settle, t.settle <= Date.now()]);
    if (t.status === "estornado") steps.push(["Estornado ao comprador", t.date + 2 * DAY, true]);
    if (t.status === "recusado") steps.push(["Recusado pelo emissor", t.date + 3000, true]);
    if (t.status === "pendente") steps.push(["Aguardando pagamento", null, false]);
    $("#dBody").innerHTML = `
      <div class="d-hero">${mIcon(t.method)}<div><small class="muted">${m.name}${t.inst > 1 ? " · " + t.inst + "x de " + brl(t.amount / t.inst) : ""}</small><strong>${brl(t.amount)}</strong></div>${statusChip(t.status)}</div>
      <div class="d-rows">
        <div><span>ID</span><b class="mono">${t.id}</b></div>
        <div><span>Cliente</span><b>${esc(t.customer)}</b></div>
        <div><span>Data</span><b>${dFull(t.date)}</b></div>
        <div><span>Valor bruto</span><b>${brl(t.amount)}</b></div>
        <div><span>Taxa Nexo</span><b>${t.fee ? "- " + brl(t.fee) : "—"}</b></div>
        ${t.antFee ? `<div><span>Antecipação</span><b>- ${brl(t.antFee)}</b></div>` : ""}
        <div class="tot"><span>Líquido</span><b>${t.net ? brl(t.net) : "—"}</b></div>
      </div>
      <h4 class="sep">Linha do tempo</h4>
      <ol class="timeline">${steps.map(s => `<li class="${s[2] ? "done" : ""}"><b>${s[0]}</b><small class="muted">${s[1] ? dFull(s[1]) : "—"}</small></li>`).join("")}</ol>
      <div class="d-actions">
        <button class="btn btn-outline btn-sm" id="dPrint">🖨 Imprimir comprovante</button>
        <button class="btn btn-outline btn-sm" id="dReceipt">Reenviar comprovante</button>
        ${t.status === "aprovado" ? `<button class="btn btn-outline btn-sm danger" id="dRefund">Estornar</button>` : ""}
      </div>`;
    $("#drawer").classList.add("open"); $("#drawer").setAttribute("aria-hidden", "false"); $("#dScrim").hidden = false;
    $("#dReceipt").onclick = () => toast("Comprovante reenviado ao cliente");
    $("#dPrint").onclick = () => printReceipt(t);
    const rf = $("#dRefund");
    if (rf) rf.onclick = () => ask("Estornar transação?", `O valor de ${brl(t.amount)} será devolvido a ${t.customer}. Esta ação não pode ser desfeita.`, () => {
      const r = load("refunds", {}); r[t.id] = 1; save("refunds", r);
      const live = load("live", []); const l = live.find(x => x.id === t.id); if (l) { l.status = "estornado"; save("live", live); }
      t.status = "estornado"; fill(t); openDrawer(t); render(); toast("Estorno solicitado");
    });
  }
  function closeDrawer() { $("#drawer").classList.remove("open"); $("#drawer").setAttribute("aria-hidden", "true"); $("#dScrim").hidden = true; }
  $("#dClose").addEventListener("click", closeDrawer);
  $("#dScrim").addEventListener("click", closeDrawer);

  /* ===== Confirmação ===== */
  function ask(title, text, yes) {
    $("#cTitle").textContent = title; $("#cText").textContent = text; $("#confirm").hidden = false;
    $("#cYes").onclick = () => { $("#confirm").hidden = true; yes(); };
  }
  $("#cNo").addEventListener("click", () => $("#confirm").hidden = true);
  $("#confirm").addEventListener("click", e => { if (e.target.id === "confirm") e.target.hidden = true; });

  /* ===== Saques ===== */
  const wf = $("#wForm");
  maskMoney(wf.valor);
  $("#wChips").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const v = Math.floor(balances().available * +b.dataset.p * 100) / 100;
    wf.valor.value = v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
  });
  wf.chave.value = load("pixKey", "");
  wf.addEventListener("submit", e => {
    e.preventDefault();
    const err = $("[data-err]", wf), v = parseBRL(wf.valor.value), av = balances().available;
    if (v < 1) return err.textContent = "Valor mínimo de saque: R$ 1,00.";
    if (v > av + 1e-6) return err.textContent = "Valor maior que o saldo disponível.";
    if (wf.chave.value.trim().length < 5) return err.textContent = "Informe uma chave Pix válida.";
    err.textContent = "";
    ask("Confirmar saque?", `${brl(v)} será enviado via Pix para a chave ${wf.chave.value.trim()}.`, () => {
      const list = userW();
      list.push({ id: "SQ-" + Date.now().toString(36).toUpperCase(), amount: v, key: wf.chave.value.trim(), date: Date.now(), status: "concluído" });
      save("withdrawals", list); save("pixKey", wf.chave.value.trim());
      wf.valor.value = ""; rebuild(); render(); notify("Saque de " + brl(v) + " enviado via Pix"); toast("Saque enviado! Cai em segundos na sua conta.");
    });
  });
  function renderWithdraw() {
    countUp($("#wBal"), balances().available);
    $("#wSub").textContent = withdrawals.length + " saques · " + money(withdrawals.reduce((s, w) => s + w.amount, 0)) + " no total";
    $("#wList").innerHTML = withdrawals.slice(0, 30).map(w => `<div class="tx static">
        <span class="m-dot">↓</span>
        <span class="tx-main"><b>Saque Pix</b><small>${esc(w.key)} · ${dFull(w.date)}</small></span>
        <span class="st st-ok"><i>✓</i>Concluído</span>
        <span class="tx-amt">- ${money(w.amount)}</span></div>`).join("") || `<p class="muted empty">Nenhum saque ainda.</p>`;
  }

  /* ===== Links de pagamento ===== */
  const lf = $("#lForm");
  maskMoney(lf.valor);
  lf.parc.innerHTML = Array.from({ length: CFG.maxInstallments }, (_, i) => `<option value="${i + 1}" ${i === 11 ? "selected" : ""}>${i + 1}x</option>`).join("");
  $("#lMethods").innerHTML = KEYS.map(k => `<label class="ck"><input type="checkbox" value="${k}" checked><span></span> ${M[k].short}</label>`).join("");
  lf.addEventListener("submit", e => {
    e.preventDefault();
    const err = $("[data-err]", lf), v = parseBRL(lf.valor.value), methods = $$("#lMethods input:checked").map(i => i.value);
    if (lf.desc.value.trim().length < 3) return err.textContent = "Descreva o produto ou serviço.";
    if (v < 5) return err.textContent = "Valor mínimo: R$ 5,00.";
    if (!methods.length) return err.textContent = "Selecione ao menos um método.";
    err.textContent = "";
    const slug = Math.random().toString(36).slice(2, 8);
    const link = { id: slug, desc: lf.desc.value.trim(), amount: v, parc: +lf.parc.value, methods, date: Date.now(), active: true, views: 0 };
    const list = load("links", []); list.unshift(link); save("links", list);
    $("#lUrl").value = `https://pay.nexosolutions.com.br/l/${slug}`;
    $("#lOut").hidden = false; lf.reset(); $$("#lMethods input").forEach(i => i.checked = true); lf.parc.value = 12;
    renderLinks(); toast("Link criado!");
  });
  $$("[data-share]").forEach(b => b.addEventListener("click", () => {
    const u = $("#lUrl").value, text = encodeURIComponent("Pague com segurança pela Nexo Solutions: " + u);
    window.open(b.dataset.share === "wa" ? "https://wa.me/?text=" + text : "mailto:?subject=Link%20de%20pagamento&body=" + text, "_blank", "noopener");
  }));
  function renderLinks() {
    const list = load("links", []);
    $("#lSub").textContent = list.length + (list.length === 1 ? " link criado" : " links criados");
    $("#lList").innerHTML = list.map(l => `<div class="tx static link-item ${l.active ? "" : "off"}">
        <span class="m-dot">⌁</span>
        <span class="tx-main"><b>${esc(l.desc)}</b><small>pay.nexosolutions.com.br/l/${l.id} · até ${l.parc}x · ${l.methods.map(k => M[k].short).join(", ")}</small></span>
        <span class="tx-amt">${brl(l.amount)}</span>
        <span class="link-acts">
          <label class="switch sm" title="Ativo"><input type="checkbox" data-toggle="${l.id}" ${l.active ? "checked" : ""}><span class="slider"></span></label>
          <button class="icon-btn sm" data-copylink="${l.id}" title="Copiar">⧉</button>
          <button class="icon-btn sm" data-del="${l.id}" title="Excluir">✕</button>
        </span></div>`).join("") || `<p class="muted empty">Você ainda não criou links. Crie o primeiro ao lado.</p>`;
  }
  $("#lList").addEventListener("click", e => {
    const t = e.target, list = load("links", []);
    if (t.dataset.toggle) { const l = list.find(x => x.id === t.dataset.toggle); l.active = t.checked; save("links", list); renderLinks(); toast(l.active ? "Link ativado" : "Link desativado"); }
    if (t.dataset.copylink) copy("https://pay.nexosolutions.com.br/l/" + t.dataset.copylink);
    if (t.dataset.del) ask("Excluir link?", "Quem tiver este link não poderá mais pagar por ele.", () => { save("links", list.filter(x => x.id !== t.dataset.del)); renderLinks(); toast("Link excluído"); });
  });

  /* ===== API ===== */
  const keyGen = p => p + Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(36).padStart(2, "0")).join("").slice(0, 32);
  let keys = load("keys", null);
  if (!keys) { keys = { pk: keyGen("pk_test_"), sk: keyGen("sk_test_") }; save("keys", keys); }
  let skShown = false;
  function renderApi() {
    $("#pk").textContent = keys.pk;
    $("#sk").textContent = skShown ? keys.sk : keys.sk.slice(0, 8) + "•".repeat(24);
    $("#revealSk").textContent = skShown ? "Ocultar" : "Mostrar";
    $("#codeSample").textContent =
`curl -X POST https://api.nexosolutions.com.br/v1/charges \\
  -H "Authorization: Bearer ${keys.sk.slice(0, 8)}••••••••" \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": 14990,
    "currency": "BRL",
    "method": "pix",
    "description": "Pedido #1042",
    "customer": { "name": "Cliente", "document": "00000000000" },
    "notification_url": "${hook.url || "https://sualoja.com.br/webhooks/nexo"}"
  }'`;
  }
  $("#revealSk").addEventListener("click", () => { skShown = !skShown; renderApi(); });
  $$("[data-copy-text]").forEach(b => b.addEventListener("click", () => copy(keys[b.dataset.copyText])));
  $("#regen").addEventListener("click", () => ask("Gerar novas chaves?", "As chaves atuais deixarão de funcionar imediatamente. Atualize sua integração em seguida.", () => {
    keys = { pk: keyGen("pk_test_"), sk: keyGen("sk_test_") }; save("keys", keys); skShown = true; renderApi(); toast("Novas chaves geradas");
  }));
  $("#copyCode").addEventListener("click", () => copy($("#codeSample").textContent.replace(/••••••••/, keys.sk.slice(8))));
  const EVENTS = ["charge.paid", "charge.refunded", "charge.failed", "withdrawal.completed", "chargeback.opened"];
  const hook = Object.assign({ url: "", events: EVENTS.slice(0, 3) }, load("hook", {}));
  $("#hEvents").innerHTML = EVENTS.map(ev => `<label class="ck"><input type="checkbox" value="${ev}" ${hook.events.includes(ev) ? "checked" : ""}><span></span> <code>${ev}</code></label>`).join("");
  const hf = $("#hForm"); hf.url.value = hook.url;
  hf.addEventListener("submit", e => {
    e.preventDefault();
    const err = $("[data-err]", hf);
    if (!/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(hf.url.value.trim())) return err.textContent = "Use uma URL https:// válida.";
    err.textContent = "";
    hook.url = hf.url.value.trim(); hook.events = $$("#hEvents input:checked").map(i => i.value); save("hook", hook); renderApi(); toast("Webhook salvo");
  });
  $("#hTest").addEventListener("click", () => {
    if (!hook.url) return toast("Salve uma URL antes de testar");
    toast("Evento de teste simulado para " + hook.url.replace(/^https:\/\//, ""));
  });

  /* ===== Configurações ===== */
  const cf = $("#cForm");
  cf.free.innerHTML = Array.from({ length: CFG.maxInstallments }, (_, i) => `<option value="${i + 1}">${i ? "Até " + (i + 1) + "x" : "Somente à vista"}</option>`).join("");
  function fillConfig() {
    cf.store.value = session.store || ""; cf.name.value = session.name || ""; cf.email.value = session.email;
    cf.repass.checked = settings.repass; cf.free.value = settings.free; cf.pixOff.value = settings.pixOff; cf.notify.checked = settings.notify;
    $("#rates").innerHTML = KEYS.map(k => `<div class="rate"><span>${mIcon(k)} ${M[k].name}</span><b>${[M[k].percent ? pct(M[k].percent) : "", M[k].fixed ? brl(M[k].fixed) : ""].filter(Boolean).join(" + ")}</b><small class="muted">${M[k].settle}</small></div>`).join("")
      + `<div class="rate"><span class="muted">Parcela adicional (2x–12x)</span><b>+ ${pct(CFG.installmentPerMonth)}</b><small class="muted">por parcela</small></div>`
      + `<div class="rate"><span class="muted">Antecipação do crédito</span><b>${pct(CFG.anticipationPerMonth)}</b><small class="muted">ao mês</small></div>`;
  }
  cf.addEventListener("submit", e => {
    e.preventDefault();
    if (cf.store.value.trim().length < 2) return toast("Informe o nome da loja");
    session.store = cf.store.value.trim(); session.name = cf.name.value.trim() || session.name; saveSession();
    Object.assign(settings, { repass: cf.repass.checked, free: +cf.free.value, pixOff: +cf.pixOff.value, notify: cf.notify.checked });
    save("settings", settings); rebuild(); paintUser(); render(); toast("Alterações salvas");
  });
  $("#resetData").addEventListener("click", () => ask("Restaurar dados?", "Saques, links, estornos, chaves e preferências deste navegador serão apagados.", () => {
    Object.keys(localStorage).filter(k => k.startsWith(ns)).forEach(k => localStorage.removeItem(k)); location.reload();
  }));

  /* ===== Ocultar valores ===== */
  $("#hideBal").addEventListener("click", () => { settings.hidden = !settings.hidden; save("settings", settings); $("#hideBal").classList.toggle("on", settings.hidden); render(); });
  $("#hideBal").classList.toggle("on", settings.hidden);

  /* ===== Notificações e vendas em tempo real ===== */
  let notes = [];
  function notify(text) {
    notes.unshift({ text, at: Date.now() }); notes = notes.slice(0, 12);
    const c = $("#bellCount"); c.hidden = false; c.textContent = Math.min(9, +c.textContent + 1);
    $("#bell").classList.remove("ring"); void $("#bell").offsetWidth; $("#bell").classList.add("ring");
    renderNotes();
  }
  function renderNotes() {
    $("#bellList").innerHTML = notes.map(n => `<div class="note-i"><span>${esc(n.text)}</span><small class="muted">${new Date(n.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</small></div>`).join("") || `<p class="muted empty">Nenhuma notificação nova.</p>`;
  }
  $("#bell").addEventListener("click", e => { e.stopPropagation(); const m = $("#bellMenu"); m.hidden = !m.hidden; $("#bellCount").hidden = true; $("#bellCount").textContent = "0"; });
  $("#bellClear").addEventListener("click", e => { e.stopPropagation(); notes = []; renderNotes(); });
  document.addEventListener("click", e => { if (!e.target.closest(".bell-wrap")) $("#bellMenu").hidden = true; });

  const liveR = rng(session.email + Date.now());
  function liveSale() {
    const t = makeTx(liveR, Date.now(), 1);
    if (t.status === "pendente") t.status = "aprovado";
    const live = load("live", []); live.push(t); save("live", live.slice(-200));
    txs.unshift(fill(t));
    if (t.status === "aprovado") {
      notify(`Nova venda: ${brl(t.amount)} via ${M[t.method].short} — ${t.customer}`);
      if (settings.notify) toast(`💸 Nova venda de ${brl(t.amount)} via ${M[t.method].short}`);
    }
    render(true);
    setTimeout(liveSale, 14000 + Math.random() * 16000);
  }
  setTimeout(liveSale, 6000);


  /* ===== Comprovante para impressão ===== */
  function printReceipt(t) {
    const w = window.open("", "_blank", "width=420,height=640");
    if (!w) return toast("Permita pop-ups para imprimir o comprovante");
    const row = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
    w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comprovante ${t.id}</title>
      <style>body{font:14px/1.5 system-ui,sans-serif;color:#111;margin:0;padding:32px}h1{font-size:18px;margin:0}small{color:#777}
      .head{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:16px}
      .big{font-size:28px;font-weight:700;margin:12px 0 4px}table{width:100%;border-collapse:collapse;margin-top:12px}
      td{padding:8px 0;border-bottom:1px dashed #ccc}td:last-child{text-align:right;font-weight:600}
      .foot{margin-top:24px;font-size:11px;color:#777;text-align:center}.st{display:inline-block;padding:2px 10px;border:1px solid #111;border-radius:99px;font-size:12px}
      @media print{button{display:none}}</style></head><body>
      <div class="head"><div><h1>NEXO SOLUTIONS</h1><small>Comprovante de pagamento</small></div><span class="st">${STATUS[t.status][1]}</span></div>
      <small>${esc(session.store || "Loja")}</small>
      <div class="big">${brl(t.amount)}</div><small>${M[t.method].name}${t.inst > 1 ? " · " + t.inst + "x de " + brl(t.amount / t.inst) : ""}</small>
      <table>${row("Transação", t.id)}${row("Data", dFull(t.date))}${row("Cliente", esc(t.customer))}${row("Método", M[t.method].name)}${row("Valor", brl(t.amount))}</table>
      <p class="foot">Documento gerado em ${dFull(Date.now())} · ambiente de demonstração</p>
      <p style="text-align:center"><button onclick="print()">Imprimir</button></p>
      <script>setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  }

  /* ===== Meta do mês ===== */
  function renderGoal() {
    const now = new Date(), m0 = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const elapsed = Math.max(1, (Date.now() - m0) / DAY), left = Math.max(1, dim - Math.floor(elapsed));
    const done = txs.filter(t => t.status === "aprovado" && t.date >= m0).reduce((s, t) => s + t.amount, 0);
    if (!settings.goal) {
      const pm0 = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
      const prev = txs.filter(t => t.status === "aprovado" && t.date >= pm0 && t.date < m0).reduce((s, t) => s + t.amount, 0);
      settings.goal = Math.max(1000, Math.ceil(prev * 1.15 / 1000) * 1000);
    }
    const p = done / settings.goal * 100, proj = done / elapsed * dim;
    $("#goalMonth").textContent = now.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    $("#goalPct").textContent = pct(p);
    $("#goalArc").style.strokeDasharray = `${Math.min(100, p)} 100`;
    $("#goalDone").textContent = money(done);
    $("#goalVal").textContent = money(settings.goal);
    $("#goalProj").innerHTML = money(proj) + ` <small class="delta ${proj >= settings.goal ? "up" : "down"}">${proj >= settings.goal ? "▲ no ritmo" : "▼ abaixo"}</small>`;
    $("#goalDay").textContent = done >= settings.goal ? "Meta batida 🎉" : money((settings.goal - done) / left);
    $(".goal").classList.toggle("hit", p >= 100);
  }
  const gf = $("#goalForm");
  maskMoney(gf.v);
  $("#goalEdit").addEventListener("click", () => {
    gf.hidden = !gf.hidden;
    if (!gf.hidden) { gf.v.value = settings.goal.toLocaleString("pt-BR", { minimumFractionDigits: 2 }); gf.v.focus(); gf.v.select(); }
  });
  gf.addEventListener("submit", e => {
    e.preventDefault();
    const v = parseBRL(gf.v.value); if (v < 100) return toast("Meta mínima: R$ 100,00");
    settings.goal = v; save("settings", settings); gf.hidden = true; renderGoal(); toast("Meta atualizada");
  });

  /* ===== Mapa de calor (dia × hora) ===== */
  const WD = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"], H0 = 8, H1 = 22;
  function renderHeat(list) {
    const grid = WD.map(() => Array.from({ length: H1 - H0 + 1 }, () => ({ n: 0, v: 0 })));
    list.filter(t => t.status === "aprovado").forEach(t => {
      const d = new Date(t.date), h = d.getHours(); if (h < H0 || h > H1) return;
      const c = grid[(d.getDay() + 6) % 7][h - H0]; c.n++; c.v += t.amount;
    });
    const max = Math.max(1, ...grid.flat().map(c => c.n));
    let best = null;
    grid.forEach((row, r) => row.forEach((c, i) => { if (!best || c.n > best.n) best = { ...c, r, h: i + H0 }; }));
    $("#heat").innerHTML = `<div class="heat-h"></div>` + Array.from({ length: H1 - H0 + 1 }, (_, i) => `<div class="heat-h">${(i + H0) % 3 === 0 ? i + H0 + "h" : ""}</div>`).join("") +
      grid.map((row, r) => `<div class="heat-d">${WD[r]}</div>` + row.map((c, i) =>
        `<div class="heat-c" style="--o:${(.06 + .94 * c.n / max).toFixed(3)}" data-tip="${WD[r]} ${i + H0}h: ${c.n} vendas · ${brl(c.v)}"></div>`).join("")).join("");
    $("#heatBest").innerHTML = best && best.n ? `Pico: <b>${WD[best.r]} às ${best.h}h</b>` : "";
  }

  /* ===== Clientes ===== */
  let cPage = 1;
  ["cSearch", "cSort"].forEach(id => $("#" + id).addEventListener("input", () => { cPage = 1; renderClients(); }));
  function customers() {
    const map = new Map();
    txs.forEach(t => {
      if (t.status !== "aprovado") return;
      const c = map.get(t.customer) || { name: t.customer, total: 0, count: 0, last: 0, first: Infinity, m: {} };
      c.total += t.amount; c.count++; c.last = Math.max(c.last, t.date); c.first = Math.min(c.first, t.date); c.m[t.method] = (c.m[t.method] || 0) + 1;
      map.set(t.customer, c);
    });
    const list = [...map.values()];
    const vip = list.map(c => c.total).sort((a, b) => b - a)[Math.floor(list.length * .1)] || Infinity;
    list.forEach(c => {
      c.fav = Object.entries(c.m).sort((a, b) => b[1] - a[1])[0][0];
      c.tag = c.total >= vip ? "VIP" : c.count >= 3 ? "Recorrente" : Date.now() - c.first < 30 * DAY ? "Novo" : "Ocasional";
    });
    return list;
  }
  function renderClients() {
    const all = customers(), q = $("#cSearch").value.trim().toLowerCase(), sort = $("#cSort").value;
    const list = all.filter(c => !q || c.name.toLowerCase().includes(q))
      .sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : b[sort] - a[sort]);
    const top = [...all].sort((a, b) => b.total - a.total).slice(0, 3);
    $("#podium").innerHTML = top.map((c, i) => `<button class="pod pod-${i + 1}" data-cust="${esc(c.name)}">
        <span class="pod-rank">${i + 1}º</span><span class="avatar">${c.name.split(" ").map(p => p[0]).join("")}</span>
        <span class="pod-main"><b>${esc(c.name)}</b><small class="muted">${c.count} compras · ${M[c.fav].short}</small></span>
        <strong>${money(c.total)}</strong></button>`).join("");
    const tags = all.reduce((o, c) => (o[c.tag] = (o[c.tag] || 0) + 1, o), {});
    $("#cSummary").innerHTML = `<span><b>${all.length}</b> clientes</span>` + ["VIP", "Recorrente", "Novo", "Ocasional"].map(t => `<span>${t} <b>${tags[t] || 0}</b></span>`).join("") +
      `<span>Gasto médio <b>${money(all.reduce((s, c) => s + c.total, 0) / Math.max(1, all.length))}</b></span>`;
    const PERC = 15, pages = Math.max(1, Math.ceil(list.length / PERC)); cPage = Math.min(cPage, pages);
    $("#cBody").innerHTML = list.slice((cPage - 1) * PERC, cPage * PERC).map(c => `<tr data-cust="${esc(c.name)}">
        <td><span class="cl-name"><span class="avatar sm">${c.name.split(" ").map(p => p[0]).join("")}</span>${esc(c.name)}</span></td>
        <td class="num">${c.count}</td><td class="num"><b>${money(c.total)}</b></td><td class="num">${money(c.total / c.count)}</td>
        <td>${mIcon(c.fav)} ${M[c.fav].short}</td><td>${dShort(c.last)}</td><td><span class="tag tag-${norm(c.tag)}">${c.tag}</span></td></tr>`).join("")
      || `<tr><td colspan="7" class="empty">Nenhum cliente encontrado.</td></tr>`;
    let html = `<button data-p="${cPage - 1}" ${cPage === 1 ? "disabled" : ""}>‹</button>`;
    const from = Math.max(1, Math.min(cPage - 2, pages - 4));
    for (let p = from; p <= Math.min(pages, from + 4); p++) html += `<button data-p="${p}" class="${p === cPage ? "active" : ""}">${p}</button>`;
    $("#cPager").innerHTML = html + `<button data-p="${cPage + 1}" ${cPage === pages ? "disabled" : ""}>›</button><small class="muted">${list.length} clientes</small>`;
  }
  const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  $("#cPager").addEventListener("click", e => { const b = e.target.closest("button[data-p]"); if (b && !b.disabled) { cPage = +b.dataset.p; renderClients(); } });
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-cust]"); if (!el) return;
    $("#fSearch").value = el.dataset.cust; $("#fStatus").value = ""; $("#fMethod").value = "";
    period = 90; $$("#period button").forEach(x => x.classList.toggle("active", x.dataset.d === "90"));
    location.hash = "transacoes"; if (view === "transacoes") renderTx();
  });

  /* ===== Antecipação ===== */
  const aRange = $("#aPct");
  aRange.addEventListener("input", renderAnt);
  function antPlan() {
    const now = Date.now();
    const elig = txs.filter(t => t.status === "aprovado" && t.settle > now && !ants[t.id]).sort((a, b) => a.settle - b.settle)
      .map(t => { const days = Math.max(1, (t.settle - now) / DAY); return { t, days, fee: t.net * CFG.anticipationPerMonth / 100 * days / 30 }; });
    const total = elig.reduce((s, x) => s + x.t.net, 0), target = total * aRange.value / 100;
    const pick = []; let acc = 0;
    for (const x of elig) { if (acc >= target - 1e-6 || +aRange.value === 0) break; pick.push(x); acc += x.t.net; }
    const fee = pick.reduce((s, x) => s + x.fee, 0), days = acc ? pick.reduce((s, x) => s + x.days * x.t.net, 0) / acc : 0;
    return { elig, total, pick, gross: acc, fee, days };
  }
  function renderAnt() {
    const plan = antPlan(), b = balances();
    countUp($("#aTotal"), b.future);
    $("#aCount").textContent = plan.elig.length + " recebíveis futuros";
    countUp($("#aAvail"), plan.total);
    $("#aRate").textContent = CFG.anticipationPerMonth.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";
    $("#aPctL").textContent = aRange.value + "%";
    aRange.style.setProperty("--p", aRange.value + "%");
    $("#aGross").textContent = money(plan.gross);
    $("#aFee").textContent = plan.fee ? "- " + money(plan.fee) : "—";
    $("#aDays").textContent = plan.days ? Math.round(plan.days) + " dias" : "—";
    $("#aNet").textContent = money(plan.gross - plan.fee);
    $("#aGo").disabled = !plan.pick.length;

    // agenda dos próximos 31 dias
    const today0 = new Date(); today0.setHours(0, 0, 0, 0);
    const picked = new Set(plan.pick.map(x => x.t.id));
    const days = Array.from({ length: 31 }, (_, i) => ({ d: today0.getTime() + i * DAY, all: 0, sel: 0 }));
    plan.elig.forEach(x => {
      const i = Math.floor((x.t.settle - today0.getTime()) / DAY); if (i < 0 || i > 30) return;
      days[i].all += x.t.net; if (picked.has(x.t.id)) days[i].sel += x.t.net;
    });
    const max = Math.max(1, ...days.map(d => d.all));
    $("#agenda").innerHTML = days.map(d => `<div class="ag-col" data-tip="${dShort(d.d)}: ${brl(d.all)} a liberar${d.sel ? " · " + brl(d.sel) + " antecipado" : ""}">
        <span class="ag-all" style="height:${d.all / max * 100}%"><span class="ag-sel" style="height:${d.all ? d.sel / d.all * 100 : 0}%"></span></span></div>`).join("");
    $("#agendaAxis").innerHTML = days.map((d, i) => `<span>${i % 5 === 0 ? dShort(d.d) : ""}</span>`).join("");

    const hist = load("antHist", []);
    $("#aHist").innerHTML = hist.slice().reverse().map(h => `<div class="tx static"><span class="m-dot">⏩</span>
        <span class="tx-main"><b>${h.n} recebíveis antecipados</b><small>${dFull(h.date)} · custo ${brl(h.fee)}</small></span><span></span>
        <span class="tx-amt">+ ${money(h.gross - h.fee)}</span></div>`).join("") || `<p class="muted empty">Nenhuma antecipação ainda.</p>`;
  }
  $("#aGo").addEventListener("click", () => {
    const plan = antPlan(); if (!plan.pick.length) return;
    ask("Antecipar recebíveis?", `${plan.pick.length} recebíveis (${brl(plan.gross)}) serão liberados agora. Custo: ${brl(plan.fee)}. Você recebe ${brl(plan.gross - plan.fee)} no saldo disponível.`, () => {
      const now = Date.now(), map = load("ants", {});
      plan.pick.forEach(x => map[x.t.id] = { date: now, fee: Math.round(x.fee * 100) / 100 });
      save("ants", map);
      const hist = load("antHist", []); hist.push({ date: now, n: plan.pick.length, gross: plan.gross, fee: plan.fee }); save("antHist", hist);
      rebuild(); render(); notify(`Antecipação de ${brl(plan.gross - plan.fee)} liberada`); toast("Pronto! Valor liberado no saldo disponível.");
    });
  });

  /* ===== API para a paleta de comandos ===== */
  window.NexoPanel = {
    logout,
    search(q) {
      const n = norm(q), out = [];
      txs.filter(t => t.id.toLowerCase().includes(n) || norm(t.customer).includes(n)).slice(0, 6).forEach(t =>
        out.push({ group: "Transações", title: `${t.customer} · ${brl(t.amount)}`, hint: t.id, icon: M[t.method].icon, s: 60, run: () => openDrawer(t) }));
      [...new Set(txs.filter(t => norm(t.customer).includes(n)).map(t => t.customer))].slice(0, 4).forEach(c =>
        out.push({ group: "Clientes", title: c, hint: "ver compras", icon: "☺", s: 55, run: () => { $("#cSearch").value = c; location.hash = "clientes"; if (view === "clientes") renderClients(); } }));
      return out;
    }
  };

  /* ===== Utilitários ===== */
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600); }
  async function copy(v) { try { await navigator.clipboard.writeText(v); } catch { const i = Object.assign(document.createElement("textarea"), { value: v }); document.body.append(i); i.select(); document.execCommand("copy"); i.remove(); } toast("Copiado!"); }
  $$("[data-copy]").forEach(b => b.addEventListener("click", () => copy($("#" + b.dataset.copy).value)));

  $("#demoBanner").hidden = !settings.banner;
  $("#bannerClose").addEventListener("click", () => { settings.banner = false; save("settings", settings); $("#demoBanner").hidden = true; });

  function paintUser() {
    $("#userName").textContent = session.name; $("#userStore").textContent = session.store || "Minha Loja";
    $("#avatar").textContent = (session.name || "N").split(" ").map(p => p[0]).slice(0, 2).join("").toUpperCase();
    const h = new Date().getHours();
    $("#hello").textContent = `${h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"}, ${session.name.split(" ")[0]} 👋`;
  }

  function render(live) {
    if (view === "visao") renderOverview();
    else if (view === "transacoes") renderTx();
    else if (view === "saques") renderWithdraw();
    else if (view === "clientes") renderClients();
    else if (view === "antecipar") renderAnt();
    else if (view === "links" && !live) renderLinks();
    else if (view === "api" && !live) renderApi();
    else if (view === "config" && !live) fillConfig();
    if (view !== "visao") { // mantém a taxa média da lateral atualizada
      const ok = txs.filter(t => inPeriod(t) && t.status === "aprovado"), g = ok.reduce((s, t) => s + t.amount, 0);
      const r = g ? ok.reduce((s, t) => s + t.fee, 0) / g * 100 : 0;
      $("#sideRate").textContent = pct(r); $("#sideRateBar").style.width = Math.min(100, r / 5 * 100) + "%";
    }
  }

  rebuild(); paintUser();
  if (session.fresh) { toast(`Conta criada! Bem-vindo(a), ${session.name.split(" ")[0]} 🎉`); delete session.fresh; saveSession(); }
  go(location.hash.slice(1) || "visao");
})();

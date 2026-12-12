(() => {
  "use strict";
  const CFG = window.NEXO_CONFIG;
  const M = CFG.methods;
  const KEYS = Object.keys(M);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const pct = v => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";
  const parseBRL = s => {
    const n = parseFloat(String(s).replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."));
    return isFinite(n) && n > 0 ? n : 0;
  };

  /* ===== Motor de taxas ===== */
  function calc(key, amount, inst = 1, pass = false) {
    const m = M[key];
    let gross = amount, fee, extra = 0;
    if (key === "credito" && inst > 1) extra = (inst - 1) * CFG.installmentPerMonth / 100;
    if (key === "credito" && pass && inst > 1) {
      gross = amount * (1 + extra);
      fee = gross * m.percent / 100 + m.fixed + (gross - amount);
    } else {
      fee = amount * (m.percent / 100 + extra) + m.fixed;
    }
    fee = Math.min(fee, gross);
    const net = gross - fee;
    return { gross, fee, net, eff: gross ? fee / gross * 100 : 0, perInst: gross / inst };
  }
  const feeLabel = m => {
    const parts = [];
    if (m.percent) parts.push(pct(m.percent));
    if (m.fixed) parts.push(brl(m.fixed));
    return parts.join(" + ") || "Grátis";
  };

  /* ===== Métodos (cards) ===== */
  $("#methodsGrid").innerHTML = KEYS.map(k => {
    const m = M[k];
    return `<article class="method reveal" data-k="${k}" style="--mc:${m.color}">
      <div class="m-ico">${m.icon}</div>
      <h3>${m.name}</h3>
      <p>${m.desc}</p>
      <div class="m-fee">${feeLabel(m)}<small>por transação · recebe em ${m.settle}</small></div>
    </article>`;
  }).join("");

  /* ===== Tabela ===== */
  $("#feesBody").innerHTML = KEYS.map(k => {
    const m = M[k];
    return `<tr data-k="${k}" style="--mc:${m.color}">
      <td><span class="t-m"><i></i>${m.name}</span></td>
      <td>${m.percent ? pct(m.percent) : "—"}</td>
      <td>${m.fixed ? brl(m.fixed) : "—"}</td>
      <td><span class="badge">${m.settle}</span> <small class="muted">${m.settleText}</small></td>
      <td class="muted">${m.obs}</td>
    </tr>`;
  }).join("");
  $("#noteInst").textContent = pct(CFG.installmentPerMonth);
  $("#noteAnt").textContent = pct(CFG.anticipationPerMonth);

  /* ===== Simulador ===== */
  let simKey = "pix";
  const simAmount = $("#simAmount"), simInst = $("#simInst"), simPass = $("#simPass");
  $("#simMethods").innerHTML = KEYS.map(k =>
    `<button type="button" data-k="${k}" style="--mc:${M[k].color}" class="${k === simKey ? "active" : ""}">${M[k].short}</button>`).join("");
  $("#simMethods").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    simKey = b.dataset.k;
    $$("#simMethods button").forEach(x => x.classList.toggle("active", x === b));
    renderSim();
  });
  simAmount.addEventListener("input", () => {
    const digits = simAmount.value.replace(/\D/g, "").slice(0, 11);
    simAmount.value = (parseInt(digits || "0", 10) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
    renderSim();
  });
  simInst.addEventListener("input", renderSim);
  simPass.addEventListener("change", renderSim);
  $("#simAnt").addEventListener("change", renderSim);
  window.NexoCalc = calc;
  window.NexoSim = { set(k, v) { const b = $(`#simMethods button[data-k="${k}"]`); if (b) b.click(); if (v) { simAmount.value = (+v).toLocaleString("pt-BR", { minimumFractionDigits: 2 }); renderSim(); } } };

  function renderSim() {
    const amount = parseBRL(simAmount.value);
    const isCredit = simKey === "credito";
    $("#simInstWrap").hidden = !isCredit;
    $("#simPassWrap").hidden = !isCredit;
    $("#simAntWrap").hidden = !isCredit;
    const inst = isCredit ? +simInst.value : 1;
    simInst.style.setProperty("--p", ((inst - 1) / 11 * 100) + "%");
    $("#simInstLabel").textContent = inst + "x";
    const r = { ...calc(simKey, amount, inst, simPass.checked) };
    const m = M[simKey];
    const ant = isCredit && $("#simAnt").checked;
    // antecipação: % ao mês sobre o líquido, pelo prazo médio das parcelas
    const antFee = ant ? r.net * CFG.anticipationPerMonth / 100 * (inst + 1) / 2 : 0;
    r.fee += antFee; r.net -= antFee; r.eff = r.gross ? r.fee / r.gross * 100 : 0;
    $("#resAntRow").hidden = !ant;
    $("#resAnt").textContent = "- " + brl(antFee);
    $("#resMethod").textContent = m.name + (isCredit && inst > 1 ? ` em ${inst}x` : "");
    $("#resSettle").textContent = ant ? "D+1" : m.settle;
    $("#resGross").textContent = brl(r.gross);
    $("#resFee").textContent = "- " + brl(r.fee - antFee);
    $("#resInstRow").hidden = !(isCredit && inst > 1);
    $("#resInst").textContent = `${inst}x de ${brl(r.perInst)}`;
    animateNumber($("#resNet"), r.net);
    $("#resBar").style.width = (r.gross ? r.net / r.gross * 100 : 0) + "%";
    $("#resEff").textContent = "Taxa efetiva: " + pct(r.eff);

    const all = KEYS.map(k => ({ k, ...calc(k, amount) }));
    const max = Math.max(...all.map(a => a.net), 1);
    $("#compareList").innerHTML = all.map(a =>
      `<div class="cmp" style="--mc:${M[a.k].color}"><span>${M[a.k].short}</span>
       <div class="cmp-bar"><span style="width:${a.net / max * 100}%"></span></div><b>${brl(a.net)}</b></div>`).join("");
  }
  function animateNumber(el, to) {
    const from = parseBRL(el.textContent) || 0, t0 = performance.now(), d = 450;
    cancelAnimationFrame(el._raf);
    const step = t => {
      const p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3);
      el.textContent = brl(from + (to - from) * e);
      if (p < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }
  renderSim();

  /* ===== QR pseudo (demonstrativo) ===== */
  function seeded(str) {
    let h = 2166136261;
    for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507), h = Math.imul(h ^ (h >>> 13), 3266489909), (h ^= h >>> 16) >>> 0) / 4294967296);
  }
  function drawQR(canvas, data) {
    const ctx = canvas.getContext("2d"), N = 29, s = canvas.width / N, rnd = seeded(data);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0A0A0A";
    const inFinder = (x, y) => (x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++)
      if (!inFinder(x, y) && rnd() > .52) ctx.fillRect(x * s, y * s, s + .5, s + .5);
    [[0, 0], [N - 7, 0], [0, N - 7]].forEach(([x, y]) => {
      ctx.fillRect(x * s, y * s, 7 * s, 7 * s);
      ctx.fillStyle = "#fff"; ctx.fillRect((x + 1) * s, (y + 1) * s, 5 * s, 5 * s);
      ctx.fillStyle = "#0A0A0A"; ctx.fillRect((x + 2) * s, (y + 2) * s, 3 * s, 3 * s);
    });
    // logo central
    const c = canvas.width / 2, r = s * 3.2;
    ctx.fillStyle = "#fff"; ctx.fillRect(c - r - 2, c - r - 2, r * 2 + 4, r * 2 + 4);
    const g = ctx.createLinearGradient(c - r, c - r, c + r, c + r);
    g.addColorStop(0, "#3A3A3A"); g.addColorStop(1, "#0A0A0A");
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(c - r, c - r, r * 2, r * 2, r * .4); ctx.fill();
    ctx.fillStyle = "#FFFFFF"; ctx.font = `bold ${r * 1.3}px Space Grotesk, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("N", c, c + 1);
  }
  const rid = (n, chars = "0123456789") => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join("");

  /* ===== Checkout ===== */
  const SUBTOTAL = 1249.80;
  const PIX_DISCOUNT = 5; // % de desconto para o comprador no Pix (definido pela loja)
  let coKey = "pix", coTotal = SUBTOTAL;

  $("#coTabs").innerHTML = KEYS.map(k =>
    `<button role="tab" data-k="${k}" style="--mc:${M[k].color}" class="${k === coKey ? "active" : ""}">${M[k].icon} ${M[k].short}</button>`).join("");
  $("#coTabs").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    coKey = b.dataset.k;
    $$("#coTabs button").forEach(x => x.classList.toggle("active", x === b));
    $$(".pane").forEach(p => p.hidden = p.dataset.pane !== coKey);
    updateTotals();
  });

  const instSel = $("#coInst");
  instSel.innerHTML = Array.from({ length: CFG.maxInstallments }, (_, i) => {
    const n = i + 1, free = n <= 3;
    const total = free ? SUBTOTAL : SUBTOTAL * (1 + (n - 1) * CFG.installmentPerMonth / 100);
    return `<option value="${n}">${n}x de ${brl(total / n)} ${free ? "sem juros" : "(total " + brl(total) + ")"}</option>`;
  }).join("");
  instSel.addEventListener("change", updateTotals);

  function updateTotals() {
    let adj = 0, label = "";
    if (coKey === "pix") { adj = -SUBTOTAL * PIX_DISCOUNT / 100; label = `Desconto Pix (${PIX_DISCOUNT}%)`; }
    if (coKey === "credito") {
      const n = +instSel.value;
      if (n > 3) { adj = SUBTOTAL * (n - 1) * CFG.installmentPerMonth / 100; label = `Juros ${n}x`; }
    }
    coTotal = SUBTOTAL + adj;
    $("#coAdjRow").hidden = !adj;
    $("#coAdjLabel").textContent = label;
    $("#coAdj").textContent = (adj < 0 ? "- " : "+ ") + brl(Math.abs(adj));
    $("#coTotal").textContent = brl(coTotal);
    if (coKey === "pix") setupPix();
    if (coKey === "cripto") setupCrypto();
  }

  // Pix
  let pixTimer;
  function setupPix() {
    const txid = "NEXO" + rid(21, "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789");
    const val = coTotal.toFixed(2);
    const code = `00020101021226860014br.gov.bcb.pix2564pix.nexosolutions.demo/qr/v2/${txid}520400005303986540${val.length}${val}5802BR5913LOJA EXEMPLO6009SAO PAULO62070503***6304${rid(4, "0123456789ABCDEF")}`;
    $("#pixCode").value = code;
    drawQR($("#pixQr"), code);
    startTimer($("#pixTimer"), 15 * 60, t => pixTimer = t, pixTimer);
  }
  function startTimer(el, secs, save, prev) {
    clearInterval(prev);
    const end = Date.now() + secs * 1000;
    const tick = () => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      el.textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
    };
    tick(); save(setInterval(tick, 1000));
  }

  // Cripto
  let coin = CFG.crypto[0], cryptoTimer;
  $("#coins").innerHTML = CFG.crypto.map((c, i) =>
    `<button type="button" data-i="${i}" class="${i ? "" : "active"}">${c.id}<small>${c.name}</small></button>`).join("");
  $("#coins").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    coin = CFG.crypto[+b.dataset.i];
    $$("#coins button").forEach(x => x.classList.toggle("active", x === b));
    setupCrypto();
  });
  function setupCrypto() {
    const amt = coTotal / coin.price;
    $("#cryptoAmt").textContent = amt.toLocaleString("pt-BR", { minimumFractionDigits: coin.dec, maximumFractionDigits: coin.dec }) + " " + coin.id;
    $("#cryptoNet").textContent = coin.net;
    $("#cryptoAddr").value = coin.addr;
    drawQR($("#cryptoQr"), coin.addr + amt);
    startTimer($("#cryptoTimer"), 10 * 60, t => cryptoTimer = t, cryptoTimer);
  }

  // Cartões
  const BRANDS = [
    ["ELO", /^(4011|4312|4389|4514|4576|5041|5066|5067|509|6277|6362|6363|650|6516|6550)/],
    ["HIPERCARD", /^(606282|3841)/],
    ["AMEX", /^3[47]/],
    ["VISA", /^4/],
    ["MASTERCARD", /^(5[1-5]|2[2-7])/]
  ];
  const brandOf = n => (BRANDS.find(([, r]) => r.test(n)) || [""])[0];
  const luhn = n => {
    let s = 0, alt = false;
    for (let i = n.length - 1; i >= 0; i--) {
      let d = +n[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt;
    }
    return n.length >= 13 && s % 10 === 0;
  };

  $$("form[data-form='credito'], form[data-form='debito']").forEach(form => {
    const prev = {
      num: $("[data-pnum]", form), name: $("[data-pname]", form), exp: $("[data-pexp]", form), brand: $("[data-brand]", form)
    };
    const def = prev.brand.textContent;
    form.num.addEventListener("input", () => {
      const d = form.num.value.replace(/\D/g, "").slice(0, 19);
      form.num.value = d.replace(/(\d{4})(?=\d)/g, "$1 ");
      prev.num.textContent = (d + "•".repeat(Math.max(0, 16 - d.length))).replace(/(.{4})(?=.)/g, "$1 ");
      prev.brand.textContent = brandOf(d) || def;
    });
    form.name.addEventListener("input", () => prev.name.textContent = form.name.value.toUpperCase() || "NOME NO CARTÃO");
    form.exp.addEventListener("input", () => {
      const d = form.exp.value.replace(/\D/g, "").slice(0, 4);
      form.exp.value = d.length > 2 ? d.slice(0, 2) + "/" + d.slice(2) : d;
      prev.exp.textContent = form.exp.value || "MM/AA";
    });
    form.cvv.addEventListener("input", () => form.cvv.value = form.cvv.value.replace(/\D/g, ""));
    form.addEventListener("submit", e => {
      e.preventDefault();
      const err = $("[data-err]", form), n = form.num.value.replace(/\D/g, "");
      const [mm, yy] = form.exp.value.split("/").map(Number);
      const now = new Date(), expOk = mm >= 1 && mm <= 12 && yy >= 0 &&
        new Date(2000 + yy, mm, 0, 23, 59) >= now;
      if (!luhn(n)) return err.textContent = "Número de cartão inválido. (Teste: 4111 1111 1111 1111)";
      if (form.name.value.trim().length < 3) return err.textContent = "Informe o nome impresso no cartão.";
      if (!expOk) return err.textContent = "Validade inválida ou expirada.";
      if (!/^\d{3,4}$/.test(form.cvv.value)) return err.textContent = "CVV inválido.";
      err.textContent = "";
      const key = form.dataset.form, inst = key === "credito" ? +instSel.value : 1;
      process(key, { Bandeira: brandOf(n) || "—", Cartão: "•••• " + n.slice(-4), ...(inst > 1 ? { Parcelas: `${inst}x de ${brl(coTotal / inst)}` } : {}) });
      form.reset(); prev.num.textContent = "•••• •••• •••• ••••"; prev.name.textContent = "NOME NO CARTÃO"; prev.exp.textContent = "MM/AA"; prev.brand.textContent = def;
    });
  });

  // Boleto
  const bform = $("form[data-form='boleto']");
  bform.doc.addEventListener("input", () => {
    const d = bform.doc.value.replace(/\D/g, "").slice(0, 14);
    bform.doc.value = d.length <= 11
      ? d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2")
      : d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
  });
  bform.addEventListener("submit", e => {
    e.preventDefault();
    const err = $("[data-err]", bform), d = bform.doc.value.replace(/\D/g, "");
    if (bform.name.value.trim().length < 3) return err.textContent = "Informe o nome completo.";
    if (d.length !== 11 && d.length !== 14) return err.textContent = "CPF ou CNPJ inválido.";
    err.textContent = "";
    const cents = String(Math.round(coTotal * 100)).padStart(10, "0");
    const line = `34191.${rid(5)} ${rid(5)}.${rid(6)} ${rid(5)}.${rid(6)} ${rid(1)} ${rid(4)}${cents}`;
    $("#boletoLine").value = line;
    const bc = $("#barcode"); bc.innerHTML = "";
    const digits = line.replace(/\D/g, "");
    for (const ch of digits + digits.slice(0, 10)) {
      const w = (+ch % 3) + 1, gap = ((+ch + 1) % 2) + 1;
      bc.insertAdjacentHTML("beforeend", `<i style="width:${w}px;margin-right:${gap}px"></i>`);
    }
    $("#boletoOut").hidden = false;
    toast("Boleto gerado com sucesso!");
  });

  $$("[data-pay]").forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.pay;
    process(k, k === "cripto" ? { Moeda: coin.id, Rede: coin.net, Valor: $("#cryptoAmt").textContent } : { "ID Pix": $("#pixCode").value.slice(60, 85) + "…" });
  }));

  $$("[data-copy]").forEach(b => b.addEventListener("click", async () => {
    const v = document.getElementById(b.dataset.copy).value;
    try { await navigator.clipboard.writeText(v); } catch { document.getElementById(b.dataset.copy).select(); document.execCommand("copy"); }
    toast("Copiado para a área de transferência");
  }));

  /* ===== Modal de processamento ===== */
  const modal = $("#modal");
  function process(key, extra) {
    const r = calc(key, coTotal);
    modal.hidden = false;
    $("#mSpin").hidden = false; $("#mCheck").hidden = true; $("#mReceipt").hidden = true; $("#mClose").hidden = true;
    $("#mTitle").textContent = key === "cripto" ? "Aguardando confirmações na rede…" : "Processando pagamento…";
    $("#mText").textContent = "Analisando antifraude e autorizando a transação.";
    setTimeout(() => {
      $("#mSpin").hidden = true; $("#mCheck").hidden = false; $("#mClose").hidden = false;
      $("#mTitle").textContent = "Pagamento aprovado!";
      $("#mText").textContent = "Transação de demonstração concluída.";
      const rows = {
        Transação: "NX-" + rid(10, "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789"),
        Método: M[key].name, ...extra,
        "Total pago": brl(coTotal),
        "Taxa Nexo (lojista)": brl(r.fee),
        "Líquido p/ lojista": brl(r.net),
        Liquidação: M[key].settle
      };
      $("#mReceipt").innerHTML = Object.entries(rows).map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("");
      $("#mReceipt").hidden = false;
    }, 1800);
  }
  $("#mClose").addEventListener("click", () => modal.hidden = true);
  modal.addEventListener("click", e => { if (e.target === modal) modal.hidden = true; });
  document.addEventListener("keydown", e => { if (e.key === "Escape") modal.hidden = true; });

  let toastT;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2400);
  }

  $("#leadForm").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target;
    if (f.nome.value.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(f.email.value)) return toast("Preencha nome e e-mail válidos");
    toast(`Obrigado, ${f.nome.value.trim().split(" ")[0]}! Vamos criar sua conta…`);
    const q = new URLSearchParams({ nome: f.nome.value.trim(), email: f.email.value.trim() });
    setTimeout(() => location.href = "login.html?" + q + "#cadastro", 900);
  });

  /* ===== UI geral ===== */
  updateTotals();
  $("#year").textContent = new Date().getFullYear();
  const nav = $("#nav");
  addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 20), { passive: true });
  $("#burger").addEventListener("click", () => $("#navLinks").classList.toggle("open"));
  $$("#navLinks a").forEach(a => a.addEventListener("click", () => $("#navLinks").classList.remove("open")));

  const io = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
  }), { threshold: .12 });
  $$(".reveal").forEach(el => io.observe(el));

  $$("[data-count]").forEach(el => {
    const to = +el.dataset.count, dec = +(el.dataset.dec || 0), pre = el.dataset.prefix || "", suf = el.dataset.suffix || "";
    const t0 = performance.now();
    const step = t => {
      const p = Math.min(1, (t - t0) / 1600), e = 1 - Math.pow(1 - p, 3);
      el.textContent = pre + (to * e).toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

})();

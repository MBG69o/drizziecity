/* Nexo Solutions — login e cadastro (demonstração, 100% no navegador) */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const KEY = "nexo_session";
  const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

  // Já logado? vai direto para o painel
  if (localStorage.getItem(KEY) || sessionStorage.getItem(KEY)) { location.replace("painel.html"); return; }

  $("#year").textContent = new Date().getFullYear();

  let toastT;
  const toast = msg => { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600); };

  /* ===== Abas ===== */
  const tabs = $$(".auth-tabs button");
  function show(view) {
    tabs.forEach(b => b.classList.toggle("active", b.dataset.tab === view));
    $(".auth-tabs").classList.toggle("right", view === "cadastro");
    $$(".auth-form").forEach(f => f.hidden = f.dataset.view !== view);
    const first = $(`.auth-form[data-view="${view}"] input`); if (first) setTimeout(() => first.focus({ preventScroll: true }), 50);
    history.replaceState(null, "", location.search + (view === "cadastro" ? "#cadastro" : ""));
  }
  tabs.forEach(b => b.addEventListener("click", () => show(b.dataset.tab)));
  if (location.hash === "#cadastro") show("cadastro");

  // dados vindos do formulário da landing
  const qs = new URLSearchParams(location.search);
  if (qs.get("nome")) $("#signupForm").nome.value = qs.get("nome");
  if (qs.get("email")) { $("#signupForm").email.value = qs.get("email"); $("#loginForm").email.value = qs.get("email"); }

  /* ===== Mostrar senha ===== */
  $$(".eye").forEach(b => b.addEventListener("click", () => {
    const i = b.previousElementSibling; const show = i.type === "password";
    i.type = show ? "text" : "password"; b.classList.toggle("on", show);
    b.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");
  }));

  /* ===== Força da senha ===== */
  const sf = $("#signupForm");
  const score = v => [v.length >= 8, /[A-Z]/.test(v) && /[a-z]/.test(v), /\d/.test(v), /[^A-Za-z0-9]/.test(v)].filter(Boolean).length;
  sf.senha.addEventListener("input", () => {
    const s = sf.senha.value ? score(sf.senha.value) : 0;
    $$(".strength i").forEach((i, n) => i.classList.toggle("on", n < s));
    $(".strength").dataset.s = s;
    $("#strengthTxt").textContent = ["Use letras, números e símbolos.", "Senha fraca", "Senha razoável", "Senha boa", "Senha forte"][s];
  });
  sf.doc.addEventListener("input", () => {
    const d = sf.doc.value.replace(/\D/g, "").slice(0, 14);
    sf.doc.value = d.length <= 11
      ? d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2")
      : d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
  });

  /* ===== Sessão (sem senha) ===== */
  function enter(btn, session, remember) {
    btn.classList.add("loading"); btn.disabled = true;
    setTimeout(() => {
      (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify({ ...session, since: Date.now() }));
      btn.classList.remove("loading"); btn.classList.add("done");
      setTimeout(() => location.href = "painel.html", 450);
    }, 1100);
  }
  const nameFromEmail = e => e.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());

  const lf = $("#loginForm");
  lf.addEventListener("submit", e => {
    e.preventDefault();
    const err = $("[data-err]", lf);
    if (!validEmail(lf.email.value.trim())) return err.textContent = "Informe um e-mail válido.";
    if (lf.senha.value.length < 6) return err.textContent = "A senha deve ter ao menos 6 caracteres.";
    err.textContent = "";
    const email = lf.email.value.trim();
    enter($("button[type=submit]", lf), { email, name: nameFromEmail(email), store: "Minha Loja" }, lf.lembrar.checked);
  });
  $("#demoBtn").addEventListener("click", e => {
    lf.email.value = "demo@nexosolutions.com.br"; lf.senha.value = "demonstracao";
    enter(e.currentTarget, { email: lf.email.value, name: "Ana Demo", store: "Loja Exemplo", demo: true }, false);
  });
  $("#forgot").addEventListener("click", e => {
    e.preventDefault();
    if (!validEmail(lf.email.value.trim())) { lf.email.focus(); return toast("Digite seu e-mail acima para recuperar a senha"); }
    toast("Se o e-mail estiver cadastrado, você receberá um link de redefinição.");
  });

  sf.addEventListener("submit", e => {
    e.preventDefault();
    const err = $("[data-err]", sf), doc = sf.doc.value.replace(/\D/g, "");
    if (sf.nome.value.trim().length < 3) return err.textContent = "Informe seu nome completo.";
    if (sf.loja.value.trim().length < 2) return err.textContent = "Informe o nome da loja.";
    if (!validEmail(sf.email.value.trim())) return err.textContent = "Informe um e-mail válido.";
    if (doc.length !== 11 && doc.length !== 14) return err.textContent = "CPF ou CNPJ inválido.";
    if (sf.senha.value.length < 8 || score(sf.senha.value) < 2) return err.textContent = "Escolha uma senha mais forte (mín. 8 caracteres).";
    if (!sf.termos.checked) return err.textContent = "É preciso aceitar os termos de uso.";
    err.textContent = "";
    enter($("button[type=submit]", sf), { email: sf.email.value.trim(), name: sf.nome.value.trim(), store: sf.loja.value.trim(), fresh: true }, true);
  });

  /* ===== Cartão 3D segue o mouse ===== */
  const stack = $("#authStack"), tiles = $$("[data-par]");
  const cur = { x: 0, y: 0 }, tgt = { x: 0, y: 0, t: 0 };
  addEventListener("pointermove", e => { tgt.x = e.clientX / innerWidth * 2 - 1; tgt.y = e.clientY / innerHeight * 2 - 1; tgt.t = performance.now(); }, { passive: true });
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  (function loop(t) {
    let x = tgt.x, y = tgt.y;
    if (t - tgt.t > 2500) { x = Math.sin(t / 2200) * .5; y = Math.cos(t / 2600) * .35; }
    cur.x += (x - cur.x) * .07; cur.y += (y - cur.y) * .07;
    stack.style.setProperty("--ry", cur.x * 26 + "deg");
    stack.style.setProperty("--rx", -cur.y * 18 + "deg");
    stack.style.setProperty("--gx", 50 + cur.x * 50 + "%");
    stack.style.setProperty("--gy", 50 + cur.y * 50 + "%");
    tiles.forEach(el => el.style.transform = `translate3d(${cur.x * 26 * el.dataset.par}px, ${cur.y * 18 * el.dataset.par}px, 0)`);
    if (!reduce) requestAnimationFrame(loop);
  })(0);
  $(".pcard", stack).addEventListener("click", e => e.currentTarget.classList.toggle("flipped"));
})();

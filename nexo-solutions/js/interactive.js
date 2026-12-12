/* Nexo Solutions — cartões 3D e interações */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const lerp = (a, b, t) => a + (b - a) * t;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(pointer: fine)").matches;

  /* ===== Cartões 3D da landing ===== */
  const hero = $("#heroVisual"), stack = $("#cardStack");
  const cards = $$(".pcard", stack);
  const tiles = $$("[data-par]", hero);
  const mouse = { x: 0, y: 0, active: false, last: 0 };
  const cur = { rx: 0, ry: 0, gx: 30, gy: 20 };

  addEventListener("pointermove", e => {
    mouse.x = e.clientX / innerWidth * 2 - 1;   // -1 .. 1
    mouse.y = e.clientY / innerHeight * 2 - 1;
    mouse.active = true; mouse.last = performance.now();
  }, { passive: true });

  // giroscópio no celular (quando disponível sem permissão)
  addEventListener("deviceorientation", e => {
    if (e.gamma == null) return;
    mouse.x = Math.max(-1, Math.min(1, e.gamma / 30));
    mouse.y = Math.max(-1, Math.min(1, (e.beta - 40) / 30));
    mouse.active = true; mouse.last = performance.now();
  });

  let heroVisible = true;
  new IntersectionObserver(([en]) => heroVisible = en.isIntersecting).observe(hero);

  function loop(t) {
    if (heroVisible) {
      let tx = mouse.x, ty = mouse.y;
      // balanço automático quando o mouse está parado
      if (!mouse.active || t - mouse.last > 2500) {
        tx = Math.sin(t / 2200) * .55; ty = Math.cos(t / 2700) * .4;
      }
      const k = reduce ? 1 : .07;
      cur.ry = lerp(cur.ry, tx * 28, k);
      cur.rx = lerp(cur.rx, -ty * 20, k);
      cur.gx = lerp(cur.gx, 50 + tx * 50, k);
      cur.gy = lerp(cur.gy, 50 + ty * 50, k);
      stack.style.setProperty("--rx", cur.rx.toFixed(2) + "deg");
      stack.style.setProperty("--ry", cur.ry.toFixed(2) + "deg");
      stack.style.setProperty("--gx", cur.gx.toFixed(1) + "%");
      stack.style.setProperty("--gy", cur.gy.toFixed(1) + "%");
      tiles.forEach(el => {
        const f = +el.dataset.par;
        el.style.transform = `translate3d(${cur.ry * f}px, ${-cur.rx * f}px, 0)`;
      });
    }
    if (!reduce) requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // clique: traz o cartão para frente; clique no da frente: vira
  cards.forEach(card => {
    const act = () => {
      if (card.classList.contains("front-most") || cards.indexOf(card) === cards.length - 1 && !$(".front-most", stack)) {
        card.classList.toggle("flipped");
      } else {
        cards.forEach(c => { c.classList.remove("front-most"); if (c !== card) c.classList.remove("flipped"); });
        card.classList.add("front-most");
      }
    };
    card.addEventListener("click", act);
    card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); act(); } });
  });

  if (!finePointer) {
    const hint = $(".stack-hint", hero);
    if (hint) hint.lastChild.textContent = " Toque em um cartão para virar";
  }

  /* ===== Tilt + spotlight em cards ===== */
  function tilt(el, max = 10) {
    el.setAttribute("data-tilt", "");
    el.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.classList.add("tilting");
      el.style.transform = `perspective(900px) rotateX(${(.5 - y) * max}deg) rotateY(${(x - .5) * max}deg) translateZ(8px)`;
      el.style.setProperty("--mx", x * 100 + "%");
      el.style.setProperty("--my", y * 100 + "%");
    });
    el.addEventListener("pointerleave", () => { el.classList.remove("tilting"); el.style.transform = ""; });
  }
  $$(".method").forEach(el => tilt(el, 12));
  $$(".feature").forEach(el => tilt(el, 8));
  $$(".result-card, .compare").forEach(el => tilt(el, 4));

  /* ===== Métodos e tabela levam ao simulador ===== */
  const goSim = k => {
    const b = $(`#simMethods button[data-k="${k}"]`);
    if (b) b.click();
    $("#simulador").scrollIntoView({ behavior: "smooth" });
  };
  $$(".method").forEach(el => {
    el.insertAdjacentHTML("beforeend", '<span class="m-go">Simular →</span>');
    el.addEventListener("click", () => goSim(el.dataset.k));
  });
  $$("#feesBody tr").forEach(tr => tr.addEventListener("click", () => goSim(tr.dataset.k)));

  /* ===== Chips de valor rápido ===== */
  const amt = $("#simAmount");
  $("#simChips").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    amt.value = (+b.dataset.v).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
    amt.dispatchEvent(new Event("input"));
    $$("#simChips button").forEach(x => x.classList.toggle("active", x === b));
  });
  amt.addEventListener("keydown", () => $$("#simChips button").forEach(x => x.classList.remove("active")));

  /* ===== Mini-card do checkout: vira no CVV e inclina ===== */
  $$("form[data-form]").forEach(form => {
    const mc = $(".mini-card", form); if (!mc) return;
    const cvvOut = $("[data-pcvv]", mc);
    form.cvv.addEventListener("focus", () => mc.classList.add("flipped"));
    form.cvv.addEventListener("blur", () => mc.classList.remove("flipped"));
    form.cvv.addEventListener("input", () => cvvOut.textContent = form.cvv.value || "•••");
    form.addEventListener("reset", () => { cvvOut.textContent = "•••"; mc.classList.remove("flipped"); });
    mc.addEventListener("pointermove", e => {
      const r = mc.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      mc.style.transform = `rotateX(${(.5 - y) * 16}deg) rotateY(${(x - .5) * 22}deg)`;
      mc.style.setProperty("--gx", x * 100 + "%"); mc.style.setProperty("--gy", y * 100 + "%");
    });
    mc.addEventListener("pointerleave", () => mc.style.transform = "");
  });

  /* ===== Barra de progresso + nav ativa ===== */
  const bar = $("#progress");
  const onScroll = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${h > 0 ? scrollY / h : 0})`;
  };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  const links = $$("#navLinks a");
  const spy = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) links.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id));
  }), { rootMargin: "-45% 0px -50% 0px" });
  links.forEach(a => { const s = $(a.getAttribute("href")); if (s) spy.observe(s); });

  /* ===== Botões magnéticos + ripple ===== */
  $$(".hero-actions .btn, .nav-cta .btn, .cta-form .btn").forEach(btn => {
    btn.classList.add("magnetic");
    btn.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      const r = btn.getBoundingClientRect();
      btn.classList.add("pulling");
      btn.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .25}px, ${(e.clientY - r.top - r.height / 2) * .35}px)`;
    });
    btn.addEventListener("pointerleave", () => { btn.classList.remove("pulling"); btn.style.transform = ""; });
  });
  document.addEventListener("pointerdown", e => {
    const btn = e.target.closest(".btn"); if (!btn) return;
    const r = btn.getBoundingClientRect(), d = Math.max(r.width, r.height);
    const s = document.createElement("span");
    s.className = "ripple";
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    btn.appendChild(s); setTimeout(() => s.remove(), 650);
  });

  /* ===== Letras do título reagem ao mouse ===== */
  const h1 = $(".hero h1");
  if (h1 && !reduce) {
    h1.classList.add("split");
    const wrap = node => {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(word => {
            if (!word) return;
            if (/^\s+$/.test(word)) { frag.append(word); return; }
            const w = document.createElement("span"); w.style.whiteSpace = "nowrap"; w.style.display = "inline-block";
            [...word].forEach(c => { const s = document.createElement("span"); s.className = "ch"; s.textContent = c; w.append(s); });
            frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") wrap(n);
      });
    };
    wrap(h1);
  }

  /* ===== Cursor personalizado ===== */
  if (finePointer && !reduce) {
    const ring = $("#cursorRing"), dot = $("#cursorDot");
    const p = { x: innerWidth / 2, y: innerHeight / 2 }, r = { ...p };
    addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      p.x = e.clientX; p.y = e.clientY;
      document.body.classList.add("has-cursor");
      dot.style.transform = `translate(${p.x}px, ${p.y}px)`;
      const t = e.target;
      document.body.classList.toggle("cursor-text", !!t.closest("input:not([type=range]):not([type=checkbox]), textarea"));
      document.body.classList.toggle("cursor-hover", !!t.closest("a, button, select, summary, label, [data-tilt], .pcard, .mini-card, tr[data-k], input[type=range]"));
    }, { passive: true });
    document.addEventListener("mouseleave", () => document.body.classList.remove("has-cursor"));
    addEventListener("pointerdown", () => document.body.classList.add("cursor-down"));
    addEventListener("pointerup", () => document.body.classList.remove("cursor-down"));
    (function follow() {
      r.x = lerp(r.x, p.x, .18); r.y = lerp(r.y, p.y, .18);
      ring.style.transform = `translate(${r.x}px, ${r.y}px)`;
      requestAnimationFrame(follow);
    })();
  }
})();

/* Nexo Solutions — construtor de botão de pagamento */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  if (!$("#bPreview")) return;

  const state = { text: "Pagar com Nexo", value: 99.9, theme: "dark", radius: "999px", size: 1, icon: true, price: true };
  const SIZES = [{ l: "P", pad: "8px 16px", fs: 13 }, { l: "M", pad: "12px 22px", fs: 15 }, { l: "G", pad: "16px 30px", fs: 17 }];
  const THEMES = {
    dark: { bg: "#0A0A0A", color: "#FFFFFF", border: "#0A0A0A" },
    light: { bg: "#FFFFFF", color: "#0A0A0A", border: "#E2E2E2" },
    outline: { bg: "transparent", color: "currentColor", border: "currentColor" }
  };
  const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ICON = '<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-0.15em"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/></svg>';

  function style() {
    const t = THEMES[state.theme], z = SIZES[state.size];
    return `display:inline-flex;align-items:center;gap:8px;padding:${z.pad};font:600 ${z.fs}px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;` +
      `background:${t.bg};color:${t.color};border:1.5px solid ${t.border};border-radius:${state.radius};text-decoration:none;cursor:pointer`;
  }
  function label() {
    return (state.icon ? ICON : "") + `<span>${esc(state.text || "Pagar")}</span>` +
      (state.price ? `<span style="opacity:.6;font-weight:500">· ${brl(state.value)}</span>` : "");
  }
  function render() {
    const slug = "demo" + Math.round(state.value * 100).toString(36);
    const html = `<a href="https://pay.nexosolutions.com.br/l/${slug}" target="_blank" rel="noopener" style="${style()}">${label()}</a>`;
    $("#bPreview").innerHTML = `<a href="#" class="b-live" style="${style()}">${label()}</a>`;
    $("#bCode").textContent = html.replace(/ style="/, '\n   style="').replace(/;(?=[a-z-]+:)/g, ";\n          ").replace(/>(?=<svg|<span)/, ">\n  ").replace(/<\/a>$/, "\n</a>");
    $("#bSizeL").textContent = SIZES[state.size].l;
    $("#bSize").style.setProperty("--p", state.size * 50 + "%");
  }

  $("#bText").addEventListener("input", e => { state.text = e.target.value; render(); });
  $("#bValue").addEventListener("input", e => {
    const d = e.target.value.replace(/\D/g, "").slice(0, 9);
    state.value = parseInt(d || "0", 10) / 100;
    e.target.value = state.value.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
    render();
  });
  [["#bTheme", "theme"], ["#bShape", "radius"]].forEach(([sel, key]) => $(sel).addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    state[key] = b.dataset.v; $$(sel + " button").forEach(x => x.classList.toggle("active", x === b)); render();
  }));
  $("#bSize").addEventListener("input", e => { state.size = +e.target.value; render(); });
  $("#bIcon").addEventListener("change", e => { state.icon = e.target.checked; render(); });
  $("#bPrice").addEventListener("change", e => { state.price = e.target.checked; render(); });
  $("#bBg").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    $$("#bBg button").forEach(x => x.classList.toggle("active", x === b));
    $("#bStage").classList.toggle("dark", b.dataset.v === "dark");
  });
  $("#bPreview").addEventListener("click", e => {
    e.preventDefault();
    const a = e.target.closest(".b-live"); if (!a) return;
    a.animate([{ transform: "scale(1)" }, { transform: "scale(.94)" }, { transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
    showToast("No seu site, este botão abre o checkout Nexo de " + brl(state.value));
  });
  $("#bCopy").addEventListener("click", async () => {
    const code = $("#bCode").textContent;
    try { await navigator.clipboard.writeText(code); } catch { const t = Object.assign(document.createElement("textarea"), { value: code }); document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); }
    showToast("Código copiado! Cole no HTML do seu site.");
  });
  function showToast(msg) {
    const t = $("#toast"); if (!t) return;
    t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 2600);
  }
  render();
})();

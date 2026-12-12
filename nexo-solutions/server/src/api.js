import express from "express";
import path from "node:path";
import { existsSync } from "node:fs";
import { ROOT } from "./config.js";
import { analisar } from "./filter.js";
import { StoreError } from "./store.js";
import { WalletError } from "./wallet.js";
import { OrderError } from "./orders.js";
import { verifyWebhookSignature } from "./mercadopago.js";

/** Limite simples de requisições por IP/rota (memória). */
function rateLimit({ windowMs, max, key = req => req.ip }) {
  const hits = new Map();
  setInterval(() => { const t = Date.now(); for (const [k, v] of hits) if (v.reset < t) hits.delete(k); }, windowMs).unref();
  return (req, res, next) => {
    const k = key(req), t = Date.now();
    let h = hits.get(k);
    if (!h || h.reset < t) hits.set(k, (h = { n: 0, reset: t + windowMs }));
    if (++h.n > max) return res.status(429).json({ error: "muitas_tentativas", message: "Muitas tentativas. Aguarde alguns minutos." });
    next();
  };
}

export function createApi({ db, config, store, wallet, orders, bot = null }) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin" });
    next();
  });
  app.use("/api", express.json({ limit: "100kb" }));

  const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const auth = (req, res, next) => {
    const token = (req.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const u = store.userByToken(token);
    if (!u) return res.status(401).json({ error: "nao_autenticado", message: "Faça login novamente." });
    req.user = u; req.token = token;
    next();
  };
  const admin = (req, res, next) => config.adminEmails.includes(req.user.email.toLowerCase())
    ? next() : res.status(403).json({ error: "proibido", message: "Apenas administradores." });

  /* ---------- público ---------- */
  app.get("/api/config", (req, res) => res.json({
    taxaPixPercent: config.taxaPixPercent,
    liberacaoHoras: config.liberacaoHoras,
    saqueMinimoCents: config.saqueMinimoCents,
    saqueMaximoDiaCents: config.saqueMaximoDiaCents,
    trocaChaveBloqueioHoras: config.trocaChaveBloqueioHoras,
    botInvite: config.discordClientId
      ? `https://discord.com/oauth2/authorize?client_id=${config.discordClientId}&scope=bot%20applications.commands&permissions=117760`
      : null,
    botOnline: !!bot?.isReady?.()
  }));
  app.post("/api/filtro", rateLimit({ windowMs: 60e3, max: 120 }), (req, res) => res.json(analisar(String(req.body?.texto || "").slice(0, 5000))));

  /* ---------- contas ---------- */
  const authLimit = rateLimit({ windowMs: 15 * 60e3, max: 20 });
  app.post("/api/auth/register", authLimit, wrap(async (req, res) => res.status(201).json(await store.register(req.body || {}))));
  app.post("/api/auth/login", authLimit, wrap(async (req, res) => res.json(await store.login(req.body || {}))));
  app.post("/api/auth/logout", auth, (req, res) => { store.logout(req.token); res.json({ ok: true }); });
  app.get("/api/me", auth, (req, res) => res.json(store.publicUser(req.user.id)));

  /* ---------- produtos ---------- */
  app.get("/api/products", auth, (req, res) => res.json(store.listProducts(req.user.id)));
  app.post("/api/products", auth, (req, res) => { const p = store.createProduct(req.user.id, req.body || {}); bot?.refreshStorefronts(req.user.id); res.status(201).json(p); });
  app.put("/api/products/:id", auth, (req, res) => { const p = store.updateProduct(req.user.id, req.params.id, req.body || {}); bot?.refreshStorefronts(req.user.id); res.json(p); });
  app.delete("/api/products/:id", auth, (req, res) => { store.deleteProduct(req.user.id, req.params.id); bot?.refreshStorefronts(req.user.id); res.json({ ok: true }); });
  app.post("/api/products/:id/stock", auth, (req, res) => { const r = store.addStock(req.user.id, req.params.id, req.body?.linhas); bot?.refreshStorefronts(req.user.id); res.json(r); });
  app.delete("/api/products/:id/stock", auth, (req, res) => { const r = store.clearStock(req.user.id, req.params.id); bot?.refreshStorefronts(req.user.id); res.json(r); });

  /* ---------- mensagem de vendas ---------- */
  app.get("/api/message", auth, (req, res) => res.json(store.getMessage(req.user.id)));
  app.put("/api/message", auth, (req, res) => { const m = store.setMessage(req.user.id, req.body || {}); bot?.refreshStorefronts(req.user.id); res.json(m); });

  /* ---------- vendas / faturamento ---------- */
  app.get("/api/sales", auth, (req, res) => res.json({ ...orders.salesByDay(req.user.id, Number(req.query.days) || 7), top: orders.topProducts(req.user.id, Number(req.query.days) || 30) }));
  app.get("/api/orders", auth, (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    res.json(db.prepare(`SELECT id, product_name, buyer_tag, amount_cents, fee_cents, status, created_at, paid_at, delivered_at, delivery_failed
      FROM orders WHERE user_id = ? AND status <> 'cancelado' ORDER BY created_at DESC LIMIT ?`).all(req.user.id, limit));
  });

  /* ---------- carteira ---------- */
  app.get("/api/wallet", auth, (req, res) => res.json({
    ...wallet.balances(req.user.id),
    extrato: wallet.statement(req.user.id, 30),
    saques: db.prepare("SELECT id, amount_cents, pix_key, status, requested_via, requested_at, processed_at, note FROM withdrawals WHERE user_id = ? ORDER BY id DESC LIMIT 20").all(req.user.id)
  }));
  app.put("/api/pix-key", auth, rateLimit({ windowMs: 15 * 60e3, max: 10, key: req => "pix" + req.user.id }), wrap(async (req, res) => res.json(await store.setPixKey(req.user.id, req.body || {}))));
  app.post("/api/withdrawals", auth, rateLimit({ windowMs: 60e3, max: 5, key: req => "saque" + req.user.id }), (req, res) => {
    const w = wallet.requestWithdrawal(req.user.id, Number(req.body?.amountCents), "site");
    bot?.notifyAdmins?.(`💸 Novo saque #${w.id} de ${req.user.store}: R$ ${(w.amount_cents / 100).toFixed(2)}`);
    res.status(201).json(w);
  });

  /* ---------- Discord ---------- */
  app.post("/api/discord/link-code", auth, (req, res) => res.json(store.createLinkCode(req.user.id)));
  app.delete("/api/discord/guilds/:id", auth, (req, res) => { store.unlinkGuild(req.user.id, req.params.id); res.json({ ok: true }); });

  /* ---------- administração ---------- */
  app.get("/api/admin/withdrawals", auth, admin, (req, res) => res.json({
    custodia: wallet.custody(),
    saques: db.prepare(`SELECT w.*, u.store, u.email, u.name FROM withdrawals w JOIN users u ON u.id = w.user_id
      ORDER BY (w.status = 'pendente') DESC, w.id DESC LIMIT 100`).all()
  }));
  const brl = c => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  app.post("/api/admin/withdrawals/:id/pay", auth, admin, (req, res) => {
    const w = wallet.markPaid(Number(req.params.id), req.user.email, req.body?.note);
    bot?.notifyUser?.(w.user_id, `✅ Seu saque #${w.id} de ${brl(w.amount_cents)} foi pago na sua chave Pix.`);
    res.json(w);
  });
  app.post("/api/admin/withdrawals/:id/reject", auth, admin, (req, res) => {
    const w = wallet.reject(Number(req.params.id), req.user.email, req.body?.note);
    bot?.notifyUser?.(w.user_id, `↩ Seu saque #${w.id} de ${brl(w.amount_cents)} foi recusado e o valor voltou para a carteira.${w.note ? " Motivo: " + w.note : ""}`);
    res.json(w);
  });

  /* ---------- webhook do Mercado Pago ---------- */
  app.post("/api/webhooks/mercadopago", rateLimit({ windowMs: 60e3, max: 600 }), wrap(async (req, res) => {
    const body = req.body || {};
    const dataId = req.query["data.id"] || body?.data?.id || (req.query.topic === "payment" ? req.query.id : null);
    const type = req.query.type || body.type || req.query.topic;
    const sig = verifyWebhookSignature({ secret: config.mpWebhookSecret, xSignature: req.get("x-signature"), xRequestId: req.get("x-request-id"), dataId });
    if (!sig.ok) return res.status(401).json({ error: sig.reason });
    if (type === "payment" && dataId && /^\d+$/.test(String(dataId))) {
      // nunca confia no corpo do webhook: busca o pagamento direto na API
      await orders.syncPayment(String(dataId)).catch(e => console.error("webhook", dataId, e.message));
    }
    res.json({ ok: true });
  }));

  app.use("/api", (req, res) => res.status(404).json({ error: "nao_encontrado" }));

  /* ---------- site estático (somente a pasta do site; nunca a pasta server/) ---------- */
  const site = path.resolve(ROOT, "..");
  app.get("/js/filtro.js", (req, res) => res.type("application/javascript").sendFile(path.join(ROOT, "src", "filter.js")));
  for (const dir of ["css", "js", "img", "assets"]) if (existsSync(path.join(site, dir))) app.use("/" + dir, express.static(path.join(site, dir), { dotfiles: "deny" }));
  app.get(/^\/([a-z0-9-]+\.html)?$/i, (req, res, next) => {
    const f = path.join(site, req.params[0] || "index.html");
    existsSync(f) ? res.sendFile(f) : next();
  });

  /* ---------- erros ---------- */
  app.use((err, req, res, next) => {
    if (err instanceof StoreError || err instanceof WalletError || err instanceof OrderError)
      return res.status(err.code === "nao_encontrado" ? 404 : 400).json({ error: err.code, message: err.message, problemas: err.problemas });
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "json_invalido" });
    console.error(err);
    res.status(500).json({ error: "erro_interno", message: "Erro interno. Tente novamente." });
  });
  return app;
}

import crypto from "node:crypto";
import { startOfDayBR } from "./wallet.js";

/**
 * Pedidos feitos pelo Discord.
 * Segurança: o preço SEMPRE vem do banco (nunca do Discord); o pagamento SEMPRE é conferido
 * direto na API do Mercado Pago (status, valor, moeda e referência) antes de entrar na carteira.
 */
export class OrderError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export function createOrders({ db, mp, wallet, config, onPaid = async () => {} }) {
  const now = () => Date.now();
  const feeOf = cents => Math.round(cents * config.taxaPixPercent / 100);
  const handlers = { onPaid };

  function storeForGuild(guildId) {
    return db.prepare("SELECT g.*, u.store, u.name FROM guilds g JOIN users u ON u.id = g.user_id WHERE g.guild_id = ?").get(guildId);
  }

  function freeStock(productId) {
    return db.prepare("SELECT COUNT(*) AS n FROM stock_items WHERE product_id = ? AND order_id IS NULL").get(productId).n;
  }

  async function create({ guildId, channelId, productId, buyerId, buyerTag, email }) {
    const g = storeForGuild(guildId);
    if (!g) throw new OrderError("loja_nao_vinculada", "Este servidor não está vinculado a uma loja Nexo.");
    const p = db.prepare("SELECT * FROM products WHERE id = ? AND user_id = ? AND active = 1").get(productId, g.user_id);
    if (!p) throw new OrderError("produto_indisponivel", "Produto indisponível.");
    if (p.delivery_mode === "estoque" && freeStock(p.id) < 1) throw new OrderError("sem_estoque", "Produto esgotado no momento.");
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(email || "")) throw new OrderError("email_invalido", "E-mail inválido.");

    const recent = db.prepare("SELECT COUNT(*) AS n FROM orders WHERE buyer_discord_id = ? AND status = 'pendente' AND created_at > ?").get(buyerId, now() - 30 * 60e3).n;
    if (recent >= 3) throw new OrderError("muitos_pedidos", "Você já tem 3 pagamentos em aberto. Pague ou aguarde expirarem.");

    const id = "NX" + crypto.randomBytes(8).toString("hex").toUpperCase();
    const at = now();
    const expiresAt = at + config.pedidoExpiraMin * 60e3;
    const fee = feeOf(p.price_cents);
    db.prepare(`INSERT INTO orders (id, user_id, product_id, product_name, guild_id, channel_id, buyer_discord_id, buyer_tag, buyer_email,
      amount_cents, fee_cents, expires_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, g.user_id, p.id, p.name, guildId, channelId || null, buyerId, buyerTag || null, email, p.price_cents, fee, expiresAt, at);

    try {
      const pay = await mp.createPixPayment({
        amountCents: p.price_cents,
        description: `${g.store} — ${p.name}`,
        email,
        externalReference: id,
        notificationUrl: config.publicUrl ? `${config.publicUrl}/api/webhooks/mercadopago` : undefined,
        expiresAt
      });
      db.prepare("UPDATE orders SET mp_payment_id = ?, qr_code = ? WHERE id = ?").run(pay.id, pay.qrCode || null, id);
      return { order: get(id), qrCode: pay.qrCode, qrCodeBase64: pay.qrCodeBase64, ticketUrl: pay.ticketUrl };
    } catch (e) {
      db.prepare("UPDATE orders SET status = 'cancelado' WHERE id = ?").run(id);
      throw new OrderError("mp_erro", "Não foi possível gerar o Pix agora. Tente novamente em instantes.");
    }
  }

  const get = id => db.prepare("SELECT * FROM orders WHERE id = ?").get(id);

  /**
   * Processa um pagamento: busca na API do Mercado Pago e aplica o resultado.
   * Pode ser chamado várias vezes para o mesmo pagamento (webhook repetido, polling, botão "Já paguei") — é idempotente.
   */
  async function syncPayment(paymentId) {
    const pay = await mp.getPayment(paymentId);
    const order = pay.external_reference ? get(String(pay.external_reference)) : null;
    if (!order) return { ok: false, reason: "pedido_desconhecido" };
    if (order.mp_payment_id && order.mp_payment_id !== String(pay.id)) return { ok: false, reason: "pagamento_nao_confere" };

    if (pay.status === "approved") {
      const cents = Math.round(Number(pay.transaction_amount) * 100);
      if (pay.currency_id !== "BRL" || cents !== order.amount_cents) {
        db.audit(order.user_id, "pagamento_valor_divergente", { order: order.id, payment: pay.id, cents, esperado: order.amount_cents });
        return { ok: false, reason: "valor_divergente" };
      }
      let newly = false;
      db.tx(() => {
        const cur = get(order.id);
        if (cur.status === "pago" || cur.status === "reembolsado") return;
        const at = now();
        db.prepare("UPDATE orders SET status = 'pago', paid_at = ?, mp_payment_id = ? WHERE id = ?").run(at, String(pay.id), order.id);
        wallet.creditSale({ userId: order.user_id, orderId: order.id, paymentId: String(pay.id), netCents: order.amount_cents - order.fee_cents, at });
        const p = db.prepare("SELECT * FROM products WHERE id = ?").get(order.product_id);
        let content = p?.delivery_text || "";
        if (p?.delivery_mode === "estoque") {
          const item = db.prepare("SELECT id, content FROM stock_items WHERE product_id = ? AND order_id IS NULL ORDER BY id LIMIT 1").get(p.id);
          if (item) {
            db.prepare("UPDATE stock_items SET order_id = ? WHERE id = ?").run(order.id, item.id);
            content = item.content + (p.delivery_text ? "\n\n" + p.delivery_text : "");
          } else {
            content = "⚠ O estoque acabou antes da confirmação. O vendedor foi avisado e vai entregar manualmente.";
            db.prepare("UPDATE orders SET delivery_failed = 1 WHERE id = ?").run(order.id);
          }
        }
        db.prepare("UPDATE orders SET delivered_content = ? WHERE id = ?").run(content || "Pagamento confirmado! O vendedor entrará em contato para a entrega.", order.id);
        newly = true;
      });
      const fresh = get(order.id);
      if (newly) await handlers.onPaid(fresh).catch(e => console.error("Falha na entrega", order.id, e.message));
      return { ok: true, status: fresh.status, newly, order: fresh };
    }

    if (["refunded", "charged_back"].includes(pay.status)) {
      db.tx(() => {
        const cur = get(order.id);
        if (cur.status !== "pago") return;
        db.prepare("UPDATE orders SET status = 'reembolsado' WHERE id = ?").run(order.id);
        wallet.debitRefund({ userId: order.user_id, orderId: order.id, paymentId: String(pay.id), netCents: order.amount_cents - order.fee_cents });
      });
      return { ok: true, status: "reembolsado" };
    }

    if (["cancelled", "rejected"].includes(pay.status) && order.status === "pendente") {
      db.prepare("UPDATE orders SET status = 'cancelado' WHERE id = ? AND status = 'pendente'").run(order.id);
      return { ok: true, status: "cancelado" };
    }
    return { ok: true, status: order.status, mpStatus: pay.status };
  }

  function markDelivered(id, failed = false) {
    db.prepare("UPDATE orders SET delivered_at = ?, delivery_failed = ? WHERE id = ?").run(now(), failed ? 1 : 0, id);
  }

  /** Pedidos pendentes: consulta o Mercado Pago (caso o webhook não chegue) e expira os vencidos. */
  async function poll() {
    const at = now();
    const pend = db.prepare("SELECT id, mp_payment_id, expires_at FROM orders WHERE status = 'pendente' AND mp_payment_id IS NOT NULL AND created_at > ?").all(at - 2 * 864e5);
    for (const o of pend) {
      try { await syncPayment(o.mp_payment_id); } catch (e) { /* tenta de novo no próximo ciclo */ }
    }
    // só expira depois de 10 min de folga, e o pagamento ainda é conferido no próximo ciclo
    db.prepare("UPDATE orders SET status = 'expirado' WHERE status = 'pendente' AND expires_at < ?").run(at - 10 * 60e3);
  }

  /** Faturamento por dia (horário de Brasília) dos últimos N dias. */
  function salesByDay(userId, days = 7) {
    days = Math.min(Math.max(1, Math.floor(days) || 7), 365);
    const today = startOfDayBR(now());
    const from = today - (days - 1) * 864e5;
    const rows = db.prepare(`SELECT paid_at, amount_cents, fee_cents, status FROM orders
      WHERE user_id = ? AND status IN ('pago','reembolsado') AND paid_at >= ?`).all(userId, from);
    const out = [];
    for (let i = 0; i < days; i++) out.push({ dia: new Date(from + i * 864e5 + 3 * 3600e3).toISOString().slice(0, 10), vendas: 0, brutoCents: 0, taxaCents: 0, liquidoCents: 0, reembolsos: 0 });
    for (const r of rows) {
      const d = out[Math.floor((startOfDayBR(r.paid_at) - from) / 864e5)];
      if (!d) continue;
      if (r.status === "reembolsado") { d.reembolsos++; continue; }
      d.vendas++; d.brutoCents += r.amount_cents; d.taxaCents += r.fee_cents; d.liquidoCents += r.amount_cents - r.fee_cents;
    }
    const total = out.reduce((a, d) => ({ vendas: a.vendas + d.vendas, brutoCents: a.brutoCents + d.brutoCents, taxaCents: a.taxaCents + d.taxaCents, liquidoCents: a.liquidoCents + d.liquidoCents }), { vendas: 0, brutoCents: 0, taxaCents: 0, liquidoCents: 0 });
    return { dias: out, total };
  }

  function topProducts(userId, days = 30) {
    return db.prepare(`SELECT product_name AS nome, COUNT(*) AS vendas, SUM(amount_cents) AS brutoCents FROM orders
      WHERE user_id = ? AND status = 'pago' AND paid_at >= ? GROUP BY product_id ORDER BY brutoCents DESC LIMIT 5`).all(userId, now() - days * 864e5);
  }

  function purchasesOf(buyerId, limit = 10) {
    return db.prepare("SELECT id, product_name, amount_cents, status, paid_at, delivered_content FROM orders WHERE buyer_discord_id = ? AND status IN ('pago','reembolsado') ORDER BY paid_at DESC LIMIT ?").all(buyerId, limit);
  }

  return { create, get, syncPayment, markDelivered, poll, salesByDay, topProducts, purchasesOf, freeStock, storeForGuild, feeOf, setOnPaid: fn => (handlers.onPaid = fn) };
}

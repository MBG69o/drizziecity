import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { openDb } from "../src/db.js";
import { createWallet } from "../src/wallet.js";
import { createOrders } from "../src/orders.js";
import { verifyWebhookSignature } from "../src/mercadopago.js";

const config = { taxaPixPercent: 0.99, liberacaoHoras: 24, saqueMinimoCents: 1000, saqueMaximoDiaCents: 500000, pedidoExpiraMin: 30, publicUrl: "" };

function setup() {
  const db = openDb(":memory:");
  const wallet = createWallet(db, config);
  const payments = new Map();
  let seq = 1000;
  const mp = {
    async createPixPayment({ amountCents, externalReference }) {
      const id = String(++seq);
      payments.set(id, { id, status: "pending", transaction_amount: amountCents / 100, currency_id: "BRL", external_reference: externalReference });
      return { id, status: "pending", qrCode: "00020126PIX" + id, qrCodeBase64: "" };
    },
    async getPayment(id) { const p = payments.get(String(id)); if (!p) throw new Error("404"); return { ...p }; }
  };
  const delivered = [];
  const orders = createOrders({ db, mp, wallet, config, onPaid: async o => delivered.push(o.id) });
  const mkUser = (email, pix = "chave@pix.com") => {
    const id = Number(db.prepare("INSERT INTO users (email, name, store, pass_hash, pix_key, pix_key_type, created_at) VALUES (?,?,?,?,?,?,?)")
      .run(email, "Fulano", "Loja " + email, "x", pix, pix ? "email" : null, Date.now()).lastInsertRowid);
    const guild = "g" + id;
    db.prepare("INSERT INTO guilds (guild_id, user_id, owner_discord_id, linked_at) VALUES (?,?,?,?)").run(guild, id, "owner" + id, Date.now());
    const prod = Number(db.prepare("INSERT INTO products (user_id, name, price_cents, delivery_text, created_at) VALUES (?,?,?,?,?)")
      .run(id, "Produto", 10000, "Seu código: ABC", Date.now()).lastInsertRowid);
    return { id, guild, prod };
  };
  const approve = id => { payments.get(id).status = "approved"; };
  return { db, wallet, orders, mp, payments, mkUser, approve, delivered };
}

async function sell(s, u, buyer = "b1") {
  const { order } = await s.orders.create({ guildId: u.guild, productId: u.prod, buyerId: buyer, email: "c@x.com" });
  s.approve(order.mp_payment_id);
  return s.orders.syncPayment(order.mp_payment_id);
}

// simula a liberação do saldo (passa o período de segurança) — só nos testes
const release = (db, userId) => {
  db.exec("DROP TRIGGER ledger_immutable_upd");
  db.prepare("UPDATE ledger SET available_at = 0 WHERE user_id = ?").run(userId);
  db.exec("CREATE TRIGGER ledger_immutable_upd BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'livro_caixa_imutavel'); END;");
};

test("venda aprovada credita o líquido uma única vez (webhook repetido)", async () => {
  const s = setup(); const u = s.mkUser("a@a.com");
  const r = await sell(s, u);
  assert.equal(r.newly, true);
  const again = await s.orders.syncPayment(r.order.mp_payment_id);
  assert.equal(again.newly, false);
  await s.orders.syncPayment(r.order.mp_payment_id);
  const b = s.wallet.balances(u.id);
  assert.equal(b.available, 0);                // ainda no período de segurança
  assert.equal(b.pending, 10000 - 99);         // R$ 100,00 − 0,99%
  assert.deepEqual(s.delivered, [r.order.id]); // entregue uma vez só
});

test("pagamento com valor diferente do pedido não credita", async () => {
  const s = setup(); const u = s.mkUser("a@a.com");
  const { order } = await s.orders.create({ guildId: u.guild, productId: u.prod, buyerId: "b", email: "c@x.com" });
  Object.assign(s.payments.get(order.mp_payment_id), { status: "approved", transaction_amount: 1 });
  const r = await s.orders.syncPayment(order.mp_payment_id);
  assert.equal(r.reason, "valor_divergente");
  assert.equal(s.wallet.balances(u.id).pending, 0);
});

test("não deixa sacar saldo ainda bloqueado nem mais do que vendeu", async () => {
  const s = setup(); const u = s.mkUser("a@a.com");
  await sell(s, u);
  assert.throws(() => s.wallet.requestWithdrawal(u.id, 5000, "web"), { code: "saldo_insuficiente" });
  release(s.db, u.id);
  assert.throws(() => s.wallet.requestWithdrawal(u.id, 9902, "web"), { code: "saldo_insuficiente" });
  const w = s.wallet.requestWithdrawal(u.id, 9901, "web");
  assert.equal(w.status, "pendente");
  assert.equal(s.wallet.balances(u.id).available, 0);
});

test("não consegue sacar o dinheiro de outro lojista", async () => {
  const s = setup(); const rico = s.mkUser("rico@a.com"); const golpista = s.mkUser("g@a.com");
  for (let i = 0; i < 5; i++) await sell(s, rico, "b" + i);
  release(s.db, rico.id);
  assert.equal(s.wallet.balances(golpista.id).available, 0);
  assert.throws(() => s.wallet.requestWithdrawal(golpista.id, 1000, "discord"), { code: "saldo_insuficiente" });
  // mesmo burlando o código e inserindo direto no banco, o gatilho recusa
  assert.throws(() => s.db.prepare("INSERT INTO ledger (user_id, type, amount_cents, available_at, created_at) VALUES (?, 'saque', -1000, 0, ?)").run(golpista.id, Date.now()), /saldo_insuficiente/);
});

test("pedidos simultâneos de saque não sacam o mesmo saldo duas vezes", async () => {
  const s = setup(); const u = s.mkUser("a@a.com");
  await sell(s, u); release(s.db, u.id);
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => Promise.resolve().then(() => s.wallet.requestWithdrawal(u.id, 9000, "discord"))));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
});

test("duas conexões no mesmo banco: o segundo saque é barrado", async () => {
  const file = `/tmp/nexo-test-${crypto.randomUUID()}.db`;
  const db1 = openDb(file), db2 = openDb(file);
  const w1 = createWallet(db1, config), w2 = createWallet(db2, config);
  const uid = Number(db1.prepare("INSERT INTO users (email, name, store, pass_hash, pix_key, pix_key_type, created_at) VALUES ('x@x','x','x','x','k','email',0)").run().lastInsertRowid);
  db1.prepare("INSERT INTO ledger (user_id, type, amount_cents, uniq, available_at, created_at) VALUES (?, 'venda', 5000, 'v1', 0, 0)").run(uid);
  w1.requestWithdrawal(uid, 5000, "web");
  db1.prepare("UPDATE withdrawals SET status='pago'").run(); // libera a regra de "um pendente por vez"
  assert.throws(() => w2.requestWithdrawal(uid, 5000, "discord"), { code: "saldo_insuficiente" });
});

test("valor mínimo, chave Pix obrigatória e um saque pendente por vez", async () => {
  const s = setup(); const u = s.mkUser("a@a.com"); const semChave = s.mkUser("b@b.com", null);
  await sell(s, u); await sell(s, u, "b2"); release(s.db, u.id);
  assert.throws(() => s.wallet.requestWithdrawal(u.id, 500, "web"), { code: "valor_minimo" });
  assert.throws(() => s.wallet.requestWithdrawal(u.id, 10.5, "web"), { code: "valor_invalido" });
  assert.throws(() => s.wallet.requestWithdrawal(u.id, -100, "web"), { code: "valor_invalido" });
  assert.throws(() => s.wallet.requestWithdrawal(semChave.id, 1000, "web"), { code: "sem_chave" });
  s.wallet.requestWithdrawal(u.id, 1000, "web");
  assert.throws(() => s.wallet.requestWithdrawal(u.id, 1000, "web"), { code: "saque_pendente" });
});

test("saque recusado devolve o saldo; pago não pode ser processado de novo", async () => {
  const s = setup(); const u = s.mkUser("a@a.com");
  await sell(s, u); release(s.db, u.id);
  const w = s.wallet.requestWithdrawal(u.id, 5000, "web");
  s.wallet.reject(w.id, "admin", "dados errados");
  assert.equal(s.wallet.balances(u.id).available, 9901);
  assert.throws(() => s.wallet.reject(w.id, "admin"), { code: "ja_processado" });
  const w2 = s.wallet.requestWithdrawal(u.id, 9901, "web");
  s.wallet.markPaid(w2.id, "admin");
  assert.throws(() => s.wallet.reject(w2.id, "admin"), { code: "ja_processado" });
  assert.equal(s.wallet.balances(u.id).available, 0);
});

test("reembolso/chargeback debita a carteira", async () => {
  const s = setup(); const u = s.mkUser("a@a.com");
  const r = await sell(s, u);
  s.payments.get(r.order.mp_payment_id).status = "refunded";
  await s.orders.syncPayment(r.order.mp_payment_id);
  await s.orders.syncPayment(r.order.mp_payment_id);
  const b = s.wallet.balances(u.id);
  assert.equal(b.available + b.pending, 0);
});

test("trocar a chave Pix bloqueia saques por 24h", async () => {
  const s = setup(); const u = s.mkUser("a@a.com");
  await sell(s, u); release(s.db, u.id);
  s.db.prepare("UPDATE users SET pix_key = 'golpista@x.com', pix_key_changed_at = ? WHERE id = ?").run(Date.now(), u.id);
  assert.throws(() => s.wallet.requestWithdrawal(u.id, 1000, "discord"), { code: "chave_recente" });
});

test("o livro-caixa não pode ser alterado nem apagado", async () => {
  const s = setup(); const u = s.mkUser("a@a.com");
  await sell(s, u);
  assert.throws(() => s.db.prepare("UPDATE ledger SET amount_cents = 99999999").run(), /imutavel/);
  assert.throws(() => s.db.prepare("DELETE FROM ledger").run(), /imutavel/);
});

test("faturamento por dia e estoque", async () => {
  const s = setup(); const u = s.mkUser("a@a.com");
  await sell(s, u); await sell(s, u, "b2");
  const f = s.orders.salesByDay(u.id, 7);
  assert.equal(f.dias.length, 7);
  assert.equal(f.total.vendas, 2);
  assert.equal(f.total.brutoCents, 20000);
  assert.equal(f.dias.at(-1).vendas, 2);

  const p = Number(s.db.prepare("INSERT INTO products (user_id, name, price_cents, delivery_mode, created_at) VALUES (?,?,?,?,?)").run(u.id, "Key", 500, "estoque", 0).lastInsertRowid);
  await assert.rejects(s.orders.create({ guildId: u.guild, productId: p, buyerId: "z", email: "c@x.com" }), { code: "sem_estoque" });
  s.db.prepare("INSERT INTO stock_items (product_id, content) VALUES (?, 'KEY-1')").run(p);
  const { order } = await s.orders.create({ guildId: u.guild, productId: p, buyerId: "z", email: "c@x.com" });
  s.approve(order.mp_payment_id);
  const r = await s.orders.syncPayment(order.mp_payment_id);
  assert.match(r.order.delivered_content, /KEY-1/);
  assert.equal(s.orders.freeStock(p), 0);
});

test("produto de outra loja não pode ser vendido no servidor errado", async () => {
  const s = setup(); const a = s.mkUser("a@a.com"); const b = s.mkUser("b@b.com");
  await assert.rejects(s.orders.create({ guildId: a.guild, productId: b.prod, buyerId: "x", email: "c@x.com" }), { code: "produto_indisponivel" });
});

test("assinatura do webhook do Mercado Pago", () => {
  const secret = "segredo", ts = String(Date.now()), xRequestId = "req-1", dataId = "123";
  const v1 = crypto.createHmac("sha256", secret).update(`id:${dataId};request-id:${xRequestId};ts:${ts};`).digest("hex");
  assert.equal(verifyWebhookSignature({ secret, xSignature: `ts=${ts},v1=${v1}`, xRequestId, dataId }).ok, true);
  assert.equal(verifyWebhookSignature({ secret, xSignature: `ts=${ts},v1=${"0".repeat(64)}`, xRequestId, dataId }).ok, false);
  assert.equal(verifyWebhookSignature({ secret, xSignature: undefined, xRequestId, dataId }).ok, false);
});

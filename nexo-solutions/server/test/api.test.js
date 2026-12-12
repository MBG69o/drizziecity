import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { openDb } from "../src/db.js";
import { createWallet } from "../src/wallet.js";
import { createOrders } from "../src/orders.js";
import { createStore } from "../src/store.js";
import { createApi } from "../src/api.js";
import { commands } from "../src/commands.js";
import { createBot } from "../src/bot.js";

const config = { taxaPixPercent: 0.99, liberacaoHoras: 0, saqueMinimoCents: 1000, saqueMaximoDiaCents: 500000, pedidoExpiraMin: 30,
  trocaChaveBloqueioHoras: 24, publicUrl: "", mpWebhookSecret: "segredo", adminEmails: ["admin@nexo.com"], discordClientId: "123" };
const payments = new Map();
const mp = {
  async createPixPayment({ amountCents, externalReference }) {
    const id = String(5000 + payments.size);
    payments.set(id, { id, status: "pending", transaction_amount: amountCents / 100, currency_id: "BRL", external_reference: externalReference });
    return { id, qrCode: "000201PIX", qrCodeBase64: Buffer.from("png").toString("base64") };
  },
  async getPayment(id) { return { ...payments.get(String(id)) }; }
};
let server, base, db, orders, store;

before(async () => {
  db = openDb(":memory:");
  const wallet = createWallet(db, config);
  orders = createOrders({ db, mp, wallet, config });
  store = createStore({ db, config });
  server = createApi({ db, config, store, wallet, orders }).listen(0);
  await new Promise(r => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const api = async (method, path, body, token, headers = {}) => {
  const r = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const signed = (dataId) => {
  const ts = String(Date.now()), rid = crypto.randomUUID();
  const v1 = crypto.createHmac("sha256", "segredo").update(`id:${dataId};request-id:${rid};ts:${ts};`).digest("hex");
  return { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": rid };
};

test("fluxo completo: cadastro → produto → venda via webhook → saque → aprovação do admin", async () => {
  const reg = await api("POST", "/api/auth/register", { name: "Ana", store: "Loja da Ana", email: "ana@x.com", password: "senha-forte-1" });
  assert.equal(reg.status, 201);
  const tk = reg.body.token;
  assert.equal((await api("GET", "/api/me")).status, 401);

  // filtro de conteúdo no produto e na mensagem
  const bad = await api("POST", "/api/products", { name: "Pack das N0v1nh4s", price: "10,00" }, tk);
  assert.equal(bad.status, 400); assert.equal(bad.body.error, "conteudo_bloqueado");
  const badMsg = await api("PUT", "/api/message", { title: "Loja", description: "Aqui é p0rr4 louca" }, tk);
  assert.equal(badMsg.body.error, "conteudo_bloqueado");
  const okMsg = await api("PUT", "/api/message", { title: "🛒 {loja}", description: "Produtos digitais com entrega imediata", color: "#222222" }, tk);
  assert.equal(okMsg.status, 200);

  const prod = await api("POST", "/api/products", { name: "Curso de Excel", price: "R$ 49,90", description: "Acesso vitalício", delivery_text: "Link: https://exemplo.com/curso" }, tk);
  assert.equal(prod.status, 201); assert.equal(prod.body.price_cents, 4990);

  // vincula um "servidor" do Discord pelo código
  const code = (await api("POST", "/api/discord/link-code", null, tk)).body.code;
  store.linkGuild({ code, guildId: "G1", guildName: "Servidor", discordUserId: "D1" });
  assert.throws(() => store.linkGuild({ code, guildId: "G2", discordUserId: "D2" }), { code: "codigo_invalido" }); // código é de uso único

  // comprador faz o pedido e paga; o webhook chega duas vezes
  const { order } = await orders.create({ guildId: "G1", productId: prod.body.id, buyerId: "B1", email: "b@x.com" });
  payments.get(order.mp_payment_id).status = "approved";
  const fake = await api("POST", `/api/webhooks/mercadopago?data.id=${order.mp_payment_id}&type=payment`, { type: "payment", data: { id: order.mp_payment_id } }, null, { "x-signature": "ts=1,v1=abc", "x-request-id": "x" });
  assert.equal(fake.status, 401); // assinatura falsa
  for (let n = 0; n < 2; n++) {
    const wh = await api("POST", `/api/webhooks/mercadopago?data.id=${order.mp_payment_id}&type=payment`, { type: "payment", data: { id: order.mp_payment_id } }, null, signed(order.mp_payment_id));
    assert.equal(wh.status, 200);
  }
  const w = await api("GET", "/api/wallet", null, tk);
  assert.equal(w.body.available, 4990 - 49);

  const sales = await api("GET", "/api/sales?days=7", null, tk);
  assert.equal(sales.body.total.vendas, 1); assert.equal(sales.body.top[0].nome, "Curso de Excel");

  // saque: precisa de chave Pix (com senha), não pode passar do saldo
  assert.equal((await api("POST", "/api/withdrawals", { amountCents: 1000 }, tk)).body.error, "sem_chave");
  assert.equal((await api("PUT", "/api/pix-key", { type: "email", key: "ana@x.com", password: "errada" }, tk)).body.error, "senha_incorreta");
  assert.equal((await api("PUT", "/api/pix-key", { type: "cpf", key: "111.111.111-11", password: "senha-forte-1" }, tk)).body.error, "chave_invalida");
  assert.equal((await api("PUT", "/api/pix-key", { type: "email", key: "ana@x.com", password: "senha-forte-1" }, tk)).status, 200);
  assert.equal((await api("POST", "/api/withdrawals", { amountCents: 99999 }, tk)).body.error, "saldo_insuficiente");
  const saque = await api("POST", "/api/withdrawals", { amountCents: 4941 }, tk);
  assert.equal(saque.status, 201);

  // só admin aprova
  assert.equal((await api("POST", `/api/admin/withdrawals/${saque.body.id}/pay`, {}, tk)).status, 403);
  const adm = (await api("POST", "/api/auth/register", { name: "Admin", store: "Nexo", email: "admin@nexo.com", password: "senha-admin-1" })).body.token;
  const fila = await api("GET", "/api/admin/withdrawals", null, adm);
  assert.equal(fila.body.saques[0].status, "pendente");
  assert.equal(fila.body.custodia.taxasCents, 49);
  assert.equal((await api("POST", `/api/admin/withdrawals/${saque.body.id}/pay`, {}, adm)).body.status, "pago");
  assert.equal((await api("GET", "/api/wallet", null, tk)).body.available, 0);

  // trocar a chave depois bloqueia novos saques
  await api("PUT", "/api/pix-key", { type: "email", key: "outra@x.com", password: "senha-forte-1" }, tk);
  assert.equal((await api("GET", "/api/me", null, tk)).body.pix_key, "outra@x.com");
});

test("um lojista não acessa os produtos de outro", async () => {
  const a = (await api("POST", "/api/auth/register", { name: "Ana A", store: "Loja A", email: "a1@x.com", password: "12345678" })).body.token;
  const b = (await api("POST", "/api/auth/register", { name: "Bia B", store: "Loja B", email: "b1@x.com", password: "12345678" })).body.token;
  const p = (await api("POST", "/api/products", { name: "Produto A", price: "10" }, a)).body;
  assert.equal((await api("PUT", `/api/products/${p.id}`, { price: "1,00" }, b)).status, 404);
  assert.equal((await api("DELETE", `/api/products/${p.id}`, null, b)).status, 404);
});

test("login errado, filtro público e arquivos protegidos", async () => {
  assert.equal((await api("POST", "/api/auth/login", { email: "ana@x.com", password: "nada" })).status, 400);
  assert.equal((await api("POST", "/api/auth/login", { email: "ana@x.com", password: "senha-forte-1" })).status, 200);
  assert.equal((await api("POST", "/api/filtro", { texto: "c4r4lh0" })).body.ok, false);
  for (const p of ["/server/.env", "/server/src/config.js", "/.env", "/../server/.env", "/server/data/nexo.db"])
    assert.equal((await fetch(base + p)).status, 404, p);
  assert.equal((await fetch(base + "/")).status, 200);
  assert.equal((await fetch(base + "/js/filtro.js")).status, 200);
});

test("comandos do Discord e vitrine são válidos", () => {
  assert.ok(commands.length >= 9);
  assert.deepEqual(commands.map(c => c.name).sort(), ["ajuda", "carteira", "faturamento", "mensagem", "minhas-compras", "produto", "sacar", "vincular", "vitrine"]);
  const bot = createBot({ db, config, store, wallet: createWallet(db, config), orders });
  const u = db.prepare("SELECT id FROM users WHERE email = 'ana@x.com'").get();
  const v = bot.render(u.id, "Servidor");
  const e = v.embeds[0].toJSON();
  assert.equal(e.title, "🛒 Loja da Ana");
  assert.equal(e.color, 0x222222);
  assert.match(e.fields[0].name, /Curso de Excel — R\$\s?49,90/);
  assert.equal(v.components[0].toJSON().components[0].options[0].label, "Curso de Excel");
  bot.client.destroy();
});

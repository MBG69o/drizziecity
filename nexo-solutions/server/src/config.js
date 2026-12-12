import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = path.join(ROOT, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const num = (v, d) => (v === undefined || v === "" ? d : Number(v));

export const config = {
  port: num(process.env.PORT, 3000),
  publicUrl: (process.env.PUBLIC_URL || "").replace(/\/+$/, ""),
  dbPath: process.env.DB_PATH || path.join(ROOT, "data", "nexo.db"),

  // Mercado Pago — NUNCA coloque o token no código; só no arquivo .env
  mpAccessToken: process.env.MP_ACCESS_TOKEN || "",
  mpWebhookSecret: process.env.MP_WEBHOOK_SECRET || "",
  mpApiBase: process.env.MP_API_BASE || "https://api.mercadopago.com",

  // Discord
  discordToken: process.env.DISCORD_TOKEN || "",
  discordClientId: process.env.DISCORD_CLIENT_ID || "",

  // Regras de dinheiro (valores em reais no .env; internamente tudo em centavos)
  taxaPixPercent: num(process.env.TAXA_PIX_PERCENT, 0.99),
  liberacaoHoras: num(process.env.LIBERACAO_HORAS, 24),
  saqueMinimoCents: Math.round(num(process.env.SAQUE_MINIMO, 10) * 100),
  saqueMaximoDiaCents: Math.round(num(process.env.SAQUE_MAXIMO_DIA, 5000) * 100),
  trocaChaveBloqueioHoras: num(process.env.TROCA_CHAVE_BLOQUEIO_HORAS, 24),
  pedidoExpiraMin: num(process.env.PEDIDO_EXPIRA_MIN, 30),

  adminDiscordIds: (process.env.ADMIN_DISCORD_IDS || "").split(",").map(s => s.trim()).filter(Boolean),
  adminEmails: (process.env.ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
};

export function checkConfig(log = console) {
  const warn = [];
  if (!config.mpAccessToken) warn.push("MP_ACCESS_TOKEN não definido — não será possível gerar cobranças Pix.");
  if (!config.publicUrl) warn.push("PUBLIC_URL não definido — o Mercado Pago não conseguirá avisar os pagamentos (o sistema vai consultar os pedidos a cada 20s).");
  if (!config.mpWebhookSecret) warn.push("MP_WEBHOOK_SECRET não definido — a assinatura do webhook não será verificada (os pagamentos continuam sendo confirmados direto na API do Mercado Pago).");
  if (!config.discordToken) warn.push("DISCORD_TOKEN não definido — o bot não será iniciado.");
  if (!config.adminEmails.length) warn.push("ADMIN_EMAILS não definido — ninguém poderá aprovar saques.");
  warn.forEach(w => log.warn("⚠ " + w));
}

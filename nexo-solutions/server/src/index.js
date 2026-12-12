import { config, checkConfig } from "./config.js";
import { openDb } from "./db.js";
import { createWallet } from "./wallet.js";
import { createOrders } from "./orders.js";
import { createStore } from "./store.js";
import { createMercadoPago } from "./mercadopago.js";
import { createApi } from "./api.js";
import { createBot } from "./bot.js";

checkConfig();
const db = openDb(config.dbPath);
const mp = createMercadoPago({ accessToken: config.mpAccessToken, apiBase: config.mpApiBase });
const wallet = createWallet(db, config);
const orders = createOrders({ db, mp, wallet, config });
const store = createStore({ db, config });

let bot = null;
if (config.discordToken) {
  bot = createBot({ db, config, store, wallet, orders });
  bot.start().catch(e => console.error("❌ Não foi possível conectar o bot:", e.message));
}

const app = createApi({ db, config, store, wallet, orders, bot });
app.listen(config.port, () => {
  console.log(`🌐 Site e API em http://localhost:${config.port}`);
  console.log(`   Painel do bot: http://localhost:${config.port}/discord.html`);
  if (config.publicUrl) console.log(`   Webhook do Mercado Pago: ${config.publicUrl}/api/webhooks/mercadopago`);
});

// confere pedidos pendentes a cada 20s (caso algum webhook não chegue)
setInterval(() => orders.poll().catch(e => console.error("poll", e.message)), 20000);

const stop = () => { console.log("Encerrando…"); bot?.client.destroy(); db.close(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

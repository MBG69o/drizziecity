const express = require('express');
const { config, validar } = require('./config');
const { abrir } = require('./db');
const conhecimento = require('./conhecimento');
const { criarIA } = require('./ia');
const { criarNucleo } = require('./nucleo');
const { criarMeta } = require('./canais/meta');
const { criarSite } = require('./canais/site');
const { criarDiscord } = require('./canais/discord');
const status = require('./status');
const privacidade = require('./privacidade');

const erros = validar();
if (erros.length) {
  console.error(`O agente não foi ligado. Corrija o arquivo .env:\n- ${erros.join('\n- ')}`);
  process.exit(1);
}
const { pendencias } = conhecimento.ler();
if (pendencias.length) console.warn(`Atenção: ${pendencias.length} informações ainda sem preencher em conhecimento/. Veja com "npm run verificar".`);

const db = abrir(config.banco);
const nucleo = criarNucleo({
  db,
  ia: criarIA(config.ia, conhecimento.atual),
  status: () => status.descrever(config.servidor),
  limites: { ...config.limites, simultaneas: config.ia.simultaneas },
  contato: config.discordConvite,
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.confiarProxy);
app.use(express.json({ limit: '1mb', verify: (req, _, corpo) => { req.corpoBruto = corpo; } }));
app.get('/saude', (_, res) => res.json({ ok: true, ligadoHaSegundos: Math.round(process.uptime()) }));
app.get('/privacidade', (_, res) => res.type('html').send(privacidade(config)));

const meta = criarMeta({ config, db, nucleo });
meta.rotas(app);
criarSite({ config, db, nucleo })(app);
app.use((err, req, res, _next) => {
  if (!err.status || err.status >= 500) console.error('Erro HTTP:', err.message);
  res.status(err.status || 500).json({ erro: 'Não foi possível processar o pedido.' });
});

const discord = config.discord.token ? criarDiscord({ config, nucleo }) : null;

async function manutencao() {
  try {
    db.limpar(config.limites.diasHistorico);
    await meta.renovarInstagram();
  } catch (e) { console.error('Falha na manutenção:', e.message); }
}

const http = app.listen(config.porta, async (erro) => {
  if (erro) throw erro;
  console.log(`Agente Drizzie City ligado na porta ${config.porta}. Canais: ${['site', ...config.canaisMeta, discord && 'discord'].filter(Boolean).join(', ')}.`);
  await manutencao();
  setInterval(manutencao, 6 * 3600e3);
  await discord?.ligar();
  nucleo.retomar(); // responde o que chegou e ficou sem resposta antes de desligar
});

function sair() {
  http.close();
  discord?.desligar();
  setTimeout(() => process.exit(0), 1000);
}
process.on('SIGINT', sair);
process.on('SIGTERM', sair);
// Estado desconhecido: sai para o serviço reiniciar limpo. As mensagens pendentes estão no banco.
process.on('uncaughtException', (e) => { console.error('Erro inesperado:', e); process.exit(1); });

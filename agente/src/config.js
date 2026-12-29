const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const env = (nome, padrao = '') => (process.env[nome] || '').trim() || padrao;
const numero = (nome, padrao) => {
  const v = Number(env(nome, String(padrao)));
  if (!Number.isFinite(v) || v < 0) throw new Error(`${nome} precisa ser um número positivo`);
  return v;
};
const lista = (nome) => env(nome).split(',').map((s) => s.trim()).filter(Boolean);

const config = {
  porta: numero('PORT', 3100),
  confiarProxy: numero('TRUST_PROXY', 0),
  banco: env('BANCO_ARQUIVO', path.join(__dirname, '..', 'dados', 'agente.db')),
  ia: {
    chave: env('ANTHROPIC_API_KEY'),
    modelo: env('IA_MODELO', 'claude-opus-5-6'),
    esforco: env('IA_ESFORCO', 'low'),
    simultaneas: numero('IA_SIMULTANEAS', 5),
  },
  limites: {
    usuarioHora: numero('LIMITE_USUARIO_HORA', 30),
    totalDia: numero('LIMITE_TOTAL_DIA', 2000),
    horasHumano: numero('HORAS_ATENDIMENTO_HUMANO', 12),
    diasHistorico: numero('DIAS_HISTORICO', 30),
    caracteres: 2000,
    esperaMs: numero('ESPERA_AGRUPAR_MS', 1500),
  },
  servidor: env('SERVIDOR_ENDERECO'),
  contatoPrivacidade: env('CONTATO_PRIVACIDADE'),
  discordConvite: env('DISCORD_CONVITE'),
  site: { origens: lista('SITE_ORIGENS') },
  meta: {
    versao: env('META_VERSAO', 'v27.0'),
    verificacao: env('META_VERIFY_TOKEN'),
    segredos: [env('META_APP_SECRET'), env('INSTAGRAM_APP_SECRET')].filter(Boolean),
    whatsapp: { id: env('WHATSAPP_PHONE_NUMBER_ID'), token: env('WHATSAPP_TOKEN') },
    instagram: { id: env('INSTAGRAM_ID'), token: env('INSTAGRAM_TOKEN') },
    messenger: { id: env('FACEBOOK_PAGE_ID'), token: env('FACEBOOK_PAGE_TOKEN') },
  },
  discord: {
    token: env('DISCORD_TOKEN'),
    canalEquipe: env('DISCORD_CANAL_EQUIPE'),
    cargoEquipe: env('DISCORD_CARGO_EQUIPE'),
    canaisDuvidas: lista('DISCORD_CANAIS_DUVIDAS'),
    categoriasTickets: lista('DISCORD_CATEGORIAS_TICKETS'),
  },
};

const ligado = (c) => Boolean(c.id && c.token);
config.canaisMeta = ['whatsapp', 'instagram', 'messenger'].filter((c) => ligado(config.meta[c]));

/** Problemas que impedem ligar com segurança. */
function validar(c = config) {
  const erros = [];
  if (!c.ia.chave) erros.push('ANTHROPIC_API_KEY não foi preenchida.');
  if (c.canaisMeta.length) {
    if (!c.meta.segredos.length) erros.push('META_APP_SECRET é obrigatória: sem ela qualquer pessoa poderia forjar mensagens da Meta.');
    if (!c.meta.verificacao) erros.push('META_VERIFY_TOKEN é obrigatória para cadastrar o webhook.');
    if (!c.discord.token || !c.discord.canalEquipe) {
      erros.push('A Meta exige uma saída para atendimento humano: preencha DISCORD_TOKEN e DISCORD_CANAL_EQUIPE.');
    }
    if (!c.contatoPrivacidade) erros.push('CONTATO_PRIVACIDADE é obrigatório: a Meta exige política de privacidade com contato.');
  }
  return erros;
}

module.exports = { config, validar };

const { Client, GatewayIntentBits, Partials, Events } = require('discord.js');
const { dividir } = require('../texto');

function criarDiscord({ config, nucleo, log = console }) {
  const { token, canalEquipe, cargoEquipe, canaisDuvidas, categoriasTickets } = config.discord;
  const cliente = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.DirectMessages],
    partials: [Partials.Channel],
    allowedMentions: { parse: [] },
  });

  // Contato = "canal:usuário", para cada pessoa ter a própria conversa em canais compartilhados.
  const separar = (contato) => contato.split(':');
  const abrirCanal = (contato) => cliente.channels.fetch(separar(contato)[0]);
  nucleo.registrarCanal('discord', {
    async enviar(contato, texto) {
      const canal = await abrirCanal(contato);
      const usuario = separar(contato)[1];
      const partes = dividir(canal.isDMBased() ? texto : `<@${usuario}> ${texto}`, 2000);
      for (const content of partes) await canal.send({ content, allowedMentions: { users: [usuario] } });
    },
    digitando: async (contato) => (await abrirCanal(contato)).sendTyping(),
  });

  if (canalEquipe) {
    nucleo.registrarEquipe(async (texto, conversa) => {
      const canal = await cliente.channels.fetch(canalEquipe);
      const local = conversa.canal === 'discord' ? `\nConversa: <#${separar(conversa.contato)[0]}>` : '';
      const enviada = await canal.send(`${texto.slice(0, 1900)}${local}`);
      return enviada.id;
    });
  }

  async function daEquipe(m) {
    if (!m.reference?.messageId) return;
    try {
      const texto = m.content.trim();
      if (!texto) return void await m.reply('Só consigo repassar texto.');
      if (await nucleo.respostaEquipe(m.reference.messageId, texto)) await m.react('✅');
    } catch (e) { await m.reply(`❌ Não foi entregue: ${e.message}`); }
  }

  cliente.on(Events.MessageCreate, async (m) => {
    try {
      if (m.author.bot || m.system) return;
      if (m.channelId === canalEquipe) return void await daEquipe(m);
      if (!config.canais.includes('discord')) return; // Discord usado só pela equipe
      const ticket = m.inGuild() && categoriasTickets.includes(m.channel.isThread() ? m.channel.parent?.parentId : m.channel.parentId);
      if (ticket && cargoEquipe && m.member?.roles.cache.has(cargoEquipe)) {
        return void nucleo.assumirCanal(`discord:${m.channelId}:`, m.cleanContent);
      }
      const mencionado = m.mentions.users.has(cliente.user.id);
      if (m.inGuild() && !ticket && !mencionado && !canaisDuvidas.includes(m.channelId)) return;
      const escrito = m.content.replaceAll(new RegExp(`<@!?${cliente.user.id}>`, 'g'), '').trim();
      const anexo = m.attachments.size ? '[A pessoa enviou um anexo que você não consegue abrir. Peça que descreva por texto.]' : '';
      const texto = [escrito || (mencionado && !anexo ? 'Olá' : ''), anexo].filter(Boolean).join('\n');
      if (!texto) return;
      nucleo.receber({ canal: 'discord', contato: `${m.channelId}:${m.author.id}`, nome: m.member?.displayName || m.author.displayName, texto, externoId: m.id, em: m.createdTimestamp });
    } catch (e) { log.error('Falha no Discord:', e.message); }
  });
  cliente.on(Events.Error, (e) => log.error('Discord:', e.message));

  async function ligar() {
    try {
      await cliente.login(token);
      log.log(`Discord conectado como ${cliente.user?.tag ?? 'bot'}.`);
    } catch (e) {
      log.error('Discord não conectou:', e.message);
      if (e.code === 'TokenInvalid' || /disallowed intents/i.test(e.message)) {
        log.error('Confira o DISCORD_TOKEN e ative "Message Content Intent" no portal do Discord.');
      }
      setTimeout(ligar, 60e3);
    }
  }
  return { ligar, desligar: () => cliente.destroy() };
}

module.exports = { criarDiscord };

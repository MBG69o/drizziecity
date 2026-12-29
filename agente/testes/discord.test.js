const test = require('node:test');
const assert = require('node:assert/strict');
const { Client, Events } = require('discord.js');
const { criarDiscord } = require('../src/canais/discord');

test('Discord: responde onde deve, repassa a equipe e se cala quando ela assume', async (t) => {
  let cliente;
  const on = Client.prototype.on;
  Client.prototype.on = function (...a) { cliente = this; return on.apply(this, a); };
  t.after(() => { Client.prototype.on = on; });
  const recebidas = []; const equipe = []; const assumidos = [];
  const nucleo = {
    registrarCanal() {}, registrarEquipe() {}, receber: (m) => recebidas.push(m),
    respostaEquipe: async (id, texto) => { equipe.push([id, texto]); return true; }, assumirCanal: (p) => assumidos.push(p),
  };
  const d = criarDiscord({ nucleo, config: { canais: ['discord'], discord: { token: 'x', canalEquipe: 'E', cargoEquipe: 'staff', canaisDuvidas: ['D'], categoriasTickets: ['T'] } } });
  t.after(() => d.desligar());
  cliente.user = { id: '99' };
  const msg = (channelId, content, o = {}) => ({
    channelId, content, cleanContent: content, id: 'm', createdTimestamp: 1, author: { id: '7', bot: false, displayName: 'Leo' },
    member: { displayName: 'Leo', roles: { cache: new Map(o.staff ? [['staff', 1]] : []) } },
    channel: { parentId: o.categoria, isThread: () => false }, inGuild: () => !o.dm, attachments: { size: 0 },
    mentions: { users: new Map(o.mencao ? [['99', 1]] : []) }, reference: o.ref && { messageId: o.ref }, react: async () => {}, reply: async () => {},
  });
  const emitir = async (...a) => { cliente.emit(Events.MessageCreate, msg(...a)); await new Promise(setImmediate); };
  await emitir('geral', 'conversa entre jogadores');
  assert.equal(recebidas.length, 0);
  await emitir('geral', '<@99> como entro?', { mencao: true });
  await emitir('D', 'dúvida');
  await emitir('dm', 'oi', { dm: true });
  await emitir('t1', 'ajuda', { categoria: 'T' });
  assert.deepEqual(recebidas.map((m) => m.texto), ['como entro?', 'dúvida', 'oi', 'ajuda']);
  await emitir('t1', 'sou da equipe', { categoria: 'T', staff: true });
  assert.deepEqual(assumidos, ['discord:t1:']);
  await emitir('E', 'conversa interna');
  await emitir('E', 'resposta', { ref: 'aviso1' });
  assert.deepEqual(equipe, [['aviso1', 'resposta']]);
  assert.equal(recebidas.length, 4);
});

test('só WhatsApp: no Discord, atende apenas a equipe', async (t) => {
  let cliente;
  const on = Client.prototype.on;
  Client.prototype.on = function (...a) { cliente = this; return on.apply(this, a); };
  t.after(() => { Client.prototype.on = on; });
  const recebidas = [];
  const d = criarDiscord({ nucleo: { registrarCanal() {}, registrarEquipe() {}, receber: (m) => recebidas.push(m) }, config: { canais: ['whatsapp'], discord: { canalEquipe: 'E', canaisDuvidas: ['D'], categoriasTickets: [] } } });
  t.after(() => d.desligar());
  cliente.emit(Events.MessageCreate, { channelId: 'D', content: 'oi', author: { bot: false }, inGuild: () => false });
  await new Promise(setImmediate);
  assert.equal(recebidas.length, 0);
});

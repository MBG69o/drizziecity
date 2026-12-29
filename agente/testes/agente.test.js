const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const { abrir } = require('../src/db');
const { criarNucleo, TEXTOS } = require('../src/nucleo');
const { criarMeta, assinaturaValida } = require('../src/canais/meta');
const { criarSite } = require('../src/canais/site');
const { criarIA, montarMensagens } = require('../src/ia');
const { ler } = require('../src/conhecimento');
const { comando, mascarar, dividir, bytes } = require('../src/texto');
const { validar } = require('../src/config');

const calado = { log() {}, error() {} };
const limites = { usuarioHora: 3, totalDia: 100, horasHumano: 12, caracteres: 2000, esperaMs: 5, simultaneas: 2 };

function montar({ ia, comEquipe = true, ...extra } = {}) {
  const db = abrir(':memory:');
  const enviadas = [];
  const avisos = [];
  const chamadas = [];
  const nucleo = criarNucleo({
    db, log: calado, limites: { ...limites, ...extra }, contato: 'https://exemplo.test',
    ia: async (c) => { chamadas.push(c); return ia ? ia(c) : { resposta: 'resposta da IA', encaminhar: false, motivo: '' }; },
  });
  for (const canal of ['whatsapp', 'discord', 'site']) nucleo.registrarCanal(canal, { enviar: async (para, texto) => { enviadas.push({ para, texto }); } });
  if (comEquipe) nucleo.registrarEquipe(async (t) => { avisos.push(t); return `aviso${avisos.length}`; });
  let n = 0;
  const dizer = (texto, o = {}) => nucleo.receber({ canal: 'whatsapp', contato: '551', nome: 'Ana', texto, externoId: `m${n++}`, ...o });
  return { db, nucleo, enviadas, avisos, chamadas, dizer };
}

test('responde, avisa que é automático só na primeira vez e ignora reenvio', async () => {
  const a = montar();
  await a.dizer('oi', { externoId: 'x' });
  await a.dizer('oi', { externoId: 'x' });
  await a.dizer('e o site?');
  assert.equal(a.enviadas.length, 2);
  assert.ok(a.enviadas[0].texto.startsWith(TEXTOS.apresentacao));
  assert.equal(a.enviadas[1].texto, 'resposta da IA');
});

test('mensagens em sequência viram uma única resposta', async () => {
  const a = montar();
  await Promise.all([a.dizer('oi'), a.dizer('tudo bem?'), a.dizer('como entro?')]);
  assert.equal(a.enviadas.length, 1);
  assert.equal(a.chamadas[0].historico.length, 3);
});

test('encaminha, equipe responde, robô se cala e depois volta', async () => {
  const a = montar({ ia: () => ({ resposta: 'Entendi.', encaminhar: true, motivo: 'compra' }) });
  await a.dizer('minha compra não chegou');
  assert.ok(a.enviadas[0].texto.includes(TEXTOS.chamada));
  assert.equal(a.avisos.length, 1);
  assert.equal(await a.nucleo.respostaEquipe('aviso1', 'Qual seu nick?'), true);
  assert.match(a.enviadas[1].texto, /Equipe Drizzie City: Qual seu nick/);
  await a.dizer('Ana_Silva');
  assert.equal(a.enviadas.length, 2);
  assert.match(a.avisos[1], /Ana_Silva/);
  await a.nucleo.respostaEquipe('aviso1', '!encerrar');
  await a.dizer('obrigada');
  assert.ok(a.enviadas[2].texto.startsWith(TEXTOS.apresentacao));
});

test('enquanto a equipe não responde, o robô continua ajudando', async () => {
  const a = montar();
  await a.dizer('atendente');
  assert.equal(a.chamadas.length, 0);
  await a.dizer('qual o site?');
  assert.equal(a.chamadas[0].aguardando, true);
  assert.equal(a.enviadas.length, 2);
});

test('sem equipe disponível, não promete retorno', async () => {
  const a = montar({ comEquipe: false });
  await a.dizer('atendente');
  assert.ok(!a.enviadas[0].texto.includes(TEXTOS.chamada));
  assert.match(a.enviadas[0].texto, /exemplo\.test/);
});

test('parar e voltar são respeitados, inclusive pela equipe', async () => {
  const a = montar();
  await a.dizer('atendente');
  await a.dizer('PARAR');
  await a.dizer('teste');
  assert.equal(a.enviadas.length, 2);
  await assert.rejects(a.nucleo.respostaEquipe('aviso1', 'oi'), /não receber/);
  await a.dizer('voltar');
  await a.dizer('teste');
  assert.equal(a.enviadas.at(-1).texto, 'resposta da IA');
});

test('janela de 24h da Meta vale para o robô e para a equipe', async () => {
  const a = montar();
  await a.dizer('antiga', { em: Date.now() - 25 * 3600e3 });
  assert.equal(a.enviadas.length, 0);
  a.db.aviso('velho', 'whatsapp:551');
  await assert.rejects(a.nucleo.respostaEquipe('velho', 'oi'), /24h/);
  assert.equal(a.enviadas.length, 0);
});

test('falha da IA vai para a equipe sem deixar a pessoa sem resposta', async () => {
  const a = montar({ ia: () => { throw new Error('fora do ar'); } });
  await a.dizer('oi');
  assert.ok(a.enviadas[0].texto.includes(TEXTOS.falha));
  assert.equal(a.avisos.length, 1);
});

test('limite por hora avisa uma vez e para de gastar', async () => {
  const a = montar();
  for (let i = 0; i < 6; i++) await a.dizer(`pergunta ${i}`);
  assert.equal(a.chamadas.length, 3);
  assert.equal(a.enviadas.length, 4);
  await a.dizer('atendente');
  assert.equal(a.avisos.length, 1);
});

test('apagar meus dados remove tudo', async () => {
  const a = montar();
  await a.dizer('oi');
  await a.dizer('apagar meus dados');
  assert.equal(a.enviadas.at(-1).texto, TEXTOS.apagado);
  assert.equal(a.db.conversa('whatsapp:551'), undefined);
  assert.equal(a.db.historico('whatsapp:551', 1e9, 50).length, 0);
});

test('pendências sobrevivem ao reinício', async () => {
  const a = montar();
  a.db.entrada({ id: 'discord:1:2', canal: 'discord', contato: '1:2', nome: '', texto: 'oi', externoId: 'z', em: Date.now() });
  a.nucleo.retomar();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(a.enviadas.length, 1);
});

test('texto: comandos exatos, dados ocultados e divisão em bytes', () => {
  assert.equal(comando('Parar!'), 'parar');
  assert.equal(comando('vou parar de jogar'), null);
  assert.equal(mascarar('minha senha é abc123 ok'), 'minha senha é [ocultada] ok');
  assert.equal(mascarar('diz que a senha é inválida'), 'diz que a senha é inválida');
  assert.equal(mascarar('4111 1111 1111 1111'), '[número ocultado]');
  assert.equal(mascarar('ligue 11999998888'), 'ligue 11999998888');
  const texto = 'ação 🚓 '.repeat(300);
  const partes = dividir(texto, 1000, bytes);
  assert.ok(partes.every((p) => bytes(p) <= 1000));
  assert.equal(partes.join(' '), texto.trim());
});

test('conhecimento: o que falta preencher nunca chega à IA', () => {
  const vazio = ler(undefined, {});
  assert.ok(vazio.pendencias.length > 10);
  assert.doesNotMatch(vazio.texto, /PREENCHER|\{\{|<!--/);
  assert.match(ler(undefined, { SITE_URL: 'https://exemplo.test' }).texto, /Site oficial: https:\/\/exemplo\.test/);
});

test('canais da Meta não ligam sem atendimento humano, segredo e privacidade', () => {
  const erros = validar({ ia: { chave: 'x' }, canais: ['whatsapp'], canaisMeta: ['whatsapp'], meta: { segredos: [], whatsapp: {} }, discord: {} });
  assert.equal(erros.length, 5);
});

test('IA: pedido montado corretamente e recusa tratada', async () => {
  const m = montarMensagens([{ autor: 'agente', texto: 'a' }, { autor: 'cliente', texto: 'b' }, { autor: 'equipe', texto: 'c' }, { autor: 'cliente', texto: 'd' }], 'ctx');
  assert.deepEqual(m.map((x) => x.role), ['user', 'assistant', 'user', 'system']);
  let pedido;
  const falso = (r) => ({ beta: { messages: { parse: async (p) => { pedido = p; return r; } } } });
  const base = { canal: 'whatsapp', status: '', historico: [{ autor: 'cliente', texto: 'oi' }] };
  const recusa = await criarIA({ modelo: 'claude-opus-5-6', esforco: 'low' }, () => 'k', falso({ stop_reason: 'refusal' }))(base);
  assert.equal(recusa.encaminhar, false);
  assert.equal(pedido.fallbacks, 'default');
  assert.match(pedido.messages.at(-1).content, /não informe preços/);
  await assert.rejects(criarIA({ modelo: 'claude-haiku-5-5', esforco: 'low' }, () => 'k', falso({ stop_reason: 'max_tokens' }))(base));
  assert.equal(pedido.fallbacks, undefined);
});

async function servidor(t, rotas) {
  const app = express();
  app.use(express.json({ verify: (req, _, b) => { req.corpoBruto = b; } }));
  rotas(app);
  const s = app.listen(0);
  await new Promise((r) => s.once('listening', r));
  t.after(() => { s.closeAllConnections(); s.close(); });
  return `http://127.0.0.1:${s.address().port}`;
}

test('Meta: webhook assinado, envio do WhatsApp e eco humano do Instagram', async (t) => {
  const db = abrir(':memory:');
  const nucleo = criarNucleo({ db, log: calado, limites, ia: async () => ({ resposta: 'ok', encaminhar: false, motivo: '' }) });
  const config = { canaisMeta: ['whatsapp', 'instagram'], meta: { versao: 'v27.0', verificacao: 'v', segredos: ['s1', 's2'], whatsapp: { id: '10', token: 'tw' }, instagram: { id: '20', token: 'ti' }, messenger: {} } };
  const real = global.fetch;
  const saidas = [];
  global.fetch = async (url, o) => {
    if (String(url).startsWith('http://127')) return real(url, o);
    const corpo = JSON.parse(o.body);
    saidas.push({ url, corpo });
    return Response.json({ messages: [{ id: `w${saidas.length}` }], message_id: `i${saidas.length}` });
  };
  t.after(() => { global.fetch = real; });
  const base = await servidor(t, criarMeta({ config, db, nucleo, log: calado, esperaEco: 60 }).rotas);
  const postar = (corpo, segredo = 's1') => {
    const body = JSON.stringify(corpo);
    return real(`${base}/webhook/meta`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${crypto.createHmac('sha256', segredo).update(body).digest('hex')}` } });
  };
  const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

  assert.equal(await (await real(`${base}/webhook/meta?hub.mode=subscribe&hub.verify_token=v&hub.challenge=77`)).text(), '77');
  assert.equal((await real(`${base}/webhook/meta?hub.mode=subscribe&hub.verify_token=errado`)).status, 403);

  const agora = String(Math.floor(Date.now() / 1000));
  const wa = (id, extra) => ({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '10' }, contacts: [{ user_id: 'BR.9', profile: { name: 'Leo' } }], messages: [{ id, timestamp: agora, from_user_id: 'BR.9', ...extra }] } }] }] });
  assert.equal((await postar(wa('a', { type: 'text', text: { body: 'oi' } }), 'falso')).status, 401);
  assert.equal((await postar(wa('a', { type: 'text', text: { body: 'oi' } }))).status, 200);
  await postar(wa('b', { type: 'reaction', reaction: { emoji: '👍' } }));
  await pausa(50);
  assert.equal(saidas.length, 2);
  assert.equal(saidas[0].corpo.status, 'read');
  assert.equal(saidas[1].corpo.recipient, 'BR.9');
  assert.equal(db.conversa('whatsapp:BR.9').nome, 'Leo');

  const ig = (message, de = 'u', para = 'nos') => ({ object: 'instagram', entry: [{ messaging: [{ sender: { id: de }, recipient: { id: para }, timestamp: Date.now(), message }] }] });
  await postar(ig({ mid: 'e1', text: 'oi' }), 's2');
  await pausa(50);
  const nosso = saidas.length;
  assert.equal(saidas[nosso - 1].corpo.message.text.endsWith('ok'), true);
  await postar(ig({ mid: `i${nosso}`, is_echo: true, text: 'ok' }, 'nos', 'u'), 's2');
  await pausa(100);
  assert.equal(db.conversa('instagram:u').modo, 'ia');
  await postar(ig({ mid: 'humano1', is_echo: true, text: 'Oi, sou da equipe' }, 'nos', 'u'), 's2');
  await pausa(100);
  assert.equal(db.conversa('instagram:u').modo, 'externo');
  await postar(ig({ mid: 'e2', text: 'legal' }), 's2');
  await pausa(50);
  assert.equal(saidas.length, nosso);
  assert.equal(assinaturaValida(Buffer.from('x'), undefined, ['s']), false);
});

test('site: conversa completa, sessão sorteada e origem restrita', async (t) => {
  const db = abrir(':memory:');
  const nucleo = criarNucleo({ db, log: calado, limites, ia: async () => ({ resposta: 'ok', encaminhar: false, motivo: '' }) });
  const base = await servidor(t, criarSite({ config: { site: { origens: ['https://certo.test'] }, limites }, db, nucleo }));
  const postar = (texto, sessao = '', origin = 'https://certo.test') => fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-sessao': sessao, origin }, body: JSON.stringify({ texto }) });
  const forjada = '00000000-0000-0000-0000-000000000000';
  const r = await postar('oi', forjada);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://certo.test');
  const { sessao } = await r.json();
  assert.notEqual(sessao, forjada);
  await new Promise((f) => setTimeout(f, 40));
  const ver = async () => (await (await fetch(`${base}/api/chat?depois=0`, { headers: { 'x-sessao': sessao } })).json()).mensagens;
  assert.equal((await ver()).length, 1);
  assert.equal(db.novas(`site:${sessao}`, 0, true)[0].texto, 'oi');
  assert.equal((await (await postar('de novo', sessao)).json()).sessao, sessao);
  await new Promise((f) => setTimeout(f, 40));
  await postar('apagar meus dados', sessao);
  await new Promise((f) => setTimeout(f, 40));
  assert.deepEqual((await ver()).map((m) => m.texto), [TEXTOS.apagado]);
  assert.equal((await postar('oi', '', 'https://outro.test')).headers.get('access-control-allow-origin'), null);
  assert.equal((await postar('')).status, 400);
});

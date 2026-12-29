// Confere o número e o webhook, e liga a conta do WhatsApp ao app. Não envia mensagens.
const crypto = require('crypto');
const { config, validar } = require('../src/config');

const { whatsapp, versao, verificacao } = config.meta;
async function grafo(caminho, method = 'GET') {
  const r = await fetch(`https://graph.facebook.com/${versao}/${caminho}`, { method, headers: { authorization: `Bearer ${whatsapp.token}` }, signal: AbortSignal.timeout(15e3) });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.error?.message || `HTTP ${r.status}`);
  return dados;
}
async function etapa(nome, f) {
  try { console.log(`[ok]    ${nome}: ${await f()}`); } catch (e) { process.exitCode = 1; console.log(`[falta] ${nome}: ${e.message}`); }
}

(async () => {
  const erros = validar();
  if (erros.length) {
    process.exitCode = 1;
    return void console.log(`Corrija o .env primeiro:\n- ${erros.join('\n- ')}`);
  }
  await etapa('Número', async () => {
    const n = await grafo(`${whatsapp.id}?fields=display_phone_number,verified_name`);
    return `${n.verified_name} (${n.display_phone_number})`;
  });
  await etapa('Conta ligada ao app', async () => {
    if (!whatsapp.conta) throw new Error('preencha WHATSAPP_BUSINESS_ACCOUNT_ID; sem esta etapa as mensagens podem não chegar');
    await grafo(`${whatsapp.conta}/subscribed_apps`, 'POST');
    return 'feito';
  });
  await etapa('Endereço público', async () => {
    if (!config.endereco) throw new Error('preencha AGENTE_URL');
    const teste = crypto.randomUUID();
    const r = await fetch(`${config.endereco}/webhook/meta?${new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': verificacao, 'hub.challenge': teste })}`, { signal: AbortSignal.timeout(15e3) });
    if (await r.text() !== teste) throw new Error('o agente não respondeu nesse endereço; confira se ele está ligado e se o HTTPS aponta para ele');
    return `${config.endereco}/webhook/meta`;
  });
  console.log(process.exitCode ? '\nResolva o que falta e rode de novo.' : '\nPronto. Mande um "oi" para o número e veja a resposta.');
})();

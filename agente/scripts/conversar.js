// Conversa com o agente no terminal, sem ligar nenhuma rede social.
const readline = require('readline/promises');
const { config } = require('../src/config');
const { criarIA } = require('../src/ia');
const conhecimento = require('../src/conhecimento');
const status = require('../src/status');

(async () => {
  if (!config.ia.chave) return void console.error('Preencha ANTHROPIC_API_KEY no arquivo .env.');
  const responder = criarIA(config.ia, conhecimento.atual);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const historico = [];
  console.log('Escreva sua dúvida (Ctrl+C para sair).');
  for (;;) {
    const texto = (await rl.question('\nVocê: ')).trim();
    if (!texto) continue;
    historico.push({ autor: 'cliente', texto });
    try {
      const r = await responder({ canal: process.argv[2] || 'whatsapp', status: await status.descrever(config.servidor), historico: historico.slice(-20) });
      historico.push({ autor: 'agente', texto: r.resposta });
      console.log(`\nAgente: ${r.resposta}${r.encaminhar ? `\n[chamaria a equipe: ${r.motivo}]` : ''}`);
    } catch (e) { historico.pop(); console.error('Falhou:', e.message); }
  }
})();

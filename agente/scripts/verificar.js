const { config, validar } = require('../src/config');
const { ler } = require('../src/conhecimento');

const erros = validar();
console.log(erros.length ? `Configuração (.env):\n- ${erros.join('\n- ')}\n` : 'Configuração (.env): completa.\n');
console.log(`Atende em: ${config.canais.join(', ')}\n`);
const { pendencias } = ler();
console.log(pendencias.length ? `O agente ainda não sabe ${pendencias.length} coisas (ele avisa que não sabe em vez de inventar):` : 'Conhecimento completo.');
for (const p of pendencias) console.log(`  conhecimento/${p.arquivo}:${p.linha}  ${p.texto}`);
process.exitCode = erros.length ? 1 : 0;

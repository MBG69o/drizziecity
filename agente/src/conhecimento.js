const fs = require('fs');
const path = require('path');

const PASTA = path.join(__dirname, '..', 'conhecimento');
const VARIAVEL = /\{\{(\w+)\}\}/g;

/**
 * Lê conhecimento/*.md. Linhas com [PREENCHER] ou com {{VARIAVEL}} vazia ficam de fora:
 * o agente trata o assunto como desconhecido em vez de inventar.
 */
function ler(pasta = PASTA, ambiente = process.env) {
  const pendencias = [];
  const textos = fs.readdirSync(pasta).filter((f) => f.endsWith('.md')).sort().map((arquivo) => {
    const linhas = fs.readFileSync(path.join(pasta, arquivo), 'utf8').replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, '')).split(/\r?\n/);
    return linhas.filter((linha, i) => {
      const vazias = [...linha.matchAll(VARIAVEL)].filter((m) => !(ambiente[m[1]] || '').trim());
      if (linha.includes('[PREENCHER') || vazias.length) {
        pendencias.push({ arquivo, linha: i + 1, texto: linha.trim() });
        return false;
      }
      return true;
    }).join('\n').replace(VARIAVEL, (_, v) => ambiente[v].trim()).trim();
  });
  return { texto: textos.join('\n\n'), pendencias };
}

let cache = null;
/** Recarrega sozinho quando um arquivo é editado, sem reiniciar o agente. */
function atual() {
  const marca = fs.readdirSync(PASTA).sort().map((f) => `${f}:${fs.statSync(path.join(PASTA, f)).mtimeMs}`).join('|');
  if (cache?.marca !== marca) cache = { marca, texto: ler().texto };
  return cache.texto;
}

module.exports = { ler, atual };

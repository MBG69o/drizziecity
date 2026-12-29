const normalizar = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const COMANDOS = {
  parar: ['parar', 'pare', 'stop', 'cancelar mensagens'],
  voltar: ['voltar', 'iniciar', 'start'],
  apagar: ['apagar meus dados', 'excluir meus dados', 'deletar meus dados'],
  humano: ['humano', 'atendente', 'falar com atendente', 'falar com humano', 'falar com um humano',
    'falar com um atendente', 'quero falar com atendente', 'quero falar com um atendente', 'falar com a equipe', 'suporte humano'],
};

/** Só reconhece a mensagem inteira, para "vou parar de jogar" não virar comando. */
function comando(texto) {
  const t = normalizar(texto);
  return Object.keys(COMANDOS).find((c) => COMANDOS[c].includes(t)) || null;
}

/** Remove dados que nunca deveriam ser guardados nem enviados à IA. */
function mascarar(texto) {
  return texto
    .replace(/\b(?:\d[ -]?){14,15}\d\b/g, '[número ocultado]')
    .replace(/\b\d{3}\.\d{3}\.\d{3}-?\d{2}\b/g, '[documento ocultado]')
    .replace(/\b(cpf\D{0,5})\d{11}\b/gi, '$1[documento ocultado]')
    .replace(/\b(senha|password)(\s*[:=]\s*)\S+/gi, '$1$2[ocultada]')
    // "senha é abc123" sim; "a senha é inválida" não
    .replace(/\b(senha|password)(\s+(?:é|e|eh)\s+)(?=\S*\d)\S+/gi, '$1$2[ocultada]');
}

const bytes = (t) => Buffer.byteLength(t, 'utf8');

/** Divide sem cortar palavras quando possível. `medir` permite limite em bytes (Instagram). */
function dividir(texto, maximo, medir = (t) => t.length) {
  const partes = [];
  let resto = texto.trim();
  while (medir(resto) > maximo) {
    const letras = Array.from(resto);
    let usado = 0;
    let n = 0;
    while (n < letras.length && usado + medir(letras[n]) <= maximo) usado += medir(letras[n++]);
    const pedaco = letras.slice(0, n).join('');
    const quebra = Math.max(pedaco.lastIndexOf('\n'), pedaco.lastIndexOf(' '));
    const fim = quebra > pedaco.length / 2 ? quebra : pedaco.length;
    partes.push(resto.slice(0, fim).trim());
    resto = resto.slice(fim).trim();
  }
  if (resto) partes.push(resto);
  return partes;
}

module.exports = { comando, mascarar, dividir, bytes };

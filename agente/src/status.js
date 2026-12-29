const dgram = require('dgram');
const dns = require('dns/promises');

/** Consulta "i" do protocolo de query do SA-MP / open.mp. */
async function consultar(endereco, espera = 2500) {
  const [host, portaTexto] = endereco.split(':');
  const porta = Number(portaTexto) || 7777;
  const { address } = await dns.lookup(host, { family: 4 });
  const pacote = Buffer.alloc(11);
  pacote.write('SAMP', 0, 'latin1');
  address.split('.').forEach((n, i) => pacote.writeUInt8(Number(n), 4 + i));
  pacote.writeUInt16LE(porta, 8);
  pacote.write('i', 10, 'latin1');
  return new Promise((resolve, reject) => {
    const s = dgram.createSocket('udp4');
    const fim = (f, v) => { clearTimeout(t); s.close(); f(v); };
    const t = setTimeout(() => fim(reject, new Error('sem resposta')), espera);
    s.on('error', (e) => fim(reject, e));
    s.on('message', (m, origem) => {
      if (origem.address !== address || m.length < 16 || m.toString('latin1', 0, 4) !== 'SAMP') return;
      fim(resolve, { online: m.readUInt16LE(12), maximo: m.readUInt16LE(14) });
    });
    s.send(pacote, porta, address, (e) => { if (e) fim(reject, e); });
  });
}

let cache = { em: 0, texto: '' };
async function descrever(endereco) {
  if (!endereco) return '';
  if (Date.now() - cache.em < 30e3) return cache.texto;
  let texto;
  try {
    const { online, maximo } = await consultar(endereco);
    texto = `Consulta feita agora: o servidor está no ar, com ${online} de ${maximo} jogadores.`;
  } catch {
    texto = 'Consulta feita agora: o servidor não respondeu. Pode estar fora do ar ou reiniciando; não afirme o motivo.';
  }
  cache = { em: Date.now(), texto };
  return texto;
}

module.exports = { consultar, descrever };

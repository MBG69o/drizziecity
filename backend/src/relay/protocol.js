// Protocolo do relay (UDP)
//
//  CONTROLE:  [0xC0][JSON utf-8]
//  DADOS:     [0xD0][sessionId uint32 BE][pacote RakNet original]
//
//  Anfitrião -> relay : {op:"host", room, key}        (a cada 5s, também serve de keepalive)
//  relay -> anfitrião : {op:"hostok", room}
//  Cliente  -> relay  : {op:"join", room}
//  relay -> cliente   : {op:"joined", sid} | {op:"error", msg}
//  relay -> anfitrião : {op:"peer", sid} | {op:"peerleft", sid}
//  Cliente  -> relay  : {op:"ka", room, sid}          (keepalive a cada 5s)
//  Cliente  -> relay  : {op:"leave", room, sid}
//
// O relay apenas repassa os pacotes DATA entre o cliente e o anfitrião. O app do
// anfitrião abre um socket local por sessão para o Minecraft (127.0.0.1:19132),
// então o jogo enxerga cada jogador remoto como um jogador da rede local.

const CTRL = 0xc0;
const DATA = 0xd0;

const encodeCtrl = (obj) => Buffer.concat([Buffer.from([CTRL]), Buffer.from(JSON.stringify(obj), 'utf8')]);

function encodeData(sid, payload) {
  const b = Buffer.allocUnsafe(5 + payload.length);
  b[0] = DATA;
  b.writeUInt32BE(sid >>> 0, 1);
  payload.copy(b, 5);
  return b;
}

function decode(buf) {
  if (!buf.length) return null;
  if (buf[0] === CTRL) {
    try { return { type: 'ctrl', msg: JSON.parse(buf.subarray(1).toString('utf8')) }; } catch { return null; }
  }
  if (buf[0] === DATA && buf.length >= 5) {
    return { type: 'data', sid: buf.readUInt32BE(1), payload: buf.subarray(5) };
  }
  return null;
}

module.exports = { CTRL, DATA, encodeCtrl, encodeData, decode };

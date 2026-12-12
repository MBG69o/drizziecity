// Utilitários mínimos de RakNet (Minecraft Bedrock) para descoberta de mundos LAN.
// Unconnected Ping (0x01) -> Unconnected Pong (0x1c) com a string MOTD:
// "MCPE;<motd>;<protocolo>;<versão>;<jogadores>;<máx>;<guid>;<mundo>;<modo>;<1>;<portaV4>;<portaV6>;"

const MAGIC = Buffer.from('00ffff00fefefefefdfdfdfd12345678', 'hex');
const ID_UNCONNECTED_PING = 0x01;
const ID_UNCONNECTED_PING_OPEN = 0x02;
const ID_UNCONNECTED_PONG = 0x1c;

function buildPing(clientGuid = 0x1234n) {
  const b = Buffer.alloc(1 + 8 + 16 + 8);
  b[0] = ID_UNCONNECTED_PING;
  b.writeBigInt64BE(BigInt(Date.now()), 1);
  MAGIC.copy(b, 9);
  b.writeBigInt64BE(BigInt(clientGuid), 25);
  return b;
}

function isPing(buf) {
  return buf.length >= 25 && (buf[0] === ID_UNCONNECTED_PING || buf[0] === ID_UNCONNECTED_PING_OPEN) && buf.subarray(9, 25).equals(MAGIC);
}

function isPong(buf) {
  return buf.length >= 35 && buf[0] === ID_UNCONNECTED_PONG && buf.subarray(17, 33).equals(MAGIC);
}

function buildPong(pingTime, serverGuid, motd) {
  const str = Buffer.from(motd, 'utf8');
  const b = Buffer.alloc(1 + 8 + 8 + 16 + 2 + str.length);
  b[0] = ID_UNCONNECTED_PONG;
  b.writeBigInt64BE(BigInt(pingTime), 1);
  b.writeBigInt64BE(BigInt(serverGuid), 9);
  MAGIC.copy(b, 17);
  b.writeUInt16BE(str.length, 33);
  str.copy(b, 35);
  return b;
}

function parsePong(buf) {
  if (!isPong(buf)) return null;
  const len = buf.readUInt16BE(33);
  const motd = buf.subarray(35, 35 + len).toString('utf8');
  const f = motd.split(';');
  return {
    raw: motd,
    serverGuid: buf.readBigInt64BE(9),
    edition: f[0], name: f[1], protocol: Number(f[2]), version: f[3],
    players: Number(f[4]), maxPlayers: Number(f[5]), world: f[7], gamemode: f[8],
    portV4: Number(f[10]) || null, portV6: Number(f[11]) || null,
  };
}

// Reescreve as portas anunciadas no pong para a porta local do túnel
function rewritePongPort(buf, port) {
  if (!isPong(buf)) return buf;
  const len = buf.readUInt16BE(33);
  const f = buf.subarray(35, 35 + len).toString('utf8').split(';');
  if (f.length > 11) { f[10] = String(port); f[11] = String(port + 1); }
  return buildPong(buf.readBigInt64BE(1), buf.readBigInt64BE(9), f.join(';'));
}

module.exports = { MAGIC, buildPing, isPing, isPong, buildPong, parsePong, rewritePongPort };

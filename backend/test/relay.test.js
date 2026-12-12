// Teste ponta a ponta do túnel: Minecraft "falso" (anfitrião) <-> relay <-> Minecraft "falso" (cliente)
const test = require('node:test');
const assert = require('node:assert');
const dgram = require('node:dgram');
const { RelayServer } = require('../src/relay/server');
const { HostAgent, ClientAgent, detectLocalWorld } = require('../src/relay/agents');
const R = require('../src/relay/raknet');

const MOTD = 'MCPE;Mundo do Teste;712;1.21.40;1;8;1234567890;Ilha;Survival;1;19132;19133;';

// Simula o Minecraft que abriu o mundo para LAN: responde pings e ecoa os outros pacotes
function fakeMinecraftServer() {
  const s = dgram.createSocket('udp4');
  const peers = new Set();
  s.on('message', (m, r) => {
    peers.add(`${r.address}:${r.port}`);
    if (R.isPing(m)) s.send(R.buildPong(m.readBigInt64BE(1), 999n, MOTD), r.port, r.address);
    else s.send(Buffer.concat([Buffer.from('ECO:'), m]), r.port, r.address);
  });
  return new Promise((res) => s.bind(0, '127.0.0.1', () => res({ sock: s, port: s.address().port, peers })));
}

const once = (sock) => new Promise((res) => sock.once('message', (m) => res(m)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('túnel completo Minecraft Bedrock', async () => {
  const mc = await fakeMinecraftServer();

  const info = await detectLocalWorld({ port: mc.port });
  assert.equal(info.name, 'Mundo do Teste');
  assert.equal(info.world, 'Ilha');

  const relay = new RelayServer();
  const relayPort = await relay.listen(0, '127.0.0.1');
  const room = relay.createRoom({ ownerId: 1, ownerName: 'host', name: info.name, world: info.world });

  const host = new HostAgent({ relayHost: '127.0.0.1', relayPort, room: room.id, key: room.key, mcPort: mc.port });
  const online = new Promise((r) => host.once('online', r));
  await host.start();
  await online;
  assert.equal(relay.listRooms().length, 1, 'sala deve aparecer como online');

  // Dois jogadores entram
  const c1 = new ClientAgent({ relayHost: '127.0.0.1', relayPort, room: room.id, localPort: 0, localHost: '127.0.0.1' });
  const c2 = new ClientAgent({ relayHost: '127.0.0.1', relayPort, room: room.id, localPort: 0, localHost: '127.0.0.1' });
  await c1.start(); await c2.start();
  assert.notEqual(c1.sid, c2.sid);

  // Jogo do jogador 1 descobre o mundo (ping -> pong com porta reescrita)
  const game1 = dgram.createSocket('udp4');
  await new Promise((r) => game1.bind(0, '127.0.0.1', r));
  game1.send(R.buildPing(), c1.localPort, '127.0.0.1');
  const pong = R.parsePong(await once(game1));
  assert.equal(pong.name, 'Mundo do Teste');
  assert.equal(pong.portV4, c1.localPort, 'porta do MOTD deve apontar para o túnel local');

  // Tráfego de jogo
  game1.send(Buffer.from([0x05, 1, 2, 3]), c1.localPort, '127.0.0.1');
  const echo = await once(game1);
  assert.deepEqual(echo, Buffer.concat([Buffer.from('ECO:'), Buffer.from([0x05, 1, 2, 3])]));

  const game2 = dgram.createSocket('udp4');
  await new Promise((r) => game2.bind(0, '127.0.0.1', r));
  game2.send(Buffer.from('jogador2'), c2.localPort, '127.0.0.1');
  assert.equal((await once(game2)).toString(), 'ECO:jogador2');

  // O Minecraft anfitrião enxerga cada jogador como um endereço diferente
  await sleep(50);
  assert.ok(mc.peers.size >= 3, 'detect + 2 jogadores com portas distintas');
  assert.equal(relay.listRooms()[0].players, 3);

  // Um pacote grande (como chunks do mundo) também passa
  const big = Buffer.alloc(1400, 7);
  game2.send(big, c2.localPort, '127.0.0.1');
  assert.equal((await once(game2)).length, 1404);

  // Saída
  c1.stop();
  await sleep(150);
  assert.equal(relay.listRooms()[0].players, 2);

  // Segurança: chave errada não assume a sala
  const intruder = new HostAgent({ relayHost: '127.0.0.1', relayPort, room: room.id, key: 'errada', mcPort: mc.port });
  const err = new Promise((r) => intruder.once('error-msg', r));
  await intruder.start();
  assert.equal(await err, 'Sala inválida');
  intruder.stop();

  c2.stop(); host.stop(); game1.close(); game2.close(); mc.sock.close();
  await sleep(100);
  relay.close();
});

#!/usr/bin/env node
// Túnel Minecraft para PC (Windows/Linux/Mac, Bedrock) — mesma função do app Android.
//
//  Compartilhar:  node tools/mc-tunnel.js host --api http://SERVIDOR:3000 --login usuario --password senha
//  Entrar:        node tools/mc-tunnel.js join  --api http://SERVIDOR:3000 --login usuario --password senha --room ABCD1234
//  Ver mundos:    node tools/mc-tunnel.js list  --api ... --login ... --password ...
//
// Opção --mode server (no join) escuta em 127.0.0.1:19140 em vez de 19132 (adicione como servidor).
const { detectLocalWorld, HostAgent, ClientAgent } = require('../src/relay/agents');

const args = Object.fromEntries(process.argv.slice(3).join(' ').split('--').filter(Boolean)
  .map((s) => { const [k, ...v] = s.trim().split(' '); return [k, v.join(' ')]; }));
const cmd = process.argv[2];

async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${args.api}${path}`, {
    method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || res.statusText);
  return json;
}

(async () => {
  if (!['host', 'join', 'list'].includes(cmd) || !args.api) {
    console.log('Uso: mc-tunnel.js <host|join|list> --api URL --login USUARIO --password SENHA [--room ID] [--mode lan|server]');
    process.exit(1);
  }
  const { token } = await api('/api/auth/login', { method: 'POST', body: { login: args.login, password: args.password } });

  if (cmd === 'list') {
    const { rooms } = await api('/api/mc/rooms', { token });
    if (!rooms.length) console.log('Nenhum mundo online.');
    for (const r of rooms) console.log(`${r.id}  ${r.name}  (${r.players}/${r.maxPlayers})  v${r.version}  por ${r.owner.username}`);
    return;
  }

  if (cmd === 'host') {
    const world = await detectLocalWorld();
    if (!world) {
      console.error('Nenhum mundo LAN encontrado em 127.0.0.1:19132. Abra um mundo com "Visível para jogadores LAN" ligado.');
      process.exit(1);
    }
    console.log(`Mundo detectado: ${world.world} — ${world.name} (v${world.version}, ${world.gamemode})`);
    const { relay, room, hostKey } = await api('/api/mc/rooms', {
      method: 'POST', token, body: { name: world.name, world: world.world, version: world.version, gamemode: world.gamemode },
    });
    const agent = new HostAgent({ relayHost: relay.host, relayPort: relay.port, room: room.id, key: hostKey });
    agent.on('online', () => console.log(`✔ Mundo online! Código da sala: ${room.id}`));
    agent.on('peer', (sid) => console.log(`+ Jogador conectado (sessão ${sid})`));
    agent.on('peerleft', (sid) => console.log(`- Jogador saiu (sessão ${sid})`));
    agent.on('warn', (m) => console.warn('!', m));
    await agent.start();
    process.on('SIGINT', async () => { agent.stop(); await api(`/api/mc/rooms/${room.id}`, { method: 'DELETE', token }).catch(() => {}); process.exit(0); });
  }

  if (cmd === 'join') {
    const { relay } = await api('/api/mc/rooms', { token });
    const server = args.mode === 'server';
    const agent = new ClientAgent({
      relayHost: relay.host, relayPort: relay.port, room: (args.room || '').toUpperCase(),
      localPort: server ? 19140 : 19132, localHost: server ? '127.0.0.1' : '0.0.0.0',
    });
    await agent.start();
    console.log(server
      ? '✔ Conectado! No Minecraft: Jogar > Servidores > Adicionar servidor > 127.0.0.1 porta 19140'
      : '✔ Conectado! Abra o Minecraft: o mundo aparece em Jogar > Amigos (Jogos na LAN).');
    process.on('SIGINT', () => { agent.stop(); setTimeout(() => process.exit(0), 100); });
  }
})().catch((e) => { console.error('Erro:', e.message); process.exit(1); });

// Agentes do túnel (mesma lógica do app Android, em Node — servem para PC e para testes)
const dgram = require('node:dgram');
const { EventEmitter } = require('node:events');
const { encodeCtrl, encodeData, decode } = require('./protocol');
const { buildPing, parsePong, isPong, rewritePongPort } = require('./raknet');

// Pergunta ao Minecraft local se há um mundo aberto para LAN
function detectLocalWorld({ host = '127.0.0.1', port = 19132, timeout = 1500 } = {}) {
  return new Promise((resolve) => {
    const s = dgram.createSocket('udp4');
    const t = setTimeout(() => { s.close(); resolve(null); }, timeout);
    s.on('message', (m) => {
      const info = parsePong(m);
      if (info) { clearTimeout(t); s.close(); resolve(info); }
    });
    s.bind(0, () => s.send(buildPing(), port, host));
  });
}

// ANFITRIÃO: recebe jogadores pelo relay e repassa ao Minecraft local
class HostAgent extends EventEmitter {
  constructor({ relayHost, relayPort, room, key, mcHost = '127.0.0.1', mcPort = 19132 }) {
    super();
    Object.assign(this, { relayHost, relayPort, room, key, mcHost, mcPort });
    this.peers = new Map(); // sid -> { sock, lastSeen }
    this.relay = dgram.createSocket('udp4');
    this.relay.on('message', (m) => this._fromRelay(m));
  }

  async start() {
    await new Promise((r) => this.relay.bind(0, r));
    const announce = async () => {
      const motd = await detectLocalWorld({ host: this.mcHost, port: this.mcPort, timeout: 1000 });
      if (!motd) this.emit('warn', 'Minecraft não respondeu — o mundo está aberto para LAN?');
      this._ctrl({ op: 'host', room: this.room, key: this.key, motd: motd && { name: motd.name, world: motd.world, version: motd.version, gamemode: motd.gamemode } });
    };
    await announce();
    this.timer = setInterval(announce, 5000);
    this.sweeper = setInterval(() => {
      for (const [sid, p] of this.peers) if (Date.now() - p.lastSeen > 60_000) this._dropPeer(sid);
    }, 10_000);
  }

  stop() {
    clearInterval(this.timer); clearInterval(this.sweeper);
    for (const sid of [...this.peers.keys()]) this._dropPeer(sid);
    this.relay.close();
  }

  _ctrl(o) { this.relay.send(encodeCtrl(o), this.relayPort, this.relayHost); }

  _fromRelay(m) {
    const pkt = decode(m);
    if (!pkt) return;
    if (pkt.type === 'ctrl') {
      const { op, sid, msg } = pkt.msg;
      if (op === 'hostok' && !this.online) { this.online = true; this.emit('online'); }
      else if (op === 'peer') this.emit('peer', sid);
      else if (op === 'peerleft') this._dropPeer(sid);
      else if (op === 'error') this.emit('error-msg', msg);
      return;
    }
    let peer = this.peers.get(pkt.sid);
    if (!peer) peer = this._createPeer(pkt.sid);
    peer.lastSeen = Date.now();
    peer.sock.send(pkt.payload, this.mcPort, this.mcHost);
  }

  // Um socket local por jogador => o Minecraft vê endereços diferentes para cada um
  _createPeer(sid) {
    const sock = dgram.createSocket('udp4');
    const peer = { sock, lastSeen: Date.now() };
    sock.on('message', (m) => this.relay.send(encodeData(sid, m), this.relayPort, this.relayHost));
    sock.bind(0);
    this.peers.set(sid, peer);
    return peer;
  }

  _dropPeer(sid) {
    const p = this.peers.get(sid);
    if (!p) return;
    p.sock.close();
    this.peers.delete(sid);
    this.emit('peerleft', sid);
  }
}

// CLIENTE: finge ser um servidor LAN local e manda tudo pelo relay
//  mode "lan"    -> escuta em 0.0.0.0:19132 e aparece na aba Amigos/LAN do Minecraft
//  mode "server" -> escuta em 127.0.0.1:<localPort>; adicione como servidor externo
class ClientAgent extends EventEmitter {
  constructor({ relayHost, relayPort, room, localPort = 19132, localHost = '0.0.0.0' }) {
    super();
    Object.assign(this, { relayHost, relayPort, room, localPort, localHost });
    this.sid = null;
    this.game = null; // endereço do Minecraft deste aparelho
    this.relay = dgram.createSocket('udp4');
    this.local = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    this.relay.on('message', (m) => this._fromRelay(m));
    this.local.on('message', (m, r) => this._fromGame(m, r));
  }

  async start() {
    await new Promise((r) => this.relay.bind(0, r));
    await new Promise((res, rej) => {
      this.local.once('error', rej);
      this.local.bind(this.localPort, this.localHost, () => { this.local.setBroadcast(true); res(); });
    });
    this.localPort = this.local.address().port;
    this._join();
    this.timer = setInterval(() => (this.sid != null ? this._ctrl({ op: 'ka', room: this.room, sid: this.sid }) : this._join()), 5000);
    return new Promise((res, rej) => {
      this.once('joined', res);
      this.once('error-msg', rej);
    });
  }

  stop() {
    clearInterval(this.timer);
    if (this.sid != null) this._ctrl({ op: 'leave', room: this.room, sid: this.sid });
    setTimeout(() => { this.relay.close(); this.local.close(); }, 50);
  }

  _join() { this._ctrl({ op: 'join', room: this.room }); }
  _ctrl(o) { this.relay.send(encodeCtrl(o), this.relayPort, this.relayHost); }

  _fromRelay(m) {
    const pkt = decode(m);
    if (!pkt) return;
    if (pkt.type === 'ctrl') {
      const { op, sid, msg, rejoin } = pkt.msg;
      if (op === 'joined') { this.sid = sid; this.emit('joined', sid); }
      else if (op === 'error') { if (rejoin) { this.sid = null; this._join(); } else this.emit('error-msg', msg); }
      return;
    }
    if (pkt.sid !== this.sid || !this.game) return;
    // Corrige a porta anunciada no pong para a porta local do túnel
    const out = isPong(pkt.payload) ? rewritePongPort(pkt.payload, this.localPort) : pkt.payload;
    this.local.send(out, this.game.port, this.game.address);
  }

  _fromGame(m, rinfo) {
    if (this.sid == null) return;
    this.game = { address: rinfo.address, port: rinfo.port };
    this.relay.send(encodeData(this.sid, m), this.relayPort, this.relayHost);
  }
}

module.exports = { detectLocalWorld, HostAgent, ClientAgent };

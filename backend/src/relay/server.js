// Servidor relay UDP: conecta anfitriões e jogadores de Minecraft Bedrock pela internet.
const dgram = require('node:dgram');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { encodeCtrl, encodeData, decode } = require('./protocol');

const HOST_TIMEOUT = 20_000;
const PEER_TIMEOUT = 30_000;
const MAX_PEERS = 10;

class RelayServer extends EventEmitter {
  constructor() {
    super();
    this.rooms = new Map();   // roomId -> sala
    this.sessions = new Map(); // sid -> { room, addr, port, lastSeen }
    this.nextSid = crypto.randomInt(1, 1_000_000);
    this.sock = dgram.createSocket('udp4');
    this.sock.on('message', (m, rinfo) => this._onMessage(m, rinfo));
    this.sock.on('error', (e) => console.error('[relay] erro:', e.message));
    this.timer = setInterval(() => this._sweep(), 5000);
    this.timer.unref?.();
  }

  listen(port, host = '0.0.0.0') {
    return new Promise((res) => this.sock.bind(port, host, () => res(this.sock.address().port)));
  }

  close() { clearInterval(this.timer); this.sock.close(); }

  // Chamado pela API REST quando um usuário compartilha um mundo
  createRoom({ ownerId, ownerName, name, world, version, gamemode, maxPlayers = MAX_PEERS, isPublic = true, guildId = null }) {
    // Um mundo por usuário
    for (const [id, r] of this.rooms) if (r.ownerId === ownerId) this.closeRoom(id);
    const id = crypto.randomBytes(4).toString('hex').toUpperCase();
    const room = {
      id, key: crypto.randomBytes(16).toString('hex'), ownerId, ownerName,
      name, world, version, gamemode, maxPlayers: Math.min(maxPlayers, MAX_PEERS), isPublic, guildId,
      host: null, hostSeen: Date.now(), peers: new Set(), createdAt: Date.now(),
    };
    this.rooms.set(id, room);
    this.emit('rooms');
    return room;
  }

  closeRoom(id) {
    const room = this.rooms.get(id);
    if (!room) return;
    for (const sid of room.peers) this.sessions.delete(sid);
    this.rooms.delete(id);
    this.emit('rooms');
  }

  listRooms(filter = () => true) {
    return [...this.rooms.values()].filter((r) => r.host && filter(r)).map((r) => this.publicRoom(r));
  }

  publicRoom(r) {
    return {
      id: r.id, name: r.name, world: r.world, version: r.version, gamemode: r.gamemode,
      players: r.peers.size + 1, maxPlayers: r.maxPlayers + 1, isPublic: r.isPublic, guildId: r.guildId,
      online: !!r.host, owner: { id: r.ownerId, username: r.ownerName }, createdAt: r.createdAt,
    };
  }

  _send(buf, addr, port) { this.sock.send(buf, port, addr); }

  _onMessage(m, rinfo) {
    const pkt = decode(m);
    if (!pkt) return;
    if (pkt.type === 'data') return this._onData(pkt, rinfo);
    const { msg } = pkt;
    const room = this.rooms.get(msg.room);

    switch (msg.op) {
      case 'host': {
        if (!room || room.key !== msg.key) return this._send(encodeCtrl({ op: 'error', msg: 'Sala inválida' }), rinfo.address, rinfo.port);
        const wasOffline = !room.host;
        room.host = { addr: rinfo.address, port: rinfo.port };
        room.hostSeen = Date.now();
        if (msg.motd) Object.assign(room, pickMotd(msg.motd));
        this._send(encodeCtrl({ op: 'hostok', room: room.id }), rinfo.address, rinfo.port);
        if (wasOffline) this.emit('rooms');
        break;
      }
      case 'join': {
        if (!room || !room.host) return this._send(encodeCtrl({ op: 'error', msg: 'Mundo offline' }), rinfo.address, rinfo.port);
        // Reaproveita a sessão se o mesmo cliente reenviar o join
        for (const sid of room.peers) {
          const s = this.sessions.get(sid);
          if (s.addr === rinfo.address && s.port === rinfo.port) {
            s.lastSeen = Date.now();
            return this._send(encodeCtrl({ op: 'joined', sid }), rinfo.address, rinfo.port);
          }
        }
        if (room.peers.size >= room.maxPlayers) return this._send(encodeCtrl({ op: 'error', msg: 'Mundo cheio' }), rinfo.address, rinfo.port);
        const sid = this.nextSid++ >>> 0;
        this.sessions.set(sid, { room: room.id, addr: rinfo.address, port: rinfo.port, lastSeen: Date.now() });
        room.peers.add(sid);
        this._send(encodeCtrl({ op: 'joined', sid }), rinfo.address, rinfo.port);
        this._send(encodeCtrl({ op: 'peer', sid }), room.host.addr, room.host.port);
        this.emit('rooms');
        break;
      }
      case 'ka': {
        const s = this.sessions.get(msg.sid);
        if (s && s.addr === rinfo.address && s.port === rinfo.port) s.lastSeen = Date.now();
        else this._send(encodeCtrl({ op: 'error', msg: 'Sessão expirada', rejoin: true }), rinfo.address, rinfo.port);
        break;
      }
      case 'leave': {
        const s = this.sessions.get(msg.sid);
        if (s && s.addr === rinfo.address && s.port === rinfo.port) this._dropSession(msg.sid);
        break;
      }
    }
  }

  _onData({ sid, payload }, rinfo) {
    const s = this.sessions.get(sid);
    if (!s) return;
    const room = this.rooms.get(s.room);
    if (!room || !room.host) return;
    if (rinfo.address === s.addr && rinfo.port === s.port) {
      // cliente -> anfitrião
      s.lastSeen = Date.now();
      this._send(encodeData(sid, payload), room.host.addr, room.host.port);
    } else if (rinfo.address === room.host.addr && rinfo.port === room.host.port) {
      // anfitrião -> cliente
      this._send(encodeData(sid, payload), s.addr, s.port);
    }
  }

  _dropSession(sid) {
    const s = this.sessions.get(sid);
    if (!s) return;
    this.sessions.delete(sid);
    const room = this.rooms.get(s.room);
    if (room) {
      room.peers.delete(sid);
      if (room.host) this._send(encodeCtrl({ op: 'peerleft', sid }), room.host.addr, room.host.port);
    }
    this.emit('rooms');
  }

  _sweep() {
    const t = Date.now();
    for (const [sid, s] of this.sessions) if (t - s.lastSeen > PEER_TIMEOUT) this._dropSession(sid);
    for (const [id, r] of this.rooms) {
      if (t - r.hostSeen > HOST_TIMEOUT) {
        // Dá 2 minutos para o anfitrião se conectar pela primeira vez / reconectar
        if (r.host || t - r.hostSeen > 120_000) this.closeRoom(id);
      }
    }
  }
}

function pickMotd(m) {
  const out = {};
  for (const k of ['name', 'world', 'version', 'gamemode']) if (typeof m[k] === 'string') out[k] = m[k].slice(0, 64);
  return out;
}

module.exports = { RelayServer };

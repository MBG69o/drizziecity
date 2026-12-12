// Chat em tempo real (guildas e lives) com Socket.IO
const { Server } = require('socket.io');
const { db, now } = require('./db');
const { verifyToken } = require('./auth');
const { roleOf } = require('./routes/guilds');
const { viewerCounts } = require('./routes/streams');

module.exports = function realtime(httpServer, relay) {
  const io = new Server(httpServer, { cors: { origin: '*' } });
  const getUser = db.prepare('SELECT id, username, display_name FROM users WHERE id = ?');
  const insertMsg = db.prepare('INSERT INTO guild_messages (guild_id, user_id, content, created_at) VALUES (?, ?, ?, ?)');

  io.use((socket, next) => {
    const payload = verifyToken(socket.handshake.auth?.token || socket.handshake.query?.token);
    const user = payload && getUser.get(payload.uid);
    if (!user) return next(new Error('unauthorized'));
    socket.user = { id: user.id, username: user.username, displayName: user.display_name };
    next();
  });

  const countViewers = (streamId) => {
    const n = io.sockets.adapter.rooms.get(`stream:${streamId}`)?.size || 0;
    viewerCounts.set(streamId, n);
    io.to(`stream:${streamId}`).emit('stream:viewers', { streamId, viewers: n });
  };

  // Lista de mundos Minecraft atualizada em tempo real
  relay.on('rooms', () => io.emit('mc:rooms-changed'));

  io.on('connection', (socket) => {
    const lastMsg = { t: 0 };
    const rateOk = () => { const t = Date.now(); if (t - lastMsg.t < 500) return false; lastMsg.t = t; return true; };

    // ---- Guildas
    socket.on('guild:join', ({ guildId }, ack) => {
      if (!roleOf(Number(guildId), socket.user.id)) return ack?.({ error: 'Você não é membro' });
      socket.join(`guild:${guildId}`);
      ack?.({ ok: true });
    });
    socket.on('guild:leave', ({ guildId }) => socket.leave(`guild:${guildId}`));
    socket.on('guild:message', ({ guildId, content }, ack) => {
      guildId = Number(guildId);
      content = String(content || '').trim().slice(0, 1000);
      if (!content || !rateOk()) return ack?.({ error: 'Mensagem inválida' });
      if (!roleOf(guildId, socket.user.id)) return ack?.({ error: 'Você não é membro' });
      const info = insertMsg.run(guildId, socket.user.id, content, now());
      const msg = { id: Number(info.lastInsertRowid), guildId, content, createdAt: now(), user: socket.user };
      io.to(`guild:${guildId}`).emit('guild:message', msg);
      ack?.({ ok: true });
    });

    // ---- Lives (chat efêmero + contador de espectadores)
    socket.on('stream:join', ({ streamId }) => {
      socket.join(`stream:${streamId}`);
      socket.data.streams = [...(socket.data.streams || []), Number(streamId)];
      countViewers(Number(streamId));
    });
    socket.on('stream:leave', ({ streamId }) => { socket.leave(`stream:${streamId}`); countViewers(Number(streamId)); });
    socket.on('stream:message', ({ streamId, content }) => {
      content = String(content || '').trim().slice(0, 300);
      if (!content || !rateOk()) return;
      io.to(`stream:${streamId}`).emit('stream:message', { streamId: Number(streamId), content, createdAt: now(), user: socket.user });
    });

    socket.on('disconnect', () => {
      for (const id of socket.data.streams || []) countViewers(id);
    });
  });

  return io;
};

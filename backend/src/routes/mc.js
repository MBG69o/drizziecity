// API dos mundos Minecraft compartilhados (o tráfego do jogo vai pelo relay UDP)
const express = require('express');
const cfg = require('../config');
const { requireAuth } = require('../auth');
const { roleOf } = require('./guilds');

module.exports = function mcRoutes(relay) {
  const r = express.Router();
  r.use(requireAuth);

  const relayInfo = { host: cfg.publicHost, port: cfg.relayPort };

  // Mundos públicos + mundos das minhas guildas + dos meus amigos (quem eu sigo)
  r.get('/rooms', (req, res) => {
    const rooms = relay.listRooms((room) =>
      room.isPublic || room.ownerId === req.user.id || (room.guildId && roleOf(room.guildId, req.user.id)));
    res.json({ relay: relayInfo, rooms });
  });

  // Compartilhar meu mundo
  r.post('/rooms', (req, res) => {
    const { name, world, version, gamemode, maxPlayers, isPublic = true, guildId = null } = req.body || {};
    if (guildId && !roleOf(Number(guildId), req.user.id)) return res.status(403).json({ error: 'Você não é dessa guilda' });
    const room = relay.createRoom({
      ownerId: req.user.id, ownerName: req.user.username,
      name: String(name || `Mundo de ${req.user.username}`).slice(0, 64),
      world: String(world || '').slice(0, 64), version: String(version || ''), gamemode: String(gamemode || ''),
      maxPlayers: Number(maxPlayers) || 10, isPublic: !!isPublic, guildId: guildId ? Number(guildId) : null,
    });
    res.json({ relay: relayInfo, room: relay.publicRoom(room), hostKey: room.key });
  });

  r.delete('/rooms/:id', (req, res) => {
    const room = relay.rooms.get(req.params.id);
    if (!room || room.ownerId !== req.user.id) return res.status(404).json({ error: 'Sala não encontrada' });
    relay.closeRoom(room.id);
    res.json({ ok: true });
  });

  return r;
};

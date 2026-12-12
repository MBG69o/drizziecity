const express = require('express');
const { db, now } = require('../db');
const { requireAuth } = require('../auth');

const r = express.Router();
r.use(requireAuth);

const guildRow = (g, userId) => {
  const members = db.prepare('SELECT COUNT(*) c FROM guild_members WHERE guild_id = ?').get(g.id).c;
  const me = db.prepare('SELECT role FROM guild_members WHERE guild_id = ? AND user_id = ?').get(g.id, userId);
  return {
    id: g.id, name: g.name, tag: g.tag, description: g.description, game: g.game,
    isPublic: !!g.is_public, ownerId: g.owner_id, members, myRole: me?.role ?? null, createdAt: g.created_at,
  };
};

const roleOf = (guildId, userId) =>
  db.prepare('SELECT role FROM guild_members WHERE guild_id = ? AND user_id = ?').get(guildId, userId)?.role;

// Lista: ?mine=1 para só as minhas, ?q= para buscar
r.get('/', (req, res) => {
  let rows;
  if (req.query.mine) {
    rows = db.prepare(`SELECT g.* FROM guilds g JOIN guild_members m ON m.guild_id = g.id
                       WHERE m.user_id = ? ORDER BY g.name`).all(req.user.id);
  } else {
    const q = `%${String(req.query.q || '').slice(0, 30)}%`;
    rows = db.prepare('SELECT * FROM guilds WHERE is_public = 1 AND (name LIKE ? OR game LIKE ?) ORDER BY id DESC LIMIT 50').all(q, q);
  }
  res.json(rows.map((g) => guildRow(g, req.user.id)));
});

r.post('/', (req, res) => {
  const { name, tag, description, game, isPublic = true } = req.body || {};
  if (!name || name.length < 3 || name.length > 32) return res.status(400).json({ error: 'Nome deve ter 3-32 caracteres' });
  if (!/^[A-Za-z0-9]{2,5}$/.test(tag || '')) return res.status(400).json({ error: 'Tag deve ter 2-5 letras/números' });
  try {
    const info = db.prepare(
      'INSERT INTO guilds (name, tag, description, game, is_public, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(name, tag.toUpperCase(), (description || '').slice(0, 500), (game || '').slice(0, 40), isPublic ? 1 : 0, req.user.id, now());
    db.prepare("INSERT INTO guild_members (guild_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)").run(info.lastInsertRowid, req.user.id, now());
    res.json(guildRow(db.prepare('SELECT * FROM guilds WHERE id = ?').get(info.lastInsertRowid), req.user.id));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Já existe uma guilda com esse nome' });
    throw e;
  }
});

r.get('/:id', (req, res) => {
  const g = db.prepare('SELECT * FROM guilds WHERE id = ?').get(Number(req.params.id));
  if (!g) return res.status(404).json({ error: 'Guilda não encontrada' });
  const members = db.prepare(`SELECT u.id, u.username, u.display_name, m.role FROM guild_members m
                              JOIN users u ON u.id = m.user_id WHERE m.guild_id = ?
                              ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.username`).all(g.id);
  res.json({ ...guildRow(g, req.user.id), memberList: members.map((m) => ({ id: m.id, username: m.username, displayName: m.display_name, role: m.role })) });
});

r.post('/:id/join', (req, res) => {
  const g = db.prepare('SELECT * FROM guilds WHERE id = ?').get(Number(req.params.id));
  if (!g) return res.status(404).json({ error: 'Guilda não encontrada' });
  if (!g.is_public) return res.status(403).json({ error: 'Guilda privada: peça um convite' });
  db.prepare("INSERT OR IGNORE INTO guild_members (guild_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)").run(g.id, req.user.id, now());
  res.json(guildRow(g, req.user.id));
});

r.post('/:id/leave', (req, res) => {
  const id = Number(req.params.id);
  if (roleOf(id, req.user.id) === 'owner') return res.status(400).json({ error: 'O dono não pode sair. Transfira ou apague a guilda.' });
  db.prepare('DELETE FROM guild_members WHERE guild_id = ? AND user_id = ?').run(id, req.user.id);
  res.json({ ok: true });
});

// Dono/admin: promover, rebaixar ou expulsar
r.post('/:id/members/:uid', (req, res) => {
  const id = Number(req.params.id), uid = Number(req.params.uid);
  const myRole = roleOf(id, req.user.id), target = roleOf(id, uid);
  const { action } = req.body || {}; // promote | demote | kick
  if (!target) return res.status(404).json({ error: 'Membro não encontrado' });
  if (target === 'owner') return res.status(403).json({ error: 'Não é possível alterar o dono' });
  if (action === 'kick' && (myRole === 'owner' || (myRole === 'admin' && target === 'member'))) {
    db.prepare('DELETE FROM guild_members WHERE guild_id = ? AND user_id = ?').run(id, uid);
  } else if ((action === 'promote' || action === 'demote') && myRole === 'owner') {
    db.prepare('UPDATE guild_members SET role = ? WHERE guild_id = ? AND user_id = ?').run(action === 'promote' ? 'admin' : 'member', id, uid);
  } else {
    return res.status(403).json({ error: 'Sem permissão' });
  }
  res.json({ ok: true });
});

r.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (roleOf(id, req.user.id) !== 'owner') return res.status(403).json({ error: 'Só o dono pode apagar a guilda' });
  db.prepare('DELETE FROM guilds WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Histórico do chat (as novas chegam pelo Socket.IO)
r.get('/:id/messages', (req, res) => {
  const id = Number(req.params.id);
  if (!roleOf(id, req.user.id)) return res.status(403).json({ error: 'Entre na guilda para ver o chat' });
  const before = Number(req.query.before) || Number.MAX_SAFE_INTEGER;
  const rows = db.prepare(`SELECT m.id, m.content, m.created_at, u.id uid, u.username, u.display_name
                           FROM guild_messages m JOIN users u ON u.id = m.user_id
                           WHERE m.guild_id = ? AND m.id < ? ORDER BY m.id DESC LIMIT 50`).all(id, before);
  res.json(rows.reverse().map((m) => ({
    id: m.id, content: m.content, createdAt: m.created_at,
    user: { id: m.uid, username: m.username, displayName: m.display_name },
  })));
});

module.exports = { router: r, roleOf };

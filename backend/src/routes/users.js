const express = require('express');
const { db, now } = require('../db');
const { requireAuth } = require('../auth');
const { publicUser } = require('./auth');

const r = express.Router();
r.use(requireAuth);

r.get('/search', (req, res) => {
  const q = `%${String(req.query.q || '').slice(0, 30)}%`;
  const rows = db.prepare('SELECT * FROM users WHERE username LIKE ? OR display_name LIKE ? LIMIT 30').all(q, q);
  res.json(rows.map(publicUser));
});

r.get('/:id', (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id));
  if (!u) return res.status(404).json({ error: 'Usuário não encontrado' });
  const followers = db.prepare('SELECT COUNT(*) c FROM follows WHERE following_id = ?').get(u.id).c;
  const following = db.prepare('SELECT COUNT(*) c FROM follows WHERE follower_id = ?').get(u.id).c;
  const isFollowing = !!db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(req.user.id, u.id);
  res.json({ ...publicUser(u), followers, following, isFollowing });
});

r.patch('/me', (req, res) => {
  const { displayName, bio, avatarUrl } = req.body || {};
  db.prepare(`UPDATE users SET
      display_name = COALESCE(?, display_name), bio = COALESCE(?, bio), avatar_url = COALESCE(?, avatar_url)
    WHERE id = ?`).run(displayName?.slice(0, 32) ?? null, bio?.slice(0, 280) ?? null, avatarUrl ?? null, req.user.id);
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)));
});

r.post('/:id/follow', (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'Você não pode seguir a si mesmo' });
  db.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').run(req.user.id, id, now());
  res.json({ ok: true });
});

r.delete('/:id/follow', (req, res) => {
  db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(req.user.id, Number(req.params.id));
  res.json({ ok: true });
});

module.exports = r;

// Lives: cada usuário tem um canal. O app publica em RTMP e os espectadores assistem em HLS.
const crypto = require('node:crypto');
const express = require('express');
const cfg = require('../config');
const { db, now } = require('../db');
const { requireAuth } = require('../auth');

const r = express.Router();
r.use(requireAuth);

const viewerCounts = new Map(); // streamId -> número (atualizado pelo realtime.js)

const streamRow = (s) => ({
  id: s.id, title: s.title, game: s.game, isLive: !!s.is_live, startedAt: s.started_at,
  viewers: viewerCounts.get(s.id) || 0,
  hlsUrl: `http://${cfg.publicHost}:${cfg.hlsPort}/live/${s.id}/index.m3u8`,
  user: { id: s.user_id, username: s.username, displayName: s.display_name },
});

const SELECT = 'SELECT s.*, u.username, u.display_name FROM streams s JOIN users u ON u.id = s.user_id';

function ensureChannel(userId) {
  let s = db.prepare('SELECT * FROM streams WHERE user_id = ?').get(userId);
  if (!s) {
    db.prepare('INSERT INTO streams (user_id, stream_secret, created_at) VALUES (?, ?, ?)')
      .run(userId, crypto.randomBytes(12).toString('hex'), now());
    s = db.prepare('SELECT * FROM streams WHERE user_id = ?').get(userId);
  }
  return s;
}

// Lives ao vivo agora
r.get('/live', (_req, res) => {
  res.json(db.prepare(`${SELECT} WHERE s.is_live = 1 ORDER BY s.started_at DESC`).all().map(streamRow));
});

// Meu canal + URL de publicação (secreta)
r.get('/me', (req, res) => {
  const s = ensureChannel(req.user.id);
  const full = db.prepare(`${SELECT} WHERE s.id = ?`).get(s.id);
  res.json({ ...streamRow(full), rtmpUrl: `rtmp://${cfg.publicHost}:${cfg.rtmpPort}/live/${s.id}?key=${s.stream_secret}` });
});

r.patch('/me', (req, res) => {
  const s = ensureChannel(req.user.id);
  const { title, game } = req.body || {};
  db.prepare('UPDATE streams SET title = COALESCE(?, title), game = COALESCE(?, game) WHERE id = ?')
    .run(title?.slice(0, 80) ?? null, game?.slice(0, 40) ?? null, s.id);
  res.json(streamRow(db.prepare(`${SELECT} WHERE s.id = ?`).get(s.id)));
});

// Gera nova chave (se vazou)
r.post('/me/reset-key', (req, res) => {
  const s = ensureChannel(req.user.id);
  db.prepare('UPDATE streams SET stream_secret = ? WHERE id = ?').run(crypto.randomBytes(12).toString('hex'), s.id);
  res.json({ ok: true });
});

r.get('/:id', (req, res) => {
  const s = db.prepare(`${SELECT} WHERE s.id = ?`).get(Number(req.params.id));
  if (!s) return res.status(404).json({ error: 'Canal não encontrado' });
  res.json(streamRow(s));
});

module.exports = { router: r, viewerCounts };

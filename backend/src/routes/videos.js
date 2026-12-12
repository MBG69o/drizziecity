// Upload e listagem das gravações de tela
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const cfg = require('../config');
const { db, now } = require('../db');
const { requireAuth } = require('../auth');

fs.mkdirSync(cfg.uploadsDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: cfg.uploadsDir,
    filename: (_req, _file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.mp4`),
  }),
  limits: { fileSize: cfg.maxUploadMb * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /video\/(mp4|quicktime|webm)/.test(file.mimetype) || file.originalname.endsWith('.mp4')),
});

const r = express.Router();

const videoRow = (v) => ({
  id: v.id, title: v.title, game: v.game, size: v.size, views: v.views, likes: v.likes, createdAt: v.created_at,
  url: `/files/${v.filename}`,
  user: { id: v.user_id, username: v.username, displayName: v.display_name },
});

const SELECT = `SELECT v.*, u.username, u.display_name FROM videos v JOIN users u ON u.id = v.user_id`;

r.get('/', requireAuth, (req, res) => {
  const rows = req.query.user
    ? db.prepare(`${SELECT} WHERE v.user_id = ? ORDER BY v.id DESC LIMIT 50`).all(Number(req.query.user))
    : db.prepare(`${SELECT} ORDER BY v.id DESC LIMIT 50`).all();
  res.json(rows.map(videoRow));
});

r.post('/', requireAuth, upload.single('video'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Envie o arquivo no campo "video" (mp4)' });
  const title = String(req.body.title || 'Gravação').slice(0, 80);
  const info = db.prepare('INSERT INTO videos (user_id, title, game, filename, size, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(req.user.id, title, String(req.body.game || '').slice(0, 40), req.file.filename, req.file.size, now());
  db.prepare('UPDATE users SET xp = xp + 10, level = 1 + (xp + 10) / 100 WHERE id = ?').run(req.user.id);
  res.json(videoRow(db.prepare(`${SELECT} WHERE v.id = ?`).get(info.lastInsertRowid)));
});

r.post('/:id/view', requireAuth, (req, res) => {
  db.prepare('UPDATE videos SET views = views + 1 WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

r.post('/:id/like', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('INSERT OR IGNORE INTO video_likes (video_id, user_id) VALUES (?, ?)').run(id, req.user.id);
  if (info.changes) db.prepare('UPDATE videos SET likes = likes + 1 WHERE id = ?').run(id);
  res.json({ ok: true });
});

r.delete('/:id', requireAuth, (req, res) => {
  const v = db.prepare('SELECT * FROM videos WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id);
  if (!v) return res.status(404).json({ error: 'Vídeo não encontrado' });
  fs.rm(path.join(cfg.uploadsDir, v.filename), { force: true }, () => {});
  db.prepare('DELETE FROM videos WHERE id = ?').run(v.id);
  res.json({ ok: true });
});

module.exports = r;

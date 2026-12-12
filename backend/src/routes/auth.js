const express = require('express');
const { db, now } = require('../db');
const { hashPassword, verifyPassword, signToken, requireAuth } = require('../auth');

const r = express.Router();

const USERNAME_RE = /^[a-zA-Z0-9_.]{3,20}$/;
const publicUser = (u) => u && ({
  id: u.id, username: u.username, displayName: u.display_name, bio: u.bio,
  avatarUrl: u.avatar_url, level: u.level, xp: u.xp, createdAt: u.created_at,
});

r.post('/register', (req, res) => {
  const { username, email, password, displayName } = req.body || {};
  if (!USERNAME_RE.test(username || '')) return res.status(400).json({ error: 'Usuário deve ter 3-20 caracteres (letras, números, _ e .)' });
  if (!/^\S+@\S+\.\S+$/.test(email || '')) return res.status(400).json({ error: 'E-mail inválido' });
  if (!password || password.length < 6) return res.status(400).json({ error: 'Senha precisa de pelo menos 6 caracteres' });
  try {
    const info = db.prepare(
      'INSERT INTO users (username, email, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(username, email, hashPassword(password), (displayName || username).slice(0, 32), now());
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    res.json({ token: signToken({ uid: user.id }), user: publicUser(user) });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Usuário ou e-mail já cadastrado' });
    throw e;
  }
});

r.post('/login', (req, res) => {
  const { login, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE username = ? OR email = ?').get(login || '', login || '');
  if (!user || !verifyPassword(password || '', user.password_hash)) {
    return res.status(401).json({ error: 'Usuário ou senha incorretos' });
  }
  res.json({ token: signToken({ uid: user.id }), user: publicUser(user) });
});

r.get('/me', requireAuth, (req, res) => {
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)));
});

module.exports = { router: r, publicUser };

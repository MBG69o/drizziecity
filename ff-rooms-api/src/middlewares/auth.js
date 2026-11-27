const crypto = require('crypto');

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/**
 * Marca req.isOrganizer quando o header X-API-Key confere.
 * Sem API_KEY configurada, todos são tratados como organizador (modo dev).
 */
function identify(apiKey) {
  return (req, res, next) => {
    req.isOrganizer = !apiKey || safeEqual(req.get('x-api-key') || '', apiKey);
    next();
  };
}

function requireOrganizer(req, res, next) {
  if (req.isOrganizer) return next();
  return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Header X-API-Key ausente ou inválido' } });
}

module.exports = { identify, requireOrganizer };

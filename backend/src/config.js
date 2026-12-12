const fs = require('node:fs');
const path = require('node:path');

// Carrega .env simples (sem dependência externa)
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

const env = (k, d) => process.env[k] ?? d;

module.exports = {
  port: Number(env('PORT', 3000)),
  publicHost: env('PUBLIC_HOST', 'localhost'),
  jwtSecret: env('JWT_SECRET', 'dev-secret-troque-isto'),
  rtmpPort: Number(env('RTMP_PORT', 1935)),
  hlsPort: Number(env('HLS_PORT', 8000)),
  ffmpegPath: env('FFMPEG_PATH', '/usr/bin/ffmpeg'),
  relayPort: Number(env('RELAY_PORT', 19200)),
  maxUploadMb: Number(env('MAX_UPLOAD_MB', 500)),
  dataDir: path.join(__dirname, '..', 'data'),
  uploadsDir: path.join(__dirname, '..', 'data', 'uploads'),
  mediaDir: path.join(__dirname, '..', 'data', 'media'),
};

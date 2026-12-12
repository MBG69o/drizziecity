const http = require('node:http');
const express = require('express');
const cors = require('cors');
const cfg = require('./config');
require('./db');
const { RelayServer } = require('./relay/server');

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const relay = new RelayServer();

app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'Nexus Arcade' }));
app.use('/api/auth', require('./routes/auth').router);
app.use('/api/users', require('./routes/users'));
app.use('/api/guilds', require('./routes/guilds').router);
app.use('/api/videos', require('./routes/videos'));
app.use('/api/streams', require('./routes/streams').router);
app.use('/api/mc', require('./routes/mc')(relay));
app.use('/files', express.static(cfg.uploadsDir, { maxAge: '7d' }));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Arquivo grande demais' : 'Erro interno' });
});

const server = http.createServer(app);
const io = require('./realtime')(server, relay);
require('./media')(io);

(async () => {
  const relayPort = await relay.listen(cfg.relayPort);
  server.listen(cfg.port, () => {
    console.log(`Nexus Arcade API  -> http://${cfg.publicHost}:${cfg.port}`);
    console.log(`Relay Minecraft   -> udp://${cfg.publicHost}:${relayPort}`);
    console.log(`Lives (RTMP/HLS)  -> rtmp://${cfg.publicHost}:${cfg.rtmpPort}/live  |  http://${cfg.publicHost}:${cfg.hlsPort}`);
  });
})();

// Servidor de lives: recebe RTMP do app e gera HLS para os espectadores (node-media-server v2)
const fs = require('node:fs');
const cfg = require('./config');
const { db, now } = require('./db');

module.exports = function startMedia(io) {
  let NodeMediaServer;
  try { NodeMediaServer = require('node-media-server'); }
  catch { console.warn('[media] node-media-server não instalado — lives desativadas'); return null; }

  fs.mkdirSync(cfg.mediaDir, { recursive: true });
  const nms = new NodeMediaServer({
    logType: 1,
    rtmp: { port: cfg.rtmpPort, chunk_size: 60000, gop_cache: true, ping: 30, ping_timeout: 60 },
    http: { port: cfg.hlsPort, mediaroot: cfg.mediaDir, allow_origin: '*' },
    trans: {
      ffmpeg: cfg.ffmpegPath,
      tasks: [{ app: 'live', hls: true, hlsFlags: '[hls_time=2:hls_list_size=4:hls_flags=delete_segments]', hlsKeep: false }],
    },
  });

  // StreamPath = /live/<streamId>, args.key = segredo do canal
  const parse = (streamPath) => Number(String(streamPath).split('/')[2]);

  nms.on('prePublish', (id, streamPath, args) => {
    const streamId = parse(streamPath);
    const s = db.prepare('SELECT * FROM streams WHERE id = ?').get(streamId);
    if (!s || s.stream_secret !== args.key) {
      console.warn(`[media] publicação recusada em ${streamPath}`);
      return nms.getSession(id)?.reject();
    }
    db.prepare('UPDATE streams SET is_live = 1, started_at = ? WHERE id = ?').run(now(), streamId);
    io.emit('stream:started', { streamId });
  });

  nms.on('donePublish', (_id, streamPath) => {
    const streamId = parse(streamPath);
    db.prepare('UPDATE streams SET is_live = 0 WHERE id = ?').run(streamId);
    io.emit('stream:ended', { streamId });
  });

  // Espectadores não podem publicar; só tocar (prePlay liberado)
  db.prepare('UPDATE streams SET is_live = 0').run(); // limpa estado após reinício
  nms.run();
  return nms;
};

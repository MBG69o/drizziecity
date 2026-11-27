const express = require('express');
const helmet = require('helmet');
const { RoomRepository } = require('./repositories/room.repository');
const { RoomService } = require('./services/room.service');
const { roomsRouter } = require('./routes/rooms.routes');
const { identify } = require('./middlewares/auth');
const { notFoundHandler, errorHandler } = require('./middlewares/error');
const { MODES, DEFAULT_RULES, DEFAULT_PLACEMENT_POINTS, DEFAULT_KILL_POINTS } = require('./domain/constants');

function createApp({ apiKey = process.env.API_KEY, dataFile = process.env.DATA_FILE, now } = {}) {
  const repository = new RoomRepository({ dataFile });
  const service = new RoomService({ repository, now });

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use(identify(apiKey));

  app.get('/health', (req, res) => res.json({ ok: true }));

  // Catálogo de modos/mapas/padrões, útil para montar o formulário de criação.
  app.get('/api/v1/meta', (req, res) => {
    res.json({
      modes: Object.entries(MODES).map(([key, m]) => ({
        key,
        label: m.label,
        maps: m.maps,
        teamSizes: m.teamSizes,
        fixedTeams: m.fixedTeams || null,
        maxPlayers: m.maxPlayers || null,
        resultType: m.resultType,
        defaults: m.defaults
      })),
      rules: DEFAULT_RULES,
      scoring: { placementPoints: DEFAULT_PLACEMENT_POINTS, killPoints: DEFAULT_KILL_POINTS }
    });
  });

  app.use('/api/v1/rooms', roomsRouter(service));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, service, repository };
}

module.exports = { createApp };

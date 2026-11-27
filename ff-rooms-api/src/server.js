require('dotenv').config();
const { createApp } = require('./app');

const port = Number(process.env.PORT) || 4000;
if (!process.env.API_KEY) {
  console.warn('[ff-rooms-api] API_KEY não definida: qualquer pessoa pode criar e alterar salas (use só em dev).');
}

const { app, service, repository } = createApp();
const server = app.listen(port, () => console.log(`[ff-rooms-api] ouvindo em http://localhost:${port}`));

function shutdown() {
  service.shutdown();
  repository.flush();
  server.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

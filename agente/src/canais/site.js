const crypto = require('crypto');
const path = require('path');
const { rateLimit } = require('express-rate-limit');

const SESSAO = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function criarSite({ config, db, nucleo }) {
  // O navegador busca as respostas no banco; aqui não há nada a transmitir.
  nucleo.registrarCanal('site', { enviar: async () => {} });

  return function rotas(app) {
    app.get('/widget.js', (_, res) => res.set('cache-control', 'public, max-age=300').sendFile(path.join(__dirname, '..', '..', 'public', 'widget.js')));

    app.use('/api/chat', (req, res, next) => {
      const origem = req.get('origin');
      res.vary('Origin');
      if (origem && config.site.origens.includes(origem)) {
        res.set({ 'access-control-allow-origin': origem, 'access-control-allow-headers': 'content-type, x-sessao', 'access-control-max-age': '600' });
      }
      if (req.method === 'OPTIONS') return res.sendStatus(204);
      next();
    });
    const limite = (max) => rateLimit({ windowMs: 60e3, limit: max, standardHeaders: true, legacyHeaders: false, message: { erro: 'Muitas mensagens. Aguarde um minuto.' } });

    app.post('/api/chat', limite(15), (req, res) => {
      const texto = typeof req.body?.texto === 'string' ? req.body.texto.trim() : '';
      if (!texto || texto.length > config.limites.caracteres) return res.status(400).json({ erro: `Escreva entre 1 e ${config.limites.caracteres} caracteres.` });
      const recebida = req.get('x-sessao') || '';
      // O número da sessão é a única credencial da conversa, então é sempre sorteado aqui.
      const sessao = SESSAO.test(recebida) && db.conversa(`site:${recebida}`) ? recebida : crypto.randomUUID();
      nucleo.receber({ canal: 'site', contato: sessao, nome: 'Visitante', texto, externoId: crypto.randomUUID() });
      res.json({ sessao });
    });

    app.get('/api/chat', limite(60), (req, res) => {
      const sessao = req.get('x-sessao') || '';
      const depois = Number(req.query.depois) || 0;
      if (!SESSAO.test(sessao)) return res.status(400).json({ erro: 'Sessão inválida.' });
      res.set('cache-control', 'no-store').json({ mensagens: db.novas(`site:${sessao}`, depois, req.query.tudo === '1') });
    });
  };
}

module.exports = { criarSite };

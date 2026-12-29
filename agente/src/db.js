const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

function abrir(arquivo) {
  if (arquivo !== ':memory:') fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS conversas (
      id TEXT PRIMARY KEY, canal TEXT NOT NULL, contato TEXT NOT NULL, nome TEXT NOT NULL DEFAULT '',
      modo TEXT NOT NULL DEFAULT 'ia',          -- ia | aguardando | humano | externo | parado
      apresentado_em INTEGER NOT NULL DEFAULT 0,
      cliente_em INTEGER NOT NULL DEFAULT 0,    -- última mensagem do cliente (janela de 24h)
      equipe_em INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS mensagens (
      id INTEGER PRIMARY KEY AUTOINCREMENT, conversa TEXT NOT NULL,
      autor TEXT NOT NULL,                      -- cliente | agente | equipe
      texto TEXT NOT NULL, pendente INTEGER NOT NULL DEFAULT 0, em INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS mensagens_conversa ON mensagens (conversa, id);
    CREATE TABLE IF NOT EXISTS externos (id TEXT PRIMARY KEY, em INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS usos (conversa TEXT NOT NULL, em INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS usos_em ON usos (em);
    CREATE TABLE IF NOT EXISTS avisos (id TEXT PRIMARY KEY, conversa TEXT NOT NULL, em INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
  `);
  const cache = new Map();
  const p = (sql) => {
    if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
    return cache.get(sql);
  };

  return {
    fechar: () => db.close(),
    conversa: (id) => p('SELECT * FROM conversas WHERE id = ?').get(id),
    /** Registra a mensagem do cliente. Devolve false se ela já tinha chegado antes. */
    entrada({ id, canal, contato, nome, texto, externoId, em }) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const novo = p('INSERT OR IGNORE INTO externos VALUES (?, ?)').run(externoId, Date.now()).changes;
        if (novo) {
          p(`INSERT INTO conversas (id, canal, contato, nome, cliente_em) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT (id) DO UPDATE SET cliente_em = max(cliente_em, excluded.cliente_em),
             nome = CASE WHEN excluded.nome <> '' THEN excluded.nome ELSE nome END`).run(id, canal, contato, nome, em);
          p("INSERT INTO mensagens (conversa, autor, texto, pendente, em) VALUES (?, 'cliente', ?, 1, ?)").run(id, texto, em);
        }
        db.exec('COMMIT');
        return Boolean(novo);
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    saida: (id, autor, texto) => p('INSERT INTO mensagens (conversa, autor, texto, em) VALUES (?, ?, ?, ?)').run(id, autor, texto, Date.now()),
    pendentes: (id) => p('SELECT * FROM mensagens WHERE conversa = ? AND pendente = 1 ORDER BY id').all(id),
    conversasPendentes: () => p('SELECT DISTINCT conversa FROM mensagens WHERE pendente = 1').all().map((r) => r.conversa),
    concluir: (id, ate) => p('UPDATE mensagens SET pendente = 0 WHERE conversa = ? AND id <= ?').run(id, ate),
    historico: (id, ate, n) => p('SELECT * FROM mensagens WHERE conversa = ? AND id <= ? ORDER BY id DESC LIMIT ?').all(id, ate, n).reverse(),
    /** `tudo` inclui as falas da própria pessoa, para remontar a conversa ao reabrir a página. */
    novas: (id, depois, tudo = false) => p("SELECT id, autor, texto FROM mensagens WHERE conversa = ? AND id > ? AND (? OR autor <> 'cliente') ORDER BY id LIMIT 200").all(id, depois, tudo ? 1 : 0),
    modo: (id, modo) => p('UPDATE conversas SET modo = ?, equipe_em = ? WHERE id = ?').run(modo, Date.now(), id),
    apresentado: (id, em) => p('UPDATE conversas SET apresentado_em = ? WHERE id = ?').run(em, id),
    conversasDoPrefixo: (prefixo) => p('SELECT id FROM conversas WHERE substr(id, 1, ?) = ?').all(prefixo.length, prefixo).map((r) => r.id),
    enviado: (externoId) => p('INSERT OR IGNORE INTO externos VALUES (?, ?)').run(externoId, Date.now()),
    conhecido: (externoId) => Boolean(p('SELECT 1 FROM externos WHERE id = ?').get(externoId)),
    usar: (id) => p('INSERT INTO usos VALUES (?, ?)').run(id, Date.now()),
    usosConversa: (id) => p('SELECT count(*) n FROM usos WHERE conversa = ? AND em > ?').get(id, Date.now() - 3600e3).n,
    usosDia: () => p('SELECT count(*) n FROM usos WHERE em > ?').get(Date.now() - 86400e3).n,
    aviso: (avisoId, id) => p('INSERT OR REPLACE INTO avisos VALUES (?, ?, ?)').run(avisoId, id, Date.now()),
    conversaDoAviso: (avisoId) => p('SELECT conversa FROM avisos WHERE id = ?').get(avisoId)?.conversa,
    ajuste: (chave) => p('SELECT valor FROM ajustes WHERE chave = ?').get(chave)?.valor,
    ajustar: (chave, valor) => p('INSERT OR REPLACE INTO ajustes VALUES (?, ?)').run(chave, valor),
    /** Mantém apenas o registro de "parado", para continuar respeitando a vontade da pessoa. */
    apagar(id) {
      p('DELETE FROM mensagens WHERE conversa = ?').run(id);
      p('DELETE FROM avisos WHERE conversa = ?').run(id);
      p("DELETE FROM conversas WHERE id = ? AND modo <> 'parado'").run(id);
      p("UPDATE conversas SET nome = '' WHERE id = ?").run(id);
    },
    limpar(dias) {
      const corte = Date.now() - dias * 86400e3;
      p('DELETE FROM mensagens WHERE em < ?').run(corte);
      p('DELETE FROM avisos WHERE em < ?').run(corte);
      p('DELETE FROM externos WHERE em < ?').run(corte);
      p('DELETE FROM usos WHERE em < ?').run(Date.now() - 86400e3);
      p("DELETE FROM conversas WHERE cliente_em < ? AND modo <> 'parado'").run(corte);
    },
  };
}

module.exports = { abrir };

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

/**
 * Banco SQLite (embutido no Node 22+, sem instalar nada).
 * Todo valor em dinheiro é INTEIRO em centavos — nunca float.
 */
export function openDb(file) {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      store TEXT NOT NULL,
      pass_hash TEXT NOT NULL,
      pix_key TEXT,
      pix_key_type TEXT,
      pix_key_changed_at INTEGER,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS link_codes (
      code TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS guilds (
      guild_id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      guild_name TEXT,
      owner_discord_id TEXT NOT NULL,
      linked_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price_cents INTEGER NOT NULL CHECK (typeof(price_cents) = 'integer' AND price_cents >= 100),
      image_url TEXT,
      delivery_mode TEXT NOT NULL DEFAULT 'texto' CHECK (delivery_mode IN ('texto','estoque')),
      delivery_text TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stock_items (
      id INTEGER PRIMARY KEY,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      order_id TEXT
    );
    CREATE INDEX IF NOT EXISTS stock_free ON stock_items(product_id, order_id);
    CREATE TABLE IF NOT EXISTS store_messages (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      footer TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#EDEDED',
      image_url TEXT,
      button_label TEXT NOT NULL DEFAULT 'Comprar',
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      guild_id TEXT,
      channel_id TEXT,
      buyer_discord_id TEXT,
      buyer_tag TEXT,
      buyer_email TEXT,
      amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents > 0),
      fee_cents INTEGER NOT NULL CHECK (typeof(fee_cents) = 'integer' AND fee_cents >= 0),
      status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','pago','expirado','cancelado','reembolsado')),
      mp_payment_id TEXT UNIQUE,
      qr_code TEXT,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      paid_at INTEGER,
      delivered_content TEXT,
      delivered_at INTEGER,
      delivery_failed INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS orders_user_paid ON orders(user_id, status, paid_at);
    CREATE INDEX IF NOT EXISTS orders_pending ON orders(status, created_at);

    /* Livro-caixa: o saldo de cada lojista é a SOMA dos lançamentos dele.
       Nada é "editado": entra um lançamento novo para cada movimento (venda, saque, estorno…). */
    CREATE TABLE IF NOT EXISTS ledger (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      type TEXT NOT NULL CHECK (type IN ('venda','saque','estorno_saque','reembolso','ajuste')),
      amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents <> 0),
      ref TEXT,
      uniq TEXT UNIQUE,            -- impede lançar a mesma venda/estorno duas vezes
      available_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      note TEXT
    );
    CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user_id, available_at);

    /* Trava de segurança no próprio banco: um SAQUE nunca pode deixar o saldo LIBERADO do lojista negativo.
       Mesmo que exista um bug no código, o banco recusa. */
    CREATE TRIGGER IF NOT EXISTS ledger_no_overdraw
    BEFORE INSERT ON ledger
    WHEN NEW.type = 'saque'
    BEGIN
      SELECT CASE
        WHEN NEW.amount_cents >= 0 THEN RAISE(ABORT, 'saque_deve_ser_negativo')
        WHEN (SELECT COALESCE(SUM(amount_cents), 0) FROM ledger
              WHERE user_id = NEW.user_id AND available_at <= NEW.created_at) + NEW.amount_cents < 0
        THEN RAISE(ABORT, 'saldo_insuficiente')
      END;
    END;
    CREATE TRIGGER IF NOT EXISTS ledger_immutable_upd BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'livro_caixa_imutavel'); END;
    CREATE TRIGGER IF NOT EXISTS ledger_immutable_del BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'livro_caixa_imutavel'); END;

    CREATE TABLE IF NOT EXISTS withdrawals (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents > 0),
      pix_key TEXT NOT NULL,
      pix_key_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','pago','recusado')),
      requested_via TEXT NOT NULL,
      requested_at INTEGER NOT NULL,
      processed_at INTEGER,
      processed_by TEXT,
      note TEXT
    );
    CREATE TABLE IF NOT EXISTS storefronts (
      message_id TEXT PRIMARY KEY,
      channel_id TEXT NOT NULL,
      guild_id TEXT NOT NULL REFERENCES guilds(guild_id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY,
      at INTEGER NOT NULL,
      user_id INTEGER,
      action TEXT NOT NULL,
      detail TEXT
    );
  `);

  /** Executa fn() numa transação exclusiva (BEGIN IMMEDIATE): ninguém mais escreve no meio. */
  db.tx = fn => {
    db.exec("BEGIN IMMEDIATE");
    try { const r = fn(); db.exec("COMMIT"); return r; }
    catch (e) { db.exec("ROLLBACK"); throw e; }
  };
  db.audit = (user_id, action, detail) =>
    db.prepare("INSERT INTO audit (at, user_id, action, detail) VALUES (?,?,?,?)").run(Date.now(), user_id ?? null, action, detail ? JSON.stringify(detail) : null);
  return db;
}

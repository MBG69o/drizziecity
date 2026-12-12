import crypto from "node:crypto";
import { analisar } from "./filter.js";

/** Regras de negócio compartilhadas entre o site (API) e o bot do Discord. */
export class StoreError extends Error {
  constructor(code, message, extra) { super(message); this.code = code; Object.assign(this, extra); }
}

const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(k)));
export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${(await scrypt(pw, salt)).toString("hex")}`;
}
export async function checkPassword(pw, stored) {
  const [, salt, hash] = String(stored).split("$");
  if (!salt || !hash) return false;
  const k = await scrypt(pw, Buffer.from(salt, "hex"));
  const h = Buffer.from(hash, "hex");
  return h.length === k.length && crypto.timingSafeEqual(h, k);
}
const sha = s => crypto.createHash("sha256").update(s).digest("hex");

export const DEFAULT_MESSAGE = {
  title: "🛒 {loja}",
  description: "Escolha um produto no menu abaixo e pague na hora com **Pix**.\nA entrega é automática na sua DM assim que o pagamento for confirmado.",
  footer: "Pagamento seguro via Nexo Solutions",
  color: "#EDEDED",
  image_url: null,
  button_label: "Escolha um produto"
};

/** Bloqueia o texto se o filtro encontrar algo. */
function filtrar(campos) {
  const problemas = [];
  for (const [campo, texto] of Object.entries(campos)) {
    if (!texto) continue;
    const r = analisar(String(texto));
    if (!r.ok) problemas.push(...r.matches.map(m => ({ campo, ...m })));
  }
  if (problemas.length) {
    const lista = [...new Set(problemas.map(p => `“${p.trecho}” (${p.motivo})`))].slice(0, 5).join(", ");
    throw new StoreError("conteudo_bloqueado", `Texto bloqueado pelo filtro de conteúdo: ${lista}. Remova e tente novamente.`, { problemas });
  }
}

const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);
function urlOk(u) {
  if (!u) return null;
  try { const x = new URL(String(u)); if (x.protocol !== "https:") throw 0; return x.href.slice(0, 500); }
  catch { throw new StoreError("url_invalida", "A imagem precisa ser um link https:// válido."); }
}
/** "19,90", "19.90", "R$ 1.234,56", 1990 (centavos) → centavos inteiros */
export function parsePrice(v) {
  if (typeof v === "number" && Number.isInteger(v) && v >= 0) return v;
  let s = String(v ?? "").replace(/[R$\s]/gi, "");
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new StoreError("preco_invalido", "Preço inválido. Use por exemplo 19,90.");
  return Math.round(Number(s) * 100);
}

export function createStore({ db, config }) {
  const now = () => Date.now();

  /* ---------- contas ---------- */
  async function register({ name, store, email, password }) {
    name = clean(name, 80); store = clean(store, 60); email = clean(email, 190).toLowerCase();
    if (name.length < 2 || store.length < 2) throw new StoreError("dados_invalidos", "Preencha nome e nome da loja.");
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) throw new StoreError("email_invalido", "E-mail inválido.");
    if (String(password || "").length < 8) throw new StoreError("senha_fraca", "A senha precisa ter pelo menos 8 caracteres.");
    filtrar({ "nome da loja": store, nome: name });
    if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) throw new StoreError("email_em_uso", "Já existe uma conta com esse e-mail.");
    const r = db.prepare("INSERT INTO users (email, name, store, pass_hash, created_at) VALUES (?,?,?,?,?)").run(email, name, store, await hashPassword(password), now());
    db.audit(Number(r.lastInsertRowid), "cadastro", { email });
    return createSession(Number(r.lastInsertRowid));
  }

  async function login({ email, password }) {
    const u = db.prepare("SELECT * FROM users WHERE email = ?").get(clean(email, 190).toLowerCase());
    // compara mesmo quando o e-mail não existe, para não revelar quais e-mails têm conta
    const ok = await checkPassword(String(password || ""), u?.pass_hash || "scrypt$00$00");
    if (!u || !ok) throw new StoreError("login_invalido", "E-mail ou senha incorretos.");
    db.audit(u.id, "login");
    return createSession(u.id);
  }

  function createSession(userId) {
    const token = crypto.randomBytes(32).toString("base64url");
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)").run(sha(token), userId, now() + 30 * 864e5);
    db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now());
    return { token, user: publicUser(userId) };
  }
  function userByToken(token) {
    if (!token) return null;
    const s = db.prepare("SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?").get(sha(token), now());
    return s ? db.prepare("SELECT * FROM users WHERE id = ?").get(s.user_id) : null;
  }
  const logout = token => db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token || ""));

  function publicUser(id) {
    const u = db.prepare("SELECT id, email, name, store, pix_key, pix_key_type, pix_key_changed_at, created_at FROM users WHERE id = ?").get(id);
    if (!u) return null;
    u.isAdmin = config.adminEmails.includes(u.email.toLowerCase());
    u.guilds = db.prepare("SELECT guild_id, guild_name, owner_discord_id, linked_at FROM guilds WHERE user_id = ?").all(id);
    return u;
  }

  /* ---------- chave Pix (só no site, com senha) ---------- */
  const PIX = {
    cpf: v => (v = v.replace(/\D/g, "")).length === 11 && cpfOk(v) ? v : null,
    cnpj: v => (v = v.replace(/\D/g, "")).length === 14 ? v : null,
    email: v => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v) ? v.toLowerCase() : null,
    telefone: v => { v = v.replace(/\D/g, ""); if (v.length === 11) v = "55" + v; return /^55\d{11}$/.test(v) ? "+" + v : null; },
    aleatoria: v => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v.toLowerCase() : null
  };
  async function setPixKey(userId, { type, key, password }) {
    const u = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (!(await checkPassword(String(password || ""), u.pass_hash))) throw new StoreError("senha_incorreta", "Senha incorreta.");
    const fn = PIX[type];
    if (!fn) throw new StoreError("tipo_invalido", "Tipo de chave inválido.");
    const k = fn(clean(key, 120));
    if (!k) throw new StoreError("chave_invalida", "Chave Pix inválida para o tipo escolhido.");
    if (k === u.pix_key) return publicUser(userId);
    // a primeira chave não bloqueia; trocar uma chave existente bloqueia saques por um período
    db.prepare("UPDATE users SET pix_key = ?, pix_key_type = ?, pix_key_changed_at = ? WHERE id = ?").run(k, type, u.pix_key ? now() : null, userId);
    db.audit(userId, "chave_pix_alterada", { type, anterior: u.pix_key ? u.pix_key.slice(0, 4) + "…" : null });
    return publicUser(userId);
  }

  /* ---------- Discord ---------- */
  function createLinkCode(userId) {
    const code = crypto.randomBytes(4).toString("hex").toUpperCase().replace(/(.{4})/, "$1-");
    db.prepare("DELETE FROM link_codes WHERE user_id = ? OR expires_at < ?").run(userId, now());
    db.prepare("INSERT INTO link_codes (code, user_id, expires_at) VALUES (?,?,?)").run(code, userId, now() + 15 * 60e3);
    return { code, expiresAt: now() + 15 * 60e3 };
  }
  function linkGuild({ code, guildId, guildName, discordUserId }) {
    return db.tx(() => {
      const c = db.prepare("SELECT * FROM link_codes WHERE code = ? AND expires_at > ?").get(clean(code, 20).toUpperCase(), now());
      if (!c) throw new StoreError("codigo_invalido", "Código inválido ou expirado. Gere outro no painel do site.");
      const exist = db.prepare("SELECT * FROM guilds WHERE guild_id = ?").get(guildId);
      if (exist && exist.user_id !== c.user_id) throw new StoreError("servidor_em_uso", "Este servidor já está vinculado a outra loja. O dono dela precisa desvincular no painel.");
      db.prepare(`INSERT INTO guilds (guild_id, user_id, guild_name, owner_discord_id, linked_at) VALUES (?,?,?,?,?)
        ON CONFLICT(guild_id) DO UPDATE SET guild_name = excluded.guild_name, owner_discord_id = excluded.owner_discord_id, linked_at = excluded.linked_at`)
        .run(guildId, c.user_id, clean(guildName, 100), discordUserId, now());
      db.prepare("DELETE FROM link_codes WHERE code = ?").run(c.code);
      db.audit(c.user_id, "discord_vinculado", { guildId, discordUserId });
      return publicUser(c.user_id);
    });
  }
  function unlinkGuild(userId, guildId) {
    const r = db.prepare("DELETE FROM guilds WHERE guild_id = ? AND user_id = ?").run(guildId, userId);
    if (!r.changes) throw new StoreError("nao_encontrado", "Servidor não encontrado.");
    db.audit(userId, "discord_desvinculado", { guildId });
  }
  const guild = guildId => db.prepare("SELECT * FROM guilds WHERE guild_id = ?").get(guildId);

  /* ---------- produtos ---------- */
  function validateProduct(data, partial = false) {
    const out = {};
    if (!partial || data.name !== undefined) {
      out.name = clean(data.name, 80);
      if (out.name.length < 2) throw new StoreError("nome_invalido", "O nome do produto precisa ter pelo menos 2 caracteres.");
    }
    if (!partial || data.description !== undefined) out.description = clean(data.description, 1000);
    if (!partial || data.price !== undefined || data.price_cents !== undefined) {
      out.price_cents = parsePrice(data.price_cents ?? data.price);
      if (out.price_cents < 100) throw new StoreError("preco_invalido", "O preço mínimo é R$ 1,00.");
      if (out.price_cents > 1000000) throw new StoreError("preco_invalido", "O preço máximo é R$ 10.000,00.");
    }
    if (data.image_url !== undefined) out.image_url = urlOk(data.image_url);
    if (data.delivery_mode !== undefined) {
      if (!["texto", "estoque"].includes(data.delivery_mode)) throw new StoreError("entrega_invalida", "Modo de entrega inválido.");
      out.delivery_mode = data.delivery_mode;
    }
    if (data.delivery_text !== undefined) out.delivery_text = clean(data.delivery_text, 1500);
    if (data.active !== undefined) out.active = data.active ? 1 : 0;
    filtrar({ "nome do produto": out.name, descrição: out.description, "texto de entrega": out.delivery_text });
    return out;
  }
  function listProducts(userId, { onlyActive = false } = {}) {
    return db.prepare(`SELECT p.*, (SELECT COUNT(*) FROM stock_items s WHERE s.product_id = p.id AND s.order_id IS NULL) AS stock
      FROM products p WHERE p.user_id = ? ${onlyActive ? "AND p.active = 1" : ""} ORDER BY p.id`).all(userId);
  }
  function getProduct(userId, id) {
    const p = db.prepare("SELECT * FROM products WHERE id = ? AND user_id = ?").get(Number(id), userId);
    if (!p) throw new StoreError("nao_encontrado", "Produto não encontrado.");
    return p;
  }
  function createProduct(userId, data) {
    if (db.prepare("SELECT COUNT(*) AS n FROM products WHERE user_id = ?").get(userId).n >= 25)
      throw new StoreError("limite", "Limite de 25 produtos por loja (limite do menu do Discord).");
    const v = validateProduct(data);
    const r = db.prepare(`INSERT INTO products (user_id, name, description, price_cents, image_url, delivery_mode, delivery_text, active, created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(userId, v.name, v.description, v.price_cents, v.image_url ?? null, v.delivery_mode ?? "texto", v.delivery_text ?? "", v.active ?? 1, now());
    return getProduct(userId, Number(r.lastInsertRowid));
  }
  function updateProduct(userId, id, data) {
    getProduct(userId, id);
    const v = validateProduct(data, true);
    const keys = Object.keys(v);
    if (keys.length) db.prepare(`UPDATE products SET ${keys.map(k => k + " = ?").join(", ")} WHERE id = ? AND user_id = ?`).run(...keys.map(k => v[k]), Number(id), userId);
    return getProduct(userId, id);
  }
  function deleteProduct(userId, id) {
    getProduct(userId, id);
    const used = db.prepare("SELECT 1 FROM orders WHERE product_id = ?").get(Number(id));
    if (used) db.prepare("UPDATE products SET active = 0 WHERE id = ?").run(Number(id)); // mantém o histórico de vendas
    else db.prepare("DELETE FROM products WHERE id = ?").run(Number(id));
  }
  function addStock(userId, id, lines) {
    const p = getProduct(userId, id);
    const items = String(lines || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 500);
    if (!items.length) throw new StoreError("estoque_vazio", "Envie um item por linha.");
    const ins = db.prepare("INSERT INTO stock_items (product_id, content) VALUES (?, ?)");
    db.tx(() => { for (const i of items) ins.run(p.id, i.slice(0, 1000)); if (p.delivery_mode !== "estoque") db.prepare("UPDATE products SET delivery_mode = 'estoque' WHERE id = ?").run(p.id); });
    return { added: items.length };
  }
  function clearStock(userId, id) {
    const p = getProduct(userId, id);
    return { removed: Number(db.prepare("DELETE FROM stock_items WHERE product_id = ? AND order_id IS NULL").run(p.id).changes) };
  }

  /* ---------- mensagem de vendas ---------- */
  function getMessage(userId) {
    return db.prepare("SELECT title, description, footer, color, image_url, button_label, updated_at FROM store_messages WHERE user_id = ?").get(userId) || { ...DEFAULT_MESSAGE };
  }
  function setMessage(userId, data) {
    const cur = getMessage(userId);
    const m = {
      title: clean(data.title ?? cur.title, 200),
      description: clean(data.description ?? cur.description, 3000),
      footer: clean(data.footer ?? cur.footer, 200),
      color: /^#[0-9a-f]{6}$/i.test(data.color ?? "") ? data.color.toUpperCase() : cur.color,
      image_url: data.image_url !== undefined ? urlOk(data.image_url) : cur.image_url,
      button_label: clean(data.button_label ?? cur.button_label, 80) || DEFAULT_MESSAGE.button_label
    };
    if (m.title.length < 1 || m.description.length < 1) throw new StoreError("mensagem_vazia", "Título e descrição são obrigatórios.");
    filtrar({ título: m.title, descrição: m.description, rodapé: m.footer, "texto do menu": m.button_label });
    db.prepare(`INSERT INTO store_messages (user_id, title, description, footer, color, image_url, button_label, updated_at) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET title=excluded.title, description=excluded.description, footer=excluded.footer, color=excluded.color,
      image_url=excluded.image_url, button_label=excluded.button_label, updated_at=excluded.updated_at`)
      .run(userId, m.title, m.description, m.footer, m.color, m.image_url, m.button_label, now());
    return getMessage(userId);
  }

  return {
    register, login, logout, userByToken, publicUser, setPixKey,
    createLinkCode, linkGuild, unlinkGuild, guild,
    listProducts, getProduct, createProduct, updateProduct, deleteProduct, addStock, clearStock,
    getMessage, setMessage, filtrar
  };
}

function cpfOk(c) {
  if (/^(\d)\1{10}$/.test(c)) return false;
  const d = n => { let s = 0; for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return d(9) === +c[9] && d(10) === +c[10];
}

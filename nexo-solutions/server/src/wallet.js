/**
 * Carteira de cada lojista.
 *
 * Todo o dinheiro fica na conta Mercado Pago da plataforma; aqui controlamos QUANTO de cada lojista.
 * Regras anti-fraude:
 *  1. Saldo = soma dos lançamentos do PRÓPRIO lojista (nunca de outro).
 *  2. Só conta o que já foi liberado (available_at <= agora) — vendas recentes ficam "a liberar".
 *  3. Saque roda numa transação exclusiva: dois pedidos ao mesmo tempo não conseguem sacar o mesmo saldo.
 *  4. O banco tem um gatilho que recusa qualquer saque que deixaria o saldo negativo (proteção extra).
 *  5. Saque só vai para a chave Pix cadastrada no site (com senha), com mínimo, limite diário
 *     e no máximo um saque pendente por vez. Todo saque passa por aprovação do administrador.
 */
export class WalletError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export function createWallet(db, config) {
  const now = () => Date.now();

  function balances(userId, at = now()) {
    const r = db.prepare(`SELECT
        COALESCE(SUM(CASE WHEN available_at <= ? THEN amount_cents END), 0) AS available,
        COALESCE(SUM(CASE WHEN available_at >  ? THEN amount_cents END), 0) AS pending
      FROM ledger WHERE user_id = ?`).get(at, at, userId);
    const w = db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS s FROM withdrawals WHERE user_id = ? AND status = 'pendente'").get(userId);
    return { available: Number(r.available), pending: Number(r.pending), inWithdrawal: Number(w.s) };
  }

  /** Lança uma venda aprovada (chamado só depois de confirmar o pagamento na API do Mercado Pago). */
  function creditSale({ userId, orderId, paymentId, netCents, at = now() }) {
    db.prepare(`INSERT INTO ledger (user_id, type, amount_cents, ref, uniq, available_at, created_at)
      VALUES (?, 'venda', ?, ?, ?, ?, ?)`)
      .run(userId, netCents, orderId, "venda:" + paymentId, at + config.liberacaoHoras * 3600e3, at);
  }

  /** Estorna uma venda (reembolso/chargeback). Pode deixar o saldo negativo — o lojista fica devendo. */
  function debitRefund({ userId, orderId, paymentId, netCents, at = now() }) {
    db.prepare(`INSERT INTO ledger (user_id, type, amount_cents, ref, uniq, available_at, created_at)
      VALUES (?, 'reembolso', ?, ?, ?, ?, ?)`)
      .run(userId, -netCents, orderId, "reembolso:" + paymentId, at, at);
  }

  function requestWithdrawal(userId, amountCents, via) {
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new WalletError("valor_invalido", "Valor inválido.");
    if (amountCents < config.saqueMinimoCents) throw new WalletError("valor_minimo", `O saque mínimo é ${brl(config.saqueMinimoCents)}.`);

    return db.tx(() => {
      const at = now();
      const user = db.prepare("SELECT pix_key, pix_key_type, pix_key_changed_at FROM users WHERE id = ?").get(userId);
      if (!user?.pix_key) throw new WalletError("sem_chave", "Cadastre sua chave Pix no painel antes de sacar.");
      const lock = (config.trocaChaveBloqueioHoras ?? 24) * 3600e3;
      if (user.pix_key_changed_at && at - user.pix_key_changed_at < lock)
        throw new WalletError("chave_recente", `Por segurança, saques ficam bloqueados por ${config.trocaChaveBloqueioHoras ?? 24}h após trocar a chave Pix (libera em ${new Date(user.pix_key_changed_at + lock).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}).`);

      const pend = db.prepare("SELECT COUNT(*) AS n FROM withdrawals WHERE user_id = ? AND status = 'pendente'").get(userId).n;
      if (pend > 0) throw new WalletError("saque_pendente", "Você já tem um saque em análise. Aguarde a conclusão.");

      const day0 = startOfDayBR(at);
      const today = db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS s FROM withdrawals WHERE user_id = ? AND status <> 'recusado' AND requested_at >= ?").get(userId, day0).s;
      if (Number(today) + amountCents > config.saqueMaximoDiaCents)
        throw new WalletError("limite_diario", `Limite diário de saque: ${brl(config.saqueMaximoDiaCents)} (já solicitado hoje: ${brl(Number(today))}).`);

      const { available } = balances(userId, at);
      if (amountCents > available) throw new WalletError("saldo_insuficiente", `Saldo disponível insuficiente. Disponível: ${brl(available)}.`);

      const w = db.prepare(`INSERT INTO withdrawals (user_id, amount_cents, pix_key, pix_key_type, requested_via, requested_at)
        VALUES (?,?,?,?,?,?)`).run(userId, amountCents, user.pix_key, user.pix_key_type, via, at);
      const id = Number(w.lastInsertRowid);
      try {
        db.prepare(`INSERT INTO ledger (user_id, type, amount_cents, ref, uniq, available_at, created_at)
          VALUES (?, 'saque', ?, ?, ?, ?, ?)`).run(userId, -amountCents, "saque:" + id, "saque:" + id, at, at);
      } catch (e) {
        if (String(e.message).includes("saldo_insuficiente")) throw new WalletError("saldo_insuficiente", "Saldo disponível insuficiente.");
        throw e;
      }
      db.audit(userId, "saque_solicitado", { id, amountCents, via });
      return db.prepare("SELECT * FROM withdrawals WHERE id = ?").get(id);
    });
  }

  /** Admin confirma que fez o Pix para o lojista. */
  function markPaid(id, admin, note) {
    return db.tx(() => {
      const w = db.prepare("SELECT * FROM withdrawals WHERE id = ?").get(id);
      if (!w) throw new WalletError("nao_encontrado", "Saque não encontrado.");
      if (w.status !== "pendente") throw new WalletError("ja_processado", "Este saque já foi processado.");
      db.prepare("UPDATE withdrawals SET status='pago', processed_at=?, processed_by=?, note=? WHERE id=?").run(now(), admin, note || null, id);
      db.audit(w.user_id, "saque_pago", { id, admin });
      return db.prepare("SELECT * FROM withdrawals WHERE id = ?").get(id);
    });
  }

  /** Admin recusa: o valor volta para o saldo do lojista. */
  function reject(id, admin, note) {
    return db.tx(() => {
      const w = db.prepare("SELECT * FROM withdrawals WHERE id = ?").get(id);
      if (!w) throw new WalletError("nao_encontrado", "Saque não encontrado.");
      if (w.status !== "pendente") throw new WalletError("ja_processado", "Este saque já foi processado.");
      const at = now();
      db.prepare("UPDATE withdrawals SET status='recusado', processed_at=?, processed_by=?, note=? WHERE id=?").run(at, admin, note || null, id);
      db.prepare(`INSERT INTO ledger (user_id, type, amount_cents, ref, uniq, available_at, created_at, note)
        VALUES (?, 'estorno_saque', ?, ?, ?, ?, ?, ?)`).run(w.user_id, w.amount_cents, "saque:" + id, "estorno_saque:" + id, at, at, note || null);
      db.audit(w.user_id, "saque_recusado", { id, admin, note });
      return db.prepare("SELECT * FROM withdrawals WHERE id = ?").get(id);
    });
  }

  function statement(userId, limit = 50) {
    return db.prepare("SELECT type, amount_cents, ref, available_at, created_at, note FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT ?").all(userId, limit);
  }

  /** Total sob custódia (deve bater com o saldo da conta Mercado Pago, menos a sua receita de taxas). */
  function custody() {
    const r = db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS total FROM ledger").get();
    const fees = db.prepare("SELECT COALESCE(SUM(fee_cents),0) AS f FROM orders WHERE status = 'pago'").get();
    const pend = db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS s, COUNT(*) AS n FROM withdrawals WHERE status = 'pendente'").get();
    return { lojistasCents: Number(r.total), taxasCents: Number(fees.f), saquesPendentesCents: Number(pend.s), saquesPendentes: Number(pend.n) };
  }

  return { balances, creditSale, debitRefund, requestWithdrawal, markPaid, reject, statement, custody };
}

export const brl = c => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** meia-noite no horário de Brasília (UTC−3, sem horário de verão desde 2019) */
export function startOfDayBR(ts) {
  const off = 3 * 3600e3;
  return Math.floor((ts - off) / 864e5) * 864e5 + off;
}

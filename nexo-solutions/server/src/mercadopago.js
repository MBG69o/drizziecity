import crypto from "node:crypto";

/**
 * Cliente mínimo da API do Mercado Pago (Pix).
 * O token vem do .env (MP_ACCESS_TOKEN) — nunca do código.
 */
export function createMercadoPago({ accessToken, apiBase = "https://api.mercadopago.com", fetchImpl = fetch }) {
  async function call(method, path, body, idem) {
    if (!accessToken) throw new Error("MP_ACCESS_TOKEN não configurado no .env");
    const headers = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };
    if (idem) headers["X-Idempotency-Key"] = idem;
    const res = await fetchImpl(apiBase + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = { raw: text }; }
    if (!res.ok) {
      const err = new Error(`Mercado Pago ${res.status}: ${data.message || data.error || text.slice(0, 200)}`);
      err.status = res.status; err.data = data;
      throw err;
    }
    return data;
  }

  /** Cria uma cobrança Pix. Retorna { id, status, qrCode, qrCodeBase64, ticketUrl, expiresAt } */
  async function createPixPayment({ amountCents, description, email, externalReference, notificationUrl, expiresAt }) {
    const body = {
      transaction_amount: amountCents / 100,
      description: description.slice(0, 200),
      payment_method_id: "pix",
      external_reference: externalReference,
      payer: { email },
      date_of_expiration: new Date(expiresAt).toISOString().replace("Z", "-00:00")
    };
    if (notificationUrl) body.notification_url = notificationUrl;
    const p = await call("POST", "/v1/payments", body, "nexo-" + externalReference);
    const td = p.point_of_interaction?.transaction_data || {};
    return { id: String(p.id), status: p.status, qrCode: td.qr_code, qrCodeBase64: td.qr_code_base64, ticketUrl: td.ticket_url };
  }

  const getPayment = id => call("GET", `/v1/payments/${encodeURIComponent(id)}`);

  return { createPixPayment, getPayment };
}

/**
 * Valida a assinatura do webhook (cabeçalho x-signature) com a "assinatura secreta" do painel do Mercado Pago.
 * Mesmo com a assinatura válida, o sistema SEMPRE consulta o pagamento na API antes de creditar.
 */
export function verifyWebhookSignature({ secret, xSignature, xRequestId, dataId, maxAgeMs = 10 * 60e3, now = Date.now() }) {
  if (!secret) return { ok: true, skipped: true };
  if (!xSignature) return { ok: false, reason: "sem_assinatura" };
  const parts = Object.fromEntries(String(xSignature).split(",").map(p => p.trim().split("=").map(s => s.trim())));
  const ts = parts.ts, v1 = parts.v1;
  if (!ts || !v1) return { ok: false, reason: "assinatura_malformada" };
  const tsMs = ts.length > 11 ? Number(ts) : Number(ts) * 1000;
  if (maxAgeMs && Math.abs(now - tsMs) > maxAgeMs) return { ok: false, reason: "assinatura_expirada" };
  let manifest = "";
  if (dataId) manifest += `id:${String(dataId).toLowerCase()};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${ts};`;
  const expected = crypto.createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(String(v1));
  return { ok: a.length === b.length && crypto.timingSafeEqual(a, b), reason: "assinatura_invalida" };
}

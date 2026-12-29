const crypto = require('crypto');
const { dividir, bytes } = require('../texto');

/** Confere X-Hub-Signature-256 com os segredos do app (Meta e Instagram têm segredos próprios). */
function assinaturaValida(corpo, cabecalho, segredos) {
  if (!corpo || !/^sha256=[0-9a-f]{64}$/.test(cabecalho || '')) return false;
  const recebido = Buffer.from(cabecalho.slice(7), 'hex');
  return segredos.some((s) => crypto.timingSafeEqual(recebido, crypto.createHmac('sha256', s).update(corpo).digest()));
}

async function chamar(url, token, corpo) {
  for (let tentativa = 0; ; tentativa++) {
    let r;
    try {
      r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(15e3),
      });
    } catch (e) {
      if (tentativa >= 2) throw new Error(`Meta inacessível: ${e.message}`);
    }
    if (r) {
      const dados = await r.json().catch(() => ({}));
      if (r.ok) return dados;
      if (tentativa >= 2 || (r.status < 500 && r.status !== 429)) {
        throw new Error(`Meta recusou (${r.status}, código ${dados.error?.code ?? '?'}): ${dados.error?.message ?? 'sem detalhes'}`);
      }
    }
    await new Promise((f) => setTimeout(f, 1000 * 3 ** tentativa));
  }
}

const anexo = (tipo) => `[A pessoa enviou um anexo do tipo "${tipo}", que você não consegue abrir. Peça que descreva por texto.]`;
const comAnexo = (texto, tipo) => [texto, anexo(tipo)].filter(Boolean).join('\n');

/** Converte o webhook do WhatsApp em mensagens do núcleo. */
function lerWhatsApp(corpo, numeroId) {
  const saida = [];
  for (const { field, value } of (corpo.entry || []).flatMap((e) => e.changes || [])) {
    if (field !== 'messages' || value?.metadata?.phone_number_id !== numeroId) continue;
    for (const m of value.messages || []) {
      const contato = m.from || m.from_user_id; // sem telefone quando a pessoa usa nome de usuário
      if (!contato || m.group_id) continue;
      let texto;
      if (m.type === 'text') texto = m.text?.body;
      else if (m.type === 'button') texto = m.button?.text;
      else if (m.type === 'interactive') texto = (m.interactive?.button_reply || m.interactive?.list_reply)?.title;
      else if (['image', 'video', 'audio', 'document', 'location', 'contacts'].includes(m.type)) texto = comAnexo(m[m.type]?.caption, m.type);
      if (!texto) continue; // figurinhas, reações e avisos do sistema
      const perfil = (value.contacts || []).find((c) => c.wa_id === m.from || c.user_id === m.from_user_id);
      saida.push({ canal: 'whatsapp', contato, nome: perfil?.profile?.name || '', texto, externoId: m.id, em: Number(m.timestamp) * 1000 || Date.now() });
    }
  }
  return saida;
}

/** Instagram e Messenger usam o mesmo formato. Ecos são mensagens enviadas pela própria conta. */
function lerDirect(corpo, canal) {
  const mensagens = [];
  const ecos = [];
  for (const ev of (corpo.entry || []).flatMap((e) => e.messaging || [])) {
    const m = ev.message;
    if (m?.is_self) continue;
    if (m?.is_echo) {
      if (ev.recipient?.id && m.mid) ecos.push({ canal, contato: ev.recipient.id, externoId: m.mid, texto: m.text || '' });
      continue;
    }
    if (!ev.sender?.id || m?.is_deleted) continue;
    const texto = m
      ? (m.attachments?.length ? comAnexo(m.text, m.attachments[0].type) : m.text)
      : ev.postback?.title;
    const externoId = m?.mid || ev.postback?.mid;
    if (texto && externoId) mensagens.push({ canal, contato: ev.sender.id, texto, externoId, em: ev.timestamp || Date.now() });
  }
  return { mensagens, ecos };
}

function criarMeta({ config, db, nucleo, log = console, esperaEco = 10e3 }) {
  const { meta, canaisMeta } = config;
  const grafo = `https://graph.facebook.com/${meta.versao}`;

  const ultima = new Map(); // última mensagem de cada contato, para marcar como lida

  if (canaisMeta.includes('whatsapp')) {
    const url = `${grafo}/${meta.whatsapp.id}/messages`;
    nucleo.registrarCanal('whatsapp', {
      async enviar(contato, texto) {
        const destino = /^\d+$/.test(contato) ? { to: contato } : { recipient: contato };
        for (const body of dividir(texto, 4096)) {
          const r = await chamar(url, meta.whatsapp.token, { messaging_product: 'whatsapp', recipient_type: 'individual', ...destino, type: 'text', text: { body } });
          if (r.messages?.[0]?.id) db.enviado(`whatsapp:${r.messages[0].id}`);
        }
      },
      async digitando(contato) {
        const message_id = ultima.get(contato);
        ultima.delete(contato);
        if (message_id) await chamar(url, meta.whatsapp.token, { messaging_product: 'whatsapp', status: 'read', message_id, typing_indicator: { type: 'text' } });
      },
    });
  }

  function direct(canal, url, token, limite, extra) {
    const mandar = (corpo) => chamar(url, token(), corpo);
    nucleo.registrarCanal(canal, {
      async enviar(contato, texto) {
        for (const text of dividir(texto, limite, bytes)) {
          const r = await mandar({ recipient: { id: contato }, ...extra, message: { text } });
          if (r.message_id) db.enviado(`${canal}:${r.message_id}`);
        }
      },
      digitando: (contato) => mandar({ recipient: { id: contato }, sender_action: 'typing_on' }),
    });
  }

  // O token do Instagram vence em 60 dias; o renovado fica no banco, ligado ao token do .env.
  const origem = crypto.createHash('sha256').update(meta.instagram.token).digest('hex');
  const guardado = () => {
    const v = JSON.parse(db.ajuste('instagram_token') || 'null');
    return v?.origem === origem ? v : null;
  };
  if (canaisMeta.includes('instagram')) {
    direct('instagram', `https://graph.instagram.com/${meta.versao}/${meta.instagram.id}/messages`, () => guardado()?.token || meta.instagram.token, 1000, {});
  }
  if (canaisMeta.includes('messenger')) {
    direct('messenger', `${grafo}/${meta.messenger.id}/messages`, () => meta.messenger.token, 2000, { messaging_type: 'RESPONSE' });
  }

  async function renovarInstagram() {
    if (!canaisMeta.includes('instagram')) return;
    const atual = guardado();
    if (!atual) return db.ajustar('instagram_token', JSON.stringify({ origem, token: meta.instagram.token, em: Date.now() }));
    if (Date.now() - atual.em < 7 * 86400e3) return;
    try {
      const r = await fetch(`https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: atual.token })}`, { signal: AbortSignal.timeout(15e3) });
      const dados = await r.json();
      if (!r.ok || !dados.access_token) throw new Error(dados.error?.message || `HTTP ${r.status}`);
      db.ajustar('instagram_token', JSON.stringify({ origem, token: dados.access_token, em: Date.now() }));
      log.log('Token do Instagram renovado.');
    } catch (e) { log.error('Não foi possível renovar o token do Instagram:', e.message); }
  }

  function rotas(app) {
    app.get('/webhook/meta', (req, res) => {
      const q = req.query;
      if (meta.verificacao && q['hub.mode'] === 'subscribe' && q['hub.verify_token'] === meta.verificacao) {
        return res.type('text/plain').send(String(q['hub.challenge'] ?? ''));
      }
      res.sendStatus(403);
    });

    app.post('/webhook/meta', (req, res) => {
      if (!assinaturaValida(req.corpoBruto, req.get('x-hub-signature-256'), meta.segredos)) return res.sendStatus(401);
      const { object } = req.body || {};
      const canal = { whatsapp_business_account: 'whatsapp', instagram: 'instagram', page: 'messenger' }[object];
      if (canaisMeta.includes(canal)) {
        const { mensagens, ecos } = canal === 'whatsapp'
          ? { mensagens: lerWhatsApp(req.body, meta.whatsapp.id), ecos: [] }
          : lerDirect(req.body, canal);
        for (const m of mensagens) {
          if (canal === 'whatsapp') ultima.set(m.contato, m.externoId);
          nucleo.receber(m); // grava no banco antes de responder 200; se falhar, a Meta reenvia
        }
        for (const e of ecos) {
          // O eco pode chegar antes do retorno do nosso próprio envio, por isso a espera.
          setTimeout(() => {
            if (!db.conhecido(`${canal}:${e.externoId}`)) {
              db.enviado(`${canal}:${e.externoId}`);
              nucleo.humanoAssumiu(`${canal}:${e.contato}`, e.texto);
            }
          }, esperaEco);
        }
      }
      res.sendStatus(200);
    });
  }

  return { rotas, renovarInstagram };
}

module.exports = { criarMeta, assinaturaValida, lerWhatsApp, lerDirect };

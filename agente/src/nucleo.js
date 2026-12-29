const { comando, mascarar } = require('./texto');

const META = new Set(['whatsapp', 'instagram', 'messenger']);
const DIA = 86400e3;
const NOMES = { whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger', discord: 'Discord', site: 'Site' };

const TEXTOS = {
  apresentacao: '🤖 Olá! Sou o assistente virtual (automático) do Drizzie City Roleplay. Para falar com uma pessoa, envie "atendente". Para não receber mais respostas, envie "parar".',
  parar: 'Tudo certo, não responderei mais por aqui. Se quiser voltar a ser atendido, envie "voltar".',
  voltar: 'Atendimento retomado. Como posso ajudar?',
  apagado: 'As mensagens desta conversa foram apagadas do nosso sistema de atendimento.',
  chamada: '✅ A equipe foi avisada e responderá por aqui assim que possível. Se quiser, já descreva o caso com seu nick e o que aconteceu.',
  limite: 'Você atingiu o limite de mensagens por hora do atendimento automático. Aguarde um pouco ou envie "atendente" para chamar a equipe.',
  falha: 'Tive um problema técnico para responder agora.',
};

function criarNucleo({ db, ia, status = async () => '', limites, contato = '', log = console }) {
  const canais = new Map();
  let equipe = null;
  const filas = new Map();
  let livres = limites.simultaneas;
  const espera = [];

  async function comVaga(f) {
    if (livres > 0) livres--;
    else await new Promise((r) => espera.push(r));
    try { return await f(); } finally {
      const proximo = espera.shift();
      if (proximo) proximo(); else livres++;
    }
  }

  /** Único ponto de saída: garante a janela de 24h da Meta para IA e equipe. */
  async function enviar(id, texto, autor = 'agente') {
    const c = db.conversa(id);
    if (!c) throw new Error('esta conversa não existe mais (dados apagados ou expirados)');
    if (META.has(c.canal) && Date.now() - c.cliente_em >= DIA) {
      throw new Error('janela de 24h encerrada: a Meta só permite responder depois que a pessoa enviar uma nova mensagem');
    }
    const canal = canais.get(c.canal);
    if (!canal) throw new Error(`canal ${c.canal} desligado`);
    await canal.enviar(c.contato, texto);
    db.saida(id, autor, texto);
  }

  async function avisarEquipe(id, texto) {
    if (!equipe) return false;
    try {
      const c = db.conversa(id);
      const avisoId = await equipe(`**${NOMES[c.canal]} · ${c.nome || 'sem nome'}**\n${texto}`, c);
      db.aviso(avisoId, id);
      return true;
    } catch (e) { log.error('Falha ao avisar a equipe:', e.message); return false; }
  }

  async function chamarEquipe(id, motivo) {
    const falas = db.historico(id, Number.MAX_SAFE_INTEGER, 6)
      .map((m) => `> ${m.autor}: ${m.texto.slice(0, 250).replace(/\n/g, ' ')}`).join('\n');
    const ok = await avisarEquipe(id, `📨 **Precisa de atendimento humano.** ${motivo}\n${falas}\n-# Responda a esta mensagem para falar com a pessoa. Responda "!encerrar" para devolver ao robô.`);
    if (ok) db.modo(id, 'aguardando');
    return ok;
  }

  const semEquipe = () => `Não consegui avisar a equipe neste momento.${contato ? ` Fale com ela em: ${contato}` : ' Tente novamente mais tarde.'}`;

  async function processar(id) {
    const pendentes = db.pendentes(id);
    if (!pendentes.length) return;
    const ate = pendentes.at(-1).id;
    let c = db.conversa(id);
    const pedidos = pendentes.map((m) => comando(m.texto)).filter(Boolean);
    const pedido = ['apagar', 'parar', 'voltar', 'humano'].find((x) => pedidos.includes(x));

    // Mensagem antiga demais (agente ficou desligado): a Meta não permite mais responder.
    if (META.has(c.canal) && Date.now() - c.cliente_em >= DIA) return void db.concluir(id, ate);

    if (pedido === 'apagar') {
      // Confirma antes de apagar, para não recriar registro da pessoa depois.
      await enviar(id, TEXTOS.apagado);
      db.concluir(id, ate);
      db.apagar(id);
      if (c.canal === 'site') db.saida(id, 'agente', TEXTOS.apagado); // o navegador ainda vai buscar a confirmação
      return;
    }
    if (pedido === 'parar') {
      if (c.modo !== 'parado') {
        db.modo(id, 'parado');
        await enviar(id, TEXTOS.parar);
      }
      return void db.concluir(id, ate);
    }
    if (c.modo === 'parado') {
      if (pedido === 'voltar') {
        db.modo(id, 'ia');
        db.apresentado(id, Date.now());
        await enviar(id, TEXTOS.voltar);
      }
      return void db.concluir(id, ate);
    }

    if (['aguardando', 'humano', 'externo'].includes(c.modo)) {
      if (Date.now() - c.equipe_em > limites.horasHumano * 3600e3) {
        db.modo(id, 'ia');
        db.apresentado(id, 0);
        c = db.conversa(id);
      } else if (c.modo === 'externo') {
        return void db.concluir(id, ate); // a equipe já vê a conversa na própria caixa de entrada
      } else {
        const entregue = await avisarEquipe(id, pendentes.map((m) => m.texto).join('\n'));
        // Com uma pessoa atendendo, o robô fica em silêncio.
        if (c.modo === 'humano' && entregue) return void db.concluir(id, ate);
      }
    }

    const partes = [];
    if (Date.now() - c.apresentado_em > DIA) partes.push(TEXTOS.apresentacao);
    let resultado;

    if (pedido === 'humano') {
      resultado = { resposta: '', encaminhar: true, motivo: 'A pessoa pediu para falar com alguém.' };
    } else {
      const usos = db.usosConversa(id);
      if (usos >= limites.usuarioHora) {
        if (usos === limites.usuarioHora) { db.usar(id); await enviar(id, TEXTOS.limite); }
        return void db.concluir(id, ate);
      }
      if (db.usosDia() >= limites.totalDia) {
        log.error('LIMITE_TOTAL_DIA atingido: atendimento só com a equipe até liberar.');
        resultado = { resposta: TEXTOS.falha, encaminhar: true, motivo: 'Limite diário da IA atingido.' };
      } else {
        db.usar(id);
        canais.get(c.canal)?.digitando?.(c.contato).catch(() => {});
        try {
          const situacao = await status();
          resultado = await comVaga(() => ia({
            canal: c.canal, aguardando: c.modo === 'aguardando', status: situacao, historico: db.historico(id, ate, 20),
          }));
        } catch (e) {
          log.error(`Falha na IA (${id.split(':')[0]}):`, e.message);
          resultado = { resposta: TEXTOS.falha, encaminhar: true, motivo: 'A IA falhou ao responder.' };
        }
      }
    }

    // Alguém da equipe assumiu enquanto a IA pensava: não atropela.
    if (['humano', 'externo'].includes(db.conversa(id)?.modo)) return void db.concluir(id, ate);

    if (resultado.resposta) partes.push(resultado.resposta);
    if (resultado.encaminhar) {
      if (c.modo !== 'aguardando') partes.push(await chamarEquipe(id, resultado.motivo) ? TEXTOS.chamada : semEquipe());
      else if (!resultado.resposta) partes.push(TEXTOS.chamada);
    }
    await enviar(id, partes.join('\n\n'));
    if (partes[0] === TEXTOS.apresentacao) db.apresentado(id, Date.now());
    db.concluir(id, ate);
  }

  /** Uma conversa por vez, agrupando mensagens enviadas em sequência. */
  function agendar(id, atraso = limites.esperaMs) {
    const anterior = filas.get(id) || Promise.resolve();
    const atual = anterior.then(() => new Promise((r) => setTimeout(r, atraso))).then(() => processar(id)).catch(async (e) => {
      log.error(`Falha ao atender (${id.split(':')[0]}):`, e.message);
      const ultima = db.pendentes(id).at(-1);
      if (ultima) {
        db.concluir(id, ultima.id);
        await avisarEquipe(id, `⚠️ Não consegui entregar a resposta: ${e.message}\n> ${ultima.texto.slice(0, 500)}`);
      }
    }).finally(() => { if (filas.get(id) === atual) filas.delete(id); });
    filas.set(id, atual);
    return atual;
  }

  function receber({ canal, contato: quem, nome = '', texto, externoId, em = Date.now() }) {
    const id = `${canal}:${quem}`;
    const limpo = mascarar(texto).slice(0, limites.caracteres);
    const novo = db.entrada({ id, canal, contato: quem, nome: nome.slice(0, 80), texto: limpo, externoId: `${canal}:${externoId}`, em: Math.min(em, Date.now()) });
    return novo ? agendar(id) : Promise.resolve();
  }

  /** A equipe respondeu direto pela caixa de entrada da Meta ou no canal do ticket. */
  function humanoAssumiu(id, texto = '') {
    const c = db.conversa(id);
    if (!c || c.modo === 'parado') return;
    db.modo(id, 'externo');
    if (texto) db.saida(id, 'equipe', texto.slice(0, limites.caracteres));
  }

  return {
    receber,
    humanoAssumiu,
    assumirCanal: (prefixo, texto) => db.conversasDoPrefixo(prefixo).forEach((id) => humanoAssumiu(id, texto)),
    registrarCanal: (nome, canal) => canais.set(nome, canal),
    registrarEquipe: (f) => { equipe = f; },
    retomar: () => db.conversasPendentes().forEach((id) => agendar(id, 0)),

    async respostaEquipe(avisoId, texto) {
      const id = db.conversaDoAviso(avisoId);
      if (!id) return false;
      const c = db.conversa(id);
      if (!c) throw new Error('esta conversa não existe mais (dados apagados ou expirados)');
      if (texto.trim().toLowerCase() === '!encerrar') {
        if (c.modo !== 'parado') db.modo(id, 'ia');
        db.apresentado(id, 0); // volta da pessoa para o robô: avisa de novo que é automático
        return true;
      }
      if (c.modo === 'parado') throw new Error('a pessoa pediu para não receber mais mensagens');
      db.modo(id, 'humano');
      await enviar(id, `👤 Equipe Drizzie City: ${texto}`, 'equipe');
      return true;
    },
  };
}

module.exports = { criarNucleo, TEXTOS };

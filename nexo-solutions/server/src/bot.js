import {
  Client, GatewayIntentBits, Partials, Events, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder, MessageFlags, ChannelType, PermissionFlagsBits
} from "discord.js";
import { StoreError, parsePrice } from "./store.js";
import { WalletError, brl } from "./wallet.js";
import { OrderError } from "./orders.js";

const EPH = MessageFlags.Ephemeral;
const GRAY = 0xEDEDED;
const userError = e => e instanceof StoreError || e instanceof WalletError || e instanceof OrderError;
const maskKey = k => !k ? "—" : k.length <= 6 ? k[0] + "***" : k.slice(0, 3) + "•••" + k.slice(-3);
const hex = c => parseInt(String(c || "#EDEDED").replace("#", ""), 16) || GRAY;
const fmtDate = ts => new Date(ts).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export function createBot({ db, config, store, wallet, orders }) {
  const client = new Client({ intents: [GatewayIntentBits.Guilds], partials: [Partials.Channel] });
  const cooldown = new Map();

  /* ---------- vitrine ---------- */
  function render(userId, guildName) {
    const u = db.prepare("SELECT store FROM users WHERE id = ?").get(userId);
    const m = store.getMessage(userId);
    const prods = store.listProducts(userId, { onlyActive: true });
    const fill = s => String(s || "").replaceAll("{loja}", u.store).replaceAll("{servidor}", guildName || "").replaceAll("{produtos}", String(prods.length));
    const embed = new EmbedBuilder().setColor(hex(m.color)).setTitle(fill(m.title).slice(0, 256)).setDescription(fill(m.description).slice(0, 4000));
    if (m.footer) embed.setFooter({ text: fill(m.footer).slice(0, 2048) });
    if (m.image_url) embed.setImage(m.image_url);
    for (const p of prods.slice(0, 25)) {
      const esgotado = p.delivery_mode === "estoque" && p.stock < 1;
      embed.addFields({
        name: `${p.name} — ${brl(p.price_cents)}${esgotado ? " · ESGOTADO" : ""}`.slice(0, 256),
        value: (p.description || "​").slice(0, 300) + (p.delivery_mode === "estoque" && !esgotado ? `\n-# ${p.stock} em estoque` : "")
      });
    }
    const available = prods.filter(p => !(p.delivery_mode === "estoque" && p.stock < 1)).slice(0, 25);
    const components = [];
    if (available.length) components.push(new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder().setCustomId("nexo:buy").setPlaceholder(fill(m.button_label).slice(0, 150) || "Escolha um produto")
        .addOptions(available.map(p => ({ label: p.name.slice(0, 100), value: String(p.id), description: `${brl(p.price_cents)}${p.description ? " · " + p.description : ""}`.slice(0, 100) })))
    ));
    else embed.addFields({ name: "​", value: "*Nenhum produto disponível no momento.*" });
    return { embeds: [embed], components };
  }

  const refreshTimers = new Map();
  /** Atualiza as vitrines publicadas quando produtos/mensagem mudam (com um pequeno atraso para agrupar mudanças). */
  function refreshStorefronts(userId) {
    if (!client.isReady()) return;
    clearTimeout(refreshTimers.get(userId));
    refreshTimers.set(userId, setTimeout(async () => {
      refreshTimers.delete(userId);
      const rows = db.prepare("SELECT s.*, g.guild_name FROM storefronts s JOIN guilds g ON g.guild_id = s.guild_id WHERE g.user_id = ?").all(userId);
      for (const r of rows) {
        try {
          const ch = await client.channels.fetch(r.channel_id);
          const msg = await ch.messages.fetch(r.message_id);
          await msg.edit(render(userId, r.guild_name));
        } catch (e) {
          if ([10003, 10008, 50001].includes(e.code)) db.prepare("DELETE FROM storefronts WHERE message_id = ?").run(r.message_id);
        }
      }
    }, 2000));
  }

  /* ---------- entrega ---------- */
  async function deliver(order) {
    const embed = new EmbedBuilder().setColor(GRAY).setTitle("✅ Pagamento confirmado")
      .setDescription(`**${order.product_name}** — ${brl(order.amount_cents)}\nPedido \`${order.id}\``)
      .addFields({ name: "Sua entrega", value: (order.delivered_content || "—").slice(0, 1024) })
      .setFooter({ text: "Guarde esta mensagem. Você também pode ver em /minhas-compras." });
    let ok = false;
    try { const u = await client.users.fetch(order.buyer_discord_id); await u.send({ embeds: [embed] }); ok = true; } catch {}
    orders.markDelivered(order.id, !ok);
    // avisa o dono da loja
    const g = order.guild_id && store.guild(order.guild_id);
    if (g) client.users.fetch(g.owner_discord_id).then(u => u.send({
      embeds: [new EmbedBuilder().setColor(GRAY).setTitle("💰 Nova venda")
        .setDescription(`**${order.product_name}** — ${brl(order.amount_cents)}\nComprador: ${order.buyer_tag || order.buyer_discord_id}\nLíquido na carteira: **${brl(order.amount_cents - order.fee_cents)}** (liberado em ${config.liberacaoHoras}h)` +
          (order.delivery_failed ? "\n⚠ **Estoque esgotado — faça a entrega manualmente.**" : "") + (ok ? "" : "\n⚠ Não consegui enviar DM ao comprador (DM fechada). Ele pode ver a entrega em /minhas-compras."))]
    })).catch(() => {});
  }
  orders.setOnPaid(deliver);

  async function notifyAdmins(text) {
    for (const id of config.adminDiscordIds || []) client.users.fetch(id).then(u => u.send(text)).catch(() => {});
  }

  /** Avisa o lojista (no Discord de quem vinculou a loja). */
  async function notifyUser(userId, text) {
    const ids = [...new Set(db.prepare("SELECT owner_discord_id FROM guilds WHERE user_id = ?").all(userId).map(r => r.owner_discord_id))];
    for (const id of ids) client.users.fetch(id).then(u => u.send(text)).catch(() => {});
  }

  /* ---------- helpers de permissão ---------- */
  function linkedOr(i) {
    const g = store.guild(i.guildId);
    if (!g) throw new StoreError("nao_vinculado", "Este servidor ainda não está vinculado. Gere um código no painel do site e use `/vincular`.");
    return g;
  }
  function ownerOnly(i) {
    const g = linkedOr(i);
    if (g.owner_discord_id !== i.user.id) throw new StoreError("so_dono", "Por segurança, só quem vinculou a loja pode ver a carteira, o faturamento e sacar.");
    return g;
  }

  /* ---------- comandos ---------- */
  const handlers = {
    async vincular(i) {
      const u = store.linkGuild({ code: i.options.getString("codigo"), guildId: i.guildId, guildName: i.guild?.name, discordUserId: i.user.id });
      await i.reply({ flags: EPH, content: `✅ Servidor vinculado à loja **${u.store}**.\nPróximos passos: \`/produto adicionar\`, \`/mensagem editar\` e \`/vitrine\` para publicar.` });
    },

    async produto(i) {
      const g = linkedOr(i);
      const sub = i.options.getSubcommand();
      const opt = n => i.options.getString(n) ?? undefined;
      if (sub === "adicionar") {
        const p = store.createProduct(g.user_id, { name: opt("nome"), price: opt("preco"), description: opt("descricao") ?? "", delivery_text: opt("entrega") ?? "", image_url: opt("imagem") });
        refreshStorefronts(g.user_id);
        return i.reply({ flags: EPH, content: `✅ Produto **${p.name}** (${brl(p.price_cents)}) criado com o ID \`${p.id}\`.` + (p.delivery_text ? "" : "\nDica: defina o texto de entrega com `/produto editar` ou adicione estoque com `/produto estoque`.") });
      }
      if (sub === "listar") {
        const list = store.listProducts(g.user_id);
        if (!list.length) return i.reply({ flags: EPH, content: "Nenhum produto ainda. Use `/produto adicionar`." });
        return i.reply({ flags: EPH, content: list.map(p => `\`${p.id}\` **${p.name}** — ${brl(p.price_cents)} ${p.active ? "" : "· *inativo*"} ${p.delivery_mode === "estoque" ? `· estoque: ${p.stock}` : ""}`).join("\n").slice(0, 2000) });
      }
      const id = i.options.getInteger("produto");
      if (sub === "editar") {
        const data = { name: opt("nome"), price: opt("preco"), description: opt("descricao"), delivery_text: opt("entrega"), image_url: opt("imagem") };
        const ativo = i.options.getBoolean("ativo"); if (ativo !== null) data.active = ativo;
        Object.keys(data).forEach(k => data[k] === undefined && delete data[k]);
        const p = store.updateProduct(g.user_id, id, data);
        refreshStorefronts(g.user_id);
        return i.reply({ flags: EPH, content: `✅ **${p.name}** atualizado (${brl(p.price_cents)}${p.active ? "" : ", inativo"}).` });
      }
      if (sub === "remover") {
        const p = store.getProduct(g.user_id, id);
        store.deleteProduct(g.user_id, id);
        refreshStorefronts(g.user_id);
        return i.reply({ flags: EPH, content: `🗑 **${p.name}** removido.` });
      }
      if (sub === "estoque") {
        const p = store.getProduct(g.user_id, id);
        return i.showModal(new ModalBuilder().setCustomId(`nexo:stock:${p.id}`).setTitle(`Estoque — ${p.name}`.slice(0, 45)).addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("linhas").setLabel("Um item por linha (é entregue 1 por venda)")
            .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(4000).setPlaceholder("KEY-AAAA-1111\nKEY-BBBB-2222"))));
      }
    },

    async mensagem(i) {
      const g = linkedOr(i);
      const m = store.getMessage(g.user_id);
      if (i.options.getSubcommand() === "ver") return i.reply({ flags: EPH, content: "👀 Prévia (só você vê). Variáveis: `{loja}`, `{servidor}`, `{produtos}`.", ...render(g.user_id, i.guild?.name) });
      const input = (id, label, style, value, max, req = true) => new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setValue(String(value || "").slice(0, max)).setMaxLength(max).setRequired(req));
      return i.showModal(new ModalBuilder().setCustomId("nexo:msg").setTitle("Mensagem de vendas").addComponents(
        input("title", "Título", TextInputStyle.Short, m.title, 200),
        input("description", "Texto", TextInputStyle.Paragraph, m.description, 3000),
        input("footer", "Rodapé", TextInputStyle.Short, m.footer, 200, false),
        input("button_label", "Texto do menu de compra", TextInputStyle.Short, m.button_label, 80),
        input("color", "Cor (hex, ex.: #EDEDED) e imagem https opcional", TextInputStyle.Short, [m.color, m.image_url].filter(Boolean).join(" "), 520, false)));
    },

    async vitrine(i) {
      const g = linkedOr(i);
      const ch = i.options.getChannel("canal") || i.channel;
      if (![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(ch?.type)) throw new StoreError("canal_invalido", "Escolha um canal de texto.");
      const me = i.guild.members.me;
      if (!ch.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks]))
        throw new StoreError("sem_permissao", `Não tenho permissão para enviar mensagens em ${ch}.`);
      const msg = await ch.send(render(g.user_id, i.guild.name));
      db.prepare("INSERT INTO storefronts (message_id, channel_id, guild_id, created_at) VALUES (?,?,?,?)").run(msg.id, ch.id, i.guildId, Date.now());
      await i.reply({ flags: EPH, content: `✅ Vitrine publicada em ${ch}. Ela se atualiza sozinha quando você muda produtos ou a mensagem.` });
    },

    async faturamento(i) {
      const g = ownerOnly(i);
      const dias = i.options.getInteger("dias") || 7;
      const f = orders.salesByDay(g.user_id, dias);
      const max = Math.max(1, ...f.dias.map(d => d.brutoCents));
      const linhas = f.dias.slice(-31).map(d => `\`${d.dia.slice(8, 10)}/${d.dia.slice(5, 7)}\` ${"█".repeat(Math.round(d.brutoCents / max * 12)).padEnd(12, "░")} ${brl(d.brutoCents)} · ${d.vendas}`);
      const top = orders.topProducts(g.user_id, dias);
      const e = new EmbedBuilder().setColor(GRAY).setTitle(`📈 Faturamento — últimos ${dias} dias`)
        .setDescription(linhas.join("\n").slice(0, 4000))
        .addFields(
          { name: "Bruto", value: brl(f.total.brutoCents), inline: true },
          { name: "Taxas", value: brl(f.total.taxaCents), inline: true },
          { name: "Líquido", value: brl(f.total.liquidoCents), inline: true },
          { name: "Vendas", value: String(f.total.vendas), inline: true },
          { name: "Ticket médio", value: brl(f.total.vendas ? Math.round(f.total.brutoCents / f.total.vendas) : 0), inline: true })
        .setFooter({ text: "Detalhes completos no painel do site" });
      if (top.length) e.addFields({ name: "Mais vendidos", value: top.map((t, n) => `${n + 1}. ${t.nome} — ${t.vendas}× · ${brl(t.brutoCents)}`).join("\n") });
      await i.reply({ flags: EPH, embeds: [e] });
    },

    async carteira(i) {
      const g = ownerOnly(i);
      const b = wallet.balances(g.user_id);
      const u = db.prepare("SELECT pix_key, pix_key_type FROM users WHERE id = ?").get(g.user_id);
      const saques = db.prepare("SELECT id, amount_cents, status, requested_at FROM withdrawals WHERE user_id = ? ORDER BY id DESC LIMIT 5").all(g.user_id);
      await i.reply({ flags: EPH, embeds: [new EmbedBuilder().setColor(GRAY).setTitle("👛 Carteira").addFields(
        { name: "Disponível para saque", value: `**${brl(b.available)}**`, inline: true },
        { name: `A liberar (${config.liberacaoHoras}h)`, value: brl(b.pending), inline: true },
        { name: "Em saque", value: brl(b.inWithdrawal), inline: true },
        { name: "Chave Pix", value: u.pix_key ? `${u.pix_key_type}: ${maskKey(u.pix_key)}` : "Não cadastrada — cadastre no painel do site." },
        ...(saques.length ? [{ name: "Últimos saques", value: saques.map(s => `#${s.id} ${brl(s.amount_cents)} · ${s.status} · ${fmtDate(s.requested_at)}`).join("\n") }] : [])
      )] });
    },

    async sacar(i) {
      const g = ownerOnly(i);
      const raw = i.options.getString("valor").trim().toLowerCase();
      const cents = raw === "tudo" ? wallet.balances(g.user_id).available : parsePrice(raw);
      const w = wallet.requestWithdrawal(g.user_id, cents, "discord");
      notifyAdmins(`💸 Novo saque #${w.id}: ${brl(w.amount_cents)} (via Discord)`);
      await i.reply({ flags: EPH, content: `✅ Saque **#${w.id}** de **${brl(w.amount_cents)}** solicitado para a chave ${w.pix_key_type} ${maskKey(w.pix_key)}.\nVocê será avisado quando for pago.` });
    },

    async "minhas-compras"(i) {
      const list = orders.purchasesOf(i.user.id, 10);
      if (!list.length) return i.reply({ flags: EPH, content: "Você ainda não tem compras confirmadas." });
      const e = new EmbedBuilder().setColor(GRAY).setTitle("🧾 Minhas compras");
      for (const o of list) e.addFields({ name: `${o.product_name} — ${brl(o.amount_cents)} · ${fmtDate(o.paid_at)}`.slice(0, 256), value: o.status === "reembolsado" ? "*Reembolsado*" : `||${(o.delivered_content || "—").slice(0, 1000)}||` });
      await i.reply({ flags: EPH, embeds: [e] });
    },

    async ajuda(i) {
      await i.reply({ flags: EPH, embeds: [new EmbedBuilder().setColor(GRAY).setTitle("Nexo Solutions — Bot de vendas").setDescription([
        "**Para lojistas** (permissão *Gerenciar servidor*)",
        "`/vincular` liga o servidor à sua conta do site",
        "`/produto adicionar | listar | editar | estoque | remover`",
        "`/mensagem editar | ver` personaliza a vitrine (com filtro de conteúdo)",
        "`/vitrine` publica a loja num canal",
        "`/faturamento` · `/carteira` · `/sacar` (só quem vinculou)",
        "",
        "**Para compradores**",
        "Escolha um produto na vitrine, pague o Pix e receba na DM.",
        "`/minhas-compras` mostra tudo o que você comprou."
      ].join("\n"))] });
    }
  };

  /* ---------- componentes e modais ---------- */
  async function onBuySelect(i) {
    const last = cooldown.get(i.user.id) || 0;
    if (Date.now() - last < 8000) return i.reply({ flags: EPH, content: "Calma! Aguarde alguns segundos para gerar outro pagamento." });
    const pid = Number(i.values[0]);
    const g = store.guild(i.guildId);
    const p = g && db.prepare("SELECT * FROM products WHERE id = ? AND user_id = ? AND active = 1").get(pid, g.user_id);
    if (!p) return i.reply({ flags: EPH, content: "Produto indisponível." });
    await i.showModal(new ModalBuilder().setCustomId(`nexo:email:${pid}`).setTitle(`${p.name} — ${brl(p.price_cents)}`.slice(0, 45)).addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("email").setLabel("Seu e-mail (exigido pelo Mercado Pago)")
        .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(190).setPlaceholder("voce@email.com"))));
  }

  async function onEmailModal(i, pid) {
    cooldown.set(i.user.id, Date.now());
    await i.deferReply({ flags: EPH });
    const r = await orders.create({ guildId: i.guildId, channelId: i.channelId, productId: pid, buyerId: i.user.id, buyerTag: i.user.tag, email: i.fields.getTextInputValue("email").trim() });
    const files = r.qrCodeBase64 ? [new AttachmentBuilder(Buffer.from(r.qrCodeBase64, "base64"), { name: "pix.png" })] : [];
    const e = new EmbedBuilder().setColor(GRAY).setTitle(`Pix — ${r.order.product_name}`)
      .setDescription(`Valor: **${brl(r.order.amount_cents)}**\nVence às **${fmtDate(r.order.expires_at).split(" ").pop()}** (${config.pedidoExpiraMin} min).\n\nEscaneie o QR Code ou use o **Pix copia e cola** abaixo. A entrega chega na sua DM assim que o pagamento for confirmado.`)
      .setFooter({ text: `Pedido ${r.order.id}` });
    if (files.length) e.setImage("attachment://pix.png");
    await i.editReply({
      content: r.qrCode ? "**Pix copia e cola:**\n```" + r.qrCode + "```" : undefined,
      embeds: [e], files,
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`nexo:check:${r.order.id}`).setLabel("Já paguei").setStyle(ButtonStyle.Secondary).setEmoji("🔄"))]
    });
    // reseta o menu da vitrine para que o mesmo produto possa ser escolhido de novo
    if (i.message) i.message.edit(render(store.guild(i.guildId).user_id, i.guild?.name)).catch(() => {});
  }

  async function onCheck(i, orderId) {
    const o = orders.get(orderId);
    if (!o || o.buyer_discord_id !== i.user.id) return i.reply({ flags: EPH, content: "Pedido não encontrado." });
    await i.deferReply({ flags: EPH });
    if (o.status === "pendente" && o.mp_payment_id) await orders.syncPayment(o.mp_payment_id).catch(() => {});
    const cur = orders.get(orderId);
    if (cur.status === "pago") return i.editReply({ content: `✅ Pagamento confirmado!\n**Sua entrega:**\n${(cur.delivered_content || "—").slice(0, 1800)}` });
    if (cur.status === "expirado" || cur.status === "cancelado") return i.editReply({ content: "⌛ Este Pix expirou. Escolha o produto na vitrine para gerar outro." });
    return i.editReply({ content: "⏳ Ainda não identificamos o pagamento. Pode levar alguns segundos depois de pagar — tente de novo em instantes." });
  }

  client.on(Events.InteractionCreate, async i => {
    try {
      if (i.isAutocomplete()) {
        const g = store.guild(i.guildId);
        const q = String(i.options.getFocused() || "").toLowerCase();
        const list = g ? store.listProducts(g.user_id).filter(p => p.name.toLowerCase().includes(q) || String(p.id) === q) : [];
        return i.respond(list.slice(0, 25).map(p => ({ name: `${p.name} — ${brl(p.price_cents)}${p.active ? "" : " (inativo)"}`.slice(0, 100), value: p.id })));
      }
      if (i.isChatInputCommand()) return await handlers[i.commandName]?.(i);
      if (i.isStringSelectMenu() && i.customId === "nexo:buy") return await onBuySelect(i);
      if (i.isButton() && i.customId.startsWith("nexo:check:")) return await onCheck(i, i.customId.slice(11));
      if (i.isModalSubmit()) {
        const [, kind, arg] = i.customId.split(":");
        if (kind === "email") return await onEmailModal(i, Number(arg));
        if (kind === "stock") {
          const g = linkedOr(i);
          const r = store.addStock(g.user_id, Number(arg), i.fields.getTextInputValue("linhas"));
          refreshStorefronts(g.user_id);
          return i.reply({ flags: EPH, content: `✅ ${r.added} itens adicionados ao estoque.` });
        }
        if (kind === "msg") {
          const g = linkedOr(i);
          const extra = i.fields.getTextInputValue("color").trim().split(/\s+/);
          const color = extra.find(x => /^#[0-9a-f]{6}$/i.test(x));
          const image = extra.find(x => /^https:\/\//i.test(x)) ?? null;
          store.setMessage(g.user_id, {
            title: i.fields.getTextInputValue("title"), description: i.fields.getTextInputValue("description"),
            footer: i.fields.getTextInputValue("footer"), button_label: i.fields.getTextInputValue("button_label"),
            color, image_url: image
          });
          refreshStorefronts(g.user_id);
          return i.reply({ flags: EPH, content: "✅ Mensagem salva! Prévia:", ...render(g.user_id, i.guild?.name) });
        }
      }
    } catch (e) {
      if (!userError(e)) console.error("Erro na interação", i.customId || i.commandName, e);
      const content = userError(e) ? `❌ ${e.message}` : "❌ Algo deu errado. Tente novamente.";
      if (i.isAutocomplete()) return;
      try { (i.deferred || i.replied) ? await i.editReply({ content, embeds: [], components: [], files: [] }) : await i.reply({ flags: EPH, content }); } catch {}
    }
  });

  client.once(Events.ClientReady, c => console.log(`🤖 Bot conectado como ${c.user.tag} em ${c.guilds.cache.size} servidor(es)`));

  return {
    client, render, refreshStorefronts, notifyAdmins, notifyUser, deliver,
    isReady: () => client.isReady(),
    start: () => client.login(config.discordToken)
  };
}

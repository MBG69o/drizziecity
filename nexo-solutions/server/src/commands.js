import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType } from "discord.js";

const gerenciar = PermissionFlagsBits.ManageGuild;
const produtoId = o => o.setName("produto").setDescription("Produto").setRequired(true).setAutocomplete(true);

export const commands = [
  new SlashCommandBuilder().setName("vincular").setDescription("Vincula este servidor à sua loja Nexo (gere o código no painel do site)")
    .setDefaultMemberPermissions(gerenciar).setContexts(InteractionContextType.Guild)
    .addStringOption(o => o.setName("codigo").setDescription("Código gerado no painel (ex.: A1B2-C3D4)").setRequired(true).setMaxLength(20)),

  new SlashCommandBuilder().setName("produto").setDescription("Gerencie os produtos da loja")
    .setDefaultMemberPermissions(gerenciar).setContexts(InteractionContextType.Guild)
    .addSubcommand(s => s.setName("adicionar").setDescription("Cadastra um novo produto")
      .addStringOption(o => o.setName("nome").setDescription("Nome do produto").setRequired(true).setMaxLength(80))
      .addStringOption(o => o.setName("preco").setDescription("Preço, ex.: 19,90").setRequired(true).setMaxLength(12))
      .addStringOption(o => o.setName("descricao").setDescription("Descrição").setMaxLength(1000))
      .addStringOption(o => o.setName("entrega").setDescription("Texto enviado ao comprador após o pagamento (link, instruções…)").setMaxLength(1500))
      .addStringOption(o => o.setName("imagem").setDescription("Link https da imagem").setMaxLength(500)))
    .addSubcommand(s => s.setName("listar").setDescription("Lista os produtos"))
    .addSubcommand(s => s.setName("editar").setDescription("Edita um produto")
      .addIntegerOption(produtoId)
      .addStringOption(o => o.setName("nome").setDescription("Novo nome").setMaxLength(80))
      .addStringOption(o => o.setName("preco").setDescription("Novo preço, ex.: 29,90").setMaxLength(12))
      .addStringOption(o => o.setName("descricao").setDescription("Nova descrição").setMaxLength(1000))
      .addStringOption(o => o.setName("entrega").setDescription("Novo texto de entrega").setMaxLength(1500))
      .addStringOption(o => o.setName("imagem").setDescription("Novo link https da imagem").setMaxLength(500))
      .addBooleanOption(o => o.setName("ativo").setDescription("Disponível para venda?")))
    .addSubcommand(s => s.setName("estoque").setDescription("Adiciona itens de estoque (1 por linha: keys, contas, códigos…)").addIntegerOption(produtoId))
    .addSubcommand(s => s.setName("remover").setDescription("Remove um produto").addIntegerOption(produtoId)),

  new SlashCommandBuilder().setName("mensagem").setDescription("Personalize a mensagem de vendas")
    .setDefaultMemberPermissions(gerenciar).setContexts(InteractionContextType.Guild)
    .addSubcommand(s => s.setName("editar").setDescription("Edita título, texto, rodapé e cor da vitrine"))
    .addSubcommand(s => s.setName("ver").setDescription("Mostra uma prévia da vitrine (só para você)")),

  new SlashCommandBuilder().setName("vitrine").setDescription("Publica a vitrine de produtos em um canal")
    .setDefaultMemberPermissions(gerenciar).setContexts(InteractionContextType.Guild)
    .addChannelOption(o => o.setName("canal").setDescription("Canal (padrão: este)")),

  new SlashCommandBuilder().setName("faturamento").setDescription("Quanto sua loja faturou nos últimos dias")
    .setDefaultMemberPermissions(gerenciar).setContexts(InteractionContextType.Guild)
    .addIntegerOption(o => o.setName("dias").setDescription("Período em dias (padrão 7)").setMinValue(1).setMaxValue(90)),

  new SlashCommandBuilder().setName("carteira").setDescription("Saldo da sua carteira Nexo")
    .setDefaultMemberPermissions(gerenciar).setContexts(InteractionContextType.Guild),

  new SlashCommandBuilder().setName("sacar").setDescription("Solicita um saque para a chave Pix cadastrada no site")
    .setDefaultMemberPermissions(gerenciar).setContexts(InteractionContextType.Guild)
    .addStringOption(o => o.setName("valor").setDescription("Valor, ex.: 150,00 (ou \"tudo\")").setRequired(true).setMaxLength(12)),

  new SlashCommandBuilder().setName("minhas-compras").setDescription("Veja suas compras e as entregas")
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM),

  new SlashCommandBuilder().setName("ajuda").setDescription("Como usar o bot da Nexo Solutions")
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM)
].map(c => c.toJSON());

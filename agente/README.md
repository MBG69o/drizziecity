# Agente Drizzie City

Atendimento automático 24 horas sobre o servidor, o site, o bot e as redes sociais. Um só agente responde no **site, Discord, WhatsApp, Instagram e Messenger** e chama a equipe quando o caso precisa de uma pessoa.

## Colocar no ar

Precisa de Node.js 22.13 ou mais novo e de uma chave da API da Anthropic (<https://platform.claude.com>).

| Passo | Windows | Linux / Docker |
|---|---|---|
| 1. Instalar e preencher o `.env` | `1-instalar.bat` | `npm ci` e `cp .env.example .env` |
| 2. Ensinar o agente | editar os arquivos de `conhecimento/` | igual |
| 3. Conversar para testar | `2-testar-conversa.bat` | `npm run conversar` |
| 4. Ligar 24 horas | `3-ligar-24h.bat` como administrador (usa NSSM) | `docker compose up -d --build` |

`npm run verificar` mostra o que falta. Linhas com `[PREENCHER]` são ignoradas: o agente diz que não sabe em vez de inventar.

O agente precisa de um endereço HTTPS próprio, como `agente.SEU-DOMINIO`. Com Caddy:

```
agente.SEU-DOMINIO {
    reverse_proxy localhost:3100
}
```

Para "24 horas" valer de verdade, a máquina precisa ficar ligada. Cadastre `https://agente.SEU-DOMINIO/saude` em um monitor de disponibilidade para ser avisado se cair.

## Chat no site

Coloque o endereço do site em `SITE_ORIGENS` e, antes de `</body>`:

```html
<script src="https://agente.SEU-DOMINIO/widget.js" defer></script>
```

Se o site usa `helmet` ou outra política CSP, libere `https://agente.SEU-DOMINIO` em `script-src` e `connect-src`, e estilos embutidos em `style-src`.

## Discord e equipe

1. Crie um aplicativo **separado** do bot atual em <https://discord.com/developers/applications>. Dois programas com o mesmo token respondem em dobro.
2. Ative **Message Content Intent** e convide o bot com permissão para ver canais, enviar mensagens, ler o histórico e adicionar reações.
3. Crie um canal **privado** da equipe e coloque o ID em `DISCORD_CANAL_EQUIPE`. Quem escreve ali fala com os jogadores.

Ele responde a mensagens diretas, a menções, aos canais de `DISCORD_CANAIS_DUVIDAS` e aos tickets de `DISCORD_CATEGORIAS_TICKETS`. Quando alguém com o cargo `DISCORD_CARGO_EQUIPE` escreve no ticket, o robô se cala.

Casos de todas as redes chegam ao canal da equipe. **Responda à mensagem do bot** para falar com a pessoa na rede dela; responda `!encerrar` para devolver ao robô. Sem atividade da equipe por 12 horas, ele retoma sozinho.

## WhatsApp, Instagram e Messenger

Em <https://developers.facebook.com>, crie um app do tipo Empresa e verifique a empresa.

- **Webhook**: `https://agente.SEU-DOMINIO/webhook/meta`, com o mesmo `META_VERIFY_TOKEN` do `.env`.
- **WhatsApp**: assine o campo `messages`. Use um token permanente, de usuário do sistema.
- **Instagram**: conta profissional, API com login do Instagram, campo `messages`. O token é renovado sozinho.
- **Messenger**: assine `messages`, `messaging_postbacks` e `message_echoes` da página.
- **Política de privacidade**: `https://agente.SEU-DOMINIO/privacidade`. Exclusão de dados: o mesmo endereço com `#exclusao`. Leia o texto antes de publicar.
- Para atender o público no Instagram e no Messenger, solicite a análise do app e coloque-o em modo ativo.
- Desligue respostas automáticas da caixa de entrada da Meta. O agente entende essas mensagens como uma pessoa da equipe assumindo e se cala.

### Como as regras da Meta são seguidas

| Regra | No agente |
|---|---|
| Usar integração oficial | Só APIs oficiais. **Não troque por Baileys, whatsapp-web.js ou similares**: é a causa mais comum de bloqueio do número. |
| Não enviar spam | Não existe função de disparo. Ele só responde a quem escreveu. |
| Janela de 24 horas | Bloqueada em código, inclusive para a equipe. |
| Avisar que é automático | Na primeira mensagem, após 24 horas e na volta de um atendimento humano. |
| Saída para uma pessoa | "atendente" a qualquer momento. Sem o canal da equipe, os canais da Meta não ligam. |
| Respeitar quem não quer contato | "parar" silencia; "voltar" retoma. |
| Não vender moeda virtual ou itens digitais pelo WhatsApp | O agente não informa preços nem negocia nesses canais; compras são pelo site. |
| Não ser IA de uso geral | Recusa assuntos fora do Drizzie City. |
| Proteger dados | Assinatura do webhook conferida, senhas e cartões ocultados, exclusão automática e a pedido. |

Isso reduz bastante o risco, mas ninguém pode garantir punição zero: a decisão é da Meta e também depende do que é publicado nos perfis. Não anuncie VIP ou moeda no perfil, catálogo ou mensagens do WhatsApp. Referências: [WhatsApp](https://business.whatsapp.com/policy) e [Messenger e Instagram](https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy).

## Custos e limites

A IA é cobrada por uso. `LIMITE_USUARIO_HORA` e `LIMITE_TOTAL_DIA` impedem abuso; ao atingir o limite diário, os casos vão para a equipe. Defina também um limite de gastos no painel da Anthropic. `IA_MODELO=claude-haiku-5-5` reduz muito o custo, com respostas menos cuidadosas. A Meta pode cobrar por mensagens conforme o país.

## Testes

`npm test` usa IA e redes simuladas: não gasta nem envia nada.

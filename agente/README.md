# Agente Drizzie City

Atendimento automático 24 horas **pelo WhatsApp** sobre o servidor, o site, o bot e as redes sociais. Quando o caso precisa de uma pessoa, a equipe recebe a conversa em um canal privado do Discord e responde de lá; o jogador recebe no WhatsApp.

## Colocar no ar

Precisa de Node.js 22.13 ou mais novo e de uma chave da API da Anthropic (<https://platform.claude.com>).

| Passo | Windows | Linux / Docker |
|---|---|---|
| 1. Instalar e preencher o `.env` | `1-instalar.bat` | `npm ci` e `cp .env.example .env` |
| 2. Ensinar o agente | editar os arquivos de `conhecimento/` | igual |
| 3. Conversar para testar | `2-testar-conversa.bat` | `npm run conversar` |
| 4. Ligar 24 horas | `3-ligar-24h.bat` como administrador (usa NSSM) | `docker compose up -d --build` |
| 5. Conectar o número | `4-conectar-whatsapp.bat` | `npm run whatsapp` |

`npm run verificar` mostra o que falta. Linhas com `[PREENCHER]` são ignoradas: o agente diz que não sabe em vez de inventar.

O agente precisa de um endereço HTTPS próprio, como `agente.SEU-DOMINIO`. Com Caddy:

```
agente.SEU-DOMINIO {
    reverse_proxy localhost:3100
}
```

Para "24 horas" valer de verdade, a máquina precisa ficar ligada. Cadastre `https://agente.SEU-DOMINIO/saude` em um monitor de disponibilidade para ser avisado se cair.

## Conectar o WhatsApp

Use um número **só para o atendimento**. Em geral, um número ligado à API deixa de funcionar no aplicativo comum do WhatsApp, então não use o seu pessoal.

1. Em <https://developers.facebook.com>, crie um app do tipo Empresa e adicione o produto **WhatsApp**. Cadastre o número e verifique a empresa quando for pedido.
2. Em *WhatsApp > Configuração da API*, copie o **ID do número de telefone** (`WHATSAPP_PHONE_NUMBER_ID`) e o **ID da conta do WhatsApp Business** (`WHATSAPP_BUSINESS_ACCOUNT_ID`).
3. Em *Configurações do app > Básico*, copie a **chave secreta** (`META_APP_SECRET`). Em *Política de Privacidade*, informe `https://agente.SEU-DOMINIO/privacidade` (leia o texto antes).
4. Nas *Configurações do negócio > Usuários do sistema*, gere um token que não expira, com `whatsapp_business_messaging` e `whatsapp_business_management` (`WHATSAPP_TOKEN`). O token da tela inicial vence em poucas horas.
5. Preencha o `.env` e ligue o agente.
6. Em *WhatsApp > Configuração > Webhook*, informe `https://agente.SEU-DOMINIO/webhook/meta` e o mesmo `META_VERIFY_TOKEN`. Assine o campo **messages**.
7. Coloque o app em modo **ativo**, rode `4-conectar-whatsapp.bat` e mande um "oi" para o número.

## Equipe (Discord)

1. Crie um aplicativo **separado** do bot atual em <https://discord.com/developers/applications>. Dois programas com o mesmo token respondem em dobro.
2. Ative **Message Content Intent** e convide o bot com permissão para ver canais, enviar mensagens, ler o histórico e adicionar reações.
3. Crie um canal **privado** da equipe e coloque o ID em `DISCORD_CANAL_EQUIPE`. Quem escreve ali fala com os jogadores.

**Responda à mensagem do bot** para falar com a pessoa no WhatsApp; responda `!encerrar` para devolver ao robô. Sem atividade da equipe por 12 horas, ele retoma sozinho.

## Como as regras da Meta são seguidas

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

## Outros canais (opcional)

Ficam desligados. Para ligar, acrescente em `CANAIS`, por exemplo `CANAIS=whatsapp,site`.

### Chat no site

Coloque o endereço do site em `SITE_ORIGENS` e, antes de `</body>`:

```html
<script src="https://agente.SEU-DOMINIO/widget.js" defer></script>
```

Se o site usa `helmet` ou outra política CSP, libere `https://agente.SEU-DOMINIO` em `script-src` e `connect-src`, e estilos embutidos em `style-src`.

### Discord

Com `discord` em `CANAIS`, ele responde a mensagens diretas, a menções, aos canais de `DISCORD_CANAIS_DUVIDAS` e aos tickets de `DISCORD_CATEGORIAS_TICKETS`. Quando alguém com o cargo `DISCORD_CARGO_EQUIPE` escreve no ticket, o robô se cala.

### Instagram e Messenger

Usam o mesmo endereço de webhook e exigem análise do app pela Meta.
- **Instagram**: conta profissional, API com login do Instagram, campo `messages`. O token é renovado sozinho.
- **Messenger**: assine `messages`, `messaging_postbacks` e `message_echoes` da página.
- Desligue respostas automáticas da caixa de entrada da Meta. O agente as entende como uma pessoa da equipe assumindo e se cala.

## Testes

`npm test` usa IA e redes simuladas: não gasta nem envia nada.

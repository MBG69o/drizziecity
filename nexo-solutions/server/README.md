# Nexo Solutions — Servidor (Bot do Discord + API + Carteira)

Node.js 22.13+ · discord.js 14 · Express 5 · SQLite embutido no Node (não precisa instalar banco).

## O que ele faz
1. **Lojista** cria conta em `/discord.html`, gera um código e usa `/vincular` no servidor do Discord dele.
2. Cadastra produtos (no site ou com `/produto`), personaliza a mensagem de vendas e publica a vitrine com `/vitrine`.
3. **Comprador** escolhe o produto no menu → informa o e-mail → recebe o **Pix (QR Code + copia e cola)**.
4. O Mercado Pago avisa o pagamento (webhook) → o servidor **consulta o pagamento na API do Mercado Pago**
   (status, valor, moeda e pedido) → credita o líquido na carteira do lojista → entrega o produto na DM do comprador.
5. O lojista vê o faturamento por dia (`/faturamento` ou no site) e pede saque (`/sacar` ou no site).
6. O **administrador** (você) vê a fila de saques no site, faz o Pix pelo app do Mercado Pago e marca como pago.

Todo o dinheiro fica na **sua conta Mercado Pago**; o sistema controla quanto pertence a cada lojista.

## Proteções da carteira
- Saldo = soma dos lançamentos **do próprio lojista** (vendas confirmadas − saques − reembolsos). Ninguém enxerga ou saca o saldo de outro.
- O dinheiro de cada venda só fica disponível depois de `LIBERACAO_HORAS` (padrão 24h), para cobrir estornos.
- Saques rodam numa transação exclusiva: 10 pedidos simultâneos não conseguem sacar o mesmo saldo duas vezes.
- O próprio banco tem um gatilho que **recusa qualquer saque que deixe o saldo negativo**, mesmo se houver um bug no código.
- O livro-caixa não pode ser alterado nem apagado (só recebe lançamentos novos).
- Saque só vai para a chave Pix cadastrada no site, e cadastrar/trocar a chave exige a senha. Trocar a chave bloqueia saques por 24h.
- Mínimo por saque, limite diário e só um saque em análise por vez.
- No Discord, só quem vinculou a loja pode usar `/carteira`, `/faturamento` e `/sacar`.
- Pagamento só é creditado se o valor pago for **exatamente** o preço do pedido (o preço vem do banco, nunca do Discord).
- Webhook repetido não credita duas vezes; assinatura do webhook verificada (`MP_WEBHOOK_SECRET`).
- Reembolso/chargeback no Mercado Pago debita a carteira do lojista automaticamente.

## Filtro de conteúdo
`src/filter.js` bloqueia palavrões, conteúdo sexual, sexualização de menores e discurso de ódio em produtos e na mensagem de vendas,
inclusive disfarçados: letras trocadas por números (`N0v1nh4s`, `c4r4lh0`), símbolos (`p*rra`, `$3x0`), letras repetidas (`poooorra`),
separadas (`p.o.r.r.a`, `ca ra lho`), letras de outros alfabetos e caracteres invisíveis. Palavras normais como “pau de selfie”,
“prova oral”, “cuscuz” e “computador” continuam liberadas. Para incluir ou liberar palavras, edite as listas `TERMOS` e `ALLOW` no arquivo.

## Instalação
```bash
cd server
npm install
cp .env.example .env      # e preencha
npm test                  # 21 testes (carteira, saques, webhook, API, filtro)
```

### 1. Mercado Pago
1. Acesse **mercadopago.com.br/developers → Suas integrações → Criar aplicação** (produto: Pagamentos online / Checkout Transparente).
2. Em **Credenciais de produção**, copie o *Access Token* para `MP_ACCESS_TOKEN` no `.env`.
3. Em **Webhooks**, cadastre `https://SEU_DOMINIO/api/webhooks/mercadopago`, marque o evento **Pagamentos**
   e copie a *assinatura secreta* para `MP_WEBHOOK_SECRET`.
4. Sua conta precisa ter uma **chave Pix cadastrada** para receber Pix.

> ⚠ Nunca coloque o token no código nem no GitHub — só no `.env` (que já está no `.gitignore`).
> Se o token já foi compartilhado em algum lugar, **gere um novo** no painel do Mercado Pago.

### 2. Discord
1. **discord.com/developers/applications → New Application**.
2. Copie o *Application ID* para `DISCORD_CLIENT_ID`.
3. Aba **Bot → Reset Token** → copie para `DISCORD_TOKEN`. (Não precisa ligar nenhum *Privileged Intent*.)
4. Registre os comandos: `npm run comandos` (globais, podem levar alguns minutos)
   ou `npm run comandos -- ID_DO_SERVIDOR` para aparecerem na hora num servidor de teste.
5. O link de convite aparece no painel (`Bot e servidores`). Escopos: `bot` e `applications.commands`;
   permissões: ver canais, enviar mensagens, incorporar links, anexar arquivos, ler histórico.

### 3. Rodar
```bash
npm start
```
Abra `http://localhost:3000/discord.html`, crie sua conta com o e-mail que está em `ADMIN_EMAILS` (vira administrador).

O Mercado Pago precisa de um endereço **HTTPS público** para avisar os pagamentos (`PUBLIC_URL`).
Em produção use um VPS/hospedagem Node (Railway, Render, Fly.io, VPS com Nginx + Certbot). Para testar no PC,
use um túnel (ex.: `cloudflared tunnel --url http://localhost:3000`) e coloque o endereço gerado em `PUBLIC_URL`.
Mesmo sem webhook, o servidor confere os pedidos pendentes a cada 20s e o botão **“Já paguei”** confere na hora.

Faça backup da pasta `server/data/` (é onde fica o banco com os saldos).

## Comandos do bot
| Comando | Quem | O que faz |
|---|---|---|
| `/vincular codigo` | Gerenciar servidor | liga o servidor à conta do site |
| `/produto adicionar · listar · editar · estoque · remover` | Gerenciar servidor | gerencia produtos |
| `/mensagem editar · ver` | Gerenciar servidor | edita a vitrine (passa pelo filtro) |
| `/vitrine [canal]` | Gerenciar servidor | publica a vitrine (atualiza sozinha) |
| `/faturamento [dias]` · `/carteira` · `/sacar valor` | só quem vinculou | dinheiro |
| `/minhas-compras` | qualquer um | compras e entregas |
| `/ajuda` | qualquer um | ajuda |

## Saques
O Mercado Pago não oferece (até onde sei) uma API pública para enviar Pix para terceiros a partir de uma conta comum,
então os saques ficam numa **fila de aprovação** em `discord.html#admin`: você faz o Pix pelo app do Mercado Pago para a chave
mostrada e clica em **Marcar pago** (ou **Recusar** — o valor volta para o lojista). O lojista é avisado no Discord.
O painel de administração mostra quanto deveria existir na sua conta (saldo dos lojistas + suas taxas + saques pendentes).

## Aviso legal
Guardar dinheiro de terceiros numa conta própria e repassar depois é atividade de **instituição de pagamento**
(Lei 12.865/2013 e normas do Banco Central) e pode violar os termos de uso do Mercado Pago, que pode bloquear a conta e reter o saldo.
Converse com um contador/advogado antes de operar em escala. Uma alternativa mais segura é o **Mercado Pago Marketplace (split de pagamento)**:
cada lojista conecta a própria conta Mercado Pago e o dinheiro cai direto para ele, com a sua comissão (`marketplace_fee`) separada automaticamente.

## Estrutura
- `src/index.js` — inicia tudo · `src/config.js` — variáveis do `.env`
- `src/db.js` — banco e travas do livro-caixa · `src/wallet.js` — carteira e saques
- `src/orders.js` — pedidos, confirmação de pagamento, entrega, faturamento
- `src/mercadopago.js` — API do Mercado Pago e verificação do webhook
- `src/store.js` — contas, produtos, mensagem de vendas, chave Pix
- `src/api.js` — API HTTP e site · `src/bot.js` / `src/commands.js` — bot do Discord
- `src/filter.js` — filtro de conteúdo (também usado no navegador)

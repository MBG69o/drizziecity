# Nexo Solutions — Intermediador de Pagamentos

Site estático (HTML + CSS + JS puro, sem build). Abra `index.html` no navegador ou hospede em qualquer servidor estático (Netlify, Vercel, GitHub Pages, cPanel…).

## Páginas
- `index.html` — landing (hero com cartões 3D, métodos, taxas, simulador, checkout, FAQ)
- `login.html` — entrar / criar conta (botão "Entrar com a conta demonstração")
- `discord.html` — **painel real do Bot do Discord** (produtos, mensagem de vendas, faturamento, carteira, saques, administração). Precisa do servidor em `server/` — veja `server/README.md`
- `painel.html` — painel do lojista (demonstração): visão geral (meta do mês, horários de pico), transações, clientes, antecipação, saques, links de pagamento, API & webhooks, configurações

Atalho em todas as páginas: **Ctrl/⌘ + K** abre a paleta de comandos.

## Estrutura
- `css/style.css` — visual
- `js/config.js` — **taxas e prazos: edite aqui**
- `js/app.js` — simulador, checkout e animações
- `js/interactive.js` / `css/interactive.css` — cartões 3D e efeitos
- `js/login.js`, `js/painel.js`, `css/painel.css` — login e painel
- `js/assistente.js` — assistente virtual (respostas automáticas, sem servidor)
- `js/builder.js` — construtor de botão de pagamento
- `js/palette.js` — paleta de comandos
- `assets/logo.svg` — logo

## Bot do Discord + carteira (servidor real)
A pasta `server/` tem um servidor Node.js que:
- roda o **bot do Discord** (lojistas cadastram produtos e vendem; compradores pagam com Pix e recebem na DM);
- gera e confirma os pagamentos pela **API do Mercado Pago**;
- guarda o saldo de cada lojista num **livro-caixa** com proteção contra saque acima do vendido;
- serve o site e a API do painel `discord.html`.

Passo a passo completo em **`server/README.md`**.

## Taxas padrão
| Método | Taxa | Recebimento |
|---|---|---|
| Pix | 0,99% | D+0 |
| Débito | 1,89% | D+1 |
| Crédito à vista | 3,49% + R$ 0,39 | D+30 |
| Crédito parcelado | + 1,99% por parcela adicional | D+30 |
| Boleto | R$ 3,49 fixo | D+2 |
| Cripto | 1,5% | D+0 |

## Importante
O login e o painel são **demonstrativos**: a sessão fica só no navegador (a senha nunca é salva) e os dados do painel são fictícios. Para uso real é preciso um backend com autenticação e banco de dados.

O checkout também é **demonstrativo**: nada é enviado ou cobrado. Para processar pagamentos reais é preciso um backend
integrado a um adquirente/PSP (ex.: API Pix de um banco, gateway de cartão certificado PCI DSS, emissor de boletos
e um processador de cripto). Nunca colete dados de cartão diretamente no seu servidor sem certificação PCI —
use a tokenização do provedor.

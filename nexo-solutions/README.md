# Nexo Solutions — Intermediador de Pagamentos

Site estático (HTML + CSS + JS puro, sem build). Abra `index.html` no navegador ou hospede em qualquer servidor estático (Netlify, Vercel, GitHub Pages, cPanel…).

## Estrutura
- `index.html` — página completa (hero, métodos, taxas, simulador, checkout, FAQ)
- `css/style.css` — visual
- `js/config.js` — **taxas e prazos: edite aqui**
- `js/app.js` — simulador, checkout e animações
- `assets/logo.svg` — logo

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
O checkout é **demonstrativo**: nada é enviado ou cobrado. Para processar pagamentos reais é preciso um backend
integrado a um adquirente/PSP (ex.: API Pix de um banco, gateway de cartão certificado PCI DSS, emissor de boletos
e um processador de cripto). Nunca colete dados de cartão diretamente no seu servidor sem certificação PCI —
use a tokenização do provedor.

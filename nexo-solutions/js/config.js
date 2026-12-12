/*
 * Nexo Solutions — configuração de taxas
 * Edite os valores abaixo para ajustar as taxas exibidas no site,
 * no simulador e no checkout. Percentuais em %, valores fixos em R$.
 */
window.NEXO_CONFIG = {
  methods: {
    pix: {
      name: "Pix",
      short: "Pix",
      icon: "◆",
      color: "#F2F2F2",
      percent: 0.99,
      fixed: 0,
      settle: "D+0",
      settleText: "Na hora",
      desc: "Aprovação instantânea, 24/7, inclusive fins de semana e feriados.",
      obs: "QR Code dinâmico e copia e cola"
    },
    debito: {
      name: "Cartão de débito",
      short: "Débito",
      icon: "▭",
      color: "#CFCFCF",
      percent: 1.89,
      fixed: 0,
      settle: "D+1",
      settleText: "1 dia útil",
      desc: "Visa Débito, Maestro e Elo Débito com autenticação 3D Secure.",
      obs: "3DS obrigatório"
    },
    credito: {
      name: "Cartão de crédito",
      short: "Crédito",
      icon: "▬",
      color: "#ABABAB",
      percent: 3.49,
      fixed: 0.39,
      settle: "D+30",
      settleText: "30 dias (antecipável)",
      desc: "À vista ou parcelado em até 12x nas principais bandeiras.",
      obs: "Visa, Master, Elo, Amex, Hiper"
    },
    boleto: {
      name: "Boleto bancário",
      short: "Boleto",
      icon: "▥",
      color: "#878787",
      percent: 0,
      fixed: 3.49,
      settle: "D+2",
      settleText: "2 dias úteis após compensação",
      desc: "Tarifa fixa por boleto pago. Boletos não pagos não são cobrados.",
      obs: "Cobrado só se pago"
    },
    cripto: {
      name: "Criptomoedas",
      short: "Cripto",
      icon: "₿",
      color: "#646464",
      percent: 1.5,
      fixed: 0,
      settle: "D+0",
      settleText: "Após confirmações na rede",
      desc: "BTC, ETH, USDT e SOL com conversão automática para reais.",
      obs: "Cotação travada por 10 min"
    }
  },

  // Acréscimo por parcela adicional no crédito (2x a 12x), em %
  installmentPerMonth: 1.99,
  maxInstallments: 12,
  // Antecipação de recebíveis do crédito, % ao mês
  anticipationPerMonth: 1.79,

  // Cotações demonstrativas (R$) para o checkout cripto
  crypto: [
    { id: "BTC",  name: "Bitcoin",  net: "Bitcoin",        price: 520000, dec: 8, addr: "bc1qnexo7x0demo4w2k9m3p8l6s5v7h2j9q0r4t8y" },
    { id: "ETH",  name: "Ethereum", net: "Ethereum (ERC-20)", price: 19500, dec: 6, addr: "0xNexoDemo4b1F9c2E7a3D8e6B0c5A9f1E2d3C4b5A6" },
    { id: "USDT", name: "Tether",   net: "Tron (TRC-20)",  price: 5.45,   dec: 2, addr: "TNexoDemoQ8w7E6r5T4y3U2i1O0pLkJhGfDsA" },
    { id: "SOL",  name: "Solana",   net: "Solana",         price: 1150,   dec: 4, addr: "NexoDemo9xK3vPq7Lm2Ws8Zt5Rb4Yc6Hn1Jd0Fg" }
  ]
};

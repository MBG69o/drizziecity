// Catálogo: motos (marcas fictícias, números baseados em motos reais da categoria),
// peças/modificações e equipamentos do motoboy. Preços em R$.

export const BIKES = {
  mosquito110: {
    name: 'Mosquito 110i', cls: 'Cub 110cc semiautomática', price: 0, desc: 'A popular dos motoboys: sem embreagem (câmbio rotativo de 4 marchas), injeção eletrônica, faz mais de 50 km/l. Usada, com 31 mil km.',
    cc: 109, hp: 8.4, mass: 89, tank: 4.2, kmpl: 52, wheelbase: 1.23, cgRear: 0.52, cgHeight: 0.55, wheelRadius: 0.27, wheelRadiusF: 0.28, wheelRadiusR: 0.26,
    peakTorque: 8.9, peakTorqueRpm: 6000, redline: 8500, gears: [3.18, 1.7, 1.19, 0.92], finalDrive: 10.4, shiftTime: 0.3,
    drivetrainEff: 0.9, cdA: 0.5, brakeFront: 1300, brakeRear: 950, maxLean: 40, tyreGrip: { road: 0.9, dirt: 0.9 },
    suspK: 190, suspC: 16, agility: 1.08, abs: false, style: 'cub', storage: 0, sound: { cyl: 1, tone: 1.05 },
  },
  fenix125: {
    name: 'Fênix 125 Start', cls: 'Street 125cc', price: 7900, desc: 'A guerreira dos motoboys: econômica, simples e fácil de consertar. 5 marchas e tanque de 14 litros.',
    cc: 125, hp: 11.6, mass: 118, tank: 14.2, kmpl: 42, wheelbase: 1.30, cgRear: 0.52, cgHeight: 0.62, wheelRadius: 0.30,
    peakTorque: 10.8, peakTorqueRpm: 6000, redline: 8500, gears: [2.71, 1.79, 1.33, 1.09, 0.90], finalDrive: 10.3, shiftTime: 0.28,
    drivetrainEff: 0.9, cdA: 0.52, brakeFront: 1900, brakeRear: 900, maxLean: 44, tyreGrip: { road: 0.95, dirt: 0.95 },
    suspK: 220, suspC: 18, agility: 1.0, abs: false, style: 'street', storage: 0, sound: { cyl: 1, tone: 0.9 },
  },
  fenix160: {
    name: 'Fênix 160 Titã', cls: 'Street 160cc', price: 9900, desc: 'Mais força para subir as ladeiras e carregar peso. Painel digital e freio a disco.',
    cc: 162, hp: 15.1, mass: 128, tank: 14, kmpl: 40, wheelbase: 1.32, cgRear: 0.52, cgHeight: 0.63, wheelRadius: 0.30,
    peakTorque: 14.0, peakTorqueRpm: 6500, redline: 9000, gears: [2.75, 1.82, 1.36, 1.11, 0.92], finalDrive: 9.6, shiftTime: 0.25,
    drivetrainEff: 0.9, cdA: 0.53, brakeFront: 2500, brakeRear: 1000, maxLean: 45, tyreGrip: { road: 1.0, dirt: 0.95 },
    suspK: 230, suspC: 18, agility: 1.0, abs: false, style: 'street', storage: 0, sound: { cyl: 1, tone: 1.0 },
  },
  urbana150: {
    name: 'Urbana 150 Scooter', cls: 'Scooter CVT', price: 11500, desc: 'Automática (CVT), compartimento sob o banco: leva 1 pedido extra. Ótima na cidade, sofre na terra.',
    cc: 149, hp: 13.2, mass: 126, tank: 7.2, kmpl: 38, wheelbase: 1.30, cgRear: 0.56, cgHeight: 0.55, wheelRadius: 0.26,
    peakTorque: 13.6, peakTorqueRpm: 6000, redline: 8500, gears: [1], finalDrive: 9.2, cvt: [2.6, 0.82], cvtSpeed: 26, shiftTime: 0,
    drivetrainEff: 0.84, cdA: 0.5, brakeFront: 2300, brakeRear: 1300, maxLean: 40, tyreGrip: { road: 1.0, dirt: 0.75 },
    suspK: 250, suspC: 22, agility: 1.12, abs: false, style: 'scooter', storage: 1, sound: { cyl: 1, tone: 1.2 },
  },
  serra160: {
    name: 'Serra 160 Trail', cls: 'Trail 160cc', price: 13900, desc: 'Suspensão de curso longo e pneus de uso misto. A rainha das estradas de terra dos sítios.',
    cc: 162, hp: 14.7, mass: 132, tank: 12, kmpl: 37, wheelbase: 1.36, cgRear: 0.5, cgHeight: 0.72, wheelRadius: 0.33,
    peakTorque: 14.6, peakTorqueRpm: 5500, redline: 9000, gears: [2.9, 1.9, 1.4, 1.12, 0.93], finalDrive: 9.3, shiftTime: 0.25,
    drivetrainEff: 0.9, cdA: 0.58, brakeFront: 2400, brakeRear: 1100, maxLean: 44, tyreGrip: { road: 0.92, dirt: 1.25 },
    suspK: 170, suspC: 14, agility: 0.97, abs: false, style: 'trail', storage: 0, sound: { cyl: 1, tone: 0.95 },
  },
  faisca250: {
    name: 'Faísca 250 Twister', cls: 'Naked 250cc', price: 17900, desc: '6 marchas, 22 cv e ótima estabilidade na BR-316. Freios a disco nas duas rodas.',
    cc: 249, hp: 22.4, mass: 150, tank: 16.5, kmpl: 30, wheelbase: 1.36, cgRear: 0.5, cgHeight: 0.6, wheelRadius: 0.31,
    peakTorque: 22.0, peakTorqueRpm: 7500, redline: 10500, gears: [3.08, 1.94, 1.46, 1.21, 1.04, 0.92], finalDrive: 8.6, shiftTime: 0.2,
    drivetrainEff: 0.91, cdA: 0.5, brakeFront: 3200, brakeRear: 1500, maxLean: 48, tyreGrip: { road: 1.08, dirt: 0.85 },
    suspK: 260, suspC: 20, agility: 1.05, abs: false, style: 'naked', storage: 0, sound: { cyl: 1, tone: 0.8 },
  },
  cangaco300: {
    name: 'Cangaço 300 Adventure', cls: 'Adventure 300cc', price: 24900, desc: 'Big trail para o sertão: encara buraco, areia e lama. ABS de fábrica.',
    cc: 293, hp: 25.6, mass: 162, tank: 17, kmpl: 27, wheelbase: 1.42, cgRear: 0.5, cgHeight: 0.74, wheelRadius: 0.34,
    peakTorque: 27.0, peakTorqueRpm: 6500, redline: 9500, gears: [3.0, 1.9, 1.42, 1.17, 1.0, 0.89], finalDrive: 8.2, shiftTime: 0.2,
    drivetrainEff: 0.91, cdA: 0.62, brakeFront: 3300, brakeRear: 1600, maxLean: 46, tyreGrip: { road: 1.0, dirt: 1.3 },
    suspK: 180, suspC: 15, agility: 0.95, abs: true, style: 'adventure', storage: 1, sound: { cyl: 1, tone: 0.7 },
  },
  vento500: {
    name: 'Vento 500 Naked', cls: 'Naked 500cc bicilíndrica', price: 38900, desc: 'Bicilíndrica de 47 cv. Empina fácil — cuidado com o acelerador. ABS de série.',
    cc: 471, hp: 47.6, mass: 192, tank: 17.1, kmpl: 22, wheelbase: 1.41, cgRear: 0.5, cgHeight: 0.62, wheelRadius: 0.32,
    peakTorque: 43, peakTorqueRpm: 6500, redline: 9500, gears: [2.75, 1.94, 1.5, 1.23, 1.06, 0.95], finalDrive: 6.4, shiftTime: 0.15,
    drivetrainEff: 0.92, cdA: 0.52, brakeFront: 4200, brakeRear: 1800, maxLean: 50, tyreGrip: { road: 1.15, dirt: 0.82 },
    suspK: 280, suspC: 22, agility: 1.05, abs: true, style: 'naked', storage: 0, sound: { cyl: 2, tone: 0.75 },
  },
};

export const PAINTS = [
  { id: 'vermelho', name: 'Vermelho Perolizado', hex: '#b3151b' }, { id: 'preto', name: 'Preto Brilhante', hex: '#101114' },
  { id: 'branco', name: 'Branco Perolizado', hex: '#e8e8e6' }, { id: 'azul', name: 'Azul Metálico', hex: '#1d4fa0' },
  { id: 'prata', name: 'Prata Metálico', hex: '#9aa0a6' }, { id: 'amarelo', name: 'Amarelo Ouro', hex: '#e0a800' },
  { id: 'verde', name: 'Verde Militar Fosco', hex: '#4b5a3a', matte: true }, { id: 'laranja', name: 'Laranja Sertão', hex: '#e2621b' },
  { id: 'roxo', name: 'Roxo Candy', hex: '#5b2a86' }, { id: 'grafite', name: 'Grafite Fosco', hex: '#3a3d42', matte: true },
];

// modificações da moto (por moto). efeitos aplicados em applyMods()
export const MODS = {
  escape: {
    name: 'Escapamento', items: [
      { id: 'orig', name: 'Original', price: 0, desc: 'Silencioso, dentro da lei.' },
      { id: 'esport', name: 'Ponteira esportiva', price: 450, desc: '+4% de potência, ronco mais grave.', power: 0.04, loud: 1 },
      { id: 'race', name: 'Escape full (direto)', price: 950, desc: '+8% de potência, muito alto. Pode dar multa na blitz (ruído).', power: 0.08, loud: 2 },
    ],
  },
  filtro: {
    name: 'Filtro de ar', items: [
      { id: 'orig', name: 'Original', price: 0 },
      { id: 'esport', name: 'Filtro esportivo lavável', price: 180, desc: '+3% de potência.', power: 0.03 },
    ],
  },
  motor: {
    name: 'Motor', items: [
      { id: 'orig', name: 'Original', price: 0 },
      { id: 'remap', name: 'Remapeamento da injeção', price: 400, desc: '+5% de potência, resposta mais rápida.', power: 0.05 },
      { id: 'comando', name: 'Comando de válvulas bravo', price: 750, desc: '+9% de potência, giro +400 rpm, consumo +6%.', power: 0.09, rpm: 400, econ: -0.06 },
      { id: 'kit', name: 'Kit cilindro maior (+30cc)', price: 1900, desc: '+22% de potência e torque, consumo +12%, desgaste maior.', power: 0.22, econ: -0.12 },
    ],
  },
  relacao: {
    name: 'Kit relação', items: [
      { id: 'orig', name: 'Padrão', price: 0 },
      { id: 'curta', name: 'Relação curta (coroa +3 dentes)', price: 260, desc: '+10% de arrancada, -9% de velocidade final.', final: 0.1 },
      { id: 'longa', name: 'Relação longa (coroa -2 dentes)', price: 260, desc: '-7% de arrancada, +7% de velocidade final e economia.', final: -0.07, econ: 0.04 },
    ],
  },
  pneus: {
    name: 'Pneus', items: [
      { id: 'orig', name: 'Originais (meia-vida)', price: 0 },
      { id: 'urb', name: 'Urbano premium', price: 520, desc: 'Muito grip no asfalto e calçamento, ótimo na chuva.', road: 1.14, dirt: 0.92, wet: 0.08 },
      { id: 'misto', name: 'Misto 50/50', price: 480, desc: 'Equilíbrio entre asfalto e terra.', road: 1.02, dirt: 1.14 },
      { id: 'cross', name: 'Cross (cravo)', price: 610, desc: 'Agarra na terra e na lama, escorrega no asfalto.', road: 0.86, dirt: 1.38 },
    ],
  },
  freios: {
    name: 'Freios', items: [
      { id: 'orig', name: 'Originais', price: 0 },
      { id: 'pastilha', name: 'Pastilhas sinterizadas', price: 220, desc: '+15% de força de frenagem.', brake: 0.15 },
      { id: 'disco', name: 'Disco maior + flexível aeroquip', price: 690, desc: '+28% de frenagem, mais controle.', brake: 0.28 },
      { id: 'abs', name: 'ABS (2 canais)', price: 2400, desc: 'Impede o travamento das rodas. Salva vidas na chuva.', brake: 0.2, abs: true },
    ],
  },
  suspensao: {
    name: 'Suspensão', items: [
      { id: 'orig', name: 'Original', price: 0 },
      { id: 'molas', name: 'Molas progressivas', price: 550, desc: 'Mais estabilidade e agilidade nas curvas.', agility: 0.07, susp: 0.15 },
      { id: 'gas', name: 'Amortecedores a gás reguláveis', price: 1150, desc: 'Absorve buracos, mais grip em piso ruim.', agility: 0.1, susp: 0.3, grip: 0.04 },
    ],
  },
  farol: {
    name: 'Iluminação', items: [
      { id: 'orig', name: 'Farol halógeno', price: 0 },
      { id: 'led', name: 'Farol LED 6000K', price: 320, desc: 'Ilumina o dobro da distância à noite.', light: 2 },
      { id: 'milha', name: 'LED + faróis de milha', price: 690, desc: 'Visão máxima nas estradas de terra escuras.', light: 3 },
    ],
  },
  protecao: {
    name: 'Proteção', items: [
      { id: 'orig', name: 'Nenhuma', price: 0 },
      { id: 'protetor', name: 'Protetor de motor (mata-cachorro)', price: 280, desc: '-40% de dano na moto em tombos.', armor: 0.4 },
      { id: 'sliders', name: 'Protetor + sliders + protetor de mão', price: 560, desc: '-60% de dano na moto em tombos.', armor: 0.6 },
    ],
  },
  visual: {
    name: 'Acessórios visuais', items: [
      { id: 'orig', name: 'Originais', price: 0 },
      { id: 'retro', name: 'Retrovisores + manoplas esportivas', price: 150 },
      { id: 'tank', name: 'Adesivos de tanque + ponteira cromada', price: 210 },
    ],
  },
};

// equipamentos do piloto
export const GEAR = {
  capacete: {
    name: 'Capacete', items: [
      { id: 'nenhum', name: 'Sem capacete', price: 0, prot: 0, desc: 'Ilegal (multa de R$ 293,47 e 7 pontos) e muito perigoso.' },
      { id: 'aberto', name: 'Capacete aberto básico', price: 89, prot: 0.25, model: 'open', desc: 'Protege pouco o rosto. Cheira a suor.' },
      { id: 'fechado', name: 'Capacete fechado (Inmetro)', price: 199, prot: 0.5, model: 'full' },
      { id: 'esportivo', name: 'Capacete fechado esportivo', price: 469, prot: 0.66, model: 'sport', desc: 'Viseira anti-embaçante, ventilação.' },
      { id: 'articulado', name: 'Capacete articulado (escamoteável)', price: 799, prot: 0.6, model: 'modular', desc: 'Conforto para o dia inteiro. Clientes gostam (+gorjeta).', tip: 0.03 },
      { id: 'carbono', name: 'Capacete de fibra de carbono', price: 2190, prot: 0.85, model: 'sport', desc: 'Leve e o mais seguro da loja.' },
    ],
  },
  corCapacete: {
    name: 'Cor do capacete', cosmetic: true, items: [
      { id: 'preto', name: 'Preto', price: 0, hex: '#111' }, { id: 'branco', name: 'Branco', price: 60, hex: '#eee' },
      { id: 'vermelho', name: 'Vermelho', price: 60, hex: '#c0161c' }, { id: 'azul', name: 'Azul', price: 60, hex: '#1b4fb5' },
      { id: 'amarelo', name: 'Amarelo', price: 60, hex: '#f0c010' }, { id: 'rosa', name: 'Rosa', price: 60, hex: '#e05a9a' },
      { id: 'verde', name: 'Verde limão', price: 60, hex: '#7ccc1a' },
    ],
  },
  viseira: {
    name: 'Viseira', items: [
      { id: 'cristal', name: 'Cristal', price: 0 },
      { id: 'fume', name: 'Fumê', price: 85, desc: 'Melhor sob o sol forte; ruim à noite.' },
      { id: 'espelhada', name: 'Espelhada iridium', price: 160, desc: 'Estilo. Ruim à noite.' },
    ],
  },
  jaqueta: {
    name: 'Jaqueta / camisa', items: [
      { id: 'camiseta', name: 'Camiseta', price: 0, prot: 0, hex: '#e6e0d0' },
      { id: 'jeans', name: 'Jaqueta jeans', price: 120, prot: 0.1, hex: '#3b5a85' },
      { id: 'cordura', name: 'Jaqueta de cordura c/ proteções', price: 390, prot: 0.35, hex: '#2a2c30' },
      { id: 'couro', name: 'Jaqueta de couro c/ proteções', price: 890, prot: 0.5, hex: '#3a2318' },
      { id: 'airbag', name: 'Colete airbag + jaqueta', price: 2900, prot: 0.8, hex: '#d7a51a' },
    ],
  },
  calca: {
    name: 'Calça', items: [
      { id: 'jeans', name: 'Calça jeans', price: 0, prot: 0.05, hex: '#2c3d5b' },
      { id: 'cordura', name: 'Calça de cordura c/ joelheiras', price: 350, prot: 0.3, hex: '#26282c' },
      { id: 'couro', name: 'Calça de couro', price: 690, prot: 0.45, hex: '#1a1412' },
    ],
  },
  luvas: {
    name: 'Luvas', items: [
      { id: 'nenhuma', name: 'Sem luvas', price: 0, prot: 0 },
      { id: 'basica', name: 'Luva de tecido', price: 49, prot: 0.05 },
      { id: 'couro', name: 'Luva de couro c/ protetor', price: 189, prot: 0.12 },
    ],
  },
  botas: {
    name: 'Calçado', items: [
      { id: 'chinelo', name: 'Chinelo (!)', price: 0, prot: -0.05 },
      { id: 'tenis', name: 'Tênis', price: 99, prot: 0.02 },
      { id: 'bota', name: 'Bota de cano alto', price: 279, prot: 0.1 },
    ],
  },
  capa: {
    name: 'Capa de chuva', items: [
      { id: 'nenhuma', name: 'Nenhuma', price: 0, rain: 0 },
      { id: 'pvc', name: 'Capa de PVC amarela', price: 45, rain: 0.6, drag: 0.08, hex: '#f2c812', desc: 'Barata. Esquenta e infla com o vento.' },
      { id: 'nylon', name: 'Conjunto de nylon (jaqueta + calça)', price: 129, rain: 0.82, drag: 0.04, hex: '#1c1d22' },
      { id: 'premium', name: 'Conjunto impermeável premium + polainas', price: 389, rain: 0.97, drag: 0.02, hex: '#22344f', desc: 'Chega seco em qualquer temporal.' },
    ],
  },
  bag: {
    name: 'Bag / baú', items: [
      { id: 'mochila', name: 'Mochila térmica', price: 0, cap: 1, ins: 0.4, shock: 0.3, desc: 'Leva 1 pedido.' },
      { id: 'bag45', name: 'Bag térmica 45 L', price: 159, cap: 2, ins: 0.6, shock: 0.45 },
      { id: 'bau', name: 'Baú rígido 45 L', price: 349, cap: 3, ins: 0.55, shock: 0.75, desc: 'Protege muito contra impacto e chuva.' },
      { id: 'bauterm', name: 'Baú térmico profissional 80 L', price: 699, cap: 4, ins: 0.9, shock: 0.8 },
    ],
  },
  celular: {
    name: 'Celular', items: [
      { id: 'basico', name: 'Celular básico + suporte', price: 0, offers: 3 },
      { id: 'bom', name: 'Smartphone intermediário', price: 1290, offers: 5, desc: 'Recebe mais ofertas de pedidos (5).' },
      { id: 'top', name: 'Smartphone top + carregador USB', price: 3490, offers: 7, desc: 'Mais ofertas (7) e pedidos premium.', premium: true },
    ],
  },
  colete: {
    name: 'Colete refletivo', items: [
      { id: 'nenhum', name: 'Nenhum', price: 0 },
      { id: 'refletivo', name: 'Colete refletivo', price: 39, desc: 'Carros te veem à noite: menos fechadas no trânsito.', visibility: 1 },
    ],
  },
};

export const FUEL_PRICE = 6.39; // R$/litro gasolina comum

export const FOODS = [
  { name: 'Pizza grande', icon: '🍕', hot: true, fragile: 0.6 }, { name: 'X-tudo', icon: '🍔', hot: true, fragile: 0.4 },
  { name: 'Marmita (PF)', icon: '🍱', hot: true, fragile: 0.5 }, { name: 'Açaí 500 ml', icon: '🍧', hot: false, cold: true, fragile: 0.5 },
  { name: 'Cuscuz recheado', icon: '🥘', hot: true, fragile: 0.3 }, { name: 'Espetinho + baião', icon: '🍢', hot: true, fragile: 0.3 },
  { name: 'Refrigerante 2 L', icon: '🥤', cold: true, fragile: 0.15 }, { name: 'Pastel + caldo de cana', icon: '🥟', hot: true, fragile: 0.45 },
  { name: 'Galinha caipira', icon: '🍗', hot: true, fragile: 0.35 }, { name: 'Bolo de aniversário', icon: '🎂', fragile: 1.0 },
  { name: 'Remédios da farmácia', icon: '💊', fragile: 0.05 }, { name: 'Botijão de gás', icon: '🛢️', fragile: 0.0, heavy: 13 },
];

// restaurantes fictícios (nomes inventados)
export const RESTAURANTS = [
  { name: 'Pizzaria Sertão Forno a Lenha', foods: [0, 6], open: [17, 24] },
  { name: 'Lanchonete do Galego', foods: [1, 6, 7], open: [9, 24] },
  { name: 'Restaurante Sabor Nordestino', foods: [2, 8], open: [10, 16] },
  { name: 'Açaí da Praça', foods: [3, 6], open: [12, 23] },
  { name: 'Cuscuzeria da Vó Neném', foods: [4, 6], open: [5, 11] },
  { name: 'Espetinho do Cumpadi', foods: [5, 6], open: [17, 24] },
  { name: 'Hamburgueria Mandacaru', foods: [1, 6], open: [18, 24] },
  { name: 'Pastelaria e Caldo de Cana Canapi', foods: [7], open: [8, 20] },
  { name: 'Galeto Assado do Zé', foods: [8, 2], open: [10, 15] },
  { name: 'Doceria Encanto', foods: [9], open: [9, 19] },
  { name: 'Farmácia Popular do Sertão', foods: [10], open: [7, 22] },
  { name: 'Depósito de Gás Chama Azul', foods: [11], open: [7, 18] },
];

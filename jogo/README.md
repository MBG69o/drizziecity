# Canapi: Sertão Aberto

Jogo 3D de mundo aberto no navegador, passado no município de Canapi (AL) em escala 1:1.

**Para jogar:** abra `index.html` com dois cliques, ou sirva esta pasta em qualquer servidor estático. Não precisa instalar nada.

## Controles

| Tecla | Ação |
|---|---|
| W A S D | andar e dirigir |
| Mouse | câmera; clique ataca, botão direito mira |
| Shift / Espaço | correr / pular (freio de mão no carro) |
| F | entrar, sair ou montar; no avião em voo, salta de paraquedas |
| E | falar, comprar, interagir |
| Q ou roda | trocar arma |
| R / H | rádio / buzina |
| T ou Tab | celular (mototáxi, missões, segredos, salvar, opções) |
| M | mapa; clique marca o destino |
| V | distância da câmera |

No celular aparecem botões de toque.

## O que tem

- 12 missões principais, 14 secundárias e 3 bicos (mototáxi, carro-pipa, ambulância).
- 17 eventos aleatórios: queda de avião, meteoro, boiada, apagão, assalto, incêndio, disco voador e outros.
- 14 segredos, 20 cordéis colecionáveis e códigos digitados durante o jogo.
- 20 tipos de veículo e montaria, trânsito, pedestres, animais, polícia, lojas, dia e noite, chuva e poeira.

## O que é real e o que é inventado

Ruas, contornos das construções, povoados, açudes e relevo vêm de dados abertos. Só têm nome os
lugares que esses dados nomeiam. As fachadas são aproximadas, a posição do bairro Mutirão é estimada
e algumas capelas foram postas por convenção. O Sítio da Vó Zefinha, a Fazenda Boca da Noite, a Pista
de Pouso, o Galpão da Água Boa e o Parque de Vaquejada foram criados para a história. Todos os
personagens, crimes e empresas da trama são fictícios.

## Arquivos

- `js/nucleo.js` utilitários, texturas, entrada e som · `mundo.js` mapa e clima · `personagens.js` ·
  `veiculos.js` · `jogo.js` regras, IA e polícia · `missoes.js` · `eventos.js` eventos, segredos e lojas ·
  `interface.js` · `principal.js`
- `data/mapa.js`: gerado por `ferramentas/`. Para refazer: `python3 baixar_dados.py <tema>` para cada tema,
  os blocos de relevo (zoom 12, formato terrarium) em `osm/dem/{x}_{y}.png`, e depois
  `python3 gerar_mapa.py <pasta com osm/> mapa.js`.

## Créditos

- Ruas, construções e lugares: Overture Maps Foundation e © colaboradores do OpenStreetMap, licença ODbL.
- Relevo: Terrain Tiles (Mapzen/AWS Open Data).
- Motor 3D: three.js r159, licença MIT (`vendor/three-LICENSE.txt`).

# Canapi: Mundo Aberto

Jogo 3D de mundo aberto no navegador, passado no município de Canapi (AL) em escala 1:1.

**Para jogar:** abra `index.html` com dois cliques, ou sirva esta pasta em qualquer servidor estático. Não precisa instalar nada.

## Controles

| Tecla | Ação |
|---|---|
| W A S D | andar e dirigir |
| Mouse | câmera; clique ataca, botão direito mira |
| Shift / Espaço | correr / pular (freio de mão no carro) |
| F | entrar, sair ou montar; no avião em voo, salta de paraquedas |
| E | falar, comprar, interagir, pegar ou largar um objeto (com ele na mão, atacar arremessa) |
| Q ou roda | trocar arma |
| R / H | rádio / buzina |
| Z / X / C | seta para a esquerda / para a direita / pisca-alerta |
| T ou Tab | celular (mototáxi, missões, segredos, salvar, opções) |
| I / J | mochila / diário de pedidos |
| M | mapa; clique marca o destino |
| V | distância da câmera |

No celular os botões são só ícones e mudam com a situação (a pé, armado, dirigindo, montado, voando, conversando). Empurrar a
alavanca até o fim corre; arrastar o dedo no botão de atacar vira a câmera; tocar no minimapa abre o mapa. O jogo fica sempre na horizontal: com o aparelho em pé, a imagem gira sozinha.

### Jeitos de dirigir

Em **Opções → Direção**, com a escolha guardada no aparelho:

- **Computador**: teclado, ou mouse como volante (mover vira, clique acelera, botão direito freia, G atira).
- **Controle**: funciona ao conectar. RT acelera, LT freia, A freio de mão ou pulo, Y entra e sai, X interage, B buzina ou
  corre, direcional ◄ ► liga as setas e ▼ o pisca-alerta, RB atira, Start abre o menu, que também anda pelo controle.
- **Volante, pedais ou joystick**: um assistente pede para mexer cada eixo e botão e guarda o mapa daquele aparelho.
- **Celular**: analógico, setas, flick (deslizar), volante na tela ou inclinar o aparelho.
- Sensibilidade da direção e setas automáticas pela rota do mapa (vêm desligadas: as setas só ligam quando você toca nelas).

## Hora e clima reais

O relógio segue a hora de Canapi (UTC−3) e o céu segue o tempo que está fazendo lá: chuva, nuvens, neblina, vento, trovoada e
temperatura, consultados a cada 12 minutos no [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). A consulta leva só a posição
da cidade, nada do jogador. Sem internet, o jogo estima o tempo pelo mês e pela hora e avisa em **Opções → Clima**. Missões
e o hotel podem adiantar a hora por um tempo. As duas coisas podem ser desligadas em **Opções**.

## Trânsito

`js/transito.js`: cada carro traça uns 90 m de caminho pela faixa da direita, com a curva de cada cruzamento já desenhada, e o
eixo de trás segue o da frente. Respeita mão única, gira no anti-horário nas rotatórias, dá a vez a quem está dentro dela, a
quem vem na via principal e a quem vem da direita, sinaliza antes de virar e só faz retorno em rua sem saída. O sentido das
ruas fica em `data/sentidos.js`, gerado por `ferramentas/sentidos.py`; a rota do mapa também o respeita.
O movimento muda com a hora e o dia da semana (`js/fluxo.js`), uma estimativa.

**Trânsito ao vivo (opcional).** Em **Opções → Trânsito**, com uma chave da TomTom criada pelo jogador, o jogo consulta a cada
15 minutos a velocidade medida em até 24 pontos (BR-316, centro e povoados) e ajusta a velocidade e a quantidade de carros, com
as cores no mapa. A chave fica só no aparelho; a consulta leva a chave e a posição fixa do ponto, não a do jogador. Vias sem
medição, sem chave ou sem internet ficam no movimento típico.

## Satélite e alturas

O chão usa a foto do Copernicus Sentinel-2 de dezembro de 2026 (mediana das passagens de 15, 17 e 25), com 10 m por ponto na
origem e 20 m no jogo, já sem os telhados; ela também aparece nos mapas. Da mesma imagem vêm a mata, os açudes e a cor provável
de cada telhado. A altura das casas e as construções sem contorno vêm do Google Open Buildings 2.5D (2023). Nessa resolução não
dá para ver fachadas, portas nem cores de parede: isso continua aproximado.

## Serras e vegetação

- As serras seguem o relevo real (AWS Terrain Tiles). `ferramentas/serras.py` devolve aos morros a altura que o alisamento
  tirava, sem mexer no chão perto de rua, casa, açude ou lugar, e ajusta os cumes com altitude medida no OpenStreetMap.
- `js/serras.js` desenha o mapa inteiro e mais 26 km em volta (Mata Grande, Água Branca, Inhapi e vizinhos): com tempo
  limpo as serras aparecem no horizonte; chuva, poeira e neblina escondem.
- São 23 serras e serrotes com nome (18 na área jogável) no mapa (▲). Dentro da área jogável, chegar ao alto mostra o nome e a altitude. Os nomes
  vêm do OpenStreetMap e do cadastro de endereços; a altitude é a do modelo de relevo, aproximada. As de fora só se veem.
- As margens das estradas têm capim, moitas, cactos, algarobas, juazeiros e umbuzeiros, sem invadir a pista. As plantas são
  geradas no lugar: não é um levantamento planta por planta.

## Qualidade gráfica

Em **Opções**:

- **Qualidade gráfica**: Leve, HD+ e Full HD. No computador são 720, 900 e 1080 linhas; no celular, 540, 720 e 1080.
  O computador começa em HD+. No celular, a primeira abertura desenha alguns quadros em HD+ e mede a placa de vídeo: só fica
  em Leve, sem os efeitos pesados, o aparelho que não aguenta nem com economia.
- **Limite de quadros**: 30, 60, 90 ou 120 por segundo. 120 só aparece em tela de 120 Hz ou mais.
- **Resolução automática**: quando o aparelho não acompanha, a imagem perde um pouco de nitidez em vez de travar. Se ainda
  não bastar, o jogo baixa a qualidade sozinho e avisa. Ele guarda a nitidez que o aparelho aguentou e já começa nela na
  próxima vez; abaixo do máximo, a imagem é ampliada com um filtro que mantém os contornos. Se foi você quem escolheu a
  qualidade, ela só cai abaixo de 22 fps.
- **Economia automática** (`js/economia.js`): antes de baixar a qualidade ou pausar um efeito, o jogo barateia o que quase não
  se nota, em três degraus: modelos simples mais perto, menos leituras de textura, sombra e luz volumétrica em mapas menores,
  gente e carros distantes calculados em quadros alternados e ruas com menos movimento. O degrau fica guardado no aparelho e
  volta atrás quando sobra folga.
- **Mostrar fps**.
- **Efeitos visuais**: liga e desliga, um a um, o capim procedural, os reflexos planares, a luz volumétrica e o brilho, e
  escolhe o estilo de cor. Reflexos e luz volumétrica só existem de HD+ para cima e pausam sozinhos quando o fps cai.

Desde a 2.0 o acabamento inclui céu HDR com nuvens volumétricas, água com refração e cáustica, sombras de borda macia, oclusão de
ambiente, profundidade de campo nas conversas, desfoque de movimento, partículas iluminadas, lâmpadas nas fachadas e grão de filme.
Cada um tem a sua chave em **Efeitos visuais**; no modo Leve quase todos ficam desligados.

Desde a 2.1 há letreiros luminosos (LED com hora e temperatura, néon, cruz de farmácia, poste de barbeiro e varal de lâmpadas,
com textos genéricos), pedras de granito esculpidas por ruído (`js/rochas.js`), remendos e trincas no asfalto, chuva escorrida
e reboco caído nas paredes, e menus cujos itens entram conforme a rolagem.

Os reflexos aparecem nos açudes e no chão molhado. Capim e pedras são criados na própria placa de vídeo, em volta da câmera.

O mundo é montado em blocos de 240 m só para onde a câmera olha. O bloco fora da vista some na hora; o que passa 15 segundos
para trás é apagado da memória e refeito quando o jogador se vira. Os vizinhos imediatos ficam guardados, só escondidos.

O que não aparece também não é desenhado (`js/visao.js`):

- **Frustum culling**: cada pedaço de 80 m de casas é testado contra o campo de visão da câmera.
- **Occlusion culling**: as paredes das casas próximas formam um horizonte, e o que fica todo atrás dele (casas, placas,
  carros e pessoas) não é desenhado.
- **LOD**: casa completa, casa sem miudezas e caixa colorida, conforme a distância; carros, pessoas e plantas também têm
  versões simples para longe. As distâncias crescem com a qualidade gráfica.
- **Sombras leves**: gente e carros entram no mapa de sombra com o modelo simples, e a relva só é montada onde a câmera vê.

## Movimento

- O relógio do jogo acompanha o tempo real até 10 fps, sem câmera lenta, e os quadros saem sempre com o mesmo intervalo.
- Todo mundo à vista usa o mesmo sistema de passada, com o pé preso ao chão. De longe, os ossos são refeitos em quadros
  alternados. Quem conversa faz um gesto de cada vez, e os bichos dão passos do tamanho da própria perna.
- A câmera desliza ao entrar e sair de veículos, ao mirar e quando uma parede sai de trás do jogador.

## Física

- **Corpos rígidos** (`js/corpos.js`): cadeiras, lixeiras, botijões, bicicletas, bancos, vasos, caixotes, cones e bolas têm
  massa, giro, atrito e quique. Carro, pessoa, tiro e explosão movem tudo; vaso e pote quebram, botijão estoura com fogo ou
  tiro. O que para de se mexer dorme e não custa nada. O cálculo roda a 120 passos por segundo.
- **Colisão contínua**: se um corpo anda mais que o próprio tamanho num passo, um raio acha a hora exata da batida. Dois
  veículos em alta são testados ao longo de todo o trecho andado no quadro.
- **Veículos**: cada roda mede o chão com a sua mola e o seu amortecedor; roda aliviada perde aderência. A lataria amassa onde bateu e
  volta ao normal na oficina ou com o kit de reparo.
- **Raios** (`Raio`): o mesmo raio serve a tiro, câmera, visão das pessoas e da polícia, e à escolha do objeto à frente.

## Pessoas, mochila e pedidos

- **Máquina de estados** (`js/maquina.js`): cada comportamento tem entrada, ação e saída, e as passagens ficam numa tabela.
  Além de andar, fugir e brigar, as pessoas conversam ao se cruzar, sentam nas cadeiras da calçada, correm para o beiral
  quando chove e param para olhar batida. A polícia precisa enxergar: dá para se esconder atrás das casas.
- **Mochila** (`js/mochila.js`): até 20 kg, com usar, equipar e largar. Itens vêm das lojas e das calçadas.
- **Pedidos da vizinhança**: tarefas sorteadas (entrega, recolher, compra, carregar caixas), até cinco ao mesmo tempo, com
  diário, ponto no mapa e progresso salvo. Pontos brancos com `?` no minimapa são gente pedindo ajuda.
- **Fachadas modulares** (`js/modulos.js`): onze peças (toldo, ar-condicionado, padrão de luz, calha, varal, lenha,
  galinheiro…) que se encaixam em cada casa por regra e sorteio fixo. São enfeites inventados, não cópia da fachada real.

## Trocar o herói por um modelo seu

1. Exporte o boneco em **GLB**, em pé, de braços abertos ou soltos, sem compressão Draco/Meshopt, com até 100 mil faces.
2. No jogo: **Opções → Aparência do herói → Escolher arquivo .glb**. Ele recebe esqueleto e animações sozinho e fica
   guardado naquele aparelho.
3. Para valer para todo mundo, salve o arquivo como `modelos/heroi.glb` nesta pasta (precisa de servidor; não funciona abrindo com dois cliques).

## O que tem

- 12 missões principais, 14 secundárias e 3 bicos (mototáxi, carro-pipa, ambulância).
- Pedidos da vizinhança sorteados sem fim, em quatro tipos.
- 16 eventos aleatórios: queda de avião, meteoro, boiada, apagão, assalto, incêndio, disco voador e outros.
- 12 segredos, 20 cartões-postais colecionáveis e códigos digitados durante o jogo.
- 32 tipos de veículo e montaria, trânsito, pedestres, animais, polícia, lojas, dia e noite, chuva e poeira.

## O que é real e o que é inventado

Ruas, contornos das construções, endereços, nomes de rua, sítios, povoados, açudes, torres de energia e relevo vêm de
dados abertos; cor do chão, mata e parte da água vêm de imagens de satélite de 2026. O eixo e a largura das ruas seguem o
vão real entre as casas, e nenhuma construção invade pista ou calçada. Escolas, igrejas, postos de saúde,
repartições e comércios ficam no ponto registrado pelo Cadastro Nacional de Endereços do IBGE (Censo 2022). São aproximados:
as fachadas, as casas postas só pelo endereço (sem contorno mapeado), algumas ruas traçadas sobre o satélite e o corpo da
Igreja Matriz (o endereço é certo, mas o contorno do prédio não está mapeado). Negócios abertos, fechados ou mudados depois do Censo podem
estar diferentes. A Chácara da Helena, a Sede do Grupo Krause, a Pista de Pouso, o Depósito Krause e a Pista de Arrancada
foram criados para a história e aparecem em roxo no mapa. Todos os
personagens, crimes e empresas da trama são fictícios.

## Arquivos

- `js/nucleo.js` utilitários, entrada e som · `materiais.js` texturas e materiais · `mundo.js` mapa e clima ·
  `posfx.js` acabamento da imagem · `efeitos.js` capim, reflexos e cor · `personagens.js` · `heroi3d.js` importação de GLB · `carrocerias.js` (carros, ônibus, caminhões) · `motos.js` (motos e postura do piloto) · `veiculos.js` · `fisica.js` (pneus, marchas e colisões) · `movimento.js` (passada, equilíbrio e quedas das pessoas) · `visao.js` (frustum culling, occlusion culling e LOD) · `corpos.js` (corpos rígidos, raios e suspensão) · `maquina.js` (estados das pessoas) · `mochila.js` · `economia.js` (níveis de economia) · `modulos.js` · `rochas.js` · `letreiros.js` · `cinema.js` (céu, água, partículas, objetos e lente) · `jogo.js` regras, IA e polícia · `missoes.js` · `eventos.js` eventos, segredos e lojas ·
  `icones.js` · `controles.js` (toque) · `interface.js` · `principal.js`
- `serras.js` relevo distante e nomes dos cumes; `data/serras.js` e a altura dos morros em `data/mapa.js` vêm de `python3 serras.py <pasta com osm/> mapa.js serras.js`, depois do `gerar_mapa.py`.
- `data/mapa.js`: gerado por `ferramentas/`. Para refazer: `python3 baixar_dados.py <tema>` para cada tema,
  os blocos de relevo (zoom 12, formato terrarium) em `osm/dem/{x}_{y}.png`, e depois
  `python3 satelite.py`, `python3 alturas.py` e `python3 gerar_mapa.py <pasta com osm/> mapa.js`. `lugares.txt` tem os pontos com nome.

- `data/gente.js` e `data/peles.js` (pessoas): `ferramentas/gente/`. `data/texturas.js`: `ferramentas/mundo/`.

## Créditos

- Ruas, construções e lugares: Overture Maps Foundation e © colaboradores do OpenStreetMap, licença ODbL.
- Endereços: OpenAddresses, pelo Overture Maps, e Cadastro Nacional de Endereços para Fins Estatísticos (CNEFE), IBGE, Censo 2022. Satélite: contém dados Copernicus Sentinel de 2026 modificados.
- Relevo: Terrain Tiles (Mapzen/AWS Open Data).
- Motor 3D: three.js r159, licença MIT (`vendor/three-LICENSE.txt`). `vendor/GLTFLoader.js` vem do mesmo projeto.
- Pessoas e roupas: MakeHuman, CC0 (MakeHuman Team, Data Collection AB, Joel Palmius, Jonas Hauquier) e pacotes da
  comunidade de Margaret Toigo, Elvaerwyn, culturalibre, RehmanPolanski, aethelraed, mindfront e wdg.
- Texturas de chão, pedra e casca de árvore: Poly Haven, CC0. As demais e os veículos foram feitos por código.

- Fonte Barlow Condensed: The Barlow Project Authors, licença OFL (`css/fontes/LICENSE.txt`).
- Ícones: Material Design Icons, Pictogrammers (Apache 2.0, `vendor/mdi-LICENSE.txt`).

# Sedã esportivo: substituto do Sultan (ID 560)

![prévia](preview.png)

Sedã esportivo de 4 portas **no estilo** de um sedã de rali japonês moderno. O desenho é
próprio: não tem logotipo, nome nem o desenho exato de nenhuma marca.
- **Frente:** grade trapezoidal grande em colmeia, molduras prateadas em "bumerangue",
  faróis finos inclinados com LED, entradas de ar nos cantos e splitter preto.
- **Capô e laterais:** capô com saídas de ar, para-lamas alargados com saída de ar atrás da
  roda dianteira, saias laterais pretas, molduras de janela, colunas e retrovisores pretos.
- **Traseira:** aerofólio alto sobre suportes, lanternas finas fumê com LED, difusor preto e
  duas ponteiras de escape.
- **Rodas e interior:** rodas pretas aro 19 de raios em "Y" e interior esportivo escuro.

| Arquivo | Para que serve |
|---|---|
| `sultan.dff` | Modelo pronto para o jogo (RW 3.6, PC, com colisão COL3 embutida) |
| `sultan.obj` / `.mtl` | O mesmo carro montado, para abrir no Blender |
| `gerar_sultan.py` | O gerador: mude medidas, cores ou cortes e rode de novo |

## Instalação
1. Faça backup do `models/gta3.img`.
2. Substitua **`sultan.dff`** com um editor de IMG (ou coloque o arquivo numa pasta do Modloader).
3. **Mantenha o `sultan.txd` original.** O modelo não usa texturas.
4. Faça o Rebuild do IMG.

## Cores
- **Primária:** a carroceria inteira, teto incluído
- **Secundária:** o aerofólio. Use a mesma cor para ele combinar, ou preto para contrastar.

Exemplo no SA-MP/open.mp: `CreateVehicle(560, x, y, z, a, 3, 3, -1)` deixa tudo vermelho,
como na prévia, e `CreateVehicle(560, x, y, z, a, 3, 0, -1)` deixa vermelho com aerofólio preto.
As cores fixas (vidro, cromados, faróis, interior, rodas) já estão compensadas para a luz de
veículo do jogo, que quase dobra o brilho (`GANHO_LUZ` no gerador).

## O que funciona
- **Peças com dano** (estados `_ok` e `_dam`): 4 portas, capô e porta-malas abrem,
  para-choques podem cair, para-brisa quebra
- **Pontos de tuning:** `ug_bonnet`, `ug_boot`, `ug_spoiler`, `ug_roof`, `ug_nitro`,
  `ug_wing_left/right`, `exhaust_ok` e os para-choques
- **Pontos do jogo:** `headlights`, `taillights`, `ped_frontseat`, `ped_backseat`, `exhaust`,
  `engine`, `petrolcap`
- **`chassis_vlo`:** versão simplificada para longe
- **Colisão:** 24 esferas mais a malha simplificada da carroceria

## Medidas
Comprimento 4,64 m, largura 1,86 m nos para-lamas (sem retrovisores), altura 1,44 m,
entre-eixos 2,72 m. Roda com 0,69 m de diâmetro. Se ela parecer grande ou pequena, ajuste o
`wheel scale` do `sultan` no `vehicles.ide` para `0.69`. Cerca de 17 mil triângulos.

## Superfície lisa
- **Perfil sem ondas:** o perfil lateral (capô, para-brisa, teto, tampa traseira) é uma curva
  contínua (interpolação monotônica), sem os "achatamentos" que deixavam a lataria ondulada.
- **Faróis e lanternas sem serrilhado:** são peças próprias, coladas na lataria por projeção,
  com bordas retas mesmo nos cantos curvos.
- **Lataria de superfície única:** o SA desenha os carros sem descartar as faces de trás,
  então não há forro interno colado atrás da lata (ele "brigava" com ela na tela).
- **Sem manchas:** normais de vértice muito diferentes da face são trocadas pela da face.

A prévia (`preview.png`) é renderizada com sombreamento suave pelas normais de vértice,
como o jogo faz.

## Ainda não testado no jogo
A física usa o handling do Sultan original. Se o carro ficar alto ou baixo demais sobre as
rodas, o ajuste é a altura das rodas (`WH_Z`) no gerador, ou a suspensão do `SULTAN` no
`handling.cfg`.

## Versão de luxo anterior
O sedã de luxo da versão anterior continua na pasta [`luxo/`](luxo/) (`sultan_luxo.dff`).
Para usar, renomeie para `sultan.dff`.

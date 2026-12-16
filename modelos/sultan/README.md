# Sedã de luxo: substituto do Sultan (ID 560)

![prévia](preview.png)

Sedã de luxo de 4 portas e três volumes com **design próprio** (não copia nenhum carro real):
frente alta e reta, capô longo e plano, cabine alta com teto plano, porta-malas definido,
grade larga com frisos cromados, faróis finos com
LED, lanterna em barra de ponta a ponta, cromados nas janelas, na cintura, nas maçanetas e na
soleira, teto solar panorâmico, rodas aro 20 de 10 raios e interior em couro claro e madeira.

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
- **Primária:** carroceria, capô, portas e para-choques
- **Secundária:** teto e colunas. Para um carro de uma cor só, use a mesma cor nas duas.

Exemplo no SA-MP/open.mp: `CreateVehicle(560, x, y, z, a, 0, 0, -1)` deixa tudo preto, e
`CreateVehicle(560, x, y, z, a, 79, 0, -1)` deixa azul-marinho com teto preto.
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
Comprimento 4,90 m, largura 1,82 m (sem retrovisores), altura 1,53 m, entre-eixos 2,95 m.
Roda com 0,72 m de diâmetro. Se ela parecer grande ou pequena, ajuste o `wheel scale` do
`sultan` no `vehicles.ide` para `0.72`. Cerca de 16 mil triângulos.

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

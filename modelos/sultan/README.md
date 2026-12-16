# Sedã esportivo: substituto do Sultan (ID 560)

![prévia](preview.png)

Sedã esportivo de 4 portas com **design próprio** (não copia nenhum carro real): aerofólio,
entrada de ar no capô, escape duplo, faróis de milha, retrovisores, rodas de 5 raios duplos
e interior com bancos, painel e volante.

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
- **Secundária:** saias laterais e asa do aerofólio

No SA-MP/open.mp elas vêm do `CreateVehicle(560, x, y, z, a, cor1, cor2, ...)`.
As cores fixas (vidro, faróis, interior, rodas) já estão compensadas para a luz de veículo do
jogo, que quase dobra o brilho (`GANHO_LUZ` no gerador).

## O que funciona
- **Peças com dano** (estados `_ok` e `_dam`): 4 portas abrem, capô e porta-malas abrem,
  para-choques podem cair, para-brisa quebra
- **Pontos de tuning:** `ug_bonnet`, `ug_boot`, `ug_spoiler`, `ug_roof`, `ug_nitro`,
  `ug_wing_left/right`, além de `exhaust_ok` e dos para-choques para os kits da Wheel Arch Angels
- **Pontos do jogo:** `headlights`, `taillights`, `ped_frontseat`, `ped_backseat`, `exhaust`,
  `engine`, `petrolcap`
- **`chassis_vlo`:** versão simplificada que o jogo mostra de longe (ajuda o FPS no celular)
- **Colisão:** 22 esferas (fundo, teto, frente e traseira) mais a malha simplificada da carroceria

## Medidas
Comprimento 4,44 m, largura 1,78 m (sem retrovisores), altura 1,42 m, entre-eixos 2,64 m.
Roda com 0,66 m de diâmetro. Se ela parecer grande ou pequena, ajuste o `wheel scale` do
`sultan` no `vehicles.ide` para `0.66`.

## Ainda não testado no jogo
A física usa o handling do Sultan original. Se o carro ficar alto ou baixo demais sobre as
rodas, o ajuste é a altura das rodas (`WH_Z`) no gerador, ou a suspensão do `SULTAN` no
`handling.cfg`.

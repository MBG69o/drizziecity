# EVO XI (conceito) – veículo para GTA San Andreas

Sedan esportivo vermelho com asa traseira, inspirado no render conceitual
"Lancer Evolution XI". O modelo é **low-poly e gerado por script**
(`tools/build_evo11.py`). Logotipos e marcas d'água não foram incluídos.

![prévia](preview/evo11_34_frente.png)

| Lateral | Traseira |
|---|---|
| ![](preview/evo11_lado.png) | ![](preview/evo11_34_traseira.png) |

## Arquivos

| Arquivo | O que é |
|---|---|
| `build/evo11.dff` | Modelo RenderWare 3.6 (GTA SA PC) com hierarquia de carro do SA, colisão COL3 embutida e LOD `chassis_vlo` |
| `build/evo11.txd` | TXD mínimo (o modelo usa só cores de material e a textura global `vehiclelights128`) |
| `build/evo11.obj` + `.mtl` | O mesmo modelo para abrir/editar no Blender, 3ds Max ou ZModeler |
| `tools/build_evo11.py` | Gera tudo de novo (`python3 tools/build_evo11.py`, precisa de numpy) |
| `tools/preview_dff.py` | Lê o `.dff`, valida a estrutura e gera as imagens de prévia |

## O que o modelo tem

- Pintura usando a cor primária do SA (material `60,255,0`): a cor vem do `carcols.dat`
- Faróis (`255,175,0` / `0,255,200`) e lanternas (`185,255,0` / `255,60,0`) que acendem no jogo
- Vidros escuros semitransparentes, grade preta com friso cromado, intercooler, splitter, saias,
  difusor, escapamento duplo, dois respiros no capô, retrovisores e asa traseira
- Roda preta de 10 raios com pinça vermelha (pneu com diâmetro de 0,69 m)
- Dummies: `ped_frontseat`, `ped_backseat`, `headlights`, `taillights`, `exhaust`, `engine`, `petrolcap`
- Medidas: 4,60 m × 1,86 m × 1,43 m, entre-eixos de 2,65 m

**Limitações:** portas, capô e para-choques não são peças separadas (não abrem e não
soltam com dano), não há interior e não há textura de pintura. Os arquivos foram
validados por leitura e prévia própria, **mas não testados dentro do GTA**.

## Instalação

O jeito mais simples é substituir o **Sultan (ID 560)**, que já tem tração integral e um tamanho parecido.

### MTA:SA (resource client-side)

`meta.xml`:
```xml
<meta>
    <script src="client.lua" type="client" />
    <file src="evo11.txd" />
    <file src="evo11.dff" />
</meta>
```

`client.lua`:
```lua
addEventHandler("onClientResourceStart", resourceRoot, function()
    local txd = engineLoadTXD("evo11.txd")
    engineImportTXD(txd, 560)
    local dff = engineLoadDFF("evo11.dff")
    engineReplaceModel(dff, 560)
end)
```

### Single-player

Renomeie os arquivos para `sultan.dff` e `sultan.txd` e substitua-os no
`models/gta3.img` (com IMG Tool / Alci's IMG Editor) ou coloque-os na pasta do
**Mod Loader** (`modloader/evo11/`).

### SA-MP / open.mp

O SA-MP 0.3.DL não aceita modelos de veículo novos (só skins e objetos). A única opção
é substituir o Sultan na pasta do jogo de cada jogador, como no single-player.

## Ajustes opcionais

**Handling** (`data/handling.cfg`): substitua a linha `SULTAN` por esta, que é um pouco mais
rápida e com mais aderência:
```
SULTAN 1450.0 3300.0 2.2 0.0 0.05 -0.15 75 0.85 0.80 0.48 5 190.0 33.0 10.0 4 P 8.5 0.52 0 32.0 1.1 0.14 0.0 0.27 -0.18 0.5 0.3 0.25 0.50 45000 2800004 4000002 1 1 0
```

**Cores** (`data/carcols.dat`, seção `car`): para ele aparecer vermelho na maioria das vezes:
```
sultan, 3,0, 3,0, 0,0, 1,0, 6,0
```

**Tamanho das rodas** (`data/vehicles.ide`): use `0.69` nos dois campos de wheel scale
da linha do Sultan, para a física combinar com o pneu do modelo.

## Editar ou ajustar

Abra `build/evo11.obj` no Blender, ajuste o que quiser e exporte para `.dff` com o
DragonFF (Blender) ou o Kam's Scripts (3ds Max). Também dá para mudar formas e medidas
direto no `tools/build_evo11.py` (tabelas `TOP`, `BELT`, `HALFW`, `BOTTOM`) e gerar de novo.

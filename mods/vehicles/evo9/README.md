# EVO IX (preparado) – veículo para GTA San Andreas

Sedan vermelho no estilo Lancer Evolution VIII/IX preparado: carroceria mais quadrada,
capô com respiro central, para-choque com entrada grande, splitter com canards, saias,
difusor, asa alta preta e rodas prata de 6 raios com porcas verde-água.
Modelo **low-poly gerado por script**, sem logotipos nem adesivos de marcas.

![prévia](preview/evo9_34_frente.png)

| Lateral | Traseira |
|---|---|
| ![](preview/evo9_lado.png) | ![](preview/evo9_34_traseira.png) |

## Arquivos

| Arquivo | O que é |
|---|---|
| `build/evo9.dff` | Modelo GTA SA (RW 3.6) com hierarquia de carro, colisão COL3 embutida e LOD |
| `build/evo9.txd` | TXD mínimo (o modelo usa cores de material e o `vehiclelights128` global) |
| `build/evo9.obj` + `.mtl` | Cópia para editar no Blender / 3ds Max / ZModeler |
| `tools/build_evo9.py` | Gera de novo (`python3 tools/build_evo9.py`); usa o gerador do `../evo11` como base |

Medidas: 4,50 m × 1,83 m × 1,41 m, entre-eixos de 2,625 m, pneu com 0,66 m de diâmetro.

**Limitações:** portas, capô e para-choques não são peças separadas, não há interior, e os
arquivos foram validados por leitura e prévia, **mas não testados dentro do GTA**.

## Instalação

É igual à do EVO XI (veja `../evo11/README.md`). Substituindo o **Sultan (560)** no MTA:

```lua
addEventHandler("onClientResourceStart", resourceRoot, function()
    engineImportTXD(engineLoadTXD("evo9.txd"), 560)
    engineReplaceModel(engineLoadDFF("evo9.dff"), 560)
end)
```

No single-player, renomeie para `sultan.dff` / `sultan.txd` e coloque no `gta3.img` ou
no Mod Loader. Em `vehicles.ide`, use `0.66` como wheel scale do Sultan.

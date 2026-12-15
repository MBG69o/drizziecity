# Reboque de motos: substituto do Baggage Trailer (GTA SA)

![prévia](preview.png)

Reboque com eixo duplo e **3 trilhos em "U"**, cada um com calço dianteiro para a roda da moto.
Tem também cambão em "A", engate, macaco com roda de apoio, para-lamas, feixes de mola,
olhais de amarração, para-choque com lanternas, placa e refletores laterais.

| Arquivo | Para que serve |
|---|---|
| `bagboxb.dff` | O modelo pronto para o jogo (RW 3.6, PC, com colisão COL3 embutida) |
| `bagboxb.obj` / `.mtl` | O mesmo modelo para abrir no Blender ou no 3ds Max |
| `gerar_reboque.py` | O gerador: mude as medidas e rode de novo |

## Instalação

1. Faça backup do `models/gta3.img`.
2. Abra o arquivo com um editor de IMG (IMG Tool, Alci's IMG Editor ou o Fastman92 IMG Console)
   e **substitua `bagboxb.dff`**. Se usar o Modloader, basta colocar o arquivo em `modloader/reboque_motos/`.
3. **Mantenha o `bagboxb.txd` original.** O modelo não usa texturas, só cores de material.
4. Rode **Rebuild/Compactar** no IMG.

> Para substituir o reboque coberto (ID 606) em vez do aberto (ID 607), gere o arquivo com
> o outro nome: `python3 gerar_reboque.py bagboxa`

### Cores
O chassi usa a cor **primária** do veículo e os para-lamas a **secundária**.
No SA-MP/open.mp elas vêm do `CreateVehicle(607, x, y, z, a, cor1, cor2, ...)`.
Exemplo: `0, 3` deixa o chassi preto e os para-lamas vermelhos.

### Medidas
- Comprimento ~3,8 m com o cambão, largura ~1,96 m
- Roda: diâmetro de 0,52 m (aro 13). Se a roda ficar grande ou pequena no jogo, ajuste o
  `wheel scale` do `bagboxb` no `vehicles.ide` para `0.52`.

### Equilíbrio
O jogo põe o centro de massa na origem do modelo (mais o ajuste `CentreOfMass` do
`BAGBOXB` no `handling.cfg`). A origem fica bem no meio dos dois eixos (y = ±0,285 m),
então o reboque solto fica nivelado sobre as 4 rodas, com o engate a 0,45 m do chão.
Se você mexeu no `CentreOfMass` do `BAGBOXB`, deixe o valor de Y em `0.0`.

### Colisão
No SA, o que segura um veículo no chão do mundo são as **esferas** de colisão (mais as
linhas da suspensão das rodas). As caixas só colidem com outros veículos. A colisão embutida tem:
- 28 esferas cobrindo o fundo do chassi, o para-choque, o cambão, os para-lamas e os calços,
  todas a 16 cm ou mais do chão (z = -0,46), para não raspar quando o reboque roda normalmente;
- 7 caixas e uma malha de 84 triângulos, para as batidas com outros veículos.

A roda do macaco fica abaixada, 2 cm acima do chão, e tem uma esfera de colisão própria.
É ela que segura a frente quando o reboque está solto, e assim ele não tomba sobre o cambão,
seja qual for o centro de massa do handling. Engatado, o veículo que puxa segura a frente
e a rodinha não encosta no chão.

### Frames (hierarquia)
`bagboxb` > `chassis_dummy` > `chassis` · `wheel_rf_dummy` > `wheel` · `wheel_lf_dummy` ·
`wheel_rb_dummy` · `wheel_lb_dummy` · `taillights` · `trailer_attach` / `hookup` (ponto do engate)

O jogo copia a roda de `wheel_rf_dummy` para as outras três e espelha as do lado esquerdo.

## Observação
O SA-MP 0.3.DL e o open.mp não aceitam veículos novos pelo servidor (só objetos e skins).
Por isso o arquivo precisa ser instalado no cliente de cada jogador, ou distribuído num pack de mods.

# Motoboy Canapi — Delivery no Sertão

Jogo de entrega de comida de moto para celular (navegador / PWA), em 3D, com o mapa real do
município de Canapi (AL): sede, povoados e sítios.

## Como rodar
Qualquer servidor de arquivos estáticos serve. Por exemplo:

```
cd jogo-canapi
python3 -m http.server 8080
```

Abra `http://localhost:8080` no celular (mesma rede) ou no computador. Deite o celular (paisagem).
No celular dá para "Adicionar à tela inicial" e jogar em tela cheia.

Controles no toque: arraste o botão da esquerda para virar, pedais ACEL./FREIO à direita (quanto mais
alto você toca, mais força). No teclado: WASD/setas, Espaço (freio), H (buzina), L (farol), C (câmera),
M (mapa), P (celular), E (interagir).

## O que tem
- Física da moto: curva de torque, marchas, embreagem automática, transferência de peso, aderência por
  piso (asfalto, paralelepípedo, terra), travamento de roda, ABS, inclinação, empinar, quedas.
- Motos: Mosquito 110i (moto inicial, estilo cub semiautomática), Fênix 125/160, Urbana 150 (scooter),
  Serra 160 (trail), Faísca 250, Cangaço 300 e Vento 500.
- Oficina: escapamento, filtro, motor, relação, pneus, freios/ABS, suspensão, farol, protetor, pintura.
- Equipamentos: capacetes, viseiras, jaquetas, calças, luvas, botas, capas de chuva, bags e baús, celular.
- Dia/noite, chuva com pista molhada, trânsito, animais na pista, radares e blitz (multas do CTB).

Marcas, restaurantes e o app "Rango Já!" são fictícios.

## Mapa e dados
Gerado por `tools/build_map.py` a partir de:
- Imagens de satélite Sentinel-2 (Copernicus / ESA), composição sem nuvens.
- Relevo: Copernicus DEM GLO-30 (© DLR e Airbus, distribuído pela ESA).
- Ruas, rios e nomes de lugares: © colaboradores do OpenStreetMap (ODbL).
- Construções: Google Open Buildings v3 (CC BY 4.0).
- Limite do município: IBGE.

Os aglomerados de casas sem nome no OpenStreetMap ficaram como "Sítio NN". Os nomes podem ser
editados em `assets/map/povoados.json` (são mantidos se o mapa for gerado de novo).

## Android (.apk)
`MotoboyCanapi.apk` é o jogo empacotado para Android 7.0 ou superior (roda sem internet).
Para gerar de novo: `cd android && gradle assembleRelease` (precisa do Android SDK 34 em `local.properties`).

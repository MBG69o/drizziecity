# Drizzie Monitor

App Android para acompanhar e melhorar o desempenho em jogos, com painel flutuante no estilo do MSI Afterburner.
Android 8.0 ou mais novo. Projeto independente do portal web que está na raiz do repositório.

## O que faz

- **Monitor**: FPS em tempo real, FPS médio, 1% low, quadro mais demorado, uso e frequência de cada núcleo, GPU, temperaturas e consumo da bateria.
- **Memória**: em uso, cache e livre, zRAM/swap, processos que mais usam e todos os campos de `/proc/meminfo`.
- **Turbo**: taxa máxima da tela, economia de bateria desligada, modo de jogo do Android e fechamento de apps em segundo plano. Tudo pode ser desfeito.
- **Overlay**: painel arrastável sobre o jogo; escolha métricas, tamanho, fundo e intervalo.

## Acesso avançado

O Android não permite que um app comum leia o FPS de outro app nem `/proc/stat`. Há duas formas de liberar:

1. **Shizuku** (sem root): instale pela Play Store, inicie via depuração sem fio e autorize o Drizzie Monitor. Precisa ser iniciado de novo quando o celular reinicia.
2. **Root**: botão "Tenho root" na aba Monitor.

| Métrica | Sem acesso | Com acesso |
|---|---|---|
| RAM completa, bateria, taxa da tela | sim | sim |
| Frequência dos núcleos | sim* | sim* |
| FPS, 1% low, uso por núcleo, processos | não | sim |
| GPU, temperatura da CPU | não | depende do fabricante |

\* Alguns fabricantes bloqueiam essa leitura.

O app não faz overclock nem altera voltagem: isso exige kernel modificado.

## Compilar

Requer JDK 17+ e o Android SDK 35 (`ANDROID_HOME` definido).

```sh
./gradlew testDebugUnitTest   # testes
./gradlew assembleRelease     # app/build/outputs/apk/release/app-release.apk
```

O APK sai assinado com a chave de teste da máquina que compilou. Para publicar, configure uma chave própria em `app/build.gradle.kts`.

## Como o FPS é medido

`dumpsys SurfaceFlinger --latency` informa quando cada um dos últimos ~127 quadros do jogo apareceu na tela. O app conta os quadros do último segundo e acumula os intervalos para a média e o 1% low. O código de leitura está em `Parsers.kt`, coberto por testes.

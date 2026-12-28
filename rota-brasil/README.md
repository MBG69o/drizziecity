# Rota Brasil

Jogo de caminhão em mundo aberto (Godot 4.7.2, Android arm64). O mapa é o Brasil em escala 1:20.

- `scripts/`, `shaders/`, `main.tscn`: jogo. `data/`: mundo já gerado. `assets/`: modelos, texturas, céus HDR e áudio.
- `tools/`: geradores do mundo e dos modelos (Python, Blender).
- `scripts/autotest.gd`: roteiros de teste, só em desenvolvimento (`-- --t=passo,passo`); fica fora do APK.

Exportar: `godot --headless --export-release Android build/RotaBrasil.apk`, com as variáveis
`GODOT_ANDROID_KEYSTORE_RELEASE_PATH`, `_USER` e `_PASSWORD` apontando para a chave de assinatura (que não fica no repositório).

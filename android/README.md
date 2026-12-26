# App Android

WebView em tela cheia com o jogo inteiro dentro (`../jogo`), sem precisar de internet. Android 7 ou mais novo.

Para montar: `BT=<sdk>/build-tools/35.0.0 JAR=<sdk>/platforms/android-35/android.jar CHAVE=canapi.p12 SENHA=... ./montar.sh canapi.apk`

Em cada atualização, aumente `versionCode` no manifesto e assine com a **mesma chave**; com outra chave o Android
recusa atualizar por cima. A chave não fica no repositório.

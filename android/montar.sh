#!/usr/bin/env bash
# Monta o APK sem Gradle. Uso: BT=<build-tools 35> JAR=<android.jar 35> CHAVE=<arquivo.p12> SENHA=<senha> ./montar.sh saida.apk
set -euo pipefail
A="$(cd "$(dirname "$0")" && pwd)"; SAIDA="$(realpath -m "${1:-canapi.apk}")"; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir -p "$T/assets/jogo" "$T/cls" "$T/dex"
cp -r "$A"/../jogo/{index.html,css,js,data,vendor} "$T/assets/jogo/"; [ -d "$A/../jogo/modelos" ] && cp -r "$A/../jogo/modelos" "$T/assets/jogo/"
"$BT/aapt2" compile --dir "$A/res" -o "$T/res.zip"
"$BT/aapt2" link -I "$JAR" --manifest "$A/AndroidManifest.xml" -A "$T/assets" -o "$T/base.apk" "$T/res.zip"
javac -nowarn -source 8 -target 8 -encoding UTF-8 -bootclasspath "$JAR:$BT/core-lambda-stubs.jar" -d "$T/cls" "$A"/src/*.java
"$BT/d8" --release --min-api 24 --lib "$JAR" --output "$T/dex" $(find "$T/cls" -name '*.class')
(cd "$T/dex" && zip -q "$T/base.apk" classes.dex)
"$BT/zipalign" -f -p 4 "$T/base.apk" "$T/al.apk"
"$BT/apksigner" sign --ks "$CHAVE" --ks-key-alias canapi --ks-pass env:SENHA --out "$SAIDA" "$T/al.apk"

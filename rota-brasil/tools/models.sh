#!/bin/bash
# Gera todos os modelos 3D. PY = python com o pacote bpy
PY=${PY:-python3}; cd "$(dirname "$0")/.."
(for k in jacare muricoca constelar big379 cascata nordico grifo estrela bau frigo graneleiro tanque container cacamba; do echo trucks.py $k; done; for k in buildings props cars human trees; do echo world.py $k; done; echo hands.py hands) | xargs -P 4 -L1 sh -c "$PY"' tools/blender/$0 assets/models $1 > /tmp/model_$1.log 2>&1 || { echo FALHA $1; tail -5 /tmp/model_$1.log; }'

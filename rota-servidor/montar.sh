#!/bin/bash
# Gera instalar.sh: um arquivo so, com o servidor embutido
cd "$(dirname "$0")"; { sed '/^#CODIGO#$/,$d' instalar.modelo.sh; for f in project.godot servidor.gd; do echo "cat > \"\$D/$f\" <<'FIM_DO_ARQUIVO'"; cat $f; echo; echo "FIM_DO_ARQUIVO"; done; sed '1,/^#CODIGO#$/d' instalar.modelo.sh; } > instalar.sh; chmod +x instalar.sh; bash -n instalar.sh && echo ok

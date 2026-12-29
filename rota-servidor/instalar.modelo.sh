#!/bin/bash
# Instala (ou atualiza) os servidores do Rota Brasil em uma VPS Ubuntu 22.04/24.04 ou Debian 12.
# uso: sudo bash instalar.sh
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Rode com: sudo bash instalar.sh"; exit 1; }
V=4.7.2; D=/opt/rota-brasil; MAX=${MAX:-15}
case "$(uname -m)" in
  x86_64) A=x86_64; H=9aa00f7a605200940bce3027a567b782f49bd8e940dd06ae9e987bd65aee1b1467edd56ed84fcdcbdd44354bf613bdbb4e5d2913e925850368e150c59ed54c65;;
  aarch64) A=arm64; H=dd59918da086bd49bde2f5450b5e567ff8650cbde9abbd7b8f4ca1197ff8c609baa38834666d032deafb47099078d7822279e2a0e06e5665745468f26533e7e2;;
  *) echo "Processador não suportado: $(uname -m)"; exit 1;;
esac
echo "1/4 Pacotes"; export DEBIAN_FRONTEND=noninteractive; apt-get update -q; apt-get install -y -q curl unzip ca-certificates libfontconfig1 >/dev/null
echo "2/4 Motor do servidor"; mkdir -p "$D"
if [ ! -x "$D/godot-$V" ]; then
  T=$(mktemp -d); curl -fL --retry 3 -o "$T/g.zip" "https://github.com/godotengine/godot/releases/download/$V-stable/Godot_v$V-stable_linux.$A.zip"
  echo "$H  $T/g.zip" | sha512sum -c --quiet; unzip -q "$T/g.zip" -d "$T"; install -m 755 "$T/Godot_v$V-stable_linux.$A" "$D/godot-$V"; rm -rf "$T"
fi
echo "3/4 Servidores"; id rota >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin rota
#CODIGO#
mkdir -p /var/lib/rota-brasil; chown rota /var/lib/rota-brasil
# 20 servidores de $MAX vagas: 4 por processo, para gastar menos memoria
i=0; for n in BR-101,BR-153,BR-040,BR-262 BR-116,BR-163,BR-050,BR-316 BR-230,BR-060,BR-364,BR-232 BR-381,BR-070,BR-174,BR-242 BR-319,BR-135,BR-158,BR-222; do echo "ARGS=--porta=$((27120+i)) --nomes=$n --max=$MAX" > "$D/$((i+1)).conf"; i=$((i+1)); done
echo "ARGS=--porta=27125 --salas --max=$MAX" > "$D/salas.conf"
cat > /etc/systemd/system/rota@.service <<FIM
[Unit]
Description=Rota Brasil servidor %i
After=network-online.target
Wants=network-online.target
[Service]
User=rota
EnvironmentFile=$D/%i.conf
Environment=HOME=/var/lib/rota-brasil
WorkingDirectory=$D
ExecStart=$D/godot-$V --headless --path $D --script servidor.gd -- \$ARGS
Restart=always
RestartSec=3
MemoryMax=600M
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/rota-brasil $D
[Install]
WantedBy=multi-user.target
FIM
echo "4/4 Ligando"
if command -v ufw >/dev/null; then ufw allow 27120:27125/udp >/dev/null; ufw allow 27220:27225/udp >/dev/null; fi
systemctl daemon-reload
for x in 1 2 3 4 5 salas; do systemctl enable -q "rota@$x"; systemctl restart "rota@$x"; done
sleep 3; R=0; for x in 1 2 3 4 5 salas; do if systemctl is-active -q "rota@$x"; then echo "  rota@$x no ar"; else echo "  rota@$x NÃO subiu: journalctl -u rota@$x -n 30"; R=1; fi; done
[ $R = 0 ] && echo "Pronto. Libere também no painel da hospedagem as portas UDP 27120-27125 e 27220-27225."
echo "IP desta máquina: $(hostname -I | cut -d" " -f1)"; exit $R

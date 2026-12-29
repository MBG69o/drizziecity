# Servidores do Rota Brasil

Vinte servidores públicos de 15 vagas (cada um com nome de rodovia) e até 20 salas com ID e senha, também de 15 vagas. São 600 vagas no total.

Os servidores são isolados entre si, mas rodam 4 por processo: um processo parado já ocupa uns 90 MB, então 20 processos gastariam bem mais memória. A lista do jogo vem dos próprios servidores: acrescentar nomes em `instalar.modelo.sh` não exige novo APK.

## Instalar na VPS

    scp instalar.sh usuario@IP_DA_VPS:
    ssh usuario@IP_DA_VPS
    sudo bash instalar.sh

Rodar de novo atualiza. Para mudar as vagas: `sudo MAX=10 bash instalar.sh`.
Libere no painel da hospedagem as portas **UDP 27120 a 27125** (jogo) e **27220 a 27225** (lista e ping).

## Apontar o jogo para a VPS

`HOST` em `../rota-brasil/scripts/online.gd` recebe o domínio ou IP. Vazio, o jogo mostra o campo "Endereço do servidor" na aba Online.
Prefira um domínio: se a VPS mudar, basta trocar o DNS.

## Dia a dia

| Tarefa | Comando |
|---|---|
| Ver se está no ar | `systemctl status 'rota@*'` |
| Jogadores e uso, por minuto | `journalctl -u 'rota@*' -f` |
| Reiniciar um | `sudo systemctl restart rota@1` (1 a 5 ou `salas`) |

## Capacidade medida

`carga.gd` simula motoristas. Com os 20 servidores cheios e 19 salas privadas cheias (586 jogadores aglomerados), os 6 processos usaram 20% de um núcleo e 553 MB de RAM, com cerca de 5 kB/s de descida e 0,6 kB/s de subida por jogador.

    godot --headless --path . --script carga.gd -- --host=IP --porta=27120 --n=60 --nomes=BR-101,BR-153,BR-040,BR-262 --seg=30

`instalar.sh` é gerado por `montar.sh` a partir de `instalar.modelo.sh` e `servidor.gd`.

# Servidores do Rota Brasil

Cinco servidores públicos (BR-101, BR-116, BR-153, BR-163, BR-230, 100 vagas cada) e um servidor de salas com ID e senha (32 por sala, até 200 salas).

## Instalar na VPS

    scp instalar.sh usuario@IP_DA_VPS:
    ssh usuario@IP_DA_VPS
    sudo bash instalar.sh

Rodar de novo atualiza. Para mudar as vagas: `sudo MAX=60 bash instalar.sh`.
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

`carga.gd` simula motoristas. Com 5 x 100 jogadores aglomerados (cada um vendo 16 caminhões), os 5 processos usaram 24% de um núcleo e 471 MB de RAM, com cerca de 6,6 kB/s de descida e 0,7 kB/s de subida por jogador.

    godot --headless --path . --script carga.gd -- --host=IP --porta=27120 --n=100 --seg=30

`instalar.sh` é gerado por `montar.sh` a partir de `instalar.modelo.sh` e `servidor.gd`.

# DrizzieGuard

Componente nativo (C++) para o servidor **open.mp**, que corrige falhas de validação, detecta trapaças e adiciona funções Pawn. Não precisa de Pawn.RakNet, de sampgdk nem de mudanças no gamemode.

> Funciona com clientes SA-MP 0.3.7 e 0.3.DL e com gamemodes feitos para SA-MP, desde que rodem no servidor open.mp. **Não funciona no `samp-server` original** (0.3.7), que não carrega componentes.

## Instalação

1. Copie `DrizzieGuard.so` (Linux) ou `DrizzieGuard.dll` (Windows) para a pasta `components/` do servidor.
2. Copie `include/drizzie_guard.inc` para a pasta de includes (`qawno/include`). Só é necessário para usar as funções e callbacks.
3. Reinicie o servidor. O log deve mostrar `[guard] DrizzieGuard 1.0.0 ativo (22 verificacoes).`

Os binários são gerados pelo GitHub Actions (workflow **DrizzieGuard**, seção *Artifacts*).

## O que ele corrige

Falhas conferidas no código do open.mp 1.6.7.3218. Os testes reproduzem todas, menos `damage_range`, `rapid_fire`, `vehicle_explode` e `tuning`. Nível: `0` desligado, `1` só avisa, `2` avisa e bloqueia/corrige, `3` também expulsa reincidentes.

| Chave | Problema | Padrão |
|---|---|:-:|
| `fake_kill` | Morte atribuída a um jogador que não estava por perto | 2 |
| `damage` | Dano acima do máximo da arma | 2 |
| `damage_range` | Dano além do alcance da arma (+25 m) | 1 |
| `bullet` | Tiro com tipo de alvo inválido, repassado aos outros clientes, ou com origem longe do jogador | 2 |
| `rapid_fire` | Cadência acima do possível | 1 |
| `vehicle_warp` | Jogador surge dirigindo um veículo sem ter entrado nele | 1 |
| `vehicle_troll` | Veículo vazio teletransportado (mais de 100 m) | 2 |
| `vehicle_explode` | Destruição em massa de veículos | 2 |
| `vehicle_enter` | Entrada em veículo distante | 2 |
| `tuning` | Peça instalada fora da oficina | 1 |
| `tuning_invalid` | Cor ou pintura inexistente, repassada aos outros clientes | 2 |
| `pickup` | Coleta de pickup distante (mais de 40 m) | 2 |
| `flood` | Excesso de chat, comandos, dialogs, cliques etc. | 2 |
| `invisible` | Posição falsa sobre objeto | 2 |
| `money` | Dinheiro que o servidor não entregou | 1 |
| `weapon` | Arma que o servidor não entregou | 1 |
| `armour` | Colete que o servidor não entregou | 1 |
| `health` | Cliente ignora `SetPlayerHealth` | 1 |
| `teleport` | Deslocamento impossível | 1 |
| `speed` | Veículo acima de `max_vehicle_speed` | 1 |
| `jetpack` | Jetpack que o servidor não entregou | 1 |
| `connections` | Mais de `max_players_per_ip` jogadores no mesmo IP (o excedente é expulso) | 2 |

**Recomendação:** rode alguns dias com o padrão, veja as linhas `[guard]` no log e só então suba para `2` o que não gerar falso positivo no seu gamemode.

### Falsos positivos conhecidos

- `money`: bônus de manobras, cassinos e outros ganhos do próprio jogo. Use `EnableStuntBonusForAll(false)` antes de subir para `2`.
- `weapon` e `armour`: compras na Ammu-Nation original do jogo.
- `speed`: gamemodes que aumentam a velocidade com `SetVehicleVelocity`.
- `connections`: provedores com CGNAT e lan houses compartilham IP. Aumente o limite ou desligue.

## Configuração (`config.json`)

Todas as chaves são opcionais:

```json
"guard": {
    "money": 2,
    "teleport": 1,
    "flood": 3,
    "max_players_per_ip": 6,
    "kick_after": 5,
    "pause_after_ms": 3000,
    "max_vehicle_speed": 450,
    "log": true
}
```

No nível `3`, o jogador é expulso após `kick_after` avisos em 60 segundos (no máximo um aviso por segundo). O plugin nunca bane.

## Uso em Pawn

```pawn
#include <open.mp>
#include <drizzie_guard>

public OnPlayerConnect(playerid)
{
    new name[MAX_PLAYER_NAME + 1];
    GetPlayerName(playerid, name);
    if (!DG_IsRoleplayName(name))
    {
        SendClientMessage(playerid, 0xFF5050FF, "Use um nome no formato Nome_Sobrenome.");
    }
    return 1;
}

// Retorne 0 para ignorar a detecção.
public OnGuardDetect(playerid, GUARD_CHECK:check, GUARD_LEVEL:level, const info[])
{
    if (check == GUARD_SPEED && IsPlayerInEvent(playerid)) return 0; // função do seu gamemode
    return 1;
}

public OnPlayerPauseChange(playerid, bool:paused, duration)
{
    return 1;
}
```

| Função | Para quê |
|---|---|
| `DG_SetCheckLevel`, `DG_GetCheckLevel`, `DG_GetCheckName` | Ajustar verificações com o servidor ligado |
| `DG_SetPlayerImmune`, `DG_IsPlayerImmune` | Isentar administradores |
| `DG_GetPlayerViolations`, `DG_ResetPlayerViolations` | Contagem de infrações |
| `DG_GetPlayerMoney` | Dinheiro segundo o servidor |
| `DG_IsPlayerPaused`, `DG_GetPlayerPausedTime` | Jogador ausente (ESC ou minimizado) |
| `DG_TogglePlayerFPS`, `DG_GetPlayerFPS` | FPS do jogador |
| `DG_GetPlayerSpeed`, `DG_GetVehicleSpeed` | Velocidade em km/h |
| `DG_GetPlayersInRange`, `DG_GetClosestPlayer`, `DG_GetClosestVehicle` | Proximidade |
| `DG_SendLongMessage`, `DG_SendLongMessageToAll` | Mensagens com mais de 144 caracteres, sem perder a cor |
| `DG_SendRangeMessage` | Chat local (mesmo mundo e interior) |
| `DG_FormatMoney`, `DG_FormatDuration` | `R$ 1.234.567` e `01:02:05` |
| `DG_IsRoleplayName` | Valida `Nome_Sobrenome` (sem acentos) |
| `DG_RandomToken` | Código imprevisível, por exemplo para vincular Discord ou site |

A documentação de cada parâmetro está em `include/drizzie_guard.inc`.

## Compilar

Linux (`g++-multilib`, `cmake`, `ninja-build`):

```bash
cmake -S . -B build -G Ninja && cmake --build build
```

Windows (Visual Studio 2022 com o componente "Clang-cl"):

```bash
cmake -S . -B build -A Win32 -T ClangCL
cmake --build build --config Release
```

O SDK do open.mp mantém compatibilidade entre versões, mas o formato interno da rede pode mudar. Se isso acontecer, o plugin avisa no log e desativa as proteções em vez de derrubar o servidor. Nesse caso, atualize os commits no `CMakeLists.txt` e recompile.

## Testes

`tests/run.py` sobe o servidor open.mp real duas vezes, com e sem o plugin, e envia os mesmos pacotes de jogadores honestos e trapaceiros:

```bash
cmake -S . -B build -G Ninja -DGUARD_BUILD_TESTS=ON && cmake --build build
python3 tests/run.py <pasta Server> <pawncc> build
```

Os jogadores são simulados dentro do servidor. O teste não substitui uma sessão com clientes reais do jogo. Nunca copie `GuardHarness` para um servidor em produção.

## Referências

- [open.mp](https://github.com/openmultiplayer/open.mp) e [open.mp-sdk](https://github.com/openmultiplayer/open.mp-sdk)
- [Wiki do Pawn.RakNet](https://github.com/katursis/Pawn.RakNet/wiki): formatos dos pacotes e correções conhecidas
- [samp-weapon-config](https://github.com/oscar-broman/samp-weapon-config): dano, alcance e cadência das armas

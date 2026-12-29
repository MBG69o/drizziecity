#if defined _INC_drizzie_guard
	#endinput
#endif
#define _INC_drizzie_guard

/*
 * DrizzieGuard - protecao e utilidades para open.mp.
 * Copie DrizzieGuard.so (Linux) ou DrizzieGuard.dll (Windows) para components/ e
 * inclua este arquivo DEPOIS de <open.mp> ou <a_samp>.
 */

enum GUARD_CHECK
{
	GUARD_NONE = -1,
	GUARD_FAKE_KILL,        // morte atribuida a quem nao estava por perto
	GUARD_DAMAGE,           // dano acima do maximo da arma
	GUARD_DAMAGE_RANGE,     // dano alem do alcance da arma
	GUARD_BULLET,           // tiro com dados impossiveis
	GUARD_RAPID_FIRE,       // cadencia acima do possivel
	GUARD_VEHICLE_WARP,     // apareceu em um veiculo sem entrar nele
	GUARD_VEHICLE_TROLL,    // teletransportou veiculo vazio
	GUARD_VEHICLE_EXPLODE,  // destruiu veiculos em massa
	GUARD_VEHICLE_ENTER,    // entrou em veiculo distante
	GUARD_TUNING,           // instalou peca fora da oficina
	GUARD_TUNING_INVALID,   // cor/pintura invalida (derruba outros clientes)
	GUARD_PICKUP,           // coletou pickup distante
	GUARD_FLOOD,            // mensagens em excesso
	GUARD_INVISIBLE,        // posicao falsa sobre objeto
	GUARD_MONEY,            // dinheiro nao entregue pelo servidor
	GUARD_WEAPON,           // arma nao entregue pelo servidor
	GUARD_ARMOUR,           // colete nao entregue pelo servidor
	GUARD_HEALTH,           // ignorou SetPlayerHealth
	GUARD_TELEPORT,         // deslocamento impossivel
	GUARD_SPEED,            // veiculo rapido demais
	GUARD_JETPACK,          // jetpack nao entregue pelo servidor
	GUARD_CONNECTIONS       // muitas conexoes do mesmo IP
}

enum GUARD_LEVEL
{
	GUARD_LEVEL_OFF,     // nao verifica
	GUARD_LEVEL_REPORT,  // so avisa
	GUARD_LEVEL_BLOCK,   // avisa e bloqueia/corrige
	GUARD_LEVEL_KICK     // bloqueia e expulsa reincidentes (guard.kick_after em 60 s)
}

// Callbacks (todas opcionais) ------------------------------------------------

// Retorne 0 para ignorar a deteccao (nada e bloqueado nem registrado no log).
// Chamada no maximo uma vez por segundo para cada jogador e verificacao.
forward OnGuardDetect(playerid, GUARD_CHECK:check, GUARD_LEVEL:level, const info[]);

// Jogo minimizado ou no menu ESC. `duration` (ms) so e informado ao voltar.
forward OnPlayerPauseChange(playerid, bool:paused, duration);

// Protecao --------------------------------------------------------------------

native bool:DG_SetCheckLevel(GUARD_CHECK:check, GUARD_LEVEL:level);
native GUARD_LEVEL:DG_GetCheckLevel(GUARD_CHECK:check);
native DG_GetCheckName(GUARD_CHECK:check, dest[], size = sizeof (dest));

native bool:DG_SetPlayerImmune(playerid, bool:immune);
native bool:DG_IsPlayerImmune(playerid);

// Sem `check`, soma todas as verificacoes.
native DG_GetPlayerViolations(playerid, GUARD_CHECK:check = GUARD_NONE);
native bool:DG_ResetPlayerViolations(playerid);

// Dinheiro segundo o servidor (GetPlayerMoney devolve o que o cliente informa).
native DG_GetPlayerMoney(playerid);

// Jogador ---------------------------------------------------------------------

native bool:DG_IsPlayerPaused(playerid);
native DG_GetPlayerPausedTime(playerid);

// Usa o nivel de embriaguez: nao ative em quem estiver com SetPlayerDrunkLevel.
native bool:DG_TogglePlayerFPS(playerid, bool:toggle);
native DG_GetPlayerFPS(playerid);

// km/h; dentro de um veiculo, devolve a velocidade do veiculo.
native Float:DG_GetPlayerSpeed(playerid);
native Float:DG_GetVehicleSpeed(vehicleid);

// Proximidade -----------------------------------------------------------------

// Preenche `players` e devolve a quantidade. -1 = qualquer mundo/interior.
native DG_GetPlayersInRange(Float:x, Float:y, Float:z, Float:range, players[], size = sizeof (players), world = -1, interior = -1);
native DG_GetClosestPlayer(playerid, Float:range);   // INVALID_PLAYER_ID se nao houver
native DG_GetClosestVehicle(playerid, Float:range);  // INVALID_VEHICLE_ID se nao houver

// Mensagens (dividem textos longos em linhas, mantendo a cor) --------------------

native DG_SendLongMessage(playerid, colour, const message[]);
native DG_SendLongMessageToAll(colour, const message[]);

// Chat local: mesmo mundo e interior de `playerid`, inclusive ele. Devolve quantos receberam.
native DG_SendRangeMessage(playerid, Float:range, colour, const message[]);

// Texto -------------------------------------------------------------------------

native DG_FormatMoney(amount, dest[], size = sizeof (dest), const prefix[] = "R$ ", separator = '.');
native DG_FormatDuration(seconds, dest[], size = sizeof (dest));  // HH:MM:SS
native bool:DG_IsRoleplayName(const name[]);                      // Nome_Sobrenome

// Texto hexadecimal imprevisivel (codigos de vinculo com Discord/site). Ocupa todo o `dest`.
native DG_RandomToken(dest[], size = sizeof (dest));

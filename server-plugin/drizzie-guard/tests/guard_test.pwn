#include <open.mp>
#include <drizzie_guard>

new gFailures;

stock Expect(bool:ok, const name[])
{
	printf("NATIVE %s %s", ok ? "OK" : "FALHOU", name);
	if (!ok) gFailures++;
}

main() {}

public OnGameModeInit()
{
	AddPlayerClass(0, 0.0, 0.0, 3.0, 0.0, WEAPON_FIST, 0, WEAPON_FIST, 0, WEAPON_FIST, 0);

	new text[64];
	DG_FormatMoney(1234567, text);
	Expect(!strcmp(text, "R$ 1.234.567"), "FormatMoney");
	DG_FormatMoney(cellmin, text, _, "$", ',');
	Expect(!strcmp(text, "-$2,147,483,648"), "FormatMoney cellmin");
	DG_FormatMoney(999, text, 4);
	Expect(strlen(text) == 3, "FormatMoney respeita size");
	DG_FormatDuration(3725, text);
	Expect(!strcmp(text, "01:02:05"), "FormatDuration");
	Expect(DG_IsRoleplayName("Joao_Silva"), "RoleplayName valido");
	Expect(DG_IsRoleplayName("Joao_Da_Silva"), "RoleplayName tres partes");
	Expect(!DG_IsRoleplayName("joao_silva") && !DG_IsRoleplayName("Joao") && !DG_IsRoleplayName("J_S")
		&& !DG_IsRoleplayName("Joao_") && !DG_IsRoleplayName("") && !DG_IsRoleplayName("Joao_S1lva"), "RoleplayName invalidos");
	new one[17], two[17];
	DG_RandomToken(one);
	DG_RandomToken(two);
	Expect(strlen(one) == 16 && strcmp(one, two), "RandomToken");
	Expect(DG_GetCheckLevel(GUARD_FAKE_KILL) == GUARD_LEVEL_BLOCK, "GetCheckLevel");
	Expect(DG_SetCheckLevel(GUARD_TUNING, GUARD_LEVEL_OFF) && DG_GetCheckLevel(GUARD_TUNING) == GUARD_LEVEL_OFF, "SetCheckLevel");
	Expect(!DG_SetCheckLevel(GUARD_CHECK:99, GUARD_LEVEL_OFF), "SetCheckLevel invalido");
	DG_GetCheckName(GUARD_CONNECTIONS, text);
	Expect(!strcmp(text, "connections"), "GetCheckName (enum alinhado)");
	Expect(DG_GetPlayerMoney(500) == 0 && DG_GetClosestVehicle(-1, 5.0) == INVALID_VEHICLE_ID, "IDs invalidos");
	return 1;
}

public OnPlayerConnect(playerid)
{
	new name[MAX_PLAYER_NAME + 1];
	GetPlayerName(playerid, name);
	if (!strcmp(name, "Admin_Imune")) DG_SetPlayerImmune(playerid, true);
	return 1;
}

public OnGuardDetect(playerid, GUARD_CHECK:check, GUARD_LEVEL:level, const info[])
{
	new name[MAX_PLAYER_NAME + 1], id[24];
	GetPlayerName(playerid, name);
	DG_GetCheckName(check, id);
	printf("DETECT %s %s %d %s", name, id, _:level, info);
	return strcmp(name, "Caso_Ignorado") != 0;
}

public OnPlayerPauseChange(playerid, bool:paused, duration)
{
	new name[MAX_PLAYER_NAME + 1];
	GetPlayerName(playerid, name);
	printf("PAUSE %s %d %d", name, paused, duration > 2000);
	return 1;
}

public OnPlayerText(playerid, text[])
{
	static bool:done;
	if (done) return 1;
	done = true;

	new ids[MAX_PLAYERS], Float:x, Float:y, Float:z;
	GetPlayerPos(playerid, x, y, z);
	Expect(DG_GetPlayersInRange(x, y, z, 20.0, ids) == 4, "GetPlayersInRange");
	Expect(DG_GetPlayersInRange(x, y, z, 20.0, ids, 2) == 2, "GetPlayersInRange respeita size");
	Expect(DG_GetPlayersInRange(x, y, z, 20.0, ids, _, 7) == 0, "GetPlayersInRange mundo");
	Expect(DG_GetClosestPlayer(playerid, 50.0) != INVALID_PLAYER_ID, "GetClosestPlayer");
	Expect(DG_GetClosestVehicle(playerid, 50.0) != INVALID_VEHICLE_ID, "GetClosestVehicle");
	Expect(DG_GetClosestVehicle(playerid, 1.0) == INVALID_VEHICLE_ID, "GetClosestVehicle fora do alcance");
	Expect(DG_GetPlayerSpeed(playerid) == 0.0, "GetPlayerSpeed");
	new long[400];
	for (new i = 0; i < 70; i++) strcat(long, "teste ");
	Expect(DG_SendLongMessage(playerid, -1, long) == 3, "SendLongMessage");
	Expect(DG_SendRangeMessage(playerid, 20.0, -1, "oi") == 4, "SendRangeMessage");
	Expect(DG_GetPlayerViolations(playerid) == 0, "sem infracoes em jogo normal");
	printf("NATIVE_FAILURES %d", gFailures);
	return 1;
}

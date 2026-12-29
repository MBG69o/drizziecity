#include "guard.hpp"
#include "text.hpp"

#include <Server/Components/Pawn/pawn.hpp>
#include <climits>
#include <cmath>

using Impl::String;

static IPawnComponent* pawnComponent = nullptr;

void setNativesPawn(IPawnComponent* pawn)
{
	pawnComponent = pawn;
}

namespace
{
constexpr size_t MAX_MESSAGE = 144; // limite de SendClientMessage

int argCount(const cell* params) { return params[0] / int(sizeof(cell)); }

float asFloat(cell value) { return amx_ctof(value); }

cell fromFloat(float value) { return amx_ftoc(value); }

IPlayer* playerAt(cell id)
{
	return guard && id >= 0 && id < PLAYER_POOL_SIZE ? guard->core->getPlayers().get(id) : nullptr;
}

cell* address(AMX* amx, cell param)
{
	IPawnScript* script = pawnComponent ? pawnComponent->getScript(amx) : nullptr;
	cell* out = nullptr;
	return script && script->GetAddr(param, &out) == AMX_ERR_NONE ? out : nullptr;
}

String stringAt(AMX* amx, cell param)
{
	cell* source = address(amx, param);
	int length = 0;
	if (!source || pawnComponent->getScript(amx)->StrLen(source, &length) != AMX_ERR_NONE || length <= 0)
	{
		return {};
	}
	std::vector<char> buffer(length + 1);
	pawnComponent->getScript(amx)->GetString(buffer.data(), source, false, buffer.size());
	return String(buffer.data());
}

cell store(AMX* amx, cell param, cell size, const std::string& text)
{
	cell* dest = address(amx, param);
	if (!dest || size <= 0)
	{
		return 0;
	}
	pawnComponent->getScript(amx)->SetString(dest, StringView(text.c_str(), text.size()), false, false, size);
	return cell(std::min<size_t>(text.size(), size - 1));
}

/// Protege contra .inc de outra versao: numero de parametros diferente devolve 0.
#define NATIVE(name, count)                                   \
	cell AMX_NATIVE_CALL name##_impl(AMX* amx, const cell* params); \
	cell AMX_NATIVE_CALL name(AMX* amx, const cell* params)         \
	{                                                         \
		return guard && argCount(params) == count ? name##_impl(amx, params) : 0; \
	}                                                         \
	cell AMX_NATIVE_CALL name##_impl([[maybe_unused]] AMX* amx, [[maybe_unused]] const cell* params)

bool validCheck(cell check) { return check >= 0 && check < Check_Count; }

NATIVE(DG_SetCheckLevel, 2)
{
	if (!validCheck(params[1]) || params[2] < Level_Off || params[2] > Level_Kick)
	{
		return 0;
	}
	guard->levels[params[1]] = params[2];
	return 1;
}

NATIVE(DG_GetCheckLevel, 1)
{
	return validCheck(params[1]) ? guard->levels[params[1]] : 0;
}

NATIVE(DG_GetCheckName, 3)
{
	return validCheck(params[1]) ? store(amx, params[2], params[3], CHECKS[params[1]].name) : 0;
}

NATIVE(DG_SetPlayerImmune, 2)
{
	if (!playerAt(params[1]))
	{
		return 0;
	}
	guard->players[params[1]].immune = params[2] != 0;
	return 1;
}

NATIVE(DG_IsPlayerImmune, 1)
{
	return playerAt(params[1]) && guard->players[params[1]].immune;
}

NATIVE(DG_GetPlayerViolations, 2)
{
	if (!playerAt(params[1]))
	{
		return 0;
	}
	const auto& violations = guard->players[params[1]].violations;
	if (validCheck(params[2]))
	{
		return violations[params[2]].total;
	}
	int total = 0;
	for (const Violation& violation : violations)
	{
		total += violation.total;
	}
	return params[2] == -1 ? total : 0;
}

NATIVE(DG_ResetPlayerViolations, 1)
{
	if (!playerAt(params[1]))
	{
		return 0;
	}
	guard->players[params[1]].violations = {};
	return 1;
}

NATIVE(DG_GetPlayerMoney, 1)
{
	return playerAt(params[1]) ? cell(guard->players[params[1]].money) : 0;
}

NATIVE(DG_IsPlayerPaused, 1)
{
	return playerAt(params[1]) && guard->players[params[1]].paused;
}

NATIVE(DG_GetPlayerPausedTime, 1)
{
	if (!playerAt(params[1]) || !guard->players[params[1]].paused)
	{
		return 0;
	}
	return cell(duration_cast<Milliseconds>(Time::now() - guard->players[params[1]].pausedSince).count());
}

NATIVE(DG_TogglePlayerFPS, 2)
{
	IPlayer* player = playerAt(params[1]);
	if (!player)
	{
		return 0;
	}
	GuardState& state = guard->players[params[1]];
	const bool enable = params[2] != 0;
	if (state.fpsEnabled != enable)
	{
		state.fpsEnabled = enable;
		state.fps = 0;
		state.lastDrunk = 0;
		player->setDrunkLevel(enable ? 2000 : 0);
	}
	return 1;
}

NATIVE(DG_GetPlayerFPS, 1)
{
	return playerAt(params[1]) ? guard->players[params[1]].fps : 0;
}

float kmh(Vector3 velocity) { return glm::length(velocity) * 180.f; }

NATIVE(DG_GetPlayerSpeed, 1)
{
	IPlayer* player = playerAt(params[1]);
	if (!player)
	{
		return fromFloat(0.f);
	}
	const PlayerState state = player->getState();
	if (state == PlayerState_Driver || state == PlayerState_Passenger)
	{
		IPlayerVehicleData* data = queryExtension<IPlayerVehicleData>(player);
		IVehicle* vehicle = data ? data->getVehicle() : nullptr;
		return fromFloat(vehicle ? kmh(vehicle->getVelocity()) : 0.f);
	}
	return fromFloat(kmh(player->getVelocity()));
}

NATIVE(DG_GetVehicleSpeed, 1)
{
	IVehicle* vehicle = guard->vehicles ? guard->vehicles->get(params[1]) : nullptr;
	return fromFloat(vehicle ? kmh(vehicle->getVelocity()) : 0.f);
}

bool isPlaying(const IPlayer& player)
{
	const PlayerState state = player.getState();
	return state >= PlayerState_OnFoot && state <= PlayerState_Passenger;
}

/// DG_GetPlayersInRange(Float:x, Float:y, Float:z, Float:range, players[], size, world, interior)
NATIVE(DG_GetPlayersInRange, 8)
{
	cell* out = address(amx, params[5]);
	if (!out)
	{
		return 0;
	}
	const Vector3 centre(asFloat(params[1]), asFloat(params[2]), asFloat(params[3]));
	const float range = asFloat(params[4]);
	cell count = 0;
	for (IPlayer* player : guard->core->getPlayers().entries())
	{
		if (count >= params[6])
		{
			break;
		}
		if (isPlaying(*player)
			&& (params[7] == -1 || player->getVirtualWorld() == params[7])
			&& (params[8] == -1 || int(player->getInterior()) == params[8])
			&& glm::distance(player->getPosition(), centre) <= range)
		{
			out[count++] = player->getID();
		}
	}
	return count;
}

NATIVE(DG_GetClosestPlayer, 2)
{
	IPlayer* player = playerAt(params[1]);
	float best = asFloat(params[2]);
	int id = INVALID_PLAYER_ID;
	if (player)
	{
		for (IPlayer* other : guard->core->getPlayers().entries())
		{
			if (other == player || !isPlaying(*other) || other->getVirtualWorld() != player->getVirtualWorld() || other->getInterior() != player->getInterior())
			{
				continue;
			}
			const float distance = glm::distance(other->getPosition(), player->getPosition());
			if (distance <= best)
			{
				best = distance;
				id = other->getID();
			}
		}
	}
	return id;
}

NATIVE(DG_GetClosestVehicle, 2)
{
	IPlayer* player = playerAt(params[1]);
	float best = asFloat(params[2]);
	int id = INVALID_VEHICLE_ID;
	if (player && guard->vehicles)
	{
		for (IVehicle* vehicle : *guard->vehicles)
		{
			if (vehicle->isDead() || vehicle->getVirtualWorld() != player->getVirtualWorld())
			{
				continue;
			}
			const float distance = glm::distance(vehicle->getPosition(), player->getPosition());
			if (distance <= best)
			{
				best = distance;
				id = vehicle->getID();
			}
		}
	}
	return id;
}

NATIVE(DG_SendLongMessage, 3)
{
	IPlayer* player = playerAt(params[1]);
	if (!player)
	{
		return 0;
	}
	const auto lines = splitMessage(stringAt(amx, params[3]), MAX_MESSAGE);
	for (const std::string& line : lines)
	{
		player->sendClientMessage(Colour::FromRGBA(params[2]), StringView(line.c_str(), line.size()));
	}
	return cell(lines.size());
}

NATIVE(DG_SendLongMessageToAll, 2)
{
	const auto lines = splitMessage(stringAt(amx, params[2]), MAX_MESSAGE);
	for (const std::string& line : lines)
	{
		guard->core->getPlayers().sendClientMessageToAll(Colour::FromRGBA(params[1]), StringView(line.c_str(), line.size()));
	}
	return cell(lines.size());
}

/// DG_SendRangeMessage(playerid, Float:range, colour, const message[]) -> jogadores que receberam
NATIVE(DG_SendRangeMessage, 4)
{
	IPlayer* source = playerAt(params[1]);
	if (!source)
	{
		return 0;
	}
	const auto lines = splitMessage(stringAt(amx, params[4]), MAX_MESSAGE);
	cell count = 0;
	for (IPlayer* player : guard->core->getPlayers().players())
	{
		if (player != source
			&& (!isPlaying(*player) || player->getVirtualWorld() != source->getVirtualWorld() || player->getInterior() != source->getInterior()
				|| glm::distance(player->getPosition(), source->getPosition()) > asFloat(params[2])))
		{
			continue;
		}
		for (const std::string& line : lines)
		{
			player->sendClientMessage(Colour::FromRGBA(params[3]), StringView(line.c_str(), line.size()));
		}
		++count;
	}
	return count;
}

NATIVE(DG_FormatMoney, 5)
{
	return store(amx, params[2], params[3], formatMoney(params[1], stringAt(amx, params[4]), char(params[5])));
}

NATIVE(DG_FormatDuration, 3)
{
	return store(amx, params[2], params[3], formatDuration(params[1]));
}

NATIVE(DG_IsRoleplayName, 1)
{
	return isRoleplayName(stringAt(amx, params[1]));
}

NATIVE(DG_RandomToken, 2)
{
	return params[2] > 1 && params[2] <= 1024 ? store(amx, params[1], params[2], randomToken(params[2] - 1)) : 0;
}
}

void registerNatives(IPawnScript& script)
{
#define ENTRY(name) { #name, name }
	static const AMX_NATIVE_INFO natives[] = {
		ENTRY(DG_SetCheckLevel),
		ENTRY(DG_GetCheckLevel),
		ENTRY(DG_GetCheckName),
		ENTRY(DG_SetPlayerImmune),
		ENTRY(DG_IsPlayerImmune),
		ENTRY(DG_GetPlayerViolations),
		ENTRY(DG_ResetPlayerViolations),
		ENTRY(DG_GetPlayerMoney),
		ENTRY(DG_IsPlayerPaused),
		ENTRY(DG_GetPlayerPausedTime),
		ENTRY(DG_TogglePlayerFPS),
		ENTRY(DG_GetPlayerFPS),
		ENTRY(DG_GetPlayerSpeed),
		ENTRY(DG_GetVehicleSpeed),
		ENTRY(DG_GetPlayersInRange),
		ENTRY(DG_GetClosestPlayer),
		ENTRY(DG_GetClosestVehicle),
		ENTRY(DG_SendLongMessage),
		ENTRY(DG_SendLongMessageToAll),
		ENTRY(DG_SendRangeMessage),
		ENTRY(DG_FormatMoney),
		ENTRY(DG_FormatDuration),
		ENTRY(DG_IsRoleplayName),
		ENTRY(DG_RandomToken),
	};
#undef ENTRY
	script.Register(natives, int(sizeof(natives) / sizeof(natives[0])));
}

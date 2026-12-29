#include "guard.hpp"

#include <Server/Components/Pawn/pawn.hpp>
#include <bitstream.hpp>
#include <cmath>
#include <cstdarg>
#include <cstdio>
#include <cstring>

using Impl::String;

Guard* guard = nullptr;

namespace
{
constexpr float KMH = 180.f; // unidade de velocidade do GTA -> km/h
constexpr auto SYNC_GRACE = Milliseconds(3000); // tempo para o cliente aplicar algo enviado pelo servidor
constexpr auto REPORT_INTERVAL = Seconds(1);
constexpr auto KICK_WINDOW = Seconds(60);
constexpr auto DAMAGE_MEMORY = Seconds(10);

template <typename T>
bool peek(NetworkBitStream& bs, int offset, T& out)
{
	if (offset + int(sizeof(T)) > bs.GetNumberOfBytesUsed())
	{
		return false;
	}
	memcpy(&out, bs.GetData() + offset, sizeof(T));
	return true;
}

template <typename T>
void poke(NetworkBitStream& bs, int offset, T value)
{
	memcpy(bs.GetData() + offset, &value, sizeof(T));
}

bool finite(const Vector3& v)
{
	return std::isfinite(v.x) && std::isfinite(v.y) && std::isfinite(v.z);
}

float distance2D(const Vector3& a, const Vector3& b)
{
	return std::hypot(a.x - b.x, a.y - b.y);
}

bool isTrain(int model)
{
	return model == 449 || model == 537 || model == 538 || model == 569 || model == 570 || model == 590;
}
}

class DrizzieGuard final : public IComponent,
						   public Guard,
						   public CoreEventHandler,
						   public NetworkInEventHandler,
						   public NetworkOutEventHandler,
						   public PoolEventHandler<IPlayer>,
						   public PlayerConnectEventHandler,
						   public PlayerSpawnEventHandler,
						   public PlayerDamageEventHandler,
						   public PawnEventHandler
{
private:
	IPawnComponent* pawn = nullptr;
	IPickupsComponent* pickups = nullptr;
	bool attached = false;

	int* maxPerIP = nullptr;
	int* kickAfter = nullptr;
	int* pauseAfter = nullptr;
	int* maxSpeed = nullptr;
	bool* logEnabled = nullptr;
	bool* entryMarkers = nullptr;

	// lastHit[vitima][agressor]: quando a vitima informou dano recebido desse agressor.
	StaticArray<StaticArray<TimePoint, PLAYER_POOL_SIZE>, PLAYER_POOL_SIZE> lastHit {};

	GuardState& stateOf(const IPlayer& player)
	{
		return players[player.getID()];
	}

	void clear(int pid)
	{
		players[pid] = GuardState {};
		for (int i = 0; i != PLAYER_POOL_SIZE; ++i)
		{
			lastHit[pid][i] = TimePoint {};
			lastHit[i][pid] = TimePoint {};
		}
	}

	template <typename... Args>
	bool callScripts(const char* name, Args... args)
	{
		if (!pawn)
		{
			return true;
		}
		bool result = true;
		for (IPawnScript* script : pawn->sideScripts())
		{
			result = script->Call(name, DefaultReturnValue_True, args...) && result;
		}
		if (IPawnScript* script = pawn->mainScript())
		{
			result = script->Call(name, DefaultReturnValue_True, args...) && result;
		}
		return result;
	}

	/// Registra uma infracao. Devolve true quando o dado deve ser bloqueado ou corrigido.
	__ATTRIBUTE__((__format__(__printf__, 4, 5)))
	bool flag(IPlayer& player, Check check, const char* format, ...)
	{
		const int level = levels[check];
		const int pid = player.getID();
		GuardState& state = players[pid];
		if (level == Level_Off || state.immune)
		{
			return false;
		}

		Violation& violation = state.violations[check];
		const TimePoint now = Time::now();
		++violation.total;

		// Um cheat pode gerar centenas de infracoes por segundo: o script recebe no maximo uma
		// por segundo e a resposta dele vale para as demais. A contagem para expulsar segue o
		// mesmo ritmo, para que um unico engasgo de rede nao expulse ninguem.
		if (violation.total == 1 || now - violation.lastReport >= REPORT_INTERVAL)
		{
			violation.lastReport = now;
			if (now - violation.windowStart > KICK_WINDOW)
			{
				violation.windowStart = now;
				violation.recent = 0;
			}
			++violation.recent;
			char info[128];
			va_list args;
			va_start(args, format);
			vsnprintf(info, sizeof(info), format, args);
			va_end(args);

			const String name(player.getName());
			const bool accepted = callScripts("OnGuardDetect", pid, int(check), level, StringView(info));
			if (core->getPlayers().get(pid) != &player)
			{
				return true; // o script removeu o jogador
			}
			violation.accepted = accepted;
			if (accepted && *logEnabled)
			{
				core->logLn(LogLevel::Warning, "[guard] %s (%d): %s - %s", name.c_str(), pid, CHECKS[check].name, info);
			}
		}

		if (!violation.accepted)
		{
			return false;
		}
		if (level == Level_Kick && violation.recent >= *kickAfter)
		{
			state.kicking = true; // efetivado no proximo tick, fora do processamento do pacote
		}
		return level >= Level_Block;
	}

	void allowMove(GuardState& state)
	{
		state.posGrant = true;
		state.posGrantTime = Time::now();
	}

	// ---------------------------------------------------------------- RPCs recebidas

	void sanitizeDeath(IPlayer& player, NetworkBitStream& bs)
	{
		uint8_t reason;
		uint16_t killerId;
		if (!peek(bs, 0, reason) || !peek(bs, 1, killerId) || killerId == INVALID_PLAYER_ID)
		{
			return;
		}
		IPlayer* killer = core->getPlayers().get(killerId);
		if (!killer || killer == &player || killer->isStreamedInForPlayer(player))
		{
			return;
		}
		if (Time::now() - lastHit[player.getID()][killerId] <= DAMAGE_MEMORY)
		{
			return;
		}
		if (flag(player, Check_FakeKill, "assassino %d nao estava por perto", killerId))
		{
			poke<uint16_t>(bs, 1, INVALID_PLAYER_ID); // a morte vale, mas sem assassino
		}
	}

	bool checkDamage(IPlayer& player, NetworkBitStream& bs)
	{
		bool taking = false;
		int otherId = INVALID_PLAYER_ID;
		float amount = 0.f;
		uint32_t weapon = 0;
		if (!bs.readBIT(taking) || !bs.readUINT16(otherId) || !bs.readFLOAT(amount) || !bs.readUINT32(weapon))
		{
			return true; // malformado: o proprio servidor descarta
		}

		const GunInfo* gun = gunInfo(weapon);
		const float limit = gun && otherId != INVALID_PLAYER_ID ? gun->maxDamage + 0.5f : 1000.f;
		if (amount > limit)
		{
			if (flag(player, Check_Damage, "dano %.1f com a arma %u (maximo %.1f)", amount, weapon, limit))
			{
				return false;
			}
		}

		IPlayer* other = core->getPlayers().get(otherId);
		if (gun && other)
		{
			const float distance = glm::distance(player.getPosition(), other->getPosition());
			if (distance > gun->range + 25.f
				&& flag(player, Check_DamageRange, "dano a %.0f m com a arma %u (alcance %.0f)", distance, weapon, gun->range))
			{
				return false;
			}
		}
		return true;
	}

	bool checkTuning(IPlayer& player, NetworkBitStream& bs)
	{
		uint32_t arg1, arg2, type;
		if (!peek(bs, 4, arg1) || !peek(bs, 8, arg2) || !peek(bs, 12, type))
		{
			return !flag(player, Check_TuningInvalid, "mensagem incompleta");
		}
		if (type == VehicleSCMEvent_SetPaintjob && arg1 > 3)
		{
			return !flag(player, Check_TuningInvalid, "pintura %u", arg1);
		}
		if (type == VehicleSCMEvent_SetColour && (arg1 > 255 || arg2 > 255))
		{
			return !flag(player, Check_TuningInvalid, "cores %u e %u", arg1, arg2);
		}
		if (type == VehicleSCMEvent_AddComponent)
		{
			IPlayerVehicleData* data = queryExtension<IPlayerVehicleData>(player);
			if (data && !data->isInModShop())
			{
				return !flag(player, Check_Tuning, "peca %u fora da oficina", arg1);
			}
		}
		return true;
	}

	bool checkEnterVehicle(IPlayer& player, NetworkBitStream& bs)
	{
		uint16_t vehicleId;
		if (!vehicles || !peek(bs, 0, vehicleId))
		{
			return true;
		}
		IVehicle* vehicle = vehicles->get(vehicleId);
		if (!vehicle)
		{
			return true;
		}
		const int model = vehicle->getModel();
		const float limit = model == 577 || model == 592 || model == 553 ? 120.f : 50.f;
		const float distance = glm::distance(player.getPosition(), vehicle->getPosition());
		if (!isTrain(model) && distance > limit
			&& flag(player, Check_VehicleEnter, "veiculo %d a %.0f m", vehicleId, distance))
		{
			return false;
		}
		stateOf(player).enterVehicle = vehicleId;
		return true;
	}

	bool checkPickup(IPlayer& player, NetworkBitStream& bs)
	{
		int32_t clientId;
		IPlayerPickupData* data = queryExtension<IPlayerPickupData>(player);
		if (!pickups || !data || !peek(bs, 0, clientId))
		{
			return true;
		}
		const int id = data->fromClientID(clientId);
		IPickup* pickup = id ? pickups->get(id) : nullptr;
		if (!pickup)
		{
			return true;
		}
		const float distance = glm::distance(player.getPosition(), pickup->getPosition());
		if (distance > 40.f && flag(player, Check_Pickup, "pickup a %.0f m", distance))
		{
			return false;
		}

		GuardState& state = stateOf(player);
		const int model = pickup->getModel();
		if (const int weapon = weaponFromPickupModel(model))
		{
			state.weapons.set(weapon);
		}
		else if (model == MODEL_ARMOUR_PICKUP)
		{
			state.armourCeil = std::max(state.armourCeil, 100.f);
			state.armourSet = Time::now();
		}
		else if (model == MODEL_JETPACK_PICKUP)
		{
			state.jetpack = true;
		}
		return true;
	}

	bool checkVehicleDeath(IPlayer& player, NetworkBitStream& bs)
	{
		uint16_t vehicleId;
		if (!vehicles || !peek(bs, 0, vehicleId))
		{
			return true;
		}
		IVehicle* vehicle = vehicles->get(vehicleId);
		if (!vehicle || vehicle->getDriver() == &player)
		{
			return true;
		}
		// Explosoes em cadeia existem; dezenas de veiculos vazios em segundos, nao.
		return stateOf(player).vehicleDeaths.take({ 1.f, 8.f }, Time::now())
			|| !flag(player, Check_VehicleExplode, "muitos veiculos destruidos (ultimo: %d)", vehicleId);
	}

	// ---------------------------------------------------------------- Pacotes de sincronizacao

	/// `healthOffset`: posicao dos bytes de vida e colete no pacote.
	void checkVitals(IPlayer& player, NetworkBitStream& bs, int healthOffset)
	{
		uint8_t health, armour;
		if (!peek(bs, healthOffset, health) || !peek(bs, healthOffset + 1, armour))
		{
			return;
		}
		GuardState& state = stateOf(player);
		const TimePoint now = Time::now();

		// Acima de 255 o valor da a volta no byte enviado pelo cliente; nao da para comparar.
		if (state.armourCeil <= 255.f)
		{
			if (armour > state.armourCeil + 1.f)
			{
				if (now - state.armourSet > SYNC_GRACE)
				{
					if (flag(player, Check_Armour, "colete %d, esperado ate %.0f", armour, state.armourCeil))
					{
						poke<uint8_t>(bs, healthOffset + 1, uint8_t(state.armourCeil));
					}
					else
					{
						state.armourCeil = armour;
					}
				}
			}
			else if (now - state.armourSet > SYNC_GRACE)
			{
				state.armourCeil = armour;
			}
		}

		if (state.healthPending && now - state.healthSet > SYNC_GRACE)
		{
			state.healthLowest = std::min(state.healthLowest, float(health));
			if (++state.healthSamples >= 20)
			{
				state.healthPending = false;
				const float target = state.healthTarget;
				if (state.healthLowest > target + 10.f
					&& flag(player, Check_Health, "ignorou SetPlayerHealth(%.0f), segue com %.0f", target, state.healthLowest))
				{
					player.setHealth(target);
				}
			}
		}
	}

	bool checkMove(IPlayer& player, const Vector3& pos, float base, float perSecond)
	{
		GuardState& state = stateOf(player);
		const TimePoint now = Time::now();
		if (state.hasPos)
		{
			const float seconds = duration_cast<Milliseconds>(now - state.posTime).count() / 1000.f;
			const float moved = distance2D(pos, state.pos);
			const float limit = base + perSecond * seconds;
			if (moved > limit)
			{
				if (state.posGrant)
				{
					state.posGrant = false;
				}
				else if (flag(player, Check_Teleport, "andou %.0f m em %.1f s", moved, seconds))
				{
					if (now - state.posFixed > SYNC_GRACE)
					{
						state.posFixed = now;
						const Vector3 back = state.pos;
						player.setPosition(back);
						state.posGrant = false; // voltar para `back` nao precisa de permissao
					}
					return false;
				}
			}
			else if (state.posGrant && now - state.posGrantTime > Seconds(10))
			{
				state.posGrant = false; // o servidor moveu para perto; a permissao nao acumula
			}
		}
		state.hasPos = true;
		state.pos = pos;
		state.posTime = now;
		return true;
	}

	bool checkFoot(IPlayer& player, NetworkBitStream& bs)
	{
		Vector3 pos, surfOffset;
		uint8_t action;
		uint16_t surfId;
		if (!peek(bs, 7, pos) || !peek(bs, 38, action) || !peek(bs, 51, surfOffset) || !peek(bs, 63, surfId) || !finite(pos) || !finite(surfOffset))
		{
			return true;
		}
		GuardState& state = stateOf(player);
		const TimePoint now = Time::now();
		checkVitals(player, bs, 35);

		if (action == SpecialAction_Jetpack && !state.jetpack && now - state.jetpackRevoked > SYNC_GRACE)
		{
			if (flag(player, Check_Jetpack, "jetpack nao entregue pelo servidor"))
			{
				poke<uint8_t>(bs, 38, SpecialAction_None);
				state.jetpackRevoked = now; // novo prazo antes de repetir a correcao
				player.setAction(SpecialAction_None);
			}
		}

		// O servidor ja limita a distancia em veiculos; em objetos, nao.
		if (surfId >= VEHICLE_POOL_SIZE && glm::length(surfOffset) > 300.f
			&& flag(player, Check_Invisible, "deslocamento %.0f sobre objeto", glm::length(surfOffset)))
		{
			poke<uint16_t>(bs, 63, 0);
			poke(bs, 51, Vector3(0.f));
			surfId = 0;
		}

		if (surfId)
		{
			state.hasPos = false; // carregado por veiculo/objeto: a velocidade nao e do jogador
			return true;
		}
		return checkMove(player, pos, 50.f, 40.f);
	}

	/// O jogador anunciou a entrada no veiculo, foi colocado pelo servidor ou ja estava nele?
	bool checkVehicleOwner(IPlayer& player, int vehicleId)
	{
		GuardState& state = stateOf(player);
		if (vehicleId == state.enterVehicle || vehicleId == state.putVehicle)
		{
			return true;
		}
		IPlayerVehicleData* data = queryExtension<IPlayerVehicleData>(player);
		if (data && data->getVehicle() && data->getVehicle()->getID() == vehicleId)
		{
			return true;
		}
		if (flag(player, Check_VehicleWarp, "apareceu no veiculo %d sem entrar nele", vehicleId))
		{
			return false;
		}
		state.enterVehicle = vehicleId;
		return true;
	}

	bool checkDriver(IPlayer& player, NetworkBitStream& bs)
	{
		uint16_t vehicleId;
		Vector3 pos, velocity;
		if (!peek(bs, 1, vehicleId) || !peek(bs, 25, pos) || !peek(bs, 37, velocity) || !finite(pos) || !finite(velocity))
		{
			return true;
		}
		if (!vehicles || !vehicles->get(vehicleId))
		{
			return true;
		}
		if (!checkVehicleOwner(player, vehicleId))
		{
			return false;
		}
		allowVehicleWeapons(player, vehicleId);
		checkVitals(player, bs, 53);

		const float speed = std::hypot(velocity.x, velocity.y) * KMH;
		if (speed > *maxSpeed && flag(player, Check_Speed, "%.0f km/h", speed))
		{
			return false;
		}
		return checkMove(player, pos, 100.f, 150.f);
	}

	bool checkPassenger(IPlayer& player, NetworkBitStream& bs)
	{
		uint16_t vehicleId;
		if (!vehicles || !peek(bs, 1, vehicleId) || !vehicles->get(vehicleId))
		{
			return true;
		}
		if (!checkVehicleOwner(player, vehicleId))
		{
			return false;
		}
		allowVehicleWeapons(player, vehicleId);
		checkVitals(player, bs, 5);
		stateOf(player).hasPos = false;
		return true;
	}

	bool checkUnoccupied(IPlayer& player, NetworkBitStream& bs)
	{
		uint16_t vehicleId;
		Vector3 pos;
		if (!vehicles || !peek(bs, 1, vehicleId) || !peek(bs, 28, pos) || !finite(pos))
		{
			return true;
		}
		IVehicle* vehicle = vehicles->get(vehicleId);
		if (!vehicle || isTrain(vehicle->getModel()))
		{
			return true;
		}
		const float moved = distance2D(pos, vehicle->getPosition());
		return moved <= 100.f || !flag(player, Check_VehicleTroll, "moveu o veiculo vazio %d por %.0f m", vehicleId, moved);
	}

	bool checkBullet(IPlayer& player, NetworkBitStream& bs)
	{
		uint8_t hitType, weapon;
		Vector3 origin, offset;
		if (!peek(bs, 1, hitType) || !peek(bs, 4, origin) || !peek(bs, 28, offset) || !peek(bs, 40, weapon) || !finite(origin) || !finite(offset))
		{
			return true;
		}
		if (hitType > PlayerBulletHitType_PlayerObject)
		{
			return !flag(player, Check_Bullet, "tipo de alvo %d", hitType);
		}
		const float fromPlayer = glm::distance(origin, player.getPosition());
		if (fromPlayer > 100.f)
		{
			return !flag(player, Check_Bullet, "tiro saiu a %.0f m do jogador", fromPlayer);
		}
		if (hitType == PlayerBulletHitType_Player && glm::length(offset) > 20.f)
		{
			return !flag(player, Check_Bullet, "acerto a %.0f m do corpo do alvo", glm::length(offset));
		}

		const GunInfo* gun = gunInfo(weapon);
		if (gun)
		{
			GuardState& state = stateOf(player);
			const float rate = 1300.f / gun->shotDelay;
			if (!state.gun[weapon].take({ rate, rate * 3.f + 5.f }, Time::now()))
			{
				return !flag(player, Check_RapidFire, "cadencia da arma %d acima do possivel", weapon);
			}
		}
		return true;
	}

	bool checkMoney(IPlayer& player, NetworkBitStream& bs)
	{
		int32_t money, drunk;
		if (!peek(bs, 1, money) || !peek(bs, 5, drunk))
		{
			return true;
		}
		GuardState& state = stateOf(player);
		const TimePoint now = Time::now();
		if (now - state.moneyChanged > SYNC_GRACE)
		{
			if (money > state.money)
			{
				if (flag(player, Check_Money, "$%d no cliente, $%lld no servidor", money, (long long)state.money))
				{
					poke<int32_t>(bs, 1, int32_t(state.money));
				}
				else
				{
					state.money = money;
				}
			}
			else
			{
				state.money = money; // gastos feitos pelo proprio jogo (oficina, Ammu-Nation...)
			}
		}

		if (state.fpsEnabled)
		{
			updateFPS(player, state, drunk, now);
		}
		return true;
	}

	/// O cliente reduz o nivel de embriaguez em 1 por quadro: a diferenca entre dois envios da o FPS.
	void updateFPS(IPlayer& player, GuardState& state, int drunk, TimePoint now)
	{
		const float seconds = duration_cast<Milliseconds>(now - state.lastDrunkTime).count() / 1000.f;
		const int frames = state.lastDrunk - drunk;
		if (state.lastDrunk > 0 && frames > 0 && seconds > 0.2f && seconds < 5.f)
		{
			state.fps = int(std::lround(frames / seconds));
		}
		state.lastDrunk = drunk;
		state.lastDrunkTime = now;
		if (drunk < 500)
		{
			player.setDrunkLevel(2000);
			state.lastDrunk = 0;
		}
	}

	void allowVehicleWeapons(IPlayer& player, int vehicleId)
	{
		const int model = vehicles->get(vehicleId)->getModel();
		if (model >= 596 && model <= 599)
		{
			stateOf(player).weapons.set(PlayerWeapon_Shotgun);
		}
		else if (model == 457)
		{
			stateOf(player).weapons.set(PlayerWeapon_GolfClub);
		}
	}

	bool weaponAllowed(IPlayer& player, int weapon)
	{
		// Paraquedas (avioes) e detonador (dado junto com a satchel) vem do proprio jogo.
		if (weapon == 0 || weapon == PlayerWeapon_Parachute || weapon == PlayerWeapon_Bomb || weapon >= 64)
		{
			return true;
		}
		if (stateOf(player).weapons.test(weapon))
		{
			return true;
		}
		if (IPlayerClassData* data = queryExtension<IPlayerClassData>(player))
		{
			for (const WeaponSlotData& slot : data->getClass().weapons)
			{
				if (slot.id == weapon)
				{
					return true;
				}
			}
		}
		return false;
	}

	bool checkWeapons(IPlayer& player, NetworkBitStream& bs)
	{
		GuardState& state = stateOf(player);
		const TimePoint now = Time::now();
		if (now - state.weaponsReset <= SYNC_GRACE)
		{
			return true;
		}
		for (int offset = 5;; offset += 4)
		{
			uint8_t weapon;
			uint16_t ammo;
			if (!peek(bs, offset + 1, weapon) || !peek(bs, offset + 2, ammo))
			{
				return true;
			}
			if (!ammo || weaponAllowed(player, weapon))
			{
				continue;
			}
			if (flag(player, Check_Weapon, "arma %d (%d balas) nao entregue pelo servidor", weapon, ammo))
			{
				if (now - state.weaponsFixed > Seconds(5))
				{
					state.weaponsFixed = now;
					restoreWeapons(player);
				}
				return false;
			}
			state.weapons.set(weapon); // somente aviso: nao repetir a cada pacote
		}
	}

	/// Retira tudo do cliente e devolve apenas o que o servidor entregou.
	void restoreWeapons(IPlayer& player)
	{
		const WeaponSlots known = player.getWeapons();
		player.resetWeapons();
		for (const WeaponSlotData& slot : known)
		{
			if (slot.id && slot.ammo && slot.id != PlayerWeapon_Bomb)
			{
				player.giveWeapon(slot);
			}
		}
	}

public:
	PROVIDE_UID(0x5D1A7C3E9B42F608);

	StringView componentName() const override { return "DrizzieGuard"; }
	SemanticVersion componentVersion() const override { return SemanticVersion(1, 0, 0, 0); }

	void provideConfiguration(ILogger& logger, IEarlyConfig& config, bool defaults) override
	{
		const auto missing = [&](const char* key)
		{
			return defaults || config.getType(key) == ConfigOptionType_None;
		};
		for (const CheckInfo& check : CHECKS)
		{
			const String key = String("guard.") + check.name;
			if (missing(key.c_str()))
			{
				config.setInt(key, check.defaultLevel);
			}
		}
		const Pair<const char*, int> numbers[] = {
			{ "guard.max_players_per_ip", 6 },
			{ "guard.kick_after", 5 },
			{ "guard.pause_after_ms", 3000 },
			{ "guard.max_vehicle_speed", 450 },
		};
		for (const auto& number : numbers)
		{
			if (missing(number.first))
			{
				config.setInt(number.first, number.second);
			}
		}
		if (missing("guard.log"))
		{
			config.setBool("guard.log", true);
		}
	}

	void onLoad(ICore* c) override
	{
		core = c;
		guard = this;
		IConfig& config = core->getConfig();
		for (int i = 0; i != Check_Count; ++i)
		{
			const int* level = config.getInt(String("guard.") + CHECKS[i].name);
			levels[i] = level && *level >= Level_Off && *level <= Level_Kick ? *level : CHECKS[i].defaultLevel;
		}

		static int defaults[] = { 6, 5, 3000, 450 };
		static bool yes = true;
		const auto toggle = [&](const char* key)
		{
			bool* value = config.getBool(key);
			return value ? value : &yes;
		};
		const auto number = [&](const char* key, int& fallback)
		{
			int* value = config.getInt(key);
			return value ? value : &fallback;
		};
		maxPerIP = number("guard.max_players_per_ip", defaults[0]);
		kickAfter = number("guard.kick_after", defaults[1]);
		pauseAfter = number("guard.pause_after_ms", defaults[2]);
		maxSpeed = number("guard.max_vehicle_speed", defaults[3]);
		logEnabled = toggle("guard.log");
		entryMarkers = toggle("game.use_entry_exit_markers");
	}

	void onInit(IComponentList* components) override
	{
		vehicles = components->queryComponent<IVehiclesComponent>();
		pickups = components->queryComponent<IPickupsComponent>();
		pawn = components->queryComponent<IPawnComponent>();
		if (pawn)
		{
			setNativesPawn(pawn);
			pawn->getEventDispatcher().addEventHandler(this);
		}

		if (core->getNetworkBitStreamVersion() != NetworkBitStream::Version)
		{
			core->logLn(LogLevel::Error, "[guard] versao de rede incompativel (servidor %d, plugin %d): protecoes DESATIVADAS. Recompile o plugin.",
				core->getNetworkBitStreamVersion(), NetworkBitStream::Version);
			return;
		}
		attached = true;
		core->getEventDispatcher().addEventHandler(this);
		IPlayerPool& pool = core->getPlayers();
		pool.getPoolEventDispatcher().addEventHandler(this, EventPriority_Highest);
		pool.getPlayerConnectDispatcher().addEventHandler(this, EventPriority_Lowest);
		pool.getPlayerSpawnDispatcher().addEventHandler(this, EventPriority_Highest);
		pool.getPlayerDamageDispatcher().addEventHandler(this, EventPriority_Highest);
		for (INetwork* network : core->getNetworks())
		{
			network->getInEventDispatcher().addEventHandler(this, EventPriority_Highest);
			network->getOutEventDispatcher().addEventHandler(this, EventPriority_Lowest);
		}
		core->printLn("[guard] DrizzieGuard 1.0.0 ativo (%d verificacoes).", int(Check_Count));
	}

	void detach()
	{
		if (!attached)
		{
			return;
		}
		attached = false;
		core->getEventDispatcher().removeEventHandler(this);
		IPlayerPool& pool = core->getPlayers();
		pool.getPoolEventDispatcher().removeEventHandler(this);
		pool.getPlayerConnectDispatcher().removeEventHandler(this);
		pool.getPlayerSpawnDispatcher().removeEventHandler(this);
		pool.getPlayerDamageDispatcher().removeEventHandler(this);
		for (INetwork* network : core->getNetworks())
		{
			network->getInEventDispatcher().removeEventHandler(this);
			network->getOutEventDispatcher().removeEventHandler(this);
		}
	}

	void onFree(IComponent* component) override
	{
		if (component == pawn)
		{
			pawn = nullptr;
			setNativesPawn(nullptr);
		}
		else if (component == vehicles)
		{
			vehicles = nullptr;
		}
		else if (component == pickups)
		{
			pickups = nullptr;
		}
		else if (component->componentType() == ComponentType::Network)
		{
			detach(); // o servidor esta encerrando
		}
	}

	~DrizzieGuard()
	{
		if (pawn)
		{
			pawn->getEventDispatcher().removeEventHandler(this);
		}
		if (core)
		{
			detach();
		}
		guard = nullptr;
	}

	void free() override { delete this; }

	void reset() override
	{
		// GMX: os jogadores continuam conectados, mas o gamemode recomeca do zero.
		for (IPlayer* player : core->getPlayers().entries())
		{
			clear(player->getID());
			stateOf(*player).moneyChanged = Time::now();
			stateOf(*player).weaponsReset = Time::now();
			stateOf(*player).armourSet = Time::now();
		}
	}

	// ---------------------------------------------------------------- Eventos

	void onAmxLoad(IPawnScript& script) override { registerNatives(script); }
	void onAmxUnload(IPawnScript& script) override { }

	void onPoolEntryCreated(IPlayer& player) override { clear(player.getID()); }
	void onPoolEntryDestroyed(IPlayer& player) override { clear(player.getID()); }

	void onPlayerConnect(IPlayer& player) override
	{
		const PeerAddress& address = player.getNetworkData().networkID.address;
		const bool local = !address.ipv6 && (address.v4 & 0xFF) == 127;
		if (player.isBot() || local || *maxPerIP <= 0)
		{
			return;
		}
		int same = 0;
		for (IPlayer* other : core->getPlayers().players())
		{
			const PeerAddress& otherAddress = other->getNetworkData().networkID.address;
			same += address.ipv6
				? otherAddress.ipv6 && memcmp(address.v6.bytes, otherAddress.v6.bytes, sizeof(address.v6.bytes)) == 0
				: !otherAddress.ipv6 && address.v4 == otherAddress.v4;
		}
		if (same > *maxPerIP && flag(player, Check_Connections, "%d jogadores no mesmo IP", same))
		{
			stateOf(player).kicking = true;
		}
	}

	void onPlayerSpawn(IPlayer& player) override
	{
		GuardState& state = stateOf(player);
		const TimePoint now = Time::now();
		state.lastSync = now;
		state.hasPos = false;
		state.armourCeil = 0.f;
		state.armourSet = now;
		state.jetpack = false;
		state.jetpackRevoked = now;
		state.healthPending = false;
	}

	void onPlayerDeath(IPlayer& player, IPlayer* killer, int reason) override
	{
		GuardState& state = stateOf(player);
		const TimePoint now = Time::now();
		state.weapons.reset(); // o cliente perde as armas ao morrer
		state.weaponsReset = now;
		state.healthPending = false;
		state.jetpack = false;
		state.jetpackRevoked = now;
	}

	void onPlayerTakeDamage(IPlayer& player, IPlayer* from, float amount, unsigned weapon, BodyPart part) override
	{
		if (from)
		{
			lastHit[player.getID()][from->getID()] = Time::now();
		}
	}

	void onTick(Microseconds elapsed, TimePoint now) override
	{
		static TimePoint lastScan {};
		if (now - lastScan < Milliseconds(100))
		{
			return;
		}
		lastScan = now;

		// Copia: expulsar ou chamar o script pode alterar a lista.
		StaticArray<int, PLAYER_POOL_SIZE> ids;
		int count = 0;
		for (IPlayer* player : core->getPlayers().players())
		{
			ids[count++] = player->getID();
		}
		for (int i = 0; i != count; ++i)
		{
			IPlayer* player = core->getPlayers().get(ids[i]);
			if (!player)
			{
				continue;
			}
			GuardState& state = players[ids[i]];
			if (state.kicking)
			{
				if (!player->getKickStatus())
				{
					player->sendClientMessage(Colour(255, 80, 80), "[Guard] Voce foi desconectado pela protecao do servidor.");
					player->kick();
				}
				continue;
			}
			const PlayerState current = player->getState();
			const bool playing = current == PlayerState_OnFoot || current == PlayerState_Driver || current == PlayerState_Passenger;
			if (playing && !state.paused && now - state.lastSync > Milliseconds(*pauseAfter))
			{
				state.paused = true;
				state.pausedSince = state.lastSync;
				callScripts("OnPlayerPauseChange", ids[i], 1, 0);
			}
		}
	}

	void onSync(IPlayer& player)
	{
		GuardState& state = stateOf(player);
		const TimePoint now = Time::now();
		if (now - state.lastSync > Seconds(1))
		{
			// O que o servidor mandou enquanto o cliente estava parado so vai ser aplicado agora:
			// o prazo de tolerancia recomeca.
			for (TimePoint* sent : { &state.moneyChanged, &state.weaponsReset, &state.armourSet, &state.healthSet, &state.jetpackRevoked, &state.posGrantTime })
			{
				if (*sent > state.lastSync)
				{
					*sent = now;
				}
			}
		}
		state.lastSync = now;
		if (state.paused)
		{
			state.paused = false;
			const int ms = int(duration_cast<Milliseconds>(now - state.pausedSince).count());
			callScripts("OnPlayerPauseChange", player.getID(), 0, ms);
		}
	}

	bool onReceiveRPC(IPlayer& player, int id, NetworkBitStream& bs) override
	{
		if (player.isBot() || id < 0 || id > 255)
		{
			return true;
		}
		GuardState& state = stateOf(player);
		if (state.kicking)
		{
			return false;
		}
		if (!state.rpc[id].take(rpcLimit(id), Time::now()) && flag(player, Check_Flood, "RPC %d em excesso", id))
		{
			return false;
		}
		switch (id)
		{
		case 26:
			return checkEnterVehicle(player, bs);
		case 53:
			sanitizeDeath(player, bs);
			return true;
		case 96:
			return checkTuning(player, bs);
		case 115:
			return checkDamage(player, bs);
		case 118:
		{
			// Os marcadores amarelos do jogo teletransportam sem passar pelo servidor. Com eles
			// desligados, trocar de interior nao justifica um salto (e o aviso pode ser forjado).
			uint8_t interior;
			if (*entryMarkers && peek(bs, 0, interior) && interior != player.getInterior())
			{
				allowMove(state);
			}
			return true;
		}
		case 131:
			return checkPickup(player, bs);
		case 136:
			return checkVehicleDeath(player, bs);
		default:
			return true;
		}
	}

	bool onReceivePacket(IPlayer& player, int id, NetworkBitStream& bs) override
	{
		if (player.isBot() || id < 0 || id > 255)
		{
			return true;
		}
		GuardState& state = stateOf(player);
		if (state.kicking)
		{
			return id < 200; // mantem os pacotes internos (desconexao)
		}
		if (!state.packet[id].take(packetLimit(id), Time::now()) && flag(player, Check_Flood, "pacote %d em excesso", id))
		{
			return false;
		}
		switch (id)
		{
		case 200:
			onSync(player);
			return checkDriver(player, bs);
		case 204:
			return checkWeapons(player, bs);
		case 205:
			return checkMoney(player, bs);
		case 206:
			return checkBullet(player, bs);
		case 207:
			onSync(player);
			return checkFoot(player, bs);
		case 209:
			return checkUnoccupied(player, bs);
		case 211:
			onSync(player);
			return checkPassenger(player, bs);
		default:
			return true;
		}
	}

	/// Observa o que o servidor manda, para saber o que cada jogador deveria ter.
	bool onSendRPC(IPlayer* peer, int id, NetworkBitStream& bs) override
	{
		if (!peer || peer->isBot())
		{
			return true;
		}
		GuardState& state = stateOf(*peer);
		const TimePoint now = Time::now();
		switch (id)
		{
		case 18: // GivePlayerMoney
		{
			int32_t amount;
			if (peek(bs, 0, amount))
			{
				state.money += amount;
				state.moneyChanged = now;
			}
			break;
		}
		case 20: // ResetPlayerMoney
			state.money = 0;
			state.moneyChanged = now;
			break;
		case 21: // ResetPlayerWeapons
			state.weapons.reset();
			state.weaponsReset = now;
			break;
		case 22: // GivePlayerWeapon
		{
			uint32_t weapon;
			if (peek(bs, 0, weapon) && weapon < 64)
			{
				state.weapons.set(weapon);
			}
			break;
		}
		case 14: // SetPlayerHealth
		{
			float health;
			if (peek(bs, 0, health))
			{
				state.healthPending = health > 0.f && health <= 255.f;
				state.healthTarget = health;
				state.healthLowest = 255.f;
				state.healthSamples = 0;
				state.healthSet = now;
			}
			break;
		}
		case 66: // SetPlayerArmour
		{
			float armour;
			if (peek(bs, 0, armour))
			{
				// Se o cliente ignorar uma reducao, o valor antigo passa a ser excesso.
				state.armourCeil = armour;
				state.armourSet = now;
			}
			break;
		}
		case 88: // SetPlayerSpecialAction
		{
			uint8_t action;
			if (peek(bs, 0, action))
			{
				state.jetpack = action == SpecialAction_Jetpack;
				state.jetpackRevoked = now;
			}
			break;
		}
		case 70: // PutPlayerInVehicle
		{
			uint16_t vehicleId;
			if (peek(bs, 0, vehicleId))
			{
				state.putVehicle = vehicleId;
			}
			allowMove(state);
			break;
		}
		case 12: // SetPlayerPos
		case 13: // SetPlayerPosFindZ
		case 71: // RemovePlayerFromVehicle
		case 90: // SetPlayerVelocity
		case 124: // TogglePlayerSpectating
		case 129: // SpawnPlayer
		case 156: // SetPlayerInterior
			allowMove(state);
			break;
		case 91: // SetVehicleVelocity
		case 159: // SetVehiclePos: enviado a todos que veem o veiculo, mas so move quem esta nele
		{
			uint16_t vehicleId;
			IPlayerVehicleData* data = queryExtension<IPlayerVehicleData>(peer);
			if (data && data->getVehicle() && (id == 91 || (peek(bs, 0, vehicleId) && data->getVehicle()->getID() == vehicleId)))
			{
				allowMove(state);
			}
			break;
		}
		default:
			break;
		}
		return true;
	}
};

COMPONENT_ENTRY_POINT()
{
	return new DrizzieGuard();
}

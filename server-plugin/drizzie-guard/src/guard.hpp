#pragma once

#include "checks.hpp"
#include <Server/Components/Classes/classes.hpp>
#include <Server/Components/Pickups/pickups.hpp>
#include <Server/Components/Vehicles/vehicles.hpp>
#include <algorithm>
#include <array>
#include <bitset>
#include <sdk.hpp>

struct Bucket
{
	float tokens = -1.f; // negativo: ainda nao usado, comeca cheio
	TimePoint last {};

	/// Consome uma ficha. Devolve false quando o limite foi ultrapassado.
	bool take(const RateLimit& limit, TimePoint now)
	{
		if (limit.rate <= 0.f)
		{
			return true;
		}
		if (tokens < 0.f)
		{
			tokens = limit.burst;
		}
		else
		{
			const float elapsed = duration_cast<Milliseconds>(now - last).count() / 1000.f;
			tokens = std::min(limit.burst, tokens + elapsed * limit.rate);
		}
		last = now;
		if (tokens < 1.f)
		{
			return false;
		}
		tokens -= 1.f;
		return true;
	}
};

struct Violation
{
	int total = 0;
	int recent = 0; // desde windowStart, para o nivel "kick"
	TimePoint windowStart {};
	TimePoint lastReport {};
	bool accepted = true; // ultima resposta de OnGuardDetect
};

struct GuardState
{
	bool immune = false;
	bool kicking = false;
	std::array<Violation, Check_Count> violations;
	std::array<Bucket, 256> rpc;
	std::array<Bucket, 256> packet;
	std::array<Bucket, 64> gun;
	Bucket vehicleDeaths;

	// Dinheiro segundo o servidor.
	int64_t money = 0;
	TimePoint moneyChanged {};

	// Armas entregues pelo servidor.
	std::bitset<64> weapons;
	TimePoint weaponsReset {};
	TimePoint weaponsFixed {};

	float armourCeil = 0.f;
	TimePoint armourSet {};

	bool healthPending = false;
	float healthTarget = 0.f;
	float healthLowest = 0.f;
	int healthSamples = 0;
	TimePoint healthSet {};

	bool jetpack = false;
	TimePoint jetpackRevoked {};

	// Ultima posicao aceita.
	bool hasPos = false;
	Vector3 pos {};
	TimePoint posTime {};
	bool posGrant = false; // o servidor (ou o jogo) moveu o jogador: aceita um salto
	TimePoint posGrantTime {};
	TimePoint posFixed {};

	int enterVehicle = INVALID_VEHICLE_ID;
	int putVehicle = INVALID_VEHICLE_ID;

	// Ausencia (jogo minimizado / ESC).
	TimePoint lastSync {};
	bool paused = false;
	TimePoint pausedSince {};

	bool fpsEnabled = false;
	int fps = 0;
	int lastDrunk = 0;
	TimePoint lastDrunkTime {};
};

/// Interface usada pelas natives.
struct Guard
{
	ICore* core = nullptr;
	IVehiclesComponent* vehicles = nullptr;
	std::array<int, Check_Count> levels {};
	std::array<GuardState, PLAYER_POOL_SIZE> players;
};

extern Guard* guard;

struct IPawnScript;
void registerNatives(IPawnScript& script);
void setNativesPawn(struct IPawnComponent* pawn);

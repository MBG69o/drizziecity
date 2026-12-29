#pragma once

#include <cstddef>
#include <cstdint>

// Lista de verificacoes. A ordem faz parte da API Pawn (GUARD_CHECK em drizzie_guard.inc).
enum Check
{
	Check_FakeKill,
	Check_Damage,
	Check_DamageRange,
	Check_Bullet,
	Check_RapidFire,
	Check_VehicleWarp,
	Check_VehicleTroll,
	Check_VehicleExplode,
	Check_VehicleEnter,
	Check_Tuning,
	Check_TuningInvalid,
	Check_Pickup,
	Check_Flood,
	Check_Invisible,
	Check_Money,
	Check_Weapon,
	Check_Armour,
	Check_Health,
	Check_Teleport,
	Check_Speed,
	Check_Jetpack,
	Check_Connections,
	Check_Count
};

enum Level
{
	Level_Off, // nao verifica
	Level_Report, // so avisa (callback + log)
	Level_Block, // avisa e bloqueia/corrige
	Level_Kick // bloqueia e expulsa em caso de reincidencia
};

struct CheckInfo
{
	const char* name; // chave no config.json: guard.<name>
	int defaultLevel;
};

// Padrao "Block" somente quando o dado e impossivel em jogo normal. O que depende de
// limiar ou de comportamento do gamemode comeca em "Report".
constexpr CheckInfo CHECKS[Check_Count] = {
	{ "fake_kill", Level_Block },
	{ "damage", Level_Block },
	{ "damage_range", Level_Report },
	{ "bullet", Level_Block },
	{ "rapid_fire", Level_Report },
	{ "vehicle_warp", Level_Report },
	{ "vehicle_troll", Level_Block },
	{ "vehicle_explode", Level_Block },
	{ "vehicle_enter", Level_Block },
	{ "tuning", Level_Report },
	{ "tuning_invalid", Level_Block },
	{ "pickup", Level_Block },
	{ "flood", Level_Block },
	{ "invisible", Level_Block },
	{ "money", Level_Report },
	{ "weapon", Level_Report },
	{ "armour", Level_Report },
	{ "health", Level_Report },
	{ "teleport", Level_Report },
	{ "speed", Level_Report },
	{ "jetpack", Level_Report },
	{ "connections", Level_Block },
};

// Dano maximo por mensagem, alcance (m) e intervalo minimo entre tiros (ms).
// Valores do weapon.dat original, conforme o projeto samp-weapon-config.
struct GunInfo
{
	float maxDamage;
	float range;
	int shotDelay;
};

inline const GunInfo* gunInfo(unsigned weapon)
{
	static constexpr GunInfo GUNS[] = {
		{ 8.25f, 35.f, 160 }, // 22 Colt 45
		{ 13.2f, 35.f, 120 }, // 23 Silenciada
		{ 46.2f, 35.f, 120 }, // 24 Desert Eagle
		{ 49.5f, 40.f, 800 }, // 25 Shotgun
		{ 49.5f, 35.f, 120 }, // 26 Sawn-off
		{ 39.6f, 40.f, 120 }, // 27 SPAS-12
		{ 6.6f, 35.f, 50 }, // 28 Uzi
		{ 8.25f, 45.f, 90 }, // 29 MP5
		{ 9.9f, 70.f, 90 }, // 30 AK-47
		{ 9.9f, 90.f, 90 }, // 31 M4
		{ 6.6f, 35.f, 50 }, // 32 Tec-9
		{ 24.75f, 100.f, 800 }, // 33 Rifle
		{ 41.25f, 320.f, 800 }, // 34 Sniper
	};
	static constexpr GunInfo MINIGUN = { 46.2f, 75.f, 20 };
	if (weapon >= 22 && weapon <= 34)
	{
		return &GUNS[weapon - 22];
	}
	return weapon == 38 ? &MINIGUN : nullptr;
}

// Limite de mensagens por jogador: `rate` por segundo, com folga de `burst`.
struct RateLimit
{
	float rate;
	float burst;
};

inline RateLimit rpcLimit(int id)
{
	switch (id)
	{
	case 25: // conexao
	case 54: // conexao de NPC
	case 179: // download de modelos (0.3.DL)
	case 181:
	case 182:
	case 183:
	case 184:
	case 185:
		return { 0.f, 0.f }; // sem limite
	case 101: // chat
		return { 2.f, 6.f };
	case 50: // comando
		return { 4.f, 10.f };
	case 53: // morte
		return { 2.f, 4.f };
	case 52: // spawn
	case 129: // pedir spawn
	case 119: // clique no mapa
	case 155: // placar
		return { 3.f, 8.f };
	case 23: // clique em jogador
	case 26: // entrar em veiculo
	case 62: // resposta de dialog
	case 118: // interior
	case 132: // menu
	case 140:
	case 154: // sair do veiculo
		return { 5.f, 12.f };
	case 83: // textdraw
	case 128: // classe
		return { 10.f, 25.f };
	case 96: // tuning
		return { 10.f, 50.f };
	case 131: // pickup
	case 136: // destruicao de veiculo
		return { 20.f, 60.f };
	case 115: // dano: lanca-chamas, minigun e afogamento enviam por quadro
	case 177:
		return { 200.f, 500.f };
	case 27: // edicao de objetos envia por quadro
	case 116:
	case 117:
		return { 150.f, 300.f };
	default:
		return { 50.f, 150.f };
	}
}

inline RateLimit packetLimit(int id)
{
	switch (id)
	{
	case 200: // motorista
	case 203: // mira
	case 206: // tiro
	case 207: // a pe
	case 209: // veiculo vazio
	case 210: // reboque
	case 211: // passageiro
	case 212: // espectador
		return { 150.f, 600.f };
	case 201: // comando rcon
		return { 1.f, 4.f };
	case 204: // armas
	case 205: // dinheiro
		return { 20.f, 80.f };
	default:
		return { 0.f, 0.f }; // pacotes internos da rede
	}
}

// Arma que o cliente da a si mesmo ao pegar um pickup com este modelo (0 = nenhuma).
inline int weaponFromPickupModel(int model)
{
	switch (model)
	{
	case 331: return 1;
	case 321: return 10;
	case 322: return 11;
	case 323: return 12;
	case 324: return 13;
	case 325: return 14;
	case 326: return 15;
	case 341: return 9;
	case 342: return 16;
	case 343: return 17;
	case 344: return 18;
	case 346: return 22;
	case 347: return 23;
	case 348: return 24;
	case 349: return 25;
	case 350: return 26;
	case 351: return 27;
	case 352: return 28;
	case 353: return 29;
	case 355: return 30;
	case 356: return 31;
	case 372: return 32;
	default: break;
	}
	if (model >= 333 && model <= 339) return model - 331; // golfe .. katana
	if (model >= 357 && model <= 369) return model - 324; // rifle .. visao termica
	return model == 371 ? 46 : 0;
}

constexpr int MODEL_ARMOUR_PICKUP = 1242;
constexpr int MODEL_JETPACK_PICKUP = 370;

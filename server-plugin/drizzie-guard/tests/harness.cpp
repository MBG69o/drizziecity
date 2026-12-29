// Componente de TESTE: registra uma rede falsa no servidor e age como clientes honestos e
// trapaceiros. Os pacotes passam pelos mesmos tratadores usados pelos clientes reais.
// Cada linha "RESULT <caso> <valor>" e conferida por run.py, com e sem o plugin.
#include <Impl/network_impl.hpp>
#include <Server/Components/Pickups/pickups.hpp>
#include <Server/Components/Vehicles/vehicles.hpp>
#include <bitstream.hpp>
#include <algorithm>
#include <csignal>
#include <functional>
#include <random>
#include <sdk.hpp>

using namespace Impl;

struct FakeNetwork final : public Impl::Network
{
	ICore* core = nullptr;
	int sentRPC[PLAYER_POOL_SIZE][256] {};
	int sentPacket[PLAYER_POOL_SIZE][256] {};
	std::vector<IPlayer*> closing;

	FakeNetwork()
		: Impl::Network(256, 256)
	{
	}

	ENetworkType getNetworkType() const override { return ENetworkType_ENet; }

	bool sendRPC(IPlayer& peer, int id, Span<uint8_t> data, int channel, bool dispatchEvents = true) override
	{
		NetworkBitStream bs(data.data(), bitsToBytes(data.size()), false);
		bs.SetWriteOffset(data.size());
		if (!outEventDispatcher.stopAtFalse([&](NetworkOutEventHandler* h)
				{ bs.resetReadPointer(); return h->onSendRPC(&peer, id, bs); }))
		{
			return false;
		}
		++sentRPC[peer.getID()][id];
		return true;
	}

	bool sendPacket(IPlayer& peer, Span<uint8_t> data, int channel, bool dispatchEvents = true) override
	{
		++sentPacket[peer.getID()][data.data()[0]];
		return true;
	}

	bool broadcastPacket(Span<uint8_t> data, int channel, const IPlayer* except, bool dispatchEvents = true) override
	{
		for (IPlayer* player : core->getPlayers().entries())
		{
			if (player != except && player->getNetworkData().network == this)
			{
				sendPacket(*player, data, channel);
			}
		}
		return true;
	}

	bool broadcastRPC(int id, Span<uint8_t> data, int channel, const IPlayer* except, bool dispatchEvents = true) override
	{
		for (IPlayer* player : core->getPlayers().entries())
		{
			if (player != except && player->getNetworkData().network == this)
			{
				sendRPC(*player, id, data, channel);
			}
		}
		return true;
	}

	NetworkStats getStatistics(IPlayer* player = nullptr) override { return {}; }
	unsigned getPing(const IPlayer& peer) override { return 40; }
	void disconnect(const IPlayer& peer) override { closing.push_back(const_cast<IPlayer*>(&peer)); }
	void ban(const BanEntry& entry, Milliseconds expire = Milliseconds(0)) override { }
	void unban(const BanEntry& entry) override { }
	void update() override { }

	void flush()
	{
		auto list = std::move(closing);
		closing.clear();
		std::sort(list.begin(), list.end());
		list.erase(std::unique(list.begin(), list.end()), list.end());
		for (IPlayer* player : list)
		{
			networkEventDispatcher.all([&](NetworkEventHandler* h)
				{ h->onPeerDisconnect(*player, PeerDisconnectReason_Kicked); });
		}
	}

	void rpc(IPlayer& player, int id, const std::function<void(NetworkBitStream&)>& fill = {})
	{
		NetworkBitStream bs;
		if (fill)
		{
			fill(bs);
		}
		if (inEventDispatcher.stopAtFalse([&](NetworkInEventHandler* h)
				{ bs.resetReadPointer(); return h->onReceiveRPC(player, id, bs); }))
		{
			rpcInEventDispatcher.stopAtFalse(id, [&](SingleNetworkInEventHandler* h)
				{ bs.resetReadPointer(); return h->onReceive(player, bs); });
		}
	}

	void packet(IPlayer& player, int id, const std::function<void(NetworkBitStream&)>& fill = {})
	{
		NetworkBitStream bs;
		bs.writeUINT8(id);
		if (fill)
		{
			fill(bs);
		}
		if (inEventDispatcher.stopAtFalse([&](NetworkInEventHandler* h)
				{ bs.SetReadOffset(8); return h->onReceivePacket(player, id, bs); }))
		{
			packetInEventDispatcher.stopAtFalse(id, [&](SingleNetworkInEventHandler* h)
				{ bs.SetReadOffset(8); return h->onReceive(player, bs); });
		}
	}
};

struct Bot
{
	IPlayer* player = nullptr;
	Vector3 pos {};
	uint8_t health = 100, armour = 0, action = 0;
	int vehicle = 0;
	bool active = true;
	Vector3 surf {};
	uint16_t surfId = 0;
};

class Harness final : public INetworkComponent, public CoreEventHandler, public PlayerDamageEventHandler, public PlayerTextEventHandler, public VehicleEventHandler, public PickupEventHandler
{
	ICore* core = nullptr;
	FakeNetwork net;
	IVehiclesComponent* vehicles = nullptr;
	IPickupsComponent* pickups = nullptr;
	Bot a, b, c, immune, ignored, flooder, fuzzer;
	IVehicle *car = nullptr, *farCar = nullptr, *parked = nullptr;
	IPickup *nearPickup = nullptr, *farPickup = nullptr;
	std::vector<std::pair<int, std::function<void()>>> steps; // (espera em ms, acao)
	size_t step = 0;
	TimePoint next {}, lastSync {};
	bool started = false, floodChat = false;
	int damages = 0, texts = 0, picked = 0, resprays = 0;
	int lastKiller = -2;

	void result(const char* name, long value) { core->printLn("RESULT %s %ld", name, value); }

	void join(Bot& bot, const char* name, uint32_t ip, Vector3 pos)
	{
		PeerNetworkData data {};
		data.network = &net;
		data.networkID.address.ipv6 = false;
		data.networkID.address.v4 = ip;
		data.networkID.port = 1000;
		PeerRequestParams params {};
		params.version = ClientVersion::ClientVersion_SAMP_037;
		params.versionName = "0.3.7";
		params.name = name;
		params.serial = "TESTE";
		bot.pos = pos;
		bot.player = core->getPlayers().requestPlayer(data, params).second;
		if (!bot.player)
		{
			core->printLn("RESULT join_failed 1");
			return;
		}
		net.networkEventDispatcher.all([&](NetworkEventHandler* h)
			{ h->onPeerConnect(*bot.player); });
		net.rpc(*bot.player, 25);
	}

	void spawn(Bot& bot)
	{
		net.rpc(*bot.player, 128, [](NetworkBitStream& bs) { bs.writeUINT16(0); });
		net.rpc(*bot.player, 129);
		net.rpc(*bot.player, 52);
	}

	void foot(Bot& bot)
	{
		net.packet(*bot.player, 207, [&](NetworkBitStream& bs)
			{
				bs.writeUINT16(0); bs.writeUINT16(0); bs.writeUINT16(0);
				bs.writeVEC3(bot.pos);
				bs.writeFLOAT(1.f); bs.writeFLOAT(0.f); bs.writeFLOAT(0.f); bs.writeFLOAT(0.f);
				bs.writeUINT8(bot.health); bs.writeUINT8(bot.armour); bs.writeUINT8(0); bs.writeUINT8(bot.action);
				bs.writeVEC3(Vector3(0.f)); bs.writeVEC3(bot.surf); bs.writeUINT16(bot.surfId);
				bs.writeUINT16(1189); bs.writeUINT16(0);
			});
	}

	void drive(Bot& bot, int vehicle, Vector3 velocity = Vector3(0.f))
	{
		net.packet(*bot.player, 200, [&](NetworkBitStream& bs)
			{
				bs.writeUINT16(vehicle); bs.writeUINT16(0); bs.writeUINT16(0); bs.writeUINT16(0);
				bs.writeFLOAT(1.f); bs.writeFLOAT(0.f); bs.writeFLOAT(0.f); bs.writeFLOAT(0.f);
				bs.writeVEC3(bot.pos); bs.writeVEC3(velocity); bs.writeFLOAT(1000.f);
				bs.writeUINT8(bot.health); bs.writeUINT8(bot.armour); bs.writeUINT8(0);
				bs.writeUINT8(0); bs.writeUINT8(0); bs.writeUINT16(0); bs.writeUINT32(0);
			});
	}

	void damage(Bot& from, Bot& to, float amount, int weapon)
	{
		net.rpc(*from.player, 115, [&](NetworkBitStream& bs)
			{ bs.writeBIT(false); bs.writeUINT16(to.player->getID()); bs.writeFLOAT(amount); bs.writeUINT32(weapon); bs.writeUINT32(3); });
	}

	void death(Bot& victim, int killer)
	{
		lastKiller = -2;
		net.rpc(*victim.player, 53, [&](NetworkBitStream& bs) { bs.writeUINT8(24); bs.writeUINT16(killer); });
	}

	void bullet(Bot& from, int hitType, Vector3 origin, int weapon = 24)
	{
		net.packet(*from.player, 206, [&](NetworkBitStream& bs)
			{ bs.writeUINT8(hitType); bs.writeUINT16(INVALID_PLAYER_ID); bs.writeVEC3(origin); bs.writeVEC3(origin); bs.writeVEC3(Vector3(0.f)); bs.writeUINT8(weapon); });
	}

	void scm(Bot& bot, int vehicle, uint32_t a1, uint32_t a2, uint32_t type)
	{
		net.rpc(*bot.player, 96, [&](NetworkBitStream& bs) { bs.writeUINT32(vehicle); bs.writeUINT32(a1); bs.writeUINT32(a2); bs.writeUINT32(type); });
	}

	void stats(Bot& bot, int money)
	{
		net.packet(*bot.player, 205, [&](NetworkBitStream& bs) { bs.writeINT32(money); bs.writeINT32(0); });
	}

	void weapon(Bot& bot, int slot, int id, int ammo)
	{
		net.packet(*bot.player, 204, [&](NetworkBitStream& bs) { bs.writeUINT16(INVALID_PLAYER_ID); bs.writeUINT16(INVALID_ACTOR_ID); bs.writeUINT8(slot); bs.writeUINT8(id); bs.writeUINT16(ammo); });
	}

	void unoccupied(Bot& bot, IVehicle& vehicle, Vector3 pos)
	{
		net.packet(*bot.player, 209, [&](NetworkBitStream& bs)
			{ bs.writeUINT16(vehicle.getID()); bs.writeUINT8(0); bs.writeVEC3(Vector3(1.f, 0.f, 0.f)); bs.writeVEC3(Vector3(0.f, 1.f, 0.f)); bs.writeVEC3(pos); bs.writeVEC3(Vector3(0.f)); bs.writeVEC3(Vector3(0.f)); bs.writeFLOAT(1000.f); });
	}

	void say(Bot& bot, StringView text)
	{
		net.rpc(*bot.player, 101, [&](NetworkBitStream& bs) { bs.writeDynStr8(text); });
	}

	void enter(Bot& bot, int vehicle)
	{
		net.rpc(*bot.player, 26, [&](NetworkBitStream& bs) { bs.writeUINT16(vehicle); bs.writeUINT8(0); });
	}

	void pick(Bot& bot, IPickup& pickup)
	{
		const int id = queryExtension<IPlayerPickupData>(*bot.player)->toClientID(pickup.getID());
		net.rpc(*bot.player, 131, [&](NetworkBitStream& bs) { bs.writeINT32(id); });
	}

	void plan()
	{
		const auto then = [&](int wait, std::function<void()> fn) { steps.emplace_back(wait, std::move(fn)); };

		then(100, [&]
			{
				car = vehicles->create(false, 411, Vector3(5.f, 5.f, 3.f));
				farCar = vehicles->create(false, 411, Vector3(5.f, 150.f, 3.f));
				parked = vehicles->create(false, 411, Vector3(0.f, -6.f, 3.f));
				nearPickup = pickups->create(1240, 2, Vector3(1.f, 1.f, 3.f), 0, false);
				farPickup = pickups->create(1240, 2, Vector3(0.f, 150.f, 3.f), 0, false);
				join(a, "Joao_Silva", 0x0100000A, Vector3(0.f, 0.f, 3.f));
				join(b, "Maria_Souza", 0x0200000A, Vector3(3.f, 0.f, 3.f));
				join(c, "Longe_Demais", 0x0300000A, Vector3(2500.f, 2500.f, 3.f));
				join(immune, "Admin_Imune", 0x0400000A, Vector3(-3.f, 0.f, 3.f));
				join(ignored, "Caso_Ignorado", 0x0500000A, Vector3(0.f, 3.f, 3.f));
				for (Bot* bot : { &a, &b, &c, &immune, &ignored })
				{
					spawn(*bot);
				}
			});

		// ---- jogador honesto
		then(4500, [&]
			{
				damages = 0;
				damage(a, b, 46.2f, 24);
				result("legit_damage", damages);
				damage(a, b, 49.5f, 25);
				result("legit_shotgun", damages);
				const int before = net.sentPacket[b.player->getID()][206];
				for (int i = 0; i != 5; ++i)
				{
					bullet(a, 0, a.pos);
				}
				result("legit_bullets", net.sentPacket[b.player->getID()][206] - before);
				a.player->giveMoney(500);
				a.player->giveWeapon(WeaponSlotData { 31, 100 });
				a.player->setArmour(50.f);
				a.player->setHealth(80.f);
				texts = 0;
				say(a, "ola pessoal");
				say(a, "tudo bem?");
				result("legit_chat", texts);
				picked = 0;
				pick(a, *nearPickup);
				result("legit_pickup", picked);
				unoccupied(a, *parked, parked->getPosition() + Vector3(2.f, 0.f, 0.f));
				result("legit_push", long(parked->getPosition().x));
				a.player->setPosition(Vector3(100.f, 0.f, 3.f));
			});
		then(300, [&]
			{
				a.pos = Vector3(100.f, 0.f, 3.f);
				a.armour = 50;
				a.health = 80;
				stats(a, 500);
				weapon(a, 5, 31, 100);
				foot(a);
				result("legit_teleport", long(a.player->getPosition().x));
				a.player->setPosition(Vector3(0.f, 0.f, 3.f));
			});
		then(300, [&] { a.pos = Vector3(0.f, 0.f, 3.f); });
		then(4500, [&]
			{
				stats(a, 500);
				weapon(a, 5, 31, 90);
				result("legit_money", a.player->getMoney());
				result("legit_weapon", a.player->getWeaponSlot(5).ammo);
				result("legit_armour", long(a.player->getArmour()));
				stats(a, 450); // gasto feito pelo proprio jogo
				result("legit_spend", a.player->getMoney());
				enter(a, car->getID());
			});
		then(200, [&] { a.vehicle = car->getID(); a.pos = car->getPosition(); });
		then(300, [&]
			{
				result("legit_drive", a.player->getState() == PlayerState_Driver);
				resprays = 0;
				scm(a, car->getID(), 3, 6, 3);
				result("legit_colour", resprays);
			});

		// ---- trapacas
		then(300, [&]
			{
				core->printLn("RESULT PHASE_CHEATS 1");
				resprays = 0;
				scm(a, car->getID(), 99999, 6, 3);
				result("cheat_colour", resprays);
				drive(a, car->getID(), Vector3(9.f, 0.f, 0.f));
				result("cheat_speed", long(car->getVelocity().x));
				net.rpc(*a.player, 154, [&](NetworkBitStream& bs) { bs.writeUINT16(car->getID()); });
				a.vehicle = 0;
				a.pos = Vector3(0.f, -5.f, 3.f); // o servidor so aceita empurroes de quem esta mais perto
			});
		then(500, [&]
			{
				damages = 0;
				damage(a, b, 500.f, 24);
				result("cheat_damage", damages);
				const int before = net.sentPacket[b.player->getID()][206];
				bullet(a, 77, a.pos);
				result("cheat_bullet_type", net.sentPacket[b.player->getID()][206] - before);
				bullet(a, 0, Vector3(900.f, 900.f, 3.f));
				result("cheat_bullet_origin", net.sentPacket[b.player->getID()][206] - before);
				stats(a, 9999999);
				result("cheat_money", a.player->getMoney());
				weapon(a, 7, 38, 500);
				result("cheat_weapon", a.player->getWeaponSlot(7).id);
				result("cheat_weapon_keeps_legit", a.player->getWeaponSlot(5).id);
				picked = 0;
				pick(a, *farPickup);
				result("cheat_pickup", picked);
				enter(a, farCar->getID());
				a.armour = 100;
				foot(a);
				result("cheat_armour", long(a.player->getArmour()));
				a.armour = 50;
				a.action = SpecialAction_Jetpack;
				foot(a);
				result("cheat_jetpack", a.player->getAction());
				a.action = 0;
				a.surf = Vector3(5000.f, 0.f, 0.f);
				a.surfId = 2001;
				foot(a);
				result("cheat_invisible", a.player->getSurfingData().offset.x > 300.f);
				a.surf = Vector3(0.f);
				a.surfId = 0;
				foot(a);
				unoccupied(a, *parked, Vector3(2000.f, 2000.f, 3.f));
				result("cheat_vehicle_troll", parked->getPosition().x > 1000.f);
				parked->setPosition(Vector3(0.f, -6.f, 3.f));
				a.active = false;
				drive(a, farCar->getID());
				result("cheat_vehicle_warp", a.player->getState() == PlayerState_Driver);
				a.active = true;
				foot(a);
			});
		then(500, [&]
			{
				foot(a);
				const Vector3 old = a.pos;
				a.pos = Vector3(1800.f, 0.f, 3.f);
				foot(a);
				result("cheat_teleport", a.player->getPosition().x > 1000.f);
				a.pos = old;
				foot(a);
				death(b, c.player->getID());
				result("cheat_fake_kill", lastKiller);
				spawn(b);
			});
		then(500, [&]
			{
				death(b, a.player->getID());
				result("legit_kill", lastKiller == a.player->getID());
				spawn(b);
				// Ignora SetPlayerHealth: continua informando 80.
				a.player->setHealth(10.f);
				net.sentRPC[a.player->getID()][14] = 0;
				stats(immune, 7777);
				result("immune_money", immune.player->getMoney());
				stats(ignored, 8888);
				result("ignored_money", ignored.player->getMoney());
				ignored.active = false; // minimizou o jogo
			});
		then(6500, [&]
			{
				result("cheat_health_reapplied", net.sentRPC[a.player->getID()][14]);
				ignored.active = true;
				texts = 0;
				for (int i = 0; i != 100; ++i)
				{
					say(a, "FLOOD");
				}
				result("cheat_flood", texts);
				join(flooder, "Flood_Continuo", 0x0600000A, Vector3(0.f, 0.f, 3.f));
				floodChat = true;
			});
		then(5000, [&]
			{
				floodChat = flooder.player != nullptr && floodChat;
				result("flooder_kicked", flooder.player == nullptr);
				for (int i = 0; i != 8; ++i)
				{
					Bot bot;
					char name[24];
					snprintf(name, sizeof(name), "Clone_%d", i);
					join(bot, name, 0x0900000A, Vector3(0.f));
				}
			});
		then(1500, [&]
			{
				int same = 0;
				for (IPlayer* player : core->getPlayers().players())
				{
					same += player->getNetworkData().networkID.address.v4 == 0x0900000A;
				}
				result("same_ip_online", same);

				// Dados aleatorios em todos os tratadores do plugin: nao pode travar nem derrubar.
				join(fuzzer, "Fuzz_Teste", 0x0A00000A, Vector3(0.f, 0.f, 3.f));
				spawn(fuzzer);
				std::mt19937 rng(1234);
				const int rpcs[] = { 26, 53, 96, 115, 118, 131, 136, 154 };
				const int packets[] = { 200, 204, 205, 206, 207, 209, 211 };
				for (int i = 0; i != 60000; ++i)
				{
					const auto fill = [&](NetworkBitStream& bs)
					{
						const int length = rng() % 80;
						for (int j = 0; j != length; ++j)
						{
							bs.writeUINT8(rng() % 3 ? rng() & 0xFF : 0);
						}
					};
					if (i & 1)
					{
						net.rpc(*fuzzer.player, rpcs[rng() % 8], fill);
					}
					else
					{
						net.packet(*fuzzer.player, packets[rng() % 7], fill);
					}
				}
				result("fuzz_survived", 1);
			});
		// GMX com jogadores conectados.
		then(200, [&] { core->resetAll(); core->reloadAll(); });
		then(1000, [&] { core->printLn("RESULT DONE 1"); std::raise(SIGINT); });
	}

public:
	PROVIDE_UID(0x1234567890ABCDEF);
	StringView componentName() const override { return "GuardHarness"; }
	SemanticVersion componentVersion() const override { return SemanticVersion(1, 0, 0, 0); }
	INetwork* getNetwork() override { return &net; }

	void onLoad(ICore* c) override
	{
		core = c;
		net.core = c;
	}

	void onInit(IComponentList* components) override
	{
		vehicles = components->queryComponent<IVehiclesComponent>();
		pickups = components->queryComponent<IPickupsComponent>();
		core->getEventDispatcher().addEventHandler(this);
		core->getPlayers().getPlayerDamageDispatcher().addEventHandler(this);
		core->getPlayers().getPlayerTextDispatcher().addEventHandler(this);
		vehicles->getEventDispatcher().addEventHandler(this);
		pickups->getEventDispatcher().addEventHandler(this);
	}

	void onReady() override
	{
		plan();
		started = true;
		next = Time::now() + Milliseconds(500);
	}

	void onTick(Microseconds elapsed, TimePoint now) override
	{
		if (!started)
		{
			return;
		}
		for (IPlayer* player : net.closing)
		{
			if (player == flooder.player)
			{
				flooder.player = nullptr;
				floodChat = false;
			}
		}
		net.flush();
		if (now - lastSync > Milliseconds(60))
		{
			lastSync = now;
			for (Bot* bot : { &a, &b, &c, &immune, &ignored })
			{
				if (bot->player && bot->active)
				{
					bot->vehicle ? drive(*bot, bot->vehicle) : foot(*bot);
				}
			}
			if (floodChat && flooder.player)
			{
				for (int i = 0; i != 5; ++i)
				{
					say(flooder, "FLOOD");
				}
			}
		}
		if (step < steps.size() && now >= next)
		{
			steps[step].second();
			if (++step < steps.size())
			{
				next = now + Milliseconds(steps[step].first);
			}
		}
	}

	void onPlayerDeath(IPlayer& player, IPlayer* killer, int reason) override { lastKiller = killer ? killer->getID() : -1; }
	void onPlayerGiveDamage(IPlayer& player, IPlayer& to, float amount, unsigned weapon, BodyPart part) override { ++damages; }
	bool onPlayerText(IPlayer& player, StringView message) override { ++texts; return false; }
	void onPlayerPickUpPickup(IPlayer& player, IPickup& pickup) override { ++picked; }
	bool onVehicleRespray(IPlayer& player, IVehicle& vehicle, int colour1, int colour2) override { ++resprays; return true; }

	void free() override { delete this; }
	void reset() override { }
};

COMPONENT_ENTRY_POINT()
{
	return new Harness();
}

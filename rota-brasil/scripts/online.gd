class_name Online extends Node
## Jogo pela internet: lista dos servidores publicos com jogadores e ping, salas privadas com ID e senha e troca de estados
signal lista
const VER := 3
const HOST := ""      # endereco da VPS (dominio ou IP). Vazio: usa o que estiver nos ajustes
const PORTAS := [27120, 27121, 27122, 27123, 27124]   # cada porta informa os servidores que hospeda
const SALAS := 27125
const FRASES := ["Bora, comboio!", "Parando no próximo posto", "Cuidado, buraco na pista", "Me espera aí", "Valeu, parceiro!"]
var net: Net
var h: ENetConnection
var p: ENetPacketPeer
var on := false           # dentro de um servidor
var sala := ""
var maxp := 0
var privado := false
var infos := {}           # id -> [caminhao, carreta, cor]
var srv := []             # publicos: [{nome, porta, n, max, ok}]
var pg := {}              # porta -> [ping, instante]
var buscando := false
var th := Thread.new()
var fim := false
var ip := ""
var res := -1
var res_h := ""
var qt := 0.0
var ped := []             # pedido atual, para reconectar
var tent := 0
var espera := 0.0
var limite := 0.0
var vol := false          # saida voluntaria
var st := 0.0
var minha := []
var parado := PackedByteArray()
var pt := 0.0

func host() -> String: var a: String = G.set_.host.strip_edges(); return a if a != "" else HOST
func ocupado() -> bool: return h != null or espera > 0

# ---- lista de servidores
func busca() -> void: buscando = true; qt = 0.0
func para() -> void: buscando = false
func _exit_tree() -> void:
	fim = true
	if th.is_started(): th.wait_to_finish()
# mede o ping fora do desenho do jogo: num aparelho lento, contar pelos quadros daria um valor falso
func _mede(a: String, portas: Array) -> void:
	var u := PacketPeerUDP.new(); u.bind(0, "0.0.0.0"); var t0 := {}
	for i in portas.size(): var b := "ROTA?".to_ascii_buffer(); b.resize(480); b.encode_u32(8, i); u.set_dest_address(a, portas[i] + 100); t0[i] = Time.get_ticks_usec(); u.put_packet(b)
	var lim := Time.get_ticks_msec() + 1500; var falta := portas.size()
	while falta > 0 and Time.get_ticks_msec() < lim and not fim:
		while u.get_available_packet_count() > 0:
			var d = JSON.parse_string(u.get_packet().get_string_from_utf8()); var t := Time.get_ticks_usec()
			if u.get_packet_ip() == a and d is Dictionary and d.get("k") is float and t0.has(int(d.k)): _achou.call_deferred(int(d.k), (t - t0[int(d.k)]) / 1000.0, d); t0.erase(int(d.k)); falta -= 1
		OS.delay_msec(1)
	u.close()
func _achou(i: int, ms: float, d: Dictionary) -> void:
	var pt_: int = (PORTAS + [SALAS])[i]; pg[pt_] = [maxi(1, int(round(lerpf(pg[pt_][0], ms, 0.4) if pg.has(pt_) else ms))), Time.get_ticks_msec()]
	if pt_ != SALAS and d.get("s") is Array:
		srv = srv.filter(func(s): return s.porta != pt_)
		for x in d.s.slice(0, 16): if x is Array and x.size() == 2: srv.append({nome = str(x[0]).left(16), porta = pt_, n = int(x[1]), max = int(d.get("max", 0)), ok = int(d.get("v", 0)) == VER})
	lista.emit()
func ping_de(porta: int) -> int: return pg[porta][0] if pg.has(porta) else -1
# melhor servidor para entrar direto: o mais cheio que ainda tem vaga e ping bom
func melhor() -> Dictionary:
	var b := {}
	for s in srv:
		if not s.ok or s.n >= s.max or ping_de(s.porta) < 0: continue
		if b.is_empty() or _nota(s) > _nota(b): b = s
	return b
func _nota(s: Dictionary) -> float: return s.n - maxf(0, ping_de(s.porta) - 80) * 0.1
func _resolve() -> bool:
	var a := host()
	if a == "": return false
	if a == res_h and ip != "": return true
	if a.is_valid_ip_address(): ip = a; res_h = a; return true
	if a != res_h: ip = ""; res_h = a; res = IP.resolve_hostname_queue_item(a, IP.TYPE_IPV4)
	if res >= 0 and IP.get_resolve_item_status(res) == IP.RESOLVER_STATUS_DONE: ip = IP.get_resolve_item_address(res); IP.erase_resolve_item(res); res = -1
	elif res >= 0 and IP.get_resolve_item_status(res) == IP.RESOLVER_STATUS_ERROR: IP.erase_resolve_item(res); res = -1; res_h = ""
	return ip != ""
func _lista(dt: float) -> void:
	qt -= dt
	if qt > 0 or th.is_alive() or not _resolve(): return
	if th.is_started(): th.wait_to_finish()
	qt = 2.0; th = Thread.new(); th.start(_mede.bind(ip, PORTAS + [SALAS]))
	for k in pg.keys():
		if Time.get_ticks_msec() - pg[k][1] > 8000: pg.erase(k); srv = srv.filter(func(s): return s.porta != k)
	lista.emit()

# ---- entrar e sair
func entra(s: Dictionary) -> void: _pede([s.porta, "pub", s.nome, ""])
func cria(id: String, senha: String) -> void: _pede([SALAS, "criar", id.strip_edges().to_upper(), senha])
func entra_sala(id: String, senha: String) -> void: _pede([SALAS, "entrar", id.strip_edges().to_upper(), senha])
func _pede(a: Array) -> void: net.stop(); ped = a; tent = 0; _liga()
func _liga() -> void:
	espera = 0.0; vol = false
	if host() == "": _falha("O endereço do servidor não foi configurado"); return
	net.status = "Conectando..."; limite = 9.0; h = ENetConnection.new()
	if h.create_host(1, 2) != OK: _falha("Sem acesso à rede"); return
	p = null; net.roster.emit()
func _falha(m: String) -> void: _fecha(); ped = []; net.status = m; G.say(m, 2); net.roster.emit()
func _fecha() -> void:
	if p and p.get_state() != ENetPacketPeer.STATE_DISCONNECTED: p.peer_disconnect_now()
	if h: h.flush(); h.destroy()
	h = null; p = null; on = false; infos.clear(); minha = []; espera = 0.0
func sai() -> void: _fecha(); ped = []; sala = ""
func _sha(b: PackedByteArray) -> PackedByteArray: var c := HashingContext.new(); c.start(HashingContext.HASH_SHA256); c.update(b); return c.finish()
# a senha nunca sai do aparelho: vai so um resumo dela, e ao entrar ele muda a cada conexao
func _chave(nonce: PackedByteArray) -> PackedByteArray:
	if ped[1] == "pub": return PackedByteArray()
	var k := _sha(("rotabrasil|" + ped[3]).to_utf8_buffer()); return k if ped[1] == "criar" else _sha(nonce + k)
func _caiu() -> void:
	var dentro := on; _fecha()
	for r in net.remotes.values(): r.queue_free()
	net.remotes.clear(); net.players.clear(); net.world.sky.remote = false
	if ped.is_empty(): return
	if not dentro and tent == 0: _falha("O servidor não respondeu. Confira sua internet"); return
	tent += 1
	if tent > 5: _falha("Conexão perdida com o servidor"); return
	if ped[1] == "criar": ped[1] = "entrar"; ped[2] = sala
	net.status = "Reconectando (%d de 5)..." % tent; espera = 3.0
	if tent == 1: G.say("Conexão caiu. Reconectando...", 2)
	net.roster.emit()

func _manda(m: Array) -> void: if p: p.send(0, var_to_bytes(m), ENetPacketPeer.FLAG_RELIABLE)
func fala(i: int) -> void: _manda(["fala", i])
func onde(id: int) -> void: _manda(["onde", id])
func ping() -> int: return ping_de(ped[0]) if ped.size() > 0 else -1

func _process(dt: float) -> void:
	if buscando: _lista(dt)
	if espera > 0:
		espera -= dt
		if espera <= 0: _liga()
		return
	if h == null: return
	if not on:
		limite -= dt
		if limite <= 0: _caiu(); return
		if p == null:
			if not _resolve(): return
			p = h.connect_to_host(ip, ped[0], 2, VER)
			if p == null: _falha("Não foi possível conectar"); return
	for i in 500:
		if h == null: return
		var e: Array = h.service(0)
		if e[0] == ENetConnection.EVENT_RECEIVE:
			var b: PackedByteArray = e[1].get_packet()
			if e[3] == 1: _estados(b)
			else: _msg(bytes_to_var(b))
		elif e[0] == ENetConnection.EVENT_CONNECT: p.set_timeout(32, 10000, 25000)
		elif e[0] == ENetConnection.EVENT_DISCONNECT: _caiu(); return
		else: break
	if on and net.world.truck: _envia(dt)

func _msg(m) -> void:
	if not m is Array or m.is_empty(): return
	match m[0]:
		"nonce": _manda(["oi", VER, G.set_.name if G.set_.name.strip_edges() != "" else "Motorista", ped[1], ped[2], _chave(m[1]), [8, 12, 16, 24][maxi(0, ["Baixo", "Médio", "Alto", "Ultra"].find(G.q.nm))]])
		"nao": _falha(m[1])
		"ok":
			on = true; tent = 0; sala = m[2]; maxp = m[3]; privado = m[7]; net.status = ("Sala %s" % sala) if privado else ("Servidor %s" % sala); net.world.sky.remote = true; net.world.sky.time = m[4]; net._clima(m[5]); minha = []; net.has_lz = false; net.players.clear()
			for x in m[6]: net.players[x[0]] = {nome = x[1]}
			G.say("Conectado: %s" % net.status, 1); net.roster.emit()
		"entra":
			net.players[m[1]] = {nome = m[2]}
			if privado: G.say("%s entrou" % m[2], 1)
			net.roster.emit()
		"sai":
			if privado and net.players.has(m[1]): G.say("%s saiu" % net.players[m[1]].nome)
			net.players.erase(m[1]); _some(m[1]); net.roster.emit()
		"ve": infos[m[1]] = m[2]
		"some": _some(m[1])
		"solta": if m[2].is_empty() or m[2][0] in Net.TK: net._remote(m[1]).loose(m[2])
		"ceu": net.world.sky.time = m[1]; net._clima(m[2])
		"fala": if m[2] >= 0 and m[2] < FRASES.size(): net.chat.emit(net.players.get(m[1], {nome = "?"}).nome, FRASES[m[2]])
		"pos": net.world.teleport(m[1] + Vector3(28, 0, 0))
func _some(id: int) -> void:
	infos.erase(id)
	if net.remotes.has(id): net.remotes[id].queue_free(); net.remotes.erase(id)

# ---- estado compacto: 41 bytes (o servidor poe 2 bytes de ID na frente)
static func _cq(b: PackedByteArray, o: int, r: Quaternion) -> void: b.encode_s16(o, int(r.x * 32767)); b.encode_s16(o + 2, int(r.y * 32767)); b.encode_s16(o + 4, int(r.z * 32767)); b.encode_s16(o + 6, int(r.w * 32767))
static func _dq(b: PackedByteArray, o: int) -> Quaternion: var r := Quaternion(b.decode_s16(o), b.decode_s16(o + 2), b.decode_s16(o + 4), b.decode_s16(o + 6)); return r.normalized() if r.length() > 100.0 else Quaternion.IDENTITY
func _envia(dt: float) -> void:
	st -= dt; pt += dt
	var t: Truck = net.world.truck; var tr = t.trailer; var i := [t.rig.kind, tr.rig.kind if tr else "", G.p.color.get(t.rig.kind, Color(-1, 0, 0))]
	if i != minha: minha = i; _manda(["info"] + i)
	if st > 0: return
	st = 0.1; var s := net.estado(); var b := PackedByteArray(); b.resize(41); b.encode_u32(0, int(s[0]) & 0xffffffff)
	for k in 3: b.encode_s32(4 + k * 4, int(round(s[1 + k] * 1000.0))); b.encode_half(24 + k * 2, s[5][k])
	_cq(b, 16, s[4]); b.encode_s8(30, int(clampf(s[6], -1, 1) * 127)); b.encode_u8(31, clampi(int(s[7] / 12.0), 0, 255)); b.encode_u8(32, int(s[8]) & 255); _cq(b, 33, s[9])
	var c := b.slice(4, 24) + b.slice(30, 31) + b.slice(32)
	if c == parado and pt < 0.5: return   # parado: so 2 envios por segundo
	parado = c; pt = 0.0; p.send(1, b, 0)
func _estados(b: PackedByteArray) -> void:
	for o in range(0, b.size() - 42, 43):
		var id := b.decode_u16(o)
		if not infos.has(id): continue
		var f: Array = infos[id]; var d := b.slice(o + 2, o + 43)
		if not Rig.STATS.has(f[0]) or not (f[1] == "" or f[1] in Net.TK): continue
		var v := Vector3(d.decode_half(24), d.decode_half(26), d.decode_half(28))
		if not v.is_finite(): continue
		var r := net._remote(id); r.atraso = 240.0; r.push([d.decode_u32(0), d.decode_s32(4) * 0.001, d.decode_s32(8) * 0.001, d.decode_s32(12) * 0.001, _dq(d, 16), v, d.decode_s8(30) / 127.0, d.decode_u8(31) * 12.0, d.decode_u8(32), _dq(d, 33), f[0], f[1], f[2]], net.players.get(id, {nome = "?"}).nome)

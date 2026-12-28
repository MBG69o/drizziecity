class_name Net extends Node
## Modo online local: servidor ENet na rede Wi-Fi + descoberta automatica (broadcast UDP e varredura da sub-rede)
signal servers_changed
signal roster
signal chat(who: String, msg: String)
const PORT := 27115
const DPORT := 27116
const VER := 1
const TK := ["t_bau", "t_frigo", "t_graneleiro", "t_tanque", "t_container", "t_cacamba"]
var peer: ENetMultiplayerPeer
var disc := PacketPeerUDP.new()
var scan := PacketPeerUDP.new()
var servers := {}     # ip -> {nome, n, t}
var players := {}     # id -> {nome, ...}
var remotes := {}     # id -> RemoteTruck
var scanning := false
var hosting := false
var st := 0.0
var tick := 0.0
var world: Node       # main.gd
var lz: Truck         # carreta solta ja anunciada ao comboio
var has_lz := false
var idle_n := 0
var lz_t := 0.0
var lz_p := Transform3D()
var status := ""
var on: Online

func active() -> bool: return on.on or lan()
func lan() -> bool: return peer != null and peer.get_connection_status() == MultiplayerPeer.CONNECTION_CONNECTED

func _ready() -> void:
	on = Online.new(); on.net = self; add_child(on)
	multiplayer.peer_connected.connect(func(id): hello.rpc_id(id, G.set_.name, VER); if hosting: _sync.rpc_id(id, world.sky.time, String(world.sky.fs.st)))
	multiplayer.peer_disconnected.connect(func(id):
		if players.has(id): G.say("%s saiu do comboio" % players[id].nome); players.erase(id)
		if remotes.has(id): remotes[id].queue_free(); remotes.erase(id)
		roster.emit())
	multiplayer.connected_to_server.connect(func(): status = "Conectado"; world.sky.remote = true; G.say("Conectado ao comboio!", 1); roster.emit())
	multiplayer.connection_failed.connect(func(): status = "Não foi possível conectar"; stop(); G.say("Não foi possível conectar. Confira se os dois aparelhos estão no mesmo Wi-Fi", 2))
	multiplayer.server_disconnected.connect(func(): G.say("O anfitrião encerrou a sala", 2); stop())

func local_ips() -> Array:
	var o := []
	for a in IP.get_local_addresses():
		if a.count(".") == 3 and not a.begins_with("127.") and not a.begins_with("169.254"): o.append(a)
	o.sort_custom(func(a, b): return int(a.begins_with("192.168")) > int(b.begins_with("192.168"))); return o

func host() -> bool:
	stop(); peer = ENetMultiplayerPeer.new(); var e := peer.create_server(PORT, 15)
	if e != OK: peer = null; G.say("Não foi possível abrir a sala (porta ocupada)", 2); return false
	multiplayer.multiplayer_peer = peer; hosting = true; status = "Sala aberta"
	if disc.bind(DPORT) != OK: G.say("Descoberta automática indisponível; use o IP", 2)
	roster.emit(); return true
func join(ip: String) -> void:
	stop(); peer = ENetMultiplayerPeer.new()
	if peer.create_client(ip.strip_edges(), PORT) != OK: peer = null; status = "Endereço inválido"; G.say(status, 2); return
	multiplayer.multiplayer_peer = peer; status = "Conectando a %s..." % ip; roster.emit()
func stop() -> void:
	on.sai()
	if peer: peer.close()
	peer = null; multiplayer.multiplayer_peer = OfflineMultiplayerPeer.new(); hosting = false; disc.close(); status = ""
	for r in remotes.values(): r.queue_free()
	remotes.clear(); players.clear(); has_lz = false; lz = null
	if world and world.sky: world.sky.remote = false
	roster.emit()

func start_scan() -> void: servers.clear(); scan.close(); scan.set_broadcast_enabled(true); scan.bind(0); scanning = true; st = 0.0
func stop_scan() -> void: scanning = false; scan.close()

func _process(dt: float) -> void:
	if hosting and disc.is_bound():
		while disc.get_available_packet_count() > 0:
			var p := disc.get_packet().get_string_from_utf8()
			if p == "ROTABRASIL?": disc.set_dest_address(disc.get_packet_ip(), disc.get_packet_port()); disc.put_packet(JSON.stringify({g = "rota", v = VER, nome = G.set_.name, n = players.size() + 1}).to_utf8_buffer())
	if scanning:
		st -= dt
		if st <= 0:
			st = 2.0; var q := "ROTABRASIL?".to_utf8_buffer(); scan.set_dest_address("255.255.255.255", DPORT); scan.put_packet(q)
			# alguns aparelhos bloqueiam broadcast: consulta direta a cada endereco da sub-rede /24
			for ip in local_ips():
				var b: String = ip.get_base_dir() if false else ip.substr(0, ip.rfind("."))
				for i in range(1, 255): scan.set_dest_address("%s.%d" % [b, i], DPORT); scan.put_packet(q)
		while scan.get_available_packet_count() > 0:
			var d = JSON.parse_string(scan.get_packet().get_string_from_utf8())
			if d is Dictionary and d.get("g") == "rota": servers[scan.get_packet_ip()] = {nome = str(d.nome).left(20), n = int(d.n), ok = int(d.v) == VER}; servers_changed.emit()
	if not active() or not world or not world.truck: return
	# carreta solta: avisa na hora ao soltar ou engatar, 10x/s enquanto se move e 1x/s parada (para quem entra depois)
	var l: Truck = world.loose if is_instance_valid(world.loose) else null; lz_t -= dt; var ch: bool = (l != null) != has_lz or (l != null and l != lz)
	if ch: tick = 0.0; lz_t = 0.0
	if l and lz_t <= 0:
		var g := Transform3D(l.global_basis, l.global_position + W.origin); var mv := not g.origin.is_equal_approx(lz_p.origin) or not g.basis.is_equal_approx(lz_p.basis); idle_n = 0 if ch or mv else idle_n + 1; lz_t = 0.1
		if idle_n == 0 or (idle_n % 10 == 0 and not on.on): _solta([l.rig.kind, l.global_position.x + W.origin.x, l.global_position.y, l.global_position.z + W.origin.z, Quaternion(l.global_basis.orthonormalized())])
		lz_p = g
	elif ch: _solta([])
	lz = l; has_lz = l != null
	tick -= dt
	if tick <= 0:
		tick = 1.0 / 15.0
		if not lan(): return
		state.rpc(estado())
		if hosting and Engine.get_process_frames() % 300 < 5: _sync.rpc(world.sky.time, String(world.sky.fs.st))

func estado() -> Array:
	var t: Truck = world.truck; var p = t.global_position; var tr = t.trailer; var fl: int = t.rig.lights | (int(world.horn) << 2) | ((t.rig.blink + 1) << 3) | (int(t.brake > 0.05) << 5) | (int(t.dir < 0) << 6)
	return [Time.get_ticks_msec(), p.x + W.origin.x, p.y, p.z + W.origin.z, Quaternion(t.global_basis.orthonormalized()), t.linear_velocity, t.steer, t.rpm, fl, Quaternion(tr.global_basis.orthonormalized()) if tr else Quaternion.IDENTITY, t.rig.kind, tr.rig.kind if tr else "", G.p.color.get(t.rig.kind, Color(-1, 0, 0))]
func _solta(a: Array) -> void:
	if on.on: on._manda(["solta", a])
	else: state_loose.rpc(a)
func fala(i: int) -> void:
	if on.on: on.fala(i); chat.emit(G.set_.name, Online.FRASES[i])
	else: say.rpc(Online.FRASES[i])
func _clima(w: String) -> void: if w in ["LIMPO", "NUBLADO", "CHUVA", "TEMPESTADE", "NEBLINA"]: world.sky.fs.go(StringName(w))
@rpc("any_peer", "reliable") func hello(nome: String, v: int) -> void:
	var id := multiplayer.get_remote_sender_id(); players[id] = {nome = nome.left(20)}
	if v != VER: G.say("%s usa outra versão do jogo" % nome, 2)
	G.say("%s entrou no comboio" % players[id].nome, 1); roster.emit()
@rpc("authority", "reliable") func _sync(t: float, w: String) -> void:
	world.sky.time = t
	if w in ["LIMPO", "NUBLADO", "CHUVA", "TEMPESTADE", "NEBLINA"]: world.sky.fs.go(StringName(w))
@rpc("any_peer", "unreliable_ordered") func state(s: Array) -> void:
	var id := multiplayer.get_remote_sender_id()
	if s.size() != 13 or not Rig.STATS.has(s[10]) or not (s[11] == "" or s[11] in TK): return
	_remote(id).push(s, players.get(id, {nome = "?"}).nome)
func _remote(id: int) -> RemoteTruck:
	if not remotes.has(id): var r := RemoteTruck.new(); world.dyn.add_child(r); remotes[id] = r
	return remotes[id]
# o nome precisa continuar por ultimo em ordem alfabetica: assim versoes antigas ainda entram no comboio
@rpc("any_peer", "reliable") func state_loose(s: Array) -> void:
	if not world or not world.truck: return
	var id := multiplayer.get_remote_sender_id()
	if s.is_empty():
		if remotes.has(id): remotes[id].loose([])
	elif s.size() == 5 and s[0] in TK and s[1] is float and s[2] is float and s[3] is float and s[4] is Quaternion and s[4].is_normalized(): _remote(id).loose(s)
@rpc("any_peer", "reliable", "call_local") func say(m: String) -> void:
	var id := multiplayer.get_remote_sender_id(); var who: String = G.set_.name if id == multiplayer.get_unique_id() else players.get(id, {nome = "?"}).nome; chat.emit(who, m.left(80))

class RemoteTruck extends Node3D:
	var buf := []; var rig: Rig; var tr: Rig; var trk := ""; var kind := ""; var vel := Vector3.ZERO; var lab: Label3D; var off := 0.0; var body: AnimatableBody3D; var tbody: AnimatableBody3D; var horn := false; var au: AudioStreamPlayer3D; var eng: AudioStreamPlayer3D; var ax := Vector3.ZERO
	func _init() -> void: add_to_group("remote"); physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	func push(s: Array, nome: String) -> void:
		var now := Time.get_ticks_msec(); var o := now - int(s[0]); off = o if buf.is_empty() else minf(lerpf(off, o, 0.02), o + 60); buf.append(s)
		if buf.size() > 30: buf.pop_front()
		if s[10] != kind:
			if rig: rig.queue_free()
			kind = s[10]; rig = Rig.new().setup(kind, s[12] if s[12].r >= 0 else null); add_child(rig)
			if not lab: lab = Label3D.new(); lab.font = M.f_b; lab.billboard = BaseMaterial3D.BILLBOARD_ENABLED; lab.fixed_size = true; lab.pixel_size = 0.0008; lab.font_size = 40; lab.outline_size = 10; lab.no_depth_test = true; lab.position.y = 4.8; add_child(lab); au = AudioStreamPlayer3D.new(); au.stream = load("res://assets/audio/horn.ogg"); au.unit_size = 25; au.bus = "SFX"; add_child(au); eng = AudioStreamPlayer3D.new(); eng.stream = load("res://assets/audio/engine.ogg"); eng.unit_size = 9; eng.bus = "SFX"; add_child(eng); eng.play(); body = _bd(Vector3(2.5, 2.9, 6.5), Vector3(0, 1.8, 2.6))
		if lab: lab.text = nome
		if s[11] != trk:
			trk = s[11]
			if tr: tr.queue_free(); tr = null; tbody = null
			if trk != "": tr = Rig.new().setup(trk); add_child(tr); tr.top_level = true; tbody = _bd(Vector3(2.5, 3.4, 12.6), Vector3(0, 2.3, 5.3), tr)
	# carreta que o dono deixou solta: fica onde esta, com os pes de apoio baixados
	var lr: Rig; var lk := ""; var ls := []; var lb: AnimatableBody3D; var lsol := true
	func _lt() -> Transform3D: return Transform3D(Basis(ls[4]), Vector3(ls[1] - W.origin.x, ls[2], ls[3] - W.origin.z))
	func loose(s: Array) -> void:
		ls = s; var k: String = s[0] if s.size() > 0 else ""
		if k == lk: return
		lk = k
		if lr: lr.queue_free(); lr = null; lb = null
		if k == "": return
		lr = Rig.new().setup(k); add_child(lr); lr.top_level = true; lr.legs_down = 1.0; lr.global_transform = _lt(); lb = _bd(Vector3(2.5, 3.4, 12.6), Vector3(0, 2.3, 5.3), lr)
		lsol = (solid and fresh <= 0) or _gap(lr.global_transform * Vector3(0, 0, 5.3)) > 11.0
	func _loose(d: float) -> void:
		if not lr: return
		var g := _lt(); lr.global_transform = g if lr.global_position.distance_to(g.origin) > 4.0 else lr.global_transform.interpolate_with(g, minf(1, d * 10))
		if not lsol and _gap(lr.global_transform * Vector3(0, 0, 5.3)) > 14.0: lsol = true
		lb.collision_layer = 2 if lsol else 0
	func _bd(sz: Vector3, p: Vector3, par: Node3D = self) -> AnimatableBody3D: var b := AnimatableBody3D.new(); b.sync_to_physics = false; b.collision_layer = 2; b.collision_mask = 0; var c := CollisionShape3D.new(); var x := BoxShape3D.new(); x.size = sz; c.shape = x; c.position = p; b.add_child(c); par.add_child(b); return b
	var solid := true
	# distancia ate o meu caminhao, a carreta engatada e a solta
	func _gap(p: Vector3) -> float:
		var pl: Node3D = get_tree().get_first_node_in_group("me"); var d := pl.global_position.distance_to(p) if pl else 1e9
		for n in get_tree().get_nodes_in_group("dyn"): if n is Truck and n.is_trailer: d = minf(d, (n.global_transform * Vector3(0, 0, 5.3)).distance_to(p) - 2.5)
		return d
	# so fica solido quando ha espaco: evita empurrar quem nasce no mesmo posto
	func _solidity() -> void:
		var pl: Truck = get_tree().get_first_node_in_group("me")
		if pl == null: return
		if solid and fresh <= 0: return   # depois de solido, assim fica
		var d := _gap(global_position); var dt := d if not tr else minf(d, _gap(tr.global_transform * Vector3(0, 0, 6)))
		if dt < 9.0 and fresh > 0: solid = false
		elif dt > 14.0: solid = true
		fresh -= 1
		if body: body.collision_layer = 2 if solid else 0
		if tbody: tbody.collision_layer = 2 if solid else 0
	var fresh := 120
	var atraso := 140.0   # folga de interpolacao em ms: maior pela internet
	func _process(_d: float) -> void:
		_loose(_d)
		if buf.size() < 2: return
		_solidity()
		var t := Time.get_ticks_msec() - off - atraso; var i := buf.size() - 2
		while i > 0 and buf[i][0] > t: i -= 1
		var a = buf[i]; var b = buf[i + 1]; var k := clampf((t - a[0]) / maxf(b[0] - a[0], 1), 0, 2.2); var x: float = lerpf(a[1], b[1], k) - W.origin.x; var z: float = lerpf(a[3], b[3], k) - W.origin.z; global_transform = Transform3D(Basis(a[4].slerp(b[4], minf(k, 1))), Vector3(x, lerpf(a[2], b[2], k), z)); vel = b[5]
		if tr: var h := global_transform * Vector3(0, 1.2, -rig.m.fifth[1]); var bb := Basis(a[9].slerp(b[9], minf(k, 1))); tr.global_transform = Transform3D(bb, h - bb * Vector3(0, 1.2, 0))
		var f: int = b[8]; rig.speed = vel.dot(-global_basis.z); rig.steer = lerpf(a[6], b[6], minf(k, 1)); rig.rpm = b[7]; rig.lights = mini(f & 3, 2); rig.blink = ((f >> 3) & 3) - 1; rig.braking = float((f >> 5) & 1); rig.rev = (f >> 6) & 1 == 1; rig.throttle = 0.5; rig.wiper = Sky3D.rain > 0.1; horn = (f >> 2) & 1 == 1; eng.pitch_scale = clampf(b[7] / 1000.0, 0.5, 2.4)
		if tr: tr.speed = rig.speed; tr.lights = rig.lights; tr.blink = rig.blink; tr.braking = rig.braking
		if horn and not au.playing: au.play()
		elif not horn and au.playing: au.stop()

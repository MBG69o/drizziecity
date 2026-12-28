class_name Net extends Node
## Modo online local: servidor ENet na rede Wi-Fi + descoberta automatica (broadcast UDP e varredura da sub-rede)
signal servers_changed
signal roster
signal chat(who: String, msg: String)
const PORT := 27115
const DPORT := 27116
const VER := 1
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
var status := ""

func active() -> bool: return peer != null and peer.get_connection_status() == MultiplayerPeer.CONNECTION_CONNECTED

func _ready() -> void:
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
	if peer: peer.close()
	peer = null; multiplayer.multiplayer_peer = OfflineMultiplayerPeer.new(); hosting = false; disc.close(); status = ""
	for r in remotes.values(): r.queue_free()
	remotes.clear(); players.clear()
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
	tick -= dt
	if tick <= 0:
		tick = 1.0 / 15.0; var t: Truck = world.truck; var p = t.global_position; var tr = t.trailer; var fl: int = t.rig.lights | (int(world.horn) << 2) | ((t.rig.blink + 1) << 3) | (int(t.brake > 0.05) << 5) | (int(t.dir < 0) << 6)
		state.rpc([Time.get_ticks_msec(), p.x + W.origin.x, p.y, p.z + W.origin.z, Quaternion(t.global_basis.orthonormalized()), t.linear_velocity, t.steer, t.rpm, fl, Quaternion(tr.global_basis.orthonormalized()) if tr else Quaternion.IDENTITY, t.rig.kind, tr.rig.kind if tr else "", G.p.color.get(t.rig.kind, Color(-1, 0, 0))])
		if hosting and Engine.get_process_frames() % 300 < 5: _sync.rpc(world.sky.time, String(world.sky.fs.st))

@rpc("any_peer", "reliable") func hello(nome: String, v: int) -> void:
	var id := multiplayer.get_remote_sender_id(); players[id] = {nome = nome.left(20)}
	if v != VER: G.say("%s usa outra versão do jogo" % nome, 2)
	G.say("%s entrou no comboio" % players[id].nome, 1); roster.emit()
@rpc("authority", "reliable") func _sync(t: float, w: String) -> void:
	world.sky.time = t
	if w in ["LIMPO", "NUBLADO", "CHUVA", "TEMPESTADE", "NEBLINA"]: world.sky.fs.go(StringName(w))
@rpc("any_peer", "unreliable_ordered") func state(s: Array) -> void:
	var id := multiplayer.get_remote_sender_id()
	if s.size() != 13 or not Rig.STATS.has(s[10]) or not (s[11] == "" or s[11] in ["t_bau", "t_frigo", "t_graneleiro", "t_tanque", "t_container", "t_cacamba"]): return
	if not remotes.has(id): var r := RemoteTruck.new(); world.dyn.add_child(r); remotes[id] = r
	remotes[id].push(s, players.get(id, {nome = "?"}).nome)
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
	func _bd(sz: Vector3, p: Vector3, par: Node3D = self) -> AnimatableBody3D: var b := AnimatableBody3D.new(); b.sync_to_physics = false; b.collision_layer = 2; b.collision_mask = 0; var c := CollisionShape3D.new(); var x := BoxShape3D.new(); x.size = sz; c.shape = x; c.position = p; b.add_child(c); par.add_child(b); return b
	var solid := true
	# so fica solido quando ha espaco: evita empurrar quem nasce no mesmo posto
	func _solidity() -> void:
		var pl: Truck = get_tree().get_first_node_in_group("me")
		if pl == null: return
		var d := pl.global_position.distance_to(global_position); var dt := d if not tr else minf(d, pl.global_position.distance_to(tr.global_transform * Vector3(0, 0, 6)))
		if dt < 9.0 and fresh > 0: solid = false
		elif dt > 14.0: solid = true
		fresh -= 1
		if body: body.collision_layer = 2 if solid else 0
		if tbody: tbody.collision_layer = 2 if solid else 0
	var fresh := 120
	func _process(_d: float) -> void:
		if buf.size() < 2: return
		_solidity()
		var t := Time.get_ticks_msec() - off - 140.0; var i := buf.size() - 2
		while i > 0 and buf[i][0] > t: i -= 1
		var a = buf[i]; var b = buf[i + 1]; var k := clampf((t - a[0]) / maxf(b[0] - a[0], 1), 0, 2.2); var x: float = lerpf(a[1], b[1], k) - W.origin.x; var z: float = lerpf(a[3], b[3], k) - W.origin.z; global_transform = Transform3D(Basis(a[4].slerp(b[4], minf(k, 1))), Vector3(x, lerpf(a[2], b[2], k), z)); vel = b[5]
		if tr: var h := global_transform * Vector3(0, 1.2, -rig.m.fifth[1]); var bb := Basis(a[9].slerp(b[9], minf(k, 1))); tr.global_transform = Transform3D(bb, h - bb * Vector3(0, 1.2, 0))
		var f: int = b[8]; rig.speed = vel.dot(-global_basis.z); rig.steer = lerpf(a[6], b[6], minf(k, 1)); rig.rpm = b[7]; rig.lights = mini(f & 3, 2); rig.blink = ((f >> 3) & 3) - 1; rig.braking = float((f >> 5) & 1); rig.rev = (f >> 6) & 1 == 1; rig.throttle = 0.5; rig.wiper = Sky3D.rain > 0.1; horn = (f >> 2) & 1 == 1; eng.pitch_scale = clampf(b[7] / 1000.0, 0.5, 2.4)
		if tr: tr.speed = rig.speed; tr.lights = rig.lights; tr.blink = rig.blink; tr.braking = rig.braking
		if horn and not au.playing: au.play()
		elif not horn and au.playing: au.stop()

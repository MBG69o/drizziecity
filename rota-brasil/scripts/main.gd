extends Node3D
## Fluxo do jogo (FSM), cameras, origem flutuante, GPS, interacoes
var stream: Stream
var sky: Sky3D
var dyn: Node3D
var truck: Truck
var traffic: Traffic
var net: Net
var quest: Quest
var sfx: Sfx
var ui: UI
var hud: Hud
var touch: TouchCtl
var cam := Camera3D.new()
var cab_l := OmniLight3D.new()   # luz de cortesia da cabine
var fs := FSM.new()
var playing := false
var walking := false
var walker: CharacterBody3D
var human: Person
var cam_mode := 0       # 0 atras 1 cabine 2 capo 3 cinematica 4 livre
var orbit := Vector2(0, 0.16)
var dist := 13.5
var look_t := 0.0
var cine := false
var cine_p := Vector3.ZERO
var cine_t := 0.0
var action := ""
var act_poi := -1
var horn := false
var nav: Array = []
var nav_set := {}
var nav_left := 0.0
var navi := {}
var dest := {}          # {node, pos, nm}
var ntick := 0.0
var shake := 0.0
var fovk := 0.0
var fps_a := 60.0
var auto_s := 1.0
var toll := {}
var fatigue := 0.0
var bot := false
var cruise := 0.0        # piloto automatico (m/s)
var loose: Truck         # carreta solta esperando ser engatada
var turned := false
var gps_v: SubViewport
var saved := 0.0
var warm := 0

func _ready() -> void:
	dyn = Node3D.new(); add_child(dyn); stream = Stream.new(); stream.physics_interpolation_mode = PHYSICS_INTERPOLATION_MODE_OFF; add_child(stream); cam.physics_interpolation_mode = PHYSICS_INTERPOLATION_MODE_OFF; cam.far = 9500; cam.near = 0.12; cam.current = true; cam.cull_mask = 0xFFFFF & ~Stream.REFL_LAYER; add_child(cam); cab_l.omni_range = 2.6; cab_l.light_energy = 1.1; cab_l.light_color = Color(0.9, 0.94, 1); cab_l.light_specular = 0.2; cab_l.physics_interpolation_mode = PHYSICS_INTERPOLATION_MODE_OFF; add_child(cab_l)
	sky = Sky3D.new(); sky.cam = cam; sky.stream = stream; add_child(sky); sky.time = G.p.time; traffic = Traffic.new(); traffic.stream = stream; add_child(traffic); quest = Quest.new(); quest.main = self; sfx = Sfx.new(); sfx.main = self; add_child(sfx); net = Net.new(); net.name = "Net"; net.world = self; add_child(net); sky.thunder = func(d): get_tree().create_timer(d).timeout.connect(func(): sfx.one("thunder", -4, randf_range(0.8, 1.1)))
	net.chat.connect(func(w, m): G.say("%s: %s" % [w, m], 1); sfx.one("tick"))
	var cl := CanvasLayer.new(); cl.layer = 2; add_child(cl); hud = Hud.new(); hud.main = self; touch = TouchCtl.new(); touch.main = self; cl.add_child(hud); gps_v = SubViewport.new(); gps_v.size = Vector2i(368, 216); gps_v.disable_3d = true; gps_v.render_target_update_mode = SubViewport.UPDATE_ONCE; add_child(gps_v); var gh := Hud.new(); gh.gps = true; gh.main = self; gps_v.add_child(gh); cl.add_child(touch); touch.pressed.connect(_btn); ui = UI.new(); ui.main = self; add_child(ui)
	if not G.p.started: _start_pos()
	spawn_truck(); add_child(quest); ui.loading(true)
	fs.add(&"CARREGA", Callable(), _loading).add(&"MENU", func(): ui.title(); hud.visible = false; touch.visible = false).add(&"DIRIGE", func(): hud.visible = true; touch.visible = true).add(&"PE"); fs.go(&"CARREGA")
	if G.autotest != "": add_child(load("res://scripts/autotest.gd").new())

func _start_pos() -> void:
	var c = null
	for q in W.cities: if q.n == "Goiânia": c = q
	var best := 0
	for i in W.poi.size():
		if W.poi[i][0] == 0 and W.cities[W.poi[i][7]] == c:
			best = i; break
	var o = W.poi[best]; var e = W.edges[o[5]]; var d: Vector3 = W.along(e, o[6] * 16.0)[1]; var to := (W.ppos(e, o[6]) - Vector3(o[1], o[3], o[2])).normalized(); var r := Vector3(-d.z, 0, d.x); var p: Vector3 = Vector3(o[1], o[3], o[2]) + to * 26.0
	if r.dot(to) < 0: d = -d
	G.p.x = p.x; G.p.z = p.z; G.p.yaw = atan2(-d.x, -d.z)

func spawn_truck() -> void:
	W.origin = Vector3(snappedf(G.p.x, 256), 0, snappedf(G.p.z, 256)); stream.shift()
	if truck: truck.queue_free()
	truck = Truck.new().setup(G.p.truck, G.p.color.get(G.p.truck)); truck.rig.mt.gps.albedo_texture = gps_v.get_texture(); cruise = 0.0; truck.add_to_group("me"); dyn.add_child(truck); traffic.player = truck; truck.crashed.connect(_crash); truck.freeze = true; apply_up(); var y: float = W.height_at(G.p.x, G.p.z); var r: Dictionary = W.nearest_road(G.p.x, G.p.z, 60)
	if r.has("e") and r.d < 50: y = maxf(y, r.pos.y)
	truck.place(Vector3(G.p.x - W.origin.x, y + 0.35, G.p.z - W.origin.z), G.p.yaw); stream.focus = truck.abs_pos(); stream.ready_near = false; cam.global_position = truck.global_position + Vector3(0, 6, 14)
func apply_up() -> void: truck.hp = Rig.STATS[G.p.truck].hp * (1 + 0.12 * G.p.up.get(G.p.truck, 0))
func swap(k: String) -> void:
	if truck.trailer: G.say("Solte a carga antes de trocar de caminhão", 2); return
	_store(); G.p.truck = k; var st := playing; spawn_truck(); stream.ready_near = true; truck.freeze = false; playing = st; quest.resume(); G.save()
func spawn_trailer(k: String, tons: float) -> void:
	if is_instance_valid(loose): loose.queue_free()
	loose = null
	var t = Truck.new().setup(k, null, tons); dyn.add_child(t); t.global_transform = Transform3D(truck.global_basis, truck.global_transform * Vector3(0, 0.02, -truck.m.fifth[1])); t.reset_physics_interpolation(); truck.attach(t); sfx.one("door", -4, 0.7)
	t.crashed.connect(_crash)

## tela de carregamento: guarda os modelos na memoria e desenha uma amostra de cada material, para nada compilar ou ler o disco dirigindo
var fila: Array = Rig.ORDER + Rig.REBOQUES
var amostra: Node3D
func _loading(_d: float) -> void:
	if not fila.is_empty(): Rig.cena(fila.pop_back())
	get_viewport().disable_3d = not stream.ready_near or G.autotest != ""   # nada de desenhar 3D atras da tela de carregamento
	if not stream.ready_near: warm = 0
	else: warm += 1
	if warm == 1 and G.autotest == "": _amostra()
	if (warm > 14 or G.autotest != "") and fs.t > 0.5 and fila.is_empty():
		if amostra: amostra.queue_free(); amostra = null
		truck.freeze = false; espera = 4.0; G.boot_ok(); ui.loading(false); fs.go(&"MENU") if G.autotest == "" else start()
func _amostra() -> void:
	amostra = Node3D.new(); cam.add_child(amostra); amostra.position = Vector3(0, 0, -9); var i := [0]   # em lista: a funcao abaixo copia numeros soltos
	var bota := func(n: Node3D, tam: float): amostra.add_child(n); n.position = Vector3((i[0] % 14 - 6.5) * 0.7, (i[0] / 14 - 2.5) * 0.9, 0); i[0] += 1; n.scale = Vector3.ONE * 0.5 / maxf(tam, 0.1)
	for k in M.lib:
		var me: Mesh = M.lib[k]; var t := me.get_aabb().get_longest_axis_size(); var mi := MeshInstance3D.new(); mi.mesh = me; bota.call(mi, t)
		var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_custom_data = true; mm.use_colors = sky.compat; mm.mesh = me; mm.instance_count = 1; mm.set_instance_transform(0, Transform3D.IDENTITY); mm.set_instance_custom_data(0, Color(8, 20, 8, 0.4) if k == "tower" else Color(0, 0, 0, 0))
		if sky.compat: mm.set_instance_color(0, Color.WHITE)
		var mu := MultiMeshInstance3D.new(); mu.multimesh = mm; bota.call(mu, t)
	for k in ["grifo", "t_bau"]: var r := Rig.new().setup(k, null, true); bota.call(r, 16.0); for b in r.beams: b.visible = true
	bota.call(Led.quad("BR", "ROTA", "ROTA", 88, 0.09), 8.0); var l := Label3D.new(); l.text = "Rota 1"; l.font = M.f_sign; l.alpha_cut = Label3D.ALPHA_CUT_DISCARD; l.shaded = true; bota.call(l, 2.0)
	for m in [M.ocean, M.river, M.road, M.terrain]: var q := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(1, 1); pm.material = m; q.mesh = pm; bota.call(q, 1.0)
	for p in [truck.rig.p_smoke, truck.rig.p_dust, truck.rig.p_spray]: if p: var c: GPUParticles3D = p.duplicate(); c.emitting = true; bota.call(c, 2.0)
	var o := OmniLight3D.new(); o.omni_range = 4; amostra.add_child(o); var sp := SpotLight3D.new(); amostra.add_child(sp)
func start() -> void:
	ui.clear(); playing = true; walking = false; G.p.started = true; fs.go(&"DIRIGE"); truck.hand = false; quest.resume()
	if G.p.done == 0 and G.p.job.is_empty(): G.say("Abra o tablet e aceite seu primeiro frete", 1)
func to_title() -> void: _store(); G.save(); ui.clear(); playing = false; truck.hand = true; fs.go(&"MENU")
func new_game() -> void: G.new_profile(); G.save(); get_tree().reload_current_scene()
func menu_open() -> bool: return ui.is_open() or not playing
func _store() -> void:
	if not truck: return
	var a = truck.abs_pos(); G.p.x = a.x; G.p.z = a.z; G.p.yaw = truck.global_rotation.y; G.p.time = sky.time
func _notification(w: int) -> void:
	if w in [NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_WM_GO_BACK_REQUEST] and playing: _store(); G.save()
	if w == NOTIFICATION_WM_GO_BACK_REQUEST:
		if ui.is_open():
			ui.clear()
			if not playing: ui.title()
		elif playing: ui.open("fretes")

func _btn(id: String) -> void:
	if truck.rig.cab and cam_mode == 1 and id in ["dome", "lights", "haz", "wiper", "diff", "ebrake", "cruise", "radio", "gP", "engine"]: truck.rig.cab.reach("painel", 0.7)
	match id:
		"cam": cam_mode = (cam_mode + 1) % 5; orbit = Vector2(0, 0.16); cine_t = 0; truck.rig.cockpit = cam_mode == 1; G.say(["Câmera externa", "Cabine", "Capô", "Cinematográfica", "Livre: arraste para girar"][cam_mode])
		"lights": truck.rig.lights = (truck.rig.lights + 1) % 3; sfx.one("tick")
		"wiper": truck.rig.wiper = not truck.rig.wiper; sfx.one("tick")
		"hand", "gP": truck.hand = not truck.hand if id == "hand" else true; cruise = 0.0; sfx.one("air", -8)
		"gD", "gR":
			var d := 1 if id == "gD" else -1
			if d != truck.dir and absf(truck.vf) > 2.0: G.say("Pare antes de trocar entre D e R", 2)
			else:
				if truck.hand: sfx.one("air", -10, 1.15)
				truck.hand = false
				if d != truck.dir: truck.dir = d; truck.gear = 1; cruise = 0.0; sfx.one("gear", -6)
		"dome": truck.rig.cab.dome = not truck.rig.cab.dome; sfx.one("tick")
		"engine":
			truck.key = not truck.key; truck.on = truck.key and G.p.fuel > 0; cruise = 0.0; sfx.one("tick", 0, 0.7); G.say("Motor ligado" if truck.on else "Motor desligado")
		"diff":
			if absf(truck.vf) > 8.0 and not truck.diff: G.say("Reduza para menos de 30 km/h para travar", 2)
			else: truck.diff = not truck.diff; sfx.one("gear", -8, 0.8); G.say("Diferencial travado: mais tração na terra" if truck.diff else "Diferencial destravado")
		"ebrake": truck.ebrake = not truck.ebrake; sfx.one("tick"); G.say("Freio motor ligado: segura ao soltar o acelerador" if truck.ebrake else "Freio motor desligado")
		"cruise":
			if cruise > 0: cruise = 0.0; G.say("Piloto automático desligado")
			elif truck.vf < 8.0: G.say("Passe de 30 km/h para usar o piloto automático", 2)
			else: cruise = truck.vf; sfx.one("tick"); G.say("Piloto automático em %d km/h" % int(cruise * 3.6))
		"hitch": hitch()
		"radio": sfx.cycle()
		"bl": truck.rig.blink = 0 if truck.rig.blink == -1 else -1
		"br": truck.rig.blink = 0 if truck.rig.blink == 1 else 1
		"haz": truck.rig.blink = 0 if truck.rig.blink == 2 else 2
		"gear":
			if absf(truck.vf) < 2.0: truck.dir = -truck.dir; truck.gear = 1; sfx.one("gear", -6)
			else: G.say("Pare antes de trocar entre D e R", 2)
		"gup": truck.shift(truck.gear + 1)
		"gdn": truck.shift(truck.gear - 1)
		"map": ui.open("mapa")
		"phone": ui.open("fretes")
		"pause": ui.open("ajustes")
		"walk":
			if not walking and absf(truck.vf) > 0.6: G.say("Pare o caminhão para descer", 2)
			else: toggle_walk()
		"act": _action()

func _action() -> void:
	if walking: toggle_walk(); return
	if can_hitch(): hitch(); return
	match poi_type():
		0:
			var c: float = (1 - G.p.fuel) * 2900.0
			if c < 5: ui.open("itens")
			elif G.pay(c): G.p.fuel = 1.0; sfx.one("cash", -8); G.say("Tanque cheio: %s" % G.brl(c), 1)
		2, 3: ui.open("garagem")
		1: ui.open("fretes")
func can_hitch() -> bool:
	if not is_instance_valid(loose) or truck.trailer or walking or absf(truck.vf) > 1.2: return false
	var a := truck.global_transform * Vector3(0, 1.2, -truck.m.fifth[1]); var b := loose.global_transform * Vector3(0, 1.2, 0); return Vector2(a.x - b.x, a.z - b.z).length() < 1.8 and absf(a.y - b.y) < 0.9 and truck.global_basis.z.dot(loose.global_basis.z) > 0.8
func hitch() -> void:
	if truck.trailer:
		if absf(truck.vf) > 0.6: G.say("Pare o caminhão para desengatar", 2); return
		loose = truck.detach(); sfx.one("air", -4, 0.8); sfx.one("door", -6, 0.6); G.say("Carreta solta. Para engatar, volte de ré até o pino")
	elif can_hitch(): var t := loose; loose = null; t.freeze = false; truck.attach(t); sfx.one("door", -2, 0.7); G.say("Carreta engatada", 1)
	else: G.say("Dê ré até encostar no pino da carreta" if is_instance_valid(loose) else "Nenhuma carreta engatada", 2)
func poi_type() -> int: return -1 if act_poi < 0 else int(W.poi[act_poi][0])
func _near_poi() -> void:
	act_poi = -1; action = ""; var a = truck.abs_pos(); var c := Vector2i(int(floor(a.x / 256)), int(floor(a.z / 256)))
	for x in range(-1, 2):
		for z in range(-1, 2):
			for i in W.poi_cells.get(c + Vector2i(x, z), []):
				var o = W.poi[i]; var d := Vector2(o[1] - a.x, o[2] - a.z).length()
				if o[0] == 4: _toll(i, d)
				elif d < o[8] + 4: act_poi = i
	if walking: action = "ENTRAR NO CAMINHÃO" if walker.global_position.distance_to(truck.global_position) < 6 else ""; return
	if can_hitch(): action = "ENGATAR CARRETA"; return
	if is_instance_valid(loose): loose.freeze = loose.global_position.distance_to(truck.global_position) > 130.0
	if absf(truck.vf) < 1.0 and act_poi >= 0:
		match poi_type():
			0: action = "ABASTECER" if G.p.fuel < 0.98 else "LOJA DO POSTO"
			1: action = "VER FRETES" if G.p.job.is_empty() else ""
			2: action = "OFICINA"
			3: action = "CONCESSIONÁRIA"
	if poi_type() == 5 and absf(truck.vf) > 25 and not toll.has("prf%d" % act_poi): toll["prf%d" % act_poi] = 1; G.p.money = maxf(0, G.p.money - 195); G.say("Radar da polícia: multa de R$ 195", 2)
func _toll(i: int, d: float) -> void:
	if not stream.arms.has(i): return
	var op := d < 34.0
	for a in stream.arms[i]: var x: float = a.get_meta("x"); a.rotation.z = lerp_angle(a.rotation.z, 1.35 if op else 0.0, 0.12)
	if op and not toll.has(i): toll[i] = 1; var v = 9.0 * (truck.m.axR.size() + 1 + (3 if truck.trailer else 0)) * (0.5 if G.count("tag") > 0 else 1.0); G.p.money = maxf(0, G.p.money - v); G.say("Pedágio: %s" % G.brl(v)); sfx.one("cash", -14)
	elif d > 250: toll.erase(i)

func toggle_walk() -> void:
	if walking:
		if walker.global_position.distance_to(truck.global_position) > 8: G.say("Chegue mais perto da porta", 2); return
		truck.rig.open_door(0, 1.0); sfx.one("door"); await get_tree().create_timer(0.6).timeout; walker.queue_free(); walker = null; walking = false; truck.rig.driver.set_meta("in", true); truck.rig.open_door(0, 0.0); await get_tree().create_timer(0.6).timeout; sfx.one("door"); truck.hand = false; truck.on = truck.key; return
	truck.hand = true; truck.on = false; truck.rig.open_door(0, 1.0); sfx.one("door"); await get_tree().create_timer(0.65).timeout; truck.rig.driver.set_meta("in", false); walker = CharacterBody3D.new(); walker.collision_layer = 4; walker.collision_mask = 7; walker.floor_max_angle = 0.9; var c := CollisionShape3D.new(); var s := CapsuleShape3D.new(); s.radius = 0.28; s.height = 1.75; c.shape = s; c.position.y = 0.9; walker.add_child(c); human = Person.new(Color(0.16, 0.3, 0.52)); walker.add_child(human); dyn.add_child(walker); walker.add_to_group("dyn"); walker.global_position = truck.global_transform * Vector3(-2.1, 0.7, 1.2); walker.reset_physics_interpolation(); walking = true; orbit = Vector2(truck.global_rotation.y + 0.6, 0.2); truck.rig.open_door(0, 0.0)

# ------------------------------------------------------------- GPS
func set_dest(pi: int) -> void: var o = W.poi[pi]; dest = {node = W.edges[o[5]].b, pos = Vector2(o[1], o[2]), nm = quest.city_of(pi)}; dest["e"] = o[5]; dest["i"] = o[6]; _route()
func set_city(c: Dictionary) -> void:
	if c.is_empty(): return
	dest = {node = c.node, pos = Vector2(c.x, c.z), nm = c.n}; _route()
func clear_dest() -> void:
	dest = {}; nav = []; nav_set = {}; navi = {}
	if not G.p.job.is_empty() and playing: set_dest(G.p.job.s if G.p.job.st == "COLETA" else G.p.job.to)
func _route() -> void:
	if dest.is_empty() or not truck: return
	var a = truck.abs_pos(); var r: Dictionary = W.nearest_road(a.x, a.z, 700, true)
	if not r.has("e"): nav = []; return
	var e = W.edges[r.e]; var L: float = W.elen(e); var s: float = (r.i + r.t) * 16.0; var best := []; var bl := 1e18; var dn: Array = [[dest.node, 0.0]]
	if dest.has("e"):
		var de = W.edges[dest.e]; dn = [[de.a, dest.i * 16.0], [de.b, W.elen(de) - dest.i * 16.0]]
	if dest.has("e") and dest.e == r.e: nav = [[r.e, 1 if dest.i * 16.0 > s else -1]]; nav_set = {r.e: 1}; return
	for q in dn:
		for f in [[e.b, L - s, 1], [e.a, s, -1]]:
			var p: Array = W.route(f[0], q[0]); if p.is_empty() and f[0] != q[0]: continue
			var l: float = f[1] + W.route_len(p) + q[1]
			if p.size() > 0 and p[0][0] == r.e: continue
			if l < bl:
				bl = l; best = [[r.e, f[2]]] + p
				if dest.has("e"): best.append([dest.e, 1 if q[0] == W.edges[dest.e].a else -1])
	nav = best; nav_set = {}
	for q in nav: nav_set[q[0]] = 1
	if nav.is_empty(): G.say("Sem estrada até lá. Procure uma balsa nas cidades do porto", 2)
func _nav(dt: float) -> void:
	ntick -= dt
	if ntick > 0 or dest.is_empty(): return
	ntick = 0.4; var a = truck.abs_pos()
	if not dest.has("e") and Vector2(a.x, a.z).distance_to(dest.pos) < 130: G.say("Você chegou a %s" % dest.nm, 1); dest = {}; nav = []; nav_set = {}; return
	var r: Dictionary = W.nearest_road(a.x, a.z, 200, true); if not r.has("e") or nav.is_empty(): return
	var k := -1
	for i in mini(4, nav.size()):
		if nav[i][0] == r.e:
			k = i; break
	if k < 0:
		if r.d < 25: _route()
		return
	nav = nav.slice(k); var e = W.edges[nav[0][0]]; var s: float = (r.i + r.t) * 16.0; var rem: float = W.elen(e) - s if nav[0][1] > 0 else s; nav_left = rem
	for i in range(1, nav.size()): nav_left += W.elen(W.edges[nav[i][0]])
	if dest.has("e"):
		var de = W.edges[dest.e]
		if nav.size() == 1: rem = absf(dest.i * 16.0 - s); nav_left = rem
		else: nav_left -= W.elen(de) - (dest.i * 16.0 if nav[-1][1] > 0 else W.elen(de) - dest.i * 16.0)
	var acc := rem; navi = {turn = 0.0, d = nav_left, txt = dest.nm}
	for i in range(0, nav.size() - 1):
		var e0 = W.edges[nav[i][0]]; var e1 = W.edges[nav[i + 1][0]]; var d0: Vector3 = W.along(e0, W.elen(e0) - 14 if nav[i][1] > 0 else 14.0)[1] * nav[i][1]; var d1: Vector3 = W.along(e1, 30.0 if nav[i + 1][1] > 0 else W.elen(e1) - 30)[1] * nav[i + 1][1]; var an := d0.signed_angle_to(d1, Vector3.UP)
		if absf(an) > 0.42 or (e0.nm != e1.nm and W.adj[e0.b if nav[i][1] > 0 else e0.a].size() > 2 and absf(an) > 0.2): navi = {turn = an, d = acc, txt = "%s %s" % ["Esquerda:" if an > 0.2 else ("Direita:" if an < -0.2 else "Siga:"), e1.nm]}; break
		acc += W.elen(e1)
func at_city() -> Dictionary: var a = truck.abs_pos(); var c: Dictionary = W.nearest_city(a.x, a.z); return c if Vector2(c.x - a.x, c.z - a.z).length() < c.r + 500 else {}
const PORTS := ["Belém", "Macapá", "Manaus", "Santarém"]
func ferry_ok(a: Dictionary, b: Dictionary) -> bool: return a.n in PORTS and b.n in PORTS and a.n != b.n and truck.trailer == null
func ferry(c: Dictionary) -> void:
	if not G.pay(850): return
	sky.time = fmod(sky.time + 9, 24); ui.clear(); teleport(Vector3(c.x, 0, c.z)); G.say("A balsa atracou em %s" % c.n, 1)
func teleport(p: Vector3) -> void:
	var r: Dictionary = W.nearest_road(p.x, p.z, 900, true)
	if r.has("e"): var rt := Vector3(-r.dir.z, 0, r.dir.x).normalized(); p = r.pos + rt * (2.0 if W.edges[r.e].t != 1 else 5.0); G.p.yaw = atan2(-r.dir.x, -r.dir.z)
	else: p.y = W.height_at(p.x, p.z)
	var tk := {}
	if truck.trailer: tk = {k = truck.trailer.rig.kind, l = truck.trailer.load_t}; truck.detach().queue_free()
	elif is_instance_valid(loose) and G.p.job.get("st", "") == "TRANSITO": tk = {k = loose.rig.kind, l = loose.load_t}
	if is_instance_valid(loose): loose.queue_free()
	loose = null; cruise = 0.0; W.origin = Vector3(snappedf(p.x, 256), 0, snappedf(p.z, 256)); stream.shift(); traffic.reset(); truck.freeze = true; truck.place(Vector3(p.x - W.origin.x, p.y + 0.4, p.z - W.origin.z), G.p.yaw); stream.focus = p; stream.ready_near = false; stream.tick = 0; ui.loading(true)
	while not stream.ready_near: await get_tree().process_frame
	truck.freeze = false; ui.loading(false)
	if tk.has("k"): spawn_trailer(tk.k, tk.l)
	_route()
func rescue() -> void:
	if walking: return
	G.p.money = maxf(0, G.p.money - 150); teleport(truck.abs_pos())
func goto_remote(id: int) -> void:
	if net.on.on: ui.clear(); net.on.onde(id)
	elif net.remotes.has(id): ui.clear(); teleport(net.remotes[id].global_position + W.origin - net.remotes[id].global_basis.z * -28)

func _crash(f: float) -> void:
	if f < 1.7: return
	shake = minf(1, f * 0.15); G.p.dmg = minf(1, G.p.dmg + f * 0.008); quest.hit(f); sfx.one("crash", linear_to_db(clampf(f * 0.14, 0.1, 1)), randf_range(0.8, 1.2)); Input.vibrate_handheld(int(minf(f * 40, 300)))
func cinema(on: bool) -> void: cine = on; cine_t = 0; truck.hand = on
func result(r: Dictionary) -> void: ui.result(r)

func _shift_origin() -> void:
	var a := cam.global_position
	if maxf(absf(a.x), absf(a.z)) < 3000: return
	var s := Vector3(snappedf(a.x, 256), 0, snappedf(a.z, 256)); W.origin += s; stream.shift(); RenderingServer.global_shader_parameter_set("world_off", W.origin)
	for n in get_tree().get_nodes_in_group("dyn"):
		n.global_position -= s
		if n is RigidBody3D: var t: Transform3D = n.global_transform; PhysicsServer3D.body_set_state(n.get_rid(), PhysicsServer3D.BODY_STATE_TRANSFORM, t)
		n.reset_physics_interpolation()
	cam.global_position -= s; cine_p -= s

func _physics_process(dt: float) -> void:
	if not truck or fs.is_(&"CARREGA"): return
	_shift_origin()
	if playing and not walking and not cine:
		var a = touch.steer_value() if not menu_open() and not bot else truck.steer_in
		truck.steer_in = lerpf(truck.steer_in, a, 0.35)
		if not bot: truck.throttle = (touch.gas if not menu_open() else 0.0) * float(G.p.fuel > 0) * (1.0 - 0.45 * G.p.dmg); truck.brake = touch.brk if not menu_open() or absf(truck.vf) > 4 else 0.2
		if cruise > 0:
			if touch.brk > 0.05 or truck.hand or truck.dir < 0 or absf(truck.vf) < 5.0: cruise = 0.0
			elif not bot and not menu_open(): truck.throttle = maxf(truck.throttle, clampf((cruise - truck.vf) * 0.6, 0, 1) * float(G.p.fuel > 0))
		# seta desliga sozinha depois da curva
		if absi(truck.rig.blink) == 1:
			if truck.steer * -truck.rig.blink > 0.10: turned = true
			elif turned and absf(truck.steer) < 0.025: turned = false; truck.rig.blink = 0
		else: turned = false
		if horn and truck.rig.cab:
			var cb: Cabin = truck.rig.cab
			if cb.reach_t > cb.reach_d: cb.reach("buzina", 0.7)
			elif cb.reach_k == "buzina": cb.reach_t = minf(cb.reach_t, 0.34)
		horn = touch.btn.horn.on or Input.is_physical_key_pressed(KEY_H)
	else: truck.throttle = 0; truck.brake = 0.6 if absf(truck.vf) > 0.3 else 0.0; horn = false
	if truck.throttle < 0.02 and absf(truck.vf) < 0.35: truck.brake = maxf(truck.brake, 0.5)   # segura em rampa
	truck.grip = lerpf(0.72, 1.0, G.p.tire)
	if walking and walker:
		var v := touch.stick + Vector2(float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A)), float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W))); v = v.limit_length(1); var d := Vector3(v.x, 0, v.y).rotated(Vector3.UP, orbit.x) * (4.4 if v.length() > 0.9 else 1.8 * v.length()); walker.velocity = Vector3(lerpf(walker.velocity.x, d.x, 0.2), walker.velocity.y - 9.8 * dt, lerpf(walker.velocity.z, d.z, 0.2)); walker.move_and_slide(); var sp := Vector2(walker.velocity.x, walker.velocity.z).length(); human.speed = sp
		if sp > 0.2: human.rotation.y = lerp_angle(human.rotation.y, atan2(-walker.velocity.x, -walker.velocity.z), 0.18)
	if playing:
		var sp := absf(truck.vf); G.p.fuel = maxf(0, G.p.fuel - dt * (0.000012 + sp * truck.throttle * 0.0000105 * (0.6 + truck.mass_total() / 26000.0))); G.p.km += sp * dt * 0.02; G.p.tire = maxf(0, G.p.tire - dt * (sp * 0.0000011 + truck.slip * 0.002)); G.p.energy = maxf(0, G.p.energy - dt / 1500.0 * float(sp > 1))
		if G.p.fuel <= 0 and truck.on and sp < 1: truck.on = false; G.say("Acabou o diesel! Use um galão ou chame o reboque nos Ajustes", 2)
		elif G.p.fuel > 0 and not truck.on and not walking and truck.key: truck.on = true

func _process(dt: float) -> void:
	fs.tick(dt)
	if not truck: return
	truck.rig.fuel = G.p.fuel
	if truck.rig.cab and Engine.get_process_frames() % 6 == 0:
		var ap = truck.abs_pos(); var hh := int(sky.time); truck.rig.cab.info = {hora = "%02d:%02d" % [hh, int((sky.time - hh) * 60)], km = "%d km" % int(G.p.km), ar = truck.air, diff = truck.diff, ebrake = truck.ebrake, cruise = cruise > 0, radio = (Sfx.TN[sfx.track].left(20) if sfx.radio.playing else "RÁDIO  %02d:%02d" % [hh, int((sky.time - hh) * 60)])}
	if playing: _nav(dt)
	if Engine.get_process_frames() % 12 == 0: _near_poi()
	if playing and Sky3D.rain > 0.15 and not truck.rig.wiper and not touch.get_meta("wp", false): truck.rig.wiper = true; touch.set_meta("wp", true)
	elif Sky3D.rain < 0.03 and touch.get_meta("wp", false): truck.rig.wiper = false; touch.set_meta("wp", false)
	saved += dt
	if saved > 45 and playing: saved = 0; _store(); G.save()
	if Engine.get_process_frames() % 120 == 0: truck.rig.set_dirt(clampf(0.12 + fmod(G.p.km, 900.0) / 1400.0 - Sky3D.wet * 0.2, 0.05, 0.7))
	_camera(dt); stream.focus = cam.global_position + W.origin if fs.st != &"CARREGA" else truck.abs_pos(); _autoscale(dt)

## fluidez automatica: baixa a resolucao, depois o nivel, por fim trava em 30 quadros estaveis. Subir e raro, para nao oscilar
var ruim := 0.0
var bom := 0.0
var teto := 1.0
var subiu := 1e9
var espera := 4.0
var at := 0.0
func recomeca() -> void: auto_s = 1.0; teto = 1.0; ruim = 0.0; bom = 0.0; espera = 4.0
func _autoscale(dt: float) -> void:
	if dt > 0.5 or fs.is_(&"CARREGA"): espera = maxf(espera, 2.0); return
	fps_a = lerpf(fps_a, 1.0 / maxf(dt, 0.001), 0.04); espera -= dt; at += dt; subiu += dt
	if not G.set_.auto or G.autotest != "" or at < 0.7: return
	at = 0.0
	if espera > 0.0 or not stream.ready_near: return
	var hz := DisplayServer.screen_get_refresh_rate(); var tg: float = minf(Engine.max_fps, hz if hz > 20 else 60.0); var o := auto_s; ajusta(fps_a, tg)
	if o != auto_s: var v := get_viewport(); v.scaling_3d_scale = maxf(0.36, G.q.scale * auto_s); v.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR if v.scaling_3d_scale < 0.99 and not sky.lite else Viewport.SCALING_3D_MODE_BILINEAR; espera = 1.2
func ajusta(f: float, tg: float) -> void:
	if f < tg * 0.86:
		bom = 0.0; ruim += 0.7
		if auto_s > 0.61:
			if subiu < 10.0: teto = maxf(0.6, auto_s - 0.1)
			auto_s = maxf(0.6, auto_s - (0.2 if f < tg * 0.6 else 0.1)); ruim = 0.0
		elif ruim > 3.0:
			ruim = 0.0; var r: int = G.ORDEM.find(G.auto_q()); espera = 5.0
			if G.set_.q == -1 and r > 0 and (f < 29.0 or r > 2 or tg <= 30): G.set_.nivel = G.ORDEM[r - 1]; G.save_cfg(); G.apply_quality(); teto = 1.0; auto_s = 0.8
			elif tg > 30.0: Engine.max_fps = 30; teto = 1.0
	elif f > tg * 0.96:
		ruim = 0.0; bom += 0.7
		if bom > 12.0 and auto_s < teto - 0.01: auto_s = minf(teto, auto_s + 0.1); bom = 0.0; subiu = 0.0
	else: bom = 0.0; ruim = 0.0

func _camera(dt: float) -> void:
	var dm: bool = truck.rig.cab.dome if truck.rig.cab else false; cab_l.visible = dm or cam_mode == 1; cab_l.light_energy = 1.5 if dm else 0.42; cab_l.light_color = Color(1, 0.86, 0.66) if dm else Color(0.9, 0.94, 1); var T: Transform3D = truck.get_global_transform_interpolated(); var sp := absf(truck.vf); var up := Vector3.UP; var lk := touch.look * 0.0042; touch.look = Vector2.ZERO
	if lk.length() > 0: look_t = 3.0
	cab_l.global_position = T * Vector3(truck.m.dome[0], truck.m.dome[2] - (0.05 if dm else 0.3), -truck.m.dome[1]) if truck.m.has("dome") else T.origin; cab_l.omni_range = 3.4
	look_t -= dt; shake = move_toward(shake, 0, dt * 1.6); dist = clampf(dist * (1 - touch.pinch * 0.002), 5, 40); touch.pinch = 0; var fov := 62.0; var pos: Vector3; var tgt: Vector3; var snap := false; var dofn := false
	if fs.is_(&"MENU") or not playing:
		var a := Time.get_ticks_msec() * 0.00006 + 0.9; var f = T.origin + Vector3(0, 1.7, 0); pos = f + (T.basis * Vector3(sin(a) * 9.5 - 1, 1.1 + sin(a * 2) * 0.6, -cos(a) * 9.5)); tgt = f - cam.global_basis.x * 2.4; fov = 46; dofn = true
	elif cine:
		cine_t += dt; var a := cine_t * 0.16 - 2.3; pos = T * Vector3(sin(a) * 14, 3.4 + cine_t * 0.35, 6 - cos(a) * 12); tgt = T * Vector3(0, 1.6, 5); fov = 48; dofn = true
	elif walking and walker:
		orbit += Vector2(-lk.x, lk.y); orbit.y = clampf(orbit.y, -0.3, 1.2); var h := walker.get_global_transform_interpolated().origin + Vector3(0, 1.55, 0); var o := Vector3(0, 0, 1).rotated(Vector3.RIGHT, -orbit.y).rotated(up, orbit.x); pos = _occl(h, h + o * 3.6); tgt = h
	else:
		match cam_mode:
			1, 2:
				orbit.x = clampf(orbit.x - lk.x, -2.3, 2.3); orbit.y = clampf(orbit.y + lk.y, -0.6, 0.9)
				if look_t < 0: orbit = orbit.lerp(Vector2(truck.steer * 0.55, 0.0), dt * 3)
				var e: Array = truck.m.eye; var bob := Vector3(0, sin(Time.get_ticks_msec() * 0.011) * 0.0025 * minf(sp, 8), 0); var sw: Vector3 = truck.rig.steer_n.position; var L := Vector3(e[0], sw.y + 0.50, sw.z + 0.5) + bob if cam_mode == 1 else Vector3(0, truck.m.roof * (0.93 if truck.m.kind == "cabover" else 0.62) + 0.25, -truck.m.front - 0.25); cam.global_transform = T * Transform3D(Basis(up, orbit.x) * Basis(Vector3.RIGHT, -orbit.y - (0.2 if cam_mode == 1 else 0.05)), L); cam.fov = lerpf(cam.fov, 68.0 if cam_mode == 1 else 64.0, 0.2); _fx(sp, false); _shk(); return
			3:
				cine_t -= dt
				if cine_t <= 0 or cine_p.distance_to(T.origin) > 95: cine_t = 9; var s := 1.0 if randf() > 0.5 else -1.0; cine_p = T * Vector3(s * randf_range(5, 11), 0, -randf_range(28, 55)); cine_p.y = maxf(W.height_at(cine_p.x + W.origin.x, cine_p.z + W.origin.z), T.origin.y - 1) + randf_range(0.7, 4.5); snap = true
				pos = cine_p; tgt = T * Vector3(0, 1.7, 1); fov = clampf(1000.0 / maxf(cine_p.distance_to(T.origin), 9), 22, 62); dofn = true; snap = true
			_:
				orbit.x -= lk.x; orbit.y = clampf(orbit.y + lk.y, -0.12, 1.35)
				if cam_mode == 0 and look_t < 0 and sp > 1.5: orbit.x = lerp_angle(orbit.x, 0, dt * 2.2); orbit.y = lerpf(orbit.y, 0.16, dt * 1.5)
				var yaw := atan2(T.basis.z.x, T.basis.z.z); set_meta("yw", lerp_angle(get_meta("yw", yaw), yaw, minf(1, dt * 3.4))); var o := Vector3(0, 0, 1).rotated(Vector3.RIGHT, -orbit.y).rotated(up, orbit.x + (get_meta("yw") if cam_mode == 0 else yaw)); var f = T * Vector3(0, 2.5, 1.0); pos = _occl(f, f + o * (dist + (6.0 if truck.trailer else 0.0) + sp * 0.06)); tgt = f + up * 0.9; fov = 60 + minf(sp * 0.42, 13)
	var g := cam.global_transform
	if walking or snap or cam_mode == 0 or cam_mode == 4 or cine: g.origin = pos
	else: g.origin = pos if g.origin.distance_to(pos) > 30 else g.origin.lerp(pos, minf(1, dt * 4))
	if g.origin.distance_to(tgt) > 0.1: g.basis = Basis.looking_at(tgt - g.origin, up)
	cam.global_transform = g; cam.fov = lerpf(cam.fov, fov, 1.0 if snap else minf(1, dt * 5)); _fx(sp, dofn); _shk()
func _shk() -> void: if shake > 0.01: cam.global_position += Vector3(randf() - 0.5, randf() - 0.5, randf() - 0.5) * shake * 0.35
func _fx(sp: float, dofn: bool) -> void:
	var q: Dictionary = G.q; sky.pmat.set_shader_parameter("blur", clampf((sp - 9) / 25, 0, 1) * (0.055 if q.mb == 1 else 0.022 if q.mb == 2 else 0.0) * float(playing and cam_mode != 3 and not fs.is_(&"MENU"))); sky.pmat.set_shader_parameter("ca", 0.0010 + 0.004 * shake); var tired := clampf((0.12 - G.p.energy) / 0.12, 0, 1) if playing else 0.0; sky.pmat.set_shader_parameter("fade", tired * pow(maxf(0, sin(Time.get_ticks_msec() * 0.0011)), 6) * 0.96)
	var d := cam.global_position.distance_to(truck.global_position); sky.attrs.dof_blur_far_enabled = q.dof == 2 or (q.dof == 1 and dofn); sky.attrs.dof_blur_far_distance = d + 9 if dofn else 420.0; sky.attrs.dof_blur_far_transition = d * 2.5 + 20 if dofn else 900.0; sky.attrs.dof_blur_amount = 0.075 if dofn else 0.045
func _occl(a: Vector3, b: Vector3) -> Vector3:
	var h := get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(a, b, 1)); var p := b
	if not h.is_empty(): p = h.position + h.normal * 0.3
	return p

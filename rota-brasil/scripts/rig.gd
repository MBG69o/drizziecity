class_name Rig extends Node3D
## Parte visual e animada de um caminhao ou reboque: rodas, suspensao, volante, portas, limpadores, luzes, fumaca, motorista
static var _meta := {}
static var _mesh := {}
const STATS := {jacare = {hp = 330, v = 98000, lv = 1}, muricoca = {hp = 240, v = 45000, lv = 1}, constelar = {hp = 360, v = 185000, lv = 2}, big379 = {hp = 600, v = 520000, lv = 5}, cascata = {hp = 505, v = 430000, lv = 4}, nordico = {hp = 540, v = 610000, lv = 6}, grifo = {hp = 660, v = 780000, lv = 7}, estrela = {hp = 480, v = 390000, lv = 3}}
const ORDER := ["muricoca", "jacare", "constelar", "estrela", "cascata", "big379", "nordico", "grifo"]
const WHEEL := 5.4      # voltas do volante por radiano de roda
var cab: Cabin
var kind := ""
var m := {}
var trailer := false
var wheels := []
var susp: PackedFloat32Array
var steer := 0.0
var spin := 0.0
var speed := 0.0
var rpm := 700.0
var throttle := 0.0
var braking := 0.0
var lights := 0          # 0 off 1 baixo 2 alto
var blink := 0           # -1 esq 1 dir 2 alerta
var wiper := false
var rev := false
var on := true
var door_t := [0.0, 0.0]
var doors: Array = []
var steer_n: Node3D
var wipers := []
var wph := 0.0
var bt := 0.0
var mt := {}
var spots := []
var beams := []
var body: MeshInstance3D
var driver: Person
var legs: Node3D
var legs_down := 0.0
var p_smoke: GPUParticles3D
var p_dust: GPUParticles3D
var p_spray: GPUParticles3D
var dirt_road := false
var cockpit := false
var tarp_open := 0.0
var fuel := 1.0
var gear := 1
var park := false
var simple := false
var shake := 0.0

static var _cena := {}
## modelos ficam na memoria desde a tela de carregamento: nada de ler o disco com o jogo andando
static func cena(k: String) -> PackedScene:
	if not _cena.has(k): _cena[k] = load("res://assets/models/%s.glb" % k); meta(k)
	return _cena[k]
const REBOQUES := ["t_bau", "t_graneleiro", "t_tanque", "t_container", "t_cacamba", "t_frigo"]
static func meta(k: String) -> Dictionary:
	if not _meta.has(k): _meta[k] = JSON.parse_string(FileAccess.get_file_as_string("res://assets/models/%s.json" % k))
	return _meta[k]

## aplica materiais e rodas numa cena estatica (vitrine)
static func dress(s: Node3D, k: String, color, own := {}) -> void:
	var mm := meta(k); var c: Color = color if color != null else (Color(mm.color[0], mm.color[1], mm.color[2]) if mm.has("color") else Color(0.6, 0.08, 0.05))
	var over := {paint = M.smat("paint", {color = c, macro = M.macro, drops = M.ocean.get_shader_parameter("nm")})}; over.merge(own, true)
	for n in s.find_children("*", "MeshInstance3D", true): M.veste(n, over); n.set_meta("over", over)
	var wr := s.get_node("WheelR"); var wf := s.get_node_or_null("WheelF"); var i := 0
	for ax in ([mm.axF] if mm.has("axF") else []) + mm.get("axR", mm.get("ax")):
		var front: bool = mm.has("axF") and i == 0
		for sd in [-1.0, 1.0]:
			var piv := Node3D.new(); piv.name = "W%d_%s" % [i, "L" if sd < 0 else "R"]; piv.position = Vector3(sd * (mm.trackF if front else mm.trackR), mm.r, -ax); var w: MeshInstance3D = (wf if front else wr).duplicate(); w.name = "m"; w.position = Vector3.ZERO; w.rotation = Vector3(0, PI if sd < 0 else 0.0, 0); var sp := Node3D.new(); sp.name = "s"; sp.add_child(w); piv.add_child(sp); s.add_child(piv)
		i += 1
	wr.free()
	if wf: wf.free()

func setup(k: String, color = null, simple_ := false) -> Rig:
	kind = k; m = meta(k); trailer = k.begins_with("t_"); simple = simple_
	mt = {tail = M.std(Color(0.55, 0.01, 0.01), 0.15, 0, 0.1), blink_l = M.std(Color(1, 0.36, 0), 0.2, 0, 0.01), blink_r = M.std(Color(1, 0.36, 0), 0.2, 0, 0.01), reverse = M.std(Color(0.85, 0.85, 0.85), 0.2, 0, 0.01), head = M.std(Color(1, 0.96, 0.86), 0.08, 0.1, 0.1), marker = M.std(Color(1, 0.45, 0.05), 0.3, 0, 0.1), glass = M.smat("glass"), cluster = M.smat("cluster", {art = load("res://assets/textures/cluster.png"), ico = load("res://assets/textures/cluster_i.png"), tint = Cabin.TINT.get(k, Color.WHITE)}), gps = M.screen_mat(), dash = M.leather(Cabin.DASH.get(k, Color(0.085, 0.085, 0.09)), 0.62, 9.0), dome = M.std(Color(0.9, 0.88, 0.8), 0.3, 0, 0.02), seat = M.leather(Cabin.SEAT.get(k, Color(0.12, 0.1, 0.09)), 0.55, 6.0)}
	var s: Node3D = cena(k).instantiate(); add_child(s); dress(s, k, color, mt); body = s.get_node("Body")
	for c in s.get_children():
		if String(c.name).begins_with("W") and c.name.contains("_"): wheels.append({n = c, s = c.get_node("s"), y = c.position.y, front = c.name.begins_with("W0") and not trailer}); susp.append(0.0)
	var bb := body.get_aabb(); M.sombra(self, bb.size.x, bb.size.z, bb.get_center().z)
	if trailer: legs = s.get_node("Legs"); return self
	doors = [s.get_node("DoorL"), s.get_node("DoorR")]; steer_n = s.get_node("Steer"); steer_n.set_meta("b", steer_n.basis); wipers = [s.get_node("Wiper0"), s.get_node("Wiper1")]
	for w in wipers: w.set_meta("b", w.basis)
	for n in ["Cab", "PedG", "PedB", "PedC", "Shift", "Swing"]: var q: MeshInstance3D = s.get_node(n); q.visibility_range_end = 16.0 if simple else 45.0; q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if n != "Cab" else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	for sd in [-1.0, 1.0]:
		var l := SpotLight3D.new(); l.position = Vector3(sd * m.headl[0], m.headl[2], -m.headl[1] - 0.25); l.rotation_degrees = Vector3(-5, 0, 0); l.spot_range = 75.0; l.spot_angle = 34.0; l.spot_attenuation = 0.55; l.light_color = Color(1, 0.93, 0.8); l.light_energy = 0.0; l.light_specular = 0.035; l.visible = false; l.shadow_enabled = false; l.light_volumetric_fog_energy = 0.012; l.light_bake_mode = Light3D.BAKE_DISABLED; add_child(l); spots.append(l)
		var c := CylinderMesh.new(); c.top_radius = 0.12; c.bottom_radius = 3.4; c.height = 13.0; c.cap_top = false; c.cap_bottom = false; c.radial_segments = 24; c.rings = 1; var b := MeshInstance3D.new(); b.mesh = c; b.material_override = M.smat("beam"); b.rotation_degrees = Vector3(87, 0, 0); b.position = Vector3(sd * m.headl[0], m.headl[2] - 0.3, -m.headl[1] - 6.6); b.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; b.visible = false; b.layers = 2; add_child(b); beams.append(b)
	if not simple:
		driver = Person.new(Color(0.16, 0.3, 0.52), Color(0.12, 0.13, 0.17)); driver.mode = "sit"; driver.position = Vector3(m.hip[0], m.hip[2] - 0.98, -m.hip[1] + 0.02); add_child(driver); cab = Cabin.new().setup(self, s); add_child(cab)
		p_smoke = _part(Vector3(m.stack[0], m.stack[2], -m.stack[1]), 28, 1.8, 0.22, Vector3(0, 1.6, 0.4), Color(0.25, 0.25, 0.26, 0.35), 3.2); add_child(p_smoke)
	if simple and G.q.leve: return self
	p_dust = _part(Vector3(0, 0.25, -m.axR[-1]), 46, 2.6, 0.9, Vector3(0, 0.9, 1.5), Color(0.55, 0.33, 0.2, 0.4), 3.6); p_dust.process_material.emission_box_extents = Vector3(1.2, 0.1, 0.8); add_child(p_dust)
	p_spray = _part(Vector3(0, 0.3, -m.axR[-1]), 40, 1.1, 0.7, Vector3(0, 1.2, 2.0), Color(0.75, 0.8, 0.85, 0.22), 2.6); p_spray.process_material.emission_box_extents = Vector3(1.2, 0.1, 0.6); add_child(p_spray)
	return self

func _part(pos: Vector3, n: int, life: float, sz: float, vel: Vector3, c: Color, grow: float) -> GPUParticles3D:
	var p := GPUParticles3D.new(); p.position = pos; p.amount = n; p.lifetime = life; p.local_coords = false; p.emitting = false; p.visibility_aabb = AABB(Vector3(-25, -5, -25), Vector3(50, 20, 60)); p.layers = 2; p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; p.fixed_fps = 30
	var mt_ := ParticleProcessMaterial.new(); mt_.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX; mt_.emission_box_extents = Vector3.ONE * 0.05; mt_.direction = vel.normalized(); mt_.initial_velocity_min = vel.length() * 0.6; mt_.initial_velocity_max = vel.length() * 1.3; mt_.spread = 25; mt_.gravity = Vector3(0.5, 0.35, 0.2); mt_.scale_min = sz * 0.7; mt_.scale_max = sz * 1.3; mt_.damping_min = 0.5; mt_.damping_max = 1.0; mt_.angle_min = -180; mt_.angle_max = 180; mt_.angular_velocity_min = -30; mt_.angular_velocity_max = 30; mt_.turbulence_enabled = true; mt_.turbulence_noise_strength = 0.8; mt_.turbulence_noise_scale = 3.0; mt_.color = c
	var cv := CurveTexture.new(); var cu := Curve.new(); cu.max_value = grow; cu.add_point(Vector2(0, 0.5)); cu.add_point(Vector2(1, grow)); cv.curve = cu; mt_.scale_curve = cv; var gr := GradientTexture1D.new(); var g := Gradient.new(); g.set_color(0, Color(1, 1, 1, 1)); g.set_color(1, Color(1, 1, 1, 0)); g.add_point(0.08, Color(1, 1, 1, 0.9)); gr.gradient = g; mt_.color_ramp = gr; p.process_material = mt_
	var q := QuadMesh.new(); var sm := StandardMaterial3D.new(); sm.albedo_texture = M.smoke; sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; sm.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES; sm.billboard_keep_scale = true; sm.vertex_color_use_as_albedo = true; sm.roughness = 1; sm.specular_mode = BaseMaterial3D.SPECULAR_DISABLED; sm.proximity_fade_enabled = true; sm.proximity_fade_distance = 0.6; sm.shading_mode = BaseMaterial3D.SHADING_MODE_PER_VERTEX; q.material = sm; p.draw_pass_1 = q; return p

func set_color(c: Color) -> void:
	for n in body.get_parent().find_children("*", "MeshInstance3D", true): if n.has_meta("over"): n.get_meta("over").paint.set_shader_parameter("color", c)
func set_dirt(v: float) -> void:
	body.get_meta("over").paint.set_shader_parameter("dirt", v)
func open_door(i: int, v: float) -> void: create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN_OUT).tween_method(func(x): door_t[i] = x, door_t[i], v, 0.7)

func _process(dt: float) -> void:
	spin = fmod(spin + speed / 0.52 * dt, TAU * 16)
	for i in wheels.size():
		var w = wheels[i]; w.s.position.y = lerpf(w.s.position.y, susp[i], minf(1, dt * 25)); w.s.rotation = Vector3(-spin, 0, 0)
		if w.front: w.n.rotation.y = steer
	bt = fmod(bt + dt, 0.8); var bl := 1.0 if bt < 0.4 and blink != 0 else 0.0; var L := lights > 0
	mt.tail.emission_energy_multiplier = lerpf(mt.tail.emission_energy_multiplier, 0.08 + (1.6 if L else 0.0) + 7.0 * float(braking > 0.05), minf(1, dt * 18)); mt.blink_l.emission_energy_multiplier = lerpf(mt.blink_l.emission_energy_multiplier, 0.02 + 8.0 * bl * float(blink == -1 or blink == 2), minf(1, dt * 22)); mt.blink_r.emission_energy_multiplier = lerpf(mt.blink_r.emission_energy_multiplier, 0.02 + 8.0 * bl * float(blink >= 1), minf(1, dt * 22)); mt.marker.emission_energy_multiplier = 3.0 if L else 0.08; mt.reverse.emission_energy_multiplier = 4.0 if rev else 0.02
	if trailer: legs.position.y = lerpf(legs.position.y, 0.0 if legs_down > 0.5 else 0.42, minf(1, dt * 1.6)); return
	mt.head.emission_energy_multiplier = lerpf(mt.head.emission_energy_multiplier, [0.05, 6.0, 14.0][lights], minf(1, dt * 12))
	for i in 2:
		doors[i].rotation.y = (-1.0 if i == 0 else 1.0) * door_t[i] * 1.15
		spots[i].visible = L; spots[i].light_energy = 26.0 if lights == 1 else 48.0; spots[i].spot_range = 60.0 if lights == 1 else 130.0; spots[i].rotation_degrees.x = -5.5 if lights == 1 else -2.0; beams[i].visible = L
	steer_n.basis = steer_n.get_meta("b") * Basis(Vector3.UP, steer * WHEEL)
	if wiper or wph > 0.02: wph += dt * 4.4; if wph > TAU: wph = 0.0
	var a := (0.5 - 0.5 * cos(wph)) * 1.55
	for w in wipers: w.basis = w.get_meta("b") * Basis(Vector3.BACK, a)
	mt.glass.set_shader_parameter("wiper", 1.0 if wiper else 0.0); mt.glass.set_shader_parameter("cockpit", 1.0 if cockpit else 0.0)
	# trepidacao do motor em marcha lenta
	if on and not simple: shake += dt * rpm * 0.1; body.position.y = sin(shake) * 0.0016 * (1.0 + throttle)
	if driver: driver.look = clampf(steer * -0.0 + (steer * 0.9), -0.6, 0.6); driver.visible = driver.get_meta("in", true); driver.hide_head = cockpit; driver.position.z = steer_n.position.z + 0.44 if cockpit else -m.hip[1] + 0.02
	if p_smoke: p_smoke.emitting = on and not cockpit; p_smoke.amount_ratio = clampf(0.2 + throttle * 0.8, 0, 1)
	var sp := absf(speed); if p_dust == null: return
	p_dust.emitting = dirt_road and sp > 4.0; p_dust.amount_ratio = clampf(sp / 22.0, 0.1, 1); p_spray.emitting = Sky3D.wet > 0.35 and sp > 9.0; p_spray.amount_ratio = clampf(sp / 25.0, 0.1, 1)

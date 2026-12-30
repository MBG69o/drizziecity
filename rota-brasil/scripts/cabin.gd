class_name Cabin extends Node3D
## Vida dentro da cabine: maos que seguram e trocam de pegada no volante, alavanca, pedais, pingente, instrumentos, radio e GPS
const RIM := 0.23
const TILT := 0.32
const TWIST := 0.5
const HOME := [2.80, 0.34]          # posicao natural das maos no aro (rad, anti-horario visto pelo motorista)
const SEAT := {jacare = Color(0.24, 0.10, 0.05), muricoca = Color(0.05, 0.09, 0.16), big379 = Color(0.22, 0.03, 0.03), cascata = Color(0.10, 0.11, 0.13), nordico = Color(0.12, 0.125, 0.13), grifo = Color(0.14, 0.03, 0.03), estrela = Color(0.20, 0.18, 0.15), constelar = Color(0.09, 0.10, 0.12)}
const DASH := {jacare = Color(0.13, 0.085, 0.055), muricoca = Color(0.075, 0.09, 0.115), big379 = Color(0.12, 0.04, 0.042), cascata = Color(0.09, 0.085, 0.08), nordico = Color(0.085, 0.09, 0.10), grifo = Color(0.05, 0.05, 0.055), estrela = Color(0.15, 0.135, 0.115), constelar = Color(0.07, 0.085, 0.10)}
const TINT := {jacare = Color(1.0, 0.86, 0.6), muricoca = Color(1.0, 0.9, 0.7), big379 = Color(0.75, 1.0, 0.8), cascata = Color(0.8, 0.92, 1.0), nordico = Color(0.75, 0.88, 1.0), grifo = Color(1.0, 0.8, 0.75), estrela = Color(0.9, 0.95, 1.0), constelar = Color(0.85, 0.92, 1.0)}
var rig: Rig
var hn: Array = []        # malhas das maos
var ang: Array = [HOME[0], HOME[1]]   # angulo da pegada em relacao ao volante
var mv: Array = [1.0, 1.0]            # 0..1 progresso da troca de pegada
var a0: Array = [0.0, 0.0]
var a1: Array = [0.0, 0.0]
var idle := 0.0
var phi := 0.0
var last_phi := 0.0
var last_gear := 1
var reach_t := 9.0        # tempo desde que a mao direita saiu do volante
var reach_d := 0.0
var reach_k := ""
var ped := {}
var shift: Node3D
var lever := Vector2.ZERO
var swing: Node3D
var sw := Vector2.ZERO
var swv := Vector2.ZERO
var pv := 0.0
var lb := {}
var lbt := 0.0
var dome := false
var info := {}            # textos e estados vindos do jogo: {hora, km, ar, radio, diff, ebrake, cruise}

func setup(r: Rig, s: Node3D) -> Cabin:
	rig = r; var m: Dictionary = r.m
	for k in ["PedG", "PedB", "PedC"]: ped[k] = s.get_node(k)
	shift = s.get_node("Shift"); swing = s.get_node("Swing"); shift.set_meta("b", shift.basis); swing.set_meta("b", swing.basis)
	var h: Node3D = preload("res://assets/models/hands.glb").instantiate()
	for k in ["HandL", "HandR"]:
		var n: MeshInstance3D = h.get_node(k); h.remove_child(n); n.owner = null; n.mesh = n.mesh.duplicate(); M.remat(n.mesh); n.extra_cull_margin = 0.3; n.visibility_range_end = 40.0; add_child(n); hn.append(n)
		if k == "HandR":   # o relogio fica so no pulso esquerdo
			for i in n.mesh.get_surface_count():
				var nm: String = n.mesh.surface_get_material(i).resource_name if n.mesh.surface_get_material(i) else ""
				if n.mesh.surface_get_material(i) in [M.mats.black, M.mats.chrome, M.mats.paint2]: n.mesh.surface_set_material(i, _none())
	h.free()
	var c: Array = m.clu; var up := Vector3(0, c[4] - c[2], -(c[3] - c[1])); var o := Vector3(c[0], c[2], -c[1]); var bs := Basis(Vector3.RIGHT, up.normalized(), Vector3.RIGHT.cross(up.normalized())); var hh := up.length()
	for q in [["v", 0.335, 92, 0.0005], ["g", 0.215, 52, 0.0004], ["h", 0.145, 40, 0.00034]]: lb[q[0]] = _label(o + up.normalized() * hh * q[1] + bs.z * 0.004, bs, q[2], q[3], Color(0.75, 0.95, 1))
	var rr: Array = m.radio_r; lb["r"] = _label(Vector3(m.radio[0], m.radio[2], -m.radio[1]), Basis(Vector3.UP, rr[1]) * Basis(Vector3.RIGHT, rr[0]), 40, 0.00036, Color(1, 0.72, 0.3)); lb.r.width = 440; lb.r.autowrap_mode = TextServer.AUTOWRAP_OFF
	return self
func _none() -> StandardMaterial3D: var q := StandardMaterial3D.new(); q.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR; q.albedo_color = Color(0, 0, 0, 0); return q
func _label(p: Vector3, b: Basis, sz: int, px: float, c: Color) -> Label3D:
	var l := Label3D.new(); l.font = M.f_b; l.font_size = sz; l.pixel_size = px; l.modulate = c; l.outline_size = 0; l.position = p; l.basis = b; l.shaded = false; l.visible = false; l.render_priority = 2; l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(l); return l

## a mao direita sai do volante e vai ate um ponto: "marcha", "painel" ou "buzina"
func reach(k: String, d := 0.75) -> void:
	if reach_t < reach_d and reach_k == k: return
	reach_k = k; reach_t = 0.0; reach_d = d

func _rim(i: int, w: float, lift: float) -> Transform3D:
	var B: Transform3D = Transform3D(rig.steer_n.get_meta("b"), rig.steer_n.position); var r := Vector3(cos(w), 0, -sin(w)); var t := Vector3(-sin(w), 0, -cos(w)); var n := Vector3.UP
	var X := -t; var Y := -n * cos(TILT) - r * sin(TILT); var Z := r * cos(TILT) - n * sin(TILT); var b := TWIST * (1.0 if i == 0 else -1.0); var X2 := X * cos(b) - Y * sin(b); Y = Y * cos(b) + X * sin(b)
	var bs := Basis(X2, Z, -Y); return B * Transform3D(bs, r * RIM + n * lift + r * lift * 0.5 - bs * Vector3(0, -0.031, -0.100))
func _spot() -> Transform3D:
	var kn := Vector3(rig.m.knob[0], rig.m.knob[2], -rig.m.knob[1]) + shift.basis * Vector3.ZERO + Vector3(lever.x * 0.05, 0, lever.y * 0.055)
	match reach_k:
		"marcha": var b := Basis(Vector3.RIGHT, -0.45) * Basis(Vector3.UP, 0.25); return Transform3D(b, kn - b * Vector3(0, -0.026, -0.082))
		"buzina": var B := Transform3D(rig.steer_n.get_meta("b"), rig.steer_n.position); var b := B.basis * Basis(Vector3.RIGHT, -1.05); return Transform3D(b, B * Vector3(0.0, 0.035, 0.01) - b * Vector3(0, -0.012, -0.07))
	var b := Basis(Vector3.UP, 0.3) * Basis(Vector3.RIGHT, 0.12); return Transform3D(b, Vector3(rig.m.radio[0] - 0.02, rig.m.radio[2] - 0.07, -rig.m.radio[1] + 0.012) - b * Vector3(0.03, -0.03, -0.168))

var junta := 0.0
func _process(dt: float) -> void:
	if G.q.leve and not rig.cockpit:
		junta += dt
		if junta < 0.066: return
		dt = junta; junta = 0.0
	dt = minf(dt, 0.1); phi = rig.steer * Rig.WHEEL; var rate := (phi - last_phi) / maxf(dt, 0.001); last_phi = phi; idle = idle + dt if absf(rate) < 0.25 else 0.0
	var drv: Person = rig.driver; var show_: bool = drv != null and drv.get_meta("in", true)
	# troca de marcha: a mao direita vai ate a alavanca
	if rig.gear != last_gear:
		if rig.kind in ["muricoca", "jacare", "big379", "cascata"] and rig.on and absf(phi) < 0.9 and absi(rig.gear - last_gear) < 4 and rig.cockpit: reach("marcha", 0.95)
		last_gear = rig.gear
	reach_t += dt; var away := smoothstep(0.0, 0.26, reach_t) * (1.0 - smoothstep(reach_d - 0.28, reach_d, reach_t)) if reach_t < reach_d else 0.0
	var tl := Vector2(float((maxi(rig.gear, 1) - 1) / 2 % 3) - 1.0, -1.0 if rig.gear % 2 == 1 else 1.0) if rig.gear > 0 else Vector2(-1.4, 1.0)
	if away > 0.9 or reach_k != "marcha" or reach_t > reach_d: lever = lever.move_toward(tl, dt * 9.0)
	shift.basis = Basis(Vector3.RIGHT, lever.y * 0.09) * Basis(Vector3.BACK, -lever.x * 0.07) * shift.get_meta("b")
	for i in 2:
		var w: float = ang[i] + phi; var d := w - float(HOME[i]); var grip := 1.0; var lift := 0.0
		if mv[i] < 1.0:
			mv[i] = minf(1.0, mv[i] + dt / 0.24); var k := smoothstep(0.0, 1.0, mv[i]); w = lerpf(a0[i], a1[i], k); ang[i] = w - phi; lift = sin(k * PI) * 0.045; grip = 1.0 - sin(k * PI) * 0.85
		else:
			var lim := 0.85
			if absf(d) > lim and mv[1 - i] >= 1.0 and (i == 0 or away <= 0.0): _go(i, w, float(HOME[i]) - signf(d) * (0.55 if idle < 0.15 else 0.0))
			elif idle > 0.7 and absf(d) > 0.3 and mv[1 - i] >= 1.0: _go(i, w, float(HOME[i]))
			if absf(d) > 1.45: w = float(HOME[i]) + signf(d) * 1.45; ang[i] = w - phi   # a palma desliza no aro
		var T := _rim(i, w, lift)
		if i == 1 and away > 0.0: T = T.interpolate_with(_spot(), away); T.origin += Vector3(0, 0.03, 0.03) * sin(away * PI); grip = lerpf(grip, 0.72 if reach_k == "marcha" else 0.12, away) - 0.3 * sin(away * PI)
		hn[i].transform = T; hn[i].visible = show_; hn[i].set("blend_shapes/grip", clampf(grip, 0, 1))
	if drv: drv.hands = [rig.global_transform * hn[0].transform.origin, rig.global_transform * hn[1].transform.origin]
	ped.PedG.rotation.x = lerpf(ped.PedG.rotation.x, -0.42 * rig.throttle, dt * 12); ped.PedB.rotation.x = lerpf(ped.PedB.rotation.x, -0.42 * rig.braking, dt * 12); ped.PedC.rotation.x = -0.45 * away if reach_k == "marcha" else 0.0
	# pendulo do pingente reage a freadas e curvas
	var ac := clampf((rig.speed - pv) / maxf(dt, 0.001), -9, 9); pv = rig.speed; var la := clampf(rig.speed * rig.speed * tan(rig.steer) / 4.5, -6, 6); var l := 0.15
	swv += (-sw * 9.8 / l * 0.35 - swv * 1.6 + Vector2(ac, la) / l * 0.28 + Vector2(randf() - 0.5, randf() - 0.5) * minf(absf(rig.speed), 20) * 0.35) * dt; sw = (sw + swv * dt).limit_length(0.9); swing.basis = Basis(Vector3.RIGHT, -sw.x) * Basis(Vector3.BACK, sw.y) * swing.get_meta("b")
	rig.mt.dome.emission_energy_multiplier = 3.2 if dome else 0.02
	_panel(dt)

func _go(i: int, w: float, to: float) -> void: mv[i] = 0.0; a0[i] = w; a1[i] = to

func _panel(dt: float) -> void:
	for k in lb: lb[k].visible = rig.cockpit and rig.on
	if not rig.cockpit: return
	var c: ShaderMaterial = rig.mt.cluster; var bl := rig.bt < 0.4; var on := rig.on
	c.set_shader_parameter("kmh", absf(rig.speed) * 3.6); c.set_shader_parameter("rpm", rig.rpm if on else 0.0); c.set_shader_parameter("fuel", rig.fuel); c.set_shader_parameter("air", info.get("ar", 0.8) * 0.85); c.set_shader_parameter("glow", 0.75 if on else 0.3)
	var k := 0
	for q in [[0, bl and rig.blink in [-1, 2]], [1, rig.lights == 2], [2, rig.park], [3, bl and rig.blink in [1, 2]], [4, info.get("diff", false)], [5, info.get("ebrake", false)], [6, info.get("cruise", false)], [7, rig.fuel < 0.15]]: if q[1]: k |= 1 << int(q[0])
	c.set_shader_parameter("mask", k); rig.mt.gps.albedo_color = Color.WHITE * (lerpf(1.0, 0.7, Sky3D.night) if on else 0.02)
	lbt -= dt
	if lbt > 0: return
	lbt = 0.15; lb.v.text = str(int(absf(rig.speed) * 3.6)); lb.g.text = "R" if rig.gear < 0 else ("P" if rig.park else "D%d" % rig.gear); lb.h.text = "%s  %s" % [info.get("hora", ""), info.get("km", "")]; lb.r.text = info.get("radio", "")

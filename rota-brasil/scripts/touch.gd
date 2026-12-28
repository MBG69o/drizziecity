class_name TouchCtl extends Control
## Controles multitoque. Na tela ficam so volante, pedais, marcha e o menu de tres tracos; o resto mora na gaveta
signal pressed(id: String)
var main: Node
var btn := {}       # id -> {r, hold, on}
var gl := {}        # id -> Glass
var fing := {}      # indice -> id
var wheel_a := 0.0
var wheel_f := -1
var wheel_last := 0.0
var gas := 0.0
var brk := 0.0
var look := Vector2.ZERO
var look_f := {}
var stick := Vector2.ZERO
var pinch := 0.0
var sig := 0
var open := false
var slide := 0.0
var rest := 0.0      # segundos sem toque: o HUD vai apagando
const Y := Color(1.0, 0.77, 0.08)
const W_ := Color(0.95, 0.95, 0.92)
const WR := 102.0
const TILES := ["dome", "lights", "haz", "wiper", "bl", "br", "cam", "engine", "hitch", "diff", "ebrake", "cruise", "phone", "radio", "walk", "pause"]
const NAMES := {dome = "Luz da cabine", lights = "Faróis", haz = "Emergência", wiper = "Limpador", bl = "Seta esq.", br = "Seta dir.", cam = "Câmera", engine = "Motor", hitch = "Desengatar", diff = "Travar difer.", ebrake = "Freio motor", cruise = "Piloto autom.", phone = "Fretes", radio = "Rádio", walk = "Descer", pause = "Ajustes"}
const DW := 384.0
const DH := 350.0
func _ready() -> void: set_anchors_and_offsets_preset(PRESET_FULL_RECT); mouse_filter = MOUSE_FILTER_IGNORE; resized.connect(layout); G.changed.connect(func(): for k in gl: gl[k].skin()); layout()
func layout() -> void:
	btn.clear(); var s := size
	for k in gl: gl[k].queue_free()
	gl.clear(); var add := func(id: String, x: float, y: float, w: float, h: float, hold := false): btn[id] = {r = Rect2(x, y, w, h), hold = hold, on = false}
	add.call("gas", s.x - 112, s.y - 226, 86, 202, true); add.call("brake", s.x - 214, s.y - 166, 86, 142, true)
	add.call("gR", s.x - 214, s.y - 284, 63, 46); add.call("gP", s.x - 151, s.y - 284, 62, 46); add.call("gD", s.x - 89, s.y - 284, 63, 46)
	add.call("menu", s.x - 78, 18, 60, 50); add.call("map", 18, 18, 196, 130); add.call("act", s.x * 0.5 - 120, s.y - 158, 240, 48)
	add.call("gup", s.x - 290, s.y - 166, 62, 66); add.call("gdn", s.x - 290, s.y - 90, 62, 66); add.call("horn", wc().x - 38, wc().y - 38, 76, 76, true)
	if G.set_.ctrl == 1: add.call("left", 24, s.y - 150, 118, 126, true); add.call("right", 156, s.y - 150, 118, 126, true); btn.horn.r = Rect2(24, s.y - 216, 64, 54)
	var x0 := s.x - 18 - DW; var y0 := 76.0
	for i in TILES.size(): add.call(TILES[i], x0 + 8 + (i % 4) * 92, y0 + 36 + (i / 4) * 77, 92, 77)
	gl["wheel"] = Glass.make(self, Rect2(wc() - Vector2.ONE * (WR + 14), Vector2.ONE * (WR + 14) * 2), WR + 14, WR - 13, 0.42); gl["hub"] = Glass.make(self, Rect2(wc() - Vector2.ONE * 34, Vector2.ONE * 68), 34, 0, 0.42); gl["stick"] = Glass.make(self, Rect2(wc() - Vector2.ONE * 88, Vector2.ONE * 176), 88, 0, 0.4)
	for k in ["gas", "brake", "left", "right"]: if btn.has(k): gl[k] = Glass.make(self, btn[k].r, 22, 0, 0.42)
	gl["gear"] = Glass.make(self, Rect2(btn.gR.r.position, Vector2(188, 46)), 23, 0, 0.42); gl["menu"] = Glass.make(self, btn.menu.r, 16, 0, 0.42)
	for k in ["gup", "gdn"]: gl[k] = Glass.make(self, btn[k].r, 18, 0, 0.42)
	gl["draw"] = Glass.make(self, Rect2(x0, y0, DW, DH), 20, 0, 0.62); sig = 0; queue_redraw()
func wc() -> Vector2: return Vector2(150, size.y - 146)
func visible_btn(id: String) -> bool:
	if id in TILES: return open
	if id == "act": return main.action != ""
	if id in ["menu", "map"]: return true
	if main.walking: return false
	if id in ["gup", "gdn"]: return G.set_.manual
	return true
func enabled(id: String) -> bool:
	if main.walking: return id in ["cam", "phone", "radio", "walk", "pause"]
	match id:
		"walk": return absf(main.truck.vf) < 0.6
		"hitch": return main.truck.trailer != null or main.can_hitch()
	return true
func state(id: String) -> bool:
	var t: Truck = main.truck
	match id:
		"dome": return t.rig.cab.dome if t.rig.cab else false
		"lights": return t.rig.lights > 0
		"haz": return t.rig.blink == 2
		"wiper": return t.rig.wiper
		"bl": return t.rig.blink == -1
		"br": return t.rig.blink == 1
		"engine": return t.on
		"diff": return t.diff
		"ebrake": return t.ebrake
		"cruise": return main.cruise > 0
		"radio": return main.sfx.radio.playing
	return false
func label(id: String) -> String:
	match id:
		"lights": return ["Faróis", "Farol baixo", "Farol alto"][main.truck.rig.lights]
		"hitch": return "Desengatar" if main.truck.trailer else "Engatar"
		"cruise": return "%d km/h" % int(main.cruise * 3.6) if main.cruise > 0 else "Piloto autom."
		"walk": return "Entrar" if main.walking else "Descer"
	return NAMES[id]
func hit(p: Vector2) -> String:
	if open:
		for id in TILES: if btn[id].r.has_point(p): return id
		if gl.draw.get_rect().has_point(p): return "-"
	for id in btn: if not id in TILES and btn[id].r.grow(6).has_point(p) and visible_btn(id): return id
	return ""
func _input(e: InputEvent) -> void:
	if not visible or main.menu_open(): _release_all(); return
	if e is InputEventScreenTouch:
		rest = 0.0
		if e.pressed:
			var id := hit(e.position)
			if id == "-": return
			if id != "":
				fing[e.index] = id; btn[id].on = true
				if id == "menu": open = not open; main.sfx.one("ui", -10)
				elif not btn[id].hold:
					var ok := not id in TILES or enabled(id)
					if not ok: main.sfx.one("tick", -10, 0.6)
					if ok or id in ["walk", "hitch"]: pressed.emit(id)
				Input.vibrate_handheld(18)
			elif (G.set_.ctrl == 0 or main.walking) and e.position.distance_to(wc()) < WR + 44 and wheel_f < 0: wheel_f = e.index; wheel_last = (e.position - wc()).angle(); stick = (e.position - wc()) / 80.0
			else: look_f[e.index] = e.position
		else:
			if fing.has(e.index): btn[fing[e.index]].on = false; fing.erase(e.index)
			if wheel_f == e.index: wheel_f = -1; stick = Vector2.ZERO
			look_f.erase(e.index)
	elif e is InputEventScreenDrag:
		rest = 0.0
		if e.index == wheel_f:
			var a: float = (e.position - wc()).angle(); wheel_a = clampf(wheel_a + wrapf(a - wheel_last, -PI, PI), -2.4, 2.4); wheel_last = a; stick = ((e.position - wc()) / 80.0).limit_length(1)
		elif look_f.has(e.index):
			if look_f.size() >= 2:
				var o := Vector2.ZERO
				for k in look_f: if k != e.index: o = look_f[k]
				pinch += e.position.distance_to(o) - look_f[e.index].distance_to(o)
			else: look += e.relative
			look_f[e.index] = e.position
	queue_redraw()
func _release_all() -> void:
	open = false
	if fing.is_empty() and wheel_f < 0 and look_f.is_empty(): return
	for f in fing: btn[fing[f]].on = false
	fing.clear(); look_f.clear(); wheel_f = -1; stick = Vector2.ZERO
func _process(dt: float) -> void:
	if wheel_f < 0: wheel_a = move_toward(wheel_a, 0, dt * (2.0 + absf(main.truck.vf) * 0.25)) if main.truck else 0.0
	gas = move_toward(gas, float(btn.gas.on or Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP)), dt * 3.5); brk = move_toward(brk, float(btn.brake.on or Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN)), dt * 4.0)
	if not visible: return
	rest = 0.0 if not fing.is_empty() or wheel_f >= 0 or open else rest + dt; slide = move_toward(slide, float(open), dt * 5.0); var ease_ := 1.0 - pow(1.0 - slide, 3)
	if G.autotest == "" or modulate.a > 0.02: modulate.a = lerpf(modulate.a, G.set_.hud * (1.0 if rest < 3.0 else 0.62), minf(1, dt * 4))
	var wk: bool = main.walking; var ck: bool = main.cam_mode == 1
	for k in ["wheel", "hub"]: gl[k].visible = not wk and G.set_.ctrl == 0; gl[k].modulate.a = 0.6 if ck else 1.0
	gl.stick.visible = wk
	for k in ["gas", "brake", "gear", "left", "right"]: if gl.has(k): gl[k].visible = not wk
	for k in ["gup", "gdn"]: gl[k].visible = visible_btn(k)
	gl.draw.visible = slide > 0.01; gl.draw.modulate.a = ease_; gl.draw.position.x = size.x - 18 - DW + (1 - ease_) * 60
	for k in ["gas", "brake"]: var v := gas if k == "gas" else brk; var r: Rect2 = btn[k].r; var o := v * 8.0; gl[k].fit(Rect2(r.position + Vector2(o * 0.4, o), r.size - Vector2(o * 0.8, o)))
	btn.act.r.position.y = size.y * 0.36 if ck and not wk else size.y - 158
	var t: Truck = main.truck
	if not t: return
	var st := 0
	if slide > 0.01: for i in TILES.size(): st |= (int(state(TILES[i])) | int(enabled(TILES[i])) << 1) << (i * 2)
	var h := hash([snappedf(wheel_a, 0.01), snappedf(gas, 0.05), snappedf(brk, 0.05), main.action, wk, stick, t.dir, t.hand, st, t.rig.blink != 0 and t.rig.bt > 0.4, slide, main.cruise, int(main.sky.time * 60) if open else 0, G.p.money if open else 0, t.trailer != null, t.rig.lights, G.set_.ctrl, G.set_.manual, ck])
	if h != sig: sig = h; queue_redraw()   # so redesenha quando algo muda
func steer_value() -> float:
	var k := float(Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_LEFT)) - float(Input.is_physical_key_pressed(KEY_D) or Input.is_physical_key_pressed(KEY_RIGHT))
	if k != 0: return k
	match int(G.set_.ctrl):
		1: return float(btn.left.on) - float(btn.right.on)
		2: var a := Input.get_accelerometer(); return clampf(-a.x / 4.6 * G.set_.sens, -1, 1)
	return clampf(-wheel_a / 1.7 * G.set_.sens, -1, 1)
func _unhandled_key_input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo:
		var m := {KEY_C: "cam", KEY_L: "lights", KEY_M: "map", KEY_P: "wiper", KEY_R: "gear", KEY_SPACE: "hand", KEY_TAB: "phone", KEY_ESCAPE: "pause", KEY_E: "act", KEY_F: "walk", KEY_Q: "bl", KEY_X: "br", KEY_I: "dome", KEY_T: "hitch", KEY_G: "diff", KEY_B: "ebrake", KEY_V: "cruise"}
		if e.physical_keycode == KEY_N: open = not open
		elif m.has(e.physical_keycode) and (m[e.physical_keycode] != "act" or main.action != ""): pressed.emit(m[e.physical_keycode])

func _draw() -> void:
	if not main or not main.truck: return
	var t: Truck = main.truck; var c := wc(); var ck: bool = main.cam_mode == 1; var dim := 0.55 if ck else 0.85
	if main.walking: draw_circle(c + stick * 52, 32, Color(1, 1, 1, 0.55), true, -1, true)
	elif G.set_.ctrl == 0:
		draw_set_transform(c, wheel_a); draw_arc(Vector2.ZERO, WR, -PI / 2 - 0.09, -PI / 2 + 0.09, 8, Color(Y, dim), 15, true)
		for a in [0.16, PI - 0.16, PI / 2]: draw_line(Vector2.from_angle(a) * 36, Vector2.from_angle(a) * (WR - 14), Color(1, 1, 1, 0.13), 11, true)
		draw_set_transform(Vector2.ZERO); _icon("horn", c, Color(Y if btn.horn.on else W_, dim), t, 0.8)
	else: _icon("horn", btn.horn.r.get_center(), Color(W_, 0.8), t)
	if not main.walking:
		for id in ["gas", "brake"]:
			var v := gas if id == "gas" else brk; var r: Rect2 = gl[id].get_rect(); var n := 4 if id == "gas" else 3
			for i in n: var y := r.position.y + r.size.y * (i + 1.0) / (n + 1.0); draw_line(Vector2(r.position.x + 24, y), Vector2(r.end.x - 24, y), Color(1, 1, 1, 0.16 + 0.5 * v), 4, true)
		var g := "gP" if t.hand else ("gD" if t.dir > 0 else "gR")
		for id in ["gR", "gP", "gD"]:
			var r: Rect2 = btn[id].r; var on: bool = id == g; if on: _pill(r.grow(-5), Color(1, 1, 1, 0.9))
			_tx(id[1], r.get_center(), 26, (Color(0.75, 0.1, 0.05) if id == "gP" else Color(0.05, 0.05, 0.05)) if on else Color(1, 1, 1, 0.6))
		for id in ["left", "right"]: if btn.has(id): var q: Vector2 = btn[id].r.get_center(); var s := -1.0 if id == "left" else 1.0; draw_colored_polygon([q + Vector2(22 * s, 0), q + Vector2(-14 * s, -25), q + Vector2(-14 * s, 25)], Color(1, 1, 1, 0.9 if btn[id].on else 0.6))
		if G.set_.manual: _tx("+", btn.gup.r.get_center(), 34, W_); _tx("−", btn.gdn.r.get_center(), 34, W_)
	if main.action != "": var r: Rect2 = btn.act.r; _pill(r, Color(Y, 0.94)); _tx(main.action, r.get_center(), 24, Color(0.05, 0.05, 0.05))
	var mc: Vector2 = btn.menu.r.get_center(); var o := slide
	for i in 3:
		var y := (i - 1) * 9.0 * (1.0 - o); var d := Vector2(12, 0).rotated((i - 1) * PI / 4 * o)
		if i != 1 or o < 0.99: draw_line(mc + Vector2(0, y) - d, mc + Vector2(0, y) + d, Color(W_, 1 - o) if i == 1 else W_, 3.2, true)
	if not open and (t.rig.blink != 0) and t.rig.bt < 0.4: draw_circle(mc + Vector2(22, -17), 5, Color(0.3, 1, 0.4))
	if slide > 0.01:
		var e := 1.0 - pow(1.0 - slide, 3); draw_set_transform(Vector2((1 - e) * 60, 0)); var p0: Vector2 = Vector2(size.x - 18 - DW, 76); var hh := int(main.sky.time); draw_string(M.f_b, p0 + Vector2(22, 29), G.brl(G.p.money), HORIZONTAL_ALIGNMENT_LEFT, -1, 21, Color(Y, e)); draw_string(M.f_ui, p0 + Vector2(DW - 222, 29), "Nível %d  ·  %02d:%02d" % [G.p.level, hh, int((main.sky.time - hh) * 60)], HORIZONTAL_ALIGNMENT_RIGHT, 200, 19, Color(1, 1, 1, 0.7 * e))
		for id in TILES:
			var r: Rect2 = btn[id].r; var q := r.get_center() + Vector2(0, -12); var on := state(id); var a := e * (1.0 if enabled(id) else 0.3); var bk: bool = on and id in ["bl", "br", "haz"] and t.rig.bt > 0.4
			draw_circle(q, 24, Color(Y, a) if on and not bk else Color(1, 1, 1, (0.26 if btn[id].on else 0.10) * a), true, -1, true); _icon(id, q, Color(0.06, 0.06, 0.06, a) if on and not bk else Color(W_, a), t, 0.86); _tx(label(id), q + Vector2(0, 36), 16, Color(1, 1, 1, 0.8 * a), M.f_ui)
		draw_set_transform(Vector2.ZERO)
func _pill(r: Rect2, c: Color) -> void: var s := StyleBoxFlat.new(); s.bg_color = c; s.set_corner_radius_all(int(r.size.y / 2)); s.anti_aliasing_size = 1.2; draw_style_box(s, r)
func _tx(s: String, c: Vector2, sz: int, col: Color, f: Font = null) -> void:
	if f == null: f = M.f_b
	var w := f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz); draw_string(f, c + Vector2(-w.x / 2, sz * 0.35), s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz, col)
func _icon(id: String, at: Vector2, k: Color, t: Truck, z := 1.0) -> void:
	var L := func(a: Vector2, b: Vector2, w := 2.8): draw_line(at + a * z, at + b * z, k, w * z, true)
	var A := func(p: Vector2, r: float, a0: float, a1: float, w := 2.8): draw_arc(at + p * z, r * z, a0, a1, 24, k, w * z, true)
	var P := func(pts: Array): draw_colored_polygon(PackedVector2Array(pts.map(func(p): return at + p * z)), k)
	var B := func(p: Vector2, s: Vector2, fill := false): draw_rect(Rect2(at + p * z, s * z), k, fill, -1.0 if fill else 2.6 * z)
	match id:
		"dome": A.call(Vector2(0, -6), 11, 0, PI); L.call(Vector2(-15, -6), Vector2(15, -6), 3.2); for a in [0.45, 1.05, PI / 2, PI - 1.05, PI - 0.45]: L.call(Vector2(0, -6) + Vector2.from_angle(a) * 16, Vector2(0, -6) + Vector2.from_angle(a) * 22, 2.4)
		"lights":
			A.call(Vector2(4, 0), 12, -PI / 2, PI / 2, 3.0); L.call(Vector2(4, -13), Vector2(4, 13), 3.0)
			for y in [-8, 0, 8]: L.call(Vector2(-2, y), Vector2(-17, y + (5 if t.rig.lights < 2 else 0)), 2.6)
		"haz": for r in [19.0, 9.0]: draw_polyline([at + Vector2(0, -r) * z, at + Vector2(r, r * 0.72) * z, at + Vector2(-r, r * 0.72) * z, at + Vector2(0, -r) * z], k, 2.8 * z, true)
		"wiper": A.call(Vector2(0, 14), 26, -PI * 0.82, -PI * 0.18, 2.6); L.call(Vector2(0, 14), Vector2(13, -8), 3.4); draw_circle(at + Vector2(0, 14) * z, 3.5 * z, k)
		"bl", "br": var s := -1.0 if id == "bl" else 1.0; P.call([Vector2(19 * s, 0), Vector2(1 * s, -16), Vector2(1 * s, -7), Vector2(-16 * s, -7), Vector2(-16 * s, 7), Vector2(1 * s, 7), Vector2(1 * s, 16)])
		"cam": B.call(Vector2(-16, -9), Vector2(23, 19)); P.call([Vector2(9, 0), Vector2(18, -8), Vector2(18, 9)])
		"engine": A.call(Vector2.ZERO, 14, -PI / 2 + 0.6, PI * 1.5 - 0.6, 3.2); L.call(Vector2(0, -18), Vector2(0, -3), 3.4)
		"hitch":
			A.call(Vector2(-9, 0), 7.5, 0.7, TAU - 0.7, 3.0); A.call(Vector2(9, 0), 7.5, PI + 0.7, PI * 3 - 0.7, 3.0)
			if t.trailer: L.call(Vector2(-5, 0), Vector2(5, 0), 3.0)
			else: L.call(Vector2(-3, -12), Vector2(-1, -17), 2.4); L.call(Vector2(3, -12), Vector2(1, -17), 2.4)
		"diff":
			for x in [-16.0, 16.0]: for y in [-10.0, 10.0]: L.call(Vector2(x, y - 6), Vector2(x, y + 6), 6.0)
			for y in [-10.0, 10.0]: L.call(Vector2(-16, y), Vector2(16, y), 2.4)
			L.call(Vector2(0, -10), Vector2(0, 10), 2.4); L.call(Vector2(-6, -5), Vector2(6, 5), 2.8); L.call(Vector2(6, -5), Vector2(-6, 5), 2.8)
		"ebrake": A.call(Vector2.ZERO, 11, 0, TAU, 2.8); L.call(Vector2(0, -6), Vector2(0, 2), 3.2); draw_circle(at + Vector2(0, 6) * z, 2 * z, k); A.call(Vector2.ZERO, 18, -0.75, 0.75); A.call(Vector2.ZERO, 18, PI - 0.75, PI + 0.75)
		"cruise": A.call(Vector2(0, 4), 16, PI * 0.88, PI * 2.12, 3.0); L.call(Vector2(0, 4), Vector2(8, -6), 3.0); P.call([Vector2(-20, -15), Vector2(-8, -13), Vector2(-15, -4)])
		"phone": B.call(Vector2(-15, -9), Vector2(20, 17)); P.call([Vector2(6, -4), Vector2(12, -4), Vector2(17, 2), Vector2(17, 8), Vector2(6, 8)]); for x in [-9.0, 11.0]: draw_circle(at + Vector2(x, 10) * z, 4.4 * z, k)
		"radio": B.call(Vector2(-17, -7), Vector2(34, 20)); A.call(Vector2(-8, 3), 4.6, 0, TAU, 2.4); L.call(Vector2(1, 0), Vector2(12, 0), 2.2); L.call(Vector2(1, 6), Vector2(12, 6), 2.2); L.call(Vector2(-13, -7), Vector2(8, -17), 2.4)
		"walk": draw_circle(at + Vector2(1, -14) * z, 4.4 * z, k); L.call(Vector2(0, -8), Vector2(-1, 3), 5.0); L.call(Vector2(-1, 3), Vector2(6, 16), 3.4); L.call(Vector2(-1, 3), Vector2(-7, 16), 3.4); L.call(Vector2(0, -6), Vector2(9, 0), 2.8); L.call(Vector2(0, -6), Vector2(-9, -1), 2.8)
		"pause": A.call(Vector2.ZERO, 8, 0, TAU, 3.4); for i in 8: L.call(Vector2.from_angle(i * PI / 4) * 10, Vector2.from_angle(i * PI / 4) * 16, 4.6)
		"horn": P.call([Vector2(-14, -5), Vector2(-4, -5), Vector2(8, -13), Vector2(8, 13), Vector2(-4, 5), Vector2(-14, 5)]); A.call(Vector2(8, 0), 9, -0.8, 0.8, 2.6)

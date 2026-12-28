class_name TouchCtl extends Control
## Controles multitoque desenhados em vetor: volante, pedais e botoes
signal pressed(id: String)
var main: Node
var btn := {}       # id -> {r:Rect2, hold, on}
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
const Y := Color(1.0, 0.77, 0.08)
const INK := Color(0.04, 0.05, 0.055, 0.62)
const W_ := Color(0.95, 0.95, 0.92)
func _ready() -> void: set_anchors_and_offsets_preset(PRESET_FULL_RECT); mouse_filter = MOUSE_FILTER_IGNORE; resized.connect(layout); layout()
func layout() -> void:
	btn.clear(); var s := size; var k := 74.0; var g := 10.0
	var add := func(id: String, x: float, y: float, w: float, h: float, hold := false): btn[id] = {r = Rect2(x, y, w, h), hold = hold, on = false}
	add.call("gas", s.x - 118, s.y - 248, 96, 226, true); add.call("brake", s.x - 250, s.y - 178, 116, 156, true)
	add.call("gear", s.x - 250, s.y - 268, 116, 76); add.call("hand", s.x - 346, s.y - 98, 80, 76); add.call("horn", s.x - 346, s.y - 186, 80, 76, true)
	var i := 0
	for id in ["pause", "phone", "map", "cam", "lights", "wiper"]: add.call(id, s.x - 22 - (i + 1) * k - i * g, 18, k, 60); i += 1
	add.call("bl", 306, s.y - 90, 62, 68); add.call("haz", 374, s.y - 90, 62, 68); add.call("br", 442, s.y - 90, 62, 68)
	if G.set_.ctrl == 1: add.call("left", 24, s.y - 170, 130, 148, true); add.call("right", 168, s.y - 170, 130, 148, true)
	add.call("act", s.x * 0.5 - 150, s.y - 190, 300, 62); add.call("walk", 306, s.y - 168, 130, 68); add.call("gup", s.x - 346, s.y - 268, 80, 34); add.call("gdn", s.x - 346, s.y - 230, 80, 34); queue_redraw()
func wc() -> Vector2: return Vector2(168, size.y - 166)
func visible_btn(id: String) -> bool:
	if id == "act": return main.action != ""
	if main.walking: return id in ["pause", "phone", "map", "walk", "cam"]
	if id == "walk": return absf(main.truck.vf) < 0.6
	if id in ["gup", "gdn"]: return G.set_.manual
	return true
func hit(p: Vector2) -> String:
	for id in btn: if btn[id].r.grow(5).has_point(p) and visible_btn(id): return id
	return ""
func _input(e: InputEvent) -> void:
	if not visible or main.menu_open(): _release_all(); return
	if e is InputEventScreenTouch:
		if e.pressed:
			var id := hit(e.position)
			if id != "":
				fing[e.index] = id; btn[id].on = true
				if not btn[id].hold: pressed.emit(id); Input.vibrate_handheld(18)
			elif (G.set_.ctrl == 0 or main.walking) and e.position.distance_to(wc()) < 165 and wheel_f < 0: wheel_f = e.index; wheel_last = (e.position - wc()).angle(); stick = (e.position - wc()) / 90.0
			else: look_f[e.index] = e.position
		else:
			if fing.has(e.index): btn[fing[e.index]].on = false; fing.erase(e.index)
			if wheel_f == e.index: wheel_f = -1; stick = Vector2.ZERO
			look_f.erase(e.index)
	elif e is InputEventScreenDrag:
		if e.index == wheel_f:
			var a: float = (e.position - wc()).angle(); wheel_a = clampf(wheel_a + wrapf(a - wheel_last, -PI, PI), -2.4, 2.4); wheel_last = a; stick = ((e.position - wc()) / 90.0).limit_length(1)
		elif look_f.has(e.index):
			if look_f.size() >= 2:
				var o := Vector2.ZERO
				for k in look_f: if k != e.index: o = look_f[k]
				pinch += e.position.distance_to(o) - look_f[e.index].distance_to(o)
			else: look += e.relative
			look_f[e.index] = e.position
	queue_redraw()
func _release_all() -> void:
	if fing.is_empty() and wheel_f < 0 and look_f.is_empty(): return
	for f in fing: btn[fing[f]].on = false
	fing.clear(); look_f.clear(); wheel_f = -1; stick = Vector2.ZERO
func _process(dt: float) -> void:
	if wheel_f < 0: wheel_a = move_toward(wheel_a, 0, dt * (2.0 + absf(main.truck.vf) * 0.25)) if main.truck else 0.0
	gas = move_toward(gas, float(btn.gas.on or Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP)), dt * 3.5); brk = move_toward(brk, float(btn.brake.on or Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN)), dt * 4.0)
	if not visible: return
	var t: Truck = main.truck; var h := hash([snappedf(wheel_a, 0.01), snappedf(gas, 0.05), snappedf(brk, 0.05), main.action, main.walking, stick, t.dir, t.hand, t.rig.lights, t.rig.wiper, t.rig.blink, t.rig.blink != 0 and t.rig.bt > 0.4, absf(t.vf) < 0.6, G.set_.ctrl, G.set_.manual]) if t else 0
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
		var m := {KEY_C: "cam", KEY_L: "lights", KEY_M: "map", KEY_P: "wiper", KEY_R: "gear", KEY_SPACE: "hand", KEY_TAB: "phone", KEY_ESCAPE: "pause", KEY_E: "act", KEY_F: "walk", KEY_Q: "bl", KEY_X: "br"}
		if m.has(e.physical_keycode) and visible_btn(m[e.physical_keycode]): pressed.emit(m[e.physical_keycode])

func plate(r: Rect2, c: Color, bd := Color(1, 1, 1, 0.16), rad := 14.0) -> void: var s := StyleBoxFlat.new(); s.bg_color = c; s.set_corner_radius_all(int(rad)); s.border_color = bd; s.set_border_width_all(2); s.anti_aliasing_size = 1.2; draw_style_box(s, r)
func _draw() -> void:
	if not main or not main.truck: return
	var t: Truck = main.truck
	if main.walking:
		var c := wc(); draw_circle(c, 92, INK); draw_arc(c, 92, 0, TAU, 48, Color(1, 1, 1, 0.25), 2, true); draw_circle(c + stick * 60, 36, Color(1, 1, 1, 0.65))
	elif G.set_.ctrl == 0:
		var c := wc(); draw_set_transform(c, wheel_a); draw_arc(Vector2.ZERO, 120, 0, TAU, 72, Color(0.02, 0.02, 0.02, 0.55), 34, true); draw_arc(Vector2.ZERO, 120, 0, TAU, 72, Color(0.16, 0.17, 0.18, 0.9), 24, true); draw_arc(Vector2.ZERO, 130, 0, TAU, 72, Color(1, 1, 1, 0.13), 2, true); draw_arc(Vector2.ZERO, 120, -PI / 2 - 0.12, -PI / 2 + 0.12, 8, Y, 24)
		for a in [0.12, PI - 0.12, PI / 2]: draw_line(Vector2.from_angle(a) * 34, Vector2.from_angle(a) * 110, Color(0.2, 0.21, 0.22, 0.92), 20, true)
		draw_circle(Vector2.ZERO, 40, Color(0.1, 0.105, 0.11, 0.95)); draw_string(M.f_b, Vector2(-15, 10), "RB", HORIZONTAL_ALIGNMENT_LEFT, -1, 28, Color(1, 1, 1, 0.5)); draw_set_transform(Vector2.ZERO)
	for id in btn:
		if not visible_btn(id): continue
		var b = btn[id]; var r: Rect2 = b.r; var c := r.get_center(); var on: bool = b.on
		match id:
			"gas", "brake":
				var v := gas if id == "gas" else brk; var o := v * 9.0; var q := Rect2(r.position + Vector2(o * 0.4, o), r.size - Vector2(o * 0.8, o)); plate(q, Color(0.13, 0.14, 0.15, 0.82), Color(1, 1, 1, 0.22), 18); var n := 6 if id == "gas" else 4
				for i in n: var y := q.position.y + q.size.y * (i + 0.8) / (n + 0.6); draw_line(Vector2(q.position.x + 18, y), Vector2(q.end.x - 18, y), Color(0.42, 0.44, 0.46, 0.75), 8, true)
				draw_rect(Rect2(q.position.x + 12, q.end.y - 8, (q.size.x - 24) * v, 3), Y if id == "gas" else Color(1, 0.25, 0.15))
			"left", "right": plate(r, INK if not on else Color(1, 1, 1, 0.35), Color(1, 1, 1, 0.2), 22); var s := -1.0 if id == "left" else 1.0; draw_colored_polygon([c + Vector2(26 * s, 0), c + Vector2(-18 * s, -30), c + Vector2(-18 * s, 30)], W_)
			"act": plate(r, Y, Color(0, 0, 0, 0.35), 12); _tx(main.action, c, 28, Color(0.05, 0.05, 0.05))
			"gear": plate(r, INK); var x := r.position.x + r.size.x * 0.28; _tx("D", Vector2(x, c.y), 34, Y if t.dir > 0 else Color(1, 1, 1, 0.35)); _tx("R", Vector2(x + r.size.x * 0.44, c.y), 34, Color(1, 0.35, 0.2) if t.dir < 0 else Color(1, 1, 1, 0.35))
			"gup", "gdn": plate(r, INK if not on else Color(1, 1, 1, 0.3), Color(1, 1, 1, 0.2), 8); _tx("+" if id == "gup" else "−", c, 28, W_)
			"walk": plate(r, INK); _tx("ENTRAR" if main.walking else "DESCER", c, 24, W_)
			_:
				var act := false
				match id:
					"lights": act = t.rig.lights > 0
					"wiper": act = t.rig.wiper
					"hand": act = t.hand
					"bl": act = t.rig.blink == -1
					"br": act = t.rig.blink == 1
					"haz": act = t.rig.blink == 2
					"horn": act = on
				var blk: bool = id in ["bl", "br", "haz"] and act and t.rig.bt > 0.4; plate(r, Color(1, 1, 1, 0.3) if on else INK, Y if act and not blk else Color(1, 1, 1, 0.16)); _icon(id, c, (Y if id != "hand" else Color(1, 0.3, 0.2)) if act and not blk else W_, t)
func _tx(s: String, c: Vector2, sz: int, col: Color, f: Font = null) -> void:
	if f == null: f = M.f_b
	var w := f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz); draw_string(f, c + Vector2(-w.x / 2, sz * 0.35), s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz, col)
func _icon(id: String, c: Vector2, k: Color, t: Truck) -> void:
	match id:
		"pause": for x in [-7, 7]: draw_line(c + Vector2(x, -12), c + Vector2(x, 12), k, 6)
		"phone": draw_rect(Rect2(c - Vector2(10, 17), Vector2(20, 34)), k, false, 3); draw_line(c + Vector2(-4, 12), c + Vector2(4, 12), k, 2); draw_line(c + Vector2(-5, -8), c + Vector2(5, -8), k, 2); draw_line(c + Vector2(-5, -2), c + Vector2(5, -2), k, 2)
		"map": draw_polyline([c + Vector2(-17, -10), c + Vector2(-6, -14), c + Vector2(6, -10), c + Vector2(17, -14), c + Vector2(17, 11), c + Vector2(6, 15), c + Vector2(-6, 11), c + Vector2(-17, 15), c + Vector2(-17, -10)], k, 2.6, true); draw_line(c + Vector2(-6, -14), c + Vector2(-6, 11), k, 2); draw_line(c + Vector2(6, -10), c + Vector2(6, 15), k, 2)
		"cam": draw_rect(Rect2(c + Vector2(-16, -9), Vector2(23, 19)), k, false, 3); draw_colored_polygon([c + Vector2(9, 0), c + Vector2(18, -8), c + Vector2(18, 9)], k)
		"lights":
			draw_arc(c + Vector2(4, 0), 12, -PI / 2, PI / 2, 14, k, 3, true); draw_line(c + Vector2(4, -13), c + Vector2(4, 13), k, 3)
			for y in [-8, 0, 8]: draw_line(c + Vector2(-2, y), c + Vector2(-17, y + (4 if t.rig.lights < 2 else 0)), k, 2.6, true)
		"wiper": draw_arc(c + Vector2(0, 14), 26, -PI * 0.82, -PI * 0.18, 18, k, 2.6, true); draw_line(c + Vector2(0, 14), c + Vector2(13, -8), k, 3.4, true); draw_circle(c + Vector2(0, 14), 3.5, k)
		"horn": draw_colored_polygon([c + Vector2(-14, -5), c + Vector2(-4, -5), c + Vector2(10, -14), c + Vector2(10, 14), c + Vector2(-4, 5), c + Vector2(-14, 5)], k); draw_arc(c + Vector2(10, 0), 10, -0.8, 0.8, 8, k, 2.6, true)
		"hand": draw_arc(c, 14, 0, TAU, 30, k, 3, true); _tx("P", c, 22, k); draw_arc(c, 21, -0.7, 0.7, 10, k, 3, true); draw_arc(c, 21, PI - 0.7, PI + 0.7, 10, k, 3, true)
		"bl", "br": var s := -1.0 if id == "bl" else 1.0; draw_colored_polygon([c + Vector2(19 * s, 0), c + Vector2(1 * s, -16), c + Vector2(1 * s, -7), c + Vector2(-16 * s, -7), c + Vector2(-16 * s, 7), c + Vector2(1 * s, 7), c + Vector2(1 * s, 16)], k)
		"haz": for r in [19.0, 10.0]: draw_polyline([c + Vector2(0, -r), c + Vector2(r, r * 0.72), c + Vector2(-r, r * 0.72), c + Vector2(0, -r)], k, 3, true)

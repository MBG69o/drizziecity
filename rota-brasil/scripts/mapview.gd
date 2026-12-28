class_name MapView extends Control
## Mapa do Brasil inteiro: arrastar, zoom, tocar numa cidade para tracar rota
signal picked(city: Dictionary)
var main: Node
var c := Vector2.ZERO
var z := 0.0033
var tex: Texture2D
var sel := {}
var lines := {}
var t := {}
func _ready() -> void:
	clip_contents = true; tex = load("res://assets/textures/mapa_brasil.png"); mouse_filter = MOUSE_FILTER_STOP
	for e in W.edges:
		if e.a < 0: continue
		var L := PackedVector2Array(); var i := 0
		while i < e.n - 1: var n := mini(i + 14, e.n - 1); var a: Vector3 = W.ppos(e, i); var b: Vector3 = W.ppos(e, n); L.append(Vector2(a.x, a.z)); L.append(Vector2(b.x, b.z)); i = n
		if not lines.has(e.t): lines[e.t] = PackedVector2Array()
		lines[e.t].append_array(L)
func focus_player() -> void: var p: Vector3 = main.truck.abs_pos(); c = Vector2(p.x, p.z); z = 0.012; queue_redraw()
func S(p: Vector2) -> Vector2: return (p - c) * z + size / 2
func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and e.button_index in [4, 5]: _zoom(1.2 if e.button_index == 4 else 0.83, e.position)
	elif e is InputEventMouseButton and e.button_index == 1:
		if e.pressed: t["m"] = e.position; t["mv"] = 0.0
		elif t.get("mv", 99.0) < 10 and t.has("m"): _pick(e.position)
	elif e is InputEventMouseMotion and e.button_mask & 1 and t.get("n", 0) < 2: c -= e.relative / z; t["mv"] = t.get("mv", 0.0) + e.relative.length(); queue_redraw()
func _input(e: InputEvent) -> void:
	if not is_visible_in_tree(): return
	if e is InputEventScreenTouch:
		if e.pressed: t[e.index] = e.position
		else: t.erase(e.index)
	elif e is InputEventScreenDrag and t.has(e.index):
		for k in t:
			if k is int and k != e.index: _zoom(e.position.distance_to(t[k]) / maxf(1, t[e.index].distance_to(t[k])), get_global_transform().affine_inverse() * ((e.position + t[k]) / 2)); t["mv"] = 99.0
		t[e.index] = e.position
	var n := 0
	for k in t:
		if k is int: n += 1
	t["n"] = n
func _zoom(f: float, at: Vector2) -> void: var w := (at - size / 2) / z + c; z = clampf(z * f, 0.0025, 0.12); c = w - (at - size / 2) / z; queue_redraw()
func _pick(p: Vector2) -> void:
	var bd := 40.0
	for q in W.cities: var d := S(Vector2(q.x, q.z)).distance_to(p); if d < bd and (q.cap or z > 0.0045 or q.pop > 4e5): bd = d; sel = q
	if bd < 40: picked.emit(sel)
	queue_redraw()
func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.07, 0.165, 0.26)); var a := S(Vector2(-W.half, -W.half)); draw_texture_rect(tex, Rect2(a, Vector2.ONE * W.half * 2 * z), false, Color(0.92, 0.95, 0.92)); draw_set_transform(size / 2 - c * z, 0, Vector2.ONE * z)
	for k in lines: draw_multiline(lines[k], [Color(1, 0.95, 0.8, 0.75), Color(1, 0.72, 0.2), Color.WHITE, Color(0.78, 0.5, 0.3)][k], (2.6 if k == 1 else 1.5) / z)
	for q in main.nav:
		var e = W.edges[q[0]]; var L := PackedVector2Array(); for i in range(0, e.n, 8): var v: Vector3 = W.ppos(e, i); L.append(Vector2(v.x, v.z))
		var v: Vector3 = W.ppos(e, e.n - 1); L.append(Vector2(v.x, v.z)); draw_polyline(L, Color(0.1, 0.75, 1), 4.5 / z)
	draw_set_transform(Vector2.ZERO); var f := M.f_b; var used: Array[Rect2] = []; var R := Rect2(Vector2(-50, -20), size + Vector2(100, 40)); var ls := W.cities.duplicate(); ls.sort_custom(func(x, y): return x.cap and not y.cap if x.cap != y.cap else x.pop > y.pop)
	for q in ls:
		var p := S(Vector2(q.x, q.z)); if not R.has_point(p): continue
		var big: bool = q.cap; draw_circle(p, 5 if big else 3, Color(0.05, 0.06, 0.06)); draw_circle(p, 3.6 if big else 2, Color(1, 0.8, 0.1) if big else Color.WHITE); var sz := 18 if big else 15; var w := f.get_string_size(q.n, 0, -1, sz).x; var b := Rect2(p + Vector2(7, -sz * 0.6), Vector2(w, sz)); var ok := true
		for u in used: if u.intersects(b): ok = false; break
		if ok: used.append(b); draw_string_outline(f, p + Vector2(7, sz * 0.33), q.n, 0, -1, sz, 5, Color(0.02, 0.05, 0.04, 0.85)); draw_string(f, p + Vector2(7, sz * 0.33), q.n, 0, -1, sz, Color.WHITE)
	if z > 0.03: for o in W.poi: var p := S(Vector2(o[1], o[2])); if R.has_point(p): draw_circle(p, 9, [Color(0.85, 0.2, 0.15), Color(0.95, 0.6, 0.1), Color(0.3, 0.55, 0.95), Color(0.6, 0.4, 0.9), Color(0.5, 0.5, 0.5), Color(0.15, 0.35, 0.8)][int(o[0])]); draw_string(f, p + Vector2(-4, 5), "GCODPR"[int(o[0])], 0, -1, 14, Color.WHITE)
	if not sel.is_empty(): draw_arc(S(Vector2(sel.x, sel.z)), 13, 0, TAU, 30, Color(0.1, 0.8, 1), 3, true)
	var pp: Vector3 = main.truck.abs_pos(); var s := S(Vector2(pp.x, pp.z)); var y: float = atan2(-main.truck.global_basis.z.x, main.truck.global_basis.z.z); draw_set_transform(s, y); draw_colored_polygon([Vector2(0, -14), Vector2(10, 10), Vector2(0, 5), Vector2(-10, 10)], Color(0.1, 0.65, 1)); draw_polyline([Vector2(0, -14), Vector2(10, 10), Vector2(0, 5), Vector2(-10, 10), Vector2(0, -14)], Color.WHITE, 2.5, true); draw_set_transform(Vector2.ZERO)
	for q in get_tree().get_nodes_in_group("remote"): var ap: Vector3 = q.global_position + W.origin; draw_circle(S(Vector2(ap.x, ap.z)), 7, Color(0.2, 0.95, 1))

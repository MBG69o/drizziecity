class_name Hud extends Control
## Painel: velocidade, GPS com minimapa, proxima manobra, frete, avisos
var main: Node
var toasts := []
var mapt: Texture2D
var place := ""
var road := ""
var tick := 0.0
var acc := 0.0
var lim := 80
const GREEN := Color(0.0, 0.33, 0.17)
const Y := Color(1.0, 0.77, 0.08)
const WH := Color(0.96, 0.96, 0.93)
func _ready() -> void: set_anchors_and_offsets_preset(PRESET_FULL_RECT); mouse_filter = MOUSE_FILTER_IGNORE; G.toast.connect(func(m, k): toasts.append([m, k, 5.0]); if toasts.size() > 4: toasts.pop_front())
func _process(dt: float) -> void:
	for i in range(toasts.size() - 1, -1, -1):
		toasts[i][2] -= dt
		if toasts[i][2] <= 0: toasts.remove_at(i)
	tick -= dt
	if tick <= 0 and main.truck:
		tick = 0.5; var p: Vector3 = main.truck.abs_pos(); var c: Dictionary = W.nearest_city(p.x, p.z); var d := Vector2(c.x - p.x, c.z - p.z).length(); var r: Dictionary = W.nearest_road(p.x, p.z, 60); var e = W.edges[r.e] if r.has("e") else null
		place = "%s - %s" % [c.n, c.uf] if d < c.r + 60 else ("%s a %d km" % [c.n, int((d - c.r) * 0.02)]); road = e.nm if e and e.nm != "" else "Fora da estrada"; lim = 50 if d < c.r else ((110 if e.t == 1 else (60 if e.t == 3 else 80)) if e else 60)
	acc += dt
	if acc >= 0.05 and visible: acc = 0; queue_redraw()
func box(r: Rect2, c: Color, bd := Color.TRANSPARENT, rad := 12, bw := 2) -> void: var s := StyleBoxFlat.new(); s.bg_color = c; s.set_corner_radius_all(rad); s.border_color = bd; s.set_border_width_all(bw if bd.a > 0 else 0); s.anti_aliasing_size = 1.2; draw_style_box(s, r)
func tx(s: String, p: Vector2, sz: int, c := WH, f: Font = null, al := 0) -> float:
	if f == null: f = M.f_ui
	var w := f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz).x; draw_string(f, p - Vector2(w * al * 0.5, 0), s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz, c); return w
func _draw() -> void:
	if not main or not main.truck or not main.playing: return
	var t: Truck = main.truck; var p = t.abs_pos(); var S := size
	# minimapa GPS
	var mr := Rect2(18, 18, 236, 168); box(mr.grow(4), Color(0.03, 0.04, 0.045, 0.85)); _mini(mr, p, atan2(-t.global_basis.z.x, t.global_basis.z.z))
	# placa verde de rodovia com local atual
	box(Rect2(14, 194, 244, 50), GREEN, Color(1, 1, 1, 0.85), 7); draw_string(M.f_sign, Vector2(25, 215), place, HORIZONTAL_ALIGNMENT_LEFT, 224, 17, WH); draw_string(M.f_ui, Vector2(25, 235), road, HORIZONTAL_ALIGNMENT_LEFT, 224, 16, Color(1, 1, 1, 0.8))
	var hh := int(main.sky.time); box(Rect2(14, 250, 244, 34), Color(0.03, 0.04, 0.045, 0.62), Color.TRANSPARENT, 8); tx("%02d:%02d" % [hh, int((main.sky.time - hh) * 60)], Vector2(25, 275), 23, WH, M.f_b); tx(G.brl(G.p.money), Vector2(96, 275), 23, Y, M.f_b)
	if G.set_.showfps: tx("%d fps  %s  %d%%" % [Engine.get_frames_per_second(), G.q.nm, int(get_viewport().scaling_3d_scale * 100)], Vector2(20, 306), 16)
	# proxima manobra
	if main.nav.size() > 0:
		var n: Dictionary = main.navi; var x := S.x * 0.5 - 160; box(Rect2(x, 16, 320, 66), GREEN, Color(1, 1, 1, 0.9), 9); var c := Vector2(x + 38, 49); var a: float = n.get("turn", 0.0); var tip := c + Vector2(0, -4) + Vector2(0, -19).rotated(-a); draw_polyline([c + Vector2(0, 22), c + Vector2(0, -4), tip], WH, 7, true); var dv := (tip - c - Vector2(0, -4)).normalized(); draw_colored_polygon([tip + dv * 9, tip + dv.orthogonal() * 11, tip - dv.orthogonal() * 11], WH)
		draw_string(M.f_sign, Vector2(x + 74, 44), n.get("txt", ""), HORIZONTAL_ALIGNMENT_LEFT, 238, 19, WH); tx("%s  ·  faltam %d km" % [_km(n.get("d", 0.0)), int(main.nav_left * 0.02)], Vector2(x + 74, 70), 20, Color(1, 1, 1, 0.8))
	# velocimetro
	if not main.walking:
		var cx := S.x * 0.5; var by := S.y - 22; var kmh := int(absf(t.vf) * 3.6); box(Rect2(cx - 124, by - 92, 248, 92), Color(0.03, 0.04, 0.045, 0.72), Color(1, 1, 1, 0.12), 16); var over := kmh > lim + 7; tx(str(kmh), Vector2(cx - 18, by - 32), 62, Color(1, 0.35, 0.2) if over else WH, M.f_b, 1); tx("km/h", Vector2(cx - 18, by - 12), 17, Color(1, 1, 1, 0.55), null, 1)
		tx("R" if t.dir < 0 else ("N" if t.hand else str(t.gear)), Vector2(cx + 54, by - 38), 34, Y, M.f_b, 1); draw_circle(Vector2(cx + 97, by - 50), 18, Color(0.95, 0.95, 0.95)); draw_arc(Vector2(cx + 97, by - 50), 17, 0, TAU, 32, Color(0.8, 0.05, 0.05), 5, true); tx(str(lim), Vector2(cx + 97, by - 43), 20, Color.BLACK, M.f_b, 1)
		for i in 24: var on = float(i) / 24 < t.rpm / 2400.0; draw_rect(Rect2(cx - 114 + i * 9.5, by - 88, 7, 5), (Color(1, 0.3, 0.15) if i > 19 else WH) if on else Color(1, 1, 1, 0.13))
		_bar(Vector2(cx + 34, by - 24), 42, G.p.fuel, "diesel", 0.15); _bar(Vector2(cx + 80, by - 24), 36, G.p.energy, "sono", 0.2); _bar(Vector2(cx - 114, by - 14), 44, 1 - G.p.dmg, "", 0.4); _bar(Vector2(cx - 114, by - 24), 44, G.p.tire, "", 0.25); tx("estado", Vector2(cx - 114, by - 30), 13, Color(1, 1, 1, 0.5))
	# frete
	var j: Dictionary = G.p.job; var yy := 98.0
	if not j.is_empty():
		var x := S.x - 300; box(Rect2(x, yy, 280, 84), Color(0.03, 0.04, 0.045, 0.72), Color(1, 1, 1, 0.12)); tx("%s · %.1f t" % [j.cargo, j.tons], Vector2(x + 14, yy + 25), 21, WH, M.f_b); tx("coletar em " + main.quest.city_of(j.s) if j.st == "COLETA" else "entregar em " + main.quest.city_of(j.to), Vector2(x + 14, yy + 48), 18, Color(1, 1, 1, 0.8)); tx(("%.1f h restantes" % j.left) if j.left > 0 else "atrasado", Vector2(x + 14, yy + 72), 18, WH if j.left > 1 else Color(1, 0.4, 0.25)); var w := M.f_b.get_string_size(G.brl(j.pay), 0, -1, 20).x; tx(G.brl(j.pay), Vector2(x + 266 - w, yy + 72), 20, Y, M.f_b)
	if main.quest.fs.is_(&"CARREGANDO") or main.quest.fs.is_(&"DESCARREGANDO"): var x := S.x / 2 - 170; box(Rect2(x, S.y - 210, 340, 54), Color(0.03, 0.04, 0.045, 0.85)); tx("Carregando" if main.quest.fs.is_(&"CARREGANDO") else "Descarregando", Vector2(S.x / 2, S.y - 183), 22, WH, M.f_b, 1); draw_rect(Rect2(x + 16, S.y - 172, 308, 7), Color(1, 1, 1, 0.15)); draw_rect(Rect2(x + 16, S.y - 172, 308 * clampf(main.quest.prog, 0, 1), 7), Y)
	yy = 196
	for q in toasts: var a := clampf(q[2], 0, 1); var w := minf(M.f_txt.get_string_size(q[0], 0, -1, 17).x + 34, 560); box(Rect2(S.x / 2 - w / 2, yy - 100, w, 34), Color(0.03, 0.04, 0.045, 0.86 * a), [Color(1, 1, 1, 0.2 * a), Color(Y, a), Color(1, 0.35, 0.2, a)][q[1]], 8); draw_string(M.f_txt, Vector2(S.x / 2 - w / 2 + 17, yy - 77), q[0], HORIZONTAL_ALIGNMENT_LEFT, w - 24, 17, Color(1, 1, 1, a)); yy += 40
func _bar(p: Vector2, w: float, v: float, l: String, low: float) -> void: draw_rect(Rect2(p, Vector2(w, 6)), Color(1, 1, 1, 0.15)); draw_rect(Rect2(p, Vector2(w * clampf(v, 0, 1), 6)), Color(1, 0.35, 0.2) if v < low else WH); if l != "": tx(l, p + Vector2(0, 19), 13, Color(1, 1, 1, 0.5))
func _km(d: float) -> String: return "em %d m" % (int(d / 10) * 10) if d < 500 else "em %.1f km" % (d / 1000.0)
func _mini(r: Rect2, p: Vector3, yaw: float) -> void:
	var c := r.get_center() + Vector2(0, 32); var k := 0.20; var X := Transform2D(-yaw, c); draw_rect(r, Color(0.13, 0.17, 0.14)); var rad := 700.0
	var clipd := func(a: Vector2, b: Vector2, col: Color, w: float):
		if r.has_point(a) and r.has_point(b): draw_line(a, b, col, w, true)
		elif r.has_point(a) or r.has_point(b):
			var i := a if r.has_point(a) else b; var o := b if r.has_point(a) else a
			for q in 6:
				var m := (i + o) * 0.5
				if r.has_point(m): i = m
				else: o = m
			draw_line(a if r.has_point(a) else b, i, col, w, true)
	var cs := {}
	for cx in range(int(floor((p.x - rad) / 256)), int(floor((p.x + rad) / 256)) + 1):
		for cz in range(int(floor((p.z - rad) / 256)), int(floor((p.z + rad) / 256)) + 1):
			var rr = W.cells.get(Vector2i(cx, cz)); if not rr: continue
			for q in range(0, rr.size(), 3):
				var e = W.edges[rr[q]]; var st := 4 if e.a >= 0 else 8; var i: int = rr[q + 1]; var i1: int = mini(rr[q + 2] + 1, e.n - 1); var hot: bool = main.nav_set.has(rr[q])
				while i < i1: var n := mini(i + st, i1); var a: Vector3 = W.ppos(e, i); var b: Vector3 = W.ppos(e, n); clipd.call(X * (Vector2(a.x - p.x, a.z - p.z) * k), X * (Vector2(b.x - p.x, b.z - p.z) * k), Y if hot else Color(1, 1, 1, 0.75 if e.a >= 0 else 0.28), 6.0 if hot else (4.0 if e.a >= 0 else 2.0)); i = n
			for pi in W.poi_cells.get(Vector2i(cx, cz), []): var o = W.poi[pi]; var s: Vector2 = X * (Vector2(o[1] - p.x, o[2] - p.z) * k); if r.grow(-8).has_point(s): draw_circle(s, 8, [Color(0.9, 0.2, 0.15), Color(0.95, 0.6, 0.1), Color(0.3, 0.55, 0.95), Color(0.6, 0.4, 0.9), Color(0.6, 0.6, 0.6), Color(0.15, 0.35, 0.8)][int(o[0])]); tx("GCODPR"[int(o[0])], s + Vector2(0, 5), 13, Color.WHITE, M.f_b, 1)
	for q in get_tree().get_nodes_in_group("remote"): var a: Vector3 = q.global_position + W.origin; var s: Vector2 = X * (Vector2(a.x - p.x, a.z - p.z) * k); if r.has_point(s): draw_circle(s, 6, Color(0.2, 0.9, 1))
	draw_colored_polygon([c + Vector2(0, -13), c + Vector2(9, 10), c + Vector2(0, 5), c + Vector2(-9, 10)], Color(0.15, 0.7, 1)); draw_polyline([c + Vector2(0, -13), c + Vector2(9, 10), c + Vector2(0, 5), c + Vector2(-9, 10), c + Vector2(0, -13)], Color.WHITE, 2, true)

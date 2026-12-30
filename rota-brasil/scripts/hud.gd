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
var gps := false
var g_map: Glass
var g_nav: Glass
var g_spd: Glass
var g_load: Glass
const GREEN := Color(0.0, 0.33, 0.17)
const Y := Color(1.0, 0.77, 0.08)
const WH := Color(0.96, 0.96, 0.93)
func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT); mouse_filter = MOUSE_FILTER_IGNORE
	if gps: return
	G.toast.connect(func(m, k): toasts.append([m, k, 4.0]); if toasts.size() > 3: toasts.pop_front()); g_map = Glass.make(self, Rect2(18, 18, 196, 158), 18, 0, 0.55); g_nav = Glass.make(self, Rect2(0, 18, 200, 46), 23, 0, 0.55); g_spd = Glass.make(self, Rect2(0, 0, 148, 60), 30, 0, 0.45); g_load = Glass.make(self, Rect2(0, 0, 260, 50), 16, 0, 0.55); G.changed.connect(func(): for g in [g_map, g_nav, g_spd, g_load]: g.skin())
func _process(dt: float) -> void:
	for i in range(toasts.size() - 1, -1, -1):
		toasts[i][2] -= dt
		if toasts[i][2] <= 0: toasts.remove_at(i)
	tick -= dt
	if tick <= 0 and main.truck:
		tick = 0.5; var p: Vector3 = main.truck.abs_pos(); var c: Dictionary = W.nearest_city(p.x, p.z); var d := Vector2(c.x - p.x, c.z - p.z).length(); var r: Dictionary = W.nearest_road(p.x, p.z, 60); var e = W.edges[r.e] if r.has("e") else null
		place = "%s - %s" % [c.n, c.uf] if d < c.r + 60 else ("%s a %d km" % [c.n, int((d - c.r) * 0.02)]); road = e.nm if e and e.nm != "" else "Fora da estrada"; lim = 50 if d < c.r else ((110 if e.t == 1 else (60 if e.t == 3 else 80)) if e else 60)
	acc += dt
	if not gps and G.autotest == "": modulate.a = lerpf(modulate.a, G.set_.hud * 0.9, minf(1, dt * 4))
	if acc >= (0.2 if gps else (0.1 if G.q.leve else 0.05)) and visible and (not gps or main.cam_mode == 1):
		acc = 0; queue_redraw()
		if gps: (get_parent() as SubViewport).render_target_update_mode = SubViewport.UPDATE_ONCE
static var _cx := {}   # caixas prontas: criar uma por quadro custa caro no celular
func box(r: Rect2, c: Color, bd := Color.TRANSPARENT, rad := 12, bw := 2) -> void:
	var k := [c.to_rgba32(), bd.to_rgba32(), rad, bw]; var s: StyleBoxFlat = _cx.get(k)
	if s == null:
		s = StyleBoxFlat.new(); s.bg_color = c; s.set_corner_radius_all(rad); s.border_color = bd; s.set_border_width_all(bw if bd.a > 0 else 0); s.anti_aliasing_size = 1.2
		if _cx.size() > 200: _cx.clear()
		_cx[k] = s
	draw_style_box(s, r)
func tx(s: String, p: Vector2, sz: int, c := WH, f: Font = null, al := 0) -> float:
	if f == null: f = M.f_ui
	var w := f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz).x; draw_string(f, p - Vector2(w * al * 0.5, 0), s, HORIZONTAL_ALIGNMENT_LEFT, -1, sz, c); return w
func _draw() -> void:
	if not main or not main.truck: return
	var t: Truck = main.truck; var p = t.abs_pos(); var S := size
	if gps:   # copia do mapa na tela do GPS da cabine
		_mini(Rect2(Vector2.ZERO, S), p, atan2(-t.global_basis.z.x, t.global_basis.z.z), true); var nv: bool = main.nav.size() > 0; draw_rect(Rect2(0, 0, S.x, 34), Color(0, 0.2, 0.12, 0.92)); tx(("%s  %s" % [_km(main.navi.get("d", 0.0)), main.navi.get("txt", "")]) if nv else place, Vector2(10, 25), 23, WH, M.f_b); return
	if not main.playing: return
	# minimapa com uma linha de lugar e, se houver destino, uma de viagem
	var nav: bool = main.nav.size() > 0; var j: Dictionary = G.p.job; var trip := ""
	if nav: trip = "%s, %d km" % [String(main.dest.get("nm", "")).get_slice(" - ", 0), int(main.nav_left * 0.02)]
	if not j.is_empty(): trip += ("  ·  %.1f h" % j.left if j.left > 0 else "  ·  atrasado")
	g_map.fit(Rect2(18, 18, 196, 158 + (22 if trip != "" else 0))); _mini(Rect2(24, 24, 184, 118), p, atan2(-t.global_basis.z.x, t.global_basis.z.z)); draw_string(M.f_b, Vector2(30, 163), place, HORIZONTAL_ALIGNMENT_LEFT, 174, 17, Color(1, 1, 1, 0.9))
	if trip != "": draw_string(M.f_ui, Vector2(30, 185), trip, HORIZONTAL_ALIGNMENT_LEFT, 176, 17, Color(1, 0.4, 0.25) if not j.is_empty() and j.left <= 0 else Y)
	if G.set_.showfps: tx("%d fps  %s  %d%%" % [Engine.get_frames_per_second(), G.q.nm, int(get_viewport().scaling_3d_scale * 100)], Vector2(20, 218), 15, Color(1, 1, 1, 0.6))
	# proxima manobra: so quando esta perto
	var dn: float = main.navi.get("d", 1e9) if nav else 1e9; g_nav.visible = nav and dn < 900 and not main.walking
	if g_nav.visible:
		var nm: String = main.navi.get("txt", ""); var w := clampf(M.f_ui.get_string_size(nm, 0, -1, 18).x + 150, 210, 380); var x := S.x * 0.5 - w / 2; g_nav.fit(Rect2(x, 18, w, 46)); var c := Vector2(x + 28, 41); var a: float = main.navi.get("turn", 0.0); var tip := c + Vector2(0, -3) + Vector2(0, -11).rotated(-a); draw_polyline([c + Vector2(0, 13), c + Vector2(0, -3), tip], WH, 4.5, true); var dv := (tip - c - Vector2(0, -3)).normalized(); draw_colored_polygon([tip + dv * 7, tip + dv.orthogonal() * 8, tip - dv.orthogonal() * 8], WH)
		tx("%d m" % (int(dn / 10) * 10), Vector2(x + 50, 49), 24, WH, M.f_b); draw_string(M.f_ui, Vector2(x + 122, 48), nm, HORIZONTAL_ALIGNMENT_LEFT, w - 136, 18, Color(1, 1, 1, 0.75))
	# velocidade: some na cabine, onde o painel do caminhao ja mostra
	var kmh := int(absf(t.vf) * 3.6); var over := kmh > lim + 7; var ck: bool = main.cam_mode == 1; var cx := S.x * 0.5; g_spd.visible = not main.walking and not ck
	if g_spd.visible:
		g_spd.fit(Rect2(cx - 74, S.y - 82, 148, 60)); tx(str(kmh), Vector2(cx - 14, S.y - 36), 46, Color(1, 0.4, 0.25) if over else WH, M.f_b, 1); tx("km/h", Vector2(cx + 46, S.y - 34), 15, Color(1, 1, 1, 0.5), null, 1); tx("R" if t.dir < 0 else ("P" if t.hand else str(t.gear)), Vector2(cx + 46, S.y - 53), 20, Color(1, 1, 1, 0.75), M.f_b, 1)
	if over and not main.walking: var q := Vector2(cx + 104, S.y - 52); draw_circle(q, 21, WH, true, -1, true); draw_arc(q, 19, 0, TAU, 40, Color(0.8, 0.05, 0.05), 5, true); tx(str(lim), q + Vector2(0, 8), 22, Color.BLACK, M.f_b, 1)
	# avisos so quando importam
	var al := []
	if G.p.fuel < 0.15: al.append("Diesel baixo")
	if G.p.energy < 0.2: al.append("Motorista com sono")
	if G.p.dmg > 0.4: al.append("Caminhão avariado")
	if G.p.tire < 0.25: al.append("Pneus gastos")
	if al.size() > 0 and not main.walking and main.action == "": tx("  ·  ".join(al), Vector2(cx, S.y - 94), 18, Color(1, 0.55, 0.3, 0.75 + 0.25 * sin(Time.get_ticks_msec() * 0.004)), M.f_b, 1)
	var ld: bool = main.quest.fs.is_(&"CARREGANDO") or main.quest.fs.is_(&"DESCARREGANDO"); g_load.visible = ld
	if ld: var x := cx - 130; g_load.fit(Rect2(x, S.y - 176, 260, 50)); tx("Carregando" if main.quest.fs.is_(&"CARREGANDO") else "Descarregando", Vector2(cx, S.y - 151), 19, WH, M.f_b, 1); draw_rect(Rect2(x + 18, S.y - 142, 224, 4), Color(1, 1, 1, 0.18)); draw_rect(Rect2(x + 18, S.y - 142, 224 * clampf(main.quest.prog, 0, 1), 4), Y)
	var yy := 76.0
	for q in toasts: var a := clampf(q[2], 0, 1); var w := minf(M.f_txt.get_string_size(q[0], 0, -1, 16).x + 32, 520); box(Rect2(cx - w / 2, yy, w, 30), Color(0.03, 0.04, 0.045, 0.6 * a), Color.TRANSPARENT, 15); draw_string(M.f_txt, Vector2(cx - w / 2 + 16, yy + 21), q[0], HORIZONTAL_ALIGNMENT_LEFT, w - 24, 16, Color([WH, Y, Color(1, 0.55, 0.4)][q[1]], a)); yy += 35
func _km(d: float) -> String: return "em %d m" % (int(d / 10) * 10) if d < 500 else "em %.1f km" % (d / 1000.0)
func _mini(r: Rect2, p: Vector3, yaw: float, bg := false) -> void:
	var c := r.get_center() + Vector2(0, r.size.y * 0.22); var k := 0.17; var X := Transform2D(-yaw, c); var rad := 700.0
	if bg: draw_rect(r, Color(0.10, 0.14, 0.12))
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
			for pi in W.poi_cells.get(Vector2i(cx, cz), []): var o = W.poi[pi]; var s: Vector2 = X * (Vector2(o[1] - p.x, o[2] - p.z) * k); if r.grow(-8).has_point(s): draw_circle(s, 7, [Color(0.9, 0.2, 0.15), Color(0.95, 0.6, 0.1), Color(0.3, 0.55, 0.95), Color(0.6, 0.4, 0.9), Color(0.6, 0.6, 0.6), Color(0.15, 0.35, 0.8)][int(o[0])]); tx("GCODPR"[int(o[0])], s + Vector2(0, 5), 13, Color.WHITE, M.f_b, 1)
	for q in get_tree().get_nodes_in_group("remote"): var a: Vector3 = q.global_position + W.origin; var s: Vector2 = X * (Vector2(a.x - p.x, a.z - p.z) * k); if r.has_point(s): draw_circle(s, 5, Color(0.2, 0.9, 1))
	draw_colored_polygon([c + Vector2(0, -13), c + Vector2(9, 10), c + Vector2(0, 5), c + Vector2(-9, 10)], Color(0.15, 0.7, 1)); draw_polyline([c + Vector2(0, -13), c + Vector2(9, 10), c + Vector2(0, 5), c + Vector2(-9, 10), c + Vector2(0, -13)], Color.WHITE, 2, true)

class_name UI extends CanvasLayer
## Menus: principal, tablet (fretes, mapa, itens, missoes, caminhoes, comboio, ajustes), resultado
var main: Node
var root: Control
var panel: Control
var body: Control
var tab := ""
var th := Theme.new()
var load_c: Control
var load_l: Label
const Y := Color(1.0, 0.77, 0.08)
const GREEN := Color(0.0, 0.33, 0.17)
const BG := Color(0.055, 0.065, 0.07, 0.97)
const TABS := [["fretes", "Fretes"], ["mapa", "Mapa"], ["itens", "Itens"], ["missoes", "Missões"], ["garagem", "Caminhões"], ["comboio", "Online"], ["ajustes", "Ajustes"]]
func sb(c: Color, r := 10, p := 14, bd := Color.TRANSPARENT, bw := 0) -> StyleBoxFlat: var s := StyleBoxFlat.new(); s.bg_color = c; s.set_corner_radius_all(r); s.content_margin_left = p; s.content_margin_right = p; s.content_margin_top = p * 0.6; s.content_margin_bottom = p * 0.6; s.border_color = bd; s.set_border_width_all(bw); return s
func _ready() -> void:
	layer = 5; process_mode = PROCESS_MODE_ALWAYS; root = Control.new(); root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); root.mouse_filter = Control.MOUSE_FILTER_IGNORE; add_child(root); th.default_font = M.f_ui; th.default_font_size = 22
	th.set_stylebox("normal", "Button", sb(Color(1, 1, 1, 0.08))); th.set_stylebox("hover", "Button", sb(Color(1, 1, 1, 0.13))); th.set_stylebox("pressed", "Button", sb(Y)); th.set_stylebox("disabled", "Button", sb(Color(1, 1, 1, 0.03))); th.set_stylebox("focus", "Button", sb(Color.TRANSPARENT, 10, 14, Y, 2)); th.set_color("font_color", "Button", Color(0.95, 0.95, 0.93)); th.set_color("font_pressed_color", "Button", Color.BLACK); th.set_color("font_disabled_color", "Button", Color(1, 1, 1, 0.3)); th.set_stylebox("normal", "LineEdit", sb(Color(1, 1, 1, 0.08))); th.set_stylebox("panel", "PanelContainer", sb(Color(1, 1, 1, 0.05), 12, 16)); th.set_constant("separation", "VBoxContainer", 10); th.set_constant("separation", "HBoxContainer", 12)
	var g := sb(Color(1, 1, 1, 0.14), 5, 0); g.content_margin_top = 5; g.content_margin_bottom = 5; th.set_stylebox("slider", "HSlider", g); var ga := sb(Y, 5, 0); th.set_stylebox("grabber_area", "HSlider", ga); th.set_stylebox("grabber_area_highlight", "HSlider", ga); root.theme = th
func lab(t: String, sz := 22, c := Color(0.95, 0.95, 0.93), f: Font = null) -> Label:
	var l := Label.new(); l.text = t; l.add_theme_font_size_override("font_size", sz); l.add_theme_color_override("font_color", c)
	if f: l.add_theme_font_override("font", f)
	return l
func para(t: String, sz := 19, c := Color(1, 1, 1, 0.72)) -> Label: var l := lab(t, sz, c, M.f_txt); l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; l.size_flags_horizontal = Control.SIZE_EXPAND_FILL; return l
func btn(t: String, cb: Callable, primary := false, mw := 0.0) -> Button:
	var b := Button.new(); b.text = t; b.custom_minimum_size = Vector2(mw, 54); b.focus_mode = Control.FOCUS_NONE; b.pressed.connect(func(): main.sfx.one("ui", -8); cb.call())
	if primary: b.add_theme_stylebox_override("normal", sb(Y)); b.add_theme_stylebox_override("hover", sb(Y.lightened(0.2))); b.add_theme_color_override("font_color", Color(0.05, 0.05, 0.05)); b.add_theme_color_override("font_hover_color", Color(0.05, 0.05, 0.05)); b.add_theme_font_override("font", M.f_b)
	return b
func hb(a: Array) -> HBoxContainer:
	var h := HBoxContainer.new(); for x in a: h.add_child(x)
	return h
func vb(a: Array, ex := true) -> VBoxContainer:
	var v := VBoxContainer.new(); if ex: v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for x in a: v.add_child(x)
	return v
func card(a: Control, hot := false) -> PanelContainer:
	var p := PanelContainer.new(); if hot: p.add_theme_stylebox_override("panel", sb(Color(1, 0.77, 0.08, 0.1), 12, 16, Y, 2))
	p.add_child(a); return p
## lista rolavel animada: os itens entram em sequencia e surgem ou somem suavemente nas bordas
class Roll extends ScrollContainer:
	var v: Control; var t := 0.0; var anda := true
	func _process(dt: float) -> void:
		t += dt; var i := 0
		for c in v.get_children():
			if not c is Control or not c.visible: continue
			var y: float = c.position.y - scroll_vertical; var e := 1.0
			if anda and y < size.y: e = ease(clampf((t - i * 0.045) * 4.0, 0, 1), 0.35); i += 1
			c.position.x = (1.0 - e) * 46.0; c.modulate.a = e * clampf((size.y - y) / minf(80.0, maxf(c.size.y, 1.0)), 0.15, 1) * clampf((y + c.size.y) / minf(60.0, maxf(c.size.y, 1.0)), 0.15, 1)
func scroll(v: Control) -> ScrollContainer: var s := Roll.new(); s.v = v; s.anda = anda; s.size_flags_vertical = Control.SIZE_EXPAND_FILL; s.size_flags_horizontal = Control.SIZE_EXPAND_FILL; s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED; s.scroll_deadzone = 12; v.size_flags_horizontal = Control.SIZE_EXPAND_FILL; s.add_child(v); return s
var anda := true
func clear() -> void:
	if panel: panel.queue_free()
	panel = null; tab = ""; main.net.stop_scan()
func is_open() -> bool: return panel != null

func loading(on: bool) -> void:
	if on and not load_c:
		load_c = ColorRect.new(); load_c.color = Color(0.03, 0.045, 0.04); load_c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); var cc := CenterContainer.new(); cc.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); load_c.add_child(cc); var v := vb([_logo(76), para("Asfaltando o caminho...", 20)], false); load_l = v.get_child(1); load_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; cc.add_child(v); root.add_child(load_c)
	elif not on and load_c: var c := load_c; load_c = null; var t := create_tween(); t.tween_property(c, "modulate:a", 0.0, 0.8); t.tween_callback(c.queue_free)
func _logo(sz: int) -> Control:
	var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", sb(GREEN, 14, 26, Color.WHITE, 4)); p.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN; var l := lab("ROTA BRASIL", sz, Color.WHITE, M.f_sign); p.add_child(l); return p

func title() -> void:
	clear(); panel = Control.new(); panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); panel.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(panel); var gr := TextureRect.new(); var gt := GradientTexture2D.new(); var g := Gradient.new(); g.set_color(0, Color(0.02, 0.03, 0.03, 0.88)); g.set_color(1, Color(0.02, 0.03, 0.03, 0)); gt.gradient = g; gr.texture = gt; gr.set_anchors_and_offsets_preset(Control.PRESET_LEFT_WIDE); gr.offset_right = 620; gr.mouse_filter = Control.MOUSE_FILTER_IGNORE; panel.add_child(gr)
	var v := vb([_logo(54), para("27 estados, 230 cidades, uma boleia.", 21)], false); v.set_anchors_and_offsets_preset(Control.PRESET_LEFT_WIDE); v.offset_left = 56; v.offset_top = 46; v.offset_right = 440; v.offset_bottom = -30; panel.add_child(v); var sp := Control.new(); sp.custom_minimum_size.y = 8; v.add_child(sp)
	v.add_child(btn("Continuar viagem" if G.p.started else "Pegar a estrada", main.start, true)); v.add_child(btn("Jogar online", func(): open("comboio"))); v.add_child(btn("Caminhões", func(): open("garagem"))); v.add_child(btn("Ajustes", func(): open("ajustes")))
	if G.p.started: v.add_child(btn("Novo jogo", func(): _confirm("Apagar o progresso e começar de novo?", func(): main.new_game())))
	v.add_child(btn("Sair", func(): G.save(); get_tree().quit()))
func _confirm(q: String, cb: Callable) -> void:
	var c := ColorRect.new(); c.color = Color(0, 0, 0, 0.6); c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); root.add_child(c); var p := card(vb([lab(q, 24), hb([btn("Voltar", c.queue_free, false, 160), btn("Confirmar", func(): c.queue_free(); cb.call(), true, 160)])])); p.add_theme_stylebox_override("panel", sb(BG, 14, 26)); var cc := CenterContainer.new(); cc.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); cc.add_child(p); c.add_child(cc)

func open(t: String) -> void:
	anda = tab != t; clear(); tab = t; panel = ColorRect.new(); panel.color = BG; panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); root.add_child(panel); var v := vb([]); v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); v.offset_left = 30; v.offset_right = -30; v.offset_top = 16; v.offset_bottom = -18; panel.add_child(v); var h := hb([]); h.add_theme_constant_override("separation", 6)
	for x in TABS:
		if not main.playing and x[0] in ["fretes", "mapa", "itens", "missoes"]: continue
		var b := btn(x[1], func(): open(x[0]), x[0] == t); h.add_child(b)
	var sp := Control.new(); sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL; h.add_child(sp); h.add_child(lab(G.brl(G.p.money), 26, Y, M.f_b)); h.add_child(lab("Nível %d" % G.p.level, 20, Color(1, 1, 1, 0.6)))
	if main.playing: h.add_child(btn("Menu", func(): main.to_title()))
	h.add_child(btn("Fechar", func(): clear(); if not main.playing: title())); v.add_child(h); body = VBoxContainer.new(); body.size_flags_vertical = Control.SIZE_EXPAND_FILL; v.add_child(body); call("_" + t)

func _fretes() -> void:
	var j: Dictionary = G.p.job
	if not j.is_empty():
		body.add_child(card(hb([vb([lab("%s, %.1f t" % [j.cargo, j.tons], 28, Color.WHITE, M.f_b), para("De %s para %s. %d km. Dano à carga: %d%%." % [main.quest.city_of(j.s), main.quest.city_of(j.to), j.km, int(j.dmg * 100)])]), btn("Cancelar frete", func(): _confirm("Cancelar o frete atual?", func(): main.quest.cancel(); open("fretes")))]), true)); return
	main.quest.refresh(); var l := vb([])
	for o in main.quest.board:
		var inf := vb([lab("%s  →  %s" % [main.quest.city_of(o.s), main.quest.city_of(o.to)], 25, Color.WHITE, M.f_b), para("%s: %s, %.1f t em %s. %d km, prazo de %.1f h%s" % [Stream.company(o.s).nm, o.cargo, o.tons, Rig.meta(o.tk).name.to_lower(), o.km, o.hours, ". Urgente: paga mais" if o.urgent else ""], 18)]); var oo: Dictionary = o
		l.add_child(card(hb([inf, lab(G.brl(o.pay), 28, Y, M.f_b), btn("Aceitar", func(): main.quest.accept(oo); clear(), true, 120)])))
	if main.quest.board.is_empty(): l.add_child(para("Nenhum frete por aqui agora. Siga até outra cidade."))
	body.add_child(hb([para("Cargas perto de %s" % (W.cities[main.quest.board_city].n), 19), btn("Atualizar", func(): main.quest.refresh(true); open("fretes"))])); body.add_child(scroll(l))
func _mapa() -> void:
	var m := MapView.new(); m.main = main; m.size_flags_vertical = Control.SIZE_EXPAND_FILL; var info := para("Toque numa cidade para traçar a rota. Arraste para mover e use dois dedos para o zoom."); var go := btn("Ir para lá", func(): main.set_city(m.sel); m.queue_redraw(), true, 150); go.disabled = true; var fr := btn("Balsa", func(): main.ferry(m.sel), false, 110); fr.visible = false
	m.picked.connect(func(c): info.text = "%s, %s. %s habitantes." % [c.n, c.uf, _n(c.pop)]; go.disabled = false; var a := main.at_city() as Dictionary; fr.visible = not a.is_empty() and main.ferry_ok(a, c)); body.add_child(m); body.add_child(hb([info, fr, btn("Limpar rota", func(): main.clear_dest(); m.queue_redraw()), btn("Onde estou", m.focus_player), go])); m.focus_player.call_deferred()
func _n(v: float) -> String: return "%.1f milhões de" % (v / 1e6) if v >= 1e6 else "%d mil" % int(v / 1000)
func _itens() -> void:
	var loja: bool = main.poi_type() == 0; var g := GridContainer.new(); g.columns = 2; g.add_theme_constant_override("h_separation", 12); g.add_theme_constant_override("v_separation", 12)
	for k in G.ITEMS:
		var i = G.ITEMS[k]; var n: int = G.count(k); var r := hb([vb([lab("%s  ×%d" % [i.nm, n], 23, Color.WHITE if n > 0 else Color(1, 1, 1, 0.5), M.f_b), para(i.d, 17)])]); var kk: String = k
		if n > 0 and not k in ["tag", "amuleto"]: r.add_child(btn("Usar", func(): G.use(kk); open("itens"), true))
		if loja: r.add_child(btn(G.brl(i.v), func(): if G.count(kk) < i.st and G.pay(i.v): G.give(kk); open("itens")))
		var c := card(r); c.size_flags_horizontal = Control.SIZE_EXPAND_FILL; g.add_child(c)
	body.add_child(para("Loja do posto aberta. Toque no preço para comprar." if loja else "Pare num posto para comprar mais.")); body.add_child(scroll(g))
func _missoes() -> void:
	var l := vb([]); var S := Quest.STORY
	for i in S.size():
		var s = S[i]; var done: bool = i < G.p.story; var cur: bool = i == G.p.story; var v: Array = main.quest.story_val() if cur else [0, 1]; var r := hb([vb([lab(s[0], 24, Color.WHITE if cur else Color(1, 1, 1, 0.5), M.f_b), para(s[1] if done or cur else "Termine a missão anterior para liberar.", 18)]), lab("Concluída" if done else ("%d de %d" % [v[0], v[1]] if cur else ""), 20, Color(0.5, 0.9, 0.55) if done else Color.WHITE), lab(G.brl(s[4]), 22, Y if cur else Color(1, 1, 1, 0.35), M.f_b)]); l.add_child(card(r, cur))
	body.add_child(para("Estados visitados: %d de 27. Entregas: %d. Rodados: %s km." % [G.p.visited.size(), G.p.done, int(G.p.km)])); body.add_child(scroll(l))
func _garagem() -> void:
	var shop: bool = not main.playing or main.poi_type() == 3; var gar: bool = main.playing and main.poi_type() == 2; var l := vb([])
	if gar: var cost := int(G.p.dmg * 9000 + (1 - G.p.tire) * 4000 + 1); l.add_child(card(hb([vb([lab("Oficina do Zé", 25, Color.WHITE, M.f_b), para("Danos: %d%%. Pneus: %d%%." % [int(G.p.dmg * 100), int(G.p.tire * 100)])]), btn("Consertar tudo por " + G.brl(cost), func(): if G.pay(cost): G.p.dmg = 0.0; G.p.tire = 1.0; main.sfx.one("cash", -8); open("garagem"), true), btn("Turbinar motor: R$ 18.000", func(): if G.p.up.get(G.p.truck, 0) >= 3: G.say("Motor já está no limite") elif G.pay(18000): G.p.up[G.p.truck] = G.p.up.get(G.p.truck, 0) + 1; main.apply_up(); G.say("Motor nível %d" % G.p.up[G.p.truck], 1))]), true))
	for k in Rig.ORDER:
		var m := Rig.meta(k); var s = Rig.STATS[k]; var own: bool = G.p.trucks.has(k); var cur: bool = G.p.truck == k; var ps: String = {"BR": "Brasileiro", "US": "Americano", "EU": "Europeu"}[m.pais]; var kk: String = k; var r := hb([vb([lab(m.name, 26, Color.WHITE, M.f_b), para("%s, %d cv, %s." % [ps, s.hp, "tração 6x4" if m.axR.size() > 1 else "tração 4x2"], 18)])])
		if own:
			for c in [Color(0.75, 0.03, 0.03), Color(0.9, 0.5, 0.03), Color(0.03, 0.2, 0.5), Color(0.02, 0.3, 0.14), Color(0.82, 0.82, 0.8), Color(0.03, 0.03, 0.035), Color(0.32, 0.03, 0.12)]: var b := Button.new(); b.custom_minimum_size = Vector2(38, 38); b.focus_mode = Control.FOCUS_NONE; b.add_theme_stylebox_override("normal", sb(c, 19, 0, Color(1, 1, 1, 0.4), 2)); b.add_theme_stylebox_override("hover", sb(c, 19, 0, Color.WHITE, 3)); b.size_flags_vertical = Control.SIZE_SHRINK_CENTER; b.pressed.connect(func(): G.p.color[kk] = c; if cur: main.truck.rig.set_color(c)); r.add_child(b)
			r.add_child(btn("Em uso" if cur else "Usar", func(): if not cur: main.swap(kk); open("garagem"), not cur, 110))
		else:
			r.add_child(lab(G.brl(s.v), 25, Y, M.f_b)); var b := btn("Comprar", func(): if G.pay(s.v): G.p.trucks.append(kk); main.sfx.one("cash", -8); G.say("%s é seu!" % m.name, 1); G.save(); open("garagem"), true, 110); b.disabled = not shop or G.p.level < s.lv; b.text = "Nível %d" % s.lv if G.p.level < s.lv else "Comprar"; r.add_child(b)
		l.add_child(card(r, cur))
	if not shop: body.add_child(para("Para comprar, vá até uma concessionária (letra D no mapa) ou volte ao menu inicial."))
	body.add_child(scroll(l))
var cm := "pub"        # aba do multijogador: pub | sala | wifi
var ordem := 0          # 0 mais jogadores, 1 menor ping
var senha := ""
func _campo(dica: String, v: String, mx: int, cb: Callable) -> LineEdit: var e := LineEdit.new(); e.text = v; e.placeholder_text = dica; e.max_length = mx; e.custom_minimum_size = Vector2(280, 50); e.text_changed.connect(cb); return e
func _comboio() -> void:
	var n: Net = main.net; var o: Online = n.on; var est := [n.active() or n.hosting, o.ocupado()]
	# so remonta a tela quando entra, sai ou muda de estado; a lista de jogadores se atualiza sozinha
	var up := func(): if tab == "comboio" and (est != [n.active() or n.hosting, o.ocupado()] or not est[0]): open.call_deferred("comboio")
	n.roster.connect(up); panel.tree_exiting.connect(func(): if n.roster.is_connected(up): n.roster.disconnect(up))
	if est[0]: _na_sala(n, o); return
	if est[1]:
		var c := vb([lab(n.status, 30, Color.WHITE, M.f_b), btn("Cancelar", func(): n.stop(); open("comboio"), false, 200)], false); var cc := CenterContainer.new(); cc.size_flags_vertical = Control.SIZE_EXPAND_FILL; cc.add_child(c); body.add_child(cc); return
	var h := hb([])
	for x in [["pub", "Servidores do Brasil"], ["sala", "Sala com senha"], ["wifi", "Mesmo Wi-Fi"]]: h.add_child(btn(x[1], func(): cm = x[0]; n.stop_scan(); open("comboio"), cm == x[0]))
	var sp := Control.new(); sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL; h.add_child(sp); h.add_child(lab("Seu nome", 20, Color(1, 1, 1, 0.65))); h.add_child(_campo("Motorista", G.set_.name, 20, func(t): G.set_.name = t; G.save_cfg())); body.add_child(h)
	if cm != "wifi" and Online.HOST == "":
		h = hb([lab("Endereço do servidor", 20, Color(1, 1, 1, 0.65)), _campo("IP ou domínio da VPS", G.set_.host, 80, func(t): G.set_.host = t.strip_edges(); G.save_cfg())]); h.get_child(1).size_flags_horizontal = Control.SIZE_EXPAND_FILL; body.add_child(h)
	call("_mp_" + cm, n, o)

func _mp_pub(_n: Net, o: Online) -> void:
	var rap := btn("Entrar rápido", func(): var m := o.melhor(); if not m.is_empty(): o.entra(m), true, 180); var res := lab("", 19, Color(1, 1, 1, 0.6)); res.size_flags_horizontal = Control.SIZE_EXPAND_FILL; res.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	body.add_child(hb([rap, btn("Mais jogadores", func(): ordem = 0; open("comboio"), ordem == 0), btn("Menor ping", func(): ordem = 1; open("comboio"), ordem == 1), res])); var l := vb([]); body.add_child(scroll(l)); var li := {}; var av := para(""); l.add_child(av)
	var fill := func():
		var v: Array = o.srv.duplicate(); var tot := 0
		v.sort_custom(func(a, b):
			var pa := o.ping_de(a.porta); var pb := o.ping_de(b.porta)
			if ordem == 1 and pa != pb: return pa < pb
			if a.n != b.n: return a.n > b.n
			if pa != pb and absi(pa - pb) > 15: return pa < pb
			return a.nome < b.nome)
		var vis := {}
		for k in v.size():
			var s: Dictionary = v[k]; var nm: String = s.nome; vis[nm] = true; tot += s.n
			if not li.has(nm):
				var t := lab(nm, 28, Color.WHITE, M.f_b); t.size_flags_horizontal = Control.SIZE_EXPAND_FILL; var q := lab("", 22); q.custom_minimum_size.x = 210; var g := lab("", 24, Color.WHITE, M.f_b); g.custom_minimum_size.x = 130
				var b := btn("Entrar", func(): for x in o.srv: if x.nome == nm: o.entra(x); return, true, 140); var c := card(hb([t, q, g, b])); l.add_child(c); li[nm] = [c, q, g, b]
			var e: Array = li[nm]; var ms := o.ping_de(s.porta); l.move_child(e[0], k + 1); e[1].text = "%d de %d jogadores" % [s.n, s.max]; e[2].text = "%d ms" % ms; e[2].add_theme_color_override("font_color", Color(0.45, 0.9, 0.5) if ms < 80 else (Y if ms < 160 else Color(1, 0.5, 0.4)))
			e[3].disabled = not s.ok or s.n >= s.max; e[3].text = ("Entrar" if s.n < s.max else "Lotado") if s.ok else "Atualize"
		for nm in li.keys(): if not vis.has(nm): li[nm][0].queue_free(); li.erase(nm)
		av.visible = v.is_empty(); av.text = "Procurando servidores..." if o.host() != "" else "Digite o endereço do servidor para ver a lista."; res.text = "%d jogadores em %d servidores" % [tot, v.size()] if v.size() > 0 else ""; rap.disabled = o.melhor().is_empty()
	fill.call(); o.lista.connect(fill); l.tree_exiting.connect(func(): o.lista.disconnect(fill); o.para()); o.busca()

func _mp_sala(_n: Net, o: Online) -> void:
	var id := _campo("ID da sala, ex.: COMBOIO7", G.set_.senha_id, 12, func(t): G.set_.senha_id = t; G.save_cfg()); var pw := _campo("Senha", senha, 32, func(t): senha = t); pw.secret = true
	var vai := func(criar: bool):
		var i: String = G.set_.senha_id.strip_edges().to_upper()
		if senha.length() < 3: G.say("A senha precisa ter pelo menos 3 caracteres", 2); return
		if not criar and i == "": G.say("Digite o ID da sala", 2); return
		if i != "" and (i.length() < 4 or RegEx.create_from_string("^[A-Z0-9]+$").search(i) == null): G.say("O ID precisa ter de 4 a 12 letras ou números", 2); return
		if criar: o.cria(i, senha)
		else: o.entra_sala(i, senha)
	var v := vb([lab("ID da sala", 20, Color(1, 1, 1, 0.65)), id, lab("Senha", 20, Color(1, 1, 1, 0.65)), hb([pw, btn("Mostrar", func(): pw.secret = not pw.secret, false, 120)]), hb([btn("Entrar na sala", func(): vai.call(false), true, 190), btn("Criar sala", func(): vai.call(true), false, 190)])]); pw.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var st := para("", 19); v.add_child(st); var fill := func(): st.text = "Servidor de salas no ar, ping %d ms." % o.ping_de(Online.SALAS) if o.ping_de(Online.SALAS) >= 0 else ("Procurando o servidor de salas..." if o.host() != "" else "")
	fill.call(); o.lista.connect(fill); v.tree_exiting.connect(func(): o.lista.disconnect(fill); o.para()); o.busca()
	var info := vb([lab("Como funciona", 24, Color.WHITE, M.f_b), para("Crie a sala com uma senha e passe o ID e a senha para os amigos. Se deixar o ID vazio, o jogo sorteia um."), para("Cabem até 15 motoristas. A sala fecha sozinha 10 minutos depois que todos saem.")]); body.add_child(hb([scroll(v), scroll(info)])); body.get_child(-1).size_flags_vertical = Control.SIZE_EXPAND_FILL

func _mp_wifi(n: Net, _o: Online) -> void:
	var left := vb([btn("Criar sala", func(): if n.host(): open("comboio"), true), para("Funciona sem internet. Quem estiver no mesmo Wi-Fi (ou no hotspot do seu celular) vê a sala na lista ao lado. Até 16 motoristas.", 18)]); var ip := LineEdit.new(); ip.placeholder_text = "Ou digite o IP, ex.: 192.168.0.10"; left.add_child(ip); left.add_child(btn("Entrar pelo IP", func(): n.join(ip.text); open("comboio"))); left.custom_minimum_size.x = 400
	var lst := vb([]); var L := vb([lab("Salas na sua rede", 24, Color.WHITE, M.f_b), lst]); var fill := func():
		for c in lst.get_children(): c.queue_free()
		if n.servers.is_empty(): lst.add_child(para("Procurando salas..."))
		for k in n.servers: var s = n.servers[k]; var kk: String = k; lst.add_child(card(hb([vb([lab("Sala de %s" % s.nome, 24, Color.WHITE, M.f_b), para("%d no comboio. %s" % [s.n, k], 18)]), btn("Entrar" if s.ok else "Versão diferente", func(): n.join(kk); open("comboio"), true, 130)])))
	fill.call(); n.servers_changed.connect(fill); lst.tree_exiting.connect(func(): n.servers_changed.disconnect(fill)); n.start_scan(); body.add_child(hb([scroll(left), scroll(L)])); body.get_child(-1).size_flags_vertical = Control.SIZE_EXPAND_FILL

func _na_sala(n: Net, o: Online) -> void:
	var left := vb([lab(n.status, 28, Color.WHITE, M.f_b)]); var sub := para("", 19); left.add_child(sub); var L := vb([]); var tit := lab("", 24, Color.WHITE, M.f_b); var lst := vb([]); L.add_child(tit); L.add_child(lst)
	if o.on and o.privado: left.add_child(btn("Copiar ID da sala", func(): DisplayServer.clipboard_set(o.sala); G.say("ID copiado: %s" % o.sala)))
	if main.playing: for i in Online.FRASES.size(): var ii: int = i; left.add_child(btn(Online.FRASES[i], func(): n.fala(ii); clear()))
	else: left.add_child(btn("Pegar a estrada", main.start, true))
	left.add_child(btn("Sair do servidor" if o.on else "Sair do comboio", func(): n.stop(); open("comboio")))
	var tm := Timer.new(); tm.wait_time = 1.0; tm.autostart = true; left.add_child(tm); var ver := func(): sub.text = ("Ping %d ms" % o.ping() if o.ping() >= 0 else "Medindo o ping...") if o.on else ("Endereço desta sala: %s" % ", ".join(n.local_ips().slice(0, 2)) if n.hosting else "")
	ver.call(); tm.timeout.connect(ver); if o.on: o.busca(); tm.tree_exiting.connect(o.para)
	var fill := func():
		for c in lst.get_children(): c.queue_free()
		tit.text = "%d jogadores" % (n.players.size() + 1) + (" de %d" % o.maxp if o.on else ""); lst.add_child(card(lab(G.set_.name + " (você)"))); var ids: Array = n.players.keys(); ids.sort_custom(func(a, b): return int(n.remotes.has(a)) > int(n.remotes.has(b)) if n.remotes.has(a) != n.remotes.has(b) else a < b)
		for id in ids:
			var r := hb([vb([lab(n.players[id].nome)])]); var ii: int = id; var perto: bool = n.remotes.has(id)
			if main.playing and ((o.on and o.privado) or (not o.on and perto)): r.add_child(btn("Ir até lá", func(): main.goto_remote(ii)))
			elif o.on and perto: r.add_child(lab("por perto", 18, Color(1, 1, 1, 0.55)))
			lst.add_child(card(r))
	fill.call(); n.roster.connect(fill); lst.tree_exiting.connect(func(): n.roster.disconnect(fill)); body.add_child(hb([scroll(left), scroll(L)])); body.get_child(-1).size_flags_vertical = Control.SIZE_EXPAND_FILL
func _opt(t: String, names: Array, cur: int, cb: Callable) -> Control:
	var h := hb([]); for i in names.size(): var ii := i; h.add_child(btn(names[i], func(): cb.call(ii); G.save_cfg(); G.apply_quality(); var y: int = body.get_child(0).scroll_vertical; open("ajustes"); (func(): body.get_child(0).scroll_vertical = y).call_deferred(), i == cur))
	var l := lab(t, 21, Color(1, 1, 1, 0.7)); l.custom_minimum_size.x = 210; return hb([l, h])
func _fx(t: String, k: String) -> Control: return _opt(t, ["Automático", "Ligado", "Desligado"], G.set_["fx_" + k], func(i): G.set_["fx_" + k] = i)
func _slider(t: String, k: String, mx := 1.0, mn := 0.0) -> Control: var s := HSlider.new(); s.min_value = mn; s.max_value = mx; s.step = 0.05; s.value = G.set_[k]; s.custom_minimum_size = Vector2(380, 44); s.value_changed.connect(func(v): G.set_[k] = v; G.save_cfg(); G.apply_quality()); var l := lab(t, 21, Color(1, 1, 1, 0.7)); l.custom_minimum_size.x = 210; return hb([l, s])
func _ajustes() -> void:
	var s: Dictionary = G.set_; var v := vb([_opt("Gráficos", ["Automático", "Mínimo", "Baixo", "Médio", "Alto", "Ultra"], 0 if s.q < 0 else G.ORDEM.find(int(s.q)) + 1, func(i): s.q = -1 if i == 0 else G.ORDEM[i - 1]; s.nivel = -1; main.recomeca()), _opt("Resolução dinâmica", ["Ligada", "Desligada"], 0 if s.auto else 1, func(i): s.auto = i == 0), _opt("Quadros por segundo", ["30", "60", "120"], {30: 0, 60: 1, 120: 2}.get(int(s.fps), 1), func(i): s.fps = [30, 60, 120][i]),
		_opt("Estilo de cor", ["Cinema", "Natural", "Vibrante", "Filme antigo"], s.cor, func(i): s.cor = i), _fx("Raios de sol", "rays"), _fx("Foco de câmera", "dof"), _fx("Desfoque de movimento", "mb"), _fx("Reflexos", "refl"), _fx("Brilho das luzes", "bloom"), _fx("Neblina com luz", "vol"), para("Ligar todos os efeitos em um aparelho modesto deixa o jogo mais lento. Neblina com luz só funciona no motor Máximo.", 17),
		_opt("Motor gráfico", ["Máximo", "Desempenho", "Compatível"], s.renderer, func(i): s.renderer = i; G.say("Feche e abra o jogo para trocar o motor gráfico", 1)), _opt("Direção", ["Volante", "Setas", "Inclinar o celular"], s.ctrl, func(i): s.ctrl = i; main.touch.layout()), _opt("Câmbio", ["Automático", "Manual"], int(s.manual), func(i): s.manual = i == 1), _opt("Mostrar FPS", ["Não", "Sim"], int(s.showfps), func(i): s.showfps = i == 1), _slider("Opacidade do HUD", "hud", 1.0, 0.25), _slider("Sensibilidade", "sens", 2.0, 0.3), _slider("Volume geral", "vol"), _slider("Rádio", "radio"),
		hb([btn("Rádio: próxima faixa", main.sfx.cycle), btn("Clima: sortear", func(): main.sky.weather([&"LIMPO", &"NUBLADO", &"CHUVA", &"TEMPESTADE", &"NEBLINA"][randi() % 5])), btn("Rebocar até a pista", func(): main.rescue(); clear())]), para("No modo Automático o jogo identifica o aparelho e, se ele engasgar, baixa a resolução e depois o nível até ficar fluido. Se 60 quadros não couberem, trava em 30 estáveis.", 17)]); body.add_child(scroll(v))
func result(r: Dictionary) -> void:
	clear(); panel = CenterContainer.new(); panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); root.add_child(panel); var c := card(vb([lab("Entrega feita", 40, Color.WHITE, M.f_b), para("%s em %s, %d km." % [r.cargo, r.to, r.km], 21), lab(G.brl(r.pay), 54, Y, M.f_b), para(("Chegou atrasado: desconto de 30%. " if r.late else "Dentro do prazo. ") + ("Carga intacta." if r.dmg < 0.01 else "Carga com %d%% de dano." % int(r.dmg * 100)) + (" Bônus de comboio: 10%." if r.conv else ""), 19), hb([btn("Seguir viagem", clear, false, 200), btn("Próximo frete", func(): open("fretes"), true, 200)])])); c.add_theme_stylebox_override("panel", sb(BG, 16, 34)); c.custom_minimum_size.x = 540; panel.add_child(c); main.sfx.one("cash", -4); c.scale = Vector2(0.8, 0.8); c.pivot_offset = Vector2(270, 160); create_tween().set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT).tween_property(c, "scale", Vector2.ONE, 0.45)

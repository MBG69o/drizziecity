class_name Quest extends Node
## Fretes (FSM) e campanha
signal updated
var main: Node
var fs := FSM.new()
var board := []
var board_city := -1
var prog := 0.0
var bump := 0.0
const CARGO := {t_graneleiro = [["Soja", 24], ["Milho", 23], ["Café em grão", 18], ["Arroz", 22]], t_frigo = [["Carne congelada", 19], ["Queijo minas", 14], ["Frutas do vale", 16], ["Açaí", 15]], t_bau = [["Eletrodomésticos", 11], ["Móveis", 9], ["Calçados", 8], ["Rapadura", 12]], t_container = [["Eletrônicos", 13], ["Peças de moto", 15], ["Exportação de celulose", 22]], t_tanque = [["Etanol", 22], ["Diesel S10", 23], ["Leite cru", 20]], t_cacamba = [["Brita", 25], ["Minério de ferro", 26], ["Areia", 24]]}
## tipo: entregas | cidade | estados | caminhao | item | km | dinheiro | comboio
const STORY := [
	["Primeira viagem", "Seu Tião te emprestou o Muriçoca. Faça uma entrega e mostre que leva jeito.", "entregas", 1, 3000],
	["Café na estrada", "Motorista cansado é perigo. Use um item do inventário durante a viagem.", "item", 1, 500],
	["Rota das capitais", "Conheça 3 estados diferentes ao volante.", "estados", 3, 6000],
	["Nome na praça", "Complete 5 entregas. As transportadoras vão lembrar de você.", "entregas", 5, 12000],
	["Caminhão próprio", "Junte dinheiro e compre um segundo caminhão numa concessionária.", "caminhao", 2, 15000],
	["Praia no retrovisor", "Leve o caminhão até Salvador e veja o farol.", "cidade", "Salvador", 12000],
	["Cristo de braços abertos", "Chegue ao Rio de Janeiro.", "cidade", "Rio de Janeiro", 12000],
	["Mil léguas", "Rode 3.000 km pelas estradas do Brasil.", "km", 3000, 25000],
	["Coração da selva", "Encare a BR-319 e chegue a Manaus.", "cidade", "Manaus", 40000],
	["Ponta a ponta", "Conheça 15 estados.", "estados", 15, 60000],
	["Lenda da estrada", "Complete 40 entregas.", "entregas", 40, 200000]]

func _ready() -> void:
	fs.add(&"LIVRE").add(&"COLETA").add(&"CARREGANDO", func(): prog = 0; main.cinema(true), _loading, func(): main.cinema(false)).add(&"TRANSITO").add(&"DESCARREGANDO", func(): prog = 0; main.cinema(true), _unloading, func(): main.cinema(false)).add(&"ENTREGUE"); fs.go(&"LIVRE"); fs.changed.connect(func(_a, _b): updated.emit())

func j() -> Dictionary: return G.p.job
func refresh(force := false) -> void:
	var t: Vector3 = main.truck.abs_pos(); var near: Dictionary = W.nearest_city(t.x, t.z)
	if near.id == board_city and not force and board.size() > 0: return
	board_city = near.id; board.clear(); var src := []; var dst := []
	for i in W.poi.size(): if W.poi[i][0] == 1: (src if W.poi[i][7] == near.id else dst).append(i)
	if src.is_empty():
		var bd := 1e18; var b := 0
		for i in dst: var d := Vector2(W.poi[i][1] - t.x, W.poi[i][2] - t.z).length(); if d < bd: bd = d; b = i
		src.append(b); dst.erase(b)
	var rng := RandomNumberGenerator.new(); rng.randomize(); var comp := _reach(src[0]); dst = dst.filter(func(i): return comp.has(W.edges[W.poi[i][5]].a)); dst.sort_custom(func(a, b): return _d(a, t) < _d(b, t)); var ns := dst.size(); var lv: int = G.p.level
	for i in mini(8, ns):
		var mx := clampi(6 + lv * 14, 8, ns); var to: int = dst[rng.randi_range(0 if i > 2 else 0, (mx if i > 1 else mini(8, ns)) - 1)]; var s: int = src[i % src.size()]; var tk: String = "t_" + Stream.company(s).tr; var c = CARGO[tk][rng.randi() % CARGO[tk].size()]; var km := _km(s, to)
		if km <= 5: continue
		var tons: float = c[1] * rng.randf_range(0.6, 1.0) * clampf(0.55 + lv * 0.08, 0.6, 1.0); var rate := rng.randf_range(5.8, 8.2) * (0.72 + tons / 48.0); board.append({s = s, to = to, tk = tk, cargo = c[0], tons = snappedf(tons, 0.5), km = km, pay = int(km * rate + 650), hours = snappedf(km / 38.0 + 2.5, 0.5), urgent = rng.randf() < 0.2, frag = tk in ["t_frigo", "t_container"]})
		if board[-1].urgent: board[-1].pay = int(board[-1].pay * 1.35); board[-1].hours = snappedf(board[-1].hours * 0.7, 0.5)
	updated.emit()
func _reach(p: int) -> Dictionary:
	var s := {}; var q := [W.edges[W.poi[p][5]].a]
	while q.size() > 0:
		var u = q.pop_back()
		if s.has(u): continue
		s[u] = 1
		for a in W.adj[u]: q.append(a[1])
	return s
func _d(i: int, t: Vector3) -> float: return Vector2(W.poi[i][1] - t.x, W.poi[i][2] - t.z).length_squared()
func _km(a: int, b: int) -> int: var pa = W.poi[a]; var pb = W.poi[b]; return int((W.route_len(W.route(W.edges[pa[5]].a, W.edges[pb[5]].b)) + 200) * 20 / 1000.0)
func city_of(pi: int) -> String: var p = W.poi[pi]; var c = W.cities[p[7]] if p[7] >= 0 else W.nearest_city(p[1], p[2]); return "%s - %s" % [c.n, c.uf]

func accept(o: Dictionary) -> void:
	if not j().is_empty(): G.say("Termine o frete atual primeiro", 2); return
	G.p.job = o.duplicate(); G.p.job["dmg"] = 0.0; G.p.job["left"] = o.hours; G.p.job["st"] = "COLETA"; fs.go(&"COLETA"); main.set_dest(o.s); G.say("Frete aceito! Vá até %s para carregar" % Stream.company(o.s).nm, 1); G.save()
func cancel() -> void:
	if j().is_empty(): return
	if fs.is_(&"TRANSITO"): G.p.money = maxf(0, G.p.money - 800); G.say("Frete cancelado. Multa de R$ 800", 2)
	_drop(); G.p.job = {}; main.clear_dest(); fs.go(&"LIVRE")
func _drop() -> void:
	var t: Truck = main.truck.detach()
	if t == null and is_instance_valid(main.loose): t = main.loose
	main.loose = null
	if t: get_tree().create_timer(25.0).timeout.connect(t.queue_free)

func resume() -> void:
	if j().is_empty(): fs.go(&"LIVRE"); return
	if j().st == "TRANSITO": main.spawn_trailer(j().tk, j().tons); fs.go(&"TRANSITO"); main.set_dest(j().to)
	else: fs.go(&"COLETA"); main.set_dest(j().s)

func _at(pi: int, r := 40.0) -> bool:
	var p = W.poi[pi]; var t: Vector3 = main.truck.abs_pos(); return Vector2(p[1] - t.x, p[2] - t.z).length() < r
func _process(dt: float) -> void:
	if not main.truck or not main.playing or main.ui.load_c: return
	var hr := dt / 75.0; fs.tick(dt); var sp := absf(main.truck.vf)
	if fs.is_(&"COLETA") and _at(j().s) and sp < 0.6: fs.go(&"CARREGANDO")
	elif fs.is_(&"TRANSITO"):
		j().left -= hr
		if _at(j().to) and sp < 0.6 and main.truck.trailer: fs.go(&"DESCARREGANDO")
	elif fs.is_(&"ENTREGUE") and fs.t > 4: fs.go(&"LIVRE")
	# campanha
	bump -= dt
	if bump <= 0:
		bump = 1.0; var u: String = W.uf_at(main.truck.abs_pos().x, main.truck.abs_pos().z)
		if u != "" and not G.p.visited.has(u): G.p.visited[u] = 1; G.say("Bem-vindo: %s (%d/27 estados)" % [u, G.p.visited.size()], 1)
		_story()
func _loading(dt: float) -> void:
	if prog == 0: main.spawn_trailer(j().tk, j().tons)
	prog += dt / 5.0
	if prog >= 1: j().st = "TRANSITO"; main.set_dest(j().to); fs.go(&"TRANSITO"); G.say("Carga pronta: %s, %.1f t. Destino: %s" % [j().cargo, j().tons, city_of(j().to)], 1); G.save()
func _unloading(dt: float) -> void:
	prog += dt / 5.0
	if prog >= 1:
		var o: Dictionary = j(); var pay: float = o.pay; var late: bool = o.left < 0; if late: pay *= 0.7
		pay *= 1.0 - o.dmg * 0.8; if G.count("amuleto") > 0: pay *= 1.05
		var conv := false
		for r in get_tree().get_nodes_in_group("remote"): if r.global_position.distance_to(main.truck.global_position) < 500: conv = true
		if conv: pay *= 1.1
		G.p.money += int(pay); G.p.done += 1; G.add_xp(int(120 + o.km * 0.7)); main.result({pay = int(pay), late = late, dmg = o.dmg, km = o.km, conv = conv, cargo = o.cargo, to = city_of(o.to)}); _drop(); G.p.job = {}; main.clear_dest(); fs.go(&"ENTREGUE"); board_city = -1; G.save()

func hit(f: float) -> void:
	if not j().is_empty() and fs.is_(&"TRANSITO"): j().dmg = minf(1, j().dmg + f * 0.012 * (0.4 if j().get("lona", false) else 1.0) * (1.5 if j().frag else 1.0))
func story_val() -> Array:
	if G.p.story >= STORY.size(): return [1, 1]
	var s = STORY[G.p.story]
	match s[2]:
		"entregas": return [G.p.done, s[3]]
		"estados": return [G.p.visited.size(), s[3]]
		"caminhao": return [G.p.trucks.size(), s[3]]
		"item": return [G.p.items_used, s[3]]
		"km": return [int(G.p.km), s[3]]
		"cidade": var t: Vector3 = main.truck.abs_pos(); for c in W.cities: if c.n == s[3]: return [int(Vector2(c.x - t.x, c.z - t.z).length() < c.r + 150), 1]
	return [0, 1]
func _story() -> void:
	if G.p.story >= STORY.size(): return
	var v := story_val()
	if v[0] >= v[1]: var s = STORY[G.p.story]; G.p.story += 1; G.p.money += s[4]; G.add_xp(400); G.say("Missão cumprida: %s  +%s" % [s[0], G.brl(s[4])], 1); updated.emit(); G.save()

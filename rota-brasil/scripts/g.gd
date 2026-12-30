extends Node
## Estado global: configuracoes, economia, inventario, salvamento, multiplicadores de qualidade
signal toast(msg: String, kind: int)
signal changed
const SAVE := "user://rota.save"
const PRESETS := [
	{rr = 0.0, rays = false, nm = "Baixo", leve = true, smap = 1024, lod = 3.0, scale = 0.6, shadow = 45.0, cas = 0, trees = 0.35, veg_near = 85.0, view = 620.0, ssao = false, ssr = false, vol = false, refl = 0, mb = 0, dof = 0, bloom = false, grass = 0.0, traffic = 7, peds = 0, lights = 3, post = false, msaa = 0, far = 3000.0},
	{rr = 130.0, rays = true, nm = "Médio", leve = false, smap = 2048, lod = 2.0, scale = 0.75, shadow = 110.0, cas = 1, trees = 0.6, veg_near = 130.0, view = 900.0, ssao = false, ssr = false, vol = false, refl = 200, mb = 1, dof = 1, bloom = true, grass = 0.35, traffic = 14, peds = 4, lights = 5, post = true, msaa = 0, far = 5000.0},
	{rr = 260.0, rays = true, nm = "Alto", leve = false, smap = 2048, lod = 1.5, scale = 0.85, shadow = 170.0, cas = 2, trees = 0.85, veg_near = 180.0, view = 1150.0, ssao = true, ssr = false, vol = true, refl = 320, mb = 2, dof = 2, bloom = true, grass = 0.7, traffic = 20, peds = 8, lights = 8, post = true, msaa = 0, far = 6500.0},
	{rr = 450.0, rays = true, nm = "Ultra", leve = false, smap = 2048, lod = 1.0, scale = 1.0, shadow = 240.0, cas = 2, trees = 1.0, veg_near = 240.0, view = 1400.0, ssao = true, ssr = true, vol = true, refl = 480, mb = 2, dof = 2, bloom = true, grass = 1.0, traffic = 28, peds = 12, lights = 12, post = true, msaa = 1, far = 8000.0},
	{rr = 0.0, rays = false, nm = "Mínimo", leve = true, smap = 512, lod = 5.0, scale = 0.5, shadow = 0.0, cas = 0, trees = 0.22, veg_near = 60.0, view = 520.0, ssao = false, ssr = false, vol = false, refl = 0, mb = 0, dof = 0, bloom = false, grass = 0.0, traffic = 5, peds = 0, lights = 2, post = false, msaa = 0, far = 2200.0}]
const ORDEM := [4, 0, 1, 2, 3]     # do mais leve ao mais pesado (o Minimo entrou depois, por isso fica no fim da tabela)
var set_ := {q = -1, auto = true, ctrl = 0, vol = 0.8, radio = 0.5, manual = false, sens = 1.0, name = "", fps = 60, showfps = false, renderer = 1, nivel = -1, lefthand = false, checked = false, hud = 0.95, host = "", senha_id = "", cor = 0, fx_rays = 0, fx_dof = 0, fx_mb = 0, fx_refl = 0, fx_bloom = 0, fx_vol = 0}   # fx_*: 0 automatico, 1 ligado, 2 desligado
var q: Dictionary = PRESETS[2]
var p := {}
var autotest := ""
const ITEMS := {
	cafe = {nm = "Café passado", d = "Recupera 25% da energia do motorista", v = 8, st = 10}, pf = {nm = "Prato feito", d = "Recupera 60% da energia", v = 28, st = 5}, galao = {nm = "Galão de diesel 40 L", d = "Abastece em qualquer lugar", v = 260, st = 4},
	kit = {nm = "Kit de ferramentas", d = "Conserta 30% dos danos na estrada", v = 900, st = 3}, estepe = {nm = "Estepe", d = "Troca um pneu gasto (+50%)", v = 1400, st = 2}, lona = {nm = "Lona reforçada", d = "Reduz dano à carga na próxima entrega", v = 450, st = 3}, tag = {nm = "Tag de pedágio", d = "Passa direto na cancela e paga metade", v = 1200, st = 1}, amuleto = {nm = "Fitinha do Bonfim", d = "Lembrança de Salvador. Dá sorte: +5% de frete", v = 60, st = 1}}

func new_profile() -> void:
	p = {money = 15000.0, xp = 0, level = 1, trucks = ["muricoca"], truck = "muricoca", color = {}, fuel = 1.0, dmg = 0.0, tire = 1.0, energy = 1.0, inv = {cafe = 2, galao = 1}, job = {}, story = 0, story_n = 0, visited = {}, x = 0.0, z = 0.0, yaw = 0.0, km = 0.0, done = 0, time = 7.5, up = {}, items_used = 0, started = false}

func _ready() -> void:
	new_profile()
	var f := ConfigFile.new()
	if f.load("user://config.cfg") == OK:
		for k in set_: set_[k] = f.get_value("s", k, set_[k])
	if set_.name == "": set_.name = "Motorista %d" % (randi() % 900 + 100)
	if FileAccess.file_exists(SAVE):
		var d = str_to_var(FileAccess.get_file_as_string(SAVE))
		if d is Dictionary:
			for k in d: p[k] = d[k]
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--t="): autotest = a.substr(4)
		if a.begins_with("--q="): set_.q = int(a.substr(4))
	_boot_guard(); apply_quality()

# Se a ultima abertura caiu antes de chegar ao menu, passa para um motor grafico mais leve
const BOOT := "user://abrindo.flag"
func _boot_guard() -> void:
	if autotest != "" or not OS.has_feature("mobile"): return
	if FileAccess.file_exists(BOOT) and set_.renderer < 2:
		set_.renderer += 1; set_.q = 4 if set_.renderer == 2 else -1; save_cfg(); boot_ok()
		OS.alert("O jogo não abriu na última vez. Ajustei os gráficos para este aparelho. Abra o jogo de novo.", "Rota Brasil"); get_tree().quit(); return
	var f := FileAccess.open(BOOT, FileAccess.WRITE); f.store_string("1"); f.close()
	if not set_.get("checked", false):   # primeira abertura: aparelhos modestos usam o motor Desempenho a partir da proxima
		set_["checked"] = true
		if ORDEM.find(detect()) >= 3: set_.renderer = 0   # o motor Maximo so entra em aparelho forte, na proxima abertura
		save_cfg()
func boot_ok() -> void:
	if FileAccess.file_exists(BOOT): DirAccess.remove_absolute(BOOT)

func detect() -> int:
	var nm := RenderingServer.get_video_adapter_name().to_lower(); var mem = OS.get_memory_info().get("physical", 0) / 1e9
	if RenderingServer.get_current_rendering_method() == "gl_compatibility": return 4 if mem > 0 and mem < 4.5 else 0
	if mem > 0 and mem < 3.3: return 4
	if nm.contains("adreno"):
		var r := RegEx.create_from_string("(\\d{3})").search(nm); var v := int(r.get_string()) if r else 600
		return 3 if v >= 830 or (v >= 750 and v < 800) else (2 if v >= 730 or v == 690 else (1 if v >= 640 else (0 if v >= 612 else 4)))
	if nm.contains("immortalis") or nm.contains("xclipse 9"): return 3 if mem > 10 else 2
	if nm.contains("mali"): return 2 if nm.contains("g715") or nm.contains("g720") or nm.contains("g725") else (1 if (nm.contains("g77") or nm.contains("g78") or nm.contains("g610") or nm.contains("g710") or nm.contains("g615")) and mem > 5 else (0 if mem > 4.5 else 4))
	if nm.contains("powervr"): return 0 if mem > 5 else 4
	return 2

## nivel automatico: o que a placa sugere, limitado pelo que ja se mostrou fluido neste aparelho
func auto_q() -> int: var d := detect(); return d if set_.nivel < 0 or ORDEM.find(set_.nivel) > ORDEM.find(d) else int(set_.nivel)
## nivel de qualidade + escolhas do jogador por efeito
func preset(i: int) -> void:
	q = PRESETS[i].duplicate(); var fwd := RenderingServer.get_current_rendering_method() == "forward_plus"
	Engine.max_physics_steps_per_frame = 3 if q.leve else 6   # sem bola de neve de fisica quando o quadro atrasa
	for k in ["rays", "bloom", "vol"]: if set_["fx_" + k] > 0: q[k] = set_["fx_" + k] == 1
	if set_.fx_dof > 0: q.dof = 2 if set_.fx_dof == 1 else 0
	if set_.fx_mb > 0: q.mb = maxi(q.mb, 1) if set_.fx_mb == 1 else 0
	if q.mb == 2 and not fwd: q.mb = 1
	if set_.fx_refl > 0: q.refl = maxi(q.refl, 200) if set_.fx_refl == 1 else 0; q.rr = maxf(q.rr, 130.0)
func apply_quality() -> void:
	preset(set_.q if set_.q >= 0 else auto_q()); Engine.max_fps = set_.fps
	AudioServer.set_bus_volume_db(0, linear_to_db(maxf(set_.vol, 0.001))); AudioServer.set_bus_volume_db(2, linear_to_db(maxf(set_.radio, 0.001))); changed.emit()

func save_cfg() -> void:
	var f := ConfigFile.new()
	for k in set_: f.set_value("s", k, set_[k])
	f.save("user://config.cfg")
	var o := ConfigFile.new(); var m: String = ["forward_plus", "mobile", "gl_compatibility"][set_.renderer]
	o.set_value("rendering", "renderer/rendering_method", m); o.set_value("rendering", "renderer/rendering_method.mobile", m); o.save("user://override.cfg")

func save() -> void:
	if autotest != "": return
	var f := FileAccess.open(SAVE, FileAccess.WRITE); f.store_string(var_to_str(p)); f.close()

func say(m: String, k := 0) -> void:
	toast.emit(m, k)
	if autotest != "": print("TOAST ", m)
func pay(v: float) -> bool:
	if p.money < v: say("Saldo insuficiente", 2); return false
	p.money -= v; changed.emit(); return true
func add_xp(v: int) -> void:
	p.xp += v
	while p.xp >= p.level * 1000: p.xp -= p.level * 1000; p.level += 1; say("Nível %d! Fretes melhores liberados" % p.level, 1)
	changed.emit()
func count(i: String) -> int: return p.inv.get(i, 0)
func give(i: String, k := 1) -> bool:
	if count(i) + k > ITEMS[i].st: say("Sem espaço para mais %s" % ITEMS[i].nm, 2); return false
	p.inv[i] = count(i) + k; changed.emit(); return true
func use(i: String) -> void:
	if count(i) <= 0: return
	match i:
		"cafe": p.energy = minf(1, p.energy + 0.25)
		"pf": p.energy = minf(1, p.energy + 0.6)
		"galao": p.fuel = minf(1, p.fuel + 0.08)
		"kit": p.dmg = maxf(0, p.dmg - 0.3)
		"estepe": p.tire = minf(1, p.tire + 0.5)
		"lona":
			if p.job.is_empty(): say("Use a lona com uma carga engatada", 2); return
			p.job["lona"] = true
		_: say("Esse item funciona sozinho, é só ter no inventário"); return
	p.inv[i] -= 1; p.items_used += 1
	if p.inv[i] <= 0: p.inv.erase(i)
	say("%s usado" % ITEMS[i].nm, 1); changed.emit()
func brl(v: float) -> String:
	var s := str(int(absf(v))); var o := ""
	for i in s.length():
		o += s[i]
		if (s.length() - i - 1) % 3 == 0 and i < s.length() - 1: o += "."
	return ("-" if v < 0 else "") + "R$ " + o

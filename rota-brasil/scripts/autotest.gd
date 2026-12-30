extends Node
## Testes automatizados: roteiro passado por -- --t=<nome>. So existe em desenvolvimento.
var m: Node
func _ready() -> void: m = get_parent(); _go.call_deferred()
func shot(n: String) -> void:
	# so desenha os quadros das fotos (teste sem GPU)
	get_viewport().disable_3d = false; m.hud.set_process(true); m.touch.set_process(true); m.hud.queue_redraw(); m.touch.queue_redraw()
	for i in (4 if G.q.vol else 5): await RenderingServer.frame_post_draw; print("  quadro ", i, " ", Time.get_ticks_msec())
	get_viewport().get_texture().get_image().save_png("%s/%s.png" % [OS.get_environment("SHOTS"), n]); print("SHOT ", n, " draw=", Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), " prim=", Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME), " t=", Time.get_ticks_msec())
	get_viewport().disable_3d = true; m.hud.set_process(false); m.touch.set_process(false)
func secs(s: float) -> void:
	for i in int(s * 60): await get_tree().physics_frame
func ready_world() -> void:
	var t0 := Time.get_ticks_msec()
	while not m.stream.ready_near or m.fs.is_(&"CARREGA"):
		await get_tree().process_frame
		if Engine.get_process_frames() % 4 == 1: print("  carga f", Engine.get_process_frames(), " ", Time.get_ticks_msec(), " terr ", m.stream.terr.size(), " det ", m.stream.det.size(), " jobs ", m.stream.jobs.size(), " vp ", m.sky.vp.render_target_update_mode)
	if m.ui.load_c == null: for c in m.ui.root.get_children(): c.visible = false
	print("mundo pronto em ms ", Time.get_ticks_msec() - t0)
func _go() -> void:
	if DisplayServer.get_name() != "headless": get_viewport().disable_3d = true; m.hud.set_process(false); m.touch.set_process(false)
	await ready_world()
	for step in G.autotest.split(","):
		print("PASSO ", step); var a := step.split(":")
		match a[0]:
			"shot": await shot(a[1])
			"wait": await secs(float(a[1]))
			"cam": m.cam_mode = int(a[1]); m.truck.rig.cockpit = m.cam_mode == 1
			"orb": m.orbit = Vector2(float(a[1]), float(a[2])); m.look_t = 999; m.dist = float(a[3]) if a.size() > 3 else 13.5
			"time": m.sky.time = float(a[1])
			"wx":
				m.sky.weather(StringName(a[1])); var g = {"TEMPESTADE": [1.0, 1.0, 1.0], "CHUVA": [0.9, 0.6, 1.0], "NUBLADO": [0.75, 0.0, 0.0], "LIMPO": [0.2, 0.0, 0.0], "NEBLINA": [0.6, 0.0, 0.3]}[a[1]]; Sky3D.rain = g[1]; Sky3D.wet = g[2]; m.sky.cover = g[0]
			"hud": m.hud.modulate.a = float(a[1]); m.touch.modulate.a = float(a[1]); m.ui.root.modulate.a = float(a[1])
			"nowait": pass
			"off":
				for n in ([m.hud] if a[1] == "hud" else ([m.touch] if a[1] == "touch" else ([m.traffic] if a[1] == "traffic" else ([m.sky] if a[1] == "sky" else ([m.truck.rig] + m.truck.rig.find_children("*", "", true, false) if a[1] == "rig" else []))))): n.set_process(false); n.set_physics_process(false)
			"sim": sim(float(a[1]), float(a[2]))
			"lights": m.truck.rig.lights = int(a[1])
			"gas": m.bot = true; m.truck.hand = false; m.truck.throttle = float(a[1]); m.truck.brake = float(a[2]) if a.size() > 2 else 0.0; m.truck.steer_in = float(a[3]) if a.size() > 3 else 0.0
			"trailer": m.spawn_trailer(a[1], float(a[2])); print("massa ", m.truck.mass_total())
			"tp": await m.teleport(Vector3(float(a[1]), 0, float(a[2])))
			"city":
				for c in W.cities:
					if c.n == a[1]: await m.teleport(Vector3(c.x + float(a[2]) if a.size() > 2 else c.x, 0, c.z + float(a[3]) if a.size() > 3 else c.z)); print(c.n, " ", c.x, " ", c.z)
				for c in m.ui.root.get_children(): c.visible = false
			"ui": m.ui.open(a[1])
			"clear": m.ui.clear()
			"pmv":   # vai ate o painel de LED mais perto: pmv:recuo:lado:altura
				var best = null; var bd := 1e12; var a0: Vector3 = m.truck.abs_pos()
				for e in W.edges:
					if e.a < 0 or e.t > 1: continue
					for i in range(84, e.n - 4, 130): var p: Vector3 = W.ppos(e, i); var d := p.distance_squared_to(a0); if d < bd and W.cities.all(func(c): return Vector2(p.x - c.x, p.z - c.z).length() > c.r + 60.0) and not m.stream._near_toll(W.edges.find(e), i): bd = d; best = [e, i]
				var pp: Vector3 = W.ppos(best[0], best[1]); var dd: Vector3 = (W.ppos(best[0], best[1] + 1) - pp).normalized(); await m.teleport(pp - dd * float(a[1])); await secs(0.5); m.set_process(false); m.cam.fov = 55
				m.cam.global_position = pp - W.origin - dd * float(a[1]) + Vector3(-dd.z, 0, dd.x) * float(a[2]) + Vector3(0, float(a[3]), 0); m.cam.look_at(pp - W.origin + Vector3(-dd.z, 0, dd.x) * 2.0 + Vector3(0, 5, 0)); print("STAT pmv ", sqrt(bd), " ", m.stream.find_children("*", "MeshInstance3D", true, false).filter(func(x): return x.material_override is ShaderMaterial and x.material_override.shader == M.sh("led")).size())
			"posto":
				var o = null
				for x in W.poi: if int(x[0]) == 0 and (o == null or Vector2(x[1] - m.truck.abs_pos().x, x[2] - m.truck.abs_pos().z).length() < Vector2(o[1] - m.truck.abs_pos().x, o[2] - m.truck.abs_pos().z).length()): o = x
				await poi_tp(o); await secs(0.5); var r: Node3D = m.stream.pois[W.poi.find(o)]; m.set_process(false); m.cam.fov = 55; m.cam.global_position = r.global_transform * Vector3(7, 3, -34); m.cam.look_at(r.global_transform * Vector3(0, 4.5, -8))
			"menu": m.to_title()
			"walk": m.toggle_walk(); await secs(1.5)
			"kind": m.swap(a[1])
			"stat": var t: Truck = m.truck; print("STAT v=%.1f km/h rpm=%d g=%d y=%.2f h=%.2f up=%.3f slip=%.2f pos=%s dmg=%.2f" % [t.vf * 3.6, t.rpm, t.gear, t.global_position.y, W.height_at(t.abs_pos().x, t.abs_pos().z), t.global_basis.y.y, t.slip, t.abs_pos(), G.p.dmg])
			"prof":
				for c in [null, m, m.sky, m.stream, m.traffic, m.hud, m.touch, m.ui, m.sfx, m.net, m.quest, m.truck, m.truck.rig]:
					if c: c.set_process(false); c.set_physics_process(false)
					for i in 3: await get_tree().process_frame
					var t0 := Time.get_ticks_usec(); for i in 4: await get_tree().process_frame
					print("PROF sem ", c, " ", (Time.get_ticks_usec() - t0) / 4000.0, " ms")
			"job": m.quest.refresh(); var o: Dictionary = m.quest.board[int(a[1])]; print("FRETE ", o); m.quest.accept(o)
			"pos": var o = W.poi[G.p.job.s if a[1] == "s" else G.p.job.to]; m.truck.linear_velocity = Vector3.ZERO; await poi_tp(o)
			"fs": print("STAT missao=", m.quest.fs.st, " job=", G.p.job.get("st", "-"), " reboque=", m.truck.trailer != null, " dinheiro=", G.p.money, " feitas=", G.p.done, " nivel=", G.p.level, " historia=", G.p.story, " painel=", m.ui.is_open())
			"host": G.set_.name = "Ana"; print("NET host ", m.net.host())
			"scan": G.set_.name = "Beto"; m.net.start_scan(); await secs(3); print("NET salas ", m.net.servers)
			"join":
				var ip: String = a[1] if a.size() > 1 else m.net.servers.keys()[0]; m.net.join(ip); await secs(2)
			"net":
				print("NET ativo=", m.net.active(), " jogadores=", m.net.players, " remotos=", m.net.remotes.size())
				for r in m.net.remotes.values(): print("NET carreta solta=", r.lk, " pos=", (r.lr.global_position + W.origin) if r.lr else "-", " minha=", (m.loose.global_position + W.origin) if is_instance_valid(m.loose) else "-", " pernas=", r.lr.legs_down if r.lr else "-", " solida=", r.lb.collision_layer if r.lb else "-")
				for r in m.net.remotes.values(): print("NET remoto pos=", r.global_position + W.origin, " eu=", m.truck.abs_pos(), " dist=", r.global_position.distance_to(m.truck.global_position), " rig=", r.rig.kind if r.rig else "-", " carreta=", r.tr != null if "tr" in r else "?")
			"near":
				var bd := 1e9; for c in m.traffic.cars: var d: float = c.pos.distance_to(m.truck.abs_pos()); if d < bd: bd = d; m.set_meta("nc", c)
				var c = m.get_meta("nc"); m.set_process(false); m.cam.global_position = c.n.global_transform * Vector3(4.5, 1.9, -7.5); m.cam.look_at(c.n.global_position + Vector3(0, 0.8, 0)); print("NET perto ", bd)
			"ped":
				print("NET pedestres ", m.traffic.peds.size()); if m.traffic.peds.size() > 0: var p = m.traffic.peds[0][0]; m.set_process(false); m.cam.global_position = p.global_transform * Vector3(1.6, 1.6, -3.2); m.cam.look_at(p.global_position + Vector3(0, 1, 0))
			"icon":
				m.set_process(false); var t: Transform3D = m.truck.global_transform; m.cam.global_position = t * Vector3(-3.9, 1.0, -9.6); m.cam.fov = 34; m.cam.look_at(t * Vector3(0.1, 2.0, -1.6)); m.sky.attrs.dof_blur_far_distance = 14.0; m.sky.attrs.dof_blur_far_transition = 30.0; m.sky.attrs.dof_blur_amount = 0.1; m.sky.pmat.set_shader_parameter("blur", 0.0)
			"load": m.ui.loading(true); m.hud.modulate.a = 0; m.touch.modulate.a = 0
			"play": m.set_process(true)
			"down", "up":   # dedo: down:indice:botao
				_touch(int(a[1]), m.touch.btn[a[2]].r.get_center() if m.touch.btn.has(a[2]) else m.touch.wc() + Vector2(0, -110), a[0] == "down"); await secs(0.15)
			"turn":   # gira o volante com o dedo: turn:indice:graus
				var o: Vector2 = m.touch.wc(); var prev := o + Vector2(0, -110)
				for i in 12:
					var ev := InputEventScreenDrag.new(); ev.index = int(a[1]); var np := o + Vector2(0, -110).rotated(deg_to_rad(float(a[2])) * (i + 1) / 12.0); ev.position = get_viewport().get_final_transform() * np; ev.relative = np - prev; prev = np; Input.parse_input_event(ev); await get_tree().physics_frame
			"tap":   # toca num botao da interface pelo texto
				var hitb: Button = null
				for b in m.ui.find_children("*", "Button", true, false): if b.is_visible_in_tree() and a[1] in b.text: hitb = b; break
				if hitb: _touch(0, hitb.get_global_rect().get_center(), true); await secs(0.1); _touch(0, hitb.get_global_rect().get_center(), false); await secs(0.5); print("STAT toque em ", a[1])
				else: print("STAT botao nao achado: ", a[1])
			"arm": await get_tree().process_frame; var rg = m.truck.rig; var dv = rg.driver; var iv = rg.global_transform.affine_inverse() * dv.sk.global_transform; print("STAT braco ", rg.kind, " ombro=", iv * (dv.G_.spine * (dv.rest.spine.affine_inverse() * dv.rest.armL.origin)), " cotovelo=", iv * dv.G_.foreL.origin, " punho=", rg.cab.hn[0].position, " cam=", rg.global_transform.affine_inverse() * m.cam.global_position)
			"sl": m.touch.slide = 1.0
			"dir": m.truck.dir = int(a[1]); m.truck.gear = 1; m.truck.hand = false
			"back":   # volta de re ate o pino
				m.bot = true; m.truck.dir = -1; m.truck.gear = 1; m.truck.hand = false; m.truck.steer_in = 0
				for i in 900:
					m.truck.throttle = 0.35 if m.truck.vf > -1.4 else 0.0; m.truck.brake = 0.0
					if is_instance_valid(m.loose):
						var p: Vector3 = m.truck.global_transform * Vector3(0, 1.2, -m.truck.m.fifth[1]); var q: Vector3 = m.loose.global_transform * Vector3(0, 1.2, 0)
						if (q - p).dot(m.truck.global_basis.z) < 0.7: print("STAT re encostou em ", i / 60.0, " s"); break
					await get_tree().physics_frame
				m.truck.throttle = 0.0; m.truck.brake = 1.0; await secs(1.5)
			"hs": print("STAT engate preso=", m.truck.trailer != null, " solta=", is_instance_valid(m.loose), " pode=", m.can_hitch(), " acao=", m.action, " v=%.2f" % m.truck.vf, " cam_y=%.2f up=%.3f" % [m.truck.global_position.y, m.truck.global_basis.y.y], (" car: dist=%.2f y=%.2f up=%.3f gelada=%s pernas=%.1f v=%.2f" % [(m.loose.global_position - m.truck.global_position).length(), m.loose.global_position.y, m.loose.global_basis.y.y, m.loose.freeze, m.loose.rig.legs_down, m.loose.linear_velocity.length()]) if is_instance_valid(m.loose) else "")
			"ts": print("STAT toque dome=%s aberta=%s/%.2f motor=%s diff=%s fm=%s cruz=%.1f carreta=%s pisca=%d gas=%.2f freio=%.2f volante=%.2f esterco=%.2f luz=%d cam=%d hand=%s dir=%d v=%.1f menu=%s fs=%s andando=%s dedos=%s pes=%s" % [m.truck.rig.cab.dome, m.touch.open, m.touch.slide, m.truck.on, m.truck.diff, m.truck.ebrake, m.cruise * 3.6, m.truck.trailer != null, m.truck.rig.blink, m.touch.gas, m.touch.brk, m.touch.wheel_a, m.truck.steer_in, m.truck.rig.lights, m.cam_mode, m.truck.hand, m.truck.dir, m.truck.vf * 3.6, m.menu_open(), m.fs.st, m.walking, m.touch.fing, m.walker.global_position if "walker" in m and m.walker else "-"])
			"eye": await get_tree().process_frame; var sn: Node3D = m.truck.rig.steer_n; var tr: Transform3D = m.truck.get_global_transform_interpolated(); print("STAT olho ", m.truck.rig.kind, " cam=", tr.affine_inverse() * m.cam.global_position, " volante=", m.truck.global_transform.affine_inverse() * sn.global_position, " rig=", m.truck.rig.position, " fov=", m.cam.fov)
			"off":
				var en: Environment = m.sky.env
				match a[1]:
					"vol": en.volumetric_fog_enabled = false
					"glow": en.glow_enabled = false
					"beam":
						for b in m.truck.rig.beams: b.scale = Vector3.ONE * 0.001
			"cars":
				for c in m.traffic.cars: print("NET carro ", c.fs.st, " v=%.1f d=%.0f off=%.1f e=%d %s" % [c.v, c.pos.distance_to(m.truck.abs_pos()), c.off, c.e, "caminhao" if c.rig else ""])
			"oh": G.set_.host = a[1]; G.set_.name = a[2] if a.size() > 2 else "Ana"
			"lst": m.net.on.busca(); await secs(5); print("NET lista ", m.net.on.srv.size(), " ", m.net.on.srv.map(func(s): return "%s %d/%d %dms" % [s.nome, s.n, s.max, m.net.on.ping_de(s.porta)]), " salas ", m.net.on.ping_de(Online.SALAS), " melhor ", m.net.on.melhor()); m.net.on.para()
			"pub": m.net.on.entra(m.net.on.melhor() if a[1] == "x" else {nome = a[1], porta = int(a[2])}); await secs(2.5); print("NET pub ", m.net.status, " on=", m.net.on.on, " ping=", m.net.on.ping())
			"cria": m.net.on.cria(a[1], a[2]); await secs(2); print("NET cria ", m.net.status, " on=", m.net.on.on, " id=", m.net.on.sala)
			"sala": m.net.on.entra_sala(a[1], a[2]); await secs(2); print("NET sala ", m.net.status, " on=", m.net.on.on)
			"onst": print("NET estado ", m.net.status, " on=", m.net.on.on, " ocupado=", m.net.on.ocupado(), " gente=", m.net.players.size(), " clima=", m.sky.fs.st, " hora=%.2f" % m.sky.time)
			"onde": m.net.on.onde(m.net.players.keys()[0]); await secs(6)
			"cm": m.ui.cm = a[1]
			"say": m.net.fala(0)
			"dest":
				for c in W.cities:
					if c.n == a[1]: m.set_city(c)
				print("NAV ", m.nav.size(), " ", m.navi, " resta ", m.nav_left)
			"lag": await lag(float(a[1]), float(a[2]) / 3.6)
			"auto": await auto(float(a[1]), float(a[2]) / 3.6)
			"q": G.preset(int(a[1])); G.changed.emit()
			"set": G.set_[a[1]] = int(a[2]); G.apply_quality()
			"env": m.sky.set_process(false); m.sky.env.set(a[1], str_to_var(a[2]))
	print("FIM"); get_tree().quit()

# piloto automatico: segue o GPS pela faixa da direita
func auto(t: float, vmax: float) -> void:
	m.bot = true; m.truck.hand = false; var n := int(t * 60); var worst := 1.0; var off := 0.0
	for i in n:
		var tk: Truck = m.truck; var a := tk.abs_pos(); var r: Dictionary = W.nearest_road(a.x, a.z, 200, true)
		if r.has("e") and m.nav.size() > 0:
			var e = W.edges[r.e]; var sg := 1
			for q in m.nav: if q[0] == r.e: sg = q[1]; break
			var L: float = W.elen(e); var s: float = (r.i + r.t) * 16.0; var la := 9.0 + absf(tk.vf) * 0.9; var tg := s + la * sg; var ed = e
			if (tg > L or tg < 0) and m.nav.size() > 1 and m.nav[0][0] == r.e: ed = W.edges[m.nav[1][0]]; var ov := tg - L if tg > L else -tg; sg = m.nav[1][1]; tg = ov if sg > 0 else W.elen(ed) - ov
			var al: Array = W.along(ed, clampf(tg, 0, W.elen(ed))); var d: Vector3 = al[1] * sg; var p: Vector3 = al[0] + Vector3(-d.z, 0, d.x) * (2.0 if ed.t != 1 else 4.6); var lc := tk.global_transform.affine_inverse() * (p - W.origin)
			var ang := atan2(-lc.x, -lc.z); tk.steer_in = clampf(ang * 2.4, -1, 1); var v := vmax * (1.0 - clampf(absf(ang) * 1.6, 0, 0.75)); tk.throttle = clampf((v - tk.vf) * 0.4, 0, 1); tk.brake = clampf((tk.vf - v - 1.5) * 0.25, 0, 1); off = maxf(off, r.d)
		worst = minf(worst, tk.global_basis.y.y); await get_tree().physics_frame
		if i % 600 == 599: print("STAT auto t=%d v=%.0f g=%d up=%.2f fora=%.1f y-h=%.2f carga=%s resta=%.0f dmg=%.2f carros=%d thr=%.2f st=%.2f F=%s dirt=%s hold=%s rpm=%d" % [i / 60, tk.vf * 3.6, tk.gear, worst, off, tk.global_position.y - W.height_at(tk.abs_pos().x, tk.abs_pos().z), G.p.job.get("st", "-"), m.nav_left, G.p.dmg, m.traffic.cars.size() if "cars" in m.traffic else -1, tk.throttle, tk.steer_in, tk.get_meta("F", 0), tk.dirt, tk.hand, tk.rpm]); off = 0

func poi_tp(o: Array) -> void:
	W.origin = Vector3(snappedf(o[1], 256), 0, snappedf(o[2], 256)); var tk: Truck = m.truck; var t = null
	if tk.trailer: t = [tk.trailer.rig.kind, tk.trailer.load_t]; tk.detach().queue_free()
	m.ui.loading(true); m.stream.shift(); m.traffic.reset(); tk.freeze = true; tk.place(Vector3(o[1] - W.origin.x, o[3] + 0.5, o[2] - W.origin.z), o[4]); m.stream.focus = tk.abs_pos(); m.stream.ready_near = false; m.stream.tick = 0
	while not m.stream.ready_near: await get_tree().process_frame
	tk.freeze = false; m.ui.loading(false)
	if t: m.spawn_trailer(t[0], t[1])
	m._route()

func _touch(i: int, p: Vector2, on: bool) -> void:
	var e := InputEventScreenTouch.new(); e.index = i; e.position = get_viewport().get_final_transform() * p; e.pressed = on; Input.parse_input_event(e)

# mede travadas: dirige pelo GPS e registra o tempo real de cada quadro
## aparelho de mentira: quadro = cpu + pixels * custo * peso do nivel; confere onde a regulagem automatica para
func sim(cpu: float, gpu: float) -> void:
	G.set_.q = -1; G.set_.nivel = -1; Engine.max_fps = 60; m.recomeca(); G.apply_quality(); var peso := [0.55, 1.0, 1.6, 2.2, 0.4]; var h := []; var f := 60.0; var t := 0.0; var tr := 0; var u := ""; var ba := 0.0
	while t < 150.0:
		var n: int = G.auto_q(); var sc: float = maxf(0.36, G.q.scale * m.auto_s); var ms: float = maxf(1000.0 / Engine.max_fps, maxf(cpu * (0.7 if G.q.leve else 1.0), gpu * peso[n] * sc * sc)); f = lerpf(f, 1000.0 / ms, 0.8); m.espera -= 0.7; m.subiu += 0.7; t += 0.7
		if m.espera <= 0.0: var o: float = m.auto_s; m.ajusta(f, Engine.max_fps); if o != m.auto_s: m.espera = 1.2
		var w := "%s %.2f lim%d" % [G.q.nm, sc, Engine.max_fps]
		if w != u: u = w; tr += 1; h.append("%.0fs %s %.0ffps" % [t, w, f]); ba = t
	print("STAT sim cpu=%.0f gpu=%.0f trocas=%d ultima=%.0fs final=%s %.0ffps | " % [cpu, gpu, tr, ba, u, f], h)

func lag(t: float, vmax: float) -> void:
	m.stream.prof = []; var fr := []; var fis := []; var ev := []; var go := [true]; var pf := [0]
	var mk := func(): pf[0] = Time.get_ticks_usec()
	get_tree().physics_frame.connect(mk)
	var f := func():
		var l := Time.get_ticks_usec(); var ne := 0
		while go[0]:
			await get_tree().process_frame
			if not go[0]: return
			var n := Time.get_ticks_usec(); fr.append(n - l); fis.append(n - pf[0] if pf[0] > l else 0); ev.append(m.stream.prof.slice(ne)); ne = m.stream.prof.size(); l = n
	f.call(); await auto(t, vmax); go[0] = false; get_tree().physics_frame.disconnect(mk); var o: Array = fr.duplicate(); o.sort(); var s := 0
	for x in o: s += x
	print("STAT lag quadros=%d media=%.2f p95=%.2f p99=%.2f max=%.2f acima8=%d acima16=%d ms" % [o.size(), s / 1000.0 / o.size(), o[int(o.size() * 0.95)] / 1000.0, o[int(o.size() * 0.99)] / 1000.0, o[-1] / 1000.0, o.filter(func(x): return x > 8000).size(), o.filter(func(x): return x > 16000).size()])
	var g := {}
	for p in m.stream.prof:
		var k: String = p[1] if p[1] is String else ("detalhe" if p[1] is Vector2i else ("capim" if p[1] is Vector4i else "relevo%d" % p[1].x)); if not g.has(k): g[k] = [0, 0, 0]
		g[k][0] += 1; g[k][1] += p[0]; g[k][2] = maxi(g[k][2], p[0])
	for k in g: print("STAT lag %s n=%d media=%.2f max=%.2f ms" % [k, g[k][0], g[k][1] / 1000.0 / g[k][0], g[k][2] / 1000.0])
	var ord := range(fr.size()); ord.sort_custom(func(a, b): return fr[a] > fr[b])
	for q in ord.slice(0, 14): print("STAT pico q=%d total=%.1f fisica=%.1f %s" % [q, fr[q] / 1000.0, fis[q] / 1000.0, ev[q].map(func(e): return "%s:%.1f" % [e[1], e[0] / 1000.0])])
	m.stream.prof = null

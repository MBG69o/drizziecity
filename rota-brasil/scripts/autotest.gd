extends Node
## Testes automatizados: roteiro passado por -- --t=<nome>. So existe em desenvolvimento.
var m: Node
func _ready() -> void: m = get_parent(); _go.call_deferred()
func shot(n: String) -> void:
	# so desenha os quadros das fotos (teste sem GPU)
	RenderingServer.render_loop_enabled = true; m.hud.set_process(true); m.touch.set_process(true); m.hud.queue_redraw(); m.touch.queue_redraw()
	for i in 6: await RenderingServer.frame_post_draw; print("  quadro ", i, " ", Time.get_ticks_msec())
	get_viewport().get_texture().get_image().save_png("%s/%s.png" % [OS.get_environment("SHOTS"), n]); print("SHOT ", n, " draw=", Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), " prim=", Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME), " t=", Time.get_ticks_msec())
	RenderingServer.render_loop_enabled = false; m.hud.set_process(false); m.touch.set_process(false)
func secs(s: float) -> void:
	for i in int(s * 60): await get_tree().physics_frame
func ready_world() -> void:
	var t0 := Time.get_ticks_msec()
	while not m.stream.ready_near or m.fs.is_(&"CARREGA"): await get_tree().process_frame
	if m.ui.load_c == null: for c in m.ui.root.get_children(): c.visible = false
	print("mundo pronto em ms ", Time.get_ticks_msec() - t0)
func _go() -> void:
	if DisplayServer.get_name() != "headless": RenderingServer.render_loop_enabled = false; m.hud.set_process(false); m.touch.set_process(false)
	await ready_world()
	for step in G.autotest.split(","):
		print("PASSO ", step); var a := step.split(":")
		match a[0]:
			"shot": await shot(a[1])
			"wait": await secs(float(a[1]))
			"cam": m.cam_mode = int(a[1]); m.truck.rig.cockpit = m.cam_mode == 1
			"orb": m.orbit = Vector2(float(a[1]), float(a[2])); m.look_t = 999; m.dist = float(a[3]) if a.size() > 3 else 13.5
			"time": m.sky.time = float(a[1])
			"wx": m.sky.weather(StringName(a[1]))
			"lights": m.truck.rig.lights = int(a[1])
			"gas": m.bot = true; m.truck.hand = false; m.truck.throttle = float(a[1]); m.truck.brake = float(a[2]) if a.size() > 2 else 0.0; m.truck.steer_in = float(a[3]) if a.size() > 3 else 0.0
			"trailer": m.spawn_trailer(a[1], float(a[2])); print("massa ", m.truck.mass_total())
			"tp": await m.teleport(Vector3(float(a[1]), 0, float(a[2])))
			"city":
				for c in W.cities: if c.n == a[1]: await m.teleport(Vector3(c.x, 0, c.z)); print(c.n, " ", c.x, " ", c.z)
			"ui": m.ui.open(a[1])
			"clear": m.ui.clear()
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
			"q": G.q = G.PRESETS[int(a[1])].duplicate(); G.changed.emit()
	print("FIM"); get_tree().quit()

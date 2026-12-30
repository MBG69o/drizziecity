class_name Sky3D extends Node3D
## Ceu HDRI com ciclo de dia, clima (FSM), sol com sombras suaves, neblina volumetrica, chuva, raios, luzes praticas, reflexo planar e pos-processamento
static var wet := 0.0
static var rain := 0.0
static var night := 0.0
var time := 7.5          # horas
var env := Environment.new()
var we := WorldEnvironment.new()
var sun := DirectionalLight3D.new()
var sky: ShaderMaterial
var fs := FSM.new()
var cover := 0.0
var bow := 0.0
var fogx := 0.0
var rp: GPUParticles3D
var cam: Camera3D
var stream: Stream
var pool: Array = []
var ltick := 0.0
var lamps_n := 0
var stick := 0.0
var vp: SubViewport
var rc: Camera3D
var mb: MotionBlurFX
var post: ColorRect
var pmat: ShaderMaterial
var flash := 0.0
var compat := RenderingServer.get_current_rendering_method() == "gl_compatibility"
var pano: ShaderMaterial
var lite := RenderingServer.get_current_rendering_method() != "forward_plus"
var hold := 240.0
var remote := false
var thunder := Callable()
var birds: MultiMeshInstance3D
var attrs := CameraAttributesPractical.new()
var est: int = G.set_.cor
var air: GPUParticles3D      # poeira dourada de dia, vaga-lumes a noite
var airm: StandardMaterial3D
var plo := Vector3.ZERO     # plano da pista para o reflexo
var pln := Vector3.UP
var plt := []
var ptick := 0.0

func _ready() -> void:
	physics_interpolation_mode = PHYSICS_INTERPOLATION_MODE_OFF
	sky = M.smat("sky"); for k in ["dawn", "noon", "sunset", "storm"]: sky.set_shader_parameter("s_" + k, load("res://assets/sky/%s.hdr" % k))
	var s := Sky.new(); s.sky_material = sky
	if compat: _mk_pano(); s.sky_material = pano
	s.radiance_size = Sky.RADIANCE_SIZE_128; s.process_mode = Sky.PROCESS_MODE_INCREMENTAL; env.sky = s; env.background_mode = Environment.BG_SKY; env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY; env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_AGX; env.tonemap_exposure = 1.15; env.tonemap_white = 8.0; env.adjustment_enabled = true; env.adjustment_contrast = 1.06; env.adjustment_saturation = 1.14; env.adjustment_color_correction = _lut(G.set_.cor)
	env.fog_enabled = true; env.fog_mode = Environment.FOG_MODE_EXPONENTIAL; env.fog_sky_affect = 0.0; env.fog_aerial_perspective = 0.55; env.fog_sun_scatter = 0.12
	env.glow_intensity = 0.55; env.glow_bloom = 0.04; env.glow_hdr_threshold = 1.15; env.glow_blend_mode = Environment.GLOW_BLEND_MODE_SCREEN; for i in 7: env.set_glow_level(i, [0, 0.6, 0.9, 1.0, 0.8, 0.5, 0.0 if lite else 0.2][i])   # o motor Desempenho nao tem o ultimo nivel em telas pequenas
	env.glow_hdr_luminance_cap = 5.0; env.ssao_radius = 1.4; env.ssao_intensity = 2.2; env.ssao_power = 1.5; env.ssr_max_steps = 40; env.ssr_fade_in = 0.1; env.ssr_fade_out = 1.6; env.volumetric_fog_density = 0.0; env.volumetric_fog_length = 90.0; env.volumetric_fog_anisotropy = 0.72; env.volumetric_fog_albedo = Color(0.9, 0.93, 1); env.volumetric_fog_sky_affect = 0.0; env.volumetric_fog_ambient_inject = 0.25
	we.environment = env; we.camera_attributes = attrs; add_child(we)
	sun.shadow_enabled = true; sun.light_angular_distance = 0.55; sun.directional_shadow_blend_splits = true; sun.shadow_blur = 1.4; sun.shadow_normal_bias = 1.4; sun.shadow_bias = 0.05; sun.directional_shadow_fade_start = 0.75; add_child(sun)
	rp = GPUParticles3D.new(); rp.amount = 2200; rp.lifetime = 0.75; rp.visibility_aabb = AABB(Vector3(-25, -25, -25), Vector3(50, 50, 50)); rp.emitting = false; rp.layers = 2; rp.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; var pm := ParticleProcessMaterial.new(); pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX; pm.emission_box_extents = Vector3(17, 3, 17); pm.direction = Vector3(0.12, -1, 0.05); pm.spread = 2; pm.initial_velocity_min = 19; pm.initial_velocity_max = 24; pm.gravity = Vector3.ZERO; rp.process_material = pm
	var q := QuadMesh.new(); q.size = Vector2(0.018, 0.62); var sm := StandardMaterial3D.new(); sm.albedo_color = Color(0.78, 0.84, 0.92, 0.33); sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; sm.shading_mode = BaseMaterial3D.SHADING_MODE_PER_VERTEX; sm.billboard_mode = BaseMaterial3D.BILLBOARD_FIXED_Y; q.material = sm; rp.draw_pass_1 = q; add_child(rp)
	fs.add(&"LIMPO").add(&"NUBLADO").add(&"CHUVA").add(&"TEMPESTADE").add(&"NEBLINA"); fs.go(&"LIMPO")
	for i in 12: var l := OmniLight3D.new(); l.light_color = Color(1, 0.76, 0.46); l.omni_range = 19; l.omni_attenuation = 1.1; l.visible = false; l.light_volumetric_fog_energy = 0.8; add_child(l); pool.append(l)
	vp = SubViewport.new(); vp.size = Vector2i(320, 180); vp.render_target_update_mode = SubViewport.UPDATE_DISABLED; vp.msaa_3d = Viewport.MSAA_DISABLED; vp.positional_shadow_atlas_size = 0; vp.use_hdr_2d = true; add_child(vp); rc = Camera3D.new(); rc.cull_mask = 1 | Stream.REFL_LAYER; rc.far = 5000; vp.add_child(rc)
	var renv := Environment.new(); renv.background_mode = Environment.BG_SKY; renv.sky = s; renv.ambient_light_source = Environment.AMBIENT_SOURCE_SKY; renv.tonemap_mode = Environment.TONE_MAPPER_LINEAR; renv.fog_enabled = true; renv.fog_sky_affect = 0.0; rc.environment = renv
	for m in [M.ocean, M.river, M.road]: m.set_shader_parameter("refl", vp.get_texture())
	_mk_air()
	birds = MultiMeshInstance3D.new(); var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_custom_data = true; mm.mesh = M.lib.bird; mm.instance_count = 26; for i in 26: mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * randf_range(0.7, 1.3)), Vector3(randf_range(-9, 9), randf_range(-5, 5), randf_range(-9, 9)))); mm.set_instance_custom_data(i, Color(i * 0.02 + randf() * 0.06, randf(), randf() * 0.4, 1 if i % 4 == 0 else 0))
	birds.multimesh = mm; birds.layers = 2; birds.custom_aabb = AABB(Vector3(-70, -20, -70), Vector3(140, 40, 140)); birds.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(birds)
	var cl := CanvasLayer.new(); cl.layer = -1; add_child(cl); post = ColorRect.new(); post.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); post.mouse_filter = Control.MOUSE_FILTER_IGNORE; pmat = M.smat("post"); post.material = pmat; cl.add_child(post)
	G.changed.connect(_quality); _quality()

## correcao de cor: tabela 3D por estilo (0 cinema, 1 natural, 2 vibrante, 3 filme antigo)
func _lut(est := 0) -> ImageTexture3D:
	var n := 17; var im: Array[Image] = []
	for b in n:
		var i := Image.create(n, n, false, Image.FORMAT_RGB8)
		for g in n:
			for r in n:
				var c := Vector3(r, g, b) / (n - 1.0); var l := c.dot(Vector3(0.299, 0.587, 0.114)); var s := (1 - l) * (1 - l) * l * 4.0; var h := l * l * (1 - l) * 4.0; var gray := Vector3(l, l, l)
				match est:
					0: c += Vector3(-0.022, 0.006, 0.022) * s + Vector3(0.032, 0.010, -0.026) * h; c = c.lerp(c * c * (Vector3(3, 3, 3) - c * 2.0), 0.18)
					2: c = gray + (c - gray) * 1.22; c = c.clamp(Vector3.ZERO, Vector3.ONE); c = c.lerp(c * c * (Vector3(3, 3, 3) - c * 2.0), 0.22)
					3: c = c.lerp(gray, 0.3); c = Vector3(0.055, 0.045, 0.06) + c * Vector3(0.93, 0.9, 0.82); c += Vector3(0.035, 0.012, -0.03) * h
				i.set_pixel(r, g, Color(clampf(c.x, 0, 1), clampf(c.y, 0, 1), clampf(c.z, 0, 1)))
		im.append(i)
	var t := ImageTexture3D.new(); t.create(Image.FORMAT_RGB8, n, n, n, false, im); return t

func _quality() -> void:
	var q: Dictionary = G.q; var fwd := RenderingServer.get_current_rendering_method() == "forward_plus"; env.ssao_enabled = q.ssao and fwd; env.ssr_enabled = q.ssr and fwd; env.volumetric_fog_enabled = q.vol and fwd; env.glow_enabled = q.bloom; sun.directional_shadow_mode = [DirectionalLight3D.SHADOW_ORTHOGONAL, DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS, DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS][q.cas]; sun.shadow_enabled = q.shadow > 0; RenderingServer.directional_shadow_atlas_set_size(q.smap, true); RenderingServer.directional_soft_shadow_filter_set_quality(RenderingServer.SHADOW_QUALITY_SOFT_VERY_LOW if q.leve else RenderingServer.SHADOW_QUALITY_SOFT_LOW); env.sky.radiance_size = Sky.RADIANCE_SIZE_64 if q.leve else Sky.RADIANCE_SIZE_128; get_tree().set_group("borrao", "visible", q.shadow <= 0); sun.directional_shadow_max_distance = q.shadow; post.visible = q.post or q.rays
	if est != G.set_.cor: est = G.set_.cor; env.adjustment_color_correction = _lut(est)
	attrs.dof_blur_far_enabled = q.dof == 2; attrs.dof_blur_far_distance = 420.0; attrs.dof_blur_far_transition = 900.0; attrs.dof_blur_amount = 0.045
	var v := get_viewport(); v.scaling_3d_scale = q.scale; v.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR if q.scale < 0.99 and not lite else Viewport.SCALING_3D_MODE_BILINEAR; v.msaa_3d = [Viewport.MSAA_DISABLED, Viewport.MSAA_2X][q.msaa]; v.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED if q.shadow <= 0 else Viewport.SCREEN_SPACE_AA_FXAA; v.mesh_lod_threshold = q.lod; v.use_debanding = not q.leve
	if q.refl > 0: vp.size = Vector2i(int(q.refl * 16 / 9.0), q.refl)
	var c: Compositor = null
	if q.mb == 2 and fwd: mb = MotionBlurFX.new(); c = Compositor.new(); c.compositor_effects = [mb]
	we.compositor = c; rp.amount = 350 if q.leve else (900 if q.lights < 6 else 2200); air.visible = not q.leve

func weather(n: StringName) -> void: fs.go(n); hold = randf_range(150, 330)

func _process(dt: float) -> void:
	if not cam or not stream: return
	time = fmod(time + dt / 75.0, 24.0); fs.tick(dt)   # 1 h de jogo = 75 s
	if fs.t > hold and not remote:
		var b: int = W.biome(stream.focus.x, stream.focus.z); var r := randf(); var wetp: float = [0.4, 0.2, 0.06, 0.3, 0.25, 0.25][b]
		if fs.is_(&"NUBLADO") and r < wetp * 2.0: weather(&"CHUVA" if randf() < 0.7 else &"TEMPESTADE")
		elif r < wetp: weather(&"NUBLADO")
		elif r > 0.93 and (time < 9 or time > 21) and b >= 3: weather(&"NEBLINA")
		else: weather(&"LIMPO")
	var tg = {&"LIMPO": [0.0, 0.0, 0.0], &"NUBLADO": [0.75, 0.0, 0.15], &"CHUVA": [1.0, 0.6, 0.5], &"TEMPESTADE": [1.0, 1.0, 0.8], &"NEBLINA": [0.45, 0.0, 3.2]}[fs.st]
	var orain := rain; cover = move_toward(cover, tg[0], dt * 0.06); rain = move_toward(rain, tg[1] if cover > 0.6 else 0.0, dt * 0.08); fogx = move_toward(fogx, tg[2], dt * 0.12); wet = move_toward(wet, 1.0 if rain > 0.1 else 0.0, dt * (0.05 if rain > 0.1 else 0.012))
	if orain > 0.2 and rain <= 0.2 and tg[1] == 0.0: bow = 1.0
	bow = move_toward(bow, 0.0, dt * 0.012)
	var ha := (time - 12.0) / 12.0 * PI; var el := cos(ha) * 1.05 + 0.12; var d := Vector3(sin(ha) * 1.0, el, 0.32).normalized(); night = smoothstep(0.06, -0.14, d.y)
	var day := smoothstep(-0.06, 0.14, d.y); var warm := 1.0 - smoothstep(0.05, 0.42, d.y); var moon := Vector3(-d.x, absf(d.y) + 0.35, -d.z).normalized(); var ld := d if day > 0.02 else moon
	sun.basis = Basis.looking_at(-ld, Vector3.UP if absf(ld.y) < 0.99 else Vector3.RIGHT); var sc := Color(1, 0.955, 0.88).lerp(Color(1, 0.56, 0.24), warm)
	if day > 0.02: sun.light_color = sc; sun.light_energy = 2.5 * day * (1.0 - cover * 0.86) + flash * 3
	if G.q.leve and G.q.shadow > 0: sun.shadow_enabled = day > 0.02 and cover < 0.9   # a noite e com ceu fechado a sombra quase nao aparece
	if day <= 0.02: sun.light_color = Color(0.5, 0.62, 0.95); sun.light_energy = 0.11 * night * (1 - cover * 0.8) + flash * 3
	if fs.is_(&"TEMPESTADE") and rain > 0.7 and randf() < dt * 0.13:
		flash = 1.0
		if thunder.is_valid(): thunder.call(randf_range(0.6, 3.0))
	if flash > 0.0: flash = maxf(0, flash - dt * (3.5 if randf() > 0.2 else -2.0))
	stick -= dt
	if stick <= 0.0 or flash > 0.05:
		stick = 1.5 if G.q.leve else 0.7; var low := smoothstep(0.5, 0.08, d.y); var am := time < 12.0; var cl := 1.0 - cover; sky.set_shader_parameter("w", Vector4(low * cl if am else 0.0, (1 - low) * cl, low * cl if not am else 0.0, cover * (1 + flash * 2))); sky.set_shader_parameter("night", clampf(night, 0, 0.985)); _pano(low, am); sky.set_shader_parameter("sun", d); sky.set_shader_parameter("rot", -atan2(d.x, -d.z) / TAU if low > 0.0 else 0.0); sky.set_shader_parameter("rainbow", bow * day * (0.3 + 0.7 * float(d.y < 0.75)))
		var hz := Color(0.62, 0.73, 0.86).lerp(Color(0.86, 0.6, 0.4), warm * 0.75).lerp(Color(0.44, 0.48, 0.52), cover).lerp(Color(0.012, 0.017, 0.032), night); sky.set_shader_parameter("haze", Vector3(hz.r, hz.g, hz.b)); env.fog_light_color = hz; env.fog_light_energy = 1.0; env.ambient_light_energy = lerpf(1.0, 1.6, night); rc.environment.fog_light_color = hz
		var b: int = W.biome(stream.focus.x, stream.focus.z); env.fog_density = 0.00017 + 0.0009 * rain + 0.0035 * maxf(0, fogx - 0.5) / 2.7 + (0.00012 if b == 0 else 0.0); rc.environment.fog_density = env.fog_density
		env.volumetric_fog_density = 0.0035 + 0.006 * low + 0.012 * rain + 0.02 * clampf(fogx - 1, 0, 1) + 0.006 * night; M.night_update(night); RenderingServer.global_shader_parameter_set("night", night)
		env.tonemap_exposure = lerpf(1.12, 1.7, night); env.adjustment_saturation = (1.0 if est == 1 else 1.14) * (1.0 - 0.14 * cover - 0.10 * night + 0.07 * low * cl); env.adjustment_contrast = (1.0 if est == 1 else 1.06) + 0.03 * low * cl - 0.03 * cover   # a cor acompanha a hora e o clima
		var vl := night > 0.5 and rain < 0.05 and lamps_n < 2; airm.albedo_color = Color(0.75, 1.0, 0.25, 1) * 3.5 if vl else Color(1.0, 0.86, 0.6, 1) * 0.55; air.emitting = rain < 0.05 and (vl or (day > 0.4 and cover < 0.5)); air.amount_ratio = 0.45 if vl else 0.35 + 0.65 * low
	RenderingServer.global_shader_parameter_set("wetness", wet); RenderingServer.global_shader_parameter_set("rain", rain); RenderingServer.global_shader_parameter_set("sun_dir", d); RenderingServer.global_shader_parameter_set("wind", Vector3(1, 0, 0.4) * (0.7 + 1.4 * rain + 0.3 * sin(time * 9)))
	rp.emitting = rain > 0.03; rp.amount_ratio = clampf(rain, 0.05, 1); rp.global_position = cam.global_position + Vector3(0, 9, 0) - cam.global_basis.z * 6
	air.global_position = cam.global_position + Vector3(0, 0.5, 0) - cam.global_basis.z * 11
	birds.visible = night < 0.4 and rain < 0.3; var bp := Vector3(snappedf(stream.focus.x, 600), 0, snappedf(stream.focus.z, 600)); birds.global_position = bp - W.origin + Vector3(0, maxf(W.raw_h(int((bp.x + W.half) / W.cell), int((bp.z + W.half) / W.cell)), 0) + 34, 0)
	_lamps(dt); _reflect(dt); _rays(ld, day, warm, sc)

## luzes praticas: as luminarias mais proximas ganham luz real
func _lamps(dt: float) -> void:
	ltick -= dt
	if ltick > 0: return
	ltick = 0.35; var n: int = G.q.lights; var c := []
	if night > 0.15 or cover > 0.95:
		var f = stream.focus - cam.global_basis.z * 18
		for l in stream.lamps: var dd: float = (l[0] - f).length_squared(); if dd < 12000.0: c.append([dd, l[0]])
		c.sort_custom(func(a, b): return a[0] < b[0])
	lamps_n = c.size()
	for i in pool.size():
		var l: OmniLight3D = pool[i]; l.visible = i < mini(n, c.size())
		if l.visible: l.global_position = c[i][1] - W.origin - Vector3(0, 0.4, 0); l.light_energy = 5.5 * maxf(night, 0.3) * smoothstep(12000.0, 6000.0, c[i][0])

## reflexo planar: camera espelhada no plano da agua ou da pista molhada, com eixo X invertido
func _reflect(dt: float) -> void:
	var c := cam.global_position; var agua: bool = G.q.refl > 0 and stream.water_d < 900.0 and c.y > stream.water_h; var pista := false
	if G.q.refl > 0 and G.q.rr > 0 and wet > 0.25 and (not agua or stream.water_d > 220.0):
		ptick -= dt
		if ptick <= 0.0:
			ptick = 0.15; var fw := -cam.global_basis.z; fw.y = 0; var p = stream.focus + fw.normalized() * 14.0; var r: Dictionary = W.nearest_road(p.x, p.z, 40.0); plt = []
			if r.d < 25.0: var d: Vector3 = W.along(W.edges[r.e], (r.i + r.t) * W.seg_step(W.edges[r.e]))[1]; var side := Vector3(-d.z, 0, d.x).normalized(); plt = [r.pos + Vector3(0, 0.03, 0), side.cross(d).normalized()]
		if plt.size() > 0:
			var o: Vector3 = plt[0] - W.origin; pista = (c - o).dot(plt[1]) > 0.3; var k := minf(1.0, dt * 7.0); var h := o.y + (Vector2(o.x - plo.x, o.z - plo.z).dot(Vector2(pln.x, pln.z)) / maxf(pln.y, 0.1))
			if plo == Vector3.ZERO or absf(h - plo.y) > 3.0: k = 1.0
			pln = pln.lerp(plt[1], k).normalized(); plo = Vector3(o.x, lerpf(h, o.y, k), o.z)
	var on := agua or pista; vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS if on else SubViewport.UPDATE_DISABLED
	for m in [M.ocean, M.river]: m.set_shader_parameter("use_refl", 1.0 if on and not pista else 0.0)
	M.road.set_shader_parameter("use_refl", 1.0 if pista else 0.0)
	if not on: return
	var t := cam.get_global_transform_interpolated() if cam.is_inside_tree() else cam.global_transform; var n := pln if pista else Vector3.UP; var q := plo if pista else Vector3(0, stream.water_h, 0); var R := func(v: Vector3): return v - n * 2.0 * v.dot(n)
	rc.cull_mask = Stream.REFL_LAYER | (3 if pista else 1); rc.far = G.q.rr if pista else 5000.0
	rc.global_transform = Transform3D(Basis(-R.call(t.basis.x), R.call(t.basis.y), R.call(t.basis.z)), t.origin - n * 2.0 * (t.origin - q).dot(n)); rc.fov = cam.fov; rc.near = 0.3; rc.keep_aspect = cam.keep_aspect
	for m in [M.terrain, M.road]: m.set_shader_parameter("refl_o", q); m.set_shader_parameter("refl_n", n)

## luz volumetrica em tela: funciona em qualquer aparelho, soma-se a neblina volumetrica nos niveis altos
func _rays(ld: Vector3, day: float, warm: float, sc: Color) -> void:
	var f := 0.0; var a := ld.dot(-cam.global_basis.z)
	if G.q.rays and day > 0.05 and a > 0.1: f = smoothstep(0.1, 0.55, a) * day * (1.0 - cover) * lerpf(0.45, 1.0, warm) * (0.7 if env.volumetric_fog_enabled else 1.0)
	pmat.set_shader_parameter("raios", f)
	if f > 0.0: pmat.set_shader_parameter("sol", cam.unproject_position(cam.global_position + ld * 500.0) / get_viewport().get_visible_rect().size); pmat.set_shader_parameter("raio_cor", Vector3(sc.r, sc.g, sc.b))

func _mk_air() -> void:
	air = GPUParticles3D.new(); air.amount = 90; air.lifetime = 6.0; air.preprocess = 3.0; air.visibility_aabb = AABB(Vector3(-22, -8, -22), Vector3(44, 16, 44)); air.layers = 2; air.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; air.fixed_fps = 30
	var p := ParticleProcessMaterial.new(); p.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX; p.emission_box_extents = Vector3(16, 3, 16); p.gravity = Vector3.ZERO; p.initial_velocity_min = 0.1; p.initial_velocity_max = 0.5; p.spread = 180; p.scale_min = 0.5; p.scale_max = 1.3; p.turbulence_enabled = true; p.turbulence_noise_strength = 0.6; p.turbulence_noise_scale = 2.0
	var gr := GradientTexture1D.new(); var g := Gradient.new(); g.set_color(0, Color(1, 1, 1, 0)); g.set_color(1, Color(1, 1, 1, 0)); g.add_point(0.25, Color.WHITE); g.add_point(0.45, Color(1, 1, 1, 0.25)); g.add_point(0.65, Color.WHITE); gr.gradient = g; p.color_ramp = gr; air.process_material = p
	airm = StandardMaterial3D.new(); airm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; airm.blend_mode = BaseMaterial3D.BLEND_MODE_ADD; airm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; airm.albedo_texture = M.glow; airm.vertex_color_use_as_albedo = true; airm.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES; airm.billboard_keep_scale = true; airm.distance_fade_mode = BaseMaterial3D.DISTANCE_FADE_PIXEL_ALPHA; airm.distance_fade_min_distance = 1.0; airm.distance_fade_max_distance = 3.0
	var q := QuadMesh.new(); q.size = Vector2(0.07, 0.07); q.material = airm; air.draw_pass_1 = q; add_child(air)

func _pano(low: float, am: bool) -> void:   # ceu simples do motor Compativel
	if pano == null: return
	var n := "storm" if cover > 0.6 else (("dawn" if am else "sunset") if low > 0.5 else "noon")
	if pano.get_meta("n", "") != n: pano.set_meta("n", n); pano.set_shader_parameter("pano", load("res://assets/sky/%s.hdr" % n))
	pano.set_shader_parameter("quente", 1.0 if n in ["dawn", "sunset"] else 0.0); pano.set_shader_parameter("night", night); pano.set_shader_parameter("rot", sky.get_shader_parameter("rot")); pano.set_shader_parameter("haze", sky.get_shader_parameter("haze"))
func _mk_pano() -> void:
	pano = M.smat("sky_lite"); for k in ["pano", "dia"]: pano.set_shader_parameter(k, load("res://assets/sky/noon.hdr"))

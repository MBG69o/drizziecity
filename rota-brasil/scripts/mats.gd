extends Node
## Biblioteca de materiais e malhas modulares
var lib := {}
var mats := {}
var macro: Texture2D
var borrao: StandardMaterial3D
func sombra(p: Node3D, larg: float, comp: float, z := 0.0) -> void:
	var n := MeshInstance3D.new(); var q := PlaneMesh.new(); q.size = Vector2(larg * 1.35, comp * 1.15); q.material = borrao; n.mesh = q; n.position = Vector3(0, 0.06, z); n.layers = 2; n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; n.visible = G.q.shadow <= 0; n.add_to_group("borrao"); p.add_child(n)
var terrain: ShaderMaterial
var road: ShaderMaterial
var ocean: ShaderMaterial
var river: ShaderMaterial
var facade: ShaderMaterial
var foliage: ShaderMaterial
var smoke: Texture2D
var glow: Texture2D
var f_ui: Font
var f_b: Font
var f_txt: Font
var f_sign: Font

## materiais que tem versao leve (sem refracao, relevo fino, salas nas janelas...) para celulares modestos
const LEVES := ["terrain", "road", "water", "facade", "wall", "foliage", "glass"]
var vivos := []
func troca() -> void:
	var v := []
	for x in vivos:
		var m = x[0].get_ref()
		if m: m.shader = sh(x[1]); v.append(x)
	vivos = v
func sh(n: String) -> Shader:
	var arq := n; var leve: bool = G.q.leve and n in LEVES
	if leve: n += "_leve"
	if _sh.has(n): return _sh[n]
	var r: Shader = load("res://shaders/%s.gdshader" % arq)
	if leve: var c := Shader.new(); c.code = r.code.replace("shader_type spatial;", "shader_type spatial;\n#define LEVE\n"); r = c
	if RenderingServer.get_current_rendering_method() == "gl_compatibility":   # motor Compativel: sem vento por vertice
		var c := Shader.new(); c.code = r.code.replace("global uniform vec3 wind;", "const vec3 wind=vec3(0.);").replace("global uniform vec3 world_off;", "const vec3 world_off=vec3(0.);").replace("global uniform vec3 sun_dir;", "const vec3 sun_dir=vec3(.4,.8,.3);").replace("*2.-1.,dz,1.)", "*2.-1.,dz*2.-1.,1.)").replace("*2.-1.,d2,1.)", "*2.-1.,d2*2.-1.,1.)"); r = c
	_sh[n] = r; return r
var _sh := {}
func smat(n: String, p := {}) -> ShaderMaterial:
	var m := ShaderMaterial.new(); m.shader = sh(n)
	if n in LEVES: vivos.append([weakref(m), n])
	for k in p: m.set_shader_parameter(k, p[k])
	return m
func std(c: Color, r := 0.7, m := 0.0, em := 0.0) -> StandardMaterial3D:
	var s := StandardMaterial3D.new(); s.albedo_color = c; s.roughness = r; s.metallic = m
	if em > 0.0: s.emission_enabled = true; s.emission = c; s.emission_energy_multiplier = em
	return s

func leather(c: Color, r: float, uv: float) -> StandardMaterial3D:
	var s := std(c, r); s.normal_enabled = true; s.normal_texture = load("res://assets/textures/leather_n.png"); s.normal_scale = 0.55; s.uv1_scale = Vector3(uv, uv, 1); return s
func screen_mat() -> StandardMaterial3D: var s := std(Color(0.02, 0.03, 0.03), 0.3); s.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; return s
func wood_mat() -> StandardMaterial3D:
	var s := std(Color(1, 1, 1), 0.22); s.albedo_texture = load("res://assets/textures/woodtrim.png"); s.uv1_scale = Vector3(2.2, 5, 1); s.clearcoat_enabled = true; s.clearcoat = 0.7; s.clearcoat_roughness = 0.08; return s
func _ready() -> void:
	G.changed.connect(troca); var T := "res://assets/textures/"
	macro = load(T + "foam_noise.png"); smoke = load(T + "smoke.png"); glow = load(T + "glow.png")
	f_ui = load("res://assets/fonts/barlow-condensed-latin-500-normal.woff2"); f_b = load("res://assets/fonts/barlow-condensed-latin-700-normal.woff2"); f_txt = load("res://assets/fonts/barlow-latin-500-normal.woff2"); f_sign = load("res://assets/fonts/overpass-latin-700-normal.woff2")
	var ta = load(T + "terrain_albedo.png"); var tn = load(T + "terrain_nrh.png"); var wa = load(T + "wall_albedo.png"); var wn = load(T + "wall_nrh.png")
	terrain = smat("terrain", {alb = ta, nrh = tn, macro = macro})
	road = smat("road", {alb = load(T + "asphalt_albedo.png"), nrh = load(T + "asphalt_nrh.png"), talb = ta, macro = macro})
	var nm = load(T + "water_normal.png")
	ocean = smat("water", {nm = nm, foam_t = macro, waves = 1.0}); river = smat("water", {nm = nm, foam_t = macro, flow = 1.0, deep = Color(0.10, 0.085, 0.04), shallow = Color(0.27, 0.21, 0.10), murk = 0.55})
	facade = smat("facade", {macro = macro}); foliage = smat("foliage", {tex = load(T + "foliage.png")})
	var wl := func(l: float, tint: Color, uv := 0.33, inst := 0.0, met := 0.0): return smat("wall", {alb = wa, nrh = wn, layer = l, tint = tint, uvs = uv, inst = inst, metal = met})
	mats = {
		plaster = wl.call(0.0, Color(1, 1, 1), 0.3, 1.0), brick = wl.call(1.0, Color(1, 1, 1), 0.5), roof = wl.call(2.0, Color(1, 1, 1), 0.45), cmetal = wl.call(3.0, Color(0.9, 0.93, 0.95), 0.4, 0.0, 1.0),
		concrete = wl.call(4.0, Color(0.95, 0.95, 0.93), 0.4), wood = wl.call(5.0, Color(1, 1, 1), 0.6), stone = wl.call(4.0, Color(1.1, 1.06, 0.98), 0.12), bark = wl.call(5.0, Color(0.62, 0.55, 0.5), 0.9),
		window = std(Color(0.03, 0.045, 0.055), 0.06, 0.4), dark = std(Color(0.03, 0.03, 0.033), 0.6), blue = std(Color(0.03, 0.2, 0.5), 0.45), yellow = std(Color(0.9, 0.62, 0.03), 0.5), white = std(Color(0.8, 0.8, 0.78), 0.55),
		red = std(Color(0.62, 0.04, 0.03), 0.45), green = std(Color(0.02, 0.3, 0.12), 0.5), lampglow = std(Color(1, 0.8, 0.52), 0.5, 0, 0.2), skin = std(Color(0.52, 0.33, 0.23), 0.55), shirt = std(Color(0.75, 0.75, 0.72), 0.85), jeans = std(Color(0.10, 0.15, 0.27), 0.9),
		hair = std(Color(0.035, 0.025, 0.02), 0.6), shoe = std(Color(0.05, 0.035, 0.03), 0.5), earth = std(Color(0.42, 0.2, 0.11), 0.95), screen = std(Color(0.15, 0.6, 0.7), 0.3, 0, 0.8), cactus = std(Color(0.16, 0.3, 0.13), 0.75), leaf = foliage,
		fur = smat("animal"), fur2 = smat("animal", {c1 = Color(0.36, 0.22, 0.12), c2 = Color(0.3, 0.18, 0.1), legh = 0.24}),
		chrome = std(Color(0.86, 0.87, 0.9), 0.09, 1.0), metal = std(Color(0.42, 0.43, 0.45), 0.42, 0.9), black = std(Color(0.022, 0.022, 0.025), 0.5), rubber = std(Color(0.02, 0.02, 0.02), 0.88), interior = std(Color(0.15, 0.14, 0.13), 0.82), fabric = std(Color(0.16, 0.13, 0.11), 0.95),
		glass = smat("glass"), plate = std(Color(0.85, 0.86, 0.88), 0.4), marker = std(Color(1, 0.45, 0.05), 0.3, 0, 0.4), head = std(Color(1, 0.96, 0.86), 0.08, 0.1, 0.25), tail = std(Color(0.55, 0.01, 0.01), 0.15, 0, 0.15), blink_l = std(Color(1, 0.36, 0), 0.2, 0, 0.05), blink_r = std(Color(1, 0.36, 0), 0.2, 0, 0.05), reverse = std(Color(0.85, 0.85, 0.85), 0.2), tarp = std(Color(0.05, 0.16, 0.1), 0.8), cluster = smat("cluster"),
		dash = leather(Color(0.085, 0.085, 0.09), 0.62, 9.0), seat = leather(Color(0.17, 0.12, 0.09), 0.55, 6.0), seat2 = leather(Color(0.07, 0.065, 0.065), 0.6, 6.0), rimm = leather(Color(0.028, 0.028, 0.03), 0.42, 14.0), trim = wood_mat(), nail = std(Color(0.70, 0.50, 0.43), 0.32), lcd = std(Color(0.05, 0.16, 0.2), 0.2, 0, 0.5), sw = std(Color(0.10, 0.105, 0.11), 0.45), swl = std(Color(0.75, 0.9, 1), 0.4, 0, 0.6), swr = std(Color(1, 0.12, 0.05), 0.4, 0, 0.8), swg = std(Color(0.12, 0.4, 0.18), 0.4, 0, 0.1), dome = std(Color(0.9, 0.88, 0.8), 0.3, 0, 0.02), valvy = std(Color(0.85, 0.6, 0.02), 0.35), valvr = std(Color(0.7, 0.03, 0.03), 0.3), tree = std(Color(0.04, 0.3, 0.1), 0.8), gps = screen_mat(),
		carpaint = smat("paint", {color = Color(0.6, 0.6, 0.62), macro = macro, drops = nm}), paint = smat("paint", {macro = macro, drops = nm}), paint2 = std(Color(0.78, 0.78, 0.76), 0.4)}
	for f in ["props", "buildings", "cars", "trees"]:
		var s: Node = load("res://assets/models/%s.glb" % f).instantiate(); _collect(s); s.free()
	var u := BoxMesh.new(); u.material = facade; lib["tower"] = u
	var pm := BoxMesh.new(); pm.material = mats.concrete; lib["ubox"] = pm
	lib["pmv"] = Led.portico()
	# sombra simples sob os veiculos quando a sombra do sol esta desligada
	var bg := Gradient.new(); bg.set_color(0, Color(0, 0, 0, 0.62)); bg.set_color(1, Color(0, 0, 0, 0)); bg.add_point(0.55, Color(0, 0, 0, 0.5)); var bt := GradientTexture2D.new(); bt.gradient = bg; bt.fill = GradientTexture2D.FILL_SQUARE; bt.fill_from = Vector2(0.5, 0.5); bt.fill_to = Vector2(1, 0.5); bt.width = 64; bt.height = 64
	borrao = StandardMaterial3D.new(); borrao.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; borrao.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; borrao.albedo_texture = bt; borrao.render_priority = -1
	# passaro
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for v in [Vector3(0, 0, -0.35), Vector3(0.75, 0, 0.05), Vector3(0, 0, 0.2), Vector3(0, 0, -0.35), Vector3(0, 0, 0.2), Vector3(-0.75, 0, 0.05), Vector3(-0.09, 0, 0.1), Vector3(0.09, 0, 0.1), Vector3(0, 0, 0.5)]: st.set_normal(Vector3.UP); st.add_vertex(v)
	var bm := st.commit(); bm.surface_set_material(0, smat("bird")); lib["bird"] = bm

func _collect(s: Node) -> void:
	for c in s.get_children(): _collect(c)
	if s is MeshInstance3D:
		lib[String(s.name)] = remat(s.mesh)

## veste um objeto com os materiais do jogo sem copiar a malha: todos os veiculos iguais dividem a mesma geometria
func veste(n: MeshInstance3D, over := {}) -> void:
	for i in n.mesh.get_surface_count():
		var o = n.mesh.surface_get_material(i); var k: String = o.resource_name if o else ""; var r = over.get(k, mats.get(k))
		if r: n.set_surface_override_material(i, r)

func remat(m: Mesh, over := {}) -> Mesh:
	for i in m.get_surface_count():
		var o = m.surface_get_material(i); var k: String = o.resource_name if o else ""
		var r = over.get(k, mats.get(k)); if r: m.surface_set_material(i, r)
	return m

func night_update(v: float) -> void:
	mats.lampglow.emission_energy_multiplier = 0.1 + 7.0 * v; mats.screen.emission_energy_multiplier = 0.5 + v

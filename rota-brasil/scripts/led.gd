class_name Led
## Paineis de LED: textura do texto e estrutura metalica geradas por codigo
const GL := {" ": "0000000000", "!": "00005F0000", "%": "2313086462", "(": "001C224100", ")": "0041221C00", "+": "08083E0808", ",": "0080703000", "-": "0808080808", ".": "0000606000", "/": "2010080402", ":": "0000140000",
	"0": "3E5149453E", "1": "00427F4000", "2": "7249494946", "3": "2141494D33", "4": "1814127F10", "5": "2745454539", "6": "3C4A494931", "7": "4121110907", "8": "3649494936", "9": "464949291E",
	"A": "7C1211127C", "B": "7F49494936", "C": "3E41414122", "D": "7F4141413E", "E": "7F49494941", "F": "7F09090901", "G": "3E41415173", "H": "7F0808087F", "I": "00417F4100", "J": "2040413F01", "K": "7F08142241", "L": "7F40404040", "M": "7F021C027F",
	"N": "7F0408107F", "O": "3E4141413E", "P": "7F09090906", "Q": "3E4151215E", "R": "7F09192946", "S": "2649494932", "T": "03017F0103", "U": "3F4040403F", "V": "1F2040201F", "W": "3F4038403F", "X": "6314081463", "Y": "0304780403", "Z": "6159494D43"}
const AC := {"Á": ["A", 0], "É": ["E", 0], "Í": ["I", 0], "Ó": ["O", 0], "Ú": ["U", 0], "À": ["A", 1], "Â": ["A", 2], "Ê": ["E", 2], "Ô": ["O", 2], "Ã": ["A", 3], "Õ": ["O", 3], "Ç": ["C", 4]}
const PT := [[[3, 0], [2, 1]], [[1, 0], [2, 1]], [[2, 0], [1, 1], [3, 1]], [[0, 1], [1, 0], [2, 1], [3, 0]], [[2, 10], [1, 11]]]
static var cache := {}
## texto -> imagem de 12 linhas, um pixel por LED. larg > 0 centraliza nessa largura
static func tex(t: String, larg := 0) -> ImageTexture:
	var key := "%s|%d" % [t, larg]
	if cache.has(key): return cache[key]
	if cache.size() > 60: cache.clear()
	t = t.to_upper(); var w := t.length() * 6 - 1; var W_ := larg if larg > 0 else w; var x0 := maxi(0, (W_ - w) / 2); var im := Image.create(W_, 12, false, Image.FORMAT_L8)
	var on := func(x: int, y: int): if x >= 0 and x < W_: im.set_pixel(x, y, Color.WHITE)
	for i in t.length():
		var c := t[i]; var a = AC.get(c); var x := x0 + i * 6
		if a: c = a[0]; for p in PT[a[1]]: on.call(x + p[0], p[1])
		var g: String = GL.get(c, GL["-"])
		for k in 5:
			var b := g.substr(k * 2, 2).hex_to_int()
			for y in 8: if b & (1 << y): on.call(x + k, 3 + y)
	im.generate_mipmaps(); var r := ImageTexture.create_from_image(im); cache[key] = r; return r
static func quad(fixo: String, rola: String, chuva: String, cols: int, ponto: float, linhas := 2) -> MeshInstance3D:
	var rows := 26 if linhas == 2 else 12; var m := QuadMesh.new(); m.size = Vector2(cols, rows) * ponto; var n := MeshInstance3D.new(); n.mesh = m; n.layers = 2; n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; n.visibility_range_end = 700.0
	n.material_override = M.smat("led", {fixo = tex(fixo, cols), rola = tex(rola), chuva = tex(chuva), grade = Vector2(cols, rows), linhas = float(linhas)}); return n
## barra de secao quadrada entre dois pontos
static func bar(st: SurfaceTool, a: Vector3, b: Vector3, w: float) -> void:
	var z := (b - a).normalized(); var x := (Vector3.UP if absf(z.y) < 0.9 else Vector3.RIGHT).cross(z).normalized() * w * 0.5; var y := z.cross(x).normalized() * w * 0.5
	for s in [[x, y], [y, -x], [-x, -y], [-y, x]]:
		var q := [a + s[0] - s[1], a + s[0] + s[1], b + s[0] + s[1], b + s[0] - s[1]]; st.set_normal(s[0].normalized())
		for i in [0, 2, 1, 0, 3, 2]: st.set_uv(Vector2(i, i)); st.add_vertex(q[i])
static func box(st: SurfaceTool, c: Vector3, s: Vector3) -> void:
	for ax in 3:
		for sg in [-1.0, 1.0]:
			var n := Vector3.ZERO; n[ax] = sg; var u := Vector3.ZERO; u[(ax + 1) % 3] = s[(ax + 1) % 3] * 0.5; var v := Vector3.ZERO; v[(ax + 2) % 3] = s[(ax + 2) % 3] * 0.5; var o := c + n * s[ax] * 0.5; st.set_normal(n)
			for p in ([[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]] if sg > 0 else [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]): st.set_uv(Vector2(p[0], p[1])); st.add_vertex(o + u * p[0] + v * p[1])
## semiportico trelicado: coluna na origem, braco para -x (sobre a pista), frente em +z
static func portico() -> ArrayMesh:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); var h := 0.42; var top := 8.9
	for x in [-h, h]: for z in [-h, h]: bar(st, Vector3(x, 0, z), Vector3(x, top, z), 0.13)
	var y := 0.4; var f := 1.0
	while y < top - 0.8:
		for z in [-h, h]: bar(st, Vector3(-h * f, y, z), Vector3(h * f, y + 0.85, z), 0.06)
		for x in [-h, h]: bar(st, Vector3(x, y, -h * f), Vector3(x, y + 0.85, h * f), 0.06)
		y += 0.85; f = -f
	for yy in [top - 1.0, top]: for z in [-h, h]: bar(st, Vector3(h, yy, z), Vector3(-10.4, yy, z), 0.11)
	var x := -h
	while x > -10.0:
		for z in [-h, h]: bar(st, Vector3(x, top - 1.0 if f > 0 else top, z), Vector3(x - 0.9, top if f > 0 else top - 1.0, z), 0.055)
		bar(st, Vector3(x, top, -h), Vector3(x, top, h), 0.055); x -= 0.9; f = -f
	box(st, Vector3(0, 0.12, 0), Vector3(1.5, 0.5, 1.5)); var m := st.commit(); m.surface_set_material(0, M.mats.metal)
	st = SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); box(st, Vector3(-6.0, 7.6, 0.72), Vector3(8.5, 2.85, 0.5)); box(st, Vector3(-6.0, 9.06, 1.12), Vector3(8.5, 0.07, 0.8)); st.commit(m); m.surface_set_material(1, M.mats.dark); return m

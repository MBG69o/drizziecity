class_name Stream extends Node3D
## Streaming do mundo: relevo em quadtree com LOD, rodovias, pontes, cidades modulares, vegetacao instanciada, agua.
const N := 32
const LEAF := 128.0
const MAXLV := 6
var terr := {}      # Vector3i(nivel,ix,iz) -> {node, body}
var want := {}
var det := {}       # Vector2i -> {node}
var jobs := {}
var results: Array = []
var mx := Mutex.new()
var idx: PackedInt32Array
var focus := Vector3.ZERO      # posicao absoluta da camera
var ready_near := false
var tick := 0.0
var node_cells := {}
var ocean: MeshInstance3D
var water_h := -1e4
var water_d := 1e9
var lamps: Array = []       # posicoes absolutas de luminarias proximas
var pois := {}
var arms := {}
var grass := {}
var _rng := RandomNumberGenerator.new()
const REFL_LAYER := 0x80000
const MIRROR := 0x40000     # agua e asfalto: usam o reflexo, entao ficam fora da camera espelhada

func _ready() -> void:
	for i in clampi(OS.get_processor_count() - 2, 2, 4): var t := Thread.new(); t.start(_worker, Thread.PRIORITY_LOW); workers.append(t)
	idx = PackedInt32Array(); var w := N + 1
	for j in N:
		for i in N:
			var a := j * w + i
			if (i + j) % 2 == 0: idx.append_array(PackedInt32Array([a, a + 1, a + w + 1, a, a + w + 1, a + w]))
			else: idx.append_array(PackedInt32Array([a, a + 1, a + w, a + 1, a + w + 1, a + w]))
	var b := w * w
	for s in 4:
		for i in N:
			var p: int; var q: int
			match s:
				0: p = i; q = i + 1
				1: p = N * w + i + 1; q = N * w + i
				2: p = (i + 1) * w; q = i * w
				_: p = i * w + N; q = (i + 1) * w + N
			var u := b + s * w + (i if s != 1 and s != 2 else i + 1); var v := b + s * w + (i + 1 if s != 1 and s != 2 else i)
			idx.append_array(PackedInt32Array([p, u, q, q, u, v]))
	for i in W.nodes.size():
		if W.adj[i].size() >= 3:
			var k := Vector2i(int(floor(W.nodes[i][0] / 256)), int(floor(W.nodes[i][1] / 256)))
			if not node_cells.has(k): node_cells[k] = []
			node_cells[k].append(i)
	_make_ocean()

func _make_ocean() -> void:
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); var rings := [0.0]; var r := 4.0
	while r < 9000.0: rings.append(r); r *= 1.11
	var S := 72
	for i in rings.size():
		for k in S + 1: var a := TAU * k / S; st.set_normal(Vector3.UP); st.set_uv2(Vector2.ZERO); st.add_vertex(Vector3(cos(a) * rings[i], 0, sin(a) * rings[i]))
	for i in rings.size() - 1:
		for k in S: var a := i * (S + 1) + k; var c := a + S + 1; st.add_index(a); st.add_index(a + 1); st.add_index(c + 1); st.add_index(a); st.add_index(c + 1); st.add_index(c)
	ocean = MeshInstance3D.new(); ocean.mesh = st.commit(); ocean.material_override = M.ocean; ocean.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; ocean.layers = MIRROR; ocean.extra_cull_margin = 200; add_child(ocean); ocean.top_level = true; ocean.visible = false

var prof = null       # medicao de travadas (so nos testes)
var passos := []      # montagem dos trechos em fatias: [chave, no, tarefa]
var volta := 0
var pend := []
var todo := []
var sem := Semaphore.new()
var workers := []
var quit := false
func shift() -> void: position = -W.origin

func _process(dt: float) -> void:
	tick -= dt
	if tick <= 0.0:
		tick = 0.25 if ready_near else 0.08; var tp := Time.get_ticks_usec(); _plan()
		if prof is Array: prof.append([Time.get_ticks_usec() - tp, "plan"])
	var t0 := Time.get_ticks_usec(); var budget := (1200 if G.q.leve else 2500) if ready_near else 60000; var limpos := 0
	while not passos.is_empty() and Time.get_ticks_usec() - t0 < budget:
		var ps = passos.pop_front()
		if not det.has(ps[0]) or not is_same(det[ps[0]].node, ps[1]): limpos += 1; continue
		var tq := Time.get_ticks_usec(); ps[2].call()
		if prof is Array: prof.append([Time.get_ticks_usec() - tq, "passo"])
	while Time.get_ticks_usec() - t0 < budget:
		mx.lock(); var r = results.pop_front() if results.size() > 0 else null; mx.unlock()
		if r == null: break
		var tp := Time.get_ticks_usec(); _finish(r)
		if prof is Array: prof.append([Time.get_ticks_usec() - tp, r[0]])
	var cap := (2 if G.q.leve else 3) if ready_near else maxi(4, OS.get_processor_count() + 1)
	while jobs.size() < cap and not pend.is_empty():
		var k = pend.pop_front()
		if jobs.has(k): continue
		if k is Vector3i: _run(k, _terrain.bind(k))
		else: _run(k, _detail.bind(k))
	ocean.global_position = Vector3(snappedf(focus.x - W.origin.x, 1.0), 0, snappedf(focus.z - W.origin.z, 1.0))

func _run(key, fn: Callable) -> void:
	jobs[key] = 1; mx.lock(); todo.append([key, fn]); mx.unlock(); sem.post()

# threads proprias: o WorkerThreadPool e usado pela compilacao de shaders e podia travar
func _worker() -> void:
	while true:
		sem.wait()
		if quit: return
		mx.lock(); var t = todo.pop_front() if not todo.is_empty() else null; mx.unlock()
		if t == null: continue
		var o = t[1].call(); mx.lock(); results.append([t[0], o]); mx.unlock()

func _plan() -> void:
	want.clear(); var far: float = G.q.far; var rs := LEAF * (1 << MAXLV)
	for ix in range(int(floor((focus.x - far) / rs)), int(floor((focus.x + far) / rs)) + 1):
		for iz in range(int(floor((focus.z - far) / rs)), int(floor((focus.z + far) / rs)) + 1): _split(MAXLV, ix, iz)
	var miss := []
	for k in want: if not terr.has(k): miss.append(k)
	for k in terr.keys():
		if not want.has(k):
			var cov := true
			for m in miss: if _overlap(k, m): cov = false; break
			if cov: terr[k].node.queue_free(); terr.erase(k)
	var c := Vector2i(int(floor(focus.x / 256)), int(floor(focus.z / 256))); var R := int(ceil(G.q.view / 256.0)); var dm := []
	for x in range(-R, R + 1):
		for z in range(-R, R + 1):
			var k := c + Vector2i(x, z); var d := Vector2((k.x + 0.5) * 256 - focus.x, (k.y + 0.5) * 256 - focus.z).length()
			if d < G.q.view and not det.has(k) and not jobs.has(k): dm.append([d, k])
	for k in det.keys():
		if Vector2((k.x + 0.5) * 256 - focus.x, (k.y + 0.5) * 256 - focus.z).length() > G.q.view + 300.0: _free_det(k)
	miss.sort_custom(func(a, b): return _td(a) < _td(b)); dm.sort_custom(func(a, b): return a[0] < b[0])
	var near_ok := true
	pend.clear()
	for m in miss:
		if _td(m) < 700.0: near_ok = false
		pend.append(m)
	var at := 0
	for d in dm:
		if d[0] < 420.0: near_ok = false
		pend.insert(mini(at, pend.size()), d[1]); at += 2   # intercala relevo e detalhe por distancia
	for k in det: if not det[k].pronto and Vector2((k.x + 0.5) * 256 - focus.x, (k.y + 0.5) * 256 - focus.z).length() < 420.0: near_ok = false
	for k in jobs:
		if (k is Vector2i and Vector2((k.x + 0.5) * 256 - focus.x, (k.y + 0.5) * 256 - focus.z).length() < 420.0): near_ok = false
	if near_ok and not ready_near and want.size() > 0: ready_near = true
	_plan_grass()
	volta += 1
	if volta % 3 == 0 or not ready_near: _agua()
# agua mais proxima (plano do reflexo) e oceano
func _agua() -> void:
	var sea := 1e9
	for r in [0.0, 300.0, 800.0, 1600.0, 3000.0, 5000.0]:
		for a in 10:
			var p = Vector2.from_angle(a * 0.628) * r; var i := int((focus.x + p.x + W.half) / W.cell); var j := int((focus.z + p.y + W.half) / W.cell)
			if W.raw_h(i, j) < -0.5: sea = minf(sea, r)
	ocean.visible = sea < 6000.0
	var rv: Dictionary = W.nearest_river(focus.x, focus.z)
	if rv.d < sea: water_h = rv.h; water_d = rv.d
	else: water_h = 0.0 if sea < 6000 else -1e4; water_d = sea
	for k in lamps.duplicate(): if k[1] != null and not det.has(k[1]): lamps.erase(k)

func _td(k: Vector3i) -> float:
	var s := LEAF * (1 << k.x); var x0 := k.y * s; var z0 := k.z * s; return Vector2(maxf(maxf(x0 - focus.x, focus.x - x0 - s), 0), maxf(maxf(z0 - focus.z, focus.z - z0 - s), 0)).length()
func _split(l: int, ix: int, iz: int) -> void:
	var k := Vector3i(l, ix, iz); var s := LEAF * (1 << l); var d := _td(k)
	if d > G.q.far: return
	if l > 0 and d < s * 0.95:
		for a in 2:
			for b in 2: _split(l - 1, ix * 2 + a, iz * 2 + b)
	else: want[k] = 1
func _overlap(a: Vector3i, b: Vector3i) -> bool:
	if a.x < b.x: var t := a; a = b; b = t
	var d := a.x - b.x; return (b.y >> d) == a.y and (b.z >> d) == a.z

# ---------------------------------------------------------------- relevo (thread)
func _terrain(k: Vector3i) -> Dictionary:
	var size := LEAF * (1 << k.x); var st := size / N; var x0 := k.y * size; var z0 := k.z * size; var g: Dictionary = W.grid(x0 - st, z0 - st, st, N + 2); var H: PackedFloat32Array = g.h; var gw := N + 3; var w := N + 1
	var V := PackedVector3Array(); var Nn := PackedVector3Array(); var C := PackedColorArray(); var U := PackedVector2Array(); V.resize(w * w + 4 * w); Nn.resize(V.size()); C.resize(V.size()); U.resize(V.size())
	var sink := 0.0 if k.x == 0 else (0.35 if k.x == 1 else 0.9 * k.x)
	for j in w:
		for i in w:
			var q := (j + 1) * gw + i + 1; var h := H[q]; var v := j * w + i; var x := x0 + i * st; var z := z0 + j * st
			V[v] = Vector3(i * st, h - sink, j * st); Nn[v] = Vector3(H[q - 1] - H[q + 1], 2 * st, H[q - gw] - H[q + gw]).normalized()
			var b: int = W.biome(x, z); var fm: int = W.farm(x, z, b); var c := Color(0, 0, 0, 0); var u := Vector2.ZERO
			match b:
				0: c = Color(0.55, 0, 0.1, 0); u.x = 0.6
				1: c = Color(0.35, 0.65, 0.22, 0)
				2: c = Color(0.02, 0.55, 0.6, 0.08)
				3: c = Color(0.9, 0.08, 0.05, 0); u.x = 0.35
				4: c = Color(1, 0.18, 0, 0)
				_: c = Color(0.8, 0.25, 0.1, 0)
			if fm == 1 or fm == 2: c = Color(0.1, 0, 0.1, 0); u = Vector2(0, 1)
			elif fm == 3: c = Color(0.95, 0.25, 0.03, 0); u.x = 0
			if h < 3.4: var t := smoothstep(3.4, 1.6, h); c = c.lerp(Color(0, 0, 0, 1), t); u *= 1 - t
			C[v] = c; U[v] = u
	for s in 4:
		for i in w:
			var o := [i, N * w + i, i * w, i * w + N][s] as int; var v := w * w + s * w + i; V[v] = V[o] - Vector3(0, st * 0.6 + 1.0, 0); Nn[v] = Nn[o]; C[v] = C[o]; U[v] = U[o]
	var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = V; a[Mesh.ARRAY_NORMAL] = Nn; a[Mesh.ARRAY_COLOR] = C; a[Mesh.ARRAY_TEX_UV2] = U; a[Mesh.ARRAY_INDEX] = idx
	var out := {t = 0, a = a}
	if k.x == 0:
		var hm := PackedFloat32Array(); hm.resize(w * w)
		for i in w * w: hm[i] = V[i].y / st
		out["hm"] = hm
	return out

func _finish(r: Array) -> void:
	var k = r[0]; var o: Dictionary = r[1]; jobs.erase(k)
	if o.t == 0:
		if not want.has(k): return
		var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, o.a, [], {}, Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS * 0); m.surface_set_material(0, M.terrain)
		var n := MeshInstance3D.new(); n.mesh = m; var s = LEAF * (1 << k.x); n.position = Vector3(k.y * s, 0, k.z * s); n.layers = 1; n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if k.x < 2 else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(n)
		if o.has("hm"):
			var b := StaticBody3D.new(); var cs := CollisionShape3D.new(); var hs := HeightMapShape3D.new(); hs.map_width = N + 1; hs.map_depth = N + 1; hs.map_data = o.hm; cs.shape = hs; cs.scale = Vector3.ONE * 4.0; cs.position = Vector3(s / 2, 0, s / 2); b.collision_layer = 1; b.collision_mask = 0; b.add_child(cs); b.set_meta("terra", true); n.add_child(b)
		terr[k] = {node = n}
	elif o.t == 1: _finish_det(k, o)
	else: _finish_grass(k, o)

# ---------------------------------------------------------------- rodovias, cidades, vegetacao (thread)
class Surf:
	var v := PackedVector3Array(); var n := PackedVector3Array(); var uv := PackedVector2Array(); var u2 := PackedVector2Array(); var c := PackedColorArray(); var i := PackedInt32Array()
	func arr() -> Array:
		var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_NORMAL] = n; a[Mesh.ARRAY_TEX_UV] = uv; a[Mesh.ARRAY_TEX_UV2] = u2; a[Mesh.ARRAY_COLOR] = c; a[Mesh.ARRAY_INDEX] = i; return a

func _put(mm: Dictionary, k: String, b: Basis, o: Vector3, c := Color(0, 0, 0, 0)) -> void:
	if not mm.has(k): mm[k] = PackedFloat32Array()
	mm[k].append_array(PackedFloat32Array([b.x.x, b.y.x, b.z.x, o.x, b.x.y, b.y.y, b.z.y, o.y, b.x.z, b.y.z, b.z.z, o.z, c.r, c.g, c.b, c.a]))

func _strip(s: Surf, prof: Array, p: Vector3, d: Vector3, y: float, hw: float, ty: float, fade: float, first: bool) -> void:
	var r := Vector3(-d.z, 0, d.x).normalized(); var k := s.v.size(); var c := prof.size()
	for q in prof:
		s.v.append(p + r * q[0] + Vector3(0, q[1], 0)); s.n.append((r * q[2] + Vector3.UP * q[3]).normalized()); s.uv.append(Vector2(q[0], y)); s.u2.append(Vector2(hw, ty)); s.c.append(Color(fade, 1, 1))
	if not first:
		for j in c - 1: var a := k - c + j; s.i.append_array(PackedInt32Array([a, k + j + 1, a + 1, a, k + j, k + j + 1]))

func _detail(k: Vector2i) -> Dictionary:
	var ox := k.x * 256.0; var oz := k.y * 256.0; var O := Vector3(ox, 0, oz); var road := Surf.new(); var con := Surf.new(); var mm := {}; var boxes := []; var signs := []; var lampp := []; var rng := RandomNumberGenerator.new(); rng.seed = hash(k)
	var g: Dictionary = W.grid(ox, oz, 8.0, 32, true); var H: PackedFloat32Array = g.h; var RD: PackedFloat32Array = g.rd; var WM: PackedByteArray = g.wm
	var segs := []   # segmentos vizinhos [ax,az,bx,bz,hw,edge]
	for cx in range(k.x - 1, k.x + 2):
		for cz in range(k.y - 1, k.y + 2):
			var rr = W.cells.get(Vector2i(cx, cz))
			if rr:
				for q in range(0, rr.size(), 3):
					var e = W.edges[rr[q]]
					for i in range(rr[q + 1], mini(rr[q + 2], e.n - 2) + 1): var p: int = (e.o + i) * 3; segs.append([W.pts[p] - ox, W.pts[p + 2] - oz, W.pts[p + 3] - ox, W.pts[p + 5] - oz, W.HW[e.t], rr[q]])
	var cts := []
	for c in W.cities_near(ox - 60, oz - 60, ox + 316, oz + 316): cts.append(W.cities[c])
	var incity := func(x: float, z: float, mg := 0.0):
		for c in cts: if Vector2(x - c.x, z - c.z).length() < c.r + mg: return c
		return null
	var hat := func(x: float, z: float) -> float:
		var fx := clampf(x / 8.0, 0, 31.99); var fz := clampf(z / 8.0, 0, 31.99); var i := int(fx); var j := int(fz); fx -= i; fz -= j; var a := j * 33 + i
		return lerpf(lerpf(H[a], H[a + 1], fx), lerpf(H[a + 33], H[a + 34], fx), fz)
	var other := func(x: float, z: float, ed: int) -> float:
		var b := 1e9
		for s in segs:
			if s[5] == ed: continue
			var dx: float = s[2] - s[0]; var dz: float = s[3] - s[1]; var t := clampf(((x - s[0]) * dx + (z - s[1]) * dz) / maxf(dx * dx + dz * dz, 1e-6), 0, 1); b = minf(b, Vector2(x - s[0] - dx * t, z - s[1] - dz * t).length() - s[4])
		return b
	var mypoi = W.poi_cells.get(k, [])
	var rr = W.cells.get(k)
	if rr:
		for q in range(0, rr.size(), 3):
			var ei: int = rr[q]; var e = W.edges[ei]; var hw: float = W.HW[e.t]; var i0: int = rr[q + 1]; var i1: int = mini(rr[q + 2] + 1, e.n - 1); var stp: float = W.seg_step(e); var street: bool = e.a < 0; var first := true; var lty: int = e.t; var cfirst := true
			var bias: float = (ei % 7) * 0.004 if not street else (-0.035 if e.t == 2 else -0.05)
			for i in range(i0, i1 + 1):
				var P: Vector3 = W.ppos(e, i) - O; var d: Vector3 = (W.ppos(e, i + 1) - W.ppos(e, i - 1)).normalized(); var r := Vector3(-d.z, 0, d.x).normalized(); var br := W.bridge[e.o + i] > 0; var fade := 1.0; var len_: float = (e.n - 1) * stp; var ss := i * stp
				if not street:
					if W.adj[e.a].size() >= 3: fade = minf(fade, smoothstep(12.0, 30.0, ss))
					if W.adj[e.b].size() >= 3: fade = minf(fade, smoothstep(12.0, 30.0, len_ - ss))
				P.y += bias; var prof: Array
				if street:
					var mid: Vector3 = (W.ppos(e, i) + W.ppos(e, i + 1)) * 0.5 - O; var mid0: Vector3 = (W.ppos(e, i) + W.ppos(e, i - 1)) * 0.5 - O
					var cr: bool = i < i1 and other.call(mid.x, mid.z, ei) < 4.6; var cr0: bool = i > i0 and other.call(mid0.x, mid0.z, ei) < 4.6
					var flat := [[-hw - 2.6, -0.4, -1, 1], [-hw - 0.5, -0.02, 0, 1], [-hw, 0, 0, 1], [0, 0.03, 0, 1], [hw, 0, 0, 1], [hw + 0.5, -0.02, 0, 1], [hw + 2.6, -0.4, 1, 1]]; var walk := [[-hw - 2.6, 0.16, 0, 1], [-hw - 0.06, 0.16, 0, 1], [-hw, 0, 0, 1], [0, 0.03, 0, 1], [hw, 0, 0, 1], [hw + 0.06, 0.16, 0, 1], [hw + 2.6, 0.16, 0, 1]]
					# calcada interrompida no cruzamento: duplica a secao
					if i > i0: _strip(road, flat if cr0 else walk, P, d, ss, hw, e.t, 0.0 if cr0 else 1.0, first); first = false
					if i < i1: _strip(road, flat if cr else walk, P, d, ss, hw, e.t, 0.0 if cr else 1.0, true); first = false
					if i < i1 and not cr: _city_seg(e, ei, i, mid, d, r, hw, k, O, mm, boxes, lampp, other, incity, hat, mypoi)
				else:
					prof = [[-hw - 5.5, -1.25, -0.3, 1], [-hw - 1.3, -0.1, -0.1, 1], [-hw, 0, 0, 1], [0, 0.07, 0, 1], [hw, 0, 0, 1], [hw + 1.3, -0.1, 0.1, 1], [hw + 5.5, -1.25, 0.3, 1]]
					if br: prof = [[-hw - 1.0, 0.0, 0, 1], [-hw - 0.5, 0, 0, 1], [-hw, 0, 0, 1], [0, 0.07, 0, 1], [hw, 0, 0, 1], [hw + 0.5, 0, 0, 1], [hw + 1.0, 0.0, 0, 1]]
					var ty: int = 0 if e.t == 3 and incity.call(P.x + ox, P.z + oz, 20.0) != null else e.t   # trecho urbano asfaltado
					if not first and ty != lty: _strip(road, prof, P, d, ss, hw, lty, fade, false); first = true
					lty = ty; _strip(road, prof, P, d, ss, hw, ty, fade, first); first = false
					if i < i1:
						var P2: Vector3 = W.ppos(e, i + 1) - O; var mid := (P + P2) * 0.5; var L := (P2 - P).length(); var bs := Basis(d, Vector3.UP, r) # x=ao longo
						var b2 := W.bridge[e.o + i + 1] > 0; var emb := false
						if br or b2:
							for sd in [-1.0, 1.0]:
								var a := con.v.size(); var q0 = P + r * sd * (hw + 1.0); var q1 = P2 + r * sd * (hw + 1.0); var dn := Vector3(0, -1.5, 0)
								for v in [q0, q1, q1 + dn, q0 + dn]: con.v.append(v); con.n.append(r * sd); con.uv.append(Vector2(0, v.y)); con.u2.append(Vector2.ZERO); con.c.append(Color.WHITE)
								con.i.append_array(PackedInt32Array([a, a + 1, a + 2, a, a + 2, a + 3] if sd > 0 else [a, a + 2, a + 1, a, a + 3, a + 2]))
							var a := con.v.size()
							for v in [P - r * (hw + 1), P + r * (hw + 1), P2 + r * (hw + 1), P2 - r * (hw + 1)]: con.v.append(v - Vector3(0, 1.5, 0)); con.n.append(Vector3.DOWN); con.uv.append(Vector2(v.x, v.z)); con.u2.append(Vector2.ZERO); con.c.append(Color.WHITE)
							con.i.append_array(PackedInt32Array([a, a + 2, a + 1, a, a + 3, a + 2]))
							if i % 2 == 0: for sd in [-0.6, 0.6]: _put(mm, "ubox", Basis(d * 1.6, Vector3.UP * 26.0, r * 1.6), P + r * sd * hw - Vector3(0, 14.4, 0))
						else:
							var hx: Vector3 = mid + r * (hw + 13); var hy: Vector3 = mid - r * (hw + 13); emb = (hx.x > 0 and hx.x < 256 and hx.z > 0 and hx.z < 256 and mid.y - hat.call(hx.x, hx.z) > 3.4) or (hy.x > 0 and hy.x < 256 and hy.z > 0 and hy.z < 256 and mid.y - hat.call(hy.x, hy.z) > 3.4)
						var openp := false
						for pi in mypoi: if W.poi[pi][5] == ei and absf(W.poi[pi][6] - i - 0.5) < 5.0: openp = true
						if (br or b2 or emb) and not openp and fade > 0.9 and e.t != 3:
							for sd in [-1.0, 1.0]:
								for z in 4:
									var t := (z + 0.5) / 4.0; var o = P.lerp(P2, t) + r * sd * (hw + 0.75); _put(mm, "jersey" if br or b2 else "rail", Basis(d * (L / 16.0), Vector3.UP, r) if sd > 0 else Basis(-d * (L / 16.0), Vector3.UP, -r), o)
								boxes.append([mid + r * sd * (hw + 0.85) + Vector3(0, 0.45, 0), Vector3(L + 0.3, 1.1, 0.35), atan2(-d.z, d.x), asin(d.y)])
						if e.t == 1 and fade > 0.95 and incity.call(mid.x + ox, mid.z + oz) == null and not _near_toll(ei, i):
							for z in 4: _put(mm, "jersey", Basis(d * (L / 16.0), Vector3.UP, r), P.lerp(P2, (z + 0.5) / 4.0) + Vector3(0, 0.05, 0))
							boxes.append([mid + Vector3(0, 0.45, 0), Vector3(L + 0.2, 0.95, 0.5), atan2(-d.z, d.x), asin(d.y)])
						var ic = incity.call(mid.x + ox, mid.z + oz, 30.0)
						if ic:
							if i % 2 == 0 and not br:
								var sd := 1.0 if i % 4 == 0 else -1.0; var lp := P + r * sd * (hw + 1.6)
								if other.call(lp.x, lp.z, ei) > 1.0: _put(mm, "lamp", Basis(d * sd, Vector3.UP, r * sd), lp); lampp.append(lp + Vector3(0, 8.4, 0) - r * sd * 2.4)
							if not br: _city_seg(e, ei, i, mid, d, r, hw, k, O, mm, boxes, lampp, other, incity, hat, mypoi)
						elif not br and e.t != 3:
							if i % 3 == 0:
								var lp := P + r * (hw + 9.0)
								if lp.x > 0 and lp.x < 256 and lp.z > 0 and lp.z < 256 and other.call(lp.x, lp.z, ei) > 2: _put(mm, "pole", Basis(r, Vector3.UP, -d), Vector3(lp.x, hat.call(lp.x, lp.z) - 0.2, lp.z)); boxes.append([lp + Vector3(0, 3, 0), Vector3(0.3, 9, 0.3), 0.0, 0.0])
							var turn: float = (W.ppos(e, i + 3) - W.ppos(e, i + 1)).normalized().signed_angle_to((W.ppos(e, i) - W.ppos(e, i - 2)).normalized(), Vector3.UP)
							if absf(turn) > 0.32 and i % 5 == 0: _put(mm, "sign_curve", Basis(r, Vector3.UP, d), P + r * (hw + 2.0) - Vector3(0, 0.2, 0))
							if i % 60 == 20: _put(mm, "sign_speed", Basis(r, Vector3.UP, d), P + r * (hw + 2.0) - Vector3(0, 0.2, 0)); signs.append([P + r * (hw + 2.0) + Vector3(0, 2.1, 0) + d * -0.1, -d, "110" if e.t == 1 else "80", 0])
							if i % 100 == 50: signs.append([P + r * (hw + 3.4) - Vector3(0, 0.3, 0), -d, "%s\nkm %d" % [e.nm, int(ss * 20 / 1000.0)], 1]); _put(mm, "sign_green", Basis(r, Vector3.UP, d), P + r * (hw + 3.4) - Vector3(0, 0.3, 0))
							if i % 130 == 84 and e.t <= 1 and fade > 0.95 and not _near_toll(ei, i):
								var c0 := P + r * (hw + 2.4); _put(mm, "pmv", Basis(r, Vector3.UP, -d), c0 - Vector3(0, 0.3, 0)); boxes.append([c0 + Vector3(0, 3, 0), Vector3(1.1, 7, 1.1), atan2(-d.z, d.x), 0.0]); signs.append([c0 - r * 6.0 + Vector3(0, 7.3, 0) - d * 0.99, -d, "%s KM %d" % [e.nm, int(ss * 20 / 1000.0)], 4, ei + i])
							for fw in [true, false]:
								var rem := len_ - ss if fw else ss; var nn: int = e.b if fw else e.a
								if W.adj[nn].size() >= 3 and absf(rem - 130.0) < 8.1 and len_ > 420.0:
									var tx := ""; var from: int = e.a if fw else e.b
									for a in W.adj[nn]:
										if a[0] == ei: continue
										var nc: Dictionary = W.next_city(a[0], W.edges[a[0]].a == nn)
										if not nc.is_empty(): tx += "%s  %s  %d km\n" % [W.edges[a[0]].nm.left(6) if W.edges[a[0]].nm.begins_with("BR") or W.edges[a[0]].nm.begins_with("SP") else W.edges[a[0]].uf, nc.c.n, int(nc.d * 20 / 1000.0)]
									if tx != "": var sg := 1.0 if fw else -1.0; _put(mm, "gantry", Basis(r * sg, Vector3.UP, d * sg), P); signs.append([P + Vector3(0, 6.7, 0) + r * sg * (hw * 0.5), -d * sg, tx.strip_edges(), 2])
							if i % 47 == 11 and e.t != 3: _put(mm, "billboard", Basis(r, Vector3.UP, d).rotated(Vector3.UP, 0.25), Vector3(P.x, 0, P.z) + r * (hw + 22) + Vector3(0, hat.call(clampf((P + r * (hw + 22)).x, 0, 255), clampf((P + r * (hw + 22)).z, 0, 255)), 0)); signs.append([Vector3(P.x, hat.call(clampf((P + r * (hw + 22)).x, 0, 255), clampf((P + r * (hw + 22)).z, 0, 255)) + 6.6, P.z) + r * (hw + 22) - d.rotated(Vector3.UP, 0.25) * 0.3, -d.rotated(Vector3.UP, 0.25), ADS[ei % ADS.size()], 3])
							if emb == false and e.t != 1 and W.farm(P.x + ox, P.z + oz, W.biome(P.x + ox, P.z + oz)) == 3:
								for sd in [-1.0, 1.0]:
									for z in 4:
										var o = P.lerp(P2, (z + 0.5) / 4.0) + r * sd * (hw + 15.0)
										if o.x > 0 and o.x < 256 and o.z > 0 and o.z < 256 and RD[clampi(int(o.z / 8 + 0.5), 0, 32) * 33 + clampi(int(o.x / 8 + 0.5), 0, 32)] > 8: _put(mm, "fence", Basis(d * (L / 16.0), Vector3.UP, r), Vector3(o.x, hat.call(o.x, o.z), o.z))
	# rotatoria de asfalto nos cruzamentos
	for nd in node_cells.get(k, []):
		var q = W.nodes[nd]; var mhw := 4.0
		for a in W.adj[nd]: mhw = maxf(mhw, W.HW[W.edges[a[0]].t])
		var R := mhw + 5.0; var c := road.v.size(); road.v.append(Vector3(q[0] - ox, q[2] + 0.085, q[1] - oz)); road.n.append(Vector3.UP); road.uv.append(Vector2.ZERO); road.u2.append(Vector2(99, 5)); road.c.append(Color(0, 1, 1))
		for a in 25: var t := TAU * a / 24.0; road.v.append(Vector3(q[0] - ox + cos(t) * R, q[2] + 0.005, q[1] - oz + sin(t) * R)); road.n.append(Vector3.UP); road.uv.append(Vector2(cos(t) * R, sin(t) * R)); road.u2.append(Vector2(99, 5)); road.c.append(Color(0, 1, 1))
		for a in 24: road.i.append_array(PackedInt32Array([c, c + 1 + a, c + 2 + a]))
	_vegetation(k, ox, oz, rng, H, RD, WM, hat, cts, mypoi, mm, boxes)
	return {t = 1, road = road.arr() if road.i.size() > 0 else null, con = con.arr() if con.i.size() > 0 else null, mm = mm, boxes = boxes, signs = signs, lamps = lampp, water = _water(k, O)}

const ADS := ["POSTO DO TIÃO\nDiesel honesto há 40 anos", "CAFÉ SERRA ALTA\nAcorda até caminhão", "PNEUS JACARÉ\nSegura no asfalto", "RESTAURANTE DA NENA\nComida de verdade a 5 km", "FAROL BAIXO\nsalva vidas", "RÁDIO ESTRADA\nA sua companhia", "NÃO USE CELULAR\nao volante", "CACHAÇARIA MINEIRA\nSó depois da entrega"]
const LEDS := ["USE O CINTO. TODA VIDA CONTA NA ESTRADA", "SE BEBER, NÃO DIRIJA", "MANTENHA DISTÂNCIA DO VEÍCULO À FRENTE", "CANSADO? PARE NO PRÓXIMO POSTO E DESCANSE", "CELULAR E DIREÇÃO NÃO COMBINAM", "CAMINHÕES: USEM A FAIXA DA DIREITA", "FARÓIS ACESOS TAMBÉM DE DIA. BOA VIAGEM!"]
func _near_toll(ei: int, i: int) -> bool:
	for k in [Vector2i.ZERO]: pass
	var e = W.edges[ei]; var P: Vector3 = W.ppos(e, i); var c := Vector2i(int(floor(P.x / 256)), int(floor(P.z / 256)))
	for x in range(-1, 2):
		for z in range(-1, 2):
			for p in W.poi_cells.get(c + Vector2i(x, z), []): if W.poi[p][5] == ei and absf(W.poi[p][6] - i) < 7: return true
	return false

## lotes de cidade ao longo de um trecho: predios modulares, casas, comercio, postes
func _city_seg(e, ei: int, i: int, mid: Vector3, d: Vector3, r: Vector3, hw: float, k: Vector2i, O: Vector3, mm: Dictionary, boxes: Array, lampp: Array, other: Callable, incity: Callable, hat: Callable, mypoi: Array) -> void:
	var c = incity.call(mid.x + O.x, mid.z + O.z)
	if c == null: return
	var street: bool = e.a < 0; var rc = Vector2(mid.x + O.x - c.x, mid.z + O.z - c.z).length() / c.r; var big := clampf((c.r - 180.0) / 700.0, 0, 1); var nord := ["MA", "PI", "CE", "RN", "PB", "PE", "AL", "SE", "BA"].has(c.uf)
	for sd in [-1.0, 1.0]:
		var h := fposmod(sin(ei * 12.9898 + i * 78.233 + sd * 3.7) * 43758.5453, 1.0); var h2 := fposmod(h * 91.7, 1.0); var h3 := fposmod(h * 757.3, 1.0)
		if street and i % 3 == (0 if sd > 0 else 1):
			var lp = mid + r * sd * (hw + 0.6) + Vector3(0, 0.1, 0); _put(mm, "lamp", Basis(d * sd, Vector3.UP, r * sd), lp); lampp.append(lp + Vector3(0, 8.4, 0) - r * sd * 2.4)
		elif street and h3 > 0.55: _put(mm, "ipe" if h2 > 0.4 else "bush", Basis(Vector3.UP, h * 6.28) * Basis.from_scale(Vector3.ONE * 0.75), mid + r * sd * (hw + 1.6), Color(1, 1, 1, 1))
		if i % (2 if street or e.t == 0 else 2) != 0: continue
		var tower: bool = big > 0.12 and h < (1.0 - rc) * 1.25 * big + 0.05 and rc < 0.8; var w := 20.0 if tower else 13.0; var dep := 17.0 if tower else 13.0; var bk := hw + (3.2 if street else 7.0) + dep * 0.5
		var P = mid + r * sd * bk
		if other.call(P.x, P.z, ei) < maxf(w, dep) * 0.5 + (3.4 if e.t != 4 else 20.0): continue
		if incity.call(P.x + O.x, P.z + O.z) == null: continue
		var bad := false
		for x in range(-1, 2):
			for z in range(-1, 2):
				for pi in W.poi_cells.get(k + Vector2i(x, z), []): var o = W.poi[pi]; if Vector2(o[1] - O.x - P.x, o[2] - O.z - P.z).length() < o[8] + 12: bad = true
		if bad: continue
		var gy: float = c.h - 0.36; P.y = gy; var B := Basis(d * -sd, Vector3.UP, r * sd)  # frente (-z) para a rua
		var tint := Color.from_hsv(fposmod(h2 * 3.1, 1.0), 0.12 + 0.35 * h3 * (1.5 if nord else 0.8), 0.95)
		if tower:
			var H := 3.1 * (4 + int(h2 * (6 + 26.0 * big * (1.15 - rc)))); var dim := Vector3(w * (0.7 + 0.25 * h3), H, dep * 0.88); _put(mm, "tower", B * Basis.from_scale(dim), P + Vector3(0, H * 0.5, 0), Color(dim.x, dim.y, dim.z, h)); boxes.append([P + Vector3(0, H * 0.5, 0), Vector3(dim.x, H, dim.z), atan2(-B.x.z, B.x.x), 0.0])
			_put(mm, "ubox", B * Basis.from_scale(Vector3(w * 0.98, 4.4, dep)), P + Vector3(0, 2.2, 0)); _put(mm, "ubox", B * Basis.from_scale(Vector3(dim.x * 0.4, 3.4, dim.z * 0.4)), P + Vector3(0, H + 1.7, 0))
		else:
			var nm := "house1"
			if h < 0.03 and c.r > 200 and street: nm = "church"
			elif h3 < 0.3 - 0.2 * rc or not street: nm = "shop1"
			elif nord and h < 0.55: nm = "house4"
			elif h < 0.30: nm = "house3"
			elif h < 0.6: nm = "house2"
			if nm == "church": P += r * sd * 8.0
			_put(mm, nm, B, P, tint); boxes.append([P + Vector3(0, 3, 0), Vector3(8.6, 6.4, 8.6), atan2(-B.x.z, B.x.x), 0.0])

const TREES := {0: [["amazon", 0.42, 2.6], ["mata", 0.38, 1.6], ["acai", 0.2, 1.0]], 1: [["cerrado", 0.72, 0.7], ["ipe", 0.13, 0.9], ["mata", 0.15, 1.2]], 2: [["caatinga", 0.6, 0.45], ["mandacaru", 0.24, 0.0], ["carnauba", 0.16, 0.9]], 3: [["mata", 0.62, 1.5], ["ipe", 0.12, 0.95], ["eucalipto", 0.16, 1.6], ["acai", 0.1, 1.0]], 4: [["mata", 0.55, 1.2], ["eucalipto", 0.45, 1.6]], 5: [["carnauba", 0.45, 0.9], ["ipe", 0.25, 0.9], ["cerrado", 0.3, 0.7]]}
const TDENS := {0: 620, 1: 190, 2: 230, 3: 430, 4: 40, 5: 130}
func _vegetation(k: Vector2i, ox: float, oz: float, rng: RandomNumberGenerator, H, RD, WM, hat: Callable, cts: Array, mypoi: Array, mm: Dictionary, boxes: Array) -> void:
	var b0: int = W.biome(ox + 128, oz + 128); var nt := int(TDENS[b0] * G.q.trees)
	var sul: bool = -(oz) / W.kz + W.lat0 < -24.0 or (-(oz) / W.kz + W.lat0 < -21.8 and H[528] > 130)
	for t in nt:
		var x := rng.randf() * 256; var z := rng.randf() * 256; var h1 := rng.randf(); var sc := rng.randf_range(0.75, 1.3); var h2 := rng.randf()
		var gi := clampi(int(z / 8 + 0.5), 0, 32) * 33 + clampi(int(x / 8 + 0.5), 0, 32)
		if WM[gi] > 0 or RD[gi] < 9.0 or H[gi] < 1.3: continue
		var X := ox + x; var Z := oz + z; var inc := false
		for c in cts: if Vector2(X - c.x, Z - c.z).length() < c.r + 25: inc = true
		if inc: continue
		var b: int = W.biome(X, Z); var f: int = W.farm(X, Z, b)
		if f > 0 and h2 > 0.035: continue
		# clareiras naturais
		if b != 0 and W.hill.get_noise_2d(X * 2.0 + 900, Z * 2.0) < -0.12 and h2 > 0.2: continue
		var L: Array = TREES[b]; var a := 0.0; var sp = L[0]
		for q in L:
			a += q[1]
			if h1 <= a: sp = q; break
		var nm: String = sp[0]
		if b == 3 and sul and h1 < 0.45: nm = "araucaria"
		if H[gi] < 7.0 and b != 0 and b != 4 and oz < 64000: nm = "coqueiro"
		var y: float = hat.call(x, z) - 0.15; var B := Basis(Vector3.UP, h2 * TAU) * Basis.from_scale(Vector3(sc, sc * (0.9 + 0.25 * h1), sc)); var tn := Color(rng.randf_range(0.8, 1.1), rng.randf_range(0.85, 1.1), rng.randf_range(0.75, 1.0), 1)
		if b == 2: tn = Color(1.15, 1.02, 0.8, 1)
		elif b == 1: tn *= Color(1.08, 1.0, 0.8, 1)
		_put(mm, nm, B, Vector3(x, y, z), tn)
		if nm != "mandacaru":
			var sz: Array = {amazon = [24.0, 14.0], mata = [13.0, 9.5], ipe = [8.0, 6.5], cerrado = [5.2, 5.4], eucalipto = [17.0, 7.0], caatinga = [3.7, 4.2], araucaria = [16.0, 10.0], coqueiro = [11.0, 7.5], carnauba = [12.0, 4.4], acai = [14.0, 5.4]}[nm]; _put(mm, "far_broad", Basis(Vector3.UP, h2 * TAU) * Basis.from_scale(Vector3(sz[1], sz[0], sz[1]) * sc), Vector3(x, y, z), tn * (Color(0.55, 0.75, 0.6) if nm == "araucaria" else Color(0.95, 0.95, 0.95)))
		if RD[gi] < 40.0: boxes.append([Vector3(x, y + 2, z), Vector3(0.5, 4, 0.5), 0.0, 0.0])
	# arbustos, pedras, cupinzeiros
	for t in int((150 if b0 != 2 else 220) * G.q.trees):
		var x := rng.randf() * 256; var z := rng.randf() * 256; var h1 := rng.randf(); var gi := clampi(int(z / 8 + 0.5), 0, 32) * 33 + clampi(int(x / 8 + 0.5), 0, 32)
		if WM[gi] > 0 or RD[gi] < 5.0 or H[gi] < 1.0: continue
		var inc := false
		for c in cts: if Vector2(ox + x - c.x, oz + z - c.z).length() < c.r + 25: inc = true
		if inc: continue
		var f: int = W.farm(ox + x, oz + z, b0); var y: float = hat.call(x, z); var B := Basis(Vector3.UP, h1 * 60) * Basis.from_scale(Vector3.ONE * rng.randf_range(0.6, 1.7))
		if f == 1 or f == 2: continue
		if h1 < 0.09 + (0.12 if b0 == 2 else 0.0): _put(mm, "rock%d" % (t % 3), B, Vector3(x, y, z))
		elif h1 < 0.16 and (b0 == 1 or b0 == 5): _put(mm, "cupim", B, Vector3(x, y, z))
		elif h1 < 0.18 and f == 3: _put(mm, "hay", B * Basis.from_scale(Vector3.ONE * 0.8), Vector3(x, y, z))
		elif f != 3 or h1 > 0.8: _put(mm, "bush", B, Vector3(x, y, z), Color(1.05, 0.95, 0.7, 1) if b0 == 1 or b0 == 2 else Color(0.9, 1, 0.9, 1))
	var fc: int = W.farm(ox + 128, oz + 128, b0)
	if (fc == 3 or b0 == 5) and cts.is_empty():
		for t in rng.randi_range(5, 14):
			var x := rng.randf_range(20, 236); var z := rng.randf_range(20, 236); var gi := clampi(int(z / 8 + 0.5), 0, 32) * 33 + clampi(int(x / 8 + 0.5), 0, 32)
			if WM[gi] > 0 or RD[gi] < 16 or H[gi] < 1.5: continue
			_put(mm, "capybara" if b0 == 5 and t % 2 == 0 else "cow", Basis(Vector3.UP, rng.randf() * TAU), Vector3(x, hat.call(x, z), z), Color(rng.randf(), rng.randf(), 0, 0))
	# lavouras junto a estrada
	for j in 32:
		for i in 32:
			var gi := j * 33 + i; var rd: float = RD[gi]
			if rd < 9.0 or rd > 62.0 or WM[gi] > 0: continue
			var X := ox + i * 8 + 4; var Z := oz + j * 8 + 4; var f: int = W.farm(X, Z, W.biome(X, Z))
			if f == 1 or f == 2:
				if not cts.is_empty() and Vector2(X - cts[0].x, Z - cts[0].z).length() < cts[0].r + 40: continue
				var sx = (2.67 if f == 1 else 2.0) / (0.55 + 0.45 * G.q.trees); var a = 0.5 * sx
				while a < 8.0:
					var c := 1.0
					while c < 8.0: var x = i * 8 + a; var z := j * 8 + c; _put(mm, "soja" if f == 1 else "cana", Basis(Vector3.UP, rng.randf() * 0.3 + (3.14 if rng.randf() > 0.5 else 0.0)) * Basis.from_scale(Vector3.ONE * rng.randf_range(0.85, 1.15)), Vector3(x, hat.call(x, z), z), Color(1, 1, 0.8, 1)); c += 2.0
					a += sx
	# turbinas eolicas no litoral nordestino e pampa
	if (oz < 0 and ox > 70000 and H[528] > 3 and H[528] < 40 or b0 == 4) and posmod(hash(k), 9) == 0 and cts.is_empty() and RD[528] > 60: _put(mm, "turb", Basis.IDENTITY, Vector3(128, H[528], 128))

func _water(k: Vector2i, O: Vector3):
	var rr = W.rcells.get(k)
	if not rr: return null
	var s := Surf.new()
	for q in range(0, rr.size(), 3):
		var r = W.rivers[rr[q]]; var f := true
		for i in range(rr[q + 1], mini(rr[q + 2] + 1, r.c - 1) + 1):
			var a: int = (r.o + i) * 3; var P := Vector3(W.rp[a], W.rp[a + 1], W.rp[a + 2]); var ia: int = (r.o + maxi(i - 1, 0)) * 3; var ib: int = (r.o + mini(i + 1, r.c - 1)) * 3
			var d := Vector3(W.rp[ib] - W.rp[ia], 0, W.rp[ib + 2] - W.rp[ia + 2]).normalized(); var rt := Vector3(-d.z, 0, d.x); var b := s.v.size()
			for c in 7: s.v.append(P - O + rt * (c / 3.0 - 1.0) * (r.w + 6.0)); s.n.append(Vector3.UP); s.uv.append(Vector2(c / 6.0, i)); s.u2.append(Vector2(d.x, d.z)); s.c.append(Color.WHITE)
			if not f:
				for c in 6: s.i.append_array(PackedInt32Array([b - 7 + c, b + c + 1, b - 6 + c, b - 7 + c, b + c, b + c + 1]))
			f = false
	return s.arr() if s.i.size() > 0 else null

func _mesh(a: Array, mat: Material, layer: int, shadow: bool) -> MeshInstance3D:
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a); m.surface_set_material(0, mat); var n := MeshInstance3D.new(); n.mesh = m; n.layers = layer
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; return n

const VEG := ["ipe", "amazon", "mata", "cerrado", "eucalipto", "caatinga", "araucaria", "coqueiro", "carnauba", "acai", "mandacaru", "bush"]
const SMALL := {"rail": 420.0, "jersey": 600.0, "fence": 260.0, "rock0": 260.0, "rock1": 260.0, "rock2": 260.0, "cupim": 200.0, "hay": 420.0, "cow": 420.0, "capybara": 220.0, "soja": 150.0, "cana": 260.0, "sign_curve": 320.0, "sign_speed": 320.0, "sign_green": 420.0, "bush": 170.0, "lamp": 600.0, "pole": 800.0, "mandacaru": 320.0, "pmv": 900.0}
func _finish_det(k: Vector2i, o: Dictionary) -> void:
	var n := Node3D.new(); n.position = Vector3(k.x * 256.0, 0, k.y * 256.0); add_child(n); det[k] = {node = n, pronto = false}; var veg: float = G.q.veg_near; var faz := func(c: Callable): passos.append([k, n, c])
	if o.road:
		faz.call(func(): n.add_child(_mesh(o.road, M.road, MIRROR, false)))
		var ix: PackedInt32Array = o.road[Mesh.ARRAY_INDEX]; var v: PackedVector3Array = o.road[Mesh.ARRAY_VERTEX]
		for i0 in range(0, ix.size(), 1200):   # colisao da pista em pedacos de 400 triangulos
			faz.call(func():
				var i1 := mini(i0 + 1200, ix.size()); var f := PackedVector3Array(); f.resize(i1 - i0); for i in range(i0, i1): f[i - i0] = v[ix[i]]
				var rb := StaticBody3D.new(); rb.collision_layer = 1; rb.collision_mask = 0; var cs := CollisionShape3D.new(); var sh := ConcavePolygonShape3D.new(); sh.backface_collision = true; sh.set_faces(f); cs.shape = sh; rb.add_child(cs); n.add_child(rb))
	if o.con: faz.call(func(): n.add_child(_mesh(o.con, M.mats.concrete, 1, true)))
	if o.water: faz.call(func(): n.add_child(_mesh(o.water, M.river, MIRROR, false)))
	for nm in o.mm: faz.call(_monta_mm.bind(n, nm, o.mm[nm], veg))
	for b0 in range(0, o.boxes.size(), 8):
		faz.call(func():
			var body := StaticBody3D.new(); body.collision_layer = 1; body.collision_mask = 0
			for b in o.boxes.slice(b0, b0 + 8): var cs := CollisionShape3D.new(); var bs := BoxShape3D.new(); bs.size = b[1]; cs.shape = bs; cs.position = b[0]; cs.basis = Basis(Vector3.UP, b[2]) * Basis(Vector3.BACK, b[3]); body.add_child(cs)
			n.add_child(body))
	for s in o.signs: faz.call(_sign.bind(n, s))
	for l in o.lamps: lamps.append([l + n.position, k])
	for pi in W.poi_cells.get(k, []): faz.call(_poi.bind(n, pi, k))
	for c in W.cities:
		if int(floor(c.x / 256)) == k.x and int(floor(c.z / 256)) == k.y: faz.call(_landmark.bind(n, c, k))
	faz.call(func(): det[k].pronto = true)

func _monta_mm(n: Node3D, nm: String, buf: PackedFloat32Array, veg: float) -> void:
	if nm == "turb":
		for t in range(0, buf.size(), 16): var tt := Node3D.new(); tt.position = Vector3(buf[t + 3], buf[t + 7], buf[t + 11]); var a := MeshInstance3D.new(); a.mesh = M.lib.turb_tower; tt.add_child(a); var b := MeshInstance3D.new(); b.mesh = M.lib.turb_blade; b.position = Vector3(0, 61, -4.6); b.set_script(preload("res://scripts/spin.gd")); tt.add_child(b); n.add_child(tt)
		return
	var m := MultiMesh.new(); m.transform_format = MultiMesh.TRANSFORM_3D; _fill(m, M.lib[nm], buf)
	var mi := MultiMeshInstance3D.new(); mi.multimesh = m; mi.layers = 1 if nm in ["tower", "far_broad", "ubox"] else 2
	if nm in VEG: mi.visibility_range_end = SMALL.get(nm, veg + 130.0); mi.visibility_range_end_margin = 30.0; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if nm != "bush" else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	elif nm == "far_broad": mi.visibility_range_begin = veg + 130.0; mi.visibility_range_begin_margin = 0.0; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	elif SMALL.has(nm): mi.visibility_range_end = SMALL[nm] * (0.6 if G.q.leve else 1.0); if not nm in ["jersey", "rail", "lamp", "pole", "cow"]: mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if nm in ["soja", "cana"] or (G.q.leve and nm in ["jersey", "rail", "lamp", "pole", "cow"]): mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if nm in ["cow", "capybara"]: mi.extra_cull_margin = 4.0
	n.add_child(mi)

func _sign(n: Node3D, s: Array) -> void:
	if s[3] == 4: var q := Led.quad(s[2].left(13), LEDS[s[4] % LEDS.size()], "PISTA MOLHADA: REDUZA A VELOCIDADE E ACENDA O FAROL", 88, 0.09); q.position = s[0]; q.basis = Basis.looking_at(-s[1], Vector3.UP); n.add_child(q); return
	var l := Label3D.new(); l.text = s[2]; l.font = M.f_sign; l.double_sided = false; l.position = s[0]; l.basis = Basis.looking_at(-s[1], Vector3.UP); l.alpha_cut = Label3D.ALPHA_CUT_DISCARD; l.outline_size = 0; l.layers = 2; l.visibility_range_end = 260.0; l.modulate = Color(0.92, 0.92, 0.9); l.font_size = 64; l.shaded = true
	match s[3]:
		0: l.pixel_size = 0.005; l.modulate = Color(0.03, 0.03, 0.03); l.position += s[1] * 0.18; l.position.y += 0.2
		1: l.pixel_size = 0.0055; l.position += Vector3(0, 2.6, 0) + s[1] * 0.1
		2:
			l.pixel_size = 0.0085; l.position += s[1] * 0.16; l.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
			var b := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(8.6, 0.75 * s[2].count("\n") + 1.3, 0.08); b.mesh = bm; b.material_override = M.mats.green; b.position = s[0] + s[1] * 0.1; b.basis = l.basis; b.visibility_range_end = 900.0; b.layers = 2; n.add_child(b)
		3: l.pixel_size = 0.012; l.modulate = Color.from_hsv(fposmod(hash(s[2]) * 0.001, 1.0), 0.85, 0.35); l.width = 640; l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; l.visibility_range_end = 350.0; l.position += s[1] * 0.0
	n.add_child(l)

func _mi(p: Node3D, nm: String, pos: Vector3, yaw := 0.0) -> MeshInstance3D:
	var m := MeshInstance3D.new(); m.mesh = M.lib[nm]; m.position = pos; m.rotation.y = yaw; p.add_child(m); return m
func _col(p: Node3D, pos: Vector3, size: Vector3) -> void:
	var b := StaticBody3D.new(); b.collision_layer = 1; b.collision_mask = 0; var c := CollisionShape3D.new(); var s := BoxShape3D.new(); s.size = size; c.shape = s; b.position = pos; b.add_child(c); p.add_child(b)

## pontos de interesse modulares. A frente (-z local) aponta para a rodovia
func _poi(n: Node3D, pi: int, k: Vector2i) -> void:
	var o = W.poi[pi]; var t := int(o[0]); var r := Node3D.new(); r.position = Vector3(o[1], o[3], o[2]) - n.position; var e = W.edges[o[5]]; var i: int = o[6]; var d: Vector3 = (W.ppos(e, i + 1) - W.ppos(e, i - 1)).normalized(); d.y = 0; d = d.normalized(); var to := Vector3(W.ppos(e, i).x - o[1], 0, W.ppos(e, i).z - o[2])
	n.add_child(r)
	if t == 4:
		r.basis = Basis(Vector3(-d.z, 0, d.x), Vector3.UP, -d); _mi(r, "toll", Vector3.ZERO); arms[pi] = []
		for x in [-12.6, -6.3, 0.0, 6.3, 12.6]: _col(r, Vector3(x, 1.5, 0), Vector3(1.3, 3.0, 10.5))
		for x in [-11.7, -5.4, 0.9, 7.2]: var a := _mi(r, "toll_arm", Vector3(x, 1.15, 3.4 if x < 0 else -3.4)); arms[pi].append(a); a.set_meta("x", x)
		lamps.append([n.position + r.position + Vector3(0, 5.2, 0), k]); return
	r.basis = Basis.looking_at(to.normalized(), Vector3.UP); var R: float = o[8]
	# patio: pavimento ate a rodovia
	var pl := MeshInstance3D.new(); var s := Surf.new(); var hw: float = W.HW[e.t]; var zf := -(to.length() - hw) - 0.4
	for v in [[-R, zf], [R, zf], [R, R * 0.82], [-R, R * 0.82]]: s.v.append(Vector3(v[0], 0.03, v[1])); s.n.append(Vector3.UP); s.uv.append(Vector2(v[0], v[1])); s.u2.append(Vector2(99, 5)); s.c.append(Color(0, 1, 1))
	s.i = PackedInt32Array([0, 1, 2, 0, 2, 3]); var pm := _mesh(s.arr(), M.road, MIRROR, false); r.add_child(pm); _col(r, Vector3(0, -0.47, (zf + R * 0.82) / 2), Vector3(R * 2, 1, R * 0.82 - zf))
	var lab := func(tx: String, p: Vector3, px := 0.02, c := Color.WHITE):
		var l := Label3D.new(); l.text = tx; l.font = M.f_sign; l.position = p; l.pixel_size = px; l.rotation.y = PI; l.modulate = c; l.outline_size = 0; l.double_sided = false; l.alpha_cut = Label3D.ALPHA_CUT_DISCARD; l.font_size = 64; l.visibility_range_end = 500; r.add_child(l)
	match t:
		0:
			_mi(r, "canopy", Vector3(0, 0, -6)); _mi(r, "store", Vector3(0, 0, R * 0.82 - 8), 0); _col(r, Vector3(0, 2, R * 0.82 - 8), Vector3(18, 4, 9)); lab.call("POSTO " + ["DO TIÃO", "BOA VIAGEM", "TREVÃO", "ESTRELA", "DA SERRA"][pi % 5], Vector3(0, 6.1, -13.1), 0.012); lab.call("RESTAURANTE", Vector3(0, 3.6, R * 0.82 - 12.95), 0.009, Color(0.05, 0.3, 0.1))
			for x in [-8.0, 0.0, 8.0]:
				for z in [-9.0, -4.0]: _mi(r, "pump", Vector3(x, 0.24, z), PI / 2)
				_col(r, Vector3(x, 1, -6.5), Vector3(1.3, 2, 7.5))
			for x in [-9.0, -3.0, 3.0, 9.0]: lamps.append([n.position + r.position + r.basis * Vector3(x, 5.4, -6), k])
			for x in [-20.0, 20.0]: _mi(r, "lamp", Vector3(x, 0, 10), PI)
			var pn := "DIESEL S10 %d,%02d   BANHO GRÁTIS PARA CAMINHONEIRO   ALMOÇO ATÉ AS 15:00   PÁTIO COM VIGIA 24 HORAS" % [5 + pi % 2, (pi * 37) % 90 + 9]; var tk := Led.quad("", pn, pn, 96, 0.085, 1); tk.position = Vector3(0, 7.45, -13.12); tk.rotation.y = PI; r.add_child(tk); var cx := MeshInstance3D.new(); var cb := BoxMesh.new(); cb.size = Vector3(8.5, 1.35, 0.3); cx.mesh = cb; cx.material_override = M.mats.dark; cx.position = Vector3(0, 7.45, -12.95); r.add_child(cx)
		1:
			_mi(r, "warehouse", Vector3(0, 0, R * 0.82 - 13), 0); _col(r, Vector3(0, 3.5, R * 0.82 - 13), Vector3(40, 7, 26)); var c = W.cities[o[7]] if o[7] >= 0 else W.nearest_city(o[1], o[2]); lab.call(company(pi).nm, Vector3(14, 7.6, R * 0.82 - 26.5), 0.0105, Color(0.05, 0.25, 0.1))
			for x in [-10.0, -6.5, 9.0]: _mi(r, "pallet", Vector3(x, 0, 6), x)
			if pi % 3 == 0: _mi(r, "silo", Vector3(-R + 14, 0, -4), PI / 2); _col(r, Vector3(-R + 14, 6, -4), Vector3(16, 14, 22))
			for x in [-26.0, 26.0]: _mi(r, "lamp", Vector3(x, 0, 2), PI); lamps.append([n.position + r.position + r.basis * Vector3(x, 8.4, -0.4), k])
		2:
			_mi(r, "garage", Vector3(0, 0, R * 0.82 - 9)); _col(r, Vector3(0, 3, R * 0.82 - 17), Vector3(22, 6, 0.4)); lab.call("OFICINA DO ZÉ", Vector3(0, 6.5, R * 0.82 - 17.35), 0.014, Color(0.05, 0.05, 0.05)); lamps.append([n.position + r.position + r.basis * Vector3(0, 6, R * 0.82 - 10), k])
		3:
			_mi(r, "dealer", Vector3(0, 0, R * 0.82 - 10)); _col(r, Vector3(0, 3.5, R * 0.82 - 10), Vector3(27, 7, 17)); lab.call("CAMINHÕES", Vector3(0, 6.3, R * 0.82 - 18.9), 0.016)
			var i2 := 0
			for tk in ["grifo", "big379", "jacare"]: passos.push_front([k, n, _vitrine.bind(r, tk, -16.0 + i2 * 9)]); i2 += 1
			lamps.append([n.position + r.position + r.basis * Vector3(0, 7, -2), k])
		5: _mi(r, "prf", Vector3(0, 0, 6)); _col(r, Vector3(0, 2, 6), Vector3(14, 4, 8)); lab.call("POLÍCIA RODOVIÁRIA", Vector3(0, 5, -9.7), 0.012); lamps.append([n.position + r.position + r.basis * Vector3(0, 4.6, -4), k])
	pois[pi] = r

func _vitrine(r: Node3D, tk: String, x: float) -> void:
	var sc: Node3D = Rig.cena(tk).instantiate(); Rig.dress(sc, tk, null); sc.position = Vector3(x, 0, -2); sc.rotation.y = 0.5
	for q in ["Cab", "PedG", "PedB", "PedC", "Shift", "Swing", "Steer"]: sc.get_node(q).visibility_range_end = 25.0
	r.add_child(sc)

static func company(pi: int) -> Dictionary:
	const C := [["Grãos do Cerrado", "graneleiro"], ["Frigorífico Boi Bom", "frigo"], ["Rede Bem Barato", "bau"], ["Porto Seco Brasil", "container"], ["Combustíveis Raiz", "tanque"], ["Pedreira Rocha Viva", "cacamba"], ["Café do Sul de Minas", "bau"], ["Usina Doce Vale", "tanque"], ["Eletro Zona Franca", "container"], ["Laticínios Serra Azul", "frigo"], ["Móveis Araucária", "bau"], ["Mineração Itacolomi", "cacamba"], ["Cooperativa Boa Safra", "graneleiro"], ["Frutas do Vale", "frigo"]]
	var c = C[(pi * 7 + 3) % C.size()]; return {nm = c[0], tr = c[1]}

func _landmark(n: Node3D, c: Dictionary, k: Vector2i) -> void:
	var L = {"Rio de Janeiro": ["cristo", 1.0], "Brasília": ["congresso", 0.6], "São Paulo": ["masp", 0.8], "Salvador": ["farol", 1.0]}.get(c.n)
	if L == null: return
	var best := Vector2.ZERO; var bd := 0.0
	for a in 48: # lote livre dentro da cidade, longe das ruas
		var p := Vector2(c.x, c.z) + Vector2.from_angle(a * 0.7) * (60.0 + a * 6.0); var d: float = W.nearest_road(p.x, p.y, 120).d
		if d > bd and W.raw_h(int((p.x + W.half) / W.cell), int((p.y + W.half) / W.cell)) > 1: bd = d; best = p
	var y: float = c.h; var base := 0.0
	if L[0] == "cristo": base = 46.0; var h := MeshInstance3D.new(); var cm := CylinderMesh.new(); cm.top_radius = 9; cm.bottom_radius = 62; cm.height = 60; cm.radial_segments = 40; cm.rings = 8; h.mesh = cm; h.material_override = M.mats.stone; h.position = Vector3(best.x, y + 16, best.y) - n.position; n.add_child(h)
	var m := _mi(n, L[0], Vector3(best.x, y + base, best.y) - n.position, 0.4); m.scale = Vector3.ONE * L[1]

func _free_det(k: Vector2i) -> void:
	for pi in W.poi_cells.get(k, []): pois.erase(pi); arms.erase(pi)
	det[k].node.queue_free(); det.erase(k)

# ---------------------------------------------------------------- capim instanciado ao redor da camera
func _plan_grass() -> void:
	var q: float = G.q.grass; var c := Vector2i(int(floor(focus.x / 24)), int(floor(focus.z / 24))); var R := 2 if q < 0.6 else 3
	for k in grass.keys(): if absi(k.y - c.x) > R + 1 or absi(k.z - c.y) > R + 1: grass[k].queue_free(); grass.erase(k)
	if q <= 0 or not ready_near: return
	for x in range(-R, R + 1):
		for z in range(-R, R + 1):
			var k := Vector4i(9, c.x + x, c.y + z, 0)
			if not grass.has(k) and not jobs.has(k) and jobs.size() < 4 and x * x + z * z <= R * R + 1: var kk := k; _run(kk, func(): return _grass(kk))
func _grass(k: Vector4i) -> Dictionary:
	var ox := k.y * 24.0; var oz := k.z * 24.0; var g: Dictionary = W.grid(ox, oz, 2.0, 12, true); var b: int = W.biome(ox + 12, oz + 12); var mm := {}; var rng := RandomNumberGenerator.new(); rng.seed = hash(k); var nn := int((620 if b != 2 else 160) * G.q.grass); var cs := []
	for c in W.cities_near(ox, oz, ox + 24, oz + 24): cs.append(W.cities[c])
	var tn: Color = {0: Color(0.75, 0.95, 0.7), 1: Color(1.35, 1.15, 0.62), 2: Color(1.4, 1.1, 0.6), 3: Color(0.85, 1.05, 0.7), 4: Color(0.95, 1.12, 0.65), 5: Color(1, 1.1, 0.7)}[b]
	for i in nn:
		var x := rng.randf() * 24; var z := rng.randf() * 24; var gx := x / 2; var gz := z / 2; var a := int(gz) * 13 + int(gx); var fx := gx - int(gx); var fz := gz - int(gz); var h := lerpf(lerpf(g.h[a], g.h[a + 1], fx), lerpf(g.h[a + 13], g.h[a + 14], fx), fz)
		if g.rd[a] < 5.2 or g.wm[a] > 0 or h < 2.4: continue
		var bad := false
		for c in cs: if Vector2(ox + x - c.x, oz + z - c.z).length() < c.r + 20: bad = true
		if bad: continue
		var f: int = W.farm(ox + x, oz + z, b)
		if f == 1 or f == 2: continue
		var s := rng.randf_range(0.5, 1.15) * (0.6 if f == 3 else 1.0); _put(mm, "grass", Basis(Vector3.UP, rng.randf() * TAU) * Basis.from_scale(Vector3(s * 1.2, s, s * 1.2)), Vector3(x, h, z), tn * rng.randf_range(0.8, 1.1))
	return {t = 2, mm = mm}
func _finish_grass(k: Vector4i, o: Dictionary) -> void:
	var mi := MultiMeshInstance3D.new(); mi.position = Vector3(k.y * 24.0, 0, k.z * 24.0); add_child(mi); grass[k] = mi
	if o.mm.has("grass"):
		var m := MultiMesh.new(); m.transform_format = MultiMesh.TRANSFORM_3D; _fill(m, M.lib.grass, o.mm.grass); mi.multimesh = m; mi.layers = 2; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

func _exit_tree() -> void:
	quit = true
	for t in workers: sem.post()
	for t in workers: t.wait_to_finish()

var compat := RenderingServer.get_current_rendering_method() == "gl_compatibility"
func _fill(m: MultiMesh, mesh: Mesh, buf: PackedFloat32Array) -> void:
	m.use_custom_data = true; m.use_colors = compat; m.mesh = mesh; m.instance_count = buf.size() / 16
	if compat:   # no OpenGL a cor por instancia precisa existir para nao contaminar COLOR
		var o := PackedFloat32Array(); var w := PackedFloat32Array([1, 1, 1, 1])
		for i in range(0, buf.size(), 16): o.append_array(buf.slice(i, i + 12)); o.append_array(w); o.append_array(buf.slice(i + 12, i + 16))
		buf = o
	m.buffer = buf

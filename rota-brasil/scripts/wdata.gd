extends Node
## Dados do mundo (Brasil 1:20): relevo, biomas, rodovias, cidades, rios, rotas. Consultas seguras para threads.
const HW := [4.0, 9.6, 4.5, 3.4, 4.5]
const TILE := 256.0
var half := 112000.0
var n := 3072
var cell := 0.0
var hb: PackedByteArray
var bb: PackedByteArray
var nodes: Array
var edges: Array
var cities: Array
var poi: Array
var rivers: Array
var ufs: Array
var pts: PackedFloat32Array
var bridge: PackedByteArray
var rp: PackedFloat32Array
var cells := {}
var rcells := {}
var city_cells := {}
var poi_cells := {}
var adj := []            # no -> [[aresta, outro no]]
var kx := 0.0
var kz := 0.0
var lon0 := 0.0
var lat0 := 0.0
var hill := FastNoiseLite.new()
var modn := FastNoiseLite.new()
var farmn := FastNoiseLite.new()
var origin := Vector3.ZERO  # origem flutuante (inteira)
var _next_city := {}

func _rd(f: String, size: int) -> PackedByteArray:
	var z := FileAccess.get_file_as_bytes("res://data/%s.gz" % f)
	return z.decompress(size, FileAccess.COMPRESSION_GZIP) if size > 0 else z.decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)

func _ready() -> void:
	var m: Dictionary = JSON.parse_string(_rd("meta.json", 0).get_string_from_utf8())
	half = m.half; n = int(m.n); cell = m.cell; kx = m.kx; kz = m.kz; lon0 = m.lon0; lat0 = m.lat0
	nodes = m.nodes; edges = m.edges; cities = m.cities; poi = m.poi; rivers = m.rivers; ufs = m.ufs
	hb = _rd("height.bin", n * n * 2); bb = _rd("biome.bin", 512 * 512)
	var np := 0
	for e in edges:
		e.a = int(e.a); e.b = int(e.b); e.o = int(e.o); e.n = int(e.n); e.t = int(e.t); np = maxi(np, e.o + e.n)
	var rb := _rd("roads.bin", np * 13)
	pts = rb.slice(0, np * 12).to_float32_array(); bridge = rb.slice(np * 12)
	var nr := 0
	for r in rivers:
		r["o"] = nr; r.c = int(r.c); r.w = float(r.w); nr += r.c
	rp = _rd("rivers.bin", nr * 12).to_float32_array()
	for q in [["runs.bin", cells], ["rruns.bin", rcells]]:
		var a := _rd(q[0], 0).to_int32_array(); var d: Dictionary = q[1]
		for i in range(0, a.size(), 5):
			var k := Vector2i(a[i], a[i + 1])
			if not d.has(k): d[k] = PackedInt32Array()
			d[k].append_array(PackedInt32Array([a[i + 2], a[i + 3], a[i + 4]]))
	for i in nodes.size(): adj.append([])
	for i in edges.size():
		var e = edges[i]
		if e.a >= 0: adj[e.a].append([i, e.b]); adj[e.b].append([i, e.a])
	for i in cities.size():
		var c = cities[i]; c["id"] = i; c.node = int(c.node)
		var r: float = c.r + 500.0
		for x in range(int(floor((c.x - r) / 1024)), int(floor((c.x + r) / 1024)) + 1):
			for z in range(int(floor((c.z - r) / 1024)), int(floor((c.z + r) / 1024)) + 1):
				var k := Vector2i(x, z)
				if not city_cells.has(k): city_cells[k] = []
				city_cells[k].append(i)
	for i in poi.size():
		var k := Vector2i(int(floor(poi[i][1] / TILE)), int(floor(poi[i][2] / TILE)))
		if not poi_cells.has(k): poi_cells[k] = []
		poi_cells[k].append(i)
	hill.seed = 11; hill.frequency = 1.0 / 520.0; hill.fractal_octaves = 5; hill.fractal_gain = 0.42
	modn.seed = 5; modn.frequency = 1.0 / 3800.0; modn.fractal_octaves = 2
	farmn.seed = 8; farmn.frequency = 1.0 / 2600.0; farmn.fractal_octaves = 2

func biome(x: float, z: float) -> int:
	var wx := x + hill.get_noise_2d(x * 0.21, z * 0.21) * 900.0
	var wz := z + hill.get_noise_2d(x * 0.21 + 5000.0, z * 0.21) * 900.0
	var i := clampi(int((wx + half) / (2 * half) * 512), 0, 511); var j := clampi(int((wz + half) / (2 * half) * 512), 0, 511)
	return bb[j * 512 + i]

## talhoes: 0 nada 1 soja 2 cana 3 pasto
func farm(x: float, z: float, b: int) -> int:
	if b == 2 or b == 5: return 0
	for i in city_cells.get(Vector2i(int(floor(x / 1024)), int(floor(z / 1024))), []):
		var c = cities[i]
		if Vector2(x - c.x, z - c.z).length() < c.r + 60.0: return 0   # sem lavoura dentro da cidade
	var cx := floorf(x / 230.0); var cz := floorf(z / 310.0)
	var f := farmn.get_noise_2d(cx * 230.0, cz * 310.0)
	if f < (0.28 if b == 0 else (-0.02 if b != 4 else -0.15)): return 0
	var h := fposmod(sin(cx * 12.9 + cz * 78.2) * 43758.5, 1.0)
	return 3 if b == 4 or b == 0 else (1 if h < 0.42 else (2 if h < 0.6 and b == 3 else 3))

func raw_h(i: int, j: int) -> float:
	return hb.decode_u16((clampi(j, 0, n - 1) * n + clampi(i, 0, n - 1)) * 2) * 0.01 - 100.0

func cities_near(x0: float, z0: float, x1: float, z1: float) -> Array:
	var out := []
	for a in range(int(floor(x0 / 1024)), int(floor(x1 / 1024)) + 1):
		for b in range(int(floor(z0 / 1024)), int(floor(z1 / 1024)) + 1):
			for c in city_cells.get(Vector2i(a, b), []):
				if not out.has(c): out.append(c)
	return out

## Grade de alturas (n+1)^2 a partir de (x0,z0); devolve alturas e distancia a borda da rodovia
func grid(x0: float, z0: float, step: float, m: int, want_rd := false) -> Dictionary:
	var w := m + 1; var H := PackedFloat32Array(); H.resize(w * w); var ext := step * m
	var fx0 := (x0 + half) / cell - 0.5; var fz0 := (z0 + half) / cell - 0.5; var fs := step / cell
	var ix0 := int(floor(fx0 + 0.5)) - 1; var iz0 := int(floor(fz0 + 0.5)) - 1
	var lw := int(ceil(m * fs)) + 5; var L := PackedFloat32Array(); L.resize(lw * lw)
	for j in lw:
		for i in lw: L[j * lw + i] = raw_h(ix0 + i, iz0 + j)
	var cs := []
	for c in cities_near(x0, z0, x0 + ext, z0 + ext): cs.append(cities[c])
	var X := PackedInt32Array(); var A := PackedFloat32Array(); var B := PackedFloat32Array(); var C := PackedFloat32Array()
	for i in w:
		var f := fx0 + i * fs; var r := floorf(f + 0.5); var t := f - r
		X.append(int(r) - 1 - ix0); A.append(0.5 * (0.5 - t) * (0.5 - t)); B.append(0.75 - t * t); C.append(0.5 * (0.5 + t) * (0.5 + t))
	for j in w:
		var f := fz0 + j * fs; var r := floorf(f + 0.5); var t := f - r; var wa := 0.5 * (0.5 - t) * (0.5 - t); var wb := 0.75 - t * t; var wc := 0.5 * (0.5 + t) * (0.5 + t)
		var j0 := (int(r) - 1 - iz0) * lw; var j1 := j0 + lw; var j2 := j1 + lw; var z := z0 + j * step
		for i in w:
			var k := X[i]; var a := A[i]; var b := B[i]; var c := C[i]
			var h := wa * (a * L[j0 + k] + b * L[j0 + k + 1] + c * L[j0 + k + 2]) + wb * (a * L[j1 + k] + b * L[j1 + k + 1] + c * L[j1 + k + 2]) + wc * (a * L[j2 + k] + b * L[j2 + k + 1] + c * L[j2 + k + 2])
			var x := x0 + i * step
			if h > 0.5:
				var amp := 4.0 + 20.0 * smoothstep(-0.35, 0.5, modn.get_noise_2d(x, z)); amp *= clampf((h - 0.5) / 9.0, 0.0, 1.0)
				for q in cs:
					var d = Vector2(x - q.x, z - q.z).length() - q.r
					if d < 420.0:
						var s := smoothstep(20.0, 420.0, d); amp *= s; h = lerpf(q.h - 0.38, h, smoothstep(30.0, 200.0, d))
				h += hill.get_noise_2d(x, z) * amp
			H[j * w + i] = h
	var out := {h = H}; var WM := PackedByteArray()
	if want_rd: WM.resize(w * w); out["wm"] = WM
	var c0 := Vector2i(int(floor((x0 - 100) / TILE)), int(floor((z0 - 100) / TILE))); var c1 := Vector2i(int(floor((x0 + ext + 100) / TILE)), int(floor((z0 + ext + 100) / TILE)))
	if step <= 64.0:
		# rios
		for cz in range(c0.y, c1.y + 1):
			for cx in range(c0.x, c1.x + 1):
				var rr = rcells.get(Vector2i(cx, cz))
				if rr:
					for q in range(0, rr.size(), 3):
						var r = rivers[rr[q]]; _river(H, w, x0, z0, step, r, rr[q + 1], mini(rr[q + 2], r.c - 2), WM)
		# rodovias e patios
		var D := PackedFloat32Array(); D.resize(w * w); D.fill(1e6); var RH := PackedFloat32Array(); RH.resize(w * w); var any := false
		for cz in range(c0.y, c1.y + 1):
			for cx in range(c0.x, c1.x + 1):
				var k := Vector2i(cx, cz); var rr = cells.get(k)
				if rr:
					for q in range(0, rr.size(), 3):
						var e = edges[rr[q]]
						if e.t == 2 or e.t == 4: continue
						any = true
						var hw: float = HW[e.t]
						for i in range(rr[q + 1], mini(rr[q + 2], e.n - 2) + 1):
							var p: int = (e.o + i) * 3; _seg(D, RH, H, w, x0, z0, step, pts[p], pts[p + 1], pts[p + 2], pts[p + 3], pts[p + 4], pts[p + 5], hw, bridge[e.o + i] > 0 or bridge[e.o + i + 1] > 0)
				for pi in poi_cells.get(k, []):
					var o = poi[pi]
					if o[0] != 4: any = true; _seg(D, RH, H, w, x0, z0, step, o[1], o[3], o[2], o[1] + 0.1, o[3], o[2], o[8] - 1.0, false)
		if any:
			for i in w * w:
				var d := D[i]
				if d < 90.0:
					var h := H[i]; var r := RH[i]; var b := clampf(absf(h - r) * 2.0, 12.0, 72.0)
					H[i] = lerpf(r - 0.5, h, smoothstep(5.8, 5.8 + b, d))
		if want_rd: out["rd"] = D
	return out

func _seg(D: PackedFloat32Array, RH: PackedFloat32Array, H: PackedFloat32Array, w: int, x0: float, z0: float, st: float, ax: float, ay: float, az: float, bx: float, by: float, bz: float, hw: float, br: bool) -> void:
	var R := hw + (80.0 if not br else 14.0); var i0 := maxi(0, int(ceil((minf(ax, bx) - R - x0) / st))); var i1 := mini(w - 1, int((maxf(ax, bx) + R - x0) / st)); var j0 := maxi(0, int(ceil((minf(az, bz) - R - z0) / st))); var j1 := mini(w - 1, int((maxf(az, bz) + R - z0) / st))
	var dx := bx - ax; var dz := bz - az; var il := 1.0 / maxf(dx * dx + dz * dz, 1e-6)
	for j in range(j0, j1 + 1):
		var pz := z0 + j * st - az
		for i in range(i0, i1 + 1):
			var px := x0 + i * st - ax; var t := clampf((px * dx + pz * dz) * il, 0.0, 1.0); var ex := px - dx * t; var ez := pz - dz * t; var d := sqrt(ex * ex + ez * ez) - hw; var k := j * w + i
			if br:
				if d < 8.0: H[k] = minf(H[k], ay + (by - ay) * t - 2.2)
			elif d < D[k]: D[k] = d; RH[k] = ay + (by - ay) * t

func _river(H: PackedFloat32Array, w: int, x0: float, z0: float, st: float, r: Dictionary, a: int, b: int, WM: PackedByteArray) -> void:
	var hw: float = r.w; var R := hw + 80.0
	for s in range(a, b + 1):
		var p: int = (r.o + s) * 3; var ax := rp[p]; var ay := rp[p + 1]; var az := rp[p + 2]; var dx := rp[p + 3] - ax; var dy := rp[p + 4] - ay; var dz := rp[p + 5] - az; var il := 1.0 / maxf(dx * dx + dz * dz, 1e-6)
		var i0 := maxi(0, int(ceil((minf(ax, ax + dx) - R - x0) / st))); var i1 := mini(w - 1, int((maxf(ax, ax + dx) + R - x0) / st)); var j0 := maxi(0, int(ceil((minf(az, az + dz) - R - z0) / st))); var j1 := mini(w - 1, int((maxf(az, az + dz) + R - z0) / st))
		for j in range(j0, j1 + 1):
			for i in range(i0, i1 + 1):
				var px := x0 + i * st - ax; var pz := z0 + j * st - az; var t := clampf((px * dx + pz * dz) * il, 0.0, 1.0); var d := Vector2(px - dx * t, pz - dz * t).length(); var k := j * w + i; var lv := ay + dy * t
				if d < hw + 6.0 and WM.size() > 0: WM[k] = 1
				if d < hw + 4.0: H[k] = minf(H[k], lerpf(lv - 5.0, lv + 1.2, smoothstep(hw * 0.5, hw + 4.0, d)))
				elif d < R: H[k] = minf(H[k], lerpf(lv + 1.2, maxf(H[k], lv + 1.2), smoothstep(hw + 4.0, R, d)))

func height_at(x: float, z: float) -> float:
	return grid(x, z, 1.0, 1).h[0]

func ppos(e: Dictionary, i: int) -> Vector3:
	var p: int = (e.o + clampi(i, 0, e.n - 1)) * 3
	return Vector3(pts[p], pts[p + 1], pts[p + 2])

func seg_step(e: Dictionary) -> float: return 12.0 if e.a < 0 else 16.0
func elen(e: Dictionary) -> float: return (e.n - 1) * seg_step(e)

## posicao na aresta (s em metros), interpolacao suave
func along(e: Dictionary, s: float) -> Array:
	var f := clampf(s / seg_step(e), 0.0, e.n - 1.001); var i := int(f); var t := f - i
	var a := ppos(e, i); var b := ppos(e, i + 1); var ta := (b - ppos(e, i - 1)); var tb := (ppos(e, i + 2) - a)
	return [a.lerp(b, t), ta.lerp(tb, t).normalized()]

## rodovia mais proxima: {e,i,d,pos,dir}
func nearest_road(x: float, z: float, rad := 300.0, highways := false) -> Dictionary:
	var best := {d = 1e9}
	for cx in range(int(floor((x - rad) / TILE)), int(floor((x + rad) / TILE)) + 1):
		for cz in range(int(floor((z - rad) / TILE)), int(floor((z + rad) / TILE)) + 1):
			var rr = cells.get(Vector2i(cx, cz))
			if not rr: continue
			for q in range(0, rr.size(), 3):
				var e = edges[rr[q]]
				if highways and e.a < 0: continue
				for i in range(rr[q + 1], mini(rr[q + 2], e.n - 2) + 1):
					var p: int = (e.o + i) * 3; var ax := pts[p]; var az := pts[p + 2]; var dx := pts[p + 3] - ax; var dz := pts[p + 5] - az
					var t := clampf(((x - ax) * dx + (z - az) * dz) / maxf(dx * dx + dz * dz, 1e-6), 0, 1); var d := Vector2(x - ax - dx * t, z - az - dz * t).length()
					if d < best.d: best = {d = d, e = rr[q], i = i, t = t, pos = Vector3(ax + dx * t, lerpf(pts[p + 1], pts[p + 4], t), az + dz * t), dir = Vector3(dx, pts[p + 4] - pts[p + 1], dz).normalized()}
	return best

func nearest_river(x: float, z: float) -> Dictionary:
	var best := {d = 1e9}; var c := Vector2i(int(floor(x / TILE)), int(floor(z / TILE)))
	for cx in range(c.x - 2, c.x + 3):
		for cz in range(c.y - 2, c.y + 3):
			var rr = rcells.get(Vector2i(cx, cz))
			if not rr: continue
			for q in range(0, rr.size(), 3):
				var r = rivers[rr[q]]
				for i in range(rr[q + 1], rr[q + 2] + 1):
					var p: int = (r.o + i) * 3; var d = Vector2(rp[p] - x, rp[p + 2] - z).length() - r.w
					if d < best.d: best = {d = d, h = rp[p + 1]}
	return best

func nearest_city(x: float, z: float) -> Dictionary:
	var b = null; var bd := 1e18
	for c in cities:
		var d := Vector2(c.x - x, c.z - z).length_squared()
		if d < bd: bd = d; b = c
	return b

func uf_at(x: float, z: float) -> String:
	var p := Vector2(x, z)
	for u in ufs:
		for poly in u.p:
			if not u.has("c"): u["c"] = {}
			var k = poly[0] * 7 + poly[1]
			if not u.c.has(k):
				var v := PackedVector2Array()
				for i in range(0, poly.size(), 2): v.append(Vector2(poly[i], poly[i + 1]))
				u.c[k] = v
			if Geometry2D.is_point_in_polygon(p, u.c[k]): return u.uf
	return ""

## A* na malha rodoviaria: devolve lista de [aresta, sentido(+1/-1)]
func route(a: int, b: int) -> Array:
	if a == b: return []
	var g := {a: 0.0}; var from := {}; var heap := [[0.0, a]]; var bp := Vector2(nodes[b][0], nodes[b][1])
	while heap.size() > 0:
		var top = heap[0]; var last = heap.pop_back()
		if heap.size() > 0:
			heap[0] = last; var i := 0
			while true:
				var l := 2 * i + 1; if l >= heap.size(): break
				if l + 1 < heap.size() and heap[l + 1][0] < heap[l][0]: l += 1
				if heap[l][0] >= heap[i][0]: break
				var t = heap[l]; heap[l] = heap[i]; heap[i] = t; i = l
		var u: int = top[1]
		if u == b: break
		if top[0] > g[u] + Vector2(nodes[u][0], nodes[u][1]).distance_to(bp) * 0.8 + 0.01: continue
		for q in adj[u]:
			var e = edges[q[0]]; var c: float = g[u] + elen(e) * (0.8 if e.t == 1 else (1.7 if e.t == 3 else 1.0))
			if c < g.get(q[1], 1e18):
				g[q[1]] = c; from[q[1]] = [q[0], u]; heap.append([c + Vector2(nodes[q[1]][0], nodes[q[1]][1]).distance_to(bp) * 0.8, q[1]]); var i := heap.size() - 1
				while i > 0:
					var p := (i - 1) / 2
					if heap[p][0] <= heap[i][0]: break
					var t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p
	if not from.has(b): return []
	var out := []; var u := b
	while u != a: var f = from[u]; out.push_front([f[0], 1 if edges[f[0]].b == u else -1]); u = f[1]
	return out

func route_len(r: Array) -> float:
	var s := 0.0
	for q in r: s += elen(edges[q[0]])
	return s

## proxima cidade seguindo por uma aresta a partir de um no (para placas)
func next_city(ei: int, fwd: bool) -> Dictionary:
	var key := ei * 2 + int(fwd)
	if _next_city.has(key): return _next_city[key]
	var bynode := {}
	for c in cities: bynode[c.node] = c
	var e = edges[ei]; var u: int = e.b if fwd else e.a; var d := elen(e); var from: int = e.a if fwd else e.b; var res := {}; var fr := [[d, u, from]]; var seen := {from: 1}
	for it in 60:
		if fr.is_empty(): break
		var bi := 0
		for i in fr.size(): if fr[i][0] < fr[bi][0]: bi = i
		var q = fr.pop_at(bi)
		if seen.has(q[1]): continue
		seen[q[1]] = 1
		if bynode.has(q[1]): res = {c = bynode[q[1]], d = q[0]}; break
		for a in adj[q[1]]: fr.append([q[0] + elen(edges[a[0]]), a[1], q[1]])
	_next_city[key] = res
	return res

class_name Traffic extends Node3D
## Transito com FSM (CRUZEIRO, SEGUINDO, FREANDO, PARADO, BATIDO) e modelo IDM; pedestres
class Car:
	var n: Node3D; var body: AnimatableBody3D; var fs := FSM.new(); var e := 0; var s := 0.0; var fw := true; var v := 0.0; var v0 := 22.0; var len := 4.5; var lane := 0; var wheels := []; var tail: StandardMaterial3D; var bl: StandardMaterial3D; var br: StandardMaterial3D; var rig: Rig; var rb: RigidBody3D; var pos := Vector3.ZERO; var dirv := Vector3.FORWARD; var tr: Node3D; var trp := Vector3.ZERO; var next := -1; var turn := 0; var spin := 0.0; var off := 0.0; var head: StandardMaterial3D; var spot: SpotLight3D; var roll := 0.0; var pitch := 0.0; var horn := 0.0; var falta := ""
var cars: Array[Car] = []
var stream: Stream
var player: Truck
var obst: Array = []     # posicoes absolutas de obstaculos: [pos, vel]
var tick := 0.0
var peds: Array = []
const KINDS := [["hatch", 0.26, 1.22, -1.22, 0.72, 4.0], ["sedan", 0.2, 1.4, -1.35, 0.76, 4.6], ["suv", 0.13, 1.35, -1.35, 0.8, 4.5], ["pickup", 0.12, 1.6, -1.55, 0.82, 5.2], ["kombi", 0.07, 1.25, -1.2, 0.74, 4.4], ["bus", 0.08, 3.8, -3.6, 1.08, 12.2], ["truck", 0.14, 0, 0, 0, 18.0]]
const COLS := [Color(0.85, 0.85, 0.83), Color(0.62, 0.64, 0.66), Color(0.05, 0.05, 0.06), Color(0.55, 0.04, 0.03), Color(0.06, 0.15, 0.36), Color(0.28, 0.3, 0.32), Color(0.8, 0.78, 0.68), Color(0.05, 0.2, 0.12)]

func _spawn(first: bool) -> void:
	var f = stream.focus; var ang := randf() * TAU; var rr := randf_range(70 if first else 230, 480); var fwv = -player.global_basis.z
	if not first and randf() < 0.75: ang = atan2(fwv.z, fwv.x) + randf_range(-0.7, 0.7)
	var hit: Dictionary = W.nearest_road(f.x + cos(ang) * rr, f.z + sin(ang) * rr, 130)
	if hit.d > 130 or W.edges[hit.e].t == 3 and randf() < 0.6 or W.edges[hit.e].a < 0 and randf() < 0.7: return
	var pd := Vector2(hit.pos.x - f.x, hit.pos.z - f.z).length()
	if pd < (70 if first else 200): return
	for c in cars: if c.pos.distance_to(hit.pos) < 28: return
	var c := Car.new(); var x := randf(); var k = KINDS[0]
	for q in KINDS:
		x -= q[1]
		if x <= 0: k = q; break
	var ed = W.edges[hit.e]; c.e = hit.e; c.s = (hit.i + hit.t) * W.seg_step(ed); c.fw = randf() < 0.5; c.len = k[5]; c.lane = randi() % 2 if ed.t == 1 else 0
	if ed.a < 0 and k[0] == "truck": k = KINDS[0]; c.len = 4
	c.v0 = _vmax(ed.t) * randf_range(0.82, 1.12) * (0.85 if k[0] in ["truck", "bus"] else 1.0); c.v = c.v0 * 0.8; c.n = Node3D.new(); c.n.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; add_child(c.n)
	if k[0] == "truck":
		var kind: String = Rig.ORDER[randi() % 8]; c.rig = Rig.new().setup(kind, COLS[randi() % 8], true); c.n.add_child(c.rig); c.rig.lights = 0
		if randf() < 0.85: c.falta = Rig.REBOQUES[randi() % 6]; c.trp = hit.pos - hit.dir * 10
	else:
		var m := MeshInstance3D.new(); m.mesh = M.lib[k[0]]; var pt: ShaderMaterial = M.mats.carpaint.duplicate(); pt.set_shader_parameter("color", COLS[randi() % 8] if k[0] != "bus" else [Color(0.8, 0.12, 0.05), Color(0.05, 0.3, 0.6), Color(0.05, 0.45, 0.25)][randi() % 3]); c.tail = M.mats.tail.duplicate(); c.bl = M.mats.blink_l.duplicate(); c.br = M.mats.blink_r.duplicate(); c.head = M.mats.head.duplicate()
		for i in m.mesh.get_surface_count():
			var o: Material = m.mesh.surface_get_material(i); var ov = {M.mats.carpaint: pt, M.mats.tail: c.tail, M.mats.blink_l: c.bl, M.mats.blink_r: c.br, M.mats.head: c.head}.get(o)
			if ov: m.set_surface_override_material(i, ov)
		M.sombra(c.n, 1.9 if c.len < 6 else 2.6, c.len); c.n.add_child(m); var wr := 0.34 if k[0] != "bus" else 0.5
		for z in [k[2], k[3]]: for sd in [-1.0, 1.0]: var w := MeshInstance3D.new(); w.mesh = M.lib.cwheel; w.scale = Vector3.ONE * wr / 0.34; w.position = Vector3(sd * k[4], wr, -z); w.set_meta("sd", sd); w.set_meta("f", z > 0); w.visibility_range_end = 140; c.n.add_child(w); c.wheels.append(w)
		c.spot = SpotLight3D.new(); c.spot.position = Vector3(0, 0.75, -k[5] / 2 - 0.2); c.spot.spot_range = 26; c.spot.spot_angle = 38; c.spot.rotation_degrees.x = -6; c.spot.light_color = Color(1, 0.94, 0.84); c.spot.light_energy = 5; c.spot.visible = false; c.n.add_child(c.spot)
	c.body = AnimatableBody3D.new(); c.body.sync_to_physics = false; c.body.collision_layer = 2; c.body.collision_mask = 0; var cs := CollisionShape3D.new(); var bs := BoxShape3D.new(); bs.size = Vector3(1.75 if c.len < 6 else 2.5, 1.35 if c.len < 6 else 3.0, minf(c.len, 12.0) if c.len < 15 else 6.5); cs.shape = bs; cs.position.y = 0.4 + bs.size.y / 2; c.body.add_child(cs); c.n.add_child(c.body)
	c.fs.add(&"CRUZEIRO").add(&"SEGUINDO").add(&"FREANDO").add(&"PARADO").add(&"BATIDO"); c.fs.go(&"CRUZEIRO"); cars.append(c); _pose(c, 0)

func _vmax(t: int) -> float: return [23.0, 29.0, 11.0, 13.0, 11.0][t]
func lane_off(t: int, l: int) -> float: return [2.0, 3.05 + l * 3.6, 2.25, 1.7, 2.25][t]

func _pose(c: Car, dt: float) -> void:
	var e = W.edges[c.e]; var a: Array = W.along(e, c.s); var d: Vector3 = a[1] * (1 if c.fw else -1); var r := Vector3(-d.z, 0, d.x).normalized(); c.off = lerpf(c.off, 3.15 if near_toll(c) else lane_off(e.t, c.lane), 1.0 if dt == 0 else minf(1, dt * 1.2)); var p: Vector3 = a[0] + r * c.off + Vector3(0, 0.03, 0)
	c.pos = p; c.dirv = d if dt == 0 else c.dirv.slerp(d, minf(1, dt * 5)).normalized(); var gp := p - W.origin; var b := Basis.looking_at(c.dirv, Vector3.UP) * Basis(Vector3.BACK, c.roll) * Basis(Vector3.RIGHT, c.pitch); c.n.global_transform = Transform3D(b, gp)
	if c.tr:
		var hitch: Vector3 = p - b * Vector3(0, 0, c.rig.m.fifth[1]); var back := (c.trp - hitch); back.y *= 0.3
		if back.length() < 1: back = -c.dirv
		back = back.normalized(); c.trp = hitch + back * 8.0; var tb := Basis.looking_at(-back, Vector3.UP); c.tr.global_transform = Transform3D(tb, hitch - W.origin)

var tolls := {}   # aresta -> metro da praca de pedagio
func near_toll(c: Car) -> bool:
	if tolls.is_empty():
		tolls[-1] = 0.0
		for o in W.poi: if o[0] == 4: tolls[int(o[5])] = o[6] * W.seg_step(W.edges[int(o[5])])
	return tolls.has(c.e) and absf(tolls[c.e] - c.s) < 95.0

func gap_ahead(c: Car) -> Array:
	var g := 1e9; var dv := 0.0; var f := c.dirv
	for o in cars:
		if o == c or o.fs.is_(&"BATIDO") and o.fs.t > 6: continue
		var rel := o.pos - c.pos; var al := rel.dot(f)
		if al > 0 and al < 90 and absf(rel.dot(Vector3(-f.z, 0, f.x))) < 1.6 and absf(rel.y) < 5 and (o.dirv.dot(f) > 0.3 or al < 12): var q := al - (c.len + o.len) * 0.5; if q < g: g = q; dv = c.v - o.v * o.dirv.dot(f)
	for o in obst:
		var rel: Vector3 = o[0] - c.pos; var al := rel.dot(f)
		if al > 0 and al < 100 and absf(rel.dot(Vector3(-f.z, 0, f.x))) < 2.0 + float(o[2]) * 0.1 and absf(rel.y) < 5: var q: float = al - c.len * 0.5 - o[2]; if q < g: g = q; dv = c.v - o[1].dot(f)
	return [maxf(g, 0.05), dv]

func _physics_process(dt: float) -> void:
	if not player or not stream.ready_near: return
	obst = [[player.abs_pos(), player.linear_velocity, 4.0]]
	if player.trailer: obst.append([player.trailer.abs_pos() + player.trailer.global_basis.z * 7, player.linear_velocity, 7.0])
	for r in get_tree().get_nodes_in_group("remote"): obst.append([r.global_position + W.origin, r.vel, 8.0])
	tick -= dt
	if tick <= 0:
		tick = 0.35
		var ocup := false
		for c in cars:   # o reboque entra um instante depois do cavalo, ainda longe da vista, para dividir o trabalho
			if c.falta != "" and not c.fs.is_(&"BATIDO"): c.tr = Rig.new().setup(c.falta, COLS[randi() % 8], true); c.falta = ""; c.tr.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; add_child(c.tr); _pose(c, 0); ocup = true; break
		if not ocup and cars.size() < int(G.q.traffic * (0.5 if Sky3D.night > 0.6 else 1.0)): _spawn(cars.size() < 9 and Engine.get_physics_frames() < 600)
	for i in range(cars.size() - 1, -1, -1):
		var c := cars[i]; c.fs.tick(dt); var dist := Vector2(c.pos.x - stream.focus.x, c.pos.z - stream.focus.z).length()
		if dist > 640 or (c.fs.is_(&"BATIDO") and c.fs.t > 25 and dist > 60): _kill(i); continue
		if c.fs.is_(&"BATIDO"):
			if c.rb: c.pos = c.rb.global_position + W.origin
			continue
		var e = W.edges[c.e]; var g := gap_ahead(c); var vt := minf(c.v0, _vmax(e.t) * 1.1); var L: float = W.elen(e); var rem := L - c.s if c.fw else c.s; var turnv: Vector3 = W.along(e, clampf(c.s + (22.0 if c.fw else -22.0), 0, L))[1] * (1 if c.fw else -1); vt = minf(vt, lerpf(vt, 8.0, clampf(c.dirv.angle_to(turnv) * 2.4, 0, 1))) * (1.0 - 0.22 * Sky3D.rain)
		if near_toll(c): vt = minf(vt, 9.0)
		if rem < 45 and c.turn != 0: vt = minf(vt, 9.0)
		var acc := 1.6 if c.len < 6 else 0.8; var ss := 3.5 + maxf(0, c.v * 1.35 + c.v * g[1] / (2 * sqrt(acc * 3.0))); var a := acc * (1 - pow(c.v / maxf(vt, 0.5), 4) - pow(ss / g[0], 2)); a = clampf(a, -8.5, acc)
		c.v = maxf(0, c.v + a * dt); c.s += c.v * dt * (1 if c.fw else -1); c.pitch = lerpf(c.pitch, clampf(a * 0.006, -0.05, 0.03), dt * 5); c.roll = lerpf(c.roll, clampf(-c.dirv.signed_angle_to(turnv, Vector3.UP) * c.v * 0.006, -0.05, 0.05), dt * 3)
		c.fs.go(&"PARADO" if c.v < 0.3 else (&"FREANDO" if a < -1.2 else (&"SEGUINDO" if g[0] < 40 else &"CRUZEIRO")))
		if e.t == 1 and g[0] < 30 and c.v < c.v0 * 0.75 and randf() < dt * 0.5: c.lane = 1 - c.lane
		if c.next < 0 and rem < 160: _choose(c, e)
		if rem <= 0.5: _advance(c, e)
		_pose(c, dt); c.spin -= c.v / 0.34 * dt; var ld := Sky3D.night > 0.3 or Sky3D.rain > 0.2; var bon := Engine.get_physics_frames() % 48 < 24
		for w in c.wheels: w.rotation = Vector3(c.spin, (PI if w.get_meta("sd") < 0 else 0.0), 0) if not w.get_meta("f") else Vector3(c.spin, (PI if w.get_meta("sd") < 0 else 0.0) , 0)
		if c.rig: c.rig.speed = c.v; c.rig.braking = float(a < -1.0); c.rig.lights = int(ld); c.rig.blink = c.turn if rem < 120 else 0; if c.tr: c.tr.speed = c.v; c.tr.braking = c.rig.braking; c.tr.lights = c.rig.lights; c.tr.blink = c.rig.blink
		if c.rig: for sp in c.rig.spots: sp.visible = false
		if c.tail: c.tail.emission_energy_multiplier = 6.0 if a < -1.0 or c.v < 0.3 else (1.5 if ld else 0.1); c.head.emission_energy_multiplier = 6.0 if ld else 0.2; c.bl.emission_energy_multiplier = 7.0 if c.turn == -1 and rem < 120 and bon else 0.02; c.br.emission_energy_multiplier = 7.0 if c.turn == 1 and rem < 120 and bon else 0.02; c.spot.visible = ld and dist < 70 and G.q.lights > 6
		# colisao com o caminhao do jogador: vira corpo rigido
		if dist < 40:
			for t in [player, player.trailer]:
				if t == null: continue
				var lp: Vector3 = t.global_transform.affine_inverse() * (c.pos - W.origin); var zf: float = -t.m.front - c.len * 0.5 if not t.is_trailer else -1.0; var zb: float = -t.m.rear + c.len * 0.4
				if absf(lp.x) < 2.0 and lp.z > zf and lp.z < zb and absf(lp.y) < 3 and (t.linear_velocity - c.dirv * c.v).length() > 2.2: _crash(c, t); break
	_peds(dt)

func _choose(c: Car, e) -> void:
	var nd: int = e.b if c.fw else e.a; c.turn = 0
	if nd < 0: c.next = -2; return
	var op := []
	for q in W.adj[nd]: if q[0] != c.e: op.append(q[0])
	if op.is_empty(): c.next = -2; return
	c.next = op[randi() % op.size()]; var ne = W.edges[c.next]; var d: Vector3 = W.along(ne, 20 if ne.a == nd else W.elen(ne) - 20)[1] * (1 if ne.a == nd else -1); var an := c.dirv.signed_angle_to(d, Vector3.UP); c.turn = 0 if absf(an) < 0.4 else (-1 if an > 0 else 1)
func _advance(c: Car, e) -> void:
	if c.next < 0:   # rua sem saida: retorna
		c.fw = not c.fw; c.s = clampf(c.s, 1, W.elen(e) - 1); c.next = -1; c.v = 2.0; c.dirv = -c.dirv; return
	var nd: int = e.b if c.fw else e.a; c.e = c.next; var ne = W.edges[c.e]; c.fw = ne.a == nd; c.s = 0.6 if c.fw else W.elen(ne) - 0.6; c.next = -1; c.turn = 0
	if ne.t != 1: c.lane = 0

func _crash(c: Car, t: Truck) -> void:
	c.fs.go(&"BATIDO"); if c.rig: c.rig.blink = 2; c.rig.speed = 0
	var rb := RigidBody3D.new(); rb.mass = 1200.0 if c.len < 6 else 9000.0; rb.collision_layer = 4; rb.collision_mask = 7; rb.continuous_cd = true; var cs: CollisionShape3D = c.body.get_child(0); c.body.remove_child(cs); rb.add_child(cs); c.body.queue_free(); add_child(rb); rb.global_transform = c.n.global_transform; c.n.reparent(rb); c.n.position = Vector3.ZERO; c.n.rotation = Vector3.ZERO; rb.linear_velocity = c.dirv * c.v + (t.linear_velocity - c.dirv * c.v) * 0.75 + Vector3.UP * 1.0; rb.angular_velocity = Vector3(0, randf_range(-2, 2), 0); rb.add_to_group("dyn"); c.rb = rb; c.v = 0
	if c.bl: c.bl.emission_energy_multiplier = 6; c.br.emission_energy_multiplier = 6
	var rel = (t.linear_velocity - c.dirv * c.v).length(); t.linear_velocity *= 0.86 if c.len < 6 else 0.6; t.crashed.emit(clampf(rel * 0.35, 1.7, 9.0))
func _kill(i: int) -> void:
	var c := cars[i]
	if c.tr: c.tr.queue_free()
	if c.rb: c.rb.queue_free()
	else: c.n.queue_free()
	cars.remove_at(i)

func _peds(dt: float) -> void:
	if peds.size() < G.q.peds and randf() < dt * 3:
		var f = stream.focus; var a := randf() * TAU; var r := randf_range(18, 80); var h: Dictionary = W.nearest_road(f.x + cos(a) * r, f.z + sin(a) * r, 40)
		if h.d < 40 and W.edges[h.e].a < 0:
			var p := Person.new(Color.from_hsv(randf(), randf() * 0.7, randf_range(0.3, 0.9)), Color.from_hsv(randf_range(0.55, 0.7), 0.5, randf_range(0.1, 0.4))); p.scale = Vector3.ONE * randf_range(0.92, 1.05); add_child(p); p.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; p.speed = [0.0, 1.1, 1.3, 1.4, 3.2][randi() % 5]
			if p.speed == 0: p.mode = ["idle", "wave", "phone"][randi() % 3]
			p.mesh.visibility_range_end = 110; peds.append([p, h.e, (h.i + h.t) * W.seg_step(W.edges[h.e]), 1 if randf() < 0.5 else -1, 1 if randf() < 0.5 else -1])
	for i in range(peds.size() - 1, -1, -1):
		var q = peds[i]; var e = W.edges[q[1]]; var p: Person = q[0]; q[2] += p.speed * q[3] * dt; var L: float = W.elen(e)
		if q[2] < 1 or q[2] > L - 1: q[3] = -q[3]; q[2] = clampf(q[2], 1, L - 1)
		var a: Array = W.along(e, q[2]); var d: Vector3 = a[1] * q[3]; d.y = 0; var rt := Vector3(-a[1].z, 0, a[1].x).normalized(); var pos: Vector3 = a[0] + rt * q[4] * (W.HW[e.t] + 1.5) + Vector3(0, 0.12, 0); p.global_transform = Transform3D(Basis.looking_at(d if p.speed > 0 else -rt * q[4], Vector3.UP).scaled(p.scale), pos - W.origin)
		if Vector2(pos.x - stream.focus.x, pos.z - stream.focus.z).length() > 130 or e.a >= 0: p.queue_free(); peds.remove_at(i)
func reset() -> void:
	for i in range(cars.size() - 1, -1, -1): _kill(i)
	for q in peds: q[0].queue_free()
	peds.clear()

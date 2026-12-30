class_name Person extends Node3D
## Personagem com esqueleto: caminhada, espera, aceno, sentado ao volante com IK de dois ossos nos bracos
var sk: Skeleton3D
var rest := {}
var ids := {}
var par := {spine = "hips", head = "spine", armL = "spine", armR = "spine", foreL = "armL", foreR = "armR", handL = "foreL", handR = "foreR", legL = "hips", legR = "hips", shinL = "legL", shinR = "legR"}
const ORDER := ["hips", "spine", "head", "armL", "foreL", "handL", "armR", "foreR", "handR", "legL", "shinL", "legR", "shinR"]
var G_ := {}
var phase := 0.0
var speed := 0.0
var mode := "idle"
var t := randf() * 10.0
var hands := []        # punhos em espaco global [esq, dir]; quem chama desenha as maos detalhadas
var look := 0.0
var hide_head := false   # camera dentro da cabine: so os bracos aparecem
var mesh: MeshInstance3D

func _init(shirt := Color(0.7, 0.7, 0.7), jeans := Color(0.1, 0.15, 0.27)) -> void:
	var s: Node3D = preload("res://assets/models/human.glb").instantiate(); add_child(s); sk = s.find_children("*", "Skeleton3D", true)[0]; mesh = s.find_children("*", "MeshInstance3D", true)[0]
	mesh.mesh = mesh.mesh.duplicate(); M.remat(mesh.mesh, {shirt = M.std(shirt, 0.85), jeans = M.std(jeans, 0.9)}); mesh.extra_cull_margin = 1.0
	for b in ORDER: ids[b] = sk.find_bone(b); rest[b] = sk.get_bone_global_rest(ids[b])

func _pose(b: String, r: Basis, off := Vector3.ZERO) -> void:
	var o: Vector3 = rest[b].origin
	if par.has(b): var p: String = par[b]; o = G_[p] * (rest[p].affine_inverse() * rest[b].origin)
	var x := Transform3D(r * rest[b].basis, o + off); G_[b] = x; sk.set_bone_global_pose(ids[b], x)

func _ik(a: String, f: String, target: Vector3, pole: Vector3) -> void:
	var o: Vector3 = G_["spine"] * (rest["spine"].affine_inverse() * rest[a].origin); var l1: float = rest[a].origin.distance_to(rest[f].origin); var l2 := 0.262; var d := target - o; var L := clampf(d.length(), 0.08, l1 + l2 - 0.004); d = d.normalized()
	var ca := clampf((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1); var ax := d.cross(pole).normalized(); var e := o + d.rotated(ax, acos(ca)) * l1; var dn: Vector3 = (rest[f].origin - rest[a].origin).normalized()
	_pose(a, Basis(Quaternion(dn, (e - o).normalized()))); var dn2: Vector3 = Vector3(dn.x * 0.4, -1, 0).normalized(); _pose(f, Basis(Quaternion(dn2, (o + d * L - e).normalized())))

var junta := 0.0
func _process(dt: float) -> void:
	if G.q.leve and mode == "sit" and not hide_head:   # motorista visto de fora: 15 poses por segundo bastam
		junta += dt
		if junta < 0.066: return
		dt = junta; junta = 0.0
	t += dt; var X := Vector3.RIGHT
	match mode:
		"sit":
			var br := sin(t * 1.6) * 0.012; _pose("hips", Basis(X, 0.12)); _pose("spine", Basis(X, 0.14 + br) * Basis(Vector3.UP, look * 0.15)); _pose("head", (Basis(Vector3.UP, look) * Basis(X, -0.02 + sin(t * 0.7) * 0.02)).scaled(Vector3.ONE * (0.001 if hide_head else 1.0)))
			for s in ["L", "R"]: var g := 0.12 if s == "L" else -0.12; _pose("leg" + s, Basis(Vector3.UP, g) * Basis(X, 1.42)); _pose("shin" + s, Basis(Vector3.UP, g) * Basis(X, 0.35))
			if hands.size() == 2:
				var inv := sk.global_transform.affine_inverse(); _ik("armL", "foreL", inv * hands[0], Vector3(-0.6, -1, 0.1)); _ik("armR", "foreR", inv * hands[1], Vector3(0.6, -1, 0.1)); sk.set_bone_pose_scale(ids.handL, Vector3.ONE * 0.001); sk.set_bone_pose_scale(ids.handR, Vector3.ONE * 0.001)
			else: for s in ["L", "R"]: _pose("arm" + s, Basis(X, 0.7)); _pose("fore" + s, Basis(X, 1.4))
		_:
			phase += dt * (1.5 + speed * 2.6) * TAU * 0.42 * float(speed > 0.05); var w := clampf(speed / 1.5, 0, 1); var run := clampf((speed - 2.0) / 2.5, 0, 1); var sn := sin(phase); var amp := (0.5 + 0.35 * run) * w
			_pose("hips", Basis(Vector3.UP, sn * 0.09 * w) * Basis(X, -0.03 - 0.12 * run), Vector3(0, absf(cos(phase)) * 0.035 * w - 0.025 * w, 0)); _pose("spine", Basis(Vector3.UP, -sn * 0.13 * w) * Basis(X, -0.02 - 0.12 * run + sin(t * 1.5) * 0.012)); _pose("head", Basis(Vector3.UP, look + sin(t * 0.4) * 0.25 * (1 - w)))
			for s in ["L", "R"]:
				var k := 1.0 if s == "L" else -1.0; var a := sn * k; var c := cos(phase) * k
				_pose("leg" + s, Basis(X, a * amp + 0.05 * w)); _pose("shin" + s, Basis(X, a * amp + 0.05 * w - (0.12 + maxf(0, c) * (0.85 + 0.5 * run)) * w))
				var arm := Basis(X, -a * amp * 0.85) * Basis(Vector3.BACK, 0.08 * -k); _pose("arm" + s, arm); _pose("fore" + s, arm * Basis(X, 0.18 + 0.25 * w + 0.9 * run))
			if mode == "wave": var a := Basis(Vector3.BACK, 2.5); _pose("armR", a); _pose("foreR", Basis(Vector3.BACK, 2.9 + sin(t * 7) * 0.35))
			elif mode == "phone": var a := Basis(X, 0.5); _pose("armR", a); _pose("foreR", Basis(X, 2.3))

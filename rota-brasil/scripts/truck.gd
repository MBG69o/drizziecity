class_name Truck extends RigidBody3D
## Fisica de corpo rigido: suspensao por raycast, pneus com elipse de atrito, motor com curva de torque, 12 marchas, freio motor e a ar. CCD ligado.
signal crashed(force: float)
var rig: Rig
var m := {}
var trailer: Truck
var tractor: Truck
var joint: Generic6DOFJoint3D
var is_trailer := false
var mounts := []     # {p, front, drive, k, c, comp}
var throttle := 0.0
var brake := 0.0
var steer_in := 0.0
var steer := 0.0
var hand := false
var dir := 1
var gear := 1
var rpm := 700.0
var on := true
var fs := FSM.new()
var vf := 0.0        # velocidade longitudinal
var pv := Vector3.ZERO
var grip := 1.0
var dirt := false
var slip := 0.0
var hp := 400.0
var fuel_rate := 1.0
var air := 1.0
var grounded := 0
var load_t := 0.0
var diff := false      # diferencial travado
var ebrake := false    # freio motor reforcado
var key := true        # chave de ignicao
var legs_c: CollisionShape3D
const R := 0.52
const NG := 12

func setup(kind: String, color = null, cargo := 0.0) -> Truck:
	is_trailer = kind.begins_with("t_"); rig = Rig.new().setup(kind, color); add_child(rig); m = rig.m
	collision_layer = 2; collision_mask = 1 | 2 | 4; linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE; linear_damp = 0.0; angular_damp_mode = RigidBody3D.DAMP_MODE_REPLACE; angular_damp = 0.12; continuous_cd = true; contact_monitor = true; max_contacts_reported = 4; can_sleep = false; center_of_mass_mode = CENTER_OF_MASS_MODE_CUSTOM
	var pm := PhysicsMaterial.new(); pm.friction = 0.35; pm.bounce = 0.05; physics_material_override = pm; add_to_group("dyn"); load_t = cargo
	if is_trailer:
		mass = 6500.0 + cargo * 1000.0; center_of_mass = Vector3(0, 1.35, 4.9); _box(Vector3(0, 2.86, 5.3), Vector3(2.5, 2.68, 12.6)); _box(Vector3(0, 1.1, 6.9), Vector3(1.4, 0.5, 9.2)); _box(Vector3(0, 0.57, 2.2), Vector3(1.76, 1.0, 0.3)); legs_c = get_child(get_child_count() - 1); legs_c.disabled = true; var k := mass * 9.81 * 0.62 / 6.0 / 0.11
		for ax in m.ax: for s in [-1.0, 1.0]: mounts.append({p = Vector3(s * 0.98, R, -ax), front = false, drive = false, k = k, c = 0.0, y = 0.0})
	else:
		mass = 8800.0; center_of_mass = Vector3(0, 0.95, -m.axF * 0.62 - (m.axR[0]) * 0.38); hp = Rig.STATS[kind].hp; var L: float = m.cabL; _box(Vector3(0, (m.roof + 0.7) / 2 + 0.1, L / 2), Vector3(2.45, m.roof - 0.7, L)); var fr: float = m.front if m.kind == "bonnet" else 0.1
		_box(Vector3(0, 0.88, (-fr - m.rear) / 2), Vector3(1.9, 0.5, fr - m.rear))
		if m.kind == "bonnet": _box(Vector3(0, 1.2, -fr / 2), Vector3(2.2, 1.1, fr))
		var i := 0
		for ax in [m.axF] + m.axR:
			for s in [-1.0, 1.0]: mounts.append({p = Vector3(s * 0.98, R, -ax), front = i == 0, drive = i > 0, k = 4300.0 * 9.81 / 2 / 0.10 if i == 0 else 12500.0 * 9.81 / (2 * m.axR.size()) / 0.13, c = 0.0, y = 0.0})
			i += 1
	inertia = Vector3(mass * 14.0, mass * 14.0, mass * 1.6) if is_trailer else Vector3(mass * 4.2, mass * 4.4, mass * 1.1)
	for w in mounts: w.c = 2.0 * 0.5 * sqrt(w.k * mass / mounts.size())
	fs.add(&"OFF").add(&"IDLE").add(&"DRIVE").add(&"SHIFT").add(&"REV").add(&"CRASH"); fs.go(&"IDLE"); return self

func _box(p: Vector3, s: Vector3) -> void:
	var c := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = s; c.shape = b; c.position = p; add_child(c)

func ratio(g: int) -> float: return 2.95 * pow(1.27, NG - g)

func attach(t: Truck) -> void:
	if trailer: return
	trailer = t; t.tractor = self; add_collision_exception_with(t); var fw := global_transform * Vector3(0, 1.2, -m.fifth[1])
	t.global_transform = Transform3D(t.global_basis, fw - t.global_basis * Vector3(0, 1.2, 0)); joint = Generic6DOFJoint3D.new(); add_child(joint); joint.position = Vector3(0, 1.2, -m.fifth[1]); joint.exclude_nodes_from_collision = true
	joint.set_flag_x(Generic6DOFJoint3D.FLAG_ENABLE_ANGULAR_LIMIT, true); joint.set_param_x(Generic6DOFJoint3D.PARAM_ANGULAR_LOWER_LIMIT, -0.24); joint.set_param_x(Generic6DOFJoint3D.PARAM_ANGULAR_UPPER_LIMIT, 0.24)
	joint.set_flag_y(Generic6DOFJoint3D.FLAG_ENABLE_ANGULAR_LIMIT, true); joint.set_param_y(Generic6DOFJoint3D.PARAM_ANGULAR_LOWER_LIMIT, -1.75); joint.set_param_y(Generic6DOFJoint3D.PARAM_ANGULAR_UPPER_LIMIT, 1.75)
	joint.set_flag_z(Generic6DOFJoint3D.FLAG_ENABLE_ANGULAR_LIMIT, true); joint.set_param_z(Generic6DOFJoint3D.PARAM_ANGULAR_LOWER_LIMIT, -0.06); joint.set_param_z(Generic6DOFJoint3D.PARAM_ANGULAR_UPPER_LIMIT, 0.06)
	# referencia da junta alinhada ao caminhao; o angulo inicial do reboque e preservado se quase reto
	joint.node_a = joint.get_path_to(self); joint.node_b = joint.get_path_to(t); t.rig.legs_down = 0.0; t.legs_c.set_deferred("disabled", true); t.hand = false; t.linear_velocity = linear_velocity
func detach() -> Truck:
	var t := trailer
	if t: joint.queue_free(); joint = null; trailer = null; t.tractor = null; t.rig.legs_down = 1.0; t.legs_c.set_deferred("disabled", false); t.hand = true; var w: WeakRef = weakref(t); get_tree().create_timer(4.0).timeout.connect(func(): if w.get_ref(): remove_collision_exception_with(w.get_ref()))
	return t

func abs_pos() -> Vector3: return global_position + W.origin

func _physics_process(dt: float) -> void:
	fs.tick(dt); var B := global_basis; var up := B.y; var fw := -B.z; vf = linear_velocity.dot(fw); var sp := absf(vf); var spc := get_world_3d().direct_space_state
	var target := steer_in * lerpf(0.72, 0.075, clampf(sp / 26.0, 0, 1) ** 0.62); steer = move_toward(steer, target, dt * lerpf(1.1, 0.35, clampf(sp / 25.0, 0, 1)))
	# --- trem de forca
	var F := 0.0; var bk := brake
	if is_trailer:
		if tractor: bk = tractor.brake; hand = tractor.hand; on = tractor.on
	else:
		var w := sp / R * 60.0 / TAU
		if fs.is_(&"SHIFT"):
			rpm = lerpf(rpm, maxf(650, w * ratio(gear)), dt * 6)
			if fs.t > 0.32: fs.go(&"DRIVE" if dir > 0 else &"REV")
		elif on:
			var g := gear if dir > 0 else 3; var tr := clampf(w * ratio(g), 0, 2500); var free := 650.0 + throttle * 700.0; rpm = lerpf(rpm, maxf(tr, minf(free, 1350.0)) if throttle > 0.02 else maxf(tr, 620.0), dt * 9)
			if throttle > 0.02 and not hand:
				var x := (rpm - 1150.0) / 900.0; var tq := hp * 5.1 * clampf(1.0 - x * x * 0.55, 0.25, 1.0) * throttle * 1.22
				if rpm > 2250 or (dir < 0 and sp > 7.5) or sp > 36.0: tq = 0.0
				F = dir * tq * ratio(g) * 0.92 / R; fs.go(&"DRIVE" if dir > 0 else &"REV")
			elif sp > 2.0: F = -signf(vf) * hp * 0.85 * ratio(g) / R * clampf(rpm / 2000.0, 0, 1) * (1.25 if ebrake else 0.35)   # freio motor
			else: fs.go(&"IDLE")
			if dir > 0 and not G.set_.manual and fs.t > 0.55:
				if rpm > lerpf(1350, 1950, throttle) and gear < NG: shift(gear + (2 if gear < 5 and mass_total() < 14000 else 1))
				elif rpm < 1000 and gear > 1: shift(gear - 1)
		else: rpm = lerpf(rpm, 0, dt * 4); fs.go(&"OFF")
		air = clampf(air + dt * (0.05 if on else 0.0) - (0.02 * dt if brake > 0.1 else 0.0), 0, 1)
	var nd := 0
	for w in mounts: if w.drive: nd += 1
	if diff and sp > 9.0: diff = false; if is_in_group("me"): G.say("Diferencial destravado acima de 30 km/h")
	grounded = 0; slip = 0.0; dirt = false; var mu0 := (0.86 - 0.26 * Sky3D.wet) * grip
	for i in mounts.size():
		var w = mounts[i]; var top = global_transform * (w.p + Vector3(0, 0.55, 0)); var len_ := 0.55 + R + 0.16; var q := PhysicsRayQueryParameters3D.create(top, top - up * len_, 1, [get_rid()]); q.hit_back_faces = false; var hit := spc.intersect_ray(q)
		if hit.is_empty(): w.lm = 0.0; w.y = lerpf(w.y, -0.14, dt * 6); rig.susp[i] = w.y; continue
		grounded += 1; var d: float = (top - hit.position).length(); var comp := 0.55 + R + 0.05 - d; w.y = clampf(comp - 0.05, -0.14, 0.2); rig.susp[i] = w.y; var n: Vector3 = hit.normal; var cp: Vector3 = hit.position; var r := cp - global_position; var v := linear_velocity + angular_velocity.cross(r - global_basis * center_of_mass)
		var N: float = maxf(0, w.k * maxf(comp, 0) - w.c * v.dot(n) * float(comp > -0.02))
		if comp > 0.24: N += (comp - 0.24) * w.k * 6.0
		N = minf(N, mass * 9.81 * 1.1)
		apply_force(n * N, r)
		var f := fw.rotated(up, steer * (1.0 if w.front else 0.0)); f = (f - n * f.dot(n)).normalized(); var s := f.cross(n); var vl := v.dot(f); var vs := v.dot(s); var mu := mu0; var gnd = hit.collider
		if gnd and gnd.has_meta("terra"): mu *= 0.68 if not (diff and w.drive) else 0.86; dirt = true
		var me := N / 9.81 / dt; var fl := 0.0; var lim := mu * N
		if w.drive and nd > 0:
			# diferencial aberto: a roda com menos aderencia limita o par; travado: cada roda puxa o que consegue
			w.lm = lim; var o_ = mounts[i ^ 1]; fl += F / nd if diff else clampf(F / nd, -minf(lim, o_.get("lm", lim)) * 0.8, minf(lim, o_.get("lm", lim)) * 0.8)
		var bf := bk * 0.62 * N + (0.75 * N if hand and not w.front else 0.0) + N * (0.007 + (0.035 if dirt else 0.0)); fl += clampf(-vl * me * 0.55, -bf, bf); var fs_ := clampf(-vs * me * 0.42, -lim * 1.05, lim * 1.05); var tot := sqrt(fl * fl + fs_ * fs_)
		if tot > lim and tot > 1: slip = maxf(slip, clampf(tot / lim - 1.0, 0, 1) * clampf(absf(vs) + absf(vl) * 0.2, 0, 1)); fl *= lim / tot; fs_ *= lim / tot
		apply_force(f * fl + s * fs_, r + up * (0.22 if not is_trailer else 0.35))
	apply_central_force(-linear_velocity * linear_velocity.length() * (3.4 if not is_trailer else 1.4))
	# batidas
	var dv := (linear_velocity - pv).length(); pv = linear_velocity
	if dv > 1.6 and get_contact_count() > 0 and fs.t > 0.0: crashed.emit(dv)
	rig.steer = steer; rig.speed = vf; rig.dirt_road = dirt and grounded > 0
	if is_trailer:
		rig.braking = maxf(bk, float(hand and tractor != null))
		if tractor: rig.lights = tractor.rig.lights; rig.blink = tractor.rig.blink; rig.rev = tractor.rig.rev; rig.bt = tractor.rig.bt
		else: rig.lights = 0; rig.blink = 0
	else: rig.rpm = rpm; rig.throttle = throttle; rig.braking = brake; rig.on = on; rig.gear = gear if dir > 0 else -1; rig.rev = dir < 0; rig.park = hand
	if global_position.y < -40: global_position.y += 60; linear_velocity = Vector3.ZERO

func mass_total() -> float: return mass + (trailer.mass if trailer else 0.0)
func shift(g: int) -> void: gear = clampi(g, 1, NG); fs.go(&"SHIFT")
func place(p: Vector3, yaw: float) -> void:
	var t := Transform3D(Basis(Vector3.UP, yaw), p); PhysicsServer3D.body_set_state(get_rid(), PhysicsServer3D.BODY_STATE_TRANSFORM, t); global_transform = t; linear_velocity = Vector3.ZERO; angular_velocity = Vector3.ZERO; pv = Vector3.ZERO; reset_physics_interpolation()
	if trailer: var tr := trailer; trailer.global_transform = Transform3D(t.basis, t * Vector3(0, 0, -m.fifth[1])); tr.linear_velocity = Vector3.ZERO; tr.angular_velocity = Vector3.ZERO; tr.pv = Vector3.ZERO; tr.reset_physics_interpolation()

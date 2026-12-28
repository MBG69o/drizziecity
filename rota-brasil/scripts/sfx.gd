class_name Sfx extends Node
var main: Node
var L := {}
var S := {}
var radio: AudioStreamPlayer
var track := 0
const TR := ["radio1", "radio2", "radio3"]
const TN := ["Moda da Serra Azul", "Baião do Quilômetro Cem", "Bossa de Domingo"]
var last_gear := 1
var was_brake := false
var bl := false
func _loop(n: String) -> void:
	var p := AudioStreamPlayer.new(); var s: AudioStreamOggVorbis = load("res://assets/audio/%s.ogg" % n); s.loop = true; p.stream = s; p.bus = "SFX"; p.volume_db = -80; add_child(p); p.play(); L[n] = p
func _ready() -> void:
	for n in ["engine", "engine_hi", "road", "wind", "rain", "horn", "night", "day", "beep"]: _loop(n)
	for n in ["air", "gear", "tick", "crash", "thunder", "door", "cash", "ui"]: var p := AudioStreamPlayer.new(); p.stream = load("res://assets/audio/%s.ogg" % n); p.bus = "SFX"; p.max_polyphony = 3; add_child(p); S[n] = p
	radio = AudioStreamPlayer.new(); radio.bus = "Radio"; add_child(radio); radio.finished.connect(func(): next_track(0 if track >= 2 else track + 1))
func one(n: String, db := 0.0, pitch := 1.0) -> void: S[n].volume_db = db; S[n].pitch_scale = pitch; S[n].play()
func next_track(i: int) -> void:
	track = i
	if i < 0: radio.stop(); G.say("Rádio desligado"); return
	radio.stream = load("res://assets/audio/%s.ogg" % TR[i]); radio.play(); G.say("Rádio Estrada: %s" % TN[i])
func cycle() -> void: next_track(track + 1 if radio.playing and track < 2 else (-1 if radio.playing else 0))
func v(n: String, x: float, dt: float) -> void: L[n].volume_db = lerpf(L[n].volume_db, linear_to_db(maxf(x, 0.0002)), minf(1, dt * 9))
func _process(dt: float) -> void:
	var t: Truck = main.truck
	if not t: return
	var inn := 0.62 if main.cam_mode == 1 else 1.0; var sp := absf(t.vf); var hi := clampf((t.rpm - 900) / 1100.0, 0, 1); var o := float(t.on)
	L.engine.pitch_scale = clampf(t.rpm / 1000.0, 0.3, 2.6); L.engine_hi.pitch_scale = clampf(t.rpm / 1600.0, 0.3, 2.0); v("engine", o * (0.34 + 0.32 * t.throttle) * inn, dt); v("engine_hi", o * hi * (0.12 + 0.34 * t.throttle) * inn, dt)
	v("road", clampf(sp / 26, 0, 1) * 0.42 * float(t.grounded > 0) * (1.4 if t.dirt else 1.0), dt); L.road.pitch_scale = clampf(0.6 + sp / 40, 0.5, 1.5); v("wind", clampf((sp - 10) / 25, 0, 1) * 0.3 / inn * 0.7, dt); v("rain", Sky3D.rain * 0.6, dt); v("horn", 0.75 if main.horn else 0.0, dt * 4); v("night", Sky3D.night * 0.22 * (1 - clampf(sp / 12, 0, 1)) * (1 - Sky3D.rain), dt); v("day", (1 - Sky3D.night) * 0.16 * (1 - clampf(sp / 12, 0, 1)) * (1 - Sky3D.rain), dt); v("beep", 0.2 if t.dir < 0 and t.on else 0.0, dt)
	if t.gear != last_gear: last_gear = t.gear; one("gear", -14)
	var b = t.brake > 0.1
	if was_brake and not b and sp < 9: one("air", -9, randf_range(0.9, 1.1))
	was_brake = b; var k = t.rig.blink != 0 and t.rig.bt < 0.4
	if k != bl and t.rig.blink != 0: one("tick", -14, 1.0 if k else 0.85)
	bl = k

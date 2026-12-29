extends SceneTree
## Simula motoristas para medir o servidor: --host=IP --porta=27120 --n=60 --nomes=BR-101,BR-116 --seg=30 --espalha=metros (ou --salas=1 para salas com senha)
var A := {host = "127.0.0.1", porta = "27120", n = "50", seg = "30", espalha = "800", nomes = "Servidor", salas = "0"}
var nm: PackedStringArray; var L := []; var t := 0.0; var env := 0; var rec := 0; var ok := 0; var vis := {}; var neg := {}; var rtt := 0.0
func _initialize() -> void:
	for a in OS.get_cmdline_user_args(): var q := a.trim_prefix("--").split("="); A[q[0]] = q[1]
	Engine.max_fps = 60
	nm = A.nomes.split(",")
	for i in int(A.n):
		var h := ENetConnection.new(); h.create_host(1, 2); var p := h.connect_to_host(A.host, int(A.porta), 2, 0); var e := float(A.espalha); L.append({h = h, p = p, a = randf() * TAU, c = Vector2(25000 + randf_range(-e, e), 12500 + randf_range(-e, e)), ok = false, q = randf() * 0.1, i = i, v = 0})
func sha(b: PackedByteArray) -> PackedByteArray: var h := HashingContext.new(); h.start(HashingContext.HASH_SHA256); h.update(b); return h.finish()
func _process(dt: float) -> bool:
	t += dt
	for b in L:
		for k in 200:
			var e: Array = b.h.service(0)
			if e[0] == ENetConnection.EVENT_NONE or e[0] == ENetConnection.EVENT_ERROR: break
			if e[0] == ENetConnection.EVENT_DISCONNECT: b.ok = false
			if e[0] == ENetConnection.EVENT_RECEIVE:
				var d: PackedByteArray = b.p.get_packet(); rec += d.size() + 36
				if e[3] == 1: continue
				var m = bytes_to_var(d)
				match m[0]:
					"nonce": b.nonce = m[1]; b.w = 0.0 if b.i % 15 == 0 else 1.5
					"ok": b.ok = true; ok += 1; b.p.send(0, var_to_bytes(["info", "muricoca", "t_bau", Color.RED]), 1)
					"ve": b.v += 1
					"some": b.v -= 1
					"nao": neg[m[1]] = neg.get(m[1], 0) + 1
		if b.has("nonce"):
			b.w -= dt
			if b.w <= 0:
				var k := sha("x".to_utf8_buffer()); var cr: bool = b.i % 15 == 0
				if A.salas == "1": b.p.send(0, var_to_bytes(["oi", 3, "Bot %d" % b.i, "criar" if cr else "entrar", "SALA%d" % (b.i / 15), k if cr else sha(b.nonce + k), 16]), 1)
				else: b.p.send(0, var_to_bytes(["oi", 3, "Bot %d" % b.i, "pub", nm[b.i % nm.size()], PackedByteArray(), 16]), 1)
				b.erase("nonce")
		b.q -= dt
		if b.ok and b.q <= 0:
			b.q = 0.1; b.a += 0.008; var p: Vector2 = b.c + Vector2.from_angle(b.a) * 250; var s := PackedByteArray(); s.resize(41); s.encode_u32(0, Time.get_ticks_msec()); s.encode_s32(4, int(p.x * 1000)); s.encode_s32(8, 90000); s.encode_s32(12, int(p.y * 1000)); s.encode_s16(22, 32767); s.encode_s16(39, 32767); b.p.send(1, s, 0); env += 77
	if t > float(A.seg):
		var v := 0
		for b in L:
			v += b.v
			if b.ok: rtt = maxf(rtt, b.p.get_statistic(ENetPacketPeer.PEER_ROUND_TRIP_TIME))
		print("CARGA porta=%s entraram=%d de %s negados=%s veem=%.1f subida/jogador=%.1f kB/s descida/jogador=%.1f kB/s rtt_max=%d ms" % [A.porta, ok, A.n, neg, float(v) / L.size(), env / t / L.size() / 1000, rec / t / L.size() / 1000, rtt])
		for b in L: b.p.peer_disconnect_now()
		quit()
	return false

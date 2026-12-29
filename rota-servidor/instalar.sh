#!/bin/bash
# Instala (ou atualiza) os servidores do Rota Brasil em uma VPS Ubuntu 22.04/24.04 ou Debian 12.
# uso: sudo bash instalar.sh
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Rode com: sudo bash instalar.sh"; exit 1; }
V=4.7.2; D=/opt/rota-brasil; MAX=${MAX:-15}
case "$(uname -m)" in
  x86_64) A=x86_64; H=9aa00f7a605200940bce3027a567b782f49bd8e940dd06ae9e987bd65aee1b1467edd56ed84fcdcbdd44354bf613bdbb4e5d2913e925850368e150c59ed54c65;;
  aarch64) A=arm64; H=dd59918da086bd49bde2f5450b5e567ff8650cbde9abbd7b8f4ca1197ff8c609baa38834666d032deafb47099078d7822279e2a0e06e5665745468f26533e7e2;;
  *) echo "Processador não suportado: $(uname -m)"; exit 1;;
esac
echo "1/4 Pacotes"; export DEBIAN_FRONTEND=noninteractive; apt-get update -q; apt-get install -y -q curl unzip ca-certificates libfontconfig1 >/dev/null
echo "2/4 Motor do servidor"; mkdir -p "$D"
if [ ! -x "$D/godot-$V" ]; then
  T=$(mktemp -d); curl -fL --retry 3 -o "$T/g.zip" "https://github.com/godotengine/godot/releases/download/$V-stable/Godot_v$V-stable_linux.$A.zip"
  echo "$H  $T/g.zip" | sha512sum -c --quiet; unzip -q "$T/g.zip" -d "$T"; install -m 755 "$T/Godot_v$V-stable_linux.$A" "$D/godot-$V"; rm -rf "$T"
fi
echo "3/4 Servidores"; id rota >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin rota
cat > "$D/project.godot" <<'FIM_DO_ARQUIVO'
config_version=5

[application]

config/name="Rota Brasil Servidor"
config/features=PackedStringArray("4.7")

FIM_DO_ARQUIVO
cat > "$D/servidor.gd" <<'FIM_DO_ARQUIVO'
extends SceneTree
## Servidor dedicado do Rota Brasil. Sem graficos: recebe a posicao de cada caminhao e repassa so a quem esta perto.
## uso: godot --headless --path . --script servidor.gd -- --porta=27120 --nomes=BR-101,BR-116,BR-153,BR-163 --max=15
##      godot --headless --path . --script servidor.gd -- --porta=27125 --salas --max=15   (salas com ID e senha)
## A consulta de lista (jogadores e ping) responde em UDP na porta + 100.
const VER := 3
const TAM := 41            # bytes de um estado
const HZ := 15.0
const VE := 1400.0         # alcance de visao (m) para aparecer e para sumir
const DEIXA := 1700.0
const LIM := 112000000     # borda do mapa em mm
const CLIMAS := ["LIMPO", "NUBLADO", "CHUVA", "TEMPESTADE", "NEBLINA"]
const MAX_SALAS := 20

class Cli:
	var peer: ENetPacketPeer; var id := 0; var nome := ""; var sala: Sala; var nonce := PackedByteArray(); var t0 := 0; var ip := ""
	var pos := Vector3.ZERO; var tem := false; var raw := PackedByteArray(); var novo := false
	var info := []; var solta := []; var sp := Vector3.ZERO; var ve := {}; var cap := 16; var n := 0; var fala := 0
class Sala:
	var id := ""; var hash := PackedByteArray(); var gente := {}; var maxp := 32; var tempo := 9.0; var clima := "LIMPO"; var hold := 240.0; var vazia := 0

var porta := 27120
var nomes: PackedStringArray = ["Servidor"]   # cada nome e um servidor isolado, com suas proprias vagas
var maxp := 15
var privado := false
var host := ENetConnection.new()
var inf := PacketPeerUDP.new()
var salas := {}
var clis := {}             # id -> Cli
var erros := {}            # ip|sala -> [quantidade, expira]
var prox := 1
var acc := 0.0
var seg := 0.0
var vez := 0
var minuto := 0.0
var gasto := 0
var picos := 0
var crip := Crypto.new()

func _initialize() -> void:
	for a in OS.get_cmdline_user_args():
		var q := a.split("=")
		match q[0]:
			"--porta": porta = int(q[1])
			"--nomes": nomes = q[1].split(",", false)
			"--max": maxp = clampi(int(q[1]), 1, 200)
			"--salas": privado = true
	Engine.max_fps = 60
	if host.create_host_bound("0.0.0.0", porta, (MAX_SALAS if privado else nomes.size()) * maxp + 40, 2) != OK: printerr("porta UDP %d ocupada" % porta); quit(1); return
	if inf.bind(porta + 100, "0.0.0.0") != OK: printerr("porta UDP %d ocupada" % (porta + 100)); quit(1); return
	if not privado: for n in nomes: var s := Sala.new(); s.id = n.left(16); s.maxp = maxp; s.tempo = randf_range(6, 16); salas[s.id] = s
	print("Rota Brasil na porta UDP %d (consulta %d): %s, %d vagas em cada" % [porta, porta + 100, "ate %d salas com senha" % MAX_SALAS if privado else ", ".join(nomes), maxp])

func _process(dt: float) -> bool:
	var u := Time.get_ticks_usec(); _consulta()
	for i in 20000:
		var e: Array = host.service(0)
		match e[0]:
			ENetConnection.EVENT_CONNECT: _entrou(e[1])
			ENetConnection.EVENT_DISCONNECT: _saiu(e[1])
			ENetConnection.EVENT_RECEIVE: _pacote(e[1], e[1].get_packet(), e[3])
			_: break
	acc += dt
	if acc >= 1.0 / HZ: acc = fmod(acc, 1.0 / HZ); _envia()
	vez = (vez + 1) % 60
	for id in clis: if id % 60 == vez and clis[id].sala: _visao(clis[id])
	seg += dt
	if seg >= 1.0: _segundo(seg); seg = 0.0
	u = Time.get_ticks_usec() - u; gasto += u; picos = maxi(picos, u); minuto += dt
	if minuto >= 60.0:
		if clis.size() > 0: print("%s jogadores=%d salas=%d cpu=%.1f%% pico=%.1fms" % [Time.get_datetime_string_from_system(), clis.size(), salas.size(), gasto / minuto / 10000.0, picos / 1000.0])
		minuto = 0.0; gasto = 0; picos = 0
	return false

func _consulta() -> void:
	for i in 200:
		if inf.get_available_packet_count() == 0: return
		var p := inf.get_packet()
		if p.size() < 480 or p.slice(0, 5).get_string_from_ascii() != "ROTA?": continue   # pedido maior que a resposta: nao serve para amplificar ataque
		var r := JSON.stringify({v = VER, max = maxp, k = p.decode_u32(8), s = [] if privado else salas.values().map(func(s): return [s.id, s.gente.size()])}).to_utf8_buffer()
		if r.size() > 480: continue
		inf.set_dest_address(inf.get_packet_ip(), inf.get_packet_port()); inf.put_packet(r)

func _env(c: Cli, canal: int, b: PackedByteArray, f: int) -> void: if c.peer.get_state() == ENetPacketPeer.STATE_CONNECTED: c.peer.send(canal, b, f)
func _manda(c: Cli, m: Array) -> void: _env(c, 0, var_to_bytes(m), ENetPacketPeer.FLAG_RELIABLE)
func _todos(s: Sala, m: Array, menos := 0) -> void:
	var b := var_to_bytes(m)
	for id in s.gente: if id != menos: _env(s.gente[id], 0, b, ENetPacketPeer.FLAG_RELIABLE)
func _nega(c: Cli, m: String) -> void: _manda(c, ["nao", m]); c.peer.peer_disconnect_later()

func _entrou(p: ENetPacketPeer) -> void:
	while clis.has(prox): prox = prox % 65000 + 1
	var c := Cli.new(); c.peer = p; c.id = prox; prox = prox % 65000 + 1; c.ip = p.get_remote_address(); c.t0 = Time.get_ticks_msec(); c.nonce = crip.generate_random_bytes(16); clis[c.id] = c; p.set_meta("id", c.id); p.set_timeout(32, 10000, 25000)
	_manda(c, ["nonce", c.nonce])
func _saiu(p: ENetPacketPeer) -> void:
	var c: Cli = clis.get(p.get_meta("id", 0)); p.remove_meta("id")
	if c == null: return
	clis.erase(c.id)
	if c.sala:
		c.sala.gente.erase(c.id); c.sala.vazia = Time.get_ticks_msec(); _todos(c.sala, ["sai", c.id])
		for o in c.sala.gente.values(): o.ve.erase(c.id)
	c.sala = null; c.ve.clear()

func _pacote(p: ENetPacketPeer, b: PackedByteArray, canal: int) -> void:
	var c: Cli = clis.get(p.get_meta("id", 0))
	if c == null: return
	c.n += 1
	if c.n > 40:
		if c.n > 400: p.peer_disconnect_now(); _saiu(p)
		return
	if canal == 1:
		if c.sala == null or b.size() != TAM: return
		var x := b.decode_s32(4); var y := b.decode_s32(8); var z := b.decode_s32(12)
		if absi(x) > LIM or absi(z) > LIM or absi(y) > 9000000: return
		c.raw = PackedByteArray([c.id & 255, c.id >> 8]); c.raw.append_array(b); c.novo = true; c.tem = true; c.pos = Vector3(x, y, z) * 0.001; return
	if b.size() < 4 or b.size() > 600: return
	var m = bytes_to_var(b)
	if not m is Array or m.is_empty() or not m[0] is String: return
	if c.sala == null:
		if m[0] == "oi": _oi(c, m)
	else:
		match m[0]:
			"info": if m.size() == 4 and m[1] is String and m[2] is String and m[3] is Color and m[1].length() < 16 and m[2].length() < 16: c.info = m.slice(1); _vizinhos(c, ["ve", c.id, c.info])
			"solta":
				if m.size() == 2 and m[1] is Array and (m[1].is_empty() or (m[1].size() == 5 and m[1][0] is String and m[1][0].length() < 16 and m[1][1] is float and m[1][2] is float and m[1][3] is float and m[1][4] is Quaternion)):
					c.solta = m[1]
					if not c.solta.is_empty(): c.sp = Vector3(m[1][1], m[1][2], m[1][3])
					_vizinhos(c, ["solta", c.id, c.solta])
			"fala": if m.size() == 2 and m[1] is int and m[1] >= 0 and m[1] < 32 and Time.get_ticks_msec() - c.fala > 1500: c.fala = Time.get_ticks_msec(); _fala(c, m[1])
			"onde": if privado and m.size() == 2 and m[1] is int and c.sala.gente.has(m[1]) and c.sala.gente[m[1]].tem: _manda(c, ["pos", c.sala.gente[m[1]].pos])
# frase pronta: quem esta perto ouve; em sala privada, todos
func _fala(c: Cli, i: int) -> void:
	if privado: _todos(c.sala, ["fala", c.id, i], c.id)
	else: _vizinhos(c, ["fala", c.id, i])
func _vizinhos(c: Cli, m: Array) -> void:
	var b := var_to_bytes(m)
	for o in c.sala.gente.values(): if o.ve.has(c.id): _env(o, 0, b, ENetPacketPeer.FLAG_RELIABLE)

func _oi(c: Cli, m: Array) -> void:
	if m.size() != 7 or not m[1] is int or not m[2] is String or not m[3] is String or not m[4] is String or not m[5] is PackedByteArray or not m[6] is int: _nega(c, "Pedido inválido"); return
	if m[1] != VER: _nega(c, "Atualize o jogo para entrar neste servidor" if m[1] < VER else "Servidor desatualizado"); return
	c.nome = _limpa(m[2]); c.cap = clampi(m[6], 4, 24); var s: Sala
	if not privado:
		if m[3] != "pub" or not salas.has(m[4]): _nega(c, "Este servidor não existe mais"); return
		s = salas[m[4]]
	else:
		var id: String = m[4].to_upper(); var h: PackedByteArray = m[5]
		if h.size() != 32: _nega(c, "Senha inválida"); return
		if m[3] == "criar":
			if id == "": id = _sorteia()
			if not _id_ok(id): _nega(c, "O ID precisa ter de 4 a 12 letras ou números"); return
			if salas.has(id): _nega(c, "Já existe uma sala com esse ID"); return
			if salas.size() >= MAX_SALAS: _nega(c, "Limite de salas atingido. Tente mais tarde"); return
			s = Sala.new(); s.id = id; s.hash = h; s.maxp = maxp; s.tempo = 8.0; s.vazia = Time.get_ticks_msec(); salas[id] = s
		else:
			var k := c.ip + "|" + id; var e: Array = erros.get(k, [0, 0])
			if e[0] >= 10 and Time.get_ticks_msec() < e[1]: _nega(c, "Muitas tentativas. Espere 10 minutos"); return
			var ok := false
			if salas.has(id): s = salas[id]; ok = crip.constant_time_compare(_sha(c.nonce + s.hash), h)
			if not ok: erros[k] = [(e[0] if Time.get_ticks_msec() < e[1] else 0) + 1, Time.get_ticks_msec() + 600000]; _nega(c, "ID ou senha incorretos"); return
	if s.gente.size() >= s.maxp: _nega(c, "Servidor cheio"); return
	var l := []
	for o in s.gente.values(): l.append([o.id, o.nome])
	c.sala = s; s.gente[c.id] = c; _manda(c, ["ok", c.id, s.id, s.maxp, s.tempo, s.clima, l, privado]); _todos(s, ["entra", c.id, c.nome], c.id)
func _limpa(t: String) -> String:
	var o := ""
	for ch in t.left(40): if ch.unicode_at(0) >= 32 and ch.unicode_at(0) < 0x2000 and ch.unicode_at(0) != 127: o += ch
	o = o.strip_edges().left(20); return o if o != "" else "Motorista"
func _id_ok(t: String) -> bool:
	if t.length() < 4 or t.length() > 12: return false
	for ch in t: if not ch in "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789": return false
	return true
func _sorteia() -> String:
	while true:
		var o := ""
		for b in crip.generate_random_bytes(6): o += "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]
		if not salas.has(o): return o
	return ""
func _sha(b: PackedByteArray) -> PackedByteArray: var h := HashingContext.new(); h.start(HashingContext.HASH_SHA256); h.update(b); return h.finish()

# quem cada jogador enxerga: os mais proximos, ate o limite do aparelho dele (1x por segundo)
func _visao(c: Cli) -> void:
	if not c.tem: return
	var l := []; var cx := c.pos.x; var cz := c.pos.z
	for o: Cli in c.sala.gente.values():
		if o == c or not o.tem or o.info.is_empty(): continue
		var dx := o.pos.x - cx; var dz := o.pos.z - cz; var d := dx * dx + dz * dz
		if not o.solta.is_empty(): dx = o.sp.x - cx; dz = o.sp.z - cz; d = minf(d, dx * dx + dz * dz)
		var lim := DEIXA if c.ve.has(o.id) else VE
		if d < lim * lim: l.append([d * (0.7 if c.ve.has(o.id) else 1.0), o.id])
	if l.size() > c.cap: l.sort(); l.resize(c.cap)
	var q := {}
	for e in l: q[e[1]] = true
	for id in c.ve.keys(): if not q.has(id): c.ve.erase(id); _manda(c, ["some", id])
	for id in q:
		if not c.ve.has(id):
			var o: Cli = c.sala.gente[id]; c.ve[id] = true; _manda(c, ["ve", id, o.info])
			if not o.solta.is_empty(): _manda(c, ["solta", id, o.solta])
func _envia() -> void:
	for s: Sala in salas.values():
		var g := s.gente
		if g.size() < 2: continue
		for c: Cli in g.values():
			var b := PackedByteArray()
			for id in c.ve: var o: Cli = g[id]; if o.novo: b.append_array(o.raw)
			if b.size() > 0: _env(c, 1, b, 0)
		for c: Cli in g.values(): c.novo = false
func _segundo(dt: float) -> void:
	var t := Time.get_ticks_msec()
	for id in clis.keys():
		var c: Cli = clis[id]; c.n = 0
		if c.sala == null and t - c.t0 > 8000: c.peer.peer_disconnect_now(); _saiu(c.peer)
	for s: Sala in salas.values():
		if privado and s.gente.is_empty():
			if t - s.vazia > 600000: salas.erase(s.id)
			continue
		s.tempo = fmod(s.tempo + dt / 75.0, 24.0); s.hold -= dt
		if s.hold <= 0:
			s.hold = randf_range(150, 330); var r := randf()
			match s.clima:
				"LIMPO": s.clima = "NUBLADO" if r < 0.45 else ("NEBLINA" if r < 0.52 and s.tempo < 9 else "LIMPO")
				"NUBLADO": s.clima = "CHUVA" if r < 0.4 else ("TEMPESTADE" if r < 0.5 else "LIMPO")
				_: s.clima = "NUBLADO" if r < 0.5 else "LIMPO"
			_todos(s, ["ceu", s.tempo, s.clima])
		elif int(s.hold) % 20 == 0: _todos(s, ["ceu", s.tempo, s.clima])
	if erros.size() > 5000: erros.clear()

FIM_DO_ARQUIVO
mkdir -p /var/lib/rota-brasil; chown rota /var/lib/rota-brasil
# 20 servidores de $MAX vagas: 4 por processo, para gastar menos memoria
i=0; for n in BR-101,BR-153,BR-040,BR-262 BR-116,BR-163,BR-050,BR-316 BR-230,BR-060,BR-364,BR-232 BR-381,BR-070,BR-174,BR-242 BR-319,BR-135,BR-158,BR-222; do echo "ARGS=--porta=$((27120+i)) --nomes=$n --max=$MAX" > "$D/$((i+1)).conf"; i=$((i+1)); done
echo "ARGS=--porta=27125 --salas --max=$MAX" > "$D/salas.conf"
cat > /etc/systemd/system/rota@.service <<FIM
[Unit]
Description=Rota Brasil servidor %i
After=network-online.target
Wants=network-online.target
[Service]
User=rota
EnvironmentFile=$D/%i.conf
Environment=HOME=/var/lib/rota-brasil
WorkingDirectory=$D
ExecStart=$D/godot-$V --headless --path $D --script servidor.gd -- \$ARGS
Restart=always
RestartSec=3
MemoryMax=600M
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/rota-brasil $D
[Install]
WantedBy=multi-user.target
FIM
echo "4/4 Ligando"
if command -v ufw >/dev/null; then ufw allow 27120:27125/udp >/dev/null; ufw allow 27220:27225/udp >/dev/null; fi
systemctl daemon-reload
for x in 1 2 3 4 5 salas; do systemctl enable -q "rota@$x"; systemctl restart "rota@$x"; done
sleep 3; R=0; for x in 1 2 3 4 5 salas; do if systemctl is-active -q "rota@$x"; then echo "  rota@$x no ar"; else echo "  rota@$x NÃO subiu: journalctl -u rota@$x -n 30"; R=1; fi; done
[ $R = 0 ] && echo "Pronto. Libere também no painel da hospedagem as portas UDP 27120-27125 e 27220-27225."
echo "IP desta máquina: $(hostname -I | cut -d" " -f1)"; exit $R

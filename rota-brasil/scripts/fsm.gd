class_name FSM extends RefCounted
## Maquina de estados finitos generica: caminhao, transito, missoes e fluxo do jogo
signal changed(from: StringName, to: StringName)
var st: StringName = &""
var t := 0.0
var _s := {}
func add(n: StringName, enter := Callable(), update := Callable(), leave := Callable()) -> FSM:
	_s[n] = [enter, update, leave]; return self
func go(n: StringName) -> void:
	if n == st: return
	if st != &"" and _s[st][2].is_valid(): _s[st][2].call()
	var o := st; st = n; t = 0.0
	if _s[n][0].is_valid(): _s[n][0].call()
	changed.emit(o, n)
func tick(d: float) -> void:
	t += d
	if st != &"" and _s[st][1].is_valid(): _s[st][1].call(d)
func is_(n: StringName) -> bool: return st == n

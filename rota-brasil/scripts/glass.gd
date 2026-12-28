class_name Glass extends ColorRect
## Painel de vidro fosco desenhado atras do pai
static func make(par: Control, r: Rect2, rad := 16.0, ring := 0.0, dark := 0.5) -> Glass:
	var g := Glass.new(); g.mouse_filter = Control.MOUSE_FILTER_IGNORE; g.show_behind_parent = true; g.material = ShaderMaterial.new(); g.set_meta("p", [rad, ring, dark]); par.add_child(g); g.skin(); g.fit(r); return g
func skin() -> void:
	var flat: bool = G.q.nm == "Baixo" or RenderingServer.get_current_rendering_method() == "gl_compatibility"; var p: Array = get_meta("p"); material.shader = M.sh("glass_flat" if flat else "glass_ui"); material.set_shader_parameter("rad", p[0]); material.set_shader_parameter("ring", p[1]); material.set_shader_parameter("dark", p[2]); material.set_shader_parameter("sz", size)
func fit(r: Rect2) -> void: position = r.position; size = r.size; material.set_shader_parameter("sz", r.size)

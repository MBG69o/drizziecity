class_name MotionBlurFX extends CompositorEffect
## Desfoque de movimento por objeto (vetores de movimento) em compute shader
var rd: RenderingDevice
var sh: RID
var pipe: RID
var samp: RID
var strength := 0.55
func _init() -> void:
	effect_callback_type = EFFECT_CALLBACK_TYPE_POST_TRANSPARENT; needs_motion_vectors = true; access_resolved_color = true; RenderingServer.call_on_render_thread(_setup)
func _setup() -> void:
	rd = RenderingServer.get_rendering_device()
	if not rd: return
	var f: RDShaderFile = load("res://shaders/motion_blur.glsl"); sh = rd.shader_create_from_spirv(f.get_spirv())
	if sh.is_valid(): pipe = rd.compute_pipeline_create(sh)
	var s := RDSamplerState.new(); s.min_filter = RenderingDevice.SAMPLER_FILTER_LINEAR; s.mag_filter = RenderingDevice.SAMPLER_FILTER_LINEAR; samp = rd.sampler_create(s)
func _notification(w: int) -> void:
	if w == NOTIFICATION_PREDELETE and sh.is_valid() and rd: rd.free_rid(sh); rd.free_rid(samp)
func _u(t: int, b: int, ids: Array) -> RDUniform:
	var u := RDUniform.new(); u.uniform_type = t; u.binding = b
	for i in ids: u.add_id(i)
	return u
func _render_callback(_t: int, data: RenderData) -> void:
	if not rd or not pipe.is_valid(): return
	var b: RenderSceneBuffersRD = data.get_render_scene_buffers()
	if not b: return
	var size := b.get_internal_size()
	if size.x == 0 or not b.has_texture("render_buffers", "velocity"): return
	if not b.has_texture("mb", "tmp"): b.create_texture("mb", "tmp", RenderingDevice.DATA_FORMAT_R16G16B16A16_SFLOAT, RenderingDevice.TEXTURE_USAGE_STORAGE_BIT | RenderingDevice.TEXTURE_USAGE_SAMPLING_BIT, RenderingDevice.TEXTURE_SAMPLES_1, size, 1, 1, true, false)
	var col := b.get_color_layer(0); var vel := b.get_velocity_layer(0); var tmp := b.get_texture("mb", "tmp")
	for pass_ in 2:
		var dst := tmp if pass_ == 0 else col; var src := col if pass_ == 0 else tmp
		var us := UniformSetCacheRD.get_cache(sh, 0, [_u(RenderingDevice.UNIFORM_TYPE_IMAGE, 0, [dst]), _u(RenderingDevice.UNIFORM_TYPE_SAMPLER_WITH_TEXTURE, 1, [samp, vel]), _u(RenderingDevice.UNIFORM_TYPE_SAMPLER_WITH_TEXTURE, 2, [samp, src])])
		var pc := PackedFloat32Array([size.x, size.y, strength, float(pass_)]).to_byte_array(); var cl := rd.compute_list_begin(); rd.compute_list_bind_compute_pipeline(cl, pipe); rd.compute_list_bind_uniform_set(cl, us, 0); rd.compute_list_set_push_constant(cl, pc, pc.size()); rd.compute_list_dispatch(cl, (size.x + 7) / 8, (size.y + 7) / 8, 1); rd.compute_list_end()

shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled;
uniform float power=1.; uniform vec3 col : source_color=vec3(1.,.93,.8); global uniform float rain; global uniform float night;
varying vec3 n; void vertex(){ n=NORMAL; }
void fragment(){ float f=pow(clamp(abs(dot(NORMAL,VIEW)),0.,1.),2.); ALBEDO=col*power; ALPHA=f*pow(1.-UV.y,2.2)*(.05+.10*rain)*(.15+.85*night); }

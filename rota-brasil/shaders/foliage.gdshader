shader_type spatial;
render_mode cull_disabled, diffuse_lambert_wrap, specular_schlick_ggx;
uniform sampler2D tex : source_color, filter_linear_mipmap, repeat_disable; uniform vec3 tint : source_color=vec3(1.); uniform vec3 flower : source_color=vec3(1.,.75,.05); uniform float flowers=0.; uniform float sway=1.;
global uniform vec3 wind; global uniform float wetness; global uniform vec3 world_off;
varying vec4 vc; varying float rnd; varying vec3 tv;
void vertex(){
	vec3 o=MODEL_MATRIX[3].xyz+world_off; rnd=fract(sin(dot(floor(o.xz),vec2(12.9898,78.233)))*43758.5453); vc=COLOR; tv=INSTANCE_CUSTOM.rgb;
#ifdef LEVE
	VERTEX.xz+=vec2(sin(TIME*2.6+vc.g*31.+rnd*6.),cos(TIME*2.2+vc.g*17.+rnd*6.))*(.05*vc.r+.0006*VERTEX.y*VERTEX.y)*sway*(.5+length(wind)*.5);
#else
	float h=max(VERTEX.y,0.); vec3 wp=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz; float g=.5+.5*sin(TIME*.7+dot(o.xz,vec2(.021,.017))); float a=length(wind)*(.4+g);
	vec3 s=wind*sin(TIME*1.3+rnd*6.28+h*.12)*h*h*.0011*a; // tronco inteiro
	s+=vec3(sin(TIME*3.1+vc.g*31.+wp.x),sin(TIME*2.7+vc.g*17.)*.6,cos(TIME*3.7+vc.g*23.+wp.z))*.075*vc.r*a; // folhas
	VERTEX+=(inverse(mat3(MODEL_MATRIX))*s)*sway;
#endif
}
void fragment(){
	vec4 c=texture(tex,UV); if(c.a<.42) discard;
	vec3 k=mix(vec3(1.),tv,step(.01,tv.r+tv.g)); float fl=step(1.-flowers,fract(vc.g*7.3+rnd)); vec3 col=c.rgb*tint*k*mix(.8,1.2,rnd); col=mix(col,flower*(.5+c.g),fl);
	ALBEDO=col*mix(.45,1.,vc.b)*mix(1.,.75,wetness); ROUGHNESS=mix(.72,.38,wetness); SPECULAR=.25; AO=vc.b; if(!FRONT_FACING) NORMAL=normalize(NORMAL); BACKLIGHT=col*vec3(.55,.6,.2);
	NORMAL=FRONT_FACING?NORMAL:-NORMAL;
}

shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform vec3 color : source_color=vec3(.7,.05,.03); uniform float flake=.6; uniform float dirt=.15; uniform sampler2D macro : repeat_enable, filter_linear_mipmap; uniform sampler2D drops : hint_normal, repeat_enable, filter_linear_mipmap;
global uniform float wetness; varying vec3 lp; varying vec3 ln;
void vertex(){ lp=VERTEX; ln=NORMAL; }
void fragment(){
	vec3 a=abs(ln); vec2 q=a.y>a.x&&a.y>a.z?lp.xz:(a.x>a.z?lp.zy:lp.xy); float fr=pow(1.-clamp(dot(NORMAL,VIEW),0.,1.),3.); vec3 m=texture(macro,q*.23).rgb; float sp=texture(macro,q*9.).b;
	vec3 c=color*(1.+flake*(sp-.5)*.35); c=mix(c,color*1.35+.02,fr*.4);
	float d=clamp(dirt*(1.6-lp.y*.45)+dirt*.6*m.g-.12,0.,1.)*smoothstep(.25,.7,m.g+.25*dirt+.2); c=mix(c,vec3(.30,.19,.12),d*(1.-wetness*.5));
	ALBEDO=c; METALLIC=.25*flake; ROUGHNESS=mix(.32,.92,d); CLEARCOAT=1.-d; CLEARCOAT_ROUGHNESS=.04; SPECULAR=.55;
	if(wetness>.02){ vec3 n=texture(drops,q*1.6).xyz*2.-1.; NORMAL=normalize(NORMAL+vec3(n.xy*.10*wetness*(1.-d),0.)); ROUGHNESS=mix(ROUGHNESS,.12,wetness*.6); }
}

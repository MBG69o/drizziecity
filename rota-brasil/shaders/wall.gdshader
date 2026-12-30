shader_type spatial;
// materiais modulares: 0 reboco 1 tijolo 2 telha 3 metal 4 concreto 5 madeira
uniform sampler2DArray alb : source_color, filter_linear_mipmap_anisotropic, repeat_enable; uniform sampler2DArray nrh : filter_linear_mipmap_anisotropic, repeat_enable;
uniform float layer=0.; uniform float uvs=.33; uniform vec3 tint : source_color=vec3(1.); uniform float inst=0.; uniform float metal=0.; uniform float bump=1.;
global uniform float wetness; varying vec3 ic; varying float ly;
void vertex(){ ic=mix(vec3(1.),INSTANCE_CUSTOM.rgb,inst*step(.01,INSTANCE_CUSTOM.r+INSTANCE_CUSTOM.g)); ly=VERTEX.y; }
void fragment(){
	vec2 uv=UV*uvs; vec4 n=texture(nrh,vec3(uv,layer)); vec3 c=texture(alb,vec3(uv,layer)).rgb*tint*ic;
	c*=mix(vec3(.62,.52,.44),vec3(1.),smoothstep(-.1,1.4,ly+n.a*.5)); // sujeira na base
#ifndef LEVE
	vec3 dp1=dFdx(VERTEX),dp2=dFdy(VERTEX); vec2 d1=dFdx(UV),d2=dFdy(UV); vec3 a=cross(dp2,NORMAL),b=cross(NORMAL,dp1); vec3 T=a*d1.x+b*d2.x,B=a*d1.y+b*d2.y; float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12)); vec2 q=(n.xy*2.-1.)*bump;
	NORMAL=normalize(NORMAL+(T*im)*q.x+(B*im)*q.y);
#endif
	ALBEDO=c*mix(1.,.72,wetness); ROUGHNESS=mix(n.b,n.b*.45,wetness); METALLIC=metal*.7; AO=mix(.7,1.,n.a);
}

shader_type spatial;
render_mode specular_schlick_ggx;
// painel de mensagem: matriz de LEDs procedural, emissiva, com texto rolando ponto a ponto
uniform sampler2D fixo : filter_linear_mipmap, repeat_disable; uniform sampler2D rola : filter_linear_mipmap, repeat_disable; uniform sampler2D chuva : filter_linear_mipmap, repeat_disable;
uniform vec2 grade=vec2(88.,26.); uniform float linhas=2.; uniform float passo=15.; uniform float forca=3.2; uniform vec3 cor : source_color=vec3(1.,.42,.04); uniform vec3 cor2 : source_color=vec3(1.,.62,.12);
global uniform float night; global uniform float rain;
float le(sampler2D t,vec2 c,float lo){ vec2 s=vec2(textureSize(t,0)); if(c.x<0.||c.y<0.||c.x>=s.x||c.y>=s.y) return 0.; return mix(texelFetch(t,ivec2(c),0).r,texture(t,(c+.5)/s).r,lo); }
void fragment(){
	vec2 g=UV*grade; vec2 c=floor(g), f=fract(g)-.5; vec2 fw=fwidth(g); float lo=smoothstep(.45,1.1,max(fw.x,fw.y));
	bool topo=linhas>1.5&&c.y<13.; float al=rain>.25?1.:0.; float W=al>.5?float(textureSize(chuva,0).x):float(textureSize(rola,0).x);
	float x=mod(c.x+floor(TIME*passo),W+grade.x)-grade.x; float y=c.y-(linhas>1.5?13.:0.);
	float v=topo?le(fixo,c,lo):(al>.5?le(chuva,vec2(x,y),lo):le(rola,vec2(x,y),lo));
	float pisca=al*step(.5,fract(TIME*1.1)); if(topo&&c.y>2.&&c.y<10.&&(c.x<4.||c.x>=grade.x-4.)) v=max(v,pisca); // luzes de alerta na chuva
	float dot_=mix(smoothstep(.46,.30,length(f)),.55,lo); vec3 k=topo?cor2:cor;
	ALBEDO=mix(vec3(.012),vec3(.035,.02,.012),dot_); ROUGHNESS=.5; SPECULAR=.25; EMISSION=k*v*dot_*forca*mix(1.,.62,night)+k*.006*dot_;
}

shader_type spatial;
render_mode unshaded, cull_disabled;
// Quadro de instrumentos: arte em textura, ponteiros e luzes-espia calculados aqui
uniform sampler2D art : source_color, filter_linear_mipmap, repeat_disable; uniform sampler2D ico : filter_linear_mipmap, repeat_disable;
uniform float kmh=0.; uniform float rpm=0.; uniform float fuel=1.; uniform float air=1.; uniform int mask=0; uniform float glow=.6; uniform vec3 tint : source_color=vec3(1.);
global uniform float night;
const vec3 C[8]=vec3[](vec3(.1,1.,.25),vec3(.15,.45,1.),vec3(1.,.09,.05),vec3(.1,1.,.25),vec3(1.,.6,.05),vec3(1.,.6,.05),vec3(.2,1.,.45),vec3(1.,.6,.05));
float seg(vec2 p,vec2 a,vec2 b,float w0,float w1){ vec2 d=b-a; float t=clamp(dot(p-a,d)/dot(d,d),0.,1.); float w=mix(w0,w1,t); return smoothstep(w+1.6,w,length(p-a-d*t)); }
vec2 dir(float a){ return vec2(cos(a),-sin(a)); }
vec3 needle(vec3 c,vec2 p,vec2 o,float a,float r,float w,float hub){ vec2 d=dir(a); c*=1.-.45*seg(p-vec2(4.,7.),o,o+d*r,w+2.,w); c=mix(c,vec3(1.,.16,.05)*1.5,seg(p,o-d*r*.16,o+d*r,w,w*.35)); float h=length(p-o); return mix(c,vec3(.035,.038,.042)+.05*smoothstep(hub*.4,hub,h),smoothstep(hub+1.5,hub,h)); }
void fragment(){
	vec2 p=UV*vec2(1220.,500.); vec3 c=texture(art,UV).rgb; c=c*mix(vec3(1.),tint,smoothstep(.2,.5,min(c.r,c.b)));
	c=needle(c,p,vec2(256.,408.),radians(180.-180.*clamp(fuel,0.,1.)),56.,3.6,9.); c=needle(c,p,vec2(964.,408.),radians(180.-180.*clamp(air,0.,1.)),56.,3.6,9.);
	c=needle(c,p,vec2(256.,250.),radians(210.-240.*clamp(kmh/140.,0.,1.02)),192.,6.,27.); c=needle(c,p,vec2(964.,250.),radians(210.-240.*clamp(rpm/3000.,0.,1.02)),192.,6.,27.);
	vec2 q=(p-vec2(500.,149.))/vec2(55.,62.); if(q.x>0.&&q.x<4.&&q.y>0.&&q.y<2.){ int i=int(q.x)+4*int(q.y); float k=texture(ico,UV).r; c=mix(c,(mask>>i&1)==1?C[i]*1.7:vec3(.035,.038,.042),k); }
	ALBEDO=c*mix(glow,1.15,night);
}

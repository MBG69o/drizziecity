shader_type spatial;
render_mode cull_disabled, depth_draw_opaque;
#ifndef LEVE
uniform sampler2D screen : hint_screen_texture, filter_linear_mipmap, repeat_disable;
#endif
uniform float cockpit=0.; uniform float wiper=0.;
global uniform float rain; varying vec3 lp;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec3 layer(vec2 uv,float t){ vec2 a=vec2(2.,1.); vec2 st=uv*a; vec2 i0=floor(st); st.y+=t*.22+h(vec2(i0.x,3.))*5.; vec2 id=floor(st); vec2 f=fract(st)-vec2(.5,0.); float n=h(id); float x=(n-.5)*.7; float ti=fract(t*.6+n); float y=(smoothstep(0.,.85,ti)*smoothstep(1.,.85,ti)-.5)*.9+.5; vec2 d=(f-vec2(x,y))*a.yx; float dr=smoothstep(.16,.0,length(d)); float tr=smoothstep(.05,.0,abs(f.x-x))*smoothstep(-.02,.02,f.y-y)*smoothstep(1.,y,f.y); return vec3(d*dr,max(dr,tr*.4)); }
void vertex(){ lp=VERTEX; }
void fragment(){
	float F=pow(1.-clamp(abs(dot(NORMAL,VIEW)),0.,1.),4.); ALBEDO=vec3(.01,.014,.016); METALLIC=0.; ROUGHNESS=.03; SPECULAR=.6; ALPHA=mix(.34,.9,F);
	if(cockpit>.5){ ALPHA=mix(.04,.35,F); if(rain>.02){ // gotas: refracao + dispersao
		vec2 q=(abs(NORMAL.x)>.7?lp.zy:lp.xy)*5.; vec3 a=layer(q,TIME)+layer(q*1.9+7.3,TIME*1.1)*.7; float st=smoothstep(.72,.95,h(floor(q*9.)))*smoothstep(.45,.1,length(fract(q*9.)-.5)); a+=vec3((fract(q*9.)-.5)*st*.12,st*.5); a*=rain*(1.-wiper*.75);
#ifdef LEVE
		ALBEDO=mix(ALBEDO,vec3(.55,.6,.66),clamp(a.z,0.,1.)); ALPHA=max(ALPHA,clamp(a.z*.5,0.,.4)); } }
#else
		vec2 o=a.xy*.9; EMISSION=vec3(textureLod(screen,SCREEN_UV-o*.92,1.).r,textureLod(screen,SCREEN_UV-o,1.).g,textureLod(screen,SCREEN_UV-o*1.1,1.).b)*step(.02,a.z); ALPHA=max(ALPHA,clamp(a.z*1.6,0.,.95)); } }
#endif
}
